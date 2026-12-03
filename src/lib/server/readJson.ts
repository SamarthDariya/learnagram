import "server-only";
import { NextResponse } from "next/server";

/** Read a JSON body with a limit in bytes (not characters). */
export async function readJson(req: Request, maxBytes: number): Promise<{ value: unknown } | { error: NextResponse }> {
  const tooLarge = () => ({ error: NextResponse.json({ error: "too_large" }, { status: 413 }) });
  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > maxBytes) return tooLarge();
  const buf = await req.arrayBuffer();
  if (buf.byteLength > maxBytes) return tooLarge();
  try {
    return { value: JSON.parse(new TextDecoder().decode(buf)) };
  } catch {
    return { error: NextResponse.json({ error: "invalid_json" }, { status: 400 }) };
  }
}
