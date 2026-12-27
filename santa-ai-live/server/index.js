// SANTA AI LIVE - HTTP + WebSocket server.
// Serves the built stage (dist/) and the admin panel, owns the show, talks to
// TikTok LIVE through the connector, and never exposes the connector to the browser.
import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import express from 'express';
import { WebSocketServer } from 'ws';
import { config, VERSION } from './config.js';
import { safeEqual, checkToken, isOpen } from './auth.js';
import { logger, recentLog, onLog } from './log.js';
import { createGame } from './game.js';
import { createTts } from './tts.js';
import { createTikTokSource, lastConnection } from './tiktok.js';
import { createLlm } from './llm.js';
import { LLM_PROVIDERS, providerNames } from './llm-providers.js';
import { readRuntime, writeRuntime, clearRuntime } from './runtime-config.js';
import { checkComment } from './moderation.js';

const avatarDir = path.join(config.dataDir, 'avatar-cache');
fs.mkdirSync(avatarDir, { recursive: true });
const AVATAR_HOSTS = /(^|\.)(tiktokcdn\.com|tiktokcdn-us\.com|tiktok\.com|tiktokv\.com|ibytedtos\.com|byteimg\.com|ttwstatic\.com|tiktokcdn-eu\.com)$/i;

const clients = new Set();
function broadcast(message) {
  const raw = JSON.stringify(message);
  for (const ws of clients) {
    if (ws.readyState === 1) {
      try {
        ws.send(raw);
      } catch {
        /* closed */
      }
    }
  }
}

const tts = createTts({ config });
// The operator can set the model from the panel; a saved choice wins over the
// environment so a redeploy does not silently undo it on hosts with a disk.
const savedLlm = readRuntime('llm');
if (savedLlm) {
  config.llm = {
    ...config.llm,
    ...savedLlm,
    enabled: savedLlm.enabled ?? config.llm.enabled,
  };
}
const llm = createLlm({ config, onChange: (next) => writeRuntime('llm', next) });
// A TikTok session cookie or a sign-server key the operator pasted into the panel.
// TikTok limits anonymous connections more and more; without one of these the
// socket can open and then deliver nothing at all.
const savedAuth = readRuntime('tiktok-auth');
if (savedAuth) {
  config.tiktok = {
    ...config.tiktok,
    sessionId: savedAuth.sessionId || config.tiktok.sessionId,
    ttTargetIdc: savedAuth.ttTargetIdc || config.tiktok.ttTargetIdc,
    signApiKey: savedAuth.signApiKey || config.tiktok.signApiKey,
  };
}

const game = createGame({ config, tts, llm, broadcast });

const tiktok = createTikTokSource({
  config,
  onEvent: (event) => {
    const result = game.ingest(event);
    if (!result.ok) logger.debug('tiktok', 'event ignored', result);
  },
  onStatus: (status) => {
    // "silent" is still an open connection: say connected, but keep the warning in
    // the message so the panel can explain why nothing is happening.
    const state =
      status.status === 'connected' || status.status === 'silent'
        ? 'connected'
        : status.status === 'connecting' || status.status === 'reconnecting'
          ? 'connecting'
          : status.status === 'error'
            ? 'error'
            : 'offline';
    game.setConnector({
      connector: state,
      username: status.username || '',
      message: status.message || '',
      since: status.since || null,
      roomId: status.roomId || null,
      retries: status.retries || 0,
      events: status.events || 0,
      silence: status.silence || 0,
      trace: status.trace || null,
      auth: status.auth || null,
    });
  },
});

// ------------------------------------------------------------------ HTTP
const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '64kb' }));
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self' ws: wss:; font-src 'self' data:; object-src 'none'; base-uri 'self'",
  );
  next();
});

function isAdmin(req) {
  const header = req.get('authorization') || '';
  const bearer = header.startsWith('Bearer ') ? header.slice(7) : '';
  return checkToken(config.adminToken, bearer || req.get('x-admin-token') || '');
}

function requireAdmin(req, res, next) {
  if (!isAdmin(req)) return res.status(401).json({ ok: false, error: 'unauthorized' });
  next();
}

// Simple fixed-window limiter for the endpoints that touch the outside world.
const buckets = new Map();
function limit(key, max, windowMs) {
  const now = Date.now();
  const b = buckets.get(key) || { n: 0, reset: now + windowMs };
  if (now > b.reset) {
    b.n = 0;
    b.reset = now + windowMs;
  }
  b.n++;
  buckets.set(key, b);
  return b.n <= max;
}

app.get('/health', (req, res) => res.json({ ok: true, version: VERSION, uptime: process.uptime() }));

app.get('/api/state', (req, res) => res.json({ ok: true, state: game.state(), version: VERSION }));

async function probeFetch(url) {
  try {
    const res = await fetch(url, { redirect: 'manual' });
    const body = await res.arrayBuffer();
    return { url, status: res.status, type: res.headers.get('content-type'), bytes: body.byteLength };
  } catch (err) {
    return { url, status: 0, error: String((err && err.message) || err).slice(0, 120) };
  }
}

// Voice diagnostics: no secrets, safe to expose, and the single fastest way to
// answer "why is Santa silent?" on a hosted instance. `?probe=1` performs a real
// synthesis so a failing Edge TTS link is visible instead of silent.
app.get('/api/tts-status', async (req, res) => {
  const status = tts.status();
  if (req.query.probe) {
    const started = Date.now();
    let entry = null;
    try {
      entry = await tts.synthesize('Ho ho ho, the workshop voice is working.');
    } catch (err) {
      status.probeError = String((err && err.message) || err);
    }
    res.json({
      ok: true,
      probe: {
        ms: Date.now() - started,
        synthesized: !!entry,
        bytes: entry ? fs.statSync(entry.file).size : 0,
        url: entry ? entry.url : null,
        altUrl: entry ? `/api/audio?id=${path.basename(entry.file, '.mp3')}` : null,
        self: entry ? await probeFetch(`http://127.0.0.1:${config.port}${entry.url}`) : null,
        public: entry ? await probeFetch(`https://${req.get('host')}${entry.url}`) : null,
      },
      tts: tts.status(),
    });
    return;
  }
  res.json({ ok: true, tts: status });
});

app.get('/api/log', requireAdmin, (req, res) => res.json({ ok: true, entries: recentLog(150) }));

app.post('/api/admin/login', (req, res) => {
  const ip = req.ip || 'unknown';
  if (!limit('login:' + ip, 12, 60000)) return res.status(429).json({ ok: false, error: 'too_many_attempts' });
  if (!checkToken(config.adminToken, req.body?.token)) return res.status(401).json({ ok: false, error: 'unauthorized' });
  res.json({ ok: true, version: VERSION, open: isOpen(config.adminToken) });
});

app.post('/api/admin/connect', requireAdmin, async (req, res) => {
  const username = req.body?.username;
  const result = await tiktok.connect(username);
  res.json({ ...result, status: tiktok.status() });
});

app.post('/api/admin/disconnect', requireAdmin, async (req, res) => {
  await tiktok.disconnect();
  res.json({ ok: true, status: tiktok.status() });
});

// TikTok credentials, pasted from the phone. A session cookie (sessionId +
// ttTargetIdc) or a sign-server API key makes the connector read the full room
// feed instead of the limited anonymous one.
app.post('/api/admin/tiktok-auth', requireAdmin, async (req, res) => {
  const sessionId = String(req.body?.sessionId || '').trim();
  const ttTargetIdc = String(req.body?.ttTargetIdc || '').trim();
  const signApiKey = String(req.body?.signApiKey || '').trim();
  if (sessionId && !/^[A-Za-z0-9%._-]{16,300}$/.test(sessionId)) {
    return res.status(400).json({ ok: false, error: 'bad_session_id' });
  }
  if (ttTargetIdc && !/^[A-Za-z0-9]{1,16}$/.test(ttTargetIdc)) {
    return res.status(400).json({ ok: false, error: 'bad_tt_target_idc' });
  }
  if (signApiKey && !/^[A-Za-z0-9._-]{8,200}$/.test(signApiKey)) {
    return res.status(400).json({ ok: false, error: 'bad_sign_key' });
  }
  const saved = { sessionId, ttTargetIdc, signApiKey };
  writeRuntime('tiktok-auth', saved);
  config.tiktok = { ...config.tiktok, ...saved };
  logger.info('tiktok', 'credentials saved from the panel', {
    cookie: !!sessionId,
    signKey: !!signApiKey,
  });
  res.json({ ok: true, hasCookie: !!sessionId, hasSignKey: !!signApiKey });
});

app.post('/api/admin/settings', requireAdmin, (req, res) => {
  const settings = game.updateSettings(req.body || {});
  res.json({ ok: true, settings });
});

app.post('/api/admin/test-say', requireAdmin, (req, res) => {
  const text = String(req.body?.text || '').slice(0, 400).trim();
  if (!text) return res.status(400).json({ ok: false, error: 'empty_text' });
  const clean = game.testSay(text, String(req.body?.name || 'TestViewer').slice(0, 30));
  res.json({ ok: true, spoken: clean });
});

app.post('/api/admin/test-event', requireAdmin, (req, res) => {
  if (!config.allowSimulation) return res.status(403).json({ ok: false, error: 'simulation_disabled' });
  const { type, user, text, giftName, count, coins } = req.body || {};
  const result = game.ingest({
    type,
    test: true,
    user: {
      uniqueId: String(user?.uniqueId || 'test_viewer').replace(/[^\w.]/g, ''),
      nickname: String(user?.nickname || 'Test Viewer').slice(0, 40),
      avatarUrl: null,
    },
    text,
    giftName,
    count,
    coins,
  });
  res.json({ ok: true, result });
});

app.post('/api/admin/animation', requireAdmin, (req, res) => {
  const allowed = ['wave', 'laugh', 'thank', 'celebrate', 'surprise', 'think', 'listen', 'dance', 'heart'];
  const gesture = String(req.body?.gesture || 'wave');
  if (!allowed.includes(gesture)) return res.status(400).json({ ok: false, error: 'unknown_gesture' });
  game.testAnimation(gesture);
  res.json({ ok: true, gesture });
});

app.post('/api/admin/stop-speech', requireAdmin, (req, res) => {
  game.emergencyStop();
  res.json({ ok: true });
});

app.post('/api/admin/clear-memory', requireAdmin, (req, res) => {
  game.clearMemory();
  res.json({ ok: true });
});

function providerList() {
  return providerNames().map((name) => ({
    name,
    label: LLM_PROVIDERS[name].label,
    model: LLM_PROVIDERS[name].model,
    needsKey: LLM_PROVIDERS[name].needsKey,
    signup: LLM_PROVIDERS[name].signup,
  }));
}

app.get('/api/admin/llm', requireAdmin, (req, res) => {
  res.json({
    ok: true,
    llm: llm.status(),
    providers: providerList(),
    persistent: !/^(1|true|yes)$/i.test(String(process.env.RENDER || '')),
  });
});

app.post('/api/admin/llm', requireAdmin, (req, res) => {
  const body = req.body || {};
  const touches = ['provider', 'apiKey', 'model', 'url', 'enabled', 'clearKey'].some((k) => body[k] !== undefined);
  // A body-less POST (an old panel, a probe) only asks for the status: never
  // rewrite the saved choice by accident.
  if (!touches) return res.json({ ok: true, llm: llm.status(), providers: providerList() });
  const result = llm.configure({
    provider: body.provider,
    apiKey: body.apiKey,
    model: body.model,
    url: body.url,
    enabled: body.enabled,
    clearKey: !!body.clearKey,
  });
  if (!result.ok) return res.status(400).json(result);
  res.json({ ok: true, llm: result.status });
});

app.post('/api/admin/llm/test', requireAdmin, async (req, res) => {
  if (!llm.enabled) return res.status(400).json({ ok: false, error: 'llm_disabled' });
  if (!limit('llm-test:' + (req.ip || 'unknown'), 6, 60000)) return res.status(429).json({ ok: false, error: 'too_many_requests' });
  const answer = await llm.reply({
    text: String(req.body?.text || 'Hello! Tell me something nice.').slice(0, 200),
    name: 'Test',
    lang: 'en',
  });
  if (!answer) return res.json({ ok: false, error: llm.status().lastError || 'no_answer', llm: llm.status() });
  res.json({ ok: true, answer, llm: llm.status() });
});

app.post('/api/admin/check-comment', requireAdmin, (req, res) => {
  res.json({ ok: true, verdict: checkComment(String(req.body?.text || '')) });
});

// Profile pictures: cached on disk, proxied so expired signed URLs and hotlink
// blocking cannot break the stage. Falls back to a generated SVG avatar.
function fallbackAvatar(name) {
  const initial = (String(name || '?').trim()[0] || '?').toUpperCase().replace(/[<>&"]/g, '');
  const hue = [...String(name || 'x')].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue} 62% 42%)"/><stop offset="1" stop-color="hsl(${(hue + 40) % 360} 70% 28%)"/></linearGradient></defs><rect width="96" height="96" fill="url(#g)"/><circle cx="48" cy="38" r="16" fill="rgba(255,255,255,.85)"/><path d="M16 96c0-18 14-30 32-30s32 12 32 30z" fill="rgba(255,255,255,.8)"/><text x="48" y="60" font-family="system-ui,sans-serif" font-size="34" font-weight="700" fill="rgba(0,0,0,.35)" text-anchor="middle">${initial}</text></svg>`;
}

// One-tap voice check from the stage: synthesise a real line and hand back the
// URLs, so TEST exercises the same path Santa uses instead of the device voice.
app.get('/api/voice-test', async (req, res) => {
  const ip = req.ip || 'unknown';
  if (!limit('voice-test:' + ip, 10, 60000)) return res.status(429).json({ ok: false, error: 'too_many_requests' });
  const lang = 'en';
  try {
    // One language only: the endpoint always tests the Santa voice.
    // lines are really spoken by sr-RS-NicholasNeural and not by the English one.
    const text = 'Ho ho ho! Testing, one, two, three.';
    const entry = await tts.synthesize(text, { lang });
    if (!entry) return res.json({ ok: true, voice: false, lang, tts: tts.status() });
    res.json({
      ok: true,
      voice: true,
      lang,
      url: entry.url,
      altUrl: `/api/audio?id=${path.basename(entry.file, '.mp3')}`,
      estimateMs: entry.estimateMs,
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: String((err && err.message) || err) });
  }
});

app.get('/avatar/:uid', async (req, res) => {
  const uid = String(req.params.uid || '').slice(0, 64);
  const name = String(req.query.n || uid);
  const key = crypto.createHash('sha1').update(uid).digest('hex').slice(0, 24);
  const file = path.join(avatarDir, key);
  const metaFile = file + '.json';
  res.setHeader('Cache-Control', 'public, max-age=600');
  try {
    if (fs.existsSync(file)) {
      const meta = JSON.parse(await fsp.readFile(metaFile, 'utf8').catch(() => '{}'));
      const fresh = !meta.savedAt || Date.now() - meta.savedAt < 24 * 60 * 60 * 1000;
      if (fresh) {
        const type = meta.type || 'image/jpeg';
        res.setHeader('Content-Type', type);
        return res.send(await fsp.readFile(file));
      }
    }
  } catch {
    /* fall through to fetch */
  }
  const remote = game.getViewerAvatarUrl(uid);
  let host = null;
  try {
    host = remote ? new URL(remote).hostname : null;
  } catch {
    host = null;
  }
  if (remote && host && AVATAR_HOSTS.test(host) && limit('avatar:' + uid, 30, 60000)) {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 4000);
      const upstream = await fetch(remote, { signal: ctrl.signal, redirect: 'follow', headers: { 'user-agent': 'Mozilla/5.0 SantaAILive' } });
      clearTimeout(timer);
      const type = upstream.headers.get('content-type') || '';
      if (upstream.ok && /^image\//i.test(type)) {
        const buf = Buffer.from(await upstream.arrayBuffer());
        if (buf.length > 200 && buf.length < 3 * 1024 * 1024) {
          await fsp.writeFile(file, buf);
          await fsp.writeFile(metaFile, JSON.stringify({ type, source: remote, savedAt: Date.now() }));
          res.setHeader('Content-Type', type);
          return res.send(buf);
        }
      }
      logger.debug('avatar', 'upstream rejected', { status: upstream.status, type });
    } catch (err) {
      logger.debug('avatar', 'fetch failed, using fallback', { error: String(err && err.message) });
    }
  }
  res.setHeader('Content-Type', 'image/svg+xml');
  res.setHeader('Cache-Control', 'public, max-age=30');
  res.send(fallbackAvatar(name));
});

function sendTtsFile(req, res) {
  const raw = String(req.params.file || req.query.id || '');
  const name = path.basename(raw).replace(/\.mp3$/i, '') + '.mp3';
  if (!/^[a-f0-9]{20}\.mp3$/.test(name)) return res.status(404).end();
  const file = path.join(config.tts.cacheDir, name);
  if (!fs.existsSync(file)) return res.status(404).end();
  // sendFile sets Content-Length, ETag and range support; some proxies reject a
  // chunked audio response, which is one reason phones can be told "403".
  res.sendFile(file, {
    headers: { 'Content-Type': 'audio/mpeg', 'Cache-Control': 'public, max-age=86400' },
    dotfiles: 'deny',
  }, (err) => {
    if (err && !res.headersSent) res.status(404).end();
  });
}

app.get('/tts/:file', sendTtsFile);
// Extension-free alias: survives hosts/WAFs that filter media by file suffix.
app.get('/api/audio', sendTtsFile);
app.get('/api/audio/:file', sendTtsFile);

const dist = config.publicDir;
if (fs.existsSync(dist)) {
  app.use(
    express.static(dist, {
      maxAge: '1h',
      setHeaders(res, file) {
        // Vite fingerprints everything under /assets, so a phone can keep those
        // files for a year: the first load is the only one that pays for them.
        if (file.includes(path.sep + 'assets' + path.sep)) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        } else if (file.endsWith('.html')) {
          res.setHeader('Cache-Control', 'no-cache');
        }
      },
    }),
  );
  app.get('/', (req, res) => res.sendFile(path.join(dist, 'index.html')));
  app.get('/admin', (req, res) => res.sendFile(path.join(dist, 'admin.html')));
  app.get('/admin.html', (req, res) => res.sendFile(path.join(dist, 'admin.html')));
} else {
  app.get('/', (req, res) =>
    res
      .status(200)
      .type('html')
      .send('<body style="font:16px system-ui;background:#12060a;color:#f6e7cf;padding:40px"><h1>Santa AI Live</h1><p>The stage has not been built yet. Run <code>npm run build</code> and restart, or use <code>npm run dev</code>.</p></body>'),
  );
}

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

wss.on('connection', (ws, req) => {
  ws.isAlive = true;
  ws.role = 'stage';
  clients.add(ws);
  logger.debug('ws', 'client connected', { total: clients.size });
  ws.send(JSON.stringify({ t: 'hello', data: { version: VERSION, state: game.state(), log: recentLog(40) } }));

  ws.on('pong', () => (ws.isAlive = true));

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return;
    }
    if (!msg || typeof msg.t !== 'string') return;
    if (msg.t === 'hello') {
      if (checkToken(config.adminToken, msg.token)) ws.role = 'admin';
      if (msg.role === 'stage') ws.role = 'stage';
      ws.send(JSON.stringify({ t: 'state', data: game.state() }));
      return;
    }
    if (msg.t === 'ping') return ws.send(JSON.stringify({ t: 'pong', ts: Date.now() }));
    const adminOnly = ['connect', 'disconnect', 'settings', 'test-say', 'test-event', 'animation', 'stop-speech', 'clear-memory', 'admin-auth'];
    if (adminOnly.includes(msg.t)) {
      // Accept the token once per socket (sent with the hello frame) or per message.
      if (ws.role !== 'admin' && !checkToken(config.adminToken, msg.token)) {
        ws.authFailures = (ws.authFailures || 0) + 1;
        ws.send(JSON.stringify({ t: 'error', data: { message: 'Admin token required.', code: 'unauthorized' } }));
        // A socket that keeps guessing is closed instead of being allowed to brute-force.
        if (ws.authFailures >= 8) {
          logger.warn('ws', 'closing socket after repeated admin auth failures');
          ws.close(1008, 'too many auth failures');
        }
        return;
      }
      ws.role = 'admin';
    }
    switch (msg.t) {
      case 'speech-end':
        game.endSpeech(msg.id, 'client');
        break;
      case 'speech-failed':
        game.endSpeech(msg.id, 'failed');
        break;
      case 'settings':
        game.updateSettings(msg.data || {});
        break;
      case 'connect':
        tiktok.connect(msg.username).catch((err) => logger.error('ws', 'connect failed', { error: String(err) }));
        break;
      case 'disconnect':
        tiktok.disconnect().catch(() => {});
        break;
      case 'test-say':
        if (config.allowSimulation || ws.role === 'admin') game.testSay(String(msg.text || ''), String(msg.name || 'TestViewer'));
        break;
      case 'test-event':
        if (config.allowSimulation) game.ingest({ ...msg.event, test: true });
        break;
      case 'animation':
        if (msg.role !== 'admin' && ws.role !== 'admin') return;
        game.testAnimation(String(msg.gesture || 'wave'));
        break;
      case 'stop-speech':
        game.emergencyStop();
        break;
      case 'clear-memory':
        game.clearMemory();
        break;
      default:
        break;
    }
  });

  ws.on('close', () => {
    clients.delete(ws);
    logger.debug('ws', 'client disconnected', { total: clients.size });
  });
  ws.on('error', () => clients.delete(ws));
});

const heartbeat = setInterval(() => {
  for (const ws of clients) {
    if (ws.isAlive === false) {
      ws.terminate();
      clients.delete(ws);
      continue;
    }
    ws.isAlive = false;
    try {
      ws.ping();
    } catch {
      /* ignore */
    }
  }
}, 30000);
heartbeat.unref?.();

const unsubscribeLog = onLog((entry) => {
  if (entry.level === 'debug') return;
  broadcast({ t: 'log', data: entry });
});

server.listen(config.port, config.host, () => {
  const shown = config.host === '0.0.0.0' ? 'localhost' : config.host;
  logger.info('server', `SANTA AI LIVE v${VERSION} on http://${shown}:${config.port}`);
  logger.info('server', `stage:  http://${shown}:${config.port}/`);
  logger.info('server', `admin:  http://${shown}:${config.port}/admin`);
  if (isOpen(config.adminToken)) logger.info('admin', 'no password set - operator panel and TikTok connect are open (set ADMIN_TOKEN to lock them)');
  else logger.info('admin', 'operator panel is locked behind ADMIN_TOKEN');
  logger.info('tts', `server voice: ${tts.status().engine} (${config.tts.engine})`, tts.status());
  logger.info('llm', llm.enabled ? `local model: ${config.llm.model} at ${config.llm.url}` : 'local model: off (curated reply library is used)');
  if (config.allowSimulation) logger.warn('server', 'SIMULATION MODE is enabled - test events are allowed (they are labelled TEST on screen).');
  if (config.tiktok.autoConnect && config.tiktok.username) {
    tiktok.connect(config.tiktok.username).catch((err) => logger.error('tiktok', 'auto connect failed', { error: String(err) }));
  } else if (config.tiktok.resume) {
    // A deploy restarts this process; without this the LIVE chat simply stops and
    // every comment is lost until someone taps Connect again.
    const saved = lastConnection(config);
    if (saved) {
      logger.info('tiktok', `resuming @${saved.username} from the last session`);
      tiktok.connect(saved.username).catch((err) => logger.warn('tiktok', 'resume failed', { error: String(err) }));
    }
  }
});

async function shutdown(signal) {
  logger.info('server', `shutting down (${signal})`);
  clearInterval(heartbeat);
  unsubscribeLog();
  await tiktok.disconnect({ silent: true }).catch(() => {});
  game.stop();
  for (const ws of clients) ws.close();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 2500).unref();
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('unhandledRejection', (err) => logger.error('server', 'unhandled rejection', { error: String(err) }));

export { app, server, game, tiktok, tts, llm };
