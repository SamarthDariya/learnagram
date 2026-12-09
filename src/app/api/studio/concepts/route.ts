import { NextResponse } from "next/server";
import { TOPICS } from "@/content/topics";
import { parseConcept } from "@/content/parsePost";
import { getDb } from "@/db";
import { NO_STORE, requireAdmin } from "@/lib/server/admin";
import { forgetContent } from "@/lib/server/content";
import { readJson } from "@/lib/server/readJson";
import { createConcept } from "@/lib/server/studioStore";

export async function POST(req: Request) {
  const a = await requireAdmin(req);
  if ("error" in a) return a.error;
  const body = await readJson(req, 20_000);
  if ("error" in body) return body.error;
  const c = parseConcept(body.value, TOPICS.map((t) => t.id));
  if (!c.ok) return NextResponse.json({ error: "invalid", problems: c.problems }, { status: 400, headers: NO_STORE });
  const r = await createConcept(getDb(), c.value);
  if (!r.ok) return NextResponse.json({ error: r.error, problems: r.problems }, { status: r.status, headers: NO_STORE });
  forgetContent();
  return NextResponse.json({ concept: r.value }, { status: 201, headers: NO_STORE });
}
