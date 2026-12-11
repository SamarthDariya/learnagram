/**
 * Checks bulk-import batches (#26) without a database: `npm run content:check -- <file or folder> …`.
 * A folder means every .json file in it; an empty folder is fine (nothing to check).
 * Same rules as the Studio's Import page, against the concepts and formats in the content files.
 * Concepts made only in the Studio aren't known here: add them to the batch, or use Check in the
 * Studio. Exits non-zero if any batch can't be imported.
 * Across the files checked together, an id used by two different series is a clash (#65).
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { checkBatch, parseBatch } from "../src/content/importBatch";
import { TOPICS } from "../src/content/topics";
import { seedCatalog } from "../src/lib/server/content";

const args = process.argv.slice(2);
if (!args.length) {
  console.error("Usage: npm run content:check -- <batch.json | folder> [more]");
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
/** "post:id" → the series and file that used it first */
const owners = new Map<string, { series: string; file: string }>();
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
  const check = checkBatch(batch.value, { concepts: new Set(seed.concepts.map((c) => c.id)), templates: new Map(seed.templates.map((t) => [t.id, t])), codePaths: new Set((seed.paths ?? []).map((p) => p.id)),
    conceptTopics: new Map(seed.concepts.map((c) => [c.id, c.topic])),
    postConcepts: new Map(seed.posts.map((p) => [p.id, p.conceptId])),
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
}
process.exit(failed ? 1 : 0);
