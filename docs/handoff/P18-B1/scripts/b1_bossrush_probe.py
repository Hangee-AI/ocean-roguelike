#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P18-B1 海王试炼（Boss Rush）实跑探针：
- 真实鼠标从主菜单入口进入（模式选择 → 海王试炼 → 起锚出海）
- 连打 3 轮（胜利→结算→再战一轮 ×3），核对五王顺序/狂潮相位/回血选卡节点/重开速度
- 失败可重来（船沉失败 + 海王遁走失败）
- console/pageerror/HTTP = 0
"""
from __future__ import annotations

import json
import sys
import time

sys.path.insert(0, str(__import__("pathlib").Path(__file__).resolve().parent))
from playwright.sync_api import sync_playwright  # noqa: E402

from b1_probe_common import (  # noqa: E402
    EVIDENCE, SHOTS, PageSession, launch, start_server,
)

BOT_JS = r"""
window.__BR = {
  pickOne() {
    const g = __game;
    if (!g.levelup || !g.levelup.active) return false;
    const chs = g.levelup.choices || [];
    const p = g.players[g.levelup.playerId ?? 0] || g.players[0];
    const pref = { sail:0, compass:1, ram:2, keel:3, repair:4, broadside:5, net:6, school:7, tide:8 };
    let best = -1, br = 999;
    for (let i = 0; i < chs.length; i++) {
      const c = chs[i];
      if (!c || c.picked) continue;
      if (g.levelup.pickedSet && g.levelup.pickedSet.has(i)) continue;
      if (g._choiceLegal && !g._choiceLegal(p, c)) continue;
      const id = c.id || c.kind || '';
      const r = pref[id] !== undefined ? pref[id] : (c.evolve ? 1 : 20);
      if (r < br) { br = r; best = i; }
    }
    if (best < 0) return false;
    g._pickChoice(best);
    return true;
  },
  stepUntil(maxFrames, stopFn) {
    const g = __game;
    const DT = 1 / 30;
    const tele = this.tele;
    for (let f = 0; f < maxFrames; f++) {
      if (g.finished) break;
      if (stopFn && stopFn(g)) break;
      if (g.levelup && g.levelup.active) {
        const hint = g.levelup.hint || '';
        if (hint.indexOf('出征整备') >= 0) tele.hints.intro = (tele.hints.intro || 0) + 1;
        if (hint.indexOf('潮汐补给') >= 0) tele.hints.node = (tele.hints.node || 0) + 1;
        if (!this.pickOne()) g.update(DT);
        continue;
      }
      const p = g.players[0];
      if (p && !p.wreck) {
        const b = g.boss;
        const tx = b && b.active && !b.killed ? b.x : g.mapGen.map.center.x;
        const ty = b && b.active && !b.killed ? b.y : g.mapGen.map.center.y;
        let dx = tx - p.ship.x, dy = ty - p.ship.y;
        const m = Math.hypot(dx, dy) || 1;
        g.input.channels[0] = { active: true, dx: dx / m, dy: dy / m, mag: 1, id: 0, touchId: null };
      }
      g.update(DT);
      const b = g.boss;
      if (b && b.active && !b.killed) {
        if (b.state === 'telegraph' && b.attack) {
          tele.telegraphs += 1;
          (tele.moves[b.type] = tele.moves[b.type] || {});
          tele.moves[b.type][b.attack] = true;
        }
        if (b.tide) tele.tide[b.type] = true;
        if (!tele.order.includes(b.type)) tele.order.push(b.type);
      }
    }
    return this.snap();
  },
  beginTele() {
    this.tele = { telegraphs: 0, moves: {}, tide: {}, order: [], hints: {} };
  },
  snap() {
    const g = __game;
    const s = __B1P.snap();
    return Object.assign(s, {
      cleared: g._b1 ? g._b1.cleared : 0,
      round: g._b1 ? g._b1.round : 0,
      tele: this.tele || null,
      weapons: g.players && g.players[0] ? { ...g.players[0].weapons } : null,
      fish: g.fishSchool ? g.fishSchool.fishes.length : 0,
    });
  },
  renderResultShot(waitFrames = 26) {
    const g = __game;
    for (let i = 0; i < waitFrames; i++) { g.result.update(1 / 30); }
    g.render();
  },
};
"""


def main():
    proc, url = start_server()
    failed = []
    out = {"ok": True}
    try:
        with sync_playwright() as pw:
            browser = launch(pw)
            sess = PageSession(browser, url, 960, 540)
            page = sess.page
            page.evaluate(BOT_JS)

            checks = []

            def check(name, cond, detail=""):
                checks.append({"name": name, "pass": bool(cond), "detail": detail})
                if not cond:
                    failed.append(f"{name}: {detail}")

            # 1) 真实鼠标入口：模式选择 → 海王试炼 → 起锚出海
            chip = page.evaluate("window.__B1P.chipCenter()")
            page.mouse.click(chip["x"], chip["y"])
            page.evaluate("window.__B1P.bootMenuRender()")
            mpan = page.evaluate("window.__B1P.modePanelInfo()")
            check("入口: 模式面板 7 行且不出界", mpan["show"] and len(mpan["items"]) == 7 and mpan["rowsIn"] and mpan["footIn"], json.dumps(mpan, ensure_ascii=False)[:240])
            check("入口: 海王试炼行存在且有规则说明", any(x == "海王试炼" for x in mpan["items"]) and "五王连战" in (mpan["bossDesc"] + mpan["bossFoot"]), mpan["bossDesc"] + mpan["bossFoot"])
            row = page.evaluate("window.__B1P.rowCenter('boss_rush')")
            page.mouse.click(row["x"], row["y"])
            page.evaluate("window.__B1P.bootMenuRender()")
            st = page.evaluate("window.__B1P.startCenter()")
            page.mouse.click(st["x"], st["y"])
            page.evaluate("""() => { const g=__game; if (g._pendingStart) { for (let i=0;i<600 && !g._worldReady;i++) g._pumpBake(50); g._pendingStart=false; g._startRunNow(); } window.__B1P.installFast(); }""")
            s0 = page.evaluate("window.__B1P.snap()")
            check("入口: 点击直达海王试炼局内", s0["scene"] == "game" and s0["mode"] == "boss_rush" and s0["b1"] and s0["b1"]["id"] == "boss_rush", json.dumps(s0, ensure_ascii=False)[:200])
            check("规则: 无小怪潮/3:00 撤离被关闭（mode 标志）", page.evaluate("() => { const m=__game.mode; return !!(m.noMapEvents && m.noTimeout && m.noEvac && m.noShark && m.noAttrition); }"), "")

            rounds = []
            for r in range(3):
                page.evaluate("window.__BR.beginTele()")
                if r == 0:
                    page.evaluate("__B1P.installFast()")
                # 等第一王上涌（含开场整备双选）
                page.evaluate("window.__BR.stepUntil(900, g => g.boss && g.boss.active && g.boss.state === 'telegraph')")
                if r == 0:
                    page.evaluate("__game.render()")
                    page.screenshot(path=str(SHOTS / "bossrush_boss_telegraph_960x540.png"))
                pre = page.evaluate("window.__BR.snap()")
                # 自动打完 5 王
                res = page.evaluate("window.__BR.stepUntil(9000, g => g.finished)")
                page.evaluate("window.__BR.renderResultShot(30)")
                if r == 0:
                    page.screenshot(path=str(SHOTS / "bossrush_result_960x540.png"))
                tele = res.get("tele") or {}
                moves = tele.get("moves") or {}
                tide = tele.get("tide") or {}
                order = tele.get("order") or []
                rr = {
                    "round": r + 1,
                    "t": res["t"],
                    "cleared": res["cleared"],
                    "win": res["pending"] and res["pending"]["win"],
                    "relics": res["pending"] and res["pending"]["relics"],
                    "score": res["pending"] and res["pending"]["score"],
                    "bossOrder": order,
                    "tideSeen": tide,
                    "moves": {k: sorted(v.keys()) for k, v in moves.items()},
                    "telegraphs": tele.get("telegraphs"),
                    "hints": tele.get("hints"),
                    "resultB1": res["resultB1"],
                    "againLabel": res["againLabel"],
                    "lv": res["lv"],
                    "fish": res["fish"],
                }
                rounds.append(rr)
                check(f"第{r+1}轮: 五王顺序正确", order == ["reef", "ice", "village", "graveyard", "trench"], str(order))
                check(f"第{r+1}轮: 五王均进入狂潮相位", all(tide.get(k) for k in ["reef", "ice", "village", "graveyard", "trench"]), str(tide))
                check(f"第{r+1}轮: 每王均有预警招式", all(len(moves.get(k, {})) >= 1 for k in ["reef", "ice", "village", "graveyard", "trench"]), str({k: len(v) for k, v in moves.items()}))
                check(f"第{r+1}轮: 斩王潮汐补给节点出现" + (" + 首轮出征整备双选" if r == 0 else ""), (tele.get("hints") or {}).get("node", 0) >= 1 and (r > 0 or (tele.get("hints") or {}).get("intro", 0) >= 1), str(tele.get("hints")))
                check(f"第{r+1}轮: 通关结算 5/5 且奖励既有遗物 140", rr["win"] and rr["cleared"] == 5 and rr["relics"] == 140 and rr["againLabel"] == "再战一轮", json.dumps(rr["resultB1"], ensure_ascii=False)[:240])
                # 再战一轮：真实点击「再战一轮」并量重开耗时
                btn = page.evaluate("() => { const b=__game.result.buttons.find(x=>x.id==='again'); return {x:b.x+b.w/2, y:b.y+b.h/2}; }")
                t0 = time.monotonic()
                page.mouse.click(btn["x"], btn["y"])
                restarted = page.evaluate("""() => {
                  const g=__game; window.__B1P.installFast();
                  window.__BR.beginTele();
                  let frames = 0;
                  for (let f=0; f<900; f++) {
                    frames++;
                    if (g.levelup && g.levelup.active) { if (!window.__BR.pickOne()) g.update(1/30); continue; }
                    const p = g.players[0];
                    if (p) { const b=g.boss; const tx=b&&b.active?b.x:g.mapGen.map.center.x, ty=b&&b.active?b.y:g.mapGen.map.center.y; let dx=tx-p.ship.x, dy=ty-p.ship.y; const m=Math.hypot(dx,dy)||1; g.input.channels[0]={active:true,dx:dx/m,dy:dy/m,mag:1,id:0,touchId:null}; }
                    g.update(1/30);
                    if (g.boss && g.boss.active && g.boss.state === 'telegraph') break;
                  }
                  return {scene:g.scene, mode:g.mode.id, cleared:g._b1.cleared, frames, bossType:g.boss.type, lv:g.players[0].level};
                }""")
                wall_ms = round((time.monotonic() - t0) * 1000, 1)
                check(f"第{r+1}轮→重开: 点击即回到第 1 王战斗", restarted["scene"] == "game" and restarted["mode"] == "boss_rush" and restarted["cleared"] == 0 and restarted["bossType"] == "reef", json.dumps(restarted, ensure_ascii=False))
                rr["restartFrames"] = restarted["frames"]
                rr["restartWallMs"] = wall_ms
                rr["restartSecSim"] = round(restarted["frames"] / 30, 2)
                if r == 2:
                    # 第 3 轮重开已经在打第 1 王：就此测失败路径（船沉）
                    page.evaluate("() => { const g=__game; const p=g.players[0]; p.ship.hp=0; g.update(1/30); }")
                    fail_s = page.evaluate("window.__BR.snap()")
                    page.evaluate("window.__BR.renderResultShot(24)")
                    page.screenshot(path=str(SHOTS / "bossrush_fail_retry_960x540.png"))
                    check("失败可重来: 船沉进入试炼中断结算", fail_s["scene"] == "result" and fail_s["resultB1"] and fail_s["resultB1"]["headline"] == "试炼中断" and fail_s["againLabel"] == "再战一轮", json.dumps(fail_s["resultB1"], ensure_ascii=False)[:220])
                    check("失败结算: 写明已斩进度与重来方式", "已斩" in (fail_s["resultB1"]["short"] or "") and "重来" in (fail_s["resultB1"]["short"] or ""), fail_s["resultB1"]["short"])
                    # 真实点击再战一轮
                    btn2 = page.evaluate("() => { const b=__game.result.buttons.find(x=>x.id==='again'); return {x:b.x+b.w/2,y:b.y+b.h/2}; }")
                    page.mouse.click(btn2["x"], btn2["y"])
                    after_fail = page.evaluate("""() => { const g=__game; window.__B1P.installFast(); window.__BR.stepUntil(300, g => g.boss && g.boss.active && g.boss.state === 'telegraph'); return window.__BR.snap(); }""")
                    check("失败可重来: 再战一轮恢复新一局", after_fail["scene"] == "game" and after_fail["b1"] and after_fail["b1"]["cleared"] == 0, json.dumps(after_fail, ensure_ascii=False)[:180])
                    # 海王遁走失败
                    page.evaluate("() => { const g=__game; g.boss._events=g.events; g.boss._leave(g.events); g.update(1/30); }")
                    esc = page.evaluate("window.__BR.snap()")
                    check("失败可重来: 海王遁走同样判负并给重来", esc["scene"] == "result" and esc["resultB1"] and "遁走" in esc["resultB1"]["sub"], json.dumps(esc["resultB1"], ensure_ascii=False)[:220])

            out["rounds"] = rounds
            out["checks"] = checks
            out["errors"] = sess.errors
            out["http"] = sess.http
            out["fatal"] = sess.fatal()
            check("探针: console/pageerror/HTTP = 0", not sess.errors and not sess.http, str((sess.errors[:3], sess.http[:3])))
            check("探针: 无致命错误浮层", not sess.fatal().strip(), sess.fatal()[:240])
            out["ok"] = not failed
            out["failed"] = failed
            (EVIDENCE / "bossrush_probe.json").write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
            print(json.dumps({"ok": out["ok"], "rounds": rounds, "failed": failed, "checks": len(checks)}, ensure_ascii=False, indent=2))
            sess.close()
            browser.close()
    finally:
        proc.terminate()
    if failed:
        sys.exit(1)


if __name__ == "__main__":
    main()
