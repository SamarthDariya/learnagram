"use client";

import Link from "next/link";
import { useState } from "react";
import { studio, type BulkPublishResult, type ImportReport } from "./api";

const ACTION_LABEL = { create: "New draft", update: "Update draft", skip: "Skipped" } as const;
const ACTION_STYLE = { create: "bg-good/20 text-good", update: "bg-accent/20 text-accent", skip: "bg-surface-2 text-muted" } as const;

/**
 * Bulk import (#26): paste or open a batch file, check it, then import. Posts become drafts;
 * after the import, "Publish" sends the ready ones through the posts list's bulk publish (same
 * checks as the editor). Format: src/content/importBatch.ts.
 */
export function StudioImport() {
  const [text, setText] = useState("");
  const [report, setReport] = useState<ImportReport | null>(null);
  const [problems, setProblems] = useState<string[]>([]);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  // also replace drafts changed in the Studio since their import (published posts never are)
  const [replace, setReplace] = useState(false);
  const [published, setPublished] = useState<{ ok: number; failed: Extract<BulkPublishResult, { ok: false }>[] } | null>(null);

  const reset = (v: string) => {
    setText(v);
    setReport(null);
    setProblems([]);
    setDone(false);
    setPublished(null);
  };

  const run = async (write: boolean) => {
    let batch: unknown;
    try {
      batch = JSON.parse(text);
    } catch (e) {
      setReport(null);
      return setProblems([`This isn't valid JSON: ${(e as Error).message}`]);
    }
    setBusy(true);
    const r = await studio.importBatch(batch, write, replace);
    setBusy(false);
    if (!r.ok) {
      setReport(null);
      return setProblems(r.problems.length ? r.problems : [r.error]);
    }
    setProblems([]);
    setReport(r.data.report);
    setDone(r.data.written);
    setPublished(null);
  };

  // the imported posts that passed every check: publish them as saved, in chunks the API takes
  const ready = done && report ? report.posts.filter((p) => p.action !== "skip" && p.notReady.length === 0).map((p) => p.id) : [];
  const publishReady = async () => {
    setBusy(true);
    const list = await studio.list();
    if (!list.ok) {
      setBusy(false);
      return setPublished({ ok: 0, failed: [{ id: "", ok: false, problems: list.problems.length ? list.problems : [list.error] }] });
    }
    const wanted = new Set(ready);
    const items = list.data.posts.filter((p) => wanted.has(p.id) && (p.status === "draft" || p.status === "in_review")).map((p) => ({ id: p.id, base: p.updatedAt }));
    let ok = 0;
    const failed: Extract<BulkPublishResult, { ok: false }>[] = [];
    for (let i = 0; i < items.length; i += 100) {
      const r = await studio.publishMany(items.slice(i, i + 100));
      if (!r.ok) {
        failed.push({ id: "", ok: false, problems: r.problems.length ? r.problems : [r.error] });
        break;
      }
      for (const x of r.data.results) {
        if (x.ok) ok++;
        else failed.push(x);
      }
    }
    setBusy(false);
    setPublished({ ok, failed });
  };

  const counts = report && {
    create: report.posts.filter((p) => p.action === "create").length,
    update: report.posts.filter((p) => p.action === "update").length,
    skip: report.posts.filter((p) => p.action === "skip").length,
    concepts: report.concepts.filter((c) => c.action === "create").length,
    paths: report.paths.length,
  };
  // taking over rows from before series existed is a write too, even when every post is skipped
  // (a path taken over is already counted in counts.paths)
  const joined = report ? report.joins.posts.length + report.joins.concepts.length : 0;
  const writes = counts ? counts.create + counts.update + counts.concepts + counts.paths + joined : 0;

  return (
    <main className="mx-auto max-w-4xl px-4 py-6">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/studio" className="text-sm text-muted hover:text-fg">
          ← Posts
        </Link>
        <h1 className="w-full text-2xl font-bold">Import a batch</h1>
      </div>
      <p className="mt-2 text-sm text-muted">
        A JSON file with a <code>series</code> name, <code>concepts</code> and <code>posts</code> (the same fields as the editor). A batch can only update what its own series imported. Every post becomes a <strong>draft</strong>; after importing you can publish the ready
        ones here, or review them from the posts list first. Importing a fixed batch again updates its drafts, unless they were published or changed here since (tick the box below to replace changed drafts too).
      </p>

      <div className="mt-4 grid gap-2">
        <label className="w-fit cursor-pointer rounded-full border border-line px-4 py-2 text-sm hover:bg-surface-2">
          Open a file…
          <input
            type="file"
            accept="application/json,.json"
            className="sr-only"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f) reset(await f.text());
              e.target.value = "";
            }}
          />
        </label>
        <textarea
          value={text}
          onChange={(e) => reset(e.target.value)}
          placeholder='{ "concepts": [...], "posts": [...] }'
          rows={12}
          spellCheck={false}
          className="w-full rounded-xl border border-line bg-surface px-3 py-2 font-mono text-xs outline-none focus:border-accent"
        />
        <label className="flex w-fit items-start gap-2 text-sm">
          <input
            type="checkbox"
            checked={replace}
            onChange={(e) => {
              setReplace(e.target.checked);
              // the report was made with the other setting: check again
              setReport(null);
              setDone(false);
            }}
            className="mt-1 h-4 w-4 accent-[var(--accent)]"
          />
          <span>
            Also replace drafts that were changed in the Studio since they were imported
            <span className="block text-xs text-muted">Publishing and unpublishing count as changes. Their Studio edits are lost; published posts are never replaced.</span>
          </span>
        </label>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => run(false)} disabled={busy || !text.trim()} className="rounded-full border border-line px-4 py-2 text-sm font-semibold disabled:opacity-40">
            Check
          </button>
          {report && !done && writes > 0 && (
            <button type="button" onClick={() => run(true)} disabled={busy} className="brand-gradient rounded-full px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">
              Import {counts!.create + counts!.update} draft{counts!.create + counts!.update === 1 ? "" : "s"}
              {counts!.concepts ? `, ${counts!.concepts} concept${counts!.concepts === 1 ? "" : "s"}` : ""}
              {counts!.paths ? `, ${counts!.paths} path${counts!.paths === 1 ? "" : "s"}` : ""}
              {joined > 0 && counts!.create + counts!.update + counts!.concepts + counts!.paths === 0 ? ` (series “${report.series}” takes over ${joined})` : ""}
            </button>
          )}
        </div>
      </div>

      {problems.length > 0 && (
        <div className="mt-4 rounded-xl border border-bad/40 bg-bad/10 p-3 text-sm" role="alert">
          <p className="font-semibold text-bad">Nothing was imported. Fix these first:</p>
          <ul className="mt-1 list-disc pl-5 text-xs">
            {problems.slice(0, 50).map((p, i) => (
              <li key={i}>{p}</li>
            ))}
          </ul>
          {problems.length > 50 && <p className="mt-1 text-xs text-muted">…and {problems.length - 50} more.</p>}
        </div>
      )}

      {report && counts && (
        <section className="mt-4" aria-live="polite">
          <p className={`text-sm ${done ? "text-good" : ""}`}>
            <span className="text-muted">Series “{report.series}”. </span>
            {done ? "Imported: " : "Ready to import: "}
            {counts.create} new, {counts.update} updated, {counts.skip} skipped
            {counts.concepts ? `, ${counts.concepts} new concept${counts.concepts === 1 ? "" : "s"}` : ""}
            {counts.paths ? `, ${counts.paths} path${counts.paths === 1 ? "" : "s"}` : ""}.
            {done && " They're drafts: publish the ready ones below, or review them from the posts list first."}
          </p>
          {ready.length > 0 && !published && (
            <button type="button" onClick={publishReady} disabled={busy} className="brand-gradient mt-3 rounded-full px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">
              {busy ? "Publishing…" : `Publish ${ready.length} ready post${ready.length === 1 ? "" : "s"}`}
            </button>
          )}
          {published && (
            <div className="mt-3 rounded-xl border border-line bg-surface p-3 text-sm" role="status">
              {published.ok > 0 && (
                <p className="text-good">
                  Published {published.ok} post{published.ok === 1 ? "" : "s"}. Readers see {published.ok === 1 ? "it" : "them"} within about a minute.
                </p>
              )}
              {published.ok === 0 && published.failed.length === 0 && <p className="text-muted">Nothing to publish: these posts are already published or changed state since the import.</p>}
              {published.failed.length > 0 && (
                <ul className="mt-1 list-disc pl-5 text-xs text-bad">
                  {published.failed.map((f, i) => (
                    <li key={i}>
                      {f.id && <span className="font-mono">{f.id}: </span>}
                      {f.problems.join("; ")}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          {report.joins.posts.length + report.joins.concepts.length + report.joins.paths.length > 0 && (
            <div className="mt-3 rounded-xl border border-line bg-surface p-3 text-xs text-muted">
              <p className="font-semibold text-fg">
                {done ? "Joined" : "Joins"} series “{report.series}”: imported before batches named a series. Make sure they really belong to it.
              </p>
              <ul className="mt-1 list-disc pl-5">
                {(["posts", "concepts", "paths"] as const)
                  .filter((k) => report.joins[k].length)
                  .map((k) => (
                    <li key={k}>
                      {k}: <span className="font-mono">{report.joins[k].join(", ")}</span>
                    </li>
                  ))}
              </ul>
            </div>
          )}
          {report.warnings.length > 0 && (
            <ul className="mt-3 list-disc rounded-xl border border-line bg-surface p-3 pl-8 text-xs text-muted">
              {report.warnings.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          )}
          {report.concepts.some((c) => c.differs) && (
            <div className="mt-3 rounded-xl border border-line bg-surface p-3 text-xs text-muted">
              <p className="font-semibold text-fg">Concepts that already exist are left as they are. These differ from the batch:</p>
              <ul className="mt-1 list-disc pl-5">
                {report.concepts
                  .filter((c) => c.differs)
                  .map((c) => (
                    <li key={c.id}>
                      <span className="font-mono">{c.id}</span>: {c.differs!.join(", ")}
                    </li>
                  ))}
              </ul>
            </div>
          )}
          {report.paths.length > 0 && (
            <ul className="mt-3 divide-y divide-line overflow-hidden rounded-2xl border border-line">
              {report.paths.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center gap-2 bg-surface px-4 py-3 text-sm">
                  <span className={`rounded-full px-2 py-0.5 text-xs ${ACTION_STYLE[p.action]}`}>{p.action === "create" ? "New path" : "Update path"}</span>
                  <span className="font-semibold">{p.name}</span>
                  <span className="text-xs text-muted">
                    {p.posts} post{p.posts === 1 ? "" : "s"}, {p.published} published now{p.published < p.posts ? "; the rest appear in the path once published" : ""}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <ul className="mt-3 divide-y divide-line overflow-hidden rounded-2xl border border-line">
            {report.posts.map((p) => (
              <li key={p.id} className="bg-surface px-4 py-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`rounded-full px-2 py-0.5 text-xs ${ACTION_STYLE[p.action]}`}>{ACTION_LABEL[p.action]}</span>
                  {done && p.action !== "skip" ? (
                    <Link href={`/studio/${encodeURIComponent(p.id)}`} className="font-mono underline underline-offset-2">
                      {p.id}
                    </Link>
                  ) : (
                    <span className="font-mono">{p.id}</span>
                  )}
                  {p.reason && <span className="text-xs text-muted">{p.reason}</span>}
                </div>
                {p.action !== "skip" && p.notReady.length > 0 && (
                  <details className="mt-1 text-xs text-muted">
                    <summary className="cursor-pointer">
                      {p.notReady.length} thing{p.notReady.length === 1 ? "" : "s"} to fix before publishing
                    </summary>
                    <ul className="mt-1 list-disc pl-5">
                      {p.notReady.map((e, i) => (
                        <li key={i}>{e}</li>
                      ))}
                    </ul>
                  </details>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
