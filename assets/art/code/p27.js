// P27「内容纵深与质量双升」子包入口：先注册内容，再装核心包装与战斗规则。
import './p27data.js';
import { installP27Core, p27RefreshMenuCaches } from './p27core.js';
import { installP27Game, P27_DEBUG } from './p27game.js';
import { installP29Variants } from './p29variants.js';
import { installP29Ecosystem } from './p29ecosystem.js';
import { P27_DATA } from './p27data.js';
import { ANOMALY_ORDER } from '../../../js/anomalies.js';
import { CONFIG } from '../../../js/config.js';

try { installP27Core(); installP27Game(); installP29Variants(); installP29Ecosystem(); } catch (e) { globalThis.__P27_LOAD_ERROR = String((e && e.stack) || e); console.warn('P27 install failed', e); }
try {
  if (typeof window !== 'undefined') {
    window.__P27 = { ...P27_DEBUG, data: P27_DATA, version: 'P27.1' };
    // 全解锁试玩入口：URL ?p27=all 或控制台 __P27.unlockAll()
    const unlockAll = () => {
      try {
        // 独立测试开关：只在本标签页会话内有效，不影响默认对外解锁节奏
        window.sessionStorage && window.sessionStorage.setItem('p27_test_all', '1');
        const g = window.__game;
        const ws = (g && (g.worldSave || (g.menu && g.menu.world))) || null;
        if (ws && ws.data) {
          ws.data.regions = ws.data.regions || {};
          for (const id of ['lagoon', 'strait', 'abyss', 'vortex', 'isles', 'guixu', 'mirror', 'ember']) {
            ws.data.regions[id] = ws.data.regions[id] || { state: 'located', progress: 0, cleared: false, boss: false, firstClear: false, clears: 0 };
            ws.data.regions[id].state = 'located';
          }
          ws.save && ws.save();
        }
        const arc = g && g.archive;
        if (arc && arc.data) { arc.data.ach = arc.data.ach || {}; arc.data.maps = arc.data.maps || {}; for (const m of ['mirror', 'ember']) arc.data.maps[m] = 1; arc.save && arc.save(); }
        p27RefreshMenuCaches();
      } catch (e) {  }
      return true;
    };
    window.__P27.unlockAll = unlockAll;
    try { const q = window.location && window.location.search || ''; if (/p27=all/.test(q)) setTimeout(unlockAll, 500); } catch (e) {  }
  }
} catch (e) {  }
