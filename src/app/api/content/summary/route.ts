import { NextResponse } from "next/server";
import { contentIndex, summary } from "@/lib/server/content";
import { idList, parseTrack } from "@/lib/server/contentInput";
import { readJson } from "@/lib/server/readJson";

/** Topic counts and reviews due, for Explore and Progress. */

const MAX_BODY_BYTES = 800_000;

export async function POST(req: Request) {
  const body = await readJson(req, MAX_BODY_BYTES);
  if ("error" in body) return body.error;
  const v = body.value as { track?: unknown; seen?: unknown; due?: unknown } | null;
  const track = parseTrack(v?.track);
  if (!track) return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  return NextResponse.json(summary(await contentIndex(), track, idList(v?.seen), idList(v?.due)));
}
