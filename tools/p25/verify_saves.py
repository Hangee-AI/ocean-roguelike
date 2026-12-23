#!/usr/bin/env python3
"""P25 存档迁移 / 坏档恢复 / 跨重启持久化（真实 preview + localStorage）。"""
import asyncio, json, sys
from pathlib import Path
from playwright.async_api import async_playwright
ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'docs/P25/evidence/saves.json'

async def boot(browser, seed=None):
    ctx = await browser.new_context(viewport={'width':960,'height':540})
    pg = await ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    if seed:
        await pg.add_init_script("(() => { if (sessionStorage.getItem('__p25seed')) return; sessionStorage.setItem('__p25seed','1'); const M=%s; for (const k of Object.keys(M)) localStorage.setItem(k, typeof M[k]==='string'?M[k]:JSON.stringify(M[k])); })()" % json.dumps(seed, ensure_ascii=False))
    await pg.goto('http://127.0.0.1:8125/preview.html?seed=save0&tlm=off&tier=low', wait_until='load', timeout=60000)
    await pg.wait_for_function('() => window.__game && window.__game._worldReady && window.__P25 && window.__P25.ready', timeout=60000)
    await pg.wait_for_timeout(300)
    return ctx, pg, errs

async def main():
    res = {'ok': False, 'cases': {}, 'errors': []}
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/local/bin/chromium', args=['--no-sandbox','--disable-gpu'])
        # A: 去掉 guixu 的旧 P24 世界档 + 旧进度 → 启动自动补齐 guixu，保留 lagoon 通关
        ctx, pg, errs = await boot(b)
        await pg.evaluate("""async () => {
          const { WorldSave } = await import('/js/worldsave.js');
          const ws = new WorldSave(); ws.data.regions.lagoon.cleared = true; ws.data.regions.lagoon.clears = 3; ws.data.tide = { lagoon: 2 }; ws.save();
          const raw = JSON.parse(localStorage.getItem('nuchaogufan_world_v1'));
          const obj = typeof raw === 'string' ? JSON.parse(raw) : raw;
          delete obj.regions.guixu;
          localStorage.setItem('nuchaogufan_world_v1', JSON.stringify(obj));
          localStorage.removeItem('nuchaogufan_world_v1__prev');
        }""")
        await pg.reload(wait_until='load'); await pg.wait_for_function('() => window.__game && window.__game._worldReady && window.__P25 && window.__P25.ready', timeout=60000)
        a = await pg.evaluate("""async () => { const { WorldSave } = await import('/js/worldsave.js'); const ws = new WorldSave(); return { guixu: !!ws.data.regions.guixu, lagoonCleared: !!ws.data.regions.lagoon.cleared, lagoonClears: ws.data.regions.lagoon.clears, tideLagoon: ws.tideTier ? ws.tideTier('lagoon') : (ws.data.tide && ws.data.tide.lagoon), guixuCleared: !!ws.data.regions.guixu.cleared, regionN: Object.keys(ws.data.regions).length, errBox: (document.getElementById('__err')||{}).textContent||'' }; }""")
        res['cases']['A_old_world_without_guixu'] = {'data': a, 'errs': errs[:]}
        await ctx.close()

        # B: P25 三个键全部坏档 → 启动不崩、回落默认、可开局跑 60 帧
        ctx, pg, errs = await boot(b, {'p25_progress_v1': '{"runs":', 'p25_expedition_v1': 'not-json', 'p25_refits_v1': '{bad'})
        b1 = await pg.evaluate("""() => ({ progress: window.__P25.progress(), camp: window.__P25.readCamp(), equipped: window.__P25.equipped('sail'), scene: window.__game.scene })""")
        await pg.evaluate("() => window.__P25.ui._startMode(window.__game, 'solo', false)")
        await pg.wait_for_function("() => { const g=window.__game; return g.scene==='game' && g.players && g.players.length>0 && g.running && g._worldReady; }", timeout=20000)
        await pg.evaluate("() => { const g=window.__game; g.running=false; let n=0; while(g._p25s && g._p25s.discActive && n++<8) window.__P25.ui.dismissDiscover(g); for(let i=0;i<60;i++){ const lv=g.levelup; if(lv&&lv.active){ const k=(lv.choices||[]).findIndex((c,j)=>c&&!lv.pickedSet.has(j)); if(k>=0) g._pickChoice(k); } if(g._p25s&&g._p25s.discActive) window.__P25.ui.dismissDiscover(g); g.update(1/60); } return true; }")
        b2 = await pg.evaluate("() => ({ scene: window.__game.scene, kills: window.__game.kills||0, errBox: (document.getElementById('__err')||{}).textContent||'' })")
        res['cases']['B_corrupt_p25_keys'] = {'boot': b1, 'after60': b2, 'errs': errs[:]}
        await ctx.close()

        # C: 世界档截断 + __prev 完整 → 自动恢复旧档；保留 guixu 补齐能力
        ctx, pg, errs = await boot(b)
        good = await pg.evaluate("""async () => {
          const { WorldSave } = await import('/js/worldsave.js');
          const ws = new WorldSave(); ws.data.regions.lagoon.cleared = true; ws.save();
          const raw = localStorage.getItem('nuchaogufan_world_v1');
          localStorage.setItem('nuchaogufan_world_v1__prev', raw);
          localStorage.setItem('nuchaogufan_world_v1', '{"v":3,"regions":');
          return raw;
        }""")
        await pg.reload(wait_until='load'); await pg.wait_for_function('() => window.__game && window.__game._worldReady', timeout=60000)
        c1 = await pg.evaluate("""async () => { const { WorldSave } = await import('/js/worldsave.js'); const ws = new WorldSave(); return { recovered: !!ws.data.regions, lagoonCleared: !!ws.data.regions.lagoon.cleared, guixu: !!ws.data.regions.guixu, scene: window.__game.scene, errBox: (document.getElementById('__err')||{}).textContent||'' }; }""")
        res['cases']['C_truncated_world_with_prev'] = {'data': c1, 'errs': errs[:]}
        await ctx.close()

        # D: 新状态跨重启保留（舰装/进度/成就/图鉴归档）
        ctx, pg, errs = await boot(b)
        await pg.evaluate("""() => { const g=window.__game; window.__P25.forceUnlockAll(); window.__P25.toggleRefit('sail','tideCompass',g); window.__P25.noteProgress({ win:true, shipId:'ship_tidesong' }); window.__P25.unlockAch(g,'p25_guixu_clear'); }""")
        await pg.wait_for_timeout(200)
        await pg.reload(wait_until='load'); await pg.wait_for_function('() => window.__game && window.__game._worldReady && window.__P25 && window.__P25.ready', timeout=60000)
        d1 = await pg.evaluate("""() => ({ equipped: window.__P25.equipped('sail'), progress: window.__P25.progress(), ach: !!(window.__game.menu.archive.data.ach && window.__game.menu.archive.data.ach.p25_guixu_clear), errBox: (document.getElementById('__err')||{}).textContent||'' })""")
        res['cases']['D_persist_after_reload'] = {'data': d1, 'errs': errs[:]}
        await ctx.close()
        await b.close()

    okA = res['cases']['A_old_world_without_guixu']['data']['guixu'] and res['cases']['A_old_world_without_guixu']['data']['lagoonCleared'] and res['cases']['A_old_world_without_guixu']['data']['lagoonClears'] == 3 and not res['cases']['A_old_world_without_guixu']['errs']
    okB = res['cases']['B_corrupt_p25_keys']['boot']['scene'] == 'menu' and res['cases']['B_corrupt_p25_keys']['after60']['scene'] == 'game' and not res['cases']['B_corrupt_p25_keys']['errs']
    okC = res['cases']['C_truncated_world_with_prev']['data']['recovered'] and res['cases']['C_truncated_world_with_prev']['data']['lagoonCleared'] and res['cases']['C_truncated_world_with_prev']['data']['guixu'] and not res['cases']['C_truncated_world_with_prev']['errs']
    dd = res['cases']['D_persist_after_reload']['data']
    eq = dd.get('equipped') or []
    prog = dd.get('progress') or {}
    wins = prog.get('wins', 0) if isinstance(prog, dict) else 0
    okD = 'tideCompass' in eq and dd.get('ach') and wins >= 1 and not res['cases']['D_persist_after_reload']['errs']
    res['summary'] = {'old_world_migration': okA, 'corrupt_p25_recovery': okB, 'truncated_world_prev': okC, 'persist_after_reload': okD}
    res['ok'] = bool(okA and okB and okC and okD)
    OUT.write_text(json.dumps(res, ensure_ascii=False, indent=2))
    print(json.dumps({'ok': res['ok'], 'summary': res['summary'], 'cases': {k: v['data'] if 'data' in v else v for k, v in res['cases'].items()}}, ensure_ascii=False, indent=2))
    sys.exit(0 if res['ok'] else 1)
if __name__ == '__main__':
    asyncio.run(main())
