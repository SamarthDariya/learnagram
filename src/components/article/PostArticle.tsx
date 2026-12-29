import { topicById } from "@/content/topics";
import type { Block, PostView } from "@/content/types";
import { postPath } from "@/lib/excerpt";
import { safeLink, safeMedia } from "@/lib/urls";
import { TOPIC_COLOR } from "../topicStyle";
import { ArticleDiagram, ArticleQuiz } from "./interactive";

/** What the page needs about a linked post. */
export type PostLink = Pick<PostView, "id" | "title">;

/**
 * A whole post as one readable page (/p/<id>): the same blocks as the slides, top to bottom.
 * Rendered on the server, so readers and search engines get the text without JavaScript.
 */
export function PostArticle({ post, prerequisites, related }: { post: PostView; prerequisites: PostLink[]; related: PostLink[] }) {
  const topic = topicById(post.topic);
  const color = TOPIC_COLOR[post.topic];
  const source = post.source && safeLink(post.source.url);
  const has = (type: Block["type"]) => post.blocks.some((b) => b.type === type);
  return (
    <article className="flex flex-col gap-7">
      <header>
        <p className="text-xs font-semibold" style={{ color }}>
          {topic?.emoji} {topic?.name}
          {post.format.id !== "concept" && ` · ${post.format.name}`}
        </p>
        <h1 className="mt-2 text-3xl leading-tight font-extrabold tracking-tight text-balance">{post.title}</h1>
        <p className="mt-3 text-lg leading-snug text-fg/90">{post.hook}</p>
        <p className="mt-3 text-sm text-muted">By {post.creator.name}</p>
      </header>

      {/* some formats (incidents, for one) have no slide for these two */}
      {!has("summary") && <Summary label="In short" post={post} color={color} />}
      {post.blocks.map((b, i) => (
        <BlockSection key={i} block={b} post={post} color={color} />
      ))}
      {!has("takeaway") && <Takeaway post={post} color={color} />}

      {post.question && (
        <section>
          <Heading color={color}>Quick check</Heading>
          <ArticleQuiz q={post.question} />
        </section>
      )}

      {post.deeper && (
        <section>
          <Heading color={color}>Going deeper</Heading>
          <p className={PROSE}>{post.deeper}</p>
        </section>
      )}

      {post.source && (
        <p className="text-sm text-muted">
          Source:{" "}
          {source ? (
            <a href={source} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
              {post.source.title} ↗
            </a>
          ) : (
            post.source.title
          )}
        </p>
      )}

      <Links label="Learn first" posts={prerequisites} />
      <Links label="Learn next" posts={related} />
    </article>
  );
}

const PROSE = "text-[16px] leading-relaxed whitespace-pre-line text-fg/90";

function Heading({ color, children }: { color: string; children: React.ReactNode }) {
  return (
    <h2 className="mb-3 text-sm font-bold tracking-wide" style={{ color }}>
      {children}
    </h2>
  );
}

function Summary({ label, post, color }: { label: string; post: PostView; color: string }) {
  return (
    <section>
      <Heading color={color}>{label}</Heading>
      <p className={PROSE}>{post.summary}</p>
    </section>
  );
}

function Takeaway({ post, color }: { post: PostView; color: string }) {
  return (
    <section className="rounded-2xl border-l-4 bg-surface-2 p-4" style={{ borderColor: color }}>
      <h2 className="text-xs font-semibold text-muted">Takeaway</h2>
      <p className="mt-1 text-lg leading-snug font-bold">{post.takeaway}</p>
    </section>
  );
}

function BlockSection({ block: b, post, color }: { block: Block; post: PostView; color: string }) {
  switch (b.type) {
    case "summary":
      return <Summary label={b.label} post={post} color={color} />;
    case "takeaway":
      return <Takeaway post={post} color={color} />;
    case "text":
      return (
        <section>
          <Heading color={color}>{b.label}</Heading>
          <p className={PROSE}>{b.body}</p>
        </section>
      );
    case "list":
      return (
        <section>
          <Heading color={color}>{b.label}</Heading>
          <ol className="grid list-decimal gap-2 pl-5 text-[16px] leading-relaxed text-fg/90 marker:text-muted">
            {b.items.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ol>
        </section>
      );
    case "timeline":
      return (
        <section>
          <Heading color={color}>{b.label}</Heading>
          <ol className="grid gap-4 border-l border-line pl-4">
            {b.items.map((item, i) => (
              <li key={i}>
                <p className="text-xs font-semibold tabular-nums" style={{ color }}>
                  {item.time}
                </p>
                <p className="text-[16px] leading-snug text-fg/90">{item.event}</p>
              </li>
            ))}
          </ol>
        </section>
      );
    case "stats":
      return (
        <section>
          <Heading color={color}>{b.label}</Heading>
          <dl className="grid grid-cols-2 gap-3">
            {b.items.map((item, i) => (
              <div key={i} className="flex flex-col-reverse justify-end rounded-2xl border border-line bg-surface p-3">
                <dt className="mt-1 text-xs leading-snug text-muted">{item.label}</dt>
                <dd className="text-xl leading-tight font-extrabold" style={{ color }}>
                  {item.value}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      );
    case "code":
      return (
        <section>
          <Heading color={color}>{b.label}</Heading>
          <pre className="overflow-x-auto rounded-2xl border border-line bg-black/45 py-3 font-mono text-[13px] leading-relaxed text-fg/90" tabIndex={0} aria-label={b.language === "text" ? undefined : `${b.language} code`}>
            <code className="block w-max min-w-full">
              {b.code.split("\n").map((line, i) => (
                <span key={i} className={`block px-4 ${b.highlight?.includes(i + 1) ? "bg-bad/20" : ""}`}>
                  {line || " "}
                </span>
              ))}
            </code>
          </pre>
          {b.note && <p className={`mt-3 ${PROSE}`}>{b.note}</p>}
        </section>
      );
    case "compare":
      return (
        <section>
          <Heading color={color}>{b.label}</Heading>
          <div className="grid gap-3">
            {b.sides.map((side, i) => (
              <div key={i} className="rounded-2xl border border-line bg-surface p-4">
                <h3 className="font-bold">{side.name}</h3>
                <ul className="mt-2 grid list-disc gap-1 pl-5 text-[15px] leading-snug text-fg/90 marker:text-muted">
                  {side.points.map((pt, j) => (
                    <li key={j}>{pt}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      );
    case "choice":
      return (
        <section>
          <Heading color={color}>{b.label}</Heading>
          <div className="grid gap-3">
            {b.options.map((opt, i) => (
              <div key={i} className="rounded-2xl border border-line bg-surface p-4">
                <h3 className="font-bold">{opt.name}</h3>
                <p className="mt-1 text-[15px] leading-relaxed whitespace-pre-line text-fg/90">{opt.text}</p>
              </div>
            ))}
          </div>
        </section>
      );
    case "diagram":
      return (
        <section>
          <ArticleDiagram visual={{ scene: b.scene, steps: b.steps }} color={color} />
          <ol className="mt-3 grid list-decimal gap-1 pl-5 text-sm text-muted">
            {b.steps.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ol>
        </section>
      );
    case "image":
      return (
        <figure>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={safeMedia(b.src)} alt={b.alt} className="w-full rounded-2xl border border-line" loading="lazy" />
          {b.caption && <figcaption className="mt-2 text-sm text-muted">{b.caption}</figcaption>}
        </figure>
      );
    case "video":
      return <video src={safeMedia(b.src)} poster={safeMedia(b.poster)} aria-label={b.alt} className="w-full rounded-2xl border border-line" controls muted playsInline preload="metadata" />;
  }
}

function Links({ label, posts }: { label: string; posts: PostLink[] }) {
  if (!posts.length) return null;
  return (
    <nav aria-label={label}>
      <h2 className="mb-2 text-sm font-bold text-muted">{label}</h2>
      <ul className="grid gap-2">
        {posts.map((p) => (
          <li key={p.id}>
            <a href={postPath(p.id)} className="block rounded-xl border border-line bg-surface px-4 py-3 font-medium hover:border-accent">
              {p.title}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
