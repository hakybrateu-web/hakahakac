// Santa's dialogue engine: intent recognition, knowledge, memory and variation.
// Runs fully offline: no paid service, no API key, no network. An optional
// OpenAI-compatible local model can be layered on top (server/llm.js) for open
// questions, but the shipped game never depends on it.
import * as L from './lines.js';
import { speakable } from './moderation.js';
import { analyzeComment, classify, topicById, quoteSnippet } from './understanding.js';
import { serbianForTopic, SOCIAL_SR, SELF_SR, UNKNOWN_SR, GIFTS_SR, SAFE_SR, FOLLOW_UP_QUESTIONS_SR, STATEMENT_SR, EMOJI_SR, GIFT_ASK_SR, LETTER_SR, srNumberWord } from './serbian.js';

export { classify };

const P = (arr) => arr;
const NAME_INTENTS = new Set(['greet', 'compliment', 'love', 'thanks', 'goodbye', 'joke', 'song']);

/** How many days until 25 December (0 = today). */
export function daysToChristmas(now = new Date()) {
  const year = now.getUTCFullYear();
  const thisYear = Date.UTC(year, 11, 25);
  const today = Date.UTC(year, now.getUTCMonth(), now.getUTCDate());
  if (today === thisYear) return 0;
  if (today < thisYear) return Math.round((thisYear - today) / 86400000);
  const next = Date.UTC(year + 1, 11, 25);
  return Math.round((next - today) / 86400000);
}

export function christmasPhrase(now = new Date()) {
  const d = daysToChristmas(now);
  if (d === 0) return 'It is Christmas Day right now. The workshop has never been this loud.';
  if (d === 1) return 'Christmas Eve is tomorrow. The elves are running and nobody knows why.';
  if (d === 2) return 'Two days to Christmas. The reindeer have started queuing by the sleigh.';
  if (d <= 30) return `${d} days until Christmas. The workshop smells of pine and mild panic.`;
  return `${d} days until Christmas, so there is plenty of time to be good, or to start being good.`;
}

// ------------------------------------------------------------------ the engine
export function createDialogue({ config, random = Math.random, now = () => Date.now() } = {}) {
  const recentLines = []; // global anti-repetition window
  let lastPicked = ''; // never say the same line twice in a row
  const recentSet = new Set();
  const RECENT_MAX = 90;

  function pick(pool, vars = {}, { span = 12 } = {}) {
    // A stray hole in a hand-written array (",,") must never become a spoken line.
    if (Array.isArray(pool)) pool = pool.filter((line) => typeof line === 'string' && line.trim());
    if (!pool || !pool.length) return '';
    const fresh = pool.filter((line) => !recentSet.has(line));
    // When a pool is used up, reuse it - but never the line that just played.
    const recycled = pool.length > 1 ? pool.filter((line) => line !== lastPicked) : pool;
    const candidates = fresh.length ? fresh : recycled;
    // Prefer lines from the first `span` unused ones so the same joke does not cycle.
    const slice = candidates.slice(0, Math.max(1, Math.min(span, candidates.length)));
    const line = slice[Math.floor(random() * slice.length)] || candidates[0];
    lastPicked = line;
    remember(line);
    return fill(line, vars);
  }

  function fill(line, vars) {
    return String(line).replace(/\{(\w+)\}/g, (m, key) => (vars[key] !== undefined && vars[key] !== null ? String(vars[key]) : m));
  }

  function remember(line) {
    recentLines.push(line);
    recentSet.add(line);
    if (recentLines.length > RECENT_MAX) recentSet.delete(recentLines.shift());
  }

  function chance(p) {
    return random() < p;
  }

  /**
   * A chat reply: the relevant core line, plus (sometimes) one follow-up question
   * about the same topic. No random greetings, no filler, no topic changes - that
   * is what made the old engine sound like it had not read the comment.
   */
  function chatReply(viewer, core, { mood = 'warm', gesture = 'talk', priority = 72, ask = null, askChance = 0.3, lang = 'en' } = {}) {
    let text = String(core || '').trim();
    // Two questions in a row ("... Kakvo je vreme kod tebe? Koliko je hladno kod
    // tebe?") sounds like a script. One question per line is enough.
    const alreadyAsks = /\?\s*$/.test(text);
    if (ask && !alreadyAsks && chance(askChance)) text = `${text} ${ask}`;
    // Sentence case: a reply that starts on "pizza?" looks like a fragment.
    text = text.charAt(0).toUpperCase() + text.slice(1);
    return { text: speakable(text, config?.maxLineChars ?? 240, { lang }), lang, mood, gesture, priority };
  }

  // TikTok nicknames are typed in lower case; Santa says them as names.
  function friendlyName(raw) {
    const name = String(raw || '').trim();
    if (!name) return 'friend';
    return name.charAt(0).toUpperCase() + name.slice(1);
  }

  const NUMBERS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
  function numberWord(value) {
    const n = Number(value);
    return Number.isInteger(n) && n >= 0 && n <= 12 ? NUMBERS[n] : String(value);
  }

  // Serbian replies live in server/serbian.js; these are the English pools.
  const FOLLOWASK = [
    'I would if I could, {name}, but these mittens are terrible for tapping. You follow the workshop, and I shall follow you in spirit.',
    'Ho ho, I do not have a phone, {name}. I have a sleigh. Consider yourself followed in the old fashioned way.',
  ];
  const LIKEASK = [
    'Tap that heart, {name}! Every heart keeps the workshop warm, or at least that is what I tell the elves.',
    'Likes are lovely, {name}. They make the lights twinkle, and the elves competitive.',
  ];
  // Said when the room is flooding him with comments, so he sounds aware of the
  // audience instead of answering into a void.
  const CROWD_EN = [
    'Ho ho, the chat is moving faster than the sleigh tonight. I am reading all of it.',
    'So many of you at once! The elves cannot keep up and they are only writing names.',
    'I see you all. One at a time, or my beard will fall off from the talking.',
    'This is the busiest workshop has been all week. Keep them coming.',
  ];
  const CROWD_SR = [
    'Ho ho, chat se večeras kreće brže od sanki. Čitam sve.',
    'Toliko vas je odjednom! Vilenjaci ne mogu da postignu, a samo pišu imena.',
    'Vidim vas sve. Polako, jedno po jedno, inače će mi brada otpasti od priče.',
    'Ovako živo nije bilo cele nedelje. Samo nastavite.',
  ];

  /** A line for a room full of comments, in the room's language. */
  function crowdLine(lang = 'en') {
    const pool = lang === 'sr' ? CROWD_SR : CROWD_EN;
    return { text: speakable(pick(pool, {}), config?.maxLineChars ?? 240, { lang }), lang, mood: 'cheerful', gesture: 'talk', priority: 80 };
  }

  // Santa reads the letter aloud before he answers it: that is the format now.
  const LETTER = [
    'A letter from {name}: “{quote}”',
    'Here is a note from {name}: “{quote}”',
    '“{quote}”, writes {name}',
    'This one is from {name}: “{quote}”',
    'One more letter, from {name}: “{quote}”',
    'Let me read it. {name} writes: “{quote}”',
    'Ah, a letter from {name}: “{quote}”',
  ];
  const LETTER_ASK = [
    'A letter from {name}: “{quote}”. Let us see what I can do about that.',
    '“{quote}”, writes {name}, and I am listening.',
  ];

  const LAUGH = [
    'Ho ho ho! Glad I am entertaining you, {name}.',
    'Ha! At least somebody in this workshop is laughing, {name}.',
    'Ho ho, {name}, a laugh is the best present and it does not need wrapping.',
  ];
  const SMALLTALK = [
    'Ho ho, warm as a fresh batch of gingerbread, {name}, and busy as an elf with a hammer.',
    'Very well, {name}, thank you for asking. The cocoa is hot and the reindeer are behaving. Mostly.',
    'Old, cheerful and slightly covered in flour, {name}. How are you doing tonight?',
  ];
  const SELF_AGE = [
    '{years} years old, {name}? That is a fine age. I remember being that age. I had a smaller beard and the same boots.',
    'Nine is a serious age, {name}. Old enough to help, young enough to still believe the elves are shy.',
    'At {years} you are officially old enough to be trusted with the cocoa. Do not tell the elves.',
  ];
  // A statement is not a question, but answering it keeps the room alive. The
  // line reacts to what was said (or to the quote, when it is clean) and asks for
  // more, so it never sounds like a random Christmas line.
  const STATEMENT_EN = [
    'Ha, {name}, you have my attention. Tell me more about that.',
    '“{quote}”? I did not expect that tonight, {name}. Go on.',
    'Noted, {name}. The elves will be discussing that all evening.',
    'I like the way you think, {name}. Say more.',
    'Ho ho, {name}, you are my favourite conversation of the evening. What else is new?',
    'Ah, so that is how it is, {name}. And what do you make of it?',
    'I know everything about presents, {name}, but you clearly know something I do not. Tell me.',
    'The workshop will be retelling that for weeks, {name}. Give me one more detail.',
    'Well now, {name}, you have made an old man curious. Continue.',
  ];
  const EMOJI_EN = [
    'I see the hearts, {name}! Ho ho ho, and one big one back to you.',
    'Ho ho, {name}, an emoji says a lot. Received!',
    '{name}, that arrived without words, but the heart is clear. Thank you!',
  ];

  const SELF_NAME = [
    '{statedName}! A good name for the nice list, {name}.',
    'Well met, {statedName}. I shall remember that when I check the list twice.',
    '{statedName}, is it? The elves will have it written down before morning.',
  ];

  // ------------------------------------------------------------- event lines
  // Only gifts are spoken. Joins, follows, shares, subscribes and likes still
  // appear as cards/statistics, but Santa stays quiet for them: on this show he
  // talks only when there is a comment to answer or a gift to thank.
  function forEvent(kind, viewer, payload = {}, opts = {}) {
    if (kind !== 'gift') return null;
    const lang = viewer?.memory?.lang === 'sr' ? 'sr' : 'en';
    const ctx = { name: friendlyName(viewer?.sayName || viewer?.displayName || 'friend'), gift: payload.giftName || 'gift', count: payload.count || 1, coins: payload.coins || 0 };
    const busy = !!opts.busy;
    const withAsk = (core, asks) => (chance(0.22) ? `${core} ${pick(asks, ctx)}` : core);
    if (lang === 'sr') {
      const streak = ctx.count > 1 && (!busy || ctx.coins >= 100);
      const pool = streak ? GIFTS_SR.streak : ctx.coins >= 100 || ctx.count >= 20 ? GIFTS_SR.big : ctx.coins >= 10 ? GIFTS_SR.mid : GIFTS_SR.small;
      return {
        text: speakable(withAsk(pick(pool, ctx), GIFT_ASK_SR), config?.maxLineChars, { lang }),
        lang,
        mood: streak || ctx.coins >= 100 ? 'excited' : 'grateful',
        gesture: streak || ctx.coins >= 100 ? 'celebrate' : 'thank',
        priority: streak ? 96 : ctx.coins >= 100 ? 94 : 88,
      };
    }
    if (ctx.count > 1 && (!busy || ctx.coins >= 100)) {
      return { text: speakable(withAsk(pick(L.GIFT_STREAK, ctx), L.GIFT_ASK), config?.maxLineChars, { lang }), lang, mood: 'excited', gesture: 'celebrate', priority: 96 };
    }
    const tier = ctx.coins >= 100 || ctx.count >= 20 ? L.GIFTS_BIG : ctx.coins >= 10 ? L.GIFTS_MID : L.GIFTS_SMALL;
    const big = tier === L.GIFTS_BIG;
    return {
      text: speakable(withAsk(pick(tier, ctx), L.GIFT_ASK), config?.maxLineChars, { lang }),
      lang,
      mood: big ? 'surprised' : 'grateful',
      gesture: big ? 'celebrate' : 'thank',
      priority: big ? 94 : 88,
    };
  }

  // -------------------------------------------------------------- chat lines
  // Read the comment, answer that. Nothing is spoken for a comment that has no
  // question, no recognisable subject and no social cue.
  const UNKNOWN_QUESTION = [
    'You asked “{quote}”, and I will be honest with you, {name}: I do not know that one. I know toys, reindeer and cocoa.',
    '“{quote}” — that is beyond my workshop, {name}. The elves would know; they read the big books.',
    'I heard you, {name}: “{quote}”. My honest answer is that I do not know, and I would rather say so than invent one.',
    'Well, {name}, “{quote}” is a good question. The North Pole does not have that answer, but I can tell you the sleigh is packed.',
    '“{quote}”. Hmm. I know the good list, the reindeer rota and every cookie in the workshop. That one is not on my list, {name}.',
  ];

  const EN_SOCIAL = {
    greet: L.GREETINGS,
    thanks: L.THANKS,
    love: L.LOVE,
    compliment: L.COMPLIMENTS,
    goodbye: L.GOODBYES,
    joke: L.JOKES,
    laugh: LAUGH,
    song: L.SONGS,
    rude: L.RUDE,
    followask: FOLLOWASK,
    likeask: LIKEASK,
    smalltalk: SMALLTALK,
  };

  function forChat(viewer, text, meta = {}) {
    const name = friendlyName(viewer.sayName || viewer.displayName || 'friend');
    const ctx = { name, now: new Date(now()) };
    const a = analyzeComment(text);
    const sr = a.lang === 'sr' || ((a.kind === 'emoji' || a.social === 'laugh') && viewer?.memory?.lang === 'sr');
    const lang = sr ? 'sr' : 'en';
    const social = (key) => (sr ? SOCIAL_SR[key] : EN_SOCIAL[key] || L.RUDE);
    const reply = (core, opts = {}) => chatReply(viewer, core, { ...opts, lang });

    if (!meta.safeOnly && !a.social && !a.topics.length && !a.statedName && !a.statedAge && !a.meaningful && a.kind !== 'emoji') {
      return null;
    }
    if (meta.safeOnly) {
      return reply(pick(sr ? SAFE_SR : L.SAFE_TOPIC, ctx), { mood: 'thoughtful', gesture: 'think', priority: 64, askChance: 0 });
    }
    if (meta.noRepeat || a.social === 'rude') {
      return reply(pick(social('rude'), ctx), { mood: 'playful', gesture: 'talk', priority: 62, askChance: 0 });
    }

    // 1. Social cues: answer the thing that was actually said, in its language.
    if (a.social && ['greet', 'thanks', 'love', 'compliment', 'goodbye', 'joke', 'song', 'followask', 'likeask', 'smalltalk', 'laugh'].includes(a.social)) {
      const pool = social(a.social);
      const mood =
        a.social === 'greet' || a.social === 'laugh' ? 'cheerful'
          : a.social === 'thanks' || a.social === 'compliment' ? 'grateful'
            : a.social === 'love' ? 'warm'
              : a.social === 'goodbye' ? 'warm'
                : a.social === 'joke' ? 'laughing'
                  : a.social === 'song' ? 'playful' : 'cheerful';
      const gesture =
        a.social === 'greet' || a.social === 'goodbye' ? 'wave'
          : a.social === 'laugh' ? 'laugh'
          : a.social === 'thanks' || a.social === 'compliment' ? 'thank'
            : a.social === 'love' ? 'heart'
              : a.social === 'joke' ? 'laugh'
                : a.social === 'song' ? 'dance' : 'talk';
      return reply(pick(pool, ctx), {
        mood,
        gesture,
        priority: a.social === 'joke' ? 76 : a.social === 'song' ? 74 : a.social === 'greet' ? 66 : 62,
        askChance: 0,
      });
    }

    // 1b. A viewer introducing themselves is worth an answer, by name.
    if (a.statedName) {
      const pool = sr ? SELF_SR.name : SELF_NAME;
      return reply(pick(pool, { ...ctx, statedName: a.statedName }), { mood: 'cheerful', gesture: 'wave', priority: 66, askChance: 0 });
    }
    if (a.statedAge) {
      const pool = sr ? SELF_SR.age : SELF_AGE;
      const years = sr ? srNumberWord(a.statedAge) : numberWord(a.statedAge);
      return reply(pick(pool, { ...ctx, years }), { mood: 'warm', gesture: 'talk', priority: 64, askChance: 0 });
    }

    // 2. A subject Santa knows: answer about that subject, in the right language.
    const topic = topicById(a.topics[0]);
    if (topic) {
      const srTopic = serbianForTopic(topic.id);
      const pool = sr ? srTopic.answers : topic.answers;
      const asks = sr ? srTopic.follow : topic.askBack;
      // Echo only a single concrete English word in a yes/no question.
      const mayEcho =
        !sr &&
        a.questionType === 'yesno' &&
        topic.echo?.length &&
        /^[a-z-]{3,}$/i.test(a.match || '') &&
        chance(0.5);
      const answer = mayEcho ? pick(topic.echo, { ...ctx, match: a.match }) : pick(pool, ctx);
      const ask = asks?.length ? pick(asks, ctx) : null;
      return reply(answer, { mood: 'warm', gesture: 'talk', priority: a.isQuestion ? 76 : 68, ask, askChance: 0.28 });
    }

    // 3. A question outside the workshop: say so, quoting what was asked - but
    // only when the comment is a readable sentence. Reading a username with
    // digits or a keyboard mash back to the stream is what sounded like
    // gibberish, so those are left alone instead.
    if (a.isQuestion && a.quotable && a.words >= 3 && a.keyword) {
      const quote = quoteSnippet(text);
      const pool = sr ? UNKNOWN_SR : UNKNOWN_QUESTION;
      return reply(pick(pool, { name, quote }), {
        mood: 'thoughtful',
        gesture: 'think',
        priority: 70,
        ask: pick(sr ? FOLLOW_UP_QUESTIONS_SR : L.FOLLOW_UP_QUESTIONS, ctx),
        askChance: 0.18,
      });
    }

    // 4. A statement with something in it gets a reaction and a question back.
    // Only comments with no readable content at all stay silent.
    if (a.meaningful) {
      const quote = a.quotable && a.words >= 3 ? quoteSnippet(text) : null;
      const base = sr ? STATEMENT_SR : STATEMENT_EN;
      const pool = quote ? base : base.filter((line) => !line.includes('{quote}'));
      return reply(pick(pool, { ...ctx, quote: quote || '' }), {
        mood: 'cheerful',
        gesture: 'listen',
        priority: 58,
        askChance: 0,
      });
    }
    if (a.kind === 'emoji') {
      return reply(pick(sr ? EMOJI_SR : EMOJI_EN, ctx), { mood: 'warm', gesture: 'heart', priority: 52, askChance: 0 });
    }
    return null;
  }

  /**
   * Read a viewer's letter out loud. The quote is cleaned first: no links, no
   * emoji soup, no hundred-word paragraphs in Santa's mouth.
   */
  function letterFor({ name = 'friend', quote = '', lang = 'en', priority = 73 } = {}) {
    const clean = String(quote || '')
      .replace(/https?:\/\/\S+/gi, '')
      .replace(/[@#]\w+/g, '')
      .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (clean.replace(/[^\p{L}\p{N}]/gu, '').length < 2) return null;
    const short = clean.length > 110 ? `${clean.slice(0, 107).replace(/[\s,.;:]+$/, '')}…` : clean;
    const pool = lang === 'sr' ? LETTER_SR : LETTER;
    const text = pick(pool, { name, quote: short });
    if (!text) return null;
    return {
      text: speakable(text, config?.maxLineChars ?? 240, { lang }),
      lang,
      mood: 'warm',
      gesture: 'talk',
      priority,
      quote: short,
      reader: name,
    };
  }

  return { forEvent, forChat, crowdLine, letterFor, pick, remember, classify };
}
