# JUIT Timetable Portal

One Excel upload → one permanent link for every faculty member → automatic change detection, alerts and email.
Built for the Department of CSE, Jaypee University of Information Technology, Solan (`juitsolan.ac.in`).

* **Faculty portal** (`/`) — no login. A faculty member picks their name once (or opens the personal link from their email) and sees *Today*, *My week*, class and room timetables, *Alerts*, the faculty directory and a common-free-period finder. Calendar subscription (`/api/ics/FAC001`) and print views included.
* **Admin panel** (`/admin`) — single password. Upload the master Excel → validation report → change review (by faculty / by class) → Publish. Also announcements, versions & rollback, "who has seen it" with re-email, people list, email log.
* **Emails** — sent only to faculty whose classes changed, one email per person per publish, from `timetable@juitsolan.ac.in` via Resend.

## 1. The Excel format

**You can upload the department's existing master file as-is.** The site detects the grid layout
(one sheet per year group, days down, periods across, `L-T-P | Sub Code | Batch | Faculty | Room`
under each hour) and converts it on upload. Names and emails already entered for faculty are
carried over from the live version automatically. The row-format template below is the other
accepted layout, and is what *Download current timetable as Excel* produces.


Four sheets. Download the exact template from the admin panel (*Download blank template*) or see `sample/Timetable_Sample_v1.xlsx`.

| Sheet | Columns |
| --- | --- |
| `Timetable` | Semester, Section, Day (Mon–Sat), Period, Start, End (optional), Subject code, Subject name, Type (Lecture/Lab/Tutorial/Seminar/Project), Faculty ID (several with `;`), Room, Batch (optional), Notes (optional) |
| `Faculty` | Faculty ID, Full name, Email, Department, Designation, Phone, Role (Faculty/HOD/Admin) |
| `Periods` | Period, Start, End, Break (Yes/blank), Label |
| `Semesters` | Semester, Start date, End date, Academic year, Exam window |

Upload is **rejected** (nothing changes) when a required column is missing, a Faculty ID / Period / Semester is unknown, a faculty member or a room is double-booked, a class has two entries in one slot, or an email is invalid/duplicated. Warnings (shown, not blocking): a subject with two names, more than 6 periods a day, a class scheduled in a break, a faculty member with no classes.

## 2. Deploy to Vercel (about 20 minutes)

1. **Database** — create a free project at [supabase.com](https://supabase.com). In *SQL editor*, paste and run `supabase/schema.sql`. Copy *Project URL* and the *service_role* key from *Settings → API*.
2. **Email** — simplest: send from the office mailbox itself. In the Google account of `timetable2026@juitsolan.in`, turn on 2-step verification, then create an App Password (myaccount.google.com/apppasswords) and set it as `SMTP_PASS` with `SMTP_USER=timetable2026@juitsolan.in`. Test from Admin → Setup → *Send test*. (Alternative: Resend with the domain verified. Until either is done the site works fully; emails are logged as "skipped".)
3. **Code** — push this folder to a **private** GitHub repository. It contains student names, enrolment numbers and email addresses (`data/students-default.json`).
4. **Vercel** — [vercel.com/new](https://vercel.com/new) → import the repo → framework is detected as Next.js. Before *Deploy*, add the environment variables below. Deploy.
5. **Domain** — in Vercel → *Settings → Domains* add `timetable.juitsolan.ac.in`; give the CNAME it shows to IT. Set `NEXT_PUBLIC_SITE_URL` to that address and redeploy.
6. **First publish** — open `/admin`, sign in, upload the semester Excel, review, publish. Share the single link with the department.

### Environment variables

| Name | Value |
| --- | --- |
| `ADMIN_PASSWORD` | the one admin password; without it nobody can sign in |
| `ADMIN_SECRET` | any long random string (signs the admin cookie) |
| `CRON_SECRET` | any long random string; Vercel sends it with the scheduled 07:00 reminder run |
| `SUPABASE_URL` | from Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | from Supabase (keep secret; server-side only) |
| `RESEND_API_KEY` | from Resend |
| `EMAIL_FROM` | `JUIT Timetable <timetable@juitsolan.ac.in>` |
| `EMAIL_REPLY_TO` | the office mailbox that should receive replies |
| `NEXT_PUBLIC_SITE_URL` | `https://timetable.juitsolan.ac.in` |
| `NEXT_PUBLIC_DEPARTMENT_NAME` | `Time Table Committee (TTC)` |
| `NEXT_PUBLIC_INSTITUTE_NAME` | `Jaypee University of Information Technology, Solan` |

## 2a. Daily reminders, downloads and preferences

* **Morning reminder** — at 07:00 IST on teaching days, every faculty member with classes that day
  gets one email listing them (time, course, group, room; plus any change published overnight and
  active announcements). Nobody is emailed on a day with no classes, on a holiday the office adds,
  or outside the semester dates. Runs from Vercel Cron (`vercel.json` → `/api/cron/daily-reminder`,
  authenticated with `CRON_SECRET`). The TTC can preview today's messages, send them by hand,
  pause the run, change the hour and days, and add holidays — all in *Daily reminders*.
* **Faculty preferences** — from their Today screen, each person can turn off the morning reminder
  or change-alert emails. Stored per faculty ID; no login needed.
* **Excel downloads** — every view has a *Download* button, and the admin overview has *All faculty /
  All sections / All rooms*. Files use the TTC's "Faculty Timetable" layout exactly: stacked 9-row
  blocks (grey header band, time row 9:00 AM…5:00 PM, MON–SAT), cells `L-CODE / BATCH / (ROOM)`
  (`P-` lab, `T-` tutorial), LUNCH in the 12:00 slot when free, `--` for the end-of-day column and
  Saturday afternoons, thin borders. Section files show faculty instead of batch; room files show
  faculty instead of room. Route: `/api/export?kind=faculty|section|room&id=<code|batch|room|all>`.
* **Faculty codes are case-sensitive** (`ASK` and `Ask` are different people), exactly as in the master.

## 2b. Loading the existing JUIT master timetable (script alternative)

The department's master file (`Timetable_Jan_Jun_2027.xlsx`) is a grid: one sheet per year group,
days down the page and periods across, five sub-columns per period. `scripts/convert-juit-grid.py`
turns it into the row format this portal reads:

```bash
python3 scripts/convert-juit-grid.py Timetable_Jan_Jun_2027.xlsx converted.xlsx
# 1674 class rows · 128 faculty codes · 8 periods · 5 groups: PG1, Year 1, Year 2, Year 3, Year 4
```

Upload `converted.xlsx` in the admin panel. It validates with no blocking errors. Two things the
source file does not contain, which the office needs to fill in before emails can go out:

* **Faculty names and email addresses.** The source carries only codes (`RPS`, `JBSW_RS13`) and
  departments. Fill the `Full name` and `Email` columns of the `Faculty` sheet; until then the portal
  works and shows codes, and each publish is logged as "skipped" instead of emailed.
* **Course names.** Only 261 of 1,674 rows have a course name available in the source workbook; the
  rest display their course code. Adding a code-to-name sheet is the simplest fix.

Elective buckets are handled: where several electives run in parallel for one batch pool
(`Other[25A11,…]`, `E1_B1_1`), each is a separate class, and the portal shows a short bucket label
with the full batch list on the class detail. `TBA` is treated as "not yet assigned" and never
reported as a clash.

## 2c. Search visibility, themes and performance

* **SEO** — the home page is server-rendered with real content (semester dates, counts, version), full
  metadata (title, description, keywords, canonical, Open Graph and Twitter cards with a generated image),
  JSON-LD for the university, the website and the app, `robots.txt` (admin and API excluded),
  `sitemap.xml`, a web-app manifest and icons. The admin area is `noindex`.
  Two things only you can do, and they matter more than anything in the code:
  1. **Put it on a university domain** — `timetable.juitsolan.in` (CNAME from IT, then Vercel → Settings →
     Domains, then set `NEXT_PUBLIC_SITE_URL`). Search engines rank an institutional domain far above a
     `.vercel.app` address, and it is what people will type.
  2. **Register it in Google Search Console** (search.google.com/search-console → add the domain → submit
     `https://<domain>/sitemap.xml`). Indexing then happens within days instead of weeks. A link to the
     portal from the JUIT website's timetable or notices page completes the picture.
* **Light and dark mode** — follows the device setting; the Auto / Light / Dark control in the header
  overrides it per device, with no flash on load.
* **Performance and hardening** — first paint carries the data (no loading spinner), the public API is
  edge-cached for 60 s and answers "unchanged" in a few bytes, faculty/section/room/course pages are cached
  until the next publish, security headers (content security policy, HSTS, nosniff, frame and referrer
  policies), admin login is rate-limited, admin actions sent by another website are refused, downloads and
  admin pages are never cached, error and not-found pages, skip link,
  focus rings, ARIA tabs, reduced-motion support, installable as a home-screen app.

## 2d. A second, separate copy for the current semester (`/2026`)

The site can carry more than one complete system at once. The original stays exactly as it is
(home page, `/admin`, tables `versions`, `acks`, …). A second copy for Jul–Dec 2026 lives at:

| What | Original | Current semester |
|---|---|---|
| Portal (everyone) | `https://juit-tt.vercel.app/` | `https://juit-tt.vercel.app/2026` |
| Admin | `/admin` | `/2026_admin` (same password) |
| API | `/api/...` | `/2026/api/...` |
| Supabase tables | `versions`, `acks`, `announcements`, `email_log`, `prefs`, `settings` | the same names with `_2026` |

Setup is one step: open Supabase → SQL editor and run `supabase/schema_2026.sql` once. Then upload
and publish the current-semester Excel from `/2026_admin` exactly as you do for the original. Everything
else is independent per copy — versions, alerts, acknowledgements, preferences, reminder settings and the
email log — and emails sent from the `/2026` copy link back to `/2026`. The morning reminder run covers
both copies. Copies are declared in `lib/space.ts`; adding a third is one line there plus a schema file.

## 2e. Requests from the mailbox, copy list, automatic "seen"

**Mailbox → Requests.** The site reads the TTC mailbox over IMAP with the same credentials it sends
with (`SMTP_USER`/`SMTP_PASS`; or `IMAP_USER`/`IMAP_PASS`, host `IMAP_HOST`, default imap.gmail.com).
For Google Workspace, IMAP must be on for the account (Gmail → Settings → Forwarding and POP/IMAP).
Run `supabase/schema_requests.sql` once. Every received email then appears in **Admin → Requests**
exactly as written, tagged with the faculty codes, courses, rooms and days it mentions and linked to the
sender's faculty code; replies sent from the mailbox show in the thread. The TTC marks each one
**Done** (with a note; the live version number is recorded) or **Not needed**; the "Still to do" list is
what is asked for and not yet done. Mail is read when the Requests page is opened (at most every
5 minutes), by "Check mailbox now", and in the daily run. Nothing is changed in the mailbox itself.

**Copy list.** On Upload & publish, "Copy all changes to" holds faculty codes and addresses that
receive, on every publish, one email with *every* change (not just their own) and the complete
faculty timetable attached. It is saved in settings; extra addresses can be added for one publish.

**Seen automatically.** Opening the portal with one's own timetable marks each update that affects
that person as seen, with the time of the visit; the Alerts tab and "Who has seen it" show the stamp.
There is no button to press.

## 2f. Student lists by batch

Admin → People → **Student lists by batch** → upload the
student workbook (one sheet per year: S.No, Batch, Enrollment No, Name, Email; the mentor-details format).
It replaces the previous list and is shared by every copy of the site (stored as one document in the settings table; no extra SQL needed). On the portal's **Students** tab
anyone can tick batches (filter, select all per year) and download one Excel file: a combined sheet plus
one sheet per batch. A built-in list (`data/students-default.json`, from the Jul–Dec 2026 mentor details) is served until a workbook is uploaded; to refresh the built-in list, regenerate that JSON (year, batch, enrollment, name, email per row) and commit it.

## 3. Run locally

```bash
npm install
cp .env.example .env.local   # set ADMIN_PASSWORD; leave SUPABASE_* blank to use ./data/db.json
npm run dev                   # http://localhost:3000  and  /admin
```

### Checks

```bash
npm run check                 # everything below, in order
npm run typecheck             # types and unused code
npm test                      # unit and API tests (tests/), a few seconds
npm run build && npm run smoke   # starts the real site with a throw-away data file and publishes twice
```

None of them can reach the real database or send an email. GitHub runs the same checks on every push and
every Monday (`.github/workflows/ci.yml`). Two Claude Code skills in `.claude/skills/` hold the routines:
`/ship-check` before deploying and `/security-check` for an audit.

## 4. How publishing works

```
Excel ─► /api/admin/upload ─► parse + validate (lib/excel.ts)
                              ─► diff vs live version (lib/diff.ts) ─► stored as DRAFT
Admin reviews ─► /api/admin/publish ─► draft becomes PUBLISHED, old one SUPERSEDED
                                     ─► changes = the Alerts list (per faculty)
                                     ─► emails to affected faculty (lib/email.ts)
                                     ─► cached pages rebuilt (lib/refresh.ts)
Portal /api/timetable always serves the PUBLISHED version; /api/ics/<id> serves its calendar.
```

Change types detected: added, removed, moved (same class in a new slot), reassigned (faculty changed; both old and new are alerted), room changed, details changed (name/notes/time), period-grid changed (everyone alerted). Rollback republishes an old version as a new one, so it produces its own diff and alerts.

## 5. Project layout

```
app/                 Next.js routes: / (portal), /admin, /api/* (incl. /api/cron/daily-reminder, /api/export, /api/prefs)
vercel.json          cron schedule for the morning reminder (01:30 UTC = 07:00 IST)
components/          Portal.tsx + portal/ (one file per tab), Admin.tsx + admin/ (one file per screen),
                     entityRoute.tsx + EntityPage.tsx (faculty/section/room/course pages), shared.tsx (grid, modals)
lib/                 excel.ts (parse+validate), grid.ts (grid-format detection + conversion), diff.ts,
                     format.ts (emails, ICS), reminders.ts + runReminders.ts (daily reminder), exportGrid.ts
                     (Excel downloads), publish.ts, store.ts (Supabase or local JSON), email.ts (SMTP or Resend), auth.ts
                     live.ts (the published timetable, kept in memory), slotIndex.ts (classes by faculty/room/
                     section/course), refresh.ts (rebuild cached pages), http.ts (errors, downloads, uploads)
supabase/schema.sql  database tables
sample/              Timetable_Sample_v1.xlsx and _v2_changes.xlsx (24 changes) for testing
demo/                browser-only demo build of the same UI (not deployed)
tests/               unit and API tests
scripts/             make-sample.py, seed.ts, smoke.mts (end-to-end check)
```

## 6. Suggested next steps (already designed for)

Student view (public class timetable at the same link), one-day substitution notices, room utilisation and workload reports, WhatsApp channel, exam-timetable mode — see the blueprint document.
