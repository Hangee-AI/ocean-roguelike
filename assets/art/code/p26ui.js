// P26 全屏页面层：整页场景 / 页面栈 / 无弹窗 / 战斗边缘升级带 / 整页暂停与结算。
// 仅做 UI 与体验表达，不改 P25 内容与战斗数值；本文件位于分包 assets/art/code，不占主包 4MB 配额。
import { Game } from '../../../js/game.js';
import { Menu } from '../../../js/menu.js';
import { Result } from '../../../js/result.js';
import { LevelUp } from '../../../js/levelup.js';
import { ContractGame } from '../../../js/contracts.js';
import { WorldGame } from '../../../js/worldgame.js';
import { CONFIG } from '../../../js/config.js';
import { COLOR as C, FONT } from '../../../js/design/tokens.js';
import {
  WEAPON_ORDER, PASSIVE_ORDER, ITEM_ORDER, ITEM_NAMES, ITEM_RULE, ITEM_LORE,
  PASSIVE_RULE, PASSIVE_LORE, EVOLUTIONS, FISH_ORDER, FISH, MAP_ORDER, MAPS,
  BOSS_ORDER, BOSS, WEAPON_DESC, WEAPON_LORE, WEAPON_LORE_SHORT,
} from '../../../js/codexdata.js';
import { REGION_ORDER, REGIONS } from '../../../js/worlddata.js';
import { CONTRACTS, CONTRACT_ORDER } from '../../../js/contracts.js';
import { ACHIEVEMENTS } from '../../../js/achievements.js';
import { JOURNAL } from '../../../js/narrative.js';
import { P25_REFITS, P25_REFIT_ORDER, p25RefitUnlock } from './p25data.js';
import { p25Equipped, p25ToggleRefit, p25Progress } from './p25core.js';
import { P25UI } from './p25ui.js';

const SHIP_KIND = {
  sail: 'sail', ram: 'ram', lantern: 'lantern', ship_icebreaker: 'icebreaker',
  ship_fisher: 'fisher', ship_tidesong: 'tidesong', ship_whalebone: 'whalebone',
  ship_mirror: 'mirrorship', ship_ember: 'embership',
};

// ───────────────────────── 小工具 ─────────────────────────
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const easeOut = (k) => 1 - Math.pow(1 - clamp(k, 0, 1), 3);
const pad2 = (n) => String(n).padStart(2, '0');

function nowSec() {
  return (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now()) / 1000;
}

function rr(ctx, x, y, w, h, r) {
  const rad = Math.max(0, Math.min(r, Math.min(w, h) / 2));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function rgba(hex, a) {
  let h = String(hex || '#000').replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const r = parseInt(h.slice(0, 2), 16) || 0;
  const g = parseInt(h.slice(2, 4), 16) || 0;
  const b = parseInt(h.slice(4, 6), 16) || 0;
  return `rgba(${r},${g},${b},${a})`;
}

function setFont(ctx, size, opt = {}) {
  const fam = opt.family === 'display' ? FONT.display : opt.family === 'data' ? FONT.data : FONT.body;
  const weight = opt.weight || 400;
  ctx.font = `${weight} ${Math.max(8, Math.round(size * 10) / 10)}px ${fam}`;
}

function fitText(ctx, text, maxW) {
  const s = String(text == null ? '' : text);
  if (!s) return '';
  if (ctx.measureText(s).width <= maxW) return s;
  let lo = 0, hi = s.length;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (ctx.measureText(s.slice(0, mid) + '…').width <= maxW) lo = mid;
    else hi = mid - 1;
  }
  return lo <= 0 ? '…' : s.slice(0, lo) + '…';
}

function wrapLines(ctx, text, maxW, maxLines = 2) {
  const raw = String(text == null ? '' : text).replace(/\r/g, '');
  if (!raw) return [];
  const out = [];
  for (const para of raw.split('\n')) {
    let line = '';
    for (const ch of para) {
      const test = line + ch;
      if (line && ctx.measureText(test).width > maxW) {
        out.push(line);
        line = ch;
        if (out.length >= maxLines) break;
      } else line = test;
    }
    if (out.length >= maxLines) break;
    if (line) out.push(line);
    if (out.length >= maxLines) break;
  }
  if (out.length > maxLines) out.length = maxLines;
  if (out.length === maxLines) {
    // 若原文仍有剩余，末行加省略
    const joined = out.join('');
    if (joined.length < raw.replace(/\n/g, '').length) {
      let last = out[maxLines - 1];
      while (last.length > 1 && ctx.measureText(last + '…').width > maxW) last = last.slice(0, -1);
      out[maxLines - 1] = last + '…';
    }
  }
  return out;
}

function text(ctx, str, x, y, size, color, opt = {}) {
  setFont(ctx, size, opt);
  ctx.fillStyle = color || C.bone;
  ctx.textAlign = opt.align || 'left';
  ctx.textBaseline = opt.baseline || 'alphabetic';
  const s = opt.maxW ? fitText(ctx, str, opt.maxW) : String(str == null ? '' : str);
  if (opt.shadow) {
    ctx.save();
    ctx.fillStyle = 'rgba(2,7,12,0.7)';
    ctx.fillText(s, x + 1, y + 1.5);
    ctx.restore();
    ctx.fillStyle = color || C.bone;
  }
  ctx.fillText(s, x, y);
  return s;
}

function para(ctx, str, x, y, maxW, maxLines, size, color, lh, opt = {}) {
  setFont(ctx, size, opt);
  const lines = wrapLines(ctx, str, maxW, maxLines);
  ctx.fillStyle = color || C.boneDim;
  ctx.textAlign = opt.align || 'left';
  ctx.textBaseline = 'alphabetic';
  lines.forEach((ln, i) => ctx.fillText(ln, x, y + i * lh));
  return lines.length * lh;
}

function coverDraw(ctx, img, x, y, w, h, opt = {}) {
  if (!img || !img.width || !img.height) return false;
  const ia = img.width / img.height, ra = w / h;
  let sx = 0, sy = 0, sw = img.width, sh = img.height;
  if (ia > ra) { sw = img.height * ra; sx = (img.width - sw) * (opt.ax == null ? 0.5 : opt.ax); }
  else { sh = img.width / ra; sy = (img.height - sh) * (opt.ay == null ? 0.5 : opt.ay); }
  ctx.save();
  if (opt.alpha != null) ctx.globalAlpha *= opt.alpha;
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
  ctx.restore();
  return true;
}

function containDraw(ctx, img, x, y, w, h, opt = {}) {
  if (!img || !img.width || !img.height) return null;
  const k = Math.min(w / img.width, h / img.height);
  const dw = img.width * k, dh = img.height * k;
  const dx = x + (w - dw) / 2, dy = y + (h - dh) / 2;
  ctx.save();
  if (opt.alpha != null) ctx.globalAlpha *= opt.alpha;
  ctx.drawImage(img, dx, dy, dw, dh);
  ctx.restore();
  return { x: dx, y: dy, w: dw, h: dh };
}

function drawGlyphBadge(ctx, ch, cx, cy, r, opt = {}) {
  const color = opt.color || C.brass;
  ctx.save();
  ctx.strokeStyle = rgba(color, opt.strokeAlpha == null ? 0.7 : opt.strokeAlpha);
  ctx.lineWidth = opt.lw || 1.5;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = rgba(color, opt.fillAlpha == null ? 0.10 : opt.fillAlpha);
  ctx.beginPath(); ctx.arc(cx, cy, r - 1, 0, Math.PI * 2); ctx.fill();
  setFont(ctx, opt.size || r * 0.9, { family: 'display', weight: 600 });
  ctx.fillStyle = opt.textColor || C.bone;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(ch || '潮').slice(0, 1), cx, cy + 1);
  ctx.restore();
}

function drawArrow(ctx, cx, cy, dir, size, color) {
  ctx.save();
  ctx.strokeStyle = color || C.bone;
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const s = size / 2;
  ctx.beginPath();
  if (dir === 'left') { ctx.moveTo(cx + s * 0.55, cy - s); ctx.lineTo(cx - s * 0.55, cy); ctx.lineTo(cx + s * 0.55, cy + s); }
  else if (dir === 'right') { ctx.moveTo(cx - s * 0.55, cy - s); ctx.lineTo(cx + s * 0.55, cy); ctx.lineTo(cx - s * 0.55, cy + s); }
  else { ctx.moveTo(cx - s, cy - s * 0.4); ctx.lineTo(cx, cy + s * 0.5); ctx.lineTo(cx + s, cy - s * 0.4); }
  ctx.stroke();
  ctx.restore();
}

// ───────────────────────── 页面状态 ─────────────────────────
const ui = {
  page: 'home',
  stack: [],
  trans: { dir: 1, t: 1, dur: 0.18 },
  scroll: 0,
  scrollMax: 0,
  drag: null,
  hits: [],
  hitBounds: null,
  hover: -1,
  pressed: null,
  toast: null,
  time: 0,
  // 子状态
  chartSel: 'lagoon',
  titleShiftX: 0,
  dockTab: 'ship',
  dockFocus: 0,
  refitFilter: 'all',
  dockScrollByTab: {},
  codexTab: 0,
  codexPage: 0,
  codexScroll: 0,
  journalCat: '全部',
  journalScroll: 0,
  prepTab: 'weapons',
  prepPage: 0,
  prepFocus: 0,
  prepFrom: 'home',
  modesFrom: 'home',
  detail: null,
  upgradeDetail: null,
  settingsScroll: 0,
  detailScroll: 0,
  readyHome: false,
};

// 首页只保留 6 个主入口（原 8 个里的「备战」并进「起锚出海」，「每日」进海图选模式，不再铺满两行）
const NAV = [
  ['chart', '海图'], ['dock', '船坞'], ['codex', '图鉴'],
  ['journal', '手记'], ['lobby', '联机'], ['settings', '设置'],
];

const REGION_POS = [
  [0.20, 0.38], [0.66, 0.22], [0.35, 0.64],
  [0.80, 0.52], [0.25, 0.84], [0.68, 0.80],
  [0.49, 0.42], [0.84, 0.83],
];

// ───────────────────────── 资源预热 ─────────────────────────
const MAP_IMG = {
  lagoon: ['mapLagoon', 'assets/art/codex/map_lagoon.png'],
  strait: ['mapStrait', 'assets/art/codex/map_strait.png'],
  isles: ['mapIsles', 'assets/art/codex/map_isles.png'],
  abyss: ['mapAbyss', 'assets/art/codex/map_abyss.png'],
  vortex: ['mapVortex', 'assets/art/codex/map_vortex.png'],
};

let warmed = false;
function warmAssets(menu) {
  if (warmed || !menu || !menu.images) return;
  warmed = true;
  try {
    menu._warmP20(['p20icons', 'maps', 'ships']);
    if (menu.images.load) {
      for (const k of Object.keys(MAP_IMG)) {
        if (!menu.images.get(MAP_IMG[k][0])) menu.images.load(MAP_IMG[k][0], MAP_IMG[k][1]);
      }
    }
    if (menu.images.ensureExtra) menu.images.ensureExtra();
    // 预载所有船只三阶模型，进船坞首帧即出图，不再先闪青色剪影
    for (const k of ['sail', 'ram', 'lantern', 'icebreaker', 'fisher', 'tidesong', 'whalebone', 'mirrorship', 'embership']) {
      for (const st of [1, 2, 3]) { try { menu.images.get(`p24Ship_${k}_s${st}`); } catch (e2) { /* */ } }
    }
  } catch (e) { /* ignore */ }
}

// ───────────────────────── 船图安全绘制（不调用有双层 restore 的旧函数） ─────────────────────────
function drawShip(menu, ctx, ship, stage, box, opt = {}) {
  if (!ship || !box) return null;
  const st = clamp(stage | 0, 1, 3);
  const kind = SHIP_KIND[ship.id] || 'sail';
  const alpha = opt.alpha == null ? 1 : opt.alpha;
  const locked = !!opt.locked;
  const img = menu.images && menu.images.get ? menu.images.get(`p24Ship_${kind}_s${st}`) : null;
  if (img && img.width && img.height) {
    return containDraw(ctx, img, box.x, box.y, box.w, box.h, { alpha: alpha * (locked ? 0.45 : 1) });
  }
  if (ship.art && menu.images && menu.images.get) {
    const im2 = menu.images.get(ship.art);
    if (im2 && im2.width && im2.height) {
      return containDraw(ctx, im2, box.x, box.y, box.w, box.h, { alpha: alpha * (locked ? 0.45 : 1) });
    }
  }
  // P20 图集帧
  if (menu._atlasDraw) {
    const fid = `ships/ship_${kind}_s${st}`;
    const k = Math.min(box.w / 140, box.h / 140);
    const w = 140 * k, h = 140 * k;
    const x = box.x + (box.w - w) / 2, y = box.y + (box.h - h) / 2;
    if (menu._atlasDraw(ctx, fid, x, y, w, h, { alpha: alpha * (locked ? 0.4 : 1) })) return { x, y, w, h };
  }
  // 兜底：极简船影（仅资源未就绪时）
  const w = Math.min(box.w * 0.72, box.h * 1.25), h = box.h * 0.46;
  const x = box.x + (box.w - w) / 2, y = box.y + (box.h - h) / 2;
  ctx.save();
  ctx.globalAlpha *= alpha * (locked ? 0.4 : 1);
  ctx.fillStyle = rgba(ship.tint || C.wave, 0.55);
  ctx.beginPath();
  ctx.moveTo(x, y + h * 0.55);
  ctx.quadraticCurveTo(x + w * 0.16, y + h, x + w * 0.5, y + h);
  ctx.quadraticCurveTo(x + w * 0.86, y + h, x + w, y + h * 0.55);
  ctx.lineTo(x + w * 0.82, y + h * 0.25);
  ctx.lineTo(x + w * 0.2, y + h * 0.25);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = rgba(C.bone, 0.45); ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(x + w * 0.52, y + h * 0.25); ctx.lineTo(x + w * 0.52, y); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + w * 0.54, y + h * 0.02); ctx.quadraticCurveTo(x + w * 0.82, y + h * 0.12, x + w * 0.68, y + h * 0.25); ctx.stroke();
  ctx.restore();
  return { x, y, w, h };
}

// ───────────────────────── 数据访问 ─────────────────────────
function gameOf(menu) { return menu && menu._p26game ? menu._p26game : null; }
function getRoster(menu) {
  try {
    if (menu._worldSave && menu._worldSave.reload) menu._worldSave.reload();
    menu._shipRosterCache = null;
    return menu._shipRoster();
  } catch (e) {
    try { return menu._shipRoster(); } catch (e2) { return []; }
  }
}
function currentShip(menu) {
  const ro = getRoster(menu);
  const cid = menu.currentShipId ? menu.currentShipId() : 'sail';
  const idx = Math.max(0, ro.findIndex((s) => s.id === cid));
  return { roster: ro, idx, ship: ro[idx] || ro[0] || { id: 'sail', name: '帆船' } };
}
function shipIndexById(menu, id) {
  const ro = getRoster(menu);
  return Math.max(0, ro.findIndex((s) => s.id === id));
}
function currentMode(menu) {
  try { menu._normalizeMode && menu._normalizeMode(); } catch (e) { /* */ }
  if (menu.selectedMode >= 0) {
    const m = menu.modes[menu.selectedMode];
    if (m && !m.mapEntry && !m.locked) return m;
  }
  return (menu._storyModeItem && menu._storyModeItem()) || { id: 'solo', name: '单人清图', desc: '3 分钟一潮 · 一键起锚' };
}
function modeName(menu) { return currentMode(menu).name || '单人清图'; }
function modeRule(menu, m) {
  try { if (menu._modeRuleFoot) { const r = menu._modeRuleFoot(m); if (r) return r; } } catch (e) { /* */ }
  return m.desc || m.rule || '';
}
function modeBest(menu, m) {
  try { if (menu._modeBestText) return menu._modeBestText(m); } catch (e) { /* */ }
  return '';
}
function modeState(menu, m) {
  const id = typeof m === 'string' ? m : (m && m.id);
  try {
    if (menu._modeEntryState && id) {
      const st = menu._modeEntryState(id);
      if (st && typeof st.unlocked === 'boolean') return st;
    }
  } catch (e) { /* */ }
  return { unlocked: !(m && m.locked), condition: (m && (m.lockText || m.lockReason)) || '完成前置航程后解锁' };
}
function archiveReload(menu) {
  try { if (menu.archive && menu.archive.reload) menu.archive.reload(); } catch (e) { /* */ }
  try { if (menu._worldSave && menu._worldSave.reload) menu._worldSave.reload(); } catch (e) { /* */ }
}
function arcData(menu) { return (menu.archive && menu.archive.data) || {}; }
function arcHas(menu, bucket, id) {
  try {
    if (menu.archive && typeof menu.archive.has === 'function' && menu.archive.has(bucket, id)) return true;
    if (menu.archive && typeof menu.archive.unlocked === 'function' && menu.archive.unlocked(bucket, id)) return true;
  } catch (e) { /* */ }
  const b = arcData(menu)[bucket];
  return !!(b && b[id]);
}
function hasAch(menu, id) {
  try { if (menu.archive && typeof menu.archive.hasAch === 'function') return !!menu.archive.hasAch(id); } catch (e) { /* */ }
  return !!(arcData(menu).achievements && arcData(menu).achievements[id]);
}
function regionIds() {
  return (REGION_ORDER || []).filter((id) => REGIONS && REGIONS[id]);
}
function refitName(id) {
  const d = P25_REFITS[id] || {};
  return d.name || id;
}
function slotLabel(def, shipName, shipId) {
  if (!def) return '通用';
  if (def.slot === 'general') return '通用';
  if (def.slot === 'sail') return '帆船专属';
  if (def.slot === 'ram') return '撞角船专属';
  if (def.slot === 'lantern') return '灯船专属';
  if (def.slot === 'ship_icebreaker') return '破冰号专属';
  if (def.slot === 'ship_fisher') return '渔号专属';
  if (def.slot === 'ship_tidesong') return '潮鸣号专属';
  if (def.slot === 'ship_whalebone') return '鲸骨号专属';
  return shipName || '专属';
}
function refitSlotOk(def, shipId) {
  if (!def) return false;
  if (def.slot === 'general') return true;
  const map = { sail: 'sail', ram: 'ram', lantern: 'lantern', ship_icebreaker: 'ship_icebreaker', ship_fisher: 'ship_fisher', ship_tidesong: 'ship_tidesong', ship_whalebone: 'ship_whalebone' };
  return map[def.slot] === shipId;
}
function refitUnlocked(menu, id) {
  let prog = {};
  try { prog = p25Progress(menu) || {}; } catch (e) { /* */ }
  try { return p25RefitUnlock(id, prog) || { ok: false, text: '未解锁' }; } catch (e2) { return { ok: true, text: '可用' }; }
}
function setToast(msg, dur = 2.2) {
  ui.toast = { text: String(msg || ''), t: nowSec(), t0: nowSec(), dur };
}
function resetHome() {
  ui.page = 'home';
  ui.stack = [];
  ui.scroll = 0;
  ui.drag = null;
  ui.trans = { dir: 1, t: 1, dur: 0.18 };
  ui.toast = null;
  ui.prepFrom = 'home';
  ui.modesFrom = 'home';
  ui.readyHome = false;
}

// ───────────────────────── 页面导航 ─────────────────────────
function pageEnter(menu, page) {
  if (page === 'chart') {
    const ids = regionIds();
    if (!ids.includes(ui.chartSel) && ids.length) ui.chartSel = ids[0];
    archiveReload(menu);
    warmAssets(menu);
  } else if (page === 'dock') {
    const cur = currentShip(menu);
    if (ui.dockFocus < 0 || ui.dockFocus >= cur.roster.length) ui.dockFocus = cur.idx;
    warmAssets(menu);
  } else if (page === 'codex' || page === 'journal' || page === 'daily') {
    archiveReload(menu);
  } else if (page === 'prep') {
    refreshPrep(menu);
  } else if (page === 'lobby') {
    try { if (menu._openLobby) menu._openLobby(); } catch (e) { /* */ }
  } else if (page === 'home') {
    archiveReload(menu);
  }
}
function prepLockText(p, compact = false) {
  const up = p && p.node && CONFIG.meta && CONFIG.meta.upgrades ? CONFIG.meta.upgrades[p.node] : null;
  if (up) {
    const nm = up.name || p.node;
    if (compact) return `未解锁 · 改造「${nm}」`;
    const cost = up.cost && up.cost.length ? up.cost[0] : null;
    return `未解锁 · 船坞改造「${nm}」${cost != null ? `（${cost} 遗物）` : ''}`;
  }
  return `未解锁 · ${(p && (p.unlockText || p.cond)) || '先完成对应船坞改造'}`;
}
function refreshPrep(menu) {
  const cur = currentShip(menu);
  if (!ui._prepInit || ui.prepFocus < 0 || ui.prepFocus >= cur.roster.length) ui.prepFocus = cur.idx;
  ui._prepInit = true;
}
function go(menu, page, opts = {}) {
  if (page === 'chart' || page === 'dock' || page === 'codex' || page === 'journal') {
    // 主导航平级切换：不叠栈
    ui.stack = [];
  } else if (ui.page !== page && !opts.replace) {
    ui.stack.push({ page: ui.page, scroll: ui.scroll });
    if (ui.stack.length > 6) ui.stack.shift();
  }
  ui.page = page;
  ui.scroll = 0;
  ui.scrollMax = 0;
  ui.detailScroll = 0;
  if (page !== 'modes' && page !== 'chart') ui.modesFrom = page;
  ui.trans = { dir: 1, t: 0, dur: 0.2 };
  pageEnter(menu, page);
  menu._lastSfx = opts.silent ? menu._lastSfx : 'ui_btn';
  menu._tapFeedback && menu._tapFeedback('page');
}
function back(menu) {
  if (ui.page === 'home') return;
  if (ui.page === 'lobby') {
    try { if (menu._closeLobby) menu._closeLobby(); } catch (e) { /* */ }
  }
  if (!ui.stack.length) {
    go(menu, 'home', { replace: true });
    return;
  }
  const prev = ui.stack.pop();
  if (ui.page === 'codexDetail' || ui.page === 'journalDetail' || ui.page === 'help') {
    // detail 返回时不重置上一级滚动
  }
  ui.page = prev.page;
  ui.scroll = prev.scroll || 0;
  ui.trans = { dir: -1, t: 0, dur: 0.2 };
  pageEnter(menu, ui.page);
  menu._lastSfx = 'ui_cancel';
}

// ───────────────────────── 命中区 ─────────────────────────
function hit(id, x, y, w, h, data) {
  // 操作目标至少 44px：视觉可小，点按区补足；
  // 若当前处于滚动裁剪区（ui.hitBounds），命中也必须裁到可见区域，避免滑到页头下的隐藏行拦截点击
  let hx = x, hy = y, hw = w, hh = h;
  const b = ui.hitBounds;
  if (b) {
    const x0 = Math.max(hx, b.x), x1 = Math.min(hx + hw, b.x + b.w);
    const y0 = Math.max(hy, b.y), y1 = Math.min(hy + hh, b.y + b.h);
    if (x1 <= x0 || y1 <= y0) return null;
    hw = x1 - x0; hh = y1 - y0;
    if (hw < 44) {
      hw = Math.min(44, b.w);
      hx = Math.max(b.x, Math.min((x0 + x1) / 2 - hw / 2, b.x + b.w - hw));
    } else hx = x0;
    if (hh < 44) {
      hh = Math.min(44, b.h);
      hy = Math.max(b.y, Math.min((y0 + y1) / 2 - hh / 2, b.y + b.h - hh));
    } else hy = y0;
  } else {
    if (hw < 44) { hx -= (44 - hw) / 2; hw = 44; }
    if (hh < 44) { hy -= (44 - hh) / 2; hh = 44; }
  }
  const r = { id, x: hx, y: hy, w: hw, hh, h: hh, data, raw: { x, y, w, h } };
  ui.hits.push(r);
  return r;
}
function setHitClip(x, y, w, h) { ui.hitBounds = { x, y, w, h }; }
function clearHitClip() { ui.hitBounds = null; }
function inside(x, y, r) { return r && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h; }
function hitAt(x, y) {
  for (let i = ui.hits.length - 1; i >= 0; i--) {
    if (inside(x, y, ui.hits[i])) return ui.hits[i];
  }
  return null;
}

// ───────────────────────── 绘制通用件 ─────────────────────────
// 首页主视觉兜底：CDN 慢时先用内嵌 640px 占位图秒铺底，再换 35KB 小图，最后换 86KB 大图
const P26_KEYART_LO = 'data:image/webp;base64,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';
function p26EnsureKeyart(menu) {
  try {
    if (!menu || !menu.images || !menu.images.get) return;
    const cur0 = menu.images.get('keyart');
    const isReal = !!(cur0 && cur0.width && !cur0.__p26Lo);
    if (isReal) {
      const R0 = menu._p26KeyRetry;
      if (R0 && R0.pendingBig && !R0.bigLoading && cur0.width <= 1024 && !(menu.images.low || (menu.vw && menu.vw < 560))) {
        R0.pendingBig = false; R0.bigLoading = true;
        const big = new Image();
        big.onload = () => { try { big.__ready = true; menu.images._imgs.keyart = big; R0.big = true; } catch (e) {} R0.bigLoading = false; };
        big.onerror = () => { R0.bigLoading = false; };
        big.src = 'assets/art/p24/bg/keyart.jpg';
      }
      return;
    }
    // 1) 占位图：就在本 JS 文件里，不等 CDN
    if (!menu._p26LoStarted) {
      menu._p26LoStarted = true;
      const ph = new Image();
      ph.onload = () => {
        try {
          ph.__ready = true; ph.__p26Lo = true;
          const cur = menu.images._imgs && menu.images._imgs.keyart;
          if (!cur || !cur.__ready || cur.__p26Lo) menu.images._imgs.keyart = ph;
        } catch (e) {}
      };
      ph.src = P26_KEYART_LO;
    }
    // 2) 真图：小图先到先显示，大图后台替换；3.5s 超时重试
    const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    let R = menu._p26KeyRetry;
    if (!R) R = menu._p26KeyRetry = { n: 0, t: 0, loading: false, small: false, big: false };
    if (R.loading) {
      if (now - R.t < 3500) return;
      R.loading = false;
    }
    if (R.n >= 14) return;
    if (R.n > 0 && now - R.t < 500) return;
    R.n++; R.t = now; R.loading = true;
    const low = !!(menu.images.low || (menu.vw && menu.vw < 560));
    const apply = (im) => {
      try {
        im.__ready = true;
        menu.images._imgs.keyart = im;
        if (menu.images._warm) { try { menu.images._warm(im); } catch (e) {} }
      } catch (e) {}
    };
    const load = (url, onOk, onFail) => {
      const im = new Image();
      im.onload = () => { try { apply(im); onOk && onOk(im); } catch (e) {} };
      im.onerror = () => { try { onFail && onFail(); } catch (e) {} };
      im.src = url + '?r=' + R.n;
    };
    if (!R.small) {
      load('assets/art/p24/bg/keyart_1024.jpg', () => {
        R.small = true; R.loading = false; R.t = now - 400; R.n = 0;
        if (!low) R.pendingBig = true;
      }, () => { R.loading = false; R.t = now - 300; });
    } else if (R.pendingBig || !low) {
      R.pendingBig = false;
      load('assets/art/p24/bg/keyart.jpg', () => { R.big = true; R.loading = false; R.n = 0; }, () => { R.loading = false; R.t = now - 300; });
    } else { R.loading = false; }
  } catch (e) {  }
}
function drawSceneBg(menu, ctx, kind) {
  const vw = menu.vw, vh = menu.vh;
  if (kind === 'home') {
    p26EnsureKeyart(menu);
    try { menu.bg.draw(ctx, vw, vh, menu.time || 0); } catch (e) { ctx.fillStyle = C.ink; ctx.fillRect(0, 0, vw, vh); }
    return;
  }
  ctx.fillStyle = C.ink;
  ctx.fillRect(0, 0, vw, vh);
  const key = menu.images && menu.images.get ? menu.images.get('keyart') : null;
  if (key) coverDraw(ctx, key, 0, 0, vw, vh, { alpha: kind === 'chart' ? 0.62 : kind === 'dock' ? 0.44 : 0.24, ay: 0.52 });
  else { try { menu.bg.draw(ctx, vw, vh, menu.time || 0); } catch (e) { /* */ } ctx.fillStyle = rgba(C.ink, 0.5); ctx.fillRect(0, 0, vw, vh); }
  // 大面积色彩罩染（无面板）
  const g = ctx.createLinearGradient(0, 0, vw, 0);
  g.addColorStop(0, rgba(C.inkWash, kind === 'chart' ? 0.82 : 0.74));
  g.addColorStop(0.5, rgba(C.ink, 0.45));
  g.addColorStop(1, rgba(C.inkWash, 0.7));
  ctx.fillStyle = g; ctx.fillRect(0, 0, vw, vh);
  const g2 = ctx.createLinearGradient(0, 0, 0, vh);
  g2.addColorStop(0, rgba(C.inkWash, 0.62));
  g2.addColorStop(0.3, 'rgba(4,11,17,0)');
  g2.addColorStop(0.78, 'rgba(4,11,17,0.24)');
  g2.addColorStop(1, rgba(C.inkWash, 0.86));
  ctx.fillStyle = g2; ctx.fillRect(0, 0, vw, vh);
}

function primaryBtn(ctx, r, label, opt = {}) {
  const pressed = ui.pressed && ui.pressed.id === opt.id && nowSec() - ui.pressed.t < 0.14 && opt.id;
  ctx.save();
  const y = r.y + (pressed ? 1 : 0);
  const g = ctx.createLinearGradient(r.x, y, r.x, y + r.h);
  if (opt.disabled) { g.addColorStop(0, '#3b3a35'); g.addColorStop(1, '#2a2a27'); }
  else { g.addColorStop(0, '#f0c383'); g.addColorStop(0.5, '#d9a25c'); g.addColorStop(1, '#c18a45'); }
  ctx.fillStyle = g;
  rr(ctx, r.x, y, r.w, r.h, opt.radius == null ? 6 : opt.radius); ctx.fill();
  ctx.strokeStyle = rgba(C.brassHi, opt.disabled ? 0.15 : 0.65); ctx.lineWidth = 1;
  rr(ctx, r.x + 0.5, y + 0.5, r.w - 1, r.h - 1, opt.radius == null ? 6 : opt.radius); ctx.stroke();
  setFont(ctx, opt.size || Math.max(16, Math.min(24, r.h * 0.38)), { family: 'display', weight: 700 });
  ctx.fillStyle = opt.disabled ? '#8f8b7e' : '#08131d';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(fitText(ctx, label, r.w - (opt.arrow ? 52 : 24)), r.x + r.w / 2 - (opt.arrow ? 12 : 0), y + r.h / 2 + 1);
  if (opt.arrow && !opt.disabled) {
    ctx.strokeStyle = '#08131d'; ctx.lineWidth = 2.4; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const ax = r.x + r.w - 26, ay = y + r.h / 2;
    ctx.beginPath(); ctx.moveTo(ax - 7, ay - 7); ctx.lineTo(ax + 2, ay); ctx.lineTo(ax - 7, ay + 7); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(ax - 16, ay); ctx.lineTo(ax + 2, ay); ctx.stroke();
  }
  ctx.restore();
}

function ghostBtn(ctx, r, label, opt = {}) {
  const pressed = ui.pressed && ui.pressed.id === opt.id && nowSec() - ui.pressed.t < 0.14 && opt.id;
  ctx.save();
  const y = r.y + (pressed ? 1 : 0);
  if (opt.fill !== false) {
    ctx.fillStyle = opt.active ? rgba(C.tide, 0.8) : rgba(C.ink, 0.52);
    rr(ctx, r.x, y, r.w, r.h, opt.radius == null ? 6 : opt.radius); ctx.fill();
  }
  ctx.strokeStyle = opt.active ? rgba(C.brass, 0.85) : rgba(C.bone, opt.disabled ? 0.12 : 0.28);
  ctx.lineWidth = opt.active ? 1.4 : 1;
  rr(ctx, r.x + 0.5, y + 0.5, r.w - 1, r.h - 1, opt.radius == null ? 6 : opt.radius); ctx.stroke();
  setFont(ctx, opt.size || Math.max(13, Math.min(18, r.h * 0.36)), { family: opt.family || 'body', weight: opt.weight || 500 });
  ctx.fillStyle = opt.disabled ? rgba(C.boneFaint, 0.45) : (opt.active ? C.brassHi : (opt.color || C.bone));
  ctx.textAlign = opt.align || 'center'; ctx.textBaseline = 'middle';
  const tx = opt.align === 'left' ? r.x + 14 : r.x + r.w / 2;
  ctx.fillText(fitText(ctx, label, r.w - 20), tx, y + r.h / 2 + 1);
  ctx.restore();
}

function drawTabs(ctx, tabs, area, activeId, opt = {}) {
  const n = tabs.length;
  const gap = opt.gap == null ? 6 : opt.gap;
  const cw = (area.w - gap * (n - 1)) / n;
  tabs.forEach((t, i) => {
    const r = { x: area.x + i * (cw + gap), y: area.y, w: cw, h: area.h };
    const act = t.id === activeId;
    const pressed = ui.pressed && ui.pressed.id === 'tab' && ui.pressed.value === t.id && nowSec() - ui.pressed.t < 0.15;
    ctx.save();
    ctx.fillStyle = act ? rgba(C.tideHi, 0.88) : rgba(C.ink, pressed ? 0.68 : 0.34);
    ctx.fillRect(r.x, r.y + (pressed ? 1 : 0), r.w, r.h);
    ctx.fillStyle = act ? C.brass : rgba(C.bone, 0.14);
    ctx.fillRect(r.x, r.y + r.h - (act ? 2 : 1), r.w, act ? 2 : 1);
    setFont(ctx, opt.size || 15, { weight: act ? 700 : 500, family: 'body' });
    ctx.fillStyle = act ? C.brassHi : rgba(C.bone, 0.74);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const label = t.count != null ? `${t.label} ${t.count}` : t.label;
    ctx.fillText(fitText(ctx, label, r.w - 8), r.x + r.w / 2, r.y + r.h / 2 + 1);
    ctx.restore();
    hit('tab', r.x, r.y, r.w, r.h, { value: t.id });
  });
}

function drawPageHeader(ctx, menu, title, sub, opt = {}) {
  const w = menu.w;
  const compact = opt.compact || w < 520;
  const h = compact ? (opt.h || 58) : (opt.h || 76);
  const top = opt.top == null ? (compact ? 8 : 14) : opt.top;
  const pad = opt.pad == null ? (compact ? 14 : 26) : opt.pad;
  // 返回按钮
  const br = { x: pad, y: top + (h - 50) / 2 - 6, w: 72, h: 44 };
  ctx.save();
  ctx.fillStyle = rgba(C.ink, 0.34);
  rr(ctx, br.x, br.y, 44, 44, 22); ctx.fill();
  drawArrow(ctx, br.x + 22, br.y + 22, 'left', 14, C.bone);
  setFont(ctx, 12, { weight: 500 });
  ctx.fillStyle = rgba(C.bone, 0.68);
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText('返回', br.x + 50, br.y + 22);
  ctx.restore();
  hit('back', br.x, br.y, 94, 44, null);

  const tx = pad + 104;
  setFont(ctx, compact ? 26 : 34, { family: 'display', weight: 700 });
  ctx.fillStyle = C.bone; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillText(fitText(ctx, title, w - tx - pad - (opt.rightReserve || 96)), tx, top + (compact ? 30 : 38));
  if (sub) {
    setFont(ctx, compact ? 10.5 : 12, { weight: 400 });
    ctx.fillStyle = rgba(C.bone, 0.58);
    ctx.fillText(fitText(ctx, sub, w - tx - pad - (opt.rightReserve || 96)), tx, top + (compact ? 48 : 60));
  }
  // 细线
  const lg = ctx.createLinearGradient(pad, 0, w - pad, 0);
  lg.addColorStop(0, rgba(C.brass, 0.58));
  lg.addColorStop(0.36, rgba(C.brass, 0.18));
  lg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = lg;
  ctx.fillRect(pad, top + h - 1, w - pad * 2, 1);
  return { top: top + h, h, compact, pad, x: pad, w: w - pad * 2 };
}

function drawScrollHint(ctx, x, y, w, visible, max) {
  if (max <= 0) return;
  const k = clamp(ui.scroll / Math.max(1, max), 0, 1);
  const trackH = Math.max(40, 120);
  ctx.save();
  ctx.fillStyle = rgba(C.bone, 0.012);
  ctx.fillRect(x + w - 4, y, 3, trackH);
  ctx.fillStyle = rgba(C.brass, 0.46);
  ctx.fillRect(x + w - 4, y + k * (trackH - 26), 3, 26);
  ctx.restore();
}

function drawToast(ctx, menu) {
  const t = ui.toast;
  if (!t) return;
  const age = ui.time - t.t0;
  if (age > t.dur) { ui.toast = null; return; }
  const k = Math.min(1, age / 0.16) * Math.min(1, Math.max(0, (t.dur - age) / 0.24));
  ctx.save();
  ctx.globalAlpha = k;
  const w = menu.w, h = menu.h;
  setFont(ctx, 13, { weight: 500 });
  const tw = ctx.measureText(t.text).width;
  const bw = Math.min(w - 40, tw + 34), bh = 36;
  const bx = (w - bw) / 2, by = h - bh - 20;
  ctx.fillStyle = rgba(C.inkWash, 0.9);
  rr(ctx, bx, by, bw, bh, 18); ctx.fill();
  ctx.strokeStyle = rgba(C.brass, 0.5); ctx.lineWidth = 1;
  rr(ctx, bx + 0.5, by + 0.5, bw - 1, bh - 1, 18); ctx.stroke();
  ctx.fillStyle = C.bone; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(fitText(ctx, t.text, bw - 20), w / 2, by + bh / 2 + 1);
  ctx.restore();
}

// ───────────────────────── 主页 ─────────────────────────
function drawHome(menu, ctx) {
  const w = menu.w, h = menu.h;
  const portrait = w < h * 1.05;
  const tiny = h < 500;
  const padX = portrait ? Math.max(16, Math.min(26, w * 0.06)) : (tiny ? 22 : Math.max(30, w * 0.035));
  const padY = portrait ? 18 : (tiny ? 14 : 24);
  const mode = currentMode(menu);
  const cur = currentShip(menu);
  const ship = cur.ship;

  // 背景可读性压暗（雾化渐变，不是面板）
  const gb = ctx.createLinearGradient(0, h * 0.44, 0, h);
  gb.addColorStop(0, 'rgba(3,10,16,0)');
  gb.addColorStop(0.55, 'rgba(3,10,16,0.44)');
  gb.addColorStop(1, 'rgba(3,10,16,0.86)');
  ctx.fillStyle = gb; ctx.fillRect(0, h * 0.44, w, h * 0.56);
  const gt = ctx.createLinearGradient(0, 0, 0, Math.min(240, h * 0.4));
  gt.addColorStop(0, 'rgba(3,10,16,0.7)');
  gt.addColorStop(1, 'rgba(3,10,16,0)');
  ctx.fillStyle = gt; ctx.fillRect(0, 0, w, Math.min(240, h * 0.4));

  // 标题区
  const titleSize = portrait ? Math.max(42, Math.min(62, w * 0.145)) : (tiny ? 42 : Math.max(56, Math.min(76, h * 0.09)));
  const titleX = padX + 2 + Number(ui.titleShiftX || 0);
  const titleY = portrait ? padY + titleSize + 14 : (tiny ? padY + titleSize - 2 : padY + titleSize + 10);
  setFont(ctx, titleSize, { family: 'display', weight: 700 });
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = 'rgba(2,7,12,0.75)';
  ctx.fillText('怒潮孤帆', titleX + 2, titleY + 3);
  ctx.fillStyle = C.bone;
  ctx.fillText('怒潮孤帆', titleX, titleY);
  // 红印
  const sealS = portrait ? 34 : (tiny ? 28 : 38);
  const sealX = titleX + ctx.measureText('怒潮孤帆').width + 12;
  const sealY = titleY - sealS + 2;
  ctx.save();
  ctx.fillStyle = C.cinnabar;
  ctx.fillRect(sealX, sealY, sealS, sealS);
  ctx.strokeStyle = rgba(C.white, 0.55); ctx.lineWidth = 1;
  ctx.strokeRect(sealX + 3, sealY + 3, sealS - 6, sealS - 6);
  setFont(ctx, sealS * 0.46, { family: 'display', weight: 700 });
  ctx.fillStyle = C.white; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('长', sealX + sealS * 0.5, sealY + sealS * 0.3);
  ctx.fillText('夜', sealX + sealS * 0.5, sealY + sealS * 0.7);
  ctx.restore();
  // 副标题
  const subY = titleY + (portrait ? 26 : (tiny ? 22 : 28));
  setFont(ctx, portrait ? 11.5 : (tiny ? 10.5 : 12), { weight: 500 });
  ctx.fillStyle = rgba(C.bone, 0.7);
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillText('长 夜 灯 下   ·   八 海 行 灯   ·   一 潮 三 分 钟', padX + 2 + Number(ui.titleShiftX || 0), subY);

  // 右上档案摘要
  const arc = arcData(menu);
  let best = arc.bestScore || 0, runs = arc.runs || 0;
  try { if (menu.archive && menu.archive.summary) { const sm = menu.archive.summary(); best = sm.bestScore || best; runs = sm.runs || runs; } } catch (e) { /* */ }
  if (!portrait) {
    const rx = w - padX;
    text(ctx, `遗物  ${menu.meta ? menu.meta.relics : 0}`, rx, padY + 18, tiny ? 11 : 12, rgba(C.brassHi, 0.86), { align: 'right', family: 'data', weight: 600 });
    text(ctx, `航行 ${runs} 次  ·  最佳 ${best}`, rx, padY + 38, tiny ? 10 : 11.5, rgba(C.bone, 0.58), { align: 'right', weight: 500 });
  }

  // 航海目录：6 个主入口（竖屏 2x3，横屏 3x2）
  const navCols = portrait ? 2 : 3;
  const navRows = Math.ceil(NAV.length / navCols);
  if (portrait) {
    // 底部布局：CTA -> 目录（2x2）
    const ctaH = h < 560 ? 54 : 62;
    const navH = h < 560 ? 40 : 44;
    const navGap = 4;
    const navW = w - padX * 2;
    const gridH = navH * navRows + navGap * (navRows - 1);
    const capH = 22;
    const capY = h - padY - ctaH - 10 - gridH - capH - 4;
    const navY = capY + capH + 2;
    const ctaY = h - padY - ctaH;
    text(ctx, `当前航程   ·   ${ship.name || '帆船'}   ·   ${modeName(menu)}`, padX + 2, capY + 14, 11.5, rgba(C.bone, 0.66), { weight: 500, maxW: navW - 4 });
    const cellW = (navW - navGap * (navCols - 1)) / navCols;
    NAV.forEach(([id, label], i) => {
      const col = i % navCols, row = Math.floor(i / navCols);
      const x = padX + col * (cellW + navGap);
      const y = navY + row * (navH + navGap);
      ctx.save();
      ctx.fillStyle = rgba(C.ink, 0.34);
      ctx.fillRect(x, y, cellW, navH);
      ctx.fillStyle = rgba(C.bone, 0.16);
      ctx.fillRect(x, y + navH - 1, cellW, 1);
      setFont(ctx, h < 560 ? 12 : 13.5, { weight: 500 });
      ctx.fillStyle = rgba(C.bone, 0.84);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(label, x + cellW / 2, y + navH / 2 + 1);
      ctx.restore();
      hit('nav', x, y, cellW, navH, { page: id });
    });
    // 主 CTA
    const cr = { x: padX, y: ctaY, w: w - padX * 2, h: ctaH };
    primaryBtn(ctx, cr, '起锚出海', { id: 'home-start', arrow: true, size: h < 560 ? 19 : 22 });
    hit('home-start', cr.x, cr.y, cr.w, cr.h, null);
    // 备用信息放在标题右侧顶部
    text(ctx, `遗物 ${menu.meta ? menu.meta.relics : 0}`, w - padX, padY + 14, 11, rgba(C.brassHi, 0.86), { align: 'right', family: 'data', weight: 600 });
  } else {
    // 横屏：右侧 4x2 目录，左下主 CTA
    const navW = Math.min(tiny ? 256 : 360, w * 0.34);
    const navX = w - padX - navW;
    const navY0 = tiny ? padY + 42 : padY + 92;
    const navGap = tiny ? 4 : 6;
    const navH = tiny ? 38 : 44;
    const cellW = (navW - navGap * (navCols - 1)) / navCols;
    text(ctx, '航 海 目 录', navX, navY0 - 10, 10.5, rgba(C.bone, 0.46), { weight: 500 });
    NAV.forEach(([id, label], i) => {
      const col = i % navCols, row = Math.floor(i / navCols);
      const x = navX + col * (cellW + navGap);
      const y = navY0 + row * (navH + navGap);
      ctx.save();
      ctx.fillStyle = rgba(C.ink, 0.30);
      ctx.fillRect(x, y, cellW, navH);
      ctx.fillStyle = rgba(C.bone, 0.15);
      ctx.fillRect(x, y + navH - 1, cellW, 1);
      setFont(ctx, tiny ? 12 : 13.5, { weight: 500 });
      ctx.fillStyle = rgba(C.bone, 0.86);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(label, x + cellW / 2, y + navH / 2 + 1);
      ctx.restore();
      hit('nav', x, y, cellW, navH, { page: id });
    });

    // 左下：当前配置 + 大 CTA
    const ctaW = Math.min(tiny ? 300 : 420, w * 0.42);
    const ctaH = tiny ? 56 : 72;
    const ctaX = padX;
    const ctaY = h - padY - ctaH;
    const capY = ctaY - (tiny ? 20 : 30);
    // 配置行（可点击进入备战/模式）
    setFont(ctx, tiny ? 11 : 13, { weight: 500 });
    ctx.fillStyle = rgba(C.bone, 0.72);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    const head = `${ship.name || '帆船'}  ·  ${modeName(menu)}`;
    const shown = fitText(ctx, head, ctaW - 96);
    ctx.fillText(shown, ctaX + 2, capY);
    const sw = ctx.measureText(shown).width;
    hit('go-prep', ctaX, capY - 22, Math.min(ctaW * 0.62, sw + 12), 32, null);
    setFont(ctx, tiny ? 10.5 : 11.5, { weight: 500 });
    ctx.fillStyle = rgba(C.brassHi, 0.85);
    ctx.textAlign = 'left';
    ctx.fillText('调整 ›', ctaX + 2 + sw + 12, capY, 64);

    const cr = { x: ctaX, y: ctaY, w: ctaW, h: ctaH };
    primaryBtn(ctx, cr, '起锚出海', { id: 'home-start', arrow: true, size: tiny ? 20 : 25 });
    hit('home-start', cr.x, cr.y, cr.w, cr.h, null);
  }
}

// ───────────────────────── 海图整页 ─────────────────────────
function drawChart(menu, ctx) {
  const w = menu.w, h = menu.h;
  const portrait = w < h * 1.05;
  const tiny = h < 500 && !portrait;
  const ids = regionIds();
  if (!ids.length) { drawPageHeader(ctx, menu, '海图', '暂无海图'); return; }
  if (!ids.includes(ui.chartSel)) ui.chartSel = ids[0];
  const selId = ui.chartSel;
  const sel = REGIONS[selId] || {};
  const selIdx = ids.indexOf(selId);
  const hdr = drawPageHeader(ctx, menu, '海图', `${ids.length} 片海 · ${ids.length} 位海王 · 当前 ${selIdx + 1} / ${ids.length}`, { rightReserve: 130 });
  const pad = hdr.pad;

  // 模式切换胶囊（右上）
  const mode = currentMode(menu);
  const mr = { x: w - pad - 118, y: hdr.top - hdr.h + 20, w: 118, h: 40 };
  if (mr.y < 6) mr.y = 6;
  ghostBtn(ctx, mr, `${mode.name || '清图'} ▾`, { id: 'chart-mode', size: 11.5, radius: 20 });
  hit('chart-mode', mr.x, mr.y, mr.w, mr.h, null);

  // 地图区域几何
  let mapBox, infoBox, ctaR;
  const footH = portrait ? 62 : (tiny ? 52 : 66);
  if (portrait) {
    const mapH = clamp(h * 0.35, 170, 300);
    mapBox = { x: pad, y: hdr.top + 6, w: w - pad * 2, h: mapH };
    ctaR = { x: pad, y: h - pad - footH + 4, w: w - pad * 2, h: footH - 8 };
    infoBox = { x: pad, y: mapBox.y + mapBox.h + 12, w: w - pad * 2, h: Math.max(80, ctaR.y - (mapBox.y + mapBox.h + 12) - 16) };
  } else {
    const infoW = clamp(w * 0.35, 292, 440);
    const left = { x: pad, y: hdr.top + 8, w: infoW, h: h - hdr.top - 8 - pad - (footH + 12) };
    const right = { x: pad + infoW + (tiny ? 12 : 22), y: hdr.top + 8, w: w - pad - (pad + infoW + (tiny ? 12 : 22)), h: h - hdr.top - 8 - pad - (footH + 12) };
    mapBox = right;
    infoBox = left;
    ctaR = { x: pad, y: h - pad - footH, w: infoW, h: footH };
  }

  // 海图场景：选中区域专属地图图作背景
  const mimgKey = MAPS[sel.styleId] && MAPS[sel.styleId].img;
  const mimg = mimgKey && menu.images.get ? menu.images.get(mimgKey) : null;

  // 绘制地图区域
  ctx.save();
  // 地图底：半透明海图色域，不画厚重面板框
  const mapGrad = ctx.createRadialGradient(mapBox.x + mapBox.w * 0.55, mapBox.y + mapBox.h * 0.48, 10, mapBox.x + mapBox.w * 0.55, mapBox.y + mapBox.h * 0.48, Math.max(mapBox.w, mapBox.h) * 0.7);
  mapGrad.addColorStop(0, rgba(sel.color || C.tide, portrait ? 0.42 : 0.36));
  mapGrad.addColorStop(0.7, rgba(C.ink2, 0.56));
  mapGrad.addColorStop(1, rgba(C.inkWash, 0.12));
  ctx.fillStyle = mapGrad;
  ctx.fillRect(mapBox.x - 8, mapBox.y - 8, mapBox.w + 16, mapBox.h + 16);
  // 海图底部只保留经纬网与航线，不铺低分辨率区域小图（避免噪点/亮斑压过航线）
  // 经纬网 / 海图细线
  ctx.strokeStyle = rgba(C.wave, 0.12); ctx.lineWidth = 1;
  const gridStep = portrait ? 46 : 64;
  for (let gx = mapBox.x + gridStep; gx < mapBox.x + mapBox.w; gx += gridStep) {
    ctx.beginPath(); ctx.moveTo(gx, mapBox.y); ctx.lineTo(gx, mapBox.y + mapBox.h); ctx.stroke();
  }
  for (let gy = mapBox.y + gridStep; gy < mapBox.y + mapBox.h; gy += gridStep) {
    ctx.beginPath(); ctx.moveTo(mapBox.x, gy); ctx.lineTo(mapBox.x + mapBox.w, gy); ctx.stroke();
  }
  // 区域标题（地图左上角微标）
  text(ctx, '航 线 图', mapBox.x + 4, mapBox.y + 16, 10, rgba(C.bone, 0.46), { weight: 500 });

  // 航线节点
  const insetX = Math.min(mapBox.w * 0.14, 78), insetY = Math.min(mapBox.h * 0.18, 62);
  const pts = ids.map((id, i) => {
    const p = REGION_POS[i % REGION_POS.length];
    return { id, x: mapBox.x + insetX + p[0] * Math.max(10, mapBox.w - insetX * 2), y: mapBox.y + insetY + p[1] * Math.max(10, mapBox.h - insetY * 2) };
  });
  // 连线
  ctx.save();
  ctx.setLineDash([5, 6]);
  ctx.strokeStyle = rgba(C.brass, 0.45); ctx.lineWidth = 1.6;
  ctx.beginPath();
  pts.forEach((p, i) => { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
  ctx.stroke();
  ctx.setLineDash([]);
  // 已走过（按顺序）实线
  if (selIdx > 0) {
    ctx.strokeStyle = rgba(C.brassHi, 0.8); ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i <= selIdx; i++) { if (i === 0) ctx.moveTo(pts[i].x, pts[i].y); else ctx.lineTo(pts[i].x, pts[i].y); }
    ctx.stroke();
  }
  ctx.restore();

  // 节点
  const nodeR = portrait ? 17 : (tiny ? 16 : 21);
  ids.forEach((id, i) => {
    const p = pts[i];
    const reg = REGIONS[id] || {};
    const selN = id === selId;
    const pulse = 0.5 + 0.5 * Math.sin((menu.time || 0) * 2.4 + i * 0.8);
    if (selN) {
      ctx.save();
      const glow = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, nodeR * 2.7);
      glow.addColorStop(0, rgba(C.brassHi, 0.4 + 0.1 * pulse));
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(p.x, p.y, nodeR * 2.7, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = rgba(C.brassHi, 0.85); ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.arc(p.x, p.y, nodeR + 5 + pulse * 1.5, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
    drawGlyphBadge(ctx, reg.glyph || reg.name.slice(0, 1), p.x, p.y, nodeR, {
      color: selN ? C.brassHi : C.brass, fillAlpha: selN ? 0.34 : 0.14,
      textColor: selN ? C.white : rgba(C.bone, 0.86), size: nodeR * 0.9,
      strokeAlpha: selN ? 1 : 0.58,
    });
    // 序号 / 名称
    setFont(ctx, portrait ? 10.5 : (tiny ? 10.5 : 12), { weight: selN ? 700 : 500 });
    ctx.fillStyle = selN ? C.brassHi : rgba(C.bone, 0.72);
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    const nm = reg.name || id;
    ctx.fillText(fitText(ctx, nm, portrait ? 74 : 100), clamp(p.x, mapBox.x + 38, mapBox.x + mapBox.w - 38), p.y + nodeR + (portrait ? 17 : 20));
    setFont(ctx, 9, { weight: 500, family: 'data' });
    ctx.fillStyle = rgba(C.bone, 0.38);
    ctx.fillText(pad2(i + 1), p.x, p.y - nodeR - 8);
    hit('chart-node', p.x - nodeR - 10, p.y - nodeR - 10, (nodeR + 10) * 2, (nodeR + 10) * 2, { id });
  });

  // 左右切图小按钮（地图边缘）
  if (!portrait) {
    const nbW = 40, nbH = 44, nby = mapBox.y + mapBox.h / 2 - nbH / 2;
    [[-1, mapBox.x + 2], [1, mapBox.x + mapBox.w - nbW - 2]].forEach(([dir, nx]) => {
      ctx.save();
      ctx.fillStyle = rgba(C.ink, 0.5);
      rr(ctx, nx, nby, nbW, nbH, 6); ctx.fill();
      drawArrow(ctx, nx + nbW / 2, nby + nbH / 2, dir < 0 ? 'left' : 'right', 12, rgba(C.bone, 0.8));
      ctx.restore();
      hit('chart-step', nx, nby, nbW, nbH, { dir });
    });
  }

  // 选中区域信息（直接压在场景上，无内框）
  const ix = infoBox.x + 2, iy = infoBox.y + 2, iw = infoBox.w - 4;
  const small = portrait || tiny;
  let y = iy + (small ? 18 : 24);
  // 状态行
  const state = (() => {
    try {
      const ws = menu._worldSave;
      if (!ws) return { known: false, text: '未探明 · 可自由试航' };
      return ws.isLocated && ws.isLocated(selId) ? { known: true, text: '已探明 · 可启航' } : { known: false, text: '未探明 · 可自由试航' };
    } catch (e) { return { known: false, text: '可自由试航' }; }
  })();
  setFont(ctx, 10.5, { weight: 600, family: 'data' });
  ctx.fillStyle = state.known ? rgba(C.brassHi, 0.9) : rgba(C.waveHi, 0.86);
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillText(`第 ${pad2(selIdx + 1)} 海区  ·  ${state.text}`, ix, y);
  y += small ? 24 : 30;
  // 区域名大字 + 危险度
  const nameSize = portrait ? 30 : (tiny ? 26 : 34);
  setFont(ctx, nameSize, { family: 'display', weight: 700 });
  ctx.fillStyle = C.bone;
  const nmW = ctx.measureText(sel.name || selId).width;
  ctx.fillText(fitText(ctx, sel.name || selId, iw - 84), ix, y + nameSize * 0.72);
  // 危险度点
  const danger = clamp(sel.danger || sel.tier || (selIdx + 1), 1, 6);
  for (let i = 0; i < 6; i++) {
    const dx = ix + iw - 62 + i * 10;
    ctx.fillStyle = i < danger ? C.cinnabarHi : rgba(C.bone, 0.16);
    ctx.beginPath(); ctx.arc(dx, y + nameSize * 0.5, 3.1, 0, Math.PI * 2); ctx.fill();
  }
  y += nameSize * 0.72 + (small ? 18 : 22);
  // 海王 / 规则
  const boss = (BOSS && BOSS[sel.boss]) || {};
  const bossName = boss.name || sel.boss || '海王';
  setFont(ctx, small ? 11.5 : 12.5, { weight: 500 });
  ctx.fillStyle = rgba(C.brassHi, 0.86);
  ctx.fillText(fitText(ctx, `海王  ·  ${bossName}`, iw), ix, y);
  y += small ? 18 : 22;
  setFont(ctx, small ? 12 : 13, { weight: 400 });
  const ruleTxt = sel.rule || sel.ruleLine || sel.ruleText || (MAPS[sel.styleId] && MAPS[sel.styleId].mechanic) || sel.desc || '潮向诡谲，稳定航线。';
  y += para(ctx, ruleTxt, ix, y, iw, portrait ? 2 : (tiny ? 2 : 3), small ? 12 : 13, rgba(C.bone, 0.8), small ? 17 : 19);
  y += small ? 6 : 10;

  // 海图加成 / Boss 奖励 / 图纸（紧凑行）
  const rows = [];
  if (sel.mods && sel.mods.length) {
    rows.push(['潮汐词缀', (sel.mods || []).map((m) => m.name || m).join(' · ')]);
  }
  if (sel.bossReward || (boss.reward)) rows.push(['海王悬赏', sel.bossReward || boss.reward]);
  if (sel.blueprint) {
    const bp = sel.blueprint;
    const bpTxt = typeof bp === 'string' ? bp : (bp.name || bp.short || bp.effect || '');
    if (bpTxt) rows.push(['海图图纸', bpTxt]);
  }
  if (MAPS[sel.styleId] && MAPS[sel.styleId].name) rows.push(['生态', MAPS[sel.styleId].name]);
  const maxRows = portrait ? 3 : (tiny ? 2 : 4);
  rows.slice(0, maxRows).forEach(([k, v]) => {
    if (y > infoBox.y + infoBox.h - 4) return;
    setFont(ctx, 10.5, { weight: 600, family: 'data' });
    ctx.fillStyle = rgba(C.brass, 0.86);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(k, ix, y);
    setFont(ctx, small ? 11.5 : 12.2, { weight: 400 });
    ctx.fillStyle = rgba(C.bone, 0.76);
    ctx.textAlign = 'right';
    ctx.fillText(fitText(ctx, String(v), iw - 64), ix + iw, y);
    ctx.fillStyle = rgba(C.bone, 0.12);
    ctx.fillRect(ix, y + 6, iw, 1);
    y += small ? 18 : 22;
  });

  // 底部固定 CTA
  primaryBtn(ctx, ctaR, `启航 · ${sel.name || ''}`, { id: 'chart-go', arrow: true, size: portrait ? 20 : (tiny ? 18 : 22) });
  hit('chart-go', ctaR.x, ctaR.y, ctaR.w, ctaR.h, { id: selId });
  // CTA 上方小按钮：调整配置
  if (!portrait) {
    const adjW = 106, adjH = 32;
    const rr2 = { x: ctaR.x + ctaR.w - adjW, y: hdr.top - hdr.h + 18, w: adjW, h: adjH };
    if (!tiny) {
      ghostBtn(ctx, rr2, '调整配置', { id: 'chart-prep', size: 11.5, radius: 16, fill: false });
      hit('chart-prep', rr2.x, rr2.y, rr2.w, rr2.h, null);
    }
  } else {
    // 竖屏在信息区底部加一行小字
    const txt = '可进入「备战」更换船型与初始武器';
    setFont(ctx, 10, { weight: 400 });
    ctx.fillStyle = rgba(C.bone, 0.4);
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    const cy = ctaR.y - 8;
    if (cy > infoBox.y + 20) ctx.fillText(fitText(ctx, txt, w - pad * 2), w / 2, cy);
  }
  ctx.restore();
}

function launchRegion(menu, regionId) {
  const g = gameOf(menu);
  if (!g) return;
  const go = () => {
    try {
      menu._closeModals && menu._closeModals();
      for (const k of ['showPrep', 'showModes', 'showShipyard', 'showCodex', 'showDaily', 'showGoals', 'showBoard', 'showLobby', 'showSettings']) menu[k] = false;
      menu._lastSfx = 'ui_confirm';
      if (typeof g._doLaunchRegion === 'function') {
        g._p26SkipIntro = true;
        const ok = g._doLaunchRegion(regionId, false);
        if (ok === false) { g._p26SkipIntro = false; setToast('当前无法启航 · 请稍后重试'); }
      } else {
        g._worldRegion = regionId;
        const r = REGIONS[regionId] || {};
        g._worldStyle = r.styleId || regionId;
        g._worldTide = r.tide || 0;
        g._p26SkipIntro = true;
        g.startRun();
      }
    } catch (e) {
      setToast('启航失败 · ' + String((e && e.message) || e).slice(0, 24));
    }
  };
  if (menu.sound && menu.sound.unlock) { try { menu.sound.unlock(); } catch (e) { /* */ } }
  go();
}

// ───────────────────────── 船坞页（船型 / 舰装 / 改造） ─────────────────────────
function drawDock(menu, ctx) {
  const w = menu.w, h = menu.h;
  const portrait = w < h * 1.05;
  const tiny = h < 500 && !portrait;
  const pad = portrait ? 14 : (tiny ? 18 : 26);
  const roster = getRoster(menu);
  if (ui.dockFocus < 0 || ui.dockFocus >= roster.length) ui.dockFocus = currentShip(menu).idx;
  const ship = roster[ui.dockFocus] || roster[0] || { id: 'sail', name: '帆船' };
  const relicN = menu.meta ? (menu.meta.relics || 0) : 0;
  const hdr = drawPageHeader(ctx, menu, '船坞', `${roster.length} 船 · 十五件舰装 · 遗物 ${relicN}`, { pad, rightReserve: 96 });

  // 页签
  const tabs = [{ id: 'ship', label: '船型' }, { id: 'refit', label: '舰装' }, { id: 'upgrade', label: '改造' }];
  const tabsW = portrait ? w - pad * 2 : Math.min(340, w * 0.34);
  const tabsX = portrait ? pad : w - pad - tabsW;
  const tabsY = hdr.top + 4;
  const tabH = 44;
  if (!portrait) {
    // 横屏：页签在右侧上方，左侧船图信息独立
  }
  drawTabs(ctx, tabs, { x: tabsX, y: tabsY, w: tabsW, h: tabH }, ui.dockTab, { size: portrait ? 14.5 : 15 });
  const contentTop = tabsY + tabH + (portrait ? 10 : 8);
  const contentBottom = h - pad;

  if (ui.dockTab === 'ship') {
    drawDockShip(ctx, menu, { pad, contentTop, contentBottom, w, h, portrait, tiny, roster, ship });
  } else if (ui.dockTab === 'refit') {
    drawDockRefit(ctx, menu, { pad, contentTop, contentBottom, w, h, portrait, tiny, ship });
  } else {
    drawDockUpgrade(ctx, menu, { pad, contentTop, contentBottom, w, h, portrait, tiny, ship });
  }
}

function drawDockShip(ctx, menu, env) {
  const { pad, contentTop, contentBottom, w, h, portrait, tiny, roster, ship } = env;
  const info = menu._shipStageInfo ? menu._shipStageInfo() : { cur: 1, next: null };
  const stage = info.cur || 1;
  const stats = menu._shipStats ? menu._shipStats(ship, menu.meta ? menu.meta.level('hull') : 0, menu.meta ? menu.meta.level('sail') : 0) : {};
  const inUse = !!(menu._shipInUse ? menu._shipInUse(ship) : false);
  const unlock = menu._shipUnlockInfo ? menu._shipUnlockInfo(ship) : { unlocked: !!ship.owned, condition: '完成航程解锁', progress: '' };

  let hero, infoR;
  if (portrait) {
    const heroH = clamp(h * 0.34, 190, 285);
    hero = { x: pad, y: contentTop, w: w - pad * 2, h: heroH };
    infoR = { x: pad, y: hero.y + hero.h + 8, w: w - pad * 2, h: Math.max(100, contentBottom - (hero.y + hero.h + 8) - 58) };
  } else {
    const heroW = clamp(w * 0.46, 300, 560);
    hero = { x: pad, y: contentTop, w: heroW, h: Math.max(120, contentBottom - contentTop - 2) };
    infoR = { x: pad + heroW + (tiny ? 16 : 30), y: contentTop + 2, w: w - pad - (pad + heroW + (tiny ? 16 : 30)), h: contentBottom - contentTop - 62 };
  }

  // 船图展示（无框，整页大海场景）
  ctx.save();
  // 船底水光
  const cxm = hero.x + hero.w / 2, cym = hero.y + hero.h * 0.56;
  const glow = ctx.createRadialGradient(cxm, cym, 8, cxm, cym, Math.max(hero.w, hero.h) * 0.55);
  glow.addColorStop(0, rgba(ship.tint || C.waveHi, 0.22));
  glow.addColorStop(0.55, rgba(C.tideHi, 0.10));
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow; ctx.fillRect(hero.x, hero.y, hero.w, hero.h);
  // 水面线
  ctx.strokeStyle = rgba(C.waveHi, 0.2); ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(hero.x + 8, hero.y + hero.h * 0.74);
  ctx.bezierCurveTo(hero.x + hero.w * 0.3, hero.y + hero.h * 0.72, hero.x + hero.w * 0.65, hero.y + hero.h * 0.77, hero.x + hero.w - 8, hero.y + hero.h * 0.74);
  ctx.stroke();
  ctx.restore();

  const shipBox = { x: hero.x + (portrait ? 44 : 58), y: hero.y + 14, w: hero.w - (portrait ? 88 : 116), h: hero.h - 28 };
  drawShip(menu, ctx, ship, stage, shipBox, { locked: !ship.owned, alpha: 1 });

  // 轮换箭头（左右各一个大按钮，不铺开所有船）
  const arrowY = hero.y + hero.h * 0.5;
  [[-1, hero.x + 2, 'left'], [1, hero.x + hero.w - 46, 'right']].forEach(([dir, ax, d]) => {
    ctx.save();
    ctx.fillStyle = rgba(C.ink, 0.42);
    rr(ctx, ax, arrowY - 28, 44, 56, 22); ctx.fill();
    ctx.strokeStyle = rgba(C.bone, 0.22); ctx.lineWidth = 1;
    rr(ctx, ax + 0.5, arrowY - 27.5, 43, 55, 22); ctx.stroke();
    drawArrow(ctx, ax + 22, arrowY, d, 16, C.bone);
    ctx.restore();
    hit('dock-step', ax, arrowY - 28, 44, 56, { dir });
  });
  // 计数 + 在用标记
  text(ctx, `船型 ${pad2(ui.dockFocus + 1)} / ${pad2(roster.length)}`, hero.x + 2, hero.y + 18, 10.5, rgba(C.bone, 0.62), { family: 'data', weight: 600 });
  if (inUse) {
    ctx.save();
    ctx.fillStyle = rgba(C.cinnabar, 0.92);
    rr(ctx, hero.x + hero.w - 62, hero.y + 2, 60, 24, 4); ctx.fill();
    setFont(ctx, 11, { weight: 600 });
    ctx.fillStyle = C.white; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('在用', hero.x + hero.w - 32, hero.y + 14);
    ctx.restore();
  }
  // 轮换刻度
  for (let i = 0; i < roster.length; i++) {
    const dx = cxm - ((roster.length - 1) * 10) / 2 + i * 10;
    ctx.fillStyle = i === ui.dockFocus ? C.brassHi : rgba(C.bone, 0.22);
    ctx.fillRect(dx - 2, hero.y + hero.h - 8, i === ui.dockFocus ? 5 : 3, 2);
  }

  // 右侧/下方信息
  let y = infoR.y + 24;
  const iw = infoR.w;
  const nmSize = portrait ? 30 : (tiny ? 26 : 36);
  text(ctx, ship.name || '帆船', infoR.x, y + nmSize * 0.68, nmSize, C.bone, { family: 'display', weight: 700, maxW: iw - 88 });
  // 解锁/在用标签
  const tag = inUse ? '当前在用' : (ship.owned ? '已解锁' : '未解锁');
  ctx.save();
  setFont(ctx, 10.5, { weight: 600 });
  const tw = ctx.measureText(tag).width + 16;
  ctx.fillStyle = inUse ? rgba(C.brass, 0.9) : ship.owned ? rgba(C.waveHi, 0.22) : rgba(C.cinnabar, 0.24);
  rr(ctx, infoR.x + iw - tw, infoR.y + 8, tw, 22, 4); ctx.fill();
  ctx.fillStyle = inUse ? '#08131d' : (ship.owned ? C.waveHi : C.cinnabarHi);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(tag, infoR.x + iw - tw / 2, infoR.y + 19);
  ctx.restore();
  y += nmSize * 0.68 + (portrait ? 18 : 22);

  // 一句话特性
  if (ship.feature || ship.desc || ship.ruleLine) {
    setFont(ctx, tiny ? 11.5 : 13, { weight: 400 });
    const feat = ship.feature || ship.ruleLine || ship.desc || '';
    const lh = tiny ? 16 : 19;
    const n = para(ctx, feat, infoR.x, y, iw, portrait ? 2 : (tiny ? 2 : 3), tiny ? 11.5 : 13, rgba(C.bone, 0.84), lh);
    y += n + (tiny ? 6 : 10);
  }
  // 属性三列
  const stats3 = [['航速', stats.speed || '—'], ['转向', stats.turn == null ? '—' : Math.round(stats.turn * 10) / 10], ['船体', stats.hp || '—']];
  const sw3 = iw / 3;
  stats3.forEach(([k, v], i) => {
    const sx = infoR.x + i * sw3;
    text(ctx, k, sx, y + 10, 10, rgba(C.bone, 0.48), { weight: 500 });
    text(ctx, String(v), sx, y + (tiny ? 30 : 34), tiny ? 18 : (portrait ? 19 : 22), C.brassHi, { family: 'data', weight: 600 });
  });
  y += tiny ? 38 : 46;
  ctx.fillStyle = rgba(C.bone, 0.12); ctx.fillRect(infoR.x, y, iw, 1);
  y += tiny ? 12 : 16;

  // 阶段 / 熟练
  const mastery = menu._masteryOf ? menu._masteryOf(ship.id) : null;
  const stageName = ['', '胚船', '加固', '成品'][stage] || '';
  text(ctx, `船阶  第 ${stage} 阶 · ${stageName}${info.next ? `  →  下一阶 第 ${info.next} 阶` : ' · 已满阶'}`, infoR.x, y, tiny ? 11 : 12, rgba(C.bone, 0.7), { weight: 500, maxW: iw - (mastery ? 78 : 0) });
  if (mastery) text(ctx, `熟练 Lv${mastery.level || 1}`, infoR.x + iw, y, tiny ? 10.5 : 11.5, rgba(C.brass, 0.86), { align: 'right', weight: 500 });
  y += tiny ? 18 : 22;

  // 解锁条件（如未解锁）
  if (!ship.owned) {
    const cond = unlock.condition || ship.unlock || '完成航程解锁';
    text(ctx, `解锁条件  ·  ${cond}`, infoR.x, y, tiny ? 11 : 12, rgba(C.bone, 0.6), { maxW: iw, weight: 500 });
    y += tiny ? 17 : 20;
  }
  if (unlock.progress) {
    text(ctx, `进度  ·  ${unlock.progress}`, infoR.x, y, tiny ? 10.5 : 11.5, rgba(C.bone, 0.46), { maxW: iw, weight: 400 });
    y += tiny ? 16 : 18;
  }
  // 套件
  const kitIds = ship.kit ? Object.keys(ship.kit).filter((id) => ship.kit[id]) : [];
  const kitTxt = kitIds.length ? kitIds.map((id) => `${(CONFIG.weapons[id] || {}).name || id} Lv${ship.kit[id]}`).join('  ·  ') : '无';
  if (y < infoR.y + infoR.h - 16) {
    text(ctx, `开局套件  ·  ${kitTxt}`, infoR.x, y, tiny ? 11 : 12, rgba(C.bone, 0.62), { maxW: iw, weight: 500 });
  }
  // 右/下角：切换舰装/改造入口（快捷）
  if (!tiny && y < infoR.y + infoR.h - 12) {
    const quickW = 132, quickH = 40;
    const qr = { x: infoR.x, y: Math.min(infoR.y + infoR.h - quickH, y + 14), w: quickW, h: quickH };
    ghostBtn(ctx, qr, '查看舰装 ›', { id: 'dock-to-refit', size: 12.5 });
    hit('dock-to-refit', qr.x, qr.y, qr.w, qr.h, null);
  }

  // 底部主按钮（设为在用）
  const btnW = portrait ? w - pad * 2 : Math.min(240, infoR.w);
  const btnH = portrait ? (h < 560 ? 48 : 54) : 46;
  const br = portrait
    ? { x: pad, y: contentBottom - btnH, w: btnW, h: btnH }
    : { x: infoR.x + infoR.w - btnW, y: contentBottom - btnH, w: btnW, h: btnH };
  const canUse = ship.owned && ship.selectable !== false && !inUse;
  if (inUse) {
    ghostBtn(ctx, br, '当前在用', { id: 'dock-use', size: portrait ? 17 : 15, disabled: true });
  } else if (canUse) {
    primaryBtn(ctx, br, '设为在用', { id: 'dock-use', size: portrait ? 18 : 16 });
  } else {
    ghostBtn(ctx, br, ship.owned ? '不可选用' : '未解锁', { id: 'dock-use', size: portrait ? 16 : 14, disabled: true });
  }
  hit('dock-use', br.x, br.y, br.w, br.h, null);
}

function drawDockRefit(ctx, menu, env) {
  const { pad, contentTop, contentBottom, w, h, portrait, tiny, ship } = env;
  const shipId = ship.id || 'sail';
  const shipName = ship.name || '帆船';
  const eq = (() => { try { return p25Equipped(shipId) || []; } catch (e) { return []; } })();
  const eqIds = Array.isArray(eq) ? eq : [];
  const prog = (() => { try { return p25Progress(menu) || {}; } catch (e) { return {}; } })();
  const unlockedCount = P25_REFIT_ORDER.filter((id) => { const u = refitUnlocked(menu, id); return u && u.ok; }).length;

  // 左侧/顶部：船 + 装备槽
  let hero, listBox;
  if (portrait) {
    const topH = clamp(h * 0.20, 122, 168);
    hero = { x: pad, y: contentTop, w: w - pad * 2, h: topH };
    listBox = { x: pad, y: topH + contentTop + 62, w: w - pad * 2, h: 0 };
  } else {
    const heroW = clamp(w * 0.28, 210, 340);
    hero = { x: pad, y: contentTop, w: heroW, h: contentBottom - contentTop };
    listBox = { x: pad + heroW + (tiny ? 14 : 22), y: contentTop, w: w - pad - (pad + heroW + (tiny ? 14 : 22)), h: contentBottom - contentTop };
  }

  if (portrait) {
    // 顶部横条：船图 + 3 槽
    const sb = { x: hero.x, y: hero.y + 2, w: Math.min(116, hero.w * 0.38), h: hero.h - 4 };
    drawShip(menu, ctx, ship, 1, sb, {});
    const rx = hero.x + sb.w + 8;
    const rw = hero.w - sb.w - 8;
    text(ctx, `${shipName}  ·  舰装`, rx, hero.y + 18, 12, rgba(C.bone, 0.78), { weight: 600 });
    text(ctx, `已解锁 ${unlockedCount} / ${P25_REFIT_ORDER.length}  ·  已装 ${eqIds.length} / 3`, rx, hero.y + 38, 10.5, rgba(C.brassHi, 0.82), { weight: 500, family: 'data' });
    // 槽位
    const slotW = (rw - 8) / 3;
    const defs = P25_REFIT_ORDER.filter((id) => refitSlotOk(P25_REFITS[id], shipId));
    eqIds.slice(0, 3).forEach((rid, i) => {
      const sx = rx + i * (slotW + 4);
      const sy = hero.y + 50;
      ctx.fillStyle = rgba(C.ink, 0.46);
      ctx.fillRect(sx, sy, slotW, 34);
      ctx.fillStyle = rgba(C.brass, 0.55);
      ctx.fillRect(sx, sy, 2, 34);
      text(ctx, refitName(rid), sx + 6, sy + 15, 10.5, C.bone, { maxW: slotW - 10, weight: 500 });
      const d = P25_REFITS[rid] || {};
      text(ctx, (d.short || '').slice(0, 8), sx + 6, sy + 28, 9, rgba(C.bone, 0.5), { maxW: slotW - 10 });
    });
    if (!eqIds.length) text(ctx, '尚未装备 · 选择下方舰装装入槽位', rx, hero.y + 72, 10.5, rgba(C.bone, 0.48));
    // 槽位规则 hint 右小字
  } else {
    // 左列：船 + 装备槽 + 统计
    const glow = ctx.createRadialGradient(hero.x + hero.w * 0.5, hero.y + hero.h * 0.36, 4, hero.x + hero.w * 0.5, hero.y + hero.h * 0.36, hero.w * 0.7);
    glow.addColorStop(0, rgba(C.waveHi, 0.16)); glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow; ctx.fillRect(hero.x, hero.y, hero.w, hero.h * 0.6);
    const sb = { x: hero.x + 8, y: hero.y + 2, w: hero.w - 16, h: Math.min(tiny ? 78 : 190, hero.h * (tiny ? 0.30 : 0.42)) };
    drawShip(menu, ctx, ship, 1, sb, {});
    let hy = sb.y + sb.h + (tiny ? 2 : 18);
    text(ctx, shipName, hero.x, hy + (tiny ? 15 : 18), tiny ? 18 : 24, C.bone, { family: 'display', weight: 700 });
    text(ctx, `已解锁 ${unlockedCount} / ${P25_REFIT_ORDER.length}`, hero.x + hero.w, hy + (tiny ? 13 : 17), tiny ? 10 : 11.5, rgba(C.brassHi, 0.84), { align: 'right', family: 'data', weight: 600 });
    hy += tiny ? 20 : 36;
    text(ctx, `装备槽  ·  已装 ${eqIds.length} / 3`, hero.x, hy, tiny ? 10.5 : 11.5, rgba(C.bone, 0.48), { weight: 500 });
    hy += tiny ? 6 : 10;
    const slotH = tiny ? 25 : 38;
    const slotGap = tiny ? 3 : 4;
    for (let i = 0; i < 3; i++) {
      const rid = eqIds[i];
      const r = { x: hero.x, y: hy, w: hero.w, h: slotH };
      ctx.fillStyle = rgba(C.ink, i % 2 ? 0.32 : 0.42);
      ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.fillStyle = rid ? rgba(C.brass, 0.82) : rgba(C.bone, 0.16);
      ctx.fillRect(r.x, r.y, 2.5, r.h);
      if (rid) {
        const d = P25_REFITS[rid] || {};
        text(ctx, refitName(rid), r.x + 10, r.y + slotH * 0.5 + 4, tiny ? 11.5 : 12.5, C.bone, { weight: 600, maxW: r.w - (tiny ? 70 : 120) });
        text(ctx, d.short || '', r.x + r.w - 8, r.y + slotH * 0.5 + 4, tiny ? 9.5 : 10.5, rgba(C.bone, 0.52), { align: 'right', maxW: tiny ? 64 : 100 });
      } else {
        text(ctx, `空槽 ${i + 1}  ·  点击下方舰装装入`, r.x + 10, r.y + slotH * 0.5 + 4, tiny ? 10.5 : 11.5, rgba(C.bone, 0.42), { maxW: r.w - 16 });
      }
      hy += slotH + slotGap;
    }
    if (hy < hero.y + hero.h - 22) {
      para(ctx, '通用槽 2 个，专属槽 1 个；点击已装舰装可卸下。', hero.x, hy + 12, hero.w, 2, tiny ? 9.5 : 10.5, rgba(C.bone, 0.44), 15);
    }
  }

  // 列表区顶部：筛选 + 计数
  let listTop;
  if (portrait) {
    listTop = contentTop + clamp(h * 0.20, 122, 168) + 4;
    listBox = { x: pad, y: listTop + 48, w: w - pad * 2, h: Math.max(80, contentBottom - listTop - 48) };
  } else {
    listTop = contentTop + 2;
    listBox.y = listTop + 48;
    listBox.h = Math.max(60, contentBottom - listBox.y);
  }
  // 筛选胶囊
  const filters = [['all', '全部 15'], ['general', '通用 8'], ['exclusive', '专属 7']];
  let fx = listBox.x;
  filters.forEach(([id, label]) => {
    setFont(ctx, tiny ? 11 : 12, { weight: 500 });
    const tw = ctx.measureText(label).width + 22;
    const r = { x: fx, y: listTop, w: tw, h: 34 };
    const act = ui.refitFilter === id;
    ghostBtn(ctx, r, label, { id: 'refit-filter', active: act, size: tiny ? 11 : 12, radius: 17, fill: act ? false : true });
    if (act) { ctx.fillStyle = rgba(C.brass, 0.14); rr(ctx, r.x, r.y, r.w, r.h, 17); ctx.fill(); }
    hit('refit-filter', r.x, r.y, r.w, r.h, { id });
    fx += tw + 6;
  });
  text(ctx, `改装点  ·  遗物 ${menu.meta ? menu.meta.relics : 0}`, listBox.x + listBox.w, listTop + 22, tiny ? 10 : 11, rgba(C.brassHi, 0.8), { align: 'right', family: 'data', weight: 500 });

  // 舰装列表（整页滚动区域，非内嵌小滚动框）
  const items = P25_REFIT_ORDER.filter((id) => {
    const d = P25_REFITS[id] || {};
    if (ui.refitFilter === 'general') return d.slot === 'general';
    if (ui.refitFilter === 'exclusive') return d.slot !== 'general';
    return true;
  });
  const cols = (!portrait && listBox.w >= 560) ? 2 : 1;
  const gap = tiny ? 6 : 8;
  const cardW = (listBox.w - gap * (cols - 1)) / cols;
  const cardH = tiny ? 68 : (portrait ? 78 : 84);
  const totalH = Math.ceil(items.length / cols) * (cardH + gap);
  ui.scrollMax = Math.max(0, totalH - listBox.h);
  ui.scroll = clamp(ui.scroll, 0, ui.scrollMax);

  ctx.save();
  ctx.beginPath();
  ctx.rect(listBox.x - 4, listBox.y - 2, listBox.w + 8, listBox.h + 4);
  ctx.clip();
  setHitClip(listBox.x - 4, listBox.y - 2, listBox.w + 8, listBox.h + 4);
  items.forEach((id, i) => {
    const d = P25_REFITS[id] || {};
    const col = i % cols, row = Math.floor(i / cols);
    const x = listBox.x + col * (cardW + gap);
    const y = listBox.y + row * (cardH + gap) - ui.scroll;
    if (y > listBox.y + listBox.h + 10 || y + cardH < listBox.y - 10) return;
    const un = refitUnlocked(menu, id);
    const unlocked = !!(un && un.ok);
    const equipped = eqIds.includes(id);
    const slotOk = refitSlotOk(d, shipId);
    const comp = menu.images && menu.images.get ? menu.images.get(d.icon) : null;
    // 行底色：极轻，无厚框；已装左侧亮线
    ctx.save();
    ctx.fillStyle = equipped ? rgba(C.tideHi, 0.72) : rgba(C.ink, 0.5);
    ctx.fillRect(x, y, cardW, cardH);
    ctx.fillStyle = equipped ? C.brassHi : (unlocked ? (slotOk ? rgba(C.brass, 0.65) : rgba(C.wave, 0.55)) : rgba(C.bone, 0.16));
    ctx.fillRect(x, y + 4, 2.5, cardH - 8);
    // 图标
    const isz = Math.min(cardH - 16, tiny ? 44 : 50);
    const ix = x + 10, iy = y + (cardH - isz) / 2;
    if (comp) containDraw(ctx, comp, ix, iy, isz, isz, { alpha: unlocked ? 1 : 0.36 });
    else drawGlyphBadge(ctx, (d.name || '装').slice(0, 1), ix + isz / 2, iy + isz / 2, isz * 0.42, { size: isz * 0.4 });
    const tx = ix + isz + 10;
    const tw = x + cardW - tx - 8;
    // 名称 + 槽位标签
    setFont(ctx, tiny ? 13 : (portrait ? 14.5 : 15), { weight: 600 });
    ctx.fillStyle = unlocked ? C.bone : rgba(C.bone, 0.44);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    const nameW = Math.min(ctx.measureText(d.name || id).width, tw - 76);
    ctx.fillText(fitText(ctx, d.name || id, tw - 76), tx, y + (tiny ? 21 : 24));
    const sTag = slotLabel(d, shipName, shipId);
    setFont(ctx, 9.5, { weight: 600 });
    const stw = ctx.measureText(sTag).width + 12;
    const stX = tx + tw - stw;
    ctx.fillStyle = slotOk ? rgba(C.brass, 0.2) : rgba(C.bone, 0.1);
    rr(ctx, stX, y + (tiny ? 9 : 11), stw, 17, 3); ctx.fill();
    ctx.fillStyle = slotOk ? C.brassHi : rgba(C.bone, 0.5);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(sTag, stX + stw / 2, y + (tiny ? 18 : 20));
    // 说明：短句 + 解锁/装备状态
    setFont(ctx, tiny ? 10.5 : (portrait ? 11.5 : 12), { weight: 400 });
    ctx.fillStyle = unlocked ? rgba(C.bone, 0.76) : rgba(C.bone, 0.42);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    const desc = unlocked ? (d.desc || d.short || '') : `未解锁 · ${un ? un.text : ''}`;
    const lineY = y + (tiny ? 39 : 44);
    const lines = wrapLines(ctx, desc, tw, tiny ? 1 : 2);
    lines.forEach((ln, k) => ctx.fillText(ln, tx, lineY + k * (tiny ? 15 : 17)));
    // 已装标记
    if (equipped) {
      setFont(ctx, 9.5, { weight: 600 });
      ctx.fillStyle = C.brassHi;
      ctx.textAlign = 'right'; ctx.textBaseline = 'alphabetic';
      ctx.fillText('已装', x + cardW - 8, y + cardH - 8);
    }
    ctx.restore();
    hit('refit-item', x, y, cardW, cardH, { id, unlocked, slotOk });
  });
  clearHitClip();
  ctx.restore();
  drawScrollHint(ctx, listBox.x, listBox.y, listBox.w, true, ui.scrollMax);
}

function drawDockUpgrade(ctx, menu, env) {
  const { pad, contentTop, contentBottom, w, h, portrait, tiny, ship } = env;
  const upgrades = (CONFIG.meta && CONFIG.meta.upgrades) || {};
  const keys = Object.keys(upgrades).filter((id) => !/unlock/i.test(id) && upgrades[id] && typeof upgrades[id] === 'object');
  const relicN = menu.meta ? (menu.meta.relics || 0) : 0;
  let hero, listBox;
  if (portrait) {
    const topH = 104;
    hero = { x: pad, y: contentTop, w: w - pad * 2, h: topH };
    listBox = { x: pad, y: contentTop + topH + 6, w: w - pad * 2, h: contentBottom - (contentTop + topH + 6) };
  } else {
    const heroW = clamp(w * 0.34, 260, 420);
    hero = { x: pad, y: contentTop + 2, w: heroW, h: contentBottom - contentTop - 4 };
    listBox = { x: pad + heroW + (tiny ? 16 : 28), y: contentTop + 2, w: w - pad - (pad + heroW + (tiny ? 16 : 28)), h: contentBottom - contentTop - 4 };
  }
  // 左：船 + 遗物点数
  const sb = portrait ? { x: hero.x + 4, y: hero.y, w: 100, h: hero.h - 4 } : { x: hero.x + 10, y: hero.y + 12, w: hero.w - 20, h: Math.min(220, hero.h * 0.46) };
  drawShip(menu, ctx, ship, menu._shipStage ? menu._shipStage() : 1, sb, {});
  if (portrait) {
    text(ctx, ship.name || '帆船', hero.x + 114, hero.y + 26, 20, C.bone, { family: 'display', weight: 700 });
    text(ctx, `遗物 ${relicN}`, hero.x + 114, hero.y + 50, 16, C.brassHi, { family: 'data', weight: 600 });
    text(ctx, '提升船体与航速，全船共享', hero.x + 114, hero.y + 72, 10.5, rgba(C.bone, 0.5), { maxW: hero.w - 118 });
  } else {
    const nx = hero.x + 2, ny = sb.y + sb.h + (tiny ? 10 : 22);
    text(ctx, ship.name || '帆船', nx, ny + 22, tiny ? 22 : 28, C.bone, { family: 'display', weight: 700 });
    text(ctx, `遗物  ${relicN}`, nx, ny + (tiny ? 50 : 62), tiny ? 20 : 26, C.brassHi, { family: 'data', weight: 600 });
    text(ctx, '船坞改造点数 · 强化后对所有船型生效', nx, ny + (tiny ? 70 : 86), tiny ? 10 : 11.5, rgba(C.bone, 0.52), { maxW: hero.w - 8 });
  }

  // 右：改造项
  const cols = (!portrait && listBox.w >= 560) ? 2 : 1;
  const gap = 8;
  const cardW = (listBox.w - gap * (cols - 1)) / cols;
  const cardH = tiny ? 84 : (portrait ? 92 : 104);
  const totalH = Math.ceil(keys.length / cols) * (cardH + gap);
  ui.scrollMax = Math.max(0, totalH - listBox.h);
  ui.scroll = clamp(ui.scroll, 0, ui.scrollMax);
  ctx.save();
  ctx.beginPath(); ctx.rect(listBox.x - 4, listBox.y - 2, listBox.w + 8, listBox.h + 4); ctx.clip();
  setHitClip(listBox.x - 4, listBox.y - 2, listBox.w + 8, listBox.h + 4);
  keys.forEach((id, i) => {
    const def = upgrades[id] || {};
    const lv = menu.meta && menu.meta.level ? menu.meta.level(id) : 0;
    const maxLv = def.max || 5;
    const cost = menu.meta && menu.meta.cost ? menu.meta.cost(id) : (def.cost || 0);
    const isMax = lv >= maxLv;
    const can = !isMax && relicN >= cost;
    const col = i % cols, row = Math.floor(i / cols);
    const x = listBox.x + col * (cardW + gap);
    const y = listBox.y + row * (cardH + gap) - ui.scroll;
    if (y > listBox.y + listBox.h + 10 || y + cardH < listBox.y - 10) return;
    ctx.fillStyle = rgba(C.ink, 0.5);
    ctx.fillRect(x, y, cardW, cardH);
    ctx.fillStyle = rgba(C.brass, 0.55);
    ctx.fillRect(x, y + 6, 2.5, cardH - 12);
    const tx = x + 14, tw = cardW - 28;
    text(ctx, def.name || id, tx, y + (tiny ? 24 : 28), tiny ? 14 : 16, C.bone, { weight: 600, maxW: tw - 96 });
    // 等级点
    for (let k = 0; k < maxLv; k++) {
      const dx = x + cardW - 12 - (maxLv - 1 - k) * 8;
      ctx.fillStyle = k < lv ? C.brassHi : rgba(C.bone, 0.18);
      ctx.beginPath(); ctx.arc(dx, y + (tiny ? 19 : 22), 2.6, 0, Math.PI * 2); ctx.fill();
    }
    // 效果（按等级显示当前累计值与下一级预览）
    const per = def.per != null ? def.per : 0;
    const hasPer = def.per != null;
    const fmtVal = (v) => (per < 1 ? `+${Math.round(v * 100)}%` : `+${v}`);
    const unit = id === 'hull' ? '船体' : id === 'sail' ? '航速' : id === 'lookout' ? '视野' : id === 'powder' ? '舷炮伤害' : '';
    const mainTxt = hasPer
      ? `${unit} 每级 ${fmtVal(per)} · 当前 ${fmtVal(per * lv)} · Lv${lv}/${maxLv}`
      : `${def.desc || '永久强化'} · Lv${lv}/${maxLv}`;
    setFont(ctx, tiny ? 10.5 : 12, { weight: 400 });
    ctx.fillStyle = rgba(C.bone, 0.72);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(fitText(ctx, mainTxt, tw), tx, y + (tiny ? 43 : 50));
    // 按钮
    const bh = tiny ? 30 : 34, bw = Math.min(120, tw * 0.42);
    const br = { x: x + cardW - bw - 10, y: y + cardH - bh - 8, w: bw, h: bh };
    const label = isMax ? '已满级' : (can ? `强化 · ${cost}` : `遗物不足 · ${cost}`);
    ghostBtn(ctx, br, label, { id: 'upgrade-buy', disabled: !can, active: can, size: tiny ? 11 : 12, radius: 5 });
    hit('upgrade-buy', br.x, br.y, br.w, br.h, { id, can });
    // 下一级预览
    if (!tiny) {
      const nextTxt = isMax
        ? '已满级 · 对所有船型生效'
        : (hasPer ? `下一级 · Lv${lv + 1} 后${unit} ${fmtVal(per * (lv + 1))}` : `下一级 · ${def.desc || '继续强化'}`);
      text(ctx, nextTxt, tx, y + cardH - 17, 10.5, rgba(C.bone, 0.44), { maxW: tw - bw - 10 });
    }
  });
  clearHitClip();
  ctx.restore();
  drawScrollHint(ctx, listBox.x, listBox.y, listBox.w, true, ui.scrollMax);
}
// ───────────────────────── 图鉴整页 ─────────────────────────
function codexCategories(menu) {
  const arc = arcData(menu);
  const seenAll = !!arc.seenAll;
  const roster = getRoster(menu);
  const cats = [];
  // 武器
  cats.push({
    id: 'weapons', label: '武器',
    rows: (WEAPON_ORDER || []).map((id) => {
      const w = (CONFIG.weapons && CONFIG.weapons[id]) || {};
      const name = w.name || id;
      return {
        id, name, icon: id, glyph: name.slice(0, 1), tag: '武器',
        rule: WEAPON_DESC[id] || WEAPON_LORE_SHORT[id] || w.desc || w.rule || '',
        detail: WEAPON_LORE[id] || WEAPON_DESC[id] || w.lore || '',
        unlocked: seenAll || arcHas(menu, 'weapons', id), unlockText: '在航程中遇到并拾取',
      };
    }),
  });
  // 被动
  cats.push({
    id: 'passive', label: '被动',
    rows: (PASSIVE_ORDER || []).map((id) => {
      const w = (CONFIG.weapons && CONFIG.weapons[id]) || {};
      const name = w.name || id;
      return {
        id, name, icon: id, glyph: name.slice(0, 1), tag: '被动',
        rule: PASSIVE_RULE[id] || w.desc || w.rule || '',
        detail: PASSIVE_LORE[id] || w.lore || PASSIVE_RULE[id] || '',
        unlocked: seenAll || arcHas(menu, 'weapons', id), unlockText: '在航程中遇到并拾取',
      };
    }),
  });
  // 道具
  cats.push({
    id: 'items', label: '道具',
    rows: (ITEM_ORDER || []).map((id) => {
      const w = (CONFIG.weapons && CONFIG.weapons[id]) || {};
      const name = ITEM_NAMES[id] || w.name || id;
      return {
        id, name, icon: id, glyph: name.slice(0, 1), tag: '道具',
        rule: ITEM_RULE[id] || w.desc || w.rule || '',
        detail: ITEM_LORE[id] || w.lore || ITEM_RULE[id] || '',
        unlocked: seenAll || arcHas(menu, 'items', id), unlockText: '在航程中遇到并拾取',
      };
    }),
  });
  // 进化
  cats.push({
    id: 'evolutions', label: '进化',
    rows: (EVOLUTIONS || []).map((e, i) => {
      const name = e.name || `进化${i + 1}`;
      const base = (CONFIG.weapons && CONFIG.weapons[e.weapon] && CONFIG.weapons[e.weapon].name) || e.weapon || '';
      return {
        id: e.name || `evo_${i}`, name, icon: e.icon || `evo_${e.weapon || i}`, glyph: name.slice(0, 1), tag: '进化',
        rule: e.desc || e.synergy || `由 ${base} 进化而来`,
        detail: e.lore || e.desc || e.synergy || '',
        unlocked: seenAll || arcHas(menu, 'evolutions', name), unlockText: '凑齐主武器与对应被动后进化',
        extra: base ? `主武器  ·  ${base}` : '',
      };
    }),
  });
  // 生态
  cats.push({
    id: 'fish', label: '生态',
    rows: (FISH_ORDER || []).map((id) => {
      const f = (FISH && FISH[id]) || {};
      const name = f.name || id;
      return {
        id, name, icon: f.img || id, glyph: name.slice(0, 1), tag: '海生物',
        rule: f.tip || f.role || f.desc || '',
        detail: f.bio || f.lore || f.desc || f.tip || '',
        unlocked: seenAll || arcHas(menu, 'fish', id), unlockText: '在航程中击杀一次',
      };
    }),
  });
  // 海图
  cats.push({
    id: 'maps', label: '海图',
    rows: (MAP_ORDER || []).map((id) => {
      const m = (MAPS && MAPS[id]) || {};
      const name = m.name || id;
      const imgKey = m.img || (MAP_IMG[id] && MAP_IMG[id][0]);
      return {
        id, name, icon: imgKey, glyph: name.slice(0, 1), tag: '海图',
        rule: m.mechanic || m.hint || m.desc || '',
        detail: [m.mechanic, m.bio, m.hint].filter(Boolean).join('\n\n'),
        unlocked: seenAll || arcHas(menu, 'maps', id), unlockText: '驶入并记录这张海图',
      };
    }),
  });
  // 海王
  cats.push({
    id: 'bosses', label: '海王',
    rows: (BOSS_ORDER || []).map((id) => {
      const b = (BOSS && BOSS[id]) || {};
      const name = b.name || id;
      return {
        id, name, icon: b.img, glyph: name.slice(0, 1), tag: '海王',
        rule: b.desc || b.rule || b.hint || '',
        detail: b.bio || b.lore || b.hint || '',
        unlocked: seenAll || arcHas(menu, 'bosses', id), unlockText: b.hint || '在对应海图撑到终局并斩杀',
      };
    }),
  });
  // 契约
  cats.push({
    id: 'contracts', label: '契约',
    rows: (CONTRACT_ORDER || []).map((id) => {
      const c = (CONTRACTS && CONTRACTS[id]) || {};
      const name = c.name || id;
      const cdx = c.codex || {};
      return {
        id, name, glyph: '契', tag: '契约',
        rule: c.rule || c.short || cdx.rule || '',
        detail: [c.cost, c.benefit, cdx.bio || cdx.text || c.lore || ''].filter(Boolean).join('\n\n'),
        unlocked: true, preview: true, unlockText: '航程中可接受或拒绝',
      };
    }),
  });
  // 舰装
  cats.push({
    id: 'refits', label: '舰装',
    rows: (P25_REFIT_ORDER || []).map((id) => {
      const d = P25_REFITS[id] || {};
      const un = refitUnlocked(menu, id);
      const shipId = d.slot !== 'general' && d.slot !== 'sail' && d.slot !== 'ram' && d.slot !== 'lantern' ? d.slot : (d.slot === 'sail' ? 'sail' : d.slot === 'ram' ? 'ram' : d.slot === 'lantern' ? 'lantern' : '');
      return {
        id, name: d.name || id, icon: d.icon, glyph: (d.name || id).slice(0, 1), tag: slotLabel(d, '', shipId),
        rule: d.desc || d.short || '',
        detail: [d.desc, d.lore].filter(Boolean).join('\n\n'),
        unlocked: !!(un && un.ok), unlockText: (un && un.text) || '完成航程解锁',
        refitId: id,
      };
    }),
  });
  // 船型
  cats.push({
    id: 'ships', label: '船型',
    rows: roster.map((s) => {
      const un = menu._shipUnlockInfo ? menu._shipUnlockInfo(s) : { unlocked: !!s.owned, condition: '完成航程解锁' };
      return {
        id: s.id, name: s.name || s.id, ship: s, glyph: (s.name || '船').slice(0, 1), tag: menu._shipInUse && menu._shipInUse(s) ? '在用' : '船型',
        rule: s.feature || s.desc || '',
        detail: [s.feature, s.desc, s.lore].filter(Boolean).join('\n\n'),
        unlocked: !!s.owned, unlockText: un.condition || s.unlock || '完成航程解锁',
      };
    }),
  });
  // 成就
  cats.push({
    id: 'achievements', label: '成就',
    rows: (ACHIEVEMENTS || []).map((a) => ({
      id: a.id, name: a.name || a.id, icon: a.img, glyph: (a.name || '勋').slice(0, 1), tag: '成就',
      rule: a.desc || '', detail: [a.desc, a.hint ? `达成提示：${a.hint}` : ''].filter(Boolean).join('\n\n'),
      unlocked: hasAch(menu, a.id), unlockText: a.hint || a.desc || '完成对应航程目标',
    })),
  });
  return cats;
}

function drawCodex(menu, ctx) {
  const w = menu.w, h = menu.h;
  const portrait = w < h * 1.05;
  const tiny = h < 500 && !portrait;
  const pad = portrait ? 14 : (tiny ? 18 : 26);
  const cats = codexCategories(menu);
  if (ui.codexTab >= cats.length) ui.codexTab = 0;
  const cat = cats[ui.codexTab] || { label: '', rows: [] };
  const got = cat.rows.filter((r) => r.unlocked).length;
  const hdr = drawPageHeader(ctx, menu, '航海图鉴', `${cat.label}  ·  已收录 ${got} / ${cat.rows.length}  ·  共 ${cats.length} 卷`, { pad, rightReserve: 90 });
  const contentTop = hdr.top + 6;
  const contentBottom = h - pad;

  // 页签分页条（箭头切换分卷）
  const perPage = portrait ? (w < 380 ? 3 : 3) : (tiny ? 4 : (w < 980 ? 4 : 5));
  const tabsH = 44;
  const tabsX = pad + 48, tabsW = w - pad * 2 - 96;
  const totalTabPages = Math.max(1, Math.ceil(cats.length / perPage));
  const ab = { x: pad, y: contentTop, w: 44, h: tabsH };
  // 找到当前 tab 所在页，确保可见
  let tabPage = Math.floor(ui.codexTab / perPage);
  const shownTabs = cats.slice(tabPage * perPage, tabPage * perPage + perPage).map((c, i) => ({ id: String(ui.codexTab - (ui.codexTab % perPage) + i), label: c.label, count: c.rows.length }));
  // 若当前页索引导致空，修正
  if (ui.codexTab >= cats.length) ui.codexTab = cats.length - 1;
  drawTabs(ctx, cats.slice(tabPage * perPage, tabPage * perPage + perPage).map((c, i) => ({ id: String(tabPage * perPage + i), label: c.label, count: c.rows.length })), { x: tabsX, y: contentTop, w: tabsW, h: tabsH }, String(ui.codexTab), { size: tiny ? 11 : (portrait ? 12.5 : 14), gap: 4 });
  // 两侧箭头
  ctx.save();
  ctx.fillStyle = rgba(C.ink, 0.44);
  rr(ctx, ab.x, ab.y, 44, 44, 6); ctx.fill();
  drawArrow(ctx, ab.x + 22, ab.y + 22, 'left', 12, tabsW > 0 ? C.bone : C.bone);
  const rb = { x: w - pad - 44, y: contentTop, w: 44, h: 44 };
  rr(ctx, rb.x, rb.y, 44, 44, 6); ctx.fill();
  drawArrow(ctx, rb.x + 22, rb.y + 22, 'right', 12, C.bone);
  ctx.restore();
  hit('codex-tabpage', ab.x, ab.y, ab.w, ab.h, { dir: -1, total: totalTabPages });
  hit('codex-tabpage', rb.x, rb.y, rb.w, rb.h, { dir: 1, total: totalTabPages });
  text(ctx, `${tabPage + 1}/${totalTabPages}`, w - pad + 27, contentTop + 42, 9, rgba(C.bone, 0.4), { align: 'right', family: 'data' });

  const listTop = contentTop + tabsH + 10;
  const listBox = { x: pad, y: listTop, w: w - pad * 2, h: Math.max(80, contentBottom - listTop) };

  // 列表
  const cols = (!portrait && listBox.w >= 620) ? 2 : 1;
  const gap = tiny ? 6 : 8;
  const cardW = (listBox.w - gap * (cols - 1)) / cols;
  const cardH = tiny ? 62 : (portrait ? 74 : 82);
  const totalH = Math.ceil(cat.rows.length / cols) * (cardH + gap);
  ui.scrollMax = Math.max(0, totalH - listBox.h);
  ui.scroll = clamp(ui.scroll, 0, ui.scrollMax);

  ctx.save();
  ctx.beginPath(); ctx.rect(listBox.x - 4, listBox.y - 2, listBox.w + 8, listBox.h + 4); ctx.clip();
  setHitClip(listBox.x - 4, listBox.y - 2, listBox.w + 8, listBox.h + 4);
  cat.rows.forEach((row, i) => {
    const col = i % cols, rrow = Math.floor(i / cols);
    const x = listBox.x + col * (cardW + gap);
    const y = listBox.y + rrow * (cardH + gap) - ui.scroll;
    if (y > listBox.y + listBox.h + 8 || y + cardH < listBox.y - 8) return;
    const showDim = !row.unlocked && !row.preview;
    ctx.save();
    ctx.fillStyle = rgba(C.ink, row.unlocked ? 0.52 : 0.34);
    ctx.fillRect(x, y, cardW, cardH);
    ctx.fillStyle = row.unlocked ? rgba(C.brass, 0.7) : rgba(C.bone, 0.15);
    ctx.fillRect(x, y + 5, 2.5, cardH - 10);
    // 图标
    const isz = tiny ? 44 : (portrait ? 50 : 56);
    const ix = x + 10, iy = y + (cardH - isz) / 2;
    let drew = false;
    if (row.ship) {
      drawShip(menu, ctx, row.ship, 1, { x: ix, y: iy, w: isz, h: isz }, { alpha: row.unlocked ? 0.96 : 0.42, locked: !row.unlocked });
      drew = true;
    } else if (row.icon && menu.images && menu.images.get) {
      const im = menu.images.get(row.icon) || menu.images.get(`icon_${row.icon}`);
      if (im) { containDraw(ctx, im, ix, iy, isz, isz, { alpha: showDim ? 0.42 : 1 }); drew = true; }
    }
    if (!drew) drawGlyphBadge(ctx, row.glyph || (row.name || '?').slice(0, 1), ix + isz / 2, iy + isz / 2, isz * 0.42, { size: isz * 0.4, color: row.unlocked ? C.brass : C.boneFaint, textColor: row.unlocked ? C.bone : rgba(C.bone, 0.5) });
    // 文本
    const tx = ix + isz + 10, tw = x + cardW - tx - 8;
    setFont(ctx, tiny ? 13 : (portrait ? 15 : 16), { weight: 600 });
    ctx.fillStyle = row.unlocked ? C.bone : rgba(C.bone, 0.5);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(fitText(ctx, row.name, tw - 58), tx, y + (tiny ? 21 : 24));
    // 标签（已收录/未解锁/类型）
    const tagTxt = row.unlocked ? (row.tag || '已收录') : (row.preview ? (row.tag || '预览') : '未解锁');
    setFont(ctx, 9, { weight: 600 });
    const tgw = ctx.measureText(tagTxt).width + 12;
    ctx.fillStyle = row.unlocked ? rgba(C.brass, 0.18) : rgba(C.bone, 0.08);
    rr(ctx, x + cardW - 8 - tgw, y + (tiny ? 9 : 11), tgw, 17, 3); ctx.fill();
    ctx.fillStyle = row.unlocked ? C.brassHi : rgba(C.bone, 0.46);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(tagTxt, x + cardW - 8 - tgw / 2, y + (tiny ? 18 : 20));
    // 规则一行/两行
    setFont(ctx, tiny ? 10.5 : (portrait ? 11.5 : 12), { weight: 400 });
    ctx.fillStyle = row.unlocked || row.preview ? rgba(C.bone, 0.7) : rgba(C.bone, 0.36);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    const rule = row.rule || (row.unlocked ? '' : row.unlockText || '');
    const lines = wrapLines(ctx, rule, tw, tiny ? 1 : 2);
    lines.forEach((ln, k) => ctx.fillText(ln, tx, y + (tiny ? 40 : 45) + k * (tiny ? 15 : 17)));
    if (!row.unlocked && row.unlockText && !tiny && cardH >= 82) {
      setFont(ctx, 9.5, { weight: 400 });
      ctx.fillStyle = rgba(C.bone, 0.34);
      ctx.fillText(fitText(ctx, `解锁 · ${row.unlockText}`, tw), tx, y + cardH - 8);
    }
    ctx.restore();
    hit('codex-row', x, y, cardW, cardH, { catIndex: ui.codexTab, rowIndex: i });
  });
  clearHitClip();
  ctx.restore();
  drawScrollHint(ctx, listBox.x, listBox.y, listBox.w, true, ui.scrollMax);
}

function openCodexDetail(menu, catIndex, rowIndex) {
  const cats = codexCategories(menu);
  const cat = cats[catIndex];
  const row = cat && cat.rows[rowIndex];
  if (!cat || !row) return;
  ui.detail = { kind: 'codex', row, catLabel: cat.label, menu };
  ui.stack.push({ page: 'codex', scroll: ui.scroll });
  ui.page = 'codexDetail';
  ui.scroll = 0;
  ui.detailScroll = 0;
  ui.trans = { dir: 1, t: 0, dur: 0.18 };
  menu._lastSfx = 'ui_btn';
}

function drawDetailHeader(ctx, menu, title, sub, pad) {
  const w = menu.w;
  const compact = w < 520;
  const top = compact ? 10 : 18;
  const br = { x: pad, y: top + 4, w: 44, h: 44 };
  ctx.save();
  ctx.fillStyle = rgba(C.ink, 0.36);
  rr(ctx, br.x, br.y, 44, 44, 22); ctx.fill();
  drawArrow(ctx, br.x + 22, br.y + 22, 'left', 14, C.bone);
  ctx.restore();
  hit('back', br.x, br.y, 44, 44, null);
  text(ctx, title, pad + 56, top + (compact ? 24 : 28), compact ? 18 : 22, C.bone, { family: 'display', weight: 700, maxW: w - pad * 2 - 60 });
  if (sub) text(ctx, sub, pad + 56, top + (compact ? 44 : 50), 11, rgba(C.bone, 0.54), { weight: 500, maxW: w - pad * 2 - 60 });
  const y = top + (compact ? 62 : 68);
  ctx.fillStyle = rgba(C.brass, 0.34);
  ctx.fillRect(pad, y, w - pad * 2, 1);
  return y + 8;
}

function drawCodexDetail(menu, ctx) {
  const w = menu.w, h = menu.h;
  const portrait = w < h * 1.05;
  const tiny = h < 500 && !portrait;
  const pad = portrait ? 14 : (tiny ? 18 : 26);
  const d = ui.detail;
  if (!d || !d.row) { back(menu); return; }
  const row = d.row;
  const top = drawDetailHeader(ctx, menu, row.name || '图鉴', `${d.catLabel || ''}  ·  ${row.unlocked ? '已收录' : '未解锁'}`, pad);
  const bottom = h - pad;
  const content = { x: pad, y: top, w: w - pad * 2, h: Math.max(80, bottom - top) };

  if (portrait) {
    const heroH = tiny ? 180 : 146;
    // 图标居中上
    const isz = Math.min(106, heroH);
    const ix = content.x + content.w / 2 - isz / 2, iy = content.y + 2;
    let drew = false;
    if (row.ship) { drawShip(menu, ctx, row.ship, 1, { x: content.x + content.w / 2 - 130, y: iy, w: 260, h: isz }, { alpha: row.unlocked ? 1 : 0.5, locked: !row.unlocked }); drew = true; }
    else if (row.icon && menu.images && menu.images.get) {
      const im = menu.images.get(row.icon) || menu.images.get(`icon_${row.icon}`);
      if (im) { containDraw(ctx, im, ix, iy, isz, isz, { alpha: row.unlocked ? 1 : 0.45 }); drew = true; }
    }
    if (!drew) drawGlyphBadge(ctx, row.glyph || (row.name || '?').slice(0, 1), content.x + content.w / 2, iy + isz / 2, isz * 0.36, { size: isz * 0.34, color: row.unlocked ? C.brass : C.boneFaint });
    let y = iy + isz + 14;
    // 正文
    const txtTop = y;
    ctx.save();
    ctx.beginPath(); ctx.rect(content.x - 4, content.y, content.w + 8, content.h); ctx.clip();
    y -= ui.detailScroll;
    // 大标题（在信息页内重复）
    setFont(ctx, 26, { family: 'display', weight: 700 });
    ctx.fillStyle = C.bone; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(fitText(ctx, row.name || '', content.w - 12), content.x + content.w / 2, y + 24);
    y += 42;
    // 类型/状态胶囊
    setFont(ctx, 10.5, { weight: 600, family: 'data' });
    ctx.fillStyle = row.unlocked ? C.brassHi : rgba(C.bone, 0.45);
    ctx.textAlign = 'center';
    ctx.fillText(`${row.tag || ''}  ·  ${row.unlocked ? '已收录' : '未解锁'}`, content.x + content.w / 2, y);
    y += 22;
    // 规则/说明
    if (row.rule) {
      const lines = wrapLines(ctx, row.rule, content.w - 10, 4);
      setFont(ctx, 13.5, { weight: 500 });
      ctx.fillStyle = C.bone; ctx.textAlign = 'center';
      lines.forEach((ln, i) => ctx.fillText(ln, content.x + content.w / 2, y + i * 21));
      y += lines.length * 21 + 12;
    }
    // 详情
    if (row.detail && row.detail !== row.rule) {
      setFont(ctx, 12.5, { weight: 400 });
      ctx.fillStyle = rgba(C.bone, 0.72); ctx.textAlign = 'left';
      const parts = String(row.detail).split('\n');
      for (const p of parts) {
        if (!p.trim()) { y += 8; continue; }
        const lines = wrapLines(ctx, p, content.w - 10, 8);
        lines.forEach((ln) => { ctx.fillText(ln, content.x + 4, y); y += 20; });
        y += 6;
      }
    }
    if (!row.unlocked && row.unlockText) {
      y += 8;
      setFont(ctx, 11.5, { weight: 500 });
      ctx.fillStyle = rgba(C.brassHi, 0.82); ctx.textAlign = 'left';
      ctx.fillText('解锁方式', content.x + 4, y); y += 18;
      setFont(ctx, 12, { weight: 400 });
      ctx.fillStyle = rgba(C.bone, 0.68);
      const lines = wrapLines(ctx, row.unlockText, content.w - 10, 3);
      lines.forEach((ln) => { ctx.fillText(ln, content.x + 4, y); y += 18; });
    }
    ctx.restore();
    const total = Math.max(0, y + ui.detailScroll - txtTop + 20);
    ui.scrollMax = 0; // 详情页使用自身 scroll
    ui._detailMax = Math.max(0, total - (content.y + content.h - txtTop));
    ui.detailScroll = clamp(ui.detailScroll, 0, ui._detailMax);
    // Note: clipping above already applied scroll; re-clamp next frame handled by drag; show hint
    drawScrollHint(ctx, content.x, content.y + isz + 8, content.w, true, ui._detailMax);
  } else {
    // 横屏：左图 + 右文
    const heroW = clamp(w * 0.34, 250, 440);
    const hero = { x: content.x, y: content.y, w: heroW, h: content.h };
    const info = { x: content.x + heroW + (tiny ? 18 : 34), y: content.y, w: content.w - heroW - (tiny ? 18 : 34), h: content.h };
    const glow = ctx.createRadialGradient(hero.x + hero.w * 0.5, hero.y + hero.h * 0.44, 6, hero.x + hero.w * 0.5, hero.y + hero.h * 0.44, hero.w * 0.62);
    glow.addColorStop(0, rgba(C.tideHi, 0.42)); glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow; ctx.fillRect(hero.x, hero.y, hero.w, hero.h);
    const boxW = Math.min(hero.w - 20, tiny ? 210 : 300), boxH = Math.min(hero.h - 20, tiny ? 170 : 270);
    const hx = hero.x + (hero.w - boxW) / 2, hy = hero.y + (hero.h - boxH) / 2;
    let drew = false;
    if (row.ship) { drawShip(menu, ctx, row.ship, 1, { x: hx, y: hy, w: boxW, h: boxH }, { alpha: row.unlocked ? 1 : 0.5, locked: !row.unlocked }); drew = true; }
    else if (row.icon && menu.images && menu.images.get) {
      const im = menu.images.get(row.icon) || menu.images.get(`icon_${row.icon}`);
      if (im) { containDraw(ctx, im, hx, hy, boxW, boxH, { alpha: row.unlocked ? 1 : 0.45 }); drew = true; }
    }
    if (!drew) drawGlyphBadge(ctx, row.glyph || (row.name || '?').slice(0, 1), hero.x + hero.w / 2, hero.y + hero.h / 2, Math.min(hero.w, hero.h) * 0.26, { size: Math.min(hero.w, hero.h) * 0.26, color: row.unlocked ? C.brass : C.boneFaint });
    // 右文
    let y = info.y + (tiny ? 16 : 22);
    setFont(ctx, tiny ? 22 : 30, { family: 'display', weight: 700 });
    ctx.fillStyle = C.bone; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(fitText(ctx, row.name || '', info.w), info.x, y + (tiny ? 20 : 26));
    y += tiny ? 32 : 40;
    setFont(ctx, 10.5, { weight: 600, family: 'data' });
    ctx.fillStyle = row.unlocked ? C.brassHi : rgba(C.bone, 0.45);
    ctx.fillText(`${row.tag || ''}  ·  ${row.unlocked ? '已收录' : '未解锁'}`, info.x, y);
    y += tiny ? 12 : 16;
    ctx.fillStyle = rgba(C.bone, 0.14); ctx.fillRect(info.x, y, info.w, 1);
    y += tiny ? 16 : 22;
    if (row.rule) {
      setFont(ctx, tiny ? 12 : 15, { weight: 500 });
      ctx.fillStyle = C.bone;
      const lines = wrapLines(ctx, row.rule, info.w, tiny ? 3 : 4);
      lines.forEach((ln, i) => ctx.fillText(ln, info.x, y + i * (tiny ? 18 : 24)));
      y += lines.length * (tiny ? 18 : 24) + (tiny ? 6 : 12);
    }
    if (row.detail && row.detail !== row.rule) {
      setFont(ctx, tiny ? 10.5 : 12.5, { weight: 400 });
      ctx.fillStyle = rgba(C.bone, 0.7);
      const maxLines = tiny ? 4 : 7;
      const parts = String(row.detail).split('\n').filter((x) => x.trim());
      let used = 0;
      for (const p of parts) {
        if (used >= maxLines) break;
        const lines = wrapLines(ctx, p, info.w, Math.min(3, maxLines - used));
        lines.forEach((ln) => { ctx.fillText(ln, info.x, y); y += tiny ? 16 : 20; used++; });
        y += tiny ? 2 : 6;
      }
    }
    if (!row.unlocked && row.unlockText) {
      const uy = info.y + info.h - (tiny ? 34 : 42);
      setFont(ctx, 11, { weight: 500 });
      ctx.fillStyle = rgba(C.brassHi, 0.86);
      ctx.fillText(fitText(ctx, `解锁 · ${row.unlockText}`, info.w), info.x, uy);
    }
  }
}

// ───────────────────────── 船长手记整页 ─────────────────────────
function journalCats() {
  const cats = ['全部'];
  for (const j of JOURNAL || []) {
    const c = j.cat || '航行';
    if (!cats.includes(c)) cats.push(c);
  }
  return cats;
}
function drawJournal(menu, ctx) {
  const w = menu.w, h = menu.h;
  const portrait = w < h * 1.05;
  const tiny = h < 500 && !portrait;
  const pad = portrait ? 14 : (tiny ? 18 : 26);
  const arc = arcData(menu);
  const cats = journalCats();
  if (!cats.includes(ui.journalCat)) ui.journalCat = '全部';
  const all = JOURNAL || [];
  const unlockedN = all.filter((j) => arcHas(menu, 'notes', j.id)).length;
  const hdr = drawPageHeader(ctx, menu, '船长手记', `已写下 ${unlockedN} / ${all.length} 条  ·  航程中自动记录`, { pad, rightReserve: 90 });
  const contentTop = hdr.top + 8;
  const contentBottom = h - pad;

  // 分类胶囊（横向可换行排列）
  let cx = pad, cy = contentTop;
  const capH = 34;
  cats.forEach((c) => {
    setFont(ctx, tiny ? 11 : 12, { weight: 500 });
    const tw = ctx.measureText(c).width + 24;
    if (cx + tw > w - pad && cx > pad) { cx = pad; cy += capH + 6; }
    const r = { x: cx, y: cy, w: tw, h: capH };
    const act = ui.journalCat === c;
    ghostBtn(ctx, r, c, { id: 'journal-cat', active: act, size: tiny ? 11 : 12, radius: 17 });
    hit('journal-cat', r.x, r.y, r.w, r.h, { cat: c });
    cx += tw + 6;
  });
  const listTop = cy + capH + 10;
  const listBox = { x: pad, y: listTop, w: w - pad * 2, h: Math.max(80, contentBottom - listTop) };
  const rows = all.filter((j) => ui.journalCat === '全部' || (j.cat || '航行') === ui.journalCat);
  // 阅读型列表：单列
  const cols = 1;
  const rowH = tiny ? 58 : (portrait ? 70 : 76);
  const gap = tiny ? 6 : 8;
  const totalH = rows.length * (rowH + gap);
  ui.scrollMax = Math.max(0, totalH - listBox.h);
  ui.scroll = clamp(ui.scroll, 0, ui.scrollMax);

  ctx.save();
  ctx.beginPath(); ctx.rect(listBox.x - 4, listBox.y - 2, listBox.w + 8, listBox.h + 4); ctx.clip();
  setHitClip(listBox.x - 4, listBox.y - 2, listBox.w + 8, listBox.h + 4);
  rows.forEach((j, i) => {
    const y = listBox.y + i * (rowH + gap) - ui.scroll;
    if (y > listBox.y + listBox.h + 8 || y + rowH < listBox.y - 8) return;
    const unlocked = arcHas(menu, 'notes', j.id);
    const x = listBox.x, rw = listBox.w;
    ctx.save();
    ctx.fillStyle = rgba(C.ink, unlocked ? 0.54 : 0.3);
    ctx.fillRect(x, y, rw, rowH);
    ctx.fillStyle = unlocked ? rgba(C.brass, 0.72) : rgba(C.bone, 0.14);
    ctx.fillRect(x, y + 6, 2.5, rowH - 12);
    // 分类序号 / 标
    const tag = j.cat || '航行';
    setFont(ctx, 9.5, { weight: 600, family: 'data' });
    ctx.fillStyle = unlocked ? rgba(C.brassHi, 0.86) : rgba(C.bone, 0.36);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(tag, x + 12, y + 20);
    // 标题
    setFont(ctx, tiny ? 14 : (portrait ? 16 : 17), { weight: unlocked ? 600 : 500, family: 'display' });
    ctx.fillStyle = unlocked ? C.bone : rgba(C.bone, 0.46);
    ctx.fillText(fitText(ctx, unlocked ? (j.title || '未命名') : '？？？', rw - 56), x + 12 + 40, y + (tiny ? 22 : 25));
    // 正文 / 解锁提示
    setFont(ctx, tiny ? 10.5 : (portrait ? 11.5 : 12.2), { weight: 400 });
    ctx.fillStyle = unlocked ? rgba(C.bone, 0.64) : rgba(C.bone, 0.36);
    const line = unlocked ? (j.text || '') : `未解锁 · ${j.unlock || '继续航行后记录'}`;
    const lines = wrapLines(ctx, line, rw - 28, tiny ? 1 : 2);
    lines.forEach((ln, k) => ctx.fillText(ln, x + 12, y + (tiny ? 42 : 47) + k * (tiny ? 15 : 17)));
    // 箭头
    drawArrow(ctx, x + rw - 20, y + rowH / 2, 'right', 9, unlocked ? rgba(C.brassHi, 0.7) : rgba(C.bone, 0.24));
    ctx.restore();
    hit('journal-row', x, y, rw, rowH, { index: i, id: j.id });
  });
  clearHitClip();
  ctx.restore();
  drawScrollHint(ctx, listBox.x, listBox.y, listBox.w, true, ui.scrollMax);
}

function drawJournalDetail(menu, ctx) {
  const w = menu.w, h = menu.h;
  const portrait = w < h * 1.05;
  const tiny = h < 500 && !portrait;
  const pad = portrait ? 14 : (tiny ? 18 : 26);
  const d = ui.detail;
  if (!d || !d.journal) { back(menu); return; }
  const j = d.journal;
  const unlocked = arcHas(menu, 'notes', j.id);
  const top = drawDetailHeader(ctx, menu, j.title || '手记', `${j.cat || '航行'}  ·  ${unlocked ? '已记录' : '未解锁'}`, pad);
  const content = { x: pad, y: top + 4, w: w - pad * 2, h: h - pad - top - 4 };
  ctx.save();
  ctx.beginPath(); ctx.rect(content.x - 4, content.y, content.w + 8, content.h); ctx.clip();
  let y = content.y + (tiny ? 20 : 34) - ui.detailScroll;
  // 大引号纹样
  if (!tiny) {
    setFont(ctx, 80, { family: 'display', weight: 700 });
    ctx.fillStyle = rgba(C.brass, 0.14);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillText('“', content.x - 4, y + 44);
  }
  setFont(ctx, tiny ? 22 : (portrait ? 28 : 36), { weight: 700, family: 'display' });
  ctx.fillStyle = C.bone; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillText(fitText(ctx, lockedTitle(unlocked, j.title), content.w - 10), content.x + 6, y + (tiny ? 20 : 30));
  y += tiny ? 34 : 50;
  setFont(ctx, 11, { weight: 600, family: 'data' });
  ctx.fillStyle = rgba(C.brassHi, 0.86);
  ctx.fillText((j.cat || '航行').toUpperCase(), content.x + 6, y);
  y += tiny ? 12 : 16;
  ctx.fillStyle = rgba(C.brass, 0.28); ctx.fillRect(content.x + 6, y, Math.min(content.w - 12, 320), 1);
  y += tiny ? 18 : 26;
  if (unlocked) {
    setFont(ctx, tiny ? 13 : (portrait ? 15 : 17), { weight: 400 });
    ctx.fillStyle = rgba(C.bone, 0.86);
    const parts = String(j.text || '').split('\n');
    for (const p of parts) {
      const lines = wrapLines(ctx, p, content.w - 16, 12);
      for (const ln of lines) {
        ctx.fillText(ln, content.x + 6, y);
        y += tiny ? 20 : (portrait ? 29 : 31);
      }
      y += 8;
    }
  } else {
    setFont(ctx, 13, { weight: 400 });
    ctx.fillStyle = rgba(C.bone, 0.5);
    para(ctx, '这条手记还未写下。继续航行，会在对应时刻自动记入。', content.x + 6, y, content.w - 16, 3, 13, rgba(C.bone, 0.5), 20);
    y += 56;
    setFont(ctx, 11, { weight: 600 });
    ctx.fillStyle = rgba(C.brassHi, 0.86);
    ctx.fillText('解锁条件', content.x + 6, y); y += 20;
    setFont(ctx, 13.5, { weight: 500 });
    para(ctx, j.unlock || '继续航行后记录', content.x + 6, y, content.w - 16, 4, 13.5, C.bone, 22);
  }
  ctx.restore();
  ui.detailMax = Math.max(0, y - content.h - content.y + 30);
}
function lockedTitle(unlocked, title) { return unlocked ? (title || '未命名') : '？？？'; }

// ───────────────────────── 备战整页 ─────────────────────────
function drawPrep(menu, ctx) {
  const w = menu.w, h = menu.h;
  const portrait = w < h * 1.05;
  const tiny = h < 500 && !portrait;
  const pad = portrait ? 14 : (tiny ? 18 : 26);
  const roster = getRoster(menu);
  if (!roster.length) { drawPageHeader(ctx, menu, '战前备战'); return; }
  if (ui.prepFocus < 0 || ui.prepFocus >= roster.length) ui.prepFocus = currentShip(menu).idx;
  const ship = roster[ui.prepFocus];
  const stage = menu._shipStage ? menu._shipStage() : 1;
  const mode = currentMode(menu);
  const fromChart = ui.prepFrom === 'chart';
  const region = fromChart ? (REGIONS[ui.chartSel] || {}) : null;
  const sub = fromChart ? `海图  ·  ${region.name || ''}  ·  单人清图` : (portrait ? '船型 · 初始武器 · 点卡片切换' : `船型 · 初始武器 · 当前模式 ${mode.name || '单人清图'}`);
  const hdr = drawPageHeader(ctx, menu, '战前备战', sub, { pad, rightReserve: 96 });
  const contentTop = hdr.top + 6;
  const footH = portrait ? (h < 560 ? 56 : 62) : (tiny ? 48 : 58);
  const contentBottom = h - pad - footH - 8;

  // 模式切换入口（右上）
  const mr = { x: w - pad - 112, y: hdr.top - hdr.h + 18, w: 112, h: 40 };
  if (mr.y < 6) mr.y = 6;
  if (!fromChart) {
    ghostBtn(ctx, mr, `模式 · ${mode.name || '清图'} ›`, { id: 'prep-mode', size: 11.5, radius: 18 });
    hit('prep-mode', mr.x, mr.y, mr.w, mr.h, null);
  }

  let hero, right;
  if (portrait) {
    const heroH = clamp(h * 0.27, 148, 230);
    hero = { x: pad, y: contentTop, w: w - pad * 2, h: heroH };
    right = { x: pad, y: hero.y + hero.h + 6, w: w - pad * 2, h: Math.max(80, contentBottom - (hero.y + hero.h + 6)) };
  } else {
    const heroW = clamp(w * 0.40, 260, 420);
    hero = { x: pad, y: contentTop, w: heroW, h: Math.max(110, contentBottom - contentTop) };
    right = { x: pad + heroW + (tiny ? 14 : 26), y: contentTop, w: w - pad - (pad + heroW + (tiny ? 14 : 26)), h: contentBottom - contentTop };
  }

  // 左侧大船 + 箭头
  ctx.save();
  const glow = ctx.createRadialGradient(hero.x + hero.w * 0.5, hero.y + hero.h * 0.5, 4, hero.x + hero.w * 0.5, hero.y + hero.h * 0.5, Math.max(hero.w, hero.h) * 0.6);
  glow.addColorStop(0, rgba(ship.tint || C.waveHi, 0.2));
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow; ctx.fillRect(hero.x, hero.y, hero.w, hero.h);
  ctx.restore();
  const shipBox = { x: hero.x + 48, y: hero.y + 8, w: hero.w - 96, h: hero.h - (portrait ? 44 : 56) };
  drawShip(menu, ctx, ship, stage, shipBox, { locked: !ship.owned });
  const ay = hero.y + hero.h * 0.48;
  [[-1, hero.x, 'left'], [1, hero.x + hero.w - 44, 'right']].forEach(([dir, ax, d]) => {
    ctx.save();
    ctx.fillStyle = rgba(C.ink, 0.42);
    rr(ctx, ax, ay - 26, 44, 52, 22); ctx.fill();
    drawArrow(ctx, ax + 22, ay, d, 15, C.bone);
    ctx.restore();
    hit('prep-step', ax, ay - 26, 44, 52, { dir });
  });
  const inUse = menu._shipInUse ? menu._shipInUse(ship) : false;
  text(ctx, `船型 ${pad2(ui.prepFocus + 1)} / ${pad2(roster.length)}  ·  ${ship.name || ''}`, hero.x + 2, hero.y + 16, tiny ? 10 : 11, rgba(C.bone, 0.66), { weight: 500, family: 'data' });
  if (!ship.owned) {
    const un = menu._shipUnlockInfo ? menu._shipUnlockInfo(ship) : { condition: '完成航程解锁' };
    text(ctx, `未解锁 · ${un.condition || ''}`, hero.x + 2, hero.y + hero.h - 8, tiny ? 10 : 11, rgba(C.cinnabarHi, 0.88), { weight: 500, maxW: hero.w - 4 });
  } else if (inUse) {
    text(ctx, '当前在用', hero.x + hero.w - 2, hero.y + 16, tiny ? 10 : 11, rgba(C.brassHi, 0.9), { align: 'right', weight: 600 });
  } else {
    const ub = { x: hero.x + hero.w - 86, y: hero.y + hero.h - (portrait ? 34 : 40), w: 86, h: 32 };
    ghostBtn(ctx, ub, '设为在用', { id: 'prep-use', size: 11, radius: 16 });
    hit('prep-use', ub.x, ub.y, ub.w, ub.h, null);
  }

  // 右侧：页签 + 内容
  const tabs = [{ id: 'weapons', label: '初始武器' }, { id: 'voyage', label: '航程配置' }];
  const tabsH = tiny ? 40 : 44;
  drawTabs(ctx, tabs, { x: right.x, y: right.y, w: right.w, h: tabsH }, ui.prepTab, { size: tiny ? 12.5 : (portrait ? 14 : 15) });
  const body = { x: right.x, y: right.y + tabsH + (tiny ? 6 : 10), w: right.w, h: right.h - tabsH - (tiny ? 6 : 10) };

  if (ui.prepTab === 'weapons') {
    const pool = (() => { try { return menu._prepPool() || []; } catch (e) { return []; } })();
    const carried = pool.filter((p) => p.equipped);
    const starterCur = (menu.meta && typeof menu.meta.starterWeapon === 'function')
      ? menu.meta.starterWeapon() : 'broadside';
    const starterPick = pool.find((p) => p.id === starterCur) || carried[0] || null;
    const cols = (!portrait && body.w >= 520) ? 2 : (portrait && body.w >= 360 && !tiny ? 2 : (tiny && body.w >= 520 ? 2 : (portrait ? 2 : 2)));
    const useCols = (!portrait && body.w >= 440) || (portrait && body.w >= 360) ? 2 : 1;
    const perPage = (() => {
      const pageRowH = tiny ? 62 : (portrait ? 76 : 88);
      const rowsFit = Math.max(2, Math.floor((body.h - 44) / (pageRowH + 6)));
      return Math.min(6, rowsFit * useCols);
    })();
    const pages = Math.max(1, Math.ceil(pool.length / perPage));
    if (ui.prepPage >= pages) ui.prepPage = 0;
    // 工具行：已选 x/2 + 页码
    const stHead = `初始武器 · ${starterPick ? starterPick.name : '舷侧火炮'} · 点选切换`;
    text(ctx, fitText(ctx, stHead, body.w - 160), body.x, body.y + 13, tiny ? 10.5 : 12, rgba(C.brassHi, 0.92), { weight: 600 });
    const pgW = 32, pgH = 32;
    const pgR = { x: body.x + body.w - 74, y: body.y - 4, w: pgW, h: pgH };
    const pgL = { x: body.x + body.w - 74 - 78, y: body.y - 4, w: pgW, h: pgH };
    ctx.save();
    [pgL, pgR].forEach((r, i) => {
      ctx.fillStyle = rgba(C.ink, 0.42); rr(ctx, r.x, r.y, r.w, r.h, 5); ctx.fill();
      drawArrow(ctx, r.x + r.w / 2, r.y + r.h / 2, i === 0 ? 'left' : 'right', 9, rgba(C.bone, 0.78));
    });
    ctx.restore();
    hit('prep-page', pgL.x, pgL.y, pgL.w, pgL.h, { dir: -1, pages });
    hit('prep-page', pgR.x, pgR.y, pgR.w, pgR.h, { dir: 1, pages });
    text(ctx, `${ui.prepPage + 1} / ${pages}`, body.x + body.w - 82, body.y + 17, tiny ? 10 : 11, rgba(C.bone, 0.54), { align: 'right', family: 'data' });
    const gridTop = body.y + 28;
    const gridH = Math.max(60, body.h - 30);
    const gap = tiny ? 6 : 8;
    const cw = (body.w - gap * (useCols - 1)) / useCols;
    const ch = (gridH - gap * Math.max(0, Math.ceil(perPage / useCols) - 1)) / Math.max(1, Math.ceil(perPage / useCols));
    const list = pool.slice(ui.prepPage * perPage, ui.prepPage * perPage + perPage);
    list.forEach((p, i) => {
      const col = i % useCols, row = Math.floor(i / useCols);
      const x = body.x + col * (cw + gap), y = gridTop + row * (ch + gap);
      const active = !!p.equipped;
      const locked = p.unlocked === false;
      ctx.save();
      ctx.fillStyle = active ? rgba(C.tideHi, 0.84) : rgba(C.ink, locked ? 0.3 : 0.46);
      ctx.fillRect(x, y, cw, ch);
      ctx.fillStyle = active ? C.brassHi : (locked ? rgba(C.bone, 0.15) : rgba(C.brass, 0.55));
      ctx.fillRect(x, y + 5, 2.5, ch - 10);
      const isz = Math.min(ch - 16, tiny ? 40 : 46);
      const ix = x + 10, iy = y + (ch - isz) / 2;
      const wid = p.id || p.kind || '';
      let drew = false;
      const im = menu.images && menu.images.get ? (menu.images.get(wid) || menu.images.get(`icon_${wid}`)) : null;
      if (im) { containDraw(ctx, im, ix, iy, isz, isz, { alpha: locked ? 0.4 : 1 }); drew = true; }
      if (!drew) drawGlyphBadge(ctx, (p.name || wid || '武').slice(0, 1), ix + isz / 2, iy + isz / 2, isz * 0.42, { color: active ? C.brassHi : C.brass, textColor: active ? C.white : rgba(C.bone, 0.86), size: isz * 0.4 });
      const tx = ix + isz + 10, tw = x + cw - tx - 8;
      setFont(ctx, tiny ? 12.5 : (portrait ? 14 : 15), { weight: 600 });
      ctx.fillStyle = locked ? rgba(C.bone, 0.44) : C.bone;
      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      ctx.fillText(fitText(ctx, p.name || wid, tw - 40), tx, y + (tiny ? 21 : 23));
      if (active) {
        setFont(ctx, 9.5, { weight: 600 }); ctx.fillStyle = C.brassHi; ctx.textAlign = 'right';
        ctx.fillText('开局自带', x + cw - 8, y + (tiny ? 20 : 22));
      }
      setFont(ctx, tiny ? 10 : (portrait ? 11 : 11.5), { weight: 400 });
      ctx.fillStyle = locked ? rgba(C.bone, 0.36) : rgba(C.bone, 0.66);
      ctx.textAlign = 'left';
      const note = locked ? prepLockText(p, !(w >= 1180 && h >= 680)) : (p.note || p.rule || p.desc || '点击携带 / 卸下');
      const lines = wrapLines(ctx, note, tw, tiny ? 1 : 2);
      lines.forEach((ln, k) => ctx.fillText(ln, tx, y + (tiny ? 39 : 44) + k * 16));
      ctx.restore();
      hit('prep-weapon', x, y, cw, ch, { id: wid, locked, index: pool.indexOf(p) });
    });
    if (!pool.length) text(ctx, '暂无可用初始武器', body.x, body.y + 50, 12, rgba(C.bone, 0.5));
  } else {
    // 航程配置：模式、海图、携带、规则
    let y = body.y + 4;
    const rowH = tiny ? 42 : 50;
    const rows = [];
    if (fromChart) rows.push(['航区', `${region.name || ''}  ·  海王 ${(BOSS[region.boss] || {}).name || ''}`, 'chart']);
    else rows.push(['模式', `${mode.name || '单人清图'}  ·  切换 ›`, 'mode']);
    rows.push(['船型', `${ship.name || ''}${ship.owned ? '' : '（未解锁）'}`, 'ship']);
    rows.push(['初始', (() => { try { const c = menu._prepCarried ? menu._prepCarried() : []; return c.map((x) => `${x.name} Lv${x.lv || 1}`).join('  ·  ') || '舷侧火炮'; } catch (e) { return '舷侧火炮'; } })(), 'weapons']);
    rows.forEach(([k, v, act]) => {
      if (y + rowH > body.y + body.h + 4) return;
      setFont(ctx, 10.5, { weight: 600, family: 'data' });
      ctx.fillStyle = rgba(C.brassHi, 0.82);
      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      ctx.fillText(k, body.x, y + 20);
      setFont(ctx, tiny ? 11.5 : 13, { weight: 500 });
      ctx.fillStyle = C.bone;
      const vv = fitText(ctx, String(v), body.w - 56);
      ctx.fillText(vv, body.x + 56, y + 20);
      ctx.fillStyle = rgba(C.bone, 0.12);
      ctx.fillRect(body.x, y + rowH - 6, body.w, 1);
      if (act) {
        const ar = { x: body.x, y, w: body.w, h: rowH - 4 };
        hit('prep-voyage-row', ar.x, ar.y, ar.w, ar.h, { act });
      }
      y += rowH;
    });
    if (y + 28 < body.y + body.h) {
      setFont(ctx, tiny ? 10.5 : 12, { weight: 400 });
      ctx.fillStyle = rgba(C.bone, 0.52);
      const lines = wrapLines(ctx, '确认后直接进入战斗：选船与初始武器会带入本局，无需再经过弹窗或选卡。', body.w, 2);
      lines.forEach((ln, i) => ctx.fillText(ln, body.x, y + 18 + i * 18));
    }
  }

  // 底部操作区
  const footY = h - pad - footH;
  const backW = portrait ? (w - pad * 2 - 12) * 0.36 : Math.min(128, w * 0.12);
  const goW = portrait ? (w - pad * 2 - 12) * 0.64 : Math.min(280, w * 0.26);
  const br = portrait
    ? { x: pad, y: footY, w: backW, h: footH }
    : { x: w - pad - goW - backW - 10, y: footY, w: backW, h: footH };
  const gr = portrait
    ? { x: pad + backW + 12, y: footY, w: goW, h: footH }
    : { x: w - pad - goW, y: footY, w: goW, h: footH };
  ghostBtn(ctx, br, '返回', { id: 'prep-back', size: portrait ? 15 : 14 });
  hit('prep-back', br.x, br.y, br.w, br.h, null);
  primaryBtn(ctx, gr, fromChart ? `启航 · ${region.name || ''}` : '确认出航', { id: 'prep-go', arrow: true, size: portrait ? 18 : (tiny ? 16 : 19) });
  hit('prep-go', gr.x, gr.y, gr.w, gr.h, null);
}

function launchPrep(menu) {
  const g = gameOf(menu);
  if (!g) return;
  const roster = getRoster(menu);
  const ship = roster[ui.prepFocus];
  if (!ship) return;
  if (!ship.owned || ship.selectable === false) {
    const un = menu._shipUnlockInfo ? menu._shipUnlockInfo(ship) : { condition: '完成航程解锁' };
    setToast(`未解锁 · ${un.condition || ship.unlock || '先取得图纸'}`);
    menu._lastSfx = 'ui_error';
    return;
  }
  // 设为在用
  try {
    menu.shipFocus = ui.prepFocus;
    if (menu._shipUseFocused) menu._shipUseFocused();
  } catch (e) { /* */ }
  try { menu._closeModals && menu._closeModals(); } catch (e) { /* */ }
  ['showPrep', 'showModes', 'showShipyard', 'showCodex', 'showDaily', 'showGoals', 'showBoard', 'showLobby', 'showSettings'].forEach((k) => { menu[k] = false; });
  menu._lastSfx = 'ui_confirm';
  if (ui.prepFrom === 'chart') {
    launchRegion(menu, ui.chartSel);
  } else {
    startDirect(menu);
  }
}

function startDirect(menu) {
  const g = gameOf(menu);
  if (!g) return;
  try {
    // 默认直接清图：清空世界图覆盖，走当前模式（初始为单人清图）
    g._worldRegion = null;
    g._worldStyle = null;
    g._worldTide = 0;
    g._worldQuick = false;
    g._keepWorldForPrep = false;
    g._p26Pick = false;
    menu._normalizeMode && menu._normalizeMode();
    if (menu._closeModals) menu._closeModals();
    menu.showPrep = false;
    menu._lastSfx = 'ui_confirm';
    if (menu.sound && menu.sound.unlock) { try { menu.sound.unlock(); } catch (e) { /* */ } }
    g._p26SkipIntro = true;
    g.startRun();
  } catch (e) {
    setToast('出航失败 · ' + String((e && e.message) || e).slice(0, 24));
  }
}

// ───────────────────────── 模式整页 ─────────────────────────
function drawModes(menu, ctx) {
  const w = menu.w, h = menu.h;
  const portrait = w < h * 1.05;
  const tiny = h < 500 && !portrait;
  const pad = portrait ? 14 : (tiny ? 18 : 26);
  const modes = (menu.modes || []).map((m, i) => ({ m, i })).filter(({ m }) => m && !m.mapEntry);
  const active = currentMode(menu);
  const hdr = drawPageHeader(ctx, menu, '航程模式', `共 ${modes.length} 种航程  ·  已选 ${active.name || '单人清图'}`, { pad, rightReserve: 90 });
  const contentTop = hdr.top + 8;
  const footH = portrait ? 56 : (tiny ? 46 : 54);
  const listBox = { x: pad, y: contentTop, w: w - pad * 2, h: Math.max(80, h - pad - footH - 12 - contentTop) };
  const cols = (!portrait && listBox.w >= 640) ? 2 : 1;
  const gap = tiny ? 7 : 10;
  const cardW = (listBox.w - gap * (cols - 1)) / cols;
  const cardH = tiny ? 84 : (portrait ? 94 : 104);
  const totalH = Math.ceil(modes.length / cols) * (cardH + gap);
  ui.scrollMax = Math.max(0, totalH - listBox.h);
  ui.scroll = clamp(ui.scroll, 0, ui.scrollMax);

  ctx.save();
  ctx.beginPath(); ctx.rect(listBox.x - 4, listBox.y - 2, listBox.w + 8, listBox.h + 4); ctx.clip();
  setHitClip(listBox.x - 4, listBox.y - 2, listBox.w + 8, listBox.h + 4);
  modes.forEach(({ m, i }, k) => {
    const col = k % cols, row = Math.floor(k / cols);
    const x = listBox.x + col * (cardW + gap), y = listBox.y + row * (cardH + gap) - ui.scroll;
    if (y > listBox.y + listBox.h + 8 || y + cardH < listBox.y - 8) return;
    const st = modeState(menu, m);
    const locked = (st && st.unlocked === false) || !!m.locked;
    const isAct = active && active.id === m.id;
    ctx.save();
    ctx.fillStyle = isAct ? rgba(C.tideHi, 0.82) : rgba(C.ink, locked ? 0.32 : 0.5);
    ctx.fillRect(x, y, cardW, cardH);
    ctx.fillStyle = isAct ? C.brassHi : (locked ? rgba(C.bone, 0.16) : rgba(C.brass, 0.6));
    ctx.fillRect(x, y + 6, 2.5, cardH - 12);
    // 徽记
    const icx = x + 34, icy = y + cardH / 2;
    drawGlyphBadge(ctx, (m.name || '模').slice(0, 1), icx, icy, tiny ? 17 : 21, {
      color: isAct ? C.brassHi : C.brass, fillAlpha: isAct ? 0.34 : 0.12,
      textColor: locked ? rgba(C.bone, 0.4) : C.bone, size: tiny ? 15 : 19,
    });
    const tx = x + 62, tw = x + cardW - tx - 10;
    setFont(ctx, tiny ? 14.5 : (portrait ? 16.5 : 18), { weight: 600, family: 'display' });
    ctx.fillStyle = locked ? rgba(C.bone, 0.46) : C.bone;
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(fitText(ctx, m.name || m.id, tw - 50), tx, y + (tiny ? 25 : 29));
    // 状态
    setFont(ctx, 9.5, { weight: 600, family: 'data' });
    const tag = isAct ? '使用中' : (locked ? '未解锁' : (modeBest(menu, m) || '可选'));
    ctx.fillStyle = isAct ? C.brassHi : (locked ? rgba(C.bone, 0.4) : rgba(C.bone, 0.5));
    ctx.textAlign = 'right';
    ctx.fillText(fitText(ctx, tag, 82), x + cardW - 10, y + (tiny ? 23 : 26));
    // 描述
    setFont(ctx, tiny ? 10.5 : (portrait ? 11.5 : 12), { weight: 400 });
    ctx.fillStyle = locked ? rgba(C.bone, 0.38) : rgba(C.bone, 0.7);
    ctx.textAlign = 'left';
    const desc = locked ? `解锁条件 · ${st.condition || '完成前置航程'}` : modeRule(menu, m) || m.desc || '';
    const lines = wrapLines(ctx, desc, tw, tiny ? 2 : (portrait ? 2 : 2));
    lines.forEach((ln, li) => ctx.fillText(ln, tx, y + (tiny ? 43 : 48) + li * (tiny ? 15 : 17)));
    ctx.restore();
    hit('mode-row', x, y, cardW, cardH, { index: i, id: m.id, locked });
  });
  clearHitClip();
  ctx.restore();
  drawScrollHint(ctx, listBox.x, listBox.y, listBox.w, true, ui.scrollMax);

  // 底部 CTA
  const gr = { x: pad, y: h - pad - footH, w: w - pad * 2, h: footH };
  primaryBtn(ctx, gr, `使用此模式 · ${active.name || '单人清图'}`, { id: 'modes-ok', arrow: true, size: portrait ? 17 : (tiny ? 15 : 18) });
  hit('modes-ok', gr.x, gr.y, gr.w, gr.h, null);
}

// ───────────────────────── 每日 / 纪录整页 ─────────────────────────
function drawDaily(menu, ctx) {
  const w = menu.w, h = menu.h;
  const portrait = w < h * 1.05;
  const tiny = h < 500 && !portrait;
  const pad = portrait ? 14 : (tiny ? 18 : 26);
  archiveReload(menu);
  let sm = null;
  try { sm = menu.daily && menu.daily.summary ? menu.daily.summary() : null; } catch (e) { sm = null; }
  const items = (sm && sm.items) || [];
  const unclaimed = (sm && sm.unclaimed != null) ? sm.unclaimed : items.filter((it) => it.done && !it.claimed).length;
  const hdr = drawPageHeader(ctx, menu, '每日航历', `今日目标 · 最佳记录 · 生涯航迹`, { pad, rightReserve: 90 });
  const contentBottom = h - pad;
  const contentTop = hdr.top + 8;

  // 计算内容总高度（自绘滚动）
  const cardW = w - pad * 2;
  const cols = (!portrait && cardW >= 720) ? 2 : 1;
  const sectionGap = tiny ? 12 : 18;
  let totalH = 0;
  const dailyH = tiny ? 92 : (portrait ? 112 : 124);
  totalH += dailyH + sectionGap;
  const goalRowH = tiny ? 44 : 52;
  const goalTop = 26;
  const goalsH = goalTop + Math.max(1, items.length) * goalRowH + 44 + 12;
  totalH += goalsH + sectionGap;
  const statH = tiny ? 86 : (portrait ? 120 : 120);
  totalH += statH + sectionGap;
  const recentH = tiny ? 80 : 100;
  totalH += recentH;
  ui.scrollMax = Math.max(0, totalH - (contentBottom - contentTop));
  ui.scroll = clamp(ui.scroll, 0, ui.scrollMax);

  ctx.save();
  ctx.beginPath(); ctx.rect(pad - 4, contentTop, w - pad * 2 + 8, contentBottom - contentTop); ctx.clip();
  setHitClip(pad - 4, contentTop, w - pad * 2 + 8, contentBottom - contentTop);
  let y = contentTop - ui.scroll;

  // 今日潮汐
  ctx.fillStyle = rgba(C.tideHi, 0.42);
  ctx.fillRect(pad, y, cardW, dailyH - 8);
  ctx.fillStyle = rgba(C.brass, 0.7);
  ctx.fillRect(pad, y + 6, 2.5, dailyH - 20);
  text(ctx, '今日潮汐', pad + 14, y + (tiny ? 22 : 26), tiny ? 13 : 15, C.bone, { weight: 600, family: 'display' });
  const dailyMode = (menu.modes || []).find((m) => m && m.id === 'daily_tide');
  const dInfo = (() => { try { return menu._modeDailyInfo ? menu._modeDailyInfo() : null; } catch (e) { return null; } })();
  const seedTxt = (dInfo && (dInfo.seedText || dInfo.seed)) || (sm && sm.seedText) || '每日 05:00 换潮';
  setFont(ctx, tiny ? 10.5 : 11.5, { weight: 400 });
  ctx.fillStyle = rgba(C.bone, 0.62);
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillText(fitText(ctx, `同一天所有船长同一片海 · ${seedTxt}`, cardW - (dailyMode ? 130 : 28)), pad + 14, y + (tiny ? 42 : 48));
  if (dailyMode) {
    const dr = { x: pad + cardW - 114, y: y + (tiny ? 12 : 18), w: 104, h: 38 };
    ghostBtn(ctx, dr, '挑战今日 ›', { id: 'daily-play', size: 11.5, active: true, radius: 19 });
    hit('daily-play', dr.x, dr.y, dr.w, dr.h, null);
  }
  y += dailyH - 4 + 4;

  // 每日三项目标
  text(ctx, '每日三项目标', pad, y + 16, tiny ? 13 : 14, C.bone, { weight: 600, family: 'display' });
  const declaim = unclaimed > 0;
  if (items.length) {
    const br = { x: pad + cardW - (tiny ? 112 : 126), y: y - 6, w: tiny ? 112 : 126, h: 36 };
    if (declaim) primaryBtn(ctx, br, `领取 ${unclaimed} 项`, { id: 'daily-claim', size: tiny ? 11 : 12, radius: 5 });
    else ghostBtn(ctx, br, items.every((it) => it.done) ? '已全部领取' : '暂无可领', { id: 'daily-claim', size: tiny ? 11 : 12, radius: 5, disabled: true });
    hit('daily-claim', br.x, br.y, br.w, br.h, null);
  }
  y += goalTop;
  if (!items.length) {
    text(ctx, '今日暂无目标数据 · 出航后自动记录', pad + 10, y + 22, 12, rgba(C.bone, 0.48));
    y += goalRowH;
  } else {
    items.forEach((it, i) => {
      const ry = y + i * goalRowH;
      const done = !!(it.done || (it.cur != null && (it.target || it.need) && it.cur >= (it.target || it.need)));
      const claimed = !!(it.claimed || it.got);
      ctx.fillStyle = rgba(C.ink, 0.36);
      ctx.fillRect(pad, ry, cardW, goalRowH - 6);
      ctx.fillStyle = done ? (claimed ? rgba(C.bone, 0.24) : C.brassHi) : rgba(C.brass, 0.42);
      ctx.fillRect(pad, ry + 5, 2.5, goalRowH - 16);
      setFont(ctx, tiny ? 11.5 : (portrait ? 12.5 : 13.5), { weight: 500 });
      ctx.fillStyle = claimed ? rgba(C.bone, 0.46) : C.bone;
      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      ctx.fillText(fitText(ctx, it.label || it.name || it.text || `目标 ${i + 1}`, cardW - 174), pad + 12, ry + (tiny ? 20 : 22));
      const cur = it.cur != null ? it.cur : (done ? 1 : 0);
      const need = it.need || it.target || it.goal || 1;
      const prog = it.prog != null ? it.prog : clamp(cur / Math.max(1, need), 0, 1);
      // 进度条
      const barX = pad + cardW - 116, barY = ry + (tiny ? 14 : 16), barW = 76, barH = 4;
      if (!tiny) {
        ctx.fillStyle = rgba(C.bone, 0.14);
        ctx.fillRect(barX, barY, barW, barH);
        ctx.fillStyle = done ? C.brassHi : C.waveHi;
        ctx.fillRect(barX, barY, barW * clamp(prog, 0, 1), barH);
      }
      setFont(ctx, 10.5, { weight: 600, family: 'data' });
      ctx.fillStyle = claimed ? rgba(C.bone, 0.36) : (done ? C.brassHi : rgba(C.bone, 0.58));
      ctx.textAlign = 'right';
      ctx.fillText(claimed ? '已领取' : `${cur}/${need}`, pad + cardW - 10, ry + (tiny ? 22 : 24));
      if (!tiny) {
        setFont(ctx, 9.5, { weight: 400 });
        ctx.fillStyle = rgba(C.bone, 0.42);
        const rewardTxt = it.rewardText || (it.reward != null ? `完成奖励 · 遗物 +${it.reward}` : '');
        ctx.fillText(fitText(ctx, rewardTxt, cardW - 190), pad + 12, ry + goalRowH - 12);
      }
    });
    y += items.length * goalRowH + 6;
  }
  y += 6 + sectionGap;

  // 最佳记录
  const arc = arcData(menu);
  let best = arc.bestScore || 0, bestKills = arc.bestKills || 0, runs = arc.runs || 0, wins = arc.wins || 0;
  try { if (menu.archive && menu.archive.summary) { const s2 = menu.archive.summary(); best = s2.bestScore || best; bestKills = s2.bestKills || bestKills; runs = s2.runs || runs; wins = s2.wins || wins; } } catch (e) { /* */ }
  text(ctx, '最佳记录', pad, y + 16, tiny ? 13 : 14, C.bone, { weight: 600, family: 'display' });
  y += 26;
  const stats = [['最佳得分', best], ['单局击杀', bestKills], ['航行次数', runs], ['成功归航', wins]];
  const scols = portrait ? 2 : 4;
  const sgap = 8;
  const sw = (cardW - sgap * (scols - 1)) / scols;
  const sh = tiny ? 58 : (portrait ? 58 : 76);
  stats.forEach(([k, v], i) => {
    const c = i % scols, r = Math.floor(i / scols);
    const x = pad + c * (sw + sgap), yy = y + r * (sh + sgap);
    ctx.fillStyle = rgba(C.ink, 0.42);
    ctx.fillRect(x, yy, sw, sh);
    text(ctx, k, x + 12, yy + (tiny ? 18 : 22), tiny ? 10 : 11, rgba(C.bone, 0.5), { weight: 500 });
    text(ctx, String(v), x + 12, yy + (tiny ? 42 : 52), tiny ? 19 : 24, C.brassHi, { family: 'data', weight: 600 });
  });
  y += Math.ceil(stats.length / scols) * (sh + sgap) + sectionGap - 4;

  // 生涯摘要 / 图鉴进度
  let codexGot = 0, codexTotal = 0;
  try {
    if (menu.archive && menu.archive.progress) {
      const pr = menu.archive.progress();
      if (pr && pr.total) { codexGot = pr.total.got || 0; codexTotal = pr.total.total || 0; }
    }
  } catch (e) { /* */ }
  if (!codexTotal) {
    try {
      const cats2 = codexCategories(menu);
      for (const c of cats2) { if (c.id === 'achievements') continue; codexTotal += c.rows.length; codexGot += c.rows.filter((r) => r.unlocked).length; }
    } catch (e) { /* */ }
  }
  ctx.fillStyle = rgba(C.ink, 0.34);
  ctx.fillRect(pad, y, cardW, recentH - 8);
  ctx.fillStyle = rgba(C.wave, 0.5);
  ctx.fillRect(pad, y + 5, 2.5, recentH - 18);
  text(ctx, '航海轨迹', pad + 14, y + (tiny ? 20 : 24), tiny ? 12 : 13, C.bone, { weight: 600, family: 'display' });
  setFont(ctx, tiny ? 10.5 : 11.5, { weight: 400 });
  ctx.fillStyle = rgba(C.bone, 0.6);
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  const line = `图鉴收录 ${codexGot} / ${codexTotal}  ·  船长手记 ${(JOURNAL || []).filter((j) => arcHas(menu, 'notes', j.id)).length} / ${(JOURNAL || []).length}  ·  成就 ${(ACHIEVEMENTS || []).filter((a) => hasAch(menu, a.id)).length} / ${(ACHIEVEMENTS || []).length}`;
  ctx.fillText(fitText(ctx, line, cardW - 28), pad + 14, y + (tiny ? 42 : 48));
  if (!tiny) {
    const line2 = '每日目标每天 05:00 刷新；所有奖励与进度均来自本地存档。';
    ctx.fillStyle = rgba(C.bone, 0.38);
    ctx.fillText(fitText(ctx, line2, cardW - 28), pad + 14, y + 68);
  }
  clearHitClip();
  ctx.restore();
  drawScrollHint(ctx, pad, contentTop, w - pad * 2, true, ui.scrollMax);
}

// ───────────────────────── 联机整页 ─────────────────────────
function drawLobby(menu, ctx) {
  const w = menu.w, h = menu.h;
  const portrait = w < h * 1.05;
  const tiny = h < 500 && !portrait;
  const pad = portrait ? 14 : (tiny ? 18 : 26);
  const hdr = drawPageHeader(ctx, menu, '联机航行', '合作清潮 · 双人对战', { pad, rightReserve: 90 });
  const contentBottom = h - pad;
  const contentTop = hdr.top + 8;
  const cardW = w - pad * 2;
  const net = menu.net;
  const room = menu.onlineRoom || (net && net.room) || null;
  const connected = !!(net && net.connected);
  const status = connected ? '已连接联机服务' : (net ? '正在连接…' : '联机服务未就绪');
  const mode = menu.lobbyMode || 'coop';
  const cols = (!portrait && cardW >= 700) ? 2 : 1;
  const colW = (cardW - (cols > 1 ? 28 : 0)) / cols;

  let y = contentTop;
  // 模式切换 + 状态
  const segW = 210, segH = 44;
  const seg = { x: pad, y, w: segW, h: segH };
  ctx.fillStyle = rgba(C.ink, 0.46);
  rr(ctx, seg.x, seg.y, seg.w, seg.h, 22); ctx.fill();
  ['coop', 'pvp'].forEach((md, i) => {
    const rw = (seg.w - 8) / 2;
    const r = { x: seg.x + 4 + i * rw, y: seg.y + 4, w: rw, h: seg.h - 8 };
    const act = mode === md;
    if (act) { ctx.fillStyle = C.brass; rr(ctx, r.x, r.y, r.w, r.h, 18); ctx.fill(); }
    setFont(ctx, 12.5, { weight: act ? 700 : 500 });
    ctx.fillStyle = act ? '#08131d' : rgba(C.bone, 0.72);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(md === 'coop' ? '合作清潮' : '双人对战', r.x + r.w / 2, r.y + r.h / 2 + 1);
    hit('lobby-mode', r.x, r.y, r.w, r.h, { mode: md });
  });
  ctx.fillStyle = connected ? rgba(C.waveHi, 0.86) : rgba(C.bone, 0.46);
  ctx.beginPath(); ctx.arc(pad + segW + 22, y + 22, 4, 0, Math.PI * 2); ctx.fill();
  setFont(ctx, 11.5, { weight: 500 });
  ctx.fillStyle = connected ? rgba(C.bone, 0.72) : rgba(C.bone, 0.5);
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(fitText(ctx, status, cardW - segW - 60), pad + segW + 34, y + 22);
  y += segH + (tiny ? 12 : 18);

  if (room) {
    // 房间内视图
    const cardH = clamp(h * 0.36, 170, 260);
    ctx.fillStyle = rgba(C.tideHi, 0.42);
    ctx.fillRect(pad, y, cardW, cardH);
    ctx.fillStyle = rgba(C.brass, 0.7);
    ctx.fillRect(pad, y + 6, 2.5, cardH - 16);
    text(ctx, '等待中的房间', pad + 14, y + 26, tiny ? 12 : 14, rgba(C.brassHi, 0.86), { weight: 600, family: 'data' });
    text(ctx, `房间码  ${room.code || '----'}`, pad + 14, y + (tiny ? 52 : 62), tiny ? 22 : 30, C.bone, { family: 'data', weight: 700 });
    setFont(ctx, 11.5); ctx.fillStyle = rgba(C.bone, 0.62); ctx.textAlign = 'left';
    const role = (net && net.role) || room.role || 'member';
    ctx.fillText(`${mode === 'coop' ? '合作清潮' : '双人对战'}  ·  ${role === 'host' ? '你是房主' : '等待房主'}  ·  ${room.players ? room.players.length : 1} / 2 人`, pad + 14, y + (tiny ? 72 : 88));
    // 成员
    const players = (room.players && room.players.length ? room.players : [{ name: menu.nickname || '船长', ready: true }]);
    players.slice(0, 2).forEach((p, i) => {
      const px = pad + 14 + i * ((cardW - 28) / 2);
      const pxW = (cardW - 36) / 2;
      ctx.fillStyle = rgba(C.ink, 0.46);
      ctx.fillRect(px, y + (tiny ? 84 : 102), pxW, tiny ? 34 : 42);
      setFont(ctx, 12, { weight: 500 }); ctx.fillStyle = C.bone; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(fitText(ctx, p.name || (i === 0 ? '船长一' : '船长二'), pxW - 54), px + 10, y + (tiny ? 101 : 124));
      setFont(ctx, 10, { weight: 600 }); ctx.fillStyle = rgba(C.brassHi, 0.86); ctx.textAlign = 'right';
      ctx.fillText(i === 0 ? (role === 'host' ? '房主' : '已加入') : '已就位', px + pxW - 8, y + (tiny ? 101 : 124));
    });
    y += cardH + (tiny ? 10 : 16);
    // 操作按钮
    const bh = tiny ? 44 : 50;
    const bw = (cardW - 10) / 2;
    const btn1 = { x: pad, y: y, w: bw, h: bh };
    const btn2 = { x: pad + bw + 10, y: y, w: bw, h: bh };
    const playing = !!(room && (room.status === 'playing' || (net && net.playing)));
    if (playing) {
      primaryBtn(ctx, btn1, '进入对局', { id: 'lobby-enter', size: tiny ? 14 : 16 });
      hit('lobby-enter', btn1.x, btn1.y, btn1.w, btn1.h, null);
    } else if (role === 'host') {
      primaryBtn(ctx, btn1, '开始对局', { id: 'lobby-start', size: tiny ? 14 : 16 });
      hit('lobby-start', btn1.x, btn1.y, btn1.w, btn1.h, null);
    } else {
      ghostBtn(ctx, btn1, '等待房主开始…', { id: 'lobby-wait', size: tiny ? 12.5 : 14, disabled: true });
    }
    ghostBtn(ctx, btn2, '离开房间', { id: 'lobby-leave', size: tiny ? 13 : 15 });
    hit('lobby-leave', btn2.x, btn2.y, btn2.w, btn2.h, null);
    return;
  }

  // 未入房：按钮区 + 房间列表
  const actH = tiny ? 44 : 50;
  const bw = (cardW - 10) / 2;
  const quick = { x: pad, y, w: bw, h: actH };
  const create = { x: pad + bw + 10, y, w: bw, h: actH };
  primaryBtn(ctx, quick, '快速匹配', { id: 'lobby-quick', size: tiny ? 14 : 16 });
  hit('lobby-quick', quick.x, quick.y, quick.w, quick.h, null);
  ghostBtn(ctx, create, '创建房间', { id: 'lobby-create', size: tiny ? 13 : 15 });
  hit('lobby-create', create.x, create.y, create.w, create.h, null);
  y += actH + 12;
  // 错误 / 提示
  const err = menu.netError || (net && net.error) || '';
  if (err) {
    setFont(ctx, 11.5, { weight: 500 }); ctx.fillStyle = rgba(C.cinnabarHi, 0.9);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(fitText(ctx, err, cardW - 92), pad, y + 14);
    const rr2 = { x: pad + cardW - 84, y: y - 6, w: 84, h: 32 };
    ghostBtn(ctx, rr2, '重连', { id: 'lobby-retry', size: 11.5, radius: 16 });
    hit('lobby-retry', rr2.x, rr2.y, rr2.w, rr2.h, null);
    y += 34;
  }
  // 房间列表标题 + 刷新
  text(ctx, '公开房间', pad, y + 18, tiny ? 12.5 : 14, C.bone, { weight: 600, family: 'display' });
  const ref = { x: pad + cardW - 82, y: y - 2, w: 82, h: 32 };
  ghostBtn(ctx, ref, '刷新', { id: 'lobby-refresh', size: 11.5, radius: 16 });
  hit('lobby-refresh', ref.x, ref.y, ref.w, ref.h, null);
  y += 30;
  const rooms = menu.rooms || (net && net.rooms) || [];
  if (!rooms.length) {
    const emptyH = Math.min(160, Math.max(78, contentBottom - y - 12));
    ctx.fillStyle = rgba(C.ink, 0.34);
    ctx.fillRect(pad, y, cardW, emptyH);
    text(ctx, connected ? '暂无公开房间 · 创建一间或快速匹配' : '联机房间需要连接后才可见', w / 2, y + emptyH / 2 - 4, 12, rgba(C.bone, 0.46), { align: 'center' });
    setFont(ctx, 10.5, { weight: 400 });
    ctx.fillStyle = rgba(C.bone, 0.34); ctx.textAlign = 'center';
    ctx.fillText('联机为异步服务 · 失败不会影响单人航程', w / 2, y + emptyH / 2 + 16);
  } else {
    const rowH = tiny ? 52 : 60;
    const maxRows = Math.max(1, Math.floor((contentBottom - y - 4) / (rowH + 6)));
    rooms.slice(0, maxRows).forEach((rm, i) => {
      const ry = y + i * (rowH + 6);
      ctx.fillStyle = rgba(C.ink, 0.46);
      ctx.fillRect(pad, ry, cardW, rowH);
      ctx.fillStyle = rgba(C.brass, 0.55);
      ctx.fillRect(pad, ry + 5, 2.5, rowH - 10);
      text(ctx, `房间 ${rm.code || rm.id || i + 1}`, pad + 14, ry + (tiny ? 22 : 26), tiny ? 13 : 14, C.bone, { weight: 600, family: 'data' });
      text(ctx, `${rm.mode === 'pvp' ? '双人对战' : '合作清潮'}  ·  ${rm.players || 1}/2 人  ·  ${rm.hostName || rm.host || '船长'}`, pad + 14, ry + (tiny ? 40 : 46), 10.5, rgba(C.bone, 0.54));
      const jr = { x: pad + cardW - 86, y: ry + (rowH - 34) / 2, w: 78, h: 34 };
      ghostBtn(ctx, jr, '加入 ›', { id: 'lobby-join', size: 12, active: true, radius: 17 });
      hit('lobby-join', jr.x, jr.y, jr.w, jr.h, { code: rm.code || rm.id });
    });
  }
}

// ───────────────────────── 设置整页 ─────────────────────────
function drawSettings(menu, ctx) {
  const w = menu.w, h = menu.h;
  const portrait = w < h * 1.05;
  const tiny = h < 500 && !portrait;
  const pad = portrait ? 14 : (tiny ? 18 : 26);
  const st = menu.settings;
  const hdr = drawPageHeader(ctx, menu, '设置', '声音 · 画面 · 辅助 · 说明', { pad, rightReserve: 90 });
  const contentTop = hdr.top + 8;
  const contentBottom = h - pad;
  const rows = [];
  const volLabel = (kind) => {
    try { if (menu._volumeLabel) return menu._volumeLabel(kind); } catch (e) { /* */ }
    const v = st ? st.data[kind + 'Vol'] : 3;
    return v > 0 ? `${Math.round(v * 50)}%` : '关闭';
  };
  rows.push({ section: '声音' });
  rows.push({ key: 'master', label: '总音量', value: volLabel('master'), act: 'vol' });
  rows.push({ key: 'music', label: '音乐', value: volLabel('music'), act: 'vol' });
  rows.push({ key: 'sfx', label: '音效', value: volLabel('sfx'), act: 'vol' });
  rows.push({ section: '画面' });
  rows.push({ key: 'quality', label: '画质', value: st ? st.qualityLabel() : '自动', act: 'quality' });
  rows.push({ key: 'textScale', label: '文字大小', value: st ? st.textLabel() : '标准', act: 'text' });
  rows.push({ key: 'colorblind', label: '色弱色板', value: st && st.data.colorblind ? '开启' : '关闭', act: 'toggle' });
  rows.push({ key: 'reduceFx', label: '减弱动效', value: st && st.data.reduceFx ? '开启' : '关闭', act: 'toggle' });
  rows.push({ section: '辅助' });
  rows.push({ key: 'vibrate', label: '触感震动', value: st && st.data.vibrate !== false ? '开启' : '关闭', act: 'toggle' });
  rows.push({ key: 'shake', label: '攻击抖动屏幕', value: '已关闭（永久）', act: 'fixed' });
  rows.push({ section: '说明' });
  rows.push({ key: 'help', label: '航海须知', value: '操作与规则 ›', act: 'help' });
  rows.push({ key: 'legal', label: '关于本作', value: '长夜灯下 · 原创航海肉鸽', act: 'fixed' });

  const rowH = tiny ? 42 : (portrait ? 48 : 52);
  const secH = tiny ? 28 : 34;
  let total = 0;
  for (const r of rows) total += r.section ? secH : rowH;
  ui.scrollMax = Math.max(0, total - (contentBottom - contentTop) + 10);
  ui.scroll = clamp(ui.scroll, 0, ui.scrollMax);
  ctx.save();
  ctx.beginPath(); ctx.rect(pad - 4, contentTop, w - pad * 2 + 8, contentBottom - contentTop); ctx.clip();
  setHitClip(pad - 4, contentTop, w - pad * 2 + 8, contentBottom - contentTop);
  let y = contentTop - ui.scroll;
  for (const r of rows) {
    if (r.section) {
      if (y + secH > contentTop - 10 && y < contentBottom + 10) {
        setFont(ctx, tiny ? 10.5 : 11.5, { weight: 600, family: 'data' });
        ctx.fillStyle = rgba(C.brassHi, 0.72);
        ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
        ctx.fillText(r.section, pad + 2, y + secH - 8);
      }
      y += secH;
      continue;
    }
    if (y + rowH > contentTop - 10 && y < contentBottom + 10) {
      ctx.fillStyle = rgba(C.ink, r.act === 'fixed' ? 0.22 : 0.42);
      ctx.fillRect(pad, y, w - pad * 2, rowH - 4);
      ctx.fillStyle = rgba(C.bone, r.act === 'fixed' ? 0.1 : 0.16);
      ctx.fillRect(pad, y + rowH - 4, w - pad * 2, 1);
      setFont(ctx, tiny ? 12.5 : (portrait ? 14 : 15), { weight: 500 });
      ctx.fillStyle = r.act === 'fixed' ? rgba(C.bone, 0.66) : C.bone;
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(r.label, pad + 14, y + (rowH - 4) / 2 + 1);
      setFont(ctx, tiny ? 11 : (portrait ? 12.5 : 13), { weight: r.act === 'fixed' ? 400 : 600 });
      ctx.fillStyle = r.act === 'fixed' ? rgba(C.bone, 0.46) : C.brassHi;
      ctx.textAlign = 'right';
      ctx.fillText(fitText(ctx, r.value, w * 0.42), w - pad - 26, y + (rowH - 4) / 2 + 1);
      if (r.act !== 'fixed') {
        drawArrow(ctx, w - pad - 12, y + (rowH - 4) / 2, 'right', 7, rgba(C.bone, 0.34));
      }
    }
    if (r.act !== 'fixed') hit('setting-row', pad, y, w - pad * 2, rowH - 4, { row: r });
    y += rowH;
  }
  clearHitClip();
  ctx.restore();
  drawScrollHint(ctx, pad, contentTop, w - pad * 2, true, ui.scrollMax);
}

function drawHelp(menu, ctx) {
  const w = menu.w, h = menu.h;
  const portrait = w < h * 1.05;
  const tiny = h < 500 && !portrait;
  const pad = portrait ? 14 : (tiny ? 18 : 26);
  const top = drawDetailHeader(ctx, menu, '航海须知', '操作 · 目标 · 航程规则', pad);
  const content = { x: pad, y: top + 4, w: w - pad * 2, h: h - pad - top - 4 };
  const sections = [
    ['航程目标', '撑到潮汐终局并成功撤离。沿途清理鱼群获得经验，升级时在屏幕底部的“潮涌三选一”选择一张强化，选卡期间战斗降至 20% 慢速但不会遮住战场。'],
    ['操作', '触屏：拖动屏幕左侧或任意空白处移动，右下按钮释放技能/冲刺；键盘：WASD 或方向键移动，空格冲刺，E 技能，Esc 暂停。'],
    ['成长', '船坞可切换 7 艘船、为每艘船装备 3 件舰装（2 通用 + 1 专属）；通关与胜场会解锁更多舰装。图鉴与手记记录航行中遇到的一切。'],
    ['海图', '六片海区各有独立潮汐规则与海王。海图整页点选区域后可直接启航；未探明海区也可自由试航，不影响原本的解锁进度。'],
    ['贴心设定', '本作永久关闭攻击抖屏；所有页面均为整页浏览，除退出确认与系统提示外不使用弹窗遮挡。'],
  ];
  ctx.save();
  ctx.beginPath(); ctx.rect(content.x - 4, content.y, content.w + 8, content.h); ctx.clip();
  let y = content.y + (tiny ? 18 : 26) - ui.detailScroll;
  for (const [title, body] of sections) {
    setFont(ctx, tiny ? 14 : (portrait ? 17 : 20), { weight: 600, family: 'display' });
    ctx.fillStyle = C.bone; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(title, content.x + 4, y);
    y += tiny ? 14 : 16;
    ctx.fillStyle = rgba(C.brass, 0.36);
    ctx.fillRect(content.x + 4, y, 48, 1);
    y += tiny ? 16 : 20;
    setFont(ctx, tiny ? 11 : (portrait ? 12.5 : 14), { weight: 400 });
    ctx.fillStyle = rgba(C.bone, 0.76);
    const lines = wrapLines(ctx, body, content.w - 12, 12);
    lines.forEach((ln) => { ctx.fillText(ln, content.x + 4, y); y += tiny ? 17 : (portrait ? 21 : 23); });
    y += tiny ? 12 : 20;
  }
  ctx.restore();
  ui.detailMax = Math.max(0, y - content.h - content.y + 28);
}

// ───────────────────────── 暂停整页（冻结画面保留） ─────────────────────────
function fmtClock(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  return `${pad2(Math.floor(s / 60))}:${pad2(s % 60)}`;
}
function weaponNamesFrom(map, maxN = 8) {
  const out = [];
  const keys = Object.keys(map || {});
  for (const id of keys) {
    if (!map[id]) continue;
    const w = (CONFIG.weapons && CONFIG.weapons[id]) || null;
    out.push(`${(w && w.name) || id}${map[id] > 1 ? ` ${map[id]}` : ''}`);
  }
  return out.slice(0, maxN);
}

function drawP26Pause(ctx, game) {
  const w = game.viewW, h = game.viewH;
  const sa = game.safe || { left: 0, right: 0, top: 0, bottom: 0 };
  const portrait = w < h * 1.05;
  const tiny = !portrait && h < 470;
  const pad = portrait ? 20 : (tiny ? 20 : 36);
  const x0 = sa.left + pad, x1 = w - sa.right - pad;
  const y0 = sa.top + (tiny ? 12 : pad), y1 = h - sa.bottom - (tiny ? 12 : pad);
  const cw = x1 - x0;

  ctx.save();
  // 全幅渐变（保留冻结海面与星空）
  const bg = ctx.createLinearGradient(0, 0, w * 0.8, h);
  bg.addColorStop(0, 'rgba(3,10,17,0.78)');
  bg.addColorStop(0.55, 'rgba(3,10,17,0.58)');
  bg.addColorStop(1, 'rgba(3,10,17,0.86)');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
  const vg = ctx.createLinearGradient(0, 0, 0, h);
  vg.addColorStop(0, 'rgba(2,7,12,0.55)');
  vg.addColorStop(0.3, 'rgba(2,7,12,0)');
  vg.addColorStop(1, 'rgba(2,7,12,0.7)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, w, h);

  // 左侧灯线
  ctx.fillStyle = rgba(C.brass, 0.7);
  ctx.fillRect(x0, y0 + 6, 2, Math.min(68, h * 0.16));

  setFont(ctx, portrait ? 11 : 12, { weight: 600, family: 'data' });
  ctx.fillStyle = rgba(C.brassHi, 0.82);
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillText('航 程 暂 停', x0 + 16, y0 + 18);

  const pl = game.players && game.players[0];
  const T = game.director ? game.director.time : 0;
  const score = (pl && pl.kills) || (game.hud && game.hud.score) || 0;
  const kills = game.director && game.director.totalKills != null ? game.director.totalKills : score;
  const level = pl ? pl.level || 1 : 1;
  const evolved = pl && game._evolvedCount ? game._evolvedCount(pl) : 0;
  const phase = game.director && game.director.phase ? game.director.phase.name : '';
  const items = pl && pl.items && pl.items.length ? pl.items.map((k) => ITEM_NAMES[k] || k).join(' / ') : '无';
  const build = weaponNamesFrom(pl && pl.weapons, 8);

  const titleSize = portrait ? Math.max(34, Math.min(46, w * 0.11)) : (tiny ? 38 : 52);
  const ty = y0 + (portrait ? 62 : (tiny ? 54 : 78));
  setFont(ctx, titleSize, { family: 'display', weight: 700 });
  ctx.fillStyle = 'rgba(2,7,12,0.7)';
  ctx.fillText('潮流暂歇', x0 + 16 + 2, ty + 3);
  ctx.fillStyle = C.bone;
  ctx.fillText('潮流暂歇', x0 + 16, ty);
  setFont(ctx, portrait ? 12 : (tiny ? 11 : 13.5), { weight: 400 });
  ctx.fillStyle = rgba(C.bone, 0.62);
  ctx.fillText(fitText(ctx, '世界静止 · 海面与星空为你保留', cw - 16), x0 + 16, ty + (portrait ? 24 : (tiny ? 20 : 28)));

  // 数据区（无卡片框，细线分隔）
  let y = ty + (portrait ? 52 : (tiny ? 42 : 62));
  const lineY = y - 12;
  const lg = ctx.createLinearGradient(x0, 0, x1, 0);
  lg.addColorStop(0, rgba(C.brass, 0.5)); lg.addColorStop(0.6, rgba(C.brass, 0.12)); lg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = lg; ctx.fillRect(x0, lineY, cw, 1);

  const metrics = [
    ['计时', fmtClock(T)],
    ['得分', String(Math.round(score))],
    ['鱼获', String(kills)],
    ['等级', `Lv${level}`],
    ['进化', `${evolved}`],
  ];
  const mw = cw / metrics.length;
  metrics.forEach(([k, v], i) => {
    const mx = x0 + i * mw;
    setFont(ctx, portrait ? 9.5 : (tiny ? 9.5 : 10.5), { weight: 600, family: 'data' });
    ctx.fillStyle = rgba(C.bone, 0.48);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(k, mx, y);
    setFont(ctx, portrait ? 20 : (tiny ? 19 : 26), { weight: 700, family: 'data' });
    ctx.fillStyle = C.bone;
    ctx.fillText(fitText(ctx, v, mw - 8), mx, y + (portrait ? 25 : (tiny ? 22 : 30)));
  });
  y += portrait ? 50 : (tiny ? 43 : 58);

  // 当前构筑 + 航程状态
  setFont(ctx, portrait ? 10.5 : 11.5, { weight: 600, family: 'data' });
  ctx.fillStyle = rgba(C.brassHi, 0.8);
  ctx.textAlign = 'left';
  ctx.fillText('当前构筑', x0, y);
  y += portrait ? 20 : 22;
  const maxBuildW = tiny ? cw * 0.58 : cw;
  setFont(ctx, portrait ? 13 : (tiny ? 11.5 : 14), { weight: 500 });
  ctx.fillStyle = rgba(C.bone, 0.9);
  const bTxt = build.length ? build.join('  ·  ') : '舷侧火炮';
  const bLines = wrapLines(ctx, bTxt, maxBuildW, tiny ? 3 : 2);
  bLines.forEach((ln, i) => ctx.fillText(ln, x0, y + i * (portrait ? 20 : (tiny ? 16 : 21))));
  y += bLines.length * (portrait ? 20 : (tiny ? 16 : 21)) + (tiny ? 6 : 10);
  setFont(ctx, portrait ? 11.5 : (tiny ? 10.5 : 12.5), { weight: 400 });
  ctx.fillStyle = rgba(C.bone, 0.56);
  const subTxt = `${phase ? phase + '  ·  ' : ''}道具：${items}${game.evacuating ? `  ·  撤离倒计时 ${Math.ceil(Math.max(0, CONFIG.run.duration - T))}s` : ''}`;
  const subMax = tiny ? cw * 0.58 : cw;
  wrapLines(ctx, subTxt, subMax, 2).forEach((ln, i) => ctx.fillText(ln, x0, y + i * (portrait ? 19 : 17)));

  // 底部按钮（整页内操作，非弹窗）
  const bh = portrait ? 52 : (tiny ? 46 : 54);
  const gap = 12;
  const by = y1 - bh;
  const pw = portrait ? Math.round(cw * 0.62) : (tiny ? Math.min(240, cw * 0.4) : Math.min(300, cw * 0.36));
  const bw = portrait ? cw - pw - gap : Math.min(150, cw * 0.2);
  const pr = { x: portrait ? x0 : x1 - pw - gap - bw, y: by, w: pw, h: bh };
  const mr = { x: portrait ? x0 + pw + gap : x1 - bw, y: by, w: bw, h: bh };
  primaryBtn(ctx, pr, '继续航行', { id: 'pause-continue', arrow: !tiny, size: portrait ? 19 : (tiny ? 16 : 20) });
  ghostBtn(ctx, mr, '返回标题', { id: 'pause-menu', size: portrait ? 15 : (tiny ? 13 : 15) });
  ctx.restore();
  game._pauseBtns = { continue: pr, menu: mr };
}

// ───────────────────────── 结算 / 失败整页 ─────────────────────────
function drawP26Result(ctx, res) {
  if (!res || !res.active || !res.stats) return;
  const st = res.stats;
  const g = res._p26game || null;
  const W = res.w || (g ? g.viewW : 1280);
  const H = res.h || (g ? g.viewH : 720);
  const sa = (g && g.safe) || { left: 0, right: 0, top: 0, bottom: 0 };
  const portrait = W < H * 1.05;
  const tiny = !portrait && H < 470;
  const compact = portrait && H < 600;
  const pad = portrait ? (compact ? 14 : 20) : (tiny ? 18 : 30);
  const x0 = sa.left + pad, x1 = W - sa.right - pad;
  const y0 = sa.top + (tiny ? 10 : pad), y1 = H - sa.bottom - (portrait ? 12 : pad);
  const cw = x1 - x0;
  const ch = y1 - y0;
  const appear = clamp((res.time || 0) / 0.3, 0, 1);

  ctx.save();
  ctx.globalAlpha = 0.25 + 0.75 * appear;
  // 全幅渐变，保留一点战场余温
  const bg = ctx.createLinearGradient(0, 0, W * 0.75, H);
  bg.addColorStop(0, st.win ? 'rgba(4,15,22,0.9)' : 'rgba(9,12,17,0.9)');
  bg.addColorStop(0.5, 'rgba(3,10,17,0.82)');
  bg.addColorStop(1, 'rgba(2,7,12,0.94)');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = rgba(st.win ? C.brass : C.cinnabar, 0.7);
  ctx.fillRect(x0, y0 + 4, 2, Math.min(72, ch * 0.18));

  // 底部操作区先计算，保证内容不压按钮
  const secs = [];
  if (st.canRevive) secs.push({ id: 'revive', label: '修船复活' });
  const claimN = st.daily && st.daily.claimableCount ? st.daily.claimableCount : 0;
  if (claimN > 0) secs.push({ id: 'daily-claim', label: `领每日 ${claimN}` });
  if (st.canShare) secs.push({ id: 'share', label: '留下航记' });
  secs.push({ id: 'menu', label: '返回标题' });
  const primaryLabel = '再次起航';
  const hits = [];
  let primaryRect = null, secRects = [];
  let contentBottom = 0;
  if (portrait) {
    const ph = compact ? 46 : 52;
    const subH = secs.length ? 44 : 0;
    const gap = 8;
    const totalH = ph + (subH ? gap + subH : 0);
    const py = y1 - totalH;
    primaryRect = { x: x0, y: py, w: cw, h: ph };
    const sw = (cw - gap * (secs.length - 1)) / Math.max(1, secs.length);
    secRects = secs.map((s, i) => ({ ...s, x: x0 + i * (sw + gap), y: py + ph + gap, w: sw, h: subH }));
    drawP26ResultButtons(ctx, primaryRect, primaryLabel, secRects, compact || tiny);
    hits.push({ id: 'again', ...primaryRect }, ...secRects);
    contentBottom = py - (compact ? 8 : 14);
  } else {
    const bh = tiny ? 44 : 52;
    const by = y1 - bh;
    const pw = tiny ? Math.min(230, cw * 0.34) : Math.min(300, cw * 0.28);
    primaryRect = { x: x1 - pw, y: by, w: pw, h: bh };
    const sw = tiny ? 78 : 96, gap = tiny ? 8 : 10;
    let right = x1 - pw - gap;
    secRects = secs.slice().reverse().map((s) => {
      const r = { ...s, x: right - sw, y: by, w: sw, h: bh };
      right -= sw + gap;
      return r;
    }).reverse();
    drawP26ResultButtons(ctx, primaryRect, primaryLabel, secRects, tiny);
    hits.push({ id: 'again', ...primaryRect }, ...secRects);
    contentBottom = by - (tiny ? 8 : 14);
  }

  // 顶部标题 + 分数
  const eyebrow = st.pvp ? '双人对战 · 结算' : (st.online ? '联机航程 · 结算' : (st.daily ? '每日航历 · 结算' : '单人航程 · 结算'));
  setFont(ctx, tiny ? 10 : (compact ? 10 : 12), { weight: 600, family: 'data' });
  ctx.fillStyle = rgba(st.win ? C.brassHi : C.cinnabarHi, 0.85);
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillText(eyebrow, x0 + (portrait ? 12 : 14), y0 + (tiny ? 14 : 18));

  const p27WinNoKill = !!st.win && (st.bossId === 'mirror' || st.bossId === 'ember') && !st.bossKilled;
  const title = st.win ? (p27WinNoKill ? '撑满航程' : '满载归港') : '折戟沉沙';
  const tSize = portrait ? (compact ? 30 : 40) : (tiny ? 34 : 52);
  const ty = y0 + (tiny ? 14 : 18) + tSize + (tiny ? 6 : 10);
  setFont(ctx, tSize, { family: 'display', weight: 700 });
  ctx.fillStyle = 'rgba(2,7,12,0.7)';
  ctx.fillText(title, x0 + 14 + 2, ty + 3);
  ctx.fillStyle = st.win ? C.bone : '#e8d9c7';
  ctx.fillText(title, x0 + 14, ty);

  // 分数块 + 新纪录/评级
  const scoreVal = Math.round(st.score || 0);
  const scoreStr = String(scoreVal);
  const scoreSize = portrait ? (compact ? 46 : 64) : (tiny ? 56 : 88);
  const scoreY = ty + (portrait ? (compact ? 58 : 78) : (tiny ? 62 : 98));
  setFont(ctx, scoreSize, { weight: 700, family: 'data' });
  ctx.fillStyle = st.win ? C.brassHi : C.bone;
  ctx.fillText(scoreStr, x0 + 12, scoreY);
  const sw2 = ctx.measureText(scoreStr).width;
  setFont(ctx, tiny ? 9.5 : 10.5, { weight: 600, family: 'data' });
  ctx.fillStyle = rgba(C.bone, 0.5);
  ctx.fillText('本局得分', x0 + 14, scoreY - scoreSize + (tiny ? 12 : 16));

  const grade = res.grade || st.grade || '';
  let badgeX = x0 + 14 + sw2 + 16;
  const badgeY = scoreY - scoreSize * 0.72;
  const badges = [];
  if (grade) badges.push({ label: String(grade), accent: true });
  if (st.newBest || (st.lb && st.lb.newBest)) badges.push({ label: '新纪录', accent: true });
  if (st.bossKilled && st.bossName) badges.push({ label: `斩 ${st.bossName}`, accent: false });
  for (const b of badges) {
    setFont(ctx, tiny ? 10.5 : 11.5, { weight: 600 });
    const bwd = Math.min(cw * 0.32, ctx.measureText(b.label).width + 18);
    if (badgeX + bwd > x1) break;
    ctx.fillStyle = b.accent ? rgba(C.brass, 0.16) : rgba(C.tideHi, 0.24);
    ctx.fillRect(badgeX, badgeY, bwd, tiny ? 24 : 26);
    ctx.fillStyle = b.accent ? C.brassHi : C.bone;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(fitText(ctx, b.label, bwd - 10), badgeX + bwd / 2, badgeY + (tiny ? 13 : 14));
    badgeX += bwd + 8;
  }

  // 统计横排
  const statY = scoreY + (portrait ? (compact ? 16 : 22) : (tiny ? 14 : 20));
  const stats = [
    ['计时', fmtClock(st.time)],
    ['鱼获', String(st.kills != null ? st.kills : 0)],
    ['等级', `Lv${st.level || 1}`],
    ['遗物', `+${st.relics != null ? st.relics : 0}`],
    ['最高连杀', String(st.comboBest || 0)],
  ];
  const useStats = tiny || compact ? stats.slice(0, 4) : stats;
  const statW = cw / useStats.length;
  useStats.forEach(([k, v], i) => {
    const sx = x0 + 12 + i * statW;
    setFont(ctx, tiny ? 9 : 10, { weight: 600, family: 'data' });
    ctx.fillStyle = rgba(C.bone, 0.42);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(k, sx, statY);
    setFont(ctx, tiny ? 15 : (portrait ? 18 : 22), { weight: 700, family: 'data' });
    ctx.fillStyle = C.bone;
    ctx.fillText(fitText(ctx, v, statW - 8), sx, statY + (tiny ? 18 : 22));
  });
  const afterStatsY = statY + (tiny ? 28 : (portrait ? 36 : 40));
  ctx.fillStyle = rgba(C.bone, 0.12);
  ctx.fillRect(x0, afterStatsY, cw, 1);

  // 文案：死因 / 亮点 / 建议（胜利局不再沿用致死原因，避免“满载归港”旁写“被风暴吞没”）
  let cause = st.cause || '';
  if (st.win) {
    if (st.bossKilled && st.bossName) cause = `击退终局海兽「${st.bossName}」，这一片海重新亮起，满载归港。`;
    else if (st.bossId === 'mirror' || st.bossId === 'ember') {
      const rn = st.bossId === 'mirror' ? '镜潮海' : '熔潮海沟';
      cause = `未斩终局海兽「${st.bossName || '终局海兽'}」，${rn}航程撑满，带着满船遗物归港。`;
    } else if (!cause || /^被|吞没|撕咬|击沉|耗尽|掀翻/.test(cause)) {
      cause = (st.narrative && st.narrative.text) || '潮汐终局已过，你带着满船遗物回到港口。';
    }
  }
  if (!cause) cause = st.win ? '潮汐终局已过，你带着满船遗物回到港口。' : '船体沉没，海面恢复了平静。';
  const tip = st.tip || '';
  const nextTip = st.nextTip || '';
  const buildNames = weaponNamesFrom(st.weapons, 6);
  const evoNames = (st.evoNames && st.evoNames.length ? st.evoNames : (st.evoList || []).map((e) => e.name)).filter(Boolean).slice(0, 5);
  const buildLine = buildNames.length ? buildNames.join(' · ') : '舷侧火炮';
  const evoLine = evoNames.length ? evoNames.join(' · ') : '';
  const shipName = (st.shipId && CONFIG.ships ? (CONFIG.ships.find((s) => s.id === st.shipId) || {}).name : '') || '';
  const rankTxt = st.lb && st.lb.total ? `榜上第 ${st.lb.rank || '—'} / ${st.lb.total}` : '';

  const drawTextBlock = (label, body, x, yy, mw, maxLines, size, color, lh) => {
    if (!body) return yy;
    setFont(ctx, tiny ? 9.5 : 10.5, { weight: 600, family: 'data' });
    ctx.fillStyle = rgba(C.brassHi, 0.8);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(label, x, yy);
    yy += tiny ? 14 : 17;
    setFont(ctx, size, { weight: 400 });
    const lines = wrapLines(ctx, String(body), mw, maxLines);
    ctx.fillStyle = color || rgba(C.bone, 0.78);
    lines.forEach((ln, i) => ctx.fillText(ln, x, yy + i * lh));
    yy += lines.length * lh;
    return yy;
  };

  const bodyTop = afterStatsY + (tiny ? 12 : 18);
  if (portrait) {
    const bodySize = compact ? 11.5 : 13.5;
    const bodyLh = compact ? 16 : 20;
    let yy = bodyTop;
    if (compact) {
      yy = drawTextBlock('沉船原因 / 战报', cause, x0 + 12, yy, cw - 16, 1, bodySize, rgba(C.bone, 0.84), bodyLh);
      yy += 5;
      if (tip) yy = drawTextBlock('本局亮点', tip, x0 + 12, yy, cw - 16, 1, bodySize, rgba(C.bone, 0.78), bodyLh);
      yy += 5;
      if (nextTip) yy = drawTextBlock('下一局建议', nextTip, x0 + 12, yy, cw - 16, 1, bodySize, rgba(C.brassHi, 0.86), bodyLh);
      if (yy + 22 < contentBottom) {
        setFont(ctx, 10.5, { weight: 500 });
        const wl = fitText(ctx, `构筑 · ${buildLine}${evoLine ? `  ｜  进化 · ${evoLine}` : ''}`, cw - 16);
        ctx.fillStyle = rgba(C.bone, 0.56);
        ctx.textAlign = 'left';
        ctx.fillText(wl, x0 + 12, yy + 12);
      }
    } else {
      yy = drawTextBlock('沉船原因 / 战报', cause, x0 + 12, yy, cw - 16, 2, bodySize, rgba(C.bone, 0.84), bodyLh);
      yy += 8;
      if (tip) { yy = drawTextBlock('本局亮点', tip, x0 + 12, yy, cw - 16, 2, bodySize, rgba(C.bone, 0.78), bodyLh); yy += 8; }
      if (nextTip) { yy = drawTextBlock('下一局建议', nextTip, x0 + 12, yy, cw - 16, 2, bodySize, rgba(C.brassHi, 0.86), bodyLh); yy += 8; }
      const yyB = Math.min(yy, contentBottom - 80);
      if (yyB + 34 < contentBottom) {
        setFont(ctx, 10.5, { weight: 600, family: 'data' });
        ctx.fillStyle = rgba(C.brassHi, 0.8);
        ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
        ctx.fillText('本局构筑', x0 + 12, yyB + 6);
        setFont(ctx, 12.5, { weight: 500 });
        ctx.fillStyle = rgba(C.bone, 0.86);
        const bt = `船型 ${shipName || '帆船'}  ·  ${buildLine}`;
        wrapLines(ctx, bt, cw - 16, 2).forEach((ln, i) => ctx.fillText(ln, x0 + 12, yyB + 26 + i * 18));
        if (evoLine) {
          setFont(ctx, 11.5, { weight: 500 });
          ctx.fillStyle = rgba(C.brassHi, 0.82);
          ctx.fillText(fitText(ctx, `进化 · ${evoLine}`, cw - 16), x0 + 12, yyB + 62);
        }
      }
      if (rankTxt) {
        setFont(ctx, 11, { weight: 500 });
        ctx.fillStyle = rgba(C.bone, 0.5);
        ctx.textAlign = 'left';
        ctx.fillText(rankTxt, x0 + 12, contentBottom - 8);
      }
    }
  } else {
    const colGap = tiny ? 26 : 48;
    const leftW = cw * 0.54;
    const rightX = x0 + leftW + colGap;
    const rightW = x1 - rightX;
    const bodySize = tiny ? 11 : 13.5;
    const bodyLh = tiny ? 16 : 21;
    let ly = bodyTop;
    ly = drawTextBlock(st.win ? '航行小结' : '沉船原因', cause, x0 + 12, ly, leftW - 16, 2, bodySize, rgba(C.bone, 0.86), bodyLh);
    if (tip) { ly += tiny ? 4 : 8; ly = drawTextBlock('本局亮点', tip, x0 + 12, ly, leftW - 16, 2, bodySize, rgba(C.bone, 0.78), bodyLh); }
    if (nextTip) { ly += tiny ? 4 : 8; ly = drawTextBlock('下一局建议', nextTip, x0 + 12, ly, leftW - 16, tiny ? 1 : 2, bodySize, rgba(C.brassHi, 0.86), bodyLh); }

    let ry = bodyTop;
    setFont(ctx, tiny ? 9.5 : 10.5, { weight: 600, family: 'data' });
    ctx.fillStyle = rgba(C.brassHi, 0.8);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillText('本局构筑', rightX, ry); ry += tiny ? 14 : 18;
    setFont(ctx, tiny ? 11 : 13.5, { weight: 500 });
    ctx.fillStyle = rgba(C.bone, 0.88);
    const bt = `${shipName ? shipName + '  ·  ' : ''}${buildLine}`;
    const bl = wrapLines(ctx, bt, rightW, 2);
    bl.forEach((ln, i) => ctx.fillText(ln, rightX, ry + i * bodyLh));
    ry += bl.length * bodyLh + (tiny ? 2 : 6);
    if (evoLine) {
      setFont(ctx, tiny ? 10.5 : 12, { weight: 500 });
      ctx.fillStyle = rgba(C.brassHi, 0.86);
      const el = wrapLines(ctx, `进化 · ${evoLine}`, rightW, 1);
      el.forEach((ln, i) => ctx.fillText(ln, rightX, ry + i * (bodyLh - 2)));
      ry += (tiny ? 15 : 19);
    }
    if (st.comboBest || rankTxt) {
      setFont(ctx, tiny ? 10.5 : 12, { weight: 500 });
      ctx.fillStyle = rgba(C.bone, 0.56);
      const extra = [st.comboBest ? `最高连杀 ${st.comboBest}` : '', rankTxt].filter(Boolean).join('  ·  ');
      ctx.fillText(fitText(ctx, extra, rightW), rightX, Math.min(contentBottom - 6, Math.max(ry + 8, bodyTop + (tiny ? 76 : 98))));
    }
  }

  // 服务提示（disabled 等）
  if (res.notice && res._noticeT > 0) {
    setFont(ctx, 11.5, { weight: 500 });
    ctx.fillStyle = rgba(C.brassHi, 0.9);
    ctx.textAlign = 'center';
    ctx.fillText(fitText(ctx, res.notice, cw - 20), (x0 + x1) / 2, contentBottom - 4);
  }
  ctx.restore();
  res._p26Hits = hits;
  res._dailyHit = null;
  res.buttons = [];
}

function drawP26ResultButtons(ctx, primaryRect, primaryLabel, secRects, small) {
  primaryBtn(ctx, primaryRect, primaryLabel, { id: 'again', arrow: true, size: small ? 16 : 20 });
  for (const r of secRects) ghostBtn(ctx, r, r.label, { id: r.id, size: small ? 11.5 : 13, radius: 5 });
}

// ───────────────────────── 战斗内升级带（贴边低速，不遮战场） ─────────────────────────
function upgradeStripGeom(g) {
  const w = g.viewW, h = g.viewH;
  const sa = g.safe || { left: 0, right: 0, top: 0, bottom: 0 };
  const portrait = w < h * 1.05;
  const pad = portrait ? 12 : (h < 460 ? 12 : 18);
  const x0 = sa.left + pad, x1 = w - sa.right - pad, y1 = h - sa.bottom;
  let bandH, headerH;
  if (portrait) {
    bandH = Math.min(300, Math.max(208, Math.round(h * 0.42)));
    headerH = h < 560 ? 32 : 36;
  } else {
    bandH = Math.min(162, Math.max(126, Math.round(h * 0.39)));
    headerH = 32;
  }
  const y0 = y1 - bandH;
  const cardsTop = y0 + headerH + 2;
  const cardsH = Math.max(70, bandH - headerH - 10);
  return { w, h, sa, portrait, pad, x0, x1, y1, y0, bandH, headerH, cardsTop, cardsH };
}

function drawUpgradeStrip(game) {
  const lv = game.levelup;
  if (!lv || !lv.active) return;
  const ctx = game.ctx;
  const dpr = game.dpr || 1;
  const gm = upgradeStripGeom(game);
  const { w, h, x0, x1, y1, y0, headerH, cardsTop, cardsH, portrait } = gm;
  const tiny = !portrait && h < 460;

  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // 仅底部渐变带，无整屏压暗、无遮罩
  const bg = ctx.createLinearGradient(0, y0 - 34, 0, y1);
  bg.addColorStop(0, 'rgba(3,10,17,0)');
  bg.addColorStop(0.32, 'rgba(3,10,17,0.68)');
  bg.addColorStop(0.7, 'rgba(3,10,17,0.9)');
  bg.addColorStop(1, 'rgba(2,7,12,0.96)');
  ctx.fillStyle = bg;
  ctx.fillRect(0, y0 - 34, w, y1 - y0 + 34 + (gm.sa.bottom || 0) + 2);
  // 细金线
  const ln = ctx.createLinearGradient(x0, 0, x1, 0);
  ln.addColorStop(0, rgba(C.brass, 0.08));
  ln.addColorStop(0.18, rgba(C.brass, 0.62));
  ln.addColorStop(0.82, rgba(C.brass, 0.62));
  ln.addColorStop(1, rgba(C.brass, 0.08));
  ctx.fillStyle = ln;
  ctx.fillRect(x0, y0 - 1, x1 - x0, 1);
  // 轻浪线（克制）
  ctx.strokeStyle = rgba(C.wave, 0.14);
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = x0; x <= x1; x += 12) {
    const yy = y0 - 8 + Math.sin((x + (ui.time * 16)) * 0.045) * 2.2;
    if (x === x0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
  }
  ctx.stroke();

  // 标题与状态
  const title = lv.title || (lv.kind === 'pity' ? '保底进化' : (lv.kind === 'encounter' ? '潮中奇遇' : '潮涌三选一'));
  const notice = (lv.notice && lv.noticeT > 0) ? String(lv.notice) : '';
  const sub = notice || (lv.kind === 'pity' ? '形态质变 · 任选其一' : '选一张继续 · 战斗保持 20% 慢速');
  // 操作按钮
  const btns = [];
  const rb = lv.reroll || {};
  if (!lv.hideReroll && lv.kind !== 'encounter' && lv.kind !== 'pity' && !rb.used && (rb.free || rb.ad)) btns.push({ id: 'reroll', label: '重抽' });
  if (!lv.hideReroll && lv.kind !== 'encounter' && lv.kind !== 'pity') btns.push({ id: 'skip', label: '跳过' });
  const bw = portrait ? 56 : 62, bh = 32, bGap = 6;
  const btnRects = {};
  let right = x1;
  for (let i = btns.length - 1; i >= 0; i--) {
    const b = btns[i];
    btnRects[b.id] = { x: right - bw, y: y0 + 5, w: bw, h: bh };
    right -= bw + bGap;
  }
  const titleY = y0 + (portrait ? 21 : 22);
  setFont(ctx, portrait ? 15 : (tiny ? 14 : 16), { family: 'display', weight: 700 });
  ctx.fillStyle = notice ? C.brassHi : C.bone;
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  const titleMaxW = Math.max(80, right - x0 - 10);
  ctx.fillText(fitText(ctx, title, titleMaxW), x0, titleY);
  if (!portrait) {
    const tw = Math.min(titleMaxW, ctx.measureText(title).width);
    setFont(ctx, tiny ? 10 : 11, { weight: 500 });
    ctx.fillStyle = notice ? rgba(C.brassHi, 0.88) : rgba(C.bone, 0.5);
    const sx = x0 + tw + 16;
    if (right - sx > 120) ctx.fillText(fitText(ctx, sub, right - sx - 8), sx, titleY - 1);
  }
  for (const b of btns) {
    const r = btnRects[b.id];
    ctx.save();
    ctx.fillStyle = rgba(C.ink, 0.56);
    rr(ctx, r.x, r.y, r.w, r.h, 5); ctx.fill();
    ctx.strokeStyle = rgba(C.bone, 0.34); ctx.lineWidth = 1;
    rr(ctx, r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1, 5); ctx.stroke();
    setFont(ctx, tiny || portrait ? 11.5 : 12.5, { weight: 600 });
    ctx.fillStyle = rgba(C.bone, 0.86);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(b.label, r.x + r.w / 2, r.y + r.h / 2 + 1);
    ctx.restore();
  }

  // 卡片
  const gap = portrait ? 6 : (tiny ? 8 : 12);
  const centers = [];
  const cardRects = [];
  for (let i = 0; i < 3; i++) {
    let r;
    if (portrait) {
      const rh = (cardsH - gap * 2) / 3;
      r = { x: x0, y: cardsTop + i * (rh + gap), w: x1 - x0, h: rh };
    } else {
      const cw = (x1 - x0 - gap * 2) / 3;
      r = { x: x0 + i * (cw + gap), y: cardsTop, w: cw, h: cardsH };
    }
    cardRects.push(r);
    centers.push({ x: r.x + r.w / 2, y: r.y + r.h / 2 });
    const ch = (lv.choices && lv.choices[i]) || null;
    if (ch) drawUpgradeCard(game, ctx, lv, i, ch, r, portrait, tiny);
    else {
      ctx.fillStyle = rgba(C.ink, 0.4);
      rr(ctx, r.x, r.y, r.w, r.h, 6); ctx.fill();
    }
  }
  ctx.restore();

  const tapRects = {};
  if (btnRects.reroll) { const r = btnRects.reroll; tapRects.reroll = { x: r.x - 4, y: r.y - 6, w: r.w + 8, h: 44 }; }
  if (btnRects.skip) { const r = btnRects.skip; tapRects.skip = { x: r.x - 4, y: r.y - 6, w: r.w + 8, h: 44 }; }
  // 每张牌右上角「详情」小入口（点开后是整页详情，不是弹窗）
  const detailRects = [];
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  for (let i = 0; i < 3; i++) {
    const r = cardRects[i]; if (!r) { detailRects.push(null); continue; }
    const pw = portrait ? 54 : (tiny ? 38 : 44), ph = portrait ? 26 : (tiny ? 18 : 20);
    const pr = portrait
      ? { x: r.x + r.w - pw - 8, y: r.y + r.h / 2 - ph / 2, w: pw, h: ph }
      : { x: r.x + r.w - pw - 8, y: r.y + 8, w: pw, h: ph };
    ctx.fillStyle = 'rgba(6,16,24,0.82)';
    rr(ctx, pr.x, pr.y, pr.w, pr.h, ph / 2); ctx.fill();
    ctx.strokeStyle = rgba(C.brassHi, 0.55); ctx.lineWidth = 1;
    rr(ctx, pr.x + 0.5, pr.y + 0.5, pr.w - 1, pr.h - 1, ph / 2); ctx.stroke();
    setFont(ctx, portrait ? 12 : (tiny ? 9.5 : 10.5), { weight: 600 });
    ctx.fillStyle = rgba(C.brassHi, 0.95); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('详情', pr.x + pr.w / 2, pr.y + pr.h / 2 + 1);
    detailRects.push({ x: pr.x - 4, y: pr.y - 5, w: pr.w + 8, h: pr.h + 10 });
  }
  ctx.restore();
  lv._p26Rects = { cards: cardRects, centers, detail: detailRects, reroll: tapRects.reroll, skip: tapRects.skip, w, h, bandTop: y0 };
}

// ── 升级牌全屏详情页（不是弹窗：整页铺满，返回/选择都是页面按钮） ──
function p26WrapLines(ctx, text, maxW) {
  const out = []; const raw = String(text == null ? '' : text).split('\n');
  for (const para of raw) {
    let line = '';
    for (const ch of Array.from(para)) {
      const test = line + ch;
      if (line && ctx.measureText(test).width > maxW) { out.push(line); line = ch; }
      else line = test;
    }
    out.push(line);
  }
  return out;
}
function p26ViewText(view, lv, ch) {
  const ruleRaw = String((view && view.rule) || (ch && (ch.rule || ch.desc)) || '强化本局战力');
  const cut = ruleRaw.lastIndexOf('。');
  const rule = cut > 8 && ruleRaw.length - cut <= 14 ? ruleRaw.slice(0, cut) : ruleRaw;
  const chips = [];
  try { for (const d of (view && view.deltas) || []) { const t = d && d.parts ? d.parts.map((p) => p.t || '').join('') : String(d || ''); if (t) chips.push(t.trim()); } } catch (e) {  }
  let pathLine = '';
  try {
    const pth = view && view.path;
    if (pth && Array.isArray(pth.nodes)) pathLine = pth.nodes.map((n) => n.text || '').filter(Boolean).join(' → ');
    if (pth && pth.note) pathLine += (pathLine ? ' · ' : '') + pth.note;
  } catch (e) {  }
  return { rule, chips, pathLine };
}
function p26DetailGeometry(w, h) {
  const portrait = h > w * 1.08;
  const pad = portrait ? Math.max(20, w * 0.06) : Math.max(36, Math.min(72, w * 0.055));
  const top = portrait ? Math.max(20, h * 0.035) : Math.max(28, Math.min(50, h * 0.06));
  const bottom = portrait ? Math.max(18, h * 0.03) : Math.max(24, Math.min(40, h * 0.05));
  const btnH = portrait ? 50 : 48;
  const btns = portrait
    ? { back: { x: pad, y: h - bottom - btnH * 2 - 10, w: w - pad * 2, h: btnH }, pick: { x: pad, y: h - bottom - btnH, w: w - pad * 2, h: btnH } }
    : { back: { x: pad, y: h - bottom - btnH, w: 190, h: btnH }, pick: { x: w - pad - 240, y: h - bottom - btnH, w: 240, h: btnH } };
  return { portrait, pad, top, bottom, btnH, btns, contentBottom: (portrait ? btns.back.y : btns.back.y) - 12 };
}
function drawUpgradeDetailPage(game, D) {
  const lv = game.levelup, ctx = game.ctx, dpr = game.dpr || 1;
  const w = game.viewW || 960, h = game.viewH || 540;
  const ch = lv.choices && lv.choices[D.idx];
  if (!ch) { ui.upgradeDetail = null; return; }
  let view = null; try { view = lv._cardV2View(ch); } catch (e) {}
  if (!view) view = { name: ch.name || ch.title || '强化', levelText: '', rule: ch.rule || ch.desc || '', lineage: '', tags: [], iconIds: [], deltas: [], path: null };
  const T = p26ViewText(view, lv, ch);
  const G = p26DetailGeometry(w, h);
  const { portrait, pad, top, contentBottom } = G;
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  // 整页底：不透明深海色，完全替换战场，不是浮层
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#0a1620'); bg.addColorStop(0.55, '#08121a'); bg.addColorStop(1, '#050c12');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
  // 顶部细金线 + 页眉
  const ln = ctx.createLinearGradient(pad, 0, w - pad, 0);
  ln.addColorStop(0, rgba(C.brass, 0.05)); ln.addColorStop(0.5, rgba(C.brass, 0.55)); ln.addColorStop(1, rgba(C.brass, 0.05));
  ctx.fillStyle = ln; ctx.fillRect(pad, top, w - pad * 2, 1);
  setFont(ctx, portrait ? 13 : 14, { weight: 600 });
  ctx.fillStyle = rgba(C.brassHi, 0.9); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillText('潮涌三选一  ·  卡牌详情', pad, top + (portrait ? 26 : 30));
  ctx.fillStyle = rgba(C.bone, 0.45); ctx.textAlign = 'right';
  ctx.fillText('慢速展开已暂停，看完再选', w - pad, top + (portrait ? 26 : 30));

  let y = top + (portrait ? 62 : 78);
  // 图标 + 名称 + 等级
  const iconR = portrait ? 34 : 42;
  const ix = pad + iconR, iy = y + iconR;
  ctx.beginPath(); ctx.arc(ix, iy, iconR, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(14,28,38,0.92)'; ctx.fill();
  ctx.strokeStyle = rgba(C.brassHi, 0.55); ctx.lineWidth = 1.4; ctx.stroke();
  // 图标：用当前牌 iconIds 首个（由 p26 自身资源绘制）
  try {
    const iid = (view.iconIds && view.iconIds[0]) || null;
    const img = iid && game.images && game.images.get ? game.images.get(iid) : null;
    if (img && img.width) { ctx.save(); ctx.beginPath(); ctx.arc(ix, iy, iconR - 5, 0, Math.PI * 2); ctx.clip(); const s = Math.min(img.width, img.height); ctx.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, ix - iconR + 2, iy - iconR + 2, (iconR - 2) * 2, (iconR - 2) * 2); ctx.restore(); }
  } catch (e) {  }
  const tx = ix + iconR + (portrait ? 14 : 22);
  const tw = w - pad - tx;
  setFont(ctx, portrait ? 25 : Math.min(40, Math.max(30, w * 0.030)), { weight: 600 });
  ctx.fillStyle = rgba(C.bone, 0.97); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillText(String(view.name || '强化'), tx, y + (portrait ? 26 : 34), tw);
  setFont(ctx, portrait ? 13 : 17, { weight: 500 });
  ctx.fillStyle = rgba(C.brassHi, 0.92);
  const meta = [view.levelText || '', view.lineage || ''].filter(Boolean).join('  ·  ') || '本局强化';
  ctx.fillText(meta, tx, y + (portrait ? 50 : 64), tw);
  const tags = (view.tags || []).map((t) => (typeof t === 'string' ? t : (t && (t.text || t.label)) || '')).filter(Boolean).slice(0, 4).join(' / ');
  if (tags) { setFont(ctx, portrait ? 11.5 : 13, { weight: 500 }); ctx.fillStyle = rgba(C.bone, 0.55); ctx.fillText(tags, tx, y + (portrait ? 70 : 88), tw); }
  y += (portrait ? 96 : 112);
  // 一句话效果
  const bodyW = w - pad * 2;
  setFont(ctx, portrait ? 16 : 22, { weight: 500 });
  ctx.fillStyle = rgba(C.bone, 0.92); ctx.textAlign = 'left';
  const ruleLines = p26WrapLines(ctx, T.rule, bodyW);
  for (const lnTxt of ruleLines) { if (y > contentBottom - 40) break; ctx.fillText(lnTxt, pad, y); y += portrait ? 26 : 34; }
  y += portrait ? 12 : 14;
  // 具体数值 / 作用
  const section = (title, lines, accent) => {
    if (!lines.length || y > contentBottom - 30) return;
    setFont(ctx, portrait ? 13.5 : 16, { weight: 600 }); ctx.fillStyle = rgba(accent || C.brassHi, 0.92);
    ctx.fillText(title, pad, y); y += portrait ? 24 : 28;
    setFont(ctx, portrait ? 14 : 19, { weight: 500 }); ctx.fillStyle = rgba(C.bone, 0.86);
    for (const item of lines) {
      for (const lnTxt of p26WrapLines(ctx, item, bodyW - 16)) {
        if (y > contentBottom - 22) break;
        ctx.fillStyle = rgba(C.brassHi, 0.75); ctx.fillText('·', pad + 2, y);
        ctx.fillStyle = rgba(C.bone, 0.90); ctx.fillText(lnTxt, pad + 18, y);
        y += portrait ? 23 : 28;
      }
      if (y > contentBottom - 22) break;
    }
    y += portrait ? 10 : 12;
  };
  section('具体效果', T.chips.length ? T.chips : [T.rule], null);
  if (T.pathLine) section('路线 / 进化', [T.pathLine], C.brass);
  // 底部按钮
  const b = G.btns;
  if (b.back) {
    ctx.fillStyle = 'rgba(10,22,30,0.9)'; rr(ctx, b.back.x, b.back.y, b.back.w, b.back.h, 6); ctx.fill();
    ctx.strokeStyle = rgba(C.bone, 0.32); ctx.lineWidth = 1.2; rr(ctx, b.back.x + 0.5, b.back.y + 0.5, b.back.w - 1, b.back.h - 1, 6); ctx.stroke();
    setFont(ctx, portrait ? 15 : 17, { weight: 500 }); ctx.fillStyle = rgba(C.bone, 0.88); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('‹ 返回三选一', b.back.x + b.back.w / 2, b.back.y + b.back.h / 2 + 1);
  }
  if (b.pick) {
    const st = (() => { try { return lv._cardState(D.idx); } catch (e) { return 'available'; } })();
    const dis = st === 'locked' || st === 'evolved';
    ctx.fillStyle = dis ? 'rgba(60,66,72,0.8)' : rgba(C.brassHi, 0.95); rr(ctx, b.pick.x, b.pick.y, b.pick.w, b.pick.h, 6); ctx.fill();
    setFont(ctx, portrait ? 17 : 20, { weight: 600 }); ctx.fillStyle = dis ? 'rgba(200,200,200,0.6)' : '#0a141b'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(dis ? (st === 'locked' ? '未满足条件' : '已进化') : '选择此牌  →', b.pick.x + b.pick.w / 2, b.pick.y + b.pick.h / 2 + 1);
  }
  ctx.restore();
  D.rects = { back: b.back, pick: b.pick };
  D.portrait = portrait;
}

function drawUpgradeCard(game, ctx, lv, i, ch, r, portrait, tiny) {
  let view = null;
  try { view = lv._cardV2View(ch); } catch (e) { view = null; }
  if (!view) view = { name: ch.name || ch.title || ch.kind || ch.id || '强化', levelText: '', rule: ch.rule || ch.desc || '', iconIds: [] };
  const state = (() => { try { return lv._cardState(i); } catch (e) { return 'available'; } })();
  const locked = state === 'locked' || !!view.locked;
  const evolved = state === 'evolved' || !!view.evolved;
  const picked = state === 'selected' || state === 'unpicked';
  const name = String(view.name || ch.name || '强化');
  const rawRule = String(view.rule || ch.rule || ch.desc || '');
  // 规则只保留一句功能说明；去掉末尾“射程·拖拽·冷却”之类的参数尾巴
  const cut = rawRule.lastIndexOf('。');
  const rule = cut > 8 && rawRule.length - cut <= 14 ? rawRule.slice(0, cut) : rawRule;
  const lvTxt = String(view.levelText || '').trim();

  ctx.save();
  const isRow = portrait;
  ctx.fillStyle = locked ? rgba(C.ink, 0.62) : rgba(C.ink, 0.74);
  rr(ctx, r.x, r.y, r.w, r.h, isRow ? 7 : 8);
  ctx.fill();
  const border = picked ? rgba(C.bone, 0.14) : (locked ? rgba(C.cinnabar, 0.25) : (evolved ? rgba(C.brassHi, 0.8) : rgba(C.brass, 0.42)));
  ctx.strokeStyle = border; ctx.lineWidth = evolved ? 1.4 : 1;
  rr(ctx, r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1, isRow ? 7 : 8); ctx.stroke();
  if (evolved) {
    ctx.fillStyle = rgba(C.brassHi, 0.75);
    ctx.fillRect(r.x + (isRow ? 0 : 14), r.y + (isRow ? 10 : 0), isRow ? 2.5 : r.w - 28, isRow ? r.h - 20 : 2);
  }
  ctx.globalAlpha = picked ? 0.45 : (locked ? 0.55 : 1);

  // 图标
  const iconKey = (view.iconIds && (Array.isArray(view.iconIds) ? view.iconIds : [view.iconIds])[0]) || view.fallbackKey || '';
  let drew = false;
  if (iconKey) {
    const img = game.images && game.images.get ? game.images.get(String(iconKey)) : null;
    if (img) {
      if (isRow) {
        const ir = Math.min(22, r.h * 0.38);
        const cy = r.y + r.h / 2;
        fitImageContain(ctx, img, r.x + 10, cy - ir, ir * 2, ir * 2, { alpha: 0.95 });
        drew = true;
      } else {
        const ir = clamp(r.h * 0.14, 14, 22);
        fitImageContain(ctx, img, r.x + r.w / 2 - ir, r.y + 8, ir * 2, ir * 2, { alpha: 0.95 });
        drew = true;
      }
    }
  }
  if (!drew) {
    if (isRow) drawGlyphBadge(ctx, name.slice(0, 1), r.x + 32, r.y + r.h / 2, Math.min(20, r.h * 0.34), { color: locked ? C.cinnabar : C.brass });
    else drawGlyphBadge(ctx, name.slice(0, 1), r.x + r.w / 2, r.y + 26, clamp(r.h * 0.13, 14, 20), { color: locked ? C.cinnabar : C.brass });
  }

  if (isRow) {
    const smallRow = r.h < 64;
    const tx = r.x + (smallRow ? 54 : 60);
    const maxW = r.w - (tx - r.x) - 10;
    setFont(ctx, smallRow ? 12.5 : 15.5, { family: 'display', weight: 700 });
    ctx.fillStyle = locked ? rgba(C.bone, 0.66) : C.bone;
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    const nameShown = fitText(ctx, name, maxW - (lvTxt ? 56 : 0));
    const ny = r.y + (smallRow ? 16 : 23);
    ctx.fillText(nameShown, tx, ny);
    if (lvTxt) {
      const nw = ctx.measureText(nameShown).width;
      setFont(ctx, smallRow ? 9.5 : 10.5, { weight: 600, family: 'data' });
      ctx.fillStyle = rgba(C.brassHi, 0.86);
      ctx.fillText(fitText(ctx, lvTxt, Math.max(36, r.x + r.w - 8 - (tx + nw + 6))), tx + nw + 6, ny - 1);
    }
    setFont(ctx, smallRow ? 10.2 : 11.5, { weight: 500 });
    ctx.fillStyle = locked ? rgba(C.bone, 0.5) : rgba(C.bone, 0.82);
    const ruleTop = ny + (smallRow ? 13 : 17);
    const lines = wrapLines(ctx, rule || (locked ? '条件未满足' : ''), maxW, 2);
    lines.forEach((ln, k) => ctx.fillText(ln, tx, ruleTop + k * (smallRow ? 12 : 14.5)));
  } else {
    const cx = r.x + r.w / 2;
    const ir = clamp(r.h * 0.14, 14, 22);
    const nameY = r.y + 8 + ir * 2 + (r.h < 108 ? 12 : 15);
    setFont(ctx, r.h < 108 ? 13 : 15, { family: 'display', weight: 700 });
    ctx.fillStyle = locked ? rgba(C.bone, 0.66) : C.bone;
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(fitText(ctx, name, r.w - 16), cx, nameY);
    if (lvTxt && r.h >= 110) {
      setFont(ctx, 10, { weight: 600, family: 'data' });
      ctx.fillStyle = rgba(C.brassHi, 0.82);
      ctx.fillText(fitText(ctx, lvTxt, r.w - 20), cx, nameY + 13);
    }
    setFont(ctx, tiny ? 10.5 : 12, { weight: 500 });
    ctx.fillStyle = locked ? rgba(C.bone, 0.5) : rgba(C.bone, 0.84);
    const ruleTop = nameY + (r.h >= 110 && lvTxt ? 30 : 18);
    const lines = wrapLines(ctx, rule || (locked ? '条件未满足' : ''), r.w - 18, r.h >= 108 ? 2 : 1);
    lines.forEach((ln, k) => ctx.fillText(ln, cx, ruleTop + k * (tiny ? 13 : 15)));
  }
  ctx.restore();
}

function fitImageContain(ctx, img, x, y, w, h, opt = {}) {
  if (!img || !img.width || !img.height) return;
  const k = Math.min(w / img.width, h / img.height);
  const dw = img.width * k, dh = img.height * k;
  ctx.save();
  if (opt.alpha != null) ctx.globalAlpha *= opt.alpha;
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  ctx.restore();
}

// ───────────────────────── 菜单点击分发 ─────────────────────────
function isDetailPage(page = ui.page) {
  return page === 'codexDetail' || page === 'journalDetail' || page === 'help';
}
function scrollMaxForPage() {
  if (ui.page === 'codexDetail') return Math.max(0, ui._detailMax || 0);
  if (ui.page === 'journalDetail' || ui.page === 'help') return Math.max(0, ui.detailMax || 0);
  return Math.max(0, ui.scrollMax || 0);
}
function cycleShipFocus(menu, dir) {
  const roster = getRoster(menu);
  if (!roster.length) return;
  const n = roster.length;
  const cur = ui.page === 'prep' ? ui.prepFocus : ui.dockFocus;
  const next = ((cur + dir) % n + n) % n;
  if (ui.page === 'prep') {
    ui.prepFocus = next;
    menu.shipFocus = next;
  } else {
    ui.dockFocus = next;
    menu.shipFocus = next;
  }
  try { if (menu._shipStage) menu.shipStageView = menu._shipStage(); } catch (e) { /* */ }
  ui.scroll = 0;
  menu._lastSfx = 'ui_toggle';
}

function handleMenuHit(menu, h, g) {
  const d = (h && h.data) || {};
  switch (h.id) {
    case 'back': back(menu); return null;
    case 'nav': {
      const pg = d.page;
      if (!pg) return null;
      if (pg === 'prep') ui.prepFrom = 'home';
      go(menu, pg);
      return null;
    }
    case 'go-prep':
      ui.prepFrom = 'home';
      go(menu, 'prep');
      return null;
    case 'home-start':
      startDirect(menu);
      return null;

    // 海图
    case 'chart-node':
      if (d.id && REGIONS[d.id]) { ui.chartSel = d.id; ui.scroll = 0; menu._lastSfx = 'ui_toggle'; }
      return null;
    case 'chart-step': {
      const ids = regionIds();
      if (!ids.length) return null;
      const i = Math.max(0, ids.indexOf(ui.chartSel));
      ui.chartSel = ids[((i + (d.dir || 1)) % ids.length + ids.length) % ids.length];
      ui.scroll = 0; menu._lastSfx = 'ui_toggle';
      return null;
    }
    case 'chart-mode': ui.modesFrom = 'chart'; go(menu, 'modes'); return null;
    case 'chart-go': launchRegion(menu, ui.chartSel); return null;
    case 'chart-prep': ui.prepFrom = 'chart'; refreshPrep(menu); go(menu, 'prep'); return null;

    // 页签
    case 'tab':
      if (ui.page === 'dock') {
        ui.dockTab = String(d.value || 'ship'); ui.scroll = 0; menu._lastSfx = 'ui_toggle';
      } else if (ui.page === 'codex') {
        const n = parseInt(d.value, 10);
        if (Number.isFinite(n)) { ui.codexTab = n; ui.scroll = 0; menu._lastSfx = 'ui_toggle'; }
      } else if (ui.page === 'prep') {
        ui.prepTab = String(d.value) === 'voyage' ? 'voyage' : 'weapons'; ui.scroll = 0; menu._lastSfx = 'ui_toggle';
      }
      return null;

    // 船坞
    case 'dock-step': cycleShipFocus(menu, d.dir || 1); return null;
    case 'dock-use': {
      menu.shipFocus = ui.dockFocus;
      try { if (menu._shipUseFocused) menu._shipUseFocused(); } catch (e) { /* */ }
      const msg = menu._shipMsg || '已设为在用';
      setToast(msg);
      if (/^未解锁/.test(msg)) menu._lastSfx = 'ui_error';
      else { menu._lastSfx = 'ui_confirm'; ui.dockFocus = currentShip(menu).idx; }
      return null;
    }
    case 'dock-to-refit': ui.dockTab = 'refit'; ui.scroll = 0; menu._lastSfx = 'ui_btn'; return null;
    case 'refit-filter': ui.refitFilter = String(d.id || 'all'); ui.scroll = 0; menu._lastSfx = 'ui_toggle'; return null;
    case 'refit-item': {
      const roster = getRoster(menu);
      const ship = roster[ui.dockFocus] || roster[0];
      const def = P25_REFITS[d.id];
      if (!ship || !def) return null;
      if (!refitSlotOk(def, ship.id)) {
        setToast(`专属舰装 · 仅限 ${slotLabel(def, ship.name, ship.id)} 使用`);
        menu._lastSfx = 'ui_error'; return null;
      }
      const un = refitUnlocked(menu, d.id);
      if (!un || !un.ok) {
        setToast(`未解锁 · ${(un && un.text) || '继续航行后解锁'}`);
        menu._lastSfx = 'ui_error'; return null;
      }
      let res = null;
      try { res = p25ToggleRefit(ship.id, d.id, menu); } catch (e) { res = { ok: false, msg: '装备失败' }; }
      if (res && res.ok) { setToast(res.msg || '已更新舰装'); menu._lastSfx = 'ui_confirm'; }
      else { setToast((res && res.msg) || '无法装备'); menu._lastSfx = 'ui_error'; }
      return null;
    }
    case 'upgrade-buy': {
      if (!d.can) { setToast('遗物不足或已满级'); menu._lastSfx = 'ui_error'; return null; }
      let ok = false;
      try { ok = menu.meta && menu.meta.buy ? menu.meta.buy(d.id) : false; } catch (e) { ok = false; }
      setToast(ok ? '强化成功' : '遗物不足或已满级');
      menu._lastSfx = ok ? 'ui_confirm' : 'ui_error';
      return null;
    }

    // 图鉴
    case 'codex-tabpage': {
      const w = menu.w, h = menu.h;
      const portrait = w < h * 1.05;
      const tiny = h < 500 && !portrait;
      const perPage = portrait ? 3 : (tiny ? 4 : (w < 980 ? 4 : 5));
      const total = Math.max(1, d.total || 1);
      const page = Math.floor(ui.codexTab / perPage);
      const np = clamp(page + (d.dir || 1), 0, total - 1);
      ui.codexTab = np * perPage;
      ui.scroll = 0; menu._lastSfx = 'ui_toggle';
      return null;
    }
    case 'codex-row':
      openCodexDetail(menu, d.catIndex, d.rowIndex);
      return null;

    // 手记
    case 'journal-cat': ui.journalCat = d.cat || '全部'; ui.scroll = 0; menu._lastSfx = 'ui_toggle'; return null;
    case 'journal-row': {
      const j = (JOURNAL || []).find((x) => x && x.id === d.id);
      if (!j) return null;
      ui.detail = { kind: 'journal', journal: j };
      ui.stack.push({ page: 'journal', scroll: ui.scroll });
      ui.page = 'journalDetail';
      ui.scroll = 0; ui.detailScroll = 0;
      ui.trans = { dir: 1, t: 0, dur: 0.18 };
      menu._lastSfx = 'ui_btn';
      return null;
    }

    // 备战
    case 'prep-step': cycleShipFocus(menu, d.dir || 1); return null;
    case 'prep-use': {
      menu.shipFocus = ui.prepFocus;
      try { if (menu._shipUseFocused) menu._shipUseFocused(); } catch (e) { /* */ }
      const msg = menu._shipMsg || '已设为在用';
      setToast(msg);
      menu._lastSfx = /^未解锁/.test(msg) ? 'ui_error' : 'ui_confirm';
      refreshPrep(menu);
      return null;
    }
    case 'prep-mode': ui.modesFrom = 'prep'; go(menu, 'modes'); return null;
    case 'prep-page': {
      const pages = Math.max(1, d.pages || 1);
      ui.prepPage = clamp(((ui.prepPage || 0) + (d.dir || 1) + pages) % pages, 0, pages - 1);
      menu._lastSfx = 'ui_toggle';
      return null;
    }
    case 'prep-weapon': {
      let pool = [];
      try { pool = menu._prepPool ? menu._prepPool() : []; } catch (e) { pool = []; }
      const p = pool.find((x) => x && x.id === d.id) || null;
      if (!p) return null;
      const cur = (menu.meta && typeof menu.meta.starterWeapon === 'function') ? menu.meta.starterWeapon() : 'broadside';
      if (cur === d.id) { setToast(`当前初始武器就是 ${p.name || d.id} · 点别的切换`); menu._lastSfx = 'ui_toggle'; return null; }
      let r = null;
      try { r = menu.meta && menu.meta.setStarterWeapon ? menu.meta.setStarterWeapon(d.id) : false; } catch (e) { r = false; }
      if (r) { setToast(`初始武器已换 · ${p.name || d.id}（下一局开局生效）`); menu._lastSfx = 'ui_confirm'; }
      else { setToast('当前存档锁定，暂时不能切换'); menu._lastSfx = 'ui_error'; }
      return null;
    }
    case 'prep-voyage-row': {
      if (d.act === 'mode') { ui.modesFrom = 'prep'; go(menu, 'modes'); }
      else if (d.act === 'chart') {
        if (ui.stack.length) back(menu); else go(menu, 'chart', { replace: true });
      } else if (d.act === 'ship') {
        setToast('用船图两侧箭头切换船型');
        menu._lastSfx = 'ui_toggle';
      } else if (d.act === 'weapons') {
        ui.prepTab = 'weapons'; ui.prepPage = 0;
        menu._lastSfx = 'ui_toggle';
      }
      return null;
    }
    case 'prep-back': back(menu); return null;
    case 'prep-go': launchPrep(menu); return null;

    // 模式
    case 'mode-row': {
      const modes = menu.modes || [];
      const idx = modes.findIndex((m) => m && m.id === d.id);
      const m = idx >= 0 ? modes[idx] : null;
      if (!m) return null;
      const st = modeState(menu, m);
      if ((st && st.unlocked === false) || d.locked) {
        setToast(`未解锁 · ${(st && st.condition) || '完成前置航程后开放'}`);
        menu._lastSfx = 'ui_error'; return null;
      }
      menu.selectedMode = (m.id === 'solo' || m.mapEntry) ? -1 : idx;
      try { if (menu._normalizeMode) menu._normalizeMode(); } catch (e) { /* */ }
      setToast(`已选模式 · ${m.name || '单人清图'}`);
      menu._lastSfx = 'ui_confirm';
      return null;
    }
    case 'modes-ok': back(menu); return null;

    // 每日
    case 'daily-play': {
      const modes = menu.modes || [];
      const idx = modes.findIndex((m) => m && m.id === 'daily_tide');
      if (idx < 0) { setToast('每日潮汐暂未开放'); menu._lastSfx = 'ui_error'; return null; }
      const m = modes[idx];
      const st = modeState(menu, m);
      if (st && st.unlocked === false) {
        setToast(`未解锁 · ${st.condition || '完成前置航程后开放'}`);
        menu._lastSfx = 'ui_error'; return null;
      }
      menu.selectedMode = idx;
      setToast('今日潮汐 · 启航');
      startDirect(menu);
      return null;
    }
    case 'daily-claim': {
      let got = null;
      try { got = menu.daily && menu.daily.claimAll ? menu.daily.claimAll() : null; } catch (e) { got = null; }
      if (got && got.relics) {
        try { menu.meta && menu.meta.addRelics && menu.meta.addRelics(got.relics); } catch (e) { /* */ }
        setToast(`已领取 · 遗物 +${got.relics}`);
        menu._lastSfx = 'ui_confirm';
      } else {
        setToast('暂无可领取的每日奖励');
        menu._lastSfx = 'ui_error';
      }
      return null;
    }

    // 联机
    case 'lobby-mode': {
      menu.lobbyMode = d.mode === 'pvp' ? 'pvp' : 'coop';
      menu.netError = '';
      menu._lastSfx = 'ui_toggle';
      return null;
    }
    case 'lobby-retry': {
      const net = menu.net;
      if (net && net.retry) { menu.netError = ''; menu.netState = 'connecting'; net.retry(); menu._lastSfx = 'ui_btn'; }
      else { setToast('联机服务未就绪 · 稍后再试'); menu._lastSfx = 'ui_error'; }
      return null;
    }
    case 'lobby-quick':
    case 'lobby-create':
    case 'lobby-refresh': {
      const net = menu.net;
      if (!net) { setToast('联机服务未就绪 · 稍后再试'); menu._lastSfx = 'ui_error'; return null; }
      if (!net.connected) {
        menu.netError = '联机服未连接，先点「重连」';
        menu._lastSfx = 'ui_error'; return null;
      }
      menu.netError = '';
      try {
        if (h.id === 'lobby-quick') net.quickMatch(menu.lobbyMode || 'coop');
        else if (h.id === 'lobby-create') net.createRoom(menu.lobbyMode || 'coop');
        else net.listRooms();
      } catch (e) { menu.netError = '联机请求失败 · 稍后重试'; }
      menu._lastSfx = 'ui_btn';
      return null;
    }
    case 'lobby-join': {
      const net = menu.net;
      if (!net || !net.connected) { menu.netError = '联机服未连接，先点「重连」'; menu._lastSfx = 'ui_error'; return null; }
      const code = d.code;
      if (!code) return null;
      menu.netError = '';
      try { net.joinRoom(code); } catch (e) { menu.netError = '加入失败 · 稍后重试'; }
      menu._lastSfx = 'ui_btn';
      return null;
    }
    case 'lobby-start': {
      const room = menu.onlineRoom || (menu.net && menu.net.room) || null;
      if (room && room.status === 'playing') return 'online';
      const role = menu.myRole || (menu.net && menu.net.role) || (room && room.role);
      if (role === 'host') {
        try { menu.net && menu.net.startMatch && menu.net.startMatch(); } catch (e) { /* */ }
        menu._lastSfx = 'ui_confirm';
      } else {
        setToast('等待房主开始对局'); menu._lastSfx = 'ui_toggle';
      }
      return null;
    }
    case 'lobby-enter': {
      const room = menu.onlineRoom || (menu.net && menu.net.room) || null;
      if ((room && room.status === 'playing') || (menu.net && menu.net.playing)) return 'online';
      setToast('对局还未开始'); menu._lastSfx = 'ui_toggle';
      return null;
    }
    case 'lobby-leave': {
      try { menu.net && menu.net.leaveRoom && menu.net.leaveRoom(); } catch (e) { /* */ }
      menu.onlineRoom = null; menu.myRole = null; menu.netError = '';
      setToast('已离开房间'); menu._lastSfx = 'ui_cancel';
      return null;
    }

    // 设置
    case 'setting-row': {
      const row = d.row;
      const st = menu.settings;
      if (!row || !st) return null;
      if (row.act === 'help') { go(menu, 'help'); return null; }
      if (row.act === 'vol') {
        st.cycleVolume(row.key);
        setToast(`${row.label} · ${(menu._volumeLabel && menu._volumeLabel(row.key)) || st.volumeLabel(row.key)}`);
        menu._lastSfx = 'ui_toggle'; return null;
      }
      if (row.act === 'quality') {
        st.cycleQuality();
        setToast(`画质 · ${st.qualityLabel()}`);
        menu._lastSfx = 'ui_toggle'; return null;
      }
      if (row.act === 'text') {
        st.cycleText();
        setToast(`文字大小 · ${st.textLabel()}`);
        menu._lastSfx = 'ui_toggle'; return null;
      }
      if (row.act === 'toggle') {
        st.toggle(row.key);
        const on = row.key === 'vibrate' ? (st.data && st.data.vibrate !== false) : !!(st.data && st.data[row.key]);
        setToast(`${row.label} · ${on ? '开启' : '关闭'}`);
        menu._lastSfx = 'ui_toggle'; return null;
      }
      return null;
    }
    default:
      return null;
  }
}

function drawP26Page(menu, ctx) {
  ui.hits.length = 0;
  ui.hitBounds = null;
  ui.time = nowSec();
  const page = ui.page;
  const kind = page === 'home' ? 'home' : (page === 'chart' ? 'chart' : (page === 'dock' ? 'dock' : 'page'));
  drawSceneBg(menu, ctx, kind);
  const k = clamp((ui.trans.t || 1) / (ui.trans.dur || 0.2), 0, 1);
  const fading = k < 1;
  if (fading) {
    ctx.save();
    ctx.globalAlpha = 0.3 + 0.7 * easeOut(k);
  }
  if (page === 'home') drawHome(menu, ctx);
  else if (page === 'chart') drawChart(menu, ctx);
  else if (page === 'dock') drawDock(menu, ctx);
  else if (page === 'codex') drawCodex(menu, ctx);
  else if (page === 'codexDetail') drawCodexDetail(menu, ctx);
  else if (page === 'journal') drawJournal(menu, ctx);
  else if (page === 'journalDetail') drawJournalDetail(menu, ctx);
  else if (page === 'prep') drawPrep(menu, ctx);
  else if (page === 'modes') drawModes(menu, ctx);
  else if (page === 'daily') drawDaily(menu, ctx);
  else if (page === 'lobby') drawLobby(menu, ctx);
  else if (page === 'settings') drawSettings(menu, ctx);
  else if (page === 'help') drawHelp(menu, ctx);
  else drawHome(menu, ctx);
  if (fading) ctx.restore();
  drawToast(ctx, menu);
}

// ───────────────────────── 原型安装 ─────────────────────────
let p26Installed = false;

export function installP26() {
  if (p26Installed) return;
  p26Installed = true;

  // P25 主菜单的「舰装坞 · 归墟」胶囊与旧弹层入口由 P26 船坞整页接管：隐藏旧入口、拦截旧菜单点击。
  try {
    P25UI._renderMenuEntry = function p26NoHubEntry() {};
    const origP25Tap = P25UI.tap;
    P25UI.tap = function p26P25Tap(game, x, y, primary) {
      if (game && game.scene === 'menu') {
        if (P25UI.hub && P25UI.hub.open) P25UI.hub.open = false;
        const saved = this._menuModalOpen;
        this._menuModalOpen = () => true;
        try { return origP25Tap.call(this, game, x, y, primary); }
        finally { this._menuModalOpen = saved; }
      }
      return origP25Tap.call(this, game, x, y, primary);
    };
  } catch (e) { /* */ }

  const origMenuRender = Menu.prototype.render;
  const origMenuUpdate = Menu.prototype.update;
  const origMenuOnTap = Menu.prototype.onTap;
  const origMenuRawStart = Menu.prototype.onRawStart;
  const origMenuRawMove = Menu.prototype.onRawMove;
  const origMenuRawEnd = Menu.prototype.onRawEnd;
  const origMenuWheel = Menu.prototype.onWheel;

  Menu.prototype.render = function p26MenuRender(ctx) {
    try { if (P25UI.hub && P25UI.hub.open) P25UI.hub.open = false; } catch (e) { /* */ }
    try { warmAssets(this); } catch (e) { /* */ }
    ui.time = nowSec();
    try {
      drawP26Page(this, ctx);
    } catch (e) {
      try { console.error('[P26UI render]', e); } catch (e2) { /* */ }
      if (ui.page !== 'home') { ui.page = 'home'; ui.stack = []; }
      try {
        ctx.save();
        drawSceneBg(this, ctx, 'home');
        drawHome(this, ctx);
        ctx.restore();
      } catch (e3) { /* */ }
    }
  };

  Menu.prototype.update = function p26MenuUpdate(dt) {
    this.time = (this.time || 0) + (dt || 0);
    ui.time = nowSec();
    if (ui.trans && ui.trans.t < (ui.trans.dur || 0.2)) ui.trans.t = Math.min(ui.trans.dur || 0.2, (ui.trans.t || 0) + (dt || 0));
  };

  Menu.prototype.onTap = function p26MenuOnTap(x, y) {
    const sa = this.safe || { top: 0, left: 0 };
    const px = x - sa.left, py = y - sa.top;
    const h = hitAt(px, py);
    if (!h) return null;
    const data = h.data || {};
    ui.pressed = { id: h.id, value: data.value != null ? data.value : (data.id != null ? data.id : ''), t: nowSec() };
    this._lastSfx = 'ui_btn';
    return handleMenuHit(this, h, this._p26game || null);
  };

  const rawPoint = (menu, x, y) => {
    const sa = menu.safe || { top: 0, left: 0 };
    return { x: x - sa.left, y: y - sa.top };
  };
  Menu.prototype.onRawStart = function p26RawStart(x, y, id) {
    const p = rawPoint(this, x, y);
    const detail = isDetailPage();
    ui.drag = {
      x0: p.x, y0: p.y, ly: p.y, moved: false, t0: Date.now(),
      key: detail ? 'detailScroll' : 'scroll',
      base: detail ? (ui.detailScroll || 0) : (ui.scroll || 0),
    };
  };
  Menu.prototype.onRawMove = function p26RawMove(x, y, id) {
    const g = ui.drag;
    if (!g) return;
    const p = rawPoint(this, x, y);
    const dx = p.x - g.x0, dy = p.y - g.y0;
    if (!g.moved && Math.sqrt(dx * dx + dy * dy) > 8) g.moved = true;
    if (g.moved) {
      const max = scrollMaxForPage();
      const nv = clamp(g.base - dy, 0, max);
      if (g.key === 'detailScroll') ui.detailScroll = nv;
      else ui.scroll = nv;
      g.ly = p.y;
    }
  };
  Menu.prototype.onRawEnd = function p26RawEnd(x, y, id) {
    const g = ui.drag;
    ui.drag = null;
    const moved = !!(g && g.moved);
    if (!moved) ui.pressed = null;
    return moved;
  };
  Menu.prototype.onWheel = function p26Wheel(dx, dy, cx, cy) {
    const detail = isDetailPage();
    const max = scrollMaxForPage();
    const cur = detail ? (ui.detailScroll || 0) : (ui.scroll || 0);
    const nv = clamp(cur + (dy || 0) * 0.6, 0, max);
    if (detail) ui.detailScroll = nv; else ui.scroll = nv;
    return true;
  };

  // ── 暂停整页 ──
  Game.prototype._renderPauseOverlay = function p26RenderPause(ctx, w, h) {
    try { drawP26Pause(ctx, this); } catch (e) { /* */ }
  };
  Game.prototype._pauseTap = function p26PauseTap(x, y) {
    const b = this._pauseBtns;
    if (!b) return;
    const inR = (r) => r && x >= r.x - 6 && x <= r.x + r.w + 6 && y >= r.y - 6 && y <= r.y + r.h + 6;
    if (inR(b.continue)) { this.closePause(true); return; }
    if (inR(b.menu)) {
      this.paused = false;
      this._pauseBtns = null;
      if (this.input) this.input.reset();
      if (this.sound) this.sound.play('ui_cancel');
      this._toMenu();
    }
  };

  // ── 返回标题 / 再来一局 ──
  const origToMenu = Game.prototype._toMenu;
  Game.prototype._toMenu = function p26ToMenu() {
    this._p26Pick = false;
    try { if (this.levelup) this.levelup._hardClose(); } catch (e) { /* */ }
    const r = origToMenu.apply(this, arguments);
    try {
      this._worldRegion = null; this._worldStyle = null; this._worldTide = 0; this._worldQuick = false;
      if (this.menu) resetHome();
    } catch (e) { /* */ }
    return r;
  };
  // WorldGame 覆写了 _toMenu / _prepareAgain：必须在其子类原型上再包一层，避免又跳回旧世界图或旧备战
  const origBaseToMenu = origToMenu;
  const origWGToMenu = WorldGame.prototype._toMenu;
  WorldGame.prototype._toMenu = function p26WGToMenu() {
    const r = origWGToMenu.apply(this, arguments);
    if (this.scene !== 'menu') {
      try { origBaseToMenu.call(this); } catch (e) { /* */ }
    }
    this._worldRegion = null; this._worldStyle = null; this._worldTide = 0; this._worldQuick = false; this._keepWorldForPrep = false;
    try { if (this.menu) resetHome(); } catch (e) { /* */ }
    return r;
  };
  WorldGame.prototype._prepareAgain = function p26WGPrepareAgain() {
    this._keepWorldForPrep = false;
    this._toMenu();
    if (this.menu) startDirect(this.menu);
  };
  Game.prototype._prepareAgain = function p26PrepareAgain() {
    this._toMenu();
    if (this.menu) startDirect(this.menu);
  };

  // ── 结算整页 ──
  Result.prototype.render = function p26ResultRender(ctx) {
    try { drawP26Result(ctx, this); }
    catch (e) {
      try { console.error('[P26UI result]', e); } catch (e2) { /* */ }
    }
  };
  Result.prototype.onTap = function p26ResultTap(x, y) {
    if (!this.active || !this.stats) return null;
    const hits = this._p26Hits || [];
    for (let i = hits.length - 1; i >= 0; i--) {
      const r = hits[i];
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return r.id;
    }
    return null;
  };

  // ── 战斗内升级带 ──
  const origOpenChoices = Game.prototype._openChoices;
  if (origOpenChoices) {
    Game.prototype._openChoices = function p26OpenChoices() {
      if (this.levelup) this.levelup._p26game = this;
      const r = origOpenChoices.apply(this, arguments);
      if (this.levelup && this.levelup.active) this._p26Pick = true;
      return r;
    };
  }
  const origLvOpen = LevelUp.prototype.open;
  LevelUp.prototype.open = function p26LvOpen() {
    this._p26Rects = null;
    const r = origLvOpen.apply(this, arguments);
    if (this._p26game) this._p26game._p26Pick = true;
    return r;
  };
  const origLvClose = LevelUp.prototype.close;
  LevelUp.prototype.close = function p26LvClose() {
    if (this._p26game) this._p26game._p26Pick = false;
    this._p26Rects = null;
    return origLvClose.apply(this, arguments);
  };
  const origLvHardClose = LevelUp.prototype._hardClose;
  LevelUp.prototype._hardClose = function p26LvHardClose() {
    if (this._p26game) this._p26game._p26Pick = false;
    this._p26Rects = null;
    ui.upgradeDetail = null;
    return origLvHardClose.apply(this, arguments);
  };

  const origLvTap = LevelUp.prototype.onTap;
  LevelUp.prototype.onTap = function p26LvTap(x, y) {
    if (!(this.active && this._p26game && this._p26game._p26Pick && this._p26Rects)) {
      return origLvTap.call(this, x, y);
    }
    const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    if (now < (this._suppressTapUntil || 0)) return -1;
    if (this.gate > 0) return -1;
    const R = this._p26Rects;
    const inR = (r) => !!r && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
    const D = ui.upgradeDetail;
    if (D && D.game === this._p26game && D.rects) {
      if (inR(D.rects.back)) { ui.upgradeDetail = null; this._suppressTapUntil = now + 140; return -1; }
      if (inR(D.rects.pick)) {
        const k = D.idx, ck = this.choices && this.choices[k];
        if (!ck) { ui.upgradeDetail = null; return -1; }
        const stk = this._cardState(k);
        if (stk === 'locked' || stk === 'evolved') { this.notice = stk === 'locked' ? '未满足进化条件' : '已进化 · 形态质变'; this.noticeT = 1.6; return -1; }
        if (this.pickedSet.has(k) || ck.picked) { this.notice = '这张已选过 · 换个方向'; this.noticeT = 1.6; return -1; }
        ui.upgradeDetail = null; this._suppressTapUntil = now + 140;
        this._press = { idx: k, t: 0.1 };
        return k;
      }
      return -1;
    }
    if (Array.isArray(R.detail)) {
      for (let k = 0; k < R.detail.length; k++) {
        if (inR(R.detail[k]) && this.choices && this.choices[k]) {
          ui.upgradeDetail = { game: this._p26game, idx: k, rects: null };
          this._suppressTapUntil = now + 160;
          return -1;
        }
      }
    }
    if (inR(R.reroll)) {
      const rr0 = this.reroll || {};
      if (this.picksLeft < this.picksRequired) { this.notice = '已选 1 张 · 本面板不能重抽'; this.noticeT = 1.8; return -1; }
      if (!rr0.used && (rr0.free || rr0.ad)) return 'reroll';
      this.notice = rr0.used ? '本局已重抽 · 不能再换' : '此刻不能重抽 · 继续航行';
      this.noticeT = 1.8;
      return -1;
    }
    if (inR(R.skip)) {
      if (this.picksLeft < this.picksRequired) { this.notice = '已选 1 张 · 本面板不能跳过'; this.noticeT = 1.8; return -1; }
      return 'skip';
    }
    let i = -1;
    for (let k = 0; k < R.cards.length; k++) if (inR(R.cards[k])) { i = k; break; }
    if (i >= 0) {
      const ch = this.choices && this.choices[i];
      if (!ch) return -1;
      if (this.pickedSet.has(i) || ch.picked) {
        this.notice = '这张已选过 · 换个方向'; this.noticeT = 1.6;
        this._deny = { idx: i, t: 0.18 };
        if (this.sound) this.sound.play('cardDeny');
        return -1;
      }
      const st = this._cardState(i);
      if (st === 'locked' || st === 'evolved') {
        this.notice = st === 'locked' ? '未满足进化条件' : '已进化 · 形态质变';
        this.noticeT = 1.6;
        this._deny = { idx: i, t: 0.18 };
        if (this.sound) this.sound.play('cardDeny');
        return -1;
      }
      this._press = { idx: i, t: 0.1 };
      return i;
    }
    return -1;
  };
  LevelUp.prototype.onRawStart = function p26LvRawStart() { /* 升级带不滚动、不拖动 */ };
  LevelUp.prototype.onRawMove = function p26LvRawMove() { /* no-op */ };
  LevelUp.prototype.onRawEnd = function p26LvRawEnd() { return -1; };

  // P26 直接开打：跳过 2.8–5.4 秒开场标题/镜头冲量，3 秒内看见船、敌群与炮火
  const origShowRunIntro = Game.prototype._showRunIntro;
  if (typeof origShowRunIntro === 'function') {
    Game.prototype._showRunIntro = function p26ShowRunIntro() {
      if (this._p26SkipIntro) { this._p26SkipIntro = false; return false; }
      return origShowRunIntro.apply(this, arguments);
    };
  }

  // 外层 update：升级条显示期间以 0.2× 慢速推进，同时冻结新的选卡弹层
  const origGameUpdate = Game.prototype.update;
  Game.prototype.update = function p26GameUpdate(dt) {
    const g = this;
    if (g.menu) g.menu._p26game = g;
    if (g.levelup) g.levelup._p26game = g;
    if (g.result) g.result._p26game = g;
    const lv = g.levelup;
    if (g.scene === 'game' && lv && lv.active && g._p26Pick && !g.paused && !(g.result && g.result.active)) {
      lv.active = false;
      const savedOpen = g._openChoices;
      g._openChoices = function () {};
      let failed = null;
      try {
        origGameUpdate.call(g, (dt || 0) * 0.2);
      } catch (e) { failed = e; }
      finally {
        g._openChoices = savedOpen;
        const alive = g.scene === 'game' && !g.paused && !(g.result && g.result.active) && lv;
        if (alive) {
          lv.active = true;
          // 选卡带自身的入场 gate / 提示计时按真实时间推进，避免 0.2× 慢速下点不动
          try { lv.update(dt || 0); } catch (e) { /* */ }
        }
        else {
          g._p26Pick = false;
          try { lv._hardClose(); } catch (e) { /* */ }
        }
      }
      if (failed) throw failed;
      return;
    }
    return origGameUpdate.call(g, dt);
  };

  // 外层 render：升级条期间不画旧弹窗遮罩，只画真实战场 + HUD + 底部潮涌带
  const origContractRender = ContractGame.prototype.render;
  ContractGame.prototype.render = function p26GameRender() {
    const g = this;
    if (g.menu) g.menu._p26game = g;
    if (g.levelup) g.levelup._p26game = g;
    if (g.result) g.result._p26game = g;
    const lv = g.levelup;
    if (g.scene === 'game' && lv && lv.active && g._p26Pick && !g.paused && !(g.result && g.result.active)) {
      lv.active = false;
      let failed = null;
      try { origContractRender.call(g); }
      catch (e) { failed = e; }
      finally { lv.active = true; }
      if (failed) throw failed;
      if (g.scene === 'game' && lv.active && g._p26Pick) {
        try {
          if (ui.upgradeDetail && ui.upgradeDetail.game === g) drawUpgradeDetailPage(g, ui.upgradeDetail);
          else drawUpgradeStrip(g);
        }
        catch (e) {
          try { console.error('[P26UI strip]', e); } catch (e2) { /* */ }
          lv.active = true;
        }
      }
      return;
    }
    return origContractRender.call(g);
  };

  // 调试接口 + 初始主页状态同步
  try {
    if (typeof window !== 'undefined') {
      window.__P26 = {
        ui, install: installP26,
        go: (page) => { const g = window.__game; if (g && g.menu) go(g.menu, page); return ui.page; },
        home: () => { const g = window.__game; if (g && g.menu) resetHome(); return ui.page; },
        setShip: (i) => { const g = window.__game; const ro = getRoster(g.menu); ui.dockFocus = clamp(i | 0, 0, ro.length - 1); ui.prepFocus = ui.dockFocus; },
        reset: () => { const g = window.__game; if (g && g.menu) resetHome(); },
      };
    }
  } catch (e) { /* */ }
  const g0 = (typeof window !== 'undefined' && window.__game) ? window.__game : null;
  if (g0 && g0.menu) { g0.menu._p26game = g0; resetHome(); }
  ui.readyHome = true;
}

// 供 p26.js 直接调用（模块加载即安装）
installP26();
export { ui as P26UI_STATE, resetHome as p26ResetHome };
