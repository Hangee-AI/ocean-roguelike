// P25 运行时接线：新武器/军备/契约/事件/成就/巨兽/远征与打击流畅度修复。
import { Game } from '../../../js/game.js';
import { FishSchool } from '../../../js/fish.js';
import { BiomeBoss } from '../../../js/biomeBoss.js';
import { BOSS_PHASE2 } from '../../../js/bossPhase2.js';
import { ContractGame, ContractBoard, Contracts } from '../../../js/contracts.js';
import { RunEvents } from '../../../js/runEvents.js';
import { CONTRACTS, CONTRACT_ORDER } from '../../../js/contracts.js';
import { CONFIG } from '../../../js/config.js';
import { EVO_BY_CARD, WEAPON_ORDER, PASSIVE_ORDER, ITEM_ORDER } from '../../../js/codexdata.js';
import { readStored, writeStored } from '../../../js/storage.js';
import {
  P25_ITEMS, P25_ENEMIES, P25_AFFIXES, P25_CONTRACTS, P25_WEAPONS, P25_SHIPS, P25_DATA, P25_REFIT_ORDER, P25_REFITS,
} from './p25data.js';
import {
  p25GameState, p25UpdatePlayer, p25UpdateZonesAndFx, p25UseItem, p25Ring, p25AddZone, p25AddBolt, p25PulseDamage,
  p25NearestFish, p25Equipped, p25NoteProgress, p25Progress, p25AudioUpdate, p25OnHitExtra,
  readJson, writeJson, EXP_KEY, mapStyleOf, p25ModeId, P25_EXP_MAPS,
} from './p25core.js';
import { P25UI } from './p25ui.js';

const TWO_PI = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const hyp = Math.hypot;
const DISCOVER_KEY = 'p25_seen_v1';

export function p25Seen() { return readJson(DISCOVER_KEY, {}); }
export function p25MarkSeen(key) { const s = p25Seen(); if (!s[key]) { s[key] = Date.now(); writeJson(DISCOVER_KEY, s); } }
export function p25UnlockedAch(game, id) {
  try {
    const arc = game && game.menu && game.menu.archive; if (!arc) return false;
    if (!arc.data.ach) arc.data.ach = {};
    if (arc.data.ach[id]) return false;
    arc.data.ach[id] = { at: Date.now(), run: arc.data.runs | 0 };
    arc.save && arc.save();
    return true;
  } catch (e) { return false; }
}

// ── 新武器组件（完全在子包内实现） ──
function p25RateMul(g, p) {
  let m = 1; const acc = (g.contracts || g.contractBoard) && (g.contracts || g.contractBoard).accepted;
  return m;
}
export function ensureP25Weapons(p) {
  if (!p || !p.ship) return;
  if (!p.weapons) p.weapons = {};
  for (const id of P25_WEAPONS) {
    const lv = Math.max(0, p.weapons[id] | 0);
    if (!p[id] || p[id].isP25 !== id) {
      const mk = id === 'tidehook' ? makeTidehook : makeTidebrand;
      p[id] = mk(p, lv); p[id].isP25 = id;
    }
    p[id].level = lv; p[id].player = p;
    if (p.weapons[id] == null) p.weapons[id] = 0;
  }
}

function makeTidehook(p, lv) {
  const c = { level: lv || 0, evolved: false, variant: 'base', cd: 0.8, isP25: 'tidehook', player: p, ship: p.ship, playerId: p.id,
    setLevel(n) { this.level = Math.max(0, n | 0); },
    evolve(v) { this.evolved = true; this.variant = v || 'base'; },
    update(dt) {
      if (!(this.level > 0)) return;
      const g = this.player && this.player._p25gameRef; // 由注入提供（见 p25Update 处绑定）
    },
  };
  return c;
}
function makeTidebrand(p, lv) {
  return { level: lv || 0, evolved: false, variant: 'base', cd: 0.5, isP25: 'tidebrand', player: p, ship: p.ship, playerId: p.id,
    setLevel(n) { this.level = Math.max(0, n | 0); }, evolve(v) { this.evolved = true; this.variant = v || 'base'; }, update(dt) {} };
}

function p25WeaponTick(g, p, comp, id, dt) {
  if (!comp || !(comp.level > 0)) return;
  comp.cd -= dt;
  if (comp.cd > 0) return;
  const W = CONFIG.weapons[id]; const lv = Math.min(W.maxLevel, comp.level) - 1;
  const s = p.ship; if (!s || s.hp <= 0) return;
  const evo = !!comp.evolved;
  const interval = W.interval[lv] * (evo ? 0.9 : 1);
  const acc = (g.contracts || g.contractBoard) && (g.contracts || g.contractBoard).accepted;
  if (id === 'tidehook') {
    const range = W.range[lv] + 40;
    let tgt = p25NearestFish(g, s.x, s.y, range);
    if (!tgt) { comp.cd = 0.25; return; }
    const dmg = W.damage[lv] * (evo ? 1.35 : 1);
    const rad = W.radius[lv] * (evo ? 1.25 : 1);
    const pull = W.pull[lv] * (evo ? 1.4 : 1);
    const tx = tgt.x, ty = tgt.y;
    // 引潮：把第一个落点半径内的鱼拽向落点
    fishInRadiusP(g, tx, ty, rad * 1.15, (f) => {
      const dx = tx - f.x, dy = ty - f.y, d = hyp(dx, dy) || 1;
      f.x += dx / d * Math.min(d * 0.7, 60 + pull * 0.7); f.y += dy / d * Math.min(d * 0.7, 60 + pull * 0.7);
    });
    p25AddZone(g, p, { type: 'vortex', x: tx, y: ty, r: rad, t: evo ? 2.8 : 2.0, tick: 0.45, dmg: dmg * 0.42, pull: pull * 0.32, color: evo ? '#93b8ff' : '#7fc8d8', evolved: evo });
    // 钩索视觉：用快速移动的临时环表示落点
    p25Ring(g, s.x, s.y, 18, '#9fd8ea', 0.25);
    p25Ring(g, tx, ty, rad, evo ? '#93b8ff' : '#9fd8ea', 0.65, { width: evo ? 3 : 2.2 });
    g.sound && g.sound.play && g.sound.play('p25_hookCast');
    if (g._p25s) { g._p25s.lastHook = { x: s.x, y: s.y, tx, ty, t: 0.35 }; }
    comp.cd = interval; p.weapons.tidehook = Math.max(p.weapons.tidehook | 0, comp.level);
  } else if (id === 'tidebrand') {
    const range = W.range[lv] + 50;
    const targets = fishInConeP(g, s.x, s.y, s.angle, range, 0.55, 6);
    if (!targets.length) { comp.cd = 0.25; return; }
    const dmg = W.damage[lv];
    const markT = W.markT[lv] || 3.5;
    const shots = evo ? 2 : 1;
    for (let k = 0; k < shots; k++) {
      const tgt = targets[k % targets.length];
      const ang = Math.atan2(tgt.y - s.y, tgt.x - s.x) + (k ? 0.06 : 0);
      p25AddBolt(g, p, ang, dmg, W.pierce[lv], evo ? '#b79cff' : '#e0d0ff', 'tidebrand', s.x, s.y);
    }
    // 刻潮标记：命中判定由弹道推进时另处理，在这里先给最近目标挂印（保证稳定反馈）
    for (const f of targets.slice(0, 1 + (evo ? 1 : 0))) {
      f.p25MarkT = Math.max(f.p25MarkT || 0, markT);
      if (g._p25s) g._p25s.lastMark = { x: f.x, y: f.y, t: 0.5 };
    }
    g.sound && g.sound.play && g.sound.play('p25_brandFire');
    comp.cd = interval;
  }
}
function fishInRadiusP(g, x, y, r, fn) {
  const fs = (g.fishSchool && g.fishSchool.fishes) || [];
  for (const f of fs) { if (!f || f.dead || f.spawnGrace > 0) continue; const dx = f.x - x, dy = f.y - y; if (dx * dx + dy * dy <= r * r + (f.r || 16) * (f.r || 16)) fn(f, dx, dy); }
}
function fishInConeP(g, x, y, ang, range, halfArc, maxN) {
  const fs = (g.fishSchool && g.fishSchool.fishes) || []; const out = [];
  for (const f of fs) {
    if (!f || f.dead || f.spawnGrace > 0) continue;
    const dx = f.x - x, dy = f.y - y, d = hyp(dx, dy); if (d > range) continue;
    let da = Math.atan2(dy, dx) - ang; da = Math.atan2(Math.sin(da), Math.cos(da));
    if (Math.abs(da) > halfArc) continue;
    let scored = d - (f.boss ? 120 : f.elite ? 60 : 0) + (f.p25MarkT > 0 ? -80 : 0);
    out.push({ f, scored });
  }
  out.sort((a, b) => a.scored - b.scored);
  return out.slice(0, maxN || 6).map((o) => o.f);
}

// 新武器弹道伤害 + 处决/标记
function p25BoltResolve(g, p, b, f) {
  const evo = b.src === 'evolveTidebrand' || (b.src === 'tidebrand' && p.tidebrand && p.tidebrand.evolved);
  const dmg = b.dmg * (f.p25MarkT > 0 ? 1.4 : 1) * (f.p25StarMark > 0 ? 1.3 : 1);
  const exec = evo && f.hp / Math.max(1, f.maxHp || f.hp) <= 0.35 && !f.boss;
  const killed = p25Damage(g, p, f, dmg, b.src, { execute: exec, markedMul: 1.4 });
  if (f.p25MarkT > 0 && !f.dead) { f.p25MarkT = Math.max(f.p25MarkT, 2.4); }
  if (b.src === 'tidebrand' && f.p25MarkT == null) f.p25MarkT = 2.6;
  g.sound && g.sound.play && g.sound.play(exec ? 'p25_execute' : 'p25_brandHit');
  if (exec) p25Ring(g, f.x, f.y, 38, '#b79cff', 0.45, { width: 3 });
}
// 统一的 P25 伤害入口（含镜像、霜环、拟态、鲸骨/骨矢等词缀响应）
function p25Damage(g, p, f, dmg, src, opts = {}) {
  if (!f || f.dead) return false;
  const st = p25GameState(g);
  let mult = 1;
  if (opts.execute) mult *= 12;
  if (f.p25MarkT > 0) mult *= 1.25;
  if (f.p25StarMark > 0) mult *= 1.3;
  if (f.p25Revealed === 0) mult *= 1;
  let real = Math.max(1, Math.round(dmg * mult));
  if (f.p25MirrorCharges > 0) {
    f.p25MirrorCharges = 0; real = Math.max(1, Math.round(real * 0.65));
    f.p25MirrorFlash = 0.4; p25Ring(g, f.x, f.y, 36, '#d8ccff', 0.3);
    if (f.affix === 'mirror') { try { const s = p.ship; const dx = f.x - s.x, dy = f.y - s.y, d = hyp(dx, dy) || 1; s.vx += dx / d * 70; s.vy += dy / d * 70; } catch (e) {  } }
  }
  if (f.p25Mimic && !f.p25Revealed) { f.p25Revealed = 1; f.p25MimicBreak = 0.6; mult = 1; real = Math.max(real, Math.round(dmg)); }
  let killed = false;
  f.hp -= real; f.hitFlash = 1;
  // 局部打击反馈（不晃屏）：暖金命中环 + 普通敌鱼小幅受击后挫，让每一发都有“打到了”的实感
  if (!f.boss) {
    try {
      const sp = p && p.ship; if (sp) {
        const kx = f.x - sp.x, ky = f.y - sp.y, kd = hyp(kx, ky) || 1;
        const kb = f.knockImmune ? 0 : Math.min(3.2, 1.2 + real * 0.04);
        f.x += (kx / kd) * kb; f.y += (ky / kd) * kb;
        const mm = g.mapGen && g.mapGen.map; if (mm) { f.x = Math.max(8, Math.min(mm.width - 8, f.x)); f.y = Math.max(8, Math.min(mm.height - 8, f.y)); }
      }
    } catch (e) {  }
  }
  p25Ring(g, f.x, f.y, killed ? 30 : 16, killed ? '#ffcf7a' : '#ffe7b8', killed ? 0.28 : 0.15, { width: killed ? 2.4 : 1.8 });
  if (f.affix === 'frostbind' && !(f.p25FrostCd > 0)) { f.p25FrostCd = 2.8; p25AddZone(g, p, { type: 'frost', x: f.x, y: f.y, r: 48, t: 2.4, tick: 0.5, dmg: 0, slow: 0.42, color: '#a8e6ff' }); }
  const ev = g.events || (g.events = []);
  if (f.hp <= 0) {
    f.dead = true; killed = true;
    ev.push({ type: 'kill', x: f.x, y: f.y, score: 1, playerId: p.id, xp: (CONFIG.fish.kinds[f.kind] || {}).xp || 1, kind: f.kind, damage: real, src });
    if (st) st.kills = (st.kills || 0) + 1;
    if (f.affix === 'tideHeart' || f.p25Heart) {
      p25Ring(g, f.x, f.y, 92, '#6fc8d8', 0.65);
      fishInRadiusP(g, f.x, f.y, 92, (o) => { if (o !== f) { o.p25HasteT = 2.4; p25Damage(g, p, o, 12, 'tideHeart'); } });
    }
    if (f.kind === 'voidCod') { try { const s = p.ship; s.hp = Math.min(s.maxHp, s.hp + s.maxHp * 0.025); } catch (e) {  } }
  } else {
    ev.push({ type: 'hit', x: f.x, y: f.y, damage: real, src, playerId: p.id });
  }
  if (st) st.hits = (st.hits || 0) + 1;
  if (p.p25MirrorTide && p.p25MirrorTide.charges > 0 && (src === 'tidehook' || src === 'tidebrand' || src === 'evolveTidehook' || src === 'evolveTidebrand')) {
    p.p25MirrorTide.charges--;
    p25Ring(g, f.x, f.y, 56, '#c8e0ff', 0.35); fishInRadiusP(g, f.x, f.y, 56, (o) => { if (o !== f) p25Damage(g, p, o, 14, 'mirrorTide'); });
  }
  return killed;
}

// 初始装备与舰装应用
function p25ApplyLoadout(g) {
  const st = p25GameState(g);
  st.t = 0; st.rings = st.rings || []; st.zones = []; st.bolts = []; st.waves = [];
  for (const p of g.players || []) {
    if (!p || !p.ship) continue;
    const shipId = p.ship.shipId || 'sail';
    p.p25Refits = p25Equipped(shipId).filter((id) => { const def = P25_REFITS[id]; return def && (def.slot === 'general' || def.slot === shipId); });
    const s = p.ship;
    let hpMul = 1;
    const has = (id) => p.p25Refits.includes(id);
    if (has('barnaclePlating')) hpMul += 0.16;
    if (shipId === 'ship_icebreaker') hpMul += 0.20;
    if (has('icebreakerKeel')) hpMul += 0.22;
    if (shipId === 'ram' && has('ramHorn')) { hpMul += 0.12; s.p25RamMul = 1.3; }
    // 契约即时改动
    const acc = (g.contracts || g.contractBoard) && (g.contracts || g.contractBoard).accepted;
    if (acc && acc.has('saltPact')) hpMul *= CONTRACTS.saltPact.effect.hullMul;
    if (acc && acc.has('driftPact')) hpMul *= CONTRACTS.driftPact.effect.hullMul;
    if (hpMul !== 1) { s.maxHp = Math.round(s.maxHp * hpMul); s.hp = Math.min(s.maxHp, Math.round(s.hp * hpMul)); }
    if (has('tideCompass')) { s.p25SpeedMul = 1.12; s.p25PickMul = 1.22; }
    if (has('moonChart')) { s.p25PickMul = Math.max(s.p25PickMul || 1, 1.38); s.p25FogMul = 0.8; }
    if (has('lanternMirror')) s.p25PickMul = Math.max(s.p25PickMul || 1, 1.2);
    if (shipId === 'sail' && has('sailWake')) { s.p25SpeedMul = Math.max(s.p25SpeedMul || 1, 1.14); s.p25TurnMul = 1.18; }
    // 遗产携带（远征）
    if (g._p25Carry && g._p25Carry[shipId] == null) g._p25Carry[shipId] = null;
    if (g._p25Carry && g._p25Exp && g._p25Exp.stage > 0 && g._p25Carry.hpRatio != null) {
      s.hp = Math.max(1, Math.round(s.maxHp * clamp(g._p25Carry.hpRatio, 0.1, 1)));
    }
    if (g._p25Carry && g._p25Exp && g._p25Exp.stage > 0) applyExpeditionCarry(g, p, g._p25Carry);
    p.p25 = { t: 0, bellT: 0, volT: 0, trail: [], oilT: 0, bellCd: 0, echoT: 0, foamCd: 0 };
    if (g._p25Carry && g._p25Exp && g._p25Exp.stage > 0 && g._p25Carry.refits) {
      for (const id of g._p25Carry.refits) if (!p.p25Refits.includes(id) && P25_REFITS[id]) p.p25Refits.push(id);
    }
  }
  if (st.choices == null) st.choices = 0;
}
function applyExpeditionCarry(g, p, carry) {
  if (!carry || !p) return;
  ensureP25Weapons(p);
  for (const [id, lv] of Object.entries(carry.weapons || {})) {
    if (!CONFIG.weapons[id]) continue;
    p.weapons[id] = Math.max(p.weapons[id] | 0, lv | 0);
    if (P25_WEAPONS.includes(id)) { ensureP25Weapons(p); p[id].setLevel(p.weapons[id]); if (carry.evolved && carry.evolved[id]) { p[id].evolved = true; } }
    else if (p[id] && p[id].setLevel) { try { p[id].setLevel(p.weapons[id]); } catch (e) {  } }
    else { try { if (id === 'broadside' && p.cannon) p.cannon.setLevel(p.weapons[id]); else if (id === 'lightning' && p.lightning) p.lightning.setLevel(p.weapons[id]); } catch (e) {  } }
  }
  if (Array.isArray(carry.items)) { p.items = carry.items.filter((x) => CONFIG.items[x]).slice(0, 6); }
  if (carry.maxHpAdd > 0) { const s = p.ship; s.maxHp = Math.round(s.maxHp * (1 + carry.maxHpAdd)); }
  if (carry.refits && carry.refits.length) p.p25Refits = [...new Set([...(p.p25Refits || []), ...carry.refits.filter((x) => P25_REFITS[x])])].slice(0, 4);
}
function captureCarry(g, p, extra = {}) {
  const carry = { weapons: {}, evolved: {}, items: (p.items || []).slice(), hpRatio: p.ship.hp / Math.max(1, p.ship.maxHp), shipId: p.ship.shipId || 'sail', refits: (p.p25Refits || []).slice(), maxHpAdd: (g._p25Exp && g._p25Exp.maxHpAdd) || 0 };
  for (const [id, lv] of Object.entries(p.weapons || {})) { if (lv > 0 && CONFIG.weapons[id]) carry.weapons[id] = lv; }
  for (const id of P25_WEAPONS) if (p[id] && p[id].evolved) carry.evolved[id] = true;
  return Object.assign(carry, extra);
}

// 随机遗物补给（契约/远征营地共用）
function grantRandomRelic(g, p, preferP25 = false) {
  const pool = preferP25 ? P25_ITEMS.slice() : ITEM_ORDER.filter((id) => CONFIG.items && CONFIG.items[id]);
  for (let tries = 0; tries < 6; tries++) {
    const id = pool[Math.floor(Math.random() * pool.length)];
    if (!id) break;
    if (Array.isArray(p.items)) { if (p.items.length < 6 && !p.items.includes(id)) { p.items.push(id); return id; } }
  }
  return null;
}

// 首次发现说明队列
export function p25Discover(g, key, kind, title, body, tip, opts = {}) {
  const st = p25GameState(g);
  const seen = p25Seen();
  if (seen[key] || st.discQueued && st.discQueued[key]) return false;
  if (!st.discQueued) st.discQueued = {};
  st.discQueued[key] = 1;
  if (!st.discQueue) st.discQueue = [];
  st.discQueue.push({ key, kind, title, body, tip: tip || '', blocking: !!opts.blocking, art: opts.art || '', t: 0, life: opts.blocking ? 999 : 5.2 });
  return true;
}
function p25DiscoveryScan(g) {
  const st = p25GameState(g);
  if (!st.discQueue) st.discQueue = [];
  const style = mapStyleOf(g);
  if (style === 'guixu') {
    p25Discover(g, 'map_guixu', 'map', '归墟 · 向下的海', '三瓣潮眼岩环围住一片倒流的潮水；紫潮会拖慢船身，渊眼在岩环深处等待。', '先绕岩环外侧拾取补给，别在紫潮里停船', { blocking: true, art: 'bossAbysseye' });
  }
  const fs = (g.fishSchool && g.fishSchool.fishes) || [];
  for (const f of fs) {
    if (!f || f.dead) continue;
    if (P25_ENEMIES.includes(f.kind)) {
      const d = P25_DATA.enemies[f.kind];
      p25Discover(g, 'enemy_' + f.kind, 'enemy', `${d.name} · ${d.role}`, d.bio, d.tip, { art: f.kind === 'mirrorJelly' ? 'fishMirrorJelly' : f.kind === 'anchorCrab' ? 'fishAnchorCrab' : f.kind === 'choirEel' ? 'fishChoirEel' : 'fishVoidCod' });
    }
    if (f.affix && P25_AFFIXES.includes(f.affix)) {
      const a = P25_DATA.affixes[f.affix];
      p25Discover(g, 'affix_' + f.affix, 'affix', `精英词缀 · ${a.name}`, a.tip, '看外圈色环识别词缀 · 首次遭遇已收录图鉴');
    }
  }
  if (g.boss && (g.boss.active || (g.boss.def && g.boss.type === 'abysseye')) && g.boss.type === 'abysseye') {
    p25Discover(g, 'boss_abysseye', 'boss', '渊眼 · 归墟之瞳', '它不追船，只用凝视、十字潮与坍缩逼你走位；力竭时瞳孔会裂开两道缝。', '凝视亮起横向离开；坍缩后贴瞳输出', { art: 'bossAbysseye' });
  }
}

// 远征营地与检查点
function readCamp() { return readJson(EXP_KEY, null); }
export function p25SaveCamp(camp) { writeJson(EXP_KEY, camp); }
export function p25ClearCamp() {
  try {
    if (typeof tt !== 'undefined' && tt.removeStorageSync) { tt.removeStorageSync(EXP_KEY); tt.removeStorageSync(EXP_KEY + '__prev'); }
    else if (typeof localStorage !== 'undefined') { localStorage.removeItem(EXP_KEY); localStorage.removeItem(EXP_KEY + '__prev'); }
  } catch (e) {  }
}
export function p25ResumeExpedition(game) {
  const ck = readCamp(); if (!ck || ck.stage == null) return false;
  const mi = game.menu.modes.findIndex((m) => m.id === 'expedition');
  if (mi >= 0) game.menu.selectedMode = mi;
  game._p25Exp = { stage: ck.stage | 0, carry: ck.carry || null, maxHpAdd: ck.maxHpAdd || 0 };
  game._p25Carry = ck.carry || null;
  game._p25ModeOverride = 'expedition';
  game._worldStyle = P25_EXP_MAPS[clamp(ck.stage | 0, 0, 2)];
  game._p25ForceStyle = true; game._worldReady = false; game._bake = null;
  game._p25CampHold = false; game.finished = false;
  game.scene = 'menu'; try { if (game.menu) { game.menu.showModes = false; game.menu.showPrep = false; } } catch (e) {  }
  game.startRun();
  return true;
}
function onExpeditionWin(g, p, stage) {
  const carry = captureCarry(g, p);
  if (stage >= 2) {
    p25ClearCamp();
    p25NoteProgress({ clear: true, win: true, shipId: p.ship.shipId });
    p25UnlockedAch(g, 'p25_expedition_clear');
    return false;
  }
  const nextStage = stage + 1;
  const camp = { stage: nextStage, carry, maxHpAdd: carry.maxHpAdd || 0, chosen: '', opened: 0, ts: Date.now(), shipId: p.ship.shipId };
  const st = p25GameState(g);
  st.camp = camp;
  p25SaveCamp(camp);
  return true;
}
export function p25CampPick(g, kind, gameOrNull) {
  const st = p25GameState(g); const camp = st && st.camp; if (!camp || camp.chosen) return false;
  const carry = camp.carry;
  if (kind === 'heal') { carry.hpRatio = Math.min(1, (carry.hpRatio || 0.5) + 0.35); camp.chosen = 'heal'; camp.chosenText = '修补船体 +35%'; }
  else if (kind === 'relic') {
    const pool = ITEM_ORDER.filter((id) => CONFIG.items && CONFIG.items[id]);
    let id = null; for (let i = 0; i < 8; i++) { const c = pool[Math.floor(Math.random() * pool.length)]; if (c && !carry.items.includes(c)) { id = c; break; } }
    if (id) { carry.items.push(id); carry.items = carry.items.slice(0, 6); camp.chosen = 'relic'; camp.chosenText = `补给遗物 · ${CONFIG.items[id].name || id}`; }
  } else if (kind === 'hull') { camp.maxHpAdd = (camp.maxHpAdd || 0) + 0.10; carry.maxHpAdd = camp.maxHpAdd; camp.chosen = 'hull'; camp.chosenText = '加固龙骨 · 最大船体 +10%'; }
  p25SaveCamp(camp);
  return true;
}
export function p25CampContinue(g) {
  const st = p25GameState(g); const camp = st && st.camp; if (!camp) return;
  st.camp = null;
  g._p25Exp = { stage: camp.stage | 0, carry: camp.carry, maxHpAdd: camp.maxHpAdd || 0 };
  g._p25Carry = camp.carry;
  g._p25ModeOverride = 'expedition';
  g.finished = false; try { if (g.result) { g.result.active = false; g.result.close && g.result.close(); } } catch (e) {  }
  g._worldStyle = P25_EXP_MAPS[clamp(camp.stage | 0, 0, 2)];
  g._p25ForceStyle = true; g._worldReady = false; g._bake = null;
  g._p25s.camp = null; g._p25CampHold = false; g.finished = false;
  g.startRun();
}
export function p25CampExit(g) {
  const st = p25GameState(g); const camp = st && st.camp; if (!camp) return;
  p25SaveCamp(camp);
  st.camp = null;
  try { if (g.result) { g.result.active = false; g.result.close && g.result.close(); } } catch (e) {  }
  g._p25Exp = null; g._p25Carry = null; g._p25ModeOverride = null; g._p25ForceStyle = false; g._p25CampHold = false; g.finished = false;
  g._toMenu();
  if (g.menu) { g.menu.notice = { text: '远征已保存 · 在船坞点「继续远征」', t: 4 }; }
}

// ── 选卡注入 ──
function activeCount(p) { const ps = new Set(CONFIG.buildFocus.passives || []); return Object.keys(CONFIG.weapons).filter((k) => !ps.has(k) && ((p.weapons || {})[k] | 0) > 0).length; }
function passiveCount(p) { return (CONFIG.buildFocus.passives || []).filter((k) => ((p.weapons || {})[k] | 0) > 0).length; }
function p25InjectChoices(g, p) {
  const lv = g.levelup; if (!lv || !lv.active || !Array.isArray(lv.choices) || lv.choices.length < 2) return;
  if (lv.choices.some((c) => c && c.p25)) return;
  const st = p25GameState(g); st.choices = (st.choices || 0) + 1;
  const w = p.weapons || {};
  const SL = CONFIG.buildFocus.slots || { weapons: 4, passives: 3 };
  const cands = [];
  for (const id of P25_WEAPONS) {
    const key = id;
    const evo = id === 'tidehook' ? EVO_BY_CARD.evolveTidehook : EVO_BY_CARD.evolveTidebrand;
    const passive = id === 'tidehook' ? 'tide' : 'compass';
    const inst = p[id];
    if ((w[id] | 0) >= 5 && (w[passive] | 0) >= 1 && inst && !inst.evolved && !lv.choices.some((c) => c && c.id === evo.cardId)) {
      cands.push({ kind: id, id: evo.cardId, evolve: true, p25: true, title: `进化 · ${evo.name}`, desc: evo.desc, level: '进化', icon: evo.icon, lore: evo.lore, weight: 10 });
    }
    if ((w[id] | 0) === 0 && activeCount(p) < (SL.weapons || 4) && !lv.choices.some((c) => c && (c.id === id || c.kind === id))) {
      const d = P25_DATA.weapons[id];
      cands.push({ kind: id, id, p25: true, title: `获得 ${d.name}`, desc: d.desc + ' ' + d.cost, level: '新武器 · 归墟', icon: d.icon, weight: 3 });
    } else if ((w[id] | 0) > 0 && (w[id] | 0) < 5 && !lv.choices.some((c) => c && (c.id === id || c.kind === id))) {
      const d = P25_DATA.weapons[id];
      cands.push({ kind: id, id, p25: true, title: d.name, desc: `Lv${w[id]} → Lv${(w[id] | 0) + 1} · ${d.desc}`, level: `Lv${w[id]} → Lv${(w[id] | 0) + 1}`, icon: d.icon, weight: 1.5 });
    }
    if ((w[passive] | 0) === 0 && (w[id] | 0) > 0 && passiveCount(p) < (SL.passives || 3) && !lv.choices.some((c) => c && (c.id === passive || c.kind === passive))) {
      const nm = (CONFIG.weapons[passive] || {}).name || passive;
      cands.push({ kind: passive, id: passive, p25: true, title: `获得 ${nm}`, desc: (CONFIG.weapons[passive] || {}).desc || '进化搭档', level: '协同被动', weight: 2 });
    }
  }
  if (!cands.length) return;
  // 前三张升级面板优先出现；之后 40% 概率
  const force = st.choices <= 3;
  if (!force && Math.random() > 0.45) return;
  cands.sort((a, b) => (b.weight || 1) - (a.weight || 1));
  const card = { ...cands[0], p25: true };
  let idx = lv.choices.findIndex((c) => c && (c.filler || String(c.id || '').indexOf('repair') === 0));
  if (idx < 0) idx = lv.choices.length - 1;
  card.replaced = lv.choices[idx] ? lv.choices[idx].id : null;
  lv.choices[idx] = card;
  try { g._markChoices(p, lv.choices); } catch (e) {  }
  st.injected = (st.injected || 0) + 1;
}

// ── 巨兽渊眼 ──
function installBoss() {
  // 渊眼二阶段：复用 BOSS_PHASE2 配置（避免回退到礁母的珊瑚狂潮招式池）
  if (BOSS_PHASE2) BOSS_PHASE2.abysseye = {
    threshold: 0.55,
    phaseName: '二阶段 · 归墟相位',
    line: '归墟相位 · 凝视与坍缩交替，力竭时两处裂口同时绽开',
    moveSeq: ['gaze', 'cross', 'abyssCollapse', 'sector'],
    recoverBonus: 0.25,
    coreColor: '#ffb0d8',
    changes: ['新增归墟坍缩：先离开外圈再靠近裂口', '凝视 / 十字潮 / 扇击更快轮转', '力竭期贴瞳两处裂口输出'],
    weakpoint: '力竭期贴近竖瞳核心（exhausted 窗）',
    playerMechanic: '出招期绕外侧，坍缩结束后贴瞳输出',
    counter: '凝视亮起横向离开；坍缩先退外圈再进裂口',
  };
  const origBegin = BiomeBoss.prototype._beginStrike;
  BiomeBoss.prototype._beginStrike = function p25BossStrike(events, alive, target) {
    if (this.type !== 'abysseye') return origBegin.apply(this, arguments);
    const d = this.def; const atk = this.attack;
    if (atk === 'gaze') {
      this.state = 'strike'; this.timer = d.strike; this.pendingShake = d.shake || 4;
      this.p25Gaze = { angle: this.aim, t: 0.34, hit: false };
      for (const s of alive) {
        const dx = s.x - this.x, dy = s.y - this.y, dist = hyp(dx, dy);
        if (dist > 430 || dist < 40) continue;
        let da = Math.atan2(dy, dx) - this.aim; da = Math.atan2(Math.sin(da), Math.cos(da));
        if (Math.abs(da) <= 0.17) this._hit(s, d.damage, events, 'boss', 'gaze');
      }
      events.push({ type: 'bossGaze', x: this.x, y: this.y, angle: this.aim, range: 430, bossType: 'abysseye' });
      return;
    }
    if (atk === 'abyssCollapse') {
      this.state = 'strike'; this.timer = d.strike; this.pendingShake = d.shake || 6;
      for (const s of alive) {
        const dist = hyp(s.x - this.x, s.y - this.y);
        if (dist > 90 && dist < 430) this._hit(s, d.damage, events, 'boss', 'abyssCollapse');
      }
      events.push({ type: 'bossCollapse', x: this.x, y: this.y, radius: 430, bossType: 'abysseye' });
      return;
    }
    return origBegin.apply(this, arguments);
  };
  // 渊眼贴图优先走 p24Boss_abysseye（p1/p2），已在 images 预载；这里补一层眼球高光让辨识度更高
  const origRender = BiomeBoss.prototype.render;
  BiomeBoss.prototype.render = function p25BossRender(ctx, cam) {
    const r = origRender.apply(this, arguments);
    if (this.type !== 'abysseye') return r;
    try {
      const x = this.x - (cam ? cam.x : 0), y = this.y - (cam ? cam.y : 0);
      const t = (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
      ctx.save();
      ctx.globalAlpha = 0.5 + 0.2 * Math.sin(t * 2.2);
      ctx.strokeStyle = (this.enraged || this.tide || this.phase === 2) ? '#ffb0d8' : '#9fb4ff'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x, y, 92 + 6 * Math.sin(t * 1.8), 0, TWO_PI); ctx.stroke();
      ctx.globalAlpha = 0.25; ctx.beginPath(); ctx.arc(x, y, 118, 0, TWO_PI); ctx.stroke();
      ctx.restore();
    } catch (e) {  }
    return r;
  };
}

// ── 契约扩展（实际挂载对象是 Contracts 实例 g.contracts）──
function installContracts() {
  const STORE_KEY_P25 = 'nuchaogufan_contracts_v1';
  const ensureStore = (c) => {
    if (!c.store) c.store = {};
    if (!c.store.contract) c.store.contract = {};
    for (const id of CONTRACT_ORDER) {
      if (!c.store.contract[id]) c.store.contract[id] = { offered: 0, accepted: 0, rejected: 0 };
    }
  };
  const writeStoreP25 = (store) => { try { writeStored(STORE_KEY_P25, JSON.stringify(store || {})); } catch (e) {  } };
  const origReset = Contracts.prototype.resetRun;
  Contracts.prototype.resetRun = function p25ResetRun() {
    const r = origReset.apply(this, arguments);
    ensureStore(this);
    return r;
  };
  const origOpen = Contracts.prototype.openOffer;
  Contracts.prototype.openOffer = function p25OpenOffer(id) {
    if (P25_CONTRACTS.includes(id)) ensureStore(this);
    const r = origOpen.apply(this, arguments);
    if (r && P25_CONTRACTS.includes(id)) writeStoreP25(this.store);
    return r;
  };
  const origResolve = Contracts.prototype.resolve;
  Contracts.prototype.resolve = function p25Resolve(id, accept, reason = 'tap') {
    if (!P25_CONTRACTS.includes(id) || !CONTRACTS[id]) return origResolve.apply(this, arguments);
    const o = this.activeOffer; if (!o || o.id !== id) return false;
    ensureStore(this);
    const def = CONTRACTS[id]; const g = this.game; const p = g && g.players && g.players[0];
    this.activeOffer = null; this.offerLayout = null;
    if (accept) {
      if (!p || !p.ship) return false;
      const e = def.effect || {};
      this.accepted.add(id); this.offers[id] = 'accepted';
      if (e.items) { for (let i = 0; i < e.items; i++) grantRandomRelic(g, p, i === 0 && id === 'tideTax'); }
      if (e.hullMul && e.hullMul !== 1) {
        const s = p.ship; const oldMax = s.maxHp;
        s.maxHp = Math.max(10, Math.round(oldMax * e.hullMul));
        if (e.hullMul > 1) s.hp = Math.min(s.maxHp, Math.round(s.hp + (s.maxHp - oldMax)));
        else s.hp = Math.min(s.maxHp, s.hp);
      }
      const cs = this.store.contract[id];
      cs.accepted = Math.min(999999, (cs.accepted | 0) + 1);
      this.decisions.push({ id, accept: true, at: Number((this.t || 0).toFixed(2)), reason, detail: { type: id } });
      writeStoreP25(this.store);
      try { this._unlockCodex && this._unlockCodex(id); } catch (err) {  }
      this._banner(`契约成立 · ${def.name}｜${def.short}生效`, def.color, true);
      try { g.sound && g.sound.play && g.sound.play('p25_contractAccept'); } catch (err) {  }
      return true;
    }
    this.offers[id] = 'rejected'; this.rejected.add(id);
    const cs = this.store.contract[id];
    cs.rejected = Math.min(999999, (cs.rejected | 0) + 1);
    this.decisions.push({ id, accept: false, at: Number((this.t || 0).toFixed(2)), reason, detail: null });
    writeStoreP25(this.store);
    try { this._unlockCodex && this._unlockCodex(id); } catch (err) {  }
    this._banner(`已拒绝 · ${def.name}｜不扣任何东西`, 'rgba(200,220,224,0.86)', true);
    try { g.sound && g.sound.play && g.sound.play('p25_contractReject'); } catch (err) {  }
    return true;
  };
  const origTune = Contracts.prototype.tunePhase;
  Contracts.prototype.tunePhase = function p25Tune(out) {
    const o = origTune.apply(this, arguments);
    if (!o) return o;
    const acc = this.accepted;
    for (const id of P25_CONTRACTS) {
      if (!acc.has(id)) continue; const e = CONTRACTS[id].effect || {};
      if (e.spawn) o.spawnRate *= e.spawn;
      if (e.cap) o.cap *= e.cap;
      if (e.speed) o.speedMul *= e.speed;
    }
    o.cap = Math.max(6, Math.round(o.cap));
    return o;
  };
  const origFinish = Contracts.prototype.onFinishRun;
  Contracts.prototype.onFinishRun = function p25Finish(win) {
    const r = origFinish.apply(this, arguments);
    const g = this.game; const p = g && g._pending; if (!p) return r;
    let mul = 1; const lines = [];
    for (const id of P25_CONTRACTS) {
      if (!this.accepted.has(id)) continue; const d = CONTRACTS[id]; const e = d.effect || {};
      if (e.relicMul) { mul *= e.relicMul; lines.push(`${d.short}：遗物 +${Math.round((e.relicMul - 1) * 100)}%`); }
    }
    if (mul !== 1) p.relics = Math.round((p.relics | 0) * mul);
    p.p25ContractNote = lines;
    try { p.contract = this.summary(!!win, { before: this._finishBefore }); } catch (e) {  }
    if (g.result && g.result.active) { try { if (g.result.refresh) g.result.refresh(g._resultStats()); } catch (e) {  } }
    return r;
  };
  const origSum = Contracts.prototype.summary;
  Contracts.prototype.summary = function p25Summary(win, extra) {
    const s = origSum.apply(this, arguments);
    if (!s) return s;
    try {
      const mine = [...this.accepted].filter((id) => P25_CONTRACTS.includes(id));
      if (mine.length) {
        const lines = mine.map((id) => { const d = CONTRACTS[id]; const e = d.effect || {}; return `${d.short}：${e.relicMul ? `遗物 +${Math.round((e.relicMul - 1) * 100)}%，` : ''}${d.codex.mechanic}`; });
        s.p25 = mine.map((id) => ({ id, name: CONTRACTS[id].name, note: CONTRACTS[id].effect.relicMul ? `遗物 +${Math.round((CONTRACTS[id].effect.relicMul - 1) * 100)}%` : '' }));
        s.title = `潮汐契约 · ${[...this.accepted].map((id) => CONTRACTS[id].short || id).join('/')}`;
        s.lines = [...(s.lines || []), ...lines];
        if (!s.short || s.short === '本局没有遇到潮汐契约') s.short = lines.join(' · ');
      }
    } catch (e) {  }
    return s;
  };
  const origOfferView = Contracts.prototype._offerView;
  Contracts.prototype._offerView = function p25OfferView(o, secLeft) {
    const v = origOfferView.apply(this, arguments);
    if (o && v && P25_CONTRACTS.includes(o.id) && CONTRACTS[o.id]) {
      const d = CONTRACTS[o.id];
      v.name = d.name; v.rule = d.rule; v.rarity = o.id === 'tideTax' ? 'legendary' : 'epic';
      v.footer = `${d.tag} · ${d.codex.mechanic}`;
      v.monogram = Array.from(String(d.name || '契'))[0];
      v.icon = '';
    }
    return v;
  };
}

// 事件链：把三条 P25 链注入计划，并捕获完成成就
function p25WrapEvents(g) {
  // RunEvents 实例在 run 内创建；通过原型包装即可
}
let _p25LastChainDone = null;
function installEvents() {
  const origPlan = RunEvents.prototype._makePlan;
  RunEvents.prototype._makePlan = function p25Plan() {
    const plans = origPlan.apply(this, arguments);
    const starts = ['tideBell1', 'inkMarket1', 'boneChart1'];
    if (Array.isArray(plans) && plans.length >= 3) {
      for (let i = 0; i < 3; i++) {
        const slot = plans.length - 3 + i;
        if (!plans[slot]) continue;
        const old = plans[slot];
        // 保留时间与位置，换更靠后的时间避免与 P24 双链挤在同一秒
        const baseT = Math.max(60, Number(old.time) || (70 + i * 34));
        const used = plans.some((q, j) => j !== slot && q && Math.abs((q.time || 0) - (baseT + i * 3)) < 2);
        plans[slot] = { kind: starts[i], time: baseT + i * 3 + (used ? 5 : 0), spot: this._spot() };
      }
    }
    return plans;
  };
  const origApply = RunEvents.prototype._applyChoiceOption;
  RunEvents.prototype._applyChoiceOption = function p25Apply(ev, hit, game) {
    const opt = hit && hit.opt;
    const r = origApply.apply(this, arguments);
    if (opt && opt.chainDone && ['tideBell', 'inkMarket', 'boneChart'].includes(opt.chainDone)) {
      _p25LastChainDone = { kind: opt.chainDone, at: Date.now() };
      if (game) { const st = p25GameState(game); st.chainDone = (st.chainDone || []); if (!st.chainDone.includes(opt.chainDone)) st.chainDone.push(opt.chainDone); }
    }
    return r;
  };
}

// 鱼群：新敌人/词缀初始化与受击状态监视（也拦截 P24 武器直接扣血的情况）
function installFish() {
  const origMake = FishSchool.prototype._makeKind;
  FishSchool.prototype._makeKind = function p25MakeKind(x, y, forceKind, stage, hpMul = 1, forceAffix = null) {
    const biome = this.biome || '';
    if (!forceKind && biome === 'abysseye' && (stage | 0) >= 0 && this.rand() < 0.5) {
      forceKind = P25_ENEMIES[Math.floor(this.rand() * P25_ENEMIES.length)];
    } else if (!forceKind && biome !== 'abysseye' && (stage | 0) >= 2 && this.rand() < 0.22) {
      if (!forceKind) forceKind = this.rand() < 0.5 ? P25_ENEMIES[Math.floor(this.rand() * P25_ENEMIES.length)] : forceKind;
    }
    if (forceKind && P25_ENEMIES.includes(forceKind) && forceAffix == null && this.rand() < 0.22) {
      forceAffix = P25_AFFIXES[Math.floor(this.rand() * P25_AFFIXES.length)];
    }
    const f = origMake.call(this, x, y, forceKind, stage, hpMul, forceAffix);
    if (!f) return f;
    if (P25_ENEMIES.includes(f.kind)) {
      f.p25Enemy = f.kind;
      if (f.kind === 'mirrorJelly') f.p25MirrorCharges = 1;
      if (f.kind === 'anchorCrab') f.p25CrabCd = 2.8 + this.rand() * 2;
      if (f.kind === 'choirEel') f.p25Choir = 1;
      if (f.kind === 'voidCod') f.p25Void = 1;
      // 出生预警：先在边缘亮 1.1s 来袭环并定身，不凭空糊脸，也方便玩家识别新敌
      f.frozenT = Math.max(f.frozenT || 0, 0.95);
      f.spawnTell = Math.max(f.spawnTell || 0, 1.1);
      f.tel = Math.max(f.tel || 0, 0.6);
    }
    if (f.affix && P25_AFFIXES.includes(f.affix)) {
      if (f.affix === 'mirror') f.p25MirrorCharges = 1;
      if (f.affix === 'frostbind') f.p25FrostCd = 1.5;
      if (f.affix === 'sealstone') f.p25SealCd = 1.2;
      if (f.affix === 'mimic') { f.p25Mimic = 1; f.p25Revealed = 0; }
      if (f.affix === 'tideHeart') f.p25Heart = 1;
      if (f.affix === 'lampDraw') f.p25LampDraw = 1;
    }
    if (f.affix && forceAffix && CONFIG.fish.affixes[forceAffix]) {
      const A = CONFIG.fish.affixes[forceAffix];
      if (A.hp) { f.maxHp *= A.hp; f.hp *= A.hp; }
    }
    f.p25MarkT = 0; f.p25StarMark = 0; f.p25FrostCd = f.p25FrostCd || 0;
    f.spawnGrace = Math.min(f.spawnGrace || 0, 0.35);
    return f;
  };
  const origUpdate = FishSchool.prototype.update;
  FishSchool.prototype.update = function p25FishUpdate(dt) {
    const r = origUpdate.apply(this, arguments);
    // P24 武器直接扣血时，用 hitFlash 跳变监视新敌人词缀
    const fs = this.fishes || [];
    for (const f of fs) {
      if (!f || f.dead) continue;
      if (f.hitFlash > 0.82 && f._p25PrevFlash <= 0.82) {
        if (f.p25MirrorCharges > 0) {
          f.p25MirrorCharges = 0; f.hp = Math.min(f.maxHp, f.hp + f.maxHp * 0.18); f.p25MirrorFlash = 0.4;
        }
        if (f.affix === 'frostbind' && !(f.p25FrostCd > 0) && this.gameRef && this.gameRef._p25s) {
          f.p25FrostCd = 2.8;
          p25AddZone(this.gameRef, { id: 0, ship: this.gameRef.players && this.gameRef.players[0] && this.gameRef.players[0].ship }, { type: 'frost', x: f.x, y: f.y, r: 48, t: 2.4, tick: 0.5, dmg: 0, slow: 0.42, color: '#a8e6ff' });
        }
        if (f.p25Mimic && !f.p25Revealed) { f.p25Revealed = 1; f.p25MimicBreak = 0.6; }
      }
      f._p25PrevFlash = f.hitFlash;
    }
    return r;
  };
}

// ── Game 原型包装 ──
function installGame() {
  const origMakePlayer = Game.prototype._makePlayer;
  Game.prototype._makePlayer = function p25MakePlayer() {
    const p = origMakePlayer.apply(this, arguments);
    if (p) { ensureP25Weapons(p); p._p25gameRef = this.p25BindRef ? this : p._p25gameRef; }
    return p;
  };
  const origReset = Game.prototype._resetRun;
  Game.prototype._resetRun = function p25Reset() {
    const r = origReset.apply(this, arguments);
    const mode = p25ModeId(this);
    if (mode === 'coop_kraken') { this._p25ModeOverride = 'coop_kraken'; }
    if (mode === 'expedition') { this._p25ModeOverride = 'expedition'; if (!this._p25Exp) this._p25Exp = { stage: 0, carry: null }; }
    for (const p of this.players || []) { if (p) { ensureP25Weapons(p); p._p25gameRef = this; } }
    p25ApplyLoadout(this);
    p25GameState(this).t = 0;
    if ((this.contracts || this.contractBoard)) (this.contracts || this.contractBoard).accepted && this._p25HookBoard && this._p25HookBoard();
    if (this.mapGen && this.mapGen.map) {
      const sty = this.mapGen.map.styleId;
      // 归墟首次发现入队（后续 update 里显示）
    }
    return r;
  };
  const origStart = Game.prototype.startRun;
  Game.prototype.startRun = function p25Start() {
    const mode = p25ModeId(this);
    if (mode === 'expedition') {
      this._p25ModeOverride = 'expedition';
      if (!this._p25Exp) { const ck = readCamp(); this._p25Exp = ck ? { stage: ck.stage | 0, carry: ck.carry, maxHpAdd: ck.maxHpAdd || 0 } : { stage: 0, carry: null }; this._p25Carry = ck ? ck.carry : null; }
      const stage = clamp(this._p25Exp.stage | 0, 0, 2);
      this._worldStyle = P25_EXP_MAPS[stage]; this._p25ForceStyle = true; this._worldReady = false; this._bake = null;
    } else if (mode === 'coop_kraken') {
      this._p25ModeOverride = 'coop_kraken';
      this._worldStyle = 'guixu'; this._p25ForceStyle = true; this._worldReady = false; this._bake = null;
    } else if (this._worldRegion === 'guixu') {
      this._worldStyle = 'guixu';
    } else if (!this._worldRegion) {
      this._p25Exp = null; this._p25Carry = null; this._p25ModeOverride = null;
    }
    return origStart.apply(this, arguments);
  };
  // 打击卡顿 P0：彻底取消命中冻结帧（hitstop 始终为 0），同时不做任何镜头抖动/缩放脉冲（屏幕保持稳定）。
  // 打击反馈改由敌人闪白、局部命中环/火花、伤害数字与冲击音承担。
  const origHitstop = Game.prototype._applyHitstop;
  Game.prototype._applyHitstop = function p25Hitstop(sec) {
    this.hitstop = 0; this._hitstopLock = 0;
    return 0;
  };
  const origUpdate = Game.prototype.update;
  Game.prototype.update = function p25Update(dt) {
    // 兜底：任何旧逻辑直接写 hitstop 也当帧清零，保证主循环不被冻结
    this.hitstop = 0; this._hitstopLock = 0;
    if (!this._p25TapWrapped && this.input) {
      this._p25TapWrapped = true;
      const base = this.input.onTap;
      this.input.onTap = (x, y, primary = true) => {
        if (P25UI && P25UI.tap && P25UI.tap(this, x, y, primary)) return;
        if (base) return base(x, y, primary);
      };
    }
    const st = p25GameState(this);
    if (st.camp) { // 营地界面期间冻结战斗更新，只走 UI 计时
      if (P25UI && P25UI.update) P25UI.update(this, dt);
      return;
    }
    if (st.discActive && st.discActive.blocking) { // 初见图鉴大卡：读完再开船
      if (P25UI && P25UI.update) P25UI.update(this, dt);
      return;
    }
    if (this.scene === 'game' && this.players) {
      for (const p of this.players) { if (p) { p._p25gameRef = this; if (p.ship) { p.ship.p25SpeedMul = p.ship.p25SpeedMul || 1; } } }
    }
    const r = origUpdate.apply(this, arguments);
    this.hitstop = 0;
    // 屏幕不抽动：每帧渲染前清零相机位移/缩放脉冲（双保险，相机方法也已接管为无操作）
    try { if (this.camera) { this.camera.shake = 0; this.camera.kickX = 0; this.camera.kickY = 0; this.camera.punchK = 0; } } catch (e) {  }
    if (this.scene === 'game' && !this.online) {
      try { p25AfterUpdate(this, dt); } catch (e) { if (!this._p25Err) this._p25Err = String(e && e.stack || e); }
    }
    if (P25UI && P25UI.update) { try { P25UI.update(this, dt); } catch (e) {  } }
    // 首次进入时给 input.onTap 包一层 UI 优先
    if (!this._p25TapWrapped && this.input) {
      this._p25TapWrapped = true;
      const base = this.input.onTap;
      this.input.onTap = (x, y, primary = true) => {
        if (P25UI && P25UI.tap && P25UI.tap(this, x, y, primary)) return;
        if (base) return base(x, y, primary);
      };
    }
    return r;
  };
  function p25AfterUpdate(g, dt) {
    const st = p25GameState(g);
    st.t += dt;
    if (g.fishSchool) g.fishSchool.gameRef = g;
    const fs = (g.fishSchool && g.fishSchool.fishes) || [];
    // 新敌人行为 + 词缀行为
    const p0 = (g.players || [])[0]; const s0 = p0 && p0.ship;
    if (s0) {
      let choirAlive = 0; const choirs = [];
      for (const f of fs) if (f && !f.dead && f.kind === 'choirEel') { choirAlive++; choirs.push(f); }
      for (const f of fs) {
        if (!f || f.dead) continue;
        if (f.kind === 'anchorCrab' && s0.hp > 0) {
          f.p25CrabCd = (f.p25CrabCd == null ? 2.5 : f.p25CrabCd) - dt;
          if (f.p25CrabCd <= 0) {
            const dx = f.x - s0.x, dy = f.y - s0.y, d = hyp(dx, dy);
            if (d < 320 && d > 40) { s0.vx += dx / d * 135; s0.vy += dy / d * 135; f.p25CrabPulse = 0.6; p25Ring(g, f.x, f.y, 46, '#d8a86a', 0.4); }
            f.p25CrabCd = 4.5 + Math.random() * 1.5;
          }
          if (f.p25CrabPulse > 0) f.p25CrabPulse -= dt;
        }
        if (f.kind === 'voidCod' && s0.hp > 0 && hyp(f.x - s0.x, f.y - s0.y) < 230) p0.p25DarkT = 0.35;
        if (f.p25LampDraw && s0.hp > 0) { const dx = s0.x - f.x, dy = s0.y - f.y, d = hyp(dx, dy) || 1; if (d > 40) { f.x += dx / d * 38 * dt; f.y += dy / d * 38 * dt; } }
        if (f.affix === 'sealstone' && s0.hp > 0) {
          f.p25SealCd = (f.p25SealCd == null ? 1.0 : f.p25SealCd) - dt;
          if (f.p25SealCd <= 0) { f.p25SealCd = 1.8; if (hyp(f.x - s0.x, f.y - s0.y) < 420) p25AddZone(g, p0, { type: 'stone', x: f.x, y: f.y, r: 34, t: 3.2, tick: 0.5, dmg: 0, slow: 0.28, color: '#b8a890' }); }
        }
        if (f.kind === 'choirEel' && choirAlive >= 2) {
          f.p25ChoirPulse = (f.p25ChoirPulse || 0) + dt;
          if (f.p25ChoirPulse > 0.8) { f.p25ChoirPulse = 0; p25Ring(g, f.x, f.y, 46, '#9de0c8', 0.5, { width: 1.5 }); }
          f.p25ChoirOn = 1;
        } else if (f.kind === 'choirEel') f.p25ChoirOn = 0;
        if (f.p25HasteT > 0) { f.p25HasteT -= dt; }
        if (f.freezeT > 0) { f.freezeT -= dt; }
        if (f.p25FrostCd > 0) f.p25FrostCd -= dt;
        if (f.p25MimicBreak > 0) f.p25MimicBreak -= dt;
      }
    }
    // 玩家：契约/船规/新武器/舰装/区域
    for (const p of g.players || []) {
      if (!p || !p.ship) continue;
      const acc = (g.contracts || g.contractBoard) && (g.contracts || g.contractBoard).accepted;
      if (acc && acc.has('saltPact')) p.ship.p25SpeedMul = Math.max(p.ship.p25SpeedMul || 1, 1.15);
      if (acc && acc.has('driftPact')) p.ship.p25SpeedMul = Math.max(p.ship.p25SpeedMul || 1, 1.10);
      p25UpdatePlayer(g, p, dt);
      ensureP25Weapons(p); p._p25gameRef = g;
      p25WeaponTick(g, p, p.tidehook, 'tidehook', dt);
      p25WeaponTick(g, p, p.tidebrand, 'tidebrand', dt);
    }
    updateP25Bolts(g, p0, dt);
    p25UpdateZonesAndFx(g, dt);
    // 预存区域持续效果（冰霜/石印/潮盾）
    const stz = st.zones || [];
    for (const z of stz) {
      if (z.type === 'frost' || z.type === 'stone') {
        const fs2 = (g.fishSchool && g.fishSchool.fishes) || [];
        for (const f of fs2) { if (!f || f.dead) continue; const dx = f.x - z.x, dy = f.y - z.y; if (dx * dx + dy * dy < z.r * z.r) f.slowT = Math.max(f.slowT || 0, 0.3); }
      }
    }
    p25DiscoveryScan(g);
    p25AudioUpdate(g, dt);
    // 成就与进度捕获
    if (p0 && p0.ship) {
      if (p0.tidehook && p0.tidehook.evolved) p25UnlockedAch(g, 'p25_evolve_tidehook');
      if (p0.tidebrand && p0.tidebrand.evolved) p25UnlockedAch(g, 'p25_evolve_tidebrand');
      const refN = (p0.p25Refits || []).length; if (refN >= 3) p25UnlockedAch(g, 'p25_refit_three');
      const relicN = (p0.items || []).filter((id) => P25_ITEMS.includes(id)).length; if (relicN >= 5) p25UnlockedAch(g, 'p25_abyss_relics');
      if (st.chainDone && st.chainDone.length) p25UnlockedAch(g, 'p25_chain_complete');
    }
    // 契约计时器：潮汐税契与盐契已按 22/18 秒使用同一个 contractT 会互相污染，独立修正
    if ((g.contracts || g.contractBoard) && (g.contracts || g.contractBoard).accepted && p0) {
      const acc = (g.contracts || g.contractBoard).accepted;
      if (acc.has('tideTax') && !st.taxInited) { st.taxInited = true; }
    }
  }
  function updateP25Bolts(g, p, dt) {
    const st = p25GameState(g); const bs = st.bolts || (st.bolts = []);
    for (let i = bs.length - 1; i >= 0; i--) {
      const b = bs[i]; b.t -= dt; if (b.t <= 0) { bs.splice(i, 1); continue; }
      const nx = b.x + b.vx * dt, ny = b.y + b.vy * dt;
      let hitAny = false; const hitList = b.hit || (b.hit = []);
      const fs = (g.fishSchool && g.fishSchool.fishes) || [];
      for (const f of fs) {
        if (!f || f.dead || hitList.includes(f)) continue;
        if (b.src === 'whalebone' || b.src === 'whaleboneSpine') {
          if (Math.abs(f.x - nx) > 32 || Math.abs(f.y - ny) > 32) continue;
        } else if (hyp(f.x - nx, f.y - ny) > 26 + (f.r || 12) * 0.4) continue;
        hitList.push(f);
        if (b.src === 'tidebrand') {
          f.p25MarkT = Math.max(f.p25MarkT || 0, 3.6);
          p25BoltResolve(g, p, b, f);
        } else {
          p25Damage(g, p, f, b.dmg, b.src);
          if (b.src === 'whalebone' || b.src === 'whaleboneSpine') g.sound && g.sound.play && g.sound.play('p25_whaleHit');
        }
        if (b.src === 'tidebrand') {
          if (p && p.tidebrand && p.tidebrand.evolved && f.hp / Math.max(1, f.maxHp || f.hp) <= 0.35 && !f.boss) {
            // 处决：直接击杀，渊瞳猎印
            if (!f.dead) { f.hp = 0; f.dead = true; g.events.push({ type: 'kill', x: f.x, y: f.y, score: 1, playerId: p.id, xp: (CONFIG.fish.kinds[f.kind] || {}).xp || 1, kind: f.kind, damage: b.dmg, src: 'evolveTidebrand' }); if (st) st.kills = (st.kills || 0) + 1; g.sound && g.sound.play && g.sound.play('p25_execute'); p25Ring(g, f.x, f.y, 40, '#b79cff', 0.45, { width: 3 }); }
          }
        }
        b.pierce--;
        if (b.pierce < 0) { hitAny = true; break; }
      }
      if (hitAny) { p25Ring(g, nx, ny, 24, b.color || '#e8dcc0', 0.2); bs.splice(i, 1); continue; }
      b.x = nx; b.y = ny;
      const m = g.mapGen && g.mapGen.map; if (m && (b.x < 0 || b.y < 0 || b.x > m.width || b.y > m.height)) bs.splice(i, 1);
    }
  }
  // 选卡：注入 P25 新武器/进化/搭档
  const origOpen = Game.prototype._openChoices;
  Game.prototype._openChoices = function p25Open(player, opts) {
    const p = player || (this.players && this.players[0]);
    const r = origOpen.apply(this, arguments);
    if (p && !this.online) { try { p25InjectChoices(this, p); } catch (e) {  } }
    return r;
  };
  // 新武器卡牌映射到临时已知组件走完原选卡流程
  const origPick = Game.prototype._pickChoice;
  Game.prototype._pickChoice = function p25Pick(idx) {
    const lv = this.levelup; if (!lv || !lv.active || !Array.isArray(lv.choices)) return origPick.apply(this, arguments);
    const ch = lv.choices[idx]; if (!ch) return origPick.apply(this, arguments);
    const p = this.players[lv.playerId ?? 0] || this.players[0];
    const id = String(ch.id || '');
    const isNewWeapon = (id === 'tidehook' || id === 'tidebrand') && !ch.evolve;
    const isNewEvo = id === 'evolveTidehook' || id === 'evolveTidebrand';
    if (!isNewWeapon && !isNewEvo) return origPick.apply(this, arguments);
    if (!this._choiceLegal(p, ch)) { this._legalizePanel(p); return false; }
    const savedFrost = p.weapons.frostlance | 0;
    const compF = p.frostlance;
    const origSet = compF && compF.setLevel;
    let r;
    const origLegal = this._choiceLegal;
    this._choiceLegal = () => true;
    try {
      if (isNewWeapon) {
        if (compF) compF.setLevel = function () {};
        lv.choices[idx] = { ...ch, id: 'frostlance', kind: 'frostlance' };
        r = origPick.call(this, idx);
      } else {
        const evo = EVO_BY_CARD[id];
        const tmpId = id === 'evolveTidehook' ? '__p25EvoTidehook' : '__p25EvoTidebrand';
        EVO_BY_CARD[tmpId] = { weapon: evo.weapon, branch: false };
        lv.choices[idx] = { ...ch, id: tmpId, kind: evo.weapon };
        ensureP25Weapons(p);
        r = origPick.call(this, idx);
        delete EVO_BY_CARD[tmpId];
      }
    } finally {
      this._choiceLegal = origLegal;
      lv.choices[idx] = ch;
      if (compF && origSet) compF.setLevel = origSet;
      if (p && p.frostlance && compF) { p.weapons.frostlance = savedFrost; try { compF.setLevel(savedFrost); } catch (e) {  } }
    }
    if (r && p) {
      ensureP25Weapons(p);
      if (isNewWeapon) {
        const cur = (p.weapons[id] | 0) + 0;
        p.weapons[id] = Math.min(CONFIG.weapons[id].maxLevel, Math.max(1, cur + 1));
        p[id].setLevel(p.weapons[id]);
        if (this.hud && this.hud.onEvent) this.hud.onEvent({ type: 'banner', text: `获得新武器 · ${CONFIG.weapons[id].name} Lv${p.weapons[id]}`, color: '#93b8ff' });
        this._p25RefreshChoices && this._p25RefreshChoices();
      } else {
        // _evolve 已由原流程调用
      }
      try { this._syncWeaponMods && this._syncWeaponMods(p); } catch (e) {  }
    }
    return r;
  };
  // 新遗物使用
  const origUse = Game.prototype._useItem;
  Game.prototype._useItem = function p25Use(p, idx = 0) {
    const before = p && Array.isArray(p.items) ? p.items[idx] : (p && p.items && p.items[0]);
    const knownBefore = before && !P25_ITEMS.includes(before) && !Array.isArray(p.items);
    // 原函数会 splice 掉道具；用快照判断本次被使用的 kind
    let usedKind = null;
    if (p && Array.isArray(p.items)) { const copy = p.items.slice(); const origSplice = p.items.splice.bind(p.items); p.items.splice = (...a) => { const out = origSplice(...a); if (out && out.length) usedKind = out[0]; return out; }; try { const r = origUse.apply(this, arguments); if (usedKind && P25_ITEMS.includes(usedKind)) p25UseItem(this, p, usedKind); return r; } finally { p.items.splice = origSplice; } }
    return origUse.apply(this, arguments);
  };
  // _evoPathList：新武器要求 Lv5（比旧武器 Lv2 更后期、配搭档被动）
  const origPath = Game.prototype._evoPathList;
  Game.prototype._evoPathList = function p25Path() {
    const out = origPath.apply(this, arguments);
    for (const row of out) { if (row && (row[1] === 'tidehook' || row[1] === 'tidebrand')) row[3] = 5; }
    return out;
  };
  // _choiceLegal 使用 _evoPathList 的 needW 已自动兼容；额外拦一下 active 满员情况由原逻辑处理
  // _gainXp：双月契经验 +30%
  const origGainXp = Game.prototype._gainXp;
  Game.prototype._gainXp = function p25GainXp(player, amount) {
    const acc = (this.contracts || this.contractBoard) && (this.contracts || this.contractBoard).accepted;
    if (acc && acc.has('twinMoon')) amount *= (CONTRACTS.twinMoon.effect.xpMul || 1.3);
    return origGainXp.call(this, player, amount);
  };
  // 打击时序性能：p25Update 中每帧已有 dt；记录帧统计用于报告
  // 结算：远征营地、成就、进度、归墟通关
  const origFinish = ContractGame.prototype._finishRun;
  ContractGame.prototype._finishRun = function p25Finish(win) {
    const st = p25GameState(this);
    const mode = p25ModeId(this);
    const p0 = (this.players || [])[0];
    const style = mapStyleOf(this);
    const wasExp = mode === 'expedition' && !!this._p25Exp;
    const expStage = wasExp ? (this._p25Exp.stage | 0) : 0;
    const r = origFinish.apply(this, arguments);
    const p = p0;
    if (!p) return r;
    try {
      if (win) {
        if (wasExp) { const camped = onExpeditionWin(this, p, expStage); if (camped) { try { if (this.result) { this.result.active = false; this.result.close && this.result.close(); } } catch (e) {  } this.scene = 'game'; this.paused = false; this._p25CampHold = true; return r; } }
        else {
          p25NoteProgress({ clear: style !== '' && !String(style).startsWith('contract'), win: true, shipId: (p0 && p0.ship && p0.ship.shipId) || '' });
          if (style === 'guixu') { p25UnlockedAch(this, 'p25_guixu_clear'); p25UnlockedAch(this, 'p25_abysseye_slay'); }
          if (p0 && p0.ship && p0.ship.shipId === 'ship_tidesong') p25UnlockedAch(this, 'p25_tidesong_win');
          if (p0 && p0.ship && p0.ship.shipId === 'ship_whalebone') p25UnlockedAch(this, 'p25_whalebone_win');
          if (mode === 'coop_kraken') p25UnlockedAch(this, 'p25_kraken_clear');
        }
      }
      if (p0 && p0.tidehook && p0.tidehook.evolved) p25UnlockedAch(this, 'p25_evolve_tidehook');
      if (p0 && p0.tidebrand && p0.tidebrand.evolved) p25UnlockedAch(this, 'p25_evolve_tidebrand');
      if (p0 && (p0.p25Refits || []).length >= 3) p25UnlockedAch(this, 'p25_refit_three');
      if (p0 && (p0.items || []).filter((id) => P25_ITEMS.includes(id)).length >= 5) p25UnlockedAch(this, 'p25_abyss_relics');
      if (st.chainDone && st.chainDone.length) p25UnlockedAch(this, 'p25_chain_complete');
    } catch (e) {  }
    return r;
  };
  const origToMenu = Game.prototype._toMenu;
  Game.prototype._toMenu = function p25ToMenu() {
    // 远征中途退出：不丢已保存营地检查点（只保存阶段边界）
    const st = this._p25s;
    if (st && st.camp) { p25SaveCamp(st.camp); st.camp = null; }
    this._p25ModeOverride = null; this._p25Exp = null; this._p25Carry = null; this._p25ForceStyle = false;
    return origToMenu.apply(this, arguments);
  };
  const origRender = ContractGame.prototype.render;
  ContractGame.prototype.render = function p25Render() {
    const r = origRender.apply(this, arguments);
    try { if (P25UI && P25UI.render) P25UI.render(this, this.ctx); } catch (e) { if (!this._p25UiErr) this._p25UiErr = String(e && e.stack || e); }
    return r;
  };
  // 结算页：把 P25 成就写入展示名
  try { /* namesOf 将读取 ACHIEVEMENTS 动态 BY_ID 不可见；在 p25ui 的结算区自行展示 */ } catch (e) {  }
}

export function installGameHooks() {
  installBoss();
  installFish();
  installContracts();
  installEvents();
  installGame();
}

export { p25WeaponTick, p25Damage, p25ApplyLoadout, grantRandomRelic, captureCarry, readCamp };