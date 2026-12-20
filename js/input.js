
import { CONFIG } from './config.js';
import { ACTION } from './actionconfig.js';
import { AltInput } from './input_alt.js';
import { COLOR as C, FONT, alpha } from './design/tokens.js';



const DUP_TAP_MS = 90;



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
    
    
    this.zones = [];
    this.onZoneDown = null;
    this.onZoneMove = null;
    this.onZoneUp = null;
    this.onDoubleTap = null; 
    this.onRawStart = null;
    this.onRawMove = null;
    this.onRawEnd = null;
    this._zoneTouch = new Map();
    this._captures = new Map();
    this._tapTrack = new Map();
    this._activeStarts = new Map();
    this._lastTapAt = 0;
    this._lastTapX = 0;
    this._lastTapY = 0;
    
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
    if (this._captures) this._captures.clear();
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
    
    
    const dup0 = this._activeStarts.get(id0);
    if (dup0 && dup0.sig === sig0 && now - dup0.at < DUP_TAP_MS) return;
    const skipIds = new Set();
    for (const t of touches) {
      const tid = t.identifier == null ? 0 : t.identifier;
      const sig = `${Math.round(t.clientX)},${Math.round(t.clientY)}`;
      const prev = this._activeStarts.get(tid);
      if (prev && prev.sig === sig && now - prev.at < DUP_TAP_MS) { skipIds.add(tid); continue; }
      this._activeStarts.set(tid, { sig, at: now });
      if (this.onRawStart) this.onRawStart(t.clientX, t.clientY, tid);
    }
    
    
    if (!this.enabled) {
      if (this.onTap) this.onTap(t0.clientX, t0.clientY, true);
      return;
    }

    
    
    for (const t of e.changedTouches) {
      const primary = t.identifier === t0.identifier;
      const tid = t.identifier == null ? 0 : t.identifier;
      if (skipIds.has(tid)) continue;
      if (this.onTap && this.onTap(t.clientX, t.clientY, primary) === true) continue;
      
      const zone = this._zoneAt(t.clientX, t.clientY);
      if (zone && !this._zoneTouch.has(tid) && !this._zoneOwnedBy(tid)) {

        this._zoneTouch.set(tid, zone);
        this._capture(tid, 'zone', zone.playerId ?? 0);
        if (this.onZoneDown) this.onZoneDown(zone, t.clientX, t.clientY, tid);
        continue;
      }
      const split = this.mode === 'coop' || this.mode === 'race';
      const id = split ? (t.clientX >= this.screenW / 2 ? 1 : 0) : 0;
      const action = this.actionButtons[id];
      if (action && action.enabled) {
        const dx = t.clientX - action.x, dy = t.clientY - action.y;
        if (dx * dx + dy * dy <= action.r * action.r && this._actionTouch[id] === null) {
          this._actionTouch[id] = tid;
          this._capture(tid, 'action', id);
          this.actionHeld[id] = true;
          continue;
        }
      }

      const ch = this.channels[id];
      if (ch.touchId !== null) continue;
      if (this._zoneOwnedBy(tid) || this._actionOwnedBy(tid)) continue;
      ch.touchId = tid;
      ch.originX = t.clientX; ch.originY = t.clientY;
      ch.knobX = t.clientX; ch.knobY = t.clientY;
      ch.active = true;
      ch.mag = 0;
      this._capture(tid, 'channel', id);
      if (this.onChannelStart) this.onChannelStart(id);
      
      this._tapTrack.set(tid, {
        x: t.clientX, y: t.clientY, at: now, moved: false,
      });
    }
  }


  _capture(tid, kind, ownerId = 0) {
    if (!this._captures) this._captures = new Map();
    this._captures.set(tid, { kind, ownerId });
  }

  _uncapture(tid) {
    if (this._captures) this._captures.delete(tid);
  }

  _captureOf(tid) {
    return this._captures ? this._captures.get(tid) : null;
  }

  _zoneOwnedBy(tid) {
    const c = this._captureOf(tid);
    return !!(c && c.kind === 'zone');
  }

  _actionOwnedBy(tid) {
    const c = this._captureOf(tid);
    return !!(c && c.kind === 'action');
  }

  _onMove(e) {
    const c = CONFIG.joystick;
    const dead = Math.max(0, c.deadZone || 0);
    const span = Math.max(1, c.radius - dead);
    const curve = c.curve || 1;
    for (const t of e.changedTouches) {
      const tid = t.identifier == null ? 0 : t.identifier;
      if (this.onRawMove) this.onRawMove(t.clientX, t.clientY, tid);
      
      
      const zone = this._zoneTouch.get(tid);
      if (zone) {
        if (this.onZoneMove) this.onZoneMove(zone, t.clientX, t.clientY, tid);
        continue;
      }

      let actionReleased = false;
      for (let i = 0; i < 2; i++) {
        if (this._actionTouch[i] !== tid) continue;
        const b = this.actionButtons[i];
        if (!b) { this._actionTouch[i] = null; this.actionHeld[i] = false; actionReleased = true; break; }
        const dx = t.clientX - b.x, dy = t.clientY - b.y;
        const rr = b.r + 8;
        if (dx * dx + dy * dy > rr * rr) {
          this._actionTouch[i] = null;
          this.actionHeld[i] = false;
          this._uncapture(tid);
          actionReleased = true;
        }
        break;
      }
      if (actionReleased) continue;

      const tr = this._tapTrack.get(tid);
      if (tr && Math.hypot(t.clientX - tr.x, t.clientY - tr.y) > ACTION.dash.tapMaxMove) {
        tr.moved = true;
      }

      const ch = this.channels.find((q) => q.touchId === tid);
      if (!ch) continue;
      const dx = t.clientX - ch.originX;
      const dy = t.clientY - ch.originY;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d <= dead) {
        
        ch.dx = 0; ch.dy = 0; ch.mag = 0;
        ch.knobX = ch.originX; ch.knobY = ch.originY;
      } else {
        const cl = Math.min(d, c.radius);
        
        const norm = Math.min(1, (cl - dead) / span);
        ch.dx = dx / d; ch.dy = dy / d;
        ch.mag = c.curveSeg ? segCurve(norm, c.curveSeg) : Math.pow(norm, curve);
        
        ch.knobX = ch.originX + ch.dx * cl;
        ch.knobY = ch.originY + ch.dy * cl;
      }
    }
  }

  _onEnd(e) {
    for (const t of e.changedTouches) {
      const rawId = t.identifier == null ? 0 : t.identifier;
      if (this.onRawEnd) this.onRawEnd(t.clientX, t.clientY, rawId);
      if (t.identifier == null) {
        
        
        if (this.onZoneUp) {
          for (const [id, zone] of this._zoneTouch) this.onZoneUp(zone, t.clientX, t.clientY, id);
        }
        this._zoneTouch.clear();
        if (this._captures) this._captures.clear();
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
      this._uncapture(t.identifier);
    }
  }

  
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
      
      if (c.deadZone > 0) {
        ctx.globalAlpha = 0.26;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(ch.originX, ch.originY, c.deadZone, 0, Math.PI * 2);
        ctx.stroke();
      }
      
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
