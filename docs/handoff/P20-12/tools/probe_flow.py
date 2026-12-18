#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P20-12 全流程三视口探针（只读，不改游戏逻辑）。

覆盖：主菜单 → 海图(剧情卡/航路卡/启航) → 船坞 → 船型 → 图鉴(16页签) → 模式 → 开局
      → 升级三选 → 首次进化 → Boss → 结算 → 重开。
逐屏输出：声明矩形 / 有效热区(>=44) / 越界 / 互压 / elementFromPoint 命中栈 / 截图。
"""
from __future__ import annotations
import json, pathlib, socket, subprocess, sys, time, urllib.request
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[4]
OUT = ROOT / "docs" / "handoff" / "P20-12"
EV = OUT / "evidence"
SHOTS = OUT / "screens"
EV.mkdir(parents=True, exist_ok=True)
SHOTS.mkdir(parents=True, exist_ok=True)
VIEWS = [(1280, 720), (960, 540), (390, 844)]


def start_server():
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]
    p = subprocess.Popen([sys.executable, "-m", "http.server", str(port), "--bind", "127.0.0.1"],
                         cwd=str(ROOT), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    base = f"http://127.0.0.1:{port}"
    for _ in range(200):
        try:
            with urllib.request.urlopen(f"{base}/preview.html", timeout=0.5) as r:
                if r.status == 200:
                    return p, base
        except Exception:
            time.sleep(0.05)
    p.kill(); raise RuntimeError("server timeout")


def launch(pw):
    for cand in ("/usr/bin/google-chrome-stable", "/usr/bin/google-chrome", "/usr/bin/chromium", "/opt/google/chrome/chrome"):
        if pathlib.Path(cand).exists():
            return pw.chromium.launch(executable_path=cand, headless=True,
                                      args=["--no-sandbox", "--disable-dev-shm-usage"])
    return pw.chromium.launch(headless=True, args=["--no-sandbox", "--disable-dev-shm-usage"])


PREP = r"""async () => {
  const g = window.__game;
  g.running = false; g.lastTs = 0;
  try { await document.fonts.ready; } catch (e) {}
  try { if (g.images.ensureExtra) g.images.ensureExtra(); } catch (e) {}
  try {
    if (g.images.ensureP20Group) {
      await g.images.ensureP20Group(['p20icons','ships','maps','anomalies','bosses','hud','card_common','card_rare','card_epic','card_legendary']);
    }
  } catch (e) {}
  const t0 = performance.now();
  while (performance.now() - t0 < 6000) {
    const imgs = g.images && g.images._imgs ? Object.values(g.images._imgs) : [];
    if (!imgs.some((im) => im && !im.__ready)) break;
    await new Promise((r) => setTimeout(r, 50));
  }
  if (g.sound) { g.sound.update = () => {}; g.sound.play = () => {}; }
  g.fade = 0; g.slowmo = 0; g.hitstop = 0;
  g._menuTrans = null; g._bossTrans = null;
  g.menu._closeModals && g.menu._closeModals();
  g.scene = 'menu';
  g.menu.time = 4;
  if (g.menu.bg) g.menu.bg._artAt = 0;
  g.render();
  return true;
}"""

AUDIT_JS = r"""(rects) => {
  const g = window.__game;
  const main = (window.__PREVIEW__ && window.__PREVIEW__.canvasList && window.__PREVIEW__.canvasList[0]) || document.querySelector('canvas');
  const vw = window.innerWidth, vh = window.innerHeight;
  const out = [];
  for (const t of rects) {
    const r = t.rect || t;
    if (!r) continue;
    const min = t.min == null ? 44 : t.min;
    const pad = t.pad || 0;
    const effW = Math.max(r.w + pad * 2, min);
    const effH = Math.max(r.h + pad * 2, min);
    const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
    const pts = [
      [cx, cy],
      [r.x + Math.min(6, r.w * 0.25), r.y + Math.min(6, r.h * 0.25)],
      [r.x + r.w - Math.min(6, r.w * 0.25), r.y + Math.min(6, r.h * 0.25)],
      [r.x + Math.min(6, r.w * 0.25), r.y + r.h - Math.min(6, r.h * 0.25)],
      [r.x + r.w - Math.min(6, r.w * 0.25), r.y + r.h - Math.min(6, r.h * 0.25)],
    ];
    const hits = pts.map(([x, y]) => {
      const el = document.elementFromPoint(x, y);
      return el ? (el === main ? 'canvas' : (el.tagName + (el.id ? '#' + el.id : '') + (el.className ? '.' + el.className : ''))) : 'null';
    });
    const stack = document.elementsFromPoint(cx, cy).map((el) => el === main ? 'canvas' : (el.tagName + (el.id ? '#' + el.id : '')));
    const inBounds = r.x >= -0.5 && r.y >= -0.5 && r.x + r.w <= vw + 0.5 && r.y + r.h <= vh + 0.5;
    out.push({
      name: t.name, rect: { x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.w.toFixed(1), h: +r.h.toFixed(1) },
      eff: { w: +effW.toFixed(1), h: +effH.toFixed(1) },
      small: effW < 43.5 || effH < 43.5,
      inBounds, hits, blocked: hits.some((h) => h !== 'canvas'), stack,
    });
  }
  // pairwise overlap of declared rects
  const overlaps = [];
  for (let i = 0; i < rects.length; i++) {
    for (let j = i + 1; j < rects.length; j++) {
      const a = rects[i].rect || rects[i], b = rects[j].rect || rects[j];
      if (!a || !b) continue;
      if (a.x < b.x + b.w - 0.5 && a.x + a.w > b.x + 0.5 && a.y < b.y + b.h - 0.5 && a.y + a.h > b.y + 0.5) {
        overlaps.push([rects[i].name, rects[j].name]);
      }
    }
  }
  return { targets: out, overlaps, small: out.filter((x) => x.small).map((x) => x.name + ':' + x.eff.w + 'x' + x.eff.h),
           oob: out.filter((x) => !x.inBounds).map((x) => x.name), blocked: out.filter((x) => x.blocked).map((x) => x.name + ':' + x.hits.join('/')) };
}"""

RENDER = "() => { const g=__game; g._menuTrans=null; g._bossTrans=null; g.fade=0; g.render(); return true; }"


def click_rect(page, r, dx=0.5, dy=0.5):
    page.mouse.click(r["x"] + r["w"] * dx, r["y"] + r["h"] * dy)


def main():
    proc, base = start_server()
    out = {"views": [], "failures": []}
    failures = out["failures"]
    try:
        with sync_playwright() as pw:
            br = launch(pw)
            for (w, h) in VIEWS:
                tag = f"{w}x{h}"
                ctx = br.new_context(viewport={"width": w, "height": h}, device_scale_factor=1)
                page = ctx.new_page(); page.set_default_timeout(120000)
                errs = []
                page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
                page.on("pageerror", lambda e: errs.append(str(e)))
                page.goto(f"{base}/preview.html?seed=scan0&tlm=off", wait_until="load")
                page.wait_for_function("window.__game && window.__game._worldReady", timeout=120000)
                page.evaluate(PREP)
                rec = {"view": tag, "screens": {}, "checks": []}

                def ck(name, cond, detail=""):
                    rec["checks"].append({"name": name, "pass": bool(cond), "detail": str(detail)[:600]})
                    if not cond:
                        failures.append(f"[{tag}] {name}: {str(detail)[:300]}")

                def snap(name):
                    page.evaluate(RENDER)
                    page.screenshot(path=str(SHOTS / f"{tag}_{name}.png"))

                def audit(screen, rects):
                    res = page.evaluate(AUDIT_JS, rects)
                    rec["screens"][screen] = res
                    ck(f"{screen}: 触控热区均 ≥44px", not res["small"], res["small"])
                    ck(f"{screen}: 元素均在视口内", not res["oob"], res["oob"])
                    ck(f"{screen}: 无元素被 DOM 隐形层拦截", not res["blocked"], res["blocked"])
                    ck(f"{screen}: 交互目标无互相遮挡", not res["overlaps"], res["overlaps"])
                    return res

                # ── 1. 主菜单 ──
                menu_rects = page.evaluate("""() => {
                  const m = __game.menu;
                  const out = [];
                  for (const b of m.buttons) out.push({ name: 'btn:' + b.id, rect: { x: b.x, y: b.y, w: b.w, h: b.h }, pad: b.kind === 'entry' || b.kind === 'primary' ? 5 : 0, min: 44 });
                  for (const c of m._chips || []) out.push({ name: 'chip:' + c.id, rect: { x: c.x, y: c.y, w: c.w, h: c.h }, pad: 2, min: 44 });
                  for (const c of m._entryCards || []) out.push({ name: 'entry:' + c.id, rect: { x: c.x, y: c.y, w: c.w, h: c.h }, pad: 3, min: 44 });
                  if (m._nextRect) out.push({ name: 'next', rect: m._nextRect, pad: 4, min: 44 });
                  return out;
                }""")
                snap("01_menu")
                audit("主菜单", menu_rects)
                # 真实点击 海图入口
                wr = page.evaluate("() => { const b=__game.menu.buttons.find(x=>x.id==='world'); return b ? {x:b.x,y:b.y,w:b.w,h:b.h} : null; }")
                ck("主菜单含「海图·大世界」入口", bool(wr), wr)
                click_rect(page, wr)
                page.evaluate("() => { __game.world && __game.world.setViewport(__game.viewW, __game.viewH, __game.safe); }")
                scene = page.evaluate("() => __game.scene")
                ck("主菜单点击海图进入 scene=world", scene == "world", scene)

                # ── 2. 海图 + 剧情卡 ──
                snap("02_world_story")
                story = page.evaluate("""() => {
                  const w=__game.world;
                  return { open: !!w.storyCard, card: w.storyCard ? {id:w.storyCard.id,title:w.storyCard.title,mode:w.storyCard.mode} : null,
                           storyRect: w.storyRect, storyBtn: w.storyBtn };
                }""")
                rec["screens"]["海图剧情卡"] = story
                if story["open"]:
                    audit("海图剧情卡", [
                        {"name": "storyBtn", "rect": story["storyBtn"], "pad": 0, "min": 44},
                    ])
                    ck("剧情卡文案/按钮存在", bool(story["storyBtn"]), story)
                    click_rect(page, story["storyBtn"])
                    after_story = page.evaluate("() => ({open: !!__game.world.storyCard, scene: __game.scene})")
                    ck("剧情卡点击按钮后关闭", not after_story["open"], after_story)
                else:
                    ck("进入海图自动弹出剧情卡", False, story)
                # 若关闭后出现启航动画或剧情卡（首次启航引子）稍后处理；先审海图主界面
                page.evaluate("() => { const w=__game.world; if (w) { w.voyage=null; w._layout && w._layout(); } }")
                snap("03_worldmap")
                wm_rects = page.evaluate("""() => {
                  const w=__game.world, out=[];
                  out.push({name:'back', rect:w.backRect, min:44});
                  for (const t of w.tabs||[]) out.push({name:'tab:'+t.id, rect:t, min:44});
                  for (const c of w.routeCards||[]) out.push({name:'route:'+c.id, rect:c, min:44});
                  if (w.launchRect) out.push({name:'launch', rect:w.launchRect, min:44});
                  for (let i=0;i<(w.tideRects||[]).length;i++) out.push({name:'tide:'+i, rect:w.tideRects[i], min:44});
                  if (w.randomRect) out.push({name:'random', rect:w.randomRect, min:44});
                  return out;
                }""")
                audit("海图", wm_rects)
                ck("海图 5 张航路卡", page.evaluate("() => __game.world.routeCards.length") == 5, page.evaluate("() => __game.world.routeCards.length"))
                # 真实点击一张航路卡，再点启航
                lc = page.evaluate("() => { const c=__game.world.routeCards.find(x=>x.id==='lagoon'); return c ? {x:c.x,y:c.y,w:c.w,h:c.h} : null; }")
                click_rect(page, lc)
                page.evaluate("() => __game.render()")
                launch_r = page.evaluate("() => __game.world.launchRect")
                ck("点击已定位航路卡后出现启航按钮", bool(launch_r), launch_r)
                if launch_r:
                    click_rect(page, launch_r)
                    # 首次启航会先弹引子剧情卡（mode=launch），点掉后走航线动画
                    st2 = page.evaluate("() => { const w=__game.world; return {story: !!w.storyCard, btn: w.storyBtn, voyage: !!w.voyage, scene: __game.scene}; }")
                    if st2["story"]:
                        page.evaluate("() => __game.render()")
                        page.screenshot(path=str(SHOTS / f"{tag}_04_world_launch_story.png"))
                        audit("海图启航剧情卡", [{"name": "storyBtn", "rect": st2["btn"], "pad": 0, "min": 44}])
                        click_rect(page, st2["btn"])
                        st2 = page.evaluate("() => { const w=__game.world; return {story: !!w.storyCard, voyage: !!w.voyage, scene: __game.scene}; }")
                    ck("点击启航后进入航线动画或开局", st2["voyage"] or st2["scene"] == "game", st2)
                    # 推进航线动画并烘焙
                    page.evaluate("""() => {
                      const g=__game;
                      if (g.world && g.world.voyage) { g.world.update(1.0); }
                      if (g._pendingStart) {
                        for (let i=0;i<600 && !g._worldReady;i++) g._pumpBake(50);
                        g._pendingStart=false; g._startRunNow();
                      }
                    }""")
                    page.wait_for_function("() => __game.scene === 'game' && __game._worldReady", timeout=120000)
                else:
                    ck("海图启航流程", False, "no launchRect")
                # 回菜单（回船坞）以继续审船坞/图鉴/模式
                page.evaluate("() => { const g=__game; g._worldRegion=null; g._worldQuick=false; if (g.scene !== 'menu') g._toMenu(); if (g.scene !== 'menu') g._toMenu(); g.running=false; g.menu._closeModals&&g.menu._closeModals(); g.render(); }")
                scene = page.evaluate("() => __game.scene")
                ck("回菜单成功", scene == "menu", scene)

                # ── 3. 船坞 ──
                sr = page.evaluate("() => { const b=__game.menu.buttons.find(x=>x.id==='shipyard'); return b?{x:b.x,y:b.y,w:b.w,h:b.h}:null; }")
                click_rect(page, sr)
                page.evaluate("() => { const g=__game; g._menuTrans=null; g.fade=0; g.menu.time=4; g.render(); }")
                ck("主菜单点击船坞打开面板", page.evaluate("() => __game.menu.showShipyard") is True, "")
                snap("05_shipyard")
                yard_rects = page.evaluate("""() => {
                  const m=__game.menu, out=[];
                  out.push({name:'close', rect:m._yardClose, min:44});
                  for (const r of m._yardRows||[]) out.push({name:'row:'+r.id, rect:r, min:44});
                  return out;
                }""")
                audit("船坞", yard_rects)
                # 关闭船坞
                yc = page.evaluate("() => __game.menu._yardClose")
                click_rect(page, yc)
                ck("船坞关闭", page.evaluate("() => __game.menu.showShipyard") is False, "")

                # ── 4. 船型（船坞外观三阶） ──
                ch = page.evaluate("() => { const c=__game.menu._chips.find(x=>x.id==='ship'); return c?{x:c.x,y:c.y,w:c.w,h:c.h}:null; }")
                click_rect(page, ch)
                page.evaluate("() => { const g=__game; g._menuTrans=null; g.fade=0; g.menu.time=4; g.render(); }")
                ck("点击船型牌打开船型查看层", page.evaluate("() => __game.menu.showShipViewer") is True, "")
                snap("06_shipviewer")
                sv_rects = page.evaluate("""() => {
                  const m=__game.menu, out=[];
                  out.push({name:'close', rect:m._shipClose, min:44});
                  out.push({name:'prev', rect:m._shipPrev, min:44});
                  out.push({name:'next', rect:m._shipNext, min:44});
                  out.push({name:'use', rect:m._shipUse, min:44});
                  for (let i=0;i<(m._shipRosterRects||[]).length;i++) out.push({name:'roster:'+i, rect:m._shipRosterRects[i], min:44});
                  for (let i=0;i<(m._shipStageRects||[]).length;i++) out.push({name:'stage:'+i, rect:m._shipStageRects[i], min:44});
                  return out;
                }""")
                audit("船型", sv_rects)
                sv_close = page.evaluate("() => __game.menu._shipClose")
                click_rect(page, sv_close)
                ck("船型关闭", page.evaluate("() => __game.menu.showShipViewer") is False, "")

                # ── 5. 图鉴（16 页签） ──
                cr = page.evaluate("() => { const b=__game.menu.buttons.find(x=>x.id==='codex'); return b?{x:b.x,y:b.y,w:b.w,h:b.h}:null; }")
                click_rect(page, cr)
                page.evaluate("() => { const g=__game; g._menuTrans=null; g.fade=0; g.menu.time=4; g.render(); }")
                ck("主菜单点击图鉴打开面板", page.evaluate("() => __game.menu.showCodex") is True, "")
                snap("07_codex_tab0")
                codex_rects = page.evaluate("""() => {
                  const m=__game.menu; const r=m._codexRects();
                  const out=[{name:'close', rect:r.close, min:44},{name:'action', rect:r.action, min:44}];
                  for (let i=0;i<r.tabs.length;i++) out.push({name:'tab:'+i, rect:r.tabs[i], min:44});
                  return out;
                }""")
                audit("图鉴", codex_rects)
                tab_count = page.evaluate("() => __game.menu._codexRects().tabs.length")
                ck("图鉴 16 页签", tab_count == 16, tab_count)
                # 逐页签切换并渲染关键页
                for tab in [0, 3, 8, 11, 12, 15]:
                    page.evaluate(f"() => {{ const g=__game; g._menuTrans=null; g.fade=0; g.menu.codexTab={tab}; g.menu._achPage=0; g.render(); }}")
                    if tab in (3, 8, 11, 15):
                        page.screenshot(path=str(SHOTS / f"{tag}_07_codex_tab{tab}.png"))
                    if tab == 8:
                        nav = page.evaluate("() => { const n=__game.menu._achNavRects; return n ? {prev:n.prev, next:n.next, page:n.page, pages:n.pages} : null; }")
                        rec["screens"]["成就翻页"] = nav
                        if nav:
                            audit("成就翻页", [
                                {"name": "achPrev", "rect": nav["prev"], "pad": 4, "min": 36},
                                {"name": "achNext", "rect": nav["next"], "pad": 4, "min": 36},
                            ])
                # 关闭图鉴
                codex_close = page.evaluate("() => __game.menu._codexRects().close")
                click_rect(page, codex_close)
                ck("图鉴关闭", page.evaluate("() => __game.menu.showCodex") is False, "")

                # ── 6. 模式选择 → 开局 ──
                mc = page.evaluate("() => { const c=__game.menu._chips.find(x=>x.id==='mode'); return c?{x:c.x,y:c.y,w:c.w,h:c.h}:null; }")
                click_rect(page, mc)
                page.evaluate("() => { const g=__game; g._menuTrans=null; g.fade=0; g.menu.time=4; g.render(); }")
                ck("点击模式牌打开模式面板", page.evaluate("() => __game.menu.showModes") is True, "")
                snap("08_modes")
                mode_rects = page.evaluate("""() => {
                  const m=__game.menu, out=[{name:'close', rect:m._modeClose, min:44}];
                  for (let i=0;i<(m._modeRows||[]).length;i++) out.push({name:'row:'+i, rect:m._modeRows[i], min:44});
                  return out;
                }""")
                audit("模式选择", mode_rects)
                # 真实点击第一行（剧情·单人清图）→ 应直接开局
                row0 = page.evaluate("() => __game.menu._modeRows[0]")
                click_rect(page, row0)
                page.evaluate("""() => {
                  const g=__game;
                  if (g._pendingStart) {
                    for (let i=0;i<600 && !g._worldReady;i++) g._pumpBake(50);
                    g._pendingStart=false; g._startRunNow();
                  }
                }""")
                page.wait_for_function("() => __game.scene === 'game'", timeout=60000)
                page.evaluate("""() => {
                  const g=__game; g.running=false; g.lastTs=0; g.fade=0;
                  if (g.hud) { g.hud.intro=null; g.hud.evo=null; g.hud.bossIntro=null; g.hud.banner=null; }
                  g._openingCard=false;
                  if (g.levelup && g.levelup.active) g.levelup.close();
                  g.players[0].ship.invincible=999;
                  g.render();
                }""")
                ck("模式面板点击首行直接进入 game", page.evaluate("() => __game.scene") == "game", "")
                snap("09_game_start")
                hud_rects = page.evaluate("""() => {
                  const g=__game, out=[];
                  const r=g._pauseBtnRect(g.viewW, g.viewH);
                  out.push({name:'pause', rect:r, min:44});
                  g._updateActionZones();
                  for (const z of (g.input.zones||[])) out.push({name:'zone:'+z.kind, rect:{x:z.x-z.r,y:z.y-z.r,w:z.r*2,h:z.r*2}, min:44});
                  for (const s of g.itemSlots(g.viewW)) out.push({name:'item', rect:s, min:44});
                  return out;
                }""")
                audit("局内HUD", hud_rects)
                # 暂停面板
                page.evaluate("() => { __game.openPause(); __game.render(); }")
                snap("10_pause")
                pr = page.evaluate("() => { const b=__game._pauseBtns; return b ? {cont:b.continue, menu:b.menu} : null; }")
                if pr:
                    audit("暂停面板", [
                        {"name": "continue", "rect": pr["cont"], "min": 44},
                        {"name": "menu", "rect": pr["menu"], "min": 44},
                    ])
                    click_rect(page, pr["cont"])
                    ck("暂停点继续恢复", page.evaluate("() => !__game.paused && __game.scene==='game'") is True, "")

                # ── 7. 升级三选 ──
                page.evaluate("""() => {
                  const g=__game, p=g.players[0];
                  g.running=false; g.fade=0; g._openingCard=false;
                  if (g.hud) { g.hud.intro=null; g.hud.banner=null; }
                  p.ship.invincible=999;
                  g._openChoices(p);
                  if (g.levelup) g.levelup.update(0.4);
                  g.render();
                }""")
                lu = page.evaluate("""() => {
                  const l=__game.levelup;
                  return {active:!!l.active, cards:(l.cards||[]).map(c=>({x:c.x,y:c.y,w:c.w,h:c.h})), reroll:l._rerollBtn, choices:(l.choices||[]).length};
                }""")
                rec["screens"]["升级三选"] = {"active": lu["active"], "n": len(lu["cards"]), "choices": lu["choices"]}
                if lu["active"]:
                    page.screenshot(path=str(SHOTS / f"{tag}_11_levelup.png"))
                    lu_rects = [{"name": "reroll", "rect": lu["reroll"], "pad": 0, "min": 44}]
                    for i, c in enumerate(lu["cards"]):
                        lu_rects.append({"name": f"card{i}", "rect": c, "min": 44})
                    audit("升级三选", lu_rects)
                    click_rect(page, lu["cards"][0])
                    page.evaluate("() => { if (__game.levelup) __game.levelup.update(0.4); }")
                    after = page.evaluate("() => ({active:!!__game.levelup.active, picked:(__game.levelup.choices||[]).filter(c=>c.picked).length})")
                    ck("点击三选卡可选中/关闭", after["picked"] > 0 or not after["active"], after)
                else:
                    ck("升级三选能打开", False, lu)
                # 清理升级态
                page.evaluate("() => { const g=__game; if (g.levelup && g.levelup.active) g.levelup.close(); for (const p of g.players) p.pendingLevels=0; g.render(); }")

                # ── 8. 首次进化 ──
                evo = page.evaluate("""() => {
                  const g=__game, p=g.players[0];
                  p.weapons.broadside=3; p.weapons.sail=1;
                  if (p.cannon && p.cannon.setLevel) p.cannon.setLevel(3);
                  g._evolve(p, 'broadside');
                  for (let i=0;i<8;i++) g.update(1/30);
                  g.render();
                  return {evo: !!g.hud.evo, evoName: g.hud.evo && g.hud.evo.name, evolved: !!(p.cannon && p.cannon.evolved)};
                }""")
                rec["screens"]["首次进化"] = evo
                page.screenshot(path=str(SHOTS / f"{tag}_12_evolve.png"))
                ck("首次进化触发演出/形态", evo["evo"] or evo["evolved"], evo)
                page.evaluate("() => { const g=__game; if (g.hud) g.hud.evo=null; g.render(); }")

                # ── 9. Boss ──
                boss = page.evaluate("""() => {
                  const g=__game, p=g.players[0], s=p.ship;
                  s.invincible=999;
                  const b=g.boss;
                  b.spawn({x:s.x+60,y:s.y-210});
                  b.state='telegraph'; b.timer=0.9; b.telegraphDur=1.6; b.attack='sector';
                  b.moveLabelT=0.9; b.aim=0.2; b.spawnT=1;
                  g.hud.intro=null; g.hud.evo=null; g.hud.bossIntro=null;
                  g.render();
                  const br=g.hud._bossBarRect(g.viewW,g.viewH);
                  return {active:!!b.active, bar:br, pause:g._pauseBtnRect(g.viewW,g.viewH)};
                }""")
                rec["screens"]["Boss"] = {"active": boss["active"], "bar": boss["bar"]}
                page.screenshot(path=str(SHOTS / f"{tag}_13_boss.png"))
                ck("Boss 成功上涌且血条存在", boss["active"] and bool(boss["bar"]), boss)
                # Boss 血条与暂停/动作键/道具槽互不遮挡
                boss_audit = page.evaluate(AUDIT_JS, [
                    {"name": "bossBar", "rect": boss["bar"], "min": 0},
                    {"name": "pause", "rect": boss["pause"], "min": 44},
                ])
                rec["screens"]["BossHUD"] = boss_audit
                # 注：Boss 条与暂停键不互压
                ck("Boss 血条与暂停键不互压", not boss_audit["overlaps"], boss_audit["overlaps"])

                # ── 10. 结算 → 重开 ──
                res = page.evaluate("""() => {
                  const g=__game, p=g.players[0];
                  p.ship.invincible=999;
                  g.bossKilled=true;
                  g.director.time=172; g.director.level=10; g.director.totalKills=88;
                  g._finishRun(true);
                  g.running=false;
                  if (g.result) { g.result.time=5; g.result.gradeK=1; if (g.result.stats) g.result.shownScore=g.result.stats.score; }
                  g.fade=0;
                  g.render();
                  return {scene:g.scene, active:!!(g.result&&g.result.active),
                          buttons:(g.result?g.result.buttons:[]).map(b=>({id:b.id,label:b.label,x:b.x,y:b.y,w:b.w,h:b.h,primary:!!b.primary,secondary:!!b.secondary,ad:!!b.ad,mini:!!b.mini,aux:!!b.aux}))};
                }""")
                rec["screens"]["结算按钮"] = {"scene": res["scene"], "active": res["active"], "buttons": res["buttons"]}
                page.screenshot(path=str(SHOTS / f"{tag}_14_result.png"))
                ck("结算页打开", res["active"], res)
                # 计算 result.onTap 的有效热区（复刻其非对称扩展规则）
                def eff_result(b):
                    t, bb = b["y"], b["y"] + b["h"]
                    if b["ad"]:
                        t -= max(0, (44 - b["h"]) / 2)
                    elif b["mini"]:
                        bb += max(0, (44 - b["h"]) / 2)
                    else:
                        p = max(0, (44 - b["h"]) / 2); t -= p; bb += p
                    return {"x": b["x"], "y": t, "w": b["w"], "h": bb - t}
                res_rects = [{"name": "btn:" + b["id"], "rect": eff_result(b), "min": 0} for b in res["buttons"]]
                audit("结算", res_rects)
                # 真实点击「再来一局」
                again = next((b for b in res["buttons"] if b["id"] == "again"), None)
                if again:
                    click_rect(page, again)
                    page.evaluate("""() => {
                      const g=__game;
                      if (g._pendingStart) {
                        for (let i=0;i<600 && !g._worldReady;i++) g._pumpBake(50);
                        g._pendingStart=false; g._startRunNow();
                      }
                    }""")
                    page.wait_for_function("() => __game.scene === 'game'", timeout=60000)
                    restarted = page.evaluate("() => ({scene:__game.scene, t:+(__game.director?__game.director.time:0).toFixed(2), finished:!!__game.finished, activeResult:!!(__game.result&&__game.result.active)})")
                    ck("结算点「再来一局」重开进入新局", restarted["scene"] == "game" and not restarted["activeResult"] and restarted["t"] < 5, restarted)
                    page.evaluate("() => { const g=__game; g.running=false; g.fade=0; if(g.hud){g.hud.intro=null;} g.render(); }")
                    page.screenshot(path=str(SHOTS / f"{tag}_15_restart.png"))
                else:
                    ck("结算含再来一局按钮", False, res["buttons"])
                rec["errors"] = errs
                ck("全程无 console/page 错误", not errs, errs[:5])
                out["views"].append(rec)
                ctx.close()
            br.close()
    finally:
        proc.terminate()
    (EV / "flow-audit.json").write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"FLOW: views={len(out['views'])} failures={len(failures)}")
    for f in failures:
        print("FAIL:", f)
    return 0 if not failures else 1


if __name__ == "__main__":
    raise SystemExit(main())
