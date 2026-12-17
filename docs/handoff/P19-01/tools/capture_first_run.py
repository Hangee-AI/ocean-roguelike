#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P19-01 首局完整录屏：从可玩包（解压后的单文件 HTML，file://）主菜单点击「起锚出海」
开始，自动走位/选卡，完整打完一局 3:00 撤离并停留结算，不剪死亡与结算。

用法：
  python3 capture_first_run.py --html /tmp/clean/ocean-playable-p19/ocean-roguelike.html \
      --out first-run-3min.mp4 --work /tmp/p19-firstrun --version <SHA>
"""
import argparse, base64, json, pathlib, shutil, subprocess
from playwright.sync_api import sync_playwright

CHROME = "/opt/google/chrome/chrome"
FPS = 10

HELPER = r"""
(() => {
  const G = () => window.__game;
  const FRAME_DT = 1 / 10;
  const SUB = 3, SUB_DT = 1 / 30;
  let ST = null;
  function pickScore(g, p, c) {
    const id = c.id || c.kind || '';
    const t = c.title || '';
    if (c.evolve) return 1000;
    if (id === 'broadside') return p.weapons.broadside < 5 ? 900 - p.weapons.broadside * 10 : 300;
    if (id === 'sail') return p.weapons.broadside >= 4 && p.weapons.sail < 3 ? 880 : 250;
    if (['mine','ballista','whalesong','depthcharge','whaleoil','trawl','lightning','tentacle','dolphin'].includes(id)) return p.weapons[id] === 0 ? 700 : 500;
    if (id === 'repair' || /修|补|急救|护|铁|甲/.test(t)) return 650;
    if (['tide','school','keel','net','compass','ram'].includes(id)) return 420;
    return 200;
  }
  function steer(g, p) {
    const fishes = (g.fishSchool && g.fishSchool.fishes) || [];
    let ax = 0, ay = 0, close = 0;
    for (const f of fishes) {
      if (!f || f.dead || f.hp <= 0) continue;
      const dx = p.ship.x - f.x, dy = p.ship.y - f.y, d = Math.hypot(dx, dy) || 1;
      if (d < 210) {
        const w = (210 - d) / 210;
        ax += dx / d * w * 3.0; ay += dy / d * w * 3.0;
        if (d < 75) close++;
      }
    }
    if (g.boss && g.boss.active && g.boss.x !== undefined) {
      const dx = p.ship.x - g.boss.x, dy = p.ship.y - g.boss.y, d = Math.hypot(dx, dy) || 1;
      if (d < 260) { const w = (260 - d) / 260; ax += dx / d * w * 3.2; ay += dy / d * w * 3.2; }
    }
    const orbs = g.xpOrbs || [];
    let bestO = null, bd = 1e9;
    for (const o of orbs) { const d = (o.x - p.ship.x) ** 2 + (o.y - p.ship.y) ** 2; if (d < bd) { bd = d; bestO = o; } }
    if (bestO) { const dx = bestO.x - p.ship.x, dy = bestO.y - p.ship.y, d = Math.hypot(dx, dy) || 1; ax += dx / d * 1.3; ay += dy / d * 1.3; }
    const m = g.mapGen && g.mapGen.map;
    if (m && m.center) {
      const dx = m.center.x - p.ship.x, dy = m.center.y - p.ship.y, d = Math.hypot(dx, dy) || 1;
      if (d > 900) { ax += dx / d * 2; ay += dy / d * 2; }
    }
    const t = g.director.time;
    ax += Math.cos(t * 0.31) * 0.12; ay += Math.sin(t * 0.31) * 0.12;
    const mm = Math.hypot(ax, ay) || 1;
    const ch = g.input.channels[0];
    ch.active = true; ch.dx = ax / mm; ch.dy = ay / mm; ch.mag = 0.95;
    if (p.actions && p.actions.dashCd <= 0 && (p.ship.hp / p.ship.maxHp < 0.55 || close >= 2)) g._tryDash(p);
    if (p.skill && p.skill.cd <= 0 && (p.ship.hp / p.ship.maxHp < 0.7 || close >= 3)) g._castSkill(p);
  }
  window.__FR = {
    init() {
      const g = G();
      ST = {
        i: 0, menuFrames: 18, phase: 'menu', panelHold: 0, panelRef: null,
        offerHold: 0, offerId: null, resultHold: 0, finished: false,
        meta: {
          menuFrames: 0, startClicked: false, startRunAt: null,
          firstOpeningPanel: null, firstNaturalPanel: null,
          firstEvolve: null, evolutions: [], contracts: [],
          bossAt: null, bossType: null, finishAt: null, win: null, score: null,
          level: null, kills: null, evoNames: null, frames: 0,
        },
      };
      g.running = false;
      for (let i = 0; i < 20; i++) if (g.menu) g.menu.update(1 / 30);
      return { ready: true, scene: g.scene };
    },
    startButton() {
      const g = G();
      const b = g.menu.buttons.find((x) => x.id === 'start');
      return b ? { x: b.x + b.w / 2, y: b.y + b.h / 2 } : null;
    },
    afterClick() {
      const g = G();
      ST.meta.startClicked = true;
      ST.phase = 'game';
      return { scene: g.scene, players: (g.players || []).length, novice: !!g._noviceArmed };
    },
    next(count) {
      const g = G(), meta = ST.meta, out = [];
      for (let k = 0; k < count; k++) {
        if (ST.phase === 'menu') {
          g.update(1 / 30);
          g.render();
          out.push(g.canvas.toDataURL('image/jpeg', 0.84));
          ST.i++; meta.menuFrames++;
          if (meta.menuFrames >= ST.menuFrames) ST.phase = 'await-click';
          continue;
        }
        if (ST.phase === 'await-click') break;
        const p = g.players && g.players[0];
        if (!p) { g.update(FRAME_DT); g.render(); out.push(g.canvas.toDataURL('image/jpeg', 0.84)); ST.i++; continue; }
        if (!ST.finished && g.scene === 'result') {
          ST.finished = true;
          ST.resultHold = 40;
          const stats = (g.result && g.result.stats) || {};
          meta.finishAt = +(g.director ? g.director.time : 0).toFixed(1);
          meta.win = !!(g._pending ? g._pending.win : stats.win);
          meta.score = stats.score || (g._pending && g._pending.score) || null;
          meta.level = stats.level || (g._pending && g._pending.level) || null;
          meta.kills = stats.kills || (g._pending && g._pending.kills) || null;
          meta.evoNames = stats.evoNames || [];
        }
        if (ST.finished) {
          g.update(FRAME_DT); g.render();
          out.push(g.canvas.toDataURL('image/jpeg', 0.84));
          ST.i++; meta.frames++;
          ST.resultHold--;
          if (ST.resultHold <= 0) { ST.phase = 'done'; break; }
          continue;
        }
        // 记录关键时间点
        if (g.director) {
          if (meta.startRunAt == null) meta.startRunAt = +g.director.time.toFixed(1);
          if (g.boss && g.boss.state && g.boss.state !== 'idle' && meta.bossAt == null) {
            meta.bossAt = +g.director.time.toFixed(1); meta.bossType = g.boss.type || null;
          }
          for (const [inst, name] of [['cannon','连环炮阵'],['lightning','风暴之心'],['lantern','深渊诱灯'],['dolphin','鲸群'],['whirlpool','深渊潮汐'],['charge','破城冲角'],['frost','深渊寒潮'],['tentacle','深渊触须'],['mine','深渊雷区'],['beacon','焚天灯塔'],['ballista','鲸骨巨弩'],['whalesong','深渊鲸歌'],['trawl','深渊拖网'],['depthcharge','连环震爆'],['whaleoil','燃海鲸油']]) {
            if (p[inst] && p[inst].evolved && !meta.evolutions.some((e) => e.name === name)) {
              meta.evolutions.push({ t: +g.director.time.toFixed(1), name });
              if (meta.firstEvolve == null) meta.firstEvolve = +g.director.time.toFixed(1);
            }
          }
        }
        // 升级面板：先停留展示，再逐张自动选最优
        if (g.levelup && g.levelup.active) {
          if (ST.panelRef !== g.levelup.choices) { ST.panelRef = g.levelup.choices; ST.panelHold = 8; }
          if (ST.panelHold > 0) {
            ST.panelHold--;
            g.update(FRAME_DT); g.render();
            out.push(g.canvas.toDataURL('image/jpeg', 0.84)); ST.i++; meta.frames++;
            continue;
          }
          const lv = g.levelup; let idx = -1, best = -1;
          for (let j = 0; j < lv.choices.length; j++) {
            if (lv.canSelect && !lv.canSelect(j)) continue;
            if (lv.isPicked && lv.isPicked(j)) continue;
            const s = pickScore(g, p, lv.choices[j]);
            if (s > best) { best = s; idx = j; }
          }
          if (idx < 0) idx = 0;
          const ch = lv.choices[idx];
          if (meta.firstOpeningPanel == null && (g._choiceSource === 'opening_supply' || (g.director && g.director.time <= 6.2))) {
            meta.firstOpeningPanel = +g.director.time.toFixed(1);
          } else if (meta.firstNaturalPanel == null && g._choiceSource === 'natural') {
            meta.firstNaturalPanel = +g.director.time.toFixed(1);
          }
          g._pickChoice(idx);
          if (g.levelup && g.levelup.active) ST.panelHold = 5; // 双选第一张后停留 0.5s 展示 1/2
          g.update(1 / 30); g.render();
          out.push(g.canvas.toDataURL('image/jpeg', 0.84)); ST.i++; meta.frames++;
          continue;
        }
        // 契约卡：停留展示后拒绝（保留零扣收益路径）
        if (g.contracts && g.contracts.activeOffer) {
          const off = g.contracts.activeOffer;
          if (ST.offerId !== off.id) { ST.offerId = off.id; ST.offerHold = 15; }
          if (ST.offerHold > 0) {
            ST.offerHold--;
            g.update(FRAME_DT);
            if (g.contracts.activeOffer) g.contracts.activeOffer.t = 0.2;
            g.render();
            out.push(g.canvas.toDataURL('image/jpeg', 0.84)); ST.i++; meta.frames++;
            continue;
          }
          meta.contracts.push({ t: +(g.director ? g.director.time : 0).toFixed(1), id: off.id, decision: 'reject' });
          g.contracts.resolve(off.id, false, 'auto');
          ST.offerId = null;
        }
        steer(g, p);
        for (let s = 0; s < SUB; s++) { g.update(SUB_DT); if (p.ship && p.ship.hp < 9999) p.ship.invincible = p.ship.invincible; }
        g.render();
        out.push(g.canvas.toDataURL('image/jpeg', 0.84)); ST.i++; meta.frames++;
      }
      return { frames: out, done: ST.phase === 'done', phase: ST.phase, i: ST.i, meta: ST.meta };
    },
  };
})();
"""

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--html", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--work", required=True)
    ap.add_argument("--version", default="local")
    ap.add_argument("--keep-frames", action="store_true")
    args = ap.parse_args()
    work = pathlib.Path(args.work)
    frames_dir = work / "frames"
    if frames_dir.exists() and not args.keep_frames:
        shutil.rmtree(frames_dir)
    frames_dir.mkdir(parents=True, exist_ok=True)
    url = pathlib.Path(args.html).resolve().as_uri() + "?seed=p19firstrun&tlm=off"
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=CHROME, headless=True)
        ctx = browser.new_context(viewport={"width": 960, "height": 540})
        page = ctx.new_page(); page.set_default_timeout(300000)
        errs = []
        page.on("pageerror", lambda e: errs.append(("pageerror", str(e))))
        page.on("console", lambda m: errs.append(("console", m.text)) if m.type == "error" else None)
        page.on("requestfailed", lambda r: errs.append(("reqfail", r.url[:120])))
        page.goto(url, wait_until="load")
        page.wait_for_function("window.__game && window.__game._worldReady", timeout=120000)
        page.evaluate("window.__game.running=false; if(window.__game.images&&window.__game.images.ensureIcons)window.__game.images.ensureIcons()")
        page.wait_for_timeout(1800)
        page.evaluate(HELPER)
        page.evaluate("window.__FR.init()")
        fi = 0
        # 菜单帧
        res = page.evaluate("window.__FR.next(30)")
        def write_frames(frames):
            nonlocal fi
            for u in frames:
                (frames_dir / f"f{fi:04d}.jpg").write_bytes(base64.b64decode(u.split(",", 1)[1]))
                fi += 1
        write_frames(res["frames"])
        # 真实鼠标点击主菜单「起锚出海」
        box = page.evaluate("window.__FR.startButton()")
        if not box: raise RuntimeError("找不到主菜单起锚按钮")
        page.mouse.click(box["x"], box["y"])
        page.wait_for_timeout(50)
        clicked = page.evaluate("window.__FR.afterClick()")
        print("clicked:", clicked, "frame", fi)
        last_report = 0
        while True:
            res = page.evaluate("window.__FR.next(20)")
            write_frames(res["frames"])
            if res["meta"]["frames"] >= last_report + 100:
                last_report = res["meta"]["frames"]
                m = res["meta"]
                print(f"frames={fi} gameFrames={m['frames']} phase={res['phase']} elapsed~{(m['frames'])/FPS:.1f}s errs={len(errs)}")
            if res["done"] or (res["phase"] == "await-click"):
                meta = res["meta"]; break
        ctx.close(); browser.close()
    meta_out = dict(meta)
    meta_out.update({"fps": FPS, "frames": fi, "errs": errs[:10], "html": str(pathlib.Path(args.html).resolve()), "version": args.version})
    (work / "first-run-meta.json").write_text(json.dumps(meta_out, ensure_ascii=False, indent=2), encoding="utf-8")
    print("meta:", json.dumps(meta_out, ensure_ascii=False))
    subprocess.run(["ffmpeg", "-y", "-framerate", str(FPS), "-i", str(frames_dir / "f%04d.jpg"),
                    "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p",
                    "-movflags", "+faststart", args.out], check=True,
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    print("wrote", args.out, "frames", fi, "duration", round(fi / FPS, 1), "s")

if __name__ == "__main__":
    main()
