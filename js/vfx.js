



import { hitProfile, evolveProfile } from './feedback.js';
import { ART, P20_COLOR, hexA } from './artstyle.js';

const K_DROP = 0;   
const K_FOAM = 1;   
const K_WOOD = 2;   
const K_SCALE = 3;  
const K_MIST = 4;   
const K_SMOKE = 5;  
const K_BUBBLE = 6; 
const K_OIL = 7;    
const K_HULL = 8;   
const K_CHUNK = 9;  

const R_FOAM = 0;   
const R_WAVE = 1;   
const R_WALL = 2;   


const FAM = {
  default: { water: ART.paper, foam: '#DCD8C4', wood: ART.wood, scale: ART.verdigLight },
  cannon: { water: ART.paper, foam: '#DCD8C4', wood: ART.woodLight, scale: ART.verdigLight },
  fire: { water: ART.paper, foam: '#E8DCC6', wood: '#3A2A1C', scale: '#C8B89C' },
  beacon: { water: ART.paper, foam: '#E4DCC4', wood: '#4A4030', scale: '#D8CCA8' },
  ram: { water: ART.paper, foam: '#DCD8C4', wood: '#4A3420', scale: ART.verdigLight },
  lightning: { water: ART.verdigLight, foam: '#C8DCD4', wood: ART.wood, scale: ART.paper },
  electric: { water: ART.verdigLight, foam: '#C8DCD4', wood: ART.wood, scale: ART.paper },
  harpoon: { water: ART.paper, foam: '#E4DCC4', wood: ART.woodLight, scale: '#D8CCA8' },
  anchor: { water: ART.paper, foam: '#DCD8C4', wood: '#4A3A2A', scale: ART.verdigLight },
  frost: { water: ART.paper, foam: ART.paperLight, wood: '#4A4030', scale: ART.iceLight },
  sonic: { water: ART.paper, foam: ART.verdigLight, wood: '#3A3024', scale: '#D0DCD4' },
  dolphin: { water: ART.paper, foam: '#DCD8C4', wood: '#3A3024', scale: ART.verdigLight },
  tentacle: { water: ART.paper, foam: '#DCD8C4', wood: ART.wood, scale: ART.verdigLight },
  vortex: { water: ART.paper, foam: '#DCD8C4', wood: ART.wood, scale: ART.verdigLight },
  mine: { water: ART.paper, foam: '#DCD8C4', wood: '#3A2A1C', scale: ART.verdigLight },
  poison: { water: ART.paper, foam: '#DCD8C4', wood: '#3A2A1C', scale: ART.verdigLight },
  storm: { water: ART.paper, foam: '#DCD8C4', wood: ART.wood, scale: ART.verdigLight },
  charge: { water: ART.paper, foam: '#DCD8C4', wood: '#4A3420', scale: ART.verdigLight },
  trawl: { water: '#E4ECE2', foam: '#D4D8C8', wood: '#4A4030', scale: ART.verdigLight },
  depth: { water: ART.paper, foam: '#D8E0D4', wood: '#3A2A1C', scale: ART.verdigLight },
  oilspray: { water: ART.paper, foam: '#E4D8C0', wood: '#3A2A1C', scale: '#D8C4A4' },
  cleaver: { water: ART.paper, foam: '#E8E0CC', wood: '#4A3420', scale: '#F0D8A8' },
  tether: { water: ART.paper, foam: '#D8E4D8', wood: '#3A3024', scale: ART.verdigLight },
  ricochet: { water: '#E4ECE2', foam: '#D4E4DC', wood: '#3A3024', scale: '#B8E4DC' },
  boss: { water: ART.paper, foam: '#DCD8C4', wood: '#3A2A1C', scale: ART.verdigLight },
};
const WOOD_SRC = { cannon: 1, harpoon: 1, ballista: 1, ram: 1, anchor: 1, mine: 1, boss: 1 };

function nowMs() {
  return typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
}

export class Vfx {
  constructor() {
    
    this.parts = new Array(720);
    for (let i = 0; i < this.parts.length; i++) {
      this.parts[i] = {
        t: 0, kind: 0, x: 0, y: 0, px: 0, py: 0, bx: 0, by: 0, vx: 0, vy: 0,
        max: 1, size: 1, size2: 1, col: '#fff', drag: 0.9, grav: 0,
        rot: 0, rotv: 0, seed: 0, arc: 0,
      };
    }
    this.pi = 0;
    
    this.rings = new Array(72);
    for (let i = 0; i < this.rings.length; i++) {
      this.rings[i] = { t: 0, x: 0, y: 0, max: 1, r0: 0, r1: 0, w: 2, a: 0.5, kind: R_FOAM, seed: 0, yk: 0.46 };
    }
    this.ri = 0;
    this.lastRenderMs = 0;
    this.active = 0;
    this._ringLive = 0;
    
    this.ghosts = new Array(40);
    for (let i = 0; i < this.ghosts.length; i++) {
      this.ghosts[i] = { t: 0, max: 1, x: 0, y: 0, angle: 0, color: '#fff', scale: 1, kind: 0 };
    }
    this.gi = 0;
    this._ghostLive = 0;
    
    this.quality = 2;      
    this.qMul = 1;
    this.cap = 720;
    this.autoQuality = true;
    this._live = 0;
    this._emaMs = 16.7;
    this._lastTick = 0;
    this._slowMs = 0;
    this._fastMs = 0;
    this._frameKills = 0;   
    this.adapt = { downgrades: 0, upgrades: 0 };
    
    this.fx = null;
  }

  attachFx(layer) {
    this.fx = layer || null;
    if (this.fx && this.fx.setQuality) this.fx.setQuality(this.quality);
  }

  
  _pfx(id, x, y, o) {
    if (this.fx) this.fx.spawn(id, x, y, o);
  }

  setQuality(q) {
    q = Math.max(0, Math.min(2, q | 0));
    if (q === this.quality) return;
    this.quality = q;
    this.qMul = q === 2 ? 1 : q === 1 ? 0.7 : 0.45;
    this.cap = q === 2 ? 720 : q === 1 ? 440 : 260;
    if (this.fx && this.fx.setQuality) this.fx.setQuality(q);
  }

  _n(base) {
    if (base <= 0) return 0;
    return Math.max(1, Math.round(base * this.qMul));
  }

  clear() {
    for (const p of this.parts) p.t = 0;
    for (const r of this.rings) r.t = 0;
    for (const g of this.ghosts) g.t = 0;
    this.active = 0;
    this._live = 0;
    this._ringLive = 0;
    this._ghostLive = 0;
  }

  _part() {
    if (this._live >= this.cap) return null;
    const p = this.parts[this.pi];
    this.pi = (this.pi + 1) % this.parts.length;
    if (p.t <= 0) this._live++;
    return p;
  }

  _ring(x, y, r0, r1, life, kind, w, alpha, seed) {
    const r = this.rings[this.ri];
    this.ri = (this.ri + 1) % this.rings.length;
    r.t = life; r.max = life; r.x = x; r.y = y;
    r.r0 = r0; r.r1 = r1; r.w = w || 1.5; r.a = alpha == null ? 0.4 : alpha;
    r.kind = kind == null ? R_FOAM : kind;
    r.seed = seed == null ? Math.random() * 9 : seed;
    r.yk = r.kind === R_WALL ? 0.52 : 0.46;
    return r;
  }

  
  _drop(x, y, a, speed, life, size, col, grav = 200, arc = 0) {
    const p = this._part();
    if (!p) return null;
    p.kind = K_DROP;
    p.x = x; p.y = y; p.px = x; p.py = y; p.bx = x; p.by = y;
    p.vx = Math.cos(a) * speed; p.vy = Math.sin(a) * speed;
    p.t = life; p.max = life; p.size = size; p.size2 = size;
    p.col = col; p.drag = 0.86; p.grav = grav; p.arc = arc;
    p.rot = 0; p.rotv = 0; p.seed = Math.random() * 9;
    return p;
  }

  _foam(x, y, a, speed, life, size, col) {
    const p = this._part();
    if (!p) return null;
    p.kind = K_FOAM;
    p.x = x; p.y = y; p.px = x; p.py = y;
    p.vx = Math.cos(a) * speed; p.vy = Math.sin(a) * speed;
    p.t = life; p.max = life; p.size = size; p.size2 = size;
    p.col = col; p.drag = 0.8; p.grav = -4;
    p.rot = Math.random() * Math.PI * 2; p.rotv = (Math.random() - 0.5) * 2;
    p.seed = Math.random() * 9;
    return p;
  }

  _wood(x, y, a, speed, life, len, wid, col) {
    const p = this._part();
    if (!p) return null;
    p.kind = K_WOOD;
    p.x = x; p.y = y; p.px = x; p.py = y;
    p.vx = Math.cos(a) * speed; p.vy = Math.sin(a) * speed;
    p.t = life; p.max = life; p.size = len; p.size2 = wid;
    p.col = col; p.drag = 0.9; p.grav = 210;
    p.rot = Math.random() * Math.PI * 2; p.rotv = (Math.random() - 0.5) * 16;
    p.seed = Math.random() * 9;
    return p;
  }

  _chunk(x, y, a, speed, life, size, col) {
    const p = this._part();
    if (!p) return null;
    p.kind = K_CHUNK;
    p.x = x; p.y = y; p.px = x; p.py = y;
    p.vx = Math.cos(a) * speed; p.vy = Math.sin(a) * speed;
    p.t = life; p.max = life; p.size = size; p.size2 = size * (0.6 + Math.random() * 0.6);
    p.col = col; p.drag = 0.88; p.grav = 230;
    p.rot = Math.random() * Math.PI * 2; p.rotv = (Math.random() - 0.5) * 18;
    p.seed = Math.random() * 9;
    return p;
  }

  _scale(x, y, a, speed, life, size, col) {
    const p = this._part();
    if (!p) return null;
    p.kind = K_SCALE;
    p.x = x; p.y = y; p.px = x; p.py = y;
    p.vx = Math.cos(a) * speed; p.vy = Math.sin(a) * speed;
    p.t = life; p.max = life; p.size = size; p.size2 = size * 0.55;
    p.col = col; p.drag = 0.86; p.grav = 140;
    p.rot = Math.random() * Math.PI * 2; p.rotv = (Math.random() - 0.5) * 20;
    p.seed = Math.random() * 9;
    return p;
  }

  _mist(x, y, a, speed, life, size, col) {
    const p = this._part();
    if (!p) return null;
    p.kind = K_MIST;
    p.x = x; p.y = y; p.px = x; p.py = y;
    p.vx = Math.cos(a) * speed; p.vy = Math.sin(a) * speed;
    p.t = life; p.max = life; p.size = size; p.size2 = size * 2.4;
    p.col = col; p.drag = 0.62; p.grav = -8;
    p.rot = 0; p.rotv = 0; p.seed = Math.random() * 9;
    return p;
  }

  _smoke(x, y, a, speed, life, size, col) {
    const p = this._part();
    if (!p) return null;
    p.kind = K_SMOKE;
    p.x = x; p.y = y; p.px = x; p.py = y;
    p.vx = Math.cos(a) * speed; p.vy = Math.sin(a) * speed;
    p.t = life; p.max = life; p.size = size; p.size2 = size;
    p.col = col; p.drag = 0.72; p.grav = -6;
    p.rot = 0; p.rotv = 0; p.seed = Math.random() * 9;
    return p;
  }

  _bubble(x, y, r, life, col) {
    const p = this._part();
    if (!p) return null;
    p.kind = K_BUBBLE;
    p.x = x; p.y = y; p.px = x; p.py = y;
    p.vx = (Math.random() - 0.5) * 14;
    p.vy = -18 - Math.random() * 30;
    p.t = life; p.max = life; p.size = r; p.size2 = r;
    p.col = col || ART.paper; p.drag = 0.92; p.grav = 0;
    p.rot = 0; p.rotv = 0; p.seed = Math.random() * 9;
    return p;
  }

  _oil(x, y, r, life) {
    const p = this._part();
    if (!p) return null;
    p.kind = K_OIL;
    p.x = x; p.y = y; p.px = x; p.py = y;
    p.vx = (Math.random() - 0.5) * 8;
    p.vy = (Math.random() - 0.5) * 6;
    p.t = life; p.max = life; p.size = r; p.size2 = r * 0.55;
    p.col = Math.random() < 0.5 ? '#12100e' : '#1a1813';
    p.drag = 1; p.grav = 0;
    p.rot = Math.random() * Math.PI * 2; p.rotv = (Math.random() - 0.5) * 0.3;
    p.seed = Math.random() * 9;
    return p;
  }

  
  afterimage(x, y, angle = 0, color = '#dff6ff', scale = 1, life = 0.28, kind = 0) {
    const g = this.ghosts[this.gi];
    this.gi = (this.gi + 1) % this.ghosts.length;
    g.t = life; g.max = life; g.x = x; g.y = y; g.angle = angle;
    g.color = color; g.scale = scale; g.kind = kind;
    return g;
  }

  
  familyMuzzle(family, x, y, angle = 0, opts = {}) {
    const evo = !!opts.evo;
    const surge = !!opts.surge;
    const sc = (evo ? 1.25 : 1) * (surge ? 1.2 : 1);
    if (family === 'broadside') {
      this._ring(x, y, 6, 34 * sc, 0.28, R_FOAM, 1.8, 0.5, Math.random() * 9);
      for (let i = 0; i < this._n(3); i++) {
        const a = angle + (Math.random() - 0.5) * 0.7;
        this._drop(x, y, a, 120 + Math.random() * 110, 0.18 + Math.random() * 0.16,
          1.2 + Math.random() * 1.0, i % 2 ? '#ffe1a0' : '#d8d2c4', 120, 1);
      }
      this._smoke(x + Math.cos(angle) * 8, y + Math.sin(angle) * 8, angle + (Math.random() - 0.5) * 0.8,
        20 + Math.random() * 18, 0.42 + Math.random() * 0.25, 4.2 + Math.random() * 2.4, '#b8b2a4');
      return;
    }
    if (family === 'ram') {
      this.splash(x, y, 0.8 * sc, angle);
      this._ring(x, y, 8 * sc, 62 * sc, 0.42, R_WALL, 2.4, 0.46, Math.random() * 9);
      this._pfx('hitSpark', x, y, { angle, world: 1.1 * sc });
      return;
    }
    if (family === 'area') {
      this._ring(x, y, 5, 36 * sc, 0.38, R_FOAM, 1.5, 0.42, Math.random() * 9);
      this._ring(x, y, 9, 48 * sc, 0.52, R_WAVE, 1.2, 0.28, Math.random() * 9);
      for (let i = 0; i < this._n(3); i++) {
        const a = (i / 3) * Math.PI * 2 + Math.random() * 0.4;
        this._drop(x, y, a, 40 + Math.random() * 50, 0.24 + Math.random() * 0.18,
          1.0 + Math.random() * 1.2, opts.color || '#9fe8ff', 40, 0);
      }
      return;
    }
    if (family === 'control') {
      this._ring(x, y, 4, 26 * sc, 0.32, R_FOAM, 1.5, 0.46, Math.random() * 9);
      this._ring(x, y, 10, 16, 0.38, R_WAVE, 1.4, 0.3, Math.random() * 9);
      for (let i = 0; i < this._n(2); i++) {
        const a = angle + (Math.random() - 0.5) * 1.2;
        this._foam(x, y, a, 30 + Math.random() * 30, 0.28 + Math.random() * 0.16,
          1.4 + Math.random() * 1.4, '#d8ece4');
      }
      return;
    }
    
    this._ring(x, y, 4, 24 * sc, 0.26, R_FOAM, 1.4, 0.44, Math.random() * 9);
    this._pfx('hitSpark', x, y, { angle: angle + Math.random() * 0.8, world: 0.75 * sc });
    for (let i = 0; i < this._n(3); i++) {
      const a = Math.random() * Math.PI * 2;
      this._drop(x, y, a, 110 + Math.random() * 120, 0.16 + Math.random() * 0.12,
        1.0 + Math.random() * 0.9, '#bfe8ff', 60, 0);
    }
  }

  _hull(x, y, ang, life, len, wid, col) {
    const p = this._part();
    if (!p) return null;
    p.kind = K_HULL;
    p.x = x; p.y = y; p.px = x; p.py = y;
    p.vx = (Math.random() - 0.5) * 10;
    p.vy = 6 + Math.random() * 8;
    p.t = life; p.max = life; p.size = len; p.size2 = wid;
    p.col = col; p.drag = 1; p.grav = 0;
    p.rot = ang + (Math.random() - 0.5) * 0.6;
    p.rotv = (Math.random() - 0.5) * 0.5;
    p.seed = Math.random() * 9;
    return p;
  }

  
  splash(x, y, scale = 1, angle = null) {
    const sc = Math.max(0.3, scale);
    const base = angle == null ? -Math.PI / 2 : angle;
    this._ring(x, y, 3 * sc, 30 * sc, 0.4, R_FOAM, 1.9 * sc, 0.62, Math.random() * 9);
    this._ring(x, y, 7 * sc, 52 * sc, 0.58, R_WAVE, 1.4 * sc, 0.36, Math.random() * 9);
    
    if (sc >= 0.8) {
      this._pfx('ripples', x, y, {
        world: 0.85 + Math.min(1.1, sc * 0.55),
        life: 1.0 + Math.min(0.5, sc * 0.25),
      });
    }
    
    if (sc >= 1.1) {
      this._pfx('splash', x, y, {
        world: Math.min(1.9, 0.8 + sc * 0.35),
        life: 1.5,
      });
    }
    const n = this.quality === 0 ? 4 : this._n(9 + Math.round(5 * sc));
    for (let i = 0; i < n; i++) {
      
      const a = base + (Math.random() - 0.5) * 3.0;
      const sp = (110 + Math.random() * 240) * sc * (0.65 + Math.random() * 0.7);
      const ja = Math.random() * Math.PI * 2;
      const jd = (6 + Math.random() * 14) * Math.max(0.5, sc);
      this._drop(x + Math.cos(ja) * jd, y + Math.sin(ja) * jd * 0.7, a, sp,
        0.3 + Math.random() * 0.36, 0.8 + Math.random() * 1.0 * Math.max(0.5, sc),
        i % 3 === 0 ? ART.paperLight : '#d8eeec', 190, 1);
    }
    if (this.quality > 0) {
      const fn = this._n(2 + Math.round(2 * sc));
      for (let i = 0; i < fn; i++) {
        const a = base + (Math.random() - 0.5) * 2.6;
        this._foam(x + Math.cos(a) * (6 + Math.random() * 18 * sc),
          y + Math.sin(a) * (4 + Math.random() * 10 * sc),
          a, 18 + Math.random() * 26, 0.42 + Math.random() * 0.3,
          1.2 + Math.random() * 2.2 * sc, ART.paper);
      }
    }
  }

  blood(x, y, angle, scale = 1) {
    const sc = Math.max(0.3, scale);
    const a0 = angle == null ? -Math.PI / 2 : angle;
    const n = this.quality === 0 ? 1 : this._n(2 + Math.round(1.6 * sc));
    for (let i = 0; i < n; i++) {
      const a = a0 + (Math.random() - 0.5) * 1.9;
      this._mist(x, y, a, (18 + Math.random() * 40) * sc, 0.3 + Math.random() * 0.26,
        (2.4 + Math.random() * 2.0) * sc, i % 2 ? '#5c161e' : '#7a1e28');
    }
    if (this.quality > 0) {
      const dn = this._n(1 + Math.round(2 * sc));
      for (let i = 0; i < dn; i++) {
        const a = a0 + (Math.random() - 0.5) * 2.1;
        this._drop(x, y, a, (54 + Math.random() * 80) * sc, 0.18 + Math.random() * 0.12,
          1.0 + Math.random() * 0.7, '#8a2230', 260);
      }
    }
  }

  wood(x, y, angle, scale = 1) {
    const sc = Math.max(0.4, scale);
    const a0 = angle == null ? -Math.PI / 2 : angle;
    const n = this.quality === 0 ? 3 : this._n(6 + Math.round(4 * sc));
    for (let i = 0; i < n; i++) {
      const a = a0 + (Math.random() - 0.5) * 2.8;
      const col = i % 3 === 0 ? '#8a6238' : i % 3 === 1 ? '#6a4a2a' : '#4a3218';
      this._wood(x, y, a, (90 + Math.random() * 170) * sc, 0.45 + Math.random() * 0.4,
        (3 + Math.random() * 5) * sc, (1.2 + Math.random() * 1.4) * sc, col);
    }
    const cn = this.quality === 0 ? 1 : this._n(2 + Math.round(2 * sc));
    for (let i = 0; i < cn; i++) {
      const a = a0 + (Math.random() - 0.5) * 2.4;
      this._chunk(x, y, a, (70 + Math.random() * 130) * sc, 0.35 + Math.random() * 0.3,
        (1.6 + Math.random() * 2.4) * sc, i % 2 ? '#5a3e20' : '#3a2814');
    }
    const sn = this.quality === 0 ? 0 : this._n(1 + Math.round(sc));
    for (let i = 0; i < sn; i++) {
      this._smoke(x, y, a0 + (Math.random() - 0.5) * 2.2, 20 + Math.random() * 36,
        0.5 + Math.random() * 0.35, 4 + Math.random() * 4, '#6e6458');
    }
  }

  
  shipImpact(x, y, angle, scale = 1) {
    const a0 = angle == null ? -Math.PI / 2 : angle;
    this.splash(x, y, scale * 0.95, a0);
    this.wood(x, y, a0, scale);
    this._pfx('hitSpark', x, y, { angle: a0, world: Math.max(0.8, Math.min(1.5, scale)) });
    const n = this.quality === 0 ? 2 : this._n(3 + Math.round(scale));
    for (let i = 0; i < n; i++) {
      const a = a0 + (Math.random() - 0.5) * 2.0;
      this._chunk(x, y, a, 90 + Math.random() * 120, 0.3 + Math.random() * 0.22,
        1.2 + Math.random() * 1.8, '#2e2012');
    }
  }

  
  sink(x, y, angle = 0, scale = 1) {
    const sc = Math.max(0.6, scale);
    this.splash(x, y, 1.8 * sc, angle);
    
    this._pfx('ripples', x, y, { world: 1.5 * Math.min(1.6, sc), life: 1.7 });
    this._pfx('smoke', x, y - 10, { world: 1.0 * Math.min(1.4, sc), life: 2.2 });
    this._ring(x, y, 10 * sc, 92 * sc, 0.95, R_WAVE, 2.2, 0.32, Math.random() * 9);
    this._ring(x, y, 16 * sc, 118 * sc, 1.15, R_FOAM, 1.8, 0.26, Math.random() * 9);
    
    for (let i = 0; i < 3; i++) {
      const a = angle + (i - 1) * 0.7 + (Math.random() - 0.5) * 0.4;
      const d = (10 + Math.random() * 22) * sc;
      this._hull(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.7, a,
        1.8 + Math.random() * 0.6, (28 + Math.random() * 24) * sc, (10 + Math.random() * 8) * sc,
        i === 1 ? '#1e130c' : '#2a1a10');
    }
    this.wood(x, y, angle + Math.PI, 1.35 * sc);
    
    const on = this.quality === 0 ? 3 : this._n(5 + Math.round(2 * sc));
    for (let i = 0; i < on; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = Math.random() * 50 * sc;
      this._oil(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.7,
        (11 + Math.random() * 18) * sc, 1.8 + Math.random() * 1.2);
    }
    
    const bn = this.quality === 0 ? 7 : this._n(16 + Math.round(8 * sc));
    for (let i = 0; i < bn; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = Math.random() * 40 * sc;
      this._bubble(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.7,
        1.4 + Math.random() * 4 * sc, 0.8 + Math.random() * 1.0);
    }
    
    const cn = this.quality === 0 ? 2 : this._n(5 + Math.round(3 * sc));
    for (let i = 0; i < cn; i++) {
      const a = Math.random() * Math.PI * 2;
      this._chunk(x + Math.cos(a) * Math.random() * 30 * sc, y + Math.sin(a) * Math.random() * 24 * sc,
        a, 30 + Math.random() * 60, 0.9 + Math.random() * 0.8,
        1.4 + Math.random() * 2.2, i % 2 ? '#3e2a16' : '#5a3e20');
    }
  }

  
  ultBurst(x, y, radius = 220) {
    const R = Math.max(120, radius || 220);
    this.splash(x, y, 1.5);
    this._ring(x, y, 14, R * 0.62, 0.48, R_WAVE, 3.0, 0.4, Math.random() * 9);
    this._ring(x, y, 24, R * 0.94, 0.68, R_WALL, 4.4, 0.62, Math.random() * 9);
    this._ring(x, y, R * 0.62, R * 1.22, 0.9, R_FOAM, 2.2, 0.34, Math.random() * 9);
    this._pfx('ripples', x, y, { world: Math.min(2.4, 1.4 + R / 320), life: 1.4 });
    const n = this.quality === 0 ? 12 : this._n(30);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.18;
      const d = R * (0.12 + Math.random() * 0.2);
      const sp = R * (0.8 + Math.random() * 0.7);
      this._drop(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.7, a, sp,
        0.32 + Math.random() * 0.3, 1.4 + Math.random() * 1.8,
        i % 3 === 0 ? ART.paperLight : '#d8eeec', 190, 1);
    }
    if (this.quality > 0) {
      const fn = this._n(18);
      for (let i = 0; i < fn; i++) {
        const a = Math.random() * Math.PI * 2;
        const d = R * (0.35 + Math.random() * 0.55);
        this._foam(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.7,
          a, 24 + Math.random() * 44, 0.6 + Math.random() * 0.5,
          1.6 + Math.random() * 3.2, ART.paper);
      }
    }
  }

  
  evolveBurst(x, y, color = ART.paper) {
    this.splash(x, y, 1.7);
    this._ring(x, y, 12, 190, 0.62, R_WAVE, 2.6, 0.4, Math.random() * 9);
    this._ring(x, y, 28, 236, 0.85, R_FOAM, 2.0, 0.3, Math.random() * 9);
    const n = this.quality === 0 ? 8 : this._n(20);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.2;
      const d = 18 + Math.random() * 26;
      this._drop(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.7, a,
        150 + Math.random() * 170, 0.4 + Math.random() * 0.35,
        1.4 + Math.random() * 1.6, i % 3 === 0 ? ART.paperLight : color, 190, 1);
    }
  }

  
  
  
  hit(e, tier, angle, prof = null) {
    const p = prof || hitProfile(e.src);
    const fam = FAM[p.fam] || FAM[e.src] || FAM.default;
    const kill = e.type === 'kill';
    const heavyKind = e.fxKind || e.kind;
    const heavy = heavyKind === 'elite' || heavyKind === 'boss';
    const kindSc = heavy ? (heavyKind === 'boss' ? 2.0 : 1.35) : (kill ? 0.5 : 1);
    let full = true;
    if (kill) { this._frameKills++; full = this._frameKills <= 1; }
    const ti = Math.max(tier | 0, kill ? 1 : 0);
    const tiV = kill && !heavy ? Math.min(ti, 1) : ti;
    const x = e.x, y = e.y;
    const a0 = angle == null ? -Math.PI / 2 : angle;
    const burstSc = kill && !full ? 0.6 : 1;

    this._hitStyle(p.style || 'cannon', x, y, a0, tiV, kindSc, burstSc, kill, full, heavy, fam, p);

    
    if (full && (heavy || kill || ti >= 1)) {
      this._pfx('hitSpark', x, y, {
        angle: a0,
        world: Math.min(1.5, kindSc * (kill ? 1.1 : 1)),
      });
    }
    if (kill && !full) return;

    
    if (kill) {
      if (heavy) this._ring(x, y, 8 * kindSc, (52 + 10 * ti) * kindSc, 0.5, R_WAVE, 1.6, 0.3, Math.random() * 9);
      this.afterimage(x, y, a0, p.impact || fam.scale, 1.0 + 0.35 * kindSc, heavy ? 0.42 : 0.3, 1);
      if (full || heavy) this.splash(x, y, (heavy ? 1.25 : 0.62) * (1 + 0.18 * ti), a0);
      const cn = this.quality === 0 ? 1 : this._n(heavy ? 3 + ti : 1);
      const chunkCol = p.style === 'frost' ? ART.iceLight : (heavy ? fam.wood : fam.scale);
      for (let i = 0; i < cn; i++) {
        const a = a0 + (Math.random() - 0.5) * 2.8;
        this._chunk(x, y, a, 100 + Math.random() * 120, 0.35 + Math.random() * 0.25,
          1.2 + Math.random() * 1.8 * kindSc, chunkCol);
      }
    }
  }

  
  _hitStyle(style, x, y, a0, ti, kindSc, burstSc, kill, full, heavy, fam, p) {
    const sc = kindSc * burstSc;
    const q = this.quality;
    const n = (base) => (q === 0 ? Math.max(1, Math.round(base * 0.45)) : this._n(base));
    const ringFoam = (r1, life, w, a) => this._ring(x, y, 4 * sc, r1 * sc, life, R_FOAM, w, a, Math.random() * 9);
    const ringWave = (r1, life, w, a) => this._ring(x, y, 8 * sc, r1 * sc, life, R_WAVE, w, a, Math.random() * 9);
    const scales = (cnt, col) => {
      const m = q === 0 ? Math.min(2, cnt) : this._n(cnt);
      for (let i = 0; i < m; i++) {
        const a = a0 + (Math.random() - 0.5) * 2.6;
        this._scale(x, y, a, (90 + Math.random() * 150 + ti * 30) * (kill ? 1.15 : 1),
          0.3 + Math.random() * 0.28, (1.4 + Math.random() * 1.8) * sc,
          i % 3 === 0 ? '#e2eef0' : (col || fam.scale));
      }
    };
    const drops = (cnt, ang, spread, sp0, sp1, col, grav = 180, life0 = 0.28, life1 = 0.55, sz0 = 1.2, sz1 = 2.4) => {
      const m = n(cnt);
      for (let i = 0; i < m; i++) {
        const a = ang + (Math.random() - 0.5) * spread;
        this._drop(x, y, a, (sp0 + Math.random() * (sp1 - sp0)) * (kill ? 1.1 : 1),
          life0 + Math.random() * (life1 - life0), sz0 + Math.random() * (sz1 - sz0), col, grav, 1);
      }
    };
    const woodBits = (cnt, ang, spread, sc2 = sc, col) => {
      const m = n(cnt);
      for (let i = 0; i < m; i++) {
        const a = ang + (Math.random() - 0.5) * spread;
        this._chunk(x, y, a, (80 + Math.random() * 140) * sc2, 0.3 + Math.random() * 0.26,
          (1.2 + Math.random() * 1.8) * sc2, col || fam.wood);
      }
    };

    switch (style) {
      case 'lightning': {
        
        ringFoam(22 + 8 * ti, 0.24, 1.6, 0.56);
        drops(5, Math.random() * 6.28, 6.28, 180, 320, ART.paperLight, 60, 0.12, 0.24, 1.0, 2.0);
        drops(3, a0, 2.2, 130, 220, '#bfe8ff', 120, 0.16, 0.28, 1.0, 1.8);
        scales(1, '#d8f0f6');
        break;
      }
      case 'fire': {
        
        ringFoam(16 + 6 * ti, 0.26, 1.4, 0.46);
        const m = n(6 + ti);
        for (let i = 0; i < m; i++) {
          const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4;
          this._drop(x + (Math.random() - 0.5) * 8 * sc, y + (Math.random() - 0.5) * 5 * sc, a,
            (40 + Math.random() * 80) * sc, 0.3 + Math.random() * 0.3, 1.2 + Math.random() * 1.5,
            i % 3 === 0 ? '#ffcf8a' : '#d98a4a', -26, 1);
        }
        for (let i = 0; i < n(2); i++) {
          this._smoke(x + (Math.random() - 0.5) * 8, y - 4, -Math.PI / 2 + (Math.random() - 0.5) * 1.4,
            16 + Math.random() * 20, 0.4 + Math.random() * 0.3, 3.8 + Math.random() * 3.2, '#2a2420');
        }
        scales(1, '#d8c8b8');
        break;
      }
      case 'dolphin': {
        
        this.splash(x, y, (0.45 + ti * 0.22) * sc, a0);
        ringFoam(15 + 7 * ti, 0.26, 1.3, 0.48);
        drops(4, a0, 2.4, 90, 190, '#d8f4fa', 170);
        scales(3, '#c8e4ec');
        break;
      }
      case 'vortex': {
        
        this._ring(x, y, 4 * sc, (22 + 8 * ti) * sc, 0.3, R_FOAM, 1.5, 0.5, Math.random() * 9);
        this._ring(x, y, 2 * sc, (13 + 6 * ti) * sc, 0.42, R_WAVE, 1.4, 0.26, Math.random() * 9);
        const m = n(5);
        for (let i = 0; i < m; i++) {
          const a = a0 + Math.PI / 2 + (Math.random() - 0.5) * 1.6;
          this._drop(x, y, a, 80 + Math.random() * 80, 0.24 + Math.random() * 0.16,
            1.1 + Math.random() * 1.2, '#c8f0ec', 40, 0);
        }
        scales(2, '#c0e0dc');
        break;
      }
      case 'charge': {
        
        this.splash(x, y, (0.95 + ti * 0.32) * sc, a0);
        ringFoam(20 + 10 * ti, 0.32, 1.8, 0.56);
        ringWave(26 + 8 * ti, 0.42, 1.6, 0.3);
        woodBits(2 + (heavy ? 2 : 0), a0, 2.4);
        this.wood(x, y, a0, (0.5 + ti * 0.3) * sc);
        scales(2);
        this.blood(x, y, a0, (0.45 + ti * 0.2) * sc);
        break;
      }
      case 'frost': {
        
        ringFoam(18 + 8 * ti, 0.28, 1.6, 0.52);
        const m = n(6 + ti);
        for (let i = 0; i < m; i++) {
          const a = Math.random() * Math.PI * 2;
          this._chunk(x, y, a, (80 + Math.random() * 130) * sc, 0.32 + Math.random() * 0.28,
            (1.4 + Math.random() * 1.7) * sc,
            i % 3 === 0 ? '#e8fcff' : i % 3 === 1 ? '#bff2ff' : '#9fe8ff');
        }
        drops(3, a0, 2.4, 80, 150, ART.paper, 60, 0.18, 0.3, 1.0, 1.6);
        break;
      }
      case 'mine': {
        
        this.splash(x, y, (0.85 + ti * 0.3) * sc, a0);
        ringFoam(24 + 10 * ti, 0.34, 2.0, 0.56);
        ringWave(30 + 10 * ti, 0.46, 1.6, 0.28);
        for (let i = 0; i < n(3); i++) {
          const a = Math.random() * Math.PI * 2;
          this._bubble(x + (Math.random() - 0.5) * 18 * sc, y + (Math.random() - 0.5) * 12 * sc,
            1.4 + Math.random() * 2.6, 0.5 + Math.random() * 0.5);
        }
        for (let i = 0; i < n(2); i++) {
          this._smoke(x + (Math.random() - 0.5) * 12, y - 4, -Math.PI / 2 + (Math.random() - 0.5) * 2,
            18 + Math.random() * 24, 0.45 + Math.random() * 0.35, 4 + Math.random() * 3.4, i % 2 ? '#4e4a44' : '#68635a');
        }
        woodBits(3, Math.random() * 6.28, 6.28);
        scales(2);
        break;
      }
      case 'beacon': {
        
        ringFoam(15 + 6 * ti, 0.24, 1.3, 0.46);
        const m = n(5);
        for (let i = 0; i < m; i++) {
          const a = a0 + (Math.random() - 0.5) * 0.9;
          this._drop(x, y, a, (70 + Math.random() * 110) * sc, 0.22 + Math.random() * 0.2,
            1.1 + Math.random() * 1.4, i % 2 ? '#fff0c0' : '#e08a3a', -20, 1);
        }
        for (let i = 0; i < n(3); i++) {
          this._smoke(x, y - 3, a0 + (Math.random() - 0.5) * 1.2, 14 + Math.random() * 20,
            0.36 + Math.random() * 0.26, 3 + Math.random() * 2.6, '#2a221c');
        }
        scales(1, '#d8c8b8');
        break;
      }
      case 'harpoon': {
        
        this.splash(x, y, 0.42 * sc, a0);
        ringFoam(14 + 6 * ti, 0.22, 1.3, 0.44);
        drops(3, a0, 0.6, 160, 280, '#f0e8d0', 140, 0.16, 0.28, 1.0, 1.8);
        woodBits(2 + (heavy ? 2 : 0), a0, 1.4);
        if (heavy) this.wood(x, y, a0, (0.5 + ti * 0.3) * sc);
        scales(2, '#d8d0b8');
        break;
      }
      case 'sonic': {
        
        this._ring(x, y, 4 * sc, (22 + 10 * ti) * sc, 0.34, R_FOAM, 1.8, 0.52, Math.random() * 9);
        this._ring(x, y, 2 * sc, (14 + 7 * ti) * sc, 0.46, R_WAVE, 1.5, 0.3, Math.random() * 9);
        const m = n(6);
        for (let i = 0; i < m; i++) {
          const a = (i / m) * Math.PI * 2 + Math.random() * 0.4;
          this._drop(x, y, a, 70 + Math.random() * 60, 0.24 + Math.random() * 0.16,
            1.1 + Math.random() * 1.2, '#d8f4f2', 20, 0);
        }
        scales(1, '#c8e4e4');
        break;
      }
      case 'tentacle': {
        
        ringFoam(16 + 6 * ti, 0.26, 1.4, 0.46);
        for (let i = 0; i < n(1); i++) {
          this._mist(x, y, a0, 18 + Math.random() * 20, 0.34 + Math.random() * 0.2, 4.4 + Math.random() * 3,
            '#241a2a');
        }
        drops(4, a0, 2.6, 80, 170, '#d8e8ea', 160);
        scales(2, '#c8bde0');
        break;
      }
      case 'trawl': {
        
        ringFoam(14 + 6 * ti, 0.24, 1.3, 0.44);
        drops(3, Math.random() * 6.28, 6.28, 60, 130, '#d8eee8', 190, 0.24, 0.4, 1.0, 1.8);
        for (let i = 0; i < n(2); i++) {
          const a = Math.random() * Math.PI * 2;
          this._foam(x + Math.cos(a) * 6 * sc, y + Math.sin(a) * 4 * sc, a, 24 + Math.random() * 24,
            0.32 + Math.random() * 0.16, 1.2 + Math.random() * 1.4, '#dceee8');
        }
        scales(2, '#c8dcd8');
        break;
      }
      case 'depth': {
        
        ringFoam(24 + 12 * ti, 0.36, 2.0, 0.58);
        ringWave(32 + 12 * ti, 0.5, 1.8, 0.3);
        drops(7, -Math.PI / 2, 0.9, 150, 280, '#dff2f4', 260, 0.32, 0.55, 1.3, 2.4);
        for (let i = 0; i < n(3); i++) {
          this._bubble(x + (Math.random() - 0.5) * 22 * sc, y + (Math.random() - 0.5) * 12 * sc,
            1.4 + Math.random() * 2.8, 0.6 + Math.random() * 0.6);
        }
        scales(2);
        break;
      }
      case 'oilspray': {
        
        ringFoam(13 + 5 * ti, 0.26, 1.3, 0.4);
        if (q > 0) this._oil(x + (Math.random() - 0.5) * 8, y + (Math.random() - 0.5) * 6, 4 + Math.random() * 4, 0.4 + Math.random() * 0.3);
        drops(5, a0, 2.2, 50, 120, '#c89a52', 150, 0.2, 0.38, 1.2, 2.1);
        drops(1, a0, 1.4, 40, 80, '#3a3018', 130, 0.2, 0.34, 1.0, 1.7);
        if (q > 0) this._mist(x, y, a0, 18 + Math.random() * 16, 0.3 + Math.random() * 0.2,
          3.8 + Math.random() * 2.6, '#4a3c22');
        scales(1, '#d8c8b8');
        break;
      }
      case 'cleaver': {
        
        this.splash(x, y, (0.72 + ti * 0.28) * sc, a0);
        ringFoam(20 + 9 * ti, 0.3, 1.7, 0.52);
        ringWave(26 + 8 * ti, 0.4, 1.5, 0.26);
        drops(4, a0, 2.0, 120, 240, '#f2ead4', 150, 0.18, 0.34, 1.1, 2.0);
        woodBits(2 + (heavy ? 2 : 0), a0, 2.0);
        scales(2);
        break;
      }
      case 'tether': {
        
        ringFoam(15 + 6 * ti, 0.26, 1.3, 0.42);
        this._ring(x, y, 3 * sc, (18 + 8 * ti) * sc, 0.34, R_WAVE, 1.5, 0.32, Math.random() * 9);
        drops(4, a0, 2.8, 70, 150, '#d8ece4', 170, 0.2, 0.38, 1.0, 1.8);
        for (let i = 0; i < n(2); i++) {
          const a = Math.random() * Math.PI * 2;
          this._foam(x + Math.cos(a) * 6 * sc, y + Math.sin(a) * 4 * sc, a, 22 + Math.random() * 20,
            0.3 + Math.random() * 0.16, 1.2 + Math.random() * 1.2, '#dcece4');
        }
        scales(1, '#c8dcd8');
        break;
      }
      case 'ricochet': {
        
        this._ring(x, y, 4 * sc, (20 + 8 * ti) * sc, 0.32, R_FOAM, 1.6, 0.46, Math.random() * 9);
        this._ring(x, y, 2 * sc, (12 + 6 * ti) * sc, 0.42, R_WAVE, 1.3, 0.28, Math.random() * 9);
        const m = n(5);
        for (let i = 0; i < m; i++) {
          const a = a0 + Math.PI * 0.5 + (Math.random() - 0.5) * 1.8;
          this._drop(x, y, a, 80 + Math.random() * 110, 0.24 + Math.random() * 0.18,
            1.1 + Math.random() * 1.3, i % 2 ? '#d8f4ec' : ART.verdigLight, 60, 0);
        }
        scales(2, '#c0e0dc');
        break;
      }
      case 'ram': {
        
        this.splash(x, y, (0.6 + ti * 0.25) * sc, a0);
        ringFoam(18 + 8 * ti, 0.3, 1.7, 0.56);
        drops(3, a0, 2.2, 80, 170, '#e8f6f4', 180);
        scales(2);
        break;
      }
      case 'cannon':
      default: {
        
        this.splash(x, y, (0.6 + ti * 0.3) * sc, a0);
        ringFoam(18 + 10 * ti, 0.3 + 0.05 * ti, 1.7, 0.56);
        scales(3 + ti);
        this.blood(x, y, a0, (0.5 + ti * 0.25) * sc);
        if (heavy && (ti >= 1 || kill)) this.wood(x, y, a0, (0.55 + ti * 0.3) * sc);
        if (q > 0) {
          for (let i = 0; i < n(1); i++) {
            this._smoke(x + (Math.random() - 0.5) * 8, y - 4, a0 + (Math.random() - 0.5) * 1.6,
              18 + Math.random() * 22, 0.4 + Math.random() * 0.3, 3.4 + Math.random() * 2.8, '#6a655c');
          }
        }
        break;
      }
    }
  }

  
  evolveSignature(kind, x, y, variant = 'base') {
    const p = evolveProfile(kind, variant);
    const fam = FAM[p.fam] || FAM.default;
    const branch = variant === 'branch';
    const col = (p && p.impact) || fam.water;
    this.splash(x, y, branch ? 1.8 : 1.5);
    this._ring(x, y, 10, branch ? 196 : 176, 0.62, R_WAVE, 2.6, 0.38, Math.random() * 9);
    this._ring(x, y, 22, branch ? 250 : 224, 0.86, R_FOAM, 2.0, 0.3, Math.random() * 9);
    const svx = x + 34, svy = y;
    this._hitStyle(p.style || 'cannon', svx, svy, -0.4, 2, 2.1, 1, false, true, false, fam, p);
    this._hitStyle(p.style || 'cannon', x - 30, y + 10, Math.PI * 0.7, 2, 1.8, 1, false, true, false, fam, p);
    
    const n = this.quality === 0 ? 8 : this._n(branch ? 22 : 18);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      this._drop(x + Math.cos(a) * 24, y + Math.sin(a) * 16, a, 140 + Math.random() * 150,
        0.38 + Math.random() * 0.32, 1.4 + Math.random() * 1.6, i % 4 === 0 ? ART.paperLight : (branch && i % 3 === 0 ? col : fam.water), 190, 1);
    }
    if (branch) {
      
      this._ring(x, y, 30, 300, 0.7, R_FOAM, 1.8, 0.28, Math.random() * 9);
      const m = this.quality === 0 ? 4 : this._n(8);
      for (let i = 0; i < m; i++) {
        const a = (i / m) * Math.PI * 2 + 0.35;
        this._drop(x + Math.cos(a) * 30, y + Math.sin(a) * 20, a, 180 + Math.random() * 120,
          0.34 + Math.random() * 0.26, 1.2 + Math.random() * 1.2, col, 200, 1);
      }
    }
  }

  
  levelUp(x, y, kind = null, color = ART.verdigLight) {
    const p = kind ? evolveProfile(kind) : null;
    const fam = (p && FAM[p.fam]) || FAM.default;
    const col = color || fam.water;
    this.splash(x, y, 0.85);
    this._ring(x, y, 8, 100, 0.5, R_FOAM, 2.4, 0.66, Math.random() * 9);
    this._ring(x, y, 6, 66, 0.58, R_WAVE, 1.8, 0.36, Math.random() * 9);
    const n = this.quality === 0 ? 6 : this._n(14);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.3;
      this._drop(x + Math.cos(a) * 12, y + Math.sin(a) * 8, a, 80 + Math.random() * 100,
        0.28 + Math.random() * 0.26, 1.3 + Math.random() * 1.6, i % 3 === 0 ? '#e8f6f4' : col, 150, 1);
    }
    if (p) {
      
      const svx = x + 18, svy = y;
      this._hitStyle(p.style || 'cannon', svx, svy, -Math.PI / 2, 1, 0.8, 1, false, true, false, fam, p);
    }
  }

  
  fire(x, y, angle, opts = {}) {
    const evo = !!opts.evo;
    const surge = !!opts.surge;
    const seed = Math.random() * 9;
    for (const side of [-1, 1]) {
      const a = angle + side * Math.PI / 2;
      const mx = x + Math.cos(a) * 34;
      const my = y + Math.sin(a) * 34;
      
      const n = this.quality === 0 ? 2 : this._n(evo ? 5 : 4);
      for (let i = 0; i < n; i++) {
        this._smoke(mx + Math.cos(a) * (2 + i * 3), my + Math.sin(a) * (2 + i * 3),
          a + (Math.random() - 0.5) * 0.9, 16 + Math.random() * 24,
          0.8 + Math.random() * 0.6, (5.0 + Math.random() * 4.5) * (evo ? 1.2 : 1) * (surge ? 1.15 : 1),
          i % 2 ? '#b8b2a4' : '#d0cab8');
      }
      
      this._ring(mx, my, 6, (evo ? 52 : 40) * (surge ? 1.25 : 1), 0.55, R_FOAM, surge ? 2.0 : 1.5, surge ? 0.55 : 0.4, seed + side);
      if (surge) this._ring(mx, my, 8, 28, 0.34, R_WAVE, 1.8, 0.32, seed + side + 3);
      
      const dn = this.quality === 0 ? 1 : this._n(surge ? 4 : 3);
      for (let i = 0; i < dn; i++) {
        this._drop(mx, my, a + (Math.random() - 0.5) * 1.5, 50 + Math.random() * 70,
          0.28 + Math.random() * 0.18, 1.0 + Math.random() * 0.9, surge ? ART.verdigLight : '#d8eeec');
      }
    }
    
    this._ring(x, y, 12, 58, 0.62, R_WAVE, 1.5, 0.26, seed);
    const back = angle + Math.PI;
    this._ring(x + Math.cos(back) * 26, y + Math.sin(back) * 26, 8, 48, 0.55, R_FOAM, 1.8, 0.42, seed);
    for (let i = 0; i < (this.quality === 0 ? 2 : this._n(4)); i++) {
      const a = back + (Math.random() - 0.5) * 1.6;
      this._foam(x + Math.cos(back) * (24 + Math.random() * 16), y + Math.sin(back) * (24 + Math.random() * 12),
        a, 20 + Math.random() * 30, 0.5 + Math.random() * 0.3, 1.4 + Math.random() * 2.4, ART.paper);
    }
  }

  miss(x, y) {
    this._ring(x, y, 3, 18, 0.28, R_FOAM, 1.2, 0.36, Math.random() * 9);
    this.splash(x, y, 0.5, -Math.PI / 2);
  }

  
  boom(x, y, scale = 1, src = 'mine') {
    const fam = FAM[src] || FAM.mine;
    const sc = Math.max(0.4, scale);
    this.splash(x, y, 1.25 * sc, null);
    this._ring(x, y, 6 * sc, 56 * sc, 0.5, R_FOAM, 1.8 * sc, 0.44, Math.random() * 9);
    this._ring(x, y, 12 * sc, 78 * sc, 0.7, R_WAVE, 1.5 * sc, 0.28, Math.random() * 9);
    
    const eWorld = 0.65 + Math.min(0.55, 0.22 * sc);
    if (src !== 'poison') this._pfx('explosion', x, y, { world: eWorld });
    if (src === 'boss' || sc >= 1.2) {
      this._pfx('smoke', x, y - 6, { world: 0.8 + Math.min(0.35, 0.12 * sc) });
    } else if (src === 'poison') {
      this._pfx('smoke', x, y - 6, {
        world: 0.75, life: 1.9,
        palette: ['#0a1410', '#16261c', '#22382a', '#34503a', '#4a6b4f', '#688b6a', '#93b090'],
      });
    }
    const bn = this.quality === 0 ? 4 : this._n(8 + Math.round(5 * sc));
    for (let i = 0; i < bn; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = Math.random() * 36 * sc;
      this._bubble(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.8,
        1.2 + Math.random() * 3.4 * sc, 0.6 + Math.random() * 0.8);
    }
    const cn = this.quality === 0 ? 2 : this._n(5 + Math.round(3 * sc));
    for (let i = 0; i < cn; i++) {
      const a = Math.random() * Math.PI * 2;
      this._chunk(x, y, a, (80 + Math.random() * 140) * sc, 0.35 + Math.random() * 0.3,
        (1.4 + Math.random() * 2.2) * sc, i % 2 ? fam.wood : fam.scale);
    }
    const smokeN = this.quality === 0 ? 2 : this._n(4 + Math.round(3 * sc));
    for (let i = 0; i < smokeN; i++) {
      const a = Math.random() * Math.PI * 2;
      this._smoke(x, y, a, (14 + Math.random() * 30) * sc, 0.6 + Math.random() * 0.45,
        (4 + Math.random() * 4) * sc, i % 2 ? '#4e4a44' : '#68635a');
    }
  }

  
  zap(x, y, src = 'electric') {
    const fam = FAM[src] || FAM.electric;
    this.splash(x, y, 0.8, null);
    this._ring(x, y, 3, 26, 0.3, R_FOAM, 1.2, 0.4, Math.random() * 9);
    this._pfx('hitSpark', x, y, { angle: Math.random() * Math.PI * 2, world: 0.8 });
    const n = this.quality === 0 ? 2 : this._n(4);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      this._drop(x, y, a, 120 + Math.random() * 160, 0.18 + Math.random() * 0.12,
        1.0 + Math.random() * 0.8, fam.water, 120);
    }
    for (let i = 0; i < (this.quality === 0 ? 1 : 2); i++) {
      const a = Math.random() * Math.PI * 2;
      this._scale(x, y, a, 90 + Math.random() * 100, 0.25, 1.6, fam.scale);
    }
  }

  
  pierce(x, y) {
    this.splash(x, y, 0.6, null);
    this.wood(x, y, Math.random() * Math.PI * 2, 0.5);
    this._pfx('hitSpark', x, y, { angle: Math.random() * Math.PI * 2, world: 0.75 });
    for (let i = 0; i < (this.quality === 0 ? 1 : 3); i++) {
      const a = (i / 3) * Math.PI * 2 + Math.random() * 0.6;
      this._chunk(x, y, a, 80 + Math.random() * 90, 0.24 + Math.random() * 0.14,
        1.1 + Math.random() * 0.9, '#7a5a30');
    }
  }

  
  dash(x, y, angle) {
    for (let i = 0; i < (this.quality === 0 ? 2 : this._n(5)); i++) {
      const d = 10 + i * 12;
      const px = x - Math.cos(angle) * d;
      const py = y - Math.sin(angle) * d;
      this._foam(px, py, angle + Math.PI + (Math.random() - 0.5) * 1.2,
        30 + Math.random() * 34, 0.35 + Math.random() * 0.22, 1.6 + Math.random() * 2.2, '#dcefec');
    }
    for (let i = 0; i < (this.quality === 0 ? 1 : this._n(3)); i++) {
      this._drop(x - Math.cos(angle) * 14, y - Math.sin(angle) * 14,
        angle + Math.PI + (Math.random() - 0.5) * 1.1, 70 + Math.random() * 60,
        0.28, 1.2, '#d8eeec');
    }
  }

  
  netSnag(x, y, evolved = false, count = 1) {
    const sc = 0.55 + Math.min(0.5, count * 0.07);
    this.splash(x, y, sc, null);
    this._ring(x, y, 4, 24 * sc, 0.28, R_FOAM, 1.4, 0.4, Math.random() * 9);
    this._pfx('hitSpark', x, y, { angle: Math.random() * Math.PI * 2, world: 0.6 });
    const n = this.quality === 0 ? 2 : this._n(5);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      this._drop(x, y, a, 70 + Math.random() * 90, 0.24 + Math.random() * 0.16,
        1.1 + Math.random() * 1.0, evolved ? '#ffe6b0' : '#d8eee8', 190, 1);
    }
    for (let i = 0; i < (this.quality === 0 ? 1 : 2); i++) {
      const a = Math.random() * Math.PI * 2;
      this._foam(x + Math.cos(a) * 8, y + Math.sin(a) * 6, a, 26 + Math.random() * 26,
        0.34 + Math.random() * 0.2, 1.4 + Math.random() * 1.6, '#dceee8');
    }
  }

  
  depthBoom(x, y, radius = 120, evolved = false) {
    const sc = Math.max(0.85, Math.min(1.6, radius / 130));
    this.splash(x, y, 1.8 * sc, null);
    this._ring(x, y, 12, radius * 0.86, 0.55, R_FOAM, 2.8, 0.5, Math.random() * 9);
    this._ring(x, y, 18, radius * 1.1, 0.78, R_WAVE, 2.2, 0.32, Math.random() * 9);
    this._pfx('explosion', x, y, { world: Math.min(2.2, 1.15 * sc) });
    this._pfx('smoke', x, y - 8, { world: 0.8 * sc });
    const dn = this.quality === 0 ? 6 : this._n(16);
    for (let i = 0; i < dn; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 0.95;
      this._drop(x + (Math.random() - 0.5) * radius * 0.35, y, a,
        220 + Math.random() * 260, 0.45 + Math.random() * 0.3,
        1.5 + Math.random() * 2.2, i % 3 === 0 ? ART.paperLight : (evolved ? '#fff0d0' : '#dff2f4'), 280, 1);
    }
    const bn = this.quality === 0 ? 4 : this._n(10);
    for (let i = 0; i < bn; i++) {
      const a = Math.random() * Math.PI * 2;
      this._bubble(x + Math.cos(a) * radius * 0.3, y + Math.sin(a) * radius * 0.2,
        1.4 + Math.random() * 3.4, 0.6 + Math.random() * 0.7);
    }
    for (let i = 0; i < (this.quality === 0 ? 2 : 4); i++) {
      const a = Math.random() * Math.PI * 2;
      this._chunk(x, y, a, 90 + Math.random() * 130, 0.35 + Math.random() * 0.25,
        1.4 + Math.random() * 2.0, i % 2 ? '#3e2c18' : '#c8dde2');
    }
  }

  
  oilSpray(x, y, angle = 0, range = 200, half = 0.6, evolved = false) {
    const seed = Math.random() * 9;
    const n = this.quality === 0 ? 4 : this._n(10);
    for (let i = 0; i < n; i++) {
      const a = angle + (Math.random() * 2 - 1) * half * 0.92;
      const d = 18 + Math.random() * range * 0.62;
      const px = x + Math.cos(a) * d, py = y + Math.sin(a) * d;
      this._oil(px, py, 3 + Math.random() * 5, 0.45 + Math.random() * 0.5);
      this._drop(px, py, a, 50 + Math.random() * 80, 0.24 + Math.random() * 0.2,
        1.3 + Math.random() * 1.5, i % 3 === 0 ? '#e0b46a' : '#4a3c22', 170, 1);
      if (i < (this.quality === 0 ? 2 : 5)) {
        this._mist(px, py, a, 24 + Math.random() * 30, 0.45 + Math.random() * 0.25,
          5 + Math.random() * 4, evolved ? '#6a5630' : '#53462c');
      }
    }
    const mx = x + Math.cos(angle) * 24, my = y + Math.sin(angle) * 24;
    this._ring(mx, my, 5, 28, 0.32, R_FOAM, 1.2, 0.32, seed);
  }

  
  cleaverSlash(x, y, angle = 0, range = 120, arc = 0.95, heavy = false, evolved = false, dash = false) {
    const col = evolved ? '#ffe2a8' : (heavy ? '#ffd98e' : '#e8f4ee');
    const n = this.quality === 0 ? 3 : this._n(heavy ? 10 : 5);
    for (let i = 0; i < n; i++) {
      const a = angle + (Math.random() * 2 - 1) * arc * 0.9;
      const d = 22 + Math.random() * range * 0.72;
      const px = x + Math.cos(a) * d, py = y + Math.sin(a) * d;
      this._drop(px, py, a, 70 + Math.random() * 120, 0.22 + Math.random() * 0.2,
        1.2 + Math.random() * 1.3, col, 140, 1);
      if (heavy && i < 4) this._foam(px, py, a, 26 + Math.random() * 24, 0.3 + Math.random() * 0.18,
        1.4 + Math.random() * 1.2, '#e8f0e4');
    }
    if (heavy) {
      this.splash(x + Math.cos(angle) * 18, y + Math.sin(angle) * 18, evolved ? 1.15 : 0.85, angle);
      this._ring(x, y, 6, range * (evolved ? 0.95 : 0.7), 0.38, R_WAVE, 2.0, 0.32, Math.random() * 9);
      this._pfx('hitSpark', x + Math.cos(angle) * 24, y + Math.sin(angle) * 24, { angle, world: evolved ? 1.4 : 1.0 });
    }
    if (dash) {
      this._ring(x, y, 4, range * 0.62, 0.28, R_FOAM, 1.4, 0.34, Math.random() * 9);
    }
  }

  tetherBind(x1, y1, x2, y2, evolved = false) {
    const dx = x2 - x1, dy = y2 - y1, d = Math.hypot(dx, dy) || 1;
    const n = this.quality === 0 ? 2 : this._n(5);
    for (let i = 0; i < n; i++) {
      const t = 0.2 + 0.6 * (i / Math.max(1, n));
      const px = x1 + dx * t + (Math.random() - 0.5) * 12;
      const py = y1 + dy * t + (Math.random() - 0.5) * 12;
      this._drop(px, py, Math.atan2(dy, dx), 60 + Math.random() * 70, 0.2 + Math.random() * 0.18,
        1.1 + Math.random() * 1.2, evolved ? '#ffe2a8' : '#d8ece4', 140, 1);
    }
    this._ring(x2, y2, 3, 26, 0.28, R_FOAM, 1.4, 0.42, Math.random() * 9);
    this._pfx('hitSpark', x2, y2, { angle: Math.atan2(dy, dx), world: 0.7 });
  }

  tetherSlam(x, y, evolved = false, dash = false) {
    this.splash(x, y, dash ? 0.9 : 0.6, null);
    this._ring(x, y, 4, evolved ? 40 : 30, 0.3, R_FOAM, 1.5, 0.44, Math.random() * 9);
    const n = this.quality === 0 ? 2 : this._n(4);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      this._foam(x + Math.cos(a) * 8, y + Math.sin(a) * 6, a, 26 + Math.random() * 24,
        0.28 + Math.random() * 0.16, 1.3 + Math.random() * 1.4, evolved ? '#ffe6b0' : '#dceee8');
    }
    this._pfx('hitSpark', x, y, { angle: Math.random() * 6.28, world: dash ? 1.0 : 0.7 });
  }

  ricochetThrow(x, y, tx, ty, evolved = false) {
    const a = Math.atan2(ty - y, tx - x);
    this._ring(x, y, 3, 20, 0.24, R_FOAM, 1.2, 0.34, Math.random() * 9);
    for (let i = 0; i < (this.quality === 0 ? 2 : this._n(4)); i++) {
      this._drop(x + Math.cos(a) * (8 + i * 7), y + Math.sin(a) * (8 + i * 7), a,
        90 + Math.random() * 90, 0.2 + Math.random() * 0.16, 1.1 + Math.random() * 1.1,
        evolved ? '#ffe2a8' : '#c8ece4', 30, 0);
    }
  }

  ricochetHit(x, y, evolved = false, bounce = 0) {
    this._ring(x, y, 2, 16 + bounce * 3, 0.24, R_FOAM, 1.3, 0.46, Math.random() * 9);
    const n = this.quality === 0 ? 2 : this._n(4);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      this._drop(x, y, a, 70 + Math.random() * 90, 0.22 + Math.random() * 0.16, 1.1 + Math.random() * 1.2,
        i % 2 ? '#d8f4ec' : ART.verdigLight, 50, 0);
    }
    this._pfx('hitSpark', x, y, { angle: Math.random() * 6.28, world: 0.55 });
  }

  markBurst(x, y, radius = 80, evolved = false) {
    const sc = Math.max(0.6, Math.min(1.6, radius / 84));
    this.splash(x, y, 0.9 * sc, null);
    this._ring(x, y, 6, radius, 0.42, R_FOAM, 2.0, 0.46, Math.random() * 9);
    this._ring(x, y, 10, radius * 1.15, 0.55, R_WAVE, 1.8, 0.28, Math.random() * 9);
    this._pfx('hitSpark', x, y, { angle: Math.random() * 6.28, world: 0.9 * sc });
    const n = this.quality === 0 ? 3 : this._n(7);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.4;
      this._drop(x + Math.cos(a) * 8, y + Math.sin(a) * 6, a, 110 + Math.random() * 130,
        0.28 + Math.random() * 0.22, 1.2 + Math.random() * 1.4, evolved ? '#ffe2a8' : '#d8f4ec', 120, 0);
      this._foam(x + Math.cos(a) * radius * 0.35, y + Math.sin(a) * radius * 0.28, a,
        26 + Math.random() * 22, 0.32 + Math.random() * 0.18, 1.3 + Math.random() * 1.3, '#dcece4');
    }
  }

  
  
  surgeStart(x, y, radius = 150) {
    const R = Math.max(60, radius || 150);
    const q = this.quality;
    this._ring(x, y, 16, R * 0.92, 0.55, R_WAVE, 2.8, 0.5, Math.random() * 9);
    if (q > 0) this._ring(x, y, 26, R * 1.16, 0.72, R_FOAM, 2.0, 0.38, Math.random() * 9);
    const n = q === 0 ? 4 : this._n(12);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.3;
      const d = R * (0.28 + Math.random() * 0.42);
      this._foam(x + Math.cos(a) * d, y + Math.sin(a) * d, a, 46 + Math.random() * 54,
        0.42 + Math.random() * 0.3, 1.6 + Math.random() * 2.4, i % 2 ? ART.paper : ART.verdigLight);
    }
    this._pfx('ripples', x, y, { world: 1.7, life: 1.3 });
  }

  shock(x, y, radius, col, life) {
    const R = Math.max(20, radius || 80);
    this._ring(x, y, R * 0.2, R, life || 0.5, R_WALL, 3.2, 0.55, Math.random() * 9);
    this._ring(x, y, R * 0.1, R * 1.12, (life || 0.5) * 1.3, R_FOAM, 1.6, 0.3, Math.random() * 9);
    this._pfx('ripples', x, y, {
      world: Math.max(0.9, Math.min(2.2, R / 70)),
      life: Math.max(0.9, (life || 0.5) + 0.6),
    });
  }

  
  flash() {}

  update(dt) {
    if (dt <= 0) return;
    if (dt > 0.05) dt = 0.05;
    this._frameKills = 0;
    let active = 0;
    for (const p of this.parts) {
      if (p.t <= 0) continue;
      p.t -= dt;
      if (p.t <= 0) { p.t = 0; continue; }
      active++;
      p.px = p.x; p.py = p.y;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const d = 1 - p.drag * dt;
      p.vx *= d > 0 ? d : 0;
      p.vy *= d > 0 ? d : 0;
      p.vy += p.grav * dt;
      if (p.rotv) p.rot += p.rotv * dt;
      if (p.kind === K_OIL) p.size += dt * 4;
    }
    let ringLive = 0;
    for (const r of this.rings) {
      if (r.t <= 0) continue;
      r.t -= dt;
      if (r.t < 0) r.t = 0;
      else ringLive++;
    }
    let ghostLive = 0;
    for (const g of this.ghosts) {
      if (g.t <= 0) continue;
      g.t -= dt;
      if (g.t <= 0) { g.t = 0; continue; }
      ghostLive++;
    }
    this.active = active;
    this._live = active;
    this._ringLive = ringLive;
    this._ghostLive = ghostLive;
    this._adaptBudget(active);
  }

  _adaptBudget(active) {
    if (!this.autoQuality) return;
    const now = nowMs();
    if (!this._lastTick) { this._lastTick = now; return; }
    const dt = now - this._lastTick;
    this._lastTick = now;
    if (dt <= 0 || dt > 200) return;
    this._emaMs += (dt - this._emaMs) * 0.1;
    if (active < 4) { this._slowMs = 0; this._fastMs = 0; return; }
    if (this._emaMs > 18.5) {
      this._fastMs = 0;
      this._slowMs += dt;
      if (this._slowMs >= 1200 && this.quality > 0) {
        this.setQuality(this.quality - 1);
        this.adapt.downgrades++;
        this._slowMs = 0;
      }
    } else if (this._emaMs < 16.2) {
      this._slowMs = 0;
      this._fastMs += dt;
      if (this._fastMs >= 4000 && this.quality < 2) {
        this.setQuality(this.quality + 1);
        this.adapt.upgrades++;
        this._fastMs = 0;
      }
    } else {
      this._slowMs = 0;
      this._fastMs = 0;
    }
  }

  render(ctx, cam) {
    if (this.active === 0 && this._ringLive === 0 && this._ghostLive === 0) return;
    const t0 = nowMs();
    const cx = cam.x, cy = cam.y;
    const vw = (cam.viewW || 1280) + 160;
    const vh = (cam.viewH || 800) + 160;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.globalCompositeOperation = 'source-over';

    
    for (const g of this.ghosts) {
      if (g.t <= 0) continue;
      const x = g.x - cx, y = g.y - cy;
      if (x < -90 || y < -90 || x > vw || y > vh) continue;
      const k = g.t / g.max;
      const sc = (g.scale || 1) * (1 + (1 - k) * 0.22);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(g.angle || 0);
      ctx.globalAlpha = k * (g.kind === 1 ? 0.34 : 0.5);
      ctx.strokeStyle = g.color;
      ctx.fillStyle = g.color;
      ctx.lineWidth = 1.6;
      if (g.kind === 1) {
        
        ctx.beginPath();
        ctx.ellipse(0, 0, 16 * sc, 8 * sc, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = k * 0.3;
        ctx.beginPath();
        ctx.moveTo(-12 * sc, 0); ctx.lineTo(12 * sc, 0);
        ctx.moveTo(0, -7 * sc); ctx.lineTo(0, 7 * sc);
        ctx.stroke();
      } else {
        
        ctx.beginPath();
        ctx.moveTo(20 * sc, 0);
        ctx.lineTo(-14 * sc, -9 * sc);
        ctx.lineTo(-6 * sc, 0);
        ctx.lineTo(-14 * sc, 9 * sc);
        ctx.closePath();
        ctx.stroke();
        ctx.globalAlpha = k * 0.18;
        ctx.fill();
      }
      ctx.restore();
    }

    
    for (const p of this.parts) {
      if (p.t <= 0) continue;
      const x = p.x - cx, y = p.y - cy;
      if (x < -90 || y < -90 || x > vw || y > vh) continue;
      const k = p.t / p.max;
      if (p.kind === K_OIL) {
        const grow = 1 + (1 - k) * 0.5;
        ctx.globalAlpha = k * 0.55;
        ctx.fillStyle = p.col;
        ctx.beginPath();
        ctx.ellipse(x, y, p.size * grow, p.size * grow * 0.55, p.rot, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = k * 0.16;
        ctx.strokeStyle = ART.slateLight;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(x, y, p.size * grow * 0.8, p.size * grow * 0.44, p.rot, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.kind === K_MIST) {
        const grow = 1 + (1 - k) * 1.8;
        ctx.fillStyle = p.col;
        ctx.globalAlpha = k * k * 0.24;
        ctx.beginPath();
        ctx.arc(x, y, p.size * grow, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = k * 0.13;
        ctx.beginPath();
        ctx.arc(x, y, p.size * grow * 1.7, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === K_SMOKE) {
        const grow = 1.9 - 0.8 * k;
        ctx.globalAlpha = k * 0.24;
        ctx.fillStyle = p.col;
        ctx.beginPath();
        ctx.arc(x, y, p.size * grow, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = k * 0.12;
        ctx.beginPath();
        ctx.arc(x + p.size * 0.5, y - p.size * 0.3, p.size * grow * 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    
    for (const r of this.rings) {
      if (r.t <= 0) continue;
      const x = r.x - cx, y = r.y - cy;
      if (x < -160 || y < -160 || x > vw + 160 || y > vh + 160) continue;
      const k = 1 - r.t / r.max;
      const e = 1 - (1 - k) * (1 - k);
      const rad = r.r0 + (r.r1 - r.r0) * e;
      if (rad <= 0.5) continue;
      const yk = r.yk;
      const fade = r.a * (1 - k);
      if (r.kind === R_WAVE) {
        
        ctx.globalAlpha = fade * 0.55;
        ctx.strokeStyle = 'rgba(6,24,28,1)';
        ctx.lineWidth = Math.max(2.0, 2.4 * (0.6 + 0.4 * (1 - k)));
        ctx.beginPath();
        ctx.ellipse(x, y, rad * 1.04, rad * 1.04 * yk, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = fade * 0.5;
        ctx.strokeStyle = ART.paper;
        ctx.lineWidth = Math.max(1.4, 1.8 * (0.6 + 0.4 * (1 - k)));
        ctx.beginPath();
        ctx.ellipse(x, y, rad, rad * yk, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (r.kind === R_WALL) {
        
        ctx.globalAlpha = fade * 0.5;
        ctx.strokeStyle = 'rgba(4,18,22,1)';
        ctx.lineWidth = Math.max(3.2, 3.2 * (0.5 + 0.5 * (1 - k)));
        ctx.beginPath();
        ctx.ellipse(x, y, rad * 1.03, rad * 1.03 * yk, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = fade * 0.45;
        ctx.strokeStyle = ART.verdigLight;
        ctx.lineWidth = Math.max(2.4, 2.4 * (0.6 + 0.4 * (1 - k)));
        ctx.beginPath();
        ctx.ellipse(x, y, rad, rad * yk, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = fade * 0.88;
        ctx.strokeStyle = ART.paperLight;
        ctx.setLineDash([rad * 0.16, rad * 0.09]);
        ctx.lineDashOffset = r.seed * 8 - k * 30;
        ctx.lineWidth = Math.max(1.6, 1.6 * (0.6 + 0.4 * (1 - k)));
        ctx.beginPath();
        ctx.ellipse(x, y, rad, rad * yk, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        
        const bn = this.quality === 0 ? 8 : 20;
        for (let i = 0; i < bn; i++) {
          const a = (i / bn) * Math.PI * 2 + r.seed * 0.4;
          const lift = (0.5 + 0.5 * Math.sin(i * 2.1 + r.seed)) * (1 - k);
          const fx = x + Math.cos(a) * rad;
          const fy = y + Math.sin(a) * rad * yk;
          ctx.globalAlpha = fade * (0.48 + 0.32 * (1 - k));
          ctx.fillStyle = ART.paper;
          ctx.beginPath();
          ctx.ellipse(fx, fy - lift * 7, 2.6 + lift * 3.8, 1.7 + lift * 2.8, a, 0, Math.PI * 2);
          ctx.fill();
          if (i % 2 === 0) {
            ctx.globalAlpha = fade * 0.32 * (1 - k);
            ctx.strokeStyle = ART.paper;
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.moveTo(x + Math.cos(a) * rad * 0.94, y + Math.sin(a) * rad * 0.94 * yk);
            ctx.lineTo(fx + Math.cos(a) * lift * 12, fy + Math.sin(a) * rad * 0.06 - lift * 6);
            ctx.stroke();
          }
        }
      } else {
        
        ctx.globalAlpha = fade * 0.68;
        ctx.strokeStyle = ART.paper;
        ctx.setLineDash([rad * 0.28, rad * 0.18]);
        ctx.lineDashOffset = r.seed * 6 - k * 24;
        ctx.lineWidth = Math.max(1.2, 1.6 * (0.6 + 0.4 * (1 - k)));
        ctx.beginPath();
        ctx.ellipse(x, y, rad, rad * yk, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = fade * 0.28;
        ctx.lineWidth = Math.max(0.6, r.w * 0.6);
        ctx.beginPath();
        ctx.ellipse(x, y, rad * 0.9, rad * 0.9 * yk, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    
    for (const p of this.parts) {
      if (p.t <= 0) continue;
      const x = p.x - cx, y = p.y - cy;
      if (x < -70 || y < -70 || x > vw || y > vh) continue;
      const k = p.t / p.max;
      if (p.kind === K_SMOKE || p.kind === K_MIST || p.kind === K_OIL) continue;
      if (p.kind === K_DROP) {
        
        const rr = Math.min(2.0, p.size * 0.45 + 0.25);
        ctx.globalAlpha = Math.min(1, k * 2.1) * 0.38;
        ctx.fillStyle = p.col;
        ctx.beginPath();
        ctx.arc(x, y, rr, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === K_FOAM) {
        const grow = 1 + (1 - k) * 0.9;
        ctx.globalAlpha = k * 0.62;
        ctx.fillStyle = p.col;
        ctx.beginPath();
        ctx.ellipse(x, y, p.size * grow, p.size * grow * 0.62, p.rot, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = k * 0.34;
        ctx.beginPath();
        ctx.arc(x - p.size * 0.5, y - p.size * 0.25, p.size * 0.55 * grow, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === K_WOOD || p.kind === K_HULL) {
        const age = 1 - k;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(p.rot);
        if (p.kind === K_HULL) {
          ctx.scale(1 - age * 0.34, 1 - age * 0.34);
          ctx.globalAlpha = Math.min(1, k * 1.3);
          ctx.fillStyle = p.col;
          ctx.beginPath();
          ctx.moveTo(-p.size * 0.52, -p.size2 * 0.12);
          ctx.lineTo(p.size * 0.36, -p.size2 * 0.48);
          ctx.lineTo(p.size * 0.52, 0);
          ctx.lineTo(p.size * 0.30, p.size2 * 0.50);
          ctx.lineTo(-p.size * 0.46, p.size2 * 0.42);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = 'rgba(8,5,3,0.8)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(-p.size * 0.06, -p.size2 * 0.1);
          ctx.lineTo(-p.size * 0.20, -p.size2 * 1.0);
          ctx.stroke();
        } else {
          ctx.globalAlpha = Math.min(1, k * 1.6);
          ctx.fillStyle = p.col;
          ctx.fillRect(-p.size * 0.5, -p.size2 * 0.5, p.size, p.size2);
          ctx.globalAlpha = Math.min(1, k) * 0.5;
          ctx.strokeStyle = 'rgba(18,10,4,0.7)';
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.moveTo(-p.size * 0.4, 0);
          ctx.lineTo(p.size * 0.4, 0);
          ctx.stroke();
        }
        ctx.restore();
      } else if (p.kind === K_CHUNK) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = Math.min(1, k * 1.7);
        ctx.fillStyle = p.col;
        ctx.beginPath();
        ctx.moveTo(-p.size, -p.size2 * 0.5);
        ctx.lineTo(p.size * 0.7, -p.size2 * 0.8);
        ctx.lineTo(p.size, p.size2 * 0.4);
        ctx.lineTo(-p.size * 0.4, p.size2 * 0.7);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else if (p.kind === K_SCALE) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = Math.min(1, k * 1.7);
        ctx.fillStyle = p.col;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size, p.size2, 0, 0, Math.PI);
        ctx.quadraticCurveTo(0, -p.size2 * 0.25, -p.size, 0);
        ctx.closePath();
        ctx.fill();
        ctx.globalAlpha = Math.min(1, k) * 0.4;
        ctx.strokeStyle = ART.slateLight;
        ctx.lineWidth = 0.6;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size * 0.7, p.size2 * 0.7, 0, 0, Math.PI);
        ctx.stroke();
        ctx.restore();
      } else if (p.kind === K_BUBBLE) {
        const rr = p.size * (1 + (1 - k) * 0.55);
        ctx.globalAlpha = k * 0.72;
        ctx.strokeStyle = p.col;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(x, y, rr, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = k * 0.45;
        ctx.fillStyle = ART.paperLight;
        ctx.beginPath();
        ctx.arc(x - rr * 0.32, y - rr * 0.32, rr * 0.24, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    ctx.restore();
    this.lastRenderMs = nowMs() - t0;
  }

  
  renderScreen() {}
}
