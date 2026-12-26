// WebSocket link to the show server, with reconnect that survives a phone
// locking its screen or a flaky mobile network.
export function createSocket({ onMessage, onOpen, onClose, onStatus } = {}) {
  let ws = null;
  let attempts = 0;
  let closedByUs = false;
  let heartbeat = null;
  let retry = null;
  const outbox = [];

  function url() {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${location.host}/ws`;
  }

  function emitStatus(state, detail) {
    onStatus?.(state, detail);
  }

  function connect() {
    closedByUs = false;
    emitStatus('connecting');
    try {
      ws = new WebSocket(url());
    } catch {
      scheduleRetry();
      return;
    }
    ws.onopen = () => {
      attempts = 0;
      emitStatus('open');
      onOpen?.();
      while (outbox.length) send(outbox.shift());
      clearInterval(heartbeat);
      heartbeat = setInterval(() => send({ t: 'ping' }), 20000);
    };
    ws.onmessage = (ev) => {
      let msg;
      try {
        msg = JSON.parse(ev.data);
      } catch {
        return;
      }
      onMessage?.(msg);
    };
    ws.onclose = () => {
      clearInterval(heartbeat);
      emitStatus('closed');
      onClose?.();
      if (!closedByUs) scheduleRetry();
    };
    ws.onerror = () => {
      try {
        ws.close();
      } catch {
        /* ignore */
      }
    };
  }

  function scheduleRetry() {
    if (retry || closedByUs) return;
    attempts++;
    const delay = Math.min(15000, 800 * Math.pow(1.7, Math.min(6, attempts)));
    emitStatus('retrying', delay);
    retry = setTimeout(() => {
      retry = null;
      connect();
    }, delay);
  }

  function send(obj) {
    if (!ws || ws.readyState !== 1) {
      if (obj?.t !== 'ping') outbox.push(obj);
      return false;
    }
    try {
      ws.send(JSON.stringify(obj));
      return true;
    } catch {
      return false;
    }
  }

  function close() {
    closedByUs = true;
    clearInterval(heartbeat);
    clearTimeout(retry);
    try {
      ws?.close();
    } catch {
      /* ignore */
    }
  }

  return { connect, send, close, get ready() { return ws?.readyState === 1; } };
}

/** REST helper for the admin panel. */
export async function api(path, { token, method = 'POST', body } = {}) {
  const res = await fetch(path, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}
