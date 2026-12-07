import "server-only";
import { createHmac } from "node:crypto";
import { lt, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import type { DB } from "@/db";
import { rateLimits } from "@/db/schema";

/**
 * Fixed-window rate limiting backed by Postgres (one upsert per request).
 * See TODO.md: after the move to AWS, WAF rate rules go in front of this as well.
 */

export interface Limit {
  /** max cost per window */
  max: number;
  windowMs: number;
}

export const LIMITS = {
  /** events per IP; generous because a school or office can share one IP */
  eventsPerIp: { max: 3000, windowMs: 10 * 60_000 },
  /** sync requests per account; the app syncs at most every few seconds */
  syncPerUser: { max: 300, windowMs: 10 * 60_000 },
} satisfies Record<string, Limit>;

/** Old windows are removed now and then, on about 1 in 100 requests. */
const CLEANUP_CHANCE = 0.01;
const KEEP_MS = 24 * 3_600_000;

export async function hitRateLimit(
  db: DB,
  key: string,
  limit: Limit,
  cost = 1,
  now = Date.now(),
): Promise<{ ok: true } | { ok: false; retryAfterSec: number }> {
  const windowStart = Math.floor(now / limit.windowMs) * limit.windowMs;
  const [row] = await db
    .insert(rateLimits)
    .values({ key, windowStart, count: cost })
    .onConflictDoUpdate({ target: [rateLimits.key, rateLimits.windowStart], set: { count: sql`${rateLimits.count} + ${cost}` } })
    .returning({ count: rateLimits.count });

  if (Math.random() < CLEANUP_CHANCE) {
    db.delete(rateLimits)
      .where(lt(rateLimits.windowStart, now - KEEP_MS))
      .catch(() => {});
  }

  if (row.count <= limit.max) return { ok: true };
  return { ok: false, retryAfterSec: Math.max(1, Math.ceil((windowStart + limit.windowMs - now) / 1000)) };
}

export function tooManyRequests(retryAfterSec: number) {
  return NextResponse.json({ error: "rate_limited" }, { status: 429, headers: { "Retry-After": String(retryAfterSec) } });
}

/**
 * The caller's IP. Uses the last X-Forwarded-For entry: the one added by our own proxy
 * (Vercel sets a single value; an AWS load balancer appends the client IP at the end).
 * Earlier entries can be faked by the client.
 */
export function clientIp(req: Request): string {
  const xff = req.headers.get("x-forwarded-for");
  const last = xff?.split(",").map((s) => s.trim()).filter(Boolean).pop();
  return last || req.headers.get("x-real-ip") || "unknown";
}

/** Rate-limit key for the caller's IP. Only a keyed hash is stored, never the IP itself (see /privacy). */
export function ipKey(req: Request): string {
  return createHmac("sha256", process.env.AUTH_SECRET || "learnagram").update(clientIp(req)).digest("base64url").slice(0, 22);
}
