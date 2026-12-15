import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { isAuthConfigured } from "@/auth";
import { AccountProvider } from "@/components/Account";
import { StoreProvider } from "@/lib/store";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

// Rendered per request so runtime env vars (auth/database) are read on any host,
// not baked in at build time. See CLAUDE.md → Portability rules.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "LearnAgram",
  description: "Learn software engineering and JEE Physics one swipe at a time.",
  applicationName: "LearnAgram",
  appleWebApp: { capable: true, title: "LearnAgram", statusBarStyle: "black-translucent" },
  icons: { icon: "/icon.svg", apple: "/pwa-icon/180" },
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = {
  themeColor: "#0b0b10",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${geistSans.variable} ${geistMono.variable} antialiased`}>
        <StoreProvider>
          <AccountProvider enabled={isAuthConfigured()}>{children}</AccountProvider>
        </StoreProvider>
      </body>
    </html>
  );
}
