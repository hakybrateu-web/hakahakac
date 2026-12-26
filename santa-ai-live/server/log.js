// Tiny logger: ring buffer + subscriber list (used by the admin panel event log).
const MAX = 400;
const entries = [];
const subscribers = new Set();
let seq = 0;

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };

export function log(level, scope, message, data) {
  const entry = { id: ++seq, ts: Date.now(), level, scope, message, data };
  entries.push(entry);
  if (entries.length > MAX) entries.shift();
  if (process.env.NODE_ENV !== 'test') {
    const line = `[${new Date(entry.ts).toISOString().slice(11, 19)}] ${level.toUpperCase().padEnd(5)} ${scope}: ${message}${data ? ' ' + safeJson(data) : ''}`;
    if (level === 'error') console.error(line);
    else if (level === 'warn') console.warn(line);
    else console.log(line);
  }
  for (const fn of subscribers) {
    try {
      fn(entry);
    } catch {
      /* a broken subscriber must not break logging */
    }
  }
  return entry;
}

function safeJson(data) {
  try {
    const s = JSON.stringify(data);
    return s && s.length > 300 ? s.slice(0, 300) + '…' : s;
  } catch {
    return '[unserialisable]';
  }
}

export const logger = {
  debug: (scope, msg, data) => log('debug', scope, msg, data),
  info: (scope, msg, data) => log('info', scope, msg, data),
  warn: (scope, msg, data) => log('warn', scope, msg, data),
  error: (scope, msg, data) => log('error', scope, msg, data),
};

export function recentLog(limit = 120) {
  return entries.slice(-limit);
}

export function onLog(fn) {
  subscribers.add(fn);
  return () => subscribers.delete(fn);
}

export function logLevelEnabled(level) {
  const min = LEVELS[process.env.LOG_LEVEL] ?? LEVELS.info;
  return (LEVELS[level] ?? 20) >= min;
}
