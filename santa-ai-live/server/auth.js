// Admin access is *open by default*: a one-person stream should not need a
// password to type a TikTok username. Set ADMIN_TOKEN (env) and every admin
// action, HTTP and WebSocket, is locked behind it again.
//
// The comparison is constant time so a locked instance cannot be probed by
// timing, and an unset token can never accidentally mean "match the empty
// string" - open mode is explicit.
import crypto from 'node:crypto';

export function safeEqual(a, b) {
  const ba = Buffer.from(String(a ?? ''));
  const bb = Buffer.from(String(b ?? ''));
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}

/** True when no password is configured: the panel and TikTok controls are open. */
export function isOpen(configuredToken) {
  return !configuredToken;
}

/** Whether `provided` may act as admin, given the configured password ('' = open). */
export function checkToken(configuredToken, providedToken) {
  if (isOpen(configuredToken)) return true;
  return safeEqual(providedToken, configuredToken);
}
