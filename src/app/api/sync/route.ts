import { NextResponse } from "next/server";
import { auth, isAuthConfigured } from "@/auth";
import { getDb } from "@/db";
import { mergeStates } from "@/lib/merge";
import { deleteUserState, loadUserState, saveUserState } from "@/lib/server/userState";
import { sanitizeState } from "@/lib/validate";

/**
 * Progress sync for signed-in users.
 *  GET    → the server copy
 *  POST   → body { state }: merge the device copy into the server copy, return the merged state
 *  DELETE → wipe this user's learning state ("Reset progress")
 */

const MAX_BODY_BYTES = 2_000_000;

async function requireUser() {
  if (!isAuthConfigured()) return { error: NextResponse.json({ error: "auth_not_configured" }, { status: 503 }) };
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return { error: NextResponse.json({ error: "unauthorized" }, { status: 401 }) };
  return { userId };
}

export async function GET() {
  const u = await requireUser();
  if ("error" in u) return u.error;
  const state = await loadUserState(getDb(), u.userId);
  return NextResponse.json({ state });
}

export async function POST(req: Request) {
  const u = await requireUser();
  if ("error" in u) return u.error;

  const text = await req.text();
  if (text.length > MAX_BODY_BYTES) return NextResponse.json({ error: "too_large" }, { status: 413 });
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }
  const incoming = sanitizeState((body as { state?: unknown })?.state);
  if (!incoming) return NextResponse.json({ error: "invalid_state" }, { status: 400 });

  const db = getDb();
  const merged = mergeStates(await loadUserState(db, u.userId), incoming);
  await saveUserState(db, u.userId, merged);
  return NextResponse.json({ state: merged });
}

export async function DELETE() {
  const u = await requireUser();
  if ("error" in u) return u.error;
  await deleteUserState(getDb(), u.userId);
  return new NextResponse(null, { status: 204 });
}
