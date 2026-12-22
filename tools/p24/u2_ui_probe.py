#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P24-22/P24-29 全 UI 真实点击可达性 + 三视口截图 + 图鉴 17 页签逐页截图。
输出 docs/P24/u2/shots/u2_*.png 与 docs/P24/u2/ui_probe.json"""
import json, pathlib, sys
HERE = pathlib.Path(__file__).resolve(); ROOT = HERE.parents[2]
sys.path.insert(0, str(ROOT / "tools" / "ui_snapshots")); import run as R
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8125"
SHOTS = ROOT / "docs" / "P24" / "u2" / "shots"; SHOTS.mkdir(parents=True, exist_ok=True)
OUT = ROOT / "docs" / "P24" / "u2" / "ui_probe.json"
VPS = [("1280x720", {"width": 1280, "height": 720}), ("960x540", {"width": 960, "height": 540}), ("844x390", {"width": 844, "height": 390})]

def click(page, r):
    if not r: return False
    page.mouse.click(r["x"] + r["w"] / 2, r["y"] + r["h"] / 2); return True

def new_page(b, vp, tag):
    ctx = b.new_context(viewport=vp, device_scale_factor=1, has_touch=True)
    p = ctx.new_page(); p.set_default_timeout(120000)
    errs = []
    p.on("pageerror", lambda e: errs.append("pageerror:" + str(e)))
    p.on("console", lambda m: errs.append("console:" + m.text) if m.type == "error" else None)
    p.add_init_script(R.PRNG_JS)
    p.goto(f"{BASE}/preview.html?seed=scan0&tlm=off&ui={tag}", wait_until="load")
    p.wait_for_function("window.__game && window.__game._worldReady", timeout=120000)
    p.add_style_tag(content="#hud,#__err{display:none!important}")
    return ctx, p, errs

def rect_click(page, js_rect):
    r = page.evaluate("()=>{" + js_rect + "}")
    return r, click(page, r)

def main():
    out = {"base": BASE, "nav": {}, "screens": {}, "codex_tabs": [], "errors": []}
    with sync_playwright() as pw:
        b = R.launch(pw)
        # ---------- A. 1280x720 真实点击入口 → 打开 → 关闭 ----------
        ctx, page, errs = new_page(b, {"width": 1280, "height": 720}, "nav")
        res = []
        def btn(id_): return page.evaluate("(id)=>{const b=window.__game.menu.buttons.find(x=>x.id===id); return b?{x:b.x,y:b.y,w:b.w,h:b.h}:null}", id_)
        def state(): return page.evaluate("()=>{const g=window.__game,m=g.menu; return {scene:g.scene, prep:m.showPrep, yard:m.showShipyard, codex:m.showCodex, daily:m.showDaily, board:m.showBoard, more:m.showMore, settings:m.showSettings, modes:m.showModes}}")
        # start → prep → close
        click(page, btn("start")); page.wait_for_timeout(250); res.append({"entry": "start", "opened": state().get("prep")})
        R.capture(page, SHOTS / "u2_prep_1280x720.png")
        click(page, page.evaluate("()=>window.__game.menu._prepClose")); page.wait_for_timeout(200); res.append({"entry": "prep-close", "closed": not state().get("prep")})
        # worldmap → click backRect → menu
        click(page, btn("world")); page.wait_for_timeout(500); res.append({"entry": "world", "opened": state().get("scene")})
        R.capture(page, SHOTS / "u2_world_click_1280x720.png")
        # 首次进入海图会先弹入港故事卡：先点「进港/知道了」再点返回
        sb = page.evaluate("()=>{const w=window.__game.world; return w&&w.storyCard&&w.storyBtn?{x:w.storyBtn.x,y:w.storyBtn.y,w:w.storyBtn.w,h:w.storyBtn.h}:null}")
        if sb: click(page, sb); page.wait_for_timeout(350)
        res.append({"entry": "world-story", "hadStory": bool(sb)})
        wr = page.evaluate("()=>{const w=window.__game.world; return w&&w.backRect?w.backRect:null}")
        if wr: click(page, wr); page.wait_for_timeout(600)
        scene_after = state().get("scene")
        res.append({"entry": "world-back", "scene": scene_after, "backRect": wr})
        if scene_after != "menu":
            page.evaluate("()=>{window.__game._toMenu(); window.__game.menu._closeModals();}"); page.wait_for_timeout(300)
            res.append({"entry": "world-back-recovered", "scene": state().get("scene")})
        # shipyard → tabs → close
        click(page, btn("shipyard")); page.wait_for_timeout(350); res.append({"entry": "shipyard", "opened": state().get("yard")})
        R.capture(page, SHOTS / "u2_shipyard_tab0_1280x720.png")
        yt = page.evaluate("()=>{const m=window.__game.menu; return {tabs:(m._yardTabs||[]).map(t=>({x:t.x,y:t.y,w:t.w,h:t.h})), tab:m._yardTab, n:(m._yardTabDefs||[]).length}}")
        if len(yt["tabs"]) > 1:
            click(page, yt["tabs"][1]); page.wait_for_timeout(250); R.capture(page, SHOTS / "u2_shipyard_tab1_1280x720.png")
            yt2 = page.evaluate("()=>window.__game.menu._yardTab")
            res.append({"entry": "shipyard-tab2", "tabBefore": yt["tab"], "tabAfter": yt2})
            click(page, yt["tabs"][0]); page.wait_for_timeout(150)
        click(page, page.evaluate("()=>window.__game.menu._yardClose")); page.wait_for_timeout(200); res.append({"entry": "shipyard-close", "closed": not state().get("yard")})
        # codex → tabNext → tabPrev → close
        click(page, btn("codex")); page.wait_for_timeout(350); res.append({"entry": "codex", "opened": state().get("codex")})
        cr = page.evaluate("()=>{const r=window.__game.menu._codexRects(); return {tab:window.__game.menu.codexTab, close:r.close, tabNext:r.tabNext, tabPrev:r.tabPrev, page:r.page, pages:r.pages, nTabs:r.nTabs}}")
        click(page, cr["tabNext"]); page.wait_for_timeout(200); tab2 = page.evaluate("()=>window.__game.menu.codexTab")
        click(page, cr["tabPrev"]); page.wait_for_timeout(200); tab3 = page.evaluate("()=>window.__game.menu.codexTab")
        res.append({"entry": "codex-tab-arrows", "before": cr["tab"], "afterNext": tab2, "afterPrev": tab3, "nTabs": cr["nTabs"], "pages": cr["pages"]})
        click(page, cr["close"]); page.wait_for_timeout(200); res.append({"entry": "codex-close", "closed": not state().get("codex")})
        # daily / today / more / settings 逐个真实点击打开→关闭
        for bid_, flag, close_expr in [("daily", "daily", "window.__game.menu._dailyClose"), ("today", "board", "window.__game.menu._boardClose"),
                                        ("more", "more", "window.__game.menu._moreClose"), ("settings", "settings", "window.__game.menu._settingsClose")]:
            click(page, btn(bid_)); page.wait_for_timeout(300); opened = state().get(flag)
            if flag in ("daily", "board", "more", "settings"): R.capture(page, SHOTS / f"u2_{flag}_1280x720.png")
            cl = page.evaluate(f"()=>{close_expr}")
            if flag == "more":
                # 更多展开一个分组（手记）
                rows = page.evaluate("()=>{const m=window.__game.menu; return (m._moreRows||[]).map(r=>({id:r.id||r[0], x:r.x,y:r.y,w:r.w,h:r.h})).slice(0,3)}")
                res.append({"entry": f"{bid_}-rows", "rows": [r.get("id") for r in rows]})
            click(page, cl); page.wait_for_timeout(200); closed = not state().get(flag)
            res.append({"entry": bid_, "opened": opened, "closed": closed})
        out["nav"]["click_flow"] = res
        out["nav"]["errors"] = errs[:5]
        ctx.close()

        # ---------- B. 1280x720 打开各弹窗 + 图鉴 17 页签 ----------
        ctx, page, errs = new_page(b, {"width": 1280, "height": 720}, "modals")
        # help/legal/modes/lobby/board/goals? 用真实状态字段渲染
        mod_js = {
            "help": "()=>{const m=window.__game.menu; m._closeModals(); m.showHelp=true; m.render(window.__game.ctx);}",
            "legal": "()=>{const m=window.__game.menu; m._closeModals(); m.showLegal=true; m.render(window.__game.ctx);}",
            "modes": "()=>{const m=window.__game.menu; m._closeModals(); m._normalizeMode(); m.showModes=true; m._layoutModes&&m._layoutModes(); m.render(window.__game.ctx);}",
            "lobby": "()=>{const m=window.__game.menu; m._closeModals(); m.showLobby=true; m.render(window.__game.ctx);}",
        }
        for k, js in mod_js.items():
            try:
                page.evaluate(js); page.wait_for_timeout(120); R.capture(page, SHOTS / f"u2_modal_{k}_1280x720.png")
                out["screens"][k] = {"shot": f"u2_modal_{k}_1280x720.png", "ok": True}
            except Exception as e:
                out["screens"][k] = {"ok": False, "err": str(e)[:120]}
        # 图鉴 17 页签逐页：tab0 列表截图 + 每页渲染检查
        page.evaluate("()=>{const m=window.__game.menu; m._closeModals(); m.showCodex=true; m._codexSelectTab(0); m.render(window.__game.ctx);}")
        tabs = page.evaluate("()=>{const m=window.__game.menu; return {n:m._codexRects().nTabs, names:(m.constructor.CODEX_TABS||window.CODEX_TABS||[])} }")
        # 直接从模块拿 CODEX_TABS
        TAB_NAMES = ['武器', '被动', '道具', '进化', '新手', '战绩', '生态', '海图', '成就', '新潮', '契约', '异象', '奇观', '终局', '模式', '船型', '手记']
        tab_names = [{"name": n} for n in TAB_NAMES]
        out["screens"]["codexTabCount"] = len(tab_names); out["screens"]["codexTabs"] = tab_names
        for i in range(len(tab_names)):
            page.evaluate("(i)=>{const g=window.__game,m=g.menu; m.showCodex=true; m._codexSelectTab(i); m.render(g.ctx); m.render(g.ctx);}", i)
            page.wait_for_timeout(120)
            shot = SHOTS / f"u2_codex_tab{i:02d}_1280x720.png"; R.capture(page, shot)
            info = page.evaluate("""()=>{const m=window.__game.menu; const r=m._codexRects(); return {tab:m.codexTab, page:r.page, nTabs:r.nTabs, open:m._codexOpen, rows:(m._codexRows?m._codexRows.length:null), scrollMax:Math.round(m._codexListMax||0)};}""")
            out["codex_tabs"].append({"i": i, "name": tab_names[i].get("name") if isinstance(tab_names[i], dict) else str(tab_names[i]), **info, "shot": shot.name})
        # 历史页（tab5）注入示例生涯，确保有摘要展示；然后截 3 视口历史页
        out["nav"]["errors2"] = errs[:5]
        ctx.close()

        # ---------- C. 三视口关键屏 + 历史页 + 设置/模式/每日/更多/手记 ----------
        career = {"v": 6, "runs": 8, "wins": 3, "bestKills": 186, "bestScore": 4410, "bestTime": 180, "bestCombo": 12, "bestDps": 412,
                  "deathsByCause": {"shark": 2, "storm": 1}, "bossKills": 2, "streak": 1, "bestStreak": 2, "seenAll": True, "seenW": [], "seenE": [], "updatedAt": 1,
                  "recent": [
                    {"w": 1, "k": 186, "s": 4410, "t": 180, "c": "win", "sh": "sail", "wp": ["舷侧火炮", "霜铳", "灯笼"], "ev": ["双碑镇海"], "rl": 217, "bk": 1, "ex": "灯下 · 退潮线"},
                    {"w": 0, "k": 91, "s": 2300, "t": 118.4, "c": "shark", "sh": "ram", "wp": ["舷侧火炮", "深水炸弹"], "ev": [], "rl": 91, "bk": 0, "ex": "血月"},
                    {"w": 1, "k": 142, "s": 3900, "t": 180, "c": "win", "sh": "lantern", "wp": ["舷侧火炮", "灯笼"], "ev": ["灯海长明"], "rl": 172, "bk": 1, "ex": ""},
                    {"w": 0, "k": 33, "s": 800, "t": 61.2, "c": "storm", "sh": "icebreaker", "wp": ["舷侧火炮"], "ev": [], "rl": 33, "bk": 0, "ex": ""},
                    {"w": 0, "k": 10, "s": 240, "t": 22.1, "c": "fish", "sh": "fisher", "wp": ["舷侧火炮"], "ev": [], "rl": 10, "bk": 0, "ex": ""}]}
        archive = {"v": 2, "runs": 8, "wins": 3, "bestKills": 186, "bestScore": 4410, "bestTime": 180, "bossKills": 2,
                   "fish": {"minnow": 4, "swift": 3, "puffer": 2}, "bosses": {"reef": 1, "ice": 1, "trench": 1},
                   "weapons": {"broadside": 8, "frostlance": 3, "tidestele": 2, "lantern": 4, "trawl": 3},
                   "evolutions": {"双碑镇海": 1, "灯海长明": 1, "冰河贯潮": 1}, "items": {"bloodpact": 1, "moonmirror": 1, "lanternoil": 2},
                   "maps": {"lagoon": 4, "strait": 2, "abyss": 1, "vortex": 1, "isles": 2},
                   "ach": {"first_win": {"at": 1, "run": 1}, "first_evolve": {"at": 2, "run": 2}}, "mastery": {"sail": 720, "ram": 310, "lantern": 520},
                   "tide": {"lagoon": [3, 1, 0], "strait": [2, 1, 0]}, "challenge": {}, "notes": {}, "endgame": {}, "contracts": 3, "updatedAt": 1,
                   "ships": {}, "anomalies": {}, "spectacles": {}, "enemies": {}}
        for vpname, vp in VPS:
            ctx, page, errs = new_page(b, vp, "vp" + vpname)
            page.evaluate("""(D)=>{ try { localStorage.setItem('nuchaogufan_career_v1', JSON.stringify(JSON.stringify(D.c))); localStorage.setItem('nuchaogufan_archive_v1', JSON.stringify(JSON.stringify(D.a))); } catch(e){} }""", {"c": career, "a": archive})
            page.reload(wait_until="load"); page.wait_for_function("window.__game && window.__game._worldReady", timeout=120000); page.add_style_tag(content="#hud,#__err{display:none!important}")
            for scr in ["menu", "shipyard", "worldmap", "codex", "levelup", "hud", "result"]:
                try:
                    R.setup_screen(page, scr); page.wait_for_timeout(250)
                    if scr == "codex":
                        page.evaluate("()=>{const g=window.__game; g.menu._codexSelectTab(0); g.render();}")
                    R.capture(page, SHOTS / f"u2_{scr}_{vpname}.png")
                    out["screens"].setdefault(scr, {})[vpname] = f"u2_{scr}_{vpname}.png"
                except Exception as e:
                    out["screens"].setdefault(scr, {})[vpname] = {"err": str(e)[:120]}
            # 额外页：设置/模式/每日/最佳/更多/历史/备战
            PRE = "const g=window.__game,m=g.menu; g.running=false; g._toMenu(); m._closeModals(); g.fade=0; g.fadeOut=0; g.slowmo=0; g.hitstop=0; m.time=4; if(g.result) g.result.active=false; "
            extras = {
                "settings": "()=>{" + PRE + "m.showSettings=true; g.render(); g.render();}",
                "modes": "()=>{" + PRE + "m._normalizeMode(); m.showModes=true; m._layoutModes&&m._layoutModes(); g.render(); g.render();}",
                "daily": "()=>{" + PRE + "m.showDaily=true; g.render(); g.render();}",
                "board": "()=>{" + PRE + "m.showBoard=true; g.render(); g.render();}",
                "more": "()=>{" + PRE + "m.showMore=true; g.render(); g.render();}",
                "prep": "()=>{" + PRE + "m.openPrep({from:'menu'}); g.render(); g.render();}",
                "history": "()=>{" + PRE + "m.showCodex=true; m._codexSelectTab(5); g.render(); g.render();}",
                "goals": "()=>{" + PRE + "m.showBoard=true; g.render(); g.render();}",
            }
            for en, js in extras.items():
                try:
                    page.evaluate(js); page.wait_for_timeout(180); R.capture(page, SHOTS / f"u2_{en}_{vpname}.png")
                    out["screens"].setdefault("extra_" + en, {})[vpname] = f"u2_{en}_{vpname}.png"
                except Exception as e:
                    out["screens"].setdefault("extra_" + en, {})[vpname] = {"err": str(e)[:120]}
            out["screens"].setdefault("vp_errors", {})[vpname] = errs[:4]
            ctx.close()
        b.close()
    OUT.write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
    print("nav:", json.dumps(out["nav"]["click_flow"], ensure_ascii=False))
    print("nav errors:", out["nav"]["errors"], out["nav"]["errors2"])
    print("codex tabs:", len(out["codex_tabs"]), "vp errors:", out["screens"].get("vp_errors"))
    print("->", OUT)

if __name__ == "__main__": main()
