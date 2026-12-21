# Publishing content from the terminal

How to put import batches (`content-drafts/**/*.json`) into the **production** database and publish them,
without opening the Studio. The command is `npm run content:import` (`scripts/importBatch.ts`). It runs the same
code as the Studio's Import page (`importBatch`) and its "Publish N ready posts" button (`publishMany`), so the
rules are identical.

## One-time setup: `.env.import.local`

The command reads its settings from `.env.import.local` in the repo root (gitignored by `.env*`; never commit it).
It needs two lines:

```
DATABASE_URL=<production Neon connection string>
ADMIN_EMAILS=<the owner's LearnAgram Google sign-in email>
```

- `.env.local` points at a **local** Postgres, so without `.env.import.local` the command never touches production.
- Getting `DATABASE_URL`: `vercel env pull .env.import.local --environment=production` (the repo is linked to
  Vercel), then delete every line except `DATABASE_URL` (the pull also writes AWS and Neon keys the import doesn't use).
  Or copy the connection string from the Neon dashboard (Connect).
- `ADMIN_EMAILS` comes back from Vercel as `[SENSITIVE]`: write the real email by hand. It must be the email of a user
  in the production `users` table (the owner has signed in once); published versions are recorded as that user.
  (`--as <email>` overrides it for one run.)
- Check the file exists without printing secrets: `cut -d= -f1 .env.import.local`.

## Commands

```
npm run content:import -- <files or folders>                      # dry run: nothing is written
npm run content:import -- --write <files or folders>              # import as drafts
npm run content:import -- --write --publish <files or folders>    # import, then publish the ready posts
```

| Option | What it does |
|---|---|
| (none) | Dry run: the Studio's Check against the database for every file. Prints new/updated/skipped posts, new concepts, paths, posts not ready to publish and why. |
| `--write` | Imports each file in its own transaction, in name order. Stops at the first file the database refuses (earlier files stay imported). Moves each imported file from `…/not-imported/` to `…/imported/`. |
| `--publish` | After each file, publishes its ready posts (imported, not skipped, nothing to fix). Only `ai` and `jee` posts publish without `--reviewed`; other tracks stay drafts and the output lists them. |
| `--reviewed` | The owner has read these drafts: lets `--publish` publish every track. **Only add it when the owner says so.** |
| `--replace-edited` | Also replaces drafts changed in the Studio since their import (the Import page's box). |
| `--as <email>` | Publish as this admin instead of the first `ADMIN_EMAILS` email. |

Folders include subfolders. The first output line names the database host: check it's the Neon host
(`ep-….neon.tech`), not `localhost`, before trusting a `--write`. A Postgres "SSL modes" security warning
on stderr is harmless.

## Procedure (for Claude)

1. `npm run content:check -- <files>`: the offline check, no database.
2. `npm run content:import -- <files>`: dry run against production. Show the owner the report.
3. **Ask the owner before writing.** `--write` changes production; `--publish` makes posts live.
4. Run with `--write`, plus `--publish` when the track allows it:
   - `ai` (and `jee`): `--write --publish`. Published without the owner reading them, after `content:check` passes
     and Claude has recomputed every number and run every code example (CLAUDE.md, product rules).
   - `se` (DSA, DDIA, system design) and `finance`: `--write` (or `--write --publish`, which leaves them as drafts).
     The owner reads them in the Studio and publishes there, or asks for a rerun with `--publish --reviewed`.
5. Report what was imported, published and left as drafts. New posts and paths show in the app within 30 s
   (the server's content cache).

## Things to know

- A dry run checks each file against the database **as it is now**. A file that needs concepts from another file
  in the same run fails the dry run until that one is imported; `--write` imports in name order, so the run works if
  the files sort in dependency order. If not, import them one at a time, dependencies first.
- Running a file again is safe: posts already imported and unchanged are skipped, published posts are never
  overwritten, and a batch can only update what its own `series` imported.
- Batches under `content-drafts/` stay local: never commit them or open a PR with them.
- Paths in a batch are replaced whole on each import and list only their published posts.
