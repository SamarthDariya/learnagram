import Link from "next/link";

export default function PostNotFound() {
  return (
    <main className="flex h-dvh flex-col items-center justify-center gap-4 px-8 text-center">
      <h1 className="text-2xl font-bold">This post isn&apos;t available</h1>
      <p className="text-muted">The link may be wrong, or the post was taken down.</p>
      <Link href="/" className="brand-gradient rounded-full px-6 py-3 font-semibold text-white">
        Go to LearnAgram
      </Link>
    </main>
  );
}
