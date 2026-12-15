"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PathCard, PostView } from "@/content/types";
import { fetchFeedPage, fetchPosts, fetchSummary } from "@/lib/content";
import { fileName, postLines, type Line, type LineKind } from "@/lib/discreet";
import { feedInputFrom, type FeedInput } from "@/lib/feed";
import { useStore } from "@/lib/store";

/**
 * Discreet mode (/discreet): the feed and paths as markdown files in a dark code editor, for
 * reading on a laptop without the screen looking like a social feed to people walking past.
 * Same content API and the same progress (seen, quick-check answers) as the app.
 * Keys: j or ] for the next file, k or [ for the previous one, x to mark it done.
 * "- [ ] done" under the title is the app's "I know this" tick: shown much less often from then on.
 */

const FEED = "feed";
/** a file counts as seen after it has been open this long (the app's slides use a similar delay) */
const SEEN_AFTER_MS = 3000;

const COLOR: Record<LineKind, string> = {
  meta: "#808080",
  h1: "#569cd6",
  h2: "#569cd6",
  quote: "#6a9955",
  text: "#d4d4d4",
  list: "#d4d4d4",
  fence: "#808080",
  code: "#ce9178",
  table: "#d4d4d4",
  blank: "#d4d4d4",
};

export function DiscreetEditor() {
  const { state, hydrated, markSeen, recordAnswer, markKnown } = useStore();
  const input = useRef<FeedInput | null>(null);
  const seed = useRef(0);
  const [feed, setFeed] = useState<PostView[]>([]);
  const [next, setNext] = useState<number | null>(0);
  const [loading, setLoading] = useState(false);
  const [paths, setPaths] = useState<PathCard[]>([]);
  const [pathPosts, setPathPosts] = useState<Record<string, PostView[]>>({});
  const [expanded, setExpanded] = useState<Record<string, boolean>>({ [FEED]: true });
  const [current, setCurrent] = useState<{ folder: string; id: string } | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const editor = useRef<HTMLDivElement>(null);

  const loadMore = useCallback(() => {
    if (!input.current || next === null || loading) return;
    setLoading(true);
    fetchFeedPage({ kind: "discover" }, input.current, seed.current, next)
      .then((page) => {
        const posts = page.items.map((i) => i.post);
        setFeed((f) => [...f, ...posts.filter((p) => !f.some((x) => x.id === p.id))]);
        setNext(page.next);
        setCurrent((c) => c ?? (posts[0] ? { folder: FEED, id: posts[0].id } : null));
      })
      .catch(() => setNext(null))
      .finally(() => setLoading(false));
  }, [next, loading]);

  // The feed's order is fixed when it starts, like the app's (one snapshot of what you've seen).
  useEffect(() => {
    if (!hydrated || input.current) return;
    input.current = feedInputFrom(state);
    seed.current = Math.floor(Math.random() * 2_000_000_000) + 1;
    loadMore();
    fetchSummary(input.current).then((s) => setPaths(s?.pathList ?? []));
  }, [hydrated, state, loadMore]);

  const filesIn = useCallback((folder: string) => (folder === FEED ? feed : (pathPosts[folder] ?? [])), [feed, pathPosts]);

  const openFolder = (id: string) => {
    setExpanded((e) => ({ ...e, [id]: !e[id] }));
    const path = paths.find((p) => p.id === id);
    if (path && !pathPosts[id]) fetchPosts(path.postIds).then((posts) => setPathPosts((pp) => ({ ...pp, [id]: posts })));
  };

  const step = useCallback(
    (by: 1 | -1) => {
      if (!current) return;
      const files = filesIn(current.folder);
      const i = files.findIndex((p) => p.id === current.id) + by;
      if (i >= 0 && i < files.length) setCurrent({ folder: current.folder, id: files[i].id });
      if (current.folder === FEED && i >= files.length - 2) loadMore();
    },
    [current, filesIn, loadMore],
  );

  const post = current ? filesIn(current.folder).find((p) => p.id === current.id) : undefined;
  const known = post ? state.known.includes(post.conceptId) : false;
  // like the app's tick: once known it stays known, and the reader moves on to the next file
  const markDone = useCallback(() => {
    if (!post || state.known.includes(post.conceptId)) return;
    markKnown(post.conceptId);
    step(1);
  }, [post, state.known, markKnown, step]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "j" || e.key === "]") step(1);
      if (e.key === "k" || e.key === "[") step(-1);
      if (e.key === "x") markDone();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [step, markDone]);

  // a new file starts at the top, renames the tab, and counts as seen after a few seconds
  useEffect(() => {
    editor.current?.scrollTo(0, 0);
    document.title = post ? `${fileName(post)} — notes` : "notes";
    if (!post) return;
    const timer = setTimeout(() => markSeen(post.conceptId), SEEN_AFTER_MS);
    return () => clearTimeout(timer);
  }, [post, markSeen]);

  const lines = useMemo(() => (post ? postLines(post) : []), [post]);
  const answered = post ? answers[post.id] : undefined;
  const answer = (i: number) => {
    if (!post?.question || answered !== undefined) return;
    setAnswers((a) => ({ ...a, [post.id]: i }));
    recordAnswer(post.conceptId, i === post.question.answer);
  };

  let n = 0;
  const row = (key: string, kind: LineKind, text: React.ReactNode, onClick?: () => void) => {
    n++;
    return (
      <div key={key} className="grid grid-cols-[3.5rem_1fr]" onClick={onClick} style={onClick ? { cursor: "pointer" } : undefined}>
        <span className="pr-5 text-right text-[#6e7681] select-none">{n}</span>
        <span className="whitespace-pre-wrap" style={{ color: COLOR[kind], fontWeight: kind === "h1" || kind === "h2" ? 600 : undefined }}>
          {text || " "}
        </span>
      </div>
    );
  };
  const quiz = post?.question;

  return (
    <div className="fixed inset-0 flex flex-col bg-[#1e1e1e] font-mono text-[13px] leading-[1.6] text-[#cccccc]">
      <div className="flex h-9 shrink-0 items-stretch bg-[#252526] text-[12px]">
        <div className="flex items-center gap-2 border-t border-[#007acc] bg-[#1e1e1e] px-3 text-[#ffffff]">
          <span className="text-[#519aba]">M↓</span>
          {post ? fileName(post) : "untitled"}
        </div>
      </div>
      <div className="flex min-h-0 flex-1">
        <aside className="hidden w-64 shrink-0 overflow-y-auto bg-[#252526] py-2 text-[12px] select-none md:block">
          <p className="px-4 pb-2 text-[11px] tracking-wider text-[#bbbbbb]">EXPLORER</p>
          {[{ id: FEED, name: FEED }, ...paths.map((p) => ({ id: p.id, name: p.id }))].map((folder) => (
            <div key={folder.id}>
              <button type="button" onClick={() => openFolder(folder.id)} className="flex w-full items-center gap-1 px-2 py-0.5 text-left hover:bg-[#2a2d2e]">
                <span className="w-3 text-[#c5c5c5]">{expanded[folder.id] ? "▾" : "▸"}</span>
                {folder.name}
              </button>
              {expanded[folder.id] &&
                filesIn(folder.id).map((p) => {
                  const active = current?.folder === folder.id && current.id === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setCurrent({ folder: folder.id, id: p.id })}
                      className={`flex w-full items-center gap-1.5 py-0.5 pr-2 pl-7 text-left ${active ? "bg-[#37373d] text-white" : "hover:bg-[#2a2d2e]"}`}
                      style={{ color: active ? undefined : state.progress[p.conceptId] ? "#8b8b8b" : "#cccccc" }}
                    >
                      <span className="text-[10px] text-[#519aba]">M↓</span>
                      <span className="truncate">{fileName(p)}</span>
                    </button>
                  );
                })}
              {folder.id === FEED && expanded[FEED] && next !== null && (
                <button type="button" onClick={loadMore} className="w-full py-0.5 pl-7 text-left text-[#8b8b8b] hover:bg-[#2a2d2e]">
                  {loading ? "loading…" : "more…"}
                </button>
              )}
            </div>
          ))}
        </aside>
        <div ref={editor} className="min-w-0 flex-1 overflow-y-auto py-3 pr-8">
          <div className="max-w-[56rem]">
            {!post && row("empty", "meta", loading || !hydrated ? "// loading…" : "// nothing here yet")}
            {lines.map((l: Line, i) => [
              row(`l${i}`, l.kind, l.text),
              // the tick goes right under the title, where it's seen without scrolling
              l.kind === "h1" &&
                row(
                  "done",
                  "list",
                  <>
                    <span className={known ? "" : "hover:underline"}>{`- [${known ? "x" : " "}] done`}</span>
                    <span className="text-[#6a9955]">{known ? "  <!-- shown less often -->" : "  <!-- press x -->"}</span>
                  </>,
                  known ? undefined : markDone,
                ),
            ])}
            {quiz && (
              <>
                {row("q0", "blank", "")}
                {row("q1", "h2", "## Quick check")}
                {row("q2", "text", quiz.prompt)}
                {quiz.options.map((o, i) => {
                  const picked = answered === i;
                  const right = answered !== undefined && i === quiz.answer;
                  return row(
                    `o${i}`,
                    "list",
                    <>
                      <span className="hover:underline">{`- [${picked ? "x" : " "}] ${o}`}</span>
                      {right && <span className="text-[#6a9955]">{"  <!-- correct -->"}</span>}
                    </>,
                    answered === undefined ? () => answer(i) : undefined,
                  );
                })}
                {answered !== undefined && row("q3", "quote", `> ${quiz.why}`)}
              </>
            )}
          </div>
        </div>
      </div>
      <div className="flex h-6 shrink-0 items-center justify-between bg-[#007acc] px-3 text-[12px] text-white">
        <span>⎇ main</span>
        <span className="flex gap-4">
          <span>Ln {n}, Col 1</span>
          <span>Spaces: 2</span>
          <span>UTF-8</span>
          <span>Markdown</span>
        </span>
      </div>
    </div>
  );
}
