#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P19-01 干净目录验证：解压后的可玩包（file://，离线）→ 主菜单 → 真实点击「起锚出海」→ 打完一局到结算。
不渲染逐帧，只跑真实游戏逻辑，用于快速证明包可离线完整通关。
"""
import argparse, json, pathlib, time
from playwright.sync_api import sync_playwright

CHROME = "/opt/google/chrome/chrome"
JS = r"""
(() => {
  const g = window.__game, p = g.players[0], meta = { events: [] };
  const DT = 1/30;
  function pick(c) {
    const id=c.id||c.kind||'', t=c.title||'';
    if (c.evolve) return 1000;
    if (id==='broadside') return p.weapons.broadside<5 ? 900-p.weapons.broadside*10 : 300;
    if (id==='sail') return p.weapons.broadside>=4 && p.weapons.sail<3 ? 880 : 250;
    if (['mine','ballista','whalesong','depthcharge','whaleoil','trawl','lightning','tentacle','dolphin'].includes(id)) return p.weapons[id]===0 ? 700 : 500;
    if (id==='repair' || /修|补|急救|护|铁|甲/.test(t)) return 650;
    if (['tide','school','keel','net','compass','ram'].includes(id)) return 420;
    return 200;
  }
  let hold = 0, evoSeen = new Set(), bossSeen = null;
  for (let i = 0; i < 9000; i++) {
    if (g.scene === 'result' || g.finished) {
      if (g.scene === 'result') {
        const st = (g.result && g.result.stats) || {};
        return { ok: true, scene: g.scene, result: !!(g.result && g.result.active), win: st.win,
                 time: +(g.director.time).toFixed(1), score: st.score, level: st.level, kills: st.kills,
                 evoNames: st.evoNames || [], contracts: meta.contracts || [], boss: bossSeen,
                 firstUpgrade: meta.firstUpgrade || null, firstEvo: meta.firstEvo || null,
                 resultView: st };
      }
      g.update(DT); continue;
    }
    if (g.levelup && g.levelup.active) {
      if (hold > 0) { hold--; g.update(DT); continue; }
      if (!meta.firstUpgrade) meta.firstUpgrade = +g.director.time.toFixed(1);
      let idx=-1, best=-1;
      for (let j=0;j<g.levelup.choices.length;j++) {
        if (g.levelup.canSelect && !g.levelup.canSelect(j)) continue;
        if (g.levelup.isPicked && g.levelup.isPicked(j)) continue;
        const s = pick(g.levelup.choices[j]); if (s>best) { best=s; idx=j; }
      }
      if (idx<0) idx=0;
      g._pickChoice(idx);
      if (g.levelup && g.levelup.active) hold = 2;
      g.update(DT); continue;
    }
    if (g.contracts && g.contracts.activeOffer) {
      const id = g.contracts.activeOffer.id;
      (meta.contracts ||= []).push({ t: +g.director.time.toFixed(1), id, decision: 'reject' });
      g.contracts.resolve(id, false, 'auto');
    }
    const fishes = (g.fishSchool && g.fishSchool.fishes) || [];
    let ax=0, ay=0, close=0;
    for (const f of fishes) {
      if (!f || f.dead || f.hp<=0) continue;
      const dx=p.ship.x-f.x, dy=p.ship.y-f.y, d=Math.hypot(dx,dy)||1;
      if (d<210) { const w=(210-d)/210; ax+=dx/d*w*3; ay+=dy/d*w*3; if (d<75) close++; }
    }
    if (g.boss && g.boss.state && g.boss.state !== 'idle' && !bossSeen) bossSeen = { t: +(g.director.time).toFixed(1), type: g.boss.type };
    const orbs = g.xpOrbs || []; let bo=null, bd=1e9;
    for (const o of orbs) { const d=(o.x-p.ship.x)**2+(o.y-p.ship.y)**2; if (d<bd) { bd=d; bo=o; } }
    if (bo) { const dx=bo.x-p.ship.x, dy=bo.y-p.ship.y, d=Math.hypot(dx,dy)||1; ax+=dx/d*1.3; ay+=dy/d*1.3; }
    const m = g.mapGen && g.mapGen.map;
    if (m && m.center) { const dx=m.center.x-p.ship.x, dy=m.center.y-p.ship.y, d=Math.hypot(dx,dy)||1; if (d>900) { ax+=dx/d*2; ay+=dy/d*2; } }
    const t=g.director.time; ax+=Math.cos(t*0.31)*0.12; ay+=Math.sin(t*0.31)*0.12;
    const mm=Math.hypot(ax,ay)||1; const ch=g.input.channels[0];
    ch.active=true; ch.dx=ax/mm; ch.dy=ay/mm; ch.mag=0.95;
    if (p.actions && p.actions.dashCd<=0 && (p.ship.hp/p.ship.maxHp<0.55 || close>=2)) g._tryDash(p);
    if (p.skill && p.skill.cd<=0 && (p.ship.hp/p.ship.maxHp<0.7 || close>=3)) g._castSkill(p);
    for (const [inst,name] of [['cannon','连环炮阵'],['lightning','风暴之心'],['lantern','深渊诱灯'],['dolphin','鲸群'],['whirlpool','深渊潮汐'],['charge','破城冲角'],['frost','深渊寒潮'],['tentacle','深渊触须'],['mine','深渊雷区'],['beacon','焚天灯塔'],['ballista','鲸骨巨弩'],['whalesong','深渊鲸歌'],['trawl','深渊拖网'],['depthcharge','连环震爆'],['whaleoil','燃海鲸油']]) {
      if (p[inst] && p[inst].evolved && !evoSeen.has(name)) { evoSeen.add(name); if (!meta.firstEvo) meta.firstEvo={t:+(g.director.time).toFixed(1), name}; }
    }
    g.update(DT);
  }
  return { ok: false, scene: g.scene, t: g.director.time, hp: p && p.ship.hp };
})()
"""

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--html", required=True)
    ap.add_argument("--out-json", required=True)
    args = ap.parse_args()
    html = pathlib.Path(args.html).resolve()
    url = html.as_uri() + "?seed=p19firstrun5&tlm=off"
    out = {"html": str(html), "url": url, "startedAt": time.strftime("%Y-%m-%d %H:%M:%S")}
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=CHROME, headless=True)
        ctx = b.new_context(viewport={"width": 960, "height": 540})
        ctx.set_offline(True)
        page = ctx.new_page(); page.set_default_timeout(180000)
        errs, reqs = [], []
        page.on("pageerror", lambda e: errs.append(str(e)))
        page.on("console", lambda m: errs.append("console:" + m.text) if m.type == "error" else None)
        page.on("request", lambda r: reqs.append(r.url[:100]))
        t0 = time.time()
        page.goto(url, wait_until="load")
        page.wait_for_function("window.__game && window.__game._worldReady", timeout=120000)
        out["worldReadySec"] = round(time.time() - t0, 2)
        page.evaluate("window.__game.running=false")
        out["menu"] = page.evaluate("""() => { const g=window.__game; return {
            scene: g.scene,
            modes: (g.menu.modes||[]).map(m=>m.name),
            ships: (g.menu.ships||[]).map(s=>s.name),
            startBtn: g.menu.buttons.some(b=>b.id==='start'),
            visibleModes: (g.menu._visibleModes? g.menu._visibleModes().map(x=>x.m.name): []),
        }; }""")
        box = page.evaluate("""() => { const g=window.__game; const b=g.menu.buttons.find(x=>x.id==='start');
            return b ? {x:b.x+b.w/2, y:b.y+b.h/2} : null; }""")
        page.mouse.click(box["x"], box["y"])
        page.wait_for_timeout(60)
        out["afterClick"] = page.evaluate("""() => { const g=window.__game; return {scene:g.scene, players:(g.players||[]).length, novice:!!g._noviceArmed}; }""")
        t1 = time.time()
        res = page.evaluate(JS)
        out["runSec"] = round(time.time() - t1, 2)
        out["result"] = res
        out["errs"] = errs
        out["requests"] = reqs
        out["externalRequests"] = [u for u in reqs if not (u.startswith("file://") or u.startswith("data:"))]
        out["ok"] = bool(res.get("ok") and not errs and not out["externalRequests"] and out["afterClick"]["scene"] == "game")
        out["finishedAt"] = time.strftime("%Y-%m-%d %H:%M:%S")
        b.close()
    pathlib.Path(args.out_json).write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(out, ensure_ascii=False, indent=2))

if __name__ == "__main__":
    main()
