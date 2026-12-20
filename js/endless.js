import { CONFIG } from './config.js';
import { BiomeBoss } from './biomeBoss.js';
import { BIOME_BOSSES } from './content.js';
import { BOSS_ORDER } from './codexdata.js';
import { mulberry32, hashSeed } from './rng.js';

export const ENDLESS = {
  id: 'endless',
  name: '无尽航行',
  desc: '3:00 后继续 · 每段换海况，不是只堆怪',
  segment: 60,            
  baseDuration: 180,      
  maxCap: 64,             
  spawnPerSegment: 0.22,  
  capPerSegment: 0.12,    
  speedPerSegment: 0.035, 
  dmgPerSegment: 0.07,    
  bossEvery: 2,           
};

// 每段不是简单把 spawn/cap/速度/伤害一起乘大，而是轮换一条可读的海况规则：
// 鱼汛（密但脆）/ 重浪（慢但凶）/ 疾流（快但脆）/ 精英潮（词缀轮换）/ 静潮（稀但硬）。
export const ENDLESS_MODS = [
  {
    id: 'fishRun', name: '鱼汛', rule: '鱼群更密但更脆：抢清场，别被数量吓退',
    spawn: 1.30, cap: 1.12, speed: 0.95, dmg: 0.88,
  },
  {
    id: 'heavyWave', name: '重浪', rule: '敌群更慢更凶：绕开重甲，别被围住',
    spawn: 0.86, cap: 0.88, speed: 0.90, dmg: 1.16,
  },
  {
    id: 'swiftTide', name: '疾流', rule: '敌群更快但更脆：先减速再清场',
    spawn: 0.96, cap: 0.94, speed: 1.18, dmg: 0.94,
  },
  {
    id: 'eliteTide', name: '精英潮', rule: '精英词缀轮换：用克制词缀的武器应对',
    spawn: 0.84, cap: 0.86, speed: 1.0, dmg: 1.05,
    affix: true,
  },
  {
    id: 'calmTide', name: '静潮', rule: '海面变稀但更硬：留好冲刺与大招',
    spawn: 0.72, cap: 0.80, speed: 1.0, dmg: 1.14,
  },
];

export function endlessStageName(stage) {
  return stage <= 0 ? '三分钟' : `第 ${stage} 段`;
}

export function endlessModAt(stage) {
  const s = Math.max(0, stage | 0);
  if (s <= 0) return null;
  return ENDLESS_MODS[(s - 1) % ENDLESS_MODS.length];
}

export function endlessBossAt(stage) {
  const s = Math.max(1, stage | 0);
  const idx = Math.floor((s - 1) / Math.max(1, ENDLESS.bossEvery)) % Math.max(1, BOSS_ORDER.length);
  return BOSS_ORDER[idx] || 'reef';
}

export class EndlessMode {
  constructor(base) {
    this.base = base;
    this.id = ENDLESS.id;
    this.name = ENDLESS.name;
    this.t = 0;
    this.stage = 0;
    this.mod = null;
    this._lastStage = 0;
    this._bossRound = 0;
  }

  spawns(map) { return this.base.spawns(map); }

  _stageOf(game) {
    const st = game && game._llEndless ? (game._llEndless.stage | 0) : 0;
    return Math.max(0, st);
  }

  tunePhase(phase) {
    const b = this.base.tunePhase(phase);
    const mod = endlessModAt(this.stage);
    if (!mod) return b;
    return {
      spawnRate: b.spawnRate * mod.spawn,
      cap: Math.max(6, Math.min(ENDLESS.maxCap, Math.round(b.cap * mod.cap))),
      speedMul: b.speedMul * mod.speed,
      dmgMul: b.dmgMul * mod.dmg,
    };
  }

  _applyAffix(game, mod) {
    const fs = game && game.fishSchool;
    if (!fs) return;
    if (!mod || !mod.affix) {
      if (this._affixSet) { fs.affixOverride = null; this._affixSet = false; }
      return;
    }
    const affixes = Object.keys((CONFIG.fish && CONFIG.fish.affixes) || {});
    if (!affixes.length) return;
    const idx = (this.stage - 1 + this._bossRound) % affixes.length;
    fs.affixOverride = affixes[idx];
    this._affixSet = true;
  }

  _rotateBossIfReady(game) {
    if (this.stage <= 0) return;
    if (!game || !game.boss || !game.mapGen || !game.mapGen.map) return;
    const boss = game.boss;
    const ready = boss.done && !boss.active;
    if (!ready) return;
    const want = endlessBossAt(this.stage);
    if (boss.type === want && !boss.trial) return;
    const round = ++this._bossRound;
    const next = new BiomeBoss(
      game.mapGen.map,
      mulberry32(hashSeed(`${game.seed || 'seed'}::endlessBoss::${round}`)),
      want,
      { trial: false }
    );
    next.tier = game.renderTier;
    next.active = false;
    next.done = false;
    next.killed = false;
    game.boss = next;
    game._bossWarned = true;
    if (game.hud && game.hud.onEvent) {
      const def = BIOME_BOSSES[want] || {};
      game.hud.onEvent({
        type: 'banner', color: '#ffb48a', long: true,
        text: `无尽 ${this.stage} 段 · 海兽轮换：${def.name || want} 再度上涌`,
      });
    }
  }

  beforeUpdate(dt, game) {
    this.t = game.director.time;
    const stage = this._stageOf(game);
    this.stage = stage;
    const mod = endlessModAt(stage);
    this.mod = mod;
    if (stage !== this._lastStage) {
      this._lastStage = stage;
      if (stage > 0 && mod && game.hud && game.hud.onEvent) {
        game.hud.onEvent({
          type: 'banner', color: '#ffb08a', long: true,
          text: `无尽 ${stage} 段 · ${mod.name}｜${mod.rule}`,
        });
      }
    }
    this._applyAffix(game, mod);
    this._rotateBossIfReady(game);
    this.base.beforeUpdate(dt, game);
  }

  syncWrecks(game) { this.base.syncWrecks(game); }
  cameraTarget(game) { return this.base.cameraTarget(game); }
  isDefeated(game) { return this.base.isDefeated(game); }
  renderWorld(ctx, game) { this.base.renderWorld(ctx, game); }
  renderUI(game) { this.base.renderUI(game); }
}
