// Markup/CSS guards for the stage. These catch the class of bug that shipped in
// 1.0.0: a `.fatal { display: grid }` rule outranked the browser's
// `[hidden] { display: none }`, so the "no WebGL" panel sat on top of a perfectly
// healthy 3D scene on every device.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

test('the hidden attribute beats class display rules', () => {
  const css = read('src/styles.css');
  assert.match(
    css,
    /\[hidden\]\s*\{[^}]*display:\s*none\s*!important/,
    'styles.css needs a global [hidden] { display: none !important } rule',
  );
});

test('the fatal overlay is hidden by default and offers a reload', () => {
  const html = read('index.html');
  assert.match(html, /id="fatal"[^>]*\bhidden\b/, 'the fatal overlay must ship with the hidden attribute');
  assert.match(html, /id="fatalRetry"/, 'the fatal overlay needs a reload button');
  assert.match(read('src/main.js'), /getElementById\('fatalRetry'\)/, 'the reload button must be wired up');
});

test('the fatal message distinguishes WebGL 1 from WebGL 2', () => {
  const src = read('src/main.js');
  assert.match(src, /getContext\('webgl2'\)/);
  assert.match(src, /getContext\('webgl'\)/);
  assert.match(src, /webgl1/);
  assert.match(src, /needs WebGL 2/);
});

test('nothing else in the stage markup is a hidden element styled with display', () => {
  const html = read('index.html');
  const css = read('src/styles.css');
  const hiddenIds = [...html.matchAll(/id="([^"]+)"[^>]*\bhidden\b/g)].map((m) => m[1]);
  assert.ok(hiddenIds.length > 0, 'expected at least the fatal overlay to be hidden by default');
  for (const id of hiddenIds) {
    // A rule like `#id { display: ... }` would defeat [hidden] without the global rule.
    assert.doesNotMatch(css, new RegExp(`#${id}\\s*\\{[^}]*display:`), `#${id} must not force display`);
  }
});
