// §5.2 新增武器：引雷桅杆 / 鱼叉炮台 / 照明灯笼
// 每件一句话规则；满级 + 指定被动 → 进化质变（如风暴之心 / 深渊潮汐；部分武器 P19-10 起无进化线）
import { CONFIG } from './config.js';
import { lrand } from './rng.js';
import { fishDamageMul } from './content.js';
import { applyStatus, statusSystem } from './statuses.js';
import { STATUS } from './statusConfig.js';
import { ART, WEAPON_ART, hexA as wHexA, inkStroke } from './artstyle.js';

// P20-08：武器灯点统一四芒刻线（去圆形光晕）
function wTicks(ctx, x, y, rx, ry, color, alpha = 0.55) {
  if (!(alpha > 0)) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.5;
  ctx.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + 0.38;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * rx * 0.55, y + Math.sin(a) * ry * 0.55);
    ctx.lineTo(x + Math.cos(a) * rx * 1.45, y + Math.sin(a) * ry * 1.45);
    ctx.stroke();
  }
  ctx.restore();
}

// 统一的命中结算（新武器共用）：伤害 / 受击闪 / 击杀事件
function hurt(f, dmg, events, playerId, src) {
  if (f.dead) return false;
  f.hp -= dmg * fishDamageMul(f);
  f.hitFlash = 1;
  if (f.hp <= 0) {
    f.dead = true;
    events.push({
      type: 'kill', x: f.x, y: f.y, score: CONFIG.fish.score,
      playerId, xp: (CONFIG.fish.kinds[f.kind] || {}).xp || 1,
      kind: f.kind, damage: dmg, src,
    });
  } else {
    events.push({ type: 'hit', x: f.x, y: f.y, damage: dmg, src });
  }
  return true;
}

function nearestFish(x, y, fishes) {
  let best = null, bd = Infinity;
  for (const f of fishes) {
    if (f.dead) continue;
    const d = (f.x - x) * (f.x - x) + (f.y - y) * (f.y - y);
    if (d < bd) { bd = d; best = f; }
  }
  return best;
}

// 引雷桅杆：每 3 秒随机劈一个怪；进化后连锁多目标
export class Lightning {
  constructor(ship) {
    this.ship = ship;
    this.level = 0;
    this.evolved = false;
    this.timer = 1.6;
    this.bolts = [];
  }

  setLevel(lv) {
    this.level = lv;
    if (lv > 0 && this.timer > CONFIG.weapons.lightning.interval[Math.max(0, lv - 1)]) {
      this.timer = CONFIG.weapons.lightning.interval[lv - 1];
    }
  }

  update(dt, fishes, events, fishesAll = fishes) {
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      this.bolts[i].t -= dt;
      if (this.bolts[i].t <= 0) this.bolts.splice(i, 1);
    }
    if (this.level <= 0) return;
    const w = CONFIG.weapons.lightning;
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = w.interval[this.level - 1] * (this.evolved ? 0.75 : 1) * (this.ship.cdMul || 1);
    const hits = 1 + w.extra[this.level - 1] + (this.evolved ? 2 : 0);
    const used = new Set();
    for (let k = 0; k < hits; k++) {
      // 优先船附近，其次任意存活鱼；不重复劈同一条
      let target = null, bd = Infinity;
      for (const f of fishesAll) {
        if (f.dead || used.has(f)) continue;
        const d = (f.x - this.ship.x) ** 2 + (f.y - this.ship.y) ** 2;
        if (d < bd) { bd = d; target = f; }
      }
      if (!target) break;
      used.add(target);
      // 导电：电鳗吃额外雷伤，是"引雷桅杆"的专属反制目标
      const dmg = Math.round(w.damage[this.level - 1] * (target.kind === 'eel' ? w.vsEel : 1));
      // 感电：先挂标记；若目标湿身，按本次雷伤连锁到附近鱼
      applyStatus(target, 'shock', {
        fishes: fishesAll, events, playerId: this.ship.playerId, src: 'lightning',
        damage: dmg, evolved: this.evolved, mods: this.ship.statusMods,
        x: target.x, y: target.y,
      });
      target.hp -= dmg;
      target.hitFlash = 1;
      this.bolts.push({ x1: this.ship.x, y1: this.ship.y - 20, x2: target.x, y2: target.y, t: 0.22, seed: Math.random() * 9 });
      // 同屏电弧上限：高等级一次齐射也不让白线叠成白屏（表现上限，不改伤害次数）
      if (this.bolts.length > 7) this.bolts.splice(0, this.bolts.length - 7);
      if (target.hp <= 0 && !target.dead) {
        target.dead = true;
        events.push({ type: 'kill', x: target.x, y: target.y, score: CONFIG.fish.score, playerId: this.ship.playerId, xp: (CONFIG.fish.kinds[target.kind] || {}).xp || 1, kind: target.kind, damage: dmg, src: 'lightning' });
      } else {
        events.push({ type: 'hit', x: target.x, y: target.y, damage: dmg, src: 'lightning' });
      }
    }
  }

  render(ctx, cam) {
    const wa = WEAPON_ART.lightning;
    // 风暴之心：进化后桅顶双叉常驻电弧（持续形态，不等开火前摇）
    if (this.level > 0 && this.evolved) {
      const ex = this.ship.x - cam.x, ey = this.ship.y - 20 - cam.y;
      ctx.save();
      const ph = (this.timer * 5.5) % 6.28;
      ctx.globalAlpha = 0.52 + 0.22 * Math.sin(ph * 2);
      ctx.strokeStyle = wa.light;
      ctx.lineWidth = 1.3;
      ctx.lineJoin = 'round';
      for (const sd of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(ex, ey - 9);
        ctx.lineTo(ex + sd * (7 + 2 * Math.sin(ph + sd)), ey - 15);
        ctx.lineTo(ex + sd * 4, ey - 21);
        ctx.lineTo(ex + sd * (11 + Math.sin(ph * 1.7)), ey - 26);
        ctx.stroke();
      }
      ctx.globalAlpha = 0.34;
      ctx.strokeStyle = wa.main;
      ctx.beginPath();
      ctx.arc(ex, ey - 9, 10 + 1.5 * Math.sin(ph), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    // 开火前摇：桅顶聚电（纯表现，不改变射击间隔与落点）
    if (this.level > 0 && this.timer > 0 && this.timer < 0.38) {
      const k = 1 - this.timer / 0.38; // 0→1：越接近开火越亮、电弧越长
      const x = this.ship.x - cam.x, y = this.ship.y - 20 - cam.y;
      ctx.save();
      ctx.globalAlpha = 0.12 + 0.22 * k;
      ctx.fillStyle = wa.glow;
      ctx.beginPath();
      ctx.arc(x, y, 7 + 17 * k, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.5 + 0.34 * k;
      ctx.fillStyle = wa.light;
      ctx.beginPath();
      ctx.arc(x, y, 2.4 + 3.2 * k, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      // 聚电小电弧：三根短线绕桅顶抖，越接近开火越密
      ctx.strokeStyle = wa.main;
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 3; i++) {
        const a = (this.timer * 17 + i * 2.1) % (Math.PI * 2);
        const r0 = 5 + 9 * k, r1 = r0 + 4 + 5 * k;
        ctx.globalAlpha = (0.20 + 0.34 * k) * (0.6 + 0.4 * Math.sin(this.timer * 40 + i));
        ctx.beginPath();
        ctx.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0);
        ctx.lineTo(x + Math.cos(a + 0.5) * r1, y + Math.sin(a + 0.5) * r1);
        ctx.stroke();
      }
      ctx.restore();
    }
    for (const b of this.bolts) {
      const k = Math.min(1, b.t / 0.22);
      const fade = k * k;              // 存在时间衰减：新电弧亮，旧电弧快速退掉
      const x1 = b.x1 - cam.x, y1 = b.y1 - cam.y;
      const x2 = b.x2 - cam.x, y2 = b.y2 - cam.y;
      // 折线点：主杆抖动 + 两条分叉（雷击的"毛刺"）
      const pts = [];
      const steps = 7;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const jag = i === 0 || i === steps ? 0 : 1;
        pts.push({
          x: x1 + (x2 - x1) * t + Math.sin(b.seed + i * 2.1) * 10 * jag * (1 - t * 0.4),
          y: y1 + (y2 - y1) * t + Math.cos(b.seed + i * 1.7) * 10 * jag * (1 - t * 0.4),
        });
      }
      // 中心抑制：船体附近的高亮收掉，避免电弧把船和敌人轮廓洗白
      const sx = this.ship.x - cam.x, sy = this.ship.y - cam.y;
      let dmin = Infinity;
      for (const p of pts) dmin = Math.min(dmin, Math.hypot(p.x - sx, p.y - sy));
      const near = 0.42 + 0.58 * Math.min(1, dmin / 150);
      const stroke = (w, color, alpha) => {
        ctx.globalAlpha = alpha * fade * near;
        ctx.strokeStyle = color;
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
        ctx.stroke();
      };
      ctx.save();
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      // 三层：外晕 → 中层 → 亮核（纸白核压过暗海，外晕保持柔和）
      stroke(9, '#1E4A4E', 0.16);
      stroke(4.5, wa.glow, 0.34);
      stroke(1.6, wa.light, 0.86);
      // 分叉
      const bi = 3;
      for (const side of [-1, 1]) {
        const bp = pts[bi];
        ctx.globalAlpha = 0.34 * fade * near;
        ctx.strokeStyle = wa.main;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(bp.x, bp.y);
        ctx.lineTo(bp.x + side * 12, bp.y + 10);
        ctx.lineTo(bp.x + side * 17, bp.y + 7);
        ctx.stroke();
      }
      // 端点闪光：纸白芯 + 墨线
      ctx.globalAlpha = 0.8 * fade * near;
      ctx.fillStyle = wa.light;
      for (const p of [pts[0], pts[pts.length - 1]]) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = ART.ink;
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
      ctx.globalAlpha = 0.2 * fade * near;
      ctx.beginPath();
      ctx.arc(pts[pts.length - 1].x, pts[pts.length - 1].y, 9, 0, Math.PI * 2);
      ctx.fill();
      // 落雷柱：目标点从天而降的竖向光柱 + 扩散冲击环
      const tx = pts[pts.length - 1].x, ty = pts[pts.length - 1].y;
      ctx.globalAlpha = 0.20 * fade * near;
      ctx.strokeStyle = wa.glow;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(tx, ty - 150);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      ctx.globalAlpha = 0.74 * fade * near;
      ctx.strokeStyle = wa.light;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(tx, ty - 150);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      ctx.globalAlpha = 0.42 * fade * near;
      ctx.strokeStyle = wa.main;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(tx, ty, 8 + 26 * (1 - k), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }
}

// 鱼叉炮台：穿透直线，钉住精英；进化后命中爆炸
export class Harpoon {
  constructor(ship) {
    this.ship = ship;
    this.level = 0;
    this.evolved = false;
    this.timer = 0.8;
    this.spears = [];
  }

  setLevel(lv) { this.level = lv; }

  update(dt, fishes, events) {
    const w = CONFIG.weapons.harpoon;
    if (this.level > 0) {
      this.timer -= dt;
      if (this.timer <= 0) {
        this.timer = w.interval[this.level - 1] * (this.ship.cdMul || 1);
        const t = nearestFish(this.ship.x, this.ship.y, fishes);
        if (t) {
          const a = Math.atan2(t.y - this.ship.y, t.x - this.ship.x);
          this.spears.push({
            x: this.ship.x, y: this.ship.y,
            vx: Math.cos(a) * w.speed, vy: Math.sin(a) * w.speed,
            life: 0.8 * (this.ship.rangeMul || 1), hits: 0, max: w.pierce[this.level - 1],
            dmg: w.damage[this.level - 1],
          });
        }
      }
    }
    for (let i = this.spears.length - 1; i >= 0; i--) {
      const s = this.spears[i];
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.life -= dt;
      for (const f of fishes) {
        if (f.dead || (s._hit && s._hit.has(f))) continue;
        const dx = s.x - f.x, dy = s.y - f.y;
        const rr = 12 + f.radius;
        if (dx * dx + dy * dy > rr * rr) continue;
        (s._hit || (s._hit = new Set())).add(f);
        // 鱼叉穿刺：叠加湿身，为雷电连锁 / 冰霜冻结做铺垫
        applyStatus(f, 'wet', {
          events, playerId: this.ship.playerId, stacks: 1 + (this.evolved ? 1 : 0),
          evolved: this.evolved, mods: this.ship.statusMods, x: f.x, y: f.y,
        });
        f.hp -= s.dmg;
        f.hitFlash = 1;
        s.hits++;
        if (this.evolved) this._boom(f.x, f.y, fishes, events, s.dmg * 0.6);
        if (f.hp <= 0 && !f.dead) {
          f.dead = true;
          events.push({ type: 'kill', x: f.x, y: f.y, score: CONFIG.fish.score, playerId: this.ship.playerId, xp: (CONFIG.fish.kinds[f.kind] || {}).xp || 1, kind: f.kind, damage: s.dmg, src: 'harpoon' });
        } else {
          events.push({ type: 'hit', x: f.x, y: f.y, damage: s.dmg, src: 'harpoon' });
        }
        if (s.hits >= s.max) { s.life = 0; break; }
      }
      if (s.life <= 0) this.spears.splice(i, 1);
    }
  }

  _boom(x, y, fishes, events, dmg) {
    for (const f of fishes) {
      if (f.dead) continue;
      const dx = f.x - x, dy = f.y - y;
      const rr = 58 + f.radius;
      if (dx * dx + dy * dy > rr * rr) continue;
      // 进化鱼叉的落点爆炸也会打湿周围鱼群
      applyStatus(f, 'wet', {
        events, playerId: this.ship.playerId, stacks: 1, evolved: true,
        mods: this.ship.statusMods, x: f.x, y: f.y,
      });
      f.hp -= dmg;
      f.hitFlash = 1;
      if (f.hp <= 0 && !f.dead) {
        f.dead = true;
        events.push({ type: 'kill', x: f.x, y: f.y, score: CONFIG.fish.score, playerId: this.ship.playerId, xp: (CONFIG.fish.kinds[f.kind] || {}).xp || 1, kind: f.kind, damage: dmg, src: 'harpoon' });
      }
    }
  }

  render(ctx, cam) {
    const wa = WEAPON_ART.harpoon;
    for (const s of this.spears) {
      const x = s.x - cam.x, y = s.y - cam.y;
      const a = Math.atan2(s.vy, s.vx);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(a);
      // 弹道拖尾：外层柔晕 + 墨线骨白，远处也能看出鱼叉从哪来
      ctx.globalAlpha = 0.2;
      ctx.strokeStyle = wa.glow;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(-46, 0);
      ctx.lineTo(-16, 0);
      ctx.stroke();
      ctx.globalAlpha = 0.95;
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 4.4;
      ctx.beginPath();
      ctx.moveTo(-18, 0);
      ctx.lineTo(10, 0);
      ctx.stroke();
      ctx.strokeStyle = wa.main;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-18, 0);
      ctx.lineTo(10, 0);
      ctx.stroke();
      ctx.fillStyle = wa.light;
      ctx.beginPath();
      ctx.moveTo(19, 0); ctx.lineTo(6, -5.5); ctx.lineTo(6, 5.5);
      ctx.closePath();
      ctx.fill();
      inkStroke(ctx, 1.8, ART.ink);
      ctx.restore();
    }
  }
}

// 照明灯笼：吸引小怪向船聚拢；进化后聚怪范围持续灼烧
export class Lantern {
  constructor(ship) {
    this.ship = ship;
    this.level = 0;
    this.evolved = false;
    this.tick = 0;
    this.phase = 0;
  }

  setLevel(lv) { this.level = lv; }

  get radius() {
    if (this.level <= 0) return 0;
    return CONFIG.weapons.lantern.radius[this.level - 1] * (this.evolved ? 1.25 : 1) * (this.ship.rangeMul || 1);
  }

  update(dt, fishes, events) {
    if (this.level <= 0) return;
    this.phase += dt;
    const w = CONFIG.weapons.lantern;
    const r = this.radius;
    const pull = w.pull[this.level - 1];
    // 灯诱：把鱼拉住在灯域内圈（不再直拖船体），既聚怪又不送贴脸
    const hold = r * (w.hold || 0.55);
    for (const f of fishes) {
      if (f.dead) continue;
      const dx = this.ship.x - f.x, dy = this.ship.y - f.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d >= r * 3.2) continue;
      f.lanternT = Math.max(f.lanternT || 0, 0.8);
      // 灯诱只拉"饵鱼"：河豚/电鳗/鮟鱇是危险物，不会被灯拖到船边
      if (f.kind === 'puffer' || f.kind === 'eel' || f.kind === 'angler') continue;
      if (d > hold) {
        f.x += (dx / d) * pull * dt;
        f.y += (dy / d) * pull * dt;
      } else if (d < hold * 0.72) {
        // 太近则轻微外推：避免灯船被自己吸来的怪贴脸
        f.x -= (dx / d) * pull * 0.5 * dt;
        f.y -= (dy / d) * pull * 0.5 * dt;
      }
    }
    // 灯油灼烧：所有等级都有基础伤害（灯船的清怪来源，不再只是纯辅助）
    this.tick -= dt;
    if (this.tick <= 0) {
      this.tick = w.burnTick || 0.5;
      const dmg = (w.burn[this.level - 1] || 0) * (this.evolved ? 1.5 : 1);
      const burnR = r * 0.9;
      // 灯油本身是火源：灯域覆盖到的油污区直接引爆（不需要鱼身上有火）
      statusSystem.igniteAt(this.ship.x, this.ship.y, burnR, {
        events, fishes, playerId: this.ship.playerId,
      });
      for (const f of fishes) {
        if (f.dead) continue;
        const dx = f.x - this.ship.x, dy = f.y - this.ship.y;
        if (dx * dx + dy * dy > burnR * burnR) continue;
        // 灯油：把燃烧状态挂到鱼身上；落在油污区会直接引爆
        applyStatus(f, 'burn', {
          events, playerId: this.ship.playerId, evolved: this.evolved,
          mods: this.ship.statusMods, x: f.x, y: f.y,
        });
        hurt(f, dmg, events, this.ship.playerId, 'fire');
      }
    }
  }

  render(ctx, cam) {
    if (this.level <= 0) return;
    const wa = WEAPON_ART.lantern;
    const x = this.ship.x - cam.x, y = this.ship.y - cam.y;
    const r = this.radius * (0.96 + 0.04 * Math.sin(this.phase * 2.4));
    ctx.save();
    // 灯域：中心暖光晕 + 外圈柔和墨边，读成"灯照到的一圈水"
    const g = ctx.createRadialGradient(x, y, r * 0.15, x, y, r);
    g.addColorStop(0, wHexA(wa.main, this.evolved ? 0.11 : 0.08));
    g.addColorStop(0.7, wHexA(wa.glow, this.evolved ? 0.06 : 0.035));
    g.addColorStop(1, wHexA(wa.glow, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    // 缓慢旋转的两段弧（纸色灯纹，压在暗海上）
    ctx.lineCap = 'round';
    for (let i = 0; i < 2; i++) {
      const a0 = this.phase * (0.6 + i * 0.25) + i * Math.PI;
      ctx.globalAlpha = (this.evolved ? 0.58 : 0.42) * (1 - i * 0.3);
      ctx.strokeStyle = i === 0 ? ART.ink : wa.light;
      ctx.lineWidth = 3.6 - i * 0.9;
      ctx.beginPath();
      ctx.arc(x, y, r * (0.86 + i * 0.1), a0, a0 + 1.1);
      ctx.stroke();
      ctx.globalAlpha *= 0.9;
      ctx.strokeStyle = wa.light;
      ctx.lineWidth = 1.6 - i * 0.4;
      ctx.beginPath();
      ctx.arc(x, y, r * (0.86 + i * 0.1), a0, a0 + 1.1);
      ctx.stroke();
    }
    // 深渊诱灯：内圈灯瞳 + 六道引鱼刻度（持续形态，区别于普通照明灯笼的单薄灯域）
    if (this.evolved) {
      const inner = r * 0.46;
      ctx.globalAlpha = 0.42 + 0.14 * Math.sin(this.phase * 2.2);
      ctx.strokeStyle = ART.verdig;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.arc(x, y, inner, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = wa.light;
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 6; i++) {
        const a = this.phase * 0.35 + i * Math.PI / 3;
        ctx.beginPath();
        ctx.moveTo(x + Math.cos(a) * inner * 0.72, y + Math.sin(a) * inner * 0.72);
        ctx.lineTo(x + Math.cos(a) * inner * 1.18, y + Math.sin(a) * inner * 1.18);
        ctx.stroke();
      }
    }
    ctx.restore();
  }
}

// ── 附录·召唤流派：海豚伙伴 ─────────────────────────────────────────
// 一句话规则：召唤海豚绕船巡游，自动扑咬最近的鱼；等级提升数量/伤害/索敌
export class Dolphin {
  constructor(ship) {
    this.ship = ship;
    this.level = 0;
    this.evolved = false;
    this.variant = 'base'; // P21-02 branch: 破浪箭豚（船头直线穿刺）
    this.orbitA = 0;
    this.pets = [];
  }

  setLevel(lv) { this.level = lv; }

  // 破浪箭豚：不再绕船追咬；海豚伏在船头弩轨上，沿船头方向直线穿刺整列鱼
  _updateBranch(dt, fishes, events) {
    const w = CONFIG.weapons.dolphin;
    const evo = CONFIG.evolution;
    const s = this.ship;
    const n = this.level > 0 ? w.count[this.level - 1] : 0;
    while (this.pets.length < n) {
      const i = this.pets.length;
      this.pets.push({
        x: s.x, y: s.y, angle: s.angle, state: 'idle', dist: 0,
        hitSet: null, flash: 0, cd: i * (evo.evoDolphinBranchStagger || 0.28),
      });
    }
    if (this.pets.length > n) this.pets.length = n;
    if (!n) return;
    const dmg = w.damage[this.level - 1] * (evo.evoDolphinBranchDmg || 1.15) * (this.dmgMul || 1);
    const speed = w.speed[this.level - 1] * (evo.evoDolphinBranchSpeedMul || 1.45);
    const maxDist = w.aggro[this.level - 1] * (evo.evoDolphinBranchRangeMul || 1.2);
    const radius = evo.evoDolphinBranchRadius || 20;
    for (let i = 0; i < this.pets.length; i++) {
      const d = this.pets[i];
      if (!d.state) d.state = 'idle';
      d.flash = Math.max(0, d.flash - dt * 4);
      d.cd = Math.max(0, (d.cd || 0) - dt);
      if (d.state === 'idle') {
        const off = (i - (n - 1) / 2) * 0.26;
        d.x = s.x + Math.cos(s.angle + off) * 14;
        d.y = s.y + Math.sin(s.angle + off) * 14;
        d.angle = s.angle;
        if (d.cd <= 0) {
          d.angle = s.angle + (i - (n - 1) / 2) * 0.10;
          d.state = 'out';
          d.dist = 0;
          d.hitSet = new Set();
          d.flash = 1;
          d.cd = evo.evoDolphinBranchCd || 1.15;
          events.push({ type: 'dolphinLaunch', x: d.x, y: d.y, angle: d.angle, playerId: s.playerId });
        }
      } else if (d.state === 'out') {
        const step = speed * dt;
        d.x += Math.cos(d.angle) * step;
        d.y += Math.sin(d.angle) * step;
        d.dist += step;
        for (const f of fishes) {
          if (f.dead || d.hitSet.has(f)) continue;
          const rr = radius + (f.radius || 0);
          const dx = f.x - d.x, dy = f.y - d.y;
          if (dx * dx + dy * dy > rr * rr) continue;
          d.hitSet.add(f);
          if (this.wetOnHit) {
            applyStatus(f, 'wet', {
              stacks: 1, events, playerId: s.playerId,
              mods: s.statusMods, x: f.x, y: f.y,
            });
          }
          if (!f.knockImmune) {
            f.x += Math.cos(d.angle) * 8;
            f.y += Math.sin(d.angle) * 8;
          }
          f.hp -= dmg;
          f.hitFlash = 1;
          events.push({ type: 'hit', x: f.x, y: f.y, damage: dmg, src: 'dolphinBranch' });
          if (f.hp <= 0 && !f.dead) {
            f.dead = true;
            events.push({
              type: 'kill', x: f.x, y: f.y, score: CONFIG.fish.score,
              playerId: s.playerId, xp: (CONFIG.fish.kinds[f.kind] || {}).xp || 1,
              kind: f.kind, damage: dmg, src: 'dolphinBranch',
            });
          }
        }
        if (d.dist >= maxDist) { d.state = 'return'; d.dist = 0; }
      } else {
        const dx = s.x - d.x, dy = s.y - d.y;
        const dist = Math.hypot(dx, dy) || 1;
        const step = speed * 1.5 * dt;
        if (dist <= step + 16) {
          d.state = 'idle';
          d.x = s.x; d.y = s.y;
        } else {
          d.x += (dx / dist) * step;
          d.y += (dy / dist) * step;
          d.angle = Math.atan2(dy, dx);
        }
      }
    }
  }

  update(dt, fishes, events) {
    if (this.evolved && this.variant === 'branch') {
      this._updateBranch(dt, fishes, events);
      return;
    }
    const w = CONFIG.weapons.dolphin;
    const evo = CONFIG.evolution;
    const want = this.level > 0 ? w.count[this.level - 1] + (this.evolved ? evo.summonCount : 0) : 0;
    while (this.pets.length < want) {
      const a = this.pets.length * 2.1;
      this.pets.push({
        x: this.ship.x + Math.cos(a) * w.orbit,
        y: this.ship.y + Math.sin(a) * w.orbit,
        angle: a, target: null, cd: 0, flash: 0,
      });
    }
    if (this.pets.length > want) this.pets.length = want;
    if (!this.pets.length) return;

    this.orbitA += dt * 1.35;
    const speed = w.speed[this.level - 1];
    const aggro2 = w.aggro[this.level - 1] ** 2;
    const dmg = w.damage[this.level - 1] * (this.evolved ? CONFIG.evolution.summonDmg : 1) * (this.dmgMul || 1);
    for (let i = 0; i < this.pets.length; i++) {
      const d = this.pets[i];
      d.cd = Math.max(0, d.cd - dt);
      d.flash = Math.max(0, d.flash - dt * 4);

      let target = d.target;
      if (!target || target.dead) {
        target = null;
        let bd = aggro2;
        for (const f of fishes) {
          if (f.dead) continue;
          const dd = (f.x - this.ship.x) ** 2 + (f.y - this.ship.y) ** 2;
          if (dd < bd) { bd = dd; target = f; }
        }
        d.target = target;
      }
      const oa = this.orbitA + i * 2.1;
      const ox = this.ship.x + Math.cos(oa) * w.orbit;
      const oy = this.ship.y + Math.sin(oa) * w.orbit;
      const far = (d.x - this.ship.x) ** 2 + (d.y - this.ship.y) ** 2 > w.leash * w.leash;
      const hunt = target && !far;
      const tx = hunt ? target.x : ox;
      const ty = hunt ? target.y : oy;
      const sp = hunt ? speed : speed * 0.7;

      const ang = Math.atan2(ty - d.y, tx - d.x);
      let da = ang - d.angle;
      while (da > Math.PI) da -= Math.PI * 2;
      while (da < -Math.PI) da += Math.PI * 2;
      d.angle += Math.max(-9 * dt, Math.min(9 * dt, da));
      d.x += Math.cos(d.angle) * sp * dt;
      d.y += Math.sin(d.angle) * sp * dt;

      if (hunt && d.cd <= 0) {
        const rr = target.radius + 14;
        const dd = (target.x - d.x) ** 2 + (target.y - d.y) ** 2;
        if (dd < rr * rr) {
          // 群游本能：召唤物咬中带起水花 → 湿身
          if (this.wetOnHit) {
            applyStatus(target, 'wet', {
              stacks: 1, events, playerId: this.ship.playerId,
              mods: this.ship.statusMods, x: target.x, y: target.y,
            });
          }
          target.hp -= dmg;
          target.hitFlash = 1;
          d.cd = w.hitCd;
          d.flash = 1;
          events.push({ type: 'hit', x: target.x, y: target.y, damage: dmg, src: 'dolphin' });
          if (target.hp <= 0 && !target.dead) {
            target.dead = true;
            events.push({
              type: 'kill', x: target.x, y: target.y, score: CONFIG.fish.score,
              playerId: this.ship.playerId, xp: (CONFIG.fish.kinds[target.kind] || {}).xp || 1,
              kind: target.kind, damage: dmg, src: 'dolphin',
            });
            d.target = null;
          }
        }
      }
    }
  }

  _renderBranch(ctx, cam) {
    const wa = WEAPON_ART.dolphin;
    for (const d of this.pets) {
      const x = d.x - cam.x, y = d.y - cam.y;
      const out = d.state === 'out';
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(d.angle || 0);
      if (out) {
        // 出水箭豚：细长梭形 + 青色水线，读成"射出去的"
        ctx.globalAlpha = 0.34 + d.flash * 0.36;
        ctx.strokeStyle = '#8fe8ff';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(-20, -5); ctx.lineTo(-58, -1.5);
        ctx.moveTo(-20, 5); ctx.lineTo(-58, 1.5);
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#dff6ff';
        ctx.beginPath();
        ctx.moveTo(18, 0);
        ctx.quadraticCurveTo(3, -8, -15, -1.5);
        ctx.lineTo(-24, -6); ctx.lineTo(-20, 0); ctx.lineTo(-24, 6);
        ctx.lineTo(-15, 1.5);
        ctx.quadraticCurveTo(3, 8, 18, 0);
        ctx.closePath();
        ctx.fill();
        inkStroke(ctx, 2.0, ART.ink);
        ctx.fillStyle = '#8fe8ff';
        ctx.beginPath();
        ctx.moveTo(-2, -6); ctx.lineTo(3, -14); ctx.lineTo(7, -6);
        ctx.closePath();
        ctx.fill();
        inkStroke(ctx, 1.4, ART.ink);
        ctx.beginPath();
        ctx.arc(0, 0, 20, -0.8, 0.8);
        ctx.strokeStyle = '#bfe8ff';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      } else {
        // 待发/回收：伏在船头弩轨上的小豚，头顶充能刻度
        ctx.globalAlpha = d.state === 'return' ? 0.7 : 0.92;
        ctx.fillStyle = '#bfe8ff';
        ctx.beginPath();
        ctx.ellipse(0, 0, 9, 4.4, 0, 0, Math.PI * 2);
        ctx.fill();
        inkStroke(ctx, 1.6, ART.ink);
        ctx.beginPath();
        ctx.moveTo(-8, 0); ctx.lineTo(-14, -4); ctx.lineTo(-14, 4); ctx.closePath();
        ctx.fillStyle = wa.main; ctx.fill();
        inkStroke(ctx, 1.2, ART.ink);
        if (d.state === 'idle') {
          const k = d.cd > 0 ? 1 - d.cd / (CONFIG.evolution.evoDolphinBranchCd || 1.15) : 1;
          ctx.globalAlpha = 0.5 + 0.3 * k;
          ctx.strokeStyle = '#8fe8ff';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(0, 0, 13, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, Math.min(1, k)));
          ctx.stroke();
        }
      }
      ctx.restore();
    }
  }

  render(ctx, cam) {
    if (this.evolved && this.variant === 'branch') {
      this._renderBranch(ctx, cam);
      return;
    }
    const wa = WEAPON_ART.dolphin;
    for (const d of this.pets) {
      const x = d.x - cam.x, y = d.y - cam.y;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(d.angle);
      // 鲸群进化：体型放大一档，背上加琥珀背脊（形态区分，不是换色粒子）
      if (this.evolved) ctx.scale(1.16, 1.16);
      // 水花环（咬中瞬间放大）
      ctx.globalAlpha = 0.42 + d.flash * 0.35;
      ctx.strokeStyle = this.evolved ? ART.amber : wa.glow;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, 16 + d.flash * 6, 0, Math.PI * 2);
      ctx.stroke();
      // 身体：平涂两档 + 粗墨线
      ctx.globalAlpha = 1;
      ctx.fillStyle = d.flash > 0 ? wa.light : (this.evolved ? ART.verdigLight : wa.main);
      ctx.beginPath();
      ctx.ellipse(0, 0, 15, 7.5, 0, 0, Math.PI * 2);
      ctx.fill();
      inkStroke(ctx, 2.2, ART.ink);
      // 腹部受光块
      ctx.fillStyle = d.flash > 0 ? ART.paperLight : wa.light;
      ctx.beginPath();
      ctx.ellipse(2, 2.4, 9, 2.6, 0, 0, Math.PI * 2);
      ctx.fill();
      // 背鳍：墨框平涂
      ctx.fillStyle = ART.sea;
      ctx.beginPath();
      ctx.moveTo(-3, -5);
      ctx.lineTo(3, -15);
      ctx.lineTo(7, -5);
      ctx.closePath();
      ctx.fill();
      inkStroke(ctx, 1.8, ART.ink);
      if (this.evolved) {
        // 鲸群领队：琥珀背脊 + 第二道水环
        ctx.fillStyle = ART.amber;
        ctx.beginPath();
        ctx.moveTo(-6, -6);
        ctx.lineTo(1, -13);
        ctx.lineTo(4, -6);
        ctx.closePath();
        ctx.fill();
        inkStroke(ctx, 1.2, ART.ink);
        ctx.globalAlpha = 0.5;
        ctx.beginPath();
        ctx.arc(0, 0, 22, 0, Math.PI * 2);
        inkStroke(ctx, 1.2, ART.amber);
      }
      // 尾鳍
      ctx.fillStyle = wa.main;
      ctx.beginPath();
      ctx.moveTo(-14, 0);
      ctx.lineTo(-22, -5);
      ctx.lineTo(-22, 5);
      ctx.closePath();
      ctx.fill();
      inkStroke(ctx, 1.8, ART.ink);
      // 眼睛
      ctx.fillStyle = ART.ink;
      ctx.beginPath();
      ctx.arc(8, -2, 1.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = ART.paperLight;
      ctx.beginPath();
      ctx.arc(7.4, -2.6, 0.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
}

// ── 附录·区域控制：潮汐发生器 ───────────────────────────────────────
// 一句话规则：在鱼群最密处制造漩涡，持续把鱼吸进去并造成伤害
export class Whirlpool {
  constructor(ship) {
    this.ship = ship;
    this.level = 0;
    this.timer = 1.2;
    this.pools = [];
    this._aim = null;   // 起手锁定的落点（仅用于绘制预警，不改开火结算）
  }

  setLevel(lv) { this.level = lv; }

  _densest(fishes) {
    // 以每条鱼为圆心数邻居，取最密处；没有鱼则落在船前方
    let best = null, bc = 2;
    for (const f of fishes) {
      if (f.dead) continue;
      let c = 0;
      for (const o of fishes) {
        if (o.dead) continue;
        if ((o.x - f.x) ** 2 + (o.y - f.y) ** 2 < 140 * 140) c++;
      }
      if (c > bc) { bc = c; best = f; }
    }
    if (best) return { x: best.x, y: best.y };
    return {
      x: this.ship.x + Math.cos(this.ship.angle) * 150,
      y: this.ship.y + Math.sin(this.ship.angle) * 150,
    };
  }

  update(dt, fishes, events) {
    const w = CONFIG.weapons.whirlpool;
    // 旧漩涡推进/伤害/消散
    for (let i = this.pools.length - 1; i >= 0; i--) {
      const p = this.pools[i];
      p.t -= dt;
      p.tick -= dt;
      if (p.t <= 0) { this.pools.splice(i, 1); continue; }
      if (p.tick > 0) continue;
      p.tick = w.tick;
      for (const f of fishes) {
        if (f.dead) continue;
        const dx = p.x - f.x, dy = p.y - f.y;
        const dd = dx * dx + dy * dy;
        if (dd > p.r * p.r) continue;
        const d = Math.sqrt(dd) || 1;
        const pull = w.pull * (this.evolved ? CONFIG.evolution.evoWhirlPull : 1);
        f.x += (dx / d) * pull;
        f.y += (dy / d) * pull;
        // 漩涡把鱼打湿：雷暴/寒潮在湿身目标上才会连锁/速冻
        applyStatus(f, 'wet', {
          stacks: 1, events, playerId: this.ship.playerId,
          mods: this.ship.statusMods, x: f.x, y: f.y,
        });
        f.hp -= p.dmg;
        f.hitFlash = 1;
        if (f.hp <= 0 && !f.dead) {
          f.dead = true;
          events.push({
            type: 'kill', x: f.x, y: f.y, score: CONFIG.fish.score,
            playerId: this.ship.playerId, xp: (CONFIG.fish.kinds[f.kind] || {}).xp || 1,
            kind: f.kind, damage: p.dmg, src: 'vortex',
          });
        } else {
          events.push({ type: 'hit', x: f.x, y: f.y, damage: p.dmg, src: 'vortex' });
        }
      }
    }

    if (this.level <= 0) return;
    this.timer -= dt;
    if (this.timer > 0) {
      // 起手：进入最后 0.18s 锁定落点（只给绘制用，开火时仍重新取最密处）
      if (this.timer < 0.18 && !this._aim) this._aim = this._densest(fishes);
      return;
    }
    this.timer = w.interval[this.level - 1] * (this.ship.cdMul || 1);
    this._aim = null;
    const max = w.maxPools[this.level - 1] + (this.evolved ? CONFIG.evolution.evoWhirlPools : 0);
    if (this.pools.length >= max) this.pools.shift();
    const at = this._densest(fishes);
    this.pools.push({
      x: at.x, y: at.y,
      r: w.radius[this.level - 1] * (this.evolved ? CONFIG.evolution.evoWhirlRadius : 1) * (this.radiusMul || 1) * (this.ship.rangeMul || 1),
      dmg: w.damage[this.level - 1],
      t: w.life[this.level - 1],
      life: w.life[this.level - 1],
      tick: 0,
      seed: Math.random() * 6.28,
    });
  }

  render(ctx, cam) {
    const wa = WEAPON_ART.whirlpool;
    const accent = this.evolved ? ART.amber : wa.light;
    // 起手预警：最后 0.18s 在落点收一圈螺线，避免漩涡凭空出现（只绘制，不改开火结算）
    if (this.level > 0 && this._aim && this.timer > 0 && this.timer < 0.18) {
      const k = 1 - this.timer / 0.18;
      const w = CONFIG.weapons.whirlpool;
      const R = w.radius[this.level - 1] * (this.evolved ? CONFIG.evolution.evoWhirlRadius : 1)
        * (this.radiusMul || 1) * (this.ship.rangeMul || 1);
      const x = this._aim.x - cam.x, y = this._aim.y - cam.y;
      ctx.save();
      ctx.globalAlpha = 0.10 + 0.10 * k;
      ctx.fillStyle = wa.dark;
      ctx.beginPath();
      ctx.arc(x, y, R * (0.34 + 0.14 * k), 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.42 + 0.28 * k;
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        const r0 = R * (0.58 - 0.34 * k);
        const a0 = i * 2.1 + k * 4.2;
        ctx.beginPath();
        ctx.arc(x, y, r0, a0, a0 + 1.5);
        ctx.stroke();
      }
      ctx.globalAlpha = 0.75 + 0.2 * k;
      ctx.fillStyle = ART.paperLight;
      ctx.beginPath();
      ctx.arc(x, y, 2.4 + 2.4 * k, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();
    }
    for (const p of this.pools) {
      const x = p.x - cam.x, y = p.y - cam.y;
      const k = Math.max(0, Math.min(1, p.t / p.life));
      ctx.save();
      ctx.translate(x, y);
      // 池底：墨青平涂 + 外圈墨线，读成"水面被卷出一个洞"
      ctx.globalAlpha = 0.14 + 0.10 * k;
      ctx.fillStyle = wa.dark;
      ctx.beginPath();
      ctx.arc(0, 0, p.r * (0.75 + 0.25 * k), 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.62 * k + 0.3;
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, p.r * (0.75 + 0.25 * k), 0, Math.PI * 2);
      ctx.stroke();
      // 旋涡臂：外墨内亮双描边
      ctx.lineCap = 'round';
      for (let pass = 0; pass < 2; pass++) {
        ctx.globalAlpha = (pass === 0 ? 0.72 : 0.62) * k;
        ctx.strokeStyle = pass === 0 ? ART.ink : accent;
        ctx.lineWidth = pass === 0 ? (this.evolved ? 5.4 : 4.6) : (this.evolved ? 2.8 : 2.2);
        const arms = this.evolved ? 4 : 3;
        for (let i = 0; i < arms; i++) {
          const a0 = p.seed + i * (Math.PI * 2 / arms) - p.t * 3.4;
          ctx.beginPath();
          for (let s = 0; s <= 10; s++) {
            const rr = p.r * (0.12 + 0.82 * s / 10);
            const aa = a0 + s * 0.42;
            const xx = Math.cos(aa) * rr, yy = Math.sin(aa) * rr;
            if (s === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy);
          }
          ctx.stroke();
        }
      }
      // 涡心纸白点
      ctx.globalAlpha = 0.88 * k;
      ctx.fillStyle = ART.paperLight;
      ctx.beginPath();
      ctx.arc(0, 0, 4.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      // 深渊潮汐：内圈暗涡环，和普通三臂漩涡区分
      if (this.evolved) {
        ctx.globalAlpha = 0.62 * k;
        ctx.strokeStyle = ART.amber;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(0, 0, p.r * 0.42, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }
}

// ── 冲撞主动技：突进冲角 ─────────────────────────────────────────────
// 一句话规则：定时向船头方向猛冲，路径上的鱼被撞飞并受高额伤害
export class Charge {
  constructor(ship) {
    this.ship = ship;
    this.level = 0;
    this.evolved = false;
    this.variant = 'base'; // P21-02 branch: 回旋冲角（回旋双段）
    this.timer = 1.4;
    this.hits = new Set();
    this.flash = 0;
    this.dashActive = false;
    this.returning = false;
    this.startAngle = 0;
    this.outHits = 0;
  }

  setLevel(lv) { this.level = lv; }

  update(dt, fishes, events) {
    this.flash = Math.max(0, this.flash - dt);
    if (this.level <= 0) return;
    const w = CONFIG.weapons.charge;
    const evo = CONFIG.evolution;
    const s = this.ship;
    const branch = this.evolved && this.variant === 'branch';

    // 回旋冲角：第一段冲出结束且有命中 → 立刻反向再冲一段（可把同一批鱼连撞两次）
    if (branch && this.dashActive && !(s.ramming > 0)) {
      this.dashActive = false;
      if (!this.returning && this.outHits > 0) {
        this.returning = true;
        s.ramming = w.dashTime * (evo.evoChargeBranchReturnTime || 0.76);
        s.ramAngle = (this.startAngle || s.angle) + Math.PI;
        s.invincible = Math.max(s.invincible || 0, 0.12);
        this.hits.clear();
        this.flash = s.ramming;
        events.push({ type: 'charge', x: s.x, y: s.y, playerId: s.playerId, back: true });
      } else {
        this.returning = false;
      }
    }
    if (branch && this.returning && !(s.ramming > 0)) this.returning = false;

    if (s.ramming > 0) {
      const dx = Math.cos(s.ramAngle), dy = Math.sin(s.ramAngle);
      for (const f of fishes) {
        if (f.dead || this.hits.has(f)) continue;
        const rx = f.x - s.x, ry = f.y - s.y;
        const along = rx * dx + ry * dy;
        const side = Math.abs(-rx * dy + ry * dx);
        const backHit = branch ? CONFIG.ship.hullLength * 0.45 : 14;
        if (along > -backHit && along < CONFIG.ship.hullLength && side < w.radius + f.radius) {
          const mul = branch ? (evo.evoChargeBranchDmg || 0.85)
            : (this.evolved ? evo.evoChargeDmg : 1);
          const dmg = w.damage[this.level - 1] * mul * (this.dmgMul || 1);
          // 重击命中冻结目标 → 碎冰；撞角被动让冲撞附带湿身
          applyStatus(f, 'impact', {
            events, playerId: s.playerId, damage: dmg, evolved: this.evolved,
            mods: this.ship.statusMods, fishes, x: f.x, y: f.y,
          });
          if (this.ship.statusMods && this.ship.statusMods.ramWet) {
            applyStatus(f, 'wet', {
              stacks: 1, events, playerId: s.playerId,
              mods: this.ship.statusMods, x: f.x, y: f.y,
            });
          }
          f.hp -= dmg;
          f.hitFlash = 1;
          const ks = this.ship.knockScale == null ? 1 : this.ship.knockScale;
          if (branch) {
            // 回旋冲角：把鱼往侧向拨开保持在冲撞线上，回程还能再撞一次
            const side = (-rx * dy + ry * dx) >= 0 ? 1 : -1;
            f.x += -dy * side * 16 * ks;
            f.y += dx * side * 16 * ks;
          } else {
            f.x += dx * 34 * ks;
            f.y += dy * 34 * ks;
          }
          this.hits.add(f);
          if (branch && !this.returning) this.outHits++;
          const src = branch ? 'chargeBranch' : 'charge';
          events.push({ type: 'hit', x: f.x, y: f.y, damage: dmg, src });
          if (f.hp <= 0 && !f.dead) {
            f.dead = true;
            events.push({
              type: 'kill', x: f.x, y: f.y, score: CONFIG.fish.score,
              playerId: s.playerId, xp: (CONFIG.fish.kinds[f.kind] || {}).xp || 1,
              kind: f.kind, damage: dmg, src,
            });
          }
        }
      }
      return;
    }

    this.timer -= dt;
    if (this.timer > 0) return;
    if (s.airborne > 0) return;
    this.timer = w.interval[this.level - 1] * (this.ship.cdMul || 1);
    const durMul = this.evolved ? (branch ? (evo.evoChargeBranchOutTime || 0.76) : evo.evoChargeTime) : 1;
    s.ramming = w.dashTime * durMul;
    s.ramAngle = s.angle;
    s.invincible = Math.max(s.invincible, 0.18);
    this.hits.clear();
    this.dashActive = true;
    this.returning = false;
    this.outHits = 0;
    this.startAngle = s.angle;
    this.flash = s.ramming;
    events.push({ type: 'charge', x: s.x, y: s.y, playerId: s.playerId, back: false });
  }

  render(ctx, cam) {
    const wa = WEAPON_ART.charge;
    const branch = this.evolved && this.variant === 'branch';
    const accent = branch ? '#8fe8ff' : (this.evolved ? ART.coralLight : wa.glow);
    // 起手：冲刺前 0.18s 船头聚浪 + 两道内收航迹（纯表现，不改变冲刺触发时刻与判定）
    if (this.level > 0 && !(this.ship.ramming > 0) && this.timer > 0 && this.timer < 0.18) {
      const k = 1 - this.timer / 0.18;
      const wx = this.ship.x - cam.x, wy = this.ship.y - cam.y;
      ctx.save();
      ctx.translate(wx, wy);
      ctx.rotate(this.ship.angle);
      for (let pass = 0; pass < 2; pass++) {
        ctx.globalAlpha = pass === 0 ? 0.42 + 0.25 * k : 0.7 + 0.25 * k;
        ctx.strokeStyle = pass === 0 ? ART.ink : accent;
        ctx.lineWidth = (pass === 0 ? 3.4 : 1.8) + (pass === 0 ? 1.2 : 1.0) * k;
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(18, side * (10 + 8 * (1 - k)));
          ctx.lineTo(46, side * (5 + 2 * (1 - k)));
          ctx.stroke();
        }
      }
      // 船头聚浪：读成"要撞出去了"
      ctx.globalAlpha = 0.40 + 0.32 * k;
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(22, 0, 6 + 9 * k, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    if (this.flash <= 0 || this.ship.ramming <= 0) return;
    const x = this.ship.x - cam.x, y = this.ship.y - cam.y;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(this.ship.ramAngle);
    if (branch) {
      // 回旋冲角：双月弧刃 + 去/回双向箭纹，读成"会折返的一撞"
      for (let pass = 0; pass < 2; pass++) {
        ctx.globalAlpha = (pass === 0 ? 0.55 : 0.84) * Math.min(1, this.ship.ramming / 0.25);
        ctx.strokeStyle = pass === 0 ? ART.ink : accent;
        ctx.lineWidth = pass === 0 ? 6.2 : 3.2;
        for (const sd of [-1, 1]) {
          ctx.beginPath();
          ctx.arc(18, 0, 34, sd * 0.72 - 0.12, sd * 0.72 + 0.12);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(58, sd * 30);
          ctx.lineTo(78, sd * 18);
          ctx.lineTo(60, sd * 14);
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.moveTo(58, 0);
        ctx.lineTo(78, 0);
        ctx.moveTo(70, -7);
        ctx.lineTo(80, 0);
        ctx.lineTo(70, 7);
        ctx.stroke();
      }
    } else {
      for (let pass = 0; pass < 2; pass++) {
        ctx.globalAlpha = (pass === 0 ? 0.55 : 0.8) * Math.min(1, this.ship.ramming / 0.25);
        ctx.strokeStyle = pass === 0 ? ART.ink : accent;
        ctx.lineWidth = pass === 0 ? (this.evolved ? 6.4 : 5.2) : (this.evolved ? 3.4 : 2.6);
        const lanes = this.evolved ? 4 : 3;
        for (let i = 0; i < lanes; i++) {
          const off = (i - (lanes - 1) / 2) * (this.evolved ? 13 : 16);
          ctx.beginPath();
          ctx.moveTo(16, off);
          ctx.lineTo(64, off * 1.35);
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  }
}

// ── 风暴大招：雷暴云 ───────────────────────────────────────────────
// 一句话规则：定时召来雷暴云，2 秒内持续随机劈击范围内鱼群
export class Thunderhead {
  constructor(ship) {
    this.ship = ship;
    this.level = 0;
    this.timer = 1.8;
    this.storms = [];
    this.bolts = [];
  }

  setLevel(lv) { this.level = lv; }

  update(dt, fishes, events) {
    const w = CONFIG.weapons.thunderhead;
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      this.bolts[i].t -= dt;
      if (this.bolts[i].t <= 0) this.bolts.splice(i, 1);
    }
    for (let i = this.storms.length - 1; i >= 0; i--) {
      const st = this.storms[i];
      st.t -= dt;
      st.tick -= dt;
      if (st.t <= 0) { this.storms.splice(i, 1); continue; }
      if (st.tick > 0) continue;
      st.tick = w.tick;
      const cand = [];
      for (const f of fishes) {
        if (f.dead) continue;
        const dd = (f.x - st.x) ** 2 + (f.y - st.y) ** 2;
        if (dd < st.r * st.r) cand.push(f);
      }
      if (!cand.length) continue;
      const strikes = this.evolved ? CONFIG.evolution.evoStormStrikes : 1;
      for (let k = 0; k < strikes; k++) {
        const alive = cand.filter((f) => !f.dead);
        if (!alive.length) break;
        const target = alive[Math.floor(lrand() * alive.length)];
        const dmg = st.dmg;
        // 雷暴落雷同样施加感电；湿身目标触发连锁
        applyStatus(target, 'shock', {
          fishes, events, playerId: this.ship.playerId, src: 'lightning',
          damage: dmg, evolved: this.evolved, mods: this.ship.statusMods,
          x: target.x, y: target.y,
        });
        target.hp -= dmg;
        target.hitFlash = 1;
        this.bolts.push({ x1: st.x + (Math.random() - 0.5) * st.r, y1: st.y - st.r * 0.4, x2: target.x, y2: target.y, t: 0.18, seed: Math.random() * 9 });
        if (target.hp <= 0 && !target.dead) {
          target.dead = true;
          events.push({
            type: 'kill', x: target.x, y: target.y, score: CONFIG.fish.score,
            playerId: this.ship.playerId, xp: (CONFIG.fish.kinds[target.kind] || {}).xp || 1,
            kind: target.kind, damage: dmg, src: 'lightning',
          });
        } else {
          events.push({ type: 'hit', x: target.x, y: target.y, damage: dmg, src: 'lightning' });
        }
      }
    }

    if (this.level <= 0) return;
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = w.cool[this.level - 1] * (this.evolved ? CONFIG.evolution.evoStormCool : 1) * (this.ship.cdMul || 1);
    if (this.storms.length >= 2) this.storms.shift();
    this.storms.push({
      x: this.ship.x, y: this.ship.y,
      r: w.radius[this.level - 1] * (this.evolved ? CONFIG.evolution.evoStormRadius : 1) * (this.radiusMul || 1) * (this.ship.rangeMul || 1),
      dmg: w.damage[this.level - 1],
      t: w.duration, tick: 0,
    });
  }

  render(ctx, cam) {
    const wa = WEAPON_ART.thunderhead;
    // 开火前摇：船顶压下来一团雷云，越接近生成越沉（纯表现，不改变生成时刻）
    if (this.level > 0 && this.timer > 0 && this.timer < 0.55) {
      const k = 1 - this.timer / 0.55;
      const x = this.ship.x - cam.x, y = this.ship.y - 118 - cam.y;
      ctx.save();
      ctx.globalAlpha = 0.55 + 0.35 * k;
      ctx.fillStyle = '#16262E';
      for (let i = 0; i < 3; i++) {
        const cx = x + (i - 1) * (16 + 8 * k);
        const cy = y + (i === 1 ? -6 : 3);
        ctx.beginPath();
        ctx.ellipse(cx, cy, 22 + 10 * k, 11 + 5 * k, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = ART.ink;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.globalAlpha = 0.75 + 0.25 * k;
      ctx.strokeStyle = wa.main;
      ctx.lineWidth = 1.6;
      for (let i = 0; i < 3; i++) {
        const ax = x + (i - 1) * 16;
        const ay = y + 10;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(ax + Math.sin(this.timer * 50 + i * 2) * 5, ay + 8 + 4 * k);
        ctx.stroke();
      }
      ctx.restore();
    }
    for (const st of this.storms) {
      const x = st.x - cam.x, y = st.y - cam.y;
      const k = Math.max(0, Math.min(1, st.t / CONFIG.weapons.thunderhead.duration));
      ctx.save();
      ctx.globalAlpha = 0.28 + 0.22 * k;
      ctx.fillStyle = '#0C1A22';
      ctx.beginPath();
      ctx.arc(x, y, st.r * 0.92, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.72 * k + 0.2;
      ctx.strokeStyle = this.evolved ? ART.amber : wa.glow;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(x, y, st.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha *= 0.5;
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 4.4;
      ctx.stroke();
      // 生成瞬间：雷云落地的一圈推进波
      const age = CONFIG.weapons.thunderhead.duration - st.t;
      if (age < 0.5) {
        const ka = age / 0.5;
        ctx.globalAlpha = 0.7 * (1 - ka);
        ctx.strokeStyle = this.evolved ? ART.amber : wa.light;
        ctx.lineWidth = 3.4;
        ctx.beginPath();
        ctx.arc(x, y, st.r * (0.18 + 0.82 * ka), 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
    for (const b of this.bolts) {
      const k = Math.min(1, b.t / 0.18);
      ctx.save();
      ctx.globalAlpha = 0.95 * k;
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 4.6;
      ctx.beginPath();
      ctx.moveTo(b.x1 - cam.x, b.y1 - cam.y);
      for (let i = 1; i < 5; i++) {
        const t = i / 5;
        ctx.lineTo(
          b.x1 + (b.x2 - b.x1) * t + Math.sin(b.seed + i * 2.3) * 10 * (1 - t) - cam.x,
          b.y1 + (b.y2 - b.y1) * t + Math.cos(b.seed + i * 1.9) * 9 * (1 - t) - cam.y
        );
      }
      ctx.lineTo(b.x2 - cam.x, b.y2 - cam.y);
      ctx.stroke();
      ctx.strokeStyle = wa.light;
      ctx.lineWidth = 2.2;
      ctx.stroke();
      // 落点小环：闪电命中处给一个短促回执
      ctx.globalAlpha = 0.75 * k;
      ctx.fillStyle = wa.light;
      ctx.beginPath();
      ctx.arc(b.x2 - cam.x, b.y2 - cam.y, 6 + 14 * (1 - k), 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();
    }
  }
}

// ── 更多召唤物：海鸥群 ─────────────────────────────────────────────
// 一句话规则：召唤速度快、单次伤害低的海鸥群，俯冲啄食
export class Seagull {
  constructor(ship) {
    this.ship = ship;
    this.level = 0;
    this.orbitA = 0.7;
    this.pets = [];
  }

  setLevel(lv) { this.level = lv; }

  update(dt, fishes, events) {
    const w = CONFIG.weapons.seagull;
    const evo = CONFIG.evolution;
    const want = this.level > 0 ? w.count[this.level - 1] + (this.evolved ? evo.summonCount : 0) : 0;
    while (this.pets.length < want) {
      const a = this.pets.length * 2.1;
      this.pets.push({
        x: this.ship.x + Math.cos(a) * w.orbit,
        y: this.ship.y + Math.sin(a) * w.orbit,
        angle: a, target: null, cd: 0, flash: 0, wing: Math.random() * 6.28,
      });
    }
    if (this.pets.length > want) this.pets.length = want;
    if (!this.pets.length) return;

    this.orbitA += dt * 1.7;
    const speed = w.speed[this.level - 1];
    const aggro2 = w.aggro[this.level - 1] ** 2;
    const dmg = w.damage[this.level - 1] * (this.evolved ? CONFIG.evolution.summonDmg : 1) * (this.dmgMul || 1);
    for (let i = 0; i < this.pets.length; i++) {
      const d = this.pets[i];
      d.cd = Math.max(0, d.cd - dt);
      d.flash = Math.max(0, d.flash - dt * 4);
      d.wing += dt * 14;

      let target = d.target;
      if (!target || target.dead) {
        target = null;
        let bd = aggro2;
        for (const f of fishes) {
          if (f.dead) continue;
          const dd = (f.x - this.ship.x) ** 2 + (f.y - this.ship.y) ** 2;
          if (dd < bd) { bd = dd; target = f; }
        }
        d.target = target;
      }
      const oa = this.orbitA + i * 2.1;
      const far = (d.x - this.ship.x) ** 2 + (d.y - this.ship.y) ** 2 > w.leash * w.leash;
      const hunt = target && !far;
      const tx = hunt ? target.x : this.ship.x + Math.cos(oa) * w.orbit;
      const ty = hunt ? target.y : this.ship.y + Math.sin(oa) * w.orbit;
      const sp = hunt ? speed : speed * 0.65;
      const ang = Math.atan2(ty - d.y, tx - d.x);
      let da = ang - d.angle;
      while (da > Math.PI) da -= Math.PI * 2;
      while (da < -Math.PI) da += Math.PI * 2;
      d.angle += Math.max(-11 * dt, Math.min(11 * dt, da));
      d.x += Math.cos(d.angle) * sp * dt;
      d.y += Math.sin(d.angle) * sp * dt;

      if (hunt && d.cd <= 0) {
        const rr = target.radius + 12;
        if ((target.x - d.x) ** 2 + (target.y - d.y) ** 2 < rr * rr) {
          if (this.wetOnHit) {
            applyStatus(target, 'wet', {
              stacks: 1, events, playerId: this.ship.playerId,
              mods: this.ship.statusMods, x: target.x, y: target.y,
            });
          }
          target.hp -= dmg;
          target.hitFlash = 1;
          d.cd = w.hitCd;
          d.flash = 1;
          events.push({ type: 'hit', x: target.x, y: target.y, damage: dmg, src: 'sonic' });
          if (target.hp <= 0 && !target.dead) {
            target.dead = true;
            events.push({
              type: 'kill', x: target.x, y: target.y, score: CONFIG.fish.score,
              playerId: this.ship.playerId, xp: (CONFIG.fish.kinds[target.kind] || {}).xp || 1,
              kind: target.kind, damage: dmg, src: 'sonic',
            });
            d.target = null;
          }
        }
      }
    }
  }

  render(ctx, cam) {
    const wa = WEAPON_ART.seagull;
    for (const d of this.pets) {
      const x = d.x - cam.x, y = d.y - cam.y;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(d.angle);
      ctx.globalAlpha = 0.98;
      const wingCol = d.flash > 0 ? wa.light : (this.evolved ? ART.paperLight : wa.main);
      const flap = Math.sin(d.wing) * 5;
      ctx.fillStyle = wingCol;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(-6, -9 + flap, -14, -3);
      ctx.quadraticCurveTo(-7, 2, 0, 0);
      ctx.fill();
      inkStroke(ctx, 1.8, ART.ink);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(6, -9 + flap, 14, -3);
      ctx.quadraticCurveTo(7, 2, 0, 0);
      ctx.fill();
      inkStroke(ctx, 1.8, ART.ink);
      ctx.fillStyle = this.evolved ? ART.amberLight : ART.paperLight;
      ctx.beginPath();
      ctx.ellipse(0, 0, 6, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();
      inkStroke(ctx, 1.6, ART.ink);
      // 珊瑚红喙点
      ctx.fillStyle = ART.coral;
      ctx.beginPath();
      ctx.moveTo(6, 0); ctx.lineTo(9.6, -1); ctx.lineTo(6, 1.4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }
}

// ── 附录·风暴流：寒潮领域 ───────────────────────────────────────────
// 一句话规则：船周持续减速，低伤压制贴身鱼群；进化后范围与伤害大增
export class FrostAura {
  constructor(ship) {
    this.ship = ship;
    this.level = 0;
    this.evolved = false;
    this.tick = 0;
    this.t = 0;
    this.pulse = 0;
  }

  setLevel(lv) { this.level = lv; }

  update(dt, fishes, events) {
    this.t += dt;
    this.pulse = Math.max(0, this.pulse - dt);
    if (this.level <= 0) return;
    const w = CONFIG.weapons.frost;
    const evo = CONFIG.evolution;
    const r = w.radius[this.level - 1] * (this.evolved ? evo.evoFrostRadius : 1) * (this.ship.rangeMul || 1);
    const dmg = w.damage[this.level - 1] * (this.evolved ? evo.evoFrostDmg : 1) * (this.dmgMul || 1);
    this.tick -= dt;
    const strike = this.tick <= 0;
    if (strike) { this.tick = w.tick; this.pulse = 0.5; }
    for (const f of fishes) {
      if (f.dead) continue;
      const dd = (f.x - this.ship.x) ** 2 + (f.y - this.ship.y) ** 2;
      if (dd > r * r) continue;
      f.slowT = Math.max(f.slowT || 0, 0.7);
      if (!strike) continue;
      // 寒潮：给鱼挂"寒意"；湿身目标累积冻结进度
      applyStatus(f, 'chill', {
        events, playerId: this.ship.playerId, evolved: this.evolved,
        mods: this.ship.statusMods, x: f.x, y: f.y,
      });
      f.hp -= dmg;
      f.hitFlash = 1;
      events.push({ type: 'hit', x: f.x, y: f.y, damage: dmg, src: 'frost' });
      if (f.hp <= 0 && !f.dead) {
        f.dead = true;
        events.push({
          type: 'kill', x: f.x, y: f.y, score: CONFIG.fish.score,
          playerId: this.ship.playerId, xp: (CONFIG.fish.kinds[f.kind] || {}).xp || 1,
          kind: f.kind, damage: dmg, src: 'frost',
        });
      }
    }
  }

  render(ctx, cam) {
    if (this.level <= 0) return;
    const wa = WEAPON_ART.frost;
    const w = CONFIG.weapons.frost;
    const r = w.radius[this.level - 1] * (this.evolved ? CONFIG.evolution.evoFrostRadius : 1);
    const x = this.ship.x - cam.x, y = this.ship.y - cam.y;
    ctx.save();
    ctx.translate(x, y);
    const k = 0.5 + 0.5 * Math.sin(this.t * 2.2);
    const col = this.evolved ? ART.amber : wa.light;
    const rgb = this.evolved ? '232,179,106' : '159,200,216';
    // 边缘冷雾：只在圈附近，避免整屏泛白
    const g = ctx.createRadialGradient(0, 0, r * 0.74, 0, 0, r);
    g.addColorStop(0, `rgba(${rgb},0)`);
    g.addColorStop(0.84, `rgba(${rgb},${(0.025 + k * 0.015).toFixed(3)})`);
    g.addColorStop(0.96, `rgba(${rgb},${(0.09 + k * 0.04).toFixed(3)})`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    // 断弧：墨线压底 + 冰蓝亮弧
    for (let i = 0; i < 4; i++) {
      const a0 = this.t * 0.22 + i * (Math.PI / 2) + 0.2 * Math.sin(this.t * 0.7 + i);
      ctx.globalAlpha = 0.34 + k * 0.14 - i * 0.03;
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.arc(0, 0, r * (0.985 + i * 0.006), a0, a0 + 0.86);
      ctx.stroke();
      ctx.globalAlpha = 0.55 + k * 0.2 - i * 0.04;
      ctx.strokeStyle = col;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, r * (0.985 + i * 0.006), a0, a0 + 0.86);
      ctx.stroke();
    }
    // 冰晶（六角短棱，缓慢公转）：纸白 + 墨线；深渊寒潮多两枚并在内圈立起霜环
    const shards = this.evolved ? 8 : 6;
    for (let i = 0; i < shards; i++) {
      const a = this.t * (this.evolved ? 0.85 : 0.7) + i * (Math.PI * 2 / shards);
      const cx = Math.cos(a) * r * 0.9, cy = Math.sin(a) * r * 0.9;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(a);
      ctx.globalAlpha = 0.92;
      ctx.beginPath();
      for (let j = 0; j < 3; j++) {
        const ja = (j / 3) * Math.PI;
        ctx.moveTo(Math.cos(ja) * 4.2, Math.sin(ja) * 4.2);
        ctx.lineTo(-Math.cos(ja) * 4.2, -Math.sin(ja) * 4.2);
      }
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.strokeStyle = this.evolved ? ART.amberLight : wa.light;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();
    }
    if (this.evolved) {
      // 深渊寒潮：内圈霜环 + 四枚小菱形冰核（持续形态）
      ctx.globalAlpha = 0.36 + 0.12 * k;
      ctx.strokeStyle = ART.iceLight;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.54, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 0.72;
      for (let i = 0; i < 4; i++) {
        const a = -this.t * 0.55 + i * Math.PI / 2;
        const dx = Math.cos(a) * r * 0.54, dy = Math.sin(a) * r * 0.54;
        ctx.beginPath();
        ctx.moveTo(dx, dy - 4.4); ctx.lineTo(dx + 2.8, dy); ctx.lineTo(dx, dy + 4.4); ctx.lineTo(dx - 2.8, dy);
        ctx.closePath();
        ctx.fillStyle = ART.iceLight; ctx.fill();
        inkStroke(ctx, 1.2, ART.ink);
      }
    }
    // 起手环：判定前 0.18s 从领域外缘收进来，提示"下一拍要落"
    if (this.tick > 0 && this.tick < 0.18) {
      const kw = 1 - this.tick / 0.18;
      ctx.globalAlpha = 0.5 + 0.3 * kw;
      ctx.strokeStyle = wa.light;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, r * (1.06 - 0.06 * kw), 0, Math.PI * 2);
      ctx.stroke();
    }
    // 边缘波：判定命中后沿领域边缘向外推一圈
    if (this.pulse > 0) {
      const kp = 1 - this.pulse / 0.5;
      ctx.globalAlpha = 0.7 * (1 - kp);
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.8 + 4 * (1 - kp);
      ctx.beginPath();
      ctx.arc(0, 0, r * (0.94 + 0.10 * kp), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }
}

// ── 附录·召唤流：章鱼幼体 ───────────────────────────────────────────
// 一句话规则：随船挥舞触手，周期性抽打最近的鱼并击退
export class Tentacle {
  constructor(ship) {
    this.ship = ship;
    this.level = 0;
    this.evolved = false;
    this.timer = 0.6;
    this.swing = 0;
    this.flash = 0;
  }

  setLevel(lv) { this.level = lv; }

  update(dt, fishes, events) {
    if (this.level <= 0) return;
    const w = CONFIG.weapons.tentacle;
    const evo = CONFIG.evolution;
    this.swing += dt * 2.4;
    this.flash = Math.max(0, this.flash - dt * 3);
    this.timer -= dt;
    if (this.timer > 0) return;
    const arms = w.count[this.level - 1] + (this.evolved ? evo.evoTentacleCount : 0);
    const r = w.radius[this.level - 1] * (this.ship.rangeMul || 1);
    const dmg = w.damage[this.level - 1] * (this.evolved ? evo.evoTentacleDmg : 1) * (this.dmgMul || 1);
    const near = fishes
      .filter((f) => !f.dead && (f.x - this.ship.x) ** 2 + (f.y - this.ship.y) ** 2 <= r * r)
      .sort((a, b) => ((a.x - this.ship.x) ** 2 + (a.y - this.ship.y) ** 2)
        - ((b.x - this.ship.x) ** 2 + (b.y - this.ship.y) ** 2))
      .slice(0, arms);
    this.timer = w.tick;
    if (!near.length) return;
    this.flash = 1;
    for (const f of near) {
      if (this.wetOnHit) {
        applyStatus(f, 'wet', {
          stacks: 1, events, playerId: this.ship.playerId,
          mods: this.ship.statusMods, x: f.x, y: f.y,
        });
      }
      f.hp -= dmg;
      f.hitFlash = 1;
      if (!f.knockImmune) {
        const dx = f.x - this.ship.x, dy = f.y - this.ship.y;
        const d = Math.hypot(dx, dy) || 1;
        const ks = this.ship.knockScale == null ? 1 : this.ship.knockScale;
        f.x += (dx / d) * w.knock * ks;
        f.y += (dy / d) * w.knock * ks;
      }
      events.push({ type: 'hit', x: f.x, y: f.y, damage: dmg, src: 'tentacle' });
      if (f.hp <= 0 && !f.dead) {
        f.dead = true;
        events.push({
          type: 'kill', x: f.x, y: f.y, score: CONFIG.fish.score,
          playerId: this.ship.playerId, xp: (CONFIG.fish.kinds[f.kind] || {}).xp || 1,
          kind: f.kind, damage: dmg, src: 'tentacle',
        });
      }
    }
  }

  render(ctx, cam) {
    if (this.level <= 0) return;
    const wa = WEAPON_ART.tentacle;
    const accent = this.evolved ? ART.amber : ART.verdigLight;
    const w = CONFIG.weapons.tentacle;
    const arms = w.count[this.level - 1] + (this.evolved ? CONFIG.evolution.evoTentacleCount : 0);
    const x = this.ship.x - cam.x, y = this.ship.y - cam.y;
    ctx.save();
    ctx.translate(x, y);
    // 起手：最后 0.18s 触手后撤蓄力 + 一圈短弧预警，下一拍再甩出去
    const ready = this.timer > 0 && this.timer < 0.18;
    const rk = ready ? 1 - this.timer / 0.18 : 0;
    if (ready) {
      ctx.globalAlpha = 0.24 + 0.26 * rk;
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.8;
      for (let i = 0; i < 4; i++) {
        const a0 = this.swing * 0.3 + i * (Math.PI / 2);
        ctx.beginPath();
        ctx.arc(0, 0, w.radius[this.level - 1] * (0.64 - 0.06 * rk), a0, a0 + 0.5);
        ctx.stroke();
      }
    }
    for (let i = 0; i < arms; i++) {
      const base = this.ship.angle + (i / arms) * Math.PI * 2 + this.swing * 0.5 - 0.38 * rk;
      const wig = Math.sin(this.swing + i * 1.7) * 0.35;
      const L = 54 - 9 * rk + (this.flash > 0 ? 12 * this.flash : 0);
      const ex = Math.cos(base + wig) * L, ey = Math.sin(base + wig) * L;
      const cx = Math.cos(base - 0.4) * L * 0.65, cy = Math.sin(base - 0.4) * L * 0.65;
      // 触手：粗墨线压底 + 平涂主色 + 受光细线
      ctx.lineCap = 'round';
      ctx.globalAlpha = 0.95;
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = this.evolved ? 12.4 : 11;
      ctx.beginPath();
      ctx.moveTo(Math.cos(base) * 18, Math.sin(base) * 18);
      ctx.quadraticCurveTo(cx, cy, ex, ey);
      ctx.stroke();
      ctx.strokeStyle = this.evolved ? ART.coralLight : wa.main;
      ctx.lineWidth = this.evolved ? 8.2 : 7;
      ctx.stroke();
      ctx.globalAlpha = 0.55;
      ctx.strokeStyle = wa.light;
      ctx.lineWidth = this.evolved ? 2.8 : 2.2;
      ctx.stroke();
      // 吸盘：纸色 + 墨圈；深渊触须尖端带琥珀钩环
      ctx.globalAlpha = 1;
      ctx.fillStyle = this.evolved ? wa.light : ART.paperDim;
      ctx.beginPath();
      ctx.arc(ex, ey, this.evolved ? 4.2 : 3.4, 0, Math.PI * 2);
      ctx.fill();
      inkStroke(ctx, 1.6, ART.ink);
      if (this.evolved) {
        ctx.beginPath();
        ctx.arc(ex, ey, 2.0, 0, Math.PI * 2);
        inkStroke(ctx, 1.2, ART.amber);
      }
      // 抽打轨迹：起手式弧线（flash 越高越亮），让"这一鞭打到了"有方向
      if (this.flash > 0) {
        ctx.globalAlpha = 0.55 * this.flash;
        ctx.strokeStyle = accent;
        ctx.lineWidth = 5 * this.flash;
        ctx.beginPath();
        ctx.arc(0, 0, L + 6, base - 0.55, base + 0.55);
        ctx.stroke();
      }
    }
    // 范围脉冲环：抽打时把攻击半径亮一下
    if (this.flash > 0) {
      ctx.globalAlpha = 0.42 * this.flash;
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, w.radius[this.level - 1], 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }
}

// ── 路线图 §3：水雷 ────────────────────────────────────────────────
// 一句话规则：在船尾布雷，鱼群靠近引爆；进化后连环引爆并留下减速油污
export class Mine {
  constructor(ship) {
    this.ship = ship;
    this.level = 0;
    this.evolved = false;
    this.variant = null; // P18-A4 分支：'branch' = 迎潮猎雷（船头抛雷）
    this.timer = 1.2;
    this.mines = [];
  }

  setLevel(lv) { this.level = lv; }

  // 迎潮猎雷：只锁船头前锥内最密的一簇，把雷抛到鱼群里短引信近炸；没对准不抛
  _castTarget(fishes) {
    const evo = CONFIG.evolution || {};
    const arc = evo.evoMineCastArc || 1.05;
    const minR = evo.evoMineCastMin || 90;
    const maxR = (evo.evoMineCastMax || 310) * (this.ship.rangeMul || 1);
    let best = null, bestCount = 0;
    for (const f of fishes) {
      if (f.dead) continue;
      const dx = f.x - this.ship.x, dy = f.y - this.ship.y;
      const d = Math.hypot(dx, dy);
      if (d < minR || d > maxR) continue;
      let diff = Math.atan2(dy, dx) - this.ship.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      if (Math.abs(diff) > arc) continue;
      let count = 0;
      for (const o of fishes) {
        if (o.dead) continue;
        if ((o.x - f.x) ** 2 + (o.y - f.y) ** 2 <= 85 * 85) count++;
      }
      if (count > bestCount) { bestCount = count; best = { x: f.x, y: f.y, count }; }
    }
    return best;
  }

  update(dt, fishes, events) {
    const w = CONFIG.weapons.mine;
    const hunt = !!(this.evolved && this.variant === 'branch');
    if (this.level > 0) {
      this.timer -= dt;
      if (this.timer <= 0) {
        const lv = this.level - 1;
        if (hunt) {
          const evo = CONFIG.evolution || {};
          const tgt = this._castTarget(fishes);
          if (!tgt) {
            // 船头没对准鱼群：不空抛，稍后再看
            this.timer = evo.evoMineCastRetry || 0.22;
          } else {
            this.timer = w.interval[lv] * (this.ship.cdMul || 1);
            const max = w.maxMines[lv];
            if (this.mines.length >= max) this.mines.shift();
            this.mines.push({
              x: tgt.x, y: tgt.y,
              r: w.radius[lv] * (evo.evoMineCastRadius || 1.2) * (this.ship.rangeMul || 1),
              dmg: w.damage[lv] * (evo.evoMineCastDmg || 1.35),
              age: 0,
              arm: evo.evoMineCastArm || 0.12,
              t: w.life[lv] * 0.8,
              seed: Math.random() * 6.28,
              detonate: false,
              flash: 0,
              branch: true,
            });
            events.push({ type: 'mineThrow', x: this.ship.x, y: this.ship.y, tx: tgt.x, ty: tgt.y });
          }
        } else {
          this.timer = w.interval[lv] * (this.ship.cdMul || 1);
          const a = this.ship.angle + Math.PI;
          const max = w.maxMines[lv];
          if (this.mines.length >= max) this.mines.shift();
          this.mines.push({
            x: this.ship.x + Math.cos(a) * 46,
            y: this.ship.y + Math.sin(a) * 46,
            r: w.radius[lv] * (this.evolved ? CONFIG.evolution.evoMineRadius : 1) * (this.ship.rangeMul || 1),
            dmg: w.damage[lv],
            age: 0,
            arm: w.arm[lv],
            t: w.life[lv],
            seed: Math.random() * 6.28,
            detonate: false,
            flash: 0,
          });
        }
      }
    }
    for (let i = this.mines.length - 1; i >= 0; i--) {
      const m = this.mines[i];
      m.age += dt;
      m.t -= dt;
      m.flash = Math.max(0, m.flash - dt * 3);
      let touch = false;
      if (m.age >= m.arm) {
        for (const f of fishes) {
          if (f.dead) continue;
          const rr = m.r * 0.55 + f.radius;
          if ((f.x - m.x) ** 2 + (f.y - m.y) ** 2 < rr * rr) { touch = true; break; }
        }
      }
      if (touch || m.detonate) {
        this._boom(m, fishes, events);
        this.mines.splice(i, 1);
        continue;
      }
      if (m.t <= 0) this.mines.splice(i, 1);
    }
  }

  _boom(m, fishes, events) {
    const hunt = !!(this.evolved && this.variant === 'branch');
    events.push({ type: 'mineBoom', x: m.x, y: m.y, radius: m.r, branch: hunt });
    for (const f of fishes) {
      if (f.dead) continue;
      const dx = f.x - m.x, dy = f.y - m.y;
      const d2 = dx * dx + dy * dy;
      const rr = m.r + f.radius;
      if (d2 > rr * rr) continue;
      // 水雷爆炸是"重击"：命中冻结目标会碎冰
      applyStatus(f, 'impact', {
        events, playerId: this.ship.playerId, damage: m.dmg, evolved: this.evolved,
        mods: this.ship.statusMods, fishes, x: f.x, y: f.y,
      });
      if (hunt) {
        // 迎潮猎雷：不铺油，改为把鱼震湿（接雷/冰），击退更大
        applyStatus(f, 'wet', {
          stacks: CONFIG.evolution.evoMineCastWet || 2,
          events, playerId: this.ship.playerId,
          mods: this.ship.statusMods, x: f.x, y: f.y,
        });
      } else if (this.evolved) {
        applyStatus(f, 'oil', {
          events, playerId: this.ship.playerId, evolved: true,
          mods: this.ship.statusMods, x: f.x, y: f.y,
        });
      }
      hurt(f, m.dmg, events, this.ship.playerId, 'mine');
      if (!f.knockImmune) {
        const d = Math.sqrt(d2) || 1;
        const ks = this.ship.knockScale == null ? 1 : this.ship.knockScale;
        const kn = (hunt ? (CONFIG.evolution.evoMineCastKnock || 46) : CONFIG.weapons.mine.knock) * ks;
        f.x += (dx / d) * kn;
        f.y += (dy / d) * kn;
      }
      if (this.evolved && !hunt) f.slowT = Math.max(f.slowT || 0, 1.4);
      if (hunt) f.slowT = Math.max(f.slowT || 0, 1.0); // 迎潮猎雷：震湿后短暂拖慢，补偿失去的油污减速
    }
    if (this.evolved && !hunt) {
      // 进化水雷留下油污区：遇火（舷炮引燃/灯油/光束）会整个爆燃
      statusSystem.spawnOil(m.x, m.y, STATUS.oil.evoPoolR, STATUS.oil.evoPoolTime, { playerId: this.ship.playerId });
      // 深渊雷区：引爆相邻水雷（标记后由主循环统一结算，避免递归改数组）
      for (const o of this.mines) {
        if (o !== m && (o.x - m.x) ** 2 + (o.y - m.y) ** 2 < (m.r * 1.7) ** 2) o.detonate = true;
      }
    }
  }

  render(ctx, cam) {
    const wa = WEAPON_ART.mine;
    for (const m of this.mines) {
      const x = m.x - cam.x, y = m.y - cam.y;
      const armed = m.age >= m.arm;
      const pulse = 0.5 + 0.5 * Math.sin(m.age * 6 + m.seed);
      ctx.save();
      ctx.translate(x, y);
      // 布设瞬间：外扩涟漪（读成"刚放下"）
      if (m.age < 0.45) {
        const kd = m.age / 0.45;
        ctx.globalAlpha = 0.6 * (1 - kd);
        ctx.strokeStyle = wa.glow;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(0, 0, 10 + 34 * kd, 0, Math.PI * 2);
        ctx.stroke();
      }
      // 玩家水雷范围由 game._drawFriendlyZone 统一画（实线双环+刻线）；这里只留引信刻线，不叠虚线/光晕
      if (armed) {
        ctx.globalAlpha = 0.55 + pulse * 0.25;
        ctx.strokeStyle = ART.amber;
        ctx.lineWidth = 1.6;
        for (let i = 0; i < 4; i++) {
          const a = i * Math.PI / 2 + m.seed;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * m.r * 0.48, Math.sin(a) * m.r * 0.48);
          ctx.lineTo(Math.cos(a) * m.r * 0.58, Math.sin(a) * m.r * 0.58);
          ctx.stroke();
        }
      }
      // 上膛进度弧：未警戒时绕雷体转一圈，玩家能读出"还要多久才炸"
      if (!armed) {
        const ka = Math.max(0, Math.min(1, m.age / Math.max(0.01, m.arm)));
        ctx.globalAlpha = 0.82;
        ctx.strokeStyle = ART.ink;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, 0, 16, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ka);
        ctx.stroke();
        ctx.strokeStyle = wa.glow;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      // 雷体 + 触角：墨圈 + 平涂铁壳 + 纸色高光；深渊雷区雷体更大、八触角
      ctx.globalAlpha = 1;
      const bodyR = this.evolved ? 11.2 : 9.5;
      ctx.fillStyle = wa.main;
      ctx.beginPath();
      ctx.arc(0, 0, bodyR, 0, Math.PI * 2);
      ctx.fill();
      inkStroke(ctx, 2.4, ART.ink);
      ctx.fillStyle = wa.light;
      ctx.beginPath();
      ctx.arc(-3, -3, this.evolved ? 3.0 : 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 2.4;
      const spikes = this.evolved ? 8 : 6;
      for (let i = 0; i < spikes; i++) {
        const a = i / spikes * Math.PI * 2 + m.seed;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * (bodyR - 1.2), Math.sin(a) * (bodyR - 1.2));
        ctx.lineTo(Math.cos(a) * (bodyR + (this.evolved ? 6.4 : 4.5)), Math.sin(a) * (bodyR + (this.evolved ? 6.4 : 4.5)));
        ctx.stroke();
      }
      // 引信灯：警戒时灯金四芒刻线（玩家伤害区只用灯金/骨白，红色留给敌方危险区）
      if (armed) wTicks(ctx, 0, -2, 12, 12, ART.amberLight, 0.55 + pulse * 0.3);
      ctx.fillStyle = armed ? ART.amberLight : wa.glow;
      ctx.globalAlpha = armed ? 0.95 : 0.6;
      ctx.beginPath();
      ctx.arc(0, -2, 3.4, 0, Math.PI * 2);
      ctx.fill();
      inkStroke(ctx, 1.4, ART.ink);
      if (this.evolved) {
        const hunt = this.variant === 'branch';
        ctx.globalAlpha = 0.3 + pulse * 0.2;
        ctx.strokeStyle = hunt ? '#8fe8ff' : '#ffb06a';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, 16, 0, Math.PI * 2);
        ctx.stroke();
        if (hunt) {
          // 迎潮猎雷：落点四向刻线，和船尾布雷区分
          ctx.globalAlpha = 0.35;
          for (let i = 0; i < 4; i++) {
            const a = i * Math.PI / 2;
            ctx.beginPath();
            ctx.moveTo(Math.cos(a) * 16, Math.sin(a) * 16);
            ctx.lineTo(Math.cos(a) * 22, Math.sin(a) * 22);
            ctx.stroke();
          }
        }
      }
      ctx.restore();
    }
  }
}

// ── 路线图 §3：灯塔光束 ─────────────────────────────────────────────
// 一句话规则：绕船旋转的探照光柱，持续灼烧经过的鱼；进化后双光束
export class Beacon {
  constructor(ship) {
    this.ship = ship;
    this.level = 0;
    this.evolved = false;
    this.variant = 'base'; // P21-02 branch: 猎潮灯塔（单束锁定最密鱼群）
    this.phase = 0;
    this.tick = 0;
    this.pulse = 0;
    this.aim = 0;
    this.hasAim = false;
  }

  setLevel(lv) { this.level = lv; }

  _densestAngle(fishes, maxLen) {
    const s = this.ship;
    let best = null, bestScore = -1, bestCount = 0;
    let sx = 0, sy = 0, n = 0;
    for (const f of fishes) {
      if (f.dead) continue;
      const dx = f.x - s.x, dy = f.y - s.y;
      const d2 = dx * dx + dy * dy;
      if (d2 > maxLen * maxLen || d2 < 1) continue;
      let c = 0;
      for (const o of fishes) {
        if (o.dead) continue;
        const ox = o.x - f.x, oy = o.y - f.y;
        if (ox * ox + oy * oy < 110 * 110) c++;
      }
      if (c > bestCount) { bestCount = c; best = f; }
      sx += dx; sy += dy; n++;
    }
    if (best && bestCount >= 2) return Math.atan2(best.y - s.y, best.x - s.x);
    if (n > 0) return Math.atan2(sy / n, sx / n);
    return null;
  }

  update(dt, fishes, events) {
    this.pulse = Math.max(0, this.pulse - dt);
    if (this.level <= 0) return;
    const w = CONFIG.weapons.beacon;
    const evo = CONFIG.evolution;
    const lv = this.level - 1;
    const branch = this.evolved && this.variant === 'branch';
    const baseLen = w.length[lv] * (this.evolved ? (branch ? (evo.evoBeaconBranchLength || 1.35) : evo.evoBeaconLength) : 1) * (this.ship.rangeMul || 1);
    if (branch) {
      const want = this._densestAngle(fishes, baseLen);
      const targetAim = want == null ? (this.ship.angle || 0) : want;
      if (!this.hasAim) { this.aim = targetAim; this.hasAim = true; }
      let da = targetAim - this.aim;
      da = Math.atan2(Math.sin(da), Math.cos(da));
      const k = 1 - Math.exp(-(evo.evoBeaconBranchAimSpeed || 5.2) * dt);
      this.aim += da * k;
      this.phase = this.aim;
    } else {
      this.phase += w.speed[lv] * dt;
    }
    this.tick -= dt;
    if (this.tick > 0) return;
    this.tick = w.tick[lv] * (branch ? (evo.evoBeaconBranchTickMul || 0.86) : 1);
    this.pulse = 0.32;
    const len = baseLen;
    const half = w.width[lv] * 0.5 * (branch ? (evo.evoBeaconBranchWidthMul || 0.72) : 1);
    const beams = branch ? [this.aim] : (this.evolved ? [this.phase, this.phase + Math.PI] : [this.phase]);
    const dmg = w.damage[lv] * (branch ? (evo.evoBeaconBranchDmg || 1.35) : 1);
    for (const f of fishes) {
      if (f.dead) continue;
      for (const a of beams) {
        const dx = f.x - this.ship.x, dy = f.y - this.ship.y;
        const along = dx * Math.cos(a) + dy * Math.sin(a);
        if (along < 0 || along > len) continue;
        const side = Math.abs(-dx * Math.sin(a) + dy * Math.cos(a));
        if (side > half + f.radius) continue;
        // 灯塔灼烧：点燃鱼身，并把光束路径上的油污区引爆
        applyStatus(f, 'burn', {
          events, playerId: this.ship.playerId, evolved: this.evolved,
          mods: this.ship.statusMods, x: f.x, y: f.y,
        });
        hurt(f, dmg, events, this.ship.playerId, branch ? 'beaconBranch' : 'beacon');
        f.slowT = Math.max(f.slowT || 0, branch ? 0.85 : 0.7);
        break;
      }
    }
  }

  render(ctx, cam) {
    if (this.level <= 0) return;
    const wa = WEAPON_ART.beacon;
    const w = CONFIG.weapons.beacon;
    const evo = CONFIG.evolution;
    const lv = this.level - 1;
    const branch = this.evolved && this.variant === 'branch';
    const len = w.length[lv] * (this.evolved ? (branch ? (evo.evoBeaconBranchLength || 1.35) : evo.evoBeaconLength) : 1) * (this.ship.rangeMul || 1);
    const half = w.width[lv] * 0.5 * (branch ? (evo.evoBeaconBranchWidthMul || 0.72) : 1);
    const x = this.ship.x - cam.x, y = this.ship.y - cam.y;
    const pulse = 0.7 + 0.3 * Math.sin(this.phase * 3);
    // 渐变几何只与长度有关：缓存后靠 globalAlpha 调脉动，避免逐帧新建（路线图 §4）
    if (!this._beamGrad || this._beamLen !== len || this._beamBranch !== branch) {
      const g = ctx.createLinearGradient(0, 0, len, 0);
      if (branch) {
        g.addColorStop(0, 'rgba(214,240,255,1)');
        g.addColorStop(0.55, 'rgba(143,232,255,0.52)');
        g.addColorStop(1, 'rgba(143,232,255,0)');
      } else {
        g.addColorStop(0, 'rgba(246,215,156,1)');
        g.addColorStop(0.55, 'rgba(232,179,106,0.5)');
        g.addColorStop(1, 'rgba(232,179,106,0)');
      }
      this._beamGrad = g;
      this._beamLen = len;
      this._beamBranch = branch;
    }
    ctx.save();
    ctx.translate(x, y);
    for (const a of (branch ? [this.aim] : (this.evolved ? [this.phase, this.phase + Math.PI] : [this.phase]))) {
      ctx.save();
      ctx.rotate(a);
      // 光束边框：墨线 + 纸色亮边，避免光束被暗海底吃掉
      ctx.globalAlpha = 0.18 * pulse;
      ctx.fillStyle = this._beamGrad;
      ctx.beginPath();
      ctx.moveTo(8, 0);
      ctx.lineTo(len, -half * 1.45);
      ctx.lineTo(len, half * 1.45);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 0.5 * pulse;
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 2;
      for (const sd of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(8, 0);
        ctx.lineTo(len, sd * half * 1.25);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      // 亮核
      ctx.globalAlpha = 0.82 * pulse;
      ctx.strokeStyle = branch ? '#e8fbff' : wa.light;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(10, 0);
      ctx.lineTo(len, 0);
      ctx.stroke();
      ctx.strokeStyle = ART.paperLight;
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();
    }
    // 脉冲前导弧：光束末端亮一下，读成"这一拍扫到了"
    if (this.pulse > 0) {
      const kp = 1 - this.pulse / 0.32;
      for (const a of (branch ? [this.aim] : (this.evolved ? [this.phase, this.phase + Math.PI] : [this.phase]))) {
        ctx.globalAlpha = 0.72 * (1 - kp);
        ctx.strokeStyle = branch ? '#bfe8ff' : wa.light;
        ctx.lineWidth = 5 * (1 - kp) + 1;
        ctx.beginPath();
        ctx.arc(0, 0, len * (0.92 + 0.08 * kp), a - 0.16, a + 0.16);
        ctx.stroke();
      }
    }
    if (branch) {
      // 猎潮灯塔：单束末端锁定框 + 束身刻线，读成"咬住了最密的那团"
      const tx = Math.cos(this.aim) * len, ty = Math.sin(this.aim) * len;
      ctx.save();
      ctx.globalAlpha = 0.6 + 0.28 * pulse;
      ctx.strokeStyle = '#bfe8ff';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(tx, ty, 12 + 4 * pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(tx - 18, ty); ctx.lineTo(tx - 8, ty);
      ctx.moveTo(tx + 8, ty); ctx.lineTo(tx + 18, ty);
      ctx.moveTo(tx, ty - 18); ctx.lineTo(tx, ty - 8);
      ctx.moveTo(tx, ty + 8); ctx.lineTo(tx, ty + 18);
      ctx.stroke();
      ctx.restore();
    }
    // 灯室：琥珀芯 + 墨圈 + 四芒刻线；焚天灯塔为双灯头双芯，猎潮灯塔为单眼大镜
    wTicks(ctx, 0, 0, this.evolved ? 40 : 32, this.evolved ? 40 : 32, branch ? '#bfe8ff' : ART.amberLight, 0.45 + 0.25 * pulse);
    if (branch) {
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#dff6ff';
      ctx.beginPath();
      ctx.arc(0, 0, 8.5, 0, Math.PI * 2);
      ctx.fill();
      inkStroke(ctx, 2, ART.ink);
      ctx.fillStyle = '#8fe8ff';
      ctx.beginPath();
      ctx.arc(-1.5, -1.5, 3.0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#bfe8ff';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.stroke();
    } else if (this.evolved) {
      ctx.globalAlpha = 0.7 + 0.2 * Math.sin(this.phase * 3);
      ctx.strokeStyle = ART.paperLight;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, 15, 0, Math.PI * 2);
      ctx.stroke();
      for (const sd of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(sd * 7, 0, 4.2, 0, Math.PI * 2);
        ctx.fillStyle = wa.light;
        ctx.fill();
        inkStroke(ctx, 1.6, ART.ink);
        ctx.beginPath();
        ctx.arc(sd * 7 - 1, -1, 1.5, 0, Math.PI * 2);
        ctx.fillStyle = ART.paperLight;
        ctx.fill();
      }
    } else {
      ctx.globalAlpha = 1;
      ctx.fillStyle = wa.light;
      ctx.beginPath();
      ctx.arc(0, 0, 6, 0, Math.PI * 2);
      ctx.fill();
      inkStroke(ctx, 2, ART.ink);
      ctx.fillStyle = ART.paperLight;
      ctx.beginPath();
      ctx.arc(-1.4, -1.4, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

// ── 路线图 §3：船首弩 ──────────────────────────────────────────────
// 一句话规则：向船头方向射重型弩矢，穿透并击退；进化后三连扇形
export class Ballista {
  constructor(ship) {
    this.ship = ship;
    this.level = 0;
    this.evolved = false;
    this.variant = null; // P18-A4 分支：'branch' = 猎首重弩（只锁高价值目标、单发钉住）
    this.timer = 1.0;
    this.bolts = [];
    this.recoil = 0;
    this.moors = [];
    this.huntMark = null;
  }

  setLevel(lv) { this.level = lv; }

  // 猎首重弩：船头前锥内优先精英 > 硬壳/铁甲 > 河豚/电鳗/鮟鱇 > 高血量，再比距离
  _pickHunt(fishes) {
    const evo = CONFIG.evolution || {};
    const arc = evo.evoBallistaHuntArc || 0.95;
    const maxR = 520 * (this.ship.rangeMul || 1) * (evo.evoBallistaHuntRange || 1.15);
    let best = null, bestScore = -Infinity;
    for (const f of fishes) {
      if (!f || f.dead) continue;
      const dx = f.x - this.ship.x, dy = f.y - this.ship.y;
      const d2 = dx * dx + dy * dy;
      if (d2 > maxR * maxR) continue;
      let diff = Math.atan2(dy, dx) - this.ship.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      if (Math.abs(diff) > arc) continue;
      let prio = 1;
      if (f.kind === 'elite') prio = 4;
      else if (f.kind === 'armored' || f.affix === 'shell') prio = 3;
      else if (f.kind === 'puffer' || f.kind === 'eel' || f.kind === 'angler') prio = 2;
      const d = Math.sqrt(d2);
      const score = prio * 1e7 + Math.min(f.hp || 0, 9999) * 1e3 - d;
      if (score > bestScore) { bestScore = score; best = { f, a: this.ship.angle + diff, d }; }
    }
    return best;
  }

  update(dt, fishes, events) {
    this.recoil = Math.max(0, this.recoil - dt);
    const w = CONFIG.weapons.ballista;
    const hunt = !!(this.evolved && this.variant === 'branch');
    // 猎首重弩的钉身：把被钉目标拽回锚点（每帧拉回，等效定身）
    for (let i = this.moors.length - 1; i >= 0; i--) {
      const m = this.moors[i];
      if (!m.f || m.f.dead) { this.moors.splice(i, 1); continue; }
      m.t -= dt;
      if (m.t <= 0) { this.moors.splice(i, 1); continue; }
      m.f.x += (m.x - m.f.x) * 0.85;
      m.f.y += (m.y - m.f.y) * 0.85;
      m.f.vx = 0; m.f.vy = 0;
      m.f.slowT = Math.max(m.f.slowT || 0, 0.4);
    }
    if (this.level > 0) {
      let aim = this.ship.angle;
      if (hunt) {
        const best = this._pickHunt(fishes);
        this.huntMark = best;
        if (best) aim = best.a;
        this.aim = aim;
        this.timer -= dt;
        if (this.timer <= 0) {
          if (!best) {
            // 船头前锥内没有可猎目标：不空放，稍后再看
            this.timer = 0.2;
          } else {
            this.timer = w.interval[this.level - 1] * (this.ship.cdMul || 1);
            this.recoil = 0.18;
            const lv = this.level - 1;
            const evo = CONFIG.evolution || {};
            this.bolts.push({
              x: this.ship.x, y: this.ship.y,
              vx: Math.cos(aim) * w.speed[lv], vy: Math.sin(aim) * w.speed[lv],
              life: 0.9 * (this.ship.rangeMul || 1) * 1.15, hits: 0,
              dmg: w.damage[lv] * (evo.evoBallistaHuntDmg || 2.2), hunt: true,
              max: evo.evoBallistaHuntPierce || 2,
            });
          }
        }
      } else {
        // 船首弩瞄准辅助：前向 40° 锥内选最近鱼，减少“船头对着空海”的空放
        let bestD = Infinity;
        const maxR = 520 * (this.ship.rangeMul || 1);
        for (const f of fishes) {
          if (!f || f.dead) continue;
          const dx = f.x - this.ship.x, dy = f.y - this.ship.y;
          const d2 = dx * dx + dy * dy;
          if (d2 > maxR * maxR) continue;
          let diff = Math.atan2(dy, dx) - this.ship.angle;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          if (Math.abs(diff) > 0.7) continue;
          if (d2 < bestD) { bestD = d2; aim = this.ship.angle + diff; }
        }
        this.aim = aim;
        this.huntMark = null;
        this.timer -= dt;
        if (this.timer <= 0) {
          this.timer = w.interval[this.level - 1] * (this.ship.cdMul || 1);
          this.recoil = 0.18;
          const lv = this.level - 1;
          const n = this.evolved ? CONFIG.evolution.evoBallistaCount : 1;
          const spread = this.evolved ? 0.12 : 0;
          for (let i = 0; i < n; i++) {
            const a = aim + (n > 1 ? (i / (n - 1) - 0.5) * spread * 2 : 0);
            this.bolts.push({
              x: this.ship.x, y: this.ship.y,
              vx: Math.cos(a) * w.speed[lv], vy: Math.sin(a) * w.speed[lv],
              life: 0.9 * (this.ship.rangeMul || 1), hits: 0, max: w.pierce[lv], dmg: w.damage[lv],
            });
          }
        }
      }
    }
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      const ang = Math.atan2(b.vy, b.vx);
      for (const f of fishes) {
        if (f.dead || (b._hit && b._hit.has(f))) continue;
        const dx = b.x - f.x, dy = b.y - f.y;
        const rr = (w.hitRadius || 14) + f.radius;
        if (dx * dx + dy * dy > rr * rr) continue;
        (b._hit || (b._hit = new Set())).add(f);
        b.hits++;
        // 穿甲：硬壳/铁甲吃额外伤害，是对"硬壳词缀"的专属反制
        let dmg = b.dmg;
        if (f.affix === 'shell') dmg *= w.vsShell;
        if (f.kind === 'armored') dmg *= w.vsArmored;
        // 穿甲命中的表现回执（不改伤害）：让玩家看见"巨弩打硬壳/铁甲是对的"
        if (f.affix === 'shell' || f.kind === 'armored') {
          events.push({ type: 'pierce', x: f.x, y: f.y });
        }
        // 重弩命中冻结目标 → 碎冰（与寒潮/漩涡成 build）
        applyStatus(f, 'impact', {
          events, playerId: this.ship.playerId, damage: dmg, evolved: this.evolved,
          mods: this.ship.statusMods, fishes, x: f.x, y: f.y,
        });
        hurt(f, Math.round(dmg), events, this.ship.playerId, 'harpoon');
        if (b.hunt) {
          // 猎首重弩：命中即钉住（不击退，钉在原地供全船集火）；击杀也留命中回执
          events.push({ type: 'ballistaRoot', x: f.x, y: f.y, kind: f.kind, killed: !!f.dead });
          if (!f.dead) {
            this.moors.push({ f, x: f.x, y: f.y, t: CONFIG.evolution.evoBallistaHuntRoot || 1.4 });
          }
        } else if (!f.knockImmune) {
          const dxn = Math.cos(ang), dyn = Math.sin(ang);
          const ks = this.ship.knockScale == null ? 1 : this.ship.knockScale;
          f.x += dxn * w.knock * ks;
          f.y += dyn * w.knock * ks;
        }
        if (b.hits >= b.max) { b.life = 0; break; }
      }
      if (b.life <= 0) this.bolts.splice(i, 1);
    }
  }

  render(ctx, cam) {
    // 猎首重弩：目标锁定框 + 钉身锚链（只画形体，颜色区别于普通弩矢）
    if (this.level > 0 && this.evolved && this.variant === 'branch') {
      const hm = this.huntMark;
      if (hm && hm.f && !hm.f.dead) {
        const tx = hm.f.x - cam.x, ty = hm.f.y - cam.y;
        ctx.save();
        ctx.translate(tx, ty);
        ctx.globalAlpha = 0.7;
        ctx.strokeStyle = '#ffd0a0';
        ctx.lineWidth = 1.6;
        for (let i = 0; i < 4; i++) {
          const a = i * Math.PI / 2 + Math.PI / 4;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * 13, Math.sin(a) * 13);
          ctx.lineTo(Math.cos(a) * 20, Math.sin(a) * 20);
          ctx.stroke();
        }
        ctx.globalAlpha = 0.35;
        ctx.beginPath();
        ctx.arc(0, 0, 16, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      for (const m of this.moors) {
        if (!m.f || m.f.dead) continue;
        const sx = this.ship.x - cam.x, sy = this.ship.y - cam.y;
        const mx = m.f.x - cam.x, my = m.f.y - cam.y;
        ctx.save();
        ctx.globalAlpha = 0.55;
        ctx.strokeStyle = '#d8a86a';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(mx, my);
        ctx.stroke();
        ctx.globalAlpha = 0.75;
        ctx.beginPath();
        ctx.arc(mx, my, 15, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }
    const wa = WEAPON_ART.ballista;
    // 起手：装填末段 0.18s 弩臂后拉 + 瞄准线（纯表现，不改变发射时刻与弹道）
    if (this.level > 0 && this.timer > 0 && this.timer < 0.18) {
      const k = 1 - this.timer / 0.18;
      const x = this.ship.x - cam.x, y = this.ship.y - cam.y;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(this.aim || this.ship.angle);
      // 弩臂向内收：越接近发射拉得越满
      for (let pass = 0; pass < 2; pass++) {
        ctx.globalAlpha = pass === 0 ? 0.55 + 0.3 * k : 0.72 + 0.25 * k;
        ctx.strokeStyle = pass === 0 ? ART.ink : wa.main;
        ctx.lineWidth = pass === 0 ? 4 : 2;
        ctx.beginPath();
        ctx.moveTo(12, 0);
        ctx.lineTo(12 - 16 * k, -13);
        ctx.moveTo(12, 0);
        ctx.lineTo(12 - 16 * k, 13);
        ctx.stroke();
      }
      // 瞄准线：给出"下一发朝船头"的方向读法
      ctx.globalAlpha = 0.18 + 0.3 * k;
      ctx.strokeStyle = wa.light;
      ctx.lineWidth = 1.4;
      ctx.setLineDash([8, 7]);
      ctx.lineDashOffset = -k * 20;
      ctx.beginPath();
      ctx.moveTo(18, 0);
      ctx.lineTo(18 + 72, 0);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
    // 发射瞬间：船头方向的弩口闪光 + 后坐，明显区别于"箭已在飞"
    if (this.recoil > 0) {
      const k = this.recoil / 0.18;
      const x = this.ship.x - cam.x, y = this.ship.y - cam.y;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(this.aim || this.ship.angle);
      wTicks(ctx, 30, 0, 30, 22, ART.amberLight, 0.45 * k);
      ctx.globalAlpha = 0.95 * k;
      ctx.fillStyle = wa.light;
      ctx.beginPath();
      ctx.moveTo(12, 0);
      ctx.lineTo(34 + 16 * k, -7 - 4 * k);
      ctx.lineTo(34 + 16 * k, 7 + 4 * k);
      ctx.closePath();
      ctx.fill();
      inkStroke(ctx, 1.8, ART.ink);
      ctx.globalAlpha = 0.55 * k;
      ctx.strokeStyle = wa.main;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-14 - 8 * (1 - k), 0);
      ctx.lineTo(6, 0);
      ctx.stroke();
      ctx.restore();
    }
    for (const b of this.bolts) {
      const x = b.x - cam.x, y = b.y - cam.y;
      const a = Math.atan2(b.vy, b.vx);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(a);
      ctx.globalAlpha = 0.95;
      if (b.hunt) {
        // 猎首重弩：更粗更暗的重矢 + 金锚链尾
        ctx.strokeStyle = 'rgba(255,208,160,0.42)';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(-48, 0);
        ctx.lineTo(-16, 0);
        ctx.stroke();
        ctx.strokeStyle = '#b8a078';
        ctx.lineWidth = 4.2;
        ctx.beginPath();
        ctx.moveTo(-18, 0);
        ctx.lineTo(14, 0);
        ctx.stroke();
        ctx.fillStyle = '#ffe0b0';
        ctx.beginPath();
        ctx.moveTo(26, 0); ctx.lineTo(12, -7); ctx.lineTo(12, 7);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.globalAlpha = 0.95;
      // P20-08：弩矢去光晕，靠墨线 + 纸色亮芯读弹道
      ctx.globalAlpha = 1;
      // 粗弩矢 + 拖尾：墨线压底 + 纸色亮芯
      ctx.strokeStyle = wHexA(wa.glow, 0.45);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-36, 0);
      ctx.lineTo(-14, 0);
      ctx.stroke();
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(-16, 0);
      ctx.lineTo(12, 0);
      ctx.stroke();
      ctx.strokeStyle = wa.main;
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.moveTo(-16, 0);
      ctx.lineTo(12, 0);
      ctx.stroke();
      ctx.fillStyle = wa.light;
      ctx.beginPath();
      ctx.moveTo(23, 0); ctx.lineTo(10, -5.6); ctx.lineTo(10, 5.6);
      ctx.closePath();
      ctx.fill();
      inkStroke(ctx, 1.8, ART.ink);
      if (this.evolved) {
        // 鲸骨巨弩：三重扇形弩矢带骨白尾羽，和单发普通弩矢一眼区分
        ctx.strokeStyle = ART.paperLight;
        ctx.lineWidth = 1.6;
        for (const sd of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(-12, 0);
          ctx.lineTo(-20, sd * 4.4);
          ctx.stroke();
        }
      }
      }
      ctx.restore();
    }
  }
}

// ── 路线图 §3：鲸歌 ────────────────────────────────────────────────
// 一句话规则：以船为中心扩散声波，命中的鱼受伤并被推开；进化后双声波
export class Whalesong {
  constructor(ship) {
    this.ship = ship;
    this.level = 0;
    this.evolved = false;
    this.variant = null; // P18-A4 分支：'branch' = 引潮鲸歌（内吸聚怪，不推开/不吹灭引信）
    this.timer = 1.6;
    this.waves = [];
  }

  setLevel(lv) { this.level = lv; }

  update(dt, fishes, events) {
    const w = CONFIG.weapons.whalesong;
    const evo = CONFIG.evolution || {};
    const hunt = !!(this.evolved && this.variant === 'branch');
    if (this.level > 0) {
      this.timer -= dt;
      if (this.timer <= 0) {
        this.timer = w.interval[this.level - 1] * (this.ship.cdMul || 1);
        const lv = this.level - 1;
        const rMul = this.evolved ? (hunt ? (evo.evoWhaleBranchRadius || 1.16) : (evo.evoWhaleRadius || 1.2)) : 1;
        const r = w.radius[lv] * rMul * (this.ship.rangeMul || 1);
        const dmgMul = hunt ? (evo.evoWhaleBranchDmg || 1.05) : 1;
        const n = this.evolved ? 2 : 1;
        for (let i = 0; i < n; i++) {
          this.waves.push({
            x: this.ship.x, y: this.ship.y, r: 0, max: r,
            speed: w.speed[lv], dmg: w.damage[lv] * dmgMul,
            delay: i * 0.38, hit: new Set(), pull: hunt,
          });
        }
      }
    }
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const wv = this.waves[i];
      // 进化瞬间在途声波也切换为当前形态行为（避免进化后旧波仍按主形态推开/吹引信）
      if (wv.pull !== undefined) wv.pull = hunt;
      if (wv.delay > 0) { wv.delay -= dt; continue; }
      wv.r += wv.speed * dt;
      for (const f of fishes) {
        if (f.dead || wv.hit.has(f)) continue;
        const dx = f.x - wv.x, dy = f.y - wv.y;
        const d = Math.hypot(dx, dy);
        if (d > wv.r) continue;
        wv.hit.add(f);
        // 鲸歌声波打湿鱼群：为雷电/寒潮提供导体
        applyStatus(f, 'wet', {
          stacks: 1, events, playerId: this.ship.playerId,
          mods: this.ship.statusMods, x: f.x, y: f.y,
        });
        hurt(f, wv.dmg, events, this.ship.playerId, 'sonic');
        if (wv.pull) {
          // 引潮鲸歌：只把普通鱼向心收到船周内圈（保留 70px，不直接拖上船）；
          // 河豚/电鳗/鮟鱇不吃这套（不拉近也不吹灭引信），把危险鱼留给玩家自己处理
          const danger = f.kind === 'puffer' || f.kind === 'eel' || f.kind === 'angler';
          if (!danger && !f.knockImmune && d > 70) {
            const dd = d || 1;
            const nd = Math.max(70, d * (CONFIG.evolution.evoWhaleBranchPull || 0.52));
            f.x = wv.x + (dx / dd) * nd;
            f.y = wv.y + (dy / dd) * nd;
            if (!f.dead) f.slowT = Math.max(f.slowT || 0, CONFIG.evolution.evoWhaleBranchSlow || 0.9);
          }
          // 普通鱼被内吸声波打湿又受寒（湿+寒→冻结），危险鱼只吃伤害/湿身，不被冻住
          if (!danger && !f.dead) {
            applyStatus(f, 'chill', {
              events, playerId: this.ship.playerId, evolved: true,
              mods: this.ship.statusMods, x: f.x, y: f.y,
            });
          }
          // 危险鱼仍会被声波打湿/受伤，但不会被吸到船边，也不会被推开/吹灭引信
        } else {
          // 反制分工：硬壳免疫击退；河豚被声波推开会重置引信；鲱鱼被惊散
          if (!f.knockImmune) {
            const dd = d || 1;
            const ks = this.ship.knockScale == null ? 1 : this.ship.knockScale;
            f.x += (dx / dd) * 26 * ks;
            f.y += (dy / dd) * 26 * ks;
          }
          if (f.kind === 'puffer') {
            f.puff = 0;
            f.fuseLock = Math.max(f.fuseLock || 0, w.fuseLock || 1.8);
            events.push({ type: 'pufferDefuse', x: f.x, y: f.y });
          }
          if (f.kind === 'herring') f.scared = Math.max(f.scared || 0, 0.9);
        }
      }
      if (wv.r >= wv.max) this.waves.splice(i, 1);
    }
  }

  render(ctx, cam) {
    const wa = WEAPON_ART.whalesong;
    const accent = this.evolved ? ART.amber : wa.light;
    // 起手：声呐充能环从外向内收（第一道波没有 delay，靠这个读前摇）
    const col = this.evolved ? (this.variant === 'branch' ? '#c8a8ff' : '#ffd98e') : '#bfeef2';
    if (this.level > 0 && this.timer > 0 && this.timer < 0.30) {
      const k = 1 - this.timer / 0.30;
      const x = this.ship.x - cam.x, y = this.ship.y - cam.y;
      ctx.save();
      ctx.globalAlpha = 0.42 + 0.34 * k;
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.6 + 2.2 * (1 - k);
      ctx.beginPath();
      ctx.arc(x, y, 96 - 66 * k, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    // 深渊鲸歌：船周常驻双声环（进化形态持续可见，不等开波）
    if (this.level > 0 && this.evolved) {
      const sx = this.ship.x - cam.x, sy = this.ship.y - cam.y;
      const ph = (this.timer * 2.2) % 1;
      ctx.save();
      for (let i = 0; i < 2; i++) {
        const rr = 34 + i * 13 + ph * 6;
        ctx.globalAlpha = 0.20 + 0.12 * (1 - ph) - i * 0.05;
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(sx, sy, rr, 0, Math.PI * 2);
        ctx.stroke();
        if (this.variant === 'branch') {
          // 引潮鲸歌：环上四枚向内箭头
          ctx.globalAlpha *= 1.2;
          for (let j = 0; j < 4; j++) {
            const a = j * Math.PI / 2 + this.timer * 0.4;
            ctx.beginPath();
            ctx.moveTo(sx + Math.cos(a) * (rr + 3), sy + Math.sin(a) * (rr + 3));
            ctx.lineTo(sx + Math.cos(a) * (rr - 4), sy + Math.sin(a) * (rr - 4));
            ctx.stroke();
          }
        }
      }
      ctx.restore();
    }
    for (const wv of this.waves) {
      const wcol = wv.pull ? '#c8a8ff' : col;
      if (wv.delay > 0) {
        // 第二道波的蓄力环：从外向内收，出现时刻与"要来了"对齐
        const k = 1 - Math.min(1, wv.delay / 0.38);
        const x = wv.x - cam.x, y = wv.y - cam.y;
        ctx.save();
        ctx.globalAlpha = 0.5 + 0.34 * k;
        ctx.strokeStyle = accent;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x, y, 92 - 64 * k, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        continue;
      }
      const x = wv.x - cam.x, y = wv.y - cam.y;
      const k = Math.max(0, Math.min(1, wv.r / Math.max(1, wv.max)));
      ctx.save();
      // 声波环：外墨环 + 铜绿/纸色亮环（高对比，暗海不丢）
      ctx.globalAlpha = (1 - k) * 0.5;
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(x, y, wv.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = (1 - k) * 0.82;
      ctx.strokeStyle = wcol;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(x, y, wv.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = (1 - k) * 0.22;
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(x, y, wv.r * 0.94, 0, Math.PI * 2);
      ctx.stroke();
      // 内吸波：波前画几枚向心箭头，和向外推开的鲸歌一眼区分
      if (wv.pull) {
        ctx.globalAlpha = (1 - k) * 0.55;
        ctx.strokeStyle = '#e8d8ff';
        ctx.lineWidth = 1.6;
        for (let j = 0; j < 6; j++) {
          const a = j * (Math.PI / 3) + this.timer * 0.8;
          const r0 = wv.r * 0.86, r1 = wv.r * 0.7;
          ctx.beginPath();
          ctx.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0);
          ctx.lineTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1);
          ctx.stroke();
        }
      }
      ctx.restore();
    }
  }
}

// ── 路线图 §3：漩涡锚 ──────────────────────────────────────────────
// 一句话规则：把锚抛在原地形成持续吸怪的漩涡；进化后前后双锚
export class VortexAnchor {
  constructor(ship) {
    this.ship = ship;
    this.level = 0;
    this.evolved = false;
    this.timer = 2.0;
    this.pools = [];
  }

  setLevel(lv) { this.level = lv; }

  update(dt, fishes, events) {
    const w = CONFIG.weapons.vortexAnchor;
    if (this.level > 0) {
      this.timer -= dt;
      if (this.timer <= 0) {
        this.timer = w.interval[this.level - 1] * (this.ship.cdMul || 1);
        const lv = this.level - 1;
        const spots = this.evolved
          ? [this.ship.angle, this.ship.angle + Math.PI]
          : [this.ship.angle + Math.PI];
        for (const a of spots) {
          this.pools.push({
            x: this.ship.x + Math.cos(a) * 40,
            y: this.ship.y + Math.sin(a) * 40,
            r: w.radius[lv] * (this.evolved ? CONFIG.evolution.evoVortexRadius : 1) * (this.ship.rangeMul || 1),
            dmg: w.damage[lv],
            t: w.life[lv], life: w.life[lv], tick: 0,
            seed: Math.random() * 6.28,
          });
        }
        if (this.pools.length > 4) this.pools.splice(0, this.pools.length - 4);
      }
    }
    for (let i = this.pools.length - 1; i >= 0; i--) {
      const p = this.pools[i];
      p.t -= dt;
      p.tick -= dt;
      if (p.t <= 0) { this.pools.splice(i, 1); continue; }
      if (p.tick > 0) continue;
      p.tick = w.tick;
      for (const f of fishes) {
        if (f.dead) continue;
        const dx = p.x - f.x, dy = p.y - f.y;
        const d2 = dx * dx + dy * dy;
        if (d2 > p.r * p.r) continue;
        const d = Math.sqrt(d2) || 1;
        // 高机动目标拉得更狠：漩涡锚是电鳗/迅捷的专属控场
        const pull = w.pull * (f.kind === 'eel' ? w.pullEel : f.kind === 'swift' ? 1.25 : 1);
        f.x += (dx / d) * pull;
        f.y += (dy / d) * pull;
        // 漩涡锚持续打湿：与雷暴/寒潮直接联动
        applyStatus(f, 'wet', {
          stacks: 1, events, playerId: this.ship.playerId,
          mods: this.ship.statusMods, x: f.x, y: f.y,
        });
        hurt(f, p.dmg, events, this.ship.playerId, 'vortex');
      }
    }
  }

  render(ctx, cam) {
    const wa = WEAPON_ART.vortexAnchor;
    const accent = this.evolved ? ART.amber : wa.light;
    for (const p of this.pools) {
      const x = p.x - cam.x, y = p.y - cam.y;
      const k = Math.max(0, Math.min(1, p.t / Math.max(0.01, p.life)));
      ctx.save();
      ctx.translate(x, y);
      // 落锚瞬间：外扩水环 + 三道射流，读成"锚砸下去了"
      const age = p.life - p.t;
      if (age < 0.45) {
        const kd = age / 0.45;
        ctx.globalAlpha = 0.7 * (1 - kd);
        ctx.strokeStyle = accent;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, 8 + p.r * 0.55 * kd, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 0.5 * (1 - kd);
        for (let i = 0; i < 3; i++) {
          const a = p.seed + i * 2.1;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * 6, Math.sin(a) * 6);
          ctx.lineTo(Math.cos(a) * (10 + 18 * kd), Math.sin(a) * (10 + 18 * kd));
          ctx.stroke();
        }
      }
      // 消失前：向内收束的收尾环，避免漩涡"突然没了"
      if (p.t < 0.35) {
        const ke = p.t / 0.35;
        ctx.globalAlpha = 0.5 * ke + 0.1;
        ctx.strokeStyle = wa.light;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(0, 0, p.r * (0.22 + 0.78 * ke), 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 0.30 + 0.22 * k;
      ctx.fillStyle = wa.dark;
      ctx.beginPath();
      ctx.arc(0, 0, p.r * (0.8 + 0.2 * k), 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.6 * k + 0.25;
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(0, 0, p.r * (0.8 + 0.2 * k), 0, Math.PI * 2);
      ctx.stroke();
      // 旋臂：墨底 + 亮色
      ctx.lineCap = 'round';
      for (let pass = 0; pass < 2; pass++) {
        ctx.globalAlpha = (pass === 0 ? 0.68 : 0.62) * k;
        ctx.strokeStyle = pass === 0 ? ART.ink : accent;
        ctx.lineWidth = pass === 0 ? 5.4 : 2.4;
        for (let i = 0; i < 3; i++) {
          const a0 = p.seed + i * 2.1 - p.t * 3.6;
          ctx.beginPath();
          for (let s = 0; s <= 10; s++) {
            const rr = p.r * (0.14 + 0.8 * s / 10);
            const aa = a0 + s * 0.4;
            const xx = Math.cos(aa) * rr, yy = Math.sin(aa) * rr;
            if (s === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy);
          }
          ctx.stroke();
        }
      }
      // 锚：墨线粗剪影 + 旧纸铜亮芯（读成"锚定漩涡"）
      ctx.globalAlpha = 0.95 * k + 0.05;
      ctx.lineCap = 'round';
      const drawAnchor = (color, lw) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = lw;
        ctx.beginPath();
        ctx.moveTo(0, -12);
        ctx.lineTo(0, 10);
        ctx.moveTo(-7, 4);
        ctx.quadraticCurveTo(0, 15, 7, 4);
        ctx.moveTo(-7, -6.5);
        ctx.lineTo(7, -6.5);
        ctx.stroke();
      };
      drawAnchor(ART.ink, 5.4);
      drawAnchor(ART.paper, 2.4);
      ctx.restore();
    }
  }
}

// ── P18-A3：拖网 ───────────────────────────────────────────────────
// 一句话规则：网口拖在船尾，沿着船实际航过的路线兜鱼、打湿并减速。
// 决策身份：必须「开着船」把网拖过鱼群；停船网会瘪，船头来的鱼网不到。
export class Trawl {
  constructor(ship) {
    this.ship = ship;
    this.level = 0;
    this.evolved = false;
    this.tick = 0;
    this.phase = 0;
    this.snag = null;
    this._geom = null;
  }

  setLevel(lv) { this.level = lv; }

  _geometry() {
    if (this.level <= 0) return null;
    const w = CONFIG.weapons.trawl;
    const lv = this.level - 1;
    const evo = CONFIG.evolution;
    const s = this.ship;
    const speedK = Math.max(0, Math.min(1, (s.speedNorm || 0) / 0.35));
    const len = w.length[lv] * (this.evolved ? evo.evoTrawlLength : 1)
      * (0.30 + 0.70 * speedK) * (s.rangeMul || 1);
    const half = w.width[lv] * 0.5 * (this.evolved ? evo.evoTrawlWidth : 1)
      * (0.35 + 0.65 * speedK);
    // 网永远拖在「船实际驶过的方向」后面；停船时才退回船尾朝向
    let dx = -s.vx, dy = -s.vy;
    const sp = Math.hypot(dx, dy);
    if (sp > 16) { dx /= sp; dy /= sp; }
    else { dx = -Math.cos(s.angle); dy = -Math.sin(s.angle); }
    const ox = s.x + dx * 8, oy = s.y + dy * 8;
    return { ox, oy, dx, dy, len, half, speedK };
  }

  update(dt, fishes, events) {
    this.phase += dt;
    if (this.snag) {
      this.snag.t -= dt;
      if (this.snag.t <= 0) this.snag = null;
    }
    if (this.level <= 0) { this._geom = null; return; }
    const g = this._geometry();
    this._geom = g;
    const w = CONFIG.weapons.trawl;
    this.tick -= dt;
    if (this.tick > 0) return;
    const lv = this.level - 1;
    const evo = CONFIG.evolution;
    this.tick = w.tick * (this.evolved ? 0.88 : 1);
    const dmg = Math.round(w.damage[lv] * (this.evolved ? evo.evoTrawlDmg : 1) * (this.dmgMul || 1));
    const pull = this.evolved ? evo.evoTrawlPull : w.snagPull;
    let caught = 0;
    let first = null;
    for (const f of fishes) {
      if (f.dead) continue;
      const rx = f.x - g.ox, ry = f.y - g.oy;
      const along = rx * g.dx + ry * g.dy;
      if (along < -6 || along > g.len) continue;
      if (Math.abs(-rx * g.dy + ry * g.dx) > g.half + f.radius) continue;
      caught++;
      if (!first) first = f;
      // 网口收拢：把鱼轻轻带回网心线，拖网才「兜得住」而不是擦一下就滑走
      const tAlong = Math.max(0, Math.min(g.len, along));
      const cx = g.ox + g.dx * tAlong, cy = g.oy + g.dy * tAlong;
      const px = cx - f.x, py = cy - f.y;
      const pd = Math.hypot(px, py);
      if (pd > 0.5 && pull > 0) {
        const k = Math.min(1, pull / pd);
        f.x += px * k;
        f.y += py * k;
      }
      f.slowT = Math.max(f.slowT || 0, w.slow);
      applyStatus(f, 'wet', {
        stacks: 1, events, playerId: this.ship.playerId,
        mods: this.ship.statusMods, x: f.x, y: f.y,
      });
      hurt(f, dmg, events, this.ship.playerId, 'trawl');
    }
    if (caught > 0 && first) {
      this.snag = { x: first.x, y: first.y, t: 0.28, count: caught };
      events.push({
        type: 'netSnag', x: first.x, y: first.y, count: caught,
        evolved: this.evolved,
      });
    }
  }

  render(ctx, cam) {
    if (this.level <= 0) return;
    const g = this._geom || this._geometry();
    if (!g) return;
    const bx = g.ox + g.dx * g.len, by = g.oy + g.dy * g.len;
    const px = -g.dy, py = g.dx;
    const x0 = g.ox - cam.x, y0 = g.oy - cam.y;
    const x1 = bx - cam.x, y1 = by - cam.y;
    const half0 = g.half * 0.62, half1 = g.half;
    const col = this.evolved ? '#ffd98e' : '#b8d8d0';
    ctx.save();
    ctx.lineCap = 'round';
    // 两条网纲（从船尾收口，向拖网末端张开）
    ctx.globalAlpha = (0.22 + 0.28 * g.speedK) * (this.evolved ? 1.15 : 1);
    ctx.strokeStyle = col;
    ctx.lineWidth = 1.5;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(x0 + px * half0 * s, y0 + py * half0 * s);
      ctx.lineTo(x1 + px * half1 * s, y1 + py * half1 * s);
      ctx.stroke();
    }
    // 网眼横绳：按航速展开疏密，停船时几乎收成一束
    const steps = Math.max(3, Math.round(g.len / 18));
    ctx.lineWidth = 1;
    for (let i = 1; i <= steps; i++) {
      const k = i / steps;
      const hw = half0 + (half1 - half0) * k;
      const sag = Math.sin(k * Math.PI) * 3.2; // 网腹被水拖出的轻微弧度
      const mx = x0 + (x1 - x0) * k + g.dx * sag;
      const my = y0 + (y1 - y0) * k + g.dy * sag;
      ctx.globalAlpha = (0.12 + 0.16 * g.speedK) * (0.6 + 0.4 * Math.sin(this.phase * 5 + i));
      ctx.beginPath();
      ctx.moveTo(mx + px * hw, my + py * hw);
      ctx.lineTo(mx - px * hw, my - py * hw);
      ctx.stroke();
    }
    if (this.evolved) {
      // 深渊拖网：双层斜网眼 + 加粗金边，和普通单层拖网区分
      ctx.lineWidth = 0.9;
      for (let i = 0; i < steps; i++) {
        const k0 = i / steps, k1 = (i + 1) / steps;
        const hw0 = half0 + (half1 - half0) * k0;
        const hw1 = half0 + (half1 - half0) * k1;
        const ax = x0 + (x1 - x0) * k0, ay = y0 + (y1 - y0) * k0;
        const bx2 = x0 + (x1 - x0) * k1, by2 = y0 + (y1 - y0) * k1;
        ctx.globalAlpha = (0.10 + 0.14 * g.speedK);
        ctx.beginPath();
        ctx.moveTo(ax + px * hw0, ay + py * hw0);
        ctx.lineTo(bx2 - px * hw1, by2 - py * hw1);
        ctx.moveTo(ax - px * hw0, ay - py * hw0);
        ctx.lineTo(bx2 + px * hw1, by2 + py * hw1);
        ctx.stroke();
      }
      ctx.globalAlpha = 0.34 + 0.2 * g.speedK;
      ctx.strokeStyle = '#ffd98e';
      ctx.lineWidth = 2.2;
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(x0 + px * half0 * s, y0 + py * half0 * s);
        ctx.lineTo(x1 + px * half1 * s, y1 + py * half1 * s);
        ctx.stroke();
      }
    }
    // 网口浮子（两个小木浮；进化后多两枚并改金边）
    ctx.globalAlpha = 0.75;
    ctx.fillStyle = this.evolved ? '#ffe2a8' : '#d8c8a0';
    const floatS = this.evolved ? [-1, -0.34, 0.34, 1] : [-1, 1];
    for (const s of floatS) {
      ctx.beginPath();
      ctx.arc(x1 + px * half1 * s, y1 + py * half1 * s, this.evolved ? 2.9 : 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
    // 兜住鱼的一拍：网眼亮一下 + 落网点
    if (this.snag) {
      const k = Math.max(0, Math.min(1, this.snag.t / 0.28));
      ctx.globalAlpha = 0.55 * k;
      ctx.strokeStyle = this.evolved ? '#fff0c8' : '#e8f6ee';
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 4; i++) {
        const a = i * (Math.PI / 2) + this.phase * 2;
        const lx = this.snag.x - cam.x, ly = this.snag.y - cam.y;
        ctx.beginPath();
        ctx.moveTo(lx, ly);
        ctx.lineTo(lx + Math.cos(a) * 11 * (1 - k * 0.4), ly + Math.sin(a) * 11 * (1 - k * 0.4));
        ctx.stroke();
      }
    }
    ctx.restore();
  }
}

// ── P18-A3：深水炸弹 ────────────────────────────────────────────────
// 一句话规则：抛向远处最密的一团鱼，落水引信烧完才炸；近处贴脸的鱼是死角。
// 决策身份：读远处鱼群落点/预判走位；重击碎冰，爆炸会引爆油污区。
export class DepthCharge {
  constructor(ship) {
    this.ship = ship;
    this.level = 0;
    this.evolved = false;
    this.timer = 1.6;
    this.bombs = [];
    this.blasts = [];
  }

  setLevel(lv) {
    this.level = lv;
    if (lv > 0 && this.timer > CONFIG.weapons.depthcharge.interval[Math.max(0, lv - 1)]) {
      this.timer = CONFIG.weapons.depthcharge.interval[lv - 1];
    }
  }

  _densest(fishes, minR, maxR, cr, exclude, arc) {
    let best = null, bestCount = 0;
    const ang = this.ship.angle;
    for (const f of fishes) {
      if (f.dead) continue;
      const dx = f.x - this.ship.x, dy = f.y - this.ship.y;
      const d = Math.hypot(dx, dy);
      if (d < minR || d > maxR) continue;
      // 只锁船头前方锥内：不把船头转向远处鱼群，它就不落弹（玩家主动瞄准）
      let diff = Math.atan2(dy, dx) - ang;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      if (Math.abs(diff) > arc) continue;
      if (exclude && Math.hypot(f.x - exclude.x, f.y - exclude.y) < exclude.r) continue;
      let count = 0;
      for (const o of fishes) {
        if (o.dead) continue;
        if ((o.x - f.x) ** 2 + (o.y - f.y) ** 2 <= cr * cr) count++;
      }
      if (count > bestCount) { bestCount = count; best = f; }
    }
    return best ? { x: best.x, y: best.y, found: true, count: bestCount } : null;
  }

  _pickTargets(fishes, n, radius) {
    const w = CONFIG.weapons.depthcharge;
    const lv = this.level - 1;
    const minR = w.minRange[lv];
    const maxR = w.maxRange * (this.ship.rangeMul || 1);
    const cr = w.clusterR;
    const arc = w.arcHalf || Math.PI;
    const out = [];
    let exclude = null;
    for (let i = 0; i < n; i++) {
      const hit = this._densest(fishes, minR, maxR, cr, exclude, arc);
      if (hit) {
        out.push(hit);
        exclude = { x: hit.x, y: hit.y, r: radius };
      } else if (i === 0) {
        // 船头前方没有合格鱼群：本拍不落弹，等船头对准且鱼群进入距离再放
        return [];
      } else {
        // 进化第二枚：没有第二簇就在前锥内侧偏移补一枚，保证「双弹齐投」形态
        const prev = out[0];
        const a = this.ship.angle + (i % 2 ? 1 : -1) * 0.35;
        out.push({ x: prev.x + Math.cos(a) * radius * 0.9, y: prev.y + Math.sin(a) * radius * 0.9, found: false, count: 0 });
      }
    }
    return out;
  }

  update(dt, fishes, events) {
    for (let i = this.blasts.length - 1; i >= 0; i--) {
      this.blasts[i].t -= dt;
      if (this.blasts[i].t <= 0) this.blasts.splice(i, 1);
    }
    if (this.level > 0) {
      const w = CONFIG.weapons.depthcharge;
      this.timer -= dt;
      if (this.timer <= 0) {
        this.timer = w.interval[this.level - 1] * (this.ship.cdMul || 1);
        const lv = this.level - 1;
        const evo = CONFIG.evolution;
        const n = this.evolved ? evo.evoDepthCount : 1;
        const radius = w.radius[lv] * (this.evolved ? evo.evoDepthRadius : 1);
        const dmg = w.damage[lv] * (this.evolved ? evo.evoDepthDmg : 1) * (this.dmgMul || 1);
        const targets = this._pickTargets(fishes, n, radius);
        if (!targets.length) {
          // 没有锁到目标：不空放，0.25s 后再看船头方向
          this.timer = 0.25;
        } else {
          for (let i = 0; i < targets.length; i++) {
            const tg = targets[i];
            const delay = i * 0.34;
            this.bombs.push({
              x0: this.ship.x, y0: this.ship.y,
              tx: tg.x, ty: tg.y, t: 0, delay,
              flight: w.flight[lv], fuse: w.fuse,
              radius, dmg, found: tg.found,
              seed: Math.random() * 6.28,
            });
            events.push({
              type: 'depthLaunch', x: this.ship.x, y: this.ship.y,
              tx: tg.x, ty: tg.y, delay, index: i,
            });
          }
        }
      }
    }
    for (let i = this.bombs.length - 1; i >= 0; i--) {
      const b = this.bombs[i];
      b.t += dt;
      if (b.t < b.delay + b.flight + b.fuse) continue;
      this.bombs.splice(i, 1);
      this._explode(b, fishes, events);
    }
  }

  _explode(b, fishes, events) {
    const pid = this.ship.playerId;
    events.push({ type: 'depthBoom', x: b.tx, y: b.ty, radius: b.radius, dmg: b.dmg, evolved: this.evolved });
    this.blasts.push({ x: b.tx, y: b.ty, r: b.radius, t: 0.5, max: 0.5, evolved: this.evolved, seed: b.seed });
    for (const f of fishes) {
      if (f.dead) continue;
      const dx = f.x - b.tx, dy = f.y - b.ty;
      const d2 = dx * dx + dy * dy;
      const rr = b.radius + f.radius;
      if (d2 > rr * rr) continue;
      applyStatus(f, 'impact', {
        events, playerId: pid, damage: b.dmg, evolved: this.evolved,
        mods: this.ship.statusMods, fishes, x: f.x, y: f.y,
      });
      hurt(f, Math.round(b.dmg), events, pid, 'depth');
      // 震爆余波：被掀过的鱼短时间发懵（减速），但伤害让位给碎冰/油爆
      if (!f.dead) f.slowT = Math.max(f.slowT || 0, 1.1);
      if (!f.knockImmune) {
        const d = Math.sqrt(d2) || 1;
        const ks = this.ship.knockScale == null ? 1 : this.ship.knockScale;
        f.x += (dx / d) * CONFIG.weapons.depthcharge.knock * ks;
        f.y += (dy / d) * CONFIG.weapons.depthcharge.knock * ks;
      }
    }
    // 爆炸本身是火源：落点附近的油污区会被引爆（深弹 + 喷筒/雷区的组合）
    statusSystem.igniteAt(b.tx, b.ty, b.radius * 0.9, {
      events, fishes, playerId: pid,
    });
  }

  render(ctx, cam) {
    if (this.level <= 0 && !this.bombs.length && !this.blasts.length) return;
    // 落点预警 + 弹体抛物线
    for (const b of this.bombs) {
      const tx = b.tx - cam.x, ty = b.ty - cam.y;
      const total = b.delay + b.flight + b.fuse;
      const remain = Math.max(0, total - b.t);
      const k = Math.max(0, Math.min(1, remain / Math.max(0.01, total)));
      ctx.save();
      ctx.translate(tx, ty);
      // 落点圈：外圈固定、内圈随引信收紧
      ctx.globalAlpha = 0.34 + 0.26 * (1 - k);
      ctx.strokeStyle = b.found ? (this.evolved ? '#ffe2a8' : '#ffd0a0') : '#a8b8b4';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 0.42 + 0.3 * (1 - k);
      ctx.beginPath();
      ctx.arc(0, 0, b.radius * (0.24 + 0.76 * k), 0, Math.PI * 2);
      ctx.stroke();
      // 十字水深刻度：读成「深弹落点」而非普通光圈
      ctx.globalAlpha = 0.5;
      for (let i = 0; i < 4; i++) {
        const a = i * (Math.PI / 2);
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * b.radius * 0.72, Math.sin(a) * b.radius * 0.72);
        ctx.lineTo(Math.cos(a) * b.radius * 1.06, Math.sin(a) * b.radius * 1.06);
        ctx.stroke();
      }
      if (this.evolved) {
        // 连环震爆：副圈 + 四角斜刻线，落点一眼区别于单发深弹
        ctx.globalAlpha = 0.42 + 0.2 * (1 - k);
        ctx.strokeStyle = '#ffe2a8';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(0, 0, b.radius * 0.66, 0, Math.PI * 2);
        ctx.stroke();
        for (let i = 0; i < 4; i++) {
          const a = i * (Math.PI / 2) + Math.PI / 4;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * b.radius * 0.86, Math.sin(a) * b.radius * 0.86);
          ctx.lineTo(Math.cos(a) * b.radius * 1.12, Math.sin(a) * b.radius * 1.12);
          ctx.stroke();
        }
      }
      ctx.restore();
      // 抛物线弹体（在飞行段）
      const fl = b.t - b.delay;
      if (fl >= 0 && fl <= b.flight) {
        const p = fl / Math.max(0.01, b.flight);
        const sx = b.x0 - cam.x, sy = b.y0 - cam.y;
        const ux = tx - sx, uy = ty - sy;
        const px = sx + ux * p;
        const py = sy + uy * p - Math.sin(p * Math.PI) * 34;
        // 尾巴水珠
        ctx.save();
        ctx.globalAlpha = 0.45;
        ctx.fillStyle = '#d8eef0';
        for (let i = 1; i <= 3; i++) {
          const pp = Math.max(0, p - i * 0.08);
          ctx.beginPath();
          ctx.arc(sx + ux * pp, sy + uy * pp - Math.sin(pp * Math.PI) * 34, 2.4 - i * 0.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 0.95;
        ctx.translate(px, py);
        ctx.rotate(b.seed + p * 9);
        ctx.fillStyle = '#263034';
        ctx.beginPath();
        ctx.ellipse(0, 0, 7, 4.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = this.evolved ? '#ffd98e' : '#c8b890';
        ctx.fillRect(-1.2, -5.2, 2.4, 2.2);
        ctx.restore();
      } else if (fl > b.flight) {
        // 落水待爆：只露引信火光，读成「落海了，还在烧」
        const fuseK = Math.min(1, (fl - b.flight) / Math.max(0.01, b.fuse));
        ctx.save();
        ctx.globalAlpha = 0.55 + 0.35 * Math.sin(b.t * 26 + b.seed);
        ctx.fillStyle = '#ffcf8a';
        ctx.beginPath();
        ctx.arc(tx, ty, 3.2 + fuseK * 1.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
    // 爆炸瞬间：水柱 + 双环（只画形体，不用色光）
    for (const bl of this.blasts) {
      const x = bl.x - cam.x, y = bl.y - cam.y;
      const age = 1 - bl.t / bl.max;
      const kb = Math.max(0, bl.t / bl.max);
      ctx.save();
      // 水柱：几股从落点向上抽起的水线
      ctx.globalAlpha = 0.55 * kb;
      ctx.strokeStyle = bl.evolved ? '#fff0d0' : '#e8f6f4';
      ctx.lineWidth = 3.4;
      for (let i = -2; i <= 2; i++) {
        const off = i * 7;
        const h = (62 + 24 * (2 - Math.abs(i))) * Math.min(1, age * 2.2);
        ctx.beginPath();
        ctx.moveTo(x + off * 0.5, y);
        ctx.quadraticCurveTo(x + off * 0.8, y - h * 0.6, x + off * 1.6, y - h);
        ctx.stroke();
      }
      // 落点双环
      ctx.globalAlpha = 0.6 * kb;
      ctx.strokeStyle = '#e8f6f4';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(x, y, bl.r * (0.25 + 0.75 * age), 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 0.28 * kb;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(x, y, bl.r * (0.9 + 0.15 * age), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }
}

// ── P18-A3：鲸油喷筒 ────────────────────────────────────────────────
// 一句话规则：朝船头锥形喷油，把面朝的那片鱼浇上油并减速；油本身伤害很低，要火源才爆。
// 决策身份：先面朝鱼群铺油，再让灯/光束/进化炮去点；没火源就只是在拖慢鱼。
export class WhaleOil {
  constructor(ship) {
    this.ship = ship;
    this.level = 0;
    this.evolved = false;
    this.timer = 1.4;
    this.sprayT = 0;
    this.spray = null;
    this.phase = 0;
  }

  setLevel(lv) {
    this.level = lv;
    if (lv > 0 && this.timer > CONFIG.weapons.whaleoil.interval[Math.max(0, lv - 1)]) {
      this.timer = CONFIG.weapons.whaleoil.interval[lv - 1];
    }
  }

  update(dt, fishes, events) {
    this.phase += dt;
    if (this.sprayT > 0) this.sprayT = Math.max(0, this.sprayT - dt);
    if (this.level <= 0) return;
    const w = CONFIG.weapons.whaleoil;
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = w.interval[this.level - 1] * (this.ship.cdMul || 1);
    const lv = this.level - 1;
    const evo = CONFIG.evolution;
    const s = this.ship;
    const ang = s.angle;
    const range = w.range[lv] * (this.evolved ? evo.evoOilRange : 1) * (s.rangeMul || 1);
    const half = w.halfAngle[lv] * (this.evolved ? evo.evoOilArc : 1);
    const dmg = Math.round(w.damage[lv] * (this.evolved ? evo.evoOilDmg : 1) * (this.dmgMul || 1));
    const pid = s.playerId;
    events.push({
      type: 'oilSpray', x: s.x, y: s.y, angle: ang, range, half,
      evolved: this.evolved, dmg,
    });
    this.spray = { angle: ang, range, half, evolved: this.evolved };
    this.sprayT = 0.34;
    for (const f of fishes) {
      if (f.dead) continue;
      const dx = f.x - s.x, dy = f.y - s.y;
      const d = Math.hypot(dx, dy);
      if (d > range + f.radius) continue;
      let diff = Math.atan2(dy, dx) - ang;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      if (Math.abs(diff) > half + (f.radius / Math.max(1, d)) * 0.6) continue;
      applyStatus(f, 'oil', {
        events, playerId: pid, evolved: this.evolved,
        mods: s.statusMods, x: f.x, y: f.y,
      });
      f.slowT = Math.max(f.slowT || 0, 1.1);
      hurt(f, dmg, events, pid, 'oilspray');
    }
    // 船前铺油池：给火源一个看得见的目标（会与灯/光束/进化炮/深弹连锁）
    const pools = this.evolved ? evo.evoOilPools : 1;
    const r0 = w.slickR[lv] * (this.evolved ? 1.12 : 1);
    const t0 = w.slickTime[lv];
    for (let i = 0; i < pools; i++) {
      const dist = range * (i === 0 ? 0.54 : 0.84);
      const off = i === 0 ? 0 : (i % 2 ? 1 : -1) * half * 0.32;
      const px = s.x + Math.cos(ang + off) * dist;
      const py = s.y + Math.sin(ang + off) * dist;
      statusSystem.spawnOil(px, py, r0 * (i === 0 ? 1 : 0.78), t0 * (i === 0 ? 1 : 0.8), {
        playerId: pid,
      });
    }
  }

  render(ctx, cam) {
    if (this.sprayT <= 0 || !this.spray) return;
    const sp = this.spray;
    const k = Math.max(0, Math.min(1, this.sprayT / 0.34));
    const x = this.ship.x - cam.x, y = this.ship.y - cam.y;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(sp.angle);
    // 锥形油雾：深琥珀色扇面（与炮口硝烟/灯光区分开）；燃海鲸油为双喷口双扇面
    const g = ctx.createRadialGradient(0, 0, 12, 0, 0, sp.range);
    g.addColorStop(0, sp.evolved ? 'rgba(255,206,120,0.34)' : 'rgba(214,176,96,0.30)');
    g.addColorStop(0.55, 'rgba(36,28,16,0.20)');
    g.addColorStop(1, 'rgba(24,20,12,0)');
    ctx.globalAlpha = 0.85 * k;
    ctx.fillStyle = g;
    const cones = sp.evolved ? [-0.16, 0.16] : [0];
    for (const off of cones) {
      ctx.save();
      ctx.rotate(off);
      ctx.beginPath();
      ctx.moveTo(10, 0);
      ctx.arc(0, 0, sp.range * (sp.evolved ? 0.96 : 1), -sp.half * (sp.evolved ? 0.86 : 1), sp.half * (sp.evolved ? 0.86 : 1));
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    // 油流股：几条从喷口甩出的粗油线（进化后七股并带亮琥珀芯）
    ctx.lineCap = 'round';
    const streams = sp.evolved ? 3 : 2;
    for (let i = -streams; i <= streams; i++) {
      const a = (i / streams) * sp.half * 0.86;
      const len = sp.range * (0.62 + 0.28 * ((i + 3) % 3) / 2) * (0.72 + 0.28 * k);
      ctx.globalAlpha = 0.5 * k;
      ctx.strokeStyle = i % 2 ? '#e0b46a' : '#5a4a2c';
      ctx.lineWidth = 2.2 + (i === 0 ? 1 : 0);
      ctx.beginPath();
      ctx.moveTo(14, 0);
      ctx.quadraticCurveTo(Math.cos(a) * len * 0.55, Math.sin(a) * len * 0.4,
        Math.cos(a) * len, Math.sin(a) * len);
      ctx.stroke();
    }
    // 喷口一圈油珠
    ctx.globalAlpha = 0.7 * k;
    ctx.fillStyle = '#d8b06a';
    for (let i = 0; i < 5; i++) {
      const a = -sp.half * 0.7 + (i / 4) * sp.half * 1.4;
      const rr = 18 + (i % 2) * 8;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * rr, Math.sin(a) * rr, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

// ── P21-05：斩浪斧（近战/冲撞协同）──────────────────────────────────
// 一句话规则：船头横斧随航速蓄势，贴脸横扫；满势重斩触发碎冰，冲刺/撞角会追加回斩。
// 决策身份：停船蓄不起势、只护船头弧；把船开起来、贴着鱼群与冲刺节奏挥斧。
export class Cleaver {
  constructor(ship) {
    this.ship = ship;
    this.level = 0;
    this.evolved = false;
    this.timer = 0.9;
    this.momentum = 0.35;
    this.dashCd = 0;
    this.slashes = [];
    this.waves = [];
    this.phase = 0;
    this.dmgMul = 1;
  }

  setLevel(lv) {
    this.level = lv;
    if (lv > 0 && this.timer > CONFIG.weapons.cleaver.interval[Math.max(0, lv - 1)]) {
      this.timer = CONFIG.weapons.cleaver.interval[lv - 1];
    }
  }

  _range() {
    const w = CONFIG.weapons.cleaver;
    return w.range[this.level - 1] * (this.evolved ? CONFIG.evolution.evoCleaverRange : 1) * (this.ship.rangeMul || 1);
  }

  _frontFish(fishes, range, arc, allAround) {
    const s = this.ship;
    let best = null, bd = Infinity;
    for (const f of fishes) {
      if (f.dead) continue;
      const dx = f.x - s.x, dy = f.y - s.y;
      const d = Math.hypot(dx, dy);
      if (d > range + f.radius) continue;
      if (!allAround) {
        let diff = Math.atan2(dy, dx) - (s.angle || 0);
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        if (Math.abs(diff) > arc + (f.radius / Math.max(1, d)) * 0.6) continue;
      }
      if (d < bd) { bd = d; best = f; }
    }
    return best;
  }

  _slash(fishes, events, opts = {}) {
    const w = CONFIG.weapons.cleaver;
    const lv = this.level - 1;
    const evo = CONFIG.evolution;
    const s = this.ship;
    const heavy = opts.heavy !== undefined ? opts.heavy : this.momentum >= w.heavyAt;
    const evolved = this.evolved;
    const allAround = evolved && heavy;
    const range = this._range();
    const arc = allAround ? Math.PI : w.arc[lv];
    const base = w.damage[lv] * (evolved ? evo.evoCleaverDmg : 1) * (this.dmgMul || 1);
    const dmg = Math.round(base * (heavy ? w.heavyMul : 1) * (opts.mul || 1));
    const pid = s.playerId;
    const damp = s.statusMods || {};
    let hitCount = 0;
    for (const f of fishes) {
      if (f.dead) continue;
      const dx = f.x - s.x, dy = f.y - s.y;
      const d = Math.hypot(dx, dy);
      if (d > range + f.radius) continue;
      if (!allAround) {
        let diff = Math.atan2(dy, dx) - (s.angle || 0);
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        if (Math.abs(diff) > arc + (f.radius / Math.max(1, d)) * 0.6) continue;
      }
      hitCount++;
      // 满势重斩是重击：冻住的鱼会被直接劈碎（与寒潮/静滞协同）
      if (heavy) {
        applyStatus(f, 'impact', {
          events, playerId: pid, damage: dmg, evolved, mods: damp, fishes, x: f.x, y: f.y,
        });
      }
      // 撞角改装：重斩带起的浪把鱼打湿（接雷/冰），冲撞流有额外状态接口
      if (heavy && (s.ramLevel || 0) > 0) {
        applyStatus(f, 'wet', { stacks: 1, events, playerId: pid, mods: damp, x: f.x, y: f.y });
      }
      hurt(f, dmg, events, pid, 'cleaver');
      if (!f.dead) {
        f.slowT = Math.max(f.slowT || 0, 0.25);
        if (!f.knockImmune && d > 0.5) {
          const k = Math.min(1, w.knock / d) * 0.4;
          f.x += dx * k; f.y += dy * k;
        }
      }
    }
    if (hitCount > 0 || opts.force) {
      events.push({
        type: 'cleaverSlash', x: s.x, y: s.y, angle: s.angle || 0,
        range, arc, heavy, evolved, allAround, dash: !!opts.dash, count: hitCount,
      });
    }
    if (evolved && heavy) {
      const reach = evo.evoCleaverWaveRange * (s.rangeMul || 1);
      this.waves.push({
        x: s.x + Math.cos(s.angle || 0) * 18, y: s.y + Math.sin(s.angle || 0) * 18,
        angle: s.angle || 0, t: 0, dur: 0.34, range: reach,
        dmg: Math.round(dmg * evo.evoCleaverWave), hit: new Set(),
      });
      if (this.waves.length > 4) this.waves.splice(0, this.waves.length - 4);
    }
    if (this.slashes.length > 5) this.slashes.splice(0, this.slashes.length - 5);
    this.slashes.push({ t: 0, dur: 0.26, heavy, evolved, allAround, angle: s.angle || 0, range });
    if (heavy) this.momentum = 0.2;
    return hitCount;
  }

  update(dt, fishes, events) {
    this.phase += dt;
    this.dashCd = Math.max(0, this.dashCd - dt);
    this.timer -= dt;
    // 回澜波（进化重斩）：向前推进的月牙
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const wv = this.waves[i];
      wv.t += dt;
      const k = wv.t / wv.dur;
      if (k >= 1) { this.waves.splice(i, 1); continue; }
      const dist = wv.range * k;
      const cx = wv.x + Math.cos(wv.angle) * dist;
      const cy = wv.y + Math.sin(wv.angle) * dist;
      for (const f of fishes) {
        if (f.dead || wv.hit.has(f)) continue;
        if (Math.hypot(f.x - cx, f.y - cy) > 34 + f.radius) continue;
        wv.hit.add(f);
        hurt(f, wv.dmg, events, this.ship.playerId, 'cleaver');
        if (!f.dead) f.slowT = Math.max(f.slowT || 0, 0.3);
      }
    }
    for (let i = this.slashes.length - 1; i >= 0; i--) {
      this.slashes[i].t += dt;
      if (this.slashes[i].t >= this.slashes[i].dur) this.slashes.splice(i, 1);
    }
    if (this.level <= 0) return;
    const w = CONFIG.weapons.cleaver;
    const lv = this.level - 1;
    const s = this.ship;
    const spd = s.speedNorm || 0;
    const rate = w.chargeRate[lv];
    this.momentum = Math.min(1, this.momentum
      + dt * (spd > 0.42 ? rate : rate * 0.25)
      + ((s.ramming > 0 || s.dashT > 0) ? dt * 0.9 : 0));
    // 冲刺/撞角追加回斩：与突进冲角、冲刺动作、撞角船直接联动
    if (this.dashCd <= 0 && (s.ramming > 0 || s.dashT > 0)) {
      const heavyAll = this.evolved;
      if (this._frontFish(fishes, this._range(), w.arc[lv], heavyAll)) {
        this.dashCd = w.dashCd * (s.cdMul || 1);
        this.momentum = Math.min(1, this.momentum + 0.35);
        this._slash(fishes, events, { heavy: true, dash: true, mul: w.dashMul });
        return;
      }
    }
    if (this.timer > 0) return;
    this.timer = w.interval[lv] * (s.cdMul || 1);
    const heavy = this.momentum >= w.heavyAt;
    const allAround = this.evolved && heavy;
    if (!this._frontFish(fishes, this._range(), allAround ? Math.PI : w.arc[lv], allAround)) {
      this.timer = 0.18;
      return;
    }
    this._slash(fishes, events, { heavy });
  }

  render(ctx, cam) {
    if (this.level <= 0 && !this.slashes.length && !this.waves.length) return;
    const s = this.ship;
    const sx = s.x - cam.x, sy = s.y - cam.y;
    ctx.save();
    ctx.lineCap = 'round';
    // 船头蓄势弧：满势时亮金，提示下一斩是重击
    if (this.level > 0) {
      const heavy = this.momentum >= CONFIG.weapons.cleaver.heavyAt;
      const range = this._range();
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(s.angle || 0);
      ctx.globalAlpha = 0.18 + (heavy ? 0.34 : 0) + 0.10 * Math.sin(this.phase * 5);
      ctx.strokeStyle = heavy ? (this.evolved ? '#ffe2a8' : '#ffd98e') : '#cfe4dc';
      ctx.lineWidth = heavy ? 2.4 : 1.4;
      ctx.beginPath();
      const arc = CONFIG.weapons.cleaver.arc[this.level - 1];
      ctx.arc(0, 0, range * 0.82, -arc, arc);
      ctx.stroke();
      ctx.restore();
    }
    // 挥斩残影
    for (const sl of this.slashes) {
      const k = Math.max(0, 1 - sl.t / sl.dur);
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(sl.angle);
      ctx.globalAlpha = 0.72 * k;
      ctx.strokeStyle = sl.heavy ? '#ffe2a8' : '#e8f4ee';
      ctx.lineWidth = sl.heavy ? 5.0 : 3.2;
      ctx.beginPath();
      if (sl.allAround) ctx.arc(0, 0, sl.range * (0.86 + 0.14 * (1 - k)), 0, Math.PI * 2);
      else ctx.arc(0, 0, sl.range * (0.82 + 0.18 * (1 - k)), -0.95, 0.95);
      ctx.stroke();
      ctx.globalAlpha = 0.34 * k;
      ctx.strokeStyle = '#0a1a18';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      if (sl.allAround) ctx.arc(0, 0, sl.range * (0.93 + 0.07 * (1 - k)), 0, Math.PI * 2);
      else ctx.arc(0, 0, sl.range * (0.9 + 0.1 * (1 - k)), -0.86, 0.86);
      ctx.stroke();
      ctx.restore();
    }
    // 回澜波
    for (const wv of this.waves) {
      const k = Math.max(0, 1 - wv.t / wv.dur);
      const d = wv.range * (wv.t / wv.dur);
      const cx = wv.x + Math.cos(wv.angle) * d - cam.x;
      const cy = wv.y + Math.sin(wv.angle) * d - cam.y;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(wv.angle);
      ctx.globalAlpha = 0.8 * k;
      ctx.strokeStyle = '#ffe2a8';
      ctx.lineWidth = 3.6;
      ctx.beginPath();
      ctx.arc(0, 0, 30, -1.15, 1.15);
      ctx.stroke();
      ctx.strokeStyle = '#fff6de';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, 22, -0.95, 0.95);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }
}

// ── P21-05：缚潮索（区域控制/拖拽）──────────────────────────────────
// 一句话规则：甩索钩住最硬的鱼，把它拴在船侧拖着走；被拖的鱼撞上同伴会拖撞并打湿。
// 决策身份：选择拖谁、把谁拖进鱼群/油污/水雷；冲刺能把整条拖链甩开。
export class Tether {
  constructor(ship) {
    this.ship = ship;
    this.level = 0;
    this.evolved = false;
    this.timer = 1.3;
    this.links = [];
    this.phase = 0;
    this.dmgMul = 1;
    this._nextId = 0;
  }

  setLevel(lv) {
    this.level = lv;
    if (lv > 0 && this.timer > CONFIG.weapons.tether.interval[Math.max(0, lv - 1)]) {
      this.timer = CONFIG.weapons.tether.interval[lv - 1];
    }
  }

  _pickTargets(fishes) {
    const w = CONFIG.weapons.tether;
    const lv = this.level - 1;
    const s = this.ship;
    const range = w.range[lv] * (s.rangeMul || 1);
    const cand = [];
    for (const f of fishes) {
      if (f.dead) continue;
      if (this.links.some((l) => l.f === f)) continue;
      const d = Math.hypot(f.x - s.x, f.y - s.y);
      if (d > range) continue;
      let score = (f.maxHp || 10) * 1.4 - d * 0.1;
      if (f.elite) score += 140;
      if (f.kind === 'armored' || f.knockImmune) score += 70;
      cand.push({ f, score });
    }
    cand.sort((a, b) => b.score - a.score);
    let n = w.maxTargets[lv] + (this.evolved ? CONFIG.evolution.evoTetherTargets : 0) - this.links.length;
    n = Math.max(0, Math.min(n, cand.length));
    return cand.slice(0, n).map((x) => x.f);
  }

  update(dt, fishes, events) {
    this.phase += dt;
    for (let i = this.links.length - 1; i >= 0; i--) {
      const L = this.links[i];
      L.t -= dt;
      if (!L.f || L.f.dead || L.t <= 0) {
        if (L.f && !L.f.dead) events.push({ type: 'tetherSnap', x: L.f.x, y: L.f.y, evolved: this.evolved });
        this.links.splice(i, 1);
      }
    }
    if (this.level <= 0) return;
    const w = CONFIG.weapons.tether;
    const lv = this.level - 1;
    const s = this.ship;
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = w.interval[lv] * (s.cdMul || 1);
    const targets = this._pickTargets(fishes);
    if (!targets.length) { this.timer = 0.35; return; }
    for (const f of targets) {
      this.links.push({
        id: ++this._nextId, f, t: w.hold[lv], tick: 0,
        ang: (s.angle || 0) + (this.links.length % 2 ? 1 : -1) * 0.9,
      });
      events.push({ type: 'tetherBind', x: f.x, y: f.y, sx: s.x, sy: s.y, evolved: this.evolved });
    }
  }

  // 晚一拍执行：鱼群移动后再把被拴住的鱼拽回船侧，拖撞才真正扫得到鱼
  lateUpdate(dt, fishes, events) {
    for (const f of fishes) {
      if ((f._tetherSlamT || 0) > 0) f._tetherSlamT = Math.max(0, f._tetherSlamT - dt);
    }
    if (!this.links.length) return;
    const w = CONFIG.weapons.tether;
    const lv = this.level - 1;
    const evo = CONFIG.evolution;
    const s = this.ship;
    const pid = s.playerId;
    const damp = s.statusMods || {};
    const dash = (s.ramming > 0 || s.dashT > 0);
    for (let i = this.links.length - 1; i >= 0; i--) {
      const L = this.links[i];
      const f = L.f;
      if (!f || f.dead) { this.links.splice(i, 1); continue; }
      const n = Math.max(1, this.links.length);
      let ang;
      if (this.evolved) {
        L.ang += dt * 1.7 * (i % 2 ? 1 : -1);
        ang = L.ang;
      } else {
        ang = (s.angle || 0) + (i - (n - 1) / 2) * 0.72;
      }
      const rr = w.anchorR[lv] * (this.evolved ? evo.evoTetherOrbit : 1) + i * 14;
      const ax = s.x + Math.cos(ang) * rr;
      const ay = s.y + Math.sin(ang) * rr;
      const dx = ax - f.x, dy = ay - f.y;
      const dist = Math.hypot(dx, dy);
      const k = Math.min(1, dt * w.dragK);
      const nx = f.x + dx * k, ny = f.y + dy * k;
      // 拖撞：被拖的鱼扫过其他鱼时造成一次碰撞伤害并打湿
      const slamDmg = Math.round(w.slam[lv] * (this.evolved ? evo.evoTetherSlam : 1)
        * (dash ? 1.25 : 1) * (this.dmgMul || 1));
      const hitR = f.radius + 18;
      let slammed = 0;
      for (const o of fishes) {
        if (o === f || o.dead) continue;
        if ((o._tetherSlamT || 0) > 0) continue;
        if (Math.hypot(o.x - nx, o.y - ny) > hitR + o.radius) continue;
        o._tetherSlamT = w.slamCd;
        slammed++;
        if (slammed > 2) break;
        applyStatus(o, 'wet', { stacks: 1, events, playerId: pid, mods: damp, x: o.x, y: o.y });
        if (this.evolved || dash) {
          applyStatus(o, 'impact', {
            events, playerId: pid, damage: slamDmg, evolved: this.evolved,
            mods: damp, fishes, x: o.x, y: o.y,
          });
        }
        hurt(o, slamDmg, events, pid, 'tether');
        if (!o.dead && !o.knockImmune) {
          const od = Math.hypot(o.x - nx, o.y - ny) || 1;
          o.x += ((o.x - nx) / od) * w.knock;
          o.y += ((o.y - ny) / od) * w.knock;
        }
        events.push({ type: 'tetherSlam', x: o.x, y: o.y, evolved: this.evolved, dash });
      }
      f.x = nx; f.y = ny;
      f.slowT = Math.max(f.slowT || 0, 0.25);
      // 系留压制：被索子钉住的鱼这口气喘不上来，暂时无法扑船/冲刺（拖拽控制的核心价值）
      f.stunT = Math.max(f.stunT || 0, 0.25);
      L.tick -= dt;
      if (L.tick <= 0) {
        L.tick = w.tick;
        const dmg = Math.round(w.damage[lv] * (this.dmgMul || 1));
        applyStatus(f, 'wet', { stacks: 1, events, playerId: pid, mods: damp, x: f.x, y: f.y });
        hurt(f, dmg, events, pid, 'tether');
      }
      if (L.t > 0 && dist > w.range[lv] * 1.55) {
        events.push({ type: 'tetherSnap', x: f.x, y: f.y, evolved: this.evolved });
        this.links.splice(i, 1);
      }
    }
  }

  render(ctx, cam) {
    if (!this.links.length) return;
    const s = this.ship;
    const sx = s.x - cam.x, sy = s.y - cam.y;
    ctx.save();
    ctx.lineCap = 'round';
    for (const L of this.links) {
      const f = L.f;
      if (!f || f.dead) continue;
      const fx = f.x - cam.x, fy = f.y - cam.y;
      const mx = (sx + fx) / 2, my = (sy + fy) / 2;
      const nx = -(fy - sy), ny = (fx - sx);
      const len = Math.hypot(nx, ny) || 1;
      const sag = Math.min(14, len * 0.05) * (0.7 + 0.3 * Math.sin(this.phase * 4 + L.id));
      ctx.strokeStyle = this.evolved ? '#ffe2a8' : '#d8c8a0';
      ctx.lineWidth = this.evolved ? 2.4 : 1.8;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(mx + (nx / len) * sag, my + (ny / len) * sag, fx, fy);
      ctx.stroke();
      ctx.strokeStyle = '#0a1a18';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(mx + (nx / len) * sag, my + (ny / len) * sag, fx, fy);
      ctx.stroke();
      // 链环刻度 + 钩爪三齿
      const segs = Math.max(3, Math.round(len / 26));
      for (let i = 1; i < segs; i++) {
        const t = i / segs;
        const px = (1 - t) * (1 - t) * sx + 2 * (1 - t) * t * (mx + (nx / len) * sag) + t * t * fx;
        const py = (1 - t) * (1 - t) * sy + 2 * (1 - t) * t * (my + (ny / len) * sag) + t * t * fy;
        ctx.fillStyle = this.evolved ? '#fff0c8' : '#c8b890';
        ctx.beginPath();
        ctx.arc(px, py, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
      const ha = Math.atan2(sy - fy, sx - fx);
      ctx.save();
      ctx.translate(fx, fy);
      ctx.rotate(ha);
      ctx.strokeStyle = this.evolved ? '#ffe2a8' : '#e8d8b0';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(0, 0); ctx.lineTo(10, 0);
      ctx.moveTo(10, 0); ctx.lineTo(6, -5);
      ctx.moveTo(10, 0); ctx.lineTo(6, 5);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }
}

// ── P21-05：回潮刃（清群/连锁）──────────────────────────────────────
// 一句话规则：掷出回旋刃在鱼群间弹射并烙「潮印」；带印鱼死亡会潮爆并把印记传给邻近鱼。
// 决策身份：先让刃把印记铺进鱼群，再交给舷炮/深弹/燃烧去收割引爆；聚团越密连锁越凶。
export class Ricochet {
  constructor(ship) {
    this.ship = ship;
    this.level = 0;
    this.evolved = false;
    this.timer = 1.5;
    this.blades = [];
    this.bursts = [];
    this.phase = 0;
    this.dmgMul = 1;
    this._lastFishes = null;
  }

  setLevel(lv) {
    this.level = lv;
    if (lv > 0 && this.timer > CONFIG.weapons.ricochet.interval[Math.max(0, lv - 1)]) {
      this.timer = CONFIG.weapons.ricochet.interval[lv - 1];
    }
  }

  _mark(f, t, depth) {
    if (!f || f.dead) return;
    f.markT = Math.max(f.markT || 0, t);
    f.markDepth = Math.max(f.markDepth || 0, depth);
    f._markPid = this.ship.playerId;
  }

  _burst(f, fishes, events, depth) {
    const w = CONFIG.weapons.ricochet;
    if (depth > w.chainDepth) return;
    const lv = this.level - 1;
    const evo = CONFIG.evolution;
    const s = this.ship;
    const pid = s.playerId;
    const damp = s.statusMods || {};
    const wasWet = (f.wetT || 0) > 0;
    const wasBurn = (f.burnT || 0) > 0;
    const radius = w.burstRadius[lv] * (this.evolved ? evo.evoRicochetRadius : 1);
    const dmg = Math.round(w.burstDmg[lv] * (this.evolved ? evo.evoRicochetBurst : 1) * (this.dmgMul || 1));
    events.push({ type: 'markBurst', x: f.x, y: f.y, radius, evolved: this.evolved, depth });
    this.bursts.push({ x: f.x, y: f.y, r: radius, t: 0.34, max: 0.34, evolved: this.evolved });
    if (this.bursts.length > 8) this.bursts.splice(0, this.bursts.length - 8);
    for (const o of fishes) {
      if (o === f || o.dead) continue;
      if (Math.hypot(o.x - f.x, o.y - f.y) > radius + o.radius) continue;
      // 先传印再结算伤害：即使邻鱼被这次潮爆直接炸死，印记也已落下，下一拍继续连锁
      this._mark(o, w.markTime[lv], depth);
      if (wasWet) applyStatus(o, 'wet', { stacks: 1, events, playerId: pid, mods: damp, x: o.x, y: o.y });
      if (this.evolved) {
        applyStatus(o, 'burn', {
          events, playerId: pid, evolved: true, mods: damp, fishes, x: o.x, y: o.y,
        });
      }
      hurt(o, dmg, events, pid, 'ricochet');
    }
    // 被烧死的带印鱼会把潮爆当火种，点燃油池（与鲸油/灯笼/火相关）
    if (wasBurn || this.evolved) statusSystem.igniteAt(f.x, f.y, radius, { events, fishes, playerId: pid });
  }

  _sweepDead(fishes, events) {
    for (let pass = 0; pass < 4; pass++) {
      let n = 0;
      for (const f of fishes) {
        if (!f.dead || !((f.markT || 0) > 0) || f._markBurst) continue;
        f._markBurst = true;
        const depth = (f.markDepth || 0) + 1;
        f.markT = 0;
        this._burst(f, fishes, events, depth);
        n++;
      }
      if (!n) break;
    }
  }

  _nearest(fishes, x, y, range, exclude) {
    let best = null, bd = range * range;
    for (const f of fishes) {
      if (f.dead || f === exclude) continue;
      const d2 = (f.x - x) ** 2 + (f.y - y) ** 2;
      if (d2 < bd) { bd = d2; best = f; }
    }
    return best;
  }

  _nextTarget(fishes, hit, x, y, range) {
    let best = null, bd = range * range;
    for (const f of fishes) {
      if (f.dead || hit.has(f) || (f.markT || 0) > 0) continue;
      const d2 = (f.x - x) ** 2 + (f.y - y) ** 2;
      if (d2 < bd) { bd = d2; best = f; }
    }
    return best;
  }

  update(dt, fishes, events) {
    this.phase += dt;
    this._lastFishes = fishes;
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      this.bursts[i].t -= dt;
      if (this.bursts[i].t <= 0) this.bursts.splice(i, 1);
    }
    // 先结算上一帧遗留的带印死亡（燃烧/冻结等晚一拍来源）
    this._sweepDead(fishes, events);
    for (const f of fishes) {
      if (f.dead) continue;
      if ((f.markT || 0) > 0) {
        f.markT -= dt;
        if (f.markT <= 0) { f.markT = 0; f.markDepth = 0; }
      }
    }
    // 弹射刃
    for (let i = this.blades.length - 1; i >= 0; i--) {
      const b = this.blades[i];
      b.spin += dt * 18;
      if (b.returning) {
        const dx = this.ship.x - b.x, dy = this.ship.y - b.y;
        const d = Math.hypot(dx, dy);
        if (d < 26 || b.t > 1.8) { this.blades.splice(i, 1); continue; }
        const step = Math.min(d, b.speed * dt);
        b.x += (dx / d) * step; b.y += (dy / d) * step;
        b.t += dt;
        continue;
      }
      let tg = b.target;
      if (!tg || tg.dead) tg = this._nextTarget(fishes, b.hit, b.x, b.y, b.bounceRange);
      b.target = tg;
      if (!tg) { b.returning = true; b.t = 0; continue; }
      const dx = tg.x - b.x, dy = tg.y - b.y;
      const d = Math.hypot(dx, dy) || 1;
      const step = b.speed * dt;
      if (d > step) { b.x += (dx / d) * step; b.y += (dy / d) * step; continue; }
      b.x = tg.x; b.y = tg.y;
      b.hit.add(tg);
      this._mark(tg, b.markTime, 0);
      hurt(tg, b.dmg, events, b.pid, 'ricochet');
      events.push({
        type: 'ricochetHit', x: tg.x, y: tg.y, evolved: this.evolved,
        bounce: b.maxBounces - b.left, left: b.left,
      });
      b.left -= 1;
      if (b.left > 0) {
        const nxt = this._nextTarget(fishes, b.hit, tg.x, tg.y, b.bounceRange);
        if (nxt) { b.target = nxt; continue; }
      }
      b.returning = true; b.target = null; b.t = 0;
    }
    // 本帧弹射/其他武器击杀的带印鱼也要立刻引爆（否则鱼群更新会把死鱼移出表）
    this._sweepDead(fishes, events);
    if (this.level <= 0) return;
    const w = CONFIG.weapons.ricochet;
    const lv = this.level - 1;
    const evo = CONFIG.evolution;
    const s = this.ship;
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = w.interval[lv] * (s.cdMul || 1);
    const range = w.range[lv] * (s.rangeMul || 1);
    const first = this._nearest(fishes, s.x, s.y, range, null);
    if (!first) { this.timer = 0.3; return; }
    const n = this.evolved ? evo.evoRicochetCount : 1;
    const bounces = w.bounces[lv] + (this.evolved ? evo.evoRicochetBounce : 0);
    for (let k = 0; k < n; k++) {
      const tgt = k === 0 ? first : this._nearest(fishes, s.x, s.y, range, first);
      if (!tgt) continue;
      this.blades.push({
        x: s.x, y: s.y, target: tgt, hit: new Set(), left: bounces, maxBounces: bounces,
        t: 0, spin: k * 1.7, speed: w.speed[lv], range, bounceRange: w.bounceRange[lv],
        dmg: Math.round(w.damage[lv] * (this.dmgMul || 1)), markTime: w.markTime[lv],
        pid: s.playerId, returning: false,
      });
      events.push({ type: 'ricochetThrow', x: s.x, y: s.y, tx: tgt.x, ty: tgt.y, evolved: this.evolved });
      if (this.blades.length > 4) this.blades.splice(0, this.blades.length - 4);
    }
  }

  render(ctx, cam) {
    if (this.level <= 0 && !this.blades.length && !this.bursts.length) return;
    const s = this.ship;
    ctx.save();
    ctx.lineCap = 'round';
    // 潮印：带印鱼头顶一枚小月牙刻线（读得出"这条会炸"）
    const fishes = this._lastFishes || [];
    ctx.strokeStyle = this.evolved ? '#ffe2a8' : '#9fe8d8';
    ctx.lineWidth = 1.6;
    for (const f of fishes) {
      if (f.dead || !((f.markT || 0) > 0)) continue;
      const x = f.x - cam.x, y = f.y - cam.y - (f.radius || 10) - 8;
      ctx.globalAlpha = 0.55 + 0.35 * Math.min(1, f.markT);
      ctx.beginPath();
      ctx.arc(x, y, 4.2, -Math.PI * 0.8, Math.PI * 0.2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x, y - 5.5); ctx.lineTo(x, y - 8);
      ctx.stroke();
    }
    // 回旋刃
    for (const b of this.blades) {
      const bx = b.x - cam.x, by = b.y - cam.y;
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(b.spin);
      ctx.globalAlpha = 0.95;
      ctx.strokeStyle = '#0a1a18';
      ctx.lineWidth = 5.2;
      ctx.beginPath();
      ctx.arc(0, 0, 10, -0.7, 1.4);
      ctx.stroke();
      ctx.strokeStyle = this.evolved ? '#ffe2a8' : '#e8f4ee';
      ctx.lineWidth = 3.0;
      ctx.beginPath();
      ctx.arc(0, 0, 10, -0.7, 1.4);
      ctx.stroke();
      ctx.strokeStyle = this.evolved ? '#fff6de' : '#b8e4dc';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, 14, -0.4, 1.1);
      ctx.stroke();
      ctx.restore();
    }
    // 潮爆
    for (const bu of this.bursts) {
      const k = Math.max(0, bu.t / bu.max);
      const age = 1 - k;
      const x = bu.x - cam.x, y = bu.y - cam.y;
      ctx.globalAlpha = 0.7 * k;
      ctx.strokeStyle = bu.evolved ? '#ffe2a8' : '#9fe8d8';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(x, y, bu.r * (0.3 + 0.7 * age), 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 0.35 * k;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(x, y, bu.r * (0.55 + 0.45 * age), 0, Math.PI * 2);
      ctx.stroke();
      // 6 向潮纹
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + age * 1.6;
        const r0 = bu.r * 0.42, r1 = bu.r * (0.62 + 0.28 * age);
        ctx.beginPath();
        ctx.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0);
        ctx.lineTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1);
        ctx.stroke();
      }
    }
    ctx.restore();
  }
}
