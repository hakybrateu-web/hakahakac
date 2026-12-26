# File & asset reuse inventory

This inventory was written **before** implementation and updated afterwards with
what was actually used. Everything listed as “reused” is present in this project
with its license; everything else is original code written for SANTA AI LIVE.

Research method: the repositories were cloned into a throw-away directory, their
`package.json`, license files, source tree and asset folders were inspected, and
only then was the architecture chosen. Nothing was copied from a repository whose
license could not be verified.

## 1. Repositories inspected

| Repository | License | What it is | Verdict |
| --- | --- | --- | --- |
| [zerodytrash/TikTok-Live-Connector](https://github.com/zerodytrash/TikTok-Live-Connector) | **AGPL-3.0-only** | Unofficial TikTok LIVE event client (Node) | **Used** as the only live-event source |
| [interviewflowai/talking-avatar](https://github.com/interviewflowai/talking-avatar) | **MIT** | Browser lip-sync from raw audio, MIT viseme model | **Used** (model + detector pipeline) |
| [klucilla/teddytravolta](https://github.com/klucilla/teddytravolta) | **MIT** | TikTok-driven 3D character overlay with free Edge TTS | **Patterns only**, no files copied |
| [oguzhankayan/SlimeTiktok](https://github.com/oguzhankayan/SlimeTiktok) | **MIT** | Self-hosted, server-authoritative Three.js TikTok game | **Patterns only**; paid TTS adapters rejected |
| mainza-ai/projectdome | — | Listed in the brief | **Not accessible** (repository not found) |

Other dependencies were chosen for permissive licenses: Three.js (MIT), Express
(MIT), ws (MIT), Vite (MIT), msedge-tts (MIT), pngjs (MIT), Fontsource Nunito and
Cinzel (SIL OFL-1.1). Full texts and obligations: [LICENSES.md](LICENSES.md),
[../THIRD_PARTY.md](../THIRD_PARTY.md).

## 2. Reused files

| File in this project | Source | License | Changes |
| --- | --- | --- | --- |
| `public/assets/models/viseme-model.bin` | talking-avatar `model/viseme-model.bin` | MIT (weights; trained on LibriTTS-R, CC BY 4.0) | none (1,040,276 bytes) |
| `public/assets/models/vendor-talking-avatar.LICENSE` | talking-avatar `LICENSE` | MIT | none |
| `vendor-src/visemeModel.ts`, `visemeDetector.ts`, `coarticulation.ts`, `resampler.ts` | talking-avatar `src/*.ts` | MIT | kept as readable source for auditability, not bundled |
| `src/vendor/viseme/*.js` | compiled from `vendor-src` with esbuild | MIT | relative imports given `.js` extensions for native ESM |

The viseme model exposes 22 phoneme classes (`sil, aa, O, E, I, U, PP, FF, TH, DD,
kk, CH, SS, nn, RR, …`). `src/lipsync/mouth.js` maps the model’s Oculus-style
weights onto the procedural jaw, lips, tongue and brows. The coarticulation layer
(onset ramps, closure handling) is used as-is.

## 3. Patterns learned (no files copied)

| Source | Pattern adopted | Why it mattered |
| --- | --- | --- |
| SlimeTiktok `src/server/*` | Server-authoritative show; browser as a thin renderer; admin actions through a token-protected API | A slow phone must never decide who is thanked |
| SlimeTiktok `src/web/audio.ts`, `lipsync.ts` | Separate “audio speech” and “text timeline” paths | MP3 can be analysed; `speechSynthesis` cannot |
| SlimeTiktok `bridges/normalize` | Map connector payloads into one internal event shape before use | Testable without TikTok |
| teddytravolta `src/tts.js` | Free Edge TTS with disk cache, circuit breaker, plain-language status | Keeps the voice free and honest when the endpoint fails |
| teddytravolta `src/moderation.js` | Name sanitisation (emoji/links stripped, fallback “friend”), no-repeat guard | Usernames are user input and must never be read raw |
| teddytravolta `src/queue.js`, `fila-politica.js` | Pacing/queue discipline, batched joins, per-viewer cooldowns | Prevents a wall of speech and duplicate greetings |

## 4. Rejected on purpose

| Source | Component | Reason |
| --- | --- | --- |
| SlimeTiktok | `voice.ts` paid adapters (fal.ai, ElevenLabs, OpenAI TTS) | Task requires free-only; no paid keys |
| teddytravolta | `player.js` / ffplay audio and OBS websocket control | Desktop-only; must run in an Android browser |
| teddytravolta | `overlay/index.html` layout as-is | Rebuilt for a real 3D stage, not a 2D overlay |
| SlimeTiktok | HDRI environment and CC0 prop models | Adds download weight and a look that is not the reference Santa; replaced by procedural workshop matching the photo |
| Any repo | Rigged Santa GLB | None exists under a compatible license; a generic reindeer/roach model would violate “same Santa as the photo”. Santa is modelled procedurally. |
| Any repo | Simulated viewers / fake gifts | The finished game must use real LIVE events only; tests use injectable fakes that are never enabled in production (`ALLOW_SIMULATION=0`) |

## 5. Original work (authored for this project)

- `src/santa/geo.js`, `model.js`, `rig.js`, `animate.js` — Santa geometry, rig,
  gestures, blink, gaze, breathing, springs (built from the reference photo).
- `src/scene.js` — workshop, lighting, snow, fire, garland, camera framing.
- `src/voice.js`, `src/lipsync/{textTimeline,mouth,session}.js` — audio chain,
  phoneme timeline, mouth blending (the model itself is the MIT file above).
- `server/{game,dialogue,lines,moderation,tts,tiktok,llm,config,log,index}.js` —
  director, conversation, moderation, voice cache, connector lifecycle, optional
  local model, HTTP/WS server.
- `index.html`, `admin.html`, `src/{ui,net,main,admin}.js`, `styles.css`,
  `admin.css` — portrait stage UI and operator panel.
- `scripts/{dev,preview,softrender}.mjs` — dev runner and the CPU preview renderer
  used in this sandbox.
- `tests/*.test.js` — 65 automated tests.

## 6. Asset permissions summary

| Asset | Origin | Permission |
| --- | --- | --- |
| Santa reference photo (`docs/reference/santa-reference.jpg`) | Provided by the project owner | Used as visual reference only; not rendered on the stage and not served publicly |
| Viseme model (`viseme-model.bin`) | talking-avatar, MIT | Redistributable with copyright notice (`public/assets/models/vendor-talking-avatar.LICENSE`) |
| Fonts (Nunito, Cinzel) | Fontsource, SIL OFL-1.1 | Bundled with license in `docs/licenses/OFL-1.1-fonts.txt` |
| Textures | Generated at runtime (`THREE.DataTexture`) | Original, no license needed |
| All other geometry | Generated at runtime | Original |

No asset was downloaded from a stock site, no texture/HDRI/model is hotlinked,
and nothing is fetched from a CDN at runtime.
