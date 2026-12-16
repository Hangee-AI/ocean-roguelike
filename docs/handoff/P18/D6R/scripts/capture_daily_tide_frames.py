#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P18-D6R 每日潮汐：当天真实日期种子 / 契约（局内 HUD）/ 结算页 各 1 帧 1080×1920（DRAFT）。

录制参数（固定值，可复现）：
  - 素材源：P18-B1 分支 `deliver/P18-B1 @ 1a5e87fab812a6e1e1e2d5ae751b4637192021a4`（含 B3）
  - 日期：使用系统当天真实日期（Asia/Shanghai），**不注入 __TIDE_DAY**；种子 = YYYYMMDD
  - 视口 / 画布：540×960 CSS + deviceScaleFactor=2 → 原生 1080×1920；直接取 canvas PNG
  - 入口：真实鼠标点击 模式 chip → 每日潮汐 → 起锚出海（非直接改状态）
  - 输入：固定 dt=1/30s；自动选卡/走位/冲刺/大招；Math.random 固定种子 PRNG 覆盖
  - 结算页拍摄：为在无头环境保证完整跑到 180s 结算，运行时保持玩家 invincible>0（等同预览页 ?god=1 口径）；
    不影响种子/契约/词缀/结算文案与统计口径。DRAFT 最终版需真机/验收构建重录。
  - 隐藏：仅注入 CSS 隐藏 preview.html 的 `#hud` 开发水印；不截浏览器窗口/地址栏

说明（如实）：
  - B1 当前没有「交互式契约选择」界面：每日 2 条契约 + 1 个精英词缀由日期哈希固定，展示在
    模式面板底部规则行（种子/状态/词缀）与局内 HUD 右上（种子 · 契约名）/ 结算页。
    本脚本产出「日期种子面板帧」「局内契约 HUD 帧」「结算页帧」三帧，并在 manifest 标记
    contract_selection_ui=false。

用法：
  git worktree add --detach /tmp/wt_b1 1a5e87fab812a6e1e1e2d5ae751b4637192021a4
  python3 docs/handoff/P18/D6R/scripts/capture_daily_tide_frames.py --repo /tmp/wt_b1
"""
from __future__ import annotations

import argparse
import functools
import hashlib
import http.server
import json
import os
import pathlib
import re
import socketserver
import subprocess
import threading
import time
import urllib.parse
from datetime import datetime, timezone, timedelta

from PIL import Image  # type: ignore
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[5]
TZ = timezone(timedelta(hours=8))
SRC_COMMIT = "1a5e87fab812a6e1e1e2d5ae751b4637192021a4"

BOT_JS = r"""
window.__DAY2 = {
  pick(g, power) {
    if (!g.levelup || !g.levelup.active) return false;
    const chs = g.levelup.choices || [];
    const p = g.players[g.levelup.playerId ?? 0] || g.players[0];
    const pref = { broadside: 0, sail: 1, lightning: 2, compass: 3, lantern: 4, net: 5, whirlpool: 6, frost: 7, dolphin: 8, charge: 9, ram: 10, tide: 11, keel: 12, school: 13, loader: 14, draught: 15 };
    let best = -1, br = 999;
    for (let i = 0; i < chs.length; i++) {
      const c = chs[i];
      if (!c || c.picked) continue;
      if (g.levelup.pickedSet && g.levelup.pickedSet.has(i)) continue;
      if (g._choiceLegal && !g._choiceLegal(p, c)) continue;
      const id = c.id || c.kind || '';
      const r = pref[id] !== undefined ? pref[id] : (c.evolve ? 0.5 : 20);
      if (r < br) { br = r; best = i; }
    }
    if (best < 0) return false;
    g._pickChoice(best);
    return true;
  },
  pickAll(g) {
    let n = 0;
    while (g.levelup && g.levelup.active && n < 12) { if (!this.pick(g)) break; n++; }
  },
  steer(g, p, dx, dy) {
    const m = Math.hypot(dx, dy) || 1;
    g.input.channels[0] = { active: true, dx: dx / m, dy: dy / m, mag: 1, id: 0, touchId: null };
  },
  async postPng(blob, url) {
    const r = await fetch(url, { method: 'POST', body: blob });
    if (!r.ok) throw new Error('post failed ' + r.status);
  },
  async shoot(g, folder, name) {
    g.render();
    const blob = await new Promise((res) => g.canvas.toBlob(res, 'image/png'));
    await this.postPng(blob, `/__frame?dir=${encodeURIComponent(folder)}&name=${encodeURIComponent(name)}`);
  },
  async run(maxFrames, folder, prefix, dateTag, src7) {
    const g = window.__game, DT = 1 / 30;
    let contractShot = null, resultShot = null;
    let contractMeta = null;
    let shots = [];
    // 1) 局内推进到自然结算；满足条件时抓契约 HUD 帧
    for (let f = 0; f < maxFrames; f++) {
      if (g.finished) break;
      if (g.levelup && g.levelup.active) { this.pickAll(g); }
      const p = g.players[0], s = p.ship, m = g.mapGen.map;
      if (p && !p.wreck) {
        p.ship.invincible = 999; // 结算拍摄辅助：等价 preview ?god=1，保证完整 180s 结算
        let tx = m.center.x, ty = m.center.y, best = 1e18;
        for (const o of g.xpOrbs) { const d = (o.x - s.x) ** 2 + (o.y - s.y) ** 2; if (d < best) { best = d; tx = o.x; ty = o.y; } }
        let ax = 0, ay = 0;
        for (const fi of g.fishSchool.fishes) {
          if (fi.dead) continue;
          const dx = s.x - fi.x, dy = s.y - fi.y; const d = Math.hypot(dx, dy) || 1;
          if (d < 160) { const w = (160 - d) / 160 * 2.5; ax += dx / d * w; ay += dy / d * w; }
        }
        let dx = tx - s.x, dy = ty - s.y; const dm = Math.hypot(dx, dy) || 1;
        dx = dx / dm + ax; dy = dy / dm + ay;
        if (s.x < 220) dx += 2; if (s.x > m.width - 220) dx -= 2;
        if (s.y < 220) dy += 2; if (s.y > m.height - 220) dy -= 2;
        this.steer(g, p, dx, dy);
        if (p.actions && p.actions.dashCd <= 0) {
          let near = 0;
          for (const fi of g.fishSchool.fishes) if (!fi.dead && Math.hypot(fi.x - s.x, fi.y - s.y) < 75) near++;
          if (near >= 1) g._tryDash(p);
        }
        if (p.skill && p.skill.cd <= 0) {
          let near = 0;
          for (const fi of g.fishSchool.fishes) if (!fi.dead && Math.hypot(fi.x - s.x, fi.y - s.y) < 120) near++;
          if (near >= 3) g._castSkill(p);
        }
      }
      if (!g.finished) g.update(DT);
      if (g.levelup && g.levelup.active) this.pickAll(g);

      if (!contractShot) {
        let near = 0;
        const s = g.players[0].ship;
        for (const fi of g.fishSchool.fishes) if (!fi.dead && Math.hypot(fi.x - s.x, fi.y - s.y) < 300) near++;
        const t = g.director.time;
        const cleanUI = !g.hud.banner && !g.hud.bossIntro && !(g.levelup && g.levelup.active);
        const okT = (t >= 14 && cleanUI && g.director.totalKills >= 8 && near >= 3) || t >= 45;
        if (okT && g.scene === 'game') {
          contractShot = `${prefix}_SC-10_daily-contract_${g.canvas.width}x${g.canvas.height}_${src7}_${dateTag}_v01_DRAFT.png`;
          const ex = g.hudExtra(g.players[0]);
          contractMeta = {
            t: +t.toFixed(2), kills: g.director.totalKills, level: g.players[0].level,
            shipHp: +s.hp.toFixed(1), nearbyFish: near,
            hudLine: ex && ex.b1 ? ex.b1.hudLine : null,
            seed: g.seed, mode: g.mode.id,
          };
          await this.shoot(g, folder, contractShot);
          shots.push({ kind: 'contract', file: contractShot, meta: contractMeta });
        }
      }
    }
    // 2) 结算页
    const s = g.players[0];
    const beforeResult = {
      finished: g.finished, win: !!(g._pending && g._pending.win), t: +g.director.time.toFixed(2),
      kills: g.director.totalKills, level: s.level, hp: +s.ship.hp.toFixed(1),
      score: g._pending ? g._pending.score : null, relics: g._pending ? g._pending.relics : null,
      resultB1: g.result && g.result.stats ? (g.result.stats.b1 || null) : null,
    };
    if (g.result && g.result.active) {
      for (let i = 0; i < 50; i++) g.result.update(1 / 30);
    }
    resultShot = `${prefix}_SC-10_daily-result_${g.canvas.width}x${g.canvas.height}_${src7}_${dateTag}_v01_DRAFT.png`;
    await this.shoot(g, folder, resultShot);
    shots.push({ kind: 'result', file: resultShot, meta: beforeResult });
    return {
      seed: g.seed, mode: g.mode.id, beforeResult, shots,
      contractMeta, contractFile: contractShot, resultFile: resultShot,
      errors: (document.getElementById('__err') || {}).textContent || '',
      plan: g._b1 && g._b1.plan ? {
        day: g._b1.plan.day, seed: g._b1.plan.seed,
        contracts: g._b1.plan.contractNames, contractText: g._b1.plan.contractText,
        affix: g._b1.plan.affix, affixName: g._b1.plan.affixName,
      } : null,
    };
  },
  async shootSeed(folder, prefix, dateTag, src7) {
    const g = window.__game;
    g.render();
    const fname = `${prefix}_SC-09_daily-seed_${g.canvas.width}x${g.canvas.height}_${src7}_${dateTag}_v01_DRAFT.png`;
    const blob = await new Promise((res) => g.canvas.toBlob(res, 'image/png'));
    await this.postPng(blob, `/__frame?dir=${encodeURIComponent(folder)}&name=${encodeURIComponent(fname)}`);
    const m = g.menu;
    const item = m.modes.find((x) => x.id === 'daily_tide');
    return {
      file: fname, showModes: !!m.showModes,
      rowDesc: m._modeRowDesc(item), footText: m._modeRuleFoot(item),
      selectedMode: m.modes[m.selectedMode] ? m.modes[m.selectedMode].id : null,
      dailyInfo: m.trials && m.trials.dailyTide ? m.trials.dailyTide() : null,
      title: '选择航程',
      errors: (document.getElementById('__err') || {}).textContent || '',
    };
  },
  clickPoint(kind) {
    const m = window.__game.menu;
    if (kind === 'chip') {
      const c = m._chips.find((x) => x.id === 'mode');
      return { x: c.x + c.w / 2, y: c.y + c.h / 2 };
    }
    if (kind === 'dailyRow') {
      const bi = m._modeItems.findIndex((it) => it.m.id === 'daily_tide');
      const r = m._modeRows[bi];
      return r ? { x: r.x + r.w / 2, y: r.y + r.h / 2 } : null;
    }
    if (kind === 'start') {
      const b = m.buttons.find((x) => x.id === 'start');
      return { x: b.x + b.w / 2, y: b.y + b.h / 2 };
    }
    return null;
  },
  finishStart() {
    const g = window.__game;
    if (g._pendingStart) {
      for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50);
      g._pendingStart = false;
      g._startRunNow();
    }
    g.sound.update = () => {};
    g.sound.play = () => {};
    return { scene: g.scene, mode: g.mode && g.mode.id, seed: g.seed, t: g.director ? +g.director.time.toFixed(2) : null };
  },
  snapAfterMenu() {
    const g = window.__game, m = g.menu;
    g.render();
    return { showModes: !!m.showModes, selectedMode: m.modes[m.selectedMode] ? m.modes[m.selectedMode].id : null };
  },
};
"""

INIT_JS = "window.Math.random = (()=>{let s=123456789; return ()=>{s=(s*1664525+1013904223)>>>0; return s/4294967296;};})();"


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, fmt, *args):  # noqa: A003
        pass

    def do_POST(self):  # noqa: N802
        parsed = urllib.parse.urlparse(self.path)
        q = urllib.parse.parse_qs(parsed.query)
        folder = (q.get("dir") or [""])[0]
        name = (q.get("name") or [""])[0]
        if not folder or not name or ".." in folder or ".." in name or not re.fullmatch(r"[A-Za-z0-9_./-]+", folder) or not re.fullmatch(r"[A-Za-z0-9_.-]+", name):
            self.send_error(400, "bad path")
            return
        n = int(self.headers.get("Content-Length") or 0)
        data = self.rfile.read(n) if n > 0 else b""
        root = pathlib.Path(self.server.frame_root)  # type: ignore[attr-defined]
        dest = root / folder / name
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(data)
        self.send_response(200)
        self.send_header("Content-Length", "2")
        self.end_headers()
        self.wfile.write(b"ok")


class ThreadedServer(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True


def find_chrome():
    env = os.environ.get("CHROME_PATH")
    cands = [env] if env else []
    cands += ["/opt/google/chrome/chrome", "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"]
    for c in cands:
        if c and pathlib.Path(c).exists():
            return c
    return None


def sha256_file(path: pathlib.Path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--repo", required=True, help="P18-B1 worktree 路径（1a5e87f）")
    ap.add_argument("--out", default=None, help="交付根目录（默认 docs/handoff/P18/D6R）")
    args = ap.parse_args()

    repo = pathlib.Path(args.repo).resolve()
    out_root = pathlib.Path(args.out).resolve() if args.out else (ROOT / "docs/handoff/P18/D6R")
    frames_root = out_root / "frames/daily"
    (frames_root / "1080x1920").mkdir(parents=True, exist_ok=True)
    try:
        commit = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=repo, text=True).strip()
    except Exception:
        commit = "unknown"
    if commit != SRC_COMMIT:
        print(f"[warn] 源 worktree HEAD={commit}，预期 {SRC_COMMIT}")
    date_tag = datetime.now(TZ).strftime("%Y%m%d")

    handler = functools.partial(QuietHandler, directory=str(repo))
    httpd = ThreadedServer(("127.0.0.1", 0), handler)
    httpd.frame_root = str(frames_root)  # type: ignore[attr-defined]
    port = httpd.server_address[1]
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{port}"
    chrome = find_chrome()
    launch_kwargs = {"headless": True, "args": ["--no-sandbox", "--use-gl=swiftshader", "--enable-unsafe-swiftshader"]}
    if chrome:
        launch_kwargs["executable_path"] = chrome

    errors = []
    out = {
        "task": "P18-D6R",
        "status": "DRAFT",
        "source_commit": commit,
        "date_tag": date_tag,
        "seed_expected": date_tag,
        "mode": "daily_tide",
        "contract_selection_ui": False,
        "contract_ui_note": "B1 每日潮汐契约按日期固定，无交互式契约选择界面；已拍模式面板种子/词缀、局内 HUD 种子·契约名、结算页。",
        "recording": {
            "dt": "1/30", "viewport": "540x960 CSS + dsf2 -> canvas 1080x1920",
            "entry": "real mouse clicks: mode chip -> daily tide row -> start",
            "random": "Math.random fixed-seed PRNG override before page load",
            "date": "system local date (Asia/Shanghai), no __TIDE_DAY override",
            "result_capture_aid": "player.ship.invincible kept >0 during run (equivalent to preview ?god=1) to guarantee full 180s settlement; no UI/debug marks",
            "ui": "preview #hud hidden via CSS; canvas PNG captured directly (no browser chrome)",
        },
        "frames": [],
        "errors": errors,
    }
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(**launch_kwargs)
            ctx = browser.new_context(viewport={"width": 540, "height": 960}, device_scale_factor=2)
            page = ctx.new_page()
            page.set_default_timeout(240000)
            errs = []
            page.on("pageerror", lambda e: errs.append(f"pageerror: {e}"))
            page.on("console", lambda m: errs.append(f"console.{m.type}: {m.text}") if m.type == "error" else None)
            page.add_init_script(INIT_JS)
            page.goto(f"{base}/preview.html?seed=scan0&tlm=off", wait_until="load", timeout=120000)
            page.wait_for_function("() => window.__game && window.__game._worldReady", timeout=90000)
            page.add_style_tag(content="#hud{display:none!important}")
            page.evaluate("() => { const g = window.__game; g.running = false; g.sound.update = () => {}; g.sound.play = () => {}; g.render(); }")
            page.evaluate(BOT_JS)

            # 真实点击：打开模式面板 -> 选每日潮汐 -> 再打开面板看选中行与底部规则行 -> 抓日期种子帧
            chip = page.evaluate("() => window.__DAY2.clickPoint('chip')")
            page.mouse.click(chip["x"], chip["y"])
            page.evaluate("() => __game.render()")
            row = page.evaluate("() => window.__DAY2.clickPoint('dailyRow')")
            if not row:
                raise RuntimeError("daily_tide row not found")
            page.mouse.click(row["x"], row["y"])
            page.evaluate("() => __game.render()")
            page.mouse.click(chip["x"], chip["y"])
            page.evaluate("() => __game.render()")
            seed_info = page.evaluate("(a) => window.__DAY2.shootSeed(a.folder, a.prefix, a.date, a.src7)", {"folder": "1080x1920", "prefix": "ncgf_p18d6r_src", "date": date_tag, "src7": SRC_COMMIT[:7]})
            if date_tag not in (seed_info.get("rowDesc") or "") or date_tag not in (seed_info.get("footText") or ""):
                errors.append(f"seed panel mismatch: {seed_info}")
            plan = seed_info.get("dailyInfo") or {}
            day = (plan.get("plan") or {}).get("day")
            if day != date_tag:
                errors.append(f"real-date seed mismatch: game day={day}, expected={date_tag}")

            # 关闭面板 -> 点起锚出海
            page.mouse.click(row["x"], row["y"])
            page.evaluate("() => __game.render()")
            st = page.evaluate("() => window.__DAY2.clickPoint('start')")
            page.mouse.click(st["x"], st["y"])
            page.wait_for_timeout(120)
            start_info = page.evaluate("() => window.__DAY2.finishStart()")
            if start_info.get("scene") != "game" or start_info.get("mode") != "daily_tide" or start_info.get("seed") != date_tag:
                errors.append(f"start failed: {start_info}")

            # 自然推进到 180s 结算并抓契约 HUD / 结算页
            t0 = time.time()
            rec = page.evaluate(
                "(a) => window.__DAY2.run(9000, a.folder, a.prefix, a.date, a.src7)",
                {"folder": "1080x1920", "prefix": "ncgf_p18d6r_src", "date": date_tag, "src7": SRC_COMMIT[:7]},
            )
            rec["seconds"] = round(time.time() - t0, 1)
            if rec.get("errors"):
                errors.append(f"page error: {rec['errors']}")
            if rec.get("seed") != date_tag:
                errors.append(f"run seed mismatch: {rec.get('seed')} vs {date_tag}")
            if not (rec.get("contractMeta") and rec["contractMeta"].get("hudLine")):
                errors.append("missing contract HUD line")
            elif date_tag not in rec["contractMeta"]["hudLine"]:
                errors.append(f"contract HUD line missing date: {rec['contractMeta']['hudLine']}")
            rb = rec.get("beforeResult") or {}
            if not rb.get("finished") or not rb.get("win"):
                errors.append(f"daily run not completed/win: {rb}")
            r1 = rb.get("resultB1") or {}
            if r1.get("headline") != "潮汐完成" or date_tag not in (r1.get("title") or ""):
                errors.append(f"result mismatch: {r1}")

            # 汇总三帧（seed / contract / result）
            frame_specs = [
                ("seed", seed_info["file"], {
                    "rowDesc": seed_info.get("rowDesc"), "footText": seed_info.get("footText"),
                    "selectedMode": seed_info.get("selectedMode"), "dailyInfo": seed_info.get("dailyInfo"),
                }),
                ("contract", rec.get("contractFile"), rec.get("contractMeta") or {}),
                ("result", rec.get("resultFile"), {
                    "finished": rb.get("finished"), "win": rb.get("win"), "t": rb.get("t"),
                    "kills": rb.get("kills"), "level": rb.get("level"), "score": rb.get("score"),
                    "relics": rb.get("relics"), "resultB1": r1,
                    "plan": rec.get("plan"),
                }),
            ]
            for kind, fname, meta in frame_specs:
                if not fname:
                    errors.append(f"missing frame: {kind}")
                    continue
                fp = frames_root / "1080x1920" / fname
                if not fp.exists():
                    errors.append(f"frame file missing: {fname}")
                    continue
                with Image.open(fp) as im:
                    if im.size != (1080, 1920):
                        errors.append(f"size mismatch {im.size}: {fname}")
                out["frames"].append({
                    "id": {"seed": "SC-09", "contract": "SC-10", "result": "SC-10"}[kind],
                    "kind": kind,
                    "file": fname,
                    "path": str(fp.relative_to(out_root)),
                    "width": 1080, "height": 1920,
                    "bytes": fp.stat().st_size,
                    "sha256": sha256_file(fp),
                    "meta": meta,
                })
            if errs:
                errors.extend(errs)
            out["run"] = {
                "seconds": rec.get("seconds"), "seed": rec.get("seed"), "plan": rec.get("plan"),
                "contract_meta": rec.get("contractMeta"), "result": rec.get("beforeResult"),
            }
            ctx.close()
            browser.close()
    finally:
        httpd.shutdown()

    out["captured_at"] = datetime.now(TZ).isoformat(timespec="seconds")
    man = frames_root / "daily_frames_manifest.json"
    man.write_text(json.dumps(out, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"[day] frames={len(out['frames'])} errors={len(errors)}")
    for f in out["frames"]:
        print(f"  {f['kind']}: {f['file']} {f['bytes']}B")
    if errors:
        print(json.dumps({"errors": errors}, ensure_ascii=False, indent=2))
        raise SystemExit(2)


if __name__ == "__main__":
    main()
