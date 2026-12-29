import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PostArticle } from "@/components/article/PostArticle";
import { topicById } from "@/content/topics";
import { excerpt, postPath } from "@/lib/excerpt";
import { contentIndex, getPosts } from "@/lib/server/content";
import { siteUrl } from "@/lib/server/siteUrl";

/** A published post anyone can read without the app: for shared links and search engines (#110). */

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const post = (await contentIndex()).byId.get((await params).id);
  if (!post) return { title: "Post not found · LearnAgram", robots: { index: false } };
  const base = await siteUrl();
  const url = `${base}${postPath(post.id)}`;
  const description = excerpt(post.summary);
  // the version makes chat apps fetch a new picture after the post is edited
  const image = { url: `${url}/image?v=${post.version}`, width: 1200, height: 630, alt: post.hook };
  return {
    title: `${post.title} · LearnAgram`,
    description,
    alternates: { canonical: url },
    openGraph: { type: "article", siteName: "LearnAgram", title: post.title, description: post.hook, url, images: [image] },
    twitter: { card: "summary_large_image", title: post.title, description: post.hook, images: [image] },
  };
}

export default async function PostPage({ params }: Props) {
  const ix = await contentIndex();
  const post = ix.byId.get((await params).id);
  if (!post) notFound();
  const links = (ids?: string[]) => getPosts(ix, ids ?? []).map(({ id, title }) => ({ id, title }));
  const open = `/?c=${encodeURIComponent(post.id)}`;
  return (
    <div className="flex h-dvh flex-col">
      <header className="shrink-0 border-b border-line pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex h-14 max-w-xl items-center justify-between gap-3 px-4">
          <Link href="/" className="brand-text text-lg font-extrabold tracking-tight">
            LearnAgram
          </Link>
          <a href={open} className="brand-gradient rounded-full px-4 py-2 text-sm font-semibold text-white">
            Open in the app
          </a>
        </div>
      </header>
      <main className="min-h-0 flex-1 overflow-y-auto px-4 pt-6 pb-[max(2.5rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto max-w-xl">
          <PostArticle post={post} prerequisites={links(post.prerequisites)} related={links(post.related)} />
          <aside className="mt-10 rounded-2xl border border-line bg-surface p-5 text-center">
            <p className="font-semibold">Learn {topicById(post.topic)?.name ?? "more"} one swipe at a time</p>
            <p className="mt-1 text-sm text-muted">Short posts, quick checks, and reviews so it sticks. Free, no account needed.</p>
            <a href={open} className="brand-gradient mt-4 inline-block rounded-full px-6 py-3 font-semibold text-white">
              Start learning
            </a>
          </aside>
          <p className="mt-6 text-center text-xs text-muted">
            <Link href="/privacy">Privacy</Link> · <Link href="/terms">Terms</Link>
          </p>
        </div>
      </main>
    </div>
  );
}
