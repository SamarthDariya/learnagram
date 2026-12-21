/**
 * Checks bulk-import batches (#26) without a database: `npm run content:check -- <file or folder> …`.
 * A folder means every .json file in it and in its subfolders (drafts are kept one folder per series);
 * an empty folder is fine (nothing to check).
 * Same rules as the Studio's Import page, against the concepts and formats in the content files.
 * Concepts made only in the Studio aren't known here: add them to the batch, or use Check in the
 * Studio. Exits non-zero if any batch can't be imported.
 * Across the files checked together, an id used by two different series is a clash (#65), and a
 * concept defined in one of them counts as known in the others (day 2 of a series may link day 1's).
 *
 * A batch that needs concepts from a file that can't be imported fails too. The file logic and its
 * tests are in src/content/checkBatchFiles.ts.
 *
 * With --db, each batch is also checked against the database in DATABASE_URL exactly as the
 * Studio's Check does (read-only: nothing is written): series clashes, takeovers, skips, warnings.
 * Each batch is checked against the database as it is now, so day 2 of a new series fails there
 * until day 1 has been imported, just as in the Studio.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { OFFICIAL_CREATOR_ID } from "../src/content/catalog";
import { checkBatchFiles } from "../src/content/checkBatchFiles";
import type { Batch } from "../src/content/importBatch";
import * as schema from "../src/db/schema";
import { importBatch } from "../src/lib/server/importStore";
import { TOPICS } from "../src/content/topics";
import { seedCatalog } from "../src/lib/server/content";

const useDb = process.argv.includes("--db");
const args = process.argv.slice(2).filter((a) => a !== "--db");
if (!args.length) {
  console.error("Usage: npm run content:check -- [--db] <batch.json | folder> [more]");
  process.exit(2);
}
if (useDb && !process.env.DATABASE_URL) {
  console.error("--db needs DATABASE_URL");
  process.exit(2);
}
/** every .json file in a folder and its subfolders (one per series, e.g. ddia/imported/storage-engines.json), in name order */
const jsonFiles = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true })
    .sort((x, y) => x.name.localeCompare(y.name))
    .flatMap((e) => (e.isDirectory() ? jsonFiles(join(dir, e.name)) : e.name.endsWith(".json") ? [join(dir, e.name)] : []));
const files = args.flatMap((a) => (statSync(a, { throwIfNoEntry: false })?.isDirectory() ? jsonFiles(a) : [a]));
if (!files.length) console.log("No batches to check.");
const seed = seedCatalog();
const results = checkBatchFiles(
  files.map((file) => {
    try {
      return { file, raw: JSON.parse(readFileSync(file, "utf8")) as unknown };
    } catch (e) {
      return { file, error: (e as Error).message };
    }
  }),
  { concepts: seed.concepts, posts: seed.posts, templates: seed.templates, codePaths: (seed.paths ?? []).map((p) => p.id) },
  TOPICS.map((t) => t.id),
);
let failed = false;
/** batches that passed the file checks, for --db */
const passed: { file: string; batch: Batch }[] = [];
for (const r of results) {
  if (r.problems.length || !r.batch) {
    console.error(`✗ ${r.file}: can't be imported\n${r.problems.map((p) => `  - ${p}`).join("\n")}`);
    failed = true;
    continue;
  }
  const { posts, concepts, paths: batchPaths } = r.batch;
  const ready = posts.filter((p) => !r.notReady.has(p.id)).length;
  const paths = batchPaths?.length ? `, ${batchPaths.length} path${batchPaths.length === 1 ? "" : "s"}` : "";
  console.log(`✓ ${r.file}: ${posts.length} posts (${ready} ready to publish), ${concepts.length} concepts${paths}`);
  for (const [id, problems] of r.notReady) console.log(`  ${id}: to fix before publishing\n${problems.map((p) => `    - ${p}`).join("\n")}`);
  for (const w of r.warnings) console.log(`  warning: ${w}`);
  passed.push({ file: r.file, batch: r.batch });
}

/** The Studio's Check against the database: never writes. */
async function checkInDb() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
  try {
    const db = drizzle(pool, { schema });
    for (const { file, batch } of passed) {
      const r = await importBatch(db, batch, { write: false, creatorId: OFFICIAL_CREATOR_ID });
      const lines = r.problems.map((p) => `  - ${p}`);
      for (const p of r.posts) if (p.action !== "create") lines.push(`  ${p.action} ${p.id}${p.reason ? `: ${p.reason}` : ""}`);
      for (const k of ["posts", "concepts", "paths"] as const) if (r.joins[k].length) lines.push(`  joins series "${r.series}" (${k}): ${r.joins[k].join(", ")}`);
      for (const w of r.warnings) lines.push(`  warning: ${w}`);
      if (r.problems.length) failed = true;
      if (r.problems.length) console.error(`✗ ${file}: can't be imported into this database\n${lines.join("\n")}`);
      else console.log(`✓ ${file}: database check${lines.length ? `\n${lines.join("\n")}` : ": all new"}`);
    }
  } finally {
    await pool.end();
  }
}

if (!useDb || !passed.length) process.exit(failed ? 1 : 0);
checkInDb().then(
  () => process.exit(failed ? 1 : 0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
