# Testing

This document separates **what was actually executed** from **what still needs a
real deployment**. Nothing here is a made-up result.

## 1. Build environment of record

| Item | Value |
| --- | --- |
| Node.js | v22.22.3 |
| npm | 10.9.8 |
| OS | Linux x86-64 build sandbox |
| Browser / GPU | **none** — no Chromium, no WebGL, headless GL could not be installed |
| TikTok LIVE access | **none** — no account/session available to this build |
| Edge TTS reachability | **blocked** in the sandbox (see §5) |

Because there is no browser in the sandbox, the 3D stage is verified in two ways:
automated geometry/rig tests in Node, and a CPU rasteriser (`scripts/preview.mjs`)
that renders the same scene graph to PNG (`docs/renders/*.png`). Those previews
ignore textures, shadows and tone mapping; they prove composition and silhouette,
not final lighting.

## 2. Automated test suite — 148 tests, all passing

```bash
npm test
# tests 148
# pass 148
# fail 0
# duration_ms 10672
```

Raw output: [`docs/test-run.txt`](test-run.txt).

| File | Tests | What it proves |
| --- | --- | --- |
| `tests/auth.test.js` | 3 | Open mode accepts anyone (no password); a configured token is required and compared exactly; `safeEqual` is length-safe and never throws |
| `tests/moderation.test.js` | 9 | Links/scams/slurs/injection blocked; profanity shown but never repeated; sensitive topics deflected; usernames sanitised; speech text cleaned; avatar hosts restricted |
| `tests/dialogue.test.js` | 12 | 15 real-world intents classified correctly; gift tiers and streak wording; 30 questions yield ≥ 8 distinct answers; no unresolved `{slots}`; Christmas countdown; no answer repeats the line before it; gift thanks stay varied; crowd lines in both languages |
| `tests/game.test.js` | 25 | Event normalisation; blocked comments hidden; chat → one spoken line with audio; AI-off silence but working test button; gift streak merging; joins/follows/shares/subscribes/likes never spoken; likes aggregated without speech; quiet room stays quiet; emergency stop; stop during TTS; settings clamping; memory clear; TEST labelling; connector status; TikTok room totals; a Serbian comment is synthesized as Serbian while an English one stays English; one answer per comment window with the question winning; gibberish never spoken; an insult answered warmly without being repeated; the operator test comment heard immediately |
| `tests/understanding.test.js` | 13 | Language/question/topic detection (English + Serbian), a 21-topic knowledge base, answers really about the subject, unknown questions quoting the question, echo of the viewer's own word, Serbian courtesy lines, legacy intent vocabulary; gibberish vs. quotable comments; insults classified as rudeness; ten Serbian questions landing on the right subject |
| `tests/language.test.js` | 5 | A Serbian comment is recognised and answered entirely in Serbian (`lang: 'sr'`, Serbian-only wording); an English comment stays English; a gift is thanked in the language of the last comment; every reply carries a language; Serbian lines map to `sr-RS-NicholasNeural` while English keeps `en-GB-RyanNeural` |
| `tests/tiktok.test.js` | 11 | Real payload mapping (chat/gift/member/social/follow/share/like/roomUser/streamEnd); profile-picture shapes; username parsing; connect → connected → disconnect; reconnect after a drop; friendly offline error; v2.6 session/signing options; invalid username never hits the network |
| `tests/lipsync.test.js` | 6 | The 1 MB viseme model parses (16 kHz, 80 mels, 22 classes); detector emits ordered viseme events from synthetic audio; text timeline ordering and rate scaling; coarticulation weights bounded; Oculus → rig mapping |
| `tests/llm.test.js` | 8 | Local model off by default; OpenAI-compatible request/response handling; unsafe/AI-sounding output rejected; dead/hanging endpoint degrades to curated replies; provider presets; the model is told the language and the previous line; a statement is answered by the model in Serbian |
| `tests/server.test.js` | 12 | Boots the real HTTP+WS server on an ephemeral port; `/health`, `/api/state`, public `/api/tts-status`; TTS audio served with a real body and Content-Length under `/tts/<hash>.mp3` and `/api/audio` (404 for junk); the one-tap voice test answers with a real line or an honest no, and can test the Serbian voice separately (`?lang=sr`); fingerprinted assets cached for a year while HTML always revalidates; unauthenticated admin rejection; login + settings + gesture; test dialogue/events/stop/clear; avatar SVG fallback and audio 404; admin WS auth, animation and speak frames; root route |
| `tests/ui.test.js` | 12 | The `[hidden]` attribute beats class `display` rules; the fatal overlay ships hidden and has a working reload button; the error message distinguishes WebGL 1 from WebGL 2; no hidden element is styled with `display`; the stage exposes the operator panel and a sound test; the `?diag=1` sound self-test covers decode, media element, device voice and the server probe; the stage exposes a password-free TikTok connect sheet; the operator panel always offers a way back to Santa, and TEST uses the server voice; the call to action sits in the right corner and hides while a caption is on screen; join cards stay small |
| `tests/music.test.js` | 10 | Bell frequencies follow equal temperament from C5; chords wrap the four-chord progression; the melody wraps and never repeats the same step; bell scheduling is ordered, gap-correct and bounded; the ambience stays inert until a gesture unlocks it; event cues are short, ascending, quiet and silent before the audio context exists |
| `tests/stage.test.js` | 7 | Rig exposes jaw/eyes/lids/brows/arms; Santa 35,736 triangles and workshop 27,212 (full scene ~63 k); exactly one shadow-casting light; camera framing at 9:16, 3:4, 16:9 keeps Santa fully in frame; jaw, blink and gestures move the rig; reduced motion stays finite; a NaN mouth value can never freeze or warp the face |

```
Santa          35,736 triangles
Workshop       27,212 triangles
Shadow lights  1
Built stage    2.2 MB (three 576 kB / main 68 kB before gzip)
```

The viseme network was benchmarked separately: **3 s of audio → 36 viseme events in
227 ms** on this CPU (~13× realtime), which is why it can run on a phone alongside
the stage.

## 3. What is simulated (and clearly labelled)

| Area | How it was exercised | Why it is not a real test |
| --- | --- | --- |
| TikTok events | `tests/tiktok.test.js` and `tests/game.test.js` inject payloads in the exact shapes the connector produces | No real LIVE was available; the socket handshake and TikTok-side behaviour remain untested here |
| Admin test buttons | `ALLOW_SIMULATION=1` in `tests/server.test.js` only | In production `ALLOW_SIMULATION=0`; the UI hides test-event buttons and every event carries `test: true` and a TEST badge |
| Voice | Fake TTS object in game tests; real `msedge-tts` code path attempted once and failed (see §5) | Network to Microsoft is blocked in the sandbox |
| Local LLM | Injected `fetch` responses | No local model was running; the adapter is tested, not a model’s quality |
| Rendering | CPU rasteriser `scripts/preview.mjs` | No WebGL, no shadows, no tone mapping, no audio-driven animation in motion |

No claim is made that a TikTok LIVE stream was successfully read during this build.

## 4. Manual acceptance checklist (do this on the real deployment)

Run these in order on a phone and a laptop. Each line is an observable result.

**Stage**
1. Open the HTTPS/LAN URL in Android Chrome, portrait → full-screen workshop, **no
   black bars**, Santa centred, chat at the bottom, nothing over his face — the
   "TALK TO SANTA, ASK HIM ANYTHING!" pill sits in the bottom-right corner.
2. Tap **Enter the workshop** → overlay disappears, ambient animation runs; the
   diagnostic line shows the GPU, quality and voice count.
3. Look at Santa for 30 s → he blinks (occasionally twice), breathes, shifts his
   gaze, the pom-pom and beard sway, fire flickers, snow falls in the window.
4. Rotate the phone → the stage re-frames without stretching (`resize` handler).
5. Lock/unlock the screen → the WebSocket reconnects and the status pill recovers.

**Voice + lips**
6. Admin → **Test dialogue** “Ho ho ho, merry Christmas.” → audio is a deep male
   voice; the mouth opens on vowels, closes on m/p/b, tongue moves; brows lift.
   Panel voice line says “Server voice ready” (or honestly says the device voice is
   in use).
7. Set speed 0.7 and 1.4 → speech slows/quickens and the mouth follows.
8. Turn **Voice off** → captions only, the mouth stays closed.
9. Turn **Lip-sync off** → audio still plays, mouth falls back to amplitude motion.

**Real LIVE**
10. Start a LIVE on a test account; admin → enter username → **Connect** → pill turns
    green with the room.
11. Join with a second account → a join card appears and Santa stays quiet (joins
    are never spoken).
12. Comment a question in English → an English reply within ~2 s, name used
    correctly, no raw links or profanity repeated; a junk comment
    ("1234567890", "AAAAAAAA") produces no speech at all, while "lol" gets a
    laugh and a plain statement gets a reaction.
12b. Ask the same question five times in a row → five different answers.
12b. Comment "zdravo, kako si?" → a **Serbian** reply in Serbian; then "hello
    santa" → an English reply. The voice switches with the language (Serbian uses
    `sr-RS-NicholasNeural`; the device voice on Android is a Serbian RHVoice voice
    when installed).
13. Send a small gift → thank-you; send a repeated gift/streak → **one** merged
    thank-you with the final count; big gift → celebrate animation + excited mood.
14. Tap hearts repeatedly → hearts counter rises; at most one thanks per 25 s.
15. Follow and share → cards and counters only, **silent**.
16. Make the account offline/stop the LIVE → panel shows “The LIVE ended” and the
    stage stays usable.

**Admin**
17. **AI off** → no autonomous speech; **Test dialogue** still speaks.
18. **Emergency stop** while Santa is talking → audio stops instantly, queue empties,
    nothing new starts until the next event.
19. **Clear memory** → viewers/feed reset, the next comment is treated as a first
    meeting.
20. Animation buttons → each gesture visibly plays (wave, laugh, thank, celebrate,
    surprise, think, listen, dance, heart).
21. Wrong token → “That token is not right.”; right token → dashboard.
22. Refresh the stage → state, settings and viewers are restored from the server.
23. Leave the room quiet for 60 s → **nothing** is spoken; only comments and gifts
    produce speech.

**Compatibility**
24. Android Chrome (Honor 8X or similar, 4 GB RAM) → playable frame rate; the
    ticker reports a quality downgrade if the GPU struggles.
25. Desktop Chrome → stage renders and auto-starts after ~1.4 s; `/admin` usable.
26. iOS Safari (optional) → tap-to-start, device voice fallback works.

## 5. Known untested paths (explicit)

- **A real TikTok LIVE connection.** The connector’s lifecycle and payload mapping
  are tested with fakes; the handshake with TikTok is not. This is the most likely
  place for a surprise (signature requirements, region blocks).
- **Microsoft Edge TTS over the network.** In this sandbox the endpoint reset the
  TLS connection:
  `Edge TTS WebSocket error: Client network socket disconnected before secure TLS
  connection was established (code=ECONNRESET)`. The failure was handled as
  designed: one logged warning, `failures: 1`, and the stage falls back to the
  device voice. It must be re-checked on the deployment host.
- **Real-time GPU rendering and animation smoothness**, including shadow quality and
  the automatic downgrade, because no browser/GPU exists here.
- **Audio decoding and lip-sync against a real Edge MP3**, for the same reason.
- **The Serbian voice over the network.** `/api/voice-test?lang=sr` is the check to
  run on the deployment; in this sandbox Edge TTS is unreachable, so only the
  routing (voice, language, cache key) is covered by tests.
- **OBS browser-source capture** (documented, not executed).
- **The Docker image build** — no Docker daemon exists in the sandbox; the
  Dockerfile follows the same `npm ci` / `npm run build` steps that were tested.
- **A local LLM’s personality**, because no model was installed; only the adapter and
  safety filter are tested.

## 6. Re-running everything

```bash
npm ci
npm test                 # 87 tests, ~7 s
npm run build            # must finish with "built in ..."
npm run preview          # optional: regenerate docs/renders/*.png
npm start                # smoke: /health, /api/state, /admin
```

Production smoke commands used for this build:

```bash
curl -s localhost:3000/health
curl -s localhost:3000/api/state
curl -s -o /dev/null -w '%{http_code}\n' localhost:3000/assets/models/viseme-model.bin
# 200
```

When reporting a problem, include the Node version, the browser/GPU line from the
stage splash, the admin event log tail, and whether the device voice or the server
voice was active.
