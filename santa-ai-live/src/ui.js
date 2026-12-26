// Stage UI: status, viewer chips, chat feed, captions, join and gift cards.
// Kept deliberately small and DOM-cheap: a live stream runs for hours on a phone.

const $ = (id) => document.getElementById(id);

function initials(name) {
  return (String(name || '?').trim()[0] || '?').toUpperCase();
}

function avatar(url, name, cls = '') {
  const img = document.createElement('img');
  img.className = cls;
  img.alt = '';
  img.loading = 'lazy';
  img.decoding = 'async';
  img.referrerPolicy = 'no-referrer';
  img.src = url || fallbackAvatarUrl(name);
  img.addEventListener(
    'error',
    () => {
      img.src = fallbackAvatarUrl(name);
    },
    { once: true },
  );
  return img;
}

export function fallbackAvatarUrl(name) {
  const initial = encodeURIComponent(initials(name));
  const hue = [...String(name || 'x')].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="hsl(${hue} 45% 26%)"/><text x="32" y="42" font-family="sans-serif" font-size="30" font-weight="700" fill="rgba(255,240,220,.85)" text-anchor="middle">${initial}</text></svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

export function formatCount(n) {
  const v = Number(n) || 0;
  if (v >= 1000000) return (v / 1000000).toFixed(1).replace('.0', '') + 'M';
  if (v >= 1000) return (v / 1000).toFixed(1).replace('.0', '') + 'k';
  return String(v);
}

export function createUi({ onMute, onSoundTest, onJoin, onGift, onLike, onTiktokConnect, onTiktokDisconnect } = {}) {
  const els = {
    status: $('status'),
    statusText: $('statusText'),
    viewerStrip: $('viewerStrip'),
    joinLayer: $('joinLayer'),
    giftLayer: $('giftLayer'),
    caption: $('caption'),
    cta: $('santaCta'),
    captionText: $('captionText'),
    chat: $('chat'),
    statViewers: $('statViewers'),
    statLikes: $('statLikes'),
    statGifts: $('statGifts'),
    ticker: $('ticker'),
    toast: $('toast'),
    start: $('startOverlay'),
    startBtn: $('startBtn'),
    startDiag: $('startDiag'),
    muteBtn: $('muteBtn'),
    soundTestBtn: $('soundTestBtn'),
    tiktokBtn: $('tiktokBtn'),
    tiktokSheet: $('tiktokSheet'),
    tiktokUser: $('tiktokUser'),
    tiktokConnect: $('tiktokConnect'),
    tiktokDisconnect: $('tiktokDisconnect'),
    tiktokStatus: $('tiktokStatus'),
    tiktokClose: $('tiktokClose'),
    fatal: $('fatal'),
    fatalText: $('fatalText'),
  };
  let lastFeedId = 0;
  let hintedConnector = 'connected';
  let toastTimer = null;
  let captionTimer = null;
  let testBadge = null;
  let muted = false;

  els.soundTestBtn?.addEventListener('click', () => onSoundTest?.());

  // TikTok connect lives on the stage: one tap, one username, no password.
  function openTiktok() {
    if (els.tiktokSheet) els.tiktokSheet.hidden = false;
    setTimeout(() => els.tiktokUser?.focus(), 60);
  }
  function closeTiktok() {
    if (els.tiktokSheet) els.tiktokSheet.hidden = true;
  }
  function setTiktokStatus(text, state = 'offline') {
    if (!els.tiktokStatus) return;
    els.tiktokStatus.textContent = text;
    els.tiktokStatus.dataset.state = state;
    if (els.tiktokBtn) els.tiktokBtn.dataset.state = state;
  }
  els.tiktokBtn?.addEventListener('click', openTiktok);
  els.tiktokClose?.addEventListener('click', closeTiktok);
  els.tiktokSheet?.addEventListener('click', (e) => {
    if (e.target === els.tiktokSheet) closeTiktok();
  });
  els.tiktokConnect?.addEventListener('click', () => {
    const username = (els.tiktokUser?.value || '').trim();
    if (!username) {
      setTiktokStatus('Type the TikTok username first.', 'error');
      els.tiktokUser?.focus();
      return;
    }
    setTiktokStatus(`Connecting to @${username.replace(/^@+/, '')}…`, 'connecting');
    onTiktokConnect?.(username);
  });
  els.tiktokDisconnect?.addEventListener('click', () => {
    setTiktokStatus('Disconnecting…', 'connecting');
    onTiktokDisconnect?.();
  });
  els.tiktokUser?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') els.tiktokConnect?.click();
  });

  els.muteBtn?.addEventListener('click', () => {
    muted = !muted;
    els.muteBtn.textContent = muted ? '🔇' : '🔊';
    onMute?.(muted);
  });

  function setStatus(state, text) {
    els.status.dataset.state = state;
    els.statusText.textContent = text;
  }

  function setStats(stats) {
    const set = (el, value, prev) => {
      if (!el) return;
      const next = formatCount(value);
      if (el.textContent !== next) {
        el.textContent = next;
        if (value > prev) {
          const parent = el.closest('.stat');
          parent?.classList.remove('bump');
          void parent?.offsetWidth;
          parent?.classList.add('bump');
        }
      }
    };
    set(els.statViewers, stats.viewersNow ?? 0, -1);
    const likesBefore = Number(els.statLikes.dataset.prev || 0);
    if ((stats.likes ?? 0) > likesBefore) onLike?.(stats.likes);
    set(els.statLikes, stats.likes ?? 0, likesBefore);
    set(els.statGifts, stats.gifts ?? 0, Number(els.statGifts.dataset.prev || 0));
    els.statLikes.dataset.prev = stats.likes ?? 0;
    els.statGifts.dataset.prev = stats.gifts ?? 0;
  }

  function setViewers(viewers) {
    const list = (viewers || []).slice(0, 8);
    const key = list.map((v) => v.uniqueId + (v.avatar || '')).join('|');
    if (els.viewerStrip.dataset.key === key) return;
    els.viewerStrip.dataset.key = key;
    els.viewerStrip.replaceChildren(
      ...list.map((v) => {
        const chip = document.createElement('div');
        chip.className = 'viewer-chip';
        chip.append(avatar(v.avatar, v.nickname || v.displayName), Object.assign(document.createElement('span'), { textContent: v.displayName || v.nickname }));
        return chip;
      }),
    );
  }

  function addJoin(viewer) {
    onJoin?.(viewer);
    const card = document.createElement('div');
    card.className = 'join-card';
    const name = viewer?.displayName || viewer?.nickname || 'Someone';
    card.append(avatar(viewer?.avatar, name), Object.assign(document.createElement('span'), {}));
    card.lastChild.innerHTML = `<b>${escapeHtml(name)}</b> ${viewer?.returning ? 'came back' : 'joined'}`;
    els.joinLayer.append(card);
    while (els.joinLayer.children.length > 2) els.joinLayer.firstChild.remove();
    setTimeout(() => {
      card.classList.add('out');
      setTimeout(() => card.remove(), 520);
    }, 3400);
  }

  function addGift({ giftName, count, coins, viewer }) {
    onGift?.({ giftName, count, coins });
    const card = document.createElement('div');
    card.className = 'gift-card';
    const ico = document.createElement('div');
    ico.className = 'gift-ico';
    ico.textContent = giftEmoji(giftName, coins);
    const body = document.createElement('div');
    body.className = 'gift-body';
    const name = document.createElement('div');
    name.className = 'gift-name';
    name.textContent = `${viewer?.displayName || viewer?.nickname || 'A viewer'} ×${count || 1}`;
    const meta = document.createElement('div');
    meta.className = 'gift-meta';
    meta.textContent = `${giftName || 'Gift'}${coins ? ` · ${formatCount(coins * (count || 1))} coins` : ''}`;
    body.append(name, meta);
    card.append(ico, body);
    els.giftLayer.append(card);
    while (els.giftLayer.children.length > 3) els.giftLayer.firstChild.remove();
    setTimeout(() => {
      card.classList.add('out');
      setTimeout(() => card.remove(), 500);
    }, 5200);
  }

  function giftEmoji(name, coins) {
    const n = String(name || '').toLowerCase();
    if (n.includes('rose')) return '🌹';
    if (n.includes('galaxy')) return '🌌';
    if (n.includes('castle')) return '🏰';
    if (n.includes('rocket')) return '🚀';
    if (n.includes('heart') || n.includes('love')) return '💗';
    if (n.includes('snow') || n.includes('winter')) return '❄️';
    if (n.includes('star')) return '⭐';
    if (n.includes('diamond')) return '💎';
    if (n.includes('lion')) return '🦁';
    if (n.includes('car')) return '🏎️';
    if (coins >= 1000) return '👑';
    if (coins >= 100) return '🎁';
    return '🎀';
  }

  function feedRow(item) {
    const row = document.createElement('div');
    row.className = 'chat-row ' + (item.kind === 'santa' || item.kind === 'santa-caption' ? 'santa' : item.kind === 'system' ? 'system' : '');
    const isSanta = row.classList.contains('santa');
    if (isSanta) {
      const face = document.createElement('div');
      face.className = 'chat-avatar santa-face';
      face.textContent = 'S';
      face.style.cssText = 'width:21px;height:21px;border-radius:50%;display:grid;place-items:center;background:linear-gradient(160deg,#7d1313,#3a0d10);border:1px solid rgba(232,189,106,.45);font:700 11px Cinzel,serif;color:#f6dfae;flex:none';
      row.append(face);
    } else if (item.viewer) {
      row.append(avatar(item.viewer.avatar, item.viewer.displayName || item.viewer.nickname));
    }
    const body = document.createElement('div');
    body.className = 'chat-body';
    const who = document.createElement('span');
    who.className = 'who';
    if (isSanta) who.textContent = 'Santa';
    else if (item.kind === 'system') who.textContent = 'Workshop';
    else if (item.viewer) {
      who.textContent = item.viewer.displayName || item.viewer.nickname || 'viewer';
      if (item.viewer.returning) {
        const badge = document.createElement('span');
        badge.className = 'badge';
        badge.textContent = 'BACK';
        who.append(badge);
      }
    }
    const text = document.createElement('span');
    text.textContent = item.text || describeEvent(item);
    body.append(who, text);
    row.append(body);
    return row;
  }

  function describeEvent(item) {
    if (item.kind === 'join') return 'joined the workshop';
    if (item.kind === 'follow') return 'followed the workshop';
    if (item.kind === 'share') return 'shared the stream';
    if (item.kind === 'subscribe') return 'subscribed';
    if (item.kind === 'gift') return `sent ${item.gift?.name || 'a gift'}${item.gift?.count > 1 ? ' ×' + item.gift.count : ''}`;
    if (item.kind === 'comment') return item.text || '';
    return '';
  }

  /** Diff the server feed and append new rows. */
  function syncFeed(feed) {
    if (!Array.isArray(feed)) return;
    const fresh = feed.filter((f) => f.id > lastFeedId);
    for (const item of fresh) {
      lastFeedId = Math.max(lastFeedId, item.id);
      if (item.kind === 'join') {
        // Cards are for the moment someone arrives, not for a replayed backlog.
        if (Date.now() - (item.ts || 0) < 20000) addJoin(item.viewer);
        continue;
      }
      if (item.kind === 'gift') continue; // the gift-burst card already shows it
      // Santa's words belong to the caption and the ticker. Keeping them out of
      // the chat column is what makes the left side read as viewer comments.
      if (item.kind === 'santa' || item.kind === 'santa-caption') continue;
      els.chat.append(feedRow(item));
    }
    if (fresh.length) while (els.chat.children.length > 5) els.chat.firstChild.remove();
    if (feed.length) lastFeedId = Math.max(lastFeedId, feed[feed.length - 1].id || 0);
  }

  function showCaption(text, { durationMs = 5000 } = {}) {
    clearTimeout(captionTimer);
    els.caption.hidden = false;
    els.caption.classList.remove('hide');
    els.cta?.classList.add('is-away');
    els.captionText.textContent = text;
    els.captionText.classList.toggle('long', text.length > 150);
    captionTimer = setTimeout(() => hideCaption(), Math.max(2500, durationMs));
  }

  function hideCaption() {
    els.caption.classList.add('hide');
    els.cta?.classList.remove('is-away');
    captionTimer = setTimeout(() => {
      els.caption.hidden = true;
    }, 400);
  }

  function setTicker(text) {
    if (!text) return;
    els.ticker.textContent = text;
  }

  function toast(text, ms = 2600) {
    clearTimeout(toastTimer);
    els.toast.textContent = text;
    els.toast.classList.add('show');
    toastTimer = setTimeout(() => els.toast.classList.remove('show'), ms);
  }

  function setTest(on) {
    if (on && !testBadge) {
      testBadge = document.createElement('div');
      testBadge.className = 'test-badge';
      testBadge.textContent = 'TEST EVENTS';
      document.getElementById('app').append(testBadge);
    } else if (!on && testBadge) {
      testBadge.remove();
      testBadge = null;
    }
  }

  function showFatal(message) {
    els.fatal.hidden = false;
    els.fatalText.textContent = message;
  }

  function applyState(state) {
    if (!state) return;
    const st = state.status || {};
    const map = { connected: ['live', `@${st.username || 'tiktok'} · LIVE`], connecting: ['connecting', st.message || 'Connecting…'], error: ['error', st.message || 'Connection error'], offline: ['offline', 'Not connected'] };
    const [cls, label] = map[st.connector] || map.offline;
    setStatus(cls, label);
    setTiktokStatus(
      st.connector === 'connected'
        ? `Connected to @${st.username || 'tiktok'} — LIVE`
        : st.connector === 'connecting'
          ? st.message || 'Connecting…'
          : st.connector === 'error'
            ? st.message || 'Connection error'
            : 'Not connected',
      st.connector === 'connected' ? 'live' : st.connector === 'connecting' ? 'connecting' : st.connector === 'error' ? 'error' : 'offline',
    );
    setStats(state.stats || {});
    setViewers(state.viewers || []);
    syncFeed(state.feed || []);
    setTest(!!state.test);
    const last = [...(state.feed || [])].reverse().find((f) => f.text);
    if (last?.text) setTicker(last.kind === 'santa' ? `Santa: ${last.text}` : last.text);
    // If TikTok is not connected nothing can arrive, and "Santa ignores me" looks
    // exactly like a bug. Say it once, in the footer, next to the TikTok button.
    const connector = st.connector || 'offline';
    if (connector === 'connected') hintedConnector = 'connected';
    else if (connector !== hintedConnector) {
      hintedConnector = connector;
      setTicker(
        connector === 'connecting'
          ? 'Connecting to TikTok…'
          : connector === 'error'
            ? st.message || 'TikTok connection failed — tap TikTok to try again.'
            : 'TikTok is not connected — tap TikTok so Santa can read the comments.',
      );
    }
  }

  function diag(text) {
    if (els.startDiag) els.startDiag.textContent = text;
  }

  function hideStart() {
    els.start.classList.add('hidden');
  }

  return {
    els,
    setStatus,
    setStats,
    setViewers,
    addJoin,
    addGift,
    showCaption,
    hideCaption,
    setTicker,
    toast,
    setTest,
    showFatal,
    applyState,
    diag,
    hideStart,
    openTiktok,
    closeTiktok,
    setTiktokStatus,
    get muted() {
      return muted;
    },
  };
}

export function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}
