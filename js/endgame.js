// 三层终局（P18-A7）：潮底 → 深渊续行 → 海眼。
// 设计约束：
//   · 终局是玩家在结算页主动选的加码，不改普通一局的难度曲线（B6）与预警（B3）；
//   · 不新增货币，回报只用既有遗物 / 既有稀有道具 / 图鉴成就 / 独立记录；
//   · 卡池抽卡规则（A1）不参与，只在层间保留现有构筑；
//   · 数值只在本文件与层间结算，普通局 648 仍走原路径。
import { CONFIG } from './config.js';

const pct = (v) => Math.round((Number(v) || 0) * 100);

export const ENDGAME = {
  // 第二层/第三层清层后给的稀有补给（沿用既有道具池，不新增道具/货币）
  rarePool: ['ghost', 'raft', 'stasis'],
  rareOverflowRelics: 35, // 道具栏已满时每件折算的遗物
  layers: {
    1: {
      layer: 1,
      id: 'tidefloor',
      name: '潮底',
      full: '第一层 · 潮底',
      phase: '潮底',
      duration: CONFIG.run.duration,
      rewardRelicMul: 1,
      rareItems: 0,
      bonusRelics: 0,
    },
    2: {
      layer: 2,
      id: 'abyss',
      name: '深渊续行',
      full: '第二层 · 深渊续行',
      short: '深渊',
      phase: '深渊续行',
      btnLabel: '深渊续行',
      duration: 90,
      hpCost: 0.25,        // 上限船体 -25%
      relicCost: 0.25,     // 当前层遗物 -25%（下潜时先结算当前层）
      reviveHp: 0.60,      // 返场至少 60% 新上限（沉船/撤离都保底）
      spawn: [1.22, 0.30], // 终局压力 + 层内爬升（相对普通局末段）
      cap: [1.08, 0.08],
      maxCap: 62,
      speed: [1.04, 0.10],
      dmg: [1.15, 0.14],
      rewardRelicMul: 2,
      rareItems: 2,
      bonusRelics: 0,
      supply: 1,           // 入场补一波既有道具波
      boss: false,
    },
    3: {
      layer: 3,
      id: 'eye',
      name: '海眼',
      full: '第三层 · 海眼',
      short: '海眼',
      phase: '海眼',
      btnLabel: '海眼挑战',
      duration: 60,
      hpCost: 0.20,
      relicCost: 0.20,
      reviveHp: 0.65,
      spawn: [1.55, 0.55],
      cap: [1.20, 0.18],
      maxCap: 64,
      speed: [1.08, 0.22],
      dmg: [1.50, 0.50],
      rewardRelicMul: 2,
      rareItems: 2,
      bonusRelics: 120,
      supply: 1,
      boss: true,          // 海域 BOSS 在中心再度上涌
      bossHpMul: 2.0,
    },
  },
};

export function endgameLayer(layer) {
  return ENDGAME.layers[layer] || ENDGAME.layers[1];
}

export function endgameCostText(layer) {
  const c = endgameLayer(layer);
  if (layer <= 1) return '3:00航程 · 船沉即止';
  const bits = [];
  if (c.hpCost) bits.push(`上限船体-${pct(c.hpCost)}%`);
  if (c.relicCost) bits.push(`本层遗物-${pct(c.relicCost)}%`);
  bits.push(layer === 2 ? `再战${c.duration}秒` : `再撑${c.duration}秒`);
  return bits.join(' · ');
}

export function endgameRewardText(layer) {
  const c = endgameLayer(layer);
  if (layer <= 1) return '标准遗物 · 生涯/图鉴/成就';
  const bits = [`遗物×${c.rewardRelicMul}`];
  if (c.rareItems) bits.push(`稀有补给×${c.rareItems}`);
  if (c.bonusRelics) bits.push(`终局秘宝+${c.bonusRelics}`);
  if (layer === 2) bits.push('开启第三层');
  return bits.join(' · ');
}

// 窄屏结算页的一行摘要（代价与回报都保留，避免被截断后只看到代价）
export function endgameBriefText(layer) {
  const c = endgameLayer(layer);
  if (layer <= 1) return '';
  if (layer === 2) {
    return `深渊续行：船体-${pct(c.hpCost)}% 遗物-${pct(c.relicCost)}% ${c.duration}s → 遗物×2 稀补×${c.rareItems} 开海眼`;
  }
  return `海眼：船体-${pct(c.hpCost)}% 遗物-${pct(c.relicCost)}% ${c.duration}s → 遗物×2 稀补×${c.rareItems} 秘宝+${c.bonusRelics}`;
}

// 清层收益：分数/遗物只按本层增量算，避免把低层成绩重复滚进高层。
export function segmentReward(seg, layer) {
  const cfg = endgameLayer(layer);
  const sc = CONFIG.meta.score;
  const kills = Math.max(0, seg.kills | 0);
  const time = Math.max(0, Number(seg.time) || 0);
  const levels = Math.max(0, seg.levels | 0);
  const evos = Math.max(0, seg.evos | 0);
  const bossKills = Math.max(0, seg.bossKills | 0);
  const eventScore = Math.max(0, Math.round(Number(seg.eventScore) || 0));
  const win = !!seg.win;
  const score = Math.round(
    kills * sc.kill
    + levels * sc.level
    + time * sc.second
    + evos * sc.evolve
    + (win ? sc.win : 0)
    + bossKills * CONFIG.boss.score
    + eventScore
  );
  let relics = Math.round(
    kills * CONFIG.meta.relicPerKill
    + (win ? CONFIG.meta.relicWin : 0)
    + bossKills * CONFIG.boss.relics
  );
  if (win) {
    relics = Math.round(relics * cfg.rewardRelicMul) + (cfg.bonusRelics | 0);
  }
  return { score, relics };
}

// 与 SoloMode 组合：只在本层内按进度抬高压力；不改普通局 phase 表。
export class EndgameMode {
  constructor(base, cfg, layer) {
    this.base = base;
    this.cfg = cfg || endgameLayer(layer);
    this.id = base && base.id ? base.id : 'solo';
    this.name = this.cfg.name;
    this.endgame = this.cfg.id;
    this.layer = this.cfg.layer;
    this.t = 0;
    this.progress = 0;
  }

  spawns(map) { return this.base.spawns(map); }

  tunePhase(phase) {
    const b = this.base.tunePhase(phase);
    const k = Math.max(0, Math.min(1, this.progress || 0));
    const f = (pair) => (pair ? pair[0] + pair[1] * k : 1);
    return {
      spawnRate: b.spawnRate * f(this.cfg.spawn),
      cap: Math.min(this.cfg.maxCap || 64, Math.round(b.cap * f(this.cfg.cap))),
      speedMul: b.speedMul * f(this.cfg.speed),
      dmgMul: b.dmgMul * f(this.cfg.dmg),
    };
  }

  beforeUpdate(dt, game) {
    const eg = game && game._eg;
    if (eg && Number.isFinite(eg.startT) && this.cfg.duration > 0) {
      this.progress = Math.max(0, Math.min(1, ((game.director ? game.director.time : 0) - eg.startT) / this.cfg.duration));
    }
    this.t = game && game.director ? game.director.time : 0;
    this.base.beforeUpdate(dt, game);
  }

  syncWrecks(game) { this.base.syncWrecks(game); }
  cameraTarget(game) { return this.base.cameraTarget(game); }
  isDefeated(game) { return this.base.isDefeated(game); }
  renderWorld(ctx, game) { this.base.renderWorld(ctx, game); }
  renderUI(game) { this.base.renderUI(game); }
}

// 记录摘要（成就页/报告共用）
export function endgameRecordSummary(layer, data) {
  const eg = (data && data.endgame) || {};
  const rec = layer === 3 ? (eg.eye || {}) : layer === 2 ? (eg.abyss || {}) : null;
  if (!rec) {
    const runs = (data && data.runs) | 0;
    return `已结算 ${runs} 局`;
  }
  return `已渡 ${rec.clears | 0}/${rec.runs | 0} · 最高 ${rec.bestScore | 0} 分`;
}
