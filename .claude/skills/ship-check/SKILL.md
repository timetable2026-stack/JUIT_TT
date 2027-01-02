---
name: ship-check
description: Check the timetable portal before it goes live. Use before pushing, merging or deploying, after changing any route, page or lib file, or when asked "is it safe to deploy?" or "does everything still work?".
---

# Ship check

1. Run these. The first two can run side by side; the last needs the build.

   ```bash
   npm run typecheck      # also reports unused code
   npm test               # parsing, comparing versions, emails, API rules (seconds)
   npm run build
   npm run smoke          # starts the built site with a throw-away data file and publishes twice
   ```

   Do not run `typecheck` while `build` is running: the build rewrites `.next/types` and you get
   dozens of "file not found" errors that mean nothing.
2. In the build's route table, `/faculty/[id]`, `/section/[id]`, `/room/[id]` and `/course/[id]` must be
   marked `●`. If one shows `ƒ`, it is rendered on every visit: `generateStaticParams` was lost.
3. If anything on screen changed, open it in a browser at phone and desktop width, with the console open.
   The Content-Security-Policy in `next.config.mjs` blocks anything loaded from another site.
4. If `supabase/*.sql` changed, say which file the user must run in Supabase **before** deploying.
5. Report what ran and its result. A failing check is reported with its output, never skipped.

The smoke test leaves sample pages in `.next`. Run `npm run build` again before serving that folder.

## Adding to the checks

- New API route → add it to `tests/api.test.ts`. Every `admin/*` route in the list there is checked for
  sign-in and for requests sent by other websites without writing anything new.
- Fixed a bug → add the test that would have caught it.
