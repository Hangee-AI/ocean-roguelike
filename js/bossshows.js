// P19-07 五海域 BOSS 入场 / 二阶段转场 / 击杀高潮
// 纯表现层：镜头 + 音效 + 舞台粒子/地形回应 + HUD 信息信号；
// 不修改任何伤害、预警时长、攻击池、位移与掉落数值。
// 所有演出都可由设置降级：
//   reduceShake（降低震动/镜头震动）：镜头抖动、缩放、后坐全部归零；
//   reduceFx（降低特效/减少动效）：舞台粒子数量×0.35、覆盖层更克制，镜头×0.25；
//   两者都保留预警扇区/规则信号/关键文案的可读性。
import { ART, P20_COLOR } from './artstyle.js';

export const BOSS_SHOW_SPECS = {
  reef: {
    name: '珊瑚礁母',
    color: P20_COLOR.wave,
    accent: P20_COLOR.brass,
    entrance: {
      camera: { shake: 12, punch: 0.055, kick: 2.4, dur: 2.0 },
      sfx: 'bossRise_reef',
      stage: { kind: 'reef', label: '珊瑚礁柱从水底立起 · 环礁封口' },
    },
    phase: {
      camera: { shake: 9, punch: 0.040, kick: 1.8, dur: 0.75 },
      sfx: 'bossPhase_reef',
      stage: { kind: 'reef', label: '新礁柱再立 · 退路收窄' },
    },
    kill: {
      camera: { shake: 15, punch: -0.045, kick: 2.4, dur: 0.75 },
      sfx: 'bossKill_reef',
      stage: { kind: 'reef', label: '礁母碎成珊瑚沙 · 环礁让开路' },
    },
  },
  ice: {
    name: '冰海巨鲸',
    color: P20_COLOR.wave,
    accent: P20_COLOR.brass,
    entrance: {
      camera: { shake: 16, punch: 0.060, kick: 3.0, dur: 2.0 },
      sfx: 'bossRise_ice',
      stage: { kind: 'ice', label: '冰面震颤 · 浮冰群聚成掩体' },
    },
    phase: {
      camera: { shake: 12, punch: 0.046, kick: 2.2, dur: 0.75 },
      sfx: 'bossPhase_ice',
      stage: { kind: 'ice', label: '海峡再冻一层 · 新浮冰裂出' },
    },
    kill: {
      camera: { shake: 18, punch: -0.050, kick: 3.0, dur: 0.75 },
      sfx: 'bossKill_ice',
      stage: { kind: 'ice', label: '巨鲸沉回冰下 · 浮冰四散' },
    },
  },
  village: {
    name: '焚村海妖',
    color: P20_COLOR.wave,
    accent: P20_COLOR.brass,
    entrance: {
      camera: { shake: 10, punch: 0.048, kick: 2.0, dur: 2.0 },
      sfx: 'bossRise_village',
      stage: { kind: 'village', label: '渔屋被余波点燃 · 灰烬升空' },
    },
    phase: {
      camera: { shake: 8, punch: 0.036, kick: 1.6, dur: 0.75 },
      sfx: 'bossPhase_village',
      stage: { kind: 'village', label: '渔村第二次烧起 · 火圈更密' },
    },
    kill: {
      camera: { shake: 12, punch: -0.040, kick: 2.0, dur: 0.75 },
      sfx: 'bossKill_village',
      stage: { kind: 'village', label: '海妖沉回灰里 · 火头压下去' },
    },
  },
  graveyard: {
    name: '沉船缝合怪',
    color: P20_COLOR.wave,
    accent: P20_COLOR.brass,
    entrance: {
      camera: { shake: 14, punch: 0.055, kick: 2.8, dur: 2.0 },
      sfx: 'bossRise_graveyard',
      stage: { kind: 'graveyard', label: '铁链绷紧 · 残骸木板松脱' },
    },
    phase: {
      camera: { shake: 10, punch: 0.042, kick: 2.2, dur: 0.75 },
      sfx: 'bossPhase_graveyard',
      stage: { kind: 'graveyard', label: '铁链绞紧 · 残骸被拖离原位' },
    },
    kill: {
      camera: { shake: 16, punch: -0.046, kick: 2.6, dur: 0.75 },
      sfx: 'bossKill_graveyard',
      stage: { kind: 'graveyard', label: '缝合散开 · 铁链与残骸沉底' },
    },
  },
  trench: {
    name: '裂谷之喉',
    color: P20_COLOR.wave,
    accent: P20_COLOR.brass,
    entrance: {
      camera: { shake: 13, punch: 0.060, kick: 3.4, dur: 2.0 },
      sfx: 'bossRise_trench',
      stage: { kind: 'trench', label: '裂谷吸力加重 · 沟缘落石' },
    },
    phase: {
      camera: { shake: 11, punch: 0.046, kick: 2.6, dur: 0.75 },
      sfx: 'bossPhase_trench',
      stage: { kind: 'trench', label: '沟缘再塌一截 · 吸力陡然加重' },
    },
    kill: {
      camera: { shake: 17, punch: -0.050, kick: 3.2, dur: 0.75 },
      sfx: 'bossKill_trench',
      stage: { kind: 'trench', label: '咽喉合上 · 吸力收回沟底' },
    },
  },
};

export function bossShowSpec(biome) {
  return BOSS_SHOW_SPECS[biome] || BOSS_SHOW_SPECS.reef;
}

// 当前设置的降级倍率（只读设置，不写回）
export function showIntensity(game) {
  const s = (game && game.settings) || {};
  const reduceShake = !!s.reduceShake;
  const reduceFx = !!s.reduceFx;
  const camScale = reduceShake ? 0 : (reduceFx ? 0.25 : 1);
  const fxScale = reduceFx ? 0.35 : 1;
  const uiScale = reduceFx ? 0.5 : 1;
  return { reduceShake, reduceFx, camScale, fxScale, uiScale };
}

// 舞台/镜头/音效/日志统一入口；返回 { spec, deg, seg }
export function applyBossShow(game, segment, e) {
  const biome = ((game && game.boss && game.boss.type) || (e && e.bossType) || 'reef');
  const key = BOSS_SHOW_SPECS[biome] ? biome : 'reef';
  const spec = BOSS_SHOW_SPECS[key];
  const seg = spec[segment] || spec.entrance;
  const deg = showIntensity(game);
  const cam = game && game.camera;
  if (cam && deg.camScale > 0) {
    const c = seg.camera || {};
    if (c.shake) cam.addShake(c.shake * deg.camScale);
    if (c.punch) cam.punch(c.punch * deg.camScale);
    if (c.kick) {
      let dx = 0, dy = -1;
      const p = game.players && game.players[0] && game.players[0].ship;
      const e2 = e || {};
      if (p && Number.isFinite(e2.x) && Number.isFinite(e2.y)) {
        dx = p.x - e2.x;
        dy = p.y - e2.y;
      } else if (p && game.boss) {
        dx = p.x - game.boss.x;
        dy = p.y - game.boss.y;
      }
      if (Math.abs(dx) + Math.abs(dy) < 1) { dx = 0; dy = -1; }
      cam.addKick(dx, dy, c.kick * deg.camScale);
    }
  }
  const spawned = spawnStageFx(game, key, segment, seg, deg, e);
  const rec = {
    biome: key,
    segment,
    name: spec.name,
    t: game && game.director ? +game.director.time.toFixed(3) : 0,
    dur: seg.camera.dur,
    sfx: seg.sfx,
    camera: { ...seg.camera, scale: deg.camScale },
    stage: { kind: seg.stage.kind, label: seg.stage.label, fxSpawned: spawned },
    ruleSignal: (e && e.ruleSignal) || null,
    degraded: {
      reduceShake: deg.reduceShake, reduceFx: deg.reduceFx,
      camScale: deg.camScale, fxScale: deg.fxScale,
    },
    blocking: false,
    inputBlockMs: 0,
  };
  if (game) {
    if (!Array.isArray(game._bossShowLog)) game._bossShowLog = [];
    game._bossShowLog.push(rec);
    if (game._bossShowLog.length > 90) game._bossShowLog.shift();
    game._bossShowState = { ...rec, age: 0 };
  }
  return { spec, deg, seg: rec };
}

function spawnStageFx(game, biome, segment, spec, deg, e) {
  if (!game) return 0;
  if (!Array.isArray(game._bossStageFx)) game._bossStageFx = [];
  const bx = (game.boss && Number.isFinite(game.boss.x)) ? game.boss.x : (e && e.x);
  const by = (game.boss && Number.isFinite(game.boss.y)) ? game.boss.y : (e && e.y);
  if (!Number.isFinite(bx) || !Number.isFinite(by)) return 0;
  const life = segment === 'entrance' ? 1.8 : segment === 'phase' ? 1.15 : 1.35;
  const base = {
    biome, kind: spec.stage.kind, segment, x: bx, y: by,
    t: 0, life, color: spec.color, accent: spec.accent,
    alpha: deg.reduceFx ? 0.62 : 1,
    seed: (bx * 0.013 + by * 0.017 + (segment === 'phase' ? 1.7 : segment === 'kill' ? 3.1 : 0.4)) % 6.28,
  };
  game._bossStageFx.push({ ...base, layer: 'ground', glyph: 'ring', r0: 24, r1: segment === 'kill' ? 300 : 230 });
  const n = Math.max(1, Math.round((segment === 'entrance' ? 10 : segment === 'phase' ? 8 : 12) * deg.fxScale));
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + base.seed;
    const seed = (i * 0.37 + base.seed) % 1;
    game._bossStageFx.push({
      ...base,
      layer: 'fx',
      glyph: glyphFor(biome, segment),
      a,
      r0: 42 + seed * 60,
      r1: (segment === 'phase' ? 150 : 190) + seed * 90,
      size: 2.4 + seed * 3.2,
      idx: i,
    });
  }
  if (game._bossStageFx.length > 80) game._bossStageFx.splice(0, game._bossStageFx.length - 80);
  return n + 1;
}

function glyphFor(biome, segment) {
  if (biome === 'reef') return 'coral';
  if (biome === 'ice') return segment === 'kill' ? 'shards' : 'frost';
  if (biome === 'village') return segment === 'kill' ? 'embers' : 'flame';
  if (biome === 'graveyard') return segment === 'kill' ? 'planks' : 'chains';
  return segment === 'kill' ? 'rocks' : 'void';
}

export function updateBossShows(game, dt) {
  if (!game) return;
  if (game._bossShowState) {
    const s = game._bossShowState;
    s.age = (s.age || 0) + dt;
    if (s.age > Math.max(0.4, s.dur) + 0.25) game._bossShowState = null;
  }
  const list = game._bossStageFx;
  if (!Array.isArray(list) || !list.length) return;
  for (let i = list.length - 1; i >= 0; i--) {
    const f = list[i];
    f.t += dt;
    if (f.t >= f.life) list.splice(i, 1);
  }
}

// 舞台叠层：在海面/战斗特效之上、鱼群与船体之下绘制，保证预警扇区与剪影仍清楚。
export function renderBossStageFx(ctx, cam, game) {
  const list = game && game._bossStageFx;
  if (!Array.isArray(list) || !list.length) return;
  const t = game.sea ? game.sea.time : (game.time || 0);
  ctx.save();
  for (const f of list) {
    const k = Math.max(0, Math.min(1, f.t / Math.max(0.01, f.life)));
    const px = f.x - cam.x, py = f.y - cam.y;
    const a0 = (1 - k) * (f.alpha == null ? 1 : f.alpha);
    ctx.save();
    ctx.translate(px, py);
    if (f.glyph === 'ring') {
      // P20-08：转场环统一灯金/潮青 + 木刻断弧（4 段弧 + 刻线），不做圆形发光/满圆
      const e = 1 - Math.pow(1 - k, 2);
      const inward = f.biome === 'trench' && f.segment === 'entrance';
      const rr = inward ? f.r1 - (f.r1 - f.r0) * e : f.r0 + (f.r1 - f.r0) * e;
      ctx.globalAlpha = a0 * 0.62;
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = f.segment === 'kill' ? 4.0 : 3.2;
      for (let i = 0; i < 4; i++) {
        const a0s = i * Math.PI / 2 + 0.22;
        ctx.beginPath();
        ctx.ellipse(0, 0, rr, rr * 0.66, 0, a0s, a0s + Math.PI / 2 - 0.44);
        ctx.stroke();
      }
      ctx.globalAlpha = a0 * 0.72;
      ctx.strokeStyle = f.accent || ART.amber;
      ctx.lineWidth = f.segment === 'kill' ? 2.8 : 2.2;
      for (let i = 0; i < 4; i++) {
        const a0s = i * Math.PI / 2 + 0.22;
        ctx.beginPath();
        ctx.ellipse(0, 0, rr, rr * 0.66, 0, a0s, a0s + Math.PI / 2 - 0.44);
        ctx.stroke();
      }
      // 内侧细弧 + 8 向短刻线（潮青）
      ctx.globalAlpha = a0 * 0.34;
      ctx.strokeStyle = f.color || ART.verdig;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(0, 0, rr * 0.78, rr * 0.52, 0, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4 + k * 0.3;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * rr * 1.05, Math.sin(a) * rr * 0.70);
        ctx.lineTo(Math.cos(a) * rr * 1.14, Math.sin(a) * rr * 0.76);
        ctx.stroke();
      }
    } else {
      const e = 1 - Math.pow(1 - k, 2);
      const outward = f.segment === 'kill' ? 1.15 : 1;
      const dist = (f.r0 + (f.r1 - f.r0) * e) * outward;
      const x = Math.cos(f.a) * dist;
      const y = Math.sin(f.a) * dist * 0.66;
      const spin = f.a + t * 0.5 + (f.idx || 0) * 0.3;
      ctx.globalAlpha = a0 * 0.7;
      ctx.strokeStyle = f.color || ART.verdig;
      ctx.fillStyle = f.accent || f.color || ART.amber;
      ctx.lineWidth = 2.0;
      const s = f.size || 3;
      if (f.biome === 'reef') {
        // 珊瑚枝：三叉短枝 + 端点亮斑
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(spin) * s * 3.2, y + Math.sin(spin) * s * 2.2);
        ctx.moveTo(x + Math.cos(spin) * s * 1.6, y + Math.sin(spin) * s * 1.1);
        ctx.lineTo(x + Math.cos(spin + 0.8) * s * 2.6, y + Math.sin(spin + 0.8) * s * 2.0);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x + Math.cos(spin) * s * 3.2, y + Math.sin(spin) * s * 2.2, s * 0.72, 0, Math.PI * 2);
        ctx.fill();
      } else if (f.biome === 'ice') {
        // 冰棱：细长三角 + 霜线
        ctx.beginPath();
        ctx.moveTo(x, y - s * 2.2);
        ctx.lineTo(x + s * 1.15, y + s * 1.5);
        ctx.lineTo(x - s * 1.15, y + s * 1.5);
        ctx.closePath();
        ctx.stroke();
        if (f.glyph === 'shards') {
          ctx.globalAlpha = a0 * 0.65;
          ctx.fill();
        }
      } else if (f.biome === 'village') {
        // 火星/火焰舌：上冲的小弧线 + 灰烬点
        ctx.globalAlpha = a0 * 0.8;
        ctx.beginPath();
        ctx.moveTo(x, y + s * 1.5);
        ctx.quadraticCurveTo(x + Math.sin(spin) * s * 1.3, y, x + Math.sin(spin) * s * 0.5, y - s * 2.2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x + Math.cos(spin * 1.3) * s, y - s * 0.5, s * 0.55, 0, Math.PI * 2);
        ctx.fill();
      } else if (f.biome === 'graveyard') {
        // 铁链/木板：短划 + 链环弧
        ctx.beginPath();
        ctx.moveTo(x - s * 1.4, y);
        ctx.lineTo(x + s * 1.4, y);
        ctx.stroke();
        if (f.glyph === 'chains') {
          ctx.beginPath();
          ctx.arc(x, y, s * 1.5, spin, spin + 2.2);
          ctx.stroke();
        } else {
          ctx.globalAlpha = a0 * 0.55;
          ctx.fillRect(x - s * 1.7, y - s * 0.5, s * 3.4, s);
        }
      } else {
        // 裂谷：内吸短线 + 落石三角
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x * 0.72, y * 0.72);
        ctx.stroke();
        if (f.glyph === 'rocks') {
          ctx.beginPath();
          ctx.moveTo(x, y - s * 1.8);
          ctx.lineTo(x + s * 1.2, y + s * 1.2);
          ctx.lineTo(x - s * 1.2, y + s * 1.2);
          ctx.closePath();
          ctx.fill();
        }
      }
    }
    ctx.restore();
  }
  ctx.restore();
}
