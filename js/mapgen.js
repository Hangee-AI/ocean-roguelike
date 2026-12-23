



import { CONFIG } from './config.js';
import { Rng, valueNoise1D } from './rng.js';

const TWO_PI = Math.PI * 2;



const MAP_STYLES = {
  
  lagoon: {
    label: '珊瑚礁湖', biome: 'reef', rock: 'reef',
    lighthouse: true, buoy: true,
    decor: { wreck: 2, kelp: 3, coral: 7, debris: 0, vent: 0, hut: 0, net: 0, boat: 0, shoal: 0, crack: 0, ember: 0 },
    palette: {
      water: { tint: { r: 38, g: 112, b: 142 }, k: 0.44, style: 0 },
      seabed: { sandColor: '#93998e', siltColor: '#414f4c', abyssColor: '#04090f', grassColor: '#173a30', wreckColor: '#2a1e12', rippleStrength: 6 },
    },
  },
  
  strait: {
    label: '冰裂海峡', biome: 'ice', rock: 'ice',
    lighthouse: true, buoy: false,
    decor: { wreck: 1, kelp: 0, coral: 0, debris: 2, vent: 0, hut: 0, net: 0, boat: 0, shoal: 0, crack: 12, ember: 0 },
    palette: {
      water: { tint: { r: 76, g: 140, b: 180 }, k: 0.48, style: 1 },
      seabed: { sandColor: '#76858c', siltColor: '#36474f', abyssColor: '#050b12', grassColor: '#14303a', wreckColor: '#22303a', rippleStrength: 2 },
    },
  },
  
  isles: {
    label: '渔村浅滩', biome: 'village', rock: 'reef',
    lighthouse: false, buoy: true,
    decor: { wreck: 0, kelp: 2, coral: 2, debris: 0, vent: 0, hut: 6, net: 4, boat: 3, shoal: 5, crack: 0, ember: 0 },
    palette: {
      water: { tint: { r: 56, g: 126, b: 126 }, k: 0.42, style: 2 },
      seabed: { sandColor: '#9a9480', siltColor: '#4e5a48', abyssColor: '#0a1414', grassColor: '#24503e', wreckColor: '#3a2a18', rippleStrength: 7 },
    },
  },
  
  abyss: {
    label: '沉船墓场', biome: 'graveyard', rock: 'reef',
    lighthouse: false, buoy: false,
    decor: { wreck: 6, kelp: 1, coral: 0, debris: 12, vent: 0, hut: 0, net: 0, boat: 0, shoal: 0, crack: 0, ember: 0 },
    palette: {
      water: { tint: { r: 46, g: 82, b: 84 }, k: 0.46, style: 3 },
      seabed: { sandColor: '#3a3f3a', siltColor: '#25322e', abyssColor: '#03090a', grassColor: '#16302a', wreckColor: '#2a1e12', rippleStrength: 4 },
    },
  },
  
  vortex: {
    label: '深渊裂谷', biome: 'trench', rock: 'basalt',
    lighthouse: false, buoy: false,
    decor: { wreck: 2, kelp: 0, coral: 0, debris: 5, vent: 4, hut: 0, net: 0, boat: 0, shoal: 0, crack: 0, ember: 7 },
    palette: {
      water: { tint: { r: 24, g: 52, b: 98 }, k: 0.54, style: 4 },
      seabed: { sandColor: '#333d46', siltColor: '#1d2830', abyssColor: '#01050b', grassColor: '#0f2630', wreckColor: '#1a2228', rippleStrength: 2 },
    },
  },
  guixu: {
    label: '归墟', biome: 'abysseye', rock: 'basalt',
    lighthouse: false, buoy: false,
    decor: { wreck: 3, kelp: 0, coral: 0, debris: 6, vent: 5, hut: 0, net: 0, boat: 0, shoal: 0, crack: 0, ember: 5 },
    palette: {
      water: { tint: { r: 34, g: 40, b: 92 }, k: 0.55, style: 4 },
      seabed: { sandColor: '#2e3544', siltColor: '#1a2035', abyssColor: '#01030a', grassColor: '#11283a', wreckColor: '#1a2028', rippleStrength: 3 },
    },
  },
};

export class MapGen {
  constructor(seedText, forcedTpl = null, tier = 'high') {
    this.seedText = String(seedText);
    this.forcedTpl = forcedTpl;
    this.tier = tier;
    this.tierFactor = tier === 'low' ? 0.5 : tier === 'mid' ? 0.76 : 1;
    this.map = null;
    this._generateWithValidation();
  }

  _generateWithValidation() {
    const mg = CONFIG.mapgen;
    for (let attempt = 0; attempt < mg.maxReroll; attempt++) {
      const seed = attempt === 0 ? this.seedText : `${this.seedText}#r${attempt}`;
      const map = this._generate(seed);
      this._markTide(map);
      const report = this._validate(map);
      if (report.ok) {
        this.map = map;
        this.validationReport = report;
        this.rerolls = attempt;
        return;
      }
    }
    
    this.map = this._generate(`${this.seedText}#fallback`);
    this.validationReport = { ok: false, reason: 'fallback' };
    this.rerolls = mg.maxReroll;
  }

  
  _markTide(map) {
    let i = 0;
    for (const rock of map.rocks) {
      const dx = rock.x - map.center.x, dy = rock.y - map.center.y;
      if (Math.hypot(dx, dy) < map.midR * 0.95) continue; 
      if (rock.r > 46) continue;                          
      i++;
      if (i % 4 === 0) rock.tide = true;
    }
    
    let marked = map.rocks.filter((r) => r.tide).length;
    for (const rock of map.rocks) {
      if (marked >= 3) break;
      if (!rock.tide && rock.r <= 46) {
        rock.tide = true;
        marked++;
      }
    }
  }

  _generate(seedText, forced = null) {
    
    let tpl = forced || this.forcedTpl;
    if (!tpl) {
      const tplRng = new Rng(seedText + '::template');
      const roll = tplRng.range('t', 0, 1);
      tpl = roll < 0.4 ? 'lagoon' : roll < 0.58 ? 'strait' : roll < 0.78 ? 'isles' : roll < 0.9 ? 'abyss' : 'vortex';
    }
    if (tpl !== 'lagoon') return this._generateTemplate(tpl, seedText);

    const rng = new Rng(seedText);
    const mg = CONFIG.mapgen;
    const W = CONFIG.world.width;
    const H = CONFIG.world.height;
    const center = { x: W / 2, y: H / 2 };
    const base = Math.min(W, H);

    const innerR = base * mg.ringInner;   
    const midR = base * mg.ringMid;       

    
    const noiseSeedA = rng.int('noiseA', 1, 1e9);
    const noiseSeedB = rng.int('noiseB', 1, 1e9);
    const noiseFreqA = rng.range('noiseFA', 2.2, 3.4);
    const noiseFreqB = rng.range('noiseFB', 1.6, 2.6);
    const ringRadiusAt = (baseR, angle, seed, freq) => {
      const n = valueNoise1D(Math.cos(angle) * freq + 50, seed)
              + valueNoise1D(Math.sin(angle) * freq + 50, seed);
      return baseR * (1 + CONFIG.depth.ringNoiseAmp * (n - 1.0));
    };

    
    const gapAngle = rng.range('gap', 0, TWO_PI);

    
    const rocks = [];
    const rockCount = rng.int('rockN', mg.rockMin, mg.rockMax);
    const bandR = innerR + base * mg.rockRingBand;
    const farEnough = (x, y, r) => {
      for (const o of rocks) {
        const dx = x - o.x, dy = y - o.y;
        const need = Math.max(mg.poissonMinDist, r + o.r + 40);
        if (dx * dx + dy * dy < need * need) return false;
      }
      return true;
    };

    
    let guard = 0;
    while (rocks.length < rockCount && guard++ < 400) {
      const a = rng.range('rockA', 0, TWO_PI);
      
      const da = Math.atan2(Math.sin(a - gapAngle), Math.cos(a - gapAngle));
      if (Math.abs(da) < mg.gapAngleSize / 2 + 0.18) continue;
      const rr = bandR + rng.range('rockR', -base * 0.035, base * 0.035);
      const deformed = ringRadiusAt(rr, a, noiseSeedA, noiseFreqA);
      const x = center.x + Math.cos(a) * deformed;
      const y = center.y + Math.sin(a) * deformed;
      const r = rng.range('rockRad', mg.rockRadiusMin, mg.rockRadiusMax);
      if (x < r || x > W - r || y < r || y > H - r) continue;
      if (!farEnough(x, y, r)) continue;
      rocks.push({ x, y, r });
    }

    
    const scatterCount = rng.int('scat', 9, 14);
    guard = 0;
    let placed = 0;
    while (placed < scatterCount && guard++ < 200) {
      const a = rng.range('scatA', 0, TWO_PI);
      const rr = rng.range('scatR', midR * 1.05, Math.min(W, H) * 0.46);
      const x = center.x + Math.cos(a) * rr;
      const y = center.y + Math.sin(a) * rr;
      const r = rng.range('scatRad', mg.rockRadiusMin, mg.rockRadiusMax);
      if (x < r || x > W - r || y < r || y > H - r) continue;
      if (!farEnough(x, y, r)) continue;
      rocks.push({ x, y, r });
      placed++;
    }

    
    const chest = {
      x: center.x + rng.range('chestX', -innerR * 0.2, innerR * 0.2),
      y: center.y + rng.range('chestY', -innerR * 0.2, innerR * 0.2),
      r: 70,
    };

    const items = [];
    guard = 0;
    while (items.length < mg.itemPoints && guard++ < 300) {
      
      const a = rng.range('itemA', 0, TWO_PI);
      const rr = rng.range('itemR', innerR * 1.15, midR * 0.98);
      const x = center.x + Math.cos(a) * rr;
      const y = center.y + Math.sin(a) * rr;
      let ok = true;
      for (const it of items) {
        const dx = x - it.x, dy = y - it.y;
        if (dx * dx + dy * dy < mg.itemMinDist * mg.itemMinDist) { ok = false; break; }
      }
      if (ok) {
        for (const rock of rocks) {
          const dx = x - rock.x, dy = y - rock.y;
          const need = rock.r + 46;
          if (dx * dx + dy * dy < need * need) { ok = false; break; }
        }
      }
      if (ok) items.push({ x, y });
    }

    
    
    const spawns = this._makeSpawns(rng, center, midR, W, H);
    
    for (const s of spawns) {
      for (let i = rocks.length - 1; i >= 0; i--) {
        const dx = s.x - rocks[i].x, dy = s.y - rocks[i].y;
        if (dx * dx + dy * dy < mg.spawnSafeRadius * mg.spawnSafeRadius) {
          
          const d = Math.sqrt(dx * dx + dy * dy) || 1;
          const push = mg.spawnSafeRadius - d + 30;
          rocks[i].x -= (dx / d) * push;
          rocks[i].y -= (dy / d) * push;
          const margin = rocks[i].r + 20;
          rocks[i].x = Math.max(margin, Math.min(W - margin, rocks[i].x));
          rocks[i].y = Math.max(margin, Math.min(H - margin, rocks[i].y));
        }
      }
    }

    
    
    for (const s of spawns) {
      for (let i = 0; i < 5; i++) {
        const side = i % 2 === 0 ? 0 : Math.PI;
        const a = side + rng.range('nearA' + i, -0.62, 0.62);
        const d = mg.spawnSafeRadius + rng.range('nearD' + i, 10, 120);
        const r = rng.range('nearR' + i, 24, 40);
        const x = Math.max(r + 24, Math.min(W - r - 24, s.x + Math.cos(a) * d));
        const y = Math.max(r + 24, Math.min(H - r - 24, s.y + Math.sin(a) * d));
        let ok = true;
        for (const o of rocks) {
          const dx = x - o.x, dy = y - o.y;
          if (dx * dx + dy * dy < (r + o.r + 24) * (r + o.r + 24)) { ok = false; break; }
        }
        if (ok) rocks.push({ x, y, r });
      }
    }

    const map = {
      seed: seedText,
      template: '礁湖之眼',
      center, innerR, midR,
      noiseSeedA, noiseSeedB, noiseFreqA, noiseFreqB,
      gapAngle,
      rocks, chest, items, spawns,
      width: W, height: H,
    };
    this._decorate(map, seedText, 'lagoon');
    this._ensureSpawnItem(map);
    return map;
  }

  
  _makeSpawns(rng, center, midR, W, H) {
    const m = CONFIG.mapgen;
    const margin = (CONFIG.camera && CONFIG.camera.spawnMargin) || 300;
    
    const side = rng.range('spawnSide', 0, 1) < 0.5 ? 0 : Math.PI;
    const a0 = side + rng.range('spawnJit', -0.55, 0.55);
    const dist = Math.min(midR * (m.spawnRing || 1.06), Math.min(W, H) / 2 - margin);
    return [0, 1].map((i) => {
      const a = a0 + i * Math.PI;
      return {
        x: Math.max(margin, Math.min(W - margin, center.x + Math.cos(a) * dist)),
        y: Math.max(margin, Math.min(H - margin, center.y + Math.sin(a) * dist)),
      };
    });
  }

  
  _generateTemplate(tpl, seedText) {
    const rng = new Rng(seedText + '::' + tpl);
    const mg = CONFIG.mapgen;
    const W = CONFIG.world.width;
    const H = CONFIG.world.height;
    const center = { x: W / 2, y: H / 2 };
    const base = Math.min(W, H);
    const innerR = base * mg.ringInner;
    const midR = base * mg.ringMid;
    const noiseSeedA = rng.int('noiseA', 1, 1e9);
    const noiseSeedB = rng.int('noiseB', 1, 1e9);
    const noiseFreqA = rng.range('noiseFA', 2.2, 3.4);
    const noiseFreqB = rng.range('noiseFB', 1.6, 2.6);
    const gapAngle = rng.range('gap', 0, TWO_PI);
    const rocks = [];
    const farEnough = (x, y, r) => {
      for (const o of rocks) {
        const dx = x - o.x, dy = y - o.y;
        const need = Math.max(mg.poissonMinDist, r + o.r + 40);
        if (dx * dx + dy * dy < need * need) return false;
      }
      return true;
    };

    if (tpl === 'strait') {
      
      
      
      
      const walls = [center.y - H * 0.17, center.y + H * 0.17];
      const gapXs = [center.x - W * 0.2, center.x + W * 0.2];
      for (let w = 0; w < 2; w++) {
        for (let x = 150; x <= W - 150; x += 108) {
          if (Math.abs(x - gapXs[w]) < 200) continue;
          if (rng.range('skip' + w + x, 0, 1) < 0.15) continue;
          const r = rng.range('sr' + w + x, 30, 44);
          rocks.push({
            x: x + rng.range('sj' + w + x, -16, 16),
            y: walls[w] + rng.range('sy' + w + x, -22, 22),
            r,
          });
        }
      }
    } else if (tpl === 'isles') {
      
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * TWO_PI + rng.range('ia' + i, -0.2, 0.2);
        const rr = base * rng.range('ir' + i, 0.2, 0.42);
        const cx = center.x + Math.cos(a) * rr;
        const cy = center.y + Math.sin(a) * rr;
        const n = rng.int('in' + i, 2, 4);
        for (let k = 0; k < n; k++) {
          const x = cx + rng.range('ix' + i + k, -54, 54);
          const y = cy + rng.range('iy' + i + k, -54, 54);
          const r = rng.range('irr' + i + k, 24, 44);
          if (x < r || x > W - r || y < r || y > H - r) continue;
          if (!farEnough(x, y, r)) continue;
          rocks.push({ x, y, r });
        }
      }
    } else if (tpl === 'abyss') {
      
      const n = rng.int('an', 4, 6);
      for (let i = 0; i < n; i++) {
        const x = rng.range('ax' + i, 240, W - 240);
        const y = rng.range('ay' + i, 240, H - 240);
        const r = rng.range('ar' + i, 46, 78);
        if (!farEnough(x, y, r)) continue;
        rocks.push({ x, y, r });
      }
    } else if (tpl === 'vortex') {
      
      const n = rng.int('vn', 10, 13);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TWO_PI + rng.range('va' + i, -0.12, 0.12);
        const rr = innerR * rng.range('vr' + i, 1.15, 1.55);
        const x = center.x + Math.cos(a) * rr;
        const y = center.y + Math.sin(a) * rr;
        const r = rng.range('vrr' + i, 28, 44);
        if (!farEnough(x, y, r)) continue;
        rocks.push({ x, y, r });
      }
    } else if (tpl === 'guixu') {
      // 归墟：三瓣潮眼环礁，每瓣留一道潮门，中心留给渊眼
      const n = 12;
      for (let i = 0; i < n; i++) {
        if (i % 4 === 1) continue;
        const a = (i / n) * TWO_PI + rng.range('ga' + i, -0.06, 0.06);
        const rr = midR * rng.range('gr' + i, 1.02, 1.16);
        const x = center.x + Math.cos(a) * rr;
        const y = center.y + Math.sin(a) * rr;
        const r = rng.range('grr' + i, 34, 48);
        if (!farEnough(x, y, r)) continue;
        rocks.push({ x, y, r });
      }
    }

    
    const chest = tpl === 'strait'
      ? { x: center.x + rng.range('cx', -280, 280), y: center.y + rng.range('cy', -80, 80), r: 70 }
      : { x: center.x + rng.range('cx', -120, 120), y: center.y + rng.range('cy', -120, 120), r: 70 };

    
    const spawns = this._makeSpawns(rng, center, midR, W, H);

    
    for (const s of spawns) {
      for (let i = rocks.length - 1; i >= 0; i--) {
        const dx = s.x - rocks[i].x, dy = s.y - rocks[i].y;
        if (dx * dx + dy * dy < mg.spawnSafeRadius * mg.spawnSafeRadius) {
          const d = Math.sqrt(dx * dx + dy * dy) || 1;
          const push = mg.spawnSafeRadius - d + 30;
          rocks[i].x -= (dx / d) * push;
          rocks[i].y -= (dy / d) * push;
          const margin = rocks[i].r + 20;
          rocks[i].x = Math.max(margin, Math.min(W - margin, rocks[i].x));
          rocks[i].y = Math.max(margin, Math.min(H - margin, rocks[i].y));
        }
      }
    }

    
    for (const s of spawns) {
      for (let i = 0; i < 4; i++) {
        const side = i % 2 === 0 ? 0 : Math.PI;
        const a = side + rng.range('nearA' + i, -0.62, 0.62);
        const d = mg.spawnSafeRadius + rng.range('nearD' + i, 10, 120);
        const r = rng.range('nearR' + i, 24, 40);
        const x = Math.max(r + 24, Math.min(W - r - 24, s.x + Math.cos(a) * d));
        const y = Math.max(r + 24, Math.min(H - r - 24, s.y + Math.sin(a) * d));
        if (!farEnough(x, y, r)) continue;
        rocks.push({ x, y, r });
      }
    }

    
    const items = [];
    let guard = 0;
    while (items.length < mg.itemPoints && guard++ < 300) {
      const a = rng.range('itemA' + guard, 0, TWO_PI);
      const rr = rng.range('itemR' + guard, innerR * 1.15, midR * 0.98);
      const x = center.x + Math.cos(a) * rr;
      const y = center.y + Math.sin(a) * rr;
      let ok = true;
      for (const it of items) {
        if ((x - it.x) ** 2 + (y - it.y) ** 2 < mg.itemMinDist * mg.itemMinDist) { ok = false; break; }
      }
      if (ok) {
        for (const rock of rocks) {
          if ((x - rock.x) ** 2 + (y - rock.y) ** 2 < (rock.r + 46) ** 2) { ok = false; break; }
        }
      }
      if (ok) items.push({ x, y });
    }

    const names = { strait: '双海峡', isles: '群岛散布', abyss: '开阔深渊', vortex: '漩涡之心' };
    const map = {
      seed: seedText,
      template: names[tpl] || tpl,
      center, innerR, midR,
      noiseSeedA, noiseSeedB, noiseFreqA, noiseFreqB,
      gapAngle,
      rocks, chest, items, spawns,
      vortex: tpl === 'vortex' ? { x: center.x, y: center.y, r: innerR * 0.92 } : null,
      width: W, height: H,
    };
    this._decorate(map, seedText, tpl);
    this._ensureSpawnItem(map);
    return map;
  }

  
  
  _ensureSpawnItem(map) {
    const mg = CONFIG.mapgen;
    const moved = new Set();
    for (const sp of map.spawns) {
      let near = Infinity, best = null;
      for (const it of map.items) {
        if (moved.has(it)) continue;
        const d = Math.hypot(it.x - sp.x, it.y - sp.y);
        if (d < near) { near = d; best = it; }
      }
      if (!best || near <= mg.spawnItemReach) continue;
      const a0 = Math.atan2(map.center.y - sp.y, map.center.x - sp.x);
      let done = false;
      for (const off of [0, 0.2, -0.2, 0.36, -0.36, 0.52, -0.52]) {
        for (const rr of [480, 560, 410, 620]) {
          const x = sp.x + Math.cos(a0 + off) * rr;
          const y = sp.y + Math.sin(a0 + off) * rr;
          if (x < 140 || y < 140 || x > map.width - 140 || y > map.height - 140) continue;
          let ok = true;
          for (const rock of map.rocks) {
            if (rock.sunk) continue;
            if (Math.hypot(x - rock.x, y - rock.y) < rock.r + 50) { ok = false; break; }
          }
          if (ok) {
            for (const it of map.items) {
              if (it === best) continue;
              if (Math.hypot(x - it.x, y - it.y) < mg.itemMinDist * 0.8) { ok = false; break; }
            }
          }
          if (ok) { best.x = x; best.y = y; moved.add(best); done = true; break; }
        }
        if (done) break;
      }
    }
  }

  
  
  _decorate(map, seedText, tpl) {
    const rng = new Rng(seedText + '::decor');
    const m = map;
    const W = m.width, H = m.height;

    const style = MAP_STYLES[tpl] || MAP_STYLES.lagoon;
    const dens = this.tierFactor;
    m.styleId = tpl;
    m.biome = style.biome;
    m.terrain = style.label;
    m.palette = style.palette;
    m.decorDensity = dens;
    m.landmarks = [];

    
    
    for (const rock of m.rocks) {
      rock.shape = [
        rng.range('sh0', 0.72, 1.0),
        rng.range('sh1', 0.78, 1.06),
        rng.range('sh2', 0.70, 1.0),
        rng.range('sh3', 0.75, 1.05),
        rng.range('sh4', 0.74, 1.0),
        rng.range('sh5', 0.8, 1.12),
      ];
      rock.phase = rng.range('ph', 0, TWO_PI);
      if (style.rock === 'ice') {
        rock.sx = rng.range('sx', 1.06, 1.46);
        rock.sy = rng.range('sy', 0.72, 0.96);
        rock.kind = 'ice';
      } else if (style.rock === 'basalt') {
        rock.sx = rng.range('sx', 0.9, 1.12);
        rock.sy = rng.range('sy', 0.86, 1.06);
        rock.kind = rock.r > 46 ? 'spire' : 'basalt';
      } else {
        rock.sx = rng.range('sx', 0.86, 1.2);
        rock.sy = rng.range('sy', 0.8, 1.12);
        rock.kind = rock.r > 46 ? 'spire' : (rng.range('rk', 0, 1) < 0.26 ? 'flat' : 'reef');
      }
      rock.moss = rng.range('mo', 0, 1);
    }

    const farFrom = (x, y, pts, d) => pts.every((p) => Math.hypot(x - p.x, y - p.y) >= d);

    
    if (style.lighthouse) this._placeLighthouse(m, rng);

    
    const wreckN = Math.max(0, Math.round(style.decor.wreck * dens));
    for (let i = 0; i < wreckN; i++) {
      for (let k = 0; k < 14; k++) {
        const a = rng.range('wka' + i + k, 0, TWO_PI);
        const rr = m.innerR * 1.1 + rng.range('wkr' + i + k, 0, m.midR * 1.35);
        const x = m.center.x + Math.cos(a) * rr;
        const y = m.center.y + Math.sin(a) * rr;
        if (x < 160 || y < 160 || x > W - 160 || y > H - 160) continue;
        if (!farFrom(x, y, m.spawns, 340)) continue;
        if (m.chest && Math.hypot(x - m.chest.x, y - m.chest.y) < 210) continue;
        if (!farFrom(x, y, m.landmarks.filter((l) => l.type === 'wreck'), 220)) continue;
        m.landmarks.push({
          type: 'wreck', x, y, a: rng.range('wrot' + i, 0, TWO_PI),
          scale: rng.range('wks' + i, 0.8, 1.35), phase: rng.range('wkp' + i, 0, TWO_PI),
        });
        break;
      }
    }

    
    const kelpN = Math.max(0, Math.round(style.decor.kelp * dens));
    for (let i = 0; i < kelpN; i++) {
      for (let k = 0; k < 12; k++) {
        const a = rng.range('kla' + i + k, 0, TWO_PI);
        const rr = m.midR * rng.range('klr' + i + k, 1.02, 1.9);
        const x = m.center.x + Math.cos(a) * rr;
        const y = m.center.y + Math.sin(a) * rr;
        if (x < 140 || y < 140 || x > W - 140 || y > H - 140) continue;
        if (!farFrom(x, y, m.spawns, 210)) continue;
        if (!farFrom(x, y, m.landmarks, 130)) continue;
        m.landmarks.push({
          type: 'kelp', x, y, n: rng.int('kln' + i, 6, 12),
          seed: rng.range('kls' + i, 0, 100), phase: rng.range('klp' + i, 0, TWO_PI),
          rot: rng.range('klrot' + i, 0, TWO_PI),
        });
        break;
      }
    }

    
    if (style.buoy) {
      for (let i = 0; i < 2; i++) {
        const sp = m.spawns[i];
        const a = Math.atan2(m.center.y - sp.y, m.center.x - sp.x);
        const n = 4;
        for (let k = 0; k < n; k++) {
          const d = 190 + k * 150;
          const x = sp.x + Math.cos(a) * d;
          const y = sp.y + Math.sin(a) * d;
          if (x < 120 || y < 120 || x > W - 120 || y > H - 120) continue;
          m.landmarks.push({ type: 'buoy', x, y, phase: rng.range('bup' + i + k, 0, TWO_PI), idx: k });
        }
      }
    }

    
    this._addStyleLandmarks(m, tpl, style, rng);
    this._addCurrents(m, tpl, rng);
    
    this._buildBiomeFx(m, tpl, rng);
  }

  
  
  
  _buildBiomeFx(m, tpl, rng) {
    const W = m.width, H = m.height;
    const tier = this.tier || 'high';
    const capK = tier === 'low' ? 0.6 : tier === 'mid' ? 0.82 : 1;
    const fx = { style: tpl, tier, capK };
    m.fx = fx;

    
    const aheadOf = (idx, dMin, dMax, tag, jitter = 0.85) => {
      const s = m.spawns[idx % m.spawns.length];
      const a0 = Math.atan2(m.center.y - s.y, m.center.x - s.x);
      const a = a0 + rng.range(tag + 'ja', -jitter, jitter);
      const d = rng.range(tag + 'jd', dMin, dMax);
      const x = Math.max(190, Math.min(W - 190, s.x + Math.cos(a) * d));
      const y = Math.max(190, Math.min(H - 190, s.y + Math.sin(a) * d));
      return { x, y };
    };
    
    const besideSpawn = (idx, dMin, dMax, tag, side = 1) => {
      const s = m.spawns[idx % m.spawns.length];
      const a0 = Math.atan2(s.y - m.center.y, s.x - m.center.x);
      const a = a0 + side * (Math.PI / 2 + rng.range(tag + 'sa', -0.3, 0.3));
      const d = rng.range(tag + 'sd', dMin, dMax);
      const x = Math.max(190, Math.min(W - 190, s.x + Math.cos(a) * d));
      const y = Math.max(190, Math.min(H - 190, s.y + Math.sin(a) * d));
      return { x, y };
    };
    const freeSpot = (x, y, gap, spawnGap = 260) => {
      for (const s of m.spawns) if (Math.hypot(x - s.x, y - s.y) < spawnGap) return false;
      if (m.chest && Math.hypot(x - m.chest.x, y - m.chest.y) < 180) return false;
      for (const o of m.rocks) if (Math.hypot(x - o.x, y - o.y) < o.r + gap) return false;
      for (const L of m.landmarks) if (Math.hypot(x - L.x, y - L.y) < gap) return false;
      return true;
    };

    if (tpl === 'lagoon') {
      
      fx.gardens = [];
      const spots = [besideSpawn(0, 280, 380, 'g0', 1), besideSpawn(1, 280, 380, 'g1', -1)];
      for (let i = 0; i < 2; i++) {
        const a = (i / 2) * TWO_PI + rng.range('gm' + i, 0, TWO_PI);
        const rr = m.midR * rng.range('gr' + i, 1.02, 1.2);
        spots.push({ x: m.center.x + Math.cos(a) * rr, y: m.center.y + Math.sin(a) * rr * 0.92 });
      }
      for (let i = 0; i < spots.length; i++) {
        const p = spots[i];
        if (!freeSpot(p.x, p.y, 26, 200)) continue;
        const g = { x: p.x, y: p.y, r: rng.range('gR' + i, 96, 150), phase: rng.range('gp' + i, 0, TWO_PI) };
        fx.gardens.push(g);
        
        const cn = Math.round((4 + (i % 3)) * Math.max(0.7, capK));
        for (let k = 0; k < cn; k++) {
          const a = rng.range('gca' + i + k, 0, TWO_PI);
          const rr = rng.range('gcr' + i + k, 8, g.r * 0.7);
          m.landmarks.push({
            type: 'coral',
            x: g.x + Math.cos(a) * rr, y: g.y + Math.sin(a) * rr * 0.8,
            scale: rng.range('gcs' + i + k, 1.0, 1.5),
            phase: rng.range('gcp' + i + k, 0, TWO_PI),
          });
        }
        
        m.landmarks.push({
          type: 'kelp', x: g.x + 12, y: g.y + 8, n: 9,
          seed: rng.range('gks' + i, 0, 100), phase: rng.range('gkp' + i, 0, TWO_PI),
          rot: rng.range('gkr' + i, 0, TWO_PI),
        });
      }
      
      fx.shallows = fx.gardens.map((g, i) => ({
        x: g.x, y: g.y, rx: g.r * 1.35, ry: g.r * 0.95, a: rng.range('gsh' + i, 0, TWO_PI),
      }));
    }

    if (tpl === 'strait') {
      
      for (const rock of m.rocks) {
        if (rock.kind !== 'ice') continue;
        const wallY = Math.abs(rock.y - (m.center.y - H * 0.17)) < 56
          || Math.abs(rock.y - (m.center.y + H * 0.17)) < 56;
        if (wallY) {
          rock.ridge = true;
          rock.r = Math.min(72, rock.r * 1.16);
        }
      }
      
      const floeN = tier === 'low' ? 3 : tier === 'mid' ? 4 : 6;
      fx.floes = [];
      for (let i = 0; i < floeN; i++) {
        const p = aheadOf(i % 2, 240, 620, 'fl' + i, 1.3);
        if (!freeSpot(p.x, p.y, 44, 210)) continue;
        const r = rng.range('flr' + i, 22, 34);
        const rock = {
          x: p.x, y: p.y, r,
          shape: [rng.range('fs0', 0.75, 1), rng.range('fs1', 0.8, 1.05), rng.range('fs2', 0.72, 1),
            rng.range('fs3', 0.78, 1.05), rng.range('fs4', 0.75, 1), rng.range('fs5', 0.82, 1.1)],
          phase: rng.range('fp' + i, 0, TWO_PI),
          sx: rng.range('fsx' + i, 1.1, 1.35), sy: rng.range('fsy' + i, 0.85, 1.0),
          kind: 'ice', moss: 0, floe: true, fragile: true, hits: 0,
          drift: {
            bx: p.x, by: p.y,
            ampX: rng.range('fax' + i, 70, 150), ampY: rng.range('fay' + i, 30, 70),
            spd: rng.range('fsp' + i, 0.06, 0.13), ph: rng.range('fph' + i, 0, TWO_PI),
          },
        };
        m.rocks.push(rock);
        fx.floes.push(rock);
      }
      
      fx.gates = [];
      const gapXs = [m.center.x - W * 0.2, m.center.x + W * 0.2];
      for (let w = 0; w < 2; w++) {
        const gx = gapXs[w], gy = m.center.y + (w ? 1 : -1) * H * 0.17;
        let ok = true;
        for (const s of m.spawns) if (Math.hypot(gx - s.x, gy - s.y) < 150) ok = false;
        if (!ok) continue;
        
        const gate = {
          x: gx, y: gy, r: 54,
          shape: [0.95, 1.02, 0.9, 1.04, 0.94, 1.06], phase: rng.range('gtp' + w, 0, TWO_PI),
          sx: 1.25, sy: 0.9, kind: 'ice', moss: 0, gate: true, fragile: true, hits: 0, ridge: true,
        };
        m.rocks.push(gate);
        fx.gates.push(gate);
      }
      
      fx.sheets = [];
      const sheetN = tier === 'low' ? 3 : 5;
      for (let i = 0; i < sheetN; i++) {
        const p = aheadOf(i % 2, 340, 900, 'sh' + i, 1.5);
        
        let ok = true;
        for (const s of m.spawns) if (Math.hypot(p.x - s.x, p.y - s.y) < 300) ok = false;
        if (m.chest && Math.hypot(p.x - m.chest.x, p.y - m.chest.y) < 200) ok = false;
        if (!ok) continue;
        fx.sheets.push({
          x: p.x, y: p.y,
          rx: rng.range('shr' + i, 110, 210), ry: rng.range('shr2' + i, 60, 120),
          a: rng.range('sha' + i, 0, Math.PI),
          jag: rng.range('shj' + i, 0.1, 0.3), phase: rng.range('shp' + i, 0, TWO_PI),
        });
      }
    }

    if (tpl === 'isles') {
      
      const p = besideSpawn(0, 260, 360, 'vil', 1);
      if (freeSpot(p.x, p.y, 120, 220)) {
        fx.village = { x: p.x, y: p.y, r: 210 };
        const hutN = tier === 'low' ? 2 : 3;
        for (let i = 0; i < hutN; i++) {
          const a = rng.range('vha2' + i, 0, TWO_PI);
          const rr = rng.range('vhr3' + i, 30, 86);
          m.landmarks.push({
            type: 'hut', x: p.x + Math.cos(a) * rr, y: p.y + Math.sin(a) * rr,
            a: rng.range('vhat2' + i, 0, TWO_PI), scale: rng.range('vhs2' + i, 1.15, 1.6),
            phase: rng.range('vhp2' + i, 0, TWO_PI),
          });
        }
        m.landmarks.push({
          type: 'net', x: p.x + rng.range('vnetx', -70, 70), y: p.y + rng.range('vnety', -60, 60),
          a: rng.range('vneta', 0, TWO_PI), scale: 1.35, phase: rng.range('vnetp', 0, TWO_PI),
        });
        m.landmarks.push({
          type: 'boat', x: p.x + rng.range('vboatx', -80, 80), y: p.y + rng.range('vboaty', -70, 70),
          a: rng.range('vboata', 0, TWO_PI), scale: 1.25, phase: rng.range('vboatp', 0, TWO_PI),
        });
        
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * TWO_PI + rng.range('vsa' + i, -0.4, 0.4);
          const rr = rng.range('vsr' + i, 90, 190);
          m.landmarks.push({
            type: 'shoal', x: p.x + Math.cos(a) * rr, y: p.y + Math.sin(a) * rr,
            r: rng.range('vsR' + i, 70, 112), a: rng.range('vsa2' + i, 0, TWO_PI),
            phase: rng.range('vsp' + i, 0, TWO_PI),
          });
        }
      }
      
      fx.huts = m.landmarks.filter((L) => L.type === 'hut');
      fx.shoals = m.landmarks.filter((L) => L.type === 'shoal');
      if (!fx.village && fx.huts.length) {
        let sx = 0, sy = 0;
        for (const h of fx.huts) { sx += h.x; sy += h.y; }
        fx.village = { x: sx / fx.huts.length, y: sy / fx.huts.length, r: 220 };
      }
      fx.supplyT = 0;
    }

    if (tpl === 'abyss') {
      
      fx.wrecks = m.landmarks.filter((L) => L.type === 'wreck');
      const bigs = [aheadOf(0, 300, 420, 'wk0', 0.5), aheadOf(1, 320, 460, 'wk1', 0.5)];
      for (let i = 0; i < bigs.length; i++) {
        const p = bigs[i];
        if (!freeSpot(p.x, p.y, 70, 260)) continue;
        const L = {
          type: 'wreck', x: p.x, y: p.y, a: rng.range('bwa' + i, 0, TWO_PI),
          scale: rng.range('bws' + i, 1.55, 1.95), phase: rng.range('bwp' + i, 0, TWO_PI),
          big: true,
        };
        m.landmarks.push(L);
        fx.wrecks.push(L);
        
        for (let k = 0; k < 4; k++) {
          const a = rng.range('bda' + i + k, 0, TWO_PI);
          const rr = rng.range('bdr' + i + k, 60, 150);
          m.landmarks.push({
            type: 'debris', x: p.x + Math.cos(a) * rr, y: p.y + Math.sin(a) * rr,
            scale: rng.range('bds' + i + k, 0.85, 1.3), phase: rng.range('bdp' + i + k, 0, TWO_PI),
          });
        }
      }
      for (const L of fx.wrecks) {
        L.r = 58 * (L.scale || 1);
        L.salvageT = 0;
        L.salvageCd = 0;
        L.salvaged = 0;
      }
    }

    if (tpl === 'vortex') {
      
      const T = m.trench;
      fx.trench = T
        ? { x: T.x, y: T.y, r0: T.r0, r1: T.r1 }
        : { x: m.center.x, y: m.center.y, r0: m.innerR * 0.55, r1: m.innerR * 1.8 };
      fx.rim = [];
      const n = tier === 'low' ? 8 : 12;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TWO_PI + rng.range('rma' + i, -0.12, 0.12);
        const rr = fx.trench.r1 * rng.range('rmr' + i, 0.92, 1.06);
        fx.rim.push({
          x: fx.trench.x + Math.cos(a) * rr,
          y: fx.trench.y + Math.sin(a) * rr * 0.92,
          phase: rng.range('rmp' + i, 0, TWO_PI),
        });
      }
    }
  }

  
  _placeLighthouse(m, rng) {
    const W = m.width, H = m.height;
    const farFrom = (x, y, pts, d) => pts.every((p) => Math.hypot(x - p.x, y - p.y) >= d);
    let base = null;
    for (const rock of m.rocks) {
      if (rock.r < 40) continue;
      const d = Math.hypot(rock.x - m.center.x, rock.y - m.center.y);
      if (d < m.midR * 0.82 || d > m.midR * 1.18) continue;
      if (!farFrom(rock.x, rock.y, m.spawns, 520)) continue;
      if (m.chest && Math.hypot(rock.x - m.chest.x, rock.y - m.chest.y) < 260) continue;
      base = rock;
      break;
    }
    if (!base) {
      for (let i = 0; i < 20 && !base; i++) {
        const a = rng.range('lha', 0, TWO_PI);
        const rr = m.midR * rng.range('lhr', 0.9, 1.12);
        const x = m.center.x + Math.cos(a) * rr;
        const y = m.center.y + Math.sin(a) * rr;
        if (!farFrom(x, y, m.spawns, 520)) continue;
        if (!farFrom(x, y, m.rocks, 120)) continue;
        if (x < 120 || y < 120 || x > W - 120 || y > H - 120) continue;
        base = { x, y, r: 52, shape: [0.9, 1, 0.85, 1.05, 0.9, 1], phase: 0, sx: 1, sy: 1, kind: 'spire', moss: 0.2 };
        m.rocks.push(base);
      }
    }
    if (!base) return;
    base.landmark = 'lighthouse';
    base.r = Math.max(base.r, 50);
    m.landmarks.push({ type: 'lighthouse', x: base.x, y: base.y, r: base.r, phase: rng.range('lhp', 0, TWO_PI) });
  }

  
  _addCurrents(m, tpl, rng) {
    const W = m.width, H = m.height;
    const c = m.center;
    const mk = (ax, ay, bx, by, width, strength) => ({
      ax, ay, bx, by, width, strength,
      
      cx: (ax + bx) / 2, cy: (ay + by) / 2,
      angle: Math.atan2(by - ay, bx - ax),
      len: Math.hypot(bx - ax, by - ay),
    });
    const lanes = [];
    if (tpl === 'strait') {
      
      for (const sx of [-1, 1]) {
        const gx = c.x + sx * W * 0.2;
        lanes.push(mk(gx + rng.range('scx' + sx, -20, 20), 130,
          gx + rng.range('sex' + sx, -30, 30), H - 130, rng.range('sw' + sx, 100, 132), 1.15));
      }
    } else if (tpl === 'abyss' || tpl === 'vortex') {
      
      lanes.push(mk(c.x - W * 0.42, c.y - H * 0.34, c.x + W * 0.42, c.y + H * 0.34, 120, 1.05));
      lanes.push(mk(c.x - W * 0.4, c.y + H * 0.32, c.x + W * 0.4, c.y - H * 0.32, 108, 0.95));
      if (tpl === 'vortex') {
        
        for (const sy of [-1, 1]) {
          lanes.push(mk(c.x - m.innerR * 1.7, c.y + sy * m.innerR * 0.9,
            c.x + m.innerR * 1.7, c.y + sy * m.innerR * 0.9, 96, 0.9));
        }
      }
    } else if (tpl === 'isles') {
      
      const s = m.spawns[0];
      const midX = c.x + rng.range('cimx', -W * 0.2, W * 0.2);
      lanes.push(mk(s.x, s.y, midX, c.y + H * 0.12, 118, 1.0));
      lanes.push(mk(midX, c.y + H * 0.12, c.x + rng.range('cex', -W * 0.28, W * 0.28), H - 220, 112, 1.05));
    } else {
      
      const s = m.spawns[0];
      lanes.push(mk(s.x, s.y, c.x, c.y, 124, 1.1));
      const ga = m.gapAngle || 0;
      lanes.push(mk(c.x, c.y,
        c.x + Math.cos(ga) * m.midR * 1.5,
        c.y + Math.sin(ga) * m.midR * 1.5, 104, 0.95));
    }
    m.currents = lanes;
  }

  
  
  _addStyleLandmarks(m, tpl, style, rng) {
    const d = style.decor;
    const dn = (n) => Math.max(1, Math.round(n * this.tierFactor));
    if (d.coral) {
      this._scatterLandmarks(m, rng, 'coral', dn(d.coral), {
        gap: 110, rMin: 0.9, rMax: 2.05,
        make: (i) => ({ scale: rng.range('cs' + i, 0.8, 1.3) }),
      });
    }
    if (d.debris) {
      this._scatterLandmarks(m, rng, 'debris', dn(d.debris), {
        gap: 105, rMin: 0.95, rMax: 2.1,
        make: (i) => ({ scale: rng.range('ds' + i, 0.75, 1.2) }),
      });
    }
    if (d.vent) {
      this._scatterLandmarks(m, rng, 'vent', dn(d.vent), {
        gap: 145, rMin: 1.55, rMax: 2.15,
        make: (i) => ({ scale: rng.range('vs' + i, 0.9, 1.3) }),
      });
    }
    if (tpl === 'strait') this._addIceCracks(m, rng, Math.max(4, dn(d.crack)));
    if (tpl === 'isles') this._addVillage(m, rng, style);
    if (tpl === 'vortex') this._addTrench(m, rng, style);
  }

  _clearAt(m, x, y, spawnGap = 240, gap = 130) {
    for (const s of m.spawns) {
      if (Math.hypot(x - s.x, y - s.y) < spawnGap) return false;
    }
    if (m.chest && Math.hypot(x - m.chest.x, y - m.chest.y) < gap + 70) return false;
    for (const L of m.landmarks) {
      if (Math.hypot(x - L.x, y - L.y) < gap) return false;
    }
    return true;
  }

  _scatterLandmarks(m, rng, type, n, opts = {}) {
    const gap = opts.gap || 130;
    const spawnGap = opts.spawnGap || 240;
    const rMin = opts.rMin === undefined ? 0.95 : opts.rMin;
    const rMax = opts.rMax === undefined ? 2.05 : opts.rMax;
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 20; k++) {
        const a = rng.range('la' + type + i + k, 0, TWO_PI);
        const rr = m.innerR * rng.range('lr' + type + i + k, rMin, rMax);
        const x = m.center.x + Math.cos(a) * rr;
        const y = m.center.y + Math.sin(a) * rr;
        if (x < 150 || y < 150 || x > m.width - 150 || y > m.height - 150) continue;
        if (!this._clearAt(m, x, y, spawnGap, gap)) continue;
        const L = { type, x, y, phase: rng.range('lp' + type + i, 0, TWO_PI) };
        if (opts.make) Object.assign(L, opts.make(i));
        m.landmarks.push(L);
        break;
      }
    }
  }

  
  _addIceCracks(m, rng, n) {
    const W = m.width, H = m.height;
    for (let i = 0; i < n; i++) {
      const wall = i % 2;
      const wy = m.center.y + (wall ? 1 : -1) * H * 0.17;
      const along = rng.range('ica' + i, 0, 1) < 0.72;
      const x = rng.range('icx' + i, 180, W - 180);
      const y = wy + rng.range('icy' + i, -120, 120);
      if (x < 160 || y < 160 || x > W - 160 || y > H - 160) continue;
      if (!this._clearAt(m, x, y, 220, 70)) continue;
      const baseA = along
        ? rng.range('ica2' + i, -0.35, 0.35)
        : Math.PI / 2 + rng.range('ica3' + i, -0.3, 0.3);
      const len = rng.range('icl' + i, 150, 320) * (along ? 1.25 : 0.9);
      const seg = 6;
      const pts = [];
      for (let k = 0; k <= seg; k++) {
        const t = k / seg;
        pts.push({ x: (t - 0.5) * len, y: rng.range('icj' + i + k, -1, 1) * 9 });
      }
      const branches = [];
      for (let b = 0; b < 2; b++) {
        const idx = 1 + Math.floor(rng.range('icb' + i + b, 0, seg - 1));
        const p = pts[idx];
        const ba = baseA + rng.range('icba' + i + b, -0.9, 0.9);
        const bl = rng.range('icbl' + i + b, 26, 70);
        branches.push({ x: p.x, y: p.y, x2: p.x + Math.cos(ba) * bl, y2: p.y + Math.sin(ba) * bl });
      }
      m.landmarks.push({ type: 'crack', x, y, a: baseA, pts, branches, phase: rng.range('icp' + i, 0, TWO_PI) });
    }
  }

  
  _addVillage(m, rng, style) {
    const W = m.width, H = m.height;
    const dn = (n) => Math.max(1, Math.round(n * this.tierFactor));
    const hutN = Math.max(2, dn(style.decor.hut));
    const huts = [];
    const clusters = Math.max(2, Math.ceil(hutN / 2));
    for (let i = 0; i < hutN; i++) {
      for (let k = 0; k < 24; k++) {
        
        const anchor = huts.length && i % 2 === 1 ? huts[huts.length - 1] : null;
        const sector = Math.floor(i / 2);
        const a = (sector / clusters) * TWO_PI + rng.range('vha' + i + k, -0.5, 0.5);
        const rr = anchor
          ? rng.range('vhr' + i + k, 58, 96)
          : m.midR * rng.range('vhr2' + i + k, 1.02, 1.42);
        const x = anchor ? anchor.x + Math.cos(a) * rr : m.center.x + Math.cos(a) * rr;
        const y = anchor ? anchor.y + Math.sin(a) * rr : m.center.y + Math.sin(a) * rr;
        if (x < 170 || y < 170 || x > W - 170 || y > H - 170) continue;
        if (!this._clearAt(m, x, y, 260, 95)) continue;
        const hut = {
          type: 'hut', x, y,
          a: rng.range('vhat' + i, 0, TWO_PI),
          scale: rng.range('vhs' + i, 1.0, 1.45),
          phase: rng.range('vhp' + i, 0, TWO_PI),
        };
        m.landmarks.push(hut);
        huts.push(hut);
        break;
      }
    }
    const nearHut = (type, count, minOff, maxOff, make) => {
      if (!huts.length) return;
      for (let i = 0; i < count; i++) {
        for (let k = 0; k < 20; k++) {
          const h = huts[Math.floor(rng.range('vh' + type + i + k, 0, huts.length))];
          const a = rng.range('va' + type + i + k, 0, TWO_PI);
          const rr = rng.range('vr' + type + i + k, minOff, maxOff);
          const x = h.x + Math.cos(a) * rr;
          const y = h.y + Math.sin(a) * rr;
          if (x < 160 || y < 160 || x > W - 160 || y > H - 160) continue;
          if (!this._clearAt(m, x, y, 250, 52)) continue;
          m.landmarks.push(Object.assign({ type, x, y, phase: rng.range('vp' + type + i, 0, TWO_PI) }, make(i)));
          break;
        }
      }
    };
    nearHut('net', dn(style.decor.net), 50, 105, (i) => ({
      a: rng.range('vna' + i, 0, TWO_PI), scale: rng.range('vns' + i, 1.0, 1.4),
    }));
    nearHut('boat', dn(style.decor.boat), 55, 120, (i) => ({
      a: rng.range('vba' + i, 0, TWO_PI), scale: rng.range('vbs' + i, 0.95, 1.3),
    }));
    this._scatterLandmarks(m, rng, 'shoal', dn(style.decor.shoal), {
      gap: 60, rMin: 0.85, rMax: 1.85,
      make: (i) => ({
        r: rng.range('shs' + i, 58, 108),
        a: rng.range('sha' + i, 0, TWO_PI),
      }),
    });
  }

  
  _addTrench(m, rng, style) {
    const c = m.center;
    const radii = [0.55, 0.95, 1.35, 1.8].map((k) => m.innerR * k);
    const rings = [];
    for (let i = 0; i < radii.length; i++) {
      const r = radii[i];
      const pts = [];
      const n = 24;
      for (let k = 0; k < n; k++) {
        const a = (k / n) * TWO_PI;
        const rr = r * (1 + 0.055 * Math.sin(a * 3 + i * 1.9) + 0.03 * Math.sin(a * 5 - i * 0.7));
        pts.push({ x: Math.cos(a) * rr, y: Math.sin(a) * rr * 0.92 });
      }
      rings.push({ r, pts });
    }
    m.trench = {
      x: c.x, y: c.y,
      r0: radii[0], r1: radii[radii.length - 1],
      rings, seed: rng.int('trs', 1, 1e9),
    };
    const emberN = Math.max(3, Math.round(style.decor.ember * this.tierFactor));
    for (let i = 0; i < emberN; i++) {
      const a = rng.range('ema' + i, 0, TWO_PI);
      const rr = radii[1] + rng.range('emr' + i, -30, radii[2] - radii[1] + 30);
      const x = c.x + Math.cos(a) * rr;
      const y = c.y + Math.sin(a) * rr * 0.92;
      if (!this._clearAt(m, x, y, 260, 50)) continue;
      m.landmarks.push({
        type: 'ember', x, y,
        phase: rng.range('emp' + i, 0, TWO_PI),
        scale: rng.range('ems' + i, 0.8, 1.25),
      });
    }
  }

  
  _validate(map) {
    const mg = CONFIG.mapgen;
    const reasons = [];

    
    const d0 = dist(map.spawns[0], map.chest);
    const d1 = dist(map.spawns[1], map.chest);
    const ratio = Math.abs(d0 - d1) / Math.max(d0, d1);
    if (ratio > mg.chestFairnessRatio) reasons.push(`chestFairness=${ratio.toFixed(3)}`);

    
    for (let i = 0; i < map.items.length; i++) {
      for (let j = i + 1; j < map.items.length; j++) {
        if (dist(map.items[i], map.items[j]) < mg.itemMinDist * 0.9) {
          reasons.push('itemOverlap');
        }
      }
    }

    
    const cell = mg.gridCell;
    const cols = Math.ceil(map.width / cell);
    const rows = Math.ceil(map.height / cell);
    const blocked = new Uint8Array(cols * rows);
    for (const rock of map.rocks) {
      const r = rock.r + 18; 
      const x0 = Math.max(0, Math.floor((rock.x - r) / cell));
      const x1 = Math.min(cols - 1, Math.floor((rock.x + r) / cell));
      const y0 = Math.max(0, Math.floor((rock.y - r) / cell));
      const y1 = Math.min(rows - 1, Math.floor((rock.y + r) / cell));
      for (let cy = y0; cy <= y1; cy++) {
        for (let cx = x0; cx <= x1; cx++) {
          const wx = (cx + 0.5) * cell, wy = (cy + 0.5) * cell;
          const dx = wx - rock.x, dy = wy - rock.y;
          if (dx * dx + dy * dy < r * r) blocked[cy * cols + cx] = 1;
        }
      }
    }
    
    const seen = new Uint8Array(cols * rows);
    const q = [];
    const sx = Math.floor(map.spawns[0].x / cell), sy = Math.floor(map.spawns[0].y / cell);
    if (!blocked[sy * cols + sx]) { seen[sy * cols + sx] = 1; q.push(sy * cols + sx); }
    let reach = 0, free = 0;
    for (let i = 0; i < cols * rows; i++) if (!blocked[i]) free++;
    while (q.length) {
      const cur = q.pop(); reach++;
      const cx = cur % cols, cy = (cur / cols) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx, ny = cy + dy;
        if (nx < 0 || nx >= cols || ny < 0 || ny >= rows) continue;
        const ni = ny * cols + nx;
        if (!blocked[ni] && !seen[ni]) { seen[ni] = 1; q.push(ni); }
      }
    }
    const chestIdx = Math.floor(map.chest.y / cell) * cols + Math.floor(map.chest.x / cell);
    if (blocked[chestIdx] || !seen[chestIdx]) reasons.push('chestUnreachable');
    if (free > 0 && reach / free < 0.85) reasons.push(`connectivity=${(reach / free).toFixed(2)}`);

    
    map.spawns.forEach((sp, i) => {
      let near = Infinity;
      for (const it of map.items) near = Math.min(near, dist(sp, it));
      if (near > mg.spawnItemReach) reasons.push(`itemReach${i}=${Math.round(near)}`);
    });

    return { ok: reasons.length === 0, reasons, stats: { chestFairness: ratio, connectivity: free ? reach / free : 0 } };
  }

  
  depthAt(x, y) {
    const m = this.map;
    const dx = x - m.center.x, dy = y - m.center.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    const a = Math.atan2(dy, dx);
    const inner = m.innerR * (1 + CONFIG.depth.ringNoiseAmp * (this._ringNoise(a, m.noiseSeedA, m.noiseFreqA) - 1.0));
    const mid = m.midR * (1 + CONFIG.depth.ringNoiseAmp * (this._ringNoise(a, m.noiseSeedB, m.noiseFreqB) - 1.0));
    if (d < inner) return 2;
    if (d < mid) return 1;
    return 0;
  }

  
  depthContinuousAt(x, y) {
    const m = this.map;
    const dx = x - m.center.x, dy = y - m.center.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    const a = Math.atan2(dy, dx);
    const innerR = m.innerR * (1 + CONFIG.depth.ringNoiseAmp * (this._ringNoise(a, m.noiseSeedA, m.noiseFreqA) - 1.0));
    const midR = m.midR * (1 + CONFIG.depth.ringNoiseAmp * (this._ringNoise(a, m.noiseSeedB, m.noiseFreqB) - 1.0));
    if (d <= innerR) {
      
      return 0.80 + 0.20 * (1 - d / Math.max(1, innerR));
    }
    if (d <= midR) {
      
      const t = (d - innerR) / Math.max(1, midR - innerR);
      return 0.80 * Math.pow(1 - t, 0.85);
    }
    return 0; 
  }

  _ringNoise(angle, seed, freq) {
    return valueNoise1D(Math.cos(angle) * freq + 50, seed)
         + valueNoise1D(Math.sin(angle) * freq + 50, seed);
  }
}

function dist(a, b) {
  const dx = a.x - b.x, dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}
