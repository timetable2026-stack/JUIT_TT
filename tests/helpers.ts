// Shared test data: the demo timetable (made-up edits of a real grid) parsed by the real parser.
import { readFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { parseSheets, type RawSheets } from "../lib/excel";
import type { Dataset } from "../lib/types";

const root = path.resolve(import.meta.dirname, "..");
export const readJson = (p: string): any => JSON.parse(readFileSync(path.join(root, p), "utf8"));
export const rawSample = (n: 1 | 2): RawSheets => readJson(`demo/sample-v${n}.json`);

const parsed = new Map<number, Dataset>();
export function sample(n: 1 | 2): Dataset {
  if (!parsed.has(n)) parsed.set(n, parseSheets(rawSample(n)).data);
  return parsed.get(n)!;
}

/** A small timetable with one class per row: [day, period, faculty, room, batch, code]. */
export function tiny(rows: [string, number, string, string, string, string][], extra: Partial<RawSheets> = {}) {
  const ids = [...new Set(rows.flatMap((r) => r[2].split(",")))];
  return parseSheets({
    Timetable: rows.map(([Day, Period, fac, Room, Batch, code]) => ({ Semester: "Year 1", Section: "", Day, Period, "Subject code": code, "Subject name": `Course ${code}`, Type: "Lecture", "Faculty ID": fac, Room, Batch })),
    Faculty: ids.map((id) => ({ "Faculty ID": id, "Full name": `Name ${id}`, Email: `${id.toLowerCase()}@example.org`, Department: "CSE", Role: "Faculty" })),
    Periods: [1, 2, 3].map((p) => ({ Period: p, Start: `${String(8 + p).padStart(2, "0")}:00`, End: `${String(9 + p).padStart(2, "0")}:00` })),
    Semesters: [{ Semester: "Year 1", "Start date": "2027-01-04", "End date": "2027-06-04", "Academic year": "2026-27" }],
    ...extra,
  } as RawSheets);
}

/** Point the store at a fresh temporary file and switch every outside service off. Call before importing routes. */
export function isolate() {
  for (const k of ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "SMTP_USER", "SMTP_PASS", "IMAP_USER", "IMAP_PASS", "RESEND_API_KEY", "ADMIN_PASSWORD", "ADMIN_SECRET", "CRON_SECRET"]) delete process.env[k];
  process.env.LOCAL_DB_PATH = path.join(mkdtempSync(path.join(tmpdir(), "tt-test-")), "db.json");
}
