// Workshop ambience: Jingle Bells on the bells over a soft pad and fireplace
// crackle, all synthesised in the browser with WebAudio - no audio files, no
// licences, no extra network requests. The tune (1857, public domain) lives in
// the source as note numbers, so there is nothing to download or license.
//
// It only starts from a user gesture (mobile autoplay rules), ducks under
// Santa's voice, and is silenced by the stage's mute button. Everything is
// wrapped in try/catch: a device without WebAudio simply gets no ambience and
// the show carries on.

// "Jingle Bells" (James Lord Pierpont, 1857) is public domain, so the melody can
// live in the source as note numbers - no audio file, no licence, and it is the
// tune everyone recognises. Encoded as [midiNote, beats]; the bells play it.
export const JINGLE_BELLS = [
  [64, 1], [64, 1], [64, 2],
  [64, 1], [64, 1], [64, 2],
  [64, 1], [67, 1], [60, 1], [62, 1], [64, 4],
  [65, 1], [65, 1], [65, 2],
  [65, 1], [64, 1], [64, 2],
  [64, 1], [62, 1], [62, 1], [64, 1], [62, 2], [67, 2],
  [64, 1], [64, 1], [64, 2],
  [64, 1], [64, 1], [64, 2],
  [64, 1], [67, 1], [60, 1], [62, 1], [64, 4],
  [65, 1], [65, 1], [65, 2],
  [65, 1], [64, 1], [64, 2],
  [67, 1], [67, 1], [65, 1], [62, 1], [60, 4],
];

export const BPM = 116;
export const BEAT_SECONDS = 60 / BPM;
export const CHIME_STEPS = [7, 12, 16];

const CHORDS = [
  { name: 'C', hz: [130.81, 196.0, 261.63, 329.63] },
  { name: 'F', hz: [87.31, 174.61, 261.63, 349.23] },
  { name: 'G', hz: [98.0, 196.0, 246.94, 293.66] },
];
export const BAR_SECONDS = 4 * BEAT_SECONDS;

/** One chord per bar: C, F, C, G — the harmony the tune implies. */
export function barChord(bar) {
  const order = [0, 1, 0, 2];
  return CHORDS[order[((bar % order.length) + order.length) % order.length]];
}


/** Equal-temperament frequency for a MIDI note (69 = A4 = 440 Hz). */
export function midiToHz(note) {
  return 440 * Math.pow(2, (note - 69) / 12);
}

/** How long one pass of the melody lasts, in seconds. */
export function melodySeconds(melody = JINGLE_BELLS) {
  return melody.reduce((sum, [, beats]) => sum + beats * BEAT_SECONDS, 0);
}

/**
 * Note onsets from `start` (a note boundary) up to `end`, wrapping the melody,
 * with frequency and length. Pure, so the arrangement can be tested without a
 * WebAudio context.
 */
export function melodySchedule(start, end, melody = JINGLE_BELLS) {
  const out = [];
  if (!Array.isArray(melody) || melody.length === 0) return out;
  let t = start;
  let i = 0;
  while (t < end && out.length < 4000) {
    const [note, beats] = melody[i % melody.length];
    const len = beats * BEAT_SECONDS;
    out.push({ at: Number(t.toFixed(3)), hz: Number(midiToHz(note).toFixed(2)), len: Number(len.toFixed(3)) });
    t += len;
    i += 1;
  }
  return out;
}

/** Frequency of the nth bell step (semitones above C5) - used by the chime. */
export function bellHz(step) {
  return 523.25 * Math.pow(2, step / 12);
}

// Short cues for the show events. Kept tiny and quiet: these fire while Santa
// speaks, so they sit under the voice instead of competing with it.
export const SFX = {
  join: { notes: [659.25, 880.0], dur: 0.12, gap: 0.085, type: 'triangle', level: 0.1 },
  gift: { notes: [523.25, 659.25, 783.99, 1046.5], dur: 0.18, gap: 0.075, type: 'sine', level: 0.12 },
  like: { notes: [1174.66], dur: 0.09, gap: 0, type: 'sine', level: 0.05 },
  tap: { notes: [440.0], dur: 0.06, gap: 0, type: 'square', level: 0.04 },
};

export class WorkshopMusic {
  constructor({ volume = 0.55 } = {}) {
    this.volume = volume;
    this.duck = 1;
    this.muted = false;
    this.ctx = null;
    this.master = null;
    this.playing = false;
    this.timer = null;
    this.chordIndex = 0;
    this.noteIndex = 0;
    this.nextNoteAt = 0;
    this.nextChordAt = 0;
    this.pad = [];
  }

  get supported() {
    return typeof window !== 'undefined' && !!(window.AudioContext || window.webkitAudioContext);
  }

  _gain() {
    return Math.max(0, Math.min(1, this.volume)) * this.duck * (this.muted ? 0 : 1);
  }

  _applyGain(when = 0) {
    if (!this.master || !this.ctx) return;
    const g = this._gain();
    try {
      this.master.gain.setTargetAtTime(g, this.ctx.currentTime + when, 0.08);
    } catch {
      this.master.gain.value = g;
    }
  }

  /** Must be called from a user gesture. Safe to call repeatedly. */
  async start() {
    if (!this.supported) return false;
    try {
      if (!this.ctx) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        this.ctx = new Ctx({ latencyHint: 'playback' });
        this.master = this.ctx.createGain();
        this.master.gain.value = this._gain();
        this.master.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') await this.ctx.resume().catch(() => {});
      if (this.playing) return true;
      this.playing = true;
      const now = this.ctx.currentTime;
      this.nextChordAt = now + 0.05;
      this.nextNoteAt = now + 0.4;
      this._startCrackle();
      this._tick();
      this.timer = setInterval(() => this._tick(), 500);
      return true;
    } catch {
      this.playing = false;
      return false;
    }
  }

  /** One-shot event cue ('join' | 'gift' | 'like' | 'tap'). */
  sfx(kind) {
    const pattern = SFX[kind];
    if (!pattern || !this.ctx || !this.master || this.muted) return false;
    const t0 = this.ctx.currentTime + 0.01;
    pattern.notes.forEach((hz, i) => {
      const jitter = kind === 'like' ? 0.94 + Math.random() * 0.12 : 1;
      this._blip(t0 + i * pattern.gap, hz * jitter, pattern);
    });
    return true;
  }

  _blip(when, hz, { dur = 0.12, type = 'sine', level = 0.1 } = {}) {
    const ctx = this.ctx;
    if (!ctx) return;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.exponentialRampToValueAtTime(level, when + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + Math.max(0.05, dur * 2.2));
    gain.connect(this.master);
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = hz;
    osc.connect(gain);
    osc.start(when);
    osc.stop(when + Math.max(0.06, dur * 2.4));
    osc.onended = () => {
      try {
        gain.disconnect();
      } catch {
        /* ignore */
      }
    };
  }

  /** Short three-note jingle: proves the speakers work as soon as the stage opens. */
  chime() {
    if (!this.ctx || !this.master) return;
    if (this.muted) return;
    const t = this.ctx.currentTime + 0.02;
    CHIME_STEPS.forEach((step, i) => this._bell(t + i * 0.19, bellHz(step), 0.16));
  }

  _tick() {
    if (!this.ctx || !this.playing) return;
    // A hidden tab needs no notes; resync on return so the tune never unloads a
    // burst of overdue notes the moment the phone comes back.
    if (typeof document !== 'undefined' && document.hidden) return;
    const now = this.ctx.currentTime;
    if (this.nextNoteAt < now - 0.25) this.nextNoteAt = now + 0.25;
    if (this.nextChordAt < now - 0.25) this.nextChordAt = now + 0.05;
    const horizon = now + 1.5;
    while (this.nextNoteAt < horizon) {
      const [note, beats] = JINGLE_BELLS[this.noteIndex % JINGLE_BELLS.length];
      const len = beats * BEAT_SECONDS;
      this._bell(this.nextNoteAt, midiToHz(note), 0.1, Math.max(0.32, Math.min(1.6, len * 1.5)));
      this.noteIndex += 1;
      this.nextNoteAt += len;
    }
    // One chord per bar, under the melody.
    while (this.nextChordAt < horizon) {
      this._chord(this.nextChordAt, barChord(this.chordIndex));
      this.chordIndex += 1;
      this.nextChordAt += BAR_SECONDS;
    }
  }

  _chord(when, chord, duration = BAR_SECONDS) {
    const ctx = this.ctx;
    if (!ctx) return;
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    filter.Q.value = 0.4;
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.exponentialRampToValueAtTime(0.1, when + 1.6);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + duration + 0.3);
    filter.connect(gain).connect(this.master);
    const oscs = [];
    chord.hz.forEach((hz, i) => {
      const osc = ctx.createOscillator();
      osc.type = i % 2 ? 'sine' : 'triangle';
      osc.frequency.value = hz;
      osc.detune.value = i % 2 ? 4 : -4;
      osc.connect(filter);
      osc.start(when);
      osc.stop(when + duration + 0.5);
      oscs.push(osc);
    });
    oscs[0].onended = () => {
      try {
        gain.disconnect();
        filter.disconnect();
      } catch {
        /* ignore */
      }
    };
  }

  _bell(when, hz, level = 0.1, decay = 1.9) {
    const ctx = this.ctx;
    if (!ctx) return;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.exponentialRampToValueAtTime(level, when + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + decay);
    gain.connect(this.master);
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = hz;
    const harmonic = ctx.createOscillator();
    harmonic.type = 'sine';
    harmonic.frequency.value = hz * 2.01;
    const harmonicGain = ctx.createGain();
    harmonicGain.gain.value = 0.35;
    osc.connect(gain);
    harmonic.connect(harmonicGain).connect(gain);
    osc.start(when);
    osc.stop(when + decay + 0.05);
    harmonic.start(when);
    harmonic.stop(when + decay + 0.05);
    osc.onended = () => {
      try {
        gain.disconnect();
        harmonicGain.disconnect();
      } catch {
        /* ignore */
      }
    };
  }

  _startCrackle() {
    const ctx = this.ctx;
    if (!ctx || this.crackle) return;
    try {
      const seconds = 2;
      const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) {
        // Sparse pops instead of constant hiss: reads as a fireplace, not a fan.
        data[i] = Math.random() < 0.0018 ? (Math.random() * 2 - 1) * 0.9 : 0;
      }
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1500;
      filter.Q.value = 0.7;
      const gain = ctx.createGain();
      gain.gain.value = 0.5;
      src.connect(filter).connect(gain).connect(this.master);
      src.start();
      this.crackle = { src, gain, filter };
    } catch {
      /* no fireplace, no problem */
    }
  }

  setVolume(v) {
    if (typeof v === 'number' && Number.isFinite(v)) this.volume = Math.max(0, Math.min(1, v));
    this._applyGain();
  }

  setDuck(d) {
    const next = Math.max(0, Math.min(1, d));
    if (Math.abs(next - this.duck) < 0.02) return;
    this.duck = next;
    this._applyGain();
  }

  setMuted(muted) {
    this.muted = !!muted;
    this._applyGain();
  }

  stop() {
    this.playing = false;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    try {
      this.crackle?.src.stop();
    } catch {
      /* ignore */
    }
    this.crackle = null;
  }
}
