/**
 * Simple zero-dependency sliding-window rate limiter by client IP.
 */
function createRateLimiter({ windowMs = 15 * 60 * 1000, max = 10, message = 'Слишком много запросов. Попробуйте позже.' } = {}) {
  const hits = new Map();

  // Periodic cleanup to prevent memory leaks
  const timer = setInterval(() => {
    const now = Date.now();
    for (const [key, timestamps] of hits.entries()) {
      const fresh = timestamps.filter((t) => now - t < windowMs);
      if (fresh.length) hits.set(key, fresh);
      else hits.delete(key);
    }
  }, Math.min(windowMs, 5 * 60 * 1000));
  if (typeof timer.unref === 'function') timer.unref();

  return function rateLimitMiddleware(req, res, next) {
    // Never trust x-forwarded-for directly: it can be spoofed by the client.
    // When the app runs behind a real proxy, configure Express "trust proxy"
    // and req.ip will already contain the correct client address.
    const ip = req.ip || req.socket?.remoteAddress || 'unknown';

    const now = Date.now();
    const list = (hits.get(ip) || []).filter((t) => now - t < windowMs);

    if (list.length >= max) {
      const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - list[0])) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      return res.status(429).json({ message });
    }

    list.push(now);
    hits.set(ip, list);
    return next();
  };
}

module.exports = { createRateLimiter };
