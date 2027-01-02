---
name: security-check
description: Security audit of the timetable portal. Use when asked for a security review or audit, before a new semester opens, after adding a route, a form, an email or a package, or when student or faculty data is involved.
---

# Security check

Start with `npm audit`, `npm test` and `npm run smoke` (after a build). They cover the rules below that a
machine can check. Then read the changed code for the rest. Prove a finding by running it against a local
server with a throw-away `LOCAL_DB_PATH`; never probe the live site or its database.

## Rules this site must keep

| Rule | Where |
| --- | --- |
| No fallback secret. Without `ADMIN_PASSWORD` nobody is an admin. | `lib/auth.ts` |
| Every `app/api/admin/*` handler starts with `requireAdmin(req)`. It also refuses other websites' requests. | each route |
| A GET never changes or sends anything for a signed-in admin. The morning run's GET takes the scheduler's key only. | `app/api/cron` |
| The public payload lists its settings by name. Never spread the whole settings object into it. | `lib/publicPayload.ts` |
| Public writes (`ack`, `prefs`) check the person and version against the published timetable. | those routes |
| Text from Excel, email or a form goes through `esc()` in emails and `<JsonLd>` in pages. | `lib/format.ts`, `components/JsonLd.tsx` |
| Uploads go through `uploadedWorkbook()` (15 MB limit). | `lib/http.ts` |
| Database errors are logged, not shown to visitors. | `components/PortalPage.tsx` |
| Row-level security stays on with no public policies; only the server holds the service key. | `supabase/*.sql` |
| No real names, emails or enrolment numbers in the repository. | `data/`, `demo/`, `tests/` |

## Accepted by design (report, do not "fix" without asking)

- There is no faculty login. Anyone can open anyone's timetable, mark an update as seen for them, or switch
  their reminders off.
- Faculty emails and phone numbers are in the public directory.
- Student lists by batch download without signing in, and a built-in list ships in `data/students-default.json`.

## Report

Order by harm: what an outsider could do today, how you proved it, what changed, and what only the owner can
do (GitHub visibility, Vercel variables, rotating a password).
