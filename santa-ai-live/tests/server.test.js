// End-to-end HTTP + WebSocket test of the real server module.
// Boots on an ephemeral port, then drives the same endpoints the admin panel uses.
process.env.NODE_ENV = 'test';
process.env.PORT = '0';
process.env.HOST = '127.0.0.1';
process.env.TTS_ENGINE = 'browser';
process.env.ALLOW_SIMULATION = 'true';
process.env.LOG_LEVEL = 'error';
process.env.TICK_MS = '20';
process.env.JOIN_BATCH_MS = '40';
process.env.GIFT_FLUSH_MS = '30';
process.env.LIKE_BATCH_MS = '30';
process.env.SPEECH_TAIL_MS = '5';

import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import WebSocket from 'ws';

let mod;
let base;

before(async () => {
  // A saved AI choice from a previous run must not leak into this one.
  const fsMod = await import('node:fs');
  const { config } = await import('../server/config.js');
  fsMod.rmSync(`${config.dataDir}/runtime-llm.json`, { force: true });
  mod = await import('../server/index.js');
  if (!mod.server.listening) await once(mod.server, 'listening');
  base = `http://127.0.0.1:${mod.server.address().port}`;
});

after(async () => {
  await mod.tiktok.disconnect({ silent: true }).catch(() => {});
  mod.game.stop();
  await new Promise((resolve) => mod.server.close(resolve));
});

const api = (path, { method = 'GET', body, token } = {}) =>
  fetch(base + path, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

test('health and public state are available without a token', async () => {
  const health = await (await api('/health')).json();
  assert.equal(health.ok, true);
  assert.match(health.version, /^\d+\.\d+\.\d+/);
  const state = await (await api('/api/state')).json();
  assert.equal(state.ok, true);
  assert.equal(typeof state.state.settings.aiEnabled, 'boolean');
  assert.equal(Array.isArray(state.state.feed), true);
  assert.equal(state.state.simulation, true);
});

test('the public voice diagnostics describe the TTS engine without leaking secrets', async () => {
  const res = await api('/api/tts-status');
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.ok(['edge', 'browser'].includes(body.tts.engine));
  assert.equal(typeof body.tts.failures, 'number');
  assert.equal(typeof body.tts.ready, 'boolean');
  assert.ok(!('token' in body.tts), 'the status must not contain credentials');
});

test('the TTS audio is served under both addresses, with a real body', async () => {
  const fsMod = await import('node:fs');
  const pathMod = await import('node:path');
  const cryptoMod = await import('node:crypto');
  const hash = cryptoMod.createHash('sha1').update('test-audio').digest('hex').slice(0, 20);
  const dir = pathMod.resolve('.', 'data', 'tts-cache');
  fsMod.mkdirSync(dir, { recursive: true });
  const file = pathMod.join(dir, hash + '.mp3');
  const body = Buffer.alloc(2048, 0x55);
  fsMod.writeFileSync(file, body);
  try {
    for (const url of [`/tts/${hash}.mp3`, `/api/audio?id=${hash}`, `/api/audio/${hash}.mp3`]) {
      const res = await api(url);
      assert.equal(res.status, 200, url);
      assert.equal(res.headers.get('content-type'), 'audio/mpeg', url);
      const bytes = Buffer.from(await res.arrayBuffer());
      assert.equal(bytes.length, body.length, url);
      assert.equal(res.headers.get('content-length'), String(body.length), `${url} must send Content-Length`);
    }
    assert.equal((await api('/tts/not-a-hash.mp3')).status, 404);
    assert.equal((await api('/api/audio?id=zzz')).status, 404);
  } finally {
    fsMod.rmSync(file, { force: true });
  }
});

test('the one-tap voice test endpoint reports a real line or an honest no', async () => {
  const res = await api('/api/voice-test');
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(typeof body.voice, 'boolean');
  if (body.voice) {
    assert.match(body.url, /^\/tts\/[a-f0-9]{20}\.mp3$/);
    assert.match(body.altUrl, /^\/api\/audio\?id=[a-f0-9]{20}$/);
  } else {
    assert.ok(body.tts, 'a no must still explain the engine state');
  }
});

test('the voice test always uses the one Santa voice', async () => {
  const res = await api('/api/voice-test?lang=sr');
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.lang, 'en', 'there is no second language any more');
  assert.equal(typeof body.voice, 'boolean');
  if (body.voice) assert.match(body.url, /^\/tts\/[a-f0-9]{20}\.mp3$/);
  else assert.ok(body.tts, 'a no must still explain the engine state');
});

test('fingerprinted assets are cached for a year, HTML is always revalidated', async () => {
  const fsMod = await import('node:fs');
  const pathMod = await import('node:path');
  const { config } = await import('../server/config.js');
  const assets = pathMod.join(config.publicDir, 'assets');
  if (!fsMod.existsSync(assets)) return; // no build in this checkout
  const file = fsMod.readdirSync(assets).find((f) => f.endsWith('.js'));
  assert.ok(file, 'the build must emit at least one script');
  const assetRes = await fetch(`${base}/assets/${file}`);
  assert.equal(assetRes.status, 200);
  assert.match(assetRes.headers.get('cache-control') || '', /immutable/, 'hashed assets can be kept');
  const htmlRes = await fetch(base + '/');
  assert.match(htmlRes.headers.get('cache-control') || '', /no-cache/, 'the stage HTML must never be stale');
});

test('the conversation AI can be configured from the operator panel', async () => {
  const before = await (await api('/api/admin/llm')).json();
  assert.equal(before.ok, true);
  assert.ok(Array.isArray(before.providers) && before.providers.length >= 4, 'the panel lists the providers');

  const noKey = await api('/api/admin/llm', { method: 'POST', body: { provider: 'groq' } });
  assert.equal(noKey.status, 400, 'a hosted provider without a key is rejected');
  assert.equal((await noKey.json()).error, 'missing_key');

  const saved = await api('/api/admin/llm', { method: 'POST', body: { provider: 'groq', apiKey: 'gsk_test_123456789' } });
  assert.equal(saved.status, 200);
  const body = await saved.json();
  assert.equal(body.llm.enabled, true);
  assert.equal(body.llm.provider, 'groq');
  assert.match(body.llm.url, /api\.groq\.com/, 'the provider preset fills the URL');
  assert.equal(body.llm.hasKey, true);
  assert.doesNotMatch(JSON.stringify(body), /gsk_test_123456789/, 'the key is never echoed back');

  const probe = await api('/api/admin/llm', { method: 'POST' });
  const probeBody = await probe.json();
  assert.equal(probeBody.ok, true);
  assert.ok(Array.isArray(probeBody.providers) && probeBody.providers.length >= 4, 'a body-less POST answers like the GET, list included');
  assert.equal(probeBody.llm.provider, 'groq', 'and changes nothing');

  const off = await api('/api/admin/llm', { method: 'POST', body: { enabled: false } });
  assert.equal((await off.json()).llm.enabled, false, 'the AI can be turned off again');

  // Leave no trace for the other tests or the next run.
  const fsMod = await import('node:fs');
  const { config } = await import('../server/config.js');
  fsMod.rmSync(`${config.dataDir}/runtime-llm.json`, { force: true });
});

test('the AI endpoints are behind the operator password', async () => {
  const res = await api('/api/admin/llm', { token: 'wrong-token' });
  // In open mode any token is accepted; with a password configured this is a 401.
  const { config } = await import('../server/config.js');
  if (config.adminToken) assert.equal(res.status, 401);
  else assert.equal(res.status, 200);
});

test('with no ADMIN_TOKEN configured the operator API is open (no password)', async () => {
  const { config } = await import('../server/config.js');
  assert.equal(config.adminToken, '', 'the test run must not have a password configured');
  const login = await (await api('/api/admin/login', { method: 'POST', body: { token: '' } })).json();
  assert.equal(login.ok, true);
  assert.equal(login.open, true);
  const res = await api('/api/admin/settings', { method: 'POST', body: { aiEnabled: true } });
  assert.equal(res.status, 200);
});

test('admin login, settings and gesture endpoints work', async () => {
  const token = (await import('../server/config.js')).config.adminToken || '';
  const login = await api('/api/admin/login', { method: 'POST', body: { token } });
  assert.equal(login.status, 200);
  const settings = await (await api('/api/admin/settings', { method: 'POST', body: { volume: 0.42, rate: 1.15, lipSync: false }, token })).json();
  assert.equal(settings.ok, true);
  assert.equal(settings.settings.volume, 0.42);
  assert.equal(settings.settings.lipSync, false);
  const anim = await api('/api/admin/animation', { method: 'POST', body: { gesture: 'celebrate' }, token });
  assert.equal(anim.status, 200);
  const badAnim = await api('/api/admin/animation', { method: 'POST', body: { gesture: 'explode' }, token });
  assert.equal(badAnim.status, 400);
  // restore
  await api('/api/admin/settings', { method: 'POST', body: { lipSync: true, volume: 0.9, rate: 1 }, token });
});

test('a TikTok cookie or sign key can be saved from the panel and is validated', async () => {
  const { config } = await import('../server/config.js');
  const token = config.adminToken;

  // Bad shapes are refused, so a pasted web page never becomes a cookie.
  const badSession = await api('/api/admin/tiktok-auth', { method: 'POST', body: { sessionId: 'not a cookie!' }, token });
  assert.equal(badSession.status, 400);
  const badIdc = await api('/api/admin/tiktok-auth', { method: 'POST', body: { sessionId: 'a'.repeat(32), ttTargetIdc: 'us east!' }, token });
  assert.equal(badIdc.status, 400);
  const badKey = await api('/api/admin/tiktok-auth', { method: 'POST', body: { signApiKey: 'no' }, token });
  assert.equal(badKey.status, 400);

  const ok = await (await api('/api/admin/tiktok-auth', {
    method: 'POST',
    body: { sessionId: 'b'.repeat(32), ttTargetIdc: 'useast1a', signApiKey: 'euler_test_key_1' },
    token,
  })).json();
  assert.equal(ok.ok, true);
  assert.equal(ok.hasCookie, true);
  assert.equal(ok.hasSignKey, true);
  // The running config is updated, so the next Connect uses it without a redeploy.
  assert.equal(config.tiktok.sessionId, 'b'.repeat(32));
  assert.equal(config.tiktok.ttTargetIdc, 'useast1a');
  assert.equal(config.tiktok.signApiKey, 'euler_test_key_1');

  // Leave the process as we found it.
  await api('/api/admin/tiktok-auth', { method: 'POST', body: {}, token });
  assert.equal(config.tiktok.sessionId, '');
});

test('test dialogue, test events, emergency stop and clear memory all do real work', async () => {
  const { config } = await import('../server/config.js');
  const token = config.adminToken;

  const say = await (await api('/api/admin/test-say', { method: 'POST', body: { text: 'Ho ho ho, test line.', name: 'Operator' }, token })).json();
  assert.equal(say.ok, true);
  assert.equal(say.spoken, 'Ho ho ho, test line.');

  const event = await (await api('/api/admin/test-event', { method: 'POST', body: { type: 'chat', user: { uniqueId: 'test:ana', nickname: 'Ana' }, text: 'tell me a joke' }, token })).json();
  assert.equal(event.ok, true);
  assert.equal(event.result.ok, true);

  const run = await (await api('/api/admin/test-event', { method: 'POST', body: { type: 'gift', user: { uniqueId: 'test:ana', nickname: 'Ana' }, giftName: 'Rose', count: 2, coins: 2 }, token })).json();
  assert.equal(run.ok, true);

  await new Promise((r) => setTimeout(r, 200));
  let state = (await (await api('/api/state')).json()).state;
  assert.ok(state.feed.some((f) => f.test), 'test events are flagged in state');
  assert.ok(state.stats.comments >= 1 && state.stats.gifts >= 2);

  const stop = await api('/api/admin/stop-speech', { method: 'POST', token });
  assert.equal(stop.status, 200);
  state = (await (await api('/api/state')).json()).state;
  assert.equal(state.speaking, null);

  const clear = await api('/api/admin/clear-memory', { method: 'POST', token });
  assert.equal(clear.status, 200);
  state = (await (await api('/api/state')).json()).state;
  assert.equal(state.viewers.length, 0);

  const check = await (await api('/api/admin/check-comment', { method: 'POST', body: { text: 'free coins https://x.example' }, token })).json();
  assert.equal(check.verdict.allowed, false);
});

test('avatar proxy falls back to a generated SVG and unknown audio is 404', async () => {
  const res = await fetch(base + '/avatar/unknown_viewer?n=Ana');
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type') || '', /image\/svg\+xml/);
  const svg = await res.text();
  assert.match(svg, /<svg/);
  assert.match(svg, />A</);
  const audio = await fetch(base + '/tts/' + '0'.repeat(20) + '.mp3');
  assert.equal(audio.status, 404);
  const badPath = await fetch(base + '/tts/../../package.json');
  assert.equal(badPath.status, 404);
});

function wsClient() {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(base.replace('http', 'ws') + '/ws');
    const inbox = [];
    ws.on('message', (raw) => inbox.push(JSON.parse(raw.toString())));
    ws.on('open', () => resolve({ ws, inbox, send: (m) => ws.send(JSON.stringify(m)) }));
    ws.on('error', reject);
  });
}

test('the stage socket gets hello/state and can run the show without a token', async () => {
  const { config } = await import('../server/config.js');
  const client = await wsClient();
  const hello = await waitFor(client.inbox, (m) => m.t === 'hello');
  assert.ok(hello.data.state.settings);
  client.send({ t: 'hello', role: 'stage' });
  await waitFor(client.inbox, (m) => m.t === 'state');

  // open mode: the stage may connect TikTok and drive the show directly
  client.send({ t: 'connect', username: '' });
  const connectErr = await waitFor(client.inbox, (m) => m.t === 'connector' || (m.t === 'error' && m.data?.code !== 'unauthorized'));
  assert.ok(connectErr, 'the connector should answer instead of demanding a password');

  client.send({ t: 'stop-speech' });
  await waitFor(client.inbox, (m) => m.t === 'state');

  client.send({ t: 'animation', gesture: 'wave' });
  const anim = await waitFor(client.inbox, (m) => m.t === 'animation');
  assert.equal(anim.data.gesture, 'wave');

  client.send({ t: 'test-say', text: 'Admin socket line works.' });
  const speak = await waitFor(client.inbox, (m) => m.t === 'speak');
  assert.match(speak.data.text, /Admin socket line/);
  assert.equal(speak.data.voiceEnabled, true);

  // The stage confirms it finished; the director then frees the queue.
  const mark = client.inbox.length;
  client.send({ t: 'speech-end', id: speak.data.id });
  await waitFor(client.inbox, (m) => m.t === 'state' && m.data.speaking === null, 3000, mark);

  client.ws.close();
  await once(client.ws, 'close');
});

test('the root route serves the stage (built dist or a build reminder)', async () => {
  const res = await fetch(base + '/');
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.ok(html.length > 100);
});

function waitFor(inbox, predicate, timeoutMs = 2500, since = 0) {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const check = () => {
      const found = inbox.slice(since).find(predicate);
      if (found) return resolve(found);
      if (Date.now() - started > timeoutMs) return reject(new Error('timed out waiting for ws message'));
      setTimeout(check, 15);
    };
    check();
  });
}
