# Changelog

## 1.8.1 — every comment is read, and a silent connection is no longer invisible

Santa detected nothing: no viewers, likes, comments or gifts, while the panel said
"connected". Two separate bugs were behind it.

- **The pasted TikTok cookie never reached the socket.** The connector only sends a
  session cookie on the WebSocket when `authenticateWs` is set (2.6 uses its
  anonymous cookie otherwise), so `TIKTOK_SESSION_ID` looked accepted and changed
  nothing. It is now switched on whenever a cookie is configured.
- **A connection that delivers nothing is now named.** `status` reports `silent`
  with a plain-language reason after `TIKTOK_SILENCE_MS` (60 s) instead of
  reporting "connected" forever, and the panel shows proof of life: socket frames,
  decoded messages, event types, and how many events actually reached Santa.
  "TikTok sends nothing" and "we cannot read what TikTok sends" are now different
  messages instead of the same silence.
- **The cookie and a sign key can be pasted in the panel** (`POST
  /api/admin/tiktok-auth`), validated, stored with the other runtime settings and
  used by the next Connect. No Render dashboard needed.
- **Every readable comment is read, in the order it arrived.** Short ones ("ok",
  "nice", "gg", "hi") used to be dropped silently; they now get a short friendly
  English line. Mash, digit spam and links stay silent, because reading them back
  is gibberish.
- Waiting comments are no longer dropped early: `COMMENT_STALE_MS` 45 s → 5 min,
  `COMMENT_BUFFER_MAX` 60 → 300, `PER_VIEWER_CHAT_COOLDOWN_MS` 22 s → 4 s (so a
  viewer who comments twice is not skipped).
- The viewer count from the room snapshot is used at connect, so the stage shows
  how many people are watching before the first event arrives.
- Connector diagnostics listen to the events 2.6 actually emits
  (`websocketData`, `decodedData`, `enterRoom`); the old names were dead code.
  Decoding failures are logged with their reason instead of being swallowed.
- A discarded client has its listeners removed, so a reconnect cannot fire twice.

Tests: **152 pass**.

## 1.8.0 — English only

Serbian was half-working and the mixed output was the bug, so the whole second
language is gone.

- **`server/serbian.js` deleted** (433 lines of Serbian pools: greetings, topics,
  gifts, statements, emoji, letters, courtesy lines).
- Every line is English now: the letter reading, the answer, gift thank-yous and
  the crowd line. `lang` is always `en`.
- `server/understanding.js` lost the Serbian detector, the Serbian keyword
  patterns (topics, questions, social cues), the Serbian stopwords and the
  Serbian insult cues. A comment written in another language is read and
  answered in English - he may still quote the viewer's own words back, because
  that is what reading a letter means.
- The Serbian voice is gone: no `sr-RS-NicholasNeural`, no `TTS_VOICE_SR`, no
  per-language voice picking on the stage - one English voice end to end.
- The model prompt says "always answer in English", with no Serbian instruction.
- `?lang=sr` on the voice test now just tests the Santa voice (`lang: "en"`).
- Docs, `.env.example` and the test suite follow: `tests/language.test.js`
  removed, Serbian assertions replaced with English-only ones, and two new tests
  prove another language gets an English answer and no Serbian leaks into a line.

Tests: **145 pass**.
## 1.7.0 — comments become letters, and silence is a feature

The stream now runs on letters instead of a chat column.

- **The chat column is gone.** A comment arrives as a letter: the envelope slides
  up, the flap swings open, the note shows "Lillyana writes" and the comment
  itself, then Santa **reads it out loud** and answers it. One letter at a time;
  the next one only starts when he is free, so two letters never talk over
  each other.
- The read and the answer are one unit: after the read, the answer skips the
  chat cooldown (it used to jump ahead of the letter it was answering).
- Gifts stay thank-yous and never open a letter.
- **Silence when nothing happens.** Ambient "room" lines are off by default
  (`CROWD_LINES=1` brings them back); joins, likes, follows and shares update the
  stage without a word. No comment, no gift, no talking.
- Caption steps down while a letter is open, so the letter and his words never
  overlap on a phone.
- More material: 12 new English jokes and 8 Serbian ones, four Serbian letter
  reactions, seven English letter framings - and the picker still never repeats
  the previous line.

Tests: **150 pass** (new: one letter per comment, the letter carries the comment
text, the read comes before the answer, gifts open no letter, a quiet room stays
quiet, the stage markup has no chat column).
## 1.6.0 — gifts no longer drown out the chat; the model heals itself

**Why he ignored comments in a real stream.** Gift lines rank above comment lines
in the queue, and a comment could only *enter* that queue while Santa was silent.
In a room that sends gifts constantly he is never silent, so the chat never got a
slot: a 46-second replay with 25 comments and 20 gifts produced **six gift lines
and zero answers**. That is exactly what the stream sounded like.

- A comment is queued even while he is talking; the order is decided when he is
  free, not when the message lands.
- After a gift line, a waiting comment goes next. Gifts keep priority when no
  comment is ready, and a big gift (100+ coins, or a streak) may still jump a
  plain "hi". Same replay: gift, comment, gift, comment.
- A two-letter "hi" / "yo" is a greeting again (it was rejected as too short);
  `gg`, `ok`, `nice` and mash stay silent.
- Fixed a hole in the `age` answers (`,,` in the array) that could hand out an
  empty line, and added a test that walks every hand-written pool for empty
  entries.

**Right to left, the AI.** Groq retired `llama-3.3-70b-versatile` on 2026-08-16,
so every request came back `HTTP 404` and the panel only said "error 404".

- Groq's preset now points at `openai/gpt-oss-120b`, every preset carries
  fallback ids, and `openai/gpt-oss-*` / Qwen 3 get `max_tokens` 600 with
  `reasoning_effort: low` (their thinking spends the completion budget and a
  small budget returns an empty answer).
- If a request fails with 400/404, the server asks the provider `GET /models`,
  picks a model it actually serves (preset order first, then any chat model,
  never whisper/tts/guard), saves the switch and retries once. A future
  retirement heals itself instead of going silent.
- The panel shows the provider's exact error and the model that answered.

Tests: **148 pass** (fair scheduling under a gift flood, self-healing model,
thinking-model budget, no empty slots in any pool, "hi" is answered).
## 1.5.3 — the provider list actually appears

- Fixed an empty dropdown in the *Conversation AI* card. The panel's `api()`
  helper defaults to `POST`, so the status request was a POST with no body: the
  server answered with the status but no provider list, and the picker rendered
  empty. It now asks with `GET`.
- A body-less `POST /api/admin/llm` is treated as a status request: it answers
  with the provider list and changes nothing (previously it re-saved the current
  provider for no reason).
- 143 tests (new: the panel must request the list with `GET`, and a body-less
  POST must not change the saved choice).

## 1.5.2 — the panel points at itself

- The voice line in *Show controls* no longer tells the operator to set
  `LLM_PROVIDER` in the host dashboard; it points at the **Conversation AI**
  card right below it, which is where the key belongs now.
- Fixed a flaky test (the gift thank-you assertion slept a fixed 400 ms while the
  suites run in parallel; it now polls up to 2 s). Three full runs in a row:
  142/142.

## 1.5.1 — set the AI from the panel

- **The conversation model can be configured in the operator panel.** New
  *Conversation AI* card: choose a provider (Groq / OpenRouter / Google AI Studio
  / local Ollama / custom), paste the key, save, test. No redeploy, no host
  dashboard, works on a phone.
- New endpoints: `GET /api/admin/llm`, `POST /api/admin/llm`,
  `POST /api/admin/llm/test`. Password-protected like the rest of the panel, and
  the key is never returned — status shows only `••••1234`.
- The choice is stored in `data/runtime-llm.json` (git-ignored). It wins over the
  environment, so it survives restarts; on hosts with an ephemeral disk a new
  deploy forgets it and the panel says so.
- Provider presets moved to `server/llm-providers.js` so the panel, the server and
  the config read one list (each entry carries its free signup link).
- 142 tests (2 new: panel configuration round-trip without leaking the key, and
  password protection of the new endpoints).

## 1.5.0 — he reads the room again

**The ten-second window is gone.** 1.4.0 was too strict: with speech lasting 5-7 s
and a 10 s window, Santa answered roughly one comment a minute unbroken chat felt
like he only spoke for gifts. Now the scheduler answers **within about a second
when the stage is quiet**, never faster than `COMMENT_GAP_MS` (1.5 s) while chat
is busy, always finishes the line he is on before starting the next, and drops
anything older than 45 s instead of answering it late.

**Statements get a reaction.** A comment that is not a question used to be
silence. Now a real sentence gets a line that reacts to it and asks for more
("Reci mi više o tome", "You have my attention"), a laugh gets a laugh
(`lol`, `hahaha`), an emoji gets a warm line, and only chat filler (`ok`,
`first`, `nice`), mash and number spam stay silent.

**Less repetition, everywhere.**
- Serbian topic answers: 2 → 5-6 per subject (22 subjects), English 3-4 → 6-7.
- Gift thanks: 12-15 lines per tier in English, 10-12 in Serbian, plus an
  optional question back, so a stream of gifts no longer cycles two lines.
- The picker never plays the same line twice in a row, even when it has to
  recycle a pool.
- Follow-up questions are skipped when the answer already ends in a question.

**He is aware of the room.** When six or more comments pile up at once, Santa
answers the crowd itself ("Chat is moving faster than the sleigh tonight") at
most once every two minutes, in the language of the room.

**Real conversational AI is now one environment variable away.** The OpenAI-
compatible client gained provider presets and a much better prompt:
- `LLM_PROVIDER=groq | openrouter | google | ollama | custom`, `LLM_API_KEY`
  (free tiers work; no paid API is required or shipped),
- the model answers questions, statements and small talk (not only "unknown"
  questions), is told to answer **in the comment's language**, sees the viewer's
  facts and the previous line so it does not repeat itself,
- every answer is still filtered before it is spoken, and the built-in brain
  speaks whenever the model is slow, down or out of character.

**Tests.** 140 tests, all passing; new ones for statement/laugh reactions,
answer variety (no immediate repeats), gift variety, crowd lines, the Serbian
language hint to the model and the model answering a statement.

## 1.4.0 — he reads the room every ten seconds

**Comments are presented in windows, not one reply per comment.** Every comment
still appears in the chat column, but Santa now answers **one comment per 10 s
window** (`COMMENT_WINDOW_MS`). A real question about something he knows wins the
window; the freshest comment breaks ties; a viewer he just answered waits 22 s;
the operator's test comment is heard immediately. Nothing is stacked, and a
comment with nothing to answer is never spoken.

**No more gibberish.** The cause was the honest "I do not know" line quoting
whatever was typed — including usernames with digits, keyboard mash and insults.
Now:
- numbers, tag spam and mash (`scarface2 2 1 8 1 9 …`, `AAAAAAAA`, `1234567890`)
  are shown in chat but never spoken,
- only readable questions are quoted back (no URLs, no walls of digits),
- insults (`BLED SI KO KAČKAVALJ`, `glup si`, `mrs` …) are classified as rudeness
  and answered with the warm comeback instead of being repeated,
- short vague questions ("sta je ovo") get silence instead of a pretend answer.

**The brain knows more Serbian.** New subjects so common questions stop falling
into "I don't know": `odakle si`, `jel stvaran`, `ko si ti`, `imas li zenu`,
`jel imas bracu`, `kako letis`, `jel ides u skolu`, `sta radis`, `jesi li umoran`,
`sta si mi doneo` — plus the Serbian hints so they are answered in Serbian.

**The stage is calmer.** Santa's replies no longer duplicate themselves in the
left chat column (they live in the caption and the ticker); the column is viewer
comments only and keeps five rows. Join cards are half the size, two at a time,
gone after 3.4 s. The call-to-action pill is smaller and steps aside while a
caption is on screen, so the two can never overlap.

**Faster repeat loads.** Everything Vite emits under `/assets` is fingerprinted,
so it is now served `immutable` for a year; the stage HTML stays `no-cache` and a
deploy is picked up immediately. `settings.version` and the admin panel report
the real version.

**Tests.** 134 tests, all passing, including new ones for comment windows, junk
silence, insult handling, the test-comment shortcut, the Serbian subject coverage
and the asset cache headers.

## 1.3.1 — he answers in your language

**Serbian comments get Serbian answers.** `server/serbian.js` holds a full set of
Serbian pools — 22 topics with answers and follow-up questions, social lines
(greeting, thanks, love, compliment, goodbye, joke, song, rudeness, small talk),
name and age, gifts by size and streak, and an honest "ne znam" that quotes the
question. A Serbian comment never gets an English body any more; `lang` travels
with every reply, from `analyzeComment()` to the queue to the stage.

**The voice follows the language.** Lines tagged `sr` are synthesized with
`sr-RS-NicholasNeural` (new `TTS_VOICE_SR`, `config.tts.voiceSr`); English lines
keep `en-GB-RyanNeural`. The TTS cache key already includes the voice, so the two
never collide. In the browser fallback, a Serbian line is read with an installed
Serbian voice — RHVoice on Android counts — and `utterance.lang` is set to
`sr-RS` instead of `en-GB`.

**A failed Serbian voice never mutes English.** If the Serbian voice cannot be
synthesized, that one line falls back to the stage voice instead of tripping the
circuit breaker.

**The call to action moved.** "TALK TO SANTA, ASK HIM ANYTHING!" now sits in the
bottom-right corner instead of across Santa's face, and the chat feed stops
short of that corner.

**The Serbian voice can be checked on the deployment.** `/api/voice-test?lang=sr`
synthesizes a Serbian sample with `sr-RS-NicholasNeural`, so "is the Serbian
voice really working here?" has a real answer instead of a guess.

**Small fixes.** `settings.version` reports the real package version, the
understanding test expects a Serbian age in Serbian ("devet"), and there are new
language tests for detection, replies, gift language and voice selection.

## 1.3.0 — he reads the comment, and only speaks when there is one

**Silence unless there is something to react to.** Santa now speaks for exactly
two things: a comment, and a gift. Joins, follows, shares, subscribes and likes
still update the stage, the feed cards and the counters, but never produce a
sentence. The idle chatter feature is gone (setting, admin switch and code), and
so is the like thank-you. A comment that is just "ok", "lol" or an emoji produces
no speech at all, instead of a random Christmas line.

**The brain actually reads the comment.** New `server/understanding.js`:
- language detection (English, Serbian/Bosnian/Croatian, Spanish),
- question shape: what / where / when / why / how / how many / who / yes-no,
- a 22-subject knowledge base (reindeer, presents, food, weather, the workshop,
  age, the nice list, toys, sleigh, chimney, beard, tree, letters, magic, sleep,
  school, family …) with several answers each and a follow-up question,
- the viewer's own word is echoed when it is specific ("pizza?"),
- questions outside the workshop get an honest "I do not know" that quotes the
  actual question, instead of inventing a fact,
- Serbian comments are answered with a Serbian courtesy line first
  ("Zdravo!", "Nema na čemu!", "Srećan Božić!").

The random acknowledgement/name-callout/follow-up filler, the 35 % random reply
to plain statements and the separate legacy intent engine are gone; the same
analysis now drives answers, memory labels and the old intent vocabulary.

**No more fire hiss.** The fireplace noise generator was removed from the
ambience: viewers hear Jingle Bells and Santa, nothing else.

**Tests:** 118 automated (was 104), including a silence contract ("only comments
and gifts are ever spoken"), a "no noise generator" guard and seven tests for the
understanding layer.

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
