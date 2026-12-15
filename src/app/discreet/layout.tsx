import type { Metadata, Viewport } from "next";

// Discreet mode: a neutral name and icon for the tab and for the app installed from this page
// (its own manifest, so the installed window says "Notes" and has no address bar).
export const metadata: Metadata = {
  title: "notes",
  description: "Notes",
  applicationName: "Notes",
  manifest: "/discreet/manifest.webmanifest",
  icons: { icon: "/notes-icon.svg", apple: "/notes-icon.svg" },
  appleWebApp: { capable: true, title: "Notes", statusBarStyle: "black" },
  robots: { index: false },
};

export const viewport: Viewport = { themeColor: "#1e1e1e" };

export default function DiscreetLayout({ children }: { children: React.ReactNode }) {
  return children;
}
