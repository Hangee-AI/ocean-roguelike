// PvP 竞技场渲染（开发页 / 主线 PvP 均可复用）
// 只读 PvpSession.getView() 或快照数据，不参与任何判定。
import { PVP_RULES, phaseLabel, stormAt } from './rules.js';
import { RECONNECT_GRACE_MS } from '../net/protocol.js';
import { CONFIG } from '../config.js';

const C = {
  deep: '#081322',
  sea: '#096574',
  seaDark: '#063b47',
  foam: '#d6f2f4',
  brass: '#d8b978',
  danger: '#c8544a',
  self: '#f0d79c',
  ally: '#8fd8b0',
  enemy: '#ff8a7a',
  ink: 'rgba(3,10,15,0.72)',
};

const FISH_COLORS = {
  common: '#7fd0c8',
  swift: '#d8b978',
  armored: '#a9b6b3',
};

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// 武器/被动元数据：只取名字与首字图标，不读任何数值参与判定
const W_META = {};
for (const [id, w] of Object.entries(CONFIG.weapons || {})) {
  W_META[id] = { name: (w && w.name) || id, max: (w && w.maxLevel) || 5 };
}
const PASSIVE_IDS = new Set((CONFIG.buildFocus && CONFIG.buildFocus.passives) || []);

// 把 ship.build / 顶层字段归一成面板要的形态；缺数据返回 null
function readBuild(ship) {
  if (!ship) return null;
  const src = ship.build && typeof ship.build === 'object' ? ship.build : ship;
  const lvRaw = Number(src.level);
  const level = Number.isFinite(lvRaw) && lvRaw > 0 ? Math.round(lvRaw) : null;
  const weapons = [];
  const wIn = src.weapons;
  if (Array.isArray(wIn)) {
    for (const it of wIn) {
      const id = typeof it === 'string' ? it : it && it.id;
      if (!id || PASSIVE_IDS.has(id)) continue;
      weapons.push({ id, lv: Math.max(1, Math.round(Number(it.lv ?? it.level ?? 1)) || 1) });
    }
  } else if (wIn && typeof wIn === 'object') {
    for (const [id, lv] of Object.entries(wIn)) {
      const n = Math.round(Number(lv));
      if (n > 0 && !PASSIVE_IDS.has(id)) weapons.push({ id, lv: n });
    }
  }
  const pIn = src.passives ?? ship.passiveCount;
  const passiveCount = Array.isArray(pIn)
    ? pIn.length
    : pIn && typeof pIn === 'object'
      ? Object.values(pIn).filter((v) => Number(v) > 0).length
      : Number(pIn) > 0 ? Math.round(Number(pIn)) : 0;
  const eIn = src.evolved ?? ship.evolvedCount;
  const evolved = Array.isArray(eIn)
    ? eIn.slice()
    : eIn && typeof eIn === 'object'
      ? Object.keys(eIn).filter((k) => eIn[k])
      : Number(eIn) > 0 ? Math.round(Number(eIn)) : 0;
  if (level == null && !weapons.length && !passiveCount && !evolved) return null;
  return { level, weapons, passiveCount, evolved };
}

function fmtTime(sec) {
  const s = Math.max(0, Math.ceil(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export class PvpRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.w = 1;
    this.h = 1;
    this.vw = 1;
    this.vh = 1;
    // 刘海/圆角安全区：世界层铺满，HUD 面板内收（与主游戏共用 __SAFE_AREA 口径）
    this.safe = { top: 0, right: 0, bottom: 0, left: 0 };
    this.scale = 1;
    this.cam = { x: PVP_RULES.arena.width / 2, y: PVP_RULES.arena.height / 2 };
    this.camReady = false;
    this._grad = null;
    this._dots = [];
    // 命中反馈：由快照事件一次性触发，只在表现层衰减，不影响判定
    this.fx = [];
    this._seenEv = new Set();
    this._shake = 0;
    // 网络状态：本地累计重连时长 + 恢复提示余量（只读 view.connection）
    this._reconnectT = 0;
    this._prevConn = null;
    this._restoredT = 0;
    this._sinkFlash = 0; // 自己沉没时的红色边缘余量
    this._hitDir = 0; // 受击方向提示余量
    this._hitAng = 0; // 受击来源方位（屏幕坐标弧度）
    let seed = 20261201;
    const rnd = () => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    };
    for (let i = 0; i < 180; i++) {
      this._dots.push({
        x: rnd() * PVP_RULES.arena.width,
        y: rnd() * PVP_RULES.arena.height,
        r: 0.6 + rnd() * 1.8,
        a: 0.03 + rnd() * 0.06,
      });
    }
  }

  resize(w, h, dpr = 1) {
    this.w = w;
    this.h = h;
    this.dpr = dpr;
    this.canvas.width = Math.max(1, Math.floor(w * dpr));
    this.canvas.height = Math.max(1, Math.floor(h * dpr));
    this.scale = clamp(Math.min(w / 960, h / 600), 0.72, 1.2);
    this._grad = null;
    this.vw = w;
    this.vh = h;
  }

  // 安全区只影响 HUD 面板：世界层仍按整屏绘制，摇杆/结算仍用整屏坐标
  setSafeArea(safe) {
    const s = safe || {};
    this.safe = {
      top: Math.max(0, Math.round(s.top || 0)),
      right: Math.max(0, Math.round(s.right || 0)),
      bottom: Math.max(0, Math.round(s.bottom || 0)),
      left: Math.max(0, Math.round(s.left || 0)),
    };
  }

  _seaGradient() {
    if (this._grad) return this._grad;
    const g = this.ctx.createLinearGradient(0, 0, this.w * 0.4, this.h);
    g.addColorStop(0, '#0b2230');
    g.addColorStop(0.45, C.seaDark);
    g.addColorStop(1, C.deep);
    this._grad = g;
    return g;
  }

  _worldToScreen(x, y) {
    return {
      x: (x - this.cam.x) * this.scale + this.w / 2,
      y: (y - this.cam.y) * this.scale + this.h / 2,
    };
  }

  _updateCamera(view, dt, idle) {
    const arena = PVP_RULES.arena;
    const target = view && view.self ? view.self : { x: arena.width / 2, y: arena.height / 2 };
    if (!this.camReady) {
      this.cam.x = target.x;
      this.cam.y = target.y;
      this.camReady = true;
    }
    const k = Math.min(1, dt * (idle ? 0.6 : 3.6));
    this.cam.x += (target.x - this.cam.x) * k;
    this.cam.y += (target.y - this.cam.y) * k;
    const halfW = this.w / this.scale / 2;
    const halfH = this.h / this.scale / 2;
    if (arena.width > halfW * 2) this.cam.x = clamp(this.cam.x, halfW, arena.width - halfW);
    else this.cam.x = arena.width / 2;
    if (arena.height > halfH * 2) this.cam.y = clamp(this.cam.y, halfH, arena.height - halfH);
    else this.cam.y = arena.height / 2;
  }

  // ── 幕布（未进入对局时）────────────────────────────────────
  renderIdle(time = 0, { brand = true } = {}) {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = this._seaGradient();
    ctx.fillRect(0, 0, this.w, this.h);
    this._updateCamera(null, 0.016, true);
    ctx.save();
    ctx.translate(this.w / 2, this.h / 2);
    ctx.scale(this.scale, this.scale);
    ctx.translate(-this.cam.x, -this.cam.y);
    this._drawSeaTexture(time, null);
    ctx.restore();
    this._drawVignette();
    if (brand) this._drawBrand();
  }

  _drawBrand() {
    const ctx = this.ctx;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(214,242,244,0.9)';
    ctx.font = `900 ${Math.round(Math.min(this.w * 0.05, 40))}px "PingFang SC", "Microsoft YaHei", sans-serif`;
    ctx.fillText('怒潮孤帆 · PVP 对决', this.w / 2, this.h * 0.28);
    ctx.fillStyle = 'rgba(216,185,120,0.8)';
    ctx.font = `600 ${Math.round(Math.min(this.w * 0.016, 14))}px "PingFang SC", sans-serif`;
    ctx.fillText('ONLINE ARENA · 建设 2:30 / 决战 1:30', this.w / 2, this.h * 0.28 + 30);
    ctx.restore();
  }

  // ── 对局 ───────────────────────────────────────────────────
  render(view, { dt = 0.016, time = 0, mode = 'online', hint = '', input = null } = {}) {
    const ctx = this.ctx;
    const step = clamp(dt, 0, 0.05);
    this._syncCombat(view);
    this._updateNet(view, step);
    this._shake = Math.max(0, this._shake - step * 26);
    this._sinkFlash = Math.max(0, this._sinkFlash - step);
    this._hitDir = Math.max(0, this._hitDir - step * 1.4);
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = this._seaGradient();
    ctx.fillRect(0, 0, this.w, this.h);

    this._updateCamera(view, dt, false);
    const shx = this._shake > 0 ? Math.sin(time * 97) * this._shake : 0;
    const shy = this._shake > 0 ? Math.cos(time * 83) * this._shake * 0.6 : 0;
    ctx.save();
    ctx.translate(this.w / 2 + shx, this.h / 2 + shy);
    ctx.scale(this.scale, this.scale);
    ctx.translate(-this.cam.x, -this.cam.y);

    this._drawSeaTexture(time, view);
    this._drawArena(view);
    this._drawStorm(view, time);
    this._drawChestZone(time);
    this._drawFish(view, time);
    this._drawBullets(view);
    this._drawShips(view, time);
    this._drawCombatFx(step);
    ctx.restore();

    this._drawVignette();
    // HUD 面板统一按安全区 translate；世界层、摇杆与结算覆盖层仍用整屏坐标
    const sa = this.safe || { top: 0, right: 0, bottom: 0, left: 0 };
    ctx.save();
    ctx.translate(sa.left, sa.top);
    const ow = this.w, oh = this.h;
    this.w = Math.max(240, ow - sa.left - sa.right);
    this.h = Math.max(160, oh - sa.top - sa.bottom);
    this._drawHud(view, { mode, time, hint });
    this._drawStartCountdown(view);
    this.w = ow;
    this.h = oh;
    ctx.restore();
    if (input && input.active) this._drawJoystick(input);
    if (view.ended) this._drawEnd(view);
  }

  // ── 命中反馈（只消费快照事件，事件本身不带表现）──────────────
  _syncCombat(view) {
    const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    const evs = view.events || [];
    if (this._seenEv.size > 300) {
      for (const k of this._seenEv) {
        if (now - (Number(k.split('|')[0]) || 0) > 5000) this._seenEv.delete(k);
      }
    }
    for (const ev of evs) {
      const at = ev._at || now;
      const key = `${at}|${ev.type}|${ev.x || 0}|${ev.y || 0}|${ev.dmg || 0}|${ev.a || 0}|${ev.id == null ? '' : ev.id}|${ev.by == null ? '' : ev.by}`;
      if (this._seenEv.has(key)) continue;
      this._seenEv.add(key);
      // 首帧/重连后不回放过期事件，避免旧命中一起炸开
      if (now - at > 1500) continue;
      const mine = ev.by === view.selfId;
      if (ev.type === 'hit') {
        this.fx.push({ kind: 'hit', x: ev.x, y: ev.y, t: 0, life: 0.34, dmg: ev.dmg || 0, mine });
        if (ev.target === view.selfId) {
          this._shake = Math.min(7, 2.4 + (ev.dmg || 10) * 0.06);
          // 受击方位：从命中点相对自机中心取角度，屏幕边缘给红色箭头
          const self = view.self;
          if (self && Number.isFinite(Number(ev.x)) && Number.isFinite(Number(ev.y))) {
            this._hitAng = Math.atan2(ev.y - self.y, ev.x - self.x);
            this._hitDir = 1;
          }
        }
      } else if (ev.type === 'ram') {
        this.fx.push({ kind: 'ram', x: ev.x, y: ev.y, t: 0, life: 0.5, dmg: ev.dmg || 0, mine: true });
        this._shake = Math.min(9, 5 + (ev.dmg || 10) * 0.05);
      } else if (ev.type === 'shot') {
        this.fx.push({ kind: 'shot', x: ev.x, y: ev.y, a: ev.a || 0, t: 0, life: 0.22, mine });
      } else if (ev.type === 'fishHit') {
        this.fx.push({ kind: 'fish', x: ev.x, y: ev.y, t: 0, life: 0.26, dmg: 0 });
      } else if (ev.type === 'fishKill') {
        this.fx.push({
          kind: 'fishKill', x: ev.x, y: ev.y, t: 0, life: 0.62, dmg: 0,
          mine, ally: view.mode === 'coop' && ev.by !== view.selfId,
        });
      } else if (ev.type === 'sink') {
        const s = (view.ships || []).find((x) => x.id === ev.id);
        if (!s) continue;
        this.fx.push({ kind: 'sink', x: s.x, y: s.y, t: 0, life: 0.85, dmg: 0, mine: ev.id === view.selfId });
        if (ev.id === view.selfId) {
          this._shake = 9;
          this._sinkFlash = 0.6;
        }
      } else if (ev.type === 'respawn') {
        const s = (view.ships || []).find((x) => x.id === ev.id);
        if (!s) continue;
        this.fx.push({ kind: 'respawn', x: s.x, y: s.y, t: 0, life: 0.75, mine: ev.id === view.selfId });
      }
    }
    if (this.fx.length > 40) this.fx.splice(0, this.fx.length - 40);
  }

  _updateNet(view, dt) {
    // local 视作在线：本地切线上时不该弹"网络已恢复"
    const conn = !view.connection || view.connection === 'local' ? 'online' : view.connection;
    if (conn === 'reconnecting' || conn === 'offline') this._reconnectT += dt;
    else this._reconnectT = 0;
    if (this._prevConn && this._prevConn !== 'online' && conn === 'online') this._restoredT = 2.2;
    if (this._restoredT > 0) this._restoredT = Math.max(0, this._restoredT - dt);
    this._prevConn = conn;
  }

  _drawCombatFx(dt) {
    const ctx = this.ctx;
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const f = this.fx[i];
      f.t += dt;
      const k = Math.min(1, f.t / f.life);
      if (k >= 1) { this.fx.splice(i, 1); continue; }
      ctx.save();
      if (f.kind === 'fish') {
        ctx.strokeStyle = `rgba(214,242,244,${0.5 * (1 - k)})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(f.x, f.y, 4 + 10 * k, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        continue;
      }
      if (f.kind === 'fishKill') {
        const rk = f.mine ? '255,214,140' : f.ally ? '143,216,176' : '255,138,122';
        ctx.strokeStyle = `rgba(${rk},${0.75 * (1 - k)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(f.x, f.y, 8 + 20 * k, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = `rgba(${rk},${0.95 * (1 - k * 0.7)})`;
        ctx.font = 'bold 13px "PingFang SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(f.mine ? '+1' : f.ally ? '队友+1' : '对手+1', f.x, f.y - 12 - 16 * k);
        ctx.restore();
        continue;
      }
      if (f.kind === 'respawn') {
        // 复活：白色亮核 + 两圈上浮光环，金色=自己、绿色=队友
        const rk = f.mine ? '240,215,156' : '143,216,176';
        ctx.strokeStyle = `rgba(255,248,228,${0.85 * (1 - k)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(f.x, f.y, 6 + 16 * k, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = `rgba(${rk},${0.8 * (1 - k)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(f.x, f.y, 12 + 30 * k, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = `rgba(${rk},${0.4 * (1 - k)})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(f.x, f.y, 24 + 46 * k, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        continue;
      }
      if (f.kind === 'sink') {
        ctx.strokeStyle = `rgba(214,242,244,${0.8 * (1 - k)})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(f.x, f.y, 16 + 46 * k, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = `rgba(255,176,150,${0.6 * (1 - k)})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(f.x, f.y, 8 + 70 * k, 0, Math.PI * 2);
        ctx.stroke();
        // 碎片水花：六向短划，沉船瞬间的"炸开"感
        ctx.strokeStyle = `rgba(214,242,244,${0.7 * (1 - k)})`;
        ctx.lineWidth = 2;
        for (let a = 0; a < 6; a++) {
          const ang = a * Math.PI / 3 + 0.4;
          const rr = 10 + 38 * k;
          ctx.beginPath();
          ctx.moveTo(f.x + Math.cos(ang) * rr, f.y + Math.sin(ang) * rr);
          ctx.lineTo(f.x + Math.cos(ang) * (rr + 8), f.y + Math.sin(ang) * (rr + 8));
          ctx.stroke();
        }
        ctx.restore();
        continue;
      }
      if (f.kind === 'shot') {
        const sc = f.mine ? '255,214,140' : '255,150,120';
        ctx.translate(f.x, f.y);
        ctx.rotate(f.a || 0);
        ctx.fillStyle = `rgba(${sc},${0.65 * (1 - k)})`;
        ctx.beginPath();
        ctx.moveTo(4, 0);
        ctx.lineTo(26, -6);
        ctx.lineTo(26, 6);
        ctx.closePath();
        ctx.fill();
        // 炮口亮核：小屏上也能一眼看到"这炮是刚开的"
        ctx.fillStyle = `rgba(255,248,228,${0.95 * (1 - k)})`;
        ctx.beginPath();
        ctx.arc(8, 0, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = `rgba(${sc},${0.9 * (1 - k)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(8, 0, 5 + 10 * k, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        continue;
      }
      const heavy = f.kind === 'ram';
      const rgb = heavy ? '216,185,120' : f.mine ? '255,214,140' : '255,138,122';
      const r0 = heavy ? 10 : 5;
      const r1 = heavy ? 34 : 18;
      ctx.strokeStyle = `rgba(${rgb},${(heavy ? 0.85 : 0.7) * (1 - k)})`;
      ctx.lineWidth = heavy ? 3 : 2;
      ctx.beginPath();
      ctx.arc(f.x, f.y, r0 + (r1 - r0) * k, 0, Math.PI * 2);
      ctx.stroke();
      // 四向火花：让"打实了"在怪海里也能看见
      const sp = heavy ? 14 : 8;
      ctx.strokeStyle = `rgba(${rgb},${0.8 * (1 - k)})`;
      ctx.lineWidth = 1.6;
      for (let a = 0; a < 4; a++) {
        const ang = a * Math.PI / 2 + Math.PI / 4;
        const rr = r0 + sp * k;
        ctx.beginPath();
        ctx.moveTo(f.x + Math.cos(ang) * rr, f.y + Math.sin(ang) * rr);
        ctx.lineTo(f.x + Math.cos(ang) * (rr + 5), f.y + Math.sin(ang) * (rr + 5));
        ctx.stroke();
      }
      if (f.dmg > 0) {
        ctx.fillStyle = `rgba(${rgb},${0.95 * (1 - k * 0.7)})`;
        ctx.font = `bold ${heavy ? 16 : 13}px "PingFang SC", sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText(`-${Math.round(f.dmg)}`, f.x, f.y - 14 - 18 * k);
      }
      ctx.restore();
    }
  }

  _drawSeaTexture(time, view) {
    const ctx = this.ctx;
    const arena = PVP_RULES.arena;
    const halfW = this.w / this.scale / 2;
    const halfH = this.h / this.scale / 2;
    const x0 = Math.max(0, this.cam.x - halfW - 40);
    const x1 = Math.min(arena.width, this.cam.x + halfW + 40);
    const y0 = Math.max(0, this.cam.y - halfH - 40);
    const y1 = Math.min(arena.height, this.cam.y + halfH + 40);

    // 波光：横向正弦亮线，暗海+亮浪尖（§6.1）
    ctx.save();
    ctx.lineWidth = 1.4;
    for (let y = y0; y <= y1; y += 96) {
      const alpha = 0.05 + 0.03 * Math.sin((y + time * 24) * 0.011);
      ctx.strokeStyle = `rgba(214,242,244,${Math.max(0.02, alpha)})`;
      ctx.beginPath();
      for (let x = x0; x <= x1; x += 48) {
        const yy = y + Math.sin(x * 0.006 + time * 0.9) * 7 + Math.sin(x * 0.013 - time * 0.55) * 3;
        if (x === x0) ctx.moveTo(x, yy);
        else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }
    for (const d of this._dots) {
      if (d.x < x0 || d.x > x1 || d.y < y0 || d.y > y1) continue;
      ctx.fillStyle = `rgba(214,242,244,${d.a})`;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 海面反光斑（决战期偏红）
    if (view && view.phase === 'battle') {
      const p = 0.04 + 0.02 * Math.sin(time * 2);
      ctx.fillStyle = `rgba(200,84,74,${p})`;
      ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    }
  }

  _drawArena() {
    const ctx = this.ctx;
    const arena = PVP_RULES.arena;
    ctx.save();
    ctx.strokeStyle = 'rgba(216,185,120,0.22)';
    ctx.lineWidth = 3;
    ctx.setLineDash([16, 14]);
    ctx.strokeRect(40, 40, arena.width - 80, arena.height - 80);
    ctx.setLineDash([]);
    for (let x = 80; x < arena.width - 40; x += 220) {
      for (const y of [52, arena.height - 52]) {
        ctx.fillStyle = 'rgba(216,185,120,0.35)';
        ctx.beginPath();
        ctx.arc(x, y, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    for (let y = 80; y < arena.height - 40; y += 220) {
      for (const x of [52, arena.width - 52]) {
        ctx.fillStyle = 'rgba(216,185,120,0.35)';
        ctx.beginPath();
        ctx.arc(x, y, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  _drawStorm(view, time) {
    const storm = view.storm;
    if (!storm) return;
    const ctx = this.ctx;
    ctx.save();
    if (!storm.active) {
      ctx.strokeStyle = 'rgba(216,185,120,0.14)';
      ctx.lineWidth = 2;
      ctx.setLineDash([10, 12]);
      ctx.beginPath();
      ctx.arc(storm.x, storm.y, storm.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
      return;
    }
    // 圈外压暗（even-odd 掏洞）
    const arena = PVP_RULES.arena;
    ctx.beginPath();
    ctx.rect(-400, -400, arena.width + 800, arena.height + 800);
    ctx.arc(storm.x, storm.y, Math.max(10, storm.r), 0, Math.PI * 2, true);
    ctx.fillStyle = 'rgba(4,8,14,0.56)';
    ctx.fill('evenodd');

    const pulse = 0.55 + 0.2 * Math.sin(time * 5);
    // 1 秒后的收缩圈：提前看到"墙在靠近"，而不是等被压到才反应
    const nextR = stormAt((Number(view.time) || 0) + 1, PVP_RULES, { x: storm.x, y: storm.y }).r;
    if (nextR < storm.r - 0.5) {
      ctx.strokeStyle = 'rgba(200,84,74,0.32)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([8, 8]);
      ctx.beginPath();
      ctx.arc(storm.x, storm.y, Math.max(6, nextR), 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.strokeStyle = `rgba(200,84,74,${pulse})`;
    ctx.lineWidth = 4;
    ctx.shadowColor = 'rgba(200,84,74,0.8)';
    ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.arc(storm.x, storm.y, Math.max(10, storm.r), 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;
    // 圈内八向刻度：给"往里走"一个明确方向，缩圈时不至于看不出安全侧
    ctx.strokeStyle = 'rgba(255,180,150,0.4)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.2;
      const r0 = Math.max(10, storm.r) - 3;
      ctx.beginPath();
      ctx.moveTo(storm.x + Math.cos(a) * r0, storm.y + Math.sin(a) * r0);
      ctx.lineTo(storm.x + Math.cos(a) * (r0 - 10), storm.y + Math.sin(a) * (r0 - 10));
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawChestZone(time) {
    const ctx = this.ctx;
    const arena = PVP_RULES.arena;
    const cx = arena.width / 2;
    const cy = arena.height / 2;
    const R = 250;
    ctx.save();
    ctx.strokeStyle = `rgba(216,185,120,${0.16 + 0.05 * Math.sin(time * 1.4)})`;
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 10]);
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(216,185,120,0.35)';
    ctx.font = 'bold 15px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('沉船宝箱区', cx, cy - R - 12);
    ctx.restore();
  }

  _drawFish(view, time) {
    const ctx = this.ctx;
    for (const f of view.fish || []) {
      const color = FISH_COLORS[f.kind] || FISH_COLORS.common;
      const wobble = Math.sin(time * 3 + (f.id || 0)) * 0.2;
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.rotate((f.a || 0) + wobble);
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.9;
      ctx.beginPath();
      ctx.ellipse(0, 0, 11, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.6;
      ctx.beginPath();
      ctx.moveTo(-9, 0);
      ctx.lineTo(-17, -5);
      ctx.lineTo(-17, 5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  _drawBullets(view) {
    const ctx = this.ctx;
    const coop = view.mode === 'coop';
    for (const b of view.bullets || []) {
      const color = b.owner === view.selfId ? C.self : coop ? C.ally : C.enemy;
      ctx.save();
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.28;
      ctx.beginPath();
      ctx.arc(b.x, b.y, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.95;
      ctx.beginPath();
      ctx.arc(b.x, b.y, 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  _drawShips(view, time) {
    const ctx = this.ctx;
    const coop = view.mode === 'coop';
    for (const ship of view.ships || []) {
      const isSelf = ship.id === view.selfId;
      const isAlly = coop && !isSelf;
      const color = isSelf ? C.self : isAlly ? C.ally : C.enemy;
      if (!ship.alive) { this._drawWreck(ship, color); continue; }

      // 队伍光环
      ctx.save();
      ctx.strokeStyle = isSelf
        ? 'rgba(240,215,156,0.4)'
        : isAlly ? 'rgba(143,216,176,0.4)' : 'rgba(255,138,122,0.38)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(ship.x, ship.y, 34, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // 尾迹
      const sp = Math.hypot(ship.vx || 0, ship.vy || 0);
      if (sp > 40) {
        const back = Math.atan2(ship.vy, ship.vx) + Math.PI;
        ctx.save();
        ctx.strokeStyle = `rgba(214,242,244,${Math.min(0.3, sp / 1200)})`;
        ctx.lineWidth = 3;
        for (const off of [-10, 10]) {
          const ox = Math.cos(back + Math.PI / 2) * off;
          const oy = Math.sin(back + Math.PI / 2) * off;
          ctx.beginPath();
          ctx.moveTo(ship.x + ox - Math.cos(back) * 26, ship.y + oy - Math.sin(back) * 26);
          ctx.lineTo(ship.x + ox - Math.cos(back) * 54, ship.y + oy - Math.sin(back) * 54);
          ctx.stroke();
        }
        ctx.restore();
      }

      ctx.save();
      ctx.translate(ship.x, ship.y);
      ctx.rotate((ship.a || 0) + Math.PI / 2);

      // 阴影
      ctx.fillStyle = 'rgba(2,8,12,0.4)';
      ctx.beginPath();
      ctx.ellipse(0, 6, 20, 34, 0, 0, Math.PI * 2);
      ctx.fill();

      // 船壳
      ctx.fillStyle = isSelf ? '#6d5637' : isAlly ? '#4f5a37' : '#5a3b34';
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -40);
      ctx.quadraticCurveTo(19, -12, 16, 18);
      ctx.lineTo(10, 31);
      ctx.lineTo(-10, 31);
      ctx.lineTo(-16, 18);
      ctx.quadraticCurveTo(-19, -12, 0, -40);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 甲板
      ctx.fillStyle = 'rgba(196,158,104,0.55)';
      ctx.beginPath();
      ctx.ellipse(0, 2, 9, 20, 0, 0, Math.PI * 2);
      ctx.fill();

      // 桅杆与帆
      ctx.strokeStyle = '#3a2a1b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -26);
      ctx.lineTo(0, 12);
      ctx.stroke();
      const billow = 1 + 0.08 * Math.sin(time * 4 + ship.id);
      ctx.fillStyle = isSelf || isAlly ? 'rgba(240,238,220,0.92)' : 'rgba(238,214,208,0.9)';
      ctx.beginPath();
      ctx.moveTo(1, -26);
      ctx.quadraticCurveTo(18 * billow, -14, 14, 0);
      ctx.lineTo(1, -2);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-1, -18);
      ctx.quadraticCurveTo(-14, -8, -11, 4);
      ctx.lineTo(-1, 2);
      ctx.closePath();
      ctx.fill();

      // 船首斜桅 / 炮门
      ctx.strokeStyle = C.brass;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -40);
      ctx.lineTo(0, -50);
      ctx.stroke();
      ctx.fillStyle = '#251a12';
      for (const py of [-6, 6, 16]) {
        ctx.beginPath();
        ctx.arc(16, py, 2.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(-16, py, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // 血条 + 名字
      const hpK = clamp((ship.hp || 0) / (ship.maxHp || 100), 0, 1);
      const bw = 52;
      const bx = ship.x - bw / 2;
      const by = ship.y - 58;
      ctx.save();
      ctx.fillStyle = 'rgba(4,10,14,0.7)';
      roundRect(ctx, bx - 1, by - 1, bw + 2, 7, 3);
      ctx.fill();
      ctx.fillStyle = hpK > 0.5 ? '#8fd8b0' : hpK > 0.25 ? '#e0c06a' : '#e06a5a';
      roundRect(ctx, bx, by, bw * hpK, 5, 2.5);
      ctx.fill();
      // 结算覆盖层会压住战场，世界层名字不再绘制，避免结算页中央留一个孤立的「我」
      if (!view.ended) {
        ctx.fillStyle = color;
        ctx.font = 'bold 12px "PingFang SC", sans-serif';
        ctx.textAlign = 'center';
        const bld = readBuild(ship);
        const lvTag = bld && bld.level != null ? ` · Lv.${bld.level}` : '';
        ctx.fillText(`${ship.name || (isSelf ? '我' : isAlly ? '队友' : '对手')}${lvTag}`, ship.x, by - 6);
      }
      ctx.restore();
    }
  }

  _drawWreck(ship, color) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(ship.x, ship.y);
    ctx.rotate((ship.a || 0) + Math.PI / 2);
    ctx.fillStyle = 'rgba(3,8,10,0.72)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 18, 30, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#4a3524';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-12, -20);
    ctx.lineTo(10, 16);
    ctx.moveTo(12, -14);
    ctx.lineTo(-9, 20);
    ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.fillStyle = `${color}cc`;
    ctx.font = 'bold 12px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    // 标在残骸下方：上方是顶部信息卡与击杀提示，贴太近会互相压字
    ctx.fillText('沉没', ship.x, ship.y + 52);
    ctx.restore();
  }

  _drawVignette() {
    const ctx = this.ctx;
    const g = ctx.createRadialGradient(
      this.w / 2, this.h / 2, Math.min(this.w, this.h) * 0.34,
      this.w / 2, this.h / 2, Math.max(this.w, this.h) * 0.75,
    );
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(1,5,9,0.55)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, this.w, this.h);
  }

  _panel(x, y, w, h, accent = 'rgba(214,242,244,0.16)') {
    const ctx = this.ctx;
    ctx.save();
    ctx.fillStyle = C.ink;
    roundRect(ctx, x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }

  _drawHud(view, { mode, time }) {
    const ctx = this.ctx;
    const w = this.w;
    const coop = view.mode === 'coop';
    const isBattle = view.phase === 'battle';
    const ended = view.ended;

    // 终局最后 10 秒：屏幕边缘红晕呼吸，与阶段条读秒/「终局」角标同步
    if (isBattle && !ended && view.battleLeft <= 10 && view.battleLeft > 0) {
      const pulse = 0.5 + 0.5 * Math.sin(time * 5);
      const vg = ctx.createRadialGradient(
        w / 2, this.h / 2, Math.min(w, this.h) * 0.3,
        w / 2, this.h / 2, Math.max(w, this.h) * 0.66,
      );
      vg.addColorStop(0, 'rgba(190,60,48,0)');
      vg.addColorStop(1, `rgba(190,60,48,${(0.1 + 0.09 * pulse).toFixed(3)})`);
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, w, this.h);
    }

    // 顶部阶段条
    const pw = 232;
    const px = w / 2 - pw / 2;
    // 建设期最后 10 秒：提前提示即将开战，避免读秒结束才反应过来
    const preBattle = !isBattle && !ended && view.phase === 'build' && view.buildLeft <= 10 && view.buildLeft > 0;
    const barAccent = isBattle
      ? 'rgba(200,84,74,0.5)'
      : preBattle
        ? `rgba(216,185,120,${0.45 + 0.35 * (0.5 + 0.5 * Math.sin(time * 6))})`
        : 'rgba(216,185,120,0.35)';
    this._panel(px, 12, pw, 46, barAccent);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = isBattle ? C.danger : C.brass;
    ctx.font = 'bold 13px "PingFang SC", sans-serif';
    const remain = isBattle ? view.battleLeft : view.buildLeft;
    const phaseText = coop
      ? isBattle ? '决战期 · 风暴缩圈' : '建设期 · 协力清鱼'
      : `${phaseLabel(view.phase)} · ${isBattle ? '互射开启' : '互不伤害'}`;
    ctx.fillText(phaseText, w / 2, 31);
    // 最后 10 秒：读秒变红并脉冲，"终局"角标提示别再拖
    const lastK = isBattle && !ended && view.battleLeft <= 10;
    ctx.fillStyle = lastK
      ? `rgba(255,106,90,${0.68 + 0.32 * Math.sin(time * 8)})`
      : preBattle
        ? `rgba(224,192,106,${0.7 + 0.3 * Math.sin(time * 6)})`
        : C.foam;
    ctx.font = '900 19px "PingFang SC", sans-serif';
    ctx.fillText(fmtTime(ended ? 0 : remain), w / 2, 52);
    if (lastK) {
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(255,150,130,0.9)';
      ctx.font = 'bold 9px "PingFang SC", sans-serif';
      ctx.fillText('终局', px + pw - 10, 52);
    } else if (preBattle) {
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(224,192,106,0.9)';
      ctx.font = 'bold 9px "PingFang SC", sans-serif';
      ctx.fillText('即将开战', px + pw - 10, 52);
    }
    // 比分不再进阶段条：胜负播报交给结算页，局内主信息让位给对手状态面板
    ctx.restore();

    // 尚无队友/对手、已开始提示（阶段条下方）
    if (view.status === 'waiting') {
      this._centerToast(coop ? '等待队友加入…' : '等待对手加入…', 74);
    }

    // 双方信息卡
    this._drawPlayerCard(14, 12, view.self, true, view, time);
    this._drawPlayerCard(w - 14 - 236, 12, view.enemy, false, view, time);

    // 连接/房间状态：颜色跟着连接质量走，别让"重连中"还显示绿灯
    const conn = mode === 'local' ? 'local' : (view.connection || 'online');
    const netColor = conn === 'offline' ? C.enemy : conn === 'reconnecting' ? '#e0c06a' : '#8fd8b0';
    const retrySec = Math.floor(this._reconnectT);
    const chip = conn === 'local'
      ? coop ? '本地合作 · AI 陪练' : '本地训练 · AI 木偶'
      : conn === 'reconnecting' ? `重连中 · ${retrySec}s`
        : conn === 'offline' ? `已断开 · 重试 ${retrySec}s`
          : `在线${view.latency ? ` · ${view.latency}ms` : ''}`;
    const cw = 210;
    this._panel(14, this.h - 40, cw, 26, conn === 'local' ? 'rgba(216,185,120,0.3)' : `${netColor}55`);
    ctx.save();
    ctx.fillStyle = netColor;
    if (conn === 'reconnecting' || conn === 'offline') {
      ctx.globalAlpha = 0.5 + 0.5 * Math.sin(time * 6);
    }
    ctx.beginPath();
    ctx.arc(28, this.h - 27, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(214,242,244,0.86)';
    ctx.font = '12px "PingFang SC", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(chip, 38, this.h - 23);
    if (view.roomCode) {
      ctx.fillStyle = 'rgba(214,242,244,0.5)';
      ctx.textAlign = 'right';
      ctx.fillText(`房间 ${view.roomCode}`, 14 + cw - 10, this.h - 23);
    }
    ctx.restore();

    // 合作局自己沉没：左下观战提示，不挡队友主视野
    if (coop && view.self && view.self.alive === false && !ended) {
      const rs = Number.isFinite(Number(view.self.respawnIn))
        ? Math.max(0, Math.ceil(Number(view.self.respawnIn)))
        : null;
      const txt = rs != null ? `已沉没 · 观战队友 · 复活 ${rs}s` : '已沉没 · 观战队友';
      this._panel(14, this.h - 74, 236, 26, 'rgba(224,106,90,0.45)');
      ctx.save();
      ctx.globalAlpha = 0.6 + 0.4 * Math.sin(time * 5);
      ctx.fillStyle = C.enemy;
      ctx.beginPath();
      ctx.arc(28, this.h - 61, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.save();
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(255,196,176,0.9)';
      ctx.font = '11px "PingFang SC", sans-serif';
      ctx.fillText(txt, 38, this.h - 57);
      ctx.restore();
    }

    // 小地图 + 缩圈剩余时间（与圈内同步，避免只看到红圈不知还剩多久）
    const mm = this._drawMinimap(view);
    // 屏幕外对手/队友：边缘箭头 + 方位，缩圈时也能判断该往哪边打
    this._drawOffscreen(view, time);
    // 受击方向：被打瞬间在来源方位给红色箭头
    this._drawHitDir();
    if (view.storm && view.storm.active && !ended) {
      const left = Math.max(0, (Number(view.time) || 0) - PVP_RULES.buildEnd);
      const total = PVP_RULES.storm.time || 0;
      const rest = Math.max(0, total - left);
      ctx.save();
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(255,176,150,0.8)';
      ctx.font = 'bold 11px "PingFang SC", sans-serif';
      ctx.fillText(`风暴收缩 ${fmtTime(rest)}`, mm.x + mm.w, mm.y - 6);
      ctx.restore();
    }

    // 自己在圈外：屏幕边缘红晕 + 方向箭头（缩圈可读性的最后一道保险）
    if (view.storm && view.storm.active && view.self && view.self.alive && !ended) {
      const s = view.self;
      const d = Math.hypot(s.x - view.storm.x, s.y - view.storm.y);
      if (d > view.storm.r) {
        const a = 0.16 + 0.07 * Math.sin(time * 6);
        const eg = ctx.createRadialGradient(w / 2, this.h / 2, Math.min(w, this.h) * 0.3,
          w / 2, this.h / 2, Math.max(w, this.h) * 0.62);
        eg.addColorStop(0, 'rgba(200,60,45,0)');
        eg.addColorStop(1, `rgba(200,60,45,${a})`);
        ctx.fillStyle = eg;
        ctx.fillRect(0, 0, w, this.h);
        ctx.save();
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(255,196,176,0.95)';
        ctx.font = 'bold 15px "PingFang SC", sans-serif';
        ctx.fillText('风暴侵蚀 · 立刻回圈', w / 2, this.h * 0.68);
        const selfS = this._worldToScreen(s.x, s.y);
        const safeS = this._worldToScreen(view.storm.x, view.storm.y);
        const ang = Math.atan2(safeS.y - selfS.y, safeS.x - selfS.x);
        ctx.translate(w / 2, this.h * 0.68 + 24);
        ctx.rotate(ang);
        ctx.fillStyle = 'rgba(255,196,176,0.9)';
        ctx.beginPath();
        ctx.moveTo(10, 0);
        ctx.lineTo(-6, -7);
        ctx.lineTo(-6, 7);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    // 自己沉没：短促红色边缘，比单行 kill feed 更能"感觉到"船没了
    if (this._sinkFlash > 0) {
      const a = 0.3 * this._sinkFlash;
      const sg = ctx.createRadialGradient(w / 2, this.h / 2, Math.min(w, this.h) * 0.3,
        w / 2, this.h / 2, Math.max(w, this.h) * 0.62);
      sg.addColorStop(0, 'rgba(200,60,45,0)');
      sg.addColorStop(1, `rgba(200,60,45,${a})`);
      ctx.fillStyle = sg;
      ctx.fillRect(0, 0, w, this.h);
    }

    // 状态覆盖提示
    if (view.paused) {
      const partner = view.role === 'guest' ? '房主' : (coop ? '队友' : '对手');
      const secs = Number.isFinite(view.partnerGraceLeft)
        ? `，保留 ${Math.ceil(view.partnerGraceLeft / 1000)} 秒`
        : '（30 秒内可恢复）';
      const grace = Number.isFinite(view.partnerGraceLeft) ? view.partnerGraceLeft : RECONNECT_GRACE_MS;
      this._centerBanner(
        `${partner}掉线 · 等待重连`,
        `对局已暂停${secs}`,
        C.danger,
        clamp(grace / RECONNECT_GRACE_MS, 0, 1),
      );
    } else if (view.stale) {
      this._centerBanner('等待房主数据…', '网络抖动，正在缓冲快照', C.brass);
    } else if (!ended && isBattle && view.time - PVP_RULES.buildEnd < 3) {
      this._centerBanner(
        coop ? '风暴缩圈 · 协力求生' : '风暴缩圈 · 决战开始',
        coop ? '背靠背清鱼，撑到终局' : '借浪接近，撞角决胜',
        C.danger,
      );
    }

    // 命中/击杀提示条：同一事件去重、同类捕鱼合并计数，最多 3 行，避免高频刷屏
    if (view.events && view.events.length) {
      const seen = new Set();
      const lines = [];
      for (const ev of view.events) {
        const key = `${ev.type}|${ev.id == null ? '' : ev.id}|${ev.by == null ? '' : ev.by}|${ev.n == null ? '' : ev.n}|${ev._at == null ? '' : ev._at}`;
        if (seen.has(key)) continue;
        seen.add(key);
        if (ev.type === 'sink') {
          const selfSunk = ev.id === view.selfId;
          lines.push({
            text: coop ? (selfSunk ? '我方沉没' : '队友沉没') : (ev.by === view.selfId ? '击沉对手' : '我方被击沉'),
            color: C.danger,
            key: 'sink',
          });
        } else if (ev.type === 'fishKill') {
          const who = ev.by === view.selfId ? '你' : coop ? '队友' : '对手';
          const aggKey = `fish|${who}`;
          const prev = lines.find((l) => l.key === aggKey);
          if (prev) prev.count += 1;
          else lines.push({
            text: who === '你' ? '捕获鱼群 +1' : who === '队友' ? '队友捕获鱼群' : '对手捕获鱼群',
            color: C.brass,
            key: aggKey,
            who,
            count: 1,
          });
        } else if (ev.type === 'wave') {
          lines.push({ text: `第 ${ev.n} 波鱼群来袭`, color: C.brass, key: `wave|${ev.n}` });
        } else if (ev.type === 'respawn') {
          lines.push({
            text: ev.id === view.selfId ? '你已重返战场' : '队友重返战场',
            color: C.ally,
            key: `respawn|${ev.id == null ? '' : ev.id}`,
          });
        }
      }
      let y = 84;
      for (const l of lines.slice(-3)) {
        const text = l.count > 1 ? `${l.who}捕获鱼群 ×${l.count}` : l.text;
        this._killFeed(text, l.color, y);
        y += 24;
      }
    }

    // 自己掉线/重连：顶部细条常驻（不挡视野），恢复后给一次确认
    if (conn === 'reconnecting' || conn === 'offline') {
      const pulse = 0.55 + 0.4 * Math.sin(time * 5);
      ctx.save();
      ctx.fillStyle = conn === 'offline' ? `rgba(255,138,122,${pulse})` : `rgba(224,192,106,${pulse})`;
      ctx.fillRect(0, 0, this.w, 3);
      ctx.restore();
    } else if (this._restoredT > 0) {
      const a = Math.min(1, this._restoredT / 0.5);
      ctx.save();
      ctx.globalAlpha = a;
      const tw = 176, th = 28, tx = this.w / 2 - tw / 2, ty = 66;
      this._panel(tx, ty, tw, th, 'rgba(143,216,176,0.5)');
      ctx.fillStyle = '#8fd8b0';
      ctx.textAlign = 'center';
      ctx.font = 'bold 13px "PingFang SC", sans-serif';
      ctx.fillText('网络已恢复', this.w / 2, ty + 18);
      ctx.restore();
    }
  }

  _drawOffscreen(view, time) {
    if (view.ended || view.paused) return;
    const coop = view.mode === 'coop';
    const target = coop
      ? (view.ships || []).find((s) => s.id !== view.selfId && s.alive)
      : view.enemy;
    const self = view.self;
    if (!target || !self || !self.alive || !target.alive) return;
    const p = this._worldToScreen(target.x, target.y);
    const m = 30, top = 84, bot = this.h - 54;
    if (p.x > m && p.x < this.w - m && p.y > top && p.y < bot) return;
    const dx = p.x - this.w / 2;
    const dy = p.y - (top + bot) / 2;
    const k = Math.min((this.w / 2 - m) / Math.max(1, Math.abs(dx)),
      ((bot - top) / 2) / Math.max(1, Math.abs(dy)));
    const px = this.w / 2 + dx * k;
    const py = (top + bot) / 2 + dy * k;
    const ang = Math.atan2(dy, dx);
    const col = coop ? '143,216,176' : '255,138,122';
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(px, py);
    ctx.fillStyle = 'rgba(4,10,14,0.66)';
    ctx.beginPath();
    ctx.arc(0, 0, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = `rgba(${col},0.5)`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, 15, 0, Math.PI * 2);
    ctx.stroke();
    ctx.rotate(ang);
    ctx.globalAlpha = 0.82 + 0.18 * Math.sin(time * 4);
    ctx.fillStyle = `rgba(${col},0.95)`;
    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.lineTo(-6, -6);
    ctx.lineTo(-6, 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    // 朝向屏内一侧标阵营与距离
    const lx = px - Math.cos(ang) * 24;
    const ly = py - Math.sin(ang) * 24;
    const dist = Math.round(Math.hypot(target.x - self.x, target.y - self.y) / 10);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = `rgba(${col},0.9)`;
    ctx.font = 'bold 10px "PingFang SC", sans-serif';
    ctx.fillText(coop ? '队友' : '对手', lx, ly);
    ctx.fillStyle = 'rgba(214,242,244,0.6)';
    ctx.font = '9px "PingFang SC", sans-serif';
    ctx.fillText(`${dist}m`, lx, ly + 12);
    ctx.restore();
  }

  // 建设期最后 3 秒：大号 3·2·1 读秒，接续开战横幅，让阶段切换有预期
  _drawStartCountdown(view) {
    const left = Number(view.buildLeft) || 0;
    if (view.ended || view.phase !== 'build' || left <= 0 || left > 3) return;
    const ctx = this.ctx;
    const n = Math.ceil(left);
    const frac = left - Math.floor(left);
    const p = 1 - frac; // 本秒内 0→1
    const alpha = Math.max(0, Math.min(1, p / 0.12) * Math.min(1, (1 - p) / 0.28));
    const scale = 1.28 - 0.22 * Math.min(1, p * 1.4);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(Math.round(this.w / 2), Math.round(this.h * 0.46));
    ctx.scale(scale, scale);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 54px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(3,10,15,0.6)';
    ctx.strokeText(String(n), 0, 0);
    ctx.fillStyle = n <= 1 ? C.danger : C.brass;
    ctx.fillText(String(n), 0, 0);
    ctx.restore();
  }

  // 受击方向：被打瞬间在来源方位给一个短促红色箭头（0.7s 衰减）
  // 用屏幕中心椭圆环定位，避开顶部卡片、底部状态栏与小地图
  _drawHitDir() {
    if (this._hitDir <= 0) return;
    const ctx = this.ctx;
    const k = clamp(this._hitDir, 0, 1);
    const cx = this.w / 2;
    const cy = this.h * 0.52;
    const rx = Math.min(this.w * 0.3, 240);
    const ry = Math.min(this.h * 0.28, 104);
    const px = cx + Math.cos(this._hitAng) * rx;
    const py = cy + Math.sin(this._hitAng) * ry;
    ctx.save();
    ctx.globalAlpha = k;
    ctx.translate(px, py);
    ctx.rotate(this._hitAng);
    // 箭头指向屏幕中心（来源方向的反向），提示"打你的人在这边"
    ctx.fillStyle = 'rgba(255,106,90,0.95)';
    ctx.beginPath();
    ctx.moveTo(-11, 0);
    ctx.lineTo(4, -7);
    ctx.lineTo(4, 7);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = `rgba(255,138,122,${0.45 * k})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(-2, 0, 15, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 对手状态面板：等级 / 武器（图标 + 等级）/ 被动与进化数 / 存活状态
  // 分数只保留 8px 的「鱼获」角注，不再作为主信息或播报依据
  _drawPlayerCard(x, y, ship, isSelf, view, time = 0) {
    const ctx = this.ctx;
    const w = 236;
    const compact = this.h < 430;
    const h = compact ? 80 : 88;
    const coop = view.mode === 'coop';
    const color = isSelf ? C.self : coop ? C.ally : C.enemy;
    this._panel(x, y, w, h, isSelf ? 'rgba(240,215,156,0.42)' : coop ? 'rgba(143,216,176,0.4)' : 'rgba(255,138,122,0.4)');
    const bld = readBuild(ship);
    const dead = !!ship && ship.alive === false;
    const name = ship ? ship.name : (isSelf ? '我' : coop ? '队友' : '对手');
    const label = isSelf ? '我方' : coop ? '队友' : '敌方';
    ctx.save();
    // 第一行：阵营/名字 + 等级或沉没
    ctx.textAlign = 'left';
    ctx.fillStyle = color;
    ctx.font = `bold ${compact ? 12 : 13}px "PingFang SC", sans-serif`;
    ctx.fillText(`${label} · ${name || ''}`, x + 10, y + 18);
    ctx.textAlign = 'right';
    if (dead) {
      const respawnIn = ship && Number.isFinite(Number(ship.respawnIn))
        ? Math.max(0, Math.ceil(Number(ship.respawnIn)))
        : null;
      ctx.fillStyle = C.enemy;
      ctx.font = 'bold 11px "PingFang SC", sans-serif';
      ctx.fillText(coop && respawnIn != null ? `复活 ${respawnIn}s` : '沉没', x + w - 10, y + 18);
    } else if (bld && bld.level != null) {
      ctx.fillStyle = C.brass;
      ctx.font = 'bold 12px "PingFang SC", sans-serif';
      ctx.fillText(`Lv.${bld.level}`, x + w - 10, y + 18);
    } else {
      ctx.fillStyle = 'rgba(214,242,244,0.5)';
      ctx.font = '10px "PingFang SC", sans-serif';
      ctx.fillText('存活', x + w - 10, y + 18);
    }
    // 第二行：船体条
    const hpK = ship ? clamp((ship.hp || 0) / (ship.maxHp || 100), 0, 1) : 0;
    const barY = y + (compact ? 24 : 26);
    const barW = w - 20;
    ctx.fillStyle = 'rgba(6,14,18,0.8)';
    roundRect(ctx, x + 10, barY, barW, 6, 3);
    ctx.fill();
    if (!dead && hpK > 0) {
      ctx.fillStyle = hpK > 0.5 ? '#8fd8b0' : hpK > 0.25 ? '#e0c06a' : '#e06a5a';
      roundRect(ctx, x + 10, barY, barW * hpK, 6, 3);
      ctx.fill();
    }
    // 第三行：武器图标 + 等级（进化武器金框）
    const chipY = y + (compact ? 36 : 39);
    const chipH = compact ? 15 : 16;
    if (bld && bld.weapons.length) {
      let cx = x + 10;
      const maxChips = compact ? 4 : 5;
      const list = bld.weapons.slice(0, maxChips);
      let shown = 0;
      for (const it of list) {
        const meta = W_META[it.id] || { name: it.id, max: 5 };
        const icon = String(meta.name || '?').slice(0, 1);
        const evo = Array.isArray(bld.evolved) && bld.evolved.includes(it.id);
        const text = `Lv${it.lv}`;
        ctx.font = 'bold 9px "PingFang SC", sans-serif';
        const tw = ctx.measureText(text).width;
        const cw = 14 + tw + 8;
        if (cx + cw > x + w - 10) break;
        ctx.fillStyle = evo ? 'rgba(216,185,120,0.22)' : 'rgba(214,242,244,0.08)';
        roundRect(ctx, cx, chipY, cw, chipH, 4);
        ctx.fill();
        ctx.strokeStyle = evo ? 'rgba(216,185,120,0.8)' : 'rgba(214,242,244,0.16)';
        ctx.lineWidth = 1;
        roundRect(ctx, cx, chipY, cw, chipH, 4);
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.fillStyle = evo ? '#ffe6ac' : color;
        ctx.font = `bold ${compact ? 9 : 10}px "PingFang SC", sans-serif`;
        ctx.fillText(icon, cx + 7, chipY + chipH / 2 + 3.5);
        ctx.fillStyle = 'rgba(214,242,244,0.82)';
        ctx.font = `${compact ? 8 : 9}px "PingFang SC", sans-serif`;
        ctx.fillText(text, cx + 14 + tw / 2, chipY + chipH / 2 + 3);
        cx += cw + 4;
        shown += 1;
      }
      if (bld.weapons.length > shown) {
        ctx.textAlign = 'left';
        ctx.fillStyle = 'rgba(214,242,244,0.45)';
        ctx.font = '9px "PingFang SC", sans-serif';
        ctx.fillText(`+${bld.weapons.length - shown}`, cx, chipY + chipH - 3);
      }
    } else {
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(214,242,244,0.35)';
      ctx.font = '9px "PingFang SC", sans-serif';
      ctx.fillText('竞技场统一舰装', x + 10, chipY + chipH - 3);
    }
    // 第四行：被动 / 进化进度 + 最小化鱼获角注
    const footY = y + h - 7;
    const evoN = Array.isArray(bld && bld.evolved)
      ? bld.evolved.length
      : bld && Number.isFinite(bld.evolved) ? bld.evolved : 0;
    const passN = bld ? bld.passiveCount : 0;
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(214,242,244,0.58)';
    ctx.font = '9px "PingFang SC", sans-serif';
    ctx.fillText(`被动 ${passN} · 进化 ${evoN}`, x + 10, footY);
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(214,242,244,0.34)';
    ctx.font = '8px "PingFang SC", sans-serif';
    ctx.fillText(`鱼获 ${ship ? ship.score || 0 : 0}`, x + w - 10, footY);
    // 低血/沉没：卡片描边红色呼吸，扫一眼就知道哪边快撑不住
    if (dead || (ship && hpK > 0 && hpK <= 0.25)) {
      ctx.strokeStyle = `rgba(224,106,90,${0.4 + 0.35 * Math.sin((time || 0) * 6)})`;
      ctx.lineWidth = 2;
      roundRect(ctx, x, y, w, h, 10);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawMinimap(view) {
    const ctx = this.ctx;
    const arena = PVP_RULES.arena;
    const mw = 162;
    const mh = Math.round(mw * arena.height / arena.width);
    const x = this.w - mw - 14;
    const y = this.h - mh - 14;
    this._panel(x, y, mw, mh, 'rgba(214,242,244,0.18)');
    const sx = (v) => x + (v / arena.width) * mw;
    const sy = (v) => y + (v / arena.height) * mh;
    ctx.save();
    ctx.beginPath();
    roundRect(ctx, x, y, mw, mh, 10);
    ctx.clip();
    if (view.storm) {
      const scx = sx(view.storm.x), scy = sy(view.storm.y);
      const sr = Math.max(3, (view.storm.r / arena.width) * mw);
      if (view.storm.active) {
        // 圈外压暗：小地图上也能一眼看出"安全区只剩这一块"
        ctx.beginPath();
        ctx.rect(x, y, mw, mh);
        ctx.arc(scx, scy, sr, 0, Math.PI * 2, true);
        ctx.fillStyle = 'rgba(150,40,32,0.34)';
        ctx.fill('evenodd');
      }
      ctx.strokeStyle = view.storm.active ? 'rgba(200,84,74,0.85)' : 'rgba(216,185,120,0.25)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(scx, scy, sr, 0, Math.PI * 2);
      ctx.stroke();
      // 1 秒后的收缩圈（虚线）：在小地图上也能提前看到"墙在靠近"
      if (view.storm.active) {
        const nextR = stormAt((Number(view.time) || 0) + 1, PVP_RULES, { x: view.storm.x, y: view.storm.y }).r;
        if (nextR < view.storm.r - 0.5) {
          ctx.strokeStyle = 'rgba(255,150,125,0.75)';
          ctx.lineWidth = 1;
          ctx.setLineDash([4, 3]);
          ctx.beginPath();
          ctx.arc(scx, scy, Math.max(3, (nextR / arena.width) * mw), 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }
    }
    // 沉船宝箱区（与世界层同范围）：小地图给一圈金线，跑位时知道收益区在哪
    const chestR = Math.max(4, (250 / arena.width) * mw);
    ctx.strokeStyle = 'rgba(226,196,132,0.55)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(sx(arena.width / 2), sy(arena.height / 2), chestR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(255,214,120,0.95)';
    ctx.beginPath();
    ctx.arc(sx(arena.width / 2), sy(arena.height / 2), 1.8, 0, Math.PI * 2);
    ctx.fill();
    // 当前镜头视野框：小地图上知道屏幕对应哪一块，屏外目标判断更快
    const vw = this.w / this.scale;
    const vh = this.h / this.scale;
    const vx = clamp(this.cam.x - vw / 2, 0, arena.width);
    const vy = clamp(this.cam.y - vh / 2, 0, arena.height);
    const vx2 = clamp(this.cam.x + vw / 2, 0, arena.width);
    const vy2 = clamp(this.cam.y + vh / 2, 0, arena.height);
    if (vx2 > vx && vy2 > vy) {
      ctx.strokeStyle = 'rgba(214,242,244,0.24)';
      ctx.lineWidth = 1;
      ctx.strokeRect(sx(vx), sy(vy), sx(vx2) - sx(vx), sy(vy2) - sy(vy));
    }
    for (const f of view.fish || []) {
      ctx.fillStyle = 'rgba(127,208,200,0.55)';
      ctx.beginPath();
      ctx.arc(sx(f.x), sy(f.y), 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const s of view.ships || []) {
      const selfDot = s.id === view.selfId;
      ctx.fillStyle = selfDot ? C.self : view.mode === 'coop' ? C.ally : C.enemy;
      const px = sx(s.x);
      const py = sy(s.y);
      if (selfDot) {
        ctx.strokeStyle = 'rgba(240,215,156,0.75)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(px, py, 6, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(px, py - 4);
      ctx.lineTo(px - 3, py + 3);
      ctx.lineTo(px + 3, py + 3);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    return { x, y, w: mw, h: mh };
  }

  _drawJoystick(input) {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = 0.35;
    ctx.strokeStyle = C.foam;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(input.ox, input.oy, 46, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 0.6;
    ctx.fillStyle = C.self;
    ctx.beginPath();
    ctx.arc(input.x, input.y, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _centerToast(text, y) {
    const ctx = this.ctx;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(214,242,244,0.7)';
    ctx.font = 'bold 15px "PingFang SC", sans-serif';
    ctx.fillText(text, this.w / 2, y + 20);
    ctx.restore();
  }

  _centerBanner(title, sub, color, progress = null) {
    const ctx = this.ctx;
    const w = Math.min(460, this.w - 40);
    const h = progress == null ? 74 : 86;
    const x = this.w / 2 - w / 2;
    const y = this.h * 0.34;
    this._panel(x, y, w, h, `${color}66`);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = color;
    ctx.font = '900 22px "PingFang SC", sans-serif';
    ctx.fillText(title, this.w / 2, y + 32);
    ctx.fillStyle = 'rgba(214,242,244,0.66)';
    ctx.font = '12px "PingFang SC", sans-serif';
    ctx.fillText(sub, this.w / 2, y + 55);
    if (progress != null) {
      const bx = x + 18, bw = w - 36;
      ctx.fillStyle = 'rgba(6,14,18,0.8)';
      roundRect(ctx, bx, y + 70, bw, 5, 2.5);
      ctx.fill();
      ctx.fillStyle = color;
      roundRect(ctx, bx, y + 70, Math.max(2, bw * clamp(progress, 0, 1)), 5, 2.5);
      ctx.fill();
    }
    ctx.restore();
  }

  _killFeed(text, color, y) {
    const ctx = this.ctx;
    ctx.save();
    ctx.font = 'bold 13px "PingFang SC", sans-serif';
    const tw = ctx.measureText(text).width;
    const pw = Math.min(this.w - 24, tw + 34);
    const px = this.w / 2 - pw / 2;
    const ph = 22;
    const py = y - 15;
    // 海面纹理复杂，深色底板保证提示条可读
    ctx.fillStyle = 'rgba(4,10,15,0.62)';
    roundRect(ctx, px, py, pw, ph, 11);
    ctx.fill();
    ctx.strokeStyle = 'rgba(214,242,244,0.12)';
    ctx.lineWidth = 1;
    ctx.stroke();
    // 左侧阵营/事件色条
    ctx.fillStyle = color;
    roundRect(ctx, px + 5, py + 5, 3.5, ph - 10, 2);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.fillStyle = color;
    ctx.fillText(text, this.w / 2, y);
    ctx.restore();
  }

  _drawEnd(view) {
    const ctx = this.ctx;
    ctx.save();
    ctx.fillStyle = 'rgba(2,7,11,0.62)';
    ctx.fillRect(0, 0, this.w, this.h);
    const coop = view.mode === 'coop';
    const selfWin = view.winner === view.selfId;
    const draw = view.winner === -1;
    const compact = this.h < 430;
    ctx.textAlign = 'center';
    const title = coop ? (view.teamWin ? '合作成功' : '全员沉没') : draw ? '平局' : selfWin ? '胜利' : '败北';
    const titleColor = coop ? (view.teamWin ? C.ally : C.enemy) : draw ? C.brass : selfWin ? C.self : C.enemy;
    const ty = this.h * (compact ? 0.27 : 0.32);
    ctx.fillStyle = titleColor;
    ctx.font = `900 ${Math.round(Math.min(this.w * 0.06, 44))}px "PingFang SC", sans-serif`;
    ctx.fillText(title, this.w / 2, ty);

    const a = view.self ? view.self.score | 0 : 0;
    const b = view.enemy ? view.enemy.score | 0 : 0;
    // 比分只做结算页的角注，不做大号数字与领先/反超播报
    ctx.fillStyle = 'rgba(214,242,244,0.52)';
    ctx.font = `${compact ? 11 : 12}px "PingFang SC", sans-serif`;
    ctx.fillText(coop ? `合作捞获 ${a + b} 条` : `捕获鱼群 ${a} : ${b}`, this.w / 2, ty + (compact ? 26 : 30));

    // ── 结算信息卡：剩余船体 / 对局时长 / MVP ──
    const self = view.self;
    const ships = view.ships || [];
    const survivors = ships.filter((s) => s.alive !== false).length;
    const hasHp = self && Number.isFinite(Number(self.hp)) && Number(self.maxHp) > 0;
    const hpPct = hasHp ? clamp(Math.round((Number(self.hp) / Number(self.maxHp)) * 100), 0, 100) : null;
    const hpText = self && self.alive === false ? '已沉没' : hpPct == null ? '—' : `${hpPct}%`;
    const hpColor = self && self.alive === false ? C.enemy : hpPct != null && hpPct <= 35 ? C.enemy : C.foam;
    // 对手船体：1v1 结算同样给出对方余量，避免只知道输赢不知差距
    const foe = view.enemy;
    const hasFoeHp = foe && Number.isFinite(Number(foe.hp)) && Number(foe.maxHp) > 0;
    const foePct = hasFoeHp ? clamp(Math.round((Number(foe.hp) / Number(foe.maxHp)) * 100), 0, 100) : null;
    const foeText = foe && foe.alive === false ? '已沉没' : foePct == null ? '—' : `${foePct}%`;
    const foeColor = foe && foe.alive === false ? C.enemy : C.foam;
    const dur = Math.max(0, Number(view.time) || 0);
    let mvpText;
    if (coop) mvpText = `${survivors}/${Math.max(ships.length || 2, 1)} 人`;
    else mvpText = a === b ? '平手' : a > b ? '你' : '对手';

    const cw = Math.min(this.w - 56, 430);
    const ch = compact ? 64 : 74;
    const cx = this.w / 2 - cw / 2;
    const cy = ty + (compact ? 40 : 46);
    this._panel(cx, cy, cw, ch, coop ? 'rgba(143,216,176,0.4)' : 'rgba(214,242,244,0.2)');
    const cells = coop
      ? [['剩余船体', hpText, hpColor], ['幸存队员', mvpText, C.ally], ['对局时长', fmtTime(dur), C.foam]]
      : [['剩余船体', hpText, hpColor], ['对手船体', foeText, foeColor], ['对局时长', fmtTime(dur), C.foam], ['MVP', mvpText, C.brass]];
    const cellW = cw / cells.length;
    cells.forEach(([label, value, color], i) => {
      const gx = cx + cellW * i + cellW / 2;
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(214,242,244,0.5)';
      ctx.font = '10px "PingFang SC", sans-serif';
      ctx.fillText(label, gx, cy + (compact ? 18 : 22));
      ctx.fillStyle = color;
      ctx.font = `900 ${compact ? 17 : 20}px "PingFang SC", sans-serif`;
      ctx.fillText(value, gx, cy + (compact ? 40 : 48));
      if (i > 0) {
        ctx.strokeStyle = 'rgba(214,242,244,0.12)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cx + cellW * i, cy + 12);
        ctx.lineTo(cx + cellW * i, cy + ch - 12);
        ctx.stroke();
      }
    });

    // 合作局补一行合计与贡献最高者，避免只看人数不知战绩
    if (coop) {
      const mvpWho = a === b ? '并列' : a > b ? '你' : '队友';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(214,242,244,0.62)';
      ctx.font = '11px "PingFang SC", sans-serif';
      ctx.fillText(`合计 ${a + b} 条 · MVP ${mvpWho}`, this.w / 2, cy + ch + 18);
    }
    ctx.restore();
  }
}
