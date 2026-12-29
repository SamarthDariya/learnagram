# LearnAgram: project rules

A phone-first, Reels-style learning feed. Product spec: `PRD — Swipe-Based Micro-Learning Platform.md`.
Read this file before changing architecture, adding dependencies or adding infrastructure.

## Where we are

- **Phase 1 (done):** a Next.js PWA with no backend. Content is in `src/content/*.ts` and user progress is in localStorage.
  Live at https://learnagram.vercel.app. Deploys run only through GitHub Actions (`.github/workflows/ci-deploy.yml`).
- **Phase 2 (done, live since 2026-12-07):** Postgres (Neon) + Drizzle ORM + Auth.js (Google), with optional login, progress sync and first-party usage tracking.
  - `src/db/schema.ts` defines the tables, `drizzle/` holds the migrations, and `src/db/index.ts` creates the `pg` pool.
  - `src/auth.ts` is Auth.js (Google, JWT sessions, users stored in Postgres).
  - `src/lib/merge.ts` merges two copies of a user's state (device and server). It is pure and covered by `merge.test.ts`.
  - `/api/sync` handles sync, `/api/events` receives tracking events (`src/lib/track.ts`), and `npm run metrics` prints the PRD success metrics.
  - Both are rate limited in Postgres (`src/lib/server/rateLimit.ts`); `/api/content/*` (except the CDN-cached `tracks`) is limited in memory, per server instance (`memoryRateLimit.ts`). `/api/account` deletes an account. `/privacy` and `/terms` describe what we store: update them when that changes.
- **Next and later:** GitHub issues on the project board (https://github.com/users/SamarthDariya/projects/1). `TODO.md` lists what shipped.
- **Phase 3 (in progress):** Instagram-style posts. Each concept is a post you swipe sideways through (`src/lib/slides.ts`, `src/components/Post.tsx`).
  Visuals and "video" are drawn in code: SVG scenes in `src/visuals/scenes.tsx`, built from `src/visuals/kit.tsx`, played step by step by `Reel.tsx`.
  Diagram code is split per subject and loaded on demand through `src/visuals/registry.ts`; a new scene must be listed there.
  Real image/video files (`image`/`video` blocks) are supported by the feed; uploads come with #27, creator posts with #12.
- **Content model (#18):** Track → Subject → Topic is our subject list (`src/content/topics.ts`). A **concept** is one syllabus idea;
  a **post** is one creator's explanation of it; every post and path belongs to a **creator** (`src/content/catalog.ts`, types in `types.ts`).
  - Progress, reviews and "I know this" are per **concept** (`post.conceptId`); saves, shares and reports are per **post** (`post.id`).
  - **Content lives in Postgres (#11):** tables `creators`, `post_templates`, `concepts`, `posts`, `post_versions`
    (`src/lib/server/contentStore.ts`). The database is the source of truth; only published posts are served.
  - The content files (`src/content/*.ts`) are the **seed**, written as LearnAgram entries (concept + official post, same id);
    `catalog.ts` splits them and turns them into blocks. `npm run content:seed` (run by CI after `db:migrate`) inserts missing posts
    and updates a post only when its file `version` is higher and it was never edited in the Studio (#25).
    Concepts follow the files (they're only edited there until the Studio can edit them; then gate them like posts).
    Creators are only inserted when missing.
  - The server lays the content files over the database by the same rules (`overlaySeed`), so a PR preview (which shares the
    production database, where the seed only runs on `main`) still shows the PR's new and fixed posts.
    Until creator posts exist (#12), every concept's LearnAgram post has the concept's id. Synced progress and bookmarks rely on this.
  - Posts have a `status` (only `published` is served) and a `version`: **bump `version` when fixing a published post**, so
    mistake reports show whether they were about the old text (and so the seed applies the fix).
  - **Post ids never change or disappear.** `src/content/published-posts.json` lists every published id and a test enforces it.
    Add new ids there; to retire a post, change its status instead of deleting it, **and bump its `version`**
    (otherwise the database keeps the published copy).
  - The phone receives `PostView`: a published post joined with its concept's title/topic and its creator; its links are post ids.
- **Creator Studio (#25):** `/studio`, for the emails in `ADMIN_EMAILS` only (same Google sign-in; `src/lib/server/admin.ts`).
  Pages in `src/app/studio`, UI in `src/components/studio`, API in `src/app/api/studio`, storage in `src/lib/server/studioStore.ts`.
  - Every Studio API route calls `requireAdmin` (admin + same-origin JSON for writes) and parses input with `parsePostDraft`
    (`src/content/parsePost.ts`: shape only). Publishing runs `postProblems`.
  - Drafts can be saved unfinished. A published post changes only by publishing again: each publish is the next `version`
    with a snapshot in `post_versions`. Posts are never deleted; unpublish or reject instead.
  - Writes carry the `updatedAt` the editor loaded and are refused if the post changed since (no silent overwrites).
  - The preview draws slides with the feed's own `src/components/Slides.tsx`, so a preview is exactly what readers see.
  - **Once a post has been edited in the Studio, edit it there, not in the content files.** Every Studio write sets
    `posts.studio_edited_at`; from then on the seed and `overlaySeed` ignore that post's file, and the seed prints a CI
    warning when that file changes later. Concepts made in the Studio (`concepts.studio_created_at`) are never replaced
    by the files; a file concept reusing such an id stops the seed (rename it).
  - Renderers pass links and media through `src/lib/urls.ts` (drafts reach the preview before `postProblems` runs).
  - Publishing works from draft, in review or published; a rejected post goes back to draft first.
  - Set `ADMIN_EMAILS` for Vercel **Production only**: previews share the production database, so a preview's Studio
    would edit live content.
  - Previews share the production database (#7), so the Studio on a preview deployment edits production content.
- **Bulk import (#26):** a batch is a JSON file of `concepts` and `posts` (the editor's shape), format and rules in
  `src/content/importBatch.ts`. Import it on the Studio's Import page (`/studio/import`): Check shows what will happen,
  Import writes it in one transaction. Posts always land as **drafts** of the official creator, owned by the Studio
  (`studio_edited_at`, `imported_at`); importing a fixed batch again updates drafts that nobody edited since, never a
  published post or one that wasn't imported. A box on the Import page also replaces drafts changed in the Studio since
  their import (publishing and unpublishing count as changes). Concepts are created when missing, never changed.
  - Every batch names its `series` (e.g. `ddia`; #65). Posts, concepts and paths remember the series that imported them
    (`import_series`), and a batch of another series can't update or reuse those ids: Check reports a problem instead.
    Rows imported before series existed (and Studio-made concepts) join the first series whose batch lists them, even a
    skipped published post; Check lists every such takeover ("Joins series …") before anything is written. A post linked to
    another series' concept is allowed, with a warning. `content:check` flags an id used by two series across the files it checks, and counts concepts defined in any of them as known (so check a series' days together; a day fails when a file it
    needs can't be imported; logic in `src/content/checkBatchFiles.ts`);
    with `--db` it also runs the Studio's Check (read-only) against the database in `DATABASE_URL`, as it is now (day 2 of a new
    series fails there until day 1 is imported, as in the Studio).
  - A batch can also carry `paths` (id, name, topic, description, ordered `postIds`): saved in the `paths` table,
    replaced whole on the next import, listed in Explore after the code's paths (`src/content/topics.ts`) with only their
    published posts. An import can't take a code path's id. Paths are served at once (the import forgets the content cache).
  - **From the terminal:** `npm run content:import -- <files or folders>` runs the Import page's Check against
    `DATABASE_URL` (dry run); `--write` imports (one transaction per file, name order, stops at the first refusal) and moves
    each file from `not-imported/` to `imported/`; `--publish` then publishes the ready posts like "Publish N ready posts",
    but only `ai` and `jee` posts unless the owner adds `--reviewed` after reading the drafts. Same `importBatch`/`publishMany`
    as the Studio (`scripts/importBatch.ts`, pure parts in `src/lib/importCli.ts`). The production URL goes in the
    gitignored `.env.import.local`; publishing is recorded as the first `ADMIN_EMAILS` user, or `--as <email>`.
    **Read `docs/publishing-content.md` before uploading content** (setup, procedure, which tracks need the owner's review);
    always dry-run first and ask the owner before `--write`.
  - AI-drafted batches go in `content-drafts/`, one folder per series, named by topic, new ones in `not-imported/` and live ones in `imported/` (e.g. `content-drafts/ddia/imported/storage-engines.json`; see `example-batch.json`);
    `npm run content:check -- <files or folder>` (folders include subfolders) checks them
    without a database, and CI checks every file there. Real-world stories still need their source checked by a person.
- **Blocks and formats (#11):** a post is cover (hook) → ordered `blocks` (one slide each) → quick check. A format is a
  **template** (`PostTemplate`): which block types a post needs, in what order (`slots`). The built-in ones are `concept`,
  `deep-dive` (a short summary, then as many short text slides as needed, at most 10 lines each), `incident`, `case-study`, `spot-the-bug`, `versus`, and for system design interview problems `interview-problem` (the ask,
    requirements, an optional estimate, entities and API, at least two design slides, what each level shows) and `design-options`
    (one deep dive: the problem, then at least two options from weakest to best, optionally compared), and for DSA
    `dsa-problem` (the problem, brute force, the insight, solution code, an optional trace, complexity, optional similar problems), and for AI/ML
    `paper-explained` (in short, the problem, the key idea, results, limits; source required), `math-intuition` (intuition, formula, what each
    part means, worked example) and `model-walkthrough` (big picture, at least two stages, optional code and training-vs-inference, failure modes) (`src/content/templates.ts`,
    synced to the DB by the seed); a repeated slot can require a minimum (`minRepeat`); every code slide is at most 15 lines (`CODE_MAX_LINES`); a new
  format is a new template, and only a new block **type** needs renderer code (`Slides.tsx`, `ConceptDetail.tsx`, `article/PostArticle.tsx`).
  - `postProblems` in `src/content/postRules.ts` is **the one validator** (template slots, item counts, lengths, quiz, source,
    diagram captions against `src/content/scenes.ts`, which a test keeps in step with the drawings).
    The content tests, the seed, and next the Studio and bulk import (#26) all use it. Don't add checks elsewhere.
  - Stories live in `src/content/se-stories.ts`; each is its own concept, linked to the concepts it teaches through `related`.
    The feed never puts two stories of the same format back to back (`mixFormats`), and Explore lists a feed per format.
  - **Incidents and case studies retell public write-ups in our own words** and must link the source (`source.url`, https).
    Every number and timeline beat must match the source; don't copy text from it.
  - Software engineering posts follow "AI generates, humans curate": the owner reviews them in the PR preview before merging.
- **Public post pages (#110):** `/p/<post id>` shows a published post as an article (`src/components/article/PostArticle.tsx`),
  rendered on the server, with share metadata and a picture (`/p/<id>/image`). `sitemap.xml` lists them all. The app's Share uses them;
  `/?c=<id>` opens a post in the app. A new block type needs a renderer there too. Absolute links come from `SITE_URL`, or the request's host.
- **Tracks:** `se` (software engineering), `jee` (JEE Class 12, Physics first), `finance` and `ai` (AI & Machine Learning). Each topic belongs to a track (`src/content/topics.ts`);
  the user's `track` is a synced setting, and "For you", Explore and Progress show only that track. JEE posts live in `src/content/jee-physics.ts`,
  their diagrams in `src/visuals/physics.tsx`.
  - `finance` (Finance & Investing, India): content only, written as import batches (`content-drafts/varsity/`, one file per topic).
    Zerodha Varsity is the syllabus and a "Read more" pointer, never a text to copy (its pages forbid reproduction): original wording
    and examples, facts checked against SEBI/NSE/RBI/PFRDA/Income Tax sources. Education only, no buy/sell advice (`/terms` says so).
  - `ai` (AI & Machine Learning): content only, written as import batches (`content-drafts/ai/`, one file per topic; ids `ai-…`,
    paths `ai-path-…`). Topics: math for ML, machine learning, deep learning, LLMs & transformers, AI engineering, MLOps.
    Papers and docs are explained in our own words; `paper-explained` posts link the paper and quote its numbers exactly.
- **Long term:** move hosting from Vercel to **AWS**. Every decision must keep that move cheap.

## Portability rules (stay ready to move to AWS)

The app must run unchanged as a plain Node.js container. Vercel is only where it's hosted today.

1. **Use the standard Postgres driver.** Use `pg` (node-postgres) with Drizzle. Don't use `@neondatabase/serverless` or any other host-specific driver.
   Moving to RDS or Aurora should only mean changing `DATABASE_URL`.
2. **No Vercel-only services.** No Vercel KV, Blob, Edge Config, Vercel Analytics, Vercel Cron or `@vercel/*` runtime packages.
   - Usage tracking goes into our own Postgres `events` table.
   - Files and video go to **S3** (or an S3-compatible API) behind a CDN.
   - Scheduled jobs run from GitHub Actions or a plain HTTP endpoint that an external scheduler can call.
3. **Node.js runtime only.** Don't use `export const runtime = "edge"`, and don't rely on Vercel-specific build behaviour.
4. **Settings come only from environment variables.** That covers `DATABASE_URL`, `AUTH_SECRET`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`, `ADMIN_EMAILS`, the site URL and any future keys.
   Never hard-code hostnames or credentials, and never commit `.env*` files. Keep `.env.example` up to date.
5. **Keep it containerizable.** `next.config.ts` uses `output: "standalone"`, a `Dockerfile` lives at the repo root, and CI builds the Docker image on every change.
6. **Keep business logic in our own code.** Logic goes in our own TypeScript (`src/lib`, API routes or server actions), not in host-specific functions or database rules,
   so recommendations, spaced repetition and content publishing can move anywhere.
7. **Change the schema only through Drizzle migrations** that are checked into the repo. Never change the schema by hand in a dashboard.
8. **CI/CD lives in GitHub Actions.** The lint, typecheck, build and Docker steps don't depend on the host. Only the deploy job is Vercel-specific,
   and it's the only part that should change when we move to AWS.

## Product rules (from the PRD)

- **Optional login.** The app must be fully usable without signing in. Login is optional and comes after the user has tried the product.
  On first sign-in, merge the progress already in localStorage into the account. Never discard it.
- **Optimize for learning, not addiction.** Optimize for how much people meaningfully learn, not how long they scroll. Avoid heavy gamification.
- **Fixed card structure.** Every concept card keeps the structure: hook → explanation → example → takeaway, plus optional quick check, deeper explanation and related concepts.
  As slides: cover (hook) → animated diagram → explanation → example → takeaway → quick check. Diagram captions: one per step, short.
  The `concept` template encodes this; other formats keep a fixed structure through their own templates.
- **AI generates, humans curate.** No unreviewed AI content gets published.
  Exception (owner's decision, 2026-12-07): JEE posts ship after Claude's own checks and are fixed from user reports ("Report a mistake",
  listed by `npm run metrics`). Every number in a JEE post must be recomputed in `src/content/jee-physics.test.ts`.
  Same exception for the `ai` track (owner's decision, 2026-12-16): its batches are published without the owner reading them,
  after `content:check` passes and Claude has recomputed every number and run every code example; they're fixed from user reports.
  The Import page's "Publish N ready posts" publishes a batch's ready drafts in one go (same checks as the editor).
- **Phone first.** Test on phone-sized screens (about 360–390px wide) and respect safe-area insets.

## Content loading rules

- **Posts never ship in the page's JavaScript.** Only the server imports the content (`src/content/catalog.ts`), through `src/lib/server/content.ts`.
  The phone fetches them from `/api/content/*` (feed pages, posts by id, search, topic counts) via `src/lib/content.ts`.
  Client code must not import `@/content/catalog`, `concepts` or `jee-physics`; the small lists in `src/content/topics.ts` (tracks, topics, paths) are fine.
- **The feed is ordered on the server** by the pure `buildFeed` in `src/lib/feed.ts`. The phone sends a snapshot of what it needs
  (track, level, seen, known, due) taken when the feed starts, the same for every page, so pages line up.
- **Offline:** every post received is kept in a small localStorage cache; when the server can't be reached, the same `buildFeed`
  runs over the cached posts.
- `contentIndex()` in `src/lib/server/content.ts` loads published content from Postgres (with the content files laid over it)
  and caches it for 30 s per server instance; without `DATABASE_URL`, or if the load fails (e.g. a preview before its
  migration ran), it serves the content files alone.
- **Changing the shape of `PostView` means bumping the phone's cache key** in `src/lib/content.ts` (old keys go in `OLD_CACHE_KEYS`).

## Data rules

- **Device state stays primary.** localStorage is always the source the UI reads. Sync merges it with the server and never replaces it wholesale.
- **Every syncable change carries a timestamp** (`updatedAt`, `flagChangedAt`, `settingsChangedAt`, `resetAt`). Merging must stay
  idempotent and order-independent. Add a test to `merge.test.ts` for any new syncable field.
- **"Reset progress" sets `resetAt`.** Merging drops anything older than it, so a stale device can't bring old progress back.
  Signing out only clears this device (`clearLocal`) and is not a reset.
- **Validate everything coming from the client** (`src/lib/validate.ts` and the events route). Cap sizes and reject unknown ids.
- **Events are append-only and carry a client `eid`.** Duplicates are ignored, so resending is always safe.
- **Migrations must be backwards compatible.** Preview deployments share the production database, and migrations run only on `main`.

## Conventions

- Node 24 (`.nvmrc` is the source; `package.json` engines and the Dockerfile must match it; CI reads `.nvmrc`). Next.js App Router, TypeScript, Tailwind v4. Colors come from CSS tokens in `src/app/globals.css`.
- Content types are in `src/content/types.ts`. When adding concepts, ids in `related` and `prerequisites` (concept ids) and in paths (post ids) must exist.
- Wrap every localStorage access in try/catch, because it can be unavailable in private mode.
- Before pushing, run `npm run lint`, `npm run typecheck`, `npm test` (with a local Postgres for the DB tests) and `npm run build`.
- A push to `main` deploys to production, so use a pull request (which gets a preview link) for anything risky.
