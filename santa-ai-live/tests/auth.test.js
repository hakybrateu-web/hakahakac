// Access rules: open by default (one-operator stream, no password), locked the
// moment ADMIN_TOKEN is set. Pure functions, so both modes are provable here
// without booting a second server.
import test from 'node:test';
import assert from 'node:assert/strict';
import { checkToken, isOpen, safeEqual } from '../server/auth.js';

test('open mode lets anyone act as the operator', () => {
  assert.equal(isOpen(''), true);
  assert.equal(isOpen(undefined), true);
  assert.equal(isOpen(null), true);
  assert.equal(checkToken('', ''), true);
  assert.equal(checkToken('', 'anything'), true);
});

test('a configured password is required and compared exactly', () => {
  const secret = 'north-pole-2026';
  assert.equal(isOpen(secret), false);
  assert.equal(checkToken(secret, secret), true);
  assert.equal(checkToken(secret, ''), false);
  assert.equal(checkToken(secret, 'north-pole-2025'), false);
  assert.equal(checkToken(secret, secret + ' '), false);
  assert.equal(checkToken(secret, undefined), false);
});

test('safeEqual never throws and rejects different lengths', () => {
  assert.equal(safeEqual('abc', 'abc'), true);
  assert.equal(safeEqual('abc', 'abd'), false);
  assert.equal(safeEqual('abc', 'abcd'), false);
  assert.equal(safeEqual(undefined, undefined), true);
  assert.equal(safeEqual(undefined, ''), true);
});
