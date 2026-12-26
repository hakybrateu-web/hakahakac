// Server-side voice: Microsoft Edge's free read-aloud service (msedge-tts, MIT).
// No API key, no account, no credits. It is an unofficial endpoint, so this module
// treats it as best-effort: timeouts, a circuit breaker, a disk cache, and honest
// status reporting. When it is unavailable the browser's own speechSynthesis is
// used instead (the stage always has a working voice).
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { logger } from './log.js';

let MsEdgeTTS = null;
let OUTPUT_FORMAT = null;
let importError = null;
try {
  const mod = await import('msedge-tts');
  MsEdgeTTS = mod.MsEdgeTTS;
  OUTPUT_FORMAT = mod.OUTPUT_FORMAT;
} catch (err) {
  importError = String(err && err.message);
  logger.warn('tts', 'msedge-tts is not installed: the browser voice will be used', { error: importError });
}

const TICKS_PER_MS = 10000; // Edge metadata offsets are in 100 ns ticks

export function createTts({ config } = {}) {
  const cfg = config.tts;
  fs.mkdirSync(cfg.cacheDir, { recursive: true });
  const memory = new Map(); // hash -> {file, estimateMs, words}
  let failures = 0;
  let pausedUntil = 0;
  let lastError = null;
  let lastOkAt = null;
  let inflight = 0;
  const waiting = [];

  function engineAvailable() {
    return cfg.engine !== 'off' && cfg.engine !== 'browser' && !!MsEdgeTTS && Date.now() > pausedUntil;
  }

  /**
   * Voice for a language. Serbian has its own neural voice; anything else uses
   * the configured Santa voice. Kept pure and exported for tests.
   */
  function voiceForLang(lang, cfgIn = cfg) {
    if (lang === 'sr') return cfgIn.voiceSr || 'sr-RS-NicholasNeural';
    return cfgIn.voice;
  }

  function hashFor(text, voice, rate) {
    return crypto.createHash('sha1').update(`${voice}|${rate}|${text}`).digest('hex').slice(0, 20);
  }

  function audioUrl(hash) {
    return `/tts/${hash}.mp3`;
  }

  function readCached(hash) {
    if (memory.has(hash)) return memory.get(hash);
    const file = path.join(cfg.cacheDir, hash + '.mp3');
    const metaFile = path.join(cfg.cacheDir, hash + '.json');
    if (!fs.existsSync(file) || fs.statSync(file).size < 500) return null;
    let meta = {};
    try {
      meta = JSON.parse(fs.readFileSync(metaFile, 'utf8'));
    } catch {
      /* metadata is optional */
    }
    const entry = { file, url: audioUrl(hash), estimateMs: meta.estimateMs || 4000, words: meta.words || [] };
    memory.set(hash, entry);
    return entry;
  }

  function parseMetadata(raw) {
    const words = [];
    let last = 0;
    const re = /"Type"\s*:\s*"WordBoundary"[\s\S]{0,400}?"Offset"\s*:\s*(\d+)\s*,\s*"Duration"\s*:\s*(\d+)[\s\S]{0,200}?"text"\s*:\s*"((?:[^"\\]|\\.)*)"/g;
    let m;
    while ((m = re.exec(raw))) {
      const offset = Number(m[1]) / TICKS_PER_MS;
      const duration = Number(m[2]) / TICKS_PER_MS;
      words.push({ t: Math.round(offset), d: Math.round(duration), w: JSON.parse(`"${m[3]}"`) });
      last = Math.max(last, offset + duration);
    }
    return { words, durationMs: last };
  }

  async function synthesizeRaw(text, { voice = cfg.voice, rate = cfg.rate } = {}) {
    const tts = new MsEdgeTTS();
    await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3, {
      wordBoundaryEnabled: true,
      sentenceBoundaryEnabled: false,
    });
    const { audioStream, metadataStream } = tts.toStream(text, { rate, pitch: cfg.pitch, volume: cfg.volume });
    const chunks = [];
    let meta = '';
    metadataStream?.on('data', (d) => {
      if (meta.length < 200000) meta += d.toString();
    });
    const done = new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        try {
          tts.close();
        } catch {
          /* ignore */
        }
        reject(new Error('tts timeout'));
      }, cfg.timeoutMs);
      audioStream.on('data', (c) => chunks.push(c));
      audioStream.on('end', () => {
        clearTimeout(timer);
        try {
          tts.close();
        } catch {
          /* ignore */
        }
        resolve(Buffer.concat(chunks));
      });
      audioStream.on('error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
    });
    const audio = await done;
    if (!audio || audio.length < 500) throw new Error('empty audio');
    return { audio, meta: parseMetadata(meta) };
  }

  function noteFailure(err) {
    failures++;
    lastError = String((err && err.message) || err).slice(0, 300);
    logger.warn('tts', 'Edge TTS failed', { error: String(err && err.message), failures });
    if (failures >= cfg.pauseAfterFailures) {
      pausedUntil = Date.now() + cfg.pauseMs;
      logger.warn('tts', 'pausing Edge TTS, the browser voice takes over', { pauseMs: cfg.pauseMs });
    }
  }

  async function runLimited(fn) {
    if (inflight >= cfg.concurrency) {
      await new Promise((resolve) => waiting.push(resolve));
    }
    inflight++;
    try {
      return await fn();
    } finally {
      inflight--;
      const next = waiting.shift();
      if (next) next();
    }
  }

  /** Returns {url, estimateMs, words} or null when no server voice is available. */
  async function synthesize(text, opts = {}) {
    const lang = opts.lang || 'en';
    const voice = opts.voice || voiceForLang(lang);
    const rate = opts.rate || cfg.rate;
    const hash = hashFor(text, voice, rate);
    const cached = readCached(hash);
    if (cached) return cached;
    if (!engineAvailable()) return null;

    return runLimited(async () => {
      const again = readCached(hash);
      if (again) return again;
      try {
        const { audio, meta } = await synthesizeRaw(text, { voice, rate });
        const file = path.join(cfg.cacheDir, hash + '.mp3');
        const estimateMs = meta.durationMs > 300 ? Math.round(meta.durationMs + 250) : Math.round(650 + text.split(/\s+/).length * 380);
        await fsp.writeFile(file, audio);
        await fsp.writeFile(path.join(cfg.cacheDir, hash + '.json'), JSON.stringify({ estimateMs, words: meta.words, voice, rate, text }));
        const entry = { file, url: audioUrl(hash), estimateMs, words: meta.words };
        memory.set(hash, entry);
        failures = 0;
        lastOkAt = Date.now();
        logger.info('tts', 'voice line synthesized', { chars: text.length, ms: estimateMs });
        return entry;
      } catch (err) {
        // A missing secondary voice (e.g. Serbian) must not stop English speech:
        // report it, return null, and let the stage use its own voice for that
        // language (on Android that is RHVoice if it is installed).
        if (lang !== 'en') {
          lastError = String((err && err.message) || err).slice(0, 300);
          logger.warn('tts', `no ${lang} server voice, the device voice will speak this line`, {
            voice,
            error: lastError,
          });
          return null;
        }
        noteFailure(err);
        return null;
      }
    });
  }

  function status() {
    const engine = engineAvailable() ? 'edge' : 'browser';
    return {
      engine,
      ready: !!MsEdgeTTS,
      configured: cfg.engine,
      voice: cfg.voice,
      voices: { en: cfg.voice, sr: voiceForLang('sr') },
      failures,
      pausedUntil: pausedUntil || null,
      cacheDir: cfg.cacheDir,
      paused: Date.now() < pausedUntil,
      lastError,
      lastOkAt,
      error: importError,
    };
  }

  return { synthesize, status, engineAvailable, voiceForLang };
}
