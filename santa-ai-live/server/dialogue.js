// Santa's dialogue engine: intent recognition, knowledge, memory and variation.
// Runs fully offline: no paid service, no API key, no network. An optional
// OpenAI-compatible local model can be layered on top (server/llm.js) for open
// questions, but the shipped game never depends on it.
import * as L from './lines.js';
import { speakable } from './moderation.js';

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

// ---------------------------------------------------------------- intent rules
// Each rule: [intent, RegExp]. Order matters, the first match wins.
const RULES = [
  ['santa_real', /\b(?:santa (?:is not|isn't|isnt|not) real|you (?:are|r) (?:fake|not real)|are you (?:real|fake|true)|you don'?t exist)\b/i],
  ['reindeer', /\b(?:reindeer|rudolph|dasher|dancer|prancer|vixen|comet|cupid|donner|blitzen|sleigh|carriage)\b/i],
  ['mrs_claus', /\b(?:mrs\.? claus|missus claus|your wife|married)\b/i],
  ['elves', /\b(?:elves?|elf|helpers?)\b/i],
  ['workshop', /\b(?:workshop|north pole|where (?:do|are) you (?:live|from)|your home)\b/i],
  ['age', /\b(?:how old|your age|when were you born|birthday)\b/i],
  ['name', /\b(?:your name|who are you|what are you called|introduce yourself|call you)\b/i],
  ['naughty', /\b(?:naughty|nice list|good list|am i (?:good|nice|naughty)|the list)\b/i],
  ['wish', /\b(?:i want|i wish|can i (?:have|get)|give me|my present|my gift|for christmas i)\b/i],
  ['joke', /\b(?:jokes?|funny|make me laugh|something funny)\b/i],
  ['song', /\b(?:sing|song|carol|music|jingle bells|silent night)\b/i],
  ['food', /\b(?:cookies?|cocoa|chocolate|gingerbread|milk|candy|turkey|food|eat|hungry|sweets?)\b/i],
  ['weather', /\b(?:weather|snow|snowing|cold|rain|wind|freezing)\b/i],
  ['time', /\b(?:what time|what day|what date|how many days|days (?:until|till|to) christmas|christmas eve)\b/i],
  ['language', /\b(?:speak (?:spanish|serbian|german|french|italian|turkish|portuguese)|merry christmas in|another language|serbian|espa[nñ]ol)\b/i],
  ['followask', /\b(?:follow me|follow back|can you follow|follow my)\b/i],
  ['likeask', /\b(?:like my|like this|send likes|more likes)\b/i],
  ['love', /\b(?:i love you|love u|ily|volim te|te quiero)\b/i],
  ['compliment', /\b(?:you (?:are|r) (?:the best|great|awesome|cool|amazing|cute|lovely|funny)|nice beard|love (?:the|your) (?:beard|voice|stream|show)|best stream)\b/i],
  ['thanks', /\b(?:thank you|thanks|thx|hvala|gracias|obrigado)\b/i],
  ['rude', /\b(?:stupid|idiot|shut up|ugly|hate you|trash|boring|dumb|fake santa|loser)\b/i],
  ['goodbye', /\b(?:bye|goodbye|good night|goodnight|see you|later|gn|laku noc|dovi[dđ]enja)\b/i],
  ['greet', /^(?:hi+|hey+|hello+|yo|zdravo|hola|merhaba|ciao|bonjour|salam|selam|dobar dan|good (?:morning|evening|afternoon))\b/i],
];

const WH = /\b(?:what|why|how|when|where|who|which|can|could|do|does|is|are|will|would|should)\b/i;

export function classify(raw) {
  const text = String(raw || '').trim();
  for (const [intent, re] of RULES) if (re.test(text)) return { intent, question: WH.test(text) || text.includes('?') };
  if (text.includes('?')) return { intent: 'question', question: true };
  if (WH.test(text)) return { intent: 'question', question: true };
  if (/\p{Extended_Pictographic}/u.test(text)) return { intent: 'emoji', question: false };
  return { intent: 'statement', question: false };
}

// ------------------------------------------------------------------- answers
function knowledge(intent, ctx) {
  const { name, now = new Date() } = ctx;
  switch (intent) {
    case 'santa_real':
      return [
        `Real enough to eat four cookies and blame the elves, ${name}. Real enough is all that matters at Christmas.`,
        `Ho ho, I am as real as the cocoa in my cup, ${name}. And that cup is very real, I have refilled it twice.`,
        `If I were not real, ${name}, who would eat the cookies you leave out? Exactly.`,
      ];
    case 'reindeer':
      return [
        `${L.REINDEER_NAMES}, and Rudolph, whose nose is the only reason we land on time.`,
        `Nine reindeer, ${name}. Eight of them listen, and Rudolph does the navigating.`,
        `Rudolph is fine, thank you for asking. His nose is bright, his ego is brighter.`,
        `The reindeer are outside eating hay and judging the elves. They are very good at both.`,
      ];
    case 'mrs_claus':
      return [
        `Mrs Claus runs the workshop, ${name}. I am mostly the face on the sleigh.`,
        `She is the clever one, ${name}. I do the ho ho ho, she does the accounts.`,
        `Mrs Claus says my beard needs a trim and my jokes need retiring. We compromise on neither.`,
      ];
    case 'elves':
      return [
        `Twelve elves, ${name}, and every one of them thinks they invented tinsel.`,
        `The elves are wonderful. They build toys, they sing, and they hide my glasses roughly twice a day.`,
        `Elf supervisor is a hard job, ${name}. Mostly it is counting tiny hammers.`,
      ];
    case 'workshop':
      return [
        `The North Pole, ${name}. Where the workshop is warm, the outside is not, and the elves complain about both.`,
        `My workshop is at the North Pole, ${name}. You can smell the cocoa from the sleigh park.`,
        `North Pole. The chimney is tall, the fire is warm, and the reindeer have their own parking space.`,
      ];
    case 'age':
      return [
        `Seventeen hundred and something, ${name}. I stopped counting when the calendars started arguing.`,
        `Older than the Christmas tree tradition, ${name}, and slightly older than my boots.`,
        `How old? Old enough to remember when candy canes were walking sticks.`,
      ];
    case 'name':
      return [
        `Santa Claus, ${name}. Father Christmas to some, Papa Noel to others, and "the beard" to the reindeer.`,
        `I am Santa. This is my workshop, that is my fire, and you are my guest.`,
        `Santa Claus, at your service. Ho ho ho.`,
      ];
    case 'naughty':
      return [
        `I checked twice, ${name}. You are on the nice list. The glitter is still drying.`,
        `The naughty list is mostly elves who took the last cookie. You are not on it, ${name}.`,
        `Nice list, ${name}. The elves do the checking and they are generous, and slightly nearsighted.`,
      ];
    case 'wish':
      return [
        `Write it down and put it in the letter box by the fire, ${name}. I read every one, twice.`,
        `I cannot promise a pony, ${name}, but I can promise I will try. That is the Santa guarantee.`,
        `A wish is a good start, ${name}. Being kind to somebody today is what makes it stick.`,
      ];
    case 'food':
      return [
        `Cocoa with cinnamon, ${name}, and gingerbread the elves pretend not to eat.`,
        `Cookies, ${name}. I am on my fifth. Quality control is important work.`,
        `Mrs Claus makes a carrot cake, ${name}. The reindeer get the carrots, she gets the credit.`,
        `Warm porridge and a ridiculous amount of cocoa, ${name}. It is cold out there.`,
      ];
    case 'weather':
      return [
        `Snowing sideways, ${name}. The reindeer love it, the elves have opinions.`,
        `Crisp, cold and bright here, ${name}. Perfect sleigh weather. How is it where you are?`,
        `The snow outside my window is ankle deep and the fire is doing its best. Cosy, ${name}.`,
      ];
    case 'time':
      return [christmasPhrase(now)];
    case 'language':
      return [
        `Merry Christmas, Feliz Navidad, Srećan Božić, Frohe Weihnachten! Ho ho ho, ${name}, I am a man of many greetings and one beard.`,
        `Feliz Navidad, ${name}! Ho ho, my accent is terrible but my heart is fluent.`,
        `Srećan Božić, ${name}! Ho ho ho. I have been practising that all week.`,
      ];
    case 'followask':
      return [
        `I would if I could, ${name}, but these mittens are terrible for tapping. You follow the workshop, and I shall follow you in spirit.`,
        `Ho ho, I do not have a phone, ${name}. I have a sleigh. Consider yourself followed in the old fashioned way.`,
      ];
    case 'likeask':
      return [
        `Tap that heart, ${name}! Every heart keeps the workshop fire going, or at least that is what I tell the elves.`,
        `Likes are lovely, ${name}. They make the lights twinkle, and the elves competitive.`,
      ];
    case 'question':
      return null;
    default:
      return null;
  }
}

// ------------------------------------------------------------------ the engine
export function createDialogue({ config, random = Math.random, now = () => Date.now() } = {}) {
  const recentLines = []; // global anti-repetition window
  const recentSet = new Set();
  const RECENT_MAX = 90;

  function pick(pool, vars = {}, { span = 12 } = {}) {
    if (!pool || !pool.length) return '';
    const fresh = pool.filter((line) => !recentSet.has(line));
    const candidates = fresh.length ? fresh : pool;
    // Prefer lines from the first `span` unused ones so the same joke does not cycle.
    const slice = candidates.slice(0, Math.max(1, Math.min(span, candidates.length)));
    const line = slice[Math.floor(random() * slice.length)] || candidates[0];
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

  /** Maybe greet by name, then the core line, then (sometimes) a question. */
  function compose(viewer, core, { mood = 'warm', gesture = 'talk', priority = 60, nameChance = 0.55, askChance = 0.22 } = {}) {
    const ctx = { name: viewer.sayName || viewer.displayName || 'friend' };
    let text = core;
    const parts = [];
    if (chance(0.22)) parts.push(pick(L.ACKS));
    if (chance(nameChance) && !core.includes(ctx.name)) parts.push(pick(L.NAME_CALLOUTS, ctx, { span: 4 }));
    parts.push(text);
    if (chance(askChance)) parts.push(pick(L.FOLLOW_UP_QUESTIONS, ctx, { span: 5 }));
    text = parts.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
    text = speakable(text, config?.maxLineChars ?? 230);
    return { text, mood, gesture, priority };
  }

  // ------------------------------------------------------------- event lines
  function forEvent(kind, viewer, payload = {}, opts = {}) {
    const ctx = { name: viewer?.sayName || viewer?.displayName || 'friend', gift: payload.giftName || 'gift', count: payload.count || 1, coins: payload.coins || 0 };
    const busy = !!opts.busy;
    if (kind === 'join') {
      const text = opts.groupNames
        ? pick(L.JOINS_GROUP, { names: opts.groupNames })
        : viewer?.returning
          ? pick(L.RETURNS, ctx)
          : pick(L.JOINS, ctx);
      return { text: speakable(text, config?.maxLineChars), mood: 'cheerful', gesture: 'wave', priority: opts.groupNames ? 56 : 58 };
    }
    if (kind === 'follow') {
      return { text: speakable(pick(L.FOLLOWS, ctx), config?.maxLineChars), mood: 'cheerful', gesture: 'wave', priority: 82 };
    }
    if (kind === 'share') {
      return { text: speakable(pick(L.SHARES, ctx), config?.maxLineChars), mood: 'grateful', gesture: 'thank', priority: 78 };
    }
    if (kind === 'subscribe') {
      return { text: speakable(pick(L.SUBSCRIBES, ctx), config?.maxLineChars), mood: 'grateful', gesture: 'celebrate', priority: 86 };
    }
    if (kind === 'like') {
      const pool = ctx.count >= 50 ? L.LIKES_BIG : ctx.count >= 8 ? L.LIKES_SMALL : L.LIKES_SMALL;
      return { text: speakable(pick(pool, ctx), config?.maxLineChars), mood: 'playful', gesture: 'laugh', priority: 44 };
    }
    if (kind === 'likes_group') {
      return { text: speakable(pick(L.LIKES_GROUP, ctx), config?.maxLineChars), mood: 'playful', gesture: 'laugh', priority: 40 };
    }
    if (kind === 'gift') {
      if (ctx.count > 1 && (!busy || ctx.coins >= 100)) {
        return { text: speakable(pick(L.GIFT_STREAK, ctx), config?.maxLineChars), mood: 'excited', gesture: 'celebrate', priority: 96 };
      }
      const tier = ctx.coins >= 100 || ctx.count >= 20 ? L.GIFTS_BIG : ctx.coins >= 10 ? L.GIFTS_MID : L.GIFTS_SMALL;
      const big = tier === L.GIFTS_BIG;
      return {
        text: speakable(pick(tier, ctx), config?.maxLineChars),
        mood: big ? 'surprised' : 'grateful',
        gesture: big ? 'celebrate' : 'thank',
        priority: big ? 94 : 88,
      };
    }
    if (kind === 'idle') {
      return { text: speakable(pick(L.IDLE), config?.maxLineChars), mood: 'warm', gesture: 'listen', priority: 6 };
    }
    if (kind === 'dance') {
      return { text: speakable(pick(L.DANCE_CALLS), config?.maxLineChars), mood: 'excited', gesture: 'dance', priority: 70 };
    }
    return null;
  }

  // -------------------------------------------------------------- chat lines
  function forChat(viewer, text, meta = {}) {
    const name = viewer.sayName || viewer.displayName || 'friend';
    const ctx = { name, now: new Date(now()) };
    const { intent, question } = classify(text);

    if (meta.safeOnly) return compose(viewer, pick(L.SAFE_TOPIC, ctx), { mood: 'thoughtful', gesture: 'think', priority: 64, askChance: 0.2 });
    if (meta.noRepeat || intent === 'rude') return compose(viewer, pick(L.RUDE, ctx), { mood: 'playful', gesture: 'talk', priority: 62, nameChance: 0.8, askChance: 0 });

    if (intent === 'joke') {
      const joke = pick(L.JOKES);
      return compose(viewer, joke, { mood: 'laughing', gesture: 'laugh', priority: 76, nameChance: 0.3, askChance: 0.12 });
    }
    if (intent === 'song') {
      return compose(viewer, pick(L.SONGS), { mood: 'playful', gesture: 'dance', priority: 74, nameChance: 0.4, askChance: 0 });
    }
    const known = knowledge(intent, ctx);
    if (known) {
      return compose(viewer, pick(known), {
        mood: intent === 'greet' ? 'cheerful' : 'warm',
        gesture: intent === 'greet' ? 'wave' : 'talk',
        priority: intent === 'greet' ? 66 : 72,
        nameChance: NAME_INTENTS.has(intent) ? 0.5 : 0.25,
        askChance: intent === 'greet' ? 0.35 : 0.25,
      });
    }
    if (intent === 'greet') {
      return compose(viewer, pick(L.JOINS, ctx), { mood: 'cheerful', gesture: 'wave', priority: 64, nameChance: 0, askChance: 0.3 });
    }
    if (intent === 'thanks') return compose(viewer, pick(L.THANKS, ctx), { mood: 'grateful', gesture: 'thank', priority: 62, nameChance: 0.6 });
    if (intent === 'compliment') return compose(viewer, pick(L.COMPLIMENTS, ctx), { mood: 'cheerful', gesture: 'thank', priority: 62, nameChance: 0.2 });
    if (intent === 'love') return compose(viewer, pick(L.LOVE, ctx), { mood: 'warm', gesture: 'heart', priority: 64, nameChance: 0.2 });
    if (intent === 'goodbye') return compose(viewer, pick(L.GOODBYES, ctx), { mood: 'warm', gesture: 'wave', priority: 60, nameChance: 0.2, askChance: 0 });
    if (intent === 'emoji') return compose(viewer, pick(L.JOY, ctx), { mood: 'cheerful', gesture: 'nod', priority: 58, nameChance: 0.3, askChance: 0 });
    if (intent === 'statement') {
      if (chance(0.35)) return compose(viewer, pick(L.JOY, ctx), { mood: 'cheerful', gesture: 'nod', priority: 56, nameChance: 0.3, askChance: 0.25 });
      return null; // not every message needs an answer; silence is part of feeling live
    }
    // Unknown question: honest, warm deflection with an invitation.
    const thinking = chance(0.5) ? pick(L.THINKING) : '';
    const answer = pick(L.UNKNOWN_QUESTION, ctx);
    return compose(viewer, `${thinking} ${answer}`.trim(), { mood: 'thoughtful', gesture: 'think', priority: 70, nameChance: 0.25, askChance: 0.3 });
  }

  return { forEvent, forChat, pick, remember, classify };
}
