// 模式层（§4）：规则插件，不复制玩法层
// 单人与双人共用船、武器、鱼群、调度和表现；这里只定义出生、压力倍率、相机、胜负与合作规则
import { CONFIG } from './config.js';
import { applyStatus } from './statuses.js';

// 同屏双人 2.0「双帆合流 · 潮汐弦」：只在双人局成立、不新增按键的站位+时机协作机制
// 条件：两船都在场且未沉、距离 ≤ range（站位），且两人在 syncWindow 内各自触发过一次冲刺（时机）；
// 效果：两船之间拉起 3 秒潮汐弦，鱼穿过被惊散/减速/打湿（不造成伤害）、敌方水弹/墨汁被弦截断，
// 成弦瞬间双船获得短暂护免。参数只属于新机制，不改武器/难度/船型既有数值。
const CHORD = {
  range: 180,        // 站位：两船中心距（< 缆绳上限 280）
  syncWindow: 0.55,  // 时机：两次冲刺的游戏时间差上限（秒）
  duration: 3.0,     // 潮汐弦持续（秒）
  cooldown: 12.0,    // 团队冷却（秒）
  radius: 26,        // 弦的拦截/控场半径（px）
  knock: 22,         // 鱼被弹离弦线的位移（不造成伤害）
  guard: 0.45,       // 成弦瞬间双船无敌时长（秒）
  slow: 1.0,         // 鱼减速时长，沿用 fish.slowT 字段
  scared: 1.4,       // 鱼惊散时长
  burst: 92,         // 成弦冲击波（纯表现）
};
export const COOP_CHORD = CHORD;

function segPoint(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy;
  let t = len2 > 0.0001 ? ((px - ax) * dx + (py - ay) * dy) / len2 : 0;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + dx * t, cy = ay + dy * t;
  const ex = px - cx, ey = py - cy;
  return { d: Math.hypot(ex, ey), ex, ey, dx, dy, len2 };
}

class SoloMode {
  constructor() {
    this.id = 'solo';
    this.name = '单人清图';
  }

  spawns(map) {
    return [map.spawns[0]];
  }

  tunePhase(phase) {
    return { spawnRate: phase.spawnRate, cap: phase.cap, speedMul: phase.speed, dmgMul: phase.dmg };
  }

  beforeUpdate(dt, game) {
    game.players[0].speedMul = 1;
  }

  syncWrecks() {}

  cameraTarget(game) {
    return game.ship;
  }

  isDefeated(game) {
    return game.ship.hp <= 0;
  }

  renderWorld() {}

  renderUI(game) {
    game.hud.renderScreen(game.ctx, game.viewW, game.viewH, game.ship, game.mapGen, game.shark, game.hudExtra(game.players[0]));
  }
}

class CoopMode {
  constructor() {
    this.id = 'coop';
    this.name = '同屏双人';
    this.ropeDistance = 0;
    // 双帆合流 · 潮汐弦状态（新机制只挂本局 mode：不写存档、不改玩家/武器数值）
    this.chord = {
      active: false, t: 0, max: CHORD.duration, cd: 0, id: 0,
      ax: 0, ay: 0, bx: 0, by: 0, hits: 0, blocks: 0, lastDist: 0, lastGap: 0,
    };
    this.chords = 0;          // 本局成弦次数
    this.chordHistory = [];   // 每次成弦摘要（供证据/回归读取，最多留 24 条）
    this._chordRec = null;
    this._chordUsedDash = [null, null];
    this._chordReadyAt = -1; // 本轮冷却归零时的操作轴时刻：归零前按下的冲刺不算下一次同步
    this._chordHinted = false;
  }

  spawns(map) {
    const s = map.spawns[0];
    const gap = CONFIG.coop.spawnGap;
    return [
      { x: s.x - gap / 2, y: s.y + 22 },
      { x: s.x + gap / 2, y: s.y + 22 },
    ];
  }

  tunePhase(phase) {
    // §9.2：共享压力曲线，怪量 1.6 倍而非 2 倍
    const m = CONFIG.coop.monsterMul;
    return { spawnRate: phase.spawnRate * m, cap: Math.round(phase.cap * m), speedMul: phase.speed, dmgMul: phase.dmg };
  }

  beforeUpdate(dt, game) {
    const c = CONFIG.coop;
    const players = game.players;
    for (const p of players) {
      p.speedMul = 1;
      if (p.ship.hp <= 0 && !p.wreck) {
        p.wreck = true;
        p.rescueProgress = 0;
        game.events.push({ type: 'wreck', x: p.ship.x, y: p.ship.y, playerId: p.id });
      }
    }

    const a = players[0], b = players[1];
    const dx = b.ship.x - a.ship.x, dy = b.ship.y - a.ship.y;
    const d = Math.hypot(dx, dy) || 1;
    this.ropeDistance = d;

    // 缆绳超距：两船都被减速并互相轻拉，仍可靠借浪与配合脱困
    if (!a.wreck && !b.wreck && d > c.ropeLength) {
      const nx = dx / d, ny = dy / d;
      const pull = Math.min(c.ropePull, (d - c.ropeLength) * 3.2) * dt;
      a.speedMul = c.ropeSpeed;
      b.speedMul = c.ropeSpeed;
      a.ship.vx += nx * pull;
      a.ship.vy += ny * pull;
      b.ship.vx -= nx * pull;
      b.ship.vy -= ny * pull;
    }

    // 沉船者成为无碰撞残骸；队友在范围内按住自己的救援键 3 秒
    for (const target of players) {
      const rescuer = players[1 - target.id];
      if (!target.wreck) continue;
      const near = !rescuer.wreck && Math.hypot(rescuer.ship.x - target.ship.x, rescuer.ship.y - target.ship.y) <= c.rescueRange;
      game.input.setActionState(rescuer.id, {
        enabled: near,
        progress: Math.min(1, target.rescueProgress / c.rescueTime),
      });
      if (near && game.input.actionHeld[rescuer.id]) {
        target.rescueProgress += dt;
        if (target.rescueProgress >= c.rescueTime) {
          target.wreck = false;
          target.rescueProgress = 0;
          target.ship.hp = target.ship.maxHp * c.reviveHp;
          target.ship.vx = 0;
          target.ship.vy = 0;
          game.events.push({ type: 'rescue', x: target.ship.x, y: target.ship.y, playerId: target.id });
          game.input.setActionState(rescuer.id, { enabled: false, progress: 0 });
        }
      } else {
        target.rescueProgress = 0;
      }
    }

    this._updateChord(dt, game);
  }

  // 双帆合流：站位（两船靠近）+ 时机（同步冲刺）同时满足才成弦，两人缺一不可
  _updateChord(dt, game) {
    const ch = this.chord;
    const players = game.players || [];
    const a = players[0], b = players[1];
    // 单人/队友不存在时永不触发（单人模式走 SoloMode，这里再兜一层）
    if (!a || !b) {
      ch.active = false;
      ch.t = 0;
      return;
    }
    const aa = a.actions, ba = b.actions;
    const now = Math.max(aa ? aa.time || 0 : 0, ba ? ba.time || 0 : 0);
    if (ch.cd > 0) {
      ch.cd = Math.max(0, ch.cd - dt);
      if (ch.cd === 0) this._chordReadyAt = now;
    }

    const aliveA = !a.wreck && a.ship && a.ship.hp > 0;
    const aliveB = !b.wreck && b.ship && b.ship.hp > 0;
    const bothAlive = aliveA && aliveB;
    const dx = b.ship.x - a.ship.x, dy = b.ship.y - a.ship.y;
    const dist = Math.hypot(dx, dy);

    // 已展开：任一船沉没或超时立即收弦（两个人都得在弦上）
    if (ch.active) {
      if (!bothAlive) {
        ch.active = false;
        ch.t = 0;
      } else {
        ch.t = Math.max(0, ch.t - dt);
        ch.ax = a.ship.x; ch.ay = a.ship.y;
        ch.bx = b.ship.x; ch.by = b.ship.y;
        this._applyChord(game, a, b);
        if (ch.t <= 0) ch.active = false;
      }
    }

    const ta = aa ? aa.dashAt : -1;
    const tb = ba ? ba.dashAt : -1;
    const freshA = ta >= 0 && now - ta <= CHORD.syncWindow;
    const freshB = tb >= 0 && now - tb <= CHORD.syncWindow;
    const synced = freshA && freshB && Math.abs(ta - tb) <= CHORD.syncWindow;
    const unused = ta !== this._chordUsedDash[0] || tb !== this._chordUsedDash[1];
    const afterReady = ta >= this._chordReadyAt && tb >= this._chordReadyAt;

    if (!ch.active && bothAlive && ch.cd <= 0 && dist <= CHORD.range && synced && unused && afterReady) {
      this._startChord(game, a, b, dist, Math.abs(ta - tb));
      return;
    }
    // 发现性提示（每局一次）：靠近队友但只冲了一下时，用既有横幅提示同步冲刺，不加 UI
    if (!this._chordHinted && bothAlive && ch.cd <= 0 && dist <= CHORD.range
      && (freshA !== freshB) && (freshA || freshB)) {
      this._chordHinted = true;
      if (game.hud && game.hud.onEvent) {
        game.hud.onEvent({
          type: 'banner', long: true, color: '#9fe8cf',
          text: '两船靠近 · 同时冲刺可展开「潮汐弦」拦鱼挡弹',
        });
      }
    }
  }

  _startChord(game, a, b, dist, gap) {
    const ch = this.chord;
    ch.active = true;
    ch.t = CHORD.duration;
    ch.max = CHORD.duration;
    ch.cd = CHORD.cooldown;
    ch.id++;
    ch.ax = a.ship.x; ch.ay = a.ship.y;
    ch.bx = b.ship.x; ch.by = b.ship.y;
    ch.hits = 0;
    ch.blocks = 0;
    ch.lastDist = Math.round(dist * 10) / 10;
    ch.lastGap = Math.round(gap * 1000) / 1000;
    this._chordUsedDash = [a.actions ? a.actions.dashAt : -1, b.actions ? b.actions.dashAt : -1];
    this._chordReadyAt = -1; // 新冷却周期：等 cd 归零后再记下一轮 readyAt
    this.chords++;
    this._chordHinted = true;
    const rec = {
      id: ch.id,
      t: game.director ? Math.round(game.director.time * 100) / 100 : 0,
      dist: ch.lastDist,
      gap: ch.lastGap,
      hits: 0,
      blocks: 0,
      by: [a.id, b.id],
    };
    this.chordHistory.push(rec);
    if (this.chordHistory.length > 24) this.chordHistory.shift();
    this._chordRec = rec;

    // 成弦瞬间：只给双方短暂护免（不给伤害加成、不回血）
    for (const p of [a, b]) {
      p.ship.invincible = Math.max(p.ship.invincible || 0, CHORD.guard);
    }
    const mx = (a.ship.x + b.ship.x) / 2, my = (a.ship.y + b.ship.y) / 2;
    if (game.vfx) game.vfx.shock(mx, my, CHORD.burst, '#9fe8cf', 0.5);
    if (game.camera) game.camera.punch(0.012);
    if (game.sound) game.sound.play('item');
    if (game.hud && game.hud.onEvent) {
      game.hud.onEvent({ type: 'banner', text: '双帆合流 · 潮汐弦展开', color: '#9fe8cf' });
    }
  }

  // 弦展开期间：鱼被惊散/减速/打湿并弹离弦线（不改血量）；水弹/墨汁被截断
  _applyChord(game, a, b) {
    const ch = this.chord;
    const rec = this._chordRec;
    const ax = a.ship.x, ay = a.ship.y, bx = b.ship.x, by = b.ship.y;
    const fishSchool = game.fishSchool;
    if (fishSchool && fishSchool.fishes) {
      for (const f of fishSchool.fishes) {
        if (!f || f.dead) continue;
        if (f._chordId === ch.id) continue;
        const q = segPoint(f.x, f.y, ax, ay, bx, by);
        if (q.d <= CHORD.radius + (f.radius || 0)) {
          f._chordId = ch.id;
          f.scared = Math.max(f.scared || 0, CHORD.scared);
          f.slowT = Math.max(f.slowT || 0, CHORD.slow);
          applyStatus(f, 'wet', { stacks: 1, playerId: a.id });
          if (!f.knockImmune) {
            const len = Math.sqrt(q.len2) || 1;
            let nx, ny;
            if (q.d > 0.01) { nx = q.ex / q.d; ny = q.ey / q.d; }
            else { nx = -q.dy / len; ny = q.dx / len; }
            const map = game.mapGen && game.mapGen.map;
            const mx = map ? Math.max(30, Math.min(map.width - 30, f.x + nx * CHORD.knock)) : f.x + nx * CHORD.knock;
            const my = map ? Math.max(30, Math.min(map.height - 30, f.y + ny * CHORD.knock)) : f.y + ny * CHORD.knock;
            f.x = mx; f.y = my;
          }
          ch.hits++;
          if (rec) rec.hits = ch.hits;
        }
      }
    }
    if (fishSchool && fishSchool.projectiles && fishSchool.projectiles.length) {
      const proj = fishSchool.projectiles;
      for (let i = proj.length - 1; i >= 0; i--) {
        const p = proj[i];
        if (!p) continue;
        const q = segPoint(p.x, p.y, ax, ay, bx, by);
        if (q.d <= CHORD.radius + (p.r || 0)) {
          proj.splice(i, 1);
          ch.blocks++;
          if (rec) rec.blocks = ch.blocks;
          if (game.vfx) game.vfx.shock(p.x, p.y, 24, '#9fe8cf', 0.25);
        }
      }
    }
  }

  syncWrecks(game) {
    // 伤害发生在 beforeUpdate 之后，当帧同步沉船外观与停火状态
    for (const p of game.players) {
      if (p.ship.hp <= 0 && !p.wreck) {
        p.wreck = true;
        p.rescueProgress = 0;
        game.events.push({ type: 'wreck', x: p.ship.x, y: p.ship.y, playerId: p.id });
      }
    }
  }

  cameraTarget(game) {
    const alive = game.players.filter((p) => !p.wreck);
    const list = alive.length ? alive : game.players;
    let x = 0, y = 0, vx = 0, vy = 0;
    for (const p of list) {
      x += p.ship.x; y += p.ship.y;
      vx += p.ship.vx; vy += p.ship.vy;
    }
    const n = list.length;
    return { x: x / n, y: y / n, vx: vx / n, vy: vy / n };
  }

  isDefeated(game) {
    return game.players.every((p) => p.wreck || p.ship.hp <= 0);
  }

  renderWorld(ctx, game) {
    const cam = game.camera;
    const a = game.players[0], b = game.players[1];
    const ax = a.ship.x - cam.x, ay = a.ship.y - cam.y;
    const bx = b.ship.x - cam.x, by = b.ship.y - cam.y;
    const d = Math.hypot(b.ship.x - a.ship.x, b.ship.y - a.ship.y);
    const tension = d > CONFIG.coop.ropeLength;

    // 两船之间的缆绳：正常为浅色虚线，超距变金红并绷紧
    ctx.save();
    ctx.strokeStyle = tension ? 'rgba(255,150,100,0.88)' : 'rgba(190,214,210,0.42)';
    ctx.lineWidth = tension ? 2.4 : 1.5;
    if (!tension) ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    const sag = tension ? 0 : Math.min(20, d * 0.06);
    ctx.quadraticCurveTo((ax + bx) / 2, (ay + by) / 2 + sag, bx, by);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // 双帆合流 · 潮汐弦：沿两船连线叠加摆动的水弦与合流环（世界空间表现，不改 HUD 布局）
    if (this.chord && this.chord.active) {
      const t = game.sea ? game.sea.time : 0;
      const k = Math.max(0, Math.min(1, this.chord.t / Math.max(0.01, this.chord.max)));
      const dx = bx - ax, dy = by - ay;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len, ny = dx / len;
      ctx.save();
      for (let w = 0; w < 3; w++) {
        ctx.globalAlpha = (0.16 + 0.22 * k) * (1 - w * 0.22);
        ctx.strokeStyle = '#9fe8cf';
        ctx.lineWidth = w === 0 ? 3.2 : 1.6;
        ctx.beginPath();
        const segs = 14;
        for (let i = 0; i <= segs; i++) {
          const p = i / segs;
          const amp = Math.sin(p * Math.PI) * (6 + w * 4);
          const off = Math.sin(t * 5.2 - p * Math.PI * 4 + w * 1.7) * amp;
          const x = ax + dx * p + nx * off;
          const y = ay + dy * p + ny * off;
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 0.28 + 0.22 * k;
      ctx.strokeStyle = '#c8fff0';
      ctx.lineWidth = 2;
      for (const [x, y] of [[ax, ay], [bx, by]]) {
        ctx.beginPath();
        ctx.arc(x, y, 28 + (1 - k) * 10 + Math.sin(t * 6) * 2, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    for (const p of game.players) {
      const x = p.ship.x - cam.x, y = p.ship.y - cam.y;
      if (p.wreck) this._renderWreck(ctx, p, x, y);
      this._renderMarker(ctx, p, x, y);
      if (p.rescueProgress > 0) {
        const k = Math.min(1, p.rescueProgress / CONFIG.coop.rescueTime);
        ctx.save();
        ctx.strokeStyle = '#9fe8cf';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(x, y, 38, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k);
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.fillStyle = '#d8fff0';
        ctx.font = 'bold 13px sans-serif';
        ctx.fillText(`救援 ${Math.max(0, CONFIG.coop.rescueTime - p.rescueProgress).toFixed(1)}`, x, y - 54);
        ctx.restore();
      }
    }
  }

  _renderWreck(ctx, p, x, y) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(p.ship.angle + Math.PI / 2);
    ctx.fillStyle = 'rgba(5,10,13,0.78)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 21, 37, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#59442e';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-13, -25); ctx.lineTo(12, 19);
    ctx.moveTo(14, -18); ctx.lineTo(-10, 26);
    ctx.stroke();
    ctx.restore();
  }

  _renderMarker(ctx, p, x, y) {
    const color = p.id === 0 ? '#ffd98e' : '#8ee8e0';
    ctx.save();
    ctx.translate(x, y - 54);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, 7); ctx.lineTo(-5, 0); ctx.lineTo(5, 0);
    ctx.closePath();
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText(`P${p.id + 1}${p.wreck ? ' · 残骸' : ''}`, 0, -5);
    ctx.restore();
  }

  renderUI(game) {
    game.hud.renderCoop(game.ctx, game.viewW, game.viewH, game.players, game.mapGen, game.shark, {
      time: game.director.time,
      kills: game.director.totalKills,
      phase: game.director.phase.name,
      evacuating: game.evacuating,
      remain: Math.max(0, CONFIG.run.duration - game.director.time),
      finished: game.finished,
      ropeDistance: this.ropeDistance,
      ropeLength: CONFIG.coop.ropeLength,
      images: game.images,
      recon: game.players.some((p) => p.buffs && p.buffs.recon > 0),
      light: game.players.some((p) => p.buffs && p.buffs.light > 0),
      shark: { x: game.shark.x, y: game.shark.y },
      buffs: game.players[0] && game.players[0].buffs
        ? { raft: game.players[0].buffs.raft || 0, recon: game.players[0].buffs.recon || 0, sonar: game.players[0].buffs.sonar || 0 }
        : null,
      boss: game.boss && game.boss.active
        ? { hp: Math.round(game.boss.hp), maxHp: game.boss.maxHp, state: game.boss.state, name: game.boss.name, type: game.boss.type }
        : null,
    });
  }
}

// §9.3 PvP 需要联机对战，同屏互射不成立；模式入口保持锁定，等联机能力就绪后接入

export function createMode(id) {
  return id === 'coop' ? new CoopMode() : new SoloMode();
}
