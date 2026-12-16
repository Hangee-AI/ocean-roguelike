#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P18-B1 三视口入口/面板/局内 HUD/结算 实拍与点击探针（320×568 / 390×844 / 1280×720）。"""
from __future__ import annotations

import json
import sys

sys.path.insert(0, str(__import__("pathlib").Path(__file__).resolve().parent))
from playwright.sync_api import sync_playwright  # noqa: E402

from b1_probe_common import EVIDENCE, SHOTS, PageSession, launch, start_server  # noqa: E402

VIEWS = [(320, 568), (390, 844), (1280, 720)]

BOT_JS = r"""
window.__UI = {
  pickOne() {
    const g = __game;
    if (!g.levelup || !g.levelup.active) return false;
    const chs = g.levelup.choices || [];
    const p = g.players[g.levelup.playerId ?? 0] || g.players[0];
    for (let i = 0; i < chs.length; i++) {
      const c = chs[i];
      if (!c || c.picked) continue;
      if (g.levelup.pickedSet && g.levelup.pickedSet.has(i)) continue;
      if (g._choiceLegal && !g._choiceLegal(p, c)) continue;
      g._pickChoice(i);
      return true;
    }
    return false;
  },
  runDaily(seconds) {
    const g = __game; const n = Math.ceil(seconds * 30);
    for (let i = 0; i < n; i++) {
      if (g.finished) break;
      if (g.levelup && g.levelup.active) { if (!this.pickOne()) g.update(1 / 30); continue; }
      const p = g.players[0];
      if (p && !p.wreck) {
        const s = p.ship; let tx = g.mapGen.map.center.x, ty = g.mapGen.map.center.y, best = 1e18;
        for (const o of g.xpOrbs) { const d = (o.x - s.x) ** 2 + (o.y - s.y) ** 2; if (d < best) { best = d; tx = o.x; ty = o.y; } }
        let dx = tx - s.x, dy = ty - s.y; const m = Math.hypot(dx, dy) || 1;
        g.input.channels[0] = { active: true, dx: dx / m, dy: dy / m, mag: 1, id: 0, touchId: null };
      }
      g.update(1 / 30);
    }
    return __B1P.snap();
  },
  finish(win = true) {
    const g = __game;
    for (let k = 0; k < 12; k++) { if (!this.pickOne()) break; }
    for (const p of g.players) p.pendingLevels = 0;
    if (g.levelup && g.levelup.active) g.levelup.close();
    if (!g.finished) g._finishRun(win);
    return __B1P.snap();
  },
  renderResult(frames = 30) {
    const g = __game;
    for (let i = 0; i < frames; i++) g.result.update(1 / 30);
    g.render();
  },
  runBoss(maxFrames = 9000, stopAtTelegraph = false) {
    const g = __game;
    for (let f = 0; f < maxFrames; f++) {
      if (g.finished) break;
      if (g.levelup && g.levelup.active) { if (!this.pickOne()) g.update(1 / 30); continue; }
      const p = g.players[0];
      if (p && !p.wreck) {
        const b = g.boss; const tx = b && b.active && !b.killed ? b.x : g.mapGen.map.center.x;
        const ty = b && b.active && !b.killed ? b.y : g.mapGen.map.center.y;
        let dx = tx - p.ship.x, dy = ty - p.ship.y; const m = Math.hypot(dx, dy) || 1;
        g.input.channels[0] = { active: true, dx: dx / m, dy: dy / m, mag: 1, id: 0, touchId: null };
      }
      g.update(1 / 30);
      if (stopAtTelegraph && g.boss && g.boss.active && g.boss.state === 'telegraph') return { done: false, boss: g.boss.type, atk: g.boss.attack };
    }
    return { done: true, snap: __B1P.snap() };
  },
  advanceToTelegraph(maxFrames = 900) {
    const g = __game;
    for (let f = 0; f < maxFrames; f++) {
      if (g.levelup && g.levelup.active) { if (!this.pickOne()) g.update(1 / 30); continue; }
      const p = g.players[0];
      if (p && !p.wreck) {
        const b = g.boss; const tx = b && b.active ? b.x : g.mapGen.map.center.x;
        const ty = b && b.active ? b.y : g.mapGen.map.center.y;
        let dx = tx - p.ship.x, dy = ty - p.ship.y; const m = Math.hypot(dx, dy) || 1;
        g.input.channels[0] = { active: true, dx: dx / m, dy: dy / m, mag: 1, id: 0, touchId: null };
      }
      g.update(1 / 30);
      if (g.boss && g.boss.active && g.boss.state === 'telegraph') return true;
    }
    return false;
  },
  settleToMenu() {
    const g = __game;
    if (g.scene === 'result') { g._settleRun(); g._toMenu(); }
    g.render();
  },
};
"""


def main():
    proc, url = start_server()
    out = {"ok": True, "views": []}
    failed = []
    try:
        with sync_playwright() as pw:
            browser = launch(pw)
            for (w, h) in VIEWS:
                tag = f"{w}x{h}"
                sess = PageSession(browser, url, w, h, init_script="window.__TIDE_DAY='20261217';")
                page = sess.page
                page.evaluate(BOT_JS)
                rec = {"view": tag}

                def check(name, cond, detail=""):
                    if not cond:
                        failed.append(f"[{tag}] {name}: {detail}")
                    rec.setdefault("checks", []).append({"name": name, "pass": bool(cond), "detail": detail})
                    return bool(cond)

                # 主菜单（E3 基线入口数不新增按钮）
                page.evaluate("__game.render()")
                page.screenshot(path=str(SHOTS / f"menu_{tag}.png"))
                btn_ids = page.evaluate("() => __game.menu.buttons.map(b => b.id)")
                rec["menuButtons"] = btn_ids
                check("主菜单未新增一级按钮（沿用 E3 入口）", not any(x in btn_ids for x in ["boss_rush", "daily_tide"]), str(btn_ids))

                # 打开模式面板
                chip = page.evaluate("window.__B1P.chipCenter()")
                page.mouse.click(chip["x"], chip["y"])
                page.evaluate("window.__B1P.bootMenuRender()")
                page.screenshot(path=str(SHOTS / f"modes_{tag}.png"))
                mpan = page.evaluate("window.__B1P.modePanelInfo()")
                rec["modePanel"] = {k: mpan[k] for k in ("head", "items", "rows", "foot", "rowsIn", "footIn", "rowMinH", "dailyDesc", "dailyFoot", "bossFoot")}
                check("模式面板 7 行、全部在面板内", len(mpan["items"]) == 7 and mpan["rowsIn"] and mpan["footIn"], json.dumps(mpan, ensure_ascii=False)[:200])
                check("模式行可见高度 ≥44", mpan["rowMinH"] >= 44, str(mpan["rowMinH"]))
                check("每日潮汐行展示今日种子与未挑战", "20261217" in mpan["dailyDesc"] and "未挑战" in mpan["dailyDesc"], mpan["dailyDesc"])
                check("每日潮汐规则行展示种子/状态/词缀", "20261217" in mpan["dailyFoot"] and "词缀" in mpan["dailyFoot"], mpan["dailyFoot"])
                check("海王试炼规则行说清回血/选卡/重来", "回血" in mpan["bossFoot"] and "选 1 张卡" in mpan["bossFoot"] and "重来" in mpan["bossFoot"], mpan["bossFoot"])

                # 真实点击进入每日潮汐
                row = page.evaluate("window.__B1P.rowCenter('daily_tide')")
                page.mouse.click(row["x"], row["y"])
                page.evaluate("window.__B1P.bootMenuRender()")
                page.screenshot(path=str(SHOTS / f"menu_daily_{tag}.png"))
                st = page.evaluate("window.__B1P.startCenter()")
                page.mouse.click(st["x"], st["y"])
                page.evaluate("""() => { const g=__game; if (g._pendingStart) { for(let i=0;i<600&&!g._worldReady;i++) g._pumpBake(50); g._pendingStart=false; g._startRunNow(); } window.__B1P.installFast(); }""")
                page.evaluate("window.__UI.runDaily(1.2)")
                page.evaluate("__game.render()")
                page.screenshot(path=str(SHOTS / f"hud_daily_{tag}.png"))
                ds = page.evaluate("window.__B1P.snap()")
                check("入口点击→每日潮汐局内", ds["scene"] == "game" and ds["mode"] == "daily_tide" and ds["seed"] == "20261217" and ds["boss"]["trial"], json.dumps(ds, ensure_ascii=False)[:180])
                # 结算（首日）
                page.evaluate("window.__UI.finish(true)")
                page.evaluate("window.__UI.renderResult(30)")
                page.screenshot(path=str(SHOTS / f"result_daily_{tag}.png"))
                dr = page.evaluate("window.__B1P.snap()")
                check("每日潮汐结算: 显示今日种子/契约/词缀/首次结果", dr["resultActive"] and dr["resultB1"] and "20261217" in dr["resultB1"]["title"] and "首次结果" in dr["resultB1"]["short"], json.dumps(dr["resultB1"], ensure_ascii=False)[:220])
                check("每日潮汐结算: 重开按钮为再跑今日潮", dr["againLabel"] == "再跑今日潮", str(dr["againLabel"]))
                # 回菜单看已挑战状态
                page.evaluate("window.__UI.settleToMenu()")
                page.screenshot(path=str(SHOTS / f"menu_daily_after_{tag}.png"))
                mstat = page.evaluate("() => ({desc: __game.menu._modeRowDesc(__game.menu.modes.find(x=>x.id==='daily_tide')), foot: __game.menu._modeRuleFoot(__game.menu.modes.find(x=>x.id==='daily_tide')), chip: __game.menu._modeItem().name, tide: __game.menu.trials.dailyTide()})")
                check("回菜单显示已挑战与最佳", mstat["tide"]["challenged"] and "已挑战" in mstat["desc"] and "最佳" in mstat["foot"], json.dumps(mstat, ensure_ascii=False)[:220])

                # 进入海王试炼
                chip = page.evaluate("window.__B1P.chipCenter()")
                page.mouse.click(chip["x"], chip["y"])
                page.evaluate("window.__B1P.bootMenuRender()")
                if not page.evaluate("__game.menu.showModes"):
                    page.mouse.click(chip["x"], chip["y"])
                    page.evaluate("window.__B1P.bootMenuRender()")
                row2 = page.evaluate("window.__B1P.rowCenter('boss_rush')")
                page.mouse.click(row2["x"], row2["y"])
                page.evaluate("window.__B1P.bootMenuRender()")
                page.screenshot(path=str(SHOTS / f"menu_boss_{tag}.png"))
                st = page.evaluate("window.__B1P.startCenter()")
                page.mouse.click(st["x"], st["y"])
                page.evaluate("""() => { const g=__game; if (g._pendingStart) { for(let i=0;i<600&&!g._worldReady;i++) g._pumpBake(50); g._pendingStart=false; g._startRunNow(); } window.__B1P.installFast(); }""")
                okT = page.evaluate("window.__UI.advanceToTelegraph(900)")
                page.evaluate("__game.render()")
                page.screenshot(path=str(SHOTS / f"hud_boss_{tag}.png"))
                bs = page.evaluate("window.__B1P.snap()")
                check("入口点击→海王试炼第1王预警", bs["scene"] == "game" and bs["mode"] == "boss_rush" and okT and bs["boss"]["type"] == "reef" and bs["boss"]["trial"], json.dumps(bs, ensure_ascii=False)[:220])
                # 快速通关 5 王
                page.evaluate("window.__UI.runBoss(9000)")
                page.evaluate("window.__UI.renderResult(30)")
                page.screenshot(path=str(SHOTS / f"result_boss_{tag}.png"))
                br = page.evaluate("window.__B1P.snap()")
                check("海王试炼结算: 试炼通过/5王/重开按钮", br["resultActive"] and br["resultB1"] and br["resultB1"]["headline"] == "试炼通过" and "5/5" in br["resultB1"]["title"] and br["againLabel"] == "再战一轮", json.dumps(br["resultB1"], ensure_ascii=False)[:220])
                check("HUD 显示海王试炼进度", bs["ex"] and bs["ex"]["b1"] and "海王试炼" in bs["ex"]["phase"] and "已斩" in bs["ex"]["b1"]["hudLine"], json.dumps(bs["ex"], ensure_ascii=False))

                rec["errors"] = sess.errors
                rec["http"] = sess.http
                rec["fatal"] = sess.fatal()
                check("三视口: console/pageerror/HTTP = 0", not sess.errors and not sess.http, str((sess.errors[:3], sess.http[:3])))
                check("三视口: 无致命错误浮层", not sess.fatal().strip(), sess.fatal()[:200])
                out["views"].append(rec)
                sess.close()
            browser.close()
    finally:
        proc.terminate()
    out["ok"] = not failed
    out["failed"] = failed
    (EVIDENCE / "ui_probe.json").write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({"ok": out["ok"], "failed": failed, "views": [{"view": v["view"], "modeRows": len(v["modePanel"]["items"]), "rowMinH": v["modePanel"]["rowMinH"]} for v in out["views"]]}, ensure_ascii=False, indent=2))
    if failed:
        sys.exit(1)


if __name__ == "__main__":
    main()
