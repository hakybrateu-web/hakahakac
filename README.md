# Boss Arena — TikTok LIVE boss battle

This repository contains only the game project in **[`game/`](game/)**. See its [setup, LIVE connection, Android and verification guide](game/README.md).

```sh
cd game
npm ci
npm run verify
npm run dev                  # LIVE-only; waits for an authorized creator connection
```

To run a built game instead, use `npm run build && npm start` inside `game/`. The game-only source ZIP is supplied separately as an Arena download; it is intentionally not committed to Git. You can regenerate it using the [packaging instructions](game/README.md#downloadable-repository-zip). Assets and licences are documented in [`game/ASSET_CREDITS.md`](game/ASSET_CREDITS.md).

Real TikTok LIVE events and Honor 8X hardware performance could not be tested in the sandbox; see [`game/docs/QA.md`](game/docs/QA.md) for the exact verification scope.
