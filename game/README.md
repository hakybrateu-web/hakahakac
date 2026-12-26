# BOSS ARENA — TikTok LIVE interactive game

A portrait sci-fi boss arena driven by **real LIVE audience events**. Phaser 3 renders the arena; a Node 22 server owns combat, TikTok event handling, progression, WebSockets and avatar caching. Browser clients cannot submit damage, gifts or player spawns. There is no selectable test mode or browser event-injection control.

> **Live compatibility notice:** TikTok-Live-Connector 2.6.0 is unofficial, uses a third-party WebSocket signing service, and explicitly warns that it is not a production-ready API. This game uses its username-based connection with **no paid API key**. TikTok or the signer can change, block or rate-limit connections. No genuine LIVE room was accessible in the development sandbox, so actual LIVE delivery and Honor 8X frame rate remain **unverified**. The status UI reports errors rather than displaying a fake connection. The connector's upstream licence has additional Section 7 permissions/exceptions; [asset and dependency credits](ASSET_CREDITS.md) distinguish those from this project's standard AGPL-3.0-only licence.

## Quick start

```sh
cd game                    # from the repository root
npm ci                     # Node 22+; lockfile is included
npm run verify             # types, 30 automated tests, production build, asset audit
npm run dev                # LIVE-only development server; begins idle
```

Open `http://localhost:3000` on the same device. `PORT=...` changes the port; the HTTP server binds `0.0.0.0`. `npm run dev` sets `NODE_ENV=development` internally. It always starts on an **empty LIVE standby screen**: the boss is idle until an operator connects a broadcasting creator, and a saved battle does not advance while offline. No audience activity is generated at startup.

### Live connection

1. Start the server with `npm run dev`, or run `npm run build && npm start` for a production build. On the **same device**, open `http://localhost:3000` (or `http://127.0.0.1:3000`), tap the gear, enter the creator's **TikTok username** (with or without `@`), and tap **CONNECT TO LIVE**. No operator key or TikTok password is needed for a direct localhost browser **when the server has no `ADMIN_TOKEN` configured**; the creator must actually be broadcasting.
2. **For a temporary hosted preview only**, if you want to control it through its remote preview URL using **just a username**, explicitly enable open controls when starting that preview:
   ```sh
   ALLOW_REMOTE_USERNAME_ONLY=1 npm start
   ```
   The remote settings screen hides the operator key and warns that **anyone who can open the preview URL can switch or disconnect the LIVE creator**. Do not share the URL or use this mode for a public broadcast. Unset the flag when the preview ends. This controls the game's API access, not TikTok network availability: the server still needs to reach TikTok/signing services to receive genuine events.
3. For a **publicly reachable deployment** with protected remote controls, instead set a private operator key of at least 12 characters:
   ```sh
   ADMIN_TOKEN='set-your-own-long-random-operator-key' npm start
   ```
   Enter that same key in the browser's operator field: when `ADMIN_TOKEN` is configured, **all** LIVE controls require it, including localhost. The key is **game access control**, not a TikTok credential. Never share or commit it. Do not combine `ADMIN_TOKEN` with `ALLOW_REMOTE_USERNAME_ONLY=1`. A reverse proxy should preserve the external Host/forwarding headers for same-origin checks. Even if it disguises a visitor as localhost, it cannot bypass a configured key; **without** a key, do not proxy the server to outsiders unless you explicitly intend open preview controls.
4. Watch the status: **CONNECTING**, **LIVE**, **RECONNECTING** or **CREATOR OFFLINE**. The backend subscribes to LIKE, FOLLOW, GIFT, MEMBER and CHAT before connecting. It reconnects with bounded backoff. Switching creators checkpoints each audience separately under `game/data/creators/`.
5. Screen-share the browser/arena into the creator's TikTok LIVE if desired. This application does **not** create or broadcast a TikTok video stream itself.

`npm start` serves the built Vite client and the API on one port. `ws(s)://<same-host>/ws` is used automatically. A static web host alone cannot run the Node connector or gameplay server. For Internet viewers, put this Node server behind an HTTPS reverse proxy supporting WebSocket upgrades and persistent storage; outside a short-lived preview, protect remote operator controls with `ADMIN_TOKEN`.

### If a broadcasting creator does not connect

A `CONNECT TO LIVE` request only starts the server-side connection attempt; it is **not** proof the TikTok stream was reached. Check the message in the settings window, the connection strip or `/api/status`. The top badge changes to **NETWORK ERROR** when the server cannot reach TikTok. That means the room-ID lookup failed before the connector could tell whether the creator is LIVE. Do not interpret that as an offline creator, and do not buy a signing key to fix a blocked network. The hosted Arena preview encountered this TLS failure on 2026-12-26 even while a creator reported being LIVE; running the Node game on your own device or a host that can actually reach TikTok has a different network path. If it still fails on your local server, capture the exact status detail and server error to diagnose that environment separately. This application does not require a TikTok password or a paid API.

### Android-only workflow

In Termux on Android: install Node.js and Git using Termux's package manager, clone the repository, `cd hakahakac/game`, run `npm ci && npm run build`, then run `npm start`. Open `http://localhost:3000` in Android Chrome on the same device and enter only the LIVE creator username. No desktop authoring program is needed; all generated PNGs are already included. `@resvg/resvg-js` and esbuild publish Android ARM binaries for optional rebuilding. Termux and the browser must remain running, and device power management can suspend background servers; a reliable external **Node host** is recommended for long broadcasts. This workflow was not physically tested on the Honor 8X.

To force Canvas rendering on an unstable WebGL browser, append `?renderer=canvas`. Phaser AUTO chooses Canvas when WebGL is unavailable. Tap the speaker to unlock sound (mobile autoplay rules); music and effects sliders are independent.

## Offline verification (no in-game test controls)

`npm test` checks combat and LIVE event parsing with deterministic unit fixtures and an injected mock connector **inside the Node test runner**, without contacting TikTok. These fixtures never reach the running game. The shipped server has no synthetic-pilot seeding or event/defeat injection API; unsupported API routes return 404. A connected LIVE creator is required for gameplay on the real server.

## Actual rules

| Trigger | Server-authoritative result |
| --- | --- |
| First LIKE batch from a unique TikTok numeric user ID | One fighter, 100 HP, Arc Pistol, portrait if available, automatic target/combat. Repeated likes upgrade **that** fighter, not spawn duplicates. A gift also deploys its sender; a follow alone does not. |
| Total likes 51 / 101 / 201 / 501 / 1001 | Damage / fire rate / max HP / plasma evolution / elite weapon respectively. A batch crossing several thresholds grants each once. Edit `shared/config.ts` to rebalance. |
| FOLLOW | Persist even before a fighter is spawned; once only: rifle minimum, +75 max HP, heal and +35 base damage. A pre-like follow creates a dormant record, then first like deploys it already upgraded. |
| GIFT with a known value | Actual `giftId`, received name and **gift metadata diamondCount × terminal repeatCount** select temporary boost (1+), ion (10+), cannon (100+), Omega (1000+); an event actually named Rose also fires a radial special. These are diamond metadata tiers, **not cash prices**. Streakable gifts are rewarded once at `repeatEnd=1`; cumulative updates are never summed. Unpriced gifts produce no invented value-based reward. Verified `giftId` overrides can be added to `shared/config.ts`; none are guessed by default. |
| MEMBER / CHAT | Activity feed, never implicit fighter spawn. |
| Boss defeated | Hit damage is capped at remaining HP; rank reflects only real damage to enemies/bosses. Surviving fighters earn permanent armor and full repair; all participants level up and unlock the next weapon tier. After 3.5 s, the next boss and an enemy wave arrive. Levels continue beyond six. |

Six boss art/attack/movement families (later levels cycle upgraded variants), six enemy types with melee/ranged/strafe AI, finite projectiles with real collision/damage, deaths and timed redeploys, top-five ranking, hit/death/upgrade effects and CC0 sound/music are included. `bossStats()` scales HP sublinearly with active party size. Combat advances in 30 Hz fixed timesteps **only while the LIVE connector is connected**; WebSocket snapshots broadcast at 12 Hz and Phaser interpolates to display refresh rate. Budgets: 28 active enemies, 280 projectiles, 72 rendered fighters (additional participants remain in server-side combat/records), 36 pooled spark effects, 85 decoded 64×64 portrait textures, 5 simultaneous SFX.

## Repository layout

```
game/
  art-source/          full-resolution original arena + editable SVGs
  client/              Phaser client, 9:16 HUD, local assets/fonts/audio
  server/src/          authoritative engine, LIVE bridge, normalizer, avatar proxy, HTTP/WS
  shared/              typed protocol and tuneable balance
  scripts/             art rebuild and import/asset audit
  tests/               combat, v2.6 payload fixtures, mock connector, HTTP/WS/security
  docs/                plan, QA and limitations
  ASSET_CREDITS.md      per-file provenance and licences
  LICENSE               AGPL-3.0-only (connector-compatible)
```

This repository now contains only Boss Arena: the self-contained `game/` project and a short game-only README at the root. The game has its own package lockfile. **Run npm commands inside `game/`.**

## Downloadable repository ZIP

The separately supplied Arena download `game/releases/hakahakac-boss-arena-game-only-2026-12-26.zip` is generated **after commits** from the repository's tracked files, not from a mockup or a fresh scaffold. It is intentionally ignored by Git rather than committed as a generated binary. It contains only the game project, its source art, lockfile, tests, docs and the game-only root README. The old website archive and starter files are not included. It also excludes `.git`, `node_modules`, runtime `data/` and generated `dist/`. To reproduce from the repository root:

```sh
mkdir -p game/releases
git archive --format=zip --prefix=hakahakac/ HEAD -o game/releases/hakahakac-boss-arena-game-only-2026-12-26.zip
```

Extract the ZIP and run `cd hakahakac/game && npm ci && npm run verify` before launch.

## Verification and privacy

`npm run verify` runs typechecking, automated tests, production build and an asset-path/magic-byte audit. Tests use **synthetic v2.6-shaped fixtures and an injected mock connector**; the connector itself is instantiated without a network request. Headless Chromium mobile-viewport runs verified idle render, rankings, controls, Canvas fallback and username-only browser/API wiring on localhost and an opt-in remote-host simulation. None of these checks is evidence of a real TikTok room, the hosted Arena reverse proxy or physical Honor 8X performance. See `docs/QA.md` for exact test scope.

Saved creator files contain TikTok IDs, usernames, progression and the last received avatar URL. Protect `data/`, do not commit it, and delete a creator's file when retention is no longer appropriate. Avatar responses are fetched only from an allowlist of TikTok-related HTTPS CDN hosts with a 256 kB size cap and 30-minute bounded cache; failed/expired avatars show a local helmet silhouette. If TikTok uses an unrecognized CDN, update the allowlist after verification rather than enabling an open URL proxy.

There is no official TikTok affiliation or guaranteed uptime. No TikTok login, paid API or subscription is required by this code, but a future connector/signing policy change may make username-only connections unavailable. See [ASSET_CREDITS.md](ASSET_CREDITS.md) and [LICENSE](LICENSE).
