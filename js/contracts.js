// 深海契约（P18-B5）：可选的风险/回报事件，出现率由海图潮汐档位决定（平潮 25% / 涨潮 55% / 怒潮 85%）。
// 契约不是强制规则：不签就完全没有负担；签约付一点船体，换分数与补给（断粮航线只换分数）。
import { hashSeed, mulberry32 } from './rng.js';

export const CONTRACT_DEF = {
  id: 'contract',
  name: '深海契约',
  hint: '停船签约 · 付一点船体换补给与分数',
  color: '#e6c27a',
  radius: 74,
  hold: 1.15,
  spawnAt: 24,
  life: 86,
};

const TWO_PI = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export class ContractBoard {
  constructor(map, seed, mods = null, opts = {}) {
    this.map = map;
    this.mods = mods || { contractChance: 0, reward: { contractScore: 120, contractItems: 1, contractHeal: 0.08, contractCost: 0.08 } };
    this.rng = mulberry32(hashSeed(`${seed || ''}::contracts`));
    this.t = 0;
    this.done = 0;
    this.declined = 0;
    this.offer = null;
    this.spawnAt = CONTRACT_DEF.spawnAt + this.rng() * 8;
    const chance = opts.force ? 1 : Math.max(0, Math.min(1, Number(this.mods.contractChance) || 0));
    this.rolled = this.rng();
    this.willOffer = this.rolled < chance;
    this.doneOffer = false;
    this._placed = false;
  }

  _place() {
    const m = this.map;
    const sp = (m.spawns && m.spawns[0]) || { x: m.center.x, y: m.center.y };
    let best = { x: m.center.x, y: m.center.y };
    for (let i = 0; i < 24; i++) {
      const a = this.rng() * TWO_PI;
      const d = 300 + this.rng() * 260;
      const x = clamp(sp.x + Math.cos(a) * d, 120, m.width - 120);
      const y = clamp(sp.y + Math.sin(a) * d, 120, m.height - 120);
      best = { x, y };
      let ok = true;
      for (const r of m.rocks || []) {
        if (r.sunk) continue;
        if (Math.hypot(x - r.x, y - r.y) < (r.r || 0) + 70) { ok = false; break; }
      }
      if (ok) break;
    }
    this.offer = {
      x: best.x, y: best.y,
      age: 0, hold: 0, used: false, dead: false,
      phase: this.rng() * TWO_PI,
    };
  }

  update(dt, game) {
    this.t += dt;
    if (game) {
      if (game._llRun) game._llRun.contracts = this.done;
      if (game._contracts === undefined) game._contracts = this.done;
    }
    if (!this.offer && this.willOffer && this.t >= this.spawnAt) {
      this._place();
      if (this.offer && game && game.hud && game.hud.onEvent) {
        game.hud.onEvent({
          type: 'banner',
          text: `深海契约浮现 · 停船签约（船体 −${Math.round((this.mods.reward.contractCost || 0.08) * 100)}% 换分数与补给）`,
          color: CONTRACT_DEF.color,
          long: true,
        });
      }
    }
    const ev = this.offer;
    if (!ev) return;
    if (ev.used) {
      ev.age += dt;
      if (ev.age > CONTRACT_DEF.life + 2) { ev.dead = true; this.offer = null; this.doneOffer = true; }
      return;
    }
    ev.age += dt;
    if (ev.age > CONTRACT_DEF.life) {
      ev.dead = true;
      this.offer = null;
      this.declined++;
      this.doneOffer = true;
      if (game && game.hud && game.hud.onEvent) {
        game.hud.onEvent({ type: 'banner', text: '深海契约沉回海底 · 未签约', color: '#8b9a94' });
      }
      return;
    }
    if (!game) return;
    let near = null, nd = Infinity;
    for (const p of game.players || []) {
      if (!p || p.wreck || !p.ship || p.ship.hp <= 0) continue;
      const d = Math.hypot(p.ship.x - ev.x, p.ship.y - ev.y);
      if (d <= CONTRACT_DEF.radius + 18 && d < nd) { nd = d; near = p; }
    }
    if (!near) { ev.hold = Math.max(0, ev.hold - dt * 1.6); return; }
    ev.hold = Math.min(CONTRACT_DEF.hold, ev.hold + dt);
    if (ev.hold < CONTRACT_DEF.hold) return;
    this._sign(ev, near, game);
  }

  _sign(ev, p, game) {
    ev.used = true;
    ev.age = 0;
    this.done += 1;
    const R = this.mods.reward || {};
    const s = p.ship;
    const cost = Math.max(0, Number(R.contractCost) || 0.08);
    if (s.hp > 1) s.hp = Math.max(1, s.hp - s.maxHp * cost);
    const heal = Math.max(0, Number(R.contractHeal) || 0);
    if (heal > 0) s.hp = Math.min(s.maxHp, s.hp + s.maxHp * heal);
    const score = Math.max(0, R.contractScore | 0);
    if (game.hud) game.hud.score += score;
    game.eventScore = (game.eventScore || 0) + score;
    let dropped = 0;
    const wantItems = Math.max(0, R.contractItems | 0);
    if (!game._llNoItems && wantItems > 0 && Array.isArray(game.itemNodes)) {
      const kinds = ['repair', 'powder', 'sail', 'ghost', 'vortex', 'horn', 'stasis', 'sonar'];
      for (let i = 0; i < wantItems; i++) {
        const a = this.rng() * TWO_PI;
        const d = 34 + this.rng() * 44;
        game.itemNodes.push({
          x: clamp(ev.x + Math.cos(a) * d, 40, this.map.width - 40),
          y: clamp(ev.y + Math.sin(a) * d, 40, this.map.height - 40),
          kind: kinds[(this.done + i) % kinds.length], taken: false, fromEvent: 'contract',
        });
        dropped++;
      }
    } else {
      // 断粮航线：不给补给，改为折算分数，签约不亏
      game.hud.score += score;
      game.eventScore = (game.eventScore || 0) + score;
    }
    if (game._llRun) game._llRun.contracts = this.done;
    game._contracts = this.done;
    if (game.hud && game.hud.onEvent) {
      game.hud.onEvent({
        type: 'banner',
        text: `深海契约已签 · +${score} 分${dropped ? ` · 补给 ×${dropped}` : ''}`,
        color: CONTRACT_DEF.color,
        long: true,
      });
    }
    if (game.sound) game.sound.play('item');
    if (game.events) game.events.push({ type: 'contractSign', x: ev.x, y: ev.y, playerId: p.id });
  }

  render(ctx, cam, time = 0) {
    const ev = this.offer;
    if (!ev) return;
    const x = ev.x - cam.x, y = ev.y - cam.y;
    if (x < -160 || x > cam.viewW + 160 || y < -160 || y > cam.viewH + 160) return;
    const d = CONTRACT_DEF;
    const pulse = 0.5 + 0.5 * Math.sin(time * 2.4 + ev.phase);
    ctx.save();
    ctx.globalAlpha = ev.used ? Math.max(0, 1 - ev.age / 1.4) : 1;
    ctx.translate(x, y);
    // 契约圈
    ctx.globalAlpha *= 0.30 + 0.10 * pulse;
    ctx.strokeStyle = d.color;
    ctx.lineWidth = 2.5;
    ctx.setLineDash([9, 8]);
    ctx.beginPath(); ctx.arc(0, 0, d.radius, 0, TWO_PI); ctx.stroke();
    ctx.setLineDash([]);
    // 契印：菱形石板 + 中央金线
    ctx.globalAlpha = ev.used ? 0.35 : 0.95;
    ctx.rotate(time * 0.12 + ev.phase * 0.05);
    ctx.fillStyle = 'rgba(18,26,22,0.88)';
    ctx.strokeStyle = d.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -26); ctx.lineTo(22, 0); ctx.lineTo(0, 26); ctx.lineTo(-22, 0); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.rotate(-(time * 0.12 + ev.phase * 0.05));
    ctx.strokeStyle = '#ffe6a8';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, -13); ctx.lineTo(0, 13);
    ctx.moveTo(-9, 0); ctx.lineTo(9, 0);
    ctx.stroke();
    // 读条环
    if (!ev.used && ev.hold > 0.02) {
      const k = Math.min(1, ev.hold / d.hold);
      ctx.strokeStyle = '#ffe6a8';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, d.radius + 12, -Math.PI / 2, -Math.PI / 2 + TWO_PI * k);
      ctx.stroke();
    }
    // 名称
    if (!ev.used) {
      ctx.rotate(-0);
      ctx.font = 'bold 12px "Microsoft YaHei",sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const label = d.name;
      const w = ctx.measureText(label).width + 14;
      ctx.fillStyle = 'rgba(4,10,14,0.78)';
      ctx.fillRect(-w / 2, -d.radius - 30, w, 19);
      ctx.fillStyle = d.color;
      ctx.fillText(label, 0, -d.radius - 20);
    }
    ctx.restore();
  }
}
