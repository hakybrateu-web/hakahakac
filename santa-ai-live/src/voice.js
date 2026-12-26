// Santa's voice in the browser.
//
// 1. If the server synthesized a line (free Edge voice), its mp3 is decoded and
//    played through WebAudio - which also feeds the lip-sync.
// 2. Otherwise the browser's own speechSynthesis speaks it (free, offline capable,
//    always available on Android Chrome).
// 3. Voice off: captions only, no audio, mouth stays still.
import { AudioSpeech, SynthSpeech, loadVisemeModel } from './lipsync/session.js';
import { AmplitudeMouth } from './lipsync/mouth.js';

const PREFERRED = [
  /google uk english male/i,
  /en-gb.*male/i,
  /ryan/i,
  /george/i,
  /daniel/i,
  /arthur/i,
  /brian/i,
  /male/i,
];

export class VoicePlayer {
  constructor({ onStart, onEnd, onCaption, getSettings } = {}) {
    this.onStart = onStart || (() => {});
    this.onEnd = onEnd || (() => {});
    this.onCaption = onCaption || (() => {});
    this.getSettings = getSettings || (() => ({}));
    this.ctx = null;
    this.queue = [];
    this.current = null;
    this.model = null;
    this.modelState = 'idle';
    this.voices = [];
    this.voiceName = '';
    this.mode = 'amplitude';
    this.mouth = { jawOpen: 0, mouthWide: 0, mouthRound: 0, lipPress: 0, smile: 0.2, brow: 0 };
    this.lastResult = null;
    this.busy = false;
    this.spokenWith = null;
    this.engineLog = [];
    this.neuralWanted = false;
  }

  get supported() {
    return typeof window !== 'undefined' && (!!window.speechSynthesis || !!this.ctx);
  }

  async unlock() {
    // Must be called from a user gesture on Android.
    if (!this.ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) this.ctx = new Ctx({ latencyHint: 'interactive' });
    }
    if (this.ctx?.state === 'suspended') await this.ctx.resume().catch(() => {});
    this.loadVoices();
    return !!this.ctx;
  }

  loadVoices() {
    if (!window.speechSynthesis) return [];
    this.voices = window.speechSynthesis.getVoices() || [];
    if (!this.voices.length) {
      window.speechSynthesis.addEventListener(
        'voiceschanged',
        () => {
          this.voices = window.speechSynthesis.getVoices() || [];
        },
        { once: true },
      );
    }
    return this.voices;
  }

  scoreVoice(v, lang = 'en') {
    let score = 0;
    const want = String(lang || 'en').slice(0, 2).toLowerCase();
    // A Serbian line must go to a Serbian voice (RHVoice on Android, or any
    // installed sr voice); English scoring would pick an English voice and read
    // Serbian text with English phonemes.
    if (new RegExp('^' + want + '[-_]', 'i').test(v.lang || '')) score += 20;
    if (want !== 'en') return score + (v.localService ? 1 : 0);
    if (/^en[-_]/i.test(v.lang)) score += 4;
    if (/^en[-_]GB/i.test(v.lang)) score += 6;
    if (/^en[-_]US/i.test(v.lang)) score += 2;
    PREFERRED.forEach((re, i) => {
      if (re.test(v.name)) score += 12 - i;
    });
    if (v.localService) score += 1;
    if (/female|samantha|zira|karen|moira|tessa|victoria/i.test(v.name)) score -= 6;
    return score;
  }

  pickVoice(lang = 'en') {
    if (!this.voices.length) this.loadVoices();
    // A hand-picked voice is an English-language choice; a Serbian line must not
    // be read by it.
    if (this.voiceName && lang === 'en') {
      const found = this.voices.find((v) => v.name === this.voiceName);
      if (found) return found;
    }
    const want = String(lang || 'en').slice(0, 2).toLowerCase();
    const matching = this.voices.filter((v) => new RegExp('^' + want + '[-_]', 'i').test(v.lang || ''));
    const english = this.voices.filter((v) => /^en/i.test(v.lang));
    const pool = matching.length ? matching : english.length ? english : this.voices;
    if (!pool.length) return null;
    return [...pool].sort((a, b) => this.scoreVoice(b, lang) - this.scoreVoice(a, lang))[0];
  }

  setVoice(name) {
    this.voiceName = name || '';
    if (this.current instanceof SynthSpeech) this.current.voice = this.pickVoice();
  }

  async enableNeural(modelUrl) {
    if (this.modelState === 'loading' || this.modelState === 'ready') return this.model;
    this.modelState = 'loading';
    this.model = await loadVisemeModel(modelUrl);
    this.modelState = this.model ? 'ready' : 'failed';
    this.mode = this.model ? 'neural' : 'amplitude';
    return this.model;
  }

  /** Queue a speak message from the server. */
  async speak(msg) {
    if (!msg || !msg.text) return;
    // A new urgent line should not wait behind long chatter: the server already
    // decides priority, so we keep the client queue very short.
    if (this.queue.length >= 3) this.queue.splice(2);
    this.queue.push(msg);
    if (!this.busy) this.next();
  }

  /** Captions-only line (used when the operator turns Santa's voice off). */
  speakCaptionsOnly(msg) {
    if (!msg || !msg.text) return;
    this.queue.push({ ...msg, audioUrl: null, forceSilent: true });
    if (!this.busy) this.next();
  }

  next() {
    const msg = this.queue.shift();
    if (!msg) {
      this.busy = false;
      return;
    }
    this.busy = true;
    this.currentMsg = msg;
    this.onStart(msg);
    this.onCaption(msg.text);
    const settings = this.getSettings();
    const useAudio = !msg.forceSilent && settings.voiceEnabled !== false && msg.audioUrl && settings.ttsEngine !== 'browser' && this.ctx;
    if (useAudio) {
      this.playAudio(msg).catch(async (err) => {
        this.lastError = String((err && err.message) || err).slice(0, 160);
        console.warn('[voice] WebAudio playback failed, trying the media element', err);
        // Android Chrome occasionally refuses decodeAudioData on a valid MP3;
        // an <audio> element with a media-element source plays the same file and
        // still feeds the mouth through an analyser.
        try {
          await this.playElement(msg);
        } catch (err2) {
          this.lastError = String((err2 && err2.message) || err2).slice(0, 160);
          console.warn('[voice] media element failed too, using the device voice', err2);
          this.playSynth(msg);
        }
      });
    } else if (!msg.forceSilent && settings.voiceEnabled !== false && window.speechSynthesis && settings.ttsEngine !== 'off') {
      this.playSynth(msg);
    } else {
      this.playSilent(msg);
    }
  }

  async playAudio(msg) {
    const ctx = this.ctx;
    // Two addresses for the same MP3: some hosted proxies answer 403 to a .mp3
    // path even when the app serves it, so try the suffix-free alias too.
    const urls = [msg.audioUrl, msg.audioAlt].filter(Boolean);
    if (!urls.length) throw new Error('no audio url');
    let lastError = null;
    let audio = null;
    for (const url of urls) {
      try {
        const res = await fetch(url, { cache: 'force-cache' });
        if (!res.ok) throw new Error(`audio HTTP ${res.status} for ${url}`);
        const buf = await res.arrayBuffer();
        audio = await ctx.decodeAudioData(buf.slice(0));
        this.lastAudioUrl = url;
        break;
      } catch (err) {
        lastError = err;
        console.warn('[voice] audio source failed', url, err.message);
      }
    }
    if (!audio) throw lastError || new Error('audio unavailable');
    if (this.currentMsg !== msg) return;
    if (this.getSettings().lipSync !== false && this.neuralWanted) await this.enableNeural();
    const settings = this.getSettings();
    const speech = new AudioSpeech({
      ctx,
      buffer: audio,
      volume: settings.volume ?? 0.9,
      rate: settings.rate || 1,
      model: this.mode === 'neural' ? this.model : null,
      onEnd: () => this.finish(msg, 'audio'),
    });
    this.current = speech;
    this.spokenWith = 'server-voice';
    speech.start();
    this.engineLog.push({ at: Date.now(), engine: 'server-voice', chars: msg.text.length });
  }

  async playElement(msg) {
    const ctx = this.ctx;
    const URLS = [this.lastAudioUrl, msg.audioUrl, msg.audioAlt].filter(Boolean);
    if (!ctx || !URLS.length) throw new Error('no audio context');
    const settings = this.getSettings();
    const el = document.createElement('audio');
    el.preload = 'auto';
    el.crossOrigin = 'anonymous';
    el.src = URLS[0];
    el.volume = Math.max(0, Math.min(1, settings.volume ?? 0.9));
    el.playbackRate = Math.max(0.6, Math.min(1.6, settings.rate || 1));
    const src = ctx.createMediaElementSource(el);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    analyser.smoothingTimeConstant = 0.45;
    src.connect(analyser).connect(ctx.destination);
    const amp = new AmplitudeMouth();
    const self = this;
    const speech = {
      el,
      update(dt) {
        const mouth = amp.update(analyser, dt);
        return { ...mouth, smile: 0.2, brow: 0 };
      },
      get energy() {
        const rms = Number(amp.rms);
        return Number.isFinite(rms) ? Math.min(1, Math.max(0, rms * 3)) : 0;
      },
      stop() {
        try {
          el.pause();
        } catch {
          /* ignore */
        }
      },
    };
    this.current = speech;
    this.spokenWith = 'server-voice';
    el.addEventListener('ended', () => self.finish(msg, 'audio-element'), { once: true });
    el.addEventListener(
      'error',
      () => {
        self.lastError = 'the audio element could not load the line';
        self.finish(msg, 'failed');
      },
      { once: true },
    );
    await el.play();
    this.engineLog.push({ at: Date.now(), engine: 'server-voice-element', chars: msg.text.length });
  }

  playSynth(msg) {
    const settings = this.getSettings();
    const lang = msg.lang === 'sr' ? 'sr' : 'en';
    const picked = this.pickVoice(lang);
    // If no Serbian voice is installed (stock desktop Chrome, most iPhones),
    // leave the choice to the browser by lang instead of forcing an English
    // voice onto Serbian text.
    const matching = picked && new RegExp('^' + lang + '[-_]', 'i').test(picked.lang || '');
    const voice = lang === 'en' || matching ? picked : null;
    const speech = new SynthSpeech({
      text: msg.text,
      voice,
      lang: lang === 'sr' ? 'sr-RS' : 'en-GB',
      rate: (settings.rate || 1) * 0.98,
      pitch: (settings.pitch ?? 0.82) + (settings.voicePitch || 0),
      volume: settings.volume ?? 0.9,
      onEnd: () => this.finish(msg, 'browser'),
    });
    this.current = speech;
    this.spokenWith = voice ? `device:${voice.name}` : 'device';
    speech.start();
    this.engineLog.push({ at: Date.now(), engine: 'device-voice', chars: msg.text.length, voice: voice?.name || null });
    if (this.engineLog.length > 40) this.engineLog.shift();
  }

  playSilent(msg) {
    // Captions only. Time the line by its length so the queue still advances.
    const ms = Math.min(20000, 900 + msg.text.split(/\s+/).length * 380);
    this.current = null;
    this.spokenWith = 'silent';
    this.silentUntil = performance.now() + ms;
    this.silentMsg = msg;
  }

  finish(msg, engine) {
    if (this.currentMsg !== msg) return;
    this.current = null;
    this.lastResult = { id: msg.id, engine, at: Date.now() };
    this.onEnd(msg, engine);
    this.busy = false;
    setTimeout(() => this.next(), 120);
  }

  update(dt) {
    const now = performance.now();
    if (this.current && this.current.error) this.lastError = this.current.error;
    if (this.silentMsg && this.currentMsg === this.silentMsg) {
      if (now >= this.silentUntil) {
        const msg = this.silentMsg;
        this.silentMsg = null;
        this.finish(msg, 'silent');
      } else {
        this.mouth = { jawOpen: 0, mouthWide: 0, mouthRound: 0, lipPress: 0, smile: 0.25, brow: 0 };
        this.energy = 0;
        return this.mouth;
      }
    }
    if (this.current) {
      this.mouth = this.current.update(dt);
      this.energy = this.current.energy || 0;
      return this.mouth;
    }
    this.energy = 0;
    return { jawOpen: 0, mouthWide: 0, mouthRound: 0, lipPress: 0, smile: 0.2, brow: 0 };
  }

  get speaking() {
    return !!this.current || !!this.silentMsg;
  }

  cancelAll({ notifyServer = true } = {}) {
    const msg = this.currentMsg;
    this.queue.length = 0;
    this.current?.stop?.();
    if (window.speechSynthesis) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        /* ignore */
      }
    }
    this.current = null;
    this.silentMsg = null;
    this.busy = false;
    this.currentMsg = null;
    if (notifyServer && msg) this.onEnd(msg, 'cancelled');
    return msg;
  }

  status() {
    return {
      audioContext: !!this.ctx && this.ctx.state,
      voices: this.voices.length,
      voice: this.pickVoice()?.name || null,
      lipSyncMode: this.mode,
      model: this.modelState,
      engine: this.spokenWith,
      lastError: this.lastError || null,
      last: this.lastResult,
      recent: this.engineLog.slice(-5),
    };
  }
}
