import "server-only";
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

/**
 * Per-user rate limiter. Falls back to an in-process Map when Upstash isn't
 * configured (dev / CI). The fallback does NOT survive process restarts and
 * is NOT shared across edge regions — this is a deliberate dev-only mode.
 */

const memoryHits = new Map<string, { count: number; resetAt: number }>();

export type LimitVerdict = { ok: true } | { ok: false; retryAfterSeconds: number };

let _upstash: Ratelimit | null | undefined;

function upstashLimiter(): Ratelimit | null {
  if (_upstash !== undefined) return _upstash;
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) {
    _upstash = null;
    return null;
  }
  _upstash = new Ratelimit({
    redis: new Redis({ url, token }),
    limiter: Ratelimit.slidingWindow(60, "1 m"),
    analytics: true,
    prefix: "rl:fld",
  });
  return _upstash;
}

export async function rateLimit(
  key: string,
  opts: { limit: number; windowMs: number } = { limit: 60, windowMs: 60_000 },
): Promise<LimitVerdict> {
  const limiter = upstashLimiter();
  if (limiter) {
    const r = await limiter.limit(key);
    if (r.success) return { ok: true };
    const retryAfterSeconds = Math.max(1, Math.ceil((r.reset - Date.now()) / 1000));
    return { ok: false, retryAfterSeconds };
  }

  const now = Date.now();
  const slot = memoryHits.get(key);
  if (!slot || slot.resetAt <= now) {
    memoryHits.set(key, { count: 1, resetAt: now + opts.windowMs });
    return { ok: true };
  }
  if (slot.count < opts.limit) {
    slot.count += 1;
    return { ok: true };
  }
  return { ok: false, retryAfterSeconds: Math.ceil((slot.resetAt - now) / 1000) };
}
