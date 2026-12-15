// 快照缓冲与插值：客机按 100ms 延迟回放主机快照，抖动不直接体现在画面上。
// 数据形状由 js/pvp/sim.js 的 snapshot() 定义。
import { INTERP_DELAY_MS } from './protocol.js';

const TAU = Math.PI * 2;

function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function angleDelta(a, b) {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}

export function lerpAngle(a, b, t) {
  return a + angleDelta(a, b) * t;
}

function lerpList(oldList, newList, t, opts = {}) {
  const { angleFields = [], velocityFields = [], extrapolate = 0 } = opts;
  if (!Array.isArray(newList)) return [];
  const oldMap = new Map();
  for (const e of oldList || []) oldMap.set(e.id, e);
  const out = [];
  for (const next of newList) {
    const prev = oldMap.get(next.id);
    if (!prev) { out.push(next); continue; }
    const item = { ...next };
    const keys = new Set([...Object.keys(prev), ...Object.keys(next)]);
    for (const key of keys) {
      if (key === 'id') continue;
      const a = prev[key];
      const b = next[key];
      if (typeof a !== 'number' || typeof b !== 'number') continue;
      if (angleFields.includes(key)) item[key] = lerpAngle(a, b, t);
      else item[key] = lerp(a, b, t);
    }
    for (const key of velocityFields) {
      if (typeof next[key] === 'number') item[key] = next[key];
    }
    if (extrapolate > 0) {
      if (typeof next.x === 'number' && typeof next.vx === 'number') item.x = next.x + next.vx * extrapolate;
      if (typeof next.y === 'number' && typeof next.vy === 'number') item.y = next.y + next.vy * extrapolate;
    }
    out.push(item);
  }
  return out;
}

export class SnapshotBuffer {
  constructor({ delayMs = INTERP_DELAY_MS, maxSamples = 24, maxExtrapolateMs = 120 } = {}) {
    this.delayMs = delayMs;
    this.maxSamples = maxSamples;
    this.maxExtrapolateMs = maxExtrapolateMs;
    this.samples = [];
    this.lastPushAt = 0;
  }

  push(data, recvAt = nowMs()) {
    if (!data) return false;
    // 弱网/重连补发可能带来重复或旧 tick：只保留严格更新的帧，避免时间倒退
    const last = this.samples.length ? this.samples[this.samples.length - 1].data : null;
    if (last && typeof data.tick === 'number' && typeof last.tick === 'number' && data.tick <= last.tick) {
      return false;
    }
    this.lastPushAt = recvAt;
    this.samples.push({ data, recvAt });
    if (this.samples.length > this.maxSamples) this.samples.splice(0, this.samples.length - this.maxSamples);
    return true;
  }

  get size() { return this.samples.length; }

  latest() {
    return this.samples.length ? this.samples[this.samples.length - 1].data : null;
  }

  latestRecvAt() {
    return this.lastPushAt;
  }

  // 返回渲染时刻的插值帧（结构同快照数据）
  sample(now = nowMs()) {
    const n = this.samples.length;
    if (n === 0) return null;
    const target = now - this.delayMs;
    if (n === 1) return this.samples[0].data;

    const first = this.samples[0];
    const last = this.samples[n - 1];
    if (target <= first.recvAt) return first.data;

    let extrapolate = 0;
    let a = last;
    let b = last;
    if (target >= last.recvAt) {
      a = this.samples[n - 2];
      b = last;
      extrapolate = Math.min(this.maxExtrapolateMs, target - last.recvAt) / 1000;
      return this._blend(a.data, b.data, 1, extrapolate);
    }

    for (let i = 0; i < n - 1; i++) {
      if (target >= this.samples[i].recvAt && target <= this.samples[i + 1].recvAt) {
        a = this.samples[i];
        b = this.samples[i + 1];
        break;
      }
    }
    const span = Math.max(1, b.recvAt - a.recvAt);
    const t = Math.max(0, Math.min(1, (target - a.recvAt) / span));
    return this._blend(a.data, b.data, t, 0);
  }

  _blend(prev, next, t, extrapolate) {
    const stormPrev = prev.storm || { x: 0, y: 0, r: 0 };
    const stormNext = next.storm || stormPrev;
    const ships = lerpList(prev.ships, next.ships, t, {
      angleFields: ['a'],
      velocityFields: ['vx', 'vy'],
      extrapolate,
    });
    // 离散字段不插值：否则 pending 1→2 会变成 1.4，选卡 UI 会闪
    const nextShips = new Map((next.ships || []).map((s) => [s.id, s]));
    for (const s of ships) {
      const n = nextShips.get(s.id);
      if (!n) continue;
      for (const k of ['name', 'alive', 'lvl', 'xp', 'xpNext', 'pending', 'revive', 'respawnAt', 'invuln', 'build', 'choice']) {
        s[k] = n[k];
      }
    }
    return {
      tick: next.tick,
      time: typeof prev.time === 'number' && typeof next.time === 'number'
        ? lerp(prev.time, next.time, t) + (extrapolate || 0)
        : next.time,
      phase: next.phase,
      status: next.status,
      storm: {
        x: lerp(stormPrev.x, stormNext.x, t),
        y: lerp(stormPrev.y, stormNext.y, t),
        r: lerp(stormPrev.r, stormNext.r, t),
        active: stormNext.active,
      },
      ships,
      fish: lerpList(prev.fish, next.fish, t, { extrapolate: 0 }),
      bullets: lerpList(prev.bullets, next.bullets, t, {
        velocityFields: ['vx', 'vy'],
        extrapolate,
      }),
      bolts: lerpList(prev.bolts, next.bolts, t, {
        velocityFields: ['vx', 'vy'],
        extrapolate,
      }),
      fx: next.fx || [],
      mines: lerpList(prev.mines, next.mines, t, { extrapolate: 0 }),
      waves: lerpList(prev.waves, next.waves, t, { extrapolate: 0 }),
      beams: next.beams || [],
      pickups: next.pickups || [],
      boss: next.boss || null,
      ended: next.ended,
      winner: next.winner,
      events: next.events || [],
    };
  }
}

export function nowMs() {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') return performance.now();
  return Date.now();
}
