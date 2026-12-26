import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, normalizeEvent } from '../server/game.js';
import { config as baseConfig } from '../server/config.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const speaks = (sent) => sent.filter((m) => m.t === 'speak').map((m) => m.data);

function makeGame(overrides = {}) {
  const cfg = {
    ...baseConfig,
    replyCooldownMs: 0,
    chatReplyCooldownMs: 0,
    perViewerChatCooldownMs: 0,
    idleMinMs: 60 * 60 * 1000,
    idleMaxMs: 60 * 60 * 1000,
    allowSimulation: true,
    maxQueue: 20,
    timings: { giftFlushMs: 40, streakFlushMs: 55, joinBatchMs: 50, likeBatchMs: 40, tickMs: 20, speechTailMs: 5 },
    ...overrides,
  };
  const sent = [];
  const tts = {
    spoken: [],
    async synthesize(text) {
      this.spoken.push(text);
      return { url: '/tts/' + 'a'.repeat(20) + '.mp3', estimateMs: 500 };
    },
    status: () => ({ engine: 'edge', ready: true, failures: 0 }),
  };
  const game = createGame({ config: cfg, tts, broadcast: (m) => sent.push(m) });
  return { game, sent, tts, cfg };
}

function chat(uniqueId, nickname, text) {
  return { type: 'chat', user: { uniqueId, nickname, avatarUrl: null }, text };
}
function gift(uniqueId, nickname, giftName, count, comboId, repeatEnd = true, coins = 5) {
  return { type: 'gift', user: { uniqueId, nickname }, giftName, count, comboId, repeatEnd, coins };
}

test('normalizeEvent keeps only real event shapes and clamps counts', () => {
  assert.equal(normalizeEvent({ type: 'nope', user: { uniqueId: 'a' } }), null);
  assert.equal(normalizeEvent({ type: 'chat', text: 'hi' }), null, 'no user = invalid');
  assert.equal(normalizeEvent({ type: 'chat', user: { uniqueId: 'a' }, text: '   ' }), null);
  const g = normalizeEvent({ type: 'gift', user: { uniqueId: 'a' }, giftName: 'Rose', count: 999999, coins: -5 });
  assert.equal(g.count, 100000);
  assert.equal(g.coins, 0);
  const v = normalizeEvent({ type: 'viewer_count', viewerCount: 42 });
  assert.equal(v.type, 'viewer_count');
  assert.equal(v.viewerCount, 42);
});

test('blocked comments are logged as hidden and never spoken', async () => {
  const { game, sent } = makeGame();
  const res = game.ingest(chat('u1', 'Ana', 'cheap gifts at https://scam.example'));
  assert.equal(res.filtered, 'link');
  await wait(120);
  assert.equal(speaks(sent).length, 0);
  const hidden = game.state().feed.find((f) => f.kind === 'comment');
  assert.equal(hidden.hidden, true);
  game.stop();
});

test('a real chat question becomes one spoken line with audio and a caption', async () => {
  const { game, sent, tts } = makeGame();
  game.ingest(chat('u2', 'Marko', 'tell me a joke please'));
  await wait(150);
  const said = speaks(sent);
  assert.equal(said.length, 1);
  assert.ok(said[0].text.length > 20);
  assert.match(said[0].audioUrl, /^\/tts\//);
  assert.equal(said[0].viewer.displayName, 'Marko');
  assert.ok(tts.spoken.length === 1);
  const feedText = game.state().feed.find((f) => f.kind === 'santa');
  assert.equal(feedText.text, said[0].text);
  game.stop();
});

test('AI off silences autonomous speech, but the operator test button still speaks', async () => {
  const { game, sent } = makeGame();
  game.updateSettings({ aiEnabled: false });
  game.ingest(chat('u3', 'Jelena', 'hello santa'));
  game.ingest(gift('u3', 'Jelena', 'Rose', 5, 'c1'));
  await wait(160);
  assert.equal(speaks(sent).length, 0, 'no autonomous speech while AI is off');
  assert.equal(game.state().queue, 0);
  game.testSay('Ho ho ho, this is the operator speaking.', 'Operator');
  await wait(80);
  assert.equal(speaks(sent).length, 1, 'test dialogue must work while AI is paused');
  game.stop();
});

test('gift streaks are merged into one thank-you with the final count', async () => {
  const { game, sent } = makeGame();
  game.ingest(gift('u4', 'Nikola', 'Rose', 1, 'combo-9', false));
  game.ingest(gift('u4', 'Nikola', 'Rose', 1, 'combo-9', false));
  game.ingest(gift('u4', 'Nikola', 'Rose', 1, 'combo-9', true));
  await wait(140);
  const bursts = sent.filter((m) => m.t === 'gift-burst').map((m) => m.data);
  assert.equal(bursts.length, 1, 'three gift messages = one burst');
  assert.equal(bursts[0].count, 3);
  const said = speaks(sent);
  assert.equal(said.length, 1);
  assert.match(said[0].text, /Nikola/);
  assert.match(said[0].text, /Rose/);
  assert.equal(game.state().stats.gifts, 3);
  game.stop();
});

test('by default a join is shown but never spoken', async () => {
  const { game, sent } = makeGame();
  for (const [id, name] of [['a', 'Ada'], ['b', 'Bob']]) {
    game.ingest({ type: 'join', user: { uniqueId: id, nickname: name } });
  }
  await wait(160);
  assert.equal(speaks(sent).length, 0, 'Santa must not greet viewers unless asked to');
  assert.equal(game.state().stats.joins, 2);
  const joins = game.state().feed.filter((f) => f.kind === 'join');
  assert.ok(joins.length >= 2, 'the join cards still reach the stage');
  game.stop();
});

test('a burst of joins is greeted as a group when the operator enables it', async () => {
  const { game, sent } = makeGame();
  game.updateSettings({ greetJoins: true });
  for (const [id, name] of [['a', 'Ada'], ['b', 'Bob'], ['c', 'Cid']]) {
    game.ingest({ type: 'join', user: { uniqueId: id, nickname: name } });
  }
  await wait(140);
  const said = speaks(sent);
  assert.equal(said.length, 1, 'one greeting for three joins');
  for (const name of ['Ada', 'Bob', 'Cid']) assert.match(said[0].text, new RegExp(name));
  assert.equal(game.state().stats.joins, 3);
  game.stop();
});

test('a like burst produces one aggregate broadcast and one thanks', async () => {
  const { game, sent } = makeGame();
  for (let i = 0; i < 7; i++) game.ingest({ type: 'like', user: { uniqueId: 'liker', nickname: 'Luka' }, count: 1 });
  await wait(140);
  const likes = sent.filter((m) => m.t === 'likes').map((m) => m.data);
  assert.equal(likes.length, 1);
  assert.equal(likes[0].total, 7);
  assert.equal(speaks(sent).length, 1);
  assert.equal(game.state().stats.likes, 7);
  game.stop();
});

test('emergency stop cancels the in-flight line and clears the queue', async () => {
  const { game, sent } = makeGame();
  game.ingest(chat('u5', 'Petar', 'sing me a song'));
  await wait(100);
  assert.equal(speaks(sent).length, 1);
  assert.ok(game.state().speaking);
  game.emergencyStop();
  assert.equal(game.state().speaking, null);
  assert.equal(game.state().queue, 0);
  assert.equal(sent.filter((m) => m.t === 'speech-cancel').length, 1);
  await wait(80);
  assert.equal(speaks(sent).length, 1, 'nothing new starts after the stop');
  game.stop();
});

test('a stop during TTS synthesis prevents the line from playing afterwards', async () => {
  let release;
  const gate = new Promise((r) => (release = r));
  const cfg = {
    ...baseConfig,
    replyCooldownMs: 0,
    chatReplyCooldownMs: 0,
    perViewerChatCooldownMs: 0,
    idleMinMs: 1e9,
    idleMaxMs: 1e9,
    timings: { ...baseConfig.timings, tickMs: 20 },
  };
  const sent = [];
  const game = createGame({
    config: cfg,
    tts: { synthesize: async () => (await gate, { url: '/tts/' + 'b'.repeat(20) + '.mp3', estimateMs: 500 }), status: () => ({}) },
    broadcast: (m) => sent.push(m),
  });
  game.ingest(chat('u6', 'Iva', 'what is your favourite cookie'));
  await wait(60); // tick picks it up, synthesis hangs
  game.emergencyStop();
  release();
  await wait(120);
  assert.equal(speaks(sent).length, 0, 'cancelled synthesis must not start speech');
  game.stop();
});

test('settings are clamped and broadcast, and turning AI off cancels speech', async () => {
  const { game, sent } = makeGame();
  const s = game.updateSettings({ volume: 9, rate: 99, ttsEngine: 'edge', voiceName: 'en-GB-RyanNeural' });
  assert.equal(s.volume, 1);
  assert.equal(s.rate, 1.6);
  assert.ok(sent.some((m) => m.t === 'settings'));
  game.ingest(chat('u7', 'Mina', 'hello there'));
  await wait(100);
  assert.equal(speaks(sent).length, 1);
  game.updateSettings({ aiEnabled: false });
  assert.equal(game.state().speaking, null);
  assert.ok(sent.some((m) => m.t === 'speech-cancel'));
  game.stop();
});

test('memory is real, inspectable and clearable', async () => {
  const { game } = makeGame();
  game.ingest(chat('u8', 'Sara', 'are you real santa'));
  await wait(80);
  let state = game.state();
  assert.equal(state.viewers.length, 1);
  assert.equal(state.viewers[0].displayName, 'Sara');
  assert.ok(state.feed.length >= 2);
  assert.equal(game.getViewerAvatarUrl('u8'), null);
  game.clearMemory();
  state = game.state();
  assert.equal(state.viewers.length, 0);
  assert.equal(state.feed.length, 1);
  assert.equal(state.feed[0].text, 'Session memory cleared.');
  game.stop();
});

test('test events are labelled so the operator can never mistake them for LIVE', async () => {
  const { game, sent } = makeGame();
  game.ingest({ ...chat('test:ana', 'Ana', 'hello'), test: true });
  await wait(100);
  const said = speaks(sent);
  assert.equal(said.length, 1);
  assert.equal(said[0].test, true);
  assert.equal(game.state().test, true);
  game.stop();
});

test('connector status is stored and pushed to the stage', () => {
  const { game, sent } = makeGame();
  game.setConnector({ connector: 'connected', username: 'santaclaus', message: 'ok', roomId: '123' });
  const state = game.state();
  assert.equal(state.status.connector, 'connected');
  assert.equal(state.status.username, 'santaclaus');
  assert.ok(sent.some((m) => m.t === 'connector'));
  assert.ok(sent.some((m) => m.t === 'state'));
  game.stop();
});

test('TikTok room totals are used instead of double-counting likes and viewers', async () => {
  const { game } = makeGame();
  game.ingest({ type: 'like', user: { uniqueId: 'fan', nickname: 'Fan' }, count: 3, totalLikeCount: 120 });
  game.ingest({ type: 'like', user: { uniqueId: 'fan', nickname: 'Fan' }, count: 2, totalLikeCount: 122 });
  await wait(120);
  assert.equal(game.state().stats.likes, 122, 'room total wins over the sum of deltas');
  game.ingest({ type: 'viewer_count', viewerCount: 87 });
  assert.equal(game.state().stats.viewersNow, 87);
  assert.equal(game.state().status.viewers, 87);
  game.stop();
});

test('a quiet room stays quiet unless idle chatter is enabled', async () => {
  const { game, sent } = makeGame({ idleMinMs: 10, idleMaxMs: 25 });
  await wait(600);
  assert.equal(speaks(sent).length, 0, 'no unprompted lines by default');
  game.stop();
});

test('idle chatter speaks when the operator turns it on', async () => {
  const { game, sent } = makeGame({ idleMinMs: 10, idleMaxMs: 25 });
  game.updateSettings({ idleChatter: true });
  await wait(900);
  const said = speaks(sent);
  assert.ok(said.length >= 1, 'expected idle chatter');
  assert.equal(said[0].viewer, null);
  assert.equal(said[0].kind, 'idle');
  assert.ok(said[0].text.length > 15);
  game.stop();
});
