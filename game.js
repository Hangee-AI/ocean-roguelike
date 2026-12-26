// 游戏入口：初始化画布与系统信息，启动主循环
// 长线内容（图鉴/成就/挑战/无尽）用 LonglineGame 子类挂载，不改 js/game.js 主循环。
// 大世界海图层再挂一层 WorldGame 子类：只接管 scene === 'world'。
import { ContractGame as WorldGame } from './js/contracts.js';
import { CONFIG } from './js/config.js';

// P25 optional subpackage chunk: load before any game object reads content registries.
try { await import('./assets/art/code/p25.js'); } catch (e) { globalThis.__P25_LOAD_ERROR = String((e && e.message) || e); console.warn('P25 subpackage unavailable · running P24 baseline', e); }
try { await import('./assets/art/code/p26.js'); } catch (e) { globalThis.__P26_LOAD_ERROR = String((e && e.message) || e); console.warn('P26 UI subpackage unavailable · running P25 baseline', e); }
try { await import('./assets/art/code/p27.js'); } catch (e) { globalThis.__P27_LOAD_ERROR = String((e && e.message) || e); console.warn('P27 subpackage unavailable · running P26 baseline', e); }

// 开发调试：?debug=1 或 globalThis.__DEBUG_STATS 打开 HUD 调试行（正式包默认关闭）
try {
  const q = (globalThis.location && globalThis.location.search) || '';
  if (globalThis.__DEBUG_STATS || /(?:^|[?&])debug=1(?:&|$)/.test(q)) CONFIG.debug.showStats = true;
} catch (e) { /* 平台无 location 时保持默认关闭 */ }

const systemInfo = tt.getSystemInfoSync();
const canvas = tt.createCanvas();

export const game = new WorldGame(canvas, systemInfo);
game.start();
