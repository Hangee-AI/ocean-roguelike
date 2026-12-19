// HUD 与反馈层（§5.4：击杀数字分层、暗角、胶片颗粒——暗黑质感）
// 原则：震屏只给进化武器和精英死亡——原型A无精英无进化，不震屏
import { CONFIG } from './config.js';
import { FEEL } from './content.js';
import { theme, themeRadius } from './theme.js';
import { controlLayout } from './actions.js';
import { E1 } from './ui.js';
import { COLOR as C, FONT, alpha as tokAlpha } from './design/tokens.js';
import { Bar as GaugeBar, InkCard, cutPath as inkCut, brassNail, brassTicks } from './design/components.js';
import { drawIcon as drawSvgIcon, hasSvgIcon } from './design/icons.js';
import { hitProfile } from './feedback.js';
import { p18BadgeActive, isP18NewEvolution } from './codexdata.js';

// 主题色：按当前主题实时解析（设置里切主题后无需重建页面）
const T = new Proxy({}, { get: (_, key) => theme()[key] });

// 局内水面已换成亮薄荷绿：HUD 不能再用暗底浅灰字。
// 这里统一用「深墨字 + 浅色描边」或「深色底衬 + 亮字」两种方式压住亮水，
// 只影响屏幕层 HUD，不改水面配色、不改玩法数值。
const HUD_BRIGHT = {
  ink: C.bone,           // 主文字：骨白
  inkSoft: C.boneDim,    // 次级文字
  accent: C.brassHi,     // 黄铜高光
  danger: C.cinnabar,    // 危险朱砂
  safe: C.brass,         // 安全 / 就绪
  halo: tokAlpha(C.inkWash, 0.88), // 深墨描边，压亮水面与浪花
  panel: C.ink2,
  panelSoft: tokAlpha(C.ink2, 0.78),
};



// 小号 UI 文字吸附整像素：坐标带 .5/.56 小数时，12px 级非加粗文字会被抗锯齿
// 拆成两层错位边缘（实机看像重影）。这里统一在绘制时取整，不改布局与字号。
function _snapText(ctx, text, x, y, maxW) {
  const sx = Math.round(x);
  const sy = Math.round(y);
  if (maxW === undefined) ctx.fillText(text, sx, sy);
  else ctx.fillText(text, sx, sy, maxW);
}

// P19-08 状态视觉语言：图标形状 + 文字 + 边框纹样三重冗余，不靠颜色单一维度。
// 每枚徽章固定「形状（图标）/ 线型（边框）/ 文字（名称+剩余秒）」三种线索。
const STATUS_STYLE = {
  slow:   { color: C.waveHi, border: 'dash',  tag: '减速' },
  poison: { color: C.brassHi, border: 'dot',   tag: '中毒' },
  immune: { color: C.bone, border: 'double', tag: '护免' },
  shield: { color: C.brass, border: 'solid', tag: '护盾' },
  lowhp:  { color: C.cinnabarHi, border: 'hatch', tag: '低血' },
};

// 状态徽章文字宽度估算（不依赖 ctx，保证绘制与避让/重叠检测用同一份几何）
function _statusTextW(text, size = 10) {
  let w = 0;
  for (const ch of Array.from(String(text))) {
    const c = ch.codePointAt(0);
    if (c >= 0x2e80) w += size * 1.04;
    else if (ch === ' ') w += size * 0.32;
    else if (/[0-9]/.test(ch)) w += size * 0.62;
    else w += size * 0.60;
  }
  return w;
}

// 把矩形/OBB/圆统一成 SAT 可测的形状，供飘字避让与重叠统计共用
function _rectObb(r) {
  return { type: 'obb', cx: r.x + r.w / 2, cy: r.y + r.h / 2, ux: 1, uy: 0, hl: r.w / 2, hw: r.h / 2, tag: r.tag };
}
function _shapeObb(s) {
  if (!s) return null;
  if (s.type === 'obb') return s;
  if (s.type === 'rect' || (s.w !== undefined && s.h !== undefined)) return _rectObb(s);
  return null;
}
function _obbCorners(o) {
  const nx = -o.uy, ny = o.ux;
  const ax = o.ux * o.hl, ay = o.uy * o.hl;
  const bx = nx * o.hw, by = ny * o.hw;
  return [
    [o.cx - ax - bx, o.cy - ay - by],
    [o.cx + ax - bx, o.cy + ay - by],
    [o.cx + ax + bx, o.cy + ay + by],
    [o.cx - ax + bx, o.cy - ay + by],
  ];
}
// 两个 OBB 的 SAT 交叠：返回最小分离向量（把 a 推离 b 所需位移）
// 注意：a 完全落在 b 内时，按“到 b 最近边”算位移，不能只按自身宽度推（会一直卡在 b 里）。
function _overlapObb(a, b) {
  const ca = _obbCorners(a), cb = _obbCorners(b);
  const axes = [[a.ux, a.uy], [-a.uy, a.ux], [b.ux, b.uy], [-b.uy, b.ux]];
  let best = null;
  for (const [ax, ay] of axes) {
    let minA = Infinity, maxA = -Infinity, minB = Infinity, maxB = -Infinity;
    for (const p of ca) { const v = p[0] * ax + p[1] * ay; if (v < minA) minA = v; if (v > maxA) maxA = v; }
    for (const p of cb) { const v = p[0] * ax + p[1] * ay; if (v < minB) minB = v; if (v > maxB) maxB = v; }
    if (maxA <= minB || maxB <= minA) return null;
    const centerA = (minA + maxA) / 2, centerB = (minB + maxB) / 2;
    // 把 a 的最近边移到 b 的对应边之外
    const shift = centerA >= centerB ? (maxB - minA) : -(maxA - minB);
    const depth = Math.abs(shift);
    if (!best || depth < Math.abs(best.depth)) {
      best = { dx: ax * shift, dy: ay * shift, depth: shift };
    }
  }
  return best;
}
function _overlapCircleObb(c, o) {
  const nx = -o.uy, ny = o.ux;
  const dx = c.x - o.cx, dy = c.y - o.cy;
  const lx = dx * o.ux + dy * o.uy;
  const ly = dx * nx + dy * ny;
  const qx = Math.max(-o.hl, Math.min(o.hl, lx));
  const qy = Math.max(-o.hw, Math.min(o.hw, ly));
  let ox = lx - qx, oy = ly - qy;
  let dist = Math.hypot(ox, oy);
  if (dist >= c.r) return null;
  if (dist > 1e-6) {
    // 圆心在盒外：把圆沿最近点法线推出
    const k = (c.r - dist);
    const ux = ox / dist, uy = oy / dist;
    const wx = ux * o.ux + uy * nx;
    const wy = ux * o.uy + uy * ny;
    return { dx: -wx * k, dy: -wy * k };
  }
  // 圆心在盒内：从最近的面推出
  const px = o.hl - Math.abs(lx), py = o.hw - Math.abs(ly);
  if (px < py) {
    const s = lx >= 0 ? 1 : -1;
    const k = px + c.r;
    return { dx: -s * o.ux * k, dy: -s * o.uy * k };
  }
  const s = ly >= 0 ? 1 : -1;
  const k = py + c.r;
  return { dx: s * nx * k, dy: s * ny * k };
}
function _overlapCircleCircle(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const need = a.r + b.r;
  if (d >= need) return null;
  if (d < 1e-6) return { dx: need, dy: 0 };
  const k = need - d;
  return { dx: (dx / d) * k, dy: (dy / d) * k };
}
function _shapesOverlap(a, b) {
  if (a.type === 'circle' && b.type === 'circle') return !!_overlapCircleCircle(a, b);
  if (a.type === 'circle') return !!_overlapCircleObb(a, _shapeObb(b));
  if (b.type === 'circle') return !!_overlapCircleObb(b, _shapeObb(a));
  return !!_overlapObb(_shapeObb(a), _shapeObb(b));
}
// 把矩形（飘字）推出障碍形状；返回位移后矩形
function _pushRectOutOfShapes(rect, shapes) {
  let r = { x: rect.x, y: rect.y, w: rect.w, h: rect.h };
  for (let pass = 0; pass < 5; pass++) {
    let moved = false;
    const ob = _shapeObb(r);
    for (const s of shapes) {
      if (s.type === 'circle') {
        // 圆障碍：按包围圆把矩形整体推出圆（矩形完全落在圆内也能一次脱出）
        const rHalf = Math.hypot(ob.hl, ob.hw);
        let dx = ob.cx - s.x, dy = ob.cy - s.y;
        const d = Math.hypot(dx, dy);
        const need = s.r + rHalf;
        if (d < need) {
          if (d < 1e-6) { dx = 1; dy = 0; }
          const dd = d < 1e-6 ? 1 : d;
          const k = need - d;
          r.x += (dx / dd) * k;
          r.y += (dy / dd) * k;
          ob.cx += (dx / dd) * k;
          ob.cy += (dy / dd) * k;
          moved = true;
        }
      } else {
        const mtv = _overlapObb(ob, _shapeObb(s));
        if (mtv) {
          r.x += mtv.dx;
          r.y += mtv.dy;
          ob.cx += mtv.dx;
          ob.cy += mtv.dy;
          moved = true;
        }
      }
    }
    if (!moved) break;
  }
  return r;
}


// 主动大招「风暴之眼」：对应《发售路线图》§0「升级/技能」行的主动技能（大招）与冷却 UI。
// 文档未给具体数值，按既有风格推定：30 秒冷却、贴身清场、短暂无敌，作为每 10 秒一个爽点里的
// 保底爆发（《发售路线图》§2 节奏）。数值只在此处定义，game.js 直接引用，避免两处漂移。
export const ULTIMATE = {
  name: '风暴之眼',
  maxCd: 30,
  radius: 430,
  damage: 120,
  bossDamage: 90,
  knock: 46,
  invincible: 1.2,
  slowmo: 0.14,
  shake: 12,
};

// 进化形态名与配色（与 game.js 的 evolve 事件 kind 对齐；P19-10 已移除 5 条退役进化）
const EVO_INFO = {
  broadside: { name: '连环炮阵', color: C.bone },
  lightning: { name: '风暴之心', color: C.brassHi },
  whirlpool: { name: '深渊潮汐', color: C.brassHi },
  frost: { name: '深渊寒潮', color: C.brassHi },
  tentacle: { name: '深渊触须', color: C.brassHi },
  mine: { name: '深渊雷区', color: C.brassHi },
  beacon: { name: '焚天灯塔', color: C.bone },
  ballista: { name: '猎首重弩', color: C.bone },
  whalesong: { name: '引潮鲸歌', color: C.bone },
  trawl: { name: '深渊拖网', color: C.brassHi },
  depthcharge: { name: '连环震爆', color: C.bone },
  whaleoil: { name: '燃海鲸油', color: C.brassHi },
};

// P18-A4 分支进化形态名与配色（与主进化同门槛二选一，演出/就绪横幅按所选形态显示）
const EVO_BRANCH_INFO = {
  mine: { name: '迎潮猎雷', color: C.waveHi },
};

// P19-04 进化演出副标题：一句话点明这次「看见自己变了」的形变，而不是冷冰冰的换数值
// P19-10：移除 5 条退役进化（深渊诱灯/鲸群/破城冲角/鲸骨巨弩/深渊鲸歌）后，只保留在用形态
const EVO_MORPH = {
  broadside: '舷炮展开 · 铜甲炮廊',
  lightning: '桅顶双叉 · 常驻电弧',
  whirlpool: '旋螺绕船 · 四臂深涡',
  frost: '霜甲覆舷 · 八棱寒潮',
  tentacle: '两舷盘触 · 深渊眼纹',
  mine: '双联链雷 · 八刺雷体',
  beacon: '船首双塔 · 双灯同照',
  ballista: '独矢重弩 · 猎首钉身',
  whalesong: '双角聚潮 · 内吸声环',
  trawl: '双绞金网 · 停船不瘪',
  depthcharge: '四筒抛架 · 连环震爆',
  whaleoil: '双罐双管 · 双扇燃海',
};
const EVO_MORPH_BRANCH = {
  mine: '船头抛雷 · 青蓝猎环',
  ballista: '独矢重弩 · 猎首钉身',
  whalesong: '双角聚潮 · 内吸声环',
};

// 构筑条顺序与缩写（与 config.weapons / levelup 的 15 武器 + 11 被动一致）
const BUILD_STRIP = [
  ['broadside', '炮'], ['sail', '帆'], ['lightning', '雷'],
  ['lantern', '灯'], ['dolphin', '豚'], ['whirlpool', '涡'],
  ['charge', '冲'], ['frost', '霜'], ['tentacle', '须'], ['mine', '炸'],
  ['beacon', '塔'], ['ballista', '弩'], ['whalesong', '歌'],
  ['trawl', '拖'], ['depthcharge', '弹'], ['whaleoil', '油'],
  ['compass', '罗'], ['ram', '角'],
  ['net', '网'], ['school', '群'], ['tide', '潮'], ['keel', '骨'],
  ['loader', '填'], ['ember', '烬'], ['undertow', '流'], ['barnacle', '藤'],
];
const EVO_STATES = ['cannon', 'lightning', 'whirlpool', 'frost', 'tentacle', 'mine', 'beacon',
  'ballista', 'whalesong', 'trawl', 'depthcharge', 'whaleoil'];

// 进化配套被动（与 levelup.js 的 EVO_CHAIN 对齐，只取判定所需字段）：
// 用于局内「进化就绪」提示，形态名复用 EVO_INFO。
const EVO_PARTNER = {
  broadside: 'sail', lightning: 'compass', whirlpool: 'tide',
  frost: 'tide', tentacle: 'school', mine: 'tide',
  beacon: 'compass', ballista: 'keel', whalesong: 'school',
  trawl: 'tide', depthcharge: 'keel', whaleoil: 'net',
};

// 战斗中心可读性（纯表现层，不改任何平衡数值）：
// 高密度命中时，同类飘字在短窗口内合并成一个累计数字；称号类文字只闪一次并收进击杀流。
const CENTER_FEEDBACK = {
  maxFloaters: 24,
  maxHitFloaters: 12,
  maxImpacts: 8,
  hitMergeDist: 44,      // 同一武器近邻目标合并半径（减少数字叠字）
  hitMergeWindow: 0.4,   // 短窗口，超过就重新起一条
  scoreMergeDist: 90,    // 近距离多杀合并（+1×5）
  scoreMergeWindow: 0.6,
  shipMergeDist: 48,
  shipMergeWindow: 0.8,
  titleLife: 0.55,       // 称号只在中心短闪
  titleCd: 0.9,          // 同名称号去重
  shipClearR: 54,        // 船体轮廓净空：飘字不许压船
};

export class Hud {
  constructor(settings = null) {
    this.settings = settings; // 玩家设置：色盲配色 / 文字大小 / 战斗反馈（可为空）
    this.effectsLevel = 'high'; // 由 Game 注入：low/mid/high（低特效档减飘字/冲击上限）
    this.floaters = []; // 击杀飘字
    this._floaterPool = []; // 飘字对象池（高频命中时避免每秒新建数百对象）
    this._maxFloaters = CENTER_FEEDBACK.maxFloaters; // 飘字上限：超出复用最旧一条，密集怪海也不无限增长
    this.impacts = [];  // 命中冲击火花（中/重档）
    this.score = 0;
    this.time = 0;
    this.fps = 0;
    this._fpsAcc = 0;
    this._fpsN = 0;
    this._minimapBase = null; // 小地图静态层（圈+礁石+宝箱+道具），预渲染一次
    this._minimapCache = {};  // 潮汐前/后两版静态层（沉没礁石从地图上消失）
    this.banner = null;       // 地图事件横幅（潮汐/漩涡/风暴）
    this._bannerQ = [];       // 被高优先级提示顶掉的横幅排队，当前横幅播完后按顺序补播
    this.intro = null;        // 开局海图引入（海域名 + 一句氛围文案，不打断操作）
    this.hideBanner = false;  // 升级三选一打开时隐藏横幅，避免与卡片标题叠字
    this.modalCompact = false; // P20-04 三选/契约模态：只保留核心战斗状态条，避免被卡片遮挡
    this.evo = null;          // 进化全屏演出（《发售路线图》§0 升级/技能：进化演出）
    this.bossIntro = null;    // Boss 上涌 / 暴怒演出（深海威胁的压迫感）
    this.bossKillCue = null;  // P19-07 击杀高潮卡（五海域各自收束文案，≤0.75s，不挡撤离倒计时）
    this.eliteMarks = [];     // 精英入场标记（世界坐标涟漪 + 词缀名）
    this.castFx = 0;          // 大招施放的全屏闪光余量
    this.skillPulse = 0;      // 大招按钮就绪呼吸相位
    this.skillDeny = [0, 0];  // 冷却中点击大招的红圈回执（按玩家）
    this.combo = 0;           // 连杀计数（FEEL.combo.window 内连续击杀累积）
    this.comboT = 0;
    this.comboPop = 0;        // 连杀徽章弹跳余量
    this.comboBest = 0;
    this.comboTier = 0;       // 本段连杀已达到的档位（10/25/50）
    this.comboTierFx = 0;     // 档位提示弹跳余量
    this.comboFlash = 0;      // 跨档瞬间的大字提示余量（只闪一次，不常驻中心）
    this.comboFlashLabel = ''; // 跨档提示文字
    // P21-08 潮涌：HUD 计量 / 状态闪 / 屏幕边缘反馈
    this.surgeFlash = 0;
    this.surgeEdge = 0;
    this._surgeScreen = null;
    this._bossLagK = 1;
    this._statusTitleAt = new Map(); // 称号类飘字去重（同名短时间内只闪一次）
    this.xpGain = 0;          // 经验拾取累计（显示在经验条旁，不占战斗中心）
    this.xpGainT = 0;
    this.streakEnd = null;    // 连杀结束结算（{ n, best, t, dur }）
    this.streakEndCount = 0;  // 本局连杀段数（≥5）
    this.feed = [];           // 击杀流：最近的击杀文本
    this.executeFx = 0;       // BOSS 处决演出余量（0.9s）
    this.hurtFx = 0;          // 受击红光余量（船体被命中时的短促边缘反馈）
    this.clearFx = 0;         // 清屏暗角余量（§5.4：瞬间清场时 0.2s 暗角对比）
    this._burstN = 0;         // 短窗口内击杀计数，用于识别“清屏瞬间”
    this._burstT = 0;
    this._clearCd = 0;
    this._evoDone = new Set();   // 本局已完成演出的进化（playerId:形态名）
    this._evoHinted = new Set(); // 本局已提示过“就绪”的进化（与完成分开，避免横幅后高亮消失）
    this.anomaly = null;         // P19-06 本局潮汐异象：图标/一句话/高亮（由 anomalies.js 注入）
  }

  _scale() {
    // 文字缩放由 ui.js 的全局 font 包装统一处理，这里不再重复乘一次
    return 1;
  }

  _col(key, fallback) {
    if (!this.settings) return fallback;
    const p = this.settings.palette();
    return (p && p[key]) || fallback;
  }

  _clip(ctx, text, maxW) {
    if (ctx.measureText(text).width <= maxW) return text;
    let t = text;
    while (t.length > 1 && ctx.measureText(t + '…').width > maxW) t = t.slice(0, -1);
    return t + '…';
  }

  // 按像素宽度折行（最多 maxLines 行，最后一行超出用省略号），避免横幅横向溢出
  _wrapLines(ctx, text, maxW, maxLines = 2) {
    const chars = Array.from(text);
    const lines = [];
    let line = '';
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i];
      if (line && ctx.measureText(line + ch).width > maxW) {
        lines.push(line);
        line = ch;
        if (lines.length === maxLines - 1) {
          let rest = chars.slice(i).join('');
          while (rest.length > 1 && ctx.measureText(rest + '…').width > maxW) rest = rest.slice(0, -1);
          lines.push(rest + '…');
          return lines;
        }
      } else {
        line += ch;
      }
    }
    if (line) lines.push(line);
    return lines;
  }

  // 亮水文字：先铺浅色描边再填深墨字，白浪花/深阴影上都能读
  _readable(ctx, text, x, y, color = HUD_BRIGHT.ink, maxW) {
    const sx = Math.round(x);
    const sy = Math.round(y);
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.strokeStyle = HUD_BRIGHT.halo;
    ctx.lineWidth = 2.8;
    if (maxW === undefined) ctx.strokeText(text, sx, sy);
    else ctx.strokeText(text, sx, sy, maxW);
    ctx.fillStyle = color;
    if (maxW === undefined) ctx.fillText(text, sx, sy);
    else ctx.fillText(text, sx, sy, maxW);
    ctx.restore();
  }

  // 局内 HUD 底板：钉在甲板上的「墨海手记」黄铜刻度牌。
  // 黑矩形退场：切角 + 黄铜双线铜框 + 四角铜码 + 底缘刻度 + 铆钉，深浅两层墨而非纯黑。
  _plate(ctx, x, y, w, h, alpha = 0.86, r = 9) {
    const cut = Math.min(8, Math.max(3, Math.min(w, h) * 0.32));
    ctx.save();
    // 牌底投影：只压 2px，不做大黑框
    inkCut(ctx, { x, y: y + 2, w, h }, cut);
    ctx.fillStyle = tokAlpha(C.shadow, 0.34);
    ctx.fill();
    // 墨底：上潮下墨的极轻渐变（不是纯黑实心块）
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, tokAlpha(C.ink3, Math.min(0.98, alpha + 0.10)));
    g.addColorStop(0.48, tokAlpha(C.tideDim, Math.min(0.97, alpha + 0.04)));
    g.addColorStop(1, tokAlpha(C.ink2, Math.min(0.98, alpha + 0.08)));
    inkCut(ctx, { x, y, w, h }, cut);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.save();
    inkCut(ctx, { x, y, w, h }, cut);
    ctx.clip();
    ctx.fillStyle = tokAlpha(C.bone, 0.07);
    ctx.fillRect(x, y, w, 1.2);
    ctx.fillStyle = tokAlpha(C.shadow, 0.42);
    ctx.fillRect(x, y + h - 1.4, w, 1.4);
    // 斜向铜版刻线：极淡，贴近手记黄铜质感
    ctx.strokeStyle = tokAlpha(C.brass, 0.055);
    ctx.lineWidth = 1;
    for (let d = -h; d < w; d += 14) {
      ctx.beginPath();
      ctx.moveTo(x + d, y + h);
      ctx.lineTo(x + d + h, y);
      ctx.stroke();
    }
    ctx.restore();
    // 黄铜外框 + 内细线
    inkCut(ctx, { x: x + 0.5, y: y + 0.5, w: w - 1, h: h - 1 }, Math.max(0, cut - 0.5));
    ctx.strokeStyle = tokAlpha(C.brass, 0.78);
    ctx.lineWidth = 1.35;
    ctx.stroke();
    if (w >= 44 && h >= 18) {
      inkCut(ctx, { x: x + 3.5, y: y + 3.5, w: w - 7, h: h - 7 }, Math.max(0, cut - 2.5));
      ctx.strokeStyle = tokAlpha(C.brass, 0.22);
      ctx.lineWidth = 1;
      ctx.stroke();
      // 四角铜码：黄铜短折线，替代黑框直角
      ctx.strokeStyle = tokAlpha(C.brassHi, 0.72);
      ctx.lineWidth = 1.4;
      const bl = Math.min(7, w * 0.14), bt = Math.min(6, h * 0.24), inset = 2.2;
      for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
        const px = sx > 0 ? x + inset : x + w - inset;
        const py = sy > 0 ? y + inset : y + h - inset;
        ctx.beginPath();
        ctx.moveTo(px + sx * bl, py);
        ctx.lineTo(px, py);
        ctx.lineTo(px, py + sy * bt);
        ctx.stroke();
      }
    }
    if (w >= 58 && h >= 18) {
      brassNail(ctx, x + 7, y + h / 2, 1.6, { alpha: 0.88 });
      brassNail(ctx, x + w - 7, y + h / 2, 1.6, { alpha: 0.88 });
    }
    // 底缘黄铜刻度：钉在甲板仪表上的读数量程
    if (w >= 64 && h >= 20) {
      const n = Math.max(3, Math.min(10, Math.floor(w / 22)));
      brassTicks(ctx, x + 10, y + h - 3, w - 20, n, { dir: 'up', len: 3.2, alpha: 0.42 });
    }
    ctx.restore();
  }

  // P21 v1.1 暗黑电影感标签：深墨底 + 黄铜细边 + 骨白字（不再用米白纸签）。
  // 文字由调用方以亮色写入；accent 只做左侧细条/描边强调。
  _paperTag(ctx, x, y, w, h, opts = {}) {
    const cut = Math.min(4, Math.max(2, Math.min(w, h) * 0.26));
    const accent = opts.accent || C.brass;
    ctx.save();
    if (opts.alpha != null) ctx.globalAlpha *= opts.alpha;
    inkCut(ctx, { x, y: y + 1.5, w, h }, cut);
    ctx.fillStyle = tokAlpha(C.shadow, 0.36);
    ctx.fill();
    inkCut(ctx, { x, y, w, h }, cut);
    ctx.fillStyle = tokAlpha(C.ink2, 0.90);
    ctx.fill();
    ctx.save();
    inkCut(ctx, { x, y, w, h }, cut);
    ctx.clip();
    ctx.fillStyle = tokAlpha(C.bone, 0.10);
    ctx.fillRect(x, y, w, 1.2);
    ctx.fillStyle = tokAlpha(C.inkWash, 0.40);
    ctx.fillRect(x, y + h - 1.4, w, 1.4);
    ctx.restore();
    ctx.strokeStyle = tokAlpha(accent, 0.72);
    ctx.lineWidth = 1;
    ctx.stroke();
    if (w >= 26 && h >= 14) {
      brassNail(ctx, x + 5, y + h / 2, 1.25, { alpha: 0.82 });
    }
    if (opts.accent || opts.stroke) {
      ctx.fillStyle = accent;
      ctx.fillRect(x + 1.5, y + Math.min(4, h * 0.18), 2, Math.max(2, h - Math.min(8, h * 0.36)));
    }
    ctx.restore();
  }

  // P21-11：开局 0.35s 淡入、5.4s 淡出的单行操作纸签；不遮船体/敌人/危险区
  _renderOpeningCue(ctx, w, h, extra) {
    if (!extra || extra.runT == null || extra.wreck || extra.finished) return;
    const t = extra.runT;
    if (t > 5.4) return;
    const a = Math.min(1, t / 0.35) * Math.min(1, Math.max(0, (5.4 - t) / 0.9));
    if (a <= 0.01) return;
    const portrait = w < 520;
    const items = ['拖动转向', '自动开炮', '冲撞 / 技能'];
    const fs = portrait ? 11 : 12;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.font = `bold ${fs}px ${theme().font}`;
    const gap = portrait ? 6 : 10;
    const ws = items.map((s) => Math.ceil(ctx.measureText(s).width) + 14);
    const total = ws.reduce((x, y) => x + y, 0) + gap * (items.length - 1);
    const bw = Math.min(w - 24, total + 18);
    const bh = portrait ? 32 : 28;
    const bx = Math.round((w - bw) / 2);
    const by = Math.round(portrait ? h - 124 : h - 42);
    this._paperTag(ctx, bx, by, bw, bh, {
      fill: C.paperHi, stroke: tokAlpha(C.paperShadow, 0.95), accent: C.brass,
    });
    const k = Math.min(1, (bw - 18) / total);
    let x = bx + 9 + (bw - 18 - total * k) / 2;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < items.length; i++) {
      const w0 = ws[i] * k;
      if (i > 0) {
        ctx.fillStyle = tokAlpha(C.paperInkSoft, 0.5);
        ctx.beginPath();
        ctx.arc(x - (gap * k) / 2, by + bh / 2, 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = i === 2 ? C.cinnabarDim : C.paperInk;
      ctx.font = `bold ${fs}px ${theme().font}`;
      _snapText(ctx, items[i], x + w0 / 2, by + bh / 2 + 1, w0 - 6);
      x += w0 + gap * k;
    }
    ctx.restore();
  }

  // 左上船徽：黄铜切角牌 + 帆船剪影 + 阶数铜点（低血外圈朱砂呼吸）
  _renderShipBadge(ctx, cx, cy, rad, ship, extra, hpK) {
    const s = rad * 1.72;
    const x = cx - s / 2, y = cy - s / 2;
    const low = hpK <= 0.3;
    ctx.save();
    if (low) {
      ctx.globalAlpha = 0.55 + 0.35 * Math.sin(this.time * 7);
      inkCut(ctx, { x: x - 3, y: y - 3, w: s + 6, h: s + 6 }, 9);
      ctx.strokeStyle = tokAlpha(C.cinnabarHi, 0.9);
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    inkCut(ctx, { x, y: y + 2, w: s, h: s }, 7);
    ctx.fillStyle = tokAlpha(C.shadow, 0.42);
    ctx.fill();
    inkCut(ctx, { x, y, w: s, h: s }, 7);
    ctx.fillStyle = C.ink2;
    ctx.fill();
    ctx.strokeStyle = low ? C.cinnabarHi : tokAlpha(C.brass, 0.9);
    ctx.lineWidth = 1.6;
    ctx.stroke();
    inkCut(ctx, { x: x + 3, y: y + 3, w: s - 6, h: s - 6 }, 5);
    ctx.strokeStyle = tokAlpha(C.brass, 0.34);
    ctx.lineWidth = 1;
    ctx.stroke();
    // 8 向刻度：罗盘徽章感
    ctx.strokeStyle = tokAlpha(C.brass, 0.5);
    ctx.lineWidth = 1;
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      const r0 = rad * 0.82, r1 = rad * (i % 2 ? 0.94 : 1.0);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.stroke();
    }
    // 帆船剪影：船壳 + 桅杆 + 双帆 + 浪线
    ctx.save();
    ctx.translate(cx, cy + 1);
    const k = rad;
    ctx.fillStyle = low ? C.cinnabarHi : C.brassHi;
    ctx.beginPath();
    ctx.moveTo(-k * 0.52, k * 0.18);
    ctx.lineTo(k * 0.52, k * 0.18);
    ctx.lineTo(k * 0.34, k * 0.48);
    ctx.lineTo(-k * 0.34, k * 0.48);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = tokAlpha(C.ink, 0.8);
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.strokeStyle = C.bone;
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -k * 0.56);
    ctx.lineTo(0, k * 0.16);
    ctx.stroke();
    ctx.fillStyle = C.bone;
    ctx.beginPath();
    ctx.moveTo(k * 0.08, -k * 0.54);
    ctx.lineTo(k * 0.44, k * 0.02);
    ctx.lineTo(k * 0.08, k * 0.02);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = tokAlpha(C.brassHi, 0.92);
    ctx.beginPath();
    ctx.moveTo(-k * 0.08, -k * 0.36);
    ctx.lineTo(-k * 0.38, k * 0.02);
    ctx.lineTo(-k * 0.08, k * 0.02);
    ctx.closePath();
    ctx.fill();
    // 浪线
    ctx.strokeStyle = tokAlpha(C.waveHi, 0.86);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-k * 0.46, k * 0.68);
    ctx.quadraticCurveTo(-k * 0.2, k * 0.55, 0, k * 0.68);
    ctx.quadraticCurveTo(k * 0.2, k * 0.81, k * 0.46, k * 0.68);
    ctx.stroke();
    ctx.restore();
    // 阶数铜点（1/2/3 阶）
    const stage = Math.max(1, Math.min(3, (ship && ship.stage) || 1));
    const pipR = 1.6, gap = 5.2;
    const py = y + s + 5.5;
    for (let i = 0; i < 3; i++) {
      const px = cx - gap + i * gap;
      ctx.fillStyle = i < stage ? C.brassHi : tokAlpha(C.boneFaint, 0.42);
      ctx.beginPath(); ctx.arc(px, py, pipR, 0, Math.PI * 2); ctx.fill();
      if (i < stage) {
        ctx.strokeStyle = tokAlpha(C.ink, 0.7);
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // 底部左摇杆常驻提示：黄铜罗盘圈（真正拖动仍是全屏浮动摇杆，不改变输入）
  _renderStickHint(ctx, w, h, extra) {
    if (extra && extra.wreck) return;
    const scheme = this._scheme();
    if (scheme === 'legacy') return;
    const cx = 62, cy = h - 66, r = 44;
    ctx.save();
    ctx.globalAlpha = 0.30;
    ctx.strokeStyle = tokAlpha(C.brass, 0.8);
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
    ctx.globalAlpha = 0.18;
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.52, 0, Math.PI * 2); ctx.stroke();
    ctx.globalAlpha = 0.34;
    ctx.strokeStyle = tokAlpha(C.brassHi, 0.8);
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      const r0 = r - (i % 2 ? 5 : 8), r1 = r - 1;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.stroke();
    }
    ctx.globalAlpha = 0.42;
    ctx.fillStyle = tokAlpha(C.bone, 0.8);
    ctx.beginPath(); ctx.arc(cx, cy, 7, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = tokAlpha(C.brass, 0.9);
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(cx, cy, 7, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }

  // 甲板黄铜刻度：给血条/经验条外侧加铆接刻度感
  _gaugeFrame(ctx, x, y, w, h) {
    ctx.save();
    inkCut(ctx, { x, y, w, h }, 4);
    ctx.fillStyle = tokAlpha(C.inkWash, 0.72);
    ctx.fill();
    ctx.strokeStyle = tokAlpha(C.brass, 0.82);
    ctx.lineWidth = 1.2;
    ctx.stroke();
    brassTicks(ctx, x + 6, y + h, w - 12, 10, { dir: 'up', len: 3, alpha: 0.55 });
    brassNail(ctx, x + 4, y + h / 2, 1.8, { alpha: 0.9 });
    brassNail(ctx, x + w - 4, y + h / 2, 1.8, { alpha: 0.9 });
    ctx.restore();
  }

  // 右上信息列：击杀/时间/下个事件 → 小地图 → 击杀流，三段明确分层，互不叠压。
  // 短屏（960×360 这类）右侧还要放大招/冲刺按钮，小地图缩小并让击杀流站到地图左侧，
  // 避免热区与地图相压。
  _rightColumn(w, h) {
    const portrait = w < 520;
    // 1024×536 真机扣掉状态栏/导航条后安全区只有 ~435 高：
    // 小地图下面放不下击杀流，改成「击杀流 | 小地图」左右分栏。
    const tight = !portrait && h < 500;
    // 右上只留精简计时/击杀：面板收紧、贴安全区顶；小地图缩小并紧跟其下。
    const top = 12;
    const panelW = portrait ? 132 : 156;
    const panelH = portrait ? 52 : 54;
    const mmW = portrait ? 88 : (tight ? 82 : 132);
    const mmH = Math.round(mmW * CONFIG.world.height / CONFIG.world.width);
    const mmTop = top + panelH + 8;
    return {
      portrait,
      tight,
      top,
      panelW,
      panelX: w - 14 - panelW,
      panelY: top,
      panelH,
      mmW,
      mmH,
      mmTop,
      feedTop: portrait ? mmTop + mmH + 8 : (tight ? mmTop : mmTop + mmH + 8),
      feedRight: portrait ? w - 16 : (tight ? w - 14 - panelW - 12 : w - 16),
    };
  }

  // Boss 区：统一放底部中央/底部通栏（左摇杆、右动作键之间），
  // 把顶部留给海图警告/索敌/事件横幅，避免 Boss 条遮住 Boss 预警或 P19 演出。
  _bossBarRect(w, h) {
    const portrait = w < 520;
    // 竖屏底栏左侧是激活摇杆（典型原点 h-158、半径 68），Boss 条上移到摇杆包络之上；
    // 底部键位区仍由右侧动作键/暂停纸签占用，互不相交。
    if (portrait) return { x: 12, y: Math.max(340, h - 286), w: Math.max(160, w - 24), h: 46, portrait: true };
    const bw = Math.max(180, Math.min(300, w - 470));
    return { x: (w - bw) / 2, y: h - 72, w: bw, h: 48, portrait: false };
  }

  // 顶部事件横幅安全位：横屏贴顶，竖屏默认在左侧构筑/道具之下；
  // 撤离倒计时出现时再让到倒计时牌下方，避免横幅压住主数值。
  _topBannerY(w, L = null) {
    if (w < 520) {
      if (L && L.evacuating) return L.evacEy + 60;
      return 282;
    }
    return 12;
  }

  // P19-08：关键状态的稳定视觉语言（形状/线型/文字三重冗余；只读现有状态，不改判定）
  _statusList(ship, extra = null, player = null) {
    const out = [];
    if (!ship || ship.wreck) return out;
    const hpK = Math.max(0, ship.hp / (ship.maxHp || CONFIG.ship.hp));
    const shock = ship.shock > 0;
    const fog = !!ship.inFog || !!(extra && extra.fog);
    const ropeSlow = !!(player && player.speedMul != null && player.speedMul < 0.999);
    if (shock || fog || ropeSlow) {
      out.push({
        id: 'slow',
        label: '减速',
        short: '减速',
        cause: shock ? '电麻' : fog ? '迷雾' : '缆绳',
        t: shock ? Math.max(0, ship.shock) : 0,
      });
    }
    if (ship.poison > 0) {
      out.push({ id: 'poison', label: `中毒 ${Math.ceil(ship.poison)}s`, short: '中毒', t: ship.poison });
    }
    const inv = Math.max(ship.invincible || 0, ship.airborne || 0);
    const lightGuard = !!(extra && extra.light);
    if (inv > 0 || lightGuard) {
      out.push({
        id: 'immune',
        label: inv > 0 ? `护免 ${Math.ceil(inv)}s` : '护免',
        short: '护免',
        t: inv,
      });
    }
    const frostLv = extra && extra.weapons ? (extra.weapons.frost || 0) : 0;
    const hasShield = frostLv > 0 || !!(extra && extra.shield);
    if (hasShield) {
      out.push({ id: 'shield', label: '护盾', short: '护盾', t: 0 });
    }
    if (hpK <= 0.3) {
      out.push({ id: 'lowhp', label: `低血 ${Math.round(hpK * 100)}%`, short: '低血', t: 0 });
    }
    return out;
  }

  // 把状态徽章按可用宽度折成 1~2 行；返回每枚徽章矩形与总高度
  _statusLayout(statuses, maxW, y0) {
    const h = 22, gap = 4, pad = 6, iconW = 14;
    const items = [];
    if (!statuses || !statuses.length) return { items, height: 0, rows: 0 };
    let x = 0, y = y0, rows = 0;
    for (const st of statuses) {
      const label = st.label || st.short || '';
      const w = Math.ceil(pad * 2 + iconW + 4 + _statusTextW(label, 10)) + 1;
      if (rows === 0) rows = 1;
      if (x > 0 && x + w > maxW && rows < 2) { x = 0; y += h + gap; rows++; }
      items.push({
        st, x, y, w, h,
        // 供布局避让使用的绝对坐标由调用方再加 bx
      });
      x += w + gap;
    }
    const height = rows <= 1 ? h : h * 2 + gap;
    return { items, height, rows: Math.max(1, rows) };
  }

  // 左上船徽 + 血条/经验/等级 区块：绘制、避让、重叠统计共用同一几何
  _leftLayout(w, h, extra, ship, player = null) {
    const rc = this._rightColumn(w, h);
    const portrait = rc.portrait;
    const bx = portrait ? 12 : 16;
    const by = rc.top;
    const badge = portrait ? 34 : 38;
    const barX = bx + badge + 8;
    const bw = portrait ? Math.max(108, rc.panelX - barX - 10) : 182;
    const bh = portrait ? 11 : 12;
    const xh = 5;
    const xy = by + 20;
    const labelY = by + badge + 6;
    const statuses = this._statusList(ship, extra, player);
    const statusMaxW = portrait
      ? Math.max(bw, rc.panelX - bx - 10)
      : Math.max(bw + badge + 8, Math.min(340, w * 0.36));
    const statusY = labelY + 26;
    const sl = this._statusLayout(statuses, statusMaxW, statusY);
    const statusH = sl.height;
    const chip = portrait ? 26 : 27;
    const maxW = portrait
      ? Math.max(128, rc.panelX - bx - 10)
      : Math.min(300, Math.max(bw + badge + 8, w * 0.30));
    const perRow = Math.max(1, Math.floor((maxW + 8) / (chip + 8)));
    // 道具槽固定占位（与 game.itemSlots 同源），构筑徽章在其下方，避免叠槽
    const itemY = portrait ? 136 : 140;
    const itemH = portrait ? 38 : 32;
    const cy0 = Math.max(statusY + statusH + 8, itemY + itemH + 8);
    const buildBottom = cy0 + chip * 2 + 6;
    const buffCompact = portrait;
    const buffY = buildBottom + (portrait ? 8 : 10);
    const buffH = buffCompact ? 18 : 36;
    const leftBottom = buffY + buffH;
    const evacuating = !!(extra && extra.evacuating && !extra.finished);
    const evacEy = portrait ? leftBottom + 10 : 42;
    const feedTop = portrait && evacuating ? evacEy + 64 : rc.feedTop;
    let statusUsedW = 0;
    for (const it of sl.items) statusUsedW = Math.max(statusUsedW, it.x + it.w);
    const leftW = portrait
      ? Math.max(bw + badge + 8, maxW, statusUsedW ? statusUsedW + 8 : 0)
      : Math.max(bw + badge + 8, maxW + 8, statusUsedW ? statusUsedW + 8 : 0);
    return {
      rc, portrait, bx, by, badge, barX, bw, bh, xh, xy, labelY, statuses, statusY, statusH, sl,
      chip, maxW, perRow, cy0, buildBottom, buffCompact, buffY, leftBottom, leftW,
      itemY, itemH, evacEy, evacuating, feedTop,
    };
  }

  // 屏幕空间障碍（避让飘字/重叠检测共用）：返回 rect/circle/obb，tag 标明语义类别
  hudObstacles(w, h, extra = null, opts = {}) {
    const L = this._leftLayout(w, h, extra, opts.ship || null, opts.player || null);
    const rc = L.rc;
    const obs = [];
    // 船徽 + 血条 + 经验 + 等级 + 状态 + 道具槽 + 构筑（含 buff 条）合并为左上信息块
    obs.push({
      type: 'rect', x: L.bx - 6, y: L.by - 6, w: L.leftW + 6, h: L.leftBottom - L.by + 12,
      tag: 'health_bar',
    });
    // 右上信息板 / 小地图
    obs.push({
      type: 'rect', x: rc.panelX - 4, y: rc.panelY - 4, w: rc.panelW + 8, h: rc.panelH + 8,
      tag: 'other',
    });
    obs.push({
      type: 'rect', x: w - 14 - rc.mmW - 4, y: rc.mmTop - 4, w: rc.mmW + 8, h: rc.mmH + 8,
      tag: 'other',
    });
    // 击杀流（BOSS/演出期间隐藏时不计入障碍）
    const feedRows = (this._bossOn || this.evo || this.bossIntro) ? 0 : Math.min(this.feed.length, FEEL.combo.feedMax);
    if (feedRows > 0) {
      const rowH = L.portrait ? 23 : 20;
      obs.push({
        type: 'rect', x: w - 214, y: L.feedTop - 10, w: 204, h: feedRows * rowH + 8,
        tag: 'other',
      });
    }
    // 连杀徽章 / P21-08 潮涌计量条（右侧边栏，避开小地图与击杀流）
    const sg = extra && extra.surge;
    if (this.combo >= 3 || (sg && (sg.meter > 0 || sg.active || sg.cd > 0))) {
      const cy = Math.min(h - 200, L.rc.tight ? rc.mmTop + rc.mmH + 24 : L.feedTop + 118);
      obs.push({ type: 'rect', x: w - 152, y: cy - 19, w: 140, h: 40, tag: 'other' });
    }
    // 顶部横幅（Boss/事件预警）；升级三选一压掉普通地图横幅，但 Boss/危险预警必须保留
    const bossBanner = !!(this.banner && /巨兽|母巢|风暴|撤离|危险|BOSS|WARNING|狂潮|沉船|海妖|巨鲸|裂谷|礁壳|渔获|威胁/.test(this.banner.text || ''));
    const hasTopBanner = !!(this.banner && (!this.hideBanner || bossBanner) && !this.evo && !this.bossIntro && !this.intro);
    const bossRelated = extra && extra.boss ? true : bossBanner;
    if (hasTopBanner || this.bossIntro) {
      const bfs = L.portrait ? 10 : 12;
      const maxTextW = Math.max(120, w - 32);
      const text = this.banner ? (this.banner.text || '') : '';
      const tw = _statusTextW(text, bfs);
      const maxLines = L.portrait ? 2 : 1;
      const lines = Math.max(1, Math.min(maxLines, Math.ceil(tw / maxTextW)));
      const bw = Math.min(w - 32, Math.min(tw, maxTextW) + 32);
      const bh = lines * (bfs + 4) + 8;
      const by = this._topBannerY(w, L);
      obs.push({ type: 'rect', x: w / 2 - bw / 2, y: by, w: bw, h: bh, tag: bossRelated ? 'boss_warning' : 'other' });
      if (this.bossIntro) {
        // 登场演出只占中心标题区，不把整屏算成 HUD 障碍
        obs.push({ type: 'rect', x: w / 2 - 150, y: h * 0.4 - 80, w: 300, h: 190, tag: bossRelated ? 'boss_warning' : 'other' });
      }
    }
    // 撤离倒计时
    if (L.evacuating) {
      obs.push({ type: 'rect', x: w / 2 - 96, y: L.evacEy - 4, w: 192, h: 58, tag: 'evac_countdown' });
    }
    // BOSS 区 Boss 条：横屏顶部中央，竖屏顶栏下方通栏（与进化/警告分区）
    if (extra && extra.boss) {
      const br = this._bossBarRect(w, h);
      obs.push({ type: 'rect', x: br.x - 4, y: br.y - 4, w: br.w + 8, h: br.h + 8, tag: 'boss_warning' });
    }
    // 操作轴按钮（冲刺/大招）
    const scheme = this._scheme();
    const count = opts.count || 1;
    for (let i = 0; i < count; i++) {
      const b = controlLayout(w, h, i, count, scheme);
      if (b.dash) obs.push({ type: 'circle', x: b.dash.x, y: b.dash.y, r: b.dash.r + 8, tag: 'other' });
      if (b.charge) obs.push({ type: 'circle', x: b.charge.x, y: b.charge.y, r: b.charge.r + 8, tag: 'other' });
      if (b.skill) obs.push({ type: 'circle', x: b.skill.x, y: b.skill.y, r: b.skill.r + 8, tag: 'other' });
    }
    return obs;
  }

  // 状态徽章绘制：每枚 = 图标形状 + 文字 + 边框线型（dash/dot/double/solid/hatch）
  _renderStatusBadges(ctx, L, T, atlas = null) {
    const statuses = L.statuses || [];
    if (!statuses.length) return [];
    const drawn = [];
    for (const it of L.sl.items) {
      const st = it.st;
      const style = STATUS_STYLE[st.id] || STATUS_STYLE.slow;
      const color = this._col(st.id === 'lowhp' ? 'danger' : st.id === 'shield' ? 'elite' : 'safe', style.color);
      const x = L.bx + it.x, y = it.y, w = it.w, h = it.h;
      // 纸签底：旧纸 + 纸墨字；线型与图标仍做形状冗余（P19-08）
      const inkCol = st.id === 'lowhp' ? C.cinnabarHi : st.id === 'slow' ? C.waveHi
        : st.id === 'poison' ? C.brassHi : st.id === 'shield' ? C.brassHi : C.boneDim;
      this._paperTag(ctx, x, y, w, h, {
        accent: inkCol,
      });
      // 边框线型：灰度下也能只靠线型区分
      ctx.save();
      ctx.strokeStyle = inkCol;
      if (style.border === 'dash') {
        ctx.setLineDash([4, 3]); ctx.lineWidth = 1.2;
        ctx.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
      } else if (style.border === 'dot') {
        ctx.setLineDash([1.5, 3]); ctx.lineWidth = 1.6;
        ctx.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
      } else if (style.border === 'double') {
        ctx.setLineDash([]); ctx.lineWidth = 1;
        ctx.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
        ctx.strokeRect(x + 4, y + 4, w - 8, h - 8);
      } else if (style.border === 'hatch') {
        ctx.setLineDash([]); ctx.lineWidth = 1.4;
        ctx.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
        ctx.save();
        ctx.beginPath(); ctx.rect(x + 1.5, y + 1.5, w - 3, h - 3); ctx.clip();
        ctx.lineWidth = 1; ctx.globalAlpha = 0.55;
        for (let d = -h; d < w + h; d += 5) {
          ctx.beginPath(); ctx.moveTo(x + d, y + h); ctx.lineTo(x + d + h, y); ctx.stroke();
        }
        ctx.restore();
      } else {
        ctx.setLineDash([]); ctx.lineWidth = 2;
        ctx.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
      }
      ctx.restore();
      // 图标形状（纸面用深墨版，保证对比）；P20-06 HUD 图集就绪时优先位图，未就绪回退矢量
      this._drawStatusIcon(ctx, st.id, x + 6 + 7, y + h / 2, 14, inkCol, atlas);
      // 文字
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = `bold 10px ${T.font}`;
      ctx.fillStyle = inkCol;
      _snapText(ctx, st.label || st.short, x + 6 + 14 + 4, y + h / 2 + 0.5);
      ctx.restore();
      drawn.push({ x, y, w, h, id: st.id });
    }
    return drawn;
  }

  _drawStatusIcon(ctx, id, cx, cy, size, color, atlas = null) {
    const p20Key = id === 'slow' ? 'speed' : (id === 'immune' || id === 'shield') ? 'guard' : id === 'lowhp' ? 'hull' : id;
    if (atlas && typeof atlas.drawFrame === 'function'
      && atlas.drawFrame(ctx, `hud/status_${p20Key}`, cx - size / 2, cy - size / 2, size, size, { alpha: 0.95 })) {
      return;
    }
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    if (id === 'slow') {
      // 减速：双下箭头（速度回落）
      ctx.lineWidth = 1.8;
      for (let i = 0; i < 2; i++) {
        const oy = -3 + i * 5;
        ctx.beginPath();
        ctx.moveTo(-4.5, oy); ctx.lineTo(0, oy + 4); ctx.lineTo(4.5, oy);
        ctx.stroke();
      }
    } else if (id === 'poison') {
      // 中毒：三滴毒泡 + 下坠尾滴
      for (const [dx, dy, r] of [[-3.4, -2, 2.1], [3.2, -2.8, 1.9], [0.4, 2.4, 2.5]]) {
        ctx.beginPath(); ctx.arc(dx, dy, r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(0.4, 5); ctx.lineTo(0.4, 7); ctx.stroke();
    } else if (id === 'immune') {
      // 护免：双同心环（无伤窗口）
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(0, 0, 5.6, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(0, 0, 2.4, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, 1, 0, Math.PI * 2); ctx.fill();
    } else if (id === 'shield') {
      // 护盾：盾牌剪影（平顶 + 尖底）
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(0, -6.4); ctx.lineTo(5.4, -4.4); ctx.lineTo(5.4, 0.6);
      ctx.quadraticCurveTo(4.6, 4.8, 0, 6.6);
      ctx.quadraticCurveTo(-4.6, 4.8, -5.4, 0.6);
      ctx.lineTo(-5.4, -4.4); ctx.closePath();
      ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, -3.4); ctx.lineTo(0, 3); ctx.stroke();
    } else if (id === 'lowhp') {
      // 低血：三角警示 + 感叹号
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, -6); ctx.lineTo(6, 5); ctx.lineTo(-6, 5); ctx.closePath();
      ctx.stroke();
      ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(0, -2.6); ctx.lineTo(0, 1.6); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 3.5, 0.8, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  // 飘字使用对象池 + 上限：复用最旧的一条，避免怪海下数组无界增长与 GC 抖动
  _pushFloater(x, y, text, t, size, color, extra) {
    let fl;
    const kind = (extra && extra.kind) || 'misc';
    const maxAll = Math.min(this._maxFloaters, CENTER_FEEDBACK.maxFloaters);
    if (kind === 'hit') {
      const hitLimit = this._hitFloaterLimit();
      let hitN = 0;
      for (const q of this.floaters) if (q.kind === 'hit') hitN++;
      if (hitN >= hitLimit) {
        const i = this.floaters.findIndex((q) => q.kind === 'hit');
        if (i >= 0) {
          const old = this.floaters.splice(i, 1)[0];
          if (this._floaterPool.length < 64) this._floaterPool.push(old);
        }
      }
    }
    if (this.floaters.length >= maxAll) {
      fl = this.floaters.shift();
    } else {
      fl = this._floaterPool.pop() || {};
    }
    fl.x = x; fl.y = y; fl.text = text; fl.t = t; fl.size = size * this._scale(); fl.color = color;
    fl.vx = 0; fl.pop = 0; fl.tier = 0; fl.life = t;
    fl.kind = 'misc'; fl.aggSum = 0; fl.aggCount = 1; fl.aggBase = 0; fl.aggSame = true;
    fl.crit = false; fl.bornAt = this.time;
    if (extra) Object.assign(fl, extra);
    this.floaters.push(fl);
    return fl;
  }

  _hitFloaterLimit() {
    const caps = CONFIG.feedback.caps || {};
    let lim = caps.hitFloaters || CENTER_FEEDBACK.maxHitFloaters;
    const low = (CONFIG.feedback.reduced && CONFIG.feedback.reduced.hitFloaters) || 8;
    if (this.effectsLevel === 'low') lim = Math.min(lim, low);
    if (this._dmgNumMode() === 'lite') lim = Math.min(lim, 8);
    return Math.max(2, lim);
  }

  _dmgNumMode() {
    return this.settings ? this.settings.dmgNumMode : 'full';
  }

  _impactLimit() {
    const caps = CONFIG.feedback.caps || {};
    let lim = caps.impacts || CENTER_FEEDBACK.maxImpacts;
    if (this.effectsLevel === 'low') lim = Math.min(lim, (CONFIG.feedback.reduced && CONFIG.feedback.reduced.impacts) || 4);
    if (this.settings && this.settings.dmgNumMode === 'lite') lim = Math.min(lim, 6);
    return Math.max(2, lim);
  }

  // 同一目标短窗口内的重复数字：找最近一条同类飘字合并，而不是再起一条新字。
  _findMerge(kind, x, y, dist, window, filter) {
    const d2 = dist * dist;
    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const fl = this.floaters[i];
      if (fl.kind !== kind) continue;
      if (this.time - (fl.bornAt || 0) > window) continue;
      if (filter && !filter(fl)) continue;
      if ((fl.x - x) ** 2 + (fl.y - y) ** 2 > d2) continue;
      return fl;
    }
    return null;
  }

  // 击杀流是收口：称号类文字短闪后落到右侧边栏，不再和伤害数字抢同一坐标。
  _pushFeedItem(text, color, life = 1.7) {
    this.feed.push({ text, color, t: life, life });
    if (this.feed.length > FEEL.combo.feedMax) this.feed.shift();
  }

  // 状态称号（感电连锁/冻结/碎冰…）：只闪一次，并留一条边栏记录。
  _pushStatusTitle(e) {
    const raw = e.text || '';
    const key = raw.split('×')[0].trim() || raw;
    const prev = this._statusTitleAt.get(key);
    if (prev != null && this.time - prev < CENTER_FEEDBACK.titleCd) return;
    this._statusTitleAt.set(key, this.time);
    const color = e.color || C.bone;
    this._pushFloater(e.x, e.y - 52, raw, CENTER_FEEDBACK.titleLife, 13, color, {
      pop: 0.35, vx: (Math.random() - 0.5) * 6, kind: 'title', title: true,
    });
    this._pushFeedItem(`· ${raw}`, color, 1.6);
  }

  // 所有横幅的唯一入口：教程、事件、海况、满包/组合回执都落到同一份状态，
  // 绘制统一由 _renderBanner 做宽度折行与安全边距。
  // priority：教程提示（2）优先于普通事件横幅（0），避免被同帧海况/组合提示顶掉。
  _setBanner(text, color = C.bone, dur = 2.6, priority = 0, tip = false) {
    const item = { text: text || '', t: dur, dur, color, priority, tip: !!tip };
    if (this.banner && this.banner.t > 0) {
      const curP = this.banner.priority || 0;
      if (curP > priority) {
        if (item.text && this.banner.text !== item.text && !this._bannerQ.some((b) => b.text === item.text)) {
          this._bannerQ.push(item);
          if (this._bannerQ.length > 4) this._bannerQ.shift();
        }
        return;
      }
      // 高优先级（新手提示）顶掉低优先级环境横幅时，把旧横幅排到队首补播，避免首局提示被吞掉
      if (curP < priority && this.banner.text && this.banner.text !== item.text) {
        this._bannerQ.unshift({ ...this.banner, t: this.banner.dur });
        if (this._bannerQ.length > 4) this._bannerQ.pop();
      } else if (curP === priority && priority === 0 && this.banner.text && this.banner.text !== item.text
        && this.banner.t >= this.banner.dur - 0.05) {
        // 同帧/开场冻结期间被同优先级横幅顶掉（还没真正画出来过）：保留它，结束后补播
        this._bannerQ.unshift({ ...this.banner, t: this.banner.dur });
        if (this._bannerQ.length > 4) this._bannerQ.pop();
      }
    }
    this.banner = item;
  }

  onEvent(e) {
    const T = theme();
    const f = CONFIG.feedback;    if (e.type === 'kill') {
      this.score += e.score;
      this._bumpCombo();
      this._pushFeed(e);
      // P21-08：删掉 8 杀全屏暗角/圆环噪声，击杀反馈改由潮涌计量 + 贴水爆点承担
      this._burstN = 0;
      this._burstT = 0;
      // §5.4 击杀数字分层：精英大字金色，小怪数字按近距离多杀聚合成累计值。
      if (e.kind === 'elite') {
        this._pushFloater(e.x, e.y - 10, `精英击杀 +${e.score}`, 1.0, f.killNumberSize * 1.6, this._col('elite', T.hudAccent));
        this._addImpact(e.x, e.y, 2, e.src);
      } else {
        const fl = this._findMerge('score', e.x, e.y, CENTER_FEEDBACK.scoreMergeDist, CENTER_FEEDBACK.scoreMergeWindow);
        if (fl) {
          if (fl.aggBase !== e.score) fl.aggSame = false;
          fl.aggSum += e.score;
          fl.aggCount += 1;
          fl.x = e.x; fl.y = e.y - 12;
          fl.text = fl.aggSame && fl.aggCount > 1 ? `+${fl.aggBase}×${fl.aggCount}` : `+${fl.aggSum}`;
          fl.t = Math.max(fl.t, f.killNumberLife * 0.8);
          fl.pop = Math.max(fl.pop || 0, 0.15);
        } else {
          this._pushFloater(e.x, e.y - 12, `+${e.score}`, f.killNumberLife, f.killNumberSize,
            this._col('kill', C.bone), { kind: 'score', aggSum: e.score, aggBase: e.score });
        }
      }
    } else if (e.type === 'hit') {
      this._addHit(e);
    } else if (e.type === 'shipHit') {
      this.hurtFx = 1;
      const fl = this._findMerge('shipHit', e.x, e.y - 40, CENTER_FEEDBACK.shipMergeDist, CENTER_FEEDBACK.shipMergeWindow);
      if (fl) {
        if (fl.aggBase !== (e.damage || 0)) fl.aggSame = false;
        fl.aggSum += e.damage || 0;
        fl.aggCount += 1;
        fl.text = fl.aggSame && fl.aggCount > 1 ? `-${fl.aggBase}×${fl.aggCount}` : `-${fl.aggSum}`;
        fl.t = Math.max(fl.t, f.killNumberLife * 0.7);
      } else {
        this._pushFloater(e.x, e.y - 40, `-${e.damage}`, f.killNumberLife, f.killNumberSize,
          this._col('danger', C.cinnabar), { kind: 'shipHit', aggSum: e.damage || 0, aggBase: e.damage || 0 });
      }
    } else if (e.type === 'wreck') {
      this._pushFloater(e.x, e.y - 44, `P${e.playerId + 1} 沉船`, 1.2, 18, this._col('danger', C.cinnabar));
    } else if (e.type === 'rescue') {
      this._pushFloater(e.x, e.y - 44, '救援成功', 1.2, 18, this._col('safe', C.brass));
    } else if (e.type === 'item') {
      // 长道具回执（满包拒绝/组合配方）不再挤在拾取点当飘字，统一走可折行横幅。
      if (e.long || Array.from(e.text || '').length > 10) {
        this._setBanner(e.text, C.bone, 3.4);
      } else {
        this._pushFloater(e.x, e.y - 40, e.text, 1.1, 13, C.bone);
      }
    } else if (e.type === 'bossKill') {
      this._bumpCombo(3);
      const kName = e.killName || '巨兽';
      const kLine = e.killLine || `斩杀${kName} · 遗物散落海面`;
      this._pushFloater(e.x, e.y - 60, `斩杀${kName} +${e.score}`, 1.8, 20, this._col('elite', T.hudAccent));
      this._pushFeed({ kind: 'elite', score: e.score, text: `处决 · ${kName}` });
      this.executeFx = 1;
      this.bossKillCue = {
        t: 0, dur: e.showDur || 0.75, name: kName, line: kLine,
        stageText: e.stageText || '',
        color: e.showColor || C.bone, accent: e.showAccent || C.brassHi,
        evacuating: !!e.evacCompact, blocking: false,
      };
      this.streakEnd = { n: Math.max(this.combo, 10), best: this.combo, t: 2.6, dur: 2.6, boss: true, name: kName };
    } else if (e.type === 'jumpSlam') {
      this._pushFloater(e.x, e.y - 34, '跳 浪 !', 0.9, 19, C.bone);
    } else if (e.type === 'xp') {
      // 经验不往战斗中心飘字：累计到经验条旁的短提示，避免和伤害/击杀数字抢坐标。
      this.xpGain += e.value || 0;
      this.xpGainT = 0.8;
    } else if (e.type === 'statusText') {
      // 称号类文字：同名短窗口去重，只闪一次；随后收进右侧击杀流，不和伤害数字抢位置。
      this._pushStatusTitle(e);
    } else if (e.type === 'surgeStart') {
      this.surgeFlash = 1;
      this.surgeEdge = 1;
    } else if (e.type === 'surgeEnd') {
      this.surgeEdge = 0;
    } else if (e.type === 'banner') {
      this._setBanner(e.text, e.color || C.bone, e.long ? 5 : 2.6, e.tip ? 2 : 0, !!e.tip);
    } else if (e.type === 'evolve') {
      this._startEvolve(e);
    } else if (e.type === 'bossRise') {
      this._startBossIntro(e, 'rise');
    } else if (e.type === 'bossRage') {
      this._startBossIntro(e, 'rage');
    } else if (e.type === 'eliteSpawn') {
      this._pushEliteMark(e);
    } else if (e.type === 'ultimate') {
      this.castFx = 0.42;
    }
  }

  // 命中飘字分级：轻(<30)小字淡色，中(30-69)放大提亮，重(≥70)金色大字 + 冲击火花。
  // 同一目标短窗口内的多次命中合并成「总和×次数」，避免怪海下数字糊成一片。
  _addHit(e) {
    const T = theme();
    if (e.miss) return;
    const mode = this._dmgNumMode();
    const f = CONFIG.feedback;
    const dmg = e.damage || 0;
    const tier = dmg >= 70 ? 2 : dmg >= 30 ? 1 : 0;
    // 暴击：重击/精英击杀的视觉分层。普通伤害数字收小一点，暴击才明显但不遮画面。
    const crit = !!(e.crit || (tier === 2 && e.src) || (e.type === 'kill' && e.kind === 'elite'));
    // 伤害数字关闭时仍保留命中冲击形（画面反馈与数字解耦，闪白由「命中闪白」开关单独控制）
    if (mode === 'off') { this._addImpact(e.x, e.y, tier, e.src); return; }
    const base = f.killNumberSize * 0.8;
    const size = base * (crit ? 1.18 : tier === 2 ? 1.28 : tier === 1 ? 1.18 : 1);
    const life = f.killNumberLife * (crit ? 0.82 : tier === 2 ? 0.78 : tier === 1 ? 0.7 : 0.55);
    const color = crit ? C.bone
      : tier === 2 ? this._col('hit2', T.hudAccent)
        : tier === 1 ? this._col('hit1', C.bone)
          : this._col('hit0', tokAlpha(C.brassHi, 0.9));
    const src = e.src || 'ram';
    const merged = this._findMerge('hit', e.x, e.y, CENTER_FEEDBACK.hitMergeDist, CENTER_FEEDBACK.hitMergeWindow,
      (fl) => !!fl.crit === crit && fl.tier === tier && fl.src === src);
    if (merged) {
      if (merged.aggBase !== dmg) merged.aggSame = false;
      merged.aggSum += dmg;
      merged.aggCount += 1;
      merged.x = e.x; merged.y = e.y;
      const body = merged.aggSame && merged.aggCount > 1 ? `${merged.aggBase}×${merged.aggCount}` : `${merged.aggSum}`;
      merged.text = crit ? `暴击 ${body}` : body;
      merged.t = Math.max(merged.t, life * 0.55);
      merged.pop = Math.max(merged.pop || 0, crit ? 0.55 : 0.12);
    } else if (mode === 'lite' && tier === 0 && !crit) {
      // 精简档：轻击不逐条飘字（多目标仍会走上面的 merge 汇总成一条），避免怪海刷屏
    } else {
      this._pushFloater(e.x, e.y, crit ? `暴击 ${dmg}` : `${dmg}`, life, size, color, {
        vx: (Math.random() - 0.5) * (tier ? 18 : 7),
        life,
        pop: crit ? 0.62 : tier === 2 ? 0.7 : tier === 1 ? 0.42 : 0.2,
        tier,
        crit,
        src,
        kind: 'hit',
        aggSum: dmg,
        aggBase: dmg,
        aggCount: 1,
      });
    }
    this._addImpact(e.x, e.y, tier, e.src);
  }

  _addImpact(x, y, tier, src = 'ram') {
    if (this.settings && this.settings.flashScale <= 0) return;
    if (this.effectsLevel === 'low' && tier < 2) return;
    const prof = hitProfile(src);
    // 轻击冲击形最多留 3 枚，避免持续伤害类武器把画面刷满；中/重击优先保留
    if (tier === 0) {
      let lightN = 0;
      for (const im of this.impacts) if (im.tier === 0) lightN++;
      if (lightN >= 3) {
        const i = this.impacts.findIndex((im) => im.tier === 0);
        if (i >= 0) this.impacts.splice(i, 1);
      }
    }
    this.impacts.push({
      x, y, t: 0.22, life: 0.22, tier, src, glyph: prof.glyph || 'burst',
      color: prof.impact || C.bone, seed: Math.random() * 6.28,
    });
    const lim = this._impactLimit();
    if (this.impacts.length > lim) this.impacts.shift();
  }

  // 当前可进化（含配套被动）的 id 集合：给构筑条做持续高亮，提示"该盯哪两张"
  _evoReadyIds(wv, playerId = 0) {
    const out = new Set();
    if (!wv) return out;
    const evo = CONFIG.evolution || {};
    for (const id of Object.keys(EVO_PARTNER)) {
      const info = EVO_INFO[id];
      if (!info || this._evoDone.has(`${playerId}:${info.name}`)) continue;
      const needW = id === 'broadside' ? (evo.broadsideLv || 3) : (evo.weaponLv || 2);
      const needP = id === 'broadside' ? (evo.sailLv || 1) : (evo.passiveLv || 1);
      if ((wv[id] | 0) >= needW && (wv[EVO_PARTNER[id]] | 0) >= needP) {
        out.add(id);
        out.add(EVO_PARTNER[id]);
      }
    }
    return out;
  }

  // 进化就绪提示（设计文档 §5.1/§5.2：开局就在盼进化）：
  // 只读 extra/players 的武器等级，凑够 config.evolution 门槛时给一次横幅；不改玩法触发。
  _checkEvoReady(wv, playerId = 0) {
    const T = theme();
    if (!wv || this.hideBanner || this.evo || this.bossIntro) return;
    const evo = CONFIG.evolution || {};
    const fresh = [];
    for (const id of Object.keys(EVO_PARTNER)) {
      const needW = id === 'broadside' ? (evo.broadsideLv || 3) : (evo.weaponLv || 2);
      const needP = id === 'broadside' ? (evo.sailLv || 1) : (evo.passiveLv || 1);
      if ((wv[id] | 0) < needW || (wv[EVO_PARTNER[id]] | 0) < needP) continue;
      const info = EVO_INFO[id];
      if (!info) continue;
      const key = `${playerId}:${info.name}`;
      const br = EVO_BRANCH_INFO[id];
      const label = br ? `${info.name} / ${br.name}` : info.name;
      if (!this._evoHinted.has(key)) fresh.push({ key, name: label });
    }
    if (!fresh.length) return;
    for (const f of fresh) this._evoHinted.add(f.key);
    const names = fresh.slice(0, 2).map((f) => f.name).join(' / ');
    this._setBanner(`${playerId ? `P${playerId + 1} ` : ''}进化就绪 · ${names}`, T.hudAccent, 3.4);
  }

  // 减少动效（沿用设置里的「降低特效 / 降低震动」；P19-04 也接受显式 reduceMotion）
  _reduceMotion() {
    const s = this.settings;
    if (!s) return false;
    if (typeof s.reduceMotion === 'boolean') return s.reduceMotion;
    return !!(s.reduceFx || s.reduceShake);
  }

  // 进化演出状态：P19-04 紧凑标题条 + 形变副标题（≤1.35s，减少动效降到 0.42s）。
  // 不再全屏压暗，避免盖住 BOSS 预警/弹幕与击杀、撤离倒计时。
  _startEvolve(e) {
    const T = theme();
    const baseInfo = EVO_INFO[e.kind] || { name: '形态质变', color: T.hudAccent };
    const branchInfo = EVO_BRANCH_INFO[e.kind];
    const isBranch = e.evoVariant === 'branch' && !!branchInfo;
    const info = isBranch
      ? branchInfo
      : (e.evoName && !baseInfo ? { name: e.evoName, color: T.hudAccent } : baseInfo);
    const pid = e.playerId || 0;
    this._evoDone.add(`${pid}:${info.name}`);
    this._evoDone.add(`${pid}:${baseInfo.name}`);
    if (branchInfo) this._evoDone.add(`${pid}:${branchInfo.name}`);
    this._evoHinted.add(`${pid}:${info.name}`);
    this._evoHinted.add(`${pid}:${baseInfo.name}`);
    const fx = FEEL.evolveFx || {};
    const reduced = this._reduceMotion();
    const lowFx = this.effectsLevel === 'low';
    const dur = reduced
      ? (fx.durReduced || 0.42)
      : (lowFx ? (fx.durLowFx || 1.1) : (fx.dur || 1.35));
    const morph = isBranch
      ? (EVO_MORPH_BRANCH[e.kind] || '')
      : (EVO_MORPH[e.kind] || '');
    this.evo = {
      t: 0, dur, kind: e.kind, playerId: e.playerId, name: info.name, color: info.color,
      morph, variant: isBranch ? 'branch' : 'base', reduced, lowFx,
      isNew: p18BadgeActive() && isP18NewEvolution(info.name),
    };
  }

  // 开局海图引入：海域名 + 一句氛围文案，≤2.8s 淡入淡出；点击任意处可跳过。
  showIntro(info = {}) {
    if (!info || !info.name) return;
    this.intro = {
      t: 0,
      dur: Math.max(1.8, Math.min(2.8, Number(info.dur) || 2.8)),
      name: info.name,
      tag: info.tag || '',
      line: info.line || '',
      color: info.color || tokAlpha(C.bone, 0.72),
    };
  }

  // 点击跳过当前关键演出（海图引入 / 进化定格 / BOSS 登场）；返回是否消费这次点击
  skipCutscene() {
    let hit = false;
    let consumed = false;
    if (this.intro) { this.intro = null; hit = true; consumed = true; }
    if (this.evo) { this.evo = null; hit = true; consumed = true; }
    if (this.bossIntro) {
      const blocking = this.bossIntro.blocking !== false;
      this.bossIntro = null; hit = true;
      if (blocking) consumed = true;
    }
    return consumed;
  }

  _shakeScale() {
    if (!this.settings) return 1;
    if (this.settings.reduceShake) return 0;
    if (this.settings.reduceFx) return 0.35;
    return 1;
  }

  // 开局海图引入：只用字体层级与细线做"航海日志"感，不加光晕、不压暗战场中心。
  _renderIntro(ctx, w, h) {
    const T = theme();
    const it = this.intro;
    if (!it) return;
    const t = it.t, dur = it.dur;
    const fadeIn = Math.min(1, t / 0.45);
    const fadeOut = Math.min(1, Math.max(0, (dur - t) / 0.75));
    const a = Math.min(fadeIn, fadeOut);
    if (a <= 0) return;
    const compact = h < 430;
    let y = Math.max(compact ? 122 : 142, h * 0.30) - (1 - fadeIn) * 5;
    // 窄屏/短屏：标题与氛围句会压到右上角小地图，整体下移到地图底边之后
    const mmBottom = 96 + Math.round(148 * CONFIG.world.height / CONFIG.world.width);
    if (y - 27 < mmBottom + 6) {
      ctx.font = `12px ${T.font}`;
      const lineW = it.line ? ctx.measureText(it.line).width : 0;
      const nameW = w < 700 ? 24 * Array.from(it.name).length : 30 * Array.from(it.name).length;
      if (w / 2 + Math.max(lineW, nameW) / 2 > w - 164) y = mmBottom + 40;
    }

    ctx.save();
    ctx.globalAlpha = a;
    // 极淡的横向暗带：亮海面上也能读清，但不遮住船与鱼
    const band = ctx.createLinearGradient(0, y - 48, 0, y + 64);
    band.addColorStop(0, tokAlpha(C.inkWash, 0));
    band.addColorStop(0.42, tokAlpha(C.inkWash, 0.34));
    band.addColorStop(1, tokAlpha(C.inkWash, 0));
    ctx.fillStyle = band;
    ctx.fillRect(0, Math.max(0, y - 48), w, 112);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (it.tag) {
      ctx.fillStyle = T.hudDim;
      ctx.font = `bold 10px ${T.font}`;
      _snapText(ctx, `海 图 · ${it.tag}`, w / 2, y - 27);
    }

    const nameSize = w < 700 ? 24 : 30;
    const label = it.name.split('').join(' ');
    ctx.font = `bold ${nameSize}px ${T.font}`;
    const tw = ctx.measureText(label).width;
    // 名字两侧的短横线：章节感来自线条，不靠发光
    const lw = Math.min(110, w * 0.16);
    const gap = 24;
    ctx.globalAlpha = a * 0.55;
    ctx.strokeStyle = it.color;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(w / 2 - tw / 2 - gap - lw, y + 1);
    ctx.lineTo(w / 2 - tw / 2 - gap, y + 1);
    ctx.moveTo(w / 2 + tw / 2 + gap, y + 1);
    ctx.lineTo(w / 2 + tw / 2 + gap + lw, y + 1);
    ctx.stroke();

    ctx.globalAlpha = a;
    ctx.fillStyle = C.bone;
    _snapText(ctx, label, w / 2, y + 1);

    if (it.line) {
      ctx.globalAlpha = a * 0.92;
      ctx.fillStyle = tokAlpha(C.bone, 0.88);
      ctx.font = `12px ${T.font}`;
      // P18-A2：窄竖屏（<520）按像素折行，避免目标长句被右侧击球/小地图压住
      const lineMaxW = w < 520 ? Math.max(170, w - 120) : w - 48;
      const lines = w < 520 ? this._wrapLines(ctx, it.line, lineMaxW, 3) : [it.line];
      for (let i = 0; i < lines.length; i++) {
        _snapText(ctx, lines[i], w / 2, y + 31 + i * 16, lineMaxW);
      }
    }
    ctx.restore();
  }

  // Boss 演出状态：上涌（2.0s）与二阶段转场（0.75s，短促警示），点击可跳过但不吞输入
  _startBossIntro(e, mode) {
    const isRage = mode === 'rage';
    const biomeBoss = e.bossType && e.bossType !== 'nest' && e.bossType !== 'beast';
    const specDur = biomeBoss ? (e.showDur || (isRage ? 0.75 : 2.0)) : (isRage ? 1.4 : 2.4);
    const rs = e.ruleSignal || null;
    const ruleText = rs
      ? `${rs.text || `二阶段 · 招式池切换：解锁【${rs.newMoveName || rs.newMove || ''}】`}${rs.newMoveTip ? ` · ${rs.newMoveTip}` : ''}`
      : '';
    this.bossIntro = {
      t: 0,
      dur: specDur,
      mode,
      segment: e.segment || (isRage ? 'phase' : 'entrance'),
      bossType: e.bossType || null,
      name: e.name || (e.bossType === 'nest' ? '沉船母巢' : '深海巨兽'),
      epithet: isRage ? '' : (e.epithet || ''),
      cue: e.cue || '',
      phaseName: e.phaseName || '',
      ruleText,
      newMoveName: rs ? (rs.newMoveName || rs.newMove || '') : (e.newMoveName || ''),
      stageText: e.stageText || '',
      color: isRage ? (e.showColor || C.cinnabar) : (e.showColor || e.color || C.cinnabar),
      accent: isRage ? (e.showAccent || C.brassHi) : (e.showAccent || e.color || C.bone),
      // P19-07：五海域 BOSS 演出不拦截输入（可点击跳过，但触控仍落到摇杆/按钮）
      blocking: !biomeBoss,
    };
  }

  // 精英入场标记：一圈扩散涟漪 + 词缀名，战场里一眼看出"这条不一样"
  _pushEliteMark(e) {
    const T = theme();
    const a = (CONFIG.fish.affixes || {})[e.affix];
    this.eliteMarks.push({
      x: e.x, y: e.y, t: 0, life: 1.35,
      color: (a && a.ring) || T.hudAccent,
      name: a ? a.name : '',
    });
    if (this.eliteMarks.length > 6) this.eliteMarks.shift();
  }

  // 连杀：窗口 3s；Boss 击杀一次记 3 连。10/25/50 档位只在跨档时触发一次提示，
  // 提示音/震屏/震动交给玩法层（onComboCue），HUD 只负责文字与击杀流。
  _bumpCombo(n = 1) {
    const prev = this.combo;
    this.combo += n;
    this.comboT = FEEL.combo.window;
    this.comboPop = 1;
    if (this.combo > this.comboBest) this.comboBest = this.combo;
    for (const tier of FEEL.combo.tiers) {
      if (prev < tier.n && this.combo >= tier.n) {
        this.comboTier = tier.n;
        this.comboTierFx = 0.55;
        this.comboFlash = 0.9;
        this.comboFlashLabel = tier.label;
        if (this.onComboCue) this.onComboCue(tier);
      }
    }
  }

  _endCombo() {
    const n = this.combo;
    if (n >= FEEL.combo.endMin) {
      this.streakEndCount += 1;
      this.streakEnd = { n, best: this.comboBest, t: 2.4, dur: 2.4 };
    }
    this.combo = 0;
    this.comboTier = 0;
  }

  // 击杀流：只记最近 5 条，精英/处决给强调色，普通击杀冷色
  _pushFeed(e) {
    const kinds = (CONFIG.fish && CONFIG.fish.kinds) || {};
    const name = e.text || (e.kind === 'elite'
      ? `精英 · ${(CONFIG.fish.affixes && CONFIG.fish.affixes[e.affix] && CONFIG.fish.affixes[e.affix].name) || '鲈'}`
      : (kinds[e.kind] && kinds[e.kind].name) || '鱼');
    this.feed.push({
      text: `${name} +${e.score || 0}`,
      color: e.kind === 'elite' ? this._col('elite', C.bone) : tokAlpha(C.bone, 0.86),
      t: FEEL.combo.feedLife,
      life: FEEL.combo.feedLife,
    });
    if (this.feed.length > FEEL.combo.feedMax) this.feed.shift();
  }

  update(dt, realDt = dt) {
    this.time += dt;
    this.comboPop = Math.max(0, this.comboPop - dt * 4);
    this.comboTierFx = Math.max(0, this.comboTierFx - dt * 2.2);
    this.comboFlash = Math.max(0, this.comboFlash - dt);
    this.surgeFlash = Math.max(0, this.surgeFlash - dt * 1.9);
    if (this.surgeEdge > 0) this.surgeEdge = Math.max(0, this.surgeEdge - dt * 0.9);
    this.xpGainT = Math.max(0, this.xpGainT - dt);
    if (this.xpGainT <= 0) this.xpGain = 0;
    if (this.comboT > 0) {
      this.comboT -= dt;
      if (this.comboT <= 0) this._endCombo();
    }
    if (this.streakEnd) {
      this.streakEnd.t -= dt;
      if (this.streakEnd.t <= 0) this.streakEnd = null;
    }
    if (this.executeFx > 0) this.executeFx = Math.max(0, this.executeFx - dt * 1.25);
    for (let i = this.feed.length - 1; i >= 0; i--) {
      this.feed[i].t -= dt;
      if (this.feed[i].t <= 0) this.feed.splice(i, 1);
    }
    // fps 用墙钟统计（dt 有 clamp，不能用于帧率）
    const now = Date.now();
    if (!this._fpsT) { this._fpsT = now; this._fpsN = 0; }
    this._fpsN++;
    if (now - this._fpsT >= 500) {
      this.fps = Math.round(this._fpsN * 1000 / (now - this._fpsT));
      this._fpsT = now; this._fpsN = 0;
    }
    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const fl = this.floaters[i];
      fl.t -= dt;
      fl.y -= 38 * dt;
      if (fl.vx) fl.x += fl.vx * dt;
      // 弹出缩放：命中瞬间放大，快速回到 1
      if (fl.pop) fl.pop = Math.max(0, fl.pop - dt * 7);
      if (fl.t <= 0) {
        this.floaters.splice(i, 1);
        if (this._floaterPool.length < 64) this._floaterPool.push(fl);
      }
    }
    for (let i = this.impacts.length - 1; i >= 0; i--) {
      const im = this.impacts[i];
      im.t -= dt;
      if (im.t <= 0) this.impacts.splice(i, 1);
    }
    if (this.intro) {
      this.intro.t += dt;
      if (this.intro.t >= this.intro.dur) this.intro = null;
    }
    // 开局引入优先占用屏幕：横幅计时先冻结，等引入结束再完整播一遍
    if (this.banner && !this.intro) {
      this.banner.t -= dt;
      if (this.banner.t <= 0) {
        this.banner = null;
        while (this._bannerQ && this._bannerQ.length) {
          const next = this._bannerQ.shift();
          if (next && next.text) { this.banner = next; break; }
        }
      }
    }
    if (this.evo) {
      // 进化演出计时走真实时间：不能被慢动作/顿帧拉长（P19-04：选卡→确认→演出→局内 ≤1.8s）
      this.evo.t += realDt;
      if (this.evo.t >= this.evo.dur) this.evo = null;
    }
    if (this.bossIntro) {
      this.bossIntro.t += dt;
      if (this.bossIntro.t >= this.bossIntro.dur) this.bossIntro = null;
    }
    if (this.bossKillCue) {
      this.bossKillCue.t += dt;
      if (this.bossKillCue.t >= this.bossKillCue.dur) {
        this.bossKillCue = null;
        this.executeFx = 0;
      }
    }
    for (let i = this.eliteMarks.length - 1; i >= 0; i--) {
      this.eliteMarks[i].t += dt;
      if (this.eliteMarks[i].t >= this.eliteMarks[i].life) this.eliteMarks.splice(i, 1);
    }
    if (this.castFx > 0) this.castFx = Math.max(0, this.castFx - dt);
    if (this.hurtFx > 0) this.hurtFx = Math.max(0, this.hurtFx - dt * 5);
    if (this.clearFx > 0) this.clearFx = Math.max(0, this.clearFx - dt * 5);
    if (this._clearCd > 0) this._clearCd = Math.max(0, this._clearCd - dt);
    if (this._burstT > 0) { this._burstT -= dt; if (this._burstT <= 0) this._burstN = 0; }
    for (let i = 0; i < this.skillDeny.length; i++) {
      if (this.skillDeny[i] > 0) this.skillDeny[i] = Math.max(0, this.skillDeny[i] - dt);
    }
    this.skillPulse += dt;
  }

  // 冷却/不可用状态下点击大招：红圈闪一下，把"这次点击被吃掉"讲明白（与道具槽同款回执）
  denySkill(playerId = 0) {
    this.skillDeny[playerId] = 0.25;
  }

  // 构筑徽章底：旧纸签 + 黄铜边（满级纸面更亮 + 朱砂角章），替代旧黑方块
  _chip(ctx, x, y, w, h, gold) {
    ctx.save();
    inkCut(ctx, { x, y: y + 1.5, w, h }, 4);
    ctx.fillStyle = tokAlpha(C.shadow, 0.34);
    ctx.fill();
    inkCut(ctx, { x, y, w, h }, 4);
    // P21 v1.1 暗黑基调：构筑徽章改深墨底 + 黄铜/朱砂边，不再米白
    ctx.fillStyle = gold ? C.tide : C.ink2;
    ctx.fill();
    ctx.strokeStyle = gold ? tokAlpha(C.cinnabarHi, 0.9) : tokAlpha(C.brass, 0.72);
    ctx.lineWidth = gold ? 1.3 : 1;
    ctx.stroke();
    // 四角铜码
    ctx.strokeStyle = tokAlpha(C.brass, 0.8);
    ctx.lineWidth = 1;
    const L = 3.2;
    for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      const px = x + sx * (w / 2), py = y + sy * (h / 2);
      ctx.beginPath();
      ctx.moveTo(px - sx * L - sx * 1.5, py);
      ctx.lineTo(px, py);
      ctx.lineTo(px, py - sy * L - sy * 1.5);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 小地图：静态层离屏预渲染一次（圈+礁石+宝箱+道具），每帧只叠加船位动态点
  _renderMinimap(ctx, screenW, ship, mapGen, ships = null, top = 96, extra = null, wrecks = null, size = 148) {
    const T = theme();
    const recon = !!(extra && extra.recon);
    const mw = size;
    const mh = Math.round(mw * CONFIG.world.height / CONFIG.world.width);
    const mx = screenW - mw - 14;
    const my = top; // 双人时下移，避开 P2 的道具槽
    const kx = mw / CONFIG.world.width;
    const ky = mh / CONFIG.world.height;

    const anySunk = mapGen.map.rocks.some((r) => r.sunk);
    const cacheKey = `${anySunk ? 'tide' : 'base'}:${mw}`;
    if (!this._minimapCache[cacheKey]) {
      const cv = tt.createCanvas();
      cv.width = mw * 2; cv.height = mh * 2; // 2x 超采样防糊
      const c2 = cv.getContext('2d');
      c2.scale(2, 2);
      const m = mapGen.map;
      // 底
      c2.fillStyle = tokAlpha(C.ink, 0.94);
      c2.fillRect(0, 0, mw, mh);
      // 三圈（高危圈亮描边，中圈弱描边）
      c2.strokeStyle = tokAlpha(C.cinnabar, 0.52);
      c2.lineWidth = 1;
      c2.beginPath();
      c2.arc(m.center.x * kx, m.center.y * ky, m.innerR * kx, 0, Math.PI * 2);
      c2.stroke();
      c2.strokeStyle = tokAlpha(C.brass, 0.30);
      c2.beginPath();
      c2.arc(m.center.x * kx, m.center.y * ky, m.midR * kx, 0, Math.PI * 2);
      c2.stroke();
      // 礁石（潮汐后版跳过已沉没的）
      c2.fillStyle = tokAlpha(C.boneFaint, 0.62);
      for (const rock of m.rocks) {
        if (rock.tentacle) continue; // BOSS 触手是临时地形，不进小地图缓存
        if (anySunk && rock.sunk) continue;
        c2.beginPath();
        c2.arc(rock.x * kx, rock.y * ky, Math.max(1.2, rock.r * kx), 0, Math.PI * 2);
        c2.fill();
      }
      // 地标层（《发售路线图》§0 地图行：每局可辨识的地标/航道）：灯塔/沉船/海藻/浮标链上小地图
      for (const L of m.landmarks || []) {
        const lx = L.x * kx, ly = L.y * ky;
        if (L.type === 'lighthouse') {
          c2.fillStyle = C.brassHi;
          c2.beginPath();
          c2.arc(lx, ly, 2.4, 0, Math.PI * 2);
          c2.fill();
          c2.strokeStyle = tokAlpha(C.brassHi, 0.5);
          c2.lineWidth = 1;
          c2.beginPath();
          c2.arc(lx, ly, 5, 0, Math.PI * 2);
          c2.stroke();
        } else if (L.type === 'wreck') {
          c2.strokeStyle = C.rope;
          c2.lineWidth = 2.2;
          c2.beginPath();
          c2.moveTo(lx - 3.6, ly + 2);
          c2.lineTo(lx + 3.6, ly - 2);
          c2.stroke();
        } else if (L.type === 'kelp') {
          c2.fillStyle = tokAlpha(C.wave, 0.7);
          c2.beginPath();
          c2.arc(lx, ly, 2.2, 0, Math.PI * 2);
          c2.fill();
        } else if (L.type === 'buoy') {
          c2.fillStyle = C.waveHi;
          c2.fillRect(lx - 0.8, ly - 0.8, 1.6, 1.6);
        } else if (L.type === 'crack') {
          c2.strokeStyle = tokAlpha(C.bone, 0.68);
          c2.lineWidth = 1;
          c2.beginPath();
          c2.moveTo(lx - 4, ly);
          c2.lineTo(lx, ly - 1.6);
          c2.lineTo(lx + 4, ly + 1.2);
          c2.stroke();
        } else if (L.type === 'hut') {
          c2.fillStyle = C.brass;
          c2.fillRect(lx - 1.8, ly - 1.8, 3.6, 3.6);
        } else if (L.type === 'net') {
          c2.strokeStyle = tokAlpha(C.waveDim, 0.9);
          c2.lineWidth = 1;
          c2.beginPath();
          c2.arc(lx, ly, 2, 0, Math.PI, true);
          c2.stroke();
        } else if (L.type === 'boat') {
          c2.strokeStyle = C.rope;
          c2.lineWidth = 1.4;
          c2.beginPath();
          c2.moveTo(lx - 2.4, ly);
          c2.lineTo(lx + 2.4, ly);
          c2.stroke();
        } else if (L.type === 'shoal') {
          c2.fillStyle = tokAlpha(C.brass, 0.24);
          c2.beginPath();
          c2.arc(lx, ly, 3, 0, Math.PI * 2);
          c2.fill();
        } else if (L.type === 'ember') {
          c2.fillStyle = C.cinnabarHi;
          c2.fillRect(lx - 0.9, ly - 0.9, 1.8, 1.8);
        }
      }
      // 宝箱区（金色）
      c2.fillStyle = C.brassHi;
      c2.fillRect(m.chest.x * kx - 2.5, m.chest.y * ky - 2.5, 5, 5);
      this._minimapCache[cacheKey] = cv;
      this._mm = { mw, mh, kx, ky };
    }

    ctx.save();
    // 动态层（风暴圈/道具点）必须裁在小地图内，否则大圆会溢出成一条右侧暗带
    ctx.beginPath();
    ctx.rect(mx, my, mw, mh);
    ctx.clip();
    ctx.globalAlpha = 0.92;
    ctx.drawImage(this._minimapCache[cacheKey], mx, my, mw, mh);
    // 船位（双人各一颗不同颜色的朝向点；沉船改画红 X，救援时能直接找到残骸）
    const fleet = ships || [ship];
    for (let i = 0; i < fleet.length; i++) {
      const s = fleet[i];
      const sx = mx + s.x * this._mm.kx;
      const sy = my + s.y * this._mm.ky;
      const sunk = !!(wrecks && wrecks[i]);
      ctx.save();
      ctx.translate(sx, sy);
      if (sunk) {
        ctx.globalAlpha = 0.55 + 0.35 * Math.sin(this.time * 4);
        ctx.strokeStyle = C.cinnabar;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.strokeStyle = C.cinnabar;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(-3.4, -3.4); ctx.lineTo(3.4, 3.4);
        ctx.moveTo(3.4, -3.4); ctx.lineTo(-3.4, 3.4);
        ctx.stroke();
        ctx.restore();
        continue;
      }
      ctx.rotate(s.angle + Math.PI / 2);
      ctx.fillStyle = s.playerId === 1 ? C.brassHi : T.hudAccent;
      ctx.beginPath();
      ctx.moveTo(0, -4);
      ctx.lineTo(3, 3.4);
      ctx.lineTo(-3, 3.4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 道具点（动态：拾取即消失，40 秒刷新波次即时出现）
    // 海鸟侦察：亮金色放大 + 呼吸圈，8 秒内把资源全图点亮（§8.1 信息类）
    const nodes = mapGen.map.itemNodes || [];
    for (const n of nodes) {
      if (n.taken) continue;
      const nx = mx + n.x * this._mm.kx, ny = my + n.y * this._mm.ky;
      ctx.fillStyle = recon ? C.brassHi : C.wave;
      ctx.beginPath();
      ctx.arc(nx, ny, recon ? 3 : 1.8, 0, Math.PI * 2);
      ctx.fill();
      if (recon) {
        ctx.strokeStyle = tokAlpha(C.brassHi, (0.35 + Math.sin(this.time * 5) * 0.25).toFixed(3));
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(nx, ny, 6, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    // 海鸟侦察：宝箱区与鲨鱼也高亮（威胁与收益同时可见）
    if (recon) {
      const m = mapGen.map;
      ctx.strokeStyle = T.hudAccentA(0.8);
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(mx + m.chest.x * this._mm.kx, my + m.chest.y * this._mm.ky, 5 + Math.sin(this.time * 5) * 1.6, 0, Math.PI * 2);
      ctx.stroke();
      const sk = extra && extra.shark;
      if (sk) {
        ctx.fillStyle = C.cinnabarHi;
        ctx.beginPath();
        ctx.arc(mx + sk.x * this._mm.kx, my + sk.y * this._mm.ky, 3.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // 风暴安全圈（每局位置不同）：小地图上始终可见，作为跑圈指引
    const storm = mapGen.map.storm;
    if (storm) {
      const scx = mx + storm.cx * this._mm.kx;
      const scy = my + storm.cy * this._mm.ky;
      const sr = Math.max(4, (storm.r || 2400) * this._mm.kx);
      ctx.strokeStyle = tokAlpha(C.wave, 0.86);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(scx, scy, sr, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = tokAlpha(C.wave, 0.07);
      ctx.fill();
    }
    // 2:00 新漩涡：在小地图上标一颗青色漩涡点
    const lv = mapGen.map.liveVortex;
    if (lv) {
      ctx.fillStyle = C.waveHi;
      ctx.beginPath();
      ctx.arc(mx + lv.x * this._mm.kx, my + lv.y * this._mm.ky, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 黄铜外框 + 角钉 + 底部刻度（钉在甲板上的小海图）
    ctx.strokeStyle = tokAlpha(C.brass, 0.85);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(mx + 0.5, my + 0.5, mw - 1, mh - 1);
    ctx.strokeStyle = tokAlpha(C.brass, 0.30);
    ctx.lineWidth = 1;
    ctx.strokeRect(mx + 3.5, my + 3.5, mw - 7, mh - 7);
    brassNail(ctx, mx + 6, my + 6, 1.8);
    brassNail(ctx, mx + mw - 6, my + 6, 1.8);
    brassNail(ctx, mx + 6, my + mh - 6, 1.8);
    brassNail(ctx, mx + mw - 6, my + mh - 6, 1.8);
    brassTicks(ctx, mx + 12, my + 1, mw - 24, 8, { dir: 'down', len: 3, alpha: 0.5 });
  }

  // 新道具 buff 条：救生筏回血 / 声呐浮标探鱼（《发售路线图》§0 新道具）
  _renderBuffBars(ctx, x, y, buffs, compact = false) {
    const T = theme();
    if (!buffs) return;
    const rows = [
      ['raft', '救生筏', (CONFIG.items.raft || {}).time || 5, C.brass],
      ['recon', '海鸟侦察', Math.max((CONFIG.items.reconTime || 6), ((CONFIG.items.sonar || {}).time || 10)), C.brassHi],
    ];
    const buffTime = (id) => (id === 'recon'
      ? Math.max(buffs.recon || 0, buffs.sonar || 0)
      : (buffs[id] || 0));
    if (compact) {
      // 竖屏折叠：每个 buff 一个小图标点 + 名称 + 秒数，横排一条，不再占两条计时行
      let xx = x;
      for (const [id, label, , color] of rows) {
        const t = buffTime(id);
        if (t <= 0) continue;
        const short = id === 'raft' ? '救生筏' : '侦察';
        const pw = 74;
        this._paperTag(ctx, xx, y - 8, pw, 16, { accent: color });
        ctx.save();
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = C.bone;
        ctx.font = `bold 10px ${T.font}`;
        _snapText(ctx, `${short} ${Math.ceil(t)}s`, xx + 12, y + 0.5);
        ctx.restore();
        xx += pw + 6;
      }
      return;
    }
    let yy = y;
    for (const [id, label, max, color] of rows) {
      const t = buffTime(id);
      if (t <= 0) continue;
      ctx.save();
      // 亮水上的细条用纸签承托：纸墨字 + 深墨进度槽
      this._paperTag(ctx, x - 6, yy - 8, 148, 17, { accent: color });
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = C.bone;
      ctx.font = `bold 10px ${T.font}`;
      _snapText(ctx, label, x + 8, yy + 0.5);
      ctx.fillStyle = tokAlpha(C.ink, 0.86);
      ctx.fillRect(x + 58, yy - 2.5, 60, 5);
      ctx.fillStyle = color;
      ctx.fillRect(x + 58, yy - 2.5, 60 * Math.min(1, t / max), 5);
      ctx.fillStyle = C.boneDim;
      ctx.font = `10px ${T.font}`;
      _snapText(ctx, `${Math.ceil(t)}s`, x + 136, yy + 0.5);
      ctx.restore();
      yy += 18;
    }
  }

  _scheme() {
    return this.settings && this.settings.controlScheme === 'legacy' ? 'legacy' : 'streamlined';
  }

  // ── 主动大招按钮（与 actions.js 共用 controlLayout，保证热区/绘制一致） ──
  skillButton(w, h, playerId = 0, count = 1) {
    return controlLayout(w, h, playerId, count, this._scheme()).skill;
  }

  // 操作轴按钮状态纸签由 actions.js 自绘（就绪/冷却/沉船），HUD 不再额外垫黑底。
  _renderActionLabelBacking(ctx, w, h, count = 1) {}

  // 点击命中（返回玩家下标；未命中返回 -1）。game.input.onTap 在道具槽之后调用。
  hitSkill(x, y, w, h, count = 1) {
    for (let i = 0; i < Math.max(1, count); i++) {
      const b = this.skillButton(w, h, i, count);
      if ((x - b.x) ** 2 + (y - b.y) ** 2 <= (b.r + 10) ** 2) return i;
    }
    return -1;
  }

  _renderSkill(ctx, w, h, playerId, skill, count = 1, wreck = false) {
    const T = theme();
    const b = this.skillButton(w, h, playerId, count);
    const cd = Math.max(0, (skill && skill.cd) || 0);
    const maxCd = (skill && skill.maxCd) || ULTIMATE.maxCd;
    const dead = !!wreck;
    const ready = !dead && cd <= 0.001;
    const k = 1 - Math.min(1, cd / maxCd);
    const pulse = 0.5 + 0.5 * Math.sin(this.skillPulse * 3.2);
    // 双人按键归属：P1 铜绿 / P2 旧纸铜，保持同一套 E1 色板
    const accent = count > 1 && playerId === 1 ? E1.paper : E1.accent;
    const accentA = count > 1 && playerId === 1 ? E1.paperA(0.95) : E1.accentA(0.95);

    ctx.save();
    // 就绪：只留一圈 ≤2px 呼吸细边（不再做大面积外光）
    if (ready) {
      ctx.globalAlpha = 0.55 + pulse * 0.35;
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r + 3 + pulse * 1.5, 0, Math.PI * 2);
      ctx.stroke();
    }
    // 底盘：E1 扁平深底 + 1px 暗边
    ctx.globalAlpha = 1;
    ctx.fillStyle = E1.panel;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = ready ? accent : E1.line;
    ctx.lineWidth = 1;
    ctx.stroke();
    // 黄铜刻度环：12 枚短刻线（钉在甲板上的仪表感）
    ctx.save();
    ctx.strokeStyle = tokAlpha(C.brass, 0.55);
    ctx.lineWidth = 1;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const r1 = b.r - 4.5, r2 = b.r - (i % 3 === 0 ? 0.5 : 1.8);
      ctx.beginPath();
      ctx.moveTo(b.x + Math.cos(a) * r1, b.y + Math.sin(a) * r1);
      ctx.lineTo(b.x + Math.cos(a) * r2, b.y + Math.sin(a) * r2);
      ctx.stroke();
    }
    ctx.restore();

    // 冷却中点击：红圈回执（0.25s），与道具槽的“点了但不可用”保持一致
    const deny = this.skillDeny[playerId] || 0;
    if (deny > 0) {
      const dk = Math.max(0, Math.min(1, deny / 0.25));
      ctx.globalAlpha = 0.5 + dk * 0.45;
      ctx.strokeStyle = C.cinnabar;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r + 2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // 冷却径向：底环 + 进度弧（从 12 点顺时针）
    ctx.lineWidth = 3;
    ctx.strokeStyle = tokAlpha(C.brass, 0.28);
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r - 2.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = dead ? tokAlpha(C.boneFaint, 0.22) : ready ? C.brassHi : C.brass;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r - 2.5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k);
    ctx.stroke();

    // 图标：风暴之眼（文档未给素材，按暗黑海洋风格用矢量绘制）
    ctx.save();
    ctx.globalAlpha = dead ? 0.28 : ready ? 1 : 0.5;
    ctx.translate(b.x, b.y);
    ctx.scale(0.92, 0.92);
    ctx.strokeStyle = dead ? C.boneFaint : ready ? C.brass : C.boneDim;
    ctx.fillStyle = dead ? C.boneFaint : ready ? C.brass : C.boneDim;
    ctx.lineWidth = 2;
    // 眼形
    ctx.beginPath();
    ctx.moveTo(-16, 0);
    ctx.quadraticCurveTo(0, -12, 16, 0);
    ctx.quadraticCurveTo(0, 12, -16, 0);
    ctx.stroke();
    // 瞳孔
    ctx.beginPath();
    ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
    ctx.fill();
    // 眼下的闪电
    ctx.beginPath();
    ctx.moveTo(2, 12);
    ctx.lineTo(-3, 20);
    ctx.lineTo(1, 20);
    ctx.lineTo(-2, 27);
    ctx.lineTo(7, 18);
    ctx.lineTo(2, 18);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // 状态字放按钮内上半，技能名写在下方纸签：就绪 / 冷却 / 沉船三态一眼分明
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (dead) {
      ctx.fillStyle = C.cinnabarHi;
      ctx.font = `bold 10px ${T.font}`;
      _snapText(ctx, '沉 船', b.x, b.y - b.r + 10);
    } else if (ready) {
      ctx.fillStyle = C.brassHi;
      ctx.font = `bold 10px ${T.font}`;
      _snapText(ctx, '就 绪', b.x, b.y - b.r + 10);
    } else {
      ctx.fillStyle = C.boneDim;
      ctx.font = `bold 9px ${T.font}`;
      _snapText(ctx, '冷 却', b.x, b.y - b.r + 10);
      ctx.fillStyle = C.bone;
      ctx.font = `bold 17px ${T.font}`;
      _snapText(ctx, `${Math.ceil(cd)}`, b.x, b.y + 1);
      ctx.fillStyle = C.boneDim;
      ctx.font = `10px ${T.font}`;
      _snapText(ctx, '秒', b.x, b.y + 15);
    }
    const skillName = count > 1 ? `P${playerId + 1}·${ULTIMATE.name}` : ULTIMATE.name;
    const tagW = Math.max(72, Math.min(104, Math.ceil(ctx.measureText(skillName).width) + 22));
    this._paperTag(ctx, b.x - tagW / 2, b.y + b.r + 4, tagW, 18, { accent: ready ? C.brass : C.brassDim });
    ctx.fillStyle = ready ? C.bone : C.boneDim;
    ctx.font = `bold 10px ${T.font}`;
    _snapText(ctx, skillName, b.x + 4, b.y + b.r + 13.5, tagW - 14);
    ctx.restore();
  }

  // P19-04 进化演出：紧凑标题条（不再全屏压暗）。
  // 位置避开击杀/时间信息板、撤离倒计时与 BOSS 血条；调用方在世界层 BOSS 预警/弹幕之前绘制，
  // 因此不会盖住预警、弹幕或 HUD 计数。
  evolveBannerRect(w, h, extra) {
    const portrait = w < 520;
    const evac = !!(extra && extra.evacuating && !extra.finished);
    const cw = Math.min(420, Math.max(204, w * (portrait ? 0.72 : 0.44)));
    const ch = portrait ? 70 : 90;
    // 顶部 HUD 占位：竖屏排在左侧构筑/道具与右上小地图之下；横屏排在顶栏 + 撤离倒计时之下。
    // Boss 条在底部，不再挤占进化标题；进化标题也不压倒计时/边栏。
    let minTop = portrait ? 282 : (12 + 54 + 6);
    if (evac) minTop = Math.max(minTop, portrait ? 344 : (42 + 50 + 8));
    let cy = Math.max(minTop + ch / 2, h * 0.17);
    cy = Math.min(cy, h - 116 - ch / 2);
    cy = Math.max(cy, ch / 2 + 12);
    return { x: w / 2 - cw / 2, y: cy - ch / 2, w: cw, h: ch, cx: w / 2, cy };
  }

  renderEvolveBanner(ctx, w, h, extra) {
    const T = theme();
    const e = this.evo;
    if (!e) return;
    const t = e.t;
    const reduced = !!e.reduced;
    const fadeIn = reduced ? 1 : Math.min(1, t / 0.12);
    const fadeOut = Math.min(1, Math.max(0, (e.dur - t) / (reduced ? 0.12 : 0.28)));
    const alpha = Math.min(fadeIn, fadeOut);
    if (alpha <= 0) return;
    const r = this.evolveBannerRect(w, h, extra);
    const portrait = w < 520;
    const clamp01 = (v) => Math.max(0, Math.min(1, v));
    const reveal = reduced ? 1 : clamp01((t - 0.05) / 0.20);
    const ease = 1 - Math.pow(1 - reveal, 3);

    ctx.save();
    // 只在标题条附近压一条窄暗带，不做全屏暗幕（不遮战斗区域与 BOSS 预警）
    const band = ctx.createLinearGradient(0, r.y - 14, 0, r.y + r.h + 14);
    band.addColorStop(0, tokAlpha(C.inkWash, 0));
    band.addColorStop(0.35, tokAlpha(C.inkWash, (0.30 * alpha).toFixed(3)));
    band.addColorStop(0.65, tokAlpha(C.inkWash, (0.30 * alpha).toFixed(3)));
    band.addColorStop(1, tokAlpha(C.inkWash, 0));
    ctx.fillStyle = band;
    ctx.fillRect(0, r.y - 14, w, r.h + 28);

    // 标题承托板（仅卡片大小，深底 + 细边）
    ctx.globalAlpha = alpha * 0.96;
    const rr = 10;
    ctx.beginPath();
    ctx.moveTo(r.x + rr, r.y);
    ctx.arcTo(r.x + r.w, r.y, r.x + r.w, r.y + r.h, rr);
    ctx.arcTo(r.x + r.w, r.y + r.h, r.x, r.y + r.h, rr);
    ctx.arcTo(r.x, r.y + r.h, r.x, r.y, rr);
    ctx.arcTo(r.x, r.y, r.x + r.w, r.y, rr);
    ctx.closePath();
    ctx.fillStyle = T.hudPanel;
    ctx.fill();
    ctx.strokeStyle = e.color;
    ctx.globalAlpha = alpha * 0.62;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    // 上下金线（航海日志章节感）
    ctx.globalAlpha = alpha * 0.7;
    ctx.strokeStyle = T.hudAccentA(0.62);
    ctx.beginPath();
    ctx.moveTo(r.cx - r.w * 0.36, r.y + 5);
    ctx.lineTo(r.cx + r.w * 0.36, r.y + 5);
    ctx.moveTo(r.cx - r.w * 0.36, r.y + r.h - 5);
    ctx.lineTo(r.cx + r.w * 0.36, r.y + r.h - 5);
    ctx.stroke();
    // 板面扫光（正常档才做，减少动效直接静态）
    if (!reduced && t > 0.16 && t < 0.72) {
      const sk = (t - 0.16) / 0.56;
      const sx = r.x - 50 + sk * (r.w + 100);
      ctx.save();
      ctx.beginPath();
      ctx.rect(r.x, r.y, r.w, r.h);
      ctx.clip();
      const sg = ctx.createLinearGradient(sx - 60, 0, sx + 60, 0);
      sg.addColorStop(0, tokAlpha(C.bone, 0));
      sg.addColorStop(0.5, tokAlpha(C.bone, (0.14 * alpha).toFixed(3)));
      sg.addColorStop(1, tokAlpha(C.bone, 0));
      ctx.fillStyle = sg;
      ctx.fillRect(sx - 60, r.y, 120, r.h);
      ctx.restore();
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // 上方小字
    ctx.globalAlpha = alpha * (reduced ? 1 : clamp01((t - 0.02) / 0.14));
    ctx.fillStyle = T.hudAccent;
    ctx.font = `bold 10px ${T.font}`;
    const baseLabel = e.playerId !== null && e.playerId !== undefined ? `P${e.playerId + 1} · 进 化` : '进 化';
    const label = e.isNew ? `${baseLabel} · 新` : baseLabel;
    _snapText(ctx, label, r.cx, r.y + 16, r.w - 20);

    // 进化名（窄屏自适应字号，4 字名在 320 宽也放得下）
    const titleSize = Math.min(portrait ? 26 : 34, Math.max(20, w * 0.065));
    ctx.globalAlpha = alpha * ease;
    ctx.save();
    ctx.translate(r.cx, r.cy + 1);
    const pop = reduced ? 1 : 1 + (1 - ease) * 0.14;
    ctx.scale(pop, pop);
    ctx.font = `bold ${titleSize}px ${T.font}`;
    ctx.strokeStyle = tokAlpha(C.inkWash, 0.92);
    ctx.lineWidth = 4;
    ctx.strokeText(e.name, 0, 0, r.w - 22);
    ctx.fillStyle = C.bone;
    _snapText(ctx, e.name, 0, 0, r.w - 22);
    ctx.restore();

    // 形变副标题：点明「看见自己变了」的具体形态
    ctx.globalAlpha = alpha * (reduced ? 1 : clamp01((t - 0.24) / 0.2));
    ctx.fillStyle = T.hudDim;
    ctx.font = `11px ${T.font}`;
    _snapText(ctx, e.morph || '形 态 质 变', r.cx, r.y + r.h - 14, r.w - 20);

    // 跳过提示（关键演出点击任意处可跳过，保留既有契约）
    const cueY = Math.min(h - 14, r.y + r.h + 16);
    ctx.globalAlpha = alpha * 0.52;
    ctx.font = `bold 10px ${T.font}`;
    ctx.strokeStyle = tokAlpha(C.inkWash, 0.8);
    ctx.lineWidth = 3;
    ctx.strokeText('点 击 任 意 处 跳 过', Math.round(r.cx), Math.round(cueY));
    ctx.fillStyle = tokAlpha(C.bone, 0.86);
    _snapText(ctx, '点 击 任 意 处 跳 过', r.cx, cueY);
    ctx.restore();
  }

  // Boss 出场演出：红黑压场 + 警戒横带 + 上涌气泡，标题从下方砸入（与进化的金色定格区分开）
  _renderBossIntro(ctx, w, h, extra) {
    const T = theme();
    const b = this.bossIntro;
    if (!b) return;
    // 撤离最后 10 秒二阶段才触发时不压屏：倒计时和走位优先，血条标题仍会写"二阶段"
    if (b.mode === 'rage' && extra && extra.evacuating && !extra.finished) return;
    // 演出绝不压住高危预警前摇：BOSS 处于 telegraph 时让位给预警扇区/射线
    if (extra && extra.boss && extra.boss.state === 'telegraph') return;
    const lowFx = !!(this.settings && this.settings.reduceFx);
    const t = b.t;
    const short = b.dur < 1.0; // 二阶段转场 0.75s：入场/副标题/规则信号提前到位
    const fadeIn = Math.min(1, t / (short ? 0.08 : 0.22));
    const fadeOut = Math.min(1, Math.max(0, (b.dur - t) / (short ? 0.16 : 0.5)));
    const alpha = Math.min(fadeIn, fadeOut);
    const isRage = b.mode === 'rage';
    const cx = w / 2, cy = h * 0.4;

    ctx.save();
    // 暗场偏红：危险感来自边缘，中心仍留出战场可读性（BOSS 扇形预警必须看得见）
    const darkK = (isRage ? 0.78 : 1) * (lowFx ? 0.58 : 1);
    const g = ctx.createRadialGradient(cx, cy, 40, cx, cy, Math.max(w, h) * 0.66);
    g.addColorStop(0, tokAlpha(C.inkWash, (0.16 * alpha * darkK).toFixed(3)));
    g.addColorStop(0.62, tokAlpha(C.inkWash, (0.44 * alpha * darkK).toFixed(3)));
    g.addColorStop(1, tokAlpha(C.inkWash, (0.68 * alpha * darkK).toFixed(3)));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // 去掉起手全屏红光脉冲，只保留压场暗角与警戒横带

    // 上下警戒横带：细红线 + 向中心方向的一层暗红渐隐
    const pulse = isRage ? 1 : 0.75 + Math.sin(t * 16) * 0.25;
    // 下警戒带要落在 BOSS 血条上方：短屏（h<430）时 0.795h 会压到 y=h-72 的血条与标题
    const by1 = h * 0.205, by2 = Math.min(h * 0.795, h - 96);
    ctx.globalAlpha = alpha * 0.85 * pulse;
    ctx.strokeStyle = b.color;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(w * 0.08, by1);
    ctx.lineTo(w * 0.92, by1);
    ctx.moveTo(w * 0.08, by2);
    ctx.lineTo(w * 0.92, by2);
    ctx.stroke();
    ctx.globalAlpha = alpha * 0.16 * pulse;
    const tg = ctx.createLinearGradient(0, by1, 0, by1 + 46);
    tg.addColorStop(0, tokAlpha(C.cinnabar, 0.9));
    tg.addColorStop(1, tokAlpha(C.cinnabar, 0));
    ctx.fillStyle = tg;
    ctx.fillRect(0, by1, w, 46);
    const bg = ctx.createLinearGradient(0, by2, 0, by2 - 46);
    bg.addColorStop(0, tokAlpha(C.cinnabar, 0.9));
    bg.addColorStop(1, tokAlpha(C.cinnabar, 0));
    ctx.fillStyle = bg;
    ctx.fillRect(0, by2 - 46, w, 46);

    // 上涌气泡：从屏幕底部升起，越往上越淡（"有东西从深处上来"）；低特效减少数量
    const bubbleN = lowFx ? 6 : 22;
    for (let i = 0; i < bubbleN; i++) {
      const seed = (i * 97 % 23) / 23;
      const cycle = ((t * 0.55 + seed) % 1);
      const px = cx + Math.sin(i * 2.7 + t * 0.6) * (70 + seed * w * 0.34);
      const py = h - cycle * h * 0.78;
      ctx.globalAlpha = (1 - cycle) * (lowFx ? 0.3 : 0.42) * alpha;
      ctx.fillStyle = i % 3 === 0 ? C.cinnabar : T.hudDim;
      ctx.beginPath();
      ctx.arc(px, py, 1.2 + seed * 2.4, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // BOSS 半身像：压场虚影，让出场演出不只有文字
    const BOSS_PIC = { reef: 'bossReef', ice: 'bossIce', village: 'bossVillage', graveyard: 'bossGraveyard', trench: 'bossTrench', nest: 'bossNest', beast: 'bossBeast' };
    const pic = extra && extra.images && extra.images.get(BOSS_PIC[b.bossType] || 'bossBeast');
    if (pic) {
      const sz = Math.min(250, Math.max(150, Math.min(w, h) * 0.36));
      ctx.save();
      ctx.globalAlpha = alpha * (lowFx ? 0.22 : 0.38);
      ctx.drawImage(pic, cx - sz / 2, cy - sz / 2 - 8, sz, sz);
      ctx.restore();
    }
    const clamp01 = (v) => Math.max(0, Math.min(1, v));
    const reveal = clamp01((t - (short ? 0.03 : 0.14)) / (short ? 0.12 : 0.3));
    const ease = 1 - Math.pow(1 - reveal, 3);
    const labelA = alpha * clamp01((t - (short ? 0.02 : 0.08)) / (short ? 0.06 : 0.2));
    const subA = alpha * clamp01((t - (short ? 0.14 : 0.62)) / (short ? 0.08 : 0.3));

    // 标签：警示条 + 事件名（深描边保证压在巨兽亮部也读得清）
    ctx.globalAlpha = labelA;
    ctx.font = `bold 11px ${T.font}`;
    const warn = isRage ? `W A R N I N G · ${b.phaseName || '二 阶 段'}` : 'W A R N I N G · 深 海 威 胁';
    ctx.strokeStyle = tokAlpha(C.inkWash, 0.85);
    ctx.lineWidth = 3;
    ctx.strokeText(warn, cx, cy - 58);
    ctx.fillStyle = /巨兽|母巢|风暴|撤离|危险/.test(b.text) ? E1.danger : E1.accent;
    _snapText(ctx, warn, cx, cy - 58);

    // 绰号：在名字上方给一行小字，先把"它是谁"读出来
    if (b.epithet) {
      ctx.globalAlpha = alpha * clamp01((t - 0.24) / 0.3);
      ctx.font = `bold 12px ${T.font}`;
      const epithet = `「 ${b.epithet} 」`;
      ctx.strokeStyle = tokAlpha(C.inkWash, 0.88);
      ctx.lineWidth = 3;
      ctx.strokeText(epithet, cx, cy - 30);
      ctx.fillStyle = /巨兽|母巢|风暴|撤离|危险/.test(b.text) ? E1.danger : E1.accent;
      _snapText(ctx, epithet, cx, cy - 30);
    }

    // 名称从下方砸入，落定时带一次微震（设置「降低震动」时关闭）
    const shake = this._shakeScale() > 0 && t < 0.6 ? Math.sin(t * 58) * (1 - t / 0.6) * 3 : 0;
    ctx.globalAlpha = alpha * ease;
    ctx.save();
    ctx.translate(cx + shake, cy + 8 - (1 - ease) * 26);
    ctx.font = `bold 40px ${T.font}`;
    ctx.strokeStyle = tokAlpha(C.inkWash, 0.92);
    ctx.lineWidth = 5;
    ctx.strokeText(b.name, 0, 0);
    ctx.fillStyle = isRage ? C.cinnabar : C.bone;
    _snapText(ctx, b.name, 0, 0);
    ctx.restore();

    // 分隔线 + 一句话威胁说明（玩家要知道接下来发生什么）
    ctx.globalAlpha = subA;
    ctx.strokeStyle = tokAlpha(C.brassHi, 0.45);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - 118, cy + 42);
    ctx.lineTo(cx + 118, cy + 42);
    ctx.stroke();
    ctx.fillStyle = tokAlpha(C.bone, 0.95);
    ctx.font = `bold 12px ${T.font}`;
    const sub = (isRage ? (b.cue || b.phaseName || '二阶段 · 攻势更急') : b.cue)
      || (b.bossType === 'nest' ? '残骸化作礁石 · 触手封锁海面' : '触手立起成礁 · 三次横扫后力竭');
    // 副标题压在巨兽暖橙亮部上会糊：先垫一条暗底衬，再描边填字
    const tw = ctx.measureText(sub).width;
    const bwid = tw + 22, bhgt = 20;
    ctx.globalAlpha = subA * 0.8;
    ctx.fillStyle = tokAlpha(C.inkWash, 0.92);
    ctx.beginPath();
    const br = 10;
    const bx0 = cx - bwid / 2, by0 = cy + 60 - bhgt / 2;
    ctx.moveTo(bx0 + br, by0);
    ctx.arcTo(bx0 + bwid, by0, bx0 + bwid, by0 + bhgt, br);
    ctx.arcTo(bx0 + bwid, by0 + bhgt, bx0, by0 + bhgt, br);
    ctx.arcTo(bx0, by0 + bhgt, bx0, by0, br);
    ctx.arcTo(bx0, by0, bx0 + bwid, by0, br);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = subA;
    ctx.strokeStyle = tokAlpha(C.inkWash, 0.85);
    ctx.lineWidth = 3;
    ctx.strokeText(sub, cx, cy + 60);
    ctx.fillStyle = C.bone;
    _snapText(ctx, sub, cx, cy + 60);

    // P19-07 二阶段规则层信号：明确写出"招式池切换 + 解锁新招 + 一句话应对"，不是只换色
    if (b.ruleText) {
      const maxW = Math.min(w - 44, 460);
      ctx.font = `bold ${w < 520 ? 11 : 12}px ${T.font}`;
      const lines = this._wrapLines(ctx, b.ruleText, maxW - 20, 3);
      const lineH = 15;
      const panelH = lines.length * lineH + (b.stageText ? 16 : 0) + 12;
      const py0 = cy + 78;
      ctx.globalAlpha = subA * 0.9;
      ctx.fillStyle = tokAlpha(C.inkWash, 0.9);
      ctx.beginPath();
      const rr = 8, pwid = maxW, px0 = cx - pwid / 2;
      ctx.moveTo(px0 + rr, py0);
      ctx.arcTo(px0 + pwid, py0, px0 + pwid, py0 + panelH, rr);
      ctx.arcTo(px0 + pwid, py0 + panelH, px0, py0 + panelH, rr);
      ctx.arcTo(px0, py0 + panelH, px0, py0, rr);
      ctx.arcTo(px0, py0, px0 + pwid, py0, rr);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = b.accent || C.brassHi;
      ctx.fillRect(px0 + 4, py0 + 5, 3, panelH - 10);
      ctx.globalAlpha = subA;
      ctx.fillStyle = b.accent || C.brassHi;
      ctx.textAlign = 'center';
      for (let i = 0; i < lines.length; i++) {
        _snapText(ctx, lines[i], cx, py0 + 8 + i * lineH + 6, maxW - 20);
      }
      if (b.stageText) {
        ctx.fillStyle = tokAlpha(C.bone, 0.86);
        ctx.font = `${w < 520 ? 10 : 11}px ${T.font}`;
        _snapText(ctx, this._clip(ctx, `舞台 · ${b.stageText}`, maxW - 20), cx, py0 + 10 + lines.length * lineH + 5, maxW - 20);
      }
    } else if (b.stageText) {
      // 入场/击杀也把"舞台发生了什么"以一行小字说清，避免只剩名字
      const maxW = Math.min(w - 44, 440);
      ctx.globalAlpha = subA * 0.92;
      ctx.font = `${w < 520 ? 10 : 11}px ${T.font}`;
      ctx.fillStyle = tokAlpha(C.inkWash, 0.78);
      const swid = Math.min(maxW, ctx.measureText(b.stageText).width + 20);
      ctx.fillRect(cx - swid / 2, cy + 76, swid, 18);
      ctx.fillStyle = tokAlpha(C.bone, 0.9);
      _snapText(ctx, this._clip(ctx, `舞台 · ${b.stageText}`, maxW - 12), cx, cy + 85, maxW - 12);
    }
    ctx.restore();
  }

  // 点/小半径是否落在屏幕障碍里（支持 rect / circle / obb）
  _pointBlocked(sx, sy, avoid, pad = 0) {
    if (!avoid || !avoid.length) return false;
    const p = pad || 1;
    for (const s of avoid) {
      if (s.type === 'circle') {
        if (Math.hypot(sx - s.x, sy - s.y) <= s.r + pad) return true;
      } else if (s.type === 'obb') {
        const pt = { type: 'obb', cx: sx, cy: sy, ux: 1, uy: 0, hl: p, hw: p };
        if (_overlapObb(pt, s)) return true;
      } else if (s.type === 'rect') {
        if (sx >= s.x - pad && sx <= s.x + s.w + pad && sy >= s.y - pad && sy <= s.y + s.h + pad) return true;
      }
    }
    return false;
  }

  // 飘字最终屏幕几何：船体净空 → 屏幕障碍避让 → 屏幕边界 → 飘字互不压字
  // 绘制与重叠统计共用这一份布局，保证“测到的”就是“画出来的”。
  floaterLayout(ctx, cam, ship = null, opts = null) {
    const T = theme();
    const o = opts || {};
    const sw = o.w || 0, sh = o.h || 0;
    const zx = sw && cam.viewW ? sw / cam.viewW : 1;
    const zy = sh && cam.viewH ? sh / cam.viewH : 1;
    const avoid = o.avoid || [];
    const shipX = ship ? ship.x - cam.x : null;
    const shipY = ship ? ship.y - cam.y : null;
    const drawOrder = [];
    for (const fl of this.floaters) if (!fl.title) drawOrder.push(fl);
    for (const fl of this.floaters) if (fl.title) drawOrder.push(fl);
    const placed = [];
    const out = [];
    for (const fl of drawOrder) {
      let px = fl.x - cam.x, py = fl.y - cam.y;
      if (shipX != null) {
        const dx = px - shipX, dy = py - shipY;
        const d = Math.hypot(dx, dy);
        if (d < CENTER_FEEDBACK.shipClearR) {
          const ux = d > 0.001 ? dx / d : -0.62;
          const uy = d > 0.001 ? dy / d : -0.78;
          px = shipX + ux * CENTER_FEEDBACK.shipClearR;
          py = shipY + uy * CENTER_FEEDBACK.shipClearR;
        }
      }
      const sc = 1 + (fl.pop || 0);
      const size = fl.size * sc;
      ctx.save();
      ctx.font = `bold ${fl.size}px ${T.font}`;
      const twRaw = ctx.measureText(fl.text).width;
      ctx.restore();
      const tw = twRaw * sc;
      const padX = 4, padY = 3;
      let rect = {
        x: px * zx - tw / 2 - padX,
        y: py * zy - size * 0.92 - padY,
        w: tw + padX * 2,
        h: size * 1.25 + padY * 2,
      };
      if (avoid.length) rect = _pushRectOutOfShapes(rect, avoid);
      if (sw > 0) {
        rect.x = Math.max(4, Math.min(sw - rect.w - 4, rect.x));
        if (sh > 0) rect.y = Math.max(4, Math.min(sh - rect.h - 4, rect.y));
        if (avoid.length) rect = _pushRectOutOfShapes(rect, avoid);
        if (rect.x < 2 || rect.y < 2 || rect.x + rect.w > sw - 2 || (sh && rect.y + rect.h > sh - 2)) continue;
      }
      let hit = false;
      if (avoid.length) {
        for (const s of avoid) {
          if (s.type === 'circle') {
            if (_overlapCircleObb({ x: s.x, y: s.y, r: s.r }, _shapeObb(rect))) { hit = true; break; }
          } else if (_overlapObb(_shapeObb(rect), _shapeObb(s))) { hit = true; break; }
        }
      }
      if (hit) continue;
      // 飘字之间也不互相压字：按顺序上下微调，实在挤不下就本帧不画
      let placedOk = false;
      const baseY = rect.y;
      for (const dy of [0, -(rect.h + 3), rect.h + 3, -2 * (rect.h + 3), 2 * (rect.h + 3), -3 * (rect.h + 3), 3 * (rect.h + 3)]) {
        const cand = { x: rect.x, y: baseY + dy, w: rect.w, h: rect.h };
        if (sh && (cand.y < 2 || cand.y + cand.h > sh - 2)) continue;
        let bad = false;
        for (const p of placed) {
          if (cand.x < p.x + p.w && cand.x + cand.w > p.x && cand.y < p.y + p.h && cand.y + cand.h > p.y) { bad = true; break; }
        }
        if (bad) continue;
        if (avoid.length) {
          for (const s of avoid) {
            if (s.type === 'circle') {
              if (_overlapCircleObb({ x: s.x, y: s.y, r: s.r }, _shapeObb(cand))) { bad = true; break; }
            } else if (_overlapObb(_shapeObb(cand), _shapeObb(s))) { bad = true; break; }
          }
        }
        if (bad) continue;
        rect = cand;
        placedOk = true;
        break;
      }
      if (!placedOk) continue;
      placed.push(rect);
      const cx = rect.x + rect.w / 2;
      const pxLocal = zx ? cx / zx : cx;
      const pyLocal = zy ? (rect.y + size * 0.92 + padY) / zy : rect.y;
      out.push({ fl, rect, px: pxLocal, py: pyLocal, sc, sx: cx, sy: rect.y + rect.h / 2 });
    }
    return out;
  }

  // 世界坐标飘字（需在相机变换内调用）
  // opts: { w, h, avoid:[...] } —— avoid 为屏幕坐标障碍（HUD/摇杆/Boss 预警等）
  renderWorld(ctx, cam, ship = null, opts = null) {
    const T = theme();
    const o = opts || {};
    const sw = o.w || 0, sh = o.h || 0;
    const zx = sw && cam.viewW ? sw / cam.viewW : 1;
    const zy = sh && cam.viewH ? sh / cam.viewH : 1;
    const avoid = o.avoid || [];
    const blocked = (wx, wy) => this._pointBlocked(wx * zx, wy * zy, avoid, 4);
    // 命中冲击火花：按武器的冲击形/颜色绘制（画在鱼之上、BOSS 预警之下）
    const shipSX = ship ? ship.x - cam.x : null;
    const shipSY = ship ? ship.y - cam.y : null;
    for (const im of this.impacts) {
      const px = im.x - cam.x, py = im.y - cam.y;
      if (blocked(px, py)) continue;
      const k = Math.max(0, im.t / im.life);
      const near = (shipSX == null) ? 1 : 0.45 + 0.55 * Math.min(1, Math.hypot(px - shipSX, py - shipSY) / 120);
      const r0 = im.tier >= 2 ? 7 : im.tier === 1 ? 4 : 4;
      const r1 = (im.tier >= 2 ? 19 : im.tier === 1 ? 12 : 12) * (1.15 - k * 0.15);
      const glyph = im.glyph || 'burst';
      const col = im.color || (im.tier >= 2 ? this._col('hit2', T.hudAccent) : this._col('hit1', C.brassHi));
      const lw = im.tier >= 2 ? 2 : 1.6;
      ctx.save();
      ctx.globalAlpha = k * k * near * (im.tier >= 2 ? 0.95 : im.tier === 1 ? 0.72 : 0.68);
      ctx.strokeStyle = col;
      ctx.fillStyle = col;
      ctx.lineWidth = lw;
      ctx.lineCap = 'round';
      if (glyph === 'ring') {
        ctx.beginPath(); ctx.arc(px, py, r0 + (r1 - r0) * (1 - k), 0, Math.PI * 2); ctx.stroke();
        ctx.globalAlpha *= 0.55;
        ctx.beginPath(); ctx.arc(px, py, r0 + (r1 - r0) * (1 - k) * 0.55, 0, Math.PI * 2); ctx.stroke();
      } else if (glyph === 'spiral') {
        for (let i = 0; i < 2; i++) {
          const a0 = im.seed + i * Math.PI + (1 - k) * 2.4;
          ctx.beginPath();
          ctx.arc(px, py, r1 * (0.62 + i * 0.26), a0, a0 + 1.5);
          ctx.stroke();
        }
      } else if (glyph === 'fork') {
        for (let i = 0; i < 3; i++) {
          const a = im.seed + (i - 1) * 0.55;
          ctx.beginPath();
          ctx.moveTo(px + Math.cos(a) * r0, py + Math.sin(a) * r0);
          ctx.lineTo(px + Math.cos(a + 0.22) * (r0 + r1) * 0.5, py + Math.sin(a + 0.22) * (r0 + r1) * 0.5);
          ctx.lineTo(px + Math.cos(a) * r1, py + Math.sin(a) * r1);
          ctx.stroke();
        }
      } else if (glyph === 'shard') {
        for (let i = 0; i < 4; i++) {
          const a = im.seed + i * Math.PI / 2 + 0.4;
          ctx.beginPath();
          ctx.moveTo(px + Math.cos(a) * r0, py + Math.sin(a) * r0);
          ctx.lineTo(px + Math.cos(a) * r1, py + Math.sin(a) * r1);
          ctx.moveTo(px + Math.cos(a + 0.5) * r0 * 1.4, py + Math.sin(a + 0.5) * r0 * 1.4);
          ctx.lineTo(px + Math.cos(a + 0.5) * r1 * 0.75, py + Math.sin(a + 0.5) * r1 * 0.75);
          ctx.stroke();
        }
      } else if (glyph === 'spike' || glyph === 'chevron') {
        for (let i = 0; i < 3; i++) {
          const a = im.seed + (i - 1) * 0.8;
          const tip = glyph === 'spike' ? r1 * 1.25 : r1;
          ctx.beginPath();
          ctx.moveTo(px + Math.cos(a) * r0, py + Math.sin(a) * r0);
          ctx.lineTo(px + Math.cos(a) * tip, py + Math.sin(a) * tip);
          if (glyph === 'chevron') {
            ctx.moveTo(px + Math.cos(a) * r1, py + Math.sin(a) * r1);
            ctx.lineTo(px + Math.cos(a + 0.5) * r1 * 0.72, py + Math.sin(a + 0.5) * r1 * 0.72);
          }
          ctx.stroke();
        }
      } else if (glyph === 'geyser') {
        for (let i = -1; i <= 1; i++) {
          const ox = px + i * 5;
          ctx.beginPath();
          ctx.moveTo(ox, py);
          ctx.lineTo(ox + i * 2, py - r1 * (1 - k * 0.3));
          ctx.stroke();
        }
      } else if (glyph === 'beam') {
        for (let i = -1; i <= 1; i++) {
          const off = i * 4 + Math.sin(im.seed) * 3;
          ctx.beginPath();
          ctx.moveTo(px + off - 6, py - r1 * 0.4);
          ctx.lineTo(px + off + 6, py + r1 * 0.4);
          ctx.stroke();
        }
      } else if (glyph === 'net') {
        for (let i = 0; i < 4; i++) {
          const a = im.seed + i * Math.PI / 4;
          ctx.beginPath();
          ctx.moveTo(px - Math.cos(a) * r0, py - Math.sin(a) * r0);
          ctx.lineTo(px + Math.cos(a) * r1, py + Math.sin(a) * r1);
          ctx.stroke();
        }
      } else if (glyph === 'arc' || glyph === 'lash') {
        for (const s of [-1, 1]) {
          const a0 = im.seed + (s < 0 ? Math.PI * 0.5 : -Math.PI * 0.5);
          ctx.beginPath();
          ctx.arc(px, py, r1 * 0.75, a0, a0 + 1.1);
          ctx.stroke();
        }
      } else if (glyph === 'ember' || glyph === 'splat') {
        const n = glyph === 'ember' ? 4 : 5;
        for (let i = 0; i < n; i++) {
          const a = im.seed + (i / n) * Math.PI * 2;
          const rr = r0 + (r1 - r0) * (0.5 + 0.5 * (1 - k));
          ctx.beginPath();
          ctx.arc(px + Math.cos(a) * rr, py + Math.sin(a) * rr, glyph === 'splat' ? 2.2 : 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        for (let i = 0; i < 6; i++) {
          const a = im.seed + (i * Math.PI) / 3;
          ctx.beginPath();
          ctx.moveTo(px + Math.cos(a) * r0, py + Math.sin(a) * r0);
          ctx.lineTo(px + Math.cos(a) * r1, py + Math.sin(a) * r1);
          ctx.stroke();
        }
      }
      ctx.restore();
    }
    for (const m of this.eliteMarks) {
      const px = m.x - cam.x, py = m.y - cam.y;
      const k = Math.min(1, m.t / m.life);
      ctx.save();
      ctx.strokeStyle = m.color;
      ctx.globalAlpha = (1 - k) * 0.85;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px, py, 16 + k * 48, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = (1 - k) * 0.4;
      ctx.beginPath();
      ctx.arc(px, py, 8 + k * 30, 0, Math.PI * 2);
      ctx.stroke();
      if (m.name) {
        ctx.globalAlpha = Math.min(1, (1 - k) * 1.4);
        ctx.font = `bold 11px ${T.font}`;
        ctx.textAlign = 'center';
        ctx.strokeStyle = tokAlpha(C.inkWash, 0.82);
        ctx.lineWidth = 3;
        ctx.strokeText(`精英 · ${m.name}`, px, py - 32 - k * 12);
        ctx.fillStyle = m.color;
        _snapText(ctx, `精英 · ${m.name}`, px, py - 32 - k * 12);
      }
      ctx.restore();
    }
    // 飘字使用与重叠检测完全相同的最终布局（船体净空 + HUD/摇杆/Boss 预警避让 + 互不压字）
    const layout = this.floaterLayout(ctx, cam, ship, { w: sw, h: sh, avoid });
    for (const item of layout) {
      const fl = item.fl;
      const life = fl.life || CONFIG.feedback.killNumberLife;
      const sc = item.sc;
      ctx.save();
      ctx.globalAlpha = Math.min(1, fl.t / (life * 0.5));
      ctx.fillStyle = fl.color;
      ctx.font = `bold ${fl.size}px ${T.font}`;
      ctx.textAlign = 'center';
      ctx.translate(item.px, item.py);
      if (sc !== 1) ctx.scale(sc, sc);
      // 暴击/称号加一块深色底衬：关键反馈靠「颜色 + 字重 + 底」区分，而不是继续堆白字。
      if (fl.crit || fl.title) {
        const tw = ctx.measureText(fl.text).width;
        const pad = fl.title ? 6 : 4;
        const bx = -tw / 2 - pad, by = -fl.size - 3, bw2 = tw + pad * 2, bh2 = fl.size + 6;
        ctx.fillStyle = fl.title ? tokAlpha(C.inkWash, 0.72) : tokAlpha(C.inkWash, 0.74);
        ctx.beginPath();
        ctx.moveTo(bx + 3, by);
        ctx.arcTo(bx + bw2, by, bx + bw2, by + bh2, 3);
        ctx.arcTo(bx + bw2, by + bh2, bx, by + bh2, 3);
        ctx.arcTo(bx, by + bh2, bx, by, 3);
        ctx.arcTo(bx, by, bx + bw2, by, 3);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = fl.crit ? tokAlpha(C.brassHi, 0.85) : tokAlpha(C.waveHi, 0.5);
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = fl.color;
      }
      // 亮海面：所有飘字都加深色描边（重击更粗），浅色伤害数字不再被水色吞掉
      ctx.lineJoin = 'round';
      ctx.strokeStyle = tokAlpha(C.ink, 0.72);
      ctx.lineWidth = fl.tier >= 2 || fl.crit ? 3 : 2.2;
      ctx.strokeText(fl.text, 0, 0);
      ctx.fillText(fl.text, 0, 0);
      ctx.restore();
    }
  }

  // 重叠检测（只读）：返回本帧伤害数字与 HUD/摇杆/Boss 预警/血条/撤离倒计时的几何重叠清单
  overlapReport(ctx, cam, w, h, ship, extra = null, opts = {}) {
    const avoid = opts.avoid || [];
    const layout = this.floaterLayout(ctx, cam, ship, { w, h, avoid });
    const elements = [];
    for (const it of layout) {
      elements.push({ type: 'rect', x: it.rect.x, y: it.rect.y, w: it.rect.w, h: it.rect.h, tag: 'damage_numbers' });
    }
    const HUD_TAGS = new Set(['health_bar', 'boss_warning', 'evac_countdown', 'joystick']);
    for (const s of avoid) {
      const rawTag = s.tag || 'other';
      // 世界层 Boss 危险区单独归 boss_zone：只检查它和伤害数字的互压，不与屏幕 HUD 互算
      if (rawTag !== 'boss_zone' && !HUD_TAGS.has(rawTag)) continue;
      if (rawTag === 'joystick' && Array.isArray(s.reportShapes)) {
        for (const rs of s.reportShapes) elements.push({ type: rs.type, x: rs.x, y: rs.y, r: rs.r, tag: rawTag });
        continue;
      }
      if (s.type === 'circle') elements.push({ type: 'circle', x: s.x, y: s.y, r: s.r, tag: rawTag });
      else if (s.type === 'obb') elements.push({ type: 'obb', cx: s.cx, cy: s.cy, ux: s.ux, uy: s.uy, hl: s.hl, hw: s.hw, tag: rawTag });
      else elements.push({ type: 'rect', x: s.x, y: s.y, w: s.w, h: s.h, tag: rawTag });
    }
    const overlaps = [];
    const byCat = {};
    for (const e of elements) byCat[e.tag] = (byCat[e.tag] || 0) + 1;
    for (let i = 0; i < elements.length; i++) {
      for (let j = i + 1; j < elements.length; j++) {
        const a = elements[i], b = elements[j];
        if (a.tag === b.tag) continue;
        // boss_zone 只和 damage_numbers 比较（归到 boss_warning 类）
        const aZone = a.tag === 'boss_zone', bZone = b.tag === 'boss_zone';
        if (aZone && b.tag !== 'damage_numbers') continue;
        if (bZone && a.tag !== 'damage_numbers') continue;
        if (_shapesOverlap(a, b)) {
          const ta = aZone ? 'boss_warning' : a.tag;
          const tb = bZone ? 'boss_warning' : b.tag;
          overlaps.push({ a: ta, b: tb });
        }
      }
    }
    // 同类合并便于阅读
    const summary = {};
    for (const o of overlaps) {
      const key = o.a < o.b ? `${o.a}×${o.b}` : `${o.b}×${o.a}`;
      summary[key] = (summary[key] || 0) + 1;
    }
    return {
      viewport: { w, h },
      elements: byCat,
      damageNumbersDrawn: layout.length,
      damageNumbersActive: this.floaters.length,
      overlapCount: overlaps.length,
      byPair: summary,
      overlaps: overlaps.slice(0, 40),
    };
  }

  // BOSS 血条（2:50 深海巨兽上涌时显示；力竭提示贴条）
  // 二阶段（《发售路线图》§3：两个 BOSS 均含二阶段 / 设计文档 §5.4 反馈分层）：
  // 半血刻度 + 暴怒段换色 + 呼吸细边，让"打掉一半"这件事在血条上被看见。
  _renderBossBar(ctx, w, h, extra) {
    const T = theme();
    const b = extra && extra.boss;
    // BOSS 存活时，HUD 进入“战斗焦点”模式：普通事件横幅让位给 BOSS
    this._bossOn = !!b;
    if (!b) return;
    const R = this._bossBarRect(w, h);
    const narrow = R.portrait;
    ctx.save();
    this._plate(ctx, R.x, R.y, R.w, R.h, 0.9, 10);
    // BOSS 名称由玩法层提供（深海巨兽 / 沉船母巢），HUD 不再写死
    const bname = b.name || (b.type === 'nest' ? '沉船母巢' : '深海巨兽');
    const k = Math.max(0, Math.min(1, b.hp / Math.max(1, b.maxHp)));
    // 二阶段阈值以玩法层为准（CONFIG.boss.enrageAt=0.42）；b.enraged 缺失时才退回阈值
    const enrageAt = (CONFIG.boss && CONFIG.boss.enrageAt) || 0.42;
    const rage = b.state !== 'recover' && (b.enraged !== undefined ? !!b.enraged : k <= enrageAt);
    const phaseLabel = (b.tide || b.enraged) ? '狂潮相位' : '二阶段';
    const newMove = b.tide ? (b.tideMoveName || b.tideMove || '') : '';
    // 右侧/左侧留出头像位（竖屏不放头像，把宽度留给血条与招式名）
    const pad = 8;
    let contentX = R.x + pad;
    if (!narrow) {
      const ps = 32, px = R.x + pad, py = R.y + (R.h - ps) / 2;
      const BOSS_PIC = { reef: 'bossReef', ice: 'bossIce', village: 'bossVillage', graveyard: 'bossGraveyard', trench: 'bossTrench', nest: 'bossNest', beast: 'bossBeast' };
      const pic = extra.images && extra.images.get(BOSS_PIC[b.type] || 'bossBeast');
      ctx.save();
      inkCut(ctx, { x: px, y: py, w: ps, h: ps }, 5);
      ctx.fillStyle = tokAlpha(C.ink2, 0.92);
      ctx.fill();
      if (pic) {
        ctx.save();
        inkCut(ctx, { x: px, y: py, w: ps, h: ps }, 5);
        ctx.clip();
        ctx.drawImage(pic, px, py, ps, ps);
        ctx.restore();
      }
      ctx.strokeStyle = b.state === 'recover' ? C.brass : tokAlpha(C.cinnabarHi, 0.82);
      ctx.lineWidth = 1.3;
      inkCut(ctx, { x: px + 0.5, y: py + 0.5, w: ps - 1, h: ps - 1 }, 5);
      ctx.stroke();
      brassNail(ctx, px + 4, py + 4, 1.3, { alpha: 0.9 });
      ctx.restore();
      contentX = px + ps + 8;
    }
    const contentW = R.x + R.w - pad - contentX;
    const titleY = R.y + 7;
    const tagH = 18;
    const pctText = b.state === 'recover' ? '' : `${Math.ceil(k * 100)}%`;
    ctx.font = `bold 11px ${T.font}`;
    const pctW = pctText ? Math.ceil(ctx.measureText(pctText).width) + 8 : 0;
    let title = b.state === 'recover' ? `${bname} · 力竭 · 贴身输出`
      : rage ? `${bname} · ${phaseLabel}${newMove ? ` · 新招【${newMove}】` : ''}`
        : bname;
    ctx.font = `bold 11px ${T.font}`;
    title = this._clip(ctx, title, Math.max(60, contentW - pctW - 8));
    const tagW = Math.min(contentW - pctW - 4, Math.max(72, Math.ceil(ctx.measureText(title).width) + 18));
    this._paperTag(ctx, contentX, titleY, tagW, tagH, {
      fill: b.state === 'recover' ? C.paperHi : C.paper,
      stroke: rage ? tokAlpha(C.cinnabar, 0.9) : tokAlpha(C.paperShadow, 0.95),
      accent: b.state === 'recover' ? C.brass : (rage ? C.cinnabar : C.brassDim),
    });
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = rage && b.state !== 'recover' ? C.cinnabarHi : C.bone;
    ctx.font = `bold 11px ${T.font}`;
    _snapText(ctx, title, contentX + 10, titleY + tagH / 2 + 0.5, tagW - 14);
    if (pctText) {
      ctx.textAlign = 'right';
      ctx.fillStyle = rage ? C.cinnabarHi : C.brassHi;
      ctx.font = `bold 12px ${T.font}`;
      _snapText(ctx, pctText, R.x + R.w - pad, titleY + tagH / 2 + 0.5);
    }
    // 分段血条：黄铜框 + 4 段 + 底部刻度；崩一段即一次阶段推进
    const bx = contentX, by = R.y + R.h - 20, bw = contentW, bh2 = 9;
    inkCut(ctx, { x: bx - 2, y: by - 2, w: bw + 4, h: bh2 + 4 }, 3);
    ctx.fillStyle = C.ink;
    ctx.fill();
    ctx.strokeStyle = tokAlpha(C.brass, 0.82);
    ctx.lineWidth = 1.1;
    ctx.stroke();
    const segN = 4, segGap = 2;
    const segW = (bw - segGap * (segN - 1)) / segN;
    // P21-08 Boss 受击条：掉血后留一截骨白拖尾（hpLag 在玩法层衰减），再被主色追上
    const lagK = Math.max(k, Math.min(1, (b.hpLag != null ? b.hpLag : b.hp) / Math.max(1, b.maxHp)));
    const hurtK = Math.max(0, Math.min(1, b.hurtK || 0));
    for (let i = 0; i < segN; i++) {
      const sx = bx + i * (segW + segGap);
      const fillK = Math.max(0, Math.min(1, k * segN - i));
      const lagFillK = Math.max(0, Math.min(1, lagK * segN - i));
      ctx.fillStyle = tokAlpha(C.ink2, 0.88);
      ctx.fillRect(sx, by, segW, bh2);
      if (lagFillK > fillK) {
        ctx.fillStyle = tokAlpha(C.bone, 0.82);
        ctx.fillRect(sx + segW * fillK, by, segW * (lagFillK - fillK), bh2);
      }
      if (fillK > 0) {
        ctx.fillStyle = b.state === 'recover' ? C.brass : (rage ? C.cinnabarHi : C.cinnabar);
        ctx.fillRect(sx, by, segW * fillK, bh2);
        ctx.fillStyle = tokAlpha(C.bone, 0.22);
        ctx.fillRect(sx, by, segW * fillK, 1.2);
      }
    }
    if (hurtK > 0.02) {
      ctx.save();
      ctx.globalAlpha = 0.35 + 0.55 * hurtK;
      ctx.strokeStyle = C.bone;
      ctx.lineWidth = 1.6;
      inkCut(ctx, { x: bx - 3, y: by - 3, w: bw + 6, h: bh2 + 6 }, 4);
      ctx.stroke();
      ctx.restore();
    }
    // 黄铜刻度：甲板量尺读血
    brassTicks(ctx, bx + 2, by + bh2 + 2, bw - 4, 10, { dir: 'down', len: 3, alpha: 0.5 });
    // 暴怒刻度：与玩法层 enrageAt 对齐（0.42）
    ctx.fillStyle = tokAlpha(C.brassHi, 0.72);
    ctx.fillRect(bx + bw * enrageAt - 0.5, by - 2, 1.4, bh2 + 4);
    if (rage) {
      ctx.save();
      ctx.globalAlpha = 0.35 + 0.3 * Math.sin(this.time * 6);
      ctx.strokeStyle = C.cinnabarHi;
      ctx.lineWidth = 1.2;
      inkCut(ctx, { x: bx - 2, y: by - 2, w: bw + 4, h: bh2 + 4 }, 3);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  // P21-08 潮涌 HUD 计量：右侧边栏的 10 格刻度条（非全屏圆环/弹窗，低端也只靠刻度与文字可读）。
  // 进度 = 2.8s 窗口内连杀数 / 10；触发后切换为剩余秒数条；冷却中显示退潮读秒。
  _renderSurge(ctx, w, anchor, extra) {
    const s = extra && extra.surge;
    this._comboScreen = null;
    this._surgeScreen = null;
    if (!s || !anchor) return;
    const T = theme();
    const lowFx = this.effectsLevel === 'low';
    const active = s.active || (s.activeT || 0) > 0;
    const cooling = !active && (s.cd || 0) > 0;
    const meter = Math.max(0, Math.min(1, (s.meter || 0) / Math.max(1, s.threshold || 10)));
    const shown = active || cooling || (s.meter || 0) > 0 || this.surgeFlash > 0;
    if (!shown) return;
    const bw = 126, bh = 34;
    const x = anchor.x - bw, y = anchor.y - bh / 2;
    const T2 = theme();
    const cfg = CONFIG.surge || {};
    const threshold = s.threshold || cfg.threshold || 10;
    const dur = Math.max(0.01, s.duration || cfg.duration || 3.8);
    ctx.save();
    ctx.globalAlpha = 0.96;
    // 纸面墨底：与右侧小地图/击杀流同一纸签语言
    inkCut(ctx, { x, y, w: bw, h: bh }, 5);
    ctx.fillStyle = tokAlpha(C.ink2, 0.9);
    ctx.fill();
    ctx.strokeStyle = active ? C.brassHi : tokAlpha(C.brass, 0.55);
    ctx.lineWidth = active ? 1.6 : 1;
    ctx.stroke();
    // 文案
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = `bold 10px ${T2.font}`;
    const label = active ? `潮涌 · ${Math.max(0, s.activeT || 0).toFixed(1)}s`
      : cooling ? `退潮 · ${Math.max(0, s.cd || 0).toFixed(1)}s`
        : `潮涌 ${Math.min(threshold, s.meter || 0)}/${threshold}`;
    ctx.fillStyle = active ? C.bone : cooling ? C.boneDim : C.brassHi;
    _snapText(ctx, label, x + 8, y + 11);
    // 右上：本局次数 ×n/3
    ctx.textAlign = 'right';
    ctx.fillStyle = tokAlpha(C.bone, 0.68);
    ctx.font = `bold 9px ${T2.font}`;
    _snapText(ctx, `×${s.count || 0}/${s.max || 3}`, x + bw - 8, y + 11);
    // 计时/计量条：10 格刻度（低端仍画刻度，只省渐变）
    const gx = x + 8, gy = y + 19, gw = bw - 16, gh = 8;
    const pips = 10;
    const gap = 2;
    const pw = (gw - gap * (pips - 1)) / pips;
    const fillN = active ? (s.activeT || 0) / dur : meter;
    for (let i = 0; i < pips; i++) {
      const px = gx + i * (pw + gap);
      ctx.fillStyle = tokAlpha(C.ink, 0.85);
      ctx.fillRect(px, gy, pw, gh);
      const segK = Math.max(0, Math.min(1, fillN * pips - i));
      if (segK > 0) {
        ctx.fillStyle = active ? C.brassHi : (cooling ? tokAlpha(C.boneDim, 0.35) : C.wave);
        ctx.fillRect(px, gy, pw * segK, gh);
      }
    }
    // 潮涌触发瞬间：在计量条上方弹一枚小纸签（不占屏幕中心）
    if (this.surgeFlash > 0) {
      const fa = Math.min(1, this.surgeFlash / 0.2) * Math.min(1, (1 - this.surgeFlash) / 0.15 + 0.25);
      const fw = 62, fx = x + bw - fw, fy = y - 19;
      ctx.globalAlpha = Math.max(0, fa) * 0.96;
      inkCut(ctx, { x: fx, y: fy, w: fw, h: 17 }, 4);
      ctx.fillStyle = tokAlpha(C.ink2, 0.94);
      ctx.fill();
      ctx.strokeStyle = tokAlpha(C.brassHi, 0.85);
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = C.brassHi;
      ctx.font = `bold 10px ${T2.font}`;
      ctx.textAlign = 'center';
      _snapText(ctx, '潮 涌 ！', fx + fw / 2, fy + 9);
    }
    ctx.restore();
    this._surgeScreen = { x, y: y - (this.surgeFlash > 0 ? 19 : 0), w: bw, h: bh + (this.surgeFlash > 0 ? 19 : 0) };
  }

  // P21-08 屏幕边缘潮涌反馈：只画四边贴边水线/刻度，不做全屏圆环/闪白；低端仅保留两条平色边。
  _renderSurgeEdge(ctx, w, h, extra) {
    const s = extra && extra.surge;
    const activeK = s && (s.activeT || 0) > 0 ? Math.min(1, (s.activeT || 0) / 0.35) : 0;
    const k = Math.max(activeK, this.surgeEdge * 0.85);
    if (k <= 0.01) return;
    const lowFx = this.effectsLevel === 'low';
    const t = this.time || 0;
    const a = (0.10 + 0.07 * Math.sin(t * 5.2)) * k;
    ctx.save();
    if (lowFx) {
      ctx.fillStyle = tokAlpha(C.wave, Math.min(0.20, a * 1.1));
      ctx.fillRect(0, 0, w, 3);
      ctx.fillRect(0, h - 3, w, 3);
      ctx.restore();
      return;
    }
    // 四边渐变带（向中心衰减到透明，不遮战斗中心）
    const gTop = ctx.createLinearGradient(0, 0, 0, Math.min(70, h * 0.16));
    gTop.addColorStop(0, tokAlpha(C.wave, Math.min(0.30, a * 1.35)));
    gTop.addColorStop(1, tokAlpha(C.wave, 0));
    ctx.fillStyle = gTop;
    ctx.fillRect(0, 0, w, Math.min(70, h * 0.16));
    const gBot = ctx.createLinearGradient(0, h, 0, h - Math.min(70, h * 0.16));
    gBot.addColorStop(0, tokAlpha(C.brass, Math.min(0.24, a * 1.15)));
    gBot.addColorStop(1, tokAlpha(C.brass, 0));
    ctx.fillStyle = gBot;
    ctx.fillRect(0, h - Math.min(70, h * 0.16), w, Math.min(70, h * 0.16));
    // 左右贴边潮线（每边 3 段短弧，像浪贴着屏幕边缘）
    ctx.strokeStyle = tokAlpha(C.brassHi, Math.min(0.42, a * 2.0));
    ctx.lineWidth = 1.4;
    for (let row = 0; row < 3; row++) {
      const yBase = h * (0.26 + row * 0.24);
      for (const side of [0, 1]) {
        const x0 = side ? 0 : w;
        const dir = side ? 1 : -1;
        ctx.beginPath();
        for (let i = 0; i <= 24; i++) {
          const px = x0 + dir * i * 1.6;
          const py = yBase + Math.sin(i * 0.52 + t * 4.2 + row * 1.7 + side * 1.1) * 3.2;
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // 连杀不再常驻画面中心：
  //   ① 跨档瞬间（10/25/50）只在顶部中央闪一次大字；
  //   ② 平时收进右侧边栏的小徽章，边栏位置由调用方给（anchor）。
  _renderCombo(ctx, w, anchor = null) {
    const T = theme();
    this._comboScreen = null;
    if (this.hideBanner || this.evo) return;
    const hot = this.combo >= 10;
    const fury = this.combo >= 25;
    const myth = this.combo >= 50;
    const label = myth ? '无双' : fury ? '屠戮' : hot ? '血战' : '连杀';
    // ① 跨档瞬间：一次 0.9s 的中心大字，随后彻底消失
    if (this.comboFlash > 0) {
      const a = Math.min(1, this.comboFlash / 0.18) * Math.min(1, (0.9 - this.comboFlash) / 0.12);
      const fy = anchor && anchor.flashY != null ? anchor.flashY : 60;
      const scale = 1 + this.comboFlash * 0.10;
      ctx.save();
      ctx.globalAlpha = Math.max(0, a);
      ctx.translate(w / 2, fy);
      ctx.scale(scale, scale);
      ctx.textAlign = 'center';
      ctx.font = `bold 21px ${T.font}`;
      const text = `${this.comboFlashLabel} ×${this.comboTier}`;
      const tw = ctx.measureText(text).width;
      ctx.fillStyle = E1.bg;
      ctx.fillRect(-tw / 2 - 14, -15, tw + 28, 28);
      ctx.strokeStyle = myth ? E1.danger : E1.paperA(0.8);
      ctx.lineWidth = 1.6;
      ctx.strokeRect(-tw / 2 - 13.5, -14.5, tw + 27, 27);
      ctx.fillStyle = E1.paper;
      _snapText(ctx, text, 0, 7);
      ctx.restore();
    }
    // ② 常驻数字：只在右侧边栏，不进入船体/敌人所在的中心区域
    if (this.combo < 3 || !anchor) { this._comboScreen = null; return; }
    const pop = 1 + this.comboPop * 0.10;
    const fade = Math.min(1, this.comboT * 2.5);
    ctx.save();
    ctx.globalAlpha = fade * 0.96;
    ctx.translate(anchor.x, anchor.y);
    ctx.scale(pop, pop);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.font = `bold 11px ${T.font}`;
    const text = `${label} ×${this.combo}`;
    const tw = ctx.measureText(text).width;
    const bw = tw + 18, bh = 19;
    ctx.fillStyle = myth ? E1.dangerA(0.22) : fury ? E1.dangerA(0.16) : hot ? E1.paperA(0.12) : tokAlpha(C.ink2, 0.86);
    ctx.fillRect(-bw, -bh / 2, bw, bh);
    ctx.strokeStyle = myth ? E1.danger : hot ? E1.paperA(0.6) : E1.line;
    ctx.lineWidth = myth ? 1.6 : 1;
    ctx.strokeRect(-bw + 0.5, -bh / 2 + 0.5, bw - 1, bh - 1);
    ctx.fillStyle = myth ? E1.danger : hot ? E1.paper : E1.accent;
    _snapText(ctx, text, -9, 1);
    const k = Math.max(0, this.comboT / FEEL.combo.window);
    ctx.fillStyle = myth ? E1.danger : hot ? E1.paperA(0.72) : E1.accentA(0.6);
    ctx.fillRect(-bw + 1, bh / 2 - 2, (bw - 2) * k, 1.5);
    this._comboScreen = { x: anchor.x - bw, y: anchor.y - bh / 2, w: bw, h: bh };
    ctx.restore();
  }

  // 击杀流：小地图下方竖排，只留最近数条；纸签 + 纸墨字，色标靠左侧细条（不靠字色）
  _renderKillFeed(ctx, w, top = 219, rightX = w - 24) {
    if (!this.feed.length || this.hideBanner || this.evo || this.bossIntro || this._bossOn) return;
    const T = theme();
    const portrait = w < 520;
    const feedSize = portrait ? 12 : 11;
    const feedRowH = portrait ? 23 : 20;
    ctx.save();
    ctx.textAlign = 'right';
    let y = top;
    for (let i = this.feed.length - 1; i >= 0; i--) {
      const it = this.feed[i];
      const a = Math.min(1, it.t / 0.35);
      ctx.globalAlpha = a * 0.96;
      ctx.font = `bold ${feedSize}px ${T.font}`;
      const tw = ctx.measureText(it.text).width;
      this._paperTag(ctx, rightX + 2 - tw - 12, y - feedSize / 2 - 1, tw + 16, feedRowH - 2, {
        accent: it.color,
      });
      ctx.fillStyle = C.bone;
      ctx.textAlign = 'right';
      _snapText(ctx, it.text, rightX, y);
      y += feedRowH;
    }
    ctx.restore();
  }

  // 连杀结束：短暂结算文字，不占用顶部横幅
  _renderStreakEnd(ctx, w, h) {
    const s = this.streakEnd;
    if (!s || this.evo) return;
    const T = theme();
    const a = Math.min(1, s.t / 0.4) * Math.min(1, (s.dur - s.t) / 0.3);
    ctx.save();
    ctx.globalAlpha = Math.max(0, a);
    ctx.textAlign = 'center';
    ctx.font = `bold 13px ${T.font}`;
    ctx.fillStyle = s.boss ? C.bone : C.bone;
    const raw = s.boss
      ? `处决 · ${s.name ? `${s.name}沉没` : '巨兽沉没'}`
      : `连杀终结 ×${s.n} · 本段最高 ×${s.best}`;
    // 同样是固定居中文字：数字变大时也不能顶出 16px 安全边距。
    const txt = this._clip(ctx, raw, w - 32);
    const tw = ctx.measureText(txt).width;
    this._paperTag(ctx, w / 2 - tw / 2 - 14, h * 0.70 - 14, tw + 28, 22, {
      fill: s.boss ? C.paperHi : C.paper, accent: s.boss ? C.cinnabar : C.brassDim,
    });
    ctx.fillStyle = C.bone;
    _snapText(ctx, txt, w / 2 + 4, h * 0.70 - 2);
    ctx.restore();
  }

  _renderBanner(ctx, w, h) {
    const T = theme();
    const bossBanner = !!(this.banner && /巨兽|母巢|风暴|撤离|危险|BOSS|WARNING|狂潮|沉船|海妖|巨鲸|裂谷|礁壳|渔获|威胁/.test(this.banner.text || ''));
    if ((this.hideBanner && !bossBanner) || this.evo || this.bossIntro || this.intro) return;
    const b = this.banner;
    if (!b) return;
    // BOSS 存活期间只留 BOSS/撤离相关横幅，避免“风暴来袭”等抢焦点
    if (this._bossOn && !/(巨兽|母巢|力竭|撤离|狂潮|沉船|珊瑚|巨鲸|海妖|裂谷|礁壳|吸力|破冰|铁链|渔村|缝合)/.test(b.text)) return;
    const dur = b.dur || 2.6;
    const a = Math.min(1, b.t / 0.5) * Math.min(1, (dur - b.t) / 0.3);
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, a));
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // 贴顶窄条：竖屏允许两行，左右各留 16px 安全边距；仍不进入战斗区中部。
    const portrait = w < 520;
    const isTip = !!b.tip;
    let maxLines = portrait ? 2 : 1;
    let maxTextW = Math.max(120, w - 32);
    let maxBoxW = w - 32;
    let cx = w / 2;
    const L = this._lastLayout && this._lastLayout.L;
    let by = this.modalCompact ? (w < 520 ? 58 : 40) : this._topBannerY(w, L);
    // P20-09 新手引导纸签：竖屏放到左侧构筑/道具之下；横屏只占左右 HUD 之间的中缝，不遮血条/摇杆/动作键。
    if (isTip && !this.modalCompact) {
      maxLines = 2;
      if (portrait) {
        maxBoxW = Math.max(160, w - 32);
        maxTextW = Math.max(120, maxBoxW - 32);
        cx = w / 2;
        by = Math.max(this._topBannerY(w, L), (L ? L.leftBottom + 12 : 0));
      } else {
        const leftEdge = L ? L.bx + L.leftW + 10 : 16;
        const rightEdge = L ? L.rc.panelX - 10 : w - 16;
        const gapW = Math.max(180, rightEdge - leftEdge);
        maxBoxW = gapW;
        maxTextW = Math.max(120, gapW - 28);
        cx = (leftEdge + rightEdge) / 2;
        by = 12;
      }
    }
    // 统一左右安全边距；文案按实际像素宽度折行，不再靠固定居中硬顶出屏。
    let bfs = Math.max(10, Math.round((portrait ? 10 : 12) * this._scale()));
    ctx.font = `bold ${bfs}px ${T.font}`;
    let lines = this._wrapLines(ctx, b.text, maxTextW, maxLines);
    while (bfs > 10 && lines.some((ln) => ctx.measureText(ln).width > maxTextW)) {
      bfs--;
      ctx.font = `bold ${bfs}px ${T.font}`;
      lines = this._wrapLines(ctx, b.text, maxTextW, maxLines);
    }
    const lh = bfs + 4;
    const bh = lines.length * lh + 8;
    const tw = Math.max(...lines.map((ln) => ctx.measureText(ln).width));
    const bw = Math.min(maxBoxW, tw + 32);
    const bx = cx - bw / 2;
    const dangerBanner = /巨兽|母巢|风暴|撤离|危险/.test(b.text);
    this._paperTag(ctx, bx, by, bw, bh, {
      fill: dangerBanner ? C.paperHi : C.paper,
      stroke: dangerBanner ? tokAlpha(C.cinnabar, 0.9) : tokAlpha(C.paperShadow, 0.95),
      accent: isTip ? C.brass : (dangerBanner ? C.cinnabar : C.brassDim),
    });
    if (isTip && bw >= 64) {
      brassTicks(ctx, bx + 10, by + bh - 2, bw - 20, Math.max(4, Math.min(10, Math.floor(bw / 36))), {
        dir: 'up', len: 2.4, alpha: 0.42,
      });
    }
    this._lastBannerRect = { x: bx, y: by, w: bw, h: bh, tip: isTip, text: b.text || '' };
    ctx.fillStyle = dangerBanner ? C.cinnabarHi : C.bone;
    for (let i = 0; i < lines.length; i++) {
      _snapText(ctx, lines[i], cx + 4, by + 4 + lh * i + lh / 2);
    }
    ctx.restore();
  }

  // 双人镜像 HUD：左右各一套血条/经验/构筑，中央只保留团队信息
  renderCoop(ctx, w, h, players, mapGen, shark, extra) {
    const T = theme();
    const f = CONFIG.feedback;
    for (const p of players) this._checkEvoReady(p.weapons, p.id);
    const va = extra && extra.light ? f.vignetteAlpha * 0.42 : f.vignetteAlpha;
    const vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.38, w / 2, h / 2, Math.max(w, h) * 0.72);
    vg.addColorStop(0, tokAlpha(C.inkWash, 0));
    vg.addColorStop(1, tokAlpha(C.inkWash, va));
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
    this._renderAnomalyOverlay(ctx, w, h);

    const narrowCoop = w < 520;
    for (const p of players) {
      const right = p.id === 1;
      const bw = Math.min(154, Math.floor((w - 56) / 2));
      const bx = right ? w - 16 - bw : 16, by = 18;
      const color = right ? E1.paper : E1.accent;
      const hpK = Math.max(0, p.ship.hp / p.ship.maxHp);
      const lowHp = !p.wreck && hpK <= 0.35;
      ctx.save();
      // 低血脉冲（§5.4/§9.2）：双人时也能一眼看出哪条船先撑不住
      if (lowHp) ctx.globalAlpha = 0.62 + 0.38 * Math.sin(this.time * 8);
      GaugeBar(ctx, { x: bx - 2, y: by - 2, w: bw + 4, h: 12 }, {
        value: hpK, fill: p.wreck ? C.cinnabar : hpK > 0.35 ? (right ? C.brass : C.wave) : C.cinnabar,
        danger: hpK <= 0.35, ticks: 8, frame: true, frameAlpha: 0.9, frameWidth: 1.2, hi: C.bone,
      });
      ctx.restore();
      const xpK = Math.max(0, Math.min(1, p.xp / Math.max(1, p.nextXp)));
      GaugeBar(ctx, { x: bx - 2, y: by + 13, w: bw + 4, h: 5 }, {
        value: xpK, fill: C.brass, ticks: 8, frame: true, frameAlpha: 0.78, frameWidth: 1, hi: C.brassHi,
      });

      ctx.textAlign = right ? 'right' : 'left';
      const tx = right ? bx + bw : bx;
      ctx.font = `bold 13px ${T.font}`;
      this._readable(ctx, `P${p.id + 1} · Lv ${p.level} · ${Math.round(hpK * 100)}%`, tx, by + 38,
        p.wreck || lowHp ? HUD_BRIGHT.danger : HUD_BRIGHT.ink);
      ctx.font = `11px ${T.font}`;
      const wv = p.weapons;
      const bp = [`炮${wv.broadside}`];
      for (const [k, label] of BUILD_STRIP) {
        if (k !== 'broadside' && wv[k] > 0) bp.push(`${label}${wv[k]}`);
      }
      const anyEvo = EVO_STATES.some((k) => p[k] && p[k].evolved);
      const build = `${bp.join(' ')}${anyEvo ? '  [进化]' : ''}`;
      const rp = Math.max(0, Math.min(1, p.rescueProgress || 0));
      const wreckText = rp > 0 ? `救援中 ${Math.round(rp * 100)}%` : '残骸 · 等待队友救援';
      this._readable(ctx, p.wreck ? wreckText : this._clip(ctx, build, bw - 4), tx, by + 55,
        p.wreck ? HUD_BRIGHT.danger : HUD_BRIGHT.inkSoft);
      // 救援进度条（§9.2 救援）：靠近残骸长按期间实时可见，镜像方向随玩家
      if (p.wreck) {
        ctx.fillStyle = T.hudPanel;
        ctx.fillRect(bx, by + 61, bw, 3);
        ctx.fillStyle = rp > 0 ? C.brass : T.hudAccentA(0.5);
        ctx.fillRect(right ? bx + bw * (1 - rp) : bx, by + 61, bw * rp, 3);
      }

      // 三个技能/构筑方章：舷炮、船首弩、风帆，沿屏幕左右镜像排列（木刻线描，不用圆团/位图）
      const kinds = ['broadside', 'ballista', 'sail'];
      const glyphs = { broadside: '炮', ballista: '弩', sail: '帆' };
      for (let i = 0; i < kinds.length; i++) {
        const kind = kinds[i];
        const ix = right ? w - 38 - i * 36 : 38 + i * 36;
        const iy = h - 76;
        ctx.save();
        ctx.globalAlpha = p.wreck ? 0.25 : 0.9;
        inkCut(ctx, { x: ix - 15, y: iy - 15, w: 30, h: 30 }, 4);
        ctx.fillStyle = C.ink2;
        ctx.fill();
        ctx.strokeStyle = tokAlpha(C.brass, 0.68);
        ctx.lineWidth = 1;
        ctx.stroke();
        if (hasSvgIcon(kind)) {
          drawSvgIcon(ctx, kind, ix, iy, 20, right ? C.brassHi : C.bone);
        } else {
          ctx.fillStyle = right ? C.brassHi : C.bone;
          ctx.font = `bold 13px ${T.font}`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          _snapText(ctx, glyphs[kind] || '·', ix, iy + 1);
        }
        ctx.fillStyle = right ? C.brassHi : C.bone;
        ctx.font = `bold 10px ${FONT.data}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        _snapText(ctx, `${p.weapons[kind]}`, ix, iy + 21);
        ctx.restore();
      }
    }

    // 团队击杀与计时：窄屏下移到双方血条下方，避免与左右血条相撞
    const teamY = narrowCoop ? 86 : 28;
    ctx.textAlign = 'center';
    ctx.font = `bold 16px ${T.font}`;
    this._readable(ctx, `击杀 ${extra.kills}`, w / 2, teamY, HUD_BRIGHT.ink);
    const mm = Math.floor(extra.time / 60), ss = Math.floor(extra.time % 60);
    ctx.font = `12px ${T.font}`;
    this._readable(ctx, `${mm}:${ss.toString().padStart(2, '0')} · ${extra.phase}`, w / 2, teamY + (narrowCoop ? 18 : 19), HUD_BRIGHT.inkSoft);

    if (extra.evacuating && !extra.finished) {
      ctx.font = `bold 27px ${T.font}`;
      this._readable(ctx, `撤离 ${Math.ceil(extra.remain)}`, w / 2, teamY + (narrowCoop ? 50 : 52), HUD_BRIGHT.accent);
    }

    this._renderBossBar(ctx, w, h, extra);
    this._renderBanner(ctx, w, h);
    this._renderCombo(ctx, w, { x: w - 20, y: 104, flashY: 104 });
    this._renderKillFeed(ctx, w, 128 + Math.round(148 * CONFIG.world.height / CONFIG.world.width) + 12);
    this._renderStreakEnd(ctx, w, h);
    this._renderActionLabelBacking(ctx, w, h, players.length);
    for (const p of players) this._renderSkill(ctx, w, h, p.id, p.skill, players.length, p.wreck);
    if (players[0] && !players[0].wreck) this._renderBuffBars(ctx, 20, 122, players[0].buffs);
    // 双人：P2 的救生筏/声呐剩余时间同样要可见（此前只画了 P1 的）
    // 右对齐到小地图左侧，避免压住小地图与 P2 道具槽
    if (players[1] && !players[1].wreck) this._renderBuffBars(ctx, w - 286, 122, players[1].buffs);
    this._renderCoopStatus(ctx, w, h, players, extra);

    this._renderMinimap(ctx, w, players[0].ship, mapGen, players.map((p) => p.ship), 128, extra, players.map((p) => !!p.wreck));

    if (extra.race) {
      const left = extra.race.buildEnd - extra.time;
      this._readable(ctx, left > 0 ? `建设期 ${Math.ceil(left)}s · 互不伤害` : '决战 · 风暴收缩中', w / 2, h - 14,
        left > 0 ? HUD_BRIGHT.inkSoft : HUD_BRIGHT.danger);
    } else {
      const ropeLen = extra.ropeLength || 1;
      const k = Math.max(0, Math.min(1, extra.ropeDistance / ropeLen));
      const cells = 10, filled = Math.round(k * cells);
      const gauge = '■'.repeat(filled) + '□'.repeat(cells - filled);
      const tense = extra.ropeDistance > extra.ropeLength;
      const warn = extra.ropeDistance > extra.ropeLength * 0.88;
      const ropeTxt = `${tense ? '缆绳绷紧' : warn ? '缆绳将满' : '缆绳'} ${gauge} ${Math.round(extra.ropeDistance)}/${extra.ropeLength}`;
      this._readable(ctx, ropeTxt, w / 2, h - 5,
        tense ? HUD_BRIGHT.danger : warn ? HUD_BRIGHT.accent : HUD_BRIGHT.inkSoft);
    }
    this._renderAnomalyBadge(ctx, w, h, true);
    this._renderOverlay(ctx, w, h, extra);
  }

  // 双人协作状态（§9.2 绳距/救援）：绳距条 + 沉船救援提示，只读 extra/players 已有字段
  _renderCoopStatus(ctx, w, h, players, extra) {
    const T = theme();
    if (!extra) return;
    const wrecked = players.filter((p) => p.wreck);
    if (wrecked.length && !extra.finished && players.some((p) => !p.wreck)) {
      const rp = Math.max(...wrecked.map((p) => Math.max(0, Math.min(1, p.rescueProgress || 0))));
      ctx.save();
      ctx.globalAlpha = 0.72 + 0.28 * Math.sin(this.time * 7);
      ctx.textAlign = 'center';
      ctx.font = `bold 12px ${T.font}`;
      this._readable(ctx, rp > 0 ? `救援中 ${Math.round(rp * 100)}% · 保持靠近` : '队友沉船 · 靠近残骸长按救援',
        w / 2, extra.evacuating ? 108 : 66, HUD_BRIGHT.danger);
      ctx.restore();
    }
  }

  // ── P19-06 潮汐异象：HUD 专属图标 + 入场一句话 + 暂停可查 + 沉雾高亮 ──
  _anomalyGeometry(w, h, coop) {
    const portrait = w < 520;
    if (coop) return { x: 16, y: portrait ? 92 : 88, maxW: portrait ? 132 : 190 };
    // 排在左侧构筑与 buff 纸签之下，避开船徽/道具槽；仍不进战斗中心
    const LL = this._lastLayout && this._lastLayout.L;
    const y = LL ? LL.leftBottom + 8 : (portrait ? 276 : 296);
    return { x: portrait ? 12 : 16, y, maxW: portrait ? Math.min(200, w - 24) : 200 };
  }

  _drawAnomalyIcon(ctx, id, x, y, size, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size / 24, size / 24);
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 1.9;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (id === 'reverseTide') {
      for (let k = 0; k < 3; k++) {
        const yy = 6 + k * 5;
        ctx.beginPath();
        ctx.moveTo(2, yy);
        ctx.quadraticCurveTo(7, yy - 3, 12, yy);
        ctx.quadraticCurveTo(17, yy + 3, 21, yy);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(14, 13);
      ctx.lineTo(21, 14);
      ctx.lineTo(16, 19);
      ctx.stroke();
    } else if (id === 'thunderstorm') {
      ctx.beginPath();
      ctx.arc(8, 9, 4.4, Math.PI * 0.9, Math.PI * 1.9);
      ctx.arc(14, 9, 5, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(13, 10);
      ctx.lineTo(9, 15);
      ctx.lineTo(13, 15);
      ctx.lineTo(10, 21);
      ctx.stroke();
    } else if (id === 'bloodMoon') {
      ctx.beginPath();
      ctx.arc(12, 12, 8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 0.9;
      ctx.beginPath();
      ctx.arc(10, 10, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.arc(16, 15, 1.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (id === 'fishRun') {
      for (const [fx, fy, s] of [[7, 7, 1], [16, 12, 0.85], [8, 18, 0.8]]) {
        ctx.beginPath();
        ctx.ellipse(fx, fy, 4.2 * s, 2.2 * s, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(fx + 4 * s, fy);
        ctx.lineTo(fx + 7 * s, fy - 2.4 * s);
        ctx.lineTo(fx + 7 * s, fy + 2.4 * s);
        ctx.closePath();
        ctx.stroke();
      }
    } else if (id === 'driftFog') {
      for (let k = 0; k < 3; k++) {
        ctx.globalAlpha = 0.9 - k * 0.22;
        ctx.beginPath();
        ctx.moveTo(2, 7 + k * 5);
        ctx.lineTo(22, 7 + k * 5);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.moveTo(12, 4);
      ctx.lineTo(16, 20);
      ctx.lineTo(8, 20);
      ctx.closePath();
      ctx.stroke();
    } else if (id === 'goldTide') {
      ctx.beginPath();
      ctx.moveTo(12, 3); ctx.lineTo(19, 12); ctx.lineTo(12, 21); ctx.lineTo(5, 12);
      ctx.closePath();
      ctx.stroke();
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.arc(12, 12, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(12, 1); ctx.lineTo(12, 3);
      ctx.moveTo(21, 12); ctx.lineTo(23, 12);
      ctx.moveTo(12, 21); ctx.lineTo(12, 23);
      ctx.moveTo(1, 12); ctx.lineTo(3, 12);
      ctx.stroke();
    }
    ctx.restore();
  }

  _renderAnomalyOverlay(ctx, w, h) {
    const a = this.anomaly;
    if (!a || a.id !== 'driftFog') return;
    const T = theme();
    const t = this.time;
    const low = this.effectsLevel === 'low';
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.clip();
    const vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.16, w / 2, h / 2, Math.max(w, h) * 0.62);
    vg.addColorStop(0, tokAlpha(C.bone, 0.02));
    vg.addColorStop(0.52, tokAlpha(C.boneDim, 0.20));
    vg.addColorStop(1, tokAlpha(C.boneDim, 0.44));
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
    const n = low ? 2 : 4;
    for (let i = 0; i < n; i++) {
      const seed = ((i * 61) % 17) / 17;
      const bx = ((seed * w + t * (9 + i * 3)) % (w + 240)) - 120;
      const by = ((seed * h + Math.sin(t * 0.22 + i * 1.7) * 22) % h + h) % h;
      ctx.fillStyle = tokAlpha(C.bone, (0.05 + 0.02 * Math.sin(t * 0.6 + i)).toFixed(3));
      ctx.beginPath();
      ctx.ellipse(bx, by, 120 + i * 24, 56 + i * 10, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 灯塔/宝箱/危险区高亮压在雾之上，低画质也不关闭
    const hs = a.highlights || [];
    for (let i = 0; i < hs.length; i++) {
      const m = hs[i];
      const pulse = 0.5 + 0.5 * Math.sin(t * 4 + i);
      ctx.save();
      ctx.globalAlpha = 0.92;
      ctx.strokeStyle = m.color;
      ctx.lineWidth = m.edge ? 2.4 : 2;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r * 0.72 + pulse * 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 0.82;
      ctx.fillStyle = m.color;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.edge ? 4.5 : 3.6, 0, Math.PI * 2);
      ctx.fill();
      const label = m.label || '';
      if (label) {
        ctx.font = `bold 10px ${T.font}`;
        const tw = ctx.measureText(label).width;
        const lx = Math.max(4, Math.min(w - tw - 14, m.x - tw / 2 - 5));
        const ly = Math.max(4, Math.min(h - 20, m.y - m.r * 0.72 - 20));
        ctx.globalAlpha = 0.88;
        ctx.fillStyle = tokAlpha(C.ink, 0.86);
        ctx.fillRect(lx, ly, tw + 10, 15);
        ctx.strokeStyle = m.color;
        ctx.lineWidth = 1;
        ctx.strokeRect(lx + 0.5, ly + 0.5, tw + 9, 14);
        ctx.globalAlpha = 0.98;
        ctx.fillStyle = C.paperHi;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, lx + 5 + tw / 2, ly + 8);
      }
      ctx.restore();
    }
  }

  _renderAnomalyBadge(ctx, w, h, coop = false) {
    const a = this.anomaly;
    if (!a) return;
    // 进化/顶部横幅期间让位，避免与关键演出标题叠字
    if (this.evo || (this.banner && !this.hideBanner)) return;
    const T = theme();
    const g = this._anomalyGeometry(w, h, coop);
    const dur = a.dur || 5;
    const entry = a.t < dur;
    const inA = Math.min(1, a.t / 0.35);
    const outA = entry ? Math.min(1, Math.max(0, (dur - a.t) / 0.45)) : 1;
    const alpha = entry ? Math.min(inA, outA) : 1;
    if (alpha <= 0.01) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    const icon = 22;
    let cardW = g.maxW;
    let cardH = 28;
    let lines = [];
    if (entry) {
      ctx.font = `10px ${T.font}`;
      lines = this._wrapLines(ctx, a.line || '', g.maxW - icon - 14, 3).slice(0, 2);
      cardH = Math.max(34, 10 + 12 + lines.length * 11 + 5);
    } else {
      ctx.font = `bold 11px ${T.font}`;
      const tw = ctx.measureText(a.name || '').width;
      cardW = Math.min(g.maxW, icon + 18 + tw + 8);
    }
    this._plate(ctx, g.x, g.y, cardW, cardH, 0.86, 8);
    ctx.fillStyle = a.color || T.hudAccent;
    ctx.fillRect(g.x + 3, g.y + 4, 3, cardH - 8);
    this._drawAnomalyIcon(ctx, a.id, g.x + 8, g.y + (cardH - icon) / 2, icon, a.color || T.hudAccent);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    if (entry) {
      ctx.fillStyle = a.color || T.hudAccent;
      ctx.font = `bold 11px ${T.font}`;
      ctx.fillText(a.name || '', g.x + 8 + icon + 4, g.y + 12);
      ctx.fillStyle = tokAlpha(C.bone, 0.94);
      ctx.font = `10px ${T.font}`;
      for (let i = 0; i < lines.length; i++) {
        ctx.fillText(lines[i], g.x + 8 + icon + 4, g.y + 25 + i * 11);
      }
      ctx.globalAlpha = alpha * (0.32 + 0.22 * Math.sin(this.time * 6));
      ctx.strokeStyle = a.color || T.hudAccent;
      ctx.lineWidth = 1;
      ctx.strokeRect(g.x + 0.5, g.y + 0.5, cardW - 1, cardH - 1);
    } else {
      ctx.fillStyle = tokAlpha(C.bone, 0.94);
      ctx.font = `bold 11px ${T.font}`;
      ctx.fillText(a.name || '', g.x + 8 + icon + 4, g.y + cardH / 2 + 1);
    }
    ctx.restore();
  }

  // 暂停（升级面板）可查：在面板之上补一张异象说明卡
  renderAnomalyPause(ctx, w, h) {
    const a = this.anomaly;
    if (!a) return;
    const T = theme();
    const tiny = w < 520 && h < 620;
    const x = tiny ? 6 : 14;
    const y = tiny ? 8 : 12;
    const maxW = tiny ? 96 : Math.min(Math.max(180, w - 28), 244);
    ctx.save();
    if (tiny) {
      ctx.font = `9px ${T.font}`;
      const lines = this._wrapLines(ctx, a.line || '', maxW - 12, 3).slice(0, 3);
      const hh = 30 + lines.length * 10 + 4;
      this._plate(ctx, x, y, maxW, hh, 0.94, 8);
      ctx.fillStyle = a.color || T.hudAccent;
      ctx.fillRect(x + 3, y + 4, 2.5, hh - 8);
      this._drawAnomalyIcon(ctx, a.id, x + 7, y + 6, 16, a.color || T.hudAccent);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = a.color || T.hudAccent;
      ctx.font = `bold 9px ${T.font}`;
      ctx.fillText(`异象 · ${a.name}`, x + 26, y + 14);
      ctx.fillStyle = tokAlpha(C.bone, 0.94);
      ctx.font = `9px ${T.font}`;
      for (let i = 0; i < lines.length; i++) {
        ctx.fillText(lines[i], x + 7, y + 30 + i * 10);
      }
    } else {
      ctx.font = `10px ${T.font}`;
      const lines = this._wrapLines(ctx, a.line || '', maxW - 40, 3).slice(0, 2);
      const hh = 8 + 12 + lines.length * 12 + 4;
      this._plate(ctx, x, y, maxW, hh, 0.94, 8);
      ctx.fillStyle = a.color || T.hudAccent;
      ctx.fillRect(x + 3, y + 4, 3, hh - 8);
      this._drawAnomalyIcon(ctx, a.id, x + 8, y + (hh - 22) / 2, 22, a.color || T.hudAccent);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = a.color || T.hudAccent;
      ctx.font = `bold 11px ${T.font}`;
      ctx.fillText(`本局潮汐异象 · ${a.name}`, x + 36, y + 12);
      ctx.fillStyle = tokAlpha(C.bone, 0.94);
      ctx.font = `10px ${T.font}`;
      for (let i = 0; i < lines.length; i++) {
        ctx.fillText(lines[i], x + 36, y + 25 + i * 12);
      }
    }
    ctx.restore();
  }

  // 环境演出叠层（设计文档 §6.3 氛围事件 / §6.1 暗黑质感）
  // 风暴=雨幕 + 边缘压暗（能见度收缩）；迷雾=四周灰白霾 + 中心可视圈。
  // 只读 extra 已有字段，不改玩法层，HUD 换掉也不伤游戏。
  _renderWeather(ctx, w, h, extra) {
    if (!extra) return;
    const t = this.time;
    if (extra.storm) {
      ctx.save();
      const vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.32, w / 2, h / 2, Math.max(w, h) * 0.74);
      vg.addColorStop(0, tokAlpha(C.ink3, 0));
      vg.addColorStop(1, tokAlpha(C.ink3, 0.30));
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, w, h);
      // 斜向雨丝：用种子 + 时间推进，保证每帧连续且不新建对象
      ctx.strokeStyle = tokAlpha(C.bone, 0.17);
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i < 26; i++) {
        const seed = ((i * 37) % 29) / 29;
        const rx = ((seed * w + t * (74 + seed * 92)) % (w + 140)) - 70;
        const ry = ((seed * h + t * (280 + seed * 190)) % (h + 90)) - 45;
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 6, ry + 19);
      }
      ctx.stroke();
      // 顶部一层冷色雨云压边，强化"风暴盖下来"
      const top = ctx.createLinearGradient(0, 0, 0, h * 0.22);
      top.addColorStop(0, tokAlpha(C.tide, 0.24));
      top.addColorStop(1, tokAlpha(C.tide, 0));
      ctx.fillStyle = top;
      ctx.fillRect(0, 0, w, h * 0.22);
      ctx.restore();
    }
    if (extra.fog) {
      ctx.save();
      // 中心可视圈：内圈透明，越靠边越白（进雾=高危高收益）
      const fg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.24, w / 2, h / 2, Math.max(w, h) * 0.72);
      fg.addColorStop(0, tokAlpha(C.bone, 0.02));
      fg.addColorStop(0.55, tokAlpha(C.boneDim, 0.10));
      fg.addColorStop(1, tokAlpha(C.boneDim, 0.30));
      ctx.fillStyle = fg;
      ctx.fillRect(0, 0, w, h);
      // 缓慢漂移的雾团：固定 4 个，成本可控
      for (let i = 0; i < 4; i++) {
        const seed = (i * 61 % 17) / 17;
        const bx = ((seed * w + t * (9 + i * 3)) % (w + 240)) - 120;
        const by = ((seed * h + Math.sin(t * 0.22 + i * 1.7) * 22) % h + h) % h;
        ctx.fillStyle = tokAlpha(C.bone, (0.05 + 0.02 * Math.sin(t * 0.6 + i)).toFixed(3));
        ctx.beginPath();
        ctx.ellipse(bx, by, 120 + i * 24, 56 + i * 10, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = tokAlpha(C.bone, (0.10 + 0.04 * Math.sin(t * 2.2)).toFixed(3));
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, w - 2, h - 2);
      ctx.restore();
    }
  }

  // 全屏演出叠层：大招施放闪光 + 进化定格（在常规 HUD 之后、升级面板之前）
  _renderOverlay(ctx, w, h, extra) {
    // P21-08：删掉多杀全屏暗角/圆环（原 clearFx），击杀高潮交给潮涌边缘与贴水爆点
    // 受击反馈：只留极淡的红色暗角，去掉描边和亮边
    if (this.hurtFx > 0) {
      const k = this.hurtFx;
      ctx.save();
      const hg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.40, w / 2, h / 2, Math.max(w, h) * 0.72);
      hg.addColorStop(0, tokAlpha(C.cinnabar, 0));
      hg.addColorStop(1, tokAlpha(C.cinnabar, (0.09 * k).toFixed(3)));
      ctx.fillStyle = hg;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
    if (this.castFx > 0) {
      const k = this.castFx / 0.42;      // 1 → 0
      const e = 1 - k;                   // 0 → 1 已播放进度
      ctx.save();
      // 只收一下暗角，把视线压回船身；不再有中心冷光/冲击环/能量带
      ctx.globalAlpha = Math.min(1, k * 2) * 0.16;
      const vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.34, w / 2, h / 2, Math.max(w, h) * 0.7);
      vg.addColorStop(0, tokAlpha(C.inkWash, 0));
      vg.addColorStop(1, tokAlpha(C.inkWash, 1));
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, w, h);
      // 技名：字距拉开 + 淡入淡出，强化"这是一个技能"而不是数字变大
      const ta = Math.min(1, e * 6) * Math.min(1, k * 2.2);
      ctx.globalAlpha = ta * 0.95;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `bold ${Math.round(Math.min(34, w * 0.05))}px ${theme().font}`;
      ctx.fillStyle = E1.bright;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = tokAlpha(C.inkWash, 0.82);
      ctx.lineWidth = 5;
      ctx.strokeText('风 暴 之 眼', Math.round(w / 2), Math.round(h * 0.26 - e * 10));
      _snapText(ctx, '风 暴 之 眼', w / 2, h * 0.26 - e * 10);
      ctx.shadowBlur = 0;
      ctx.globalAlpha = ta * 0.55;
      ctx.font = `11px ${theme().font}`;
      ctx.strokeStyle = tokAlpha(C.inkWash, 0.78);
      ctx.lineWidth = 3;
      ctx.strokeText('清 场 · 无 敌 一 瞬', Math.round(w / 2), Math.round(h * 0.26 + 22 - e * 6));
      ctx.fillStyle = E1.bright;
      _snapText(ctx, '清 场 · 无 敌 一 瞬', w / 2, h * 0.26 + 22 - e * 6);
      ctx.restore();
    }
    if (this.executeFx > 0) {
      const cue = this.bossKillCue;
      const k = cue ? Math.max(0, 1 - cue.t / Math.max(0.01, cue.dur)) : this.executeFx;
      if (k > 0) {
        const e = 1 - k;                       // 0 → 1
        const T2 = theme();
        const evac = !!((cue && cue.evacuating) || (extra && extra.evacuating && !extra.finished));
        const lowFx = !!(this.settings && this.settings.reduceFx);
        const wy = evac ? Math.min(h * 0.64, h - 152) : h * 0.30;
        const accent = cue ? (cue.color || C.bone) : C.bone;
        const mainRaw = cue ? (cue.line || '处 决') : '处 决';
        const subRaw = cue
          ? `巨兽斩杀 · ${cue.name} · 遗物散落海面`
          : '巨兽斩杀 · 遗物散落海面';
        ctx.save();
        // 上下两条横向水线先夹住画面，中间处决文案砸下；不用全屏泛白
        ctx.globalAlpha = Math.min(1, k * 2) * (lowFx ? 0.5 : 0.8);
        const half = Math.min(w, h) * (evac ? 0.3 : 0.5);
        ctx.fillStyle = tokAlpha(C.bone, 0.55);
        ctx.fillRect(w / 2 - half * (0.35 + e * 0.5), wy, half * (0.7 + e), 1.2);
        ctx.fillRect(w / 2 - half * (0.35 + e * 0.5), wy + (evac ? 86 : 100), half * (0.7 + e), 1.2);
        ctx.globalAlpha = Math.min(1, k * 2.4);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const bigSize = Math.round(Math.min(evac ? 26 : 40, w * 0.062));
        ctx.font = `bold ${bigSize}px ${T2.font}`;
        ctx.lineJoin = 'round';
        const lines = this._wrapLines(ctx, mainRaw, w - 44, 2);
        const lh = Math.round(bigSize * 1.16);
        const dateY = wy + 38 - ((lines.length - 1) * lh) / 2 - (evac ? 8 : 0);
        const sc = evac ? 1 : 1 + (1 - k) * 0.16;
        ctx.translate(w / 2, dateY);
        ctx.scale(sc, sc);
        ctx.strokeStyle = tokAlpha(C.inkWash, 0.82);
        ctx.lineWidth = 5;
        for (let i = 0; i < lines.length; i++) {
          ctx.strokeText(lines[i], 0, i * lh);
          ctx.fillStyle = i === 0 ? C.bone : accent;
          _snapText(ctx, lines[i], 0, i * lh, w - 44);
        }
        ctx.globalAlpha *= 0.82;
        ctx.font = `bold ${w < 520 ? 10 : 11}px ${T2.font}`;
        ctx.strokeStyle = tokAlpha(C.inkWash, 0.78);
        ctx.lineWidth = 3;
        const sub = this._clip(ctx, subRaw, w - 44);
        const subY = ((lines.length - 1) * lh) / 2 + lh + 6;
        ctx.strokeText(sub, 0, subY);
        ctx.fillStyle = accent;
        _snapText(ctx, sub, 0, subY, w - 44);
        ctx.restore();
      }
    }
    this._renderIntro(ctx, w, h);
    this._renderBossIntro(ctx, w, h, extra);
    // 关键演出保留「点击任意处跳过」的输入行为（game.input.onTap），不再在底部叠一行提示字，
    // 避免竖屏下与暂停/动作按钮热区视觉相压。
  }

  // P20-04 模态期紧凑战斗状态条：血量/经验/等级/阶段 + 击杀/时间 + Boss 预警仍可读，
  // 其余道具槽/小地图/构筑条让位给卡面（卡面不与 HUD 互压）。
  _renderModalHud(ctx, w, h, ship, extra) {
    const T = theme();
    const portrait = w < 520;
    const bx = portrait ? 10 : 16;
    const by = portrait ? 8 : 10;
    const bw = portrait ? Math.min(168, w * 0.48) : 190;
    const bh = 10, xh = 5;
    const hpK = Math.max(0, (ship && ship.hp) || 0) / Math.max(1, (ship && ship.maxHp) || CONFIG.ship.hp);
    GaugeBar(ctx, { x: bx - 2, y: by - 2, w: bw + 4, h: bh + 4 }, {
      value: hpK, fill: hpK > 0.35 ? C.wave : C.cinnabar, danger: hpK <= 0.35,
      ticks: 10, frame: true, frameAlpha: 0.9, frameWidth: 1.2, hi: C.bone,
    });
    if (extra) {
      const k = Math.max(0, Math.min(1, extra.xp / Math.max(1, extra.nextXp)));
      GaugeBar(ctx, { x: bx - 2, y: by + bh + 6, w: bw + 4, h: xh + 4 }, {
        value: k, fill: C.brass, ticks: 10, frame: true, frameAlpha: 0.84, frameWidth: 1, hi: C.brassHi,
      });
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.font = `bold 12px ${T.font}`;
      ctx.fillStyle = C.bone;
      _snapText(ctx, `Lv ${extra.level || 1}`, bx, by + bh + xh + 21);
      ctx.font = `bold 11px ${T.font}`;
      ctx.fillStyle = C.brassHi;
      _snapText(ctx, String(extra.phase || ''), bx + 44, by + bh + xh + 21);
      ctx.restore();
    }
    // 右上：击杀 + 时间（与完整 HUD 同口径）
    const pw = portrait ? 128 : 164;
    const ph = portrait ? 40 : 42;
    const px = w - (portrait ? 10 : 16) - pw;
    const py = by;
    this._plate(ctx, px, py, pw, ph, 0.9, 8);
    const mm2 = Math.floor((this.time || 0) / 60), ss2 = Math.floor((this.time || 0) % 60);
    const timeStr = `${String(mm2).padStart(2, '0')}:${String(ss2).padStart(2, '0')}`;
    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = C.brass;
    ctx.font = `bold 9px ${T.font}`;
    _snapText(ctx, '击杀', px + 14, py + 14);
    ctx.fillStyle = C.bone;
    ctx.font = `bold 14px ${T.font}`;
    _snapText(ctx, String(this.score || 0), px + 14, py + 29);
    ctx.textAlign = 'right';
    ctx.fillStyle = C.brassHi;
    ctx.font = `bold 13px ${T.font}`;
    _snapText(ctx, timeStr, px + pw - 14, py + 14);
    const remain = Math.max(0, CONFIG.run.duration - (this.time || 0));
    ctx.fillStyle = C.boneDim;
    ctx.font = `bold 9px ${T.font}`;
    _snapText(ctx, `距风暴 ${Math.ceil(remain)}s`, px + pw - 14, py + 29);
    ctx.restore();
    // Boss / 撤离等预警横幅：模态下保留（位置让开状态条与页眉）
    this._renderBanner(ctx, w, h);
  }

  // 屏幕空间 UI
  renderScreen(ctx, w, h, ship, mapGen, shark, extra) {
    if (this.modalCompact) { this._renderModalHud(ctx, w, h, ship, extra); return; }
    const T = theme();
    const f = CONFIG.feedback;
    this._checkEvoReady(extra && extra.weapons, 0);

    // 暗角（暗黑质感核心）；雾中灯塔生效时减弱暗角并给出照明感
    const va = extra && extra.light ? f.vignetteAlpha * 0.42 : f.vignetteAlpha;
    const vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.38, w / 2, h / 2, Math.max(w, h) * 0.72);
    vg.addColorStop(0, tokAlpha(C.inkWash, 0));
    vg.addColorStop(1, tokAlpha(C.inkWash, va));
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);

    // 风暴/迷雾环境演出（§6.3）：压在船体之上、HUD 之下，界面文字始终可读
    this._renderWeather(ctx, w, h, extra);
    this._renderAnomalyOverlay(ctx, w, h);
    // P21-08 潮涌边缘反馈：贴边潮线 + 顶部/底部渐隐带（不做全屏圆环）
    this._renderSurgeEdge(ctx, w, h, extra);

    // 左上船徽 / 血条 / 等级；右上精简计时/击杀；左侧竖列统一走 _leftLayout，
    // 与避让/重叠统计同源，安全区外框由 Game 统一 translate。
    const L = this._leftLayout(w, h, extra, ship, null);
    this._lastLayout = { portrait: L.portrait, L, rc: L.rc };
    const rc = L.rc;
    const portrait = L.portrait;
    const { bx, by, badge, barX, bw, bh, xy, xh, labelY } = L;
    const hpK = Math.max(0, ship.hp / (ship.maxHp || CONFIG.ship.hp));

    // 船徽（含阶数铜点与低血朱砂外圈）
    this._renderShipBadge(ctx, bx + badge / 2, by + badge / 2, badge / 2, ship, extra, hpK);

    // 血条：黄铜刻度尺
    GaugeBar(ctx, { x: barX - 2, y: by - 2, w: bw + 4, h: bh + 4 }, {
      value: hpK, fill: hpK > 0.35 ? C.wave : C.cinnabar, danger: hpK <= 0.35,
      ticks: 10, frame: true, frameAlpha: 0.92, frameWidth: 1.3, hi: C.bone,
    });

    // 低血：血条上叠斜纹（非颜色线索，灰度也能读出「这条血见底」）
    if (hpK <= 0.3 && !ship.wreck) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(barX - 2, by - 2, bw + 4, bh + 4);
      ctx.clip();
      ctx.strokeStyle = tokAlpha(C.inkWash, 0.62);
      ctx.lineWidth = 1.4;
      for (let d = -bh; d < bw + bh; d += 6) {
        ctx.beginPath();
        ctx.moveTo(barX + d, by + bh + 2);
        ctx.lineTo(barX + d + bh + 4, by - 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 血量百分比（数值层级：大字在条内右对齐）
    ctx.save();
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.font = `bold 10px ${T.font}`;
    ctx.fillStyle = tokAlpha(C.inkWash, 0.75);
    _snapText(ctx, `${Math.round(hpK * 100)}%`, barX + bw - 4, by + bh / 2 + 1.5);
    ctx.fillStyle = C.bone;
    _snapText(ctx, `${Math.round(hpK * 100)}%`, barX + bw - 4, by + bh / 2 + 0.5);
    ctx.restore();

    // 低血演出：红色暗角呼吸（不重复写「船体危急」——低血徽章已带文字+三角）
    if (hpK <= 0.3 && !ship.wreck) {
      const pulse = 0.5 + 0.5 * Math.sin(this.time * 7);
      const k = 1 - hpK / 0.3;
      ctx.save();
      const lv = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.34, w / 2, h / 2, Math.max(w, h) * 0.7);
      lv.addColorStop(0, tokAlpha(C.cinnabar, 0));
      lv.addColorStop(1, tokAlpha(C.cinnabar, (0.10 + 0.12 * pulse) * (0.45 + 0.55 * k)));
      ctx.fillStyle = lv;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

    // 状态徽章行（P19-08）：减速/中毒/护免/护盾/低血固定位，图标+文字+边框三线索
    this._renderStatusBadges(ctx, L, T, extra && extra.images && extra.images.p20);

    // 等级 / 经验 / 阶段 / 构筑（原型B）
    const buffY = L.buffY;
    const buffCompact = L.buffCompact;
    if (extra) {
      const xb = bx, xw = bw, xh = L.xh, xy = L.xy;
      const k = Math.max(0, Math.min(1, extra.xp / Math.max(1, extra.nextXp)));
      GaugeBar(ctx, { x: barX - 2, y: xy - 2, w: xw + 4, h: xh + 4 }, {
        value: k, fill: C.brass, ticks: 10, frame: true, frameAlpha: 0.86,
        frameWidth: 1.1, hi: C.brassHi,
      });
      // 经验拾取累计提示：贴在经验条右端小纸签，不进入战斗中心
      if (this.xpGainT > 0 && this.xpGain > 0) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, this.xpGainT / 0.25);
        ctx.font = `bold 10px ${T.font}`;
        const gtxt = `+${Math.round(this.xpGain)} 经验`;
        const gw = Math.ceil(ctx.measureText(gtxt).width) + 18;
        this._paperTag(ctx, barX + bw - gw, xy + xh + 8, gw, 16, { fill: C.paperHi, accent: C.brass });
        ctx.fillStyle = C.bone;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        _snapText(ctx, gtxt, barX + bw - gw + 11, xy + xh + 16.5);
        ctx.restore();
      }

      // 等级纸签：标题「Lv」小字 + 数值大字，一眼分层
      const lvTagW = 52, lvTagH = 22;
      this._paperTag(ctx, barX, labelY, lvTagW, lvTagH, { fill: C.paperHi, accent: C.brass });
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.font = `bold 9px ${T.font}`;
      ctx.fillStyle = C.boneDim;
      _snapText(ctx, 'Lv', barX + 11, labelY + lvTagH / 2 + 1);
      ctx.font = `bold 15px ${T.font}`;
      ctx.fillStyle = C.bone;
      _snapText(ctx, `${extra.level}`, barX + 27, labelY + lvTagH / 2 + 1, 22);

      // 阶段纸签：与等级并排，标题与数值两级字号
      ctx.font = `bold 11px ${T.font}`;
      const phTxt = String(extra.phase || '');
      const phW = Math.min(88, Math.max(40, Math.ceil(ctx.measureText(phTxt).width) + 18));
      let tagX = barX + lvTagW + 6;
      this._paperTag(ctx, tagX, labelY, phW, lvTagH, { fill: C.paper, accent: C.brassDim });
      ctx.fillStyle = C.bone;
      ctx.font = `bold 11px ${T.font}`;
      _snapText(ctx, phTxt, tagX + 10, labelY + lvTagH / 2 + 1, phW - 14);
      tagX += phW + 6;

      // §6.2/§6.3 状态提示：迷雾减速 / 顺浪加成 / 跳浪蓄力与无敌（纸签，不再叠亮水小字）
      const jp = extra.jump;
      if (extra.fog || extra.riding || (jp && (jp.charge > 0.02 || jp.airborne > 0))) {
        let label = '';
        if (extra.fog) {
          label = '迷雾 · 减速';
        } else if (jp && jp.airborne > 0) {
          label = '跳浪 · 无敌';
        } else {
          if (extra.riding) label = `顺浪 +${Math.round((extra.rideBoost || 0) * 100)}%`;
          if (jp && jp.charge > 0.02) label += `${label ? ' · ' : ''}跳浪 ${Math.round(jp.charge * 100)}%`;
        }
        ctx.font = `bold 10px ${T.font}`;
        const avail = Math.max(40, rc.panelX - tagX - 10);
        const lw = Math.min(avail, Math.ceil(ctx.measureText(label).width) + 18);
        if (lw >= 36) {
          this._paperTag(ctx, tagX, labelY, lw, lvTagH, {
            fill: extra.fog ? C.paper : C.paperHi,
            accent: extra.fog ? C.waveDim : C.brass,
          });
          ctx.fillStyle = extra.fog ? C.waveHi : C.bone;
          _snapText(ctx, label, tagX + 10, labelY + lvTagH / 2 + 1, lw - 14);
        }
      }

      const wv = extra.weapons;
      // 构筑图标条：武器徽章（有素材用素材，缺图标缩写成单字），最多两行，Build 成型可见
      const owned = BUILD_STRIP.filter(([id]) => (wv[id] || 0) > 0);
      const evoHot = this._evoReadyIds(wv, 0);
      const maxW = L.maxW;
      const chip = L.chip;
      const perRow = L.perRow;
      // 竖屏道具槽占 labelY+39 ~ +75；状态行固定在道具槽下方，构筑徽章再下移一行。
      const cy0 = L.cy0;
      let cx = xb, cy = cy0, shown = 0;
      for (const [id, glyph] of owned) {
        const lv = wv[id] || 0;
        if (shown >= perRow * 2) break;
        if (shown === perRow) { cx = xb; cy = cy0 + chip + 6; }
        this._chip(ctx, cx, cy, chip, chip, lv >= 5);
        // 进化就绪：黄铜细框脉冲
        if (evoHot.has(id)) {
          ctx.save();
          ctx.globalAlpha = 0.35 + 0.25 * Math.sin(this.time * 2.8);
          ctx.strokeStyle = C.brassHi;
          ctx.lineWidth = 1.4;
          inkCut(ctx, { x: cx - 1.5, y: cy - 1.5, w: chip + 3, h: chip + 3 }, 5);
          ctx.stroke();
          ctx.restore();
        }
        // 木刻/铜版画线描：6 个新 SVG 图标 + 其余用构筑单字（纸签上走纸墨色）
        if (hasSvgIcon(id)) {
          drawSvgIcon(ctx, id, cx + chip / 2, cy + chip / 2, chip - 10, lv >= 5 ? C.cinnabarHi : C.bone);
        } else {
          ctx.fillStyle = lv >= 5 ? C.cinnabarHi : C.bone;
          ctx.font = `bold 13px ${T.font}`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          _snapText(ctx, glyph, cx + chip / 2, cy + chip / 2);
          ctx.textAlign = 'left';
          ctx.textBaseline = 'alphabetic';
        }
        // 等级角标：朱砂/潮青方章（不用圆团/黑块）
        if (lv > 1) {
          inkCut(ctx, { x: cx + chip - 12, y: cy + chip - 12, w: 11, h: 11 }, 2);
          ctx.fillStyle = lv >= 5 ? C.cinnabar : C.tide;
          ctx.fill();
          ctx.strokeStyle = tokAlpha(C.paperHi, 0.85);
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.fillStyle = C.paperHi;
          ctx.font = `bold 9px ${FONT.data}`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          _snapText(ctx, `${lv}`, cx + chip - 6.5, cy + chip - 6);
          ctx.textAlign = 'left';
          ctx.textBaseline = 'alphabetic';
        }
        cx += chip + 8;
        shown++;
      }
      if (owned.length > shown) {
        if (shown === perRow) { cx = xb; cy = cy0 + chip + 6; }
        ctx.font = `bold 10px ${FONT.data}`;
        ctx.textAlign = 'left';
        this._readable(ctx, `+${owned.length - shown}`, cx + 4, cy + chip / 2 + 1, HUD_BRIGHT.inkSoft);
      }
      if (extra.evolved) {
        // 进化标记：黄铜菱形（矢量绘制，不用符号/emoji）
        const dx = Math.min(cx + 4, xb + maxW - 8), dy = cy + chip - 4;
        ctx.save();
        ctx.fillStyle = C.brassHi;
        ctx.strokeStyle = C.ink;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(dx, dy - 4); ctx.lineTo(dx + 4, dy); ctx.lineTo(dx, dy + 4); ctx.lineTo(dx - 4, dy);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.restore();
      }
    }

    // 撤离倒计时（§5.3 收尾钩）：黄铜刻度牌 + 纸签标题，主数值更大
    if (extra && extra.evacuating && !extra.finished) {
      const remain = Math.max(0, extra.remain);
      const ey = L.evacEy;
      const eg = extra.endgame || null;
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      this._plate(ctx, w / 2 - 94, ey, 188, 52, 0.88, 10);
      ctx.fillStyle = C.brassHi;
      ctx.font = `bold 28px ${FONT.data}`;
      _snapText(ctx, eg ? `${eg.short} ${Math.ceil(remain)}` : `撤离 ${Math.ceil(remain)}`, w / 2, ey + 20);
      this._paperTag(ctx, w / 2 - 78, ey + 34, 156, 15, { fill: C.paperHi, accent: C.cinnabar });
      ctx.fillStyle = C.bone;
      ctx.font = `bold 10px ${T.font}`;
      _snapText(ctx, eg ? `${eg.name} · 拿回战果` : '撑住，把构筑带回家', w / 2, ey + 42, 146);
      ctx.restore();
    }

    // 右上精简牌：只留「击杀 / 计时」两列，字号层级：小标题 9px + 大数值
    this._plate(ctx, rc.panelX, rc.panelY, rc.panelW, rc.panelH, 0.9, 10);
    const midX = rc.panelX + rc.panelW * 0.52;
    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.fillStyle = tokAlpha(C.brass, 0.55);
    ctx.fillRect(Math.round(midX), rc.panelY + 10, 1, rc.panelH - 24);
    // 击杀列（左）
    ctx.textAlign = 'left';
    ctx.fillStyle = C.boneDim;
    ctx.font = `bold 9px ${T.font}`;
    _snapText(ctx, '击杀', rc.panelX + 12, rc.panelY + 14);
    ctx.fillStyle = C.bone;
    ctx.font = `bold ${portrait ? 18 : 20}px ${FONT.data}`;
    _snapText(ctx, `${this.score}`, rc.panelX + 12, rc.panelY + 35, rc.panelW * 0.45);
    // 计时列（右）
    const mm = Math.floor(this.time / 60), ss = Math.floor(this.time % 60);
    ctx.textAlign = 'right';
    ctx.fillStyle = C.boneDim;
    ctx.font = `bold 9px ${T.font}`;
    _snapText(ctx, '计时', rc.panelX + rc.panelW - 12, rc.panelY + 14);
    ctx.fillStyle = C.brassHi;
    ctx.font = `bold ${portrait ? 15 : 16}px ${FONT.data}`;
    _snapText(ctx, `${mm}:${ss.toString().padStart(2, '0')}`, rc.panelX + rc.panelW - 12, rc.panelY + 35);
    // 临近压力事件才出一枚小纸签（平时不堆小字）
    if (extra && !extra.finished && !extra.evacuating) {
      const front = CONFIG.run.stormFrontAt || 130;
      const storm = CONFIG.run.stormAt || 160;
      const evac = CONFIG.run.evacuateAt || 170;
      const el = this.time;
      let txt = '';
      let urgent = false;
      if (extra.b1 && extra.b1.hudLine) { txt = extra.b1.hudLine; urgent = true; }
      else if (extra.endless && extra.endlessNext != null && extra.endlessNext <= 10) {
        txt = `下段 ${Math.max(0, Math.ceil(extra.endlessNext))}s`; urgent = true;
      } else if (el < front && front - el <= 10) { txt = `风暴前锋 ${Math.ceil(front - el)}s`; urgent = true; }
      else if (el >= front && el < storm) { txt = '缩圈将至'; urgent = true; }
      else if (el >= storm) { txt = `撤离 ${Math.max(0, Math.ceil(evac - el))}s`; urgent = true; }
      if (urgent && txt) {
        ctx.textAlign = 'right';
        ctx.font = `bold 10px ${T.font}`;
        const tw = Math.min(rc.panelW, Math.ceil(ctx.measureText(txt).width) + 18);
        const tx = rc.panelX + rc.panelW - tw;
        const ty = rc.panelY + rc.panelH + 3;
        this._paperTag(ctx, tx, ty, tw, 16, { fill: C.paperHi, accent: C.cinnabar });
        ctx.fillStyle = C.cinnabarHi;
        _snapText(ctx, txt, tx + tw - 8, ty + 8.5, tw - 14);
      }
    }
    ctx.restore();

    this._renderBossBar(ctx, w, h, extra);
    this._renderBanner(ctx, w, h);
    // 连杀常驻数字收进右侧边栏（不压船体/敌人），跨档提示只在顶部中央闪一次。
    const comboFlashY = portrait
      ? 118
      : (extra && extra.evacuating && !extra.finished ? 118 : 54);
    // 短屏右侧已经分栏：连杀数字落在地图下方，避免压住小地图/击杀流
    const comboEdgeY = Math.min(h - 200, rc.tight ? rc.mmTop + rc.mmH + 24 : L.feedTop + 118);
    if (extra && extra.surge) {
      this._renderSurge(ctx, w, { x: w - 20, y: comboEdgeY }, extra);
    } else {
      this._renderCombo(ctx, w, { x: w - 20, y: comboEdgeY, flashY: comboFlashY });
    }
    this._renderKillFeed(ctx, w, L.feedTop, rc.feedRight);
    this._renderStreakEnd(ctx, w, h);

    // 小地图（右上，信息板下方）：全图结构感知——三圈/礁石环/宝箱/道具/船
    this._renderMinimap(ctx, w, ship, mapGen, null, rc.mmTop, extra, null, rc.mmW);

    // 底部左摇杆常驻罗盘提示（输入仍是全屏浮动摇杆）
    this._renderStickHint(ctx, w, h, extra);
    // 冲刺/蓄力按钮在 HUD 之后由 actions.js 绘制；标签纸签由 actions 自绘，这里不再垫黑底
    this._renderActionLabelBacking(ctx, w, h, 1);

    // 主动大招按钮（右下）：径向冷却 / 就绪脉冲 / 点击施放
    this._renderSkill(ctx, w, h, 0, extra && extra.skill, 1, extra && extra.wreck);
    // 新道具持续 buff（救生筏/声呐）：竖屏折叠到血条下方，横屏保留细条
    if (!(extra && extra.wreck)) this._renderBuffBars(ctx, bx, buffY, extra && extra.buffs, buffCompact);
    this._renderAnomalyBadge(ctx, w, h, false);
    // 全屏演出叠层
    this._renderOverlay(ctx, w, h, extra);
    // P21-11 首屏 3 秒操作提示：拖动转向 / 自动开炮 / 冲撞与技能（不阻断输入）
    this._renderOpeningCue(ctx, w, h, extra);

    // 调试行（仅 CONFIG.debug.showStats 打开时显示：FPS / 种子 / 重摇次数 / 校验 / 船位·速度）
    if (!CONFIG.debug || !CONFIG.debug.showStats) return;
    ctx.textAlign = 'left';
    ctx.font = '12px monospace';
    ctx.fillStyle = tokAlpha(C.waveHi, 0.55);
    const v = mapGen.validationReport;
    const spd = Math.round(Math.sqrt(ship.vx * ship.vx + ship.vy * ship.vy));
    _snapText(ctx, 
      `fps=${this.fps} tpl=${mapGen.map.template} seed=${mapGen.map.seed} reroll=${mapGen.rerolls} fair=${v.stats ? v.stats.chestFairness.toFixed(2) : '-'} conn=${v.stats ? v.stats.connectivity.toFixed(2) : '-'}`,
      20, h - 16
    );
    _snapText(ctx, 
      `ship=(${Math.round(ship.x)},${Math.round(ship.y)}) spd=${spd} wave=(${Math.round(ship.wavePush.x)},${Math.round(ship.wavePush.y)})`,
      20, h - 32
    );
    if (shark) {
      _snapText(ctx, 
        `shark=${shark.state} dist=${Math.round(Math.hypot(shark.x - ship.x, shark.y - ship.y))} hp=${Math.round(ship.hp)}`,
        20, h - 48
      );
    }
    // 敌群调试：本局抽到的 6 组遭遇，方便核对轮换是否生效
    if (extra && extra.squadPlan && extra.squadPlan.length) {
      _snapText(ctx,
        `squad=${extra.squadPlan.map((s) => s.name).join('/')}`,
        20, h - 64, w - 40
      );
    }
  }
}
