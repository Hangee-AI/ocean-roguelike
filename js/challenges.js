// 挑战关定义（1~2 个）+ 每日固定种子说明。
// 约束：不改 config.js 的平衡表；挑战倍率只在本文件里。
// 固定种子：游戏本身以当天日期 YYYYMMDD 作为种子，地图/鱼群/BOSS 当天固定，
// 因此挑战关天然满足"每日固定种子"，无需重建已烘焙的海图。
export const CHALLENGES = {
  no_supply: {
    id: 'challenge:no_supply',
    key: 'no_supply',
    name: '断粮航线',
    desc: '无补给 · 每日种子',
    rule: '本局不刷新任何补给：没有修理包、没有道具波，只能靠走位和构筑撑到撤离。',
    noItems: true,
    spawnMul: 1.18,
    dmgMul: 1.06,
    startHp: 1,
  },
  bare_hull: {
    id: 'challenge:bare_hull',
    key: 'bare_hull',
    name: '残躯试航',
    desc: '六成船体 · 每日种子',
    rule: '开局船体只有 60%，敌人更凶：每一次贴脸都要用命换。',
    noItems: false,
    spawnMul: 1.12,
    dmgMul: 1.12,
    startHp: 0.6,
  },
};

export const CHALLENGE_ORDER = ['no_supply', 'bare_hull'];

export function challengeOfMode(modeId) {
  return CHALLENGE_ORDER.map((k) => CHALLENGES[k]).find((c) => c.id === modeId) || null;
}

export function dailySeed(date = new Date()) {
  return `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}`;
}

// 与 SoloMode 组合：挑战只改压力倍率，出生/相机/胜负仍走单人规则。
export class ChallengeMode {
  constructor(base, def) {
    this.base = base;
    this.def = def;
    this.id = def.id;
    this.name = def.name;
  }

  spawns(map) { return this.base.spawns(map); }

  tunePhase(phase) {
    const b = this.base.tunePhase(phase);
    return {
      spawnRate: b.spawnRate * (this.def.spawnMul || 1),
      cap: Math.round(b.cap * Math.min(1.18, this.def.spawnMul || 1)),
      speedMul: b.speedMul,
      dmgMul: b.dmgMul * (this.def.dmgMul || 1),
    };
  }

  beforeUpdate(dt, game) { this.base.beforeUpdate(dt, game); }
  syncWrecks(game) { this.base.syncWrecks(game); }
  cameraTarget(game) { return this.base.cameraTarget(game); }
  isDefeated(game) { return this.base.isDefeated(game); }
  renderWorld(ctx, game) { this.base.renderWorld(ctx, game); }
  renderUI(game) { this.base.renderUI(game); }
}
