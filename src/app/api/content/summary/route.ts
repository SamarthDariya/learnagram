import { NextResponse } from "next/server";
import { contentIndex, summary } from "@/lib/server/content";
import { idList, parseTrack } from "@/lib/server/contentInput";
import { contentRateLimited } from "@/lib/server/memoryRateLimit";
import { readJson } from "@/lib/server/readJson";

/** Topic counts, reviews due and missed quick checks, for Explore and Progress. */

/** 3 lists of up to 5000 ids of up to 64 characters, with room to spare */
const MAX_BODY_BYTES = 1_200_000;

export async function POST(req: Request) {
  const limited = contentRateLimited(req);
  if (limited) return limited;
  const body = await readJson(req, MAX_BODY_BYTES);
  if ("error" in body) return body.error;
  const v = body.value as { track?: unknown; seen?: unknown; due?: unknown; missed?: unknown } | null;
  const track = parseTrack(v?.track);
  if (!track) return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  return NextResponse.json(summary(await contentIndex(), track, idList(v?.seen), idList(v?.due), idList(v?.missed)));
}
