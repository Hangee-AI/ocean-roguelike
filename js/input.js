// 多指输入（§9.2）：单人全屏一套摇杆；双人左右半屏各一套，cancel 只释放自己的手指
import { CONFIG } from './config.js';
import { ACTION } from './actionconfig.js';
import { AltInput } from './input_alt.js';
import { COLOR as C, FONT, alpha } from './design/tokens.js';

// 模拟器会把一次点击派发两次。只合并仍未结束的同一次触摸；
// 不同触点共用位置窗口兜底，触点结束后的新点击不再受 90ms 限制（吸收 B1-3 点击可靠性）。
const DUP_TAP_MS = 90;

// 三段摇杆曲线：在 [输入比例, 输出推力] 控制点之间做 smoothstep 插值。
// 比单一指数曲线更容易读出"轻推到底推了几成"，微调段也不会一跳就快。
function segCurve(n, pts) {
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1];
    const [x1, y1] = pts[i];
    if (n <= x1) {
      const t = x1 > x0 ? (n - x0) / (x1 - x0) : 1;
      return y0 + (y1 - y0) * (t * t * (3 - 2 * t));
    }
  }
  return 1;
}

function makeChannel(id) {
  return {
    id,
    active: false,
    dx: 0, dy: 0,
    mag: 0,
    originX: 0, originY: 0,
    knobX: 0, knobY: 0,
    touchId: null,
  };
}

export class Input {
  constructor(canvas, screenW, screenH) {
    this.screenW = screenW;
    this.screenH = screenH;
    this.channels = [makeChannel(0), makeChannel(1)];
    this.mode = 'solo';
    this.enabled = true;
    this.onTap = null;
    this.actionHeld = [false, false];
    this.actionButtons = [null, null];
    this._actionTouch = [null, null];
    // 操作轴按钮热区（冲刺/蓄力）：由 game 按安全区下发，命中后不再生成摇杆，
    // 避免"按按钮的同时船被拖动"。长按/拖动/松手都走回调。
    this.zones = [];
    this.onZoneDown = null;
    this.onZoneMove = null;
    this.onZoneUp = null;
    this.onDoubleTap = null; // 仅旧操作（A）挂载；新操作（B）不使用双击
    this._zoneTouch = new Map();
    this._tapTrack = new Map();
    this._activeStarts = new Map();
    this._lastTapAt = 0;
    this._lastTapX = 0;
    this._lastTapY = 0;
    // 键盘/手柄适配：只映射移动/冲刺/风暴之眼；回调由 Game 绑定
    this.alt = new AltInput();
    this.alt.onDash = (id, src) => { this.lastAltSource = src; if (this.onAltDash) this.onAltDash(id, src); };
    this.alt.onSkill = (id, src) => { this.lastAltSource = src; if (this.onAltSkill) this.onAltSkill(id, src); };
    this.onAltDash = null;
    this.onAltSkill = null;
    this.lastAltSource = 'none';

    tt.onTouchStart((e) => this._onStart(e));
    tt.onTouchMove((e) => this._onMove(e));
    tt.onTouchEnd((e) => this._onEnd(e));
    tt.onTouchCancel((e) => this._onEnd(e));
  }

  // 保留单人通道的旧读取方式，避免外部表现层跟随重构
  get active() { return this.channels[0].active; }
  get dx() { return this.channels[0].dx; }
  get dy() { return this.channels[0].dy; }
  get mag() { return this.channels[0].mag; }

  channel(id) {
    const touch = this.channels[id] || this.channels[0];
    if (touch.active) return touch;
    if (this.alt) {
      const v = this.alt.channel(id);
      if (v && v.active) return v;
    }
    return touch;
  }

  // 每帧由 Game 在局内调用；active=false 时清空键盘/手柄状态（暂停/升级/切后台不残留）
  pollAlt(active = true) {
    if (!this.alt) return;
    if (!this.enabled || !active) { this.alt.setEnabled(false); return; }
    this.alt.setEnabled(true);
    this.alt.poll();
  }

  setMode(mode) {
    this.mode = mode;
    this.reset();
    if (this.alt) this.alt.setMode(mode);
    if (mode === 'coop') {
      const y = this.screenH - 66;
      const cx = this.screenW / 2;
      // 窄屏把救援键略向中心收，给各自半屏外侧的冲刺/技能键留出非重叠区
      const off = Math.min(62, Math.max(44, cx - 116));
      this.actionButtons = [0, 1].map((id) => ({
        x: cx + (id === 0 ? -off : off), y,
        r: 29,
        label: '救援',
        enabled: false,
        progress: 0,
      }));
    } else {
      this.actionButtons = [null, null];
    }
  }

  setActionState(id, state) {
    const b = this.actionButtons[id];
    if (!b) return;
    Object.assign(b, state);
    if (!b.enabled && this._actionTouch[id] === null) this.actionHeld[id] = false;
  }

  // 操作轴热区：坐标为屏幕坐标（已含安全区偏移），r 为命中半径
  setZones(zones) {
    this.zones = Array.isArray(zones) ? zones : [];
  }

  _zoneAt(x, y) {
    for (const z of this.zones) {
      const dx = x - z.x, dy = y - z.y;
      const rr = (z.r || 0) + 6;
      if (dx * dx + dy * dy <= rr * rr) return z;
    }
    return null;
  }

  reset() {
    for (const ch of this.channels) this._releaseChannel(ch);
    this.actionHeld = [false, false];
    this._actionTouch = [null, null];
    this._zoneTouch.clear();
    this._tapTrack.clear();
    this._activeStarts.clear();
    if (this.alt) { this.alt.clear(); this.alt.setEnabled(this.enabled); }
    this._lastTapAt = 0;
  }

  _release(index = 0) {
    this._releaseChannel(this.channels[index] || this.channels[0]);
  }

  _releaseChannel(ch) {
    ch.touchId = null;
    ch.active = false;
    ch.dx = 0; ch.dy = 0; ch.mag = 0;
  }

  _onStart(e) {
    const touches = e.changedTouches;
    const t0 = touches && touches[0];
    if (!t0) return;
    const now = Date.now();
    const id0 = t0.identifier == null ? 0 : t0.identifier;
    const sig0 = `${Math.round(t0.clientX)},${Math.round(t0.clientY)}`;
    // 只合并“上一次按下尚未结束”的重复 start；end/cancel 会删除记录，
    // 因此玩家快速抬起再点同一按钮，不会在 90ms 窗口内被误吞（B1-3）。
    for (const active of this._activeStarts.values()) {
      if (active.sig === sig0 && now - active.at < DUP_TAP_MS) return;
    }
    this._activeStarts.set(id0, { sig: sig0, at: now });
    // 菜单/升级/结算等非局内态：只有第一根手指参与 UI 判定，
    // 双指同帧按下时不会把一次点击派发成两个面板动作。
    if (!this.enabled) {
      if (this.onTap) this.onTap(t0.clientX, t0.clientY, true);
      return;
    }

    // 多指同帧按下：逐个触点先问 UI。之前只用第一根手指问 UI，
    // 摇杆 + 技能/道具一起按下时第二根会被当成摇杆（或整个事件直接 return），输入丢失。
    for (const t of e.changedTouches) {
      const primary = t.identifier === t0.identifier;
      if (this.onTap && this.onTap(t.clientX, t.clientY, primary) === true) continue;
      // 操作轴按钮优先于摇杆：按在冲刺/蓄力键上不产生摇杆原点
      const zone = this._zoneAt(t.clientX, t.clientY);
      if (zone && !this._zoneTouch.has(t.identifier)) {
        this._zoneTouch.set(t.identifier, zone);
        if (this.onZoneDown) this.onZoneDown(zone, t.clientX, t.clientY, t.identifier);
        continue;
      }
      const split = this.mode === 'coop' || this.mode === 'race';
      const id = split ? (t.clientX >= this.screenW / 2 ? 1 : 0) : 0;
      const action = this.actionButtons[id];
      if (action && action.enabled) {
        const dx = t.clientX - action.x, dy = t.clientY - action.y;
        if (dx * dx + dy * dy <= action.r * action.r && this._actionTouch[id] === null) {
          this._actionTouch[id] = t.identifier;
          this.actionHeld[id] = true;
          continue;
        }
      }

      const ch = this.channels[id];
      if (ch.touchId !== null) continue;
      ch.touchId = t.identifier;
      ch.originX = t.clientX; ch.originY = t.clientY;
      ch.knobX = t.clientX; ch.knobY = t.clientY;
      ch.active = true;
      ch.mag = 0;
      // 双击冲刺只统计"没拖动"的短点：拖动走位时不会误触
      this._tapTrack.set(t.identifier, {
        x: t.clientX, y: t.clientY, at: now, moved: false,
      });
    }
  }

  _onMove(e) {
    const c = CONFIG.joystick;
    const dead = Math.max(0, c.deadZone || 0);
    const span = Math.max(1, c.radius - dead);
    const curve = c.curve || 1;
    for (const t of e.changedTouches) {
      // 操作轴按钮：长按拖动用于蓄力瞄准，不进入摇杆
      let zone = this._zoneTouch.get(t.identifier);
      // 浏览器预览的 pointermove 会把 identifier 重置成 1；单触点时按当前唯一热区兜底
      if (!zone && !this._zoneTouch.has(t.identifier) && this._zoneTouch.size === 1) {
        zone = this._zoneTouch.values().next().value;
      }
      if (zone) {
        if (this.onZoneMove) this.onZoneMove(zone, t.clientX, t.clientY, t.identifier);
        continue;
      }
      const tr = this._tapTrack.get(t.identifier);
      if (tr && Math.hypot(t.clientX - tr.x, t.clientY - tr.y) > ACTION.dash.tapMaxMove) {
        tr.moved = true;
      }
      let ch = this.channels.find((q) => q.touchId === t.identifier);
      if (!ch) {
        const act = this.channels.filter((q) => q.active);
        if (act.length === 1) ch = act[0];
      }
      if (!ch) continue;
      const dx = t.clientX - ch.originX;
      const dy = t.clientY - ch.originY;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d <= dead) {
        // 径向死区：不推船，摇杆视觉也回到中心，避免"人没动船在漂"
        ch.dx = 0; ch.dy = 0; ch.mag = 0;
        ch.knobX = ch.originX; ch.knobY = ch.originY;
      } else {
        const cl = Math.min(d, c.radius);
        // 死区外重新映射 0..1，再套三段曲线：轻推微调、中段巡航、重推全速
        const norm = Math.min(1, (cl - dead) / span);
        ch.dx = dx / d; ch.dy = dy / d;
        ch.mag = c.curveSeg ? segCurve(norm, c.curveSeg) : Math.pow(norm, curve);
        // 杆头按原始位移跟手（不套曲线），玩家推多少看到多少
        ch.knobX = ch.originX + ch.dx * cl;
        ch.knobY = ch.originY + ch.dy * cl;
      }
    }
  }

  _onEnd(e) {
    for (const t of e.changedTouches) {
      if (t.identifier == null) {
        // 浏览器预览的 pointerup 不带 identifier：按“结束当前触点”收尾（真机事件恒带 identifier）。
        // 依次释放热区/动作键/摇杆，并让双击判定仍可读到唯一的短点记录。
        if (this.onZoneUp) {
          for (const [id, zone] of this._zoneTouch) this.onZoneUp(zone, t.clientX, t.clientY, id);
        }
        this._zoneTouch.clear();
        for (const tr of this._tapTrack.values()) {
          const dur = Date.now() - tr.at;
          if (this.onDoubleTap && !tr.moved && dur <= ACTION.dash.tapMaxMs) this._tapEnd(t.clientX, t.clientY);
          else this._lastTapAt = 0;
        }
        this._tapTrack.clear();
        for (let i = 0; i < 2; i++) {
          if (this._actionTouch[i] != null) { this._actionTouch[i] = null; this.actionHeld[i] = false; }
        }
        for (const ch of this.channels) this._releaseChannel(ch);
        this._activeStarts.clear();
        continue;
      }
      const touchId = t.identifier;
      this._activeStarts.delete(touchId);
      // 模拟器重复 start 可能复用同一位置却给不同 identifier：按落点清理，
      // 避免已结束触摸的短窗兜底误拦之后的新点击。
      const sig = `${Math.round(t.clientX)},${Math.round(t.clientY)}`;
      for (const [id, active] of this._activeStarts) {
        if (active.sig === sig) this._activeStarts.delete(id);
      }
      const zone = this._zoneTouch.get(t.identifier);
      if (zone) {
        this._zoneTouch.delete(t.identifier);
        if (this.onZoneUp) this.onZoneUp(zone, t.clientX, t.clientY, t.identifier);
      } else {
        const tr = this._tapTrack.get(t.identifier);
        if (tr) {
          this._tapTrack.delete(t.identifier);
          const dur = Date.now() - tr.at;
          if (this.onDoubleTap && !tr.moved && dur <= ACTION.dash.tapMaxMs) this._tapEnd(t.clientX, t.clientY);
          else this._lastTapAt = 0;
        }
      }
      for (const ch of this.channels) {
        if (ch.touchId === t.identifier) this._releaseChannel(ch);
      }
      for (let i = 0; i < 2; i++) {
        if (this._actionTouch[i] === t.identifier) {
          this._actionTouch[i] = null;
          this.actionHeld[i] = false;
        }
      }
    }
  }

  // 双击冲刺：两次"短点且没拖动"的落点足够近才触发，避免连点 UI 误触
  _tapEnd(x, y) {
    const now = Date.now();
    if (this._lastTapAt > 0 && now - this._lastTapAt <= ACTION.dash.doubleTapMs) {
      const d = Math.hypot(x - this._lastTapX, y - this._lastTapY);
      if (d <= ACTION.dash.doubleTapRadius) {
        this._lastTapAt = 0;
        if (this.onDoubleTap) this.onDoubleTap((x + this._lastTapX) / 2, (y + this._lastTapY) / 2);
        return;
      }
    }
    this._lastTapAt = now;
    this._lastTapX = x;
    this._lastTapY = y;
  }

  render(ctx) {
    const c = CONFIG.joystick;
    for (const ch of this.channels) {
      if (!ch.active) continue;
      const accent = ch.id === 0 ? C.brass : C.waveHi;
      ctx.save();
      // 墨盘 + 黄铜外圈 + 12 枚刻度：与右下动作键同一套甲板仪表语言
      ctx.globalAlpha = 0.42;
      ctx.fillStyle = alpha(C.ink2, 0.72);
      ctx.beginPath(); ctx.arc(ch.originX, ch.originY, c.radius, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 0.62;
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(ch.originX, ch.originY, c.radius, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 0.5;
      ctx.lineWidth = 1;
      for (let i = 0; i < 12; i++) {
        const a = i * Math.PI / 6;
        const r0 = c.radius - (i % 3 === 0 ? 7 : 4), r1 = c.radius - 0.8;
        ctx.beginPath();
        ctx.moveTo(ch.originX + Math.cos(a) * r0, ch.originY + Math.sin(a) * r0);
        ctx.lineTo(ch.originX + Math.cos(a) * r1, ch.originY + Math.sin(a) * r1);
        ctx.stroke();
      }
      // 死区提示：内圈细线，中心抖动不会推船
      if (c.deadZone > 0) {
        ctx.globalAlpha = 0.26;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(ch.originX, ch.originY, c.deadZone, 0, Math.PI * 2);
        ctx.stroke();
      }
      // 杆头：黄铜扣 + 墨边 + 十字刻线
      ctx.globalAlpha = 0.86;
      ctx.fillStyle = alpha(C.ink, 0.78);
      ctx.beginPath(); ctx.arc(ch.knobX, ch.knobY, c.knobRadius + 2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = accent;
      ctx.beginPath(); ctx.arc(ch.knobX, ch.knobY, c.knobRadius, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = alpha(C.ink, 0.85);
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.strokeStyle = alpha(C.ink, 0.55);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(ch.knobX - c.knobRadius * 0.42, ch.knobY);
      ctx.lineTo(ch.knobX + c.knobRadius * 0.42, ch.knobY);
      ctx.moveTo(ch.knobX, ch.knobY - c.knobRadius * 0.42);
      ctx.lineTo(ch.knobX, ch.knobY + c.knobRadius * 0.42);
      ctx.stroke();
      ctx.restore();
    }

    // 合作动作键：平时淡显，进入救援范围后亮起；进度由 CoopMode 写入
    if (this.mode === 'coop') {
      for (let i = 0; i < 2; i++) {
        const b = this.actionButtons[i];
        if (!b) continue;
        const accent = i === 0 ? C.brassHi : C.waveHi;
        ctx.save();
        ctx.globalAlpha = b.enabled ? 0.94 : 0.26;
        ctx.fillStyle = C.ink2;
        ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = alpha(accent, 0.82);
        ctx.lineWidth = 1.6;
        ctx.stroke();
        if (b.progress > 0) {
          ctx.strokeStyle = C.paperHi;
          ctx.lineWidth = 3.4;
          ctx.beginPath();
          ctx.arc(b.x, b.y, b.r + 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * b.progress);
          ctx.stroke();
        }
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = C.bone;
        ctx.font = `bold 12px ${FONT.display}`;
        ctx.fillText(b.label, b.x, b.y + 1);
        ctx.fillStyle = C.boneDim;
        ctx.font = `10px ${FONT.display}`;
        ctx.fillText(`P${i + 1} 长按`, b.x, b.y + 16);
        ctx.restore();
      }
    }
  }
}
