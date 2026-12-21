import { describe, expect, it } from "vitest";
import { importedPath, parseImportArgs, publishNeedsReview, readyPostIds } from "./importCli";

describe("parseImportArgs", () => {
  it("is a dry run by default", () => {
    expect(parseImportArgs(["a.json"])).toEqual({ ok: true, value: { write: false, publish: false, reviewed: false, replaceEdited: false, paths: ["a.json"] } });
  });
  it("reads every option", () => {
    const r = parseImportArgs(["--write", "--publish", "--reviewed", "--replace-edited", "--as", "me@x.io", "a", "b"]);
    expect(r).toEqual({ ok: true, value: { write: true, publish: true, reviewed: true, replaceEdited: true, as: "me@x.io", paths: ["a", "b"] } });
  });
  it("refuses what makes no sense", () => {
    expect(parseImportArgs([]).ok).toBe(false);
    expect(parseImportArgs(["--publish", "a"]).ok).toBe(false);
    expect(parseImportArgs(["--write", "--reviewed", "a"]).ok).toBe(false);
    expect(parseImportArgs(["--as", "--write", "a"]).ok).toBe(false);
    expect(parseImportArgs(["--force", "a"]).ok).toBe(false);
  });
});

describe("readyPostIds", () => {
  it("keeps imported posts that pass every check", () => {
    const posts = [
      { id: "a", action: "create" as const, notReady: [] },
      { id: "b", action: "update" as const, notReady: [] },
      { id: "c", action: "skip" as const, notReady: [] },
      { id: "d", action: "create" as const, notReady: ["no quiz"] },
    ];
    expect(readyPostIds({ posts })).toEqual(["a", "b"]);
  });
});

describe("publishNeedsReview", () => {
  const tracks: Record<string, "ai" | "jee" | "se" | "finance"> = { a: "ai", j: "jee", s: "se", f: "finance" };
  const trackOf = (id: string) => tracks[id];
  it("lets ai and jee posts through", () => {
    expect(publishNeedsReview(["a", "j"], trackOf, false)).toEqual([]);
  });
  it("stops other tracks and unknown posts unless reviewed", () => {
    const r = publishNeedsReview(["a", "s", "f", "x"], trackOf, false);
    expect(r).toHaveLength(3);
    expect(r.join(" ")).toContain("se post needs your review");
    expect(r.join(" ")).toContain("unknown track");
    expect(publishNeedsReview(["s", "f", "x"], trackOf, true)).toEqual([]);
  });
});

describe("importedPath", () => {
  it("moves not-imported to imported", () => {
    expect(importedPath("content-drafts/ai/not-imported/llm.json")).toBe("content-drafts/ai/imported/llm.json");
    expect(importedPath("/abs/varsity/not-imported/sub/x.json")).toBe("/abs/varsity/imported/sub/x.json");
  });
  it("leaves other files where they are", () => {
    expect(importedPath("content-drafts/ddia/day-01.json")).toBeUndefined();
    expect(importedPath("content-drafts/ai/imported/x.json")).toBeUndefined();
  });
});
