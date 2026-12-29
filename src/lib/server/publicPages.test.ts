import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { PostArticle } from "@/components/article/PostArticle";
import type { PostView } from "@/content/types";
import { excerpt, pictureText } from "@/lib/excerpt";
import { indexCatalog, seedCatalog } from "./content";
import { siteUrlFrom } from "./siteUrl";

const seed = seedCatalog();
const hidden = seed.posts[0].id;
const ix = indexCatalog({ ...seed, posts: seed.posts.map((p) => (p.id === hidden ? { ...p, status: "draft" as const } : p)) });
vi.mock("next/headers", () => ({ headers: async () => new Headers({ host: "learn.example", "x-forwarded-proto": "https" }) }));
vi.mock("./content", async (original) => ({ ...(await original<typeof import("./content")>()), contentIndex: async () => ix }));

const html = (post: PostView) => renderToStaticMarkup(createElement(PostArticle, { post, prerequisites: [], related: [] }));
const escaped = (s: string) => renderToStaticMarkup(createElement("i", null, s)).slice(3, -4);

describe("public post page", () => {
  it("shows all the text of every kind of block", () => {
    const seen = new Set<string>();
    for (const post of ix.views) {
      const page = html(post);
      const texts = [post.title, post.hook, post.summary, post.takeaway, post.deeper, post.question?.prompt, post.source?.title];
      for (const b of post.blocks) {
        seen.add(b.type);
        if ("label" in b) texts.push(b.label);
        if (b.type === "text") texts.push(b.body);
        if (b.type === "list") texts.push(...b.items);
        if (b.type === "timeline") texts.push(...b.items.flatMap((i) => [i.time, i.event]));
        if (b.type === "stats") texts.push(...b.items.flatMap((i) => [i.value, i.label]));
        if (b.type === "code") texts.push(b.note, ...b.code.split("\n"));
        if (b.type === "compare") texts.push(...b.sides.flatMap((s) => [s.name, ...s.points]));
        if (b.type === "choice") texts.push(...b.options.flatMap((o) => [o.name, o.text]));
        if (b.type === "diagram") texts.push(...b.steps);
      }
      for (const t of texts) if (t) expect(page, `${post.id}: ${t.slice(0, 40)}`).toContain(escaped(t));
    }
    for (const type of ["text", "code", "timeline", "stats", "compare", "takeaway", "diagram"]) expect(seen, type).toContain(type);
  });

  it("escapes markup and drops links that aren't https", () => {
    const page = html({ ...ix.views[0], title: "<script>alert(1)</script>", source: { title: "Source", url: "javascript:alert(1)" } });
    expect(page).not.toContain("<script>");
    expect(page).not.toContain("javascript:");
  });

  it("doesn't exist for a draft or unknown post", async () => {
    const { default: Page, generateMetadata } = await import("@/app/p/[id]/page");
    const { GET: image } = await import("@/app/p/[id]/image/route");
    for (const id of [hidden, "no-such-post"]) {
      const params = Promise.resolve({ id });
      await expect(Page({ params })).rejects.toThrow(/NEXT_HTTP_ERROR_FALLBACK;404|NEXT_NOT_FOUND/);
      expect((await generateMetadata({ params })).robots).toEqual({ index: false });
      expect((await image(new Request("http://x"), { params })).status).toBe(404);
    }
  });

  it("describes itself for shares with absolute addresses", async () => {
    const { generateMetadata } = await import("@/app/p/[id]/page");
    const post = ix.views[0];
    const m = await generateMetadata({ params: Promise.resolve({ id: post.id }) });
    expect(m.alternates?.canonical).toBe(`https://learn.example/p/${post.id}`);
    expect(m.openGraph?.images).toEqual([expect.objectContaining({ url: `https://learn.example/p/${post.id}/image?v=${post.version}` })]);
    expect(m.description!.length).toBeLessThanOrEqual(160);
  });

  it("lists every published post in the sitemap, and nothing else", async () => {
    const { default: sitemap } = await import("@/app/sitemap");
    const urls = (await sitemap()).map((e) => e.url);
    expect(urls).toEqual(["https://learn.example/", ...ix.views.map((v) => `https://learn.example/p/${v.id}`)]);
    expect(urls).not.toContain(`https://learn.example/p/${hidden}`);
  });
});

describe("siteUrlFrom", () => {
  const h = (v: Record<string, string>) => new Headers(v);
  it("prefers SITE_URL, then the request's host", () => {
    expect(siteUrlFrom("https://learn.example/x/", h({ host: "other" }))).toBe("https://learn.example");
    expect(siteUrlFrom(undefined, h({ host: "a.example" }))).toBe("https://a.example");
    expect(siteUrlFrom("not a url", h({ host: "localhost:3000" }))).toBe("http://localhost:3000");
    expect(siteUrlFrom("", h({ host: "in", "x-forwarded-host": "out.example", "x-forwarded-proto": "https" }))).toBe("https://out.example");
  });
  it("doesn't put a malformed host into links", () => {
    for (const host of ['x"><script>', "a.example/evil", "user@a.example", ""]) expect(siteUrlFrom(undefined, { get: (k) => (k === "host" ? host : null) })).toBe("http://localhost:3000");
  });
});

describe("pictureText", () => {
  it("replaces symbols the picture font can't draw", () => {
    expect(pictureText("A ₹20 dividend, ₹ 5 more, √n steps")).toBe("A Rs 20 dividend, Rs 5 more, square root of n steps");
    expect(pictureText("up to 10¹⁸, 2ⁿ or 10⁻³ → x ≤ π")).toBe("up to 10^18, 2^n or 10^-3 -> x <= pi");
    expect(pictureText("x² + 10⁴ − €5 “ok”…")).toBe("x² + 10⁴ − €5 “ok”…");
  });
});

describe("excerpt", () => {
  it("keeps short text and cuts long text at a word", () => {
    expect(excerpt("One\n\ntwo")).toBe("One two");
    const long = excerpt("word ".repeat(80));
    expect(long.length).toBeLessThanOrEqual(160);
    expect(long.endsWith("word…")).toBe(true);
    expect(excerpt("x".repeat(300))).toHaveLength(160);
  });
});
