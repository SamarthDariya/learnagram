import type { MetadataRoute } from "next";

/**
 * The app's install manifest, at the same URL Next's manifest file convention used. A route (linked
 * from the root layout's metadata) instead of src/app/manifest.ts, because the file convention is
 * added to every page and /discreet needs its own manifest (src/app/discreet/manifest.webmanifest).
 */
export function GET() {
  const manifest: MetadataRoute.Manifest = {
    name: "LearnAgram",
    short_name: "LearnAgram",
    description: "Learn software engineering and JEE Physics one swipe at a time.",
    start_url: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#0b0b10",
    theme_color: "#0b0b10",
    icons: [
      { src: "/pwa-icon/192", sizes: "192x192", type: "image/png" },
      { src: "/pwa-icon/512", sizes: "512x512", type: "image/png" },
      { src: "/pwa-icon/512", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
    ],
  };
  return Response.json(manifest, { headers: { "Content-Type": "application/manifest+json" } });
}
