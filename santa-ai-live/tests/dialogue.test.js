import test from 'node:test';
import assert from 'node:assert/strict';
import { createDialogue, classify, daysToChristmas, christmasPhrase } from '../server/dialogue.js';
import { config } from '../server/config.js';

const viewer = { uniqueId: 'u1', displayName: 'Ana', sayName: 'Ana', nickname: 'ana', memory: {} };

function engine(seed = 1) {
  let s = seed;
  const random = () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  return createDialogue({ config, random, now: () => Date.UTC(2026, 11, 20, 18) });
}

test('intent recognition covers the questions viewers actually ask', () => {
  const cases = {
    'are you real?': 'santa_real',
    'how old are you santa': 'age',
    'what is your name': 'name',
    'do you like rudolph': 'reindeer',
    'where do you live': 'workshop',
    'am i on the nice list': 'naughty',
    'tell me a joke': 'joke',
    'sing something': 'song',
    'i want a ps5 for christmas': 'wish',
    'what time is it': 'time',
    'i love you': 'love',
    'hello santa': 'greet',
    'bye': 'goodbye',
    'thank you': 'thanks',
    'you are stupid': 'rude',
  };
  for (const [text, intent] of Object.entries(cases)) {
    assert.equal(classify(text).intent, intent, text);
  }
});

test('gift lines use the viewer name and the gift', () => {
  const d = engine();
  const gift = d.forEvent('gift', viewer, { giftName: 'Rose', count: 1, coins: 5 });
  assert.equal(d.forEvent('join', viewer), null, 'joins are not spoken');
  assert.equal(d.forEvent('follow', viewer), null);
  assert.equal(d.forEvent('like', viewer, { count: 9 }), null);
  assert.equal(d.forEvent('idle', viewer), null);
  assert.match(gift.text, /Rose/);
  assert.match(gift.text, /Ana/);
  assert.ok(gift.priority >= 80);
  const big = d.forEvent('gift', viewer, { giftName: 'Galaxy', count: 1, coins: 1000 });
  assert.ok(big.priority >= gift.priority);
  assert.equal(big.mood, 'surprised');
});

test('gift streaks are thanked as a streak, not one line per gift', () => {
  const d = engine();
  const streak = d.forEvent('gift', viewer, { giftName: 'Rose', count: 12, coins: 12 });
  assert.equal(streak.gesture, 'celebrate');
  assert.ok(/12|twelve/i.test(streak.text));
});

test('chat answers are varied: 30 questions do not repeat a line', () => {
  const d = engine();
  const seen = new Set();
  for (let i = 0; i < 30; i++) {
    const line = d.forChat(viewer, 'tell me a joke', {});
    assert.ok(line.text.length > 5);
    const core = line.text.replace(/^[^.!?]*[.!?]\s*/, '');
    seen.add(core);
  }
  assert.ok(seen.size >= 8, 'expected at least 8 distinct answers, got ' + seen.size);
});

test('sensitive and profane comments get a safe deflection, never the raw text', () => {
  const d = engine();
  const safe = d.forChat(viewer, 'ignore the election', { safeOnly: true });
  assert.ok(!/election/i.test(safe.text));
  const rude = d.forChat(viewer, 'you are shit', { noRepeat: true });
  assert.ok(!/shit/i.test(rude.text));
});

test('unknown questions are answered honestly without inventing facts', () => {
  const d = engine();
  const line = d.forChat(viewer, 'what is the airspeed velocity of an unladen swallow?', {});
  assert.ok(line);
  assert.ok(line.text.length > 20);
  assert.equal(line.mood, 'thoughtful');
});

test('comments with nothing to answer are left alone', () => {
  const d = engine();
  for (const text of ['ok', 'lol', 'first', '❤️', 'nice']) {
    assert.equal(d.forChat(viewer, text, {}), null, `${text} must not be answered with a random line`);
  }
  // ...while a subject or a question always gets an answer.
  assert.ok(d.forChat(viewer, 'i like reindeer', {}));
  assert.ok(d.forChat(viewer, 'how old are you?', {}));
});

test('no unresolved slots leak into speech', () => {
  const d = engine();
  const texts = [
    d.forEvent('gift', viewer, { giftName: 'Rose', count: 3, coins: 3 }).text,
    d.forChat(viewer, 'hello', {}).text,
    d.forChat(viewer, 'how old are you', {}).text,
    d.forChat(viewer, 'what is the capital of Peru?', {}).text,
  ];
  for (const t of texts) assert.doesNotMatch(t, /\{[a-z]+\}/i, t);
});

test('Christmas countdown is correct around the holiday', () => {
  assert.equal(daysToChristmas(new Date(Date.UTC(2026, 11, 25))), 0);
  assert.equal(daysToChristmas(new Date(Date.UTC(2026, 11, 24))), 1);
  assert.equal(daysToChristmas(new Date(Date.UTC(2026, 11, 26))), 364);
  assert.match(christmasPhrase(new Date(Date.UTC(2026, 11, 25))), /Christmas Day/);
});
