import { NextResponse } from "next/server";
import { auth, isAuthConfigured } from "@/auth";
import { getDb, isDbConfigured } from "@/db";
import { events } from "@/db/schema";

/** Batched first-party usage events (see src/lib/track.ts). */

const TYPES = new Set([
  "session_start",
  "onboarding_complete",
  "concept_view",
  "quiz_answer",
  "bookmark",
  "unbookmark",
  "mark_known",
  "teach_more",
  "feed_mode",
  "sign_in",
  "daily_goal_reached",
]);
const ID = /^[A-Za-z0-9-]{1,64}$/;
const CONCEPT = /^[a-z0-9][a-z0-9-]{0,63}$/;
const MAX_EVENTS = 50;
const MAX_BODY_BYTES = 100_000;
/** accept client timestamps up to 7 days old or 1 hour ahead */
const TS_WINDOW = { past: 7 * 86_400_000, future: 3_600_000 };

export async function POST(req: Request) {
  // No database (e.g. local dev without DATABASE_URL): accept and drop.
  if (!isDbConfigured()) return new NextResponse(null, { status: 204 });

  const text = await req.text();
  if (text.length > MAX_BODY_BYTES) return NextResponse.json({ error: "too_large" }, { status: 413 });
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }
  const list = (body as { events?: unknown })?.events;
  if (!Array.isArray(list)) return NextResponse.json({ error: "invalid_events" }, { status: 400 });

  let userId: string | null = null;
  if (isAuthConfigured()) {
    const session = await auth();
    userId = session?.user?.id ?? null;
  }

  const now = Date.now();
  const rows = list
    .slice(0, MAX_EVENTS)
    .filter((e): e is Record<string, unknown> => typeof e === "object" && e !== null)
    .filter(
      (e) =>
        TYPES.has(e.type as string) &&
        typeof e.eid === "string" &&
        ID.test(e.eid) &&
        typeof e.anonId === "string" &&
        ID.test(e.anonId) &&
        typeof e.sessionId === "string" &&
        ID.test(e.sessionId) &&
        typeof e.ts === "number" &&
        e.ts > now - TS_WINDOW.past &&
        e.ts < now + TS_WINDOW.future,
    )
    .map((e) => {
      const props = typeof e.props === "object" && e.props !== null && !Array.isArray(e.props) ? (e.props as Record<string, unknown>) : null;
      return {
        eventId: e.eid as string,
        anonId: e.anonId as string,
        userId,
        sessionId: e.sessionId as string,
        type: e.type as string,
        conceptId: typeof e.conceptId === "string" && CONCEPT.test(e.conceptId) ? e.conceptId : null,
        props: props && JSON.stringify(props).length <= 2000 ? props : null,
        clientTs: new Date(e.ts as number),
      };
    });

  if (rows.length) await getDb().insert(events).values(rows).onConflictDoNothing({ target: events.eventId });
  return new NextResponse(null, { status: 204 });
}
