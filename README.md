# SANTA AI LIVE

A self-hosted, free-to-run 3D Santa show for TikTok LIVE: procedural three.js
Santa, a reindeer workshop stage, AI chat replies, voice + lipsync, gift and
join reactions, and an admin panel to run the stream.

The whole project lives in [`santa-ai-live/`](santa-ai-live/README.md).

## Quick start

```bash
cd santa-ai-live
npm ci
npm run build   # required on a fresh clone (Render/Docker do it for you)
npm start       # stage: http://localhost:3000  admin: http://localhost:3000/admin
```

The admin token is printed at startup and stored in `santa-ai-live/data/admin-token.txt`.

## Docs

- [Setup](santa-ai-live/docs/SETUP.md)
- [Deployment](santa-ai-live/docs/DEPLOYMENT.md)
- [Testing](santa-ai-live/docs/TESTING.md)
- [Licenses / third party](santa-ai-live/THIRD_PARTY.md)

## License

AGPL-3.0 — see [`santa-ai-live/LICENSE`](santa-ai-live/LICENSE).
