#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P24-05 30 秒 1280×720 实机录屏 + 关键节点截图（preview.html 真实渲染）。
连续单次录制：主菜单 → 船与战斗 → 升级单卡 → 进化/ Boss 转阶段 → 结算。
说明：为在 30 秒内覆盖 3 分钟一局，普通战斗段按倍速推进真实 Game.update，
关键节点（升级面板/进化/Boss 转阶段/结算）降回 1x 展示；无剪辑、无拼接。
用法：
  python3 tools/p24/record_video.py --out docs/review/p24/evidence --version 0.5.0 --head abcdef1
"""
from __future__ import annotations

import argparse
import functools
import http.server
import json
import pathlib
import os
import shutil
import socket
import subprocess
import threading
import time

ROOT = pathlib.Path(__file__).resolve().parents[2]


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


class QuietServer(http.server.ThreadingHTTPServer):
    def handle_error(self, request, client_address):
        pass


def start_server(root: pathlib.Path):
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    handler = functools.partial(Quiet, directory=str(root))
    srv = QuietServer(("127.0.0.1", port), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f"http://127.0.0.1:{port}"


def launch(pw):
    cands = []
    for env in ("PW_CHROME", "CHROME_PATH", "PUPPETEER_EXECUTABLE_PATH"):
        v = os.environ.get(env)
        if v and os.path.isfile(v):
            cands.append(v)
    for name in ("google-chrome", "chromium", "google-chrome-stable", "chromium-browser"):
        exe = shutil.which(name)
        if exe and os.path.realpath(exe) not in cands:
            cands.append(os.path.realpath(exe))
    for p in ("/opt/google/chrome/chrome", "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/local/bin/google-chrome"):
        if os.path.isfile(p) and p not in cands:
            cands.append(p)
    errs = []
    for exe in cands:
        try:
            return pw.chromium.launch(executable_path=exe, headless=True,
                                      args=["--no-sandbox", "--disable-dev-shm-usage", "--js-flags=--expose-gc"])
        except Exception as e:
            errs.append(f"{exe}: {str(e)[:80]}")
    return pw.chromium.launch(headless=True, args=["--no-sandbox", "--disable-dev-shm-usage"])


PREP = r"""
async () => {
  const g = window.__game;
  try { await document.fonts.ready; } catch (e) {}
  try { await Promise.all([document.fonts.load('700 24px "NuChao Serif"'), document.fonts.load('13px "NuChao Sans"')]); } catch (e) {}
  try { g.images.ensureIcons && g.images.ensureIcons(); } catch (e) {}
  try { g.images.ensureExtra && g.images.ensureExtra(); } catch (e) {}
  try { if (g.images.ensureP20) { const atlas = await g.images.ensureP20(); if (atlas) await atlas.preload(); } } catch (e) {}
  const t0 = performance.now();
  while (performance.now() - t0 < 350) {
    const imgs = g.images && g.images._imgs ? Object.values(g.images._imgs) : [];
    if (!imgs.some((im) => im && !im.__ready)) break;
    await new Promise((r) => setTimeout(r, 40));
  }
  g._toMenu();
  g.menu._closeModals && g.menu._closeModals();
  g.menu.time = 4;
  g.sound.update = () => {};
  g.sound.play = () => {};
  g.fade = 0; g.slowmo = 0; g.hitstop = 0;
  g.render(); g.render();
  return true;
}
"""

DRIVER = r"""
() => {
  const g = window.__game;
  // 控制权接管：停掉原循环，用真实 Game.update + 真实 render 自驱（不跳过渲染）
  g.running = false;
  const p = g.players[0];
  const PRF = ['broadside', 'sail', 'loader', 'compass', 'lightning', 'ram', 'keel', 'ember', 'barnacle', 'tether', 'charge'];
  const PASS = new Set(['sail', 'compass', 'ram', 'net', 'school', 'tide', 'keel', 'loader', 'ember', 'undertow', 'barnacle']);
  const st = window.__p24 = {
    startedAt: performance.now(),
    phase: 'boot', beat: null, beats: {}, log: [], errors: [],
    lvHoldUntil: 0, evoHoldUntil: 0, combatHoldUntil: 0, bossHoldUntil: 0, phaseHoldUntil: 0,
    lvActive: false, combatBeat: false, bossBeat: false, phaseBeat: false, resultAt: 0,
    lastDashAt: -9, steps: 0, speed: 1,
  };
  const setBeat = (name, extra = {}) => {
    if (st.beats[name]) return;
    st.beats[name] = { realT: +((performance.now() - st.startedAt) / 1000).toFixed(2), gameT: +(g.director ? g.director.time : 0).toFixed(2), ...extra };
    st.beat = name;
    st.log.push({ ev: 'beat', name, ...st.beats[name] });
  };
  const steer = () => {
    if (!p || p.wreck || p.ship.hp <= 0) return;
    const s = p.ship;
    const threats = [];
    for (const f of (g.fishSchool ? g.fishSchool.fishes : [])) {
      if (f.dead) continue;
      const dx = f.x - s.x, dy = f.y - s.y, d = Math.hypot(dx, dy);
      const r = f.kind === 'puffer' || f.kind === 'angler' ? 270 : 135;
      if (d < r) threats.push({ dx, dy, d, r, kind: f.kind });
    }
    let orb = null, od = 1e18;
    for (const o of g.xpOrbs) { const dx = o.x - s.x, dy = o.y - s.y, d2 = dx * dx + dy * dy; if (d2 < od) { od = d2; orb = o; } }
    let item = null, idist = 1e18;
    if (p.items.length < 2) for (const n of (g.itemNodes || [])) { if (n.taken) continue; const dx = n.x - s.x, dy = n.y - s.y, d2 = dx * dx + dy * dy; if (d2 < idist) { idist = d2; item = n; } }
    const boss = g.boss && g.boss.active ? g.boss : null;
    const storm = g.storm || null;
    const sr = storm ? g.stormRadius() : 0;
    const m = 260;
    let bestAng = s.angle, bestScore = -1e18;
    const N = 20;
    for (let k = 0; k < N; k++) {
      const a = (k / N) * Math.PI * 2, cx = Math.cos(a), cy = Math.sin(a);
      let sc = 0;
      for (const t of threats) {
        const ux = t.dx / (t.d || 1), uy = t.dy / (t.d || 1);
        const toward = cx * ux + cy * uy;
        let w = t.d < 80 ? 4.2 : t.kind === 'puffer' ? 3.2 : t.kind === 'angler' ? 3.0 : 2.0;
        sc -= toward * w * (1 - t.d / (t.r || 240));
      }
      if (orb) { const dx = orb.x - s.x, dy = orb.y - s.y, d = Math.hypot(dx, dy) || 1; sc += (cx * dx / d + cy * dy / d) * 1.9; }
      if (item) { const dx = item.x - s.x, dy = item.y - s.y, d = Math.hypot(dx, dy) || 1; sc += (cx * dx / d + cy * dy / d) * 0.85; }
      if (storm) { const dx = storm.cx - s.x, dy = storm.cy - s.y, d = Math.hypot(dx, dy) || 1; sc += (cx * dx / d + cy * dy / d) * (d > sr * 0.72 ? 2.6 : 0.15); }
      if (boss) {
        const dx = boss.x - s.x, dy = boss.y - s.y, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
        const towardBoss = cx * ux + cy * uy;
        if (boss.state === 'recover') { if (d > 60) sc += towardBoss * 4.0; }
        else if (boss.state === 'telegraph' || boss.state === 'sweep' || boss.state === 'rise') {
          if (d > 390) sc += towardBoss * 3.2; else if (d < 310) sc -= towardBoss * 3.2;
        } else if (d < 480) sc -= towardBoss * 2.8;
      }
      if (s.x < m) sc += cx * 1.5;
      if (s.x > g.mapGen.map.width - m) sc -= cx * 1.5;
      if (s.y < m) sc += cy * 1.5;
      if (s.y > g.mapGen.map.height - m) sc -= cy * 1.5;
      if (sc > bestScore) { bestScore = sc; bestAng = a; }
    }
    g.input.channels[p.id] = { active: true, dx: Math.cos(bestAng), dy: Math.sin(bestAng), mag: 1 };
    const tNow = g.director ? g.director.time : 0;
    if (p.actions && p.actions.dashCd <= 0 && s.hp > 0 && (threats.some((t) => t.d < 150) || (tNow - st.lastDashAt) > 3.8)) {
      st.lastDashAt = tNow;
      if (g._tryDash(p)) st.log.push({ ev: 'dash', t: +tNow.toFixed(2) });
    }
    if (p.skill && p.skill.cd <= 0) {
      let near = 0; for (const t of threats) if (t.d < 140) near++;
      const bossClose = boss && boss.state === 'recover' && Math.hypot(boss.x - s.x, boss.y - s.y) < 280;
      if (near >= 2 || bossClose || s.hp < s.maxHp * 0.6) g._castSkill(p);
    }
    if (p.items.length && p.itemCd <= 0) {
      const hurt = s.hp < s.maxHp * 0.78;
      const bw = boss && boss.state === 'recover';
      if (hurt || bw) {
        const hi = p.items.findIndex((k) => k === 'repair' || k === 'raft' || k === 'ghost');
        g._useItem(p, hi >= 0 ? hi : 0);
      }
    }
  };
  const pickIndex = () => {
    const chs = (g.levelup && g.levelup.choices) || [];
    if (!chs.length) return -1;
    const P = p.weapons || {};
    const scoreOf = (c) => {
      if (!c) return -1e9;
      if (c.picked || (g.levelup.pickedSet && g.levelup.pickedSet.has(chs.indexOf(c)))) return -1e9;
      if (g._choiceLegal && !g._choiceLegal(p, c)) return -1e9;
      if (c.evolve) return 1e6;
      const id = c.kind || c.id;
      if (id === 'repair') return p.ship.hp < p.ship.maxHp * 0.55 ? 2e5 : 20;
      const cur = P[id] || 0;
      let s = 60;
      const k = PRF.indexOf(id);
      if (k >= 0) s = 1000 - k * 10 + (PASS.has(id) ? 0 : 120);
      if (PASS.has(id)) {
        if (cur === 0) s += 40;
        if ((id === 'compass' && (P.lightning || 0) >= 2) || (id === 'sail' && (P.broadside || 0) >= 2)) s += 900;
      }
      if (id === 'broadside' && cur === 1) s += 300;
      return s;
    };
    let best = 0, bs = -1e18;
    for (let i = 0; i < chs.length; i++) {
      const s = scoreOf(chs[i]);
      if (s > bs) { bs = s; best = i; }
    }
    return best;
  };
  let lastTs = performance.now();
  const loop = (ts) => {
    if (!st.active) return;
    const now = performance.now();
    const dtReal = Math.min(1.0, Math.max(0.001, (ts - lastTs) / 1000));
    lastTs = ts;
    if (st.evoBeatAt && now >= st.evoBeatAt) {
      setBeat('evolution', st.evoBeatInfo || {});
      st.evoBeatAt = 0;
    }
    try {
      if (g.finished || g.scene === 'result') {
        if (!st.resultAt) { st.resultAt = now; setBeat('result'); }
        // 结算页按真实时间播放分数/印章动画，至少停留 2.6s 让画面读得清
        g.update(Math.min(0.1, dtReal));
        g.render();
        if (now - st.resultAt < 2600) requestAnimationFrame(loop);
        else { st.phase = 'done'; }
        return;
      }
      if (g.levelup && g.levelup.active) {
        if (!st.lvActive) {
          st.lvActive = true;
          const hasEvo = (g.levelup.choices || []).some((c) => c && c.evolve);
          st.lvHoldUntil = now + (hasEvo ? 1250 : 950);
          setBeat(hasEvo ? 'levelupEvo' : 'levelup', { choices: (g.levelup.choices || []).map((c) => ({ id: c.id, evolve: !!c.evolve, title: c.title })) });
        }
        if (now < st.lvHoldUntil) {
          g.update(Math.min(0.05, dtReal));
          g.render();
          requestAnimationFrame(loop);
          return;
        }
        const idx = pickIndex();
        const ch = idx >= 0 ? g.levelup.choices[idx] : null;
        if (ch && ch.evolve) {
          st.evoHoldUntil = now + 1500;
          st.evoBeatAt = now + 420;
          st.evoBeatInfo = { name: ch.title || ch.id, choices: (g.levelup.choices || []).map((c) => c.id) };
        }
        if (idx >= 0) g._pickChoice(idx);
        st.lvActive = false;
        g.render();
        requestAnimationFrame(loop);
        return;
      }
      // 战斗推进：按剩余墙钟自适应倍速，关键节点 1x
      let speed = 1;
      if (now < st.phaseHoldUntil) {
        speed = 1;
        if (!st.phaseBeat && g.boss && g.boss.enraged) {
          st.phaseBeat = true;
          setBeat('bossPhase2', { boss: g.boss.bossName, hp: Math.round(g.boss.hp), max: g.boss.maxHp });
        }
      } else if (now < st.evoHoldUntil) {
        speed = 1;
      } else if (now < st.bossHoldUntil) {
        speed = 1;
      } else if (now < st.combatHoldUntil) {
        speed = 1;
      } else {
        const remainWall = Math.max(0.25, (15000 - (now - st.startedAt)) / 1000);
        const remainGame = Math.max(0, 180 - g.director.time);
        speed = Math.max(3, Math.min(120, remainGame / remainWall));
      }
      st.speed = speed;
      let gameDt = dtReal * speed;
      let guard = 0;
      while (gameDt > 1e-4 && guard++ < 240) {
        if (g.levelup && g.levelup.active) break;
        if (g.finished) break;
        steer();
        const step = Math.min(1 / 30, gameDt);
        g.update(step);
        gameDt -= step;
        st.steps++;
        const tNow = g.director.time;
        if (!st.combatBeat && tNow >= 7.0) {
          st.combatBeat = true;
          st.combatHoldUntil = now + 750;
          setBeat('combat', { kills: g.director.totalKills, lv: p.level });
        }
        if (!st.bossBeat && g.boss && g.boss.active) {
          st.bossBeat = true;
          st.bossHoldUntil = now + 900;
          setBeat('boss', { boss: g.boss.bossName });
        }
        if (!st.phaseBeat && g.boss && g.boss.active && g.boss.enraged) {
          st.phaseBeat = true;
          st.phaseHoldUntil = now + 1450;
          setBeat('bossPhase2', { boss: g.boss.bossName, hp: Math.round(g.boss.hp), max: g.boss.maxHp });
        }
        if (now < st.phaseHoldUntil || now < st.bossHoldUntil || now < st.combatHoldUntil) break;
      }
      g.render();
    } catch (e) {
      st.errors.push(String((e && e.stack) || e));
    }
    st.phase = g.scene;
    if (st.active) requestAnimationFrame(loop);
  };
  st.active = true;
  st.phase = 'run';
  requestAnimationFrame(loop);
  return { ok: true, start: g.director.time, map: g.mapGen.map.styleId, template: g.mapGen.map.template };
}
"""


def wait_until(fn, timeout=20.0, interval=0.05):
    t0 = time.time()
    while time.time() - t0 < timeout:
        v = fn()
        if v:
            return v
        time.sleep(interval)
    return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", default=str(ROOT))
    ap.add_argument("--out", required=True)
    ap.add_argument("--version", default="0.5.0")
    ap.add_argument("--head", default="HEAD")
    ap.add_argument("--seed", default="sim2")
    ap.add_argument("--keep-webm", action="store_true")
    ap.add_argument("--tier", default="mid")
    args = ap.parse_args()
    root = pathlib.Path(args.root).resolve()
    out_dir = pathlib.Path(args.out)
    if not out_dir.is_absolute():
        out_dir = (root / out_dir).resolve()
    out_dir.mkdir(parents=True, exist_ok=True)
    vid_dir = out_dir / "_vid_p24"
    if vid_dir.exists():
        shutil.rmtree(vid_dir)
    vid_dir.mkdir(parents=True, exist_ok=True)
    srv, base = start_server(root)
    from playwright.sync_api import sync_playwright
    info = {"version": args.version, "head": args.head, "seed": args.seed, "beats": {}, "shots": {}, "errors": []}
    with sync_playwright() as pw:
        browser = launch(pw)
        ctx = browser.new_context(viewport={"width": 1280, "height": 720}, device_scale_factor=1,
                                  has_touch=True, record_video_dir=str(vid_dir),
                                  record_video_size={"width": 1280, "height": 720})
        tier_js = f"globalThis.__RENDER_TIER = '{args.tier}';" if args.tier in ("low", "mid", "high") else ""
        ctx.add_init_script(tier_js + r'''
          (() => {
            const orig = HTMLCanvasElement.prototype.getContext;
            HTMLCanvasElement.prototype.getContext = function (type, ...args) {
              if (typeof type === 'string' && /webgl/i.test(type)) return null;
              return orig.call(this, type, ...args);
            };
          })();
        ''')
        page = ctx.new_page()
        page.set_default_timeout(120000)
        errs = []
        page.on("pageerror", lambda e: errs.append("pageerror: " + str(e)))
        page.on("console", lambda m: errs.append("console: " + m.text) if m.type == "error" else None)
        t_boot = time.time()
        page.goto(f"{base}/preview.html?seed={args.seed}&tlm=off", wait_until="load")
        page.wait_for_function("window.__game && window.__game._worldReady", timeout=120000)
        print("[t]", round(time.time()-t_boot,2), "loaded", flush=True)
        # 无 GPU 沙箱：SwiftShader WebGL 只有 ~2fps；切到游戏内置 2D 海面回退渲染（真实降级路径），
        # 保证 1280×720 录屏可读、可复现；不改变任何逻辑/界面/文案。
        page.evaluate("""() => {
          const g = window.__game;
          g._seaFallback = true; g.seaGL = null; g._fallbackNoted = true;
          if (g.worldCtx) g.render();
        }""")
        page.evaluate(PREP)
        page.evaluate("() => { try { localStorage.clear(); } catch(e){} }")
        page.evaluate(PREP)
        page.evaluate("() => { const g=window.__game; g._fallbackNoted=true; }")
        # 菜单停留 + 截图
        page.wait_for_timeout(800)
        page.evaluate("() => { const g=window.__game; g.menu.time=4; g.render(); g.render(); }")
        menu_shot = out_dir / f"P24-05_{args.version}_{args.head}_01_menu_1280x720.png"
        page.screenshot(path=str(menu_shot))
        info["shots"]["menu"] = str(menu_shot)
        # 真点击：起锚出海 → 战前船坞 → 确认出航
        b = page.evaluate("""() => { const g=window.__game; const btn=(g.menu.buttons||[]).find(x=>x.id==='start'); return btn ? {x:btn.x+btn.w/2,y:btn.y+btn.h/2} : null; }""")
        if not b:
            raise RuntimeError("找不到起锚按钮")
        page.mouse.click(b["x"], b["y"])
        page.wait_for_function("window.__game.menu.showPrep === true", timeout=5000)
        page.wait_for_timeout(400)
        page.evaluate("() => { const g=window.__game; g.menu.time=3; g.render(); g.render(); }")
        prep_shot = out_dir / f"P24-05_{args.version}_{args.head}_00_prep_1280x720.png"
        page.screenshot(path=str(prep_shot))
        info["shots"]["prep"] = str(prep_shot)
        go = page.evaluate("""() => { const g=window.__game; const r=g.menu._prepGo; return r ? {x:r.x+r.w/2,y:r.y+r.h/2} : null; }""")
        if not go:
            raise RuntimeError("找不到确认出航按钮")
        page.mouse.click(go["x"], go["y"])
        page.wait_for_function("() => { const g=window.__game; return g.scene==='game' && g.players && g.players.length && g.input && g.input.enabled; }", timeout=30000)
        page.wait_for_timeout(350)
        print("[t]", round(time.time()-t_boot,2), "driver", flush=True)
        drive_info = page.evaluate(DRIVER)
        info["drive"] = drive_info
        # 轮询节拍并截图
        t_start = time.time()
        shot_map = {
            "combat": f"P24-05_{args.version}_{args.head}_02_combat_1280x720.png",
            "levelup": f"P24-05_{args.version}_{args.head}_03_levelup_1280x720.png",
            "levelupEvo": f"P24-05_{args.version}_{args.head}_03_levelup_1280x720.png",
            "evolution": f"P24-05_{args.version}_{args.head}_04_evolution_1280x720.png",
            "boss": f"P24-05_{args.version}_{args.head}_04b_boss_1280x720.png",
            "bossPhase2": f"P24-05_{args.version}_{args.head}_04c_boss_phase2_1280x720.png",
            "result": f"P24-05_{args.version}_{args.head}_05_result_1280x720.png",
        }
        captured = set()
        while time.time() - t_start < 32.0:
            st = page.evaluate("() => { const s=window.__p24; return s ? { beat:s.beat, beats:s.beats, phase:s.phase, done:s.phase==='done', errors:s.errors, lv: window.__game.players[0].level, t: window.__game.director ? window.__game.director.time : 0, scene: window.__game.scene } : null; }")
            if not st:
                break
            for beat in list((st.get("beats") or {}).keys()):
                if beat in shot_map and beat not in captured:
                    waits = {"levelup": 520, "levelupEvo": 520, "result": 1150, "combat": 150, "evolution": 120, "boss": 180, "bossPhase2": 180}
                    page.wait_for_timeout(waits.get(beat, 150))
                    page.screenshot(path=str(out_dir / shot_map[beat]))
                    captured.add(beat)
                    info["shots"][beat] = shot_map[beat]
            info["progress"] = st
            if st.get("done"):
                # 录屏尾部留 0.4s 结算
                page.wait_for_timeout(400)
                break
            time.sleep(0.04)
        print("[t]", round(time.time()-t_boot,2), "loop-end", flush=True)
        info["beats"] = page.evaluate("() => (window.__p24 && window.__p24.beats) || {}")
        info["driveLogTail"] = page.evaluate("() => ((window.__p24 && window.__p24.log) || []).slice(-30)")
        info["errors"].extend(errs)
        page.wait_for_timeout(120)
        info["driveErrors"] = page.evaluate("() => (window.__p24 && window.__p24.errors) || []")
        ctx.close()
        browser.close()
    srv.shutdown()
    # webm -> mp4（仅转码，无剪辑/无拼接/无缩放）
    vids = sorted(vid_dir.glob("*.webm"))
    mp4_name = f"P24-05_{args.version}_{args.head}_30s_1280x720.mp4"
    mp4 = out_dir / mp4_name
    video_info = {}
    if vids:
        src = vids[-1]
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(src), "-c:v", "libx264", "-preset", "medium",
                        "-pix_fmt", "yuv420p", "-r", "30", "-movflags", "+faststart", str(mp4)], check=False)
        try:
            pr = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration,size", "-show_entries", "stream=width,height,r_frame_rate",
                                 "-of", "json", str(mp4)], capture_output=True, text=True)
            video_info = json.loads(pr.stdout or "{}")
        except Exception:
            pass
        video_info["sourceWebm"] = str(src)
        if not args.keep_webm:
            try:
                src.unlink()
            except Exception:
                pass
    info["video"] = {"mp4": str(mp4), "ffprobe": video_info}
    info_path = out_dir / f"P24-05_{args.version}_{args.head}_record.json"
    info_path.write_text(json.dumps(info, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({"video": info["video"], "beats": info["beats"], "errors": info["errors"], "driveErrors": info.get("driveErrors"), "shots": info["shots"]}, ensure_ascii=False, indent=2)[:2600])
    print("->", info_path)


if __name__ == "__main__":
    main()
