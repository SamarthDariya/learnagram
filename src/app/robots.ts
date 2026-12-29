import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/server/siteUrl";

export const dynamic = "force-dynamic";

export default async function robots(): Promise<MetadataRoute.Robots> {
  return { rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/studio"] }, sitemap: `${await siteUrl()}/sitemap.xml` };
}
