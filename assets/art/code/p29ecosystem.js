// P29「旧 5 图专属生态」：给珊瑚礁湖 / 冰裂海峡 / 渔村浅滩 / 沉船墓场 / 深渊裂谷
// 各补 1 只海域专属精英 + 1 个可持续遇到的环境机关，不改主包 JS，不新增美术资源。
import { CONFIG } from '../../../js/config.js';
import { Game } from '../../../js/game.js';
import { FishSchool } from '../../../js/fish.js';
import { Ship } from '../../../js/ship.js';
import { ACHIEVEMENTS } from '../../../js/achievements.js';
import { P27_ELITE_DEFS } from './p27data.js';
import { P27_DEBUG } from './p27game.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const hyp = Math.hypot;
const rnd = (a = 1) => (Math.random() - 0.5) * 2 * a;

export const P29_ECO = {
  reef: {
    biome: 'reef', regionName: '珊瑚礁湖',
    elite: {
      id: 'p29CoralWarden', name: '礁冠喷贝', base: 'siphon', role: '珊瑚吸潮', color: '#ffc09a', hpMul: 3.2,
      ach: { id: 'p29_eco_reef', name: '珊瑚守门人', desc: '击败珊瑚礁湖的海域精英「礁冠喷贝」', hint: '在珊瑚礁湖击杀海域精英' },
    },
    env: { kind: 'spring', label: '珊瑚回春泉', tip: '停进青圈回船体', color: '#7fe6cf', r: 78, dur: 7.0, first: 13, cd: [23, 29] },
  },
  ice: {
    biome: 'ice', regionName: '冰裂海峡',
    elite: {
      id: 'p29IceStalker', name: '冰脊猎手', base: 'rammer', role: '冰裂冲锋', color: '#bfe8ff', hpMul: 3.0,
      ach: { id: 'p29_eco_ice', name: '破冰猎手', desc: '击败冰裂海峡的海域精英「冰脊猎手」', hint: '在冰裂海峡击杀海域精英' },
    },
    env: { kind: 'fissure', label: '冰裂喷流', tip: '裂圈亮起就横切离开', color: '#a8ecff', r: 82, warn: 1.25, burst: 0.45, first: 12, cd: [20, 26] },
  },
  village: {
    biome: 'village', regionName: '渔村浅滩',
    elite: {
      id: 'p29PyreEel', name: '渔火蛟', base: 'eel', role: '渔火电袭', color: '#ffb060', hpMul: 3.1,
      ach: { id: 'p29_eco_village', name: '渔火守夜', desc: '击败渔村浅滩的海域精英「渔火蛟」', hint: '在渔村浅滩击杀海域精英' },
    },
    env: { kind: 'net', label: '拦潮渔网', tip: '把敌鱼引进金圈，网内减速', color: '#f4d28a', r: 90, dur: 8.0, first: 13, cd: [23, 29] },
  },
  graveyard: {
    biome: 'graveyard', regionName: '沉船墓场',
    elite: {
      id: 'p29WreckShell', name: '沉船爆骸', base: 'puffer', role: '残骸殉爆', color: '#e0c890', hpMul: 3.3,
      ach: { id: 'p29_eco_graveyard', name: '墓场炮手', desc: '击败沉船墓场的海域精英「沉船爆骸」', hint: '在沉船墓场击杀海域精英' },
    },
    env: { kind: 'cannon', label: '沉船炮击', tip: '红圈锁定 1 秒后落弹', color: '#ffb080', r: 80, warn: 1.1, burst: 0.35, first: 12, cd: [20, 26] },
  },
  trench: {
    biome: 'trench', regionName: '深渊裂谷',
    elite: {
      id: 'p29TrenchLord', name: '裂谷潮主', base: 'herald', role: '群潮号令', color: '#c8b8ff', hpMul: 3.2,
      ach: { id: 'p29_eco_trench', name: '裂谷镇潮', desc: '击败深渊裂谷的海域精英「裂谷潮主」', hint: '在深渊裂谷击杀海域精英' },
    },
    env: { kind: 'maelstrom', label: '裂谷暗流', tip: '逆着涡心拉，别被吸进去', color: '#c8b8ff', r: 112, dur: 6.5, first: 13, cd: [22, 28] },
  },
};

const ACH_ICON = 'ach_boss_slayer';
const ECO_ELITE_BY_ID = {};
function registerContent() {
  for (const def of Object.values(P29_ECO)) {
    const e = def.elite;
    ECO_ELITE_BY_ID[e.id] = def;
    if (!P27_ELITE_DEFS[e.id]) P27_ELITE_DEFS[e.id] = { name: e.name, base: e.base, role: e.role, color: e.color, hpMul: e.hpMul, p29: true };
    if (!ACHIEVEMENTS.some((a) => a.id === e.ach.id)) {
      ACHIEVEMENTS.push({ id: e.ach.id, name: e.ach.name, desc: e.ach.desc, hint: e.ach.hint, img: ACH_ICON });
    }
  }
}

const STATES = new WeakMap();

function runKeyOf(g, fs) {
  return `${(g.runSerial | 0)}:${g._worldRegion || ''}:${(fs && fs.biome) || ''}`;
}

function getState(g, fs) {
  const key = runKeyOf(g, fs);
  let st = STATES.get(g);
  const ship = g && g.players && g.players[0] && g.players[0].ship;
  if (!st || st.key !== key) {
    st = {
      key, t: 0, eliteT: 20, envT: (P29_ECO[fs && fs.biome] && P29_ECO[fs.biome].env.first) || 13,
      env: null, flashes: [], seen: {}, eliteKills: 0, tracked: new Map(), shipRef: ship || null,
    };
    STATES.set(g, st);
  }
  return st;
}

function sfx(g, name) {
  try { g && g.sound && g.sound.play && g.sound.play(name); } catch (e) {  }
}

function banner(g, text, color = '#ffe0a0', long = false) {
  try { g && g.hud && g.hud.onEvent && g.hud.onEvent({ type: 'banner', text, color, long }); } catch (e) {  }
}

function unlockAch(g, def) {
  try {
    const arc = g && g.archive;
    if (!arc || !arc.data) return;
    arc.data.ach = arc.data.ach || {};
    if (arc.data.ach[def.id]) return;
    arc.data.ach[def.id] = 1;
    banner(g, `成就达成 · ${def.name}`, '#ffe0a0');
    sfx(g, 'p27_lamp');
    if (arc.save) arc.save();
  } catch (e) {  }
}

function hurtShip(g, ship, dmg, color = '#ff8060') {
  if (!ship || ship.hp <= 0 || (ship.invincible || 0) > 0) return;
  const d = Math.max(1, Math.round(dmg * (CONFIG.ship.dmgTaken || 1)));
  ship.hp = Math.max(0, ship.hp - d);
  ship.invincible = Math.max(ship.invincible || 0, 0.55);
  ship.hitFlash = 0.5;
  sfx(g, 'p27_hurt');
  try {
    const st = STATES.get(g);
    if (st) st.flashes.push({ x: ship.x, y: ship.y, r: 42, t: 0.28, max: 0.28, color });
  } catch (e) {  }
}

function mapSize(g) {
  const m = g && g.mapGen && g.mapGen.map;
  return { w: (m && m.width) || 2400, h: (m && m.height) || 1600 };
}

function placeNear(g, ship, minD, maxD) {
  const { w, h } = mapSize(g);
  const a = Math.random() * TAU;
  const d = minD + Math.random() * (maxD - minD);
  return { x: clamp(ship.x + Math.cos(a) * d, 60, w - 60), y: clamp(ship.y + Math.sin(a) * d, 60, h - 60) };
}

function placeAtShip(g, ship, lead = 0, jitter = 28) {
  const { w, h } = mapSize(g);
  return {
    x: clamp(ship.x + (ship.vx || 0) * lead + rnd(jitter), 50, w - 50),
    y: clamp(ship.y + (ship.vy || 0) * lead + rnd(jitter), 50, h - 50),
  };
}

function spawnEnv(g, def, ship, st) {
  const eDef = def.env;
  const c = eDef.color;
  if (eDef.kind === 'spring' || eDef.kind === 'net' || eDef.kind === 'maelstrom') {
    const p = placeNear(g, ship, 150, 300);
    const e = { kind: eDef.kind, x: p.x, y: p.y, r: eDef.r, color: c, label: eDef.label, tip: eDef.tip, phase: 'active', t: 0, dur: eDef.dur, tick: 0 };
    if (!st.seen['env:' + eDef.kind]) {
      st.seen['env:' + eDef.kind] = 1;
      banner(g, `海域生态 · ${eDef.label}出现：${eDef.tip}`, c, true);
    }
    return e;
  }
  const p = placeAtShip(g, ship, 0.28, 30);
  const e = { kind: eDef.kind, x: p.x, y: p.y, r: eDef.r, color: c, label: eDef.label, tip: eDef.tip, phase: 'warn', t: 0, warn: eDef.warn, burst: eDef.burst, dur: eDef.burst, tick: 0 };
  if (!st.seen['env:' + eDef.kind]) {
    st.seen['env:' + eDef.kind] = 1;
    banner(g, `海域生态 · ${eDef.label}出现：${eDef.tip}`, c, true);
  }
  return e;
}

function tickEnvObj(g, fs, ship, st, e, dt) {
  e.t += dt;
  if (e.phase === 'warn') {
    if (e.t >= e.warn) {
      e.phase = 'burst';
      e.t = 0;
      const d = hyp(ship.x - e.x, ship.y - e.y);
      if (d <= e.r + (ship.radius || 14)) {
        if (e.kind === 'fissure') {
          hurtShip(g, ship, 9, e.color);
          ship.p29SlowT = Math.max(ship.p29SlowT || 0, 2.4);
          st.flashes.push({ x: e.x, y: e.y, r: e.r, t: 0.45, max: 0.45, color: '#bfeeff' });
          sfx(g, 'p27_frost');
        } else if (e.kind === 'cannon') {
          hurtShip(g, ship, 8, e.color);
          st.flashes.push({ x: e.x, y: e.y, r: e.r * 0.9, t: 0.4, max: 0.4, color: '#ffb060' });
          sfx(g, 'p27_boom');
        }
      } else {
        st.flashes.push({ x: e.x, y: e.y, r: e.r * 0.5, t: 0.28, max: 0.28, color: e.color });
      }
    }
    return;
  }
  if (e.phase === 'burst') {
    if (e.t >= e.burst) e.phase = 'done';
    return;
  }
  if (e.phase !== 'active') return;
  const d = hyp(ship.x - e.x, ship.y - e.y);
  if (e.kind === 'spring') {
    if (d <= e.r + (ship.radius || 14) && ship.hp > 0 && ship.hp < ship.maxHp) {
      const before = ship.hp;
      ship.hp = Math.min(ship.maxHp, ship.hp + ship.maxHp * 0.026 * dt);
      e.used = true;
      e.healGlow = Math.max(e.healGlow || 0, 0.2);
    }
  } else if (e.kind === 'net') {
    const rr = e.r * e.r;
    for (const f of (fs.fishes || [])) {
      if (!f || f.dead || f.boss) continue;
      const dx = f.x - e.x, dy = f.y - e.y;
      if (dx * dx + dy * dy <= rr) f.slowT = Math.max(f.slowT || 0, 0.35);
    }
  } else if (e.kind === 'maelstrom') {
    if (d > 1) {
      const pull = 92 * dt;
      ship.vx = (ship.vx || 0) + (e.x - ship.x) / d * pull;
      ship.vy = (ship.vy || 0) + (e.y - ship.y) / d * pull;
    }
    e.tick -= dt;
    if (d < 30 && e.tick <= 0) {
      e.tick = 0.7;
      hurtShip(g, ship, 4, e.color);
    }
  }
  if (e.t >= e.dur) e.phase = 'done';
}

function tickElites(g, fs, ship, st, def, dt) {
  // 跟踪本局由 P29 生成的旧图精英，检测死亡并结算
  for (const f of (fs.fishes || [])) {
    if (f && f.p29EliteId === def.elite.id && !f._p29Tracked) {
      f._p29Tracked = 1;
      st.tracked.set(f, 1);
    }
  }
  for (const f of Array.from(st.tracked.keys())) {
    if (!f || f._p29Reward) { st.tracked.delete(f); continue; }
    const gone = f.dead || (f.hp != null && f.hp <= 0) || !(fs.fishes || []).includes(f);
    if (!gone) continue;
    f._p29Reward = 1;
    st.tracked.delete(f);
    st.eliteKills++;
    st.flashes.push({ x: f.x, y: f.y, r: 98, t: 0.75, max: 0.75, color: '#ffd98e' });
    banner(g, `精英击破 · ${def.elite.name}`, '#ffe0a0');
    sfx(g, 'p27_evo');
    if (ship && ship.hp > 0 && ship.hp < ship.maxHp) {
      ship.hp = Math.min(ship.maxHp, ship.hp + Math.round(ship.maxHp * 0.14));
      st.flashes.push({ x: ship.x, y: ship.y, r: 34, t: 0.3, max: 0.3, color: '#8fe6b0' });
    }
    unlockAch(g, def.elite.ach);
  }
}

function tickEco(g, fs, ship, dt) {
  const def = P29_ECO[fs && fs.biome];
  if (!def || !g || !ship) return;
  const st = getState(g, fs);
  st.shipRef = ship;
  st.t += dt;
  const bossOn = !!(g.boss && g.boss.active);
  tickElites(g, fs, ship, st, def, dt);

  // 精英：20 秒首次出现，之后每 24–30 秒若场上没有本图精英再召一只
  if (!bossOn && ship.hp > 0) {
    st.eliteT -= dt;
    if (st.eliteT <= 0) {
      const alive = (fs.fishes || []).some((f) => f && !f.dead && f.p29EliteId === def.elite.id);
      if (!alive) {
        st.eliteT = 24 + Math.random() * 6;
        const f = P27_DEBUG.spawnElite(g, def.elite.id);
        if (f) {
          f.p29EcoElite = 1;
          f.p29EliteId = def.elite.id;
          // P27 的旧图叠加层按未缩放的 viewW 坐标绘制，老图上会和实际鱼体错位；
          // 这里把精英所有权交给 P29（删掉 p27Elite），由 drawEco 用正确缩放坐标画圈与名牌。
          delete f.p27Elite;
          f.hp = Math.round(f.hp * 1.08);
          f.maxHp = f.hp;
        } else {
          st.eliteT = 6;
        }
      } else {
        st.eliteT = 4;
      }
    }
  }

  // 环境机关：同一时间只存在一个，触发后进入冷却
  if (st.env) {
    tickEnvObj(g, fs, ship, st, st.env, dt);
    if (st.env.phase === 'done') st.env = null;
  } else if (!bossOn && ship.hp > 0) {
    st.envT -= dt;
    if (st.envT <= 0) {
      st.envT = def.env.cd[0] + Math.random() * (def.env.cd[1] - def.env.cd[0]);
      st.env = spawnEnv(g, def, ship, st);
    }
  }
  // 闪光/爆点寿命
  for (let i = st.flashes.length - 1; i >= 0; i--) {
    const fl = st.flashes[i];
    fl.t -= dt;
    if (fl.t <= 0) st.flashes.splice(i, 1);
  }
}

// 旧图精英多为矢量鱼（siphon/rammer/herald 等），在原深海底色上偏暗；在原绘制前垫一层海域色微光，
// 让鱼体轮廓能看清（与 P24 有贴图敌鱼的“轮廓光”一致），不新增美术资源。
function drawEliteAuras(fs, ctx, cam) {
  if (!fs || !fs.fishes || !ctx || !cam) return;
  for (const f of fs.fishes) {
    if (!f || f.dead || !f.p29EliteId) continue;
    const edef = ECO_ELITE_BY_ID[f.p29EliteId];
    if (!edef) continue;
    const col = edef.elite.color || '#ffd8a0';
    const x = f.x - cam.x, y = f.y - cam.y;
    if (x < -80 || x > (cam.viewW || 2000) + 80 || y < -80 || y > (cam.viewH || 2000) + 80) continue;
    const r = (f.radius || 20) * 3.1;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    try {
      const gr = ctx.createRadialGradient(x, y, 1, x, y, r);
      gr.addColorStop(0, col);
      gr.addColorStop(0.52, col);
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = 0.72;
      ctx.fillStyle = gr;
      ctx.beginPath(); ctx.ellipse(x, y, r, r * 1.28, 0, 0, TAU); ctx.fill();
    } catch (e) {  }
    ctx.restore();
  }
}

function drawEco(g) {
  if (!g || g.scene !== 'game' || !g.ctx || !g.camera) return;
  const def = P29_ECO[g.fishSchool && g.fishSchool.biome];
  const st = STATES.get(g);
  if (!def || !st) return;
  const ctx = g.ctx; const cam = g.camera;
  // 老图世界层按 cam.viewW/viewH 逻辑尺寸绘制后再放大到整块画布（例如 1220 → 1440），
  // 叠加层如果仍用 x-cam.x 会和鱼体错位 ~1.18 倍；这里按实际画布比例还原坐标。
  const kx = (g.viewW && cam.viewW) ? g.viewW / cam.viewW : 1;
  const ky = (g.viewH && cam.viewH) ? g.viewH / cam.viewH : 1;
  const k = (kx + ky) / 2;
  const sx = (x) => (x - cam.x) * kx, sy = (y) => (y - cam.y) * ky;
  const t = st.t;
  ctx.save();
  // 本图 P29 精英的光圈与名牌（P27 原叠加层在旧图上坐标比例不一致，已转交 P29 绘制）
  for (const f of ((g.fishSchool && g.fishSchool.fishes) || [])) {
    if (!f || f.dead || !f.p29EliteId) continue;
    const edef = ECO_ELITE_BY_ID[f.p29EliteId];
    if (!edef) continue;
    const x = sx(f.x), y = sy(f.y);
    const r = (f.radius || 20) * k;
    const col = edef.elite.color || '#ffd8a0';
    ctx.save();
    ctx.strokeStyle = col; ctx.lineWidth = Math.max(1.8, 2.2 * k); ctx.globalAlpha = 0.86;
    ctx.beginPath(); ctx.arc(x, y, r + 11 * k + Math.sin(t * 4) * 2, 0, TAU); ctx.stroke();
    ctx.globalAlpha = 0.95; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    ctx.font = `600 ${Math.max(12, Math.round(12 * k))}px "Noto Serif SC", serif`;
    ctx.fillStyle = col; ctx.fillText(`精英 · ${edef.elite.name}`, x, y - (f.radius || 20) * k - 18 * k);
    ctx.restore();
  }
  const e = st.env;
  if (e) {
    const x = sx(e.x), y = sy(e.y);
    const warn = e.phase === 'warn';
    const total = warn ? e.warn : (e.phase === 'burst' ? e.burst : e.dur);
    const p = clamp(e.t / Math.max(0.01, total), 0, 1);
    const r = e.r * k;
    ctx.save();
    if (warn) {
      ctx.globalAlpha = 0.72 + Math.sin(t * 14) * 0.16;
      ctx.strokeStyle = e.color; ctx.lineWidth = Math.max(2, 2.4 * k); ctx.setLineDash([8 * k, 7 * k]);
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 0.38; ctx.lineWidth = Math.max(1.6, 2 * k);
      ctx.beginPath(); ctx.arc(x, y, r * (1 - p * 0.82), 0, TAU); ctx.stroke();
      ctx.globalAlpha = 0.10; ctx.fillStyle = e.color;
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
      if (e.kind === 'cannon') {
        ctx.globalAlpha = 0.55; ctx.strokeStyle = e.color; ctx.lineWidth = Math.max(1.4, 1.8 * k);
        for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.35; ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * (r - 10 * k), y + Math.sin(a) * (r - 10 * k)); ctx.lineTo(x + Math.cos(a) * (r + 8 * k), y + Math.sin(a) * (r + 8 * k)); ctx.stroke(); }
      }
    } else {
      const fade = e.phase === 'burst' ? (1 - p) : Math.min(1, (1 - p) * 2.4);
      ctx.globalAlpha = Math.max(0, fade);
      if (e.kind === 'spring') {
        const gr = ctx.createRadialGradient(x, y, 4, x, y, r);
        gr.addColorStop(0, 'rgba(127,230,207,0.28)'); gr.addColorStop(0.7, 'rgba(127,230,207,0.10)'); gr.addColorStop(1, 'rgba(127,230,207,0)');
        ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
        ctx.strokeStyle = e.color; ctx.lineWidth = Math.max(1.8, 2.2 * k);
        ctx.beginPath(); ctx.arc(x, y, r * (0.94 + Math.sin(t * 3) * 0.025), 0, TAU); ctx.stroke();
        ctx.globalAlpha *= 0.55; ctx.lineWidth = Math.max(1.2, 1.4 * k);
        ctx.beginPath(); ctx.arc(x, y, r * 0.62, 0, TAU); ctx.stroke();
        for (let i = 0; i < 5; i++) { const a = t * 0.8 + i * TAU / 5; ctx.beginPath(); ctx.arc(x + Math.cos(a) * r * 0.42, y + Math.sin(a) * r * 0.42, 2.6 * k, 0, TAU); ctx.fillStyle = e.color; ctx.fill(); }
      } else if (e.kind === 'net') {
        ctx.strokeStyle = e.color; ctx.lineWidth = Math.max(1.8, 2.2 * k);
        ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
        ctx.globalAlpha *= 0.55; ctx.lineWidth = Math.max(1.1, 1.2 * k);
        for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + 0.2; ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * 12 * k, y + Math.sin(a) * 12 * k); ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); ctx.stroke(); }
        ctx.beginPath(); ctx.arc(x, y, r * 0.56, 0, TAU); ctx.stroke();
      } else if (e.kind === 'maelstrom') {
        ctx.strokeStyle = e.color; ctx.lineWidth = Math.max(1.8, 2.2 * k);
        for (let i = 0; i < 3; i++) { const a0 = t * 1.8 + i * TAU / 3; ctx.globalAlpha = Math.max(0, fade) * (0.7 - i * 0.15); ctx.beginPath(); ctx.arc(x, y, r * (0.45 + i * 0.22), a0, a0 + 2.1); ctx.stroke(); }
        ctx.globalAlpha = Math.max(0, fade) * 0.22; ctx.fillStyle = e.color; ctx.beginPath(); ctx.arc(x, y, 24 * k, 0, TAU); ctx.fill();
      } else if (e.phase === 'burst') {
        const gr = ctx.createRadialGradient(x, y, 2, x, y, r * (0.55 + p * 0.5));
        gr.addColorStop(0, 'rgba(255,255,255,0.5)'); gr.addColorStop(0.55, 'rgba(255,180,120,0.25)'); gr.addColorStop(1, 'rgba(255,180,120,0)');
        ctx.fillStyle = e.kind === 'fissure' ? 'rgba(168,236,255,0.22)' : gr;
        ctx.beginPath(); ctx.arc(x, y, r * (0.55 + p * 0.5), 0, TAU); ctx.fill();
      }
    }
    ctx.globalAlpha = Math.min(1, 0.9);
    ctx.font = `600 ${Math.max(13, Math.round(13 * k))}px "Noto Serif SC", serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    ctx.fillStyle = e.color; ctx.fillText(`${e.label} · ${e.tip}`, x, y - r - 10 * k);
    ctx.restore();
  }
  // 精英击破 / 受击闪光
  for (const fl of st.flashes) {
    const p = 1 - fl.t / Math.max(0.01, fl.max);
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - p) * 0.85;
    ctx.strokeStyle = fl.color || '#ffd98e'; ctx.lineWidth = Math.max(2, 2.4 * k);
    ctx.beginPath(); ctx.arc(sx(fl.x), sy(fl.y), fl.r * k * (0.35 + p * 0.9), 0, TAU); ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

let installed = false;
export function installP29Ecosystem() {
  if (installed || FishSchool.prototype.__p29EcoInstalled) return;
  installed = true;
  FishSchool.prototype.__p29EcoInstalled = true;
  registerContent();

  const origMakeKind = FishSchool.prototype._makeKind;
  if (origMakeKind) {
    FishSchool.prototype._makeKind = function p29EcoMakeKind() {
      const f = origMakeKind.apply(this, arguments);
      // FishSchool 会复用 _free 里的旧鱼对象：普通鱼重新出场前必须清掉上一只精英留下的标记，避免“普通鱼顶着精英名/血条”
      if (f) {
        delete f.p27Elite;
        delete f.p29EcoElite;
        delete f.p29EliteId;
        delete f._p29Tracked;
        delete f._p29Reward;
      }
      return f;
    };
  }

  const origFishUpdate = FishSchool.prototype.update;
  FishSchool.prototype.update = function p29EcoFishUpdate(dt) {
    const g = this.gameRef || this._p29Game || null;
    if (g) this._p29Game = g;
    const r = origFishUpdate.apply(this, arguments);
    try {
      if (g && g.scene === 'game' && !g.finished && !(g.result && g.result.active)) {
        const ship = g.players && g.players[0] && g.players[0].ship;
        if (ship && ship.hp > 0) tickEco(g, this, ship, Math.min(0.1, Math.max(0, dt || 0)));
      }
    } catch (e) {
      if (typeof window !== 'undefined' && !window.__P29_ECO_ERR) window.__P29_ECO_ERR = String((e && e.stack) || e);
    }
    return r;
  };

  const origShipUpdate = Ship.prototype.update;
  Ship.prototype.update = function p29EcoShipUpdate(dt, input, sea, map, speedMul) {
    if ((this.p29SlowT || 0) > 0) {
      this.p29SlowT = Math.max(0, this.p29SlowT - (dt || 0));
      const m = speedMul == null ? 1 : speedMul;
      speedMul = m * 0.62;
    }
    return origShipUpdate.call(this, dt, input, sea, map, speedMul);
  };

  const origFishRender = FishSchool.prototype.render;
  if (origFishRender) {
    FishSchool.prototype.render = function p29EcoFishRender(ctx, cam, sea, images) {
      try { drawEliteAuras(this, ctx, cam); } catch (e) {  }
      return origFishRender.apply(this, arguments);
    };
  }

  const origRender = Game.prototype.render;
  Game.prototype.render = function p29EcoRender() {
    const r = origRender.apply(this, arguments);
    try { drawEco(this); } catch (e) {
      if (typeof window !== 'undefined' && !window.__P29_ECO_ERR) window.__P29_ECO_ERR = String((e && e.stack) || e);
    }
    return r;
  };

  if (typeof window !== 'undefined') {
    window.__P29 = window.__P29 || {};
    window.__P29.eco = {
      defs: P29_ECO,
      install: installP29Ecosystem,
      state: (g) => STATES.get(g || window.__game),
      aura: (g) => { const gm = g || window.__game; drawEliteAuras(gm && gm.fishSchool, gm && gm.ctx, gm && gm.camera); },
      spawnElite: (g) => {
        const gm = g || window.__game; const def = P29_ECO[gm && gm.fishSchool && gm.fishSchool.biome];
        if (!def) return null;
        const f = P27_DEBUG.spawnElite(gm, def.elite.id);
        if (f) { f.p29EcoElite = 1; f.p29EliteId = def.elite.id; delete f.p27Elite; }
        return f;
      },
      spawnEnv: (g) => {
        const gm = g || window.__game; const def = P29_ECO[gm && gm.fishSchool && gm.fishSchool.biome];
        if (!def) return null;
        const ship = gm.players && gm.players[0] && gm.players[0].ship;
        const st = getState(gm, gm.fishSchool);
        if (st.env) st.env.phase = 'done';
        st.env = spawnEnv(gm, def, ship, st);
        return st.env;
      },
    };
  }
}
