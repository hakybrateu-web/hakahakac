# Third-party software and assets

SANTA AI LIVE would not exist without these projects. Their licenses are respected;
full texts are in `LICENSE`, `docs/licenses/`, and next to the vendored files.

## Runtime dependencies

### tiktok-live-connector 2.6.0 — AGPL-3.0-only

- https://github.com/zerodytrash/TikTok-Live-Connector
- © zerodytrash and contributors
- Used unmodified as a runtime dependency (`server/tiktok.js`, loaded with a dynamic
  `import()` so the browser bundle never contains it).
- License text: `LICENSE` and `docs/licenses/AGPL-3.0-tiktok-live-connector.txt`.
- Because the server links this library, the combined work is distributed under
  AGPL-3.0. The complete corresponding source is this project.

### Express 4.22.3 — MIT

- https://github.com/expressjs/express
- © 2009–2014 TJ Holowaychuk, © 2014–2025 Express contributors
- HTTP server and static file serving.

### ws 8.23.4 — MIT

- https://github.com/websockets/ws
- © 2011 Einar Otto Stangvik, © 2013 Arnout Kazemier
- WebSocket server for the stage and admin panel.

### msedge-tts 2.1.1 — MIT

- https://github.com/hs-Coder/msedge-tts (npm: `msedge-tts`)
- © its authors
- Free Microsoft Edge read-aloud client; no account or API key. Used as a
  best-effort server voice with cache and circuit breaker.

## Bundled model and code

### talking-avatar (viseme model + detector pipeline) — MIT

- https://github.com/interviewflowai/talking-avatar
- © 2026 InterviewFlowAI
- Files:
  - `public/assets/models/viseme-model.bin` (unmodified, 1,040,276 bytes)
  - `public/assets/models/vendor-talking-avatar.LICENSE` (MIT text)
  - `vendor-src/visemeModel.ts`, `vendor-src/visemeDetector.ts`,
    `vendor-src/coarticulation.ts`, `vendor-src/resampler.ts` (readable sources)
  - `src/vendor/viseme/*.js` (esbuild output, `.js` import extensions added)
- Changes: module format only (TypeScript → ESM JavaScript). Numerics untouched.
- Training data of the model: LibriTTS-R (CC BY 4.0), used to derive MIT-licensed
  weights; attribution is kept here and beside the model file.

### three.js 0.188.0 — MIT

- https://github.com/mrdoob/three.js
- © 2010–2025 Three.js authors
- WebGL renderer, math, colors, data textures.
- License text: `docs/licenses/MIT-three.txt`.

## Fonts

### Nunito 5.2.6, Cinzel 5.2.6 — SIL Open Font License 1.1

- Distributed by Fontsource (https://fontsource.org), from Google Fonts.
- Bundled locally by Vite; no runtime font download.
- License text: `docs/licenses/OFL-1.1-fonts.txt`.

## Development-only tools

| Package | Version | License | Use |
| --- | --- | --- | --- |
| vite | 7.1.7 | MIT | Build and dev server |
| pngjs | 7.0.0 | MIT | CPU preview renderer (`scripts/`), not shipped |

## Design and code inspiration (no files copied)

- **SlimeTiktok** — https://github.com/oguzhankayan/SlimeTiktok (MIT, © 2026
  oguzhankayan): server-authoritative show design, browser as renderer, split of
  audio vs. text lip-sync.
- **teddytravolta** — https://github.com/klucilla/teddytravolta (MIT, © 2026
  klucilla): free Edge TTS with disk cache/circuit breaker, name sanitisation,
  paced queue and join batching.
- The paid TTS adapters and desktop-only player from those repositories were
  deliberately not used.

## User-supplied asset

- `docs/reference/santa-reference.jpg` — provided by the project owner as
  the visual reference for Santa. It is stored for documentation/model comparison
  only, is never rendered on the stage, and is not served by the web server.

## License summary

| Layer | License |
| --- | --- |
| This project (combined distribution) | **AGPL-3.0** |
| Own code, if the AGPL connector is removed | may be relicensed MIT by the owner |
| three, talking-avatar, Express, ws, msedge-tts, Vite, pngjs | MIT |
| Fonts | OFL-1.1 |

See `docs/LICENSES.md` for the obligations that matter when you deploy this.
