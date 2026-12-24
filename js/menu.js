

import { NetClient } from './net/client.js';
import { ROOM_MODE } from './net/protocol.js';
import { resolveNetEndpoint } from './net/endpoint.js';
import { CONFIG } from './config.js';
import { JOURNAL } from './narrative.js';
import { Career } from './career.js';
import { MenuBackdrop } from './menubg.js';
import { readStored, getSaveNotices, parseSaveRaw } from './storage.js';
import { theme, themeRadius, cycleTheme, THEMES, getThemeId } from './theme.js';
import { fontStack } from './fonts.js';
import { E1, drawPanel, drawCard, drawButton, drawTag, drawBar, drawDivider, hitBox } from './ui.js';
import { COLOR as C, FONT, alpha as tokAlpha, SPACE as GSPACE, TYPE as GTYPE, STROKE as GSTROKE } from './design/tokens.js';
import {
  PaperCard, InkCard, PrimaryButton, SecondaryButton, IconBadge, Toast as InkToast, Bar, ListRow,
  seal as inkSeal, rope as inkRope, brassNail as inkNail, glyph as inkGlyph, cutPath as inkCut,
  brassTicks, paperGrain as inkPaperGrain, hit as inkHit,
} from './design/components.js';
import { drawIcon as drawSvgIcon, hasSvgIcon } from './design/icons.js';
import { drawRarityEdge, CARD_RARITY } from './design/card.js';
import { SPECTACLES } from './spectacles.js';
import { LEGAL_DOCS, LEGAL_VERSION } from './legal.js';
import { Archive } from './archive.js';
import { WorldSave } from './worldsave.js';
import { regionForBlueprint, REGIONS, REGION_ORDER, WORLD } from './worlddata.js';
import { masteryState, shipMasteryDef } from './mastery.js';
import {
  entryView, progressOf, FISH_ORDER, BOSS_ORDER, MAP_ORDER,
  WEAPON_ORDER, PASSIVE_ORDER, ITEM_ORDER, EVOLUTIONS,
  RETIRED_WEAPON_ORDER, RETIRED_WEAPONS, RETIRED_PASSIVE_ORDER, RETIRED_PASSIVES,
  RETIRED_ITEM_ORDER, RETIRED_ITEMS, RETIRED_EVOLUTIONS,
  WEAPON_LORE, PASSIVE_RULE, ITEM_RULE, ITEM_NAMES, ITEM_CAT,
  WEAPON_LORE_SHORT, P18_NEW, P18_CATALOG, p18BadgeActive,
  isP18NewEvolution, isP18NewWeapon,
} from './codexdata.js';
import { ACHIEVEMENTS } from './achievements.js';
import { endgameRecordSummary } from './endgame.js';
import { MOTION } from './ui.js';


const T = new Proxy({}, { get: (_, key) => theme()[key] });
// 长夜灯下（方案 B）三层字体：题字 / 正文 / 数字拉丁
const NF = { title: fontStack('title'), body: fontStack('body'), num: fontStack('num') };


const TUTORIAL_KEY = 'nuchaogufan_tutorial_v1';
const LEGACY_TUTORIAL_KEY = 'ocean_tutorial_v1';
const SHIP_KEY = 'nuchaogufan_ship_v1'; 



function _snapText(ctx, text, x, y, maxW) {
  const sx = Math.round(x);
  const sy = Math.round(y);
  if (maxW === undefined) ctx.fillText(text, sx, sy);
  else ctx.fillText(text, sx, sy, maxW);
}



function _thumbSize(max, src) {
  const steps = src >= 160 ? [88, 44, 22]
    : src >= 120 ? [64, 32, 16]
      : src >= 90 ? [48, 24, 16, 12]
        : src >= 64 ? [36, 24, 18, 12]
          : [max];
  for (const s of steps) if (s <= max + 2) return s;
  return Math.min(max, steps[steps.length - 1]);
}



const LIGHT = { x: -0.74, y: -0.67 };

const INK = {
  hero: C.bone, title: C.bone, body: E1.inkSoft,
  soft: C.boneFaint, dim: C.boneFaint, faint: C.boneFaint,
  brass: C.brass, brassDim: C.brassDim,
};

const ICON_INK = E1.inkSoft;


const SHIP_GROWTH = CONFIG.ship.growth;

const SHIP_KIND = { sail: 'sail', ram: 'ram', lantern: 'lantern', ship_icebreaker: 'icebreaker', ship_fisher: 'fisher' };
const SHIP_STAGE_NAMES = {};
const SHIP_STAGE_PARTS = {};
SHIP_GROWTH.stages.forEach((s, i) => {
  SHIP_STAGE_NAMES[i + 1] = s.name;
  SHIP_STAGE_PARTS[i + 1] = s.parts;
});


function _mkCanvas(w, h) {
  let c = null;
  try { if (globalThis.tt && tt.createCanvas) c = tt.createCanvas(); } catch (e) {  }
  if (!c && typeof document !== 'undefined') c = document.createElement('canvas');
  if (!c) return null;
  c.width = Math.max(1, Math.floor(w));
  c.height = Math.max(1, Math.floor(h));
  return c;
}





const CAUSE_LABEL = {
  puffer: '河豚自爆', angler: '灯鮟鱇拖拽', summon: '母巢围杀', fish: '鱼群撞沉',
  shark: '鲨鱼撕咬', cannon: '炮火击沉', storm: '风暴吞没', boss: '巨兽横扫', unknown: '未知',
};

const STATUS_SYNERGY = {
  sail: '无状态·直接数值',
  broadside: '火→油爆', lightning: '湿→连锁',
  lantern: '火→油爆', dolphin: '群游打湿', whirlpool: '打湿→雷/冰', charge: '重击→碎冰',
  tentacle: '群游打湿', frost: '湿→冻结→碎冰',
  mine: '油污+火→爆燃', beacon: '火→油爆', ballista: '重击→碎冰', whalesong: '打湿→雷/冰',
  trawl: '拖网打湿→雷/冰', depthcharge: '重击→碎冰 / 引爆油池', whaleoil: '油污+火→爆燃',
  cleaver: '满势重斩→碎冰 / 撞角打湿', tether: '拖鱼撞群 / 打湿→雷/冰 / 拖碎冻鱼', ricochet: '潮印死亡连锁 / 燃烧引爆油污',
  frostlance: '船头贯列→挂霜碎冰 / 罗盘拉长射线', tidestele: '落碑聚怪→镇住冻结 / 潮汐共鸣扩圈',
};
const PASSIVE_SYNERGY = {
  sail: '无状态·直接数值', compass: '感电连锁更远', ram: '冲撞附带湿身', net: '燃烧/油污更久',
  school: '召唤物命中打湿', tide: '湿身/冻结更稳', keel: '碎冰更狠', loader: '击沉回填舷炮',
  ember: '燃烧传火', undertow: '冲刺落点聚鱼', barnacle: '撞船者拖慢易伤',
};

const EVO_SYNERGY = Object.fromEntries(EVOLUTIONS.map((e) => [e.name, e.synergy || '']));
const CODEX_EVOLVE = EVOLUTIONS.map((e) => [e.weapon, e.passive, e.name, e]);

const CODEX_TABS = [
  '武器', '被动', '道具', '进化', '新手', '战绩', '生态', '海图', '成就', '新潮',
  '契约', '异象', '奇观', '终局', '模式', '船型', '手记',
];
const CODEX_TAB_DESCS = [
  '舷侧火力与形态进化', '随主炮长大的暗劲', '舱底备货，一刻定生死', '主炮与被动烧成一体',
  '前 30 秒的生存指引', '本船生涯与最近一潮', '海面下的众生与巨影', '五片海，五种脾气',
  '航程碑 · 刻在龙骨上的旧事', '本版新增 · 未解锁可直接预览',
  '潮汐契约 · 代价换收益', '六种潮汐异象 · 每局一种', '五海必见奇观 · 每局一次',
  '潮底 → 深渊续行 → 海眼', '航程模式 · 最佳记录与解锁条件', '五船 × 三阶永久外观', '灯火下的三十条船长手记',
];

const CODEX_ANOMALIES = [
  { id: 'reverseTide', name: '逆潮', rule: '单向水流推船，顺流快逆流慢', bio: '海面只往一个方向淌，顺流省力，逆流被拖住。' },
  { id: 'thunderstorm', name: '雷暴', rule: '雷区可引鱼入圈，站圈内挨劈', bio: '雷云压着海面走，落点先亮圈再落柱。' },
  { id: 'bloodMoon', name: '血月', rule: '治疗削弱，精英必掉补给', bio: '血色月光下船伤收得慢，精英鱼泛着暗红的光。' },
  { id: 'fishRun', name: '鱼汛', rule: '大群鱼潮压来，抢清场或绕开', bio: '银鳞挤成一片往船边涌，清场或绕开都要快。' },
  { id: 'driftFog', name: '沉雾', rule: '远处看不清，灯塔宝箱危险区高亮', bio: '雾从水面压上来，灯塔宝箱与危险区亮得刺眼。' },
  { id: 'goldTide', name: '金潮', rule: '金鱼金箱现身，追宝要离安全路', bio: '碎金一样的反光浮在海面，追宝与保命要取舍。' },
];
const CODEX_SPECTACLE_BIOMES = [
  ['reef', '珊瑚礁湖'], ['ice', '冰裂海峡'], ['graveyard', '沉船墓场'], ['trench', '深渊裂谷'], ['village', '渔村浅滩'],
];

const ERR_TEXT = {
  offline: '联机服未连接，请检查网络或点击重新连接',
  'room-not-found': '房间不存在或已关闭',
  'room-full': '房间已满，试试快速匹配',
  'room-started': '对局已经开始',
  'already-in-room': '你已经在房间中',
  'need-player': '还需要一名队友/对手',
  'peer-offline': '队友/对手尚未连接',
  'rate-limited': '操作过于频繁，请稍后再试',
  'protocol-mismatch': '客户端与服务端版本不一致，请刷新页面',
  'invalid-code': '请输入 6 位数字房号',
  'bad-token': '重连凭证失效，请重新进房',
};

export class Menu {
  constructor(w, h, meta, images, lb = null, settings = null, opts = {}) {
    this.w = w;
    this.h = h;
    
    this.vw = w;
    this.vh = h;
    this.safe = { top: 0, right: 0, bottom: 0, left: 0 };
    this.meta = meta;          
    this.images = images;      
    
    this.settings = settings;
    this.bg = new MenuBackdrop(images, null, { tier: opts.tier, settings });
    this.lb = lb;
    this.sound = opts.sound || null; 
    this.daily = opts.daily || null; 
    this.trials = opts.trials || null; 
    this.showSettings = false;
    this.showGoals = false;
    this._goalsPanel = null; this._goalsClose = null; this._goalsClaim = null; this._goalsAchBtn = null; this.goalsMsg = '';
    this.showFeedback = false;  
    this._lastSfx = null;       
    this._settingsRows = [];
    this._feedbackRows = [];
    
    this.showLegal = null;      
    this.legalPage = 0;
    this._legalLines = [];
    this._legalKey = '';
    this._legalNav = [];
    this._legalButtons = [];
    this.time = 0;
    this.pressed = null;
    this.showHelp = false;
    this.showShipyard = false;
    
    this.showPrep = false;
    this._prepFrom = 'menu';
    this._prepMsg = '';
    this._prepFocus = 0;
    this._modesFromPrep = false;
    
    this.showShipViewer = false;
    this.shipFocus = 0;
    this.shipStageView = 1;
    this._shipRosterCache = null;
    this._worldSave = null;
    this.showBoard = false;
    this.showDaily = false;
    this.dailyMsg = '';
    
    this.showModes = false;
    
    
    this.showMore = false;
    this._morePanel = null;
    this._moreRows = [];
    this._moreClose = null;
    this._modePanel = null;
    this._modeRows = [];
    this._modeItems = [];
    this._modeClose = null;
    this.showLobby = false;
    this.showCodex = false;
    this.codexTab = 0;       
    this._achPage = 0;       
    this._achNavRects = null;
    this._nextRect = null;   
    this._entryCards = [];   
    this.career = Career.load(); 
    this.archive = new Archive(); 
    this.tutorialSeen = true;
    
    this.net = null;
    this.netState = 'idle';
    this.netError = '';
    this.rooms = [];
    this.onlineRoom = null;
    this.myRole = null;
    this.lobbyMode = WORLD.pvpEnabled ? ROOM_MODE.PVP : ROOM_MODE.COOP;
    this.code = '';
    this._lobbyT = 0;
    this._reconnectAt = 0;
    this.rematchPending = false; 
    this.notice = null;
    this._unlockToast = null; 
    
    this.saveNoticeText = getSaveNotices().map((n) => n.text).join('；');
    this.selectedMode = -1;   
    this.selectedShip = 0;
    
    
    this.modes = [
      { id: 'solo', name: '单人清图', desc: '活过 3 分钟，带回构筑', locked: false, mapEntry: true },
      { id: 'coop', name: '同屏双人', desc: '两船一屏，缆绳相牵', locked: false, difficulty: '合作', cover: 'coverCoop' },
    ];
    
    this.ships = CONFIG.ships.map((s) => ({
      id: s.id, name: s.name, desc: s.desc, feature: s.feature || s.desc,
      locked: false, art: s.art || 'shipMainHull', mark: s.mark || s.id,
      blueprint: s.blueprint || null,
    }));
    
    let savedShipId = '';
    try {
      savedShipId = this.meta && this.meta.shipId ? this.meta.shipId() : 'sail';
      const si = this.ships.findIndex((s) => s.id === savedShipId);
      if (si >= 0) this.selectedShip = si;
    } catch (e) {  }
    try {
      const saved = parseSaveRaw(readStored(SHIP_KEY, '')).data;
      const id = saved && saved.id;
      const idx = this.ships.findIndex((s) => s.id === id);
      if (idx >= 0 && (!this.ships[idx].blueprint || this._shipDefOwned(this.ships[idx]))
        && (savedShipId === 'sail' || !savedShipId)) {
        this.selectedShip = idx;
        if (this.meta && this.meta.setShip && this.meta.shipId() !== id) this.meta.setShip(id);
      }
    } catch (e) {  }
    this._normalizeShip();
    this.buttons = [];
    
    this._matCache = new Map();
    this._matDpr = 0;
    this._warmP20('p20icons');
    this._layout();
    
    
    try {
      this.tutorialSeen = !!readStored(TUTORIAL_KEY, LEGACY_TUTORIAL_KEY);
    } catch (e) {  }
  }

  _markTutorialSeen() {
    this.tutorialSeen = true;
    try { tt.setStorageSync(TUTORIAL_KEY, 1); } catch (e) {  }
  }

  setSaveNotice(text) {
    this.saveNoticeText = text || '';
  }

  
  _closeModals(keep = null) {
    for (const k of ['showSettings', 'showFeedback', 'showShipyard', 'showShipViewer',
      'showBoard', 'showGoals', 'showDaily', 'showModes', 'showLobby', 'showCodex', 'showHelp', 'showPrep', 'showMore']) {
      if (k !== keep) this[k] = false;
    }
    if (keep !== 'showModes') this._modesFromPrep = false;
    if (keep !== 'showLegal') this.showLegal = null;
  }

  
  _visibleModes() {
    return this.modes
      .map((m, i) => ({ m, i }))
      .filter(({ m }) => m && !m.locked && !m.mapEntry);
  }

  
  _storyModeItem() {
    return { id: 'solo', name: '单人清图', desc: '3 分钟一潮 · 一键起锚', difficulty: '标准', cover: 'coverStory' };
  }

  _modeItem() {
    this._normalizeMode();
    return this.selectedMode < 0 ? this._storyModeItem() : this.modes[this.selectedMode];
  }

  _normalizeMode() {
    const m = this.modes[this.selectedMode];
    if (this.selectedMode < 0 || !m || m.locked || m.mapEntry) this.selectedMode = -1;
  }

  
  setSafeArea(safe, vw = this.vw, vh = this.vh) {
    const s = safe || {};
    this.vw = vw;
    this.vh = vh;
    this.safe = {
      top: Math.max(0, Math.round(s.top || 0)),
      right: Math.max(0, Math.round(s.right || 0)),
      bottom: Math.max(0, Math.round(s.bottom || 0)),
      left: Math.max(0, Math.round(s.left || 0)),
    };
    this.w = Math.max(240, vw - this.safe.left - this.safe.right);
    this.h = Math.max(240, vh - this.safe.top - this.safe.bottom);
    this._layout();
  }

  _layout() {
    const w = this.w, h = this.h;
    this.buttons = [];
    this._portrait = w < h * 1.05;
    this._chips = [];
    this._entryCards = [];
    this._nextRect = null;

    this._night = null;
    if (this._nightOn === false) {
      if (this._portrait) this._layoutPortrait(w, h);
      else this._layoutLandscape(w, h);
    } else this._layoutNight(w, h);
    this._layoutYard();
    this._layoutBoard();
    this._layoutModes();
    this._layoutDaily();
    this._layoutGoals();
    this._layoutShipViewer();
    this._layoutPrep();
    this._layoutMore();
    this._layoutEntryCards();
  }

  
  
  _layoutEntryCards() {
    this._entryCards = [];
  }

  _menuDeck(dx, dw, h, opts = {}) {
    const compact = !!opts.compact;
    const pad = opts.pad;
    const primaryH = opts.primaryH;
    const rowH = opts.rowH;
    const linkH = opts.linkH;
    const capH = opts.capH;
    const gapA = opts.gapA;
    const gapB = opts.gapB;
    const pw = Math.max(160, dw);
    const ph = pad * 2 + capH + primaryH + gapA + rowH + gapB + rowH + gapB + linkH;
    const py = h - opts.bottom - ph;
    this._deck = { x: dx, y: py, w: pw, h: ph, pad, compact, float: !!opts.float, caption: opts.caption };
    const ix = dx + pad, iw = pw - pad * 2;
    let y = py + pad;
    const capY = y;
    y += capH;
    this.buttons.push({
      id: 'start', kind: 'primary', label: '起锚出海', sub: '三分钟一潮 · 活着回港',
      x: ix, y, w: iw, h: primaryH, primary: true, enabled: true,
    });
    y += primaryH + gapA;
    const sw = (iw - 8) / 2;
    this.buttons.push({ id: 'world', kind: 'secondary', label: '海图', icon: 'compass', x: ix, y, w: sw, h: rowH, enabled: true });
    this.buttons.push({ id: 'shipyard', kind: 'secondary', label: '船坞', icon: 'harbor', x: ix + sw + 8, y, w: sw, h: rowH, enabled: true });
    y += rowH + gapB;
    this.buttons.push({ id: 'codex', kind: 'secondary', label: '图鉴', icon: 'book', x: ix, y, w: sw, h: rowH, enabled: true });
    this.buttons.push({ id: 'lobby', kind: 'secondary', label: '联机', icon: 'lobby', x: ix + sw + 8, y, w: sw, h: rowH, enabled: true });
    y += rowH + gapB;
    const links = [['daily', '每日'], ['goals', '目标'], ['today', '最佳'], ['more', '手记'], ['settings', '设置']];
    const lgap = compact ? 4 : 6;
    const lw = (iw - lgap * (links.length - 1)) / links.length;
    links.forEach(([id, label], i) => {
      this.buttons.push({
        id, kind: 'link', label, x: ix + i * (lw + lgap), y, w: lw, h: linkH, enabled: true,
      });
    });
    return { ix, iw, capY, capH };
  }

  _layoutPortrait(w, h) {
    const compact = h < 700;
    const m = Math.max(16, Math.min(28, w * 0.055));
    const titleSize = compact ? Math.max(28, Math.min(40, w * 0.11)) : Math.max(36, Math.min(46, w * 0.12));
    const titleY = compact ? Math.max(76, h * 0.145) : Math.max(110, Math.min(158, h * 0.16));
    this._titlePos = { x: m, y: titleY, size: titleSize, compact };

    const side = Math.max(12, m - 4);
    const capH = compact ? 40 : 44;
    this._menuDeck(side, w - side * 2, h, {
      compact, pad: compact ? 12 : 16,
      primaryH: compact ? 54 : 64, rowH: 44, linkH: compact ? 24 : 28,
      capH, gapA: compact ? 6 : 10, gapB: compact ? 5 : 8,
      bottom: Math.max(compact ? 14 : 20, h * (compact ? 0.025 : 0.032)),
      caption: '单人清图 · 帆船 · 三分钟一潮',
    });
  }

  _layoutLandscape(w, h) {
    const compact = h < 560;
    const m = Math.max(24, Math.min(64, w * 0.05));
    const titleSize = compact ? Math.max(28, Math.min(46, h * 0.105)) : Math.max(42, Math.min(64, h * 0.095));
    const titleY = compact ? Math.max(84, h * 0.20) : Math.max(140, Math.min(h * 0.23, 190));
    this._titlePos = { x: m, y: titleY, size: titleSize, compact };

    const barW = Math.max(240, Math.min(Math.min(Math.max(compact ? 300 : 340, w * 0.28), 380), w - m * 2));
    const pad = compact ? 12 : 16;
    const capH = compact ? 36 : 40;
    const primaryH = compact ? 54 : 62;
    const rowH = compact ? 40 : 44;
    const linkH = compact ? 24 : 28;
    const gapA = compact ? 6 : 9;
    const gapB = compact ? 4 : 7;
    const bx = w - m - barW;
    this._menuDeck(bx, barW, h, {
      compact, pad, primaryH, rowH, linkH, capH, gapA, gapB,
      bottom: Math.max(14, h * 0.045), float: true,
      caption: '单人清图 · 帆船 · 三分钟一潮',
    });
  }

  // ───────────────────── 长夜灯下（方案 B）· 主菜单 ─────────────────────
  // 无面板 / 无卡片 / 无厚边框：全屏暗海主视觉 + 竖排题字 + 字幕式导航 + 无框主操作。
  _layoutNight(w, h) {
    const portrait = w < h * 1.05;
    const s = portrait ? 1 : Math.max(0.54, Math.min(1.1, Math.min(w / 1280, h / 720)));
    const m = portrait ? Math.round(Math.max(20, w * 0.068)) : Math.round(Math.max(18, Math.min(60, w * 0.046)));
    const T = portrait ? Math.round(Math.max(48, Math.min(80, w * 0.168))) : Math.round(Math.max(40, Math.min(96, 88 * s)));
    const N = { portrait, s, m, T };
    N.kickSize = portrait ? 10.5 : Math.round(Math.max(9.5, 11 * s) * 10) / 10;
    N.kickTrack = portrait ? 2.6 : Math.max(1.8, 3 * s);
    N.statLabel = portrait ? 11 : Math.max(10, 11 * s);
    N.statNum = portrait ? 23 : Math.max(15, 21 * s);
    N.statGap = portrait ? 24 : Math.max(20, 32 * s);
    N.nextSize = portrait ? 11 : Math.max(10, 11 * s);
    N.tagSize = portrait ? 13 : Math.max(12, 14 * s);
    N.subSize = portrait ? 11 : Math.max(10, 11 * s);
    N.navSize = portrait ? 15 : Math.round(Math.max(13, 15 * s));
    N.subNavSize = portrait ? 12 : Math.max(11, 12 * s);
    N.ctaSize = portrait ? Math.round(Math.max(34, Math.min(44, w * 0.1))) : Math.round(Math.max(30, 42 * s));
    N.tagTrack = portrait ? 1.4 : Math.max(1.2, 1.8 * s);
    N.navTrack = N.navSize * 0.2;
    N.subTrack = N.subNavSize * 0.16;
    if (portrait) {
      N.kickY = 66; N.statY = N.kickY + 36; N.nextY = N.statY + 30;
      N.ctaY = h - 156; N.subY = N.ctaY + 27;
      N.tagY = N.ctaY - Math.round(N.ctaSize * 1.22) - 6;
      N.chipY = N.tagY - 30;
      N.navY = h - 98; N.subNavY = h - 56;
    } else {
      N.kickY = Math.round(42 * s) + 6;
      N.statY = N.kickY + Math.round(33 * s);
      N.nextY = N.statY + Math.round(26 * s);
      N.navY = h - Math.round(Math.max(14, 22 * s));
      N.subNavY = N.navY;
      N.subY = N.navY - Math.round(Math.max(20, 27 * s));
      N.ctaY = N.subY - Math.round(Math.max(23, 30 * s));
      N.tagY = N.ctaY - Math.round(Math.max(22, N.ctaSize * 1.05));
      N.chipY = N.tagY - Math.round(Math.max(20, 26 * s));
    }

    // 竖排题字「怒潮孤帆」+ 朱印「怒潮」
    N.title = { size: T, step: Math.round(T * 1.08), x: w - m - Math.round(T * 0.54), y0: 0, chars: ['怒', '潮', '孤', '帆'] };
    N.title.y0 = portrait ? Math.round(N.nextY + 40 + T * 0.5) : Math.round(h * 0.105) + T * 0.5;
    const tBottom = N.title.y0 + N.title.step * 3 + T * 0.5;
    const seal = Math.max(22, Math.round(T * 0.36));
    N.seal = { x: Math.round(N.title.x - seal / 2), y: Math.round(tBottom + Math.max(10, T * 0.22)), size: seal };

    this.buttons = [];
    this._chips = [];
    N.cta = { x: m, y: Math.round(N.ctaY - N.ctaSize * 0.9), w: Math.round(N.ctaSize * 4.5 + 66), h: 0 };
    N.cta.h = Math.round(N.subY + 9 - N.cta.y);
    this.buttons.push({ id: 'start', kind: 'ncta', label: '起锚出海', x: N.cta.x - 14, y: N.cta.y, w: N.cta.w, h: N.cta.h });

    // 主导航 · 字幕式：海图 · 船坞 · 图鉴 · 联机
    N.navSlot = N.navSize * 4.2;
    const navDefs = [['world', '海图'], ['shipyard', '船坞'], ['codex', '图鉴'], ['lobby', '联机']];
    const navW = navDefs.length * N.navSlot;
    const navX0 = portrait ? (w - navW) / 2 : m - N.navSlot * 0.16;
    navDefs.forEach(([id, label], i) => {
      this.buttons.push({
        id, kind: 'nnav', label,
        x: Math.round(navX0 + i * N.navSlot), y: Math.round(N.navY - N.navSize - 5),
        w: Math.round(N.navSlot), h: Math.round(N.navSize + 14),
      });
    });
    // 次级导航：每日 最佳 手记 设置
    N.subSlot = N.subNavSize * 3.5;
    const subDefs = [['daily', '每日'], ['goals', '目标'], ['today', '最佳'], ['more', '手记'], ['settings', '设置']];
    const subW = subDefs.length * N.subSlot;
    const subX0 = portrait ? (w - subW) / 2 : w - m + N.subSlot * 0.14 - subW;
    subDefs.forEach(([id, label], i) => {
      this.buttons.push({
        id, kind: 'nsub', label,
        x: Math.round(subX0 + i * N.subSlot), y: Math.round(N.subNavY - N.subNavSize - 5),
        w: Math.round(N.subSlot), h: Math.round(N.subNavSize + 14),
      });
    });
    N.navX0 = navX0; N.navW = navW; N.subX0 = subX0; N.subW = subW;

    // 航程一行（模式 / 船只，可点切换）——只露当前一项，其余在弹层里渐进披露
    try {
      const mi = this._modeItem();
      const sh = this.ships[this.selectedShip] || this.ships[0];
      const cs = portrait ? 13 : Math.max(12, 13.5 * s);
      N.chipSize = cs;
      const mName = (mi && mi.name) || '单人清图';
      const sName = (sh && sh.name) || '帆船';
      const cw1 = Math.round(Array.from(mName).length * (cs + 1.4) + 14);
      const sepW = Math.round(cs * 1.8);
      const cw2 = Math.round(Array.from(sName).length * (cs + 1.4) + 14);
      N.chip = { x: m, y: Math.round(N.chipY - cs * 0.95 - 6), h: Math.round(cs + 16), mName, sName };
      this._chips.push({ id: 'mode', x: m - 8, y: N.chip.y, w: cw1 + 8, h: N.chip.h });
      this._chips.push({ id: 'ship', x: m + cw1 + sepW - 6, y: N.chip.y, w: cw2 + 10, h: N.chip.h });
    } catch (e) {  }

    N.nextRect = { x: m - 8, y: Math.round(N.nextY - N.nextSize - 6), w: Math.round(w * 0.62), h: Math.round(N.nextSize + 12) };
    this._nextRect = N.nextRect;
    this._night = N;
    return N;
  }

  _renderNight(ctx, seed) {
    const N = this._night;
    if (!N) return;
    const w = this.w, h = this.h, t = this.time, m = N.m;
    const ap = Math.min(1, Math.max(0, (t - 0.05) / 0.95));
    const ea = 1 - Math.pow(1 - ap, 3);
    const press = (id) => !!(this.pressed && this.pressed.id === id);
    ctx.save();

    // 两片无边界雾化压暗：只为字幕式文字留可读性，不出现任何面板轮廓
    const hBot = Math.min(h * 0.5, 400);
    const gb = ctx.createLinearGradient(0, h - hBot, 0, h);
    gb.addColorStop(0, 'rgba(4,11,17,0)');
    gb.addColorStop(0.55, 'rgba(4,11,17,0.32)');
    gb.addColorStop(1, 'rgba(4,11,17,0.74)');
    ctx.fillStyle = gb; ctx.fillRect(0, h - hBot, w, hBot);
    const hTop = Math.min(h * 0.34, 200);
    const gt = ctx.createLinearGradient(0, 0, 0, hTop);
    gt.addColorStop(0, 'rgba(4,11,17,0.55)');
    gt.addColorStop(1, 'rgba(4,11,17,0)');
    ctx.fillStyle = gt; ctx.fillRect(0, 0, Math.min(w * 0.6, 640), hTop);

    ctx.save();
    ctx.globalAlpha = ea;

    // ── 右上：竖排大字「怒潮孤帆」
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `${N.title.size}px ${NF.title}`;
    const tc = N.title.chars;
    ctx.fillStyle = 'rgba(246,238,222,0.96)';
    ctx.shadowColor = 'rgba(255,186,108,0.34)';
    ctx.shadowBlur = N.title.size * 0.34;
    for (let i = 0; i < tc.length; i++) {
      const cy = Math.round(N.title.y0 + i * N.title.step + (1 - ea) * 12);
      ctx.fillText(tc[i], Math.round(N.title.x), cy);
    }
    ctx.restore();

    // 朱印「怒潮」
    const sl = N.seal;
    ctx.save();
    ctx.fillStyle = '#BF432B';
    ctx.fillRect(sl.x, sl.y, sl.size, sl.size);
    ctx.strokeStyle = 'rgba(255,226,200,0.42)';
    ctx.lineWidth = 1;
    ctx.strokeRect(sl.x + 2.5, sl.y + 2.5, sl.size - 5, sl.size - 5);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(250,235,214,0.96)';
    ctx.font = `${Math.round(sl.size * 0.4)}px ${NF.title}`;
    ctx.fillText('怒', Math.round(sl.x + sl.size / 2), Math.round(sl.y + sl.size * 0.31));
    ctx.fillText('潮', Math.round(sl.x + sl.size / 2), Math.round(sl.y + sl.size * 0.71));
    ctx.restore();

    // ── 左上：英文眉题 + 本机纪录 + 下一步
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    const arc = (this.archive && this.archive.data) || {};
    const best = arc.bestScore | 0;
    const relics = (this.meta && this.meta.relics) | 0;
    let bosses = 0;
    try { bosses = Object.keys(arc.bosses || {}).filter((k) => arc.bosses[k]).length; } catch (e) { bosses = 0; }
    const chap = 1 + Math.min(4, bosses);
    ctx.font = `${N.kickSize}px ${NF.num}`;
    ctx.fillStyle = 'rgba(228,196,148,0.78)';
    this._tracked(ctx, `深 海 航 记  ·  第 ${chap} 章`, m, N.kickY, N.kickTrack);

    const stat = (label, val, x0) => {
      ctx.font = `${N.statLabel}px ${NF.body}`;
      ctx.fillStyle = 'rgba(198,212,216,0.58)';
      const lw = this._tracked(ctx, label, Math.round(x0), N.statY, 1.2);
      ctx.font = `600 ${N.statNum}px ${NF.num}`;
      ctx.fillStyle = val > 0 ? '#F4ECDB' : 'rgba(198,212,216,0.42)';
      const vw = this._tracked(ctx, String(val), Math.round(x0 + lw + 9), N.statY + 1, 0.8);
      return Math.round(x0 + lw + 9 + vw);
    };
    const stx = stat('本机最佳', best, m);
    stat('海底遗物', relics, stx + N.statGap);

    const info = this._nextUnlockInfo();
    ctx.font = `${N.nextSize}px ${NF.body}`;
    ctx.fillStyle = 'rgba(230,178,108,0.88)';
    const nlw = this._tracked(ctx, '下一步', m, N.nextY, 1.2);
    ctx.fillStyle = press('next') ? '#F4ECDB' : 'rgba(204,216,220,0.52)';
    const nt = this._fitText(ctx, info.text, Math.max(80, N.nextRect.w - nlw - 26));
    this._tracked(ctx, nt, Math.round(m + nlw + 12), N.nextY, 0.6);

    // ── 航程一行：单人清图 · 帆船（可点切换）
    if (N.chip) {
      const cs = N.chipSize, cy = N.chipY;
      ctx.font = `${cs}px ${NF.body}`;
      const drawChip = (txt, x, id) => {
        const pr = press(id);
        ctx.fillStyle = pr ? '#E9B874' : 'rgba(236,231,220,0.86)';
        const tw = this._tracked(ctx, txt, Math.round(x), cy, 1.4);
        ctx.fillStyle = pr ? 'rgba(233,184,116,0.9)' : 'rgba(228,177,112,0.46)';
        ctx.fillRect(Math.round(x), Math.round(cy + 5), Math.round(tw), 1);
        return Math.round(x + tw);
      };
      const ex = drawChip(N.chip.mName, N.chip.x, 'mode');
      ctx.fillStyle = 'rgba(200,214,218,0.42)';
      ctx.fillText('·', Math.round(ex + N.chipSize * 0.42), cy);
      drawChip(N.chip.sName, Math.round(ex + N.chipSize * 1.15), 'ship');
    }

    // ── 左下：口号 + 无框主操作 + 英文副题
    const spr = press('start');
    ctx.fillStyle = 'rgba(226,177,112,0.72)';
    ctx.fillRect(m, Math.round(N.tagY - N.tagSize * 1.8), 26, 1);
    ctx.font = `${N.tagSize}px ${NF.body}`;
    ctx.fillStyle = 'rgba(214,224,226,0.64)';
    this._tracked(ctx, '三分钟一潮 · 活着回港，才算赢', m, N.tagY, N.tagTrack);

    ctx.save();
    ctx.font = `${N.ctaSize}px ${NF.title}`;
    ctx.shadowColor = spr ? 'rgba(255,170,90,0.6)' : 'rgba(255,186,108,0.28)';
    ctx.shadowBlur = N.ctaSize * 0.5;
    ctx.fillStyle = spr ? '#F0BE7E' : '#F6EFDF';
    const ctaW = this._tracked(ctx, '起锚出海', Math.round(m + (spr ? 4 : 0)), Math.round(N.ctaY + (spr ? 2 : 0)), N.ctaSize * 0.08);
    ctx.restore();
    const wob = Math.sin(t * 1.7) * 2.6 + (spr ? 5 : 0);
    const ax0 = Math.round(m + ctaW + N.ctaSize * 0.26 + wob), ay = Math.round(N.ctaY - N.ctaSize * 0.34);
    const al = Math.round(N.ctaSize * 0.86);
    ctx.save();
    ctx.strokeStyle = spr ? '#F0BE7E' : 'rgba(228,168,96,0.92)';
    ctx.lineWidth = Math.max(1.4, N.ctaSize * 0.05);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(ax0, ay); ctx.lineTo(ax0 + al, ay);
    ctx.moveTo(ax0 + al - al * 0.36, ay - al * 0.3);
    ctx.lineTo(ax0 + al, ay);
    ctx.lineTo(ax0 + al - al * 0.36, ay + al * 0.3);
    ctx.stroke();
    ctx.restore();

    ctx.font = `600 ${N.subSize}px ${NF.num}`;
    ctx.fillStyle = 'rgba(228,178,110,0.82)';
    this._tracked(ctx, '入 海', m + 2, N.subY, N.subSize * 0.44);

    // ── 底部：字幕式导航 + 细分隔点
    for (const b of this.buttons) {
      if (b.kind === 'nnav') {
        const pr = press(b.id);
        ctx.font = `${N.navSize}px ${NF.body}`;
        const tw = this._trackedWidth(ctx, b.label, N.navTrack);
        ctx.fillStyle = pr ? '#EAB670' : 'rgba(236,231,220,0.88)';
        this._tracked(ctx, b.label, Math.round(b.x + (b.w - tw) / 2), N.navY, N.navTrack);
      } else if (b.kind === 'nsub') {
        const pr = press(b.id);
        ctx.font = `${N.subNavSize}px ${NF.body}`;
        const tw = this._trackedWidth(ctx, b.label, N.subTrack);
        ctx.fillStyle = pr ? '#EAB670' : 'rgba(206,218,222,0.54)';
        this._tracked(ctx, b.label, Math.round(b.x + (b.w - tw) / 2), N.subNavY, N.subTrack);
      }
    }
    ctx.fillStyle = 'rgba(226,178,115,0.5)';
    for (let i = 1; i < 4; i++) {
      ctx.beginPath(); ctx.arc(Math.round(N.navX0 + i * N.navSlot), N.navY - N.navSize * 0.32, 1.3, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = 'rgba(206,218,222,0.28)';
    for (let i = 1; i < 4; i++) {
      ctx.beginPath(); ctx.arc(Math.round(N.subX0 + i * N.subSlot), N.subNavY - N.subNavSize * 0.32, 1.1, 0, Math.PI * 2); ctx.fill();
    }

    if (this.saveNoticeText) {
      ctx.font = `10.5px ${NF.body}`;
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(214,104,74,0.9)';
      ctx.fillText(this._fitText(ctx, this.saveNoticeText, w - 2 * m), Math.round(w / 2), Math.round(N.chip ? N.chipY - 20 : h - 8));
    }
    ctx.restore();
    ctx.restore();
  }

  
  _layoutMore() {
    const w = this.w, h = this.h;
    const portrait = this._portrait;
    const pw = Math.min(portrait ? w - 24 : 680, w - 24);
    const ph = Math.min(h - 28, portrait ? 560 : 480);
    const p = { x: (w - pw) / 2, y: (h - ph) / 2, w: pw, h: ph };
    this._morePanel = p;
    this._moreClose = { x: p.x + p.w - 46, y: p.y + 12, w: 30, h: 30 };
    const pad = portrait ? 20 : 28;
    const headH = portrait ? 90 : 96;
    this._moreView = { x: p.x + pad, y: p.y + headH, w: p.w - pad * 2 - 8, h: Math.max(60, p.h - headH - (portrait ? 14 : 18)) };
    if (!this._moreOpenT) { this._moreOpenT = [1, 0]; this._moreGroupK = [1, 0]; }
    if (typeof this._moreScroll !== 'number') this._moreScroll = 0;
    this._moreVel = this._moreVel || 0;
    this._moreClampScroll();
  }

  _moreGroups() {
    return [
      { key: 'g0', title: '航 行', items: [
        ['lobby', '联机大厅', '呼号相认 · 六位房号'], ['boss_rush', '海王试炼', '逐位挑战海王'],
        ['daily_tide', '每日潮汐', '今日潮汐合约'], ['mode', '模式选择', '标准与各试炼'],
      ] },
      { key: 'g1', title: '记 录 与 设 置', items: [
        ['codex', '航海图鉴', '旧册与新篇'], ['ship', '船型与船阶', '五艘船与升阶'],
        ['daily', '今日目标', '每日三项目标'], ['today', '最佳记录', '战绩与航历'],
        ['help', '航海须知', '操作与规则'], ['settings', '设置', '画面 · 声音 · 辅助'],
      ] },
    ];
  }
  _moreMetrics() {
    const vh = this._moreView ? this._moreView.h : 360;
    const short = vh < 300;
    return { headH: short ? 34 : 38, itemH: short ? 40 : 46, gap: 2, gGap: short ? 6 : 10 };
  }
  _moreTargetH() {
    const groups = this._moreGroups();
    const M = this._moreMetrics();
    let y = 0;
    groups.forEach((g, gi) => {
      y += M.headH;
      if ((this._moreOpenT || [])[gi]) y += g.items.length * (M.itemH + M.gap);
      y += M.gGap;
    });
    return Math.max(0, y - M.gGap);
  }
  _moreClampScroll() {
    const v = this._moreView;
    if (!v) return;
    const max = Math.max(0, this._moreTargetH() - v.h);
    this._moreScroll = Math.max(0, Math.min(max, this._moreScroll || 0));
  }
  _moreDragBy(step) {
    this._moreScroll = (this._moreScroll || 0) - step;
    this._moreVel = 0;
    this._moreClampScroll();
  }
  _moreFlow() {
    const v = this._moreView;
    const groups = this._moreGroups();
    const out = { groups: [], heads: [], rows: [], contentH: 0 };
    if (!v) return out;
    const M = this._moreMetrics();
    const baseH = M.headH, itemH = M.itemH, gap = M.gap, gGap = M.gGap;
    const sc = this._moreScroll || 0;
    const ks = this._moreGroupK || [1, 0];
    const opens = this._moreOpenT || [1, 0];
    let y = -sc;
    groups.forEach((g, gi) => {
      const kk = Math.max(0, Math.min(1, ks[gi] == null ? (opens[gi] ? 1 : 0) : ks[gi]));
      const head = { gi, id: g.key, title: g.title, n: g.items.length, open: !!opens[gi], k: kk, x: v.x, y: v.y + y, w: v.w, h: baseH };
      out.heads.push(head);
      y += baseH;
      const clipH = g.items.length * (itemH + gap) * kk;
      const rows = [];
      g.items.forEach((it, ii) => {
        const ry = y + ii * (itemH + gap);
        if (ry + itemH > y + clipH + 2) return;
        const row = { id: it[0], label: it[1], sub: it[2], x: v.x, y: v.y + ry, w: v.w, h: itemH, gi };
        rows.push(row);
        if (ry + itemH <= y + clipH + 1 && row.y >= v.y - 2 && row.y + row.h <= v.y + v.h + 2) out.rows.push(row);
      });
      out.groups.push({ gi, head, rows, clipY: v.y + y, clipH, x: v.x, w: v.w });
      y += g.items.length * (itemH + gap) + gGap;
      out.contentH = Math.max(0, y - gGap);
    });
    return out;
  }

  _layoutYard() {
    const w = this.w, h = this.h;
    const allIds = Object.keys(this.meta.table);
    // 渐进披露：船坞分两页签（改造 / 武库），列表单列可滚动，点条目展开详情
    const baseIds = allIds.filter((id) => !id.endsWith('Unlock'));
    const armIds = allIds.filter((id) => id.endsWith('Unlock'));
    this._yardTabDefs = [['改造', baseIds.length], ['武库', armIds.length]];
    if (this._yardTab == null) this._yardTab = 0;
    const ids = this._yardTab === 1 ? armIds : baseIds;
    this._yardIds = ids;
    if (this._yardExpanded && ids.indexOf(this._yardExpanded) < 0) { this._yardExpanded = null; this._yardExpK = 0; }
    if (this._yardScroll == null) this._yardScroll = 0;
    if (this._yardVel == null) this._yardVel = 0;
    if (this._portrait) {
      // 长夜灯下 · 竖屏船坞：标题 / 页签 / 遗物读数各占一行，列表区固定高度内可滑动
      const p = { x: 12, y: 12, w: w - 24, h: h - 24 };
      const pad = 20;
      const short = h < 700;
      this._yardPanel = p;
      this._yardRail = 0;
      this._yardClose = { x: p.x + p.w - 46, y: p.y + 12, w: 30, h: 30 };
      const tabY = p.y + (short ? 20 : 110);
      const tabX0 = p.x + pad + (short ? 64 : 0);
      const tabW = short ? 52 : 64;
      this._yardTabs = this._yardTabDefs.map(([label, n], i) => ({
        id: `yardTab${i}`, tab: i, label, n,
        x: tabX0 + i * tabW, y: tabY, w: tabW, h: 30,
      }));
      let top, bottom;
      if (short) {
        this._yardMasteryBox = { x: p.x + pad, y: p.y + 62, w: p.w - pad * 2, h: 122 };
        this._yardUnlockBox = { x: p.x + pad, y: p.y + 188, w: p.w - pad * 2, h: 52 };
        top = p.y + 244; bottom = p.y + p.h - 14;
      } else {
        this._yardMasteryBox = { x: p.x + pad, y: p.y + 150, w: p.w - pad * 2, h: 164 };
        this._yardUnlockBox = { x: p.x + pad, y: p.y + 320, w: p.w - pad * 2, h: 56 };
        top = p.y + 384; bottom = p.y + p.h - 26;
      }
      this._yardCompact = short;
      this._yardRowH = short ? 56 : 88;
      this._yardGap = short ? 6 : 10;
      this._yardDetailH = 132;
      this._yardView = { x: p.x + pad, y: top, w: p.w - pad * 2 - 8, h: Math.max(40, bottom - top) };
      this._yardClampScroll();
      return;
    }
    const compact = h < 560;
    const pw = Math.min(compact ? 760 : 1000, w - (compact ? 40 : 64));
    const phh = Math.min(compact ? 460 : 540, h - (compact ? 20 : 64));
    const p = { x: (w - pw) / 2, y: (h - phh) / 2, w: pw, h: phh };
    const rail = compact ? 246 : 300;
    const pad = compact ? 16 : 30;
    this._yardPanel = p;
    this._yardRail = rail;
    this._yardCompact = compact;
    this._yardMasteryBox = compact
      ? { x: p.x + pad, y: p.y + 130, w: rail - pad * 2, h: 114 }
      : { x: p.x + pad, y: p.y + 194, w: rail - pad * 2, h: 148 };
    this._yardUnlockBox = compact
      ? { x: p.x + pad, y: p.y + 246, w: rail - pad * 2, h: 54 }
      : { x: p.x + pad, y: p.y + 350, w: rail - pad * 2, h: 62 };
    const x0 = p.x + rail + pad, x1 = p.x + p.w - pad;
    const top = p.y + (compact ? 62 : 104);
    const bottom = p.y + p.h - (compact ? 22 : 30);
    this._yardRowH = compact ? 72 : 84;
    this._yardGap = compact ? 8 : 12;
    this._yardDetailH = compact ? 112 : 126;
    this._yardView = { x: x0, y: top, w: x1 - x0 - 8, h: Math.max(40, bottom - top) };
    this._yardClose = { x: p.x + p.w - 48, y: p.y + 18, w: 30, h: 30 };
    this._yardTabs = this._yardTabDefs.map(([label, n], i) => ({
      id: `yardTab${i}`, tab: i, label, n, x: p.x + rail + pad + i * 92, y: p.y + (compact ? 16 : 28), w: 88, h: 32,
    }));
    this._yardClampScroll();
  }

  // —— 船坞滚动 / 展开数据流（内容坐标 = 屏幕坐标，仅随 _yardScroll 平移）——
  _yardContentH() {
    const n = (this._yardIds || []).length;
    if (!n) return 0;
    const baseH = this._yardRowH || 52, gap = this._yardGap || 4, detailH = this._yardDetailH || 118;
    let extra = 0;
    if (this._yardExpanded) {
      const k = this._yardExpK == null ? 1 : this._yardExpK;
      extra = Math.round(detailH * (1 - Math.pow(1 - Math.max(0, Math.min(1, k)), 3)));
    }
    return n * baseH + (n - 1) * gap + extra;
  }
  _yardClampScroll() {
    const v = this._yardView;
    if (!v) return;
    const max = Math.max(0, this._yardContentH() - v.h);
    let sc = typeof this._yardScroll === 'number' ? this._yardScroll : 0;
    if (sc < 0) sc = 0;
    if (sc > max) sc = max;
    this._yardScroll = sc;
  }
  _yardDragBy(step) {
    this._yardScroll = (this._yardScroll || 0) - step;
    this._yardVel = 0;
    this._yardClampScroll();
  }
  _yardRowsFlow() {
    const rows = [];
    const v = this._yardView;
    const ids = this._yardIds || [];
    if (!v) return { rows, contentH: 0 };
    const baseH = this._yardRowH || 52, gap = this._yardGap || 4, detailH = this._yardDetailH || 118;
    const sc = this._yardScroll || 0;
    let y = -sc;
    for (const id of ids) {
      const exp = this._yardExpanded === id;
      let extra = 0;
      if (exp) {
        const k = this._yardExpK == null ? 1 : this._yardExpK;
        extra = Math.round(detailH * (1 - Math.pow(1 - Math.max(0, Math.min(1, k)), 3)));
      }
      rows.push({ id, x: v.x, y: v.y + y, w: v.w, h: baseH + extra, baseH, exp, extra });
      y += baseH + extra + gap;
    }
    return { rows, contentH: Math.max(0, y - gap) };
  }
  _yardActionGeom(r) {
    const bh = 38;
    if (r.w < 380) {
      // 竖屏窄行：详情文字占满整行，动作按钮放到文字下方
      return { x: r.x + 16, y: r.y + r.baseH + 82, w: Math.min(196, r.w - 32), h: bh };
    }
    const bw = this._yardCompact ? 106 : 132;
    return { x: r.x + r.w - 14 - bw, y: r.y + r.baseH + Math.max(6, (this._yardDetailH - bh) / 2 - 2), w: bw, h: bh };
  }
  _yardEnsureVisible(id) {
    const v = this._yardView;
    const ids = this._yardIds || [];
    const idx = ids.indexOf(id);
    if (!v || idx < 0) return;
    const baseH = this._yardRowH || 52, gap = this._yardGap || 4, detailH = this._yardDetailH || 118;
    const topAbs = idx * (baseH + gap);
    const botAbs = topAbs + baseH + detailH;
    let sc = this._yardScroll || 0;
    if (botAbs > sc + v.h - 4) sc = botAbs - v.h + 4;
    if (topAbs < sc) sc = topAbs;
    this._yardScroll = sc;
    this._yardClampScroll();
  }
  _yardPerText(per, lv) {
    if (per < 1) return `+${Math.round(per * lv * 100)}%`;
    return `+${+(per * lv).toFixed(2)}`;
  }
  // 手风琴点击：先判展开区的动作按钮，再判行头展开/收起
  _yardTap(x, y) {
    const v = this._yardView;
    if (!v) return false;
    const flow = this._yardRowsFlow();
    const exp = this._yardExpanded ? flow.rows.find((r) => r.id === this._yardExpanded) : null;
    if (exp && (this._yardExpK == null || this._yardExpK > 0.55)) {
      const a = this._yardActionGeom(exp);
      if (hitBox(a, x, y, 0, 18)) {
        this._yardVel = 0;
        this._yardPerform(exp.id);
        return true;
      }
    }
    if (y >= v.y - 2 && y <= v.y + v.h + 2 && x >= v.x - 8 && x <= v.x + v.w + 12) {
      for (const r of flow.rows) {
        if (y >= r.y && y <= r.y + r.h && x >= r.x && x <= r.x + r.w) {
          if (r.exp) { this._yardExpanded = null; this._yardExpK = 0; }
          else { this._yardExpanded = r.id; this._yardExpK = 0; this._yardEnsureVisible(r.id); }
          this._yardVel = 0;
          this._tapFeedback(`yardRow_${r.id}`);
          return true;
        }
      }
    }
    return false;
  }
  _yardPerform(id) {
    if (this.meta.isMax(id) && id.endsWith('Unlock')) {
      const wid = id.replace('Unlock', '');
      const st = this.meta.toggleEquip(wid);
      const maxN = (CONFIG.buildFocus && CONFIG.buildFocus.loadoutMax) || 2;
      this._yardMsg = st === 'full'
        ? `出海装备最多 ${maxN} 件`
        : st === true ? '已装上船' : st === false ? '已卸下' : '';
      this._tapFeedback(`yardAct_${id}`);
      this._playSfx('ui_btn');
    } else if (this.meta.buy(id)) {
      const u = this.meta.table[id] || {};
      const nm = u.name || '改造';
      const lvl = this.meta.level(id);
      const max = u.max || 1;
      const isUnlock = id.endsWith('Unlock');
      let sub = '';
      if (isUnlock) {
        const wid = id.replace('Unlock', '');
        const wname = (CONFIG.weapons[wid] && CONFIG.weapons[wid].name) || nm;
        sub = `武器「${wname}」可出海携带 · 点击切换出海装备`;
      } else if (lvl >= max) {
        sub = `已满级 · ${u.desc || '效果全部生效'}`;
      } else {
        const nextCost = (u.cost && u.cost[lvl]) || 0;
        sub = `下一级 Lv${lvl + 1}/${max}：${u.desc || ''} · 还需 ${nextCost} 遗物`;
      }
      this._unlockToast = {
        text: isUnlock ? `已解锁 · ${nm}` : `${nm} · Lv ${lvl}/${max}`,
        sub, t: 2.8, age: 0,
      };
      this._playSfx(isUnlock ? 'item' : 'levelup');
      this._yardMsg = '';
      this._tapFeedback(`yardAct_${id}`);
    } else if (this.meta.isMax(id)) {
      this._yardMsg = '该改造已满级';
    } else {
      this._yardMsg = `遗物不足 · 还差 ${Math.max(0, this.meta.cost(id) - this.meta.relics)}`;
    }
  }

  _renderYardTabs(ctx, T) {
    const tabs = this._yardTabs || [];
    for (const tb of tabs) {
      const on = this._yardTab === tb.tab;
      const pr = this.pressed && this.pressed.id === tb.id;
      ctx.save();
      if (on) {
        const gr = ctx.createLinearGradient(tb.x, 0, tb.x + tb.w, 0);
        gr.addColorStop(0, tokAlpha(C.brass, 0.16)); gr.addColorStop(1, tokAlpha(C.brass, 0.02));
        ctx.fillStyle = gr; ctx.fillRect(tb.x, tb.y, tb.w, tb.h);
      }
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.font = `${on ? '600 ' : ''}${on ? 14 : 13}px ${on ? FONT.display : FONT.body}`;
      ctx.fillStyle = on ? C.bone : (pr ? C.brassHi : tokAlpha(C.boneDim, 0.66));
      ctx.fillText(tb.label, Math.round(tb.x + 10), Math.round(tb.y + tb.h / 2 + 1));
      ctx.font = `600 10px ${NF.num}`;
      ctx.fillStyle = on ? C.brassHi : tokAlpha(C.boneFaint, 0.7);
      ctx.textAlign = 'right';
      ctx.fillText(String(tb.n), Math.round(tb.x + tb.w - 10), Math.round(tb.y + tb.h / 2 + 1));
      if (on) { ctx.fillStyle = C.brassHi; ctx.fillRect(tb.x + 8, tb.y + tb.h - 2, tb.w - 16, 2); }
      ctx.restore();
    }
  }

  _layoutBoard() {
    const w = this.w, h = this.h;
    const pw = Math.min(this._portrait ? w - 24 : 700, w - 24);
    const ph = Math.min(h - 28, this._portrait ? 470 : 360);
    const p = { x: (w - pw) / 2, y: (h - ph) / 2, w: pw, h: ph };
    this._boardPanel = p;
    this._boardClose = { x: p.x + p.w - 46, y: p.y + 12, w: 30, h: 30 };
  }

  
  _layoutDaily() {
    const w = this.w, h = this.h;
    const pw = Math.min(this._portrait ? w - 24 : 700, w - 24);
    const ph = Math.min(h - 28, this._portrait ? 470 : 360);
    const p = { x: (w - pw) / 2, y: (h - ph) / 2, w: pw, h: ph };
    this._dailyPanel = p;
    this._dailyClose = { x: p.x + p.w - 46, y: p.y + 12, w: 30, h: 30 };
    const compact = this._portrait ? ph < 430 : ph < 330;
    const pad = this._portrait ? 20 : 30;
    const bw = this._portrait ? Math.min(240, p.w - pad * 2) : 220;
    const bh = 44;
    const padB = compact ? 12 : pad;
    this._dailyClaim = { x: p.x + p.w - pad - bw, y: p.y + p.h - padB - bh, w: bw, h: bh };
  }


  update(dt) {
    this.time += dt;
    if (this.pressed) {
      this.pressed.t -= dt;
      if (this.pressed.t <= 0) this.pressed = null;
    }
    
    if (this.showLobby && this.net && !this.onlineRoom) {
      this._lobbyT += dt;
      if (this._lobbyT >= 2.5) {
        this._lobbyT = 0;
        if (this.net.connected) this.net.listRooms();
      }
    }
    if (this.notice) {
      this.notice.t -= dt;
      if (this.notice.t <= 0) this.notice = null;
    }
    if (this._unlockToast) {
      this._unlockToast.age += dt;
      this._unlockToast.t -= dt;
      if (this._unlockToast.t <= 0) this._unlockToast = null;
    }
    
    if (this.rematchPending && this.onlineRoom && this.onlineRoom.status === 'playing') {
      this.rematchPending = false;
    }
    // 长夜灯下 · 可滑动界面：惯性滚动、手风琴展开、图鉴抽屉滑入
    const dtMs = Math.max(0, Math.min(0.05, dt || 0));
    if (this.showShipyard && this._yardView) {
      if (!this._rawDrag && Math.abs(this._yardVel || 0) > 0.05) {
        const before = this._yardScroll || 0;
        this._yardScroll = before + this._yardVel;
        this._yardClampScroll();
        if ((this._yardScroll || 0) === before) this._yardVel = 0;
        else this._yardVel *= Math.exp(-dtMs * 5.2);
      }
      if (this._yardExpanded) {
        if (this._yardExpK == null) this._yardExpK = 1;
        else if (this._yardExpK < 1) this._yardExpK = Math.min(1, this._yardExpK + dtMs / 0.16);
      }
    } else { this._yardVel = 0; }
    if (this.showMore && this._moreView) {
      if (!this._rawDrag && Math.abs(this._moreVel || 0) > 0.05) {
        const before = this._moreScroll || 0;
        this._moreScroll = before + this._moreVel;
        this._moreClampScroll();
        if ((this._moreScroll || 0) === before) this._moreVel = 0;
        else this._moreVel *= Math.exp(-dtMs * 5.2);
      }
      // 分组折叠/展开动画
      const gk = this._moreGroupK || (this._moreGroupK = [1, 0]);
      const gt = this._moreOpenT || (this._moreOpenT = [1, 0]);
      for (let i = 0; i < 2; i++) {
        const tgt = gt[i] ? 1 : 0;
        if (Math.abs(gk[i] - tgt) > 0.01) gk[i] += (tgt - gk[i]) * Math.min(1, dtMs * 16);
        else gk[i] = tgt;
      }
    } else { this._moreVel = 0; }
    if (this.showCodex) {
      if (!this._rawDrag && Math.abs(this._codexVel || 0) > 0.05) {
        const before = this._codexScroll || 0;
        this._codexScroll = before + this._codexVel;
        this._codexClampScroll();
        if ((this._codexScroll || 0) === before) this._codexVel = 0;
        else this._codexVel *= Math.exp(-dtMs * 5.2);
      }
      const open = this._codexOpen && this._codexIsListTab();
      if (open) this._codexOpenK = Math.min(1, (this._codexOpenK || 0) + dtMs / 0.16);
      else this._codexOpenK = 0;
      // 抽屉下拉回弹
      if (this._codexDrawerDy) {
        if (!this._rawDrag) this._codexDrawerDy *= Math.exp(-dtMs * 14);
        if (Math.abs(this._codexDrawerDy) < 0.5) this._codexDrawerDy = 0;
      }
    }
  }

  
  
  requestRematch() {
    this.rematchPending = true;
    this.notice = { text: '正在请求同房重开…', t: 5 };
    const net = this.net;
    if (!net || !net.connected || !net.room) return;
    try {
      const mid = net.matchId || (this.onlineRoom && this.onlineRoom.matchId) || 0;
      if (typeof net.rematch === 'function') net.rematch(mid);
    } catch (e) {  }
  }

  _tapFeedback(id) {
    this.pressed = { id, t: 0.14 };
  }

  // 长夜灯下 · 统一手势：按下记录起点，移动超过 7px 视为拖动（只滚动，不触发点击），抬手带惯性
  onRawStart(x, y, id) {
    const sa = this.safe || { top: 0, left: 0 };
    const px = x - sa.left, py = y - sa.top;
    this._raw = { x0: px, y0: py, lx: px, ly: py, tl: Date.now(), moved: false, vy: 0, id };
    this._rawDrag = false;
    this._codexDragMode = null;
    if (this.showCodex) {
      const cr = this._codexRects();
      if (this._codexOpen && this._codexIsListTab()) {
        const g = this._codexDrawerGeom(cr.content, cr.portrait);
        if (px >= g.dx && px <= g.dx + g.dw && py >= g.dy - 4 && py <= g.dy + g.dh + 6) this._codexDragMode = 'drawer';
      }
      if (!this._codexDragMode) {
        const c = cr.content;
        if (px >= c.x - 6 && px <= c.x + c.w + 14 && py >= c.y - 6 && py <= c.y + c.h + 6) this._codexDragMode = 'list';
      }
    }
  }
  onRawMove(x, y, id) {
    const g = this._raw; if (!g) return;
    const sa = this.safe || { top: 0, left: 0 };
    const px = x - sa.left, py = y - sa.top;
    const dx = px - g.x0, dy = py - g.y0;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (!g.moved && dist > 7) { g.moved = true; this._rawDrag = true; }
    const now = Date.now();
    const dt = Math.max(8, now - g.tl);
    const step = py - g.ly;
    if (g.moved) {
      g.vy = (g.vy || 0) * 0.5 + (step / dt * 16) * 0.5;
      if (this.showShipyard && this._yardView) this._yardDragBy(step);
      else if (this.showMore && this._moreView) this._moreDragBy(step);
      else if (this.showCodex) {
        if (this._codexDragMode === 'drawer') {
          // 图鉴抽屉：向下拉动跟随，上推不跟手
          this._codexDrawerDy = Math.max(0, Math.min(120, (this._codexDrawerDy || 0) + step));
        } else if (this._codexDragMode === 'list') {
          this._codexDragBy(step);
        }
      }
    }
    g.lx = px; g.ly = py; g.tl = now;
  }
  onRawEnd(x, y, id) {
    const g = this._raw; this._raw = null; this._rawDrag = false;
    if (!g) return false;
    if (!g.moved) return false;
    if (this.showShipyard && this._yardView) {
      const v = -Math.max(-44, Math.min(44, (g.vy || 0) * 0.9));
      if (Math.abs(v) > 1.2) this._yardVel = v;
    } else if (this.showMore && this._moreView) {
      const v = -Math.max(-44, Math.min(44, (g.vy || 0) * 0.9));
      if (Math.abs(v) > 1.2) this._moreVel = v;
    } else if (this.showCodex) {
      if (this._codexDragMode === 'drawer') {
        if ((this._codexDrawerDy || 0) > 46) {
          this._codexOpen = null;
          this._codexDrawerDy = 0;
          this._codexOpenK = 0;
        }
      } else if (this._codexDragMode === 'list') {
        const v = -Math.max(-44, Math.min(44, (g.vy || 0) * 0.9));
        if (Math.abs(v) > 1.2) this._codexVel = v;
      }
    }
    return true;
  }
  onWheel(dx, dy, cx, cy) {
    if (this.showShipyard && this._yardView && this._yardPanel) {
      const v = this._yardView, p = this._yardPanel;
      if (cx >= p.x && cx <= p.x + p.w && cy >= v.y - 6 && cy <= v.y + v.h + 6) {
        this._yardScroll = (this._yardScroll || 0) + dy * 0.55;
        this._yardVel = 0;
        this._yardClampScroll();
        return true;
      }
    }
    if (this.showMore && this._moreView && this._morePanel) {
      const v = this._moreView, p = this._morePanel;
      if (cx >= p.x && cx <= p.x + p.w && cy >= v.y && cy <= v.y + v.h) {
        this._moreScroll = (this._moreScroll || 0) + dy * 0.55;
        this._moreVel = 0;
        this._moreClampScroll();
        return true;
      }
    }
    if (this.showCodex && this._codexIsListTab() && this._codexListMax > 0) {
      const c = this._codexRects().content;
      if (cx >= c.x - 6 && cx <= c.x + c.w + 14 && cy >= c.y - 6 && cy <= c.y + c.h + 6) {
        this._codexScroll = (this._codexScroll || 0) + dy * 0.55;
        this._codexVel = 0;
        this._codexClampScroll();
        return true;
      }
    }
    return false;
  }

  
  _playSfx(name) {
    try { if (this.sound && typeof this.sound.play === 'function') this.sound.play(name); } catch (e) {  }
  }

  
  _openLobby() {
    this._closeModals('showLobby');
    this.showLobby = true;
    this.netError = '';
    this._ensureNet();
  }

  _closeLobby() {
    this.showLobby = false;
    this.onlineRoom = null;
    this.rooms = [];
    if (this.net && this.net.room) this.net.leaveRoom();
  }

  
  
  _netUrl() {
    const res = resolveNetEndpoint({
      search: (globalThis.location && globalThis.location.search) || '',
    });
    
    if (res.source === 'default-dev' && typeof globalThis.location !== 'undefined') {
      const loc = globalThis.location;
      const port = String(loc.port || '');
      if ((loc.protocol === 'http:' || loc.protocol === 'https:' || loc.protocol === 'file:') && port !== '8787') return '';
    }
    return res.url;
  }

  _ensureNet() {
    if (this.net) {
      if (!this.net.connected && (this.netState === 'offline' || this.netState === 'closed')) this.net.retry();
      return;
    }
    const url = this._netUrl();
    if (!url) {
      this.netState = 'unconfigured';
      this.netError = '联机暂未开放 · 先出海航行，稍后再来';
      return;
    }
    this.net = new NetClient({ url, autoReconnect: true });
    this.net.on('status', (st) => {
      this.netState = st.state;
      if (st.state === 'reconnecting') this._reconnectAt = this._reconnectAt || Date.now();
      else this._reconnectAt = 0;
    });
    this.net.on('rooms', (msg) => { this.rooms = (msg && msg.rooms) || []; });
    this.net.on('room', (info) => {
      if (!info) { this.onlineRoom = null; this.myRole = null; return; }
      this.onlineRoom = info.room;
      this.myRole = info.role;
      if (info.room && info.room.status === 'playing') this.pendingOnlineStart = true;
      this.netError = info.resumed ? `已恢复房间 ${info.room.code}` : '';
      if (info.room.status === 'waiting') this.net.listRooms && (this.rooms = []);
    });
    this.net.on('roomstate', (room) => {
      const was = this.onlineRoom && this.onlineRoom.status;
      this.onlineRoom = room;
      
      if (room && room.status === 'playing' && was !== 'playing') this.pendingOnlineStart = true;
    });
    
    this.net.on('match', (info) => {
      if (!info || !info.rematch) return;
      if (this.onlineRoom) this.onlineRoom.matchId = info.matchId;
      this.rematchPending = false;
      this.pendingOnlineStart = true;
      this.notice = { text: `第 ${info.matchId} 局开始`, t: 3 };
    });
    this.net.on('peer', (msg) => {
      const partner = this.onlineRoom && this.onlineRoom.mode === 'coop' ? '队友' : '对手';
      if (msg.event === 'join') this.netError = `${partner}已加入`;
      else if (msg.event === 'disconnect') this.netError = `${partner}掉线，30 秒内可重连`;
      else if (msg.event === 'reconnect') this.netError = `${partner}已重连`;
      else if (msg.event === 'leave') this.netError = `${partner}已离开房间`;
    });
    this.net.on('error', (err) => {
      this.netError = ERR_TEXT[err.code] || err.message || err.code || '联机错误';
    });
    this.net.on('roomclosed', (msg) => {
      this.onlineRoom = null;
      this.myRole = null;
      this.netError = msg && (msg.reason === 'host-timeout' || msg.reason === 'host-left')
        ? '房主断线，房间已关闭' : '房间已关闭';
    });
    this.net.on('resumefailed', () => {
      this.onlineRoom = null;
      this.netError = '断线超过 30 秒，房间已释放';
    });
    this.net.connect();
  }

  
  
  _lobbyRects() {
    const w = this.w, h = this.h;
    const portrait = this._portrait;
    const compact = h < (portrait ? 700 : 560);
    const btn = (id, x, y, bw, bh) => ({ id, x, y, w: bw, h: bh });
    let p;
    let close, modePvp, modeCoop, quick, create, refresh, retry;
    let rows = [], keys = [], roomStart, roomLeave, codeBox;
    if (portrait) {
      p = { x: 10, y: 10, w: w - 20, h: h - 20 };
      const pad = compact ? 16 : 20;
      const ix = p.x + pad, iw = p.w - pad * 2;
      close = btn('close', p.x + p.w - 44, p.y + 12, 30, 30);
      retry = btn('retry', p.x + p.w - (compact ? 124 : 146), p.y + 18, compact ? 68 : 86, 24);
      const modeY = p.y + (compact ? 64 : 78);
      const mh = compact ? 30 : 36;
      modePvp = btn('modePvp', ix, modeY, (iw - 10) / 2, mh);
      modeCoop = btn('modeCoop', ix + (iw - 10) / 2 + 10, modeY, (iw - 10) / 2, mh);
      const actY = modeY + mh + 10;
      quick = btn('quick', ix, actY, iw, compact ? 40 : 50);
      const smallY = actY + (compact ? 48 : 58);
      create = btn('create', ix, smallY, (iw - 10) / 2, compact ? 32 : 36);
      refresh = btn('refresh', ix + (iw - 10) / 2 + 10, smallY, (iw - 10) / 2, compact ? 32 : 36);
      const listLabel = smallY + (compact ? 32 : 36) + 18;
      const rowH = compact ? 32 : 40;
      const step = compact ? 38 : 46;
      
      const rowN = compact && h < 600 ? 3 : 5;
      for (let i = 0; i < rowN; i++) rows.push(btn(`row${i}`, ix, listLabel + 10 + i * step, iw, rowH));
      const joinLabel = listLabel + 10 + rowN * step + 8;
      codeBox = { x: ix, y: joinLabel + 6, w: iw, h: compact ? 34 : 40 };
      const ky = codeBox.y + codeBox.h + 10;
      const kg = 8;
      const kw = (iw - kg * 2) / 3, kh = compact ? 28 : 34;
      for (let i = 0; i < 9; i++) {
        keys.push({ id: `k${i + 1}`, label: `${i + 1}`, x: ix + (i % 3) * (kw + kg), y: ky + Math.floor(i / 3) * (kh + kg), w: kw, h: kh });
      }
      const ly = ky + 3 * (kh + kg);
      keys.push({ id: 'kdel', label: '删', x: ix, y: ly, w: kw, h: kh });
      keys.push({ id: 'k0', label: '0', x: ix + kw + kg, y: ly, w: kw, h: kh });
      keys.push({ id: 'kjoin', label: '加入', x: ix + 2 * (kw + kg), y: ly, w: kw, h: kh, primary: true });
    } else {
      const pw = Math.min(compact ? 760 : 1000, w - 48);
      const ph = Math.min(compact ? 330 : 500, h - 56);
      p = { x: (w - pw) / 2, y: (h - ph) / 2, w: pw, h: ph };
      const pad = compact ? 18 : 26;
      const gap = compact ? 16 : 24;
      const leftW = compact ? 200 : 280;
      const ix = p.x + pad;
      close = btn('close', p.x + p.w - 44, p.y + 14, 30, 30);
      retry = btn('retry', p.x + p.w - (compact ? 158 : 196), p.y + 16, compact ? 88 : 110, 26);
      const modeY = p.y + (compact ? 58 : 112);
      modePvp = btn('modePvp', ix, modeY, compact ? 92 : 118, compact ? 32 : 38);
      modeCoop = btn('modeCoop', ix + (compact ? 100 : 126), modeY, compact ? 92 : 118, compact ? 32 : 38);
      quick = btn('quick', ix, modeY + (compact ? 42 : 52), leftW, compact ? 42 : 56);
      const smallY = modeY + (compact ? 92 : 120);
      create = btn('create', ix, smallY, (leftW - 10) / 2, compact ? 32 : 38);
      refresh = btn('refresh', ix + (leftW - 10) / 2 + 10, smallY, (leftW - 10) / 2, compact ? 32 : 38);
      const listX = ix + leftW + gap;
      const listW = compact ? 300 : 360;
      const listTop = p.y + (compact ? 92 : 132);
      const rowH = compact ? 34 : 48;
      const step = compact ? 40 : 56;
      for (let i = 0; i < 5; i++) rows.push(btn(`row${i}`, listX, listTop + i * step, listW, rowH));
      const joinX = listX + listW + gap;
      const joinW = p.x + p.w - pad - joinX;
      codeBox = { x: joinX, y: listTop, w: joinW, h: compact ? 40 : 46 };
      const ky = listTop + (compact ? 62 : 76);
      const kg = compact ? 6 : 8;
      const kw = (joinW - kg * 2) / 3, kh = compact ? 30 : 38;
      for (let i = 0; i < 9; i++) {
        keys.push({ id: `k${i + 1}`, label: `${i + 1}`, x: joinX + (i % 3) * (kw + kg), y: ky + Math.floor(i / 3) * (kh + kg), w: kw, h: kh });
      }
      const ly = ky + 3 * (kh + kg);
      keys.push({ id: 'kdel', label: '删', x: joinX, y: ly, w: kw, h: kh });
      keys.push({ id: 'k0', label: '0', x: joinX + kw + kg, y: ly, w: kw, h: kh });
      keys.push({ id: 'kjoin', label: '加入', x: joinX + 2 * (kw + kg), y: ly, w: kw, h: kh, primary: true });
    }
    
    roomStart = btn('roomStart', p.x + p.w / 2 - 120, p.y + p.h - (portrait ? 140 : 86), 240, 46);
    roomLeave = btn('roomLeave', p.x + (portrait ? 20 : 26), p.y + p.h - 70, 110, 34);
    return {
      p, portrait, compact, close, modePvp, modeCoop, quick, create, refresh, retry,
      rows, keys, roomStart, roomLeave, codeBox,
    };
  }
  _lobbyTap(x, y) {
    const r = this._lobbyRects();
    const hit = (b) => hitBox(b, x, y, 0, 44);
    if (hit(r.close)) { this._closeLobby(); return null; }
    const net = this.net;
    
    if (this.onlineRoom) {
      if (hit(r.roomStart)) {
        if (this.onlineRoom.status === 'playing') return 'online';
        if (this.myRole === 'host') net.startMatch();
        return null;
      }
      if (hit(r.roomLeave)) { net.leaveRoom(); this.onlineRoom = null; this.myRole = null; return null; }
      return null;
    }
    
    if (hit(r.modePvp)) {
      if (!WORLD.pvpEnabled) { this.netError = '竞技场 · 暂未开放'; return null; }
      this.lobbyMode = ROOM_MODE.PVP;
      return null;
    }
    if (!net) {
      
      this.netError = this.netError || '联机暂未开放 · 先出海航行，稍后再来';
      return null;
    }
    if (hit(r.retry)) { this.netError = ''; this.netState = 'connecting'; net.retry(); return null; }
    
    if (hit(r.modeCoop)) { this.lobbyMode = ROOM_MODE.COOP; return null; }
    if (!net.connected) {
      
      if (hit(r.quick) || hit(r.create) || hit(r.refresh) || r.rows.some(hit) || r.keys.some(hit)) {
        this.netError = '联机服未连接，先点「重连」';
      }
      return null;
    }
    if (hit(r.quick)) { this.netError = ''; net.quickMatch(this.lobbyMode); return null; }
    if (hit(r.create)) { this.netError = ''; net.createRoom(this.lobbyMode); return null; }
    if (hit(r.refresh)) { this.netError = ''; net.listRooms(); return null; }
    for (let i = 0; i < r.rows.length; i++) {
      if (hit(r.rows[i])) {
        const room = this.rooms[i];
        if (room) { this.netError = ''; net.joinRoom(room.code); }
        return null;
      }
    }
    for (const k of r.keys) {
      if (!hit(k)) continue;
      if (k.id === 'kjoin') {
        if (this.code.length === 6) { this.netError = ''; net.joinRoom(this.code); }
        else this.netError = '请输入 6 位数字房号';
      } else if (k.id === 'kdel') this.code = this.code.slice(0, -1);
      else if (k.id.startsWith('k')) this.code = (this.code + k.label).slice(0, 6);
      return null;
    }
    return null;
  }

  
  onTap(x, y) {
    
    const sa = this.safe || { top: 0, left: 0 };
    const sx = x - sa.left, sy = y - sa.top;
    x = sx;
    y = sy;
    this._lastSfx = 'ui_btn';
    if (this.showLegal) return this._legalTap(x, y);
    if (this.showGoals) return this._goalsTap(x, y);
    if (this.showMore) return this._moreTap(x, y);
    if (this.showShipViewer) return this._shipViewerTap(x, y);
    if (this.showModes) return this._modeTap(x, y);
    if (this.showPrep) return this._prepTap(x, y);
    if (this.showSettings) return this._settingsTap(x, y);
    if (this.showCodex) return this._codexTap(x, y);
    if (this.showLobby) return this._lobbyTap(x, y);
    if (this.showDaily) {
      const cb = this._dailyClaim;
      if (hitBox(cb, x, y, 0, 44)) {
        this._claimDaily();
        return null;
      }
      const inClose = hitBox(this._dailyClose, x, y, 0, 44);
      const p = this._dailyPanel;
      const inPanel = p && x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h;
      if (inClose || !inPanel) { this.showDaily = false; this.dailyMsg = ''; }
      return null;
    }
    if (this.showBoard) {
      const inClose = hitBox(this._boardClose, x, y, 0, 44);
      const p = this._boardPanel;
      const inPanel = x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h;
      if (inClose || !inPanel) this.showBoard = false;
      return null;
    }
    if (this.showShipyard) {
      for (const tb of (this._yardTabs || [])) {
        if (hitBox(tb, x, y, 4, 36)) {
          if (this._yardTab !== tb.tab) {
            this._yardTab = tb.tab;
            this._yardExpanded = null; this._yardExpK = 0;
            this._yardScroll = 0; this._yardVel = 0;
            this._layoutYard(); this._tapFeedback(tb.id);
          }
          return null;
        }
      }
      if (this._yardTap(x, y)) return null;
      const inClose = hitBox(this._yardClose, x, y, 0, 44);
      const p = this._yardPanel;
      const inPanel = x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h;
      if (inClose || !inPanel) this.showShipyard = false;
      return null;
    }
    if (this._nextRect && hitBox(this._nextRect, x, y, 4, 44)) {
      const info = this._nextUnlockInfo();
      if (info.action === 'world') return 'world';
      if (info.action === 'ship') { this._openShipViewer(); return null; }
      this._closeModals('showCodex');
      this.showCodex = true;
      try { if (this.archive) this.archive.reload(); } catch (e) {  }
      this.codexTab = info.action === 'ach' ? 8 : 0;
      this._achPage = 0;
      return null;
    }
    if (this.showHelp) {
      this.showHelp = false;
      return null;
    }
    const entryAct = this._entryCardTap(x, y);
    if (entryAct) return entryAct;
    for (const b of this.buttons) {
      
      if (hitBox(b, x, y, 5, 44)) {
        this._tapFeedback(b.id);
        if (b.id === 'help') { this._closeModals('showHelp'); this.showHelp = true; return null; }
        
        if (b.id === 'start') { this._normalizeMode(); this._lastSfx = 'ui_confirm'; this.openPrep({ from: 'menu' }); return null; }
        if (b.id === 'world') { this._lastSfx = 'ui_confirm'; return 'world'; }
        if (b.id === 'lobby') { this._openLobby(); return null; }
        if (b.id === 'codex') {
          this._closeModals('showCodex');
          this.showCodex = true;
          this._codexOpen = null; this._codexOpenK = 0; this._codexDrawerDy = 0;
          this._codexScroll = 0; this._codexVel = 0;
          try { this.career = Career.load(); } catch (e) {  }
          try { this.archive.reload(); } catch (e) {  }
          return null;
        }
        if (b.id === 'settings') { this._closeModals('showSettings'); this.showSettings = true; this.showFeedback = false; return null; }
        if (b.id === 'shipyard') {
          this._closeModals('showShipyard');
          this.showShipyard = true;
          this._yardExpanded = null; this._yardExpK = 0;
          this._yardScroll = 0; this._yardVel = 0;
          this._yardMsg = '';
          this._warmP20('ships');
          try { this.career = Career.load(); } catch (e) {  }
          try { if (this.archive) this.archive.reload(); } catch (e) {  }
          try { if (!this._worldSave) this._worldSave = new WorldSave(); this._worldSave.reload(); } catch (e) {  }
          return null;
        }
        if (b.id === 'daily') { this._closeModals('showDaily'); this.showDaily = true; this.dailyMsg = ''; this._layoutDaily(); return null; }
        if (b.id === 'goals') { this._closeModals('showGoals'); this.showGoals = true; this.goalsMsg = ''; try { if (this.archive) this.archive.reload(); } catch (e) {} try { if (!this._worldSave) this._worldSave = new WorldSave(); this._worldSave.reload(); } catch (e) {} this._layoutGoals(); return null; }
        if (b.id === 'today') { this._closeModals('showBoard'); this.showBoard = true; return null; }
        if (b.id === 'more') { this._closeModals('showMore'); this.showMore = true; this._moreScroll = 0; this._moreVel = 0; this._layoutMore(); return null; }
        return null; 
      }
    }
    
    for (const c of this._chips) {
      if (hitBox(c, x, y, 2, 44)) {
        this._tapFeedback(c.id);
        if (c.id === 'mode') {
          this._normalizeMode();
          
          this._closeModals('showModes');
          this.showModes = true;
          this._layoutModes();
        } else {
          this._openShipViewer();
        }
      }
    }
    return null;
  }

  render(ctx, seed) {
    const vw = this.vw || this.w, vh = this.vh || this.h, t = this.time;
    const sa = this.safe || { top: 0, left: 0, right: 0, bottom: 0 };

    
    this.bg.draw(ctx, vw, vh, t);
    
    if (this.postfx) this.postfx.render(ctx, vw, vh, { menu: true });

    
    ctx.save();
    ctx.translate(sa.left, sa.top);
    if (this._nightOn === false) {
      this._renderTitle(ctx);
      this._renderDeck(ctx);
      this._renderChips(ctx);
      this._renderEntryCards(ctx);
      this._renderButtons(ctx);
      this._renderFooter(ctx, seed);
      this._renderNextUnlock(ctx);
    } else {
      this._renderNight(ctx, seed);
    }

    if (this.showMore) this._renderMore(ctx);
    if (this.showHelp) this._renderHelp(ctx);
    if (this.showShipyard) this._renderShipyard(ctx);
    if (this.showBoard) this._renderBoard(ctx, seed);
    if (this.showDaily) this._renderDaily(ctx);
    if (this.showGoals) this._renderGoals(ctx);
    if (this.showLobby) this._renderLobby(ctx);
    if (this.showSettings) this._renderSettings(ctx);
    if (this.showCodex) this._renderCodex(ctx);
    if (this.showLegal) this._renderLegal(ctx);
    if (this.showShipViewer) this._renderShipViewer(ctx);
    if (this.showPrep) this._renderPrep(ctx);
    if (this.showModes) this._renderModes(ctx);
    ctx.restore();

    
    const ut = this._unlockToast;
    if (ut) {
      const ein = MOTION.easeOut(Math.min(1, ut.age / MOTION.panel));
      const out = Math.min(1, ut.t / 0.35);
      const al = Math.min(1, ein * out);
      ctx.save();
      ctx.globalAlpha = al;
      const by = Math.round(vh - 36 - (ut.sub ? 54 : 36) + (1 - ein) * 12);
      if (this._nightOn === false) {
        InkToast(ctx, vw, vh, ut.text, { bottom: 36 + (1 - ein) * 12, h: ut.sub ? 48 : 36, seal: '记', alpha: 1 });
        if (ut.sub) {
          ctx.fillStyle = C.paperInkSoft;
          ctx.font = `10px ${T.font}`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          _snapText(ctx, this._fitText(ctx, ut.sub, vw - 88), vw / 2 + 8, by + 35, vw - 88);
        }
      } else {
        // 长夜灯下 · 无框字幕式提示（一条暖色短线 + 题字 + 说明）
        const cy = Math.round(vh - (ut.sub ? 88 : 66) - (1 - ein) * 10);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'alphabetic';
        ctx.fillStyle = 'rgba(228,178,110,0.8)';
        ctx.fillRect(Math.round(vw / 2) - 14, cy - 26, 28, 1);
        ctx.font = `16px ${NF.title}`;
        ctx.fillStyle = 'rgba(246,238,222,0.96)';
        ctx.shadowColor = 'rgba(0,0,0,0.65)'; ctx.shadowBlur = 8;
        ctx.fillText(ut.text, Math.round(vw / 2), cy);
        if (ut.sub) {
          ctx.shadowBlur = 0;
          ctx.font = `11px ${NF.body}`;
          ctx.fillStyle = 'rgba(206,218,222,0.74)';
          ctx.fillText(this._fitText(ctx, ut.sub, vw - 60), Math.round(vw / 2), cy + 22);
        }
      }
      ctx.restore();
    }
  }

  
  _settingsLayout() {
    const w = this.w, h = this.h;
    const groups = [
      { label: '体感反馈', keys: ['vibrate', 'feedback', 'master', 'music', 'sfx'] },
      { label: '视觉显示', keys: ['quality', 'reduceShake', 'reduceFx', 'colorblind', 'text'] },
      { label: '关于', keys: ['legal', 'guide'] },
    ];
    
    const totalRows = groups.reduce((n, g) => n + g.keys.length, 0);
    const portrait = this._portrait;
    const rows = [], labels = [];
    const rowCount = groups.reduce((n, g) => n + g.keys.length, 0);
    const labelCount = groups.length;
    if (portrait) {
      const p = { x: 12, y: 12, w: w - 24, h: h - 24 };
      const pad = 22;
      
      const short = h < 700;
      const headH = short ? 104 : 150;
      const doneH = short ? 44 : 48;
      const doneTop = p.y + p.h - doneH - (short ? 8 : 12);
      const labelH = short ? 17 : 21;
      const space = doneTop - (p.y + headH) - 6;
      const minGap = short ? 6 : 10;
      const rowSpace = space - groups.length * labelH - (groups.length - 1) * minGap;
      const rowH = Math.max(short ? 22 : 26, Math.min(short ? 44 : 52, Math.floor(rowSpace / totalRows)));
      const used = groups.length * labelH + totalRows * rowH;
      const gap = Math.max(minGap, (space - used) / Math.max(1, groups.length - 1));
      let y = p.y + headH;
      groups.forEach((g, gi) => {
        labels.push({ label: g.label, y: y + 12, x: p.x + pad, w: p.w - pad * 2 });
        y += labelH;
        for (const key of g.keys) { rows.push({ key, x: p.x + pad, y, w: p.w - pad * 2, h: rowH }); y += rowH; }
        if (gi < groups.length - 1) y += gap;
      });
      this._settingsPanel = p;
      this._settingsRail = 0;
      this._settingsHead = { x: p.x + pad, y: p.y + 26, w: p.w - pad * 2 };
      this._settingsDone = { x: p.x + pad, y: doneTop, w: p.w - pad * 2, h: doneH };
      this._settingsClose = { x: p.x + p.w - 46, y: p.y + 12, w: 30, h: 30 };
    } else {
      const compact = h < 560;
      const pw = Math.min(compact ? 720 : 900, w - 80);
      const ph = Math.min(compact ? 420 : 580, h - (compact ? 24 : 60));
      const p = { x: (w - pw) / 2, y: (h - ph) / 2, w: pw, h: ph };
      const rail = compact ? 214 : 286;
      const pad = compact ? 20 : 34;
      const headH = compact ? 70 : 152;
      const doneH = compact ? 30 : 44;
      const doneTop = compact ? p.y + 16 : p.y + p.h - doneH - 20;
      const labelH = compact ? 16 : 20;
      const space = (compact ? p.y + p.h - 12 : doneTop) - (p.y + headH) - 6;
      const minGap = compact ? 3 : 5;
      const rowSpace = space - groups.length * labelH - (groups.length - 1) * minGap;
      const rowH = Math.max(compact ? 18 : 22, Math.min(compact ? 42 : 44, Math.floor(rowSpace / totalRows)));
      const used = groups.length * labelH + totalRows * rowH;
      const gap = Math.max(minGap, (space - used) / Math.max(1, groups.length - 1));
      let y = p.y + headH;
      groups.forEach((g, gi) => {
        labels.push({ label: g.label, y: y + (compact ? 8 : 11), x: p.x + rail + pad, w: p.w - rail - pad * 2 });
        y += labelH;
        for (const key of g.keys) { rows.push({ key, x: p.x + rail + pad, y, w: p.w - rail - pad * 2, h: rowH }); y += rowH; }
        if (gi < groups.length - 1) y += gap;
      });
      this._settingsPanel = p;
      this._settingsRail = rail;
      this._settingsHead = { x: p.x + pad, y: p.y + (compact ? 22 : 38), w: rail - pad * 2 };
      this._settingsDone = compact
        ? { x: p.x + p.w - 152, y: p.y + 16, w: 96, h: doneH }
        : { x: p.x + p.w - pad - 152, y: doneTop, w: 152, h: doneH };
      this._settingsClose = { x: p.x + p.w - 46, y: p.y + 16, w: 30, h: 30 };
    }
    this._settingsRows = rows;
    this._settingsGroups = labels;
  }

  
  _feedbackLayout() {
    this._settingsLayout();
    const w = this.w, h = this.h, p = this._settingsPanel;
    const groups = [
      { label: '打击反馈', keys: ['shake', 'hitstop', 'flash', 'dmgNum', 'knock'] },
      { label: '画面特效', keys: ['fx'] },
    ];
    const portrait = this._portrait;
    const rows = [], labels = [];
    const rowCount = 6, labelCount = 2;
    if (portrait) {
      const pad = 22;
      const short = h < 700;
      const headH = short ? 110 : 150;
      const doneH = short ? 44 : 48;
      const doneTop = p.y + p.h - doneH - (short ? 8 : 12);
      const labelH = short ? 20 : 24;
      const space = doneTop - (p.y + headH) - (short ? 44 : 16);
      const gap = short ? 12 : 20;
      const rowH = Math.max(short ? 30 : 38, Math.min(56,
        Math.floor((space - labelCount * labelH - (labelCount - 1) * gap) / rowCount)));
      let y = p.y + headH;
      groups.forEach((g, gi) => {
        labels.push({ label: g.label, y: y + 13, x: p.x + pad, w: p.w - pad * 2 });
        y += labelH;
        for (const key of g.keys) { rows.push({ key, x: p.x + pad, y, w: p.w - pad * 2, h: rowH }); y += rowH; }
        if (gi < groups.length - 1) y += gap;
      });
      this._feedbackHead = { x: p.x + pad, y: p.y + 26, w: p.w - pad * 2 };
      this._feedbackDone = { x: p.x + pad, y: doneTop, w: p.w - pad * 2, h: doneH };
      this._feedbackClose = { x: p.x + p.w - 46, y: p.y + 12, w: 30, h: 30 };
    } else {
      const compact = h < 560;
      const rail = compact ? 214 : 286;
      const pad = compact ? 20 : 34;
      const headH = compact ? 76 : 152;
      const doneH = compact ? 30 : 44;
      const doneTop = compact ? p.y + 16 : p.y + p.h - doneH - 20;
      const labelH = compact ? 18 : 24;
      const space = (compact ? p.y + p.h - 16 : doneTop) - (p.y + headH) - 12;
      const rowH = Math.max(compact ? 22 : 26, Math.min(48,
        Math.floor((space - labelCount * labelH - 30) / rowCount)));
      const base = rowCount * rowH + labelCount * labelH;
      const gap = Math.max(4, (space - base) / Math.max(1, labelCount - 1));
      let y = p.y + headH;
      groups.forEach((g, gi) => {
        labels.push({ label: g.label, y: y + (compact ? 9 : 13), x: p.x + rail + pad, w: p.w - rail - pad * 2 });
        y += labelH;
        for (const key of g.keys) { rows.push({ key, x: p.x + rail + pad, y, w: p.w - rail - pad * 2, h: rowH }); y += rowH; }
        if (gi < groups.length - 1) y += gap;
      });
      this._feedbackHead = { x: p.x + pad, y: p.y + (compact ? 24 : 38), w: rail - pad * 2 };
      this._feedbackDone = compact
        ? { x: p.x + p.w - 152, y: p.y + 16, w: 96, h: doneH }
        : { x: p.x + p.w - pad - 152, y: doneTop, w: 152, h: doneH };
      this._feedbackClose = { x: p.x + p.w - 46, y: p.y + 16, w: 30, h: 30 };
    }
    this._feedbackRows = rows;
    this._feedbackGroups = labels;
  }

  
  _paperSheet(ctx, p, w, h) {
    ctx.save();
    ctx.fillStyle = tokAlpha(C.inkWash, 0.94);
    ctx.fillRect(0, 0, w, h);
    const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.75);
    g.addColorStop(0, tokAlpha(C.ink, 0));
    g.addColorStop(1, tokAlpha(C.inkWash, 0.72));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    PaperCard(ctx, p, { cut: 12, nails: true, innerLine: true, fill: C.paper });
    brassTicks(ctx, p.x + 20, p.y + p.h - 10, p.w - 40, Math.max(6, Math.min(14, Math.floor(p.w / 46))), {
      dir: 'up', len: 3, alpha: 0.48,
    });
    ctx.restore();
  }

  _paperCloseX(ctx, c) {
    ctx.save();
    ctx.fillStyle = tokAlpha(C.paperHi, 0.7);
    ctx.beginPath();
    ctx.arc(c.x + c.w / 2, c.y + c.h / 2, Math.min(c.w, c.h) / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = tokAlpha(C.paperShadow, 0.9);
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.strokeStyle = C.paperInk;
    ctx.lineWidth = 1.5;
    const k = c.w * 0.24;
    ctx.beginPath();
    ctx.moveTo(c.x + c.w / 2 - k, c.y + c.h / 2 - k);
    ctx.lineTo(c.x + c.w / 2 + k, c.y + c.h / 2 + k);
    ctx.moveTo(c.x + c.w / 2 + k, c.y + c.h / 2 - k);
    ctx.lineTo(c.x + c.w / 2 - k, c.y + c.h / 2 + k);
    ctx.stroke();
    ctx.restore();
  }

  _paperRule(ctx, x, y, w, a = 0.4) {
    ctx.save();
    ctx.fillStyle = tokAlpha(C.paperShadow, a);
    ctx.fillRect(Math.round(x), Math.round(y), Math.max(0, w), 1);
    ctx.restore();
  }

  _renderFeedback(ctx) {
    const T = theme();
    const w = this.w, h = this.h;
    this._feedbackLayout();
    const p = this._settingsPanel;
    const head = this._feedbackHead;
    const s = this.settings;
    this._paperSheet(ctx, p, w, h);
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = tokAlpha(C.cinnabarDim, 0.92);
    ctx.font = `bold 10px ${T.font}`;
    this._tracked(ctx, '舱 内  ·  打 击 反 馈', head.x, head.y + 12, 2.2);
    ctx.fillStyle = C.paperInk;
    ctx.font = `bold ${this._portrait ? 30 : (this.h < 560 ? 24 : 34)}px ${T.font}`;
    _snapText(ctx, '战斗反馈', head.x, head.y + (this._portrait ? 52 : (this.h < 560 ? 46 : 54)));
    ctx.fillStyle = C.paperInkSoft;
    ctx.font = `12px ${T.font}`;
    if (this._portrait || this.h >= 560) {
      const desc = this._portrait
        ? ['可关闭或减弱命中停顿、闪白、数字与震动。']
        : ['可关闭或减弱命中停顿、闪白、数字与震动。', '越克制越清楚；默认保持标准。'];
      desc.forEach((l, i) => _snapText(ctx, l, head.x, head.y + (this._portrait ? 76 : 80) + i * 17));
    }
    if (!this._portrait && this.h >= 560) {
      this._paperRule(ctx, head.x, head.y + 116, head.w, 0.42);
      ctx.fillStyle = tokAlpha(C.paperInkSoft, 0.78);
      ctx.font = `10px ${T.font}`;
      _snapText(ctx, '改动立即生效 · 记在这条船上', head.x, head.y + 138);
    }
    if (this._settingsRail) {
      const rx = p.x + this._settingsRail;
      ctx.fillStyle = tokAlpha(C.paperShadow, 0.55);
      ctx.fillRect(rx, p.y + 34, 1, p.h - 68);
    }
    const labels = {
      shake: '屏幕震动', hitstop: '命中停顿', flash: '命中闪白',
      dmgNum: '伤害数字', knock: '击退反馈', fx: '特效档位',
    };
    for (const g of this._feedbackGroups) {
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = tokAlpha(C.cinnabarDim, 0.85);
      ctx.font = `bold 10px ${T.font}`;
      this._tracked(ctx, g.label, g.x, g.y, 1.8);
      this._paperRule(ctx, g.x + 62, g.y - 3, g.w - 62, 0.36);
    }
    for (const r of this._feedbackRows) {
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillStyle = C.paperInk;
      ctx.font = `${this._portrait ? 14 : 13}px ${T.font}`;
      _snapText(ctx, labels[r.key] || r.key, r.x, r.y + r.h / 2);
      ctx.textAlign = 'right';
      const right = r.x + r.w;
      const val = s ? s.optionLabel(r.key) : '标准';
      const off = val === '关闭' || val === '精简';
      ctx.fillStyle = off ? C.paperInkSoft : C.cinnabarDim;
      ctx.font = `${this._portrait ? 13 : 12}px ${T.font}`;
      _snapText(ctx, val, right - 16, r.y + r.h / 2 + 1);
      const ax = right - 6, ay = r.y + r.h / 2;
      ctx.strokeStyle = tokAlpha(C.paperInk, 0.7);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(ax - 4, ay - 4); ctx.lineTo(ax, ay); ctx.lineTo(ax - 4, ay + 4);
      ctx.stroke();
      this._paperRule(ctx, r.x, r.y + r.h - 1, r.w, 0.24);
    }
    this._actionBtn(ctx, this._feedbackDone, '返回', 'primary', 13);
    this._paperCloseX(ctx, this._feedbackClose);
    ctx.restore();
  }

  _feedbackTap(x, y) {
    const s = this.settings;
    const hit = (b) => b && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
    if (hit(this._feedbackClose)) { this.showFeedback = false; this.showSettings = false; this._lastSfx = 'ui_cancel'; return null; }
    if (hit(this._feedbackDone)) { this.showFeedback = false; this._lastSfx = 'ui_confirm'; return null; }
    if (s) {
      for (const r of this._feedbackRows) {
        if (hit(r)) { s.cycleOption(r.key); this._lastSfx = 'ui_toggle'; return null; }
      }
    }
    const panel = this._settingsPanel;
    if (!panel || x < panel.x || x > panel.x + panel.w || y < panel.y || y > panel.y + panel.h) {
      this.showFeedback = false;
      this.showSettings = false;
      this._lastSfx = 'ui_cancel';
    }
    return null;
  }

  
  _renderSettings(ctx) {
    if (this.showFeedback) { this._renderFeedback(ctx); return; }
    const T = theme();
    const w = this.w, h = this.h;
    this._settingsLayout();
    const p = this._settingsPanel;
    const s = this.settings;
    const portrait = this._portrait;
    const shortPortrait = portrait && h < 700;
    this._paperSheet(ctx, p, w, h);
    ctx.save();

    const head = this._settingsHead;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = tokAlpha(C.cinnabarDim, 0.92);
    ctx.font = `bold 10px ${T.font}`;
    this._tracked(ctx, '舱 内  ·  偏 好', head.x, head.y + 12, 2.2);
    ctx.fillStyle = C.paperInk;
    ctx.font = `bold ${portrait ? 30 : (h < 560 ? 24 : 34)}px ${T.font}`;
    _snapText(ctx, '设置', head.x, head.y + (portrait ? (shortPortrait ? 44 : 52) : (h < 560 ? 46 : 54)));
    ctx.fillStyle = C.paperInkSoft;
    ctx.font = `12px ${T.font}`;
    const desc = portrait
      ? ['舵轮手感、舱灯与字色，拨正即生效。']
      : ['舵轮手感、舱灯与字色', '拨正即生效，记在这条船上。'];
    if ((portrait && !shortPortrait) || (!portrait && h >= 560)) {
      desc.forEach((l, i) => _snapText(ctx, l, head.x, head.y + (portrait ? 76 : 80) + i * 17));
    }
    if (!portrait && h >= 560) {
      this._paperRule(ctx, head.x, head.y + 116, head.w, 0.42);
      ctx.fillStyle = tokAlpha(C.paperInkSoft, 0.78);
      ctx.font = `10px ${T.font}`;
      _snapText(ctx, '航行途中也能回来拨正', head.x, head.y + 138);
    }

    if (this._settingsRail) {
      const rx = p.x + this._settingsRail;
      ctx.fillStyle = tokAlpha(C.paperShadow, 0.55);
      ctx.fillRect(rx, p.y + 34, 1, p.h - 68);
      
      if (h >= 560) {
        const gx = head.x + 2;
        const gy0 = head.y + 164;
        const gy1 = p.y + p.h - 54;
        ctx.fillStyle = tokAlpha(C.paperShadow, 0.7);
        ctx.fillRect(gx, gy0, 1, gy1 - gy0);
        for (let i = 0; i < 9; i++) {
          const ty = gy0 + (gy1 - gy0) * (i / 8);
          ctx.fillStyle = tokAlpha(C.paperInkSoft, i % 2 ? 0.32 : 0.52);
          ctx.fillRect(gx, ty, i % 2 ? 6 : 11, 1);
        }
        const markY = gy0 + (gy1 - gy0) * 0.64;
        ctx.fillStyle = C.cinnabar;
        ctx.beginPath(); ctx.arc(gx, markY, 2.0, 0, Math.PI * 2); ctx.fill();
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.fillStyle = tokAlpha(C.paperInkSoft, 0.72);
        ctx.font = `10px ${T.font}`;
        this._tracked(ctx, '深 度  ·  1 2 8  米', gx, gy1 + 16, 1.2);
      }
    }

    
    const values = {
      vibrate: s && s.vibrate ? '开' : '关',
      feedback: s && s.feedbackSummary ? s.feedbackSummary() : '标准',
      master: s && s.volumeLabel ? s.volumeLabel('master') : '高',
      music: s && s.volumeLabel ? s.volumeLabel('music') : '高',
      sfx: s && s.volumeLabel ? s.volumeLabel('sfx') : '高',
      quality: s ? s.qualityLabel() : '自动',
      reduceShake: s && s.reduceShake ? '开' : '关',
      reduceFx: s && s.reduceFx ? '开' : '关',
      colorblind: s && s.colorblind ? '开' : '关',
      text: s ? s.textLabel() : '标准',
      legal: '查看',
      guide: '查看',
    };
    const toggle = { vibrate: 1, reduceShake: 1, reduceFx: 1, colorblind: 1 };
    const volumeRow = { master: 1, music: 1, sfx: 1 };
    const labels = {
      vibrate: '震动反馈', feedback: '战斗反馈', master: '主音量', music: '音乐音量', sfx: '音效音量',
      quality: '画面质量', reduceShake: '减弱镜头震动', reduceFx: '减少动效',
      colorblind: '色弱模式', text: '字号',
      legal: '隐私政策 / 用户协议', guide: '新手引导 · 重看',
    };
    for (const g of this._settingsGroups) {
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = tokAlpha(C.cinnabarDim, 0.85);
      ctx.font = `bold 10px ${T.font}`;
      this._tracked(ctx, g.label, g.x, g.y, 1.8);
      this._paperRule(ctx, g.x + 62, g.y - 3, g.w - 62, 0.36);
    }
    for (const r of this._settingsRows) {
      const on = values[r.key] === '开';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillStyle = C.paperInk;
      ctx.font = `${portrait ? 14 : 13}px ${T.font}`;
      const right = r.x + r.w;
      const labelMax = right - r.x - (toggle[r.key] ? 86 : (volumeRow[r.key] ? 92 : 62));
      _snapText(ctx, labels[r.key] || r.key, r.x, r.y + r.h / 2, Math.max(40, labelMax));
      ctx.textAlign = 'right';
      if (toggle[r.key]) {
        const pillW = 38, pillH = 20;
        const px = right - pillW, py = r.y + r.h / 2 - pillH / 2;
        this._rrect(ctx, px, py, pillW, pillH, 2);
        ctx.fillStyle = on ? C.paperHi : C.paperDim;
        ctx.fill();
        this._rrect(ctx, px + 0.5, py + 0.5, pillW - 1, pillH - 1, 2);
        ctx.strokeStyle = on ? C.brassDim : tokAlpha(C.paperShadow, 0.9);
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = on ? C.cinnabar : C.paperShadow;
        ctx.fillRect(on ? px + pillW - 12 : px + 4, py + 5, 8, pillH - 10);
        ctx.fillStyle = on ? C.cinnabarDim : C.paperInkSoft;
        ctx.font = `11px ${T.font}`;
        _snapText(ctx, values[r.key], right - pillW - 8, r.y + r.h / 2 + 1);
      } else {
        if (volumeRow[r.key]) {
          
          const lv = s ? (s.data[r.key + 'Vol'] | 0) : 3;
          const tx = right - 56, ty = r.y + r.h / 2 + 6;
          for (let i = 0; i < 4; i++) {
            ctx.fillStyle = i < lv ? C.brassDim : tokAlpha(C.paperShadow, 0.6);
            ctx.fillRect(tx + i * 7, ty - (i + 1) * 2, 4, (i + 1) * 2);
          }
        }
        ctx.fillStyle = r.key === 'legal' ? C.paperInkSoft : C.cinnabarDim;
        ctx.font = `${r.key === 'legal' ? 12 : 13}px ${T.font}`;
        _snapText(ctx, values[r.key], right - 16, r.y + r.h / 2 + 1);
        const ax = right - 6, ay = r.y + r.h / 2;
        ctx.strokeStyle = tokAlpha(C.paperInk, 0.7);
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(ax - 4, ay - 4); ctx.lineTo(ax, ay); ctx.lineTo(ax - 4, ay + 4);
        ctx.stroke();
      }
      this._paperRule(ctx, r.x, r.y + r.h - 1, r.w, 0.24);
    }

    // 字体署名（MiSans 许可要求软件内注明「使用了 MiSans 字体」）
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = tokAlpha(C.paperInkSoft, 0.66);
    ctx.font = `9px ${NF.body}`;
    _snapText(ctx, '字体：使用了 MiSans 字体 · 霞鹜文楷（OFL 1.1）· Cinzel（OFL 1.1）', p.x + 20, p.y + p.h - 15, Math.max(120, p.w - 150));
    ctx.restore();
    this._actionBtn(ctx, this._settingsDone, '完成', 'primary', 13);
    this._paperCloseX(ctx, this._settingsClose);
    ctx.restore();
  }

  _settingsTap(x, y) {
    if (this.showFeedback) return this._feedbackTap(x, y);
    const s = this.settings;
    const close = this._settingsClose;
    const done = this._settingsDone;
    const panel = this._settingsPanel;
    const hit = (b) => hitBox(b, x, y, 0, 44);
    if (hit(close) || hit(done)) {
      this.showSettings = false;
      this.showFeedback = false;
      this._lastSfx = hit(done) ? 'ui_confirm' : 'ui_cancel';
      return null;
    }
    if (s) {
      for (const r of this._settingsRows) {
        if (hit(r)) {
          if (r.key === 'legal') { this._closeModals('showLegal'); this.showLegal = 'index'; this._lastSfx = 'ui_btn'; return null; }
          
          if (r.key === 'guide') { this._closeModals('showCodex'); this.showCodex = true; this.codexTab = 4; this._lastSfx = 'ui_btn'; return null; }
          if (r.key === 'feedback') { this.showFeedback = true; this._lastSfx = 'ui_btn'; return null; }
          if (r.key === 'text') s.cycleText();
          else if (r.key === 'quality') s.cycleQuality();
          else if (r.key === 'master' || r.key === 'music' || r.key === 'sfx') s.cycleVolume(r.key);
          else s.toggle(r.key);
          this._lastSfx = 'ui_toggle';
          return null;
        }
      }
    }
    if (!panel || x < panel.x || x > panel.x + panel.w || y < panel.y || y > panel.y + panel.h) {
      this.showSettings = false;
      this.showFeedback = false;
      this._lastSfx = 'ui_cancel';
    }
    return null;
  }
  _openLegalDoc(kind) {
    if (!LEGAL_DOCS[kind]) return;
    this._closeModals('showLegal');
    this.showLegal = kind;
    this.legalPage = 0;
    this._legalLines = [];
    this._legalKey = '';
  }

  _legalTap(x, y) {
    if (hitBox(this._legalClose, x, y, 0, 44)) {
      this.showLegal = null;
      return null;
    }
    if (this.showLegal === 'index') {
      for (const b of this._legalButtons) {
        if (hitBox(b, x, y, 0, 44)) {
          this._openLegalDoc(b.kind);
          return null;
        }
      }
      const p = this._legalPanel;
      if (!p || x < p.x || x > p.x + p.w || y < p.y || y > p.y + p.h) this.showLegal = null;
      return null;
    }
    for (const b of this._legalNav) {
      if (hitBox(b, x, y, 0, 44)) {
        const maxPage = Math.max(0, (this._legalPageCount || 1) - 1);
        this.legalPage = b.dir < 0
          ? Math.max(0, this.legalPage - 1)
          : Math.min(maxPage, this.legalPage + 1);
        return null;
      }
    }
    
    const c = this._legalContent;
    if (c && x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h) {
      const maxPage = Math.max(0, (this._legalPageCount || 1) - 1);
      this.legalPage = x > c.x + c.w / 2
        ? Math.min(maxPage, this.legalPage + 1)
        : Math.max(0, this.legalPage - 1);
    }
    return null;
  }

  
  _legalWrap(ctx, text, maxW, font, boldFont) {
    const isHead = (s) => /^(特别提示|附录|《[^》]+》|[一二三四五六七八九十]+、|\d+\.\d+\s)/.test(s);
    const out = [];
    for (const raw of String(text || '').split('\n')) {
      const t = raw.replace(/\s+$/, '');
      if (!t.trim()) { out.push({ text: '', head: false }); continue; }
      const head = isHead(t.trim());
      ctx.font = head ? boldFont : font;
      let line = '';
      for (const ch of t) {
        const test = line + ch;
        if (line && ctx.measureText(test).width > maxW) {
          out.push({ text: line, head });
          line = ch;
        } else {
          line = test;
        }
      }
      if (line) out.push({ text: line, head });
    }
    const res = [];
    for (const l of out) {
      if (!l.text && res.length && !res[res.length - 1].text) continue;
      res.push(l);
    }
    return res;
  }

  _renderLegal(ctx) {
    const T = theme();
    const w = this.w, h = this.h;
    ctx.save();
    ctx.fillStyle = T.scrim;
    ctx.fillRect(0, 0, w, h);

    if (this.showLegal === 'index') {
      const pw = Math.min(560, w - 40), ph = Math.min(304, h - 40);
      const px = (w - pw) / 2, py = (h - ph) / 2;
      const pad = 26;
      this._panel(ctx, px, py, pw, ph, 20);
      this._kicker(ctx, '条 文  ·  文 本', px + pad, py + 34, T.accentA(0.62));
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = T.ink;
      ctx.font = `bold 26px ${T.font}`;
      _snapText(ctx, '隐私与协议', px + pad, py + 68);
      ctx.fillStyle = T.dim;
      ctx.font = `10px ${T.font}`;
      _snapText(ctx, `版本 ${LEGAL_VERSION} · 生效 2026-12-03 · 文本已内置`, px + pad, py + 88);
      this._rule(ctx, px + pad, py + 104, pw - pad * 2, 0.18);

      const bw = pw - pad * 2, bh = 54, gap = 10;
      let by = py + 120;
      this._legalButtons = [];
      for (const doc of [
        { kind: 'privacy', title: '隐私政策', desc: '我们收集哪些信息、如何存储与删除' },
        { kind: 'terms', title: '用户协议', desc: '服务内容、行为规范与责任说明' },
      ]) {
        this._card(ctx, px + pad, by, bw, bh, { r: 10 });
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.fillStyle = T.inkSoft;
        ctx.font = `bold 14px ${T.font}`;
        _snapText(ctx, doc.title, px + pad + 16, by + 22);
        ctx.fillStyle = T.dim;
        ctx.font = `10px ${T.font}`;
        _snapText(ctx, doc.desc, px + pad + 16, by + 39);
        ctx.textAlign = 'right';
        ctx.fillStyle = T.accentA(0.9);
        ctx.font = `bold 11px ${T.font}`;
        _snapText(ctx, '查看 ›', px + pad + bw - 14, by + bh / 2 + 1);
        this._legalButtons.push({ kind: doc.kind, x: px + pad, y: by, w: bw, h: bh });
        by += bh + gap;
      }

      ctx.textAlign = 'center';
      ctx.fillStyle = T.faint;
      ctx.font = `10px ${T.font}`;
      _snapText(ctx, '文本已内置在游戏包内，无需联网', px + pw / 2, py + ph - 14);
      this._legalClose = { x: px + pw - 46, y: py + 14, w: 30, h: 30 };
      this._drawCloseX(ctx, this._legalClose, T);
      this._legalPanel = { x: px, y: py, w: pw, h: ph };
      this._legalNav = [];
      ctx.restore();
      return;
    }

    const doc = LEGAL_DOCS[this.showLegal];
    if (!doc) { ctx.restore(); return; }
    const pw = Math.min(760, w - 12), ph = h - 12;
    const px = (w - pw) / 2, py = (h - ph) / 2;
    this._panel(ctx, px, py, pw, ph, 18);

    ctx.textAlign = 'left';
    ctx.fillStyle = T.ink;
    ctx.font = `bold 17px ${T.font}`;
    _snapText(ctx, doc.title, px + 20, py + 30);
    ctx.textAlign = 'right';
    ctx.fillStyle = T.dim;
    ctx.font = `10px ${T.font}`;
    _snapText(ctx, `v1.0 · 游戏 v${LEGAL_VERSION}`, px + pw - 48, py + 29);

    const contentX = px + 20, contentY = py + 46;
    const contentW = pw - 40;
    const contentH = ph - 46 - 44;
    this._legalContent = { x: contentX, y: contentY, w: contentW, h: contentH };
    const fontSize = h < 430 ? 11 : 12;
    const lineH = h < 430 ? 16 : 18;
    const font = `${fontSize}px ${T.font}`;
    const boldFont = `bold ${fontSize}px ${T.font}`;
    const key = `${this.showLegal}|${contentW}|${fontSize}|${T.font}`;
    if (this._legalKey !== key) {
      ctx.font = font;
      this._legalLines = this._legalWrap(ctx, doc.text, contentW, font, boldFont);
      this._legalKey = key;
    }
    const lines = this._legalLines;
    const perPage = Math.max(1, Math.floor(contentH / lineH));
    const pages = Math.max(1, Math.ceil(lines.length / perPage));
    this._legalPageCount = pages;
    this.legalPage = Math.max(0, Math.min(this.legalPage, pages - 1));
    const start = this.legalPage * perPage;

    ctx.save();
    ctx.beginPath();
    ctx.rect(contentX - 2, contentY, contentW + 4, contentH);
    ctx.clip();
    ctx.textAlign = 'left';
    let ly = contentY + fontSize + 2;
    for (let i = start; i < Math.min(lines.length, start + perPage); i++) {
      const ln = lines[i];
      if (ln.text) {
        ctx.font = ln.head ? boldFont : font;
        ctx.fillStyle = ln.head ? T.ink : T.sub;
        _snapText(ctx, ln.text, contentX, ly);
      }
      ly += lineH;
    }
    ctx.restore();

    const navW = 86, navH = 28, navY = py + ph - navH - 8;
    const prev = { x: px + 16, y: navY, w: navW, h: navH, dir: -1 };
    const next = { x: px + pw - 16 - navW, y: navY, w: navW, h: navH, dir: 1 };
    this._legalNav = [prev, next];
    for (const b of this._legalNav) {
      const on = b.dir < 0 ? this.legalPage > 0 : this.legalPage < pages - 1;
      ctx.fillStyle = on ? T.row : T.lineA(0.12);
      this._roundRect(ctx, b.x, b.y, b.w, b.h, 7);
      ctx.fill();
      ctx.strokeStyle = on ? T.line : T.lineA(0.18);
      ctx.lineWidth = 1;
      this._roundRect(ctx, b.x, b.y, b.w, b.h, 7);
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.fillStyle = on ? T.inkSoft : T.faint;
      ctx.font = `bold 12px ${T.font}`;
      _snapText(ctx, b.dir < 0 ? '上一页' : '下一页', b.x + b.w / 2, b.y + 18);
    }
    ctx.textAlign = 'center';
    ctx.fillStyle = T.dim;
    ctx.font = `11px ${T.font}`;
    _snapText(ctx, `${this.legalPage + 1} / ${pages}`, px + pw / 2, navY + 18);

    this._legalClose = { x: px + pw - 36, y: py + 12, w: 22, h: 22 };
    this._drawCloseX(ctx, this._legalClose, T);
    ctx.restore();
  }

  _drawCloseX(ctx, c, T) {
    ctx.save();
    ctx.strokeStyle = T.lineA(0.35);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(c.x + c.w / 2, c.y + c.h / 2, Math.min(c.w, c.h) / 2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = T.dim;
    ctx.lineWidth = 1.4;
    const k = c.w * 0.26;
    ctx.beginPath();
    ctx.moveTo(c.x + c.w / 2 - k, c.y + c.h / 2 - k);
    ctx.lineTo(c.x + c.w / 2 + k, c.y + c.h / 2 + k);
    ctx.moveTo(c.x + c.w / 2 + k, c.y + c.h / 2 - k);
    ctx.lineTo(c.x + c.w / 2 - k, c.y + c.h / 2 + k);
    ctx.stroke();
    ctx.restore();
  }

  
  _clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  _rrect(ctx, x, y, w, h, r) {
    const rr = Math.max(0, Math.min(r, Math.min(w, h) / 2));
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  
  _tracked(ctx, text, x, y, track) {
    let cx = x;
    for (const ch of Array.from(String(text))) {
      ctx.fillText(ch, Math.round(cx), Math.round(y));
      cx += ctx.measureText(ch).width + track;
    }
    return cx - track - x;
  }

  _trackedWidth(ctx, text, track) {
    let wd = 0;
    for (const ch of Array.from(String(text))) wd += ctx.measureText(ch).width + track;
    return Math.max(0, wd - track);
  }

  _kicker(ctx, text, x, y, color) {
    const T = theme();
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = `10px ${T.font}`;
    ctx.fillStyle = color || T.accentA(0.72);
    this._tracked(ctx, text, x, y, 2.2);
    ctx.restore();
  }

  _fitText(ctx, text, maxW) {
    const s = String(text || '');
    if (ctx.measureText(s).width <= maxW) return s;
    let t = s;
    while (t.length > 1 && ctx.measureText(t + '…').width > maxW) t = t.slice(0, -1);
    return t + '…';
  }

  _wrap(ctx, text, maxW, maxLines = 2) {
    const lines = [];
    let cur = '';
    for (const ch of Array.from(String(text || ''))) {
      if (cur && ctx.measureText(cur + ch).width > maxW) {
        lines.push(cur);
        cur = ch;
        if (lines.length >= maxLines) break;
      } else cur += ch;
    }
    if (lines.length < maxLines && cur) lines.push(cur);
    return lines;
  }

  
  _panel(ctx, x, y, w, h, r = 18) {
    // 长夜灯下：无切角、无描边、无硬边 —— 深潭雾面（上浅入夜）+ 一道渐隐暖色顶灯线
    ctx.save();
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, tokAlpha(C.ink2, 0.96));
    g.addColorStop(0.5, tokAlpha(C.ink, 0.94));
    g.addColorStop(1, tokAlpha(C.inkWash, 0.96));
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
    const tg = ctx.createLinearGradient(x, 0, x + w, 0);
    tg.addColorStop(0, tokAlpha(C.brass, 0));
    tg.addColorStop(0.22, tokAlpha(C.brass, 0.42));
    tg.addColorStop(0.78, tokAlpha(C.brass, 0.42));
    tg.addColorStop(1, tokAlpha(C.brass, 0));
    ctx.fillStyle = tg;
    ctx.fillRect(x, y, w, 1);
    ctx.restore();
  }

  _dpr() {
    if (this._matDpr) return this._matDpr;
    let d = 1;
    try { const s = tt.getSystemInfoSync(); if (s && s.pixelRatio) d = s.pixelRatio; } catch (e) {  }
    if (d === 1) { try { if (typeof devicePixelRatio !== 'undefined') d = devicePixelRatio || 1; } catch (e) {  } }
    this._matDpr = Math.max(1, Math.min(2, d));
    return this._matDpr;
  }

  
  
  _iconSprite(img, w, h, color) {
    if (!img) return null;
    const cw = Math.max(1, Math.round(w)), ch = Math.max(1, Math.round(h));
    if (!this._iconCache) this._iconCache = new WeakMap();
    let m = this._iconCache.get(img);
    if (!m) { m = new Map(); this._iconCache.set(img, m); }
    const key = `${cw}x${ch}|${color}`;
    let c = m.get(key);
    if (c) return c;
    c = _mkCanvas(cw, ch);
    if (!c) return null;
    const g = c.getContext('2d');
    if (!g) return null;
    g.clearRect(0, 0, cw, ch);
    g.drawImage(img, 0, 0, cw, ch);
    g.globalCompositeOperation = 'source-atop';
    g.globalAlpha = 0.82;
    g.fillStyle = color;
    g.fillRect(0, 0, cw, ch);
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
    if (m.size > 48) m.clear();
    m.set(key, c);
    return c;
  }

  
  _warmP20(groups) {
    if (!this.images || !this.images.ensureP20Group) return;
    try { this.images.ensureP20Group(groups); } catch (e) {  }
  }

  _atlasDraw(ctx, id, x, y, w, h, opts = {}) {
    const atlas = this.images && this.images.p20;
    if (!atlas || typeof atlas.drawFrame !== 'function') return false;
    try { return atlas.drawFrame(ctx, id, x, y, w, h, opts); } catch (e) { return false; }
  }

  _p20Icon(ctx, category, key, x, y, w, h, opts = {}) {
    return this._atlasDraw(ctx, `p20icons/${category}/${key}`, x, y, w, h, opts);
  }

  
  _codexCard(ctx, r, opts = {}) {
    const rarity = CARD_RARITY[opts.rarity] ? opts.rarity : 'common';
    const rr = CARD_RARITY[rarity];
    // 长夜灯下 · 图鉴条目：无框、无切角、无羊皮纸；一条稀有度灯线 + 渐隐底线
    ctx.save();
    if (opts.alpha != null) ctx.globalAlpha *= opts.alpha;
    ctx.fillStyle = opts.disabled ? tokAlpha(C.paperDim, 0.55)
      : opts.pressed ? tokAlpha(C.tide, 0.62)
        : opts.active ? tokAlpha(C.tide, 0.74) : tokAlpha(C.ink2, 0.42);
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.fillStyle = tokAlpha(rr.edge, rarity === 'common' ? 0.5 : 0.9);
    ctx.fillRect(r.x, r.y + 4, Math.max(1.5, r.h * 0.055), Math.max(4, r.h - 8));
    const lg = ctx.createLinearGradient(r.x, 0, r.x + r.w, 0);
    lg.addColorStop(0, tokAlpha(rr.edge, opts.active ? 0.5 : 0.26));
    lg.addColorStop(0.65, tokAlpha(rr.edge, 0.10));
    lg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = lg;
    ctx.fillRect(r.x, r.y + r.h - 1, r.w, 1);
    ctx.restore();
    if (opts.showRarity !== false && r.h >= 30 && r.w >= 96) {
      ctx.save();
      const right = r.x + r.w - 7;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = rr.tone;
      ctx.font = `bold 8px ${FONT.body}`;
      const labelW = ctx.measureText(rr.label).width;
      const py = r.y + 8;
      if (r.h >= 34 && r.w >= 120) ctx.fillText(rr.label, right - rr.pips * 5, py);
      for (let i = 0; i < rr.pips; i++) {
        const px = right - i * 5 - 2;
        ctx.beginPath();
        ctx.moveTo(px, py - 4.2); ctx.lineTo(px + 1.8, py - 2.2); ctx.lineTo(px, py - 0.2); ctx.lineTo(px - 1.8, py - 2.2);
        ctx.closePath();
        ctx.fill();
      }
      void labelW;
      ctx.restore();
    }
  }

  _card(ctx, x, y, w, h, opts = {}) {
    drawCard(ctx, x, y, w, h, opts);
  }

  
  _glassTile(ctx, x, y, w, h, opts = {}) {
    drawCard(ctx, x, y, w, h, opts);
  }

  _rule(ctx, x, y, w, alpha = 0.16) {
    drawDivider(ctx, x, y, w, alpha);
  }

  _glyph(ctx, id, cx, cy, s, color, lw = 1.3) {
    const h = s / 2;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = lw;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (id === 'start') {
      ctx.beginPath(); ctx.arc(cx, cy, h * 0.92, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx, cy - h * 0.56); ctx.lineTo(cx + h * 0.30, cy);
      ctx.lineTo(cx, cy + h * 0.56); ctx.lineTo(cx - h * 0.30, cy);
      ctx.closePath(); ctx.stroke();
    } else if (id === 'lobby') {
      ctx.beginPath(); ctx.arc(cx - h * 0.52, cy + h * 0.32, h * 0.27, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx + h * 0.52, cy - h * 0.32, h * 0.27, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - h * 0.28, cy + h * 0.18); ctx.lineTo(cx + h * 0.28, cy - h * 0.18); ctx.stroke();
    } else if (id === 'codex') {
      ctx.beginPath();
      ctx.moveTo(cx - h * 0.8, cy - h * 0.5);
      ctx.quadraticCurveTo(cx - h * 0.22, cy - h * 0.72, cx, cy - h * 0.34);
      ctx.quadraticCurveTo(cx + h * 0.22, cy - h * 0.72, cx + h * 0.8, cy - h * 0.5);
      ctx.lineTo(cx + h * 0.8, cy + h * 0.48);
      ctx.quadraticCurveTo(cx + h * 0.22, cy + h * 0.28, cx, cy + h * 0.54);
      ctx.quadraticCurveTo(cx - h * 0.22, cy + h * 0.28, cx - h * 0.8, cy + h * 0.48);
      ctx.closePath(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx, cy - h * 0.34); ctx.lineTo(cx, cy + h * 0.54); ctx.stroke();
    } else if (id === 'shipyard') {
      ctx.beginPath(); ctx.arc(cx, cy - h * 0.6, h * 0.15, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx, cy - h * 0.44); ctx.lineTo(cx, cy + h * 0.6); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - h * 0.34, cy - h * 0.18); ctx.lineTo(cx + h * 0.34, cy - h * 0.18); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - h * 0.58, cy + h * 0.18);
      ctx.quadraticCurveTo(cx - h * 0.46, cy + h * 0.64, cx, cy + h * 0.64);
      ctx.quadraticCurveTo(cx + h * 0.46, cy + h * 0.64, cx + h * 0.58, cy + h * 0.18);
      ctx.stroke();
    } else if (id === 'today') {
      ctx.beginPath(); ctx.arc(cx, cy, h * 0.5, 0, Math.PI * 2); ctx.stroke();
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2 + Math.PI / 4;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * h * 0.68, cy + Math.sin(a) * h * 0.68);
        ctx.lineTo(cx + Math.cos(a) * h * 0.92, cy + Math.sin(a) * h * 0.92);
        ctx.stroke();
      }
    } else if (id === 'daily') {
      
      ctx.beginPath(); ctx.arc(cx, cy, h * 0.66, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - h * 0.30, cy + h * 0.02);
      ctx.lineTo(cx - h * 0.06, cy + h * 0.26);
      ctx.lineTo(cx + h * 0.34, cy - h * 0.24);
      ctx.stroke();
    } else if (id === 'help') {
      ctx.beginPath(); ctx.arc(cx, cy, h * 0.68, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy - h * 0.14, h * 0.20, Math.PI * 1.05, Math.PI * 2.35); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx, cy + h * 0.06); ctx.lineTo(cx, cy + h * 0.24); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy + h * 0.44, h * 0.05, 0, Math.PI * 2); ctx.fill();
    } else if (id === 'settings') {
      ctx.beginPath(); ctx.arc(cx, cy, h * 0.30, 0, Math.PI * 2); ctx.stroke();
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * h * 0.52, cy + Math.sin(a) * h * 0.52);
        ctx.lineTo(cx + Math.cos(a) * h * 0.84, cy + Math.sin(a) * h * 0.84);
        ctx.stroke();
      }
    } else if (id === 'continue') {
      ctx.beginPath();
      ctx.moveTo(cx - h * 0.32, cy - h * 0.5);
      ctx.lineTo(cx + h * 0.52, cy);
      ctx.lineTo(cx - h * 0.32, cy + h * 0.5);
      ctx.closePath(); ctx.stroke();
    } else if (id === 'relic') {
      ctx.beginPath();
      ctx.moveTo(cx, cy - h * 0.72); ctx.lineTo(cx + h * 0.56, cy);
      ctx.lineTo(cx, cy + h * 0.72); ctx.lineTo(cx - h * 0.56, cy);
      ctx.closePath(); ctx.stroke();
    }
    ctx.restore();
  }

  
  _typeGlyph(ctx, kind, cx, cy, s, color, lw = 1.1) {
    const h = s / 2;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = lw;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (kind === 'weapon') {
      
      ctx.beginPath();
      ctx.moveTo(cx - h * 0.58, cy + h * 0.38);
      ctx.lineTo(cx + h * 0.42, cy - h * 0.38);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx + h * 0.22, cy - h * 0.56);
      ctx.lineTo(cx + h * 0.64, cy - h * 0.44);
      ctx.lineTo(cx + h * 0.48, cy - h * 0.04);
      ctx.closePath(); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - h * 0.46, cy + h * 0.14);
      ctx.lineTo(cx - h * 0.16, cy + h * 0.50);
      ctx.stroke();
    } else if (kind === 'passive') {
      
      ctx.beginPath();
      ctx.moveTo(cx, cy - h * 0.62);
      ctx.lineTo(cx + h * 0.50, cy - h * 0.34);
      ctx.lineTo(cx + h * 0.42, cy + h * 0.16);
      ctx.quadraticCurveTo(cx + h * 0.22, cy + h * 0.50, cx, cy + h * 0.62);
      ctx.quadraticCurveTo(cx - h * 0.22, cy + h * 0.50, cx - h * 0.42, cy + h * 0.16);
      ctx.lineTo(cx - h * 0.50, cy - h * 0.34);
      ctx.closePath(); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx, cy - h * 0.32); ctx.lineTo(cx, cy + h * 0.28);
      ctx.stroke();
    } else {
      
      ctx.beginPath();
      ctx.moveTo(cx, cy - h * 0.68);
      ctx.lineTo(cx + h * 0.22, cy - h * 0.22);
      ctx.lineTo(cx + h * 0.68, cy);
      ctx.lineTo(cx + h * 0.22, cy + h * 0.22);
      ctx.lineTo(cx, cy + h * 0.68);
      ctx.lineTo(cx - h * 0.22, cy + h * 0.22);
      ctx.lineTo(cx - h * 0.68, cy);
      ctx.lineTo(cx - h * 0.22, cy - h * 0.22);
      ctx.closePath(); ctx.stroke();
    }
    ctx.restore();
  }

  
  _primaryPlate(ctx, b) {
    const press = this.pressed && this.pressed.id === b.id;
    PrimaryButton(ctx, b, {
      label: b.label,
      sub: b.sub,
      icon: 'anchor',
      state: press ? 'pressed' : 'default',
      labelSize: Math.max(17, Math.min(23, b.h * 0.34)),
      arrow: false,
    });
  }

  _actionBtn(ctx, b, label, style = 'ghost', size = 12) {
    const T = theme();
    drawButton(ctx, b, label, {
      style: style === 'primary' ? 'primary' : (style === 'danger' ? 'danger' : 'ghost'),
      size,
      pressed: !!(this.pressed && this.pressed.id === b.id),
      disabled: b && b.enabled === false,
      font: T.font,
    });
  }

  _entryRow(ctx, b) {
    const T = theme();
    const x = b.x, y = b.y, w = b.w, h = b.h;
    const press = this.pressed && this.pressed.id === b.id;
    const dim = !b.enabled;
    ctx.save();
    if (dim) ctx.globalAlpha = 0.55;
    if (press) {
      inkCut(ctx, { x: x - 6, y: y + 1, w: w + 12, h: h - 2 }, 6);
      ctx.fillStyle = tokAlpha(C.paperHi, 0.55);
      ctx.fill();
      ctx.fillStyle = C.cinnabar;
      ctx.fillRect(x - 6, y + 6, 2.5, h - 12);
    }
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = press ? C.cinnabar : C.paperInkSoft;
    ctx.font = `bold 10px ${T.font}`;
    _snapText(ctx, b.index === 0 ? '—' : String(b.index).padStart(2, '0'), x, y + h / 2 + 1);
    ctx.fillStyle = dim ? tokAlpha(C.paperInkSoft, 0.55) : C.paperInk;
    ctx.font = `bold ${h >= 44 ? 16 : 13}px ${T.font}`;
    const noteW = b.note ? Math.min(w * 0.45, Math.max(64, h >= 44 ? 120 : 90)) : 0;
    _snapText(ctx, b.label, x + 28, y + h / 2 + 1, w - 28 - noteW - 16);
    if (b.note) {
      ctx.textAlign = 'right';
      ctx.fillStyle = C.paperInkSoft;
      ctx.font = `${h >= 44 ? 11 : 10}px ${T.font}`;
      _snapText(ctx, b.note, x + w - (dim ? 4 : 20), y + h / 2 + 1, noteW);
    }
    if (!dim) {
      const ax = x + w - 8, ay = y + h / 2;
      ctx.strokeStyle = tokAlpha(C.paperInk, 0.78);
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(ax - 4, ay - 4); ctx.lineTo(ax, ay); ctx.lineTo(ax - 4, ay + 4);
      ctx.stroke();
    }
    ctx.strokeStyle = tokAlpha(C.paperShadow, press ? 0.1 : 0.65);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + 28, Math.round(y + h - 1) + 0.5);
    ctx.lineTo(x + w, Math.round(y + h - 1) + 0.5);
    ctx.stroke();
    ctx.restore();
  }

  _utilRow(ctx, b) {
    const T = theme();
    const press = this.pressed && this.pressed.id === b.id;
    const narrow = b.w < 74;
    const fs = narrow ? 11 : 12;
    const tx = b.x + (narrow ? 20 : 22);
    const cy = b.y + b.h / 2;
    
    const onPaper = !!this._portrait;
    const ink = onPaper ? C.paperInk : C.bone;
    const dim = onPaper ? C.paperInkSoft : C.boneDim;
    ctx.save();
    if (press) ctx.globalAlpha = 0.72;
    inkGlyph(ctx, b.id, b.x + 8, cy, 13, press ? C.cinnabar : (onPaper ? C.paperInk : C.brass), 1.2);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = press ? C.cinnabar : dim;
    let label = b.label;
    let claimable = false;
    if (b.id === 'daily' && this.daily) {
      try {
        const s = this.daily.summary();
        label = `今日 ${s.done}/${s.total}`;
        claimable = !!s.claimable;
      } catch (e) {  }
    }
    ctx.font = `${fs}px ${T.font}`;
    _snapText(ctx, label, tx, cy + 1, b.x + b.w - tx - 4);
    if (claimable) {
      ctx.fillStyle = onPaper ? C.cinnabar : C.brassHi;
      ctx.beginPath();
      ctx.arc(b.x + b.w - 6, cy, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  
  _modeIcon(ctx, id, cx, cy, s, color = ICON_INK) {
    const key = String(id || '').indexOf('challenge:') === 0 ? String(id).slice(10) : (id === 'solo' ? 'story' : id);
    if (this._p20Icon(ctx, 'modes', key, cx - s / 2, cy - s / 2, s, s)) return;
    const h = s / 2;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 1.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (id === 'coop') {
      ctx.beginPath(); ctx.arc(cx - h * 0.34, cy + h * 0.1, h * 0.34, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx + h * 0.34, cy - h * 0.1, h * 0.34, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - h * 0.06, cy); ctx.lineTo(cx + h * 0.06, cy); ctx.stroke();
    } else if (id === 'endless') {
      ctx.beginPath();
      ctx.moveTo(cx - h * 0.7, cy);
      ctx.quadraticCurveTo(cx - h * 0.35, cy - h * 0.7, cx, cy);
      ctx.quadraticCurveTo(cx + h * 0.35, cy + h * 0.7, cx + h * 0.7, cy);
      ctx.stroke();
    } else if (id === 'boss_rush') {
      
      ctx.beginPath();
      ctx.moveTo(cx - h * 0.62, cy + h * 0.42);
      ctx.lineTo(cx - h * 0.72, cy - h * 0.34);
      ctx.lineTo(cx - h * 0.28, cy - h * 0.02);
      ctx.lineTo(cx, cy - h * 0.56);
      ctx.lineTo(cx + h * 0.28, cy - h * 0.02);
      ctx.lineTo(cx + h * 0.72, cy - h * 0.34);
      ctx.lineTo(cx + h * 0.62, cy + h * 0.42);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - h * 0.56, cy + h * 0.62); ctx.lineTo(cx + h * 0.56, cy + h * 0.62); ctx.stroke();
    } else if (id === 'daily_tide') {
      
      ctx.beginPath(); ctx.arc(cx, cy - h * 0.18, h * 0.34, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - h * 0.72, cy + h * 0.48);
      ctx.quadraticCurveTo(cx - h * 0.38, cy + h * 0.18, cx, cy + h * 0.44);
      ctx.quadraticCurveTo(cx + h * 0.38, cy + h * 0.7, cx + h * 0.72, cy + h * 0.34);
      ctx.stroke();
    } else if (id === 'challenge' || id === 'no_supply' || id === 'glass' || String(id).indexOf('challenge') === 0) {
      ctx.beginPath(); ctx.moveTo(cx - h * 0.45, cy + h * 0.6); ctx.lineTo(cx - h * 0.45, cy - h * 0.6); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - h * 0.45, cy - h * 0.55); ctx.lineTo(cx + h * 0.55, cy - h * 0.28); ctx.lineTo(cx - h * 0.45, cy); ctx.closePath(); ctx.fill();
    } else {
      
      ctx.beginPath(); ctx.arc(cx, cy, h * 0.68, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx, cy - h * 0.46); ctx.lineTo(cx + h * 0.22, cy + h * 0.26);
      ctx.lineTo(cx, cy + h * 0.12); ctx.lineTo(cx - h * 0.22, cy + h * 0.26);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

  
  _chip(ctx, c) {
    const T = theme();
    const isMode = c.id === 'mode';
    const item = isMode ? this._modeItem() : this.ships[this.selectedShip];
    const press = this.pressed && this.pressed.id === c.id;
    const x = c.x, y = c.y + (press ? 1 : 0), w = c.w, h = c.h;
    ctx.save();
    inkCut(ctx, { x, y, w, h }, 6);
    ctx.fillStyle = press ? C.paperHi : tokAlpha(C.paperHi, 0.42);
    ctx.fill();
    ctx.strokeStyle = press ? C.cinnabar : tokAlpha(C.paperInkSoft, 0.62);
    ctx.lineWidth = press ? 1.6 : 1;
    ctx.stroke();
    if (press) {
      ctx.fillStyle = C.cinnabar;
      ctx.fillRect(x + 1.5, y + 8, 2.5, h - 16);
    }
    inkNail(ctx, x + 10, y + 10, 1.9);
    let tx = x + 20;
    if (isMode) {
      const sz = Math.min(22, h - 16);
      this._modeIcon(ctx, item.id, tx + sz / 2, y + h / 2, sz, press ? C.cinnabar : C.paperInk);
      tx += sz + 8;
    } else {
      const img = item.art && this.images && this.images.get(item.art);
      if (img) {
        const sz = Math.min(22, h - 14);
        const sprite = this._iconSprite(img, sz, sz, C.paperInk);
        if (sprite) {
          ctx.save();
          ctx.globalAlpha = 0.78;
          ctx.drawImage(sprite, tx, y + (h - sz) / 2, sz, sz);
          ctx.restore();
          tx += sz + 8;
        }
      }
    }
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = C.paperInkSoft;
    ctx.font = `10px ${T.font}`;
    let kick = isMode ? '模式' : '船型';
    if (isMode && item && item.id === 'daily_tide') {
      const info = this._modeDailyInfo();
      if (info) kick = `${info.challenged ? '已挑战' : '未挑战'} · ${info.seed}`;
    } else if (isMode && item && item.id === 'boss_rush') {
      kick = '试炼 · 五王连战';
    }
    if (isMode && item && p18BadgeActive() && P18_NEW.modes.includes(item.id)) kick = `新 · ${kick}`;
    _snapText(ctx, kick, tx, y + h * 0.30, w - (tx - x) - 20);
    ctx.fillStyle = C.paperInk;
    ctx.font = `bold ${h >= 42 ? 15 : 13}px ${T.font}`;
    _snapText(ctx, item.name, tx, y + h * 0.68, w - (tx - x) - 22);
    const ax = x + w - 14, ay = y + h / 2;
    ctx.strokeStyle = tokAlpha(C.paperInk, 0.78);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(ax - 4, ay - 4); ctx.lineTo(ax, ay); ctx.lineTo(ax - 4, ay + 4);
    ctx.stroke();
    ctx.restore();
  }

  
  _renderDeckHead(ctx, d) {
    const T = theme();
    const shipInfo = this.ships && this.ships[this.selectedShip];
    const box = d.compact ? 34 : 38;
    const sx = d.x + d.pad - 2, sy = d.y + d.pad - 2;
    if (shipInfo) {
      try {
        this._drawShipStage(ctx, shipInfo, this._shipStage ? this._shipStage() : 1,
          { x: sx, y: sy, w: box, h: box }, { alpha: 0.98 });
      } catch (e) {  }
    }
    const tx = d.x + d.pad + box + 8;
    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = C.paperInkSoft;
    ctx.font = `bold ${d.compact ? 10 : 11}px ${T.font}`;
    _snapText(ctx, d.caption || '航海手记', tx, d.y + d.pad + (d.caption ? 8 : 10), d.x + d.w - d.pad - 32 - tx);
    ctx.strokeStyle = tokAlpha(C.paperShadow, 0.72);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(d.x + d.pad, Math.round(d.y + d.pad + box - 2) + 0.5);
    ctx.lineTo(d.x + d.w - d.pad - 30, Math.round(d.y + d.pad + box - 2) + 0.5);
    ctx.stroke();
    ctx.restore();
    inkSeal(ctx, d.x + d.w - d.pad - 8, d.y + d.pad + 12, d.compact ? 20 : 24, '记', { alpha: 0.9 });
  }

  _renderDeck(ctx) {
    const d = this._deck;
    if (!d) return;
    if (d.float) { this._floatingDeck(ctx, d); return; }
    PaperCard(ctx, d, { cut: 12, nails: true, innerLine: true, fill: C.paper });
    inkRope(ctx, d.x + 28, d.y, d.x + Math.min(120, d.w * 0.42), d.y, { width: 3, alpha: 0.85 });
    this._renderDeckHead(ctx, d);
  }

  _floatingDeck(ctx, d) {
    PaperCard(ctx, d, { cut: 12, nails: true, innerLine: true, fill: C.paper });
    inkRope(ctx, d.x + 26, d.y, d.x + Math.min(104, d.w * 0.38), d.y, { width: 3, alpha: 0.85 });
    this._renderDeckHead(ctx, d);
  }

  _renderTitle(ctx) {
    const T = theme();
    const tp = this._titlePos;
    if (!tp) return;
    const { x, y, size, compact } = tp;
    
    const tx = Math.max(12, x);
    const topY = Math.max(0, y - size - (compact ? 46 : 60));
    const scrimW = Math.min(this.w, Math.max(compact ? 240 : 360, size * 6.4));
    const scrim = ctx.createLinearGradient(0, topY, scrimW, topY);
    scrim.addColorStop(0, 'rgba(2,9,13,0.78)');
    scrim.addColorStop(0.58, 'rgba(2,9,13,0.42)');
    scrim.addColorStop(1, 'rgba(2,9,13,0)');
    ctx.save();
    ctx.fillStyle = scrim;
    ctx.fillRect(0, topY, scrimW, size + (compact ? 92 : 118));
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = `bold 10px ${T.font}`;
    ctx.fillStyle = tokAlpha(C.brassHi, 0.86);
    this._tracked(ctx, '墨 海 手 记 · 第 二 章', tx, y - size - (compact ? 12 : 16), 2.0);
    ctx.font = `bold ${size}px ${T.font}`;
    ctx.fillStyle = 'rgba(0,4,8,0.9)';
    _snapText(ctx, '怒潮孤帆', tx + 2.5, y + 3.5);
    ctx.fillStyle = C.bone;
    _snapText(ctx, '怒潮孤帆', tx, y);
    const sealS = compact ? 26 : 34;
    inkSeal(ctx, tx + size * 4 + (compact ? 12 : 18), y - size * (compact ? 0.56 : 0.6), sealS, '怒潮', { alpha: 0.92 });
    ctx.fillStyle = C.boneDim;
    ctx.font = `${compact ? 12 : 14}px ${T.font}`;
    _snapText(ctx, '三分钟一潮 · 活着回港，才算赢', tx, y + (compact ? 22 : 29));
    ctx.strokeStyle = tokAlpha(C.brass, 0.78);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(tx, y + (compact ? 32 : 42) + 0.5);
    ctx.lineTo(tx + Math.min(size * 3.4, this.w - tx - 16), y + (compact ? 32 : 42) + 0.5);
    ctx.stroke();
    ctx.fillStyle = C.cinnabar;
    ctx.fillRect(tx, y + (compact ? 30 : 40), 3, 3);
    ctx.restore();
  }

  _renderChips(ctx) {
    for (const c of this._chips) this._chip(ctx, c);
  }

  
  _masteryOf(shipId) {
    let xp = 0;
    try { if (this.archive && this.archive.masteryXp) xp = this.archive.masteryXp(shipId); } catch (e) { xp = 0; }
    return masteryState(shipId, xp);
  }

  
  
  _nextUnlockInfo() {
    const key = `${this.selectedShip}|${(this.archive && this.archive.data && this.archive.data.updatedAt) || 0}`;
    if (this._nextCache && this._nextCache.key === key && Date.now() - this._nextCache.at < 900) {
      return this._nextCache.info;
    }
    const info = this._computeNextUnlockInfo();
    this._nextCache = { key, at: Date.now(), info };
    return info;
  }

  _computeNextUnlockInfo() {
    try {
      const cur = this.currentShipId();
      const st = this._masteryOf(cur);
      if (!st.maxed) {
        return {
          text: `${st.name} Lv${st.level}→Lv${st.nextLevel} · ${st.xp}/${st.nextXp} 解锁「${st.nextName}」`,
          action: 'ship',
        };
      }
      let best = null;
      for (const s of this.ships) {
        const m = this._masteryOf(s.id);
        if (m.maxed) continue;
        if (!best || m.progress > best.progress) best = m;
      }
      if (best) return {
        text: `${best.name} Lv${best.level}→Lv${best.nextLevel} · ${best.xp}/${best.nextXp} 解锁「${best.nextName}」`,
        action: 'ship',
      };
      try {
        if (!this._worldSave) this._worldSave = new WorldSave();
        this._worldSave.reload();
        const rec = this._worldSave.recommended ? this._worldSave.recommended() : null;
        if (rec && rec.type === 'region' && rec.regionId) {
          const r = REGIONS[rec.regionId];
          const rst = this._worldSave.region(rec.regionId);
          if (r && rst && !rst.cleared) {
            return {
              text: `首通「${r.name}」解锁 ${r.blueprint ? r.blueprint.name : '图纸'}`,
              action: 'world',
            };
          }
        }
      } catch (e) {  }
      const got = (this.archive && this.archive.data && this.archive.data.ach) || {};
      const nextA = ACHIEVEMENTS.find((a) => !got[a.id]);
      if (nextA) return { text: `成就「${nextA.name}」· ${nextA.hint}`, action: 'ach' };
      
      try {
        const arcData = (this.archive && this.archive.data) || {};
        const mergedW = { ...(arcData.weapons || {}) };
        const mergedE = { ...(arcData.evolutions || {}) };
        const prog = progressOf({
          fish: arcData.fish || {}, bosses: arcData.bosses || {}, weapons: mergedW,
          evolutions: mergedE, items: arcData.items || {}, maps: arcData.maps || {},
        });
        if (prog && prog.total && prog.total.got < prog.total.total) {
          return { text: `图鉴收录 ${prog.total.got}/${prog.total.total} · 还差 ${prog.total.total - prog.total.got} 项`, action: 'codex' };
        }
      } catch (e2) {  }
      return { text: '满级船长 · 继续挑战五海怒潮与深海契约', action: 'world' };
    } catch (e) {  }
    return { text: '航海图鉴 · 收集鱼群与图纸', action: 'codex' };
  }

  _renderNextUnlock(ctx) {
    const r = this._nextRect;
    if (!r || !this._chips || this.showHelp || this.showLegal) return;
    const T = theme();
    const info = this._nextUnlockInfo();
    const h = r.h;
    
    PaperCard(ctx, { x: r.x, y: r.y, w: r.w, h }, {
      cut: 6, shadow: true, grainLines: 4, stains: 0, nails: false,
      fill: tokAlpha(C.paper, 0.94), stroke: tokAlpha(C.paperShadow, 0.95),
    });
    inkNail(ctx, r.x + 9, r.y + h / 2, 1.8);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = C.cinnabar;
    ctx.font = `bold ${h >= 28 ? 10 : 9}px ${T.font}`;
    _snapText(ctx, '下一步', r.x + 18, r.y + h / 2 + 1);
    const labelW = 36;
    ctx.fillStyle = C.paperInk;
    ctx.font = `${h >= 28 ? 10 : 9}px ${T.font}`;
    const maxW = r.w - 18 - labelW - 8;
    let txt = info.text;
    if (ctx.measureText(txt).width > maxW) {
      while (txt.length > 2 && ctx.measureText(`${txt}…`).width > maxW) txt = txt.slice(0, -1);
      txt = `${txt}…`;
    }
    _snapText(ctx, txt, r.x + 18 + labelW, r.y + h / 2 + 1);
  }

  _renderButtons(ctx) {
    for (const b of this.buttons) {
      if (b.kind === 'primary') this._primaryPlate(ctx, b);
      else if (b.kind === 'secondary') this._secondaryPlate(ctx, b);
      else if (b.kind === 'util') this._utilRow(ctx, b);
      else if (b.kind === 'link') this._linkRow(ctx, b);
      else this._entryRow(ctx, b);
    }
  }

  
  _secondaryPlate(ctx, b) {
    const press = this.pressed && this.pressed.id === b.id;
    SecondaryButton(ctx, b, {
      label: b.label, icon: b.icon, tone: 'paper', arrow: true,
      state: press ? 'pressed' : 'default',
      size: b.h >= 44 ? 14 : 13, iconSize: 18, cut: 6,
    });
  }

  
  _linkRow(ctx, b) {
    const T = theme();
    const press = this.pressed && this.pressed.id === b.id;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = press ? C.cinnabar : C.paperInkSoft;
    ctx.font = `${b.h >= 30 ? 13 : 12}px ${T.font}`;
    _snapText(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2 + 1);
    if (b.sep) {
      ctx.fillStyle = tokAlpha(C.paperInkSoft, 0.35);
      ctx.beginPath();
      ctx.arc(b.x + b.w - 1, b.y + b.h / 2, 1.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _renderFooter(ctx, seed) {
    const T = theme();
    ctx.save();
    
    if (this.saveNoticeText) {
      ctx.textAlign = 'left';
      ctx.fillStyle = C.cinnabar;
      ctx.font = `10px ${T.font}`;
      _snapText(ctx, this.saveNoticeText, 14, this.h - 10, Math.max(120, this.w - 190));
    }
    ctx.restore();
  }
  _renderHelp(ctx) {
    const T = theme();
    const w = this.w, h = this.h;
    const bossAt = Math.max(0, Math.floor(CONFIG.boss.at || 0));
    const bossMMSS = `${Math.floor(bossAt / 60)}:${String(bossAt % 60).padStart(2, '0')}`;
    const pw = Math.min(this._portrait ? w - 24 : 920, w - 24);
    const ph = Math.min(h - 28, this._portrait ? 580 : Math.min(560, h - 56));
    const p = { x: (w - pw) / 2, y: (h - ph) / 2, w: pw, h: ph };
    ctx.save();
    ctx.fillStyle = T.scrim;
    ctx.fillRect(0, 0, w, h);
    this._panel(ctx, p.x, p.y, p.w, p.h, 20);

    const pad = this._portrait ? 22 : 40;
    this._kicker(ctx, '航 海 须 知', p.x + pad, p.y + 34, T.accentA(0.64));
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = T.ink;
    ctx.font = `bold ${this._portrait ? 26 : 32}px ${T.font}`;
    _snapText(ctx, '玩法说明', p.x + pad, p.y + (this._portrait ? 68 : 74));
    ctx.fillStyle = T.dim;
    ctx.font = `11px ${T.font}`;
    _snapText(ctx, '拖动即摇杆 · 舷炮自动开火 · 撑到 2:50 撤离', p.x + pad, p.y + (this._portrait ? 90 : 100));

    const lines = [
      ['移动', '任意处拖动 = 虚拟摇杆'],
      ['开火', '舷侧火炮自动齐射'],
      ['冲刺', '右下「冲刺」· 0.28 秒免伤'],
      ['穿甲', '自动充能 · 满格沿船头射出'],
      ['升级', '三选一 · 单选一张强化'],
      ['进化', '主武器 + 同系被动 到火候（部分武器无进化线）'],
      ['大招', '1.2 秒无敌 · 冷却 30 秒'],
      ['联机', '主菜单「联机大厅」'],
      ['撤离', '2:50 撤离倒计时 10 秒'],
      ['巨兽', `${bossMMSS} 巨兽上涌 · 力竭斩杀`],
      ['借浪', '顺浪加成 · 满速自动跳浪'],
      ['鲨鱼', '红色落点圈 = 立刻驶离'],
      ['道具', '点血条下方槽位使用'],
      ['成长', '撤离带回遗物 · 船坞改造'],
      ['双人', '长按救援 3 秒 · 左右半屏各一套'],
      ['个人最佳', '每天同一种子 · 本机前五'],
    ];
    const twoCol = !this._portrait && (p.w >= 760 || h < 560);
    const colW = twoCol ? (p.w - pad * 2 - 40) / 2 : p.w - pad * 2;
    const rowsPerCol = Math.ceil(lines.length / (twoCol ? 2 : 1));
    const top = p.y + (this._portrait ? 118 : 132);
    const bottom = p.y + p.h - (this._portrait ? 40 : 36);
    const keyW = this._portrait ? 50 : 58;
    const valW = colW - keyW;
    const valSize = this._portrait ? 11 : 12;
    ctx.font = `${valSize}px ${T.font}`;
    const rowLines = lines.map(([k, v]) => this._wrap(ctx, v, valW, 2));
    const lineH = Math.max(14, valSize + 5);
    const cols = twoCol ? 2 : 1;
    const rowH = rowLines.map((ls) => ls.length * lineH);
    const colIdxs = [];
    for (let c = 0; c < cols; c++) {
      colIdxs.push(lines.map((_, i) => i).filter((i) => (cols === 1 ? true : (c === 0 ? i < rowsPerCol : i >= rowsPerCol))));
    }
    const colTotal = colIdxs.map((idx) => idx.reduce((n, i) => n + rowH[i], 0) + Math.max(0, idx.length - 1));
    const rawSpace = bottom - top;
    const gaps = colIdxs.map((idx, c) => Math.max(0, Math.min(8, Math.floor((rawSpace - colTotal[c]) / Math.max(1, idx.length - 1)))));
    const gap = Math.max(...gaps);
    const pos = new Array(lines.length);
    colIdxs.forEach((idx, c) => {
      const totalH = idx.reduce((n, i) => n + rowH[i], 0) + Math.max(0, idx.length - 1) * gap;
      let yy = top + Math.max(0, Math.floor((rawSpace - totalH) / 2));
      for (const i of idx) {
        pos[i] = yy;
        yy += rowH[i] + gap;
      }
    });
    lines.forEach(([k, v], i) => {
      const col = cols === 1 ? 0 : (i < rowsPerCol ? 0 : 1);
      const x = p.x + pad + col * (colW + 40);
      const y = pos[i];
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillStyle = E1.accent;
      ctx.font = `bold ${valSize}px ${T.font}`;
      _snapText(ctx, k, x, y + lineH / 2, keyW - 6);
      ctx.fillStyle = E1.inkSoft;
      ctx.font = `${valSize}px ${T.font}`;
      const ls = rowLines[i];
      for (let li = 0; li < ls.length; li++) {
        _snapText(ctx, ls[li], x + keyW, y + li * lineH + lineH / 2, valW);
      }
    });
    ctx.textAlign = 'center';
    ctx.fillStyle = T.faint;
    ctx.font = `10px ${T.font}`;
    _snapText(ctx, '点击任意位置关闭', p.x + p.w / 2, p.y + p.h - 12);
    const close = { x: p.x + p.w - 46, y: p.y + 12, w: 30, h: 30 };
    this._drawCloseX(ctx, close, T);
    ctx.restore();
  }

  
  _renderShipyard(ctx) {
    const T = theme();
    const w = this.w, h = this.h;
    const p = this._yardPanel;
    if (!p) return;
    ctx.save();
    ctx.fillStyle = T.scrim;
    ctx.fillRect(0, 0, w, h);
    this._panel(ctx, p.x, p.y, p.w, p.h, 20);
    const pad = this._portrait ? 20 : 30;

    if (this._portrait) {
      const ys = h < 700;
      if (!ys) this._kicker(ctx, '船 坞  ·  龙 骨', p.x + pad, p.y + 22, T.accentA(0.78));
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = T.ink;
      ctx.font = `bold ${ys ? 24 : 30}px ${T.font}`;
      _snapText(ctx, '船坞', p.x + pad, p.y + (ys ? 40 : 58));
      if (!ys) {
        ctx.fillStyle = T.dim;
        ctx.font = `11.5px ${T.font}`;
        _snapText(ctx, '从海底捞上来的，钉进龙骨里', p.x + pad, p.y + 78);
      }
      // 遗物读数：无框，靠右单行（窄屏让出页签位置）
      const rcW = 104, rcH = 34;
      const cx = p.x + p.w - pad - rcW, cy = p.y + (ys ? 8 : 94);
      this._glyph(ctx, 'relic', cx + 9, cy + rcH / 2, 16, T.accent);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = T.hi;
      ctx.font = `600 20px ${FONT.data}`;
      _snapText(ctx, `${this.meta.relics}`, cx + 22, cy + rcH / 2);
      ctx.textAlign = 'right';
      ctx.fillStyle = T.dim;
      ctx.font = `10.5px ${T.font}`;
      _snapText(ctx, '遗物', cx + rcW, cy + rcH / 2 + 1);
      this._rule(ctx, p.x + pad, p.y + (ys ? 56 : 144), p.w - pad * 2, 0.20);
      this._renderYardTabs(ctx, T);
      this._renderYardMastery(ctx, T, this._yardMasteryBox, ys);
      this._renderYardUnlockProgress(ctx, T, this._yardUnlockBox, false);
    } else {
      const rail = this._yardRail || 300;
      const rx = p.x + rail;
      drawDivider(ctx, rx, p.y + 30, 1, 0.22); ctx.fillRect(rx, p.y + 30, 1, p.h - 60);

      const compact = this.h < 560;
      this._kicker(ctx, '船 坞  ·  龙 骨', p.x + pad, p.y + (compact ? 30 : 42), T.accentA(0.64));
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = T.ink;
      ctx.font = `bold ${compact ? 26 : 40}px ${T.font}`;
      _snapText(ctx, '船坞', p.x + pad, p.y + (compact ? 62 : 88));
      ctx.fillStyle = T.dim;
      ctx.font = `11px ${T.font}`;
      _snapText(ctx, '一次打捞，长久受用', p.x + pad, p.y + (compact ? 80 : 112));

      const gy = p.y + (compact ? 96 : 134);
      this._glyph(ctx, 'relic', p.x + pad + 9, gy + 10, 20, T.accent);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = T.hi;
      ctx.font = `bold ${compact ? 30 : 42}px ${T.font}`;
      _snapText(ctx, `${this.meta.relics}`, p.x + pad + 26, gy + 20);
      ctx.fillStyle = T.dim;
      ctx.font = `10px ${T.font}`;
      _snapText(ctx, '舱底遗物', p.x + pad + 26, gy + (compact ? 34 : 40));
      if (!compact) {
        ctx.fillStyle = T.dim;
        ctx.font = `10px ${T.font}`;
        _snapText(ctx, '每趟回港按战果清点，攒够钉进龙骨', p.x + pad, gy + 58);
        
        const shipInfo = this.ships[this.selectedShip];
        if (shipInfo) {
          const stage = this._shipStage();
          const sp = this._shipStageProgress();
          const boxS = 128;
          const sx = p.x + rail - pad - boxS - 10, sy = p.y + p.h - 10 - boxS - 32;
          this._drawShipStage(ctx, shipInfo, stage, { x: sx, y: sy, w: boxS, h: boxS }, { alpha: 0.96 });
          ctx.textAlign = 'center';
          ctx.fillStyle = T.accentA(0.8);
          ctx.font = `10px ${T.font}`;
          _snapText(ctx, `当前 · ${shipInfo.name} 第 ${stage} 阶 ${SHIP_STAGE_NAMES[stage]}`, sx + boxS / 2, sy + boxS + 13, boxS + 44);
          ctx.fillStyle = T.dim;
          ctx.font = `9px ${T.font}`;
          _snapText(ctx, this._fitText(ctx, sp.text, boxS + 56), sx + boxS / 2, sy + boxS + 26, boxS + 56);
        }
      } else {
        const shipInfo = this.ships[this.selectedShip];
        if (shipInfo) {
          const stage = this._shipStage();
          const boxS = 44;
          const sx = p.x + rail - pad - boxS, sy = p.y + (compact ? 34 : 82);
          this._drawShipStage(ctx, shipInfo, stage, { x: sx, y: sy, w: boxS, h: boxS }, { alpha: 0.96 });
          ctx.textAlign = 'center';
          ctx.fillStyle = T.accentA(0.78);
          ctx.font = `9px ${T.font}`;
          _snapText(ctx, `第${stage}阶`, sx + boxS / 2, sy + boxS + (compact ? 9 : 11), boxS + 8);
        }
      }
      
      this._renderYardTabs(ctx, T);
      this._rule(ctx, p.x + rail + pad, p.y + (compact ? 48 : 64), p.w - rail - pad * 2, 0.18);
      this._renderYardMastery(ctx, T, this._yardMasteryBox, compact);
      this._renderYardUnlockProgress(ctx, T, this._yardUnlockBox, compact);
    }

    this._renderYardRows(ctx, T);

    if (this._yardMsg) {
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = T.danger;
      ctx.font = `10px ${T.font}`;
      _snapText(ctx, this._yardMsg, p.x + pad, p.y + p.h - (this._portrait ? 10 : 14));
    } else if (!(this._portrait && this.h < 700)) {
      // 交互提示：字幕式小字，不占面板；矮横屏放到页签行右端，避免压住列表
      const compactHint = this._yardCompact && !this._portrait;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = T.faint;
      ctx.font = `9.5px ${FONT.body}`;
      if (compactHint) _snapText(ctx, '点条目展开 · 上下滑动', p.x + p.w - 58, p.y + 36);
      else _snapText(ctx, '点条目展开 · 上下滑动查看', p.x + p.w - pad - 36, p.y + p.h - (this._portrait ? 10 : 14));
    }
    this._drawCloseX(ctx, this._yardClose, T);
    ctx.restore();
  }

  
  _renderYardRows(ctx, T) {
    const v = this._yardView;
    if (!v) return;
    const flow = this._yardRowsFlow();
    ctx.save();
    ctx.beginPath(); ctx.rect(v.x - 6, v.y, v.w + 14, v.h); ctx.clip();
    for (const r of flow.rows) {
      if (r.y + r.h < v.y - 10 || r.y > v.y + v.h + 10) continue;
      this._renderYardRow(ctx, T, r);
    }
    ctx.restore();
    if (flow.contentH > v.h + 1) {
      const sc = this._yardScroll || 0;
      const maxSc = Math.max(1, flow.contentH - v.h);
      if (sc > 2) {
        const g1 = ctx.createLinearGradient(0, v.y, 0, v.y + 16);
        g1.addColorStop(0, tokAlpha(C.ink, 0.96)); g1.addColorStop(1, tokAlpha(C.ink, 0));
        ctx.fillStyle = g1; ctx.fillRect(v.x, v.y, v.w + 2, 16);
      }
      if (sc < maxSc - 2) {
        const g2 = ctx.createLinearGradient(0, v.y + v.h - 16, 0, v.y + v.h);
        g2.addColorStop(0, tokAlpha(C.ink, 0)); g2.addColorStop(1, tokAlpha(C.ink, 0.96));
        ctx.fillStyle = g2; ctx.fillRect(v.x, v.y + v.h - 16, v.w + 2, 16);
      }
      const sx = v.x + v.w + 4;
      ctx.fillStyle = tokAlpha(C.brassDim, 0.16);
      this._rrect(ctx, sx, v.y, 2.5, v.h, 1.25); ctx.fill();
      const th = Math.max(26, v.h * (v.h / flow.contentH));
      const ty = v.y + (v.h - th) * Math.min(1, sc / maxSc);
      const active = this._rawDrag || Math.abs(this._yardVel || 0) > 0.4;
      ctx.fillStyle = active ? C.brassHi : tokAlpha(C.brass, 0.62);
      this._rrect(ctx, sx, ty, 2.5, th, 1.25); ctx.fill();
    }
  }

  _renderYardRow(ctx, T, r) {
    const u = this.meta.table[r.id];
    if (!u) return;
    const lv = this.meta.level(r.id);
    const maxed = this.meta.isMax(r.id);
    const cost = maxed ? 0 : this.meta.cost(r.id);
    const relics = this.meta.relics;
    const afford = !maxed && relics >= cost;
    const isUnlock = r.id.endsWith('Unlock');
    const wid = isUnlock ? r.id.replace('Unlock', '') : '';
    const equipped = isUnlock && this.meta.isEquipped(wid);
    const press = this.pressed && this.pressed.id === `yardRow_${r.id}` && r.exp;
    const head = r.baseH;
    const compact = head < 50;
    const large = head >= 72;
    const w = r.w;
    const narrow = w < 330;
    ctx.save();
    if (press) ctx.translate(0, 1);
    // 无框字幕条：左侧暗沼渐隐 + 细暖灯刻线，不用卡片/圆角/边框
    const gr = ctx.createLinearGradient(r.x, 0, r.x + w, 0);
    if (r.exp) {
      gr.addColorStop(0, tokAlpha(C.tide, 0.80)); gr.addColorStop(0.72, tokAlpha(C.tide, 0.40)); gr.addColorStop(1, tokAlpha(C.tide, 0.06));
    } else {
      gr.addColorStop(0, tokAlpha(C.ink2, maxed ? 0.30 : 0.66)); gr.addColorStop(0.7, tokAlpha(C.ink2, maxed ? 0.12 : 0.26)); gr.addColorStop(1, tokAlpha(C.ink2, 0.02));
    }
    ctx.fillStyle = gr; ctx.fillRect(r.x, r.y, w, r.h);
    ctx.fillStyle = r.exp ? C.brassHi : (afford ? tokAlpha(C.brass, 0.85) : (equipped ? tokAlpha(C.brass, 0.6) : tokAlpha(C.brassDim, 0.28)));
    ctx.fillRect(r.x, r.y, r.exp ? 2 : 1.5, r.h);
    const bl = ctx.createLinearGradient(r.x, 0, r.x + w, 0);
    bl.addColorStop(0, tokAlpha(C.brass, r.exp ? 0.42 : 0.18)); bl.addColorStop(1, tokAlpha(C.brass, 0));
    ctx.fillStyle = bl; ctx.fillRect(r.x, r.y + r.h - 1, w, 1);

    // 行头（始终按 baseH 布局，详情接在下方）
    const iconS = large ? 32 : (compact ? 24 : 28);
    const ix = r.x + 14, iy = r.y + (head - iconS) / 2;
    ctx.fillStyle = tokAlpha(C.brass, r.exp ? 0.18 : 0.10);
    this._rrect(ctx, ix, iy, iconS, iconS, 6); ctx.fill();
    this._glyph(ctx, 'relic', ix + iconS / 2, iy + iconS / 2, iconS * 0.52, afford || r.exp ? T.accent : T.dim, 1.2);

    const tx = ix + iconS + 12;
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = maxed && !r.exp ? T.inkSoft : T.ink;
    ctx.font = `600 ${narrow ? 16 : large ? 15.5 : compact ? 13 : 14.5}px ${FONT.display}`;
    const chevW = 26, rightW = narrow ? 94 : large ? 118 : (compact ? 96 : 112);
    const nameMaxW = Math.max(40, w - (tx - r.x) - rightW - chevW - 8);
    const titleY = narrow ? (r.y + head / 2 - (u.max > 1 || lv > 0 ? 12 : 1)) : r.y + (large ? Math.round(head * 0.34) : compact ? 20 : 23);
    _snapText(ctx, this._fitText(ctx, u.name, nameMaxW), tx, titleY);

    if (narrow) {
      // 窄行渐进披露：行头只留名称 + 等级灯，说明放进展开详情
      const pipY = r.y + head / 2 + 9;
      const showPips = u.max > 1 || lv > 0;
      if (showPips) {
        for (let i = 0; i < u.max; i++) {
          ctx.beginPath();
          ctx.fillStyle = i < lv ? T.accent : T.lineA(0.24);
          ctx.arc(tx + 4 + i * 13, pipY, 3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (!compact) {
      const pipY = r.y + (large ? Math.round(head * 0.565) : 36);
      for (let i = 0; i < u.max; i++) {
        ctx.beginPath();
        ctx.fillStyle = i < lv ? T.accent : T.lineA(0.24);
        ctx.arc(tx + 4 + i * (large ? 14 : 12), pipY, large ? 3.1 : 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = T.dim;
      ctx.font = `${large ? 11 : 10.5}px ${FONT.body}`;
      _snapText(ctx, this._fitText(ctx, u.desc, w - (tx - r.x) - rightW - chevW - 8), tx, r.y + head - (large ? 15 : 8));
    } else {
      ctx.fillStyle = T.dim;
      ctx.font = `10px ${FONT.body}`;
      _snapText(ctx, this._fitText(ctx, u.desc, w - (tx - r.x) - rightW - chevW - 6), tx, r.y + head - 8);
    }

    // 右侧：花费/状态 + 展开箭头
    const rx = r.x + w - chevW - 8;
    ctx.textAlign = 'right';
    if (maxed) {
      ctx.fillStyle = isUnlock && equipped ? T.accent : T.inkSoft;
      ctx.font = `600 ${large ? 13.5 : compact ? 11 : 12.5}px ${FONT.display}`;
      _snapText(ctx, isUnlock ? (equipped ? '出海携带' : '未携带') : (u.max === 1 ? '已解锁' : '已满级'), rx - (isUnlock ? 8 : 0), r.y + (large ? Math.round(head * 0.55) : head / 2 + 2));
      if (isUnlock) {
        ctx.fillStyle = equipped ? T.accent : T.lineA(0.4);
        ctx.beginPath(); ctx.arc(rx - 74, r.y + (large ? Math.round(head * 0.55) - 4 : head / 2 - 2), 3, 0, Math.PI * 2); ctx.fill();
      }
    } else {
      const costY = large ? Math.round(head * 0.44) : head / 2 - 1;
      ctx.fillStyle = afford ? T.hi : T.faint;
      ctx.font = `600 ${large ? 19 : compact ? 14 : 16}px ${FONT.data}`;
      const costStr = String(cost);
      _snapText(ctx, costStr, rx, r.y + costY);
      const cw2 = ctx.measureText(costStr).width;
      this._glyph(ctx, 'relic', rx - cw2 - (large ? 13 : 11), r.y + costY - (large ? 6 : 5), large ? 12 : (compact ? 10 : 11), afford ? T.hi : T.faint, 1);
      ctx.fillStyle = afford ? tokAlpha(C.brass, 0.85) : T.faint;
      ctx.font = `${large ? 10.5 : 10}px ${FONT.body}`;
      _snapText(ctx, afford ? '可升级' : `还差 ${cost - relics}`, rx, r.y + (large ? Math.round(head * 0.67) : head / 2 + (compact ? 13 : 15)));
    }
    const cx = r.x + w - chevW / 2 - 4, cy = r.y + head / 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(r.exp ? Math.PI : 0);
    ctx.strokeStyle = r.exp ? C.brassHi : tokAlpha(C.brassDim, 0.9);
    ctx.lineWidth = 1.5; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(-4.5, -2.5); ctx.lineTo(0, 2.2); ctx.lineTo(4.5, -2.5); ctx.stroke();
    ctx.restore();

    // 展开详情
    if (r.exp && r.extra > 4) {
      const k = Math.max(0, Math.min(1, this._yardExpK == null ? 1 : this._yardExpK));
      ctx.save();
      ctx.beginPath(); ctx.rect(r.x, r.y + head - 1, w, r.h - head + 1); ctx.clip();
      ctx.globalAlpha = Math.min(1, k * 1.25);
      const sg = ctx.createLinearGradient(r.x + 14, 0, r.x + w - 14, 0);
      sg.addColorStop(0, tokAlpha(C.brass, 0.32)); sg.addColorStop(1, tokAlpha(C.brass, 0));
      ctx.fillStyle = sg; ctx.fillRect(r.x + 14, r.y + head, w - 28, 1);
      const bx = tx;
      const topY = r.y + head;
      const act = this._yardActionGeom(r);
      const textW = narrow ? Math.max(80, r.w - (bx - r.x) - 14) : Math.max(80, act.x - bx - 14);
      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = T.accentA(0.92);
      ctx.font = `600 11.5px ${FONT.display}`;
      let ln1;
      if (isUnlock) ln1 = maxed ? `已解锁 · ${equipped ? '当前出海携带中' : '未装入出海编队'}` : '尚未解锁 · 解锁后可装入出海编队';
      else {
        ln1 = `当前 Lv ${lv}/${u.max}`;
        if (lv > 0 && u.per != null) ln1 += ` · 已生效 ${this._yardPerText(u.per, lv)}`;
      }
      _snapText(ctx, this._fitText(ctx, ln1, textW), bx, topY + 24);
      ctx.fillStyle = T.inkSoft;
      ctx.font = `11px ${FONT.body}`;
      let ln2;
      if (isUnlock) ln2 = maxed ? '出海编队最多携带 2 件改造，同一武器可随时切换。' : '解锁对应武器，可在武库随时装上或卸下。';
      else if (maxed) ln2 = `已满级 · ${u.desc}`;
      else ln2 = `下一级 Lv${lv + 1}：${u.desc}` + (u.per != null ? `（累计 ${this._yardPerText(u.per, lv + 1)}）` : '');
      _snapText(ctx, this._fitText(ctx, ln2, textW), bx, topY + 46);
      ctx.fillStyle = T.dim;
      ctx.font = `10px ${FONT.body}`;
      let ln3 = `持有 ${relics} 遗物`;
      if (!maxed) ln3 += afford ? ` · 消耗 ${cost} · 可${u.max === 1 ? '解锁' : '升级'}` : ` · 还差 ${cost - relics}`;
      else if (isUnlock) ln3 += equipped ? ' · 点击按钮卸下' : ' · 点击按钮装上';
      _snapText(ctx, this._fitText(ctx, ln3, textW), bx, topY + 66);
      // 动作按钮：无框暗沼 + 左刻线 + 底部灯线
      const enabled = maxed ? isUnlock : afford;
      const pressA = this.pressed && this.pressed.id === `yardAct_${r.id}`;
      ctx.save();
      if (pressA) ctx.translate(0, 1);
      if (enabled) {
        const bg = ctx.createLinearGradient(act.x, 0, act.x + act.w, 0);
        bg.addColorStop(0, tokAlpha(C.brass, 0.20)); bg.addColorStop(1, tokAlpha(C.brass, 0.04));
        ctx.fillStyle = bg; ctx.fillRect(act.x, act.y, act.w, act.h);
        ctx.fillStyle = maxed ? C.brassHi : C.cinnabar;
        ctx.fillRect(act.x, act.y, 2, act.h);
        const bg2 = ctx.createLinearGradient(act.x, 0, act.x + act.w, 0);
        bg2.addColorStop(0, tokAlpha(C.brass, 0.7)); bg2.addColorStop(1, tokAlpha(C.brass, 0));
        ctx.fillStyle = bg2; ctx.fillRect(act.x, act.y + act.h - 1, act.w, 1);
      } else {
        ctx.fillStyle = tokAlpha(C.ink2, 0.42); ctx.fillRect(act.x, act.y, act.w, act.h);
        ctx.fillStyle = tokAlpha(C.brassDim, 0.25); ctx.fillRect(act.x, act.y, 1.5, act.h);
      }
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = enabled ? (maxed ? C.bone : C.brassHi) : T.faint;
      ctx.font = `600 12.5px ${FONT.display}`;
      let actTxt;
      if (maxed) actTxt = isUnlock ? (equipped ? '卸 下' : '装 上') : '已 满 级';
      else actTxt = `${u.max === 1 ? '解 锁' : '升 级'} · ${cost}`;
      ctx.fillText(actTxt, Math.round(act.x + act.w / 2), Math.round(act.y + act.h / 2 + 1));
      if (enabled && !maxed) this._glyph(ctx, 'relic', act.x + 18, act.y + act.h / 2, 10, C.brassHi, 1);
      ctx.restore();
      ctx.restore();
    }
    ctx.restore();
  }

  // 长夜灯下 · 图鉴正文：大号单列条目 + 拖动/滚轮/惯性滚动 + 滚动条，点条目展开全文抽屉
  _renderCodexList(ctx, content, T, portrait, sections, cr) {
    const compactRow = !!this._compact && !portrait;
    const rowH = portrait ? 74 : (compactRow ? 48 : 70);
    const gapY = portrait ? 10 : (compactRow ? 6 : 10);
    const secHeadH = 28;
    const items = [];
    let totalH = 0;
    for (const sec of sections) {
      if (sec.title) { items.push({ title: sec.title }); totalH += secHeadH; }
      for (const it of sec.rows) { items.push({ it }); totalH += rowH + gapY; }
    }
    totalH = Math.max(0, totalH - gapY);
    const maxSc = Math.max(0, totalH - content.h);
    this._codexListMax = maxSc;
    this._codexScroll = Math.max(0, Math.min(maxSc, this._codexScroll || 0));
    const sc = this._codexScroll;
    const cardRects = [];
    ctx.save();
    ctx.beginPath(); ctx.rect(content.x - 6, content.y - 4, content.w + 18, content.h + 8); ctx.clip();
    let curY = content.y - sc;
    let cardNo = 0;
    for (const e of items) {
      if (e.title) {
        if (curY + secHeadH > content.y - 4 && curY < content.y + content.h + 4) {
          ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
          ctx.fillStyle = C.boneDim;
          ctx.font = `600 11px ${FONT.body}`;
          _snapText(ctx, e.title, content.x + 4, curY + 17, content.w - 8);
        }
        curY += secHeadH;
        continue;
      }
      const y = curY, h = rowH;
      curY += rowH + gapY;
      const idx = cardNo++;
      if (y + h < content.y - 8 || y > content.y + content.h + 8) continue;
      const it = e.it;
      const locked = this.codexTab === 16 ? !!it.locked : (!it.retired && !cr.seenAll && this.codexTab !== 2 && (
        this.codexTab === 3 ? !cr.seenE.includes(it.name) : !cr.seenW.includes(it.id)
      ));
      this._renderCodexListRow(ctx, T, content.x, y, content.w, h, it, { locked, idx, portrait, compact: compactRow, tab: this.codexTab });
      if (y >= content.y - 1 && y + h <= content.y + content.h + 1) {
        cardRects.push({ x: content.x, y, w: content.w, h, it, locked, idx });
      }
    }
    ctx.restore();
    this._codexCardRects = cardRects;
    if (totalH > content.h + 1) {
      if (sc > 2) {
        const g1 = ctx.createLinearGradient(0, content.y, 0, content.y + 18);
        g1.addColorStop(0, tokAlpha(C.ink, 0.96)); g1.addColorStop(1, tokAlpha(C.ink, 0));
        ctx.fillStyle = g1; ctx.fillRect(content.x - 6, content.y, content.w + 10, 18);
      }
      if (sc < maxSc - 2) {
        const g2 = ctx.createLinearGradient(0, content.y + content.h - 18, 0, content.y + content.h);
        g2.addColorStop(0, tokAlpha(C.ink, 0)); g2.addColorStop(1, tokAlpha(C.ink, 0.96));
        ctx.fillStyle = g2; ctx.fillRect(content.x - 6, content.y + content.h - 18, content.w + 10, 18);
      }
      const sx = content.x + content.w + 6;
      ctx.fillStyle = tokAlpha(C.brassDim, 0.16);
      this._rrect(ctx, sx, content.y, 2.5, content.h, 1.25); ctx.fill();
      const th = Math.max(28, content.h * (content.h / totalH));
      const ty = content.y + (content.h - th) * Math.min(1, sc / maxSc);
      const active = this._rawDrag || Math.abs(this._codexVel || 0) > 0.4;
      ctx.fillStyle = active ? C.brassHi : tokAlpha(C.brass, 0.62);
      this._rrect(ctx, sx, ty, 2.5, th, 1.25); ctx.fill();
    }
  }

  _codexRowIcon(ctx, it, ix, iy, s, opts) {
    const { locked, tab } = opts;
    ctx.fillStyle = tokAlpha(C.brass, locked ? 0.05 : 0.10);
    this._rrect(ctx, ix, iy, s, s, 7); ctx.fill();
    let drew = false;
    if (!locked) {
      const iconPair = this._codexIconPair(tab, it);
      if (iconPair) drew = this._p20Icon(ctx, iconPair[0], iconPair[1], ix, iy, s, s, { alpha: 0.96 });
    }
    if (!drew) {
      const img = !locked && this.images && this.images.get(it.id);
      if (img) {
        const sprite = this._iconSprite(img, s, s, ICON_INK);
        ctx.save(); this._rrect(ctx, ix, iy, s, s, 7); ctx.clip();
        ctx.globalAlpha = 0.86;
        if (sprite) ctx.drawImage(sprite, ix, iy, s, s);
        ctx.restore(); drew = true;
      } else if (!locked && it.id && hasSvgIcon(it.id)) {
        drawSvgIcon(ctx, it.id, ix + s / 2, iy + s / 2, s * 0.7, ICON_INK, { strokeWidth: 1.7 });
        drew = true;
      }
    }
    if (!drew) {
      const type = tab === 0 ? 'weapon' : tab === 1 ? 'passive' : tab === 2 ? 'relic' : 'evolve';
      if (locked) this._typeGlyph(ctx, type, ix + s / 2, iy + s / 2, s * 0.5, tokAlpha(C.brassDim, 0.35), 1.1);
      else this._glyph(ctx, 'relic', ix + s / 2, iy + s / 2, s * 0.5, T.accent, 1.2);
    }
  }

  _renderCodexListRow(ctx, T, x, y, w, h, it, opts) {
    const { locked, portrait, compact, tab } = opts;
    const press = this.pressed && this.pressed.id === `codexCard_${it.id}`;
    const retired = !!it.retired;
    ctx.save();
    if (press) ctx.translate(0, 1);
    const gr = ctx.createLinearGradient(x, 0, x + w, 0);
    gr.addColorStop(0, tokAlpha(C.tide, press ? 0.78 : 0.40));
    gr.addColorStop(0.72, tokAlpha(C.tide, press ? 0.36 : 0.14));
    gr.addColorStop(1, tokAlpha(C.tide, 0.02));
    ctx.fillStyle = gr; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = press ? C.brassHi : (locked ? tokAlpha(C.brassDim, 0.24) : (retired ? tokAlpha(C.cinnabarDim, 0.55) : tokAlpha(C.brass, 0.78)));
    ctx.fillRect(x, y, press ? 2 : 1.5, h);
    const bl = ctx.createLinearGradient(x, 0, x + w, 0);
    bl.addColorStop(0, tokAlpha(C.brass, press ? 0.42 : 0.18)); bl.addColorStop(1, tokAlpha(C.brass, 0));
    ctx.fillStyle = bl; ctx.fillRect(x, y + h - 1, w, 1);

    const iconS = portrait ? 42 : (compact ? 30 : 38);
    const ix = x + 14, iy = y + (h - iconS) / 2;
    this._codexRowIcon(ctx, it, ix, iy, iconS, { locked, tab });

    const tx = ix + iconS + 14;
    const tagArea = portrait ? 68 : 92;
    const textW = Math.max(60, w - (tx - x) - tagArea - 24);
    const titleFont = portrait ? 16 : (compact ? 13.5 : 16);
    const descFont = portrait ? 11.5 : (compact ? 10.5 : 12);
    const journalRow = tab === 16;
    const name = locked ? (journalRow ? (it.name || '？？？') : '未收录') : (it.name || '');
    const desc = locked ? (journalRow ? (it.desc || (it.hint ? `未解锁 · ${it.hint}` : '')) : '在航行中遇见后记入旧册') : (it.desc || '');
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = locked ? T.dim : (retired ? T.inkSoft : T.ink);
    ctx.font = `600 ${titleFont}px ${FONT.display}`;
    const nameY = y + (compact ? 20 : Math.round(h * 0.41));
    _snapText(ctx, this._fitText(ctx, name, textW), tx, nameY);
    ctx.fillStyle = locked ? T.faint : T.inkSoft;
    ctx.font = `${descFont}px ${FONT.body}`;
    const descY = y + (compact ? 37 : Math.round(h * 0.69));
    _snapText(ctx, this._fitText(ctx, desc, textW), tx, descY);

    const tgX = x + w - 26;
    let tagTxt = locked ? (journalRow ? '未解锁' : '未收录') : (it.tag || '');
    if (!tagTxt && tab === 3) tagTxt = '进化';
    if (tagTxt) {
      ctx.textAlign = 'right';
      ctx.fillStyle = locked ? T.faint : (it.tag === '已退役' ? C.cinnabarDim : (it.tag === '新' ? C.brassHi : tokAlpha(C.brass, 0.8)));
      ctx.font = `600 ${portrait ? 11 : 10.5}px ${FONT.display}`;
      _snapText(ctx, tagTxt, tgX, y + h / 2 + 4, tagArea - 6);
    }
    // 右侧细箭头：点开看全文
    ctx.strokeStyle = locked ? tokAlpha(C.brassDim, 0.32) : tokAlpha(C.brass, 0.72);
    ctx.lineWidth = 1.4; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const ax = x + w - 12, ay = y + h / 2;
    ctx.beginPath(); ctx.moveTo(ax - 4, ay - 4.5); ctx.lineTo(ax + 1, ay); ctx.lineTo(ax - 4, ay + 4.5); ctx.stroke();
    ctx.restore();
  }

  _codexProgress() {
    const cr = this.career || Career.load();
    const arcData = (this.archive && this.archive.data) || {};
    const allW = WEAPON_ORDER;
    const allP = PASSIVE_ORDER;
    const seenW = cr.seenAll ? allW.concat(allP) : (cr.seenW || []);
    const seenE = cr.seenAll ? EVOLUTIONS.map((e) => e.name) : (cr.seenE || []);
    const mergedWeapons = { ...(arcData.weapons || {}) };
    for (const id of seenW) mergedWeapons[id] = mergedWeapons[id] || 1;
    const mergedEvo = { ...(arcData.evolutions || {}) };
    for (const name of seenE) mergedEvo[name] = mergedEvo[name] || 1;
    return progressOf({
      fish: arcData.fish || {}, bosses: arcData.bosses || {}, weapons: mergedWeapons,
      evolutions: mergedEvo, items: arcData.items || {}, maps: arcData.maps || {},
    });
  }

  
  _yardUnlockData() {
    let ws = this._worldSave;
    if (!ws) {
      try { ws = this._worldSave = new WorldSave(); } catch (e) { ws = null; }
    }
    const shipRows = [];
    for (const s of this.ships) {
      const def = CONFIG.ships.find((x) => x.id === s.id) || {};
      const bpId = def.blueprint || s.blueprint || null;
      if (!bpId) continue;
      const region = regionForBlueprint(bpId);
      let owned = false;
      try { owned = !!(ws && ws.hasBlueprint && ws.hasBlueprint(bpId)); } catch (e) { owned = false; }
      let missing = '';
      if (!owned) {
        if (region) {
          let rst = null;
          try { rst = ws && ws.region ? ws.region(region.id) : null; } catch (e) { rst = null; }
          const prog = rst ? (rst.progress | 0) : 0;
          if (!rst || rst.state === 'unknown') missing = `差1条线索定位${region.name}`;
          else if (!rst.cleared) missing = `差首通${region.name}(${prog}/${WORLD.surveyMax})`;
          else missing = `差首通奖励${region.name}`;
        } else missing = '差图纸解锁';
      }
      shipRows.push({ id: s.id, name: s.name, owned, missing });
    }
    const shipLocked = shipRows.filter((x) => !x.owned);
    const weaponRows = [];
    for (const id of Object.keys(this.meta.table)) {
      if (!id.endsWith('Unlock')) continue;
      const u = this.meta.table[id];
      const owned = this.meta.level(id) > 0;
      const cost = owned ? 0 : ((u.cost && u.cost[this.meta.level(id)]) || 0);
      weaponRows.push({ id, name: u.name, owned, cost, diff: owned ? 0 : Math.max(0, cost - this.meta.relics) });
    }
    const weaponLocked = weaponRows.filter((x) => !x.owned).sort((a, b) => a.diff - b.diff || a.cost - b.cost);
    let codex = null;
    try { codex = this._codexProgress(); } catch (e) { codex = null; }
    return {
      ships: { owned: shipRows.length - shipLocked.length, total: shipRows.length, locked: shipLocked },
      weapons: {
        owned: weaponRows.length - weaponLocked.length, total: weaponRows.length,
        next: weaponLocked[0] || null,
        loadout: (this.meta.loadout || []).length,
        max: (CONFIG.buildFocus && CONFIG.buildFocus.loadoutMax) || 2,
      },
      codex,
    };
  }

  
  _renderYardMastery(ctx, T, box, compact) {
    if (!box) return;
    try {
      const { x, y, w, h } = box;
      const curId = this.currentShipId();
      const curShip = this.ships.find((s) => s.id === curId) || this.ships[0];
      const curSt = this._masteryOf(curId);
      const rows = this.ships.map((s) => ({ ship: s, st: this._masteryOf(s.id), cur: s.id === curId }));
      const narrowBox = w < 310;
      const fs = compact ? 10.5 : 11.5;
      const headH = 16;
      const detailReserve = compact ? 22 : 42;
      const rowH = Math.max(compact ? 13 : 15, Math.min(compact ? 17 : 19, Math.floor((h - headH - detailReserve) / rows.length)));
      ctx.save();
      // 长夜灯下 · 字幕式抬头：左「熟练度」右「5 船 × 5 级」
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillStyle = T.accentA(0.92);
      ctx.font = `600 ${fs}px ${FONT.body}`;
      _snapText(ctx, '熟 练 度', x, y + 8, w);
      ctx.textAlign = 'right';
      ctx.fillStyle = T.dim;
      ctx.font = `${compact ? 9.5 : 10}px ${FONT.body}`;
      _snapText(ctx, '5 船 × 5 级', x + w, y + 8, w * 0.5);
      let ry = y + headH;
      const nameW = compact ? 44 : 50;
      const pipGap = compact ? 8.5 : 10;
      const pipR = compact ? 2.4 : 2.9;
      for (const row of rows) {
        const st = row.st;
        const cy = ry + rowH / 2;
        if (row.cur) { ctx.fillStyle = T.accent; ctx.fillRect(x - 8, cy - 5, 2, 10); }
        ctx.textAlign = 'left';
        ctx.fillStyle = row.cur ? T.ink : T.inkSoft;
        ctx.font = `${row.cur ? '600 ' : ''}${fs}px ${FONT.display}`;
        _snapText(ctx, row.ship.name, x, cy, nameW - 4);
        for (let i = 0; i < 5; i++) {
          const px = x + nameW + i * pipGap;
          ctx.beginPath();
          if (i < st.level) {
            ctx.fillStyle = i + 1 === st.level ? T.accent : T.accentA(0.5);
            ctx.arc(px, cy, pipR, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.strokeStyle = T.lineA(0.34);
            ctx.lineWidth = 1;
            ctx.arc(px, cy, pipR, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
        ctx.textAlign = 'right';
        ctx.fillStyle = st.maxed ? T.paper : T.inkSoft;
        ctx.font = `600 ${compact ? 9.5 : 10.5}px ${FONT.data}`;
        const info = st.maxed ? `Lv5 · ${st.xp}` : (narrowBox ? `Lv${st.level}` : `Lv${st.level} · ${st.xp}/${st.nextXp}`);
        _snapText(ctx, info, x + w, cy + 0.5, w - nameW - 5 * pipGap - 6);
        ry += rowH;
      }
      // 只讲当前船这一条线：下一涂装还差多少 / 满级
      const dy = ry + (compact ? 5 : 7);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = T.accentA(0.95);
      ctx.font = `600 ${compact ? 10 : 11}px ${FONT.body}`;
      const l1 = curSt.maxed
        ? `${curShip.name} · Lv5「${curSt.curName}」已满级`
        : (narrowBox
          ? `Lv${curSt.level}→Lv${curSt.nextLevel}「${curSt.nextName}」 · 还差 ${curSt.need} 经验`
          : `${curShip.name} · Lv${curSt.level}「${curSt.curName}」→ Lv${curSt.nextLevel}「${curSt.nextName}」 · 还差 ${curSt.need} 经验`);
      _snapText(ctx, this._fitText(ctx, l1, w), x, dy + (compact ? 11 : 13), w);
      if (h - (dy + (compact ? 14 : 18)) > 12) {
        ctx.fillStyle = T.inkSoft;
        ctx.font = `${compact ? 9.5 : 10.5}px ${FONT.body}`;
        const l2 = curSt.maxed
          ? '满级后继续航行仍累计经验'
          : `升级给：${curSt.nextRewardText}`;
        const lines = this._wrap(ctx, l2, w, compact ? 1 : 2);
        lines.forEach((ln, i) => _snapText(ctx, ln, x, dy + (compact ? 24 : 31) + i * (compact ? 11 : 14), w));
      }
      ctx.restore();
    } catch (e) {  }
  }

  _renderYardUnlockProgress(ctx, T, box, compact) {
    if (!box) return;
    try {
      const { x, y, w, h } = box;
      const data = this._yardUnlockData();
      const fs = compact ? 10 : 10.5;
      const lh = compact ? 12.5 : 13.5;
      const headBase = y + (compact ? 10 : 12);
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = T.accentA(0.92);
      ctx.font = `600 ${fs}px ${FONT.body}`;
      _snapText(ctx, '解 锁 进 度 · 还 差 多 少', x, headBase, w);
      const raw = [];
      if (data.ships.total) {
        if (!data.ships.locked.length) {
          raw.push(`船 ${data.ships.owned}/${data.ships.total} · 全部解锁`);
        } else {
          const miss = data.ships.locked.map((s) => s.name).join('、');
          raw.push(`船 ${data.ships.owned}/${data.ships.total} · 差 ${miss} 图纸`);
        }
      }
      const wn = data.weapons;
      if (wn.total) {
        if (wn.next) {
          raw.push(wn.next.diff > 0
            ? `武 ${wn.owned}/${wn.total} · ${wn.next.name} 还差 ${wn.next.diff} 遗物`
            : `武 ${wn.owned}/${wn.total} · ${wn.next.name} 可解锁`);
        } else {
          raw.push(`武 ${wn.owned}/${wn.total} · 全解锁 出海带 ${wn.loadout}/${wn.max}`);
        }
      }
      const c = data.codex;
      if (c && c.total && c.total.total) {
        const miss = c.total.total - c.total.got;
        raw.push(`图鉴 ${c.total.got}/${c.total.total} · 还差 ${miss} 项`);
      }
      ctx.font = `${fs}px ${FONT.body}`;
      let cy = headBase + lh + 1;
      const bottom = y + h + 3;
      for (const text of raw) {
        if (cy > bottom) break;
        ctx.fillStyle = T.inkSoft;
        _snapText(ctx, this._fitText(ctx, text, w), x, cy, w);
        cy += lh;
      }
      ctx.restore();
    } catch (e) {  }
  }

  openPrep(opts = {}) {
    this._closeModals('showPrep');
    this.showPrep = true;
    this._prepFrom = opts.from || 'menu';
    this._prepMsg = '';
    this._modesFromPrep = false;
    this._warmP20('ships');
    try {
      if (!this._worldSave) this._worldSave = new WorldSave();
      this._worldSave.reload();
    } catch (e) {  }
    this._normalizeShip();
    this._shipRosterCache = this._buildShipRoster();
    this._prepFocus = Math.max(0, Math.min(this.ships.length - 1, this.selectedShip));
    this._prepTab = 'equip';
    this._prepWpnPage = 0;
    this._layoutPrep();
    return null;
  }

  closePrep() {
    this.showPrep = false;
    this._prepMsg = '';
    this._modesFromPrep = false;
  }

  _prepPool() {
    if (this.meta && typeof this.meta.weaponPool === 'function') return this.meta.weaponPool();
    return [];
  }

  
  _prepCarried() {
    const shipDef = CONFIG.ships.find((s) => s.id === this.currentShipId()) || CONFIG.ships[0] || {};
    const out = [];
    const add = (id, lv) => {
      if (!id || !CONFIG.weapons[id] || out.some((x) => x.id === id)) return;
      out.push({ id, name: CONFIG.weapons[id].name || id, lv: lv || 1 });
    };
    add('broadside', 1);
    for (const k of Object.keys(shipDef.kit || {})) add(k, shipDef.kit[k]);
    for (const id of (this.meta && this.meta.loadout) || []) add(id, 1);
    return out;
  }

  _layoutPrep() {
    const w = this.w, h = this.h;
    const portrait = w < h * 1.05;
    this._prepPortrait = portrait;
    this._prepPanel = { x: 0, y: 0, w, h };
    if (this._prepTab !== 'trip') this._prepTab = 'equip';
    this._prepWpnPage = Math.max(0, this._prepWpnPage | 0);
    this._prepTabs = [];
    this._prepWeaponRects = [];
    this._prepWpnPrev = null;
    this._prepWpnNext = null;
    this._prepModeRow = null;
    this._prepCarriedBox = null;

    const tiny = portrait ? h < 620 : h < 520;
    const pad = portrait ? (w < 380 ? 10 : 14) : (tiny ? 14 : Math.max(20, Math.min(32, w * 0.024)));
    const headH = portrait ? (h < 620 ? 46 : 66) : (h < 520 ? 48 : 76);
    this._prepPad = pad;
    this._prepCompact = tiny;
    this._prepHeaderH = headH;

    const cb = portrait ? 32 : 36;
    this._prepClose = { x: w - pad - cb, y: Math.max(8, Math.round((headH - cb) / 2)), w: cb, h: cb };

    const fh = portrait ? (h < 620 ? 40 : 46) : (h < 520 ? 36 : 46);
    const footGap = tiny ? 8 : 14;
    const footY = h - (portrait ? Math.max(10, pad) : pad) - fh;
    this._prepFootY = footY;
    const bw = portrait
      ? Math.max(96, Math.min(220, (w - pad * 2 - footGap) * 0.42))
      : Math.max(120, Math.min(190, w * 0.14));
    this._prepGo = { x: w - pad - bw, y: footY, w: bw, h: fh, id: 'prepGo' };
    this._prepBack = { x: this._prepGo.x - footGap - bw, y: footY, w: bw, h: fh, id: 'prepBack' };

    if (portrait) {
      const contentTop = headH + 2;
      const availH = Math.max(150, footY - footGap - contentTop);
      const heroH = Math.max(170, Math.min(340, Math.round(availH * 0.46)));
      const hero = { x: pad, y: contentTop, w: w - pad * 2, h: heroH };
      this._prepHero = hero;
      const navW = tiny ? 34 : 42;
      const navH = tiny ? 48 : 62;
      const artTop = hero.y + (tiny ? 40 : 72);
      const artBottom = hero.y + hero.h - (tiny ? 42 : 64);
      const artH = Math.max(48, artBottom - artTop);
      this._prepShipArt = { x: hero.x + navW + 20, y: artTop, w: Math.max(60, hero.w - (navW + 20) * 2), h: artH };
      const navY = artTop + Math.max(0, (artH - navH) * 0.45);
      this._prepPrev = { x: hero.x + 8, y: navY, w: navW, h: navH };
      this._prepNext = { x: hero.x + hero.w - 8 - navW, y: navY, w: navW, h: navH };
      const ubW = tiny ? 86 : 104, ubH = tiny ? 28 : 34;
      this._prepUse = { x: hero.x + hero.w - 14 - ubW, y: hero.y + 10, w: ubW, h: ubH };
      this._prepStats = { x: hero.x + 8, y: hero.y + hero.h - (tiny ? 40 : 54), w: hero.w - 16, h: tiny ? 36 : 48 };

      const tabY = hero.y + hero.h + (tiny ? 8 : 12);
      const tabH = tiny ? 34 : 44;
      const gap = 6;
      const tw = (w - pad * 2 - gap) / 2;
      this._prepTabs = [
        { x: pad, y: tabY, w: tw, h: tabH, id: 'equip' },
        { x: pad + tw + gap, y: tabY, w: tw, h: tabH, id: 'trip' },
      ];
      const contentY = tabY + tabH + (tiny ? 6 : 10);
      const contentBottom = footY - (tiny ? 10 : 14);
      const contentH = Math.max(90, contentBottom - contentY);
      this._prepContent = { x: pad, y: contentY, w: w - pad * 2, h: contentH };
      const headRowH = tiny ? 22 : 26;
      const cols = 2;
      const rows = contentH - headRowH >= 268 ? 3 : 2;
      this._prepPageSize = cols * rows;
      const gapW = 8, gapH = 8;
      const gridY = contentY + headRowH;
      const gridH = Math.max(48, contentBottom - gridY);
      const cw = (this._prepContent.w - gapW * (cols - 1)) / cols;
      const ch = Math.max(46, (gridH - gapH * (rows - 1)) / rows);
      for (let i = 0; i < cols * rows; i++) {
        const c = i % cols, r = Math.floor(i / cols);
        this._prepWeaponRects.push({ x: pad + c * (cw + gapW), y: gridY + r * (ch + gapH), w: cw, h: ch });
      }
      const navS = tiny ? 26 : 30;
      this._prepWpnNext = { x: w - pad - navS, y: contentY + 1, w: navS, h: headRowH - 2 };
      this._prepWpnPrev = { x: this._prepWpnNext.x - navS - 4, y: contentY + 1, w: navS, h: headRowH - 2 };

      const modeH = Math.min(tiny ? 80 : 132, Math.max(74, contentH * 0.44));
      this._prepModeRow = { x: pad, y: contentY, w: this._prepContent.w, h: modeH };
      const cy = contentY + modeH + (tiny ? 8 : 10);
      this._prepCarriedBox = { x: pad, y: cy, w: this._prepContent.w, h: Math.max(42, contentBottom - cy) };
      return;
    }

    const contentTop = headH + (tiny ? 2 : 8);
    const colGap = tiny ? 16 : Math.max(20, Math.min(34, w * 0.022));
    const leftW = Math.floor((w - pad * 2 - colGap) * (tiny ? 0.49 : 0.54));
    const rightX = pad + leftW + colGap;
    const rightW = w - pad * 2 - leftW - colGap;
    const hero = { x: pad, y: contentTop, w: leftW, h: Math.max(170, footY - footGap - contentTop) };
    this._prepHero = hero;

    const navW = tiny ? 38 : 48;
    const navH = tiny ? 58 : 78;
    const artTop = hero.y + (tiny ? 50 : 76);
    const artBottom = hero.y + hero.h - (tiny ? 54 : 76);
    const artH = Math.max(60, artBottom - artTop);
    this._prepShipArt = { x: hero.x + navW + 24, y: artTop, w: Math.max(80, hero.w - (navW + 24) * 2), h: artH };
    const navY = artTop + Math.max(0, (artH - navH) * 0.46);
    this._prepPrev = { x: hero.x + 12, y: navY, w: navW, h: navH };
    this._prepNext = { x: hero.x + hero.w - 12 - navW, y: navY, w: navW, h: navH };
    const ubW = tiny ? 96 : 128, ubH = tiny ? 30 : 38;
    this._prepUse = { x: hero.x + hero.w - 16 - ubW, y: hero.y + (tiny ? 10 : 16), w: ubW, h: ubH };
    this._prepStats = { x: hero.x + 16, y: hero.y + hero.h - (tiny ? 48 : 66), w: hero.w - 32, h: tiny ? 42 : 56 };

    const tabY = contentTop;
    const tabH = tiny ? 34 : 46;
    const gap = 8;
    const tw = (rightW - gap) / 2;
    this._prepTabs = [
      { x: rightX, y: tabY, w: tw, h: tabH, id: 'equip' },
      { x: rightX + tw + gap, y: tabY, w: tw, h: tabH, id: 'trip' },
    ];
    const contentY = tabY + tabH + (tiny ? 8 : 12);
    const contentH = Math.max(90, footY - footGap - contentY);
    this._prepContent = { x: rightX, y: contentY, w: rightW, h: contentH };
    const headRowH = tiny ? 22 : 28;
    const cols = tiny ? 3 : 2;
    const rows = tiny ? 2 : 3;
    this._prepPageSize = cols * rows;
    const gapW = tiny ? 7 : 10, gapH = tiny ? 6 : 10;
    const gridY = contentY + headRowH;
    const gridH = Math.max(48, footY - footGap - gridY);
    const cw = (rightW - gapW * (cols - 1)) / cols;
    const ch = Math.max(44, (gridH - gapH * (rows - 1)) / rows);
    for (let i = 0; i < cols * rows; i++) {
      const c = i % cols, r = Math.floor(i / cols);
      this._prepWeaponRects.push({ x: rightX + c * (cw + gapW), y: gridY + r * (ch + gapH), w: cw, h: ch });
    }
    const navS = tiny ? 26 : 30;
    this._prepWpnNext = { x: rightX + rightW - navS, y: contentY + 1, w: navS, h: headRowH - 2 };
    this._prepWpnPrev = { x: this._prepWpnNext.x - navS - 4, y: contentY + 1, w: navS, h: headRowH - 2 };

    const modeH = Math.min(tiny ? 86 : 170, Math.max(78, contentH * 0.36));
    this._prepModeRow = { x: rightX, y: contentY, w: rightW, h: modeH };
    const cy = contentY + modeH + (tiny ? 8 : 12);
    this._prepCarriedBox = { x: rightX, y: cy, w: rightW, h: Math.max(42, footY - footGap - cy) };
  }

  _openModesFromPrep() {
    this._closeModals('showModes');
    this.showPrep = true;
    this._modesFromPrep = true;
    this.showModes = true;
    this._layoutModes();
    this._lastSfx = 'ui_btn';
  }

  _prepConfirm() {
    const roster = this._shipRoster();
    const focus = roster[Math.max(0, Math.min(roster.length - 1, this._prepFocus))];
    if (focus && (!focus.owned || !focus.selectable)) {
      const ul = this._shipUnlockInfo(focus);
      this._prepMsg = `未解锁 · ${ul.condition} · ${ul.progress}`;
      this._lastSfx = 'ui_error';
      return null;
    }
    if (focus) {
      const idx = this.ships.findIndex((s) => s.id === focus.id);
      if (idx >= 0) this.selectedShip = idx;
      if (this.meta && this.meta.setShip && this.meta.shipId() !== focus.id) this.meta.setShip(focus.id);
      try { tt.setStorageSync(SHIP_KEY, JSON.stringify({ v: 1, id: focus.id })); } catch (e) {  }
    }
    this._normalizeShip();
    this.closePrep();
    this._lastSfx = 'ui_confirm';
    return 'start';
  }

  _prepFocusBy(delta) {
    const roster = this._shipRoster();
    if (!roster.length) return;
    this._prepFocus = (this._prepFocus + delta + roster.length) % roster.length;
    const ship = roster[this._prepFocus];
    if (!ship) return;
    if (!ship.owned || !ship.selectable) {
      const ul = this._shipUnlockInfo(ship);
      this._prepMsg = `未解锁 · ${ul.condition} · ${ul.progress}`;
      this._lastSfx = 'ui_error';
      return;
    }
    const idx = this.ships.findIndex((s) => s.id === ship.id);
    if (idx >= 0) this.selectedShip = idx;
    if (this.meta && this.meta.setShip && this.meta.shipId() !== ship.id) this.meta.setShip(ship.id);
    try { tt.setStorageSync(SHIP_KEY, JSON.stringify({ v: 1, id: ship.id })); } catch (e) {  }
    this._prepMsg = `已设为在用 · ${ship.name}`;
    this._lastSfx = 'ui_toggle';
  }

  _prepUseFocused() {
    const roster = this._shipRoster();
    const ship = roster[Math.max(0, Math.min(roster.length - 1, this._prepFocus))];
    if (!ship) return;
    if (!ship.owned || !ship.selectable) {
      const ul = this._shipUnlockInfo(ship);
      this._prepMsg = `未解锁 · ${ul.condition} · ${ul.progress}`;
      this._lastSfx = 'ui_error';
      return;
    }
    if (this._shipInUse(ship)) {
      this._prepMsg = `当前在用 · ${ship.name}`;
      this._lastSfx = 'ui_btn';
      return;
    }
    const idx = this.ships.findIndex((s) => s.id === ship.id);
    if (idx >= 0) this.selectedShip = idx;
    if (this.meta && this.meta.setShip && this.meta.shipId() !== ship.id) this.meta.setShip(ship.id);
    try { tt.setStorageSync(SHIP_KEY, JSON.stringify({ v: 1, id: ship.id })); } catch (e) {  }
    this._prepMsg = `已设为在用 · ${ship.name}`;
    this._lastSfx = 'ui_toggle';
  }

  _prepWeaponGlyph(id, name) {
    const map = {
      broadside: '炮', ballista: '弩', lightning: '雷', dolphin: '豚', tentacle: '章',
      frost: '霜', whirlpool: '螺', cleaver: '刃', tether: '钩', ricochet: '弹',
    };
    if (map[id]) return map[id];
    return String(name || '武').slice(0, 1);
  }

  _prepWeaponNote(id) {
    const map = {
      broadside: '侧舷齐射', ballista: '贯穿重弩', lightning: '链式落雷', dolphin: '追猎撕咬',
      tentacle: '缠绕拖拽', frost: '冰封减速', whirlpool: '漩涡牵引', cleaver: '回旋斩击',
      tether: '钩索收束', ricochet: '跳弹连击',
    };
    return map[id] || '初始武器';
  }

  _prepTap(x, y) {
    const hit = (r) => hitBox(r, x, y, 0, 44);
    const p = this._prepPanel;
    if (!p) return null;
    if (hit(this._prepClose) || hit(this._prepBack)) { this.closePrep(); this._lastSfx = 'ui_cancel'; return null; }
    if (hit(this._prepGo)) return this._prepConfirm();
    if (hit(this._prepPrev)) { this._tapFeedback('prepPrev'); this._prepFocusBy(-1); return null; }
    if (hit(this._prepNext)) { this._tapFeedback('prepNext'); this._prepFocusBy(1); return null; }
    if (hit(this._prepUse)) { this._tapFeedback('prepUse'); this._prepUseFocused(); return null; }
    for (let i = 0; i < (this._prepTabs || []).length; i++) {
      const tab = this._prepTabs[i];
      if (!hit(tab)) continue;
      if (this._prepTab !== tab.id) {
        this._prepTab = tab.id;
        this._prepMsg = '';
        this._lastSfx = 'ui_btn';
      }
      return null;
    }
    if (this._prepTab === 'trip') {
      if (hit(this._prepModeRow)) { this._tapFeedback('prepMode'); this._openModesFromPrep(); return null; }
      return null;
    }
    const pool = this._prepPool();
    const pageSize = Math.max(1, this._prepPageSize || 6);
    const totalPages = Math.max(1, Math.ceil(pool.length / pageSize));
    let page = Math.max(0, Math.min(totalPages - 1, this._prepWpnPage | 0));
    if (totalPages > 1) {
      if (this._prepWpnPrev && hitBox(this._prepWpnPrev, x, y, 0, 0)) {
        this._prepWpnPage = (page - 1 + totalPages) % totalPages;
        this._prepMsg = '';
        this._lastSfx = 'ui_btn';
        return null;
      }
      if (this._prepWpnNext && hitBox(this._prepWpnNext, x, y, 0, 0)) {
        this._prepWpnPage = (page + 1) % totalPages;
        this._prepMsg = '';
        this._lastSfx = 'ui_btn';
        return null;
      }
    }
    const items = pool.slice(page * pageSize, page * pageSize + pageSize);
    for (let i = 0; i < (this._prepWeaponRects || []).length; i++) {
      if (!hit(this._prepWeaponRects[i])) continue;
      const it = items[i];
      if (!it) return null;
      this._tapFeedback(`prepWpn${i}`);
      if (!it.unlocked) {
        const node = CONFIG.meta.upgrades[it.node] || {};
        this._prepMsg = `未解锁 · 在船坞解锁「${node.name || it.name}」`;
        this._lastSfx = 'ui_error';
        return null;
      }
      const maxN = (CONFIG.buildFocus && CONFIG.buildFocus.loadoutMax) || 2;
      const st = this.meta.toggleEquip(it.id);
      if (st === 'full') { this._prepMsg = `本局最多携带 ${maxN} 把初始武器 · 先卸下一把`; this._lastSfx = 'ui_error'; }
      else if (st === true) { this._prepMsg = `已携带 · ${it.name}`; this._lastSfx = 'ui_toggle'; }
      else if (st === false) { this._prepMsg = `已卸下 · ${it.name}`; this._lastSfx = 'ui_toggle'; }
      return null;
    }
    return null;
  }

  _prepDrawNav(ctx, r, dir, T) {
    if (!r) return;
    const id = dir < 0 ? 'prepPrev' : 'prepNext';
    const press = this.pressed && this.pressed.id === id;
    this._card(ctx, r.x, r.y + (press ? 1 : 0), r.w, r.h, { r: 12, active: press });
    const cx = r.x + r.w / 2, cy = r.y + r.h / 2 + (press ? 1 : 0);
    const ax = Math.min(9, r.w * 0.22), ay = Math.min(13, r.h * 0.2);
    ctx.save();
    ctx.strokeStyle = T.ink;
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - dir * ax, cy - ay);
    ctx.lineTo(cx + dir * ax, cy);
    ctx.lineTo(cx - dir * ax, cy + ay);
    ctx.stroke();
    ctx.restore();
  }

  _prepDrawUse(ctx, ship, inUse, T) {
    const r = this._prepUse;
    if (!r) return;
    const disabled = !ship.owned || !ship.selectable || inUse;
    const label = !ship.owned ? '未解锁' : inUse ? '当前在用' : '设为在用';
    const press = this.pressed && this.pressed.id === 'prepUse';
    this._card(ctx, r.x, r.y + (press ? 1 : 0), r.w, r.h, { active: !disabled, r: 10, alpha: disabled ? 0.8 : 1 });
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = !disabled ? T.accent : !ship.owned ? T.faint : T.dim;
    ctx.font = `bold ${this._prepCompact ? 11 : 12}px ${T.font}`;
    _snapText(ctx, label, r.x + r.w / 2, r.y + r.h / 2 + 1, r.w - 10);
  }

  _prepDrawWeapon(ctx, r, it, slot, equippedAny, T, tiny) {
    const press = this.pressed && this.pressed.id === `prepWpn${slot}`;
    this._card(ctx, r.x, r.y + (press ? 1 : 0), r.w, r.h, { active: it.equipped, r: 10, alpha: it.unlocked ? 1 : 0.58 });
    const er = Math.max(14, Math.min(tiny ? 19 : 34, (r.h - (tiny ? 14 : 26)) * 0.28));
    const ex = r.x + (tiny ? 10 : 14) + er;
    const ey = r.y + r.h / 2 + (press ? 1 : 0);
    ctx.save();
    ctx.beginPath();
    ctx.arc(ex, ey, er, 0, Math.PI * 2);
    ctx.fillStyle = it.equipped ? T.accentA(0.2) : (T.dark ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.05)');
    ctx.fill();
    ctx.strokeStyle = it.equipped ? T.accentA(0.8) : T.lineA(0.45);
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = !it.unlocked ? T.faint : it.equipped ? T.accent : T.inkSoft;
    ctx.font = `bold ${Math.round(er * 0.95)}px ${T.font}`;
    ctx.fillText(this._prepWeaponGlyph(it.id, it.name), ex, ey + 1);
    ctx.restore();

    const tx = ex + er + (tiny ? 8 : 12);
    const maxW = Math.max(24, r.x + r.w - (tiny ? 8 : 12) - tx);
    const showNote = !tiny && r.h >= 88;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = !it.unlocked ? T.faint : T.ink;
    const titleSize = tiny ? 12 : Math.max(15, Math.min(21, r.h * 0.085 + 5));
    const noteSize = Math.max(11, Math.min(13, r.h * 0.06 + 3));
    ctx.font = `bold ${titleSize.toFixed(1)}px ${T.font}`;
    _snapText(ctx, this._fitText(ctx, it.name, maxW - 4), tx, r.y + r.h * (showNote ? 0.36 : 0.4), maxW);
    if (showNote) {
      ctx.fillStyle = !it.unlocked ? T.faint : T.dim;
      ctx.font = `${noteSize.toFixed(1)}px ${T.font}`;
      _snapText(ctx, this._fitText(ctx, this._prepWeaponNote(it.id), maxW), tx, r.y + r.h * 0.58, maxW);
    }
    const status = !it.unlocked ? '未解锁 · 船坞' : it.equipped ? '已携带' : '点击携带';
    ctx.fillStyle = !it.unlocked ? T.faint : it.equipped ? T.accent : T.dim;
    ctx.font = `${tiny ? 10 : Math.min(12, Math.max(11, noteSize)).toFixed(1)}px ${T.font}`;
    _snapText(ctx, status, tx, r.y + r.h * (showNote ? 0.8 : 0.72), maxW);
    if (it.equipped) {
      ctx.fillStyle = T.accent;
      ctx.beginPath();
      ctx.arc(r.x + r.w - 12, r.y + 12, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    void equippedAny;
  }

  _renderPrep(ctx) {
    const T = theme();
    const w = this.w, h = this.h;
    if (!this._prepPanel) this._layoutPrep();
    const portrait = !!this._prepPortrait;
    const tiny = !!this._prepCompact;
    const pad = this._prepPad;
    const footY = this._prepFootY;
    const roster = this._shipRoster();
    if (!roster.length) return;
    this._normalizeShip();
    const selIdx = Math.max(0, Math.min(this.ships.length - 1, this.selectedShip));
    const selShip = this.ships[selIdx] || this.ships[0] || {};
    const curStage = this._shipStage();
    const focusIdx = Math.max(0, Math.min(roster.length - 1, this._prepFocus));
    const ship = roster[focusIdx] || roster[0];
    const modeItem = this._modeItem() || {};
    const maxN = (CONFIG.buildFocus && CONFIG.buildFocus.loadoutMax) || 2;
    const pool = this._prepPool();
    const pageSize = Math.max(1, this._prepPageSize || 6);
    const totalPages = Math.max(1, Math.ceil(pool.length / pageSize));
    const page = Math.max(0, Math.min(totalPages - 1, this._prepWpnPage | 0));
    this._prepWpnPage = page;
    const pageItems = pool.slice(page * pageSize, page * pageSize + pageSize);
    const equippedN = pool.filter((it) => it.equipped).length;
    const msgs = this._prepMsg;
    const inUse = !!ship.owned && selShip.id === ship.id;

    ctx.save();
    // 全屏独立界面底（不是弹窗面板）：先铺不透明底色，完全盖住主菜单
    const fullBg = ctx.createLinearGradient(0, 0, 0, h);
    fullBg.addColorStop(0, '#0b1d27');
    fullBg.addColorStop(0.52, '#071720');
    fullBg.addColorStop(1, '#040e15');
    ctx.fillStyle = fullBg;
    ctx.fillRect(0, 0, w, h);
    this._panel(ctx, 0, 0, w, h, 0);

    // ── 顶栏 ─────────────────────────────────────────────
    const headTitleY = portrait ? (tiny ? 33 : 54) : (tiny ? 34 : 56);
    this._kicker(ctx, '船 坞  ·  备 战', pad, portrait ? (tiny ? 11 : 22) : (tiny ? 10 : 22), T.accentA(0.62));
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = T.ink;
    ctx.font = `bold ${portrait ? (tiny ? 22 : 30) : (tiny ? 24 : 34)}px ${T.font}`;
    _snapText(ctx, '战前备战', pad, headTitleY);
    if (!portrait) {
      ctx.fillStyle = T.dim;
      ctx.font = '12px ' + T.font;
      _snapText(ctx, '左右箭头切换舰船 · 右侧配置初始装备与航程', pad + (tiny ? 122 : 176), headTitleY - 2, Math.max(80, w - pad * 2 - 300));
    }
    this._drawCloseX(ctx, this._prepClose, T);
    ctx.strokeStyle = T.lineA(0.24);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pad, this._prepHeaderH - 1);
    ctx.lineTo(w - pad, this._prepHeaderH - 1);
    ctx.stroke();

    // ── 左 / 上：舰船大展示（箭头轮换，不排缩略图）────────────────
    const hr = this._prepHero;
    this._card(ctx, hr.x, hr.y, hr.w, hr.h, { active: true, r: 14 });
    ctx.save();
    const gcx = hr.x + hr.w / 2, gcy = hr.y + hr.h * 0.5;
    const glow = ctx.createRadialGradient(gcx, gcy, 6, gcx, gcy, Math.max(hr.w, hr.h) * 0.46);
    glow.addColorStop(0, 'rgba(72,124,138,0.22)');
    glow.addColorStop(0.62, 'rgba(24,54,68,0.08)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.ellipse(gcx, gcy, hr.w * 0.46, hr.h * 0.43, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const nameX = hr.x + (portrait ? 14 : 20);
    const nameY = hr.y + (portrait ? (tiny ? 27 : 40) : (tiny ? 27 : 42));
    const kickerY = nameY - (tiny ? 15 : 24);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = T.accentA(0.85);
    ctx.font = `bold ${tiny ? 9 : 10}px ${T.font}`;
    const stTxt = !ship.owned ? ' · 未解锁' : inUse ? ' · 在用' : ' · 可选用';
    _snapText(ctx, `舰 船  ${String(focusIdx + 1).padStart(2, '0')} / ${String(roster.length).padStart(2, '0')}${stTxt}`, nameX, kickerY);
    ctx.fillStyle = ship.owned ? T.ink : T.faint;
    ctx.font = `bold ${portrait ? (tiny ? 22 : 30) : (tiny ? 24 : 34)}px ${T.font}`;
    const nameMaxW = hr.w - (portrait ? 28 : 40) - (this._prepUse ? this._prepUse.w + 18 : 100);
    _snapText(ctx, ship.name, nameX, nameY, Math.max(40, nameMaxW));

    const hideSub = portrait && tiny;
    if (!hideSub) {
      const subY = nameY + (tiny ? 16 : 22);
      ctx.fillStyle = !ship.owned ? E1.note : T.dim;
      ctx.font = `${tiny ? 10 : portrait ? 11 : 12}px ${T.font}`;
      const ul = !ship.owned ? this._shipUnlockInfo(ship) : null;
      const sub = ul ? `解锁：${ul.condition} · ${ul.progress}` : `特性：${ship.feature || ship.desc || '—'}`;
      _snapText(ctx, this._fitText(ctx, sub, hr.w - 40), nameX, subY, hr.w - 40);
    }

    const art = this._prepShipArt;
    this._drawShipStage(ctx, ship, curStage, art, { locked: !ship.owned, alpha: ship.owned ? 1 : 0.34, color: ship.tint });
    if (!ship.owned) this._shipLock(ctx, art.x + art.w / 2, art.y + art.h / 2, portrait ? 20 : 24, T.faint);

    this._prepDrawNav(ctx, this._prepPrev, -1, T);
    this._prepDrawNav(ctx, this._prepNext, 1, T);
    this._prepDrawUse(ctx, ship, inUse, T);

    // 舞台下沿三个数值
    const sr = this._prepStats;
    const st = this._shipStats(ship, this.meta.level('hull'), this.meta.level('sail'));
    const statItems = [['航速', `${st.speed}`], ['转向', st.turn.toFixed(1)], ['船体', `${st.hp}`]];
    ctx.save();
    ctx.strokeStyle = T.lineA(0.24);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(sr.x + 6, sr.y);
    ctx.lineTo(sr.x + sr.w - 6, sr.y);
    ctx.stroke();
    const cw3 = sr.w / 3;
    statItems.forEach(([k, v], i) => {
      const sx = sr.x + cw3 * (i + 0.5);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = T.dim;
      ctx.font = `${tiny ? 9 : 10}px ${T.font}`;
      _snapText(ctx, k, sx, sr.y + (tiny ? 9 : 13));
      ctx.fillStyle = ship.owned ? T.ink : T.faint;
      ctx.font = `bold ${tiny ? 14 : portrait ? 16 : 18}px ${T.font}`;
      _snapText(ctx, v, sx, sr.y + (tiny ? 23 : 34));
    });
    ctx.restore();

    // ── 右 / 下：分页签的选项区 ─────────────────────────────
    const tabs = this._prepTabs || [];
    for (let i = 0; i < tabs.length; i++) {
      const tab = tabs[i];
      const on = this._prepTab === tab.id;
      const press = this.pressed && this.pressed.id === `prepTab${tab.id}`;
      this._card(ctx, tab.x, tab.y + (press ? 1 : 0), tab.w, tab.h, { active: on, r: 10 });
      const cy = tab.y + tab.h / 2 + (press ? 1 : 0);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = on ? T.accent : T.faint;
      ctx.font = `bold 10px ${T.font}`;
      _snapText(ctx, tab.id === 'equip' ? '1' : '2', tab.x + (tiny ? 10 : 14), cy);
      const label = tab.id === 'equip'
        ? `初始装备 · ${equippedN}/${maxN}`
        : `航程 · ${modeItem.name || '单人清图'}`;
      ctx.fillStyle = on ? T.ink : T.dim;
      ctx.font = `bold ${tiny ? 12 : 14}px ${T.font}`;
      _snapText(ctx, this._fitText(ctx, label, tab.w - (tiny ? 34 : 42)), tab.x + (tiny ? 24 : 30), cy + 1, tab.w - (tiny ? 34 : 42));
      if (on) {
        ctx.fillStyle = T.accent;
        ctx.fillRect(tab.x + 10, tab.y + tab.h - 3, tab.w - 20, 2);
      }
    }

    const cr = this._prepContent;
    if (this._prepTab === 'trip') {
      // 航程页：只放模式与出航摘要
      const mr = this._prepModeRow;
      this._card(ctx, mr.x, mr.y, mr.w, mr.h, { r: 12 });
      const press = this.pressed && this.pressed.id === 'prepMode';
      const iconS = Math.min(mr.h - (tiny ? 18 : 28), tiny ? 46 : 66);
      const ix = mr.x + (tiny ? 12 : 16);
      const iy = mr.y + (mr.h - iconS) / 2 + (press ? 1 : 0);
      ctx.fillStyle = T.dark ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.05)';
      this._rrect(ctx, ix, iy, iconS, iconS, 10);
      ctx.fill();
      this._modeIcon(ctx, modeItem.id || 'solo', ix + iconS / 2, iy + iconS / 2, iconS * 0.62, T.ink);
      const tx = ix + iconS + (tiny ? 12 : 16);
      const textW = Math.max(60, mr.x + mr.w - 62 - tx);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = T.accentA(0.82);
      ctx.font = `bold 10px ${T.font}`;
      _snapText(ctx, '当 前 航 程', tx, mr.y + (tiny ? 20 : 28));
      ctx.fillStyle = T.ink;
      ctx.font = `bold ${tiny ? 18 : 24}px ${T.font}`;
      _snapText(ctx, modeItem.name || '单人清图', tx, mr.y + (tiny ? 43 : 58), textW);
      if (mr.h >= 72) {
        ctx.fillStyle = T.dim;
        ctx.font = `${tiny ? 10 : 12}px ${T.font}`;
        _snapText(ctx, this._fitText(ctx, modeItem.desc || '3 分钟一潮 · 一键起锚', textW), tx, mr.y + (tiny ? 63 : 84), textW);
      }
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = T.accentA(0.92);
      ctx.font = `bold ${tiny ? 11 : 12}px ${T.font}`;
      _snapText(ctx, '切换 ›', mr.x + mr.w - (tiny ? 12 : 16), mr.y + mr.h / 2 + 1);

      const cc = this._prepCarriedBox;
      this._card(ctx, cc.x, cc.y, cc.w, cc.h, { r: 12 });
      const carried = this._prepCarried();
      const names = carried.map((x) => `${x.name}${x.lv > 1 ? `×${x.lv}` : ''}`).join(' · ') || '舷侧火炮';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = T.accentA(0.86);
      ctx.font = `bold 10px ${T.font}`;
      _snapText(ctx, '本 局 携 带', cc.x + (tiny ? 12 : 16), cc.y + (tiny ? 19 : 24), cc.w * 0.5);
      ctx.textAlign = 'right';
      ctx.fillStyle = T.dim;
      ctx.font = '10px ' + T.font;
      _snapText(ctx, `${ship.name} · ${modeItem.name || '单人清图'}`, cc.x + cc.w - (tiny ? 12 : 16), cc.y + (tiny ? 19 : 24), cc.w * 0.5);
      ctx.textAlign = 'left';
      ctx.fillStyle = T.ink;
      ctx.font = `bold ${tiny ? 12 : 14}px ${T.font}`;
      const lines = this._wrap(ctx, names, cc.w - (tiny ? 24 : 32), Math.max(1, Math.min(3, Math.floor((cc.h - (tiny ? 44 : 58)) / 18))));
      const ly = cc.y + (tiny ? 40 : 48);
      lines.forEach((ln, i) => _snapText(ctx, ln, cc.x + (tiny ? 12 : 16), ly + i * (tiny ? 16 : 19), cc.w - (tiny ? 24 : 32)));
      if (!portrait && !tiny && cc.h >= 240) {
        const blockTop = Math.max(cc.y + 98, cc.y + cc.h * 0.32);
        ctx.strokeStyle = T.lineA(0.22);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cc.x + 16, blockTop - 16);
        ctx.lineTo(cc.x + cc.w - 16, blockTop - 16);
        ctx.stroke();
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.fillStyle = T.accentA(0.82);
        ctx.font = `bold 10px ${T.font}`;
        _snapText(ctx, '航 程 规 则', cc.x + 16, blockTop, cc.w - 32);
        const rules = [
          ['操作', '拖动转向 · 冲刺 · 风暴之眼（自动开火）'],
          ['节奏', '12.5 秒首次三选一 · 60 秒一局'],
          ['舰装', `第 ${curStage} 阶 ${SHIP_STAGE_NAMES[curStage]} · 随船体 / 风帆改造进阶`],
        ];
        rules.forEach(([k, v], i) => {
          const ry = blockTop + 26 + i * 24;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = T.dim;
          ctx.font = `11px ${T.font}`;
          _snapText(ctx, k, cc.x + 16, ry);
          ctx.fillStyle = T.inkSoft;
          ctx.font = `12px ${T.font}`;
          _snapText(ctx, this._fitText(ctx, v, cc.w - 86), cc.x + 62, ry, cc.w - 86);
        });
      }
      const tipY = cc.y + cc.h - (tiny ? 10 : 16);
      if (tipY > ly + Math.max(0, lines.length - 1) * (tiny ? 16 : 19) + 12) {
        ctx.fillStyle = msgs ? T.accent : T.dim;
        ctx.font = `${tiny ? 10 : 11}px ${T.font}`;
        const tip = msgs || `当前第 ${curStage} 阶 ${SHIP_STAGE_NAMES[curStage]} · 确认后按此配置出航`;
        _snapText(ctx, this._fitText(ctx, tip, cc.w - (tiny ? 24 : 32)), cc.x + (tiny ? 12 : 16), tipY, cc.w - (tiny ? 24 : 32));
      }
    } else {
      // 装备页：分页的武器大卡，不把所有东西塞在一起
      const hy = cr.y + (tiny ? 15 : 18);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = T.accentA(0.86);
      ctx.font = `bold ${tiny ? 10 : 11}px ${T.font}`;
      _snapText(ctx, `初始武器 · 选 1–${maxN} 把`, cr.x, hy);
      if (totalPages > 1 && this._prepWpnPrev && this._prepWpnNext) {
        ctx.textAlign = 'right';
        ctx.fillStyle = T.dim;
        ctx.font = `${tiny ? 10 : 11}px ${T.font}`;
        _snapText(ctx, `${page + 1} / ${totalPages}`, this._prepWpnPrev.x - 6, hy);
        const drawPageBtn = (r, dir, disabled) => {
          this._card(ctx, r.x, r.y, r.w, r.h, { r: 8, alpha: disabled ? 0.42 : 1 });
          const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
          const ax = Math.min(4, r.w * 0.16), ay = Math.min(6, r.h * 0.22);
          ctx.strokeStyle = disabled ? T.faint : T.ink;
          ctx.lineWidth = 1.5;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          ctx.moveTo(cx - dir * ax, cy - ay);
          ctx.lineTo(cx + dir * ax, cy);
          ctx.lineTo(cx - dir * ax, cy + ay);
          ctx.stroke();
        };
        drawPageBtn(this._prepWpnPrev, -1, page <= 0);
        drawPageBtn(this._prepWpnNext, 1, page >= totalPages - 1);
      }
      for (let i = 0; i < (this._prepWeaponRects || []).length; i++) {
        const r = this._prepWeaponRects[i];
        const it = pageItems[i];
        if (!it) continue;
        this._prepDrawWeapon(ctx, r, it, i, equippedN > 0, T, tiny);
      }
    }

    // ── 底部：返回 / 确认出航 ─────────────────────────────
    if (!portrait) {
      const carried = this._prepCarried();
      const names = carried.map((x) => `${x.name}${x.lv > 1 ? `×${x.lv}` : ''}`).join(' · ') || '舷侧火炮';
      const maxW = Math.max(80, this._prepBack.x - pad - 28);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = T.dim;
      ctx.font = '11px ' + T.font;
      _snapText(ctx, this._fitText(ctx, `本局携带：${names}`, maxW), pad, footY + this._prepBack.h / 2, maxW);
    }
    this._actionBtn(ctx, this._prepBack, '返回', 'ghost', portrait ? 13 : 14);
    this._actionBtn(ctx, this._prepGo, '确认出航', 'primary', portrait ? 14 : 15);

    if (msgs) {
      ctx.save();
      ctx.font = `${tiny ? 10 : 11}px ${T.font}`;
      if (portrait) {
        const tw = Math.min(w - pad * 2, ctx.measureText(msgs).width + 24);
        const bx = (w - tw) / 2, by = footY - (tiny ? 26 : 30);
        ctx.fillStyle = 'rgba(4,12,18,0.92)';
        this._rrect(ctx, bx, by, tw, tiny ? 22 : 24, 12);
        ctx.fill();
        ctx.strokeStyle = T.lineA(0.35);
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = T.accent;
        _snapText(ctx, this._fitText(ctx, msgs, tw - 16), w / 2, by + (tiny ? 12 : 13));
      } else {
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = T.accent;
        const maxW = Math.max(80, this._prepBack.x - pad - 28);
        _snapText(ctx, this._fitText(ctx, msgs, maxW), this._prepBack.x - 18, footY + this._prepBack.h / 2, maxW);
      }
      ctx.restore();
    }
    ctx.restore();
  }

  _layoutShipViewer() {
    const w = this.w, h = this.h;
    const portrait = this._portrait;
    const pw = portrait ? Math.max(300, w - 20) : Math.min(1120, w - 48);
    const ph = portrait ? Math.max(420, h - 20) : Math.min(700, h - 48);
    const p = { x: (w - pw) / 2, y: (h - ph) / 2, w: pw, h: ph };
    this._shipPanel = p;
    this._shipPad = portrait ? 16 : 28;
    
    
    const short = !portrait && ph < 520;
    this._shipShort = short;
    const pad = this._shipPad;
    this._shipClose = { x: p.x + p.w - 42, y: p.y + 12, w: 30, h: 30 };

    if (portrait) {
      const cols = 3, gap = 6, ch = 44;
      const cw = (p.w - pad * 2 - gap * (cols - 1)) / cols;
      this._shipRosterRects = [];
      for (let i = 0; i < 5; i++) {
        const r = Math.floor(i / cols), c = i % cols;
        this._shipRosterRects.push({ x: p.x + pad + c * (cw + gap), y: p.y + 96 + r * (ch + gap), w: cw, h: ch });
      }
      const rosterBottom = p.y + 96 + 2 * ch + gap;
      const footerH = 44;
      const footerY = p.y + p.h - pad - footerH;
      this._shipCompactPortrait = p.h < 640;
      if (this._shipCompactPortrait) {
        
        const stageH = 92;
        const stageY = footerY - 10 - stageH;
        const mainY = rosterBottom + 10;
        const mainH = Math.max(140, stageY - 10 - mainY);
        const leftW = Math.floor((p.w - pad * 2 - 10) * 0.48);
        this._shipPortraitBox = { x: p.x + pad, y: mainY, w: leftW, h: mainH };
        this._shipStatsBox = { x: p.x + pad + leftW + 10, y: mainY, w: p.w - pad * 2 - leftW - 10, h: mainH };
        const sw = (p.w - pad * 2 - 12) / 3;
        this._shipStageRects = [0, 1, 2].map((i) => ({ x: p.x + pad + i * (sw + 6), y: stageY, w: sw, h: stageH }));
      } else {
        const statsH = 196;
        const statsY = footerY - 12 - statsH;
        const stageH = 104;
        const stageY = statsY - 12 - stageH;
        const portY = rosterBottom + 12;
        this._shipPortraitBox = { x: p.x + pad, y: portY, w: p.w - pad * 2, h: Math.max(150, stageY - 12 - portY) };
        const sw = (p.w - pad * 2 - 12) / 3;
        this._shipStageRects = [0, 1, 2].map((i) => ({ x: p.x + pad + i * (sw + 6), y: stageY, w: sw, h: stageH }));
        this._shipStatsBox = { x: p.x + pad, y: statsY, w: p.w - pad * 2, h: statsH };
      }
      const bw = Math.min(176, p.w - pad * 2 - 120);
      this._shipUse = { x: p.x + (p.w - bw) / 2, y: footerY, w: bw, h: footerH };
      this._shipPrev = { x: p.x + pad, y: footerY, w: 44, h: footerH };
      this._shipNext = { x: p.x + p.w - pad - 44, y: footerY, w: 44, h: footerH };
    } else if (short) {
      
      const gap = 8, ch = 52;
      const cw = (p.w - pad * 2 - gap * 4) / 5;
      this._shipRosterRects = [];
      for (let i = 0; i < 5; i++) this._shipRosterRects.push({ x: p.x + pad + i * (cw + gap), y: p.y + 84, w: cw, h: ch });
      const footerH = 40;
      const footerY = p.y + p.h - 12 - footerH;
      const mainY = p.y + 84 + ch + 12;
      const mainH = footerY - 10 - mainY;
      const leftW = (p.w - pad * 2) * 0.5;
      this._shipPortraitBox = null;
      const sw = (leftW - 12) / 3;
      this._shipStageRects = [0, 1, 2].map((i) => ({ x: p.x + pad + i * (sw + 6), y: mainY, w: sw, h: mainH }));
      const rx = p.x + pad + leftW + 22, rw = p.w - pad * 2 - leftW - 22;
      this._shipStatsBox = { x: rx, y: mainY, w: rw, h: mainH };
      const bw = Math.min(180, rw);
      this._shipUse = { x: rx + rw - bw, y: footerY, w: bw, h: footerH };
      this._shipPrev = { x: p.x + pad, y: footerY, w: 44, h: footerH };
      this._shipNext = { x: p.x + pad + 50, y: footerY, w: 44, h: footerH };
    } else {
      
      const gap = 10, ch = 56;
      const cw = (p.w - pad * 2 - gap * 4) / 5;
      this._shipRosterRects = [];
      for (let i = 0; i < 5; i++) this._shipRosterRects.push({ x: p.x + pad + i * (cw + gap), y: p.y + 104, w: cw, h: ch });
      const footerH = 44;
      const footerY = p.y + p.h - pad - footerH;
      const mainY = p.y + 104 + ch + 18;
      const mainH = footerY - 12 - mainY;
      const leftW = (p.w - pad * 2) * 0.45;
      this._shipPortraitBox = { x: p.x + pad, y: mainY, w: leftW, h: mainH * 0.62 };
      const stageY = mainY + this._shipPortraitBox.h + 12;
      const stageH = mainH - this._shipPortraitBox.h - 12;
      const sw = (leftW - 12) / 3;
      this._shipStageRects = [0, 1, 2].map((i) => ({ x: p.x + pad + i * (sw + 6), y: stageY, w: sw, h: stageH }));
      const rx = p.x + pad + leftW + 22, rw = p.w - pad * 2 - leftW - 22;
      this._shipStatsBox = { x: rx, y: mainY, w: rw, h: mainH };
      const bw = Math.min(190, rw);
      this._shipUse = { x: rx + rw - bw, y: footerY, w: bw, h: footerH };
      this._shipPrev = { x: p.x + pad, y: footerY, w: 44, h: footerH };
      this._shipNext = { x: p.x + pad + 50, y: footerY, w: 44, h: footerH };
    }
  }

  _openShipViewer() {
    this._closeModals('showShipViewer');
    this.showShipViewer = true;
    this._warmP20('ships');
    try { if (this.archive) this.archive.reload(); } catch (e) {  }
    try {
      if (!this._worldSave) this._worldSave = new WorldSave();
      this._worldSave.reload();
    } catch (e) {  }
    this._normalizeShip();
    this._shipRosterCache = this._buildShipRoster();
    this.shipFocus = Math.max(0, Math.min(this._shipRosterCache.length - 1, this.selectedShip));
    this.shipStageView = this._shipStage();
    this._shipMsg = '';
    return null;
  }

  _shipRoster() {
    if (!this._shipRosterCache) {
      try {
        if (!this._worldSave) this._worldSave = new WorldSave();
        this._worldSave.reload();
      } catch (e) {  }
      this._shipRosterCache = this._buildShipRoster();
    }
    return this._shipRosterCache;
  }

  _buildShipRoster() {
    return this.ships.map((s) => {
      const def = CONFIG.ships.find((x) => x.id === s.id) || {};
      const kit = def.kit || {};
      const kitNames = Object.keys(kit).map((k) => (CONFIG.weapons[k] && CONFIG.weapons[k].name) || '').filter(Boolean);
      const bpId = def.blueprint || s.blueprint || null;
      let owned = true;
      let unlock = '';
      if (bpId) {
        const region = regionForBlueprint(bpId);
        owned = false;
        try {
          owned = !!(this._worldSave && this._worldSave.hasBlueprint && this._worldSave.hasBlueprint(bpId));
        } catch (e) { owned = false; }
        unlock = region ? `首通「${region.name}」` : '大世界图纸';
      }
      return {
        id: s.id, name: s.name, art: s.art || 'shipMainHull', mark: s.mark || s.id,
        desc: def.desc || s.desc || '',
        kit, kitNames, perk: null,
        owned, selectable: owned,
        tint: C.boneDim,
        feature: def.feature || s.feature || def.desc || s.desc || '',
        unlock,
        blueprint: bpId,
      };
    });
  }

  _shipDefOwned(s) {
    const bpId = s && (s.blueprint || (CONFIG.ships.find((x) => x.id === s.id) || {}).blueprint);
    if (!bpId) return true;
    try {
      if (!this._worldSave) this._worldSave = new WorldSave();
      this._worldSave.reload();
      return !!(this._worldSave.hasBlueprint && this._worldSave.hasBlueprint(bpId));
    } catch (e) { return false; }
  }

  
  _shipUnlockText(ship) {
    const bpId = ship && (ship.blueprint || (CONFIG.ships.find((x) => x.id === ship.id) || {}).blueprint);
    if (!bpId) return (ship && ship.unlock) || '';
    const region = regionForBlueprint(bpId);
    if (!region) return (ship && ship.unlock) || '大世界图纸';
    let rst = null;
    try {
      if (!this._worldSave) this._worldSave = new WorldSave();
      this._worldSave.reload();
      rst = this._worldSave.region(region.id);
    } catch (e) { rst = null; }
    if (!rst || rst.state === 'unknown') return `差1条线索定位${region.name}`;
    if (!rst.cleared) return `差首通${region.name}(${rst.progress | 0}/${WORLD.surveyMax})`;
    return `差首通奖励${region.name}`;
  }

  
  _shipUnlockInfo(ship) {
    const bpId = ship && (ship.blueprint || (CONFIG.ships.find((x) => x.id === ship.id) || {}).blueprint);
    if (!bpId) return { condition: '默认开放', progress: '已解锁', ratio: 1, unlocked: true };
    const region = regionForBlueprint(bpId);
    if (!region) return { condition: '大世界图纸', progress: ship.owned ? '已解锁' : '0/1', ratio: ship.owned ? 1 : 0, unlocked: !!ship.owned };
    let rst = null;
    try {
      if (!this._worldSave) this._worldSave = new WorldSave();
      this._worldSave.reload();
      rst = this._worldSave.region(region.id);
    } catch (e) { rst = null; }
    if (ship.owned) return { condition: `首通「${region.name}」`, progress: '已解锁', ratio: 1, unlocked: true };
    if (!rst || rst.state === 'unknown') {
      return { condition: `先追查线索定位「${region.name}」`, progress: '0/1', ratio: 0, unlocked: false };
    }
    const prog = Math.max(0, Math.min(WORLD.surveyMax, rst.progress | 0));
    if (!rst.cleared) {
      return { condition: `首通「${region.name}」`, progress: `${prog}/${WORLD.surveyMax}`, ratio: prog / WORLD.surveyMax, unlocked: false };
    }
    return { condition: `领取首通奖励「${region.name}」`, progress: '1/1', ratio: 1, unlocked: false };
  }

  _shipStageProgress() {
    const info = this._shipStageInfo();
    if (!info.next) return { text: '已达第 3 阶 · 外观齐全', ratio: 1, next: 0 };
    if (info.inRun) {
      return {
        text: `下一阶第 ${info.next} 阶 · 局内成长：等级 ${SHIP_GROWTH.level[info.next - 1]} / 龙骨 Lv${SHIP_GROWTH.keel[info.next - 1]}`,
        ratio: 0, next: info.next,
      };
    }
    const need = Math.max(1, info.next - 1);
    const h = Math.min(this.meta.level('hull'), need);
    const sl = Math.min(this.meta.level('sail'), need);
    const ratio = (h + sl) / (need * 2);
    const mat = info.items && info.items.length ? info.items.join(' + ') : '材料已备齐';
    return {
      text: `下一阶第 ${info.next} 阶 · ${mat}${info.relics ? ` · 遗物 × ${info.relics}` : ''} · 进度 ${Math.round(ratio * 100)}%`,
      ratio, next: info.next,
    };
  }

  
  _normalizeShip() {
    const s = this.ships[this.selectedShip];
    if (!s || !this._shipDefOwned(s)) {
      this.selectedShip = 0;
      const fallback = (this.ships[0] || {}).id || 'sail';
      if (this.meta && this.meta.shipId && this.meta.shipId() !== fallback && this.meta.setShip) this.meta.setShip(fallback);
    }
  }

  currentShipId() {
    this._normalizeShip();
    return (this.ships[this.selectedShip] || {}).id || 'sail';
  }

  _shipInUse(ship) {
    const cur = this.ships[this.selectedShip];
    return !!(ship && ship.selectable && cur && cur.id === ship.id);
  }

  
  
  _shipStage() {
    const h = this.meta.level('hull'), s = this.meta.level('sail');
    return Math.max(1, Math.min(SHIP_GROWTH.startCap, 1 + Math.min(h, s)));
  }

  _shipStageInfo() {
    const cur = this._shipStage();
    const h = this.meta.level('hull'), s = this.meta.level('sail');
    if (cur >= SHIP_GROWTH.maxStage) return { cur, next: 0, nextLevels: null, relics: 0, items: [] };
    
    if (cur + 1 >= SHIP_GROWTH.maxStage) {
      return { cur, next: cur + 1, inRun: true, nextLevels: null, relics: 0, items: [] };
    }
    const target = cur;
    const nextLevels = { hull: Math.max(h, target), sail: Math.max(s, target) };
    let relics = 0;
    const items = [];
    for (const id of ['hull', 'sail']) {
      const lv = this.meta.level(id);
      if (lv >= target) continue;
      const u = CONFIG.meta.upgrades[id];
      for (let i = lv; i < target; i++) relics += (u.cost && u.cost[i]) || 0;
      items.push(u.name);
    }
    return { cur, next: cur + 1, nextLevels, relics, items };
  }

  _shipStats(ship, hullLv, sailLv) {
    const S = CONFIG.ship, M = CONFIG.meta.upgrades, perk = ship.perk || {};
    const speed = Math.round(S.maxSpeed * (1 + M.sail.per * sailLv) * (1 + (perk.speed || 0)));
    const turn = S.turnMax * (1 + (perk.turn || 0));
    const hp = Math.round(S.hp + M.hull.per * hullLv + (perk.hull ? S.hp * perk.hull : 0));
    return { speed, turn, hp };
  }

  _shipFocusBy(delta) {
    const roster = this._shipRoster();
    if (!roster.length) return;
    this.shipFocus = (this.shipFocus + delta + roster.length) % roster.length;
    this.shipStageView = this._shipStage();
    this._shipMsg = '';
  }

  _shipUseFocused() {
    const ship = this._shipRoster()[this.shipFocus];
    if (!ship) return;
    if (!ship.owned || !ship.selectable) {
      this._shipMsg = `未解锁 · ${ship.unlock || '先取得图纸'}`;
      return;
    }
    const idx = this.ships.findIndex((s) => s.id === ship.id);
    if (idx >= 0) {
      this.selectedShip = idx;
      if (this.meta && this.meta.setShip) this.meta.setShip(ship.id);
      this._shipMsg = '已设为在用';
      try { tt.setStorageSync(SHIP_KEY, JSON.stringify({ v: 1, id: ship.id })); } catch (e) {  }
    }
  }

  _shipViewerTap(x, y) {
    const hit = (r) => hitBox(r, x, y, 0, 44);
    if (hit(this._shipClose)) { this.showShipViewer = false; return null; }
    if (hit(this._shipPrev)) { this._shipFocusBy(-1); return null; }
    if (hit(this._shipNext)) { this._shipFocusBy(1); return null; }
    if (hit(this._shipUse)) { this._shipUseFocused(); return null; }
    for (let i = 0; i < (this._shipRosterRects || []).length; i++) {
      if (!hit(this._shipRosterRects[i])) continue;
      this.shipFocus = i;
      this.shipStageView = this._shipStage();
      this._shipMsg = '';
      return null;
    }
    for (let i = 0; i < (this._shipStageRects || []).length; i++) {
      if (!hit(this._shipStageRects[i])) continue;
      this.shipStageView = i + 1;
      return null;
    }
    const p = this._shipPanel;
    if (!p || x < p.x || x > p.x + p.w || y < p.y || y > p.y + p.h) this.showShipViewer = false;
    return null;
  }

  _renderShipViewer(ctx) {
    const T = theme();
    const p = this._shipPanel;
    if (!p) return;
    const roster = this._shipRoster();
    if (!roster.length) return;
    this.shipFocus = Math.max(0, Math.min(roster.length - 1, this.shipFocus));
    const ship = roster[this.shipFocus];
    const curStage = this._shipStage();
    const stage = Math.max(1, Math.min(3, this.shipStageView || curStage));
    this.shipStageView = stage;
    const pad = this._shipPad;
    const portrait = this._portrait;

    ctx.save();
    ctx.fillStyle = T.scrim;
    ctx.fillRect(0, 0, this.w, this.h);
    this._panel(ctx, p.x, p.y, p.w, p.h, 20);

    this._kicker(ctx, '船 型  ·  船 阶', p.x + pad, p.y + (portrait ? 26 : this._shipShort ? 24 : 30), T.accentA(0.64));
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = T.ink;
    ctx.font = `bold ${portrait ? 28 : this._shipShort ? 26 : 34}px ${T.font}`;
    _snapText(ctx, '船型', p.x + pad, p.y + (portrait ? 62 : this._shipShort ? 54 : 72));
    ctx.fillStyle = T.dim;
    ctx.font = `${portrait ? 11 : 12}px ${T.font}`;
    const coopNote = (this._modeItem() || {}).id === 'coop';
    const shipSub = coopNote ? '同屏双人 · 两船同型' : '逐阶看构件；蓝图船解锁后可设为在用';
    if (this._shipShort) {
      
      _snapText(ctx, shipSub, p.x + pad + 96, p.y + 52, p.w - pad * 2 - 140);
    } else {
      _snapText(ctx, shipSub, p.x + pad, p.y + (portrait ? 80 : 94), p.w - pad * 2 - 50);
    }

    roster.forEach((s, i) => this._renderShipRosterCard(ctx, this._shipRosterRects[i], s, i, curStage));
    this._renderShipPortrait(ctx, ship, this._shipPortraitBox, curStage, stage);
    this._shipStageRects.forEach((r, i) => this._renderShipStageCard(ctx, r, ship, i + 1, curStage, stage));
    this._renderShipStats(ctx, ship, this._shipStatsBox, curStage);
    this._drawShipNav(ctx, this._shipPrev, -1, T);
    this._drawShipNav(ctx, this._shipNext, 1, T);
    this._renderShipUseButton(ctx, ship, T);
    this._drawCloseX(ctx, this._shipClose, T);
    ctx.restore();
  }

  _renderShipRosterCard(ctx, r, ship, idx, curStage) {
    if (!r) return;
    const T = theme();
    const on = idx === this.shipFocus;
    this._card(ctx, r.x, r.y, r.w, r.h, { active: on, r: 8 });
    const compact = r.w < 130;
    const th = r.h - 12;
    const tw = Math.min(r.w * 0.34, th * 0.46);
    const box = { x: r.x + 7, y: r.y + 6, w: tw, h: th };
    this._drawShipStage(ctx, ship, curStage, box, { locked: !ship.owned, alpha: ship.owned ? 0.95 : 0.32, color: ship.tint });
    const tx = r.x + 7 + tw + 8;
    const maxW = r.x + r.w - 8 - tx;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = on ? T.ink : T.inkSoft;
    ctx.font = `bold ${compact ? 10 : 12}px ${T.font}`;
    _snapText(ctx, ship.name, tx, r.y + r.h * 0.38, Math.max(20, maxW));
    const inUse = this._shipInUse(ship);
    const mlv = this._masteryOf(ship.id).level;
    const status = `${inUse ? '在用' : !ship.owned ? '未解锁' : ship.selectable ? '可切换' : '图纸船'} · Lv${mlv}`;
    ctx.fillStyle = inUse ? T.accent : !ship.owned ? T.faint : T.dim;
    ctx.font = `${compact ? 9 : 10}px ${T.font}`;
    _snapText(ctx, status, tx, r.y + r.h * 0.68, Math.max(20, maxW));
  }

  _renderShipPortrait(ctx, ship, box, curStage, stage) {
    if (!box) return;
    const T = theme();
    this._card(ctx, box.x, box.y, box.w, box.h, { active: true, r: 14 });
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = T.ink;
    ctx.font = `bold ${this._portrait ? 18 : 22}px ${T.font}`;
    _snapText(ctx, ship.name, box.x + 14, box.y + 26, box.w - 110);
    const inUse = this._shipInUse(ship);
    const badge = inUse ? '在用' : !ship.owned ? '未解锁' : ship.selectable ? '可选' : '图纸';
    ctx.textAlign = 'right';
    ctx.fillStyle = inUse ? T.accent : !ship.owned ? T.faint : T.dim;
    ctx.font = `${this._portrait ? 10 : 11}px ${T.font}`;
    _snapText(ctx, badge, box.x + box.w - 14, box.y + 24);

    const hullBox = { x: box.x + 14, y: box.y + 38, w: box.w - 28, h: box.h - 96 };
    this._drawShipStage(ctx, ship, stage, hullBox, { locked: !ship.owned, alpha: ship.owned ? 1 : 0.42, color: ship.tint });
    const narrow = box.w < 180;
    const unlock = this._shipUnlockInfo(ship);
    if (!ship.owned) {
      this._shipLock(ctx, box.x + box.w / 2, box.y + box.h * 0.40, 18, T.faint);
      Bar(ctx, { x: box.x + 16, y: box.y + box.h - 42, w: Math.max(30, box.w - 32), h: 7 }, {
        value: unlock.ratio, danger: true, ticks: 3, frameWidth: 1.1,
      });
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = E1.note;
      ctx.font = `${this._portrait ? 10 : 11}px ${T.font}`;
      const cond = narrow ? `未解锁 · ${unlock.progress}` : `解锁：${unlock.condition} · ${unlock.progress}`;
      _snapText(ctx, cond, box.x + box.w / 2, box.y + box.h - 16, box.w - 12);
    } else {
      Bar(ctx, { x: box.x + 16, y: box.y + box.h - 42, w: Math.max(30, box.w - 32), h: 7 }, {
        value: curStage / 3, ticks: 3, frameWidth: 1.1, fill: C.brass,
      });
      const label = narrow
        ? (stage === curStage ? `当前·${curStage}阶 ${SHIP_STAGE_NAMES[curStage]}` : `预览·${stage}阶 ${SHIP_STAGE_NAMES[stage]}`)
        : (stage === curStage
          ? `当前 · 第 ${curStage} 阶 · ${SHIP_STAGE_NAMES[curStage]}`
          : `预览 · 第 ${stage} 阶 · ${SHIP_STAGE_NAMES[stage]}`);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = stage === curStage ? E1.accent : E1.note;
      ctx.font = `${this._portrait ? 10 : 11}px ${T.font}`;
      _snapText(ctx, label, box.x + box.w / 2, box.y + box.h - 16, box.w - 12);
    }
  }

  _renderShipStageCard(ctx, r, ship, stage, curStage, viewStage) {
    if (!r) return;
    const T = theme();
    const current = stage === curStage;
    const viewing = stage === viewStage;
    this._card(ctx, r.x, r.y, r.w, r.h, { active: viewing, r: 8 });
    const labelH = r.h >= 100 ? 28 : 22;
    const box = { x: r.x + 7, y: r.y + 5, w: r.w - 14, h: r.h - labelH - 8 };
    this._drawShipStage(ctx, ship, stage, box, {
      locked: !ship.owned,
      alpha: !ship.owned ? 0.30 : stage <= curStage ? 0.95 : 0.50,
      color: ship.tint,
    });
    const narrow = r.w < 128;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = viewing ? E1.bright : E1.note;
    ctx.font = `bold ${narrow ? 10 : 12}px ${T.font}`;
    const label = narrow ? `${stage}阶 ${SHIP_STAGE_NAMES[stage]}` : `第 ${stage} 阶 · ${SHIP_STAGE_NAMES[stage]}`;
    _snapText(ctx, label, r.x + 8, r.y + r.h - (narrow ? 10 : 16), r.w - (narrow ? 16 : 38));
    if (current) {
      ctx.textAlign = 'right';
      ctx.fillStyle = E1.accent;
      ctx.font = `10px ${T.font}`;
      _snapText(ctx, '当前', r.x + r.w - 8, r.y + (narrow ? 14 : r.h - 16));
    }
    if (r.h >= 98 && !narrow) {
      ctx.textAlign = 'left';
      ctx.fillStyle = E1.dim;
      ctx.font = `10px ${T.font}`;
      _snapText(ctx, SHIP_STAGE_PARTS[stage].length ? SHIP_STAGE_PARTS[stage].join(' · ') : '无外挂构件',
        r.x + 8, r.y + r.h - 4, r.w - 16);
    }
  }

  _renderShipStats(ctx, ship, box, curStage) {
    if (!box) return;
    const T = theme();
    const portrait = this._portrait;
    const narrow = box.w < 180;
    const pad = narrow ? 9 : 14;
    const locked = !ship.owned;
    const st = this._shipStats(ship, this.meta.level('hull'), this.meta.level('sail'));
    const info = this._shipStageInfo();
    const nx = info.next && info.nextLevels
      ? this._shipStats(ship, info.nextLevels.hull, info.nextLevels.sail) : null;
    this._card(ctx, box.x, box.y, box.w, box.h, { r: 12 });

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = locked ? T.faint : T.accentA(0.72);
    ctx.font = `10px ${T.font}`;
    _snapText(ctx, locked ? '解 锁 后 生 效' : '当 前 数 值 · 已解锁', box.x + pad, box.y + 20);
    const colCur = box.x + box.w * (narrow ? 0.64 : 0.56), colNext = box.x + box.w * (narrow ? 0.88 : 0.82);
    ctx.textAlign = 'center';
    ctx.fillStyle = E1.note;
    ctx.font = `10px ${T.font}`;
    _snapText(ctx, '当前', colCur, box.y + 20);
    _snapText(ctx, info.next ? (narrow ? '下阶' : '下一阶') : '已到顶', colNext, box.y + 20);

    const rowH = this._shipShort ? 20 : narrow ? 17 : portrait ? 21 : 30;
    const top = box.y + (this._shipShort ? 28 : narrow ? 32 : 34);
    const rows = [
      ['航速', `${st.speed}`, nx ? `${nx.speed}` : ''],
      ['转向', st.turn.toFixed(1), nx ? nx.turn.toFixed(1) : ''],
      ['船体', `${st.hp}`, nx ? `${nx.hp}` : ''],
    ];
    rows.forEach(([k, v, nv], i) => {
      const y = top + i * rowH;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = E1.note;
      ctx.font = `${portrait ? 10 : 11}px ${T.font}`;
      _snapText(ctx, k, box.x + pad, y, box.w * (narrow ? 0.34 : 0.3));
      ctx.textAlign = 'center';
      ctx.fillStyle = locked ? E1.dim : E1.ink;
      ctx.font = `bold ${narrow ? 11 : portrait ? 12 : 14}px ${T.font}`;
      _snapText(ctx, v, colCur, y);
      ctx.textAlign = 'center';
      ctx.fillStyle = nv && nv !== v ? E1.accent : E1.dim;
      ctx.font = `${narrow ? 10 : portrait ? 11 : 12}px ${T.font}`;
      _snapText(ctx, nv || '—', colNext, y);
    });

    let y = top + 3 * rowH;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = E1.note;
    ctx.font = `${narrow ? 10 : portrait ? 10 : 11}px ${T.font}`;
    _snapText(ctx, '特性', box.x + pad, y);
    ctx.fillStyle = locked ? E1.dim : E1.inkSoft;
    ctx.font = `${narrow ? 10 : portrait ? 10 : 11}px ${T.font}`;
    if (narrow) {
      ctx.textAlign = 'left';
      const fls = this._wrap(ctx, ship.feature || '—', box.w - pad * 2, 2);
      fls.forEach((ln, i) => _snapText(ctx, ln, box.x + pad, y + 14 + i * 13, box.w - pad * 2));
      y += 14 + Math.max(1, fls.length) * 13 + 16;
    } else {
      _snapText(ctx, ship.feature || '—', box.x + box.w * 0.28, y, box.x + box.w - pad - box.x - box.w * 0.28);
      y += portrait ? 18 : 22;
    }
    const masteryH = narrow ? 58 : 66;
    const masteryBox = { x: box.x + pad - 2, y: box.y + box.h - masteryH - 6, w: box.w - pad * 2 + 4, h: masteryH };
    if (this._shipShort) {
      const ms = this._masteryOf(ship.id);
      const sy = box.y + box.h - 24;
      ctx.save();
      ctx.fillStyle = T.lineA(0.25);
      ctx.fillRect(box.x + pad, sy - 13, box.w - pad * 2, 1);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = T.accentA(0.95);
      ctx.font = `bold 9px ${T.font}`;
      _snapText(ctx, `熟练度 Lv${ms.level}/5「${ms.curName}」`, box.x + pad, sy, box.w - pad * 2 - 48);
      ctx.textAlign = 'right';
      ctx.fillStyle = T.dim;
      ctx.font = `9px ${T.font}`;
      _snapText(ctx, ms.maxed ? `${ms.xp} 满级` : `${ms.xp}/${ms.nextXp}`, box.x + box.w - pad, sy);
      ctx.textAlign = 'left';
      ctx.fillStyle = T.dim;
      ctx.font = `9px ${T.font}`;
      const l2 = ms.maxed
        ? '已达 5 级 · 全部涂装与构件齐全'
        : `下一级 Lv${ms.nextLevel}「${ms.nextName}」· 还需 ${ms.need} 经验 · ${ms.nextRewardText}`;
      _snapText(ctx, this._fitText(ctx, l2, box.w - pad * 2), box.x + pad, sy + 13, box.w - pad * 2);
      ctx.restore();
      return;
    }
    if (!locked && ship.kitNames && ship.kitNames.length && !narrow) {
      ctx.fillStyle = T.faint;
      ctx.font = `10px ${T.font}`;
      _snapText(ctx, `开局：${ship.kitNames.join(' / ')}`, box.x + pad, y, box.w - pad * 2);
      y += portrait ? 16 : 20;
    }

    const ny = y + 6;
    const nh = box.y + box.h - 12 - ny - masteryH - 6;
    const tx = box.x + pad + 2;
    const tw = box.w - pad * 2 - 8;
    const fsm = narrow ? 10 : portrait ? 10 : 11;
    if (nh > 18) {
    ctx.fillStyle = T.dark ? tokAlpha(C.bone, 0.04) : tokAlpha(C.inkWash, 0.04);
    this._rrect(ctx, box.x + pad - 4, ny, box.w - pad * 2 + 8, nh, 2);
    ctx.fill();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    if (locked) {
      ctx.fillStyle = E1.note;
      ctx.font = `${fsm}px ${T.font}`;
      const ul = this._shipUnlockInfo(ship);
      const ulTxt = narrow ? `未解锁 ${ul.progress}` : `未解锁 · ${ul.condition} · ${ul.progress}`;
      _snapText(ctx, this._fitText(ctx, ulTxt, tw), tx, ny + 7);
      if (ship.desc && !narrow) {
        ctx.fillStyle = E1.dim;
        ctx.font = `10px ${T.font}`;
        _snapText(ctx, this._fitText(ctx, ship.desc, tw), tx, ny + 23);
      }
    } else if (!info.next) {
      ctx.fillStyle = E1.accent;
      ctx.font = `bold ${fsm}px ${T.font}`;
      _snapText(ctx, narrow ? '3 阶 · 构件齐全' : '第 3 阶 · 构件齐全', tx, ny + 7);
      ctx.fillStyle = E1.dim;
      ctx.font = `10px ${T.font}`;
      _snapText(ctx, this._fitText(ctx, `已加：${SHIP_STAGE_PARTS[3].join(' / ')}`, tw), tx, ny + 23);
    } else {
      ctx.fillStyle = E1.accent;
      ctx.font = `bold ${fsm}px ${T.font}`;
      _snapText(ctx, this._fitText(ctx, narrow ? `下阶·${SHIP_STAGE_NAMES[info.next]}` : `下一阶 · 第 ${info.next} 阶 ${SHIP_STAGE_NAMES[info.next]}`, tw), tx, ny + 7);
      ctx.fillStyle = E1.note;
      ctx.font = `${portrait ? 9 : 10}px ${T.font}`;
      _snapText(ctx, this._fitText(ctx, `新增：${SHIP_STAGE_PARTS[info.next].join(' / ')}`, tw), tx, ny + 23);
      if (!narrow) {
        ctx.fillStyle = E1.paper;
        ctx.font = `${portrait ? 9 : 10}px ${T.font}`;
        const sp = this._shipStageProgress();
        _snapText(ctx, this._fitText(ctx, sp.text, tw), tx, ny + 39);
      }
    }
    
    if (nh > 100 && !locked) {
      const ly = ny + 72;
      ctx.fillStyle = T.faint;
      ctx.font = `10px ${T.font}`;
      ctx.textBaseline = 'top';
      _snapText(ctx, '阶 段 构 件', tx, ly, tw);
      for (let n = 1; n <= 3; n++) {
        const yy = ly + 20 + (n - 1) * 18;
        ctx.fillStyle = n === curStage ? T.accent : T.dim;
        ctx.font = `${n === curStage ? 'bold ' : ''}${portrait ? 9 : 10}px ${T.font}`;
        const ps = SHIP_STAGE_PARTS[n].length ? SHIP_STAGE_PARTS[n].join(' / ') : '无外挂构件';
        _snapText(ctx, `第 ${n} 阶 ${SHIP_STAGE_NAMES[n]}：${ps}`, tx, yy, tw);
      }
    }
    }
    
    this._renderShipMasteryView(ctx, ship, masteryBox.x, masteryBox.y, masteryBox.w, masteryBox.h, false, T);
  }

  
  _renderShipMasteryView(ctx, ship, x, y, w, h, compact, T) {
    try {
      const ms = this._masteryOf(ship.id);
      const pad = 8;
      const ix = x + pad, iw = w - pad * 2;
      ctx.save();
      ctx.fillStyle = T.dark ? tokAlpha(C.bone, 0.05) : tokAlpha(C.inkWash, 0.05);
      this._rrect(ctx, x, y, w, h, 8);
      ctx.fill();
      ctx.strokeStyle = T.accentA(0.22);
      ctx.lineWidth = 1;
      this._rrect(ctx, x + 0.5, y + 0.5, w - 1, h - 1, 8);
      ctx.stroke();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = T.accentA(0.95);
      ctx.font = `bold ${compact ? 9 : 10}px ${T.font}`;
      const head = `熟练度 Lv${ms.level}/5「${ms.curName}」${ms.title ? ` · ${ms.title}` : ''}`;
      _snapText(ctx, head, ix, y + 13, iw - 44);
      ctx.textAlign = 'right';
      ctx.fillStyle = T.dim;
      ctx.font = `${compact ? 9 : 10}px ${T.font}`;
      _snapText(ctx, ms.maxed ? `${ms.xp} 满级` : `${ms.xp}/${ms.nextXp}`, x + w - pad, y + 13);
      
      const by = y + 18;
      ctx.fillStyle = T.lineA(0.22);
      this._rrect(ctx, ix, by, iw, 4, 2); ctx.fill();
      ctx.fillStyle = ms.maxed ? T.paper : T.accent;
      this._rrect(ctx, ix, by, Math.max(2, iw * ms.progress), 4, 2); ctx.fill();
      ctx.textAlign = 'left';
      ctx.fillStyle = T.paper;
      ctx.font = `bold ${compact ? 9 : 10}px ${T.font}`;
      const l2 = ms.maxed
        ? '已达 5 级 · 全部涂装与构件齐全'
        : `下一级 Lv${ms.nextLevel}「${ms.nextName}」· 还需 ${ms.need} 经验`;
      _snapText(ctx, l2, ix, y + 33, iw);
      ctx.fillStyle = T.dim;
      ctx.font = `${compact ? 8 : 9}px ${T.font}`;
      const rew = ms.maxed ? '满级后继续航行只累计熟练经验' : `升级给：${ms.nextRewardText}`;
      if (compact) {
        const lines = this._wrap(ctx, rew, iw, 2);
        lines.forEach((ln, i) => _snapText(ctx, ln, ix, y + 45 + i * 11, iw));
      } else {
        const lines = this._wrap(ctx, rew, iw, 2);
        lines.forEach((ln, i) => _snapText(ctx, ln, ix, y + 46 + i * 11, iw));
      }
      ctx.restore();
    } catch (e) {  }
  }

  _renderShipUseButton(ctx, ship, T) {
    const r = this._shipUse;
    if (!r) return;
    const inUse = this._shipInUse(ship);
    const disabled = !ship.owned || !ship.selectable || inUse;
    const label = !ship.owned ? '未解锁' : inUse ? '在用' : '设为在用';
    this._card(ctx, r.x, r.y, r.w, r.h, { active: !disabled, r: 10 });
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = !disabled ? T.accent : !ship.owned ? T.faint : T.dim;
    ctx.font = `bold ${this._portrait ? 11 : 12}px ${T.font}`;
    _snapText(ctx, label, r.x + r.w / 2, r.y + r.h / 2 + 1, r.w - 16);
    if (this._shipMsg) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = T.accent;
      ctx.font = `10px ${T.font}`;
      _snapText(ctx, this._shipMsg, r.x + r.w / 2, r.y - 5);
    }
  }

  _drawShipNav(ctx, r, dir, T) {
    if (!r) return;
    this._card(ctx, r.x, r.y, r.w, r.h, { r: 10 });
    const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
    ctx.save();
    ctx.strokeStyle = T.dim;
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - dir * 4, cy - 6);
    ctx.lineTo(cx + dir * 4, cy);
    ctx.lineTo(cx - dir * 4, cy + 6);
    ctx.stroke();
    ctx.restore();
  }

  _shipLock(ctx, cx, cy, s, color) {
    ctx.save();
    const w = s * 0.68, h = s * 0.52;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy - h * 0.28, w * 0.32, Math.PI, 0);
    ctx.stroke();
    this._rrect(ctx, cx - w / 2, cy - h * 0.16, w, h, 2);
    ctx.fill();
    ctx.restore();
  }

  _shipHullFallback(ctx, r, color) {
    const { x, y, w, h } = r;
    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x + w / 2, y + h * 0.04);
    ctx.quadraticCurveTo(x + w * 0.96, y + h * 0.38, x + w * 0.82, y + h * 0.88);
    ctx.lineTo(x + w * 0.18, y + h * 0.88);
    ctx.quadraticCurveTo(x + w * 0.04, y + h * 0.38, x + w / 2, y + h * 0.04);
    ctx.fill();
    ctx.restore();
  }

  
  _drawShipStage(ctx, ship, stage, box, opts = {}) {
    if (!box) return null;
    const locked = !!opts.locked;
    const alpha = opts.alpha === undefined ? 1 : opts.alpha;
    const color = opts.color || ship.tint || C.boneDim;
    
    // U2：优先使用 P24 三阶船体成品贴图（透明背景），自带船帆/构件，不再叠画旧矢量部件
    const pKind = SHIP_KIND[ship && ship.id];
    const p24Ship = pKind && this.images && this.images.get(`p24Ship_${pKind}_s${Math.max(1, Math.min(3, stage | 0))}`);
    if (p24Ship && p24Ship.width && p24Ship.height) {
      const k = Math.min(box.w / p24Ship.width, box.h / p24Ship.height);
      const w = Math.max(1, p24Ship.width * k), h = Math.max(1, p24Ship.height * k);
      const r2 = { x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h };
      ctx.save();
      ctx.globalAlpha = alpha * (locked ? 0.42 : 1);
      ctx.drawImage(p24Ship, r2.x, r2.y, r2.w, r2.h);
      ctx.restore();
      ctx.restore();
      return r2;
    }
    
    const img = this.images && this.images.get(ship.art);
    let r;
    ctx.save();
    ctx.globalAlpha = alpha;
    if (img) {
      const k = Math.min(box.w / img.width, box.h / img.height);
      const w = Math.max(1, img.width * k), h = Math.max(1, img.height * k);
      r = { x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h };
      
      ctx.save();
      if (locked) ctx.globalAlpha = alpha * 0.42;
      ctx.drawImage(img, r.x, r.y, r.w, r.h);
      ctx.restore();
    } else {
      const kind = SHIP_KIND[ship && ship.id];
      if (kind) {
        const frameId = `ships/ship_${kind}_s${Math.max(1, Math.min(3, stage | 0))}`;
        const k = Math.min(box.w / 128, box.h / 128);
        const w = Math.max(1, 128 * k), h = Math.max(1, 128 * k);
        r = { x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h };
        if (this._atlasDraw(ctx, frameId, r.x, r.y, r.w, r.h, { alpha: alpha * (locked ? 0.38 : 1) })) {
          ctx.restore();
          return r;
        }
      }
      const w = Math.min(box.w, box.h * 0.44), h = box.h;
      r = { x: box.x + (box.w - w) / 2, y: box.y, w, h };
      this._shipHullFallback(ctx, r, locked ? C.waveDim : color);
    }
    
    this._drawShipParts(ctx, r, stage);
    this._drawShipSailOverlay(ctx, r, ship, stage);
    this._drawShipTypeMark(ctx, r, ship, stage);
    ctx.restore();
    return r;
  }

  
  _drawShipSailOverlay(ctx, r, ship, stage) {
    if (!r) return;
    const { x, y, w, h } = r;
    if (Math.min(w, h) < 40) return; 
    const id = (ship && (ship.mark || ship.id)) || 'sail';
    if (id === 'ram') return;
    const cx = x + w / 2;
    ctx.save();
    ctx.strokeStyle = 'rgba(24,16,9,0.92)';
    ctx.lineWidth = Math.max(1.2, w * 0.022);
    ctx.beginPath();
    ctx.moveTo(cx, y + h * 0.055);
    ctx.lineTo(cx, y + h * 0.86);
    ctx.stroke();
    const sail = (cy, sw, sh) => {
      ctx.beginPath();
      ctx.moveTo(cx - sw / 2, cy - sh / 2);
      ctx.quadraticCurveTo(cx, cy - sh * 0.64, cx + sw / 2, cy - sh / 2);
      ctx.lineTo(cx + sw * 0.43, cy + sh / 2);
      ctx.quadraticCurveTo(cx, cy + sh * 0.64, cx - sw * 0.43, cy + sh / 2);
      ctx.closePath();
      ctx.fillStyle = 'rgba(214,198,164,0.94)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(4,16,21,0.92)';
      ctx.lineWidth = Math.max(1, w * 0.016);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(70,52,32,0.34)';
      ctx.lineWidth = 1;
      for (let i = -2; i <= 2; i++) {
        const lx = cx + i * sw * 0.16;
        ctx.beginPath();
        ctx.moveTo(lx, cy - sh * 0.38);
        ctx.lineTo(lx, cy + sh * 0.38);
        ctx.stroke();
      }
    };
    sail(y + h * 0.37, w * 0.78, h * 0.30);
    if (stage >= 2) sail(y + h * 0.17, w * 0.56, h * 0.20);
    if (stage >= 3) {
      ctx.beginPath();
      ctx.moveTo(cx, y + h * 0.02);
      ctx.lineTo(cx + w * 0.27, y + h * 0.16);
      ctx.lineTo(cx, y + h * 0.24);
      ctx.closePath();
      ctx.fillStyle = 'rgba(190,162,112,0.92)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(4,16,21,0.9)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.fillStyle = C.cinnabar;
    ctx.beginPath();
    ctx.moveTo(cx, y + h * 0.035);
    ctx.lineTo(cx + w * 0.19, y + h * 0.067);
    ctx.lineTo(cx, y + h * 0.10);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  
  
  _drawShipTypeMark(ctx, r, ship, stage) {
    if (!r) return;
    const { x, y, w, h } = r;
    const cx = x + w / 2;
    const id = ship && (ship.mark || ship.id);
    const st = Math.max(1, Math.min(3, stage | 0));
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (id === 'ram') {
      
      ctx.fillStyle = tokAlpha(C.tide, 0.88);
      for (const side of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          const yy = y + h * (0.36 + i * 0.14);
          ctx.beginPath();
          ctx.moveTo(cx + side * w * 0.46, yy);
          ctx.lineTo(cx + side * w * 0.30, yy + h * 0.02);
          ctx.lineTo(cx + side * w * 0.30, yy + h * 0.09);
          ctx.lineTo(cx + side * w * 0.46, yy + h * 0.11);
          ctx.closePath();
          ctx.fill();
        }
      }
      
      const len = st >= 2 ? h * 0.12 : h * 0.07;
      ctx.beginPath();
      ctx.moveTo(cx, y - len);
      ctx.lineTo(cx + w * 0.10, y + h * 0.10);
      ctx.lineTo(cx, y + h * 0.16);
      ctx.lineTo(cx - w * 0.10, y + h * 0.10);
      ctx.closePath();
      ctx.fillStyle = C.tide;
      ctx.fill();
      ctx.strokeStyle = tokAlpha(C.paperHi, 0.55);
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(cx, y - len + 1);
      ctx.lineTo(cx, y + h * 0.14);
      ctx.stroke();
      if (st >= 2) {
        ctx.fillStyle = C.tide;
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(cx + side * w * 0.08, y + h * 0.10);
          ctx.lineTo(cx + side * w * 0.19, y + h * 0.16);
          ctx.lineTo(cx + side * w * 0.07, y + h * 0.20);
          ctx.closePath();
          ctx.fill();
        }
      }
    } else if (id === 'ship_icebreaker') {
      
      ctx.fillStyle = tokAlpha(C.waveHi, 0.92);
      ctx.strokeStyle = tokAlpha(C.inkWash, 0.85);
      ctx.lineWidth = 1;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(cx + side * w * 0.22, y + h * 0.16);
        ctx.lineTo(cx + side * w * 0.10, y - h * 0.02);
        ctx.lineTo(cx + side * w * 0.02, y + h * 0.10);
        ctx.lineTo(cx + side * w * 0.08, y + h * 0.20);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.fillStyle = tokAlpha(C.paperHi, 0.9);
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(cx + side * w * 0.26, y + h * 0.42);
        ctx.lineTo(cx + side * w * 0.42, y + h * 0.48);
        ctx.lineTo(cx + side * w * 0.36, y + h * 0.62);
        ctx.lineTo(cx + side * w * 0.24, y + h * 0.54);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.strokeStyle = tokAlpha(C.paperHi, 0.55);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx, y + h * 0.24);
      ctx.lineTo(cx, y + h * 0.78);
      ctx.stroke();
    } else if (id === 'ship_fisher') {
      
      ctx.strokeStyle = tokAlpha(C.bone, 0.62);
      ctx.lineWidth = 1.2;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(cx + side * w * 0.30, y + h * 0.30);
        ctx.lineTo(cx + side * w * 0.56, y + h * 0.36);
        ctx.lineTo(cx + side * w * 0.56, y + h * 0.72);
        ctx.lineTo(cx + side * w * 0.30, y + h * 0.78);
        ctx.stroke();
      }
      const lamp = (lx, ly, k) => {
        ctx.fillStyle = tokAlpha(C.brassHi, (0.28 * k).toFixed(3));
        ctx.beginPath();
        ctx.arc(lx, ly, w * 0.16 * k, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = C.brassHi;
        ctx.beginPath();
        ctx.arc(lx, ly, w * 0.055 * k, 0, Math.PI * 2);
        ctx.fill();
      };
      lamp(cx - w * 0.17, y + h * 0.88, 1);
      lamp(cx + w * 0.17, y + h * 0.88, 1);
    } else if (id === 'lantern') {
      const lamp = (lx, ly, k) => {
        ctx.fillStyle = tokAlpha(C.brassHi, (0.26 * k).toFixed(3));
        ctx.beginPath();
        ctx.arc(lx, ly, w * 0.20 * k, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = tokAlpha(C.bone, (0.5 * k).toFixed(3));
        ctx.beginPath();
        ctx.arc(lx, ly, w * 0.09 * k, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = C.bone;
        ctx.beginPath();
        ctx.arc(lx, ly, w * 0.04 * k, 0, Math.PI * 2);
        ctx.fill();
      };
      lamp(cx + w * 0.28, y + h * 0.62, 1);
      if (st >= 2) lamp(cx - w * 0.26, y + h * 0.30, 0.72);
      if (st >= 3) {
        ctx.strokeStyle = tokAlpha(C.boneDim, 0.36);
        ctx.lineWidth = 0.7;
        for (const side of [-1, 1]) {
          for (let i = 0; i < 3; i++) {
            const yy = y + h * (0.34 + i * 0.17);
            ctx.beginPath();
            ctx.moveTo(cx + side * w * 0.44, yy);
            ctx.quadraticCurveTo(cx + side * w * 0.60, yy + h * 0.09, cx + side * w * 0.44, yy + h * 0.18);
            ctx.stroke();
          }
        }
      }
    } else {
      
      const sail = (sy, sw, sl, alpha) => {
        ctx.beginPath();
        ctx.moveTo(cx - sw / 2, sy);
        ctx.quadraticCurveTo(cx, sy + sl * 0.32, cx + sw / 2, sy);
        ctx.quadraticCurveTo(cx, sy + sl * 0.9, cx - sw / 2, sy);
        ctx.closePath();
        ctx.fillStyle = tokAlpha(C.paperDim, alpha);
        ctx.fill();
        ctx.strokeStyle = tokAlpha(C.tide, 0.35);
        ctx.lineWidth = 0.7;
        ctx.stroke();
      };
      ctx.strokeStyle = tokAlpha(C.ink, 0.55);
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(cx, y + h * 0.16);
      ctx.lineTo(cx, y + h * 0.58);
      ctx.stroke();
      if (st >= 2) {
        sail(y + h * 0.22, w * 0.62, h * 0.16, 0.92);
        sail(y + h * 0.44, w * 0.50, h * 0.13, 0.86);
      } else {
        
        ctx.beginPath();
        ctx.moveTo(cx, y + h * 0.2);
        ctx.quadraticCurveTo(cx + w * 0.26, y + h * 0.42, cx, y + h * 0.64);
        ctx.quadraticCurveTo(cx + w * 0.3, y + h * 0.44, cx, y + h * 0.2);
        ctx.closePath();
        ctx.fillStyle = tokAlpha(C.bone, 0.95);
        ctx.fill();
        ctx.strokeStyle = tokAlpha(C.ink3, 0.6);
        ctx.lineWidth = 0.8;
        ctx.stroke();
        ctx.fillStyle = tokAlpha(C.cinnabar, 0.9);
        ctx.beginPath();
        ctx.moveTo(cx, y + h * 0.17);
        ctx.lineTo(cx + w * 0.12, y + h * 0.19);
        ctx.lineTo(cx, y + h * 0.21);
        ctx.closePath();
        ctx.fill();
      }
      if (st >= 3) {
        ctx.beginPath();
        ctx.moveTo(cx - w * 0.05, y + h * 0.06);
        ctx.quadraticCurveTo(cx + w * 0.22, y + h * 0.20, cx - w * 0.05, y + h * 0.34);
        ctx.closePath();
        ctx.fillStyle = tokAlpha(C.paperDim, 0.82);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  _drawShipParts(ctx, r, stage) {
    const parts = SHIP_STAGE_PARTS[stage] || [];
    if (!parts.length) return;
    const { x, y, w, h } = r;
    const cx = x + w / 2;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (parts.includes('撞角')) {
      ctx.beginPath();
      ctx.moveTo(cx, y + h * 0.02);
      ctx.lineTo(cx - w * 0.11, y + h * 0.15);
      ctx.lineTo(cx + w * 0.11, y + h * 0.15);
      ctx.closePath();
      ctx.fillStyle = tokAlpha(C.boneFaint, 0.9);
      ctx.fill();
      ctx.strokeStyle = tokAlpha(C.inkWash, 0.9);
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    if (parts.includes('舷侧炮位')) {
      for (const yy of [0.40, 0.52, 0.64]) {
        for (const side of [-1, 1]) {
          const px = cx + side * w * 0.36;
          ctx.fillStyle = tokAlpha(C.inkWash, 0.85);
          ctx.fillRect(px - 2.2, y + h * yy - 1.6, 4.4, 3.2);
          ctx.fillStyle = tokAlpha(C.bone, 0.85);
          ctx.fillRect(side > 0 ? px + 1.4 : px - 2.8, y + h * yy - 0.9, 1.5, 1.8);
        }
      }
    }
    if (parts.includes('帆索')) {
      ctx.strokeStyle = tokAlpha(C.boneFaint, 0.55);
      ctx.lineWidth = 0.8;
      const top = { x: cx, y: y + h * 0.17 };
      for (const p of [
        { x: x + w * 0.18, y: y + h * 0.62 },
        { x: x + w * 0.82, y: y + h * 0.62 },
        { x: cx - w * 0.12, y: y + h * 0.82 },
        { x: cx + w * 0.12, y: y + h * 0.82 },
      ]) {
        ctx.beginPath();
        ctx.moveTo(top.x, top.y);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
      }
    }
    if (parts.includes('舵轮')) {
      const wx = cx, wy = y + h * 0.80, wr = Math.max(3, w * 0.09);
      ctx.strokeStyle = tokAlpha(C.bone, 0.72);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(wx, wy, wr, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 4;
        ctx.beginPath();
        ctx.moveTo(wx + Math.cos(a) * wr, wy + Math.sin(a) * wr);
        ctx.lineTo(wx - Math.cos(a) * wr, wy - Math.sin(a) * wr);
        ctx.stroke();
      }
    }
    if (parts.includes('甲板灯')) {
      const lx = cx + w * 0.18, ly = y + h * 0.66;
      ctx.fillStyle = tokAlpha(C.bone, 0.92);
      ctx.beginPath();
      ctx.arc(lx, ly, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = tokAlpha(C.bone, 0.28);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(lx, ly, 5, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  
  
  _layoutModes() {
    const w = this.w, h = this.h;
    const portrait = this._portrait;
    const items = [{ i: -1, m: this._storyModeItem() }];
    for (const v of this._visibleModes()) items.push({ i: v.i, m: v.m });
    const tight = !portrait && h < 480;
    const pw = Math.min(w - 24, portrait ? 360 : 520);
    const maxH = Math.max(220, h - 24);
    const headH = tight ? 58 : (portrait ? (h < 700 ? 64 : 78) : 74);
    const footH = tight ? 24 : 32;
    const baseRow = tight ? 38 : (portrait ? (h < 700 ? 56 : 66) : 52);
    const fit = Math.floor((maxH - headH - footH - 14) / Math.max(1, items.length));
    const rowH = tight ? Math.max(32, Math.min(baseRow, fit)) : Math.max(44, Math.min(baseRow, fit));
    const ph = Math.min(maxH, headH + items.length * rowH + footH + 12);
    const px = (w - pw) / 2;
    const py = (h - ph) / 2;
    this._modeHeadH = headH;
    this._modePanel = { x: px, y: py, w: pw, h: ph };
    this._modeClose = { x: px + pw - 38, y: py + 12, w: 26, h: 26 };
    this._modeItems = items;
    this._modeRows = items.map((_, i) => ({
      x: px + 14, y: py + headH - 4 + i * rowH, w: pw - 28, h: Math.max(38, rowH - 6),
    }));
    this._modeFoot = { x: px + 14, y: py + headH - 4 + items.length * rowH + 2, w: pw - 28, h: footH - 6 };
  }

  _modeDailyInfo() {
    if (!this.trials || typeof this.trials.dailyTide !== 'function') return null;
    try { return this.trials.dailyTide(); } catch (e) { return null; }
  }

  _modeRowDesc(m) {
    if (!m) return '';
    if (m.id === 'daily_tide') {
      const info = this._modeDailyInfo();
      if (info) return `今日 ${info.seed} · ${info.challenged ? `已挑战${info.best ? ` 最佳 ${info.best.score}` : ''}` : '未挑战'}`;
    }
    if (m.id === 'boss_rush') {
      const st = this._modeEntryState('boss_rush');
      return `${m.desc || ''} · ${st.rec}`;
    }
    return m.desc || '';
  }

  _modeRuleFoot(m) {
    if (!m) return '';
    if (m.id === 'daily_tide') {
      const info = this._modeDailyInfo();
      if (info) {
        const st = info.challenged
          ? `已挑战${info.best ? ` · 最佳 ${info.best.score}` : ''}`
          : '未挑战';
        return `今日种子 ${info.seed} · ${st} · 词缀「${info.plan.affixName}」`;
      }
    }
    if (m.id === 'boss_rush') {
      const br = this.trials && this.trials.bossRush;
      const rules = br && br.rulesShort ? br.rulesShort : '五王连战 · 斩后回血并三选一强化 · 本地分数/评级';
      return `${rules} · 失败可重来`;
    }
    if (m.id === 'endless') return '前 3 分钟同单人局 · 3:00 后每段更凶';
    if (m.id === 'no_supply') return m.rule || '本局不刷新任何补给 · 每日种子';
    if (m.id === 'bare_hull') return m.rule || '开局船体只有 60% · 敌人更凶';
    if (m.id === 'coop') return '两船一屏 · 缆绳相牵 · 救援与团队击杀';
    return '活过 3 分钟，带回构筑 · 2:50 撤离';
  }

  
  _modeEntryDef(id) {
    if (id === 'boss_rush') return { name: '海王试炼', rule: '五王连战 · 斩后回血并三选一强化 · 本地评级', shortCond: '默认开放' };
    return { name: '每日潮汐', rule: '今日固定种子 · 同潮竞速', shortCond: '每日 0 点刷新' };
  }

  _modeBestText(m) {
    if (!m) return '最佳 暂无';
    if (m.id === 'boss_rush' || m.id === 'daily_tide') return this._modeEntryState(m.id).bestText;
    const arc = (this.archive && this.archive.data) || {};
    if (String(m.id || '').indexOf('challenge:') === 0) {
      const r = (arc.challenge || {})[m.id] || null;
      if (r && ((r.bestTime | 0) > 0 || (r.runs | 0) > 0)) {
        const tm = Math.floor((r.bestTime || 0) / 60), ts = Math.round((r.bestTime || 0) % 60);
        return `最佳 ${tm}:${String(ts).padStart(2, '0')} · 击杀 ${r.bestKills | 0} · ${r.clears | 0} 次通关`;
      }
      return '最佳 暂无 · 尚未通关';
    }
    if (m.id === 'endless') {
      const best = arc.bestScore | 0;
      return best > 0 ? `最佳 ${best} 分 · 无尽已开放` : '最佳 暂无 · 无尽已开放';
    }
    if (m.id === 'coop') {
      const best = arc.bestScore | 0;
      return best > 0 ? `最佳 ${best} 分 · 合作 ${arc.wins | 0} 胜` : '最佳 暂无 · 合作模式';
    }
    const best = arc.bestScore | 0;
    return best > 0 ? `最佳 ${best} 分` : '最佳 暂无';
  }

  _modeCondText(m) {
    if (!m) return '';
    if (m.locked) return `解锁条件：暂未开放 · ${m.desc || ''}`;
    if (m.id === 'daily_tide') return this._modeEntryState('daily_tide').condText;
    if (m.id === 'boss_rush') return this._modeEntryState('boss_rush').condText;
    if (m.id === 'endless') return '解锁条件：已开放 · 前 3 分钟同单人局';
    if (m.id === 'coop') return '解锁条件：已开放 · 同屏双人（两船一屏）';
    if (String(m.id || '').indexOf('challenge:') === 0) return `解锁条件：已开放 · ${m.desc || '每日种子'}`;
    return `解锁条件：已开放 · ${m.desc || '活过 3 分钟'}`;
  }

  _modeEntryState(id) {
    const def = this._modeEntryDef(id);
    const m = (this.modes || []).find((x) => x && x.id === id) || null;
    const unlocked = !!(m && !m.locked);
    if (id === 'daily_tide') {
      const info = this._modeDailyInfo();
      const best = info && info.best ? info.best : null;
      const challenged = !!(info && info.challenged);
      const bestScore = best ? best.score | 0 : 0;
      const bestText = challenged ? `今日最佳 ${bestScore} 分` : '今日最佳 暂无';
      const condText = info
        ? `解锁条件：每日 0 点刷新 · 种子 ${info.seed}`
        : `解锁条件：${def.shortCond}`;
      const status = unlocked
        ? (challenged ? `已解锁 · 最佳 ${bestScore} 分` : '已解锁 · 今日未挑战')
        : `未解锁 · ${def.shortCond} (0/1)`;
      return {
        id, name: (m && m.name) || def.name, rule: (m && m.desc) || def.rule,
        unlocked, status, bestText, condText, rec: bestText,
        condition: '每日 0 点刷新 · 任何时候可进', progress: unlocked ? '已解锁' : '0/1',
        isNew: p18BadgeActive(), mode: m,
      };
    }
    const arc = (this.archive && this.archive.data) || {};
    const bosses = Object.keys(arc.bosses || {}).filter((k) => (arc.bosses[k] | 0) > 0).length;
    let brSum = null;
    try {
      if (this.trials && typeof this.trials.bossRushSummary === 'function') brSum = this.trials.bossRushSummary();
    } catch (e) { brSum = null; }
    const brScore = Math.max(brSum && brSum.bestScore | 0 || 0, 0);
    const brGrade = brSum && brSum.bestGrade ? brSum.bestGrade : '';
    const brCleared = Math.max(0, brSum && brSum.bestCleared | 0 || 0);
    const bestScore = brScore || (arc.bestScore | 0);
    const bestText = brScore > 0
      ? `最佳 ${brScore} 分${brGrade ? ` · 评级 ${brGrade}` : ''} · 击破 ${brCleared}/5`
      : (bestScore > 0
        ? `最佳 ${bestScore} 分 · 斩王图鉴 ${Math.min(5, bosses)}/5`
        : `最佳 暂无 · 斩王图鉴 ${Math.min(5, bosses)}/5`);
    const condText = '默认开放 · 五王连战（船沉/遁走可重来）';
    const status = unlocked
      ? `已解锁 · 最佳 ${brScore > 0 ? `${brScore} 分${brGrade ? `（${brGrade}）` : ''}` : '暂无'}`
      : `未解锁 · ${def.shortCond}`;
    return {
      id, name: (m && m.name) || def.name, rule: (m && m.desc) || def.rule,
      unlocked, status, bestText, condText, rec: bestText,
      condition: '默认开放', progress: '已解锁',
      isNew: p18BadgeActive(), mode: m,
    };
  }

  _entryCardTap(x, y) {
    for (const c of this._entryCards || []) {
      if (!hitBox(c, x, y, 3, 44)) continue;
      const st = this._modeEntryState(c.id);
      this._tapFeedback(`entry_${c.id}`);
      if (!st.mode) {
        this._unlockToast = { text: `模式未载入 · ${st.name}`, t: 2.4, age: 0 };
        return null;
      }
      if (!st.unlocked) {
        this._unlockToast = { text: `未解锁 · ${st.name} · 条件：${st.condition} · 进度 ${st.progress}`, t: 2.8, age: 0 };
        return null;
      }
      const mi = this.modes.findIndex((m) => m && m.id === c.id);
      if (mi < 0) {
        this._unlockToast = { text: `模式未载入 · ${st.name}`, t: 2.4, age: 0 };
        return null;
      }
      this.selectedMode = mi;
      this._normalizeMode();
      this.openPrep({ from: 'entry' });
      return null;
    }
    return null;
  }

  
  _renderMore(ctx) {
    const T = theme();
    const p = this._morePanel, v = this._moreView;
    if (!p) return;
    const portrait = this._portrait, pad = portrait ? 20 : 28;
    ctx.save();
    ctx.fillStyle = T.scrim;
    ctx.fillRect(0, 0, this.w, this.h);
    this._panel(ctx, p.x, p.y, p.w, p.h, 20);
    this._kicker(ctx, '航 海 手 记', p.x + pad, p.y + (portrait ? 24 : 26), T.accentA(0.72));
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = T.ink;
    ctx.font = `600 ${portrait ? 26 : 30}px ${FONT.display}`;
    _snapText(ctx, '船长手记', p.x + pad, p.y + (portrait ? 56 : 62));
    ctx.fillStyle = T.dim;
    ctx.font = `11px ${FONT.body}`;
    _snapText(ctx, `当前 · ${(this.ships[this.selectedShip] || {}).name || '帆船'} · 其余航务收在两组里`, p.x + pad, p.y + (portrait ? 76 : 82), p.w - pad * 2 - 54);
    this._drawCloseX(ctx, this._moreClose, T);
    if (!v) { ctx.restore(); return; }
    const flow = this._moreFlow();
    ctx.save();
    ctx.beginPath(); ctx.rect(v.x - 6, v.y, v.w + 14, v.h); ctx.clip();
    // 分组头（点击展开/收起）
    for (const go of flow.groups) {
      const hd = go.head;
      if (hd.y + hd.h < v.y - 4 || hd.y > v.y + v.h + 4) continue;
      const pressH = this.pressed && this.pressed.id === `moreHead_${go.gi}`;
      ctx.save();
      if (pressH) ctx.translate(0, 1);
      ctx.fillStyle = tokAlpha(C.tide, hd.open ? 0.42 : 0.22);
      ctx.fillRect(hd.x, hd.y + 4, hd.w, hd.h - 8);
      ctx.fillStyle = hd.open ? C.brassHi : tokAlpha(C.brassDim, 0.6);
      ctx.fillRect(hd.x, hd.y + 4, 2, hd.h - 8);
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillStyle = hd.open ? C.bone : C.boneDim;
      ctx.font = `600 ${portrait ? 15 : 16}px ${FONT.display}`;
      ctx.fillText(hd.title, Math.round(hd.x + 14), Math.round(hd.y + hd.h / 2 + 1));
      const tw = ctx.measureText(hd.title).width;
      ctx.fillStyle = T.faint;
      ctx.font = `10px ${FONT.body}`;
      ctx.fillText(`${hd.n} 项 · ${hd.open ? '点击收起' : '点击展开'}`, Math.round(hd.x + 14 + tw + 12), Math.round(hd.y + hd.h / 2 + 1));
      const cx = hd.x + hd.w - 16, cy = hd.y + hd.h / 2;
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(hd.k * Math.PI);
      ctx.strokeStyle = hd.open ? C.brassHi : tokAlpha(C.brassDim, 0.9);
      ctx.lineWidth = 1.5; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(-4.5, -2.5); ctx.lineTo(0, 2.2); ctx.lineTo(4.5, -2.5); ctx.stroke();
      ctx.restore();
      const ug = ctx.createLinearGradient(hd.x, 0, hd.x + hd.w, 0);
      ug.addColorStop(0, tokAlpha(C.brass, 0.22)); ug.addColorStop(1, tokAlpha(C.brass, 0));
      ctx.fillStyle = ug; ctx.fillRect(hd.x, hd.y + hd.h - 1, hd.w, 1);
      ctx.restore();
    }
    // 子条目（按组展开高度裁切）
    for (const go of flow.groups) {
      if (go.clipH <= 1) continue;
      const cy0 = Math.max(go.clipY, v.y - 2), cy1 = Math.min(go.clipY + go.clipH, v.y + v.h + 2);
      if (cy1 <= cy0) continue;
      ctx.save();
      ctx.beginPath(); ctx.rect(v.x - 4, cy0, v.w + 10, cy1 - cy0); ctx.clip();
      for (const r of go.rows) {
        if (r.y + r.h < v.y - 6 || r.y > v.y + v.h + 6) continue;
        this._renderMoreRow(ctx, T, r);
      }
      ctx.restore();
    }
    ctx.restore();
    // 上下渐隐 + 右缘细灯滚动条
    const targetH = this._moreTargetH();
    if (targetH > v.h + 1) {
      const sc = this._moreScroll || 0;
      const maxSc = Math.max(1, targetH - v.h);
      if (sc > 2) {
        const g1 = ctx.createLinearGradient(0, v.y, 0, v.y + 14);
        g1.addColorStop(0, tokAlpha(C.ink, 0.95)); g1.addColorStop(1, tokAlpha(C.ink, 0));
        ctx.fillStyle = g1; ctx.fillRect(v.x, v.y, v.w + 2, 14);
      }
      if (sc < maxSc - 2) {
        const g2 = ctx.createLinearGradient(0, v.y + v.h - 14, 0, v.y + v.h);
        g2.addColorStop(0, tokAlpha(C.ink, 0)); g2.addColorStop(1, tokAlpha(C.ink, 0.95));
        ctx.fillStyle = g2; ctx.fillRect(v.x, v.y + v.h - 14, v.w + 2, 14);
      }
      const sx = v.x + v.w + 4;
      ctx.fillStyle = tokAlpha(C.brassDim, 0.16);
      this._rrect(ctx, sx, v.y, 2.5, v.h, 1.25); ctx.fill();
      const th = Math.max(24, v.h * (v.h / targetH));
      const ty = v.y + (v.h - th) * Math.min(1, sc / maxSc);
      const active = this._rawDrag || Math.abs(this._moreVel || 0) > 0.4;
      ctx.fillStyle = active ? C.brassHi : tokAlpha(C.brass, 0.62);
      this._rrect(ctx, sx, ty, 2.5, th, 1.25); ctx.fill();
    }
    ctx.restore();
  }

  _renderMoreRow(ctx, T, r) {
    const press = this.pressed && this.pressed.id === `more_${r.id}`;
    const locked = (r.id === 'boss_rush' || r.id === 'daily_tide') && !this._modeEntryState(r.id).unlocked;
    ctx.save();
    if (press) ctx.translate(0, 1);
    const gr = ctx.createLinearGradient(r.x, 0, r.x + r.w, 0);
    gr.addColorStop(0, tokAlpha(C.ink2, press ? 0.85 : 0.60)); gr.addColorStop(0.75, tokAlpha(C.ink2, 0.22)); gr.addColorStop(1, tokAlpha(C.ink2, 0.02));
    ctx.fillStyle = gr; ctx.fillRect(r.x + 14, r.y, r.w - 14, r.h - 1);
    ctx.fillStyle = press ? C.brassHi : tokAlpha(C.brass, locked ? 0.22 : 0.5);
    ctx.fillRect(r.x + 14, r.y, 1.5, r.h - 1);
    ctx.save();
    ctx.globalAlpha = locked ? 0.45 : 1;
    this._glyph(ctx, this._moreIcon(r.id), r.x + 38, r.y + r.h / 2, 15, locked ? T.faint : (press ? C.brassHi : T.accent), 1.2);
    ctx.restore();
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillStyle = locked ? T.faint : (press ? C.bone : T.ink);
    ctx.font = `600 14px ${FONT.display}`;
    ctx.fillText(r.label, Math.round(r.x + 58), Math.round(r.y + r.h / 2 + 1));
    ctx.textAlign = 'right';
    ctx.fillStyle = locked ? C.cinnabarDim : T.faint;
    ctx.font = `10.5px ${FONT.body}`;
    _snapText(ctx, locked ? '未解锁' : r.sub, r.x + r.w - 26, r.y + r.h / 2 + 1, 130);
    ctx.strokeStyle = locked ? tokAlpha(C.brassDim, 0.4) : tokAlpha(C.brass, 0.7);
    ctx.lineWidth = 1.3; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(r.x + r.w - 13, r.y + r.h / 2 - 4); ctx.lineTo(r.x + r.w - 8, r.y + r.h / 2 + 1); ctx.lineTo(r.x + r.w - 13, r.y + r.h / 2 + 5);
    ctx.stroke();
    ctx.restore();
  }

  _moreIcon(id) {
    return { codex: 'codex', lobby: 'lobby', boss_rush: 'relic', daily_tide: 'daily',
      ship: 'shipyard', mode: 'start', daily: 'daily', today: 'today', help: 'help', settings: 'settings' }[id] || 'relic';
  }

  _moreTap(x, y) {
    const p = this._morePanel;
    const inClose = hitBox(this._moreClose, x, y, 0, 44);
    const inPanel = p && x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h;
    if (inClose || !inPanel) { this.showMore = false; return null; }
    const flow = this._moreFlow();
    for (const hd of flow.heads) {
      if (!hitBox(hd, x, y, 0, 20)) continue;
      this._moreOpenT[hd.gi] = !this._moreOpenT[hd.gi];
      this._moreVel = 0;
      this._tapFeedback(`moreHead_${hd.gi}`);
      this._moreClampScroll();
      return null;
    }
    let r = null;
    for (const rr of flow.rows) { if (hitBox(rr, x, y, 0, 6)) { r = rr; break; } }
    if (r) {
      this._tapFeedback(`more_${r.id}`);
      if (r.id === 'codex') {
        this._closeModals('showCodex');
        this.showCodex = true;
        this._codexOpen = null; this._codexOpenK = 0; this._codexDrawerDy = 0;
        this._codexScroll = 0; this._codexVel = 0;
        try { this.career = Career.load(); } catch (e) {  }
        try { this.archive.reload(); } catch (e) {  }
        this.codexTab = 0; this._achPage = 0;
        return null;
      }
      if (r.id === 'lobby') { this._openLobby(); return null; }
      if (r.id === 'boss_rush' || r.id === 'daily_tide') {
        const st = this._modeEntryState(r.id);
        if (!st.mode) { this._unlockToast = { text: `模式未载入 · ${st.name}`, t: 2.4, age: 0 }; return null; }
        if (!st.unlocked) {
          this._unlockToast = { text: `未解锁 · ${st.name} · 条件：${st.condition} · 进度 ${st.progress}`, t: 2.8, age: 0 };
          return null;
        }
        const mi = this.modes.findIndex((m) => m && m.id === r.id);
        if (mi < 0) return null;
        this.selectedMode = mi;
        this._normalizeMode();
        this.showMore = false;
        this._lastSfx = 'ui_confirm';
        this._closeModals('showPrep');
        this.openPrep({ from: 'entry' });
        return null;
      }
      if (r.id === 'ship') { this._openShipViewer(); return null; }
      if (r.id === 'mode') {
        this._closeModals('showModes');
        this.showModes = true;
        this._layoutModes();
        return null;
      }
      if (r.id === 'daily') { this._closeModals('showDaily'); this.showDaily = true; this.dailyMsg = ''; this._layoutDaily(); return null; }
      if (r.id === 'today') { this._closeModals('showBoard'); this.showBoard = true; return null; }
      if (r.id === 'help') { this._closeModals('showHelp'); this.showHelp = true; return null; }
      if (r.id === 'settings') { this._closeModals('showSettings'); this.showSettings = true; this.showFeedback = false; return null; }
      return null;
    }
    return null;
  }

  _renderEntryCards(ctx) {
    if (!this._entryCards || !this._entryCards.length) return;
    for (const c of this._entryCards) this._drawModeEntryCard(ctx, c, this._modeEntryState(c.id));
  }

  _drawModeEntryCard(ctx, c, st) {
    const T = theme();
    const press = this.pressed && this.pressed.id === `entry_${c.id}`;
    const x = c.x, y = c.y + (press ? 1 : 0), w = c.w, h = c.h;
    const tight = h < 70 || w < 168;
    PaperCard(ctx, { x, y, w, h }, {
      cut: 8, pressed: press, active: press,
      fill: st.unlocked ? C.paper : C.paperDim,
      stroke: st.unlocked ? tokAlpha(C.paperShadow, 0.95) : tokAlpha(C.cinnabar, 0.72),
      grainLines: tight ? 4 : 8, stains: 1, nails: false,
    });
    if (st.isNew) inkSeal(ctx, x + w - (tight ? 12 : 15), y + h - (tight ? 12 : 14), tight ? 16 : 18, '新', { alpha: 0.92 });

    const pad = tight ? 7 : 11;
    const btnW = tight ? 34 : 50;
    const btnH = tight ? 20 : 24;
    const btn = { x: x + w - pad - btnW, y: y + (tight ? 6 : 10), w: btnW, h: btnH };
    const iconS = tight ? 13 : 18;
    const ix = x + pad;
    const iy = y + (tight ? 5 : 9);
    if (!this._p20Icon(ctx, 'modes', c.id, ix, iy, iconS, iconS, { alpha: st.unlocked ? 1 : 0.55 })) {
      this._modeIcon(ctx, c.id, ix + iconS / 2, iy + iconS / 2, iconS, st.unlocked ? C.paperInk : C.cinnabarDim);
    }
    const nameX = ix + iconS + (tight ? 4 : 6);
    const nameMax = Math.max(30, w - pad * 2 - iconS - btnW - (tight ? 14 : 20));
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = st.unlocked ? C.paperInk : C.cinnabarDim;
    ctx.font = `bold ${tight ? 11 : (h >= 96 ? 15 : 14)}px ${FONT.display}`;
    _snapText(ctx, st.name, nameX, y + (tight ? 16 : (h >= 96 ? 24 : 22)), nameMax);

    if (tight) {
      ctx.fillStyle = C.paperInk;
      ctx.font = `bold 9px ${FONT.body}`;
      _snapText(ctx, st.bestText || st.rec || '', x + pad, y + 31, w - pad * 2 - (st.isNew ? 14 : 0));
      ctx.fillStyle = st.unlocked ? C.paperInkSoft : C.cinnabarDim;
      ctx.font = `9px ${FONT.body}`;
      _snapText(ctx, st.condText || (st.unlocked ? '已解锁' : `未解锁 · ${st.condition}`), x + pad, y + 44, w - pad * 2 - (st.isNew ? 14 : 0));
    } else {
      const top = h >= 96 ? 26 : 22;
      const gap = h >= 96 ? 20 : 15;
      ctx.fillStyle = C.paperInkSoft;
      ctx.font = `${h >= 96 ? 11 : 10}px ${FONT.body}`;
      _snapText(ctx, st.rule, x + pad, y + top + gap, w - pad * 2);
      ctx.fillStyle = st.unlocked ? C.paperInk : C.cinnabarDim;
      ctx.font = `bold ${h >= 96 ? 11 : 10}px ${FONT.body}`;
      _snapText(ctx, st.bestText || st.rec || '', x + pad, y + top + gap * 2, w - pad * 2 - (st.isNew ? 16 : 0));
      ctx.fillStyle = st.unlocked ? C.paperInkSoft : C.cinnabarDim;
      ctx.font = `9px ${FONT.body}`;
      _snapText(ctx, st.condText || (st.unlocked ? '已解锁' : `未解锁 · ${st.condition}`), x + pad, y + top + gap * 3, w - pad * 2 - (st.isNew ? 16 : 0));
    }
    
    ctx.save();
    inkCut(ctx, btn, 4);
    ctx.fillStyle = st.unlocked ? tokAlpha(C.paperHi, 0.5) : tokAlpha(C.paperShadow, 0.35);
    ctx.fill();
    ctx.strokeStyle = st.unlocked ? tokAlpha(C.paperInk, 0.7) : tokAlpha(C.cinnabar, 0.7);
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = st.unlocked ? C.paperInk : C.cinnabarDim;
    ctx.font = `bold ${tight ? 9 : 11}px ${T.font}`;
    _snapText(ctx, st.unlocked ? (tight ? '进入' : '进入 ›') : '条件', btn.x + btn.w / 2, btn.y + btn.h / 2 + 1);
    ctx.restore();
  }

  _modeTap(x, y) {
    const p = this._modePanel;
    const inClose = hitBox(this._modeClose, x, y, 0, 44);
    const inPanel = p && x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h;
    if (inClose || !inPanel) { this.showModes = false; this._modesFromPrep = false; return null; }
    for (let i = 0; i < this._modeRows.length; i++) {
      const r = this._modeRows[i];
      if (!hitBox(r, x, y, 0, 44)) continue;
      const it = this._modeItems[i];
      const m = it && it.m ? it.m : null;
      if (m && m.locked) {
        this._unlockToast = { text: `未解锁 · ${m.name} · ${this._modeCondText(m)}`, t: 2.8, age: 0 };
        return null;
      }
      this.selectedMode = it ? it.i : -1;
      this._normalizeMode();
      this.showModes = false;
      if (this._modesFromPrep) { this._modesFromPrep = false; return null; }
      
      this.openPrep({ from: 'mode' });
      return null;
    }
    return null;
  }

  
  _diffTone(d) {
    return d === '极难' || d === '困难' ? E1.danger : d === '进阶' ? E1.paper : E1.accent;
  }

  
  _modeThumb(ctx, x, y, s, m) {
    this._rrect(ctx, x, y, s, s, 2);
    ctx.fillStyle = E1.bg2;
    ctx.fill();
    ctx.strokeStyle = E1.line;
    ctx.lineWidth = 1;
    this._rrect(ctx, x + 0.5, y + 0.5, s - 1, s - 1, 2);
    ctx.stroke();
    this._modeIcon(ctx, m.id, x + s / 2, y + s / 2, s * 0.6, ICON_INK);
  }

  _renderModes(ctx) {
    const T = theme();
    const w = this.w, h = this.h;
    const p = this._modePanel;
    if (!p) return;
    const headH = this._modeHeadH || 74;
    const headTight = headH < 70;
    ctx.save();
    ctx.fillStyle = T.scrim;
    ctx.fillRect(0, 0, w, h);
    InkCard(ctx, p, { cut: 12, fill: C.ink2, stroke: tokAlpha(C.brass, 0.58), innerLine: true, nails: true });
    const pad = this._portrait ? 18 : 24;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = tokAlpha(C.brass, 0.85);
    ctx.font = `bold 10px ${FONT.body}`;
    this._tracked(ctx, '选 择 航 程', p.x + pad, p.y + (headTight ? 22 : 30), 2.2);
    ctx.fillStyle = C.bone;
    ctx.font = `bold ${headTight ? 20 : (this._portrait ? 23 : 26)}px ${FONT.display}`;
    _snapText(ctx, '选择航程', p.x + pad, p.y + (headTight ? 46 : (this._portrait ? 60 : 62)));
    if (!headTight) {
      ctx.fillStyle = C.boneDim;
      ctx.font = `10px ${FONT.body}`;
      _snapText(ctx, '海王试炼 / 每日潮汐等入口 · 点一行直接启航（最佳记录与解锁条件可见）', p.x + pad, p.y + 78, p.w - pad * 2 - 40);
    }
    this._drawCloseX(ctx, this._modeClose, T);

    for (let i = 0; i < this._modeItems.length; i++) {
      const r = this._modeRows[i], it = this._modeItems[i];
      const cur = it.i === this.selectedMode;
      const m = it.m || {};
      const diff = m.difficulty || '标准';
      const tone = this._diffTone(diff);
      const press = this.pressed && this.pressed.id === `modeRow${i}`;
      const card = { x: r.x, y: r.y + (press ? 1 : 0), w: r.w, h: r.h };
      PaperCard(ctx, card, {
        cut: 8, pressed: press, active: cur,
        fill: cur ? C.paperHi : C.paper,
        stroke: cur ? C.cinnabar : tokAlpha(C.paperShadow, 0.9),
        grainLines: 4, stains: 1, nails: false, shadow: !press,
        lineWidth: cur ? 1.6 : 1.1,
      });
      const thumb = Math.min(38, Math.max(24, card.h - 12));
      const tx = card.x + 8;
      const ty = card.y + (card.h - thumb) / 2;
      if (!this._p20Icon(ctx, 'modes', String(m.id || '').indexOf('challenge:') === 0 ? String(m.id).slice(10) : (m.id === 'solo' ? 'story' : m.id), tx, ty, thumb, thumb)) {
        this._modeIcon(ctx, m.id, tx + thumb / 2, ty + thumb / 2, thumb * 0.66, C.paperInk);
      }
      const textX = tx + thumb + 10;
      const tagW = Math.ceil((ctx.font = `bold 9px ${FONT.body}`, ctx.measureText(diff).width)) + 12;
      drawTag(ctx, diff, card.x + card.w - 8, card.y + (card.h < 52 ? 5 : 8), {
        size: 9, tone: tone === E1.danger ? 'danger' : tone === E1.paper ? 'paper' : 'accent',
        align: 'right', padX: 4, h: 14,
      });
      const nameMax = card.x + card.w - 10 - tagW - 8 - textX;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = C.paperInk;
      ctx.font = `bold ${this._portrait ? 14 : 13}px ${FONT.display}`;
      _snapText(ctx, m.name || '', textX, card.y + (card.h < 52 ? 16 : 18), Math.max(24, nameMax));
      if (cur && card.h >= 46) {
        ctx.textAlign = 'right';
        ctx.fillStyle = C.cinnabarDim;
        ctx.font = `bold 9px ${FONT.body}`;
        _snapText(ctx, '当前', card.x + card.w - 10, card.y + card.h - 6);
        ctx.textAlign = 'left';
      }
      const best = this._modeBestText(m);
      const cond = this._modeCondText(m);
      if (card.h >= 56) {
        ctx.fillStyle = C.paperInkSoft;
        ctx.font = `10px ${FONT.body}`;
        _snapText(ctx, m.desc || this._modeRuleFoot(m), textX, card.y + 32, card.x + card.w - 10 - textX);
        ctx.fillStyle = C.paperInk;
        ctx.font = `bold 9px ${FONT.body}`;
        _snapText(ctx, best, textX, card.y + 45, card.x + card.w - 10 - textX - (cur ? 28 : 0));
        ctx.fillStyle = C.paperInkSoft;
        ctx.font = `9px ${FONT.body}`;
        _snapText(ctx, cond, textX, card.y + 57, card.x + card.w - 10 - textX);
      } else if (card.h >= 46) {
        ctx.fillStyle = C.paperInk;
        ctx.font = `bold 9px ${FONT.body}`;
        _snapText(ctx, `${best} · ${cond}`, textX, card.y + 31, card.x + card.w - 10 - textX);
        ctx.fillStyle = C.paperInkSoft;
        ctx.font = `8px ${FONT.body}`;
        _snapText(ctx, m.desc || this._modeRuleFoot(m), textX, card.y + 42, card.x + card.w - 10 - textX - (cur ? 28 : 0));
      } else {
        ctx.fillStyle = C.paperInkSoft;
        ctx.font = `9px ${FONT.body}`;
        _snapText(ctx, `${best} · ${m.desc || this._modeRuleFoot(m)}`, textX, card.y + 28, card.x + card.w - 10 - textX);
      }
    }
    const foot = this._modeFoot;
    if (foot) {
      const cm = this._modeItem();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = tokAlpha(C.boneDim, 0.9);
      ctx.font = `10px ${FONT.body}`;
      _snapText(ctx, this._modeRuleFoot(cm), foot.x, foot.y + foot.h * 0.55, foot.w);
    }
    ctx.restore();
  }

  
  _renderBoard(ctx, seed) {
    const T = theme();
    const w = this.w, h = this.h;
    const p = this._boardPanel;
    ctx.save();
    ctx.fillStyle = T.scrim;
    ctx.fillRect(0, 0, w, h);
    this._panel(ctx, p.x, p.y, p.w, p.h, 20);
    const pad = this._portrait ? 20 : 30;
    this._kicker(ctx, '每 日 潮 汐', p.x + pad, p.y + 34, T.accentA(0.64));
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = T.ink;
    ctx.font = `bold ${this._portrait ? 26 : 30}px ${T.font}`;
    const now = new Date();
    const todaySeed = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
    _snapText(ctx, '个人最佳', p.x + pad, p.y + (this._portrait ? 68 : 74));
    ctx.fillStyle = T.dim;
    ctx.font = `10px ${T.font}`;
    _snapText(ctx, seed === todaySeed
      ? `种子 ${seed} · 本机记录，每天 0 点换图`
      : `种子 ${seed} · 分享航线 · 本机记录`, p.x + pad, p.y + (this._portrait ? 88 : 98));

    const list = this.lb ? this.lb.top(seed, 5) : [];
    const top = p.y + (this._portrait ? 108 : 124);
    const bottom = p.y + p.h - 42;
    if (!list.length) {
      const cx = p.x + p.w / 2, cy = (top + bottom) / 2;
      for (let i = 1; i <= 3; i++) {
        ctx.strokeStyle = T.accentA(0.09 / i + 0.03);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(cx, cy, 30 + i * 24, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = T.accentA(0.55);
      ctx.beginPath(); ctx.arc(cx, cy, 2.5, 0, Math.PI * 2); ctx.fill();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = T.dim;
      ctx.font = `13px ${T.font}`;
      _snapText(ctx, '今天还没有记录 · 出航把分数写上去', cx, cy + 8);
      ctx.fillStyle = T.faint;
      ctx.font = `10px ${T.font}`;
      _snapText(ctx, seed === todaySeed ? '每日 0 点换图，本机记录' : '分享航线 · 本机记录', cx, cy + 30);
    } else if (this._portrait) {
      const rowH = Math.min(64, Math.floor((bottom - top) / 5));
      list.forEach((e, i) => {
        const y = top + i * rowH;
        if (i === 0) {
          ctx.fillStyle = T.accentA(0.07);
          this._rrect(ctx, p.x + pad - 8, y + 2, p.w - pad * 2 + 16, rowH - 6, 2);
          ctx.fill();
        }
        const medal = i === 0 ? T.hi : i === 1 ? E1.inkSoft : i === 2 ? E1.paper : null;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = medal || T.dim;
        ctx.font = `bold ${i === 0 ? 22 : 18}px ${T.font}`;
        _snapText(ctx, `${i + 1}`, p.x + pad, y + rowH / 2 - 4);
        ctx.fillStyle = medal || T.inkSoft;
        ctx.font = `bold 18px ${T.font}`;
        _snapText(ctx, `${e.score}`, p.x + pad + 34, y + rowH / 2 - 6);
        ctx.fillStyle = T.dim;
        ctx.font = `10px ${T.font}`;
        _snapText(ctx, `${e.kills} 杀 · Lv${e.level} · ${Number(e.time).toFixed(1)}s`, p.x + pad + 34, y + rowH / 2 + 13);
        ctx.textAlign = 'right';
        ctx.fillStyle = T.faint;
        ctx.font = `10px ${T.font}`;
        _snapText(ctx, e.date || '', p.x + p.w - pad, y + rowH / 2);
      });
    } else {
      const cols = [pad, pad + 90, pad + 214, pad + 306, pad + 388];
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = T.dim;
      ctx.font = `10px ${T.font}`;
      ['名次', '分数', '击杀', '等级', '存活'].forEach((l, i) => _snapText(ctx, l, p.x + cols[i], top));
      ctx.textAlign = 'right';
      _snapText(ctx, '日期', p.x + p.w - pad, top);
      const rowH = Math.min(36, Math.floor((bottom - top - 10) / 5));
      list.forEach((e, i) => {
        const y = top + 16 + i * rowH;
        if (i === 0) {
          ctx.fillStyle = T.accentA(0.07);
          this._rrect(ctx, p.x + pad - 8, y - 5, p.w - pad * 2 + 16, rowH - 4, 2);
          ctx.fill();
        }
        const medal = i === 0 ? T.hi : i === 1 ? E1.inkSoft : i === 2 ? E1.paper : null;
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'left';
        ctx.fillStyle = medal || T.dim;
        ctx.font = `bold 14px ${T.font}`;
        _snapText(ctx, `${i + 1}`, p.x + cols[0], y + rowH / 2);
        ctx.fillStyle = medal || T.inkSoft;
        ctx.font = `bold 15px ${T.font}`;
        _snapText(ctx, `${e.score}`, p.x + cols[1], y + rowH / 2);
        ctx.fillStyle = T.dim;
        ctx.font = `11px ${T.font}`;
        _snapText(ctx, `${e.kills}`, p.x + cols[2], y + rowH / 2);
        _snapText(ctx, `Lv${e.level}`, p.x + cols[3], y + rowH / 2);
        _snapText(ctx, `${Number(e.time).toFixed(1)}s`, p.x + cols[4], y + rowH / 2);
        ctx.textAlign = 'right';
        ctx.fillStyle = T.faint;
        _snapText(ctx, e.date || '', p.x + p.w - pad, y + rowH / 2);
      });
    }
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = T.faint;
    ctx.font = `10px ${T.font}`;
    _snapText(ctx, '只保存本地前五；撤离与沉船都会计入', p.x + pad, p.y + p.h - 14);
    this._drawCloseX(ctx, this._boardClose, T);
    ctx.restore();
  }

  
  _layoutGoals() {
    const w = this.w, h = this.h;
    const portrait = this._portrait;
    const pw = Math.min(portrait ? w - 24 : 880, w - 24);
    const ph = Math.min(h - 24, portrait ? 690 : 462);
    const p = { x: (w - pw) / 2, y: (h - ph) / 2, w: pw, h: ph };
    this._goalsPanel = p;
    this._goalsClose = { x: p.x + p.w - 46, y: p.y + 12, w: 30, h: 30 };
    const compact = portrait ? ph < 560 : ph < 380;
    const pad = portrait ? 18 : (compact ? 20 : 28);
    const headH = compact ? 76 : 104;
    const footH = 24;
    const gap = compact ? 8 : 12;
    const cols = portrait ? 1 : 2, rows = portrait ? 4 : 2;
    const gx = p.x + pad, gy = p.y + headH, gw = p.w - pad * 2;
    const gh = p.h - headH - footH - pad * 0.4;
    const cw = (gw - gap * (cols - 1)) / cols, ch = (gh - gap * (rows - 1)) / rows;
    this._goalsCells = [];
    for (let i = 0; i < 4; i++) {
      const col = i % cols, row = Math.floor(i / cols);
      this._goalsCells.push({ x: gx + col * (cw + gap), y: gy + row * (ch + gap), w: cw, h: ch });
    }
    const c3 = this._goalsCells[3], c2 = this._goalsCells[2];
    this._goalsClaim = { x: c3.x + c3.w - 124, y: c3.y + c3.h - 28, w: 124, h: 26 };
    this._goalsAchBtn = { x: c2.x + c2.w - 86, y: c2.y + c2.h - 26, w: 86, h: 24 };
    this._goalsCompact = compact;
    this._goalsPad = pad;
  }

  _goalsTap(x, y) {
    if (hitBox(this._goalsClose, x, y, 0, 44)) { this.showGoals = false; this.goalsMsg = ''; return null; }
    if (hitBox(this._goalsAchBtn, x, y, 0, 44)) {
      this._closeModals('showCodex'); this.showGoals = false; this.showCodex = true;
      this.codexTab = 8; this._achPage = 0; this._codexScroll = 0; this._codexVel = 0; this._codexOpen = null; this._codexOpenK = 0;
      try { if (this.archive) this.archive.reload(); } catch (e) { }
      return null;
    }
    const s = this.daily ? this.daily.summary() : null;
    if (s && s.claimable && hitBox(this._goalsClaim, x, y, 0, 44)) {
      const got = this.daily.claimAll();
      if (got && got.relics) { this.meta.addRelics(got.relics); this.goalsMsg = `已领取 +${got.relics} 遗物`; }
      else this.goalsMsg = '当前没有可领取的目标';
      return null;
    }
    const p = this._goalsPanel;
    const inPanel = p && x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h;
    if (!inPanel) {
      this.showGoals = false; this.goalsMsg = '';
      // 点面板外落在页脚入口时，一步切到对应页而非只关闭
      for (const b of this.buttons) {
        if (!['daily', 'today', 'more', 'settings', 'goals'].includes(b.id) || !hitBox(b, x, y, 5, 44)) continue;
        if (b.id === 'daily') { this.showDaily = true; this.dailyMsg = ''; this._layoutDaily(); }
        else if (b.id === 'today') { this.showBoard = true; }
        else if (b.id === 'more') { this.showMore = true; this._moreScroll = 0; this._moreVel = 0; this._layoutMore(); }
        else if (b.id === 'settings') { this.showSettings = true; this.showFeedback = false; }
        else if (b.id === 'goals') { this._closeModals('showGoals'); this.showGoals = true; this.goalsMsg = ''; this._layoutGoals(); }
        break;
      }
    }
    return null;
  }

  _renderGoals(ctx) {
    const T = theme();
    const w = this.w, h = this.h, p = this._goalsPanel;
    if (!p) return;
    const portrait = this._portrait, compact = this._goalsCompact;
    const pad = this._goalsPad;
    const cells = this._goalsCells || [];
    ctx.save();
    ctx.fillStyle = T.scrim;
    ctx.fillRect(0, 0, w, h);
    this._panel(ctx, p.x, p.y, p.w, p.h, 20);
    this._kicker(ctx, '航 程  ·  目 标 总 览', p.x + pad, p.y + (compact ? 18 : 24), T.accentA(0.64));
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = T.ink;
    ctx.font = `bold ${compact ? 21 : (portrait ? 26 : 30)}px ${NF.title}`;
    _snapText(ctx, '航程目标', p.x + pad, p.y + (compact ? 40 : 56));
    ctx.fillStyle = T.dim;
    ctx.font = `${compact ? 9 : 10}px ${NF.body}`;
    const sub = portrait ? '熟练度 · 潮汐 · 成就 · 每日' : '熟练度 / 潮汐层级 / 成就 / 每日目标 · 进度来自本机真实存档';
    _snapText(ctx, this._fitText(ctx, sub, p.w - pad * 2 - 50), p.x + pad, p.y + (compact ? 59 : 79));

    const cellHead = (c, kicker, title, subT) => {
      ctx.fillStyle = 'rgba(222,182,116,0.20)';
      ctx.fillRect(c.x, c.y, c.w, 1);
      this._kicker(ctx, kicker, c.x, c.y + 15, T.accentA(0.68));
      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = T.ink; ctx.font = `${compact ? 15 : 17}px ${NF.title}`;
      _snapText(ctx, title, c.x, c.y + (compact ? 35 : 39));
      if (subT) {
        ctx.textAlign = 'right'; ctx.fillStyle = T.dim; ctx.font = `${compact ? 9 : 10}px ${NF.body}`;
        _snapText(ctx, subT, c.x + c.w, c.y + (compact ? 33 : 37));
      }
    };
    const thinBar = (x, y, ww, ratio, col) => {
      ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillRect(x, y, ww, 2);
      ctx.fillStyle = col; ctx.fillRect(x, y, Math.max(0, Math.min(1, ratio)) * ww, 2);
    };

    // 1 熟练度
    if (cells[0]) {
      const c = cells[0], top = c.y + (compact ? 44 : 48);
      const ships = (CONFIG.ships || []).slice(0, 5);
      let maxed = 0;
      const rows = ships.map((sh) => { const st = this._masteryOf(sh.id); if (st.maxed) maxed++; return { name: sh.name, st }; });
      cellHead(c, '熟 练 度', '舰船熟练', `${maxed}/${rows.length} 满级`);
      const rh = Math.max(12, Math.min(24, (c.y + c.h - 2 - top) / Math.max(1, rows.length)));
      rows.forEach(({ name, st }, i) => {
        const yy = top + i * rh, by = yy + rh - 4;
        ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
        ctx.fillStyle = st.maxed ? T.hi : T.inkSoft; ctx.font = `${compact ? 10 : 11}px ${NF.body}`;
        _snapText(ctx, name, c.x, by - 2);
        ctx.textAlign = 'right'; ctx.fillStyle = st.maxed ? T.accentA(0.92) : T.dim; ctx.font = `${compact ? 9 : 10}px ${NF.num}`;
        const tx = st.maxed ? 'Lv5 满级' : `Lv${st.level} · ${st.xp}/${st.nextXp}`;
        _snapText(ctx, tx, c.x + c.w, by - 2);
        thinBar(c.x, by, c.w, st.progress, st.maxed ? T.accentA(0.86) : 'rgba(148,214,226,0.62)');
      });
    }

    // 2 潮汐层级
    if (cells[1]) {
      const c = cells[1], top = c.y + (compact ? 44 : 48);
      let ws = this._worldSave;
      if (!ws) { try { ws = this._worldSave = new WorldSave(); ws.reload(); } catch (e) { ws = null; } }
      const tn = ['平潮', '涨潮', '怒潮'];
      let located = 0;
      const rows = (REGION_ORDER || []).map((id) => {
        const rg = REGIONS[id] || { name: id };
        let rst = null, tier = 0;
        try { rst = ws && ws.region ? ws.region(id) : null; tier = ws && ws.tideTier ? ws.tideTier(id) : 0; } catch (e) { }
        const known = !!(rst && rst.state !== 'unknown');
        if (known) located++;
        return { name: rg.name, known, tier, cleared: !!(rst && rst.cleared), prog: rst ? (rst.cleared ? 1 : (rst.progress | 0) / Math.max(1, WORLD.surveyMax)) : 0 };
      });
      cellHead(c, '潮 汐 层 级', '五海潮位', `已定位 ${located}/${rows.length}`);
      const rh = Math.max(12, Math.min(24, (c.y + c.h - 2 - top) / Math.max(1, rows.length)));
      rows.forEach((r, i) => {
        const yy = top + i * rh, by = yy + rh - 4;
        ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
        ctx.fillStyle = r.known ? T.inkSoft : T.faint; ctx.font = `${compact ? 10 : 11}px ${NF.body}`;
        _snapText(ctx, r.name, c.x, by - 2);
        ctx.textAlign = 'right';
        ctx.fillStyle = r.tier > 0 ? T.accentA(0.95) : (r.known ? T.dim : T.faint);
        ctx.font = `${compact ? 9 : 10}px ${NF.body}`;
        const tx = r.known ? `${tn[r.tier] || '平潮'} ${r.tier}/2${r.cleared ? ' · 已通' : ` · ${Math.max(0, Math.round(r.prog * WORLD.surveyMax))}/${WORLD.surveyMax}`}` : `未定位 · ${tn[r.tier] || '平潮'} 0/2`;
        _snapText(ctx, tx, c.x + c.w, by - 2);
        thinBar(c.x, by, c.w, r.prog, r.tier > 0 ? T.accentA(0.9) : 'rgba(148,214,226,0.55)');
      });
    }

    // 3 成就
    if (cells[2]) {
      const c = cells[2];
      let ad = {};
      try { ad = (this.archive && this.archive.data && this.archive.data.ach) || {}; } catch (e) { ad = {}; }
      const got = ACHIEVEMENTS.filter((a) => ad[a.id]).length;
      const total = ACHIEVEMENTS.length;
      cellHead(c, '成 就', '航程徽记', `已达成 ${got}/${total}`);
      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = T.ink; ctx.font = `${compact ? 22 : 26}px ${NF.num}`;
      _snapText(ctx, `${got}`, c.x, c.y + (compact ? 66 : 74));
      ctx.fillStyle = T.dim; ctx.font = `${compact ? 10 : 11}px ${NF.num}`;
      _snapText(ctx, ` / ${total}`, c.x + Math.max(18, got >= 100 ? 40 : got >= 10 ? 28 : 17), c.y + (compact ? 66 : 74));
      thinBar(c.x, c.y + (compact ? 73 : 82), Math.max(40, c.w * 0.48), total ? got / total : 0, T.accentA(0.86));
      const locked = ACHIEVEMENTS.filter((a) => !ad[a.id]).slice(0, 2);
      ctx.font = `${compact ? 9 : 10}px ${NF.body}`; ctx.fillStyle = T.dim;
      locked.forEach((a, i) => {
        const yy = c.y + (compact ? 90 : 102) + i * (compact ? 12 : 14);
        if (yy > this._goalsAchBtn.y - 4) return;
        _snapText(ctx, this._fitText(ctx, `· ${a.name}：${a.hint}`, c.w - 92), c.x, yy);
      });
      if (!locked.length) {
        ctx.fillStyle = T.accentA(0.9); ctx.font = `${compact ? 9 : 10}px ${NF.body}`;
        _snapText(ctx, '全部成就已达成 · 五海无憾', c.x, c.y + (compact ? 90 : 102));
      }
      const b = this._goalsAchBtn;
      ctx.textAlign = 'right'; ctx.fillStyle = T.accentA(0.95); ctx.font = `${compact ? 10 : 11}px ${NF.body}`;
      _snapText(ctx, '查看成就 →', b.x + b.w, b.y + b.h - 6);
      ctx.fillStyle = T.accentA(0.35); ctx.fillRect(b.x + 10, b.y + b.h - 3, b.w - 14, 1);
    }

    // 4 每日
    if (cells[3]) {
      const c = cells[3], b = this._goalsClaim;
      let s = null;
      try { s = this.daily ? this.daily.summary() : null; } catch (e) { s = null; }
      const claimable = !!(s && s.claimable);
      cellHead(c, '每 日', '今日目标', s ? `${s.done}/${s.total} 已达成` : '暂不可用');
      const top = c.y + (compact ? 44 : 48);
      if (!s) {
        ctx.fillStyle = T.dim; ctx.font = `${compact ? 10 : 11}px ${NF.body}`;
        _snapText(ctx, '每日目标暂不可用', c.x, top + 12);
      } else {
        const avail = Math.max(18, b.y - 4 - top);
        const rh = Math.max(11, Math.min(20, avail / Math.max(1, s.items.length)));
        s.items.forEach((it, i) => {
          const yy = top + i * rh, by = yy + rh - 4;
          ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
          ctx.fillStyle = it.claimed ? T.faint : (it.done ? T.hi : T.inkSoft);
          ctx.font = `${compact ? 10 : 11}px ${NF.body}`;
          _snapText(ctx, it.label, c.x, by - 2);
          ctx.textAlign = 'right';
          ctx.fillStyle = it.claimed ? T.faint : (it.done ? T.accentA(0.95) : T.dim);
          ctx.font = `${compact ? 9 : 10}px ${NF.body}`;
          const tag = it.claimed ? '已领取' : (it.done ? '可领取' : `${it.cur}/${it.target}`);
          _snapText(ctx, tag, c.x + c.w, by - 2);
          thinBar(c.x, by, c.w, Math.min(1, it.cur / Math.max(1, it.target)), it.done ? T.accentA(0.86) : 'rgba(148,214,226,0.55)');
        });
      }
      ctx.textAlign = 'right'; ctx.textBaseline = 'alphabetic';
      const footTxt = claimable ? `领取 +${s.reward} 遗物 →` : (s && s.done >= s.total ? '今日已领取 · 明晨刷新' : '在「每日」查看并领取');
      ctx.fillStyle = claimable ? T.accentA(0.98) : T.faint;
      ctx.font = `${compact ? 10 : 11}px ${NF.body}`;
      _snapText(ctx, footTxt, b.x + b.w, b.y + b.h - 6);
      if (claimable) { ctx.fillStyle = T.accentA(0.35); ctx.fillRect(b.x + 8, b.y + b.h - 3, b.w - 10, 1); }
      else b.clickable = false;
    }

    const msg = this.goalsMsg;
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = msg ? T.accentA(0.95) : T.faint;
    ctx.font = `${compact ? 9 : 10}px ${NF.body}`;
    _snapText(ctx, msg || '进度实时读取本机存档 · 熟练度在船坞、潮汐在海图调整、成就在图鉴「成就」', p.x + pad, p.y + p.h - 10);
    this._drawCloseX(ctx, this._goalsClose, T);
    ctx.restore();
  }

  _claimDaily() {
    if (!this.daily) { this.dailyMsg = '每日目标暂不可用'; return; }
    const got = this.daily.claimAll();
    if (!got || !got.relics) { this.dailyMsg = '当前没有可领取的目标'; return; }
    this.meta.addRelics(got.relics);
    this.dailyMsg = `已领取 +${got.relics} 遗物`;
  }

  
  _renderDaily(ctx) {
    const T = theme();
    const w = this.w, h = this.h;
    const p = this._dailyPanel;
    if (!p) return;
    const portrait = this._portrait;
    const pad = portrait ? 20 : 30;
    
    const compact = portrait ? p.h < 430 : p.h < 330;
    ctx.save();
    ctx.fillStyle = T.scrim;
    ctx.fillRect(0, 0, w, h);
    this._panel(ctx, p.x, p.y, p.w, p.h, 20);

    this._kicker(ctx, '手 记  ·  今 日 目 标', p.x + pad, p.y + (compact ? 24 : (portrait ? 30 : 34)), T.accentA(0.64));
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = T.ink;
    ctx.font = `bold ${compact ? 22 : (portrait ? 26 : 30)}px ${T.font}`;
    _snapText(ctx, '今日目标', p.x + pad, p.y + (compact ? 54 : (portrait ? 68 : 74)));
    ctx.fillStyle = T.dim;
    ctx.font = `10px ${T.font}`;
    _snapText(ctx, '每天 0 点刷新 · 达成后在这里领取遗物', p.x + pad, p.y + (compact ? 74 : (portrait ? 88 : 98)));

    const s = this.daily ? this.daily.summary() : null;
    if (!s) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = T.dim;
      ctx.font = `13px ${T.font}`;
      _snapText(ctx, '每日目标暂不可用', p.x + p.w / 2, p.y + p.h / 2);
      this._drawCloseX(ctx, this._dailyClose, T);
      ctx.restore();
      return;
    }

    const top = p.y + (compact ? 90 : (portrait ? 108 : 124));
    const claim = this._dailyClaim;
    const bottom = claim.y - 12;
    const rowH = Math.max(30, Math.min(portrait ? 74 : 64, Math.floor((bottom - top) / 3)));
    s.items.forEach((it, i) => {
      const y = top + i * rowH;
      const rw = p.w - pad * 2;
      if (it.done) {
        ctx.fillStyle = T.accentA(it.claimed ? 0.035 : 0.07);
        this._rrect(ctx, p.x + pad - 8, y + 2, rw + 16, rowH - 8, 2);
        ctx.fill();
      }
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = it.claimed ? T.faint : (it.done ? T.hi : T.inkSoft);
      ctx.font = `bold ${compact ? 13 : (portrait ? 15 : 14)}px ${T.font}`;
      _snapText(ctx, it.label, p.x + pad, y + rowH * 0.30);
      ctx.textAlign = 'right';
      ctx.fillStyle = it.claimed ? T.faint : (it.done ? T.hi : T.dim);
      ctx.font = `bold ${compact ? 11 : (portrait ? 13 : 12)}px ${T.font}`;
      const tag = it.claimed ? '已领取' : (it.done ? '可领取' : `${it.cur}/${it.target}`);
      _snapText(ctx, tag, p.x + p.w - pad, y + rowH * 0.30);
      
      const by = y + rowH * 0.56;
      const bw = p.w - pad * 2;
      const bh = 5;
      drawBar(ctx, p.x + pad, by, bw, bh + 2, Math.max(0, Math.min(1, it.cur / it.target)), { fill: it.claimed ? E1.dim : E1.accent });
      if (!it.done) {
        ctx.textAlign = 'left';
        ctx.fillStyle = T.faint;
        ctx.font = `${compact ? 8 : 9}px ${T.font}`;
        _snapText(ctx, `进度 ${it.cur}/${it.target} · 奖励 ${it.reward} 遗物`, p.x + pad, y + rowH * 0.84);
      }
    });

    
    const ready = s.claimable;
    ctx.save();
    const btnText = ready ? `领取 +${s.reward} 遗物` : (s.done >= s.total ? '今日目标已全部领取' : '继续航行推进目标');
    drawButton(ctx, claim, btnText, { style: ready ? 'primary' : 'disabled', size: 13, font: T.font, maxW: claim.w - 16 });
    if (this.dailyMsg) {
      ctx.textAlign = 'right';
      ctx.fillStyle = T.faint;
      ctx.font = `10px ${T.font}`;
      _snapText(ctx, this.dailyMsg, claim.x - 12, claim.y + claim.h / 2);
    }
    ctx.restore();

    this._drawCloseX(ctx, this._dailyClose, T);
    ctx.restore();
  }

  
  
  _renderLobby(ctx) {
    const T = theme();
    const w = this.w, h = this.h;
    const r = this._lobbyRects();
    
    if (this.onlineRoom) { this._renderLobbyRoom(ctx, r); return; }
    const p = r.p;
    const pad = r.portrait ? (r.compact ? 16 : 20) : (r.compact ? 18 : 26);
    ctx.save();
    ctx.fillStyle = T.scrim;
    ctx.fillRect(0, 0, w, h);
    this._panel(ctx, p.x, p.y, p.w, p.h, 20);

    const stateMap = {
      idle: '未连接', connecting: '连接中…', open: '已连接', lobby: '已连接', waiting: '房间等待中',
      playing: '对局中', reconnecting: '重连中…', offline: '联机服未连接', closed: '已断开',
      unconfigured: '联机暂未开放',
    };
    const connected = !!(this.net && this.net.connected);
    const compact = r.compact;

    
    this._kicker(ctx, '航 路  ·  联 机', p.x + pad, p.y + (compact ? 24 : (r.portrait ? 22 : 34)), T.accentA(0.62));
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = T.ink;
    ctx.font = `bold ${r.portrait ? 24 : (compact ? 22 : 30)}px ${T.font}`;
    _snapText(ctx, '联机大厅', p.x + pad, p.y + (r.portrait ? 52 : (compact ? 46 : 70)));

    const stText = stateMap[this.netState] || this.netState;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    const stY = p.y + (r.portrait ? 58 : (compact ? 40 : 58));
    ctx.fillStyle = connected ? T.success : (this.netState === 'reconnecting' ? T.hi : T.dim);
    ctx.font = `10px ${T.font}`;
    const lat = connected ? ` · ${Math.round(this.net.latency || 0)}ms` : '';
    _snapText(ctx, `${connected ? '●' : '○'} ${stText}${lat}`, p.x + p.w - pad - (r.portrait ? 0 : (compact ? 210 : 44)), stY);
    if (!connected) this._actionBtn(ctx, r.retry, '重连', 'ghost', 10);

    const drawToggle = (b, label, active, color, disabled) => {
      ctx.fillStyle = disabled ? tokAlpha(C.bone, 0.02)
        : (active ? T.accentA(0.16) : (T.dark ? tokAlpha(C.bone, 0.04) : tokAlpha(C.bone, 0.6)));
      this._rrect(ctx, b.x, b.y, b.w, b.h, 2); ctx.fill();
      ctx.strokeStyle = disabled ? T.lineA(0.14) : (active ? color : T.lineA(0.24));
      ctx.lineWidth = active ? 1.2 : 1;
      this._rrect(ctx, b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1, 2); ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = disabled ? T.faint : (active ? T.hi : T.dim);
      ctx.font = `bold ${r.portrait ? 11 : 12}px ${T.font}`;
      _snapText(ctx, label, b.x + b.w / 2, b.y + b.h / 2 + 1);
    };
    drawToggle(r.modePvp, WORLD.pvpEnabled ? '对战 PvP' : '竞技场 · 暂未开放',
      WORLD.pvpEnabled && this.lobbyMode === 'pvp', E1.dangerA(0.72), !WORLD.pvpEnabled);
    drawToggle(r.modeCoop, '合作清图', this.lobbyMode === 'coop', E1.accentA(0.75), false);

    this._actionBtn(ctx, r.quick, this.lobbyMode === 'coop' ? '快速匹配队友' : '快速匹配对手', 'primary', r.portrait ? 13 : 14);
    this._actionBtn(ctx, r.create, this.lobbyMode === 'coop' ? '创建合作房' : '创建房间', 'ghost', 11);
    this._actionBtn(ctx, r.refresh, '刷新列表', 'ghost', 11);

    
    const listTop = r.rows[0].y;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = T.accentA(0.58);
    ctx.font = `10px ${T.font}`;
    this._tracked(ctx, '等 待 中 的 房 间', r.rows[0].x, listTop - 12, 1.6);

    if (!this.rooms.length) {
      const row = r.rows[0];
      const last = r.rows[r.rows.length - 1];
      const eh = last.y + last.h - row.y;
      this._card(ctx, row.x, row.y, row.w, eh, { r: 10 });
      
      const cx = row.x + row.w / 2, cy = row.y + eh / 2;
      for (let i = 1; i <= 3; i++) {
        ctx.strokeStyle = T.accentA(0.10 / i + 0.03);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(cx, cy, 26 + i * 22, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = T.accentA(0.5);
      ctx.beginPath(); ctx.arc(cx, cy, 2.5, 0, Math.PI * 2); ctx.fill();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = T.dim;
      ctx.font = `11px ${T.font}`;
      _snapText(ctx, connected ? '暂无等待中的房间 · 点「快速匹配」试试' : '联机服未连接，本地模式不受影响', cx, row.y + eh - 34);
    } else {
      for (let i = 0; i < r.rows.length; i++) {
        const row = r.rows[i];
        const room = this.rooms[i];
        if (!room) break;
        this._card(ctx, row.x, row.y, row.w, row.h, { r: 9 });
        const coop = room.mode === 'coop';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = coop ? E1.accentHi : E1.danger;
        ctx.font = `bold 10px ${T.font}`;
        _snapText(ctx, coop ? '合作' : '对战', row.x + 12, row.y + row.h / 2);
        ctx.fillStyle = T.ink;
        ctx.font = `bold ${r.portrait ? 15 : 17}px monospace`;
        _snapText(ctx, room.code, row.x + 48, row.y + row.h / 2 + 1);
        const host = (room.players || []).find((q) => q.role === 'host');
        ctx.fillStyle = T.dim;
        ctx.font = `10px ${T.font}`;
        _snapText(ctx, host ? host.name : '房主', row.x + (r.portrait ? 128 : 150), row.y + row.h / 2);
        _snapText(ctx, `${(room.players || []).length}/2`, row.x + row.w - (r.portrait ? 58 : 72), row.y + row.h / 2);
        ctx.textAlign = 'right';
        ctx.fillStyle = T.accentA(0.9);
        ctx.font = `bold 10px ${T.font}`;
        _snapText(ctx, '加入 ›', row.x + row.w - 12, row.y + row.h / 2);
      }
    }

    
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = T.accentA(0.58);
    ctx.font = `10px ${T.font}`;
    this._tracked(ctx, '房 号 加 入', r.codeBox.x, r.codeBox.y - 10, 1.6);

    const box = r.codeBox;
    this._card(ctx, box.x, box.y, box.w, box.h, { active: this.code.length === 6, r: 9 });
    const cellW = (box.w - 16) / 6;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < 6; i++) {
      const cx = box.x + 8 + cellW * (i + 0.5);
      const ch = this.code[i];
      if (ch) {
        ctx.fillStyle = T.hi;
        ctx.font = `bold ${r.portrait ? 16 : 18}px monospace`;
        _snapText(ctx, ch, cx, box.y + box.h / 2 + 1);
      } else {
        ctx.fillStyle = T.lineA(0.28);
        ctx.fillRect(cx - cellW * 0.28, box.y + box.h * 0.55, cellW * 0.56, 1);
      }
    }

    for (const k of r.keys) {
      const usable = k.id === 'kjoin' ? (connected && this.code.length === 6) : connected;
      const active = k.id === 'kjoin' && usable;
      ctx.save();
      if (!usable) ctx.globalAlpha = 0.5;
      ctx.fillStyle = active ? T.accentA(0.85) : (T.dark ? tokAlpha(C.bone, 0.045) : tokAlpha(C.bone, 0.66));
      this._rrect(ctx, k.x, k.y, k.w, k.h, 2); ctx.fill();
      ctx.strokeStyle = active ? E1.accentA(0.6) : T.lineA(0.20);
      ctx.lineWidth = 1;
      this._rrect(ctx, k.x + 0.5, k.y + 0.5, k.w - 1, k.h - 1, 2); ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = active ? T.primaryInk : (usable ? T.inkSoft : T.faint);
      ctx.font = `${k.id === 'kjoin' ? `bold ${r.portrait ? 12 : 11}px ${T.font}` : `bold ${r.portrait ? 14 : 13}px ${T.font}`}`;
      _snapText(ctx, k.label, k.x + k.w / 2, k.y + k.h / 2 + 1);
      ctx.restore();
    }

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    if (this.netError) {
      ctx.fillStyle = T.dangerA(0.95);
      ctx.font = `10px ${T.font}`;
      _snapText(ctx, this.netError, p.x + pad, p.y + p.h - 16);
    } else {
      ctx.fillStyle = T.faint;
      ctx.font = `10px ${T.font}`;
      _snapText(ctx, connected ? '同一张图 · 主机权威 · 断线 30 秒内可重连' : '连不上联机服时在线入口灰显，单机与本地双人照常可玩', p.x + pad, p.y + p.h - 16);
    }
    this._drawCloseX(ctx, r.close, T);
    ctx.restore();
    this._renderReconnect(ctx);
  }

  _renderLobbyRoom(ctx, r) {
    const T = theme();
    const p = r.p, room = this.onlineRoom;
    const coop = room.mode === 'coop';
    const compact = !!r.compact;
    const portrait = !!r.portrait;
    const pad = portrait ? 20 : 26;
    ctx.save();
    ctx.fillStyle = T.scrim;
    ctx.fillRect(0, 0, this.w, this.h);
    this._panel(ctx, p.x, p.y, p.w, p.h, 20);

    this._kicker(ctx, coop ? '同 屏 双 人  ·  房 间' : '对 战  ·  房 间', p.x + pad, p.y + (compact ? 24 : (portrait ? 24 : 34)), T.accentA(0.64));
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = T.ink;
    ctx.font = `bold ${portrait ? 24 : 28}px ${T.font}`;
    _snapText(ctx, coop ? '双人合作' : '1 V 1 对战', p.x + pad, p.y + (portrait ? 56 : (compact ? 48 : 68)));

    ctx.textAlign = 'center';
    ctx.fillStyle = T.hi;
    ctx.font = `bold ${portrait ? 38 : (compact ? 32 : 44)}px monospace`;
    _snapText(ctx, room.code, p.x + p.w / 2, p.y + (portrait ? 118 : (compact ? 94 : 136)));
    ctx.fillStyle = T.dim;
    ctx.font = `10px ${T.font}`;
    _snapText(ctx, `你是${this.myRole === 'host' ? '房主' : '客机'} · 把房号发给${coop ? '队友' : '对手'}`, p.x + p.w / 2, p.y + (portrait ? 140 : (compact ? 112 : 160)));

    
    const players = room.players || [];
    const seatW = portrait ? (p.w - pad * 2 - 14) / 2 : 200;
    const seatH = portrait ? 82 : 86;
    const seatY = p.y + (portrait ? 168 : (compact ? 130 : 196));
    for (let i = 0; i < 2; i++) {
      const q = players[i];
      const sx = portrait ? p.x + pad + i * (seatW + 14) : p.x + p.w / 2 + (i === 0 ? -seatW - 10 : 10);
      this._card(ctx, sx, seatY, seatW, seatH, { active: !!q, r: 12 });
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = q ? T.ink : T.faint;
      ctx.font = `bold ${portrait ? 12 : 13}px ${T.font}`;
      _snapText(ctx, q ? q.name : (coop ? '等待队友…' : '等待对手…'), sx + seatW / 2, seatY + seatH * 0.38);
      ctx.fillStyle = q ? T.success : T.faint;
      ctx.font = `10px ${T.font}`;
      _snapText(ctx, q ? (q.role === 'host' ? '房主 · 已就位' : (coop ? '队友 · 已就位' : '客机 · 已就位')) : '空位', sx + seatW / 2, seatY + seatH * 0.68);
    }
    this._rule(ctx, p.x + pad, seatY + seatH + 26, p.w - pad * 2, 0.16);

    const canStart = this.myRole === 'host' && players.length >= 2 && room.status !== 'playing';
    const playing = room.status === 'playing';
    const label = playing ? '进入对局'
      : this.myRole !== 'host' ? '等待房主开始'
        : players.length < 2 ? (coop ? '等待队友' : '等待对手')
          : (coop ? '开始合作' : '开始对战');
    const startBtn = { ...r.roomStart };
    startBtn.enabled = playing || canStart;
    this._actionBtn(ctx, startBtn, label, playing || canStart ? 'primary' : 'ghost', 14);
    ctx.textAlign = 'center';
    ctx.fillStyle = T.faint;
    ctx.font = `10px ${T.font}`;
    _snapText(ctx, playing ? '对局已经开始' : (coop ? '禁友伤 · 全员沉没判负 · 3 分钟终局' : '2:30 建设 / 1:30 决战 · 7 武器无进化 · 击沉即胜'), p.x + p.w / 2, r.roomStart.y - 14);

    this._actionBtn(ctx, r.roomLeave, '离开房间', 'ghost', 11);

    if (this.notice) {
      ctx.textAlign = 'center';
      ctx.fillStyle = T.accentA(0.9);
      ctx.font = `10px ${T.font}`;
      _snapText(ctx, this.notice.text, p.x + p.w / 2, p.y + p.h - 40);
    }
    if (this.netError) {
      ctx.textAlign = 'center';
      ctx.fillStyle = T.dangerA(0.9);
      ctx.font = `10px ${T.font}`;
      _snapText(ctx, this.netError, p.x + p.w / 2, p.y + p.h - 24);
    }
    this._drawCloseX(ctx, r.close, T);
    ctx.restore();
    this._renderReconnect(ctx);
  }

  
  _renderReconnect(ctx) {
    const T = theme();
    if (this.netState !== 'reconnecting' || !this._reconnectAt) return;
    const w = this.w, h = this.h;
    const left = Math.max(0, 30 - Math.floor((Date.now() - this._reconnectAt) / 1000));
    ctx.save();
    ctx.fillStyle = T.scrim;
    ctx.fillRect(0, 0, w, h);
    const pw = Math.min(420, w - 40), ph = 180;
    const px = (w - pw) / 2, py = h / 2 - ph / 2;
    this._panel(ctx, px, py, pw, ph, 18);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = T.hi;
    ctx.font = `bold 20px ${T.font}`;
    _snapText(ctx, '网络中断 · 正在重连', w / 2, py + 54);
    ctx.fillStyle = T.inkSoft;
    ctx.font = `12px ${T.font}`;
    _snapText(ctx, `房间 ${this.onlineRoom ? this.onlineRoom.code : ''} 保留 ${left} 秒`, w / 2, py + 94);
    ctx.fillStyle = T.dim;
    ctx.font = `10px ${T.font}`;
    _snapText(ctx, '凭证有效，恢复后自动回到房间', w / 2, py + 122);
    ctx.restore();
  }

  
  
  _codexRects() {
    const w = this.w, h = this.h;
    const portrait = this._portrait;
    const nTabs = CODEX_TABS.length;
    // 长夜灯下 · 渐进披露：16 个分类不再一次铺成三行网格，每页只露 3–4 个大字分类，左右翻页
    const perPage = portrait ? 3 : 4;
    const pages = Math.max(1, Math.ceil(nTabs / perPage));
    const page = Math.max(0, Math.min(pages - 1, Math.floor((this.codexTab || 0) / perPage)));
    const tabs = [];
    let p, content, close, action, tabY, tabH, tabPrev, tabNext;
    const arrowW = 34;
    if (portrait) {
      p = { x: 10, y: 10, w: w - 20, h: h - 20 };
      const pad = 14;
      close = { x: p.x + p.w - 46, y: p.y + 8, w: 34, h: 34 };
      tabY = p.y + 84; tabH = 44;
      tabPrev = { id: 'tabPrev', x: p.x + pad, y: tabY, w: arrowW, h: tabH };
      tabNext = { id: 'tabNext', x: p.x + p.w - pad - arrowW, y: tabY, w: arrowW, h: tabH };
      const tabGap = 6;
      const tabX0 = tabPrev.x + arrowW + 4;
      const tabW = (tabNext.x - 4 - tabX0 - tabGap * (perPage - 1)) / perPage;
      for (let i = 0; i < perPage; i++) {
        const ti = page * perPage + i;
        if (ti >= nTabs) break;
        tabs.push({ id: `t${ti}`, idx: ti, x: tabX0 + i * (tabW + tabGap), y: tabY, w: tabW, h: tabH });
      }
      const contentY = tabY + tabH + 22;
      const bottomReserve = this.codexTab < 6 ? 60 : 26;
      content = { x: p.x + pad, y: contentY, w: p.w - pad * 2, h: Math.max(80, p.y + p.h - bottomReserve - contentY) };
      action = { x: p.x + pad, y: p.y + p.h - 52, w: p.w - pad * 2, h: 42 };
      p._compact = true;
      p._pad = pad;
    } else {
      const compact = h < 560;
      const pw = Math.min(1040, w - (compact ? 28 : 64));
      const ph = Math.min(compact ? h - 20 : 660, h - (compact ? 20 : 56));
      p = { x: (w - pw) / 2, y: (h - ph) / 2, w: pw, h: ph };
      const pad = compact ? 18 : 28;
      close = { x: p.x + p.w - 46, y: p.y + (compact ? 10 : 14), w: 34, h: 34 };
      tabY = p.y + (compact ? 56 : 70); tabH = compact ? 36 : 42;
      const tabGap = compact ? 8 : 10;
      const tabW = compact ? 150 : 168;
      const blockW = arrowW * 2 + 16 + tabW * perPage + tabGap * (perPage - 1);
      const sx0 = p.x + (p.w - blockW) / 2;
      tabPrev = { id: 'tabPrev', x: sx0, y: tabY, w: arrowW, h: tabH };
      for (let i = 0; i < perPage; i++) {
        const ti = page * perPage + i;
        if (ti >= nTabs) break;
        tabs.push({ id: `t${ti}`, idx: ti, x: sx0 + arrowW + 8 + i * (tabW + tabGap), y: tabY, w: tabW, h: tabH });
      }
      tabNext = { id: 'tabNext', x: sx0 + blockW - arrowW, y: tabY, w: arrowW, h: tabH };
      const contentY = tabY + tabH + (compact ? 18 : 20);
      const bottomReserve = this.codexTab < 6 ? (compact ? 60 : 56) : (compact ? 18 : 26);
      content = { x: p.x + pad, y: contentY, w: p.w - pad * 2, h: Math.max(80, p.y + p.h - bottomReserve - contentY) };
      action = { x: p.x + p.w - pad - 190, y: p.y + p.h - (compact ? 42 : 50), w: 190, h: compact ? 36 : 42 };
      p._compact = compact;
      p._pad = pad;
    }
    return { p, portrait, tabs, content, close, action, tabPrev, tabNext, page, pages, perPage, nTabs };
  }

  _codexIsListTab() { return this.codexTab !== 4 && this.codexTab !== 5; }

  _codexSelectTab(i) {
    if (i < 0 || i >= CODEX_TABS.length) return;
    this.codexTab = i;
    this._codexScroll = 0; this._codexVel = 0;
    this._codexOpen = null; this._codexOpenK = 0; this._codexDrawerDy = 0;
    if (i === 5) { try { this.career = Career.load(); } catch (e) {  } }
    if (i === 8) this._achPage = 0;
    if (i >= 10) {
      try { if (this.archive && this.archive.reload) this.archive.reload(); } catch (e) {  }
    }
  }
  _codexClampScroll() {
    const max = Math.max(0, this._codexListMax || 0);
    this._codexScroll = Math.max(0, Math.min(max, this._codexScroll || 0));
  }
  _codexDragBy(step) {
    this._codexScroll = (this._codexScroll || 0) - step;
    this._codexVel = 0;
    this._codexClampScroll();
  }

  _codexTap(x, y) {
    const r = this._codexRects();
    const hit = (b) => hitBox(b, x, y, 0, 44);
    if (hit(r.close)) {
      this.showCodex = false;
      this._codexOpen = null; this._codexOpenK = 0; this._codexDrawerDy = 0;
      this._markTutorialSeen();
      return null;
    }
    if (this.codexTab < 6 && hit(r.action)) {
      const firstVoyage = this.codexTab === 4 && !this.tutorialSeen;
      this.showCodex = false;
      this._markTutorialSeen();
      return firstVoyage ? 'world' : 'start';
    }
    if (hit(r.tabPrev)) {
      if (r.page > 0) { this._codexSelectTab((r.page - 1) * r.perPage); this._tapFeedback('codexTab0'); }
      return null;
    }
    if (hit(r.tabNext)) {
      if (r.page < r.pages - 1) { this._codexSelectTab(Math.min(r.nTabs - 1, (r.page + 1) * r.perPage)); this._tapFeedback('codexTab0'); }
      return null;
    }
    for (const t of r.tabs) {
      if (!hit(t)) continue;
      if (this.codexTab !== t.idx) this._codexSelectTab(t.idx);
      this._tapFeedback(`codexTab${t.idx}`);
      return null;
    }
    if (this.codexTab === 8 && this._achNavRects) {
      const n = this._achNavRects;
      if (hitBox(n.prev, x, y, 0, 44) && n.page > 0) { this._achPage = n.page - 1; return null; }
      if (hitBox(n.next, x, y, 0, 44) && n.page < n.pages - 1) { this._achPage = n.page + 1; return null; }
    }
    if (this._codexIsListTab()) {
      const open = this._codexOpen;
      if (open && open.tab === this.codexTab) {
        const g = this._codexDrawerGeom(r.content, r.portrait);
        if (x >= g.dx && x <= g.dx + g.dw && y >= g.dy - 6 && y <= g.dy + g.dh + 8) {
          return null;
        }
        this._codexOpen = null; this._codexOpenK = 0; this._codexDrawerDy = 0;
      }
      const rects = this._codexCardRects || [];
      for (const c of rects) {
        if (x >= c.x && x <= c.x + c.w && y >= r.content.y && y <= r.content.y + r.content.h && y >= c.y && y <= c.y + c.h) {
          const same = open && open.tab === this.codexTab && open.id === c.it.id;
          if (same) { this._codexOpen = null; this._codexOpenK = 0; this._codexDrawerDy = 0; }
          else {
            this._codexOpen = { tab: this.codexTab, id: c.it.id, it: c.it, locked: !!c.locked };
            this._codexOpenK = 0; this._codexDrawerDy = 0;
          }
          this._tapFeedback(`codexCard_${c.it.id}`);
          return null;
        }
      }
    }
    return null;
  }

  // 图鉴详情抽屉几何（与渲染/点击共用）：从内容区底部滑出，无框暗雾 + 顶灯线
  _codexDrawerGeom(content, portrait) {
    const k = Math.max(0, Math.min(1, this._codexOpenK == null ? 1 : this._codexOpenK));
    const e = 1 - Math.pow(1 - k, 3);
    const dh = Math.min(portrait ? 208 : 178, Math.max(112, content.h * 0.66));
    const dy = content.y + content.h - dh + (1 - e) * 28 + (this._codexDrawerDy || 0);
    const dx = content.x - 4, dw = content.w + 8;
    return { dx, dy, dw, dh, small: dh < 152 };
  }

  _renderCodexDrawer(ctx, content, T, portrait) {
    const open = this._codexOpen;
    if (!open || open.tab !== this.codexTab || !this._codexIsListTab()) return;
    const g = this._codexDrawerGeom(content, portrait);
    const { dx, dy, dw, dh, small } = g;
    const it = open.it || {};
    ctx.save();
    ctx.beginPath(); ctx.rect(content.x - 8, content.y - 10, content.w + 16, content.h + 20); ctx.clip();
    // 渐暗底雾，压住下面的卡片
    const sh = ctx.createLinearGradient(0, dy - 26, 0, content.y + content.h);
    sh.addColorStop(0, tokAlpha(C.ink, 0)); sh.addColorStop(0.45, tokAlpha(C.ink, 0.62)); sh.addColorStop(1, tokAlpha(C.ink, 0.94));
    ctx.fillStyle = sh; ctx.fillRect(dx, dy - 26, dw, content.y + content.h - dy + 26);
    // 抽屉本体
    const bg = ctx.createLinearGradient(0, dy, 0, dy + dh);
    bg.addColorStop(0, tokAlpha(C.ink2, 0.97)); bg.addColorStop(0.55, tokAlpha(C.ink, 0.97)); bg.addColorStop(1, tokAlpha(C.inkWash, 0.98));
    ctx.fillStyle = bg; ctx.fillRect(dx, dy, dw, dh);
    // 顶灯线 + 左朱红刻线
    const tl = ctx.createLinearGradient(dx, 0, dx + dw, 0);
    tl.addColorStop(0, tokAlpha(C.brassHi, 0.88)); tl.addColorStop(0.55, tokAlpha(C.brass, 0.42)); tl.addColorStop(1, tokAlpha(C.brass, 0));
    ctx.fillStyle = tl; ctx.fillRect(dx, dy, dw, 1.5);
    ctx.fillStyle = C.cinnabar; ctx.fillRect(dx + 12, dy + (small ? 10 : 14), 2, dh - (small ? 20 : 28));
    const px = dx + 26, py = dy + (small ? 8 : 14);
    // 图标
    const iconS = small ? 34 : (portrait ? 40 : 42);
    const ix = px, iy = py + 2;
    ctx.fillStyle = tokAlpha(C.brass, 0.12);
    this._rrect(ctx, ix, iy, iconS, iconS, 7); ctx.fill();
    let drew = false;
    if (it.id && !open.locked) {
      const iconPair = this._codexIconPair(this.codexTab, it);
      if (iconPair) drew = this._p20Icon(ctx, iconPair[0], iconPair[1], ix, iy, iconS, iconS, { alpha: 0.96 });
    }
    if (!drew && it.id) {
      const img = !open.locked && this.images && this.images.get(it.id);
      if (img) {
        const sprite = this._iconSprite(img, iconS, iconS, ICON_INK);
        ctx.save(); this._rrect(ctx, ix, iy, iconS, iconS, 7); ctx.clip();
        ctx.globalAlpha = 0.86;
        if (sprite) ctx.drawImage(sprite, ix, iy, iconS, iconS);
        ctx.restore(); drew = true;
      } else if (!open.locked && hasSvgIcon(it.id)) {
        drawSvgIcon(ctx, it.id, ix + iconS / 2, iy + iconS / 2, iconS * 0.7, ICON_INK, { strokeWidth: 1.7 });
        drew = true;
      }
    }
    if (!drew) this._glyph(ctx, 'relic', ix + iconS / 2, iy + iconS / 2, iconS * 0.5, open.locked ? T.faint : T.accent, 1.2);
    // 标题 + 状态
    const textX = px + iconS + 14;
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = open.locked ? T.inkSoft : T.ink;
    ctx.font = `600 ${small ? 17 : (portrait ? 19 : 21)}px ${FONT.display}`;
    _snapText(ctx, this._fitText(ctx, open.locked ? (open.tab === 16 ? '？？？' : '未收录 · 待续') : (it.name || ''), dw - (textX - dx) - 108), textX, py + (small ? 19 : 22));
    ctx.textAlign = 'right';
    ctx.fillStyle = open.locked ? T.faint : (it.tag === '已退役' ? C.cinnabarDim : T.accent);
    ctx.font = `600 ${small ? 10.5 : 11.5}px ${FONT.display}`;
    const isTextTab = open.tab < 4 || open.tab === 16;
    const tagTxt = open.locked ? (open.tab === 16 ? '未 解 锁' : '未 收 录') : (isTextTab
      ? (it.tag === '新' ? '新 条 目' : it.tag === '已退役' ? '已 退 役' : it.tag === '进化' ? '进 化' : '已 收 录')
      : (it.tag || '已 收 录'));
    _snapText(ctx, tagTxt, dx + dw - 22, py + (small ? 18 : 20));
    // 正文：完整说明（自动换行）
    ctx.textAlign = 'left';
    ctx.fillStyle = open.locked ? T.dim : T.inkSoft;
    ctx.font = `${small ? 12.5 : 13.8}px ${FONT.body}`;
    const bodyW = dw - 26 - 20;
    const descTxt = open.locked
      ? (it.hint || '尚未在航行中遇见 · 出海或打捞后再来旧册翻开这一页。')
      : (isTextTab ? (it.desc || '') : [it.stats, it.lore, it.hint].filter(Boolean).join(' · '));
    const maxLines = small ? 2 : (portrait ? 5 : 4);
    const lines = this._wrap(ctx, descTxt, bodyW, maxLines);
    const lineH = small ? 16 : 18.5;
    let ty = py + (small ? 40 : 44);
    for (const ln of lines) { _snapText(ctx, ln, px, ty, bodyW); ty += lineH; }
    ctx.fillStyle = T.faint;
    ctx.font = `10.5px ${FONT.body}`;
    _snapText(ctx, '再次点选卡片 · 或在抽屉上下滑收起', dx + 26, dy + dh - 10, dw - 52);
    ctx.restore();
  }

  _codexRowRarity(tab, it) {
    if (!it) return 'common';
    if (it.retired) return 'common';
    const id = String(it.id || '');
    if (tab === 3) return 'legendary';
    if (tab === 0) {
      if (it.tag === '新' || id === 'trawl' || id === 'depthcharge' || id === 'whaleoil'
        || id === 'cleaver' || id === 'tether' || id === 'ricochet' || id === 'frostlance' || id === 'tidestele') return 'epic';
      if (id === 'broadside' || id === 'lightning') return 'common';
      return 'rare';
    }
    if (tab === 1) return it.tag === '新' ? 'rare' : 'common';
    if (tab === 2) return it.tag === '新' ? 'rare' : (it.tag === '生存' ? 'common' : 'rare');
    if (tab === 6) return it.tag === '巨兽' ? 'legendary' : 'common';
    if (tab === 7) return 'epic';
    if (tab === 8) return 'rare';
    if (tab === 9) return it.group === 'modes' ? 'rare' : 'epic';
    if (tab === 10) return 'epic';
    if (tab === 11) return 'rare';
    if (tab === 12) return 'legendary';
    if (tab === 13) return 'legendary';
    if (tab === 14) return (it.tag === '试炼' || it.tag === '极难' || it.tag === '每日') ? 'epic' : 'rare';
    if (tab === 15) return 'epic';
    return 'common';
  }

  
  
  _renderFirstVoyage(ctx, c, T) {
    const portrait = this._portrait;
    const x = c.x + (portrait ? 18 : 22);
    const maxW = c.w - (portrait ? 36 : 44);
    const top = c.y + (portrait ? 4 : 2);
    this._kicker(ctx, '第 一 次 出 海', x, top, T.accentA(0.66));
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = T.ink;
    ctx.font = `bold ${portrait ? 22 : 20}px ${T.font}`;
    _snapText(ctx, '你要去哪儿 · 为什么', x, top + 28, maxW);
    ctx.fillStyle = T.accentA(0.92);
    ctx.font = `${portrait ? 13 : 12}px ${T.font}`;
    _snapText(ctx, '渔村的老渔夫把一截活珊瑚塞给你：趁珊瑚礁湖的缺口还没合拢，进去采一株回来。', x, top + 52, maxW);
    ctx.fillStyle = T.dim;
    ctx.font = `11px ${T.font}`;
    _snapText(ctx, '缺口一合，今年就没有活的珊瑚了。海图上已经标出礁湖。', x, top + 72, maxW);
    const steps = [
      ['①', '看海图', '珊瑚礁湖已定位，缺口在礁心'],
      ['②', '启航', '3 分钟一潮，撑到 2:50 撤离'],
      ['③', '回港', '雾会散开一格，图纸自动生效'],
    ];
    const tight = c.h < 180;
    let y = top + (tight ? 92 : 100);
    const stepGap = tight ? 18 : 22;
    for (const [n, title, desc] of steps) {
      ctx.fillStyle = T.accentA(0.85);
      ctx.font = `bold 12px ${T.font}`;
      _snapText(ctx, n, x, y);
      ctx.fillStyle = T.ink;
      ctx.font = `bold 12px ${T.font}`;
      _snapText(ctx, title, x + 22, y);
      ctx.fillStyle = T.dim;
      ctx.font = `10px ${T.font}`;
      _snapText(ctx, desc, x + 70, y, maxW - 70);
      y += stepGap;
    }
    ctx.fillStyle = T.faint;
    ctx.font = `10px ${T.font}`;
    _snapText(ctx, '右上角 × 可跳过 · 之后在 设置 → 新手引导 重看', x, c.y + c.h - 2, maxW);
  }

  _codexIconPair(tab, it) {
    if (!it || it.retired) return null;
    const id = String(it.id || '');
    if (tab === 0) return ['weapons', id];
    if (tab === 1) return ['passives', id];
    if (tab === 2) return ['items', id];
    if (tab === 3) return ['evolutions', id];
    return null;
  }

  _renderCodex(ctx) {
    const T = theme();
    const w = this.w, h = this.h;
    const r = this._codexRects(), p = r.p;
    const portrait = r.portrait;
    const cr = this.career || Career.load();
    this._warmP20(['p20icons', 'maps', 'anomalies', 'ships']);
    ctx.save();
    ctx.fillStyle = T.scrim;
    ctx.fillRect(0, 0, w, h);
    InkCard(ctx, p, {
      cut: 12, fill: C.ink2, stroke: tokAlpha(C.brass, 0.58), innerLine: true, nails: true,
    });

    const allW = WEAPON_ORDER;
    const allP = PASSIVE_ORDER;
    const arcData = (this.archive && this.archive.data) || {};
    const seenW = cr.seenAll ? allW.concat(allP) : (cr.seenW || []);
    const seenE = cr.seenAll ? EVOLUTIONS.map((e) => e.name) : (cr.seenE || []);
    const mergedWeapons = { ...(arcData.weapons || {}) };
    for (const id of seenW) mergedWeapons[id] = mergedWeapons[id] || 1;
    const mergedEvo = { ...(arcData.evolutions || {}) };
    for (const name of seenE) mergedEvo[name] = mergedEvo[name] || 1;
    const prog = progressOf({
      fish: arcData.fish || {}, bosses: arcData.bosses || {}, weapons: mergedWeapons,
      evolutions: mergedEvo, items: arcData.items || {}, maps: arcData.maps || {},
    });
    const gotAll = prog.total.got;
    const totalAll = prog.total.total;
    const ck = Math.max(0, Math.min(1, prog.total.pct || 0));

    const pad = p._pad || (portrait ? 14 : 26);
    const shortHead = !!p._compact && !portrait;
    const titleY = p.y + (portrait ? 50 : (shortHead ? 41 : 38));
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = tokAlpha(C.brass, 0.78);
    ctx.font = `bold 10px ${FONT.body}`;
    this._tracked(ctx, '旧 册  ·  图 鉴', p.x + pad, p.y + (portrait ? 30 : (shortHead ? 15 : 20)), 2.0);
    ctx.fillStyle = C.bone;
    ctx.font = `bold ${portrait ? 24 : (p._compact ? 22 : 28)}px ${FONT.display}`;
    _snapText(ctx, '航海图鉴', p.x + pad, titleY);
    ctx.fillStyle = C.boneDim;
    ctx.font = `${portrait ? 10 : 11}px ${FONT.body}`;
    const sub = `旧册 10 类 + 新玩法 7 类 · 本周目收录 ${gotAll}/${totalAll}`;
    if (!portrait) _snapText(ctx, sub, p.x + pad + 124, titleY - 2, p.w - pad * 2 - 340);
    if (portrait) _snapText(ctx, `旧册 10 + 新玩法 7 · 收录 ${gotAll}/${totalAll}`, p.x + pad, p.y + 68, 176);

    if (!portrait) {
      const barW = Math.min(190, Math.max(90, p.w * 0.2));
      const barX = p.x + p.w - pad - 118 - barW;
      Bar(ctx, { x: barX, y: p.y + 28, w: barW, h: 8 }, { value: ck, ticks: 5, frameWidth: 1.1 });
      ctx.textAlign = 'right';
      ctx.fillStyle = C.brassHi;
      ctx.font = `bold 11px ${FONT.data}`;
      _snapText(ctx, `${gotAll}/${totalAll}`, p.x + p.w - pad - 72, p.y + 37);
      const last = cr.recent && cr.recent[0];
      if (last) {
        const lm = Math.floor(last.t / 60), ls = Math.round(last.t % 60);
        const tag = last.w ? '撤离成功' : (CAUSE_LABEL[last.c] || '沉船');
        ctx.fillStyle = last.w ? C.waveHi : C.cinnabarHi;
        ctx.font = `10px ${FONT.body}`;
        _snapText(ctx, `最近 ${tag} · ${lm}:${String(ls).padStart(2, '0')} · 击杀 ${last.k}`, p.x + p.w - pad - 72, p.y + 22, 180);
      }
    } else {
      const barX = p.x + pad + 182;
      const barW = Math.max(36, p.w - pad * 2 - 182 - 34);
      Bar(ctx, { x: barX, y: p.y + 61, w: barW, h: 7 }, { value: ck, ticks: 5, frameWidth: 1.1 });
    }

    // 长夜灯下 · 分类只露一页（3–4 个大字分类）+ 左右翻页箭头，不再 16 个铺满整屏
    const drawArrow = (b, dir, enabled) => {
      if (!b) return;
      const pr = this.pressed && this.pressed.id === `codexArrow${dir}`;
      ctx.save();
      ctx.strokeStyle = !enabled ? tokAlpha(C.brassDim, 0.25) : (pr ? C.brassHi : tokAlpha(C.brass, 0.85));
      ctx.lineWidth = 1.7; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
      ctx.beginPath();
      ctx.moveTo(cx - dir * 4.5, cy - 6.5); ctx.lineTo(cx + dir * 4.5, cy); ctx.lineTo(cx - dir * 4.5, cy + 6.5);
      ctx.stroke();
      ctx.restore();
    };
    drawArrow(r.tabPrev, -1, r.page > 0);
    drawArrow(r.tabNext, 1, r.page < r.pages - 1);
    for (const b of r.tabs) {
      const i = b.idx;
      const active = this.codexTab === i;
      const press = this.pressed && this.pressed.id === `codexTab${i}`;
      // 字幕式大字分类：无底框，选中 = 亮字 + 暖色灯线
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = active ? C.bone : (press ? C.brassHi : tokAlpha(C.boneDim, 0.7));
      ctx.font = `${active ? '600 ' : ''}${portrait ? 14 : (p._compact ? 13 : 15)}px ${FONT.display}`;
      _snapText(ctx, CODEX_TABS[i], b.x + b.w / 2, b.y + b.h / 2 + 1, b.w - 6);
      if (active) {
        ctx.fillStyle = C.brassHi;
        ctx.fillRect(b.x + Math.max(10, b.w * 0.22), b.y + b.h - 2, Math.max(10, b.w - Math.max(20, b.w * 0.44)), 2);
      }
    }

    const content = r.content;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = C.bone;
    ctx.font = `600 ${portrait || p._compact ? 15 : 17}px ${FONT.display}`;
    _snapText(ctx, CODEX_TABS[this.codexTab] || '', content.x, content.y - 4);
    ctx.fillStyle = C.boneDim;
    ctx.font = `10.5px ${FONT.body}`;
    const headDescW = Math.max(80, content.w - 64 - 96);
    _snapText(ctx, CODEX_TAB_DESCS[this.codexTab] || '', content.x + 74, content.y - 4, headDescW);
    ctx.textAlign = 'right';
    ctx.fillStyle = C.faint;
    ctx.font = `10px ${FONT.body}`;
    _snapText(ctx, `第 ${r.page + 1}/${r.pages} 页 · 共 ${r.nTabs} 类`, content.x + content.w, content.y - 4);

    
    const compact = content.h < 430;
    this._codexCardRects = [];
    if (this.codexTab === 5) {
      this._renderCareer(ctx, content);
    } else if (this.codexTab === 4) {
      if (!this.tutorialSeen) this._renderFirstVoyage(ctx, content, T);
      else {
      const steps = [
        ['01', '拖动屏幕 = 摇杆', '贴着浪尖加速，蓄满会自动跳浪；落地范围伤害 + 短暂无敌'],
        ['02', '升级三选一', '每次升级三选一、单选一张；三张牌动词不同，先定这局的打法'],
        ['03', '主动大招', '右下「风暴之眼」：贴脸清场，1.2 秒无敌，30 秒一转'],
        ['04', '2:50 撤离', '撑到潮门关上，把构筑带回港口；船沉就留在海底'],
        ['05', '联机大厅', '呼号相认，六位房号；断线 30 秒内还能回到船上'],
        ['06', '状态协同', '湿身引雷或结冰；油污遇火炸开；冻住的，一记重击就碎'],
      ];
      const tiny = content.h < 260;
      const stepH = Math.min(portrait ? 96 : (tiny ? 38 : 84), Math.floor((content.h - 8) / steps.length));
      const cx = content.x + (portrait ? 18 : 22);
      const top = content.y + 6;
      ctx.strokeStyle = T.lineA(0.20);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx, top + stepH * 0.5);
      ctx.lineTo(cx, top + stepH * (steps.length - 0.5));
      ctx.stroke();
      steps.forEach(([n, title, desc], i) => {
        const cy = top + stepH * (i + 0.5);
        const rr = tiny ? 11 : (portrait ? 15 : 17);
        ctx.fillStyle = T.dark ? tokAlpha(C.ink, 0.96) : tokAlpha(C.bone, 0.96);
        ctx.beginPath(); ctx.arc(cx, cy, rr, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = T.accentA(0.55);
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(cx, cy, rr, 0, Math.PI * 2); ctx.stroke();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = T.accent;
        ctx.font = `bold ${tiny ? 10 : (portrait ? 11 : 12)}px ${T.font}`;
        _snapText(ctx, n, cx, cy + 1);
        ctx.textAlign = 'left';
        ctx.fillStyle = T.ink;
        ctx.font = `bold ${tiny ? 11 : (portrait ? 13 : 14)}px ${T.font}`;
        _snapText(ctx, title, cx + (portrait ? 28 : (tiny ? 22 : 34)), cy - (tiny ? 5 : 8));
        ctx.fillStyle = T.dim;
        ctx.font = `10px ${T.font}`;
        _snapText(ctx, desc, cx + (portrait ? 28 : (tiny ? 22 : 34)), cy + (tiny ? 9 : 12), content.w - (portrait ? 58 : 68));
      });
      }
    } else if (this.codexTab === 6) {
      this._renderEcology(ctx, content);
    } else if (this.codexTab === 7) {
      this._renderVoyage(ctx, content);
    } else if (this.codexTab === 8) {
      this._renderAchievements(ctx, content);
    } else if (this.codexTab === 9) {
      this._renderNewWave(ctx, content);
    } else if (this.codexTab >= 10 && this.codexTab <= 15) {
      this._renderNewGameplay(ctx, content, this.codexTab);
    } else {
      let rows;
      const retiredRows = [];
      
      const narrow = portrait || content.w < 600;
      
      if (this.codexTab === 0) {
        rows = WEAPON_ORDER.map((id) => {
          const isNew = p18BadgeActive() && isP18NewWeapon(id);
          return {
            id,
            name: (CONFIG.weapons[id] || {}).name || id,
            desc: (STATUS_SYNERGY[id] ? `[${STATUS_SYNERGY[id]}] ` : '')
              + (narrow && WEAPON_LORE_SHORT[id] ? WEAPON_LORE_SHORT[id] : WEAPON_LORE[id]),
            tag: isNew ? '新' : '',
            tagColor: isNew ? tokAlpha(C.bone, 0.92) : undefined,
          };
        });
        
        
        for (const id of RETIRED_WEAPON_ORDER) {
          if ((mergedWeapons[id] | 0) <= 0) continue;
          const old = RETIRED_WEAPONS[id] || {};
          retiredRows.push({
            id, name: old.name || id, retired: true,
            desc: narrow ? (old.from || '已退役') : `${old.from || '已退役'} · ${old.lore || ''}`.trim(),
            tag: '已退役',
          });
        }
      } else if (this.codexTab === 1) {
        rows = PASSIVE_ORDER.map((id) => ({
          id,
          name: (CONFIG.weapons[id] || {}).name || id,
          desc: (PASSIVE_SYNERGY[id] ? `[${PASSIVE_SYNERGY[id]}] ` : '') + PASSIVE_RULE[id],
          tag: '',
        }));
        for (const id of RETIRED_PASSIVE_ORDER) {
          if ((mergedWeapons[id] | 0) <= 0) continue;
          const old = RETIRED_PASSIVES[id] || {};
          retiredRows.push({
            id, name: old.name || id, retired: true,
            desc: narrow ? (old.from || '已退役') : `${old.desc || ''} · ${old.from || '已退役'}`.trim(),
            tag: '已退役',
          });
        }
      }
      else if (this.codexTab === 2) {
        rows = ITEM_ORDER.map((id) => {
          const isNew = p18BadgeActive() && P18_NEW.items.includes(id);
          return {
            id,
            name: ITEM_NAMES[id] || id,
            desc: ITEM_RULE[id],
            tag: isNew ? '新' : (ITEM_CAT[id] || ['道具'])[0],
            tagColor: isNew ? tokAlpha(C.bone, 0.92) : (ITEM_CAT[id] || [])[1],
          };
        });
        const itemSeen = arcData.items || {};
        for (const id of RETIRED_ITEM_ORDER) {
          if ((itemSeen[id] | 0) <= 0) continue;
          const old = RETIRED_ITEMS[id] || {};
          retiredRows.push({
            id, name: old.name || id, retired: true,
            desc: narrow ? (old.from || '已退役') : `${old.from || '已退役'} · ${old.lore || ''}`.trim(),
            tag: '已退役',
          });
        }
      }
      else if (this.codexTab === 16) {
        const notes = (this.archive && this.archive.data && this.archive.data.notes) || {};
        rows = JOURNAL.map((j) => {
          const un = (notes[j.id] | 0) > 0;
          return {
            id: j.id, name: un ? j.title : '？？？',
            desc: un ? `[${j.cat}] ${j.text}` : `未解锁 · ${j.unlock}`,
            hint: j.unlock, lore: j.text,
            tag: un ? j.cat : '未解锁', locked: !un,
          };
        });
      }
      else {
        const evo = CONFIG.evolution || {};
        rows = CODEX_EVOLVE.map(([wId, pId, name, entry]) => {
          const needW = wId === 'broadside' ? (evo.broadsideLv || 3) : (evo.weaponLv || 2);
          const needP = wId === 'broadside' ? (evo.sailLv || 1) : (evo.passiveLv || 1);
          const wName = (CONFIG.weapons[wId] || {}).name || wId;
          const pName = (CONFIG.weapons[pId] || {}).name || pId;
          const isNew = p18BadgeActive() && isP18NewEvolution(name);
          return {
            id: (entry && entry.cardId) || `evo_${wId}`,
            name,
            desc: `${EVO_SYNERGY[name] ? `[${EVO_SYNERGY[name]}] ` : ''}`
              + (narrow ? `${wName}+${pName}` : `${wName} Lv${needW} + ${pName} Lv${needP}`),
            tag: isNew ? '新' : '进化',
            tagColor: isNew ? tokAlpha(C.bone, 0.92) : undefined,
          };
        });
        for (const old of RETIRED_EVOLUTIONS) {
          if ((mergedEvo[old.name] | 0) <= 0) continue;
          retiredRows.push({
            id: `retired_evo_${old.name}`, name: old.name, retired: true,
            desc: narrow ? `${old.from} · 已退役` : `${old.from} · ${old.lore || ''}`.trim(),
            tag: '已退役',
          });
        }
      }
      const sections = retiredRows.length
        ? [{ rows }, { title: '档案 · 旧船坞（历史内容）', rows: retiredRows }]
        : [{ rows }];
      this._renderCodexList(ctx, content, T, portrait, sections, cr);
    }

    // 长夜灯下 · 图鉴条目点击展开：底部滑出的无框详情抽屉
    this._renderCodexDrawer(ctx, content, T, portrait);

    const a = r.action;
    if (this.codexTab < 6) {
      const firstVoyage = this.codexTab === 4 && !this.tutorialSeen;
      this._actionBtn(ctx, a, firstVoyage ? '启航 · 打开海图' : (this.codexTab === 4 ? '知道了 · 起锚' : '起锚出海'), 'primary', portrait ? 14 : 13);
    }
    this._drawCloseX(ctx, r.close, T);
    ctx.restore();
  }
  
  // 长夜灯下 · 通用大号滚动列表：海图/生态/成就/新潮/契约/异象/奇观/终局/模式/船型共用
  // 单列大字、可拖动/滚轮/惯性滚动、点条目展开底部详情抽屉；不再 2–4 列密集小卡铺满整屏
  _renderCodexCards(ctx, content, rows, opts = {}) {
    const T = theme();
    const portrait = this._portrait;
    const compactRow = !portrait && this.h < 560;
    const headH = opts.header ? (compactRow ? 20 : 24) : 0;
    const footReserve = opts.footerReserve || 0;
    if (opts.header) {
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = C.boneDim;
      ctx.font = `10.5px ${FONT.body}`;
      _snapText(ctx, opts.header, content.x, content.y + 11, content.w);
    }
    const view = { x: content.x, y: content.y + headH, w: content.w, h: Math.max(40, content.h - headH - footReserve) };
    const rowH = portrait ? 72 : (compactRow ? 48 : 68);
    const gapY = portrait ? 10 : (compactRow ? 6 : 8);
    const totalH = Math.max(0, rows.length * (rowH + gapY) - gapY);
    const maxSc = Math.max(0, totalH - view.h);
    this._codexListMax = maxSc;
    this._codexScroll = Math.max(0, Math.min(maxSc, this._codexScroll || 0));
    const sc = this._codexScroll;
    const rects = [];
    ctx.save();
    ctx.beginPath(); ctx.rect(view.x - 6, view.y - 4, view.w + 18, view.h + 8); ctx.clip();
    let y = view.y - sc;
    for (let i = 0; i < rows.length; i++) {
      const it = rows[i];
      const h = rowH;
      if (y + h >= view.y - 8 && y <= view.y + view.h + 8) {
        const locked = !!it.locked;
        this._renderCodexGenericRow(ctx, T, view.x, y, view.w, h, it, {
          locked, idx: i, portrait, compact: compactRow, tab: this.codexTab,
        });
        if (y >= view.y - 1 && y + h <= view.y + view.h + 1) {
          rects.push({ x: view.x, y, w: view.w, h, it, locked, idx: i });
        }
      }
      y += rowH + gapY;
      if (y > view.y + view.h + 8) break;
    }
    ctx.restore();
    this._codexCardRects = rects;
    if (totalH > view.h + 1) {
      if (sc > 2) {
        const g1 = ctx.createLinearGradient(0, view.y, 0, view.y + 18);
        g1.addColorStop(0, tokAlpha(C.ink, 0.96)); g1.addColorStop(1, tokAlpha(C.ink, 0));
        ctx.fillStyle = g1; ctx.fillRect(view.x - 6, view.y, view.w + 10, 18);
      }
      if (sc < maxSc - 2) {
        const g2 = ctx.createLinearGradient(0, view.y + view.h - 18, 0, view.y + view.h);
        g2.addColorStop(0, tokAlpha(C.ink, 0)); g2.addColorStop(1, tokAlpha(C.ink, 0.96));
        ctx.fillStyle = g2; ctx.fillRect(view.x - 6, view.y + view.h - 18, view.w + 10, 18);
      }
      const sx = view.x + view.w + 6;
      ctx.fillStyle = tokAlpha(C.brassDim, 0.16);
      this._rrect(ctx, sx, view.y, 2.5, view.h, 1.25); ctx.fill();
      const th = Math.max(28, view.h * (view.h / totalH));
      const ty = view.y + (view.h - th) * Math.min(1, sc / maxSc);
      const active = this._rawDrag || Math.abs(this._codexVel || 0) > 0.4;
      ctx.fillStyle = active ? C.brassHi : tokAlpha(C.brass, 0.62);
      this._rrect(ctx, sx, ty, 2.5, th, 1.25); ctx.fill();
    }
  }

  _renderCodexGenericRow(ctx, T, x, y, w, h, it, opts) {
    const { idx, portrait, compact, tab } = opts;
    const locked = opts.locked || !it.name || it.name === '？？？' || it.name === '未收录';
    const press = this.pressed && this.pressed.id === `codexCard_${it.id || idx}`;
    ctx.save();
    if (press) ctx.translate(0, 1);
    const gr = ctx.createLinearGradient(x, 0, x + w, 0);
    gr.addColorStop(0, tokAlpha(C.tide, press ? 0.78 : 0.40));
    gr.addColorStop(0.72, tokAlpha(C.tide, press ? 0.36 : 0.14));
    gr.addColorStop(1, tokAlpha(C.tide, 0.02));
    ctx.fillStyle = gr; ctx.fillRect(x, y, w, h);
    const isNew = it.isNew || it.tag === '新';
    ctx.fillStyle = press ? C.brassHi : (isNew ? C.cinnabar : (locked ? tokAlpha(C.brassDim, 0.24) : tokAlpha(C.brass, 0.78)));
    ctx.fillRect(x, y, press ? 2 : 1.5, h);
    const bl = ctx.createLinearGradient(x, 0, x + w, 0);
    bl.addColorStop(0, tokAlpha(C.brass, press ? 0.42 : 0.18)); bl.addColorStop(1, tokAlpha(C.brass, 0));
    ctx.fillStyle = bl; ctx.fillRect(x, y + h - 1, w, 1);

    // 左列：图标（有图则画图，无图用 Cinzel 序号）
    const iconS = portrait ? 40 : (compact ? 28 : 36);
    const ix = x + 14, iy = y + (h - iconS) / 2;
    let drew = false;
    if (!locked) {
      if (it.p20) {
        ctx.fillStyle = tokAlpha(C.brass, 0.10);
        this._rrect(ctx, ix, iy, iconS, iconS, 7); ctx.fill();
        drew = this._p20Icon(ctx, it.p20[0], it.p20[1], ix, iy, iconS, iconS, { alpha: 0.96 });
      } else if (it.atlas) {
        ctx.fillStyle = tokAlpha(C.brass, 0.10);
        this._rrect(ctx, ix, iy, iconS, iconS, 7); ctx.fill();
        drew = this._atlasDraw(ctx, it.atlas, ix, iy, iconS, iconS, { alpha: 0.96 });
      } else if (it.img && this.images && this.images.get(it.img)) {
        const im = this.images.get(it.img);
        const sp = this._iconSprite(im, iconS, iconS, ICON_INK);
        ctx.fillStyle = tokAlpha(C.brass, 0.10);
        this._rrect(ctx, ix, iy, iconS, iconS, 7); ctx.fill();
        ctx.save(); this._rrect(ctx, ix, iy, iconS, iconS, 7); ctx.clip();
        ctx.globalAlpha = 0.86;
        if (sp) ctx.drawImage(sp, ix, iy, iconS, iconS);
        ctx.restore(); drew = !!sp;
      }
    }
    let tx;
    if (drew) {
      tx = ix + iconS + 14;
    } else {
      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = locked ? tokAlpha(C.brassDim, 0.34) : tokAlpha(C.brass, 0.62);
      ctx.font = `600 ${portrait ? 15 : (compact ? 12.5 : 14)}px ${FONT.data}`;
      _snapText(ctx, String(idx + 1).padStart(2, '0'), x + 16, y + h / 2 + 5);
      tx = x + 14 + 30;
    }

    const tagArea = portrait ? 74 : 96;
    const textW = Math.max(60, w - (tx - x) - tagArea - 24);
    const titleFont = portrait ? 15.5 : (compact ? 13.5 : 15.5);
    const descFont = portrait ? 11.5 : (compact ? 10.5 : 12);
    const journal = tab === 16;
    const name = locked ? (journal ? (it.name || '？？？') : '未收录') : (it.name || '？？？');
    const desc = locked ? (journal ? (it.desc || it.hint || '尚未解锁') : (it.hint || '在航行中遇见后翻开这一页')) : (it.stats || '');
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = locked ? T.dim : T.ink;
    ctx.font = `600 ${titleFont}px ${FONT.display}`;
    _snapText(ctx, this._fitText(ctx, name, textW), tx, y + (compact ? 20 : Math.round(h * 0.41)));
    ctx.fillStyle = locked ? T.faint : T.inkSoft;
    ctx.font = `${descFont}px ${FONT.body}`;
    _snapText(ctx, this._fitText(ctx, desc, textW), tx, y + (compact ? 37 : Math.round(h * 0.69)));

    let tagTxt = locked ? (journal ? (it.tag || '未解锁') : '未收录') : (it.tag || '');
    if (tagTxt) {
      const tgX = x + w - 26;
      ctx.textAlign = 'right';
      ctx.fillStyle = locked ? T.faint
        : (isNew ? C.brassHi
          : (tagTxt === '已达成' || tagTxt === '在用' ? tokAlpha(C.brass, 0.9)
            : (tagTxt === '已退役' || tagTxt === '未达成' || tagTxt === '未解锁' ? tokAlpha(C.cinnabarDim, 0.9) : tokAlpha(C.brass, 0.78))));
      ctx.font = `600 ${portrait ? 11 : 10.5}px ${FONT.display}`;
      _snapText(ctx, tagTxt, tgX, y + h / 2 + 4, tagArea - 6);
    }
    ctx.strokeStyle = locked ? tokAlpha(C.brassDim, 0.32) : tokAlpha(C.brass, 0.72);
    ctx.lineWidth = 1.4; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const ax = x + w - 12, ay = y + h / 2;
    ctx.beginPath(); ctx.moveTo(ax - 4, ay - 4.5); ctx.lineTo(ax + 1, ay); ctx.lineTo(ax - 4, ay + 4.5); ctx.stroke();
    ctx.restore();
  }

  _contractStore() {
    try {
      const p = parseSaveRaw(readStored('nuchaogufan_contracts_v1', ''));
      return p && !p.empty && !p.bad ? p.data : null;
    } catch (e) { return null; }
  }

  _p18ContractProgress(id) {
    const arc = (this.archive && this.archive.data) || {};
    const seen = ((arc.maps || {})[id] | 0) > 0;
    const st = this._contractStore();
    const c = st && st.contract && st.contract[id] ? st.contract[id] : null;
    const offered = c ? (c.offered | 0) : 0;
    return {
      seen: seen || offered > 0,
      offered,
      accepted: c ? (c.accepted | 0) : 0,
      rejected: c ? (c.rejected | 0) : 0,
    };
  }

  _p18ContractProgressText(id) {
    const p = this._p18ContractProgress(id);
    return `${p.seen ? '已遇 1/1' : '未遇 0/1'}${p.accepted ? ` · 已接受 ${p.accepted}` : ''}`;
  }

  _renderEcology(ctx, content) {
    const data = (this.archive && this.archive.data) || {};
    const rows = [];
    for (const id of FISH_ORDER) {
      const v = entryView('fish', id, data);
      if (!v) continue;
      const isNew = p18BadgeActive() && P18_NEW.enemies.includes(id);
      rows.push({
        name: v.name, img: v.art || v.sprite, locked: v.locked,
        stats: v.stats, lore: v.lore, hint: v.hint,
        rarity: (id === 'elite' || id === 'rammer' || id === 'siphon' || id === 'herald') ? 'rare' : 'common',
        tag: v.locked ? '未收录' : (isNew ? '新' : v.cat),
        tagColor: isNew && !v.locked ? C.cinnabar : (v.locked ? null : C.brassDeep),
      });
    }
    for (const id of BOSS_ORDER) {
      const v = entryView('boss', id, data);
      if (!v) continue;
      rows.push({
        name: v.name, img: v.sprite, locked: v.locked, rarity: 'legendary',
        stats: v.stats, lore: v.lore, hint: v.hint,
        tag: v.placeholder ? '' : '巨兽', tagColor: v.placeholder ? null : C.cinnabarDim,
      });
    }
    const prog = progressOf(data);
    this._renderCodexCards(ctx, content, rows, {
      header: `鱼群 ${prog.fish.got}/${prog.fish.total} · 海兽 ${prog.boss.got}/${prog.boss.total}`,
      imgCap: 52,
    });
  }

  _renderVoyage(ctx, content) {
    const data = (this.archive && this.archive.data) || {};
    const rows = MAP_ORDER.map((id) => {
      
      if (P18_NEW.contracts.includes(id)) {
        const cat = P18_CATALOG.find((x) => x.group === 'contracts' && x.id === id);
        const v = entryView('maps', id, data);
        if (!cat) return null;
        return {
          name: (v && v.name) || cat.name, img: '', p20: ['contracts', id], locked: false, rarity: 'epic',
          stats: `${cat.role} · ${cat.rule} · ${String(cat.time).split('（')[0]}`,
          lore: `进度：${this._p18ContractProgressText(id)} · ${String(cat.time).split('（')[0]} 出现，接受/拒绝均算已遇`,
          hint: '', tag: p18BadgeActive() ? '新' : '契约',
          tagColor: p18BadgeActive() ? C.cinnabar : C.brassDeep,
        };
      }
      const v = entryView('maps', id, data);
      if (!v) return null;
      return {
        name: v.name, img: v.sprite, p20: ['maps', id], locked: v.locked, rarity: 'epic',
        stats: v.stats, lore: v.lore, hint: v.hint,
        tag: v.locked ? '未到访' : v.cat, tagColor: v.locked ? null : C.brassDeep,
      };
    }).filter(Boolean);
    const prog = progressOf(data);
    this._renderCodexCards(ctx, content, rows, {
      header: `海图 ${prog.maps.got}/${prog.maps.total} · 每张海图第一次存活 30 秒后收录`,
      imgCap: 72, forceFull: true,
    });
  }

  _p18NewRows() {
    const arc = (this.archive && this.archive.data) || {};
    const eg = arc.endgame || {};
    return P18_CATALOG.map((it) => {
      let progress = '';
      if (it.group === 'contracts') progress = this._p18ContractProgressText(it.id);
      else if (it.group === 'modes') {
        const st = this._modeEntryState(it.id);
        progress = st.unlocked ? '已解锁' : `未解锁 ${st.progress}`;
      } else if (it.group === 'endgame') {
        if (it.id === 'abyss') {
          const r = eg.abyss || {};
          progress = `${r.runs | 0} 次 / 通关 ${r.clears | 0}`;
        } else {
          const r = eg.eye || {};
          progress = `${r.runs | 0} 次 / ${eg.eyeUnlocked ? '已解锁' : '未解锁'}`;
        }
      }
      return { ...it, progress, isNew: p18BadgeActive() };
    });
  }

  
  
  _renderNewWave(ctx, content) {
    const all = this._p18NewRows().filter((it) => it.group !== 'endgame');
    const rows = all.map((it) => ({
      id: it.id, name: it.name, p20: it.p20, locked: false, isNew: it.isNew,
      stats: `${it.role} · ${it.rule}`,
      lore: `进度：${it.progress || '—'} · 分组：${it.group === 'contracts' ? '契约' : it.group === 'modes' ? '模式' : '新玩法'}`,
      tag: it.progress ? String(it.progress).slice(0, 12) : (it.isNew ? '新' : ''),
    }));
    const eg = (this.archive && this.archive.data && this.archive.data.endgame) || {};
    const cs = P18_NEW.contracts.filter((id) => this._p18ContractProgress(id).seen).length;
    this._renderCodexCards(ctx, content, rows, {
      header: `本版新增 ${rows.length} 项 · 未解锁也可预览 · 契约已遇 ${cs}/3 · 深渊 ${(eg.abyss && eg.abyss.runs) | 0} 次 / 海眼 ${(eg.eye && eg.eye.runs) | 0} 次`,
    });
  }

  _renderNewGameplay(ctx, content, tab) {
    const arc = (this.archive && this.archive.data) || {};
    let rows = [];
    let header = '';
    let footer = '';
    let footerReserve = 0;
    if (tab === 10) {
      const items = P18_CATALOG.filter((x) => x.group === 'contracts');
      rows = items.map((it) => ({
        id: it.id, name: it.name, p20: ['contracts', it.id], locked: false,
        stats: it.rule,
        lore: `进度：${this._p18ContractProgressText(it.id)} · ${String(it.time).split('（')[0]} 出现，接受/拒绝均算已遇`,
        tag: '契约', rarity: 'epic',
      }));
      header = `契约 ${rows.filter((r) => !/未遇/.test(r.lore)).length}/3 · 局内一次「要不要接」的赌注`;
      footer = '出现时机：0:35 献祭 / 0:55 重潮 / 1:10 静海（单局各 80%，可接受或拒绝）';
      footerReserve = 22;
    } else if (tab === 11) {
      rows = CODEX_ANOMALIES.map((a) => ({
        id: a.id, name: a.name, p20: ['anomalies', a.id], locked: false,
        stats: a.rule, lore: a.bio, tag: '异象', rarity: 'rare',
      }));
      header = '六种潮汐异象 · 每局随机 1 种（与契约/难度共存）';
      footer = '新手第一局只用无致命惩罚池：逆潮 / 鱼汛 / 沉雾 / 金潮';
      footerReserve = 22;
    } else if (tab === 12) {
      rows = CODEX_SPECTACLE_BIOMES.map(([biome, mapName]) => {
        const sp = SPECTACLES[biome] || {};
        return {
          id: biome, name: sp.name || biome, p20: ['maps', biome === 'reef' ? 'lagoon' : biome === 'ice' ? 'strait' : biome === 'village' ? 'isles' : biome === 'graveyard' ? 'abyss' : 'vortex'],
          locked: false, stats: sp.rule || '', lore: `${mapName} · ${sp.announce || ''}`,
          tag: mapName, rarity: 'legendary',
        };
      });
      header = '五海必见奇观 · 每张海图每局固定触发 1 次（0:40）';
      footer = '奇观不写异象/契约状态；可躲落冰、齐射、喷柱与灯潮';
      footerReserve = 22;
    } else if (tab === 13) {
      const eg = arc.endgame || {};
      const items = P18_CATALOG.filter((x) => x.group === 'endgame');
      rows = items.map((it) => {
        const rec = it.id === 'abyss' ? (eg.abyss || {}) : (eg.eye || {});
        const prog = it.id === 'abyss'
          ? `${rec.runs | 0} 次 / 通关 ${rec.clears | 0}`
          : `${rec.runs | 0} 次 / ${eg.eyeUnlocked ? '已解锁' : '通关深渊解锁'}`;
        return {
          id: it.id, name: it.name, p20: it.id === 'abyss' ? ['nav', 'start'] : ['status', 'boss'],
          locked: false, stats: it.rule, lore: `${it.condition} · 进度：${prog}`,
          tag: '终局', rarity: 'legendary',
        };
      });
      rows.push({
        id: 'tidefloor', name: '潮底', p20: ['nav', 'home'], locked: false,
        stats: '第一层 · 普通三分钟航程', lore: `条件：每局默认进入 · 累计 ${arc.runs | 0} 局`,
        tag: '终局', rarity: 'rare',
      });
      header = '三层终局 · 潮底 → 深渊续行 → 海眼（结算页主动加码）';
      footer = '不改普通局难度曲线；回报沿用既有遗物/道具/图鉴';
      footerReserve = 22;
    } else if (tab === 14) {
      const all = [{ i: -1, m: this._storyModeItem() }].concat(this._visibleModes());
      rows = all.map(({ m }) => {
        const key = String(m.id || '').indexOf('challenge:') === 0 ? String(m.id).slice(10) : (m.id === 'solo' ? 'story' : m.id);
        return {
          id: m.id, name: m.name, p20: ['modes', key], locked: false,
          stats: `${m.desc || this._modeRuleFoot(m)} · ${this._modeBestText(m)}`,
          lore: this._modeCondText(m),
          tag: m.difficulty || '标准', rarity: this._codexRowRarity(14, { tag: m.difficulty }),
        };
      });
      header = `航程模式 ${rows.length} 项 · 入口卡 / 模式选择页点击 ≤2 次进入`;
      footer = '海王试炼 / 每日潮汐在主菜单一级入口卡直接进入';
      footerReserve = 22;
    } else if (tab === 15) {
      this._warmP20('ships');
      rows = this._shipRoster().map((ship) => {
        const unlock = this._shipUnlockInfo(ship);
        const cur = this._shipStage();
        const info = this._shipStageInfo();
        const kind = SHIP_KIND[ship.id] || 'sail';
        const next = info.next ? `下一阶 第 ${info.next} 阶 ${SHIP_STAGE_NAMES[info.next]}` : '已到第 3 阶';
        return {
          id: ship.id, name: ship.name, atlas: `ships/ship_${kind}_s${cur}`, locked: false,
          stats: `当前 第 ${cur} 阶 ${SHIP_STAGE_NAMES[cur]} · ${next} · 熟练 Lv${this._masteryOf(ship.id).level}`,
          lore: unlock.unlocked ? `解锁条件：已解锁 · ${ship.feature || ''}` : `解锁条件：${unlock.condition} · 进度 ${unlock.progress}`,
          tag: this._shipInUse(ship) ? '在用' : (!ship.owned ? '未解锁' : '可选'), rarity: 'epic',
        };
      });
      header = '5 船 × 3 阶永久外观 · 当前阶 / 下一阶 / 解锁进度';
      footer = '切换船型只改外观与开局；船阶进度仍由船坞加固/局内成长驱动';
      footerReserve = 22;
    }
    this._renderCodexCards(ctx, content, rows, {
      header, footerReserve, forceFull: true,
      imgCap: 56,
    });
    if (footer) {
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = C.boneDim;
      ctx.font = `9px ${FONT.body}`;
      _snapText(ctx, footer, content.x, content.y + content.h - 6, content.w);
    }
  }

  _renderAchievements(ctx, content) {
    const data = (this.archive && this.archive.data) || {};
    const got = (this.archive && this.archive.data && this.archive.data.ach) || {};
    const rows = ACHIEVEMENTS.map((a) => {
      const done = !!got[a.id];
      const egLayer = a.id === 'endgame_tidefloor' ? 1 : a.id === 'endgame_abyss' ? 2 : a.id === 'endgame_eye' ? 3 : 0;
      const rec = egLayer ? endgameRecordSummary(egLayer, data) : '';
      return {
        id: a.id, name: a.name, locked: false,
        stats: done ? a.desc : `条件：${a.hint}`,
        lore: rec || (done ? '已达成' : '未达成 · 完成后自动记录'),
        hint: a.hint,
        tag: done ? '已达成' : '未达成',
      };
    });
    const doneN = ACHIEVEMENTS.filter((a) => got[a.id]).length;
    this._achNavRects = null;
    this._renderCodexCards(ctx, content, rows, {
      header: `已达成 ${doneN}/${ACHIEVEMENTS.length} · 点条目看条件与记录 · 结算页回执`,
    });
  }

  _renderAchievementsCompact(ctx, content, rows, header) {
    const T = theme();
    const headerH = 14;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = T.dim;
    ctx.font = `10px ${T.font}`;
    _snapText(ctx, header, content.x, content.y + 9);
    const cols = 2, gap = 3;
    const colW = (content.w - gap * (cols - 1)) / cols;
    const rowsN = Math.ceil(rows.length / cols);
    const bodyH = content.h - headerH;
    const rowH = Math.max(20, Math.floor((bodyH - (rowsN - 1) * gap) / Math.max(1, rowsN)));
    for (let i = 0; i < rows.length; i++) {
      const col = i % cols, row = Math.floor(i / cols);
      const x = content.x + col * (colW + gap);
      const y = content.y + headerH + row * (rowH + gap);
      const cardH = rowH - 2;
      const it = rows[i];
      ctx.save();
      this._card(ctx, x, y, colW, cardH, { r: 7 });
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = T.ink;
      ctx.font = `bold 10px ${T.font}`;
      const tagW = ctx.measureText(it.tag || '').width;
      _snapText(ctx, it.name, x + 6, y + 11, colW - 14 - (tagW || 0));
      ctx.fillStyle = T.dim;
      ctx.font = `9px ${T.font}`;
      const sub = it.rec || it.stats || '';
      _snapText(ctx, this._fitText(ctx, sub, colW - 12), x + 6, y + cardH - 4);
      if (it.tag) {
        ctx.textAlign = 'right';
        ctx.fillStyle = it.tagColor || T.dim;
        ctx.font = `9px ${T.font}`;
        _snapText(ctx, it.tag, x + colW - 6, y + 11);
      }
      ctx.restore();
    }
  }

  
  _renderCareerTiny(ctx, p) {
    const T = theme();
    const c = Career.derive(this.archive && this.archive.data);
    const pct = c.runs ? Math.round((c.wins / c.runs) * 100) : 0;
    const tiles = [
      ['总航次', `${c.runs}`, 'statRuns'], ['胜率', `${pct}%`, 'statWinrate'], ['最高击杀', `${c.bestKills}`, 'statBestkills'],
      ['最高分', `${c.bestScore}`, 'statBestscore'], ['最长存活', `${Math.floor(c.bestTime / 60)}:${String(Math.round(c.bestTime % 60)).padStart(2, '0')}`, 'statLongest'],
      ['巨兽斩杀', `${c.bossKills}`, 'statBosskills'],
    ];
    const gap = 6, tw = (p.w - gap * 2) / 3, th = 40;
    for (let i = 0; i < tiles.length; i++) {
      const x = p.x + (i % 3) * (tw + gap), y = p.y + Math.floor(i / 3) * (th + gap);
      this._card(ctx, x, y, tw, th, { r: 8 });
      const icon = this.images && this.images.get(tiles[i][2]);
      if (icon) {
        const sprite = this._iconSprite(icon, 18, 18, ICON_INK);
        ctx.save();
        ctx.globalAlpha = 0.8;
        
        if (sprite) ctx.drawImage(sprite, x + tw - 24, y + th / 2 - 9, 18, 18);
        ctx.restore();
      }
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = T.dim;
      ctx.font = `10px ${T.font}`;
      _snapText(ctx, tiles[i][0], x + 10, y + 13, tw - (icon ? 30 : 16));
      ctx.fillStyle = T.hi;
      ctx.font = `bold 15px ${T.font}`;
      _snapText(ctx, tiles[i][1], x + 10, y + 31, tw - (icon ? 30 : 16));
    }
    const dy = p.y + 2 * th + gap + 14;
    const half = (p.w - 16) / 2;
    const list = (c.recent || []).slice(0, 3);
    const causes = Object.entries(c.deathsByCause || {}).sort((a, b) => b[1] - a[1]).slice(0, 3);
    ctx.textAlign = 'left';
    ctx.fillStyle = T.dim;
    ctx.font = `bold 10px ${T.font}`;
    _snapText(ctx, '死因', p.x, dy);
    _snapText(ctx, '最近 3 局', p.x + half + 16, dy);
    for (let i = 0; i < 3; i++) {
      const y = dy + 15 + i * 16;
      if (causes[i]) {
        ctx.fillStyle = T.dim;
        ctx.font = `10px ${T.font}`;
        _snapText(ctx, CAUSE_LABEL[causes[i][0]] || '其他', p.x, y);
        ctx.textAlign = 'right';
        _snapText(ctx, `${causes[i][1]}`, p.x + half, y);
        ctx.textAlign = 'left';
      }
      if (list[i]) {
        const r = list[i];
        ctx.fillStyle = r.w ? E1.accentA(0.92) : T.dangerA(0.8);
        ctx.font = `10px ${T.font}`;
        _snapText(ctx, `${r.w ? '撤离' : '沉船'} · ${r.s} 分`, p.x + half + 16, y);
        ctx.textAlign = 'right';
        ctx.fillStyle = T.dim;
        _snapText(ctx, `${r.k} 杀`, p.x + p.w, y);
        ctx.textAlign = 'left';
      }
    }
  }

  _renderCareer(ctx, p) {
    if (p.h < 280) { this._renderCareerTiny(ctx, p); return; }
    const T = theme();
    const c = Career.derive(this.archive && this.archive.data);
    const pct = c.runs ? Math.round((c.wins / c.runs) * 100) : 0;
    const tm = Math.floor(c.bestTime / 60);
    const ts = Math.round(c.bestTime % 60);
    const timeText = `${tm}:${String(ts).padStart(2, '0')}`;
    const recentRuns = (c.recent || []).slice(0, 5);
    const avgK = recentRuns.length
      ? Math.round(recentRuns.reduce((a, r) => a + (r.k || 0), 0) / recentRuns.length) : 0;
    const tiles = [
      ['总航次', `${c.runs}`, recentRuns.length ? `近5局场均 ${avgK} 杀` : '本机累计', 'statRuns'],
      ['胜率', `${pct}%`, `${c.wins} 胜 · 连胜 ${c.streak || 0}`, 'statWinrate'],
      ['最高击杀', `${c.bestKills}`, '单局纪录', 'statBestkills'],
      ['最高分', `${c.bestScore}`, '单局纪录', 'statBestscore'],
      ['最长存活', timeText, '单局纪录', 'statLongest'],
      ['巨兽斩杀', `${c.bossKills}`, `累计 · 最长 ${c.bestStreak || 0} 连胜`, 'statBosskills'],
    ];
    const narrow = p.w < 520;
    const compact = p.h < 520 || narrow;
    const gap = compact ? 8 : 10;
    const tw = (p.w - gap * 2) / 3;
    const th = compact ? 52 : 62;
    for (let i = 0; i < tiles.length; i++) {
      const col = i % 3, row = Math.floor(i / 3);
      const x = p.x + col * (tw + gap);
      const y = p.y + row * (th + gap);
      this._card(ctx, x, y, tw, th, { r: 9 });
      const icon = this.images && this.images.get(tiles[i][3]);
      if (icon) {
        const isz = compact ? 18 : 36;
        const sprite = this._iconSprite(icon, isz, isz, ICON_INK);
        ctx.save();
        ctx.globalAlpha = 0.78;
        if (sprite) ctx.drawImage(sprite, x + tw - isz - 8, y + th / 2 - isz / 2, isz, isz);
        ctx.restore();
      }
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = T.dim;
      ctx.font = `10px ${T.font}`;
      _snapText(ctx, tiles[i][0], x + 12, y + (compact ? 15 : 18));
      ctx.fillStyle = T.hi;
      ctx.font = `bold ${compact ? 18 : 22}px ${T.font}`;
      _snapText(ctx, tiles[i][1], x + 12, y + (compact ? 34 : 40));
      ctx.fillStyle = T.dim;
      ctx.font = `10px ${T.font}`;
      _snapText(ctx, tiles[i][2], x + 12, y + (compact ? 46 : 54), tw - (icon ? 52 : 20));
    }

    const dy = p.y + 2 * th + gap + (compact ? 14 : 20);
    const leftW = narrow ? p.w : Math.floor(p.w * 0.44);
    const rightX = narrow ? p.x : p.x + leftW + 20;
    const rightW = narrow ? p.w : p.w - leftW - 20;

    
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = T.dim;
    ctx.font = `bold ${compact ? 10 : 11}px ${T.font}`;
    _snapText(ctx, '死因分布', p.x, dy + 8);
    const entries = Object.keys(c.deathsByCause)
      .map((k) => [k, c.deathsByCause[k]])
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);
    const max = entries.length ? entries[0][1] : 0;
    const totalD = Object.keys(c.deathsByCause).reduce((a, k) => a + (c.deathsByCause[k] | 0), 0);
    const richRecent = (c.recent || []).some((r) => r && (r.sh || (r.wp && r.wp.length) || r.rl || r.bk || r.ex));
    const rowStep = richRecent ? (compact ? 27 : 36) : (compact ? 18 : 20);
    if (!entries.length) {
      ctx.fillStyle = T.dim;
      ctx.font = `10px ${T.font}`;
      _snapText(ctx, c.runs ? '本机还没有沉船记录' : '完成一局后自动记录航次与死因', p.x, dy + (compact ? 28 : 32));
    } else {
      const bx = p.x + (narrow ? 84 : 92);
      const bw = Math.max(50, leftW - (narrow ? 84 : 92) - (narrow ? 46 : 30));
      for (let i = 0; i < entries.length; i++) {
        const y = dy + (compact ? 16 : 22) + i * rowStep;
        const label = CAUSE_LABEL[entries[i][0]] || '其他';
        ctx.fillStyle = T.dim;
        ctx.font = `10px ${T.font}`;
        _snapText(ctx, label, p.x, y + 7);
        ctx.fillStyle = T.lineA(0.22);
        this._rrect(ctx, bx, y, bw, 8, 3); ctx.fill();
        ctx.fillStyle = E1.dangerA(0.72);
        this._rrect(ctx, bx, y, Math.max(4, bw * (entries[i][1] / max)), 8, 2); ctx.fill();
        const pctD = totalD ? Math.round((entries[i][1] / totalD) * 100) : 0;
        ctx.textAlign = 'right';
        ctx.fillStyle = T.dim;
        ctx.font = `bold 10px ${T.font}`;
        _snapText(ctx, `${entries[i][1]}·${pctD}%`, bx + bw + (narrow ? 40 : 30), y + 7);
        ctx.textAlign = 'left';
      }
    }

    
    const recentY = narrow ? dy + (compact ? 14 : 20) + 5 * rowStep + (richRecent ? (compact ? 40 : 48) : 28) : dy;
    ctx.textAlign = 'left';
    ctx.fillStyle = T.dim;
    ctx.font = `bold ${compact ? 10 : 11}px ${T.font}`;
    _snapText(ctx, '最近 5 局', rightX, recentY + 8);
    const list = (c.recent || []).slice(0, 5);
    if (!list.length) {
      ctx.fillStyle = T.dim;
      ctx.font = `10px ${T.font}`;
      _snapText(ctx, '完成一局后在这里留下航线记录', rightX, recentY + (compact ? 26 : 30));
    } else {
      list.forEach((r, i) => {
        const y = recentY + (compact ? 16 : 24) + i * rowStep;
        const rm = Math.floor(r.t / 60), rs = Math.round(r.t % 60);
        const tag = r.w ? '撤离' : (CAUSE_LABEL[r.c] || '沉船');
        ctx.fillStyle = r.w ? E1.accentA(0.92) : T.dangerA(0.82);
        ctx.font = `10px ${T.font}`;
        _snapText(ctx, `${r.w ? '✓' : '×'} ${tag} · ${rm}:${String(rs).padStart(2, '0')}`, rightX, y + 7);
        ctx.textAlign = 'right';
        ctx.fillStyle = T.dim;
        ctx.font = `bold 10px ${T.font}`;
        _snapText(ctx, `${r.s} 分 · ${r.k} 杀`, rightX + rightW, y + 7);
        ctx.textAlign = 'left';
        if (richRecent) {
          const shipNm = (this.ships || []).find((x) => x.id === r.sh)?.name || r.sh || '';
          const wp = (r.wp || []).slice(0, 2).join(' / ');
          const ev = (r.ev || [])[0] || '';
          const bits = [shipNm, wp, ev ? `进化 ${ev}` : '', r.rl ? `遗物 +${r.rl}` : '', r.bk ? `巨兽 ${r.bk}` : '', r.ex || ''].filter(Boolean);
          ctx.fillStyle = T.dim;
          ctx.font = `10px ${T.font}`;
          _snapText(ctx, bits.length ? bits.join(' · ') : '船与构筑摘要未记录', rightX, y + (compact ? 18 : 21), rightW);
        }
      });
    }

    
    const chartTop = recentY + (compact ? 16 : 24) + 5 * rowStep + (richRecent ? (compact ? 14 : 20) : 8);
    const chartH = compact ? 18 : 24;
    const chartW = rightW - 4;
    if (list.length >= 2 && chartTop + chartH < p.y + p.h - 8) {
      const arr = [...list].reverse();
      const maxS = Math.max(...arr.map((r) => r.s));
      const minS = Math.min(...arr.map((r) => r.s));
      const span = Math.max(1, maxS - minS);
      ctx.fillStyle = T.dim;
      ctx.font = `10px ${T.font}`;
      _snapText(ctx, '分数走势', rightX, chartTop - 10);
      ctx.textAlign = 'right';
      _snapText(ctx, `最高 ${maxS}`, rightX + rightW, chartTop - 10);
      ctx.textAlign = 'left';
      const step = chartW / (arr.length - 1);
      const pxs = (i) => rightX + i * step;
      const pys = (r) => chartTop + chartH - ((r.s - minS) / span) * chartH;
      ctx.beginPath();
      arr.forEach((r, i) => { if (i === 0) ctx.moveTo(pxs(i), pys(r)); else ctx.lineTo(pxs(i), pys(r)); });
      ctx.lineTo(pxs(arr.length - 1), chartTop + chartH);
      ctx.lineTo(pxs(0), chartTop + chartH);
      ctx.closePath();
      ctx.fillStyle = E1.accentA(0.10);
      ctx.fill();
      ctx.strokeStyle = T.accentA(0.75);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      arr.forEach((r, i) => { if (i === 0) ctx.moveTo(pxs(i), pys(r)); else ctx.lineTo(pxs(i), pys(r)); });
      ctx.stroke();
      arr.forEach((r, i) => {
        ctx.fillStyle = r.w ? tokAlpha(C.waveHi, 0.95) : T.dangerA(0.9);
        ctx.beginPath();
        ctx.arc(pxs(i), pys(r), i === arr.length - 1 ? 2.6 : 1.8, 0, Math.PI * 2);
        ctx.fill();
      });
    }
  }
  _roundRect(ctx, x, y, w, h, r) {
    r = themeRadius(r);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
}
