import { afterEach, describe, expect, it, vi } from "vitest";

const session = vi.hoisted(() => ({ current: null as null | { user: { id: string; email: string } } }));
vi.mock("@/auth", () => ({ auth: async () => session.current, isAuthConfigured: () => true }));
vi.mock("@/db", () => ({ isDbConfigured: () => true }));

const { isAdminEmail, requireAdmin } = await import("./admin");

describe("isAdminEmail", () => {
  it("matches the list, ignoring case and spaces", () => {
    expect(isAdminEmail("Owner@Example.com", " owner@example.com , other@example.com")).toBe(true);
    expect(isAdminEmail("other@example.com", "owner@example.com,other@example.com")).toBe(true);
  });
  it("refuses everyone else, and everyone when the list is empty", () => {
    expect(isAdminEmail("stranger@example.com", "owner@example.com")).toBe(false);
    expect(isAdminEmail("owner@example.com", "")).toBe(false);
    expect(isAdminEmail(null, "owner@example.com")).toBe(false);
    expect(isAdminEmail("", ",")).toBe(false);
  });
});

describe("requireAdmin", () => {
  afterEach(() => {
    session.current = null;
    vi.unstubAllEnvs();
  });
  const post = (headers: Record<string, string>) => new Request("https://app.test/api/studio/posts", { method: "POST", headers });
  const status = async (req: Request) => {
    const r = await requireAdmin(req);
    return "error" in r ? r.error.status : 200;
  };

  it("lets an admin through", async () => {
    vi.stubEnv("ADMIN_EMAILS", "owner@example.com");
    session.current = { user: { id: "u1", email: "owner@example.com" } };
    expect(await status(post({ "content-type": "application/json", origin: "https://app.test" }))).toBe(200);
    expect(await status(new Request("https://app.test/api/studio/posts"))).toBe(200);
  });

  it("refuses signed-out users and non-admins", async () => {
    vi.stubEnv("ADMIN_EMAILS", "owner@example.com");
    expect(await status(new Request("https://app.test/api/studio/posts"))).toBe(401);
    session.current = { user: { id: "u2", email: "reader@example.com" } };
    expect(await status(new Request("https://app.test/api/studio/posts"))).toBe(403);
  });

  it("only takes same-origin JSON writes, even from an admin", async () => {
    vi.stubEnv("ADMIN_EMAILS", "owner@example.com");
    session.current = { user: { id: "u1", email: "owner@example.com" } };
    expect(await status(post({ "content-type": "text/plain" }))).toBe(415);
    expect(await status(post({ "content-type": "application/x-www-form-urlencoded", origin: "https://evil.test" }))).toBe(415);
    expect(await status(post({ "content-type": "application/json", origin: "https://evil.test" }))).toBe(403);
    // sandboxed pages and some privacy settings send "null": refused, not a server error
    expect(await status(post({ "content-type": "application/json", origin: "null" }))).toBe(403);
  });
});
