/**
 * Bulk import from the terminal: `npm run content:import -- [options] <batch.json | folder> …`.
 * The Studio's Import page without the browser: the same checks, the same importBatch and the same
 * bulk publish, straight against the database in DATABASE_URL (pure parts: src/lib/importCli.ts).
 *
 *   (no option)        dry run: the Studio's Check against the database, for every file
 *   --write            import every batch as drafts, one transaction per file, in name order;
 *                      stops at the first batch the database refuses
 *   --publish          then publish each batch's ready posts (same checks as the editor);
 *                      only ai and jee posts publish without --reviewed (CLAUDE.md, "AI generates, humans curate")
 *   --reviewed         the owner has read these drafts: lets --publish publish every track
 *   --replace-edited   also replace drafts changed in the Studio since their import
 *   --as <email>       publish as this admin (default: the first email in ADMIN_EMAILS); they must have signed in once
 *
 * A file in a `not-imported` folder moves to the `imported` folder beside it once written.
 * DATABASE_URL comes from the environment, or from .env.import.local if it exists (gitignored).
 * Served content refreshes within 30 s (the content cache): new paths show up then.
 */
import { mkdirSync, readdirSync, readFileSync, renameSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { drizzle } from "drizzle-orm/node-postgres";
import { inArray, sql } from "drizzle-orm";
import { Pool } from "pg";
import { OFFICIAL_CREATOR_ID } from "../src/content/catalog";
import { parseBatch, type Batch } from "../src/content/importBatch";
import { topicById, TOPICS } from "../src/content/topics";
import type { TopicId, TrackId } from "../src/content/types";
import * as schema from "../src/db/schema";
import { importedPath, parseImportArgs, publishNeedsReview, readyPostIds } from "../src/lib/importCli";
import { importBatch } from "../src/lib/server/importStore";
import { MAX_BULK_PUBLISH, publishMany } from "../src/lib/server/studioStore";

const parsed = parseImportArgs(process.argv.slice(2));
if (!parsed.ok) {
  console.error(`${parsed.error}\nUsage: npm run content:import -- [--write [--publish [--reviewed]] [--replace-edited] [--as <email>]] <batch.json | folder> …`);
  process.exit(2);
}
const args = parsed.value;
if (!process.env.DATABASE_URL) {
  console.error("content:import needs DATABASE_URL (put the production one in .env.import.local)");
  process.exit(2);
}

const jsonFiles = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true })
    .sort((x, y) => x.name.localeCompare(y.name))
    .flatMap((e) => (e.isDirectory() ? jsonFiles(join(dir, e.name)) : e.name.endsWith(".json") ? [join(dir, e.name)] : []));
const files = args.paths.flatMap((a) => (statSync(a, { throwIfNoEntry: false })?.isDirectory() ? jsonFiles(a) : [a]));
if (!files.length) {
  console.log("No batches to import.");
  process.exit(0);
}

// Every file must parse before anything is written. The rest of the checks run against the
// database, file by file, exactly as the Studio's Import page (importBatch): unlike content:check,
// they know the concepts and posts earlier imports created.
const topics = TOPICS.map((t) => t.id);
const batches: { file: string; batch: Batch }[] = [];
let unreadable = false;
for (const file of files) {
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(file, "utf8"));
  } catch (e) {
    console.error(`✗ ${file}: ${(e as Error).message}`);
    unreadable = true;
    continue;
  }
  const b = parseBatch(raw, topics);
  if (b.ok) batches.push({ file, batch: b.value });
  else {
    console.error(`✗ ${file}: can't be imported\n${b.problems.map((p) => `  - ${p}`).join("\n")}`);
    unreadable = true;
  }
}
if (unreadable) {
  console.error("Nothing was imported: fix these batches first.");
  process.exit(1);
}

const host = (() => {
  try {
    return new URL(process.env.DATABASE_URL!).hostname;
  } catch {
    return "(unparsable DATABASE_URL)";
  }
})();

async function main(): Promise<boolean> {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
  const db = drizzle(pool, { schema });
  try {
    console.log(`${args.write ? "Importing into" : "Checking against (nothing is written)"} ${host}: ${batches.length} batch${batches.length === 1 ? "" : "es"}\n`);

    let failedDry = false;
    let adminId: string | undefined;
    if (args.publish) {
      const email = args.as ?? (process.env.ADMIN_EMAILS ?? "").split(",")[0]?.trim();
      if (!email) {
        console.error("--publish needs an admin: pass --as <email> or set ADMIN_EMAILS");
        return false;
      }
      const [u] = await db.select({ id: schema.users.id }).from(schema.users).where(sql`lower(${schema.users.email}) = ${email.toLowerCase()}`);
      if (!u) {
        console.error(`--publish: no user with the email ${email} in this database (sign in to the app once first)`);
        return false;
      }
      adminId = u.id;
    }

    for (const { file, batch } of batches) {
      const r = await importBatch(db, batch, { write: args.write, creatorId: OFFICIAL_CREATOR_ID, replaceEdited: args.replaceEdited });
      const lines: string[] = [];
      for (const p of r.posts) if (p.action !== "create") lines.push(`  ${p.action} ${p.id}${p.reason ? `: ${p.reason}` : ""}`);
      for (const p of r.posts) if (p.action !== "skip" && p.notReady.length) lines.push(`  ${p.id}: to fix before publishing\n${p.notReady.map((x) => `    - ${x}`).join("\n")}`);
      for (const k of ["posts", "concepts", "paths"] as const) if (r.joins[k].length) lines.push(`  joins series "${r.series}" (${k}): ${r.joins[k].join(", ")}`);
      for (const w of r.warnings) lines.push(`  warning: ${w}`);
      if (r.problems.length) {
        console.error(`✗ ${file}: can't be imported into this database\n${[...r.problems.map((p) => `  - ${p}`), ...lines].join("\n")}`);
        if (!args.write) {
          // a dry run writes nothing, so a batch needing an earlier batch's concepts fails here until that one is imported
          failedDry = true;
          continue;
        }
        console.error("Stopped here: the batches before this one were imported, this one and the rest were not.");
        return false;
      }
      const count = (a: string) => r.posts.filter((p) => p.action === a).length;
      const newConcepts = r.concepts.filter((c) => c.action === "create").length;
      const ready = readyPostIds(r);
      console.log(
        `✓ ${file} (series ${r.series}): ${count("create")} new, ${count("update")} updated, ${count("skip")} skipped posts; ${newConcepts} new concepts; ${r.paths.length} paths; ${ready.length} ready to publish${args.write ? "" : " (dry run)"}`,
      );
      if (lines.length) console.log(lines.join("\n"));
      if (!args.write) continue;

      const moved = importedPath(file);
      if (moved) {
        mkdirSync(dirname(moved), { recursive: true });
        renameSync(file, moved);
        console.log(`  moved to ${moved}`);
      }

      if (!args.publish || !ready.length) continue;
      // which track each ready post is in: its concept's topic, from the batch or the database
      const conceptOf = new Map(batch.posts.map((p) => [p.id, p.conceptId]));
      const topicOf = new Map<string, TopicId>(batch.concepts.map((c) => [c.id, c.topic]));
      const missing = [...new Set(ready.map((id) => conceptOf.get(id)!).filter((c) => !topicOf.has(c)))];
      if (missing.length)
        for (const c of await db.select({ id: schema.concepts.id, topic: schema.concepts.topic }).from(schema.concepts).where(inArray(schema.concepts.id, missing)))
          topicOf.set(c.id, c.topic as TopicId);
      const trackOf = (id: string): TrackId | undefined => {
        const topic = topicOf.get(conceptOf.get(id) ?? "");
        return topic ? topicById(topic)?.track : undefined;
      };
      const blocked = publishNeedsReview(ready, trackOf, args.reviewed);
      if (blocked.length) {
        console.log(`  not published (left as drafts):\n${blocked.map((b) => `    - ${b}`).join("\n")}`);
        continue;
      }
      const rows = await db.select({ id: schema.posts.id, updatedAt: schema.posts.updatedAt, status: schema.posts.status }).from(schema.posts).where(inArray(schema.posts.id, ready));
      const items = rows.filter((p) => p.status === "draft" || p.status === "in_review").map((p) => ({ id: p.id, base: p.updatedAt.toISOString() }));
      let ok = 0;
      const failed: string[] = [];
      for (let i = 0; i < items.length; i += MAX_BULK_PUBLISH)
        for (const x of await publishMany(db, items.slice(i, i + MAX_BULK_PUBLISH), adminId!)) {
          if (x.ok) ok++;
          else failed.push(`${x.id}: ${x.problems.join("; ")}`);
        }
      console.log(`  published ${ok} of ${items.length}${failed.length ? `\n${failed.map((f) => `    ✗ ${f}`).join("\n")}` : ""}`);
      if (failed.length) return false;
    }
    if (failedDry) console.log("\nA batch that needs concepts from an earlier batch in this run fails a dry run until that one is imported; --write imports them in order.");
    if (args.write) console.log("\nDone. The app shows the changes within 30 s (content cache).");
    return !failedDry;
  } finally {
    await pool.end();
  }
}

main().then(
  (ok) => process.exit(ok ? 0 : 1),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
