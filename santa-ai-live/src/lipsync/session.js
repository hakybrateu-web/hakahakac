// One spoken line, with real lip-sync.
//
// Two paths:
//  * audio   - the server voice (mp3). The samples are decoded and read by the MIT
//              viseme network (or the amplitude spectrum on weak phones) while they
//              play, so the mouth follows the actual sound.
//  * browser - speechSynthesis, which exposes no audio stream. The mouth is driven
//              by a phoneme-timeline built from the text, corrected by the engine's
//              own word-boundary events when it reports them.
import { parseVisemeModel } from '../vendor/viseme/visemeModel.js';
import { VisemeDetector } from '../vendor/viseme/visemeDetector.js';
import { buildSegments, mouthAt } from '../vendor/viseme/coarticulation.js';
import { weightsToMouth, AmplitudeMouth } from './mouth.js';
import { textToVisemes, msForChar } from './textTimeline.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

let modelPromise = null;
export function loadVisemeModel(url = '/assets/models/viseme-model.bin') {
  if (!modelPromise) {
    modelPromise = fetch(url)
      .then((r) => {
        if (!r.ok) throw new Error('viseme model HTTP ' + r.status);
        return r.arrayBuffer();
      })
      .then((buf) => parseVisemeModel(buf))
      .catch((err) => {
        console.warn('[lipsync] viseme model unavailable, using amplitude sync:', err.message);
        modelPromise = null;
        return null;
      });
  }
  return modelPromise;
}

export class AudioSpeech {
  /**
   * @param {{ctx: AudioContext, buffer: AudioBuffer, volume?: number, rate?: number,
   *          model?: object|null, onEnd?: () => void, mood?: string}} opts
   */
  constructor({ ctx, buffer, volume = 1, rate = 1, model = null, onEnd = () => {} }) {
    this.ctx = ctx;
    this.buffer = buffer;
    this.volume = volume;
    this.rate = clamp(rate, 0.6, 1.6);
    this.model = model;
    this.onEnd = onEnd;
    this.finished = false;
    this.analyser = null;
    this.amp = new AmplitudeMouth();
    this.events = [];
    this.segments = [];
    this.dirty = false;
    this.analyzed = 0;
    this.detector = null;
    this.lastMouth = { jawOpen: 0, mouthWide: 0, mouthRound: 0, lipPress: 0, smile: 0.2, brow: 0 };
    this.energy = 0;
  }

  get durationMs() {
    return (this.buffer.duration * 1000) / this.rate;
  }

  start() {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.buffer;
    src.playbackRate.value = this.rate;
    const gain = ctx.createGain();
    gain.gain.value = this.volume;
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    analyser.smoothingTimeConstant = 0.45;
    src.connect(gain).connect(analyser).connect(ctx.destination);
    this.src = src;
    this.analyser = analyser;
    if (this.model) {
      this.detector = new VisemeDetector(this.model, this.buffer.sampleRate, 0, (e) => {
        this.events.push(e);
        this.dirty = true;
      });
    }
    this.startTime = ctx.currentTime + 0.09;
    src.start(this.startTime);
    src.onended = () => this.finish();
    this.watchdog = setTimeout(() => this.finish(), this.durationMs + 2500);
  }

  /** Feed the neural model in small slices so it always runs ahead of the playhead. */
  pump() {
    if (!this.detector) return;
    const data = this.buffer.getChannelData(0);
    const sr = this.buffer.sampleRate;
    const playhead = this.playheadAudioSec();
    const target = Math.min(this.buffer.duration, playhead + 0.7);
    let budget = 6; // slices per frame, keeps a 60 fps frame intact
    while (this.analyzed < target && budget-- > 0) {
      const start = Math.floor(this.analyzed * sr);
      const end = Math.min(data.length, start + Math.ceil(sr * 0.25));
      if (end <= start) break;
      this.detector.push(data.subarray(start, end));
      this.analyzed = end / sr;
    }
    if (this.dirty) {
      this.segments = buildSegments(this.events);
      this.dirty = false;
    }
  }

  playheadAudioSec() {
    if (!this.src) return 0;
    return (this.ctx.currentTime - this.startTime) * this.rate;
  }

  update(dt) {
    if (this.finished) return this.lastMouth;
    this.pump();
    const amp = this.amp.update(this.analyser, dt);
    this.energy = clamp(amp.jawOpen * 1.6, 0, 1);
    let mouth;
    if (this.detector && this.segments.length) {
      const t = this.playheadAudioSec() * 1000;
      const w = mouthAt(this.segments, t);
      mouth = weightsToMouth(w);
      // blend a little amplitude in so consonants and loudness still register
      mouth.jawOpen = clamp(mouth.jawOpen * 0.82 + amp.jawOpen * 0.22, 0, 1);
      mouth.mouthWide = clamp(mouth.mouthWide * 0.8 + amp.mouthWide * 0.2, 0, 1);
      mouth.brow = clamp(mouth.brow + this.energy * 0.25, 0, 1);
    } else {
      mouth = amp;
    }
    this.lastMouth = mouth;
    return mouth;
  }

  finish() {
    if (this.finished) return;
    this.finished = true;
    clearTimeout(this.watchdog);
    try {
      this.src?.stop();
    } catch {
      /* already stopped */
    }
    try {
      this.src?.disconnect();
      this.analyser?.disconnect();
    } catch {
      /* ignore */
    }
    this.onEnd();
  }

  stop() {
    if (this.finished) return;
    this.finished = true;
    clearTimeout(this.watchdog);
    try {
      this.src?.stop();
      this.src?.disconnect();
      this.analyser?.disconnect();
    } catch {
      /* ignore */
    }
  }
}

export class SynthSpeech {
  constructor({ text, voice, lang = '', rate = 1, pitch = 0.85, volume = 1, onEnd = () => {}, onStart = () => {} }) {
    this.text = String(text || '');
    this.voice = voice || null;
    this.lang = lang || '';
    this.rate = clamp(rate, 0.6, 1.6);
    this.pitch = pitch;
    this.volume = volume;
    this.onEnd = onEnd;
    this.onStart = onStart;
    this.timeline = textToVisemes(this.text, { rate: this.rate });
    this.segments = buildSegments(this.timeline.events);
    this.startedAt = 0;
    this.running = false;
    this.finished = false;
    this.drift = 0;
    this.lastMouth = { jawOpen: 0, mouthWide: 0, mouthRound: 0, lipPress: 0, smile: 0.2, brow: 0 };
    this.energy = 0;
  }

  start() {
    const synth = window.speechSynthesis;
    if (!synth) {
      this.finish();
      return;
    }
    this.utterance = new SpeechSynthesisUtterance(this.text);
    if (this.voice) {
      this.utterance.voice = this.voice;
      this.utterance.lang = this.lang || this.voice.lang || 'en-GB';
    } else {
      this.utterance.lang = this.lang || 'en-GB';
    }
    this.utterance.rate = this.rate;
    this.utterance.pitch = this.pitch;
    this.utterance.volume = clamp(this.volume, 0, 1);
    this.utterance.onstart = () => {
      this.running = true;
      this.startedAt = performance.now();
      this.onStart();
    };
    this.utterance.onboundary = (e) => {
      if (e.name && e.name !== 'word') return;
      if (typeof e.charIndex !== 'number') return;
      const expected = msForChar(this.timeline.charMap, e.charIndex);
      const elapsed = performance.now() - this.startedAt;
      this.drift = clamp(expected - elapsed, -400, 400);
    };
    this.utterance.onend = () => this.finish();
    this.utterance.onerror = (e) => {
      if (e.error !== 'interrupted' && e.error !== 'canceled') {
        this.error = e.error || 'speech-error';
        console.warn('[voice] speechSynthesis error', this.error);
      }
      this.finish();
    };
    // Some Android builds ignore utterances queued immediately after cancel(),
    // and a paused engine drops them silently - hence cancel + resume + speak.
    try {
      synth.cancel();
      synth.resume();
    } catch {
      /* ignore */
    }
    try {
      synth.speak(this.utterance);
    } catch (err) {
      this.error = String((err && err.message) || err);
      console.warn('[voice] speechSynthesis refused the utterance', this.error);
      this.finish();
      return;
    }
    // Some Android builds never fire onstart. Wait a moment (the engine may just
    // be slow), then decide: if speechSynthesis says it is speaking, drive the
    // mouth from the clock; if it is silent, end the line instead of letting
    // Santa mime at a mute phone for eight seconds.
    this.watchdog = setTimeout(() => {
      if (this.running || this.finished) return;
      const engine = window.speechSynthesis;
      if (engine && engine.speaking) {
        this.startedAt = performance.now();
        this.running = true;
        this.onStart();
        return;
      }
      this.error = this.error || 'device-voice-did-not-start';
      this.finish();
    }, 1500);
    this.hardStop = setTimeout(() => this.finish(), this.timeline.durationMs + 8000);
  }

  playheadMs() {
    if (!this.running) return 0;
    return performance.now() - this.startedAt + this.drift;
  }

  update() {
    if (this.finished) return this.lastMouth;
    const t = this.playheadMs();
    const w = mouthAt(this.segments, t);
    const mouth = weightsToMouth(w);
    this.energy = clamp(mouth.jawOpen * 1.5, 0, 1);
    this.lastMouth = mouth;
    if (t > this.timeline.durationMs + 600) this.finish();
    return mouth;
  }

  finish() {
    if (this.finished) return;
    this.finished = true;
    clearTimeout(this.watchdog);
    clearTimeout(this.hardStop);
    try {
      if (this.utterance) window.speechSynthesis.cancel();
    } catch {
      /* ignore */
    }
    this.onEnd();
  }

  stop() {
    if (this.finished) return;
    this.finished = true;
    clearTimeout(this.watchdog);
    clearTimeout(this.hardStop);
    try {
      window.speechSynthesis.cancel();
    } catch {
      /* ignore */
    }
  }
}
