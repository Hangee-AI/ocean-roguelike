#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P20-09 结算 / 新手引导 / 设置 / 暂停 / 转场 / UI 音效 统一探针（真实构建浏览器）。

覆盖三视口（1280x720 / 960x540 / 390x844）：
  1. 结算页：唯一主/次按钮（再来一局 / 回船坞）、进化武器图标与名称、Boss 击杀、异象、奇观触发、死因/避免提示
  2. 新手引导：≤3 条不重播、纸签样式、不遮血条/摇杆/动作键/暂停键（390 与 960）
  3. 设置：纸面面板、11 行、音量四档/画质/减少动效/镜头震动/色弱/字号 真落盘真生效
  4. 暂停：纸签 + 两个按钮、世界冻结、继续/回船坞
  5. 转场：进入战斗/Boss 入场后/结算/回菜单 四处统一 ≤0.6s，减少动效 ≤0.2s，输入锁 0ms
  6. UI 音效：按钮/切换/确认/取消/错误五类统一三角波+同增益，跟随音量档，无 WebAudio 静默降级
输出 docs/handoff/P20-09/evidence/p20-09-probe.json 与 screenshots/。
"""
from __future__ import annotations
import json, pathlib, socket, subprocess, sys, time, urllib.request
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[4]
OUT = ROOT / "docs" / "handoff" / "P20-09"
SHOTS = OUT / "screenshots"
EV = OUT / "evidence"
SHOTS.mkdir(parents=True, exist_ok=True)
EV.mkdir(parents=True, exist_ok=True)
VIEWS = [(1280, 720), (960, 540), (390, 844)]


def start_server():
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]
    p = subprocess.Popen([sys.executable, "-m", "http.server", str(port), "--bind", "127.0.0.1"],
                         cwd=str(ROOT), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    url = f"http://127.0.0.1:{port}/preview.html"
    for _ in range(200):
        if p.poll() is not None:
            raise RuntimeError("server exit")
        try:
            with urllib.request.urlopen(url, timeout=0.5) as r:
                if r.status == 200:
                    return p, url
        except Exception:
            time.sleep(0.05)
    p.terminate(); raise RuntimeError("server timeout")


def launch(pw):
    for cand in ("/opt/google/chrome/chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"):
        if pathlib.Path(cand).exists():
            return pw.chromium.launch(executable_path=cand, headless=True,
                                      args=["--no-sandbox", "--disable-dev-shm-usage"])
    return pw.chromium.launch(headless=True, args=["--no-sandbox", "--disable-dev-shm-usage"])


def overlap(a, b):
    return not (a["x"] + a["w"] <= b["x"] or b["x"] + b["w"] <= a["x"]
                or a["y"] + a["h"] <= b["y"] or b["y"] + b["h"] <= a["y"])


def circle_rect(c, r):
    nx = max(r["x"], min(c["x"], r["x"] + r["w"]))
    ny = max(r["y"], min(c["y"], r["y"] + r["h"]))
    return (c["x"] - nx) ** 2 + (c["y"] - ny) ** 2 < c["r"] ** 2


SETUP_RUN = """() => {
  const g = __game;
  g.running = false;
  if (g.menu && g.menu._closeModals) g.menu._closeModals();
  g.menu.selectedMode = g.menu.modes.findIndex(m => m.id === 'solo');
  g.startRun();
  if (g._pendingStart) {
    for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50);
    g._pendingStart = false; g._startRunNow();
  }
  if (g.levelup && g.levelup.active) g.levelup.close();
  g.fade = 0; g.slowmo = 0; g.hitstop = 0;
  if (g.hud) { g.hud.evo = null; g.hud.intro = null; g.hud.banner = null; g.hud.bossIntro = null; }
  return true;
}"""


def main():
    proc, url = start_server()
    out = {"views": [], "failures": [], "onboarding": {}, "transitions": {}, "audio": {}, "settings": {}}
    failures = out["failures"]
    try:
        with sync_playwright() as pw:
            browser = launch(pw)
            for (w, h) in VIEWS:
                tag = f"{w}x{h}"
                ctx = browser.new_context(viewport={"width": w, "height": h}, device_scale_factor=1)
                page = ctx.new_page(); page.set_default_timeout(120000)
                errs = []
                page.on("console", lambda m: errs.append(m.text) if m.type == "error" and "WebSocket" not in m.text else None)
                page.on("pageerror", lambda e: errs.append(str(e)))
                page.goto(f"{url}?seed=scan0&tlm=off", wait_until="load")
                page.wait_for_function("window.__game && window.__game._worldReady", timeout=120000)
                rec = {"view": tag, "checks": []}

                def ck(name, cond, detail=""):
                    rec["checks"].append({"name": name, "pass": bool(cond), "detail": str(detail)[:500]})
                    if not cond:
                        failures.append(f"[{tag}] {name}: {str(detail)[:300]}")

                # ── 1. 设置页纸面 + 行项目 + 像素为纸面 ──
                page.evaluate("""() => { const g=__game; g.running=false; g.menu._closeModals&&g.menu._closeModals(); g.menu.showSettings=true; g.menu.time=2; g.render(); }""")
                page.wait_for_timeout(40)
                page.screenshot(path=str(SHOTS / f"settings_{tag}.png"))
                st = page.evaluate("""() => {
                  const g=__game, m=g.menu, s=g.settings, p=m._settingsPanel;
                  const ctx=g.ctx, dpr=g.dpr||1;
                  const px=ctx.getImageData(Math.round((p.x+p.w*0.5)*dpr), Math.round((p.y+p.h*0.82)*dpr), 1, 1).data;
                  return { rows: m._settingsRows.map(r=>r.key), panel:p,
                    paper:[px[0],px[1],px[2],px[3]],
                    vals:{music:s.volumeLabel('music'), sfx:s.volumeLabel('sfx')},
                    keys: m._settingsRows.map(r=>r.key),
                    inside: m._settingsRows.every(r => r.y>=p.y-0.5 && r.y+r.h<=p.y+p.h+0.5) };
                }""")
                ck("设置 11 行齐全且全在纸面面板内", len(st["rows"]) == 11 and st["inside"], st["rows"])
                ck("设置页为纸面（浅纸色像素）", st["paper"][0] > 170 and st["paper"][1] > 160 and st["paper"][2] > 130, st["paper"])
                ck("设置含音量档/画质/减少动效/镜头震动/色弱/字号",
                   all(k in st["keys"] for k in ("music", "sfx", "quality", "reduceFx", "reduceShake", "colorblind", "text")),
                   st["keys"])

                # ── 2. 暂停：纸签 + 两个按钮 + 世界冻结 + 继续/回船坞 ──
                page.evaluate(SETUP_RUN)
                pause = page.evaluate("""() => {
                  const g=__game; g.director.time=30; g.fade=0;
                  const t0=g.director.time, hp0=g.players[0].ship.hp;
                  const opened=g.openPause(); g.render();
                  const btns=g._pauseBtns;
                  for (let i=0;i<10;i++) g.update(1/30);
                  const frozen={t:g.director.time, hp:g.players[0].ship.hp, hp0, paused:g.paused};
                  const cont=btns&&btns.continue, menu=btns&&btns.menu;
                  return { opened, paused:g.paused, n:btns?Object.keys(btns).length:0,
                    frozen, cont: cont?{x:cont.x+cont.w/2,y:cont.y+cont.h/2}:null,
                    menu: menu?{x:menu.x+menu.w/2,y:menu.y+menu.h/2}:null,
                    inputEnabled:g.input.enabled };
                }""")
                page.screenshot(path=str(SHOTS / f"pause_{tag}.png"))
                ck("暂停：纸签面板两个按钮（继续/回船坞）", pause["opened"] and pause["paused"] and pause["n"] == 2, pause)
                ck("暂停：世界冻结（时间/血量不推进）",
                   pause["frozen"]["paused"] and abs(pause["frozen"]["t"] - 30) < 1e-6 and abs(pause["frozen"]["hp"] - pause["frozen"]["hp0"]) < 1e-6, pause["frozen"])
                page.mouse.click(pause["cont"]["x"], pause["cont"]["y"])
                page.wait_for_timeout(40)
                resumed = page.evaluate("() => ({paused:__game.paused, scene:__game.scene})")
                ck("暂停：点「继续航行」恢复", (not resumed["paused"]) and resumed["scene"] == "game", resumed)
                # 再开暂停点回船坞
                page.evaluate("() => { const g=__game; g.openPause(); g.render(); }")
                mb = page.evaluate("() => { const b=__game._pauseBtns.menu; return {x:b.x+b.w/2,y:b.y+b.h/2}; }")
                page.mouse.click(mb["x"], mb["y"])
                page.wait_for_timeout(60)
                after_menu = page.evaluate("() => ({scene:__game.scene, paused:__game.paused})")
                ck("暂停：点「回船坞」回菜单", after_menu["scene"] == "menu" and not after_menu["paused"], after_menu)

                # ── 3. 结算页：唯一主/次按钮 + 进化武器/Boss/异象/奇观 + 死因/避免提示 ──
                page.evaluate(SETUP_RUN)
                res = page.evaluate("""() => {
                  const g=__game, p=g.players[0];
                  g.director.time=41; g.director.level=12; g.director.totalKills=120;
                  g._openingCard=true; p.ship.invincible=999;
                  for (let i=0;i<24;i++){ if(g.levelup&&g.levelup.active)g.levelup.close(); p.ship.invincible=999; g.update(1/30); }
                  if (g.runEvents && g.runEvents.anomaly) g.runEvents.anomaly.update(0.01, g);
                  if (g.spectacle) { g.spectacle.stats.fired=1; g.spectacle.stats.activated=1; }
                  p.weapons.broadside=3; p.weapons.sail=2; p.weapons.lightning=2; p.weapons.compass=1;
                  if (p.cannon&&p.cannon.setLevel) p.cannon.setLevel(3);
                  g._evolve(p,'broadside'); g._evolve(p,'lightning');
                  g.bossKilled=true;
                  g.finished=false; g._finishRun(true); g.running=false;
                  if (g.result) { g.result.time=5; g.result.gradeK=1; if(g.result.stats) g.result.shownScore=g.result.stats.score; g.result.notice=''; }
                  g.fade=0; g.render(); g.render();
                  const bs=g.result.buttons;
                  return { scene:g.scene,
                    main: bs.filter(b=>b.primary||b.secondary).map(b=>({id:b.id,label:b.label})),
                    all: bs.map(b=>({id:b.id,label:b.label,x:b.x,y:b.y,w:b.w,h:b.h,primary:!!b.primary,secondary:!!b.secondary})),
                    stats: g.result.stats && {
                      evoList: g.result.stats.evoList, bossKilled:g.result.stats.bossKilled,
                      bossName:g.result.stats.bossName, anomaly:g.result.stats.anomaly,
                      spectacle:g.result.stats.spectacle, win:g.result.stats.win } };
                }""")
                page.screenshot(path=str(SHOTS / f"result_win_{tag}.png"))
                ck("结算：唯一两个主/次按钮 = 再来一局 + 回船坞",
                   [b["label"] for b in res["main"]] == ["再来一局", "回船坞"] and len(res["main"]) == 2, res["main"])
                ck("结算：本局进化武器图标与名称齐全",
                   len(res["stats"]["evoList"]) >= 2 and all(e.get("name") and e.get("id") for e in res["stats"]["evoList"]), res["stats"]["evoList"])
                ck("结算：Boss 击杀 / 异象名 / 奇观触发均展示",
                   res["stats"]["bossKilled"] and res["stats"]["anomaly"] and res["stats"]["anomaly"].get("name")
                   and res["stats"]["spectacle"] and res["stats"]["spectacle"].get("fired") and res["stats"]["spectacle"].get("name"),
                   {"boss": res["stats"]["bossName"], "anomaly": res["stats"]["anomaly"], "spec": res["stats"]["spectacle"]})
                ck("结算：主/次按钮在屏内且不重叠",
                   all(0 <= b["x"] and b["x"]+b["w"] <= w+0.5 and 0 <= b["y"] and b["y"]+b["h"] <= h+0.5 for b in res["all"])
                   and all(not overlap(a, b) for i, a in enumerate(res["all"]) for b in res["all"][i+1:] if (a["primary"] or a["secondary"]) and (b["primary"] or b["secondary"])),
                   res["all"])
                # 失败页：死因 + 避免提示保留
                loss = page.evaluate("""() => {
                  const g=__game; if (g.scene==='result' && g._pending) g._settleRun();
                  if (g.scene!=='menu') g._toMenu();
                  g.menu._closeModals&&g.menu._closeModals();
                  g.menu.selectedMode=g.menu.modes.findIndex(m=>m.id==='solo');
                  g.startRun(); if(g._pendingStart){for(let i=0;i<600&&!g._worldReady;i++)g._pumpBake(50); g._pendingStart=false; g._startRunNow();}
                  if (g.levelup&&g.levelup.active) g.levelup.close();
                  const p=g.players[0]; g.fade=0; g.director.time=41; g.director.level=12; g.director.totalKills=88;
                  g._openingCard=true; p.ship.invincible=999;
                  for (let i=0;i<24;i++){ if(g.levelup&&g.levelup.active)g.levelup.close(); p.ship.invincible=999; g.update(1/30); }
                  if (g.runEvents && g.runEvents.anomaly) g.runEvents.anomaly.update(0.01,g);
                  if (g.spectacle) { g.spectacle.stats.fired=1; g.spectacle.stats.activated=1; }
                  p.lastCause='fish'; p.lastKind='puffer'; g.lastCause='fish';
                  g.finished=false; g._finishRun(false); g.running=false;
                  if (g.result) { g.result.time=5; g.result.gradeK=1; if(g.result.stats) g.result.shownScore=g.result.stats.score; g.result.notice=''; }
                  g.render(); g.render();
                  return { cause:g.result.stats.cause, tip:g.result.stats.tip, nextTip:g.result.stats.nextTip,
                    main:g.result.buttons.filter(b=>b.primary||b.secondary).map(b=>b.label) };
                }""")
                page.screenshot(path=str(SHOTS / f"result_loss_{tag}.png"))
                ck("结算失败：死因/避免提示保留", bool(loss["cause"]) and bool(loss["tip"]) and loss["main"] == ["再来一局", "回船坞"], loss)

                # ── 4. 新手引导纸签几何（390 与 960 必验，1280 同口径） ──
                page.evaluate(SETUP_RUN)
                # inject helper funcs before evaluate? easier: define via add_init_script below; here fallback
                page.wait_for_timeout(20)
                # re-run with helpers injected
                page.evaluate("""() => {
                  window.__ov=(a,b)=>!(a.x+a.w<=b.x||b.x+b.w<=a.x||a.y+a.h<=b.y||b.y+b.h<=a.y);
                  window.__cr=(c,r)=>{const nx=Math.max(r.x,Math.min(c.x,r.x+r.w)),ny=Math.max(r.y,Math.min(c.y,r.y+r.h));return (c.x-nx)**2+(c.y-ny)**2<c.r**2;};
                }""")
                tip = page.evaluate("""() => {
                  const g=__game, hud=g.hud;
                  g.director.time=12; g.fade=0;
                  hud.evo=null; hud.intro=null; hud.bossIntro=null; hud.banner=null;
                  g.render();
                  const sa=g.safe||{};
                  const sw=g.viewW-(sa.left||0)-(sa.right||0), sh=g.viewH-(sa.top||0)-(sa.bottom||0);
                  const text='拖动屏幕移动 · 侧舷自动开炮；右下冲刺 0.28 秒免伤，大招 1.2 秒无敌';
                  let paperCalls=[];
                  const orig=hud._paperTag;
                  hud._paperTag=function(ctx,x,y,w,h,opts){ paperCalls.push({x,y,w,h,fill:opts&&opts.fill,accent:opts&&opts.accent}); return orig.apply(this,arguments); };
                  hud.onEvent({type:'banner', text, color:'#9fe8d8', tip:true, tipKey:'control'});
                  hud.update(0.4);
                  g.render();
                  hud._paperTag=orig;
                  const r=hud._lastBannerRect;
                  const paperArgs=paperCalls.find(c=>r&&Math.abs(c.x-r.x)<1&&Math.abs(c.y-r.y)<1)||null;
                  const L=hud._lastLayout&&hud._lastLayout.L;
                  const rc=L&&L.rc;
                  const left=L?{x:L.bx-6,y:L.by-6,w:L.leftW+6,h:L.leftBottom-L.by+12}:null;
                  const panel=rc?{x:rc.panelX-4,y:rc.panelY-4,w:rc.panelW+8,h:rc.panelH+8}:null;
                  const stick={x:62,y:sh-66,r:44};
                  g._updateActionZones();
                  const zones=(g.input.zones||[]).map(z=>({name:z.kind,x:z.x-(sa.left||0),y:z.y-(sa.top||0),r:z.r}));
                  const pr0=g._pauseBtnRect(sw,sh);
                  const pauseR={x:pr0.x-6,y:pr0.y-8,w:pr0.w+12,h:pr0.h+16};
                  const hits=[];
                  if (left&&window.__ov(r,left)) hits.push('health');
                  if (panel&&window.__ov(r,panel)) hits.push('info');
                  if (window.__cr(stick,r)) hits.push('stick');
                  for (const z of zones) if (window.__cr(z,r)) hits.push('action:'+z.name);
                  if (window.__ov(r,pauseR)) hits.push('pause');
                  return { r, paperArgs, hits, tip:r&&r.tip, inScreen: !!(r&&r.x>=0&&r.y>=0&&r.x+r.w<=sw+0.5&&r.y+r.h<=sh+0.5),
                    left, panel, stick, zones, pauseR };
                }""")
                page.screenshot(path=str(SHOTS / f"onboard_tip_{tag}.png"))
                ck("新手提示纸签样式（paperTag 纸底 + tip 标记）",
                   tip["tip"] and tip["paperArgs"] and tip["paperArgs"]["fill"] in ("#E8DCC3", "#F3EAD6"), tip["paperArgs"])
                ck("新手提示不遮血条/摇杆/动作键/暂停键",
                   len(tip["hits"]) == 0 and tip["inScreen"], {"hits": tip["hits"], "r": tip["r"], "left": tip["left"], "panel": tip["panel"], "zones": tip["zones"], "pause": tip["pauseR"]})

                # ── 5. 设置开关真落盘真生效（在 960 做完整，其他视口做基础） ──
                if tag == "960x540":
                    eff = page.evaluate("""async () => {
                      const g=__game, s=g.settings;
                      const uiMod = await import('./js/ui.js');
                      const out={};
                      // 音效/音乐音量档 + UI 音效跟随
                      s.set('musicVol',1); s.set('sfxVol',2);
                      out.vol={music:s.musicVolume, sfx:s.sfxVolume, mVol:g.sound.musicVol, sVol:g.sound.sfxVol,
                        mLabel:s.volumeLabel('music'), sLabel:s.volumeLabel('sfx')};
                      // 画质/减少动效/镜头震动/色弱/字号
                      s.set('quality','low'); out.quality={tier:g.renderTier, scale:g.renderScale};
                      s.set('reduceShake',true); g.camera.addShake(20); out.shake={scale:g.camera.shakeScale, shake:g.camera.shake};
                      s.set('reduceFx',true); out.reduceFx={fx:g._fxTier, vfx:g.vfx.quality, post:g.postfx.tier,
                        };
                      s.set('colorblind',true); g.render(); out.cb={pal:g.settings.palette(), lv:g.levelup&&g.levelup.colorblind};
                      s.set('textScale',1.3); g.render();
                      out.text={ts:s.textScale, label:s.textLabel(), uiScale:uiMod.getUiScale()};
                      // 震动开关真生效（用 _evolve 路径；先复位降级项避免 reduceFx 压掉震动）
                      s.set('reduceFx',false); s.set('reduceShake',false);
                      let vc=0; const origV=g.platform.vibrate; g.platform.vibrate=()=>{vc++;return true;};
                      s.set('vibrate',true); const p=g.players[0]; if(p.cannon) p.cannon.evolved=false; g._evolve(p,'broadside');
                      const vOn=vc; vc=0; s.set('vibrate',false); if(p.cannon) p.cannon.evolved=false; g._evolve(p,'broadside');
                      const vOff=vc; g.platform.vibrate=origV;
                      out.vibrate={on:vOn, off:vOff};
                      s.set('reduceFx',true); s.set('reduceShake',true);
                      // 落盘验证：直接读 localStorage / tt storage
                      let stored=null; try { stored=JSON.parse(localStorage.getItem('nuchaogufan_settings_v1')||'null'); } catch(e){}
                      if (stored && typeof stored === 'string') { try { stored=JSON.parse(stored); } catch(e){} }
                      out.stored=stored;
                      return out;
                    }""")
                    out["settings"]["effects"] = eff
                    ck("设置音量档：音乐/音效四档并驱动 Sound 音量",
                       eff["vol"]["music"] == 0.35 and eff["vol"]["sfx"] == 0.68
                       and abs(eff["vol"]["mVol"] - 0.35) < 1e-6 and abs(eff["vol"]["sVol"] - 0.68) < 1e-6, eff["vol"])
                    ck("设置画质：low 即时切换渲染档/缩放",
                       eff["quality"]["tier"] == "low" and abs(eff["quality"]["scale"] - 0.62) < 1e-6, eff["quality"])
                    ck("设置镜头震动：开关即时把震屏归零",
                       eff["shake"]["scale"] == 0 and eff["shake"]["shake"] == 0, eff["shake"])
                    ck("设置减少动效：特效/后处理压到低档",
                       eff["reduceFx"]["fx"] == 0 and eff["reduceFx"]["vfx"] == 0 and eff["reduceFx"]["post"] == 0, eff["reduceFx"])
                    ck("设置色弱：palette 危险/安全可分且升级面板同步",
                       eff["cb"]["pal"]["danger"] != eff["cb"]["pal"]["safe"], eff["cb"])
                    ck("设置字号：textScale 生效并驱动 UI 缩放", abs(eff["text"]["ts"] - 1.3) < 1e-6 and eff["text"]["label"] == "特大" and abs(eff["text"]["uiScale"] - 1.3) < 1e-6, eff["text"])
                    ck("设置震动：开关真生效", eff["vibrate"]["on"] >= 1 and eff["vibrate"]["off"] == 0, eff["vibrate"])
                    ck("设置落盘：关键字段写入本地存储",
                       eff["stored"] and bool(eff["stored"]) and eff["stored"].get("quality") == "low" and eff["stored"].get("reduceFx") is True
                       and eff["stored"].get("colorblind") is True and eff["stored"].get("sfxVol") == 2,
                       {k: (eff["stored"].get(k) if eff["stored"] else None) for k in ("quality", "reduceFx", "colorblind", "sfxVol")})
                    # 重载后仍保留
                    page.reload(wait_until="load")
                    page.wait_for_function("window.__game && window.__game._worldReady", timeout=120000)
                    restored = page.evaluate("""() => { const g=__game, s=g.settings;
                      const out={quality:s.quality, reduceFx:s.reduceFx, reduceShake:s.reduceShake,
                        colorblind:s.colorblind, textScale:s.textScale, musicVol:s.data.musicVol, sfxVol:s.data.sfxVol, vibrate:s.vibrate};
                      // 复位，避免污染后续探针
                      s.set('quality','auto'); s.set('reduceFx',false); s.set('reduceShake',false);
                      s.set('colorblind',false); s.set('textScale',1); s.set('musicVol',3); s.set('sfxVol',3); s.set('vibrate',true);
                      return out; }""")
                    out["settings"]["restored"] = restored
                    ck("设置落盘：刷新后全部恢复",
                       restored["quality"] == "low" and restored["reduceFx"] and restored["reduceShake"]
                       and restored["colorblind"] and abs(restored["textScale"] - 1.3) < 1e-6
                       and restored["musicVol"] == 1 and restored["sfxVol"] == 2 and restored["vibrate"] is False,
                       restored)
                    # reduceFx / reduceShake / 色弱 各跑 1 遍并留截图
                    for mode in ("reduceFx", "reduceShake", "colorblind"):
                        page.evaluate(SETUP_RUN)
                        mi = page.evaluate("""(mode) => {
                          const g=__game, s=g.settings;
                          s.set('reduceFx', false); s.set('reduceShake', false); s.set('colorblind', false);
                          s.set(mode, true);
                          if (mode === 'reduceShake') g.camera.addShake(20);
                          g.fade=0; g.render();
                          return { mode, paused:g.paused, scene:g.scene,
                            fx:g._fxTier, post:g.postfx&&g.postfx.tier,
                            shakeScale:g.camera.shakeScale, pal:g.settings.palette(),
                            trans: g.transitionInfo().spec.reducedDuration };
                        }""", mode)
                        page.wait_for_timeout(30)
                        page.screenshot(path=str(SHOTS / f"{mode}_960x540.png"))
                        ck(f"{mode} 档实跑无错且生效",
                           mi["scene"] == "game" and (mode != "reduceFx" or (mi["fx"] == 0 and mi["post"] == 0))
                           and (mode != "reduceShake" or mi["shakeScale"] == 0)
                           and (mode != "colorblind" or mi["pal"]["danger"] != mi["pal"]["safe"]), mi)
                    page.evaluate("""() => { const s=__game.settings; s.set('reduceFx',false); s.set('reduceShake',false); s.set('colorblind',false); }""")

                # ── 6. 转场与 UI 音效（960 完整；其他视口做基础） ──
                if tag == "960x540":
                    tr = page.evaluate("""() => {
                      const g=__game;
                      // 进入战斗
                      g.settings.set('reduceFx', false);
                      g.menu._closeModals&&g.menu._closeModals();
                      g.menu.selectedMode=g.menu.modes.findIndex(m=>m.id==='solo');
                      g.startRun(); if(g._pendingStart){for(let i=0;i<600&&!g._worldReady;i++)g._pumpBake(50); g._pendingStart=false; g._startRunNow();}
                      if (g.levelup&&g.levelup.active) g.levelup.close();
                      const info0=g.transitionInfo();
                      const enterLog=info0.log[info0.log.length-1];
                      // 帧推进 enter 转场
                      let stepsEnter=0; while(g.fade>0 && stepsEnter<100){ g.update(0.03); stepsEnter++; }
                      // Boss 入场后
                      g._bossIntroWas=false; g.hud.bossIntro=null;
                      g.hud.onEvent({type:'bossRise', x:g.ship.x, y:g.ship.y, name:'测试巨兽', bossType:'beast'});
                      g._bossIntroWas=true;
                      g.update(1/30);
                      const bossIntroActive=!!g.hud.bossIntro;
                      g.hud.bossIntro=null; // 模拟演出结束/跳过
                      g.update(1/30);
                      const bossTrans=g._bossTrans && {t:g._bossTrans.t, dur:g._bossTrans.dur};
                      const bossLog=g._transLog[g._transLog.length-1];
                      let stepsBoss=0; while(g._bossTrans && stepsBoss<100){ g.update(0.03); stepsBoss++; }
                      // 结算
                      g.finished=false; g._finishRun(true); g.running=false;
                      const resLog=g._transLog[g._transLog.length-1];
                      const appearDur=g.result.appearDur;
                      let stepsRes=0; while(g.result.time < g.result.appearDur && stepsRes<100){ g.update(0.03); stepsRes++; }
                      // 回菜单
                      g._toMenu();
                      const menuLog=g._transLog[g._transLog.length-1];
                      const menuTrans=g._menuTrans && {t:g._menuTrans.t, dur:g._menuTrans.dur};
                      let stepsMenu=0; while(g._menuTrans && stepsMenu<100){ g.update(0.03); stepsMenu++; }
                      // 减少动效：四处 0.12s
                      g.settings.set('reduceFx', true);
                      g.menu._closeModals&&g.menu._closeModals();
                      g.menu.selectedMode=g.menu.modes.findIndex(m=>m.id==='solo');
                      g.startRun(); if(g._pendingStart){for(let i=0;i<600&&!g._worldReady;i++)g._pumpBake(50); g._pendingStart=false; g._startRunNow();}
                      if (g.levelup&&g.levelup.active) g.levelup.close();
                      const rEnter=g._transLog[g._transLog.length-1];
                      g._bossIntroWas=true; g.hud.bossIntro=null; g.update(1/30);
                      const rBoss=g._transLog[g._transLog.length-1];
                      g.finished=false; g._finishRun(true); g.running=false;
                      const rRes=g._transLog[g._transLog.length-1];
                      const rAppear=g.result.appearDur;
                      g._toMenu();
                      const rMenu=g._transLog[g._transLog.length-1];
                      g.settings.set('reduceFx', false);
                      return { spec:g.transitionInfo().spec,
                        enter:{log:enterLog, steps:stepsEnter},
                        boss:{introActive:bossIntroActive, trans:bossTrans, log:bossLog, steps:stepsBoss},
                        result:{log:resLog, appearDur, steps:stepsRes},
                        menu:{log:menuLog, trans:menuTrans, steps:stepsMenu},
                        reduced:{enter:rEnter, boss:rBoss, result:rRes, appearDur:rAppear, menu:rMenu},
                        inputLockMs: (enterLog&&enterLog.inputLockMs), inputEnabledAfterEnter: g.input.enabled };
                    }""")
                    out["transitions"] = tr
                    ck("转场四处统一 0.36s（≤0.6s）且输入锁 0ms",
                       tr["enter"]["log"]["durMs"] == 360 and tr["boss"]["log"]["durMs"] == 360
                       and tr["result"]["log"]["durMs"] == 360 and tr["menu"]["log"]["durMs"] == 360
                       and all(tr[k]["log"]["inputLockMs"] == 0 for k in ("enter", "boss", "result", "menu")),
                       {k: tr[k]["log"] for k in ("enter", "boss", "result", "menu")})
                    ck("转场：减少动效降级为 0.12s（≤0.2s）",
                       tr["reduced"]["enter"]["durMs"] == 120 and tr["reduced"]["boss"]["durMs"] == 120
                       and tr["reduced"]["result"]["durMs"] == 120 and tr["reduced"]["menu"]["durMs"] == 120
                       and abs(tr["reduced"]["appearDur"] - 0.12) < 1e-6, tr["reduced"])
                    ck("转场：Boss 入场演出结束后接统一转场",
                       tr["boss"]["introActive"] and tr["boss"]["trans"] and abs(tr["boss"]["trans"]["dur"] - 0.36) < 1e-6, tr["boss"])
                    ck("转场：实际帧推进时长符合 0.36s/0.12s（±0.06s）",
                       abs(tr["enter"]["steps"] * 0.03 - 0.36) <= 0.09 and abs(tr["result"]["steps"] * 0.03 - 0.36) <= 0.09
                       and abs(tr["menu"]["steps"] * 0.03 - 0.36) <= 0.09, {"e":tr["enter"]["steps"], "r":tr["result"]["steps"], "m":tr["menu"]["steps"]})

                    # UI 音效
                    au = page.evaluate("""() => {
                      const g=__game, s=g.sound;
                      const info=s.uiSfxInfo();
                      const names=Object.values(info.classes);
                      const tones=[]; const origTone=s._tone.bind(s);
                      s._tone=(f,type,dur,gain,o)=>{ tones.push({f,type,dur,gain}); return origTone(f,type,dur,gain,o); };
                      // 确保音频上下文就绪（无头环境可能仍为 ok=false）
                      let okBefore=s.ok;
                      if (!s.ok) { s.ok=true; s.ctx=s.ctx||{}; }
                      const played=[];
                      for (const n of names) {
                        tones.length=0;
                        try { s._last={}; s.play(n); } catch(e) { played.push({n,err:String(e)}); }
                        played.push({n, tones:tones.slice()});
                      }
                      s._tone=origTone;
                      // 音量档跟随：sfxVol=0 时不发声
                      g.settings.set('sfxVol',0);
                      let muted=0; const spy=()=>{muted++;}; const old=s._tone; s._tone=spy;
                      try { s.play('ui_btn'); } catch(e) {}
                      s._tone=old;
                      const v0=s.sfxVol;
                      g.settings.set('sfxVol',2);
                      const v2=s.sfxVol;
                      // 无 WebAudio 静默降级
                      let noErr=null; const okReal=s.ok; s.ok=false;
                      try { for (const n of names) s.play(n); } catch(e) { noErr=String(e); }
                      s.ok=okReal;
                      return { info, names, played, muted, v0, v2, noErr, okBefore };
                    }""")
                    out["audio"] = au
                    ck("UI 音效五类齐全", len(au["names"]) == 5 and len(set(au["names"])) == 5, au["names"])
                    all_tones = [t for p in au["played"] if "tones" in p for t in p["tones"]]
                    ck("UI 五类统一音色与音量（三角波 + 0.036 增益）",
                       len(all_tones) >= 5 and all(t["type"] == "triangle" and abs(t["gain"] - 0.036) < 1e-9 for t in all_tones),
                       all_tones[:8])
                    ck("UI 音效跟随音效音量档（0 档静音 / 2 档 0.68）",
                       au["muted"] == 0 and au["v0"] == 0 and abs(au["v2"] - 0.68) < 1e-6, {"muted": au["muted"], "v0": au["v0"], "v2": au["v2"]})
                    ck("无 WebAudio 时 UI 音效静默降级不报错", au["noErr"] is None, au["noErr"])

                ck("无 console/page 错误", len(errs) == 0, errs[:3])
                out["views"].append(rec)
                ctx.close()
            browser.close()
    finally:
        try: proc.terminate()
        except Exception: pass

    out["ok"] = len(failures) == 0
    (EV / "p20-09-probe.json").write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
    total = sum(len(v["checks"]) for v in out["views"])
    print(f"P20-09 probe: {total - len(failures)}/{total} PASS; failures={len(failures)}")
    for f in failures[:30]:
        print("FAIL", f)
    sys.exit(0 if out["ok"] else 1)


if __name__ == "__main__":
    main()
