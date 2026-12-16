// 船型规则级差异（P18-A5）
// 只挂本船的行为/判定，不改 weapons 数值表、不改全局难度。
// 规则位置：
//   sail_riding     → cannon.js（顺浪追射一轮）
//   ram_bow         → fish.js（船首锥形撞角 + 侧后方受撞）
//   lantern_ward    → fish.js（灯域内饵鱼被弹开灼烧）
//   icebreaker_dash → 本文件（冲刺沿途撞开并冻缓）
//   fisher_trail    → 本文件（船尾渔火尾迹）
import { CONFIG } from './config.js';
import { fishDamageMul } from './content.js';
import { applyStatus } from './statuses.js';

const TWO_PI = Math.PI * 2;

export function initShipRule(player, shipDef) {
  if (!player || !player.ship) return;
  const s = player.ship;
  const def = shipDef || {};
  s.shipId = def.id || 'sail';
  s.shipRule = def.rule || '';
  s.ruleCfg = def.ruleCfg || {};
  // 规则触发计数（仅取证，不影响玩法）
  s.ruleStats = { sailFollow: 0, ramFront: 0, ramFlank: 0, wardRepel: 0, wardDanger: 0 };
  player.shipRuleState = {
    rule: s.shipRule,
    embers: [],
    emberT: 0,
    dashActive: false,
    dashHits: null,
    prevX: s.x,
    prevY: s.y,
    stats: { emberDrops: 0, emberHits: 0, emberKills: 0, emberTicks: 0, dashHits: 0, dashKills: 0 },
  };
}

function segDist(px, py, x0, y0, x1, y1) {
  const dx = x1 - x0, dy = y1 - y0;
  const len2 = dx * dx + dy * dy;
  let t = len2 > 0.0001 ? ((px - x0) * dx + (py - y0) * dy) / len2 : 0;
  t = Math.max(0, Math.min(1, t));
  const ex = px - (x0 + dx * t), ey = py - (y0 + dy * t);
  return Math.hypot(ex, ey);
}

function damageFish(game, p, f, dmg, src, state, kindKey) {
  if (!f || f.dead) return false;
  const real = Math.max(1, Math.round(dmg * fishDamageMul(f)));
  f.hp -= real;
  f.hitFlash = 1;
  if (f.hp <= 0) {
    f.dead = true;
    game.events.push({
      type: 'kill', x: f.x, y: f.y, score: CONFIG.fish.score,
      playerId: p.id, xp: (CONFIG.fish.kinds[f.kind] || {}).xp || 1,
      kind: f.kind, damage: real, src,
    });
    if (state && kindKey) state.stats[kindKey]++;
  } else {
    game.events.push({ type: 'hit', x: f.x, y: f.y, damage: real, src, playerId: p.id });
  }
  return true;
}

function updateIcebreaker(dt, game, p) {
  const s = p.ship;
  const cfg = s.ruleCfg || {};
  const st = p.shipRuleState;
  const dashOn = s.dashT > 0;
  if (dashOn) {
    if (!st.dashActive) {
      st.dashActive = true;
      st.dashHits = new Set();
    }
    const px = st.prevX, py = st.prevY;
    const r = (cfg.hitRadius || 42) + (s.radius || 18) * 0.4;
    const fishes = (game.fishSchool && game.fishSchool.fishes) || [];
    for (const f of fishes) {
      if (f.dead || st.dashHits.has(f)) continue;
      if (segDist(f.x, f.y, px, py, s.x, s.y) > r + (f.radius || 0)) continue;
      st.dashHits.add(f);
      st.stats.dashHits++;
      const away = Math.atan2(f.y - s.y, f.x - s.x) || s.dashAngle || s.angle;
      if (!f.knockImmune) {
        f.x += Math.cos(away) * (cfg.knock || 38);
        f.y += Math.sin(away) * (cfg.knock || 38);
      }
      applyStatus(f, 'chill', {
        events: game.events, playerId: p.id, slowT: cfg.slowT || 1.1,
        mods: s.statusMods, x: f.x, y: f.y,
      });
      damageFish(game, p, f, cfg.dashDamage || 26, 'ram', st, 'dashKills');
    }
  } else if (st.dashActive) {
    st.dashActive = false;
    st.dashHits = null;
  }
  st.prevX = s.x;
  st.prevY = s.y;
}

function updateFisher(dt, game, p) {
  const s = p.ship;
  const cfg = s.ruleCfg || {};
  const st = p.shipRuleState;
  st.emberT -= dt;
  if (s.speedNorm > 0.15 && st.emberT <= 0) {
    st.emberT = cfg.dropInterval || 0.22;
    const back = s.angle + Math.PI;
    st.embers.push({
      x: s.x + Math.cos(back) * 18,
      y: s.y + Math.sin(back) * 18,
      r: cfg.radius || 32,
      life: cfg.life || 1.8,
      max: cfg.life || 1.8,
      tick: 0,
      seed: Math.random() * TWO_PI,
    });
    st.stats.emberDrops++;
    const cap = cfg.maxEmbers || 18;
    while (st.embers.length > cap) st.embers.shift();
  }
  const fishes = (game.fishSchool && game.fishSchool.fishes) || [];
  for (let i = st.embers.length - 1; i >= 0; i--) {
    const e = st.embers[i];
    e.life -= dt;
    e.tick -= dt;
    if (e.life <= 0) { st.embers.splice(i, 1); continue; }
    if (e.tick > 0) continue;
    e.tick = cfg.tick || 0.35;
    st.stats.emberTicks++;
    const rr = e.r;
    for (const f of fishes) {
      if (f.dead) continue;
      const dx = f.x - e.x, dy = f.y - e.y;
      const hitR = rr + (f.radius || 0);
      if (dx * dx + dy * dy > hitR * hitR) continue;
      applyStatus(f, 'burn', {
        events: game.events, playerId: p.id, mods: s.statusMods, x: f.x, y: f.y,
      });
      st.stats.emberHits++;
      damageFish(game, p, f, cfg.tickDmg || 6, 'fire', st, 'emberKills');
    }
  }
}

// 每帧推进：在鱼群移动/灯笼/状态结算之后调用，保证判定对应当帧位置。
export function updateShipRules(dt, game) {
  if (!game || !game.players) return;
  for (const p of game.players) {
    if (!p || !p.ship || !p.shipRuleState) continue;
    const alive = !p.wreck && p.ship.hp > 0;
    if (!alive) {
      p.shipRuleState.embers.length = 0;
      p.shipRuleState.dashActive = false;
      p.shipRuleState.dashHits = null;
      continue;
    }
    if (p.ship.shipRule === 'icebreaker_dash') updateIcebreaker(dt, game, p);
    else if (p.ship.shipRule === 'fisher_trail') updateFisher(dt, game, p);
  }
}

// 世界层绘制：渔火尾迹画在鱼群之下（水面火光），不盖船体轮廓。
export function renderShipRules(ctx, cam, game) {
  if (!ctx || !cam || !game || !game.players) return;
  for (const p of game.players) {
    const st = p && p.shipRuleState;
    if (!st || !st.embers || !st.embers.length) continue;
    for (const e of st.embers) {
      const k = Math.max(0, Math.min(1, e.life / e.max));
      const x = e.x - cam.x, y = e.y - cam.y;
      ctx.save();
      // 水面暖光：随剩余寿命缩小，不加纯白高光，不抢鱼/船轮廓
      ctx.globalAlpha = 0.10 + 0.20 * k;
      ctx.fillStyle = '#d07a34';
      ctx.beginPath();
      ctx.ellipse(x, y, e.r * (0.72 + 0.28 * k), e.r * 0.58 * (0.72 + 0.28 * k), 0, 0, TWO_PI);
      ctx.fill();
      ctx.globalAlpha = 0.34 + 0.34 * k;
      ctx.fillStyle = '#ffb45e';
      for (let i = 0; i < 3; i++) {
        const a = e.seed + i * 2.1 + e.life * 1.8;
        const ox = Math.cos(a) * e.r * 0.32;
        const oy = Math.sin(a) * e.r * 0.24;
        const h = 5 + 8 * k * (0.7 + 0.3 * Math.sin(e.life * 11 + i));
        ctx.beginPath();
        ctx.moveTo(x + ox - 2.4, y + oy);
        ctx.quadraticCurveTo(x + ox, y + oy - h * 0.7, x + ox + 2.4, y + oy);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
  }
}
