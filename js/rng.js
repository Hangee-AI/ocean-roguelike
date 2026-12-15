// 种子随机：一个种子驱动全部生成（设计文档 §7.1）
// mulberry32 + 字符串种子 hash，PvP/竞速同种子=同图

export function hashSeed(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return h >>> 0;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 可 Fork 的随机流：不同系统用不同流，避免消耗顺序耦合
export class Rng {
  constructor(seedText) {
    this.seedText = String(seedText);
    this.streams = new Map();
  }
  stream(name) {
    if (!this.streams.has(name)) {
      this.streams.set(name, mulberry32(hashSeed(this.seedText + '::' + name)));
    }
    return this.streams.get(name);
  }
  range(name, min, max) {
    return min + (max - min) * this.stream(name)();
  }
  int(name, min, max) {
    return Math.floor(this.range(name, min, max + 1));
  }
  pick(name, arr) {
    return arr[Math.floor(this.stream(name)() * arr.length)];
  }
}

// 局内逻辑随机流：与表现层 Math.random 解耦，保证同种子可复现（¥8.4 测量口径）
let _logicStream = mulberry32(0x9e3779b9);
export function setLogicRand(fn) { _logicStream = fn; }
export function lrand() { return _logicStream(); }

// 轻量值噪声（圈边界噪声变形用，确定性）
export function valueNoise1D(x, seed) {
  const i = Math.floor(x);
  const f = x - i;
  const h = (n) => {
    let v = Math.imul(n ^ seed, 374761393);
    v = Math.imul(v ^ (v >>> 13), 1274126177);
    return (((v ^ (v >>> 16)) >>> 0) % 10000) / 10000;
  };
  const u = f * f * (3 - 2 * f);
  return h(i) * (1 - u) + h(i + 1) * u;
}
