

import { CONFIG } from './config.js';
import { ART, WEAPON_ART, hexA as shipHexA, inkStroke } from './artstyle.js';
import { p24EvolutionForPlayer } from './p24art.js';


const _SIL_CACHE = new WeakMap();

// 船型惯性/起停手感表：只调响应曲线（加速度/摩擦/回正/转向惯性），不改极速与玩法数值。
const SHIP_FEEL = {
  sail:            { id: 'sail',            accel: 1.00, stop: 1.00, reverse: 1.00, turn: 1.00, reverseTurn: 1.00 },
  ram:             { id: 'ram',             accel: 0.92, stop: 0.86, reverse: 0.90, turn: 0.90, reverseTurn: 1.00 },
  lantern:         { id: 'lantern',         accel: 1.00, stop: 1.06, reverse: 1.04, turn: 1.00, reverseTurn: 1.05 },
  ship_icebreaker: { id: 'ship_icebreaker', accel: 1.04, stop: 0.82, reverse: 0.88, turn: 0.86, reverseTurn: 1.08 },
  ship_fisher:     { id: 'ship_fisher',     accel: 1.12, stop: 1.24, reverse: 1.18, turn: 1.16, reverseTurn: 1.18 },
};
export const SHIP_FEEL_TABLE = SHIP_FEEL;
function _silCanvas(img, color) {
  if (!img) return null;
  let byColor = _SIL_CACHE.get(img);
  if (!byColor) { byColor = new Map(); _SIL_CACHE.set(img, byColor); }
  if (byColor.has(color)) return byColor.get(color);
  const nw = img.naturalWidth || img.width, nh = img.naturalHeight || img.height;
  if (!nw || !nh) return null;
  let c = null;
  try { if (globalThis.tt && tt.createCanvas) c = tt.createCanvas(); } catch (e) {  }
  if (!c && typeof document !== 'undefined') c = document.createElement('canvas');
  if (!c) return null;
  c.width = nw; c.height = nh;
  const g = c.getContext('2d');
  g.drawImage(img, 0, 0);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = color;
  g.fillRect(0, 0, nw, nh);
  byColor.set(color, c);
  return c;
}


function lampTicks(ctx, x, y, r, color = ART.amberLight, alpha = 0.62, lw = 1.5) {
  if (!(r > 0) || !(alpha > 0)) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.lineWidth = lw;
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + 0.38;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5);
    ctx.lineTo(x + Math.cos(a) * r * 1.55, y + Math.sin(a) * r * 1.55);
    ctx.stroke();
  }
  ctx.restore();
}

export class Ship {
  constructor(x, y) {
    const c = CONFIG.ship;
    this.x = x; this.y = y;
    this.vx = 0; this.vy = 0;
    this.angle = -Math.PI / 2;
    this.turnVel = 0;            
    this.bank = 0;               
    this.roll = 0;               
    this.heave = 0;              
    this.maxHp = c.hp;          
    this.hp = this.maxHp;
    
    const g = c.growth;
    this.stage = 1;
    this.stageScale = g ? g.stages[0].scale : 1;
    this.stageFlash = 0;        
    this.skinId = 0;            
    
    this.masteryLevel = 1;
    this.masteryFlags = {};
    this.masteryPaint = null;
    this.masteryPart = '';
    this.masteryTitle = '';
    this.shipType = 'sail';     
    this.shipId = 'sail';       
    this.artHullId = 'shipMainHull';
    this.shipRule = '';         
    this.ruleCfg = {};
    this.metaSpeed = 0;         
    this.attrSpeed = 0;         
    this.attrTurn = 0;          
    this.cdMul = 1;             
    this.rangeMul = 1;          
    this.radius = g ? g.stages[0].radius : c.radius;
    this.wakeTimer = 0;
    this.speedNorm = 0;
    this.wavePush = { x: 0, y: 0 };
    this.riding = false;        
    this.invincible = 0;        
    this.poison = 0;            
    this.poisonDps = 0;
    this.shock = 0;             
    this.current = { x: 0, y: 0, k: 0 }; 
    
    this.jumpCharge = 0;
    this.airborne = 0;
    this.airLift = 0;
    this.jumpCd = 0;
    this.landed = null;         
    
    this.ramming = 0;
    this.ramAngle = 0;
    
    this.dashT = 0;
    this.dashSpeed = 0;
    this.dashAngle = 0;
    
    this.recoil = 0;
    this._recoilAt = -9;
    this.lean = 0;
    this._prevSpd = 0;
    this.hurt = 0; 
    
    this.hitShake = 0;
    this.hitDir = 0;
    this._lastHp = this.hp;
    this._feelId = null;
    this._feel = SHIP_FEEL.sail;
    this._grad = { gx: 0, gy: 0 };
    this._cur = { x: 0, y: 0, k: 0 };
  }

  _shipFeel() {
    const id = this.shipId || this.shipType || 'sail';
    if (this._feelId !== id) {
      this._feelId = id;
      this._feel = SHIP_FEEL[id] || SHIP_FEEL[this.shipType] || SHIP_FEEL.sail;
      this.feelId = this._feel.id;
    }
    return this._feel;
  }

  
  _shipKind() {
    const id = this.shipId || '';
    if (id === 'ship_icebreaker') return 'icebreaker';
    if (id === 'ship_fisher') return 'fisher';
    return this.shipType || 'sail';
  }

  
  setStage(stage, opts = {}) {
    const g = CONFIG.ship.growth;
    if (!g) return false;
    const s = Math.max(1, Math.min(g.maxStage, stage | 0));
    if (s === this.stage) return false;
    this.stage = s;
    const cfg = g.stages[s - 1];
    this.stageScale = cfg.scale;
    this.radius = cfg.radius;
    if (!opts.silent) this.stageFlash = 1;
    return true;
  }

  update(dt, input, sea, map, speedMul = 1) {
    const c = CONFIG.ship;
    const jump = CONFIG.sea.jump;
    if (this.invincible > 0) this.invincible = Math.max(0, this.invincible - dt);
    if (this.jumpCd > 0) this.jumpCd = Math.max(0, this.jumpCd - dt);
    if (this.dashT > 0) this.dashT = Math.max(0, this.dashT - dt);
    
    if (this.recoil > 0) this.recoil = Math.max(0, this.recoil - dt * 4.5);
    if (this.hurt > 0) this.hurt = Math.max(0, this.hurt - dt * 5);
    
    if (this.hitShake > 0) this.hitShake = Math.max(0, this.hitShake - dt * 5.5);
    
    if (this.stageFlash > 0) this.stageFlash = Math.max(0, this.stageFlash - dt * 0.85);
    
    if (this._lastHp - this.hp > 1.2) this.hurt = 1;
    this._lastHp = this.hp;
    
    if (this.poison > 0) {
      this.poison = Math.max(0, this.poison - dt);
      this.hp -= this.poisonDps * dt * c.dmgTaken;
      if (this.hp <= 0) this._killedByPoison = true;
    }
    
    if (this.hp > 0) this.hp = Math.min(this.maxHp, this.hp + c.regen * dt);
    if (this.shock > 0) this.shock = Math.max(0, this.shock - dt);
    
    if (this.airborne > 0) {
      this.airborne = Math.max(0, this.airborne - dt);
      const k = 1 - this.airborne / jump.airTime;
      this.airLift = Math.sin(Math.min(1, k) * Math.PI) * jump.height;
      this.invincible = Math.max(this.invincible, this.airborne);
      if (this.airborne <= 0) {
        this.airLift = 0;
        this.landed = { x: this.x, y: this.y };
      }
    }
    const airK = this.airborne > 0 ? 0.35 : 1;
    
    this.gust = sea && typeof sea.gust === 'number' ? sea.gust : 0;

    
    if (this.ramming > 0) {
      this.ramming = Math.max(0, this.ramming - dt);
      const ch = CONFIG.weapons.charge;
      this.vx += Math.cos(this.ramAngle) * ch.accel * dt;
      this.vy += Math.sin(this.ramAngle) * ch.accel * dt;
    }

    const feel = this._shipFeel();
    const inputActive = !!(input.active && input.mag > 0);
    let reversing = false;
    if (inputActive) {
      const dotV = this.vx * input.dx + this.vy * input.dy;
      reversing = dotV < -6;
      const accelMul = feel.accel * (reversing ? 1 + (feel.reverse - 1) * 0.5 : 1);
      this.vx += input.dx * input.mag * c.accel * accelMul * speedMul * airK * dt;
      this.vy += input.dy * input.mag * c.accel * accelMul * speedMul * airK * dt;
    }

    
    const grad = sea.gradientAt(this.x, this.y, undefined, this._grad);
    const push = CONFIG.sea.pushForce;
    this.vx += -grad.gx * push * dt;
    this.vy += -grad.gy * push * dt;
    this.wavePush.x = -grad.gx * push;
    this.wavePush.y = -grad.gy * push;

    
    const cur = sea.currentAt ? sea.currentAt(this.x, this.y, this._cur) : null;
    if (cur) {
      this.vx += cur.x * dt;
      this.vy += cur.y * dt;
      this.current = cur;
    }

    
    for (let vi = 0; vi < 2; vi++) {
      const v = vi === 0 ? map.vortex : map.liveVortex;
      if (!v) continue;
      const vx = v.x - this.x, vy = v.y - this.y;
      const vd = Math.sqrt(vx * vx + vy * vy);
      const vr = v.r * (v.grow === undefined ? 1 : v.grow);
      if (vd < vr && vd > 1) {
        const k = (1 - vd / vr) * CONFIG.run.vortexPull * dt;
        this.vx += (vx / vd) * k;
        this.vy += (vy / vd) * k;
      }
    }

    const dragMul = inputActive ? (reversing ? feel.reverse : 1) : feel.stop;
    const dragK = Math.exp(-c.drag * dragMul * dt);
    this.vx *= dragK;
    this.vy *= dragK;
    
    if (reversing && inputActive && feel.reverse > 1) {
      const along = this.vx * input.dx + this.vy * input.dy;
      const px = this.vx - input.dx * along, py = this.vy - input.dy * along;
      const latK = Math.exp(-(feel.reverse - 1) * c.drag * 1.6 * dt);
      this.vx = input.dx * along + px * latK;
      this.vy = input.dy * along + py * latK;
    }

    if (this.dashT > 0) {
      this.vx = Math.cos(this.dashAngle) * this.dashSpeed;
      this.vy = Math.sin(this.dashAngle) * this.dashSpeed;
    }

    
    const speed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
    const gradMag = Math.sqrt(grad.gx * grad.gx + grad.gy * grad.gy);
    const align = speed > 1 && gradMag > 1e-5
      ? (this.vx * -grad.gx + this.vy * -grad.gy) / (speed * gradMag)
      : 0;
    this.riding = align > 0.35 && sea.heightAt(this.x, this.y) > 0.08;
    let maxSpeed = c.maxSpeed * speedMul * (this.p25SpeedMul || 1) * (1 + (this.sailBonus || 0) + (this.metaSpeed || 0) + (this.attrSpeed || 0));
    if (this.dashT > 0) maxSpeed = Math.max(maxSpeed, this.dashSpeed);
    if (this.riding) {
      maxSpeed *= 1 + CONFIG.sea.rideBoost;
    }
    
    const fog = CONFIG.fog;
    this.inFog = this.x < fog.width || this.x > map.width - fog.width
      || this.y < fog.width || this.y > map.height - fog.width;
    if (this.inFog) maxSpeed *= (1 - (1 - fog.slow) * (this.p25FogMul || 1));
    if (this.shock > 0) maxSpeed *= 0.72;  
    if (this.ramming > 0) maxSpeed *= CONFIG.weapons.charge.speedMul;
    if (speed > maxSpeed) {
      const k = maxSpeed / speed;
      this.vx *= k; this.vy *= k;
    }

    
    const jumpOk = align > 0.35 && speed > maxSpeed * jump.speedMin;
    if (this.airborne <= 0 && this.jumpCd <= 0 && jumpOk) {
      this.jumpCharge = Math.min(1, this.jumpCharge + dt / jump.chargeTime);
      if (this.jumpCharge >= 1) {
        this.jumpCharge = 0;
        this.airborne = jump.airTime;
        this.jumpCd = jump.cooldown;
        this.invincible = Math.max(this.invincible, jump.airTime);
      }
    } else {
      this.jumpCharge = Math.max(0, this.jumpCharge - dt * jump.decay);
    }

    this.x += this.vx * dt;
    this.y += this.vy * dt;

    
    let shallow = false;
    for (const rock of map.rocks) {
      if (rock.sunk) {
        
        const sx = this.x - rock.x, sy = this.y - rock.y;
        const sr = rock.r * 1.5;
        if (sx * sx + sy * sy < sr * sr) shallow = true;
        continue;
      }
      const dx = this.x - rock.x, dy = this.y - rock.y;
      const rr = rock.r + this.radius * 0.8;
      const d2 = dx * dx + dy * dy;
      if (d2 < rr * rr && d2 > 0.0001) {
        const d = Math.sqrt(d2);
        const nx = dx / d, ny = dy / d;
        this.x = rock.x + nx * rr;
        this.y = rock.y + ny * rr;
        const vn = this.vx * nx + this.vy * ny;
        if (vn < 0) { this.vx -= vn * nx * 1.6; this.vy -= vn * ny * 1.6; }
      }
    }
    if (shallow) {
      const k = Math.exp(-CONFIG.run.shallowDrag * dt);
      this.vx *= k;
      this.vy *= k;
    }

    
    const m = 40;
    if (this.x < m) { this.x = m; this.vx = Math.abs(this.vx) * 0.5; }
    if (this.x > CONFIG.world.width - m) { this.x = CONFIG.world.width - m; this.vx = -Math.abs(this.vx) * 0.5; }
    if (this.y < m) { this.y = m; this.vy = Math.abs(this.vy) * 0.5; }
    if (this.y > CONFIG.world.height - m) { this.y = CONFIG.world.height - m; this.vy = -Math.abs(this.vy) * 0.5; }

    
    
    const spd = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
    this.speedNorm = Math.min(1, spd / c.maxSpeed);
    
    const dvDt = (spd - this._prevSpd) / Math.max(dt, 1e-3);
    this._prevSpd = spd;
    const leanT = clamp(dvDt / 1400, -0.7, 0.7);
    this.lean += (leanT - this.lean) * Math.min(1, dt * 6);
    const steer = input.active && input.mag > 0.04;
    if (steer || spd > 12) {
      const target = steer ? Math.atan2(input.dy, input.dx) : Math.atan2(this.vy, this.vx);
      let diff = target - this.angle;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      const turnMax = (c.turnMax || 18) * (1 + (this.attrTurn || 0)) * (this.p25TurnMul || 1);
      const desired = clamp(diff * (c.turnGain || 30), -turnMax, turnMax);
      const turnK = feel.turn * (reversing ? feel.reverseTurn : 1);
      const k = 1 - Math.exp(-(c.turnInertia || 30) * turnK * (this.shock > 0 ? 0.7 : 1) * dt);
      this.turnVel += (desired - this.turnVel) * k;
      this.angle += this.turnVel * dt;
      
      const bankT = clamp(this.turnVel * (c.bankK || 0.009), -c.bankMax, c.bankMax);
      this.bank += (bankT - this.bank) * Math.min(1, dt * 8);
    } else {
      
      this.turnVel *= Math.exp(-dt * 9);
      this.bank *= Math.exp(-dt * 4);
    }
    
    if (this.airborne <= 0 && spd > 36) {
      const turnK = Math.min(1, Math.abs(this.turnVel) / ((c.turnMax || 9) * (1 + (this.attrTurn || 0))));
      if (turnK > 0.2) {
        const brake = Math.exp(-dt * (c.turnBrake || 0.5) * turnK);
        this.vx *= brake;
        this.vy *= brake;
      }
    }

    
    const rx = Math.cos(this.angle + Math.PI / 2), ry = Math.sin(this.angle + Math.PI / 2);
    const latGrad = grad.gx * rx + grad.gy * ry;
    const rollTarget = clamp(-latGrad * c.rollWaveK, -c.rollMax, c.rollMax) + this.bank;
    this.roll += (rollTarget - this.roll) * Math.min(1, dt * 5);
    this.heave = sea.heightAt(this.x, this.y) * 4;
  }

  render(ctx, cam, time = 0, images = null, rig = null) {
    const c = CONFIG.ship;
    const stage = this.stage || 1;
    const kind = this._shipKind();
    const sscale = this.stageScale || 1;
    const air = this.airLift || 0; 
    let px = this.x - cam.x, py = this.y - cam.y + this.heave;
    
    if (this.hitShake > 0) {
      const sway = Math.sin(this.hitShake * Math.PI * 3) * 4.2 * this.hitShake;
      px += Math.cos((this.hitDir || 0) + Math.PI / 2) * sway;
      py += Math.sin((this.hitDir || 0) + Math.PI / 2) * sway;
    }
    // 局内船统一使用与船坞一致的俯视贴图（船头朝上，不叠侧视全身图）
    const topShip = images && this.artShip !== false && images.get(`p27ShipTop_${kind}`);
    if (topShip && topShip.width) {
      const L = c.hullLength;
      // 美术展示比例与碰撞成长脱钩：1 阶也保持可辨认的大船体型，2/3 阶再递增
      const vscale = 0.92 + 0.10 * (Math.max(1, stage | 0) - 1);
      ctx.save();
      ctx.translate(px + 3, py + 6);
      ctx.rotate(this.angle + Math.PI / 2);
      ctx.scale(vscale, vscale);
      ctx.globalAlpha = air > 0 ? 0.2 : 0.35;
      ctx.fillStyle = 'rgba(2,6,10,0.9)';
      ctx.beginPath();
      ctx.ellipse(0, 0, (c.hullWidth / 2) * 0.95, (L / 2) * 0.92, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.save();
      ctx.translate(px, py - air);
      ctx.rotate(this.angle + Math.PI / 2);
      ctx.scale(vscale, vscale);
      ctx.globalAlpha = this.cloaked ? 0.55 : 1;
      if (this.invincible > 0) ctx.globalAlpha *= 0.72 + 0.28 * Math.abs(Math.sin(time * 18));
      const sz = L * 1.62;
      // 船底暖光 + 冷色浪光，暗海里先把船型托出来
      const glow = ctx.createRadialGradient(0, 0, sz * 0.08, 0, 0, sz * 0.62);
      glow.addColorStop(0, 'rgba(255,186,104,0.24)');
      glow.addColorStop(0.46, 'rgba(74,176,188,0.15)');
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.ellipse(0, 0, sz * 0.46, sz * 0.58, 0, 0, Math.PI * 2); ctx.fill();
      ctx.drawImage(topShip, -sz / 2, -sz / 2, sz, sz);
      // 船首破浪白沫：让船头朝向一眼可辨
      ctx.save();
      ctx.globalAlpha *= 0.72;
      ctx.strokeStyle = 'rgba(214,242,248,0.82)';
      ctx.lineCap = 'round';
      for (const s of [-1, 1]) {
        ctx.lineWidth = 2.1;
        ctx.beginPath();
        ctx.moveTo(s * sz * 0.055, -sz * 0.43);
        ctx.quadraticCurveTo(s * sz * 0.16, -sz * 0.35, s * sz * 0.2, -sz * 0.2);
        ctx.stroke();
        ctx.lineWidth = 1.2;
        ctx.globalAlpha *= 0.55;
        ctx.beginPath();
        ctx.moveTo(s * sz * 0.09, -sz * 0.4);
        ctx.quadraticCurveTo(s * sz * 0.22, -sz * 0.31, s * sz * 0.25, -sz * 0.15);
        ctx.stroke();
        ctx.globalAlpha = this.cloaked ? 0.4 : 0.72;
      }
      ctx.restore();
      if (this.hurt > 0) {
        ctx.globalAlpha = 0.28 * this.hurt;
        ctx.fillStyle = 'rgba(255,90,60,0.9)';
        ctx.beginPath();
        ctx.ellipse(0, 0, sz * 0.17, sz * 0.36, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      return;
    }
    const L = c.hullLength, W = c.hullWidth;
    const hl = L / 2, hw = W / 2;
    
    const hpK = clamp((this.hp || 0) / (this.maxHp || 1), 0, 1);

    
    
    let kick = this.recoil || 0;
    const cannon = rig && rig.cannon;
    if (cannon && cannon.flashes && cannon.flashes.length) {
      let newest = 0;
      for (let i = 0; i < cannon.flashes.length; i++) {
        if (cannon.flashes[i].t > newest) newest = cannon.flashes[i].t;
      }
      const mt = CONFIG.cannon.muzzleFlashTime || 0.08;
      if (newest >= mt - 1e-4 && time - this._recoilAt > 0.05) {
        kick = 1;
        this.recoil = 1;
        this._recoilAt = time;
      }
    }
    const kickK = kick * kick;

    
    
    
    const artHullId = this.artHullId || (this.shipType === 'ram' ? 'shipRamHull'
      : this.shipType === 'lantern' ? 'shipLanternHull' : 'shipMainHull');
    const artHullSrc = this.artShip !== false && images ? images.get(artHullId) : null;
    const AH = artHullSrc ? L * 1.18 : L;
    const AW = artHullSrc
      ? AH * ((artHullSrc.naturalWidth || artHullSrc.width) / (artHullSrc.naturalHeight || artHullSrc.height))
      : W;

    
    ctx.save();
    ctx.translate(px + 3, py + 6);
    ctx.rotate(this.angle + Math.PI / 2);
    if (sscale !== 1) ctx.scale(sscale, sscale);
    ctx.globalAlpha = air > 0 ? 0.2 : 0.35;
    if (air > 0) ctx.scale(1 + air * 0.006, 1 + air * 0.006);
    ctx.fillStyle = 'rgba(2,6,10,0.9)';
    ctx.beginPath();
    ctx.ellipse(0, 0, hw * 0.95, hl * 0.92, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(px, py - air);
    ctx.rotate(this.angle + Math.PI / 2);
    if (sscale !== 1) ctx.scale(sscale, sscale); 
    
    ctx.translate(0, (kickK * 14 + this.lean * 9) * (air > 0 ? 0.3 : 1));
    ctx.scale(1, 1 + this.speedNorm * 0.018 - kickK * 0.06);
    
    const idleRoll = (1 - this.speedNorm) * 0.012 * Math.sin(time * 1.15 + this.x * 0.004);
    
    const list = hpK < 0.18 ? (0.18 - hpK) / 0.18 * 0.055 : 0;
    const rollDraw = this.roll + idleRoll + list + kickK * 0.03;
    ctx.transform(1, rollDraw, rollDraw * 0.25, 1, 0, 0); 

    
    const wakeK = this.speedNorm || 0;
    const turnK = Math.min(1, Math.abs(this.turnVel) / (c.turnMax || 18)); 
    if (wakeK > 0.18) {
      ctx.save();
      ctx.strokeStyle = '#d8f0f1';
      ctx.lineWidth = 0.8 + wakeK * 1.2;
      const len = 14 + wakeK * 34;
      const outer = this.turnVel > 0 ? 1 : -1;
      for (const s of [-1, 1]) {
        
        ctx.globalAlpha = 0.07 + wakeK * 0.15 + (s === outer ? turnK * 0.12 : 0);
        ctx.beginPath();
        ctx.moveTo(s * hw * 0.78, hl * 0.72);
        ctx.quadraticCurveTo(s * hw * (1.25 + wakeK * 0.35), hl * 0.72 + len * 0.55,
          s * hw * (1.75 + wakeK * 0.55), hl * 0.72 + len);
        ctx.stroke();
      }
      ctx.restore();
    }

    

    
    if (!artHullSrc) {
      ctx.strokeStyle = '#2a1d10';
      ctx.lineCap = 'round';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(0, -hl * 0.6);
      ctx.lineTo(0, -hl - 16);
      ctx.stroke();
      ctx.lineWidth = 1.1;
      ctx.strokeStyle = '#6b4e2c';
      ctx.beginPath();
      ctx.moveTo(0, -hl * 0.42);
      ctx.lineTo(0, -hl - 14);
      ctx.stroke();
      ctx.lineCap = 'butt';
    }

    
    const spdK = this.speedNorm || 0;
    if (spdK > 0.08) {
      ctx.save();
      ctx.globalAlpha = 0.3 + spdK * 0.5 + (this.riding ? 0.18 : 0);
      ctx.strokeStyle = '#dff3f4';
      ctx.lineWidth = 2.2 + (this.riding ? 0.6 : 0);
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(side * hw * 0.3, -hl * 0.92);
        ctx.quadraticCurveTo(side * hw * 1.2, -hl * 0.58, side * hw * 1.4, -hl * 0.1);
        ctx.stroke();
      }
      ctx.restore();
    }

    if (!artHullSrc) {
    
    this._hullPath(ctx, hl, hw, 1);
    ctx.fillStyle = '#2b1d11';
    ctx.fill();
    ctx.save();
    this._hullPath(ctx, hl, hw, 1);
    ctx.clip();
    const hullGrad = ctx.createLinearGradient(-hw, 0, hw, 0);
    hullGrad.addColorStop(0, '#6a4a2c');
    hullGrad.addColorStop(0.42, '#4d3520');
    hullGrad.addColorStop(1, '#2a1b0e');
    ctx.fillStyle = hullGrad;
    ctx.fillRect(-hw, -hl, W, L);
    ctx.globalAlpha = 0.2;
    ctx.fillStyle = '#c9a878';
    ctx.fillRect(-hw, -hl, hw * 0.2, L);
    ctx.restore();
    ctx.strokeStyle = '#0d0805';
    ctx.lineWidth = 2.2;
    this._hullPath(ctx, hl, hw, 1);
    ctx.stroke();

    
    this._hullPath(ctx, hl, hw, 0.76);
    const deckGrad = ctx.createLinearGradient(-hw * 0.7, 0, hw * 0.7, 0);
    deckGrad.addColorStop(0, '#94714a');
    deckGrad.addColorStop(0.5, '#7d5c34');
    deckGrad.addColorStop(1, '#5a4023');
    ctx.fillStyle = deckGrad;
    ctx.fill();

    ctx.save();
    this._hullPath(ctx, hl, hw, 0.76);
    ctx.clip();
    ctx.strokeStyle = 'rgba(38,24,10,0.45)';
    ctx.lineWidth = 0.9;
    for (let i = -3; i <= 3; i++) {
      const x = i * hw * 0.21;
      ctx.beginPath();
      ctx.moveTo(x, -hl * 0.95);
      ctx.lineTo(x, hl * 0.95);
      ctx.stroke();
    }
    
    ctx.strokeStyle = 'rgba(48,30,12,0.55)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(0, -hl * 0.94);
    ctx.lineTo(0, hl * 0.94);
    ctx.stroke();
    ctx.restore();

    
    ctx.strokeStyle = '#3a2614';
    ctx.lineWidth = 3.2;
    this._hullPath(ctx, hl, hw, 0.95);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(200,170,120,0.26)';
    ctx.lineWidth = 1;
    this._hullPath(ctx, hl, hw, 0.99);
    ctx.stroke();

    
    ctx.fillStyle = '#3d2a17';
    ctx.fillRect(-hw * 0.28, -hl * 0.02, hw * 0.56, hl * 0.2);
    ctx.strokeStyle = 'rgba(210,180,130,0.22)';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(-hw * 0.28, -hl * 0.02, hw * 0.56, hl * 0.2);
    for (const s of [-1, 1]) {
      ctx.fillStyle = '#4f3a22';
      ctx.beginPath();
      ctx.arc(s * hw * 0.42, -hl * 0.34, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(30,20,10,0.6)';
      ctx.lineWidth = 0.7;
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(190,160,110,0.5)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(hw * 0.34, hl * 0.3, 3.4 - i * 1.1, 0, Math.PI * 2);
      ctx.stroke();
    }

    
    if (hpK < 0.6) {
      const dmg = Math.min(1, (0.6 - hpK) / 0.6);
      ctx.save();
      ctx.strokeStyle = 'rgba(26,16,9,0.62)';
      ctx.lineWidth = 1;
      ctx.globalAlpha = 0.55 + dmg * 0.4;
      const cracks = [
        [-hw * 0.92, -hl * 0.2, -hw * 0.72, -hl * 0.09, -hw * 0.58, -hl * 0.24],
        [hw * 0.9, hl * 0.14, hw * 0.68, hl * 0.05, hw * 0.52, hl * 0.19],
      ];
      for (const p of cracks) {
        ctx.beginPath();
        ctx.moveTo(p[0], p[1]);
        ctx.lineTo(p[2], p[3]);
        ctx.lineTo(p[4], p[5]);
        ctx.stroke();
      }
      ctx.restore();
    }

    
    ctx.fillStyle = '#241708';
    ctx.beginPath();
    ctx.moveTo(-hw * 0.62, hl * 0.44);
    ctx.lineTo(hw * 0.62, hl * 0.44);
    ctx.quadraticCurveTo(hw * 0.66, hl * 0.86, 0, hl * 0.92);
    ctx.quadraticCurveTo(-hw * 0.66, hl * 0.86, -hw * 0.62, hl * 0.44);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#6b4e2c';
    ctx.beginPath();
    ctx.moveTo(-hw * 0.5, hl * 0.48);
    ctx.lineTo(hw * 0.5, hl * 0.48);
    ctx.quadraticCurveTo(hw * 0.52, hl * 0.8, 0, hl * 0.85);
    ctx.quadraticCurveTo(-hw * 0.52, hl * 0.8, -hw * 0.5, hl * 0.48);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,206,122,0.85)';
    for (const wx of [-hw * 0.24, 0, hw * 0.24]) {
      ctx.fillRect(wx - 1.3, hl * 0.56, 2.6, 3.4);
    }

    
    const bsLv = rig && rig.weapons ? (rig.weapons.broadside || 1) : 1;
    const rows = bsLv >= 4 ? 3 : bsLv >= 2 ? 2 : 1;
    const ember = rig && rig.cannon && rig.cannon.evolved;
    for (let i = 0; i < rows; i++) {
      const gy = -hl * 0.26 + i * hl * 0.26;
      for (const side of [-1, 1]) {
        const bx = side * hw * 0.86;
        ctx.fillStyle = '#120a05';
        ctx.fillRect(side > 0 ? bx : bx - 4.4, gy - 2.2, 4.4, 4.4);
        ctx.fillStyle = '#1d1a16';
        ctx.fillRect(side > 0 ? bx + 3.6 : bx - 8, gy - 1.5, 4.4, 3);
        ctx.fillStyle = ember ? '#ffb060' : '#a8894e';
        ctx.fillRect(side > 0 ? bx + 7.4 : bx - 8.4, gy - 1.6, 1.6, 3.2);
      }
    }
    } else {
      
      
      
      const silDark = _silCanvas(artHullSrc, ART.ink);
      const silRim = _silCanvas(artHullSrc, ART.verdigLight);
      if (silDark) {
        ctx.save();
        ctx.globalAlpha = 0.95;
        ctx.drawImage(silDark, -AW / 2 - 2.4, -AH / 2 - 2.4, AW + 4.8, AH + 4.8);
        if (silRim) {
          ctx.globalAlpha = 0.62;
          ctx.drawImage(silRim, -AW / 2 - 1.1, -AH / 2 - 1.8, AW + 2.2, AH + 2.2);
        }
        ctx.restore();
      }
      ctx.drawImage(artHullSrc, -AW / 2, -AH / 2, AW, AH);
    }

    this._drawHullSkin(ctx, artHullSrc ? AH : L, artHullSrc ? AW : W, time);
    this._drawMasteryPaint(ctx, artHullSrc ? AH : L, artHullSrc ? AW : W, time);
    this._drawStageParts(ctx, hl, hw, time);

    
    
    
    if (kind !== 'ram') {
    
    
    const mastForeY = artHullSrc ? -AH * 0.154 : -L * 0.2;
    const mastMainY = artHullSrc ? AH * 0.175 : L * 0.12;
    const bowTipY = artHullSrc ? -AH * 0.5 + 3 : -hl - 14;
    const sternY = artHullSrc ? AH * 0.5 - 8 : hl * 0.5;

    
    const rigSway = clamp(this.turnVel * 0.12, -2.2, 2.2);
    if (stage >= 2) {
    ctx.strokeStyle = 'rgba(26,18,9,0.5)';
    ctx.lineWidth = 0.9;
    for (const [y1, y2] of [[bowTipY, mastForeY], [mastForeY, mastMainY], [mastMainY, sternY]]) {
      ctx.beginPath();
      ctx.moveTo(0, y1);
      ctx.quadraticCurveTo(1.4 + rigSway, (y1 + y2) / 2, 0, y2);
      ctx.stroke();
    }
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(0, mastForeY);
      ctx.lineTo(s * hw * 0.8, -hl * 0.26);
      ctx.moveTo(0, mastMainY);
      ctx.lineTo(s * hw * 0.84, hl * 0.1);
      ctx.moveTo(0, mastMainY);
      ctx.lineTo(s * hw * 0.78, hl * 0.4);
      ctx.stroke();
    }
    }

    
    
    
    const gust = Math.max(0, Math.min(1, this.gust || 0));
    const billow = Math.min(1.35, 0.38 + this.speedNorm * 0.58 + (this.riding ? 0.22 : 0) + gust * 0.14);
    const flutter = Math.sin(time * 3.1) * 0.06 * (1 - this.speedNorm)
      + Math.sin(time * 5.4 + this.x * 0.01) * 0.018 * gust;

    
    if (stage >= 3) {
    const jibStartY = artHullSrc ? bowTipY + 2 : -hl - 10;
    const jibEndY = artHullSrc ? mastForeY - 2 : -hl * 0.24;
    ctx.beginPath();
    ctx.moveTo(0, jibStartY);
    ctx.quadraticCurveTo(hw * (0.38 + billow * 0.2), (jibStartY + jibEndY) * 0.55, 0, jibEndY);
    ctx.closePath();
    ctx.fillStyle = ART.paper;
    ctx.fill();
    ctx.strokeStyle = ART.ink;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = ART.paperDim;
    ctx.beginPath();
    ctx.moveTo(0, (jibStartY + jibEndY) * 0.5);
    ctx.quadraticCurveTo(hw * 0.22, (jibStartY + jibEndY) * 0.55, 0, jibEndY);
    ctx.closePath();
    ctx.fill();
    }

    
    
    const sailK = kind === 'lantern' ? 0.76 : kind === 'fisher' ? 0.72 : kind === 'icebreaker' ? 0.94 : 1;
    const torn = hpK < 0.45 ? Math.min(1, (0.45 - hpK) / 0.45) : 0;
    const foreSailW = (artHullSrc ? W * 0.74 : W * 0.84) * sailK;
    const mainSailW = (artHullSrc ? W * 0.9 : W * 1.0) * sailK;
    const foreSailL = (artHullSrc ? L * 0.22 : L * 0.24) * sailK;
    const mainSailL = (artHullSrc ? L * 0.3 : L * 0.32) * sailK;
    
    const solo = stage < 2;
    if (solo) {
      
      this._lateenSail(ctx, mastMainY - mainSailL * 0.34, mainSailW * 1.55, mainSailL * 1.85, billow, flutter, time);
    } else {
      this._mastSail(ctx, mastForeY, foreSailW, foreSailL, billow, flutter + 0.02, time, 0);  
      this._mastSail(ctx, mastMainY, mainSailW, mainSailL, billow, flutter, time + 1.3, torn);  
    }

    
    if (stage >= 3) {
    ctx.fillStyle = '#2c1e10';
    ctx.fillRect(-1.5, hl * 0.8, 3, 6);
    }
    }

    
    this._drawShipType(ctx, L, W, time);
    if (rig) this._drawRig(ctx, rig, L, W, time);
    
    if (rig) this._drawEvoForms(ctx, rig, hl, hw, time);
    if (rig) this._drawP24EvoArt(ctx, rig, hl, hw, time, images);
    if (rig) this._drawHullMods(ctx, rig, hl, hw, time);
    if (this.stageFlash > 0) this._drawStageFlash(ctx, hl, hw, time);

    
    if (hpK < 0.6) {
      const dmg = Math.min(1, (0.6 - hpK) / 0.6);
      ctx.save();
      
      for (let i = 0; i < 3; i++) {
        const ph = (time * (0.42 + dmg * 0.25) + i * 0.37) % 1;
        ctx.globalAlpha = (1 - ph) * (0.18 + dmg * 0.24);
        ctx.fillStyle = '#2b241f';
        ctx.beginPath();
        ctx.arc((i - 1) * hw * 0.16 + Math.sin(time * 1.7 + i * 2) * 2.5,
          hl * 0.55 + ph * 18, 2.6 + ph * 5.5, 0, Math.PI * 2);
        ctx.fill();
      }
      
      if (hpK < 0.22) {
        for (let i = 0; i < 4; i++) {
          const side = i % 2 ? 1 : -1;
          const fl = 0.5 + 0.5 * Math.sin(time * 11 + i * 2.1);
          ctx.globalAlpha = 0.32 + fl * 0.42;
          ctx.fillStyle = '#ff8a3c';
          ctx.beginPath();
          ctx.arc(side * hw * (0.78 + (i >> 1) * 0.1), hl * (0.16 + (i >> 1) * 0.12),
            1.5 + fl * 1.3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    
    const artShip = images && images.get('shipArt');
    if (artShip && this.artShip !== false && !artHullSrc) {
      const ah = L * 1.14;
      const aw = ah * (artShip.naturalWidth || artShip.width) / (artShip.naturalHeight || artShip.height);
      ctx.drawImage(artShip, -aw / 2, -ah / 2, aw, ah);
      
      const lit = images.get('shipArtLit');
      if (lit) {
        ctx.save();
        ctx.globalAlpha = 0.35;
        ctx.drawImage(lit, -aw / 2, -ah / 2, aw, ah);
        ctx.restore();
      }
    }

    
    if (this.hurt > 0) {
      ctx.save();
      ctx.globalAlpha = 0.4 * this.hurt;
      ctx.fillStyle = '#ff5a3c';
      this._hullPath(ctx, hl, hw, 1);
      ctx.fill();
      ctx.restore();
    }

    
    if (kickK > 0.02) {
      ctx.save();
      ctx.fillStyle = '#eaf7f8';
      ctx.globalAlpha = 0.34 * kickK;
      for (const s of [-1, 1]) {
        for (const oy of [-hl * 0.24, hl * 0.1]) {
          ctx.beginPath();
          ctx.ellipse(s * hw * 1.06, oy, 4 + kickK * 3, 1.5 + kickK * 1.2, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }
    
    const crest = images && images.get(`p20Ship_${kind}_s${stage}`);
    if (crest) {
      const cr = Math.max(6.6, hw * 0.40);
      const cx = 0, cy = hl * 0.60;
      ctx.save();
      ctx.globalAlpha *= 0.96;
      ctx.beginPath();
      ctx.arc(cx, cy, cr, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(6,22,27,0.82)';
      ctx.fill();
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, cr - 1, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(crest, cx - cr, cy - cr, cr * 2, cr * 2);
      ctx.restore();
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.arc(cx, cy, cr, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = ART.amber;
      ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.arc(cx, cy, cr + 1.4, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
    ctx.restore();

    
    if (this.stageFlash > 0) {
      const stamp = images && images.get(`p20Ship_${kind}_s${stage}`);
      if (stamp) {
        const a = Math.min(1, this.stageFlash * 1.5);
        const sz = 92;
        const sx = px, sy = py - air - 92;
        ctx.save();
        ctx.globalAlpha = a;
        ctx.fillStyle = 'rgba(6,22,27,0.78)';
        ctx.beginPath(); ctx.arc(sx, sy, sz * 0.52, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = ART.ink; ctx.lineWidth = 4; ctx.stroke();
        ctx.strokeStyle = ART.amber; ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.arc(sx, sy, sz * 0.52 + 2.5, 0, Math.PI * 2); ctx.stroke();
        ctx.drawImage(stamp, sx - sz / 2, sy - sz / 2, sz, sz);
        ctx.restore();
      }
    }
  }

  
  _drawStageParts(ctx, hl, hw, time) {
    const stage = this.stage || 1;
    if (stage < 2) return;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    
    const kind = this._shipKind();
    if (kind !== 'ram' && kind !== 'icebreaker' && kind !== 'fisher') {
    ctx.beginPath();
    ctx.moveTo(0, -hl - 14);
    ctx.lineTo(-hw * 0.3, -hl * 0.9);
    ctx.lineTo(hw * 0.3, -hl * 0.9);
    ctx.closePath();
    ctx.fillStyle = ART.slateLight;
    ctx.fill();
    ctx.strokeStyle = ART.ink;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.strokeStyle = shipHexA(ART.paperLight, 0.8);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, -hl - 13);
    ctx.lineTo(0, -hl * 0.92);
    ctx.stroke();
    }
    
    const gunRows = stage >= 3 ? 3 : 2;
    for (let i = 0; i < gunRows; i++) {
      const gy = -hl * 0.18 + i * hl * 0.22;
      for (const side of [-1, 1]) {
        const bx = side * hw * 0.86;
        ctx.fillStyle = ART.ink;
        ctx.fillRect(side > 0 ? bx : bx - 5, gy - 2.5, 5, 5);
        ctx.fillStyle = ART.slate;
        ctx.fillRect(side > 0 ? bx + 4.5 : bx - 9.5, gy - 1.4, 5, 2.8);
        ctx.fillStyle = ART.paper;
        ctx.fillRect(side > 0 ? bx + 9 : bx - 10, gy - 1.1, 1.8, 2.2);
      }
    }
    if (stage >= 3) {
      
      ctx.strokeStyle = 'rgba(160,178,170,0.55)';
      ctx.lineWidth = 0.8;
      const top = { x: 0, y: -hl * 0.2 };
      for (const p of [
        { x: -hw * 0.86, y: hl * 0.16 },
        { x: hw * 0.86, y: hl * 0.16 },
        { x: -hw * 0.52, y: hl * 0.62 },
        { x: hw * 0.52, y: hl * 0.62 },
      ]) {
        ctx.beginPath();
        ctx.moveTo(top.x, top.y);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
      }
      
      const wy = hl * 0.62, wr = Math.max(3, hw * 0.2);
      ctx.strokeStyle = 'rgba(216,199,164,0.75)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(0, wy, wr, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * wr, wy + Math.sin(a) * wr);
        ctx.lineTo(-Math.cos(a) * wr, wy - Math.sin(a) * wr);
        ctx.stroke();
      }
      
      const lx = hw * 0.36, ly = hl * 0.3;
      const pulse = 0.72 + 0.28 * Math.sin(time * 3.1);
      lampTicks(ctx, lx, ly, 11, ART.amberLight, 0.50 + 0.25 * pulse);
      ctx.fillStyle = ART.amberLight;
      ctx.beginPath();
      ctx.arc(lx, ly, 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    ctx.restore();
  }

  
  _drawStageFlash(ctx, hl, hw, time) {
    const k = this.stageFlash;
    const stage = this.stage || 1;
    ctx.save();
    ctx.globalAlpha = 0.14 + 0.4 * k;
    ctx.strokeStyle = '#ffd98e';
    ctx.lineWidth = 1.2 + 2.4 * k;
    this._hullPath(ctx, hl * 1.02, hw * 1.02, 1);
    ctx.stroke();
    
    const dots = [{ x: 0, y: -hl - 4 }];
    if (stage >= 2) {
      for (let i = 0; i < 3; i++) {
        const gy = -hl * 0.18 + i * hl * 0.22;
        dots.push({ x: hw * 0.9, y: gy }, { x: -hw * 0.9, y: gy });
      }
    }
    if (stage >= 3) {
      dots.push({ x: 0, y: hl * 0.62 }, { x: hw * 0.36, y: hl * 0.3 });
    }
    for (let i = 0; i < dots.length; i++) {
      const d = dots[i];
      const p = 0.55 + 0.45 * Math.sin(time * 9 + i);
      ctx.globalAlpha = k * 0.75 * p;
      ctx.fillStyle = '#ffe9b0';
      ctx.beginPath();
      ctx.arc(d.x, d.y, 1.6 + 1.6 * p, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  
  
  
  _drawShipType(ctx, L, W, time) {
    const hl = L / 2, hw = W / 2;
    const stage = this.stage || 1;
    const kind = this._shipKind();
    if (kind === 'icebreaker') {
      _drawIcebreakerLook(ctx, hl, hw, stage, time);
      return;
    }
    if (kind === 'fisher') {
      _drawFisherLook(ctx, hl, hw, stage, time);
      return;
    }
    if (kind === 'ram') {
      ctx.save();
      
      const plateK = stage >= 2 ? 1 : 0.68;
      for (const side of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          const y0 = -hl * 0.2 + i * hl * 0.28;
          ctx.beginPath();
          ctx.moveTo(side * hw * 0.98, y0);
          ctx.lineTo(side * hw * 0.58, y0 + hl * 0.04);
          ctx.lineTo(side * hw * 0.58, y0 + hl * 0.17);
          ctx.lineTo(side * hw * 0.98, y0 + hl * 0.21);
          ctx.closePath();
          ctx.globalAlpha = 0.92 * plateK;
          ctx.fillStyle = ART.slate;
          ctx.fill();
          ctx.globalAlpha = 1;
          ctx.strokeStyle = ART.ink;
          ctx.lineWidth = 1.6;
          ctx.stroke();
          ctx.fillStyle = ART.paperLight;
          for (const ry of [0.07, 0.14]) {
            ctx.beginPath();
            ctx.arc(side * hw * 0.86, y0 + hl * ry, 1.2, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      
      ctx.fillStyle = ART.slate;
      ctx.beginPath();
      ctx.moveTo(-hw * 0.74, -hl * 0.66);
      ctx.quadraticCurveTo(0, -hl * 1.04, hw * 0.74, -hl * 0.66);
      ctx.lineTo(hw * 0.6, -hl * 0.5);
      ctx.quadraticCurveTo(0, -hl * 0.86, -hw * 0.6, -hl * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.strokeStyle = shipHexA(ART.iceLight, 0.72);
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(-hw * 0.7, -hl * 0.68);
      ctx.quadraticCurveTo(0, -hl * 1.06, hw * 0.7, -hl * 0.68);
      ctx.stroke();
      
      const ramLen = stage >= 2 ? hl * 0.62 : hl * 0.36;
      ctx.beginPath();
      ctx.moveTo(0, -hl - ramLen);
      ctx.lineTo(7.2, -hl * 0.72);
      ctx.lineTo(0, -hl * 0.54);
      ctx.lineTo(-7.2, -hl * 0.72);
      ctx.closePath();
      ctx.fillStyle = ART.slateLight;
      ctx.fill();
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -hl - ramLen + 1);
      ctx.lineTo(2.4, -hl * 0.7);
      ctx.lineTo(0, -hl * 0.58);
      ctx.closePath();
      ctx.fillStyle = ART.iceLight;
      ctx.fill();
      
      if (stage >= 2) {
        ctx.fillStyle = ART.slate;
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(side * 6.4, -hl * 0.62);
          ctx.lineTo(side * 14, -hl * 0.5);
          ctx.lineTo(side * 5.6, -hl * 0.44);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = ART.ink;
          ctx.lineWidth = 1.4;
          ctx.stroke();
        }
      }
      
      ctx.strokeStyle = shipHexA(ART.paperLight, 0.8);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0, -hl - ramLen + 1);
      ctx.lineTo(0, -hl * 0.57);
      ctx.stroke();
      ctx.fillStyle = ART.paper;
      for (const p of [[-2.4, -hl * 0.8], [2.4, -hl * 0.8], [0, -hl * 0.9]]) {
        ctx.beginPath();
        ctx.arc(p[0], p[1], 1.3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    } else if (kind === 'lantern') {
      ctx.save();
      const pulse = 0.78 + 0.22 * Math.sin(time * 3.2);
      
      const lamp = (x, y, k) => {
        ctx.strokeStyle = ART.ink;
        ctx.lineWidth = 2.4 * k;
        ctx.beginPath();
        ctx.moveTo(x * 0.42, y);
        ctx.quadraticCurveTo(x, y - 6 * k, x, y - 16 * k);
        ctx.stroke();
        ctx.strokeStyle = ART.woodLight;
        ctx.lineWidth = 1.1 * k;
        ctx.beginPath();
        ctx.moveTo(x * 0.44, y);
        ctx.quadraticCurveTo(x + 0.6 * k, y - 6 * k, x + 0.6 * k, y - 15 * k);
        ctx.stroke();
        lampTicks(ctx, x, y - 21 * k, 24 * k, ART.amberLight, 0.42 + 0.24 * pulse, 1.7 * k);
        ctx.fillStyle = ART.amber;
        ctx.beginPath();
        ctx.arc(x, y - 21 * k, 8 * k, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = ART.ink;
        ctx.lineWidth = 1.8 * k;
        ctx.stroke();
        ctx.fillStyle = ART.amberLight;
        ctx.beginPath();
        ctx.arc(x - 1 * k, y - 22 * k, 3.2 * k, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = ART.paperLight;
        ctx.beginPath();
        ctx.arc(x - 1.2 * k, y - 22.3 * k, 1.4 * k, 0, Math.PI * 2);
        ctx.fill();
      };
      
      lamp(hw * 0.66, hl * 0.5, 1.15);
      
      if (stage >= 2) lamp(-hw * 0.6, -hl * 0.32, 0.8);
      
      if (stage >= 3) {
        ctx.strokeStyle = shipHexA(ART.paper, 0.62);
        ctx.lineWidth = 1.2;
        for (const side of [-1, 1]) {
          for (let i = 0; i < 3; i++) {
            const y0 = -hl * 0.48 + i * hl * 0.4;
            ctx.beginPath();
            ctx.moveTo(side * hw * 0.9, y0);
            ctx.quadraticCurveTo(side * hw * 1.2, y0 + hl * 0.18, side * hw * 0.9, y0 + hl * 0.36);
            ctx.stroke();
            ctx.fillStyle = ART.amber;
            ctx.beginPath();
            ctx.arc(side * hw * 1.13, y0 + hl * 0.2, 1.8, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = ART.ink;
            ctx.lineWidth = 1;
            ctx.stroke();
          }
        }
      }
      ctx.restore();
    }
  }

  
  
  _drawRig(ctx, p, L, W, time) {
    if (!p || !p.weapons) return;
    const w = p.weapons;
    const hl = L / 2, hw = W / 2;

    
    
    if (w.broadside >= 2 && (this.stage || 1) >= 2) {
      const rows = w.broadside >= 3 ? 3 : 2;
      const glow = p.cannon && p.cannon.evolved;
      const wa = WEAPON_ART.broadside;
      for (let i = 0; i < rows; i++) {
        const gy = L * 0.02 + i * L * 0.13;
        for (const side of [-1, 1]) {
          const bx = side > 0 ? hw * 0.78 : -hw * 0.78 - 7;
          ctx.fillStyle = ART.ink;
          ctx.fillRect(bx, gy - 1.8, 7, 3.6);
          ctx.fillStyle = glow ? wa.glow : ART.slate;
          ctx.fillRect(side > 0 ? bx + 6 : bx, gy - 0.9, 2.2, 1.8);
        }
      }
    }

    
    if (w.lightning > 0) {
      const evo = p.lightning && p.lightning.evolved;
      const wa = WEAPON_ART.lightning;
      const mx = -hw * 0.55;
      const my = hl * 0.28;
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(mx, my);
      ctx.lineTo(mx, my - 18);
      ctx.stroke();
      ctx.strokeStyle = evo ? wa.light : ART.woodLight;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(mx - 0.5, my);
      ctx.lineTo(mx - 0.5, my - 17);
      ctx.stroke();
      lampTicks(ctx, mx, my - 19, 8, wa.light, evo ? 0.62 : 0.34, 1.3);
      ctx.fillStyle = evo ? wa.light : wa.main;
      ctx.beginPath();
      ctx.arc(mx, my - 19, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 1;
      ctx.stroke();
      if (evo) {
        ctx.strokeStyle = shipHexA(wa.light, 0.55 + Math.sin(time * 9) * 0.2);
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(mx, my - 19);
        ctx.lineTo(mx + 4, my - 25);
        ctx.lineTo(mx + 1, my - 29);
        ctx.stroke();
      }
    }

    
    if (w.mine > 0) {
      
      const wa = WEAPON_ART.mine;
      ctx.fillStyle = wa.main;
      ctx.beginPath();
      ctx.arc(0, hl * 0.82, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 1.4;
      for (let i = 0; i < 3; i++) {
        const a = i / 3 * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 3, hl * 0.82 + Math.sin(a) * 3);
        ctx.lineTo(Math.cos(a) * 5.4, hl * 0.82 + Math.sin(a) * 5.4);
        ctx.stroke();
      }
      if (p.mine && p.mine.evolved) {
        ctx.fillStyle = wa.glow;
        ctx.beginPath();
        ctx.arc(0, hl * 0.82, 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (w.beacon > 0) {
      
      const wa = WEAPON_ART.beacon;
      lampTicks(ctx, 0, -hl * 0.66, 10, wa.light, 0.45, 1.4);
      ctx.fillStyle = p.beacon && p.beacon.evolved ? wa.light : wa.main;
      ctx.beginPath();
      ctx.arc(0, -hl * 0.66, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    if (w.ballista > 0) {
      
      const wa = WEAPON_ART.ballista;
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(-6, -hl * 0.86);
      ctx.lineTo(6, -hl * 0.86);
      ctx.stroke();
      ctx.strokeStyle = p.ballista && p.ballista.evolved ? wa.light : wa.main;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-5.4, -hl * 0.86 - 0.4);
      ctx.lineTo(5.4, -hl * 0.86 - 0.4);
      ctx.stroke();
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(0, -hl * 0.7);
      ctx.lineTo(0, -hl * 0.99);
      ctx.stroke();
      ctx.strokeStyle = wa.main;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0, -hl * 0.74);
      ctx.lineTo(0, -hl * 0.96);
      ctx.stroke();
    }
    if (w.whalesong > 0) {
      
      const wa = WEAPON_ART.whalesong;
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, -hl * 0.76, 4, Math.PI * 0.2, Math.PI * 1.3);
      ctx.stroke();
      ctx.strokeStyle = p.whalesong && p.whalesong.evolved ? wa.light : wa.main;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, -hl * 0.76, 4, Math.PI * 0.2, Math.PI * 1.3);
      ctx.stroke();
    }
    if (w.trawl > 0) {
      
      const evo = p.trawl && p.trawl.evolved;
      ctx.strokeStyle = evo ? '#ffd98e' : '#8a7a58';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, hl * 0.56, 3.6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-2.4, hl * 0.56);
      ctx.lineTo(-5.5, hl * 0.78);
      ctx.moveTo(2.4, hl * 0.56);
      ctx.lineTo(5.5, hl * 0.78);
      ctx.stroke();
    }
    if (w.depthcharge > 0) {
      
      const evo = p.depthcharge && p.depthcharge.evolved;
      ctx.fillStyle = '#263034';
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(s * 5, -hl * 0.72, 3.2, 2.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = evo ? '#ffd98e' : '#b8aa80';
        ctx.fillRect(s * 5 - 0.8, -hl * 0.72 - 3.6, 1.6, 1.8);
        ctx.fillStyle = '#263034';
      }
    }
    if (w.whaleoil > 0) {
      
      const evo = p.whaleoil && p.whaleoil.evolved;
      ctx.strokeStyle = evo ? '#ffcf8a' : '#6a5a3c';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(0, -hl * 0.58);
      ctx.lineTo(0, -hl * 0.86);
      ctx.stroke();
      ctx.fillStyle = evo ? '#ffd98e' : '#c8a860';
      ctx.beginPath();
      ctx.arc(0, -hl * 0.86, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
    
    if (w.cleaver > 0) {
      
      const wa = WEAPON_ART.cleaver;
      const evo = p.cleaver && p.cleaver.evolved;
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(0, -hl * 0.80);
      ctx.lineTo(0, -hl * 1.02);
      ctx.stroke();
      ctx.strokeStyle = evo ? wa.light : wa.main;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, -hl * 0.90, 6.4, -Math.PI * 0.86, -Math.PI * 0.14);
      ctx.stroke();
      if (evo) {
        ctx.strokeStyle = wa.glow;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(0, -hl * 0.90, 8.4, -Math.PI * 0.80, -Math.PI * 0.20);
        ctx.stroke();
      }
    }
    if (w.tether > 0) {
      
      const wa = WEAPON_ART.tether;
      const evo = p.tether && p.tether.evolved;
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, hl * 0.62, 4.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = evo ? wa.light : wa.main;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, hl * 0.62, 2.6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, hl * 0.62);
      ctx.lineTo(0, hl * 0.86);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, hl * 0.88, 2.2, Math.PI * 0.1, Math.PI * 0.9);
      ctx.stroke();
      if (evo) {
        ctx.strokeStyle = wa.glow;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(0, hl * 0.62, 5.8, Math.PI * 0.2, Math.PI * 1.8);
        ctx.stroke();
      }
    }
    if (w.ricochet > 0) {
      
      const wa = WEAPON_ART.ricochet;
      const evo = p.ricochet && p.ricochet.evolved;
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.arc(0, hl * 0.56, 5.2, -0.75, 1.45);
      ctx.stroke();
      ctx.strokeStyle = evo ? wa.light : wa.main;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(0, hl * 0.56, 5.2, -0.75, 1.45);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, hl * 0.56);
      ctx.lineTo(0, hl * 0.72);
      ctx.stroke();
    }
    
    if (w.lantern > 0) {
      const evo = p.lantern && p.lantern.evolved;
      const wa = WEAPON_ART.lantern;
      const lx = hw * 0.5, ly = hl * 0.4;
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(lx, ly - 10);
      ctx.lineTo(lx, ly - 4);
      ctx.stroke();
      lampTicks(ctx, lx, ly, evo ? 18 : 13, evo ? ART.verdigLight : wa.light, evo ? 0.62 : 0.48, 1.6);
      ctx.fillStyle = evo ? ART.verdigLight : wa.main;
      ctx.beginPath();
      ctx.arc(lx, ly, 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = evo ? ART.paperLight : wa.light;
      ctx.beginPath();
      ctx.arc(lx - 0.8, ly - 0.8, 1.3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  
  
  _drawP24EvoArt(ctx, p, hl, hw, time, images) {
    // P24 视觉线「武器进化」接入点（待接）：p24Evo_* 到位后覆在船体进化形态上
    const list = p24EvolutionForPlayer(images, p);
    if (!list.length) return;
    const pulse = 0.5 + 0.5 * Math.sin((time || 0) * 3.1);
    for (let i = 0; i < list.length; i++) {
      const img = list[i].img;
      const sz = Math.max(hl, hw) * (2.2 + 0.12 * pulse);
      const x = (i % 2 ? 1 : -1) * hw * 0.15;
      const y = (i - (list.length - 1) / 2) * hl * 0.28;
      ctx.save();
      ctx.globalAlpha *= 0.92;
      ctx.translate(x, y);
      ctx.drawImage(img, -sz / 2, -sz / 2, sz, sz);
      ctx.restore();
    }
  }

  _drawEvoForms(ctx, p, hl, hw, time) {
    if (!p) return;
    const w = p.weapons || {};
    const t = time || 0;
    const outline = (fill, lw = 1.8) => {
      ctx.fillStyle = fill; ctx.fill();
      ctx.strokeStyle = ART.ink; ctx.lineWidth = lw;
      ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke();
    };
    const ink = (lw = 1.6, color = ART.ink) => {
      ctx.strokeStyle = color; ctx.lineWidth = lw;
      ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke();
    };
    const ring = (x, y, r, fill, lw = 1.6) => {
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); outline(fill, lw);
    };
    const pulse = 0.5 + 0.5 * Math.sin(t * 3.2);
    ctx.save();

    
    
    if (p.cannon && p.cannon.evolved) {
      const wa = WEAPON_ART.broadside;
      const cannonBranch = p.cannon.variant === 'branch';
      if (cannonBranch) {
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(side * hw * 0.92, -hl * 0.16);
          ctx.lineTo(side * hw * 1.20, -hl * 0.10);
          ctx.lineTo(side * hw * 1.20, hl * 0.10);
          ctx.lineTo(side * hw * 0.92, hl * 0.16);
          ctx.closePath();
          outline('#3a2a1c', 2.0);
          
          ctx.beginPath();
          ctx.moveTo(side * hw * 1.04, 0);
          ctx.lineTo(side * hw * 1.92, 0);
          ink(7.2);
          ctx.beginPath();
          ctx.moveTo(side * hw * 1.04, 0);
          ctx.lineTo(side * hw * 1.90, 0);
          ink(3.4, '#bfe8ff');
          
          ring(side * hw * 1.86, 0, 5.0, '#8fe8ff', 1.6);
          ctx.beginPath();
          ctx.moveTo(side * hw * 1.38, -6);
          ctx.lineTo(side * hw * 1.62, -13);
          ctx.lineTo(side * hw * 1.72, -3);
          ctx.closePath();
          outline('#8fe8ff', 1.4);
          ctx.beginPath();
          ctx.moveTo(side * hw * 1.38, 6);
          ctx.lineTo(side * hw * 1.62, 13);
          ctx.lineTo(side * hw * 1.72, 3);
          ctx.closePath();
          outline('#8fe8ff', 1.4);
        }
      } else {
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(side * hw * 1.02, -hl * 0.38);
          ctx.lineTo(side * hw * 1.26, -hl * 0.28);
          ctx.lineTo(side * hw * 1.26, hl * 0.30);
          ctx.lineTo(side * hw * 1.02, hl * 0.40);
          ctx.closePath();
          outline('#3a2a1c', 2.2);
          for (let i = 0; i < 3; i++) {
            const gy = -hl * 0.22 + i * hl * 0.23;
            for (const dy of [-2.6, 2.6]) {
              ctx.beginPath();
              ctx.moveTo(side * hw * 1.06, gy + dy);
              ctx.lineTo(side * hw * 1.46, gy + dy);
              ink(3.6);
              ctx.beginPath();
              ctx.moveTo(side * hw * 1.06, gy + dy);
              ctx.lineTo(side * hw * 1.44, gy + dy);
              ink(1.6, i === 1 ? wa.light : wa.main);
            }
            ring(side * hw * 1.13, gy, 3.6, wa.dark, 1.4);
            ctx.beginPath(); ctx.arc(side * hw * 1.13, gy, 1.5, 0, Math.PI * 2);
            ctx.fillStyle = wa.glow; ctx.fill();
          }
        }
      }
    }

    
    if (p.lightning && p.lightning.evolved) {
      const wa = WEAPON_ART.lightning;
      const mx = -hw * 0.34, baseY = hl * 0.56, topY = -hl * 0.74;
      ctx.beginPath(); ctx.moveTo(mx, baseY); ctx.lineTo(mx, topY); ink(4.6);
      ctx.beginPath(); ctx.moveTo(mx, baseY); ctx.lineTo(mx, topY); ink(2.0, wa.main);
      for (const sd of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(mx, topY + 4);
        ctx.quadraticCurveTo(mx + sd * hw * 0.55, topY - 4, mx + sd * hw * 0.52, topY - hl * 0.30);
        ink(3.6);
        ctx.beginPath();
        ctx.moveTo(mx, topY + 4);
        ctx.quadraticCurveTo(mx + sd * hw * 0.55, topY - 4, mx + sd * hw * 0.52, topY - hl * 0.30);
        ink(1.5, wa.light);
      }
      ctx.beginPath(); ctx.arc(mx, -hl * 0.10, 6.4, 0, Math.PI * 2); ink(1.8, wa.glow);
      ctx.beginPath(); ctx.moveTo(mx - hw * 0.38, -hl * 0.36); ctx.lineTo(mx + hw * 0.38, -hl * 0.36); ink(1.6);
      ctx.save();
      ctx.globalAlpha = 0.5 + 0.34 * pulse;
      for (const sd of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(mx + sd * hw * 0.50, topY - hl * 0.30);
        ctx.lineTo(mx + sd * hw * 0.10, topY - hl * 0.20);
        ctx.lineTo(mx + sd * hw * 0.34, topY - hl * 0.12);
        ink(1.3, wa.light);
      }
      ctx.restore();
      lampTicks(ctx, mx, topY - 2, 12, wa.light, 0.62, 1.6);
      ring(mx, topY - 2, 4.2, wa.light, 1.6);
    }

    
    if (p.lantern && p.lantern.evolved) {
      ctx.beginPath();
      ctx.moveTo(-hw * 0.74, hl * 0.56);
      ctx.quadraticCurveTo(0, hl * 0.44, hw * 0.74, hl * 0.56);
      ink(2.6);
      const lx = 0, ly = hl * 0.92;
      ctx.beginPath(); ctx.moveTo(lx, hl * 0.5); ctx.lineTo(lx, ly - 9); ink(1.4);
      lampTicks(ctx, lx, ly, 20, ART.verdigLight, 0.58, 1.7);
      ctx.beginPath();
      ctx.moveTo(lx, ly - 10);
      ctx.quadraticCurveTo(lx + 9, ly - 3, lx + 6, ly + 6);
      ctx.quadraticCurveTo(lx, ly + 11, lx - 6, ly + 6);
      ctx.quadraticCurveTo(lx - 9, ly - 3, lx, ly - 10);
      ctx.closePath(); outline(ART.verdigLight, 2.0);
      ctx.beginPath(); ctx.ellipse(lx, ly, 4.4, 2.3, 0, 0, Math.PI * 2);
      ctx.fillStyle = ART.ink; ctx.fill();
      ctx.beginPath(); ctx.arc(lx, ly, 1.5, 0, Math.PI * 2);
      ctx.fillStyle = ART.amberLight; ctx.fill();
      for (const sd of [-1, 1]) {
        const sx = sd * hw * 0.78, sy = hl * 0.62;
        ctx.beginPath(); ctx.moveTo(sx, hl * 0.56); ctx.lineTo(sx, sy - 5); ink(1.2);
        ring(sx, sy, 4.2, ART.amberLight, 1.4);
        ctx.beginPath(); ctx.arc(sx, sy, 1.4, 0, Math.PI * 2);
        ctx.fillStyle = ART.ink; ctx.fill();
      }
    }

    
    
    if (p.dolphin && p.dolphin.evolved) {
      const wa = WEAPON_ART.dolphin;
      const dolphinBranch = p.dolphin.variant === 'branch';
      if (dolphinBranch) {
        for (const sd of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(sd * hw * 0.44, -hl * 0.62);
          ctx.lineTo(sd * hw * 0.72, -hl * 1.18);
          ink(4.2);
          ctx.beginPath();
          ctx.moveTo(sd * hw * 0.44, -hl * 0.62);
          ctx.lineTo(sd * hw * 0.72, -hl * 1.18);
          ink(1.8, '#8fe8ff');
          
          ctx.save();
          ctx.translate(sd * hw * 0.68, -hl * 1.06);
          ctx.rotate(-0.16 * sd);
          ctx.beginPath();
          ctx.moveTo(10, 0);
          ctx.quadraticCurveTo(0, -5, -11, 0);
          ctx.quadraticCurveTo(0, 5, 10, 0);
          ctx.closePath(); outline('#bfe8ff', 1.4);
          ctx.beginPath(); ctx.moveTo(-4, -4); ctx.lineTo(1, -9); ctx.lineTo(4, -4); ctx.closePath();
          outline('#8fe8ff', 1.0);
          ctx.restore();
        }
        ctx.beginPath();
        ctx.moveTo(0, -hl * 1.2);
        ctx.lineTo(0, -hl * 1.52);
        ctx.moveTo(-6, -hl * 1.40);
        ctx.lineTo(0, -hl * 1.54);
        ctx.lineTo(6, -hl * 1.40);
        ink(1.8, '#8fe8ff');
      } else {
        for (const sd of [-1, 1]) {
          ctx.save();
          ctx.translate(sd * hw * 0.80, -hl * 0.76);
          ctx.rotate(sd * 0.52);
          ctx.beginPath();
          ctx.moveTo(-11, 0);
          ctx.quadraticCurveTo(-2, -9, 10, -2);
          ctx.quadraticCurveTo(2, 5, -6, 2);
          ctx.lineTo(-12, 7); ctx.lineTo(-9, 1);
          ctx.closePath(); outline(wa.light, 1.8);
          ctx.beginPath(); ctx.moveTo(-3, -5); ctx.lineTo(3, -11); ctx.lineTo(5, -4); ctx.closePath();
          outline(ART.amber, 1.2);
          ctx.beginPath(); ctx.arc(4, -1.5, 1.2, 0, Math.PI * 2);
          ctx.fillStyle = ART.ink; ctx.fill();
          ctx.restore();
        }
        ctx.beginPath(); ctx.arc(0, -hl * 0.84, hw * 0.92, -Math.PI * 0.78, -Math.PI * 0.22);
        ink(1.6, wa.glow);
      }
    }

    
    if (p.whirlpool && p.whirlpool.evolved) {
      const wa = WEAPON_ART.whirlpool;
      ctx.save();
      ctx.globalAlpha = 0.32;
      for (let i = 0; i < 3; i++) {
        const a0 = t * 0.8 + i * (Math.PI * 2 / 3);
        ctx.beginPath();
        for (let s = 0; s <= 12; s++) {
          const rr = hl * 0.96 * (1 - 0.34 * s / 12);
          const aa = a0 + s * 0.28;
          const xx = Math.cos(aa) * rr, yy = Math.sin(aa) * rr * 0.86;
          if (s === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy);
        }
        ink(2.0, ART.verdigLight);
      }
      ctx.restore();
      ctx.save();
      ctx.translate(0, -hl * 0.80);
      ctx.rotate(t * 0.45);
      lampTicks(ctx, 0, 0, 14, wa.light, 0.52, 1.5);
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(0, 0, 8.6 - i * 2.4, i * 1.1, i * 1.1 + Math.PI * 1.35);
        ink(3.4);
        ctx.beginPath();
        ctx.arc(0, 0, 8.6 - i * 2.4, i * 1.1, i * 1.1 + Math.PI * 1.35);
        ink(1.6, i === 0 ? ART.paperLight : wa.light);
      }
      ctx.restore();
      for (const sd of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(sd * hw * 0.98, -hl * 0.06);
        ctx.quadraticCurveTo(sd * hw * 1.56, hl * 0.02, sd * hw * 1.62, hl * 0.22);
        ctx.quadraticCurveTo(sd * hw * 1.26, hl * 0.14, sd * hw * 1.0, hl * 0.20);
        ctx.closePath(); outline(ART.verdig, 1.8);
      }
    }

    
    
    if (p.charge && p.charge.evolved) {
      const chargeBranch = p.charge.variant === 'branch';
      if (chargeBranch) {
        for (const sd of [-1, 1]) {
          
          ctx.beginPath();
          ctx.arc(0, -hl * 0.32, hw * 1.04, sd * 0.86 - 0.28, sd * 0.86 + 0.28);
          ink(7.2);
          ctx.beginPath();
          ctx.arc(0, -hl * 0.32, hw * 1.04, sd * 0.86 - 0.26, sd * 0.86 + 0.26);
          ink(3.4, '#8fe8ff');
          
          const a0 = sd * 0.86 + Math.PI / 2 - Math.PI / 2;
          const tx = Math.sin(a0) * hw * 1.04 * sd, ty = -hl * 0.32 + Math.cos(a0) * hw * 1.04;
          ring(tx, ty, 3.0, '#dff6ff', 1.4);
          
          ctx.beginPath();
          ctx.moveTo(sd * hw * 0.78, hl * 0.68);
          ctx.quadraticCurveTo(sd * hw * 1.30, hl * 0.90, sd * hw * 1.02, hl * 1.18);
          ink(4.4);
          ctx.beginPath();
          ctx.moveTo(sd * hw * 0.78, hl * 0.68);
          ctx.quadraticCurveTo(sd * hw * 1.30, hl * 0.90, sd * hw * 1.02, hl * 1.18);
          ink(1.8, '#8fe8ff');
        }
        ctx.beginPath();
        ctx.moveTo(0, -hl * 1.06);
        ctx.quadraticCurveTo(hw * 0.34, -hl * 0.72, 0, -hl * 0.42);
        ctx.quadraticCurveTo(-hw * 0.34, -hl * 0.72, 0, -hl * 1.06);
        ink(2.2, '#bfe8ff');
      } else {
        ctx.beginPath();
        ctx.moveTo(-hw * 0.86, -hl * 0.54);
        ctx.lineTo(0, -hl * 1.54);
        ctx.lineTo(hw * 0.86, -hl * 0.54);
        ctx.quadraticCurveTo(0, -hl * 0.72, -hw * 0.86, -hl * 0.54);
        ctx.closePath(); outline(ART.slate, 2.4);
        for (const sd of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(sd * hw * 0.56, -hl * 0.82);
          ctx.lineTo(sd * hw * 1.16, -hl * 0.50);
          ctx.lineTo(sd * hw * 0.46, -hl * 0.50);
          ctx.closePath(); outline(ART.slateLight, 2.0);
          ctx.beginPath(); ctx.moveTo(sd * hw * 0.82, -hl * 0.28); ctx.lineTo(sd * hw * 0.60, hl * 0.18);
          ink(3.0);
          ctx.beginPath(); ctx.moveTo(sd * hw * 0.80, -hl * 0.28); ctx.lineTo(sd * hw * 0.58, hl * 0.18);
          ink(1.4, ART.slateLight);
        }
        ctx.beginPath(); ctx.moveTo(0, -hl * 1.50); ctx.lineTo(0, -hl * 0.66); ink(1.6, ART.paperLight);
        for (const [rx, ry] of [[-6, -hl * 0.55], [6, -hl * 0.55], [0, -hl * 0.90]]) {
          ctx.beginPath(); ctx.arc(rx, ry, 1.5, 0, Math.PI * 2); ctx.fillStyle = ART.paperLight; ctx.fill();
        }
      }
    }

    
    if (p.frost && p.frost.evolved) {
      for (const sd of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(sd * hw * 0.96, -hl * 0.46);
        ctx.lineTo(sd * hw * 1.18, -hl * 0.18);
        ctx.lineTo(sd * hw * 0.96, hl * 0.12);
        ctx.lineTo(sd * hw * 0.56, -hl * 0.12);
        ctx.closePath(); outline(ART.ice, 1.8);
        ctx.beginPath();
        ctx.moveTo(sd * hw * 0.90, -hl * 0.32);
        ctx.lineTo(sd * hw * 1.05, -hl * 0.16);
        ctx.lineTo(sd * hw * 0.90, 0);
        ctx.closePath(); ctx.fillStyle = ART.iceLight; ctx.fill();
      }
      ctx.beginPath();
      ctx.moveTo(-hw * 0.42, -hl * 0.78);
      ctx.lineTo(0, -hl * 1.10);
      ctx.lineTo(hw * 0.42, -hl * 0.78);
      ctx.lineTo(0, -hl * 0.86);
      ctx.closePath(); outline(ART.ice, 1.6);
      for (let i = 0; i < 4; i++) {
        const a = t * 0.5 + i * Math.PI / 2;
        const cx = Math.cos(a) * hl * 0.72, cy = Math.sin(a) * hl * 0.62;
        ctx.save();
        ctx.translate(cx, cy); ctx.rotate(a);
        ctx.beginPath();
        ctx.moveTo(0, -6); ctx.lineTo(3, 0); ctx.lineTo(0, 6); ctx.lineTo(-3, 0);
        ctx.closePath(); outline(ART.iceLight, 1.4);
        ctx.beginPath(); ctx.moveTo(0, -4); ctx.lineTo(0, 4); ink(0.9, ART.ice);
        ctx.restore();
      }
    }

    
    if (p.tentacle && p.tentacle.evolved) {
      const wa = WEAPON_ART.tentacle;
      for (const sd of [-1, 1]) {
        const curl = () => {
          ctx.beginPath();
          ctx.moveTo(sd * hw * 0.86, hl * 0.04);
          ctx.bezierCurveTo(sd * hw * 1.66, hl * 0.20, sd * hw * 1.20, hl * 0.56, sd * hw * 1.70, hl * 0.70);
        };
        curl(); ink(7.4);
        curl(); ink(4.4, ART.coralLight);
        curl(); ink(1.4, wa.light);
        for (const [px, py] of [[sd * hw * 1.34, hl * 0.22], [sd * hw * 1.36, hl * 0.44], [sd * hw * 1.56, hl * 0.60]]) {
          ring(px, py, 2.0, wa.light, 1.0);
        }
      }
      ctx.beginPath(); ctx.ellipse(0, -hl * 0.62, 6.4, 4.2, 0, 0, Math.PI * 2);
      outline(wa.dark, 1.6);
      ctx.beginPath(); ctx.arc(0, -hl * 0.62, 1.8, 0, Math.PI * 2);
      ctx.fillStyle = ART.amber; ctx.fill();
    }

    
    if (p.mine && p.mine.evolved) {
      const hunt = p.mine.variant === 'branch';
      const col = hunt ? '#8fe8ff' : ART.amber;
      const my = hl * 0.80;
      ctx.beginPath(); ctx.moveTo(-hw * 0.76, my); ctx.lineTo(hw * 0.76, my); ink(2.2);
      ctx.beginPath(); ctx.moveTo(-hw * 0.76, my); ctx.lineTo(hw * 0.76, my); ink(1.0, col);
      for (const sd of [-1, 1]) {
        const mx = sd * hw * 0.56, mry = hl * 0.98;
        lampTicks(ctx, mx, mry, 13, col, 0.52, 1.5);
        ctx.beginPath(); ctx.arc(mx, mry, 6.2, 0, Math.PI * 2);
        outline(WEAPON_ART.mine.main, 1.8);
        for (let i = 0; i < 8; i++) {
          const a = i * Math.PI / 4;
          ctx.beginPath();
          ctx.moveTo(mx + Math.cos(a) * 5.2, mry + Math.sin(a) * 5.2);
          ctx.lineTo(mx + Math.cos(a) * 8.8, mry + Math.sin(a) * 8.8);
          ink(2.0);
        }
        ctx.beginPath(); ctx.arc(mx, mry, 2.2, 0, Math.PI * 2);
        ctx.fillStyle = col; ctx.fill();
      }
      if (hunt) {
        for (let i = 0; i < 2; i++) {
          ctx.beginPath();
          ctx.arc(0, -hl * 0.78, hw * (0.42 + i * 0.28), -Math.PI * 0.78, -Math.PI * 0.22);
          ink(1.8, '#8fe8ff');
        }
      }
    }

    
    
    if (p.beacon && p.beacon.evolved) {
      const wa = WEAPON_ART.beacon;
      const beaconBranch = p.beacon.variant === 'branch';
      const by = -hl * 0.72;
      if (beaconBranch) {
        ctx.beginPath();
        ctx.moveTo(-hw * 0.24, by);
        ctx.lineTo(-hw * 0.16, -hl * 1.34);
        ctx.lineTo(hw * 0.16, -hl * 1.34);
        ctx.lineTo(hw * 0.24, by);
        ctx.closePath(); outline(ART.woodDark, 2.0);
        for (const yy of [-hl * 0.94, -hl * 1.15]) {
          ctx.beginPath();
          ctx.moveTo(-hw * 0.22, yy);
          ctx.lineTo(hw * 0.22, yy);
          ink(1.4, '#8fe8ff');
        }
        ctx.beginPath(); ctx.rect(-hw * 0.30, -hl * 1.42, hw * 0.60, 5.0);
        outline('#bfe8ff', 1.4);
        lampTicks(ctx, 0, -hl * 1.52, 12, '#bfe8ff', 0.68, 1.5);
        ring(0, -hl * 1.52, 5.2, '#dff6ff', 1.7);
        ctx.beginPath(); ctx.arc(0, -hl * 1.52, 2.0, 0, Math.PI * 2);
        ctx.fillStyle = '#8fe8ff'; ctx.fill();
        
        for (const sd of [-1, 0, 1]) {
          ctx.beginPath();
          ctx.moveTo(sd * hw * 0.22, -hl * 1.48);
          ctx.lineTo(sd * hw * 0.34, -hl * 1.78);
          ink(1.4, '#8fe8ff');
        }
      } else {
        ctx.beginPath();
        ctx.moveTo(-hw * 0.34, by);
        ctx.lineTo(-hw * 0.24, -hl * 1.26);
        ctx.lineTo(hw * 0.24, -hl * 1.26);
        ctx.lineTo(hw * 0.34, by);
        ctx.closePath(); outline(ART.woodDark, 2.0);
        for (const yy of [-hl * 0.92, -hl * 1.10]) {
          ctx.beginPath();
          ctx.moveTo(-hw * 0.32 + (yy + hl * 0.72) * -0.06, yy);
          ctx.lineTo(hw * 0.32 - (yy + hl * 0.72) * -0.06, yy);
          ink(1.4, ART.paperDim);
        }
        ctx.beginPath(); ctx.rect(-hw * 0.44, -hl * 1.34, hw * 0.88, 5.2);
        outline(ART.paperDim, 1.4);
        for (const sd of [-1, 1]) {
          const lx = sd * hw * 0.22, ly = -hl * 1.44;
          lampTicks(ctx, lx, ly, 9, wa.light, 0.60, 1.4);
          ring(lx, ly, 4.0, wa.light, 1.6);
        }
        ctx.beginPath();
        ctx.moveTo(0, -hl * 1.72);
        ctx.lineTo(-hw * 0.20, -hl * 1.36);
        ctx.lineTo(hw * 0.20, -hl * 1.36);
        ctx.closePath(); outline(ART.slate, 1.6);
      }
    }

    
    if (p.ballista && p.ballista.evolved) {
      const hunt = p.ballista.variant === 'branch';
      const wa = WEAPON_ART.ballista;
      const by = -hl * 0.72;
      for (const sd of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(0, by + 2);
        ctx.quadraticCurveTo(sd * hw * 0.92, by - 8, sd * hw * 1.55, by + 3);
        ink(6.2);
        ctx.beginPath();
        ctx.moveTo(0, by + 2);
        ctx.quadraticCurveTo(sd * hw * 0.92, by - 8, sd * hw * 1.55, by + 3);
        ink(3.4, ART.paperLight);
        ring(sd * hw * 1.55, by + 3, 3.2, ART.paperDim, 1.4);
      }
      ctx.beginPath(); ctx.moveTo(0, by + 2); ctx.lineTo(0, -hl * 0.16); ink(4.0);
      ctx.beginPath(); ctx.moveTo(0, by + 2); ctx.lineTo(0, -hl * 0.16); ink(2.0, ART.woodLight);
      ctx.beginPath();
      ctx.moveTo(-hw * 1.55, by + 3); ctx.lineTo(0, by - 2); ctx.lineTo(hw * 1.55, by + 3);
      ink(1.2, ART.paper);
      if (hunt) {
        ctx.beginPath(); ctx.moveTo(0, by - 6); ctx.lineTo(0, -hl * 1.50); ink(3.6);
        ctx.beginPath(); ctx.moveTo(0, by - 6); ctx.lineTo(0, -hl * 1.46); ink(1.8, '#ffe0b0');
        ctx.beginPath();
        ctx.moveTo(0, -hl * 1.60); ctx.lineTo(-6, -hl * 1.38); ctx.lineTo(0, -hl * 1.44);
        ctx.lineTo(6, -hl * 1.38); ctx.closePath(); outline('#ffe0b0', 1.8);
      } else {
        for (const sd of [-1, 0, 1]) {
          const ox = sd * hw * 0.32;
          ctx.beginPath(); ctx.moveTo(ox, by - 4); ctx.lineTo(ox * 1.25, -hl * 1.22); ink(2.4);
          ctx.beginPath(); ctx.moveTo(ox, by - 4); ctx.lineTo(ox * 1.25, -hl * 1.22); ink(1.0, wa.light);
          ctx.beginPath();
          ctx.moveTo(ox * 1.25, -hl * 1.34);
          ctx.lineTo(ox * 1.25 - 3, -hl * 1.18);
          ctx.lineTo(ox * 1.25 + 3, -hl * 1.18);
          ctx.closePath(); outline(wa.light, 1.0);
        }
      }
    }

    
    if (p.whalesong && p.whalesong.evolved) {
      const branch = p.whalesong.variant === 'branch';
      const wa = WEAPON_ART.whalesong;
      const col = branch ? '#c8a8ff' : '#ffd98e';
      for (const sd of [-1, 1]) {
        const horn = () => {
          ctx.beginPath();
          ctx.moveTo(sd * hw * 0.35, -hl * 0.60);
          ctx.bezierCurveTo(sd * hw * 0.75, -hl * 1.05, sd * hw * 1.40, -hl * 1.10, sd * hw * 1.55, -hl * 0.72);
        };
        horn(); ink(6.0);
        horn(); ink(3.4, wa.light);
        ctx.beginPath(); ctx.ellipse(sd * hw * 1.55, -hl * 0.72, 4.2, 2.6, sd * 0.5, 0, Math.PI * 2);
        outline(wa.main, 1.4);
      }
      ctx.save();
      ctx.globalAlpha = 0.28 + 0.20 * pulse;
      for (let i = 0; i < 2; i++) {
        ctx.beginPath();
        ctx.arc(0, -hl * 0.40, hl * 0.58 + i * 8 + pulse * 2, -Math.PI * 0.80, -Math.PI * 0.20);
        ink(1.6, col);
      }
      ctx.restore();
    }

    
    if (p.trawl && p.trawl.evolved) {
      const col = ART.paper;
      for (const sd of [-1, 1]) {
        const dx = sd * hw * 0.36, dy = hl * 0.56;
        ring(dx, dy, 5.4, ART.woodLight, 1.8);
        ring(dx, dy, 2.2, ART.paper, 1.0);
        ctx.beginPath(); ctx.moveTo(dx, dy); ctx.lineTo(sd * hw * 1.06, hl * 0.96);
        ink(3.2);
        ctx.beginPath(); ctx.moveTo(dx, dy); ctx.lineTo(sd * hw * 1.06, hl * 0.96);
        ink(1.6, ART.woodLight);
      }
      const y0 = hl * 0.68, y1 = hl * 1.14;
      ctx.save();
      ctx.globalAlpha = 0.78;
      for (const sd of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(sd * hw * 0.46, y0); ctx.lineTo(sd * hw * 1.06, y1);
        ink(1.8);
        ctx.beginPath(); ctx.moveTo(sd * hw * 0.46, y0); ctx.lineTo(sd * hw * 1.06, y1);
        ink(0.8, col);
      }
      for (let i = 1; i <= 3; i++) {
        const k = i / 3;
        const halfw = hw * (0.46 + 0.68 * k), yy = y0 + (y1 - y0) * k;
        ctx.beginPath(); ctx.moveTo(-halfw, yy); ctx.lineTo(halfw, yy); ink(1.0, col);
      }
      for (const k of [-0.5, 0, 0.5]) {
        ctx.beginPath();
        ctx.moveTo(hw * 0.46 * k, y0);
        ctx.lineTo(hw * 1.06 * k, y1);
        ink(0.8, col);
      }
      for (const sd of [-1, 1]) ring(sd * hw * 1.06, y1, 2.6, ART.amberLight, 1.0);
      ctx.restore();
    }

    
    if (p.depthcharge && p.depthcharge.evolved) {
      const col = '#ffd98e';
      for (const sd of [-1, 1]) {
        const x = sd * hw * 0.62, y0 = -hl * 0.82, y1 = -hl * 0.48;
        ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x + sd * 4, y1);
        ink(4.8);
        ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x + sd * 4, y1);
        ink(2.4, ART.slate);
        for (let i = 0; i < 2; i++) {
          const cx = x + sd * (i * 4 + 2), cy = y0 + (y1 - y0) * (0.2 + i * 0.46);
          ctx.save();
          ctx.translate(cx, cy); ctx.rotate(sd * 0.30);
          ctx.beginPath(); ctx.ellipse(0, 0, 4.0, 6.0, 0, 0, Math.PI * 2);
          outline(WEAPON_ART.mine.main, 1.6);
          ctx.beginPath(); ctx.moveTo(-4, 0); ctx.lineTo(4, 0); ink(1.6, col);
          ctx.beginPath(); ctx.arc(0, 6, 1.4, 0, Math.PI * 2);
          ctx.fillStyle = col; ctx.fill();
          ctx.restore();
        }
      }
      ctx.beginPath();
      ctx.moveTo(-hw * 0.62, -hl * 0.60);
      ctx.quadraticCurveTo(0, -hl * 0.50, hw * 0.62, -hl * 0.60);
      ink(1.4);
    }

    
    if (p.cleaver && p.cleaver.evolved) {
      const col = '#ffe2a8';
      for (const sd of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(0, -hl * 0.82);
        ctx.lineTo(sd * hw * 0.72, -hl * 1.02);
        ink(3.8);
        ctx.beginPath();
        ctx.moveTo(0, -hl * 0.82);
        ctx.lineTo(sd * hw * 0.72, -hl * 1.02);
        ink(1.8, col);
        ctx.beginPath();
        ctx.arc(sd * hw * 0.36, -hl * 0.94, 9.0, sd > 0 ? -Math.PI * 0.86 : Math.PI * 0.14, sd > 0 ? -Math.PI * 0.14 : Math.PI * 0.86);
        ink(5.2);
        ctx.beginPath();
        ctx.arc(sd * hw * 0.36, -hl * 0.94, 9.0, sd > 0 ? -Math.PI * 0.86 : Math.PI * 0.14, sd > 0 ? -Math.PI * 0.14 : Math.PI * 0.86);
        ink(2.4, col);
      }
      ctx.save();
      ctx.globalAlpha = 0.34 + 0.16 * pulse;
      ctx.beginPath();
      ctx.arc(0, 0, hl * 1.06, -Math.PI * 0.72, -Math.PI * 0.28);
      ink(1.6, col);
      ctx.restore();
    }
    if (p.tether && p.tether.evolved) {
      const col = '#ffe2a8';
      for (const sd of [-1, 1]) {
        const wx = sd * hw * 0.74, wy = hl * 0.34;
        ring(wx, wy, 5.0, ART.woodDark, 1.8);
        ring(wx, wy, 2.5, col, 1.2);
        ctx.beginPath();
        ctx.arc(0, 0, hl * 0.92, sd > 0 ? -0.5 : Math.PI - 0.5, sd > 0 ? 0.5 : Math.PI + 0.5);
        ink(1.6, col);
      }
    }
    if (p.ricochet && p.ricochet.evolved) {
      const col = '#ffe2a8';
      for (const sd of [-1, 1]) {
        const bx = sd * hw * 0.70, by = hl * 0.42;
        ctx.beginPath();
        ctx.arc(bx, by, 6.8, sd > 0 ? -0.9 : Math.PI - 1.1, sd > 0 ? 1.3 : Math.PI + 1.1);
        ink(4.8);
        ctx.beginPath();
        ctx.arc(bx, by, 6.8, sd > 0 ? -0.9 : Math.PI - 1.1, sd > 0 ? 1.3 : Math.PI + 1.1);
        ink(2.2, col);
        ctx.beginPath();
        ctx.arc(bx, by, 10.4, sd > 0 ? -0.5 : Math.PI - 0.7, sd > 0 ? 0.9 : Math.PI + 0.7);
        ink(1.2, col);
      }
    }

    
    if (p.whaleoil && p.whaleoil.evolved) {
      for (const sd of [-1, 1]) {
        const tx = sd * hw * 0.78, ty = hl * 0.08;
        ctx.beginPath(); ctx.ellipse(tx, ty, 4.8, 7.2, 0, 0, Math.PI * 2);
        outline(ART.woodDark, 1.8);
        ctx.beginPath(); ctx.ellipse(tx, ty + 1, 2.7, 4.0, 0, 0, Math.PI * 2);
        outline(ART.amber, 1.0);
        ctx.beginPath(); ctx.moveTo(tx - 4.7, ty - 2); ctx.lineTo(tx + 4.7, ty - 2); ink(1.2, ART.paperLight);
        ctx.beginPath(); ctx.moveTo(tx - 4.7, ty + 2); ctx.lineTo(tx + 4.7, ty + 2); ink(1.2, ART.paperLight);
        ctx.beginPath();
        ctx.moveTo(tx, ty - 7);
        ctx.quadraticCurveTo(tx, -hl * 0.55, sd * hw * 0.28, -hl * 0.84);
        ink(3.0);
        ctx.beginPath();
        ctx.moveTo(tx, ty - 7);
        ctx.quadraticCurveTo(tx, -hl * 0.55, sd * hw * 0.28, -hl * 0.84);
        ink(1.4, ART.amber);
        ring(sd * hw * 0.28, -hl * 0.87, 3.0, ART.amberLight, 1.2);
      }
    }

    ctx.restore();
  }

  
  
  
  _lateenSail(ctx, my, sailW, sailLen, billow, flutter, t) {
    const w = sailW / 2;
    const l = sailLen;
    const belly = l * (0.18 + billow * 0.22) + flutter * l * 0.5;
    ctx.save();
    
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = '#03100f';
    ctx.beginPath();
    ctx.moveTo(0, my + 2);
    ctx.quadraticCurveTo(w * 0.9, my + l * 0.55, 0, my + l + 3);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
    
    ctx.beginPath();
    ctx.moveTo(0, my);
    ctx.quadraticCurveTo(w * 0.46, my + l * 0.42, 0, my + l);
    ctx.quadraticCurveTo(w * 0.9, my + l * 0.5 + belly * 0.3, w * 0.86, my + l * 0.3);
    ctx.closePath();
    ctx.fillStyle = ART.paperLight;
    ctx.fill();
    
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, my);
    ctx.quadraticCurveTo(w * 0.46, my + l * 0.42, 0, my + l);
    ctx.quadraticCurveTo(w * 0.9, my + l * 0.5 + belly * 0.3, w * 0.86, my + l * 0.3);
    ctx.closePath();
    ctx.clip();
    ctx.fillStyle = ART.paperDim;
    ctx.beginPath();
    ctx.moveTo(w * 0.08, my + l * 0.2);
    ctx.quadraticCurveTo(w * 0.8, my + l * 0.46 + belly * 0.2, w * 0.9, my + l * 0.34);
    ctx.lineTo(w * 0.7, my + l * 0.9);
    ctx.closePath();
    ctx.fill();
    
    ctx.fillStyle = shipHexA(ART.amber, 0.72);
    ctx.fillRect(0, my + l * 0.78, w * 0.52, Math.max(1.6, l * 0.055));
    ctx.strokeStyle = shipHexA(ART.ink, 0.34);
    ctx.lineWidth = 0.9;
    for (let i = 1; i <= 3; i++) {
      ctx.beginPath();
      ctx.moveTo(w * 0.06 * i, my + l * 0.82);
      ctx.lineTo(w * 0.22 + w * 0.06 * i, my + l * 0.42);
      ctx.stroke();
    }
    ctx.restore();
    ctx.beginPath();
    ctx.moveTo(0, my);
    ctx.quadraticCurveTo(w * 0.46, my + l * 0.42, 0, my + l);
    ctx.quadraticCurveTo(w * 0.9, my + l * 0.5 + belly * 0.3, w * 0.86, my + l * 0.3);
    ctx.closePath();
    ctx.strokeStyle = ART.ink;
    ctx.lineWidth = 2.4;
    ctx.stroke();
    
    ctx.strokeStyle = ART.ink;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, my - 3);
    ctx.lineTo(0, my + l + 2);
    ctx.stroke();
    ctx.strokeStyle = ART.woodLight;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, my + 1);
    ctx.lineTo(w * 0.72, my + l * 0.26);
    ctx.stroke();
    
    const fl = Math.sin(t * 5) * 0.5;
    ctx.fillStyle = ART.coral;
    ctx.beginPath();
    ctx.moveTo(0, my - 3);
    ctx.lineTo(w * 0.3 + fl, my - 1.5);
    ctx.lineTo(0, my + 1);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  _mastSail(ctx, my, sailW, sailLen, billow, flutter, flagT, torn = 0) {
    const sw = sailW / 2;
    const belly = sailLen * (0.16 + billow * 0.2) + flutter * sailLen * 0.6;
    
    const sailPath = () => {
      ctx.beginPath();
      ctx.moveTo(-sw, my);
      ctx.quadraticCurveTo(-sw * 0.99, my + sailLen * 0.5, -sw * 0.9, my + sailLen * 0.86);
      ctx.quadraticCurveTo(0, my + sailLen * 0.86 + belly, sw * 0.9, my + sailLen * 0.86);
      ctx.quadraticCurveTo(sw * 0.99, my + sailLen * 0.5, sw, my);
      ctx.closePath();
    };

    
    ctx.save();
    ctx.globalAlpha = 0.2;
    ctx.fillStyle = '#03100f';
    ctx.beginPath();
    ctx.moveTo(-sw * 0.98, my + sailLen * 0.1);
    ctx.quadraticCurveTo(0, my + sailLen * 0.98 + belly, sw * 0.98, my + sailLen * 0.1);
    ctx.quadraticCurveTo(0, my + sailLen * 0.55, -sw * 0.98, my + sailLen * 0.1);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    
    sailPath();
    ctx.fillStyle = ART.paper;
    ctx.fill();
    ctx.save();
    sailPath();
    ctx.clip();
    ctx.fillStyle = ART.paperLight;
    ctx.fillRect(-sw, my, sw * 2, sailLen * 0.34 + belly * 0.2);
    ctx.fillStyle = ART.paperDim;
    ctx.fillRect(-sw, my + sailLen * 0.62 + belly * 0.4, sw * 2, sailLen * 0.6 + belly);
    
    ctx.fillStyle = shipHexA(ART.amber, 0.72);
    ctx.fillRect(-sw, my + sailLen * 0.80 + belly * 0.3, sw * 2, Math.max(1.8, sailLen * 0.06));
    
    ctx.strokeStyle = shipHexA(ART.ink, 0.34);
    ctx.lineWidth = 0.9;
    for (let i = -3; i <= 3; i++) {
      const x = i * sw * 0.3;
      ctx.beginPath();
      ctx.moveTo(x, my + sailLen * 0.86 + belly * 0.45);
      ctx.lineTo(x + sw * 0.22, my + sailLen * 0.40);
      ctx.stroke();
    }
    
    ctx.strokeStyle = shipHexA(ART.ink, 0.30);
    ctx.lineWidth = 1.1;
    for (let i = -2; i <= 2; i++) {
      const x = i * sw * 0.4;
      ctx.beginPath();
      ctx.moveTo(x, my);
      ctx.quadraticCurveTo(x * 1.02, my + sailLen * 0.5, x * 1.08, my + sailLen * 0.96);
      ctx.stroke();
    }
    ctx.restore();
    sailPath();
    ctx.strokeStyle = ART.ink;
    ctx.lineWidth = 2.4;
    ctx.stroke();

    
    if (torn > 0) {
      ctx.save();
      sailPath();
      ctx.clip();
      const ty = my + sailLen * 0.46;
      ctx.fillStyle = 'rgba(16,12,8,0.85)';
      ctx.beginPath();
      ctx.moveTo(-sw * 0.62, ty);
      ctx.lineTo(-sw * 0.16, ty + sailLen * (0.1 + torn * 0.12));
      ctx.lineTo(-sw * 0.34, ty + sailLen * (0.26 + torn * 0.28));
      ctx.lineTo(-sw * 0.6, ty + sailLen * (0.18 + torn * 0.16));
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(232,222,196,0.4)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
      ctx.restore();
    }

    
    ctx.strokeStyle = ART.ink;
    ctx.lineWidth = 3.0;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-sw * 1.06, my);
    ctx.lineTo(sw * 1.06, my);
    ctx.stroke();
    ctx.strokeStyle = ART.woodLight;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-sw * 1.04, my - 0.7);
    ctx.lineTo(sw * 1.04, my - 0.7);
    ctx.stroke();
    ctx.lineCap = 'butt';

    
    ctx.fillStyle = ART.ink;
    ctx.beginPath();
    ctx.arc(0, my, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = ART.woodLight;
    ctx.beginPath();
    ctx.arc(-0.7, my - 0.7, 2.1, 0, Math.PI * 2);
    ctx.fill();

    
    const wave = Math.sin(flagT * 5) * 1.8;
    ctx.beginPath();
    ctx.moveTo(0, my - 3);
    ctx.quadraticCurveTo(5, my - 6.4, 8.4, my - 2.4 + wave * 0.5);
    ctx.quadraticCurveTo(4.6, my - 1 + wave * 0.3, 0, my - 1);
    ctx.closePath();
    ctx.fillStyle = ART.coral;
    ctx.fill();
    ctx.strokeStyle = ART.ink;
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  
  
  _drawHullMods(ctx, p, hl, hw, time) {
    const mods = p && p.hullMods;
    if (!mods) return;
    const t = time || 0;
    const pulse = 0.5 + 0.5 * Math.sin(t * 3.4);
    const ink = (lw = 1.8, col = ART.ink) => {
      ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke();
    };
    const fill = (col, lw = 1.8) => {
      ctx.fillStyle = col; ctx.fill(); ink(lw);
    };

    
    if (mods.ramBow) {
      ctx.beginPath();
      ctx.moveTo(-hw * 0.78, -hl * 0.56);
      ctx.lineTo(0, -hl * 1.34);
      ctx.lineTo(hw * 0.78, -hl * 0.56);
      ctx.quadraticCurveTo(0, -hl * 0.74, -hw * 0.78, -hl * 0.56);
      ctx.closePath(); fill('#5a6470', 2.2);
      ctx.beginPath();
      ctx.moveTo(0, -hl * 1.32); ctx.lineTo(0, -hl * 0.82);
      ink(1.8, '#ffcf8a');
      for (const sd of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(sd * hw * 0.34, -hl * 0.92);
        ctx.lineTo(sd * hw * 0.86, -hl * 1.06);
        ctx.lineTo(sd * hw * 0.56, -hl * 0.78);
        ctx.closePath(); fill('#ffcf8a', 1.4);
      }
    }

    
    if (mods.winchHook) {
      ctx.beginPath();
      ctx.arc(0, hl * 0.62, hw * 0.26, 0, Math.PI * 2);
      fill('#3a2a1c', 1.8);
      ctx.beginPath();
      ctx.arc(0, hl * 0.62, hw * 0.12, 0, Math.PI * 2);
      fill('#c8b0e0', 1.2);
      ctx.beginPath();
      ctx.moveTo(0, hl * 0.76);
      ctx.quadraticCurveTo(hw * 0.34, hl * 1.02, hw * 0.10, hl * 1.26);
      ink(2.4);
      ctx.beginPath();
      ctx.moveTo(0, hl * 0.76);
      ctx.quadraticCurveTo(hw * 0.34, hl * 1.02, hw * 0.10, hl * 1.26);
      ink(1.0, '#c8b0e0');
      ctx.beginPath();
      ctx.arc(hw * 0.10, hl * 1.28, hw * 0.12, 0.2, Math.PI * 1.25);
      ink(1.8, '#e0d0ff');
    }

    
    if (mods.launchDeck) {
      ctx.beginPath();
      ctx.moveTo(-hw * 0.64, hl * 0.04);
      ctx.lineTo(hw * 0.64, hl * 0.04);
      ink(3.4);
      ctx.beginPath();
      ctx.moveTo(-hw * 0.64, hl * 0.04);
      ctx.lineTo(hw * 0.64, hl * 0.04);
      ink(1.4, '#ffb56a');
      for (const sd of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(sd * hw * 0.64, hl * 0.04);
        ctx.lineTo(sd * hw * 0.80, hl * (-0.04 + 0.08 * pulse));
        ink(2.0, '#ffb56a');
      }
      ctx.beginPath();
      ctx.rect(-hw * 0.30, hl * 0.11, hw * 0.60, hl * 0.12);
      fill('#3a2a1c', 1.4);
    }

    
    if (mods.squallSail) {
      ctx.save();
      ctx.globalAlpha = 0.78;
      for (const sd of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(sd * hw * 0.18, -hl * 0.42);
        ctx.quadraticCurveTo(sd * hw * 0.52, -hl * 0.14, sd * hw * 0.30, hl * 0.18);
        ink(2.0, '#8fe8ff');
        ctx.beginPath();
        ctx.moveTo(sd * hw * 0.34, -hl * 0.44);
        ctx.quadraticCurveTo(sd * hw * 0.68, -hl * 0.16, sd * hw * 0.46, hl * 0.14);
        ink(1.2, '#dff6ff');
      }
      ctx.restore();
      
      for (let i = 0; i < 2; i++) {
        const yy = -hl * 0.06 + i * hl * 0.16;
        ctx.beginPath();
        ctx.moveTo(0, yy);
        ctx.quadraticCurveTo(hw * 0.44, yy - 3 + Math.sin(t * 7 + i) * 1.5, hw * 0.72, yy + 2);
        ctx.quadraticCurveTo(hw * 0.40, yy + 4, 0, yy + 2);
        ctx.closePath(); fill(i === 0 ? '#8fe8ff' : '#dff6ff', 1.2);
      }
    }

    
    if (mods.counterPlating) {
      for (const sd of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(sd * hw * 1.02, -hl * 0.34);
        ctx.lineTo(sd * hw * 1.20, -hl * 0.24);
        ctx.lineTo(sd * hw * 1.20, hl * 0.22);
        ctx.lineTo(sd * hw * 1.02, hl * 0.34);
        ctx.closePath(); fill('#4a3a26', 1.8);
        for (let i = 0; i < 3; i++) {
          const gy = -hl * 0.18 + i * hl * 0.18;
          ctx.beginPath();
          ctx.moveTo(sd * hw * 1.18, gy);
          ctx.lineTo(sd * hw * 1.42, gy + hl * 0.02);
          ink(2.2, '#ff9f7a');
        }
        ctx.globalAlpha = 0.5 + 0.35 * pulse;
        ctx.beginPath();
        ctx.moveTo(sd * hw * 1.04, -hl * 0.30);
        ctx.lineTo(sd * hw * 1.04, hl * 0.30);
        ink(1.2, '#ffcf8a');
        ctx.globalAlpha = 1;
      }
    }

    
    if (mods.ramBroadside) {
      for (const sd of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(sd * hw * 0.98, hl * 0.28);
        ctx.lineTo(sd * hw * 1.36, hl * 0.28);
        ink(4.0);
        ctx.beginPath();
        ctx.moveTo(sd * hw * 0.98, hl * 0.28);
        ctx.lineTo(sd * hw * 1.34, hl * 0.28);
        ink(1.8, '#ffd98e');
        ctx.beginPath();
        ctx.arc(sd * hw * 1.32, hl * 0.28, hw * 0.14, 0, Math.PI * 2);
        fill('#3a2a1c', 1.4);
        ctx.beginPath();
        ctx.moveTo(sd * hw * 1.10, hl * 0.28);
        ctx.quadraticCurveTo(sd * hw * 0.76, -hl * 0.24, sd * hw * 0.40, -hl * 0.54);
        ink(1.2, '#ffd98e');
      }
    }

    
    if (mods.wakeRudder) {
      ctx.beginPath();
      ctx.moveTo(-hw * 0.22, hl * 0.78);
      ctx.lineTo(0, hl * 1.16);
      ctx.lineTo(hw * 0.22, hl * 0.78);
      ctx.quadraticCurveTo(0, hl * 0.90, -hw * 0.22, hl * 0.78);
      ctx.closePath(); fill('#2f6f86', 1.8);
      ctx.beginPath();
      ctx.moveTo(0, hl * 0.84); ctx.lineTo(0, hl * 1.12);
      ink(1.4, '#a8e8f4');
      ctx.save();
      ctx.globalAlpha = 0.45 + 0.25 * pulse;
      for (let i = 0; i < 2; i++) {
        ctx.beginPath();
        ctx.arc(0, hl * 1.02, hw * (0.34 + i * 0.22), 0.15, Math.PI - 0.15);
        ink(1.4, '#8fd8f0');
      }
      ctx.restore();
    }

    
    if (mods.anchorPulse) {
      const ax = -hw * 0.48, ay = hl * 0.44;
      ctx.beginPath();
      ctx.moveTo(ax, ay - hl * 0.10);
      ctx.lineTo(ax, ay + hl * 0.06);
      ink(2.4);
      ctx.beginPath();
      ctx.moveTo(ax, ay - hl * 0.06);
      ctx.lineTo(ax - hw * 0.16, ay + hl * 0.02);
      ctx.moveTo(ax, ay - hl * 0.06);
      ctx.lineTo(ax + hw * 0.16, ay + hl * 0.02);
      ink(1.8, '#b8e8dc');
      ctx.beginPath();
      ctx.arc(ax, ay + hl * 0.08, hw * 0.20, 0.15, Math.PI - 0.15);
      ink(2.2, '#b8e8dc');
      ctx.save();
      ctx.globalAlpha = 0.4 + 0.3 * pulse;
      ctx.beginPath();
      ctx.arc(0, 0, hw * 1.16, 0, Math.PI * 2);
      ctx.strokeStyle = '#b8e8dc';
      ctx.lineWidth = 1.0;
      ctx.stroke();
      ctx.restore();
    }
  }

  
  _drawHullSkin(ctx, L, W, time) {
    const skins = CONFIG.ship.skins || [];
    const skin = skins[Math.max(0, Math.min(skins.length - 1, this.skinId | 0))];
    if (!skin || !skin.glow) return;
    const hl = L / 2, hw = W / 2;
    
    const trimCols = [ART.paper, ART.verdig, ART.coralLight, ART.amber];
    const trim = trimCols[Math.max(0, Math.min(trimCols.length - 1, this.skinId | 0))];
    const pulse = 0.5 + 0.5 * Math.sin(time * 2.1 + this.x * 0.01);
    ctx.save();
    
    ctx.strokeStyle = trim;
    ctx.globalAlpha = 0.42;
    ctx.lineWidth = 1.6;
    this._hullPath(ctx, hl * 0.99, hw * 0.99, 0.94);
    ctx.stroke();
    ctx.globalAlpha = skin.glow * (0.28 + 0.22 * pulse);
    ctx.lineWidth = 4;
    this._hullPath(ctx, hl * 0.99, hw * 0.99, 0.94);
    ctx.stroke();
    
    ctx.globalAlpha = 0.95;
    ctx.fillStyle = trim;
    const wave = Math.sin(time * 5) * 1.4;
    ctx.beginPath();
    ctx.moveTo(0, -hl * 0.2);
    ctx.lineTo(8, -hl * 0.2 + 2 + wave * 0.4);
    ctx.lineTo(0, -hl * 0.2 + 5);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = ART.ink;
    ctx.lineWidth = 1;
    ctx.stroke();
    
    ctx.globalAlpha = 0.3 + 0.35 * pulse;
    ctx.fillStyle = trim;
    ctx.beginPath();
    ctx.arc(0, hl * 0.62, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  
  _drawMasteryPaint(ctx, L, W, time) {
    const col = this.masteryPaint;
    if (!col) return;
    const hl = L / 2, hw = W / 2;
    const pulse = 0.5 + 0.5 * Math.sin(time * 2.4 + this.x * 0.01);
    ctx.save();
    ctx.strokeStyle = col;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 1.4;
    this._hullPath(ctx, hl * 0.99, hw * 0.99, 0.9);
    ctx.stroke();
    ctx.globalAlpha = 0.18 + 0.16 * pulse;
    ctx.lineWidth = 4.5;
    this._hullPath(ctx, hl * 0.99, hw * 0.99, 0.9);
    ctx.stroke();
    
    ctx.globalAlpha = 0.95;
    ctx.fillStyle = col;
    const wave = Math.sin(time * 5) * 1.4;
    ctx.beginPath();
    ctx.moveTo(0, -hl * 0.2);
    ctx.lineTo(8, -hl * 0.2 + 2 + wave * 0.4);
    ctx.lineTo(0, -hl * 0.2 + 5);
    ctx.closePath();
    ctx.fill();
    
    ctx.globalAlpha = 0.35 + 0.35 * pulse;
    ctx.beginPath();
    ctx.arc(0, hl * 0.62, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  
  _hullPath(ctx, hl, hw, k) {
    const l = hl * k, w = hw * k;
    ctx.beginPath();
    ctx.moveTo(0, -l);
    ctx.bezierCurveTo(w * 0.9, -l * 0.52, w, -l * 0.1, w * 0.86, l * 0.42);
    ctx.quadraticCurveTo(w * 0.72, l * 0.86, 0, l * 0.9);
    ctx.quadraticCurveTo(-w * 0.72, l * 0.86, -w * 0.86, l * 0.42);
    ctx.bezierCurveTo(-w, -l * 0.1, -w * 0.9, -l * 0.52, 0, -l);
    ctx.closePath();
  }
}


function _drawIcebreakerLook(ctx, hl, hw, stage, time) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const k = stage >= 2 ? 1 : 0.72;
  
  if (stage >= 2) {
    for (const sx of [-1, 1]) {
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 4.6;
      ctx.beginPath();
      ctx.moveTo(sx * hw * 0.66, -hl * 0.58);
      ctx.lineTo(sx * hw * 0.72, hl * 0.42);
      ctx.stroke();
      ctx.strokeStyle = ART.verdig;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(sx * hw * 0.66, -hl * 0.58);
      ctx.lineTo(sx * hw * 0.72, hl * 0.42);
      ctx.stroke();
      ctx.fillStyle = ART.amber;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(sx * hw * 0.68, (-hl * 0.44) + i * hl * 0.34, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  
  const blade = stage >= 3 ? hl * 0.62 : stage >= 2 ? hl * 0.48 : hl * 0.26;
  ctx.beginPath();
  ctx.moveTo(0, -hl - blade);
  ctx.lineTo(hw * 0.42, -hl * 0.78);
  ctx.lineTo(hw * 0.26, -hl * 0.54);
  ctx.lineTo(-hw * 0.26, -hl * 0.54);
  ctx.lineTo(-hw * 0.42, -hl * 0.78);
  ctx.closePath();
  ctx.fillStyle = ART.ice;
  ctx.fill();
  inkStroke(ctx, 2.4, ART.ink);
  
  ctx.strokeStyle = ART.paperLight;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(0, -hl - blade + 2);
  ctx.lineTo(0, -hl * 0.58);
  ctx.stroke();
  ctx.strokeStyle = ART.amber;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-hw * 0.38, -hl * 0.76);
  ctx.lineTo(hw * 0.38, -hl * 0.76);
  ctx.stroke();
  if (stage >= 2) {
    for (const sx of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(sx * hw * 0.34, -hl * 0.58);
      ctx.lineTo(sx * hw * 0.78, -hl * 0.50);
      ctx.lineTo(sx * hw * 0.58, -hl * 0.38);
      ctx.closePath();
      ctx.fillStyle = ART.iceLight;
      ctx.fill();
      inkStroke(ctx, 1.6, ART.ink);
    }
  }
  if (stage >= 3) {
    
    for (const sx of [-1, 1]) {
      for (let i = 0; i < 2; i++) {
        const yy = -hl * 0.18 + i * hl * 0.36;
        ctx.beginPath();
        ctx.moveTo(sx * hw * 0.98, yy - 5);
        ctx.lineTo(sx * hw * 1.22, yy);
        ctx.lineTo(sx * hw * 0.98, yy + 6);
        ctx.closePath();
        ctx.fillStyle = ART.iceLight;
        ctx.fill();
        inkStroke(ctx, 1.6, ART.ink);
      }
    }
  }
  
  const wave = Math.sin(time * 5) * 1.4;
  ctx.beginPath();
  ctx.moveTo(0, -hl * 0.84);
  ctx.lineTo(hw * 0.54, -hl * 0.78 + wave * 0.4);
  ctx.lineTo(0, -hl * 0.72);
  ctx.closePath();
  ctx.fillStyle = ART.verdigLight;
  ctx.fill();
  inkStroke(ctx, 1.3, ART.ink);
  ctx.restore();
}

function _drawFisherLook(ctx, hl, hw, stage, time) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const pulse = 0.5 + 0.5 * Math.sin(time * 5.2);
  
  const fireAt = (x, y, k) => {
    ctx.fillStyle = ART.ink;
    ctx.beginPath(); ctx.ellipse(x, y + 2, 8 * k, 4 * k, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = ART.wood;
    ctx.beginPath(); ctx.ellipse(x, y, 7 * k, 3.4 * k, 0, 0, Math.PI * 2); ctx.fill();
    inkStroke(ctx, 1.4, ART.ink);
    for (let i = 0; i < 3; i++) {
      const fl = Math.sin(time * 9 + i * 1.8) * 2.2 * k;
      ctx.beginPath();
      ctx.moveTo(x + (i - 1) * 4.2 * k, y - 2 * k);
      ctx.quadraticCurveTo(x + (i - 1) * 4.8 * k + fl, y - (10 + i * 2) * k, x + (i - 1) * 3.4 * k, y - (18 + i * 3) * k);
      ctx.quadraticCurveTo(x + (i - 1) * 1.6 * k, y - 8 * k, x + (i - 1) * 1.4 * k, y - 2 * k);
      ctx.closePath();
      ctx.fillStyle = i === 1 ? ART.amberLight : (i === 0 ? ART.amber : ART.coral);
      ctx.fill();
      inkStroke(ctx, 1.0, ART.ink);
    }
    lampTicks(ctx, x, y - 12 * k, 12 * k, ART.amberLight, 0.42 + 0.22 * pulse, 1.3);
  };
  
  fireAt(hw * 0.5, hl * 0.56, stage >= 3 ? 1.15 : 0.95);
  
  if (stage >= 2) {
    for (const sx of [-1, 1]) {
      const x0 = sx * hw * 0.88;
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(x0, -hl * 0.28); ctx.lineTo(x0, hl * 0.26); ctx.stroke();
      ctx.strokeStyle = ART.woodLight;
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(x0, -hl * 0.28); ctx.lineTo(x0, hl * 0.26); ctx.stroke();
      
      ctx.strokeStyle = shipHexA(ART.paper, 0.62);
      ctx.lineWidth = 1.0;
      for (let i = 0; i < 3; i++) {
        const yy = -hl * 0.2 + i * hl * 0.16;
        ctx.beginPath(); ctx.moveTo(x0, yy); ctx.lineTo(x0 + sx * hw * 0.34, yy + hl * 0.06); ctx.stroke();
      }
      for (let i = 0; i < 2; i++) {
        const xx = x0 + sx * hw * (0.14 + i * 0.16);
        ctx.beginPath(); ctx.moveTo(xx, -hl * 0.24); ctx.lineTo(xx, hl * 0.24); ctx.stroke();
      }
      ctx.fillStyle = ART.amber;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath(); ctx.arc(x0 + sx * hw * 0.34, -hl * 0.2 + i * hl * 0.16 + hl * 0.06, 1.7, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  
  if (stage >= 3) {
    fireAt(0, -hl * 0.74, 0.8);
    const wave = Math.sin(time * 5) * 1.4;
    ctx.beginPath();
    ctx.moveTo(0, -hl * 0.86);
    ctx.lineTo(hw * 0.46, -hl * 0.80 + wave * 0.4);
    ctx.lineTo(0, -hl * 0.74);
    ctx.closePath();
    ctx.fillStyle = ART.coral;
    ctx.fill();
    inkStroke(ctx, 1.2, ART.ink);
  }
  ctx.restore();
}

function lerpAngle(a, b, t) {
  let d = b - a;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  return a + d * t;
}
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
