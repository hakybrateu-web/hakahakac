// Workshop ambience: a soft Christmas pad, a slow bell melody and fire crackle,
// all synthesised in the browser with WebAudio - no audio files, no licences,
// no extra network requests.
//
// It only starts from a user gesture (mobile autoplay rules), ducks under
// Santa's voice, and is silenced by the stage's mute button. Everything is
// wrapped in try/catch: a device without WebAudio simply gets no ambience and
// the show carries on.

const CHORDS = [
  { name: 'C', hz: [130.81, 196.0, 261.63, 329.63] },
  { name: 'Am', hz: [110.0, 164.81, 220.0, 261.63] },
  { name: 'F', hz: [87.31, 174.61, 261.63, 349.23] },
  { name: 'G', hz: [98.0, 196.0, 246.94, 293.66] },
];

// C major pentatonic, one octave up: the bells never clash with the pad.
const BELL_STEPS = [0, 2, 4, 7, 9, 12, 9, 7, 4, 2];
const BELL_BASE_HZ = 523.25; // C5
const BELL_PERIOD = 2.4;
const CHORD_PERIOD = 8;
const CHIME_STEPS = [7, 12, 16];

/** Frequency of the nth bell step (semitones above C5). */
export function bellHz(step) {
  return BELL_BASE_HZ * Math.pow(2, step / 12);
}

/** Chord used for a given chord index (wraps). */
export function chordAt(index) {
  return CHORDS[((index % CHORDS.length) + CHORDS.length) % CHORDS.length];
}

/** Bell melody step for a given beat index (wraps). */
export function bellStepAt(index) {
  return BELL_STEPS[((index % BELL_STEPS.length) + BELL_STEPS.length) % BELL_STEPS.length];
}

/**
 * Times (in seconds from `start`) at which bells should be scheduled before
 * `end`. Pure so it can be unit tested without an AudioContext.
 */
export function bellSchedule(start, end, period = BELL_PERIOD) {
  const times = [];
  if (!(period > 0)) return times;
  let t = start;
  while (t < end) {
    times.push(Number(t.toFixed(3)));
    t += period;
  }
  return times;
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
    this.bellIndex = 0;
    this.nextBellAt = 0;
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
      this.nextBellAt = now + 0.6;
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
    const now = this.ctx.currentTime;
    const horizon = now + 1.2;
    while (this.nextBellAt < horizon) {
      this._bell(this.nextBellAt, bellHz(bellStepAt(this.bellIndex)), 0.085);
      this.bellIndex += 1;
      this.nextBellAt += BELL_PERIOD;
    }
    while (this.nextChordAt < horizon) {
      this._chord(this.nextChordAt, chordAt(this.chordIndex));
      this.chordIndex += 1;
      this.nextChordAt += CHORD_PERIOD;
    }
  }

  _chord(when, chord) {
    const ctx = this.ctx;
    if (!ctx) return;
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    filter.Q.value = 0.4;
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.exponentialRampToValueAtTime(0.1, when + 1.6);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + CHORD_PERIOD + 0.4);
    filter.connect(gain).connect(this.master);
    const oscs = [];
    chord.hz.forEach((hz, i) => {
      const osc = ctx.createOscillator();
      osc.type = i % 2 ? 'sine' : 'triangle';
      osc.frequency.value = hz;
      osc.detune.value = i % 2 ? 4 : -4;
      osc.connect(filter);
      osc.start(when);
      osc.stop(when + CHORD_PERIOD + 0.6);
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

  _bell(when, hz, level = 0.1) {
    const ctx = this.ctx;
    if (!ctx) return;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.exponentialRampToValueAtTime(level, when + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + 1.9);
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
    osc.stop(when + 2.0);
    harmonic.start(when);
    harmonic.stop(when + 2.0);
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
