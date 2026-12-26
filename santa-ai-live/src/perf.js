// Dynamic resolution for phone GPUs. Phones are fill-rate bound: when the frame
// rate sags, shrink the internal render buffer before giving up on scene detail
// (the same trick three.js's own examples and most WebGL games use). Pure and
// testable, so the policy is not buried inside the animation loop.

export const MIN_RENDER_SCALE = 0.62;
export const MAX_RENDER_SCALE = 1;

const SLOW_FPS = 30; // sags below this for two windows in a row
const FAST_FPS = 52; // headroom above this for six windows in a row
const SLOW_WINDOWS = 2;
const FAST_WINDOWS = 6;
const DROP_STEP = 0.12;
const RISE_STEP = 0.06;

function clampScale(scale) {
  return Math.max(MIN_RENDER_SCALE, Math.min(MAX_RENDER_SCALE, Number(scale.toFixed(2))));
}

/**
 * One 2-second fps window worth of policy.
 * `scale` is the current internal resolution multiplier, `slow`/`fast` are the
 * consecutive-window counters carried in from the previous window.
 * Returns the next scale and counters.
 */
export function stepRenderScale(scale, fps, slow = 0, fast = 0) {
  const slowNext = fps < SLOW_FPS ? slow + 1 : 0;
  const fastNext = fps > FAST_FPS ? fast + 1 : 0;
  let next = clampScale(scale);
  let slowOut = slowNext;
  let fastOut = fastNext;

  if (slowNext >= SLOW_WINDOWS && next > MIN_RENDER_SCALE) {
    next = clampScale(next - DROP_STEP);
    slowOut = 0;
  } else if (fastNext >= FAST_WINDOWS && next < MAX_RENDER_SCALE) {
    next = clampScale(next + RISE_STEP);
    fastOut = 0;
  }
  return { scale: next, slow: slowOut, fast: fastOut };
}
