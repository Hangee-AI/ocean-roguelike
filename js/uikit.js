// 「墨海手记」组件示例页（P20-02）
// 真实构建内可打开：启动参数 ?uikit=1，或主菜单 → 设置 → 组件样张。
// 键盘：Tab/方向键切换焦点，Enter/Space 启用，Esc 关闭弹层；触控：直接点按（热区 ≥44px）。
import { COLOR as C, alpha, FONT, TYPE, SPACE, MOTION, TOUCH } from './design/tokens.js';
import {
  PrimaryButton, SecondaryButton, IconButton, Panel, PaperCard, InkCard, Tabs, Bar,
  Tooltip, Modal, Toast, IconBadge, safeRect, hit, cutPath, seal, rope, brassNail, glyph,
} from './design/components.js';
import { drawIcon as drawSvgIcon, ICON_SIX, ICON_LABELS } from './design/icons.js';

const TABS = ['按钮', '卡片', '图标', '数据', '弹层'];

function bgInk(ctx, w, h, t) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, C.inkWash);
  g.addColorStop(0.45, C.ink);
  g.addColorStop(0.78, C.ink3);
  g.addColorStop(1, C.tide);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  const glow = ctx.createRadialGradient(w * 0.2, h * 0.25, 0, w * 0.2, h * 0.25, Math.max(w, h) * 0.62);
  glow.addColorStop(0, alpha(C.wave, 0.12));
  glow.addColorStop(1, alpha(C.ink, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);
  // 月轮 + 浪线（低对比背景装饰，不抢组件）
  const mx = w * 0.88, my = h * 0.10, mr = Math.min(w, h) * 0.05;
  ctx.fillStyle = alpha(C.brass, 0.22);
  ctx.beginPath(); ctx.arc(mx, my, mr, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = alpha(C.brass, 0.18);
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(mx, my, mr * 1.35, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = alpha(C.wave, 0.20);
  ctx.lineWidth = 1.2;
  for (let l = 0; l < 2; l++) {
    const y0 = h * (0.78 + l * 0.08);
    ctx.beginPath();
    for (let x = 0; x <= w; x += 18) {
      const y = y0 + Math.sin(x * 0.014 + t * 0.4 + l * 1.8) * 8;
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  const vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.32, w / 2, h / 2, Math.max(w, h) * 0.8);
  vg.addColorStop(0, alpha(C.inkWash, 0));
  vg.addColorStop(1, alpha(C.inkWash, 0.62));
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, w, h);
}

export class UiKit {
  constructor(w, h, opts = {}) {
    this.w = w;
    this.h = h;
    this.safe = opts.safe || { top: 0, right: 0, bottom: 0, left: 0 };
    this.active = false;
    this.tab = 0;
    this.focusIdx = 0;
    this.focusables = [];
    this.pressed = {};
    this.pressT = 0;
    this.toast = null;
    this.toastT = 0;
    this.modal = false;
    this.modalFocus = 0;
    this.tooltip = false;
    this.thirdTab = 1;
    this.barValue = 0.72;
    this.counter = 0;
    this.selectedIcon = 'broadside';
    this.time = 0;
    this._keyHandler = (e) => {
      if (!this.active) return;
      const k = e.key;
      if (['Tab', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Enter', ' ', 'Escape'].includes(k)) {
        e.preventDefault();
        e.stopPropagation();
        this.onKey(k);
      }
    };
    try { if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('keydown', this._keyHandler, true); } catch (e) { /* ignore */ }
  }

  resize(w, h) { this.w = w; this.h = h; }
  setSafe(safe) { this.safe = safe || this.safe; }

  open() {
    this.active = true;
    this.modal = false;
    this.focusIdx = 0;
    this.toast = null;
    this.toastT = 0;
  }

  close() { this.active = false; this.modal = false; }

  update(dt) {
    this.time += dt;
    this.pressT = Math.max(0, this.pressT - dt);
    if (this.toastT > 0) {
      this.toastT = Math.max(0, this.toastT - dt);
      if (this.toastT <= 0) this.toast = null;
    }
  }

  showToast(text) { this.toast = text; this.toastT = 2.0; }

  _press(id) { this.pressed[id] = 0.16; this.pressT = 0.16; }

  _isPressed(id) { return this.pressT > 0 && this.pressed[id] === this.pressT; }

  _activate(id) {
    this._press(id);
    if (id === 'close') { this.close(); return; }
    if (id === 'primary') { this.counter++; this.showToast('主按钮已触发 · 起锚'); return; }
    if (id === 'secondary') { this.showToast('次级按钮已触发 · 重抽'); return; }
    if (id.startsWith('icon_')) { const n = id.slice(5); this.showToast(`图标按钮 · ${n}`); return; }
    if (id === 'bar') { this.barValue = this.barValue > 0.5 ? 0.24 : this.barValue > 0.3 ? 0.9 : 0.72; this.showToast(`数值条 · ${Math.round(this.barValue * 100)}%`); return; }
    if (id === 'tooltip') { this.tooltip = !this.tooltip; return; }
    if (id === 'modal_open') { this.modal = true; this.modalFocus = 0; return; }
    if (id === 'toast') { this.showToast('轻提示：拨正即生效，记在这条船上'); return; }
    if (id.startsWith('iconpick_')) { this.selectedIcon = id.slice(9); this._press(id); return; }
    if (id === 'modal_ok') { this.modal = false; this.showToast('模态确认 · 起锚'); return; }
    if (id === 'modal_cancel') { this.modal = false; this.showToast('模态取消 · 收帆'); return; }
    if (id === 'tab_0' || id === 'tab_1' || id === 'tab_2' || id === 'tab_3' || id === 'tab_4') {
      this.tab = Number(id.slice(4)); this.focusIdx = 0; return;
    }
    if (id.startsWith('third_')) { this.thirdTab = Number(id.slice(6)); return; }
  }

  onTap(x, y) {
    if (!this.active) return false;
    if (this.modal) {
      for (const f of this._modalFocusables()) {
        if (hit(f, x, y, 2, TOUCH.min)) { this.modalFocus = 0; this._activate(f.id); return true; }
      }
      return true;
    }
    // 顶部关闭
    for (const f of this.focusables) {
      if (hit(f, x, y, 2, TOUCH.min)) {
        const idx = this.focusables.indexOf(f);
        if (idx >= 0) this.focusIdx = idx;
        this._activate(f.id);
        return true;
      }
    }
    return true;
  }

  onKey(key) {
    if (!this.active) return;
    if (this.modal) {
      const list = this._modalFocusables();
      if (key === 'Escape') { this.modal = false; return; }
      if (key === 'Tab' || key === 'ArrowLeft' || key === 'ArrowRight' || key === 'ArrowUp' || key === 'ArrowDown') {
        const d = (key === 'ArrowLeft' || key === 'ArrowUp') ? -1 : 1;
        this.modalFocus = (this.modalFocus + d + list.length) % list.length;
        return;
      }
      if (key === 'Enter' || key === ' ') {
        const f = list[this.modalFocus];
        if (f) this._activate(f.id);
        return;
      }
      return;
    }
    if (key === 'Escape') { this.close(); return; }
    if (key === 'Tab' || key === 'ArrowRight' || key === 'ArrowDown' || key === 'ArrowLeft' || key === 'ArrowUp') {
      const n = this.focusables.length;
      if (!n) return;
      const d = (key === 'ArrowLeft' || key === 'ArrowUp') ? -1 : 1;
      this.focusIdx = (this.focusIdx + d + n) % n;
      return;
    }
    if (key === 'Enter' || key === ' ') {
      const f = this.focusables[this.focusIdx];
      if (f) this._activate(f.id);
    }
  }

  _modalFocusables() {
    const b = this._modalBtns;
    if (!b) return [];
    return [
      { id: 'modal_ok', x: b.ok.x, y: b.ok.y, w: b.ok.w, h: b.ok.h },
      { id: 'modal_cancel', x: b.cancel.x, y: b.cancel.y, w: b.cancel.w, h: b.cancel.h },
    ];
  }

  _focused(id) { return this.focusables[this.focusIdx] && this.focusables[this.focusIdx].id === id; }

  render(ctx, w, h) {
    if (!this.active) return;
    this.w = w || this.w;
    this.h = h || this.h;
    const W = this.w, H = this.h;
    const portrait = W < H * 1.05;
    const compact = !portrait && H < 560;
    bgInk(ctx, W, H, this.time);
    const sa = this.safe || {};
    ctx.save();
    ctx.translate(Math.max(0, sa.left || 0), Math.max(0, sa.top || 0));
    const sw = W - Math.max(0, sa.left || 0) - Math.max(0, sa.right || 0);
    const sh = H - Math.max(0, sa.top || 0) - Math.max(0, sa.bottom || 0);
    const pad = portrait ? 12 : (compact ? 14 : 24);
    const box = safeRect(sw, sh, {}, pad);

    // 头部
    const headH = compact ? 46 : (portrait ? 82 : 72);
    const titleSize = compact ? 20 : (portrait ? 24 : 32);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = C.brass;
    ctx.font = `bold ${compact ? 9 : 10}px ${FONT.body}`;
    const kicker = 'LOG BOOK · UI KIT';
    let kx = box.x + 2;
    for (const ch of Array.from(kicker)) { ctx.fillText(ch, Math.round(kx), Math.round(box.y + 12)); kx += ctx.measureText(ch).width + 1.8; }
    ctx.fillStyle = C.bone;
    ctx.font = `bold ${titleSize}px ${FONT.display}`;
    const titleStr = '墨海手记 · 组件样张';
    ctx.fillText(titleStr, box.x, box.y + (compact ? 34 : (portrait ? 46 : 52)), sw - 80);
    const titleW = ctx.measureText(titleStr).width;
    const sealCX = Math.min(box.x + box.w - 62, box.x + titleW + (compact ? 18 : 22));
    seal(ctx, sealCX, box.y + (compact ? 22 : 30), compact ? 22 : 28, '样', { alpha: 0.92 });
    if (!compact && portrait) {
      ctx.fillStyle = C.boneDim;
      ctx.font = `${TYPE.small}px ${FONT.body}`;
      ctx.fillText('令牌 / 组件 / 三态 / 键盘与触控', box.x, box.y + 66);
    }
    const closeBtn = { x: box.x + box.w - 44, y: box.y - 4, w: 44, h: 44 };
    this.focusables = [{ id: 'close', x: closeBtn.x, y: closeBtn.y - 4, w: 44, h: 44 }];
    IconButton(ctx, closeBtn, { icon: 'close', tone: 'dark', state: this._focused('close') ? 'focused' : 'default', iconSize: 18 });

    // 页签
    const tabsY = box.y + headH - (compact ? 6 : 4);
    const tabsH = compact ? 34 : 40;
    const tabsRect = { x: box.x, y: tabsY, w: box.w, h: tabsH };
    Tabs(ctx, tabsRect, TABS, this.tab, { tone: 'dark', size: compact ? TYPE.small : TYPE.body });
    this._tabsRect = tabsRect;
    for (let i = 0; i < TABS.length; i++) {
      const tw = box.w / TABS.length;
      this.focusables.push({ id: `tab_${i}`, x: box.x + i * tw, y: tabsY, w: tw, h: tabsH, _tab: i });
    }

    const contentY = tabsY + tabsH + (compact ? 8 : 14);
    const footerH = compact ? 20 : 26;
    const contentH = box.y + box.h - contentY - footerH;
    const content = { x: box.x, y: contentY, w: box.w, h: contentH };
    this._layoutContent = content;

    if (this.tab === 0) this._renderButtonsTab(ctx, content, portrait, compact);
    else if (this.tab === 1) this._renderCardsTab(ctx, content, portrait, compact);
    else if (this.tab === 2) this._renderIconsTab(ctx, content, portrait, compact);
    else if (this.tab === 3) this._renderDataTab(ctx, content, portrait, compact);
    else this._renderOverlayTab(ctx, content, portrait, compact);

    // 底部键盘/触控提示
    ctx.fillStyle = alpha(C.boneDim, 0.78);
    ctx.font = `${compact ? 9 : 10}px ${FONT.body}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Tab / ←→ 切换焦点 · Enter 启用 · 触控直接点按 · Esc 返回', box.x + box.w / 2, box.y + box.h - 8, box.w);

    // 轻提示
    if (this.toast) {
      Toast(ctx, sw, sh, this.toast, { bottom: 34, h: 38, seal: '记', alpha: Math.min(1, this.toastT / 0.25) });
    }

    // 模态弹层（单模态）
    if (this.modal) this._renderModal(ctx, sw, sh, portrait);
    ctx.restore();
  }

  _rowLabel(ctx, text, x, y, color = C.brass) {
    ctx.fillStyle = color;
    ctx.font = `bold ${TYPE.caption}px ${FONT.body}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(text, x, y);
  }

  _renderButtonsTab(ctx, c, portrait, compact) {
    const gap = compact ? 10 : (portrait ? 14 : 18);
    const labelH = 18;
    let y = c.y + 4;
    // 主按钮
    this._rowLabel(ctx, 'PrimaryButton · 黄铜主按钮（一屏唯一）', c.x + 2, y + 10);
    y += labelH;
    const mainH = compact ? 46 : (portrait ? 58 : 60);
    const mainRect = { x: c.x, y, w: c.w, h: mainH };
    this.focusables.push({ id: 'primary', x: mainRect.x, y: mainRect.y, w: mainRect.w, h: mainRect.h });
    PrimaryButton(ctx, mainRect, {
      label: '起锚出海', sub: 'ENTER THE SEA', icon: 'anchor',
      state: this._isPressed('primary') ? 'pressed' : (this._focused('primary') ? 'focused' : 'default'),
      arrow: false,
    });
    y += mainH + gap;
    // 主按钮三态：默认/按下/禁用
    const stateH = compact ? 38 : 44;
    const stateW = (c.w - 16) / 3;
    const pStates = [['默认', 'default'], ['按下', 'pressed'], ['禁用', 'disabled']];
    pStates.forEach(([lab, st], i) => {
      const r = { x: c.x + i * (stateW + 8), y, w: stateW, h: stateH };
      PrimaryButton(ctx, r, { label: lab, state: st, icon: null, arrow: false, labelSize: 14, nails: false, compact: true });
    });
    y += stateH + gap;

    // 次按钮
    this._rowLabel(ctx, 'SecondaryButton · 纸墨描边次级按钮', c.x + 2, y + 10);
    y += labelH;
    const secRect = { x: c.x, y, w: c.w, h: mainH };
    this.focusables.push({ id: 'secondary', x: secRect.x, y: secRect.y, w: secRect.w, h: secRect.h });
    SecondaryButton(ctx, secRect, {
      label: '重抽 · 免费 1 次', tone: 'dark', arrow: true,
      state: this._isPressed('secondary') ? 'pressed' : (this._focused('secondary') ? 'focused' : 'default'),
      size: 14,
    });
    y += mainH + gap;
    const sStates = [['默认', 'default'], ['按下', 'pressed'], ['禁用', 'disabled']];
    sStates.forEach(([lab, st], i) => {
      const r = { x: c.x + i * (stateW + 8), y, w: stateW, h: stateH };
      SecondaryButton(ctx, r, { label: lab, state: st, tone: 'dark', size: 13 });
    });
    y += stateH + gap;

    // 图标按钮
    this._rowLabel(ctx, 'IconButton · 44×44 触控热区', c.x + 2, y + 10);
    y += labelH;
    const icons = [['compass', '罗盘'], ['anchor', '起锚'], ['book', '图鉴'], ['settings', '设置']];
    const ib = compact ? 44 : 48;
    const step = Math.min(84, (c.w - 8) / Math.max(4, icons.length));
    icons.forEach(([ic, lab], i) => {
      const r = { x: c.x + i * step, y, w: TOUCH.min, h: TOUCH.min };
      const id = `icon_${lab}`;
      this.focusables.push({ id, x: r.x, y: r.y, w: r.w, h: r.h });
      IconButton(ctx, r, {
        icon: ic, tone: 'dark', badge: i === 2 ? 2 : null,
        state: this._isPressed(id) ? 'pressed' : (this._focused(id) ? 'focused' : 'default'),
      });
      ctx.fillStyle = C.boneDim;
      ctx.font = `${TYPE.caption}px ${FONT.body}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(lab, r.x + ib + 6, r.y + r.h / 2);
    });
    const dy = y + TOUCH.min + gap;
    if (dy + 40 <= c.y + c.h) {
      this._rowLabel(ctx, '禁用 / 聚焦态（键盘 Tab 移动焦点）', c.x + 2, dy + 10, C.boneDim);
      const dr = { x: c.x, y: dy + 18, w: TOUCH.min, h: TOUCH.min };
      IconButton(ctx, dr, { icon: 'help', tone: 'dark', state: 'disabled' });
      const fr = { x: c.x + TOUCH.min + 12, y: dy + 18, w: TOUCH.min, h: TOUCH.min };
      IconButton(ctx, fr, { icon: 'grid', tone: 'dark', state: 'focused' });
      ctx.fillStyle = C.boneDim;
      ctx.font = `${TYPE.small}px ${FONT.body}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(`已触发 ${this.counter} 次 · 三态与键盘/触控共用同一热区`, c.x + TOUCH.min * 2 + 26, dy + 18 + TOUCH.min / 2);
    }
  }

  _renderCardsTab(ctx, c, portrait, compact) {
    const gap = compact ? 10 : 14;
    const portraitStack = portrait || compact;
    const halfW = portraitStack ? c.w : (c.w - gap) / 2;
    const cardH = portraitStack ? Math.min(112, (c.h - gap * 2) / 2) : Math.min(230, c.h - 4);
    // PaperCard
    const pr = { x: c.x, y: c.y, w: halfW, h: cardH };
    PaperCard(ctx, pr, { nails: true, innerLine: true });
    seal(ctx, pr.x + pr.w - 30, pr.y + 30, 34, '手记', { alpha: 0.92 });
    rope(ctx, pr.x + 20, pr.y, pr.x + 92, pr.y, { width: 3 });
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = C.paperInk;
    ctx.font = `bold ${compact ? 17 : 20}px ${FONT.display}`;
    ctx.fillText('PaperCard · 旧纸手记', pr.x + 18, pr.y + (compact ? 34 : 40), pr.w - 70);
    ctx.fillStyle = C.paperInkSoft;
    ctx.font = `${TYPE.small}px ${FONT.body}`;
    ctx.fillText('骨白纸面 · 墨字 · 朱砂印 · 黄铜扣 · 绳索', pr.x + 18, pr.y + (compact ? 56 : 66), pr.w - 36);
    ctx.fillStyle = C.paperInkSoft;
    ctx.font = `${TYPE.caption}px ${FONT.body}`;
    ctx.fillText('局外：主菜单 / 升级三选 / 手记弹层', pr.x + 18, pr.y + pr.h - 16, pr.w - 36);

    // InkCard
    const ir = portraitStack
      ? { x: c.x, y: c.y + cardH + gap, w: c.w, h: cardH }
      : { x: c.x + halfW + gap, y: c.y, w: halfW, h: cardH };
    InkCard(ctx, ir, { nails: true, innerLine: true, ticks: 8 });
    ctx.fillStyle = C.brass;
    ctx.font = `bold ${TYPE.caption}px ${FONT.body}`;
    ctx.fillText('INK CARD', ir.x + 18, ir.y + 26);
    ctx.fillStyle = C.bone;
    ctx.font = `bold ${compact ? 17 : 20}px ${FONT.display}`;
    ctx.fillText('InkCard · 墨海仪表', ir.x + 18, ir.y + (compact ? 50 : 58), ir.w - 36);
    ctx.fillStyle = C.boneDim;
    ctx.font = `${TYPE.small}px ${FONT.body}`;
    ctx.fillText('深墨底 · 黄铜细边 · 角钉 · 刻度', ir.x + 18, ir.y + (compact ? 70 : 82), ir.w - 36);
    ctx.fillStyle = C.boneFaint;
    ctx.font = `${TYPE.caption}px ${FONT.body}`;
    ctx.fillText('局内：HUD / 信息板 / 模态·面板', ir.x + 18, ir.y + ir.h - 16, ir.w - 36);

    if (!portraitStack) {
      const y2 = c.y + cardH + gap;
      const rowH = Math.min(120, c.y + c.h - y2);
      if (rowH > 70) {
        const p3 = { x: c.x, y: y2, w: halfW, h: rowH };
        PaperCard(ctx, p3, { nails: true, innerLine: true, active: true });
        ctx.fillStyle = C.cinnabar;
        ctx.font = `bold ${TYPE.caption}px ${FONT.body}`;
        ctx.fillText('Panel · 通用面板（纸/墨双材质）', p3.x + 18, p3.y + 26);
        ctx.fillStyle = C.paperInk;
        ctx.font = `${TYPE.small}px ${FONT.body}`;
        ctx.fillText('Panel(ctx, rect, { tone: "paper" | "ink" })', p3.x + 18, p3.y + 50);
        const badgeR = { x: c.x + halfW + gap, y: y2, w: Math.min(120, halfW), h: Math.min(96, rowH) };
        PaperCard(ctx, badgeR, { nails: false, innerLine: true });
        IconBadge(ctx, { x: badgeR.x + 14, y: badgeR.y + 14, w: 52, h: 52 }, {
          tone: 'ink', icon: 'lightning', renderIcon: drawSvgIcon, level: 3, active: true,
        });
        ctx.fillStyle = C.paperInk;
        ctx.font = `bold ${TYPE.small}px ${FONT.body}`;
        ctx.fillText('IconBadge · 等级章', badgeR.x + 76, badgeR.y + 34, badgeR.w - 84);
        ctx.fillStyle = C.paperInkSoft;
        ctx.font = `${TYPE.caption}px ${FONT.body}`;
        ctx.fillText('SVG 线描 + 方章', badgeR.x + 76, badgeR.y + 54, badgeR.w - 84);
      }
    } else if (c.h > cardH * 2 + gap + 76) {
      const y2 = c.y + cardH * 2 + gap * 2;
      const br = { x: c.x, y: y2, w: c.w, h: Math.min(76, c.y + c.h - y2) };
      PaperCard(ctx, br, { nails: false, innerLine: true, active: true });
      IconBadge(ctx, { x: br.x + 14, y: br.y + 12, w: 50, h: 50 }, { tone: 'ink', icon: 'compass', renderIcon: drawSvgIcon, level: 2, active: true });
      ctx.fillStyle = C.paperInk;
      ctx.font = `bold ${TYPE.small}px ${FONT.body}`;
      ctx.fillText('Panel 别名 + IconBadge', br.x + 76, br.y + 30);
      ctx.fillStyle = C.paperInkSoft;
      ctx.font = `${TYPE.caption}px ${FONT.body}`;
      ctx.fillText('同一套纸/墨两级层次', br.x + 76, br.y + 48);
    }
  }

  _renderIconsTab(ctx, c, portrait, compact) {
    const gap = compact ? 8 : (portrait ? 10 : 14);
    const cols = portrait ? 2 : 3;
    const rows = Math.ceil(ICON_SIX.length / cols);
    const cellW = (c.w - gap * (cols - 1)) / cols;
    const cellH = Math.min(compact ? 100 : (portrait ? 148 : 190), (c.h - 30 - gap * (rows - 1)) / rows);
    const titleH = 26;
    this._rowLabel(ctx, '木刻 / 铜版画线描 · 6 个 SVG 图标（32px 可辨）', c.x + 2, c.y + 12);
    const y0 = c.y + titleH;
    ICON_SIX.forEach((name, i) => {
      const col = i % cols, row = Math.floor(i / cols);
      const x = c.x + col * (cellW + gap), y = y0 + row * (cellH + gap);
      const id = `iconpick_${name}`;
      const r = { x, y, w: cellW, h: cellH };
      this.focusables.push({ id, x, y, w: cellW, h: cellH });
      const sel = this.selectedIcon === name;
      PaperCard(ctx, r, {
        nails: false, innerLine: true, active: sel || this._focused(id),
        pressed: this._isPressed(id), fill: sel ? C.paperHi : C.paper,
      });
      const cx = x + cellW / 2;
      const cy = y + Math.min(46, cellH * 0.34);
      drawSvgIcon(ctx, name, cx, cy, compact ? 40 : 52, sel ? C.cinnabarDim : C.paperInk);
      // 32 / 16 小尺寸对照
      const baseY = y + cellH - 26;
      drawSvgIcon(ctx, name, x + 24, baseY, 30, C.paperInk);
      drawSvgIcon(ctx, name, x + 52, baseY, 16, C.paperInkSoft);
      ctx.fillStyle = C.paperInk;
      ctx.font = `bold ${compact ? 11 : 13}px ${FONT.body}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(ICON_LABELS[name] || name, cx, y + cellH - 46, cellW - 12);
      ctx.fillStyle = C.paperInkSoft;
      ctx.font = `${TYPE.caption}px ${FONT.mono || FONT.body}`;
      ctx.fillText(name, cx, y + cellH - 10, cellW - 12);
    });
    if (c.h > rows * cellH + gap * (rows - 1) + titleH + 44) {
      const ty = y0 + rows * (cellH + gap) + 8;
      ctx.fillStyle = C.boneDim;
      ctx.font = `${TYPE.small}px ${FONT.body}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('点按任一图标查看名称；来源 assets/icons/svg/*.svg，统一 1.6 描边', c.x + 4, ty + 10, c.w - 8);
    }
  }

  _renderDataTab(ctx, c, portrait, compact) {
    const gap = compact ? 8 : 12;
    let y = c.y + 2;
    // 嵌套 Tabs 示例
    this._rowLabel(ctx, 'Tabs · 页签', c.x + 2, y + 10);
    y += 16;
    const tr = { x: c.x, y, w: Math.min(c.w, 520), h: 38 };
    Tabs(ctx, tr, ['火力', '潮汐', '旧航记'], this.thirdTab, { tone: 'dark' });
    for (let i = 0; i < 3; i++) {
      this.focusables.push({
        id: `third_${i}`, x: tr.x + i * tr.w / 3, y: tr.y, w: tr.w / 3, h: tr.h,
      });
    }
    y += tr.h + gap;

    // 数值条
    this._rowLabel(ctx, 'Bar · 黄铜刻度条（点按切换数值）', c.x + 2, y + 10);
    y += 32;
    const barR = { x: c.x + 4, y, w: c.w - 8, h: 12 };
    this.focusables.push({ id: 'bar', x: c.x, y: y - 8, w: c.w, h: 32 });
    Bar(ctx, barR, { value: this.barValue, fill: this.barValue <= 0.3 ? C.cinnabar : C.wave, danger: this.barValue <= 0.3, ticks: 10, label: '船体', valueText: `${Math.round(this.barValue * 100)}%` });
    y += 46;
    const xpR = { x: c.x + 4, y, w: c.w - 8, h: 8 };
    Bar(ctx, xpR, { value: 0.58, fill: C.brass, ticks: 10, label: '经验', valueText: '58%', labelSize: 9, valueSize: 9 });
    y += 36;

    // Tooltip
    this._rowLabel(ctx, 'Tooltip · 提示气泡（点按问号）', c.x + 2, y + 10);
    y += 18;
    const helpR = { x: c.x, y, w: TOUCH.min, h: TOUCH.min };
    this.focusables.push({ id: 'tooltip', x: helpR.x, y: helpR.y, w: helpR.w, h: helpR.h });
    IconButton(ctx, helpR, { icon: 'help', tone: 'dark', state: this._isPressed('tooltip') ? 'pressed' : (this._focused('tooltip') ? 'focused' : 'default') });
    ctx.fillStyle = C.boneDim;
    ctx.font = `${TYPE.small}px ${FONT.body}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(this.tooltip ? '提示已展开' : '点按查看提示', helpR.x + 56, helpR.y + 22);
    if (this.tooltip) {
      const tip = Tooltip(ctx, { x: helpR.x, y: helpR.y, w: helpR.w, h: helpR.h }, '同系武器与被动到位，就能长成另一副模样。', { place: 'below', maxW: Math.min(280, c.w - 20), w: this.w });
      this._tipRect = tip;
    }
    y += TOUCH.min + gap;

    // SafeArea 示意
    this._rowLabel(ctx, 'SafeArea · 安全区（扣除刘海/圆角）', c.x + 2, y + 10);
    y += 16;
    const avail = c.y + c.h - y;
    if (avail > 70) {
      const dh = Math.min(compact ? 74 : 112, avail - 6);
      const dw = Math.min(c.w, compact ? 420 : 560);
      const dx = c.x + (c.w - dw) / 2;
      const dr = { x: dx, y, w: dw, h: dh };
      InkCard(ctx, dr, { nails: false, innerLine: true, ticks: 6 });
      const inner = safeRect(dr.w, dr.h, this.safe, compact ? 8 : 12);
      inner.x += dr.x; inner.y += dr.y;
      ctx.save();
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = C.brassHi;
      ctx.lineWidth = 1.4;
      ctx.strokeRect(inner.x, inner.y, inner.w, inner.h);
      ctx.restore();
      ctx.fillStyle = C.bone;
      ctx.font = `bold ${compact ? 10 : 12}px ${FONT.body}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('安全区 · 所有 HUD/页面排版都在框内', dr.x + dr.w / 2, dr.y + dr.h / 2 - 10, inner.w - 12);
      ctx.fillStyle = C.brass;
      ctx.font = `${TYPE.caption}px ${FONT.body}`;
      const s = this.safe || {};
      ctx.fillText(`top ${s.top || 0} · right ${s.right || 0} · bottom ${s.bottom || 0} · left ${s.left || 0}`, dr.x + dr.w / 2, dr.y + dr.h / 2 + 12, inner.w - 12);
    }
  }

  _renderOverlayTab(ctx, c, portrait, compact) {
    let y = c.y + 4;
    const gap = compact ? 10 : 14;
    this._rowLabel(ctx, 'Modal · 单模态弹层（Esc/取消关闭）', c.x + 2, y + 10);
    y += 20;
    const openR = { x: c.x, y, w: Math.min(c.w, 360), h: compact ? 46 : 54 };
    this.focusables.push({ id: 'modal_open', x: openR.x, y: openR.y, w: openR.w, h: openR.h });
    PrimaryButton(ctx, openR, {
      label: '打开模态', icon: 'anchor', arrow: false,
      state: this._isPressed('modal_open') ? 'pressed' : (this._focused('modal_open') ? 'focused' : 'default'),
    });
    y += openR.h + gap;

    this._rowLabel(ctx, 'Toast · 轻提示', c.x + 2, y + 10);
    y += 20;
    const toastR = { x: c.x, y, w: Math.min(c.w, 360), h: compact ? 46 : 54 };
    this.focusables.push({ id: 'toast', x: toastR.x, y: toastR.y, w: toastR.w, h: toastR.h });
    SecondaryButton(ctx, toastR, {
      label: '弹出轻提示', tone: 'dark', arrow: true,
      state: this._isPressed('toast') ? 'pressed' : (this._focused('toast') ? 'focused' : 'default'),
    });
    y += toastR.h + gap;

    if (y + 80 < c.y + c.h) {
      const info = { x: c.x, y, w: c.w, h: Math.min(120, c.y + c.h - y) };
      InkCard(ctx, info, { nails: true, innerLine: true, ticks: 8 });
      ctx.fillStyle = C.brass;
      ctx.font = `bold ${TYPE.caption}px ${FONT.body}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText('COMPONENT REGISTRY', info.x + 18, info.y + 24);
      ctx.fillStyle = C.boneDim;
      ctx.font = `${TYPE.small}px ${FONT.body}`;
      const lines = [
        'PrimaryButton / SecondaryButton / IconButton · 默认 / 按下 / 禁用 / 聚焦',
        'Panel / PaperCard / InkCard / IconBadge / Tabs / Bar / Tooltip / Modal / Toast / SafeArea',
        '业务页面只引用 js/design/tokens.js 与 js/design/components.js',
      ];
      lines.forEach((ln, i) => ctx.fillText(ln, info.x + 18, info.y + 46 + i * 18, info.w - 36));
    }
  }

  _renderModal(ctx, sw, sh, portrait) {
    const mw = Math.min(sw - 32, 460);
    const mh = Math.min(sh - 32, 300);
    const rect = { x: (sw - mw) / 2, y: (sh - mh) / 2, w: mw, h: mh };
    const closeR = { x: rect.x + rect.w - 52, y: rect.y + 14, w: 38, h: 38 };
    const p = Modal(ctx, sw, sh, {
      rect, tone: 'paper', title: '确认起锚？', subtitle: '单模态层 · 卡外点击不穿透', close: closeR,
    });
    seal(ctx, p.x + p.w / 2, p.y + p.h - 104, 38, '手记', { alpha: 0.9, rotate: 0.04 });
    ctx.fillStyle = C.paperInk;
    ctx.font = `${TYPE.body}px ${FONT.body}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('纸面 Modal 与墨面组件共用同一套令牌。', p.x + 28, p.y + 108, p.w - 56);
    ctx.fillStyle = C.paperInkSoft;
    ctx.font = `${TYPE.small}px ${FONT.body}`;
    ctx.fillText('键盘：Tab 切换焦点，Enter 确认，Esc 关闭。', p.x + 28, p.y + 132, p.w - 56);
    const btnY = p.y + p.h - 76;
    const bw = (p.w - 56 - 12) / 2;
    const okR = { x: p.x + 28, y: btnY, w: bw, h: 48 };
    const cancelR = { x: p.x + 28 + bw + 12, y: btnY, w: bw, h: 48 };
    this._modalBtns = { ok: okR, cancel: cancelR };
    PrimaryButton(ctx, okR, {
      label: '起锚', arrow: false, nails: false,
      state: this.modalFocus === 0 ? 'focused' : (this._isPressed('modal_ok') ? 'pressed' : 'default'),
    });
    SecondaryButton(ctx, cancelR, {
      label: '收帆', tone: 'paper',
      state: this.modalFocus === 1 ? 'focused' : (this._isPressed('modal_cancel') ? 'pressed' : 'default'),
    });
  }
}

function drw(r) { return { x: r.x, y: r.y, w: r.w, h: r.h }; }

export function createUiKit(w, h, opts) { return new UiKit(w, h, opts); }
