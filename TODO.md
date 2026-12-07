# LearnAgram: planned work

Living list of what's next. Move items to **Done** (with the PR) when they ship.

## Next up

- [ ] **Separate database for preview deployments.** Previews currently share the production database.
  When connecting Neon in Vercel, enable "Create a database branch for each Preview deployment".
- [ ] **Optional `CONTACT_EMAIL`** env var in Vercel, shown on /privacy and /terms.

- [ ] **Animated diagrams for the other 23 concepts** (6 done: http-basics, load-balancing, caching, db-index, message-queues, rate-limiting).
  Add a `SceneId` in `src/content/types.ts`, the scene in `src/visuals/scenes.tsx`, and `visual` with one caption per step on the concept.
- [ ] **Then grow to 100+ concepts**, each with a diagram from the start.

## Planned

- [ ] **Content in the database plus an admin screen:** concepts, topics and concept relationships move into Postgres.
  Create and edit concepts, with Draft → Review → Approved → Published → Archived statuses and a phone-size preview (PRD §15).
- [ ] **Creator platform:** creators upload image/video slides and their own posts; files on S3 behind a CDN (not Vercel Blob).
  Review queue before publishing (PRD: humans curate), creator profiles, monetisation / pay-outs.
  The feed already renders `media` slides (image, muted autoplay video) and a per-post `author`.
- [ ] **Metrics dashboard:** a page showing `npm run metrics` (activation, learning sessions, retention) instead of a terminal script.
- [ ] **Move to AWS:** App Runner or ECS running the Docker image, RDS/Aurora Postgres (copy with `pg_dump` and restore), S3 + CloudFront.
  Replace only the deploy job in `.github/workflows/ci-deploy.yml`.
  Check `clientIp()` in `src/lib/server/rateLimit.ts` still sees the real client IP behind the load balancer / CloudFront, and add WAF rate rules.

## Done

- [x] Phase 1: swipe feed PWA, 29 concepts, onboarding, paths, bookmarks, spaced repetition. Live on Vercel (PR: initial commit).
- [x] Phase 2: optional Google sign-in, progress sync, first-party usage tracking, AWS-ready Docker build (PR #1).
- [x] Sync review fixes: clock-skew cap, row lock for concurrent syncs, sign-out race (PR #1).
- [x] Production setup: Neon (US East), Google OAuth client (Testing mode), Vercel and GitHub secrets. Real Google sign-in checked on a phone (2026-12-07).
- [x] Hardening: rate limits on `/api/events` and `/api/sync` (Postgres), `/privacy` and `/terms`, Delete account, accurate `sign_in` counting, Node 24 everywhere.
- [x] Google app published (In production, External), 2026-12-07.
- [x] Instagram-style posts: sideways slides, animated diagrams drawn in code ("reels"), double-tap to save, share, slide tracking.
