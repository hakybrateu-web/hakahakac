// Configuration. Everything has a sane default so the project runs with no .env at all.
// .env is parsed by hand (no dotenv dependency); real environment variables win.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function parseEnvFile(file) {
  const out = {};
  if (!fs.existsSync(file)) return out;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/.exec(line);
    if (!m) continue;
    let v = m[2];
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    out[m[1]] = v.replace(/\\n/g, '\n');
  }
  return out;
}

const fileEnv = { ...parseEnvFile(path.join(ROOT, '.env.local')), ...parseEnvFile(path.join(ROOT, '.env')) };
const env = { ...fileEnv, ...process.env };

const num = (v, d) => (v === undefined || v === '' || Number.isNaN(Number(v)) ? d : Number(v));
const bool = (v, d) => (v === undefined || v === '' ? d : /^(1|true|yes|on)$/i.test(String(v)));

const DATA_DIR = path.resolve(ROOT, env.DATA_DIR || 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

/** Optional admin password. Empty by default on purpose: a single-operator
 *  stream should not need a password to type a TikTok username. Set ADMIN_TOKEN
 *  to lock the operator panel and every admin action behind it. */
function adminToken() {
  return (env.ADMIN_TOKEN || '').trim();
}


// Hosted providers all speak the OpenAI chat-completions dialect, so one client
// serves a local model and a free hosted tier. Defaults can be overridden with
// LLM_URL / LLM_MODEL; nothing here ships a key or a paid subscription.
const LLM_PROVIDERS = {
  ollama: { url: 'http://127.0.0.1:11434/v1/chat/completions', model: 'llama3.2:3b' },
  groq: { url: 'https://api.groq.com/openai/v1/chat/completions', model: 'llama-3.3-70b-versatile' },
  openrouter: { url: 'https://openrouter.ai/api/v1/chat/completions', model: 'meta-llama/llama-3.3-70b-instruct:free' },
  google: { url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', model: 'gemini-2.0-flash' },
  custom: { url: '', model: '' },
};

function llmConfig(env) {
  const provider = String(env.LLM_PROVIDER || (env.LLM_API_KEY ? 'groq' : 'ollama')).toLowerCase();
  const preset = LLM_PROVIDERS[provider] || {};
  const apiKey = env.LLM_API_KEY || '';
  return {
    // A hosted provider is useless without its key, so a key alone is enough to
    // turn the brain on; the local model still needs LLM_ENABLED=1.
    enabled: bool(env.LLM_ENABLED, provider !== 'ollama' && !!apiKey),
    provider,
    url: env.LLM_URL || preset.url || '',
    model: env.LLM_MODEL || preset.model || 'llama3.2:3b',
    apiKey,
    timeoutMs: num(env.LLM_TIMEOUT_MS, 8000),
  };
}

export const config = {
  root: ROOT,
  host: env.HOST || '0.0.0.0',
  port: num(env.PORT, 3000),
  nodeEnv: env.NODE_ENV || 'development',
  dataDir: DATA_DIR,
  publicDir: path.join(ROOT, 'dist'),
  adminToken: adminToken(),
  // Live show behaviour
  maxLineChars: num(env.MAX_LINE_CHARS, 230),
  replyCooldownMs: num(env.REPLY_COOLDOWN_MS, 1400),
  chatReplyCooldownMs: num(env.CHAT_REPLY_COOLDOWN_MS, 6500),
  // Comments are collected and presented to Santa like a host reading chat: one
  // reply at a time, quickly when the room is quiet, with a small gap when it is
  // busy, and never a queue of overlapping answers.
  commentGapMs: num(env.COMMENT_GAP_MS || env.COMMENT_WINDOW_MS, 1500),
  commentBatchMs: num(env.COMMENT_BATCH_MS, 350),
  commentStaleMs: num(env.COMMENT_STALE_MS, 45000),
  commentBufferMax: num(env.COMMENT_BUFFER_MAX, 60),
  perViewerChatCooldownMs: num(env.PER_VIEWER_CHAT_COOLDOWN_MS, 22000),
  // Santa only reacts: comments, likes and gifts. Unprompted lines are off by
  // default so he never looks like a greeting machine; both can be re-enabled
  // here, in .env, or live from the operator panel.
  maxQueue: num(env.MAX_QUEUE, 12),
  // Text to speech (server side is optional - the browser voice always works)
  tts: {
    engine: (env.TTS_ENGINE || 'auto').toLowerCase(), // auto | edge | browser | off
    voice: env.TTS_VOICE || 'en-GB-RyanNeural',
    // Serbian comments are answered in Serbian with the Serbian neural voice.
    // Any Edge/Azure voice name works; this one is the male Serbian voice.
    voiceSr: env.TTS_VOICE_SR || 'sr-RS-NicholasNeural',
    rate: env.TTS_RATE || '-8%',
    pitch: env.TTS_PITCH || '-12Hz',
    volume: env.TTS_VOLUME || '+0%',
    cacheDir: path.join(DATA_DIR, 'tts-cache'),
    timeoutMs: num(env.TTS_TIMEOUT_MS, 12000),
    concurrency: num(env.TTS_CONCURRENCY, 1),
    // After this many protocol failures in a row the Edge service is paused
    // and the browser voice is used (it is honest about what it can do).
    pauseAfterFailures: num(env.TTS_PAUSE_AFTER_FAILURES, 2),
    pauseMs: num(env.TTS_PAUSE_MS, 120000),
  },
  // Optional LLM: the real conversation layer. Any OpenAI-compatible endpoint
  // works - a local Ollama, or a hosted free tier (Groq, OpenRouter, Google AI
  // Studio) with the operator's own key. Off by default, and the curated reply
  // library answers whenever the model is slow, down or out of character.
  llm: llmConfig(env),
  // TikTok
  tiktok: {
    username: env.TIKTOK_USERNAME || '',
    autoConnect: bool(env.TIKTOK_AUTO_CONNECT, false),
    // Reconnect the last LIVE after a restart or deploy, so chat does not end
    // silently while the stream is still running. TIKTOK_RESUME=0 disables it.
    resume: bool(env.TIKTOK_RESUME, true),
    // tiktok-live-connector options that help on restricted networks
    sessionId: env.TIKTOK_SESSION_ID || '',
    ttTargetIdc: env.TIKTOK_TT_TARGET_IDC || '',
    // Optional key for the connector's signing provider. Empty = bundled path.
    signApiKey: env.TIKTOK_SIGN_API_KEY || '',
    // Reconnect backoff (ms)
    retryMs: num(env.TIKTOK_RETRY_MS, 8000),
  },
  // Development helpers. Simulated events are disabled unless explicitly enabled,
  // and the UI always labels them "TEST".
  allowSimulation: bool(env.ALLOW_SIMULATION, false),
  // Batching / pacing. Exposed so the unit tests can run the same logic quickly.
  timings: {
    giftFlushMs: num(env.GIFT_FLUSH_MS, 900),
    streakFlushMs: num(env.STREAK_FLUSH_MS, 1600),
    joinBatchMs: num(env.JOIN_BATCH_MS, 1900),
    likeBatchMs: num(env.LIKE_BATCH_MS, 2500),
    tickMs: num(env.TICK_MS, 700),
    speechTailMs: num(env.SPEECH_TAIL_MS, 260),
  },
  logLevel: env.LOG_LEVEL || 'info',
  maxViewerMemory: num(env.MAX_VIEWER_MEMORY, 40),
  sessionTtlMs: num(env.SESSION_TTL_MS, 6 * 60 * 60 * 1000),
};

export const VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
