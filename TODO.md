# LearnAgram: planned work

Living list of what's next. Move items to **Done** (with the PR) when they ship.

## Next up

- [ ] **Separate database for preview deployments.** Previews currently share the production database.
  When connecting Neon in Vercel, enable "Create a database branch for each Preview deployment".
- [ ] **Publish the Google app:** Google Auth Platform → Branding: home page `https://learnagram.vercel.app`,
  privacy `https://learnagram.vercel.app/privacy`, terms `https://learnagram.vercel.app/terms`, authorized domain `learnagram.vercel.app`, no logo.
  Then Audience → **Publish app**. Sign-in already works for any Google account (basic scopes only); publishing removes the "in testing" warning.
- [ ] **Optional `CONTACT_EMAIL`** env var in Vercel, shown on /privacy and /terms.

## Planned

- [ ] **More content:** grow from 29 to 100+ concepts (PRD §22), reviewed by a person before publishing.
- [ ] **Content in the database plus an admin screen:** concepts, topics and concept relationships move into Postgres.
  Create and edit concepts, with Draft → Review → Approved → Published → Archived statuses and a phone-size preview (PRD §15).
- [ ] **Video cards:** short vertical clips on concepts that autoplay muted while on screen. Store them in S3 behind a CDN (not Vercel Blob).
- [ ] **Animated diagrams** for the optional Visual field on concept cards.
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
