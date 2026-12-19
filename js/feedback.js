// P18-C1 打击反馈层：15 把武器的命中/攻击反馈档案与分级上限。
// 只影响表现（命中特效/冲击形/屏幕反馈/音色键），不改任何武器数值与结算。
// 数据口径与《制作手册》§1.2 AC-HIT-01~06 对齐：
//   轻击 20–30ms / 中击 50ms / 重击 75ms / 总上限 ≤110ms；轻击冷却 ≥280ms；
//   命中白闪 ≤60ms；屏震/击退/伤害数字全部有硬上限，并受设置开关/降档控制。
import { CONFIG } from './config.js';
import { FEEL } from './content.js';
import { EVOLUTIONS } from './codexdata.js';

// 武器 id → 命中事件 src（与 audio.js / C2 的 HIT_VOICES 键保持一致）
export const WEAPON_SRC = {
  broadside: 'cannon',
  lightning: 'lightning',
  lantern: 'fire',
  dolphin: 'dolphin',
  whirlpool: 'vortex',
  charge: 'charge',
  frost: 'frost',
  mine: 'mine',
  beacon: 'beacon',
  ballista: 'harpoon',
  whalesong: 'sonic',
  tentacle: 'tentacle',
  trawl: 'trawl',
  depthcharge: 'depth',
  whaleoil: 'oilspray',
  cleaver: 'cleaver',
  tether: 'tether',
  ricochet: 'ricochet',
};

export const SRC_WEAPON = Object.fromEntries(Object.entries(WEAPON_SRC).map(([w, s]) => [s, w]));

// P21-02 分支进化反馈键：由 codexdata.EVOLUTIONS 单源派生（必须定义对应 HIT_PROFILES）
export const BRANCH_SRC = Object.fromEntries(
  EVOLUTIONS.filter((e) => e.branch && e.feedbackSrc).map((e) => [e.weapon, e.feedbackSrc])
);

// 每个命中 src 一份反馈档案：
//   style  → vfx.js 命中形体分支
//   shake  → 命中屏震系数（轻/中/重基值 × 系数，再受设置与上限约束）
//   kick   → 中/重击定向镜头后坐（像素，再受设置与上限约束）
//   punch  → 重击镜头缩放脉冲
//   impact → 世界层命中冲击形的颜色（HUD 绘制在鱼之上、BOSS 预警之下）
//   glyph  → 世界层命中冲击形的形状
//   flash  → 鱼体白闪强度系数（0~1；受设置与 60ms 上限约束）
export const HIT_PROFILES = {
  cannon: {
    src: 'cannon', weapon: 'broadside', name: '舷侧火炮', style: 'cannon', fam: 'cannon',
    shake: 1.0, kick: 0.5, punch: 0, impact: '#ffe1a0', glyph: 'burst', flash: 1.0, evolve: 'cannon',
  },
  lightning: {
    src: 'lightning', weapon: 'lightning', name: '引雷桅杆', style: 'lightning', fam: 'lightning',
    shake: 0.78, kick: 0.3, punch: 0, impact: '#bfe8ff', glyph: 'fork', flash: 0.9, evolve: 'lightning',
  },
  fire: {
    src: 'fire', weapon: 'lantern', name: '照明灯笼', style: 'fire', fam: 'fire',
    shake: 0.58, kick: 0.12, punch: 0, impact: '#ffb070', glyph: 'ember', flash: 0.7, evolve: 'fire',
  },
  dolphin: {
    src: 'dolphin', weapon: 'dolphin', name: '海豚伙伴', style: 'dolphin', fam: 'dolphin',
    shake: 0.7, kick: 0.2, punch: 0, impact: '#9fe8ff', glyph: 'arc', flash: 0.9, evolve: 'dolphin',
  },
  vortex: {
    src: 'vortex', weapon: 'whirlpool', name: '唤潮螺', style: 'vortex', fam: 'vortex',
    shake: 0.68, kick: 0, punch: 0, impact: '#8fe8e0', glyph: 'spiral', flash: 0.75, evolve: 'vortex',
  },
  charge: {
    src: 'charge', weapon: 'charge', name: '突进冲角', style: 'charge', fam: 'charge',
    shake: 1.05, kick: 0.8, punch: 0.002, impact: '#ffd98e', glyph: 'chevron', flash: 1.0, evolve: 'charge',
  },
  frost: {
    src: 'frost', weapon: 'frost', name: '寒潮领域', style: 'frost', fam: 'frost',
    shake: 0.62, kick: 0.15, punch: 0, impact: '#dff8ff', glyph: 'shard', flash: 0.8, evolve: 'frost',
  },
  mine: {
    src: 'mine', weapon: 'mine', name: '水雷', style: 'mine', fam: 'mine',
    shake: 1.05, kick: 0.7, punch: 0.002, impact: '#ffc07a', glyph: 'burst', flash: 1.0, evolve: 'mine',
  },
  beacon: {
    src: 'beacon', weapon: 'beacon', name: '灯塔光束', style: 'beacon', fam: 'beacon',
    shake: 0.68, kick: 0.2, punch: 0, impact: '#fff0c0', glyph: 'beam', flash: 0.8, evolve: 'beacon',
  },
  harpoon: {
    src: 'harpoon', weapon: 'ballista', name: '船首弩', style: 'harpoon', fam: 'harpoon',
    shake: 0.95, kick: 0.65, punch: 0, impact: '#f0e8d0', glyph: 'spike', flash: 0.95, evolve: 'harpoon',
  },
  sonic: {
    src: 'sonic', weapon: 'whalesong', name: '鲸歌', style: 'sonic', fam: 'sonic',
    shake: 0.85, kick: 0.3, punch: 0, impact: '#bfeef2', glyph: 'ring', flash: 0.85, evolve: 'sonic',
  },
  tentacle: {
    src: 'tentacle', weapon: 'tentacle', name: '章鱼幼体', style: 'tentacle', fam: 'tentacle',
    shake: 0.86, kick: 0.35, punch: 0, impact: '#c8b0e0', glyph: 'lash', flash: 0.9, evolve: 'tentacle',
  },
  trawl: {
    src: 'trawl', weapon: 'trawl', name: '拖网', style: 'trawl', fam: 'trawl',
    shake: 0.66, kick: 0.15, punch: 0, impact: '#b8d8d0', glyph: 'net', flash: 0.75, evolve: 'trawl',
  },
  depth: {
    src: 'depth', weapon: 'depthcharge', name: '深水炸弹', style: 'depth', fam: 'depth',
    shake: 1.05, kick: 0.7, punch: 0.0025, impact: '#e8f6f4', glyph: 'geyser', flash: 1.0, evolve: 'depth',
  },
  oilspray: {
    src: 'oilspray', weapon: 'whaleoil', name: '鲸油喷筒', style: 'oilspray', fam: 'oilspray',
    shake: 0.58, kick: 0.1, punch: 0, impact: '#d8b06a', glyph: 'splat', flash: 0.7, evolve: 'oilspray',
  },
  // P21-05 三把新武器：斩浪斧 / 缚潮索 / 回潮刃
  cleaver: {
    src: 'cleaver', weapon: 'cleaver', name: '斩浪斧', style: 'cleaver', fam: 'cleaver',
    shake: 1.0, kick: 0.55, punch: 0.001, impact: '#ffe2a8', glyph: 'chevron', flash: 1.0, evolve: 'cleaver',
  },
  tether: {
    src: 'tether', weapon: 'tether', name: '缚潮索', style: 'tether', fam: 'tether',
    shake: 0.72, kick: 0.2, punch: 0, impact: '#cfe4d8', glyph: 'ring', flash: 0.8, evolve: 'tether',
  },
  ricochet: {
    src: 'ricochet', weapon: 'ricochet', name: '回潮刃', style: 'ricochet', fam: 'ricochet',
    shake: 0.78, kick: 0.3, punch: 0, impact: '#9fe8d8', glyph: 'spiral', flash: 0.85, evolve: 'ricochet',
  },
  mineBranch: {
    src: 'mineBranch', weapon: 'mine', name: '迎潮猎雷', style: 'mine', fam: 'mine', branch: true,
    shake: 1.05, kick: 0.7, punch: 0.002, impact: '#8fe8ff', glyph: 'ring', flash: 1.0, evolve: 'mineBranch',
  },
  harpoonBranch: {
    src: 'harpoonBranch', weapon: 'ballista', name: '猎首重弩', style: 'harpoon', fam: 'harpoon', branch: true,
    shake: 0.95, kick: 0.65, punch: 0, impact: '#ffe0b0', glyph: 'spike', flash: 0.95, evolve: 'harpoonBranch',
  },
  sonicBranch: {
    src: 'sonicBranch', weapon: 'whalesong', name: '引潮鲸歌', style: 'sonic', fam: 'sonic', branch: true,
    shake: 0.85, kick: 0.3, punch: 0, impact: '#c8a8ff', glyph: 'spiral', flash: 0.85, evolve: 'sonicBranch',
  },
  cannonBranch: {
    src: 'cannonBranch', weapon: 'broadside', name: '裂浪重炮', style: 'cannon', fam: 'cannon', branch: true,
    shake: 1.15, kick: 0.7, punch: 0.002, impact: '#bfe8ff', glyph: 'spike', flash: 1.0, evolve: 'cannonBranch',
  },
  chargeBranch: {
    src: 'chargeBranch', weapon: 'charge', name: '回旋冲角', style: 'charge', fam: 'charge', branch: true,
    shake: 0.95, kick: 0.6, punch: 0.001, impact: '#8fe8ff', glyph: 'chevron', flash: 1.0, evolve: 'chargeBranch',
  },
  beaconBranch: {
    src: 'beaconBranch', weapon: 'beacon', name: '猎潮灯塔', style: 'beacon', fam: 'beacon', branch: true,
    shake: 0.62, kick: 0.15, punch: 0, impact: '#bfe8ff', glyph: 'beam', flash: 0.85, evolve: 'beaconBranch',
  },
  dolphinBranch: {
    src: 'dolphinBranch', weapon: 'dolphin', name: '破浪箭豚', style: 'dolphin', fam: 'dolphin', branch: true,
    shake: 0.72, kick: 0.25, punch: 0, impact: '#8fe8ff', glyph: 'arc', flash: 0.9, evolve: 'dolphinBranch',
  },
  hullRam: {
    src: 'hullRam', weapon: null, name: '破浪撞艏', style: 'ram', fam: 'default',
    shake: 0.85, kick: 0.4, punch: 0, impact: '#ffcf8a', glyph: 'burst', flash: 0.9, evolve: 'ram',
  },
  hullLaunch: {
    src: 'hullLaunch', weapon: null, name: '弹射甲板', style: 'ram', fam: 'default',
    shake: 0.95, kick: 0.45, punch: 0.001, impact: '#ffb56a', glyph: 'burst', flash: 0.95, evolve: 'ram',
  },
  hullCounter: {
    src: 'hullCounter', weapon: null, name: '反震护舷', style: 'ram', fam: 'default',
    shake: 1.0, kick: 0.5, punch: 0, impact: '#ff9f7a', glyph: 'ring', flash: 1.0, evolve: 'ram',
  },
  hullHook: {
    src: 'hullHook', weapon: null, name: '倒钩拖索', style: 'harpoon', fam: 'harpoon',
    shake: 0.6, kick: 0.2, punch: 0, impact: '#c8b0e0', glyph: 'spike', flash: 0.8, evolve: 'harpoon',
  },
  hullAnchor: {
    src: 'hullAnchor', weapon: null, name: '落锚定波', style: 'sonic', fam: 'sonic',
    shake: 0.9, kick: 0.3, punch: 0, impact: '#b8e8dc', glyph: 'ring', flash: 0.9, evolve: 'sonic',
  },
  ram: {
    src: 'ram', weapon: null, name: '撞击', style: 'ram', fam: 'default',
    shake: 1.0, kick: 0.5, punch: 0, impact: '#e8f6f4', glyph: 'burst', flash: 1.0, evolve: 'ram',
  },
};

export const DEFAULT_PROFILE = HIT_PROFILES.ram;

export function hitProfile(src) {
  return HIT_PROFILES[src] || DEFAULT_PROFILE;
}

export function evolveProfile(kind, variant = 'base') {
  const src = (variant === 'branch' && BRANCH_SRC[kind])
    ? BRANCH_SRC[kind]
    : (WEAPON_SRC[kind] || (HIT_PROFILES[kind] ? kind : 'cannon'));
  return hitProfile(src);
}

// 反馈分级与上限：全部可由探针读出，禁止散落在各武器里各调一套
export const FEEDBACK_TIERS = {
  lightMax: 29,
  midMax: 69,
  stop: {
    light: FEEL.hit.lightStop,
    mid: FEEL.hit.midStop,
    heavy: FEEL.hit.heavyStop,
    killExtra: FEEL.hit.killExtra,
    critExtra: FEEL.hit.critExtra,
    max: (CONFIG.feedback.caps && CONFIG.feedback.caps.hitstop) || 0.11,
    lightCd: FEEL.hit.lightCd,
    midLock: 0.20,
    heavyLock: 0.36,
    combo: FEEL.combo.tiers.map((t) => t.hitstop || 0),
  },
  shake: {
    light: FEEL.hit.lightShake,
    mid: FEEL.hit.midShake,
    heavy: FEEL.hit.heavyShake,
    capPerHit: (CONFIG.feedback.caps && CONFIG.feedback.caps.hitShake) || 6.5,
    capWorld: (CONFIG.feedback.caps && CONFIG.feedback.caps.screenShake) || 16,
    combo: FEEL.combo.tiers.map((t) => t.shake || 0),
  },
  knock: {
    light: FEEL.hit.lightKnock,
    mid: FEEL.hit.midKnock,
    heavy: FEEL.hit.heavyKnock,
    capHit: (CONFIG.feedback.caps && CONFIG.feedback.caps.genericKnock) || 14,
    capWorld: (CONFIG.feedback.caps && CONFIG.feedback.caps.knock) || 42,
    shipImpulse: FEEL.hit.shipImpulse,
    shipImpulseMax: FEEL.hit.shipImpulseMax,
  },
  flash: {
    duration: (CONFIG.feedback.caps && CONFIG.feedback.caps.hitFlash) || 0.06,
    reduced: 0.035,
    max: (CONFIG.feedback.caps && CONFIG.feedback.caps.hitFlash) || 0.06,
  },
  numbers: {
    maxFloaters: (CONFIG.feedback.caps && CONFIG.feedback.caps.floaters) || 24,
    maxHitFloaters: (CONFIG.feedback.caps && CONFIG.feedback.caps.hitFloaters) || 12,
    maxImpacts: (CONFIG.feedback.caps && CONFIG.feedback.caps.impacts) || 8,
    hitMergeDist: 26,
    hitMergeWindow: 0.4,
    lowFxHitFloaters: 8,
  },
};

// 给探针/报告用的完整规格快照（含当前设置的有效倍率）
export function feedbackSpec(settings = null) {
  const s = settings;
  return {
    tiers: FEEDBACK_TIERS,
    caps: (CONFIG.feedback && CONFIG.feedback.caps) || {},
    settings: {
      shake: s ? s.shakeMode : 'std',
      hitstop: s ? s.hitstopMode : 'std',
      flash: s ? s.flashMode : 'std',
      dmgNum: s ? s.dmgNumMode : 'full',
      knock: s ? s.knockMode : 'std',
      fx: s ? s.fxPref : 'auto',
      scales: s ? {
        shake: s.shakeScale, hitstop: s.hitstopScale, flash: s.flashScale, knock: s.knockScale,
      } : { shake: 1, hitstop: 1, flash: 1, knock: 1 },
    },
    branches: Object.entries(BRANCH_SRC).map(([kind, src]) => {
      const p = hitProfile(src);
      return { kind, src, name: p.name, impact: p.impact, glyph: p.glyph };
    }),
    weapons: Object.values(WEAPON_SRC).map((src) => {
      const p = hitProfile(src);
      return {
        weapon: p.weapon, src, name: p.name, style: p.style,
        shake: p.shake, kick: p.kick, punch: p.punch,
        impact: p.impact, glyph: p.glyph, flash: p.flash,
        evolve: p.evolve,
      };
    }),
  };
}
