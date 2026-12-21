import type { ImportReport } from "@/lib/server/importStore";
import type { TrackId } from "@/content/types";

/**
 * The pure parts of `npm run content:import` (scripts/importBatch.ts): arguments, which posts to
 * publish, who may publish them without the owner's review, and where an imported file goes.
 */

export interface ImportArgs {
  /** write to the database (without it: the Studio's Check, nothing written) */
  write: boolean;
  /** publish the ready posts after importing */
  publish: boolean;
  /** the owner has read these drafts: lets --publish publish tracks that need a human review */
  reviewed: boolean;
  /** also replace drafts changed in the Studio since their import (the Import page's box) */
  replaceEdited: boolean;
  /** publish as this admin (default: the first email in ADMIN_EMAILS) */
  as?: string;
  /** files and folders, as given */
  paths: string[];
}

export function parseImportArgs(argv: readonly string[]): { ok: true; value: ImportArgs } | { ok: false; error: string } {
  const a: ImportArgs = { write: false, publish: false, reviewed: false, replaceEdited: false, paths: [] };
  for (let i = 0; i < argv.length; i++) {
    const x = argv[i];
    if (x === "--write") a.write = true;
    else if (x === "--publish") a.publish = true;
    else if (x === "--reviewed") a.reviewed = true;
    else if (x === "--replace-edited") a.replaceEdited = true;
    else if (x === "--as") {
      const v = argv[++i];
      if (!v || v.startsWith("--")) return { ok: false, error: "--as needs an email" };
      a.as = v;
    } else if (x.startsWith("--")) return { ok: false, error: `unknown option ${x}` };
    else a.paths.push(x);
  }
  if (!a.paths.length) return { ok: false, error: "name at least one batch file or folder" };
  if (a.publish && !a.write) return { ok: false, error: "--publish needs --write" };
  if (a.reviewed && !a.publish) return { ok: false, error: "--reviewed only goes with --publish" };
  return { ok: true, value: a };
}

/** The posts the Import page's "Publish N ready posts" would publish: imported (not skipped) and passing every check. */
export const readyPostIds = (report: Pick<ImportReport, "posts">): string[] => report.posts.filter((p) => p.action !== "skip" && p.notReady.length === 0).map((p) => p.id);

/**
 * Tracks whose posts are published without the owner reading them first (CLAUDE.md, "AI generates,
 * humans curate": the owner's exceptions). Every other track needs --reviewed.
 */
export const UNREVIEWED_PUBLISH_TRACKS: readonly TrackId[] = ["ai", "jee"];

/** Why these posts can't be published without --reviewed (empty: they can). `trackOf` is undefined for an unknown post. */
export function publishNeedsReview(postIds: readonly string[], trackOf: (postId: string) => TrackId | undefined, reviewed: boolean): string[] {
  if (reviewed) return [];
  const blocked = postIds.map((id) => ({ id, track: trackOf(id) })).filter((p) => !p.track || !UNREVIEWED_PUBLISH_TRACKS.includes(p.track));
  if (!blocked.length) return [];
  const byTrack = new Map<string, string[]>();
  for (const p of blocked) byTrack.set(p.track ?? "unknown track", [...(byTrack.get(p.track ?? "unknown track") ?? []), p.id]);
  return [...byTrack].map(([track, ids]) => `${ids.length} ${track} post${ids.length === 1 ? "" : "s"} need${ids.length === 1 ? "s" : ""} your review before publishing (${ids.join(", ")}): read the drafts, then add --reviewed, or publish them from the Studio`);
}

/** Where a file goes once imported: its `not-imported` folder becomes `imported` (undefined: it isn't in one). */
export function importedPath(file: string): string | undefined {
  const parts = file.split("/");
  const i = parts.lastIndexOf("not-imported");
  if (i < 0 || i === parts.length - 1) return undefined;
  parts[i] = "imported";
  return parts.join("/");
}
