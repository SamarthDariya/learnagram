import { NextResponse } from "next/server";
import { parsePostDraft } from "@/content/parsePost";
import { getDb } from "@/db";
import { NO_STORE, requireAdmin } from "@/lib/server/admin";
import { readJson } from "@/lib/server/readJson";
import { MAX_POST_BYTES, parseEdit } from "@/lib/server/studioInput";
import { getStudioPost, saveDraft } from "@/lib/server/studioStore";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: Request, { params }: Ctx) {
  const a = await requireAdmin(req);
  if ("error" in a) return a.error;
  const post = await getStudioPost(getDb(), (await params).id);
  if (!post) return NextResponse.json({ error: "not_found" }, { status: 404, headers: NO_STORE });
  return NextResponse.json(post, { headers: NO_STORE });
}

/** Saves a draft: { post, base } where base is the updatedAt the editor loaded. */
export async function PUT(req: Request, { params }: Ctx) {
  const a = await requireAdmin(req);
  if ("error" in a) return a.error;
  const body = await readJson(req, MAX_POST_BYTES);
  if ("error" in body) return body.error;
  const e = parseEdit(body.value, (await params).id, parsePostDraft);
  if (!e.ok) return NextResponse.json({ error: "invalid", problems: e.problems }, { status: 400, headers: NO_STORE });
  const r = await saveDraft(getDb(), e.post, e.base);
  if (!r.ok) return NextResponse.json({ error: r.error, problems: r.problems }, { status: r.status, headers: NO_STORE });
  return NextResponse.json(r.value, { headers: NO_STORE });
}
