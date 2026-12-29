import type { MetadataRoute } from "next";
import { postPath } from "@/lib/excerpt";
import { contentIndex } from "@/lib/server/content";
import { siteUrl } from "@/lib/server/siteUrl";

// built per request: posts are in the database, which isn't there at build time
export const dynamic = "force-dynamic";

/** Every published post's public page, for search engines. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [base, ix] = await Promise.all([siteUrl(), contentIndex()]);
  return [{ url: `${base}/` }, ...ix.views.map((v) => ({ url: `${base}${postPath(v.id)}` }))];
}
