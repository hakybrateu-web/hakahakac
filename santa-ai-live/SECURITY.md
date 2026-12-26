# Security

## Access model

The operator panel and the stage's **TikTok** button are **open by default**. That is
a deliberate choice for a single-person stream: there is no account, no password and
no login screen, so typing a TikTok username is one tap.

Anyone who can reach the port can therefore also change settings, stop speech, send
a test line or connect a different TikTok account. Run the game on a network you
trust, or lock it:

```bash
ADMIN_TOKEN="choose-a-long-password"
```

With `ADMIN_TOKEN` set:

- every `/api/admin/*` route requires `Authorization: Bearer <token>` (or `x-admin-token`),
- every admin WebSocket frame requires the token once per socket,
- the panel shows its login card, and the stage's connect sheet reports
  "Admin password required" instead of connecting,
- the token never appears in `/api/state`, `/health` or `/api/tts-status`.

Do not put the token in a URL or a screenshot. The server compares tokens in
constant time and rate limits login attempts (12 per minute per IP).

## Reporting

This is a hobby project, not a service. If you find a problem, open an issue in the
repository rather than publishing exploit details, and include the version from
`/health`.

## What the server exposes publicly

| Route | Content |
| --- | --- |
| `/health` | version and uptime |
| `/api/state` | show state without the admin password, viewer names included |
| `/api/tts-status` | TTS engine state and last error, no secrets |
| `/tts/*.mp3`, `/api/audio` | generated voice lines |
| `/avatar/:uid` | cached TikTok avatars or a generated SVG |

Viewer names are part of the show and are shown on the stage, so they are public by
design. The session memory the game keeps is per viewer id, lives in RAM only, and
is cleared by "Clear session memory" or a restart.

## Dependencies

`tiktok-live-connector` is AGPL-3.0 and used as a backend library only; the project
itself is AGPL-3.0. `msedge-tts` talks to Microsoft's public read-aloud endpoint with
no account. No API keys, tokens or cookies are bundled with the game.
