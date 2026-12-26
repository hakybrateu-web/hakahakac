# Boss Arena — TikTok LIVE boss battle

This repository contains the game project in **[`game/`](game/)**. See its [setup, LIVE connection, simulation, Android and verification guide](game/README.md).

```sh
cd game
npm ci
npm run verify
DEV_SIMULATION=1 DEV_OPEN_CONTROLS=1 npm run dev
```

To run a built game instead, use `npm run build && npm start` inside `game/`. The downloadable game-only source archive is at [`game/releases/hakahakac-boss-arena-game-only-2026-12-26.zip`](game/releases/hakahakac-boss-arena-game-only-2026-12-26.zip). Assets and licences are documented in [`game/ASSET_CREDITS.md`](game/ASSET_CREDITS.md).

Real TikTok LIVE events and Honor 8X hardware performance could not be tested in the sandbox; see [`game/docs/QA.md`](game/docs/QA.md) for the exact verification scope.
