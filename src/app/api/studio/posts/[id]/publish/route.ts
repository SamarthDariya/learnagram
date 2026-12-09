import { NextResponse } from "next/server";
import { parsePostDraft } from "@/content/parsePost";
import { getDb } from "@/db";
import { NO_STORE, requireAdmin } from "@/lib/server/admin";
import { forgetContent } from "@/lib/server/content";
import { readJson } from "@/lib/server/readJson";
import { MAX_POST_BYTES, parseEdit } from "@/lib/server/studioInput";
import { publishPost } from "@/lib/server/studioStore";

type Ctx = { params: Promise<{ id: string }> };

/** Publishes { post, base }: checked, next version, snapshot, live. */
export async function POST(req: Request, { params }: Ctx) {
  const a = await requireAdmin(req);
  if ("error" in a) return a.error;
  const body = await readJson(req, MAX_POST_BYTES);
  if ("error" in body) return body.error;
  const e = parseEdit(body.value, (await params).id, parsePostDraft);
  if (!e.ok) return NextResponse.json({ error: "invalid", problems: e.problems }, { status: 400, headers: NO_STORE });
  const r = await publishPost(getDb(), e.post, e.base, a.admin.id);
  if (!r.ok) return NextResponse.json({ error: r.error, problems: r.problems }, { status: r.status, headers: NO_STORE });
  // this server shows it at once; others within their cache time (src/lib/server/content.ts)
  forgetContent();
  return NextResponse.json(r.value, { headers: NO_STORE });
}
