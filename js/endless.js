

export const ENDLESS = {
  id: 'endless',
  name: '无尽航行',
  desc: '3:00 后继续 · 每段更凶',
  segment: 60,            
  baseDuration: 180,      
  maxCap: 64,             
  spawnPerSegment: 0.22,  
  capPerSegment: 0.12,    
  speedPerSegment: 0.035, 
  dmgPerSegment: 0.07,    
};


export function endlessStageName(stage) {
  return stage <= 0 ? '三分钟' : `第 ${stage} 段`;
}


export class EndlessMode {
  constructor(base) {
    this.base = base;
    this.id = ENDLESS.id;
    this.name = ENDLESS.name;
    this.t = 0;
  }

  spawns(map) { return this.base.spawns(map); }

  tunePhase(phase) {
    const b = this.base.tunePhase(phase);
    const k = Math.max(0, this.t - ENDLESS.baseDuration) / ENDLESS.segment;
    return {
      spawnRate: b.spawnRate * (1 + ENDLESS.spawnPerSegment * k),
      cap: Math.min(ENDLESS.maxCap, Math.round(b.cap * (1 + ENDLESS.capPerSegment * k))),
      speedMul: b.speedMul * (1 + ENDLESS.speedPerSegment * k),
      dmgMul: b.dmgMul * (1 + ENDLESS.dmgPerSegment * k),
    };
  }

  beforeUpdate(dt, game) {
    this.t = game.director.time;
    this.base.beforeUpdate(dt, game);
  }

  syncWrecks(game) { this.base.syncWrecks(game); }
  cameraTarget(game) { return this.base.cameraTarget(game); }
  isDefeated(game) { return this.base.isDefeated(game); }
  renderWorld(ctx, game) { this.base.renderWorld(ctx, game); }
  renderUI(game) { this.base.renderUI(game); }
}
