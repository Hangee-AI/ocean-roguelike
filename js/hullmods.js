// P21-03 船体改造运行时（8 件）：数据/卡面在 codexdata.HULL_MODS + CONFIG.hullmods。
// 只改本船的动作/站位/风险，不做纯属性卡；每件在船上都有持久构件（ship.js _drawHullMods）。
import { CONFIG } from './config.js';
import { HULL_MODS, HULL_MOD_ORDER } from './codexdata.js';
import { fishDamageMul } from './content.js';
import { applyStatus } from './statuses.js';

const TWO_PI = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function initHullMods(player) {
  if (!player) return;
  player.hullMods = {};
  player.hullModState = {
    ramPulse: 0,
    launchPrev: false,
    launchCd: 0,
    launchPulse: 0,
    squallPrev: false,
    squallT: 0,
    squallDrop: 0,
    hookT: 1.2,
    hook: null,
    wakeDrop: 0,
    wakes: [],
    counterCd: 0,
    counterPulse: 0,
    ramShotCd: 0,
    ramShotPulse: 0,
    stillT: 0,
    anchorCd: 0,
    anchorPulse: 0,
    pickedFx: 0,
  };
}

export function hullModSpeedBonus(p) {
  if (!p || !p.hullMods || !p.hullMods.squallSail || !p.hullModState) return 0;
  const cfg = (CONFIG.hullmods || {}).squallSail || {};
  return p.hullModState.squallT > 0 ? (cfg.speed || 0) : 0;
}

export function applyHullMod(p, id) {
  if (!p || !HULL_MODS[id]) return false;
  if (!p.hullMods) p.hullMods = {};
  if (!p.hullModState) initHullMods(p);
  p.hullMods[id] = 1;
  p.hullModState.pickedFx = 1;
  // 首次拿到的改造立刻给一次可用窗口（不靠纯数值，给动作）
  if (id === 'winchHook') p.hullModState.hookT = 0.4;
  if (id === 'wakeRudder') p.hullModState.wakeDrop = 0;
  if (id === 'anchorPulse') p.hullModState.anchorCd = 0;
  return true;
}

export function hullModList(p) {
  if (!p || !p.hullMods) return [];
  return HULL_MOD_ORDER.filter((id) => p.hullMods[id]);
}

function damageFish(game, p, f, dmg, src) {
  if (!f || f.dead) return false;
  const real = Math.max(1, Math.round(dmg * fishDamageMul(f)));
  f.hp -= real;
  f.hitFlash = 1;
  let killed = false;
  if (f.hp <= 0) {
    f.dead = true;
    killed = true;
    game.events.push({
      type: 'kill', x: f.x, y: f.y, score: CONFIG.fish.score,
      playerId: p.id, xp: (CONFIG.fish.kinds[f.kind] || {}).xp || 1,
      kind: f.kind, damage: real, src,
    });
  } else {
    game.events.push({ type: 'hit', x: f.x, y: f.y, damage: real, src, playerId: p.id });
  }
  return killed;
}

function triggerLaunch(game, p, s, m) {
  const st = p.hullModState;
  const fishes = game.fishSchool.fishes;
  const R = m.radius || 150;
  let n = 0;
  for (const f of fishes) {
    if (!f || f.dead) continue;
    const dx = f.x - s.x, dy = f.y - s.y;
    const rr = R + (f.radius || 0);
    const d2 = dx * dx + dy * dy;
    if (d2 > rr * rr) continue;
    const d = Math.sqrt(d2) || 1;
    if (!f.knockImmune) {
      f.x += (dx / d) * (m.knock || 80);
      f.y += (dy / d) * (m.knock || 80);
    }
    f.slowT = Math.max(f.slowT || 0, 0.5);
    damageFish(game, p, f, m.dmg || 12, 'hullLaunch');
    n++;
  }
  if (n > 0) {
    st.launchCd = m.cd || 0.8;
    st.launchPulse = 0.42;
    game.events.push({ type: 'hullPulse', kind: 'launch', x: s.x, y: s.y, r: R, playerId: p.id });
  }
}

function triggerCounter(game, p, s, m) {
  const st = p.hullModState;
  const fishes = game.fishSchool.fishes;
  const R = m.radius || 150;
  let n = 0;
  for (const f of fishes) {
    if (!f || f.dead) continue;
    const dx = f.x - s.x, dy = f.y - s.y;
    const rr = R + (f.radius || 0);
    const d2 = dx * dx + dy * dy;
    if (d2 > rr * rr) continue;
    const d = Math.sqrt(d2) || 1;
    if (!f.knockImmune) {
      f.x += (dx / d) * (m.knock || 34);
      f.y += (dy / d) * (m.knock || 34);
    }
    f.slowT = Math.max(f.slowT || 0, 0.45);
    damageFish(game, p, f, m.dmg || 14, 'hullCounter');
    n++;
  }
  st.counterCd = m.cd || 2.4;
  st.counterPulse = 0.4;
  if (m.heal > 0 && p.ship && p.ship.hp > 0) {
    p.ship.hp = Math.min(p.ship.maxHp, p.ship.hp + p.ship.maxHp * m.heal);
  }
  game.events.push({ type: 'hullPulse', kind: 'counter', x: s.x, y: s.y, r: R, n, playerId: p.id });
  return n;
}

// 受击瞬间由 game.js 的 shipHit 事件分支调用（只在本船活着且冷却好时反震）
export function onShipHit(p, game, e) {
  if (!p || p.wreck || !p.ship || p.ship.hp <= 0) return 0;
  if (!p.hullMods || !p.hullMods.counterPlating) return 0;
  const st = p.hullModState || (initHullMods(p), p.hullModState);
  if (st.counterCd > 0) return 0;
  const m = (CONFIG.hullmods || {}).counterPlating || {};
  return triggerCounter(game, p, p.ship, m);
}

function triggerAnchor(game, p, s, m) {
  const st = p.hullModState;
  const fishes = game.fishSchool.fishes;
  const R = m.radius || 170;
  let n = 0;
  for (const f of fishes) {
    if (!f || f.dead) continue;
    const dx = f.x - s.x, dy = f.y - s.y;
    const rr = R + (f.radius || 0);
    const d2 = dx * dx + dy * dy;
    if (d2 > rr * rr) continue;
    f.stunT = Math.max(f.stunT || 0, m.stun || 1.0);
    f.slowT = Math.max(f.slowT || 0, 0.8);
    damageFish(game, p, f, m.dmg || 12, 'hullAnchor');
    n++;
  }
  st.anchorCd = m.cd || 4.0;
  st.anchorPulse = 0.55;
  st.stillT = 0;
  if (m.heal > 0 && s.hp > 0) {
    s.hp = Math.min(s.maxHp, s.hp + s.maxHp * m.heal);
  }
  game.events.push({ type: 'hullPulse', kind: 'anchor', x: s.x, y: s.y, r: R, n, playerId: p.id });
}

function updateOne(dt, game, p) {
  const s = p.ship;
  const mods = p.hullMods || {};
  const st = p.hullModState || (initHullMods(p), p.hullModState);
  const HM = CONFIG.hullmods || {};
  const fishes = game.fishSchool.fishes || [];
  const now = game.director ? game.director.time : 0;
  const ramming = (s.ramming || 0) > 0;
  const dashing = (s.dashT || 0) > 0;
  const dashActive = ramming || dashing;
  const fwdX = Math.cos(s.angle || 0), fwdY = Math.sin(s.angle || 0);

  st.ramPulse = Math.max(0, st.ramPulse - dt);
  st.launchCd = Math.max(0, st.launchCd - dt);
  st.launchPulse = Math.max(0, st.launchPulse - dt);
  st.counterCd = Math.max(0, st.counterCd - dt);
  st.counterPulse = Math.max(0, st.counterPulse - dt);
  st.ramShotCd = Math.max(0, st.ramShotCd - dt);
  st.ramShotPulse = Math.max(0, st.ramShotPulse - dt);
  st.anchorCd = Math.max(0, st.anchorCd - dt);
  st.anchorPulse = Math.max(0, st.anchorPulse - dt);
  st.pickedFx = Math.max(0, st.pickedFx - dt);

  // 1) 破浪撞艏：船头常驻撞击，主动用船头怼鱼
  if (mods.ramBow) {
    const m = HM.ramBow || {};
    const reach = (s.radius || 19) * 1.15 + 16;
    const bx = s.x + fwdX * reach * 0.72;
    const by = s.y + fwdY * reach * 0.72;
    for (const f of fishes) {
      if (!f || f.dead) continue;
      if (now - (f._hmRamAt == null ? -99 : f._hmRamAt) < (m.cd || 1.0)) continue;
      const rr = reach * 0.62 + (f.radius || 0);
      const dx = f.x - bx, dy = f.y - by;
      if (dx * dx + dy * dy > rr * rr) continue;
      f._hmRamAt = now;
      const dmg = (m.dmg || 12) * (dashActive ? (m.dashMul || 2) : 1);
      const nx = dx || fwdX, ny = dy || fwdY;
      const nl = Math.hypot(nx, ny) || 1;
      if (!f.knockImmune) {
        f.x += (nx / nl) * (m.knock || 26);
        f.y += (ny / nl) * (m.knock || 26);
      }
      applyStatus(f, 'wet', {
        stacks: 1, events: game.events, playerId: p.id,
        mods: s.statusMods, x: f.x, y: f.y,
      });
      damageFish(game, p, f, dmg, 'hullRam');
      st.ramPulse = 0.22;
      game.events.push({ type: 'hullPulse', kind: 'ram', x: bx, y: by, r: 34, playerId: p.id });
    }
  }

  // 2) 倒钩拖索：把最近鱼勾到船头前定身
  if (mods.winchHook) {
    const m = HM.winchHook || {};
    if (st.hook) {
      const hk = st.hook;
      hk.t += dt;
      if (!hk.fish || hk.fish.dead) {
        st.hook = null;
      } else {
        const tx = s.x + fwdX * (m.pullTo || 110);
        const ty = s.y + fwdY * (m.pullTo || 110);
        const k = clamp(hk.t / (hk.dur || 0.38), 0, 1);
        const e = k * k * (3 - 2 * k);
        hk.fish.x = hk.sx + (tx - hk.sx) * e;
        hk.fish.y = hk.sy + (ty - hk.sy) * e;
        hk.tx = tx; hk.ty = ty;
        if (k >= 1) {
          hk.fish.stunT = Math.max(hk.fish.stunT || 0, m.stun || 0.9);
          applyStatus(hk.fish, 'wet', {
            stacks: 1, events: game.events, playerId: p.id,
            mods: s.statusMods, x: hk.fish.x, y: hk.fish.y,
          });
          damageFish(game, p, hk.fish, m.dmg || 6, 'hullHook');
          game.events.push({ type: 'hullPulse', kind: 'hookHit', x: hk.fish.x, y: hk.fish.y, r: 30, playerId: p.id });
          st.hook = null;
        }
      }
    } else {
      st.hookT -= dt;
      if (st.hookT <= 0) {
        st.hookT = m.interval || 4.5;
        let best = null, bd = (m.range || 280) ** 2;
        for (const f of fishes) {
          if (!f || f.dead) continue;
          const dx = f.x - s.x, dy = f.y - s.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < bd) { bd = d2; best = f; }
        }
        if (best) {
          const tx = s.x + fwdX * (m.pullTo || 110);
          const ty = s.y + fwdY * (m.pullTo || 110);
          st.hook = { fish: best, t: 0, dur: 0.38, sx: best.x, sy: best.y, tx, ty };
          game.events.push({ type: 'hullPulse', kind: 'hook', x: tx, y: ty, r: 26, playerId: p.id });
        }
      }
    }
  }

  // 3) 弹射甲板：冲刺/冲撞结束的瞬发弹飞（冲进鱼堆再弹射）
  if (mods.launchDeck) {
    if (dashActive) st.launchPrev = true;
    else if (st.launchPrev) {
      st.launchPrev = false;
      if (st.launchCd <= 0) triggerLaunch(game, p, s, HM.launchDeck || {});
    }
  }

  // 4) 冲阵折帆：冲刺后借风加速，船尾拖出推开鱼群的破浪带
  if (mods.squallSail) {
    const m = HM.squallSail || {};
    if (dashActive) st.squallPrev = true;
    else if (st.squallPrev) {
      st.squallPrev = false;
      st.squallT = Math.max(st.squallT, m.window || 1.2);
      st.squallDrop = 0;
    }
    if (st.squallT > 0) {
      st.squallT = Math.max(0, st.squallT - dt);
      st.squallDrop -= dt;
      if (st.squallDrop <= 0) {
        st.squallDrop = m.drop || 0.14;
        st.wakes.push({
          type: 'squall', x: s.x - fwdX * (s.radius || 19) * 0.9,
          y: s.y - fwdY * (s.radius || 19) * 0.9,
          r: m.wakeR || 58, life: m.wakeTime || 1.6, max: m.wakeTime || 1.6,
          push: m.push || 26, slowT: 0.35, seed: Math.random() * TWO_PI,
        });
        if (st.wakes.length > 28) st.wakes.shift();
      }
    }
  }

  // 7) 潮痕舵：航行时船尾留下潮痕，把追兵拖慢并轻吸向痕心（地形互动）
  if (mods.wakeRudder) {
    const m = HM.wakeRudder || {};
    st.wakeDrop -= dt;
    if (s.speedNorm > 0.15 && st.wakeDrop <= 0) {
      st.wakeDrop = m.drop || 0.12;
      st.wakes.push({
        type: 'wake', x: s.x - fwdX * (s.radius || 19) * 1.05,
        y: s.y - fwdY * (s.radius || 19) * 1.05,
        r: m.r || 64, life: m.life || 2.2, max: m.life || 2.2,
        push: 0, pull: m.pull || 16, slowT: m.slowT || 0.4, seed: Math.random() * TWO_PI,
      });
      const cap = m.max || 18;
      let wk = 0;
      for (const w of st.wakes) if (w.type === 'wake') wk++;
      while (wk > cap) {
        const idx = st.wakes.findIndex((w) => w.type === 'wake');
        if (idx < 0) break;
        st.wakes.splice(idx, 1);
        wk--;
      }
    }
  }

  // 水面/潮痕区结算：鱼进入被拖慢；破浪带额外外推，潮痕轻吸向痕心
  for (let i = st.wakes.length - 1; i >= 0; i--) {
    const w = st.wakes[i];
    w.life -= dt;
    if (w.life <= 0) { st.wakes.splice(i, 1); continue; }
    const rr = w.r * (w.type === 'squall' ? (0.55 + 0.45 * (w.life / w.max)) : (0.7 + 0.3 * (w.life / w.max)));
    for (const f of fishes) {
      if (!f || f.dead) continue;
      const dx = f.x - w.x, dy = f.y - w.y;
      const d2 = dx * dx + dy * dy;
      const hitR = rr + (f.radius || 0);
      if (d2 > hitR * hitR) continue;
      f.slowT = Math.max(f.slowT || 0, w.slowT || 0.35);
      if (w.type === 'squall' && w.push && !f.knockImmune) {
        const d = Math.sqrt(d2) || 1;
        f.x += (dx / d) * w.push * dt * 3.2;
        f.y += (dy / d) * w.push * dt * 3.2;
      } else if (w.pull) {
        const d = Math.sqrt(d2) || 1;
        f.x -= (dx / d) * w.pull * dt;
        f.y -= (dy / d) * w.pull * dt;
      }
    }
  }

  // 6) 冲阵炮闸：冲撞/冲刺期间遇到鱼即触发一轮额外舷炮齐射
  if (mods.ramBroadside && dashActive && st.ramShotCd <= 0) {
    const m = HM.ramBroadside || {};
    let hit = false;
    const bx = s.x + fwdX * 42, by = s.y + fwdY * 42;
    for (const f of fishes) {
      if (!f || f.dead) continue;
      const dx = f.x - bx, dy = f.y - by;
      const reach = (m.reach || 96) + (f.radius || 0);
      if (dx * dx + dy * dy > reach * reach) continue;
      const ang = Math.atan2(dy, dx);
      let da = ang - (s.angle || 0);
      da = Math.atan2(Math.sin(da), Math.cos(da));
      if (Math.abs(da) <= (m.arc || 1.15)) { hit = true; break; }
    }
    if (hit && p.cannon) {
      if (typeof p.cannon.extraVolley === 'function') p.cannon.extraVolley(game.events);
      else if (typeof p.cannon._fire === 'function') p.cannon._fire(game.events);
      st.ramShotCd = m.cd || 1.8;
      st.ramShotPulse = 0.3;
      game.events.push({ type: 'hullPulse', kind: 'gate', x: s.x, y: s.y, r: 62, playerId: p.id });
    }
  }

  // 8) 落锚定波：停船蓄势后定身震伤（站位/节奏决策）
  if (mods.anchorPulse) {
    const m = HM.anchorPulse || {};
    if (!dashActive && (s.speedNorm || 0) < 0.14) st.stillT += dt;
    else st.stillT = 0;
    if (st.stillT >= (m.still || 0.7) && st.anchorCd <= 0) {
      triggerAnchor(game, p, s, m);
    }
  }
}

export function updateHullMods(dt, game) {
  if (!game || !game.players || !game.fishSchool) return;
  for (const p of game.players) {
    if (!p || !p.ship || p.wreck || p.ship.hp <= 0) continue;
    if (!p.hullMods || !Object.keys(p.hullMods).length) continue;
    updateOne(dt, game, p);
  }
}

// 世界层地面效果：潮痕/破浪带/钩索/脉冲环（画在鱼群之下、船体之外，不遮 HUD）
export function renderHullMods(ctx, cam, game) {
  if (!ctx || !cam || !game || !game.players) return;
  for (const p of game.players) {
    const st = p && p.hullModState;
    if (!st) continue;
    const s = p.ship;
    if (!s) continue;
    // 地面潮痕与破浪带
    for (const w of st.wakes || []) {
      const k = clamp(w.life / w.max, 0, 1);
      const x = w.x - cam.x, y = w.y - cam.y;
      ctx.save();
      if (w.type === 'squall') {
        ctx.globalAlpha = 0.12 + 0.18 * k;
        ctx.fillStyle = '#bfefff';
        ctx.beginPath();
        ctx.ellipse(x, y, w.r * (0.7 + 0.3 * k), w.r * 0.56 * (0.7 + 0.3 * k), 0, 0, TWO_PI);
        ctx.fill();
        ctx.globalAlpha = 0.36 + 0.28 * k;
        ctx.strokeStyle = '#e8fbff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(x, y, w.r, w.r * 0.78, 0, 0, TWO_PI);
        ctx.stroke();
        // 外推短刻线：读懂"这里把鱼推开"
        for (let i = 0; i < 4; i++) {
          const a = w.seed + i * Math.PI / 2;
          ctx.beginPath();
          ctx.moveTo(x + Math.cos(a) * w.r * 0.45, y + Math.sin(a) * w.r * 0.38);
          ctx.lineTo(x + Math.cos(a) * w.r * 0.95, y + Math.sin(a) * w.r * 0.78);
          ctx.stroke();
        }
      } else {
        ctx.globalAlpha = 0.10 + 0.12 * k;
        ctx.fillStyle = '#2f8fa8';
        ctx.beginPath();
        ctx.ellipse(x, y, w.r * (0.8 + 0.2 * k), w.r * 0.62 * (0.8 + 0.2 * k), 0, 0, TWO_PI);
        ctx.fill();
        ctx.globalAlpha = 0.26 + 0.22 * k;
        ctx.strokeStyle = '#a8e8f4';
        ctx.lineWidth = 1.1;
        for (let i = 0; i < 2; i++) {
          ctx.beginPath();
          ctx.arc(x, y, w.r * (0.45 + i * 0.32), w.seed + w.life * 0.8 + i * 2.1, w.seed + w.life * 0.8 + i * 2.1 + 1.7);
          ctx.stroke();
        }
      }
      ctx.restore();
    }
    // 钩索绳与钩头
    if (st.hook && st.hook.fish && !st.hook.fish.dead) {
      const sx = s.x - cam.x, sy = s.y - cam.y;
      const fx = st.hook.fish.x - cam.x, fy = st.hook.fish.y - cam.y;
      ctx.save();
      ctx.strokeStyle = '#2a2015';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(fx, fy);
      ctx.stroke();
      ctx.strokeStyle = '#d8c8a0';
      ctx.lineWidth = 1.1;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(fx, fy);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(fx, fy, 5.2, 0, TWO_PI);
      ctx.strokeStyle = '#c8a8ff';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.restore();
    }
    // 瞬发脉冲：弹射/反震/落锚/冲阵炮闸/撞艏
    const pulses = [
      ['launch', st.launchPulse, 0.42, '#ffb56a'],
      ['counter', st.counterPulse, 0.4, '#ff9f7a'],
      ['anchor', st.anchorPulse, 0.55, '#b8e8dc'],
      ['gate', st.ramShotPulse, 0.3, '#ffd98e'],
      ['ram', st.ramPulse, 0.22, '#ffcf8a'],
    ];
    const HM = CONFIG.hullmods || {};
    for (const [kind, t, dur, col] of pulses) {
      if (!(t > 0)) continue;
      const k = 1 - clamp(t / dur, 0, 1);
      const r0 = kind === 'launch' ? (HM.launchDeck && HM.launchDeck.radius) || 150
        : kind === 'counter' ? (HM.counterPlating && HM.counterPlating.radius) || 150
        : kind === 'anchor' ? (HM.anchorPulse && HM.anchorPulse.radius) || 170
        : kind === 'gate' ? 62 : 34;
      const x = s.x - cam.x, y = s.y - cam.y;
      ctx.save();
      ctx.globalAlpha = 0.72 * (1 - k);
      ctx.strokeStyle = col;
      ctx.lineWidth = 2.4 * (1 - k) + 1;
      ctx.beginPath();
      ctx.arc(x, y, r0 * (0.3 + 0.7 * k), 0, TWO_PI);
      ctx.stroke();
      ctx.globalAlpha *= 0.4;
      ctx.strokeStyle = '#122028';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, y, r0 * (0.3 + 0.7 * k) + 1.5, 0, TWO_PI);
      ctx.stroke();
      ctx.restore();
    }
  }
}
