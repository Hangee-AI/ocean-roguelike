#!/usr/bin/env python3
"""P25 渊眼 Boss 实测：归墟入场、初见卡、三招+坍缩、二阶段、斩杀与通关成就。"""
import asyncio, json, sys
from pathlib import Path
from playwright.async_api import async_playwright
ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'docs/P25/evidence/boss_guixu.json'
SHOT = ROOT / 'docs/P25/shots'; SHOT.mkdir(parents=True, exist_ok=True)

async def main():
    res = {'ok': False, 'errors': []}
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/local/bin/chromium', args=['--no-sandbox','--disable-gpu','--autoplay-policy=no-user-gesture-required'])
        pg = await b.new_page(viewport={'width':1280,'height':720})
        pg.on('pageerror', lambda e: res['errors'].append(str(e)))
        pg.on('console', lambda m: res['errors'].append(m.text) if m.type == 'error' else None)
        await pg.goto('http://127.0.0.1:8125/preview.html', wait_until='load', timeout=60000)
        await pg.wait_for_function('() => window.__game && window.__P25 && window.__P25.ready', timeout=60000)
        await pg.wait_for_timeout(700)
        await pg.evaluate("""() => { const g = window.__game; window.__P25.resetSeen(); localStorage.removeItem('p25_seen_v1');
          const ws = g.worldSave; if (ws && ws.data && ws.data.regions) { ws.data.regions.lagoon = ws.data.regions.lagoon || {}; ws.data.regions.lagoon.cleared = true; ws.save(); ws.reload(); }
          g._p25ModeOverride = null; g._p25Exp = null; g._doLaunchRegion('guixu', false); }""")
        await pg.wait_for_function("() => { const g = window.__game; return g.scene==='game' && g.players && g.players.length>0 && g.mapGen && g.mapGen.map && g.mapGen.map.styleId==='guixu' && g.running && g._worldReady; }", timeout=25000)
        await pg.wait_for_timeout(600)
        # 初见海图卡（阻塞）
        first = await pg.evaluate("""() => { const g = window.__game; const d = g._p25s && g._p25s.discActive; return { key: d && d.key, kind: d && d.kind, title: d && d.title, blocking: !!(d && d.blocking) }; }""")
        res['discovery_first'] = first
        await pg.screenshot(path=str(SHOT / 'p25_guixu_intro_card.png'))
        # 关闭初见卡，冻结 RAF，改用确定性步进驱动真实 update
        setup = await pg.evaluate("""() => { const g = window.__game; let n=0; while (g._p25s && g._p25s.discActive && n++<4) window.__P25.ui.dismissDiscover(g);
          g.running = false; const p = g.players[0]; p.ship.maxHp = 9999; p.ship.hp = 9999; p.ship.invincible = 9999;
          const b = g.boss; const px = p.ship.x, py = p.ship.y; b.spawn({ x: px, y: py - 150 }); b.active = true;
          p.ship.x = b.x + 360; p.ship.y = b.y + 10;
          g._bossWarned = true; if (g.hud && g.hud.boss) g.hud.boss.visible = true;
          g._p25s.discQueue = []; return { bossType: b.type, bossHp: b.hp, bossMax: b.maxHp, name: b.def.name, moves: Object.keys(b.def.moves), pattern: b.def.patternSeq.slice(), tideMove: b.def.tideMove, p2thr: b.def.enrageAt }; }""")
        res['boss_setup'] = setup
        # 步进一阶段：覆盖凝视/十字潮/扇击三招，冻结升级弹窗但保留真实战斗更新
        step1 = await pg.evaluate("""() => { const g = window.__game, b = g.boss, p = g.players[0]; const seen = []; let last = '', steps = 0;
          for (; steps < 12000; steps++) {
            if (g.levelup && g.levelup.active) g.levelup.active = false;
            g.update(1/60);
            if (b.state === 'telegraph' && b.attack !== last) { last = b.attack; seen.push(last); }
            if (b.state === 'telegraph' && b.attack === 'gaze' && !window.__gazeShot) { window.__gazeShot = 1; break; }
          }
          g.render(); return { steps, state: b.state, attack: b.attack, movesSeen: seen, bossHp: Math.round(b.hp), gotGaze: seen.includes('gaze') }; }""")
        res['phase1_gaze'] = step1
        await pg.wait_for_timeout(120)
        await pg.screenshot(path=str(SHOT / 'p25_boss_abysseye_p1.png'))
        step2 = await pg.evaluate("""() => { const g = window.__game, b = g.boss, p = g.players[0]; const seen = []; let last = '', steps = 0;
          for (; steps < 12000; steps++) {
            if (g.levelup && g.levelup.active) g.levelup.active = false;
            g.update(1/60);
            if (b.state === 'telegraph' && b.attack !== last) { last = b.attack; seen.push(last); }
            if (seen.includes('gaze') && seen.includes('cross') && seen.includes('sector')) break;
          }
          return { steps, state: b.state, attack: b.attack, movesSeen: seen, tide: !!b.tide, hp: Math.round(b.hp), max: b.maxHp }; }""")
        res['phase1_moves'] = step2
        # 贴近到力竭圈内（150），压到二阶段血量，等待坍缩 strike
        step3 = await pg.evaluate("""() => { const g = window.__game, b = g.boss, p = g.players[0]; let steps=0, sawRage=false, gotCollapse=false, gotTelegraph=false;
          p.ship.x = b.x + 150; p.ship.y = b.y + 10;
          b.hp = Math.min(b.hp, Math.round(b.maxHp * 0.56));
          for (; steps < 12000; steps++) {
            if (g.levelup && g.levelup.active) g.levelup.active = false;
            p.ship.x = b.x + 150; p.ship.y = b.y + 10;
            g.update(1/60);
            if (b.tide || b.enraged) sawRage = true;
            if (b.state === 'telegraph' && b.attack === 'abyssCollapse') gotTelegraph = true;
            if (b.state === 'strike' && b.attack === 'abyssCollapse') { gotCollapse = true; break; }
          }
          g.render(); return { steps, sawRage, gotTelegraph, gotCollapse, tide: !!b.tide, enraged: !!b.enraged, state: b.state, attack: b.attack, hp: Math.round(b.hp), p2: b.enraged || b.tide }; }""")
        res['phase2_collapse'] = step3
        await pg.wait_for_timeout(120)
        await pg.screenshot(path=str(SHOT / 'p25_boss_abysseye_p2.png'))
        # 斩杀：贴近核心，血量压到 1，让真实力竭/伤害扣血走死亡结算
        step4 = await pg.evaluate("""() => { const g = window.__game, b = g.boss, p = g.players[0]; b.hp = 1;
          let steps=0, killed=false; for (; steps < 6000; steps++) { if (g.levelup && g.levelup.active) g.levelup.active = false; p.ship.x = b.x + 40; p.ship.y = b.y; g.update(1/60); if (b.killed || b.state === 'dead') { killed=true; break; } }
          g.render(); return { steps, killed, state: b.state, bossKilled: !!g.bossKilled, hp: b.hp, active: !!b.active }; }""")
        res['kill'] = step4
        await pg.wait_for_timeout(120)
        await pg.screenshot(path=str(SHOT / 'p25_boss_kill.png'))
        # 撤离通关，核验两个成就
        fin = await pg.evaluate("""() => { const g = window.__game; g.running = true; g._finishRun(true); const arc = g.menu && g.menu.archive && g.menu.archive.data; const ach = (arc && arc.ach) || {}; return { scene: g.scene, result: !!(g.result && g.result.active), p25_abysseye_slay: !!ach.p25_abysseye_slay, p25_guixu_clear: !!ach.p25_guixu_clear, bossMoves: Object.keys((g.boss && g.boss.def && g.boss.def.moves) || {}) }; }""")
        res['finish'] = fin
        res['ok'] = bool(first.get('key') == 'map_guixu' and first.get('blocking') and step1.get('gotGaze') and set(step2.get('movesSeen',[])) >= {'gaze','cross','sector'} and step3.get('sawRage') and step3.get('gotCollapse') and step4.get('killed') and fin.get('result') and fin.get('p25_abysseye_slay') and fin.get('p25_guixu_clear'))
        await b.close()
    OUT.write_text(json.dumps(res, ensure_ascii=False, indent=2))
    print(json.dumps(res, ensure_ascii=False, indent=2))
    sys.exit(0 if res['ok'] else 1)
if __name__ == '__main__':
    asyncio.run(main())
