import { NextResponse } from "next/server";
import { contentIndex, search } from "@/lib/server/content";
import { parseTrack } from "@/lib/server/contentInput";
import { contentRateLimited } from "@/lib/server/memoryRateLimit";

/** Explore search: /api/content/search?track=jee&q=gauss */
export async function GET(req: Request) {
  const limited = contentRateLimited(req);
  if (limited) return limited;
  const params = new URL(req.url).searchParams;
  const track = parseTrack(params.get("track"));
  if (!track) return NextResponse.json({ error: "invalid_track" }, { status: 400 });
  return NextResponse.json(
    { hits: search(await contentIndex(), track, params.get("q") ?? "") },
    { headers: { "Cache-Control": "public, max-age=30, s-maxage=60, stale-while-revalidate=600" } },
  );
}
