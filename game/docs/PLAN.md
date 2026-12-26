# Boss Arena — development plan (2026-12-26)

> Historical planning record: the initial baseline below predates the owner's follow-up request to remove the unrelated website. The restaurant archive and Next starter were subsequently deleted, leaving only the standalone `game/` project and its root README.

## Baseline inspection (before game changes)

- Branch: `arena/c549126a-hakahakac`, base `12ca2ae`. Repository contains an unextracted BEKO restaurant-site ZIP, deployment notes, and a Next starter manifest/config but **no extracted app source and no game**. The original tracked files will be preserved; the new game lives in `game/` so the unrelated archive/starter are not destroyed.
- Reference: vertical stream frame, gunmetal/cyan lit deck, red mechanical boss in upper arena, portrait-linked players below, five compact top damage cards, bottom live feed. Build a responsive 540×960 logical frame and maintain game visibility beneath HUD.

## Research decisions

| Candidate | Finding | Decision |
| --- | --- | --- |
| Phaser 3.90 (`phaserjs/phaser`) | MIT, mature 2D renderer, Canvas fallback | Use for draw/animation; not authoritative for combat. |
| TikTok-Live-Connector 2.6.0 (`zerodytrash/TikTok-Live-Connector`) | AGPL-3.0-only, `TikTokLiveConnection(username)` and `WebcastEvent`/`ControlEvent`; optional gift info. README explicitly cautions that it is unofficial/not production-ready; WebSocket signing uses Euler Stream. | Use **server-side only**, no required paid key. Expose errors and offline status honestly; never claim a guaranteed connection. License our game under AGPL-3.0. |
| `sparklinlabs/superpowers-asset-packs` | Whole repo CC0 per its README and LICENSE.txt. Top-down shooter art is tiny pixel art that clashes with the screenshot; its sound/music files work well. | Download only selected effects and an OGG track; create original game art. Record individual paths in ASSET_CREDITS.md. |
| Tiddybub, Quaternius, larger Kenney collections | Unclear per-file provenance in curated collection; 3D assets add heavy conversion/GPU cost; no need for thousands of unrelated files. | Do not ship unverified/irrelevant art. |
| Vite, `ws`, `tsx` | MIT; small Node/Vite stack and native Node test runner | Use separate Vite client and Node HTTP+WebSocket server, shared TS event/config types. |

Connector v2.6 documentation consulted from its repository: `like.count` is a batch **per-update** count while `like.total` is room-wide (never use it as per-viewer likes); user data is nested under `event.user`; follow is a distinct dispatched event; `gift.repeatCount` is cumulative for streaks, gift diamond count comes from gift metadata. Do not fabricate costs or treat updates as purchases. Browser avatar images must be served through a restricted backend proxy; third-party image hosts/CORS are not under our control.

## Architecture and milestones

1. **Foundation / configuration:** Standalone `game/` package+lock, shared typed protocol, versioned config, dev proxy, docs, scripts. Production Node serves built client, owns TikTok connector and sockets. Test mode **explicitly enabled** with `DEV_SIMULATION=1`; never inject synthetic events in live mode.
2. **Art & mobile presentation:** Original lit-deck background plus rasterized authored SVG player/enemy/boss variants, locally stored CC0 sounds/music, portrait HUD, readable ranking/activity, sound settings and mobile-safe layout. Profile photo fallback is a clearly non-photo frame, not a fabricated identity.
3. **Authoritative gameplay:** Fixed timestep simulation server: per-ID player records, auto targeting/movement, finite projectiles/collisions, enemy AI variants, boss attacks/phase/death/next-level scaling, real HP/damage/kills/deaths, ranked damage; frontend only renders server snapshots, effects and notifications.
4. **LIVE integration/progression:** Creator config UI + server-only connector, status/errors/backoff; normalize distinct LIKE/FOLLOW/GIFT/MEMBER/CHAT; stable IDs, rate limits/dedup, cumulative streak delta, configurable like/follow/gift rewards, persistence; join/chat never silently become likes.
5. **Verification/packaging:** Unit, connector-payload, simulation, integration and HTTP/socket tests; `npm ci`, typecheck, production Vite build, asset-path audit, fresh-server smoke, ZIP from actual project sources. Document LIVE and Android hardware limitations if unavailable.

## Safety/operational limits

- Never pretend simulated inputs came from TikTok. Live mode starts empty; dev mode is labeled and opt-in. Creator controls require a local or configured admin token; public viewers must not control the LIVE connection or simulations.
- Check and bound incoming event fields, avatar URLs, WebSocket clients, concurrent projectiles, effect count, snapshot frequency, and player rendering. Maintain one record per stable TikTok user ID.
- No TikTok authentication secrets in browser. A username-only connection may fail due to upstream changes/signing/region/rate limits; handle this without switching to paid services.
- No actual LIVE room, Android Honor 8X, or CDN avatar fetch is available in the sandbox. Automated local connector-payload tests will be reported separately from genuine network integration/hardware testing.
