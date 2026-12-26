// P24 视觉线资产接入点（统一登记，当前全部「待接」）
//
// 规则：
// - 未接到的槽位保持 status='pending'、src=null：不会发请求、不会画占位图。
// - 已接槽位 status='ready' 并填 src，以下接入点自动生效：
//   * 帆船三阶：js/ship.js render() → `p24Ship_${kind}_s${stage}` 全身贴图（sail 为 U0 重点；
//     s1/s2/s3 对应 0.56 / 0.84 / 1.12 三阶剪影）。
//   * 珊瑚礁母：js/biomeBoss.js renderUnder()/ _drawPortrait() → `p24Boss_reef`，替换 p20 立绘。
//   * 3 敌人：js/fish.js render() → `p24Enemy_${kind}`；交付的 3 张按实际 kind 填槽即可。
//   * 3 武器进化：js/ship.js render() → `p24Evo_${weapon}${_branch?}` 覆在船体进化形态上。
// - 未接到的槽位在交付报告中逐项标「待接」，禁止用自绘占位图顶替。
import { EVOLUTIONS } from './codexdata.js';

const SHIP_KINDS = ['sail', 'ram', 'lantern', 'icebreaker', 'fisher'];
const ENEMY_KINDS = ['common', 'swift', 'armored', 'poison', 'puffer', 'eel', 'angler', 'herring',
  'elite', 'rammer', 'siphon', 'herald'];

function slot(id, label, extra = {}) {
  return { id, label, status: 'pending', src: null, ...extra };
}

export const P24_ART_SLOTS = {
  // 帆船三阶（U0 样板重点，其余船型一并留槽）
  ships: Object.fromEntries(SHIP_KINDS.flatMap((kind) => [1, 2, 3].map((stage) => {
    const key = `${kind}_s${stage}`;
    return [key, slot(`p24Ship_${key}`, `${kind} 第${stage}阶`, { kind, stage, u0: kind === 'sail' })];
  }))),
  // 五 Boss：p1 常态 / p2 二阶段独立造型（biomeBoss 按 this.tide 切换）
  boss: Object.fromEntries([
    ['reef', '珊瑚礁母'], ['ice', '冰海巨鲸'], ['village', '焚村海妖'],
    ['graveyard', '沉船缝合怪'], ['trench', '裂谷之喉'],
  ].flatMap(([type, label]) => [
    [type, slot(`p24Boss_${type}`, label, { type, phase: 1, u0: type === 'reef' })],
    [`${type}_p2`, slot(`p24Boss_${type}_p2`, `${label} · 二阶段`, { type, phase: 2 })],
  ])),
  // 敌人：U0 珊瑚礁湖 3 敌人交付后按实际 kind 填 src；其余 kind 槽位用于后续图
  enemies: Object.fromEntries(ENEMY_KINDS.map((kind) => [
    kind, slot(`p24Enemy_${kind}`, `${kind}`, { kind, u0: ['herring', 'poison', 'puffer'].includes(kind) }),
  ])),
  // 武器进化：3 张交付后按 evo id 填 src；覆盖 EVOLUTIONS 全表
  evolutions: Object.fromEntries(EVOLUTIONS.flatMap((evo) => {
    const base = evo.branch ? `evo_${evo.weapon}_branch` : `evo_${evo.weapon}`;
    return [[base, slot(`p24Evo_${base}`, evo.name, { weapon: evo.weapon, branch: !!evo.branch })]];
  })),
};

// U2 实机接入：15 阶船体（5 船 × s1/s2/s3）与 5 Boss × 2 形态（透明背景 PNG，位于 assets/art 分包）
const P24_RUNTIME_READY = {
  p24Ship_sail_s1: 'assets/art/p24/runtime/ships/ship_sail_s1.png',
  p24Ship_sail_s2: 'assets/art/p24/runtime/ships/ship_sail_s2.png',
  p24Ship_sail_s3: 'assets/art/p24/runtime/ships/ship_sail_s3.png',
  p24Ship_ram_s1: 'assets/art/p24/runtime/ships/ship_ram_s1.png',
  p24Ship_ram_s2: 'assets/art/p24/runtime/ships/ship_ram_s2.png',
  p24Ship_ram_s3: 'assets/art/p24/runtime/ships/ship_ram_s3.png',
  p24Ship_lantern_s1: 'assets/art/p24/runtime/ships/ship_lantern_s1.png',
  p24Ship_lantern_s2: 'assets/art/p24/runtime/ships/ship_lantern_s2.png',
  p24Ship_lantern_s3: 'assets/art/p24/runtime/ships/ship_lantern_s3.png',
  p24Ship_icebreaker_s1: 'assets/art/p24/runtime/ships/ship_icebreaker_s1.png',
  p24Ship_icebreaker_s2: 'assets/art/p24/runtime/ships/ship_icebreaker_s2.png',
  p24Ship_icebreaker_s3: 'assets/art/p24/runtime/ships/ship_icebreaker_s3.png',
  p24Ship_fisher_s1: 'assets/art/p24/runtime/ships/ship_fisher_s1.png',
  p24Ship_fisher_s2: 'assets/art/p24/runtime/ships/ship_fisher_s2.png',
  p24Ship_fisher_s3: 'assets/art/p24/runtime/ships/ship_fisher_s3.png',
  p24Boss_reef: 'assets/art/p24/runtime/bosses/boss_reef_p1.png',
  p24Boss_reef_p2: 'assets/art/p24/runtime/bosses/boss_reef_p2.png',
  p24Boss_ice: 'assets/art/p24/runtime/bosses/boss_ice_p1.png',
  p24Boss_ice_p2: 'assets/art/p24/runtime/bosses/boss_ice_p2.png',
  p24Boss_village: 'assets/art/p24/runtime/bosses/boss_village_p1.png',
  p24Boss_village_p2: 'assets/art/p24/runtime/bosses/boss_village_p2.png',
  p24Boss_graveyard: 'assets/art/p24/runtime/bosses/boss_graveyard_p1.png',
  p24Boss_graveyard_p2: 'assets/art/p24/runtime/bosses/boss_graveyard_p2.png',
  p24Boss_trench: 'assets/art/p24/runtime/bosses/boss_trench_p1.png',
  p24Boss_trench_p2: 'assets/art/p24/runtime/bosses/boss_trench_p2.png',
};
for (const [id, src] of Object.entries(P24_RUNTIME_READY)) {
  const m = /^p24Ship_(\w+)_s([1-3])$/.exec(id);
  if (m && P24_ART_SLOTS.ships[`${m[1]}_s${m[2]}`]) { P24_ART_SLOTS.ships[`${m[1]}_s${m[2]}`].status = 'ready'; P24_ART_SLOTS.ships[`${m[1]}_s${m[2]}`].src = src; }
  const b = /^p24Boss_(\w+?)(_p2)?$/.exec(id);
  if (b && P24_ART_SLOTS.boss[`${b[1]}${b[2] ? '_p2' : ''}`]) { const sl = P24_ART_SLOTS.boss[`${b[1]}${b[2] ? '_p2' : ''}`]; sl.status = 'ready'; sl.src = src; }
}

// P24-CARDUI：升级选卡 v2 的插画图标与升级页背景（均位于 assets/art 分包，不占主包体积）
// 裂浪重炮暂无独立图标，暂用同家族 icon_broadside 占槽，缺口清单见 docs/handoff/REPORT_P24-CARDUI-INT.md
export const P24_CARDUI_SPRITES = {
  p24Card_icon_ballista: 'assets/art/p24/cardui/icons/icon_ballista.png',
  p24Card_icon_broadside: 'assets/art/p24/cardui/icons/icon_broadside.png',
  p24Card_icon_whirlpool: 'assets/art/p24/cardui/icons/icon_whirlpool.png',
  p24Card_icon_evo_chain_battery: 'assets/art/p24/cardui/icons/icon_evo_chain_battery.png',
  p24Card_icon_evo_abyss_tide: 'assets/art/p24/cardui/icons/icon_evo_abyss_tide.png',
  p24Card_icon_evo_headhunter_ballista: 'assets/art/p24/cardui/icons/icon_evo_headhunter_ballista.png',
  p24Card_icon_frostlance: 'assets/art/p24/cardui/icons/icon_frostlance.png',
  p24Card_icon_evo_frostlance: 'assets/art/p24/cardui/icons/icon_evo_frostlance.png',
  p24Card_icon_tidestele: 'assets/art/p24/cardui/icons/icon_tidestele.png',
  p24Card_icon_evo_tidestele: 'assets/art/p24/cardui/icons/icon_evo_tidestele.png',
  p24Card_icon_lantern: 'assets/art/p24/cardui/icons/icon_lantern.png',
  p24Card_icon_evo_lantern: 'assets/art/p24/cardui/icons/icon_evo_lantern.png',
  p24LevelupBg: 'assets/art/p24/bg/ink-tide-home/composite-1280x720.webp',
  p24LevelupBgShort: 'assets/art/p24/bg/ink-tide-home/composite-844x390.webp',
};

// 当前可加载的 P24 贴图（视觉线未交付 = 空表）
export const P24_RUNTIME_SPRITES = Object.fromEntries(
  Object.values(P24_ART_SLOTS).flatMap((group) => Object.values(group))
    .filter((s) => s.status === 'ready' && s.src)
    .map((s) => [s.id, s.src]),
);

function applyReady(group, key, src) {
  const s = group && group[key];
  if (!s) return false;
  s.status = 'ready';
  s.src = src;
  return true;
}

// 视觉线交付后可在启动时调用（也可直接把上方 slot 改为 ready+src）
export function registerP24Ready(kind, key, src) {
  if (!src) return false;
  if (kind === 'ship') {
    const m = /^(\w+)_s([1-3])$/.exec(key);
    return m ? applyReady(P24_ART_SLOTS.ships, key, src) : false;
  }
  if (kind === 'boss') return applyReady(P24_ART_SLOTS.boss, key, src);
  if (kind === 'enemy') return applyReady(P24_ART_SLOTS.enemies, key, src);
  if (kind === 'evo') return applyReady(P24_ART_SLOTS.evolutions, key, src);
  return false;
}

export function p24ArtStatus() {
  const groups = Object.entries(P24_ART_SLOTS).map(([g, slots]) => {
    const list = Object.values(slots);
    return {
      group: g,
      total: list.length,
      ready: list.filter((s) => s.status === 'ready').length,
      pending: list.filter((s) => s.status !== 'ready').map((s) => s.id),
    };
  });
  return { version: 'P24-04', groups };
}

export function p24EvolutionForPlayer(images, player) {
  const out = [];
  if (!images || !images.get || !player) return out;
  const w = player.weapons || {};
  for (const evo of EVOLUTIONS) {
    const id = evo.weapon;
    if (!id || (w[id] | 0) <= 0) continue;
    const inst = id === 'broadside' ? player.cannon : player[id];
    if (!inst || !inst.evolved) continue;
    if (!!evo.branch !== (inst.variant === 'branch')) continue;
    const key = evo.branch ? `p24Evo_evo_${id}_branch` : `p24Evo_evo_${id}`;
    const img = images.get(key);
    if (img && typeof img === 'object') out.push({ id, branch: !!evo.branch, img });
  }
  return out;
}
