# Setup

## 1. Requirements

| Requirement | Value |
| --- | --- |
| Node.js | **20.11 or newer** (developed on 22.22.3) |
| npm | 10+ (uses `package-lock.json`) |
| OS | Linux, macOS or Windows; a small VPS is enough (1 vCPU / 1 GB works) |
| Network | Outbound HTTPS/WSS from the server to TikTok and (optionally) Microsoft Edge TTS |
| Browser | Android Chrome 100+ / iOS Safari 16+; WebGL 2. Desktop Chrome works for testing |
| Disk | ~120 MB with `node_modules`, ~2.2 MB for the built game, plus the audio and avatar cache |

**The backend is mandatory.** Static hosting (GitHub Pages, Netlify, plain S3)
cannot receive TikTok LIVE events and cannot synthesise
the server voice. The stage is a browser page, but the show runs on the Node server.

## 2. Install and run

```bash
cd santa-ai-live
npm ci
npm run build
npm start
```

Open:

- stage — `http://localhost:3000/`
- admin — `http://localhost:3000/admin`
- health — `http://localhost:3000/health`
- public state (read-only) — `http://localhost:3000/api/state`
- voice diagnostics (no secrets) — `http://localhost:3000/api/tts-status`, add
  `?probe=1` to force a real synthesis and see whether the Edge voice works from
  this host (the answer to “why is Santa silent?”)
- one-tap voice check for the TEST button — `http://localhost:3000/api/voice-test`
  (synthesises a real line and returns the two audio URLs)
- on-screen sound self-test (also lists both audio URLs and the 403 case) — `http://localhost:3000/?diag=1` (AudioContext,
  server MP3 decode, media element, device voice, one Santa line)

**No password is needed by default.** The operator panel opens immediately and the
stage's **TikTok** button connects a username directly. Set `ADMIN_TOKEN` in `.env`
(or the host's environment) to lock every admin action behind that password; see
[SECURITY.md](../SECURITY.md) for the exact rules. An existing
`data/admin-token.txt` from older versions is ignored.

### From an Android phone on the same Wi-Fi

1. Find the computer’s LAN IP (`ip addr` / `ipconfig`).
2. Open `http://192.168.x.x:3000/` in Chrome, rotate to portrait.
3. Tap **Enter the workshop** once — Android only allows audio after a tap.
4. For the operator panel use a second device or a desktop tab at `/admin`.

Chrome on Android allows `http://` for local network pages. A public deployment
should use HTTPS (see `DEPLOYMENT.md`), which also makes the browser’s voice and
audio APIs more reliable.

## 3. Environment variables

Copy `.env.example` to `.env` (or use real environment variables). Every value has
a working default; the game starts with no `.env` at all.

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | `3000` | HTTP/WebSocket port |
| `HOST` | `0.0.0.0` | Bind address |
| `ADMIN_TOKEN` | empty (open) | Optional admin password. Empty = panel and TikTok connect are open |
| `TIKTOK_USERNAME` | empty | Prefill / auto-connect username |
| `TIKTOK_AUTO_CONNECT` | `0` | `1` connects on boot to `TIKTOK_USERNAME` |
| `TIKTOK_RESUME` | `1` | Reconnect the last LIVE after a restart/deploy (saved session younger than 6 h). An explicit Disconnect forgets it |
| `TIKTOK_SESSION_ID` | empty | Optional `sessionid` cookie from your own TikTok browser session. Sets `authenticateWs`, so the socket carries the session instead of the anonymous one |
| `TIKTOK_TT_TARGET_IDC` | empty | Companion value for that session cookie |
| `TIKTOK_SIGN_API_KEY` | empty | Optional signing-provider key for the connector v2.6. Empty uses its bundled path; if you add a provider it may be paid (your choice, never required by this project) |
| `TIKTOK_RETRY_MS` | `8000` | Base reconnect delay (grows with attempts) |
| `TIKTOK_SILENCE_MS` | `60000` | Connected but nothing received for this long is reported as "silent" in the panel |
| `TIKTOK_SILENCE_CHECK_MS` | `15000` | How often that silence is checked |
| `COMMENT_GAP_MS` | `1500` | Minimum gap between two comment answers while chat is busy (he answers at once when the stage is quiet) |
| `COMMENT_BATCH_MS` | `350` | A burst of comments gets this long to arrive, so Santa answers one of them, not the first |
| `COMMENT_STALE_MS` | `300000` | A comment older than this is dropped instead of read five minutes late (every comment is read, in order) |
| `COMMENT_BUFFER_MAX` | `300` | Memory cap for the waiting comments |
| `TTS_ENGINE` | `auto` | `auto` / `edge` / `browser` / `off` |
| `TTS_VOICE` | `en-GB-RyanNeural` | Any Edge neural voice; Ryan is the deep warm male |
| `TTS_RATE` | `-8%` | Slightly slower than normal |
| `TTS_PITCH` | `-12Hz` | Lower pitch for a Santa timbre |
| `TTS_TIMEOUT_MS` | `12000` | Per-line synthesis timeout |
| `TTS_PAUSE_AFTER_FAILURES` | `2` | Consecutive failures before the server voice pauses |
| `TTS_PAUSE_MS` | `120000` | Pause length before retrying the server voice |
| `LLM_ENABLED` | `0` | Turn the conversation model on. Setting `LLM_API_KEY` with a hosted provider is enough to switch it on |
| `LLM_PROVIDER` | `ollama` (`groq` when a key is set) | `ollama` / `groq` / `openrouter` / `google` / `custom` — fills in URL and model |
| `LLM_URL` | provider default | Any OpenAI-compatible chat-completions URL |
| `LLM_MODEL` | provider default | e.g. `llama-3.3-70b-versatile` (Groq), `gemini-2.0-flash` (Google) |
| `LLM_API_KEY` | empty | Your own key. Free tiers work; the project ships no key and never uses a paid API |
| `CHAT_REPLY_COOLDOWN_MS` | `6500` | Global gap between chat answers |
| `PER_VIEWER_CHAT_COOLDOWN_MS` | `22000` | Per-viewer gap |
| `ALLOW_SIMULATION` | `0` | `1` enables the admin test-event buttons (labelled TEST). Keep 0 on a real stream |
| `DATA_DIR` | `./data` | Admin token, TTS cache, avatar cache |
| `LOG_LEVEL` | `info` | `debug` / `info` / `warn` / `error` |

## 4. Connecting a real LIVE

1. Start the LIVE on TikTok from the account whose chat you want to read (for
   example a phone camera pointed at the screen, or the stream itself).
2. In `/admin`, enter the username (with or without `@`, or paste the profile URL).
3. Press **Connect**. The pill turns green when TikTok accepts the room.
4. Events appear in the event log and on the stage. Gift streaks are merged; join
   bursts are greeted together; likes are aggregated.

If the account is not LIVE, the panel says so in plain language. If TikTok refuses
the signature, the panel says the unofficial connector may need an update — see
`DEPLOYMENT.md` for the signing options. The connector gives up after 45 seconds
with a readable timeout instead of hanging the button.

## 5. Dev mode

```bash
npm run dev
```

Runs the API/connector (`server/index.js --watch`) on port 3000 and Vite on port
5173 with proxies for `/api`, `/avatar`, `/tts` and `/ws`. Open
`http://localhost:5173/` while editing; the production server serves `dist/`, so run
`npm run build` before `npm start` after changing frontend code.

Other scripts:

| Script | Purpose |
| --- | --- |
| `npm test` | 118 automated tests (`node:test`) |
| `npm run preview` | Renders `docs/renders/*.png` with a CPU rasteriser (no GPU needed) |
| `npm run dev:server` | Backend only |
| `npm run dev:client` | Vite only (expects the backend on 3000) |

## 6. Protocol (for integrators)

WebSocket endpoint: `/ws`. JSON frames `{ "t": string, "data"?: object }`.

Server → browser:

| `t` | Payload |
| --- | --- |
| `hello` | `{ version, state, log }` on connect |
| `state` | full show state (status, settings, stats, viewers, feed, speaking, queue, test, tts, llm) |
| `speak` | `{ id, text, audioUrl, estimatedMs, voice, rate, volume, voiceEnabled, mood, gesture, kind, viewer, test }` |
| `speech-cancel` | `{ reason }` — stop audio immediately |
| `gift-burst` | `{ giftName, count, coins, viewer }` |
| `animation` | `{ gesture, mood }` |
| `connector` | connector status |
| `settings` | live settings |
| `memory-cleared` | session memory reset |
| `log` | log entry (admin viewers) |
| `error` | `{ message, code }` |

Browser → server:

| `t` | Payload | Auth |
| --- | --- | --- |
| `hello` | `{ role: 'stage' }` or `{ token }` | token for admin |
| `ping` | — | — |
| `speech-end` / `speech-failed` | `{ id }` | — |
| `settings` | partial settings | token |
| `connect` / `disconnect` | `{ username }` | token |
| `test-say` | `{ text, name }` | token |
| `stop-speech` / `clear-memory` | — | token |
| `animation` | `{ gesture }` | token |
| `test-event` | `{ event }` | token + `ALLOW_SIMULATION=1` |

HTTP admin endpoints (`Authorization: Bearer <token>`): `/api/admin/{login,
connect,disconnect,settings,test-say,test-event,animation,stop-speech,
clear-memory,check-comment}` and `/api/log`. Avatars: `/avatar/:uid`. Audio:
`/tts/:hash.mp3` (hashes only, traversal-safe).

## 7. Troubleshooting

| Symptom | Cause / fix |
| --- | --- |
| Stage says “WebGL could not start” | Browser/GPU blocks WebGL 2. Use Chrome on Android, close heavy tabs, disable “Lite mode” |
| No sound until a tap | Android autoplay policy — tap **Enter the workshop** |
| Voice is robotic | The Edge voice was unreachable and the device voice is speaking; check the panel’s voice line and server logs |
| “Admin password required” | Only when `ADMIN_TOKEN` is set: type it in the panel (stored in `localStorage`) |
| Connect fails: “not LIVE” | Start the LIVE first; the connector only reads an active room |
| Connect fails: signature errors | Unofficial API change; update `tiktok-live-connector`, or configure a signing key as described in `DEPLOYMENT.md` |
| Avatars are coloured initials | TikTok’s signed URL expired or hotlink-blocked; the fallback is intentional. Cached avatars keep working for 10 minutes |
| Text becomes captions only | Voice disabled, `TTS_ENGINE=off`, or the device has no English speech voice |
| `ALLOW_SIMULATION` enabled | Only for testing; events are labelled TEST and the panel hides test buttons when off |

## Optional: real conversational AI (free tier)

The built-in brain answers from a curated knowledge base and never fails. If you
want open-ended conversation, plug in a model — the show still runs if it dies.

### Easiest way: paste the key in the operator panel

No redeploy, no host dashboard, works on a phone.

1. Make a **free** API key (no card needed at the time of writing):
   - Groq — https://console.groq.com/keys ← recommended, fastest. The preset uses
     `openai/gpt-oss-120b`; if Groq retires it, the server notices the 404, asks
     the provider what it still serves, switches and retries by itself.
   - OpenRouter — https://openrouter.ai/keys (pick a `:free` model)
   - Google AI Studio — https://aistudio.google.com/apikey
2. Open `https://<your-app>/admin` (on Render: `https://hakahakac.onrender.com/admin`).
3. In the **Conversation AI** card: pick the provider, paste the key, press **Save**.
   Press **Test the AI** — it should answer in character. Done; he now thinks with
   the model and speaks every line through the same voice and filter as before.
4. Turn it off any time with **Turn off** — the built-in brain takes over again.

The choice is saved on the server's disk (`data/runtime-llm.json`, never in git,
never echoed back by the API — the panel only shows `••••1234`). Render's free
plan has an ephemeral disk, so a **new deploy forgets it**: paste the key again,
or use the environment variables below, which survive deploys.

While configuring, the API is `GET /api/admin/llm` (status + provider list),
`POST /api/admin/llm` (`{provider, apiKey, model, enabled, clearKey}`) and
`POST /api/admin/llm/test` (one real request to the model). All three require the
operator password when `ADMIN_TOKEN` is set — set one before pasting a key on a
public URL.

### Permanent way: environment variables

On the host (Render → **Environment**) set:
```
LLM_PROVIDER=groq
LLM_API_KEY=gsk_...
```
`LLM_URL` and `LLM_MODEL` are filled from the provider preset; override them if
you want a different model. A local Ollama instead: `LLM_ENABLED=1` with
`LLM_URL=http://127.0.0.1:11434/v1/chat/completions`. Then redeploy;
`/api/state` reports `llm.enabled: true` and which provider is in use.

A saved panel choice wins over the environment, so a redeploy on a host with a
persistent disk keeps whatever the operator set last.

What it changes: questions, statements and small talk are answered by the model,
in English, with the viewer's facts and the previous line in context. Every answer is still filtered (profanity, links, out-of-character
text), and the built-in brain speaks whenever the model is slow, down or rejected.

## "Connected, but nothing happens"

The panel shows the truth line under the status: socket frames, decoded messages,
event types and how many events reached Santa. Read it before changing anything.

- **Frames 0 after a minute.** TikTok opened the socket and sends nothing. This is
  the anonymous feed being limited. Fix: paste a `sessionid` cookie from your own
  logged-in TikTok browser session in the panel (TikTok LIVE card → "Nothing is
  arriving?"), or a sign-provider key, then press Connect again. Both are free to
  try and are stored next to the TTS cache.
- **Frames counting, decoded 0.** TikTok changed the message format and the
  library cannot read it. Try the daily update of `tiktok-live-connector`; until
  then this project cannot do more than name the problem.
- **Remember the disk.** On a host with an ephemeral disk (Render free tier) a
  deploy forgets the pasted cookie and the model key; paste them again after it.
  `TIKTOK_SESSION_ID` / `TIKTOK_SIGN_API_KEY` in the environment survive deploys.
- **Decoded counting, "sent to Santa" 0.** The messages arrive with a shape the
  mapper does not know. The log lines "decoded message type" name exactly which
  type is missing from `mapEvent()` in `server/tiktok.js`.
