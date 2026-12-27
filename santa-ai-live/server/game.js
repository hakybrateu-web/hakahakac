// The show director. It owns the session state, decides what Santa says and when,
// and keeps the voice queue from ever talking over itself.
//
// Server-authoritative on purpose (the pattern used by SlimeTiktok, MIT): the
// browser only renders what this module decides, so a slow phone never changes
// who gets thanked or what Santa remembers.
import crypto from 'node:crypto';
import path from 'node:path';
import { checkComment, sanitizeName, safeAvatarUrl } from './moderation.js';
import { createDialogue, classify } from './dialogue.js';
import { speakable } from './moderation.js';
import { logger } from './log.js';
import { VERSION } from './config.js';

const FEED_MAX = 70;
const TOPIC_LABELS = {
  reindeer: 'my reindeer', food: 'the food', weather: 'the snow', workshop: 'the North Pole',
  age: 'my age', mrs_claus: 'Mrs Claus', elves: 'the elves', naughty: 'the nice list',
  santa_real: 'whether I am real', gift: 'the presents', toys: 'the toys', sleigh: 'the sleigh',
  chimney: 'the chimneys', beard: 'the beard', tree: 'the tree', letters: 'the letters',
  magic: 'the Christmas magic', sleep: 'Christmas Eve', school: 'school', family: 'family',
  time: 'Christmas', name: 'my name',
};

/** Turn an already-mapped connector/admin event into the single shape the game uses. */
export function normalizeEvent(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const type = String(raw.type || raw.kind || '').toLowerCase();
  const allowed = ['chat', 'gift', 'follow', 'share', 'like', 'join', 'subscribe', 'viewer_count', 'stream_end', 'like_batch'];
  if (!allowed.includes(type)) return null;
  const u = raw.user || {};
  const uniqueId = String(u.uniqueId || u.userId || raw.uniqueId || '').trim();
  if (type !== 'viewer_count' && type !== 'stream_end' && !uniqueId) return null;
  const event = {
    type,
    ts: Number(raw.ts) || Date.now(),
    test: !!raw.test,
    user: {
      uniqueId,
      nickname: String(u.nickname || u.nickName || u.uniqueId || uniqueId).slice(0, 60),
      avatarUrl: safeAvatarUrl(u.avatarUrl || u.profilePictureUrl || null),
      isModerator: !!u.isModerator,
      isSubscriber: !!u.isSubscriber,
    },
  };
  if (type === 'chat') {
    event.text = String(raw.text || raw.comment || '').slice(0, 400);
    if (!event.text.trim()) return null;
  }
  if (type === 'gift') {
    event.giftName = String(raw.giftName || raw.giftId || 'gift').slice(0, 40);
    event.giftId = raw.giftId ? String(raw.giftId) : null;
    event.count = Math.max(1, Math.min(100000, Number(raw.count || raw.repeatCount) || 1));
    event.coins = Math.max(0, Math.min(1000000, Number(raw.coins || raw.diamondCount) || 0));
    event.streakId = raw.streakId ? String(raw.streakId) : null;
    event.streakEnd = raw.streakEnd !== undefined ? !!raw.streakEnd : true;
  }
  if (type === 'like' || type === 'like_batch') {
    event.count = Math.max(1, Math.min(100000, Number(raw.count || raw.likeCount) || 1));
    if (raw.totalLikeCount !== undefined && raw.totalLikeCount !== null) {
      const total = Number(raw.totalLikeCount);
      if (Number.isFinite(total) && total >= 0) event.totalLikeCount = Math.min(1000000000, Math.round(total));
    }
  }
  if (type === 'viewer_count') event.viewerCount = Math.max(0, Number(raw.viewerCount) || 0);
  return event;
}

export function createGame({ config, tts, llm = null, broadcast = () => {} }) {
  const dialogue = createDialogue({ config });
  const viewers = new Map();
  const feed = [];
  const queue = [];
  const spokenHistory = [];
  const settings = {
    aiEnabled: true,
    voiceEnabled: true,
    volume: 0.9,
    rate: 1,
    voiceName: '',
    ttsEngine: config.tts.engine, // auto | edge | browser | off
    lipSync: true,
    subtitles: true,
  };
  const status = {
    connector: 'offline', // offline | connecting | connected | error
    username: '',
    message: '',
    since: null,
    roomId: null,
  };
  const stats = { likes: 0, gifts: 0, coins: 0, comments: 0, follows: 0, shares: 0, joins: 0, spoken: 0, viewersSeen: 0 };
  let speaking = null; // { id, text, viewerId, until }
  // Last few spoken kinds: a room that keeps sending gifts used to drown out
  // every comment, because gift lines outrank them in the queue.
  const recentKinds = [];
  let letterSeq = 0;
  const announcedLetters = new Set();
  let lastSpeechEnd = 0;
  let lastChatReply = 0;
  // Comments are collected here and presented to Santa in windows, so he reads
  // the room every ~10 s instead of answering every single message.
  const commentBuffer = [];
  let lastCommentReplyAt = 0;
  let lastSpokenText = '';
  let lastCrowdAt = 0;
  let lastGiftAt = 0;
  let lastStateAt = 0;
  let seq = 0;
  let epoch = 0; // bumped by every stop/flush so an in-flight TTS cannot start afterwards
  const timers = new Set();
  const pendingGift = new Map(); // streakId -> {event, timer}
  const pendingLikes = new Map(); // uniqueId -> {count, timer, viewer}
  const cooldowns = new Map(); // uniqueId -> last chat reply ts

  function later(fn, ms) {
    const t = setTimeout(() => {
      timers.delete(t);
      try {
        fn();
      } catch (err) {
        logger.error('game', 'timer failed', { error: String(err) });
      }
    }, ms);
    timers.add(t);
    return t;
  }

  function clearTimer(t) {
    if (!t) return;
    clearTimeout(t);
    timers.delete(t);
  }

  // ------------------------------------------------------------------ viewers
  function viewerFor(user, { test = false } = {}) {
    const id = user.uniqueId;
    let v = viewers.get(id);
    const now = Date.now();
    if (!v) {
      v = {
        uniqueId: id,
        nickname: user.nickname || id,
        displayName: sanitizeName(user.nickname || id),
        sayName: null,
        avatarUrl: user.avatarUrl || null,
        avatarKey: safeAvatarUrl(user.avatarUrl) ? crypto.createHash('sha1').update(id).digest('hex').slice(0, 16) : null,
        firstSeen: now,
        lastSeen: now,
        returning: false,
        likes: 0,
        gifts: 0,
        coins: 0,
        comments: 0,
        greeted: false,
        test,
        memory: { lastIntent: null, lastTopic: null, chatCount: 0, facts: [] },
      };
      viewers.set(id, v);
      stats.viewersSeen++;
    } else {
      if (user.nickname && user.nickname !== v.nickname) v.nickname = user.nickname;
      if (user.avatarUrl) v.avatarUrl = user.avatarUrl;
      if (now - v.lastSeen > 120000) v.returning = true;
    }
    v.lastSeen = now;
    v.displayName = sanitizeName(user.nickname || v.nickname || id);
    // Usernames with digits are read badly; a readable nickname is preferred.
    v.sayName = /[a-z]{3,}/i.test(v.displayName) ? v.displayName.replace(/\d+/g, '').trim() || v.displayName : '';
    v.test = v.test || test;
    return v;
  }

  function avatarFor(v) {
    if (!v?.avatarKey) return null;
    const name = encodeURIComponent(v.displayName || v.nickname || '');
    return `/avatar/${encodeURIComponent(v.uniqueId)}?k=${v.avatarKey}&n=${name}`;
  }

  function topViewers(limit = 24) {
    return [...viewers.values()]
      .sort((a, b) => b.lastSeen - a.lastSeen)
      .slice(0, limit)
      .map((v) => ({
        uniqueId: v.uniqueId,
        nickname: v.nickname,
        displayName: v.displayName,
        avatar: avatarFor(v),
        likes: v.likes,
        gifts: v.gifts,
        coins: v.coins,
        returning: v.returning,
        lastSeen: v.lastSeen,
      }));
  }

  function pushFeed(entry) {
    const item = { id: ++seq, ts: Date.now(), ...entry };
    feed.push(item);
    if (feed.length > FEED_MAX) feed.shift();
    return item;
  }

  function state() {
    return {
      now: Date.now(),
      status: { ...status },
      settings: { ...settings },
      stats: { ...stats, viewersNow: Number.isFinite(status.viewers) ? status.viewers : viewers.size },
      viewers: topViewers(),
      feed: feed.slice(-45),
      speaking: speaking ? { id: speaking.id, text: speaking.text } : null,
      queue: queue.length,
      test: [...viewers.values()].some((v) => v.test),
      tts: tts ? tts.status() : { engine: 'browser', ready: false },
      llm: llm ? llm.status() : { enabled: false },
      simulation: config.allowSimulation,
      version: VERSION,
    };
  }

  function emitState(force = false) {
    const now = Date.now();
    if (!force && now - lastStateAt < 240) return;
    lastStateAt = now;
    broadcast({ t: 'state', data: state() });
  }

  // ------------------------------------------------------------------- queue
  function enqueue(item, { force = false } = {}) {
    if (!settings.aiEnabled && !force) return false;
    if (!item || !item.text) return false;
    if (queue.length >= config.maxQueue) {
      // Keep the show responsive: low priority lines become captions only.
      const lowest = queue.reduce((a, b, i) => (b.priority < queue[a].priority ? i : a), 0);
      if (queue[lowest].priority >= item.priority) {
        pushFeed({ kind: 'santa-caption', text: item.text, viewer: item.viewerLabel || null, test: item.test });
        emitState(true);
        return false;
      }
      const [dropped] = queue.splice(lowest, 1);
      pushFeed({ kind: 'santa-caption', text: dropped.text, viewer: dropped.viewerLabel || null, test: dropped.test });
    }
    const id = ++seq;
    queue.push({ id, createdAt: Date.now(), ...item });
    queue.sort((a, b) => b.priority - a.priority || a.createdAt - b.createdAt);
    return true;
  }

  function estimateMs(text) {
    const words = text.split(/\s+/).filter(Boolean).length;
    return Math.round(650 + words * 380 * (1 / Math.max(0.5, settings.rate)));
  }

  async function speakNext() {
    if (speaking || !queue.length) return;
    const now = Date.now();
    if (now - lastSpeechEnd < config.replyCooldownMs) return;

    // Pick the best item that is still allowed by its cooldown.
    const allowedIndex = [];
    for (let i = 0; i < queue.length; i++) {
      const item = queue[i];
      if (!settings.aiEnabled && item.kind !== 'test') continue;
      if (item.kind === 'chat' && !item.followUp) {
        if (now - lastChatReply < config.chatReplyCooldownMs) continue;
        const cooldown = cooldowns.get(item.viewer?.uniqueId) || 0;
        if (now - cooldown < config.perViewerChatCooldownMs) continue;
      }
      allowedIndex.push(i);
    }
    if (!allowedIndex.length) return;

    // Fairness: after a gift, a waiting comment goes next. Gifts keep their
    // priority whenever no comment is ready, and a big gift (100+ coins or a
    // streak) may still jump a plain comment.
    let giftRun = 0;
    for (let i = recentKinds.length - 1; i >= 0 && recentKinds[i] === 'gift'; i--) giftRun++;
    const chatIndex = allowedIndex.find((i) => queue[i].kind === 'chat');
    const topIndex = allowedIndex[0];
    let pickIndex = topIndex;
    if (chatIndex !== undefined && giftRun >= 1 && (queue[topIndex].priority || 0) < 94) pickIndex = chatIndex;

    const chosen = queue[pickIndex];
    queue.splice(pickIndex, 1);
    if (chosen.kind === 'chat') {
      lastChatReply = now;
      if (chosen.viewer?.uniqueId) cooldowns.set(chosen.viewer.uniqueId, now);
    }

    // The stage opens the envelope at the same moment he starts reading it, so a
    // letter never hangs on screen long before its own words.
    if (chosen.letterMeta && !announcedLetters.has(chosen.letterMeta.id)) {
      announcedLetters.add(chosen.letterMeta.id);
      if (announcedLetters.size > 40) announcedLetters.delete(announcedLetters.values().next().value);
      broadcast({ t: 'letter', data: chosen.letterMeta });
    }

    const id = chosen.id;
    const myEpoch = epoch;
    let audioUrl = null;
    let audioMeta = null;
    if (settings.voiceEnabled && settings.ttsEngine !== 'off' && tts) {
      try {
        audioMeta = await tts.synthesize(chosen.text, { lang: chosen.lang || 'en' });
        if (audioMeta) audioUrl = audioMeta.url;
      } catch (err) {
        logger.warn('game', 'tts failed, falling back to the browser voice', { error: String(err && err.message) });
      }
    }
    // Stop / clear / AI-off may have happened while the TTS request was in flight.
    if (myEpoch !== epoch || (!settings.aiEnabled && chosen.kind !== 'test')) return;

    const durationMs = Math.max(1200, audioMeta?.estimateMs || estimateMs(chosen.text));
    // Same bytes under a suffix-free URL: some hosts' proxies answer 403 to .mp3
    // even though the app would serve it, so the stage gets a second address.
    const audioAlt = audioUrl
      ? audioMeta?.file
        ? `/api/audio?id=${path.basename(audioMeta.file, '.mp3')}`
        : audioUrl.replace(/^\/tts\//, '/api/audio?id=').replace(/\.mp3$/, '')
      : null;
    speaking = { id, text: chosen.text, viewerId: chosen.viewer?.uniqueId || null, until: Date.now() + durationMs + 6000 };
    recentKinds.push(chosen.kind || 'chat');
    while (recentKinds.length > 4) recentKinds.shift();
    lastSpokenText = chosen.text;
    stats.spoken++;
    broadcast({
      t: 'speak',
      data: {
        id,
        text: chosen.text,
        audioUrl,
        audioAlt,
        estimatedMs: durationMs,
        lang: chosen.lang || 'en',
        voice: settings.voiceName || null,
        rate: settings.rate,
        volume: settings.volume,
        voiceEnabled: settings.voiceEnabled,
        mood: chosen.mood || 'warm',
        gesture: chosen.gesture || 'talk',
        kind: chosen.kind,
        source: chosen.source || null,
        letter: chosen.letter || null,
        viewer: chosen.viewer || null,
        test: !!chosen.test,
      },
    });
    pushFeed({
      kind: 'santa',
      text: chosen.text,
      viewer: chosen.viewer ? { uniqueId: chosen.viewer.uniqueId, nickname: chosen.viewer.displayName || chosen.viewer.nickname } : null,
      audio: !!audioUrl,
      test: !!chosen.test,
    });
    emitState(true);
    // Safety net: if the stage never confirms, do not stay muted forever.
    later(() => {
      if (speaking && speaking.id === id) endSpeech(id, 'timeout');
    }, durationMs + 8000);
  }

  function endSpeech(id, reason = 'done') {
    if (!speaking || (id && speaking.id !== id)) return;
    const wasId = speaking.id;
    speaking = null;
    lastSpeechEnd = Date.now();
    if (reason !== 'skip') logger.debug('game', 'speech ended', { id: wasId, reason });
    emitState(true);
    setTimeout(() => {
      speakNext().catch((err) => logger.error('game', 'speakNext failed', { error: String(err) }));
    }, config.timings.speechTailMs);
  }

  function emergencyStop() {
    epoch++;
    queue.length = 0;
    commentBuffer.length = 0; // comments waiting for their window go too
    speaking = null;
    lastSpeechEnd = Date.now();
    broadcast({ t: 'speech-cancel', data: { reason: 'emergency' } });
    pushFeed({ kind: 'system', text: 'Speech stopped by the operator.' });
    emitState(true);
  }

  // ---------------------------------------------------------------- ingestion
  function noteMemory(viewer, intent) {
    if (!intent) return;
    viewer.memory.lastIntent = intent;
    if (TOPIC_LABELS[intent]) viewer.memory.lastTopic = intent;
  }

  function respond(kind, viewer, payload, opts = {}) {
    const line = dialogue.forEvent(kind, viewer, payload, opts);
    if (!line) return;
    enqueue({
      ...line,
      kind: kind === 'idle' ? 'idle' : kind === 'gift' ? 'gift' : kind,
      viewer: viewer
        ? { uniqueId: viewer.uniqueId, nickname: viewer.nickname, displayName: viewer.displayName, avatar: avatarFor(viewer) }
        : null,
      viewerLabel: viewer ? viewer.displayName : null,
      test: !!viewer?.test,
    });
  }

  function ingest(raw) {
    const evt = normalizeEvent(raw);
    if (!evt) return { ok: false, reason: 'invalid_event' };
    const busy = queue.length >= 5;

    if (evt.type === 'viewer_count') {
      status.viewers = evt.viewerCount;
      emitState();
      return { ok: true };
    }
    if (evt.type === 'stream_end') {
      status.connector = 'offline';
      status.message = 'The LIVE ended.';
      broadcast({ t: 'connector', data: { ...status } });
      emitState(true);
      return { ok: true };
    }

    const viewer = viewerFor(evt.user, { test: evt.test });

    if (evt.type === 'join') {
      // Seen, counted, shown as a card - never spoken. Santa speaks only when a
      // comment needs answering or a gift needs thanking.
      stats.joins++;
      pushFeed({ kind: 'join', viewer: { ...mini(viewer), returning: viewer.returning }, test: evt.test });
      emitState();
      return { ok: true, viewer: viewer.uniqueId };
    }

    if (evt.type === 'follow') {
      stats.follows++;
      viewer.memory.followed = true;
      pushFeed({ kind: 'follow', viewer: mini(viewer), test: evt.test });
      emitState();
      return { ok: true };
    }

    if (evt.type === 'share') {
      stats.shares++;
      pushFeed({ kind: 'share', viewer: mini(viewer), test: evt.test });
      emitState();
      return { ok: true };
    }

    if (evt.type === 'subscribe') {
      pushFeed({ kind: 'subscribe', viewer: mini(viewer), test: evt.test });
      emitState();
      return { ok: true };
    }

    if (evt.type === 'gift') {
      stats.gifts += evt.count;
      stats.coins += evt.coins;
      viewer.gifts += evt.count;
      viewer.coins += evt.coins;
      pushFeed({
        kind: 'gift',
        viewer: mini(viewer),
        gift: { name: evt.giftName, count: evt.count, coins: evt.coins },
        test: evt.test,
      });
      lastGiftAt = Date.now();
      const key = `${viewer.uniqueId}:${evt.giftId || evt.giftName}:${evt.streakId || 'x'}`;
      const prev = pendingGift.get(key);
      if (prev) {
        clearTimer(prev.timer);
        prev.event.count += evt.count;
        prev.event.coins += evt.coins;
        prev.event.streakEnd = evt.streakEnd;
      }
      const entry = prev || { event: { ...evt, count: evt.count, coins: evt.coins }, timer: null };
      pendingGift.set(key, entry);
      const flush = () => {
        clearTimer(entry.timer);
        pendingGift.delete(key);
        const e = entry.event;
        respond('gift', viewer, { giftName: e.giftName, count: e.count, coins: e.coins }, { busy });
        broadcast({ t: 'gift-burst', data: { giftName: e.giftName, count: e.count, coins: e.coins, viewer: mini(viewer) } });
        emitState(true);
      };
      if (evt.streakEnd) entry.timer = later(flush, config.timings.giftFlushMs);
      else entry.timer = later(flush, config.timings.streakFlushMs);
      emitState();
      return { ok: true };
    }

    if (evt.type === 'like' || evt.type === 'like_batch') {
      // TikTok's room total is authoritative when present; otherwise accumulate.
      if (evt.totalLikeCount !== undefined) stats.likes = Math.max(stats.likes, evt.totalLikeCount);
      else stats.likes += evt.count;
      viewer.likes += evt.count;
      const pending = pendingLikes.get(viewer.uniqueId) || { count: 0, timer: null, viewer };
      pending.count += evt.count;
      pending.viewer = viewer;
      clearTimer(pending.timer);
      pending.timer = later(() => {
        pendingLikes.delete(viewer.uniqueId);
        const batch = pending.count;
        broadcast({ t: 'likes', data: { uniqueId: viewer.uniqueId, count: batch, total: stats.likes } });
        emitState();
      }, config.timings.likeBatchMs);
      pendingLikes.set(viewer.uniqueId, pending);
      emitState();
      return { ok: true };
    }

    if (evt.type === 'chat') {
      stats.comments++;
      viewer.comments++;
      viewer.memory.chatCount++;
      const verdict = checkComment(evt.text);
      if (!verdict.allowed) {
        pushFeed({ kind: 'comment', viewer: mini(viewer), text: evt.text, hidden: true, reason: verdict.reason, test: evt.test });
        emitState();
        return { ok: true, filtered: verdict.reason };
      }
      const cleanText = speakable(verdict.text, 220);
      pushFeed({ kind: 'comment', viewer: mini(viewer), text: cleanText, test: evt.test });
      if (settings.aiEnabled) {
        const { intent } = classify(verdict.text);
        noteMemory(viewer, intent);
        const line = dialogue.forChat(viewer, verdict.text, verdict);
        // Remember the language of the last comment: gift thank-yous answer in it.
        if (line?.lang) viewer.memory.lang = line.lang;
        if (line) {
          commentBuffer.push({
            viewer,
            mini: mini(viewer),
            text: verdict.text,
            line,
            intent,
            safeOnly: !!verdict.safeOnly,
            noRepeat: !!verdict.noRepeat,
            at: Date.now(),
            test: !!evt.test,
          });
          if (commentBuffer.length > config.commentBufferMax) commentBuffer.shift();
          // The operator's own test comment should not wait for its turn.
          if (evt.test) presentComments({ force: true });
        }
      }
      emitState();
      return { ok: true };
    }

    return { ok: false, reason: 'unhandled' };
  }

  function mini(v) {
    return {
      uniqueId: v.uniqueId,
      nickname: v.nickname,
      displayName: v.displayName,
      avatar: avatarFor(v),
      returning: v.returning,
    };
  }

  /**
   * One comment per window, chosen the way a host scans chat: a real question
   * about something he knows beats a plain "hi", the freshest wins ties, and a
   * viewer who was just answered waits.
   */
  function pickComment(now) {
    while (commentBuffer.length && now - commentBuffer[0].at > config.commentStaleMs) commentBuffer.shift();
    let best = -1;
    let bestScore = -Infinity;
    for (let i = 0; i < commentBuffer.length; i++) {
      const entry = commentBuffer[i];
      const id = entry.viewer.uniqueId;
      if (now - (cooldowns.get(id) || 0) < config.perViewerChatCooldownMs) continue;
      const line = entry.line;
      let score = line.priority || 70;
      score += Math.max(0, 12 - (now - entry.at) / 1000); // fresh comments win
      if (line.ask || (line.text || '').includes('?')) score += 1;
      if (entry.test) score += 30; // the operator's own test comment must be heard
      if (score > bestScore) {
        bestScore = score;
        best = i;
      }
    }
    return best;
  }

  /**
   * Hand Santa one comment when he is free to answer it: at once on a quiet stage
   * (after a short settle so a burst of messages becomes one answer), and never
   * faster than `commentGapMs` while chat is busy. Nothing stacks up.
   */
  function presentComments({ force = false } = {}) {
    if (!settings.aiEnabled || !commentBuffer.length) return;
    if (queue.some((q) => q.kind === 'chat')) return; // one comment line at a time
    // A comment may be queued while Santa is still talking: speakNext decides the
    // order, and that is where a waiting comment beats the next gift line. Gating
    // this on silence is what let a gifting room starve the chat.
    const now = Date.now();
    // A burst of comments gets a moment to arrive, so Santa answers one of them
    // instead of the first one that happened to land.
    if (!force && now - commentBuffer[commentBuffer.length - 1].at < config.commentBatchMs) return;
    if (!force && now - lastCommentReplyAt < config.commentGapMs) return;
    // A flood of comments gets one line about the room itself, so Santa never
    // looks like he is answering into a void.
    if (config.crowdLines === true && !force && commentBuffer.length >= 6 && now - lastCrowdAt > 120000) {
      const langs = commentBuffer.slice(-6).map((entry) => entry.line.lang);
      const lang = langs.filter((l) => l === 'sr').length >= 3 ? 'sr' : 'en';
      const crowd = dialogue.crowdLine(lang);
      if (crowd?.text) {
        lastCrowdAt = now;
        lastCommentReplyAt = now;
        enqueue({ ...crowd, kind: 'chat', viewer: null, viewerLabel: null });
        return;
      }
    }
    const index = pickComment(now);
    if (index < 0) return;
    lastCommentReplyAt = now;
    const [entry] = commentBuffer.splice(index, 1);
    const { viewer, line, text, intent } = entry;
    const meta = { viewer: entry.mini, viewerLabel: viewer.displayName, test: entry.test };

    // One letter at a time: the stage shows the envelope opening, Santa reads the
    // comment out loud, then he answers it. The read is queued right away so it
    // lands before the answer, and the answer is marked as its follow-up so the
    // chat cooldown cannot put a pause between "reads it" and "answers it".
    const sender = viewer.displayName || viewer.nickname || 'a viewer';
    const lang = line.lang === 'sr' ? 'sr' : 'en';
    const letter = {
      id: 'L' + ++letterSeq,
      from: sender,
      avatar: meta.viewer?.avatar || null,
      text: String(text || '').slice(0, 220),
      lang,
      at: now,
      test: !!entry.test,
    };
    let read = null;
    if (config.readLetters !== false) read = dialogue.letterFor({ name: sender, quote: text, lang, priority: (line.priority || 70) + 3 });
    if (read) {
      // followUp: the comment's cooldowns were already charged when it was
      // accepted, so the read must not be skipped by them - otherwise the answer
      // jumps ahead of the letter it answers.
      enqueue({ ...read, kind: 'chat', followUp: true, ...meta, letter: letter.id, letterMeta: letter, source: 'letter' });
    }
    // With a model attached it answers the conversation itself - questions,
    // statements, small talk - because that is where logic beats a script. The
    // curated line is what speaks if the model is slow, down or off character.
    const askModel =
      llm &&
      llm.enabled &&
      ['unknown', 'question', 'statement', 'smalltalk', 'compliment'].includes(intent) &&
      !entry.safeOnly &&
      !entry.noRepeat;
    if (askModel) {
      const myEpoch = epoch;
      const lang = line.lang === 'sr' ? 'sr' : 'en';
      llm
        .reply({
          text,
          name: viewer.sayName || viewer.displayName,
          lang,
          memory: { ...viewer, lastTopic: viewer.memory.lastTopic },
          lastLine: lastSpokenText,
        })
        .then((answer) => {
          if (myEpoch !== epoch || !settings.aiEnabled) return;
          enqueue(
            answer
              ? { text: answer, lang, mood: line.mood || 'warm', gesture: line.gesture || 'talk', priority: 74, kind: 'chat', followUp: true, ...meta, letter: letter.id, letterMeta: letter, source: 'llm' }
              : { ...line, kind: 'chat', followUp: true, ...meta, letter: letter.id, letterMeta: letter },
          );
          emitState(true);
        })
        .catch(() => {
          enqueue({ ...line, kind: 'chat', followUp: true, ...meta, letter: letter.id, letterMeta: letter });
        });
      return;
    }
    enqueue({ ...line, kind: 'chat', followUp: true, ...meta, letter: letter.id, letterMeta: letter });
  }

  const commentClock = setInterval(() => {
    try {
      presentComments();
    } catch (err) {
      logger.error('game', 'comment scheduler failed', { error: String(err && err.message) });
    }
  }, Math.max(25, Math.min(250, config.commentGapMs || 250)));
  commentClock.unref?.();

  // -------------------------------------------------------------------- clock
  function tick() {
    try {
      tickOnce();
    } catch (err) {
      // Never let one bad line take the whole LIVE down.
      logger.error('game', 'tick failed', { error: String(err && err.message) });
    }
  }

  function tickOnce() {
    const now = Date.now();
    if (speaking && now > speaking.until) endSpeech(speaking.id, 'timeout');
    speakNext().catch((err) => logger.error('game', 'speakNext failed', { error: String(err) }));
    // Keep session memory from growing without bound on a very long stream.
    if (viewers.size > 800) {
      const oldest = [...viewers.values()].sort((a, b) => a.lastSeen - b.lastSeen).slice(0, 200);
      for (const v of oldest) viewers.delete(v.uniqueId);
    }
  }
  const clock = setInterval(tick, config.timings.tickMs);
  clock.unref?.();

  // ------------------------------------------------------------------ control
  const api = {
    state,
    ingest,
    normalizeEvent,
    endSpeech,
    updateSettings(patch = {}) {
      for (const key of ['aiEnabled', 'voiceEnabled', 'volume', 'rate', 'voiceName', 'ttsEngine', 'lipSync', 'subtitles']) {
        if (patch[key] !== undefined) settings[key] = patch[key];
      }
      settings.volume = Math.max(0, Math.min(1, Number(settings.volume) || 0));
      settings.rate = Math.max(0.6, Math.min(1.6, Number(settings.rate) || 1));
      if (!['auto', 'edge', 'browser', 'off'].includes(settings.ttsEngine)) settings.ttsEngine = config.tts.engine;
      if (typeof settings.voiceName !== 'string') settings.voiceName = '';
      settings.voiceName = settings.voiceName.slice(0, 80);
      settings.aiEnabled = !!settings.aiEnabled;
      settings.voiceEnabled = !!settings.voiceEnabled;
      settings.lipSync = !!settings.lipSync;
      settings.subtitles = !!settings.subtitles;
      if (!settings.aiEnabled) {
        epoch++;
        queue.length = 0;
        if (speaking) {
          speaking = null;
          broadcast({ t: 'speech-cancel', data: { reason: 'ai-off' } });
        }
      }
      broadcast({ t: 'settings', data: { ...settings } });
      emitState(true);
      return settings;
    },
    setConnector(statusPatch) {
      Object.assign(status, statusPatch);
      broadcast({ t: 'connector', data: { ...status } });
      emitState(true);
    },
    testSay(text, name = 'TestViewer') {
      const viewer = viewerFor({ uniqueId: 'test:' + sanitizeName(name).toLowerCase(), nickname: name, avatarUrl: null }, { test: true });
      viewer.test = true;
      const clean = speakable(text, config.maxLineChars);
      // Operator-initiated: works even while autonomous AI is paused.
      enqueue(
        { text: clean, mood: 'cheerful', gesture: 'talk', priority: 100, kind: 'test', viewer: mini(viewer), viewerLabel: viewer.displayName, test: true },
        { force: true },
      );
      pushFeed({ kind: 'test', text: clean, viewer: mini(viewer), test: true });
      speakNext().catch(() => {});
      emitState(true);
      return clean;
    },
    testComment(text, name = 'TestViewer') {
      return api.ingest({ type: 'chat', text, user: { uniqueId: 'test:' + name.toLowerCase().replace(/\W/g, ''), nickname: name }, test: true });
    },
    emergencyStop,
    testAnimation(gesture) {
      broadcast({ t: 'animation', data: { gesture, mood: 'cheerful' } });
    },
    clearMemory() {
      epoch++;
      speaking = null;
      broadcast({ t: 'speech-cancel', data: { reason: 'memory-cleared' } });
      viewers.clear();
      cooldowns.clear();
      feed.length = 0;
      queue.length = 0;
      commentBuffer.length = 0;
      lastCommentReplyAt = 0;
      for (const t of timers) clearTimeout(t);
      timers.clear();
      pendingGift.clear();
      pendingLikes.clear();
      pushFeed({ kind: 'system', text: 'Session memory cleared.' });
      broadcast({ t: 'memory-cleared' });
      emitState(true);
    },
    getViewerAvatarUrl(uniqueId) {
      const v = viewers.get(uniqueId);
      return v?.avatarUrl || null;
    },
    stop() {
      clearInterval(clock);
      clearInterval(commentClock);
      for (const t of timers) clearTimeout(t);
      timers.clear();
    },
    settings,
    status,
    stats,
    dialogue,
  };
  return api;
}
