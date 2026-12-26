# Changelog

## 1.2.3 — the phone reconnects too

The server keeps no disk across a redeploy on the hosting this show runs on, so
the server-side resume from 1.2.2 cannot always survive one. The **phone** can:
when the operator connects (from the stage or the panel), the username is stored
in the device's `localStorage`, and the stage silently retries it whenever it
sees the server offline. An explicit **Disconnect** cancels that for the session.
Together: a deploy now ends with the show reconnecting itself, and the footer
says so while it happens.

**Tests:** 104 automated. A new end-to-end test pushes a decoded
`{ content: … }` chat payload through the connector into the game and asserts it
lands in the feed, so this class of bug cannot come back silently.

## 1.2.2 — the show survives a restart

**Fixed — a deploy silently ended the chat.** Restarting the server (every
deploy, crash or host restart) dropped the TikTok connection and nothing brought
it back, so comments stopped until someone tapped Connect. The connector now
remembers the last LIVE it connected to (timestamped, six hours max, in
`DATA_DIR/tiktok-session.json`) and reconnects on boot. An explicit **Disconnect**
forgets it; a deploy/shutdown keeps it. `TIKTOK_RESUME=0` opts out.

**Added — an honest footer.** When TikTok is not connected the stage now says
“TikTok is not connected — tap TikTok so Santa can read the comments”, instead of
leaving viewers to conclude that Santa is ignoring them.

**Tests:** 102 automated.

## 1.2.1 — comments actually arrive

**Fixed — Santa ignored every comment.** `tiktok-live-connector` 2.6 emits the
*decoded protobuf* `WebcastChatMessage`, where the text lives in `content`. The
mapping only looked at `comment` (the legacy/simplified shape), so every chat
message was thrown away one line before it reached the show — while joins, likes
and shares kept working, which is exactly what it looked like live: viewers,
hearts and join cards, zero comments. The mapper now reads `content`, falls back
to `comment`/`text`, and logs the payload keys at debug level if a future TikTok
change renames the field again.

The same check fixed two more decoded-proto fields that were silently zero:
- **Live viewer count** comes from `WebcastRoomUserSeqMessage.total`, not
  `viewerCount` (the counter read 0 with 37 people in the room).
- **Gift name and value** come from `WebcastGiftMessage.gift.name` /
  `gift.diamondCount`, not `extendedGiftInfo`.

**Added — "Talk to Santa, ask him anything!"** A gold pill under Santa's chin on
the stage, so a viewer knows the comments are the way in. It is HTML over the
canvas (no 3D cost), ignores taps, and honours `prefers-reduced-motion`.

**Tests:** 100 automated (was 98). The connector tests now use the payload the
library actually emits instead of the legacy shape, which is why the regression
was not caught before.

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
