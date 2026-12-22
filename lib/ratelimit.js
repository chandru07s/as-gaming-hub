// A tiny in-memory limiter to slow down password guessing and sign-up spam.
// It lives in the server's memory, so it resets when the site restarts. That is fine for this purpose.
const buckets = (globalThis.__asRate ||= new Map());

/** Count one attempt for `key`. ok=false once more than `limit` attempts happen inside `windowMs`. */
export function hit(key, limit, windowMs) {
  const now = Date.now();
  let b = buckets.get(key);
  if (!b || b.reset <= now) {
    b = { n: 0, reset: now + windowMs };
    buckets.set(key, b);
  }
  b.n += 1;
  if (buckets.size > 5000) for (const [k, v] of buckets) if (v.reset <= now) buckets.delete(k);
  return { ok: b.n <= limit, retryAfterS: Math.max(1, Math.ceil((b.reset - now) / 1000)) };
}

export const forget = (key) => buckets.delete(key);

/** Best guess at the visitor's address (behind a host like Render, the first forwarded address). */
export const clientIp = (req) =>
  (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown';
