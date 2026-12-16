// 操作轴：冲刺/闪避 + 蓄力穿甲炮
// 只做加法：不改 weapons.js 结构、不改 config.js 平衡数值；
// 状态挂在玩家对象上（p.actions），由 game 主循环调用。
import { CONFIG } from './config.js';
import { fishDamageMul } from './content.js';
import { ACTION } from './actionconfig.js';

const TWO_PI = Math.PI * 2;
const clamp01 = (v) => Math.max(0, Math.min(1, v));

// 小号 UI 文字吸附整像素：按钮文案不作为半像素小数坐标绘制，避免发虚
function snapText(ctx, text, x, y, maxW) {
  const sx = Math.round(x);
  const sy = Math.round(y);
  if (maxW === undefined) ctx.fillText(text, sx, sy);
  else ctx.fillText(text, sx, sy, maxW);
}

// 屏幕按钮几何：单人右下角一组；双人堆在各自大招上方，避开中央救援键。
export function actionButtons(w, h, playerId = 0, count = 1) {
  if (count > 1) {
    const sx = w / 2 + (playerId === 0 ? -150 : 150);
    const sy = h - 64;
    return {
      dash: { x: sx - 34, y: sy - 64, r: 22 },
      charge: { x: sx + 34, y: sy - 64, r: 26 },
    };
  }
  // 横屏：蓄力固定右下安全区（12px 边距），冲刺并排在其左侧；竖屏保留原分层。
  if (w >= 520) {
    return {
      dash: { x: w - 104, y: h - 48, r: 24 },
      charge: { x: w - 40, y: h - 52, r: 28 },
    };
  }
  return {
    dash: { x: w - 152, y: h - 52, r: 24 },
    charge: { x: w - 72, y: h - 156, r: 28 },
  };
}

// 线段与圆相交：弹速很快，必须按上一帧到本帧的扫掠判定，避免穿模。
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
  constructor(ship) {
    this.ship = ship;
    this.dashCd = 0;
    this.dashDeny = 0;
    this.dashWakeAcc = 0;
    this.charging = false;
    this.chargeT = 0;
    this.chargeCd = 0;
    this.chargeDeny = 0;
    this.fullNoted = false;
    this.aimAngle = ship.angle;
    this.aimManual = false;
    this.originX = 0;
    this.originY = 0;
    this.touchId = null;
    this.shots = [];
    this.time = 0;
    // 冲刺发生时刻（本地操作轴时间，升级暂停期间不推进）：
    // 只读给同屏双人的合流判定用，不改变冲刺/蓄力任何数值与手感。
    this.dashAt = -1;
    this.dashCount = 0;
  }

  // 蓄力期间走位受限：主循环把该倍率乘进 Ship.update 的 speedMul。
  speedMul() {
    return this.charging ? ACTION.charge.moveMul : 1;
  }

  alive(player) {
    return !!player && !player.wreck && player.ship && player.ship.hp > 0;
  }

  tryDash(game, player, angle) {
    if (!this.alive(player)) return false;
    if (this.dashCd > 0) {
      this.dashDeny = 0.22;
      return false;
    }
    // 冲刺可以打断蓄力：用“保命”换掉这一发，这是操作轴上的取舍。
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
    if (game) {
      if (game.vfx) {
        game.vfx.splash(s.x, s.y, 0.75, a);
        game.vfx.shock(s.x, s.y, 46, '#bfeaff', 0.36);
      }
      if (game.camera) game.camera.punch(0.012);
      // 冲刺用短促破水声（jump 的扫频噪声），与 UI 点击音分开，避免保命动作被读成按钮反馈
      if (game.sound) game.sound.play('jump');
    }
    return true;
  }

  startCharge(player, touchX = 0, touchY = 0, touchId = null) {
    if (!this.alive(player)) return false;
    if (this.charging) return false;
    if (this.chargeCd > 0) {
      this.chargeDeny = 0.22;
      return false;
    }
    this.charging = true;
    this.chargeT = 0;
    this.fullNoted = false;
    this.aimManual = false;
    this.aimAngle = this.ship.angle;
    this.originX = touchX;
    this.originY = touchY;
    this.touchId = touchId;
    this.chargeDeny = 0;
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
    const s = this.ship;
    const a = this.aimManual ? this.aimAngle : s.angle;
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
    if (game) {
      if (game.vfx) {
        game.vfx.fire(s.x, s.y, a, { evo: k >= 0.995 });
        game.vfx.shock(bx, by, 30 + 26 * k, '#ffe9b0', 0.32);
      }
      if (game.camera) {
        game.camera.addShake(k >= 0.995 ? 3.2 : 1.8);
        game.camera.punch(0.01 + 0.018 * k);
      }
      if (game.sound) {
        game.sound.play('cannon');
        // 蓄满发射额外叠一记重扫（现有音源的力度变化），与普通炮击区分；非同音源
        if (k >= 0.995) game.sound.play('bossSweep');
      }
    }
    return true;
  }

  cancelCharge() {
    this.charging = false;
    this.chargeT = 0;
    this.touchId = null;
    this.fullNoted = false;
  }

  // 沉船/结束：清掉一切进行中的操作，避免下一帧还按着蓄力
  cancelAll() {
    this.cancelCharge();
    this.dashCd = 0;
    this.dashDeny = 0;
    this.chargeCd = 0;
    this.chargeDeny = 0;
    this.dashAt = -1;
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

    // 冲刺中：船尾持续甩浪花（Ship.update 负责实际位移与碰撞）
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
          // 蓄力满：用 item 的上行双音当"就绪"提示，比 UI 方波更清楚且不盖住命中音
          if (game.sound) game.sound.play('item');
        }
      }
      // 不拖方向时，瞄准跟着船头走：走位本身就在调整射角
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
          // 穿甲弹：对铁甲/硬壳额外加成，且不被顶盾减伤吃掉
          const mul = armored ? ACTION.charge.armoredMul : fishDamageMul(f);
          const dmg = b.damage * mul;
          f.hp -= dmg;
          f.hitFlash = 1;
          f.scared = Math.max(f.scared || 0, 0.9);
          b.hits++;
          if (f.hp <= 0 && !f.dead) {
            f.dead = true;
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

      // BOSS：只在力竭窗口、近距离可破甲，避免变成远程白嫖斩杀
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

  // 世界层：蓄力瞄准线 + 穿甲弹 + 冲刺速度感
  renderWorld(ctx, cam, time) {
    const s = this.ship;
    if (this.charging) {
      const k = clamp01(this.chargeT / ACTION.charge.holdFull);
      const a = this.aimAngle;
      const sx = s.x - cam.x, sy = s.y - cam.y;
      const len = 220 + 280 * k;
      ctx.save();
      ctx.globalAlpha = 0.18 + 0.5 * k;
      ctx.strokeStyle = k >= 0.995 ? ACTION.ui.fullColor : 'rgba(198,236,242,0.9)';
      ctx.lineWidth = 1.2 + 2.2 * k;
      ctx.setLineDash([9, 8]);
      ctx.lineDashOffset = -time * 70;
      ctx.beginPath();
      ctx.moveTo(sx + Math.cos(a) * 24, sy + Math.sin(a) * 24);
      ctx.lineTo(sx + Math.cos(a) * len, sy + Math.sin(a) * len);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 0.10 + 0.10 * k;
      ctx.fillStyle = k >= 0.995 ? ACTION.ui.fullColor : '#bfeaff';
      ctx.beginPath();
      ctx.arc(sx, sy, 18 + 10 * k, 0, TWO_PI);
      ctx.fill();
      ctx.restore();
    }

    if (s.dashT > 0) {
      const sx = s.x - cam.x, sy = s.y - cam.y;
      const a = s.dashAngle;
      ctx.save();
      ctx.globalAlpha = 0.28;
      ctx.strokeStyle = '#d8f4ff';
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
      // 尾迹
      ctx.globalAlpha = 0.22;
      ctx.strokeStyle = k >= 0.99 ? ACTION.ui.fullColor : '#9fe8ff';
      ctx.lineWidth = 3 + 2 * k;
      ctx.beginPath();
      ctx.moveTo(-66, 0);
      ctx.lineTo(-8, 0);
      ctx.stroke();
      // 弹体：长梭形穿甲弹
      ctx.globalAlpha = 0.95;
      ctx.fillStyle = '#182226';
      ctx.beginPath();
      ctx.moveTo(18, 0);
      ctx.lineTo(-10, -5);
      ctx.lineTo(-18, 0);
      ctx.lineTo(-10, 5);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 0.85;
      ctx.strokeStyle = k >= 0.99 ? ACTION.ui.fullColor : '#c8f4ff';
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

  // 屏幕层：两个操作键（右下，安全区内；由 game 在主画布 UI 段调用）
  renderUI(ctx, w, h, player, count = 1) {
    const b = actionButtons(w, h, player.id, count);
    const dead = !!player.wreck || !player.ship || player.ship.hp <= 0;
    const time = this.time;
    this._renderDashButton(ctx, b.dash, dead, time);
    this._renderChargeButton(ctx, b.charge, dead, time);
  }

  _renderDashButton(ctx, b, dead, time) {
    const cd = this.dashCd;
    const ready = !dead && cd <= 0.001;
    const k = 1 - clamp01(cd / ACTION.dash.cooldown);
    const pulse = 0.5 + 0.5 * Math.sin(time * 5.2 + 1.1);
    ctx.save();
    if (ready) {
      ctx.globalAlpha = 0.12 + pulse * 0.10;
      ctx.fillStyle = ACTION.ui.dashColor;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r + 7 + pulse * 2, 0, TWO_PI);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(8,24,28,0.84)';
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, TWO_PI);
    ctx.fill();
    if (this.dashDeny > 0) {
      ctx.globalAlpha = 0.5 + 0.45 * (this.dashDeny / 0.22);
      ctx.strokeStyle = '#ff9a82';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r + 2, 0, TWO_PI);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(120,170,180,0.25)';
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r - 2.5, 0, TWO_PI);
    ctx.stroke();
    ctx.strokeStyle = dead ? 'rgba(120,170,180,0.22)' : ready ? ACTION.ui.dashColor : 'rgba(127,216,208,0.7)';
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r - 2.5, -Math.PI / 2, -Math.PI / 2 + TWO_PI * k);
    ctx.stroke();

    // 图标：双箭头
    ctx.save();
    ctx.globalAlpha = dead ? 0.28 : ready ? 1 : 0.5;
    ctx.strokeStyle = dead ? '#7a8a8e' : ready ? ACTION.ui.dashColor : '#9fc8ce';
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
      ctx.fillStyle = '#ff9a82';
      ctx.font = 'bold 9px sans-serif';
      snapText(ctx, '沉 船', b.x, b.y - b.r + 8);
    } else {
      // 操作名收进按钮上半，操作提示固定到按钮正下方：不再和左侧「就绪」抢同一块空间。
      ctx.fillStyle = ready ? `rgba(200,244,255,${0.6 + pulse * 0.4})` : 'rgba(190,220,225,0.85)';
      ctx.font = 'bold 9px sans-serif';
      snapText(ctx, '冲刺', b.x, b.y - b.r + 8);
      if (cd > 0) {
        ctx.fillStyle = '#e8f6f7';
        ctx.font = 'bold 14px sans-serif';
        snapText(ctx, `${Math.ceil(cd)}`, b.x, b.y + 1);
      }
      ctx.fillStyle = 'rgba(170,205,212,0.72)';
      ctx.font = '8px sans-serif';
      snapText(ctx, '双击/点按', b.x, b.y + b.r + 11);
    }
    ctx.restore();
  }

  _renderChargeButton(ctx, b, dead, time) {
    const k = clamp01(this.chargeT / ACTION.charge.holdFull);
    const ready = !dead && !this.charging && this.chargeCd <= 0.001;
    const full = this.charging && this.chargeT >= ACTION.charge.holdFull;
    const pulse = 0.5 + 0.5 * Math.sin(time * 7.4);
    ctx.save();
    if (full) {
      ctx.globalAlpha = 0.22 + pulse * 0.20;
      ctx.fillStyle = ACTION.ui.fullColor;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r + 9 + pulse * 3, 0, TWO_PI);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(8,24,28,0.84)';
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, TWO_PI);
    ctx.fill();
    if (this.chargeDeny > 0) {
      ctx.globalAlpha = 0.5 + 0.45 * (this.chargeDeny / 0.22);
      ctx.strokeStyle = '#ff9a82';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r + 2, 0, TWO_PI);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(120,170,180,0.25)';
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r - 2.5, 0, TWO_PI);
    ctx.stroke();
    const ringK = this.charging ? k : this.chargeCd > 0 ? 0 : 1;
    ctx.strokeStyle = dead
      ? 'rgba(120,170,180,0.22)'
      : full ? ACTION.ui.fullColor : 'rgba(255,217,142,0.85)';
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r - 2.5, -Math.PI / 2, -Math.PI / 2 + TWO_PI * ringK);
    ctx.stroke();

    // 图标：蓄力炮（炮口 + 上跳的弹芯）
    ctx.save();
    ctx.translate(0, 3);
    ctx.globalAlpha = dead ? 0.28 : 1;
    ctx.strokeStyle = dead ? '#7a8a8e' : full ? ACTION.ui.fullColor : '#c8b17a';
    ctx.fillStyle = dead ? '#66767a' : full ? ACTION.ui.fullColor : '#c8b17a';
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
      ctx.fillStyle = '#ff9a82';
      ctx.font = 'bold 9px sans-serif';
      snapText(ctx, '沉 船', b.x, b.y - b.r + 8);
    } else {
      // 操作名在按钮内上半，蓄力进度/操作提示统一落在按钮正下方。
      ctx.fillStyle = this.charging
        ? (full ? ACTION.ui.fullColor : 'rgba(255,233,192,0.9)')
        : (ready ? 'rgba(255,232,176,0.85)' : 'rgba(190,220,220,0.72)');
      ctx.font = 'bold 9px sans-serif';
      snapText(ctx, this.charging ? '松开发射' : '蓄力', b.x, b.y - b.r + 8);
      if (this.charging) {
        ctx.fillStyle = full ? ACTION.ui.fullColor : '#ffe9c0';
        ctx.font = 'bold 11px sans-serif';
        snapText(ctx, full ? '穿甲就绪' : `${Math.round(k * 100)}%`, b.x, b.y + b.r + 12);
      } else if (this.chargeCd > 0) {
        ctx.fillStyle = '#e8f6f7';
        ctx.font = 'bold 12px sans-serif';
        snapText(ctx, `${this.chargeCd.toFixed(1)}`, b.x, b.y + b.r + 12);
      } else {
        ctx.fillStyle = 'rgba(170,205,212,0.72)';
        ctx.font = '8px sans-serif';
        snapText(ctx, '按住', b.x, b.y + b.r + 12);
      }
    }
    ctx.restore();
  }
}
