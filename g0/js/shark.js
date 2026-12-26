


import { CONFIG } from './config.js';
import { WARN, dangerDisc } from './artstyle.js';

const TWO_PI = Math.PI * 2;


export class Shark {
  constructor(map, rand) {
    this.map = map;
    this.rand = rand;
    this.state = 'idle';
    this.timer = CONFIG.shark.cooldown * 0.55;
    this.x = 0; this.y = 0;
    this.angle = 0;
    this.trail = [];        
    this.splash = [];       
    this.hitDone = false;
    this.pendingShake = 0;
    this.breachAlpha = 0;
    this.finAlpha = 0;
    this.seed = rand() * 100;
    this.tx = 0; this.ty = 0;   
    this.targetId = null;        
    this._shipX = map.center.x;
    this._shipY = map.center.y;
  }

  _spawn(ship) {
    const cfg = CONFIG.shark;
    this.targetId = ship.playerId;
    const a = this.rand() * TWO_PI;
    const d = cfg.spawnDist[0] + this.rand() * (cfg.spawnDist[1] - cfg.spawnDist[0]);
    this.x = clamp(ship.x + Math.cos(a) * d, 60, this.map.width - 60);
    this.y = clamp(ship.y + Math.sin(a) * d, 60, this.map.height - 60);
    this.angle = Math.atan2(ship.y - this.y, ship.x - this.x);
    this.trail.length = 0;
    this.hitDone = false;
  }

  update(dt, ship, events, stage = 0) {
    const cfg = CONFIG.shark;
    const curve = cfg.curve[Math.min(stage, cfg.curve.length - 1)] || { speed: 1, dmg: 1, cd: 1 };
    this.stage = stage;
    this.timer -= dt;

    
    for (let i = this.trail.length - 1; i >= 0; i--) {
      this.trail[i].t -= dt;
      if (this.trail[i].t <= 0) this.trail.splice(i, 1);
    }
    
    for (let i = this.splash.length - 1; i >= 0; i--) {
      const p = this.splash[i];
      p.t -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.exp(-dt * 2.2);
      p.vy *= Math.exp(-dt * 2.2);
      if (p.t <= 0) this.splash.splice(i, 1);
    }

    switch (this.state) {
      case 'idle':
        if (this.timer <= 0) {
          this._spawn(ship);
          this.state = 'approach';
          this.timer = cfg.approachTime;
        }
        break;

      case 'approach': {
        
        const ta = Math.atan2(ship.y - this.y, ship.x - this.x);
        this.angle = lerpAngle(this.angle, ta, Math.min(1, dt * 2.4));
        this.x += Math.cos(this.angle) * cfg.speedApproach * curve.speed * dt;
        this.y += Math.sin(this.angle) * cfg.speedApproach * curve.speed * dt;
        this._emitTrail(dt, 0.1);
        if (this.timer <= 0) {
          
          this.tx = ship.x;
          this.ty = ship.y;
          this.state = 'charge';
          this.timer = cfg.chargeTime;
        }
        break;
      }

      case 'charge': {
        
        const ta = Math.atan2(this.ty - this.y, this.tx - this.x);
        this.angle = lerpAngle(this.angle, ta, Math.min(1, dt * 6));
        const k = 1 - this.timer / cfg.chargeTime; 
        const sp = (cfg.speedApproach + (cfg.speedCharge - cfg.speedApproach) * k) * curve.speed;
        this.x += Math.cos(this.angle) * sp * dt;
        this.y += Math.sin(this.angle) * sp * dt;
        this._emitTrail(dt, 0.05);
        const nearTarget = Math.hypot(this.tx - this.x, this.ty - this.y) < 26;
        if (this.timer <= 0 || nearTarget) {
          
          this.x = this.tx;
          this.y = this.ty;
          this.state = 'breach';
          this.timer = cfg.breachTime;
          this.pendingShake = cfg.shake;
          this._spawnSplash();
          
          if (!this.hitDone) {
            this.hitDone = true;
            const dx = ship.x - this.x, dy = ship.y - this.y;
            if (dx * dx + dy * dy < cfg.hitRadius * cfg.hitRadius && !(ship.invincible > 0)) {
              const dmg = Math.round(cfg.damage * curve.dmg);
              ship.hp -= dmg * CONFIG.ship.dmgTaken;
              events.push({ type: 'shipHit', x: ship.x, y: ship.y, sx: this.x, sy: this.y, damage: dmg, source: 'shark', playerId: ship.playerId });
            }
            events.push({ type: 'sharkBreach', x: this.x, y: this.y });
          }
        }
        break;
      }

      case 'breach': {
        
        if (this.timer <= 0) {
          this.state = 'dive';
          this.timer = cfg.diveTime;
        }
        break;
      }

      case 'dive': {
        
        this.x += Math.cos(this.angle) * 90 * dt;
        this.y += Math.sin(this.angle) * 90 * dt;
        this._emitTrail(dt, 0.14);
        if (this.timer <= 0) {
          this.state = 'idle';
          this.targetId = null;
          this.timer = cfg.cooldown * curve.cd * (0.8 + this.rand() * 0.5);
        }
        break;
      }
    }

    
    const breachTarget = this.state === 'breach' ? 1 : 0;
    this.breachAlpha += (breachTarget - this.breachAlpha) * Math.min(1, dt * 9);
    const finTarget = (this.state === 'breach' || this.state === 'dive') ? 1 : 0;
    this.finAlpha += (finTarget - this.finAlpha) * Math.min(1, dt * 4);
  }

  _emitTrail(dt, rate) {
    if (this.rand() > rate) return;
    this.trail.push({
      x: this.x + (this.rand() - 0.5) * 20,
      y: this.y + (this.rand() - 0.5) * 20,
      r: 1.4 + this.rand() * 2.6,
      t: 1.6 + this.rand(),
    });
  }

  _spawnSplash() {
    for (let i = 0; i < 26; i++) {
      const a = this.rand() * TWO_PI;
      const sp = 60 + this.rand() * 260;
      this.splash.push({
        x: this.x, y: this.y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp * 0.66,
        r: 1.5 + this.rand() * 3.4,
        t: 0.45 + this.rand() * 0.5,
      });
    }
  }

  
  renderUnder(ctx, cam, sea, images = null) {
    if (this.state === 'idle') return;
    const px = this.x - cam.x, py = this.y - cam.y;
    if (px < -160 || px > cam.viewW + 160 || py < -160 || py > cam.viewH + 160) return;

    const cfg = CONFIG.shark;
    const chargeK = this.state === 'charge' ? 1 - this.timer / cfg.chargeTime : 0;
    let vis = 1 - this.breachAlpha;
    if (this.state === 'dive') vis *= 0.16;        
    else if (this.state === 'approach') vis *= 0.8; 

    ctx.save();
    
    const dist = 74 + chargeK * 26;
    const g = ctx.createRadialGradient(px, py, 0, px, py, dist * 1.7);
    g.addColorStop(0, `rgba(8,22,26,${(0.42 * vis).toFixed(3)})`);
    g.addColorStop(0.55, `rgba(10,28,32,${(0.22 * vis).toFixed(3)})`);
    g.addColorStop(1, 'rgba(10,28,32,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px, py, dist * 1.7, 0, TWO_PI);
    ctx.fill();

    
    ctx.translate(px, py);
    ctx.rotate(this.angle);
    
    ctx.save();
    ctx.globalAlpha = 0.3 * vis;
    ctx.fillStyle = '#02090d';
    ctx.beginPath();
    ctx.ellipse(-4, 0, 62, 15, 0, 0, TWO_PI);
    ctx.fill();
    ctx.globalAlpha = (0.1 + chargeK * 0.18) * vis;
    ctx.strokeStyle = '#9fd2da';
    ctx.lineWidth = 1;
    for (let i = 0; i < 3; i++) {
      const rr = 24 + i * 15;
      ctx.beginPath();
      ctx.ellipse(-48 - i * 9, 0, rr, rr * 0.42, 0, 0, TWO_PI);
      ctx.stroke();
    }
    ctx.restore();

    ctx.globalAlpha = (0.5 * vis).toFixed(3);
    const sprite = images && images.get('shark');
    if (sprite) {
      
      const sw = 116;
      const sh = sw * sprite.height / sprite.width;
      ctx.rotate(Math.sin(sea.time * 7 + this.seed) * 0.035);
      ctx.drawImage(sprite, -sw * 0.58, -sh * 0.5, sw, sh);
    } else {
      ctx.fillStyle = '#04090d';
      
      ctx.beginPath();
      ctx.moveTo(46, 0);
      ctx.bezierCurveTo(30, -17, -14, -19, -44, -5);
      ctx.quadraticCurveTo(-52, 0, -44, 5);
      ctx.bezierCurveTo(-14, 19, 30, 17, 46, 0);
      ctx.closePath();
      ctx.fill();
      
      ctx.beginPath();
      ctx.moveTo(8, 0);
      ctx.lineTo(-4, -17);
      ctx.lineTo(-16, 0);
      ctx.closePath();
      ctx.fill();
      
      const wag = Math.sin(sea.time * 7 + this.seed) * 7;
      ctx.beginPath();
      ctx.moveTo(-44, 0);
      ctx.lineTo(-64, -15 + wag);
      ctx.lineTo(-58, 0);
      ctx.lineTo(-64, 15 + wag);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    
    ctx.save();
    for (const b of this.trail) {
      const bx = b.x - cam.x, by = b.y - cam.y;
      const a = Math.min(1, b.t) * 0.42;
      ctx.strokeStyle = `rgba(190,228,232,${a.toFixed(3)})`;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.arc(bx, by, b.r, 0, TWO_PI);
      ctx.stroke();
    }
    ctx.restore();

    
    if (this.state === 'charge') {
      const txp = this.tx - cam.x, typ = this.ty - cam.y;
      const k = 1 - this.timer / cfg.chargeTime;
      const r = cfg.hitRadius;
      
      dangerDisc(ctx, txp, typ, r, r, { t: sea.time, phase: this.seed || 0, lw: 2.6, hatchGap: 10, alpha: 0.72 + 0.28 * k });
      ctx.save();
      
      ctx.globalAlpha = 0.85;
      ctx.strokeStyle = WARN.hatch;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(txp, typ, r * (1.9 - k * 0.9), -Math.PI / 2, -Math.PI / 2 + TWO_PI * k);
      ctx.stroke();
      ctx.restore();
    }
  }

  
  renderOver(ctx, cam) {
    if (this.state === 'idle') return;
    const px = this.x - cam.x, py = this.y - cam.y;
    if (px < -200 || px > cam.viewW + 200 || py < -200 || py > cam.viewH + 200) return;

    
    ctx.save();
    for (const p of this.splash) {
      const a = Math.max(0, Math.min(1, p.t * 2));
      ctx.fillStyle = `rgba(226,242,244,${(a * 0.85).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(p.x - cam.x, p.y - cam.y, p.r, 0, TWO_PI);
      ctx.fill();
    }
    ctx.restore();

    
    if (this.breachAlpha > 0.02) {
      const k = this.breachAlpha;
      const t = clamp(1 - this.timer / CONFIG.shark.breachTime, 0, 1);
      ctx.save();
      ctx.globalAlpha = k * (1 - t * 0.5);
      
      ctx.strokeStyle = 'rgba(232,246,248,0.9)';
      ctx.lineWidth = 3.4 * (1 - t);
      ctx.beginPath();
      ctx.arc(px, py, 30 + t * 110, 0, TWO_PI);
      ctx.stroke();
      
      ctx.globalAlpha = k * 0.5 * (1 - t);
      ctx.strokeStyle = '#dff5f7';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px, py, 18 + t * 72, 0, TWO_PI);
      ctx.stroke();
      
      const g = ctx.createRadialGradient(px, py, 0, px, py, 58);
      g.addColorStop(0, 'rgba(240,250,252,0.92)');
      g.addColorStop(0.45, 'rgba(190,224,232,0.6)');
      g.addColorStop(1, 'rgba(170,210,220,0)');
      ctx.globalAlpha = k * (1 - t * 0.4);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(px, py, 30 + t * 26, 48 * (1 - t * 0.55), 0, 0, TWO_PI);
      ctx.fill();
      
      ctx.strokeStyle = 'rgba(225,245,248,0.55)';
      ctx.lineWidth = 1.4;
      for (let i = 0; i < 5; i++) {
        const ox = (i - 2) * 13;
        const hgt = 22 + (i % 3) * 10;
        ctx.beginPath();
        ctx.moveTo(px + ox, py - 10);
        ctx.quadraticCurveTo(px + ox + 4, py - 10 - hgt * 0.6, px + ox + (i - 2) * 2, py - 10 - hgt);
        ctx.stroke();
      }
      
      ctx.fillStyle = 'rgba(238,250,252,0.85)';
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * TWO_PI + 0.4;
        const d = 24 + ((i * 37) % 11) * 4 + t * 46;
        const lift = Math.sin(Math.min(1, t * 1.3) * Math.PI) * (18 + (i % 3) * 8);
        ctx.globalAlpha = k * (1 - t) * 0.85;
        ctx.beginPath();
        ctx.arc(px + Math.cos(a) * d, py + Math.sin(a) * d * 0.6 - lift, 1.4 + (i % 2), 0, TWO_PI);
        ctx.fill();
      }
      
      ctx.globalAlpha = k;
      ctx.translate(px, py);
      ctx.rotate(this.angle);
      const out = Math.min(1, t * 7);
      const sink = Math.max(0, (t - 0.72) / 0.28);
      ctx.translate(0, (1 - out) * 30 + sink * 30);
      
      const bodyG = ctx.createLinearGradient(-104, 0, -12, 0);
      bodyG.addColorStop(0, 'rgba(8,16,20,0)');
      bodyG.addColorStop(0.55, 'rgba(9,17,21,0.5)');
      bodyG.addColorStop(1, 'rgba(9,17,21,0.9)');
      ctx.fillStyle = bodyG;
      ctx.beginPath();
      ctx.moveTo(-18, -16);
      ctx.quadraticCurveTo(-60, -15, -104, -3);
      ctx.quadraticCurveTo(-60, 11, -18, 12);
      ctx.closePath();
      ctx.fill();
      
      ctx.fillStyle = 'rgba(9,17,21,0.95)';
      ctx.beginPath();
      ctx.moveTo(-18, -17);
      ctx.quadraticCurveTo(20, -24, 52, -8);
      ctx.lineTo(64, 0);
      ctx.quadraticCurveTo(40, 8, 10, 15);
      ctx.quadraticCurveTo(-12, 13, -18, 5);
      ctx.closePath();
      ctx.fill();
      
      ctx.fillStyle = 'rgba(10,19,23,0.95)';
      ctx.beginPath();
      ctx.moveTo(-40, -12);
      ctx.lineTo(-52, -36);
      ctx.lineTo(-63, -11);
      ctx.closePath();
      ctx.fill();
      
      ctx.strokeStyle = 'rgba(150,215,225,0.4)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-14, -16);
      ctx.quadraticCurveTo(22, -22, 52, -8);
      ctx.stroke();
      
      ctx.fillStyle = 'rgba(11,22,27,0.92)';
      ctx.beginPath();
      ctx.moveTo(2, 10);
      ctx.quadraticCurveTo(-14, 34, -34, 30);
      ctx.quadraticCurveTo(-18, 18, -8, 8);
      ctx.closePath();
      ctx.fill();
      
      ctx.strokeStyle = 'rgba(120,190,200,0.35)';
      ctx.lineWidth = 1.4;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(6 - i * 7, 0, 12, -0.7, 0.5);
        ctx.stroke();
      }
      
      ctx.fillStyle = 'rgba(30,8,10,0.92)';
      ctx.beginPath();
      ctx.moveTo(18, -2);
      ctx.quadraticCurveTo(44, 2, 58, 1);
      ctx.quadraticCurveTo(44, 12, 20, 10);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(242,244,236,0.95)';
      for (let i = 0; i < 4; i++) {
        const x = 24 + i * 8;
        ctx.beginPath();
        ctx.moveTo(x, -2);
        ctx.lineTo(x + 3, 5);
        ctx.lineTo(x + 6, -2);
        ctx.closePath();
        ctx.fill();
      }
      for (let i = 0; i < 3; i++) {
        const x = 34 + i * 8;
        ctx.beginPath();
        ctx.moveTo(x, 10);
        ctx.lineTo(x + 3, 4);
        ctx.lineTo(x + 6, 10);
        ctx.closePath();
        ctx.fill();
      }
      
      ctx.globalAlpha = k * (0.7 + 0.3 * Math.sin(this.seed + t * 24));
      ctx.fillStyle = '#e8fdff';
      ctx.beginPath();
      ctx.arc(22, -10, 2.6, 0, TWO_PI);
      ctx.fill();
      ctx.globalAlpha = k;
      
      ctx.strokeStyle = 'rgba(235,250,252,0.8)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-22, 14);
      ctx.quadraticCurveTo(10, 22, 50, 12);
      ctx.stroke();
      ctx.restore();
    }

    
    if (this.finAlpha > 0.02 && this.state !== 'breach') {
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(this.angle);
      ctx.globalAlpha = this.finAlpha * (this.state === 'dive' ? 1 - this.timer / CONFIG.shark.diveTime : 1);
      const wag = Math.sin(Date.now() * 0.008) * 9;
      
      ctx.strokeStyle = 'rgba(210,240,244,0.45)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-14, 0);
      ctx.lineTo(-52, -13);
      ctx.moveTo(-14, 0);
      ctx.lineTo(-52, 13);
      ctx.stroke();
      
      ctx.fillStyle = '#0a1116';
      ctx.beginPath();
      ctx.moveTo(2, 0);
      ctx.lineTo(-10, -26 + wag * 0.3);
      ctx.lineTo(-22, 0);
      ctx.closePath();
      ctx.fill();
      
      ctx.strokeStyle = 'rgba(180,225,232,0.55)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(1, -1);
      ctx.lineTo(-10, -24 + wag * 0.3);
      ctx.stroke();
      
      ctx.strokeStyle = 'rgba(228,242,244,0.35)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(-6, 0, 26, 6, 0, 0, TWO_PI);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(228,242,244,0.75)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(14, -2);
      ctx.quadraticCurveTo(-4, -8, -26, -1);
      ctx.stroke();
      ctx.restore();
    }
  }

  
  setShipRef(ship) {
    this._shipX = ship.x;
    this._shipY = ship.y;
  }
}

function lerpAngle(a, b, t) {
  let d = b - a;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  return a + d * t;
}
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
