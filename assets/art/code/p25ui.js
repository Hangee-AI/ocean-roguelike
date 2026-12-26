// P25 界面：舰装坞（滚动/滑动/点击展开）、远征营地、首次发现说明、P25 战斗特效绘制。
// 全部沿用 B「长夜灯下」冷暗海 + 暖灯金 + 朱红点色与 Night 字体，不使用旧青绿金边卡片。
import { CONFIG } from '../../../js/config.js';
import { ITEM_ORDER, MAP_ORDER, BOSS_ORDER, WEAPON_ORDER, PASSIVE_ORDER, EVOLUTIONS, FISH_ORDER } from '../../../js/codexdata.js';
import { ACHIEVEMENTS } from '../../../js/achievements.js';
import {
  P25_REFITS, P25_REFIT_ORDER, P25_DATA, P25_CONTRACTS, P25_ITEMS, P25_ITEMS as P25_ITEM_IDS, P25_SHIPS, P25_ENEMIES, P25_AFFIXES,
  p25RefitUnlock, P25_DATA as DATA,
} from './p25data.js';
import {
  p25Equipped, p25ToggleRefit, p25Progress, p25RefitsStore, p25GameState, p25Ring,
  writeJson, readJson, EXP_KEY, mapStyleOf,
} from './p25core.js';
import { p25CampPick, p25CampContinue, p25CampExit, p25ResumeExpedition, readCamp, p25Seen, p25MarkSeen, p25SaveCamp } from './p25game.js';

const BG = '#07121b', BG2 = '#0c1c29', CARD = 'rgba(14,30,43,0.94)', CARD2 = 'rgba(20,40,56,0.96)';
const INK = '#e9e2cf', DIM = '#93a7b2', FAINT = '#617581', GOLD = '#d9b876', GOLD_HI = '#f2d49a', RED = '#c6584a', WAVE = '#7fc0d0';
const PANEL_FONT = "'Night WenKai', 'LXGW WenKai', serif";
const BODY_FONT = "'Night MiSans', 'LXGW WenKai', sans-serif";

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function hit(r, x, y) { return r && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h; }
function wrapText(ctx, text, maxW, maxLines = 99) {
  const out = []; let line = '';
  for (const ch of String(text || '')) {
    if (ch === '\n') { out.push(line); line = ''; if (out.length >= maxLines) break; continue; }
    const test = line + ch;
    if (ctx.measureText(test).width > maxW && line) { out.push(line); line = ch; if (out.length >= maxLines) break; } else line = test;
  }
  if (line && out.length < maxLines) out.push(line);
  return out;
}
function rr(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function panel(ctx, x, y, w, h, active = false) {
  ctx.save();
  rr(ctx, x, y, w, h, 12); ctx.fillStyle = active ? CARD2 : CARD; ctx.fill();
  ctx.strokeStyle = active ? 'rgba(242,212,154,0.8)' : 'rgba(217,184,118,0.24)'; ctx.lineWidth = active ? 1.6 : 1;
  rr(ctx, x + 0.5, y + 0.5, w - 1, h - 1, 12); ctx.stroke();
  ctx.restore();
}
function btn(ctx, x, y, w, h, label, opts = {}) {
  const dis = !!opts.disabled;
  ctx.save();
  rr(ctx, x, y, w, h, opts.r || 10);
  ctx.fillStyle = dis ? 'rgba(30,44,56,0.6)' : (opts.primary ? 'rgba(198,88,74,0.9)' : 'rgba(217,184,118,0.12)');
  ctx.fill();
  ctx.strokeStyle = dis ? 'rgba(120,140,152,0.25)' : (opts.primary ? 'rgba(240,170,150,0.85)' : 'rgba(217,184,118,0.55)'); ctx.lineWidth = 1;
  rr(ctx, x + 0.5, y + 0.5, w - 1, h - 1, opts.r || 10); ctx.stroke();
  ctx.fillStyle = dis ? FAINT : (opts.primary ? '#fff3e2' : GOLD_HI);
  ctx.font = `600 ${opts.size || 13}px ${BODY_FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + h / 2 + 0.5);
  ctx.restore();
}
function icon(images, ctx, id, x, y, size) {
  let im = null;
  try { im = images && images.get && images.get(id); } catch (e) { im = null; }
  if (im) { ctx.drawImage(im, x, y, size, size); return true; }
  return false;
}
function tag(ctx, text, x, y, color = GOLD) {
  ctx.font = `10px ${BODY_FONT}`; const w = ctx.measureText(text).width + 12;
  rr(ctx, x, y, w, 18, 9); ctx.fillStyle = 'rgba(217,184,118,0.12)'; ctx.fill();
  ctx.strokeStyle = color; ctx.globalAlpha = 0.55; rr(ctx, x + 0.5, y + 0.5, w - 1, 17, 9); ctx.stroke(); ctx.globalAlpha = 1;
  ctx.fillStyle = color; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(text, x + 6, y + 9.5);
  return w;
}

const ui = {
  hub: null,         // { open, tab, shipIdx, expanded, scroll, maxScroll, hot:[], ... }
  drag: null,
  _hooks: false,
};
export const P25UI = {
  get state() { return ui; },
  // ── 生命周期：主菜单按钮 + 全局滚轮/拖动 ──
  ensureHooks() {
    if (ui._hooks || typeof window === 'undefined') return;
    ui._hooks = true;
    window.addEventListener('wheel', (e) => {
      const h = ui.hub; if (!h || !h.open) return;
      h.scroll = clamp((h.scroll || 0) + (e.deltaY || 0) * 0.85, 0, h.maxScroll || 0);
      e.preventDefault();
    }, { passive: false });
    window.addEventListener('pointerdown', (e) => {
      const h = ui.hub; if (!h || !h.open) return;
      ui.drag = { x: e.clientX, y: e.clientY, s: h.scroll || 0, moved: false };
    });
    window.addEventListener('pointermove', (e) => {
      const h = ui.hub; if (!h || !h.open || !ui.drag) return;
      const dy = e.clientY - ui.drag.y;
      if (Math.abs(dy) > 6) ui.drag.moved = true;
      h.scroll = clamp(ui.drag.s - dy * (h.dragK || 1), 0, h.maxScroll || 0);
      h.dragging = ui.drag.moved;
    });
    window.addEventListener('pointerup', () => { if (ui.hub) ui.hub.dragging = false; ui.drag = null; });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && ui.hub && ui.hub.open) ui.hub.open = false;
      if (!ui.hub || !ui.hub.open) return;
      const h = ui.hub;
      if (e.key === 'ArrowDown' || e.key === 'PageDown') { h.scroll = clamp((h.scroll || 0) + 150, 0, h.maxScroll || 0); e.preventDefault(); }
      if (e.key === 'ArrowUp' || e.key === 'PageUp') { h.scroll = clamp((h.scroll || 0) - 150, 0, h.maxScroll || 0); e.preventDefault(); }
    });
  },
  currentGame: null,

  // ── 打开舰装坞（主菜单）──
  openHub(game, tab = 'refit') {
    this.ensureHooks();
    const menu = game.menu;
    let shipIdx = 0;
    try { const id = menu.currentShipId ? menu.currentShipId() : 'sail'; const i = CONFIG.ships.findIndex((s) => s.id === id); if (i >= 0) shipIdx = i; } catch (e) {  }
    ui.hub = { open: true, tab, shipIdx, expanded: null, scroll: 0, maxScroll: 0, hot: [], tabPulse: Date.now(), dragK: 1, game, msg: '', msgT: 0, tabAnim: 1 };
    this.currentGame = game;
    try { if (game.sound) game.sound.play('p25_discover'); } catch (e) {  }
  },
  closeHub() { if (ui.hub) ui.hub.open = false; },
  setHubMsg(text, sec = 2.4) { if (ui.hub) { ui.hub.msg = text; ui.hub.msgT = sec; } },
  _switchTab(game, h, tab) {
    if (h.tab === tab) return; h.tab = tab; h.scroll = 0; h.maxScroll = 0; h.expanded = null; h.tabAnim = 0;
    try { game.sound && game.sound.play('ui'); } catch (e) {  }
  },
  // 菜单主界面的入口按钮矩形（在主菜单右下角，避开底部主按钮）
  _menuHubBtn(game) {
    const menu = game.menu; const w = game.viewW || menu.w || 1280, h = game.viewH || menu.h || 720;
    const portrait = !!(menu._portrait || w < h);
    const bw = portrait ? Math.min(148, w - 24) : 168, bh = 38;
    return { x: w - bw - (portrait ? 12 : 22), y: portrait ? 72 : 20, w: bw, h: bh };
  },

  // ── 点击分发：优先于原 Menu/Game 输入 ──
  tap(game, x, y, primary = true) {
    if (game && game.contracts && game.contracts.activeOffer) return false;
    const st = game && game._p25s;
    // 1) 远征营地
    if (st && st.camp) {
      const c = st.camp;
      if (this._campHot) {
        for (let i = this._campHot.length - 1; i >= 0; i--) {
          const o = this._campHot[i]; if (!hit(o, x, y)) continue;
          if (o.id === 'camp_pick') { p25CampPick(game, o.arg); try { game.sound && game.sound.play('p25_refitPulse'); } catch (e) {  } return true; }
          if (o.id === 'camp_go') { if (c.chosen) { p25CampContinue(game); } return true; }
          if (o.id === 'camp_exit') { p25CampExit(game); return true; }
          if (o.id === 'camp_scroll') { this._campScroll = clamp((this._campScroll || 0) + (o.arg || 0), 0, this._campMax || 0); return true; }
        }
      }
      return true; // 营地期间吞掉所有点击
    }
    // 2) 首次发现说明卡
    if (st && st.discActive) {
      this.dismissDiscover(game); return true;
    }
    // 3) 主菜单舰装坞入口
    if (game.scene === 'menu' && game.menu && !this._menuModalOpen(game.menu)) {
      const b = this._menuHubBtn(game);
      if (hit(b, x, y)) { this.openHub(game, 'refit'); return true; }
    }
    // 4) 舰装坞
    const h = ui.hub;
    if (h && h.open && game.scene === 'menu') {
      if (h.dragging) return true;
      for (let i = h.hot.length - 1; i >= 0; i--) {
        const o = h.hot[i]; const oy = o.fixed ? o.y : o.y - (h.hotScroll || 0);
        if (!hit({ x: o.x, y: oy, w: o.w, h: o.h }, x, y)) continue;
        if (o.id === 'hub_close') { h.open = false; try { game.sound && game.sound.play('ui_cancel'); } catch (e) {  } return true; }
        if (o.id === 'hub_tab') { this._switchTab(game, h, o.arg); return true; }
        if (o.id === 'hub_scroll') { h.scroll = clamp((h.scroll || 0) + (o.arg || 0), 0, h.maxScroll || 0); return true; }
        if (o.id === 'hub_expand') { h.expanded = h.expanded === o.arg ? null : o.arg; h.scroll = clamp(h.scroll || 0, 0, h.maxScroll || 0); try { game.sound && game.sound.play('ui_toggle'); } catch (e) {  } return true; }
        if (o.id === 'ship_prev') { h.shipIdx = (h.shipIdx - 1 + CONFIG.ships.length) % CONFIG.ships.length; h.scroll = 0; h.expanded = null; return true; }
        if (o.id === 'ship_next') { h.shipIdx = (h.shipIdx + 1) % CONFIG.ships.length; h.scroll = 0; h.expanded = null; return true; }
        if (o.id === 'refit_equip') {
          const ship = CONFIG.ships[h.shipIdx] || CONFIG.ships[0];
          const r = p25ToggleRefit(ship.id, o.arg, game);
          this.setHubMsg(r.msg || ''); try { game.sound && game.sound.play(r.ok ? 'p25_refitPulse' : 'ui_error'); } catch (e) {  }
          return true;
        }
        if (o.id === 'hub_startGuixu') { this._launchGuixu(game); return true; }
        if (o.id === 'hub_newExp') { this._startMode(game, 'expedition', true); return true; }
        if (o.id === 'hub_resumeExp') { h.open = false; try { p25ResumeExpedition(game); } catch (e) {  } return true; }
        if (o.id === 'hub_startKraken') { this._startMode(game, 'coop_kraken', false); return true; }
      }
      if (primary && !hit(h.panel || {}, x, y)) { h.open = false; }
      return true;
    }
    return false;
  },
  _menuModalOpen(menu) {
    return !!(menu.showPrep || menu.showModes || menu.showSettings || menu.showCodex || menu.showGoals || menu.showShipViewer || menu.showMore || menu.showLobby || menu.showLegal || menu.showFeedback || menu.showDaily);
  },
  _launchGuixu(game) {
    const h = ui.hub;
    try {
      const ws = game.worldSave || (game.menu && game.menu._worldSave);
      if (ws) { ws.reload(); }
      let ok = false;
      try { ok = !!(ws && ws.isLaunchable && ws.isLaunchable('guixu')); } catch (e) { ok = false; }
      if (!ok) { this.setHubMsg('归墟未解锁 · 通关任意一张旧海图后，海图边缘会裂开潮眼'); try { game.sound && game.sound.play('ui_error'); } catch (e) {  } return; }
      h.open = false;
      if (game.menu) { game.menu.showModes = false; game.menu.showPrep = false; }
      game._p25ModeOverride = null; game._p25Exp = null; game._p25Carry = null;
      if (game._doLaunchRegion) game._doLaunchRegion('guixu', false);
    } catch (e) { this.setHubMsg('启航失败：' + (e && e.message || e)); }
  },
  _startMode(game, modeId, freshExp) {
    const h = ui.hub; const menu = game.menu;
    const mi = menu.modes.findIndex((m) => m.id === modeId);
    if (mi < 0) { this.setHubMsg('模式入口尚未安装'); return; }
    menu.selectedMode = mi;
    game._p25ModeOverride = modeId;
    if (modeId === 'expedition') {
      if (freshExp) { game._p25Exp = { stage: 0, carry: null }; game._p25Carry = null; p25ClearCampSafe(); }
      else if (!game._p25Exp) { try { const ck = readCamp(); if (ck) { game._p25Exp = { stage: ck.stage | 0, carry: ck.carry, maxHpAdd: ck.maxHpAdd || 0 }; game._p25Carry = ck.carry || null; } } catch (e) {  } }
    } else { game._p25Exp = null; game._p25Carry = null; }
    if (h) h.open = false;
    game.scene = 'menu';
    game._worldReady = false; game._bake = null;
    if (menu.showModes) menu.showModes = false;
    try { game.startRun(); } catch (e) { this.setHubMsg('启航失败：' + (e && e.message || e)); }
  },
  dismissDiscover(game) {
    const st = game && game._p25s; if (!st || !st.discActive) return;
    const d = st.discActive;
    p25MarkSeen(d.key);
    st.discActive = null;
    try { game.sound && game.sound.play('p25_discover'); } catch (e) {  }
  },

  // ── 每帧更新（发现队列/提示计时）──
  update(game, dt) {
    const st = game && game._p25s; if (!st) return;
    this.ensureHooks();
    if (st.discActive) {
      st.discActive.t += dt;
      if (!st.discActive.blocking && st.discActive.t > st.discActive.life) this.dismissDiscover(game);
      return;
    }
    const q = st.discQueue;
    if (q && q.length) {
      const d = q.shift();
      if (!p25Seen()[d.key]) { st.discActive = { ...d, t: 0 }; try { game.sound && game.sound.play('p25_discover'); } catch (e) {  } }
    }
    if (ui.hub && ui.hub.open) {
      const h = ui.hub; h.tabAnim = Math.min(1, (h.tabAnim == null ? 1 : h.tabAnim) + dt * 6);
      if (h.msgT > 0) h.msgT -= dt; if (h.msgT <= 0) h.msg = '';
    }
  },

  // ── 绘制主入口（由 ContractGame.render 包装调用，屏幕坐标）──
  render(game, ctx) {
    try { this._renderWorldFx(game, ctx); } catch (e) {  }
    try { this._renderDiscover(game, ctx); } catch (e) {  }
    try { this._renderCamp(game, ctx); } catch (e) {  }
    try {
      if (game.scene === 'menu' && game.menu) {
        if (ui.hub && ui.hub.open) { this._renderHub(game, ctx); }
        else if (!this._menuModalOpen(game.menu)) { this._renderMenuEntry(game, ctx); }
      }
    } catch (e) { if (!game._p25DrawErr) game._p25DrawErr = String(e && e.stack || e); }
  },

  // ── 菜单入口胶囊 ──
  _renderMenuEntry(game, ctx) {
    const b = this._menuHubBtn(game); const t = Date.now() / 1000;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 12; ctx.shadowOffsetY = 3;
    rr(ctx, b.x, b.y, b.w, b.h, 19); ctx.fillStyle = 'rgba(9,20,30,0.86)'; ctx.fill(); ctx.shadowColor = 'transparent';
    ctx.strokeStyle = 'rgba(217,184,118,0.62)'; ctx.lineWidth = 1; rr(ctx, b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1, 19); ctx.stroke();
    // 小灯点
    ctx.fillStyle = GOLD_HI; ctx.beginPath(); ctx.arc(b.x + 17, b.y + b.h / 2, 3 + 0.7 * Math.sin(t * 2.4), 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(242,212,154,0.20)'; ctx.beginPath(); ctx.arc(b.x + 17, b.y + b.h / 2, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = INK; ctx.font = `600 13px ${PANEL_FONT}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText('舰装坞 · 归墟', b.x + 30, b.y + b.h / 2 + 1);
    ctx.restore();
  },

  // ── 舰装坞主面板 ──
  _renderHub(game, ctx) {
    const h = ui.hub; const w = game.viewW || (game.menu.w) || 1280, hh = game.viewH || (game.menu.h) || 720;
    const portrait = w < h;
    h.hot = [];
    ctx.save();
    ctx.fillStyle = 'rgba(2,8,14,0.72)'; ctx.fillRect(0, 0, w, hh);
    const pad = portrait ? 8 : 18;
    const pw = Math.min(w - pad * 2, 720), ph = Math.min(hh - pad * 2, 668);
    const px = Math.round((w - pw) / 2), py = Math.round((hh - ph) / 2);
    h.panel = { x: px, y: py, w: pw, h: ph };
    // 背板
    ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 30; ctx.shadowOffsetY = 8;
    rr(ctx, px, py, pw, ph, 18); ctx.fillStyle = 'rgba(7,18,27,0.98)'; ctx.fill(); ctx.shadowColor = 'transparent'; ctx.shadowOffsetY = 0;
    ctx.strokeStyle = 'rgba(217,184,118,0.32)'; ctx.lineWidth = 1.2; rr(ctx, px + 0.5, py + 0.5, pw - 1, ph - 1, 18); ctx.stroke();
    // 顶部灯带
    const tg = ctx.createLinearGradient(px + 24, 0, px + pw - 24, 0);
    tg.addColorStop(0, 'rgba(217,184,118,0)'); tg.addColorStop(0.5, 'rgba(242,212,154,0.55)'); tg.addColorStop(1, 'rgba(217,184,118,0)');
    ctx.fillStyle = tg; ctx.fillRect(px + 24, py + 1, pw - 48, 1.5);

    // 标题
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = GOLD; ctx.font = `10px ${BODY_FONT}`; ctx.fillText('舰 装 坞  ·  归 墟', px + 22, py + 20);
    ctx.fillStyle = INK; ctx.font = `600 ${portrait ? 21 : 24}px ${PANEL_FONT}`; ctx.fillText('长夜灯下 · 归墟整备', px + 22, py + 46);
    ctx.fillStyle = DIM; ctx.font = `11px ${BODY_FONT}`; ctx.textAlign = 'right';
    ctx.fillText(`累计通关 ${p25Progress(game).clears} · 胜场 ${p25Progress(game).allWins}`, px + pw - 58, py + 36);
    // 关闭
    const close = { x: px + pw - 42, y: py + 12, w: 30, h: 30 };
    h.hot.push({ ...close, id: 'hub_close', fixed: true });
    ctx.strokeStyle = GOLD_HI; ctx.lineWidth = 1.4; rr(ctx, close.x, close.y, close.w, close.h, 15); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(close.x + 10, close.y + 10); ctx.lineTo(close.x + 20, close.y + 20); ctx.moveTo(close.x + 20, close.y + 10); ctx.lineTo(close.x + 10, close.y + 20); ctx.stroke();

    // 页签
    const tabs = [['refit', '舰装'], ['guixu', '归墟'], ['exped', '远征'], ['record', '图鉴与成就']];
    const tabY = py + 60, tabH = portrait ? 40 : 42; const tabW = (pw - 32) / tabs.length;
    for (let i = 0; i < tabs.length; i++) {
      const [id, label] = tabs[i]; const x = px + 16 + i * tabW; const on = h.tab === id;
      const r = { x, y: tabY, w: tabW, h: tabH };
      h.hot.push({ ...r, id: 'hub_tab', arg: id, fixed: true });
      if (on) { rr(ctx, x + 3, tabY + 4, tabW - 6, tabH - 8, 10); ctx.fillStyle = 'rgba(217,184,118,0.15)'; ctx.fill(); ctx.strokeStyle = 'rgba(242,212,154,0.7)'; ctx.lineWidth = 1; rr(ctx, x + 3.5, tabY + 4.5, tabW - 7, tabH - 9, 10); ctx.stroke(); }
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `${on ? '600 ' : ''}${portrait ? 13 : 14}px ${PANEL_FONT}`; ctx.fillStyle = on ? GOLD_HI : DIM;
      ctx.fillText(label, x + tabW / 2, tabY + tabH / 2 + 1);
    }
    ctx.strokeStyle = 'rgba(217,184,118,0.16)'; ctx.beginPath(); ctx.moveTo(px + 16, tabY + tabH + 2); ctx.lineTo(px + pw - 16, tabY + tabH + 2); ctx.stroke();

    const content = { x: px + 16, y: tabY + tabH + 10, w: pw - 46, h: ph - (tabY - py) - tabH - 10 - 42 };
    h.content = content;
    h.hotScroll = Math.round(h.scroll || 0);
    const painter = { refit: this._paintRefit, guixu: this._paintGuixu, exped: this._paintExped, record: this._paintRecord }[h.tab] || this._paintRefit;
    // 裁剪并平移到滚动坐标
    ctx.save();
    ctx.beginPath(); ctx.rect(content.x - 4, content.y - 2, content.w + 8, content.h + 4); ctx.clip();
    ctx.translate(0, -Math.round(h.scroll || 0));
    const total = painter.call(this, game, ctx, content) || content.h;
    h.maxScroll = Math.max(0, total - content.h + 14);
    ctx.restore();
    h.scroll = clamp(h.scroll || 0, 0, h.maxScroll);

    // 滚动条 & 上下滑动按钮
    if (h.maxScroll > 0) {
      const barX = px + pw - 12; const trackH = content.h - 10;
      ctx.fillStyle = 'rgba(147,167,178,0.18)'; rr(ctx, barX, content.y + 4, 3, trackH, 2); ctx.fill();
      const th = Math.max(34, trackH * content.h / (content.h + h.maxScroll));
      const ty = content.y + 4 + (trackH - th) * ((h.scroll || 0) / h.maxScroll);
      ctx.fillStyle = 'rgba(242,212,154,0.85)'; rr(ctx, barX - 0.5, ty, 4, th, 2); ctx.fill();
      // 上/下翻页按钮（屏幕固定，移动端也好点）
      const bp = { x: px + pw - 44, y: content.y + 4, w: 30, h: 30 };
      h.hot.push({ ...bp, id: 'hub_scroll', arg: -Math.max(120, content.h * 0.62), fixed: true });
      btn(ctx, bp.x, bp.y, bp.w, bp.h, '↑', { size: 14, r: 15 });
      const bp2 = { x: px + pw - 44, y: content.y + content.h - 72, w: 30, h: 30 };
      h.hot.push({ ...bp2, id: 'hub_scroll', arg: Math.max(120, content.h * 0.62), fixed: true });
      btn(ctx, bp2.x, bp2.y, bp2.w, bp2.h, '↓', { size: 14, r: 15 });
    }
    // 底栏提示 + 临时消息
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    if (h.msg) {
      ctx.fillStyle = GOLD_HI; ctx.font = `600 12px ${BODY_FONT}`; ctx.fillText(h.msg, px + 20, py + ph - 20, pw - 40);
    } else {
      ctx.fillStyle = FAINT; ctx.font = `10.5px ${BODY_FONT}`;
      ctx.fillText(portrait ? '上下滑动 / 点击卡片展开 / 再点收起' : '滚轮或拖动滑动 · 点击卡片展开 · ↑↓ 翻页', px + 20, py + ph - 20, pw - 40);
    }
    ctx.restore();
    this.currentGame = game;
  },

  // ── 页签：舰装 ──
  _paintRefit(game, ctx, c) {
    const h = ui.hub; const ships = CONFIG.ships; const ship = ships[h.shipIdx] || ships[0];
    const prog = p25Progress(game); const eq = p25Equipped(ship.id);
    const gen = eq.filter((id) => P25_REFITS[id] && P25_REFITS[id].slot === 'general').length;
    const ex = eq.find((id) => P25_REFITS[id] && P25_REFITS[id].slot !== 'general');
    let y = c.y + 4;
    // 船只选择条（大卡）
    const sw = c.w - 36; const sh = 70;
    panel(ctx, c.x, y, sw, sh, false);
    const prev = { x: c.x + 4, y: y + 13, w: 44, h: 44 }, next = { x: c.x + 44 + 4, y: y + 13, w: 44, h: 44 };
    h.hot.push({ ...prev, id: 'ship_prev' }); h.hot.push({ ...next, id: 'ship_next' });
    btn(ctx, prev.x, prev.y, prev.w, prev.h, '‹', { size: 20, r: 12 }); btn(ctx, next.x, next.y, next.w, next.h, '›', { size: 20, r: 12 });
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = INK; ctx.font = `600 18px ${PANEL_FONT}`;
    ctx.fillText(ship.name, c.x + 104, y + 31);
    ctx.fillStyle = DIM; ctx.font = `11px ${BODY_FONT}`; ctx.fillText(ship.desc || '', c.x + 104, y + 50, c.w - 230);
    ctx.textAlign = 'right'; ctx.fillStyle = GOLD; ctx.font = `11px ${BODY_FONT}`;
    ctx.fillText(`通用 ${gen}/2 · 专属 ${ex ? 1 : 0}/1`, c.x + sw - 14, y + 31);
    ctx.fillStyle = FAINT; ctx.fillText(`${h.shipIdx + 1}/${ships.length} 船`, c.x + sw - 14, y + 50);
    y += sh + 12;

    // 分组标题
    const groupTitle = (text, sub) => {
      ctx.textAlign = 'left'; ctx.fillStyle = GOLD; ctx.font = `600 12px ${PANEL_FONT}`; ctx.fillText(text, c.x + 2, y + 14);
      ctx.fillStyle = FAINT; ctx.font = `10.5px ${BODY_FONT}`; ctx.textAlign = 'right'; ctx.fillText(sub, c.x + sw, y + 14);
      y += 24;
    };
    groupTitle('通用舰装 · 每船 2 槽', '点击卡片展开说明');
    for (const id of P25_REFIT_ORDER) {
      const def = P25_REFITS[id]; if (def.slot !== 'general') continue;
      y = this._paintRefitRow(game, ctx, h, c, y, sw, ship, id, def, prog, eq);
    }
    y += 8;
    groupTitle('专属舰装 · 仅对应船型可装', '每船 1 槽');
    for (const id of P25_REFIT_ORDER) {
      const def = P25_REFITS[id];
      const own = def.slot === ship.id;
      y = this._paintRefitRow(game, ctx, h, c, y, sw, ship, id, def, prog, eq, !own);
    }
    return y + 16;
  },
  _paintRefitRow(game, ctx, h, c, y, sw, ship, id, def, prog, eq, otherShip = false) {
    const expanded = h.expanded === ('refit:' + id);
    const equipped = eq.includes(id);
    const un = p25RefitUnlock(id, prog);
    const usable = !otherShip && un.ok;
    const rowH = expanded ? 172 : 76;
    panel(ctx, c.x, y, sw, rowH, equipped);
    const ix = c.x + 12, iy = y + (expanded ? 12 : 15), isz = 46;
    if (!icon(game.images, ctx, 'refit_' + id, ix, iy, isz)) { rr(ctx, ix, iy, isz, isz, 8); ctx.fillStyle = 'rgba(217,184,118,0.12)'; ctx.fill(); }
    if (!usable) { ctx.fillStyle = 'rgba(4,10,16,0.55)'; rr(ctx, ix, iy, isz, isz, 8); ctx.fill(); }
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = usable ? INK : FAINT; ctx.font = `600 16px ${PANEL_FONT}`; ctx.fillText(def.name, ix + isz + 12, y + 29, sw - isz - 190);
    ctx.fillStyle = equipped ? GOLD_HI : DIM; ctx.font = `11.5px ${BODY_FONT}`; ctx.fillText(equipped ? '已装备' : (un.ok ? '可装备' : '未解锁'), ix + isz + 12, y + 52, 80);
    ctx.fillStyle = FAINT; ctx.font = `11.5px ${BODY_FONT}`; ctx.fillText(def.short, ix + isz + 78, y + 52, sw - isz - 180);
    // 右侧：装备按钮 / 解锁进度
    if (!otherShip) {
      const bw = 72, bh = 34; const bx = c.x + sw - bw - 12, by = y + (expanded ? 16 : 21);
      h.hot.push({ x: bx, y: by, w: bw, h: bh, id: un.ok ? 'refit_equip' : 'hub_scroll', arg: un.ok ? id : 0 });
      btn(ctx, bx, by, bw, bh, equipped ? '卸下' : (un.ok ? '装备' : '锁定'), { disabled: !un.ok, primary: equipped, size: 12 });
    } else {
      ctx.fillStyle = FAINT; ctx.font = `11px ${BODY_FONT}`; ctx.textAlign = 'right';
      ctx.fillText('专属 · 其他船型', c.x + sw - 14, y + 30);
    }
    // 展开详情
    if (expanded) {
      ctx.textAlign = 'left'; ctx.fillStyle = DIM; ctx.font = `12.5px ${BODY_FONT}`;
      const desc = wrapText(ctx, def.desc, sw - isz - 50, 3);
      desc.forEach((ln, i) => ctx.fillText(ln, ix + isz + 12, y + 78 + i * 19));
      ctx.fillStyle = FAINT; ctx.font = `11px ${PANEL_FONT}`;
      ctx.fillText('“' + def.lore + '”', ix + isz + 12, y + 78 + desc.length * 19 + 8, sw - isz - 50);
      if (!un.ok) { ctx.fillStyle = '#d8a07a'; ctx.font = `11px ${BODY_FONT}`; ctx.fillText('解锁条件：' + un.text, ix + isz + 12, y + rowH - 12, sw - isz - 40); }
    } else {
      // 收起时只给一条核心说明，避免密铺
      ctx.fillStyle = DIM; ctx.font = `12px ${BODY_FONT}`;
      const one = wrapText(ctx, def.desc, sw - isz - 80, 1)[0] || '';
      ctx.fillText(one, ix + isz + 12, y + 69);
    }
    // 整行点展开（放在按钮之前，后 push 保证按钮命中优先）
    const rowHot = { x: c.x, y, w: sw, h: rowH, id: 'hub_expand', arg: 'refit:' + id };
    if (otherShip) h.hot.push(rowHot); else h.hot.splice(Math.max(0, h.hot.length - 1), 0, rowHot);
    return y + rowH + 10;
  },

  // ── 页签：归墟 ──
  _paintGuixu(game, ctx, c) {
    const h = ui.hub; const sw = c.w - 36; let y = c.y + 4;
    let unlocked = false; try { const ws = game.worldSave || (game.menu && game.menu._worldSave); if (ws) { ws.reload(); unlocked = !!(ws.isLaunchable && ws.isLaunchable('guixu')); } } catch (e) {  }
    // 主卡
    const ch = 236; panel(ctx, c.x, y, sw, ch, true);
    if (!icon(game.images, ctx, 'bossAbysseye', c.x + 14, y + 16, 124)) {
      rr(ctx, c.x + 14, y + 16, 124, 124, 12); ctx.fillStyle = 'rgba(147,167,178,0.16)'; ctx.fill();
    }
    // 头像旁光晕
    ctx.save(); ctx.globalAlpha = 0.25; ctx.strokeStyle = '#93a8ff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(c.x + 76, y + 78, 64 + 4 * Math.sin(Date.now() / 700), 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    const tx = c.x + 150;
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    tag(ctx, unlocked ? '已解锁 · 第 6 张海图' : '未解锁', tx, y + 16, unlocked ? GOLD_HI : '#d8a07a');
    ctx.fillStyle = INK; ctx.font = `600 22px ${PANEL_FONT}`; ctx.fillText('归墟 · 向下的海', tx, y + 58, sw - 160);
    ctx.fillStyle = DIM; ctx.font = `12.5px ${BODY_FONT}`;
    wrapText(ctx, '海水在这里不再向前流，而是围绕三瓣潮眼岩环缓缓下沉。渊眼在岩环深处睁着，紫潮会拖慢船身。', sw - 164, 3).forEach((ln, i) => ctx.fillText(ln, tx, y + 82 + i * 19));
    ctx.fillStyle = GOLD; ctx.font = `11.5px ${BODY_FONT}`;
    ctx.fillText('终局巨兽：渊眼 · 归墟之瞳', tx, y + 148);
    const bw = 170, bh = 42; const bx = c.x + sw - bw - 16, by = y + ch - bh - 16;
    ctx.fillStyle = unlocked ? GOLD_HI : FAINT; ctx.font = `11px ${BODY_FONT}`;
    wrapText(ctx, unlocked ? '海图已标记：灯火照向三瓣潮眼岩环。' : '解锁：通关任意一张旧海图（6 选 1）', sw - 164 - bw - 16, 2).forEach((ln, i) => ctx.fillText(ln, tx, y + 168 + i * 16));
    h.hot.push({ x: bx, y: by, w: bw, h: bh, id: 'hub_startGuixu' });
    btn(ctx, bx, by, bw, bh, unlocked ? '启航 · 归墟' : '尚未解锁', { primary: unlocked, disabled: !unlocked, size: 14 });
    y += ch + 14;

    // 新敌人列表（大卡，可点开展开）
    ctx.textAlign = 'left'; ctx.fillStyle = GOLD; ctx.font = `600 13px ${PANEL_FONT}`; ctx.fillText('归墟生态 · 4 种新敌', c.x + 2, y + 15); y += 26;
    const imap = { mirrorJelly: 'fishMirrorJelly', anchorCrab: 'fishAnchorCrab', choirEel: 'fishChoirEel', voidCod: 'fishVoidCod' };
    for (const id of P25_ENEMIES) {
      const d = P25_DATA.enemies[id]; const ex = h.expanded === ('enemy:' + id); const rh = ex ? 126 : 72;
      panel(ctx, c.x, y, sw, rh, false); const ix = c.x + 14;
      if (!icon(game.images, ctx, imap[id], ix, y + 12, 48)) { rr(ctx, ix, y + 12, 48, 48, 8); ctx.fillStyle = 'rgba(147,167,178,0.15)'; ctx.fill(); }
      ctx.fillStyle = INK; ctx.font = `600 15px ${PANEL_FONT}`; ctx.fillText(d.name, ix + 60, y + 28);
      ctx.fillStyle = GOLD; ctx.font = `11px ${BODY_FONT}`; ctx.fillText(d.role + ' · 首次遭遇自动弹出说明', ix + 60, y + 48);
      ctx.fillStyle = DIM; ctx.font = `11.5px ${BODY_FONT}`; wrapText(ctx, d.tip, sw - 100, ex ? 2 : 1).forEach((ln, i) => ctx.fillText(ln, ix + 60, y + 64 + i * 16));
      if (ex) { ctx.fillStyle = '#b8c8d0'; ctx.font = `11.5px ${BODY_FONT}`; wrapText(ctx, d.bio, sw - 40, 2).forEach((ln, i) => ctx.fillText(ln, ix, y + 98 + i * 16)); }
      h.hot.push({ x: c.x, y, w: sw, h: rh, id: 'hub_expand', arg: 'enemy:' + id });
      y += rh + 8;
    }
    // 新词缀折叠摘要卡
    const exA = h.expanded === 'affixes'; const ah = exA ? 256 : 64;
    panel(ctx, c.x, y, sw, ah, false); ctx.fillStyle = INK; ctx.font = `600 15px ${PANEL_FONT}`; ctx.textAlign = 'left';
    ctx.fillText('6 种新精英词缀 · 看外圈色环识别', c.x + 16, y + 26);
    ctx.fillStyle = DIM; ctx.font = `11.5px ${BODY_FONT}`; ctx.fillText(exA ? '再点收起' : '霜缚 / 镜影 / 潮心 / 引灯 / 镇碑 / 拟态 · 点击展开说明', c.x + 16, y + 46, sw - 30);
    if (exA) {
      let yy = y + 72;
      for (const id of P25_AFFIXES) {
        const a = P25_DATA.affixes[id];
        ctx.fillStyle = a.ring; ctx.beginPath(); ctx.arc(c.x + 24, yy - 4, 4, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = INK; ctx.font = `600 12.5px ${PANEL_FONT}`; ctx.fillText(a.name, c.x + 36, yy);
        ctx.fillStyle = DIM; ctx.font = `11px ${BODY_FONT}`; ctx.fillText(a.tip, c.x + 86, yy, sw - 100);
        yy += 28;
      }
    }
    h.hot.push({ x: c.x, y, w: sw, h: ah, id: 'hub_expand', arg: 'affixes' });
    y += ah + 10;
    return y + 12;
  },

  // ── 页签：远征 ──
  _paintExped(game, ctx, c) {
    const h = ui.hub; const sw = c.w - 36; let y = c.y + 4;
    const ck = readCamp();
    const ch = 250; panel(ctx, c.x, y, sw, ch, true);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    tag(ctx, '三图连航', c.x + 18, y + 16, GOLD_HI);
    ctx.fillStyle = INK; ctx.font = `600 22px ${PANEL_FONT}`; ctx.fillText('远征 · 三图连航', c.x + 18, y + 56);
    ctx.fillStyle = DIM; ctx.font = `12.5px ${BODY_FONT}`;
    wrapText(ctx, '一艘船把三片海连成同一夜：沉船深渊 → 裂谷涡流 → 归墟。每段胜利后进入营地，可修补船体、补给遗物或加固龙骨，并保存退出。', sw - 36, 3).forEach((ln, i) => ctx.fillText(ln, c.x + 18, y + 82 + i * 19));
    // 路线节点
    const stages = ['沉船深渊', '裂谷涡流', '归墟'];
    const sx = c.x + 22; let nx = sx;
    for (let i = 0; i < 3; i++) {
      const cw = ctx.measureText(stages[i]).width + 28;
      rr(ctx, nx, y + 140, cw, 32, 16); ctx.fillStyle = ck && ck.stage === i + 1 ? 'rgba(198,88,74,0.35)' : (ck && ck.stage > i + 1 ? 'rgba(217,184,118,0.16)' : 'rgba(147,167,178,0.12)'); ctx.fill();
      ctx.strokeStyle = ck && ck.stage === i + 1 ? '#e8a48a' : 'rgba(217,184,118,0.45)'; ctx.lineWidth = 1; rr(ctx, nx + 0.5, y + 140.5, cw - 1, 31, 16); ctx.stroke();
      ctx.fillStyle = ck && ck.stage === i + 1 ? '#ffe6d6' : INK; ctx.font = `600 12px ${PANEL_FONT}`; ctx.textAlign = 'center'; ctx.fillText(stages[i], nx + cw / 2, y + 160);
      nx += cw + 10;
      if (i < 2) { ctx.fillStyle = GOLD; ctx.textAlign = 'left'; ctx.fillText('→', nx - 4, y + 160); nx += 20; }
    }
    if (ck) {
      ctx.fillStyle = GOLD_HI; ctx.font = `600 12px ${BODY_FONT}`; ctx.textAlign = 'left';
      ctx.fillText(`已有远征存档 · 第 ${(ck.stage | 0) + 1}/3 段（${stages[(ck.stage | 0) % 3]}）· ${ck.chosenText || '营地待补给'}`, c.x + 18, y + 198, sw - 36);
    } else {
      ctx.fillStyle = FAINT; ctx.font = `11.5px ${BODY_FONT}`; ctx.textAlign = 'left';
      ctx.fillText('当前无远征存档 · 开始后每段营地自动保存', c.x + 18, y + 198);
    }
    const bw = 150, bh = 40;
    if (ck) {
      h.hot.push({ x: c.x + 18, y: y + ch - bh - 14, w: bw, h: bh, id: 'hub_resumeExp' });
      btn(ctx, c.x + 18, y + ch - bh - 14, bw, bh, '继续远征', { primary: true, size: 14 });
      h.hot.push({ x: c.x + 18 + bw + 10, y: y + ch - bh - 14, w: bw, h: bh, id: 'hub_newExp' });
      btn(ctx, c.x + 18 + bw + 10, y + ch - bh - 14, bw, bh, '重新开始', { size: 13 });
    } else {
      h.hot.push({ x: c.x + 18, y: y + ch - bh - 14, w: bw + 16, h: bh, id: 'hub_newExp' });
      btn(ctx, c.x + 18, y + ch - bh - 14, bw + 16, bh, '开始远征', { primary: true, size: 14 });
    }
    y += ch + 14;

    // 双人海王试炼
    const kh = 168; panel(ctx, c.x, y, sw, kh, false);
    tag(ctx, '双人同屏', c.x + 18, y + 14, '#9fd8ea');
    ctx.fillStyle = INK; ctx.font = `600 19px ${PANEL_FONT}`; ctx.fillText('海王试炼 · 六王连战', c.x + 18, y + 52);
    ctx.fillStyle = DIM; ctx.font = `12px ${BODY_FONT}`;
    wrapText(ctx, '两位船长同屏出海，珊瑚礁母 → 冰海巨鲸 → 焚村海妖 → 缝骸巨怪 → 裂谷之喉 → 渊眼·归墟之瞳。斩王后回复船体并三选一强化，队友倒下可救援。', sw - 36, 3).forEach((ln, i) => ctx.fillText(ln, c.x + 18, y + 76 + i * 18));
    h.hot.push({ x: c.x + 18, y: y + kh - 46, w: 158, h: 36, id: 'hub_startKraken' });
    btn(ctx, c.x + 18, y + kh - 46, 158, 36, '开始六王试炼', { size: 13 });
    y += kh + 12;
    return y + 10;
  },

  // ── 页签：图鉴与成就 ──
  _paintRecord(game, ctx, c) {
    const h = ui.hub; const sw = c.w - 36; let y = c.y + 4;
    const prog = p25Progress(game); const arc = (game.menu && game.menu.archive && game.menu.archive.data) || {};
    const unlockedAch = (id) => !!(arc.ach && arc.ach[id]);
    const cnt = P25_DATA.counts || {};
    // 概览三格
    const stats = [['舰装', `${P25_REFIT_ORDER.length} 件`], ['归墟新敌', `${P25_ENEMIES.length} 种`], ['新契约', `${P25_CONTRACTS.length} 份`]];
    const gw = (sw - 16) / 3;
    for (let i = 0; i < 3; i++) {
      const x = c.x + i * (gw + 8); panel(ctx, x, y, gw, 62, false);
      ctx.textAlign = 'center'; ctx.fillStyle = GOLD; ctx.font = `10.5px ${BODY_FONT}`; ctx.fillText(stats[i][0], x + gw / 2, y + 22);
      ctx.fillStyle = INK; ctx.font = `600 18px ${PANEL_FONT}`; ctx.fillText(stats[i][1], x + gw / 2, y + 46);
    }
    y += 74;
    ctx.textAlign = 'left'; ctx.fillStyle = GOLD; ctx.font = `600 13px ${PANEL_FONT}`; ctx.fillText('P25 新成就 · 12 项', c.x + 2, y + 15); y += 26;
    for (const a of ACHIEVEMENTS.filter((x) => String(x.id).startsWith('p25_'))) {
      const on = unlockedAch(a.id); const ex = h.expanded === ('ach:' + a.id); const rh = ex ? 104 : 72;
      panel(ctx, c.x, y, sw, rh, on);
      ctx.fillStyle = on ? GOLD_HI : FAINT; ctx.font = `600 22px ${PANEL_FONT}`; ctx.textAlign = 'center'; ctx.fillText(on ? '✦' : '·', c.x + 28, y + 43);
      ctx.textAlign = 'left'; ctx.fillStyle = on ? INK : DIM; ctx.font = `600 15px ${PANEL_FONT}`; ctx.fillText(a.name, c.x + 52, y + 28);
      ctx.fillStyle = on ? GOLD : FAINT; ctx.font = `11.5px ${BODY_FONT}`; ctx.fillText(a.desc, c.x + 52, y + 48, sw - 130);
      ctx.textAlign = 'right'; ctx.fillStyle = on ? GOLD_HI : FAINT; ctx.font = `11px ${BODY_FONT}`; ctx.fillText(on ? '已达成' : '未达成', c.x + sw - 14, y + 28);
      if (ex) { ctx.textAlign = 'left'; ctx.fillStyle = '#b8c8d0'; ctx.font = `12px ${BODY_FONT}`; wrapText(ctx, '达成提示：' + a.hint, sw - 70, 2).forEach((ln, i) => ctx.fillText(ln, c.x + 52, y + 70 + i * 17)); }
      h.hot.push({ x: c.x, y, w: sw, h: rh, id: 'hub_expand', arg: 'ach:' + a.id });
      y += rh + 8;
    }
    // 图鉴总量（照实际全量计，不删旧内容）
    y += 6; panel(ctx, c.x, y, sw, 118, false);
    ctx.textAlign = 'left'; ctx.fillStyle = GOLD; ctx.font = `600 13px ${PANEL_FONT}`; ctx.fillText('图鉴总览 · 按实际全量计', c.x + 16, y + 26);
    ctx.fillStyle = DIM; ctx.font = `12px ${BODY_FONT}`;
    ctx.fillText(`海图 ${cnt.maps || MAP_ORDER.length} · 巨兽 ${cnt.bosses || BOSS_ORDER.length} · 船型 ${CONFIG.ships.length} · 武器键 ${WEAPON_ORDER.length} · 进化 ${EVOLUTIONS.length}`, c.x + 16, y + 50, sw - 30);
    ctx.fillText(`遗物 ${cnt.items || ITEM_ORDER.length} · 舰装 ${P25_REFIT_ORDER.length} · 契约 ${cnt.contracts || 8} · 成就 ${ACHIEVEMENTS.length} · 鱼 ${FISH_ORDER.length}`, c.x + 16, y + 72, sw - 30);
    ctx.fillStyle = FAINT; ctx.fillText(`新舰装已装备 ${p25Equipped(CONFIG.ships[0].id).length} 件（以当前船为准）· 累计通关 ${prog.clears}`, c.x + 16, y + 96, sw - 30);
    y += 130;
    return y + 10;
  },

  // ── 首次发现说明卡（地图阻塞大卡 / 敌人、词缀、巨兽非阻塞卡片）──
  _renderDiscover(game, ctx) {
    const st = game && game._p25s; if (!st || !st.discActive) return;
    const d = st.discActive; const w = game.viewW || 1280, h = game.viewH || 720; const portrait = w < h;
    const lifeK = d.blocking ? 1 : clamp(1 - d.t / d.life, 0, 1);
    // 非阻塞时淡入淡出；阻塞时全屏变暗
    const alpha = d.blocking ? 1 : Math.min(1, d.t * 4, lifeK * 5 + 0.1);
    ctx.save(); ctx.globalAlpha = alpha;
    if (d.blocking) { ctx.fillStyle = 'rgba(2,8,14,0.78)'; ctx.fillRect(0, 0, w, h); }
    const cw = Math.min(w - 28, d.blocking ? (portrait ? w - 24 : 600) : (portrait ? w - 20 : 520));
    const textW = cw - 40;
    // 先测量
    ctx.font = `12.5px ${BODY_FONT}`; const bodyLines = wrapText(ctx, d.body || '', textW, d.blocking ? 4 : 2);
    ctx.font = `12px ${BODY_FONT}`; const tipLines = d.tip ? wrapText(ctx, '要点：' + d.tip, textW, 2) : [];
    const artH = d.blocking && d.art ? (portrait ? 128 : 150) : 0;
    const ch = 56 + artH + bodyLines.length * 19 + tipLines.length * 18 + (d.blocking ? 88 : 64);
    const cx = Math.round((w - cw) / 2), cy = d.blocking ? Math.round((h - ch) / 2) : (portrait ? 56 : 48);
    ctx.shadowColor = 'rgba(0,0,0,0.65)'; ctx.shadowBlur = 28; ctx.shadowOffsetY = 8;
    rr(ctx, cx, cy, cw, ch, 16); ctx.fillStyle = 'rgba(8,20,30,0.985)'; ctx.fill(); ctx.shadowColor = 'transparent'; ctx.shadowOffsetY = 0;
    ctx.strokeStyle = d.blocking ? 'rgba(242,212,154,0.85)' : 'rgba(127,192,208,0.7)'; ctx.lineWidth = d.blocking ? 1.6 : 1.2;
    rr(ctx, cx + 0.5, cy + 0.5, cw - 1, ch - 1, 16); ctx.stroke();
    // 顶部色条
    const g = ctx.createLinearGradient(cx, 0, cx + cw, 0); g.addColorStop(0, 'rgba(242,212,154,0.1)'); g.addColorStop(0.5, d.blocking ? 'rgba(242,212,154,0.85)' : 'rgba(127,192,208,0.8)'); g.addColorStop(1, 'rgba(242,212,154,0.1)');
    ctx.fillStyle = g; ctx.fillRect(cx + 20, cy + 1, cw - 40, 2);
    let y = cy + 22;
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = GOLD; ctx.font = `11px ${BODY_FONT}`; ctx.fillText(d.kind === 'map' ? '初 见 海 图' : d.kind === 'boss' ? '巨 兽 印 记' : d.kind === 'affix' ? '精 英 词 缀' : '初 见 生 态', cx + 20, y + 6);
    ctx.textAlign = 'right'; ctx.fillStyle = d.blocking ? FAINT : '#9fd8ea'; ctx.font = `10.5px ${BODY_FONT}`;
    ctx.fillText(d.blocking ? '首次进入 · 阅读后开始航行' : `首次遭遇 · ${Math.max(0, Math.ceil(d.life - d.t))}s`, cx + cw - 20, y + 6);
    y += 28;
    if (artH && d.art) {
      const im = game.images && game.images.get && game.images.get(d.art);
      if (im) { const s = Math.min(artH, 150); ctx.drawImage(im, cx + (cw - s) / 2, y, s, s); }
      else { ctx.fillStyle = 'rgba(147,167,178,0.12)'; rr(ctx, cx + (cw - 110) / 2, y + 8, 110, 110, 14); ctx.fill(); }
      y += artH + 2;
    }
    ctx.textAlign = 'left'; ctx.fillStyle = INK; ctx.font = `600 ${d.blocking ? 24 : 20}px ${PANEL_FONT}`; ctx.fillText(d.title, cx + 20, y + 18, textW);
    y += 34;
    ctx.fillStyle = '#bccbd3'; ctx.font = `12.5px ${BODY_FONT}`;
    bodyLines.forEach((ln, i) => ctx.fillText(ln, cx + 20, y + i * 19)); y += bodyLines.length * 19 + 6;
    if (tipLines.length) {
      ctx.fillStyle = 'rgba(217,184,118,0.1)'; rr(ctx, cx + 14, y - 12, cw - 28, tipLines.length * 18 + 16, 8); ctx.fill();
      ctx.fillStyle = GOLD_HI; ctx.font = `12px ${BODY_FONT}`; tipLines.forEach((ln, i) => ctx.fillText(ln, cx + 20, y + 3 + i * 18)); y += tipLines.length * 18 + 10;
    }
    if (d.blocking) {
      const bw = 184, bh = 42, bx = cx + (cw - bw) / 2, by = cy + ch - bh - 16;
      btn(ctx, bx, by, bw, bh, '开始航行', { primary: true, size: 15 });
      // 整张卡/按钮都能关闭
      ctx.restore(); return;
    }
    ctx.fillStyle = FAINT; ctx.font = `10.5px ${BODY_FONT}`; ctx.textAlign = 'center';
    ctx.fillText('点击卡片收起 · 已收入航海日志', cx + cw / 2, cy + ch - 12);
    // 进度细线
    ctx.fillStyle = 'rgba(127,192,208,0.7)'; ctx.fillRect(cx + 20, cy + ch - 3, (cw - 40) * clamp(1 - d.t / d.life, 0, 1), 2);
    ctx.restore();
  },

  // ── 远征营地（大卡 + 三选一 + 继续/保存退出 + 滚动/展开）──
  _renderCamp(game, ctx) {
    const st = game && game._p25s; const camp = st && st.camp; if (!camp) return;
    const w = game.viewW || 1280, h = game.viewH || 720; const portrait = w < h;
    const cw = Math.min(w - 24, portrait ? w - 20 : 640), ch = Math.min(h - 24, 610);
    const cx = Math.round((w - cw) / 2), cy = Math.round((h - ch) / 2);
    const hot = [];
    ctx.save(); ctx.fillStyle = 'rgba(2,7,12,0.82)'; ctx.fillRect(0, 0, w, h);
    ctx.shadowColor = 'rgba(0,0,0,0.65)'; ctx.shadowBlur = 30; ctx.shadowOffsetY = 8;
    rr(ctx, cx, cy, cw, ch, 18); ctx.fillStyle = 'rgba(8,19,29,0.99)'; ctx.fill(); ctx.shadowColor = 'transparent'; ctx.shadowOffsetY = 0;
    ctx.strokeStyle = 'rgba(242,212,154,0.7)'; ctx.lineWidth = 1.5; rr(ctx, cx + 0.5, cy + 0.5, cw - 1, ch - 1, 18); ctx.stroke();
    // 灯火
    const t = Date.now() / 1000;
    ctx.fillStyle = 'rgba(242,212,154,0.16)'; ctx.beginPath(); ctx.arc(cx + 34, cy + 36, 14 + 2 * Math.sin(t * 2), 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = GOLD_HI; ctx.beginPath(); ctx.arc(cx + 34, cy + 36, 4, 0, Math.PI * 2); ctx.fill();
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = GOLD; ctx.font = `11px ${BODY_FONT}`; ctx.fillText('远 征 营 地 · 潮 退 熄 火', cx + 56, cy + 28);
    ctx.fillStyle = INK; ctx.font = `600 ${portrait ? 22 : 26}px ${PANEL_FONT}`; ctx.fillText(`第 ${(camp.stage | 0) + 1}/3 段 · ${['沉船深渊', '裂谷涡流', '归墟'][clamp(camp.stage | 0, 0, 2)]}`, cx + 24, cy + 66);
    const carry = camp.carry || {};
    ctx.fillStyle = DIM; ctx.font = `12px ${BODY_FONT}`;
    const shipName = (CONFIG.ships.find((s) => s.id === (carry.shipId || 'sail')) || {}).name || '帆船';
    ctx.fillText(`${shipName} · 船体 ${Math.round((carry.hpRatio || 0.5) * 100)}% · 遗物 ${(carry.items || []).length} 件 · 武器 ${Object.keys(carry.weapons || {}).length} 件`, cx + 24, cy + 90, cw - 48);
    ctx.strokeStyle = 'rgba(217,184,118,0.22)'; ctx.beginPath(); ctx.moveTo(cx + 22, cy + 104); ctx.lineTo(cx + cw - 22, cy + 104); ctx.stroke();

    let y = cy + 122;
    ctx.fillStyle = GOLD; ctx.font = `600 13px ${PANEL_FONT}`; ctx.fillText('在营地做一件事再出发', cx + 24, y); y += 16;
    const opts = [
      ['heal', '修补船体', '回复 35% 船体，带着更完整的龙骨进入下一图', '⌂'],
      ['relic', '补给遗物', '从既有遗物池随机获得 1 件，最多携带 6 件', '✦'],
      ['hull', '加固龙骨', '最大船体 +10%，效果在本次远征余下航段持续', '⚓'],
    ];
    const col = portrait || cw < 560;
    const ow = col ? cw - 48 : (cw - 48 - 16) / 3; const oh = col ? 64 : 150;
    for (let i = 0; i < 3; i++) {
      const [id, title, desc] = opts[i];
      const ox = cx + 24 + (col ? 0 : i * (ow + 8));
      const oy = y + (col ? i * (oh + 8) : 0);
      const on = camp.chosen === id;
      panel(ctx, ox, oy, ow, oh, on);
      ctx.fillStyle = on ? GOLD_HI : GOLD; ctx.font = `600 15px ${PANEL_FONT}`; ctx.textAlign = 'left';
      ctx.fillText(`${on ? '◆ ' : ''}${title}`, ox + 14, oy + (col ? 26 : 32));
      ctx.fillStyle = DIM; ctx.font = `11.5px ${BODY_FONT}`;
      if (col) ctx.fillText(desc, ox + 14, oy + 48, ow - 28);
      else wrapText(ctx, desc, ow - 24, 4).forEach((ln, k) => ctx.fillText(ln, ox + 14, oy + 58 + k * 18));
      hot.push({ x: ox, y: oy, w: ow, h: oh, id: 'camp_pick', arg: id });
    }
    y += col ? (oh * 3 + 16) : (oh + 14);
    // 当前选择
    const chosen = camp.chosenText || '';
    ctx.textAlign = 'left'; ctx.fillStyle = chosen ? GOLD_HI : FAINT; ctx.font = `600 12px ${BODY_FONT}`;
    ctx.fillText(chosen ? `已选择：${chosen}` : '尚未选择营地补给（可直接出发）', cx + 24, y + 14, cw - 48);
    y += 30;
    // 武器与遗物摘要（可滚动区省略，这里做两行紧凑但大字）
    ctx.fillStyle = DIM; ctx.font = `11.5px ${BODY_FONT}`;
    const wnames = Object.keys(carry.weapons || {}).map((id) => (CONFIG.weapons[id] || {}).name || id).join(' / ');
    const inames = (carry.items || []).map((id) => (CONFIG.items[id] || {}).name || id).join(' / ');
    ctx.fillText('武器：' + (wnames || '舷侧火炮'), cx + 24, y, cw - 48);
    ctx.fillText('遗物：' + (inames || '无'), cx + 24, y + 20, cw - 48);
    // 底部按钮
    const bh = 46, by = cy + ch - bh - 18;
    const bw1 = Math.min(220, (cw - 48 - 12) * 0.58), bw2 = Math.min(170, (cw - 48 - 12) * 0.42);
    hot.push({ x: cx + 24, y: by, w: bw1, h: bh, id: 'camp_go' });
    btn(ctx, cx + 24, by, bw1, bh, camp.chosen ? '继续下一航段 →' : '继续下一航段 →', { primary: true, disabled: false, size: 15 });
    hot.push({ x: cx + 24 + bw1 + 12, y: by, w: bw2, h: bh, id: 'camp_exit' });
    btn(ctx, cx + 24 + bw1 + 12, by, bw2, bh, '保存并退出', { size: 13 });
    ctx.restore();
    this._campHot = hot;
    // 若内容超出面板（竖屏极小高度），营地按钮仍固定底部，选项区可点选
    this._campMax = 0;
  },

  // ── 战斗内 P25 特效：光圈/光线/弹道/区域/锁链/凝视光束 ──
  _renderWorldFx(game, ctx) {
    if (game.scene !== 'game') return;
    const st = game._p25s; if (!st || !game.camera) return;
    const cam = game.camera; const s = game.ship;
    ctx.save();
    // 涟漪/潮环（带内圈高光 + 刻度线，避免只画单调圆）
    for (const r of st.rings || []) {
      const x = r.x - cam.x, y = r.y - cam.y; const k = clamp(r.t / Math.max(0.01, r.life), 0, 1);
      const rad = r.r0 + (r.r1 - r.r0) * (1 - Math.pow(1 - k, 2.2));
      const a = 1 - k;
      ctx.globalAlpha = a * 0.25; ctx.strokeStyle = r.color; ctx.lineWidth = (r.width || 2.2) * 2.6;
      ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = a * 0.95; ctx.lineWidth = r.width || 2.2;
      ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.stroke();
      if (r.width && r.width >= 2.6) {
        ctx.globalAlpha = a * 0.7; ctx.lineWidth = 1.2;
        for (let i = 0; i < 6; i++) { const ang = i * Math.PI / 3 + k * 1.2; const r0 = rad * 0.86, r1 = rad * 1.02; ctx.beginPath(); ctx.moveTo(x + Math.cos(ang) * r0, y + Math.sin(ang) * r0); ctx.lineTo(x + Math.cos(ang) * r1, y + Math.sin(ang) * r1); ctx.stroke(); }
      }
      // 暖芯
      ctx.globalAlpha = a * 0.35; ctx.fillStyle = r.color; ctx.beginPath(); ctx.arc(x, y, Math.max(2, rad * 0.06), 0, Math.PI * 2); ctx.fill();
    }
    // 区域：油污/霜圈/骨刺/回声/潮盾/石印
    for (const z of st.zones || []) {
      const x = z.x - cam.x, y = z.y - cam.y; const k = clamp(z.t / 5, 0, 1); const pulse = 0.5 + 0.5 * Math.sin((st.t || 0) * 4 + z.x * 0.02);
      ctx.globalAlpha = 0.16 + 0.08 * pulse; ctx.fillStyle = z.color || '#7fc8d8';
      ctx.beginPath(); ctx.arc(x, y, z.r, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 0.6; ctx.strokeStyle = z.color || '#7fc8d8'; ctx.lineWidth = z.type === 'shield' ? 2.2 : 1.3;
      ctx.beginPath(); ctx.arc(x, y, z.r * (0.9 + 0.06 * pulse), 0, Math.PI * 2); ctx.stroke();
      if (z.type === 'vortex') { // 涡眼：三层旋转弧
        ctx.globalAlpha = 0.75; ctx.lineWidth = 2;
        for (let i = 0; i < 3; i++) { const rr = z.r * (0.3 + i * 0.24); const a0 = (st.t || 0) * (1.8 - i * 0.4) + i * 2; ctx.beginPath(); ctx.arc(x, y, rr, a0, a0 + Math.PI * 1.1); ctx.stroke(); }
        ctx.globalAlpha = 0.5; ctx.fillStyle = '#dfe8ff'; ctx.beginPath(); ctx.arc(x, y, 3 + 1.2 * pulse, 0, Math.PI * 2); ctx.fill();
      }
      if (z.type === 'frost') { ctx.globalAlpha = 0.5; ctx.lineWidth = 1; for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + z.x; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * z.r, y + Math.sin(a) * z.r); ctx.stroke(); } }
      if (z.type === 'bone') { ctx.globalAlpha = 0.7; ctx.lineWidth = 1.6; for (let i = 0; i < 7; i++) { const a = i * 0.9 + z.x * 0.1; ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * z.r * 0.4, y + Math.sin(a) * z.r * 0.4); ctx.lineTo(x + Math.cos(a) * z.r, y + Math.sin(a) * z.r); ctx.stroke(); } }
    }
    // 轨迹残影（航迹灯）
    if (s && game.players && game.players[0] && game.players[0].p25) {
      const tr = game.players[0].p25.trail || [];
      for (const p of tr) { const x = p.x - cam.x, y = p.y - cam.y; ctx.globalAlpha = clamp(p.t / 3, 0, 1) * 0.35; ctx.fillStyle = '#ffd98e'; ctx.beginPath(); ctx.arc(x, y, 14 + (3 - p.t) * 5, 0, Math.PI * 2); ctx.fill(); }
    }
    // 骨矢/刻潮弩弹道（带尾迹）
    for (const b of st.bolts || []) {
      const x = b.x - cam.x, y = b.y - cam.y; const len = 24; const sp = Math.hypot(b.vx, b.vy) || 1; const nx = b.vx / sp, ny = b.vy / sp;
      ctx.globalAlpha = 0.35; ctx.strokeStyle = b.color; ctx.lineWidth = 7; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x - nx * len, y - ny * len); ctx.lineTo(x, y); ctx.stroke();
      ctx.globalAlpha = 0.95; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(x - nx * len, y - ny * len); ctx.lineTo(x + nx * 6, y + ny * 6); ctx.stroke();
      ctx.fillStyle = '#fff6e0'; ctx.beginPath(); ctx.arc(x, y, 2.4, 0, Math.PI * 2); ctx.fill();
    }
    // 镜像潮波
    for (const wv of st.waves || []) { const k = clamp(wv.t / wv.life, 0, 1); const rad = wv.r0 + (wv.r1 - wv.r0) * k; ctx.globalAlpha = (1 - k) * 0.8; ctx.strokeStyle = wv.color; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(wv.x - cam.x, wv.y - cam.y, rad, 0, Math.PI * 2); ctx.stroke(); }
    // 敌人特殊态：锚链（牵锚蟹）、齐鸣环、冻结冰壳、词缀外环
    const fs = (game.fishSchool && game.fishSchool.fishes) || [];
    for (const f of fs) {
      if (!f || f.dead) continue;
      const x = f.x - cam.x, y = f.y - cam.y; if (x < -80 || y < -80 || x > (game.viewW || 1280) + 80 || y > (game.viewH || 720) + 80) continue;
      if (f.p25CrabPulse > 0 && s) { ctx.globalAlpha = clamp(f.p25CrabPulse * 1.4, 0, 0.85); ctx.strokeStyle = '#d8a86a'; ctx.lineWidth = 2; ctx.setLineDash([6, 5]); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(s.x - cam.x, s.y - cam.y); ctx.stroke(); ctx.setLineDash([]); }
      if (f.p25ChoirOn) { ctx.globalAlpha = 0.5; ctx.strokeStyle = '#9de0c8'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(x, y, 26 + 3 * Math.sin((st.t || 0) * 5 + f.x), 0, Math.PI * 2); ctx.stroke(); }
      if (f.frozen) { ctx.globalAlpha = 0.55; ctx.strokeStyle = '#a8e6ff'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(x, y, (f.r || 14) * 1.2, 0, Math.PI * 2); ctx.stroke(); }
      if (f.p25MirrorFlash > 0) { f.p25MirrorFlash -= 0.016; ctx.globalAlpha = 0.8; ctx.strokeStyle = '#d8ccff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, (f.r || 14) * 1.6 + 10 * (1 - f.p25MirrorFlash / 0.4), 0, Math.PI * 2); ctx.stroke(); }
      if (f.p25MarkT > 0) { ctx.globalAlpha = 0.85; ctx.strokeStyle = '#b79cff'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x, y - 22); ctx.lineTo(x + 7, y - 10); ctx.lineTo(x, y + 2); ctx.lineTo(x - 7, y - 10); ctx.closePath(); ctx.stroke(); }
      if (f.p25Mimic && !f.p25Revealed) { /* 拟态保持普通鱼外观，不画特殊环 */ }
      if (f.p25Revealed === 1 && f.p25MimicBreak > 0) { ctx.globalAlpha = 0.7; ctx.strokeStyle = '#9de0c8'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(x, y, (f.r || 14) * 1.5, 0, Math.PI * 2); ctx.stroke(); }
    }
    // 渊眼凝视光束 & 坍缩警告
    const boss = game.boss;
    if (boss && boss.type === 'abysseye') {
      const bx = boss.x - cam.x, by = boss.y - cam.y;
      if (boss.state === 'telegraph' || boss.state === 'strike') {
        const atk = boss.attack;
        if (atk === 'gaze') {
          const prog = boss.state === 'strike' ? 1 : clamp(1 - (boss.timer || 0) / Math.max(0.01, boss.def.telegraph || 1.2), 0, 1);
          ctx.globalAlpha = boss.state === 'strike' ? 0.9 : 0.25 + 0.35 * prog; ctx.strokeStyle = '#b79cff'; ctx.lineWidth = 2 + 4 * prog;
          for (const da of [-0.17, 0.17]) {
            ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + Math.cos(boss.aim + da) * 430, by + Math.sin(boss.aim + da) * 430); ctx.stroke();
          }
          if (boss.state === 'strike') { ctx.globalAlpha = 0.35; ctx.lineWidth = 22; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + Math.cos(boss.aim) * 430, by + Math.sin(boss.aim) * 430); ctx.stroke(); }
        }
        if (atk === 'abyssCollapse') {
          const prog = boss.state === 'strike' ? 1 : clamp(1 - (boss.timer || 0) / Math.max(0.01, boss.def.telegraph || 1.2), 0, 1);
          ctx.globalAlpha = 0.65; ctx.strokeStyle = '#ff9a86'; ctx.lineWidth = 3; ctx.setLineDash([12, 8]);
          ctx.beginPath(); ctx.arc(bx, by, 90 + (430 - 90) * prog, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
        }
      }
    }
    // P25 三条事件链的实体图标：沉钟 / 墨市 / 鲸骨海图
    try {
      const elist = game.runEvents && game.runEvents.list;
      if (elist && game.images) for (const ev of elist) {
        if (!ev || ev.used || !/^(tideBell|inkMarket|boneChart)/.test(ev.kind)) continue;
        const ex = ev.x - cam.x, ey = ev.y - cam.y; if (ex < -100 || ey < -100 || ex > (game.viewW || 1280) + 100 || ey > (game.viewH || 720) + 100) continue;
        const iconId = ev.kind.startsWith('tideBell') ? 'refit_graveBell' : ev.kind.startsWith('inkMarket') ? 'abyssLantern' : 'starCompass';
        const im = game.images.get && game.images.get(iconId); const bob = Math.sin((st.t || 0) * 1.8 + (ev.phase || 0)) * 4;
        ctx.save(); ctx.globalAlpha = 0.32 + 0.12 * Math.sin((st.t || 0) * 3 + (ev.phase || 0)); ctx.strokeStyle = ev.def && ev.def.color || '#d9b876'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(ex, ey + bob, 42, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
        if (im) ctx.drawImage(im, ex - 36, ey - 36 + bob, 72, 72);
        else { ctx.fillStyle = ev.def && ev.def.color || '#d9b876'; ctx.beginPath(); ctx.arc(ex, ey + bob, 16, 0, Math.PI * 2); ctx.fill(); }
      }
    } catch (e) {  }
    // 开局暗潮：被吞灯鳕遮暗时的暗角（图层轻量）
    if (game.players && game.players[0] && game.players[0].p25DarkT > 0) {
      game.players[0].p25DarkT -= 0.016;
      const w = game.viewW || 1280, h = game.viewH || 720;
      ctx.globalAlpha = 0.22; ctx.fillStyle = '#04101a'; ctx.fillRect(0, 0, w, h);
    }
    ctx.restore();
  },
};

function p25ClearCampSafe() { try { writeStoredSafe(EXP_KEY, ''); } catch (e) {  } }
function writeStoredSafe(k, v) { try { const s = window.localStorage; s.removeItem(k); } catch (e) {  } }