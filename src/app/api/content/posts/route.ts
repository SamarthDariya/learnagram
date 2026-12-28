import { NextResponse } from "next/server";
import { contentIndex, getPosts, MAX_POSTS_PER_REQUEST } from "@/lib/server/content";
import { idList } from "@/lib/server/contentInput";
import { contentRateLimited } from "@/lib/server/memoryRateLimit";

/** Posts by id: /api/content/posts?ids=a,b,c (saved posts, share links, related posts). */
export async function GET(req: Request) {
  const limited = contentRateLimited(req);
  if (limited) return limited;
  const raw = new URL(req.url).searchParams.get("ids") ?? "";
  const ids = idList(raw.split(","), MAX_POSTS_PER_REQUEST);
  return NextResponse.json(
    { posts: getPosts(await contentIndex(), ids) },
    // A published edit shows up within about a minute.
    { headers: { "Cache-Control": "public, max-age=30, s-maxage=60, stale-while-revalidate=600" } },
  );
}
