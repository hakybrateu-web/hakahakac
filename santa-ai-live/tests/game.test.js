import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, normalizeEvent } from '../server/game.js';
import { config as baseConfig } from '../server/config.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// Poll instead of sleeping a fixed time: the suites run in parallel, so a machine
// under load can take longer than the timer the assertion assumed.
async function waitFor(check, ms = 2000, step = 25) {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    if (check()) return true;
    await wait(step);
  }
  return check();
}
const speaks = (sent) => sent.filter((m) => m.t === 'speak').map((m) => m.data);

function makeGame(overrides = {}) {
  const cfg = {
    ...baseConfig,
    replyCooldownMs: 0,
    readLetters: false,
    chatReplyCooldownMs: 0,
    perViewerChatCooldownMs: 0,
    commentGapMs: 40,
    commentBatchMs: 10,
    commentStaleMs: 30000,
    commentBufferMax: 20,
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
    async synthesize(text, opts = {}) {
      this.spoken.push({ text, ...opts });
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
  assert.equal(tts.spoken[0].lang, 'en', 'English lines use the English voice');
  const feedText = game.state().feed.find((f) => f.kind === 'santa');
  assert.equal(feedText.text, said[0].text);
  game.stop();
});

test('a comment in another language is still answered in English', async () => {
  const { game, sent, tts } = makeGame();
  game.ingest(chat('u3', 'Ana', 'zdravo santa, kako si?'));
  await wait(150);
  const said = speaks(sent);
  assert.equal(said.length, 1, 'the comment gets exactly one answer');
  assert.equal(said[0].lang, 'en', 'the show speaks one language only');
  assert.doesNotMatch(said[0].text, /[čćšđž]/i, 'no half-translated Serbian leaks into the line');
  assert.equal(tts.spoken[0].lang, 'en');
  game.stop();
});

test('comments are presented one window at a time, not one reply per comment', async () => {
  const { game, sent } = makeGame();
  game.ingest(chat('u20', 'Ana', 'hello there'));
  game.ingest(chat('u21', 'Marko', 'what is your favourite cookie'));
  game.ingest(chat('u22', 'Iva', 'zdravo santa'));
  await wait(160);
  assert.equal(speaks(sent).length, 1, 'one comment per window, the rest wait their turn');
  // Santa is still talking, so nothing else starts until the stage says he stopped.
  await wait(120);
  assert.equal(speaks(sent).length, 1, 'no reply starts while he is still speaking');
  game.endSpeech(speaks(sent)[0].id);
  await wait(200);
  assert.equal(speaks(sent).length, 2, 'the next window presents the next comment');
  game.stop();
});

test('letters are read in the order they arrive, question or not', async () => {
  const { game, sent } = makeGame();
  game.ingest(chat('u23', 'Ana', 'hello'));
  game.ingest(chat('u24', 'Marko', 'where do you live'));
  await wait(160);
  const said = speaks(sent);
  assert.equal(said.length, 1, 'one line at a time');
  assert.match(said[0].text, /Ana/i, 'the first comment is read first');
  game.endSpeech(said[0].id);
  await waitFor(() => speaks(sent).length >= 2, 4000);
  assert.match(speaks(sent)[1].text, /Marko|North Pole|workshop|chimney|reindeer/i, 'the next comment follows');
  game.stop();
});

test('the operator test comment speaks at once instead of waiting for a window', async () => {
  const { game, sent } = makeGame({ commentGapMs: 60000 });
  game.ingest({ ...chat('test:op', 'Operator', 'hello santa'), test: true });
  await wait(120);
  assert.equal(speaks(sent).length, 1, 'a test comment is heard immediately');
  game.stop();
});

test('gibberish is never spoken, even though it is shown in chat', async () => {
  const { game, sent } = makeGame();
  game.ingest(chat('u25', 'scarface2', 'scarface2 2 1 8 1 9 ko ovog gifta da mi je,'));
  game.ingest(chat('u26', 'x', 'AAAAAAAAAAAA'));
  game.ingest(chat('u27', 'y', '1234567890'));
  await wait(200);
  assert.equal(speaks(sent).length, 0, 'nothing to answer, so Santa stays quiet');
  assert.ok(game.state().feed.some((f) => f.kind === 'comment'), 'the chat still shows what was written');
  game.stop();
});

test('an insult gets a warm comeback instead of being repeated', async () => {
  const { game, sent } = makeGame();
  game.ingest(chat('u28', 'maki', 'you are stupid and boring'));
  await wait(160);
  const said = speaks(sent);
  assert.equal(said.length, 1);
  assert.doesNotMatch(said[0].text, /stupid|boring/i, 'Santa never repeats the insult');
  assert.equal(said[0].lang, 'en', 'the comeback is in English');
  assert.doesNotMatch(said[0].text, /[čćšđž]/i, 'no Serbian leaks through');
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

test('joins never speak, even in a burst', async () => {
  const { game, sent } = makeGame();
  for (const [id, name] of [['a', 'Ada'], ['b', 'Bob'], ['c', 'Cid']]) {
    game.ingest({ type: 'join', user: { uniqueId: id, nickname: name } });
  }
  await wait(160);
  assert.equal(speaks(sent).length, 0, 'joins are cards, not speech');
  assert.equal(game.state().stats.joins, 3);
  assert.equal(game.state().feed.filter((f) => f.kind === 'join').length, 3);
  game.stop();
});

test('a like burst updates the counters without speaking', async () => {
  const { game, sent } = makeGame();
  for (let i = 0; i < 7; i++) game.ingest({ type: 'like', user: { uniqueId: 'liker', nickname: 'Luka' }, count: 1 });
  await wait(140);
  const likes = sent.filter((m) => m.t === 'likes').map((m) => m.data);
  assert.equal(likes.length, 1);
  assert.equal(likes[0].total, 7);
  assert.equal(speaks(sent).length, 0, 'likes are thanked with a heart, not a sentence');
  assert.equal(game.state().stats.likes, 7);
  game.stop();
});

test('emergency stop cancels the in-flight line and clears the queue', async () => {
  const { game, sent } = makeGame();
  game.ingest(chat('u5', 'Petar', 'sing me a song'));
  await wait(160);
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
    commentGapMs: 40,
    commentBatchMs: 10,
    commentStaleMs: 30000,
    commentBufferMax: 20,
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
  await wait(120); // the comment window picks it up, synthesis hangs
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
  await wait(160);
  assert.equal(speaks(sent).length, 1);
  game.updateSettings({ aiEnabled: false });
  assert.equal(game.state().speaking, null);
  assert.ok(sent.some((m) => m.t === 'speech-cancel'));
  game.stop();
});

test('memory is real, inspectable and clearable', async () => {
  const { game } = makeGame();
  game.ingest(chat('u8', 'Sara', 'are you real santa'));
  await wait(160);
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
  await wait(160);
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

test('a quiet room stays completely quiet', async () => {
  const { game, sent } = makeGame();
  await wait(700);
  assert.equal(speaks(sent).length, 0, 'Santa never speaks unprompted');
  game.stop();
});

test('follows, shares and subscribes are counted but not spoken', async () => {
  const { game, sent } = makeGame();
  const user = { uniqueId: 'fan', nickname: 'Fan' };
  game.ingest({ type: 'follow', user });
  game.ingest({ type: 'share', user });
  game.ingest({ type: 'subscribe', user });
  await wait(160);
  assert.equal(game.state().stats.follows, 1);
  assert.equal(game.state().stats.shares, 1);
  assert.equal(speaks(sent).length, 0, 'only comments and gifts are spoken');
  game.stop();
});

test('only comments and gifts are ever spoken', async () => {
  // The silence contract, in one place: every other event type may update the
  // stage, but must not put a single word in Santa's mouth.
  const { game, sent } = makeGame();
  const user = { uniqueId: 'silent', nickname: 'Silent' };
  for (const type of ['join', 'follow', 'share', 'subscribe', 'like']) {
    game.ingest({ type, user, count: 40 });
  }
  game.ingest({ type: 'viewer_count', viewerCount: 99 });
  await wait(400);
  assert.equal(speaks(sent).length, 0, 'non-comment events must stay silent');

  game.ingest({ type: 'chat', user, text: 'how old are you santa?' });
  await waitFor(() => speaks(sent).length >= 1);
  assert.equal(speaks(sent).length, 1, 'a question gets an answer');
  assert.match(speaks(sent)[0].text, /old|age|seventeen|boots|calendar|cane/i);
  // The stage confirms the end of a line; without it the queue would wait.
  game.endSpeech(speaks(sent)[0].id);

  game.ingest({ type: 'gift', user: { uniqueId: 'giver', nickname: 'Giver' }, giftName: 'Rose', count: 1, coins: 5 });
  await waitFor(() => speaks(sent).some((line) => /Rose/.test(line.text)));
  const said = speaks(sent);
  assert.ok(said.length >= 2, `a gift gets a thank you, spoke: ${JSON.stringify(said.map((s) => s.text))}`);
  assert.ok(said.some((line) => /Rose/.test(line.text)), 'the thank you names the gift');
  game.stop();
});

test('chat filler is read as a short letter, and mash is still never spoken', async () => {
  const { game, sent } = makeGame();
  // Speech never ends by itself in these tests, so the drain ends it for him.
  const drain = async (ms = 2500) => {
    const started = Date.now();
    const ended = new Set();
    while (Date.now() - started < ms) {
      for (const line of speaks(sent)) {
        if (ended.has(line.id)) continue;
        game.endSpeech(line.id);
        ended.add(line.id);
      }
      await wait(20);
    }
    return speaks(sent);
  };

  const user = { uniqueId: 'mute', nickname: 'Mute' };
  // Every readable comment is read now ("ok", "nice" included), one after another.
  // Mash and digit spam stay silent: reading them back is gibberish.
  for (const text of ['ok', 'nice', 'aaaaaaaa', '1234567']) {
    game.ingest({ type: 'chat', user: { ...user, uniqueId: 'm' + text }, text });
  }
  const said = await drain();
  assert.ok(said.length >= 1, `the readable comments are read, spoke: ${JSON.stringify(said.map((x) => x.text))}`);
  assert.ok(!said.some((line) => /aaaaaaa|1234567/.test(line.text)), 'mash is never repeated back');
  assert.equal(game.state().stats.comments, 4, 'every comment is counted');

  game.ingest({ type: 'chat', user: { uniqueId: 'mute2', nickname: 'Mila' }, text: '❤️❤️' });
  const said2 = await drain();
  assert.ok(
    said2.slice(said.length).some((line) => /Mila/i.test(line.text)),
    `a heart still keeps the room warm, spoke: ${JSON.stringify(said2.map((x) => x.text))}`,
  );
  game.stop();
});

test('a room that keeps sending gifts still gets its comments answered', async () => {
  // The live bug: gift lines outrank comments, so a busy gifting room heard only
  // thank-yous. After one gift line, a waiting comment must go next.
  const { game, sent } = makeGame();
  const drain = async (lines, ms = 5000) => {
    const started = Date.now();
    let ended = 0;
    while (Date.now() - started < ms) {
      const said = speaks(sent);
      while (ended < said.length) {
        game.endSpeech(said[ended].id);
        ended++;
      }
      if (said.length >= lines) return said;
      await wait(20);
    }
    return speaks(sent);
  };

  for (let i = 0; i < 8; i++) {
    game.ingest({ type: 'gift', user: { uniqueId: 'g' + i, nickname: 'Giver' + i }, giftName: 'Rose', count: 1, coins: 1 });
  }
  await wait(80);
  game.ingest({ type: 'chat', user: { uniqueId: 'talker', nickname: 'Talker' }, text: 'santa, are you there?' });
  game.ingest({ type: 'chat', user: { uniqueId: 'talker2', nickname: 'Mila' }, text: 'i love you santa' });

  const said = await drain(4);
  assert.ok(said.length >= 2, `lines were spoken: ${JSON.stringify(said.map((x) => x.kind))}`);
  assert.ok(
    said.slice(0, 4).some((line) => line.kind === 'chat'),
    `a comment is answered among the first lines, got: ${JSON.stringify(said.slice(0, 4).map((x) => x.kind))}`,
  );
  game.stop();
});

test('a two-letter comment is still read out, one letter after another', async () => {
  const { game, sent } = makeGame({ perViewerChatCooldownMs: 0 });
  game.ingest({ type: 'chat', user: { uniqueId: 'hi', nickname: 'Hi' }, text: 'hi' });
  await waitFor(() => speaks(sent).length >= 1);
  assert.equal(speaks(sent).length, 1, '"hi" is read');
  game.endSpeech(speaks(sent)[0].id);
  game.ingest({ type: 'chat', user: { uniqueId: 'gigi', nickname: 'Gigi' }, text: 'gg' });
  await waitFor(() => speaks(sent).length >= 2, 4000);
  assert.equal(speaks(sent).length, 2, '"gg" is read too: every comment gets its turn');
  assert.match(speaks(sent)[1].text, /Gigi/i, 'he says who wrote it');
  game.stop();
});

test('a comment arrives as a letter: it is shown, read aloud, then answered', async () => {
  const { game, sent } = makeGame({ readLetters: true });
  game.ingest(chat('letter1', 'Lillyana', 'Hi xie xie santa'));
  await waitFor(() => speaks(sent).length >= 1);

  const letters = sent.filter((m) => m.t === 'letter').map((m) => m.data);
  assert.equal(letters.length, 1, 'exactly one letter for one comment');
  assert.equal(letters[0].from, 'Lillyana');
  assert.match(letters[0].text, /xie xie/, 'the letter holds the comment itself');
  assert.ok(letters[0].id, 'the letter has an id the stage can key on');

  const first = speaks(sent)[0];
  assert.equal(first.source, 'letter', 'the first line is the reading of the letter');
  assert.match(first.text, /Lillyana/, 'he says who wrote it');
  assert.match(first.text, /xie xie/i, 'and reads the comment out loud');
  game.endSpeech(first.id);

  await waitFor(() => speaks(sent).length >= 2);
  const second = speaks(sent)[1];
  assert.notEqual(second.text, first.text, 'the answer is a different line');
  assert.equal(second.letter, letters[0].id, 'the answer is tied to the same letter');
  game.stop();
});

test('a gift is not a letter, and nothing is said while nothing happens', async () => {
  const { game, sent } = makeGame({ readLetters: true });
  game.ingest({ type: 'join', user: { uniqueId: 'j1', nickname: 'Guest' } });
  game.ingest({ type: 'like', user: { uniqueId: 'j1', nickname: 'Guest' }, count: 20 });
  game.ingest({ type: 'follow', user: { uniqueId: 'j2', nickname: 'Fan' } });
  await wait(400);
  assert.equal(speaks(sent).length, 0, 'a quiet room stays quiet');
  assert.equal(sent.filter((m) => m.t === 'letter').length, 0, 'and no letters appear');

  game.ingest({ type: 'gift', user: { uniqueId: 'g1', nickname: 'Giver' }, giftName: 'Rose', count: 1, coins: 1 });
  await waitFor(() => speaks(sent).length >= 1);
  assert.equal(sent.filter((m) => m.t === 'letter').length, 0, 'a gift is a thank-you, not a letter');
  game.stop();
});
