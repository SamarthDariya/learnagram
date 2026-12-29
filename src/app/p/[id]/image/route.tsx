import { ImageResponse } from "next/og";
import { TOPIC_COLOR } from "@/components/topicStyle";
import { topicById } from "@/content/topics";
import { excerpt, pictureText } from "@/lib/excerpt";
import { contentIndex } from "@/lib/server/content";
import { contentRateLimited } from "@/lib/server/memoryRateLimit";

/** The picture shown when a post's link is shared (1200×630). Limited per IP: drawing one costs CPU. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const limited = contentRateLimited(req);
  if (limited) return limited;
  const post = (await contentIndex()).byId.get((await params).id);
  if (!post) return new Response("Not found", { status: 404 });
  const color = TOPIC_COLOR[post.topic];
  const hook = excerpt(pictureText(post.hook), 170);
  // no emoji: ImageResponse would fetch their pictures from another site
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72, background: "#0b0b10", color: "#f3f3f7", borderTop: `16px solid ${color}` }}>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 30, color }}>{topicById(post.topic)?.name ?? ""}</div>
          <div style={{ marginTop: 20, fontSize: hook.length > 110 ? 50 : 62, lineHeight: 1.18 }}>{hook}</div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 30 }}>
          <div style={{ color: "#9b9bb0", maxWidth: 780 }}>{excerpt(pictureText(post.title), 60)}</div>
          <div style={{ color: "#c4a5fb" }}>LearnAgram</div>
        </div>
      </div>
    ),
    { width: 1200, height: 630, headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400" } },
  );
}
