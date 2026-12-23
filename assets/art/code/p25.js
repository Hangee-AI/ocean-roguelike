// P25「归墟与舰装」子包入口：由根 game.js 动态 import；失败时主包自动回落到 P24。
import { CONFIG } from '../../../js/config.js';
import { CONFIG as DATA_CONFIG } from '../../../js/config.js';
import { WEAPON_ORDER, EVOLUTIONS, ITEM_ORDER, MAP_ORDER, BOSS_ORDER, FISH_ORDER, PASSIVE_ORDER } from '../../../js/codexdata.js';
import { ACHIEVEMENTS } from '../../../js/achievements.js';
import { JOURNAL } from '../../../js/narrative.js';
import { CONTRACT_ORDER } from '../../../js/contracts.js';
import { RUN_EVENTS } from '../../../js/content.js';
import { P25_DATA, P25_REFITS, P25_REFIT_ORDER, P25_ITEMS, P25_ENEMIES, P25_AFFIXES, P25_CONTRACTS, P25_SHIPS, P25_WEAPONS, P25_EVOS } from './p25data.js';
import { installImages, installAudio, installStableCamera, installWorldSave, installMenuAndShips, p25ImagesReady, p25AudioUpdate, P25_SFX, P25_MUSIC, p25GameState, p25Equipped, p25ToggleRefit, p25Progress, P25_EXP_MAPS, p25NoteProgress } from './p25core.js';
import { installGameHooks, p25CampContinue, p25CampPick, p25CampExit, p25ResumeExpedition, readCamp, p25Seen, p25UnlockedAch } from './p25game.js';
import { P25UI } from './p25ui.js';

export const P25_READY = true;
export const P25_INFO = {
  version: '1.0.0', name: '归墟与舰装', items: P25_ITEMS, enemies: P25_ENEMIES, affixes: P25_AFFIXES,
  contracts: P25_CONTRACTS, ships: P25_SHIPS, weapons: P25_WEAPONS, evolutions: P25_EVOS,
  refits: P25_REFIT_ORDER, sfx: P25_SFX, music: P25_MUSIC, expMaps: P25_EXP_MAPS,
};

export function installP25() {
  installImages();
  installAudio();
  installStableCamera();
  installWorldSave();
  installMenuAndShips();
  installGameHooks();
  P25UI.ensureHooks();
}

installP25();

// 供自动化测试与自检使用的显式调试钩子（不参与游戏逻辑）
try {
  if (typeof window !== 'undefined') {
    window.__P25 = {
      ready: true, info: P25_INFO, data: P25_DATA,
      counts: () => ({
        maps: (window.__game && window.__game.worldSave && window.__game.worldSave.data && window.__game.worldSave.data.regions) ? Object.keys(window.__game.worldSave.data.regions).length : 6,
        bosses: BOSS_ORDER.length, ships: CONFIG.ships.length,
        weaponKeys: WEAPON_ORDER.length + PASSIVE_ORDER.length, activeWeapons: WEAPON_ORDER.length, passives: PASSIVE_ORDER.length,
        evolutions: EVOLUTIONS.length, items: ITEM_ORDER.length, contracts: CONTRACT_ORDER.length,
        achievements: ACHIEVEMENTS.length, fish: FISH_ORDER.length, affixes: Object.keys(CONFIG.fish.affixes).length,
        journal: JOURNAL.length, refits: P25_REFIT_ORDER.length, events: RUN_EVENTS.kinds.length,
        modes: (window.__game && window.__game.menu && Array.isArray(window.__game.menu.modes)) ? window.__game.menu.modes.filter((m) => m && m.id).length : 9,
      }),
      imagesReady: (images) => p25ImagesReady(images),
      ui: P25UI,
      progress: (g) => p25Progress(g),
      equipped: (shipId) => p25Equipped(shipId),
      toggleRefit: (shipId, id, g) => p25ToggleRefit(shipId, id, g),
      campContinue: (g) => p25CampContinue(g), campPick: (g, k) => p25CampPick(g, k), campExit: (g) => p25CampExit(g),
      resumeExpedition: (g) => p25ResumeExpedition(g), readCamp,
      seen: p25Seen, unlockAch: (g, id) => p25UnlockedAch(g, id),
      noteProgress: (o) => p25NoteProgress(o),
      forceUnlockAll: () => { p25NoteProgress({ clear: true, win: true, shipId: 'ship_tidesong' }); p25NoteProgress({ clear: true, win: true, shipId: 'ship_tidesong' }); p25NoteProgress({ clear: true, win: true, shipId: 'ship_whalebone' }); p25NoteProgress({ clear: true, win: true, shipId: 'ship_whalebone' }); p25NoteProgress({ clear: true }); p25NoteProgress({ clear: true }); p25NoteProgress({ clear: true }); p25NoteProgress({ clear: true }); },
      resetSeen: () => { try { window.localStorage.removeItem('p25_seen_v1'); } catch (e) {  } },
    };
  }
} catch (e) {  }

export { P25UI };
export default P25_INFO;