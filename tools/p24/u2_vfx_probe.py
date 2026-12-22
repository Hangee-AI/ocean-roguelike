#!/usr/bin/env python3
# P24-25 VFX/镜头/预警/降级 + 五图地标 + 五 Boss p1/p2 实机截图
import json, pathlib, sys, time
HERE = pathlib.Path(__file__).resolve(); ROOT = HERE.parents[2]; sys.path.insert(0, str(ROOT / 'tools' / 'ui_snapshots')); import run as R
from playwright.sync_api import sync_playwright
BASE = 'http://127.0.0.1:8125'; OUT = ROOT / 'docs' / 'P24' / 'u2'; SHOTS = OUT / 'shots'
h = (ROOT / 'tools' / 'p24' / 'evidence_harness.html').read_text()
SNIP = h[h.index('const PREF = {'):h.index('let game = null;')]
JS = r"""
const HAR = __SNIP__;
window.__vfxReady = (async () => {
  const { CONFIG } = await import('/js/config.js');
  const { WEAPON_ORDER, EVOLUTIONS } = await import('/js/codexdata.js');
  const { WEAPON_SRC, evolveProfile } = await import('/js/feedback.js');
  const fn = new Function('CONFIG', 'WEAPON_ORDER', 'EVOLUTIONS', HAR + '; return { pickChoice, steer };');
  window.__u2bot = fn(CONFIG, WEAPON_ORDER, EVOLUTIONS);
  window.__vfxCfg = { CONFIG, EVOLUTIONS, WEAPON_SRC, evolveProfile };
  return true;
})();
window.__vfxInstrument = () => {
  const g = window.__game; const counts = window.__vfxCounts = {};
  const args = window.__vfxArgs = { hitKills: 0, hitElite: 0, hitBoss: 0, hitTiers: {}, muzzleFamilies: {}, fireEvo: 0, fireSurge: 0 };
  if (!g || !g.vfx || g.vfx.__wrapped) return counts;
  const methods = ['familyMuzzle','hit','fire','boom','zap','pierce','dash','netSnag','depthBoom','oilSpray','cleaverSlash','tetherBind','tetherSlam','ricochetThrow','ricochetHit','markBurst','surgeStart','evolveBurst','evolveSignature','levelUp','sink','shipImpact','splash','blood','wood','ultBurst','shock','miss','afterimage'];
  for (const k of methods) {
    if (typeof g.vfx[k] !== 'function') continue;
    const orig = g.vfx[k].bind(g.vfx);
    g.vfx[k] = function (...a) {
      counts[k] = (counts[k] || 0) + 1;
      if (k === 'hit') { const e = a[0] || {}; const ti = a[1] == null ? 0 : a[1]; args.hitTiers[ti] = (args.hitTiers[ti] || 0) + 1; if (e.type === 'kill') args.hitKills++; if (e.kind === 'elite') args.hitElite++; if (e.kind === 'boss') args.hitBoss++; }
      if (k === 'familyMuzzle') { const f = String(a[0] || 'default'); args.muzzleFamilies[f] = (args.muzzleFamilies[f] || 0) + 1; }
      if (k === 'fire') { const o = a[3] || {}; if (o.evo) args.fireEvo++; if (o.surge) args.fireSurge++; }
      return orig(...a);
    };
  }
  g.vfx.__wrapped = true;
  return counts;
};
window.__vfxLaunch = (opts) => {
  const g = window.__game;
  if (g.scene !== 'menu') { try { g._toMenu(); } catch (e) {} }
  g._menuTrans = null; g.fade = 0; g.menu._closeModals(); g.menu.showCodex = false; g.menu.showPrep = false; g.menu.showLegal = null;
  const mi = g.menu.modes.findIndex((m) => m.id === (opts.modeId || 'solo'));
  g.menu.selectedMode = mi >= 0 ? mi : 0;
  const si = g.menu.ships.findIndex((s) => s.id === (opts.ship || 'sail'));
  g.menu.selectedShip = si >= 0 ? si : 0;
  const region = opts.region || 'lagoon';
  g._worldRegion = region; g._worldStyle = region; g._worldTide = 0; g._worldQuick = true;
  g.seed = String(opts.seed || 'vfx'); g._worldReady = false; g._bake = null;
  window.__seedRandom && window.__seedRandom(0xA11CE);
  g.startRun();
  for (let i = 0; i < 600 && g._pendingStart; i++) g._pumpBake(50);
  if (g._pendingStart) { g._pendingStart = false; g._startRunNow(); }
  g.running = false; g.fade = 0; g.slowmo = 0; g.hitstop = 0; g._menuTrans = null;
  g.sound.update = () => {}; g.sound.play = () => {}; g.sound.setTheme = () => {};
  if (g.telemetry) { g.telemetry.event = () => {}; g.telemetry.flush = () => {}; }
  g.__engage = 2; window.__verifyDash = true;
  const p = g.players[0];
  if (opts.allWeapons && p) {
    const keys = Object.keys(window.__vfxCfg.CONFIG.weapons || {});
    for (const k of keys) {
      if (!(k in p.weapons)) continue;
      const maxLv = window.__vfxCfg.CONFIG.weapons[k].maxLevel || 3;
      p.weapons[k] = Math.min(2, maxLv);
      if (p[k] && typeof p[k].setLevel === 'function') p[k].setLevel(p.weapons[k]);
    }
    p.items = ['bloodpact', 'moonmirror'];
    p.freeReroll = 2;
  }
  if (opts.loadout && p) {
    for (const [k, lv] of Object.entries(opts.loadout)) {
      if (!(k in p.weapons)) continue;
      p.weapons[k] = lv; if (p[k] && p[k].setLevel) p[k].setLevel(lv);
    }
  }
  g.__vfx = { steps: 0, picks: 0 };
  return { mode: g.mode && g.mode.id, style: g.mapGen && g.mapGen.map && g.mapGen.map.styleId, biome: (g.boss && g.boss.type), players: g.players.length };
};
window.__vfxRun = (opts = {}) => {
  const g = window.__game, u = window.__u2bot, p = g.players[0], DT = 1 / 30;
  const maxSteps = opts.maxSteps || 6000, until = opts.until || 0, stopBossActive = !!opts.stopBossActive;
  let steps = 0, err = null;
  try {
    for (; steps < maxSteps; steps++) {
      if (g.finished) break;
      if (stopBossActive && g.boss && g.boss.active && ['telegraph','recover','strike'].includes(g.boss.state)) break;
      if (until && g.director.time >= until) break;
      if (g.levelup && g.levelup.active) {
        const ok = u.pickChoice(g);
        g.__vfx.picks++;
        if (!ok) break;
        continue;
      }
      for (const q of g.players) if (!q.wreck && q.ship.hp > 0) u.steer(g, q);
      g.update(DT);
      if (opts.untilBossPhase2 && g.boss && g.boss.active && (g.boss.tide || g.boss.phase === 2) && !g.boss.killed) break;
    }
  } catch (e) { err = String((e && e.stack) || e); }
  return { steps, err, t: +(g.director ? g.director.time : 0).toFixed(2), finished: !!g.finished, kills: g.director ? g.director.totalKills : 0,
    boss: g.boss ? { type: g.boss.type, name: g.boss.def && g.boss.def.name, active: !!g.boss.active, state: g.boss.state, phase: g.boss.phase, tide: !!g.boss.tide, enraged: !!g.boss.enraged, hp: Math.round(g.boss.hp), maxHp: Math.round(g.boss.maxHp), move: g.boss.attack, hasP1: !!(g.images && g.images.get('p24Boss_' + g.boss.type)), hasP2: !!(g.images && g.images.get('p24Boss_' + g.boss.type + '_p2')) } : null,
    hp: p ? Math.round(p.ship.hp) : null, maxHp: p ? Math.round(p.ship.maxHp) : null,
    pickCount: g.__vfx.picks };
};
window.__vfxBossStage = (phase) => {
  const g = window.__game, b = g.boss, p = g.players[0];
  if (!b) return false;
  if (phase === 2) { b.hp = Math.min(b.hp, b.maxHp * 0.32); }
  if (g.hud) { g.hud.intro = null; g.hud.hideBanner = true; g.hud._cine = null; g.hud.bossIntro = null; }
  // 镜头回到 Boss 与玩家之间，去掉过场遮罩/遮幅，保留真实 Boss 战斗状态与 HUD
  g._cine = null; g.fade = 0; g.slowmo = 0; g.hitstop = 0; g._bossTrans = null; g._bossIntroWas = false;
  const cam = g.camera;
  if (p && p.ship) { cam.x = p.ship.x - cam.viewW / 2 + (b.x - p.ship.x) * 0.35; cam.y = p.ship.y - cam.viewH / 2 + (b.y - p.ship.y) * 0.35; }
  cam._clamp && cam._clamp(); cam.shake = 0; cam.kickX = 0; cam.kickY = 0;
  g.running = false; g.render(); g.render();
  return { t: +g.director.time.toFixed(2), state: b.state, phase: b.phase, tide: !!b.tide, hp: Math.round(b.hp), maxHp: Math.round(b.maxHp), move: b.attack };
};
window.__vfxShotStage = () => {
  const g = window.__game, p = g.players[0], s = p.ship;
  if (g.hud) { g.hud.intro = null; g.hud.hideBanner = true; g.hud._cine = null; }
  g._cine = null; g.fade = 0; g.director.time = Math.max(g.director.time, 30);
  if (g._openingCard) g._openingCard = false;
  const cam = g.camera; cam.x = s.x - cam.viewW / 2; cam.y = s.y - cam.viewH / 2; cam._clamp && cam._clamp(); cam.shake = 0;
  g.running = false; g.render(); g.render();
  return { t: +g.director.time.toFixed(2), weapons: Object.fromEntries(Object.entries(p.weapons).filter(([, v]) => v > 0)) };
};
window.__vfxSweep = () => {
  const g = window.__game, p = g.players[0], s = p.ship, V = g.vfx, cfg = window.__vfxCfg;
  const out = { evoKinds: 0, evoProfiles: [], errors: [] };
  if (g.hud) { g.hud.intro = null; g.hud.hideBanner = true; g.hud._cine = null; }
  g._cine = null; g._openingCard = false; g.fade = 0; g.running = false;
  const cam = g.camera; cam.x = s.x - cam.viewW / 2; cam.y = s.y - cam.viewH / 2; cam._clamp && cam._clamp(); cam.shake = 0;
  const kinds = Array.from(new Set(Object.values(cfg.WEAPON_SRC || {})));
  V.autoQuality = false;
  V.clear(); if (g.fx && g.fx.clear) g.fx.clear();
  // 手动补测战斗循环里低频/未触发的公开 FX 入口（直接调用，不计入战斗统计）
  const direct = {};
  const call = (name, fn) => { try { fn(); direct[name] = (direct[name] || 0) + 1; } catch (e) { out.errors.push(name + ':' + String(e)); } };
  call('miss', () => V.miss(s.x + 160, s.y - 60));
  call('netSnag', () => V.netSnag(s.x - 150, s.y + 30, true, 2));
  call('tetherSlam', () => V.tetherSlam(s.x + 120, s.y + 70, true, true));
  call('sink', () => V.sink(s.x - 190, s.y - 110, 0.4, 0.8));
  call('boom', () => V.boom(s.x + 200, s.y + 50, 0.8, 'mine'));
  call('zap', () => V.zap(s.x - 90, s.y - 130, 'electric'));
  call('shock', () => V.shock(s.x, s.y, 150, '#cfe9e3', 0.45));
  call('shipImpact', () => V.shipImpact(s.x + 40, s.y - 30, 0.6, 0.8));
  out.directCalls = direct;
  let i = 0;
  for (const k of kinds) for (const variant of ['base', 'branch']) {
    try {
      const pr = cfg.evolveProfile(k, variant);
      V.evolveBurst(s.x + (i % 5 - 2) * 44, s.y + (Math.floor(i / 5) % 3 - 1) * 34, pr && pr.impact ? pr.impact : '#e8f6f4');
      V.evolveSignature(k, s.x + (i % 5 - 2) * 44, s.y + (Math.floor(i / 5) % 3 - 1) * 34, variant);
      out.evoProfiles.push(k + ':' + variant);
    } catch (e) { out.errors.push(k + ':' + String(e)); }
    i++;
  }
  const evoEntries = (cfg.EVOLUTIONS || []).map((e) => ({ name: e.name, cardId: e.cardId, weapon: e.weapon, passive: e.passive }) );
  out.evoKinds = kinds.length; out.evolutionsCount = evoEntries.length;
  V.update(0.12); if (g.fx && g.fx.update) g.fx.update(0.12);
  g.render(); g.render();
  out.particles = V.parts ? V.parts.filter((q) => q.t > 0).length : null; out.live = V._live;
  return out;
};
window.__vfxCameraAndLow = () => {
  const g = window.__game, V = g.vfx, cam = g.camera, out = {};
  cam.shakeScale = 1; cam.shake = 0; cam.kickX = 0; cam.kickY = 0; cam.punchK = 0;
  cam.addShake(999); out.shakeCap = +cam.shake.toFixed(2);
  cam.addKick(1, 0, 999); out.kickCap = +Math.hypot(cam.kickX, cam.kickY).toFixed(2);
  cam.punch(99); out.punchCap = +cam.punchK.toFixed(3);
  cam._clamp(); out.camClamped = cam.x >= 0 && cam.y >= 0 && cam.x <= (g.mapGen ? g.mapGen.map.width : 99999) && cam.y <= (g.mapGen ? g.mapGen.map.height : 99999);
  cam.setShakeScale(0); cam.addShake(100); cam.punch(1); out.shakeOffZero = cam.shake === 0 && cam.punchK === 0;
  cam.setShakeScale(1); cam.shake = 0; cam.punchK = 0; cam.kickX = 0; cam.kickY = 0;
  // 质量档粒子预算对比
  const p = g.players[0], s = p.ship;
  V.autoQuality = false;
  const nLive = () => V.parts.filter((q) => q.t > 0).length;
  V.setQuality(2); V.clear(); V.evolveSignature('cannon', s.x, s.y, 'base'); const hq = nLive();
  V.setQuality(0); V.clear(); V.evolveSignature('cannon', s.x, s.y, 'base'); const lq = nLive();
  out.particlesHigh = hq; out.particlesLow = lq; out.lowReduced = hq > lq && lq > 0; out.qualityAfter = V.quality; out.qMul = V.qMul; out.cap = V.cap;
  // 低配推进 4 秒（无异常、可操作）
  V.clear(); let err = null;
  try { const u = window.__u2bot; for (let i = 0; i < 120; i++) { if (g.levelup && g.levelup.active) u.pickChoice(g); u.steer(g, p); g.update(1 / 30); } } catch (e) { err = String(e); }
  out.lowRunErr = err; out.lowRunT = +(g.director.time || 0).toFixed(2); out.lowFinished = !!g.finished;
  g.running = false; if (g.hud) { g.hud.intro = null; g.hud.hideBanner = true; } cam.x = p.ship.x - cam.viewW / 2; cam.y = p.ship.y - cam.viewH / 2; cam._clamp && cam._clamp(); cam.shake = 0; g.render(); g.render();
  return out;
};
"""
JS = JS.replace('__SNIP__', json.dumps(SNIP))

def new_page(browser, tag):
    ctx = browser.new_context(viewport={'width': 1280, 'height': 720}, device_scale_factor=1, has_touch=True)
    page = ctx.new_page(); page.add_init_script(R.PRNG_JS)
    errs = []
    page.on('pageerror', lambda e: errs.append('pageerror: ' + str(e)))
    page.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
    page.goto(f'{BASE}/preview.html?seed={tag}&tlm=off', wait_until='load')
    page.wait_for_function('window.__game && window.__game._worldReady', timeout=120000)
    page.add_script_tag(content=JS)
    page.evaluate('window.__vfxReady')
    page.evaluate('window.__vfxInstrument()')
    page.add_style_tag(content='#__err{display:none!important}')
    return ctx, page, errs

def main():
    data = {'generatedAt': time.strftime('%Y-%m-%d %H:%M:%S'), 'combat': {}, 'evolutions': {}, 'maps': [], 'camera': {}, 'errors': []}
    t0 = time.time()
    with sync_playwright() as pw:
        b = R.launch(pw)
        # 1) 全武器战斗覆盖 + 实机截图
        ctx, page, errs = new_page(b, 'vfxcombat')
        meta = page.evaluate("(o)=>window.__vfxLaunch(o)", {'modeId': 'solo', 'region': 'lagoon', 'seed': 'u2-vfx-combat', 'allWeapons': True})
        r1 = page.evaluate("(o)=>window.__vfxRun(o)", {'until': 28})
        st = page.evaluate('window.__vfxShotStage()'); page.wait_for_timeout(100); R.capture(page, SHOTS / 'u2_vfx_combat_1280x720.png')
        r2 = page.evaluate("(o)=>window.__vfxRun(o)", {'until': 72})
        counts = page.evaluate('window.__vfxCounts')
        sweep = page.evaluate('window.__vfxSweep()'); page.wait_for_timeout(100); R.capture(page, SHOTS / 'u2_vfx_evolutions_1280x720.png')
        camlow = page.evaluate('window.__vfxCameraAndLow()'); page.wait_for_timeout(100); R.capture(page, SHOTS / 'u2_vfx_low_1280x720.png')
        args = page.evaluate('window.__vfxArgs'); data['combat'] = {'meta': meta, 'run': r2, 'stage': st, 'vfxCallCounts': counts, 'methodsHit': sorted(counts.keys()), 'methodsHitCount': len(counts.keys()), 'args': args, 'evolutionsCount': sweep.get('evolutionsCount'), 'evoParticles': sweep.get('particles'), 'directCalls': sweep.get('directCalls'), 'evoSweepErrors': sweep.get('errors')}
        data['evolutions'] = sweep; data['camera'] = camlow; data['errors'] += errs
        print('COMBAT methods', len(counts), 'calls', sum(counts.values()), 'evoProfs', sweep['evoProfiles'] and len(sweep['evoProfiles']), 'errs', errs[:2])
        ctx.close()

        # 2) 五海域地标 + 五 Boss p1/p2 实机截图（每图新页）
        for style, region in [('lagoon','lagoon'), ('strait','strait'), ('abyss','abyss'), ('vortex','vortex'), ('isles','isles')]:
            ctx, page, errs = new_page(b, 'vfxmap' + style)
            meta = page.evaluate("(o)=>window.__vfxLaunch(o)", {'modeId': 'solo', 'region': style, 'seed': 'u2-map-' + style, 'loadout': {'broadside': 3, 'sail': 1, 'frostlance': 2, 'compass': 1, 'lantern': 1}})
            # 30s：海图内景/地标；避开开局提示
            m1 = page.evaluate("(o)=>window.__vfxRun(o)", {'until': 32})
            s1 = page.evaluate('window.__vfxShotStage()'); page.wait_for_timeout(120); R.capture(page, SHOTS / f'u2_map_{style}_1280x720.png')
            # 跑向 Boss 出现
            r1 = page.evaluate("(o)=>window.__vfxRun(o)", {'stopBossActive': True, 'maxSteps': 9500})
            b1 = page.evaluate("()=>window.__vfxBossStage(1)"); page.wait_for_timeout(120); R.capture(page, SHOTS / f'u2_boss_{style}_p1_1280x720.png')
            # 逼入二阶段（将 Boss 血量压到 50% 阈值线内侧，走真实 _enrage/立绘切换路径）
            page.evaluate("()=>{const g=window.__game,b=g.boss; if(b) b.hp=Math.min(b.hp,b.maxHp*0.5);}")
            r2 = page.evaluate("(o)=>window.__vfxRun(o)", {'untilBossPhase2': True, 'maxSteps': 500})
            b2 = page.evaluate("()=>window.__vfxBossStage(2)"); page.wait_for_timeout(120); R.capture(page, SHOTS / f'u2_boss_{style}_p2_1280x720.png')
            rec = {'style': style, 'meta': meta, 'landmarkShot': {'t': s1.get('t')}, 'bossP1': b1, 'bossP2': b2, 'runInfo': {k: r1.get(k) for k in ['t','finished','err']}, 'hasP1Img': b2.get('hasP1') if isinstance(b2, dict) else None, 'p2Run': {k: r2.get(k) for k in ['steps','t','finished','err']}, 'hpSeededToPhase2': True}
            data['maps'].append(rec); data['errors'] += errs
            print('MAP', style, 'bossP1', b1, 'bossP2', b2, 'errs', len(errs))
            ctx.close(); b.close() if False else None
        b.close()
    data['elapsedSec'] = round(time.time() - t0, 1)
    (OUT / 'vfx_probe.json').write_text(json.dumps(data, ensure_ascii=False, indent=2))
    print('WROTE', OUT / 'vfx_probe.json', 'elapsed', data['elapsedSec'], 'errors', len(data['errors']))
    if data['errors']: print(data['errors'][:4])

if __name__ == '__main__':
    main()
