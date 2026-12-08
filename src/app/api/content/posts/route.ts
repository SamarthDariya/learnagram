import { NextResponse } from "next/server";
import { getPosts, MAX_POSTS_PER_REQUEST } from "@/lib/server/content";
import { idList } from "@/lib/server/contentInput";

/** Posts by id: /api/content/posts?ids=a,b,c (saved posts, share links, related posts). */
export async function GET(req: Request) {
  const raw = new URL(req.url).searchParams.get("ids") ?? "";
  const ids = idList(raw.split(","), MAX_POSTS_PER_REQUEST);
  return NextResponse.json(
    { posts: getPosts(ids) },
    // Posts change rarely; a fixed post shows up within a few minutes.
    { headers: { "Cache-Control": "public, max-age=60, s-maxage=300, stale-while-revalidate=86400" } },
  );
}
