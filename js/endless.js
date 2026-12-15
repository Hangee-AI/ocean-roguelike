// 无尽模式数值（单独成文件，不写进 config.js 的平衡表）。
// 规则：前 3 分钟与单人局完全一致；3:00 后每 60 秒为一段，敌人更密、更凶、更快。
export const ENDLESS = {
  id: 'endless',
  name: '无尽航行',
  desc: '3:00 后继续 · 每段更凶',
  segment: 60,            // 每段延长秒数
  baseDuration: 180,      // 与现有三分钟局对齐
  maxCap: 64,             // 同屏上限（性能预算内）
  spawnPerSegment: 0.22,  // 每段刷新率增幅
  capPerSegment: 0.12,    // 每段同屏上限增幅
  speedPerSegment: 0.035, // 每段速度增幅
  dmgPerSegment: 0.07,    // 每段伤害增幅
};

// 提供给人看的段落名：1 段 = 3:00~4:00
export function endlessStageName(stage) {
  return stage <= 0 ? '三分钟' : `第 ${stage} 段`;
}

// 与 SoloMode 组合，而不是复制玩法层：模式只在 tunePhase 上做超越 3 分钟的递增。
export class EndlessMode {
  constructor(base) {
    this.base = base;
    this.id = ENDLESS.id;
    this.name = ENDLESS.name;
    this.t = 0;
  }

  spawns(map) { return this.base.spawns(map); }

  tunePhase(phase) {
    const b = this.base.tunePhase(phase);
    const k = Math.max(0, this.t - ENDLESS.baseDuration) / ENDLESS.segment;
    return {
      spawnRate: b.spawnRate * (1 + ENDLESS.spawnPerSegment * k),
      cap: Math.min(ENDLESS.maxCap, Math.round(b.cap * (1 + ENDLESS.capPerSegment * k))),
      speedMul: b.speedMul * (1 + ENDLESS.speedPerSegment * k),
      dmgMul: b.dmgMul * (1 + ENDLESS.dmgPerSegment * k),
    };
  }

  beforeUpdate(dt, game) {
    this.t = game.director.time;
    this.base.beforeUpdate(dt, game);
  }

  syncWrecks(game) { this.base.syncWrecks(game); }
  cameraTarget(game) { return this.base.cameraTarget(game); }
  isDefeated(game) { return this.base.isDefeated(game); }
  renderWorld(ctx, game) { this.base.renderWorld(ctx, game); }
  renderUI(game) { this.base.renderUI(game); }
}
