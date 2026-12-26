# Changelog

## 1.1.0 — publishable

**No more password.** The operator panel opens straight up and the stage has a
**TikTok** button with a username field, so connecting a LIVE is one tap.
`ADMIN_TOKEN` still exists and locks everything when set; the default is open.
See [SECURITY.md](SECURITY.md).

**Fixed**
- The fatal overlay used to cover the whole stage on every device: `.fatal`
  (`display: grid`) outranked `[hidden]`. A global `[hidden]` rule now wins.
- Voice lines were served from `/tts/<hash>.mp3`; some hosting proxies answer
  **403** to that path, which silenced Santa and left the phone voice as the only
  fallback. Audio is now also served from `/api/audio?id=<hash>`, with correct
  `Content-Length`, and the stage tries both before falling back.
- The face could freeze or warp when a mouth value arrived as `NaN`: every frame is
  now sanitised, and a speech object that never ends is released after 26 s.
- `speechSynthesis` is resumed before each utterance and a refused utterance no
  longer wedges the queue.

**Added**
- Workshop ambience (pad, bell melody, fireplace) and join/gift/like cues, all
  synthesised with WebAudio, muted with the speaker button.
- A **TEST** button for a chime plus one spoken line, and `?diag=1` for an on-screen
  sound self-test (AudioContext, server MP3, media element, device voice).
- `/api/tts-status` (public) with `?probe=1` for a real synthesis test.
- 85 automated tests (was 65).

## 1.0.0

First complete build: procedural 3D Santa and workshop, server-authoritative show
director, free Edge voice with lip-sync, TikTok LIVE connector, admin panel, Docker
image and documentation.
