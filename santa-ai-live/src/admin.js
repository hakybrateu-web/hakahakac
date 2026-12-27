// Operator panel: connects to the same server the stage does, but every action
// goes through the token-protected API. Nothing here is a placebo button.
import './admin.css';
import { createSocket, api } from './net.js';

const $ = (id) => document.getElementById(id);
let token = localStorage.getItem('santa-admin-token') || '';
let state = null;
const logSeen = new Set();

// ------------------------------------------------------------------ auth
function showDash() {
  $('login').hidden = true;
  $('dash').hidden = false;
  connectSocket();
  loadLog();
  loadTtsStatus();
  loadLlm();
}

// The conversation model can be switched from here: pick a provider, paste a
// free key, save. The server keeps the key out of every status response.
async function loadLlm() {
  const hint = $('llmHint');
  const select = $('llmProvider');
  if (!hint || !select) return;
  try {
    // api() defaults to POST, and the status endpoint is a GET: without this the
    // dropdown renders empty because the answer carries no provider list.
    const data = await api('/api/admin/llm', { token, method: 'GET' });
    const llm = data.llm || {};
    if (!select.dataset.filled && data.providers?.length) {
      select.replaceChildren(
        ...(data.providers || []).map((p) => {
          const option = document.createElement('option');
          option.value = p.name;
          option.textContent = p.label;
          return option;
        }),
      );
      select.dataset.filled = '1';
    }
    if (llm.provider) select.value = llm.provider;
    if (llm.model && $('llmModel') && !$('llmModel').value) $('llmModel').placeholder = `${llm.model}`;
    let state = llm.enabled
      ? `AI is on: ${llm.provider} · ${llm.model} · key ${llm.keyHint || 'set'}. Every answer is filtered before it is spoken.`
      : 'Built-in Santa brain is answering. Pick a provider, paste a free key and press Save.';
    // Say why it failed, in full: a retired model id used to be invisible here.
    if (llm.lastError) state += ` Last error from the provider: ${llm.lastError}. Press Test the AI to try again.`;
    const persistence = data.persistent === false ? ' Note: this host has an ephemeral disk, so a redeploy forgets the key — paste it again after a deploy.' : '';
    hint.textContent = state + persistence;
  } catch (err) {
    hint.textContent = `Could not read the AI settings: ${err.message}`;
  }
}

// The stage can be silent for two very different reasons: the server cannot
// synthesize (Edge voice blocked/failing) or the device cannot play it. This
// line tells the operator which one it is, without reading server logs.
async function loadTtsStatus(probe = false) {
  const hint = $('ttsHint');
  if (!hint) return;
  hint.textContent = probe ? 'Testing the server voice…' : 'Checking the server voice…';
  try {
    const data = await fetch(`/api/tts-status${probe ? '?probe=1' : ''}`, { cache: 'no-store' }).then((r) => r.json());
    const tts = data.tts || {};
    const parts = [
      `Server voice: ${tts.engine === 'edge' ? 'Edge (ready)' : 'not available, device voice is used'}`,
      `failures ${tts.failures ?? 0}`,
    ];
    if (tts.paused) parts.push('paused after errors');
    if (tts.lastError) parts.push(`last error: ${tts.lastError}`);
    if (data.probe) parts.push(data.probe.synthesized ? `probe OK in ${data.probe.ms} ms` : `probe FAILED (${data.probe.ms} ms)`);
    hint.textContent = parts.join(' · ');
  } catch (err) {
    hint.textContent = `Could not read the voice status: ${err.message}`;
  }
}

async function login(value) {
  $('loginErr').textContent = '';
  try {
    const res = await api('/api/admin/login', { method: 'POST', body: { token: value } });
    token = value;
    if (value) localStorage.setItem('santa-admin-token', token);
    else localStorage.removeItem('santa-admin-token');
    front.open = !!res?.open;
    showDash();
    return true;
  } catch (err) {
    // Only an "unauthorized" answer means a password is actually required.
    if (err.message === 'unauthorized') {
      $('loginErr').textContent = value ? 'That password is not right.' : '';
    } else {
      $('loginErr').textContent = err.message;
    }
    if (value) localStorage.removeItem('santa-admin-token');
    return false;
  }
}

$('loginForm').addEventListener('submit', (e) => {
  e.preventDefault();
  login($('token').value.trim());
});

const front = { open: false };
// No password by default: try straight in, and only show the login card when the
// server answers 401 (i.e. ADMIN_TOKEN is configured).
login(token || '');

$('probeBtn')?.addEventListener('click', () => loadTtsStatus(true));

// ----------------------------------------------------------------- data feed
let socket = null;
function connectSocket() {
  if (socket) return;
  socket = createSocket({
    onOpen: () => socket.send({ t: 'hello', role: 'admin', token }),
    onMessage: (msg) => {
      if (msg.t === 'state') {
        state = msg.data;
        renderState();
      } else if (msg.t === 'log') {
        addLog(msg.data);
      } else if (msg.t === 'error') {
        addLog({ level: 'error', scope: 'panel', message: msg.data?.message || 'error', ts: Date.now() });
      }
    },
    onStatus: (s, delay) => {
      if (s === 'retrying') addLog({ level: 'warn', scope: 'panel', message: `Live feed dropped, retrying in ${Math.round((delay || 1000) / 1000)}s`, ts: Date.now() });
    },
  });
  socket.connect();
}

async function loadLog() {
  try {
    const data = await api('/api/log', { token, method: 'GET' });
    (data.entries || []).forEach(addLog);
  } catch {
    /* the socket will stream logs anyway */
  }
}

function addLog(entry) {
  if (!entry || logSeen.has(entry.id)) return;
  if (entry.id) logSeen.add(entry.id);
  if (logSeen.size > 400) logSeen.clear();
  const row = document.createElement('div');
  row.className = 'l ' + (entry.level === 'warn' || entry.level === 'error' ? entry.level : '');
  const time = document.createElement('time');
  time.textContent = new Date(entry.ts || Date.now()).toLocaleTimeString();
  row.append(time, document.createTextNode(`${entry.scope}: ${entry.message}`));
  const log = $('log');
  log.append(row);
  while (log.children.length > 180) log.firstChild.remove();
  log.scrollTop = log.scrollHeight;
}

function renderState() {
  if (!state) return;
  const st = state.status || {};
  const pill = $('connPill');
  pill.className = 'pill ' + (st.connector === 'connected' ? 'live' : st.connector === 'error' ? 'error' : st.connector === 'connecting' ? 'connecting' : 'offline');
  pill.textContent = st.connector;
  $('statusLine').textContent = st.message || 'Not connected.';
  // Proof of life: an open socket that receives nothing is a different problem
  // from a closed one, and the panel must say which one it is.
  const trace = st.trace || {};
  const types = Object.keys(trace.types || {}).length;
  const feed = st.connector === 'connected' || st.connector === 'connecting'
    ? `Socket frames: ${trace.frames ?? 0} · decoded messages: ${trace.decoded ?? 0} · event types: ${types} · sent to Santa: ${st.events ?? 0} · quiet for ${st.silence ?? 0}s`
    : '';
  $('feedLine').textContent = feed;
  const auth = st.auth || {};
  if (!window.__ttAuthPinned) $('ttAuthMsg').textContent = auth.cookie || auth.signKey
    ? `Credentials saved: ${[auth.cookie ? 'session cookie' : '', auth.signKey ? 'sign key' : ''].filter(Boolean).join(' + ')}.`
    : 'No cookie or sign key saved: TikTok can connect and then send nothing.';
  if (!$('username').value && st.username) $('username').value = st.username;

  const s = state.settings || {};
  setChecked('aiEnabled', s.aiEnabled);
  setChecked('voiceEnabled', s.voiceEnabled);
  setChecked('lipSync', s.lipSync);
  setRange('volume', s.volume, (v) => `${Math.round(v * 100)}%`);
  setRange('rate', s.rate, (v) => `${Number(v).toFixed(2)}×`);
  if (document.activeElement !== $('ttsEngine')) $('ttsEngine').value = s.ttsEngine || 'auto';

  const stats = state.stats || {};
  const metrics = [
    ['Viewers now', stats.viewersNow ?? 0],
    ['Seen', stats.viewersSeen ?? 0],
    ['Hearts', stats.likes ?? 0],
    ['Gifts', stats.gifts ?? 0],
    ['Comments', stats.comments ?? 0],
    ['Follows', stats.follows ?? 0],
    ['Santa lines', stats.spoken ?? 0],
    ['Voice queue', state.queue ?? 0],
  ];
  $('metrics').replaceChildren(
    ...metrics.map(([label, value]) => {
      const box = document.createElement('div');
      box.className = 'metric';
      box.innerHTML = `<b>${value}</b><span>${label}</span>`;
      return box;
    }),
  );
  const tts = state.tts || {};
  const llm = state.llm || {};
  const voiceLine =
    tts.engine === 'edge'
      ? `Server voice ready: ${tts.voice}. Lines are cached on disk; the browser voice is the automatic fallback.`
      : tts.ready
        ? `Server voice paused after ${tts.failures} failure(s); the device voice is speaking now. It retries automatically.`
        : 'Server voice is unavailable on this host, so the device voice speaks (Android Chrome / iOS both have good English voices).';
  // Two brains: the built-in one always runs, the model is the upgrade.
  const brainLine = llm.enabled
    ? `Conversation: ${llm.provider || 'model'} “${llm.model}” answers questions, statements and small talk; every line is filtered before it is spoken, and the built-in brain speaks whenever the model is slow.`
    : 'Conversation: built-in Santa brain. To hand him a real model, paste a free Groq key in the Conversation AI card below — no redeploy needed.';
  $('ttsHint').textContent = `${voiceLine} ${brainLine}`;
  $('testPanel').hidden = !state.simulation;
}

function setChecked(id, value) {
  const el = $(id);
  if (!el) return;
  const next = !!value;
  if (el.checked !== next && document.activeElement !== el) el.checked = next;
}

function setRange(id, value, format) {
  const el = $(id);
  if (!el || value === undefined) return;
  if (document.activeElement !== el) el.value = value;
  const label = $(id + 'Val');
  if (label) label.textContent = format(Number(el.value));
}

// --------------------------------------------------------------- settings
function pushSettings(patch) {
  api('/api/admin/settings', { token, body: patch })
    .then((data) => {
      state = { ...state, settings: data.settings };
      renderState();
    })
    .catch((err) => addLog({ level: 'error', scope: 'panel', message: err.message, ts: Date.now() }));
}

let volumeTimer = null;
$('volume').addEventListener('input', (e) => {
  const v = Number(e.target.value);
  $('volumeVal').textContent = `${Math.round(v * 100)}%`;
  clearTimeout(volumeTimer);
  volumeTimer = setTimeout(() => pushSettings({ volume: v }), 180);
});

let rateTimer = null;
$('rate').addEventListener('input', (e) => {
  const v = Number(e.target.value);
  $('rateVal').textContent = `${v.toFixed(2)}×`;
  clearTimeout(rateTimer);
  rateTimer = setTimeout(() => pushSettings({ rate: v }), 180);
});

for (const id of ['aiEnabled', 'voiceEnabled', 'lipSync']) {
  $(id).addEventListener('change', (e) => pushSettings({ [id]: e.target.checked }));
}

$('ttsEngine').addEventListener('change', (e) => pushSettings({ ttsEngine: e.target.value }));
$('voiceName').addEventListener('change', (e) => pushSettings({ voiceName: e.target.value }));

function fillVoices() {
  const select = $('voiceName');
  const voices = (window.speechSynthesis?.getVoices() || []).filter((v) => /^en/i.test(v.lang));
  const current = state?.settings?.voiceName || '';
  select.replaceChildren(new Option('Automatic (best male)', ''), ...voices.map((v) => new Option(`${v.name} — ${v.lang}`, v.name)));
  select.value = current;
}
if (window.speechSynthesis) {
  window.speechSynthesis.addEventListener('voiceschanged', fillVoices);
  setTimeout(fillVoices, 300);
  setTimeout(fillVoices, 1500);
}

// ----------------------------------------------------------------- actions
async function act(path, body, okMessage) {
  try {
    const data = await api(path, { token, body });
    if (okMessage) addLog({ level: 'info', scope: 'panel', message: okMessage, ts: Date.now() });
    return data;
  } catch (err) {
    addLog({ level: 'error', scope: 'panel', message: err.message, ts: Date.now() });
    return null;
  }
}

$('connectBtn').addEventListener('click', async () => {
  const username = $('username').value.trim();
  if (!username) {
    addLog({ level: 'warn', scope: 'panel', message: 'Enter the TikTok username whose LIVE you want to read.', ts: Date.now() });
    return;
  }
  $('connectBtn').disabled = true;
  // The stage reconnects by itself after a server restart; it reads this key.
  try {
    localStorage.setItem('santa.tiktokUser', username.replace(/^@+/, ''));
  } catch {
    /* private mode */
  }
  await act('/api/admin/connect', { username }, `Connecting to @${username}…`);
  $('connectBtn').disabled = false;
});

$('disconnectBtn').addEventListener('click', () => act('/api/admin/disconnect', {}, 'Disconnected.'));

$('ttAuthBtn').addEventListener('click', async () => {
  const sessionId = $('ttSession').value.trim();
  const ttTargetIdc = $('ttIdc').value.trim();
  const signApiKey = $('ttSignKey').value.trim();
  if (!sessionId && !signApiKey) {
    window.__ttAuthPinned = true;
    $('ttAuthMsg').textContent = 'Paste a sessionid cookie or a sign API key first.';
    return;
  }
  const result = await act('/api/admin/tiktok-auth', { sessionId, ttTargetIdc, signApiKey }, 'TikTok credentials saved.');
  if (!result || !result.ok) {
    window.__ttAuthPinned = true;
    $('ttAuthMsg').textContent = 'Could not save: ' + (result?.error || 'unknown error');
    return;
  }
  window.__ttAuthPinned = false;
  $('ttAuthMsg').textContent = 'Saved. Reconnecting with the new credentials…';
  const username = $('username').value.trim() || state?.status?.username || '';
  if (username) await act('/api/admin/connect', { username }, `Reconnecting to @${username.replace(/^@+/, '')}…`);
});
$('stopBtn').addEventListener('click', () => act('/api/admin/stop-speech', {}, 'Emergency stop: speech cleared.'));
$('memoryBtn').addEventListener('click', () => act('/api/admin/clear-memory', {}, 'Session memory cleared.'));
$('resyncBtn').addEventListener('click', () => {
  socket?.send({ t: 'hello', role: 'admin', token });
  loadLog();
  addLog({ level: 'info', scope: 'panel', message: 'Resynced.', ts: Date.now() });
});

$('sayBtn').addEventListener('click', async () => {
  const text = $('testText').value.trim();
  if (!text) return;
  await act('/api/admin/test-say', { text, name: $('testName').value.trim() || 'TestViewer' }, 'Test line sent.');
  $('testText').value = '';
});
$('testText').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') $('sayBtn').click();
});

$('commentBtn').addEventListener('click', async () => {
  const text = $('testComment').value.trim();
  if (!text) return;
  await act('/api/admin/test-event', { type: 'chat', text, user: { uniqueId: 'test_' + (($('testName').value || 'viewer').toLowerCase().replace(/\W/g, '')), nickname: $('testName').value || 'TestViewer' } }, 'Test comment sent.');
  $('testComment').value = '';
});

$('animRow').addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-gesture]');
  if (!btn) return;
  act('/api/admin/animation', { gesture: btn.dataset.gesture }, `Animation: ${btn.dataset.gesture}`);
});

$('testPanel').addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-test]');
  if (!btn) return;
  const type = btn.dataset.test;
  const name = $('testName').value.trim() || 'TestViewer';
  const user = { uniqueId: 'test_' + name.toLowerCase().replace(/\W/g, ''), nickname: name };
  const body = { type, user };
  if (type === 'chat') body.text = 'Hello Santa, this is a test comment!';
  if (type === 'gift') Object.assign(body, { giftName: 'Rose', count: 5, coins: 5 });
  if (type === 'like') body.count = 10;
  act('/api/admin/test-event', body, `Test event: ${type}`);
});

// keep an eye on the connection pill even if no state arrives
setInterval(() => {
  if (!socket?.ready) return;
  socket.send({ t: 'ping' });
}, 25000);

// ------------------------------------------------------------- conversation AI
$('llmSaveBtn')?.addEventListener('click', async () => {
  const provider = $('llmProvider').value;
  const key = $('llmKey').value.trim();
  const model = $('llmModel').value.trim();
  const out = $('llmTestOut');
  out.textContent = 'Saving…';
  try {
    const data = await api('/api/admin/llm', { token, body: { provider, apiKey: key || undefined, model: model || undefined } });
    $('llmKey').value = '';
    const llm = data.llm || {};
    out.textContent = `Saved. AI ${llm.enabled ? 'on' : 'off'}: ${llm.provider} · ${llm.model}.`;
    await loadLlm();
  } catch (err) {
    const message =
      err.message === 'missing_key'
        ? 'This provider needs a key. Paste it first.'
        : err.message === 'unknown_provider'
          ? 'Pick one of the providers in the list.'
          : err.message;
    out.textContent = `Not saved: ${message}`;
  }
});

$('llmTestBtn')?.addEventListener('click', async () => {
  const out = $('llmTestOut');
  out.textContent = 'Asking the AI…';
  try {
    const data = await api('/api/admin/llm/test', { token, body: {} });
    const model = data.llm?.model ? ` (${data.llm.model})` : '';
    out.textContent = data.ok ? `AI says${model}: “${data.answer}”` : `The AI did not answer: ${data.error}`;
  } catch (err) {
    out.textContent = `The AI did not answer: ${err.message}`;
  }
});

$('llmOffBtn')?.addEventListener('click', async () => {
  const out = $('llmTestOut');
  out.textContent = 'Turning the AI off…';
  try {
    await api('/api/admin/llm', { token, body: { enabled: false } });
    out.textContent = 'AI off — the built-in Santa brain answers.';
    await loadLlm();
  } catch (err) {
    out.textContent = `Could not turn it off: ${err.message}`;
  }
});
