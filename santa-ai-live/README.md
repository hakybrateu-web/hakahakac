# SANTA AI LIVE

A complete, self-hosted **3D TikTok LIVE game**: Santa Claus sits in his Christmas
workshop, and real viewers drive the show. Joins, comments, hearts, gifts, follows
and shares from a real TikTok LIVE arrive through `tiktok-live-connector`, a
server-side director decides what Santa says, a free voice speaks the line, and a
real-time 3D face moves its mouth to the actual audio.

Santa is built procedurally in Three.js from the attached photo reference (face,
beard, glasses, red suit, proportions) — **not** a picture on a plane, not an
imported cartoon, and not a renamed copy of another game.

![The workshop stage](docs/renders/stage-portrait.png)

| Reference photo | Modelled Santa (CPU preview) |
| --- | --- |
| ![reference](docs/reference/santa-reference.jpg) | ![face](docs/renders/santa-face-wide.png) |

> The images above are rendered by `scripts/preview.mjs`, a CPU rasteriser used
> because this build sandbox cannot run a browser/WebGL. It ignores textures,
> shadows, firelight and tone mapping, so the real stage is warmer and richer.
> See [docs/TESTING.md](docs/TESTING.md) for exactly what was and was not run.

---

## Quick start

Requirements: **Node.js 20.11+** (tested on Node 22), npm, and a machine that stays
online while you stream. A phone is not used for computation — the phone is only a
browser.

```bash
cd santa-ai-live
npm ci                 # exact dependency tree from package-lock.json
npm run build          # builds dist/ (stage + admin panel)
npm start              # http://0.0.0.0:3000
```

1. Open `http://<server-ip>:3000/` — on Android Chrome (Honor 8X class), portrait.
2. Tap **Enter the workshop** once so Android allows audio.
3. Tap the **TikTok** button in the top bar, type the username you are live from and
   press **Connect**. No password, no login: the panel is open by default.
   (The same controls are in `/admin`, which the **⚙** button opens.)
4. Start the LIVE from the TikTok app first — the connector reads that LIVE's chat
   and gifts, it does not publish video.

Anyone who can reach the port can control the show. On a public network, set
`ADMIN_TOKEN` and the panel asks for that password again — see
[SECURITY.md](SECURITY.md).

For a real stream, keep `ALLOW_SIMULATION=0` (default). The admin panel's
“test event” buttons only appear when simulation is explicitly enabled, and every
simulated event is labelled **TEST** on screen and in the panel.

Full instructions: **[docs/SETUP.md](docs/SETUP.md)** ·
security: **[SECURITY.md](SECURITY.md)** ·
changelog: **[CHANGELOG.md](CHANGELOG.md)** ·
deployment: **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)** ·
tests: **[docs/TESTING.md](docs/TESTING.md)**.

---

## What the show does

**Live TikTok source** (`server/tiktok.js`)
- Username connect / disconnect / status / automatic reconnect with backoff.
- Handles joins, comments, gifts (including gift streaks), likes, follows, shares,
  subscribes, viewer count and stream end.
- Real usernames, nicknames and profile pictures; avatars are downloaded, cached on
  disk and proxied, with a generated initial-avatar fallback when TikTok's signed
  URL expires or blocks hotlinking.
- All payload mapping lives in `mapEvent()` and is unit-tested against the shapes
  the connector actually returns. The connector emits **decoded protobuf**
  messages, so chat text is `content` (not `comment`), viewer count is `total`,
  and gifts carry a `gift` catalog object; legacy shapes still map as a fallback.

**Director** (`server/game.js`)
- Server-authoritative queue: priority + pacing, so the browser can be slow without
  changing who is thanked.
- **A comment is a letter.** It slides onto the stage as an envelope, the flap
  opens, the note is shown with the viewer's name, and Santa reads it out loud
  before he answers it - one letter at a time, never two voices at once.
- **Comments are read like a host reads chat.** Santa answers within about a
  second when the stage is quiet, and never faster than `COMMENT_GAP_MS` (1.5 s)
  while chat is busy; he finishes a line before starting the next, and comments
  older than 45 s are dropped instead of answered late. A real question about
  something he knows wins the slot, the freshest comment breaks ties, and a
  viewer he just answered waits 22 s.
- **Statements get a reaction.** A real sentence that is not a question gets an
  answer that reacts and asks for more; a laugh gets a laugh; an emoji gets a
  warm line. Only filler (`ok`, `first`, `nice`), mash and number spam stay
  silent. When six or more comments pile up, he answers the crowd itself, in the
  language of the room.
- **No gibberish.** Numbers, keyboard mash and username-plus-digits spam are
  shown in chat but never read back; insults get a warm comeback instead of being
  repeated; only readable questions are quoted in an honest "I do not know".
- **No repetition.** 5-7 answer variants per subject in both languages, 10-15
  lines per gift tier, and the picker never plays the same line twice in a row.
- **Santa speaks only for comments and gifts** — nothing else, ever. Joins,
  follows, shares, subscribes and likes update the stage and the counters but are
  never spoken, and there are no idle or unprompted lines. A comment that has no
  question and no recognisable subject is left alone rather than answered with
  filler.
- **He reads the comment.** `server/understanding.js` detects the language
  (English, Serbian/Bosnian/Croatian, Spanish), the question shape
  (what/where/when/why/how/yes-no) and the subject from a 22-topic knowledge base
  (reindeer, presents, food, the sleigh, chimneys, the beard, school, family …).
  The answer is built for that subject, can echo the viewer's own word ("pizza?"),
  and asks a follow-up about the same thing. A question outside the workshop gets
  an honest "I do not know" that quotes the question back, instead of a random
  Christmas line.
- **He answers in the language of the comment.** A Serbian comment gets a Serbian
  reply with Serbian pools (`server/serbian.js`) and the Serbian neural voice
  `sr-RS-NicholasNeural`; an English comment gets an English reply and
  `en-GB-RyanNeural`. The language follows the comment word for word — no
  English sentence after a Serbian opener. If the server voice is unavailable the
  browser speaks the line with a voice for that language (on Android, a RHVoice
  Serbian voice is used automatically when installed).
- Emergency stop, clear memory, AI on/off, voice on/off, volume, speed and voice
  selection, all live from the admin panel.
- Session memory per viewer (returning viewer, last topic, counts) with a visible,
  clearable store.

**Brain** (`server/dialogue.js`, `server/lines.js`, `server/llm.js`)
- Free, local, rule/intent-based conversation with hundreds of hand-written lines:
  greetings, jokes, songs, wishes, reindeer, workshop, age, the Nice List, food,
  weather, thanks, goodbyes and honest deflections for questions Santa cannot know.
- No repetition within a session; no paid API, no API key, no trial.
- Gift lines never take over the show: after a thank-you a waiting comment is
  answered next, so a room that gifts constantly still gets its chat read.
- Optional real model for open conversation — Groq / OpenRouter / Google AI Studio
  free tiers or a local Ollama — **switched on from the operator panel**: pick a
  provider, paste the key, save. Off by default, every answer filtered, and the
  curated brain speaks whenever the model is slow, down or out of character.

**Voice** (`server/tts.js`, `src/voice.js`, `src/lipsync/*`)
- Server voice: Microsoft Edge read-aloud through `msedge-tts` — free, no account,
  deep male `en-GB-RyanNeural`, MP3 cache, timeout, circuit breaker and honest
  status. When it is unreachable the show keeps talking with Android's own voice.
- Real lip-sync: the MP3 is decoded with WebAudio and read by the vendored MIT
  viseme network (22 visemes, 1 MB, 13× faster than realtime on this CPU), blended
  with a spectral amplitude fallback for weak phones. For `speechSynthesis`, a
  phoneme timeline corrected by the engine's word-boundary events drives the mouth.
- Background music (`src/music.js`): **Jingle Bells** on tuned bells over a soft
  C–F–C–G pad, all synthesised with WebAudio — no noise generators, so there is no
  fireplace hiss under the voice. The tune was
  published in 1857 and is public domain, and it is stored in the source as note
  numbers — no audio files, no attribution, no licence to buy. It ducks under
  Santa's voice, follows the mute button, pauses when the tab is hidden, and
  resumes in time instead of dumping a burst of overdue notes.
- A **TEST** button in the footer plays a chime and one spoken line, so “no sound”
  can be diagnosed in one tap (device volume vs. voice engine).
- Event cues (join, gift, like) are synthesised too, quiet under the voice.
- `/api/tts-status` (public, no secrets) and a **Test the server voice** button in
  the admin panel report whether this host can synthesise at all — with
  `?probe=1` doing a real synthesis, so a blocked Edge voice is visible instead of
  silent.
- Voice lines are published under two addresses — `/tts/<hash>.mp3` and a
  suffix-free `/api/audio?id=<hash>` — because some hosting proxies answer 403 to
  media paths; the stage tries both, then a media element, then the device voice.
- `?diag=1` on the stage URL opens an on-screen sound self-test (AudioContext
  state, server MP3 download + WebAudio decode, `<audio>` element, device voice,
  one real Santa line) — designed for phones without devtools. If WebAudio refuses
  a valid MP3, playback automatically falls back to a media element that still
  drives the mouth through an analyser.

**3D stage** (`src/scene.js`, `src/santa/*`)
- Santa: coat, fur, beard with scalloped curls, glasses, eyes with lids, jaw,
  mouth cavity, teeth, tongue, hat and pom-pom, buckle, boots — all procedural.
- Workshop: chair, fireplace with flames/glow, decorated tree with lights and star,
  shelves, presents, candy canes, wreath, garland, a snowing window, warm key light
  plus rim light, fire flicker, drifting camera.
- Mobile budget: one shadow-casting light, instanced decorations, procedural
  textures (no image downloads), pixel-ratio cap (1.5/1.15/1.0 by quality),
  dynamic resolution (0.62–1.0, see [docs/PERFORMANCE.md](docs/PERFORMANCE.md)),
  automatic quality downgrade if FPS drops, background-tab render pause and
  `prefers-reduced-motion` support.

**Portrait stage UI** (`index.html`, `src/ui.js`, `src/styles.css`)
- Full-screen 9:16, safe-area aware, no black bars.
- A gold call to action in the bottom-right corner — **TALK TO SANTA, ASK HIM
  ANYTHING!** — that steps aside while a caption is on screen, so neither Santa's
  face nor his words are ever covered. Join cards are small pills (two at a time),
  and the left column is viewer comments only; Santa's lines live in the caption
  and the ticker.
- Brand/status, live viewer strip with avatars, hearts/gifts/viewers counters,
  join cards, gift bursts, Santa captions, the opened letter with TEST badges, ticker,
  mute and sound test, plus a **TikTok** button that opens a username sheet with
  Connect / Disconnect and live status — no password required.
- Tap-to-start gate satisfies Android's audio autoplay rules.

**Admin panel** (`admin.html`, `src/admin.js`)
- Token login (per-message and per-socket auth), connection pill and message.
- Username field, Connect, Disconnect, reconnect status, Resync.
- AI on/off, voice on/off, lip-sync on/off, volume, speed, TTS engine, device voice.
- Test dialogue with a name, test comment, test events (only with simulation on).
- Animation buttons: wave, laugh, thank, celebrate, surprise, think, listen, dance,
  heart.
- Emergency stop, clear session memory, event log (live over WebSocket), metrics.
- Voice/brain status written in plain language, including when the server voice is
  paused after failures.

**Backend / frontend split**
- Browser renders and speaks; it never talks to TikTok and never needs a key.
- The Node server owns the connector, the director, the voice cache and the admin
  API. WebSocket protocol is documented in `docs/SETUP.md`.
- No dependency on Arena's preview environment; no CDN, no remote fonts, no runtime
  downloads. All assets are local (fonts bundled at build time).

---

## Project layout

```
santa-ai-live/
├── server/            Node backend (no browser APIs)
│   ├── index.js       HTTP + WebSocket, static dist, avatar/TTS routes, admin auth
│   ├── game.js        show director: queue, pacing, memory, settings
│   ├── dialogue.js    intent classification + conversation composition
│   ├── lines.js       the hand-written line library
│   ├── moderation.js  comment safety, name cleaning, speech text clean-up
│   ├── tiktok.js      connector lifecycle + payload mapping
│   ├── tts.js         free Edge voice, cache, circuit breaker
│   ├── llm.js         optional local OpenAI-compatible model (off by default)
│   ├── auth.js        open-by-default access rules (optional ADMIN_TOKEN)
│   ├── config.js      env configuration
│   └── log.js         ring-buffer logger used by the admin panel
├── src/               Browser stage
│   ├── main.js        boot, socket, voice, render loop, settings
│   ├── scene.js       workshop, camera, lights, environment animation
│   ├── santa/         procedural Santa geometry, rig, animation
│   ├── lipsync/       viseme timeline + audio-driven mouth
│   ├── vendor/viseme/ compiled MIT lip-sync model (TypeScript sources in vendor-src)
│   ├── voice.js       audio chain and fallbacks
│   ├── music.js       workshop ambience + event cues (WebAudio)
│   ├── diag.js        ?diag=1 on-screen sound self-test
│   ├── ui.js          stage HUD
│   ├── net.js         WebSocket + REST client
│   └── admin.js       operator panel
├── SECURITY.md        access model, what the server exposes publicly
├── CHANGELOG.md       1.3.0 changes
├── public/assets/     viseme model + license
├── scripts/           dev runner, CPU preview renderer
├── tests/             node:test suites (87 tests)
├── docs/              setup, deployment, testing, licenses, reuse inventory
├── dist/              built stage (regenerate with npm run build)
├── admin.html, index.html, vite.config.js
├── package.json, package-lock.json
├── .env.example
└── THIRD_PARTY.md
```

## Honest limitations

- **TikTok-Live-Connector is unofficial and AGPL-3.0.** TikTok can change its
  internals at any time; a connector update may be required. Because the server
  imports it, the combined distribution is AGPL-3.0 (see `LICENSE` and
  `THIRD_PARTY.md`). No real LIVE connection was possible in the build sandbox, so
  live-TikTok behaviour is documented but not claimed as tested here — all
  connector logic is covered by simulated-payload tests.
- **Edge TTS is an unofficial free endpoint.** In the build sandbox its host was
  unreachable, and the game correctly fell back (one logged failure). On a normal
  server it usually works; if it does not, the device voice takes over. No paid
  voice service is used anywhere.
- The optional local LLM is never shipped and never required; with it off the
  game is fully functional.
- Browsers without WebGL 2 show a clear error card instead of a broken stage.

## Credits

Santa is modelled from the user's reference photo. Lip-sync model and viseme
pipeline: [talking-avatar](https://github.com/interviewflowai/talking-avatar) (MIT).
Connector: [TikTok-Live-Connector](https://github.com/zerodytrash/TikTok-Live-Connector)
(AGPL-3.0). Patterns and free-voice approach informed by
[teddytravolta](https://github.com/klucilla/teddytravolta) (MIT) and
[SlimeTiktok](https://github.com/oguzhankayan/SlimeTiktok) (MIT). Full inventory:
[docs/REUSE-INVENTORY.md](docs/REUSE-INVENTORY.md).

License: **AGPL-3.0** (see [LICENSE](LICENSE) and [THIRD_PARTY.md](THIRD_PARTY.md)).
