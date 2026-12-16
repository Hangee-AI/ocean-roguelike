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
    emberSide: 1,
    patches: [],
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
  let killed = false;
  if (f.hp <= 0) {
    f.dead = true;
    killed = true;
    game.events.push({
      type: 'kill', x: f.x, y: f.y, score: CONFIG.fish.score,
      playerId: p.id, xp: (CONFIG.fish.kinds[f.kind] || {}).xp || 1,
      kind: f.kind, damage: real, src,
    });
    if (state && kindKey) state.stats[kindKey]++;
  } else {
    game.events.push({ type: 'hit', x: f.x, y: f.y, damage: real, src, playerId: p.id });
  }
  return killed;
}

function updateIcebreaker(dt, game, p) {
  const s = p.ship;
  const cfg = s.ruleCfg || {};
  const flags = s.masteryFlags || {};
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
      // 熟练度 2 级：冲刺撞鱼会连带撞开身旁一条鱼（只推位置，不加伤害）
      if (flags.chain) {
        const cr = 96;
        for (const o of fishes) {
          if (!o || o === f || o.dead) continue;
          const dx2 = o.x - f.x, dy2 = o.y - f.y;
          const d2 = Math.hypot(dx2, dy2);
          if (d2 > cr || d2 < 1) continue;
          if (!o.knockImmune) {
            o.x += (dx2 / d2) * (cfg.chainPush || 54);
            o.y += (dy2 / d2) * (cfg.chainPush || 54);
          }
          o.scared = Math.max(o.scared || 0, 0.5);
          break;
        }
      }
      applyStatus(f, 'chill', {
        events: game.events, playerId: p.id, slowT: cfg.slowT || 1.1,
        mods: s.statusMods, x: f.x, y: f.y,
      });
      damageFish(game, p, f, cfg.dashDamage || 26, 'ram', st, 'dashKills');
    }
  } else if (st.dashActive) {
    st.dashActive = false;
    // 熟练度 3 级：冲刺终点留下寒潮减速区
    if (flags.patch) {
      st.patches.push({ x: s.x, y: s.y, r: cfg.patchRadius || 52, life: 1.6, max: 1.6, tick: 0 });
      if (st.patches.length > 8) st.patches.shift();
      if (game.events) game.events.push({ type: 'icePatch', x: s.x, y: s.y, r: cfg.patchRadius || 52 });
    }
    // 熟练度 5 级：一次冲刺撞到 ≥2 条鱼返还半数冷却
    if (flags.refund && st.dashHits && st.dashHits.size >= (cfg.refundHits || 2) && p.actions) {
      p.actions.dashCd = Math.max(0, (p.actions.dashCd || 0) * 0.5);
    }
    st.dashHits = null;
  }
  // 寒潮区持续：进入的鱼被冻缓；寿命到自动散
  const fishes = (game.fishSchool && game.fishSchool.fishes) || [];
  for (let i = st.patches.length - 1; i >= 0; i--) {
    const pt = st.patches[i];
    pt.life -= dt;
    pt.tick -= dt;
    if (pt.life <= 0) { st.patches.splice(i, 1); continue; }
    if (pt.tick > 0) continue;
    pt.tick = 0.3;
    for (const f of fishes) {
      if (!f || f.dead) continue;
      const dx = f.x - pt.x, dy = f.y - pt.y;
      const rr = pt.r + (f.radius || 0);
      if (dx * dx + dy * dy > rr * rr) continue;
      applyStatus(f, 'chill', {
        events: game.events, playerId: p.id, slowT: 0.9,
        mods: s.statusMods, x: f.x, y: f.y,
      });
    }
  }
  st.prevX = s.x;
  st.prevY = s.y;
}

function updateFisher(dt, game, p) {
  const s = p.ship;
  const cfg = s.ruleCfg || {};
  const flags = s.masteryFlags || {};
  const st = p.shipRuleState;
  st.emberT -= dt;
  if (s.speedNorm > 0.15 && st.emberT <= 0) {
    st.emberT = cfg.dropInterval || 0.22;
    const back = s.angle + Math.PI;
    // 熟练度 2 级：渔火左右交替偏移，覆盖更宽（只改落点，不改数值）
    let ox = 0, oy = 0;
    if (flags.weave) {
      st.emberSide = -(st.emberSide || 1);
      const side = s.angle + Math.PI / 2;
      const off = (cfg.weave || 18) * st.emberSide;
      ox = Math.cos(side) * off;
      oy = Math.sin(side) * off;
    }
    const life = (cfg.life || 1.8) + (flags.linger ? (cfg.lifeBonus || 0.9) : 0);
    st.embers.push({
      x: s.x + Math.cos(back) * 18 + ox,
      y: s.y + Math.sin(back) * 18 + oy,
      r: cfg.radius || 32,
      life,
      max: life,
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
    e._chainSet = e._chainSet || new Set();
    e._chainSet.clear();
    for (const f of fishes) {
      if (f.dead) continue;
      const dx = f.x - e.x, dy = f.y - e.y;
      const hitR = rr + (f.radius || 0);
      if (dx * dx + dy * dy > hitR * hitR) continue;
      applyStatus(f, 'burn', {
        events: game.events, playerId: p.id, mods: s.statusMods, x: f.x, y: f.y,
      });
      st.stats.emberHits++;
      const killed = damageFish(game, p, f, cfg.tickDmg || 6, 'fire', st, 'emberKills');
      // 熟练度 3 级：渔火点燃身旁一条鱼
      if (flags.chain && !e._chainSet.has(f)) {
        e._chainSet.add(f);
        let near = null, nd = 116;
        for (const o of fishes) {
          if (!o || o === f || o.dead || e._chainSet.has(o)) continue;
          const dd = Math.hypot(o.x - f.x, o.y - f.y);
          if (dd < nd) { nd = dd; near = o; }
        }
        if (near) {
          e._chainSet.add(near);
          applyStatus(near, 'burn', {
            events: game.events, playerId: p.id, mods: s.statusMods, x: near.x, y: near.y,
          });
          damageFish(game, p, near, (cfg.tickDmg || 6) * 0.6, 'fire', st, 'emberKills');
        }
      }
      // 熟练度 5 级：渔火击杀在原地留下新火种（有上限，避免无限增殖）
      if (flags.spawn && killed) {
        const cap = cfg.maxEmbers || 18;
        if (st.embers.length < cap) {
          const nl = Math.max(0.6, (cfg.life || 1.8) * 0.6);
          st.embers.push({
            x: f.x, y: f.y, r: (cfg.radius || 32) * 0.8,
            life: nl, max: nl, tick: (cfg.tick || 0.35) * 0.5,
            seed: Math.random() * TWO_PI, child: true,
          });
        }
      }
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
    if (!st) continue;
    // 破冰号熟练度寒潮区：画在渔火/鱼群之下（只读状态，不参与判定）
    if (st.patches && st.patches.length) {
      for (const pt of st.patches) {
        const k = Math.max(0, Math.min(1, pt.life / pt.max));
        const x = pt.x - cam.x, y = pt.y - cam.y;
        ctx.save();
        ctx.globalAlpha = 0.10 + 0.14 * k;
        ctx.fillStyle = '#8fd8f0';
        ctx.beginPath();
        ctx.ellipse(x, y, pt.r * (0.75 + 0.25 * k), pt.r * 0.62 * (0.75 + 0.25 * k), 0, 0, TWO_PI);
        ctx.fill();
        ctx.globalAlpha = 0.24 + 0.22 * k;
        ctx.strokeStyle = '#cfefff';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(x, y, pt.r, pt.r * 0.82, 0, 0, TWO_PI);
        ctx.stroke();
        ctx.restore();
      }
    }
    if (!st.embers || !st.embers.length) continue;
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
