// 水下生物层（画在海底合成之后、水面层之前 —— 所以会被水面泡沫/波光盖住，产生"在水下"的错觉）
// 内容：小鱼群影、发光水母、海底气泡、深海巨影（§6.3 纯氛围不攻击）
import { CONFIG } from './config.js';

const TWO_PI = Math.PI * 2;

export class SeaLife {
  constructor(map, rand, seabed) {
    this.map = map;
    this.rand = rand;
    this.seabed = seabed;
    this.time = 0;

    // 小鱼群：中心沿环带巡游，成员散开成团
    this.schools = [];
    for (let i = 0; i < CONFIG.sealife.schools; i++) {
      this.schools.push(this._makeSchool());
    }

    // 水母
    this.jellies = [];
    for (let i = 0; i < CONFIG.sealife.jellyfish; i++) {
      this.jellies.push(this._makeJelly());
    }

    // 海底气泡（从固定海底气孔升起）
    this.vents = [];
    for (let i = 0; i < CONFIG.sealife.bubbles; i++) {
      const a = this.rand() * TWO_PI;
      const r = map.innerR * 0.4 + this.rand() * map.midR * 0.8;
      this.vents.push({
        x: clamp(map.center.x + Math.cos(a) * r, 60, map.width - 60),
        y: clamp(map.center.y + Math.sin(a) * r, 60, map.height - 60),
        phase: this.rand() * 4,
        period: 1.6 + this.rand() * 2.4,
      });
    }
    this.bubbles = [];
    this._obstacles = []; // 回避体复用缓冲：每帧不再新建数组/对象

    // 深海巨影
    this.giant = null;
    this.giantTimer = CONFIG.sealife.giantInterval * (0.35 + this.rand() * 0.4);
  }

  _makeSchool() {
    const m = this.map;
    const a = this.rand() * TWO_PI;
    const r = m.innerR * 1.1 + this.rand() * (m.midR - m.innerR);
    const cx = clamp(m.center.x + Math.cos(a) * r, 80, m.width - 80);
    const cy = clamp(m.center.y + Math.sin(a) * r, 80, m.height - 80);
    const n = CONFIG.sealife.schoolMin + Math.floor(this.rand() * (CONFIG.sealife.schoolMax - CONFIG.sealife.schoolMin));
    const members = [];
    for (let i = 0; i < n; i++) {
      members.push({
        ox: (this.rand() - 0.5) * 46,
        oy: (this.rand() - 0.5) * 46,
        size: 1.6 + this.rand() * 1.8,
        phase: this.rand() * TWO_PI,
      });
    }
    return {
      x: cx, y: cy,
      angle: this.rand() * TWO_PI,
      speed: 22 + this.rand() * 26,
      wander: this.rand() * TWO_PI,
      spin: this.rand() * TWO_PI,
      spinV: (2.0 + this.rand() * 2.2) * (this.rand() < 0.5 ? -1 : 1),
      members,
    };
  }

  _makeJelly() {
    const m = this.map;
    const a = this.rand() * TWO_PI;
    const r = m.innerR * 1.2 + this.rand() * (m.midR - m.innerR * 1.1);
    return {
      x: clamp(m.center.x + Math.cos(a) * r, 100, m.width - 100),
      y: clamp(m.center.y + Math.sin(a) * r, 100, m.height - 100),
      phase: this.rand() * TWO_PI,
      drift: this.rand() * TWO_PI,
      size: 14 + this.rand() * 12,
      alert: 0,
    };
  }

  update(dt, ship) {
    this.time += dt;

    // 氛围鱼群的回避体：礁石 + 沉船（只影响观感鱼群，不参与玩法判定）
    // 缓冲对象复用：不变每帧 new 数组/对象，避免长时间对局产生 GC 抖动
    const obstacles = this._obstacles || (this._obstacles = []);
    let obN = 0;
    for (const r of this.map.rocks) {
      if (r.tentacle) continue; // Boss 临时触手会忽隐忽现，避免鱼群抖动
      let o = obstacles[obN] || (obstacles[obN] = { x: 0, y: 0, r: 0 });
      o.x = r.x; o.y = r.y; o.r = r.r + 30; obN++;
    }
    for (const L of this.map.landmarks || []) {
      if (L.type !== 'wreck') continue;
      let o = obstacles[obN] || (obstacles[obN] = { x: 0, y: 0, r: 0 });
      o.x = L.x; o.y = L.y; o.r = 56 * (L.scale || 1); obN++;
    }
    obstacles.length = obN;

    // 鱼群巡游（远船时绕圈，近船时避开；遇礁石/沉船沿切线绕行）
    for (const s of this.schools) {
      s.wander += (this.rand() - 0.5) * 1.6 * dt;
      const dx = s.x - ship.x, dy = s.y - ship.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < 200 * 200 && d2 > 1) {
        // 躲船
        const d = Math.sqrt(d2);
        s.angle = Math.atan2(dy / d, dx / d);
      } else {
        s.angle = lerpAngle(s.angle, s.wander, Math.min(1, dt * 0.9));
      }

      // 绕礁：用前探点找最近的挡路礁石，转向它的切线方向
      let turnTo = null, turnW = 0;
      const look = 60 + s.speed * 0.8;
      const lx = s.x + Math.cos(s.angle) * look;
      const ly = s.y + Math.sin(s.angle) * look;
      for (const ob of obstacles) {
        const ox = lx - ob.x, oy = ly - ob.y;
        const rr = ob.r + 42;
        const od2 = ox * ox + oy * oy;
        if (od2 > rr * rr) continue;
        const od = Math.sqrt(od2) || 0.001;
        const ux = ox / od, uy = oy / od;
        // 速度在"背离礁石"方向的左/右侧：选近侧切线，绕过去而不是原地掉头
        const cross = Math.cos(s.angle) * uy - Math.sin(s.angle) * ux;
        const side = cross >= 0 ? -1 : 1;
        const tang = Math.atan2(uy, ux) + side * Math.PI / 2;
        const w = 1 - od / rr;
        if (w > turnW) { turnW = w; turnTo = tang; }
      }
      if (turnTo !== null) {
        s.angle = lerpAngle(s.angle, turnTo, Math.min(1, dt * (3 + turnW * 9)));
      }

      s.x += Math.cos(s.angle) * s.speed * dt;
      s.y += Math.sin(s.angle) * s.speed * dt;
      s.spin = (s.spin || 0) + (s.spinV || 2.4) * dt;

      // 硬回避：已经贴到礁石边就推出并沿切线滑走，避免鱼群穿模
      for (const ob of obstacles) {
        const ox = s.x - ob.x, oy = s.y - ob.y;
        const od = Math.hypot(ox, oy);
        if (od > ob.r + 30 || od < 0.001) continue;
        const ux = ox / od, uy = oy / od;
        s.x = ob.x + ux * (ob.r + 30);
        s.y = ob.y + uy * (ob.r + 30);
        const cross = Math.cos(s.angle) * uy - Math.sin(s.angle) * ux;
        const side = cross >= 0 ? -1 : 1;
        s.angle = Math.atan2(uy, ux) + side * Math.PI / 2;
      }

      // 边界回弹
      const m = 80;
      if (s.x < m || s.x > this.map.width - m) { s.wander = Math.PI - s.wander; s.x = clamp(s.x, m, this.map.width - m); }
      if (s.y < m || s.y > this.map.height - m) { s.wander = -s.wander; s.y = clamp(s.y, m, this.map.height - m); }
    }

    // 水母缓慢漂移（船靠近会受惊：加速脉动并往外漂——一眼看出是活物而不是可打的怪）
    for (const j of this.jellies) {
      const sx = ship ? ship.x : -99999, sy = ship ? ship.y : -99999;
      const dx = j.x - sx, dy = j.y - sy;
      const dist = Math.hypot(dx, dy);
      if (dist < 170 && dist > 1) {
        j.alert = 1;
        j.drift = lerpAngle(j.drift, Math.atan2(dy, dx), Math.min(1, dt * 2.4));
      } else if (j.alert > 0) {
        j.alert = Math.max(0, j.alert - dt * 0.6);
      }
      j.drift += (this.rand() - 0.5) * 0.5 * dt;
      const spd = 7 + j.alert * 18;
      j.x += Math.cos(j.drift) * spd * dt;
      j.y += Math.sin(j.drift) * spd * dt;
      j.phase += dt * (1.6 + j.alert * 2.6);
      j.x = clamp(j.x, 80, this.map.width - 80);
      j.y = clamp(j.y, 80, this.map.height - 80);
    }

    // 气泡升起
    for (const v of this.vents) {
      v.phase += dt;
      if (v.phase >= v.period) {
        v.phase = 0;
        this.bubbles.push({ x: v.x + (this.rand() - 0.5) * 14, y: v.y, r: 1.5 + this.rand() * 2.6, life: 3.2, t: 0 });
      }
    }
    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const b = this.bubbles[i];
      b.t += dt;
      b.y -= (10 + b.r * 4) * dt;
      b.x += Math.sin(b.t * 3 + b.r) * 6 * dt;
      if (b.t > b.life) this.bubbles.splice(i, 1);
    }

    // 深海巨影
    if (!this.giant) {
      this.giantTimer -= dt;
      if (this.giantTimer <= 0) {
        // 从深水区一侧横穿
        const fromLeft = this.rand() < 0.5;
        const m = this.map;
        this.giant = {
          x: fromLeft ? m.center.x - m.midR : m.center.x + m.midR,
          y: m.center.y + (this.rand() - 0.5) * m.midR * 1.2,
          vx: (fromLeft ? 1 : -1) * CONFIG.sealife.giantSpeed,
          life: CONFIG.sealife.giantLife,
          t: 0,
          size: 130 + this.rand() * 70,
          shy: 0,
        };
      }
    } else {
      const g = this.giant;
      g.t += dt;
      g.x += g.vx * dt;
      g.y += Math.sin(g.t * 0.8) * 16 * dt;
      // 船贴近时潜深（轮廓变淡）：它躲你，说明它只是路过，不是来打的
      const gd = Math.hypot((ship ? ship.x : -99999) - g.x, (ship ? ship.y : -99999) - g.y);
      g.shy = clamp(1 - gd / 340, 0, 1);
      if (g.t > g.life) {
        this.giant = null;
        this.giantTimer = CONFIG.sealife.giantInterval * (0.7 + this.rand() * 0.6);
      }
    }
  }

  // depthOf(x,y) → 0 浅 1 深；水下生物在浅水更清晰，深水只剩模糊轮廓
  render(ctx, cam, viewW, viewH) {
    const inView = (x, y, pad) =>
      x - cam.x > -pad && x - cam.x < viewW + pad && y - cam.y > -pad && y - cam.y < viewH + pad;

    // 气泡
    for (const b of this.bubbles) {
      if (!inView(b.x, b.y, 20)) continue;
      const px = b.x - cam.x, py = b.y - cam.y;
      const a = Math.min(1, b.t * 2) * (1 - b.t / b.life) * 0.5;
      ctx.strokeStyle = `rgba(196,218,206,${a.toFixed(3)})`;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.arc(px, py, b.r, 0, TWO_PI);
      ctx.stroke();
    }

    // 鱼群影
    for (const s of this.schools) {
      if (!inView(s.x, s.y, 80)) continue;
      const depth = this.seabed.depthAt(s.x, s.y);
      const a = (0.30 * (1 - depth * 0.75) + 0.05).toFixed(3);
      // 鱼群缓慢绕中心打旋（成员偏移随 spin 转动），整群读成活物而非静止贴片
      const spin = s.spin || 0;
      const cs = Math.cos(spin), sn = Math.sin(spin);
      for (const mem of s.members) {
        const ox = mem.ox * cs - mem.oy * sn;
        const oy = mem.ox * sn + mem.oy * cs;
        const px = s.x + ox - cam.x;
        const py = s.y + oy - cam.y + Math.sin(this.time * 2 + mem.phase) * 2;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(s.angle + Math.sin(this.time * 1.4 + mem.phase) * 0.16);
        ctx.globalAlpha = a;
        ctx.fillStyle = '#060e14';
        const sz = mem.size * (0.92 + 0.10 * Math.sin(this.time * 1.8 + mem.phase));
        const wag = Math.sin(this.time * 3.4 + mem.phase) * 0.7;
        // 尾鳍：每条都有，群像不再是叠在一起的条纹团
        ctx.beginPath();
        ctx.moveTo(-sz * 1.35, 0);
        ctx.lineTo(-sz * 2.1, -sz * 0.5 + wag * sz * 0.3);
        ctx.lineTo(-sz * 2.1, sz * 0.5 + wag * sz * 0.3);
        ctx.closePath();
        ctx.fill();
        // 身体
        ctx.beginPath();
        ctx.ellipse(0, 0, sz * 1.7, sz * 0.72, 0, 0, TWO_PI);
        ctx.fill();
        // 背鳍：约一半个体有，群像更有层次
        if (mem.phase > Math.PI) {
          ctx.beginPath();
          ctx.moveTo(-sz * 0.2, -sz * 0.62);
          ctx.lineTo(sz * 0.1, -sz * 0.98);
          ctx.lineTo(sz * 0.35, -sz * 0.58);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }
    }

    // 水母（发光脉动，深海柔光点缀）
    for (const j of this.jellies) {
      if (!inView(j.x, j.y, 60)) continue;
      const depth = this.seabed.depthAt(j.x, j.y);
      const pulse = 0.5 + Math.sin(j.phase) * 0.22;
      const px = j.x - cam.x, py = j.y - cam.y;
      const a = 0.42 * (1 - depth * 0.5);
      const r = j.size * (0.85 + pulse * 0.3);
      const tilt = Math.sin(this.time * 0.5 + j.phase * 0.7) * 0.14;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(tilt);
      // 伞盖辉光
      const g = ctx.createRadialGradient(0, -r * 0.2, 0, 0, 0, r * 2.2);
      g.addColorStop(0, `rgba(143,224,196,${(a * 0.55).toFixed(3)})`);
      g.addColorStop(0.55, `rgba(111,175,152,${(a * 0.22).toFixed(3)})`);
      g.addColorStop(1, 'rgba(48,110,100,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, r * 2.2, 0, TWO_PI);
      ctx.fill();

      // 伞体：半圆顶 + 四段波浪伞缘（水母的软轮廓）
      const bell = ctx.createLinearGradient(0, -r, 0, r * 0.3);
      bell.addColorStop(0, `rgba(214,238,226,${(a * 0.9).toFixed(3)})`);
      bell.addColorStop(0.55, `rgba(143,196,178,${(a * 0.62).toFixed(3)})`);
      bell.addColorStop(1, `rgba(70,140,128,${(a * 0.18).toFixed(3)})`);
      ctx.fillStyle = bell;
      ctx.beginPath();
      ctx.ellipse(0, 0, r, r * (0.8 + pulse * 0.14), 0, Math.PI, TWO_PI);
      for (let k = 0; k < 4; k++) {
        const x1 = r - k * (r / 2);
        const x2 = r - (k + 1) * (r / 2);
        ctx.quadraticCurveTo((x1 + x2) / 2, r * 0.24, x2, 0);
      }
      ctx.closePath();
      ctx.fill();
      // 伞缘亮线
      ctx.strokeStyle = `rgba(214,238,226,${(a * 0.85).toFixed(3)})`;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.98, r * 0.8, 0, Math.PI, TWO_PI);
      ctx.stroke();
      // 内腔/生殖腺：四叶，给伞体一点结构
      ctx.globalAlpha = a * 0.55;
      ctx.fillStyle = 'rgba(232,179,106,0.78)';
      for (let k = 0; k < 4; k++) {
        const ang = Math.PI * 0.25 + k * Math.PI * 0.5;
        ctx.beginPath();
        ctx.ellipse(
          Math.cos(ang) * r * 0.3, -r * 0.32 + Math.sin(ang) * r * 0.14,
          r * 0.16, r * 0.1, ang, 0, TWO_PI
        );
        ctx.fill();
      }
      // 口腕：4 条半透明粗带
      ctx.globalAlpha = a * 0.4;
      ctx.strokeStyle = 'rgba(169,212,193,0.8)';
      ctx.lineWidth = Math.max(1.6, r * 0.11);
      ctx.lineCap = 'round';
      for (let k = 0; k < 4; k++) {
        const ox = (k - 1.5) * r * 0.2;
        ctx.beginPath();
        ctx.moveTo(ox, r * 0.1);
        ctx.quadraticCurveTo(
          ox + Math.sin(this.time * 1.2 + k) * r * 0.2, r * 0.8,
          ox + Math.sin(this.time * 1.1 + k) * r * 0.3, r * 1.35
        );
        ctx.stroke();
      }
      // 触手：细长，末端微光
      ctx.lineWidth = 0.8;
      for (let k = -3; k <= 3; k++) {
        const ox = k * r * 0.24;
        const len = r * (1.5 + ((k + 3) % 3) * 0.22);
        const sway = Math.sin(this.time * 1.6 + k * 0.9 + j.phase) * r * 0.26;
        ctx.globalAlpha = a * 0.55;
        ctx.strokeStyle = 'rgba(168,206,192,0.8)';
        ctx.beginPath();
        ctx.moveTo(ox, r * 0.05);
        ctx.quadraticCurveTo(ox + sway * 0.6, r * 0.9, ox + sway, len);
        ctx.stroke();
        ctx.globalAlpha = a * 0.5 * (0.6 + 0.4 * Math.sin(this.time * 2 + k));
        ctx.fillStyle = '#D8E8DC';
        ctx.beginPath();
        ctx.arc(ox + sway, len, 0.9, 0, TWO_PI);
        ctx.fill();
      }
      // 伞缘发光点
      ctx.globalAlpha = a * (0.4 + 0.3 * pulse);
      ctx.fillStyle = '#EAD9B8';
      for (let k = 0; k < 5; k++) {
        const ang = Math.PI + (k / 4) * Math.PI;
        ctx.beginPath();
        ctx.arc(Math.cos(ang) * r * 0.92, Math.sin(ang) * r * 0.72, 1.2, 0, TWO_PI);
        ctx.fill();
      }
      ctx.restore();
    }

    // 深海巨影（掠过，不攻击，纯氛围）
    if (this.giant) {
      const g = this.giant;
      if (inView(g.x, g.y, g.size)) {
        const fade = Math.min(1, g.t * 0.8) * Math.min(1, (g.life - g.t) * 0.8) * (1 - (g.shy || 0) * 0.55);
        const px = g.x - cam.x, py = g.y - cam.y;
        const dir = g.vx < 0 ? -1 : 1;
        const w = g.size * 1.45;
        const h = g.size * 0.3;
        ctx.save();
        ctx.translate(px, py + Math.sin(g.t * 0.8) * 6);
        ctx.scale(dir, 1);
        // 边缘柔光：让黑影化在水里
        const soft = ctx.createRadialGradient(0, 0, 0, 0, 0, w);
        soft.addColorStop(0, `rgba(1,4,8,${(0.3 * fade).toFixed(3)})`);
        soft.addColorStop(0.62, `rgba(1,4,8,${(0.18 * fade).toFixed(3)})`);
        soft.addColorStop(1, 'rgba(1,4,8,0)');
        ctx.fillStyle = soft;
        ctx.beginPath();
        ctx.ellipse(0, 0, w, h * 1.5, 0, 0, TWO_PI);
        ctx.fill();

        // 躯干：长梭形，钝头细尾
        ctx.fillStyle = `rgba(1,3,6,${(0.55 * fade).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(w * 0.62, 0);
        ctx.quadraticCurveTo(w * 0.44, -h * 1.15, -w * 0.05, -h);
        ctx.quadraticCurveTo(-w * 0.42, -h * 0.7, -w * 0.58, -h * 0.16);
        ctx.lineTo(-w * 0.58, h * 0.16);
        ctx.quadraticCurveTo(-w * 0.42, h * 0.7, -w * 0.05, h);
        ctx.quadraticCurveTo(w * 0.44, h * 1.15, w * 0.62, 0);
        ctx.closePath();
        ctx.fill();

        // 尾鳍：上下两叶，缓慢摆动
        const wag = Math.sin(this.time * 0.9 + g.t) * 0.16;
        ctx.save();
        ctx.translate(-w * 0.58, 0);
        ctx.rotate(wag);
        ctx.fillStyle = `rgba(1,3,6,${(0.5 * fade).toFixed(3)})`;
        // 上叶
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(-w * 0.2, -h * 0.42, -w * 0.48, -h * 1.05);
        ctx.quadraticCurveTo(-w * 0.36, -h * 0.24, -w * 0.14, 0);
        ctx.closePath();
        ctx.fill();
        // 下叶：中间留出 V 形缺口，读成鱼尾而不是第二个身体
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(-w * 0.2, h * 0.42, -w * 0.48, h * 1.05);
        ctx.quadraticCurveTo(-w * 0.36, h * 0.24, -w * 0.14, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        // 胸鳍：两侧大翼，慢慢扇动
        const flap = Math.sin(this.time * 0.7 + g.t) * h * 0.12;
        ctx.fillStyle = `rgba(1,3,6,${(0.46 * fade).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(w * 0.16, -h * 0.55);
        ctx.quadraticCurveTo(-w * 0.06, -h * 2.1 - flap, -w * 0.34, -h * 1.5 - flap);
        ctx.quadraticCurveTo(-w * 0.12, -h * 0.8, w * 0.02, -h * 0.3);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(w * 0.16, h * 0.55);
        ctx.quadraticCurveTo(-w * 0.06, h * 2.1 + flap, -w * 0.34, h * 1.5 + flap);
        ctx.quadraticCurveTo(-w * 0.12, h * 0.8, w * 0.02, h * 0.3);
        ctx.closePath();
        ctx.fill();

        // 背脊隆起
        ctx.fillStyle = `rgba(1,3,6,${(0.42 * fade).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(w * 0.1, -h * 0.95);
        ctx.quadraticCurveTo(-w * 0.02, -h * 1.5, -w * 0.2, -h * 1.02);
        ctx.closePath();
        ctx.fill();

        // 尾部拖散的水纹
        ctx.strokeStyle = `rgba(150,200,205,${(0.16 * fade).toFixed(3)})`;
        ctx.lineWidth = 1.2;
        for (let i = 0; i < 3; i++) {
          ctx.beginPath();
          ctx.moveTo(-w * 0.56, (i - 1) * h * 0.3);
          ctx.quadraticCurveTo(-w * 0.85, (i - 1) * h * 0.6, -w * 1.05, (i - 1) * h * 0.35);
          ctx.stroke();
        }
        ctx.restore();
      }
    }
  }
}

function lerpAngle(a, b, t) {
  let d = b - a;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  return a + d * t;
}
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
