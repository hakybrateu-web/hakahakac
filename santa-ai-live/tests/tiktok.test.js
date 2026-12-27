import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { mapEvent, normalizeUsername, profilePicture, chatText, createTikTokSource, lastConnection } from '../server/tiktok.js';
import { config as baseConfig } from '../server/config.js';
import { createGame } from '../server/game.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test('profile pictures are read from every shape the unofficial API returns', () => {
  assert.equal(profilePicture({ profilePicture: { urls: ['https://p16-sign.tiktokcdn.com/a.jpg'] } }), 'https://p16-sign.tiktokcdn.com/a.jpg');
  assert.equal(profilePicture({ avatarThumb: { urlList: ['https://p16.tiktokcdn.com/b.jpg'] } }), 'https://p16.tiktokcdn.com/b.jpg');
  assert.equal(profilePicture({ avatarMedium: { uri: 'https://p16.tiktokcdn.com/c.jpg' } }), 'https://p16.tiktokcdn.com/c.jpg');
  assert.equal(profilePicture({ avatarThumb: { uri: 'not-a-url' } }), null);
  assert.equal(profilePicture({}), null);
});

test('usernames are accepted as @name or profile URLs, and junk is rejected', () => {
  assert.equal(normalizeUsername('@SantaClaus'), 'SantaClaus');
  assert.equal(normalizeUsername('https://www.tiktok.com/@santa.live?lang=en'), 'santa.live');
  assert.equal(normalizeUsername('  santa_1 '), 'santa_1');
  assert.equal(normalizeUsername('bad name'), '');
  assert.equal(normalizeUsername('https://example.com/x'), '');
  assert.equal(normalizeUsername('a'.repeat(50)), '');
});

test('the text is read from the decoded protobuf field the connector actually sends', () => {
  // tiktok-live-connector 2.6 emits the decoded WebcastChatMessage: the text is
  // `content`. Reading only `comment` (the legacy shape) silently dropped every
  // comment in production while joins and likes kept working.
  assert.equal(chatText({ content: 'hello santa' }), 'hello santa');
  assert.equal(chatText({ content: '  ' }), '');
  assert.equal(chatText({ comment: 'legacy shape' }), 'legacy shape');
  assert.equal(chatText({}), '');
  assert.equal(chatText({ content: 'x'.repeat(500) }).length, 400);
});

test('real connector payloads map onto the game event shape', () => {
  // Decoded proto User: id/displayId/nickname + avatarThumb.urlList.
  const user = {
    id: '7658301304506729489',
    displayId: 'ana',
    nickname: 'Ana 🎄',
    avatarThumb: { urlList: ['https://p16-sign.tiktokcdn.com/a.jpg'] },
  };

  // v2.6 shape (what the live connection emits today).
  const chat = mapEvent('chat', { user, content: 'hello santa', common: { createTime: '1765000000' } });
  assert.equal(chat.type, 'chat');
  assert.equal(chat.text, 'hello santa');
  assert.equal(chat.ts, 1765000000000);
  assert.equal(chat.user.avatarUrl, 'https://p16-sign.tiktokcdn.com/a.jpg');
  assert.equal(chat.user.nickname, 'Ana 🎄');

  // Legacy simplified shape still maps, so an older connector cannot break it.
  assert.equal(mapEvent('chat', { user, comment: 'legacy hello' }).text, 'legacy hello');
  assert.equal(mapEvent('chat', { user, content: 'a'.repeat(900) }).text.length, 400);

  const gift = mapEvent('gift', {
    user,
    giftId: '5655',
    repeatCount: 3,
    repeatEnd: 0,
    groupId: '77',
    gift: { name: 'Rose', diamondCount: 1 },
  });
  assert.equal(gift.type, 'gift');
  assert.equal(gift.giftName, 'Rose');
  assert.equal(gift.count, 3);
  assert.equal(gift.coins, 1);
  assert.equal(gift.streakId, '77');
  assert.equal(gift.streakEnd, false, 'repeatEnd 0 means the streak is still running');

  const giftEnd = mapEvent('gift', { user, giftId: '5655', repeatCount: 1, repeatEnd: 1, gift: { name: 'Rose', diamondCount: 1 } });
  assert.equal(giftEnd.streakEnd, true);

  // Legacy gift shapes keep working too.
  const legacyGift = mapEvent('gift', { user, giftId: 5655, repeatCount: 3, repeatEnd: false, comboId: '77', extendedGiftInfo: { name: 'Rose', diamond_count: 1 } });
  assert.equal(legacyGift.giftName, 'Rose');
  assert.equal(legacyGift.coins, 1);
  assert.equal(legacyGift.streakEnd, false);

  const giftNoMeta = mapEvent('gift', { user, giftId: 9, repeatCount: 1 });
  assert.equal(giftNoMeta.giftName, 'Gift 9');

  assert.equal(mapEvent('member', { user }).type, 'join');
  assert.equal(mapEvent('social', { user, action: 'follow' }).type, 'follow');
  assert.equal(mapEvent('social', { user, shareType: 'share_video' }).type, 'share');
  assert.equal(mapEvent('follow', { user }).type, 'follow');
  assert.equal(mapEvent('share', { user }).type, 'share');
  assert.equal(mapEvent('subscribe', { user }).type, 'subscribe');
  assert.equal(mapEvent('like', { user, likeCount: 12 }).count, 12);
  // The decoded room sequence message keeps the count in `total` (a string).
  assert.equal(mapEvent('roomUser', { total: '315', totalUser: '400' }).viewerCount, 315);
  assert.equal(mapEvent('roomUser', { viewerCount: 42 }).viewerCount, 42);
  assert.equal(mapEvent('roomUser', {}).viewerCount, 0);
  assert.equal(mapEvent('streamEnd', {}).type, 'stream_end');
  assert.equal(mapEvent('controlMessage', { user }), null, 'unknown events are ignored');
  assert.equal(mapEvent('chat', { user }), null, 'empty comments are ignored');
});

class FakeClient extends EventEmitter {
  static instances = [];
  // Set by the room-info test only: the other tests assert exact event counts.
  static roomInfo = null;
  constructor(username, options) {
    super();
    this.username = username;
    this.options = options;
    this.connectCalls = 0;
    this.disconnectCalls = 0;
    FakeClient.instances.push(this);
  }
  async connect() {
    this.connectCalls++;
    setImmediate(() =>
      this.emit('connected', {
        roomId: 'room-1',
        ...(FakeClient.roomInfo ? { roomInfo: FakeClient.roomInfo } : {}),
      }),
    );
    return { roomId: 'room-1' };
  }
  async disconnect() {
    this.disconnectCalls++;
    this.emit('disconnected', { reason: 'manual' });
  }
}

function sourceWithFake(overrides = {}) {
  FakeClient.instances = [];
  const events = [];
  const statuses = [];
  const src = createTikTokSource({
    config: { ...baseConfig, ...overrides, tiktok: { ...baseConfig.tiktok, retryMs: 15, ...(overrides.tiktok || {}) } },
    clientFactory: async () => FakeClient,
    onEvent: (e) => events.push(e),
    onStatus: (s) => statuses.push(s),
  });
  return { src, events, statuses };
}

test('connect / connected / disconnect lifecycle reaches the game exactly once per event', async () => {
  const { src, events, statuses } = sourceWithFake();
  const res = await src.connect('@santaclaus');
  assert.equal(res.ok, true);
  await wait(20);
  assert.equal(src.status().status, 'connected');
  assert.equal(src.status().username, 'santaclaus');
  assert.equal(FakeClient.instances.length, 1);
  assert.equal(FakeClient.instances[0].options.enableExtendedGiftInfo, true);

  const c = FakeClient.instances[0];
  c.emit('chat', { user: { uniqueId: 'u1', nickname: 'Ana' }, comment: 'hi santa' });
  c.emit('gift', { user: { uniqueId: 'u1', nickname: 'Ana' }, giftId: 1, repeatCount: 1, extendedGiftInfo: { name: 'Rose' } });
  assert.equal(events.length, 2);
  assert.equal(events[0].type, 'chat');
  assert.equal(events[1].type, 'gift');

  await src.disconnect();
  assert.equal(FakeClient.instances[0].disconnectCalls, 1);
  assert.equal(src.status().status, 'offline');
  assert.ok(statuses.some((s) => s.status === 'connecting'));
});

test('the room snapshot gives the stage a viewer count at connect', async () => {
  FakeClient.roomInfo = { data: { status: 2, stats: { total_user: 91 } } };
  const { src, events } = sourceWithFake();
  await src.connect('santaclaus');
  await wait(20);
  FakeClient.roomInfo = null;
  // The fake connector reports roomInfo in its connected payload, the way the real
  // one does with fetchRoomInfoOnConnect: 91 people were watching.
  assert.ok(
    events.some((e) => e.type === 'viewer_count' && e.viewerCount === 91),
    `viewer count seeded from room info, got: ${JSON.stringify(events)}`,
  );
  await src.disconnect();
});

test('an unexpected drop triggers a reconnect with the same username', async () => {
  const { src } = sourceWithFake();
  await src.connect('santaclaus');
  await wait(20);
  FakeClient.instances[0].emit('disconnected', { reason: 'socket closed' });
  assert.equal(src.status().status, 'reconnecting');
  await wait(80);
  assert.equal(FakeClient.instances.length, 2, 'a second client was created');
  assert.equal(FakeClient.instances[1].username, 'santaclaus');
  await src.disconnect();
  await wait(40);
  assert.equal(FakeClient.instances.length, 2, 'no reconnect after an explicit disconnect');
});

test('an offline room is reported in plain language, not as a stack trace', async () => {
  const src = createTikTokSource({
    config: { ...baseConfig, tiktok: { ...baseConfig.tiktok, retryMs: 10 } },
    clientFactory: async () =>
      class {
        on() {}
        async connect() {
          throw new Error('user is offline');
        }
        async disconnect() {}
      },
  });
  const res = await src.connect('nobody');
  assert.equal(res.ok, false);
  assert.match(src.status().message, /not LIVE/i);
  await src.disconnect();
});

test('invalid usernames never reach the network', async () => {
  let built = 0;
  const src = createTikTokSource({
    config: baseConfig,
    clientFactory: async () => {
      built++;
      throw new Error('should not be called');
    },
  });
  const res = await src.connect('not a username');
  assert.equal(res.ok, false);
  assert.equal(res.error, 'invalid_username');
  assert.equal(built, 0);
});

test('connector v2.6 options are shaped the way the library expects', async () => {
  FakeClient.instances = [];
  const src = createTikTokSource({
    config: {
      ...baseConfig,
      tiktok: {
        ...baseConfig.tiktok,
        retryMs: 10,
        signApiKey: 'test-sign-key',
        sessionId: 'session-abc',
        ttTargetIdc: 'useast1a',
      },
    },
    clientFactory: async () => FakeClient,
  });
  await src.connect('santaclaus');
  await wait(20);
  const opts = FakeClient.instances[0].options;
  assert.equal(opts.apiKey, 'test-sign-key');
  assert.deepEqual(opts.session, {
    cookie: { type: 'cookie', value: { sessionId: 'session-abc', ttTargetIdc: 'useast1a' } },
  });
  // A cookie that is not forwarded to the WebSocket changes nothing: the socket
  // keeps its anonymous identity and TikTok sends no events.
  assert.equal(opts.authenticateWs, true);
  assert.equal(opts.enableExtendedGiftInfo, true);
  await src.disconnect();
});

test('a cookie without tt-target-idc still produces a usable session bundle', async () => {
  FakeClient.instances = [];
  const src = createTikTokSource({
    config: { ...baseConfig, tiktok: { ...baseConfig.tiktok, retryMs: 10, sessionId: 'session-abc', ttTargetIdc: '' } },
    clientFactory: async () => FakeClient,
  });
  await src.connect('santaclaus');
  await wait(20);
  const opts = FakeClient.instances[0].options;
  // The connector returns null from getSessionBundle() unless both cookies exist,
  // and then the authenticated socket is impossible. Its own default idc is used.
  assert.equal(opts.session.cookie.value.ttTargetIdc, 'useast1a');
  assert.equal(opts.authenticateWs, true);
  assert.equal(src.status().auth.cookie, true, 'the panel can show that a cookie is set');
  assert.equal(src.status().auth.signKey, false);
  await src.disconnect();
});

test('a restart resumes the LIVE the operator last connected', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'santa-resume-'));
  try {
    const { src, statuses } = sourceWithFake({ dataDir: dir });
    assert.equal(lastConnection({ dataDir: dir }), null, 'nothing remembered before the first connect');

    await src.connect('@santaclaus');
    await wait(20);
    const saved = lastConnection({ dataDir: dir });
    assert.equal(saved.username, 'santaclaus');
    assert.ok(saved.at > 0);

    // A deploy/shutdown disconnect must keep the memory: that is what makes the
    // next boot reconnect instead of going quiet mid-show.
    await src.disconnect({ silent: true });
    assert.ok(lastConnection({ dataDir: dir }), 'silent disconnect keeps the session');

    // An explicit Disconnect from the operator forgets it.
    await src.connect('@santaclaus');
    await src.disconnect();
    assert.equal(lastConnection({ dataDir: dir }), null);
    assert.equal(statuses.at(-1).status, 'offline');

    // A stale memory (older than six hours) is ignored.
    fs.writeFileSync(
      path.join(dir, 'tiktok-session.json'),
      JSON.stringify({ username: 'santaclaus', at: Date.now() - 7 * 60 * 60 * 1000 }),
    );
    assert.equal(lastConnection({ dataDir: dir }), null);

    // Corrupt files must never throw at boot.
    fs.writeFileSync(path.join(dir, 'tiktok-session.json'), '{not json');
    assert.equal(lastConnection({ dataDir: dir }), null);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('a decoded chat message travels from the connector to the stage feed', async () => {
  // End-to-end proof of the 1.2.1 bug: a message shaped like the library's real
  // emission (text in `content`) must become a comment row on the stage.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'santa-chat-'));
  const { src, events } = sourceWithFake({ dataDir: dir });
  const game = createGame({ config: { ...baseConfig, dataDir: dir }, tts: null, broadcast: () => {} });
  try {
    await src.connect('@santaclaus');
    await wait(20);
    FakeClient.instances[0].emit('chat', {
      user: { id: '123', nickname: 'Ana' },
      content: 'hello santa',
      common: { createTime: '1765000000' },
    });
    assert.equal(events.length, 1, 'the decoded chat must produce exactly one game event');
    assert.equal(events[0].type, 'chat');
    assert.equal(events[0].text, 'hello santa');

    const before = game.state().stats.comments;
    game.ingest(events[0]);
    const state = game.state();
    assert.equal(state.stats.comments, before + 1, 'the comment counter must move');
    assert.ok(
      state.feed.some((f) => f.kind === 'comment' && f.text === 'hello santa'),
      'the comment must reach the feed the stage renders',
    );
  } finally {
    game.stop();
    await src.disconnect({ silent: true });
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('the connector tells the truth about a connection that delivers nothing', async () => {
  const { src } = sourceWithFake();
  await src.connect('santaclaus');
  await wait(20);
  const c = FakeClient.instances[0];
  assert.equal(src.status().status, 'connected');
  assert.equal(src.status().events, 0, 'no events have arrived yet');
  assert.equal(src.status().trace.frames, 0);

  // Socket frames and decoded messages are counted separately, so the panel can
  // tell "TikTok sends nothing" from "we cannot read what TikTok sends".
  c.emit('websocketData', Buffer.from('frame'));
  c.emit('decodedData', 'WebcastLikeMessage');
  c.emit('decodedData', 'WebcastLikeMessage');
  assert.equal(src.status().trace.frames, 1);
  assert.equal(src.status().trace.decoded, 2);
  assert.equal(src.status().trace.types.WebcastLikeMessage, 2);

  c.emit('chat', { user: { uniqueId: 'u1', nickname: 'Ana' }, content: 'ho ho' });
  assert.equal(src.status().events, 1, 'a real event is counted');
  assert.ok(src.status().silence <= 1, 'silence seconds reset when something arrives');
  await src.disconnect();
});

test('a silent connection is named, not left looking healthy', async () => {
  const { src } = sourceWithFake({ tiktok: { retryMs: 10, silenceMs: 20, silenceCheckMs: 10 } });
  await src.connect('santaclaus');
  await wait(60);
  const status = src.status();
  assert.equal(status.status, 'silent', 'an open socket that receives nothing is not "connected"');
  assert.match(status.message, /no data is arriving/i);
  assert.equal(status.error, 'no_events');
  // The operator is told once, not on every check.
  await wait(40);
  assert.equal(src.status().status, 'silent', 'still silent, and still reported as such');
  await src.disconnect();
});

test('a decoding failure is reported as a connector error, not swallowed', async () => {
  const { src, statuses } = sourceWithFake();
  await src.connect('santaclaus');
  await wait(20);
  FakeClient.instances[0].emit('error', { info: 'Websocket message decoding failed', exception: new Error('proto mismatch') });
  assert.equal(src.status().status, 'error');
  assert.match(src.status().message, /proto mismatch/);
  assert.ok(statuses.some((s) => s.status === 'error'));
  await src.disconnect();
});
