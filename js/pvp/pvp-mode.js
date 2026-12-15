// PvP 模式插件：把联机会话接进主线游戏（modes.js 的插件接口）
// 只新增文件，不改 game.js。接线步骤见工程根目录「联机接入说明.md」。
import { PVP_RULES, phaseLabel } from './rules.js';
import { CONFIG } from '../config.js';
import { createChoiceUI } from './choice-ui.js';
import { drawWorld as drawPvpWorld } from './render-lite.js';

const PASSIVE_SET = new Set((CONFIG.buildFocus && CONFIG.buildFocus.passives) || []);
// 玩法组件 → 武器 id（仅用于构筑遥测，不影响战斗）
const EVO_COMPS = {
  cannon: 'broadside', lightning: 'lightning',
  lantern: 'lantern', dolphin: 'dolphin', whirlpool: 'whirlpool', charge: 'charge',
  frost: 'frost', tentacle: 'tentacle',
  mine: 'mine', beacon: 'beacon', ballista: 'ballista', whalesong: 'whalesong',
};

const fmt = (sec) => {
  const s = Math.max(0, Math.ceil(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

function bar(ctx, x, y, w, h, k, color) {
  ctx.fillStyle = 'rgba(4,10,14,0.72)';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, Math.max(0, Math.min(1, k)) * w, h);
}

export class PvpMode {
  constructor(session, { driveShip = true } = {}) {
    this.id = 'pvp';
    this.coop = !!(session && session.mode === 'coop');
    this.name = this.coop ? '联机合作' : '联机 PvP';
    this.session = session;
    this.driveShip = driveShip; // true：本机船位姿由权威会话驱动，本地只做表现
    this.ghost = null;
    this.choiceUI = createChoiceUI();
    this.choiceUI.setActionHandler((act) => {
      if (this.session) this.session.submitAction(act);
    });
  }

  // §9.3 双方对向出生；与 PVP_RULES 保持一致，保证两张“同一张图”
  spawns() {
    return PVP_RULES.spawns.map((s) => ({ ...s }));
  }

  // 联机局不跑本机怪潮/BOSS；怪只存在于权威模拟里（快照同步）
  tunePhase(phase) {
    return { spawnRate: 0, cap: 0, speedMul: phase.speed, dmgMul: phase.dmg };
  }

  beforeUpdate(dt, game) {
    const s = this.session;
    if (!s) return;
    const ch = game.input.channel(0);
    s.setInput({ x: (ch.dx || 0) * (ch.mag || 0), y: (ch.dy || 0) * (ch.mag || 0) });
    s.update(dt);
    const view = s.getView();
    this.ghost = view.enemy ? { ...view.enemy } : null;
    this._applySelf(game, view);
    game.pvpEnemy = this.ghost;
  }

  // 把本局真实武器/等级/被动/进化整理成快照遥测；不参与 PvP 判定
  _buildOf(p) {
    const weapons = {};
    const passives = {};
    for (const [id, lv] of Object.entries(p.weapons || {})) {
      const n = Math.round(Number(lv)) || 0;
      if (n <= 0) continue;
      if (PASSIVE_SET.has(id)) passives[id] = n;
      else weapons[id] = n;
    }
    const evolved = [];
    for (const [comp, id] of Object.entries(EVO_COMPS)) {
      if (p[comp] && p[comp].evolved) evolved.push(id);
    }
    return { level: Math.max(1, Math.round(Number(p.level) || 1)), weapons, passives, evolved };
  }

  // 本机船的位姿/hp 由权威会话驱动；game.update 末尾再同步一次，避免本地物理把船推离权威位置
  _applySelf(game, view) {
    if (!this.driveShip || !view || !view.self) return;
    if (!game.players || !game.players[0] || !game.players[0].ship) return;
    const ship = game.players[0].ship;
    ship.x = view.self.x;
    ship.y = view.self.y;
    ship.angle = view.self.a || ship.angle;
    ship.vx = view.self.vx || 0;
    ship.vy = view.self.vy || 0;
    ship.hp = Math.max(0, view.self.hp);
    ship.wreck = !view.self.alive;
  }

  syncWrecks(game) {
    if (!this.session) return;
    this._applySelf(game, this.session.getView());
  }

  cameraTarget(game) {
    const view = this.session ? this.session.getView() : null;
    if (view && view.self) {
      return { x: view.self.x, y: view.self.y, vx: view.self.vx || 0, vy: view.self.vy || 0 };
    }
    return game.ship;
  }

  isDefeated() {
    const view = this.session ? this.session.getView() : null;
    if (!view || !view.ended) return false;
    if (this.coop || view.mode === 'coop') return !view.teamWin;
    return view.winner !== (this.session ? this.session.selfId : 0);
  }

  // 世界层：对手幽灵船 + 风暴圈
  renderWorld(ctx, game) {
    const view = this.session ? this.session.getView() : null;
    if (!view) return;
    const cam = game.camera;

    // 鱼群/真武器子弹/BOSS/复活点先画，风暴与对手幽灵船压在上层
    drawPvpWorld(ctx, game, view);

    const storm = view.storm;
    if (storm) {
      ctx.save();
      ctx.translate(-cam.x, -cam.y);
      if (storm.active) {
        ctx.strokeStyle = 'rgba(200,84,74,0.85)';
        ctx.lineWidth = 4;
        ctx.shadowColor = 'rgba(200,84,74,0.75)';
        ctx.shadowBlur = 18;
      } else {
        ctx.strokeStyle = 'rgba(216,185,120,0.2)';
        ctx.lineWidth = 2;
        ctx.setLineDash([12, 14]);
      }
      ctx.beginPath();
      ctx.arc(storm.x, storm.y, Math.max(10, storm.r), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    const enemy = view.enemy;
    if (enemy && enemy.alive) {
      const coop = view.mode === 'coop';
      const x = enemy.x - cam.x;
      const y = enemy.y - cam.y;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate((enemy.a || 0) + Math.PI / 2);
      ctx.fillStyle = coop ? 'rgba(143,216,176,0.92)' : 'rgba(255,138,122,0.92)';
      ctx.strokeStyle = coop ? 'rgba(214,242,244,0.9)' : 'rgba(255,214,200,0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -30);
      ctx.lineTo(14, 22);
      ctx.lineTo(-14, 22);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.fillStyle = coop ? 'rgba(143,216,176,0.95)' : 'rgba(255,138,122,0.95)';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(enemy.name || (coop ? '队友' : '对手'), x, y - 44);
      bar(ctx, x - 28, y - 38, 56, 5, (enemy.hp || 0) / (enemy.maxHp || 100), coop ? '#8fd8b0' : '#e06a5a');
      ctx.restore();
    }
  }

  // 屏幕层：阶段/倒计时/双方血量/连接状态
  renderUI(game) {
    const view = this.session ? this.session.getView() : null;
    if (!view) return;
    const ctx = game.ctx;
    const w = game.viewW;
    const self = view.self;
    const enemy = view.enemy;
    const isBattle = view.phase === 'battle';
    const coop = view.mode === 'coop';
    // 窄屏：比分板占中间，血条下移并缩短，避免 320/390 互相叠住
    const narrow = w < 520;
    const labelY = narrow ? 72 : 26;
    const barY = narrow ? 76 : 32;
    const bw = narrow ? Math.min(140, (w - 60) / 2) : 180;
    const xpY = narrow ? 90 : 44;
    const lvlY = narrow ? 98 : 50;
    const bossY = narrow ? 106 : 62;
    const bossLabelY = narrow ? 128 : 84;

    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(6,18,26,0.78)';
    ctx.fillRect(w / 2 - 110, 10, 220, 48);
    ctx.strokeStyle = isBattle ? 'rgba(200,84,74,0.6)' : 'rgba(216,185,120,0.4)';
    ctx.lineWidth = 1;
    ctx.strokeRect(w / 2 - 110, 10, 220, 48);
    ctx.fillStyle = isBattle ? '#ff9a8c' : '#d8b978';
    ctx.font = 'bold 13px sans-serif';
    const remain = isBattle ? view.battleLeft : view.buildLeft;
    ctx.fillText(`${phaseLabel(view.phase)} · ${fmt(remain)}`, w / 2, 30);
    ctx.fillStyle = '#d6f2f4';
    ctx.font = 'bold 17px sans-serif';
    const score = `${self ? self.score || 0 : 0}  :  ${enemy ? enemy.score || 0 : 0}`;
    ctx.fillText(view.ended ? '对局结束' : score, w / 2, 50);
    ctx.restore();

    ctx.save();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#f0d79c';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText('我方', 14, labelY);
    bar(ctx, 14, barY, bw, 9, self ? (self.hp || 0) / (self.maxHp || 100) : 0, '#8fd8b0');
    ctx.fillStyle = coop ? '#8fd8b0' : '#ff8a7a';
    ctx.textAlign = 'right';
    ctx.fillText(coop ? '队友' : '敌方', w - 14, labelY);
    bar(ctx, w - 14 - bw, barY, bw, 9, enemy ? (enemy.hp || 0) / (enemy.maxHp || 100) : 0, coop ? '#8fd8b0' : '#e06a5a');
    ctx.restore();

    // 等级/经验/复活充能
    if (self) {
      ctx.save();
      ctx.textAlign = 'left';
      ctx.fillStyle = '#d8b978';
      ctx.font = 'bold 10px sans-serif';
      ctx.fillText(`Lv${self.lvl || 1}`, 14, lvlY);
      const need = Math.max(1, self.xpNext || 1);
      bar(ctx, 52, xpY, Math.max(60, bw - 40), 4, (self.xp || 0) / need, '#d8b978');
      if (self.revive > 0) {
        const rx = 14 + bw + 12;
        ctx.strokeStyle = '#8fd8b0';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(rx, barY + 4, 7, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#8fd8b0';
        ctx.fillRect(rx - 1, barY - 1, 2, 10);
        ctx.fillRect(rx - 5, barY + 3, 10, 2);
      }
      ctx.restore();
    }

    // BOSS 血条：压在比分板下方
    const boss = view.boss;
    if (boss && !boss.dead) {
      const bw = Math.min(300, w - 40);
      const bx = (w - bw) / 2;
      ctx.save();
      ctx.fillStyle = 'rgba(6,18,26,0.72)';
      ctx.fillRect(bx - 2, bossY, bw + 4, 14);
      ctx.fillStyle = '#ff7a5a';
      ctx.fillRect(bx, bossY + 2, bw * Math.max(0, boss.hp / Math.max(1, boss.maxHp)), 8);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd0c2';
      ctx.font = 'bold 9px sans-serif';
      ctx.fillText(`海兽 · ${Math.ceil(boss.hp)}`, w / 2, bossLabelY);
      ctx.restore();
    }

    if (view.paused || view.stale) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(6,18,26,0.85)';
      ctx.fillRect(w / 2 - 150, game.viewH * 0.3, 300, 52);
      ctx.fillStyle = view.paused ? '#ff9a8c' : '#d8b978';
      ctx.font = 'bold 16px sans-serif';
      ctx.fillText(view.paused ? (coop ? '队友掉线 · 等待重连' : '对手掉线 · 等待重连') : '等待房主数据…', w / 2, game.viewH * 0.3 + 32);
      ctx.restore();
    }

    // 非模态三选一：侧边按钮/抽屉，不暂停世界
    this.choiceUI.render(ctx, game.viewW, game.viewH, view);
  }

  // 局内点击优先给 PvP 选卡 UI；未命中返回 false，摇杆/道具照常
  onTap(x, y, w, h, primary = true) {
    if (!primary) return false;
    const view = this.session ? this.session.getView() : null;
    return this.choiceUI.onTap(x, y, view, w, h);
  }
}

export function createPvpMode(session, opts = {}) {
  return new PvpMode(session, opts);
}

// 运行期接线助手（不改文件）：在 game.startRun() 之后调用即可把当前局切到 PvP
// 注意：主线仍需在菜单里提供“联机房间”入口并创建 session。
export function attachPvpToGame(game, session, opts = {}) {
  const mode = new PvpMode(session, opts);
  game.pvpSession = session;
  game.mode = mode;
  game.pvpEnemy = null;
  // 联机局由主机快照提供怪群，本地不保留单人怪潮与 BOSS
  if (game.fishSchool && Array.isArray(game.fishSchool.fishes)) game.fishSchool.fishes.length = 0;
  if (game.shark) game.shark.pendingShake = 0;
  if (game.boss) game.boss.active = false;
  if (game.input && game.input.setMode) game.input.setMode('pvp');
  return mode;
}
