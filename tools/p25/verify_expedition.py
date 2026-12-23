#!/usr/bin/env python3
"""P25 远征流程真实验证：三图连航·营地三选一·构筑继承·保存退出·继续远征·最终结算。"""
import asyncio, json, sys
from pathlib import Path
from playwright.async_api import async_playwright
ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'docs/P25/evidence/expedition_flow.json'
SHOT = ROOT / 'docs/P25/shots'
SHOT.mkdir(parents=True, exist_ok=True)

async def main():
    res = {'ok': False, 'steps': {}, 'errors': []}
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/local/bin/chromium', args=['--no-sandbox','--disable-gpu','--autoplay-policy=no-user-gesture-required'])
        pg = await b.new_page(viewport={'width':960,'height':540})
        pg.on('pageerror', lambda e: res['errors'].append(str(e)))
        pg.on('console', lambda m: res['errors'].append(m.text) if m.type == 'error' else None)
        await pg.goto('http://127.0.0.1:8125/preview.html', wait_until='load', timeout=60000)
        await pg.wait_for_function('() => window.__game && window.__P25 && window.__P25.ready', timeout=60000)
        await pg.wait_for_timeout(800)
        # 准备一份旧档并从菜单进入远征
        await pg.evaluate("""() => { const P = window.__P25; P.resetSeen(); const g = window.__game; P.ui._startMode(g, 'expedition', true); }""")
        await pg.wait_for_function("() => { const g = window.__game; return g.scene==='game' && g.players && g.players.length>0 && g.mapGen && g.mapGen.map && g.running; }", timeout=25000)
        await pg.wait_for_timeout(1800)
        s0 = await pg.evaluate("""() => { const g = window.__game; let n=0; while (g._p25s && g._p25s.discActive && n++<6) window.__P25.ui.dismissDiscover(g);
          for (let i=0;i<90;i++) { try { g.update(1/60); } catch(e) {} }
          const p = g.players[0]; p.items = ['grapple']; p.weapons.tidehook = 2; p.weapons.tidebrand = 2;
          p.p25Refits = ['trailLantern','tideCompass','whaleboneSpine']; p.ship.p25Refits = p.p25Refits.slice();
          return { scene: g.scene, style: g.mapGen.map.styleId, stage: g._p25Exp.stage, items: p.items.slice(), maxHp: p.ship.maxHp, refits: p.p25Refits.slice() }; }""")
        res['steps']['stage0'] = s0
        # 第一段胜利 -> 营地
        w0 = await pg.evaluate("""() => { const g = window.__game; g._finishRun(true); const st = g._p25s, c = st.camp; return { camp: !!c, stage: c && c.stage, carryItems: c && c.carry.items, carryWeapons: c && c.carry.weapons, saved: !!window.__P25.readCamp() }; }""")
        await pg.wait_for_timeout(350)
        await pg.screenshot(path=str(SHOT / 'p25_exp_camp.png'))
        pick = await pg.evaluate("""() => { const g = window.__game; const ok = window.__P25.campPick(g, 'relic'); const c = window.__P25.readCamp(); return { ok, chosen: c && c.chosen, text: c && c.chosenText, stage: c && c.stage }; }""")
        res['steps']['win0_camp'] = w0; res['steps']['campPick'] = pick
        cont = await pg.evaluate("""() => { const g = window.__game; window.__P25.campContinue(g); return { stage: g._p25Exp && g._p25Exp.stage, style: g._worldStyle, running: g.running }; }""")
        res['steps']['continue1'] = cont
        await pg.wait_for_function("() => { const g = window.__game; return g.scene==='game' && g.players && g.players.length>0 && g.mapGen && g.mapGen.map && g.mapGen.map.styleId==='vortex' && g.running; }", timeout=25000)
        await pg.wait_for_timeout(2200)
        s1 = await pg.evaluate("""() => { const g = window.__game, p = g.players[0]; const a = g._p25s && g._p25s.discActive; if (a && a.blocking) window.__P25.ui.dismissDiscover(g);
          return { style: g.mapGen.map.styleId, stage: g._p25Exp.stage, items: p.items.slice(), weapons: Object.keys(p.weapons).filter((k) => p.weapons[k] > 0), refits: p.p25Refits, maxHp: p.ship.maxHp }; }""")
        res['steps']['stage1_inherit'] = s1
        # 第二段胜利 -> 营地 -> 保存退出
        await pg.evaluate("""() => { const g = window.__game; g._finishRun(true); }""")
        await pg.wait_for_timeout(200)
        exit1 = await pg.evaluate("""() => { const g = window.__game; const saved = window.__P25.readCamp(); window.__P25.campExit(g); return { savedStage: saved && saved.stage, savedItems: saved && saved.carry.items, scene: g.scene, savedAfter: !!window.__P25.readCamp() }; }""")
        res['steps']['exit_saved'] = exit1
        # 继续远征
        rr = await pg.evaluate("""() => { const g = window.__game; const ok = window.__P25.resumeExpedition(g); return { ok, scene: g.scene, stage: g._p25Exp && g._p25Exp.stage, style: g._worldStyle }; }""")
        res['steps']['resume_call'] = rr
        await pg.wait_for_function("() => { const g = window.__game; return g.scene==='game' && g.players && g.players.length>0 && g.mapGen && g.mapGen.map && g.mapGen.map.styleId==='guixu' && g.running; }", timeout=25000)
        await pg.wait_for_timeout(2600)
        s2 = await pg.evaluate("""() => { const g = window.__game, p = g.players[0]; const a = g._p25s && g._p25s.discActive; if (a && a.blocking) window.__P25.ui.dismissDiscover(g);
          return { style: g.mapGen.map.styleId, stage: g._p25Exp.stage, items: p.items.slice(), weapons: Object.keys(p.weapons).filter((k) => p.weapons[k] > 0), refits: p.p25Refits, bossExpected: g.boss && g.boss.def ? g.boss.def.type || g.boss.type : (g.boss && g.boss.type) }; }""")
        res['steps']['stage2_resume'] = s2
        # 终段胜利 -> 结算与成就
        fin = await pg.evaluate("""() => { const g = window.__game; g._finishRun(true); let arc = g.menu && g.menu.archive && g.menu.archive.data; const a = window.__P25.progress(); return { scene: g.scene, resultActive: !!(g.result && g.result.active), camp: !!(g._p25s && g._p25s.camp), savedCamp: window.__P25.readCamp(), ach_expedition_clear: !!(arc && arc.ach && arc.ach.p25_expedition_clear), progress_p25: a && a.p25 ? { clears: a.p25.clears, wins: a.p25.wins } : a }; }""")
        res['steps']['final'] = fin
        res['ok'] = bool(w0['camp'] and pick['chosen'] and '补给遗物' in (pick.get('text') or '') and s1['style']=='vortex' and 'grapple' in s1['items'] and len(s1.get('items') or []) >= 2 and s1.get('refits') and 'trailLantern' in s1['refits'] and rr['ok'] and s2['style']=='guixu' and 'grapple' in s2['items'] and len(s2.get('items') or []) >= 2 and fin['resultActive'] and not fin['camp'] and fin['ach_expedition_clear'] and not fin['savedCamp'])
        await b.close()
    OUT.write_text(json.dumps(res, ensure_ascii=False, indent=2))
    print(json.dumps(res, ensure_ascii=False, indent=2))
    sys.exit(0 if res['ok'] else 1)
if __name__ == '__main__':
    asyncio.run(main())
