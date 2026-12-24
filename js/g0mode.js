// G0 · 核心玩法抢救
// 目标不是再叠一套系统，而是让默认入口直接进入「放大、变亮、密集、连续」的 60 秒战斗：
// 自动进入珊瑚礁湖 → 帆船/舷侧炮自动开火 → 12.5s 第一张三选一潮技卡（一次只选一张）→ 60s 结算。
// 旧菜单/备战/海图/图鉴等数据与模块全部保留，仅在 G0 默认入口收起（?classic=1 可进旧流程）。
import { controlLayout } from './actions.js';
import { COLOR as C, FONT } from './design/tokens.js';

const TWO_PI = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, u) => a + (b - a) * u;
const nowMs = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
const alpha = (hex, a) => {
  const h = String(hex || '').replace('#', '');
  const n = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const r = parseInt(n.slice(0, 2), 16), g = parseInt(n.slice(2, 4), 16), b = parseInt(n.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${a})`;
};

const FIRST_CARDS = [
  {
    id: 'barrage', title: '连珠舷炮', desc: '左右两舷各连打四发，射速也更快。',
    color: C.brassHi, accent: '#FFD98E',
  },
  {
    id: 'flame', title: '炽焰风暴', desc: '一次扇射五发火弹，命中后持续燃烧。',
    color: '#FF9B5E', accent: '#FFB27A',
  },
  {
    id: 'heavy', title: '裂浪重炮', desc: '发射贯穿重弹，伤害更高。',
    color: '#F0C383', accent: '#FFE0A8',
  },
];

const LATER_SETS = [
  ['dmg', 'rate', 'hull'],
  ['rate', 'broad', 'skill'],
  ['dmg', 'skill', 'hull'],
  ['rate', 'dmg', 'broad'],
];
const LATER_CARDS = {
  dmg: { id: 'dmg', title: '重弹', desc: '提高每发炮弹的伤害。', color: '#F0C383' },
  rate: { id: 'rate', title: '急速装填', desc: '缩短开炮间隔，发射更快。', color: '#FFD98E' },
  hull: { id: 'hull', title: '加固船肋', desc: '提高生命上限，并立刻回复生命。', color: '#8FD8C4' },
  broad: { id: 'broad', title: '增筑炮位', desc: '左右两舷每次各多打一发。', color: '#FF9B5E' },
  skill: { id: 'skill', title: '风暴回响', desc: '缩短技能冷却，并更快再次使用。', color: '#9FD7E8' },
};

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

function isStackCards(w, h) {
  // 竖屏/近方形视口：三张卡改横向信息行（左图标右文字），避免窄屏三列挤压。
  return w < 920 && w < h * 1.02;
}

function cardRects(w, h) {
  if (isStackCards(w, h)) {
    const tiny = h < 560;
    const mx = Math.max(10, Math.min(26, w * 0.045));
    const gap = tiny ? 8 : 12;
    const top = tiny ? 56 : 96;
    const bottom = tiny ? Math.max(18, Math.min(42, h * 0.08)) : Math.max(18, Math.min(30, h * 0.04));
    const avail = Math.max(180, h - top - bottom - gap * 2);
    const rh = Math.max(84, Math.min(160, avail / 3));
    const extra = Math.max(0, avail - rh * 3);
    const y0 = top + extra * 0.42;
    const cw = Math.min(600, w - mx * 2);
    const x = (w - cw) / 2;
    return [0, 1, 2].map((i) => ({ x, y: y0 + i * (rh + gap), w: cw, h: rh }));
  }
  const gap = w < 900 ? 10 : 18;
  const mx = w < 900 ? 18 : Math.max(36, w * 0.055);
  const cardW = Math.min(360, (w - mx * 2 - gap * 2) / 3);
  const headerH = h < 500 ? 44 : 72;
  const bottomM = h < 500 ? 14 : 26;
  const cardH = Math.min(h < 500 ? 252 : 392, h - headerH - bottomM - 16);
  const totalW = cardW * 3 + gap * 2;
  const x0 = (w - totalW) / 2;
  const y0 = Math.round(headerH + Math.max(0, (h - headerH - bottomM - cardH) * 0.5));
  return [0, 1, 2].map((i) => ({ x: x0 + i * (cardW + gap), y: y0, w: cardW, h: cardH }));
}

function wrapText(ctx, text, maxW, maxLines = 2) {
  const lines = [];
  let cur = '';
  for (const ch of String(text)) {
    const next = cur + ch;
    if (cur && ctx.measureText(next).width > maxW && lines.length < maxLines - 1) {
      lines.push(cur);
      cur = ch;
    } else {
      cur = next;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

export function installG0(game) {
  const ctl = new G0(game);
  game.g0 = ctl;
  ctl.install();
  return ctl;
}

class G0 {
  constructor(game) {
    this.game = game;
    this.enabled = true;
    this.installAt = nowMs();
    this.begun = false;
    this.activeRun = false;
    this.finished = false;
    this.card = null;
    this.result = null;
    this.runSeq = 0;
    this.history = [];
    this.audioInstalled = false;
    this.lastSfx = {};
    this.shakeT = 0;
    this.upgrades = 0;
    this.nextUpgradeAt = 12.5;
    this.runDuration = 60;
    this.nextSpawnAt = 0;
    this.waveStep = 0;
    this.firstWaveSpawned = false;
    this.labels = [];
    this.rings = [];
    this.sparks = [];
    this.screenFlash = 0;
    this.upgradeFlash = 0;
    this.hintT = 0;
    this.shakeT = 0;
    this.bootAt = this.installAt;
    this.pickGraceUntil = 0;
    this.stats = {};
  }

  install() {
    const g = this.game;
    const st = g.settings;
    if (st && st.data) {
      st.data.controlScheme = 'streamlined';
      st.data.hitstop = 'off';      // 攻击零冻结帧：靠白闪/击退/数字/短音给反馈
      st.data.shake = 'std';
      st.data.knock = 'std';
      st.data.reduceShake = false;
      st.data.vibrate = false;
    }
    g._worldStyle = 'lagoon';
    // G0 用已有的 2D 海面回退：去掉全屏 WebGL 海面这一帧耗时大头，保留 B 版长夜灯后处理。
    g._g0DisableSeaGL = true;
    this.pinMenu();

    const noop = () => {};
    g._showRunIntro = () => false;
    g._updateRunTips = noop;
    g._updateShipRuleBanner = noop;
    g._updateMapEvents = noop;
    g._guideText = () => '';
    g._noteGuide = noop;
    g._note = noop;
    g._openChoices = noop;
    g._renderPauseButton = noop;
    g._renderPauseOverlay = noop;
    g._pauseBtnHit = () => false;
    g.openPause = noop;
    g._renderEdgeCues = noop;
    g._queueStageBanner = noop;
    g._updateShipStage = noop;
    g._cameraZoom = () => 1.5;
    g._finishRun = (win) => { this.finish(win); };
    g._gainXp = (p, amount) => { if (p) p.xp = Math.min(999, (p.xp || 0) + (amount || 0)); };
    // 60 秒战斗不做拾取经营：不喷经验球/掉落物，避免满地发光图标淹没敌鱼与弹道。
    g._dropXp = () => {};
    g._updateOrbs = () => {};
    g._renderOrbs = () => {};

    // 技能施放：保留一次短促屏震 + 慢动作 + 重音；普通命中绝不震屏/不冻结。
    const origSkill = g._castSkillNow.bind(g);
    g._castSkillNow = (p) => {
      const prev = this.shakeT;
      this.shakeT = Math.max(this.shakeT, 0.4);
      const ok = origSkill(p);
      if (!ok) { this.shakeT = prev; return ok; }
      if (g.camera) g.camera.shake = 0;
      if (p && p.ship) {
        this.screenFlash = Math.max(this.screenFlash, 0.4);
        this.rings.push({ x: p.ship.x, y: p.ship.y, t: 0, life: 0.5, r0: 24, r1: 300, color: C.waveHi, width: 3 });
        this.rings.push({ x: p.ship.x, y: p.ship.y, t: 0, life: 0.36, r0: 10, r1: 190, color: '#FFF6E4', width: 2 });
      }
      return ok;
    };

    // 2D 海面回退只负责铺海；再罩一层长夜灯暗部，保留 B 版冷暗海 + 暖灯焦点，不改美术方向。
    const origSea2D = g._renderSea2D.bind(g);
    g._renderSea2D = (ctx, cam, sea) => {
      origSea2D(ctx, cam, sea);
      const w = g.viewW, h = g.viewH;
      ctx.save();
      ctx.globalCompositeOperation = 'multiply';
      ctx.fillStyle = '#3B5060';
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'screen';
      const lg = ctx.createRadialGradient(w * 0.5, h * 0.44, 16, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
      lg.addColorStop(0, 'rgba(76,132,144,0.20)');
      lg.addColorStop(0.52, 'rgba(26,58,72,0.09)');
      lg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = lg;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    };

    const origHitFeel = g._applyHitFeel.bind(g);
    g._applyHitFeel = (e) => {
      origHitFeel(e);
      if (this.activeRun && !this.finished) this.onHitEvent(e);
    };
    const origSoundEvent = g._soundEvent.bind(g);
    g._soundEvent = (e) => {
      if (this.activeRun && !this.finished && e) this.onEventSound(e);
      return origSoundEvent(e);
    };
    this.installAudio();

    const origStart = g._startRunNow.bind(g);
    g._startRunNow = () => { origStart(); this.onRunStart(); };

    const origUpdate = g.update.bind(g);
    g.update = (dt) => {
      if (!g._worldReady) { origUpdate(dt); return; }
      if (g.scene === 'menu') {
        if (!this.begun) { this.begun = true; g._startRunNow(); }
        else origUpdate(dt);
        return;
      }
      if (g.scene !== 'game') { origUpdate(dt); return; }
      if (!this.activeRun) { origUpdate(dt); return; }
      if (this.gateUpdate(dt)) return;
      this.tickFx(dt);
      origUpdate(dt);
    };

    const origRender = g.render.bind(g);
    g.render = () => {
      if (g.scene === 'menu') {
        if (!g._worldReady) this.renderLoading(g.ctx);
        return;
      }
      if (!this.activeRun) { origRender(); return; }
      origRender();
      this.afterRender(g.ctx);
    };

    const inp = g.input;
    const origTap = inp.onTap;
    inp.onTap = (x, y, primary = true) => {
      g.sound.unlock();
      if (this.handleTap(x, y, primary)) return true;
      return origTap ? origTap(x, y, primary) : false;
    };
    const origZone = inp.onZoneDown;
    inp.onZoneDown = (zone, x, y, id) => {
      if (this.activeRun) {
        this.firstInputAt = this.firstInputAt || nowMs();
        this.stats.inputs.push({ t: +(g.director ? g.director.time : 0).toFixed(2), kind: zone.kind });
      }
      if (origZone) return origZone(zone, x, y, id);
    };
    const origCh = inp.onChannelStart;
    inp.onChannelStart = (id) => {
      if (this.activeRun) this.firstInputAt = this.firstInputAt || nowMs();
      if (origCh) origCh(id);
    };
    const origRaw = inp.onRawStart;
    inp.onRawStart = (x, y, id) => {
      if (this.card || this.result) return;
      if (this.activeRun) this.firstInputAt = this.firstInputAt || nowMs();
      if (origRaw) origRaw(x, y, id);
    };
    for (const k of ['onAltDash', 'onAltSkill', 'onDoubleTap']) {
      const o = inp[k];
      if (typeof o === 'function') {
        inp[k] = (...args) => {
          if (this.card || this.result) return;
          return o(...args);
        };
      }
    }
  }

  pinMenu() {
    const g = this.game;
    const m = g.menu;
    if (!m) return;
    const mi = Array.isArray(m.modes) ? m.modes.findIndex((x) => x && x.id === 'solo') : -1;
    m.selectedMode = mi >= 0 ? mi : 0;
    const si = Array.isArray(m.ships) ? m.ships.findIndex((x) => x && x.id === 'sail') : -1;
    m.selectedShip = si >= 0 ? si : 0;
    m.shipFocus = m.selectedShip;
    if (!m._g0Pinned) {
      m._g0Pinned = true;
      m.currentShipId = () => 'sail';
    }
  }

  // ------------------------------------------------------------------ audio
  installAudio() {
    if (this.audioInstalled) return;
    const g = this.game;
    const s = g.sound;
    if (!s) return;
    this.audioInstalled = true;
    const last = this.lastSfx;
    const can = (key, gap) => {
      const t = nowMs() / 1000;
      if ((last[key] || -99) + gap > t) return false;
      last[key] = t;
      return true;
    };
    const sfx = { track: 'sfx' };
    const ready = () => !!(s.ok && !s._bgPaused && s.sfxOn && s.sfxVol > 0.001);
    const orig = s.play.bind(s);
    s.play = (name, opts = {}) => {
      if (!this.enabled) return orig(name, opts);
      if (!ready()) return undefined;
      const jitter = 0.94 + Math.random() * 0.12;
      switch (name) {
        case 'hit': {
          // 击杀刚响过时让位给击杀音，避免命中/击杀叠成噪音；连续命中保持约 10 次/秒的上限。
          if ((last.kill || -99) + 0.11 > nowMs() / 1000) return undefined;
          if (!can('hit', 0.095)) return undefined;
          // 新音色「木舷轻叩」：中频三角波保证手机外放也听得见，低频闷底与滤过的水汽只做厚度，不用尖噪。
          const p = (Math.random() * 2 - 1) * 0.08;
          s._tone(392 * jitter, 'triangle', 0.055, 0.018, { ...sfx, slide: 0.72, attack: 0.004, pan: p });
          s._tone(148 * jitter, 'sine', 0.062, 0.022, { ...sfx, slide: 0.66, attack: 0.004, pan: p });
          s._noise(0.038, 0.011, 780, 'bandpass', { ...sfx, sweep: 460, q: 1.25, pan: p });
          return undefined;
        }
        case 'kill': {
          if (!can('kill', 0.085)) return undefined;
          // 新音色「沉木落水」：一记圆润低鼓 + 一声短促气泡尾音，收得干净。
          const p = (Math.random() * 2 - 1) * 0.1;
          s._tone(124 * jitter, 'sine', 0.12, 0.04, { ...sfx, slide: 0.55, attack: 0.004, pan: p });
          s._tone(330 * jitter, 'triangle', 0.075, 0.015, { ...sfx, slide: 0.68, delay: 0.008, pan: p });
          s._noise(0.085, 0.016, 720, 'lowpass', { ...sfx, sweep: 250, q: 0.75, pan: p });
          s._tone(540 * jitter, 'sine', 0.048, 0.007, { ...sfx, slide: 0.78, delay: 0.025, pan: p });
          return undefined;
        }
        case 'cannon':
        case 'heavyCannon':
        case 'cannonBranch': {
          if (!can('cannon', 0.12)) return undefined;
          const heavy = name !== 'cannon' || !!opts.branch || !!opts.heavy;
          const p = (Math.random() * 2 - 1) * 0.07;
          if (heavy) {
            // 重炮「闷雷」：低频起落更慢、更厚，仍保留一点中频让手机听清炮口。
            s._tone(62 * jitter, 'sine', 0.24, 0.06, { ...sfx, slide: 0.48, attack: 0.006, pan: p });
            s._tone(168 * jitter, 'triangle', 0.125, 0.016, { ...sfx, slide: 0.62, attack: 0.006, pan: p });
            s._noise(0.22, 0.034, 520, 'lowpass', { ...sfx, sweep: 150, q: 0.7, pan: p });
            s._noise(0.05, 0.008, 1350, 'bandpass', { ...sfx, delay: 0.005, sweep: 700, q: 1.3, pan: p });
          } else {
            // 舷侧炮「湿润炮口」：圆低频下潜 + 三角铜管中频 + 低通海雾爆破，去掉方波与尖高频。
            s._tone(104 * jitter, 'sine', 0.15, 0.048, { ...sfx, slide: 0.5, attack: 0.005, pan: p });
            s._tone(232 * jitter, 'triangle', 0.075, 0.013, { ...sfx, slide: 0.64, attack: 0.005, pan: p });
            s._noise(0.135, 0.024, 760, 'lowpass', { ...sfx, sweep: 230, q: 0.7, pan: p });
            s._noise(0.032, 0.0055, 1500, 'bandpass', { ...sfx, delay: 0.004, sweep: 800, q: 1.2, pan: p });
          }
          return undefined;
        }
        case 'jump': {
          if (!can('jump', 0.16)) return undefined;
          const p = (Math.random() * 2 - 1) * 0.12;
          s._noise(0.16, 0.018, 420, 'bandpass', { ...sfx, sweep: 1400, q: 1.1, pan: p });
          s._tone(158 * jitter, 'sine', 0.11, 0.022, { ...sfx, slide: 0.62, attack: 0.006, pan: p });
          return undefined;
        }
        case 'bossSweep':
        case 'ultimate': {
          if (!can('skill', 0.32)) return undefined;
          // 技能「潮涌低鸣」：全低频与正弦泛音，没有锯齿方波，不刺耳。
          s._tone(66 * jitter, 'sine', 0.58, 0.055, { ...sfx, slide: 0.46, attack: 0.02 });
          s._tone(132 * jitter, 'triangle', 0.42, 0.016, { ...sfx, slide: 0.6, attack: 0.02 });
          s._noise(0.44, 0.03, 420, 'lowpass', { ...sfx, sweep: 90, q: 0.6 });
          s._tone(392, 'sine', 0.38, 0.012, { ...sfx, delay: 0.05, slide: 1.5, attack: 0.02 });
          s._tone(587, 'sine', 0.3, 0.006, { ...sfx, delay: 0.1, slide: 1.25, attack: 0.02 });
          return undefined;
        }
        case 'g0Card': {
          if (!can('g0Card', 0.2)) return undefined;
          s._tone(392 * jitter, 'sine', 0.2, 0.022, { ...sfx, slide: 1.02 });
          s._tone(587 * jitter, 'sine', 0.26, 0.012, { ...sfx, delay: 0.05 });
          return undefined;
        }
        case 'g0Upgrade': {
          if (!can('g0Upgrade', 0.25)) return undefined;
          s._tone(110 * jitter, 'sine', 0.52, 0.05, { ...sfx, slide: 0.5, attack: 0.01 });
          s._tone(220, 'triangle', 0.38, 0.016, { ...sfx, delay: 0.03, slide: 0.78, attack: 0.01 });
          s._tone(330, 'sine', 0.34, 0.012, { ...sfx, delay: 0.09, slide: 0.9 });
          s._tone(440, 'sine', 0.38, 0.008, { ...sfx, delay: 0.16 });
          s._noise(0.4, 0.022, 620, 'lowpass', { ...sfx, sweep: 1100, q: 0.8 });
          return undefined;
        }
        case 'xp':
        case 'levelup':
        case 'item':
        case 'cardFlip':
          return undefined;
        case 'hurt': {
          if (!can('hurt', 0.18)) return undefined;
          s._tone(118 * jitter, 'sine', 0.18, 0.04, { ...sfx, slide: 0.56, attack: 0.005 });
          s._tone(196 * jitter, 'triangle', 0.1, 0.012, { ...sfx, slide: 0.7, attack: 0.005 });
          s._noise(0.12, 0.018, 420, 'lowpass', { ...sfx, sweep: 140 });
          return undefined;
        }
        default:
          return orig(name, opts);
      }
    };
  }

  // ------------------------------------------------------------- run lifecycle
  onRunStart() {
    const g = this.game;
    const p = g.players && g.players[0];
    if (!p) return;
    this.pinMenu();
    this.runSeq++;
    this.activeRun = true;
    this.finished = false;
    this.card = null;
    this.result = null;
    this.upgrades = 0;
    this.nextUpgradeAt = 12.5;
    this.runDuration = 60;
    this.nextSpawnAt = 0.95;
    this.waveStep = 0;
    this.firstWaveSpawned = false;
    this.labels = [];
    this.rings = [];
    this.sparks = [];
    this.screenFlash = 0;
    this.upgradeFlash = 0;
    this.shakeT = 0;
    this.hintT = 0;
    this.runStartedWall = nowMs();
    this._lastSampleKey = null;
    this._lastRefill = -9;
    this.pickGraceUntil = 0;
    this.firstInputAt = null;
    this.lastActivityAt = null;
    this.maxGap = 0;
    this.resumeGrace = 0;
    this.stats = {
      run: this.runSeq,
      seed: g.seed,
      view: `${g.viewW}x${g.viewH}`,
      startedWall: Date.now(),
      bootToBattleMs: Math.round(this.runStartedWall - this.bootAt),
      firstSchoolAt: null,
      firstCannonAt: null,
      firstHitAt: null,
      firstKillAt: null,
      firstCardAt: null,
      firstCardWallMs: null,
      firstCardPickedWallMs: null,
      firstCardPickedGameT: null,
      firstCardId: null,
      firstInputMs: null,
      timeline: { cannon: [], hit: [], kill: [], skill: [] },
      inputs: [],
      cardOpens: [],
      cardPicks: [],
      maxActivityGap: 0,
      kills: 0,
      hits: 0,
      aliveSamples: [],
      finished: null,
    };

    if (g.seaGL || g._g0DisableSeaGL) {
      g.seaGL = null;
      g._seaFallback = true;
    }
    g.fade = 0;
    g._fadeDur = 0;
    g._cine = null;
    g._resumeGrace = 0;
    g.hitstop = 0;
    g._hitstopLock = 0;
    g._hitstopWin = { t: 0, used: 0 };
    g._lightStopCd = 0;
    g._cinePause = 0;
    g.slowmo = 0;
    g.paused = false;
    g.finished = false;
    g.scene = 'game';
    g._openingCard = true;
    g._story = { t: 0, shown: new Set(), notes: new Set(), queue: [], style: 'lagoon', mapKey: 'reef' };
    g._biome = g._biome || null;

    const mode = g.mode;
    if (mode) {
      mode.noRunEvents = true;
      mode.noBiome = true;
      mode.noShark = true;
      mode.noMapEvents = true;
      mode.noTimeout = true;
      mode.renderUI = () => {};
      mode.renderWorld = () => {};
    }
    if (g.hud) {
      g.hud.intro = null;
      g.hud.evo = null;
      g.hud.bossIntro = null;
      g.hud.banners = [];
      g.hud.floaters = [];
      g.hud.impacts = [];
      g.hud.banner = null;
      g.hud.onEvent = () => {};
      g.hud.update = () => {};
      g.hud.renderWorld = () => {};
      g.hud.renderScreen = () => {};
      g.hud.renderEvolveBanner = () => {};
    }
    if (g.runEvents) { g.runEvents.update = () => {}; g.runEvents.renderOver = () => {}; }
    g.spectacle = null;
    g.spectacles = [];
    g.contractBoard = null;
    g.itemNodes = [];
    g.itemZones = [];
    g._pickupFx = [];
    g._pickupFly = [];
    g._stageBannerQueue = [];
    g.xpOrbs = [];
    g._xpOrbPool = [];

    // 默认一局：珊瑚礁湖 / 帆船 / 舷侧炮 / 自动开火。
    for (const k of Object.keys(p.weapons || {})) p.weapons[k] = 0;
    p.weapons.broadside = 1;
    p.weapons.sail = 1;
    for (const key of ['lightning', 'lantern', 'dolphin', 'whirlpool', 'charge', 'frost', 'tentacle', 'mine', 'beacon', 'ballista', 'whalesong', 'trawl', 'depthcharge', 'whaleoil', 'cleaver', 'tether', 'ricochet', 'frostlance', 'tidestele']) {
      const w = p[key];
      if (w && typeof w.setLevel === 'function') w.setLevel(0);
    }
    p.items = [];
    p.relics = [];
    p.level = 1;
    p.xp = 0;
    p.nextXp = 99999;
    p.pendingLevels = 0;
    p._upgradeQueue = [];
    p._naturalChoicePicks = 0;
    p.cannon.reset();
    p.cannon.setLevel(1);
    p.cannon.intervalMul = 1;
    p.cannon.damageAdd = 0;
    p.cannon.damageBuff = 0;
    p.cannon.evolved = false;
    p.cannon.variant = 'base';
    p.skill = { cd: 0, maxCd: 18, castT: 0 };
    p.speedMul = 1;
    p.ship.setStage(3, { silent: true });
    p.ship.maxHp = 140;
    p.ship.hp = 140;
    p.ship.invincible = 1.4;
    p.ship.cdMul = 1;
    p.ship.rangeMul = 1.08;
    p.ship.knockScale = 1.35;
    p.ship.hitShake = 0;
    if (p.actions) {
      p.actions.cancelAll();
      p.actions.scheme = 'streamlined';
      p.actions.legacy = false;
      p.actions.autoCharge = 0;
      p.actions.autoCd = 1e9;
      p.actions.charging = false;
      p.actions.renderUI = () => {};
      p.actions.renderWorld = () => {};
    }
    if (p.buffs) {
      for (const k of Object.keys(p.buffs)) p.buffs[k] = 0;
    }
    g._applyFeedbackSettings && (p.ship.knockScale = 1.35);

    // 放大船与镜头；相机只看，不被普通命中推拉。
    const cam = g.camera;
    if (cam) {
      cam.zoom = 1.5;
      cam.viewW = g.viewW / cam.zoom;
      cam.viewH = g.viewH / cam.zoom;
      const map = g.mapGen && g.mapGen.map;
      const mw = (map && map.width) || 3200, mh = (map && map.height) || 2400;
      cam.x = clamp(p.ship.x - cam.viewW / 2, 0, Math.max(0, mw - cam.viewW));
      cam.y = clamp(p.ship.y - cam.viewH / 2, 0, Math.max(0, mh - cam.viewH));
      cam.shake = 0; cam.punchK = 0; cam.kickX = 0; cam.kickY = 0;
      cam.addShake = () => { cam.shake = 0; };
      cam.punch = () => { cam.punchK = 0; };
      cam.addKick = () => {};
    }

    // 鱼群：只保留鱼本身的 AI，刷怪由 G0 波次接管；关掉随机编队与自然刷怪。
    const fs = g.fishSchool;
    if (fs) {
      fs.fishes.length = 0;
      fs._acc = 0;
      fs._formIdx = 999;
      fs._formT = 0;
      fs._pendingFormationWaves = [];
      fs._burstT = 999;
      fs._holdNewAttacks = false;
      fs.hitFlashOn = true;
      fs.hitFlashDecay = 1 / 0.12;
      const origFishUpdate = fs.update.bind(fs);
      fs.update = (dt, ships, camera, vw, vh, events, params) => {
        fs._formIdx = 999;
        fs._pendingFormationWaves.length = 0;
        fs._burstT = 999;
        const pr = Object.assign({}, params || {}, {
          spawnRate: 0, cap: 999, stage: 0,
          speedMul: (params && params.speedMul != null ? params.speedMul : 1) * 0.92,
          dmgMul: (params && params.dmgMul != null ? params.dmgMul : 1) * 0.5,
        });
        origFishUpdate(dt, ships, camera, vw, vh, events, pr);
      };
    }
    if (g.vfx && g.vfx.setQuality) g.vfx.setQuality(Math.max(1, g.vfx.quality || 0));
    if (g.fx && g.fx.setQuality) g.fx.setQuality(Math.max(1, g.fx.quality || 0));

    g.input && g.input.reset && g.input.reset();
    g.input && g.input.enabled && (g.input.enabled = true);
    g.sound && g.sound.unlock && g.sound.unlock();

    // 0 秒就有鱼群与炮火。
    this.spawnSchool('herring', -1, 8, { dist: 166, gap: 25 });
    this.spawnSchool('herring', 1, 8, { dist: 166, gap: 25 });
    this.firstWaveSpawned = true;
    this.nextSpawnAt = 1.0;
    this.stats.firstSchoolAt = +(g.director.time || 0).toFixed(3);
    this.lastActivityAt = g.director.time || 0;
    this.hintT = 0;
    this.stats.bootToBattleMs = Math.round(this.runStartedWall - this.bootAt);
  }

  finish(win) {
    if (this.finished) return;
    const g = this.game;
    const p = g.players && g.players[0];
    const won = win != null ? !!win : !!(p && p.ship && p.ship.hp > 0);
    this.finished = true;
    this.card = null;
    g.finished = true;
    g.paused = false;
    g.hitstop = 0;
    g.slowmo = 0;
    if (g.camera) { g.camera.shake = 0; g.camera.punchK = 0; g.camera.kickX = 0; g.camera.kickY = 0; }
    this.result = {
      win: won,
      t: +(g.director.time || 0).toFixed(2),
      kills: (g.director && g.director.totalKills) || 0,
      upgrades: this.upgrades,
    };
    this.stats.finished = { ...this.result, wallMs: Math.round(nowMs() - this.runStartedWall) };
    if (g.sound) g.sound.play(won ? 'g0Upgrade' : 'hurt');
    this.history.push(this.summary());
    this.game.sound && this.game.sound.play && (this.stats.lastResultAt = Date.now());
  }

  summary() {
    const g = this.game;
    const s = this.stats || {};
    return {
      run: s.run,
      view: s.view,
      seed: s.seed,
      bootToBattleMs: s.bootToBattleMs,
      firstInputMs: s.firstInputMs,
      firstSchoolAt: s.firstSchoolAt,
      firstCannonAt: s.firstCannonAt,
      firstHitAt: s.firstHitAt,
      firstKillAt: s.firstKillAt,
      firstCardAt: s.firstCardAt,
      firstCardWallMs: s.firstCardWallMs,
      firstCardPickedGameT: s.firstCardPickedGameT,
      firstCardId: s.firstCardId,
      cardPicks: s.cardPicks.slice(),
      cardOpens: s.cardOpens.slice(),
      kills: s.kills,
      hits: s.hits,
      maxActivityGap: +Number(s.maxActivityGap || 0).toFixed(2),
      upgrades: this.upgrades,
      finished: s.finished,
      aliveSamples: s.aliveSamples.slice(),
      inputs: s.inputs.slice(),
    };
  }

  restart() {
    const g = this.game;
    this.finished = false;
    this.result = null;
    this.card = null;
    g.finished = false;
    this.bootAt = nowMs();
    g._startRunNow();
  }

  // --------------------------------------------------------------- pacing loop
  gateUpdate(dt) {
    const g = this.game;
    this.tickFx(dt);
    if (this.result) {
      g.sound && g.sound.update && g.sound.update(dt, { storm: 0.1, scene: 'result', win: this.result.win, biome: 'reef' });
      return true;
    }
    if (this.card) {
      g.sound && g.sound.update && g.sound.update(dt, { storm: 0.16, scene: 'levelup', biome: 'reef' });
      return true;
    }

    const p = g.players && g.players[0];
    if (!p || !p.ship) return false;
    const t = g.director ? g.director.time : 0;

    if (t >= this.nextUpgradeAt) {
      this.openCard(t);
      return true;
    }
    if (p.wreck || p.ship.hp <= 0) {
      this.finish(false);
      return true;
    }
    if (t >= this.runDuration) {
      this.finish(true);
      return true;
    }
    if (this.firstInputAt && this.stats.firstInputMs == null) {
      this.stats.firstInputMs = Math.round(this.firstInputAt - this.runStartedWall);
    }
    this.hintT = Math.max(0, this.hintT + dt);
    if (this.shakeT > 0) {
      this.shakeT = Math.max(0, this.shakeT - dt);
      // 技能/进化窗口结束即彻底收掉屏震，普通战斗阶段相机不乱抖。
      if (this.shakeT <= 0 && g.camera) g.camera.shake = 0;
    }
    this.resumeGrace = Math.max(0, this.resumeGrace - dt);
    this.waveUpdate(dt, p);
    // 采样 0.5s 一次，证明没有连续 2 秒空场。
    const k = Math.floor(t * 2);
    if (this._lastSampleKey !== k) {
      this._lastSampleKey = k;
      const alive = g.fishSchool ? g.fishSchool.fishes.reduce((n, f) => n + (f.dead ? 0 : 1), 0) : 0;
      this.stats.aliveSamples.push([+t.toFixed(1), alive]);
      if (this.stats.aliveSamples.length > 160) this.stats.aliveSamples.shift();
    }
    return false;
  }

  waveUpdate(dt, p) {
    const g = this.game;
    const fs = g.fishSchool;
    if (!fs || !p.ship) return;
    const t = g.director.time;
    if (this.firstWaveSpawned === false) {
      this.spawnSchool('herring', -1, 8, { dist: 166, gap: 25 });
      this.spawnSchool('herring', 1, 8, { dist: 166, gap: 25 });
      this.firstWaveSpawned = true;
      this.nextSpawnAt = 1.0;
      this.stats.firstSchoolAt = +t.toFixed(3);
    }
    let guard = 0;
    while (t >= this.nextSpawnAt && guard++ < 2) {
      const alive = fs.fishes.reduce((n, f) => n + (f.dead ? 0 : 1), 0);
      const cap = this.upgrades > 0 ? 56 : 40;
      if (alive < cap) this.spawnWave(this.waveStep++);
      const interval = this.upgrades > 0 ? 0.38 : 0.86;
      this.nextSpawnAt = Math.max(this.nextSpawnAt + interval, t + 0.06);
    }
    // 低水位补鱼：升级后清场太快，或开局短暂稀疏时立即补一小群，保证没有空场。
    const aliveNow = fs.fishes.reduce((n, f) => n + (f.dead ? 0 : 1), 0);
    const low = this.upgrades > 0 ? 18 : 11;
    const cool = this.upgrades > 0 ? 0.16 : 0.48;
    if (aliveNow < low && t - (this._lastRefill == null ? -9 : this._lastRefill) >= cool) {
      this._lastRefill = t;
      if (this.upgrades > 0) {
        const sd = (this.waveStep++ % 2 === 0) ? -1 : 1;
        this.spawnSchool('herring', sd, 8, { dist: 168, gap: 22 });
        this.spawnSchool('herring', -sd, 5, { dist: 162, gap: 24 });
      } else {
        const sd = (this.waveStep++ % 2 === 0) ? -1 : 1;
        this.spawnSchool('herring', sd, 5, { dist: 162, gap: 23 });
      }
    }
  }

  spawnWave(step) {
    const g = this.game;
    const fs = g.fishSchool;
    const s = g.players[0].ship;
    const fast = this.upgrades > 0;
    const seq = fast
      ? ['herring', 'swift', 'herring', 'common', 'herring', 'swift', 'herring', 'common']
      : ['herring', 'herring', 'swift', 'herring', 'herring', 'common', 'herring', 'swift'];
    const kind = seq[step % seq.length];
    let side = step % 2 === 0 ? -1 : 1;
    if (step % 5 === 4) side = 0;
    const count = kind === 'herring' ? (fast ? 10 : 7) : kind === 'swift' ? (fast ? 6 : 5) : (fast ? 5 : 4);
    const gap = kind === 'herring' ? 21 : kind === 'swift' ? 24 : 30;
    const dist = kind === 'common' ? 148 : 158 + ((step * 17) % 28);
    this.spawnSchool(kind, side, count, { dist, gap });
    // 另一侧永远补一小群，避免玩家转头只看到空海。
    if (side !== 0) this.spawnSchool('herring', -side, fast ? 5 : 3, { dist: 168, gap: 24 });
    else {
      this.spawnSchool('herring', -1, fast ? 4 : 3, { dist: 164, gap: 24 });
      this.spawnSchool('herring', 1, fast ? 4 : 3, { dist: 164, gap: 24 });
    }
    const alive = fs.fishes.reduce((n, f) => n + (f.dead ? 0 : 1), 0);
    if (fast && alive < 20) this.spawnSchool('herring', side === 0 ? 1 : -side, 6, { dist: 172, gap: 23 });
  }

  spawnSchool(kind, side, count, opts = {}) {
    const g = this.game;
    const p = g.players && g.players[0];
    const fs = g.fishSchool;
    const cam = g.camera;
    const map = g.mapGen && g.mapGen.map;
    if (!p || !p.ship || !fs || !cam || !map) return;
    const s = p.ship;
    const dirA = side < 0 ? (s.angle || 0) - Math.PI / 2 : side > 0 ? (s.angle || 0) + Math.PI / 2 : (s.angle || 0);
    const nx = Math.cos(dirA), ny = Math.sin(dirA);
    const tx = -ny, ty = nx;
    const hw = (cam.viewW || g.viewW / 1.5) * 0.5;
    const hh = (cam.viewH || g.viewH / 1.5) * 0.5;
    const dist = Math.min(opts.dist || 160, Math.max(96, (side === 0 ? hh : hw) - 46));
    const gap = opts.gap || 21;
    const minX = cam.x + 34, maxX = cam.x + cam.viewW - 34;
    const minY = cam.y + 32, maxY = cam.y + cam.viewH - 32;
    for (let i = 0; i < count; i++) {
      const off = (i - (count - 1) / 2) * gap + (fs.rand() - 0.5) * 8;
      let x = s.x + nx * (dist + (i % 2) * 9) + tx * off;
      let y = s.y + ny * (dist + (i % 2) * 9) + ty * off;
      x = clamp(x, minX, maxX);
      y = clamp(y, minY, maxY);
      // 避开礁石，避免鱼卡进石头里看不清。
      for (let tries = 0; tries < 5; tries++) {
        let hit = null;
        for (const rock of map.rocks || []) {
          if (rock.sunk) continue;
          if (Math.hypot(x - rock.x, y - rock.y) < (rock.r || 0) + 26) { hit = rock; break; }
        }
        if (!hit) break;
        const dx = x - hit.x, dy = y - hit.y;
        const d = Math.hypot(dx, dy) || 1;
        const push = (hit.r || 24) + 30 - d;
        x = clamp(x + (dx / d) * push, minX, maxX);
        y = clamp(y + (dy / d) * push, minY, maxY);
      }
      const f = fs._makeKind(x, y, kind, 0, 1, null);
      f.g0 = true;
      f.radius *= 1.12;
      f.bodyR *= 1.12;
      f.scale *= 1.12;
      f.dmgK = (f.dmgK || 1) * 0.34;
      f.speedK = (f.speedK || 1) * 0.62;
      f.spawnTell = 0.22;
      f.mode = 'approach';
      f.modeT = 0.2;
      const toS = Math.atan2(s.y - y, s.x - x);
      f.angle = toS;
      f.wanderA = toS;
      f.vx = Math.cos(toS) * 24;
      f.vy = Math.sin(toS) * 24;
      fs.fishes.push(f);
    }
  }

  // -------------------------------------------------------------------- cards
  optionsFor(index) {
    if (index === 0) return FIRST_CARDS.slice();
    const set = LATER_SETS[(index - 1) % LATER_SETS.length];
    return set.map((id) => LATER_CARDS[id]).filter(Boolean);
  }

  openCard(t) {
    const g = this.game;
    const opts = this.optionsFor(this.upgrades);
    this.card = {
      openedAt: nowMs(),
      gameT: t,
      cardIndex: this.upgrades,
      options: opts,
      picked: false,
      pickedId: null,
    };
    this.stats.cardOpens.push({ n: this.upgrades + 1, t: +t.toFixed(2), wallMs: Math.round(nowMs() - this.runStartedWall), ids: opts.map((o) => o.id) });
    if (this.upgrades === 0) {
      this.stats.firstCardAt = +t.toFixed(2);
      this.stats.firstCardWallMs = Math.round(nowMs() - this.runStartedWall);
    }
    g.sound && g.sound.unlock && g.sound.unlock();
    g.sound && g.sound.play && g.sound.play('g0Card');
  }

  pickCard(index) {
    const c = this.card;
    if (!c || c.picked) return false;
    const opt = c.options[index];
    if (!opt) return false;
    c.picked = true;
    c.pickedId = opt.id;
    this.pickGraceUntil = nowMs() + 180;
    const g = this.game;
    const p = g.players && g.players[0];
    if (!p) return false;
    const wall = Math.round(nowMs() - this.runStartedWall);
    const t = +(g.director.time || 0).toFixed(2);
    this.stats.cardPicks.push({
      n: this.upgrades + 1, t, wallMs: wall, id: opt.id, title: opt.title,
      options: c.options.map((o) => o.id),
    });
    if (this.upgrades === 0) {
      this.stats.firstCardId = opt.id;
      this.stats.firstCardPickedGameT = t;
      this.stats.firstCardPickedWallMs = wall;
    }
    this.applyUpgrade(opt.id, p);
    this.upgrades++;
    this.nextUpgradeAt += 12.5;
    this.card = null;
    // 选择后收拢：潮涌光环 + 短促慢动作 + 重音；画面位置保持稳定，不抖屏。
    this.shakeT = 0;
    if (g.camera) { g.camera.shake = 0; g.camera.kickX = 0; g.camera.kickY = 0; g.camera.punchK = 0; }
    g.slowmo = Math.max(g.slowmo || 0, this.upgrades === 1 ? 0.26 : 0.16);
    this.screenFlash = Math.max(this.screenFlash, this.upgrades === 1 ? 0.62 : 0.32);
    this.upgradeFlash = 1;
    const s = p.ship;
    this.rings.push({ x: s.x, y: s.y, t: 0, life: 0.55, r0: 28, r1: 190, color: C.brassHi, width: 4 });
    this.rings.push({ x: s.x, y: s.y, t: 0, life: 0.42, r0: 14, r1: 130, color: '#FFF6E4', width: 2 });
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * TWO_PI + Math.random() * 0.3;
      const sp = 70 + Math.random() * 150;
      this.sparks.push({ x: s.x, y: s.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: 0, life: 0.35 + Math.random() * 0.25, color: i % 2 ? C.brassHi : '#FFF6E4', size: 1.6 + Math.random() * 1.8 });
    }
    g.sound && g.sound.play && g.sound.play('g0Upgrade');
    this.nextSpawnAt = Math.max(this.nextSpawnAt, g.director.time + 0.28);
    this.lastActivityAt = g.director.time;
    this.resumeGrace = 0.2;
    return true;
  }

  applyUpgrade(id, p) {
    const c = p.cannon;
    if (!c) return;
    switch (id) {
      case 'barrage':
        c.setLevel(4);
        c.damageBuff += 0.12;
        c.intervalMul *= 0.86;
        break;
      case 'flame':
        c.setLevel(3);
        c.evolve('base');
        c.intervalMul *= 0.94;
        break;
      case 'heavy':
        c.setLevel(3);
        c.evolve('branch');
        c.damageBuff += 0.28;
        c.intervalMul *= 0.92;
        break;
      case 'dmg':
        c.damageBuff += 0.36;
        break;
      case 'rate':
        c.intervalMul = Math.max(0.48, c.intervalMul * 0.74);
        break;
      case 'broad':
        if (c.level < 5) c.setLevel(c.level + 1); else c.damageBuff += 0.4;
        break;
      case 'hull':
        p.ship.maxHp += 30;
        p.ship.hp = Math.min(p.ship.maxHp, p.ship.hp + 50);
        break;
      case 'skill':
        p.skill.maxCd = Math.max(8, p.skill.maxCd * 0.76);
        p.skill.cd = Math.min(p.skill.cd, 1.4);
        break;
      default:
        break;
    }
  }

  // -------------------------------------------------------------------- input
  cardRects() {
    const g = this.game;
    return cardRects(g.viewW, g.viewH);
  }

  resultButtonRect() {
    const g = this.game;
    const w = g.viewW, h = g.viewH;
    const bw = Math.min(260, w * 0.46), bh = h < 500 ? 46 : 56;
    return { x: (w - bw) / 2, y: Math.min(h - bh - (h < 500 ? 22 : 48), h * 0.66), w: bw, h: bh };
  }

  handleTap(x, y, primary = true) {
    if (nowMs() < this.pickGraceUntil) return true;
    if (!primary) return !!(this.card || this.result);
    if (this.result) {
      const b = this.resultButtonRect();
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) this.restart();
      return true;
    }
    if (this.card) {
      const rects = this.cardRects();
      for (let i = 0; i < rects.length; i++) {
        const r = rects[i];
        if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
          this.pickCard(i);
          break;
        }
      }
      return true;
    }
    return false;
  }

  // ------------------------------------------------------------------ effects
  onEventSound(e) {
    if (!e || !this.activeRun) return;
    const g = this.game;
    const t = g.director ? g.director.time : 0;
    const tt = +t.toFixed(3);
    const stats = this.stats;
    const add = (key, minGap = 0.02) => {
      const arr = stats.timeline[key];
      if (!arr || (arr.length && tt - arr[arr.length - 1] < minGap)) return;
      arr.push(tt);
      if (arr.length > 80) arr.shift();
    };
    const mark = () => {
      if (this.lastActivityAt != null && t >= this.lastActivityAt) {
        const gap = t - this.lastActivityAt;
        if (this.resumeGrace <= 0 && gap > stats.maxActivityGap) stats.maxActivityGap = gap;
      }
      this.lastActivityAt = t;
    };
    if (e.type === 'cannon') {
      add('cannon', 0.08);
      if (stats.firstCannonAt == null) stats.firstCannonAt = tt;
      mark();
    } else if (e.type === 'hit' && !e.miss) {
      add('hit', 0.015);
      if (stats.firstHitAt == null) stats.firstHitAt = tt;
      mark();
    } else if (e.type === 'kill') {
      add('kill', 0.015);
      if (stats.firstKillAt == null) stats.firstKillAt = tt;
      mark();
    } else if (e.type === 'ultimate') {
      add('skill', 0.2);
      mark();
    }
  }

  onHitEvent(e) {
    if (!e || e.miss || !(e.damage > 0)) return;
    const g = this.game;
    const kill = e.type === 'kill';
    const dmg = Math.max(1, Math.round(e.damage));
    this.stats.hits++;
    if (this.stats.firstHitAt == null && g.director) {
      this.stats.firstHitAt = +(g.director.time || 0).toFixed(3);
      if (this.lastActivityAt == null) this.lastActivityAt = g.director.time || 0;
    }
    if (kill) this.stats.kills++;
    const lim = 26;
    if (this.labels.length >= lim) this.labels.shift();
    this.labels.push({
      x: e.x + (Math.random() - 0.5) * 10,
      y: e.y - 12,
      text: `-${dmg}`,
      t: 0,
      life: kill ? 0.56 : 0.4,
      kill,
      dx: (Math.random() - 0.5) * 14,
    });
    if (this.rings.length > 42) this.rings.shift();
    if (kill) {
      this.rings.push({ x: e.x, y: e.y, t: 0, life: 0.28, r0: 6, r1: 26 + Math.min(16, dmg * 0.1), color: '#FFE6AE', width: 2.4 });
      const n = 7;
      for (let i = 0; i < n; i++) {
        if (this.sparks.length > 130) this.sparks.shift();
        const a = (i / n) * TWO_PI + Math.random() * 0.7;
        const sp = 40 + Math.random() * 110;
        this.sparks.push({ x: e.x, y: e.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: 0, life: 0.2 + Math.random() * 0.2, color: i % 2 ? '#FFF1C8' : C.brassHi, size: 1.2 + Math.random() * 1.6 });
      }
      this.screenFlash = Math.max(this.screenFlash, 0.06);
    } else {
      this.rings.push({ x: e.x, y: e.y, t: 0, life: 0.15, r0: 3, r1: 17, color: '#FFFFFF', width: 1.8 });
      this.screenFlash = Math.max(this.screenFlash, 0.025);
    }
  }

  tickFx(dt) {
    const g = this.game;
    const cam = g.camera;
    const dec = (o) => { o.t += dt; };
    for (let i = this.labels.length - 1; i >= 0; i--) { dec(this.labels[i]); if (this.labels[i].t >= this.labels[i].life) this.labels.splice(i, 1); }
    for (let i = this.rings.length - 1; i >= 0; i--) { dec(this.rings[i]); if (this.rings[i].t >= this.rings[i].life) this.rings.splice(i, 1); }
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i]; s.t += dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= Math.exp(-dt * 3); s.vy *= Math.exp(-dt * 3);
      if (s.t >= s.life) this.sparks.splice(i, 1);
    }
    this.screenFlash = Math.max(0, this.screenFlash - dt * 2.6);
    this.upgradeFlash = Math.max(0, this.upgradeFlash - dt * 1.8);
  }

  // ------------------------------------------------------------------- render
  renderLoading(ctx) {
    const g = this.game;
    const w = g.viewW, h = g.viewH;
    ctx.save();
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#0B202B');
    bg.addColorStop(0.55, '#061420');
    bg.addColorStop(1, '#030A10');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    const glow = ctx.createRadialGradient(w * 0.5, h * 0.42, 10, w * 0.5, h * 0.42, Math.max(w, h) * 0.5);
    glow.addColorStop(0, 'rgba(96,150,160,0.22)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = C.brassHi;
    ctx.font = `700 ${Math.max(28, Math.min(46, w * 0.042))}px ${FONT.display}`;
    ctx.fillText('怒潮孤帆', w / 2, h * 0.44);
    ctx.strokeStyle = alpha(C.brass, 0.55);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(w / 2 - Math.min(110, w * 0.2), h * 0.5);
    ctx.lineTo(w / 2 + Math.min(110, w * 0.2), h * 0.5);
    ctx.stroke();
    const p = g._bakeProgress ? g._bakeProgress() : 0;
    const bw = Math.min(220, w * 0.36), bh = 4;
    const bx = Math.round((w - bw) / 2), by = Math.round(h * 0.56);
    ctx.fillStyle = alpha(C.bone, 0.14);
    ctx.fillRect(bx, by, bw, bh);
    ctx.fillStyle = C.brassHi;
    ctx.fillRect(bx, by, Math.max(2, bw * p), bh);
    ctx.restore();
  }

  afterRender(ctx) {
    const g = this.game;
    if (!this.activeRun) return;
    const w = g.viewW, h = g.viewH;
    const cam = g.camera;
    const z = (cam && cam.zoom) || 1.5;

    // 局内对比度：轻抬中心冷光，保留 B 版暗海边缘；不做换色。
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const lift = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.08, w * 0.5, h * 0.5, Math.max(w, h) * 0.7);
    lift.addColorStop(0, 'rgba(128,196,198,0.13)');
    lift.addColorStop(0.55, 'rgba(36,96,108,0.07)');
    lift.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = lift;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();

    if (!this.finished && cam && g.players && g.players[0]) {
      this.drawWorldHighlights(ctx, cam, z, w, h);
      this.drawFx(ctx, cam, z);
    }
    if (!this.finished) {
      if (this.card) this.drawCards(ctx, w, h);
      else this.drawHud(ctx, w, h);
      if (this.screenFlash > 0.005) {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.fillStyle = `rgba(255,236,196,${Math.min(0.18, this.screenFlash * 0.22).toFixed(3)})`;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      }
    } else if (this.result) {
      this.drawResult(ctx, w, h);
    }
  }

  drawWorldHighlights(ctx, cam, z, w, h) {
    const g = this.game;
    const p = g.players && g.players[0];
    const fs = g.fishSchool;
    if (!p || !p.ship || !fs) return;
    const cx2 = (p.ship.x - cam.x) * z, cy2 = (p.ship.y - cam.y) * z;

    // 船的暖灯焦点，帮助一眼找到自己。
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const rad = Math.max(76, Math.min(w, h) * 0.24);
    const halo = ctx.createRadialGradient(cx2, cy2, 8, cx2, cy2, rad);
    halo.addColorStop(0, 'rgba(255,214,146,0.16)');
    halo.addColorStop(0.45, 'rgba(255,188,110,0.06)');
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(cx2, cy2, rad, 0, TWO_PI); ctx.fill();
    ctx.restore();

    // 敌鱼轮廓 + 受击白闪，解决“暗海看不清敌人”。
    const t = nowMs() / 1000;
    const margin = 28;
    ctx.save();
    ctx.lineJoin = 'round';
    for (const f of fs.fishes) {
      if (!f || f.dead) continue;
      const x = (f.x - cam.x) * z;
      const y = (f.y - cam.y) * z;
      if (x < -margin || x > w + margin || y < -margin || y > h + margin) continue;
      const r = Math.max(8, (f.bodyR || f.radius || 10) * 1.48);
      if (f.hitFlash > 0.2) {
        ctx.strokeStyle = `rgba(255,255,255,${Math.min(1, 0.5 + f.hitFlash * 0.5).toFixed(2)})`;
        ctx.lineWidth = 3.4;
        ctx.beginPath(); ctx.arc(x, y, r * 1.16, 0, TWO_PI); ctx.stroke();
      }
      let col = 'rgba(142,214,218,0.58)';
      if (f.kind === 'swift') col = 'rgba(255,211,142,0.70)';
      else if (f.kind === 'common') col = 'rgba(255,160,112,0.76)';
      else if (f.kind === 'puffer') col = 'rgba(255,150,110,0.8)';
      const rx = r * (f.kind === 'swift' ? 1.34 : f.kind === 'common' ? 1.16 : 1.22);
      const ry = r * (f.kind === 'swift' ? 0.76 : f.kind === 'common' ? 1.06 : 0.9);
      const fa = f.angle || 0;
      ctx.strokeStyle = 'rgba(3,9,13,0.62)';
      ctx.lineWidth = 4.4;
      ctx.beginPath(); ctx.ellipse(x, y, rx, ry, fa, 0, TWO_PI); ctx.stroke();
      let col2 = 'rgba(158,236,244,0.92)';
      if (f.kind === 'swift') col2 = 'rgba(255,205,126,0.96)';
      else if (f.kind === 'common') col2 = 'rgba(255,150,104,0.98)';
      else if (f.kind === 'puffer') col2 = 'rgba(255,150,110,0.98)';
      ctx.strokeStyle = col2;
      ctx.lineWidth = 1.7;
      ctx.beginPath(); ctx.ellipse(x, y, rx, ry, fa, 0, TWO_PI); ctx.stroke();
      // 尾鳍 + 鱼头一点高光，方向一眼可辨。
      const hx0 = x - Math.cos(fa) * rx * 0.92, hy0 = y - Math.sin(fa) * rx * 0.92;
      const perpX = -Math.sin(fa), perpY = Math.cos(fa);
      ctx.strokeStyle = col2;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(hx0 - Math.cos(fa) * r * 0.34 - perpX * r * 0.42, hy0 - Math.sin(fa) * r * 0.34 - perpY * r * 0.42);
      ctx.lineTo(hx0 + Math.cos(fa) * r * 0.12, hy0 + Math.sin(fa) * r * 0.12);
      ctx.lineTo(hx0 - Math.cos(fa) * r * 0.34 + perpX * r * 0.42, hy0 - Math.sin(fa) * r * 0.34 + perpY * r * 0.42);
      ctx.stroke();
      const gx = x + Math.cos(fa) * rx * 0.62, gy = y + Math.sin(fa) * rx * 0.62;
      ctx.fillStyle = 'rgba(255,250,235,0.92)';
      ctx.beginPath(); ctx.arc(gx, gy, Math.max(1.2, r * 0.11), 0, TWO_PI); ctx.fill();
      if (f.kind === 'common') {
        ctx.strokeStyle = 'rgba(255,168,124,0.72)';
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.ellipse(x, y, rx * 0.72, ry * 0.72, fa, 0, TWO_PI); ctx.stroke();
      } else if (f.kind === 'swift') {
        ctx.strokeStyle = 'rgba(255,214,150,0.55)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(gx - Math.cos(fa) * r * 0.55 - Math.sin(fa) * r * 0.2, gy - Math.sin(fa) * r * 0.55 + Math.cos(fa) * r * 0.2);
        ctx.lineTo(gx - Math.cos(fa) * r * 0.98, gy - Math.sin(fa) * r * 0.98);
        ctx.lineTo(gx - Math.cos(fa) * r * 0.55 + Math.sin(fa) * r * 0.2, gy - Math.sin(fa) * r * 0.55 - Math.cos(fa) * r * 0.2);
        ctx.stroke();
      }
    }
    ctx.restore();

    // 炮弹：亮金曳光，比原版更醒目。
    if (p.cannon && p.cannon.bullets) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const b of p.cannon.bullets) {
        const x = (b.x - cam.x) * z;
        const y = (b.y - cam.y) * z;
        if (x < -30 || x > w + 30 || y < -30 || y > h + 30) continue;
        const tx = x - (b.vx / 560) * 20;
        const ty = y - (b.vy / 560) * 20;
        const r = b.heavy ? 5.2 : 3.6;
        const tr = ctx.createLinearGradient(tx, ty, x, y);
        tr.addColorStop(0, 'rgba(255,180,96,0)');
        tr.addColorStop(1, b.heavy ? 'rgba(255,214,150,0.82)' : 'rgba(255,232,170,0.74)');
        ctx.strokeStyle = tr;
        ctx.lineWidth = b.heavy ? 3.4 : 2.4;
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(x, y); ctx.stroke();
        ctx.fillStyle = b.heavy ? 'rgba(255,170,90,0.26)' : 'rgba(255,214,140,0.24)';
        ctx.beginPath(); ctx.arc(x, y, r * 2.4, 0, TWO_PI); ctx.fill();
        ctx.fillStyle = b.heavy ? '#FFE8BE' : '#FFF4D6';
        ctx.beginPath(); ctx.arc(x, y, r, 0, TWO_PI); ctx.fill();
        ctx.fillStyle = '#FFFDF4';
        ctx.beginPath(); ctx.arc(x - 0.8, y - 0.8, r * 0.45, 0, TWO_PI); ctx.fill();
      }
      ctx.restore();
    }

    // 命中/击杀扩环
    for (const ring of this.rings) {
      const k = clamp(ring.t / ring.life, 0, 1);
      const e = 1 - Math.pow(1 - k, 2);
      const x = (ring.x - cam.x) * z, y = (ring.y - cam.y) * z;
      const r = lerp(ring.r0, ring.r1, e) * (z * 0.72);
      ctx.save();
      ctx.globalAlpha = (1 - k) * 0.9;
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = Math.max(1, ring.width * (1 - k * 0.55));
      ctx.beginPath(); ctx.arc(x, y, r, 0, TWO_PI); ctx.stroke();
      ctx.restore();
    }
    // 火花
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const s of this.sparks) {
      const k = 1 - s.t / s.life;
      const x = (s.x - cam.x) * z, y = (s.y - cam.y) * z;
      ctx.globalAlpha = Math.max(0, k);
      ctx.fillStyle = s.color;
      ctx.beginPath(); ctx.arc(x, y, s.size * (0.5 + k * 0.7), 0, TWO_PI); ctx.fill();
    }
    ctx.restore();
  }

  drawFx(ctx, cam, z) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const l of this.labels) {
      const k = clamp(l.t / l.life, 0, 1);
      const x = (l.x - cam.x) * z + l.dx * k;
      const y = (l.y - cam.y) * z - 28 * (1 - Math.pow(1 - k, 2));
      const pop = 1 + 0.35 * Math.exp(-l.t * 18);
      const size = (l.kill ? 19 : 15) * pop;
      ctx.globalAlpha = Math.max(0, 1 - Math.pow(k, 2.2));
      ctx.font = `700 ${size.toFixed(1)}px ${FONT.data}`;
      ctx.lineWidth = l.kill ? 3.6 : 3.0;
      ctx.strokeStyle = 'rgba(4,10,14,0.82)';
      ctx.strokeText(l.text, x, y);
      ctx.fillStyle = l.kill ? '#FFE2A4' : '#FFF9EC';
      ctx.fillText(l.text, x, y);
    }
    ctx.restore();
  }

  drawHud(ctx, w, h) {
    const g = this.game;
    const p = g.players && g.players[0];
    const sa = g.safe || { top: 0, left: 0, right: 0, bottom: 0 };
    const compact = h < 500;
    const padX = compact ? 14 : 24;
    const padY = compact ? 12 : 20;

    // 船体条（无文字）
    const hpW = Math.min(compact ? 150 : 210, w * 0.24), hpH = compact ? 7 : 9;
    const hx = sa.left + padX, hy = sa.top + padY;
    const hpK = clamp((p.ship.hp || 0) / Math.max(1, p.ship.maxHp || 116), 0, 1);
    ctx.save();
    ctx.fillStyle = 'rgba(4,12,18,0.68)';
    roundRect(ctx, hx - 4, hy - 4, hpW + 8, hpH + 8, 5); ctx.fill();
    ctx.strokeStyle = alpha(C.brass, 0.45); ctx.lineWidth = 1; roundRect(ctx, hx - 4 + 0.5, hy - 3.5, hpW + 7, hpH + 7, 5); ctx.stroke();
    ctx.fillStyle = 'rgba(240,232,214,0.13)';
    roundRect(ctx, hx, hy, hpW, hpH, hpH / 2); ctx.fill();
    const hpCol = hpK < 0.3 ? C.cinnabarHi : hpK < 0.55 ? '#F1B36E' : C.brassHi;
    ctx.fillStyle = hpCol;
    roundRect(ctx, hx, hy, Math.max(hpH, hpW * hpK), hpH, hpH / 2); ctx.fill();
    // 小船首标记
    ctx.fillStyle = C.brassHi;
    ctx.beginPath();
    ctx.moveTo(hx - 1, hy + hpH / 2);
    ctx.lineTo(hx - 11, hy - 2); ctx.lineTo(hx - 11, hy + hpH + 2); ctx.closePath(); ctx.fill();
    // 潮能进度条（无文字）
    const mw = Math.min(compact ? 170 : 240, w * 0.28), mh = compact ? 5 : 6;
    const mx = Math.round((w - mw) / 2), my = sa.top + padY + (compact ? 2 : 3);
    const from = this.upgrades === 0 ? 0 : 12.5 * this.upgrades;
    const to = this.nextUpgradeAt;
    const mk = clamp(((g.director.time || 0) - from) / Math.max(0.1, to - from), 0, 1);
    ctx.fillStyle = 'rgba(4,12,18,0.62)';
    roundRect(ctx, mx - 4, my - 4, mw + 8, mh + 8, 5); ctx.fill();
    ctx.fillStyle = C.boneFaint;
    roundRect(ctx, mx, my, mw, mh, mh / 2); ctx.globalAlpha = 0.25; ctx.fill(); ctx.globalAlpha = 1;
    const mg = ctx.createLinearGradient(mx, 0, mx + mw, 0);
    mg.addColorStop(0, alpha(C.waveHi, 0.85));
    mg.addColorStop(0.7, C.brassHi);
    mg.addColorStop(1, '#FFF0C8');
    ctx.fillStyle = mg;
    roundRect(ctx, mx, my, Math.max(mh, mw * mk), mh, mh / 2); ctx.fill();
    ctx.fillStyle = '#FFF6E4';
    ctx.beginPath(); ctx.arc(mx + Math.max(mh, mw * mk), my + mh / 2, compact ? 3 : 3.6, 0, TWO_PI); ctx.fill();
    ctx.restore();

    // 双操作键：冲刺 / 风暴眼（与 input zone 使用同一布局）
    const sw = Math.max(160, w - (sa.left || 0) - (sa.right || 0));
    const sh = Math.max(160, h - (sa.top || 0) - (sa.bottom || 0));
    const b = controlLayout(sw, sh, 0, 1, 'streamlined');
    const act = p.actions;
    const skill = p.skill || { cd: 0, maxCd: 18 };
    const ox = sa.left || 0, oy = sa.top || 0;
    this.drawActionButton(ctx, b.dash.x + ox, b.dash.y + oy, b.dash.r, {
      icon: 'dash', cd: act ? act.dashCd : 0, maxCd: act && act.maxCd ? act.maxCd : 1.6,
      deny: act ? act.dashDeny : 0, label: '冲刺', ready: true,
    });
    this.drawActionButton(ctx, b.skill.x + ox, b.skill.y + oy, b.skill.r, {
      icon: 'skill', cd: skill.cd || 0, maxCd: skill.maxCd || 18,
      deny: 0, label: '风暴眼', ready: p.ship.invincible > 0,
    });

    // 首次进入只显示一行操作提示；6.5 秒后自动淡出。
    if (this.hintT < 6.5 && !this.card) {
      const a = this.hintT < 5.4 ? 1 : clamp((6.5 - this.hintT) / 1.1, 0, 1);
      const text = '拖动转向 · 冲刺 · 风暴之眼';
      ctx.save();
      ctx.globalAlpha = a;
      ctx.font = `600 ${compact ? 13 : 15}px ${FONT.body}`;
      const tw = ctx.measureText(text).width;
      const bw = tw + 44, bh = compact ? 32 : 38;
      const bx = (w - bw) / 2, by = h - (compact ? 40 : 54);
      ctx.fillStyle = 'rgba(4,12,18,0.72)';
      roundRect(ctx, bx, by, bw, bh, bh / 2); ctx.fill();
      ctx.strokeStyle = alpha(C.brass, 0.4); ctx.lineWidth = 1;
      roundRect(ctx, bx + 0.5, by + 0.5, bw - 1, bh - 1, bh / 2); ctx.stroke();
      ctx.fillStyle = C.brassHi;
      ctx.fillRect(bx + 15, by + bh / 2 - 5, 2, 10);
      ctx.fillStyle = C.bone;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(text, w / 2 + 3, by + bh / 2 + 1);
      ctx.restore();
    }
  }

  drawActionButton(ctx, x, y, r, opt) {
    const cd = Math.max(0, opt.cd || 0);
    const maxCd = Math.max(0.001, opt.maxCd || 1);
    const k = clamp(1 - cd / maxCd, 0, 1);
    const ready = cd <= 0.001;
    const pulse = 0.5 + 0.5 * Math.sin(nowMs() / 170 + (opt.icon === 'skill' ? 1.8 : 0));
    ctx.save();
    // 底
    const bg = ctx.createRadialGradient(x, y, r * 0.15, x, y, r + 2);
    bg.addColorStop(0, 'rgba(12,32,46,0.88)');
    bg.addColorStop(0.72, 'rgba(5,13,21,0.66)');
    bg.addColorStop(1, 'rgba(3,10,16,0.08)');
    ctx.fillStyle = bg;
    ctx.beginPath(); ctx.arc(x, y, r + 2, 0, TWO_PI); ctx.fill();
    if (ready) {
      const gg = ctx.createRadialGradient(x, y, r * 0.4, x, y, r * 1.6);
      gg.addColorStop(0, `rgba(240,195,131,${0.12 + 0.12 * pulse})`);
      gg.addColorStop(1, 'rgba(240,195,131,0)');
      ctx.fillStyle = gg;
      ctx.beginPath(); ctx.arc(x, y, r * 1.6, 0, TWO_PI); ctx.fill();
    }
    ctx.strokeStyle = opt.deny > 0 ? C.cinnabarHi : alpha(ready ? C.brassHi : C.brassDim, 0.82);
    ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.arc(x, y, r - 0.8, 0, TWO_PI); ctx.stroke();
    // 冷却弧
    ctx.strokeStyle = alpha(C.brassHi, 0.24);
    ctx.lineWidth = 2.3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(x, y, r - 4.5, 0, TWO_PI); ctx.stroke();
    if (!ready) {
      ctx.strokeStyle = C.brassHi;
      ctx.beginPath(); ctx.arc(x, y, r - 4.5, -Math.PI / 2, -Math.PI / 2 + TWO_PI * k); ctx.stroke();
    }
    // 图标
    const col = ready ? (opt.icon === 'skill' ? '#FFE4AE' : C.brassHi) : C.boneDim;
    ctx.strokeStyle = col; ctx.fillStyle = col;
    if (opt.icon === 'dash') {
      ctx.lineWidth = 2.0; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      for (let i = 0; i < 2; i++) {
        const ox = -5 + i * 8;
        ctx.beginPath();
        ctx.moveTo(x + ox, y - 7); ctx.lineTo(x + ox + 7, y); ctx.lineTo(x + ox, y + 7);
        ctx.stroke();
      }
    } else {
      // 风暴之眼：螺旋涡眼
      ctx.lineWidth = 1.9;
      ctx.beginPath(); ctx.arc(x, y, 8.2, 0.2, Math.PI * 1.75); ctx.stroke();
      ctx.beginPath(); ctx.arc(x, y, 4.2, Math.PI * 0.9, Math.PI * 2.35); ctx.stroke();
      ctx.beginPath(); ctx.arc(x, y, 1.7, 0, TWO_PI); ctx.fill();
      for (let i = 0; i < 3; i++) {
        const a = nowMs() / 500 + i * TWO_PI / 3;
        const p0 = 10.5, p1 = 14;
        ctx.beginPath();
        ctx.moveTo(x + Math.cos(a) * p0, y + Math.sin(a) * p0);
        ctx.lineTo(x + Math.cos(a) * p1, y + Math.sin(a) * p1);
        ctx.stroke();
      }
    }
    // 冷却数字
    if (!ready) {
      ctx.fillStyle = C.bone;
      ctx.font = `700 ${Math.round(r * 0.62)}px ${FONT.data}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(String(Math.ceil(cd)), x, y + 1);
    }
    // 两三个字的小标签，不占阅读
    ctx.fillStyle = ready ? C.brassHi : C.boneDim;
    ctx.font = `600 ${Math.max(10, Math.min(12, r * 0.4))}px ${FONT.body}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(opt.label, x, y - r + 10, r * 2 - 4);
    ctx.restore();
  }

  drawCards(ctx, w, h) {
    const c = this.card;
    if (!c) return;
    const rects = cardRects(w, h);
    const stack = isStackCards(w, h);
    const compact = h < 500;
    const tight = compact || (stack && h < 560);
    const t = nowMs() / 1000;
    ctx.save();
    // 暗幕：保留世界一层轮廓，突出三张卡。
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.42, 20, w * 0.5, h * 0.5, Math.max(w, h) * 0.75);
    bg.addColorStop(0, 'rgba(10,25,34,0.78)');
    bg.addColorStop(1, 'rgba(2,7,11,0.94)');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // 标题
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = C.brassHi;
    ctx.font = `700 ${tight ? 21 : 30}px ${FONT.display}`;
    ctx.fillText('潮涌三选一', w / 2, tight ? 22 : 46);
    ctx.strokeStyle = alpha(C.brass, 0.5);
    ctx.lineWidth = 1;
    const lw = Math.min(210, w * 0.3);
    ctx.beginPath();
    ctx.moveTo(w / 2 - lw, tight ? 39 : 73);
    ctx.lineTo(w / 2 + lw, tight ? 39 : 73);
    ctx.stroke();
    ctx.fillStyle = C.brassHi;
    ctx.beginPath();
    const dy = tight ? 39 : 73;
    ctx.moveTo(w / 2, dy - 4); ctx.lineTo(w / 2 + 4, dy); ctx.lineTo(w / 2, dy + 4); ctx.lineTo(w / 2 - 4, dy); ctx.closePath(); ctx.fill();

    for (let i = 0; i < rects.length; i++) {
      const r = rects[i], o = c.options[i];
      if (!o) continue;
      const accent = o.color || C.brassHi;
      const bob = stack ? 0 : Math.sin(t * 1.8 + i * 0.7) * (compact ? 1.5 : 2.5);
      const x = r.x, y = r.y + bob, cw = r.w, ch = r.h;
      if (stack) {
        // 竖屏：横向大行卡（左图标、右标题+一句话），一眼可读、整行可点。
        ctx.save();
        const shade = ctx.createLinearGradient(x, y, x + cw, y);
        shade.addColorStop(0, 'rgba(12,32,45,0.98)');
        shade.addColorStop(0.65, 'rgba(7,20,30,0.98)');
        shade.addColorStop(1, 'rgba(5,14,22,0.98)');
        ctx.fillStyle = 'rgba(0,0,0,0.4)';
        roundRect(ctx, x + 2, y + 4, cw, ch, 14); ctx.fill();
        ctx.fillStyle = shade;
        roundRect(ctx, x, y, cw, ch, 14); ctx.fill();
        ctx.strokeStyle = alpha(accent, 0.5);
        ctx.lineWidth = 1.2;
        roundRect(ctx, x + 0.5, y + 0.5, cw - 1, ch - 1, 14); ctx.stroke();
        const topG = ctx.createLinearGradient(x, 0, x + cw, 0);
        topG.addColorStop(0, alpha(accent, 0));
        topG.addColorStop(0.5, alpha(accent, 0.95));
        topG.addColorStop(1, alpha(accent, 0));
        ctx.fillStyle = topG;
        ctx.fillRect(x + cw * 0.18, y + 1, cw * 0.64, 2);

        const ir = Math.max(26, Math.min(36, ch * 0.27));
        const icx = x + 18 + ir;
        const icy = y + ch / 2;
        const halo = ctx.createRadialGradient(icx, icy, 2, icx, icy, ir * 1.45);
        halo.addColorStop(0, alpha(accent, 0.26));
        halo.addColorStop(1, alpha(accent, 0));
        ctx.fillStyle = halo;
        ctx.beginPath(); ctx.arc(icx, icy, ir * 1.45, 0, TWO_PI); ctx.fill();
        ctx.strokeStyle = alpha(accent, 0.45);
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(icx, icy, ir, 0, TWO_PI); ctx.stroke();
        this.drawCardIcon(ctx, o.id, icx, icy, ir * 0.68, accent, t + i);

        const tx = icx + ir + Math.max(16, cw * 0.045);
        const titleSize = Math.max(19, Math.min(26, ch * 0.175));
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = C.bone;
        ctx.font = `700 ${titleSize.toFixed(1)}px ${FONT.display}`;
        ctx.fillText(o.title, tx, y + ch * 0.36);
        const descSize = Math.max(12, Math.min(15, ch * 0.102));
        ctx.font = `500 ${descSize.toFixed(1)}px ${FONT.body}`;
        ctx.fillStyle = C.boneDim;
        const maxTextW = Math.max(80, x + cw - 28 - tx);
        const lines = wrapText(ctx, o.desc, maxTextW, 2);
        const lh = descSize * 1.38;
        const ly0 = y + ch * 0.66 - ((lines.length - 1) * lh) / 2;
        for (let k = 0; k < lines.length; k++) ctx.fillText(lines[k], tx, ly0 + k * lh);
        // 右侧箭头
        ctx.strokeStyle = alpha(accent, 0.7);
        ctx.lineWidth = 1.6;
        const ax = x + cw - 22, ay = y + ch / 2;
        ctx.beginPath();
        ctx.moveTo(ax - 4, ay - 7); ctx.lineTo(ax + 3, ay); ctx.lineTo(ax - 4, ay + 7);
        ctx.stroke();
        ctx.restore();
        continue;
      }
      // 卡底
      ctx.save();
      const shade = ctx.createLinearGradient(0, y, 0, y + ch);
      shade.addColorStop(0, 'rgba(13,35,49,0.98)');
      shade.addColorStop(0.55, 'rgba(7,20,31,0.98)');
      shade.addColorStop(1, 'rgba(4,12,19,0.98)');
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      roundRect(ctx, x + 3, y + 6, cw, ch, 14); ctx.fill();
      ctx.fillStyle = shade;
      roundRect(ctx, x, y, cw, ch, 14); ctx.fill();
      ctx.strokeStyle = alpha(accent, 0.42);
      ctx.lineWidth = 1.2;
      roundRect(ctx, x + 0.5, y + 0.5, cw - 1, ch - 1, 14); ctx.stroke();
      // 顶部金色起笔
      const topG = ctx.createLinearGradient(x, 0, x + cw, 0);
      topG.addColorStop(0, alpha(accent, 0));
      topG.addColorStop(0.5, alpha(accent, 0.95));
      topG.addColorStop(1, alpha(accent, 0));
      ctx.fillStyle = topG;
      ctx.fillRect(x + cw * 0.18, y + 1, cw * 0.64, 2);

      // 图标
      const ir = compact ? 34 : 54;
      const icx = x + cw / 2, icy = y + (compact ? 66 : 112);
      const halo = ctx.createRadialGradient(icx, icy, 2, icx, icy, ir * 1.45);
      halo.addColorStop(0, alpha(accent, 0.26));
      halo.addColorStop(1, alpha(accent, 0));
      ctx.fillStyle = halo;
      ctx.beginPath(); ctx.arc(icx, icy, ir * 1.45, 0, TWO_PI); ctx.fill();
      ctx.strokeStyle = alpha(accent, 0.45);
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(icx, icy, ir, 0, TWO_PI); ctx.stroke();
      this.drawCardIcon(ctx, o.id, icx, icy, ir * 0.68, accent, t + i);

      // 标题
      const titleSize = compact ? 23 : 30;
      ctx.fillStyle = C.bone;
      ctx.font = `700 ${titleSize}px ${FONT.display}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(o.title, x + cw / 2, y + (compact ? 126 : 212));

      // 一句话说明
      ctx.font = `500 ${compact ? 13 : 16}px ${FONT.body}`;
      ctx.fillStyle = C.boneDim;
      const lines = wrapText(ctx, o.desc, cw - (compact ? 28 : 45), 2);
      const ly0 = y + (compact ? 158 : 266);
      const lh = compact ? 19 : 25;
      for (let k = 0; k < lines.length; k++) {
        ctx.fillText(lines[k], x + cw / 2, ly0 + k * lh);
      }
      // 底部可选指示
      ctx.strokeStyle = alpha(accent, 0.55);
      ctx.lineWidth = 1.2;
      const by = y + ch - (compact ? 18 : 30);
      ctx.beginPath();
      ctx.moveTo(x + cw / 2 - 9, by - 4);
      ctx.lineTo(x + cw / 2, by + 3);
      ctx.lineTo(x + cw / 2 + 9, by - 4);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  drawCardIcon(ctx, id, cx, cy, s, color, t) {
    ctx.save();
    ctx.translate(cx, cy);
    if (id === 'barrage') {
      // 多排金弹 + 双舷弧
      ctx.strokeStyle = alpha(color, 0.55);
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, s * 1.02, -0.7, 0.7); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, s * 1.02, Math.PI - 0.7, Math.PI + 0.7); ctx.stroke();
      for (let row = -1; row <= 1; row++) {
        for (let i = -1; i <= 1; i++) {
          const x = i * s * 0.6, y = row * s * 0.42;
          ctx.fillStyle = alpha(color, 0.26);
          ctx.beginPath(); ctx.arc(x, y, s * 0.22, 0, TWO_PI); ctx.fill();
          ctx.fillStyle = color;
          ctx.beginPath(); ctx.arc(x, y, s * 0.13, 0, TWO_PI); ctx.fill();
          ctx.fillStyle = '#FFF9EC';
          ctx.beginPath(); ctx.arc(x - s * 0.04, y - s * 0.04, s * 0.045, 0, TWO_PI); ctx.fill();
        }
      }
    } else if (id === 'flame') {
      // 火焰
      const flick = Math.sin(t * 5) * s * 0.05;
      const g = ctx.createLinearGradient(0, -s, 0, s);
      g.addColorStop(0, '#FFF0C4');
      g.addColorStop(0.4, '#FFB35F');
      g.addColorStop(1, '#C6472F');
      ctx.fillStyle = alpha('#FF8C42', 0.2);
      ctx.beginPath(); ctx.arc(0, s * 0.22, s * 0.86, 0, TWO_PI); ctx.fill();
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.96 + flick);
      ctx.bezierCurveTo(s * 0.5, -s * 0.36, s * 0.66, s * 0.25, s * 0.34, s * 0.68);
      ctx.bezierCurveTo(0, s * 0.96, -s * 0.55, s * 0.7, -s * 0.4, s * 0.2);
      ctx.bezierCurveTo(-s * 0.32, -s * 0.06, -s * 0.14, -s * 0.18, 0, -s * 0.96 + flick);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#FFF2CE';
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.28 + flick);
      ctx.bezierCurveTo(s * 0.22, s * 0.1, s * 0.2, s * 0.46, 0, s * 0.56);
      ctx.bezierCurveTo(-s * 0.25, s * 0.44, -s * 0.2, s * 0.08, 0, -s * 0.28 + flick);
      ctx.closePath(); ctx.fill();
      // 三发扇形火弹
      for (let i = -1; i <= 1; i++) {
        const a = i * 0.38;
        ctx.strokeStyle = alpha('#FFE6AE', 0.8);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(Math.sin(a) * s * 0.5, s * 0.52);
        ctx.lineTo(Math.sin(a) * s * 1.1, s * 0.52 + Math.cos(a) * s * 0.5);
        ctx.stroke();
      }
    } else {
      // 裂浪重炮：巨弹 + 贯穿箭头
      ctx.strokeStyle = alpha(color, 0.45);
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, s * 0.95, 0, TWO_PI); ctx.stroke();
      ctx.fillStyle = alpha(color, 0.22);
      ctx.beginPath(); ctx.arc(0, 0, s * 0.68, 0, TWO_PI); ctx.fill();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.82);
      ctx.lineTo(s * 0.42, -s * 0.08);
      ctx.lineTo(s * 0.2, -s * 0.08);
      ctx.lineTo(s * 0.2, s * 0.18);
      ctx.lineTo(s * 0.52, s * 0.18);
      ctx.lineTo(0, s * 0.86);
      ctx.lineTo(-s * 0.52, s * 0.18);
      ctx.lineTo(-s * 0.2, s * 0.18);
      ctx.lineTo(-s * 0.2, -s * 0.08);
      ctx.lineTo(-s * 0.42, -s * 0.08);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#FFF6E4';
      ctx.beginPath(); ctx.arc(0, s * 0.05, s * 0.12, 0, TWO_PI); ctx.fill();
    }
    ctx.restore();
  }

  drawResult(ctx, w, h) {
    const r = this.result;
    if (!r) return;
    const compact = h < 500;
    ctx.save();
    ctx.fillStyle = 'rgba(3,9,14,0.78)';
    ctx.fillRect(0, 0, w, h);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = C.brassHi;
    ctx.font = `700 ${compact ? 34 : 54}px ${FONT.display}`;
    ctx.fillText(r.win ? '潮平' : '沉船', w / 2, h * 0.34);
    ctx.strokeStyle = alpha(C.brass, 0.5);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(w / 2 - 110, h * 0.34 + (compact ? 28 : 42));
    ctx.lineTo(w / 2 + 110, h * 0.34 + (compact ? 28 : 42));
    ctx.stroke();
    ctx.fillStyle = C.boneDim;
    ctx.font = `500 ${compact ? 15 : 19}px ${FONT.body}`;
    ctx.fillText(`击沉 ${r.kills} · 升级 ${r.upgrades}`, w / 2, h * 0.34 + (compact ? 54 : 78));
    const b = this.resultButtonRect();
    const pulse = 0.5 + 0.5 * Math.sin(nowMs() / 260);
    ctx.fillStyle = '#0C2231';
    roundRect(ctx, b.x, b.y, b.w, b.h, 12); ctx.fill();
    ctx.strokeStyle = alpha(C.brassHi, 0.7 + pulse * 0.25);
    ctx.lineWidth = 1.5;
    roundRect(ctx, b.x + 0.75, b.y + 0.75, b.w - 1.5, b.h - 1.5, 12); ctx.stroke();
    ctx.fillStyle = C.bone;
    ctx.font = `700 ${compact ? 18 : 22}px ${FONT.display}`;
    ctx.fillText('再来一局', b.x + b.w / 2, b.y + b.h / 2 + 1);
    ctx.restore();
  }
}