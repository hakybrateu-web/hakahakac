import test from 'node:test';
import assert from 'node:assert/strict';
import { createDialogue } from '../server/dialogue.js';
import { analyzeComment } from '../server/understanding.js';
import { createTts } from '../server/tts.js';
import { config } from '../server/config.js';

const viewer = () => ({ uniqueId: 'u1', displayName: 'Ana', sayName: 'Ana', nickname: 'ana', memory: {} });

function engine(seed = 7) {
  let s = seed;
  const random = () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  return createDialogue({ config, random, now: () => Date.UTC(2026, 11, 20, 18) });
}

const SERBIAN = [
  'zdravo',
  'cao santa',
  'hvala ti',
  'koliko imas godina',
  'gde zivis',
  'sta jedes za bozic',
  'volim te',
  'zovem se Marko',
  'kako si',
  'dobar si',
  'ispricaj vic',
  'pevaj nesto',
  'jel imas psa',
  'recept za kolace',
  'dovidjenja',
  'laku noc',
  'koji je glavni grad Perua?',
  'zasto je nebo plavo',
];

const ENGLISH = [
  'hello santa',
  'thank you',
  'how old are you',
  'where do you live',
  'what do you eat on christmas',
  'i love you',
  'my name is Marko',
  'how are you',
];

// Serbian function words and diacritics that an English body never contains.
const SERBIAN_ONLY = /[čćšđž]|\b(da|je|si|ti|se|sam|ne|ali|mogu|imas|imaš|volim|zdravo|hvala)\b/i;
// English words that betray an English sentence in the middle of a Serbian one.
const ENGLISH_BODY = /\b(the|you|your|and|with|what|which|this|that|are|have|favourite|would)\b/i;

test('a Serbian comment is answered in Serbian, never in English', () => {
  const d = engine();
  let serbianLooking = 0;
  for (const text of SERBIAN) {
    const a = analyzeComment(text);
    assert.equal(a.lang, 'sr', `"${text}" must be recognised as Serbian`);
    const line = d.forChat(viewer(), text, a);
    assert.ok(line, `"${text}" must get an answer, not silence`);
    assert.equal(line.lang, 'sr', `"${text}" must be answered with lang:sr`);
    assert.doesNotMatch(line.text, ENGLISH_BODY, `"${text}" → "${line.text}" mixes in English`);
    if (SERBIAN_ONLY.test(line.text)) serbianLooking += 1;
  }
  assert.ok(
    serbianLooking >= SERBIAN.length * 0.7,
    `only ${serbianLooking}/${SERBIAN.length} Serbian replies read as Serbian`,
  );
});

test('an English comment is answered in English, never in Serbian', () => {
  const d = engine();
  for (const text of ENGLISH) {
    const a = analyzeComment(text);
    assert.equal(a.lang, 'en', `"${text}" must stay English`);
    const line = d.forChat(viewer(), text, a);
    assert.equal(line.lang, 'en', `"${text}" must be answered with lang:en`);
    assert.doesNotMatch(line.text, /[čćšđž]|\b(zdravo|hvala|volim te|nema na cemu)\b/i, `"${text}" → "${line.text}" is not English`);
    assert.match(line.text, /[a-z]/i, 'every English answer is a sentence');
  }
});

test('a gift is thanked in the language of the last comment', () => {
  const d = engine();
  const srViewer = viewer();
  const srLine = d.forChat(srViewer, 'zdravo', analyzeComment('zdravo'));
  srViewer.memory.lang = srLine.lang;
  const srGift = d.forEvent('gift', srViewer, { giftName: 'Ruža', coins: 5 });
  assert.equal(srGift.lang, 'sr', 'the gift reply follows the language of the comment');

  const enViewer = viewer();
  const enLine = d.forChat(enViewer, 'hello santa', analyzeComment('hello santa'));
  enViewer.memory.lang = enLine.lang;
  const enGift = d.forEvent('gift', enViewer, { giftName: 'Rose', coins: 5 });
  assert.equal(enGift.lang, 'en');
});

test('every reply carries a lang so the stage can pick the right voice', () => {
  const d = engine();
  for (const text of [...SERBIAN, ...ENGLISH]) {
    const line = d.forChat(viewer(), text, analyzeComment(text));
    assert.ok(line.lang === 'sr' || line.lang === 'en', `"${text}" has no usable lang`);
  }
});

test('Serbian lines go to the Serbian neural voice', () => {
  const tts = createTts({ config });
  assert.equal(tts.voiceForLang('sr'), 'sr-RS-NicholasNeural');
  assert.equal(tts.voiceForLang('en'), config.tts.voice);
  assert.match(tts.voiceForLang('sr'), /^sr-/, 'Edge TTS needs a Serbian voice for Serbian lines');
  assert.equal(tts.status().voices.sr, 'sr-RS-NicholasNeural');
});
