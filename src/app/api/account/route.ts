import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { auth, isAuthConfigured } from "@/auth";
import { getDb } from "@/db";
import { users } from "@/db/schema";

/**
 * DELETE → delete the signed-in user's account (see /privacy).
 * Progress, settings and the Google link are removed with it (ON DELETE CASCADE);
 * usage events stay, with the account link removed (ON DELETE SET NULL).
 */
export async function DELETE() {
  if (!isAuthConfigured()) return NextResponse.json({ error: "auth_not_configured" }, { status: 503 });
  const userId = (await auth())?.user?.id;
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  await getDb().delete(users).where(eq(users.id, userId));
  return new NextResponse(null, { status: 204 });
}
