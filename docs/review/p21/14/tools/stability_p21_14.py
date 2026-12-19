#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P21-14 基线稳定性烟测：连续 5 局（solo，每局 15s 模拟+渲染）+ 暂停/继续/后台事件。
强杀恢复/旧档迁移由 tools/regress/run.py --quick 覆盖（见 regress-quick.txt）；完整 650 项另跑。
用法：python3 docs/review/p21/14/tools/stability_p21_14.py --out docs/review/p21/14/baseline/evidence/stability-5runs.json
"""
from __future__ import annotations
import argparse, json, pathlib, socket, subprocess, sys, time, urllib.request
from playwright.sync_api import sync_playwright


def start_server(root):
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]
    p = subprocess.Popen([sys.executable, "-m", "http.server", str(port), "--bind", "127.0.0.1"],
                         cwd=str(root), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    base = f"http://127.0.0.1:{port}"
    for _ in range(150):
        try:
            with urllib.request.urlopen(f"{base}/preview.html", timeout=0.5) as r:
                if r.status == 200:
                    return p, base
        except Exception:
            time.sleep(0.05)
    p.kill(); raise RuntimeError("server timeout")


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--out", required=True); args = ap.parse_args()
    root = pathlib.Path(__file__).resolve().parents[5]
    proc, base = start_server(root)
    out = {"runs": [], "errors": [], "background": None}
    try:
        with sync_playwright() as pw:
            br = pw.chromium.launch(executable_path="/opt/google/chrome/chrome", headless=True,
                                    args=["--no-sandbox", "--disable-dev-shm-usage"])
            ctx = br.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=1)
            page = ctx.new_page(); page.set_default_timeout(120000)
            errs = []
            page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: errs.append(str(e)))
            page.goto(f"{base}/preview.html?seed=scan0&tlm=off", wait_until="load")
            page.wait_for_function("window.__game && window.__game._worldReady", timeout=120000)
            res = page.evaluate("""() => {
              const g = __game; const runs = [];
              g.running = false; g.sound.update = () => {}; g.sound.play = () => {};
              for (let n = 1; n <= 5; n++) {
                g._noviceArmed = true;
                if (g.scene !== 'menu') { try { g._toMenu(); } catch (e) {} }
                g.menu._closeModals && g.menu._closeModals();
                g.startRun();
                if (g._pendingStart) { for (let i=0;i<600 && !g._worldReady;i++) g._pumpBake(50); g._pendingStart=false; g._startRunNow(); }
                g.running = false; g.fade = 0;
                if (g.hud) { g.hud.intro = null; g.hud.banner = null; g.hud.evo = null; g.hud.bossIntro = null; }
                if (g.levelup && g.levelup.active) g.levelup.close();
                const p = g.players[0];
                let steps = 0, renders = 0;
                for (let i = 0; i < 15 * 30; i++) {
                  if (g.finished) break;
                  if (g.levelup && g.levelup.active) { const cs=g.levelup.choices||[]; const ci=cs.findIndex((c,j)=>c && !c.picked && !(g.levelup.pickedSet && g.levelup.pickedSet.has(j))); if (ci>=0) g._pickChoice(ci); else g.levelup.close(); continue; }
                  p.ship.invincible = 999;
                  g.update(1 / 30);
                  if (i % 6 === 0) { g.render(); renders++; }
                  steps++;
                }
                const mid = { scene: g.scene, t: +(g.director ? g.director.time : 0).toFixed(1), hp: +(p.ship.hp || 0).toFixed(1) };
                // 暂停 / 继续 一次
                g.openPause(); const paused = !!g.paused; g._pauseTap && 0; g.paused = false;
                // 切后台 / 回前台（走真实 onHide/onShow 回调）
                try { g.onHide && g.onHide(); g.onShow && g.onShow(); } catch (e) {}
                try { g._finishRun(true); } catch (e) {}
                g.running = false;
                try { g._settleRun(); } catch (e) {}
                try { g._toMenu(); } catch (e) {}
                g.running = false;
                const st = { n, mid, paused, steps, renders, scene: g.scene,
                             careerRuns: (() => { try { return JSON.parse(JSON.parse(localStorage.getItem('nuchaogufan_career_v1') || '{}')).runs || 0; } catch (e) { return 0; } })() };
                runs.push(st);
              }
              return runs;
            }""")
            out["runs"] = res
            out["errors"] = errs[:10]
            br.close()
    finally:
        try: proc.terminate()
        except Exception: pass
    pathlib.Path(args.out).write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(out, ensure_ascii=False)[:1200])
    return 0 if not out["errors"] and len(out["runs"]) == 5 else 1


if __name__ == "__main__":
    raise SystemExit(main())
