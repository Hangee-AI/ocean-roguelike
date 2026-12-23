


import { CONFIG } from './config.js';
import { fishDamageMul } from './content.js';
import { ACTION } from './actionconfig.js';
import { E1 } from './ui.js';
import { COLOR as C, FONT, alpha as tokAlpha } from './design/tokens.js';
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
  // 长夜灯下 · 操作状态字幕：无框无切角，暗雾一横 + 左侧灯线（就绪暖灯 / 冷却暗金 / 危险朱红）
  const h = 15;
  ctx.font = `600 10px ${FONT.body}`;
  const w = Math.min(104, Math.max(50, Math.ceil(ctx.measureText(String(text)).width) + 18));
  const x = Math.round(b.x - w / 2), y = Math.round(b.y + b.r + 3);
  const accent = tone === 'ready' ? C.brass : tone === 'danger' ? C.cinnabar : C.brassDim;
  ctx.fillStyle = tokAlpha(C.ink, 0.62);
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = tokAlpha(accent, 0.95);
  ctx.fillRect(x, y + 2, 2, h - 4);
  const g = ctx.createLinearGradient(x, 0, x + w, 0);
  g.addColorStop(0, tokAlpha(accent, 0.42));
  g.addColorStop(0.75, tokAlpha(accent, 0.08));
  g.addColorStop(1, tokAlpha(accent, 0));
  ctx.fillStyle = g;
  ctx.fillRect(x, y + h - 1, w, 1);
  ctx.fillStyle = tone === 'danger' ? C.cinnabarHi : (tone === 'ready' ? C.bone : C.boneDim);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  snapText(ctx, text, b.x + 1, y + h / 2 + 0.5, w - 12);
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
          if (!segCircle(b.px, b.py, b.x, b.y, f.x, f.y, ACTION.charge.radius * ((player.ship && player.ship.p25RamMul) || 1) + f.radius)) continue;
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

  // 长夜灯下 · 操作键底座：暗雾圆盘（中心实、边缘散）+ 一圈极细灯环 + 顶部起笔的进度弧；
  // 去掉 12 刻度 / 双金环 / 切角小牌等旧装饰。
  _bShell(ctx, b, { dead, k, ring, arc, readyColor, deny, pulse = 0, glow = 0 }) {
    ctx.save();
    const g = ctx.createRadialGradient(b.x, b.y, b.r * 0.15, b.x, b.y, b.r + 2);
    g.addColorStop(0, tokAlpha(C.ink2, 0.72));
    g.addColorStop(0.72, tokAlpha(C.ink, 0.46));
    g.addColorStop(1, tokAlpha(C.inkWash, 0.05));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r + 2, 0, TWO_PI);
    ctx.fill();
    if (glow > 0) {
      const gg = ctx.createRadialGradient(b.x, b.y, b.r * 0.4, b.x, b.y, b.r * 1.7);
      gg.addColorStop(0, tokAlpha(C.brassHi, 0.20 + 0.14 * glow));
      gg.addColorStop(1, tokAlpha(C.brassHi, 0));
      ctx.fillStyle = gg;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r * 1.7, 0, TWO_PI);
      ctx.fill();
    }
    ctx.strokeStyle = dead ? tokAlpha(C.boneFaint, 0.2) : tokAlpha(ring, 0.78);
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r - 0.8, 0, TWO_PI);
    ctx.stroke();
    const rr = b.r - 4.2;
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.strokeStyle = tokAlpha(ring, 0.22);
    ctx.beginPath();
    ctx.arc(b.x, b.y, rr, 0, TWO_PI);
    ctx.stroke();
    if (arc > 0.001) {
      ctx.strokeStyle = dead ? tokAlpha(C.boneFaint, 0.22) : readyColor;
      ctx.beginPath();
      ctx.arc(b.x, b.y, rr, -Math.PI / 2, -Math.PI / 2 + TWO_PI * arc);
      ctx.stroke();
    }
    if (deny > 0) {
      ctx.globalAlpha = 0.5 + 0.45 * (deny / 0.22);
      ctx.strokeStyle = C.cinnabarHi;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r + 3, 0, TWO_PI);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  _bTag(ctx, b, tag, tint) {
    if (!tag) return;
    ctx.font = `600 9px ${FONT.data}`;
    const tw = Math.max(20, Math.ceil(ctx.measureText(tag).width) + 12);
    const x = Math.round(b.x - tw / 2), y = Math.round(b.y - b.r - 17);
    ctx.fillStyle = tokAlpha(C.ink, 0.7);
    ctx.fillRect(x, y, tw, 13);
    ctx.fillStyle = tint;
    ctx.fillRect(x, y + 2, 2, 9);
    ctx.fillStyle = C.bone;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    snapText(ctx, tag, b.x + 1, y + 7.5);
  }

  _renderDashButton(ctx, b, dead, time, tint = ACTION.ui.dashColor, tag = '') {
    const cd = this.dashCd;
    const ready = !dead && cd <= 0.001;
    const k = 1 - clamp01(cd / ACTION.dash.cooldown);
    const pulse = 0.5 + 0.5 * Math.sin(time * 5.2 + 1.1);
    this._bShell(ctx, b, {
      dead, k, ring: ready ? C.brass : C.brassDim,
      arc: dead ? 0 : k, readyColor: C.brassHi, deny: this.dashDeny,
      glow: ready ? 0.25 + 0.25 * pulse : 0,
    });
    ctx.save();
    ctx.globalAlpha = dead ? 0.28 : ready ? 1 : 0.5;
    ctx.strokeStyle = dead ? C.boneFaint : ready ? C.brassHi : C.boneDim;
    ctx.lineWidth = 1.9;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 0; i < 2; i++) {
      const ox = -6 + i * 8;
      ctx.beginPath();
      ctx.moveTo(b.x + ox, b.y - 6);
      ctx.lineTo(b.x + ox + 7, b.y);
      ctx.lineTo(b.x + ox, b.y + 6);
      ctx.stroke();
    }
    ctx.restore();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (dead) {
      ctx.fillStyle = C.cinnabarHi;
      ctx.font = `600 10px ${FONT.body}`;
      snapText(ctx, '冲 刺', b.x, b.y - b.r + 9);
      statePaper(ctx, b, '沉 船', 'danger');
    } else {
      ctx.fillStyle = ready ? C.brassHi : C.boneDim;
      ctx.font = `600 10px ${FONT.body}`;
      snapText(ctx, '冲刺', b.x, b.y - b.r + 9, b.r * 2 - 4);
      if (cd > 0) {
        ctx.fillStyle = C.bone;
        ctx.font = `600 15px ${FONT.data}`;
        snapText(ctx, `${Math.ceil(cd)}`, b.x, b.y + 1);
        ctx.fillStyle = C.boneDim;
        ctx.font = `9px ${FONT.body}`;
        snapText(ctx, '冷却', b.x, b.y + 16);
      }
      statePaper(ctx, b, ready ? '就绪' : `冷却 ${Math.ceil(cd)}s`, ready ? 'ready' : 'cooling');
    }
    this._bTag(ctx, b, tag, tint);
  }

  _renderChargeButton(ctx, b, dead, time, tag = '') {
    const k = clamp01(this.chargeT / ACTION.charge.holdFull);
    const ready = !dead && !this.charging && this.chargeCd <= 0.001;
    const full = this.charging && this.chargeT >= ACTION.charge.holdFull;
    const pulse = 0.5 + 0.5 * Math.sin(time * 7.4);
    const ringK = this.charging ? k : this.chargeCd > 0 ? 0 : 1;
    this._bShell(ctx, b, {
      dead, k: ringK, ring: ready ? C.brass : C.brassDim,
      arc: dead ? 0 : ringK,
      readyColor: full ? C.brassHi : (this.charging ? C.brassHi : (ready ? C.brass : C.brassDim)),
      deny: this.chargeDeny,
      glow: full ? 0.55 + 0.35 * pulse : (ready ? 0.2 : 0),
      pulse,
    });
    ctx.save();
    // 蓄力符号：一盏向上的灯标（简笔箭头 + 圆心），无外部旧圆环
    ctx.translate(0, 2);
    ctx.globalAlpha = dead ? 0.28 : 1;
    ctx.strokeStyle = dead ? C.boneFaint : full ? C.brassHi : C.boneDim;
    ctx.fillStyle = dead ? C.boneFaint : full ? C.brassHi : C.boneDim;
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.arc(b.x, b.y + 3, 7, 0, TWO_PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(b.x, b.y + 3, 2.6, 0, TWO_PI);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(b.x, b.y - 14);
    ctx.lineTo(b.x - 4, b.y - 7);
    ctx.lineTo(b.x + 4, b.y - 7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (dead) {
      ctx.fillStyle = C.cinnabarHi;
      ctx.font = `600 10px ${FONT.body}`;
      snapText(ctx, '蓄 力', b.x, b.y - b.r + 9);
      statePaper(ctx, b, '沉 船', 'danger');
    } else {
      ctx.fillStyle = this.charging ? (full ? C.brassHi : C.bone) : (ready ? C.brassHi : C.boneDim);
      ctx.font = `600 10px ${FONT.body}`;
      snapText(ctx, this.charging ? '松开发射' : '蓄力', b.x, b.y - b.r + 9, b.r * 2 - 4);
      if (this.charging) {
        ctx.fillStyle = full ? C.brassHi : C.bone;
        ctx.font = `600 11px ${FONT.data}`;
        snapText(ctx, full ? '满' : `${Math.round(k * 100)}%`, b.x, b.y + 1);
        statePaper(ctx, b, full ? '穿甲就绪' : `蓄力 ${Math.round(k * 100)}%`, full ? 'ready' : 'cooling');
      } else if (this.chargeCd > 0) {
        ctx.fillStyle = C.bone;
        ctx.font = `600 12px ${FONT.data}`;
        snapText(ctx, `${this.chargeCd.toFixed(1)}`, b.x, b.y + 1);
        statePaper(ctx, b, `冷却 ${this.chargeCd.toFixed(1)}s`, 'cooling');
      } else {
        statePaper(ctx, b, '就绪', 'ready');
      }
    }
    this._bTag(ctx, b, tag, C.brassHi);
  }
}
