#!/usr/bin/env python3
"""P25 双人海王试炼（coop_kraken）：双人、六王顺序、救援读条、六王通关与成就。"""
import asyncio, json, sys
from pathlib import Path
from playwright.async_api import async_playwright
ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'docs/P25/evidence/coop_kraken.json'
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
        await pg.evaluate("""() => { const g = window.__game; window.__P25.resetSeen(); localStorage.removeItem('p25_seen_v1'); window.__P25.ui._startMode(g, 'coop_kraken', true); }""")
        await pg.wait_for_function("() => { const g = window.__game; return g.scene==='game' && g.players && g.players.length===2 && g.mapGen && g.mapGen.map && g.mapGen.map.styleId==='guixu' && g.running && g._b1; }", timeout=30000)
        await pg.wait_for_timeout(500)
        init = await pg.evaluate("""() => { const g = window.__game, b = g._b1; g.running = false; const p1 = g.players[0], p2 = g.players[1];
          return { players: g.players.length, playerIds: g.players.map(p=>p.id), order: b.order.slice(), orderNames: b.names.slice(), mode: g.mode && g.mode.id, style: g.mapGen.map.styleId, phase: b.phase, p1: p1 && p1.ship && { hp: p1.ship.hp, x: Math.round(p1.ship.x), y: Math.round(p1.ship.y) }, p2: p2 && p2.ship && { hp: p2.ship.hp, x: Math.round(p2.ship.x), y: Math.round(p2.ship.y) } }; }""")
        res['init'] = init
        # 双人救援救援：让 2P 沉船，1P 靠近长按互动键，真实步进读条至复活
        rescue = await pg.evaluate("""() => { const g = window.__game, p1 = g.players[0], p2 = g.players[1];
          const auto = () => { let n = 0; const lv = g.levelup; while (lv && lv.active && n++ < 8) { const idx = (lv.choices || []).findIndex((c, i) => c && !lv.pickedSet.has(i)); if (idx < 0) break; g._pickChoice(idx); } if (g._p25s && g._p25s.discActive) window.__P25.ui.dismissDiscover(g); };
          p2.ship.hp = 0; p1.ship.x = p2.ship.x + 20; p1.ship.y = p2.ship.y + 10;
          let steps = 0, wrecked = false, rescued = false;
          for (; steps < 900; steps++) {
            auto(); p1.ship.x = p2.ship.x + 20; p1.ship.y = p2.ship.y + 10; g.update(1/60);
            if (p2.wreck) { wrecked = true; g.input.actionHeld[p1.id] = true; } else if (wrecked) { rescued = !p2.wreck && p2.ship.hp > 0; break; }
          }
          g.input.actionHeld[p1.id] = false;
          return { wrecked, rescued, steps, p2Hp: Math.round(p2.ship.hp), p2MaxHp: Math.round(p2.ship.maxHp), p2Wreck: !!p2.wreck }; }""")
        res['rescue'] = rescue
        # 六王连战：真实状态机 + 真实选牌 + bossKill 事件逐王推进
        kings = await pg.evaluate("""() => { const g = window.__game, b = g._b1; const killed = []; let steps = 0, guard = 0;
          if (!g._p25Banners) { g._p25Banners = []; const ob = g._banner; g._banner = function(t) { g._p25Banners.push(String(t)); return ob.apply(this, arguments); }; }
          const auto = () => { let n = 0; const lv = g.levelup; while (lv && lv.active && n++ < 8) { const idx = (lv.choices || []).findIndex((c, i) => c && !lv.pickedSet.has(i)); if (idx < 0) break; g._pickChoice(idx); } if (g._p25s && g._p25s.discActive) window.__P25.ui.dismissDiscover(g); };
          for (; guard < 120000; guard++) {
            auto(); g.update(1/60); steps++;
            if (b.phase === 'fight' && g.boss && g.boss.active && !g.boss.killed && g.boss.state !== 'dead') {
              const t = b.order[b.round]; killed.push({ round: b.round, type: t, name: g.boss.bossName });
              g.boss.hp = 0; g.boss._die(g.events || (g.events = []));
            }
            if (b.phase === 'win') break;
          }
          g.render(); return { steps, phase: b.phase, win: !!b.win, cleared: b.cleared, total: b.order.length, killed, banners: (g._p25Banners || []).slice(-4), round: b.round }; }""")
        res['kraken_kills'] = kings
        await pg.wait_for_timeout(150)
        await pg.screenshot(path=str(SHOT / 'p25_kraken_win.png'))
        end = await pg.evaluate("""() => { const g = window.__game, b = g._b1; let steps = 0;
          const auto = () => { let n = 0; const lv = g.levelup; while (lv && lv.active && n++ < 8) { const idx = (lv.choices || []).findIndex((c, i) => c && !lv.pickedSet.has(i)); if (idx < 0) break; g._pickChoice(idx); } };
          for (; steps < 900; steps++) { auto(); g.update(1/60); if (g.scene === 'result' || (g.result && g.result.active)) break; }
          const arc = g.menu && g.menu.archive && g.menu.archive.data; const ach = (arc && arc.ach) || {};
          return { steps, phase: b.phase, scene: g.scene, resultActive: !!(g.result && g.result.active), p25_kraken_clear: !!ach.p25_kraken_clear, p25_abysseye_slay: !!ach.p25_abysseye_slay, players: g.players.length }; }""")
        res['final'] = end
        res['ok'] = bool(init.get('players') == 2 and init.get('order') == ['reef','ice','village','graveyard','trench','abysseye'] and rescue.get('wrecked') and rescue.get('rescued') and kings.get('phase') == 'win' and kings.get('cleared') == 6 and len(kings.get('killed', [])) == 6 and kings['killed'][-1]['type'] == 'abysseye' and any('六王已斩' in x for x in kings.get('banners', [])) and end.get('resultActive') and end.get('p25_kraken_clear'))
        await b.close()
    OUT.write_text(json.dumps(res, ensure_ascii=False, indent=2))
    print(json.dumps(res, ensure_ascii=False, indent=2))
    sys.exit(0 if res['ok'] else 1)
if __name__ == '__main__':
    asyncio.run(main())
