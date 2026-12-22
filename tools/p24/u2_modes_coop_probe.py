#!/usr/bin/env python3
# P24-28 双人同屏 + 七模式真实 preview 自动会话 / 归属 / 救援 / 录屏截图
import json, pathlib, sys, re, time
HERE = pathlib.Path(__file__).resolve(); ROOT = HERE.parents[2]; sys.path.insert(0, str(ROOT / 'tools' / 'ui_snapshots')); import run as R
from playwright.sync_api import sync_playwright
BASE = 'http://127.0.0.1:8125'; OUT = ROOT / 'docs' / 'P24' / 'u2'; SHOTS = OUT / 'shots'
OUT.mkdir(parents=True, exist_ok=True)
h = (ROOT / 'tools' / 'p24' / 'evidence_harness.html').read_text()
SNIP = h[h.index('const PREF = {'):h.index('let game = null;')]

BOT_JS = r"""
const BOT_JS = __SNIP__;
async function installBot() {
  if (window.__u2bot) return true;
  const { CONFIG } = await import('/js/config.js');
  const { WEAPON_ORDER, EVOLUTIONS } = await import('/js/codexdata.js');
  const fn = new Function('CONFIG', 'WEAPON_ORDER', 'EVOLUTIONS', BOT_JS + '; return { pickChoice, steer };');
  window.__u2bot = fn(CONFIG, WEAPON_ORDER, EVOLUTIONS);
  return true;
}
window.__installU2Bot = installBot;
window.__launchU2 = (opts) => {
  const g = window.__game;
  if (g.scene !== 'menu') { try { g._toMenu(); } catch (e) {} }
  g._menuTrans = null; g.fade = 0; g.menu._closeModals();
  g.menu.showCodex = false; g.menu.showPrep = false; g.menu.showLegal = null;
  const modeId = opts.modeId || 'solo';
  const mi = g.menu.modes.findIndex((m) => m.id === modeId);
  g.menu.selectedMode = mi >= 0 ? mi : 0;
  const si = g.menu.ships.findIndex((s) => s.id === (opts.ship || 'sail'));
  g.menu.selectedShip = si >= 0 ? si : 0;
  const region = opts.region || 'lagoon';
  g._worldRegion = region; g._worldStyle = region; g._worldTide = opts.tide | 0; g._worldQuick = true;
  g.seed = String(opts.seed || 'u2'); g._worldReady = false; g._bake = null;
  window.__seedRandom && window.__seedRandom(0xA11CE);
  g.startRun();
  for (let i = 0; i < 600 && g._pendingStart; i++) g._pumpBake(50);
  if (g._pendingStart) { g._pendingStart = false; g._startRunNow(); }
  g.running = false; g.fade = 0; g.slowmo = 0; g.hitstop = 0; g._menuTrans = null;
  g.sound.update = () => {}; g.sound.play = () => {}; g.sound.setTheme = () => {};
  g.hud.update = () => {}; g.fx.update = () => {}; g.seaLife.update = () => {};
  g._updateWakes = () => {}; g._updateUltRings = () => {};
  if (g.telemetry) { g.telemetry.event = () => {}; g.telemetry.flush = () => {}; }
  g.__u2 = { events: [], picks: [], stalls: 0 };
  g.__engage = 2; window.__verifyDash = true;
  if (g.players) for (const q of g.players) q.ship.invincible = 0;
  const p0 = g.players[0];
  const meta = {
    modeId: (g.mode && g.mode.id) || null, modeName: (g.mode && g.mode.name) || null,
    players: g.players.length, mapStyle: (g.mapGen && g.mapGen.map && g.mapGen.map.styleId) || null,
    bossType: g.boss && g.boss.type, bossName: g.boss && g.boss.def && g.boss.def.name,
    b1: g._b1 ? (g._b1.id || 'boss_rush') : null,
    challenge: g._llChallenge ? g._llChallenge.key : null,
    endless: (g.mode && g.mode.id) === 'endless', noItems: !!g._llNoItems,
    itemNodes: (g.itemNodes || []).length,
    hp0: p0 ? +(p0.ship.hp / p0.ship.maxHp).toFixed(3) : null,
    picksReqInit: g.levelup ? g.levelup.picksRequired : null,
  };
  return meta;
};
window.__runU2Bot = (opts = {}) => {
  const g = window.__game, u = window.__u2bot;
  const DT = 1 / 30, MAX = opts.maxSteps || 9000, stopAt = opts.stopAt || 0;
  const log = g.__u2 || (g.__u2 = { events: [], picks: [], stalls: 0 });
  let steps = 0, error = null, stalledPicks = 0;
  try {
    for (; steps < MAX; steps++) {
      if (stopAt && g.director && g.director.time >= stopAt) break;
      if (g.finished) break;
      if (g.levelup && g.levelup.active) {
        const who = g.levelup.playerId, kind = g.levelup.kind, n = (g.levelup.choices || []).length;
        const t = +(g.director ? g.director.time : 0).toFixed(2);
        const ok = u.pickChoice(g);
        log.picks.push({ t, who, kind, n, ok, stillActive: !!(g.levelup && g.levelup.active) });
        if (!ok) { stalledPicks++; break; }
        continue;
      }
      if (g._b1 && g._b1.id === 'boss_rush' && g.boss && g.boss.active) {
        const b = g.boss, q = g.players[0], s = q.ship;
        if (s && !q.wreck) {
          const dx = b.x - s.x, dy = b.y - s.y, d = Math.hypot(dx, dy) || 1;
          let ax = dx / d, ay = dy / d;
          if (d < 80) { ax = -ax; ay = -ay; }
          else { const tang = Math.atan2(dy, dx) + Math.PI / 2; ax = ax * 0.7 + Math.cos(tang) * 0.5; ay = ay * 0.7 + Math.sin(tang) * 0.5; }
          const n = Math.hypot(ax, ay) || 1;
          g.input.channels[q.id] = { active: true, dx: ax / n, dy: ay / n, mag: 1 };
          if (q.actions && q.actions.dashCd <= 0 && b.state === 'strike') g._tryDash(q);
          if (q.skill && q.skill.cd <= 0) g._castSkill(q);
        }
      } else {
        for (const q of g.players) if (!q.wreck && q.ship.hp > 0) u.steer(g, q);
      }
      g.update(DT);
    }
  } catch (e) { error = String((e && e.stack) || e); }
  const p0 = g.players[0], p1 = g.players[1];
  const wp = (q) => { const o = {}; for (const k in (q.weapons || {})) if (q.weapons[k] > 0) o[k] = q.weapons[k]; return o; };
  const ev = g._pending && g._pending.evos ? g._pending.evos : ((g.result && g.result.stats && g.result.stats.evos) || []);
  return {
    steps, error, stalledPicks, t: +(g.director ? g.director.time : 0).toFixed(2),
    finished: !!g.finished,
    win: !!(g._pending ? g._pending.win : (g.result && g.result.win)),
    cause: (g._pending && g._pending.causeKey) || null,
    kills: g.director ? g.director.totalKills : 0,
    level0: p0 ? p0.level : null, level1: p1 ? p1.level : null,
    picks: log.picks.length, pickBy: [log.picks.filter((x) => x.who === 0).length, log.picks.filter((x) => x.who === 1).length],
    pickSample: log.picks.slice(0, 10),
    weapons0: p0 ? wp(p0) : null, weapons1: p1 ? wp(p1) : null,
    items0: p0 ? p0.items.slice() : null, items1: p1 ? p1.items.slice() : null,
    wrecks: [!!(p0 && p0.wreck), !!(p1 && p1.wreck)],
    rope: g.mode && g.mode.id === 'coop' ? +(g.mode.ropeDistance || 0).toFixed(1) : null,
    evos: ev,
    modeId: (g.mode && g.mode.id) || null,
    b1: g._b1 ? { id: g._b1.id, cleared: g._b1.cleared, round: g._b1.round, win: g._b1.win, day: g._b1.day } : null,
    endlessStage: g._llEndless ? g._llEndless.stage : null,
    endlessMod: g.mode && g.mode.mod ? g.mode.mod.name : (g._llEndless && g._llEndless.stage > 0 ? (g.mode && g.mode._lastStage) : null),
    challenge: g._llChallenge ? g._llChallenge.key : null,
    itemNodes: (g.itemNodes || []).length,
    bossActive: !!(g.boss && g.boss.active), bossDone: !!(g.boss && g.boss.done), bossType: g.boss && g.boss.type,
    resultTime: g.result && g.result.stats ? +(g.result.stats.time || 0).toFixed(1) : null,
    resultScore: g.result && g.result.stats ? g.result.stats.score : null,
  };
};
window.__u2CoopRescue = () => {
  const g = window.__game, m = g.mode, a = g.players[0], b = g.players[1];
  if (!m || m.id !== 'coop') return { ok: false, why: 'not coop' };
  const out = {};
  // 1) 绳索：拉远 > ropeLength，调用 beforeUpdate，速度倍率与拉力
  a.ship.x = 500; a.ship.y = 500; b.ship.x = 500 + 520; b.ship.y = 500;
  a.ship.vx = 0; a.ship.vy = 0; b.ship.vx = 0; b.ship.vy = 0; a.wreck = false; b.wreck = false; a.ship.hp = a.ship.maxHp; b.ship.hp = b.ship.maxHp;
  m.beforeUpdate(1 / 30, g);
  out.rope = { dist: +m.ropeDistance.toFixed(1), speedA: +a.speedMul.toFixed(2), speedB: +b.speedMul.toFixed(2), vAx: +a.ship.vx.toFixed(2), vBx: +b.ship.vx.toFixed(2), pulledTogether: a.ship.vx > 0 && b.ship.vx < 0 };
  // 2) 救援：P2 船体归零 → wreck；靠近 P1 按住动作键完成救援
  b.ship.hp = 0; b.wreck = false; b.rescueProgress = 0;
  m.beforeUpdate(1 / 30, g);
  out.wreckSet = { wreck: b.wreck, prog: b.rescueProgress };
  a.ship.x = 600; a.ship.y = 500; b.ship.x = 640; b.ship.y = 500;
  g.input.actionHeld = g.input.actionHeld || {}; g.input.actionHeld[0] = true;
  let ticks = 0, sawProgress = 0;
  for (let i = 0; i < 260 && b.wreck; i++) { m.beforeUpdate(1 / 30, g); ticks++; sawProgress = Math.max(sawProgress, b.rescueProgress); }
  g.input.actionHeld[0] = false;
  out.rescue = { ticks, rescued: !b.wreck, hp: +b.ship.hp.toFixed(1), maxHp: b.ship.maxHp, hpPct: +(b.ship.hp / b.ship.maxHp).toFixed(2), sawProgress: +sawProgress.toFixed(2), event: (g.events || []).some((e) => e.type === 'rescue') };
  // 3) 双人同死：均 wreck 时不复活，isDefeated=true
  a.wreck = true; b.wreck = true;
  out.defeatedBoth = m.isDefeated(g);
  a.wreck = false; b.wreck = false; a.ship.hp = a.ship.maxHp * 0.8; b.ship.hp = b.ship.maxHp * 0.8; a.ship.x = 600; b.ship.x = 680;
  return { ok: true, ...out };
};
window.__u2CoopContent = () => {
  const g = window.__game, a = g.players[0], b = g.players[1];
  if (!a || !b) return { ok: false };
  a.weapons.frostlance = 2; a.frostlance && a.frostlance.setLevel && a.frostlance.setLevel(2);
  b.weapons.tidestele = 2; b.tidestele && b.tidestele.setLevel && b.tidestele.setLevel(2);
  a.items = ['moonmirror']; b.items = ['bloodpact'];
  const hpA0 = a.ship.hp, hpB0 = b.ship.hp;
  const wA0 = (a.frostlance && a.frostlance.dmgMul) || 1, wB0 = (b.tidestele && b.tidestele.dmgMul) || 1;
  let used = null;
  try { used = g._useItem(b, 0); } catch (e) { used = String(e); }
  const out = {
    owned: {
      frostlance: { p1: a.weapons.frostlance, p2: b.weapons.frostlance, p1Lv: a.frostlance && a.frostlance.level, p2Lv: b.frostlance && b.frostlance.level },
      tidestele: { p1: a.weapons.tidestele, p2: b.weapons.tidestele, p1Lv: a.tidestele && a.tidestele.level, p2Lv: b.tidestele && b.tidestele.level },
      items: { p1: a.items.slice(), p2: b.items.slice() },
    },
    bloodpactUse: { used, p2HpBefore: hpB0, p2HpAfter: +b.ship.hp.toFixed(1), p1HpBefore: hpA0, p1HpAfter: +a.ship.hp.toFixed(1), p2WpDmgMul: +(((b.tidestele && b.tidestele.dmgMul) || 1)).toFixed(2), p1WpDmgMul: +(((a.frostlance && a.frostlance.dmgMul) || 1)).toFixed(2), p2DmgMulBefore: +wB0.toFixed(2), p1DmgMulBefore: +wA0.toFixed(2), p2Buff: !!(b.buffs && b.buffs.bloodpact > 0), p1Buff: !!(a.buffs && a.buffs.bloodpact > 0), p2Active: !!b.bloodpactActive, p1Active: !!a.bloodpactActive },
    isolatedOk: a.weapons.tidestele === 0 && b.weapons.frostlance === 0 && b.items.length === 0 && a.ship.hp === hpA0 && b.ship.hp < hpB0 && !!(b.buffs && b.buffs.bloodpact > 0) && !(a.buffs && a.buffs.bloodpact > 0) && !!b.bloodpactActive && !a.bloodpactActive && ((b.tidestele && b.tidestele.dmgMul) || 1) > wB0 * 1.2 && Math.abs((((a.frostlance && a.frostlance.dmgMul) || 1)) - wA0) < 0.001,
    moonmirrorOwned: a.items[0] === 'moonmirror',
  };
  return { ok: true, ...out };
};
window.__u2CoopLevelup = () => {
  const g = window.__game, u = window.__u2bot, a = g.players[0], b = g.players[1];
  if (g.levelup && g.levelup.active) g.levelup._hardClose();
  a.pendingLevels = 1; b.pendingLevels = 1; g._pendingLevels = 2;
  g._openChoices(b);
  if (g.levelup) { g.levelup.gate = 0; g.levelup.time = 2; }
  const first = { active: !!(g.levelup && g.levelup.active), who: g.levelup && g.levelup.playerId, n: g.levelup && g.levelup.choices ? g.levelup.choices.length : 0, picksRequired: g.levelup && g.levelup.picksRequired, picksLeft: g.levelup && g.levelup.picksLeft };
  g.running = false; g.render(); g.render();
  const ok1 = u.pickChoice(g);
  const mid = { active: !!(g.levelup && g.levelup.active), who: g.levelup && g.levelup.playerId, aPend: a.pendingLevels, bPend: b.pendingLevels };
  if (g.levelup && g.levelup.active) { g.levelup.gate = 0; }
  const ok2 = g.levelup && g.levelup.active ? u.pickChoice(g) : false;
  const last = { active: !!(g.levelup && g.levelup.active), aPend: a.pendingLevels, bPend: b.pendingLevels, deadlock: !!(g.levelup && g.levelup.active) || (a.pendingLevels + b.pendingLevels > 0) };
  return { first, ok1, mid, ok2, last, noDeadlock: !last.deadlock && ok1 && ok2 };
};
"""
BOT_JS = BOT_JS.replace('__SNIP__', json.dumps(SNIP))

def new_page(browser, tag):
    ctx = browser.new_context(viewport={'width': 1280, 'height': 720}, device_scale_factor=1, has_touch=True)
    page = ctx.new_page(); page.add_init_script(R.PRNG_JS)
    errs = []
    page.on('pageerror', lambda e: errs.append('pageerror: ' + str(e)))
    page.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
    page.goto(f'{BASE}/preview.html?seed={tag}&tlm=off', wait_until='load')
    page.wait_for_function('window.__game && window.__game._worldReady', timeout=120000)
    page.add_script_tag(content=BOT_JS)
    page.evaluate('window.__installU2Bot()')
    page.add_style_tag(content='#hud,#__err{display:none!important}')
    return ctx, page, errs

def main():
    data = {'generatedAt': time.strftime('%Y-%m-%d %H:%M:%S'), 'modes': {}, 'coop': {}, 'errors': []}
    t0 = time.time()
    with sync_playwright() as pw:
        b = R.launch(pw)
        # ---------- 7 modes ----------
        ctx, page, errs = new_page(b, 'modes')
        mode_defs = [
            ('solo', 'lagoon', 'u2-mode-solo', 9000, 0),
            ('coop', 'lagoon', 'u2-mode-coop', 8000, 0),
            ('boss_rush', 'lagoon', 'u2-mode-bossrush', 20000, 0),
            ('daily_tide', 'lagoon', 'u2-mode-daily', 9000, 0),
            ('endless', 'lagoon', 'u2-mode-endless', 6500, 192),
            ('challenge:no_supply', 'lagoon', 'u2-mode-nosupply', 9000, 0),
            ('challenge:bare_hull', 'lagoon', 'u2-mode-barehull', 9000, 0),
        ]
        for mid, region, seed, max_steps, stop_at in mode_defs:
            meta = page.evaluate("(o)=>window.__launchU2(o)", {'modeId': mid, 'region': region, 'seed': seed})
            r = page.evaluate("(o)=>window.__runU2Bot(o)", {'maxSteps': max_steps, 'stopAt': stop_at})
            special = {}
            if mid == 'endless':
                special = page.evaluate("()=>{const g=window.__game; return {stage:g._llEndless&&g._llEndless.stage, mod:g.mode&&g.mode.mod?g.mode.mod.name:null, modId:g.mode&&g.mode.mod?g.mode.mod.id:null, t:+g.director.time.toFixed(1), finished:!!g.finished, bossType:g.boss&&g.boss.type};}")
                # 结束无尽样本（仅探针收尾，写入正常结算）
                page.evaluate("()=>{const g=window.__game; if(!g.finished){ try{g._finishRun(false);}catch(e){} } g.running=false;}")
                r['endless'] = special
            data['modes'][mid] = {'meta': meta, 'run': r}
            print('MODE', mid, 'mode', meta.get('modeId'), 'finite', r.get('finished'), 'win', r.get('win'), 't', r.get('t'), 'kills', r.get('kills'), 'picks', r.get('picks'), 'err', r.get('error'))
        data['errors'] += errs
        ctx.close()

        # ---------- coop: 3 sessions × 2 runs across 5 maps ----------
        coop_sessions = [
            ('S1', [('lagoon', 'u2-coop-s1a'), ('strait', 'u2-coop-s1b')]),
            ('S2', [('abyss', 'u2-coop-s2a'), ('vortex', 'u2-coop-s2b')]),
            ('S3', [('isles', 'u2-coop-s3a'), ('lagoon', 'u2-coop-s3b')]),
        ]
        for sid, runs in coop_sessions:
            ctx, page, errs = new_page(b, 'coop' + sid)
            srec = {'runs': [], 'checks': {}}
            # 归属与新内容状态表（每会话开头，干净一局）
            meta0 = page.evaluate("(o)=>window.__launchU2(o)", {'modeId': 'coop', 'region': 'lagoon', 'seed': sid + '-content'})
            content = page.evaluate('window.__u2CoopContent()')
            lu = page.evaluate('window.__u2CoopLevelup()')
            page.evaluate("()=>{const g=window.__game,m=g.menu; g.running=false; g._toMenu(); g._menuTrans=null; g.fade=0;}")
            srec['content'] = content; srec['levelup'] = lu
            for region, seed in runs:
                meta = page.evaluate("(o)=>window.__launchU2(o)", {'modeId': 'coop', 'region': region, 'seed': seed})
                r = page.evaluate("(o)=>window.__runU2Bot(o)", {'maxSteps': 8500})
                # 结算页真实数据
                res = page.evaluate("()=>{const g=window.__game,s=g.result&&g.result.stats; return s?{win:!!s.win, kills:s.kills, time:+(s.time||0).toFixed(1), score:s.score, evos:s.evos||[], relics:s.relics, players:(s.players||[]).length, coop:!!s.coop}:null;}")
                r['result'] = res; r['meta'] = meta
                srec['runs'].append(r)
                print('COOP', sid, region, 't', r.get('t'), 'fin', r.get('finished'), 'win', r.get('win'), 'kills', r.get('kills'), 'picks', r.get('pickBy'), 'wrecks', r.get('wrecks'), 'err', r.get('error'))
                page.evaluate("()=>{const g=window.__game,m=g.menu; g._toMenu(); g._menuTrans=null; g.fade=0;}")
            srec['checks'] = {
                'gamesCompleted': sum(1 for r in srec['runs'] if r.get('finished')),
                'twoPlayers': all((r.get('meta') or {}).get('players') == 2 for r in srec['runs']),
                'picksBoth': all(r.get('pickBy', [0, 0])[0] > 0 and r.get('pickBy', [0, 0])[1] > 0 for r in srec['runs']),
                'noDeadlock': all(r.get('stalledPicks', 0) == 0 and not r.get('error') for r in srec['runs']) and lu.get('noDeadlock', False),
                'contentIsolated': content.get('isolatedOk', False),
                'maps': [region for region, _ in runs],
            }
            data['coop'][sid] = srec
            data['errors'] += errs
            ctx.close()

        # ---------- coop UI screenshots + rescue ----------
        ctx, page, errs = new_page(b, 'coopshots')
        page.evaluate("()=>document.querySelectorAll('style').forEach(s=>{if(s.textContent.includes('#hud,#__err')) s.remove();})")
        page.evaluate("(o)=>window.__launchU2(o)", {'modeId': 'coop', 'region': 'lagoon', 'seed': 'u2-coop-shot'})
        # 跑一小段到 18s 附近做 2P HUD
        page.evaluate("()=>window.__runU2Bot({maxSteps:600,stopAt:18})")
        page.evaluate("()=>{const g=window.__game; g.running=false; g.fade=0; g.slowmo=0; g.hitstop=0; if(g.hud){g.hud.intro=null;g.hud.hideBanner=true;g.hud._cine=null;} g.render(); g.render();}")
        page.wait_for_timeout(120); R.capture(page, SHOTS / 'u2_coop_hud_1280x720.png')
        # 绳索/救援/同死 + 截图
        rescue = page.evaluate('window.__u2CoopRescue()')
        page.evaluate("()=>{const g=window.__game,a=g.players[0],b=g.players[1]; a.wreck=false;a.ship.hp=a.ship.maxHp*0.8; b.wreck=false;b.ship.hp=0;b.wreck=true;b.rescueProgress=1.65; b.ship.x=a.ship.x+62; b.ship.y=a.ship.y+10; g.input.actionHeld=g.input.actionHeld||{}; g.input.actionHeld[0]=true; g.mode.beforeUpdate(0.016,g); g.running=false; g.fade=0; if(g.hud){g.hud.intro=null;g.hud.hideBanner=true;} g.render(); g.render();}")
        page.wait_for_timeout(120); R.capture(page, SHOTS / 'u2_coop_rescue_1280x720.png')
        page.evaluate("()=>{const g=window.__game; g.input.actionHeld[0]=false; g.players[1].wreck=false; g.players[1].ship.hp=g.players[1].ship.maxHp*0.7;}")
        # 双人升级卡顺序不死锁 + 截图（P2 先选，再 P1）
        lu = page.evaluate('window.__u2CoopLevelup()')
        page.evaluate("()=>{const g=window.__game,u=window.__u2bot,a=g.players[0],b=g.players[1]; if(g.levelup&&g.levelup.active)g.levelup._hardClose(); a.pendingLevels=1;b.pendingLevels=1;g._pendingLevels=2; g._openChoices(b); if(g.levelup){g.levelup.gate=0;g.levelup.time=2;} g.running=false; g.fade=0; g.render(); g.render();}")
        page.wait_for_timeout(120); R.capture(page, SHOTS / 'u2_coop_levelup_1280x720.png')
        data['coop']['rescue'] = rescue; data['coop']['levelupShot'] = lu
        data['errors'] += errs
        ctx.close(); b.close()
    data['elapsedSec'] = round(time.time() - t0, 1)
    (OUT / 'modes_coop_probe.json').write_text(json.dumps(data, ensure_ascii=False, indent=2))
    print('WROTE', OUT / 'modes_coop_probe.json', 'elapsed', data['elapsedSec'], 'errors', len(data['errors']))
    if data['errors']: print(data['errors'][:5])

if __name__ == '__main__':
    main()
