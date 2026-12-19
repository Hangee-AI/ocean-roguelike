#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P21-10 审计证据探针（只读，不改游戏逻辑）。

检查：
  1) 首局 0–15s 提示：珊瑚目标/船型规则/新手引导是否被高优先级提示顶掉、是否补播
  2) 船型选择「设为在用」重开页面后是否保持
  3) 主菜单「下一步」与 Boss Rush 解锁口径状态
  4) 首局结算 nextStep 文案
用法：
  python3 docs/review/p21/10/tools/probe_p21_10.py --root . --out docs/review/p21/10/probe-after.json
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
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", default=".")
    ap.add_argument("--out", required=True)
    args = ap.parse_args()
    root = pathlib.Path(args.root).resolve()
    proc, base = start_server(root)
    out = {}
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
            page.evaluate("""async () => {
              const g=__game; g.running=false; g.sound.update=()=>{}; g.sound.play=()=>{};
              try{await document.fonts.ready}catch(e){}
              g.menu.time=4; g.render();
            }""")
            out["menu"] = page.evaluate("""() => {
              const m=__game.menu;
              const n=m._nextUnlockInfo();
              const st=m._modeEntryState('boss_rush');
              return { nextUnlock:n,
                bossRush:{ unlocked:st.unlocked, status:st.status, condText:st.condText, condition:st.condition, progress:st.progress,
                           mode:{ id: st.mode && st.mode.id, locked: st.mode && st.mode.locked } } };
            }""")
            # 船型切换 → 重开页面
            sel = page.evaluate("""() => {
              const m=__game.menu;
              const i=m._shipRoster().findIndex(s=>s.id==='ram');
              m.showShipViewer=true; m.shipFocus=i; m._shipUseFocused();
              return { selectedShip:m.selectedShip, current:m.currentShipId(), msg:m._shipMsg };
            }""")
            out["shipSelect"] = sel
            p2 = ctx.new_page(); p2.set_default_timeout(120000)
            p2.goto(f"{base}/preview.html?seed=scan0&tlm=off", wait_until="load")
            p2.wait_for_function("window.__game && window.__game._worldReady", timeout=120000)
            out["shipAfterReload"] = p2.evaluate("() => ({ selectedShip:__game.menu.selectedShip, current:__game.menu.currentShipId() })")
            p2.close()
            # 首局 0–15s 横幅
            page.evaluate("""() => {
              const g=__game; g.running=false; g._noviceArmed=true; g.startRun();
            }""")
            out["openingBanners"] = page.evaluate("""() => {
              const g=__game, h=g.hud, logs=[], rendered=[];
              const origSet=h._setBanner.bind(h);
              h._setBanner=function(text,color,dur,priority,tip){
                logs.push({t:+(g.director.time||0).toFixed(2), text:String(text).slice(0,60), priority:priority||0, tip:!!tip,
                           replaced: !!(h.banner && h.banner.t>0 && (h.banner.priority||0)>(priority||0))});
                return origSet(text,color,dur,priority,tip);
              };
              const origRender=h._renderBanner ? h._renderBanner.bind(h) : null;
              if (origRender) {
                h._renderBanner=function(ctx,...a){ if(h.banner && h.banner.t>0 && !h.intro) rendered.push({t:+(g.director.time||0).toFixed(2), text:String(h.banner.text).slice(0,60)}); return origRender(ctx,...a); };
              }
              g.sound.update=()=>{}; g.sound.play=()=>{};
              for(let i=0;i<15*30;i++){
                if(g.levelup&&g.levelup.active){ g._pickChoice(0); }
                g.director.time=i/30;
                g.update(1/30);
                g.events.length=0;
                if(i%2===0) g.render();
              }
              return { logs, rendered: rendered.slice(0,20), queue:(h._bannerQ||[]).map(b=>String(b.text).slice(0,50)),
                       shipRule: g._shipRuleBanner ? { done: g._shipRuleBanner.done, text: g._shipRuleBanner.text } : null,
                       onboarding: { seen: g.onboarding._seen, active: g.onboarding.active } };
            }""")
            out["errors"] = errs[:5]
            br.close()
    finally:
        proc.terminate()
    pathlib.Path(args.out).write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(out, ensure_ascii=False)[:1200])


if __name__ == "__main__":
    main()
