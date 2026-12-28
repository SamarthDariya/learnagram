import { NextResponse } from "next/server";
import { contentIndex, publishedTracks } from "@/lib/server/content";

/** The tracks with at least one published post, so Onboarding and Progress don't offer an empty one. */
export async function GET() {
  return NextResponse.json(
    { tracks: publishedTracks(await contentIndex()) },
    { headers: { "Cache-Control": "public, max-age=30, s-maxage=60, stale-while-revalidate=600" } },
  );
}

// answered per request: at build time there may be no database, and the content files don't hold every track
export const dynamic = "force-dynamic";
