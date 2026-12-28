import { randomUUID } from "node:crypto";
import { like } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { getDb } from "@/db";
import { rateLimits } from "@/db/schema";
import { clientIp, hitRateLimit, ipKey, ipNetwork } from "./rateLimit";

describe("clientIp", () => {
  const req = (h: Record<string, string>) => new Request("http://x", { headers: h });
  it("uses the last X-Forwarded-For entry (the one our proxy added)", () => {
    expect(clientIp(req({ "x-forwarded-for": "6.6.6.6, 1.2.3.4" }))).toBe("1.2.3.4");
    expect(clientIp(req({ "x-forwarded-for": "1.2.3.4" }))).toBe("1.2.3.4");
  });
  it("falls back to X-Real-IP, then a fixed key", () => {
    expect(clientIp(req({ "x-real-ip": "5.5.5.5" }))).toBe("5.5.5.5");
    expect(clientIp(req({}))).toBe("unknown");
  });
});

describe("ipNetwork", () => {
  it("keeps IPv4 and unknown callers as they are", () => {
    for (const ip of ["1.2.3.4", "unknown", "not:an:ip"]) expect(ipNetwork(ip)).toBe(ip);
    expect(ipNetwork("::ffff:1.2.3.4")).toBe("1.2.3.4");
  });

  it("treats every address of an IPv6 /64 as one caller, however it's written", () => {
    const same = ["2001:db8:1:2::1", "2001:db8:1:2:ffff:1:2:3", "2001:0DB8:0001:0002:0:0:0:9", "2001:db8:1:2::"];
    for (const ip of same) expect(ipNetwork(ip), ip).toBe("2001:db8:1:2::/64");
    expect(ipNetwork("2001:db8:1:3::1")).toBe("2001:db8:1:3::/64");
    expect(ipNetwork("2001:db8::1")).toBe("2001:db8:0:0::/64");
    expect(ipNetwork("::1")).toBe("0:0:0:0::/64");
    expect(ipNetwork("64:ff9b::1.2.3.4")).toBe("64:ff9b:0:0::/64");
    const key = (ip: string) => ipKey(new Request("http://x", { headers: { "x-forwarded-for": ip } }));
    expect(key(same[0])).toBe(key(same[1]));
    expect(key(same[0])).not.toBe(key("2001:db8:1:3::1"));
  });
});

// Integration test: needs a migrated Postgres in DATABASE_URL (CI provides one). Skipped otherwise.
const run = process.env.DATABASE_URL ? describe : describe.skip;

run("hitRateLimit", () => {
  const prefix = `test:${randomUUID()}`;
  const limit = { max: 5, windowMs: 60_000 };
  const t0 = 1_800_000_000_000; // start of a window (divisible by 60s)

  afterAll(async () => {
    await getDb().delete(rateLimits).where(like(rateLimits.key, `${prefix}%`));
  });

  it("allows up to the limit, then refuses until the next window", async () => {
    const key = `${prefix}:a`;
    for (let i = 0; i < 5; i++) expect((await hitRateLimit(getDb(), key, limit, 1, t0 + i)).ok).toBe(true);
    const refused = await hitRateLimit(getDb(), key, limit, 1, t0 + 10_000);
    expect(refused).toEqual({ ok: false, retryAfterSec: 50 });
    expect((await hitRateLimit(getDb(), key, limit, 1, t0 + 60_000)).ok).toBe(true);
  });

  it("counts cost, and keeps keys separate", async () => {
    expect((await hitRateLimit(getDb(), `${prefix}:b`, limit, 5, t0)).ok).toBe(true);
    expect((await hitRateLimit(getDb(), `${prefix}:b`, limit, 1, t0)).ok).toBe(false);
    expect((await hitRateLimit(getDb(), `${prefix}:c`, limit, 1, t0)).ok).toBe(true);
  });

  it("is exact under concurrent requests", async () => {
    const key = `${prefix}:d`;
    const results = await Promise.all(Array.from({ length: 20 }, () => hitRateLimit(getDb(), key, limit, 1, t0)));
    expect(results.filter((r) => r.ok)).toHaveLength(5);
  });
});
