#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P21-14 全屏质量扫尾 · 三视口走查探针（只读，不改游戏逻辑）。

视口：320x568 / 390x844 / 1280x720。
覆盖：启动 → 主菜单 → 船型 → 图鉴 → 设置 → 海图/剧情卡 → 选船/契约 → 一局
      → 暂停/继续 → 升级三选 → 进化 → 船体成长 → Boss → 结算 → 重试
      → 模式面板/Boss Rush → 占位文案/坏图/触控/越界/重叠/console 错误。
输出：docs/review/p21/14/baseline/evidence/probe-baseline.json
      docs/review/p21/14/baseline/screens/{tag}_*.png

用法：
  python3 docs/review/p21/14/tools/probe_p21_14.py
  python3 docs/review/p21/14/tools/probe_p21_14.py --out docs/review/p21/14/baseline
"""
from __future__ import annotations
import argparse, json, pathlib, socket, subprocess, sys, time, urllib.request
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[5]
DEFAULT_OUT = ROOT / "docs" / "review" / "p21" / "14" / "baseline"
VIEWS = [(320, 568), (390, 844), (1280, 720)]
PLACEHOLDER_RE = r"(TODO|FIXME|placeholder|占位|未实现|敬请期待|敬请|开发中|测试版|undefined|NaN|\[object |null|待补|待接入|coming soon)"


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
  while (performance.now() - t0 < 8000) {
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
  // 文本探针：记录每屏 fillText，供占位/开发文字扫描
  const proto = CanvasRenderingContext2D.prototype;
  if (!proto.__p21Patched) {
    proto.__p21Patched = true;
    const orig = proto.fillText;
    proto.fillText = function (text, x, y, maxW) {
      try { (window.__P21TXT || (window.__P21TXT = [])).push(String(text)); } catch (e) {}
      return orig.call(this, text, x, y, maxW);
    };
  }
  window.__P21TXT = [];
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
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(DEFAULT_OUT))
    args = ap.parse_args()
    out_dir = pathlib.Path(args.out)
    shots = out_dir / "screens"
    ev = out_dir / "evidence"
    shots.mkdir(parents=True, exist_ok=True); ev.mkdir(parents=True, exist_ok=True)
    proc, base = start_server()
    out = {"probe": "P21-14", "views": [], "failures": [], "placeholders": [], "notes": []}
    failures = out["failures"]
    try:
        with sync_playwright() as pw:
            browser = launch(pw)
            for (w, h) in VIEWS:
                tag = f"{w}x{h}"
                ctx = browser.new_context(viewport={"width": w, "height": h}, device_scale_factor=1)
                page = ctx.new_page(); page.set_default_timeout(120000)
                errs = []; failed_req = []
                page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
                page.on("pageerror", lambda e: errs.append(str(e)))
                page.on("requestfailed", lambda r: failed_req.append({"url": r.url, "err": r.failure}))
                page.goto(f"{base}/preview.html?seed=scan0&tlm=off", wait_until="load")
                page.wait_for_function("window.__game && window.__game._worldReady", timeout=120000)
                page.screenshot(path=str(shots / f"{tag}_00_boot.png"))
                page.evaluate(PREP)
                rec = {"view": tag, "screens": {}, "checks": [], "texts": {}, "notes": {}}

                def ck(name, cond, detail=""):
                    rec["checks"].append({"name": name, "pass": bool(cond), "detail": str(detail)[:800]})
                    if not cond:
                        failures.append(f"[{tag}] {name}: {str(detail)[:400]}")

                def snap(name):
                    page.evaluate(RENDER)
                    page.screenshot(path=str(shots / f"{tag}_{name}.png"))

                def grab_texts(screen):
                    page.evaluate("() => { window.__P21TXT = []; }")
                    page.evaluate(RENDER)
                    tx = page.evaluate("() => (window.__P21TXT || []).slice()")
                    uniq = []
                    for t in tx:
                        s = str(t).strip()
                        if s and s not in uniq:
                            uniq.append(s)
                    rec["texts"][screen] = uniq[:260]
                    import re
                    hits = [t for t in uniq if re.search(PLACEHOLDER_RE, t)]
                    if hits:
                        out["placeholders"].append({"view": tag, "screen": screen, "texts": hits[:20]})
                    return uniq

                def audit(screen, rects, check_touch=True):
                    res = page.evaluate(AUDIT_JS, rects)
                    rec["screens"][screen] = res
                    if check_touch:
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
                snap("01_menu"); grab_texts("主菜单")
                audit("主菜单", menu_rects)
                rec["notes"]["nextUnlock"] = page.evaluate("() => __game.menu._nextUnlockInfo()")
                rec["notes"]["bossRushEntry"] = page.evaluate("() => { const st=__game.menu._modeEntryState('boss_rush'); return {unlocked:st.unlocked, status:st.status, condText:st.condText, condition:st.condition, progress:st.progress}; }")
                # 安全区模拟：菜单按钮仍在内收矩形内
                safe_res = page.evaluate("""() => {
                  const g=__game, m=g.menu; const old={...m.safe};
                  m.setSafeArea({top:47,bottom:34,left:0,right:0}, m.vw, m.vh);
                  const out=[];
                  for (const b of m.buttons) out.push({name:b.id, x:b.x, y:b.y, w:b.w, h:b.h});
                  const r={top:47,bottom:34,vw:m.vw,vh:m.vh};
                  const mw = m.w, mh = m.h;
                  m.setSafeArea(old, m.vw, m.vh); m._layout();
                  return {rects:out, safe:r, mw, mh};
                }""")
                safe_oob = [r["name"] for r in safe_res["rects"] if r["y"] < -0.5 or r["y"] + r["h"] > safe_res["mh"] + 0.5 or r["x"] < -0.5 or r["x"] + r["w"] > safe_res["mw"] + 0.5]
                rec["notes"]["safeAreaOob"] = safe_oob
                ck("主菜单安全区(top47/bot34)内无越界", not safe_oob, safe_oob)

                # 失败/重来按钮：主菜单入口点击走到海图
                wr = page.evaluate("() => { const b=__game.menu.buttons.find(x=>x.id==='world'); return b ? {x:b.x,y:b.y,w:b.w,h:b.h} : null; }")
                ck("主菜单含「海图·大世界」入口", bool(wr), wr)

                # ── 2. 船型查看（3 阶/5 船） ──
                ch = page.evaluate("() => { const c=__game.menu._chips.find(x=>x.id==='ship'); return c?{x:c.x,y:c.y,w:c.w,h:c.h}:null; }")
                click_rect(page, ch)
                page.evaluate(RENDER)
                ck("点击船型牌打开船型查看层", page.evaluate("() => __game.menu.showShipViewer") is True, "")
                snap("02_shipviewer"); grab_texts("船型")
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
                rec["notes"]["shipRoster"] = page.evaluate("() => ({n:__game.menu._shipRoster().length, names:__game.menu._shipRoster().map(s=>s.name), stageRects:(__game.menu._shipStageRects||[]).length})")
                # 选撞角船并设为在用
                page.evaluate("""() => { const m=__game.menu; const i=m._shipRoster().findIndex(s=>s.id==='ram'); if(i>=0){ m.shipFocus=i; m._shipUseFocused(); } }""")
                rec["notes"]["shipUseAfterTap"] = page.evaluate("() => ({selected:__game.menu.currentShipId(), msg:__game.menu._shipMsg, focus:__game.menu.shipFocus})")
                ck("船型切换设为在用生效", rec["notes"]["shipUseAfterTap"]["selected"] == "ram", rec["notes"]["shipUseAfterTap"])
                sv_close = page.evaluate("() => __game.menu._shipClose")
                click_rect(page, sv_close)
                ck("船型关闭", page.evaluate("() => __game.menu.showShipViewer") is False, "")

                # ── 3. 图鉴（16 页签） ──
                cr = page.evaluate("() => { const b=__game.menu.buttons.find(x=>x.id==='codex'); return b?{x:b.x,y:b.y,w:b.w,h:b.h}:null; }")
                click_rect(page, cr)
                page.evaluate(RENDER)
                ck("主菜单点击图鉴打开面板", page.evaluate("() => __game.menu.showCodex") is True, "")
                snap("03_codex_tab0"); grab_texts("图鉴0")
                codex_rects = page.evaluate("""() => {
                  const m=__game.menu; const r=m._codexRects();
                  const out=[{name:'close', rect:r.close, min:44},{name:'action', rect:r.action, min:44}];
                  for (let i=0;i<r.tabs.length;i++) out.push({name:'tab:'+i, rect:r.tabs[i], min:44});
                  return out;
                }""")
                audit("图鉴", codex_rects)
                tab_count = page.evaluate("() => __game.menu._codexRects().tabs.length")
                ck("图鉴 16 页签", tab_count == 16, tab_count)
                all_tab_errs = []
                for tab in range(16):
                    try:
                        page.evaluate(f"() => {{ const g=__game; g.menu.codexTab={tab}; g.menu._achPage=0; g._menuTrans=null; g.fade=0; g.render(); }}")
                    except Exception as e:
                        all_tab_errs.append(f"{tab}:{e}")
                    if tab in (3, 8, 9, 11, 15):
                        page.screenshot(path=str(shots / f"{tag}_03_codex_tab{tab}.png"))
                        grab_texts(f"图鉴{tab}")
                ck("图鉴 16 页签全部可渲染", not all_tab_errs, all_tab_errs)
                codex_close = page.evaluate("() => __game.menu._codexRects().close")
                click_rect(page, codex_close)
                ck("图鉴关闭", page.evaluate("() => __game.menu.showCodex") is False, "")

                # ── 4. 设置 ──
                sr = page.evaluate("() => { const b=__game.menu.buttons.find(x=>x.id==='settings'); return b?{x:b.x,y:b.y,w:b.w,h:b.h}:null; }")
                click_rect(page, sr)
                page.evaluate(RENDER)
                ck("主菜单点击设置打开面板", page.evaluate("() => __game.menu.showSettings") is True, "")
                snap("04_settings"); grab_texts("设置")
                set_rects = page.evaluate("""() => {
                  const m=__game.menu, out=[];
                  if (m._settingsClose) out.push({name:'close', rect:m._settingsClose, min:44});
                  if (m._settingsDone) out.push({name:'done', rect:m._settingsDone, min:44});
                  for (let i=0;i<(m._settingsRows||[]).length;i++) {
                    const r=m._settingsRows[i];
                    out.push({name:'row:'+i, rect:{x:r.x,y:r.y,w:r.w,h:r.h}, min:44});
                  }
                  return out;
                }""")
                if set_rects:
                    audit("设置", set_rects)
                sclose = page.evaluate("() => __game.menu._settingsClose")
                click_rect(page, sclose)
                ck("设置关闭", page.evaluate("() => __game.menu.showSettings") is False, "")

                # ── 5. 海图 / 剧情卡 / 启航 ──
                click_rect(page, wr)
                page.evaluate("() => { __game.world && __game.world.setViewport(__game.viewW, __game.viewH, __game.safe); }")
                scene = page.evaluate("() => __game.scene")
                ck("主菜单点击海图进入 scene=world", scene == "world", scene)
                snap("05_world_story"); grab_texts("海图剧情")
                story = page.evaluate("""() => {
                  const w=__game.world;
                  return { open: !!w.storyCard, card: w.storyCard ? {id:w.storyCard.id,title:w.storyCard.title,mode:w.storyCard.mode} : null,
                           storyBtn: w.storyBtn };
                }""")
                rec["screens"]["海图剧情卡"] = story
                if story["open"]:
                    audit("海图剧情卡", [{"name": "storyBtn", "rect": story["storyBtn"], "pad": 0, "min": 44}])
                    click_rect(page, story["storyBtn"])
                    after_story = page.evaluate("() => ({open: !!__game.world.storyCard, scene: __game.scene})")
                    ck("剧情卡点击按钮后关闭", not after_story["open"], after_story)
                else:
                    ck("进入海图自动弹出剧情卡", False, story)
                page.evaluate("() => { const w=__game.world; if (w) { w.voyage=null; w._layout && w._layout(); } }")
                snap("06_worldmap"); grab_texts("海图")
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
                lc = page.evaluate("() => { const c=__game.world.routeCards.find(x=>x.id==='lagoon'); return c ? {x:c.x,y:c.y,w:c.w,h:c.h} : null; }")
                click_rect(page, lc)
                page.evaluate(RENDER)
                launch_r = page.evaluate("() => __game.world.launchRect")
                ck("点击已定位航路卡后出现启航按钮", bool(launch_r), launch_r)
                if launch_r:
                    click_rect(page, launch_r)
                    st2 = page.evaluate("() => { const w=__game.world; return {story: !!w.storyCard, btn: w.storyBtn, voyage: !!w.voyage, scene: __game.scene}; }")
                    if st2["story"]:
                        page.evaluate(RENDER)
                        page.screenshot(path=str(shots / f"{tag}_07_world_launch_story.png"))
                        audit("海图启航剧情卡", [{"name": "storyBtn", "rect": st2["btn"], "pad": 0, "min": 44}])
                        click_rect(page, st2["btn"])
                        st2 = page.evaluate("() => { const w=__game.world; return {story: !!w.storyCard, voyage: !!w.voyage, scene: __game.scene}; }")
                    ck("点击启航后进入航线动画或开局", st2["voyage"] or st2["scene"] == "game", st2)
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
                page.evaluate("""() => {
                  const g=__game; g.running=false; g.lastTs=0; g.fade=0;
                  if (g.hud) { g.hud.intro=null; g.hud.evo=null; g.hud.bossIntro=null; g.hud.banner=null; }
                  g._openingCard=false;
                  if (g.levelup && g.levelup.active) g.levelup.close();
                  g.players[0].ship.invincible=999;
                  g.render();
                }""")
                rec["notes"]["runStart"] = page.evaluate("() => ({scene:__game.scene, map:__game.mapGen&&__game.mapGen.map&&__game.mapGen.map.styleId, ship:__game.players[0].ship.shipId, mode:__game.mode&&__game.mode.id})")
                ck("世界启航进入目标海图与在用船型", rec["notes"]["runStart"]["map"] == "lagoon" and rec["notes"]["runStart"]["ship"] == "ram", rec["notes"]["runStart"])
                snap("08_game_start"); grab_texts("局内开局")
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

                # ── 6. 暂停 / 继续 ──
                page.evaluate("() => { __game.openPause(); __game.render(); }")
                snap("09_pause"); grab_texts("暂停")
                pr = page.evaluate("() => { const b=__game._pauseBtns; return b ? {cont:b.continue, menu:b.menu} : null; }")
                if pr:
                    audit("暂停面板", [{"name": "continue", "rect": pr["cont"], "min": 44}, {"name": "menu", "rect": pr["menu"], "min": 44}])
                    click_rect(page, pr["cont"])
                    ck("暂停点继续恢复", page.evaluate("() => !__game.paused && __game.scene==='game'") is True, "")

                # ── 7. 契约卡（局内）──
                ct = page.evaluate("""() => {
                  const g=__game;
                  if (!g.contracts || !g.contracts.openOffer) return {ok:false};
                  g.contracts.openOffer('heavyTide');
                  g.contracts._layoutCard && g.contracts._layoutCard();
                  g.render();
                  const l=g.contracts.offerLayout;
                  return {ok:!!l, layout:l};
                }""")
                rec["screens"]["契约卡"] = {"ok": ct.get("ok"), "layout": {k: ct.get("layout", {}).get(k) for k in ("accept", "reject", "x", "y", "w", "h")} if ct.get("layout") else None}
                if ct.get("ok"):
                    page.screenshot(path=str(shots / f"{tag}_10_contract.png")); grab_texts("契约卡")
                    l = ct["layout"]
                    audit("契约卡", [
                        {"name": "accept", "rect": l["accept"], "min": 44},
                        {"name": "reject", "rect": l["reject"], "min": 44},
                    ])
                    click_rect(page, l["reject"])
                    resolved = page.evaluate("() => ({active: !!(__game.contracts && __game.contracts.activeOffer), rejected: __game.contracts && __game.contracts.rejected ? [...__game.contracts.rejected] : []})")
                    ck("契约卡点拒绝可关闭且不扣东西", not resolved["active"] and "heavyTide" in resolved["rejected"], resolved)
                else:
                    ck("契约卡可打开", False, ct)

                # ── 8. 升级三选 ──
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
                    page.screenshot(path=str(shots / f"{tag}_11_levelup.png")); grab_texts("升级三选")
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
                page.evaluate("() => { const g=__game; if (g.levelup && g.levelup.active) g.levelup.close(); for (const p of g.players) p.pendingLevels=0; g.render(); }")

                # ── 9. 首次进化 ──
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
                page.screenshot(path=str(shots / f"{tag}_12_evolve.png")); grab_texts("进化")
                ck("首次进化触发演出/形态", evo["evo"] or evo["evolved"], evo)
                page.evaluate("() => { const g=__game; if (g.hud) g.hud.evo=null; g.render(); }")

                # ── 10. 船体成长（局内 1→3 阶）──
                growth = page.evaluate("""() => {
                  const g=__game, p=g.players[0];
                  const before = p.ship.stage;
                  p.level = 9;
                  g._updateShipStage(p);
                  g.render();
                  return {before, after:p.ship.stage, scale:p.ship.scale || p.ship.visualScale || null, banner:g.hud && g.hud.banner ? g.hud.banner.text : null};
                }""")
                rec["screens"]["船体成长"] = growth
                snap("13_hull_growth"); grab_texts("船体成长")
                ck("局内船体成长升阶", growth["after"] >= 2 and growth["after"] >= growth["before"], growth)

                # ── 11. Boss ──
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
                page.screenshot(path=str(shots / f"{tag}_14_boss.png")); grab_texts("Boss")
                ck("Boss 成功上涌且血条存在", boss["active"] and bool(boss["bar"]), boss)
                boss_audit = page.evaluate(AUDIT_JS, [
                    {"name": "bossBar", "rect": boss["bar"], "min": 0},
                    {"name": "pause", "rect": boss["pause"], "min": 44},
                ])
                rec["screens"]["BossHUD"] = boss_audit
                ck("Boss 血条与暂停键不互压", not boss_audit["overlaps"], boss_audit["overlaps"])
                page.evaluate("() => { const g=__game; if (g.boss) { g.boss.active=false; g.boss.done=true; } if (g.hud) { g.hud.bossIntro=null; g.hud.banner=null; } g.render(); }")

                # ── 12. 结算 → 重试 ──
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
                          nextStep: g.result && g.result.stats ? (g.result.stats.nextStep || null) : null,
                          buttons:(g.result?g.result.buttons:[]).map(b=>({id:b.id,label:b.label,x:b.x,y:b.y,w:b.w,h:b.h,hit:b.hit||null,primary:!!b.primary,secondary:!!b.secondary,ad:!!b.ad,mini:!!b.mini,aux:!!b.aux}))};
                }""")
                rec["screens"]["结算按钮"] = {"scene": res["scene"], "active": res["active"], "buttons": res["buttons"], "nextStep": res["nextStep"]}
                page.screenshot(path=str(shots / f"{tag}_15_result.png")); grab_texts("结算")
                ck("结算页打开", res["active"], res)
                ck("首局结算展示已解锁/下一步", bool(res.get("nextStep") and (res["nextStep"].get("short") or res["nextStep"].get("title"))), res.get("nextStep"))
                res_rects = []
                for b in res["buttons"]:
                    r = b.get("hit") or {"x": b["x"], "y": b["y"], "w": b["w"], "h": b["h"]}
                    res_rects.append({"name": "hit:" + b["id"], "rect": r, "min": 44})
                audit("结算", res_rects)
                again = next((b for b in res["buttons"] if b["id"] == "again"), None)
                if again:
                    click_rect(page, again.get("hit") or again)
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
                    snap("16_restart")
                else:
                    ck("结算含再来一局按钮", False, res["buttons"])

                # ── 13. 回菜单 → 模式面板 → Boss Rush ──
                page.evaluate("() => { const g=__game; g._worldRegion=null; g._worldQuick=false; if (g.scene !== 'menu') g._toMenu(); if (g.scene !== 'menu') g._toMenu(); g.running=false; g.menu._closeModals&&g.menu._closeModals(); g.render(); }")
                ck("回菜单成功", page.evaluate("() => __game.scene") == "menu", page.evaluate("() => __game.scene"))
                mc = page.evaluate("() => { const c=__game.menu._chips.find(x=>x.id==='mode'); return c?{x:c.x,y:c.y,w:c.w,h:c.h}:null; }")
                click_rect(page, mc)
                page.evaluate(RENDER)
                ck("点击模式牌打开模式面板", page.evaluate("() => __game.menu.showModes") is True, "")
                snap("17_modes"); grab_texts("模式选择")
                mode_rects = page.evaluate("""() => {
                  const m=__game.menu, out=[{name:'close', rect:m._modeClose, min:44}];
                  for (let i=0;i<(m._modeRows||[]).length;i++) out.push({name:'row:'+i, rect:m._modeRows[i], min:44});
                  return out;
                }""")
                audit("模式选择", mode_rects)
                # 点击海王试炼行（模式选择内）
                br_row = page.evaluate("() => { const m=__game.menu; const i=m._modeItems.findIndex(it=>it.m&&it.m.id==='boss_rush'); return i>=0 ? m._modeRows[i] : null; }")
                if br_row:
                    click_rect(page, br_row)
                    page.evaluate("""() => {
                      const g=__game;
                      if (g._pendingStart) {
                        for (let i=0;i<600 && !g._worldReady;i++) g._pumpBake(50);
                        g._pendingStart=false; g._startRunNow();
                      }
                    }""")
                    page.wait_for_function("() => __game.scene === 'game'", timeout=60000)
                    br = page.evaluate("""() => {
                      const g=__game; g.running=false; g.fade=0;
                      if (g.hud) { g.hud.intro=null; g.hud.evo=null; g.hud.bossIntro=null; }
                      g._openingCard=false;
                      if (g.levelup && g.levelup.active) g.levelup.close();
                      g.players[0].ship.invincible=999;
                      g.render();
                      return {scene:g.scene, b1: g._b1 ? {id:g._b1.id, round:g._b1.round, cleared:g._b1.cleared} : null, mode: g.mode && g.mode.id, bossActive: !!(g.boss && g.boss.active)};
                    }""")
                    rec["screens"]["BossRush"] = br
                    ck("Boss Rush 模式可进入", br["scene"] == "game" and br["b1"] and br["b1"]["id"] == "boss_rush", br)
                    snap("18_bossrush"); grab_texts("BossRush")
                    page.evaluate("() => { const g=__game; g._toMenu(); g.running=false; g.menu._closeModals&&g.menu._closeModals(); g.render(); }")
                else:
                    ck("模式面板含海王试炼入口", False, "boss_rush row missing")

                # ── 14. 船型选择持久化（同 context 重开页面）──
                try:
                    p2 = ctx.new_page(); p2.set_default_timeout(120000)
                    p2.goto(f"{base}/preview.html?seed=scan0&tlm=off", wait_until="load")
                    p2.wait_for_function("window.__game && window.__game._worldReady", timeout=120000)
                    persist = p2.evaluate("() => ({selectedShip:__game.menu.selectedShip, current:__game.menu.currentShipId()})")
                    rec["notes"]["shipPersistenceAfterReload"] = persist
                    ck("船型选择重开页面后保持", persist["current"] == "ram", persist)
                    p2.close()
                except Exception as e:
                    rec["notes"]["shipPersistenceAfterReload"] = {"error": str(e)}

                # ── 15. 结束检查 ──
                imgs = page.evaluate("""() => {
                  const g=__game; const imgs=g.images&&g.images._imgs?Object.values(g.images._imgs):[];
                  return {total:imgs.length, notReady:imgs.filter(im=>im&&!im.__ready).length};
                }""")
                rec["notes"]["images"] = imgs
                rec["errors"] = errs[:10]
                rec["failedRequests"] = failed_req[:20]
                ck("全程无 console/page 错误", not errs, errs[:5])
                out["views"].append(rec)
                ctx.close()
            browser.close()
    finally:
        try: proc.terminate()
        except Exception: pass
    (ev / "probe-baseline.json").write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"P21-14 BASELINE: views={len(out['views'])} failures={len(failures)} placeholders={len(out['placeholders'])}")
    for f in failures[:40]:
        print("FAIL:", f)
    for p in out["placeholders"][:10]:
        print("PLACEHOLDER:", p)
    return 0 if not failures else 1


if __name__ == "__main__":
    raise SystemExit(main())
