import { describe, expect, it } from "vitest";
import { POST as feed } from "@/app/api/content/feed/route";
import { GET as posts } from "@/app/api/content/posts/route";
import { GET as search } from "@/app/api/content/search/route";
import { POST as summary } from "@/app/api/content/summary/route";
import { CONTENT_LIMIT, contentRateLimited, memoryRateLimiter } from "./memoryRateLimit";

const t0 = 1_800_000_000_000; // start of a window (divisible by 60s)

describe("memoryRateLimiter", () => {
  const limit = { max: 3, windowMs: 60_000 };

  it("allows up to the limit, then refuses until the next window", () => {
    const l = memoryRateLimiter(limit);
    for (let i = 0; i < 3; i++) expect(l.hit("a", t0 + i).ok).toBe(true);
    expect(l.hit("a", t0 + 10_000)).toEqual({ ok: false, retryAfterSec: 50 });
    expect(l.hit("a", t0 + 59_999)).toEqual({ ok: false, retryAfterSec: 1 });
    expect(l.hit("a", t0 + 60_000).ok).toBe(true);
  });

  it("keeps keys separate and forgets them all when the window ends", () => {
    const l = memoryRateLimiter(limit);
    for (let i = 0; i < 4; i++) l.hit("a", t0);
    expect(l.hit("b", t0).ok).toBe(true);
    expect(l.size()).toBe(2);
    l.hit("c", t0 + 60_000);
    expect(l.size()).toBe(1);
  });

  it("never holds more keys than its cap", () => {
    const l = memoryRateLimiter(limit, 5);
    for (let i = 0; i < 100; i++) expect(l.hit(`k${i}`, t0).ok).toBe(true);
    expect(l.size()).toBe(5);
    // a key it already holds isn't pushed out by its own requests
    l.hit("k99", t0);
    l.hit("k99", t0);
    expect(l.hit("k99", t0).ok).toBe(false);
    expect(l.size()).toBe(5);
  });
});

describe("content endpoints", () => {
  const headers = (ip: string) => ({ "x-forwarded-for": ip });

  it("answer 429 with Retry-After once an IP is over the limit, before reading the body", async () => {
    const ip = "203.0.113.7";
    // use up the limit
    while (!contentRateLimited(new Request("http://x", { headers: headers(ip) })));

    const body = new Request("http://x/api/content/feed", { method: "POST", headers: headers(ip), body: "{}" });
    const res = [
      await feed(body),
      await summary(new Request("http://x/api/content/summary", { method: "POST", headers: headers(ip), body: "{}" })),
      await search(new Request("http://x/api/content/search?track=se&q=cache", { headers: headers(ip) })),
      await posts(new Request("http://x/api/content/posts?ids=caching", { headers: headers(ip) })),
    ];
    for (const r of res) {
      expect(r.status).toBe(429);
      const wait = Number(r.headers.get("Retry-After"));
      expect(wait).toBeGreaterThan(0);
      expect(wait).toBeLessThanOrEqual(CONTENT_LIMIT.windowMs / 1000);
      // a refusal must not be cached and served to other people
      expect(r.headers.get("Cache-Control")).toBe("no-store");
    }
    expect(body.bodyUsed).toBe(false);

    // someone else is unaffected: an empty body is still judged on its own
    const other = await feed(new Request("http://x/api/content/feed", { method: "POST", headers: headers("203.0.113.8"), body: "{}" }));
    expect(other.status).toBe(400);
  });
});
