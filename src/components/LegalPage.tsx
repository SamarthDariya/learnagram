import Link from "next/link";

export const LEGAL_UPDATED = "28 December 2026";

/** Optional public contact address for privacy requests (env var, see .env.example). */
export const contactEmail = () => process.env.CONTACT_EMAIL?.trim() || null;

export function LegalPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="h-full overflow-y-auto px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))]">
      <article className="mx-auto flex max-w-xl flex-col gap-4 text-sm leading-relaxed text-fg/90 [&_h2]:mt-3 [&_h2]:text-base [&_h2]:font-semibold [&_h2]:text-fg [&_li]:ml-5 [&_li]:list-disc [&_a]:underline">
        <Link href="/" className="text-muted no-underline!">
          ← Back to LearnAgram
        </Link>
        <h1 className="text-2xl font-bold text-fg">{title}</h1>
        <p className="text-xs text-muted">Last updated {LEGAL_UPDATED}</p>
        {children}
      </article>
    </main>
  );
}
