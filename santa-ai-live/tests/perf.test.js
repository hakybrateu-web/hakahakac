// The phone performance policy: resolution drops before detail does. Pure
// functions, so the thresholds can be checked without a GPU.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MIN_RENDER_SCALE, MAX_RENDER_SCALE, stepRenderScale } from '../src/perf.js';

test('one slow window is not enough to change resolution', () => {
  const first = stepRenderScale(1, 24);
  assert.equal(first.scale, 1);
  assert.equal(first.slow, 1);
});

test('two slow windows in a row drop the internal resolution', () => {
  let state = { scale: 1, slow: 0, fast: 0 };
  state = stepRenderScale(state.scale, 24, state.slow, state.fast);
  state = stepRenderScale(state.scale, 24, state.slow, state.fast);
  assert.ok(state.scale < 1);
  assert.ok(state.scale >= MIN_RENDER_SCALE);
  assert.equal(state.slow, 0);
});

test('a recovery window resets the slow counter', () => {
  let state = stepRenderScale(1, 22);
  state = stepRenderScale(state.scale, 45, state.slow, state.fast);
  assert.equal(state.slow, 0);
  assert.equal(state.scale, 1);
});

test('resolution never falls below the floor', () => {
  let state = { scale: MIN_RENDER_SCALE, slow: 0, fast: 0 };
  for (let i = 0; i < 20; i += 1) {
    state = stepRenderScale(state.scale, 12, state.slow, state.fast);
  }
  assert.equal(state.scale, MIN_RENDER_SCALE);
});

test('plenty of headroom walks the resolution back up, capped at native', () => {
  let state = { scale: MIN_RENDER_SCALE, slow: 0, fast: 0 };
  for (let i = 0; i < 60; i += 1) {
    state = stepRenderScale(state.scale, 60, state.slow, state.fast);
  }
  assert.equal(state.scale, MAX_RENDER_SCALE);
});

test('the middle band leaves the scale alone', () => {
  let state = { scale: 0.8, slow: 0, fast: 0 };
  for (let i = 0; i < 10; i += 1) {
    state = stepRenderScale(state.scale, 45, state.slow, state.fast);
  }
  assert.equal(state.scale, 0.8);
});

test('a bad input cannot push the scale out of range', () => {
  assert.ok(stepRenderScale(9, 60).scale <= MAX_RENDER_SCALE);
  assert.ok(stepRenderScale(0, 10).scale >= MIN_RENDER_SCALE);
});
