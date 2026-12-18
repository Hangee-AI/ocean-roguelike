// 收尾勾 BOSS（§5.3 2:50 深海巨兽上涌 / 附录待补）
// 设计：站桩巨兽三次"破水横扫"（红色扇区预警）逼走位；扫完力竭，贴身才能输出。
// 击杀给大额分数+遗物；没击杀也不影响正常撤离（收尾钩是机会不是门槛）。
import { CONFIG } from './config.js';
import { dangerPath, WARN } from './artstyle.js';

const TWO_PI = Math.PI * 2;

export class Boss {
  constructor(map, rand, type = 'beast') {
    this.map = map;
    this.rand = rand;
    this.type = type;       // 'beast' 深海巨兽 / 'nest' 沉船母巢（路线图 §3 第 2 BOSS）
    this.active = false;
    this.state = 'idle';    // idle → rise → telegraph → sweep → recover … → leave / dead
    this.timer = 0;
    this.x = map.center.x;
    this.y = map.center.y;
    this.angle = 0;
    this.hp = CONFIG.boss.hp;
    this.sweepsLeft = CONFIG.boss.sweeps;
    this.sweepAngle = 0;
    this.sweepHit = false;
    this.pendingShake = 0;
    this.killed = false;
    this.time = 0;
    this.spawnT = 0;        // 上涌进度 0→1（渲染用）
    this.alerted = false;
    this.tentacles = [];    // 触手岩柱（临时地形）
    this.done = false;      // 已死亡/已离场：本局不再自动上涌
    this.enraged = false;   // 二阶段：低血暴怒
    this._hintedRecover = false;
    this.rageFxT = 0;       // 暴怒冲击波余焰（渲染用，不参与判定）
    this.tier = 'high';     // 渲染档位由 game 注入：low 关掉附加光效，保住巨兽剪影
  }

  get bossName() {
    return this.type === 'nest' ? CONFIG.bossNest.name : '深海巨兽';
  }

  get maxHp() {
    return this.type === 'nest' ? CONFIG.bossNest.hp : CONFIG.boss.hp;
  }

  // anchor：上涌位置（安全圈中心；没有风暴则地图中心）
  spawn(anchor) {
    const b = CONFIG.boss;
    this.active = true;
    this.done = false;
    this.state = 'rise';
    this.timer = b.riseTime;
    this.x = anchor.x;
    this.y = anchor.y;
    this.hp = this.maxHp;
    this.sweepsLeft = b.sweeps;
    this.sweepHit = false;
    this.killed = false;
    this.enraged = false;
    this.spawnT = 0;
    this._hintedRecover = false;
    this.rageFxT = 0;
    this._clearTentacles();
    this._spawnTentacles();
    this._summonLeft = 0;
    this._summonT = 0;
    this._say({
      type: 'bossRise',
      x: this.x, y: this.y,
      name: this.bossName, bossType: this.type,
      enraged: false,
    });
    this._say({
      type: 'banner',
      text: this.type === 'nest' ? '沉船母巢上浮 · 残骸与触手成礁' : '深海巨兽上涌 · 触手立起成礁',
      color: '#ff9a82',
    });
  }

  // ── 触手变地形：上涌时在巨兽四周立起触手，作为可碰撞的临时礁石 ──
  _spawnTentacles(n = CONFIG.boss.tentacles) {
    const b = CONFIG.boss;
    for (let i = 0; i < n; i++) {
      let x = this.x, y = this.y, ok = false;
      // 尽量避开已有礁石，找不到空位也照样落下（地形本来就会挤）
      for (let tries = 0; tries < 10 && !ok; tries++) {
        const a = (i / n) * TWO_PI + this.rand() * 0.7;
        const d = b.tentacleRing[0] + this.rand() * (b.tentacleRing[1] - b.tentacleRing[0]);
        x = this.x + Math.cos(a) * d;
        y = this.y + Math.sin(a) * d;
        ok = this.map.rocks.every((r) => {
          const dx = r.x - x, dy = r.y - y;
          const rr = r.r + b.tentacleRadius + 22;
          return dx * dx + dy * dy > rr * rr;
        });
      }
      const t = {
        x, y, r: b.tentacleRadius,
        age: 0, sway: this.rand() * TWO_PI,
        phase: 'rise', life: 0, cds: {}, rock: null,
      };
      // 直接挂进地图礁石表：船体碰撞/弹开逻辑零改动就能生效
      t.rock = { x, y, r: b.tentacleRadius, tentacle: true, sunk: false };
      this.map.rocks.push(t.rock);
      this.tentacles.push(t);
    }
  }

  _removeRock(t) {
    if (!t.rock) return;
    const i = this.map.rocks.indexOf(t.rock);
    if (i >= 0) this.map.rocks.splice(i, 1);
    t.rock = null;
  }

  _sinkTentacles() {
    const b = CONFIG.boss;
    for (const t of this.tentacles) {
      if (t.phase === 'sink') continue;
      t.phase = 'sink';
      t.life = b.tentacleSink;
      // 立即撤掉碰撞体，避免"已经沉了还挡路"的假碰撞
      this._removeRock(t);
    }
  }

  _clearTentacles() {
    for (const t of this.tentacles) this._removeRock(t);
    this.tentacles.length = 0;
  }

  _updateTentacles(dt, ships, events) {
    const b = CONFIG.boss;
    for (const t of this.tentacles) {
      t.age += dt;
      t.sway += dt;
      if (t.phase === 'sink') {
        t.life -= dt;
        if (t.life <= 0) t.dead = true;
        continue;
      }
      for (const s of ships) {
        if (s.wreck || s.hp <= 0) continue;
        const cd = t.cds[s.playerId] || 0;
        if (cd > 0) { t.cds[s.playerId] = cd - dt; continue; }
        const dx = s.x - t.x, dy = s.y - t.y;
        const rr = t.r + s.radius * 1.05;
        if (dx * dx + dy * dy > rr * rr) continue;
        if (s.invincible > 0) continue;
        s.hp -= b.tentacleDamage * CONFIG.ship.dmgTaken;
        t.cds[s.playerId] = b.tentacleHitCd;
        events.push({
          type: 'shipHit', x: s.x, y: s.y, sx: t.x, sy: t.y,
          damage: b.tentacleDamage, source: 'tentacle', playerId: s.playerId,
        });
        this.pendingShake = Math.max(this.pendingShake, 5);
      }
    }
    if (this.tentacles.some((t) => t.dead)) {
      this.tentacles = this.tentacles.filter((t) => !t.dead);
    }
  }

  // 二阶段暴怒：补横扫、缩前摇、再立触手，把"力竭输出窗口"变成真正的风险选择
  _enrage(events) {
    const b = CONFIG.boss;
    this.enraged = true;
    this.rageFxT = 0.9;
    this.sweepsLeft += b.enrageSweeps;
    this._spawnTentacles(b.enrageTentacles);
    if (this.type === 'nest') this._summonLeft = Math.max(this._summonLeft, CONFIG.bossNest.summonMax + 1);
    this.pendingShake = b.shake;
    events.push({ type: 'bossRage', x: this.x, y: this.y, name: this.bossName, bossType: this.type });
    this._say({
      type: 'banner',
      text: this.type === 'nest' ? '母巢暴怒 · 残骸再起，小怪涌出' : '巨兽暴怒 · 横扫更急，触手再起',
      color: '#ff7a5c',
    });
  }

  _say(e) {
    this._events && this._events.push(e);
  }

  update(dt, ships, events, time, anchor) {
    const b = CONFIG.boss;
    this._events = events;
    this.time += dt;
    if (!this.active) {
      // 一局只上涌一次：死过/离场后不再自动触发（否则 170s 后每帧都会重新召唤）
      if (!this.done && time >= b.at) this.spawn(anchor);
      return;
    }
    this.spawnT = Math.min(1, this.spawnT + dt / Math.max(0.01, b.riseTime));
    if (this.rageFxT > 0) this.rageFxT = Math.max(0, this.rageFxT - dt);

    const alive = ships.filter((s) => !s.wreck);
    const target = nearest(ships, this.x, this.y);
    this._updateTentacles(dt, alive, events);

    if (this.state === 'dead') {
      if (!this._fxFreeze) this.timer -= dt;
      if (this.timer <= 0) this.active = false;
      return;
    }

    if (this.state === 'leave') {
      this.timer -= dt;
      if (this.timer <= 0) this.active = false;
      return;
    }

    // 力竭窗口：贴身造成的伤害（越近越高）
    if (this.state === 'recover') {
      // 沉船母巢：力竭期间分批吐小怪（由 game 层负责真正生成，Boss 只发指令）
      if (this.type === 'nest' && this._summonLeft > 0) {
        this._summonT -= dt;
        if (this._summonT <= 0) {
          this._summonLeft--;
          this._summonT = CONFIG.bossNest.summonEvery;
          events.push({
            type: 'bossSummon', x: this.x, y: this.y,
            count: CONFIG.bossNest.summonCount, kind: CONFIG.bossNest.summonKind,
            playerId: 0,
          });
          this.pendingShake = Math.max(this.pendingShake, 4);
        }
      }
      if (!this._hintedRecover) {
        this._hintedRecover = true;
        const N = CONFIG.bossNest;
        this._say({
          type: 'banner',
          text: this.type === 'nest'
            ? `母巢力竭 · 核心暴露（贴近 ${N.coreRadius}px 伤害 ×${N.coreMul}）`
            : '巨兽力竭 · 贴身输出窗口（越近伤害越高）',
          color: '#ffe0a0',
        });
      }
      for (const s of alive) {
        const d = Math.hypot(s.x - this.x, s.y - this.y);
        if (d < b.exhaustedRadius) {
          const core = this.type === 'nest' && d < CONFIG.bossNest.coreRadius ? CONFIG.bossNest.coreMul : 1;
          this.hp -= b.exhaustedDps * dt * (1 - (d / b.exhaustedRadius) * 0.5) * core;
        }
      }
      if (this.hp <= 0) return this._die(events);
      if (!this.enraged && this.hp <= this.maxHp * b.enrageAt) this._enrage(events);
    }

    this.timer -= dt;
    switch (this.state) {
      case 'rise':
        if (this.timer <= 0) this._beginTelegraph(target);
        break;
      case 'telegraph':
        // 前摇期间缓慢转向目标，给玩家"往哪边扫"的可读信息
        if (target) {
          const want = Math.atan2(target.y - this.y, target.x - this.x);
          const turn = b.turnSpeed * (this.enraged ? b.enrageTurnMul : 1);
          this.sweepAngle = lerpAngle(this.sweepAngle, want, Math.min(1, dt * turn));
        }
        if (this.timer <= 0) {
          this.state = 'sweep';
          this.timer = b.strike;
          this.sweepHit = false;
          this.pendingShake = b.shake;
          this._say({ type: 'bossSweep' });
        }
        break;
      case 'sweep': {
        // 命中判定：扇区内且未挨过这一扫
        if (!this.sweepHit) {
          const hit = alive.find((s) => this._inSweep(s));
          if (hit) {
            this.sweepHit = true;
            if (!(hit.invincible > 0)) {
              hit.hp -= b.damage * CONFIG.ship.dmgTaken;
              events.push({ type: 'shipHit', x: hit.x, y: hit.y, sx: this.x, sy: this.y, damage: b.damage, source: 'boss', playerId: hit.playerId });
            }
          }
        }
        if (this.timer <= 0) {
          this.sweepsLeft--;
          // 横扫用完：力竭时间长一些（最后的输出窗口）
          this.state = 'recover';
          this.timer = this.sweepsLeft <= 0 ? b.recover * 1.8 : b.recover;
          // 沉船母巢：力竭窗口会吐小怪（召唤），逼玩家在"输出 Boss"和"清小怪"间取舍
          if (this.type === 'nest') {
            const n = CONFIG.bossNest;
            this._summonLeft = n.summonMax;
            this._summonT = n.summonEvery * 0.5;
          }
        }
        break;
      }
      case 'recover':
        if (this.hp <= 0) return this._die(events);
        if (this.timer <= 0) {
          if (this.sweepsLeft > 0) this._beginTelegraph(target);
          else {
            this.state = 'leave';
            this.timer = 1.4;
            this.done = true;
            this._sinkTentacles();
            this._say({ type: 'banner', text: '巨兽沉回深渊 · 撤离倒计时继续', color: '#8fd6e8' });
          }
        }
        break;
    }
  }

  _beginTelegraph(target) {
    const b = CONFIG.boss;
    this.state = 'telegraph';
    this.timer = this.enraged ? b.enrageTelegraph : b.telegraph;
    if (target) {
      this.sweepAngle = Math.atan2(target.y - this.y, target.x - this.x);
    } else {
      this.sweepAngle = this.angle;
    }
    this.angle = this.sweepAngle;
  }

  _inSweep(s) {
    const b = CONFIG.boss;
    const dx = s.x - this.x, dy = s.y - this.y;
    const d = Math.hypot(dx, dy);
    if (d < b.innerRadius || d > b.sweepRadius) return false;
    const a = Math.atan2(dy, dx);
    return Math.abs(angDiff(a, this.sweepAngle)) <= b.sweepArc;
  }

  _die(events) {
    if (this.state === 'dead') return;
    const b = CONFIG.boss;
    this.hp = 0;
    this.state = 'dead';
    this.timer = 1.6;
    this.killed = true;
    this.done = true;
    this._sinkTentacles();
    this.pendingShake = b.shake;
    events.push({ type: 'bossKill', x: this.x, y: this.y, score: b.score, relics: b.relics });
    events.push({ type: 'banner', text: `斩杀${this.bossName} · 遗物散落海面`, color: '#ffd98e' });
  }

  // 水下巨影（船下方）：上涌时从深处顶起——先见水幕/气泡/涟漪，再见本体
  renderUnder(ctx, cam, sea) {
    if (!this.active) return;
    const t = sea ? sea.time : this.time;
    const px = this.x - cam.x, py = this.y - cam.y;
    const k = this.spawnT;
    const r = 150 * k;
    if (r < 4) return;
    ctx.save();
    ctx.translate(px, py);
    // 体型压迫：靠更大的暗影、上涌水幕与动作给出层级，不再套呼吸光环
    // 水体暗影：随上涌扩大加深，先把"下面有东西"立住
    ctx.globalAlpha = 0.42 * k;
    ctx.fillStyle = '#03101a';
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.55, r * 1.02, Math.sin(t * 0.5) * 0.08, 0, TWO_PI);
    ctx.fill();
    // 上涌水幕：外扩涟漪 + 翻涌水花 + 上升气泡
    this._renderRiseWater(ctx, r, t, k);
    if (this.state === 'dead') {
      // 沉没演出：墨云扩散 + 躯体下沉淡出，1.6 秒内把"巨兽死了"说清楚
      const p = Math.min(1, 1 - Math.max(0, this.timer) / 1.6);
      ctx.globalAlpha = (1 - p) * 0.62;
      ctx.fillStyle = '#041018';
      ctx.beginPath();
      ctx.ellipse(0, 0, r * (1.4 + p * 0.6), r * (0.95 + p * 0.4), 0, 0, TWO_PI);
      ctx.fill();
      ctx.save();
      ctx.translate(0, p * 40);
      ctx.globalAlpha = (1 - p) * 0.8;
      const rr = r * (1 - p * 0.18);
      if (this.type === 'nest') this._renderNestBody(ctx, rr, t);
      else this._renderBeastBody(ctx, rr, t, (1 - p) * 0.85);
      ctx.restore();
    } else {
      // 水下半透明 → 完全出水；出水后轮廓更实
      ctx.globalAlpha = 0.55 + 0.45 * k;
      if (this.type === 'nest') this._renderNestBody(ctx, r, t);
      else this._renderBeastBody(ctx, r, t);
    }
    // 暴怒：躯体四周炸开一圈赤红冲击波（替代通用爆点，避免紫白闪光盖住造型）
    if (this.rageFxT > 0) this._renderRageWave(ctx, r, t);
    ctx.restore();
    this._renderTentacles(ctx, cam, true);
  }

  // 上涌水幕：水面被从下顶开的三圈涟漪、体侧白浪、翻滚气泡
  _renderRiseWater(ctx, r, t, k) {
    const surge = Math.max(0, 1 - k); // 上涌余势：越早越猛
    if (surge <= 0.01) return;
    ctx.save();
    for (let i = 0; i < 3; i++) {
      const p = (k * 1.3 + i * 0.31 + 0.08) % 1;
      ctx.globalAlpha = (1 - p) * (0.1 + 0.14 * surge);
      ctx.strokeStyle = '#cdeff2';
      ctx.lineWidth = 1.2 + (1 - p) * 1.2;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * (0.5 + p * 1.2), r * (0.31 + p * 0.8), 0, 0, TWO_PI);
      ctx.stroke();
    }
    // 翻涌水花：沿体侧向上喷的白浪
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TWO_PI + t * 0.25;
      const lift = (0.55 + 0.45 * Math.sin(i * 2.3 + t * 3.2)) * surge;
      if (lift <= 0.04) continue;
      const d = r * (0.62 + 0.3 * Math.sin(i * 1.7 + t * 1.3));
      ctx.globalAlpha = 0.5 * lift;
      ctx.fillStyle = i % 4 === 0 ? '#ffffff' : '#d8f4f6';
      ctx.beginPath();
      ctx.ellipse(
        Math.cos(a) * d, Math.sin(a) * d * 0.68 - r * 0.24 * lift,
        1.6 + 2.6 * lift, 3.4 + 5.0 * lift, 0, 0, TWO_PI
      );
      ctx.fill();
    }
    // 上升气泡：在水幕里翻滚
    ctx.fillStyle = 'rgba(196,242,246,0.85)';
    for (let i = 0; i < 12; i++) {
      const seed = (i * 53 % 17) / 17;
      const cyc = (t * 0.55 + seed) % 1;
      const a = i * 2.1 + t * 0.4;
      const d = r * (0.7 + seed * 0.8);
      ctx.globalAlpha = (1 - cyc) * 0.38 * k;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * d, Math.sin(a) * d * 0.7 - cyc * r * 0.55, 1.2 + seed * 2.2, 0, TWO_PI);
      ctx.fill();
    }
    ctx.restore();
  }

  // 深海巨兽：纺锤巨躯 + 分叉尾鳍 + 背脊棘 + 冷光双眼（俯视也保留体侧剪影）
  _renderBeastBody(ctx, r, t, rim = 0) {
    const baseA = ctx.globalAlpha;
    ctx.save();
    const breathe = 1 + Math.sin(t * 1.1) * 0.014;
    ctx.scale(breathe, breathe);
    // 分叉尾鳍（左）
    ctx.fillStyle = '#0a2028';
    ctx.strokeStyle = 'rgba(120,200,212,0.3)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-r * 0.62, 0);
    ctx.lineTo(-r * 1.2, -r * 0.46);
    ctx.quadraticCurveTo(-r * 1.0, -r * 0.05, -r * 1.16, 0);
    ctx.quadraticCurveTo(-r * 1.0, r * 0.05, -r * 1.2, r * 0.44);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // 胸鳍（两舷后掠）
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(r * 0.18, s * r * 0.3);
      ctx.quadraticCurveTo(-r * 0.1, s * r * 0.78, -r * 0.5, s * r * 0.6);
      ctx.quadraticCurveTo(-r * 0.3, s * r * 0.36, r * 0.05, s * r * 0.24);
      ctx.closePath();
      ctx.fillStyle = '#0a2129';
      ctx.fill();
    }
    // 主躯干：前圆后收的纺锤
    const g = ctx.createLinearGradient(0, -r * 0.52, 0, r * 0.52);
    g.addColorStop(0, '#1a4c58');
    g.addColorStop(0.5, '#0e2c36');
    g.addColorStop(1, '#071920');
    ctx.beginPath();
    ctx.moveTo(r * 0.95, 0);
    ctx.bezierCurveTo(r * 0.62, -r * 0.44, r * 0.05, -r * 0.52, -r * 0.5, -r * 0.34);
    ctx.quadraticCurveTo(-r * 0.78, -r * 0.2, -r * 0.78, 0);
    ctx.quadraticCurveTo(-r * 0.78, r * 0.2, -r * 0.5, r * 0.34);
    ctx.bezierCurveTo(r * 0.05, r * 0.52, r * 0.62, r * 0.44, r * 0.95, 0);
    ctx.closePath();
    ctx.fillStyle = g;
    ctx.fill();
    // 常驻冷色描边：深色海水里先把巨兽剪影从背景拉出来（护甲/暴怒换暖色）
    ctx.save();
    ctx.globalAlpha = baseA * (this.enraged ? 0.72 : 0.55);
    ctx.strokeStyle = this.enraged ? 'rgba(255,150,110,0.8)' : 'rgba(145,235,255,0.62)';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.restore();
    // 死亡时不再勾冷光边：靠体型下沉和泡沫环表达"巨物沉没"
    // 背脊棘：沿中轴由前向后递减
    ctx.fillStyle = '#08202a';
    for (let i = 0; i < 8; i++) {
      const f = i / 7;
      const x = r * (0.42 - f * 0.92);
      const h = r * (0.16 + 0.2 * Math.sin(f * Math.PI));
      ctx.beginPath();
      ctx.moveTo(x - r * 0.07, -r * 0.32);
      ctx.lineTo(x, -r * 0.32 - h);
      ctx.lineTo(x + r * 0.07, -r * 0.32);
      ctx.closePath();
      ctx.fill();
    }
    // 吻端嘴缝
    ctx.strokeStyle = 'rgba(140,215,225,0.55)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(r * 0.12, r * 0.06);
    ctx.quadraticCurveTo(r * 0.55, r * 0.16, r * 0.9, r * 0.02);
    ctx.stroke();
    // 双眼：深色眼窝 + 一点哑光高光，靠大小和位置给压力，不再发光
    const eye = 0.6 + 0.25 * Math.sin(t * 3);
    for (const sx of [-0.02, 0.2]) {
      ctx.globalAlpha = baseA * (0.55 + eye * 0.25);
      ctx.fillStyle = '#020a0e';
      ctx.beginPath();
      ctx.arc(r * sx, -r * 0.14, r * 0.085, 0, TWO_PI);
      ctx.fill();
      ctx.globalAlpha = baseA * 0.45;
      ctx.fillStyle = 'rgba(180,196,190,0.55)';
      ctx.beginPath();
      ctx.arc(r * sx - r * 0.018, -r * 0.14 - r * 0.018, r * 0.026, 0, TWO_PI);
      ctx.fill();
    }
    ctx.globalAlpha = baseA;
    // 体侧鳞脊：用暗色凸起代替荧光斑点
    ctx.fillStyle = 'rgba(6,26,32,0.85)';
    for (let i = 0; i < 5; i++) {
      const x = r * (0.2 - i * 0.22);
      const y = r * (0.2 + Math.sin(i * 1.9 + t) * 0.04);
      ctx.beginPath();
      ctx.ellipse(x, y, 3.4, 1.8, 0.3, 0, TWO_PI);
      ctx.fill();
    }
    // 轮廓光：出水时把剪影从黑水里拉出来
    ctx.strokeStyle = 'rgba(150,235,245,0.35)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(r * 0.95, 0);
    ctx.bezierCurveTo(r * 0.62, -r * 0.44, r * 0.05, -r * 0.52, -r * 0.5, -r * 0.34);
    ctx.stroke();
    ctx.restore();
  }

  // 沉船母巢：右尖船首、左断尾的残骸 + 肋骨 + 断桅 + 中央孵化核心
  _renderNestBody(ctx, r, t) {
    const baseA = ctx.globalAlpha;
    ctx.save();
    // 断裂船体
    const g = ctx.createLinearGradient(0, -r * 0.55, 0, r * 0.55);
    g.addColorStop(0, '#3a2a1a');
    g.addColorStop(0.55, '#241a12');
    g.addColorStop(1, '#150e08');
    ctx.beginPath();
    ctx.moveTo(r * 1.0, 0);
    ctx.quadraticCurveTo(r * 0.62, -r * 0.5, -r * 0.2, -r * 0.52);
    ctx.lineTo(-r * 0.52, -r * 0.34);
    ctx.lineTo(-r * 0.92, -r * 0.16);
    ctx.lineTo(-r * 0.84, r * 0.2);
    ctx.lineTo(-r * 0.5, r * 0.34);
    ctx.quadraticCurveTo(r * 0.2, r * 0.56, r * 1.0, 0);
    ctx.closePath();
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = 'rgba(200,160,116,0.42)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    // 甲板板缝
    ctx.strokeStyle = 'rgba(120,92,62,0.5)';
    ctx.lineWidth = 1.4;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(-r * 0.55, i * r * 0.13);
      ctx.quadraticCurveTo(r * 0.15, i * r * 0.17, r * 0.8, i * r * 0.06);
      ctx.stroke();
    }
    // 船肋骨
    ctx.strokeStyle = 'rgba(150,112,74,0.72)';
    ctx.lineWidth = 2.4;
    for (let i = -3; i <= 3; i++) {
      const x = i * r * 0.2;
      const top = -r * 0.5 + Math.abs(i) * r * 0.04;
      const bot = r * 0.48 - Math.abs(i) * r * 0.04;
      ctx.beginPath();
      ctx.moveTo(x, top);
      ctx.quadraticCurveTo(x * 1.3, 0, x, bot);
      ctx.stroke();
    }
    // 断桅与残帆
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#3a2a1a';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(r * 0.08, -r * 0.16);
    ctx.lineTo(r * 0.55, -r * 1.0);
    ctx.stroke();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = 'rgba(120,92,62,0.8)';
    ctx.beginPath();
    ctx.moveTo(r * 0.3, -r * 0.62);
    ctx.lineTo(r * 0.8, -r * 0.44);
    ctx.stroke();
    ctx.fillStyle = 'rgba(70,58,44,0.55)';
    ctx.beginPath();
    ctx.moveTo(r * 0.34, -r * 0.6);
    ctx.lineTo(r * 0.74, -r * 0.45);
    ctx.lineTo(r * 0.52, -r * 0.12);
    ctx.closePath();
    ctx.fill();
    // 中央孵化核心：脉动橙光（暖色与冷海对比，远远就能认出母巢）
    const core = 0.55 + 0.45 * Math.sin(t * 2.4);
    ctx.globalAlpha = baseA * (0.3 + core * 0.34);
    ctx.fillStyle = '#ffb060';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.3, 0, TWO_PI);
    ctx.fill();
    ctx.globalAlpha = baseA * 0.85;
    ctx.fillStyle = '#fff0c0';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.1, 0, TWO_PI);
    ctx.fill();
    // 核心裂纹射线
    ctx.globalAlpha = baseA * (0.2 + core * 0.25);
    ctx.strokeStyle = '#ffca7a';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TWO_PI + t * 0.2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * 0.12, Math.sin(a) * r * 0.12);
      ctx.lineTo(Math.cos(a) * r * 0.27, Math.sin(a) * r * 0.27);
      ctx.stroke();
    }
    ctx.globalAlpha = baseA;
    // 力竭期：核心增伤圈，明确告诉玩家"贴近这里打"
    if (this.state === 'recover') {
      ctx.globalAlpha = baseA * (0.35 + 0.25 * Math.sin(t * 5));
      ctx.strokeStyle = '#ffce7a';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([10, 8]);
      ctx.beginPath();
      ctx.arc(0, 0, CONFIG.bossNest.coreRadius, 0, TWO_PI);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = baseA;
    }
    // 漂浮碎木/铁链
    ctx.globalAlpha = baseA * 0.45;
    ctx.strokeStyle = '#8a7a62';
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 5; i++) {
      const a = i * 1.3 + t * 0.3;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * r * 1.12, Math.sin(a) * r * 0.68, r * 0.12, 0, TWO_PI);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 暴怒冲击波：赤红外扩环 + 火星，替代通用紫白爆点
  _renderRageWave(ctx, r, t) {
    const k = this.rageFxT / 0.9; // 1 → 0
    ctx.save();
    ctx.strokeStyle = '#ff7a5c';
    ctx.lineWidth = 3 + (1 - k) * 5;
    ctx.globalAlpha = (1 - k) * 0.75;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * (0.9 + (1 - k) * 1.5), r * (0.62 + (1 - k) * 1.05), 0, 0, TWO_PI);
    ctx.stroke();
    ctx.fillStyle = '#ffb49a';
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TWO_PI + t;
      const d = r * (1.0 + (1 - k) * 0.9);
      ctx.globalAlpha = (1 - k) * 0.6;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * d, Math.sin(a) * d * 0.7, 2 + (1 - k) * 2, 0, TWO_PI);
      ctx.fill();
    }
    ctx.restore();
  }

  // 触手：俯视看是一圈盘起的粗触手（真正挡船的礁石），上涌时从小长到满
  _renderTentacles(ctx, cam, under) {
    const b = CONFIG.boss;
    const nest = this.type === 'nest';
    const t0 = this.time;
    for (const t of this.tentacles) {
      const k = t.phase === 'sink'
        ? Math.max(0, t.life / Math.max(0.01, b.tentacleSink))
        : Math.min(1, 0.35 + t.age * 1.6);
      if (k <= 0.03) continue;
      const px = t.x - cam.x, py = t.y - cam.y;
      ctx.save();
      ctx.translate(px, py);
      const R = t.r * 1.5 * (0.55 + 0.45 * k);
      const turns = 1.55;
      const spin = t.sway * 0.35 + t0 * 0.12;
      if (under) {
        // 主体：螺旋逐段描边，越往外越细（不用逐帧渐变，保帧率）
        ctx.lineCap = 'round';
        const steps = 26;
        for (let i = 0; i < steps; i++) {
          const f0 = i / steps, f1 = (i + 1) / steps;
          const a0 = spin + f0 * turns * TWO_PI;
          const a1 = spin + f1 * turns * TWO_PI;
          const r0 = R * (0.16 + 0.84 * f0);
          const r1 = R * (0.16 + 0.84 * f1);
          ctx.beginPath();
          ctx.moveTo(Math.cos(a0) * r0, Math.sin(a0) * r0);
          ctx.lineTo(Math.cos(a1) * r1, Math.sin(a1) * r1);
          ctx.lineWidth = t.r * (1.0 - 0.62 * f0) * 1.9 * k;
          ctx.strokeStyle = nest
            ? (f0 < 0.45 ? '#1c120a' : '#302114')
            : (f0 < 0.45 ? '#0a2028' : '#123943');
          ctx.stroke();
        }
        // 吸盘：沿触手外侧的浅色斑点
        ctx.globalAlpha = 0.45 + 0.2 * Math.sin(t.sway * 2);
        ctx.fillStyle = nest ? '#b08a5e' : '#86bcc2';
        for (let i = 1; i <= 7; i++) {
          const f = i / 8;
          const a = spin + f * turns * TWO_PI;
          const rr = R * (0.16 + 0.84 * f);
          ctx.beginPath();
          ctx.arc(Math.cos(a) * rr, Math.sin(a) * rr, (3.0 - f * 1.6) * k, 0, TWO_PI);
          ctx.fill();
        }
        // 出水暗影：压住底座，读得出"从水下顶上来"
        ctx.globalAlpha = 0.3 * k;
        ctx.fillStyle = '#02121a';
        ctx.beginPath();
        ctx.ellipse(0, 2, R * 1.22, R * 1.04, 0, 0, TWO_PI);
        ctx.fill();
      } else {
        // 水面层：把触手主体再画一遍（更亮），保证横扫预警扇区盖上来后仍看得见地形
        ctx.lineCap = 'round';
        const steps = 26;
        for (let i = 0; i < steps; i++) {
          const f0 = i / steps, f1 = (i + 1) / steps;
          const a0 = spin + f0 * turns * TWO_PI;
          const a1 = spin + f1 * turns * TWO_PI;
          const r0 = R * (0.16 + 0.84 * f0);
          const r1 = R * (0.16 + 0.84 * f1);
          // 深色描边打底，浅色主体压在中间：在黑水与红色扇区上都读得出轮廓
          ctx.globalAlpha = 0.55 * k;
          ctx.strokeStyle = nest ? '#140d07' : '#05141b';
          ctx.lineWidth = t.r * (1.0 - 0.62 * f0) * 2.2 * k;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a0) * r0, Math.sin(a0) * r0);
          ctx.lineTo(Math.cos(a1) * r1, Math.sin(a1) * r1);
          ctx.stroke();
          ctx.globalAlpha = 0.95 * k;
          ctx.strokeStyle = nest
            ? (f0 < 0.45 ? '#3e2a18' : '#5e4026')
            : (f0 < 0.45 ? '#1d4c56' : '#357079');
          ctx.lineWidth = t.r * (1.0 - 0.62 * f0) * 1.55 * k;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a0) * r0, Math.sin(a0) * r0);
          ctx.lineTo(Math.cos(a1) * r1, Math.sin(a1) * r1);
          ctx.stroke();
        }
        // 吸盘：亮斑让"触手"读出来，而不是一团漩涡
        ctx.fillStyle = nest ? '#e8c8a0' : '#ccedf0';
        for (let i = 1; i <= 7; i++) {
          const f = i / 8;
          const a = spin + f * turns * TWO_PI;
          const rr = R * (0.16 + 0.84 * f);
          ctx.globalAlpha = (0.55 + 0.3 * Math.sin(t.sway * 2 + i)) * k;
          ctx.beginPath();
          ctx.arc(Math.cos(a) * rr, Math.sin(a) * rr, (3.4 - f * 1.5) * k, 0, TWO_PI);
          ctx.fill();
        }
        // 水面泡沫环：告诉玩家"这是实体礁石"
        ctx.globalAlpha = (0.32 + 0.12 * Math.sin(t.sway * 1.7)) * k;
        ctx.strokeStyle = '#d6f2f4';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(0, 0, R * 1.08, R * 0.94, 0, 0, TWO_PI);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // 水面层：横扫预警扇区 + 破水白沫
  renderOver(ctx, cam) {
    if (!this.active) return;
    const b = CONFIG.boss;
    const px = this.x - cam.x, py = this.y - cam.y;
    const t = this.time;
    const k = this.spawnT;
    ctx.save();
    // 上涌出水：水面泡沫环 + 断续浪花，明确"巨兽从水下顶出来"
    if (this.state === 'rise' || k < 0.999) {
      ctx.save();
      ctx.translate(px, py);
      const r = 150 * Math.max(0.25, k);
      ctx.globalAlpha = 0.5 * (1 - k) + 0.18;
      ctx.strokeStyle = '#d6f2f4';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.0, r * 0.7, 0, 0, TWO_PI);
      ctx.stroke();
      ctx.globalAlpha = 0.35 + 0.25 * (1 - k);
      ctx.strokeStyle = '#eefcfd';
      ctx.lineWidth = 4;
      for (let i = 0; i < 6; i++) {
        const a0 = i * 1.05 + t * 0.4;
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.04, a0, a0 + 0.4);
        ctx.stroke();
      }
      ctx.restore();
    }
    if (this.state === 'dead') {
      // 沉没余波：下陷涟漪 + 泡沫，明确"巨物正在沉下去"
      const dp = Math.min(1, 1 - Math.max(0, this.timer) / 1.6);
      ctx.save();
      ctx.translate(px, py);
      // 水面合拢：两圈贴体白沫，明确"巨物正在沉下去"
      ctx.strokeStyle = '#cdeff4';
      for (let i = 0; i < 2; i++) {
        ctx.globalAlpha = (1 - dp) * (0.3 - i * 0.09);
        ctx.lineWidth = 5 - i * 2;
        ctx.beginPath();
        ctx.ellipse(0, 0, 150 * (1 - dp * 0.25) + i * 26, 105 * (1 - dp * 0.25) + i * 18, 0, 0, TWO_PI);
        ctx.stroke();
      }
      for (let i = 0; i < 3; i++) {
        const q = (dp + i * 0.18) % 1;
        ctx.globalAlpha = (1 - q) * (1 - dp);
        ctx.strokeStyle = i ? '#9fe6e0' : '#eafff9';
        ctx.lineWidth = 3.4 * (1 - q) + 0.8;
        ctx.beginPath();
        ctx.ellipse(0, 0, 60 + q * 260, (60 + q * 260) * 0.68, 0, 0, TWO_PI);
        ctx.stroke();
      }
      // 碎屑/泡沫由 vfx.sink 负责；这里只留水面合拢的泡沫环，不再撒光点/金光射线
      ctx.restore();
    }
    if (this.state === 'telegraph') {
      const k = 1 - Math.max(0, this.timer) / b.telegraph;
      const R = b.sweepRadius;
      ctx.translate(px, py);
      // 与 P19-08 统一敌方预警语言：红虚线 + 45° 斜纹 + 呼吸（低画质也不关）
      const sectorPath = () => {
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, R, this.sweepAngle - b.sweepArc, this.sweepAngle + b.sweepArc);
        ctx.closePath();
      };
      dangerPath(ctx, sectorPath, {
        t, phase: 0.5, lw: 2.6, hatchGap: 12, alpha: 0.78 + 0.22 * k,
        bounds: { x: -R, y: -R, w: R * 2, h: R * 2 },
      });
      // 两条边界射线：把"巨兽从哪扫到哪"说清楚
      ctx.strokeStyle = WARN.hatch;
      ctx.lineWidth = 2.5;
      ctx.globalAlpha = 0.55 + 0.35 * k;
      for (const s of [-1, 1]) {
        const a = this.sweepAngle + s * b.sweepArc;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * R, Math.sin(a) * R);
        ctx.stroke();
      }
      // 收缩中的外弧：越贴近外圈越该跑
      ctx.strokeStyle = WARN.hatch;
      ctx.lineWidth = 3;
      ctx.globalAlpha = 0.45 + 0.45 * k;
      ctx.beginPath();
      ctx.arc(0, 0, R * (0.35 + 0.65 * k), this.sweepAngle - b.sweepArc, this.sweepAngle + b.sweepArc);
      ctx.stroke();
      ctx.globalAlpha = 1;
    } else if (this.state === 'sweep') {
      ctx.translate(px, py);
      ctx.globalAlpha = 0.7;
      ctx.strokeStyle = '#e8fbff';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(0, 0, b.sweepRadius * 0.82, this.sweepAngle - b.sweepArc, this.sweepAngle + b.sweepArc);
      ctx.stroke();
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = 26;
      ctx.beginPath();
      ctx.arc(0, 0, b.sweepRadius * 0.74, this.sweepAngle - b.sweepArc * 0.9, this.sweepAngle + b.sweepArc * 0.9);
      ctx.stroke();
    }
    // 力竭：水面冒泡（提示"现在可以打"）
    if (this.state === 'recover') {
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = '#bfeef2';
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * TWO_PI + t * 0.6;
        const rr = 60 + Math.sin(t * 2 + i) * 26;
        ctx.beginPath();
        ctx.arc(px + Math.cos(a) * rr, py + Math.sin(a) * rr * 0.6, 3 + (i % 3), 0, TWO_PI);
        ctx.fill();
      }
    }
    ctx.restore();
    this._renderTentacles(ctx, cam, false);
  }
}

function angDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= TWO_PI;
  while (d < -Math.PI) d += TWO_PI;
  return d;
}
function lerpAngle(a, b, t) {
  return a + angDiff(b, a) * t;
}
function nearest(ships, x, y) {
  let best = null, bd = Infinity;
  for (const s of ships) {
    if (s.wreck) continue;
    const d = (s.x - x) ** 2 + (s.y - y) ** 2;
    if (d < bd) { bd = d; best = s; }
  }
  return best;
}
