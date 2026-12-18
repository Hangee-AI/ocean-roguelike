// P20-09 统一转场：进入战斗 / Boss 入场后 / 结算 / 回菜单 四处共用同一节奏。
// 视觉：墨色遮罩自上而下收拢（同一 easeOut 曲线，无弹跳/线性），不锁输入。
// 「减少动效」降级为 0.12s（≤0.2s）；输入锁恒为 0ms（转场只做视觉过渡，不吞操作）。
import { COLOR as C, alpha, MOTION } from './design/tokens.js';

export const TRANSITION_KINDS = Object.freeze(['enter', 'boss', 'result', 'menu']);
export const TRANSITION_DUR = 0.36;          // 正常节奏（≤0.6s）
export const TRANSITION_DUR_REDUCED = 0.12;  // 减少动效降级（≤0.2s）
export const TRANSITION_INPUT_LOCK = 0;      // 不遮输入

export function transitionDuration(kind, reduceMotion = false) {
  if (!TRANSITION_KINDS.includes(kind)) return TRANSITION_DUR;
  return reduceMotion ? TRANSITION_DUR_REDUCED : TRANSITION_DUR;
}

// 进度 k∈[0,1] → 遮罩透明度；与四类转场共用
export function transitionAlpha(k) {
  const x = Math.max(0, Math.min(1, Number(k) || 0));
  const inv = 1 - x;
  return inv * inv;
}

// 统一转场绘制：墨色遮罩 + 顶部一条黄铜收束线（无渐变闪烁）
export function drawTransitionOverlay(ctx, w, h, k, opts = {}) {
  const a = transitionAlpha(k);
  if (a <= 0.002) return;
  ctx.save();
  ctx.fillStyle = alpha(C.inkWash, Math.min(0.96, a));
  ctx.fillRect(0, 0, w, h);
  if (a > 0.08) {
    const lineA = a * 0.45;
    ctx.fillStyle = alpha(C.brass, lineA);
    const y = Math.round(h * 0.5 - 1);
    const inset = Math.round(w * 0.32 * (1 - Math.min(1, k * 1.6)));
    ctx.fillRect(inset, y, Math.max(0, w - inset * 2), 1.5);
  }
  ctx.restore();
}

// 供探针/报告读取的统一规格（只读）
export function transitionSpec() {
  return {
    kinds: TRANSITION_KINDS.slice(),
    duration: TRANSITION_DUR,
    reducedDuration: TRANSITION_DUR_REDUCED,
    inputLockMs: TRANSITION_INPUT_LOCK,
    ease: MOTION.ease,
  };
}
