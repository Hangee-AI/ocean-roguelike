#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P24-23 新手首小时真实流程探针：真实点击主菜单→出航准备→首局（3s 船/鱼/摇杆、6s 操作提示、18s 目标提示、首升级≤25s、完整结束）→
第二局换船（真实点击准备面板）且不重复新手提示→第三局长线目标与入口解释。输出 docs/P24/u2/onboarding_probe.json + 截图。"""
import json, pathlib, sys, time
HERE = pathlib.Path(__file__).resolve(); ROOT = HERE.parents[2]
sys.path.insert(0, str(ROOT / "tools" / "ui_snapshots")); import run as R
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8125"
SHOTS = ROOT / "docs" / "P24" / "u2" / "shots"; SHOTS.mkdir(parents=True, exist_ok=True)
OUT = ROOT / "docs" / "P24" / "u2" / "onboarding_probe.json"

BOT_JS = r"""
window.__u2ob = {
  tips: [], firstLevelAt: null, panels: 0, install(g) {
    this.g = g; this.tips = []; this.firstLevelAt = null; this.panels = 0;
    if (g.hud && g.hud.onEvent && !g.hud.__u2wrapped) {
      const orig = g.hud.onEvent.bind(g.hud); g.hud.__u2wrapped = true;
      g.hud.onEvent = (e) => { if (e && typeof e.text === 'string' && /拖动|目标|撤离|荧光|侧舷/.test(e.text)) {
          window.__u2ob.tips.push({ type: e.type, text: e.text, t: +(g.director.time || 0).toFixed(2), wall: +(performance.now()/1000).toFixed(2), scene: g.scene }); }
        return orig(e); };
    }
  },
  pick(g) {
    const lv = g.levelup; if (!lv || !lv.active) return false;
    const chs = lv.choices || [];
    let idx = 0;
    for (let i = 0; i < chs.length; i++) { if (lv.pickedSet && lv.pickedSet.has(i)) continue; idx = i; break; }
    const ok = g._pickChoice(idx);
    if (!ok && lv._hardClose) lv._hardClose();
    return true;
  },
  steer(g, p) {
    if (!p || p.wreck || !p.ship || p.ship.hp <= 0) return;
    const s = p.ship; const threats = [];
    for (const f of (g.fishSchool ? g.fishSchool.fishes : [])) { if (f.dead) continue; const dx = f.x - s.x, dy = f.y - s.y, d = Math.hypot(dx, dy);
      const r = (f.kind === 'puffer' || f.kind === 'angler') ? 270 : 140; if (d < r) threats.push({ dx, dy, d, r, kind: f.kind }); }
    let orb = null, od = 1e18;
    for (const o of (g.xpOrbs || [])) { const dx = o.x - s.x, dy = o.y - s.y, d2 = dx*dx + dy*dy; if (d2 < od) { od = d2; orb = o; } }
    const m = 260; let bestA = 0, best = -1e18, lx = p.__ldx || 0, ly = p.__ldy || 0; const N = 16;
    for (let k = 0; k < N; k++) { const a = k / N * Math.PI * 2, cx = Math.cos(a), cy = Math.sin(a); let sc = 0;
      for (const t of threats) { const ux = t.dx / (t.d || 1), uy = t.dy / (t.d || 1); const toward = cx*ux + cy*uy; const w = t.d < 80 ? 4.2 : t.kind === 'puffer' ? 3.2 : t.kind === 'angler' ? 3.0 : 2.0; sc -= toward * w * (1 - t.d / (t.r || 240)); }
      if (orb) { const dx = orb.x - s.x, dy = orb.y - s.y, d = Math.hypot(dx, dy) || 1; sc += (cx*dx/d + cy*dy/d) * 2.0; }
      const boss = g.boss && g.boss.active ? g.boss : null;
      if (boss) { const dx = boss.x - s.x, dy = boss.y - s.y, d = Math.hypot(dx, dy) || 1; const toward = (cx*dx + cy*dy) / d; if (d < 480 && !(boss.state === 'recover' && d > 180)) sc -= toward * 3.0; else if (boss.state === 'recover' && d > 100) sc += toward * 2.0; }
      if (s.x < m) sc += cx * 1.6; if (s.x > 2600 - m) sc -= cx * 1.6; if (s.y < m) sc += cy * 1.6; if (s.y > 1400 - m) sc -= cy * 1.6;
      sc += 0.25 * (cx*lx + cy*ly); if (sc > best) { best = sc; bestA = a; } }
    p.__ldx = Math.cos(bestA); p.__ldy = Math.sin(bestA);
    g.input.channels[p.id] = { active: true, dx: p.__ldx, dy: p.__ldy, mag: 1 };
  },
  tick() {
    const g = this.g; if (!g) return {};
    if (g.levelup && g.levelup.active) { if (this.firstLevelAt == null) this.firstLevelAt = +(g.director.time || 0).toFixed(2); this.pick(g); this.panels++; }
    for (const p of (g.players || [])) this.steer(g, p);
    const p0 = g.players && g.players[0];
    return { scene: g.scene, finished: !!g.finished, t: +(g.director && g.director.time || 0).toFixed(2),
      firstRun: g.onboarding && g.onboarding.firstRun, active: g.onboarding && g.onboarding.active, novice: g.onboarding && g.onboarding.novice,
      tips: this.tips.slice(), firstLevelAt: this.firstLevelAt, levelup: !!(g.levelup && g.levelup.active),
      hp: p0 && p0.ship ? Math.round(p0.ship.hp) : 0, level: p0 ? p0.level : 0, kills: p0 ? p0.kills : 0,
      pending: g._pending ? { win: !!g._pending.win, time: +(g._pending.time || 0).toFixed(1), score: g._pending.score, kills: g._pending.kills } : null };
  },
  fast() {
    const g = this.g; let n = 0;
    for (; n < 6600 && !g.finished; n++) {
      if (g.levelup && g.levelup.active) { if (this.firstLevelAt == null) this.firstLevelAt = +(g.director.time || 0).toFixed(2); this.pick(g); this.panels++; continue; }
      for (const p of (g.players || [])) this.steer(g, p);
      g.update(1 / 30);
    }
    return { steps: n, finished: !!g.finished, scene: g.scene, pending: g._pending ? { win: !!g._pending.win, time: +(g._pending.time || 0).toFixed(1), score: g._pending.score, kills: g._pending.kills } : null,
      level: g.players[0] && g.players[0].level, firstLevelAt: this.firstLevelAt };
  }
};
"""

def click(page, r):
    page.mouse.click(r["x"] + r["w"] / 2, r["y"] + r["h"] / 2)

def wait_ready(page):
    page.wait_for_function("window.__game && window.__game._worldReady", timeout=120000)

def main():
    out = {"base": BASE, "checks": {}, "errors": []}; errs = out["errors"]
    with sync_playwright() as pw:
        b = R.launch(pw); ctx = b.new_context(viewport={"width": 1280, "height": 720}, device_scale_factor=1, has_touch=True)
        page = ctx.new_page(); page.set_default_timeout(120000)
        page.on("pageerror", lambda e: errs.append(("pageerror", str(e))))
        page.on("console", lambda m: errs.append(("console", m.text)) if m.type == "error" else None)
        page.goto(f"{BASE}/preview.html?seed=scan0&tlm=off&ob=u2", wait_until="load"); wait_ready(page)
        # 主菜单入口文案
        out["menu"] = page.evaluate("""()=>{const m=window.__game.menu; return { buttons:m.buttons.map(b=>[b.id,b.label]), modes:m.modes.slice(0,3).map(x=>x.name||x.id), intro:m.introLine||'', tips:m._guideRows||null }}""")
        # 首局：真实点击 起锚出海 → 确认出航
        click(page, page.evaluate("()=>window.__game.menu.buttons.find(b=>b.id==='start')")); page.wait_for_timeout(350)
        prep = page.evaluate("""()=>{const m=window.__game.menu; return { open:m.showPrep, go:m._prepGo, ships:m._prepShipRects, roster:(m._shipRoster?m._shipRoster():[]).map(s=>({id:s.id,name:s.name,owned:s.owned,kit:s.kit})), carried:m._prepCarried?m._prepCarried():[] , texts:[...document.querySelectorAll('*')].length } }""")
        out["prep_run1"] = {"open": prep["open"], "roster": prep["roster"], "carried": prep["carried"], "hasGo": bool(prep["go"])}
        R.capture(page, SHOTS / "u2_onboard_prep_1280x720.png")
        click(page, prep["go"])
        page.wait_for_function("window.__game.scene === 'game'", timeout=30000)
        page.evaluate(BOT_JS); page.evaluate("()=>{window.__u2ob.install(window.__game);}")
        # 实时跑到 19.5s 或提前死亡（记录 3s/6s/18s 截图与提示）
        start_wall = time.time(); shot3 = shot6 = shot18 = False; snap3 = None; last = {}
        while time.time() - start_wall < 45:
            last = page.evaluate("window.__u2ob.tick()")
            if not shot3 and last.get("t", 0) >= 3:
                R.capture(page, SHOTS / "u2_onboard_3s_1280x720.png"); shot3 = True; snap3 = last
            if not shot6 and any(x["text"].startswith("拖动转向") for x in last.get("tips", [])):
                R.capture(page, SHOTS / "u2_onboard_6s_tip_1280x720.png"); shot6 = True
            if not shot18 and any("前 30 秒目标" in x["text"] for x in last.get("tips", [])):
                R.capture(page, SHOTS / "u2_onboard_18s_tip_1280x720.png"); shot18 = True; break
            if last.get("finished") or last.get("scene") != "game": break
            page.wait_for_timeout(90)
        out["run1_realtime"] = {"t": last.get("t"), "tips": last.get("tips"), "firstLevelAt": last.get("firstLevelAt"), "hp": last.get("hp"), "level": last.get("level"),
            "novice": last.get("novice"), "firstRun": last.get("firstRun"), "active": last.get("active"), "panels": last.get("panels")}
        out["run1_t3s"] = snap3 and {k: snap3.get(k) for k in ["t", "hp", "level", "kills"]}
        # 快进完成首局
        fin1 = page.evaluate("window.__u2ob.fast()"); page.wait_for_timeout(500)
        r1 = page.evaluate("window.__u2ob.tick()")
        out["run1_finish"] = {**fin1, "scene": r1.get("scene"), "pending": r1.get("pending"), "tips": r1.get("tips"), "firstLevelAt": r1.get("firstLevelAt"), "panels": r1.get("panels")}
        R.capture(page, SHOTS / "u2_onboard_run1_result_1280x720.png")
        out["after_run1_storage"] = page.evaluate("()=>{try{return JSON.parse(localStorage.getItem('nuchaogufan_run_tips_v4'))}catch(e){return localStorage.getItem('nuchaogufan_run_tips_v4')}}")
        out["after_run1_career"] = page.evaluate("""async()=>{const {Career}=await import('/js/career.js');const c=Career.load();return {runs:c.runs,wins:c.wins,recent:c.recent}}""")
        out["result_after_run1"] = page.evaluate("()=>{const g=window.__game; return {pending: g._pending ? {win:!!g._pending.win,time:g._pending.time} : null, scene:g.scene}}")
        # 回主菜单：真实点击结算页「回船坞」按钮（走 _settleRun 落盘）
        page.wait_for_timeout(300)
        rbtn = page.evaluate("()=>{const r=window.__game.result; const b=(r.buttons||[]).find(x=>x.id==='menu')||(r.buttons||[]).find(x=>x.id==='again'); if(!b) return null; const h=b.hit||b; return {x:h.x+h.w/2,y:h.y+h.h/2,id:b.id}}")
        out["result_button_clicked"] = rbtn
        if rbtn: page.mouse.click(rbtn["x"], rbtn["y"]); page.wait_for_timeout(700)
        if page.evaluate("()=>window.__game.scene") != "menu": page.evaluate("()=>{window.__game._toMenu();}"); page.wait_for_timeout(400)
        out["after_run1_settled"] = page.evaluate("""async()=>{const {Career}=await import('/js/career.js');const c=Career.load();return {runs:c.runs,wins:c.wins,recent:c.recent}}""")
        # 第二局：真实点击 起锚，换成第二艘可用船（撞角船），确认新手提示不再出现
        click(page, page.evaluate("()=>window.__game.menu.buttons.find(b=>b.id==='start')")); page.wait_for_timeout(350)
        prep2 = page.evaluate("""()=>{const m=window.__game.menu; return {go:m._prepGo, ships:m._prepShipRects, roster:(m._shipRoster?m._shipRoster():[]).map(s=>({id:s.id,name:s.name,owned:s.owned,selectable:s.selectable})), sel:m.selectedShip, carried:m._prepCarried?m._prepCarried():[]}}""")
        idx2 = next((i for i, s in enumerate(prep2["roster"]) if s["owned"] and s["selectable"] and s["id"] != "sail"), 0)
        if prep2["ships"] and idx2 < len(prep2["ships"]): click(page, prep2["ships"][idx2]); page.wait_for_timeout(200)
        prep2b = page.evaluate("""()=>{const m=window.__game.menu; return {sel:m.selectedShip, roster:(m._shipRoster?m._shipRoster():[]).map(s=>({id:s.id,name:s.name,owned:s.owned,selectable:s.selectable})), carried:m._prepCarried?m._prepCarried():[], msg:m._prepMsg}}""")
        out["prep_run2"] = {"pickedIndex": idx2, "ship": prep2b["roster"][prep2b["sel"]]["id"] if prep2b["roster"] else None, "carried": prep2b["carried"], "msg": prep2b["msg"]}
        R.capture(page, SHOTS / "u2_onboard_run2_prep_1280x720.png")
        click(page, prep2["go"]); page.wait_for_function("window.__game.scene === 'game'", timeout=30000)
        page.evaluate("()=>{window.__u2ob.install(window.__game);}")
        t0 = time.time(); last2 = {}
        while time.time() - t0 < 9:
            last2 = page.evaluate("window.__u2ob.tick()")
            if last2.get("finished") or last2.get("scene") != "game": break
            page.wait_for_timeout(120)
        out["run2_realtime"] = {k: last2.get(k) for k in ["t", "firstRun", "active", "novice", "tips", "firstLevelAt", "hp"]}
        R.capture(page, SHOTS / "u2_onboard_run2_no_tips.png")
        fin2 = page.evaluate("window.__u2ob.fast()"); page.wait_for_timeout(350)
        out["run2_finish"] = {**fin2, "tips": page.evaluate("window.__u2ob.tips")}
        out["after_run2"] = page.evaluate("""async()=>{const {Career}=await import('/js/career.js');const c=Career.load(); const g=window.__game; return {runs:c.runs,wins:c.wins,recent:c.recent.slice(0,2), pending:g._pending?{win:!!g._pending.win,time:g._pending.time,score:g._pending.score}:null}}""")
        # 结算 → 真实点「回船坞」落盘后再进第三局
        page.wait_for_timeout(300)
        rbtn2 = page.evaluate("()=>{const r=window.__game.result; const b=(r.buttons||[]).find(x=>x.id==='menu'); if(!b) return null; const h=b.hit||b; return {x:h.x+h.w/2,y:h.y+h.h/2}}")
        if rbtn2: page.mouse.click(rbtn2["x"], rbtn2["y"]); page.wait_for_timeout(700)
        if page.evaluate("()=>window.__game.scene") != "menu": page.evaluate("()=>{window.__game._toMenu(); window.__game._settleRun && window.__game._settleRun();}"); page.wait_for_timeout(350)
        out["after_run2_settled"] = page.evaluate("""async()=>{const {Career}=await import('/js/career.js');const c=Career.load();return {runs:c.runs,wins:c.wins,recent:c.recent.slice(0,2)}}""")
        click(page, page.evaluate("()=>window.__game.menu.buttons.find(b=>b.id==='start')")); page.wait_for_timeout(300)
        prep3 = page.evaluate("""()=>{const m=window.__game.menu; const g=window.__game; return {go:m._prepGo, sel:m.selectedShip, ship:(m._shipRoster?m._shipRoster():[])[m.selectedShip], entryText:m.entryText||'', guide:m._guideRows||null, footer:m._footerText||''}}""")
        out["run3_entry"] = {"ship": (prep3["ship"] or {}).get("id"), "hasGo": bool(prep3["go"])}
        R.capture(page, SHOTS / "u2_onboard_run3_prep_1280x720.png")
        click(page, prep3["go"]); page.wait_for_function("window.__game.scene === 'game'", timeout=30000)
        ob3 = page.evaluate("()=>{const g=window.__game; return {novice:g.onboarding.novice, firstRun:g.onboarding.firstRun, active:g.onboarding.active, tips:(g.onboarding.tips||[]).length, goal:g.onboarding.goal, relief:+g.onboarding.damageRelief(5).toFixed(2), next:(g._simpleSummary&&window.__game._pending)?null:null}}")
        out["run3_start"] = ob3
        # 长线目标文本（从结算「下局」与图鉴/手记入口提取真实文案）
        out["longline_texts"] = page.evaluate("""async()=>{const g=window.__game; const out={}; try{const r=await import('/js/result.js'); }catch(e){}
          const m=g.menu; out.codexTabs=(m.codexTabs||[]).map(t=>t.name||t.id||t); out.shipyardTabs=(m._yardTabDefs||[]).map(t=>t.name||t.id); out.moreGroups=(m._moreGroups?m._moreGroups():[]).flat().map(r=>r.label||r[1]); return out;}""")
        ctx.close(); b.close()
    # 校验
    r1 = out["run1_realtime"]; tips = out["run1_finish"].get("tips") or r1.get("tips", [])
    ctrl = next((x for x in tips if x["text"].startswith("拖动转向")), None); targ = next((x for x in tips if "前 30 秒" in x["text"] or "撑到 2:50" in x["text"]), None)
    out["checks"] = {
        "firstRun_onboarding_active": bool(r1.get("firstRun") and r1.get("active") and r1.get("novice")),
        "tip_control_at_6s": bool(ctrl and 5.5 <= ctrl["t"] <= 9.5),
        "tip_target_at_18s": bool(targ and 17.5 <= targ["t"] <= 23.0),
        "first_upgrade_le_25s": bool(out["run1_finish"].get("firstLevelAt") is not None and out["run1_finish"]["firstLevelAt"] <= 25),
        "first_run_finished": bool(out["run1_finish"].get("finished") and out["run1_finish"].get("pending")),
        "second_run_firstRun_false": out["run2_realtime"].get("firstRun") is False and out["run2_realtime"].get("active") is False,
        "second_run_no_repeat_tips": len(out["run2_realtime"].get("tips", [])) == 0,
        "second_run_changed_ship": out["prep_run2"].get("ship") not in (None, "sail"),
        "third_run_novice_relief": out["run3_start"].get("novice") is True and out["run3_start"].get("active") is False and out["run3_start"].get("relief", 0) > 0,
    }
    OUT.write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(out["checks"], ensure_ascii=False, indent=1))
    print("run1 t3", out["run1_t3s"], "tips", [(x["t"], x["text"][:18]) for x in tips], "firstLevel", r1.get("firstLevelAt"))
    print("run2", out["prep_run2"], out["run2_realtime"])
    print("run3", out["run3_start"])
    print("errors", errs[:3])

if __name__ == "__main__": main()
