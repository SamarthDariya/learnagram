import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { NO_STORE, requireAdmin } from "@/lib/server/admin";
import { forgetContent } from "@/lib/server/content";
import { readJson } from "@/lib/server/readJson";
import { MAX_BULK_PUBLISH, publishMany } from "@/lib/server/studioStore";

/**
 * Bulk publish from the posts list: { posts: [{ id, base }] }, where base is the updatedAt the list
 * showed. Each post is published as saved, with the same checks as the editor; the response lists
 * what went live and what didn't (and why).
 */
export async function POST(req: Request) {
  const a = await requireAdmin(req);
  if ("error" in a) return a.error;
  const body = await readJson(req, 50_000);
  if ("error" in body) return body.error;
  const raw = (body.value && typeof body.value === "object" ? (body.value as { posts?: unknown }).posts : undefined) as unknown;
  const items = Array.isArray(raw)
    ? raw.filter((x): x is { id: string; base: string } => !!x && typeof x === "object" && typeof (x as { id?: unknown }).id === "string" && typeof (x as { base?: unknown }).base === "string")
    : [];
  if (!items.length || !Array.isArray(raw) || items.length !== raw.length)
    return NextResponse.json({ error: "invalid", problems: ["send { posts: [{ id, base }] }"] }, { status: 400, headers: NO_STORE });
  if (items.length > MAX_BULK_PUBLISH)
    return NextResponse.json({ error: "too_many", problems: [`at most ${MAX_BULK_PUBLISH} posts at a time`] }, { status: 400, headers: NO_STORE });
  const unique = [...new Map(items.map((x) => [x.id, x])).values()];
  const results = await publishMany(getDb(), unique, a.admin.id);
  if (results.some((r) => r.ok)) forgetContent();
  return NextResponse.json({ results }, { headers: NO_STORE });
}
