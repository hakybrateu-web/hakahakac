// What "Santa reads the comment" means in practice: the reply must be about the
// thing the viewer wrote, or say honestly that he does not know it. These tests
// pin that down, because a random Christmas line passing as an answer was the
// whole complaint.
import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeComment, classify, quoteSnippet, keyWord, detectLanguage, TOPICS } from '../server/understanding.js';
import { createDialogue } from '../server/dialogue.js';
import { config } from '../server/config.js';

const viewer = { uniqueId: 'u1', displayName: 'Ana', sayName: 'Ana', memory: {} };

function engine(seed = 7) {
  let s = seed;
  const random = () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  return createDialogue({ config, random, now: () => Date.UTC(2026, 11, 20, 18) });
}

test('a comment is read for language, question shape, topic and keyword', () => {
  const reindeer = analyzeComment('what do you feed the reindeer?');
  assert.equal(reindeer.kind, 'question');
  assert.equal(reindeer.questionType, 'what');
  assert.deepEqual(reindeer.topics, ['reindeer']);
  assert.equal(reindeer.keyword, 'feed');

  const serbian = analyzeComment('koliko imaš godina?');
  assert.equal(serbian.lang, 'sr');
  assert.equal(serbian.questionType, 'howmany');
  assert.deepEqual(serbian.topics, ['age']);

  assert.equal(analyzeComment('zdravo').social, 'greet');
  assert.equal(analyzeComment('hvala puno').social, 'thanks');
  assert.equal(analyzeComment('hvala puno').lang, 'sr');
  assert.equal(analyzeComment('❤️❤️').kind, 'emoji');
  assert.equal(analyzeComment('ok').kind, 'statement');
  assert.equal(detectLanguage('hello there'), 'en');
  assert.equal(keyWord('do you like pizza?'), 'like');
  assert.equal(quoteSnippet('what is the capital of Peru?'), 'what is the capital of Peru?');
  assert.equal(quoteSnippet('one two three four five six seven eight nine').endsWith('…'), true);
});

test('the topic list covers the things viewers actually ask about', () => {
  const ids = TOPICS.map((t) => t.id);
  for (const id of ['reindeer', 'gift', 'food', 'weather', 'workshop', 'age', 'name', 'naughty', 'santa_real', 'toys', 'sleigh', 'chimney', 'beard', 'tree', 'letters', 'family']) {
    assert.ok(ids.includes(id), `missing topic: ${id}`);
  }
  for (const topic of TOPICS) {
    assert.ok(topic.answers.length >= 2, `${topic.id} needs answer variants`);
    assert.ok(topic.answers.every((line) => line.length > 20), `${topic.id} has a stub answer`);
  }
});

test('answers are about the subject of the comment', () => {
  const d = engine();
  const cases = [
    ['what do you feed the reindeer?', /reindeer|rudolph|carrot|hay/i],
    ['how old are you santa?', /old|age|centur|seventeen|boots|calendar|cane/i],
    ['where do you live?', /north pole|workshop|sleigh park|cocoa kitchen/i],
    ['do you have elves?', /elf|elves|tinsel|toys/i],
    ['is santa real?', /real|cookies|cocoa/i],
    ['what is your name?', /santa claus|father christmas|papa noel/i],
  ];
  for (const [comment, pattern] of cases) {
    const line = d.forChat(viewer, comment, {});
    assert.ok(line, `no answer for: ${comment}`);
    assert.match(line.text, pattern, `answer for "${comment}" was off-topic: ${line.text}`);
  }
});

test('a question about something Santa cannot know quotes the question', () => {
  const d = engine();
  const line = d.forChat(viewer, 'what is the capital of Peru?', {});
  assert.match(line.text, /Peru/i, 'the answer must show the question was read');
  assert.match(line.text, /do not know|beyond my workshop|would rather say so|does not have that answer|not on my list/i);
  assert.doesNotMatch(line.text, /what is the capital of peru\?\.\?/i, 'no double punctuation from quoting');
});

test('the viewer\'s own word is echoed when it is specific', () => {
  // Draw several times: the echo is a 50% choice, so at least one of these must
  // name the pizza instead of talking about cookies.
  const d = engine(11);
  const answers = Array.from({ length: 12 }, () => d.forChat(viewer, 'do you like pizza?', {}).text);
  assert.ok(answers.some((t) => /pizza/i.test(t)), `expected one answer to mention pizza, got: ${answers.join(' | ')}`);
  assert.ok(answers.every((t) => /pizza|cookie|cocoa|gingerbread|cake|carrot|table/i.test(t)));
});

test('Serbian comments are answered in Serbian first, then English', () => {
  const d = engine();
  assert.match(d.forChat(viewer, 'zdravo', {}).text, /Zdravo|Dobar dan|Srećan Božić/);
  assert.match(d.forChat(viewer, 'hvala', {}).text, /Nema na čemu/);
  assert.match(d.forChat(viewer, 'volim te', {}).text, /volim|Volim/);
});

test('gibberish is recognised as gibberish, and insults as rudeness', () => {
  for (const junk of ['AAAAAAAAAAAA', '1234567890', 'scarface2 2 1 8 1 9 ko ovog gifta da mi je,', '!!!!!!!!!!']) {
    assert.equal(analyzeComment(junk).meaningful, false, `"${junk}" is noise`);
    assert.equal(analyzeComment(junk).quotable, false, `"${junk}" must never be quoted back`);
  }
  for (const insult of ['BLED SI KO KAČKAVALJ', 'glup si', 'sram te bilo', 'mrs u pm']) {
    assert.equal(analyzeComment(insult).social, 'rude', `"${insult}" is rudeness, not a question`);
  }
  assert.equal(analyzeComment('koji je glavni grad Perua?').quotable, true, 'a real question is quotable');
});

test('Serbian questions about Santa land on the right subject', () => {
  const cases = {
    'odakle si': 'workshop',
    'jel stvaran': 'santa_real',
    'ko si ti': 'name',
    'imas li zenu': 'mrs_claus',
    'jel imas bracu': 'family',
    'kako letis': 'sleigh',
    'jel ides u skolu': 'school',
    'sta radis': 'smalltalk',
    'jesi li umoran': 'sleep',
    'sta si mi doneo': 'gift',
  };
  for (const [text, expected] of Object.entries(cases)) {
    const a = analyzeComment(text);
    assert.equal(a.lang, 'sr', `"${text}" must be Serbian`);
    assert.ok(a.topics[0] === expected || a.social === expected, `"${text}" → ${a.topics[0] || a.social}, expected ${expected}`);
  }
});

test('classify keeps the legacy intent vocabulary used by the memory store', () => {
  assert.equal(classify('are you real?').intent, 'santa_real');
  assert.equal(classify('i want a ps5 for christmas').intent, 'wish');
  assert.equal(classify('tell me a joke').intent, 'joke');
  assert.equal(classify('hello santa').intent, 'greet');
});

test('smalltalk and self-introductions get a personal answer', () => {
  const d = engine();
  assert.match(d.forChat(viewer, 'how are you?', {}).text, /warm|well|cocoa|Old|gingerbread/i);
  assert.match(d.forChat(viewer, 'my name is Marko', {}).text, /Marko/);
  assert.match(d.forChat(viewer, 'i am 9 years old', {}).text, /nine/i);
  const sr = d.forChat(viewer, 'imam 9 godina', {});
  assert.equal(sr.lang, 'sr', 'a Serbian comment is answered in Serbian');
  assert.match(sr.text, /devet/i, 'the age is spoken in Serbian, not "nine"');
});

test('a pet question is answered about the animals, not deflected', () => {
  const d = engine();
  for (let i = 0; i < 8; i++) {
    const line = d.forChat(viewer, 'do you have a dog?', {});
    assert.match(line.text, /reindeer|cat|pet|dog/i);
  }
});

test('a concrete subject beats a generic "what time" phrasing', () => {
  const a = analyzeComment('what time do you go to sleep?');
  assert.equal(a.topics[0], 'sleep', 'sleep is the subject, not the time');
  const line = engine().forChat(viewer, 'what time do you go to sleep?', {});
  assert.match(line.text, /sleep|January|Christmas Eve/i);
});

test('echoing a whole phrase is never done, only a single word', () => {
  const d = engine(3);
  for (let i = 0; i < 10; i++) {
    const line = d.forChat(viewer, 'will i get a ps5?', {});
    assert.doesNotMatch(line.text, /^Will i get/i, `awkward echo: ${line.text}`);
  }
});
