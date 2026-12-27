// Stage entry point: builds the 3D workshop, connects to the show server and
// plays Santa's voice with lip-sync.
import './styles.css';
import { stepRenderScale } from './perf.js';
import '@fontsource/cinzel/700.css';
import '@fontsource/nunito/400.css';
import '@fontsource/nunito/700.css';
import '@fontsource/nunito/800.css';
import { createStage } from './scene.js';
import { createUi } from './ui.js';
import { createSocket } from './net.js';
import { VoicePlayer } from './voice.js';
import { WorkshopMusic } from './music.js';
import { sanitizeMouth } from './lipsync/mouth.js';

const STORAGE = 'santa-ai-live:settings:v1';

function loadLocal() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE) || '{}');
  } catch {
    return {};
  }
}
function saveLocal(patch) {
  try {
    localStorage.setItem(STORAGE, JSON.stringify({ ...loadLocal(), ...patch }));
  } catch {
    /* private mode */
  }
}

const local = loadLocal();
const settings = {
  volume: local.volume ?? 0.9,
  rate: local.rate ?? 1,
  voiceEnabled: true,
  ttsEngine: 'auto',
  lipSync: local.lipSync ?? true,
  quality: local.quality ?? 'auto',
  subtitles: local.subtitles !== false,
  voiceName: local.voiceName || '',
};
const server = { state: null, settings: null };
const music = new WorkshopMusic();
let lastLikeCue = 0;
let warnedSilent = false;
let speakingSince = 0;
let renderErrors = 0;
let renderScale = 1;
let slowWindows = 0;
let fastWindows = 0;
const ui = createUi({
  onMute: (muted) => {
    settings.volume = muted ? 0 : local.volume ?? 0.9;
    music.setMuted(muted);
    if (!muted) music.chime();
  },
  onTiktokConnect: (username) => {
    manualDisconnect = false;
    rememberTiktokUser(username);
    socket.send({ t: 'connect', username });
  },
  onTiktokDisconnect: () => {
    manualDisconnect = true;
    socket.send({ t: 'disconnect' });
  },
  onJoin: () => music.sfx('join'),
  onGift: () => music.sfx('gift'),
  onLike: () => {
    const now = performance.now();
    if (now - lastLikeCue < 450) return;
    lastLikeCue = now;
    music.sfx('like');
  },
  // TEST must prove the real path: ask the server for a genuine Santa line and
  // play that, instead of relying on the phone's speech engine (which can be
  // absent - and used to leave Santa miming at a silent device).
  onSoundTest: async () => {
    voice.unlock().catch(() => {});
    try {
      await music.start();
      music.setVolume(settings.volume * 0.6);
      music.chime();
    } catch {
      /* no chime, the line below is the real test */
    }
    ui.toast('Testing Santa\'s voice…', 2400);
    try {
      const res = await fetch('/api/voice-test', { cache: 'no-store' });
      const data = await res.json();
      if (data.voice && data.url) {
        voice.speak({
          id: -2,
          text: 'Ho ho ho! Testing, one, two, three.',
          audioUrl: data.url,
          audioAlt: data.altUrl,
          estimatedMs: data.estimateMs || 2600,
        });
        return;
      }
    } catch (err) {
      console.warn('[stage] voice test request failed', err);
    }
    // No server voice on this host: fall back to the device voice, and say so.
    voice.speak({ id: -1, text: 'Ho ho ho! Testing, one, two, three.', audioUrl: null, estimatedMs: 2800 });
    ui.toast('No server voice here — trying the device voice.', 3200);
  },
});

const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
const cores = navigator.hardwareConcurrency || 4;
const memory = navigator.deviceMemory || 4;
function pickQuality() {
  if (settings.quality !== 'auto') return settings.quality;
  if (cores <= 4 || memory <= 2) return 'low';
  if (cores <= 6) return isMobile ? 'medium' : 'high';
  return isMobile ? 'medium' : 'high';
}

let quality = pickQuality();
let stage = null;
let animator = null;
let started = false;
const gestureQueue = [];
let mood = 'warm';
let moodUntil = 0;
const acked = new Set();
const ackTimers = new Map();

// ---------------------------------------------------------------- 3D stage
// three.js r188 draws with WebGL 2 only, so report the real capability instead
// of blaming "WebGL" in general when the context cannot be created.
function webglSupport() {
  try {
    const probe = document.createElement('canvas');
    if (probe.getContext('webgl2')) return 'webgl2';
    if (probe.getContext('webgl') || probe.getContext('experimental-webgl')) return 'webgl1';
  } catch {
    /* blocked by the browser */
  }
  return 'none';
}

try {
  stage = createStage(document.getElementById('stage'), {
    quality,
    reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  });
  animator = stage.animator;
} catch (err) {
  console.error(err);
  const support = webglSupport();
  const detail = err && err.message ? ` (${String(err.message).slice(0, 120)})` : '';
  ui.showFatal(
    support === 'none'
      ? 'This browser reports no WebGL at all. Open the page in Chrome or Firefox, then reload.'
      : support === 'webgl1'
        ? 'This browser only offers WebGL 1, and the stage needs WebGL 2. Update the browser or try Chrome.'
        : `The graphics context was created but the scene failed to build${detail}. Reload to try again.`,
  );
}

document.getElementById('fatalRetry')?.addEventListener('click', () => window.location.reload());

document.getElementById('stage')?.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  ui.showFatal('The graphics context was lost. Reload the page to bring Santa back.');
});

// ---------------------------------------------------------------- voice
const voice = new VoicePlayer({
  getSettings: () => ({ ...settings, volume: settings.volume * (ui.muted ? 0 : 1) }),
  onCaption: (text) => {
    if (settings.subtitles === false) return;
    const msg = voice.currentMsg;
    const duration = Math.max(2600, (msg?.estimatedMs || 4000) + 600);
    ui.showCaption(text, { durationMs: duration });
  },
  onEnd: (msg, engine) => {
    if (!msg) return;
    const key = 'ack:' + msg.id;
    if (acked.has(key)) return;
    acked.add(key);
    if (Number(msg.id) > 0) socket?.send({ t: engine === 'cancelled' ? 'speech-failed' : 'speech-end', id: msg.id });
    clearTimeout(ackTimers.get(key));
    ackTimers.delete(key);
    setTimeout(() => acked.delete(key), 8000);
    if (engine) ui.setTicker(`Santa spoke with the ${engine === 'audio' || engine === 'server-voice' || engine === 'audio-element' ? 'workshop voice' : engine === 'browser' ? 'device voice' : 'captions'}.`);
    if (engine === 'silent' && !warnedSilent) {
      warnedSilent = true;
      ui.toast('Santa has no voice on this device — showing captions. Tap TEST to check the speaker.', 5200);
    }
  },
});

voice.enableNeural().catch(() => {}); // warm the 1 MB model while the splash is up

// The operator connects from this phone, so the phone remembers which LIVE it
// was. If the server restarts (deploy, crash) its connection is gone; this makes
// the stage reconnect by itself instead of leaving chat silent until someone
// notices. It is only ever a retry of a username the operator already typed.
const TIKTOK_USER_KEY = 'santa.tiktokUser';
let manualDisconnect = false;
let autoConnectTried = false;

function rememberTiktokUser(username) {
  const name = String(username || '').trim().replace(/^@+/, '');
  if (!/^[A-Za-z0-9._]{1,40}$/.test(name)) return;
  try {
    localStorage.setItem(TIKTOK_USER_KEY, name);
  } catch {
    /* private mode: no memory, no problem */
  }
}

function savedTiktokUser() {
  try {
    return localStorage.getItem(TIKTOK_USER_KEY) || '';
  } catch {
    return '';
  }
}

// ---------------------------------------------------------------- socket
const socket = createSocket({
  onOpen: () => {
    socket.send({ t: 'hello', role: 'stage' });
    ui.setStatus('connecting', 'Syncing with the workshop…');
  },
  onMessage: (msg) => handleMessage(msg),
  onStatus: (state) => {
    if (state === 'retrying') ui.setStatus('connecting', 'Reconnecting to the workshop…');
  },
});
socket.connect();

function handleMessage(msg) {
  switch (msg.t) {
    case 'hello':
      if (msg.data?.state) applyState(msg.data.state);
      break;
    case 'state':
      applyState(msg.data);
      break;
    case 'speak':
      onSpeak(msg.data);
      break;
    case 'speech-cancel':
      for (const t of ackTimers.values()) clearTimeout(t);
      ackTimers.clear();
      voice.cancelAll({ notifyServer: false });
      ui.hideCaption();
      break;
    case 'gift-burst':
      ui.addGift(msg.data);
      break;
    case 'letter':
      ui.showLetter(msg.data);
      break;
    case 'animation':
      if (msg.data?.gesture) gestureQueue.push(msg.data.gesture);
      if (msg.data?.mood) setMood(msg.data.mood, 7000);
      break;
    case 'connector': {
      const s = msg.data || {};
      if (s.connector === 'connected') ui.toast(`Connected to @${s.username}`, 3200);
      else if (s.connector === 'error') ui.toast(s.message || 'TikTok connection problem', 5000);
      else if (s.connector === 'connecting') ui.toast(s.message || 'Connecting to TikTok…', 3000);
      break;
    }
    case 'settings':
      if (msg.data) applySettings(msg.data);
      break;
    case 'memory-cleared':
      ui.toast('Santa forgot the session. Fresh start.', 3000);
      break;
    case 'error':
      ui.toast(msg.data?.message || 'Server error', 3200);
      break;
    default:
      break;
  }
}

function maybeReconnectTiktok(state) {
  if (autoConnectTried || manualDisconnect) return;
  const connector = state?.status?.connector;
  if (connector !== 'offline') {
    if (connector === 'connected') autoConnectTried = true;
    return;
  }
  const user = savedTiktokUser();
  if (!user) return;
  autoConnectTried = true;
  socket.send({ t: 'connect', username: user });
  ui.setTicker(`Reconnecting to @${user}…`);
}

function applyState(state) {
  if (!state) return;
  server.state = state;
  ui.applyState(state);
  if (state.settings) applySettings(state.settings);
  maybeReconnectTiktok(state);
}

function applySettings(next) {
  server.settings = next;
  settings.volume = next.volume ?? settings.volume;
  settings.rate = next.rate ?? settings.rate;
  settings.voiceEnabled = next.voiceEnabled !== false;
  settings.ttsEngine = next.ttsEngine || settings.ttsEngine;
  settings.lipSync = next.lipSync !== false;
  settings.subtitles = next.subtitles !== false;
  if (next.voiceName && next.voiceName !== settings.voiceName) {
    settings.voiceName = next.voiceName;
    voice.setVoice(settings.voiceName);
  }
  music.setVolume((next.volume ?? settings.volume) * 0.6);
  if (!settings.subtitles) ui.hideCaption();
  saveLocal({ volume: settings.volume, rate: settings.rate, voiceName: settings.voiceName });
}

function setMood(next, ms) {
  mood = next || 'warm';
  moodUntil = performance.now() + (ms || 6000);
}

function onSpeak(msg) {
  if (!msg || !msg.text) return;
  if (msg.gesture) gestureQueue.push(msg.gesture);
  setMood(msg.mood, Math.max(5000, (msg.estimatedMs || 5000) + 1500));
  if (msg.voice) voice.setVoice(msg.voice);
  const effective = {
    ...msg,
    audioUrl: settings.ttsEngine === 'browser' ? null : msg.audioUrl,
  };
  // Before the tap, Android/iOS block audio: speak with captions so the queue keeps moving.
  if (!started || msg.voiceEnabled === false) voice.speakCaptionsOnly(effective);
  else voice.speak(effective);
  // Safety: never let one line hold the server queue forever.
  const timeout = Math.max(4000, (msg.estimatedMs || 5000) + 6000);
  const key = 'ack:' + msg.id;
  clearTimeout(ackTimers.get(key));
  ackTimers.set(
    key,
    setTimeout(() => {
      if (!acked.has(key)) {
        acked.add(key);
        socket.send({ t: 'speech-end', id: msg.id });
      }
    }, timeout),
  );
}

// ---------------------------------------------------------------- render loop
let last = performance.now();
let rafId = 0;
let elapsed = 0;
let frames = 0;
let fpsWindow = 0;
let fps = 60;
let downgrades = 0;

function frame(now) {
  const dt = Math.min(0.06, (now - last) / 1000);
  last = now;
  elapsed += dt;
  const mouth = sanitizeMouth(voice.update(dt));
  const speaking = voice.speaking;
  music.setDuck(speaking ? 0.32 : 1);

  // A line that never reports its end used to leave the queue (and the face)
  // frozen. If a speech object outlives every sane bound, drop it and move on.
  if (speaking) {
    if (!speakingSince) speakingSince = now;
    else if (now - speakingSince > 26000) {
      console.warn('[stage] releasing a stuck speech object');
      voice.cancelAll({ notifyServer: true });
      ui.hideCaption();
      ui.toast('Resetting a stuck line.', 2000);
      speakingSince = 0;
    }
  } else {
    speakingSince = 0;
  }
  const gesture = gestureQueue.shift() || null;
  if (moodUntil && now > moodUntil) mood = 'warm';
  try {
    stage?.render(dt, elapsed, {
      mouth,
      energy: voice.energy || 0,
      speaking,
      mood: speaking ? mood : 'warm',
      gesture,
      gaze: true,
    });
  } catch (err) {
    renderErrors += 1;
    console.error(err);
    if (renderErrors === 5) ui.showFatal('The 3D stage hit an error and stopped drawing. Reload to bring Santa back.');
  }
  if (renderErrors === 0) {
    // nothing to do: the counter only exists to report a persistently broken frame
  }

  frames++;
  fpsWindow += dt;
  if (fpsWindow >= 2) {
    fps = frames / fpsWindow;
    frames = 0;
    fpsWindow = 0;
    if (fps < 34 && downgrades < 2 && quality !== 'low') {
      downgrades++;
      quality = quality === 'high' ? 'medium' : 'low';
      stage?.setQuality(quality);
      ui.setTicker(`Graphics set to ${quality} to keep the stream smooth.`);
    }
    // Phones are fill-rate bound: drop the internal resolution before giving up
    // on detail, and walk it back once the GPU has headroom again.
    const before = renderScale;
    ({ scale: renderScale, slow: slowWindows, fast: fastWindows } = stepRenderScale(renderScale, fps, slowWindows, fastWindows));
    if (renderScale !== before) {
      stage?.setRenderScale(renderScale);
      ui.setTicker(`Rendering at ${Math.round(renderScale * 100)}% to keep the stream smooth.`);
    }
  }
  rafId = requestAnimationFrame(frame);
}
rafId = requestAnimationFrame(frame);

// Background tab: mute the ambience and stop the render loop outright. Chrome
// already throttles hidden tabs, but stopping means no GPU work at all, and the
// restart resets the clock so the first visible frame is not a giant step.
document.addEventListener('visibilitychange', () => {
  music.setMuted(document.hidden ? true : ui.muted);
  if (document.hidden) {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
  } else if (!rafId) {
    last = performance.now();
    rafId = requestAnimationFrame(frame);
  }
});

// ---------------------------------------------------------------- start gate
function start() {
  if (started) return;
  started = true;
  voice
    .unlock()
    .then(() => {
      const status = voice.status();
      if (!status.voices) {
        setTimeout(() => voice.loadVoices(), 400);
      }
      // Same gesture unlocks the ambience; the chime proves the speakers work.
      return music.start();
    })
    .then((ok) => {
      if (!ok) return;
      music.setVolume(settings.volume * 0.6);
      music.chime();
      ui.toast('Sound on. Tap the speaker to mute.', 2400);
    })
    .catch(() => {});
  ui.hideStart();
  if (settings.lipSync) voice.enableNeural();
  socket.send({ t: 'hello', role: 'stage' });
  if (server.state?.status?.connector === 'connected') ui.toast('Connected. Santa is listening.', 2600);
}

document.getElementById('startBtn')?.addEventListener('click', start);
document.getElementById('startOverlay')?.addEventListener('click', (e) => {
  if (e.target.id === 'startOverlay' || e.target.closest('#startBtn')) start();
});

// Auto-start when the operator opens the stage on a desktop (capture for OBS).
if (!isMobile) setTimeout(() => start(), 1400);

// Chrome blocks audio until the page has been touched. Desktop auto-start (OBS)
// happens without a gesture, so the first touch anywhere unlocks voice + music.
document.addEventListener(
  'pointerdown',
  () => {
    voice.unlock().catch(() => {});
    music.start().catch(() => {});
  },
  { once: true },
);

// Diagnostics on the splash card (useful when someone says "it does not work").
function diagnostics() {
  const gl = stage?.renderer?.getContext?.();
  const info = gl?.getExtension?.('WEBGL_debug_renderer_info');
  const gpu = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'WebGL';
  ui.diag(`${quality} graphics · ${String(gpu).slice(0, 46)} · ${voice.status().voices} voices`);
  saveLocal({ quality: settings.quality });
}
setTimeout(diagnostics, 900);
setTimeout(() => {
  voice.loadVoices();
  diagnostics();
}, 2500);

// Keep the operator's volume/rate changes local until the server overrides them.
window.addEventListener('storage', () => {
  const next = loadLocal();
  if (next.voiceName) {
    settings.voiceName = next.voiceName;
    voice.setVoice(next.voiceName);
  }
});

// `?diag=1` opens an on-screen sound self-test (no devtools needed on a phone).
if (new URLSearchParams(location.search).has('diag')) {
  import('./diag.js')
    .then(({ mountDiag }) => mountDiag({ voice, music, speakTest: () => ui.els.soundTestBtn?.click() }))
    .catch((err) => console.warn('[diag] could not mount', err));
}

// Expose a tiny debug surface for the test suite (read-only).
window.__SANTA__ = {
  get state() {
    return server.state;
  },
  get fps() {
    return fps;
  },
  get quality() {
    return quality;
  },
  get voice() {
    return voice.status();
  },
  get speaking() {
    return voice.speaking;
  },
  gestures: () => Object.keys(animator?.gestures || {}),
  sceneStats: () => ({ triangles: stage?.stats.triangles, calls: stage?.stats.calls(), textures: stage?.stats.textures() }),
  get renderScale() {
    return renderScale;
  },
  onSpeak: (text) => voice.speak({ id: -1, text, audioUrl: null, estimatedMs: 3000 }),
  hasWebGL: !!stage,
};
