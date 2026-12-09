import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { NO_STORE, requireAdmin } from "@/lib/server/admin";
import { listConcepts, listTemplates } from "@/lib/server/studioStore";

/** What the editor needs to offer: formats (templates) and concepts. */
export async function GET(req: Request) {
  const a = await requireAdmin(req);
  if ("error" in a) return a.error;
  const [templates, concepts] = await Promise.all([listTemplates(getDb()), listConcepts(getDb())]);
  return NextResponse.json({ templates, concepts }, { headers: NO_STORE });
}
