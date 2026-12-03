# LearnAgram

Learn software engineering one swipe at a time. A phone-first website (installable to the home screen) where each swipe shows one short concept card.

This is the V1 experiment from the PRD (`PRD — Swipe-Based Micro-Learning Platform.md`). It has no backend and no accounts. Progress is saved in the browser.

## Run it

```bash
npm install
npm run dev            # http://localhost:3000
```

Open it on your phone over your Wi-Fi:

```bash
npm run dev -- -H 0.0.0.0   # then open http://<your-computer-ip>:3000 on the phone
```

Installing to the home screen and offline support need HTTPS, so they only work once the site is deployed (e.g. Vercel). `npm run build && npm start` runs the production build locally.

## Deploys

GitHub Actions (`.github/workflows/ci-deploy.yml`) runs lint, typecheck and build on every push and pull request. When those pass:

- a push to `main` deploys to production on Vercel
- a pull request gets a preview deployment, and its URL is posted as a comment

Vercel's own Git auto-deploys are turned off in `vercel.json`, so each change deploys once, through Actions. The workflow needs three repository secrets: `VERCEL_TOKEN`, `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID`.

## What's in V1

- **Feed**: full-screen cards with scroll-snap (swipe on phones, arrow keys or `j`/`k` on desktop). A card counts as learned after about 2.5s on screen.
- **Card**: question or statement, explanation, example, takeaway, and an optional quick-check question.
- **Actions**: bookmark, "I know this" (hides the card and brings it back as a review in about 30 days), and "Teach me more" (deeper explanation plus related concepts).
- **Modes**: For you (picked by your level and interests), Topic, and Learning Path (resumes at your first unseen concept).
- **Spaced repetition**: concepts with a quick check come back as review cards after 1, 3, 7, 14 and 30 days. A wrong answer resets the cycle.
- **Onboarding** (3 screens), **search**, **saved list**, and a **progress page** with streak, daily goal, last 7 days, topic coverage and settings.

## Adding content

Concepts live in `src/content/concepts.ts`, and topics and learning paths in `src/content/topics.ts`. Each concept follows the `Concept` type in `src/content/types.ts`. The `id`s in `related`, `prerequisites` and path `conceptIds` must match existing concepts.

## Code map

| Path | What it does |
| --- | --- |
| `src/lib/store.tsx` | User state in localStorage, plus streak and review intervals |
| `src/lib/feed.ts` | Builds each feed (ranking, reviews, paths) |
| `src/components/Feed.tsx` | Scrolling feed, header, end-of-feed card |
| `src/components/ConceptCard.tsx` | One card in the feed |
| `src/components/AppShell.tsx` | Tabs, sheet, toast, service worker registration |
| `src/app/manifest.ts`, `public/sw.js`, `src/app/pwa-icon/` | Home-screen install (PWA) |
