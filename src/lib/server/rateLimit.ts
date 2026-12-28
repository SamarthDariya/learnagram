import "server-only";
import { createHmac } from "node:crypto";
import { isIPv6 } from "node:net";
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
  // no-store: one caller's refusal must never be cached and served to others
  return NextResponse.json({ error: "rate_limited" }, { status: 429, headers: { "Retry-After": String(retryAfterSec), "Cache-Control": "no-store" } });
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

/**
 * The part of an address that identifies one connection. An IPv6 customer gets a whole /64
 * network, so counting single addresses would let one client start afresh with every request.
 * IPv4 (also when written as ::ffff:1.2.3.4) is used as it is.
 */
export function ipNetwork(ip: string): string {
  const v4 = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip);
  if (v4) return v4[1];
  if (!isIPv6(ip)) return ip;
  const [head, tail] = ip.split("%")[0].split("::");
  const groups = head ? head.split(":") : [];
  if (tail !== undefined) {
    const end = tail ? tail.split(":") : [];
    // a dotted IPv4 ending takes the place of two groups
    const used = groups.length + end.length + (tail.includes(".") ? 1 : 0);
    groups.push(...Array<string>(8 - used).fill("0"), ...end);
  }
  return `${groups.slice(0, 4).map((g) => parseInt(g, 16).toString(16)).join(":")}::/64`;
}

/** Rate-limit key for the caller's IP. Only a keyed hash is stored, never the IP itself (see /privacy). */
export function ipKey(req: Request): string {
  return createHmac("sha256", process.env.AUTH_SECRET || "learnagram").update(ipNetwork(clientIp(req))).digest("base64url").slice(0, 22);
}
