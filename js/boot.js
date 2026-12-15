// 启动加载态：进度条 + 失败重试 + 适龄提示占位。
// 只挡启动，不进主循环逻辑：加载完成后淡出，主菜单开场演出才开始计时。
import { UI, panel, roundRect } from './ui.js';
import { CONFIG } from './config.js';

const AGE_TEXT = '适龄提示：本游戏适龄级别为 12+。';
// 官方健康游戏忠告完整 8 句，不得截断
const HEALTH_TEXT = '健康游戏忠告：抵制不良游戏，拒绝盗版游戏。注意自我保护，谨防受骗上当。适度游戏益脑，沉迷游戏伤身。合理安排时间，享受健康生活。';
const MIN_SHOW = 0.7;   // 最短展示，避免本地秒开时闪一下
const MAX_WAIT = 9;     // 超时兜底：慢网/卡图不把玩家永远锁在加载页

export class Boot {
  constructor(images, w, h) {
    this.images = images;
    this.w = w;
    this.h = h;
    this.active = true;
    this.state = 'loading';   // loading | ready | fail
    this.t = 0;
    this.p = 0.04;
    this.fade = 0;
    this.error = '';
    this.justReady = false;   // 进入 ready 的当帧置位，由 Game 播一次"加载完成"音
    this._retry = null;
    this._enter = null;
  }

  _fail(msg) {
    this.state = 'fail';
    this.error = msg || '资源加载失败，请检查网络后重试';
  }

  retry() {
    if (this.state !== 'fail') return;
    this.state = 'loading';
    this.t = 0;
    this.p = 0.04;
    this.error = '';
    this.images.retryFailed();
  }

  // 失败时仍允许进入：缺图会由各 UI 的矢量兜底，不卡死玩家
  enterAnyway() {
    if (this.state !== 'fail') return;
    this.state = 'ready';
    this.justReady = true;
    this.p = 1;
    this.fade = 0;
  }

  update(dt) {
    if (!this.active) return;
    this.t += dt;
    if (this.state === 'loading') {
      const pi = this.images.progressInfo();
      const target = Math.max(0.04, pi.p);
      this.p += (target - this.p) * Math.min(1, dt * 8);
      this._info = pi;
      if (pi.done && this.t >= MIN_SHOW) {
        if (pi.failed > 0) this._fail(`${pi.failed} 项资源未能加载`);
        else { this.state = 'ready'; this.justReady = true; this.fade = 0; this.p = 1; }
      } else if (this.t >= MAX_WAIT) {
        this._fail(pi.done ? `${pi.failed} 项资源未能加载` : '资源加载超时，请检查网络');
      }
    } else if (this.state === 'ready') {
      this.fade += dt / 0.35;
      if (this.fade >= 1) this.active = false;
    }
  }

  tap(x, y) {
    if (this.state !== 'fail') return false;
    const hit = (r) => r && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
    if (hit(this._retry)) { this.retry(); return true; }
    if (hit(this._enter)) { this.enterAnyway(); return true; }
    return false;
  }

  render(ctx) {
    if (!this.active) return;
    const w = this.w, h = this.h, t = this.t;
    ctx.save();
    ctx.globalAlpha = this.state === 'ready' ? Math.max(0, 1 - this.fade) : 1;

    // 深海底色 + 缓动涌浪，和主菜单同一套色温
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#04101a');
    bg.addColorStop(0.55, '#071c26');
    bg.addColorStop(1, '#031018');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.lineWidth = 1;
    for (let i = 0; i < 3; i++) {
      ctx.strokeStyle = `rgba(130,215,215,${0.10 - i * 0.02})`;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 18) {
        const y = h * (0.62 + i * 0.07) + Math.sin(x * 0.014 + t * 1.1 + i * 1.4) * 8;
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    ctx.textAlign = 'center';
    ctx.fillStyle = '#f3dfae';
    ctx.font = 'bold 32px sans-serif';
    ctx.fillText('怒潮孤帆', w / 2, h * 0.30);
    ctx.fillStyle = 'rgba(196,224,226,0.72)';
    ctx.font = '12px sans-serif';
    ctx.fillText('三分钟一局 · 活下来，把构筑带回家', w / 2, h * 0.30 + 26);

    if (this.state === 'fail') {
      this._renderFail(ctx);
    } else {
      this._renderProgress(ctx);
    }

    this._renderAge(ctx);
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(170,200,205,0.42)';
    ctx.font = '10px sans-serif';
    ctx.fillText(`v${CONFIG.telemetry.version} · 单人内容 / 主动技 / 联机大厅`, w / 2, h - 12);
    ctx.restore();
  }

  _renderProgress(ctx) {
    const w = this.w, h = this.h;
    const bw = Math.min(300, w * 0.64), bh = 6;
    const bx = (w - bw) / 2, by = h * 0.48;
    ctx.fillStyle = 'rgba(190,230,232,0.14)';
    roundRect(ctx, bx, by, bw, bh, UI.radius.pill);
    ctx.fill();
    const fw = Math.max(4, bw * Math.min(1, this.p));
    const g = ctx.createLinearGradient(bx, 0, bx + bw, 0);
    g.addColorStop(0, '#d8b978');
    g.addColorStop(1, '#ffe6a8');
    ctx.fillStyle = g;
    roundRect(ctx, bx, by, fw, bh, UI.radius.pill);
    ctx.fill();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#f0d79c';
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText(`${Math.round(Math.min(1, this.p) * 100)}%`, w / 2, by + 28);
    ctx.fillStyle = 'rgba(180,208,212,0.66)';
    ctx.font = '11px sans-serif';
    const pi = this._info;
    const info = pi && pi.total ? `${pi.loaded + pi.failed}/${pi.total} 项资源` : '连接潮汐…';
    ctx.fillText(`正在整备船只 · ${info}`, w / 2, by + 48);
  }

  _renderFail(ctx) {
    const w = this.w, h = this.h;
    const pw = Math.min(340, w - 32), ph = 196;
    const px = (w - pw) / 2, py = h * 0.46 - ph / 2;
    panel(ctx, px, py, pw, ph, { shadow: true });

    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffb3a2';
    ctx.font = 'bold 17px sans-serif';
    ctx.fillText('资源加载失败', w / 2, py + 34);
    ctx.fillStyle = 'rgba(198,218,220,0.8)';
    ctx.font = '12px sans-serif';
    ctx.fillText(this.error, w / 2, py + 60);
    ctx.fillStyle = 'rgba(160,190,194,0.55)';
    ctx.font = '10px sans-serif';
    ctx.fillText('请检查网络后重试；也可先进入，缺失图标会使用矢量兜底', w / 2, py + 82);

    const rw = 132, rh = 42;
    const rx = (w - rw) / 2, ry = py + 102;
    ctx.fillStyle = '#d8b978';
    roundRect(ctx, rx, ry, rw, rh, UI.radius.card);
    ctx.fill();
    ctx.fillStyle = '#10202a';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText('重试', w / 2, ry + 27);
    this._retry = { x: rx, y: ry, w: rw, h: rh };

    const ew = 132, eh = 36;
    const ex = (w - ew) / 2, ey = py + 152;
    ctx.strokeStyle = 'rgba(160,200,205,0.35)';
    ctx.lineWidth = 1;
    roundRect(ctx, ex, ey, ew, eh, UI.radius.card);
    ctx.stroke();
    ctx.fillStyle = 'rgba(205,228,230,0.78)';
    ctx.font = '12px sans-serif';
    ctx.fillText('仍然进入', w / 2, ey + 23);
    this._enter = { x: ex, y: ey, w: ew, h: eh };
  }

  // 官方 12+ 适龄提示版式：蓝底白字标识 + 规范文案 + 完整健康忠告同屏
  _renderAge(ctx) {
    const w = this.w, h = this.h;
    const bw = 46, bh = 54;
    const bx = 16, by = h - bh - 18;

    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    roundRect(ctx, bx + 2, by + 3, bw, bh, 5);
    ctx.fill();
    const g = ctx.createLinearGradient(0, by, 0, by + bh);
    g.addColorStop(0, '#3f97d8');
    g.addColorStop(1, '#1c5f9d');
    ctx.fillStyle = g;
    roundRect(ctx, bx, by, bw, bh, 5);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 1;
    roundRect(ctx, bx + 2.5, by + 2.5, bw - 5, bh - 5, 3.5);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.font = 'bold 8px sans-serif';
    ctx.fillText('适龄提示', bx + bw / 2, by + 13);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 21px sans-serif';
    ctx.fillText('12+', bx + bw / 2, by + 40);

    const tx = bx + bw + 10;
    const maxW = w - tx - 16;
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(214,238,241,0.86)';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText(AGE_TEXT, tx, by + 12);

    ctx.fillStyle = 'rgba(170,200,205,0.55)';
    ctx.font = '10px sans-serif';
    const lines = this._wrapHealth(ctx, HEALTH_TEXT, maxW);
    const lh = lines.length > 3 ? 11 : 13;
    let ly = by + 28;
    for (const line of lines) {
      ctx.fillText(line, tx, ly);
      ly += lh;
    }
  }

  _wrapHealth(ctx, text, maxW) {
    const lines = [];
    let line = '';
    for (const ch of text) {
      const test = line + ch;
      if (line && ctx.measureText(test).width > maxW) {
        lines.push(line);
        line = ch;
      } else {
        line = test;
      }
    }
    if (line) lines.push(line);
    return lines;
  }
}
