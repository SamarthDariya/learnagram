import { NextResponse } from "next/server";
import { parsePostDraft } from "@/content/parsePost";
import { OFFICIAL_CREATOR_ID } from "@/content/catalog";
import { getDb } from "@/db";
import { NO_STORE, requireAdmin } from "@/lib/server/admin";
import { readJson } from "@/lib/server/readJson";
import { MAX_POST_BYTES } from "@/lib/server/studioInput";
import { createDraft, listStudioPosts } from "@/lib/server/studioStore";

/** Every post, whatever its status, newest change first. */
export async function GET(req: Request) {
  const a = await requireAdmin(req);
  if ("error" in a) return a.error;
  return NextResponse.json({ posts: await listStudioPosts(getDb()) }, { headers: NO_STORE });
}

/** Creates a draft. Studio posts are LearnAgram's own until creator accounts exist (#12). */
export async function POST(req: Request) {
  const a = await requireAdmin(req);
  if ("error" in a) return a.error;
  const body = await readJson(req, MAX_POST_BYTES);
  if ("error" in body) return body.error;
  const d = parsePostDraft(body.value);
  if (!d.ok) return NextResponse.json({ error: "invalid", problems: d.problems }, { status: 400, headers: NO_STORE });
  const r = await createDraft(getDb(), d.value, OFFICIAL_CREATOR_ID);
  if (!r.ok) return NextResponse.json({ error: r.error, problems: r.problems }, { status: r.status, headers: NO_STORE });
  return NextResponse.json(r.value, { status: 201, headers: NO_STORE });
}
