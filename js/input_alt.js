




const KEY_MOVE = {
  KeyW: [0, -1], ArrowUp: [0, -1],
  KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
};
const KEY_ALIAS = {
  w: 'KeyW', s: 'KeyS', a: 'KeyA', d: 'KeyD',
  arrowup: 'ArrowUp', arrowdown: 'ArrowDown', arrowleft: 'ArrowLeft', arrowright: 'ArrowRight',
  ' ': 'Space', space: 'Space', j: 'KeyJ', k: 'KeyK', l: 'KeyL', e: 'KeyE',
};
const DASH_KEYS = new Set(['Space', 'KeyJ']);
const SKILL_KEYS = new Set(['KeyK', 'KeyL', 'KeyE']);
const PAD_DEAD = 0.20;

function mkChannel(id) {
  return { id, active: false, dx: 0, dy: 0, mag: 0, touchId: null, virtual: true };
}

export class AltInput {
  constructor() {
    this.enabled = false;
    this.mode = 'solo';
    this.keys = new Set();
    this.onDash = null;   
    this.onSkill = null;  
    this._dashHeld = false;
    this._skillHeld = false;
    this._channels = [mkChannel(0), mkChannel(1)];
    this._kb = { dx: 0, dy: 0, mag: 0 };
    this._padVec = [{ dx: 0, dy: 0, mag: 0 }, { dx: 0, dy: 0, mag: 0 }];
    this._padPrev = [{ dash: false, skill: false }, { dash: false, skill: false }];
    this.lastSource = 'none';
    this.padConnected = 0;
    this._onKeyDown = (e) => this._key(e, true);
    this._onKeyUp = (e) => this._key(e, false);
    this._onBlur = () => this.clear();
    try {
      if (typeof window !== 'undefined' && window.addEventListener) {
        window.addEventListener('keydown', this._onKeyDown);
        window.addEventListener('keyup', this._onKeyUp);
        window.addEventListener('blur', this._onBlur);
      }
    } catch (e) {  }
  }

  setMode(mode) {
    this.mode = mode === 'coop' ? 'coop' : 'solo';
    this.clear();
  }

  setEnabled(v) {
    const next = !!v;
    if (next === this.enabled) return;
    this.enabled = next;
    if (!next) this.clear();
  }

  clear() {
    this.keys.clear();
    this._dashHeld = false;
    this._skillHeld = false;
    this._kb.dx = 0; this._kb.dy = 0; this._kb.mag = 0;
    for (const p of this._padVec) { p.dx = 0; p.dy = 0; p.mag = 0; }
    for (const s of this._padPrev) { s.dash = false; s.skill = false; }
    this._recompute();
  }

  _codeOf(e) {
    if (!e) return '';
    if (e.code) return e.code;
    const k = String(e.key || '').toLowerCase();
    return KEY_ALIAS[k] || '';
  }

  _key(e, down) {
    const code = this._codeOf(e);
    if (!code) return;
    const isMove = !!KEY_MOVE[code];
    const isDash = DASH_KEYS.has(code);
    const isSkill = SKILL_KEYS.has(code);
    if ((isMove || isDash || isSkill) && e && e.preventDefault) {
      try { e.preventDefault(); } catch (err) {  }
    }
    if (!this.enabled) {
      if (!down) this.keys.delete(code);
      return;
    }
    if (down) {
      if (isDash && !this._dashHeld) {
        this._dashHeld = true;
        this.lastSource = 'keyboard';
        if (this.onDash) this.onDash(0, 'keyboard');
      }
      if (isSkill && !this._skillHeld) {
        this._skillHeld = true;
        this.lastSource = 'keyboard';
        if (this.onSkill) this.onSkill(0, 'keyboard');
      }
      if (isMove) this.keys.add(code);
      this._updateKeyboardVec();
    } else {
      this.keys.delete(code);
      if (isDash) this._dashHeld = false;
      if (isSkill) this._skillHeld = false;
      this._updateKeyboardVec();
    }
  }

  _updateKeyboardVec() {
    let dx = 0, dy = 0;
    for (const code of this.keys) {
      const v = KEY_MOVE[code];
      if (v) { dx += v[0]; dy += v[1]; }
    }
    const m = Math.hypot(dx, dy);
    if (m > 0) {
      this._kb.dx = dx / m;
      this._kb.dy = dy / m;
      this._kb.mag = Math.min(1, m);
    } else {
      this._kb.dx = 0; this._kb.dy = 0; this._kb.mag = 0;
    }
    this._recompute();
  }

  _recompute() {
    for (let id = 0; id < 2; id++) {
      const ch = this._channels[id];
      let dx = 0, dy = 0;
      if (id === 0 && this._kb.mag > 0) {
        dx += this._kb.dx * this._kb.mag;
        dy += this._kb.dy * this._kb.mag;
      }
      const p = this._padVec[id];
      if (p.mag > 0) {
        dx += p.dx * p.mag;
        dy += p.dy * p.mag;
      }
      const m = Math.min(1, Math.hypot(dx, dy));
      if (m > 0.02) {
        ch.active = true;
        ch.dx = dx / Math.hypot(dx, dy);
        ch.dy = dy / Math.hypot(dx, dy);
        ch.mag = m;
      } else {
        ch.active = false;
        ch.dx = 0; ch.dy = 0; ch.mag = 0;
      }
    }
  }

  
  poll() {
    if (!this.enabled) return;
    let pads = [];
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function') {
        pads = Array.from(navigator.getGamepads() || []).filter((p) => !!p);
      }
    } catch (e) { pads = []; }
    this.padConnected = pads.length;
    for (let id = 0; id < 2; id++) {
      
      const pad = this.mode === 'coop' ? pads[id] : (id === 0 ? pads[0] : null);
      if (!pad) {
        this._padVec[id].dx = 0; this._padVec[id].dy = 0; this._padVec[id].mag = 0;
        this._padPrev[id].dash = false; this._padPrev[id].skill = false;
        continue;
      }
      const axes = pad.axes || [];
      let ax = Number(axes[0]) || 0, ay = Number(axes[1]) || 0;
      const buttons = pad.buttons || [];
      const pressed = (i) => {
        const b = buttons[i];
        return !!(b && (b.pressed === true || (Number(b.value) || 0) > 0.5));
      };
      
      if (pressed(14)) ay -= 1;
      if (pressed(15)) ay += 1;
      if (pressed(12)) ax -= 1;
      if (pressed(13)) ax += 1;
      const raw = Math.hypot(ax, ay);
      if (raw > 1) { ax /= raw; ay /= raw; }
      const vec = this._padVec[id];
      if (raw >= PAD_DEAD) {
        vec.dx = ax / Math.max(raw, 1e-6);
        vec.dy = ay / Math.max(raw, 1e-6);
        vec.mag = Math.max(0.12, Math.min(1, (raw - PAD_DEAD) / (1 - PAD_DEAD)));
      } else {
        vec.dx = 0; vec.dy = 0; vec.mag = 0;
      }
      const dashNow = pressed(0) || pressed(7);
      const skillNow = pressed(1) || pressed(2);
      const prev = this._padPrev[id];
      if (dashNow && !prev.dash) {
        this.lastSource = 'gamepad';
        if (this.onDash) this.onDash(id, 'gamepad');
      }
      if (skillNow && !prev.skill) {
        this.lastSource = 'gamepad';
        if (this.onSkill) this.onSkill(id, 'gamepad');
      }
      prev.dash = dashNow;
      prev.skill = skillNow;
    }
    this._recompute();
  }

  channel(id) {
    return this._channels[id] || this._channels[0];
  }
}


export function altInputSnapshot(alt) {
  return {
    enabled: alt.enabled,
    mode: alt.mode,
    keys: Array.from(alt.keys),
    keyboard: { ...alt._kb },
    pad: alt._padVec.map((p) => ({ ...p })),
    padConnected: alt.padConnected,
    lastSource: alt.lastSource,
    channels: alt._channels.map((c) => ({ id: c.id, active: c.active, dx: c.dx, dy: c.dy, mag: c.mag })),
  };
}
