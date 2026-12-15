/** The install manifest for discreet mode: installs as "Notes", opens /discreet in its own window. */
export function GET() {
  return Response.json(
    {
      name: "Notes",
      short_name: "Notes",
      id: "/discreet",
      start_url: "/discreet",
      scope: "/discreet",
      display: "standalone",
      background_color: "#1e1e1e",
      theme_color: "#1e1e1e",
      icons: [{ src: "/notes-icon.svg", sizes: "any", type: "image/svg+xml" }],
    },
    { headers: { "Content-Type": "application/manifest+json" } },
  );
}
