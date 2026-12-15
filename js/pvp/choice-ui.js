// 竞技场 2.0：非模态三选一。只读 view.self.choice，动作交给 session 校验。
const GOLD = '#d8b978';
const INK = '#d6f2f4';
const DIM = 'rgba(214,242,244,0.62)';
const PANEL = 'rgba(6,18,26,0.94)';
const LINE = 'rgba(216,185,120,0.42)';

function rr(ctx, x, y, w, h, r) {
  const k = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + k, y);
  ctx.arcTo(x + w, y, x + w, y + h, k);
  ctx.arcTo(x + w, y + h, x, y + h, k);
  ctx.arcTo(x, y + h, x, y, k);
  ctx.arcTo(x, y, x + w, y, k);
  ctx.closePath();
}

function fit(ctx, text, maxW) {
  const s = String(text == null ? '' : text);
  if (ctx.measureText(s).width <= maxW) return s;
  let out = s;
  while (out.length > 1 && ctx.measureText(out + '…').width > maxW) out = out.slice(0, -1);
  return out + '…';
}

export class PvpChoiceUI {
  constructor() {
    this.open = false;
    this._panel = null;
    this._cards = [];
    this._rer = [];
    this._close = null;
    this._btn = null;
    this._onAction = null;
  }

  setActionHandler(fn) {
    this._onAction = fn;
  }

  _emit(act) {
    if (typeof this._onAction === 'function') this._onAction(act);
  }

  _layout(w, h) {
    const r = 22;
    this._btn = { x: w - r - 12, y: Math.max(96, Math.min(h - 150, h * 0.44)), r };
    const pw = Math.min(348, w - 16);
    const cardH = h < 600 ? 62 : h < 800 ? 72 : 84;
    const ph = 66 + 3 * cardH + 2 * 8 + 12;
    const px = w - pw - 8;
    // 压在顶部血条/比分区之下，避免挡住敌方血条
    const py = Math.max(8, Math.min(h - ph - 8, h < 800 ? 84 : 92));
    this._panel = { x: px, y: py, w: pw, h: ph };
    this._close = { x: px + pw - 36, y: py + 10, w: 26, h: 26 };
    this._cards = [];
    this._rer = [];
    for (let i = 0; i < 3; i++) {
      const x = px + 10;
      const y = py + 58 + i * (cardH + 8);
      const cw = pw - 20;
      this._cards.push({ x, y, w: cw, h: cardH });
      this._rer.push({ x: x + cw - 48, y: y + cardH / 2 - 13, w: 40, h: 26 });
    }
  }

  render(ctx, w, h, view) {
    const self = view && view.self;
    const pending = self ? (self.pending || 0) : 0;
    if (!pending) { this.open = false; return; }
    this._layout(w, h);

    const b = this._btn;
    if (!this.open) {
      ctx.save();
      ctx.fillStyle = 'rgba(6,18,26,0.86)';
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f0d79c';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('升级', b.x, b.y - 3);
      ctx.font = 'bold 13px sans-serif';
      ctx.fillStyle = '#ff9a8c';
      ctx.fillText(`×${pending}`, b.x, b.y + 12);
      ctx.restore();
    }

    if (!this.open) return;
    const p = this._panel;
    const choice = self.choice;
    ctx.save();
    this._panelShadow(ctx, p);
    ctx.fillStyle = PANEL;
    rr(ctx, p.x, p.y, p.w, p.h, 12);
    ctx.fill();
    ctx.strokeStyle = LINE;
    ctx.lineWidth = 1;
    rr(ctx, p.x + 0.5, p.y + 0.5, p.w - 1, p.h - 1, 12);
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#f0d79c';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText('升级 · 三选一', p.x + 14, p.y + 26);
    ctx.fillStyle = DIM;
    ctx.font = '10px sans-serif';
    ctx.fillText(`还有 ${pending} 次 · 7 武器 · 无进化 · 选择不暂停`, p.x + 14, p.y + 44);

    ctx.strokeStyle = 'rgba(214,242,244,0.3)';
    ctx.lineWidth = 1.4;
    const c = this._close;
    ctx.beginPath();
    ctx.moveTo(c.x + 6, c.y + 6); ctx.lineTo(c.x + c.w - 6, c.y + c.h - 6);
    ctx.moveTo(c.x + c.w - 6, c.y + 6); ctx.lineTo(c.x + 6, c.y + c.h - 6);
    ctx.stroke();

    if (!choice || !Array.isArray(choice.cards)) {
      ctx.fillStyle = DIM;
      ctx.font = '12px sans-serif';
      ctx.fillText('等待主机下发卡牌…', p.x + 14, p.y + 86);
      ctx.restore();
      return;
    }
    for (let i = 0; i < 3; i++) {
      const card = this._cards[i];
      const item = choice.cards[i];
      const rer = this._rer[i];
      const used = !!(choice.rer && choice.rer[i]);
      ctx.fillStyle = 'rgba(255,255,255,0.045)';
      rr(ctx, card.x, card.y, card.w, card.h, 9);
      ctx.fill();
      ctx.strokeStyle = 'rgba(216,185,120,0.26)';
      rr(ctx, card.x + 0.5, card.y + 0.5, card.w - 1, card.h - 1, 9);
      ctx.stroke();
      if (!item) continue;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      const big = card.h >= 80;
      ctx.fillStyle = INK;
      ctx.font = `bold ${big ? 16 : 14}px sans-serif`;
      ctx.fillText(fit(ctx, item.name, card.w - 92), card.x + 12, card.y + (big ? 26 : 20));
      ctx.fillStyle = DIM;
      ctx.font = `${big ? 11 : 10}px sans-serif`;
      ctx.fillText(fit(ctx, item.desc, card.w - 92), card.x + 12, card.y + (big ? 46 : 36));
      ctx.fillStyle = '#f0d79c';
      ctx.font = 'bold 10px sans-serif';
      ctx.fillText(item.kind === 'repair' ? '补给' : `Lv${item.lv}`, card.x + 12, card.y + card.h - 8);

      ctx.fillStyle = used ? 'rgba(255,255,255,0.04)' : 'rgba(216,185,120,0.12)';
      rr(ctx, rer.x, rer.y, rer.w, rer.h, 7);
      ctx.fill();
      ctx.strokeStyle = used ? 'rgba(255,255,255,0.10)' : LINE;
      rr(ctx, rer.x + 0.5, rer.y + 0.5, rer.w - 1, rer.h - 1, 7);
      ctx.stroke();
      ctx.fillStyle = used ? 'rgba(214,242,244,0.28)' : '#f0d79c';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('换', rer.x + rer.w / 2, rer.y + rer.h / 2 + 1);
    }
    ctx.restore();
  }

  _panelShadow(ctx, p) {
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 4;
    ctx.fillStyle = PANEL;
    rr(ctx, p.x, p.y, p.w, p.h, 12);
    ctx.fill();
    ctx.restore();
  }

  // 返回 true = 点击被 UI 消费（不再成为摇杆原点）
  onTap(x, y, view, w, h) {
    const self = view && view.self;
    const pending = self ? (self.pending || 0) : 0;
    if (!pending) { this.open = false; return false; }
    if (w > 0 && h > 0) this._layout(w, h);
    const hit = (r) => r && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
    if (!this.open) {
      const b = this._btn;
      const bd = b ? Math.hypot(x - b.x, y - b.y) : 1e9;
      if (bd <= b.r + 8) { this.open = true; return true; }
      return false;
    }
    const p = this._panel;
    if (hit(this._close)) { this.open = false; return true; }
    const choice = self.choice;
    if (!choice || !Array.isArray(choice.cards)) return true;
    for (let i = 0; i < 3; i++) {
      const card = this._cards[i];
      if (!hit(card)) continue;
      if (hit(this._rer[i])) {
        if (!(choice.rer && choice.rer[i])) this._emit({ k: 'r', c: choice.id, i });
      } else {
        this._emit({ k: 'p', c: choice.id, i });
        this.open = false;
      }
      return true;
    }
    if (x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h) return true;
    this.open = false;
    return true;
  }
}

export function createChoiceUI() {
  return new PvpChoiceUI();
}
