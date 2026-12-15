// 模式层（§4）：规则插件，不复制玩法层
// 单人与双人共用船、武器、鱼群、调度和表现；这里只定义出生、压力倍率、相机、胜负与合作规则
import { CONFIG } from './config.js';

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
        ? { raft: game.players[0].buffs.raft || 0, sonar: game.players[0].buffs.sonar || 0 }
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
