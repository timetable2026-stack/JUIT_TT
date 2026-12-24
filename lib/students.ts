// Student lists by batch. The TTC uploads the mentor-details workbook (one sheet per
// year: S.No · Batch · Enrollment No · Name · Email) from the admin page; everyone can
// then pick batches on the portal and download them as Excel.
import defaultList from "../data/students-default.json";
import { STYLES } from "./exportGrid";
import type { Student } from "./types";
import type { Row, Workbook } from "./xlsxWriter";

export interface BatchInfo { year: string; batch: string; students: number }

/** The list shipped with the site (data/students-default.json), used until the TTC uploads a newer one. */
const DEFAULT = defaultList as { source: string; updated: string; rows: [string, string, string, string, string][] };
export const DEFAULT_STUDENTS: Student[] = DEFAULT.rows.map(([year, batch, enrollment, name, email]) => ({ year, batch, enrollment, name, email }));
export const DEFAULT_STUDENTS_UPDATED = DEFAULT.updated;

/** What the site should serve: the uploaded list if there is one, else the built-in one. */
export async function currentStudents(read: () => Promise<{ rows: Student[]; updatedAt: string | null }>): Promise<{ rows: Student[]; updatedAt: string | null; builtIn: boolean }> {
  try { const r = await read(); if (r.rows.length) return { ...r, builtIn: false }; } catch {}
  return { rows: DEFAULT_STUDENTS, updatedAt: DEFAULT_STUDENTS_UPDATED, builtIn: true };
}
const YEAR_ORDER = ["first year", "second year", "third year", "fourth year", "pg", "m.tech", "phd"];
const yearRank = (y: string) => { const i = YEAR_ORDER.findIndex((k) => y.toLowerCase().includes(k)); return i < 0 ? 50 : i; };
const byBatch = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true });

export function listBatches(rows: Student[]): BatchInfo[] {
  const m = new Map<string, BatchInfo>();
  for (const s of rows) { const e = m.get(s.batch) ?? { year: s.year, batch: s.batch, students: 0 }; e.students++; m.set(s.batch, e); }
  return [...m.values()].sort((a, b) => yearRank(a.year) - yearRank(b.year) || a.year.localeCompare(b.year) || byBatch(a.batch, b.batch));
}

export function studentsFor(rows: Student[], batches: string[]): Student[] {
  const want = new Set(batches);
  return rows.filter((s) => want.has(s.batch)).sort((a, b) => byBatch(a.batch, b.batch) || a.enrollment.localeCompare(b.enrollment, undefined, { numeric: true }));
}

/** Read an uploaded workbook: every sheet whose header has Batch + Enrollment (+ Name/Email) columns; the sheet name is the year. */
export function parseStudentsWorkbook(sheets: { name: string; cells: string[][] }[]): { rows: Student[]; sheets: { name: string; rows: number }[]; problems: string[] } {
  const rows: Student[] = []; const used: { name: string; rows: number }[] = []; const problems: string[] = [];
  const seen = new Set<string>();
  for (const sh of sheets) {
    const hi = sh.cells.findIndex((r) => r.some((c) => /^batch$/i.test(c)) && r.some((c) => /enrol/i.test(c)));
    if (hi < 0) continue;
    const h = sh.cells[hi].map((c) => c.toLowerCase());
    const col = (re: RegExp) => h.findIndex((c) => re.test(c));
    const cb = col(/^batch$/), ce = col(/enrol/), cn = col(/^name|student name/), cm = col(/e-?mail/), cy = col(/^year$/);
    let n = 0;
    for (const r of sh.cells.slice(hi + 1)) {
      const enrollment = (r[ce] ?? "").trim(); if (!enrollment) continue;
      const batch = (r[cb] ?? "").trim() || "(no batch)";
      if (seen.has(enrollment)) { problems.push(`${sh.name}: ${enrollment} appears more than once; the first entry is kept`); continue; }
      seen.add(enrollment);
      rows.push({ year: cy >= 0 && r[cy] ? r[cy].trim() : sh.name.trim(), batch, enrollment, name: cn >= 0 ? (r[cn] ?? "").trim() : "", email: cm >= 0 ? (r[cm] ?? "").trim() : "" });
      n++;
    }
    used.push({ name: sh.name, rows: n });
  }
  if (!used.length) problems.unshift("No sheet with Batch and Enrollment No columns was found. Expected one sheet per year with: S.No, Batch, Enrollment No, Name, Email.");
  return { rows, sheets: used, problems: problems.slice(0, 50) };
}

/** One workbook: a combined sheet of every selected batch (when more than one), then one sheet per batch. */
export function buildStudentsWorkbook(all: Student[], batches: string[]): { workbook: Workbook; fileName: string; count: number } {
  const S = { header: 1, cell: 4, title: 8 } as const;
  const head = (cols: string[]): Row => ({ h: 20, cells: cols.map((v) => ({ v, s: S.header })) });
  const line = (s: Student, i: number, withBatch: boolean): Row => ({ cells: [{ v: i + 1, s: S.cell }, ...(withBatch ? [{ v: s.batch, s: S.cell }] : []), { v: s.enrollment, s: S.cell }, { v: s.name, s: S.cell }, { v: s.email, s: S.cell }] });
  const picked = studentsFor(all, batches);
  const chosen = listBatches(all).filter((b) => batches.includes(b.batch));
  const sheets: Workbook["sheets"] = [];
  if (chosen.length > 1) {
    sheets.push({ name: "All selected", cols: [6, 10, 14, 32, 30], freeze: "A3", merges: ["A1:E1"], rows: [
      { h: 26, cells: [{ v: `Students — ${chosen.map((b) => b.batch).join(", ")} (${picked.length})`, s: S.title }, ...Array(4).fill({ v: null, s: S.title })] },
      head(["S.No", "Batch", "Enrollment No", "Name", "Email"]), ...picked.map((s, i) => line(s, i, true)) ] });
  }
  for (const b of chosen) {
    const rows = picked.filter((s) => s.batch === b.batch);
    sheets.push({ name: b.batch.replace(/[\\/?*[\]:]/g, "-").slice(0, 31), cols: [6, 14, 32, 30], freeze: "A3", merges: ["A1:D1"], rows: [
      { h: 26, cells: [{ v: `${b.batch} — ${b.year} (${rows.length} students)`, s: S.title }, ...Array(3).fill({ v: null, s: S.title })] },
      head(["S.No", "Enrollment No", "Name", "Email"]), ...rows.map((s, i) => line(s, i, false)) ] });
  }
  const safe = chosen.length === 1 ? chosen[0].batch : chosen.length <= 3 ? chosen.map((b) => b.batch).join("_") : `${chosen.length}_batches`;
  return { workbook: { styles: STYLES, sheets }, fileName: `Students_${safe.replace(/[^A-Za-z0-9_]+/g, "-")}.xlsx`, count: picked.length };
}
