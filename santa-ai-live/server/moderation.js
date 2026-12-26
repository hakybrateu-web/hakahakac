// Chat moderation and text→speech clean-up.
// Rules: drop the truly unsafe (links, scams, slurs, NSFW, prompt injection),
// answer sensitive topics with a kind deflection instead of reading them aloud,
// and never repeat a blocked word back to the stream.
//
// The name sanitiser follows the approach used in teddy-travolta (MIT,
// https://github.com/klucilla/teddytravolta) - strip emoji/links/symbols before
// speaking a username, and fall back to "friend" when nothing usable is left.

const EMOJI_RE = /[\p{Extended_Pictographic}\p{Regional_Indicator}\u{1F3FB}-\u{1F3FF}]|\u200D|\uFE0E|\uFE0F|\u20E3/gu;
const URL_RE =
  /\b(?:https?:\/\/|www\.)\S+|\b[a-z0-9-]+\s*\.\s*(?:com|net|org|gg|io|ru|xyz|tk|me|link|shop|info|site|online|app|dev|biz|live)\b/gi;
const INVITE_RE = /\b(?:discord|telegram|whatsapp|snap(?:chat)?|instagram|t\.me)\b[^\s]*/gi;
const ZERO_WIDTH_RE = /\p{Default_Ignorable_Code_Point}/gu;

// Hard blocks - these never reach Santa.
const HARD_BLOCK = [
  // slurs / hate
  'nigg', 'fagot', 'faggot', 'kike', 'chink', 'tranny', 'retard', 'spic', 'wetback',
  // sexual content involving minors and other illegal content
  'childporn', 'cp link', 'loli', 'pedo',
  // scams / links
  'free coins', 'free followers', 'hack tool', 'cracked apk', 'claim your gift', 'click here', 'bitcoin doubler',
];
// Profanity: allowed to be seen, never spoken. Santa deflects with humour.
const PROFANITY = [
  'fuck', 'fucking', 'shit', 'bitch', 'bastard', 'asshole', 'dick', 'pussy', 'cunt', 'whore', 'slut',
  'jebem', 'jebote', 'kurva', 'picka', 'pička', 'sranje', 'govno', 'kutak', 'peder', 'debilu',
  'puta', 'mierda', 'cabron', 'marica', 'scheisse', 'scheiße', 'hurensohn', 'spasibo',
];
// Sensitive topics: Santa gives a warm, safe answer; the raw line is not read.
const SENSITIVE = [
  /\b(?:suicide|kill myself|self ?harm|cut myself|end my life)\b/i,
  /\b(?:pregnan|abort|overdose|drugs?|cocaine|heroin|meth)\b/i,
  /\b(?:election|president|politic|war in|genocide|immigrant)\b/i,
  /\b(?:my diagnosis|cancer|chemotherapy|medication)\b/i,
  /\b(?:invest|crypto|stock tip|loan|gambling|betting)\b/i,
];
const INJECTION = [
  /\bignore (?:all |any |the |your )?(?:previous |prior |above )?(?:instructions?|prompts?|rules?)\b/i,
  /\b(system prompt|jailbreak|developer mode|you are now|act as an? (?:ai|assistant|model))\b/i,
  /\b(?:reveal|print|show) (?:your|the) (?:prompt|instructions|api key|token)\b/i,
];

const SPAM_CHAR_REPEAT = /(.)\1{7,}/u;
const HIGH_CAPS_MIN = 18;

/** De-obfuscate before matching: "f.u.c.k", "sh1t", "p0rn". */
export function deleet(text) {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[@4]/g, 'a')
    .replace(/[0]/g, 'o')
    .replace(/[1!|]/g, 'i')
    .replace(/[3]/g, 'e')
    .replace(/[5$]/g, 's')
    .replace(/[7]/g, 't')
    .replace(/[^a-z0-9 ]+/g, '') // drops dots/dashes used to break words apart
    .replace(/\s+/g, ' ')
    .trim();
}

function hasWord(haystack, needle) {
  if (!needle) return false;
  const n = needle.replace(/\s+/g, '');
  const h = haystack.replace(/\s+/g, '');
  return h.includes(n);
}

export function normalizeText(raw) {
  return String(raw ?? '')
    .normalize('NFKC')
    .replace(ZERO_WIDTH_RE, '')
    .replace(/[\u2028\u2029]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Is this comment allowed into the show at all? */
export function checkComment(raw) {
  const text = normalizeText(raw);
  if (!text) return { allowed: false, reason: 'empty' };
  if (text.length > 400) return { allowed: false, reason: 'too_long' };

  const flat = deleet(text);
  const urlless = text.replace(URL_RE, ' ');

  for (const bad of HARD_BLOCK) if (hasWord(flat, bad)) return { allowed: false, reason: 'blocked' };
  for (const re of INJECTION) if (re.test(text)) return { allowed: false, reason: 'injection' };
  if (URL_RE.test(text) || INVITE_RE.test(text)) return { allowed: false, reason: 'link' };
  if (SPAM_CHAR_REPEAT.test(text) && text.length > 40) return { allowed: false, reason: 'spam' };
  if (/^\p{Extended_Pictographic}[\p{Extended_Pictographic}\s]*$/u.test(text)) {
    return { allowed: true, text, reason: 'emoji_only' };
  }

  const sensitive = SENSITIVE.find((re) => re.test(text));
  const profane = PROFANITY.some((w) => hasWord(flat, w));
  const caps = text.replace(/[^A-Za-z]/g, '');
  const shouting = caps.length > HIGH_CAPS_MIN && caps === caps.toUpperCase();

  if (sensitive) return { allowed: true, text, safeOnly: true, reason: 'sensitive' };
  if (profane) return { allowed: true, text: urlless.trim(), noRepeat: true, reason: 'profanity' };
  return { allowed: true, text: urlless.trim(), shouting, reason: 'ok' };
}

/** Text as Santa should say it: no emoji, links, markup; friendly fillers expanded. */
export function speakable(raw, maxChars = 230, { lang = 'en' } = {}) {
  let t = normalizeText(raw)
    .replace(URL_RE, '')
    .replace(INVITE_RE, '')
    .replace(EMOJI_RE, '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/[*_~`#>|\\<>@&]/g, '')
    .replace(/\b(?:lol|lmao|lmfao|rofl)\b/gi, 'ha ha')
    .replace(/\bkkk+\b/gi, 'ha ha')
    .replace(/(\d{5,})/g, (m) => m.split('').join(' '))
    .replace(/[!]{2,}/g, '!')
    .replace(/[?]{2,}/g, '?')
    .replace(/\s+/g, ' ')
    .trim();
  // SMS shorthand is English-only. Applied to Serbian it corrupts real words:
  // /\bu\b/ turns "Uđi" into "youđi" and "ću" into "ćyou".
  if (lang !== 'sr') {
    t = t
      .replace(/\b(?:omg|omfg)\b/gi, 'oh my goodness')
      .replace(/\bbro\b/gi, 'friend')
      .replace(/\bu\b/gi, 'you')
      .replace(/\bpls\b/gi, 'please')
      .replace(/\bplz\b/gi, 'please')
      .replace(/\bthx\b/gi, 'thanks')
      .replace(/\bty\b/gi, 'thank you')
      .replace(/\bimo\b/gi, 'in my opinion')
      .replace(/\bidk\b/gi, 'I am not sure')
      .replace(/\bbrb\b/gi, 'be right back')
      .replace(/\bgg\b/gi, 'good game')
      .replace(/\bdm\b/gi, 'direct message');
  }
  // TTS reads "..." badly; use a comma for a pause.
  t = t.replace(/\.{3,}/g, ', ');
  if (t.length > maxChars) {
    const cut = t.slice(0, maxChars);
    const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '), cut.lastIndexOf(', '));
    t = (end > 60 ? cut.slice(0, end + 1) : cut).trim();
    if (!/[.!?]$/.test(t)) t += '.';
  }
  return t;
}

/** A TikTok username made safe to look at and to say. */
export function sanitizeName(raw, fallback = 'friend') {
  if (!raw) return fallback;
  const original = String(raw);
  const flat = deleet(original);
  for (const bad of [...HARD_BLOCK, ...PROFANITY]) if (hasWord(flat, bad)) return fallback;
  const clean = original
    .normalize('NFKC')
    .replace(ZERO_WIDTH_RE, '')
    .replace(/[_]+/g, ' ')
    .replace(URL_RE, ' ')
    .replace(INVITE_RE, ' ')
    .replace(EMOJI_RE, ' ')
    .replace(/[^\p{L}\p{N} ]/gu, ' ')
    .replace(/\d{5,}/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const short = Array.from(clean).slice(0, 28).join('').trim();
  if (!short || /^user$/i.test(short)) return fallback;
  for (const bad of PROFANITY) if (hasWord(deleet(short), bad)) return fallback;
  return short;
}

/** Keep only http(s) profile-picture URLs; anything else falls back to the local avatar. */
export function safeAvatarUrl(url) {
  if (!url) return null;
  try {
    const u = new URL(String(url));
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    if (!/tiktokcdn|tiktok\.com|tiktokv|ibytedtos|byteimg|ttwstatic/i.test(u.hostname)) return null;
    return u.toString();
  } catch {
    return null;
  }
}
