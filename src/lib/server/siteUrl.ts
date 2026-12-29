import "server-only";
import { headers } from "next/headers";

const clean = (raw: string | undefined): string | null => {
  try {
    const u = new URL(raw ?? "");
    return u.protocol === "https:" || u.protocol === "http:" ? u.origin : null;
  } catch {
    return null;
  }
};

/** The site's address from SITE_URL, or else from the request's own host. */
export function siteUrlFrom(configured: string | undefined, h: Pick<Headers, "get">): string {
  const set = clean(configured?.trim());
  if (set) return set;
  const host = (h.get("x-forwarded-host") ?? h.get("host") ?? "").split(",")[0].trim();
  const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);
  const proto = h.get("x-forwarded-proto")?.split(",")[0].trim() ?? (local ? "http" : "https");
  // the host comes from the request: only a plain host name is put into links
  return (/^(\[::1\]|[a-z0-9.-]+)(:\d+)?$/i.test(host) && clean(`${proto === "http" ? "http" : "https"}://${host}`)) || "http://localhost:3000";
}

/** Absolute links for share previews, canonical addresses and the sitemap. */
export const siteUrl = async () => siteUrlFrom(process.env.SITE_URL, await headers());
