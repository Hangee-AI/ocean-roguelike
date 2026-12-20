


import { CONFIG } from './config.js';
import { fishDamageMul } from './content.js';
import { ACTION } from './actionconfig.js';
import { E1 } from './ui.js';
import { COLOR as C, alpha as tokAlpha } from './design/tokens.js';
import { cutPath as inkCut, brassNail, brassTicks } from './design/components.js';
import { theme } from './theme.js';

const TWO_PI = Math.PI * 2;
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const BUFFER_MS = (ACTION.inputBuffer && ACTION.inputBuffer.ms) || 100;
const nowMs = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());


function snapText(ctx, text, x, y, maxW) {
  const sx = Math.round(x);
  const sy = Math.round(y);
  if (maxW === undefined) ctx.fillText(text, sx, sy);
  else ctx.fillText(text, sx, sy, maxW);
}


function statePaper(ctx, b, text, tone = 'ready') {
  const h = 16;
  ctx.font = `bold 10px ${theme().font}`;
  const w = Math.min(96, Math.max(54, Math.ceil(ctx.measureText(String(text)).width) + 18));
  const x = Math.round(b.x - w / 2), y = Math.round(b.y + b.r + 4);
  const accent = tone === 'ready' ? C.brass : tone === 'danger' ? C.cinnabar : C.brassDim;
  inkCut(ctx, { x, y: y + 1.5, w, h }, 3);
  ctx.fillStyle = tokAlpha(C.shadow, 0.3);
  ctx.fill();
  inkCut(ctx, { x, y, w, h }, 3);
  ctx.fillStyle = tokAlpha(C.ink2, 0.9);
  ctx.fill();
  ctx.strokeStyle = tokAlpha(accent, 0.72);
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = accent;
  ctx.fillRect(x + 1.5, y + 4, 2, h - 8);
  ctx.fillStyle = tone === 'danger' ? C.cinnabarHi : (tone === 'ready' ? C.bone : C.boneDim);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  snapText(ctx, text, b.x + 3, y + h / 2 + 0.5, w - 12);
}




export function controlLayout(w, h, playerId = 0, count = 1, scheme = 'streamlined') {
  const legacy = scheme === 'legacy';
  if (count > 1) {
    const sx = w / 2 + (playerId === 0 ? -150 : 150);
    if (legacy) {
      if (w < 520) {
        
        const x = playerId === 0 ? 44 : w - 44;
        return {
          dash: { x, y: h - 178, r: 20 },
          charge: { x, y: h - 118, r: 21 },
          skill: { x, y: h - 54, r: 24 },
        };
      }
      const sy = h - 64;
      return {
        dash: { x: sx - 34, y: sy - 70, r: 22 },
        charge: { x: sx + 34, y: sy - 70, r: 26 },
        skill: { x: sx, y: h - 64, r: 31 },
      };
    }
    
    if (w < 520) {
      const x = playerId === 0 ? 44 : w - 44;
      return {
        dash: { x, y: h - 136, r: 22 },
        charge: null,
        skill: { x, y: h - 62, r: 26 },
      };
    }
    return {
      dash: { x: sx - 34, y: h - 136, r: 22 },
      charge: null,
      skill: { x: sx, y: h - 64, r: 28 },
    };
  }
  if (legacy) {
    
    if (w >= 520) {
      return {
        dash: { x: w - 104, y: h - 48, r: 24 },
        charge: { x: w - 40, y: h - 52, r: 28 },
        skill: { x: 84, y: h - 78, r: 31 },
      };
    }
    return {
      dash: { x: w - 152, y: h - 52, r: 24 },
      charge: { x: w - 72, y: h - 156, r: 28 },
      skill: { x: 84, y: h - 78, r: 31 },
    };
  }
  
  if (w >= 520) {
    return {
      dash: { x: w - 126, y: h - 58, r: 24 },
      charge: null,
      skill: { x: w - 52, y: h - 60, r: 28 },
    };
  }
  return {
    dash: { x: w - 152, y: h - 58, r: 24 },
    charge: null,
    skill: { x: w - 64, y: h - 74, r: 28 },
  };
}


export function actionButtons(w, h, playerId = 0, count = 1, scheme = 'streamlined') {
  return controlLayout(w, h, playerId, count, scheme);
}


function segCircle(x0, y0, x1, y1, cx, cy, r) {
  const dx = x1 - x0, dy = y1 - y0;
  const len2 = dx * dx + dy * dy;
  let t = len2 > 0.0001 ? ((cx - x0) * dx + (cy - y0) * dy) / len2 : 0;
  t = Math.max(0, Math.min(1, t));
  const px = x0 + dx * t, py = y0 + dy * t;
  const ex = px - cx, ey = py - cy;
  return ex * ex + ey * ey <= r * r;
}

export class Actions {
  constructor(ship, scheme = 'streamlined') {
    this.ship = ship;
    this.scheme = scheme === 'legacy' ? 'legacy' : 'streamlined';
    this.legacy = this.scheme === 'legacy';
    this.dashCd = 0;
    this.dashDeny = 0;
    this.dashWakeAcc = 0;
    this.charging = false;
    this.chargeT = 0;
    this.chargeCd = 0;
    this.chargeDeny = 0;
    this.fullNoted = false;
    
    this.autoCharge = 0;
    this.autoCd = 0;
    this.aimAngle = ship.angle;
    this.aimManual = false;
    this.originX = 0;
    this.originY = 0;
    this.touchId = null;
    this.shots = [];
    this.time = 0;
    this.stats = { dash: 0, chargeShots: 0, chargeHits: 0, chargeKills: 0, dashBuffered: 0, chargeBuffered: 0 };
    
    
    this.dashAt = -1;
    this.dashCount = 0;
    this._dashBuf = null;
    this._chargeBuf = null;
  }

  _consumeBuffer(tag) {
    const b = tag === 'dash' ? this._dashBuf : this._chargeBuf;
    if (!b) return false;
    if (tag === 'dash') this._dashBuf = null; else this._chargeBuf = null;
    return true;
  }

  
  
  speedMul() {
    return this.legacy && this.charging ? ACTION.charge.moveMul : 1;
  }

  alive(player) {
    return !!player && !player.wreck && player.ship && player.ship.hp > 0;
  }

  tryDash(game, player, angle) {
    if (!this.alive(player)) return false;
    if (this.dashCd > 0) {
      if (this.dashCd <= BUFFER_MS / 1000) {
        this._dashBuf = { angle: Number.isFinite(angle) ? angle : null, until: nowMs() + BUFFER_MS };
        this.stats.dashBuffered++;
      }
      this.dashDeny = 0.22;
      return false;
    }
    return this._executeDash(game, player, angle);
  }

  _executeDash(game, player, angle) {
    if (!this.alive(player)) return false;
    this._consumeBuffer('dash');
    if (this.charging) this.cancelCharge();
    const s = this.ship;
    const a = Number.isFinite(angle) ? angle : s.angle;
    this.dashCd = ACTION.dash.cooldown;
    this.dashDeny = 0;
    this.dashAt = this.time;
    this.dashCount++;
    s.dashT = ACTION.dash.duration;
    s.dashSpeed = ACTION.dash.speed;
    s.dashAngle = a;
    s.invincible = Math.max(s.invincible || 0, ACTION.dash.invincible);
    this.dashWakeAcc = 0;
    this.stats.dash++;
    if (game) {
      if (game.vfx) {
        game.vfx.splash(s.x, s.y, 0.75, a);
        game.vfx.shock(s.x, s.y, 46, C.bone, 0.36);
      }
      if (game.camera) game.camera.punch(0.012);
      
      if (game.sound) game.sound.play('jump');
    }
    return true;
  }

  startCharge(player, touchX = 0, touchY = 0, touchId = null) {
    if (!this.alive(player)) return false;
    if (this.charging) return false;
    if (this.chargeCd > 0) {
      if (this.chargeCd <= BUFFER_MS / 1000) {
        this._chargeBuf = { touchX, touchY, touchId, until: nowMs() + BUFFER_MS };
        this.stats.chargeBuffered++;
      }
      this.chargeDeny = 0.22;
      return false;
    }
    return this._beginCharge(player, touchX, touchY, touchId);
  }

  _beginCharge(player, touchX = 0, touchY = 0, touchId = null) {
    if (!this.alive(player)) return false;
    if (this.charging) return false;
    this._consumeBuffer('charge');
    this.charging = true;
    this.chargeT = 0;
    this.fullNoted = false;
    this.aimManual = false;
    this.aimAngle = this.ship.angle;
    this.originX = touchX;
    this.originY = touchY;
    this.touchId = touchId;
    this.chargeDeny = 0;
    this.stats.chargeStarted = (this.stats.chargeStarted || 0) + 1;
    return true;
  }

  aimDrag(x, y, touchId = null) {
    if (!this.charging) return;
    if (touchId !== null && this.touchId !== null && touchId !== this.touchId) return;
    const dx = x - this.originX, dy = y - this.originY;
    if (Math.hypot(dx, dy) < ACTION.charge.aimDragMin) {
      this.aimManual = false;
      return;
    }
    this.aimAngle = Math.atan2(dy, dx);
    this.aimManual = true;
  }

  
  _fireCharge(game, player, angle, k) {
    const s = this.ship;
    const a = angle;
    const dmg = ACTION.charge.damageMin + (ACTION.charge.damageMax - ACTION.charge.damageMin) * k;
    const bx = s.x + Math.cos(a) * 26;
    const by = s.y + Math.sin(a) * 26;
    this.shots.push({
      x: bx, y: by, px: bx, py: by,
      vx: Math.cos(a) * ACTION.charge.speed,
      vy: Math.sin(a) * ACTION.charge.speed,
      life: ACTION.charge.life,
      damage: dmg,
      hits: 0,
      full: k >= 0.995,
      hitSet: new Set(),
      bossHit: false,
    });
    this.stats.chargeShots++;
    if (game) {
      if (game.vfx) {
        game.vfx.fire(s.x, s.y, a, { evo: k >= 0.995 });
        game.vfx.shock(bx, by, 30 + 26 * k, C.bone, 0.32);
      }
      if (game.camera) {
        game.camera.addShake(k >= 0.995 ? 3.2 : 1.8);
        game.camera.punch(0.01 + 0.018 * k);
      }
      if (game.sound) {
        game.sound.play('cannon');
        
        if (k >= 0.995) game.sound.play('bossSweep');
      }
    }
    return true;
  }

  releaseCharge(game, player, touchId = null) {
    if (!this.charging) return false;
    if (touchId !== null && this.touchId !== null && touchId !== this.touchId) return false;
    const k = clamp01(this.chargeT / ACTION.charge.holdFull);
    const minOk = this.chargeT >= ACTION.charge.minHold;
    this.charging = false;
    this.chargeT = 0;
    this.touchId = null;
    if (!minOk || !this.alive(player)) return false;
    this.chargeCd = ACTION.charge.cooldown;
    const a = this.aimManual ? this.aimAngle : this.ship.angle;
    return this._fireCharge(game, player, a, k);
  }

  cancelCharge() {
    this.charging = false;
    this.chargeT = 0;
    this.touchId = null;
    this.fullNoted = false;
    this._chargeBuf = null;
  }

  
  cancelAll() {
    this.cancelCharge();
    this.autoCharge = 0;
    this.autoCd = 0;
    this.dashCd = 0;
    this.dashDeny = 0;
    this.chargeCd = 0;
    this.chargeDeny = 0;
    this.dashAt = -1;
    this._dashBuf = null;
    this._chargeBuf = null;
    this.shots.length = 0;
  }

  update(dt, game, player) {
    this.time += dt;
    if (this.dashCd > 0) this.dashCd = Math.max(0, this.dashCd - dt);
    if (this.dashDeny > 0) this.dashDeny = Math.max(0, this.dashDeny - dt);
    if (this.chargeCd > 0) this.chargeCd = Math.max(0, this.chargeCd - dt);
    if (this.chargeDeny > 0) this.chargeDeny = Math.max(0, this.chargeDeny - dt);

    if (!this.alive(player)) {
      this.cancelAll();
      return;
    }

    
    if (this._dashBuf) {
      const now = nowMs();
      if (now > this._dashBuf.until) this._dashBuf = null;
      else if (this.dashCd <= 0) {
        const angle = this._dashBuf.angle;
        this._executeDash(game, player, angle);
      }
    }
    if (this._chargeBuf) {
      const now = nowMs();
      if (now > this._chargeBuf.until) this._chargeBuf = null;
      else if (this.chargeCd <= 0 && !this.charging) {
        const b = this._chargeBuf;
        this._beginCharge(player, b.touchX, b.touchY, b.touchId);
      }
    }


    if (!this.legacy) {
      if (this.autoCd > 0) {
        this.autoCd = Math.max(0, this.autoCd - dt);
      } else if (this.autoCharge < 1) {
        this.autoCharge = Math.min(1, this.autoCharge + dt / ACTION.charge.autoFullTime);
      }
      if (this.autoCharge >= 1) {
        this.autoCharge = 0;
        this.autoCd = ACTION.charge.cooldown;
        this._fireCharge(game, player, this.ship.angle, 1);
      }
    }

    
    if (this.ship.dashT > 0 && game) {
      this.dashWakeAcc += dt;
      while (this.dashWakeAcc >= ACTION.dash.wakeEvery) {
        this.dashWakeAcc -= ACTION.dash.wakeEvery;
        this._dashWake(game);
      }
    }

    if (this.charging) {
      this.chargeT = Math.min(ACTION.charge.holdFull, this.chargeT + dt);
      if (!this.fullNoted && this.chargeT >= ACTION.charge.holdFull) {
        this.fullNoted = true;
        if (game) {
          if (game.vfx) game.vfx.shock(this.ship.x, this.ship.y, 58, ACTION.ui.fullColor, 0.42);
          if (game.camera) game.camera.punch(0.008);
          
          if (game.sound) game.sound.play('item');
        }
      }
      
      if (!this.aimManual) this.aimAngle = this.ship.angle;
    }

    this._updateShots(dt, game, player);
  }

  _dashWake(game) {
    if (!game._takeWake || !game.wakeParticles) return;
    const s = this.ship;
    const back = s.angle + Math.PI;
    const w = game._takeWake();
    w.x = s.x + Math.cos(back) * 18;
    w.y = s.y + Math.sin(back) * 18;
    w.vx = Math.cos(back) * 26;
    w.vy = Math.sin(back) * 26;
    w.r = 4.2 + 2.4 * Math.abs(Math.sin(s.x * 0.05 + s.y * 0.03));
    w.t = 0.5;
    w.bow = false;
    game.wakeParticles.push(w);
  }

  _updateShots(dt, game, player) {
    if (!this.shots.length) return;
    const fishes = (game.fishSchool && game.fishSchool.fishes) || [];
    const map = game.mapGen && game.mapGen.map;
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const b = this.shots[i];
      b.px = b.x;
      b.py = b.y;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      let dead = b.life <= 0;
      if (map && (b.x < 0 || b.y < 0 || b.x > map.width || b.y > map.height)) dead = true;

      if (!dead) {
        for (const f of fishes) {
          if (f.dead || b.hitSet.has(f)) continue;
          if (!segCircle(b.px, b.py, b.x, b.y, f.x, f.y, ACTION.charge.radius + f.radius)) continue;
          b.hitSet.add(f);
          const armored = f.kind === 'armored' || (f.kind === 'elite' && f.affix === 'shell');
          
          const mul = armored ? ACTION.charge.armoredMul : fishDamageMul(f);
          const dmg = b.damage * mul;
          f.hp -= dmg;
          f.hitFlash = 1;
          f.scared = Math.max(f.scared || 0, 0.9);
          b.hits++;
          this.stats.chargeHits++;
          if (f.hp <= 0 && !f.dead) {
            f.dead = true;
            this.stats.chargeKills++;
            game.events.push({
              type: 'kill', x: f.x, y: f.y, score: CONFIG.fish.score, kind: f.kind,
              playerId: player.id, xp: (CONFIG.fish.kinds[f.kind] || {}).xp || 1,
              damage: Math.round(dmg), src: 'charge',
            });
          } else {
            game.events.push({ type: 'hit', x: f.x, y: f.y, damage: Math.round(dmg), src: 'charge', playerId: player.id });
          }
          if (b.hits >= ACTION.charge.pierce) { dead = true; break; }
        }
      }

      
      const boss = game.boss;
      if (!dead && !b.bossHit && boss && boss.active && boss.state === 'recover'
        && Math.hypot(boss.x - this.ship.x, boss.y - this.ship.y) <= ACTION.charge.bossRange) {
        if (segCircle(b.px, b.py, b.x, b.y, boss.x, boss.y, 104)) {
          b.bossHit = true;
          b.hits++;
          boss.hp = Math.max(0, boss.hp - b.damage);
          boss.pendingShake = Math.max(boss.pendingShake || 0, 7);
          game.events.push({
            type: 'hit', x: boss.x, y: boss.y, damage: Math.round(b.damage),
            src: 'charge', playerId: player.id, boss: true,
          });
          if (b.hits >= ACTION.charge.pierce) dead = true;
        }
      }

      if (dead) this.shots.splice(i, 1);
    }
  }

  
  renderWorld(ctx, cam, time) {
    const s = this.ship;
    if (this.charging) {
      const k = clamp01(this.chargeT / ACTION.charge.holdFull);
      const a = this.aimAngle;
      const sx = s.x - cam.x, sy = s.y - cam.y;
      const len = 220 + 280 * k;
      ctx.save();
      ctx.globalAlpha = 0.18 + 0.5 * k;
      ctx.strokeStyle = k >= 0.995 ? ACTION.ui.fullColor : tokAlpha(C.bone, 0.9);
      ctx.lineWidth = 1.2 + 2.2 * k;
      ctx.setLineDash([9, 8]);
      ctx.lineDashOffset = -time * 70;
      ctx.beginPath();
      ctx.moveTo(sx + Math.cos(a) * 24, sy + Math.sin(a) * 24);
      ctx.lineTo(sx + Math.cos(a) * len, sy + Math.sin(a) * len);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 0.10 + 0.10 * k;
      ctx.fillStyle = k >= 0.995 ? ACTION.ui.fullColor : C.bone;
      ctx.beginPath();
      ctx.arc(sx, sy, 18 + 10 * k, 0, TWO_PI);
      ctx.fill();
      ctx.restore();
    }

    
    if (!this.legacy && s.hp > 0) {
      const sx = s.x - cam.x, sy = s.y - cam.y;
      const k = clamp01(this.autoCharge);
      const cooling = this.autoCd > 0;
      if (k > 0.015 || cooling) {
        const r = 30;
        ctx.save();
        ctx.lineCap = 'round';
        
        ctx.globalAlpha = 0.32;
        ctx.strokeStyle = tokAlpha(C.inkWash, 0.85);
        ctx.lineWidth = 4.2;
        ctx.beginPath();
        ctx.arc(sx, sy, r, -Math.PI / 2, -Math.PI / 2 + TWO_PI * (cooling ? 0 : k));
        ctx.stroke();
        ctx.globalAlpha = cooling ? 0.22 : 0.38 + 0.42 * k;
        ctx.strokeStyle = k >= 0.995 ? ACTION.ui.fullColor : ACTION.ui.chargeColor;
        ctx.lineWidth = 1.6 + 0.9 * k;
        ctx.beginPath();
        ctx.arc(sx, sy, r, -Math.PI / 2, -Math.PI / 2 + TWO_PI * (cooling ? 0 : k));
        ctx.stroke();
        ctx.restore();
      }
    }

    if (s.dashT > 0) {
      const sx = s.x - cam.x, sy = s.y - cam.y;
      const a = s.dashAngle;
      ctx.save();
      ctx.globalAlpha = 0.28;
      ctx.strokeStyle = C.bone;
      ctx.lineWidth = 2;
      for (let i = -1; i <= 1; i += 2) {
        ctx.beginPath();
        ctx.moveTo(sx + Math.cos(a + i * 0.35) * 20, sy + Math.sin(a + i * 0.35) * 20);
        ctx.lineTo(sx + Math.cos(a) * 64 + i * 8, sy + Math.sin(a) * 64 + i * 8);
        ctx.stroke();
      }
      ctx.restore();
    }

    for (const b of this.shots) {
      const px = b.x - cam.x, py = b.y - cam.y;
      const a = Math.atan2(b.vy, b.vx);
      const k = clamp01(b.damage / ACTION.charge.damageMax);
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(a);
      
      ctx.globalAlpha = 0.22;
      ctx.strokeStyle = k >= 0.99 ? ACTION.ui.fullColor : C.bone;
      ctx.lineWidth = 3 + 2 * k;
      ctx.beginPath();
      ctx.moveTo(-66, 0);
      ctx.lineTo(-8, 0);
      ctx.stroke();
      
      ctx.globalAlpha = 0.95;
      ctx.fillStyle = C.ink2;
      ctx.beginPath();
      ctx.moveTo(18, 0);
      ctx.lineTo(-10, -5);
      ctx.lineTo(-18, 0);
      ctx.lineTo(-10, 5);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 0.85;
      ctx.strokeStyle = k >= 0.99 ? ACTION.ui.fullColor : C.bone;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(18, 0);
      ctx.lineTo(-10, -5);
      ctx.lineTo(-18, 0);
      ctx.lineTo(-10, 5);
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }
  }

  
  renderUI(ctx, w, h, player, count = 1) {
    const b = controlLayout(w, h, player.id, count, this.scheme);
    const dead = !!player.wreck || !player.ship || player.ship.hp <= 0;
    const time = this.time;
    const tint = count > 1 && player.id === 1 ? E1.paper : E1.accentHi;
    const tag = count > 1 ? `P${player.id + 1}` : '';
    this._renderDashButton(ctx, b.dash, dead, time, tint, tag);
    if (this.legacy && b.charge) this._renderChargeButton(ctx, b.charge, dead, time, tag);
  }

  _renderDashButton(ctx, b, dead, time, tint = ACTION.ui.dashColor, tag = '') {
    const cd = this.dashCd;
    const ready = !dead && cd <= 0.001;
    const k = 1 - clamp01(cd / ACTION.dash.cooldown);
    const pulse = 0.5 + 0.5 * Math.sin(time * 5.2 + 1.1);
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.fillStyle = C.ink2;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, TWO_PI);
    ctx.fill();
    ctx.strokeStyle = tokAlpha(C.brass, 0.72);
    ctx.lineWidth = 1.2;
    ctx.stroke();
    
    ctx.strokeStyle = tokAlpha(C.brass, 0.5);
    ctx.lineWidth = 1;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const r1 = b.r - 4.5, r2 = b.r - (i % 3 === 0 ? 0.5 : 1.8);
      ctx.beginPath();
      ctx.moveTo(b.x + Math.cos(a) * r1, b.y + Math.sin(a) * r1);
      ctx.lineTo(b.x + Math.cos(a) * r2, b.y + Math.sin(a) * r2);
      ctx.stroke();
    }
    if (this.dashDeny > 0) {
      ctx.globalAlpha = 0.5 + 0.45 * (this.dashDeny / 0.22);
      ctx.strokeStyle = E1.danger;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r + 2, 0, TWO_PI);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.lineWidth = 3;
    ctx.strokeStyle = tokAlpha(C.brass, 0.28);
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r - 2.5, 0, TWO_PI);
    ctx.stroke();
    ctx.strokeStyle = dead ? tokAlpha(C.boneFaint, 0.22) : ready ? tint : E1.accentA(0.6);
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r - 2.5, -Math.PI / 2, -Math.PI / 2 + TWO_PI * k);
    ctx.stroke();

    
    ctx.save();
    ctx.globalAlpha = dead ? 0.28 : ready ? 1 : 0.5;
    ctx.strokeStyle = dead ? E1.dim : ready ? tint : E1.inkSoft;
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    for (let i = 0; i < 2; i++) {
      const ox = -6 + i * 9;
      ctx.beginPath();
      ctx.moveTo(b.x + ox, b.y - 7);
      ctx.lineTo(b.x + ox + 8, b.y);
      ctx.lineTo(b.x + ox, b.y + 7);
      ctx.stroke();
    }
    ctx.restore();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (dead) {
      ctx.fillStyle = E1.danger;
      ctx.font = `bold 10px ${theme().font}`;
      snapText(ctx, '冲 刺', b.x, b.y - b.r + 8);
      statePaper(ctx, b, '沉 船', 'danger');
    } else {
      ctx.fillStyle = ready ? E1.bright : E1.inkSoft;
      ctx.font = `bold 10px ${theme().font}`;
      snapText(ctx, '冲刺', b.x, b.y - b.r + 8, b.r * 2 - 4);
      if (cd > 0) {
        ctx.fillStyle = E1.bright;
        ctx.font = `bold 15px ${theme().font}`;
        snapText(ctx, `${Math.ceil(cd)}`, b.x, b.y + 1);
        ctx.fillStyle = E1.inkSoft;
        ctx.font = `9px ${theme().font}`;
        snapText(ctx, '冷却', b.x, b.y + 16);
      }
      statePaper(ctx, b, ready ? '就绪' : `冷却 ${Math.ceil(cd)}s`, ready ? 'ready' : 'cooling');
    }
    if (tag) {
      ctx.font = `bold 10px ${theme().font}`;
      ctx.fillStyle = C.ink;
      inkCut(ctx, { x: b.x - 13, y: b.y - b.r - 18, w: 26, h: 14 }, 2);
      ctx.fill();
      ctx.strokeStyle = tint; ctx.lineWidth = 1;
      inkCut(ctx, { x: b.x - 12.5, y: b.y - b.r - 17.5, w: 25, h: 13 }, 2);
      ctx.stroke();
      ctx.fillStyle = tint; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(tag, b.x, b.y - b.r - 11);
    }
    ctx.restore();
  }

  _renderChargeButton(ctx, b, dead, time, tag = '') {
    const k = clamp01(this.chargeT / ACTION.charge.holdFull);
    const ready = !dead && !this.charging && this.chargeCd <= 0.001;
    const full = this.charging && this.chargeT >= ACTION.charge.holdFull;
    const pulse = 0.5 + 0.5 * Math.sin(time * 7.4);
    ctx.save();
    if (full) {
      ctx.globalAlpha = 0.22 + pulse * 0.20;
      ctx.fillStyle = E1.paper;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r + 9 + pulse * 3, 0, TWO_PI);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = C.ink2;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, TWO_PI);
    ctx.fill();
    ctx.strokeStyle = tokAlpha(C.brass, 0.72);
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.strokeStyle = tokAlpha(C.brass, 0.5);
    ctx.lineWidth = 1;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const r1 = b.r - 4.5, r2 = b.r - (i % 3 === 0 ? 0.5 : 1.8);
      ctx.beginPath();
      ctx.moveTo(b.x + Math.cos(a) * r1, b.y + Math.sin(a) * r1);
      ctx.lineTo(b.x + Math.cos(a) * r2, b.y + Math.sin(a) * r2);
      ctx.stroke();
    }
    if (this.chargeDeny > 0) {
      ctx.globalAlpha = 0.5 + 0.45 * (this.chargeDeny / 0.22);
      ctx.strokeStyle = E1.danger;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r + 2, 0, TWO_PI);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.lineWidth = 3;
    ctx.strokeStyle = tokAlpha(C.brass, 0.28);
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r - 2.5, 0, TWO_PI);
    ctx.stroke();
    const ringK = this.charging ? k : this.chargeCd > 0 ? 0 : 1;
    ctx.strokeStyle = dead
      ? tokAlpha(C.boneFaint, 0.22)
      : full ? C.brassHi : C.brass;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r - 2.5, -Math.PI / 2, -Math.PI / 2 + TWO_PI * ringK);
    ctx.stroke();

    
    ctx.save();
    ctx.translate(0, 3);
    ctx.globalAlpha = dead ? 0.28 : 1;
    ctx.strokeStyle = dead ? E1.dim : full ? E1.paper : E1.note;
    ctx.fillStyle = dead ? E1.dim : full ? E1.paper : E1.note;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(b.x, b.y + 2, 8, 0, TWO_PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(b.x, b.y + 2, 3.2, 0, TWO_PI);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(b.x, b.y - 16);
    ctx.lineTo(b.x - 4, b.y - 8);
    ctx.lineTo(b.x + 4, b.y - 8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (dead) {
      ctx.fillStyle = E1.danger;
      ctx.font = `bold 10px ${theme().font}`;
      snapText(ctx, '蓄 力', b.x, b.y - b.r + 8);
      statePaper(ctx, b, '沉 船', 'danger');
    } else {
      ctx.fillStyle = this.charging ? (full ? E1.paper : E1.ink) : (ready ? E1.paper : E1.note);
      ctx.font = `bold 10px ${theme().font}`;
      snapText(ctx, this.charging ? '松开发射' : '蓄力', b.x, b.y - b.r + 8, b.r * 2 - 4);
      if (this.charging) {
        ctx.fillStyle = full ? E1.paper : E1.bright;
        ctx.font = `bold 11px ${theme().font}`;
        snapText(ctx, full ? '满' : `${Math.round(k * 100)}%`, b.x, b.y + 1);
        statePaper(ctx, b, full ? '穿甲就绪' : `蓄力 ${Math.round(k * 100)}%`, full ? 'ready' : 'cooling');
      } else if (this.chargeCd > 0) {
        ctx.fillStyle = E1.bright;
        ctx.font = `bold 12px ${theme().font}`;
        snapText(ctx, `${this.chargeCd.toFixed(1)}`, b.x, b.y + 1);
        statePaper(ctx, b, `冷却 ${this.chargeCd.toFixed(1)}s`, 'cooling');
      } else {
        statePaper(ctx, b, '就绪', 'ready');
      }
      if (tag) {
        ctx.font = `bold 10px ${theme().font}`;
        ctx.fillStyle = C.ink;
        inkCut(ctx, { x: b.x - 13, y: b.y - b.r - 18, w: 26, h: 14 }, 2);
        ctx.fill();
        ctx.strokeStyle = C.brass; ctx.lineWidth = 1;
        inkCut(ctx, { x: b.x - 12.5, y: b.y - b.r - 17.5, w: 25, h: 13 }, 2);
        ctx.stroke();
        ctx.fillStyle = C.brassHi; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(tag, b.x, b.y - b.r - 11);
      }
    }
    ctx.restore();
  }
}
