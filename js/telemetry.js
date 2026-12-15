// 上线观测：轻量事件埋点 + 崩溃上报
// 约束：绝不阻塞主循环；发送失败指数退避；队列本地缓存；可后台关闭（CONFIG.telemetry.enabled / 本地开关）
import { CONFIG } from './config.js';
import { readStored } from './storage.js';

// 改名兼容：新键优先，旧键只读迁移（旧键保留一个版本）
const QKEY = 'nuchaogufan_tlm_q_v1';
const SKEY = 'nuchaogufan_tlm_sid';
const OFFKEY = 'nuchaogufan_tlm_off';
const LEGACY_QKEY = 'ocean_tlm_q_v1';
const LEGACY_SKEY = 'ocean_tlm_sid';
const LEGACY_OFFKEY = 'ocean_tlm_off';

function nowMs() {
  return Date.now();
}

export class Telemetry {
  constructor(opts = {}) {
    const c = CONFIG.telemetry || {};
    let off = false;
    try { off = !!readStored(OFFKEY, LEGACY_OFFKEY); } catch (e) { /* 无存储环境忽略 */ }
    if (globalThis.__TLM_OFF) off = true;
    this.cfg = {
      enabled: c.enabled !== false && !off,
      endpoint: opts.endpoint || globalThis.__TLM_ENDPOINT || c.endpoint || '',
      app: c.app || 'ocean-roguelike',
      version: c.version || '0.5.0',
      batchSize: Math.max(1, c.batchSize || 20),
      flushMs: Math.max(2000, c.flushMs || 10000),
      maxQueue: Math.max(20, c.maxQueue || 200),
    };
    // 未配置 endpoint = 本地上报降级：继续记录/持久化事件，但不排定时器、不发请求。
    this.cfg.remote = this.cfg.enabled && !!this.cfg.endpoint;
    this.context = Object.assign({
      platform: '', model: '', system: '', tier: '', dpr: 0, w: 0, h: 0,
    }, opts.context || {});
    this.session = this._sessionId();
    this.runId = '';
    this.runTime = 0;
    this.seq = 0;
    this.retry = 0;
    this.queue = this._load();
    this.sending = false;
    this.timer = 0;
    this._backoffUntil = 0;
    this._lastPersist = 0;
    this._crashHooked = false;
    this._inCrash = false;
    this._pendingFlush = false;
    this._runSeq = 0;
    if (this.cfg.enabled) {
      this._hookCrash();
      if (this.cfg.remote) this._schedule();
    }
  }

  // ── 生命周期 ──────────────────────────────────────────────
  beginRun(meta = {}) {
    this._runSeq++;
    this.runId = `${nowMs().toString(36)}-${this._runSeq}`;
    this.runTime = 0;
    return this.runId;
  }

  endRun() {
    this.runTime = 0;
    this.runId = '';
  }

  setEnabled(on) {
    this.cfg.enabled = !!on;
    // 写 0 而不是空串：空串会被 readStored 当成「没值」回退到旧键
    try { tt.setStorageSync(OFFKEY, on ? 0 : 1); } catch (e) { /* ignore */ }
    if (on) {
      this._hookCrash();
      if (this.cfg.remote) {
        this._schedule();
        this.flush('resume');
      }
    } else if (this.timer) {
      clearTimeout(this.timer);
      this.timer = 0;
    }
  }

  // ── 事件 ──────────────────────────────────────────────────
  event(name, props = {}) {
    if (!this.cfg.enabled) return null;
    const rec = {
      name,
      seq: ++this.seq,
      t: nowMs(),
      session: this.session,
      run: this.runId || undefined,
      runTime: this.runId ? +(this.runTime || 0).toFixed(1) : undefined,
      props,
    };
    this.queue.push(rec);
    if (this.queue.length > this.cfg.maxQueue) {
      this.queue.splice(0, this.queue.length - this.cfg.maxQueue);
    }
    this._persist();
    if (this.queue.length >= this.cfg.batchSize) this.flush('size');
    return rec;
  }

  // 崩溃：立即入队并尝试立刻发出，但绝不等待结果
  crash(kind, err, extra = {}) {
    if (!this.cfg.enabled || this._inCrash) return;
    this._inCrash = true;
    try {
      const e = err || {};
      const message = String(e.message || e || '').slice(0, 300);
      const stack = String(e.stack || extra.stack || '').slice(0, 2000);
      this.event('app_crash', Object.assign({ kind, message, stack }, extra));
      this.flush('crash');
    } finally {
      this._inCrash = false;
    }
  }

  _hookCrash() {
    if (this._crashHooked) return;
    this._crashHooked = true;
    try {
      if (typeof globalThis.addEventListener === 'function') {
        globalThis.addEventListener('error', (ev) => {
          this.crash('window_error', (ev && ev.error) || (ev && ev.message) || ev, {
            filename: ev && ev.filename, line: ev && ev.lineno, col: ev && ev.colno,
          });
        });
        globalThis.addEventListener('unhandledrejection', (ev) => {
          this.crash('unhandled_rejection', ev && ev.reason, {});
        });
      }
    } catch (e) { /* ignore */ }
    try {
      if (typeof tt !== 'undefined' && typeof tt.onError === 'function') {
        tt.onError((res) => {
          this.crash('tt_error', (res && res.message) || 'tt.onError', { stack: res && res.stack });
        });
      }
    } catch (e) { /* ignore */ }
  }

  // ── 发送：批量 + 指数退避 ─────────────────────────────────
  flush(reason = 'manual') {
    if (!this.cfg.enabled) return;
    // 已有请求在飞：记一个待发标记，等它结束立刻补发（崩溃批次不被长时间压住）
    if (this.sending) { this._pendingFlush = true; return; }
    if (!this.cfg.endpoint || !this.queue.length) return;
    if (nowMs() < this._backoffUntil) return;
    const batch = this.queue.slice(0, this.cfg.batchSize);
    const payload = {
      app: this.cfg.app,
      v: 1,
      session: this.session,
      sentAt: nowMs(),
      client: this.context,
      reason,
      events: batch,
    };
    this.sending = true;
    this._post(payload).then(() => {
      this.sending = false;
      this.retry = 0;
      const sent = new Set(batch.map((e) => e.seq));
      this.queue = this.queue.filter((e) => !sent.has(e.seq));
      this._persist(true);
      if (this._pendingFlush) {
        this._pendingFlush = false;
        this.flush('pending');
      } else if (this.queue.length >= this.cfg.batchSize) {
        this.flush('drain');
      }
    }).catch(() => {
      // 失败退避：2s → 4s → … → 5min，期间不重试、不阻塞
      this.sending = false;
      this._pendingFlush = false;
      this.retry = Math.min(8, this.retry + 1);
      this._backoffUntil = nowMs() + Math.min(300000, 2000 * Math.pow(2, this.retry));
      this._persist(true);
    });
  }

  flushNow() {
    this._backoffUntil = 0;
    this.flush('manual');
  }

  _post(payload) {
    return new Promise((resolve, reject) => {
      if (typeof tt !== 'undefined' && typeof tt.request === 'function') {
        tt.request({
          url: this.cfg.endpoint,
          method: 'POST',
          header: { 'content-type': 'application/json' },
          data: payload,
          success: resolve,
          fail: reject,
        });
        return;
      }
      if (typeof fetch === 'function') {
        fetch(this.cfg.endpoint, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(payload),
          keepalive: true,
        }).then((r) => (r && r.ok ? resolve(r) : reject(new Error('http ' + (r && r.status)))), reject);
        return;
      }
      reject(new Error('no transport'));
    });
  }

  _schedule() {
    if (!this.cfg.remote) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = 0;
      this.flush('timer');
      this._schedule();
    }, this.cfg.flushMs);
  }

  // ── 本地缓存 ──────────────────────────────────────────────
  _sessionId() {
    try {
      const s = readStored(SKEY, LEGACY_SKEY);
      if (s) return String(s);
    } catch (e) { /* ignore */ }
    const id = `${nowMs().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`;
    try { tt.setStorageSync(SKEY, id); } catch (e) { /* ignore */ }
    return id;
  }

  _load() {
    try {
      const s = readStored(QKEY, LEGACY_QKEY);
      let arr = s;
      if (typeof s === 'string' && s) arr = JSON.parse(s);
      if (Array.isArray(arr)) return arr.slice(-this.cfg.maxQueue);
    } catch (e) { /* ignore */ }
    return [];
  }

  _persist(force = false) {
    const t = nowMs();
    if (!force && t - this._lastPersist < 900) return;
    this._lastPersist = t;
    try { tt.setStorageSync(QKEY, JSON.stringify(this.queue)); } catch (e) { /* 存储满时静默丢弃缓存 */ }
  }

  // 本地验证/调试：队列水位、退避状态、最近事件
  debug() {
    return {
      enabled: this.cfg.enabled,
      remote: this.cfg.remote,
      hasEndpoint: !!this.cfg.endpoint,
      session: this.session,
      runId: this.runId,
      runTime: +this.runTime.toFixed(1),
      queue: this.queue.length,
      sent: this.seq - this.queue.length,
      retry: this.retry,
      backoffMs: Math.max(0, this._backoffUntil - nowMs()),
      recent: this.queue.slice(-5),
    };
  }
}
