# LearnAgram: planned work

Living list of what's next. Move items to **Done** (with the PR) when they ship.

## Next up

- [ ] **Rate limit `/api/events`** (and `/api/sync`)
  - Why: anyone can flood the events table or skew the PRD metrics. Today a request is capped at 50 events, invalid events are dropped and duplicates are ignored, but there is no limit per client.
  - How: a Postgres-backed counter per device id and IP, with a fixed window (e.g. 300 events per 10 minutes), returning `429` when exceeded.
    It must not use Vercel KV (CLAUDE.md portability rules). After the move to AWS, add AWS WAF rate rules in front as well.
  - Do before sharing the app widely.
- [ ] **Separate database for preview deployments.** Previews currently share the production database.
  When connecting Neon in Vercel, enable "Create a database branch for each Preview deployment".
- [ ] **Check a real Google sign-in in production.** Locally it was tested with a generated session, not a real Google sign-in.
  Requires the production setup below.

## Production setup (one-time, manual)

- [ ] Vercel → Storage → Neon, connected to all environments (sets `DATABASE_URL`)
- [ ] Vercel env vars: `AUTH_SECRET`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`
- [ ] Google OAuth redirect URIs: `https://learnagram.vercel.app/api/auth/callback/google` and `http://localhost:3000/api/auth/callback/google`
- [ ] GitHub secret `DATABASE_URL` (runs migrations before production deploys)

## Planned

- [ ] **More content:** grow from 29 to 100+ concepts (PRD §22), reviewed by a person before publishing.
- [ ] **Content in the database plus an admin screen:** concepts, topics and concept relationships move into Postgres.
  Create and edit concepts, with Draft → Review → Approved → Published → Archived statuses and a phone-size preview (PRD §15).
- [ ] **Video cards:** short vertical clips on concepts that autoplay muted while on screen. Store them in S3 behind a CDN (not Vercel Blob).
- [ ] **Animated diagrams** for the optional Visual field on concept cards.
- [ ] **Metrics dashboard:** a page showing `npm run metrics` (activation, learning sessions, retention) instead of a terminal script.
- [ ] **Move to AWS:** App Runner or ECS running the Docker image, RDS/Aurora Postgres (copy with `pg_dump` and restore), S3 + CloudFront.
  Replace only the deploy job in `.github/workflows/ci-deploy.yml`.

## Done

- [x] Phase 1: swipe feed PWA, 29 concepts, onboarding, paths, bookmarks, spaced repetition. Live on Vercel (PR: initial commit).
- [x] Phase 2: optional Google sign-in, progress sync, first-party usage tracking, AWS-ready Docker build (PR #1).
- [x] Sync review fixes: clock-skew cap, row lock for concurrent syncs, sign-out race (PR #1).
