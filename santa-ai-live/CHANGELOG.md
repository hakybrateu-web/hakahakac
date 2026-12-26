# Changelog

## 1.2.0 — reacts, runs smoother, plays Jingle Bells

**Santa only speaks when there is something to react to.** Joins still appear as
feed cards, but they are no longer spoken, and the unprompted idle lines are
gone. He reads and answers comments and thanks likes and gifts. Both behaviours
can be brought back by the operator: two switches in the admin panel, or
`GREET_JOINS=1` / `IDLE_CHATTER=1` in the environment.

**Music is now a real Christmas song.** The old random bell pattern is replaced
by **Jingle Bells** (James Lord Pierpont, 1857 — public domain) played on tuned
bells over a C–F–C–G pad. It is stored as note numbers in `src/music.js` and
synthesised with WebAudio, so there is no audio file, no download and no licence
to clear. Tempo 116 BPM, 33-second verse, looping; it ducks under Santa's voice.

**Smoother on phones.**
- Lower pixel-ratio caps (1.5 / 1.15 / 1.0) — fill rate is what limits a phone GPU.
- Dynamic resolution between 62 % and 100 %: two slow 2-second windows shrink the
  buffer, six fast ones grow it back. The ticker reports the change.
- The render loop stops when the tab is hidden and restarts on return.
- Music no longer schedules a burst of overdue notes after the tab returns.
- Policy lives in `src/perf.js` and is unit-tested; see
  [docs/PERFORMANCE.md](docs/PERFORMANCE.md).

**Tests:** 97 automated (was 89).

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
