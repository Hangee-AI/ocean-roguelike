// 游戏入口：初始化画布与系统信息，启动主循环
// 长线内容（图鉴/成就/挑战/无尽）用 LonglineGame 子类挂载，不改 js/game.js 主循环。
// 大世界海图层再挂一层 WorldGame 子类：只接管 scene === 'world'。
import { ContractGame as WorldGame } from './js/contracts.js';
import { CONFIG } from './js/config.js';
import { installG0 } from './js/g0mode.js';

// 开发调试：?debug=1 或 globalThis.__DEBUG_STATS 打开 HUD 调试行（正式包默认关闭）
try {
  const q = (globalThis.location && globalThis.location.search) || '';
  if (globalThis.__DEBUG_STATS || /(?:^|[?&])debug=1(?:&|$)/.test(q)) CONFIG.debug.showStats = true;
} catch (e) { /* 平台无 location 时保持默认关闭 */ }

const systemInfo = tt.getSystemInfoSync();
const canvas = tt.createCanvas();

export const game = new WorldGame(canvas, systemInfo);
// G0：默认入口直接进入 60 秒核心战斗；?classic=1 保留旧主菜单/备战/海图流程（供回归）。
// ?auto=1 仍走旧自动开局，避免影响历史验收脚本。
try {
  const qs = new URLSearchParams((globalThis.location && globalThis.location.search) || '');
  const g0On = qs.get('classic') !== '1' && qs.get('g0') !== '0' && !qs.get('auto');
  if (g0On) installG0(game);
} catch (e) { console.error('G0 install failed', e); }
game.start();
