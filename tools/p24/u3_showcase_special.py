#!/usr/bin/env python3
# P24-32 U3：在新构建实拍 新武器(霜铳/镇潮碑)+4新遗物 生效画面 与 精炼升级卡面（真实 LevelUp 面板渲染）
import json, pathlib, sys, time, importlib.util
ROOT = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'tools' / 'ui_snapshots')); import run as R
spec = importlib.util.spec_from_file_location('vfx', str(ROOT / 'tools' / 'p24' / 'u2_vfx_probe.py')); V = importlib.util.module_from_spec(spec); spec.loader.exec_module(V)
from playwright.sync_api import sync_playwright
BASE = 'http://127.0.0.1:8125'; OUT = ROOT / 'docs' / 'P24' / 'u3' / 'showcase'; OUT.mkdir(parents=True, exist_ok=True)
JS = (ROOT / 'tools' / 'p24' / 'u3_flows.py').read_text()
JS = JS[JS.index('JS = r"""') + len('JS = r"""'):JS.index('\n"""', JS.index('JS = r"""'))]

def main():
    data = {'generatedAt': time.strftime('%Y-%m-%d %H:%M:%S'), 'codeCommit': 'f89131b6381097dbd382c10c373a6537450e810b', 'shots': {}, 'states': {}, 'errors': []}
    with sync_playwright() as pw:
        b = R.launch(pw); ctx = b.new_context(viewport={'width': 1280, 'height': 720}, device_scale_factor=1, has_touch=True)
        page = ctx.new_page(); page.set_default_timeout(120000); errs = []
        page.on('pageerror', lambda e: errs.append('pageerror: ' + str(e)))
        page.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
        page.add_init_script(R.PRNG_JS)
        page.goto(f'{BASE}/preview.html?seed=u3-special&tlm=off&tier=low', wait_until='load')
        page.wait_for_function('window.__game && window.__game._worldReady', timeout=120000)
        page.add_script_tag(content=V.JS); page.evaluate('window.__vfxReady'); page.add_script_tag(content=JS)
        page.evaluate('window.__u3Unlock()')
        try: page.wait_for_function('() => { const im = window.__game.images; return !!(im && im._iconsLoaded && im._extraLoaded); }', timeout=10000)
        except Exception: pass
        meta = page.evaluate('(o)=>window.__vfxLaunch(o)', {'modeId': 'solo', 'region': 'lagoon', 'ship': 'sail', 'seed': 'u3-showcase-special', 'loadout': {'broadside': 3, 'sail': 2, 'frostlance': 2, 'tidestele': 2, 'lantern': 2, 'compass': 2, 'net': 2}})
        page.evaluate("(o)=>window.__u3Run(o)", {'until': 24, 'maxSteps': 1800})
        st = page.evaluate("""() => { const g=window.__game,p=g.players[0],s=p.ship; g.running=false; g.fade=0; g.slowmo=0; g.hitstop=0; g._bossTrans=null; g.hud && (g.hud.bossIntro=null);
          p.items=['bloodpact','shipwright','painter','moonmirror']; const used=[];
          for(let i=0;i<p.items.length;i++){ try{ const ok=g._useItem(p,i); used.push([p.items[i],ok]); }catch(e){ used.push([p.items[i],String(e)]); } }
          p.frostlance.timer=0; p.tidestele.timer=0; p.lantern.timer=0;
          try{ const tg=g.fish.filter(f=>f && !f.dead && f.hp>0).slice(0,12); p.frostlance.update(1/30,tg,[]); p.tidestele.update(1/30,tg,[]); p.lantern.update(1/30,tg,[]); }catch(e){}
          for(let i=0;i<3;i++){ try{ g.update(1/30); }catch(e){} }
          g.running=false; g.fade=0; g.render(); g.render();
          return { used, buffs:Object.keys(p.buffs||{}).filter(k=>p.buffs[k]>0).map(k=>k+':'+p.buffs[k].toFixed(1)), hp:Math.round(s.hp), inv:+(s.invincible||0).toFixed(2), shots: p.frostlance.shots.length, steles: p.tidestele.steles.length, bloodpactActive:!!p.bloodpactActive, items:p.items.slice() }; }""")
        data['states']['combat'] = st
        p1 = OUT / '10_new_weapons_relics_1280x720.png'; R.capture(page, p1); data['shots']['new_weapons_relics'] = str(p1.relative_to(ROOT))
        # 精炼升级卡面：霜铳 / 镇潮碑 / 灯海长明（真实 LevelUp.open + drawCardV2 渲染）
        st2 = page.evaluate("""() => { const g=window.__game,p=g.players[0]; if(g.levelup && g.levelup.active) g.levelup.close(); g.running=false; g.fade=0; g.slowmo=0; g.hitstop=0; p.level=12; p.pendingLevels=1; g._pendingLevels=1; g.director.time=52;
          const choices=[
            {kind:'frostlance', id:'frostlance', title:'获得 霜铳', desc:'船头贯列：贯穿 3 · 伤害 30 · 挂霜 1.4s', level:'新武器 · 船头贯列', icon:'frostlance', rarity:'weapon'},
            {kind:'tidestele', id:'tidestele', title:'获得 镇潮碑', desc:'落碑镇潮：碑圈 108 · 碎碑 26 · 镇 0.9s', level:'新武器 · 落碑镇潮', icon:'tidestele', rarity:'weapon'},
            {kind:'evolve', id:'evolveLantern', evoName:'灯海长明', title:'灯海长明', desc:'灯笼 + 渔网进化 · 灯域常明并灼烧整团鱼', level:'进化', evolve:true, icon:'evo_lantern', rarity:'evolve'}];
          g.levelup.open(choices, null, {left:0,cost:0,max:0}, p.weapons, null, {picks:1, evolved:g._evolvedMap ? g._evolvedMap(p) : {}, kind:'level'});
          g.levelup.gate=0; g.levelup.time=2; g.render(); g.render();
          const im=g.images||{}, ok={}; for(const k of ['p24Card_icon_frostlance','p24Card_icon_tidestele','p24Card_icon_evo_lantern']) ok[k]=!!(im.get && im.get(k));
          return {active:!!(g.levelup && g.levelup.active), icons:ok, n:(g.levelup.choices||[]).length}; }""")
        data['states']['levelup'] = st2
        p2 = OUT / '20_levelup_newweapons_1280x720.png'; R.capture(page, p2); data['shots']['levelup_newweapons'] = str(p2.relative_to(ROOT))
        data['errors'] = errs[:10]; data['consoleErrors'] = len(errs); ctx.close(); b.close()
    (OUT.parent / 'showcase_special.json').write_text(json.dumps(data, ensure_ascii=False, indent=2))
    print('SPECIAL', data['shots'], 'states', data['states'], 'errs', data['consoleErrors'])
if __name__ == '__main__': main()
