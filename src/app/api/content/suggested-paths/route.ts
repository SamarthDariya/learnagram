import { NextResponse } from "next/server";
import { contentIndex, suggestPaths } from "@/lib/server/content";
import { parseInput } from "@/lib/server/contentInput";
import { contentRateLimited } from "@/lib/server/memoryRateLimit";

/** Paths to start with, for the end of onboarding: /api/content/suggested-paths?track=ai&level=1&interests=llms,mlops */
export async function GET(req: Request) {
  const limited = contentRateLimited(req);
  if (limited) return limited;
  const q = new URL(req.url).searchParams;
  const input = parseInput({ track: q.get("track"), level: Number(q.get("level")), interests: (q.get("interests") ?? "").split(",") });
  if (!input) return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  return NextResponse.json(
    { paths: suggestPaths(await contentIndex(), input) },
    { headers: { "Cache-Control": "public, max-age=30, s-maxage=60, stale-while-revalidate=600" } },
  );
}
