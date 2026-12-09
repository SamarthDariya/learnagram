/**
 * Checks bulk-import batches (#26) without a database: `npm run content:check -- batch.json …`.
 * Same rules as the Studio's Import page, against the concepts and formats in the content files.
 * Concepts made only in the Studio aren't known here: add them to the batch, or use Check in the
 * Studio. Exits non-zero if any batch can't be imported.
 */
import { readFileSync } from "node:fs";
import { checkBatch, parseBatch } from "../src/content/importBatch";
import { TOPICS } from "../src/content/topics";
import { seedCatalog } from "../src/lib/server/content";

const files = process.argv.slice(2);
if (!files.length) {
  console.error("Usage: npm run content:check -- <batch.json> [more.json]");
  process.exit(2);
}
const seed = seedCatalog();
let failed = false;
for (const file of files) {
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(file, "utf8"));
  } catch (e) {
    console.error(`✗ ${file}: ${(e as Error).message}`);
    failed = true;
    continue;
  }
  const batch = parseBatch(raw, TOPICS.map((t) => t.id));
  if (!batch.ok) {
    console.error(`✗ ${file}: can't be imported\n${batch.problems.map((p) => `  - ${p}`).join("\n")}`);
    failed = true;
    continue;
  }
  const fileIds = new Set(seed.posts.map((p) => p.id));
  const check = checkBatch(batch.value, { concepts: new Set(seed.concepts.map((c) => c.id)), templates: new Map(seed.templates.map((t) => [t.id, t])) });
  const problems = [...check.problems, ...batch.value.posts.filter((p) => fileIds.has(p.id)).map((p) => `post ${p.id}: this id belongs to a content file`)];
  if (problems.length) {
    console.error(`✗ ${file}: can't be imported\n${problems.map((p) => `  - ${p}`).join("\n")}`);
    failed = true;
    continue;
  }
  const ready = batch.value.posts.filter((p) => !check.notReady.has(p.id)).length;
  console.log(`✓ ${file}: ${batch.value.posts.length} posts (${ready} ready to publish), ${batch.value.concepts.length} concepts`);
  for (const [id, problems] of check.notReady) console.log(`  ${id}: to fix before publishing\n${problems.map((p) => `    - ${p}`).join("\n")}`);
}
process.exit(failed ? 1 : 0);
