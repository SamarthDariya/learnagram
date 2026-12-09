import "server-only";
import { NextResponse } from "next/server";
import { auth, isAuthConfigured } from "@/auth";
import { isDbConfigured } from "@/db";

/**
 * Who may use the Studio: signed-in users whose email is in ADMIN_EMAILS (comma-separated).
 * No separate admin accounts; it's the same Google sign-in as the app.
 */
export function isAdminEmail(email: string | null | undefined, list = process.env.ADMIN_EMAILS ?? ""): boolean {
  if (!email) return false;
  const admins = list
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return admins.includes(email.trim().toLowerCase());
}

export type Admin = { id: string; email: string };

export type StudioAccess = { kind: "admin"; admin: Admin } | { kind: "signed-out" } | { kind: "not-admin" } | { kind: "unavailable" };

export async function studioAccess(): Promise<StudioAccess> {
  if (!isAuthConfigured() || !isDbConfigured()) return { kind: "unavailable" };
  const session = await auth();
  const user = session?.user;
  if (!user?.id) return { kind: "signed-out" };
  if (!isAdminEmail(user.email)) return { kind: "not-admin" };
  return { kind: "admin", admin: { id: user.id, email: user.email! } };
}

/**
 * For Studio API routes: the admin, or the response to send. Writes must be same-origin JSON:
 * browsers can't send a cross-site JSON request without a CORS preflight, which we never allow.
 */
export async function requireAdmin(req: Request): Promise<{ admin: Admin } | { error: NextResponse }> {
  if (req.method !== "GET") {
    const type = req.headers.get("content-type") ?? "";
    const origin = req.headers.get("origin");
    if (!type.startsWith("application/json")) return { error: NextResponse.json({ error: "json_only" }, { status: 415 }) };
    if (origin && !sameHost(origin, req.url)) return { error: NextResponse.json({ error: "bad_origin" }, { status: 403 }) };
  }
  const access = await studioAccess();
  if (access.kind === "admin") return { admin: access.admin };
  return { error: NextResponse.json({ error: access.kind }, { status: access.kind === "signed-out" ? 401 : access.kind === "unavailable" ? 503 : 403 }) };
}

/** "null" (sent by sandboxed pages and some privacy settings) and other unparsable origins are not ours. */
function sameHost(origin: string, url: string): boolean {
  try {
    return new URL(origin).host === new URL(url).host;
  } catch {
    return false;
  }
}

export const NO_STORE = { "Cache-Control": "no-store" };
