import { NextResponse } from "next/server";
import { auth, isAuthConfigured } from "@/auth";
import { getDb } from "@/db";
import { deleteUserState, loadUserState, syncUserState } from "@/lib/server/userState";
import { hitRateLimit, LIMITS, tooManyRequests } from "@/lib/server/rateLimit";
import { readJson } from "@/lib/server/readJson";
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
  const limited = await hitRateLimit(getDb(), `sync:user:${userId}`, LIMITS.syncPerUser);
  if (!limited.ok) return { error: tooManyRequests(limited.retryAfterSec) };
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

  const body = await readJson(req, MAX_BODY_BYTES);
  if ("error" in body) return body.error;
  const incoming = sanitizeState((body.value as { state?: unknown })?.state, Date.now());
  if (!incoming) return NextResponse.json({ error: "invalid_state" }, { status: 400 });

  const merged = await syncUserState(getDb(), u.userId, incoming);
  return NextResponse.json({ state: merged });
}

export async function DELETE() {
  const u = await requireUser();
  if ("error" in u) return u.error;
  await deleteUserState(getDb(), u.userId);
  return new NextResponse(null, { status: 204 });
}
