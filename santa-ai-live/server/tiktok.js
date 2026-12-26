// TikTok LIVE source.
//
// Uses zerodytrash/TikTok-Live-Connector (AGPL-3.0-only - see THIRD_PARTY.md).
// The connector is unofficial: TikTok can change its internals at any time and the
// connection may break until the library is updated. That limitation is documented
// in README.md and shown in the admin panel.
//
// All payload mapping lives in mapEvent() so it can be tested without TikTok.
import fs from 'node:fs';
import path from 'node:path';
import { logger } from './log.js';

/** Read the first profile picture URL from the many shapes the API uses. */
export function profilePicture(user = {}) {
  const candidates = [
    user.profilePicture?.urls?.[0],
    user.profilePicture?.url?.[0],
    user.avatarThumb?.urlList?.[0],
    user.avatarMedium?.urlList?.[0],
    user.avatarLarger?.urlList?.[0],
    user.avatarThumb?.uri,
    user.avatarMedium?.uri,
    user.avatarLarger?.uri,
    user.profilePictureUrl,
  ];
  const url = candidates.find((u) => typeof u === 'string' && /^https?:\/\//.test(u));
  return url || null;
}

/**
 * The chat text, whatever shape the connector hands us.
 *
 * tiktok-live-connector 2.6 emits the *decoded protobuf* message, where the text
 * field is `content` (WebcastChatMessage.content). Older/legacy entry points and
 * some wrappers rename it to `comment`. Reading only `comment` silently dropped
 * every real comment - the bug that made the show ignore chat while joins and
 * likes still worked.
 */
export function chatText(msg = {}) {
  const candidates = [msg.content, msg.comment, msg.text, msg.chatMessage?.content];
  const text = candidates.find((c) => typeof c === 'string' && c.trim());
  return text ? text.slice(0, 400) : '';
}

function baseUser(user = {}) {
  return {
    uniqueId: user.uniqueId || user.userId || user.id || user.displayId || null,
    nickname: user.nickname || user.nickName || user.uniqueId || null,
    avatarUrl: profilePicture(user),
    isModerator: !!user.isModerator || !!user.userAttr?.isAdmin,
    isSubscriber: !!user.isSubscriber || !!user.userAttr?.isSubscriber,
  };
}

export function normalizeUsername(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  const url = /tiktok\.com\/@([^/?#\s]+)/i.exec(s);
  const value = url ? url[1] : s.replace(/^@+/, '');
  return /^[A-Za-z0-9._]{1,40}$/.test(value) ? value : '';
}

/**
 * Map one connector payload to the game's event shape.
 * `event` is the connector's event name ("chat", "gift", …).
 */
export function mapEvent(event, msg = {}) {
  const user = baseUser(msg.user || msg.common?.user || msg.userInfo || {});
  const ts = Number(msg.common?.createTime) ? Number(msg.common.createTime) * 1000 : Date.now();
  // Room-wide events carry no user. The decoded room sequence message keeps the
  // live viewer count in `total` (string); older shapes used `viewerCount`.
  if (event === 'roomUser') {
    const count = Number(msg.viewerCount ?? msg.total ?? msg.totalUser ?? 0);
    return { type: 'viewer_count', ts, viewerCount: Math.max(0, Number.isFinite(count) ? count : 0) };
  }
  if (event === 'streamEnd') return { type: 'stream_end', ts };
  if (!user.uniqueId) return null;
  switch (event) {
    case 'chat': {
      const text = chatText(msg);
      if (!text) return null;
      return { type: 'chat', ts, user, text };
    }
    case 'gift': {
      // Decoded messages carry the gift catalog entry in `gift` (name,
      // diamondCount); older shapes used `extendedGiftInfo`/`giftDetails`.
      const info = msg.gift || msg.extendedGiftInfo || msg.giftDetails || {};
      const coins = Number(
        info.diamondCount ?? info.diamond_count ?? msg.diamondCount ?? msg.extendedGiftInfo?.diamond_count ?? 0,
      );
      const count = Number(msg.repeatCount || msg.comboCount || msg.groupCount || 1);
      const streak = msg.comboId || msg.groupId || (msg.groupCount > 1 ? `group:${msg.giftId}:${msg.groupCount}` : null);
      return {
        type: 'gift',
        ts,
        user,
        giftId: msg.giftId ? String(msg.giftId) : null,
        giftName: info.name || info.giftName || msg.giftName || (msg.giftId ? `Gift ${msg.giftId}` : 'gift'),
        count: Math.max(1, count),
        coins: Math.max(0, Number.isFinite(coins) ? coins : 0),
        streakId: streak ? String(streak) : null,
        // `repeatEnd` is a 0/1 number in the decoded proto and a boolean elsewhere.
        streakEnd: msg.repeatEnd === undefined ? true : !!Number(msg.repeatEnd) || msg.repeatEnd === true,
      };
    }
    case 'member':
      return { type: 'join', ts, user };
    case 'follow':
      return { type: 'follow', ts, user };
    case 'share':
      return { type: 'share', ts, user };
    case 'social': {
      const kind = `${msg.displayType || ''} ${msg.shareType || ''} ${msg.action || ''}`.toLowerCase();
      const followed = Number(msg.followCount) > 0 || Number(msg.followType) > 0;
      const isFollow = /follow/.test(kind) || followed || msg.followRole !== undefined;
      return { type: isFollow ? 'follow' : 'share', ts, user };
    }
    case 'subscribe':
      return { type: 'subscribe', ts, user };
    case 'like': {
      // Newer payloads carry both the likes in this update and the room total.
      const total = Number(msg.totalLikeCount ?? msg.total ?? NaN);
      return {
        type: 'like',
        ts,
        user,
        count: Math.max(1, Number(msg.likeCount || msg.count || 1)),
        totalLikeCount: Number.isFinite(total) ? total : null,
      };
    }
    default:
      return null;
  }
}

const REMEMBER_FILE = 'tiktok-session.json';
const REMEMBER_MAX_AGE_MS = 6 * 60 * 60 * 1000;

function rememberFile(config) {
  return config?.dataDir ? path.join(config.dataDir, REMEMBER_FILE) : null;
}

/**
 * Last LIVE the operator connected, so a server restart (or a deploy) does not
 * silently end the show's chat. Written on connect, deleted on an explicit
 * disconnect, ignored when it is older than six hours or TIKTOK_RESUME=0.
 */
export function lastConnection(config) {
  const file = rememberFile(config);
  if (!file) return null;
  try {
    const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!saved?.username || !Number.isFinite(saved.at)) return null;
    if (Date.now() - saved.at > REMEMBER_MAX_AGE_MS) return null;
    return { username: normalizeUsername(saved.username), at: saved.at, roomId: saved.roomId || null };
  } catch {
    return null;
  }
}

function remember(config, { username, roomId }) {
  const file = rememberFile(config);
  if (!file) return;
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify({ username, roomId: roomId || null, at: Date.now() }));
  } catch (err) {
    logger.debug('tiktok', 'could not remember the connection', { error: String(err && err.message) });
  }
}

function forget(config) {
  const file = rememberFile(config);
  if (!file) return;
  try {
    fs.unlinkSync(file);
  } catch {
    /* already gone */
  }
}

/**
 * Connection + reconnect state machine.
 * `clientFactory` is injectable so the mapping and lifecycle can be tested with a
 * fake connector: no real TikTok connection is ever simulated in the game itself.
 */
export function createTikTokSource({ config, onEvent, onStatus, clientFactory } = {}) {
  const make = clientFactory || (async () => {
    const mod = await import('tiktok-live-connector');
    return mod.TikTokLiveConnection;
  });
  let client = null;
  let wanted = false;
  let retryTimer = null;
  let retries = 0;
  let state = { status: 'offline', username: '', message: 'Not connected.', since: null, roomId: null, retries: 0, error: null };

  function setStatus(patch) {
    state = { ...state, ...patch, retries };
    onStatus?.(state);
  }

  function clearRetry() {
    if (retryTimer) clearTimeout(retryTimer);
    retryTimer = null;
  }

  function emit(type, msg) {
    try {
      const mapped = mapEvent(type, msg);
      if (mapped) {
        onEvent?.(mapped);
      } else if (type === 'chat') {
        // Loud enough to debug a future TikTok field rename, quiet enough to ship.
        logger.debug('tiktok', 'chat message had no readable text', {
          keys: Object.keys(msg || {}).slice(0, 12),
        });
      }
    } catch (err) {
      logger.error('tiktok', 'failed to map event', { type, error: String(err && err.message) });
    }
  }

  function bind(c) {
    c.on('connected', (payload) => {
      retries = 0;
      const roomId = payload?.roomId || payload?.roomInfo?.roomId || null;
      setStatus({ status: 'connected', message: `Connected to @${state.username}.`, since: Date.now(), roomId, error: null });
      logger.info('tiktok', 'connected', { username: state.username, roomId });
    });
    c.on('disconnected', (payload) => {
      client = null;
      if (!wanted) {
        setStatus({ status: 'offline', message: 'Disconnected.', since: null });
        return;
      }
      const reason = payload?.reason || 'connection closed';
      setStatus({ status: 'reconnecting', message: `Disconnected (${reason}). Reconnecting…`, error: String(reason) });
      scheduleRetry();
    });
    c.on('error', (err) => {
      const message =
        typeof err === 'string'
          ? err
          : err?.message || err?.error?.message || err?.reason || err?.name || 'connector error';
      logger.warn('tiktok', 'connector error', { message });
      setStatus({ status: 'error', message, error: message });
    });
    c.on('chat', (msg) => emit('chat', msg));
    c.on('gift', (msg) => emit('gift', msg));
    c.on('member', (msg) => emit('member', msg));
    c.on('social', (msg) => emit('social', msg));
    // v2.6 also emits these two as their own events; handle both shapes.
    c.on('follow', (msg) => emit('follow', msg));
    c.on('share', (msg) => emit('share', msg));
    c.on('subscribe', (msg) => emit('subscribe', msg));
    c.on('like', (msg) => emit('like', msg));
    c.on('roomUser', (msg) => emit('roomUser', msg));
    c.on('streamEnd', (msg) => emit('streamEnd', msg));
  }

  function scheduleRetry() {
    if (!wanted || retryTimer) return;
    retries++;
    const delay = Math.min(60000, config.tiktok.retryMs * Math.min(6, retries));
    const reason = state.status === 'error' && state.message ? state.message : `Lost the connection to @${state.username}.`;
    setStatus({ status: 'reconnecting', message: `${reason} Retrying in ${Math.max(1, Math.round(delay / 1000))}s…` });
    retryTimer = setTimeout(() => {
      retryTimer = null;
      if (wanted) connect(state.username).catch(() => {});
    }, delay);
    retryTimer.unref?.();
  }

  async function connect(rawUsername) {
    const username = normalizeUsername(rawUsername);
    if (!username) {
      setStatus({ status: 'error', message: 'Enter a valid TikTok username.', error: 'invalid_username' });
      return { ok: false, error: 'invalid_username' };
    }
    if (client) await disconnect({ silent: true });
    wanted = true;
    clearRetry();
    state.username = username;
    setStatus({ status: 'connecting', username, message: `Connecting to @${username}…`, error: null });
    try {
      const Ctor = await make();
      const options = {
        processInitialData: true,
        fetchRoomInfoOnConnect: true,
        enableExtendedGiftInfo: true,
      };
      // Optional signing key for the connector's sign server. Not required, not
      // bundled, and never a paid dependency of this project (see DEPLOYMENT.md).
      if (config.tiktok.signApiKey) options.apiKey = config.tiktok.signApiKey;
      if (config.tiktok.sessionId) {
        options.session = {
          cookie: {
            type: 'cookie',
            value: { sessionId: config.tiktok.sessionId, ttTargetIdc: config.tiktok.ttTargetIdc || '' },
          },
        };
      }
      client = new Ctor(username, options);
      bind(client);
      await Promise.race([
        client.connect(),
        new Promise((_, reject) => setTimeout(() => reject(new Error('TikTok did not answer within 45 seconds.')), 45000).unref?.()),
      ]);
      remember(config, { username, roomId: state.roomId });
      return { ok: true };
    } catch (err) {
      const message = err?.message || String(err);
      logger.error('tiktok', 'connect failed', { message });
      client = null;
      setStatus({ status: 'error', message: friendlyError(message), error: message });
      if (wanted) scheduleRetry();
      return { ok: false, error: message };
    }
  }

  function friendlyError(message) {
    if (/offline/i.test(message)) return 'That account is not LIVE right now. Start the LIVE on TikTok, then reconnect.';
    if (/signature|api key|euler|premium/i.test(message)) return 'TikTok refused the connection (signing). The unofficial connector may need an update, or TikTok changed its systems.';
    if (/invalid|username/i.test(message)) return 'That username is not valid.';
    if (/timeout|network|ENOTFOUND|ECONN/i.test(message)) return 'Network problem reaching TikTok. Check the server’s internet connection.';
    return message;
  }

  async function disconnect({ silent = false } = {}) {
    wanted = false;
    clearRetry();
    const c = client;
    client = null;
    if (c) {
      try {
        await c.disconnect();
      } catch (err) {
        logger.debug('tiktok', 'disconnect threw', { error: String(err && err.message) });
      }
    }
    // An explicit Disconnect is the operator saying "stop remembering this LIVE".
    // A silent disconnect is a shutdown/redeploy, so the session survives it.
    if (!silent) {
      forget(config);
      setStatus({ status: 'offline', message: 'Disconnected.', since: null });
    }
    return { ok: true };
  }

  function status() {
    return { ...state, retries };
  }

  return { connect, disconnect, status, mapEvent, _setClientForTest: (c) => (client = c) };
}
