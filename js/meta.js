// 局外成长（§3 循环闭合）：打捞遗物 → 船坞永久改造，本地存储跨局保存
// 数值全在 CONFIG.meta，逻辑里不出现具体数字
import { CONFIG } from './config.js';
import {
  readStored, backupCorruptSave, isFutureSave, parseSaveRaw, reportSaveNotice,
} from './storage.js';

const KEY = 'nuchaogufan_meta_v1';
const LEGACY_KEY = 'ocean_meta_v1'; // 改名前的旧键：只读迁移，保留一个版本
const SAVE_VERSION = 1;
const FUTURE_TEXT = '船坞存档来自更高版本，已只读保护，不会覆盖原档';
const CORRUPT_TEXT = '船坞存档损坏，原档已备份，按可读部分恢复';

// 船坞武器解锁节点 → 局内武器 id（出海装备只认这几件）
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
    // 节点随 CONFIG 船坞表自动展开，新增武器解锁无需改存档逻辑
    this.upgrades = {};
    for (const id of Object.keys(CONFIG.meta.upgrades)) this.upgrades[id] = 0;
    // 出海装备：已解锁武器里挑出来的 id 列表（最多 CONFIG.buildFocus.loadoutMax 件）
    this.loadout = [];
    // 在用船型：与船型页/战前备战「设为在用」共用；旧档无此字段时回落帆船
    this.ship = 'sail';
    this._load();
  }

  // 读档：带版本号 + 字段校验；损坏/更新版本的档按新档处理（不半读）
  _load() {
    // 重新读档时要先归零，避免磁盘档被删/损坏后仍沿用内存里的旧值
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
        // 未来版本：拒绝读取，并锁定为只读，任何加遗物/购买都不能把原档覆盖成新档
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
      // 在用船型：只接受 CONFIG.ships 里存在的 id；旧档/坏值回落帆船（蓝图持有校验在菜单层做）
      if (typeof d.ship === 'string' && CONFIG.ships.some((s) => s.id === d.ship)) this.ship = d.ship;
      // 旧船坞解锁迁移：买过已退役武器解锁的老玩家，自动补发后继武器解锁，
      // 不退款、不报错，也不让已花掉的遗物打水漂。
      let migrated = false;
      if ((ups.anchorUnlock | 0) > 0 && !this.upgrades.ballistaUnlock) {
        this.upgrades.ballistaUnlock = 1;
        migrated = true;
      }
      if ((ups.thunderheadUnlock | 0) > 0 && !this.upgrades.whirlpoolUnlock) {
        this.upgrades.whirlpoolUnlock = 1;
        migrated = true;
      }
      // 出海装备：只保留"已解锁的合法武器 id"，去重并截断上限。
      // 老存档没有这个字段（undefined）时按"已解锁的前 N 件"补齐，避免一进局两手空空。
      // 注意：必须等 loadout 解析/补齐完再统一落盘，否则迁移时提前 _save 会把旧 loadout 写成空数组。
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
      // 无存档/存档损坏：按新档处理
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
      // 存储失败不影响本局
      return false;
    }
  }

  // 已解锁的武器 id（按船坞表顺序，供出海装备选择）
  unlockedWeapons() {
    return Object.keys(UNLOCK_WEAPON).filter((u) => this.level(u) > 0).map((u) => UNLOCK_WEAPON[u]);
  }
  isEquipped(id) { return this.loadout.includes(id); }
  shipId() { return this.ship || 'sail'; }
  // 设在用船型：与船坞/战前备战共用同一存档字段；先重读合并其它实例已落盘进度
  setShip(id) {
    if (!CONFIG.ships.some((s) => s.id === id)) return false;
    this._load();
    this.ship = id;
    this._save();
    return true;
  }
  // 战前备战初始武器池：按船坞解锁表顺序给出全部 6 个可选位（锁定也展示，便于说明去哪解锁）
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
  // 出海装备切换：已解锁才能装；装不下返回 'full'；成功返回 true/false(卸下)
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
    this._load(); // 多开：以磁盘最新遗物/等级为准，避免旧快照重复扣费或覆盖
    if (this.isMax(id) || this.relics < this.cost(id)) return false;
    this.relics -= this.cost(id);
    this.upgrades[id]++;
    this._save();
    return true;
  }

  addRelics(n) {
    this._load(); // 多开：先合并其他实例已入账的遗物，避免整档覆盖丢进度
    this.relics += Math.max(0, Math.round(n));
    this._save();
  }

  // 开局加成（船坞节点）
  bonus() {
    const t = this.table;
    return {
      maxHp: this.level('hull') * t.hull.per,
      speed: this.level('sail') * t.sail.per,
      lookout: this.level('lookout'),   // 瞭望台等级：0~3，镜头视野在 Camera 初始化时展开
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
      skin: this.level('paint'),   // 0 原木 / 1 青铜 / 2 深渊 / 3 赤金
    };
  }
}
