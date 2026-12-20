#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P22-Q 单包离线验收：file:// 离线启动、内容/模式/船型可进、完整跑一局、旧档可读。"""
from __future__ import annotations

import argparse
import json
import pathlib
import time
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[5]
CHROME = "/opt/google/chrome/chrome"

BOT_JS = r"""
() => {
  const g = window.__game, p = g.players[0];
  const meta = { events: [], contracts: [], firstUpgrade: null, firstEvo: null, firstHull: null, firstEncounter: null, boss: null };
  const DT = 1/30;
  const PASSIVES = new Set(['sail','compass','ram','net','school','tide','keel','loader','ember','undertow','barnacle']);
  function score(c) {
    if (!c) return -1e9;
    if (c.evolve) return 1000;
    if (c.hullmod) return 950;
    if (c.encounter) return 900;
    const id = c.kind || c.id || '', t = c.title || '';
    if (id === 'broadside') return p.weapons.broadside < 5 ? 880 - p.weapons.broadside * 10 : 300;
    if (/修|补|急救|护|铁|甲/.test(t) || id === 'repair') return 700;
    if (id === 'sail') return p.weapons.broadside >= 3 && p.weapons.sail < 3 ? 860 : 250;
    if (['tide','school','keel','compass','ram','loader'].includes(id)) return 420;
    return 200;
  }
  function step() {
    if (g.levelup && g.levelup.active) {
      let idx = -1, best = -1;
      for (let j = 0; j < g.levelup.choices.length; j++) {
        if (g.levelup.canSelect && !g.levelup.canSelect(j)) continue;
        if (g.levelup.isPicked && g.levelup.isPicked(j)) continue;
        const s = score(g.levelup.choices[j]);
        if (s > best) { best = s; idx = j; }
      }
      if (idx < 0) idx = 0;
      if (!meta.firstUpgrade) meta.firstUpgrade = +(g.director ? g.director.time : 0).toFixed(1);
      const c = g.levelup.choices[idx] || {};
      const kind = g.levelup.kind || '';
      if (c.evolve && !meta.firstEvo) meta.firstEvo = { t: +(g.director.time).toFixed(1), title: c.title || c.evoName || '' };
      if (c.hullmod && !meta.firstHull) meta.firstHull = { t: +(g.director.time).toFixed(1), title: c.title || '' };
      if (c.encounter && !meta.firstEncounter) meta.firstEncounter = { t: +(g.director.time).toFixed(1), title: c.title || '' };
      if (kind === 'encounter') meta.events.push({ t: +(g.director.time).toFixed(1), kind });
      g._pickChoice(idx);
      return true;
    }
    if (g.contracts && g.contracts.activeOffer) {
      const id = g.contracts.activeOffer.id;
      meta.contracts.push({ t: +(g.director.time).toFixed(1), id, decision: 'reject' });
      g.contracts.resolve(id, false, 'auto');
      return true;
    }
    if (!p || p.wreck || !p.ship || p.ship.hp <= 0) return false;
    const fishes = (g.fishSchool && g.fishSchool.fishes) || [];
    let ax = 0, ay = 0, close = 0;
    for (const f of fishes) {
      if (!f || f.dead || f.hp <= 0) continue;
      const dx = p.ship.x - f.x, dy = p.ship.y - f.y, d = Math.hypot(dx, dy) || 1;
      if (d < 210) { const w = (210 - d) / 210; ax += dx / d * w * 3; ay += dy / d * w * 3; if (d < 75) close++; }
    }
    if (g.boss && g.boss.state && g.boss.state !== 'idle' && !meta.boss) {
      meta.boss = { t: +(g.director.time).toFixed(1), type: g.boss.type, name: g.boss.name };
    }
    const orbs = g.xpOrbs || [];
    let bo = null, bd = 1e9;
    for (const o of orbs) { const d = (o.x - p.ship.x) ** 2 + (o.y - p.ship.y) ** 2; if (d < bd) { bd = d; bo = o; } }
    if (bo) { const dx = bo.x - p.ship.x, dy = bo.y - p.ship.y, d = Math.hypot(dx, dy) || 1; ax += dx / d * 1.3; ay += dy / d * 1.3; }
    const m = g.mapGen && g.mapGen.map;
    if (m && m.center) {
      const dx = m.center.x - p.ship.x, dy = m.center.y - p.ship.y, d = Math.hypot(dx, dy) || 1;
      if (d > 900) { ax += dx / d * 2; ay += dy / d * 2; }
    }
    const t = g.director ? g.director.time : 0;
    ax += Math.cos(t * 0.31) * 0.12; ay += Math.sin(t * 0.31) * 0.12;
    const mm = Math.hypot(ax, ay) || 1;
    const ch = g.input.channels[0];
    ch.active = true; ch.dx = ax / mm; ch.dy = ay / mm; ch.mag = 0.95;
    if (p.actions && p.actions.dashCd <= 0 && (p.ship.hp / p.ship.maxHp < 0.55 || close >= 2)) g._tryDash(p);
    if (p.skill && p.skill.cd <= 0 && (p.ship.hp / p.ship.maxHp < 0.7 || close >= 3)) g._castSkill(p);
    return false;
  }
  for (let i = 0; i < 16000; i++) {
    if (g.scene === 'result' || g.finished) break;
    const acted = step();
    if (!acted) g.update(DT);
  }
  const finished = g.scene === 'result' || g.finished;
  const st = (g.result && g.result.stats) || {};
  return {
    ok: finished,
    scene: g.scene,
    time: +(g.director ? g.director.time : 0).toFixed(1),
    win: !!st.win,
    score: st.score || 0,
    kills: st.kills || 0,
    level: st.level || 0,
    evoNames: st.evoNames || [],
    mapStyle: (g.mapGen && g.mapGen.map && g.mapGen.map.styleId) || '',
    meta,
    resultActive: !!(g.result && g.result.active),
    nextStep: (g.result && g.result.nextStep) || null,
  };
}
"""

MODES_JS = r"""
() => {
  const g = window.__game; g.running = false;
  const out = { modes: [], results: {} };
  const start = (mode, ship = 'sail') => {
    if (g.scene === 'result' && g._pending) { try { g._settleRun(); } catch (e) {} }
    if (g.scene !== 'menu') g._toMenu();
    g.menu.showCodex = false;
    const mi = (g.menu.modes || []).findIndex((m) => m.id === mode);
    g.menu.selectedMode = mi >= 0 ? mi : 0;
    const si = (g.menu.ships || []).findIndex((s) => s.id === ship);
    g.menu.selectedShip = si >= 0 ? si : 0;
    g.startRun();
    if (g._pendingStart) {
      for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50);
      g._pendingStart = false;
      g._startRunNow();
    }
    if (g.levelup && g.levelup.active) g.levelup.close();
    return {
      id: (g.menu.modes[g.menu.selectedMode] || {}).id,
      scene: g.scene, players: (g.players || []).length,
      mapStyle: (g.mapGen && g.mapGen.map && g.mapGen.map.styleId) || '',
      shipId: (g.players && g.players[0] && g.players[0].ship && g.players[0].ship.shipId) || '',
      rule: (g.players && g.players[0] && g.players[0].ship && g.players[0].ship.shipRule) || '',
      modeId: g.mode && g.mode.id || '',
      err: (document.getElementById('__err') || {}).textContent || '',
    };
  };
  out.modes = (g.menu.modes || []).map((m) => ({ id: m.id, name: m.name }));
  for (const m of out.modes) {
    try {
      out.results[m.id] = start(m.id);
      if (g.scene !== 'menu') g._toMenu();
    } catch (e) { out.results[m.id] = { error: String(e) }; }
  }
  return out;
}
"""

CONTENT_JS = r"""
() => {
  const g = window.__game;
  const prog = g.menu._codexProgress ? g.menu._codexProgress() : {};
  const out = {
    ships: (g.menu.ships || []).map((s) => s.id),
    shipFeatures: (g.menu.ships || []).map((s) => ({ id: s.id, feature: s.feature || '' })),
    modes: (g.menu.modes || []).map((m) => ({ id: m.id, name: m.name })),
    codexGroups: Object.fromEntries(Object.entries(prog).map(([k, v]) => [k, v.total])),
    codexTotal: prog.total || null,
    contractOrder: (g.menu.contracts && g.menu.contracts.summary && (() => { try { return g.menu.contracts.summary(); } catch (e) { return null; } })()) || null,
  };
  try {
    out.activeContractIds = Object.keys((g.menu.contracts && g.menu.contracts.plans) || []).length ? 3 : null;
  } catch (e) {}
  return out;
}
"""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--html', required=True)
    ap.add_argument('--out', required=True)
    ap.add_argument('--save-samples', default=str(ROOT / 'tools/regress/save_samples'))
    args = ap.parse_args()
    html = pathlib.Path(args.html).resolve()
    url = html.as_uri() + '?seed=sim1&tlm=off'
    out = {'html': str(html), 'url': url, 'startedAt': time.strftime('%Y-%m-%d %H:%M:%S'), 'ok': False}
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=CHROME, headless=True,
                               args=['--no-sandbox', '--disable-dev-shm-usage', '--enable-unsafe-swiftshader'])
        ctx = b.new_context(viewport={'width': 1280, 'height': 720})
        ctx.set_offline(True)
        page = ctx.new_page()
        page.set_default_timeout(180000)
        errs, reqs = [], []
        page.on('pageerror', lambda e: errs.append(str(e)))
        page.on('console', lambda m: errs.append('console:' + m.text) if m.type == 'error' else None)
        page.on('request', lambda r: reqs.append(r.url[:160]))
        t0 = time.time()
        page.goto(url, wait_until='load')
        page.wait_for_function('window.__game && window.__game._worldReady', timeout=120000)
        out['worldReadySec'] = round(time.time() - t0, 2)
        page.evaluate('window.__game.running=false')
        out['content'] = page.evaluate(CONTENT_JS)
        out['menu'] = page.evaluate("""() => { const g=window.__game; return {
          scene: g.scene,
          modes: (g.menu.modes||[]).map(m=>m.name),
          ships: (g.menu.ships||[]).map(s=>s.name),
          startBtn: g.menu.buttons.some(b=>b.id==='start'),
          guideText: g.menu.modal && g.menu.modal.title || '',
        }; }""")
        box = page.evaluate("""() => { const g=window.__game; const b=g.menu.buttons.find(x=>x.id==='start');
          return b ? {x:b.x+b.w/2, y:b.y+b.h/2} : null; }""")
        page.mouse.click(box['x'], box['y'])
        page.wait_for_timeout(120)
        out['afterStartClick'] = page.evaluate("""() => { const g=window.__game; return {
          scene: g.scene, players: (g.players||[]).length, showPrep: !!g.menu.showPrep,
          mapStyle: (g.mapGen && g.mapGen.map && g.mapGen.map.styleId) || '' }; }""")
        prep = page.evaluate("""() => { const g=window.__game; const b=g.menu._prepGo; return b ? {x:b.x+b.w/2, y:b.y+b.h/2} : null; }""")
        if prep:
            page.mouse.click(prep['x'], prep['y'])
            page.wait_for_timeout(160)
        out['afterPrepGo'] = page.evaluate("""() => { const g=window.__game; return {
          scene: g.scene, players: (g.players||[]).length, showPrep: !!g.menu.showPrep,
          mapStyle: (g.mapGen && g.mapGen.map && g.mapGen.map.styleId) || '' }; }""")
        page.evaluate("""() => { const g=window.__game; if (g.menu && g.menu.showPrep) {
          try { g.menu._prepTap(g.menu._prepGo.x + 10, g.menu._prepGo.y + 10, 0); } catch (e) {}
        } }""")
        page.wait_for_timeout(120)
        out['afterPrepTap'] = page.evaluate("""() => { const g=window.__game; return {
          scene: g.scene, players: (g.players||[]).length, showPrep: !!g.menu.showPrep }; }""")
        t1 = time.time()
        out['fullRun'] = page.evaluate(BOT_JS)
        out['runSec'] = round(time.time() - t1, 2)
        # 返回主菜单，逐模式进入/退出
        try:
            page.evaluate("() => { const g=window.__game; if (g.scene==='result') { try { g._settleRun(); } catch(e){} } g._toMenu(); }")
        except Exception:
            pass
        out['modes'] = page.evaluate(MODES_JS)
        # 5 张海图：按种子验证可生成对应 styleId
        out['maps'] = page.evaluate("""() => {
          const g = window.__game; g.running = false; const res = {};
          const seeds = { isles: 'sim1', lagoon: 'sim2', abyss: 'sim3', vortex: 'sim6', strait: 'sim16' };
          for (const [want, seed] of Object.entries(seeds)) {
            try {
              if (g.scene !== 'menu') g._toMenu();
              g.menu.selectedMode = (g.menu.modes || []).findIndex((m) => m.id === 'solo');
              g.seed = seed;
              if (g.restart) g.restart();
              g.startRun();
              if (g._pendingStart) { for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50); g._pendingStart = false; g._startRunNow(); }
              if (g.levelup && g.levelup.active) g.levelup.close();
              res[want] = { seed, got: (g.mapGen && g.mapGen.map && g.mapGen.map.styleId) || '', ok: ((g.mapGen && g.mapGen.map && g.mapGen.map.styleId) || '') === want };
              if (g.scene !== 'menu') g._toMenu();
            } catch (e) { res[want] = { seed, error: String(e) }; }
          }
          return res;
        }""")
        out['errs'] = errs
        out['requests'] = reqs
        out['externalRequests'] = [u for u in reqs if not (u.startswith('file://') or u.startswith('data:') or u.startswith('blob:'))]
        ctx.close()

        # 5 船 × 3 阶：注入世界档解锁两艘蓝图船，逐船开局并验证 1/2/3 阶
        ctx = b.new_context(viewport={'width': 1280, 'height': 720})
        ctx.set_offline(True)
        page = ctx.new_page()
        page.set_default_timeout(120000)
        errs3 = []
        page.on('pageerror', lambda e: errs3.append(str(e)))
        ws = {'v': 2, 'blueprints': ['weapon_reefspike', 'ship_icebreaker', 'relic_sewnsail', 'ship_fisher', 'weapon_trenchanchor']}
        page.add_init_script("(() => { try { localStorage.setItem('nuchaogufan_world_v1', " + json.dumps(json.dumps(ws, ensure_ascii=False)) + "); } catch (e) {} })();")
        page.goto(url, wait_until='load')
        page.wait_for_function('window.__game && window.__game._worldReady', timeout=120000)
        out['ships'] = page.evaluate("""() => {
          const g = window.__game; g.running = false; const out = {};
          for (const s of (g.menu.ships || [])) {
            try {
              if (g.scene !== 'menu') g._toMenu();
              const si = g.menu.ships.findIndex((x) => x.id === s.id);
              g.menu.selectedShip = si;
              g.menu._normalizeShip();
              g.menu.selectedMode = (g.menu.modes || []).findIndex((m) => m.id === 'solo');
              g.startRun();
              if (g._pendingStart) { for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50); g._pendingStart = false; g._startRunNow(); }
              if (g.levelup && g.levelup.active) g.levelup.close();
              const p = g.players && g.players[0];
              const rec = { selected: s.id, got: p && p.ship && p.ship.shipId, rule: p && p.ship && p.ship.shipRule,
                stage1: p && p.ship && p.ship.stage, scale1: p && p.ship && p.ship.stageScale };
              if (p) {
                p.level = 4; g._updateShipStage(p);
                rec.stage2 = p.ship.stage; rec.scale2 = p.ship.stageScale;
                p.level = 9; g._updateShipStage(p);
                rec.stage3 = p.ship.stage; rec.scale3 = p.ship.stageScale;
              }
              out[s.id] = rec;
              if (g.scene !== 'menu') g._toMenu();
            } catch (e) { out[s.id] = { error: String(e) }; }
          }
          return out;
        }""")
        out['shipsErrs'] = errs3
        ctx.close()
        entered = out.get('afterPrepTap', {}).get('scene') == 'game' or out.get('afterPrepGo', {}).get('scene') == 'game' or out['afterStartClick']['scene'] == 'game'
        shipsOk = len(out.get('ships', {})) == 5 and all(
            (v.get('got') == k and v.get('stage1') == 1 and v.get('stage2') == 2 and v.get('stage3') == 3 and not v.get('error'))
            for k, v in out.get('ships', {}).items())
        out['ok'] = bool(out['fullRun'].get('ok') and not errs and not out['externalRequests'] and entered and shipsOk and not errs3)

        # 旧档样本可读
        saves = {}
        for p in sorted(pathlib.Path(args.save_samples).glob('*.json')):
            data = json.loads(p.read_text(encoding='utf-8'))
            ctx = b.new_context(viewport={'width': 960, 'height': 540})
            ctx.set_offline(True)
            page = ctx.new_page()
            page.set_default_timeout(120000)
            errs2 = []
            page.on('pageerror', lambda e: errs2.append(str(e)))
            page.on('console', lambda m: errs2.append('console:' + m.text) if m.type == 'error' else None)
            init = {k: json.dumps(v, ensure_ascii=False) for k, v in data.get('storage', {}).items()}
            page.add_init_script("(() => { const kv = " + json.dumps(init, ensure_ascii=False) + "; try { for (const [k,v] of Object.entries(kv)) localStorage.setItem(k, v); } catch (e) {} })();")
            page.goto(url, wait_until='load')
            page.wait_for_function('window.__game && window.__game._worldReady', timeout=120000)
            st = page.evaluate("""() => {
              const g = window.__game;
              return {
                scene: g.scene,
                metaRelics: g.meta ? g.meta.relics : null,
                careerRuns: g.menu && g.menu.career ? g.menu.career.runs : null,
                archiveRuns: g.menu && g.menu.archive ? g.menu.archive.runs : null,
                archiveRaw: (() => { try { return JSON.parse(localStorage.getItem('nuchaogufan_archive_v1') || 'null'); } catch (e) { return null; } })(),
                careerRaw: (() => { try { return JSON.parse(localStorage.getItem('nuchaogufan_career_v1') || 'null'); } catch (e) { return null; } })(),
                saveNotice: g.saveNoticeText || '',
                worldReady: !!g._worldReady,
              };
            }""")
            saves[p.name] = {'label': data.get('label', ''), 'state': st, 'errs': errs2}
            ctx.close()
        out['oldSaves'] = saves
        b.close()
    out['finishedAt'] = time.strftime('%Y-%m-%d %H:%M:%S')
    out['ok'] = bool(out['ok'] and all(v['state']['scene'] == 'menu' and not v['errs'] for v in out['oldSaves'].values()))
    pathlib.Path(args.out).write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding='utf-8')
    print(json.dumps({k: out[k] for k in ('ok', 'worldReadySec', 'fullRun', 'modes', 'maps', 'externalRequests', 'oldSaves', 'errs') if k in out}, ensure_ascii=False, indent=2)[:4000])


if __name__ == '__main__':
    main()
