/**
 * Checks bulk-import batches (#26) without a database: `npm run content:check -- <file or folder> …`.
 * A folder means every .json file in it; an empty folder is fine (nothing to check).
 * Same rules as the Studio's Import page, against the concepts and formats in the content files.
 * Concepts made only in the Studio aren't known here: add them to the batch, or use Check in the
 * Studio. Exits non-zero if any batch can't be imported.
 * Across the files checked together, an id used by two different series is a clash (#65), and a
 * concept defined in one of them counts as known in the others (day 2 of a series may link day 1's).
 *
 * With --db, each batch is also checked against the database in DATABASE_URL exactly as the
 * Studio's Check does (read-only: nothing is written): series clashes, takeovers, skips, warnings.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { OFFICIAL_CREATOR_ID } from "../src/content/catalog";
import { checkBatch, parseBatch, type Batch } from "../src/content/importBatch";
import * as schema from "../src/db/schema";
import { importBatch } from "../src/lib/server/importStore";
import { TOPICS } from "../src/content/topics";
import type { TopicId } from "../src/content/types";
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
const files = args.flatMap((a) =>
  statSync(a, { throwIfNoEntry: false })?.isDirectory()
    ? readdirSync(a)
        .filter((f) => f.endsWith(".json"))
        .sort()
        .map((f) => join(a, f))
    : [a],
);
if (!files.length) console.log("No batches to check.");
const seed = seedCatalog();
let failed = false;
/** batches that passed the file checks, for --db */
const passed: { file: string; batch: Batch }[] = [];
/** "post:id" → the series and file that used it first */
const owners = new Map<string, { series: string; file: string }>();
/** every file, parsed first, so each batch can see the concepts and posts of the others */
const parsed: { file: string; batch: ReturnType<typeof parseBatch> | null }[] = files.map((file) => {
  try {
    return { file, batch: parseBatch(JSON.parse(readFileSync(file, "utf8")), TOPICS.map((t) => t.id)) };
  } catch (e) {
    console.error(`✗ ${file}: ${(e as Error).message}`);
    failed = true;
    return { file, batch: null };
  }
});
const fromFiles = parsed.flatMap(({ batch }) => (batch?.ok ? [batch.value] : []));
const fileIds = new Set(seed.posts.map((p) => p.id));
for (const { file, batch } of parsed) {
  if (!batch) continue;
  if (!batch.ok) {
    console.error(`✗ ${file}: can't be imported\n${batch.problems.map((p) => `  - ${p}`).join("\n")}`);
    failed = true;
    continue;
  }
  const others = fromFiles.filter((b) => b !== batch.value);
  const check = checkBatch(batch.value, {
    concepts: new Set([...seed.concepts.map((c) => c.id), ...others.flatMap((b) => b.concepts.map((c) => c.id))]),
    templates: new Map(seed.templates.map((t) => [t.id, t])),
    codePaths: new Set((seed.paths ?? []).map((p) => p.id)),
    conceptTopics: new Map([...seed.concepts.map((c): [string, TopicId] => [c.id, c.topic]), ...others.flatMap((b) => b.concepts.map((c): [string, TopicId] => [c.id, c.topic]))]),
    postConcepts: new Map([...seed.posts.map((p): [string, string] => [p.id, p.conceptId]), ...others.flatMap((b) => b.posts.map((p): [string, string] => [p.id, p.conceptId]))]),
  });
  const problems = [...check.problems, ...batch.value.posts.filter((p) => fileIds.has(p.id)).map((p) => `post ${p.id}: this id belongs to a content file`)];
  const { series } = batch.value;
  const used: [string, string][] = [
    ...batch.value.posts.map((p): [string, string] => ["post", p.id]),
    ...batch.value.concepts.map((c): [string, string] => ["concept", c.id]),
    ...(batch.value.paths ?? []).map((p): [string, string] => ["path", p.id]),
  ];
  for (const [kind, id] of used) {
    const first = owners.get(`${kind}:${id}`);
    if (!first) owners.set(`${kind}:${id}`, { series, file });
    else if (first.series !== series) problems.push(`${kind} ${id}: already used by series "${first.series}" in ${first.file}`);
  }
  if (problems.length) {
    console.error(`✗ ${file}: can't be imported\n${problems.map((p) => `  - ${p}`).join("\n")}`);
    failed = true;
    continue;
  }
  const ready = batch.value.posts.filter((p) => !check.notReady.has(p.id)).length;
  const paths = batch.value.paths?.length ? `, ${batch.value.paths.length} path${batch.value.paths.length === 1 ? "" : "s"}` : "";
  console.log(`✓ ${file}: ${batch.value.posts.length} posts (${ready} ready to publish), ${batch.value.concepts.length} concepts${paths}`);
  for (const [id, problems] of check.notReady) console.log(`  ${id}: to fix before publishing\n${problems.map((p) => `    - ${p}`).join("\n")}`);
  passed.push({ file, batch: batch.value });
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
