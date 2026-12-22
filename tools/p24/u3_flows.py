#!/usr/bin/env python3
# P24-31 U3 全内容自测：11 条完整流程（5 图 + 7 模式 + 双人 + 新内容 + 旧档），每条含真实浏览器截图/状态/console 记录
import json, pathlib, sys, time, datetime, importlib.util, traceback
ROOT = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'tools' / 'ui_snapshots')); import run as R
spec = importlib.util.spec_from_file_location('vfx', str(ROOT / 'tools' / 'p24' / 'u2_vfx_probe.py')); V = importlib.util.module_from_spec(spec); spec.loader.exec_module(V)
from playwright.sync_api import sync_playwright
BASE = 'http://127.0.0.1:8125'; OUT = ROOT / 'docs' / 'P24' / 'u3'; SHOTS = OUT / 'shots'; SHOTS.mkdir(parents=True, exist_ok=True)
DATA_PATH = OUT / 'flows.json'

JS = r"""
window.__u3Unlock = async () => {
  const g = window.__game;
  try { const { WorldSave } = await import('/js/worldsave.js'); if (!g.menu._worldSave) g.menu._worldSave = new WorldSave(); const ws = g.menu._worldSave; ws.reload(); for (const b of ['ship_icebreaker', 'ship_fisher']) ws.addBlueprint(b); ws.save(); g.menu.selectedShip = 0; } catch (e) { return String(e); }
  try { const im = g.images; if (im) { im.ensureIcons && im.ensureIcons(); im.ensureExtra && im.ensureExtra(); } } catch (e) {}
  return 'ok';
};
window.__u3Decorate = (cfg) => {
  const g = window.__game, p0 = g.players[0];
  if (cfg && cfg.newItems && p0) p0.items = cfg.newItems.slice();
  if (cfg && cfg.p2Loadout && g.players[1]) { const p = g.players[1]; for (const [k, lv] of Object.entries(cfg.p2Loadout)) { if (k in p.weapons) { p.weapons[k] = lv; if (p[k] && p[k].setLevel) p[k].setLevel(lv); } } }
  if (cfg && cfg.useBloodpact && p0) { try { const i = p0.items.indexOf('bloodpact'); const ok = g._useItem(p0, i >= 0 ? i : 0); return { used: ok, hpAfter: Math.round(p0.ship.hp), dmgMul: p0.frostlance && p0.frostlance.dmgMul }; } catch (e) { return { err: String(e) }; } }
  return null;
};
window.__u3Pick = (preferEvo) => {
  const g = window.__game; if (!g.levelup || !g.levelup.active) return false;
  const cs = g.levelup.choices || [];
  if (preferEvo !== false) {
    for (let i = 0; i < cs.length; i++) { const c = cs[i]; if (c && (c.evolve || String(c.id || '').indexOf('pityEvolve:') === 0) && g.levelup.canSelect(i)) { if (g._pickChoice(i)) return true; } }
  }
  return !!window.__u2bot.pickChoice(g);
};
window.__u3Run = (opts = {}) => {
  const g = window.__game, u = window.__u2bot, DT = 1 / 30; let steps = 0, err = null, picks = 0, evoPicked = 0;
  const beforeEv = g.players.reduce((s, q) => s + (g._evolvedCount ? g._evolvedCount(q) : 0), 0);
  try {
    for (; steps < (opts.maxSteps || 6000); steps++) {
      if (g.finished) break;
      if (opts.stopLevelup && g.levelup && g.levelup.active) break;
      if (opts.stopBoss && g.boss && g.boss.active && ['telegraph', 'recover', 'strike'].includes(g.boss.state)) break;
      if (opts.stopEvo && g.hud && g.hud.evo) break;
      if (opts.until && g.director.time >= opts.until) break;
      if (g.levelup && g.levelup.active) { const ok = window.__u3Pick(opts.preferEvo !== false); if (!ok) break; picks++; if (g.players.reduce((s, q) => s + (g._evolvedCount ? g._evolvedCount(q) : 0), 0) > beforeEv) evoPicked++; continue; }
      for (const q of g.players) if (!q.wreck && q.ship && q.ship.hp > 0) u.steer(g, q);
      g.update(DT);
    }
  } catch (e) { err = String(e && e.stack || e); }
  return { steps, err, t: +(g.director ? g.director.time : 0).toFixed(2), kills: g.director ? g.director.totalKills : 0, finished: !!g.finished,
    scene: g.scene, picks, evoPicked: Math.max(evoPicked, g.players.reduce((s, q) => s + (g._evolvedCount ? g._evolvedCount(q) : 0), 0) - beforeEv),
    levelup: !!(g.levelup && g.levelup.active), hudEvo: !!(g.hud && g.hud.evo), bossActive: !!(g.boss && g.boss.active),
    bossType: g.boss && g.boss.type, bossName: g.boss && g.boss.def && g.boss.def.name, bossTide: !!(g.boss && g.boss.tide), bossHp: g.boss ? Math.round(g.boss.hp) : null };
};
window.__u3Stats = () => {
  const g = window.__game, s = g.result && g.result.stats; const p = g.players && g.players[0];
  return { scene: g.scene, finished: !!g.finished, mode: (g.mode && g.mode.id) || null, style: g.mapGen && g.mapGen.map && g.mapGen.map.styleId,
    players: g.players ? g.players.length : 0, playerWeapons: g.players ? g.players.map(q => Object.keys(q.weapons || {}).filter(k => q.weapons[k] > 0)) : [],
    playerEvos: g.players ? g.players.map(q => (g._evolveNames ? g._evolveNames(q) : [])) : [], items: p ? p.items.slice() : [],
    evoCount: g.players ? g.players.reduce((a, q) => a + (g._evolvedCount ? g._evolvedCount(q) : 0), 0) : 0,
    boss: g.boss ? { type: g.boss.type, name: g.boss.def && g.boss.def.name, active: !!g.boss.active, tide: !!g.boss.tide, killed: !!g.boss.killed } : null,
    result: s ? { win: !!s.win, kills: s.kills, time: +(s.time || 0).toFixed(1), score: s.score, relics: s.relics, evos: s.evos || [], bossKills: s.bossKills, ship: s.ship || s.shipName || null, cause: s.cause || s.causeKey || null } : null,
    levelupActive: !!(g.levelup && g.levelup.active), hudEvoActive: !!(g.hud && g.hud.evo),
    buttons: g.result && g.result.active ? (g.result.buttons || []).map(b => ({ id: b.id, label: b.label, hit: b.hit || { x: b.x, y: b.y, w: b.w, h: b.h } })) : [] };
};
window.__u3Render = () => { const g = window.__game; g.running = false; try { if (g.levelup && g.levelup.active) g.levelup.update(0.85); if (g.result && g.result.active) g.result.update(1.15); if (g.hud && g.hud.bossIntro) g.hud.bossIntro = null; if (g._bossTrans) g._bossTrans = null; } catch (e) {} try { g.render(); g.render(); } catch (e) {} };
"""

FLOWS = [
    {'id': 'F01_lagoon_sail', 'modeId': 'solo', 'region': 'lagoon', 'ship': 'sail', 'seed': 'u3-f01-lagoon-sail', 'loadout': {'broadside': 3, 'sail': 2, 'lightning': 2, 'compass': 1}, 'desc': '珊瑚礁湖·帆船·舷炮/落雷构筑'},
    {'id': 'F02_strait_ram', 'modeId': 'solo', 'region': 'strait', 'ship': 'ram', 'seed': 'u3-f02-strait-ram', 'loadout': {'broadside': 3, 'sail': 2, 'charge': 3, 'ram': 2}, 'desc': '冰裂海峡·撞角船·冲撞构筑'},
    {'id': 'F03_abyss_lantern', 'modeId': 'solo', 'region': 'abyss', 'ship': 'lantern', 'seed': 'u3-f03-abyss-lantern', 'loadout': {'lantern': 2, 'net': 2, 'frost': 2, 'tide': 1, 'broadside': 2}, 'desc': '沉船深渊·灯船·灯火/冰霜构筑'},
    {'id': 'F04_vortex_icebreaker', 'modeId': 'solo', 'region': 'vortex', 'ship': 'ship_icebreaker', 'seed': 'u3-f04-vortex-icebreaker', 'loadout': {'broadside': 3, 'sail': 2, 'frostlance': 2, 'compass': 1, 'tether': 2, 'tide': 1}, 'desc': '裂谷涡流·破冰号·霜铳/双索构筑'},
    {'id': 'F05_isles_fisher', 'modeId': 'solo', 'region': 'isles', 'ship': 'ship_fisher', 'seed': 'u3-f05-isles-fisher', 'loadout': {'depthcharge': 2, 'keel': 2, 'cleaver': 2, 'ram': 1, 'broadside': 2}, 'desc': '焚村浅滩·渔火号·深水炸弹/回澜斩构筑'},
    {'id': 'F06_coop_lagoon', 'modeId': 'coop', 'region': 'lagoon', 'ship': 'sail', 'seed': 'u3-f06-coop', 'loadout': {'broadside': 3, 'sail': 2, 'lantern': 2, 'net': 1}, 'p2Loadout': {'tentacle': 2, 'school': 2, 'mine': 2, 'tide': 1, 'dolphin': 2}, 'desc': '同屏双人·珊瑚礁湖·双 HUD/双升级选牌'},
    {'id': 'F07_newcontent_nosupply', 'modeId': 'challenge:no_supply', 'region': 'lagoon', 'ship': 'sail', 'seed': 'u3-f07-newcontent', 'loadout': {'frostlance': 2, 'compass': 1, 'tidestele': 2, 'tide': 1, 'broadside': 2, 'sail': 1}, 'newItems': ['moonmirror', 'bloodpact'], 'useBloodpact': True, 'desc': '新内容专项·断粮航线·霜铳/镇潮碑/月镜灯/赤潮血契'},
    {'id': 'F08_bossrush_vortex', 'modeId': 'boss_rush', 'region': 'vortex', 'ship': 'ram', 'seed': 'u3-f08-bossrush', 'loadout': {'broadside': 3, 'sail': 2, 'beacon': 2, 'compass': 1, 'charge': 2, 'ram': 1}, 'desc': '海王试炼·裂谷涡流·Boss 速杀流程'},
    {'id': 'F09_daily_isles', 'modeId': 'daily_tide', 'region': 'isles', 'ship': 'lantern', 'seed': 'u3-f09-daily', 'loadout': {'whirlpool': 2, 'tide': 1, 'mine': 2, 'ballista': 2, 'keel': 1, 'lantern': 2, 'net': 1}, 'desc': '每日潮汐·焚村浅滩·固定种子'},
    {'id': 'F10_oldsave_barehull', 'modeId': 'challenge:bare_hull', 'region': 'strait', 'ship': 'sail', 'seed': 'u3-f10-old', 'loadout': {'broadside': 3, 'sail': 2, 'lightning': 2, 'compass': 1}, 'oldSave': True, 'desc': '旧档继续·残躯试航·冰裂海峡'},
    {'id': 'F11_endless_lagoon', 'modeId': 'endless', 'region': 'lagoon', 'ship': 'ship_fisher', 'seed': 'u3-f11-endless', 'loadout': {'broadside': 3, 'sail': 2, 'dolphin': 2, 'school': 1, 'trawl': 2, 'tide': 1}, 'endless': True, 'desc': '无尽航行·珊瑚礁湖·3:00 后继续'},
]

def run_flow(b, fl):
    rec = {'id': fl['id'], 'desc': fl['desc'], 'config': {k: v for k, v in fl.items() if k not in ('loadout',)}, 'shots': {}, 'milestones': [], 'errors': []}
    ctx = b.new_context(viewport={'width': 1280, 'height': 720}, device_scale_factor=1, has_touch=True)
    page = ctx.new_page(); page.add_init_script(R.PRNG_JS)
    errs = []
    page.on('pageerror', lambda e: errs.append('pageerror: ' + str(e)))
    page.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
    page.goto(f'{BASE}/preview.html?seed={fl["seed"]}&tlm=off&tier=high', wait_until='load')
    page.wait_for_function('window.__game && window.__game._worldReady', timeout=120000)
    if fl.get('oldSave'):
        page.evaluate("""() => {
          localStorage.setItem('nuchaogufan_career_v1', JSON.stringify(JSON.stringify({v:5,runs:9,wins:4,bestKills:180,bestScore:24000,bestTime:175.2,bossKills:2,streak:1,bestStreak:2,deaths:{shark:2}})));
          localStorage.setItem('nuchaogufan_archive_v1', JSON.stringify(JSON.stringify({v:2,runs:9,wins:4,weapons:{broadside:4,lantern:2},evolutions:{'连环炮阵':1},items:{},maps:{lagoon:3},ach:{},mastery:{sail:2},tide:{lagoon:1},challenge:{}})));
          localStorage.setItem('nuchaogufan_meta_v1', JSON.stringify({relics:77}));
        }""")
        page.reload(wait_until='load'); page.wait_for_function('window.__game && window.__game._worldReady', timeout=120000)
        old = page.evaluate("() => { const m = window.__game.menu; const c = m.career && m.career.data ? m.career.data : m.career; const a = m.archive && m.archive.data ? m.archive.data : m.archive; return { career: c ? { v: c.v, runs: c.runs, wins: c.wins, recentLen: (c.recent || []).length } : null, archiveRuns: a ? a.runs : null, relics: m.meta ? m.meta.relics : null }; }")
        rec['oldSaveLoaded'] = old
    page.add_script_tag(content=V.JS); page.evaluate('window.__vfxReady'); page.add_script_tag(content=JS)
    unlock = page.evaluate('window.__u3Unlock()')
    try: page.wait_for_function('() => { const im = window.__game.images; return !!(im && im._iconsLoaded && im._extraLoaded); }', timeout=9000)
    except Exception: pass
    page.wait_for_timeout(350)
    opts = {'modeId': fl['modeId'], 'region': fl['region'], 'ship': fl['ship'], 'seed': fl['seed'], 'loadout': fl.get('loadout')}
    meta = page.evaluate('(o)=>window.__vfxLaunch(o)', opts)
    decorate = page.evaluate('(c)=>window.__u3Decorate(c)', {'newItems': fl.get('newItems'), 'p2Loadout': fl.get('p2Loadout'), 'useBloodpact': fl.get('useBloodpact')})
    rec['launch'] = meta; rec['unlock'] = unlock; rec['decorate'] = decorate
    def snap(tag):
        page.evaluate('window.__u3Render()'); page.wait_for_timeout(120)
        p = SHOTS / f'{fl["id"]}_{tag}.png'; R.capture(page, p); rec['shots'][tag] = str(p.relative_to(ROOT))
    r1 = page.evaluate("(o)=>window.__u3Run(o)", {'until': 28, 'maxSteps': 1600}); rec['milestones'].append({'step': 'combat28', **r1}); snap('combat')
    if fl['id'] == 'F06_coop_lagoon': snap('coop_hud')
    # 升级三选一截图（若此时已有 levelup 停住）
    rl = page.evaluate("(o)=>window.__u3Run(o)", {'stopLevelup': True, 'maxSteps': 1400}); rec['milestones'].append({'step': 'levelup', **rl})
    st = page.evaluate('window.__u3Stats()')
    if st.get('levelupActive'):
        snap('levelup'); page.evaluate("()=>window.__u3Pick(true)")
    # 进化镜头（可达则截）
    re = page.evaluate("(o)=>window.__u3Run(o)", {'stopEvo': True, 'until': 100, 'maxSteps': 3200}); rec['milestones'].append({'step': 'evo', **re})
    st2 = page.evaluate('window.__u3Stats()')
    if re.get('hudEvo') or st2.get('hudEvoActive'):
        snap('evolution')
    # Boss 镜头
    rb = page.evaluate("(o)=>window.__u3Run(o)", {'stopBoss': True, 'maxSteps': 4200}); rec['milestones'].append({'step': 'boss', **rb})
    stb = page.evaluate('window.__u3Stats()')
    if stb.get('boss') and stb['boss'].get('active'):
        snap('boss')
    if fl.get('endless'):
        page.evaluate("(o)=>window.__u3Run(o)", {'until': 196, 'maxSteps': 6200})
        page.evaluate("()=>{ const g=window.__game; if(!g.finished){ try{g._finishRun(false);}catch(e){} } }")
    else:
        page.evaluate("(o)=>window.__u3Run(o)", {'maxSteps': 9500})
    stf = page.evaluate('window.__u3Stats()'); rec['final'] = stf
    snap('result')
    # 流程 1：结算页真实点击「再来一局」并确认可重开
    if fl['id'] == 'F01_lagoon_sail':
        try:
            btn = next((x for x in (stf.get('buttons') or []) if x['id'] == 'again'), None)
            if btn:
                h = btn['hit']; page.mouse.click(h['x'] + h['w'] / 2, h['y'] + h['h'] / 2); page.wait_for_timeout(250)
                page.evaluate('window.__u3Render()'); page.wait_for_timeout(150)
                prep = page.evaluate("() => { const g=window.__game,m=g.menu; return { scene: g.scene, showPrep: !!m.showPrep, go: m._prepGo || null }; }")
                rec['restartClick'] = {'button': btn['label'], 'afterAgain': prep}
                if prep.get('go'):
                    go = prep['go']; page.mouse.click(go['x'] + go['w'] / 2, go['y'] + go['h'] / 2); page.wait_for_timeout(450)
                    # __u3Render 会冻结 RAF 以便稳定截图；重开验证需要恢复自动循环，让新局真实跑起来
                    page.evaluate("() => { const g=window.__game; if (g.scene === 'game') g.start(); }")
                    page.wait_for_timeout(2600)
                    last = page.evaluate("() => { const g=window.__game; return { scene: g.scene, t: +(g.director ? g.director.time : 0).toFixed(2), running: !!g.running, level: g.players && g.players[0] ? g.players[0].level : null, inputEnabled: !!(g.input && g.input.enabled), fade: +(g.fade || 0).toFixed(2), kills: g.kills, seed: g.seed || null }; }")
                    rec['restartClick']['afterGo'] = last
                    R.capture(page, SHOTS / f'{fl["id"]}_restarted.png'); rec['shots']['restarted'] = 'docs/P24/u3/shots/' + fl['id'] + '_restarted.png'
        except Exception as e:
            rec['restartClick'] = {'err': str(e)}
    if fl.get('oldSave'):
        try:
            btn = next((x for x in (stf.get('buttons') or []) if x['id'] == 'again'), None)
            if btn:
                h = btn['hit']; page.mouse.click(h['x'] + h['w'] / 2, h['y'] + h['h'] / 2); page.wait_for_timeout(350)
            rd = "() => { const m = window.__game.menu; const c = m.career && m.career.data ? m.career.data : m.career; const r = c && c.recent ? c.recent[0] : null; return { v: c && c.v, runs: c && c.runs, wins: c && c.wins, recent0: r ? { sh: r.sh, wp: r.wp, ev: r.ev, rl: r.rl, bk: r.bk } : null }; }"
            after = page.evaluate(rd)
            page.reload(wait_until='load'); page.wait_for_function('window.__game && window.__game._worldReady', timeout=120000)
            reloaded = page.evaluate(rd)
            rec['oldSaveAfter'] = {'afterSettle': after, 'afterReload': reloaded}
        except Exception as e:
            rec['oldSaveAfter'] = {'err': str(e)[:160]}
    rec['errors'] = errs[:10]; rec['consoleErrors'] = len(errs)
    page.evaluate("()=>{try{window.__game.running=false;}catch(e){}}")
    ctx.close()
    return rec

def main():
    only = set(sys.argv[1:])
    existing = {}
    try:
        prev = json.loads(DATA_PATH.read_text()); existing = {x['id']: x for x in prev.get('flows', [])}
    except Exception: pass
    data = {'generatedAt': datetime.datetime.now().strftime('%Y-%m-%d %H:%M:%S'), 'codeCommit': 'f89131b6381097dbd382c10c373a6537450e810b', 'flows': [existing[fl['id']] for fl in FLOWS if fl['id'] in existing and fl['id'] not in only], 'errors': []}
    with sync_playwright() as pw:
        b = R.launch(pw)
        for fl in FLOWS:
            if only and fl['id'] not in only: continue
            try:
                rec = run_flow(b, fl)
            except Exception as e:
                rec = {'id': fl['id'], 'errors': [traceback.format_exc()[:600]]}
            data['flows'].append(rec)
            order = {fl2['id']: i for i, fl2 in enumerate(FLOWS)}
            data['flows'].sort(key=lambda r: order.get(r.get('id'), 99))
            DATA_PATH.write_text(json.dumps(data, ensure_ascii=False, indent=2))
            fin = rec.get('final') or {}; res = fin.get('result') or {}
            print('FLOW', fl['id'], 'mode', fin.get('mode'), 'style', fin.get('style'), 'players', fin.get('players'), 't', res.get('time'), 'win', res.get('win'), 'kills', res.get('kills'), 'evos', fin.get('evoCount'), 'errs', rec.get('consoleErrors'), rec.get('errors')[:1], flush=True)
        b.close()
    print('FLOWS DONE', len(data['flows']))

if __name__ == '__main__':
    main()