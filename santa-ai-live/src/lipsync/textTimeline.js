// Text → viseme timeline, for voices we cannot analyse (the browser's own
// speechSynthesis has no audio stream to read). Every letter is mapped to the
// closest viseme of the same 22 class model the neural engine uses, then the
// timeline is stretched onto the estimated speaking time.

// Model viseme classes (see src/vendor/viseme/coarticulation.js)
const V = {
  SIL: 0, AA: 1, AO: 2, O: 3, E: 4, ER: 5, I: 6, U: 7, OU: 8, AW: 9, OY: 10, AY: 11,
  H: 12, R: 13, L: 14, S: 15, SH: 16, TH: 17, FV: 18, TD: 19, KG: 20, PBM: 21,
};

const CHAR_MS = {
  [V.AA]: 105, [V.AO]: 105, [V.O]: 100, [V.E]: 85, [V.ER]: 90, [V.I]: 80, [V.U]: 95, [V.OU]: 100,
  [V.AW]: 110, [V.OY]: 110, [V.AY]: 110, [V.H]: 55, [V.R]: 65, [V.L]: 60, [V.S]: 80, [V.SH]: 85,
  [V.TH]: 65, [V.FV]: 75, [V.TD]: 55, [V.KG]: 60, [V.PBM]: 60,
};

function letters(word) {
  const w = word.toLowerCase().replace(/[^a-z]/g, '');
  const out = [];
  for (let i = 0; i < w.length; i++) {
    const c = w[i];
    const next = w[i + 1] || '';
    if (c === 't' && next === 'h') {
      out.push(V.TH);
      i++;
    } else if (c === 's' && next === 'h') {
      out.push(V.SH);
      i++;
    } else if (c === 'c' && next === 'h') {
      out.push(V.SH);
      i++;
    } else if (c === 'n' && next === 'g') {
      out.push(V.KG);
      i++;
    } else if (c === 'q' && next === 'u') {
      out.push(V.KG, V.U);
      i++;
    } else if (c === 'o' && next === 'o') {
      out.push(V.U);
      i++;
    } else if (c === 'e' && next === 'e') {
      out.push(V.I);
      i++;
    } else if (c === 'a' && next === 'i') {
      out.push(V.AY);
      i++;
    } else if (c === 'o' && (next === 'u' || next === 'w')) {
      out.push(V.OU);
      i++;
    } else if (c === 'a') out.push(V.AA);
    else if (c === 'e') out.push(V.E);
    else if (c === 'i' || c === 'y') out.push(V.I);
    else if (c === 'o') out.push(V.O);
    else if (c === 'u') out.push(V.U);
    else if (c === 'b' || c === 'p' || c === 'm') out.push(V.PBM);
    else if (c === 'f' || c === 'v') out.push(V.FV);
    else if (c === 'r') out.push(V.R);
    else if (c === 'l') out.push(V.L);
    else if (c === 's' || c === 'z' || c === 'x') out.push(V.S);
    else if (c === 'j') out.push(V.SH);
    else if (c === 't' || c === 'd' || c === 'n') out.push(V.TD);
    else if (c === 'k' || c === 'g' || c === 'c') out.push(V.KG);
    else if (c === 'h') out.push(V.H);
    else if (c === 'w') out.push(V.U);
    else out.push(V.AA);
  }
  return out;
}

/**
 * Build [{id, ms}] events and a charIndex→ms map (for speechSynthesis
 * boundary events, which report a character index).
 */
export function textToVisemes(text, { rate = 1 } = {}) {
  const clean = String(text || '').replace(/[^\p{L}\p{N}\s,.!?;:'-]/gu, ' ');
  const words = clean.split(/\s+/).filter(Boolean);
  const events = [];
  const charMap = [];
  let t = 80;
  let charCursor = 0;
  for (const word of words) {
    const classes = letters(word);
    for (const id of classes) {
      const d = CHAR_MS[id] || 80;
      events.push({ id, ms: t });
      charMap.push({ char: charCursor, ms: t });
      t += d;
      charCursor += 1;
    }
    const tail = /[,;:]$/.test(word) ? 150 : /[.!?]$/.test(word) ? 300 : 30;
    t += tail;
    charCursor += 1;
  }
  events.push({ id: 0, ms: t });
  const expected = (550 + words.length * 360) / Math.max(0.6, rate);
  const factor = Math.min(2.2, Math.max(0.55, expected / Math.max(400, t)));
  const scaled = events.map((e) => ({ id: e.id, ms: Math.round(e.ms * factor) }));
  const mapped = charMap.map((c) => ({ char: c.char, ms: Math.round(c.ms * factor) }));
  return { events: scaled, charMap: mapped, durationMs: Math.round(t * factor) };
}

/** Where in the viseme timeline is a given spoken character index? */
export function msForChar(charMap, charIndex) {
  if (!charMap.length) return 0;
  let lo = 0;
  let hi = charMap.length - 1;
  if (charIndex <= charMap[0].char) return charMap[0].ms;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (charMap[mid].char <= charIndex) lo = mid;
    else hi = mid - 1;
  }
  return charMap[lo].ms;
}
