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

test('the stage offers a way into the operator panel and a sound check', () => {
  const html = read('index.html');
  const adminLinks = [...html.matchAll(/href="\/admin"/g)].length;
  assert.ok(adminLinks >= 1, 'the stage needs a visible link to /admin for TikTok connect');
  assert.match(html, /id="adminLink"/);
  assert.match(html, /connect TikTok/i);
  assert.match(html, /id="soundTestBtn"/, 'the stage needs a sound test button');
  assert.match(read('src/main.js'), /onSoundTest/, 'the sound test button must be wired up');
});

test('the stage ships a sound self-test behind ?diag', () => {
  const main = read('src/main.js');
  assert.match(main, /new URLSearchParams\(location\.search\)\.has\('diag'\)/);
  assert.match(main, /mountDiag/);
  const diag = read('src/diag.js');
  assert.match(diag, /decodeAudioData/, 'the diagnostic must test WebAudio decoding');
  assert.match(diag, /new Audio\(/, 'the diagnostic must test plain media element playback');
  assert.match(diag, /speechSynthesis/, 'the diagnostic must test the device voice');
  assert.match(diag, /api\/tts-status\?probe=1/, 'the diagnostic must probe the server voice');
});

test('the stage can connect TikTok without a password', () => {
  const html = read('index.html');
  for (const id of ['tiktokBtn', 'tiktokSheet', 'tiktokUser', 'tiktokConnect', 'tiktokDisconnect']) {
    assert.match(html, new RegExp(`id="${id}"`), `missing ${id}`);
  }
  const ui = read('src/ui.js');
  assert.match(ui, /onTiktokConnect/, 'the connect button must reach the socket');
  const main = read('src/main.js');
  assert.match(main, /t: 'connect'/, 'the stage must send the connect frame');
});

test('the operator panel can always get back to Santa', () => {
  const html = read('admin.html');
  const back = [...html.matchAll(/href="\/" [^>]*>← Back to Santa|class="back-btn"[^>]*href="\/"|href="\/" class="back-btn"/g)].length;
  assert.ok(back >= 2, 'the panel needs a back link at the top and the bottom');
  assert.match(html, /id="backToStage"/);
  const stageTest = read('src/main.js');
  assert.match(stageTest, /api\/voice-test/, 'TEST must use the real server voice');
});

test('the stage tells viewers what to do, in a line next to Santa', () => {
  const html = read('index.html');
  const cta = /id="santaCta"[\s\S]*?Talk to Santa, ask him anything!/i.exec(html);
  assert.ok(cta, 'index.html needs the "Talk to Santa, ask him anything!" call to action');
  assert.match(html, /class="santa-cta"/, 'the call to action needs its overlay wrapper');
  const css = read('src/styles.css');
  assert.match(css, /\.santa-cta\s*\{[^}]*position:\s*absolute/, 'the call to action must float over the 3D stage');
  assert.match(css, /\.santa-cta-pill\s*\{[^}]*text-transform:\s*uppercase/, 'the line is set in uppercase');
  assert.match(css, /\.santa-cta\s*\{[^}]*pointer-events:\s*none/, 'the call to action must not swallow taps');
  // It used to sit at left:50% / top:31%, right across Santa's face.
  const ctaCss = /\.santa-cta\s*\{([^}]*)\}/.exec(css);
  assert.ok(ctaCss, '.santa-cta must have a rule');
  assert.match(ctaCss[1], /right:\s*10px/, 'the call to action lives in the right corner');
  assert.match(ctaCss[1], /bottom:/, 'the call to action is anchored to the bottom corner');
  assert.doesNotMatch(ctaCss[1], /left:\s*50%/, "the call to action must not cover Santa's face");
  assert.doesNotMatch(ctaCss[1], /top:\s*31%/, "the call to action must not cover Santa's face");
  // Santa's caption owns the bottom of the stage, so the pill steps aside while
  // he speaks instead of sitting on top of his words.
  assert.match(css, /\.santa-cta\.is-away\s*\{[^}]*opacity:\s*0/, 'the pill hides while he speaks');
  assert.match(read('src/ui.js'), /cta\?\.classList\.add\('is-away'\)/, 'showCaption moves the pill away');
  assert.match(read('src/ui.js'), /cta\?\.classList\.remove\('is-away'\)/, 'hideCaption brings it back');
  // The letter card is the only reading surface left on the stage, and it must
  // leave that corner alone too.
  const letterCss = /\.letter\s*\{([^}]*)\}/.exec(css);
  assert.ok(letterCss, '.letter must have a rule');
  assert.match(letterCss[1], /left:\s*50%/, 'the letter is centred');
  assert.match(letterCss[1], /width:\s*min\(/, 'the letter never runs off a phone');
  assert.doesNotMatch(read('index.html'), /id="chat"/, 'the chat column is gone: comments arrive as letters');
});

test('join cards stay small and quiet so they never take over the stage', () => {
  const css = read('src/styles.css');
  const card = /\.join-card\s*\{([^}]*)\}/.exec(css);
  assert.ok(card, '.join-card must have a rule');
  const font = Number((/font-size:\s*([\d.]+)px/.exec(card[1]) || [])[1]);
  assert.ok(font > 0 && font <= 11, `join cards must stay small, got ${font}px`);
  assert.match(card[1], /border-radius:\s*999px/, 'join cards are pills, not boxes');
  const ui = read('src/ui.js');
  assert.match(ui, /joinLayer\.children\.length > 2/, 'at most two join cards on screen');
});

test('a stage with no TikTok connection says so instead of looking broken', () => {
  const ui = read('src/ui.js');
  assert.match(ui, /TikTok is not connected/, 'the footer must explain why no comments arrive');
  assert.match(ui, /tap TikTok so Santa can read the comments/);
});

test('the phone remembers the LIVE and reconnects after a server restart', () => {
  const main = read('src/main.js');
  assert.match(main, /santa\.tiktokUser/, 'the connected username must be remembered on the device');
  assert.match(main, /localStorage\.setItem\(TIKTOK_USER_KEY/, 'the stage must write the remembered username');
  assert.match(main, /maybeReconnectTiktok/, 'the stage must retry the known LIVE when the server is offline');
  assert.match(main, /manualDisconnect/, 'an explicit Disconnect must not be undone by the auto reconnect');
  assert.match(read('src/admin.js'), /localStorage\.setItem\('santa\.tiktokUser'/, 'connecting from the panel must also be remembered');
});

test('the operator panel asks for the AI provider list with GET', () => {
  const admin = read('src/admin.js');
  // api() defaults to POST; a POST to the status endpoint answers without the
  // provider list, which left the dropdown empty.
  assert.ok(admin.includes("api('/api/admin/llm', { token, method: 'GET' })"), 'the status call must be a GET');
  assert.match(read('admin.html'), /id="llmProvider"/, 'the panel renders a provider picker');
  assert.match(read('admin.html'), /id="llmKey"/, 'the panel has a field for the key');
});
