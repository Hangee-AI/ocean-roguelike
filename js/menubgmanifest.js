// P24 主菜单轮换背景运行时清单（由 tools/p24/sync_menu_bg.mjs 同步/校验）
// 美术线 docs/P24/bg/manifest.json 尚未交付时，运行时先接视觉线已生成的 4 张暗黑海面图；
// 交付后运行 `node tools/p24/sync_menu_bg.mjs`，会把 docs/P24/bg/<scene-id>/ 的分层图
// 复制到 assets/art/p24/bg/<scene-id>/ 并重写本文件（每层 hi/lo 两档分辨率、depth 视差）。
export const MENU_BG_MANIFEST = {
  version: 'p24-menu-bg-v1',
  rotation: { hold: 10, fade: 1.8 },
  scenes: [
    {
      id: 'menu', label: '月下海兽',
      hi: 'assets/art/p24/bg/bg_menu.webp', lo: 'assets/art/p24/bg/bg_menu_960.webp',
      focus: { x: 0.44, y: 0.52 }, lamp: { x: 0.165, y: 0.775, r: 0.085 },
      beam: { x: 0.845, y: 0.365, ang: 3.14159 * 0.86, len: 0.72 },
    },
    {
      id: 'lagoon', label: '环礁夜航',
      hi: 'assets/art/p24/bg/bg_lagoon.webp', lo: 'assets/art/p24/bg/bg_lagoon_960.webp',
      focus: { x: 0.45, y: 0.52 }, lamp: { x: 0.205, y: 0.745, r: 0.08 },
    },
    {
      id: 'combat', label: '礁心怒潮',
      hi: 'assets/art/p24/bg/bg_combat.webp', lo: 'assets/art/p24/bg/bg_combat_960.webp',
      focus: { x: 0.48, y: 0.5 }, lamp: { x: 0.695, y: 0.255, r: 0.095 },
    },
    {
      id: 'result', label: '雾港归帆',
      hi: 'assets/art/p24/bg/bg_result.webp', lo: 'assets/art/p24/bg/bg_result_960.webp',
      focus: { x: 0.44, y: 0.52 }, lamp: { x: 0.315, y: 0.705, r: 0.085 },
    },
  ],
};
