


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



Object.assign(CONFIG.fish.affixes, NEW_ELITE_AFFIXES);

const TWO_PI = Math.PI * 2;
const SEP_DIRS = [[0, 0], [1, -1], [1, 0], [1, 1], [0, 1]];
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);


const DASH_WINDUP = (FISH_AI.common && FISH_AI.common.dashWindup) || CONFIG.fish.dashWindup || 0.28;



const _FISH_SIL = new WeakMap();
function _fishSilhouette(img, color = 'rgba(6,22,27,0.92)') {
  if (!img || (typeof img !== 'object' && typeof img !== 'function')) return null;
  let byColor = _FISH_SIL.get(img);
  if (!byColor) { byColor = new Map(); _FISH_SIL.set(img, byColor); }
  if (byColor.has(color)) return byColor.get(color);
  let c = null;
  const nw = img.naturalWidth || img.width, nh = img.naturalHeight || img.height;
  if (!nw || !nh) return null;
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
    try { if (globalThis.tt && tt.createCanvas) c = tt.createCanvas(); } catch (e) {  }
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
          
          if (lum < 0.04) col = _P20_PAL.ink;
          else if (lum < 0.15) col = _P20_PAL.cinnabar;
          else if (lum < 0.36) col = _P20_PAL.brass;
          else if (lum < 0.62) col = GOLD;
          else col = _P20_PAL.bone;
        } else if (r > b * 1.04 && gg > b * 1.04) {
          
          if (lum < 0.04) col = _P20_PAL.ink;
          else if (lum < 0.15) col = [42, 66, 62];
          else if (lum < 0.40) col = _P20_PAL.brass;
          else if (lum < 0.66) col = GOLD;
          else col = _P20_PAL.bone;
        } else {
          
          if (lum < 0.035) col = _P20_PAL.ink;
          else if (lum < 0.12) col = [26, 74, 70];
          else if (lum < 0.26) col = _P20_PAL.wave;
          else if (lum < 0.50) col = LIGHT;
          else if (lum < 0.72) col = _P20_PAL.bone;
          else col = [247, 238, 220];
        }
        
        if (lum > 0.18 && lum < 0.48 && ((x + y) % 7 === 0)) col = _P20_PAL.ink;
        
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
    this.artFish = true; 
    
    this.hitFlashOn = true;
    this.hitFlashDecay = 1 / 0.06;
    this._free = [];   
    
    this.projectiles = [];
    this.zones = [];
    this._atkBudget = 3;
    this._holdNewAttacks = false;
    this._burstT = 14;
    
    this.biome = map && map.biome;
    this.fauna = BIOME_FAUNA[this.biome] || null;
    this.biomeProfile = biomeComp(this.biome);
    
    this.tideMult = tideMult || null;
    
    this._formT = 0;
    this._formIdx = 0;
    this._pendingFormationWaves = [];
    this.spawnStats = { kinds: {}, roles: {}, elites: {}, formations: [] };
    this.formationLog = this.spawnStats.formations;
    this.roleDefs = ENEMY_ROLES;
    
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
    this._fx = B.fx;   
  }

  
  _hitOn(f) {
    return this.hitFlashOn !== false && f.hitFlash > 0;
  }

  _inView(f, cam, viewW, viewH, margin = 40) {
    if (!cam) return true;
    return f.x >= cam.x - margin && f.x <= cam.x + (viewW || cam.viewW || 960) + margin
      && f.y >= cam.y - margin && f.y <= cam.y + (viewH || cam.viewH || 540) + margin;
  }

  _spawnAnywhere() {
    const m = this.map;
    
    const a = this.rand() * TWO_PI;
    const r = m.innerR * 0.6 + this.rand() * m.midR * 0.9;
    return this._makeFish(
      clamp(m.center.x + Math.cos(a) * r, 60, m.width - 60),
      clamp(m.center.y + Math.sin(a) * r, 60, m.height - 60)
    );
  }

  _safeSpawnPoint(x, y, ships, minD = 150) {
    if (!ships || !ships.length) return { x, y };
    for (let tries = 0; tries < 4; tries++) {
      let near = null, nd = minD;
      for (const s of ships) {
        if (!s || s.wreck || (s.hp != null && s.hp <= 0)) continue;
        const d = Math.hypot(x - s.x, y - s.y);
        if (d < nd) { nd = d; near = s; }
      }
      if (!near) break;
      const dx = x - near.x, dy = y - near.y, d = Math.hypot(dx, dy) || 1;
      x = clamp(near.x + (dx / d) * minD, 40, this.map.width - 40);
      y = clamp(near.y + (dy / d) * minD, 40, this.map.height - 40);
    }
    return { x, y };
  }

  _spawnAtEdge(cam, viewW, viewH, stage = 0, ships = null) {
    
    const side = Math.floor(this.rand() * 4);
    const pad = CONFIG.fish.respawnEdge;
    let x, y;
    if (side === 0) { x = cam.x - pad; y = cam.y + this.rand() * viewH; }
    else if (side === 1) { x = cam.x + viewW + pad; y = cam.y + this.rand() * viewH; }
    else if (side === 2) { x = cam.x + this.rand() * viewW; y = cam.y - pad; }
    else { x = cam.x + this.rand() * viewW; y = cam.y + viewH + pad; }
    x = clamp(x, 40, this.map.width - 40);
    y = clamp(y, 40, this.map.height - 40);
    const sp = this._safeSpawnPoint(x, y, ships, 150);
    return this._makeFish(sp.x, sp.y, stage);
  }

  
  _spawnBurst(cam, viewW, viewH, stage, ships = null) {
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
    const sp = this._safeSpawnPoint(clamp(x, 40, this.map.width - 40), clamp(y, 40, this.map.height - 40), ships, 170);
    x = sp.x; y = sp.y;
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
    
    const f = this._free.length ? this._free.pop() : {};
    f.x = x; f.y = y;
    f.vx = 0; f.vy = 0;
    f.angle = this.rand() * TWO_PI;
    f.wanderA = this.rand() * TWO_PI;
    f.orbitDir = this.rand() < 0.5 ? -1 : 1; 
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
    f.ramCd = 0;            
    f.lanternT = 0;         
    f.scared = 0;           
    f.wobble = this.rand() * TWO_PI;
    
    const look = KIND_LOOK[kind];
    f.scale = (0.85 + this.rand() * 0.3) * (look ? look.scale : 1);
    
    
    f.bodyR = bodyRadiusOf(kind, f.radius, f.scale);
    f.variant = Math.floor(this.rand() * 3); 
    
    f.orbitMul = kind === 'angler' ? 1.75 : kind === 'eel' ? 2.1 : kind === 'swift' ? 1.5 : kind === 'puffer' ? 1.05 : kind === 'herring' ? 0.88 : 1;
    f.dashMul = kind === 'eel' ? 1.35 : kind === 'herring' ? 1.12 : 1;
    f.puff = 0;
    f.exploded = false;
    f.fuseLock = 0;
    f.frozenT = 0;
    f.slowT = 0;
    
    f.wetT = 0; f.wetStacks = 0;
    f.burnT = 0; f.burnDps = 0; f.burnTick = 0;
    f.shockT = 0;
    f.chillT = 0; f.freezeMeter = 0; f.chillEvo = 0;
    f.oilT = 0;
    f._statusPid = null;
    f.lureT = this.rand() * 2;
    f.lureCharge = 0;
    f.pulse = 0;
    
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
    f.fromNest = false;     
    
    f.affixCd = affix ? (0.8 + this.rand() * 1.4) : 0;
    f.affixCharge = 0;
    f.affixFlash = 0;
    f.affixCount = 0;
    
    f.role = 'chase';       
    f.roleT = this.rand() * 1.2;
    f.slotA = this.rand() * TWO_PI;   
    f.press = 0;            
    f.pressCd = 1.5 + this.rand() * 1.8;
    f.inkCharge = 0;        
    f.inkCd = 3 + this.rand() * 4;
    f.summonCharge = 0;     
    f.summonCd = 5 + this.rand() * 4;
    f.summoned = 0;
    
    f.rushT = 0; f.rushWindup = 0; f.rushCd = 1.6 + this.rand() * 2.2; f.rushAng = 0;
    f.siphonCharge = 0; f.siphonCd = 2.0 + this.rand() * 3.0; f.siphonTx = x; f.siphonTy = y;
    f.empowerCharge = 0; f.empowerCd = 2.4 + this.rand() * 3.4; f.empowerT = 0; f.empowerPulse = 0;
    // P22-Q07 敌人重做状态：破甲/喷后/灯灭易伤窗、鸣潮护盾、毒池蓄力
    f.armorExposeT = 0;
    f.siphonExposeT = 0;
    f.anglerExposeT = 0;
    f.heraldGuardT = 0;
    f.heraldExposeT = 0;
    f.poisonExposeT = 0;
    f.poisonCharge = 0; f.poisonCd = 1.4 + this.rand() * 2.2; f.poisonTx = x; f.poisonTy = y;
    f.stunT = 0; f.barnacleT = 0; f.barnacleCd = 0; f.barnacleAmp = 0;
    
    f.markT = 0; f.markDepth = 0; f._markBurst = false; f._markPid = null; f._tetherSlamT = 0;
    f.tel = 0;              
    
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
    f.hookerCd = affix === 'hooker' ? 1.1 + this.rand() * 1.2 : 0;
    f.hookCharge = 0; f.hookAim = 0; f.hookExpose = 0;
    f.venomCd = affix === 'venomer' ? 1.3 + this.rand() * 1.2 : 0;
    f.venomCharge = 0; f.venomTx = 0; f.venomTy = 0;
    f.sniperCd = affix === 'sniper' ? 1.4 + this.rand() * 1.2 : 0;
    f.sniperCharge = 0; f.sniperAim = 0;
    f.trapperCd = affix === 'trapper' ? 1.2 + this.rand() * 1.2 : 0;
    f.trapCharge = 0; f.trapTx = 0; f.trapTy = 0;
    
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
    
    const cap = Math.max(6, Math.round(p.cap * (this._capMul || 1)));
    let alive = 0;
    for (const f of this.fishes) if (!f.dead) alive++;
    this._acc = (this._acc || 0) + p.spawnRate * dt;
    while (this._acc >= 1 && alive < cap) {
      this._acc -= 1;
      const nf = this._spawnAtEdge(cam, viewW, viewH, stage, ships);
      this.fishes.push(nf);
      
      if (nf.elite) {
        events.push({ type: 'eliteSpawn', x: nf.x, y: nf.y, affix: nf.affix || null, kind: 'elite' });
      }
      alive++;
    }
    if (alive >= cap) this._acc = Math.min(this._acc, 1);

    
    
    const BUD = FISH_AI.budget;
    let busy = 0;
    for (let i = 0; i < this.fishes.length; i++) {
      const f = this.fishes[i];
      if (f.dead) continue;
      if (f.mode === 'windup' || f.mode === 'dash' || f.zapCharge > 0
        || f.inkCharge > 0 || f.summonCharge > 0 || f.press > 0 || f.poisonCharge > 0
        || f.rushWindup > 0 || f.rushT > 0 || f.siphonCharge > 0 || f.empowerCharge > 0
        || f.wardenCharge > 0 || f.bulwarkCharge > 0 || f.reaverCharge > 0 || f.reaverDash > 0) busy++;
    }
    // 公平性：Boss 出招/前摇期间，小怪同一时刻最多保留 1 个不可躲组合（鱼群攻击预算上限 1）
    const bossBusy = !!(p && p.bossBusy);
    const budget = Math.min(BUD.max, Math.round(BUD.base + stage * BUD.perStage));
    this._atkBudget = this._holdNewAttacks ? 0 : Math.max(0, Math.min(bossBusy ? 1 : budget, budget) - busy);
    
    this._crowded = busy >= budget;

    
    this._updateAttacks(dt, ships, events, p);

    
    this._burstT -= dt;
    if (this._burstT <= 0) {
      this._burstT = CONFIG.fish.burst.every[Math.min(stage, 4)] || 24;
      if (stage >= 1 && alive < cap) this._spawnBurst(cam, viewW, viewH, stage, ships);
    }

    
    this._updateFormations(dt, ships, events, stage, cap);

    for (let i = this.fishes.length - 1; i >= 0; i--) {
      const f = this.fishes[i];
      if (f.dead) {
        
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
      const braceWas = f.brace || 0;
      f.brace = Math.max(0, (f.brace || 0) - dt);
      if (f.kind === 'armored' && braceWas > 0 && f.brace <= 0) {
        f.armorExposeT = FISH_BEHAVIOR.armored.exposeTime;
        events.push({ type: 'armorExpose', x: f.x, y: f.y, playerId: f.targetPid ?? 0 });
      }
      f.armorExposeT = Math.max(0, (f.armorExposeT || 0) - dt);
      f.siphonExposeT = Math.max(0, (f.siphonExposeT || 0) - dt);
      f.anglerExposeT = Math.max(0, (f.anglerExposeT || 0) - dt);
      f.heraldGuardT = Math.max(0, (f.heraldGuardT || 0) - dt);
      f.heraldExposeT = Math.max(0, (f.heraldExposeT || 0) - dt);
      f.poisonExposeT = Math.max(0, (f.poisonExposeT || 0) - dt);
      f.poisonCd = Math.max(0, (f.poisonCd || 0) - dt);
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
      f.hookerCd = Math.max(0, (f.hookerCd || 0) - dt);
      f.hookExpose = Math.max(0, (f.hookExpose || 0) - dt);
      f.venomCd = Math.max(0, (f.venomCd || 0) - dt);
      f.sniperCd = Math.max(0, (f.sniperCd || 0) - dt);
      f.trapperCd = Math.max(0, (f.trapperCd || 0) - dt);
      
      f.frozenT = Math.max(0, (f.frozenT || 0) - dt);
      if (f.frozenT > 0) {
        f.vx = 0;
        f.vy = 0;
        continue;
      }
      
      if (f.stunT > 0) {
        f.vx = 0; f.vy = 0;
        f.rushT = 0; f.rushWindup = 0;
        continue;
      }

      
      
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

      
      if (f.kind === 'angler') {
        const lure = CONFIG.fish.kinds.angler.lure;
        const A = FISH_AI.angler;
        f.lureT -= dt;
        if (f.lureCharge > 0) {
          f.lureCharge -= dt;
          f.pulse = clamp(1 - f.lureCharge / lure.charge, 0, 1);
          f.tel = Math.max(f.tel, f.pulse);
          if (f.lureCharge <= 0) {
            f.lureT = lure.cd;
            f.pulse = 1;
            if (d < lure.radius && !(ship.invincible > 0)) {
              ship.vx += (dx / d) * lure.pull;
              ship.vy += (dy / d) * lure.pull;
              ship.hp -= lure.damage * CONFIG.ship.dmgTaken;
              events.push({ type: 'shipHit', x: ship.x, y: ship.y, sx: f.x, sy: f.y, damage: lure.damage, source: 'angler', playerId: ship.playerId });
            }
            // P22-Q07：诱灯脉冲后灯灭易伤 2s，给玩家反打窗口
            f.anglerExposeT = A.exposeTime;
            events.push({ type: 'anglerExpose', x: f.x, y: f.y, time: A.exposeTime, playerId: ship.playerId });
            events.push({ type: 'lurePulse', x: f.x, y: f.y, radius: lure.radius });
          }
        } else if (d < lure.range && f.lureT <= 0 && f.anglerExposeT <= 0 && this._inView(f, cam, viewW, viewH)) {
          f.lureCharge = lure.charge;
        }
        // P22-Q07：灯鮟鱇改为「诱灯+召唤」；淘汰旧墨水弹（与诱灯重叠、预警弱）
        const SM = A.summon;
        if (f.summonCharge > 0) {
          f.summonCharge -= dt;
          f.tel = Math.max(f.tel, 1 - f.summonCharge / SM.charge);
          if (f.summonCharge <= 0 && f.summoned < SM.max) {
            const n = Math.min(SM.count, SM.max - f.summoned);
            for (let k = 0; k < n; k++) {
              const a = this.rand() * TWO_PI, dd = 34 + this.rand() * 26;
              const sp = this._safeSpawnPoint(f.x + Math.cos(a) * dd, f.y + Math.sin(a) * dd, ships, 90);
              const nf = this._makeKind(sp.x, sp.y, 'common', stage);
              nf.roleT = 0;
              this.fishes.push(nf);
            }
            f.summoned += n;
            f.summonCd = SM.cd;
            events.push({ type: 'lurePulse', x: f.x, y: f.y, radius: 46 });
          }
        } else if (aggro && d < SM.range && f.summonCd <= 0 && f.summoned < SM.max
          && f.lureCharge <= 0 && alive < cap + 4 && this._atkBudget > 0 && this._inView(f, cam, viewW, viewH)) {
          this._atkBudget--;
          f.summonCharge = SM.charge;
        }
      }

      
      if (f.kind === 'poison') {
        const P = FISH_AI.poison;
        if (f.poisonCharge > 0) {
          f.poisonCharge -= dt;
          f.tel = Math.max(f.tel, 0.35 + 0.65 * (1 - f.poisonCharge / P.charge));
          if (f.poisonCharge <= 0) {
            f.poisonCd = P.cd;
            if (this.zones.length < 22) {
              this.zones.push({
                type: 'venom', x: f.poisonTx, y: f.poisonTy, r: P.poolRadius,
                t: P.poolTime, max: P.poolTime, dps: P.poolDps,
                poisonTime: P.poisonTime, poisonDps: P.poisonDps,
              });
            }
            f.poisonExposeT = P.exposeTime;
            events.push({ type: 'poisonExpose', x: f.x, y: f.y, time: P.exposeTime, playerId: ship.playerId });
            events.push({ type: 'poisonPool', x: f.poisonTx, y: f.poisonTy, radius: P.poolRadius, playerId: ship.playerId });
          }
        } else if (aggro && d < P.range && d > P.minRange && f.poisonCd <= 0
          && this._inView(f, cam, viewW, viewH) && this._atkBudget > 0) {
          this._atkBudget--;
          f.poisonCharge = P.charge;
          f.poisonCd = P.cd + P.charge;
          f.poisonTx = clamp(ship.x + (ship.vx || 0) * 0.35, 40, this.map.width - 40);
          f.poisonTy = clamp(ship.y + (ship.vy || 0) * 0.35, 40, this.map.height - 40);
          events.push({ type: 'poisonTell', x: f.poisonTx, y: f.poisonTy, radius: P.poolRadius, charge: P.charge, playerId: ship.playerId });
        }
      }

      
      if (f.kind === 'puffer' && !f.exploded) {
        const P = CONFIG.fish.kinds.puffer.puff;
        if (f.fuseLock > 0) {
          
          f.puff = Math.max(0, f.puff - dt * 1.6);
        } else if (d < P.range && (f.puff > 0 || (this._atkBudget > 0 && this._inView(f, cam, viewW, viewH, 20)))) {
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

      
      const B = FISH_BEHAVIOR;

      
      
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
        } else if (aggro && d < R.range && f.rushCd <= 0 && this._atkBudget > 0 && this._inView(f, cam, viewW, viewH)) {
          this._atkBudget--;
          f.rushWindup = R.windup;
          f.rushAng = Math.atan2(ship.y + ship.vy * 0.25 - f.y, ship.x + ship.vx * 0.25 - f.x);
          f.rushCd = R.cd;
        }
      } else if (f.kind === 'siphon') {
        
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
            // P22-Q07：喷发后贝壳敞开 2s 易伤（1.4×），给打断/集火窗口
            f.siphonExposeT = S.exposeTime;
            events.push({ type: 'siphonExpose', x: f.x, y: f.y, time: S.exposeTime, playerId: ship.playerId });
            f.siphonCd = S.cd;
          }
        } else if (aggro && d < S.range && f.siphonCd <= 0 && f.siphonExposeT <= 0
          && this._atkBudget > 0 && this._inView(f, cam, viewW, viewH)) {
          this._atkBudget--;
          f.siphonCharge = S.charge;
          f.siphonTx = clamp(ship.x + (ship.vx || 0) * 0.35, 40, this.map.width - 40);
          f.siphonTy = clamp(ship.y + (ship.vy || 0) * 0.35, 40, this.map.height - 40);
        }
      } else if (f.kind === 'herald') {
        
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
            f.heraldExposeT = H.exposeTime;
            events.push({ type: 'heraldExpose', x: f.x, y: f.y, time: H.exposeTime, playerId: ship.playerId });
          }
        } else if (aggro && d < H.far && f.empowerCd <= 0 && this._atkBudget > 0 && this._inView(f, cam, viewW, viewH)) {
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

      
      if (f.kind === 'eel') {
        const E = B.eel;
        const EB = FISH_AI.eel;
        if (f.zapCharge > 0) {
          f.zapCharge -= dt;
          f.pulse = clamp(1 - f.zapCharge / E.charge, 0, 1);
          f.tel = Math.max(f.tel, 1 - f.zapCharge / E.charge);
          if (f.zapCharge <= 0) {
            
            this._spawnBolt(f, f.zapAng, EB, events);
            f.zapFlash = 0.6;
          }
        } else if (aggro && d < E.range && d > E.minRange && f.zapCd <= 0
          && !(ship.cloaked) && this._atkBudget > 0 && this._inView(f, cam, viewW, viewH)) {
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

      
      if (f.kind === 'armored' && aggro) {
        const PR = FISH_AI.armored;
        if (f.press <= 0 && f.pressCd <= 0 && d < PR.alignRange && f.brace <= 0 && this._atkBudget > 0) {
          this._atkBudget--;
          f.press = PR.pressTime;
          f.pressCd = PR.pressCd;
          f.tel = 1;
        }
      }

      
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

      
      if (f.kind === 'elite' && f.affix) {
        const EB = B.elite;
        f.affixCd = Math.max(0, (f.affixCd || 0) - dt);
        if (f.affix === 'venom') {
          
          if (d < EB.venomRadius + ship.radius * 0.4 && f.affixCd <= 0 && !(ship.invincible > 0)) {
            ship.poison = Math.max(ship.poison || 0, EB.venomTime);
            ship.poisonDps = Math.max(ship.poisonDps || 0, EB.venomDps);
            f.affixCd = EB.venomCd;
            f.affixFlash = 1;
            events.push({ type: 'poison', x: ship.x, y: ship.y, playerId: ship.playerId, source: 'elite', affix: 'venom' });
          }
        } else if (f.affix === 'static') {
          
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
        } else if (f.affix === 'hooker') {
          const AI = NEW_ELITE_AI.hooker;
          if (f.hookCharge > 0) {
            f.hookCharge -= dt;
            f.tel = Math.max(f.tel, 0.35 + 0.65 * (1 - f.hookCharge / AI.charge));
            if (f.hookCharge <= 0) {
              f.hookCharge = 0;
              f.hookerCd = AI.cd;
              let hit = false;
              const aim = f.hookAim || 0;
              const dxs = ship.x - f.x, dys = ship.y - f.y;
              const dd = Math.hypot(dxs, dys) || 1;
              const ang = Math.atan2(dys, dxs);
              if (dd <= AI.range && Math.abs(angDiff(ang, aim)) <= AI.halfAngle && !(ship.invincible > 0)) {
                hit = true;
                const dmg = AI.damage * (p.dmgMul || 1);
                ship.hp -= dmg * CONFIG.ship.dmgTaken;
                const pull = Math.max(0, dd - 110);
                ship.vx -= (dxs / dd) * pull * 2.2;
                ship.vy -= (dys / dd) * pull * 2.2;
                events.push({
                  type: 'shipHit', x: ship.x, y: ship.y, sx: f.x, sy: f.y,
                  damage: Math.round(dmg), source: 'elite', kind: 'elite', eliteAffix: 'hooker', playerId: ship.playerId,
                });
                events.push({ type: 'eliteSplit', x: ship.x, y: ship.y, affix: 'hooker', radius: 70, color: '#ffb27a' });
              }
              if (!hit) f.hookExpose = AI.missExpose;
            }
          } else if (aggro && f.hookerCd <= 0 && d < AI.range && d > AI.keepMin * 0.7) {
            f.hookCharge = AI.charge;
            f.hookAim = Math.atan2(ship.y + (ship.vy || 0) * 0.18 - f.y, ship.x + (ship.vx || 0) * 0.18 - f.x);
            f.hookerCd = AI.cd + AI.charge;
            events.push({ type: 'eliteTell', x: f.x, y: f.y, radius: AI.range, color: '#ffb27a', move: 'hooker', charge: AI.charge });
            if (!f._hint) {
              f._hint = true;
              events.push({ type: 'banner', text: NEW_ELITE_AFFIXES.hooker.tip, color: '#ffb27a', long: true });
            }
          }
        } else if (f.affix === 'venomer') {
          const AI = NEW_ELITE_AI.venomer;
          if (f.venomCharge > 0) {
            f.venomCharge -= dt;
            f.tel = Math.max(f.tel, 0.35 + 0.65 * (1 - f.venomCharge / AI.charge));
            if (f.venomCharge <= 0) {
              f.venomCharge = 0;
              f.venomCd = AI.cd;
              const zx = clamp(f.venomTx, 40, this.map.width - 40), zy = clamp(f.venomTy, 40, this.map.height - 40);
              this.zones.push({
                type: 'venom', x: zx, y: zy, r: AI.radius, t: AI.zoneTime, max: AI.zoneTime,
                poisonTime: AI.poisonTime, poisonDps: AI.poisonDps, tagCd: 0, ownerAffix: 'venomer',
              });
              events.push({ type: 'eliteSplit', x: zx, y: zy, affix: 'venomer', radius: AI.radius, color: '#9fe86a' });
            }
          } else if (aggro && f.venomCd <= 0 && d < AI.keepMax + 110) {
            f.venomCharge = AI.charge;
            f.venomTx = clamp(ship.x + (ship.vx || 0) * 0.26, 40, this.map.width - 40);
            f.venomTy = clamp(ship.y + (ship.vy || 0) * 0.26, 40, this.map.height - 40);
            f.venomCd = AI.cd + AI.charge;
            events.push({ type: 'eliteTell', x: f.x, y: f.y, radius: AI.radius, color: '#9fe86a', move: 'venomer', charge: AI.charge });
            if (!f._hint) {
              f._hint = true;
              events.push({ type: 'banner', text: NEW_ELITE_AFFIXES.venomer.tip, color: '#9fe86a', long: true });
            }
          }
        } else if (f.affix === 'sniper') {
          const AI = NEW_ELITE_AI.sniper;
          if (f.sniperCharge > 0) {
            f.sniperCharge -= dt;
            f.tel = Math.max(f.tel, 0.35 + 0.65 * (1 - f.sniperCharge / AI.charge));
            if (f.sniperCharge <= 0) {
              f.sniperCharge = 0;
              f.sniperCd = AI.cd;
              const aim = f.sniperAim || 0;
              this.projectiles.push({
                type: 'sniper', x: f.x + Math.cos(aim) * (f.radius + 6), y: f.y + Math.sin(aim) * (f.radius + 6),
                vx: Math.cos(aim) * AI.projSpeed, vy: Math.sin(aim) * AI.projSpeed,
                r: 8, life: AI.len / AI.projSpeed, dmg: AI.damage, shock: 0, playerId: f.playerId, affix: 'sniper',
              });
              events.push({ type: 'eliteSplit', x: f.x, y: f.y, affix: 'sniper', radius: 44, color: '#bfe8ff' });
            }
          } else if (aggro && f.sniperCd <= 0 && d < AI.keepMax + 80 && d > 120) {
            f.sniperCharge = AI.charge;
            f.sniperAim = Math.atan2(ship.y + (ship.vy || 0) * 0.2 - f.y, ship.x + (ship.vx || 0) * 0.2 - f.x);
            f.sniperCd = AI.cd + AI.charge;
            events.push({ type: 'eliteTell', x: f.x, y: f.y, radius: 52, color: '#bfe8ff', move: 'sniper', charge: AI.charge });
            if (!f._hint) {
              f._hint = true;
              events.push({ type: 'banner', text: NEW_ELITE_AFFIXES.sniper.tip, color: '#bfe8ff', long: true });
            }
          }
        } else if (f.affix === 'trapper') {
          const AI = NEW_ELITE_AI.trapper;
          if (f.trapCharge > 0) {
            f.trapCharge -= dt;
            f.tel = Math.max(f.tel, 0.35 + 0.65 * (1 - f.trapCharge / AI.charge));
            if (f.trapCharge <= 0) {
              f.trapCharge = 0;
              f.trapperCd = AI.cd;
              const zx = clamp(f.trapTx, 40, this.map.width - 40), zy = clamp(f.trapTy, 40, this.map.height - 40);
              this.zones.push({
                type: 'press', x: zx, y: zy, r: AI.radius, t: AI.zoneTime, max: AI.zoneTime,
                drag: AI.drag, push: AI.push, ownerAffix: 'trapper',
              });
              events.push({ type: 'eliteSplit', x: zx, y: zy, affix: 'trapper', radius: AI.radius, color: '#c8a8ff' });
            }
          } else if (aggro && f.trapperCd <= 0 && d < AI.keepMax + 110) {
            f.trapCharge = AI.charge;
            f.trapTx = clamp(ship.x + (ship.vx || 0) * 0.3, 40, this.map.width - 40);
            f.trapTy = clamp(ship.y + (ship.vy || 0) * 0.3, 40, this.map.height - 40);
            f.trapperCd = AI.cd + AI.charge;
            events.push({ type: 'eliteTell', x: f.x, y: f.y, radius: AI.radius, color: '#c8a8ff', move: 'trapper', charge: AI.charge });
            if (!f._hint) {
              f._hint = true;
              events.push({ type: 'banner', text: NEW_ELITE_AFFIXES.trapper.tip, color: '#c8a8ff', long: true });
            }
          }
        }
      }

      if (f.scared > 0) {
        
        const fleeA = Math.atan2(-dy, -dx);
        f.angle = lerpAngle(f.angle, fleeA, Math.min(1, dt * 5));
        const sp = c.chaseSpeed * 1.7 * p.speedMul * (f.speedK || 1) * (f.slowT > 0 ? 0.55 : 1);
        f.vx = Math.cos(f.angle) * sp;
        f.vy = Math.sin(f.angle) * sp;
      } else if (aggro) {
        
        const orbitR = c.orbitRadius * (f.orbitMul || 1);
        const SB = FISH_BEHAVIOR.swift;
        const isSwift = f.kind === 'swift';
        
        const GW = DASH_WINDUP;
        let aimX = ship.x, aimY = ship.y;
        const customAI = f.kind === 'rammer' || f.kind === 'siphon' || f.kind === 'herald'
          || f.kind === 'poison' || f.newElite;
        
        if (!customAI) {
        if (f.kind === 'common' || f.kind === 'poison') {
          const CA = FISH_AI.common;
          if (f.roleT <= 0) {
            f.roleT = CA.roleTime[0] + this.rand() * (CA.roleTime[1] - CA.roleTime[0]);
            const r = this.rand();
            f.role = r < CA.intercept ? 'intercept' : r < CA.intercept + CA.flank ? 'flank' : 'chase';
          }
        }
        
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
          
          const H = FISH_AI.herring;
          const ring = Math.min(H.ring, d * 0.92);
          aimX += Math.cos(f.slotA + Math.sin(f.wobble * 0.25) * H.slotJitter) * ring;
          aimY += Math.sin(f.slotA + Math.sin(f.wobble * 0.25) * H.slotJitter) * ring;
        } else if (f.kind === 'puffer') {
          
          const ha = ship.angle;
          aimX += Math.cos(ha + f.orbitDir * Math.PI / 2) * FISH_AI.puffer.flankOff;
          aimY += Math.sin(ha + f.orbitDir * Math.PI / 2) * FISH_AI.puffer.flankOff;
        }
        if (d > orbitR * 2.2) f.mode = 'approach';
        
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
        } else if (f.kind === 'poison' && f.poisonCharge > 0) {
          targetA = Math.atan2(f.poisonTy - f.y, f.poisonTx - f.x);
          sp = 0;
        } else if (f.kind === 'poison') {
          const P = FISH_AI.poison;
          if (d < P.minRange) {
            targetA = toShip + Math.PI + f.orbitDir * 0.45;
            sp = c.chaseSpeed * 0.95 * p.speedMul * sk * sl;
          } else if (d > P.range * 0.86) {
            targetA = toShip;
            sp = c.chaseSpeed * 0.9 * p.speedMul * sk * sl;
          } else {
            targetA = toShip + f.orbitDir * 1.15;
            sp = c.orbitSpeed * 0.72 * p.speedMul * sk * sl;
          }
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
        } else if (f.newElite && (f.affix === 'hooker' || f.affix === 'venomer' || f.affix === 'sniper' || f.affix === 'trapper')) {
          const AI = NEW_ELITE_AI[f.affix];
          const charge = f.affix === 'hooker' ? f.hookCharge : f.affix === 'venomer' ? f.venomCharge : f.affix === 'sniper' ? f.sniperCharge : f.trapCharge;
          if (charge > 0) {
            targetA = f.affix === 'hooker' ? f.hookAim : f.affix === 'sniper' ? f.sniperAim : toShip;
            sp = 0;
          } else if (d < AI.keepMin) {
            targetA = toShip + Math.PI + f.orbitDir * 0.45;
            sp = c.chaseSpeed * 0.95 * p.speedMul * sk * sl;
          } else if (d > AI.keepMax) {
            targetA = toShip;
            sp = c.chaseSpeed * 0.88 * p.speedMul * sk * sl;
          } else {
            targetA = toShip + f.orbitDir * 1.35;
            sp = c.orbitSpeed * 0.8 * p.speedMul * sk * sl;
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
          
          targetA = f.zapAng;
          sp = 0;
        } else if (f.kind === 'angler' && (f.lureCharge > 0 || f.summonCharge > 0)) {
          
          targetA = Math.atan2(dy, dx);
          sp = 0;
        } else if (f.kind === 'armored' && f.press > 0) {
          
          targetA = Math.atan2(dy, dx);
          sp = c.chaseSpeed * FISH_AI.armored.pressMul * p.speedMul * sk * sl;
        } else if (f.mode === 'orbit') {
          const ringR = orbitR * (this._crowded ? 1.4 : 1);
          const rad = clamp((d - ringR) / Math.max(ringR, 1), -0.8, 0.8);
          targetA = toShip + f.orbitDir * 1.25 + rad * 0.7;
          sp = c.orbitSpeed * p.speedMul * sk * sl * (f.kind === 'herring' ? 1.06 : 1);
        } else if (f.mode === 'windup') {
          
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
          
          sp *= (f.kind === 'elite' ? 0.2 : FISH_BEHAVIOR.armored.braceSlow);
        }
        
        if ((f.empowerT || 0) > 0) sp *= FISH_AI.herald.haste;
        const turnRate = f.mode === 'orbit' ? 4.2
          : f.kind === 'armored' && f.press > 0 ? 2.2 : 3.5;
        f.angle = lerpAngle(f.angle, targetA, Math.min(1, dt * turnRate));
        f.vx = Math.cos(f.angle) * sp;
        f.vy = Math.sin(f.angle) * sp;
        
        if (d < f.radius + ship.radius) {
          const ram = CONFIG.weapons.ram;
          const ramLv = Math.min(ram.hit.length - 1, ship.ramLevel || 0);
          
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
          
          if (f.touchCd <= 0 && !(ship.invincible > 0)) {
            f.touchCd = c.touchCooldown;
            const kc = CONFIG.fish.kinds[f.kind] || {};
            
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
            
            let dmg = c.touchDamage * p.dmgMul * (f.dmgK || 1) * (f.lanternT > 0 ? 0.8 : 1);
            if (bowRule && !frontal) {
              dmg *= (bowCfg.flankMul || 1.25);
              if (ship.ruleStats) ship.ruleStats.ramFlank++;
            }
            if (wardRule && isDanger && ship.ruleStats) ship.ruleStats.wardDanger++;
            
            if (wardRule && isDanger && wardCfg && wardCfg.dangerMul) dmg *= wardCfg.dangerMul;
            
            if (f.kind === 'rammer' && f.rushT > 0) {
              dmg *= FISH_AI.rammer.hitMul;
              f.rushT = 0;
              f.mode = 'orbit';
              f.modeT = 1.2;
              f.rushCd = FISH_AI.rammer.cd;
            }
            
            if ((ship.barnacleLevel || 0) > 0 && (f.barnacleCd || 0) <= 0) {
              const BW = CONFIG.weapons.barnacle;
              const lv = Math.min(BW.maxLevel, ship.barnacleLevel) - 1;
              f.barnacleT = Math.max(f.barnacleT || 0, BW.time[lv]);
              f.barnacleAmp = BW.amp[lv];
              f.barnacleCd = BW.cd;
              f.slowT = Math.max(f.slowT || 0, BW.time[lv]);
              events.push({ type: 'barnacle', x: f.x, y: f.y, playerId: ship.playerId });
            }

            
            if (kc.zap) {
              ship.shock = Math.max(ship.shock || 0, kc.zap.shock);
              f.zapFlash = 1;
              f.zapX = ship.x;
              f.zapY = ship.y;
              events.push({ type: 'eelZap', x: f.x, y: f.y, x2: ship.x, y2: ship.y });
            }
            
            if ((kc.poison && f.kind !== 'poison') || f.affix === 'venom') {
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

    
    
    this._separateFishes();
  }

  
  _updateFormations(dt, ships, events, stage, cap) {
    this._formT = (this._formT || 0) + dt;
    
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
    if (room < Math.min(3, slot.kinds.length)) return; 
    this._spawnFormation(slot, ships, events, stage, room);
    this._formIdx = idx + 1;
  }

  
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
    } else { 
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
    } else if (f.affix === 'hooker') {
      events.push({ type: 'banner', text: '拖钩手伏诛 · 钩线松脱，可趁机拉开', color: '#ffb27a', long: true });
    } else if (f.affix === 'venomer') {
      for (let i = this.zones.length - 1; i >= 0; i--) {
        const z = this.zones[i];
        if (z.type === 'venom' && z.ownerAffix === 'venomer' && Math.hypot(z.x - f.x, z.y - f.y) < 320) this.zones.splice(i, 1);
      }
      events.push({ type: 'banner', text: '毒雾鳐伏诛 · 周围毒雾散去', color: '#9fe86a', long: true });
    } else if (f.affix === 'sniper') {
      events.push({ type: 'banner', text: '礁矛手伏诛 · 蓄力站位已破', color: '#bfe8ff', long: true });
    } else if (f.affix === 'trapper') {
      events.push({ type: 'banner', text: '潮笼客伏诛 · 潮笼失去维系', color: '#c8a8ff', long: true });
    }
    events.push({ type: 'eliteSplit', x: f.x, y: f.y, affix: f.affix, radius: 120, color: info.ring });
    
    events.push({
      type: 'kill', x: f.x, y: f.y, score: info.bounty.score, xp: info.bounty.xp,
      kind: 'eliteBounty', playerId: pid, damage: 0, src: 'eliteBounty',
    });
  }

  
  _spawnBolt(f, ang, EB, events) {
    const ca = Math.cos(ang), sa = Math.sin(ang);
    this.projectiles.push({
      type: 'water', x: f.x + ca * f.radius, y: f.y + sa * f.radius,
      vx: ca * EB.boltSpeed, vy: sa * EB.boltSpeed,
      r: EB.boltRadius, life: EB.boltLife, dmg: EB.boltDamage, shock: EB.boltShock,
      playerId: f.playerId,
    });
    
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

  
  
  _updateAttacks(dt, ships, events, p) {
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const z = this.zones[i];
      z.t -= dt;
      if (z.t <= 0) { this.zones.splice(i, 1); continue; }
      if (z.type === 'venom') z.tagCd = Math.max(0, (z.tagCd || 0) - dt);
      for (const s of ships) {
        if (!s || s.wreck) continue;
        const dx = s.x - z.x, dy = s.y - z.y;
        const rr = z.r + (s.radius || 20) * 0.7;
        if (dx * dx + dy * dy < rr * rr) {
          if (z.drag) {
            const k = Math.exp(-dt * z.drag);
            s.vx *= k;
            s.vy *= k;
          }
          if (z.type === 'press' && z.push) {
            const d = Math.hypot(dx, dy) || 1;
            s.vx += (dx / d) * z.push * dt;
            s.vy += (dy / d) * z.push * dt;
          }
          if (z.type === 'venom') {
            s.poison = Math.max(s.poison || 0, z.poisonTime || 1.6);
            s.poisonDps = Math.max(s.poisonDps || 0, z.poisonDps || 1.8);
            if ((z.tagCd || 0) <= 0) {
              z.tagCd = 0.6;
              events.push({ type: 'poison', x: s.x, y: s.y, playerId: s.playerId, source: 'poison', kind: 'poison' });
            }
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

  
  _pufferBoom(f, ship, events) {
    f.exploded = true;
    const P = CONFIG.fish.kinds.puffer.puff;
    const credit = ship ? ship.playerId : 0;
    events.push({ type: 'pufferBoom', x: f.x, y: f.y, radius: P.radius });
    
    const BO = FISH_AI.puffer;
    this.zones.push({ type: 'boil', x: f.x, y: f.y, r: BO.boilRadius, t: BO.boilTime, max: BO.boilTime, drag: BO.boilDrag });
    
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

  
  
  
  _separateFishes() {
    const fishes = this.fishes;
    const n = fishes.length;
    if (n < 2) return;

    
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
    if (!grid) { grid = this._sepGrid = new Map(); this._sepBucketPool = []; }
    const pool = this._sepBucketPool || (this._sepBucketPool = []);
    for (const b of grid.values()) { b.length = 0; if (pool.length < 256) pool.push(b); }
    grid.clear();
    for (let i = 0; i < n; i++) {
      const f = fishes[i];
      if (f.dead) continue;
      const k = keyOf(f);
      let bucket = grid.get(k);
      if (!bucket) { bucket = pool.pop() || []; grid.set(k, bucket); }
      bucket.push(f);
      f._sepX = 0;
      f._sepY = 0;
    }

    const SLOP = 1.5;      
    const PUSH = 0.55;     
    const MAX_PAIR = 10;   
    const MAX_STEP = 6;    

    
    const dirs = SEP_DIRS;
    for (const [key, bucket] of grid) {
      const cx = (key / 4096) | 0;
      const cy = key - cx * 4096;
      for (let di = 0; di < dirs.length; di++) {
        const ox = cx + dirs[di][0], oy = cy + dirs[di][1];
        const other = di === 0 ? bucket : grid.get(ox * 4096 + oy);
        if (!other) continue;
        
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
              
              const a = f.wobble * 0.37 + o.wobble * 0.11;
              nx = Math.cos(a); ny = Math.sin(a); d = 0;
            } else {
              nx = dx / d; ny = dy / d;
            }
            const overlap = rr - d;
            if (overlap <= SLOP) continue;
            const push = Math.min(overlap - SLOP, MAX_PAIR) * PUSH;
            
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

  
  _wander(f, dt, p, c) {
    f.wanderA += (this.rand() - 0.5) * 2.4 * dt;
    const wob = Math.sin(f.wobble) * c.wobbleAmp;
    f.angle = lerpAngle(f.angle, f.wanderA + wob * 0.3, Math.min(1, dt * 1.6));
    const sl = f.slowT > 0 ? 0.55 : 1;
    f.vx = Math.cos(f.angle) * c.wanderSpeed * p.speedMul * sl;
    f.vy = Math.sin(f.angle) * c.wanderSpeed * p.speedMul * sl;
  }

  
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
    
    for (const affix of NEW_ELITE_AFFIX_IDS) {
      const f = this._makeKind(cx, cy, 'elite', 4, 1, affix);
      f.angle = 0; f.wobble = 0.7; f.scale = 1;
      if (affix === 'warden') f.wardenCharge = 0.5;
      if (affix === 'bulwark') { f.bulwarkCharge = 0.5; f.bulwarkAim = 0; }
      if (affix === 'reaver') { f.reaverCharge = 0.5; f.reaverAim = 0; }
      if (affix === 'hooker') { f.hookCharge = 0.4; f.hookAim = 0; }
      if (affix === 'venomer') { f.venomCharge = 0.4; f.venomTx = cx + 60; f.venomTy = cy; }
      if (affix === 'sniper') { f.sniperCharge = 0.4; f.sniperAim = 0; }
      if (affix === 'trapper') { f.trapCharge = 0.4; f.trapTx = cx + 60; f.trapTy = cy; }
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
      
      const h = sea.heightAt(f.x, f.y);
      const submerge = 0.55 + h * 0.35;

      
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
      
      if (f.kind === 'elite' && f.affix) this._drawAffixTell(ctx, f);
      ctx.rotate(f.angle);
      const vk = f.elite ? 1.08 : 1.15;
      ctx.scale(f.scale * vk, f.scale * vk);
      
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
      
      if (f.elite) {
        const ring = f.affix && CONFIG.fish.affixes[f.affix] ? CONFIG.fish.affixes[f.affix].ring : '#ffd67a';
        if (this._fx >= 1) {
          const pulse = 0.5 + 0.5 * Math.sin(f.wobble * 0.75);
          ctx.save();
          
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

      
      
      // P24 视觉线「敌人」接入点（待接）：p24Enemy_<kind> ready 后优先于旧贴图/程序绘制
      const p24Enemy = this.artFish !== false && images && images.get(`p24Enemy_${f.kind}`)
        && !(f.kind === 'elite' && NEW_ELITE_AFFIXES[f.affix]);
      const art = p24Enemy || (this.artFish !== false && look && look.art && images && images.get(look.art)
        && !(f.kind === 'elite' && NEW_ELITE_AFFIXES[f.affix]));
      if (art && typeof art === 'object') {
        // 暗海轮廓光：敌鱼身后垫一层冷色/精英暖色微光，避免黑鱼埋进黑水里
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha *= f.elite ? 0.30 : 0.24;
        ctx.fillStyle = f.elite ? '#ffc56e' : '#46a6b6';
        ctx.beginPath();
        ctx.ellipse(0, 0, r * (f.elite ? 2.05 : 1.72), r * (f.elite ? 1.45 : 1.22), 0, 0, TWO_PI);
        ctx.fill();
        ctx.restore();
        this._drawFishArt(ctx, f, r, art, look || KIND_LOOK.common);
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
        
        const hit = this._hitOn(f);
        const wag = Math.sin(f.wobble * 0.7) * 0.5;
        const dash = f.mode === 'dash';
        
        ctx.beginPath();
        ctx.moveTo(-r * 1.45, 0);
        ctx.lineTo(-r * 2.05, -r * 0.5 + wag * r * 0.2);
        ctx.lineTo(-r * 2.05, r * 0.5 + wag * r * 0.2);
        ctx.closePath();
        ctx.fillStyle = hit ? '#7a3232' : '#1a262c';
        ctx.fill();
        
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
        
        ctx.strokeStyle = hit ? '#ffd0d0' : (dash ? '#ffe0a0' : 'rgba(184,154,90,0.85)');
        ctx.lineWidth = dash ? 2 : 1.4;
        ctx.stroke();
        
        ctx.strokeStyle = hit ? '#ffd0d0' : 'rgba(150,175,180,0.45)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        for (let i = -1; i <= 1; i++) {
          const cx = i * r * 0.42, a0 = -Math.PI * 0.46, a1 = Math.PI * 0.46;
          ctx.moveTo(cx + r * 0.15 * Math.cos(a0), r * 0.78 * Math.sin(a0));
          ctx.ellipse(cx, 0, r * 0.15, r * 0.78, 0, a0, a1);
        }
        ctx.stroke();
        
        ctx.fillStyle = hit ? '#ffd0d0' : 'rgba(216,185,120,0.8)';
        ctx.beginPath();
        for (let i = -1; i <= 1; i++) {
          const cx = i * r * 0.42, cy = -r * 0.66, rr = r * 0.055;
          ctx.moveTo(cx + rr, cy);
          ctx.arc(cx, cy, rr, 0, TWO_PI);
        }
        ctx.fill();
        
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
      
      ctx.restore();

      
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
        
        ctx.globalAlpha *= 0.7;
        ctx.beginPath();
        ctx.moveTo(-r * 1.4, -r * 0.3);
        ctx.quadraticCurveTo(-r * 2.2, 0, -r * 1.4, r * 0.3);
        ctx.stroke();
        ctx.restore();
      }

      
      if (f.brace > 0) {
        ctx.save();
        const shieldCol = f.kind === 'elite' ? '#ffe3a2' : '#ffd98e';
        ctx.globalAlpha = 0.5 + 0.3 * Math.sin(f.wobble * 10);
        ctx.strokeStyle = shieldCol;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(px, py, r * 1.7, f.angle - 0.95, f.angle + 0.95);
        ctx.stroke();
        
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
      // P22-Q07 易伤/护盾/毒池预警环
      if ((f.armorExposeT || 0) > 0 || (f.siphonExposeT || 0) > 0 || (f.anglerExposeT || 0) > 0 || (f.heraldExposeT || 0) > 0 || (f.poisonExposeT || 0) > 0) {
        ctx.save();
        ctx.globalAlpha = 0.65 + 0.25 * Math.sin(f.wobble * 2.2);
        ctx.strokeStyle = '#ffd98e';
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.arc(px, py, r * 1.85 + 5, 0, TWO_PI);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }
      if ((f.heraldGuardT || 0) > 0) {
        ctx.save();
        ctx.globalAlpha = 0.42 + 0.16 * Math.sin(f.wobble * 1.6);
        ctx.strokeStyle = '#b8f0a8';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(px, py, r * 1.7, 0, TWO_PI);
        ctx.stroke();
        ctx.restore();
      }
      if (f.kind === 'poison' && f.poisonCharge > 0) {
        const P = FISH_AI.poison;
        const k = 1 - f.poisonCharge / P.charge;
        const tx = f.poisonTx - cam.x, ty = f.poisonTy - cam.y;
        ctx.save();
        dangerDisc(ctx, tx, ty, P.poolRadius, P.poolRadius, {
          t: f.wobble || 0, phase: 0.6, lw: 2.2, hatchGap: 10, alpha: 0.62 + 0.3 * k,
        });
        ctx.globalAlpha = 0.55 + 0.25 * k;
        ctx.strokeStyle = '#9fe86a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(tx, ty, P.poolRadius * (1.02 - 0.35 * k), 0, TWO_PI);
        ctx.stroke();
        ctx.restore();
      }
      if (f.kind === 'angler' && (f.lureCharge > 0 || f.pulse > 0)) {
        const lure = CONFIG.fish.kinds.angler.lure;
        ctx.save();
        if (f.lureCharge > 0) {
          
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
          
          ctx.globalAlpha = f.pulse * 0.35;
          ctx.strokeStyle = '#c8dde0';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(px, py, (1 - f.pulse) * lure.radius, 0, TWO_PI);
          ctx.stroke();
        }
        ctx.restore();
      }
      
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

    
    for (const z of this.zones) {
      const px = z.x - cam.x, py = z.y - cam.y;
      if (px < -z.r || px > cam.viewW + z.r || py < -z.r || py > cam.viewH + z.r) continue;
      const k = clamp(z.t / (z.max || 1), 0, 1);
      const elapsed = (z.max || 1) - z.t;
      ctx.save();
      if (z.type === 'ink') {
        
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
      } else if (z.type === 'venom') {
        
        dangerDisc(ctx, px, py, z.r, z.r * 0.8, {
          t: elapsed, phase: 0.6, lw: 2.4, hatchGap: 11, alpha: 0.72 + 0.28 * k,
        });
        ctx.globalAlpha = 0.2 * k + 0.12;
        ctx.fillStyle = '#5a8a3a';
        ctx.beginPath();
        ctx.ellipse(px, py, z.r * 0.94, z.r * 0.76, 0, 0, TWO_PI);
        ctx.fill();
        ctx.globalAlpha = 0.6 * k + 0.25;
        ctx.strokeStyle = '#b8e87a';
        ctx.lineWidth = 1.4;
        for (let i = 0; i < 10; i++) {
          const a = i * 2.399 + elapsed * 0.8;
          const rr = z.r * (0.2 + ((i * 0.618) % 0.7));
          const bx = px + Math.cos(a) * rr, by = py + Math.sin(a) * rr * 0.78;
          const br = 1.6 + ((i + Math.floor(elapsed * 5)) % 3) * 1.1;
          ctx.beginPath(); ctx.arc(bx, by, br, 0, TWO_PI); ctx.stroke();
        }
      } else if (z.type === 'press') {
        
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

    
    
    for (const b of this.projectiles) {
      const px = b.x - cam.x, py = b.y - cam.y;
      if (px < -40 || px > cam.viewW + 40 || py < -40 || py > cam.viewH + 40) continue;
      const ang = Math.atan2(b.vy, b.vx);
      enemyBullet(ctx, px, py, ang, b.r, b.type, sea ? sea.time : 0);
    }
  }

  
  _drawRammer(ctx, f, r) {
    const hit = f.hitFlash > 0;
    const wag = Math.sin(f.wobble * 0.7) * 0.45;
    const rush = f.rushT > 0;
    const wind = f.rushWindup > 0;
    const stun = f.stunT > 0;
    
    ctx.beginPath();
    ctx.moveTo(-r * 1.25, 0);
    ctx.lineTo(-r * 2.05, -r * 0.62 + wag * r * 0.25);
    ctx.lineTo(-r * 1.7, 0);
    ctx.lineTo(-r * 2.05, r * 0.62 + wag * r * 0.25);
    ctx.closePath();
    ctx.fillStyle = hit ? ART.coral : ART.woodDark;
    ctx.fill();
    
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
    
    ctx.strokeStyle = artHexA(ART.ink, 0.5);
    ctx.lineWidth = 1.1;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(r * 0.5 + i * r * 0.2, r * 0.35);
      ctx.lineTo(r * 0.72 + i * r * 0.2, r * 0.66);
      ctx.stroke();
    }
    
    ctx.strokeStyle = hit ? ART.paperLight : artHexA(ART.amber, 0.78);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(r * 0.7, -r * 0.56);
    ctx.lineTo(-r * 0.5, -r * 0.68);
    ctx.lineTo(-r * 1.3, -r * 0.34);
    ctx.stroke();
    
    ctx.strokeStyle = hit ? ART.paperLight : (rush ? ART.amberLight : wind ? ART.brass || ART.amber : artHexA(ART.paper, 0.62));
    ctx.lineWidth = rush ? 2.6 : 1.6;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(r * 1.3, s * r * 0.34);
      ctx.lineTo(r * 2.15, s * r * 0.5);
      ctx.stroke();
    }
    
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

  
  _drawSiphon(ctx, f, r) {
    const hit = f.hitFlash > 0;
    const charge = f.siphonCharge > 0;
    
    ctx.beginPath();
    ctx.moveTo(-r * 1.2, 0);
    ctx.quadraticCurveTo(-r * 0.4, -r * 1.1, r * 1.15, -r * 0.5);
    ctx.quadraticCurveTo(r * 1.5, 0, r * 1.15, r * 0.5);
    ctx.quadraticCurveTo(-r * 0.4, r * 1.1, -r * 1.2, 0);
    ctx.closePath();
    ctx.fillStyle = hit ? ART.coral : '#1E5556';
    ctx.fill();
    inkStroke(ctx, 2.4, ART.ink);
    
    ctx.strokeStyle = hit ? ART.paperLight : artHexA(ART.paper, 0.62);
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 4; i++) {
      const a = -0.75 + i * 0.5;
      ctx.beginPath();
      ctx.moveTo(-r * 1.1, 0);
      ctx.quadraticCurveTo(r * 0.1, Math.sin(a) * r * 0.9, r * 1.1, Math.sin(a) * r * 0.62);
      ctx.stroke();
    }
    
    const open = charge ? 1.15 : 0.85;
    ctx.fillStyle = hit ? ART.coral : ART.ink;
    ctx.beginPath();
    ctx.ellipse(r * 1.25, 0, r * 0.36 * open, r * 0.42, 0, 0, TWO_PI);
    ctx.fill();
    ctx.strokeStyle = charge ? ART.amberLight : artHexA(ART.paper, 0.62);
    ctx.lineWidth = charge ? 2 : 1.3;
    ctx.stroke();
    
    ctx.fillStyle = charge ? ART.paperLight : ART.verdigLight;
    ctx.beginPath();
    ctx.arc(r * 0.45, -r * 0.25, r * 0.12, 0, TWO_PI);
    ctx.fill();
  }

  
  _drawHerald(ctx, f, r) {
    const hit = f.hitFlash > 0;
    const wag = Math.sin(f.wobble * 1.3) * 0.5;
    const charge = f.empowerCharge > 0;
    
    ctx.beginPath();
    ctx.moveTo(-r * 1.05, 0);
    ctx.lineTo(-r * 1.85, -r * 0.55 + wag * r * 0.3);
    ctx.lineTo(-r * 1.45, 0);
    ctx.lineTo(-r * 1.85, r * 0.55 + wag * r * 0.3);
    ctx.closePath();
    ctx.fillStyle = hit ? ART.coral : ART.tide;
    ctx.fill();
    
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.35, r * 0.58, 0, 0, TWO_PI);
    ctx.fillStyle = hit ? ART.coral : '#1F5A4C';
    ctx.fill();
    ctx.strokeStyle = hit ? ART.paperLight : artHexA(ART.paper, 0.55);
    ctx.lineWidth = 2.2;
    ctx.stroke();
    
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
    
    ctx.fillStyle = charge ? ART.amberLight : ART.verdigLight;
    ctx.beginPath();
    ctx.arc(r * 0.75, r * 0.18, r * (charge ? 0.28 : 0.18), 0, TWO_PI);
    ctx.fill();
    
    ctx.fillStyle = hit ? ART.paperLight : ART.paper;
    ctx.beginPath();
    ctx.arc(r * 0.95, -r * 0.18, r * 0.1, 0, TWO_PI);
    ctx.fill();
  }

  
  
  _drawElite(ctx, f, r) {
    const baseA = ctx.globalAlpha;
    const hit = this._hitOn(f);
    const wag = Math.sin(f.wobble) * 0.5;
    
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
    
    ctx.strokeStyle = 'rgba(120,200,210,0.35)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(r * 0.14, -r * 0.02, r * 0.3, -0.7, 0.7);
    ctx.stroke();
    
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

  
  _eliteBody(ctx, r, wag, hit, mid, low) {
    
    ctx.beginPath();
    ctx.moveTo(-r * 1.02, 0);
    ctx.lineTo(-r * 1.95, -r * 0.6 + wag * r * 0.3);
    ctx.quadraticCurveTo(-r * 1.55, 0, -r * 1.95, r * 0.56 + wag * r * 0.3);
    ctx.closePath();
    ctx.fillStyle = hit ? ART.coral : (low || ART.ink);
    ctx.fill();
    
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(r * 0.12, s * r * 0.46);
      ctx.lineTo(-r * 0.42, s * r * 0.86);
      ctx.lineTo(-r * 0.12, s * r * 0.44);
      ctx.closePath();
      ctx.fillStyle = hit ? ART.coral : ART.tide;
      ctx.fill();
    }
    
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
    
    ctx.strokeStyle = 'rgba(140,220,230,0.28)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-r * 0.7, r * 0.02);
    ctx.quadraticCurveTo(r * 0.1, r * 0.12, r * 0.9, r * 0.04);
    ctx.stroke();
  }

  
  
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

  
  _drawNewElite(ctx, f, r) {
    const hit = this._hitOn(f);
    const wag = Math.sin(f.wobble * 1.2) * 0.5;
    if (f.affix === 'warden') {
      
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
      
      ctx.fillStyle = hit ? '#a05a5a' : '#31545c';
      ctx.beginPath();
      ctx.moveTo(r * 1.08, 0);
      ctx.lineTo(r * 0.42, -r * 0.58);
      ctx.lineTo(r * 0.42, r * 0.58);
      ctx.closePath();
      ctx.fill();
      
      ctx.strokeStyle = 'rgba(180,220,225,0.4)';
      ctx.lineWidth = 1.1;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(-r * 0.55 + i * r * 0.36, -r * 0.7);
        ctx.lineTo(-r * 0.55 + i * r * 0.36, r * 0.7);
        ctx.stroke();
      }
      
      ctx.strokeStyle = expose ? '#ffe08a' : 'rgba(255,224,138,0.45)';
      ctx.lineWidth = expose ? 2.4 : 1.4;
      ctx.beginPath();
      ctx.moveTo(r * 0.2, -r * 0.36);
      ctx.lineTo(r * 0.45, -r * 0.1);
      ctx.lineTo(r * 0.28, r * 0.08);
      ctx.lineTo(r * 0.5, r * 0.36);
      ctx.stroke();
    } else {
      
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

  
  
  _drawFishArt(ctx, f, r, img, look) {
    if (!img || (typeof img !== 'object' && typeof img !== 'function')) return;
    const L = look || KIND_LOOK[f.kind] || { span: 4.6, accent: '#E8B36A', pose: 'flex' };
    const ar = (img.naturalWidth || img.width) / (img.naturalHeight || img.height) || 1;
    let w = r * L.span;
    let h = w / ar;
    
    if (f.kind === 'puffer' && f.puff > 0) {
      w *= 1 + 0.18 * f.puff;
      h = w / ar;
    }
    const acc = L.accent || '#E8B36A';
    const wood = this._fx >= 1 ? _woodcutFish(img) : img;

    
    let glow = 0, glowCol = ART.amber, gx = 0, gy = 0, gr = 0;
    if (f.kind === 'puffer' && f.puff > 0) {
      glow = 0.5 + 0.5 * Math.sin(f.wobble * 6);
      glowCol = WARN.danger; gr = w * 0.58;
    } else if (f.kind === 'angler' && f.lureCharge > 0) {
      glow = 0.45 + 0.45 * Math.sin(f.wobble * 7);
      glowCol = ART.amber; gx = w * 0.46; gy = -h * 0.18; gr = w * 0.24;
    }
    if (glow > 0 && this._fx >= 1) {
      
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

    
    if (f.kind === 'elite' && f.affix === 'splitter') {
      ctx.save();
      ctx.globalAlpha *= 0.32;
      ctx.fillStyle = ART.coral;
      ctx.beginPath();
      ctx.ellipse(-w * 0.16, h * 0.1, w * 0.38, h * 0.42, 0, 0, TWO_PI);
      ctx.fill();
      ctx.restore();
    }
    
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
    
    if (this._fx >= 1) {
      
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
    
    ctx.beginPath();
    ctx.moveTo(-r * 1.5, 0);
    ctx.lineTo(-r * 2.55, -r * 1.0 + wag * r * 0.3);
    ctx.lineTo(-r * 1.95, wag * r * 0.08);
    ctx.lineTo(-r * 2.55, r * 1.0 + wag * r * 0.3);
    ctx.closePath();
    ctx.fillStyle = hit ? '#8a3a3a' : '#24566a';
    ctx.fill();
    
    ctx.beginPath();
    ctx.moveTo(-r * 0.6, -r * 0.36);
    ctx.lineTo(-r * 0.05, -r * 1.2);
    ctx.lineTo(r * 0.5, -r * 0.34);
    ctx.closePath();
    ctx.fillStyle = hit ? '#7a3232' : '#1b4554';
    ctx.fill();
    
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
    
    ctx.strokeStyle = 'rgba(159,232,255,0.9)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(r * 1.5, 0);
    ctx.quadraticCurveTo(0, -r * 0.28, -r * 1.35, 0);
    ctx.stroke();
    
    ctx.fillStyle = hit ? '#ffd0d0' : '#d8fbff';
    ctx.beginPath();
    ctx.arc(r * 1.05, -r * 0.12, r * 0.12, 0, TWO_PI);
    ctx.fill();
    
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
    
    ctx.beginPath();
    ctx.moveTo(-rr * 0.9, 0);
    ctx.lineTo(-rr * 1.55, -rr * 0.45);
    ctx.lineTo(-rr * 1.55, rr * 0.45);
    ctx.closePath();
    ctx.fillStyle = hit ? '#7a3232' : '#2a2620';
    ctx.fill();
    
    ctx.beginPath();
    ctx.arc(0, 0, rr, 0, TWO_PI);
    ctx.fillStyle = hit ? '#8a3a3a' : (puff > 0.5 ? '#5a3a24' : '#3a3528');
    ctx.fill();
    
    ctx.save();
    ctx.globalAlpha *= 0.55;
    ctx.beginPath();
    ctx.arc(0, rr * 0.22, rr * 0.62, 0, TWO_PI);
    ctx.fillStyle = '#d97a3a';
    ctx.fill();
    ctx.restore();
    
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
    
    ctx.translate(0, Math.sin(f.wobble * 0.9) * r * 0.12);
    
    ctx.save();
    ctx.globalAlpha *= 0.13;
    ctx.fillStyle = '#8fe06a';
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.65, r * 0.85, 0, 0, TWO_PI);
    ctx.fill();
    ctx.restore();
    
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
    
    ctx.beginPath();
    ctx.moveTo(-r * 1.25, 0);
    ctx.lineTo(-r * 1.85, -r * 0.42);
    ctx.lineTo(-r * 1.55, 0);
    ctx.lineTo(-r * 1.85, r * 0.42);
    ctx.closePath();
    ctx.fillStyle = hit ? '#7a3232' : '#1a2b20';
    ctx.fill();
    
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
    
    ctx.globalAlpha = baseA * glow * 0.9;
    ctx.fillStyle = '#a0f078';
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(-r * 0.15 - i * r * 0.32, r * (0.02 + i * 0.04), r * 0.07, 0, TWO_PI);
      ctx.fill();
    }
    ctx.globalAlpha = baseA;
    
    ctx.fillStyle = hit ? '#fff' : '#b7ff8a';
    ctx.beginPath();
    ctx.arc(r * 0.85, -r * 0.18, r * 0.11, 0, TWO_PI);
    ctx.fill();
  }

  _drawEel(ctx, f, r) {
    const hit = this._hitOn(f);
    const dash = f.mode === 'dash';
    const seg = 10;
    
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
    
    ctx.fillStyle = '#d8fbff';
    ctx.beginPath();
    ctx.arc(r * 1.85, -r * 0.12, r * 0.09, 0, TWO_PI);
    ctx.fill();
    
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
    
    ctx.save();
    ctx.globalAlpha *= 0.22 + pulse * 0.22;
    ctx.fillStyle = '#ffce78';
    ctx.beginPath();
    ctx.arc(r * 1.6, -r * 0.95, r * (charge ? 0.78 : 0.62), 0, TWO_PI);
    ctx.fill();
    ctx.restore();
    
    ctx.strokeStyle = hit ? '#ffd0d0' : '#4a4236';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(r * 0.45, -r * 0.62);
    ctx.quadraticCurveTo(r * 1.15, -r * 1.35, r * 1.6, -r * 0.95);
    ctx.stroke();
    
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
    
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.2, r * 0.82, 0, 0, TWO_PI);
    ctx.fillStyle = hit ? '#8a3a3a' : '#2b3044';
    ctx.fill();
    ctx.strokeStyle = hit ? '#ffd0d0' : 'rgba(255,206,120,0.3)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    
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
    
    ctx.fillStyle = '#ffe0a0';
    ctx.beginPath();
    ctx.arc(r * 0.62, -r * 0.3, r * 0.1, 0, TWO_PI);
    ctx.fill();
  }

  _drawHerring(ctx, f, r) {
    const hit = this._hitOn(f);
    const v = f.variant || 0;
    const wag = Math.sin(f.wobble * 1.8) * 0.55;
    
    ctx.beginPath();
    ctx.moveTo(-r * 1.15, 0);
    ctx.lineTo(-r * (1.85 + v * 0.06), -r * 0.5 + wag * r * 0.3);
    ctx.lineTo(-r * 1.55, wag * r * 0.1);
    ctx.lineTo(-r * (1.85 + v * 0.06), r * 0.5 + wag * r * 0.3);
    ctx.closePath();
    ctx.fillStyle = hit ? '#8a3a3a' : '#2a4652';
    ctx.fill();
    
    if (v !== 2) {
      ctx.beginPath();
      ctx.moveTo(-r * 0.2, -r * 0.38);
      ctx.lineTo(r * 0.02, -r * (0.72 + (v === 1 ? 0.12 : 0)));
      ctx.lineTo(r * 0.26, -r * 0.34);
      ctx.closePath();
      ctx.fillStyle = hit ? '#7a3232' : '#2c4c58';
      ctx.fill();
    }
    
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
    
    ctx.strokeStyle = 'rgba(200,230,235,0.5)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(-r * 0.9, 0);
    ctx.lineTo(r * 1.0, 0);
    ctx.stroke();
    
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
