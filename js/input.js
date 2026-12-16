// 多指输入（§9.2）：单人全屏一套摇杆；双人左右半屏各一套，cancel 只释放自己的手指
import { CONFIG } from './config.js';
import { ACTION } from './actionconfig.js';

// 模拟器会把一次点击派发两次；只合并同一位置的重复事件，窗口压到 90ms，
// 既能吃掉同帧重复派发，又不会把玩家 100ms 内的第二次快速点击吞掉。
const DUP_TAP_MS = 90;

// ── 键盘 / 手柄映射（Wave 3 原型）──
// 语义动作：up/down/left/right 在菜单里是导航、在局内是移动；dash/skill/pause/back 全局同义。
const KEY_ACTIONS = {
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
  KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right',
  Space: 'dash', ShiftLeft: 'dash', ShiftRight: 'dash',
  KeyJ: 'skill', KeyK: 'skill',
  Escape: 'pause', KeyP: 'pause',
  Enter: 'confirm', NumpadEnter: 'confirm',
  KeyQ: 'back', Backspace: 'back',
};
// 标准 Gamepad 映射：0=A 1=B 4=LB 5=RB 6=LT 7=RT 9=Start 12~15=十字键
const PAD_BUTTON_ACTIONS = {
  0: 'confirm', 1: 'back', 4: 'skill', 6: 'skill', 5: 'dash', 7: 'dash', 9: 'pause',
  12: 'up', 13: 'down', 14: 'left', 15: 'right',
};
const PAD_DEAD = 0.22;
const PAD_NAV_AT = 0.55;
const PAD_NAV_REPEAT = 0.34;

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
    this.onDoubleTap = null;
    this._zoneTouch = new Map();
    this._tapTrack = new Map();
    this._lastTapAt = 0;
    this._lastTapX = 0;
    this._lastTapY = 0;

    // ── 桌面输入（键盘 / 手柄）：Wave 3 可丢弃原型，只进预览与桌面容器 ──
    // 三套输入共用同一组摇杆通道，但每帧只允许一个来源写入，避免双重位移/双冲刺。
    this.device = this._defaultDevice();
    this.onInput = null;          // 任意键/手柄被按下时回调（解锁音频）
    this._actions = [];           // 待消费的按键边沿（up/down/confirm/dash/...）
    this._keys = new Set();
    this._pad = { connected: false, index: -1, id: '', prev: [] };
    this._padNavX = 0;
    this._padNavY = 0;
    this._padNavT = 0;
    this._bindDesktop();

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
    return this.channels[id] || this.channels[0];
  }

  // 键盘 / 手柄监听：只在浏览器容器存在时挂载，小游戏真机走原触摸链路。
  _bindDesktop() {
    try {
      if (typeof window === 'undefined' || !window.addEventListener) return;
      window.addEventListener('keydown', (e) => this._onKey(e, true));
      window.addEventListener('keyup', (e) => this._onKey(e, false));
      window.addEventListener('blur', () => this._keys.clear());
      window.addEventListener('gamepadconnected', (e) => {
        const gp = e.gamepad || {};
        this._pad.connected = true;
        this._pad.index = gp.index != null ? gp.index : this._pad.index;
        this._pad.id = gp.id || this._pad.id;
        this.device = 'gamepad';
        this._actions.push('gamepad-connected');
      });
      window.addEventListener('gamepaddisconnected', () => {
        this._pad.connected = false;
        this._pad.index = -1;
        this._pad.prev = [];
        this._keys.clear();
        this.device = this._defaultDevice();
        this._actions.push('gamepad-disconnected');
      });
    } catch (e) { /* 非浏览器容器：保持纯触摸 */ }
  }

  _defaultDevice() {
    // 桌面容器优先键盘（鼠标/触控板是 fine pointer）；移动端沿用触控
    try {
      if (typeof window !== 'undefined' && window.matchMedia
        && window.matchMedia('(pointer: fine)').matches) return 'keyboard';
    } catch (e) { /* ignore */ }
    const touch = typeof navigator !== 'undefined' && (navigator.maxTouchPoints || 0) > 0;
    return touch ? 'touch' : 'keyboard';
  }

  _onKey(e, down) {
    const code = e.code || '';
    const act = KEY_ACTIONS[code];
    if (!act) return;
    // 方向键/空格会滚动页面，预览页必须吃掉默认行为（不拦截 F5/F12 等浏览器键）
    try { e.preventDefault(); } catch (err) { /* ignore */ }
    if (!down) { this._keys.delete(code); return; }
    if (e.repeat) return;
    this._keys.add(code);
    // 最近使用的设备接管提示；触摸仍按着时不抢提示，避免"手在拖摇杆、提示已跳键盘"
    const touchOn = this.channels.some((c) => c.active && c.touchId !== null);
    if (!touchOn) this.device = 'keyboard';
    this._actions.push(act);
    if (this.onInput) this.onInput();
  }

  clearKeys() {
    this._keys.clear();
  }

  // 手柄轮询 + 摇杆/按键边沿。dt 用于摇杆导航重复。
  _readPad(dt) {
    const none = { dx: 0, dy: 0, mag: 0 };
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return none;
    let list = [];
    try { list = navigator.getGamepads() || []; } catch (e) { return none; }
    let gp = null;
    for (let i = 0; i < list.length; i++) {
      if (list[i] && list[i].connected) { gp = list[i]; break; }
    }
    if (!gp) {
      if (this._pad.connected) {
        this._pad.connected = false;
        this._pad.index = -1;
        this._pad.prev = [];
        this.device = this._defaultDevice();
        this._actions.push('gamepad-disconnected');
      }
      return none;
    }
    if (!this._pad.connected) {
      this._pad.connected = true;
      this._pad.index = gp.index;
      this._pad.id = gp.id || 'gamepad';
      this._actions.push('gamepad-connected');
    }
    const b = gp.buttons || [];
    const pressed = (i) => !!(b[i] && (b[i].pressed || b[i].value > 0.5));
    // 按键边沿
    for (let i = 0; i < b.length; i++) {
      const now = pressed(i);
      const was = !!this._pad.prev[i];
      if (now && !was) {
        const act = PAD_BUTTON_ACTIONS[i];
        if (act) this._actions.push(act);
        this.device = 'gamepad';
        if (this.onInput) this.onInput();
      }
      this._pad.prev[i] = now;
    }
    // 左摇杆
    const ax = gp.axes && Number.isFinite(gp.axes[0]) ? gp.axes[0] : 0;
    const ay = gp.axes && Number.isFinite(gp.axes[1]) ? gp.axes[1] : 0;
    let dx = 0, dy = 0, mag = 0;
    const len = Math.hypot(ax, ay);
    if (len > PAD_DEAD) {
      dx = ax / len; dy = ay / len;
      mag = Math.min(1, (len - PAD_DEAD) / (1 - PAD_DEAD));
    }
    // 十字键：数字移动与键帽完全一致
    let kx = 0, ky = 0;
    if (pressed(14)) kx -= 1;
    if (pressed(15)) kx += 1;
    if (pressed(12)) ky -= 1;
    if (pressed(13)) ky += 1;
    if (kx || ky) {
      const l = Math.hypot(kx, ky);
      dx = kx / l; dy = ky / l; mag = Math.max(mag, 0.85);
    }
    // 菜单导航：摇杆推到 PAD_NAV_AT 以上产生一次方向边沿，按住按 PAD_NAV_REPEAT 重复
    this._padNavT = Math.max(0, (this._padNavT || 0) - (dt || 0));
    let nx = 0, ny = 0;
    if (Math.abs(ax) > PAD_NAV_AT || Math.abs(ay) > PAD_NAV_AT) {
      if (Math.abs(ax) >= Math.abs(ay)) nx = Math.sign(ax);
      else ny = Math.sign(ay);
    }
    if (nx || ny) {
      this.device = 'gamepad';
      const changed = nx !== this._padNavX || ny !== this._padNavY;
      if (changed || this._padNavT <= 0) {
        this._actions.push(nx < 0 ? 'left' : nx > 0 ? 'right' : ny < 0 ? 'up' : 'down');
        this._padNavT = changed ? 0.45 : PAD_NAV_REPEAT;
      }
    } else {
      this._padNavT = 0;
    }
    this._padNavX = nx;
    this._padNavY = ny;
    return { dx, dy, mag };
  }

  // 每帧调用：返回本帧语义动作边沿，并在 allowMove 时把键盘/手柄写进 0 号通道。
  pollDevices(dt, allowMove = true) {
    const out = this._actions.slice();
    this._actions.length = 0;
    // 先判触摸占用：触摸中的这一帧，键盘/手柄既不写位移也不抢提示
    const touchOn = this.channels.some((c) => c.active && c.touchId !== null);
    const pad = this._readPad(dt);
    let kx = 0, ky = 0;
    if (this._keys.has('KeyA') || this._keys.has('ArrowLeft')) kx -= 1;
    if (this._keys.has('KeyD') || this._keys.has('ArrowRight')) kx += 1;
    if (this._keys.has('KeyW') || this._keys.has('ArrowUp')) ky -= 1;
    if (this._keys.has('KeyS') || this._keys.has('ArrowDown')) ky += 1;
    const klen = Math.hypot(kx, ky);
    const padMove = pad.mag > 0.05;
    if (padMove) this.device = 'gamepad';
    else if (klen > 0) this.device = 'keyboard';

    // 触摸占用时，键盘/手柄的位移与冲刺/技能一律让位（暂停/返回/确认仍可用）
    if (touchOn) {
      this.device = 'touch';
      this._releaseVirtual();
      return out;
    }
    if (!allowMove) {
      this._releaseVirtual();
      return out;
    }
    const ch = this.channels[0];
    let dx = 0, dy = 0, mag = 0;
    if (padMove) {
      dx = pad.dx; dy = pad.dy; mag = pad.mag;
    } else if (klen > 0) {
      dx = kx / klen; dy = ky / klen; mag = 1;
    }
    if (mag > 0) {
      ch.touchId = null;
      ch.active = true;
      ch.virtual = true;
      ch.dx = dx; ch.dy = dy; ch.mag = mag;
      // 虚拟摇杆没有屏幕原点：render() 会跳过 virtual 通道，不画幽灵摇杆
      if (!ch.originX && !ch.originY) {
        ch.originX = this.screenW * 0.22;
        ch.originY = this.screenH * 0.72;
      }
    } else {
      this._releaseVirtual();
    }
    return out;
  }

  _releaseVirtual() {
    const ch = this.channels[0];
    if (ch && ch.virtual) this._releaseChannel(ch);
  }

  // 供 UI 提示：当前生效设备 + 手柄连接状态
  deviceInfo() {
    return {
      device: this.device,
      padConnected: !!this._pad.connected,
      padId: this._pad.id || '',
    };
  }

  setMode(mode) {
    this.mode = mode;
    this.reset();
    if (mode === 'coop') {
      const y = this.screenH - 66;
      const cx = this.screenW / 2;
      this.actionButtons = [0, 1].map((id) => ({
        x: cx + (id === 0 ? -62 : 62), y,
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
    this._lastTapAt = 0;
    this._keys.clear();
    this._actions.length = 0;
  }

  _release(index = 0) {
    this._releaseChannel(this.channels[index] || this.channels[0]);
  }

  _releaseChannel(ch) {
    ch.touchId = null;
    ch.active = false;
    ch.virtual = false;
    ch.dx = 0; ch.dy = 0; ch.mag = 0;
  }

  _onStart(e) {
    const t0 = e.changedTouches[0];
    if (!t0) return;
    this.device = 'touch';
    // 当前模拟器会把一次点击派发两次；同位置短窗去重，防止模式切换两次/双指通道串号
    const now = Date.now();
    const sig = `${Math.round(t0.clientX)},${Math.round(t0.clientY)}`;
    if (this._lastStartSig === sig && now - this._lastStartAt < DUP_TAP_MS) return;
    this._lastStartSig = sig;
    this._lastStartAt = now;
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
      const zone = this._zoneTouch.get(t.identifier);
      if (zone) {
        if (this.onZoneMove) this.onZoneMove(zone, t.clientX, t.clientY, t.identifier);
        continue;
      }
      const tr = this._tapTrack.get(t.identifier);
      if (tr && Math.hypot(t.clientX - tr.x, t.clientY - tr.y) > ACTION.dash.tapMaxMove) {
        tr.moved = true;
      }
      const ch = this.channels.find((q) => q.touchId === t.identifier);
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
      const zone = this._zoneTouch.get(t.identifier);
      if (zone) {
        this._zoneTouch.delete(t.identifier);
        if (this.onZoneUp) this.onZoneUp(zone, t.clientX, t.clientY, t.identifier);
      } else {
        const tr = this._tapTrack.get(t.identifier);
        if (tr) {
          this._tapTrack.delete(t.identifier);
          const dur = Date.now() - tr.at;
          if (!tr.moved && dur <= ACTION.dash.tapMaxMs) this._tapEnd(t.clientX, t.clientY);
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
      if (!ch.active || ch.virtual) continue;
      ctx.save();
      ctx.globalAlpha = 0.28;
      ctx.strokeStyle = ch.id === 0 ? '#f0d79c' : '#9fe8e0';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(ch.originX, ch.originY, c.radius, 0, Math.PI * 2);
      ctx.stroke();
      // 死区提示：内圈细线，中心抖动不会推船
      if (c.deadZone > 0) {
        ctx.globalAlpha = 0.14;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(ch.originX, ch.originY, c.deadZone, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = ch.id === 0 ? '#f4e3bd' : '#c4fff4';
      ctx.beginPath();
      ctx.arc(ch.knobX, ch.knobY, c.knobRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 合作动作键：平时淡显，进入救援范围后亮起；进度由 CoopMode 写入
    if (this.mode === 'coop') {
      for (let i = 0; i < 2; i++) {
        const b = this.actionButtons[i];
        if (!b) continue;
        ctx.save();
        ctx.globalAlpha = b.enabled ? 0.92 : 0.22;
        ctx.fillStyle = 'rgba(8,24,28,0.86)';
        ctx.strokeStyle = i === 0 ? '#ffd98e' : '#8ee8e0';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        if (b.progress > 0) {
          ctx.strokeStyle = '#c8fff0';
          ctx.lineWidth = 3.4;
          ctx.beginPath();
          ctx.arc(b.x, b.y, b.r + 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * b.progress);
          ctx.stroke();
        }
        ctx.textAlign = 'center';
        ctx.fillStyle = '#e8f3ef';
        ctx.font = 'bold 12px sans-serif';
        ctx.fillText(b.label, b.x, b.y + 1);
        ctx.fillStyle = 'rgba(190,220,220,0.65)';
        ctx.font = '10px sans-serif';
        ctx.fillText(`P${i + 1} 长按`, b.x, b.y + 15);
        ctx.restore();
      }
    }
  }
}
