

import { CONFIG } from './config.js';
import {
  readStored, backupCorruptSave, isFutureSave, parseSaveRaw, reportSaveNotice,
} from './storage.js';

const KEY = 'nuchaogufan_meta_v1';
const LEGACY_KEY = 'ocean_meta_v1'; 
const WORLD_KEY = 'nuchaogufan_world_v1';
const SAVE_VERSION = 1;
const FUTURE_TEXT = '船坞存档来自更高版本，已只读保护，不会覆盖原档';
const CORRUPT_TEXT = '船坞存档损坏，原档已备份，按可读部分恢复';

function shipDefOf(id) {
  return (CONFIG.ships || []).find((s) => s.id === id) || null;
}

// 蓝图船必须先在船型页真正持有图纸；旧档/缺字段一律视为未持有，不再出现“能设成在用”的假可选。
function shipBlueprintOwned(id) {
  const def = shipDefOf(id);
  if (!def) return false;
  if (!def.blueprint) return true;
  try {
    const raw = readStored(WORLD_KEY, '');
    const p = parseSaveRaw(raw);
    if (p.empty || p.bad || !p.data) return false;
    const list = Array.isArray(p.data.blueprints) ? p.data.blueprints : [];
    return list.includes(def.blueprint);
  } catch (e) {
    return false;
  }
}


const UNLOCK_WEAPON = {
  ballistaUnlock: 'ballista',
  lightningUnlock: 'lightning',
  dolphinUnlock: 'dolphin',
  tentacleUnlock: 'tentacle',
  frostUnlock: 'frost',
  whirlpoolUnlock: 'whirlpool',
  cleaverUnlock: 'cleaver',
  tetherUnlock: 'tether',
  ricochetUnlock: 'ricochet',
};

export class Meta {
  constructor() {
    this.relics = 0;
    
    this.upgrades = {};
    for (const id of Object.keys(CONFIG.meta.upgrades)) this.upgrades[id] = 0;
    
    this.loadout = [];
    
    this.ship = 'sail';
    this._load();
  }

  
  _load() {
    
    this.relics = 0;
    for (const id of Object.keys(this.upgrades)) this.upgrades[id] = 0;
    this.loadout = [];
    this.ship = 'sail';
    this._locked = false;
    try {
      const raw = readStored(KEY, LEGACY_KEY);
      const p = parseSaveRaw(raw);
      if (p.bad) {
        backupCorruptSave(KEY, raw);
        reportSaveNotice(KEY, 'corrupt', CORRUPT_TEXT);
        return;
      }
      if (p.empty) return;
      const d = p.data;
      const v = d.v | 0;
      if (v > SAVE_VERSION) {
        
        this._locked = true;
        reportSaveNotice(KEY, 'future', FUTURE_TEXT);
        return;
      }
      this.relics = Math.max(0, Math.min(999999, d.relics | 0));
      const ups = d.upgrades || {};
      for (const id of Object.keys(this.upgrades)) {
        const max = CONFIG.meta.upgrades[id].max;
        this.upgrades[id] = Math.max(0, Math.min(max, ups[id] | 0));
      }
      
      if (typeof d.ship === 'string' && shipBlueprintOwned(d.ship)) this.ship = d.ship;
      
      
      let migrated = false;
      if ((ups.anchorUnlock | 0) > 0 && !this.upgrades.ballistaUnlock) {
        this.upgrades.ballistaUnlock = 1;
        migrated = true;
      }
      if ((ups.thunderheadUnlock | 0) > 0 && !this.upgrades.whirlpoolUnlock) {
        this.upgrades.whirlpoolUnlock = 1;
        migrated = true;
      }
      
      
      
      const maxN = (CONFIG.buildFocus && CONFIG.buildFocus.loadoutMax) || 2;
      const legal = this.unlockedWeapons();
      let dirty = migrated;
      if (Array.isArray(d.loadout)) {
        const seen = new Set();
        for (const id of d.loadout) {
          if (typeof id !== 'string' || seen.has(id) || !legal.includes(id)) continue;
          seen.add(id);
          this.loadout.push(id);
          if (this.loadout.length >= maxN) break;
        }
      } else {
        this.loadout = legal.slice(0, maxN);
        dirty = true;
      }
      if (dirty) this._save();
    } catch (e) {
      
    }
  }

  _save() {
    if (this._locked || isFutureSave(KEY, SAVE_VERSION)) {
      if (isFutureSave(KEY, SAVE_VERSION)) reportSaveNotice(KEY, 'future', FUTURE_TEXT);
      return false;
    }
    try {
      tt.setStorageSync(KEY, JSON.stringify({
        v: SAVE_VERSION,
        relics: this.relics,
        upgrades: this.upgrades,
        loadout: this.loadout,
        ship: this.ship,
      }));
      return true;
    } catch (e) {
      
      return false;
    }
  }

  
  unlockedWeapons() {
    return Object.keys(UNLOCK_WEAPON).filter((u) => this.level(u) > 0).map((u) => UNLOCK_WEAPON[u]);
  }
  isEquipped(id) { return this.loadout.includes(id); }
  shipUnlocked(id) { return shipBlueprintOwned(id); }
  lockedShips() { return (CONFIG.ships || []).filter((s) => !shipBlueprintOwned(s.id)).map((s) => s.id); }
  shipId() { return shipBlueprintOwned(this.ship) ? (this.ship || 'sail') : 'sail'; }
  
  setShip(id) {
    if (!shipBlueprintOwned(id)) return false;
    this._load();
    this.ship = id;
    this._save();
    return true;
  }
  
  weaponPool() {
    return Object.keys(UNLOCK_WEAPON).map((node) => {
      const id = UNLOCK_WEAPON[node];
      return {
        id, node,
        name: (CONFIG.weapons[id] && CONFIG.weapons[id].name) || id,
        unlocked: this.level(node) > 0,
        equipped: this.loadout.includes(id),
      };
    });
  }
  
  toggleEquip(id) {
    const maxN = (CONFIG.buildFocus && CONFIG.buildFocus.loadoutMax) || 2;
    if (!this.unlockedWeapons().includes(id)) return 'locked';
    if (this.loadout.includes(id)) {
      this.loadout = this.loadout.filter((x) => x !== id);
      this._save();
      return false;
    }
    if (this.loadout.length >= maxN) return 'full';
    this.loadout.push(id);
    this._save();
    return true;
  }

  get table() { return CONFIG.meta.upgrades; }
  level(id) { return this.upgrades[id] || 0; }
  isMax(id) { return this.level(id) >= this.table[id].max; }
  cost(id) { return this.table[id].cost[this.level(id)]; }

  buy(id) {
    this._load(); 
    if (this.isMax(id) || this.relics < this.cost(id)) return false;
    this.relics -= this.cost(id);
    this.upgrades[id]++;
    this._save();
    return true;
  }

  addRelics(n) {
    this._load(); 
    this.relics += Math.max(0, Math.round(n));
    this._save();
  }

  
  bonus() {
    const t = this.table;
    return {
      maxHp: this.level('hull') * t.hull.per,
      speed: this.level('sail') * t.sail.per,
      lookout: this.level('lookout'),   
      damage: this.level('powder') * t.powder.per,
      ballistaUnlock: this.level('ballistaUnlock') > 0,
      lightningUnlock: this.level('lightningUnlock') > 0,
      dolphinUnlock: this.level('dolphinUnlock') > 0,
      tentacleUnlock: this.level('tentacleUnlock') > 0,
      frostUnlock: this.level('frostUnlock') > 0,
      whirlpoolUnlock: this.level('whirlpoolUnlock') > 0,
      cleaverUnlock: this.level('cleaverUnlock') > 0,
      tetherUnlock: this.level('tetherUnlock') > 0,
      ricochetUnlock: this.level('ricochetUnlock') > 0,
      skin: this.level('paint'),   
    };
  }
}
