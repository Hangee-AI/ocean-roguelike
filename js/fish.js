// 鱼群（§5.1 怪海是燃料：武器爽不爽取决于炸在什么上）
// 基础行为：游荡 → 近船冲撞；路线图 §3 补 5 种鱼（毒刺 / 河豚 / 电鳗 / 鮟鱇 / 鲱鱼）
// 精英词缀（6 种）：迅捷 / 硬壳 / 分裂 / 毒棘 / 雷躯 / 唤潮（按海域匹配，各带预警与反制）
import { CONFIG } from './config.js';
import { lrand } from './rng.js';
import { BIOME_FAUNA, KIND_LOOK, TIER_BUDGET, bodyRadiusOf } from './fauna.js';
import { FISH_BEHAVIOR, FISH_AI, fishDamageMul } from './content.js';
import { applyStatus } from './statuses.js';
import { ART, FISH_ART, WARN, hexA as artHexA, inkStroke, dangerDisc } from './artstyle.js';
import { enemyBullet } from './design/worldkit.js';
import {
  ENEMY_ROLES, NEW_ELITE_AFFIX_IDS, NEW_ELITE_AFFIXES, NEW_ELITE_AI,
  roleOfKind, roleDefOfKind,
} from './enemyRoles.js';
import {
  FORMATION_DEFS, FORMATION_TIMES, biomeComp, formationAt,
} from './enemyFormations.js';

// 新精英词缀并入运行时配置（不改 config.js 文件；game/hud 读取同一 CONFIG 对象，
// 因此既有精英提示/图鉴/击杀反馈自动识别新词缀）。
Object.assign(CONFIG.fish.affixes, NEW_ELITE_AFFIXES);

const TWO_PI = Math.PI * 2;
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

// 通用冲刺前摇：行为时长与预警 V 形水纹共用同一个值，避免"动作结束了预警还没画满"
const DASH_WINDUP = (FISH_AI.common && FISH_AI.common.dashWindup) || CONFIG.fish.dashWindup || 0.28;

// 鱼的暗边剪影缓存：低饱和海面里给敌人一圈薄暗边，避免整屏融成一块。
// 只缓存一次，之后每帧一次 drawImage，怪海下也不额外分配。
const _FISH_SIL = new WeakMap();
function _fishSilhouette(img, color = 'rgba(6,22,27,0.92)') {
  if (!img || (typeof img !== 'object' && typeof img !== 'function')) return null;
  let byColor = _FISH_SIL.get(img);
  if (!byColor) { byColor = new Map(); _FISH_SIL.set(img, byColor); }
  if (byColor.has(color)) return byColor.get(color);
  let c = null;
  const nw = img.naturalWidth || img.width, nh = img.naturalHeight || img.height;
  if (!nw || !nh) return null;
  try { if (globalThis.tt && tt.createCanvas) c = tt.createCanvas(); } catch (e) { /* ignore */ }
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

// P20-08：敌鱼木刻线描化（一次性把成品精灵压到 P20 六色令牌 + 45° 斜排线，缓存后每帧仍只 1 次 drawImage）
const _FISH_WOOD = new WeakMap();
const _P20_PAL = {
  ink: [6, 22, 27], tide: [18, 59, 59], wave: [74, 158, 147],
  brass: [217, 164, 65], bone: [240, 230, 210], cinnabar: [201, 75, 58],
};
function _woodcutFish(img) {
  if (!img || (typeof img !== 'object' && typeof img !== 'function')) return null;
  if (_FISH_WOOD.has(img)) return _FISH_WOOD.get(img);
  let out = img;
  try {
    const nw = img.naturalWidth || img.width, nh = img.naturalHeight || img.height;
    if (!nw || !nh) return img;
    let c = null;
    try { if (globalThis.tt && tt.createCanvas) c = tt.createCanvas(); } catch (e) { /* ignore */ }
    if (!c && typeof document !== 'undefined') c = document.createElement('canvas');
    if (!c) return img;
    c.width = nw; c.height = nh;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    const id = g.getImageData(0, 0, nw, nh);
    const d = id.data;
    for (let y = 0; y < nh; y++) {
      for (let x = 0; x < nw; x++) {
        const i = (y * nw + x) * 4;
        const a = d[i + 3];
        if (a < 8) continue;
        const r = d[i], gg = d[i + 1], b = d[i + 2];
        const lum = (0.2126 * r + 0.7152 * gg + 0.0722 * b) / 255;
        const LIGHT = [134, 196, 180];
        const GOLD = [240, 200, 120];
        let col;
        if (r > b * 1.22 && r > gg * 1.12) {
          // 暖红/橙鱼（河豚/鮟鱇/毒刺）→ 朱砂/灯金/骨白
          if (lum < 0.04) col = _P20_PAL.ink;
          else if (lum < 0.15) col = _P20_PAL.cinnabar;
          else if (lum < 0.36) col = _P20_PAL.brass;
          else if (lum < 0.62) col = GOLD;
          else col = _P20_PAL.bone;
        } else if (r > b * 1.04 && gg > b * 1.04) {
          // 黄褐鱼（铁甲/精英/梭鱼）→ 暗木/灯金/骨白
          if (lum < 0.04) col = _P20_PAL.ink;
          else if (lum < 0.15) col = [42, 66, 62];
          else if (lum < 0.40) col = _P20_PAL.brass;
          else if (lum < 0.66) col = GOLD;
          else col = _P20_PAL.bone;
        } else {
          // 青绿/蓝鱼（游鱼/电鳗/鲱鱼等）→ 潮青/浅潮青/骨白
          if (lum < 0.035) col = _P20_PAL.ink;
          else if (lum < 0.12) col = [26, 74, 70];
          else if (lum < 0.26) col = _P20_PAL.wave;
          else if (lum < 0.50) col = LIGHT;
          else if (lum < 0.72) col = _P20_PAL.bone;
          else col = [247, 238, 220];
        }
        // 45° 木刻排线：只在中间调加斜线，保证纹理但不吞掉轮廓
        if (lum > 0.18 && lum < 0.48 && ((x + y) % 7 === 0)) col = _P20_PAL.ink;
        // 保持原 alpha，但把半透明边沿抬成骨白描线更利落
        d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2];
      }
    }
    g.putImageData(id, 0, 0);
    out = c;
  } catch (e) { out = img; }
  _FISH_WOOD.set(img, out);
  return out;
}

export class FishSchool {
  constructor(map, seedRandom, tier = 'high', tideMult = null) {
    this.map = map;
    this.rand = seedRandom;
    this.fishes = [];
    this.artFish = true; // 成品精灵开关（?art 对照/回归时置 false 回到矢量）
    // P18-C1 命中白闪：默认 60ms（AC-HIT-05），受设置 标准/减弱/关闭 控制
    this.hitFlashOn = true;
    this.hitFlashDecay = 1 / 0.06;
    this._free = [];   // 死亡鱼对象池：怪海下每秒大量生成/销毁，复用可显著削 GC
    // 远程攻击与水面封锁区：由鱼群自己维护并在 render 里绘制（不改武器/特效层）
    this.projectiles = [];
    this.zones = [];
    this._atkBudget = 3;
    this._burstT = 14;
    // 海域怪群倾向：同一套鱼种，按地图 biome 调整刷新权重（不改单条鱼数值）
    this.biome = map && map.biome;
    this.fauna = BIOME_FAUNA[this.biome] || null;
    this.biomeProfile = biomeComp(this.biome);
    // P18-B5 潮汐档位：只在原权重上再乘一层构成倍率（不改单鱼数值/阶段解锁）
    this.tideMult = tideMult || null;
    // P21-06 编队 2.0：按海域/时间混入 4 种编队；记录本局实际构成，供回归与验收实录读取
    this._formT = 0;
    this._formIdx = 0;
    this._pendingFormationWaves = [];
    this.spawnStats = { kinds: {}, roles: {}, elites: {}, formations: [] };
    this.formationLog = this.spawnStats.formations;
    this.roleDefs = ENEMY_ROLES;
    // 手机性能档：控制同屏上限与光效层数；默认 high，由 game 按 renderTier 注入
    this.setTier(tier);
    for (let i = 0; i < CONFIG.fish.count; i++) {
      this.fishes.push(this._spawnAnywhere());
    }
  }

  setTier(tier) {
    this.tier = TIER_BUDGET[tier] ? tier : 'high';
    const B = TIER_BUDGET[this.tier];
    this._capMul = B.cap;
    this._burstMul = B.burst;
    this._fx = B.fx;   // 0=低（只留实体色块） 1=中 2=高
  }

  // 命中白闪开关（设置里的「命中闪白」关闭时不亮）
  _hitOn(f) {
    return this.hitFlashOn !== false && f.hitFlash > 0;
  }

  _spawnAnywhere() {
    const m = this.map;
    // 倾向危险区与中圈（资源区压力更高）
    const a = this.rand() * TWO_PI;
    const r = m.innerR * 0.6 + this.rand() * m.midR * 0.9;
    return this._makeFish(
      clamp(m.center.x + Math.cos(a) * r, 60, m.width - 60),
      clamp(m.center.y + Math.sin(a) * r, 60, m.height - 60)
    );
  }

  _spawnAtEdge(cam, viewW, viewH, stage = 0) {
    // 从屏幕外边缘刷新，保持场上密度
    const side = Math.floor(this.rand() * 4);
    const pad = CONFIG.fish.respawnEdge;
    let x, y;
    if (side === 0) { x = cam.x - pad; y = cam.y + this.rand() * viewH; }
    else if (side === 1) { x = cam.x + viewW + pad; y = cam.y + this.rand() * viewH; }
    else if (side === 2) { x = cam.x + this.rand() * viewW; y = cam.y - pad; }
    else { x = cam.x + this.rand() * viewW; y = cam.y + viewH + pad; }
    x = clamp(x, 40, this.map.width - 40);
    y = clamp(y, 40, this.map.height - 40);
    return this._makeFish(x, y, stage);
  }

  // 鲱鱼群爆发：整簇从同一侧刷入，形成包围压力（路线图 §3 群体行为）
  _spawnBurst(cam, viewW, viewH, stage) {
    const B = CONFIG.fish.burst;
    const n = Math.round((B.count[Math.min(stage, B.count.length - 1)] || 0) * (this._burstMul || 1));
    if (n <= 0) return;
    const side = Math.floor(this.rand() * 4);
    const pad = CONFIG.fish.respawnEdge + 40;
    let x, y;
    if (side === 0) { x = cam.x - pad; y = cam.y + this.rand() * viewH; }
    else if (side === 1) { x = cam.x + viewW + pad; y = cam.y + this.rand() * viewH; }
    else if (side === 2) { x = cam.x + this.rand() * viewW; y = cam.y - pad; }
    else { x = cam.x + this.rand() * viewW; y = cam.y + viewH + pad; }
    for (let i = 0; i < n; i++) {
      const px = clamp(x + (this.rand() - 0.5) * 150, 40, this.map.width - 40);
      const py = clamp(y + (this.rand() - 0.5) * 150, 40, this.map.height - 40);
      this.fishes.push(this._makeKind(px, py, 'herring', stage));
    }
  }

  _makeFish(x, y, stage = 0) {
    return this._makeKind(x, y, null, stage);
  }

  _makeKind(x, y, forceKind, stage, hpMul = 1, forceAffix = null) {
    const c = CONFIG.fish;
    const kinds = c.kinds || { common: { w: [1], radius: 1, hp: 1, speed: 1, dmg: 1 } };
    const ids = Object.keys(kinds);
    let kind = forceKind;
    if (!kind || !kinds[kind]) {
      let total = 0;
      const mult = this.fauna && this.fauna.mult;
      const boost = this.biomeProfile && this.biomeProfile.kindBoost;
      const ws = ids.map((id) => {
        // 先取阶段权重，再乘海域倾向、五图招牌配比与潮汐构成；原权重为 0 的鱼种保持为 0
        const base = kinds[id].w[Math.min(stage, kinds[id].w.length - 1)] || 0;
        const tideK = this.tideMult && this.tideMult[id] != null ? this.tideMult[id] : 1;
        const boostK = boost && boost[id] != null ? boost[id] : 1;
        const w = base * (mult && mult[id] != null ? mult[id] : 1) * boostK * tideK;
        total += w;
        return w;
      });
      let roll = this.rand() * total;
      kind = ids[0];
      for (let i = 0; i < ids.length; i++) {
        roll -= ws[i];
        if (roll <= 0) { kind = ids[i]; break; }
      }
    }
    const k = kinds[kind];
    let hp = c.hp * k.hp * hpMul;
    let speedK = k.speed;
    // 精英词缀：只挂在精英身上，按海域过滤（五图各至少 3 种），肉眼可辨（环色 + 行为）
    let affix = null;
    if (k.elite) {
      const forced = forceAffix && c.affixes[forceAffix]
        ? forceAffix
        : (this.affixOverride && c.affixes[this.affixOverride] ? this.affixOverride : null);
      if (forced) {
        affix = forced;
      } else if (this.rand() < c.eliteAffixChance) {
        const all = Object.keys(c.affixes);
        const list = all.filter((id) => {
          const A = c.affixes[id];
          return !A.biomes || !this.biome || A.biomes.includes(this.biome);
        });
        const pool = list.length ? list : all;
        affix = pool[Math.floor(this.rand() * pool.length)];
      }
      if (affix) {
        const A = c.affixes[affix];
        if (A.hp) hp *= A.hp;
        if (A.speed) speedK *= A.speed;
      }
    }
    // 复用死亡鱼对象（字段逐项重置，避免残留上一世的状态）
    const f = this._free.length ? this._free.pop() : {};
    f.x = x; f.y = y;
    f.vx = 0; f.vy = 0;
    f.angle = this.rand() * TWO_PI;
    f.wanderA = this.rand() * TWO_PI;
    f.orbitDir = this.rand() < 0.5 ? -1 : 1; // 绕船方向（一半顺时针一半逆时针）
    f.mode = 'approach';
    f.modeT = 0;
    f.kind = kind;
    f.radius = c.radius * k.radius * (0.9 + this.rand() * 0.2);
    f.hp = hp;
    f.maxHp = hp;
    f.speedK = speedK;
    f.dmgK = k.dmg;
    f.elite = !!k.elite;
    f.affix = affix;
    f.roleClass = roleOfKind(kind, affix);
    f.newElite = !!(k.elite && NEW_ELITE_AFFIXES[affix]);
    f.dead = false;
    f.hitFlash = 0;
    f.touchCd = 0;
    f.ramCd = 0;            // 撞角伤害独立冷却（不能顺带免疫撞船伤害）
    f.lanternT = 0;         // 被灯照到：接触伤害降低（灯船生存来源）
    f.scared = 0;           // 海怪号角惊散
    f.wobble = this.rand() * TWO_PI;
    // 只放大绘制：不同鱼种的体量差是“远看认种”的第一信号
    const look = KIND_LOOK[kind];
    f.scale = (0.85 + this.rand() * 0.3) * (look ? look.scale : 1);
    // 软碰撞体积半径：与当前绘制尺寸一致（鱼身半高），只用于敌鱼之间的分离，
    // 不改动 f.radius 的战斗判定，避免影响武器命中与撞船手感。
    f.bodyR = bodyRadiusOf(kind, f.radius, f.scale);
    f.variant = Math.floor(this.rand() * 3); // 个体差异（背鳍/体型微变，纯视觉）
    // 特殊行为状态
    f.orbitMul = kind === 'angler' ? 1.75 : kind === 'eel' ? 2.1 : kind === 'swift' ? 1.5 : kind === 'puffer' ? 1.05 : kind === 'herring' ? 0.88 : 1;
    f.dashMul = kind === 'eel' ? 1.35 : kind === 'herring' ? 1.12 : 1;
    f.puff = 0;
    f.exploded = false;
    f.fuseLock = 0;
    f.frozenT = 0;
    f.slowT = 0;
    // 状态协同字段：会随对象池复用，必须逐项清空
    f.wetT = 0; f.wetStacks = 0;
    f.burnT = 0; f.burnDps = 0; f.burnTick = 0;
    f.shockT = 0;
    f.chillT = 0; f.freezeMeter = 0; f.chillEvo = 0;
    f.oilT = 0;
    f._statusPid = null;
    f.lureT = this.rand() * 2;
    f.lureCharge = 0;
    f.pulse = 0;
    // 行为差异状态：顶盾 / 蓄电 / 直线冲锋 / 半血分裂
    f.brace = 0;
    f.braceCd = 1.2 + this.rand() * 1.6;
    f.zapCd = 1.4 + this.rand() * 1.8;
    f.zapCharge = 0;
    f.zapAng = 0;
    f.zapTx = 0;
    f.zapTy = 0;
    f.dashAng = 0;
    f.midSplit = false;
    f.knockImmune = affix === 'shell' || affix === 'bulwark' || kind === 'armored';
    f.zapFlash = 0;
    f.zapX = x;
    f.zapY = y;
    f.splitDone = false;
    f.fromNest = false;     // 母巢召唤标记不能带到下一条鱼
    // 新词缀（毒棘/雷躯/唤潮）的蓄力与冷却状态，必须随对象池逐条清空
    f.affixCd = affix ? (0.8 + this.rand() * 1.4) : 0;
    f.affixCharge = 0;
    f.affixFlash = 0;
    f.affixCount = 0;
    // ── 主动性 / 攻击编排状态（本轮新增）──
    f.role = 'chase';       // 追击角色：intercept 拦位 / flank 包抄 / chase 直追
    f.roleT = this.rand() * 1.2;
    f.slotA = this.rand() * TWO_PI;   // 鲱鱼个体固定围圈槽位
    f.press = 0;            // 铁甲正面顶：剩余时间
    f.pressCd = 1.5 + this.rand() * 1.8;
    f.inkCharge = 0;        // 鮟鱇墨汁前摇
    f.inkCd = 3 + this.rand() * 4;
    f.summonCharge = 0;     // 鮟鱇召唤前摇
    f.summonCd = 5 + this.rand() * 4;
    f.summoned = 0;
    // P18-B4 新敌人 / 新被动状态：全部逐项清空，避免对象池复用串状态
    f.rushT = 0; f.rushWindup = 0; f.rushCd = 1.6 + this.rand() * 2.2; f.rushAng = 0;
    f.siphonCharge = 0; f.siphonCd = 2.0 + this.rand() * 3.0; f.siphonTx = x; f.siphonTy = y;
    f.empowerCharge = 0; f.empowerCd = 2.4 + this.rand() * 3.4; f.empowerT = 0; f.empowerPulse = 0;
    f.stunT = 0; f.barnacleT = 0; f.barnacleCd = 0; f.barnacleAmp = 0;
    // P21-05 新武器状态：潮印（回潮刃）与拖撞冷却（缚潮索），必须随对象池复用清空
    f.markT = 0; f.markDepth = 0; f._markBurst = false; f._markPid = null; f._tetherSlamT = 0;
    f.tel = 0;              // 形体预警强度 0..1（由行为状态驱动，供渲染使用）
    // P21-06：新精英状态 / 编队站位 / 双人索敌记忆；全部逐项清空，避免对象池复用串状态
    f.targetPid = null;
    f.deathRewarded = false;
    f._hint = false;
    f.spawnTell = 0;
    f.formation = null;
    f.fromFormation = false;
    f.isFormationCore = false;
    f.guardLeader = null; f.guardAngle = 0; f.guardT = 0;
    f.tetherWarden = null;
    f.wardenLinks = 0;
    f.wardenCd = affix === 'warden' ? 1.0 + this.rand() * 1.4 : 0;
    f.wardenCharge = 0; f.wardenFlash = 0;
    f.bulwarkCd = affix === 'bulwark' ? 0.8 + this.rand() * 1.2 : 0;
    f.bulwarkCharge = 0; f.bulwarkExpose = 0; f.bulwarkAim = 0;
    f.reaverCd = affix === 'reaver' ? 1.0 + this.rand() * 1.3 : 0;
    f.reaverCharge = 0; f.reaverDash = 0; f.reaverExpose = 0; f.reaverAim = 0; f.reaverDashHit = false;
    // 本局敌群构成记录（验收/回归只读快照）
    if (!this.spawnStats) this.spawnStats = { kinds: {}, roles: {}, elites: {}, formations: [] };
    this.spawnStats.kinds[kind] = (this.spawnStats.kinds[kind] || 0) + 1;
    this.spawnStats.roles[f.roleClass] = (this.spawnStats.roles[f.roleClass] || 0) + 1;
    if (f.elite && affix) this.spawnStats.elites[affix] = (this.spawnStats.elites[affix] || 0) + 1;
    return f;
  }

  update(dt, ships, cam, viewW, viewH, events, params) {
    const c = CONFIG.fish;
    const p = params || { spawnRate: CONFIG.fish.count / 6, cap: CONFIG.fish.count, speedMul: 1, dmgMul: 1 };
    const stage = p.stage || 0;
    // 按压力曲线投放：spawnRate 条/秒，场上上限 cap（再乘性能档上限）
    const cap = Math.max(6, Math.round(p.cap * (this._capMul || 1)));
    let alive = 0;
    for (const f of this.fishes) if (!f.dead) alive++;
    this._acc = (this._acc || 0) + p.spawnRate * dt;
    while (this._acc >= 1 && alive < cap) {
      this._acc -= 1;
      const nf = this._spawnAtEdge(cam, viewW, viewH, stage);
      this.fishes.push(nf);
      // 精英出场提示：给一次入场标记（词缀可辨，玩家能提前决定打还是绕）
      if (nf.elite) {
        events.push({ type: 'eliteSpawn', x: nf.x, y: nf.y, affix: nf.affix || null, kind: 'elite' });
      }
      alive++;
    }
    if (alive >= cap) this._acc = Math.min(this._acc, 1);

    // 行为预算：先数本帧已经在"前摇/冲刺/蓄力"的主动攻击者，余下的名额才允许新的扑击。
    // 鱼群越多，越靠外围绕圈而不是全部挤到船舷（可读性 + 可躲性）。
    const BUD = FISH_AI.budget;
    let busy = 0;
    for (let i = 0; i < this.fishes.length; i++) {
      const f = this.fishes[i];
      if (f.dead) continue;
      if (f.mode === 'windup' || f.mode === 'dash' || f.zapCharge > 0
        || f.inkCharge > 0 || f.summonCharge > 0 || f.press > 0
        || f.rushWindup > 0 || f.rushT > 0 || f.siphonCharge > 0 || f.empowerCharge > 0
        || f.wardenCharge > 0 || f.bulwarkCharge > 0 || f.reaverCharge > 0 || f.reaverDash > 0) busy++;
    }
    const budget = Math.min(BUD.max, Math.round(BUD.base + stage * BUD.perStage));
    this._atkBudget = Math.max(0, budget - busy);
    // 攻击名额已满时，外围鱼主动拉开半圈，避免所有鱼挤在同一条船舷上
    this._crowded = busy >= budget;

    // 远程弹道与水面封锁区
    this._updateAttacks(dt, ships, events, p);

    // 鲱鱼群爆发（阶段 1 起）
    this._burstT -= dt;
    if (this._burstT <= 0) {
      this._burstT = CONFIG.fish.burst.every[Math.min(stage, 4)] || 24;
      if (stage >= 1 && alive < cap) this._spawnBurst(cam, viewW, viewH, stage);
    }

    // P21-06 编队 2.0：按海域/时间混入合围/交替/护航/冲锋+远程；受同屏上限约束
    this._updateFormations(dt, ships, events, stage, cap);

    for (let i = this.fishes.length - 1; i >= 0; i--) {
      const f = this.fishes[i];
      if (f.dead) {
        // 死亡处理：河豚爆开 / 分裂词缀
        if (f.kind === 'puffer' && !f.exploded) {
          this._pufferBoom(f, this._nearestShip(f, ships), events);
        }
        if (f.affix === 'splitter' && !f.splitDone && f.elite) {
          f.splitDone = true;
          for (let k = 0; k < CONFIG.fish.affixes.splitter.split; k++) {
            const a = this.rand() * TWO_PI, d = 24 + this.rand() * 18;
            this.fishes.push(this._makeKind(
              f.x + Math.cos(a) * d, f.y + Math.sin(a) * d, 'common', stage,
              CONFIG.fish.affixes.splitter.childHp
            ));
          }
        }
        if (f.newElite && !f.deathRewarded) {
          f.deathRewarded = true;
          this._onNewEliteDeath(f, ships, events);
        }
        this.fishes.splice(i, 1);
        if (this._free.length < 2048) this._free.push(f);
        continue;
      }

      f.hitFlash = Math.max(0, f.hitFlash - dt * (this.hitFlashDecay || 16.7));
      if (this.hitFlashOn === false) f.hitFlash = 0;
      f.touchCd = Math.max(0, f.touchCd - dt);
      f.ramCd = Math.max(0, (f.ramCd || 0) - dt);
      f.lanternT = Math.max(0, (f.lanternT || 0) - dt);
      f.scared = Math.max(0, f.scared - dt);
      f.slowT = Math.max(0, (f.slowT || 0) - dt);
      f.wobble += dt * 6;
      f.zapFlash = Math.max(0, f.zapFlash - dt * 4);
      f.pulse = Math.max(0, f.pulse - dt * 1.6);
      f.fuseLock = Math.max(0, (f.fuseLock || 0) - dt);
      f.brace = Math.max(0, (f.brace || 0) - dt);
      f.braceCd = Math.max(0, (f.braceCd || 0) - dt);
      f.zapCd = Math.max(0, (f.zapCd || 0) - dt);
      f.pressCd = Math.max(0, (f.pressCd || 0) - dt);
      f.press = Math.max(0, (f.press || 0) - dt);
      f.inkCd = Math.max(0, (f.inkCd || 0) - dt);
      f.summonCd = Math.max(0, (f.summonCd || 0) - dt);
      f.rushCd = Math.max(0, (f.rushCd || 0) - dt);
      f.siphonCd = Math.max(0, (f.siphonCd || 0) - dt);
      f.empowerCd = Math.max(0, (f.empowerCd || 0) - dt);
      f.empowerT = Math.max(0, (f.empowerT || 0) - dt);
      f.empowerPulse = Math.max(0, (f.empowerPulse || 0) - dt);
      f.stunT = Math.max(0, (f.stunT || 0) - dt);
      f.barnacleT = Math.max(0, (f.barnacleT || 0) - dt);
      f.barnacleCd = Math.max(0, (f.barnacleCd || 0) - dt);
      f.roleT = (f.roleT || 0) - dt;
      f.tel = Math.max(0, (f.tel || 0) - dt * 2.2);
      f.affixFlash = Math.max(0, (f.affixFlash || 0) - dt * 3);
      f.spawnTell = Math.max(0, (f.spawnTell || 0) - dt);
      f.guardT = Math.max(0, (f.guardT || 0) - dt);
      f.wardenCd = Math.max(0, (f.wardenCd || 0) - dt);
      f.wardenFlash = Math.max(0, (f.wardenFlash || 0) - dt * 3);
      f.bulwarkCd = Math.max(0, (f.bulwarkCd || 0) - dt);
      f.reaverCd = Math.max(0, (f.reaverCd || 0) - dt);
      // 静滞网（道具）：冻结期间完全停住，但照常吃伤害
      f.frozenT = Math.max(0, (f.frozenT || 0) - dt);
      if (f.frozenT > 0) {
        f.vx = 0;
        f.vy = 0;
        continue;
      }
      // 裂礁鱼撞礁僵直：停住露出破绽（僵直期受伤 +50%）
      if (f.stunT > 0) {
        f.vx = 0; f.vy = 0;
        f.rushT = 0; f.rushWindup = 0;
        continue;
      }

      // 每条鱼追击最近的存活船；海藻斗篷期间隐身船不在索敌列表（§8.1 反制信息）
      // 同屏双人：保留上一帧目标，除非另一艘明显更近（>25%），避免等距来回跳角色/丢仇恨。
      let ship = null, bestD2 = Infinity;
      for (const s of ships) {
        if (!s || s.wreck || s.cloaked) continue;
        const tx = s.x - f.x, ty = s.y - f.y;
        const td2 = tx * tx + ty * ty;
        if (td2 < bestD2) { bestD2 = td2; ship = s; }
      }
      if (f.targetPid != null && ship && ship.playerId !== f.targetPid) {
        for (const s of ships) {
          if (!s || s.playerId !== f.targetPid || s.wreck || s.cloaked) continue;
          const px = s.x - f.x, py = s.y - f.y;
          const pd2 = px * px + py * py;
          if (pd2 <= bestD2 * 1.25) { ship = s; bestD2 = pd2; }
          break;
        }
      }
      f.targetPid = ship ? ship.playerId : null;

      if (!ship) {
        this._wander(f, dt, p, c);
        f.x = clamp(f.x + f.vx * dt, 30, this.map.width - 30);
        f.y = clamp(f.y + f.vy * dt, 30, this.map.height - 30);
        this._avoidRocks(f);
        continue;
      }

      const dx = ship.x - f.x, dy = ship.y - f.y;
      const d2 = dx * dx + dy * dy;
      const d = Math.sqrt(d2) || 1;
      const aggro = d2 < c.aggroRange * c.aggroRange;

      // 声饵铃：范围内的鱼改扑声饵（丢下船、不攻击），给聚怪/脱身一个决策窗口
      const decoy = p && p.decoy && p.decoy.t > 0
        && (f.x - p.decoy.x) ** 2 + (f.y - p.decoy.y) ** 2 < p.decoy.radius ** 2 ? p.decoy : null;
      if (decoy) {
        const ddx = decoy.x - f.x, ddy = decoy.y - f.y;
        const dd = Math.hypot(ddx, ddy) || 1;
        const ta = Math.atan2(ddy, ddx);
        f.angle = lerpAngle(f.angle, ta, Math.min(1, dt * 4.5));
        const sp = c.chaseSpeed * 0.95 * p.speedMul * (f.speedK || 1) * (f.slowT > 0 ? 0.55 : 1);
        const go = dd > 28 ? 1 : 0.08;
        f.vx = Math.cos(f.angle) * sp * go;
        f.vy = Math.sin(f.angle) * sp * go;
        f.x = clamp(f.x + f.vx * dt, 30, this.map.width - 30);
        f.y = clamp(f.y + f.vy * dt, 30, this.map.height - 30);
        this._avoidRocks(f);
        continue;
      }

      // 灯鮟鱇：诱灯先蓄力（红圈收拢）再拉船——蓄力结束前冲出半径即可免拉/免伤
      if (f.kind === 'angler') {
        const lure = CONFIG.fish.kinds.angler.lure;
        f.lureT -= dt;
        if (f.lureCharge > 0) {
          f.lureCharge -= dt;
          f.pulse = clamp(1 - f.lureCharge / lure.charge, 0, 1);
          if (f.lureCharge <= 0) {
            f.lureT = lure.cd;
            f.pulse = 1;
            if (d < lure.radius && !(ship.invincible > 0)) {
              ship.vx += (dx / d) * lure.pull;
              ship.vy += (dy / d) * lure.pull;
              ship.hp -= lure.damage * CONFIG.ship.dmgTaken;
              events.push({ type: 'shipHit', x: ship.x, y: ship.y, sx: f.x, sy: f.y, damage: lure.damage, source: 'angler', playerId: ship.playerId });
            }
            events.push({ type: 'lurePulse', x: f.x, y: f.y, radius: lure.radius });
          }
        } else if (d < lure.range && f.lureT <= 0) {
          f.lureCharge = lure.charge;
        }
      }

      // 灯鮟鱇：慢慢逼近 + 墨汁抛射（落点墨区减速）+ 召唤幼鱼（有上限）
      if (f.kind === 'angler') {
        const A = FISH_AI.angler;
        const INK = A.ink;
        if (f.inkCharge > 0) {
          f.inkCharge -= dt;
          f.tel = Math.max(f.tel, 1 - f.inkCharge / INK.charge);
          if (f.inkCharge <= 0) {
            const lead = clamp(d / INK.speed, 0.15, 0.7);
            const ang = Math.atan2(ship.y + ship.vy * lead - f.y, ship.x + ship.vx * lead - f.x);
            this._spawnInk(f, ang, INK);
          }
        } else if (aggro && d > INK.minRange && d < INK.maxRange && f.inkCd <= 0
          && this._atkBudget > 0 && !(ship.cloaked)) {
          this._atkBudget--;
          f.inkCharge = INK.charge;
          f.inkCd = INK.cd;
        }
        const SM = A.summon;
        if (f.summonCharge > 0) {
          f.summonCharge -= dt;
          f.tel = Math.max(f.tel, 1 - f.summonCharge / SM.charge);
          if (f.summonCharge <= 0 && f.summoned < SM.max) {
            const n = Math.min(SM.count, SM.max - f.summoned);
            for (let k = 0; k < n; k++) {
              const a = this.rand() * TWO_PI, dd = 34 + this.rand() * 26;
              const nf = this._makeKind(f.x + Math.cos(a) * dd, f.y + Math.sin(a) * dd, 'common', stage);
              nf.roleT = 0;
              this.fishes.push(nf);
            }
            f.summoned += n;
            f.summonCd = SM.cd;
            events.push({ type: 'lurePulse', x: f.x, y: f.y, radius: 46 });
          }
        } else if (aggro && d < SM.range && f.summonCd <= 0 && f.summoned < SM.max
          && f.inkCharge <= 0 && alive < cap + 4 && this._atkBudget > 0) {
          this._atkBudget--;
          f.summonCharge = SM.charge;
        }
      }

      // 爆裂河豚：靠近后鼓胀引信，炸开范围伤害
      if (f.kind === 'puffer' && !f.exploded) {
        const P = CONFIG.fish.kinds.puffer.puff;
        if (f.fuseLock > 0) {
          // 鲸歌吹过：引信停摆，河豚暂时不会爆（专属反制）
          f.puff = Math.max(0, f.puff - dt * 1.6);
        } else if (d < P.range && (f.puff > 0 || this._atkBudget > 0)) {
          if (f.puff <= 0) this._atkBudget--;
          f.puff = Math.min(1, f.puff + dt / P.fuse);
          if (f.puff >= 1) {
            this._pufferBoom(f, ship, events);
            f.dead = true;
            f.hp = 0;
            continue;
          }
        } else {
          f.puff = Math.max(0, f.puff - dt * 0.8);
        }
      }

      // ── 行为差异：不换外观，改"怎么打到你" ──
      const B = FISH_BEHAVIOR;

      // ── P18-B4 三类新敌人：各自独立行为与可反制窗口 ──
      // 裂礁鱼（压迫）：前摇后沿锁定直线冲撞；撞礁/撞边僵直 1.6s 并易伤
      if (f.kind === 'rammer') {
        const R = FISH_AI.rammer;
        if (f.rushWindup > 0) {
          f.rushWindup -= dt;
          f.tel = Math.max(f.tel, 0.35 + 0.65 * (1 - f.rushWindup / R.windup));
          if (f.rushWindup <= 0) {
            f.rushT = R.time;
            f.tel = 0.8;
            events.push({ type: 'rammerRush', x: f.x, y: f.y, ang: f.rushAng, playerId: ship.playerId });
          }
        } else if (f.rushT > 0) {
          f.rushT -= dt;
          f.tel = Math.max(f.tel, 0.5);
          if (this._rammerHitObstacle(f)) {
            f.rushT = 0;
            f.stunT = R.stun;
            f.rushCd = R.cd;
            f.tel = 0;
            events.push({ type: 'rammerCrash', x: f.x, y: f.y, playerId: ship.playerId });
          } else if (f.rushT <= 0) {
            f.rushCd = R.cd;
            f.mode = 'orbit';
            f.modeT = 1.4;
          }
        } else if (aggro && d < R.range && f.rushCd <= 0 && this._atkBudget > 0) {
          this._atkBudget--;
          f.rushWindup = R.windup;
          f.rushAng = Math.atan2(ship.y + ship.vy * 0.25 - f.y, ship.x + ship.vx * 0.25 - f.x);
          f.rushCd = R.cd;
        }
      } else if (f.kind === 'siphon') {
        // 潮喷贝（区域封控）：停下来锁落点蓄力，出逆流封控区（减速 + 外推，不掉血）
        const S = FISH_AI.siphon;
        if (f.siphonCharge > 0) {
          f.siphonCharge -= dt;
          f.tel = Math.max(f.tel, 0.35 + 0.65 * (1 - f.siphonCharge / S.charge));
          if (f.siphonCharge <= 0) {
            this.zones.push({
              type: 'press', x: f.siphonTx, y: f.siphonTy, r: S.radius,
              t: S.zoneTime, max: S.zoneTime, drag: S.drag, push: S.push,
            });
            events.push({ type: 'siphonZone', x: f.siphonTx, y: f.siphonTy, radius: S.radius, playerId: ship.playerId });
            f.siphonCd = S.cd;
          }
        } else if (aggro && d < S.range && f.siphonCd <= 0 && this._atkBudget > 0) {
          this._atkBudget--;
          f.siphonCharge = S.charge;
          f.siphonTx = clamp(ship.x + (ship.vx || 0) * 0.35, 40, this.map.width - 40);
          f.siphonTy = clamp(ship.y + (ship.vy || 0) * 0.35, 40, this.map.height - 40);
        }
      } else if (f.kind === 'herald') {
        // 鸣潮鱼（支援）：蓄力后给周围鱼清状态、回血并短暂加速；杀它/打断它即可拆支援
        const H = FISH_AI.herald;
        if (f.empowerCharge > 0) {
          f.empowerCharge -= dt;
          f.tel = Math.max(f.tel, 0.35 + 0.65 * (1 - f.empowerCharge / H.charge));
          if (f.empowerCharge <= 0) {
            let n = 0;
            for (const o of this.fishes) {
              if (o === f || o.dead) continue;
              const rr = H.pulseRadius + (o.radius || 0);
              if ((o.x - f.x) ** 2 + (o.y - f.y) ** 2 > rr * rr) continue;
              o.empowerT = Math.max(o.empowerT || 0, H.buffTime);
              o.burnT = 0; o.burnDps = 0; o.burnTick = 0;
              o.slowT = 0; o.frozenT = 0; o.chillT = 0; o.freezeMeter = 0; o.oilT = 0;
              if (o.hp > 0 && o.hp < o.maxHp) o.hp = Math.min(o.maxHp, o.hp + o.maxHp * H.heal);
              n++;
            }
            f.empowerPulse = 0.6;
            f.empowerCd = H.cd;
            events.push({ type: 'heraldPulse', x: f.x, y: f.y, radius: H.pulseRadius, count: n, playerId: ship.playerId });
          }
        } else if (aggro && d < H.far && f.empowerCd <= 0 && this._atkBudget > 0) {
          let allies = 0;
          for (const o of this.fishes) {
            if (o === f || o.dead) continue;
            if ((o.x - f.x) ** 2 + (o.y - f.y) ** 2 <= H.pulseRadius * H.pulseRadius) {
              allies++;
              if (allies >= H.minAllies) break;
            }
          }
          if (allies >= H.minAllies) {
            this._atkBudget--;
            f.empowerCharge = H.charge;
          }
        }
      }

      // 电鳗：中距停下蓄电 → 抛射带电水弹（可躲；贴脸仍会接触电击）
      if (f.kind === 'eel') {
        const E = B.eel;
        const EB = FISH_AI.eel;
        if (f.zapCharge > 0) {
          f.zapCharge -= dt;
          f.pulse = clamp(1 - f.zapCharge / E.charge, 0, 1);
          f.tel = Math.max(f.tel, 1 - f.zapCharge / E.charge);
          if (f.zapCharge <= 0) {
            // 前摇完成：朝锁定的方向抛出一颗水弹（不再是一整条必中的直线）
            this._spawnBolt(f, f.zapAng, EB, events);
            f.zapFlash = 0.6;
          }
        } else if (aggro && d < E.range && d > E.minRange && f.zapCd <= 0
          && !(ship.cloaked) && this._atkBudget > 0) {
          this._atkBudget--;
          f.zapCharge = E.charge;
          f.zapCd = E.cd;
          const sp = EB.boltSpeed;
          const lead = clamp(d / sp, 0.12, 0.55);
          f.zapAng = Math.atan2(ship.y + ship.vy * lead - f.y, ship.x + ship.vx * lead - f.x);
          f.zapTx = ship.x;
          f.zapTy = ship.y;
        }
      }

      // 铁甲鱼：正面顶——先对正船头，再短促前顶；顶完进入顶盾窗口
      if (f.kind === 'armored' && aggro) {
        const PR = FISH_AI.armored;
        if (f.press <= 0 && f.pressCd <= 0 && d < PR.alignRange && f.brace <= 0 && this._atkBudget > 0) {
          this._atkBudget--;
          f.press = PR.pressTime;
          f.pressCd = PR.pressCd;
          f.tel = 1;
        }
      }

      // 铁甲鱼 / 硬壳精英：缓慢顶上来，周期"顶盾"停住减伤（等盾落再打）
      if ((f.kind === 'armored' || (f.kind === 'elite' && f.affix === 'shell')) && aggro) {
        const A = B.armored;
        const EL = B.elite;
        const range = f.kind === 'armored' ? A.braceRange : 320;
        const cd = f.kind === 'armored' ? A.braceCd : EL.shellBraceCd;
        const dur = f.kind === 'armored' ? A.braceTime : A.braceTime * 1.1;
        if (f.brace <= 0 && f.braceCd <= 0 && d < range) {
          f.brace = dur;
          f.braceCd = cd;
          events.push({ type: 'armorBrace', x: f.x, y: f.y, kind: f.kind, affix: f.affix || null });
        }
      }

      // 分裂精英：半血先裂一次（不用等死亡，"分裂"在战斗中就发生）
      if (f.kind === 'elite' && f.affix === 'splitter' && !f.midSplit
        && f.hp > 0 && f.hp <= f.maxHp * B.elite.splitAtHp) {
        f.midSplit = true;
        for (let k = 0; k < B.elite.splitChildren; k++) {
          const a = this.rand() * TWO_PI, dd = 26 + this.rand() * 16;
          this.fishes.push(this._makeKind(
            f.x + Math.cos(a) * dd, f.y + Math.sin(a) * dd, 'common', stage,
            CONFIG.fish.affixes.splitter.childHp
          ));
        }
        events.push({ type: 'eliteSplit', x: f.x, y: f.y, affix: 'splitter' });
      }

      // ── 新精英词缀（P18-B3）：蓄力/预警 → 结算，全部可反制 ──
      if (f.kind === 'elite' && f.affix) {
        const EB = B.elite;
        f.affixCd = Math.max(0, (f.affixCd || 0) - dt);
        if (f.affix === 'venom') {
          // 毒棘：贴身毒环内周期挂毒（离开圈即安全，修理包可解）
          if (d < EB.venomRadius + ship.radius * 0.4 && f.affixCd <= 0 && !(ship.invincible > 0)) {
            ship.poison = Math.max(ship.poison || 0, EB.venomTime);
            ship.poisonDps = Math.max(ship.poisonDps || 0, EB.venomDps);
            f.affixCd = EB.venomCd;
            f.affixFlash = 1;
            events.push({ type: 'poison', x: ship.x, y: ship.y, playerId: ship.playerId, source: 'elite', affix: 'venom' });
          }
        } else if (f.affix === 'static') {
          // 雷躯：1.05 秒蓄电后放电，预警黄圈内命中并电麻
          if (f.affixCharge > 0) {
            f.affixCharge -= dt;
            f.tel = Math.max(f.tel, 1 - f.affixCharge / EB.staticCharge);
            if (f.affixCharge <= 0) {
              f.affixCharge = 0;
              f.affixCd = EB.staticCd;
              f.affixFlash = 1;
              events.push({ type: 'eelZap', x: f.x, y: f.y, x2: ship.x, y2: ship.y });
              events.push({ type: 'eliteTell', x: f.x, y: f.y, radius: EB.staticRadius, color: '#ffe066', release: true });
              if (d < EB.staticRadius + ship.radius * 0.6 && !(ship.invincible > 0)) {
                const dmg = EB.staticDamage * (p.dmgMul || 1);
                ship.hp -= dmg * CONFIG.ship.dmgTaken;
                ship.shock = Math.max(ship.shock || 0, EB.staticShock);
                events.push({
                  type: 'shipHit', x: ship.x, y: ship.y, sx: f.x, sy: f.y,
                  damage: Math.round(dmg), source: 'elite', kind: 'elite',
                  eliteAffix: 'static', playerId: ship.playerId,
                });
              }
            }
          } else if (d < EB.staticRange && f.affixCd <= 0 && !(ship.invincible > 0)) {
            f.affixCharge = EB.staticCharge;
            f.affixCd = EB.staticCd + EB.staticCharge;
            events.push({
              type: 'eliteTell', x: f.x, y: f.y, radius: EB.staticRadius,
              color: '#ffe066', move: 'static', charge: EB.staticCharge,
            });
          }
        } else if (f.affix === 'tidecaller') {
          // 唤潮：0.95 秒蓄召后吐 2 条小鱼（先打本体或范围清场可反制）
          if (f.affixCharge > 0) {
            f.affixCharge -= dt;
            f.tel = Math.max(f.tel, 1 - f.affixCharge / EB.tideSummonCharge);
            if (f.affixCharge <= 0) {
              f.affixCharge = 0;
              f.affixCd = EB.tideSummonCd;
              f.affixFlash = 1;
              const n = Math.min(EB.tideSummonCount, EB.tideSummonMax - (f.affixCount || 0));
              for (let k = 0; k < n; k++) {
                const a = this.rand() * TWO_PI, dd = 32 + this.rand() * 20;
                const nf = this._makeKind(f.x + Math.cos(a) * dd, f.y + Math.sin(a) * dd, 'herring', stage);
                nf.roleT = 0;
                this.fishes.push(nf);
              }
              f.affixCount = (f.affixCount || 0) + n;
              events.push({ type: 'eliteSplit', x: f.x, y: f.y, affix: 'tidecaller', radius: 60, color: '#8fd8ff' });
            }
          } else if (d < EB.tideSummonRange && f.affixCd <= 0
            && (f.affixCount || 0) < EB.tideSummonMax && !(ship.invincible > 0)) {
            f.affixCharge = EB.tideSummonCharge;
            f.affixCd = EB.tideSummonCd + EB.tideSummonCharge;
            events.push({
              type: 'eliteTell', x: f.x, y: f.y, radius: 70,
              color: '#8fd8ff', move: 'tidecaller', charge: EB.tideSummonCharge,
            });
          }
        }
      }

      // ── P21-06 三个新精英变体：读招/弱点/站位都来自行为，不做数值换皮 ──
      if (f.newElite) {
        if (f.affix === 'warden') {
          const AI = NEW_ELITE_AI.warden;
          if (f.wardenCharge > 0) {
            f.wardenCharge -= dt;
            f.tel = Math.max(f.tel, 0.35 + 0.65 * (1 - f.wardenCharge / AI.pulseCharge));
            if (f.wardenCharge <= 0) {
              f.wardenCharge = 0;
              f.wardenFlash = 1;
              f.wardenCd = AI.pulseCd;
              let n = 0;
              for (const o of this.fishes) {
                if (o === f || o.dead || o.kind === 'elite') continue;
                const rr = AI.pulseRadius + (o.radius || 0);
                if ((o.x - f.x) ** 2 + (o.y - f.y) ** 2 > rr * rr) continue;
                o.tetherWarden = f;
                o.guardLeader = f;
                o.guardAngle = Math.atan2(o.y - f.y, o.x - f.x);
                o.guardT = AI.guardTime;
                o.empowerT = Math.max(o.empowerT || 0, AI.guardTime);
                n++;
                if (n >= AI.maxLinks) break;
              }
              f.wardenLinks = n;
              events.push({ type: 'eliteSplit', x: f.x, y: f.y, affix: 'warden', radius: AI.pulseRadius, color: '#ffe08a' });
              events.push({ type: 'banner', text: `令旗官立旗 · ${n} 条鱼回防加速（先斩旗）`, color: '#ffe08a' });
            }
          } else if (aggro && f.wardenCd <= 0) {
            f.wardenCharge = AI.pulseCharge;
            f.wardenCd = AI.pulseCd + AI.pulseCharge;
            events.push({
              type: 'eliteTell', x: f.x, y: f.y, radius: AI.pulseRadius,
              color: '#ffe08a', move: 'warden', charge: AI.pulseCharge,
            });
            if (!f._hint) {
              f._hint = true;
              events.push({ type: 'banner', text: NEW_ELITE_AFFIXES.warden.tip, color: '#ffe08a', long: true });
            }
          }
        } else if (f.affix === 'bulwark') {
          const AI = NEW_ELITE_AI.bulwark;
          if (f.bulwarkExpose > 0) f.bulwarkExpose = Math.max(0, f.bulwarkExpose - dt);
          if (f.bulwarkCharge > 0) {
            f.bulwarkCharge -= dt;
            f.tel = Math.max(f.tel, 0.35 + 0.65 * (1 - f.bulwarkCharge / AI.charge));
            if (f.bulwarkCharge <= 0) {
              f.bulwarkCharge = 0;
              f.bulwarkExpose = AI.exposeTime;
              f.bulwarkCd = AI.cd;
              const ang = Math.atan2(ship.y - f.y, ship.x - f.x);
              const dist = Math.hypot(ship.x - f.x, ship.y - f.y);
              events.push({
                type: 'pufferBoom', x: f.x + Math.cos(f.bulwarkAim) * AI.coneRange * 0.55,
                y: f.y + Math.sin(f.bulwarkAim) * AI.coneRange * 0.55, radius: AI.coneRange * 0.62,
              });
              if (dist < AI.coneRange + ship.radius
                && Math.abs(angDiff(ang, f.bulwarkAim)) <= AI.coneHalf
                && !(ship.invincible > 0)) {
                const dmg = AI.damage * (p.dmgMul || 1);
                ship.hp -= dmg * CONFIG.ship.dmgTaken;
                ship.vx += Math.cos(f.bulwarkAim) * AI.knock;
                ship.vy += Math.sin(f.bulwarkAim) * AI.knock;
                events.push({
                  type: 'shipHit', x: ship.x, y: ship.y, sx: f.x, sy: f.y,
                  damage: Math.round(dmg), source: 'elite', kind: 'elite', eliteAffix: 'bulwark',
                  playerId: ship.playerId,
                });
              }
            }
          } else if (aggro && f.bulwarkCd <= 0 && d < AI.range && d > AI.minRange) {
            f.bulwarkCharge = AI.charge;
            f.bulwarkAim = Math.atan2(dy, dx);
            f.bulwarkCd = AI.cd + AI.charge;
            events.push({
              type: 'eliteTell', x: f.x, y: f.y, radius: AI.coneRange,
              color: '#9ad8ff', move: 'bulwark', charge: AI.charge,
            });
            if (!f._hint) {
              f._hint = true;
              events.push({ type: 'banner', text: NEW_ELITE_AFFIXES.bulwark.tip, color: '#9ad8ff', long: true });
            }
          }
        } else if (f.affix === 'reaver') {
          const AI = NEW_ELITE_AI.reaver;
          if (f.reaverExpose > 0) f.reaverExpose = Math.max(0, f.reaverExpose - dt);
          if (f.reaverCharge > 0) {
            f.reaverCharge -= dt;
            f.tel = Math.max(f.tel, 0.35 + 0.65 * (1 - f.reaverCharge / AI.charge));
            if (f.reaverCharge <= 0) {
              f.reaverCharge = 0;
              f.reaverDash = AI.dashTime;
              f.reaverDashHit = false;
              events.push({
                type: 'eliteTell', x: f.x, y: f.y, radius: AI.dashLen,
                color: '#ff9a8a', move: 'reaver', release: true,
              });
            }
          } else if (f.reaverDash > 0) {
            f.reaverDash -= dt;
            f.tel = Math.max(f.tel, 0.5);
            if (!f.reaverDashHit && d < 56 + ship.radius) {
              f.reaverDashHit = true;
              if (!(ship.invincible > 0)) {
                const dmg = AI.damage * AI.hitMul * (p.dmgMul || 1);
                ship.hp -= dmg * CONFIG.ship.dmgTaken;
                ship.vx += Math.cos(f.reaverAim) * 110;
                ship.vy += Math.sin(f.reaverAim) * 110;
                events.push({
                  type: 'shipHit', x: ship.x, y: ship.y, sx: f.x, sy: f.y,
                  damage: Math.round(dmg), source: 'elite', kind: 'elite', eliteAffix: 'reaver',
                  playerId: ship.playerId,
                });
              }
            }
            if (f.reaverDash <= 0) {
              f.reaverDash = 0;
              f.reaverExpose = AI.exposeTime;
              f.reaverCd = AI.cd;
            }
          } else if (aggro && f.reaverCd <= 0 && d < AI.dashLen && d > 150) {
            f.reaverCharge = AI.charge;
            f.reaverAim = Math.atan2(ship.y + (ship.vy || 0) * 0.22 - f.y, ship.x + (ship.vx || 0) * 0.22 - f.x);
            f.reaverCd = AI.cd + AI.charge + AI.dashTime;
            events.push({
              type: 'eliteTell', x: f.x, y: f.y, radius: AI.dashLen,
              color: '#ff9a8a', move: 'reaver', charge: AI.charge,
            });
            if (!f._hint) {
              f._hint = true;
              events.push({ type: 'banner', text: NEW_ELITE_AFFIXES.reaver.tip, color: '#ff9a8a', long: true });
            }
          }
        }
      }

      if (f.scared > 0) {
        // 海怪号角：受惊逃散，不再贴船冲撞
        const fleeA = Math.atan2(-dy, -dx);
        f.angle = lerpAngle(f.angle, fleeA, Math.min(1, dt * 5));
        const sp = c.chaseSpeed * 1.7 * p.speedMul * (f.speedK || 1) * (f.slowT > 0 ? 0.55 : 1);
        f.vx = Math.cos(f.angle) * sp;
        f.vy = Math.sin(f.angle) * sp;
      } else if (aggro) {
        // 状态机：接近 → 绕船盘旋（横穿两侧炮线）→ 短冲刺撞船 → 回到盘旋
        const orbitR = c.orbitRadius * (f.orbitMul || 1);
        const SB = FISH_BEHAVIOR.swift;
        const isSwift = f.kind === 'swift';
        // 通用冲刺前摇统一走 content.js（手册 §1.5：0.35–1.0s），config 的定稿值只作兜底
        const GW = DASH_WINDUP;
        let aimX = ship.x, aimY = ship.y;
        const customAI = f.kind === 'rammer' || f.kind === 'siphon' || f.kind === 'herald' || f.newElite;
        // 主动性角色：每隔约 1 秒换一次（拦位 / 包抄 / 直追），鱼群不会排成一条线
        if (!customAI) {
        if (f.kind === 'common' || f.kind === 'poison') {
          const CA = FISH_AI.common;
          if (f.roleT <= 0) {
            f.roleT = CA.roleTime[0] + this.rand() * (CA.roleTime[1] - CA.roleTime[0]);
            const r = this.rand();
            f.role = r < CA.intercept ? 'intercept' : r < CA.intercept + CA.flank ? 'flank' : 'chase';
          }
        }
        // 目标点：拦位 = 玩家前方路径；包抄 = 侧翼；鲱鱼 = 个体固定环位
        if (f.kind === 'common' || f.kind === 'poison') {
          const CA = FISH_AI.common;
          const ha = Math.atan2(ship.vy, ship.vx) || ship.angle;
          if (f.role === 'intercept') {
            const lead = clamp(d / (c.chaseSpeed * 1.15), CA.lead[0], CA.lead[1]);
            aimX += ship.vx * lead;
            aimY += ship.vy * lead;
          } else if (f.role === 'flank') {
            aimX += Math.cos(ha + f.orbitDir * Math.PI / 2) * CA.flankDist;
            aimY += Math.sin(ha + f.orbitDir * Math.PI / 2) * CA.flankDist;
          }
        } else if (f.kind === 'herring') {
          // 鲱鱼：围绕玩家的固定槽位先落位，再从各自方向一起压上（包抄）
          const H = FISH_AI.herring;
          const ring = Math.min(H.ring, d * 0.92);
          aimX += Math.cos(f.slotA + Math.sin(f.wobble * 0.25) * H.slotJitter) * ring;
          aimY += Math.sin(f.slotA + Math.sin(f.wobble * 0.25) * H.slotJitter) * ring;
        } else if (f.kind === 'puffer') {
          // 河豚：绕到侧后方再贴近，不从正面直冲
          const ha = ship.angle;
          aimX += Math.cos(ha + f.orbitDir * Math.PI / 2) * FISH_AI.puffer.flankOff;
          aimY += Math.sin(ha + f.orbitDir * Math.PI / 2) * FISH_AI.puffer.flankOff;
        }
        if (d > orbitR * 2.2) f.mode = 'approach';
        // 梭鱼：从更远就锁定，长直线冲锋（不是贴身小扑咬）
        if (isSwift && f.mode === 'approach' && d < SB.chargeRange && d > orbitR * 1.15
          && this._atkBudget > 0) {
          this._atkBudget--;
          f.mode = 'windup';
          f.modeT = SB.chargeWindup;
          f.dashAng = Math.atan2(aimY - f.y, aimX - f.x);
        } else if (f.mode === 'approach' && d < orbitR * 1.35) {
          f.mode = 'orbit';
          f.modeT = c.dashRest[0] + this.rand() * (c.dashRest[1] - c.dashRest[0]);
        } else if (f.mode === 'orbit') {
          f.modeT -= dt;
          const herdReady = f.kind !== 'herring' || d < FISH_AI.herring.ring * FISH_AI.herring.pressAt;
          if (f.modeT <= 0 && this._atkBudget > 0 && herdReady) {
            this._atkBudget--;
            f.mode = 'windup';
            f.modeT = isSwift ? SB.chargeWindup : GW;
          }
        } else if (f.mode === 'windup') {
          f.modeT -= dt;
          f.tel = Math.max(f.tel, 0.4 + 0.6 * (1 - f.modeT / (isSwift ? SB.chargeWindup : GW)));
          if (f.modeT <= 0) {
            f.mode = 'dash';
            // 冲锋方向在起冲瞬间锁死：玩家横切就能让梭鱼冲过头
            f.dashAng = f.dashAng || f.angle;
            f.modeT = isSwift ? SB.chargeTime : c.dashTime;
          }
        } else if (f.mode === 'dash') {
          f.modeT -= dt;
          if (f.modeT <= 0) {
            f.mode = 'orbit';
            const restMul = isSwift ? SB.restMul : 1;
            f.modeT = (c.dashRest[0] + this.rand() * (c.dashRest[1] - c.dashRest[0])) * restMul;
          }
        }
        }

        // 护航/令旗回防：旗下鱼群先回到核心周围站位，贴近船（d<=150）才恢复扑击
        const guardL = f.guardLeader && f.guardLeader !== f && !f.guardLeader.dead && f.guardT > 0
          ? f.guardLeader : null;
        if (guardL && !f.newElite && d > 150) {
          const gr = NEW_ELITE_AI.warden.guardRadius;
          const gx = guardL.x + Math.cos(f.guardAngle || 0) * gr;
          const gy = guardL.y + Math.sin(f.guardAngle || 0) * gr;
          if (Math.hypot(gx - f.x, gy - f.y) > 24) { aimX = gx; aimY = gy; }
        }

        const toShip = Math.atan2(aimY - f.y, aimX - f.x);
        const sk = f.speedK || 1;
        let targetA, sp;
        const sl = f.slowT > 0 ? 0.55 : 1;
        if (f.kind === 'rammer' && f.rushWindup > 0) {
          targetA = f.rushAng;
          sp = 0;
        } else if (f.kind === 'rammer' && f.rushT > 0) {
          targetA = f.rushAng;
          sp = c.chaseSpeed * FISH_AI.rammer.speed * p.speedMul * sk;
        } else if (f.kind === 'siphon' && f.siphonCharge > 0) {
          targetA = Math.atan2(f.siphonTy - f.y, f.siphonTx - f.x);
          sp = 0;
        } else if (f.kind === 'herald' && f.empowerCharge > 0) {
          targetA = toShip;
          sp = 0;
        } else if (f.kind === 'siphon') {
          const S = FISH_AI.siphon;
          if (d < S.minRange) {
            targetA = toShip + Math.PI + f.orbitDir * 0.4;
            sp = c.chaseSpeed * 0.9 * p.speedMul * sk * sl;
          } else if (d > S.range) {
            targetA = toShip;
            sp = c.chaseSpeed * 0.8 * p.speedMul * sk * sl;
          } else {
            targetA = toShip + f.orbitDir * 1.2;
            sp = c.orbitSpeed * 0.7 * p.speedMul * sk * sl;
          }
        } else if (f.kind === 'herald') {
          const H = FISH_AI.herald;
          if (d < H.near) {
            targetA = toShip + Math.PI + f.orbitDir * 0.6;
            sp = c.chaseSpeed * 1.1 * p.speedMul * sk * sl;
          } else if (d > H.far) {
            targetA = toShip;
            sp = c.chaseSpeed * 0.9 * p.speedMul * sk * sl;
          } else {
            targetA = toShip + f.orbitDir * 1.35;
            sp = c.orbitSpeed * 0.85 * p.speedMul * sk * sl;
          }
        } else if (f.newElite && f.affix === 'warden') {
          const AI = NEW_ELITE_AI.warden;
          if (f.wardenCharge > 0) {
            targetA = toShip; sp = 0;
          } else if (d < AI.keepMin) {
            targetA = Math.atan2(-dy, -dx) + f.orbitDir * 0.35;
            sp = c.chaseSpeed * 1.05 * p.speedMul * sk * sl;
          } else if (d > AI.keepMax) {
            targetA = toShip;
            sp = c.chaseSpeed * 0.9 * p.speedMul * sk * sl;
          } else {
            targetA = toShip + f.orbitDir * 1.35;
            sp = c.orbitSpeed * 0.9 * p.speedMul * sk * sl;
          }
        } else if (f.newElite && f.affix === 'bulwark') {
          const AI = NEW_ELITE_AI.bulwark;
          if (f.bulwarkCharge > 0) {
            targetA = f.bulwarkAim; sp = 0;
          } else if (d > AI.range) {
            targetA = toShip;
            sp = c.chaseSpeed * 0.72 * p.speedMul * sk * sl;
          } else {
            targetA = toShip;
            sp = c.orbitSpeed * 0.18 * p.speedMul * sk * sl;
          }
        } else if (f.newElite && f.affix === 'reaver') {
          const AI = NEW_ELITE_AI.reaver;
          if (f.reaverCharge > 0) {
            targetA = f.reaverAim; sp = 0;
          } else if (f.reaverDash > 0) {
            targetA = f.reaverAim;
            sp = c.chaseSpeed * AI.dashSpeed * p.speedMul * sk;
          } else if (d < AI.flankRadius * 0.8) {
            targetA = toShip + Math.PI + f.orbitDir * 0.5;
            sp = c.chaseSpeed * 0.9 * p.speedMul * sk * sl;
          } else {
            targetA = toShip + f.orbitDir * 1.5;
            sp = c.orbitSpeed * 1.15 * p.speedMul * sk * sl;
          }
        } else if (f.kind === 'rammer') {
          if (d > 300) {
            targetA = toShip;
            sp = c.chaseSpeed * 0.9 * p.speedMul * sk * sl;
          } else {
            targetA = toShip + f.orbitDir * 1.2;
            sp = c.orbitSpeed * 0.8 * p.speedMul * sk * sl;
          }
        } else if (f.kind === 'eel' && f.zapCharge > 0) {
          // 蓄电时原地不动，只把身体转向锁定方向
          targetA = f.zapAng;
          sp = 0;
        } else if (f.kind === 'angler' && (f.inkCharge > 0 || f.summonCharge > 0)) {
          // 鮟鱇起手：停住蓄力，身体转向船（形体预警，不靠光晕）
          targetA = Math.atan2(dy, dx);
          sp = 0;
        } else if (f.kind === 'armored' && f.press > 0) {
          // 正面顶：沿船头方向短促加速
          targetA = Math.atan2(dy, dx);
          sp = c.chaseSpeed * FISH_AI.armored.pressMul * p.speedMul * sk * sl;
        } else if (f.mode === 'orbit') {
          const ringR = orbitR * (this._crowded ? 1.4 : 1);
          const rad = clamp((d - ringR) / Math.max(ringR, 1), -0.8, 0.8);
          targetA = toShip + f.orbitDir * 1.25 + rad * 0.7;
          sp = c.orbitSpeed * p.speedMul * sk * sl * (f.kind === 'herring' ? 1.06 : 1);
        } else if (f.mode === 'windup') {
          // 冲刺前摇：减速并摆出"蓄力"体态；梭鱼在前 55% 前摇里持续预判修正
          if (isSwift) {
            const dashSpd = c.chaseSpeed * SB.chargeSpeed * p.speedMul * sk;
            if (f.modeT > SB.chargeWindup * (1 - FISH_AI.swift.lockAt)) {
              const lead = clamp(d / (dashSpd || 1), 0.15, 0.65);
              f.dashAng = Math.atan2(ship.y + ship.vy * lead - f.y, ship.x + ship.vx * lead - f.x);
            }
            targetA = f.dashAng;
          } else {
            targetA = toShip;
          }
          sp = c.orbitSpeed * (isSwift ? 0.22 : 0.45) * p.speedMul * sk * sl;
        } else if (f.mode === 'dash') {
          targetA = isSwift ? (f.dashAng || toShip) : toShip;
          sp = isSwift
            ? c.chaseSpeed * SB.chargeSpeed * p.speedMul * sk * (f.slowT > 0 ? 0.6 : 1)
            : c.chaseSpeed * c.dashSpeedMul * (f.dashMul || 1) * p.speedMul * sk * sl;
        } else {
          targetA = toShip;
          sp = c.chaseSpeed * p.speedMul * sk * sl
            * (f.kind === 'puffer' ? FISH_BEHAVIOR.puffer.chaseMul : 1)
            * (f.kind === 'angler' ? FISH_AI.angler.creepMul : 1);
        }
        if ((f.affix === 'static' || f.affix === 'tidecaller') && f.affixCharge > 0) sp = 0;
        if (f.brace > 0) {
          // 顶盾：几乎停住，把"正面硬抗"读成一个可等待的窗口
          sp *= (f.kind === 'elite' ? 0.2 : FISH_BEHAVIOR.armored.braceSlow);
        }
        // 鸣潮鱼支援：被强化鱼短暂加速（清状态/回血在 pulse 时已结算）
        if ((f.empowerT || 0) > 0) sp *= FISH_AI.herald.haste;
        const turnRate = f.mode === 'orbit' ? 4.2
          : f.kind === 'armored' && f.press > 0 ? 2.2 : 3.5;
        f.angle = lerpAngle(f.angle, targetA, Math.min(1, dt * turnRate));
        f.vx = Math.cos(f.angle) * sp;
        f.vy = Math.sin(f.angle) * sp;
        // 撞角（§附录 冲撞流派）：主动撞鱼造成额外伤害并震飞，撞到的那条不会再反咬
        if (d < f.radius + ship.radius) {
          const ram = CONFIG.weapons.ram;
          const ramLv = Math.min(ram.hit.length - 1, ship.ramLevel || 0);
          // 撞角船·船首撞角：只有船头 ±60° 的接触算撞角，正面更疼；侧后方被撞更疼。
          const bowRule = ship.shipRule === 'ram_bow';
          const bowCfg = bowRule ? (ship.ruleCfg || {}) : null;
          let frontal = true;
          if (bowRule) {
            const rx = f.x - ship.x, ry = f.y - ship.y;
            const rn = Math.hypot(rx, ry) || 1;
            frontal = (rx * Math.cos(ship.angle) + ry * Math.sin(ship.angle)) / rn >= (bowCfg.coneCos ?? 0.5);
          }
          if (ramLv > 0 && f.ramCd <= 0 && (!bowRule || frontal)) {
            if (bowRule && ship.ruleStats) ship.ruleStats.ramFront++;
            const ramDmg = ram.hit[ramLv] * (bowRule ? (bowCfg.ramMul || 1.5) : 1);
            const ramKnock = ram.knock * (bowRule ? (bowCfg.knockMul || 1.35) : 1);
            f.hp -= ramDmg;
            f.hitFlash = 1;
            if (!f.knockImmune) {
              const away = Math.atan2(f.y - ship.y, f.x - ship.x);
              f.x += Math.cos(away) * ramKnock;
              f.y += Math.sin(away) * ramKnock;
            }
            events.push({ type: 'hit', x: f.x, y: f.y, damage: Math.round(ramDmg), src: 'ram', playerId: ship.playerId });
            if (f.hp <= 0 && !f.dead) {
              f.dead = true;
              events.push({
                type: 'kill', x: f.x, y: f.y, score: CONFIG.fish.score,
                playerId: ship.playerId, xp: (CONFIG.fish.kinds[f.kind] || {}).xp || 1,
                kind: f.kind, damage: Math.round(ramDmg), src: 'ram',
              });
            }
            // 撞角船熟练度 4/5 级：命中冻缓 / 震开周围鱼（规则小改，只在本船生效）
            if (bowRule) {
              const mf = ship.masteryFlags || {};
              if (mf.chill) {
                applyStatus(f, 'chill', {
                  events, playerId: ship.playerId, slowT: 1.2,
                  mods: ship.statusMods, x: f.x, y: f.y,
                });
              }
              if (mf.shock) {
                const rr = bowCfg.ramShock || 96;
                for (const o of this.fishes) {
                  if (!o || o === f || o.dead) continue;
                  const dx2 = o.x - f.x, dy2 = o.y - f.y;
                  const d2 = Math.hypot(dx2, dy2);
                  if (d2 > rr || d2 < 1) continue;
                  if (!o.knockImmune) {
                    o.x += (dx2 / d2) * 26;
                    o.y += (dy2 / d2) * 26;
                  }
                  o.scared = Math.max(o.scared || 0, 0.6);
                }
              }
            }
            f.ramCd = c.touchCooldown;
          }
          // 撞船伤害（独立冷却）；幽灵帆无敌期间不受伤
          if (f.touchCd <= 0 && !(ship.invincible > 0)) {
            f.touchCd = c.touchCooldown;
            const kc = CONFIG.fish.kinds[f.kind] || {};
            // 灯船·灯域庇护：被灯照到的饵鱼贴船不伤船，被灯焰弹开并灼烧；危险鱼照常撞伤。
            const wardRule = ship.shipRule === 'lantern_ward';
            const wardCfg = wardRule ? (ship.ruleCfg || {}) : null;
            const isDanger = wardRule && (wardCfg.danger || ['puffer', 'eel', 'angler']).includes(f.kind);
            const warded = wardRule && (f.lanternT || 0) > 0 && !isDanger;
            if (warded) {
              if (ship.ruleStats) ship.ruleStats.wardRepel++;
              const dmgW = (wardCfg.dmg || 6) * fishDamageMul(f);
              f.hp -= dmgW;
              f.hitFlash = 1;
              applyStatus(f, 'burn', {
                events, playerId: ship.playerId, mods: ship.statusMods, x: f.x, y: f.y,
              });
              const away = Math.atan2(f.y - ship.y, f.x - ship.x);
              f.x += Math.cos(away) * (wardCfg.repulse || 38);
              f.y += Math.sin(away) * (wardCfg.repulse || 38);
              // 灯船熟练度：弹开更远的惊散 / 灼烧波及身旁一条鱼
              const lm = ship.masteryFlags || {};
              const scareT = lm.fear ? (wardCfg.repulseScare || 1.6) : 0.8;
              f.scared = Math.max(f.scared || 0, scareT);
              if (lm.chain) {
                let near = null, nd = 128;
                for (const o of this.fishes) {
                  if (o === f || o.dead) continue;
                  const dd = Math.hypot(o.x - f.x, o.y - f.y);
                  if (dd < nd) { nd = dd; near = o; }
                }
                if (near) {
                  const dW2 = dmgW * 0.5;
                  near.hp -= dW2;
                  near.hitFlash = 1;
                  applyStatus(near, 'burn', {
                    events, playerId: ship.playerId, mods: ship.statusMods, x: near.x, y: near.y,
                  });
                  if (near.hp <= 0 && !near.dead) {
                    near.dead = true;
                    events.push({
                      type: 'kill', x: near.x, y: near.y, score: CONFIG.fish.score,
                      playerId: ship.playerId, xp: (CONFIG.fish.kinds[near.kind] || {}).xp || 1,
                      kind: near.kind, damage: Math.round(dW2), src: 'fire',
                    });
                  } else {
                    events.push({ type: 'hit', x: near.x, y: near.y, damage: Math.round(dW2), src: 'fire', playerId: ship.playerId });
                  }
                }
              }
              if (f.hp <= 0 && !f.dead) {
                f.dead = true;
                events.push({
                  type: 'kill', x: f.x, y: f.y, score: CONFIG.fish.score,
                  playerId: ship.playerId, xp: (CONFIG.fish.kinds[f.kind] || {}).xp || 1,
                  kind: f.kind, damage: Math.round(dmgW), src: 'fire',
                });
              } else {
                events.push({ type: 'hit', x: f.x, y: f.y, damage: Math.round(dmgW), src: 'fire', playerId: ship.playerId });
              }
            } else {
            // 被灯照到的鱼接触伤害降低：灯船把"引怪"换成可控风险
            let dmg = c.touchDamage * p.dmgMul * (f.dmgK || 1) * (f.lanternT > 0 ? 0.8 : 1);
            if (bowRule && !frontal) {
              dmg *= (bowCfg.flankMul || 1.25);
              if (ship.ruleStats) ship.ruleStats.ramFlank++;
            }
            if (wardRule && isDanger && ship.ruleStats) ship.ruleStats.wardDanger++;
            // 灯船熟练度 5 级：危险鱼撞灯船伤害减半
            if (wardRule && isDanger && wardCfg && wardCfg.dangerMul) dmg *= wardCfg.dangerMul;
            // 裂礁鱼冲撞命中：比普通接触更重；命中后结束冲撞
            if (f.kind === 'rammer' && f.rushT > 0) {
              dmg *= FISH_AI.rammer.hitMul;
              f.rushT = 0;
              f.mode = 'orbit';
              f.modeT = 1.2;
              f.rushCd = FISH_AI.rammer.cd;
            }
            // 藤壶敷甲（P18-B4 被动）：撞船的鱼被藤壶拖慢并易伤
            if ((ship.barnacleLevel || 0) > 0 && (f.barnacleCd || 0) <= 0) {
              const BW = CONFIG.weapons.barnacle;
              const lv = Math.min(BW.maxLevel, ship.barnacleLevel) - 1;
              f.barnacleT = Math.max(f.barnacleT || 0, BW.time[lv]);
              f.barnacleAmp = BW.amp[lv];
              f.barnacleCd = BW.cd;
              f.slowT = Math.max(f.slowT || 0, BW.time[lv]);
              events.push({ type: 'barnacle', x: f.x, y: f.y, playerId: ship.playerId });
            }

            // 电鳗：命中即电麻（极速/转向下降），读成"被电了一下"
            if (kc.zap) {
              ship.shock = Math.max(ship.shock || 0, kc.zap.shock);
              f.zapFlash = 1;
              f.zapX = ship.x;
              f.zapY = ship.y;
              events.push({ type: 'eelZap', x: f.x, y: f.y, x2: ship.x, y2: ship.y });
            }
            // 毒刺鱼 / 毒棘精英：附加持续中毒
            if (kc.poison || f.affix === 'venom') {
              const pv = kc.poison || { time: FISH_BEHAVIOR.elite.venomTime, dps: FISH_BEHAVIOR.elite.venomDps };
              ship.poison = Math.max(ship.poison || 0, pv.time);
              ship.poisonDps = Math.max(ship.poisonDps || 0, pv.dps);
              events.push({
                type: 'poison', x: ship.x, y: ship.y, playerId: ship.playerId,
                ...(f.affix === 'venom' ? { source: 'elite', affix: 'venom' } : {}),
              });
            }
            ship.hp -= dmg * CONFIG.ship.dmgTaken;
            events.push({
              type: 'shipHit', x: ship.x, y: ship.y, sx: f.x, sy: f.y, damage: Math.round(dmg),
              source: f.kind === 'elite' ? 'elite' : 'fish', kind: f.kind,
              eliteAffix: f.affix || null, summoned: !!f.fromNest, playerId: ship.playerId,
            });
            }
          }
        }
      } else {
        f.mode = 'approach';
        this._wander(f, dt, p, c);
      }

      f.x += f.vx * dt;
      f.y += f.vy * dt;

      this._avoidRocks(f);
      f.x = clamp(f.x, 30, this.map.width - 30);
      f.y = clamp(f.y, 30, this.map.height - 30);
    }

    // 敌鱼软体积碰撞：等所有鱼本帧位移完成后再统一分离，避免先后顺序造成偏向。
    // 只推鱼、不推船；对冻结/死亡鱼只作为静态体积，不移动它们。
    this._separateFishes();
  }

  // ── P21-06 编队 2.0 ────────────────────────────────────────────────
  _updateFormations(dt, ships, events, stage, cap) {
    this._formT = (this._formT || 0) + dt;
    // 交替编队第二波：延迟 0.85s 从另一翼压上
    for (let i = this._pendingFormationWaves.length - 1; i >= 0; i--) {
      const w = this._pendingFormationWaves[i];
      w.t -= dt;
      if (w.t <= 0) {
        this._spawnFormationGroup(w.specs, w.cx, w.cy, w.angle, w.formation, w.stage, w.events);
        this._pendingFormationWaves.splice(i, 1);
      }
    }
    if (!ships || !ships.length) return;
    const idx = this._formIdx || 0;
    if (idx >= FORMATION_TIMES.length) return;
    if (this._formT < FORMATION_TIMES[idx]) return;
    const slot = formationAt(this.biome, idx);
    const alive = this.aliveCount;
    const room = cap + 2 - alive;
    if (room < Math.min(3, slot.kinds.length)) return; // 等有空间再刷，不挤爆同屏
    this._spawnFormation(slot, ships, events, stage, room);
    this._formIdx = idx + 1;
  }

  // 测试/证据脚本可直接调用的入口：按当前海域强制刷一队指定编队
  spawnFormation(type, ships, events, opts = {}) {
    const comp = biomeComp(this.biome);
    const kinds = (comp.kindsByFormation[type] || comp.kindsByFormation[comp.formations[0]] || []).slice();
    const slot = {
      type, def: FORMATION_DEFS[type] || FORMATION_DEFS.encircle,
      kinds, signature: comp.signature, biome: this.biome,
    };
    this._spawnFormation(slot, ships, events, opts.stage != null ? opts.stage : 2, opts.room || kinds.length);
    return slot;
  }

  // 交替编队第二波：沿指定翼向排成一线压上（第一波已播过编队横幅，这里只补单位）
  _spawnFormationGroup(specs, cx, cy, angle, type, stage, events) {
    if (!specs || !specs.length) return;
    const m = this.map;
    const dirx = Math.cos(angle), diry = Math.sin(angle);
    const px = -diry, py = dirx;
    for (let i = 0; i < specs.length; i++) {
      const spec = specs[i];
      const isNew = !!NEW_ELITE_AFFIXES[spec];
      const kind = isNew ? 'elite' : spec;
      const affix = isNew ? spec : null;
      const off = (i - (specs.length - 1) / 2) * 64;
      const f = this._makeKind(
        clamp(cx + dirx * 340 + px * off, 50, m.width - 50),
        clamp(cy + diry * 340 + py * off, 50, m.height - 50),
        kind, stage, 1, affix
      );
      f.fromFormation = true;
      f.formation = type;
      f.spawnTell = 1.1;
      f.mode = 'approach';
      f.modeT = 0.4;
      if (kind === 'elite' && events) {
        events.push({ type: 'eliteSpawn', x: f.x, y: f.y, affix: f.affix || null, kind: 'elite' });
      }
      this.fishes.push(f);
    }
  }

  _formationCenter(ships) {
    let cx = 0, cy = 0, n = 0;
    for (const s of ships || []) {
      if (!s || s.wreck || (s.hp != null && s.hp <= 0)) continue;
      cx += s.x; cy += s.y; n++;
    }
    if (!n) return { cx: this.map.center.x, cy: this.map.center.y, n: 0 };
    return { cx: cx / n, cy: cy / n, n };
  }

  _spawnFormation(slot, ships, events, stage, room) {
    const ctr = this._formationCenter(ships);
    if (!ctr.n) return;
    const comp = biomeComp(this.biome);
    const def = slot.def || FORMATION_DEFS.encircle;
    const full = (slot.kinds || []).slice();
    const specs = full.slice(0, Math.max(1, Math.min(full.length, room || full.length)));
    if (!specs.length) return;
    const cx = clamp(ctr.cx, 120, this.map.width - 120);
    const cy = clamp(ctr.cy, 120, this.map.height - 120);
    const m = this.map;
    const place = (spec, x, y, extra = {}) => {
      const isNew = !!NEW_ELITE_AFFIXES[spec];
      const kind = isNew ? 'elite' : spec;
      const affix = isNew ? spec : null;
      const f = this._makeKind(clamp(x, 50, m.width - 50), clamp(y, 50, m.height - 50), kind, stage, 1, affix);
      f.fromFormation = true;
      f.formation = slot.type;
      f.spawnTell = 1.1;
      f.mode = 'approach';
      f.modeT = 0.4;
      if (extra.guardLeader) {
        f.guardLeader = extra.guardLeader;
        f.guardAngle = extra.guardAngle || 0;
        f.guardT = extra.guardT || 8;
      }
      if (extra.isFormationCore) f.isFormationCore = true;
      if (kind === 'elite') {
        events.push({ type: 'eliteSpawn', x: f.x, y: f.y, affix: f.affix || null, kind: 'elite' });
      }
      this.fishes.push(f);
      return f;
    };
    if (slot.type === 'encircle') {
      const baseA = this.rand() * TWO_PI;
      const rr = 300 + this.rand() * 46;
      for (let i = 0; i < specs.length; i++) {
        const a = baseA + (i / specs.length) * TWO_PI;
        place(specs[i], cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
      }
    } else if (slot.type === 'alternating') {
      const side = this.rand() * TWO_PI;
      const half = Math.ceil(specs.length / 2);
      const wave1 = specs.slice(0, half), wave2 = specs.slice(half);
      const group = (list, ang) => {
        const dirx = Math.cos(ang), diry = Math.sin(ang);
        const px = -diry, py = dirx;
        for (let i = 0; i < list.length; i++) {
          const off = (i - (list.length - 1) / 2) * 64;
          place(list[i], cx + dirx * 340 + px * off, cy + diry * 340 + py * off);
        }
      };
      group(wave1, side);
      if (wave2.length) {
        this._pendingFormationWaves.push({
          t: 0.85, specs: wave2, cx, cy, angle: side + Math.PI,
          formation: slot.type, stage, events,
        });
      }
    } else if (slot.type === 'escort') {
      const a = this.rand() * TWO_PI;
      const core = place(specs[0], cx + Math.cos(a) * 340, cy + Math.sin(a) * 340, { isFormationCore: true });
      const guards = specs.slice(1);
      for (let i = 0; i < guards.length; i++) {
        const ga = a + (i / Math.max(1, guards.length)) * TWO_PI;
        const gx = core.x + Math.cos(ga) * NEW_ELITE_AI.warden.guardRadius;
        const gy = core.y + Math.sin(ga) * NEW_ELITE_AI.warden.guardRadius;
        place(guards[i], gx, gy, { guardLeader: core, guardAngle: ga, guardT: 8 });
      }
    } else { // charge_ranged
      const side = this.rand() * TWO_PI;
      const dirx = Math.cos(side), diry = Math.sin(side);
      const px = -diry, py = dirx;
      const chargers = [], ranged = [];
      for (const spec of specs) {
        const isNew = !!NEW_ELITE_AFFIXES[spec];
        const role = roleOfKind(isNew ? 'elite' : spec, isNew ? spec : null);
        if (role === 'charger') chargers.push(spec); else ranged.push(spec);
      }
      for (let i = 0; i < chargers.length; i++) {
        const off = (i - (chargers.length - 1) / 2) * 54;
        const f = place(chargers[i], cx + dirx * 420 + px * off, cy + diry * 420 + py * off);
        if (f.kind === 'rammer') f.rushCd = 0.7;
        if (f.kind === 'elite' && f.affix === 'reaver') f.reaverCd = 0.8;
      }
      for (let i = 0; i < ranged.length; i++) {
        const off = (i - (ranged.length - 1) / 2) * 110;
        const f = place(ranged[i], cx + dirx * 310 + px * (off + 230), cy + diry * 310 + py * (off + 230));
        if (f.kind === 'eel') f.zapCd = 0.6;
        if (f.kind === 'siphon') f.siphonCd = 0.7;
        if (f.kind === 'angler') f.inkCd = 0.8;
      }
    }
    const roles = specs.map((s) => roleOfKind(NEW_ELITE_AFFIXES[s] ? 'elite' : s, NEW_ELITE_AFFIXES[s] ? s : null));
    const rec = {
      t: +(this._formT || 0).toFixed(2), type: slot.type, name: def.name,
      biome: this.biome, label: comp.label, signature: slot.signature,
      count: specs.length, kinds: specs.slice(), roles,
    };
    this.spawnStats.formations.push(rec);
    if (this.formationLog !== this.spawnStats.formations) this.formationLog.push(rec);
    events.push({
      type: 'banner',
      text: `编队 · ${def.name}（${comp.label}）｜${def.tip}`,
      color: def.color || '#ffd98e', long: true,
    });
  }

  _onNewEliteDeath(f, ships, events) {
    const info = NEW_ELITE_AFFIXES[f.affix];
    if (!info) return;
    const alive = (ships || []).filter((s) => s && !s.wreck && s.hp > 0);
    let ship = null, bd = Infinity;
    for (const s of alive) {
      const dd = (s.x - f.x) ** 2 + (s.y - f.y) ** 2;
      if (dd < bd) { bd = dd; ship = s; }
    }
    const pid = ship ? ship.playerId : 0;
    // 所有新精英倒下都会放走被它统领/护航的鱼
    const freed = new Set();
    for (const o of this.fishes) {
      if (o === f || o.dead) continue;
      if (o.guardLeader === f || o.tetherWarden === f) {
        freed.add(o);
        o.guardLeader = null; o.tetherWarden = null; o.guardT = 0;
      }
    }
    if (f.affix === 'warden') {
      for (const o of freed) {
        o.empowerT = 0;
        o.slowT = Math.max(o.slowT || 0, NEW_ELITE_AI.warden.slowOnDeath);
      }
      if (ship) {
        const heal = ship.maxHp * info.bounty.heal;
        ship.hp = Math.min(ship.maxHp, ship.hp + heal);
        events.push({ type: 'banner', text: `令旗官倒下 · 旗阵溃散，船体回复 ${Math.round(info.bounty.heal * 100)}%`, color: '#ffe08a', long: true });
      }
    } else if (f.affix === 'bulwark') {
      for (const o of this.fishes) {
        if (o === f || o.dead) continue;
        if (Math.hypot(o.x - f.x, o.y - f.y) <= NEW_ELITE_AI.bulwark.shatterRadius + (o.radius || 0)) {
          o.slowT = Math.max(o.slowT || 0, NEW_ELITE_AI.bulwark.slowOnDeath);
        }
      }
      if (ship) {
        const heal = ship.maxHp * info.bounty.heal;
        ship.hp = Math.min(ship.maxHp, ship.hp + heal);
        events.push({ type: 'banner', text: `礁甲卫崩解 · 碎甲震慢周围鱼群，船体回复 ${Math.round(info.bounty.heal * 100)}%`, color: '#9ad8ff', long: true });
      }
    } else if (f.affix === 'reaver') {
      for (const o of this.fishes) {
        if (o === f || o.dead) continue;
        if (Math.hypot(o.x - f.x, o.y - f.y) <= 180 + (o.radius || 0)) o.scared = Math.max(o.scared || 0, 1.0);
      }
      events.push({ type: 'banner', text: '断潮猎手伏诛 · 猎潮散去', color: '#ff9a8a', long: true });
    }
    events.push({ type: 'eliteSplit', x: f.x, y: f.y, affix: f.affix, radius: 120, color: info.ring });
    // 专属战利品：额外分数 + 经验球（走现有 kill 事件通道，不改主循环）
    events.push({
      type: 'kill', x: f.x, y: f.y, score: info.bounty.score, xp: info.bounty.xp,
      kind: 'eliteBounty', playerId: pid, damage: 0, src: 'eliteBounty',
    });
  }

  // 水弹 / 墨汁：鱼群自己维护的远程投射物（不吃武器层，便于按鱼种单独调）
  _spawnBolt(f, ang, EB, events) {
    const ca = Math.cos(ang), sa = Math.sin(ang);
    this.projectiles.push({
      type: 'water', x: f.x + ca * f.radius, y: f.y + sa * f.radius,
      vx: ca * EB.boltSpeed, vy: sa * EB.boltSpeed,
      r: EB.boltRadius, life: EB.boltLife, dmg: EB.boltDamage, shock: EB.boltShock,
      playerId: f.playerId,
    });
    // 枪口只给一小段水花（预警在蓄力阶段已经用水面纹路给出）
    events.push({ type: 'eelZap', x: f.x, y: f.y, x2: f.x + ca * 34, y2: f.y + sa * 34 });
  }

  _spawnInk(f, ang, INK) {
    const ca = Math.cos(ang), sa = Math.sin(ang);
    this.projectiles.push({
      type: 'ink', x: f.x + ca * f.radius, y: f.y + sa * f.radius,
      vx: ca * INK.speed, vy: sa * INK.speed,
      r: INK.radius, life: INK.life, dmg: INK.damage,
      puddleRadius: INK.puddleRadius, puddleTime: INK.puddleTime, puddleDrag: INK.puddleDrag,
      playerId: f.playerId,
    });
  }

  // 投射物推进 + 命中；水面封锁区（沸水/墨区）只压船速，不做额外掉血，
  // 这样"区域封锁"增加的是走位压力而不是把 B 区间的伤害量打穿。
  _updateAttacks(dt, ships, events, p) {
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const z = this.zones[i];
      z.t -= dt;
      if (z.t <= 0) { this.zones.splice(i, 1); continue; }
      for (const s of ships) {
        if (!s || s.wreck) continue;
        const dx = s.x - z.x, dy = s.y - z.y;
        const rr = z.r + (s.radius || 20) * 0.7;
        if (dx * dx + dy * dy < rr * rr) {
          const k = Math.exp(-dt * z.drag);
          s.vx *= k;
          s.vy *= k;
          // 潮喷贝逆流封控区：除了拖慢，还持续把船往外推（封路不伤血）
          if (z.type === 'press' && z.push) {
            const d = Math.hypot(dx, dy) || 1;
            s.vx += (dx / d) * z.push * dt;
            s.vy += (dy / d) * z.push * dt;
          }
        }
      }
    }
    const W = this.map.width, H = this.map.height;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const b = this.projectiles[i];
      b.life -= dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      let hit = null;
      for (const s of ships) {
        if (!s || s.wreck) continue;
        const dx = s.x - b.x, dy = s.y - b.y;
        const rr = b.r + (s.radius || 20) * 0.86;
        if (dx * dx + dy * dy < rr * rr) { hit = s; break; }
      }
      if (hit) {
        if (!(hit.invincible > 0)) {
          const dmg = b.dmg * ((p && p.dmgMul) || 1);
          hit.hp -= dmg * CONFIG.ship.dmgTaken;
          if (b.shock) hit.shock = Math.max(hit.shock || 0, b.shock);
          events.push({
            type: 'shipHit', x: hit.x, y: hit.y, sx: b.x, sy: b.y, damage: Math.round(dmg),
            source: b.type === 'ink' ? 'angler' : 'eel', kind: b.type === 'ink' ? 'angler' : 'eel',
            playerId: hit.playerId,
          });
          if (b.type === 'ink') {
            events.push({ type: 'poison', x: hit.x, y: hit.y, playerId: hit.playerId });
          } else {
            events.push({ type: 'eelZap', x: hit.x, y: hit.y, x2: hit.x, y2: hit.y });
          }
        }
        if (b.type === 'ink') this._inkPuddle(b.x, b.y, b);
        this.projectiles.splice(i, 1);
        continue;
      }
      if (b.life <= 0 || b.x < 20 || b.x > W - 20 || b.y < 20 || b.y > H - 20) {
        if (b.type === 'ink') this._inkPuddle(b.x, b.y, b);
        this.projectiles.splice(i, 1);
      }
    }
    if (this.zones.length > 24) this.zones.splice(0, this.zones.length - 24);
  }

  // 裂礁鱼冲撞是否撞上礁石/边界（撞上即僵直，给玩家"引礁"反制）
  _rammerHitObstacle(f) {
    const m = this.map;
    if (f.x < 46 || f.x > m.width - 46 || f.y < 46 || f.y > m.height - 46) return true;
    for (const rock of m.rocks) {
      if (rock.sunk) continue;
      const rr = rock.r + f.radius + 8;
      if ((f.x - rock.x) ** 2 + (f.y - rock.y) ** 2 < rr * rr) return true;
    }
    return false;
  }

  _inkPuddle(x, y, b) {
    this.zones.push({
      type: 'ink', x, y, r: b.puddleRadius || 78, t: b.puddleTime || 3.2,
      max: b.puddleTime || 3.2, drag: b.puddleDrag || 0.8,
    });
  }

  _nearestShip(f, ships) {
    let best = null, bd = Infinity;
    for (const s of ships) {
      if (s.wreck) continue;
      const d = (s.x - f.x) ** 2 + (s.y - f.y) ** 2;
      if (d < bd) { bd = d; best = s; }
    }
    return best;
  }

  // 河豚爆炸：范围伤船 + 视觉事件（不额外发 kill，避免与武器击杀重复结算）
  _pufferBoom(f, ship, events) {
    f.exploded = true;
    const P = CONFIG.fish.kinds.puffer.puff;
    const credit = ship ? ship.playerId : 0;
    events.push({ type: 'pufferBoom', x: f.x, y: f.y, radius: P.radius });
    // 爆炸后水面继续翻滚：留一块沸水区，压住船速（区域封锁，不额外掉血）
    const BO = FISH_AI.puffer;
    this.zones.push({ type: 'boil', x: f.x, y: f.y, r: BO.boilRadius, t: BO.boilTime, max: BO.boilTime, drag: BO.boilDrag });
    // 爆炸同样伤鱼：把河豚引进鱼群/用鲸歌推过去，是"危险即资源"的反制玩法
    for (const o of this.fishes) {
      if (o === f || o.dead) continue;
      const dx = o.x - f.x, dy = o.y - f.y;
      const rr = P.radius + o.radius;
      if (dx * dx + dy * dy > rr * rr) continue;
      o.hp -= P.fishDamage;
      o.hitFlash = 1;
      const d = Math.hypot(dx, dy) || 1;
      o.x += (dx / d) * 22;
      o.y += (dy / d) * 22;
      events.push({ type: 'hit', x: o.x, y: o.y, damage: P.fishDamage });
      if (o.hp <= 0 && !o.dead) {
        o.dead = true;
        events.push({
          type: 'kill', x: o.x, y: o.y, score: CONFIG.fish.score,
          playerId: credit, xp: (CONFIG.fish.kinds[o.kind] || {}).xp || 1,
          kind: o.kind, damage: P.fishDamage,
        });
      }
    }
    if (ship && !(ship.invincible > 0)) {
      const dx = ship.x - f.x, dy = ship.y - f.y;
      const rr = P.radius + ship.radius;
      if (dx * dx + dy * dy < rr * rr) {
        ship.hp -= P.damage * CONFIG.ship.dmgTaken;
        events.push({ type: 'shipHit', x: ship.x, y: ship.y, sx: f.x, sy: f.y, damage: P.damage, source: 'puffer', playerId: ship.playerId });
      }
    }
  }

  // 敌鱼软体积碰撞：同类/异类一视同仁，用 bodyR（= 绘制尺寸换算出的鱼身半径）算分离。
  // 性能：用统一网格只查相邻格子，避免 200 条同屏时的 O(n²) 全量两两检测。
  // 手感：推力轻、留 1.5px 挤压余量、单帧总位移封顶，且只移动鱼、不移动玩家船。
  _separateFishes() {
    const fishes = this.fishes;
    const n = fishes.length;
    if (n < 2) return;

    // 本帧最大体积决定网格边长：只要两者可能重叠，就必落在相邻 3x3 格内。
    let maxR = 0;
    for (let i = 0; i < n; i++) {
      const f = fishes[i];
      if (f.dead) continue;
      if (f.bodyR > maxR) maxR = f.bodyR;
    }
    if (maxR <= 0) return;
    const cell = Math.max(24, maxR * 2);
    const invCell = 1 / cell;
    const keyOf = (f) => ((f.x * invCell) | 0) * 4096 + ((f.y * invCell) | 0);

    let grid = this._sepGrid;
    if (!grid) grid = this._sepGrid = new Map();
    grid.clear();
    for (let i = 0; i < n; i++) {
      const f = fishes[i];
      if (f.dead) continue;
      const k = keyOf(f);
      let bucket = grid.get(k);
      if (!bucket) { bucket = []; grid.set(k, bucket); }
      bucket.push(f);
      f._sepX = 0;
      f._sepY = 0;
    }

    const SLOP = 1.5;      // 允许轻微挤压，避免接触面每帧来回推造成抖动
    const PUSH = 0.55;     // 单次只消掉 55% 的超出量：软推，不是硬墙
    const MAX_PAIR = 10;   // 单对单帧最大推离量（px）
    const MAX_STEP = 6;    // 单条鱼单帧总位移上限（px），防被多邻居同时推飞

    // 只查“本格 + 东/东南/南/西南”四个方向，成对且不重复。
    const dirs = [[0, 0], [1, -1], [1, 0], [1, 1], [0, 1]];
    for (const [key, bucket] of grid) {
      const cx = (key / 4096) | 0;
      const cy = key - cx * 4096;
      for (let di = 0; di < dirs.length; di++) {
        const ox = cx + dirs[di][0], oy = cy + dirs[di][1];
        const other = di === 0 ? bucket : grid.get(ox * 4096 + oy);
        if (!other) continue;
        // 同格只取 i<j；邻格取全部。
        const startJ = di === 0 ? 1 : 0;
        for (let i = 0; i < bucket.length; i++) {
          const f = bucket[i];
          const fro = f.frozenT > 0;
          for (let j = startJ; j < other.length; j++) {
            const o = other[j];
            if (o === f) continue;
            const or = o.frozenT > 0;
            if (fro && or) continue;
            const dx = o.x - f.x, dy = o.y - f.y;
            const rr = f.bodyR + o.bodyR;
            const d2 = dx * dx + dy * dy;
            if (d2 >= rr * rr) continue;
            let d = Math.sqrt(d2);
            let nx, ny;
            if (d < 0.001) {
              // 完全重合：用各自的摆动相位给一个稳定方向，不会每帧换向。
              const a = f.wobble * 0.37 + o.wobble * 0.11;
              nx = Math.cos(a); ny = Math.sin(a); d = 0;
            } else {
              nx = dx / d; ny = dy / d;
            }
            const overlap = rr - d;
            if (overlap <= SLOP) continue;
            const push = Math.min(overlap - SLOP, MAX_PAIR) * PUSH;
            // 体积按半径平方计：大鱼更“重”，小鱼让开更多。
            const mf = f.bodyR * f.bodyR, mo = o.bodyR * o.bodyR;
            let wf = mo / (mf + mo), wo = mf / (mf + mo);
            if (fro) { wf = 0; wo = 1; } else if (or) { wo = 0; wf = 1; }
            f._sepX -= nx * push * wf;
            f._sepY -= ny * push * wf;
            o._sepX += nx * push * wo;
            o._sepY += ny * push * wo;
          }
        }
      }
    }

    // 统一落位：单帧总位移封顶，再夹在地图边界内（贴墙只停住，不反弹抖动）。
    const maxX = this.map.width - 30, maxY = this.map.height - 30;
    for (let i = 0; i < n; i++) {
      const f = fishes[i];
      if (f.dead || f.frozenT > 0) continue;
      let sx = f._sepX, sy = f._sepY;
      if (!sx && !sy) continue;
      const m2 = sx * sx + sy * sy;
      if (m2 > MAX_STEP * MAX_STEP) {
        const k = MAX_STEP / Math.sqrt(m2);
        sx *= k; sy *= k;
      }
      f.x = clamp(f.x + sx, 30, maxX);
      f.y = clamp(f.y + sy, 30, maxY);
      f._sepX = 0;
      f._sepY = 0;
    }
  }

  // 游荡（无目标 / 海藻斗篷隐身时）
  _wander(f, dt, p, c) {
    f.wanderA += (this.rand() - 0.5) * 2.4 * dt;
    const wob = Math.sin(f.wobble) * c.wobbleAmp;
    f.angle = lerpAngle(f.angle, f.wanderA + wob * 0.3, Math.min(1, dt * 1.6));
    const sl = f.slowT > 0 ? 0.55 : 1;
    f.vx = Math.cos(f.angle) * c.wanderSpeed * p.speedMul * sl;
    f.vy = Math.sin(f.angle) * c.wanderSpeed * p.speedMul * sl;
  }

  // 礁石规避：简单推离（沉没礁石不再阻挡）
  _avoidRocks(f) {
    for (const rock of this.map.rocks) {
      if (rock.sunk) continue;
      const rx = f.x - rock.x, ry = f.y - rock.y;
      const rr = rock.r + f.radius;
      const rd2 = rx * rx + ry * ry;
      if (rd2 < rr * rr && rd2 > 0.01) {
        const rd = Math.sqrt(rd2);
        f.x = rock.x + (rx / rd) * rr;
        f.y = rock.y + (ry / rd) * rr;
      }
    }
  }

  // 一次性预热：把 9 种鱼的常态/受击/预兆路径各跑一遍（画到屏幕外），
  // 避免首次出场时才做 JIT 编译与贴图首绑，导致单帧尖峰。
  prewarm(ctx, cam, sea, images) {
    if (this._prewarmed) return;
    this._prewarmed = true;
    const cx = cam.x + cam.viewW / 2;
    const cy = cam.y + cam.viewH / 2;
    const kinds = ['common', 'swift', 'armored', 'poison', 'puffer', 'eel', 'angler', 'herring', 'elite',
      'rammer', 'siphon', 'herald'];
    const keep = this.fishes;
    const keepStats = this.spawnStats;
    this.spawnStats = { kinds: {}, roles: {}, elites: {}, formations: [] };
    ctx.save();
    ctx.translate(-10000, -10000);
    for (const kind of kinds) {
      const f = this._makeKind(cx, cy, kind, 4);
      f.angle = 0; f.wobble = 0.7; f.scale = 1;
      if (kind === 'puffer') f.puff = 0.5;
      if (kind === 'angler') f.lureCharge = 0.5;
      if (kind === 'eel' || kind === 'swift' || kind === 'armored') { f.mode = 'dash'; f.modeT = 0.3; }
      if (kind === 'rammer') { f.rushWindup = 0.4; f.rushAng = 0; }
      if (kind === 'siphon') { f.siphonCharge = 0.4; f.siphonTx = cx + 120; f.siphonTy = cy; }
      if (kind === 'herald') { f.empowerCharge = 0.4; }
      this.fishes = [f];
      this.render(ctx, cam, sea, images);
      f.hitFlash = 1;
      this.render(ctx, cam, sea, images);
    }
    // 新精英形体与预警：各预热一遍，避免首次出场 JIT 尖峰
    for (const affix of NEW_ELITE_AFFIX_IDS) {
      const f = this._makeKind(cx, cy, 'elite', 4, 1, affix);
      f.angle = 0; f.wobble = 0.7; f.scale = 1;
      if (affix === 'warden') f.wardenCharge = 0.5;
      if (affix === 'bulwark') { f.bulwarkCharge = 0.5; f.bulwarkAim = 0; }
      if (affix === 'reaver') { f.reaverCharge = 0.5; f.reaverAim = 0; }
      this.fishes = [f];
      this.render(ctx, cam, sea, images);
      f.hitFlash = 1;
      this.render(ctx, cam, sea, images);
    }
    this.fishes = keep;
    this.spawnStats = keepStats;
    ctx.restore();
  }

  render(ctx, cam, sea, images = null) {
    for (const f of this.fishes) {
      const px = f.x - cam.x, py = f.y - cam.y;
      if (px < -40 || px > cam.viewW + 40 || py < -40 || py > cam.viewH + 40) continue;
      // 鱼半没入水中：波谷时更隐（浪掩体氛围的前置观感）
      const h = sea.heightAt(f.x, f.y);
      const submerge = 0.55 + h * 0.35;

      // 编队入场提前量：贴水面扩散的圈，先看见再应对
      if (f.spawnTell > 0) {
        const k = clamp01(1 - f.spawnTell / 1.1);
        ctx.save();
        ctx.globalAlpha = (1 - k) * 0.55;
        ctx.strokeStyle = f.elite ? '#ffe08a' : (f.formation === 'charge_ranged' ? '#ff9a8a' : '#cfe8e8');
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.ellipse(px, py, 16 + k * 36, (16 + k * 36) * 0.5, 0, 0, TWO_PI);
        ctx.stroke();
        ctx.restore();
      }
      // 护航 / 令旗回防连线：读得出“它在跟哪条核心鱼”
      const linkL = (f.tetherWarden && !f.tetherWarden.dead && f.guardT > 0)
        ? f.tetherWarden
        : (f.guardLeader && f.guardLeader !== f && !f.guardLeader.dead && f.guardT > 0 ? f.guardLeader : null);
      if (linkL) {
        ctx.save();
        ctx.globalAlpha = 0.28;
        ctx.strokeStyle = f.tetherWarden ? '#ffe08a' : '#bfe8e8';
        ctx.lineWidth = 1.2;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(linkL.x - cam.x, linkL.y - cam.y);
        ctx.stroke();
        ctx.restore();
      }

      ctx.save();
      ctx.translate(px, py);
      // 词缀预警环：画在鱼体之下、旋转缩放之前，世界半径精确可读
      if (f.kind === 'elite' && f.affix) this._drawAffixTell(ctx, f);
      ctx.rotate(f.angle);
      ctx.scale(f.scale, f.scale);
      // 形体预警：起手时身体压扁/拉长（不靠光晕）；鱼自己"变姿势"才是可读的前摇
      if (f.tel > 0.05) {
        const tk = f.tel;
        if (f.kind === 'swift') ctx.scale(1 + tk * 0.12, 1 - tk * 0.16);
        else if (f.kind === 'armored') ctx.scale(1 + tk * 0.08, 1 - tk * 0.1);
        else if (f.kind === 'angler') ctx.scale(1 + tk * 0.06, 1 + tk * 0.09);
        else ctx.scale(1 - tk * 0.05, 1 + tk * 0.07);
      }
      ctx.globalAlpha = clamp(submerge, 0.58, 0.96);

      const r = f.radius;
      const look = KIND_LOOK[f.kind];
      // 冻结：淡蓝冰壳，读得出"被静滞网定住了"
      if (f.frozenT > 0) {
        ctx.globalAlpha = 0.55;
        ctx.strokeStyle = '#bfe0ff';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.35, 0, TWO_PI);
        ctx.stroke();
        ctx.globalAlpha = 0.18;
        ctx.fillStyle = '#bfe0ff';
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.35, 0, TWO_PI);
        ctx.fill();
        ctx.globalAlpha = clamp(submerge, 0.58, 0.96);
      }
      // 精英：先铺一层大范围气息，再画词缀/本体；体型与光晕都要压过普通鱼
      if (f.elite) {
        const ring = f.affix && CONFIG.fish.affixes[f.affix] ? CONFIG.fish.affixes[f.affix].ring : '#ffd67a';
        if (this._fx >= 1) {
          const pulse = 0.5 + 0.5 * Math.sin(f.wobble * 0.75);
          ctx.save();
          // P21-12：压掉大面积椭圆光晕（旧版像一块重复光斑），只留一圈可读的词缀环
          ctx.globalAlpha *= 0.06 + pulse * 0.04;
          ctx.fillStyle = ring;
          ctx.beginPath();
          ctx.ellipse(0, 0, r * 2.05, r * 1.16, 0, 0, TWO_PI);
          ctx.fill();
          ctx.restore();
        }
        ctx.save();
        ctx.globalAlpha = clamp(submerge, 0.58, 0.96) * 0.9;
        ctx.strokeStyle = ring;
        ctx.lineWidth = f.affix ? 2.2 : 1.8;
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.68, 0, TWO_PI);
        ctx.stroke();
        // 第二道断续弧：远看是光环，不是普通鱼的高光边
        ctx.globalAlpha *= 0.5;
        const spin = f.wobble * 0.35;
        for (let i = 0; i < 3; i++) {
          const a0 = spin + i * 2.09;
          ctx.beginPath();
          ctx.arc(0, 0, r * 2.04, a0, a0 + 1.15);
          ctx.stroke();
        }
        if (f.affix === 'splitter') {
          ctx.globalAlpha *= 0.55;
          ctx.beginPath();
          ctx.arc(0, 0, r * 2.24, 0, TWO_PI);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 迅捷词缀：拖出冷光尾迹，读"它比我快"；减速后尾迹变短
      if (f.affix === 'swift') {
        const len = f.slowT > 0 ? 0.9 : 1.7;
        ctx.globalAlpha *= 0.55;
        ctx.strokeStyle = '#7fe0ff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-r * 1.4, 0);
        ctx.lineTo(-r * (1.4 + len * 1.6), 0);
        ctx.stroke();
        ctx.globalAlpha = clamp(submerge, 0.58, 0.96);
      }

      // 九种敌鱼全部使用各自的 Meowa 成品剪影；找不到贴图时退回下面的矢量画法
      // P21-06 新精英使用独立形体绘制，不借用旧精英贴图（不换皮）
      const art = this.artFish !== false && look && look.art && images && images.get(look.art)
        && !(f.kind === 'elite' && NEW_ELITE_AFFIXES[f.affix]);
      if (art && typeof art === 'object') {
        this._drawFishArt(ctx, f, r, art, look);
      } else {

      if (f.kind === 'swift') {
        this._drawSwift(ctx, f, r);
      } else if (f.kind === 'puffer') {
        this._drawPuffer(ctx, f, r);
      } else if (f.kind === 'poison') {
        this._drawPoison(ctx, f, r);
      } else if (f.kind === 'eel') {
        this._drawEel(ctx, f, r);
      } else if (f.kind === 'angler') {
        this._drawAngler(ctx, f, r);
      } else if (f.kind === 'herring') {
        this._drawHerring(ctx, f, r);
      } else if (f.kind === 'rammer') {
        this._drawRammer(ctx, f, r);
      } else if (f.kind === 'siphon') {
        this._drawSiphon(ctx, f, r);
      } else if (f.kind === 'herald') {
        this._drawHerald(ctx, f, r);
      } else if (f.kind === 'armored') {
        // 铁甲鱼：宽体六边盾甲 + 黄铜包边，远看是「一块会动的甲板」而不是纺锤鱼
        const hit = this._hitOn(f);
        const wag = Math.sin(f.wobble * 0.7) * 0.5;
        const dash = f.mode === 'dash';
        // 短尾扇
        ctx.beginPath();
        ctx.moveTo(-r * 1.45, 0);
        ctx.lineTo(-r * 2.05, -r * 0.5 + wag * r * 0.2);
        ctx.lineTo(-r * 2.05, r * 0.5 + wag * r * 0.2);
        ctx.closePath();
        ctx.fillStyle = hit ? '#7a3232' : '#1a262c';
        ctx.fill();
        // 六边盾甲：平头 + 宽肩 + 收尾，宽高比约 2:1
        ctx.beginPath();
        ctx.moveTo(r * 1.62, 0);
        ctx.lineTo(r * 0.95, -r * 0.82);
        ctx.lineTo(-r * 0.5, -r * 0.9);
        ctx.lineTo(-r * 1.5, -r * 0.55);
        ctx.lineTo(-r * 1.5, r * 0.55);
        ctx.lineTo(-r * 0.5, r * 0.9);
        ctx.lineTo(r * 0.95, r * 0.82);
        ctx.closePath();
        ctx.fillStyle = hit ? '#8a3a3a' : '#28343c';
        ctx.fill();
        // 黄铜包边：识别色，暗海里最醒目的一条硬边
        ctx.strokeStyle = hit ? '#ffd0d0' : (dash ? '#ffe0a0' : 'rgba(184,154,90,0.85)');
        ctx.lineWidth = dash ? 2 : 1.4;
        ctx.stroke();
        // 三道横向甲片：一次路径描边
        ctx.strokeStyle = hit ? '#ffd0d0' : 'rgba(150,175,180,0.45)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        for (let i = -1; i <= 1; i++) {
          const cx = i * r * 0.42, a0 = -Math.PI * 0.46, a1 = Math.PI * 0.46;
          ctx.moveTo(cx + r * 0.15 * Math.cos(a0), r * 0.78 * Math.sin(a0));
          ctx.ellipse(cx, 0, r * 0.15, r * 0.78, 0, a0, a1);
        }
        ctx.stroke();
        // 铆钉：一次路径填充
        ctx.fillStyle = hit ? '#ffd0d0' : 'rgba(216,185,120,0.8)';
        ctx.beginPath();
        for (let i = -1; i <= 1; i++) {
          const cx = i * r * 0.42, cy = -r * 0.66, rr = r * 0.055;
          ctx.moveTo(cx + rr, cy);
          ctx.arc(cx, cy, rr, 0, TWO_PI);
        }
        ctx.fill();
        // 平头撞角：冲刺时亮起，读成「要撞过来了」
        ctx.strokeStyle = hit ? '#ffd0d0' : (dash ? '#ffd98e' : 'rgba(200,225,230,0.3)');
        ctx.lineWidth = dash ? 2.2 : 1.2;
        ctx.beginPath();
        ctx.moveTo(r * 1.6, 0);
        ctx.lineTo(r * 0.95, -r * 0.5);
        ctx.moveTo(r * 1.6, 0);
        ctx.lineTo(r * 0.95, r * 0.5);
        ctx.stroke();
      } else if (f.kind === 'elite' && NEW_ELITE_AFFIXES[f.affix]) {
        this._drawNewElite(ctx, f, r);
      } else if (f.kind === 'elite') {
        this._drawElite(ctx, f, r);
      } else {
        // 未知鱼种兜底：基础鱼剪影（分叉尾 + 背鳍）
        const hit = this._hitOn(f);
        const wag = Math.sin(f.wobble) * 0.5;
        ctx.beginPath();
        ctx.moveTo(-r * 1.1, 0);
        ctx.lineTo(-r * 1.72, -r * 0.48 + wag * r * 0.3);
        ctx.lineTo(-r * 1.72, r * 0.48 + wag * r * 0.3);
        ctx.closePath();
        ctx.fillStyle = hit ? '#7a3232' : '#0c161e';
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 1.25, r * 0.62, 0, 0, TWO_PI);
        ctx.fillStyle = hit ? '#8a3a3a' : '#101d26';
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(-r * 0.2, -r * 0.58);
        ctx.lineTo(r * 0.05, -r * 0.92);
        ctx.lineTo(r * 0.32, -r * 0.54);
        ctx.closePath();
        ctx.fillStyle = hit ? ART.coral : ART.ink;
        ctx.fill();
      }

      // 幽光眼：按鱼种给不同色相；自行画眼的鱼种（河豚/毒刺/电鳗/鮟鱇/精英）不重复叠
      if (f.kind === 'common' || f.kind === 'swift' || f.kind === 'armored' || f.kind === 'herring') {
        const eyeTint = f.kind === 'armored' ? 'rgba(255,207,122,0.9)'
          : f.kind === 'herring' ? 'rgba(223,244,255,0.9)'
            : 'rgba(140,220,200,0.85)';
        ctx.fillStyle = this._hitOn(f) ? '#ffd0d0' : eyeTint;
        ctx.beginPath();
        ctx.arc(r * 0.62, -r * 0.18, r * 0.12, 0, TWO_PI);
        ctx.fill();
      }
      }

      // P21-08 受击闪白：所有敌鱼统一在受击帧叠一层白剪影（60ms 内衰减，低档仍保留）
      if (this._hitOn(f)) {
        const hk = Math.max(0, Math.min(1, f.hitFlash || 0));
        ctx.save();
        ctx.globalAlpha = 0.62 * hk;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 1.32, r * 0.76, 0, 0, TWO_PI);
        ctx.fill();
        if (f.kind === 'elite' || f.kind === 'rammer' || f.kind === 'siphon' || f.kind === 'herald') {
          ctx.globalAlpha = 0.42 * hk;
          ctx.beginPath();
          ctx.ellipse(0, 0, r * 1.7, r * 1.1, 0, 0, TWO_PI);
          ctx.fill();
        }
        ctx.restore();
      }
      // 电鳗的电弧 / 鮟鱇的诱灯脉冲（世界坐标，需先还原旋转）
      ctx.restore();

      // 电鳗蓄电：水面沿锁定方向拱起两道水纹（形体/水面预警，不用光晕）
      if (f.kind === 'eel' && f.zapCharge > 0) {
        const E = FISH_BEHAVIOR.eel;
        const k = 1 - f.zapCharge / E.charge;
        const len = E.range * (0.3 + k * 0.7);
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(f.zapAng);
        ctx.globalAlpha = 0.28 + 0.35 * k;
        ctx.strokeStyle = '#bfe8ec';
        ctx.lineWidth = 1.2;
        for (let s = -1; s <= 1; s += 2) {
          ctx.beginPath();
          ctx.moveTo(r * 1.2, s * r * 0.28);
          ctx.quadraticCurveTo(len * 0.45, s * (r * 0.5 + 3), len, s * r * 0.16);
          ctx.stroke();
        }
        // 尾部绷紧：尾鳍高频抖动的水纹
        ctx.globalAlpha *= 0.7;
        ctx.beginPath();
        ctx.moveTo(-r * 1.4, -r * 0.3);
        ctx.quadraticCurveTo(-r * 2.2, 0, -r * 1.4, r * 0.3);
        ctx.stroke();
        ctx.restore();
      }

      // 铁甲 / 硬壳顶盾：正面金色护盾弧，读成"现在打不动，等它落盾"
      if (f.brace > 0) {
        ctx.save();
        const shieldCol = f.kind === 'elite' ? '#ffe3a2' : '#ffd98e';
        ctx.globalAlpha = 0.5 + 0.3 * Math.sin(f.wobble * 10);
        ctx.strokeStyle = shieldCol;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(px, py, r * 1.7, f.angle - 0.95, f.angle + 0.95);
        ctx.stroke();
        // 盾面细纹
        ctx.globalAlpha *= 0.55;
        ctx.lineWidth = 1;
        for (let i = -1; i <= 1; i++) {
          const a = f.angle + i * 0.5;
          ctx.beginPath();
          ctx.moveTo(px + Math.cos(a) * r * 0.7, py + Math.sin(a) * r * 0.7);
          ctx.lineTo(px + Math.cos(a) * r * 1.65, py + Math.sin(a) * r * 1.65);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 铁甲正面顶：船首方向压出两道水墙，读成"它正对着我顶过来"
      if (f.kind === 'armored' && f.press > 0) {
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(f.angle);
        ctx.globalAlpha = 0.35;
        ctx.strokeStyle = '#d8e8e6';
        ctx.lineWidth = 1.6;
        for (let s = -1; s <= 1; s += 2) {
          ctx.beginPath();
          ctx.moveTo(r * 1.5, s * r * 0.5);
          ctx.quadraticCurveTo(r * 2.3, s * r * 0.95, r * 3.1, s * r * 0.55);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 梭鱼冲锋：水面拖出一条直线尾浪（预判方向），不是光晕
      if (f.kind === 'swift' && f.mode === 'windup') {
        const SB = FISH_BEHAVIOR.swift;
        const k = 1 - Math.max(0, f.modeT) / SB.chargeWindup;
        const ang = f.dashAng || f.angle;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(ang);
        ctx.globalAlpha = 0.2 + 0.4 * k;
        ctx.strokeStyle = '#c8eef2';
        ctx.lineWidth = 1.2 + k * 1.6;
        for (let s = -1; s <= 1; s += 2) {
          ctx.beginPath();
          ctx.moveTo(r * 0.6, s * r * 0.5);
          ctx.quadraticCurveTo(SB.chargeRange * 0.5, s * (r * 0.9 + k * 6), SB.chargeRange, s * r * 0.22);
          ctx.stroke();
        }
        ctx.restore();
      }
      // 冲刺前摇：身后 V 形水纹收紧（形体/水面预警，不用光圈）
      if (f.mode === 'windup' && f.kind !== 'swift') {
        const dur = DASH_WINDUP;
        const k = clamp(1 - f.modeT / dur, 0, 1);
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(f.angle);
        ctx.globalAlpha = 0.16 + 0.3 * k;
        ctx.strokeStyle = '#d8eef0';
        ctx.lineWidth = 1.1 + k;
        for (let s = -1; s <= 1; s += 2) {
          ctx.beginPath();
          ctx.moveTo(-r * 0.8, s * r * 0.5);
          ctx.quadraticCurveTo(-r * (1.8 + k * 0.8), s * r * 1.1, -r * (2.6 + k * 1.2), s * r * 0.8);
          ctx.stroke();
        }
        ctx.restore();
      }
      if (f.kind === 'eel' && f.zapFlash > 0) {
        ctx.save();
        ctx.globalAlpha = f.zapFlash * 0.8;
        ctx.strokeStyle = '#9fe8ff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        const x0 = f.x - cam.x, y0 = f.y - cam.y;
        const x1 = f.zapX - cam.x, y1 = f.zapY - cam.y;
        for (let i = 0; i <= 4; i++) {
          const t = i / 4;
          const jx = i === 0 || i === 4 ? 0 : (lrand() - 0.5) * 16;
          const jy = i === 0 || i === 4 ? 0 : (lrand() - 0.5) * 16;
          if (i === 0) ctx.moveTo(x0 + jx, y0 + jy); else ctx.lineTo(x0 + (x1 - x0) * t + jx, y0 + (y1 - y0) * t + jy);
        }
        ctx.stroke();
        ctx.restore();
      }
      if (f.kind === 'angler' && (f.lureCharge > 0 || f.pulse > 0)) {
        const lure = CONFIG.fish.kinds.angler.lure;
        ctx.save();
        if (f.lureCharge > 0) {
          // 蓄力：敌方危险圈（红虚线 + 斜纹 + 呼吸）+ 旋转涡纹，玩家能立刻读出"它在拉我"
          dangerDisc(ctx, px, py, lure.radius, lure.radius, {
            t: f.wobble || 0, phase: 0.4, lw: 2.2, hatchGap: 9, alpha: 0.78,
          });
          ctx.globalAlpha = 0.5 + 0.22 * Math.sin(f.wobble * 3);
          ctx.strokeStyle = WARN.danger;
          ctx.lineWidth = 2;
          for (let i = 0; i < 3; i++) {
            const a0 = f.wobble * 1.2 + i * 2.09;
            ctx.beginPath();
            ctx.arc(px, py, lure.radius, a0, a0 + 1.1);
            ctx.stroke();
          }
        } else {
          // 释放：收缩的涡纹作为已生效的视觉回执
          ctx.globalAlpha = f.pulse * 0.35;
          ctx.strokeStyle = '#c8dde0';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(px, py, (1 - f.pulse) * lure.radius, 0, TWO_PI);
          ctx.stroke();
        }
        ctx.restore();
      }
      // 鮟鱇墨汁/召唤起手：口前水面被吸出细纹，身体鼓起（形体预警）
      if (f.kind === 'angler' && (f.inkCharge > 0 || f.summonCharge > 0)) {
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(f.angle);
        ctx.globalAlpha = 0.45 + 0.3 * f.tel;
        ctx.strokeStyle = WARN.danger;
        ctx.lineWidth = 1.8;
        for (let i = 0; i < 3; i++) {
          const rr = r * (1.4 + i * 0.45);
          ctx.beginPath();
          ctx.arc(r * 0.7, 0, rr, -0.7, 0.7);
          ctx.stroke();
        }
        ctx.restore();
      }
      // P18-B4 新敌人预警：裂礁鱼直线冲撞道 / 潮喷贝落点圈 / 鸣潮鱼支援脉冲圈
      if (f.kind === 'rammer' && (f.rushWindup > 0 || f.rushT > 0)) {
        const R = FISH_AI.rammer;
        const charging = f.rushWindup > 0;
        const k = charging ? 1 - f.rushWindup / R.windup : 1;
        const len = charging ? R.range * 0.95 * k : R.range * 0.95;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(f.rushAng || 0);
        ctx.globalAlpha = charging ? 0.2 + 0.35 * k : 0.5;
        ctx.strokeStyle = charging ? '#ffd0a0' : '#ffe8c8';
        ctx.lineWidth = 1.4;
        for (const s of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(r * 0.8, s * r * 0.55);
          ctx.lineTo(len, s * r * 0.55);
          ctx.stroke();
        }
        ctx.globalAlpha *= 0.7;
        ctx.setLineDash([10, 12]);
        ctx.beginPath();
        ctx.moveTo(r * 0.8, 0);
        ctx.lineTo(len, 0);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }
      if (f.kind === 'siphon' && f.siphonCharge > 0) {
        const S = FISH_AI.siphon;
        const k = 1 - f.siphonCharge / S.charge;
        const tx = f.siphonTx - cam.x, ty = f.siphonTy - cam.y;
        ctx.save();
        ctx.globalAlpha = 0.24 + 0.32 * k;
        ctx.strokeStyle = '#9fe8ff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(tx, ty, S.radius, S.radius * 0.78, 0, 0, TWO_PI);
        ctx.stroke();
        ctx.globalAlpha *= 0.55;
        ctx.beginPath();
        ctx.ellipse(tx, ty, S.radius * (1 - k * 0.45), S.radius * (1 - k * 0.45) * 0.78, 0, 0, TWO_PI);
        ctx.stroke();
        ctx.restore();
      }
      if (f.kind === 'herald' && (f.empowerCharge > 0 || f.empowerPulse > 0)) {
        const H = FISH_AI.herald;
        ctx.save();
        if (f.empowerCharge > 0) {
          const k = 1 - f.empowerCharge / H.charge;
          ctx.globalAlpha = 0.16 + 0.26 * k;
          ctx.strokeStyle = '#b8f0a8';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(px, py, H.pulseRadius * (0.35 + 0.65 * k), 0, TWO_PI);
          ctx.stroke();
          // 支援连线：让玩家一眼读出"它在奶哪几条鱼"
          ctx.globalAlpha = 0.22 + 0.2 * k;
          ctx.lineWidth = 1;
          let links = 0;
          for (const o of this.fishes) {
            if (o === f || o.dead || links >= 6) continue;
            const ddx = o.x - f.x, ddy = o.y - f.y;
            if (ddx * ddx + ddy * ddy > H.pulseRadius * H.pulseRadius) continue;
            ctx.beginPath();
            ctx.moveTo(px, py);
            ctx.lineTo(o.x - cam.x, o.y - cam.y);
            ctx.stroke();
            links++;
          }
        } else {
          const k = f.empowerPulse / 0.6;
          ctx.globalAlpha = 0.45 * k;
          ctx.strokeStyle = '#c8ffb0';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(px, py, H.pulseRadius * (1.08 - 0.35 * k), 0, TWO_PI);
          ctx.stroke();
        }
        ctx.restore();
      }
      // 被动/敌人状态标记：藤壶（被撞后易伤）、鸣潮支援（加速）、僵直
      if (f.barnacleT > 0) {
        ctx.save();
        ctx.globalAlpha = 0.75;
        ctx.strokeStyle = '#d8c08a';
        ctx.lineWidth = 1.4;
        for (let i = -1; i <= 1; i++) {
          ctx.beginPath();
          ctx.arc(px + i * r * 0.55, py + (i === 0 ? -r * 0.85 : r * 0.1), r * 0.24, Math.PI * 0.15, Math.PI * 0.95);
          ctx.stroke();
        }
        ctx.restore();
      }
      if (f.empowerT > 0) {
        ctx.save();
        ctx.globalAlpha = 0.55 + 0.2 * Math.sin(f.wobble * 4);
        ctx.strokeStyle = '#b8f0a8';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(px, py, r * 1.62, 0, TWO_PI);
        ctx.stroke();
        ctx.restore();
      }
      if (f.stunT > 0) {
        ctx.save();
        ctx.globalAlpha = 0.85;
        ctx.strokeStyle = '#ffe08a';
        ctx.lineWidth = 1.6;
        const a = f.wobble * 1.8;
        for (let i = 0; i < 3; i++) {
          const aa = a + i * 2.094;
          ctx.beginPath();
          ctx.arc(px + Math.cos(aa) * r * 1.25, py - r * 1.35 + Math.sin(aa) * 4, 2.4, 0, TWO_PI);
          ctx.stroke();
        }
        ctx.restore();
      }
      if (f.kind === 'puffer' && f.puff > 0.08) {
        // 引信警示：敌方危险圈（红虚线 + 斜纹 + 呼吸）+ 水面翻滚气泡，越满越密
        const P = CONFIG.fish.kinds.puffer.puff;
        ctx.save();
        dangerDisc(ctx, px, py, P.radius, P.radius * 0.82, {
          t: f.wobble || 0, phase: 1.1, lw: 2.2, hatchGap: 8, alpha: 0.68 + 0.32 * f.puff,
        });
        const n = 6 + Math.round(f.puff * 14);
        ctx.globalAlpha = 0.35 + f.puff * 0.3;
        ctx.strokeStyle = WARN.hatch;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        for (let i = 0; i < n; i++) {
          const a = i * 2.399 + f.wobble * 0.3;
          const rr = P.radius * (0.35 + ((i * 0.618) % 0.55));
          const bx = px + Math.cos(a) * rr, by = py + Math.sin(a) * rr * 0.8;
          const br = 1.6 + (i % 3) * 0.9;
          ctx.moveTo(bx + br, by);
          ctx.arc(bx, by, br, 0, TWO_PI);
        }
        ctx.stroke();
        ctx.restore();
      }
    }

    // 水面封锁区（沸水 / 墨区）：画在鱼群之下，只改水面观感，不挡剪影
    for (const z of this.zones) {
      const px = z.x - cam.x, py = z.y - cam.y;
      if (px < -z.r || px > cam.viewW + z.r || py < -z.r || py > cam.viewH + z.r) continue;
      const k = clamp(z.t / (z.max || 1), 0, 1);
      const elapsed = (z.max || 1) - z.t;
      ctx.save();
      if (z.type === 'ink') {
        // 墨区：敌方危险圈（红虚线 + 斜纹 + 呼吸）+ 深墨底 + 墨丝（敌方封锁区一眼可辨）
        dangerDisc(ctx, px, py, z.r, z.r * 0.78, {
          t: elapsed, phase: 0.3, lw: 2.4, hatchGap: 11, alpha: 0.72 + 0.28 * k,
        });
        ctx.globalAlpha = 0.18 * k + 0.10;
        ctx.fillStyle = '#0A1416';
        ctx.beginPath();
        ctx.ellipse(px, py, z.r * 0.94, z.r * 0.73, 0, 0, TWO_PI);
        ctx.fill();
        ctx.globalAlpha = 0.55 * k + 0.25;
        ctx.strokeStyle = artHexA(ART.ink, 0.9);
        ctx.lineWidth = 1.8;
        for (let i = 0; i < 5; i++) {
          const a = i * 1.257 + 0.4;
          ctx.beginPath();
          ctx.moveTo(px + Math.cos(a) * z.r * 0.72, py + Math.sin(a) * z.r * 0.6);
          ctx.quadraticCurveTo(px + Math.cos(a + 0.2) * z.r * 1.08, py + Math.sin(a + 0.2) * z.r * 0.9,
            px + Math.cos(a + 0.35) * z.r * 1.24, py + Math.sin(a + 0.35) * z.r * 0.98);
          ctx.stroke();
        }
      } else if (z.type === 'press') {
        // 潮喷贝逆流封控区：浅蓝外圈 + 向外箭头（只拖慢/外推，不伤血）
        ctx.globalAlpha = 0.2 * k + 0.1;
        ctx.fillStyle = '#3a7a88';
        ctx.beginPath();
        ctx.ellipse(px, py, z.r, z.r * 0.78, 0, 0, TWO_PI);
        ctx.fill();
        ctx.globalAlpha = 0.5 * k + 0.22;
        ctx.strokeStyle = '#bfeef5';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(px, py, z.r, z.r * 0.78, 0, 0, TWO_PI);
        ctx.stroke();
        ctx.globalAlpha *= 0.75;
        for (let i = 0; i < 6; i++) {
          const a = i * 1.047 + (z.max - z.t) * 0.8;
          const r0 = z.r * 0.35, r1 = z.r * 0.75;
          const ax = px + Math.cos(a) * r0, ay = py + Math.sin(a) * r0 * 0.78;
          const bx = px + Math.cos(a) * r1, by = py + Math.sin(a) * r1 * 0.78;
          ctx.beginPath();
          ctx.moveTo(ax, ay);
          ctx.lineTo(bx, by);
          ctx.moveTo(bx, by);
          ctx.lineTo(bx - Math.cos(a - 0.35) * 7, by - Math.sin(a - 0.35) * 5);
          ctx.moveTo(bx, by);
          ctx.lineTo(bx - Math.cos(a + 0.35) * 7, by - Math.sin(a + 0.35) * 5);
          ctx.stroke();
        }
      } else {
        // 沸水：敌方危险圈（红虚线 + 斜纹 + 呼吸）+ 纸白气泡（和玩家暖色火圈彻底分开）
        dangerDisc(ctx, px, py, z.r, z.r * 0.8, {
          t: elapsed, phase: 0.9, lw: 2.4, hatchGap: 11, alpha: 0.72 + 0.28 * k,
        });
        ctx.globalAlpha = 0.55 * k + 0.25;
        ctx.strokeStyle = WARN.hatch;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        for (let i = 0; i < 14; i++) {
          const a = i * 2.399 + elapsed * 0.9;
          const rr = z.r * (0.2 + ((i * 0.618) % 0.72));
          const bx = px + Math.cos(a) * rr, by = py + Math.sin(a) * rr * 0.78;
          const br = 1.6 + ((i + Math.floor(elapsed * 6)) % 3) * 1.2;
          ctx.moveTo(bx + br, by);
          ctx.arc(bx, by, br, 0, TWO_PI);
        }
        ctx.stroke();
      }
      ctx.restore();
    }

    // 敌方远程投射物：统一为朱砂描边的锯齿墨团 / 三角尖刺（与 P19-08 危险语言接上），
    // 低画质档同样绘制，不再用椭圆光球。
    for (const b of this.projectiles) {
      const px = b.x - cam.x, py = b.y - cam.y;
      if (px < -40 || px > cam.viewW + 40 || py < -40 || py > cam.viewH + 40) continue;
      const ang = Math.atan2(b.vy, b.vx);
      enemyBullet(ctx, px, py, ang, b.r, b.type, sea ? sea.time : 0);
    }
  }

  // 裂礁鱼：宽楔形重甲 + 双前额撞角；前摇时身体后压，冲撞时角尖发亮
  _drawRammer(ctx, f, r) {
    const hit = f.hitFlash > 0;
    const wag = Math.sin(f.wobble * 0.7) * 0.45;
    const rush = f.rushT > 0;
    const wind = f.rushWindup > 0;
    const stun = f.stunT > 0;
    // 尾扇
    ctx.beginPath();
    ctx.moveTo(-r * 1.25, 0);
    ctx.lineTo(-r * 2.05, -r * 0.62 + wag * r * 0.25);
    ctx.lineTo(-r * 1.7, 0);
    ctx.lineTo(-r * 2.05, r * 0.62 + wag * r * 0.25);
    ctx.closePath();
    ctx.fillStyle = hit ? ART.coral : ART.woodDark;
    ctx.fill();
    // 宽楔形躯干（比铁甲更尖、更靠前）
    ctx.beginPath();
    ctx.moveTo(r * 1.78, 0);
    ctx.lineTo(r * 0.86, -r * 0.72);
    ctx.lineTo(-r * 0.55, -r * 0.86);
    ctx.lineTo(-r * 1.5, -r * 0.42);
    ctx.lineTo(-r * 1.5, r * 0.42);
    ctx.lineTo(-r * 0.55, r * 0.86);
    ctx.lineTo(r * 0.86, r * 0.72);
    ctx.closePath();
    ctx.fillStyle = hit ? ART.coral : (stun ? ART.slate : ART.wood);
    ctx.fill();
    inkStroke(ctx, 2.4, ART.ink);
    // 木刻排线
    ctx.strokeStyle = artHexA(ART.ink, 0.5);
    ctx.lineWidth = 1.1;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(r * 0.5 + i * r * 0.2, r * 0.35);
      ctx.lineTo(r * 0.72 + i * r * 0.2, r * 0.66);
      ctx.stroke();
    }
    // 背脊甲片
    ctx.strokeStyle = hit ? ART.paperLight : artHexA(ART.amber, 0.78);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(r * 0.7, -r * 0.56);
    ctx.lineTo(-r * 0.5, -r * 0.68);
    ctx.lineTo(-r * 1.3, -r * 0.34);
    ctx.stroke();
    // 双前额撞角：冲撞/蓄力时亮起
    ctx.strokeStyle = hit ? ART.paperLight : (rush ? ART.amberLight : wind ? ART.brass || ART.amber : artHexA(ART.paper, 0.62));
    ctx.lineWidth = rush ? 2.6 : 1.6;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(r * 1.3, s * r * 0.34);
      ctx.lineTo(r * 2.15, s * r * 0.5);
      ctx.stroke();
    }
    // 眼
    ctx.fillStyle = stun ? ART.slateLight : (hit ? ART.paperLight : ART.amberLight);
    ctx.beginPath();
    ctx.arc(r * 0.92, -r * 0.22, r * 0.11, 0, TWO_PI);
    ctx.fill();
    if (wind) {
      ctx.save();
      ctx.globalAlpha = 0.55;
      ctx.strokeStyle = ART.amberLight;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.5, 0, TWO_PI);
      ctx.stroke();
      ctx.restore();
    }
  }

  // 潮喷贝：厚壳 + 喷口；蓄力时壳缝张开（形体预警）
  _drawSiphon(ctx, f, r) {
    const hit = f.hitFlash > 0;
    const charge = f.siphonCharge > 0;
    // 扇形贝壳
    ctx.beginPath();
    ctx.moveTo(-r * 1.2, 0);
    ctx.quadraticCurveTo(-r * 0.4, -r * 1.1, r * 1.15, -r * 0.5);
    ctx.quadraticCurveTo(r * 1.5, 0, r * 1.15, r * 0.5);
    ctx.quadraticCurveTo(-r * 0.4, r * 1.1, -r * 1.2, 0);
    ctx.closePath();
    ctx.fillStyle = hit ? ART.coral : '#1E5556';
    ctx.fill();
    inkStroke(ctx, 2.4, ART.ink);
    // 壳纹
    ctx.strokeStyle = hit ? ART.paperLight : artHexA(ART.paper, 0.62);
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 4; i++) {
      const a = -0.75 + i * 0.5;
      ctx.beginPath();
      ctx.moveTo(-r * 1.1, 0);
      ctx.quadraticCurveTo(r * 0.1, Math.sin(a) * r * 0.9, r * 1.1, Math.sin(a) * r * 0.62);
      ctx.stroke();
    }
    // 喷口（蓄力时张开）
    const open = charge ? 1.15 : 0.85;
    ctx.fillStyle = hit ? ART.coral : ART.ink;
    ctx.beginPath();
    ctx.ellipse(r * 1.25, 0, r * 0.36 * open, r * 0.42, 0, 0, TWO_PI);
    ctx.fill();
    ctx.strokeStyle = charge ? ART.amberLight : artHexA(ART.paper, 0.62);
    ctx.lineWidth = charge ? 2 : 1.3;
    ctx.stroke();
    // 水珠/眼
    ctx.fillStyle = charge ? ART.paperLight : ART.verdigLight;
    ctx.beginPath();
    ctx.arc(r * 0.45, -r * 0.25, r * 0.12, 0, TWO_PI);
    ctx.fill();
  }

  // 鸣潮鱼：细长鱼身 + 头冠共鸣鳍；蓄力时头冠张开并泛绿光
  _drawHerald(ctx, f, r) {
    const hit = f.hitFlash > 0;
    const wag = Math.sin(f.wobble * 1.3) * 0.5;
    const charge = f.empowerCharge > 0;
    // 叉尾
    ctx.beginPath();
    ctx.moveTo(-r * 1.05, 0);
    ctx.lineTo(-r * 1.85, -r * 0.55 + wag * r * 0.3);
    ctx.lineTo(-r * 1.45, 0);
    ctx.lineTo(-r * 1.85, r * 0.55 + wag * r * 0.3);
    ctx.closePath();
    ctx.fillStyle = hit ? ART.coral : ART.tide;
    ctx.fill();
    // 躯干
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.35, r * 0.58, 0, 0, TWO_PI);
    ctx.fillStyle = hit ? ART.coral : '#1F5A4C';
    ctx.fill();
    ctx.strokeStyle = hit ? ART.paperLight : artHexA(ART.paper, 0.55);
    ctx.lineWidth = 2.2;
    ctx.stroke();
    // 头冠共鸣鳍
    const spread = charge ? 1.35 : 1;
    ctx.fillStyle = hit ? ART.coral : (charge ? ART.verdigLight : ART.verdig);
    for (let i = 0; i < 3; i++) {
      const a = -0.55 + i * 0.55;
      const len = r * (1.1 + (i === 1 ? 0.35 : 0)) * spread;
      ctx.beginPath();
      ctx.moveTo(r * 0.65, 0);
      ctx.lineTo(r * 0.65 + Math.cos(a) * len, Math.sin(a) * len);
      ctx.lineTo(r * 0.85, Math.sin(a) * r * 0.2);
      ctx.closePath();
      ctx.fill();
    }
    // 鸣囊
    ctx.fillStyle = charge ? ART.amberLight : ART.verdigLight;
    ctx.beginPath();
    ctx.arc(r * 0.75, r * 0.18, r * (charge ? 0.28 : 0.18), 0, TWO_PI);
    ctx.fill();
    // 眼
    ctx.fillStyle = hit ? ART.paperLight : ART.paper;
    ctx.beginPath();
    ctx.arc(r * 0.95, -r * 0.18, r * 0.1, 0, TWO_PI);
    ctx.fill();
  }

  // 精英鲈：独立剪影（厚躯干 + 背脊棘冠 + 分叉尾 + 鳃线/齿光），
  // 词缀再叠加专属标记：硬壳金甲、迅捷青光、分裂虚影
  _drawElite(ctx, f, r) {
    const baseA = ctx.globalAlpha;
    const hit = this._hitOn(f);
    const wag = Math.sin(f.wobble) * 0.5;
    // 分裂：身后拖一个紫色虚影，先读成"不止一条"
    if (f.affix === 'splitter' && !hit) {
      ctx.save();
      ctx.globalAlpha = baseA * 0.22;
      ctx.translate(-r * 0.6, r * 0.2);
      this._eliteBody(ctx, r * 0.92, wag, false, '#3a2454', '#1e1230');
      ctx.restore();
    }
    this._eliteBody(ctx, r, wag, hit,
      f.affix === 'splitter' ? '#163A44' : '#103236',
      f.affix === 'splitter' ? '#0A1C24' : '#081A1E');
    // 背脊棘冠：精英的远距识别点
    ctx.fillStyle = hit ? ART.coral : ART.ink;
    for (let i = 0; i < 4; i++) {
      const x = r * (0.34 - i * 0.26);
      const h = r * (0.24 + 0.1 * Math.sin(i * 1.7 + 0.6));
      ctx.beginPath();
      ctx.moveTo(x - r * 0.09, -r * 0.5);
      ctx.lineTo(x + r * 0.04, -r * 0.5 - h);
      ctx.lineTo(x + r * 0.1, -r * 0.46);
      ctx.closePath();
      ctx.fill();
    }
    // 大嘴 + 齿光
    ctx.strokeStyle = hit ? '#ffd0d0' : 'rgba(150,210,220,0.5)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(r * 0.5, r * 0.12);
    ctx.quadraticCurveTo(r * 0.9, r * 0.2, r * 1.16, r * 0.02);
    ctx.stroke();
    ctx.fillStyle = 'rgba(235,250,252,0.75)';
    for (let i = 0; i < 3; i++) {
      const x = r * (0.82 + i * 0.12);
      const y = r * (0.12 - i * 0.02);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + r * 0.06, y);
      ctx.lineTo(x + r * 0.03, y + r * 0.08);
      ctx.closePath();
      ctx.fill();
    }
    // 双眼：比小鱼更大更亮
    ctx.globalAlpha = baseA * (0.75 + 0.2 * Math.sin(f.wobble * 2.4));
    for (const sx of [0.5, 0.3]) {
      ctx.fillStyle = 'rgba(150,240,255,0.28)';
      ctx.beginPath();
      ctx.arc(r * sx, -r * 0.2, r * 0.1, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#e8fdff';
      ctx.beginPath();
      ctx.arc(r * sx, -r * 0.2, r * 0.045, 0, TWO_PI);
      ctx.fill();
    }
    ctx.globalAlpha = baseA;
    // 鳃线
    ctx.strokeStyle = 'rgba(120,200,210,0.35)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(r * 0.14, -r * 0.02, r * 0.3, -0.7, 0.7);
    ctx.stroke();
    // 词缀专属
    if (f.affix === 'shell') {
      ctx.strokeStyle = 'rgba(255,214,120,0.55)';
      ctx.lineWidth = 1.6;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.ellipse(i * r * 0.3, 0, r * 0.16, r * 0.66, 0, 0, TWO_PI);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(255,232,170,0.5)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.1, r * 0.62, 0, -Math.PI * 0.82, -Math.PI * 0.18);
      ctx.stroke();
    } else if (f.affix === 'swift') {
      ctx.strokeStyle = 'rgba(140,232,255,0.75)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-r * 0.5, -r * 0.34);
      ctx.lineTo(-r * 1.5, -r * 0.5);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(140,232,255,0.4)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.02, r * 0.55, 0, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
    } else if (f.affix === 'splitter') {
      ctx.strokeStyle = 'rgba(216,168,255,0.6)';
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 3; i++) {
        const a = r * (0.1 + i * 0.22);
        ctx.beginPath();
        ctx.moveTo(a, -r * 0.3);
        ctx.lineTo(a + r * 0.12, -r * 0.1);
        ctx.lineTo(a, r * 0.08);
        ctx.stroke();
      }
    } else if (f.affix === 'venom') {
      ctx.fillStyle = 'rgba(159,232,106,0.72)';
      for (let i = 0; i < 4; i++) {
        const x = r * (0.34 - i * 0.24);
        ctx.beginPath();
        ctx.moveTo(x - r * 0.05, -r * 0.46);
        ctx.lineTo(x, -r * 0.68);
        ctx.lineTo(x + r * 0.05, -r * 0.46);
        ctx.closePath();
        ctx.fill();
      }
    } else if (f.affix === 'static') {
      ctx.strokeStyle = 'rgba(255,224,102,0.8)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-r * 0.36, -r * 0.14);
      ctx.lineTo(-r * 0.1, r * 0.04);
      ctx.lineTo(-r * 0.2, -r * 0.2);
      ctx.lineTo(r * 0.16, 0);
      ctx.stroke();
    } else if (f.affix === 'tidecaller') {
      ctx.strokeStyle = 'rgba(143,216,255,0.72)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.86, -0.9, 0.9);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.02, Math.PI - 0.75, Math.PI + 0.75);
      ctx.stroke();
    }
  }

  // 精英躯干/尾鳍/侧鳍的公共轮廓（分裂虚影复用同一套轮廓）
  _eliteBody(ctx, r, wag, hit, mid, low) {
    // 分叉尾
    ctx.beginPath();
    ctx.moveTo(-r * 1.02, 0);
    ctx.lineTo(-r * 1.95, -r * 0.6 + wag * r * 0.3);
    ctx.quadraticCurveTo(-r * 1.55, 0, -r * 1.95, r * 0.56 + wag * r * 0.3);
    ctx.closePath();
    ctx.fillStyle = hit ? ART.coral : (low || ART.ink);
    ctx.fill();
    // 侧鳍
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(r * 0.12, s * r * 0.46);
      ctx.lineTo(-r * 0.42, s * r * 0.86);
      ctx.lineTo(-r * 0.12, s * r * 0.44);
      ctx.closePath();
      ctx.fillStyle = hit ? ART.coral : ART.tide;
      ctx.fill();
    }
    // 躯干：纯色填充 + 背部亮带（原逐帧渐变会高频分配，是单帧尖峰来源之一）
    ctx.beginPath();
    ctx.moveTo(r * 1.22, 0);
    ctx.bezierCurveTo(r * 0.86, -r * 0.52, r * 0.12, -r * 0.68, -r * 0.55, -r * 0.44);
    ctx.quadraticCurveTo(-r * 0.9, -r * 0.24, -r * 0.92, 0);
    ctx.quadraticCurveTo(-r * 0.9, r * 0.24, -r * 0.55, r * 0.44);
    ctx.bezierCurveTo(r * 0.12, r * 0.68, r * 0.86, r * 0.52, r * 1.22, 0);
    ctx.closePath();
    ctx.fillStyle = hit ? ART.coral : (mid || '#123B3B');
    ctx.fill();
    ctx.save();
    ctx.globalAlpha *= 0.32;
    ctx.fillStyle = hit ? '#c06a6a' : '#3f7a88';
    ctx.beginPath();
    ctx.moveTo(r * 0.95, -r * 0.05);
    ctx.bezierCurveTo(r * 0.66, -r * 0.44, r * 0.15, -r * 0.55, -r * 0.5, -r * 0.38);
    ctx.quadraticCurveTo(-r * 0.2, -r * 0.1, r * 0.3, -r * 0.02);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    // 侧线
    ctx.strokeStyle = 'rgba(140,220,230,0.28)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-r * 0.7, r * 0.02);
    ctx.quadraticCurveTo(r * 0.1, r * 0.12, r * 0.9, r * 0.04);
    ctx.stroke();
  }

  // 精英词缀预警环（世界坐标半径，不随鱼体旋转/缩放）：
  //   毒棘=常驻绿色毒环；雷躯=黄圈蓄电；唤潮=蓝圈蓄召。低透明虚线，不盖弹道。
  _drawAffixTell(ctx, f) {
    const EB = FISH_BEHAVIOR.elite;
    const t = f.wobble || 0;
    ctx.save();
    if (f.affix === 'venom') {
      const r = EB.venomRadius;
      const flash = f.affixFlash || 0;
      ctx.globalAlpha = 0.20 + 0.10 * Math.sin(t * 1.6) + flash * 0.25;
      ctx.fillStyle = '#9fe86a';
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TWO_PI);
      ctx.fill();
      ctx.globalAlpha = 0.48 + flash * 0.3;
      ctx.strokeStyle = '#b8ff8a';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([7, 6]);
      ctx.lineDashOffset = -t * 7;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TWO_PI);
      ctx.stroke();
      ctx.setLineDash([]);
      // 毒环边缘的 3 枚毒滴，读成"毒素领域"而不是普通圈
      ctx.fillStyle = '#c8ff9a';
      for (let i = 0; i < 3; i++) {
        const a = t * 0.5 + i * 2.094;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * r, Math.sin(a) * r, 3.2, 0, TWO_PI);
        ctx.fill();
      }
    } else if (f.affix === 'static' && f.affixCharge > 0) {
      const r = EB.staticRadius;
      const k = clamp01(1 - f.affixCharge / EB.staticCharge);
      ctx.globalAlpha = 0.08 + 0.16 * k;
      ctx.fillStyle = '#ffe066';
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TWO_PI);
      ctx.fill();
      ctx.globalAlpha = 0.6 + 0.25 * k;
      ctx.strokeStyle = '#ffe066';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([9, 6]);
      ctx.lineDashOffset = t * 10;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TWO_PI);
      ctx.stroke();
      ctx.setLineDash([]);
      // 收缩内圈：缩到中心即放电
      ctx.globalAlpha = 0.55 + 0.3 * k;
      ctx.strokeStyle = '#fff3a8';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(5, r * (1 - k)), 0, TWO_PI);
      ctx.stroke();
      for (let i = 0; i < 6; i++) {
        const a = i * (Math.PI / 3) + t * 0.4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r * 0.94, Math.sin(a) * r * 0.94);
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        ctx.stroke();
      }
    } else if (f.affix === 'tidecaller' && f.affixCharge > 0) {
      const k = clamp01(1 - f.affixCharge / EB.tideSummonCharge);
      const r = 58 + 22 * k;
      ctx.globalAlpha = 0.22 + 0.22 * k;
      ctx.strokeStyle = '#8fd8ff';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([6, 5]);
      ctx.lineDashOffset = -t * 9;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TWO_PI);
      ctx.stroke();
      ctx.setLineDash([]);
      for (let i = 0; i < 3; i++) {
        const a = t * 0.9 + i * 2.094;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * (r + 7), Math.sin(a) * (r + 7));
        ctx.lineTo(Math.cos(a) * (r + 15), Math.sin(a) * (r + 15));
        ctx.stroke();
      }
    } else if (f.affix === 'warden') {
      const AI = NEW_ELITE_AI.warden;
      ctx.globalAlpha = 0.22 + 0.12 * Math.sin(t * 1.8);
      ctx.strokeStyle = '#ffe08a';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, (f.radius || 20) * 2.4, 0, TWO_PI);
      ctx.stroke();
      if (f.wardenCharge > 0) {
        const k = clamp01(1 - f.wardenCharge / AI.pulseCharge);
        ctx.globalAlpha = 0.14 + 0.2 * k;
        ctx.fillStyle = '#ffe08a';
        ctx.beginPath();
        ctx.arc(0, 0, AI.pulseRadius, 0, TWO_PI);
        ctx.fill();
        ctx.globalAlpha = 0.55 + 0.3 * k;
        ctx.strokeStyle = '#ffe08a';
        ctx.lineWidth = 2.2;
        ctx.setLineDash([9, 7]);
        ctx.lineDashOffset = -t * 10;
        ctx.beginPath();
        ctx.arc(0, 0, AI.pulseRadius, 0, TWO_PI);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(8, AI.pulseRadius * (1 - k)), 0, TWO_PI);
        ctx.stroke();
      }
    } else if (f.affix === 'bulwark') {
      const AI = NEW_ELITE_AI.bulwark;
      if (f.bulwarkCharge > 0) {
        const k = clamp01(1 - f.bulwarkCharge / AI.charge);
        const a0 = f.bulwarkAim - AI.coneHalf, a1 = f.bulwarkAim + AI.coneHalf;
        ctx.globalAlpha = 0.10 + 0.20 * k;
        ctx.fillStyle = '#9ad8ff';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, AI.coneRange, a0, a1);
        ctx.closePath();
        ctx.fill();
        ctx.globalAlpha = 0.55 + 0.3 * k;
        ctx.strokeStyle = '#bfeaff';
        ctx.lineWidth = 2.0;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, AI.coneRange * (0.35 + 0.65 * k), a0, a1);
        ctx.closePath();
        ctx.stroke();
        ctx.setLineDash([]);
      } else if (f.bulwarkExpose > 0) {
        const k = clamp01(f.bulwarkExpose / AI.exposeTime);
        ctx.globalAlpha = 0.35 + 0.35 * k;
        ctx.strokeStyle = '#ffd98e';
        ctx.lineWidth = 1.8;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(0, 0, (f.radius || 20) * 1.9 + 6 * (1 - k), 0, TWO_PI);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    } else if (f.affix === 'reaver') {
      const AI = NEW_ELITE_AI.reaver;
      if (f.reaverCharge > 0) {
        const k = clamp01(1 - f.reaverCharge / AI.charge);
        ctx.save();
        ctx.rotate(f.reaverAim || 0);
        ctx.globalAlpha = 0.12 + 0.18 * k;
        ctx.fillStyle = '#ff9a8a';
        ctx.fillRect(0, -AI.laneWidth * 0.5, AI.dashLen, AI.laneWidth);
        ctx.globalAlpha = 0.55 + 0.3 * k;
        ctx.strokeStyle = '#ffb8a8';
        ctx.lineWidth = 1.8;
        ctx.setLineDash([10, 6]);
        ctx.beginPath();
        ctx.moveTo(0, -AI.laneWidth * 0.5);
        ctx.lineTo(AI.dashLen, -AI.laneWidth * 0.5);
        ctx.moveTo(0, AI.laneWidth * 0.5);
        ctx.lineTo(AI.dashLen, AI.laneWidth * 0.5);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 0.35 + 0.35 * k;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(AI.dashLen * (0.35 + 0.65 * k), 0);
        ctx.stroke();
        ctx.restore();
      } else if (f.reaverDash > 0) {
        ctx.save();
        ctx.rotate(f.reaverAim || 0);
        ctx.globalAlpha = 0.4;
        ctx.strokeStyle = '#ff9a8a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-(f.radius || 20) * 4, 0);
        ctx.lineTo(-(f.radius || 20) * 0.5, 0);
        ctx.stroke();
        ctx.restore();
      } else if (f.reaverExpose > 0) {
        const k = clamp01(f.reaverExpose / AI.exposeTime);
        ctx.globalAlpha = 0.35 + 0.3 * k;
        ctx.strokeStyle = '#ffd98e';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(0, 0, (f.radius || 20) * 1.85, 0, TWO_PI);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
    ctx.restore();
  }

  // P21-06 新精英专属形体：三个变体各有独立轮廓，不借用旧精英贴图
  _drawNewElite(ctx, f, r) {
    const hit = this._hitOn(f);
    const wag = Math.sin(f.wobble * 1.2) * 0.5;
    if (f.affix === 'warden') {
      // 令旗官：高背旗杆 + 三角令旗 + 金环躯干
      ctx.beginPath();
      ctx.moveTo(-r * 1.1, 0);
      ctx.lineTo(-r * 2.0, -r * 0.45 + wag * r * 0.25);
      ctx.lineTo(-r * 1.7, 0);
      ctx.lineTo(-r * 2.0, r * 0.45 + wag * r * 0.25);
      ctx.closePath();
      ctx.fillStyle = hit ? '#8a3a3a' : '#173b44';
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.18, r * 0.62, 0, 0, TWO_PI);
      ctx.fillStyle = hit ? '#9a4a4a' : '#1d4b52';
      ctx.fill();
      ctx.strokeStyle = hit ? '#ffd0d0' : '#e8c27a';
      ctx.lineWidth = 2;
      ctx.stroke();
      // 旗杆 + 令旗（外圈识别锚点）
      ctx.strokeStyle = hit ? '#ffd0d0' : '#f0e0b0';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-r * 0.1, -r * 0.35);
      ctx.lineTo(-r * 0.1, -r * 1.65);
      ctx.stroke();
      const flap = Math.sin(f.wobble * 1.6) * r * 0.12;
      ctx.fillStyle = hit ? '#c06a6a' : '#ffd98e';
      ctx.beginPath();
      ctx.moveTo(-r * 0.05, -r * 1.6);
      ctx.lineTo(r * 0.95 + flap, -r * 1.35);
      ctx.lineTo(-r * 0.05, -r * 1.05);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffe0a0';
      ctx.beginPath();
      ctx.arc(r * 0.58, -r * 0.16, r * 0.11, 0, TWO_PI);
      ctx.fill();
    } else if (f.affix === 'bulwark') {
      // 礁甲卫：宽六边礁壳 + 正面甲板 + 外露核心裂缝
      const expose = f.bulwarkExpose > 0;
      ctx.beginPath();
      ctx.moveTo(r * 1.15, 0);
      ctx.lineTo(r * 0.55, -r * 0.86);
      ctx.lineTo(-r * 0.7, -r * 0.94);
      ctx.lineTo(-r * 1.35, -r * 0.42);
      ctx.lineTo(-r * 1.35, r * 0.42);
      ctx.lineTo(-r * 0.7, r * 0.94);
      ctx.lineTo(r * 0.55, r * 0.86);
      ctx.closePath();
      ctx.fillStyle = hit ? '#8a4a4a' : '#243c46';
      ctx.fill();
      ctx.strokeStyle = hit ? '#ffd0d0' : (expose ? '#ffd98e' : '#9ad8ff');
      ctx.lineWidth = 2.2;
      ctx.stroke();
      // 正面甲板
      ctx.fillStyle = hit ? '#a05a5a' : '#31545c';
      ctx.beginPath();
      ctx.moveTo(r * 1.08, 0);
      ctx.lineTo(r * 0.42, -r * 0.58);
      ctx.lineTo(r * 0.42, r * 0.58);
      ctx.closePath();
      ctx.fill();
      // 甲片缝
      ctx.strokeStyle = 'rgba(180,220,225,0.4)';
      ctx.lineWidth = 1.1;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(-r * 0.55 + i * r * 0.36, -r * 0.7);
        ctx.lineTo(-r * 0.55 + i * r * 0.36, r * 0.7);
        ctx.stroke();
      }
      // 外露核心裂缝
      ctx.strokeStyle = expose ? '#ffe08a' : 'rgba(255,224,138,0.45)';
      ctx.lineWidth = expose ? 2.4 : 1.4;
      ctx.beginPath();
      ctx.moveTo(r * 0.2, -r * 0.36);
      ctx.lineTo(r * 0.45, -r * 0.1);
      ctx.lineTo(r * 0.28, r * 0.08);
      ctx.lineTo(r * 0.5, r * 0.36);
      ctx.stroke();
    } else {
      // 断潮猎手：细长朱砂梭体 + 双叉尾 + 锯齿背鳍
      ctx.beginPath();
      ctx.moveTo(-r * 1.1, 0);
      ctx.lineTo(-r * 2.35, -r * 0.6 + wag * r * 0.35);
      ctx.lineTo(-r * 1.8, 0);
      ctx.lineTo(-r * 2.35, r * 0.6 + wag * r * 0.35);
      ctx.closePath();
      ctx.fillStyle = hit ? '#a04040' : '#5a2228';
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(r * 1.85, 0);
      ctx.quadraticCurveTo(r * 0.7, -r * 0.58, -r * 0.4, -r * 0.34);
      ctx.lineTo(-r * 1.35, 0);
      ctx.lineTo(-r * 0.4, r * 0.34);
      ctx.quadraticCurveTo(r * 0.7, r * 0.58, r * 1.85, 0);
      ctx.closePath();
      ctx.fillStyle = hit ? '#b05050' : '#7a2c34';
      ctx.fill();
      ctx.strokeStyle = hit ? '#ffd0d0' : (f.reaverExpose > 0 ? '#ffd98e' : '#ff9a8a');
      ctx.lineWidth = 1.8;
      ctx.stroke();
      // 锯齿背鳍
      ctx.fillStyle = hit ? '#d07070' : '#c05555';
      ctx.beginPath();
      for (let i = 0; i < 3; i++) {
        const bx = -r * 0.2 + i * r * 0.42;
        ctx.moveTo(bx, -r * 0.34);
        ctx.lineTo(bx + r * 0.18, -r * 0.72);
        ctx.lineTo(bx + r * 0.36, -r * 0.32);
      }
      ctx.fill();
      ctx.fillStyle = '#ffe0a0';
      ctx.beginPath();
      ctx.arc(r * 1.1, -r * 0.12, r * 0.12, 0, TWO_PI);
      ctx.fill();
    }
  }

  // 成品精灵绘制：统一朝向 +x（素材面朝右）
  // 各鱼种用 span（相对碰撞半径的宽度）+ pose（游动姿态）建立“不看血条也能认”的差异。
  _drawFishArt(ctx, f, r, img, look) {
    if (!img || (typeof img !== 'object' && typeof img !== 'function')) return;
    const L = look || KIND_LOOK[f.kind] || { span: 4.6, accent: '#E8B36A', pose: 'flex' };
    const ar = (img.naturalWidth || img.width) / (img.naturalHeight || img.height) || 1;
    let w = r * L.span;
    let h = w / ar;
    // 河豚鼓胀：只放大绘制，判定半径仍按 puff 逻辑走
    if (f.kind === 'puffer' && f.puff > 0) {
      w *= 1 + 0.18 * f.puff;
      h = w / ar;
    }
    const acc = L.accent || '#E8B36A';
    const wood = this._fx >= 1 ? _woodcutFish(img) : img;

    // 预兆：河豚泛橙光，鮟鱇诱灯蓄力
    let glow = 0, glowCol = ART.amber, gx = 0, gy = 0, gr = 0;
    if (f.kind === 'puffer' && f.puff > 0) {
      glow = 0.5 + 0.5 * Math.sin(f.wobble * 6);
      glowCol = WARN.danger; gr = w * 0.58;
    } else if (f.kind === 'angler' && f.lureCharge > 0) {
      glow = 0.45 + 0.45 * Math.sin(f.wobble * 7);
      glowCol = ART.amber; gx = w * 0.46; gy = -h * 0.18; gr = w * 0.24;
    }
    if (glow > 0 && this._fx >= 1) {
      // 预兆刻线（不是圆形光晕）：河豚/鮟鱇仍保留可读前摇
      ctx.save();
      ctx.globalAlpha *= 0.5 + glow * 0.4;
      ctx.strokeStyle = glowCol;
      ctx.lineWidth = 1.8;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TWO_PI + f.wobble * 0.4;
        ctx.beginPath();
        ctx.moveTo(gx + Math.cos(a) * gr * 0.55, gy + Math.sin(a) * gr * 0.55);
        ctx.lineTo(gx + Math.cos(a) * gr * 1.1, gy + Math.sin(a) * gr * 1.1);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 分裂词缀：身后拖一团紫色虚影，先读成“不止一条”
    if (f.kind === 'elite' && f.affix === 'splitter') {
      ctx.save();
      ctx.globalAlpha *= 0.32;
      ctx.fillStyle = ART.coral;
      ctx.beginPath();
      ctx.ellipse(-w * 0.16, h * 0.1, w * 0.38, h * 0.42, 0, 0, TWO_PI);
      ctx.fill();
      ctx.restore();
    }
    // 硬壳词缀：三道旧纸铜甲箍，和同海域的普通铁甲鱼区分开
    if (f.kind === 'elite' && f.affix === 'shell') {
      ctx.save();
      ctx.globalAlpha *= 0.48;
      ctx.strokeStyle = ART.paper;
      ctx.lineWidth = 1.6;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.ellipse(i * w * 0.18, 0, w * 0.075, h * 0.4, 0, 0, TWO_PI);
        ctx.stroke();
      }
      ctx.restore();
    }
    // 毒棘：背脊一排绿色毒棘 + 腹下毒滴（轮廓级差异，不是只换环色）
    if (f.kind === 'elite' && f.affix === 'venom') {
      ctx.save();
      ctx.globalAlpha *= 0.58;
      ctx.fillStyle = '#9fe86a';
      for (let i = 0; i < 4; i++) {
        const x = -w * 0.18 + i * w * 0.13;
        ctx.beginPath();
        ctx.moveTo(x - w * 0.025, -h * 0.42);
        ctx.lineTo(x, -h * (0.58 + (i % 2) * 0.06));
        ctx.lineTo(x + w * 0.025, -h * 0.42);
        ctx.closePath();
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(w * 0.2, h * 0.4, 2.4, 0, TWO_PI);
      ctx.arc(-w * 0.1, h * 0.43, 1.9, 0, TWO_PI);
      ctx.fill();
      ctx.restore();
    }
    // 雷躯：躯干上一条闪电纹 + 两根电须（蓄电时更亮）
    if (f.kind === 'elite' && f.affix === 'static') {
      ctx.save();
      ctx.globalAlpha *= f.affixCharge > 0 ? 0.85 : 0.5;
      ctx.strokeStyle = '#ffe066';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-w * 0.22, -h * 0.12);
      ctx.lineTo(-w * 0.06, h * 0.02);
      ctx.lineTo(-w * 0.12, -h * 0.16);
      ctx.lineTo(w * 0.08, 0);
      ctx.stroke();
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-w * 0.02, -h * 0.44);
      ctx.lineTo(w * 0.08, -h * 0.58);
      ctx.moveTo(w * 0.12, -h * 0.42);
      ctx.lineTo(w * 0.24, -h * 0.55);
      ctx.stroke();
      ctx.restore();
    }
    // 唤潮：身周两道月牙水纹（蓄召时更亮）
    if (f.kind === 'elite' && f.affix === 'tidecaller') {
      ctx.save();
      ctx.globalAlpha *= f.affixCharge > 0 ? 0.8 : 0.46;
      ctx.strokeStyle = '#8fd8ff';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, w * 0.36, -0.9, 0.9);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, w * 0.48, Math.PI - 0.75, Math.PI + 0.75);
      ctx.stroke();
      ctx.restore();
    }

    // 游动姿态：重甲慢摆、毒刺上下浮、鲱鱼高频抖、梭鱼直线、精英缓慢压水
    let bob = 0, roll = 0, freq = 0.9, amp = 0.03;
    switch (L.pose) {
      case 'heavy': freq = 0.32; amp = 0.048; bob = Math.sin(f.wobble * 0.3) * h * 0.03; break;
      case 'bob': freq = 0.9; amp = 0.02; bob = Math.sin(f.wobble * 0.9) * r * 0.16; break;
      case 'float': freq = 0.55; amp = 0.012; bob = Math.sin(f.wobble * 0.55) * h * 0.05; break;
      case 'serpent': freq = 0.7; amp = 0.055; break;
      case 'drift': freq = 0.6; amp = 0.028; bob = Math.sin(f.wobble * 0.6) * h * 0.05; break;
      case 'dart': freq = 2.4; amp = 0.062; break;
      case 'straight': freq = 1.6; amp = 0.018; break;
      default: freq = 1.1; amp = 0.034;
    }

    ctx.save();
    if (f.elite) {
      const breathe = 1 + Math.sin(f.wobble * 0.5) * 0.02;
      ctx.scale(breathe, breathe);
    }
    ctx.translate(0, bob);
    ctx.rotate(Math.sin(f.wobble * freq) * amp);
    // 薄暗边：让鱼在低饱和海水上仍有清晰剪影（低画质档省掉这一次绘制）
    if (this._fx >= 1) {
      // 纸白切边剪影：暗海/低画质下让木刻鱼先立住轮廓（非发光，纯硬边）
      const sil = _fishSilhouette(wood, 'rgba(240,230,210,0.92)');
      if (sil) {
        const pa = ctx.globalAlpha;
        ctx.globalAlpha = pa * 0.60;
        ctx.drawImage(sil, -w * 0.5 - 2.4, -h * 0.5 - 2.4, w + 4.8, h + 4.8);
        ctx.globalAlpha = pa;
      }
    }
    ctx.drawImage(wood, -w * 0.5, -h * 0.5, w, h);
    if (this._hitOn(f)) {
      ctx.save();
      ctx.globalAlpha *= 0.62;
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath(); ctx.ellipse(0, 0, w * 0.34, h * 0.42, 0, 0, TWO_PI); ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    // 冲刺预兆：梭鱼吻前拉速度线
    if (f.kind === 'swift' && f.mode === 'dash') {
      ctx.save();
      ctx.globalAlpha *= 0.4 + 0.25 * Math.sin(f.wobble * 5);
      ctx.strokeStyle = '#c8f6ff';
      ctx.lineWidth = 1;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(r * 2.0, i * r * 0.16);
        ctx.lineTo(r * 3.8, i * r * 0.34);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  _drawSwift(ctx, f, r) {
    const hit = this._hitOn(f);
    const dash = f.mode === 'dash';
    const wag = Math.sin(f.wobble * 1.7);
    // 尾迹：平时短、冲刺拉长，读「它要冲了」
    if (!hit) {
      ctx.save();
      ctx.globalAlpha *= dash ? 0.55 : 0.26;
      ctx.strokeStyle = '#7fe6ff';
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 2; i++) {
        const off = (i - 0.5) * r * 0.5;
        ctx.beginPath();
        ctx.moveTo(-r * 1.7, off);
        ctx.lineTo(-r * (dash ? 4.4 : 3.0), off + wag * r * 0.3);
        ctx.stroke();
      }
      ctx.restore();
    }
    // 高叉尾
    ctx.beginPath();
    ctx.moveTo(-r * 1.5, 0);
    ctx.lineTo(-r * 2.55, -r * 1.0 + wag * r * 0.3);
    ctx.lineTo(-r * 1.95, wag * r * 0.08);
    ctx.lineTo(-r * 2.55, r * 1.0 + wag * r * 0.3);
    ctx.closePath();
    ctx.fillStyle = hit ? '#8a3a3a' : '#24566a';
    ctx.fill();
    // 高背鳍
    ctx.beginPath();
    ctx.moveTo(-r * 0.6, -r * 0.36);
    ctx.lineTo(-r * 0.05, -r * 1.2);
    ctx.lineTo(r * 0.5, -r * 0.34);
    ctx.closePath();
    ctx.fillStyle = hit ? '#7a3232' : '#1b4554';
    ctx.fill();
    // 针形躯干：约 3.5:1 长宽比，尖吻；外圈冷光让细身也能在暗海读出来
    ctx.beginPath();
    ctx.moveTo(r * 1.95, 0);
    ctx.quadraticCurveTo(r * 0.95, -r * 0.58, -r * 0.35, -r * 0.5);
    ctx.quadraticCurveTo(-r * 1.3, -r * 0.4, -r * 1.55, 0);
    ctx.quadraticCurveTo(-r * 1.3, r * 0.4, -r * 0.35, r * 0.5);
    ctx.quadraticCurveTo(r * 0.95, r * 0.58, r * 1.95, 0);
    ctx.closePath();
    ctx.fillStyle = hit ? '#a04a4a' : '#35768c';
    ctx.fill();
    ctx.save();
    ctx.globalAlpha *= 0.45;
    ctx.strokeStyle = '#9fe8ff';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();
    // 冷光背线
    ctx.strokeStyle = 'rgba(159,232,255,0.9)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(r * 1.5, 0);
    ctx.quadraticCurveTo(0, -r * 0.28, -r * 1.35, 0);
    ctx.stroke();
    // 眼
    ctx.fillStyle = hit ? '#ffd0d0' : '#d8fbff';
    ctx.beginPath();
    ctx.arc(r * 1.05, -r * 0.12, r * 0.12, 0, TWO_PI);
    ctx.fill();
    // 冲刺预兆：吻前速度线
    if (dash && !hit) {
      ctx.save();
      ctx.globalAlpha *= 0.45 + 0.3 * Math.sin(f.wobble * 5);
      ctx.strokeStyle = '#c8f6ff';
      ctx.lineWidth = 1;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(r * 1.2, i * r * 0.16);
        ctx.lineTo(r * 2.9, i * r * 0.34);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  _drawPuffer(ctx, f, r) {
    const puff = f.puff || 0;
    const hit = this._hitOn(f);
    const rr = r * (1.15 + puff * 0.65);
    // 短尾扇（河豚不是纺锤鱼）
    ctx.beginPath();
    ctx.moveTo(-rr * 0.9, 0);
    ctx.lineTo(-rr * 1.55, -rr * 0.45);
    ctx.lineTo(-rr * 1.55, rr * 0.45);
    ctx.closePath();
    ctx.fillStyle = hit ? '#7a3232' : '#2a2620';
    ctx.fill();
    // 圆球身体：暖褐底，鼓胀时透出橙红
    ctx.beginPath();
    ctx.arc(0, 0, rr, 0, TWO_PI);
    ctx.fillStyle = hit ? '#8a3a3a' : (puff > 0.5 ? '#5a3a24' : '#3a3528');
    ctx.fill();
    // 腹部暖光
    ctx.save();
    ctx.globalAlpha *= 0.55;
    ctx.beginPath();
    ctx.arc(0, rr * 0.22, rr * 0.62, 0, TWO_PI);
    ctx.fillStyle = '#d97a3a';
    ctx.fill();
    ctx.restore();
    // 12 根尖刺：一次成路径，避免每根都 beginPath/stroke（SwiftShader 下描边提交很贵）
    ctx.strokeStyle = hit ? '#ffd0d0' : (puff > 0.4 ? '#e08a5a' : '#7a8a6a');
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * TWO_PI + f.wobble * 0.06;
      const r0 = rr * 0.94;
      const len = rr * (0.22 + puff * 0.28 + (i % 2) * 0.05);
      ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
      ctx.lineTo(Math.cos(a) * (r0 + len), Math.sin(a) * (r0 + len));
    }
    ctx.stroke();
    // 引信红缝：鼓胀越满越亮（固定色 + alpha，避免逐帧拼字符串）
    if (puff > 0.15) {
      ctx.save();
      ctx.globalAlpha *= 0.25 + puff * 0.6;
      ctx.strokeStyle = '#ff6e50';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (let i = -1; i <= 1; i++) {
        const a0 = -1.1 + i * 0.55, a1 = 1.1 + i * 0.55;
        ctx.moveTo(Math.cos(a0) * rr * 0.82, Math.sin(a0) * rr * 0.82);
        ctx.arc(0, 0, rr * 0.82, a0, a1);
      }
      ctx.stroke();
      ctx.restore();
    }
    // 眼
    ctx.fillStyle = hit ? '#fff' : '#ffd08a';
    ctx.beginPath();
    ctx.arc(rr * 0.42, -rr * 0.26, rr * 0.13, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = '#1a1008';
    ctx.beginPath();
    ctx.arc(rr * 0.45, -rr * 0.26, rr * 0.05, 0, TWO_PI);
    ctx.fill();
  }

  _drawPoison(ctx, f, r) {
    const hit = this._hitOn(f);
    const dash = f.mode === 'dash';
    const glow = 0.55 + 0.35 * Math.sin(f.wobble * 2.2);
    const baseA = ctx.globalAlpha;
    // 上下浮（纯视觉姿态），读「飘着的一片毒叶」
    ctx.translate(0, Math.sin(f.wobble * 0.9) * r * 0.12);
    // 毒雾外晕：把薄身从暗海里托出来
    ctx.save();
    ctx.globalAlpha *= 0.13;
    ctx.fillStyle = '#8fe06a';
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.65, r * 0.85, 0, 0, TWO_PI);
    ctx.fill();
    ctx.restore();
    // 5 根背刺：刺身一次描边、刺尖一次填充
    ctx.strokeStyle = hit ? '#ffd0d0' : '#6fae5c';
    ctx.lineWidth = 1.8;
    ctx.globalAlpha = baseA * glow;
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const x = (-0.72 + i * 0.36) * r;
      const len = r * (0.85 + (i === 2 ? 0.45 : 0) + (dash ? 0.18 : 0));
      ctx.moveTo(x, -r * 0.34);
      ctx.quadraticCurveTo(x + r * 0.12, -len * 0.55, x + r * 0.18, -len);
    }
    ctx.stroke();
    ctx.fillStyle = '#8fe06a';
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const x = (-0.72 + i * 0.36) * r;
      const len = r * (0.85 + (i === 2 ? 0.45 : 0) + (dash ? 0.18 : 0));
      ctx.moveTo(x + r * 0.18 + r * 0.075, -len);
      ctx.arc(x + r * 0.18, -len, r * 0.075, 0, TWO_PI);
    }
    ctx.fill();
    ctx.globalAlpha = baseA;
    // 破布尾
    ctx.beginPath();
    ctx.moveTo(-r * 1.25, 0);
    ctx.lineTo(-r * 1.85, -r * 0.42);
    ctx.lineTo(-r * 1.55, 0);
    ctx.lineTo(-r * 1.85, r * 0.42);
    ctx.closePath();
    ctx.fillStyle = hit ? '#7a3232' : '#1a2b20';
    ctx.fill();
    // 菱形薄身
    ctx.beginPath();
    ctx.moveTo(r * 1.45, 0);
    ctx.lineTo(r * 0.2, -r * 0.5);
    ctx.lineTo(-r * 1.1, -r * 0.22);
    ctx.lineTo(-r * 1.35, 0);
    ctx.lineTo(-r * 1.1, r * 0.26);
    ctx.lineTo(r * 0.2, r * 0.52);
    ctx.closePath();
    ctx.fillStyle = hit ? '#8a3a3a' : '#3a5c42';
    ctx.fill();
    ctx.strokeStyle = hit ? '#ffd0d0' : 'rgba(143,224,106,0.72)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    // 毒腺发光点
    ctx.globalAlpha = baseA * glow * 0.9;
    ctx.fillStyle = '#a0f078';
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(-r * 0.15 - i * r * 0.32, r * (0.02 + i * 0.04), r * 0.07, 0, TWO_PI);
      ctx.fill();
    }
    ctx.globalAlpha = baseA;
    // 眼
    ctx.fillStyle = hit ? '#fff' : '#b7ff8a';
    ctx.beginPath();
    ctx.arc(r * 0.85, -r * 0.18, r * 0.11, 0, TWO_PI);
    ctx.fill();
  }

  _drawEel(ctx, f, r) {
    const hit = this._hitOn(f);
    const dash = f.mode === 'dash';
    const seg = 10;
    // 电光外晕：一条折线一次描边（原每节一次 stroke，SwiftShader 下成本很高）
    ctx.save();
    ctx.globalAlpha *= 0.18;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#5fb8ff';
    ctx.lineWidth = r * 1.0;
    ctx.beginPath();
    for (let i = 0; i < seg; i++) {
      const t = i / (seg - 1);
      const x = -r * 2.1 + t * r * 3.8;
      const y = Math.sin(f.wobble * 0.9 + t * 6) * r * 0.34;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
    // 蛇形身体：一条折线 + 圆头，尾部由头部椭圆自然收细
    ctx.lineCap = 'round';
    ctx.strokeStyle = hit ? '#8a3a3a' : '#24406a';
    ctx.lineWidth = r * 0.62;
    ctx.beginPath();
    for (let i = 0; i < seg; i++) {
      const t = i / (seg - 1);
      const x = -r * 2.1 + t * r * 3.8;
      const y = Math.sin(f.wobble * 0.9 + t * 6) * r * 0.34;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    // 电蓝背线：电鳗的识别色（固定色 + alpha）
    ctx.save();
    ctx.strokeStyle = '#8ce6ff';
    ctx.globalAlpha *= 0.45 + Math.sin(f.wobble * 3) * 0.3;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let i = 0; i < seg; i++) {
      const t = i / (seg - 1);
      const x = -r * 2.0 + t * r * 3.6;
      const y = Math.sin(f.wobble * 0.9 + t * 6) * r * 0.34;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
    // 宽扁电鳗头 + 下颚
    ctx.fillStyle = hit ? '#a04a4a' : '#203657';
    ctx.beginPath();
    ctx.ellipse(r * 1.75, 0, r * 0.52, r * 0.34, 0, 0, TWO_PI);
    ctx.fill();
    ctx.strokeStyle = hit ? '#ffd0d0' : 'rgba(150,210,230,0.5)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(r * 1.55, r * 0.12);
    ctx.lineTo(r * 2.2, r * 0.18);
    ctx.stroke();
    // 眼
    ctx.fillStyle = '#d8fbff';
    ctx.beginPath();
    ctx.arc(r * 1.85, -r * 0.12, r * 0.09, 0, TWO_PI);
    ctx.fill();
    // 冲刺预兆：头前电弧
    if (dash && !hit) {
      ctx.save();
      ctx.globalAlpha *= 0.6 + 0.3 * Math.sin(f.wobble * 6);
      ctx.strokeStyle = '#9fe8ff';
      ctx.lineWidth = 1.3;
      for (let k = 0; k < 3; k++) {
        const ax = r * (2.2 + k * 0.22);
        ctx.beginPath();
        ctx.moveTo(ax, -r * 0.3);
        ctx.lineTo(ax + r * 0.18, -r * 0.05);
        ctx.lineTo(ax - r * 0.05, r * 0.1);
        ctx.lineTo(ax + r * 0.16, r * 0.34);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  _drawAngler(ctx, f, r) {
    const hit = this._hitOn(f);
    const charge = f.lureCharge > 0;
    const pulse = 0.55 + Math.sin(f.wobble * 2) * 0.35 + (charge ? 0.25 : 0);
    // 诱灯外晕：暗海里的第一眼
    ctx.save();
    ctx.globalAlpha *= 0.22 + pulse * 0.22;
    ctx.fillStyle = '#ffce78';
    ctx.beginPath();
    ctx.arc(r * 1.6, -r * 0.95, r * (charge ? 0.78 : 0.62), 0, TWO_PI);
    ctx.fill();
    ctx.restore();
    // 灯杆
    ctx.strokeStyle = hit ? '#ffd0d0' : '#4a4236';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(r * 0.45, -r * 0.62);
    ctx.quadraticCurveTo(r * 1.15, -r * 1.35, r * 1.6, -r * 0.95);
    ctx.stroke();
    // 灯球
    ctx.save();
    ctx.globalAlpha *= 0.35 + pulse * 0.45;
    ctx.fillStyle = '#ffce78';
    ctx.beginPath();
    ctx.arc(r * 1.6, -r * 0.95, r * 0.2, 0, TWO_PI);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#fff3cf';
    ctx.beginPath();
    ctx.arc(r * 1.6, -r * 0.95, r * 0.08, 0, TWO_PI);
    ctx.fill();
    // 圆钝身体（鮟鱇不是流线鱼）：炭灰底 + 琥珀描边，和诱灯同色系
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.2, r * 0.82, 0, 0, TWO_PI);
    ctx.fillStyle = hit ? '#8a3a3a' : '#2b3044';
    ctx.fill();
    ctx.strokeStyle = hit ? '#ffd0d0' : 'rgba(255,206,120,0.3)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    // 巨口：占身体前半部的大楔形
    ctx.beginPath();
    ctx.moveTo(r * 0.15, r * 0.1);
    ctx.quadraticCurveTo(r * 1.0, r * 0.55, r * 1.85, r * 0.28);
    ctx.lineTo(r * 0.2, r * 0.42);
    ctx.closePath();
    ctx.fillStyle = hit ? '#7a3232' : '#0c1018';
    ctx.fill();
    ctx.strokeStyle = hit ? '#ffd0d0' : '#5a3030';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(r * 0.15, r * 0.1);
    ctx.quadraticCurveTo(r * 1.0, r * 0.55, r * 1.85, r * 0.28);
    ctx.stroke();
    // 齿：四颗一次成路径填充
    ctx.fillStyle = 'rgba(235,250,252,0.8)';
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const x = r * (0.55 + i * 0.32);
      ctx.moveTo(x, r * 0.3);
      ctx.lineTo(x + r * 0.08, r * 0.3);
      ctx.lineTo(x + r * 0.04, r * 0.12);
      ctx.closePath();
    }
    ctx.fill();
    // 眼
    ctx.fillStyle = '#ffe0a0';
    ctx.beginPath();
    ctx.arc(r * 0.62, -r * 0.3, r * 0.1, 0, TWO_PI);
    ctx.fill();
  }

  _drawHerring(ctx, f, r) {
    const hit = this._hitOn(f);
    const v = f.variant || 0;
    const wag = Math.sin(f.wobble * 1.8) * 0.55;
    // 叉尾：高频摆，读「群游的小快鱼」
    ctx.beginPath();
    ctx.moveTo(-r * 1.15, 0);
    ctx.lineTo(-r * (1.85 + v * 0.06), -r * 0.5 + wag * r * 0.3);
    ctx.lineTo(-r * 1.55, wag * r * 0.1);
    ctx.lineTo(-r * (1.85 + v * 0.06), r * 0.5 + wag * r * 0.3);
    ctx.closePath();
    ctx.fillStyle = hit ? '#8a3a3a' : '#2a4652';
    ctx.fill();
    // 背鳍：个体差异（有的高、有的无），整群不再一条线
    if (v !== 2) {
      ctx.beginPath();
      ctx.moveTo(-r * 0.2, -r * 0.38);
      ctx.lineTo(r * 0.02, -r * (0.72 + (v === 1 ? 0.12 : 0)));
      ctx.lineTo(r * 0.26, -r * 0.34);
      ctx.closePath();
      ctx.fillStyle = hit ? '#7a3232' : '#2c4c58';
      ctx.fill();
    }
    // 银蓝细梭：背深蓝、腹银白；外圈银光让小鱼在暗海不糊成黑点
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.45, r * 0.46, 0, 0, TWO_PI);
    ctx.fillStyle = hit ? '#9a4a4a' : '#4a7d8e';
    ctx.fill();
    ctx.save();
    ctx.globalAlpha *= 0.35;
    ctx.strokeStyle = '#cfe6ee';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.45, r * 0.46, 0, 0, TWO_PI);
    ctx.stroke();
    ctx.restore();
    ctx.beginPath();
    ctx.ellipse(0, r * 0.14, r * 1.18, r * 0.26, 0, 0, TWO_PI);
    ctx.fillStyle = hit ? '#a05a5a' : 'rgba(207,230,238,0.78)';
    ctx.fill();
    // 侧线
    ctx.strokeStyle = 'rgba(200,230,235,0.5)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(-r * 0.9, 0);
    ctx.lineTo(r * 1.0, 0);
    ctx.stroke();
    // 眼
    ctx.fillStyle = hit ? '#fff' : '#dff4ff';
    ctx.beginPath();
    ctx.arc(r * 0.85, -r * 0.1, r * 0.1, 0, TWO_PI);
    ctx.fill();
  }

  get aliveCount() {
    let n = 0;
    for (const f of this.fishes) if (!f.dead) n++;
    return n;
  }
}

function lerpAngle(a, b, t) {
  let d = b - a;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  return a + d * t;
}
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function angDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= TWO_PI;
  while (d < -Math.PI) d += TWO_PI;
  return d;
}
