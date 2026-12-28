import "server-only";
import type { NextResponse } from "next/server";
import { ipKey, tooManyRequests, type Limit } from "./rateLimit";

/**
 * Fixed-window rate limiting in memory, for read-only endpoints where a database write per
 * request (rateLimit.ts) would cost more than the request itself.
 *
 * Counts are PER SERVER INSTANCE and lost on restart: with N instances an IP can make up to
 * N times the limit. It stops one client from hammering an instance; it is not an exact quota.
 * Use hitRateLimit (Postgres) where the count must be exact.
 */
export function memoryRateLimiter(limit: Limit, maxKeys = 10_000) {
  /** requests per key in the current window; every key shares the window, so a new one starts empty */
  const counts = new Map<string, number>();
  let windowStart = 0;

  return {
    hit(key: string, now = Date.now()): { ok: true } | { ok: false; retryAfterSec: number } {
      const start = Math.floor(now / limit.windowMs) * limit.windowMs;
      if (start !== windowStart) {
        counts.clear();
        windowStart = start;
      }
      const count = (counts.get(key) ?? 0) + 1;
      // Full: drop the key added first, so a flood of addresses can't grow the memory used.
      if (count === 1 && counts.size >= maxKeys) counts.delete(counts.keys().next().value!);
      if (count <= limit.max) {
        counts.set(key, count);
        return { ok: true };
      }
      return { ok: false, retryAfterSec: Math.max(1, Math.ceil((start + limit.windowMs - now) / 1000)) };
    },
    size: () => counts.size,
  };
}

/**
 * Requests to /api/content/* per IP, all endpoints together. One active reader makes about 2 to 4 a minute
 * (a feed page per 10 posts, a summary per minute on Explore or Progress, now and then a
 * search or a sheet), so this leaves room for a few hundred people behind one school, office or
 * mobile carrier address, including a class opening the app at once. The window is short so that
 * one heavy client can't lock out the others on its address for more than a minute.
 */
export const CONTENT_LIMIT: Limit = { max: 1000, windowMs: 60_000 };

// on globalThis because each route can be bundled with its own copy of this module
const shared = globalThis as unknown as { __contentLimiter?: ReturnType<typeof memoryRateLimiter> };
const content = (shared.__contentLimiter ??= memoryRateLimiter(CONTENT_LIMIT));

/**
 * The 429 to send if this IP is over the content limit, otherwise null. Call it before reading the body.
 * On the phone a refused request falls back to saved posts, like being offline; no progress is lost.
 * /api/content/tracks doesn't use it: it's one tiny answer at one URL, cached by the CDN. Search and
 * posts are cached too, but every new query or id list is a new URL that reaches the server.
 */
export function contentRateLimited(req: Request): NextResponse | null {
  const r = content.hit(ipKey(req));
  return r.ok ? null : tooManyRequests(r.retryAfterSec);
}
