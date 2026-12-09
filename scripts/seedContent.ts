/**
 * Copies the content files (src/content) into Postgres: `npm run content:seed`.
 * Built-in templates and concepts follow the files; creators and posts are inserted when missing.
 * A post already in the database changes only if its file has a higher `version` (a fix),
 * so edits made in the Studio are never overwritten. Safe to run on every deploy.
 * Refuses to seed anything if a post breaks the post rules.
 */
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { postProblems } from "../src/content/postRules";
import * as schema from "../src/db/schema";
import { seedCatalog } from "../src/lib/server/content";
import { seedContent } from "../src/lib/server/contentStore";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");

  const seed = seedCatalog();
  const templates = new Map(seed.templates.map((t) => [t.id, t]));
  const problems = seed.posts.flatMap((p) => postProblems(p, templates.get(p.templateId)).map((e) => `${p.id}: ${e}`));
  if (problems.length) throw new Error(`Not seeding, the content files have problems:\n${problems.join("\n")}`);

  const pool = new Pool({ connectionString: url, max: 1 });
  try {
    const r = await seedContent(drizzle(pool, { schema }), seed);
    console.log(`Content seeded: ${r.templates} built-in templates synced; new creators: ${r.creators}; concepts added or changed: ${r.concepts}; posts added or fixed: ${r.posts}.`);
    if (r.studioKept.length)
      console.warn(
        `::warning::These posts are edited in the Studio, so their content files were ignored (make the change in the Studio): ${r.studioKept.join(", ")}`,
      );
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
