import { NextResponse } from "next/server";
import { OFFICIAL_CREATOR_ID } from "@/content/catalog";
import { MAX_BATCH_BYTES, parseBatch } from "@/content/importBatch";
import { TOPICS } from "@/content/topics";
import { getDb } from "@/db";
import { NO_STORE, requireAdmin } from "@/lib/server/admin";
import { forgetContent } from "@/lib/server/content";
import { importBatch, isIdClash } from "@/lib/server/importStore";
import { readJson } from "@/lib/server/readJson";

/**
 * Bulk import (#26): { batch, write, replaceEdited }. Without `write` it only reports what would happen.
 * `replaceEdited` also replaces drafts changed in the Studio since their import.
 * Posts land as drafts; nothing is published. Paths are saved as given and list only their published posts.
 */
export async function POST(req: Request) {
  const a = await requireAdmin(req);
  if ("error" in a) return a.error;
  const body = await readJson(req, MAX_BATCH_BYTES);
  if ("error" in body) return body.error;
  const r = (body.value && typeof body.value === "object" ? body.value : {}) as { batch?: unknown; write?: unknown; replaceEdited?: unknown };
  const batch = parseBatch(r.batch, TOPICS.map((t) => t.id));
  if (!batch.ok) return NextResponse.json({ error: "invalid", problems: batch.problems }, { status: 400, headers: NO_STORE });
  const write = r.write === true;
  let report;
  try {
    report = await importBatch(getDb(), batch.value, { write, creatorId: OFFICIAL_CREATOR_ID, replaceEdited: r.replaceEdited === true });
  } catch (e) {
    if (!isIdClash(e)) throw e;
    const problems = ["a post or concept with one of these ids was created while importing: press Check again"];
    return NextResponse.json({ error: "changed", problems }, { status: 409, headers: NO_STORE });
  }
  if (report.problems.length) return NextResponse.json({ error: "invalid", problems: report.problems, report }, { status: 400, headers: NO_STORE });
  // drafts and new concepts aren't served, but paths are: show them on this instance straight away
  if (write && report.paths.length) forgetContent();
  return NextResponse.json({ report, written: write }, { headers: NO_STORE });
}
