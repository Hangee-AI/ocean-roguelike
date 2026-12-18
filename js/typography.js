// 全局排版规范（Canvas）：所有页面共用这一套刻度，避免各屏各自算位置
// 规则：
//   1) 间距只用 4px 刻度（SPACE）
//   2) 字号只用固定阶梯（TYPE），行高用 LINE
//   3) 文字统一 alphabetic 基线，坐标吸附整像素
//   4) 段落左对齐 + 悬挂缩进：续行对齐到同一文本左缘，不能因居中而缩进
//   5) 数字用等宽推进（tabular figures）：Lv1 / 3/5 / 01:20 跨卡对齐
import { themeFont } from './theme.js';
export const GRID = 4;
export const SPACE = { xxs: 4, xs: 8, sm: 12, md: 16, lg: 24, xl: 32, xxl: 48 };
export const TYPE = {
  caption: 9, tiny: 10, small: 11, body: 12, label: 13,
  subtitle: 15, cardTitle: 17, title: 24, hero: 44,
};
export const LINE = {
  caption: 12, tiny: 13, small: 14, body: 16, cardTitle: 22, title: 30,
};
export const FONT = "'Noto Serif CJK SC', 'Songti SC', 'STSong', Georgia, serif";

// 字体族跟随界面主题：A 衬线 / B 手写体 / C 无衬线。
// 需要固定字体（如房号等宽）时显式传 family。
function familyOf(family) {
  return family || themeFont();
}

export function snap(v) {
  return Math.round(v);
}

export function setFont(ctx, size, weight = '', family = null) {
  ctx.font = `${weight ? `${weight} ` : ''}${size}px ${familyOf(family)}`;
}

// 统一入口：字号/字重/颜色/对齐 + 整像素吸附；maxW 用于裁字（不换行）
export function fillText(ctx, text, x, y, opts = {}) {
  const { size = TYPE.body, weight = '', color = null, align = 'left', maxW = null, tabular = false, family = null } = opts;
  setFont(ctx, size, weight, family);
  if (color) ctx.fillStyle = color;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  if (tabular) {
    fillTabular(ctx, text, x, y, align, maxW);
    return;
  }
  const sx = snap(x);
  const sy = snap(y);
  // maxW 触发时 Canvas 会把字压到 maxW 宽；对齐要用压缩后的宽度算起点，
  // 否则居中的长文本会整体向左溢出（窄屏协同条尤其明显）
  const nw = ctx.measureText(text).width;
  const dw = maxW && nw > maxW ? maxW : nw;
  let tx = sx;
  if (align === 'center') tx = snap(x - dw / 2);
  else if (align === 'right') tx = snap(x - dw);
  if (maxW) ctx.fillText(text, tx, sy, maxW);
  else ctx.fillText(text, tx, sy);
}

// 数字等宽：数字位按「0」的宽度推进，其余字符按自然宽度
function fillTabular(ctx, text, x, y, align = 'left', maxW = null) {
  const chars = Array.from(String(text));
  const dw = ctx.measureText('0').width;
  const widths = chars.map((ch) => (/[0-9]/.test(ch) ? dw : ctx.measureText(ch).width));
  const total = widths.reduce((a, b) => a + b, 0);
  const scaled = maxW && total > maxW ? maxW / total : 1;
  let px = x;
  if (align === 'center') px = x - (total * scaled) / 2;
  else if (align === 'right') px = x - total * scaled;
  const sy = snap(y);
  for (let i = 0; i < chars.length; i++) {
    ctx.fillText(chars[i], snap(px), sy);
    px += widths[i] * scaled;
  }
}

// 中文按字符折行；返回行数组（不做绘制）
export function wrapLines(ctx, text, maxW, maxLines = 2) {
  const chars = Array.from(text || '');
  const lines = [];
  let cur = '';
  for (const c of chars) {
    if (ctx.measureText(cur + c).width > maxW && cur) {
      lines.push(cur);
      cur = c;
      if (lines.length >= maxLines) break;
    } else {
      cur += c;
    }
  }
  if (lines.length < maxLines && cur) lines.push(cur);
  return lines;
}

// 段落：左对齐 + 悬挂缩进；第 1 行从 x 起，续行从 x + indent 起（indent=0 即全左对齐）
export function drawParagraph(ctx, lines, x, y, lineH, opts = {}) {
  const { indent = 0, align = 'left', size = TYPE.body, weight = '', color = null, maxW = null, family = null } = opts;
  setFont(ctx, size, weight, family);
  if (color) ctx.fillStyle = color;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  for (let i = 0; i < lines.length; i++) {
    const lx = align === 'center'
      ? x - ctx.measureText(lines[i]).width / 2
      : x + (i > 0 ? indent : 0);
    const tx = snap(lx);
    const ty = snap(y + i * lineH);
    if (maxW) ctx.fillText(lines[i], tx, ty, maxW);
    else ctx.fillText(lines[i], tx, ty);
  }
}

// 页面左右安全边：内容区 x 与宽度，所有页面统一取 24px 外边距
export function safeBox(w, safe = { left: 0, right: 0 }) {
  const left = snap((safe.left || 0) + SPACE.lg);
  const right = snap(w - (safe.right || 0) - SPACE.lg);
  return { x: left, w: Math.max(0, right - left) };
}
