#!/usr/bin/env python3
# P24-32 U3 最终展示包：在最终构建 HEAD 上实拍 1280×720 关键 UI（菜单/船坞/海图/目标页/图鉴）
import json, pathlib, sys, time, importlib.util
ROOT = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'tools' / 'ui_snapshots')); import run as R
spec = importlib.util.spec_from_file_location('goals', str(ROOT / 'tools' / 'p24' / 'u2_goals_probe.py')); G = importlib.util.module_from_spec(spec); spec.loader.exec_module(G)
from playwright.sync_api import sync_playwright
BASE = 'http://127.0.0.1:8125'; OUT = ROOT / 'docs' / 'P24' / 'u3' / 'showcase'; OUT.mkdir(parents=True, exist_ok=True)

def main():
    data = {'generatedAt': time.strftime('%Y-%m-%d %H:%M:%S'), 'codeCommit': 'f89131b6381097dbd382c10c373a6537450e810b', 'viewport': '1280x720', 'shots': {}, 'states': {}, 'errors': []}
    with sync_playwright() as pw:
        b = R.launch(pw)
        ctx = b.new_context(viewport={'width': 1280, 'height': 720}, device_scale_factor=1, has_touch=True)
        page = ctx.new_page(); page.set_default_timeout(120000); errs = []
        page.on('pageerror', lambda e: errs.append('pageerror: ' + str(e)))
        page.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
        page.add_init_script(R.PRNG_JS)
        page.goto(f'{BASE}/preview.html?seed=u3-showcase&tlm=off&tier=low', wait_until='load')
        page.wait_for_function('window.__game && window.__game._worldReady', timeout=120000)
        day = time.strftime('%Y%m%d')
        page.evaluate("""(D)=>{ const w=(k,o)=>localStorage.setItem(k,JSON.stringify(JSON.stringify(o))); w('nuchaogufan_career_v1',D.c); w('nuchaogufan_archive_v1',D.a); w('nuchaogufan_world_v1',D.w); w('nuchaogufan_daily_v1',{v:1,day:D.day,runs:3,kills:88,evolve:1,claimed:{},updatedAt:Date.now()}); }""", {'c': G.CAREER, 'a': G.ARCHIVE, 'w': G.WORLD, 'day': day})
        page.reload(wait_until='load'); page.wait_for_function('window.__game && window.__game._worldReady', timeout=120000)
        page.add_style_tag(content='#hud,#__err{display:none!important}')
        # 解锁五船蓝图（正常局外成长数据，非改渲染）
        unlock = page.evaluate("""async () => { const g=window.__game, m=g.menu; const out={}; try { const { WorldSave } = await import('/js/worldsave.js'); if (!m._worldSave) m._worldSave = new WorldSave(); const ws = m._worldSave; ws.reload(); for (const b of ['ship_icebreaker', 'ship_fisher']) ws.addBlueprint(b); ws.save(); out.bp = ws.blueprintIds ? ws.blueprintIds() : null; m.selectedShip = 0; } catch(e) { out.err=String(e); }
          try { m.archive && m.archive.reload && m.archive.reload(); } catch(e){}
          try { const r=m._shipRoster ? m._shipRoster() : []; out.roster=r.map(s=>({id:s.id,owned:s.owned,selectable:s.selectable})); } catch(e){ out.rerr=String(e); }
          return out; }""")
        data['unlock'] = unlock
        def snap(tag, name):
            page.evaluate("()=>{const g=window.__game; g.fade=0; g._menuTrans=null; g._bossTrans=null; g.render(); g.render();}")
            page.wait_for_timeout(150)
            p = OUT / name; R.capture(page, p); data['shots'][tag] = str(p.relative_to(ROOT))
        def btn(bid):
            return page.evaluate("(id)=>{const m=window.__game.menu; const b=(m.buttons||[]).find(b=>b.id===id); return b?{x:b.x,y:b.y,w:b.w,h:b.h,label:b.label}:null;}", bid)
        def clickr(r):
            if not r: return False
            page.mouse.click(r['x'] + r['w'] / 2, r['y'] + r['h'] / 2); return True
        # 菜单（主视觉）
        page.evaluate("()=>{const g=window.__game; g.scene='menu'; g.running=false; g._menuTrans=null; g.fade=0; g.menu._closeModals(); g.menu.time=4; g.render(); g.render();}")
        page.wait_for_timeout(200); snap('menu', '01_main_menu_1280x720.png')
        data['states']['menu'] = page.evaluate("()=>{const m=window.__game.menu; return {scene:window.__game.scene, buttons:(m.buttons||[]).map(b=>b.id)};}")
        # 船坞
        clickr(btn('shipyard')); page.wait_for_timeout(450); page.evaluate("()=>window.__game.render()")
        data['states']['shipyard'] = page.evaluate("()=>{const m=window.__game.menu; return {open:!!m.showShipyard, tab:m._yardTab, roster:(m._shipRoster?m._shipRoster():[]).map(s=>({id:s.id,owned:s.owned,sel:s.selectable}))};}")
        snap('shipyard', '02_shipyard_five_ships_1280x720.png')
        # 船坞点第五艘船展开/切换（真实点击 if rect available）
        try:
            r5 = page.evaluate("()=>{const m=window.__game.menu; const rs=m._yardShipRects||m._prepShipRects||[]; const r=rs[rs.length-1]; return r?{x:r.x,y:r.y,w:r.w,h:r.h}:null;}")
            if r5: clickr(r5); page.wait_for_timeout(300); snap('shipyard_fifth', '03_shipyard_fifth_1280x720.png')
        except Exception as e: data['states']['shipyard_fifth_err'] = str(e)[:120]
        page.evaluate("()=>{const m=window.__game.menu; m._closeModals(); m.render(window.__game.ctx);}"); page.wait_for_timeout(200)
        # 海图
        clickr(btn('world')); page.wait_for_timeout(600)
        try:
            sb = page.evaluate("()=>{const w=window.__game.world; return w&&w.storyCard&&w.storyBtn?{x:w.storyBtn.x,y:w.storyBtn.y,w:w.storyBtn.w,h:w.storyBtn.h}:null;}")
            if sb: clickr(sb); page.wait_for_timeout(350)
        except Exception: pass
        snap('worldmap', '04_worldmap_1280x720.png')
        data['states']['worldmap'] = page.evaluate("()=>{const g=window.__game; return {scene:g.scene, worldOpen:!!(g.world&&g.world.open)};}")
        page.evaluate("()=>{const g=window.__game; try{g._toMenu();}catch(e){} g.scene='menu'; g.menu._closeModals(); g.menu.time=4; g.render(); g.render();}")
        page.wait_for_timeout(350)
        # 目标页
        clickr(btn('goals')); page.wait_for_timeout(350)
        data['states']['goals'] = page.evaluate("()=>{const m=window.__game.menu; return {open:!!m.showGoals, relics:m.meta?m.meta.relics:null};}")
        snap('goals', '05_goals_1280x720.png')
        page.evaluate("()=>{const m=window.__game.menu; m._closeModals(); m.render(window.__game.ctx);}"); page.wait_for_timeout(200)
        # 图鉴：武器页 + 进化页 + 船型页
        clickr(btn('codex')); page.wait_for_timeout(350)
        for idx, name in [(0, '06_codex_weapons_1280x720.png'), (3, '07_codex_evolutions_1280x720.png'), (9, '08_codex_newtide_1280x720.png'), (15, '09_codex_ships_1280x720.png')]:
            try:
                page.evaluate("(i)=>{const g=window.__game,m=g.menu; m.showCodex=true; m._codexSelectTab(i); m.render(g.ctx); m.render(g.ctx);}", idx)
                page.wait_for_timeout(180); snap(f'codex_{idx}', name)
            except Exception as e: data['states'][f'codex_{idx}_err'] = str(e)[:120]
        data['states']['codex'] = page.evaluate("()=>{const m=window.__game.menu; return {open:!!m.showCodex, tab:m.codexTab, tabs:m.constructor.CODEX_TABS?m.constructor.CODEX_TABS.length:null};}")
        data['errors'] = errs[:10]; data['consoleErrors'] = len(errs)
        ctx.close(); b.close()
    (OUT.parent / 'showcase_probe.json').write_text(json.dumps(data, ensure_ascii=False, indent=2))
    print('SHOWCASE', len(data['shots']), 'errors', data['consoleErrors'], 'states', {k: v for k, v in data['states'].items() if k in ('menu','shipyard','goals','codex')})

if __name__ == '__main__':
    main()
