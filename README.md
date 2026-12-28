# LearnAgram

Learn software engineering one swipe at a time. A phone-first website (installable to the home screen) where each swipe shows one short concept card.

Built from the PRD (`PRD — Swipe-Based Micro-Learning Platform.md`). Progress is always saved on the device. Signing in with Google is optional and syncs progress across devices.

## Run it

Needs Node 24 (see `.nvmrc`).

```bash
npm install
npm run dev            # http://localhost:3000
```

Without a database the app runs exactly like phase 1: everything stays on the device, and the sign-in button is hidden.

**With a database and Google sign-in:**

```bash
docker run -d --name learnagram-db -e POSTGRES_PASSWORD=dev -e POSTGRES_DB=learnagram -p 5432:5432 postgres:16-alpine
cp .env.example .env.local      # then fill in AUTH_SECRET and the Google keys
npm run db:migrate
npm run dev
```

Open it on your phone over your Wi-Fi:

```bash
npm run dev -- -H 0.0.0.0   # then open http://<your-computer-ip>:3000 on the phone
```

### Scripts

| Command | What it does |
| --- | --- |
| `npm test` | Unit tests, plus database tests when `DATABASE_URL` is set |
| `npm run db:generate` | Create a migration after changing `src/db/schema.ts` |
| `npm run db:migrate` | Apply migrations to `DATABASE_URL` |
| `npm run db:studio` | Browse the database |
| `npm run metrics` | Activation, learning sessions, quiz accuracy and retention from the events table |
| `docker build -t learnagram .` | The production container (what runs on AWS later) |

## Architecture rules

See [`CLAUDE.md`](CLAUDE.md) for the project rules, including how we keep the app ready to move from Vercel to AWS. Read it before adding infrastructure or dependencies.

## Deploys

GitHub Actions (`.github/workflows/ci-deploy.yml`) runs lint, typecheck and build on every push and pull request. When those pass:

- a push to `main` deploys to production on Vercel
- a pull request gets a preview deployment, and its URL is posted as a comment

Vercel's own Git auto-deploys are turned off in `vercel.json`, so each change deploys once, through Actions. The workflow needs these repository secrets: `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`, and `DATABASE_URL` (used to run migrations before each production deploy).

CI also runs the tests against a temporary Postgres, fails if the schema changed without a migration, and builds the Docker image.

## What's in V1

- **Feed**: one full-screen post per concept (swipe up/down on phones, arrow keys or `j`/`k` on desktop; left/right for slides). A concept counts as learned after about 2.5s on any slide past the cover, not on the cover alone.
- **Post**: Instagram-style slides: cover (the hook), an animated diagram, explanation, example, takeaway and an optional quick check. Double-tap to save.
- **Actions**: bookmark, "I know this" (hides the card and brings it back as a review in about 30 days), and "Teach me more" (deeper explanation plus related concepts).
- **Modes**: For you (picked by your level and interests), Topic, and Learning Path (resumes at your first unseen concept).
- **Spaced repetition**: concepts with a quick check come back as review cards after 1, 3, 7, 14 and 30 days. A wrong answer resets the cycle.
- **Onboarding** (3 screens), **search**, **saved list**, and a **progress page** with streak, daily goal, last 7 days, topic coverage and settings.

## Adding content

Software concepts live in `src/content/concepts.ts` and JEE Physics posts in `src/content/jee-physics.ts` (every worked number is re-checked in `jee-physics.test.ts`). Tracks, topics and learning paths are in `src/content/topics.ts`. Each concept follows the `Concept` type in `src/content/types.ts`. The `id`s in `related`, `prerequisites` and path `conceptIds` must match existing concepts.

## Code map

| Path | What it does |
| --- | --- |
| `src/lib/store.tsx` | User state in localStorage, plus streak and review intervals |
| `src/lib/merge.ts` | Merges device and server copies (timestamped, so removals and resets sync) |
| `src/lib/track.ts` | Batched usage events, resent if the page closes before sending |
| `src/lib/feed.ts` | Builds each feed (ranking, reviews, paths) |
| `src/components/Account.tsx` | Google sign-in, background sync |
| `src/components/Feed.tsx`, `Post.tsx` | The feed: one post per concept, swipe sideways through its slides |
| `src/visuals/`, `src/components/Reel.tsx` | Diagrams drawn in code and the player that animates them step by step |
| `src/auth.ts`, `src/app/api/*` | Auth.js, `/api/sync`, `/api/events`, `/api/account` |
| `src/lib/server/rateLimit.ts` | Rate limits for sync and events, stored in Postgres |
| `src/lib/server/memoryRateLimit.ts` | Rate limit for the content API, in memory per server instance |
| `src/app/privacy`, `src/app/terms` | Privacy policy and terms |
| `src/db/schema.ts`, `drizzle/` | Postgres tables and migrations |
| `scripts/` | Migration runner and metrics report |
| `Dockerfile` | Standalone production image |
