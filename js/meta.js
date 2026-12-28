

import { CONFIG } from './config.js';
import {
  readStored, writeStored, backupCorruptSave, isFutureSave, parseSaveRaw, reportSaveNotice,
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


// 备战页「初始武器」可选清单：全部直接可选，不再要求先解锁/先抽到；P27 新武器也可直接开局选用
const STARTER_WEAPONS = [
  { id: 'broadside', name: '舷侧火炮', note: '两舷齐射 · 均衡好上手' },
  { id: 'ballista', name: '船首弩', note: '船首重弩 · 穿透直线' },
  { id: 'lightning', name: '引雷桅杆', note: '自动落雷 · 连锁电击' },
  { id: 'dolphin', name: '海豚伙伴', note: '绕船巡游 · 自动追敌' },
  { id: 'whirlpool', name: '唤潮螺', note: '旋转漩涡 · 聚怪拉扯' },
  { id: 'frost', name: '寒潮领域', note: '近身冻缓 · 范围持续' },
  { id: 'tentacle', name: '章鱼幼体', note: '触手抽击 · 近身缠斗' },
  { id: 'charge', name: '突进冲角', note: '向前冲撞 · 破阵开路' },
  { id: 'lantern', name: '照明灯笼', note: '环绕灼烧 · 灯域护身' },
  { id: 'mine', name: '水雷', note: '身后布雷 · 碰触爆炸' },
  { id: 'beacon', name: '灯塔光束', note: '旋转扫射 · 远程清线' },
  { id: 'whalesong', name: '鲸歌', note: '声波扩散 · 全向震伤' },
  { id: 'trawl', name: '拖网', note: '扇形撒网 · 缠住鱼群' },
  { id: 'depthcharge', name: '深水炸弹', note: '延时范围 · 成片爆破' },
  { id: 'whaleoil', name: '鲸油喷筒', note: '喷射油火 · 持续点燃' },
  { id: 'cleaver', name: '斩浪斧', note: '近身旋斩 · 高额爆发' },
  { id: 'tether', name: '缚潮索', note: '锁链牵引 · 拉近控场' },
  { id: 'ricochet', name: '回潮刃', note: '弹射飞刃 · 连续弹跳' },
  { id: 'frostlance', name: '霜铳', note: '直线冰矛 · 冻结穿透' },
  { id: 'tidestele', name: '镇潮碑', note: '立碑镇海 · 持续镇压' },
  { id: 'mirrorcannon', name: '镜光炮', note: '镜潮 · 齐射后镜像复现' },
  { id: 'mirrorblade', name: '倒映刃', note: '镜潮 · 回旋往返镜爆' },
  { id: 'refractlance', name: '折光矛', note: '镜潮 · 光束边缘折返' },
  { id: 'twincase', name: '双镜匣', note: '镜潮 · 两侧浮匣交叉齐射' },
  { id: 'moltencannon', name: '熔流炮', note: '熔潮 · 船头熔流灼烧' },
  { id: 'oilbag', name: '油囊炮', note: '熔潮 · 抛油遇火爆炸' },
  { id: 'steamcloud', name: '蒸云铃', note: '熔潮 · 蒸汽云减速显形' },
  { id: 'emberlamp', name: '烬星灯', note: '熔潮 · 浮灯周期投火' },
];
const STARTER_IDS = new Set(STARTER_WEAPONS.map((w) => w.id));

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
    this.starter = 'broadside';
    
    this.ship = 'sail';
    this._load();
  }

  
  _load() {
    
    this.relics = 0;
    for (const id of Object.keys(this.upgrades)) this.upgrades[id] = 0;
    this.loadout = [];
    this.starter = 'broadside';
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
      if (typeof d.starter === 'string' && STARTER_IDS.has(d.starter)) this.starter = d.starter;
      
      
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
      return writeStored(KEY, {
        v: SAVE_VERSION,
        relics: this.relics,
        upgrades: this.upgrades,
        loadout: this.loadout,
        starter: this.starter,
        ship: this.ship,
      });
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
  
  starterWeapon() {
    return STARTER_IDS.has(this.starter) ? this.starter : 'broadside';
  }
  setStarterWeapon(id) {
    if (!STARTER_IDS.has(id) || this._locked) return false;
    this.starter = id;
    this._save();
    return true;
  }
  weaponPool() {
    const cur = this.starterWeapon();
    return STARTER_WEAPONS.map((w) => ({
      id: w.id,
      name: (CONFIG.weapons[w.id] && CONFIG.weapons[w.id].name) || w.name,
      note: w.note,
      unlocked: true,
      equipped: w.id === cur,
    }));
  }
  
  toggleEquip(id) {
    if (!STARTER_IDS.has(id)) return 'locked';
    if (this.starterWeapon() === id) return false;
    this.starter = id;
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
