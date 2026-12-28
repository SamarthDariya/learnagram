import { NextResponse } from "next/server";
import { contentIndex, feedPage } from "@/lib/server/content";
import { parseFeedRequest } from "@/lib/server/contentInput";
import { contentRateLimited } from "@/lib/server/memoryRateLimit";
import { readJson } from "@/lib/server/readJson";

/** One page of the feed. POST because the phone sends the ids it has seen. */

/** 3 lists of up to 5000 ids of up to 64 characters, with room to spare */
const MAX_BODY_BYTES = 1_200_000;

export async function POST(req: Request) {
  const limited = contentRateLimited(req);
  if (limited) return limited;
  const body = await readJson(req, MAX_BODY_BYTES);
  if ("error" in body) return body.error;
  const r = parseFeedRequest(body.value);
  if (!r) return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  return NextResponse.json(feedPage(await contentIndex(), r.mode, r.input, r.seed, r.offset));
}
