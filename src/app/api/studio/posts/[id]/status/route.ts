import { NextResponse } from "next/server";
import type { PostStatus } from "@/content/types";
import { getDb } from "@/db";
import { NO_STORE, requireAdmin } from "@/lib/server/admin";
import { forgetContent } from "@/lib/server/content";
import { readJson } from "@/lib/server/readJson";
import { setPostStatus } from "@/lib/server/studioStore";

type Ctx = { params: Promise<{ id: string }> };
const STATUSES: PostStatus[] = ["draft", "in_review", "rejected"];

/** { status, base }: unpublish (back to draft), mark ready for review, or reject. */
export async function POST(req: Request, { params }: Ctx) {
  const a = await requireAdmin(req);
  if ("error" in a) return a.error;
  const body = await readJson(req, 2_000);
  if ("error" in body) return body.error;
  const { status, base } = (body.value ?? {}) as { status?: unknown; base?: unknown };
  if (!STATUSES.includes(status as PostStatus) || typeof base !== "string") return NextResponse.json({ error: "invalid" }, { status: 400, headers: NO_STORE });
  const r = await setPostStatus(getDb(), (await params).id, status as PostStatus, base);
  if (!r.ok) return NextResponse.json({ error: r.error, problems: r.problems }, { status: r.status, headers: NO_STORE });
  forgetContent();
  return NextResponse.json(r.value, { headers: NO_STORE });
}
