import type { Metadata } from "next";
import Link from "next/link";
import { GoogleButton } from "@/components/Account";
import { studioAccess } from "@/lib/server/admin";

export const metadata: Metadata = { title: "Studio · LearnAgram", robots: { index: false, follow: false } };

/** The Creator Studio (#25): only for emails in ADMIN_EMAILS. Every API route checks again. */
export default async function StudioLayout({ children }: { children: React.ReactNode }) {
  const access = await studioAccess();
  return (
    <div className="min-h-dvh bg-bg text-fg">
      <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-line bg-bg/90 px-4 py-3 backdrop-blur" style={{ paddingTop: "max(0.75rem, env(safe-area-inset-top))" }}>
        <Link href="/studio" className="font-bold">
          LearnAgram <span className="text-accent">Studio</span>
        </Link>
        <Link href="/" className="ml-auto text-sm text-muted hover:text-fg">
          Open the app ↗
        </Link>
      </header>
      {access.kind === "admin" ? (
        children
      ) : (
        <main className="mx-auto flex max-w-sm flex-col items-center gap-4 px-6 py-20 text-center">
          {access.kind === "signed-out" && (
            <>
              <p className="text-lg font-semibold">Sign in to use the Studio</p>
              <GoogleButton className="w-full" />
            </>
          )}
          {access.kind === "not-admin" && <p className="text-lg font-semibold">This account can&apos;t use the Studio.</p>}
          {access.kind === "unavailable" && <p className="text-lg font-semibold">The Studio needs a database and sign-in to be set up.</p>}
        </main>
      )}
    </div>
  );
}
