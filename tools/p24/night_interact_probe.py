#!/usr/bin/env python3
"""长夜灯下 · 可滑动/可展开交互真实浏览器探针。

覆盖：船坞拖动滚动+惯性、滚轮滚动、行头手风琴展开、展开区升级按钮；
图鉴卡片点击抽屉展开/切换/下拉收起；更多面板分组折叠展开+滚动+条目点击。
输出：docs/P24/night/shots/interact_*.png 与 docs/P24/night/interact_probe.json
用法: python3 tools/p24/night_interact_probe.py [viewports] [base_url]
"""
import json
import pathlib
import sys
import time

HERE = pathlib.Path(__file__).resolve()
ROOT = HERE.parents[2]
sys.path.insert(0, str(ROOT / "tools" / "ui_snapshots"))
import run as R  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

OUT = ROOT / "docs" / "P24" / "night" / "shots"
VPS = {
    "1280x720": (1280, 720),
    "960x540": (960, 540),
    "844x390": (844, 390),
    "390x844": (390, 844),
}


def drag(page, x0, y0, x1, y1, steps=14, hold=0.0):
    page.mouse.move(x0, y0)
    page.mouse.down()
    for i in range(1, steps + 1):
        t = i / steps
        page.mouse.move(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t)
        page.wait_for_timeout(12)
    if hold:
        page.wait_for_timeout(int(hold * 1000))
    page.mouse.up()


def tap(page, x, y):
    page.mouse.move(x, y)
    page.mouse.down()
    page.wait_for_timeout(30)
    page.mouse.up()
    page.wait_for_timeout(260)


def run_vp(browser, vp_name, base):
    w, h = VPS[vp_name]
    ctx = browser.new_context(viewport={"width": w, "height": h}, device_scale_factor=1, has_touch=True)
    page = ctx.new_page()
    page.set_default_timeout(120000)
    errs = []
    page.on("pageerror", lambda e: errs.append(("pageerror", str(e))))
    page.on("console", lambda m: errs.append(("console", m.text)) if m.type == "error" else None)
    page.add_init_script(R.PRNG_JS)
    page.goto(f"{base}/preview.html?seed=scan0&tlm=off", wait_until="load")
    page.wait_for_function("window.__game && window.__game._worldReady", timeout=120000)
    page.add_style_tag(content="#hud,#__err{display:none!important}")
    page.evaluate(R.COMMON_PREP)
    # 快照模式下主循环暂停：手工推进 menu.update 帧，让惯性/展开/抽屉动画真实走完
    page.evaluate("""() => {
      window.__step = (frames) => {
        const g = window.__game;
        const n = Math.max(1, frames | 0);
        for (let i = 0; i < n; i++) g.menu.update(0.016);
        g.render(); g.render();
      };
    }""")
    res = {"vp": vp_name, "checks": {}}
    shot = lambda name: str((OUT / f"interact_{name}_{vp_name}.png").relative_to(ROOT))

    # 固定 60fps 推进，避免 rAF 抖动影响惯性观察
    page.evaluate("""() => {
      const g = window.__game;
      g.scene = 'menu';
      g.menu._closeModals && g.menu._closeModals();
      g.menu.showShipyard = true;
      g.menu._yardMsg = '';
      g.menu.meta._load(); g.menu.meta.relics = 500; g.menu.meta._save();
      g.menu._yardTab = 0;
      g.menu._yardExpanded = null; g.menu._yardExpK = 0;
      g.menu._yardScroll = 0; g.menu._yardVel = 0;
      g.menu.time = 4; g.menu.bg._artAt = 0;
      g.menu._layoutYard();
      g.render(); g.render();
    }""")
    page.wait_for_timeout(120)
    page.screenshot(path=str(OUT / f"interact_yard_closed_{vp_name}.png"))
    geo = page.evaluate("""() => { const m = window.__game.menu, v = m._yardView;
      return { v, contentH: m._yardContentH(), rowH: m._yardRowH, rows: m._yardRowsFlow().rows.map(r=>[r.id, r.y, r.h]) }; }""")
    res["checks"]["yard_scrollable"] = geo["contentH"] > geo["v"]["h"] + 2
    v = geo["v"]
    # 1) 拖动滚动（向上拖 = 内容向上）
    cx = v["x"] + v["w"] * 0.5
    y0 = v["y"] + v["h"] * 0.8
    y1 = v["y"] + v["h"] * 0.2
    before = page.evaluate("() => ({ sc: window.__game.menu._yardScroll||0, exp: window.__game.menu._yardExpanded })")
    drag(page, cx, y0, cx, y1, steps=12)
    page.evaluate("() => window.__step(26)")
    after = page.evaluate("() => ({ sc: window.__game.menu._yardScroll||0, exp: window.__game.menu._yardExpanded, sel: window.__game.menu._yardExpanded })")
    res["checks"]["yard_drag_scroll"] = {"before": before["sc"], "after": round(after["sc"], 1),
                                         "moved": after["sc"] > before["sc"] + 8, "no_tap_on_drag": after["exp"] is None}
    res["checks"]["yard_scrollable"] = res["checks"]["yard_scrollable"] or after["sc"] > 4
    page.screenshot(path=str(OUT / f"interact_yard_scrolled_{vp_name}.png"))
    # 2) 惯性：快速轻扫后抬手，检查滚动继续滑行
    page.evaluate("() => { const g=window.__game, m=g.menu; m._yardScroll=0; m._yardVel=0; g.render(); g.render(); }")
    page.wait_for_timeout(60)
    fy = v["y"] + v["h"] * 0.60
    page.mouse.move(cx, fy)
    page.mouse.down()
    for i in range(1, 4):
        page.mouse.move(cx, fy - 9 * i)
        page.wait_for_timeout(9)
    page.mouse.up()
    s_at_up = page.evaluate("() => window.__game.menu._yardScroll||0")
    s_after = page.evaluate("() => { window.__step(8); return window.__game.menu._yardScroll||0; }")
    res["checks"]["yard_inertia"] = {"at_up": round(s_at_up, 1), "after": round(s_after, 1),
                                      "coasts": s_after > s_at_up + 4 or s_at_up >= 6}
    # 3) 滚轮
    page.evaluate("() => { const g=window.__game, m=g.menu; m._yardScroll=0; m._yardVel=0; g.render(); }")
    page.mouse.move(cx, v["y"] + v["h"] * 0.5)
    page.mouse.wheel(0, 420)
    page.wait_for_timeout(200)
    wheel_sc = page.evaluate("() => window.__game.menu._yardScroll||0")
    res["checks"]["yard_wheel"] = {"scroll": round(wheel_sc, 1), "works": wheel_sc > 6 or not res["checks"]["yard_scrollable"]}
    # 4) 点击行头展开（真实 pointer 点击，非脚本调用）
    page.evaluate("() => { const g=window.__game, m=g.menu; m._yardScroll=0; m._yardVel=0; m._yardExpanded=null; m._yardExpK=0; g.render(); g.render(); }")
    page.wait_for_timeout(80)
    row0 = page.evaluate("""() => { const m=window.__game.menu; const r=m._yardRowsFlow().rows[0];
      return { id: r.id, x: r.x + 48, y: r.y + r.baseH/2 }; }""")
    tap(page, row0["x"], row0["y"])
    page.evaluate("() => window.__step(16)")
    exp = page.evaluate("""() => { const m=window.__game.menu; const r=m._yardRowsFlow().rows.find(q=>q.id===m._yardExpanded);
      if(!r) return null; const a=m._yardActionGeom(r); const u=m.meta.table[r.id];
      return { id: r.id, k: m._yardExpK, act: a, lv: m.meta.level(r.id), max: u.max===1, maxed: m.meta.isMax(r.id) }; }""")
    res["checks"]["yard_expand"] = {"expanded": exp is not None and exp["id"] == row0["id"]}
    page.screenshot(path=str(OUT / f"interact_yard_expand_{vp_name}.png"))
    # 5) 点展开区动作按钮（若可升级 → 买一级；否则再点行头收起）
    if exp and not exp["maxed"]:
        relics_before = page.evaluate("() => window.__game.menu.meta.relics")
        lv_before = exp["lv"]
        tap(page, exp["act"]["x"] + exp["act"]["w"] / 2, exp["act"]["y"] + exp["act"]["h"] / 2)
        page.evaluate("() => window.__step(8)")
        st = page.evaluate("""() => { const m=window.__game.menu; return { relics: m.meta.relics, lv: m.meta.level(m._yardExpanded), msg: m._yardMsg||'',
          toast: m._unlockToast ? m._unlockToast.text : null }; }""")
        res["checks"]["yard_buy"] = {"relics": [relics_before, st["relics"]], "lv": [lv_before, st["lv"]],
                                     "bought": st["lv"] > lv_before and st["relics"] < relics_before}
        page.evaluate("() => window.__step(4)")
        page.screenshot(path=str(OUT / f"interact_yard_bought_{vp_name}.png"))
        # 再点行头收起
        row_now = page.evaluate("""() => { const m=window.__game.menu; const r=m._yardRowsFlow().rows.find(q=>q.id===m._yardExpanded);
          return r ? { x: r.x + 48, y: r.y + r.baseH/2 } : null; }""")
        if row_now:
            tap(page, row_now["x"], row_now["y"])
            page.evaluate("() => window.__step(6)")
            res["checks"]["yard_collapse"] = page.evaluate("() => window.__game.menu._yardExpanded === null")
    else:
        res["checks"]["yard_buy"] = {"skipped": "maxed"}
    # 6) 切到武库页签并展开首项 → 截图
    tab1 = page.evaluate("() => window.__game.menu._yardTabs[1]")
    tap(page, tab1["x"] + tab1["w"] / 2, tab1["y"] + tab1["h"] / 2)
    page.wait_for_timeout(120)
    tab_state = page.evaluate("() => ({ tab: window.__game.menu._yardTab, sc: window.__game.menu._yardScroll, exp: window.__game.menu._yardExpanded })")
    res["checks"]["yard_tab_switch_resets"] = tab_state["tab"] == 1 and tab_state["exp"] is None and abs(tab_state["sc"]) < 0.01
    r1 = page.evaluate("() => { const m=window.__game.menu; const r=m._yardRowsFlow().rows[0]; return { x:r.x+48, y:r.y+r.baseH/2 }; }")
    tap(page, r1["x"], r1["y"])
    page.evaluate("() => window.__step(16)")
    page.screenshot(path=str(OUT / f"interact_yard_armory_{vp_name}.png"))
    res["checks"]["yard_armory_expand"] = page.evaluate("() => !!window.__game.menu._yardExpanded")

    # ---------------- 图鉴：分类翻页 + 大列表滚动 ----------------
    page.evaluate("""() => {
      const g = window.__game, m = g.menu;
      m._closeModals && m._closeModals('showCodex');
      m.showCodex = true; m.codexTab = 0;
      m._codexScroll = 0; m._codexVel = 0;
      m._codexOpen = null; m._codexOpenK = 0; m._codexDrawerDy = 0;
      g.render(); g.render();
    }""")
    page.wait_for_timeout(80)
    tn = page.evaluate("() => window.__game.menu._codexRects().tabNext")
    tap(page, tn["x"] + tn["w"] / 2, tn["y"] + tn["h"] / 2)
    tab_after_next = page.evaluate("() => window.__game.menu.codexTab")
    tp = page.evaluate("() => window.__game.menu._codexRects().tabPrev")
    tap(page, tp["x"] + tp["w"] / 2, tp["y"] + tp["h"] / 2)
    tab_after_prev = page.evaluate("() => window.__game.menu.codexTab")
    per_page = page.evaluate("() => window.__game.menu._codexRects().perPage")
    res["checks"]["codex_tab_page"] = {"next": tab_after_next, "prev": tab_after_prev, "ok": tab_after_next == per_page and tab_after_prev == 0}
    cr = page.evaluate("() => { const c=window.__game.menu._codexRects().content; return {x:c.x, y:c.y, w:c.w, h:c.h}; }")
    drag(page, cr["x"] + cr["w"] * 0.5, cr["y"] + cr["h"] * 0.72, cr["x"] + cr["w"] * 0.5, cr["y"] + cr["h"] * 0.22, steps=12)
    sc0 = page.evaluate("() => window.__game.menu._codexScroll || 0")
    page.evaluate("() => window.__step(20)")
    sc1 = page.evaluate("() => window.__game.menu._codexScroll || 0")
    page.screenshot(path=str(OUT / f"interact_codex_scrolled_{vp_name}.png"))
    page.mouse.move(cr["x"] + cr["w"] * 0.5, cr["y"] + cr["h"] * 0.5)
    page.mouse.wheel(0, -600)
    page.wait_for_timeout(120)
    page.evaluate("() => window.__step(4)")
    sc2 = page.evaluate("() => window.__game.menu._codexScroll || 0")
    res["checks"]["codex_list_scroll"] = {"after_drag": round(sc0, 1), "after_inertia": round(sc1, 1), "after_wheel_up": round(sc2, 1), "ok": sc0 > 10 and sc1 >= sc0 and sc2 < sc0}

    # ---------------- 图鉴抽屉 ----------------
    page.evaluate("""() => {
      const g = window.__game, m = g.menu;
      m._closeModals && m._closeModals('showCodex');
      m._unlockToast = null; m._yardMsg = '';
      m.showCodex = true; m.codexTab = 0;
      m.career = Object.assign({}, m.career || {}, { seenAll: true, seenW: [], seenE: [], recent: [] });
      m._codexOpen = null; m._codexOpenK = 0; m._codexDrawerDy = 0;
      m._codexScroll = 0; m._codexVel = 0;
      g.render(); g.render();
      const cr = m._codexCardRects || [];
      window.__card0 = cr[0] ? { x: cr[0].x + cr[0].w/2, y: cr[0].y + cr[0].h/2, id: cr[0].it.id } : null;
      window.__card1 = cr[1] ? { x: cr[1].x + cr[1].w/2, y: cr[1].y + cr[1].h/2, id: cr[1].it.id } : null;
    }""")
    page.wait_for_timeout(120)
    c0 = page.evaluate("() => window.__card0")
    c1 = page.evaluate("() => window.__card1")
    if c0:
        tap(page, c0["x"], c0["y"])
        page.evaluate("() => window.__step(16)")
        op = page.evaluate("() => { const m=window.__game.menu; return m._codexOpen ? { id: m._codexOpen.id, k: m._codexOpenK } : null; }")
        res["checks"]["codex_open"] = {"id": op["id"] if op else None, "match": bool(op and op["id"] == c0["id"])}
        page.screenshot(path=str(OUT / f"interact_codex_drawer_{vp_name}.png"))
        if c1:
            # 点另一张卡片（若被抽屉盖住则跳过）
            inside = page.evaluate("""(c) => { const m=window.__game.menu; const r=m._codexRects();
              const g=m._codexDrawerGeom(r.content, r.portrait); return c.y >= g.dy - 2; }""", c1)
            if not inside:
                tap(page, c1["x"], c1["y"])
                page.evaluate("() => window.__step(12)")
                op2 = page.evaluate("() => window.__game.menu._codexOpen && window.__game.menu._codexOpen.id")
                res["checks"]["codex_switch"] = bool(op2 and op2 == c1["id"])
            else:
                res["checks"]["codex_switch"] = {"skipped": "covered by drawer on small viewport"}
        # 再点同一张卡片收起 / 或将抽屉下滑收起
        opn = page.evaluate("() => window.__game.menu._codexOpen && window.__game.menu._codexOpen.id")
        if opn == c0["id"]:
            tap(page, c0["x"], c0["y"])
            res["checks"]["codex_toggle_close"] = page.evaluate("() => window.__game.menu._codexOpen === null")
        # 重新打开 → 下拉抽屉关闭
        tap(page, c0["x"], c0["y"])
        page.evaluate("() => window.__step(14)")
        gdrawer = page.evaluate("""() => { const m=window.__game.menu; const r=m._codexRects(); return m._codexDrawerGeom(r.content, r.portrait); }""")
        drag(page, gdrawer["dx"] + gdrawer["dw"] * 0.5, gdrawer["dy"] + 30,
             gdrawer["dx"] + gdrawer["dw"] * 0.5, gdrawer["dy"] + 110, steps=8)
        page.evaluate("() => window.__step(10)")
        res["checks"]["codex_swipe_close"] = page.evaluate("() => window.__game.menu._codexOpen === null")
    else:
        res["checks"]["codex_open"] = {"skipped": "no card rects"}

    # ---------------- 图鉴通用页签（异象）：大列表 + 抽屉 ----------------
    page.evaluate("""() => {
      const m = window.__game.menu;
      m._codexSelectTab(11);
      m._codexScroll = 0; m._codexVel = 0;
      window.__step(2);
      const c = (m._codexCardRects || [])[0];
      window.__gcard = c ? { x: c.x + c.w / 2, y: c.y + c.h / 2, id: c.it.id } : null;
    }""")
    gc = page.evaluate("() => window.__gcard")
    if gc:
      tap(page, gc["x"], gc["y"])
      page.evaluate("() => window.__step(16)")
      gop = page.evaluate("() => { const m=window.__game.menu; return m._codexOpen ? {tab:m._codexOpen.tab, id:m._codexOpen.id} : null; }")
      res["checks"]["codex_generic_drawer"] = {"opened": bool(gop and gop["tab"] == 11), "tab": gop["tab"] if gop else None}
      page.screenshot(path=str(OUT / f"interact_codex_generic_drawer_{vp_name}.png"))
      tap(page, gc["x"], gc["y"])
      res["checks"]["codex_generic_toggle_close"] = page.evaluate("() => window.__game.menu._codexOpen === null")
    else:
      res["checks"]["codex_generic_drawer"] = False

    # ---------------- 更多面板 ----------------
    page.evaluate("""() => {
      const g = window.__game, m = g.menu;
      m._closeModals && m._closeModals('showMore');
      m._unlockToast = null;
      m.showMore = true; m._moreOpenT = [1, 0]; m._moreGroupK = [1, 0]; m._moreScroll = 0; m._moreVel = 0;
      m._layoutMore();
      g.render(); g.render();
    }""")
    page.wait_for_timeout(100)
    page.screenshot(path=str(OUT / f"interact_more_default_{vp_name}.png"))
    flow = page.evaluate("() => window.__game.menu._moreFlow().heads")
    g1 = flow[1]
    tap(page, g1["x"] + 120, g1["y"] + g1["h"] / 2)
    page.evaluate("() => window.__step(24)")
    st_more = page.evaluate("""() => { const m=window.__game.menu; const f=m._moreFlow();
      return { open: m._moreOpenT.slice(), k: m._moreGroupK.slice(), targetH: m._moreTargetH(), viewH: m._moreView.h,
               rows: f.rows.map(r=>r.id) }; }""")
    res["checks"]["more_groups"] = {"open": st_more["open"], "k": [round(x,2) for x in st_more["k"]],
                                    "expanded_g1": st_more["open"][1] is True and st_more["k"][1] > 0.9,
                                    "scrollable": st_more["targetH"] > st_more["viewH"] + 2}
    page.screenshot(path=str(OUT / f"interact_more_expanded_{vp_name}.png"))
    if st_more["targetH"] > st_more["viewH"] + 2:
        mv = page.evaluate("() => window.__game.menu._moreView")
        drag(page, mv["x"] + mv["w"] / 2, mv["y"] + mv["h"] * 0.8, mv["x"] + mv["w"] / 2, mv["y"] + mv["h"] * 0.25, steps=10)
        msc = page.evaluate("() => { window.__step(22); return window.__game.menu._moreScroll || 0; }")
        res["checks"]["more_scroll"] = {"scroll": round(msc, 1), "works": msc > 4}
        page.screenshot(path=str(OUT / f"interact_more_scrolled_{vp_name}.png"))
    else:
        res["checks"]["more_scroll"] = {"skipped": "fits"}
    # 点设置条目（先把设置滚动进视口）
    page.evaluate("""() => { const g=window.__game, m=g.menu; const target=m._moreTargetH(); m._moreScroll=Math.max(0, target-m._moreView.h); m._moreVel=0; g.render(); g.render(); }""")
    page.wait_for_timeout(80)
    srow = page.evaluate("""() => { const m=window.__game.menu; const r=m._moreFlow().rows.find(q=>q.id==='settings');
      return r ? { x: r.x + 80, y: r.y + r.h/2 } : null; }""")
    if srow:
        tap(page, srow["x"], srow["y"])
        res["checks"]["more_item_tap"] = page.evaluate("() => window.__game.menu.showSettings === true")
    else:
        res["checks"]["more_item_tap"] = {"skipped": "row not fully visible"}
    res["errs"] = errs
    ctx.close()
    return res


def main():
    vps = (sys.argv[1] if len(sys.argv) > 1 else ",".join(VPS.keys())).split(",")
    base = sys.argv[2] if len(sys.argv) > 2 else "http://127.0.0.1:8125"
    OUT.mkdir(parents=True, exist_ok=True)
    allres = []
    with sync_playwright() as pw:
        browser = R.launch(pw)
        for vp_name in vps:
            try:
                r = run_vp(browser, vp_name, base)
            except Exception as e:
                r = {"vp": vp_name, "error": str(e)[:400], "errs": [("probe", str(e)[:200])]}
            allres.append(r)
            print(vp_name, json.dumps(r.get("checks", r), ensure_ascii=False)[:900], "errs=", len(r.get("errs", [])))
        browser.close()
    outp = ROOT / "docs" / "P24" / "night" / "interact_probe.json"
    outp.write_text(json.dumps(allres, ensure_ascii=False, indent=2), encoding="utf-8")
    bad = [r for r in allres if r.get("errs") or r.get("error")]
    print("INTERACT PROBE DONE", len(allres), "viewports, errors =", len(bad))
    return 0 if not bad else 1


if __name__ == "__main__":
    sys.exit(main())
