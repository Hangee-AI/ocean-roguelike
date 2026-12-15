// 调度层（§4）：压力曲线 + 经验等级
// 肉鸽的心脏在这里：改表=改节奏，逻辑里不出现具体数字
import { CONFIG } from './config.js';
import { FEEL } from './content.js';

export function phaseAt(t) {
  const list = CONFIG.pressure;
  let p = list[0];
  for (const q of list) {
    if (t >= q.t) p = q;
  }
  return p;
}

export class Director {
  constructor() {
    this.reset();
  }

  reset() {
    this.time = 0;
    this.xp = 0;
    this.level = 1;
    this.nextXp = this.xpFor(1);
    this.totalKills = 0;
  }

  // 前期升级更快：Lv1~Lv6 用 FEEL 表（1→2 只需 15 经验），Lv7 起回到原增长曲线。
  // 4→6 级略抬后 6→7 回落，整体经验量与原来接近，首次进化仍卡在 ~1:30。
  xpFor(level) {
    const g = CONFIG.progression;
    const t = FEEL.growth.xpTable;
    if (level - 1 < t.length) return t[level - 1];
    return Math.round(t[t.length - 1] * Math.pow(g.xpGrowth, level - t.length));
  }

  update(dt) {
    this.time += dt;
  }

  get phase() {
    return phaseAt(this.time);
  }

  // 返回本次连升的级数
  addXp(n) {
    const g = CONFIG.progression;
    this.xp += n;
    let ups = 0;
    while (this.xp >= this.nextXp && this.level < g.maxLevel) {
      this.xp -= this.nextXp;
      this.level++;
      this.nextXp = this.xpFor(this.level);
      ups++;
    }
    if (this.level >= g.maxLevel) this.xp = Math.min(this.xp, this.nextXp);
    return ups;
  }
}
