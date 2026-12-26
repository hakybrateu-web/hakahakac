# Boss Arena — TikTok LIVE boss battle

The complete 9:16 game is in **[`game/`](game/)**. See its [setup, LIVE connection, simulation, Android and verification guide](game/README.md).

```sh
cd game
npm ci
npm run verify
DEV_SIMULATION=1 DEV_OPEN_CONTROLS=1 npm run dev
```

The existing restaurant-site archive, deployment files and unrelated Next.js starter configuration were preserved. Root package scripts still refer to that starter, **not** to the game; run game commands from `game/`. The game's separate [`ASSET_CREDITS.md`](game/ASSET_CREDITS.md) records artwork and licences. Real TikTok LIVE events and Honor 8X hardware performance could not be tested in the sandbox; see [`game/docs/QA.md`](game/docs/QA.md) for precise verification status.
