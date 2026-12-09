import type { PostDraft } from "@/content/parsePost";

/** Largest post body the Studio accepts, in bytes. */
export const MAX_POST_BYTES = 100_000;

/** An editor request: { post, base }. The id in the body must match the URL (ids never change). */
export function parseEdit(
  raw: unknown,
  id: string,
  parse: (raw: unknown) => { ok: true; value: PostDraft } | { ok: false; problems: string[] },
): { ok: true; post: PostDraft; base: string } | { ok: false; problems: string[] } {
  const r = (raw && typeof raw === "object" ? raw : {}) as { post?: unknown; base?: unknown };
  if (typeof r.base !== "string" || Number.isNaN(new Date(r.base).getTime())) return { ok: false, problems: ["missing base (the version you started from)"] };
  const d = parse(r.post);
  if (!d.ok) return d;
  if (d.value.id !== id) return { ok: false, problems: ["a post's id can't change"] };
  return { ok: true, post: d.value, base: r.base };
}
