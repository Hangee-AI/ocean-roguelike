// P26 全屏大气 UI 子包入口：只做页面系统与体验表达层，不修改 P25 内容与战斗数值。
// 由根 game.js 在 P25 之后动态 import；安装失败时主包仍可运行 P25。
import './p26ui.js';

export const P26_READY = true;
export const P26_INFO = {
  version: '1.0.0',
  name: '全屏大气 UI',
  pages: ['home', 'chart', 'dock', 'codex', 'codexDetail', 'journal', 'journalDetail', 'prep', 'modes', 'daily', 'lobby', 'settings', 'help'],
};
export default P26_INFO;