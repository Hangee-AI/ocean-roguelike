


import { COLOR as C, alpha, MOTION } from './design/tokens.js';

export const TRANSITION_KINDS = Object.freeze(['enter', 'boss', 'result', 'menu']);
export const TRANSITION_DUR = 0.36;          
export const TRANSITION_DUR_REDUCED = 0.12;  
export const TRANSITION_INPUT_LOCK = 0;      

export function transitionDuration(kind, reduceMotion = false) {
  if (!TRANSITION_KINDS.includes(kind)) return TRANSITION_DUR;
  return reduceMotion ? TRANSITION_DUR_REDUCED : TRANSITION_DUR;
}


export function transitionAlpha(k) {
  const x = Math.max(0, Math.min(1, Number(k) || 0));
  const inv = 1 - x;
  return inv * inv;
}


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


export function transitionSpec() {
  return {
    kinds: TRANSITION_KINDS.slice(),
    duration: TRANSITION_DUR,
    reducedDuration: TRANSITION_DUR_REDUCED,
    inputLockMs: TRANSITION_INPUT_LOCK,
    ease: MOTION.ease,
  };
}
