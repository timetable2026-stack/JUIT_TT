// Server-rendered, indexable pages for every faculty member, section, room and course,
// so that "JUIT 26BT01 timetable" or "<faculty name> JUIT timetable" finds a real page.
// All of them read the live published timetable of the original site.
import { allRooms, allSections, ampm, selectSlots, slotBatches, type ExportKind } from "./exportGrid";
import { getStore } from "./store";
import { DAYS, type Dataset, type Slot } from "./types";

export const SEO_REVALIDATE = 300;

export interface Entity { kind: ExportKind | "course"; id: string; title: string; sub: string; path: string }

export const seoPath = (kind: Entity["kind"], id: string) => `/${kind}/${encodeURIComponent(id)}`;

export function subjectTitle(code: string, name?: string): string {
  if (!name) return "";
  const n = name.trim();
  return n && n.toUpperCase() !== code.toUpperCase() ? n : "";
}
export function facultyName(data: Dataset, id: string): string {
  const f = data.faculty.find((x) => x.id === id);
  return f && f.name && f.name !== f.id ? f.name : id;
}

export function courseSlots(data: Dataset, code: string): Slot[] { return data.slots.filter((s) => s.subjectCode === code); }
export function courseName(data: Dataset, code: string): string { for (const s of courseSlots(data, code)) { const t = subjectTitle(s.subjectCode, s.subjectName); if (t) return t; } return ""; }

export function listEntities(data: Dataset): Entity[] {
  const out: Entity[] = [];
  for (const f of data.faculty) if (data.slots.some((s) => s.facultyIds.includes(f.id))) out.push({ kind: "faculty", id: f.id, title: facultyName(data, f.id), sub: [f.id !== facultyName(data, f.id) ? f.id : "", f.department].filter(Boolean).join(" · "), path: seoPath("faculty", f.id) });
  for (const s of allSections(data)) out.push({ kind: "section", id: s.id, title: `Section ${s.id}`, sub: `${s.group} · ${s.load} periods/week`, path: seoPath("section", s.id) });
  for (const r of allRooms(data)) out.push({ kind: "room", id: r, title: `Room ${r}`, sub: `${data.slots.filter((s) => s.room === r).length} periods/week`, path: seoPath("room", r) });
  const codes = [...new Set(data.slots.map((s) => s.subjectCode))].sort();
  for (const c of codes) { const name = courseName(data, c); out.push({ kind: "course", id: c, title: name ? `${c} — ${name}` : c, sub: `${[...new Set(courseSlots(data, c).map((s) => s.semester))].join(", ")} · ${new Set(courseSlots(data, c).flatMap((s) => s.facultyIds)).size} faculty`, path: seoPath("course", c) }); }
  return out;
}

export function entitySlots(data: Dataset, kind: Entity["kind"], id: string): Slot[] {
  return kind === "course" ? courseSlots(data, id) : selectSlots(data, { kind, id });
}

export function entityExists(data: Dataset, kind: Entity["kind"], id: string): boolean {
  if (kind === "faculty") return data.faculty.some((f) => f.id === id) && data.slots.some((s) => s.facultyIds.includes(id));
  if (kind === "section") return allSections(data).some((s) => s.id === id);
  if (kind === "room") return allRooms(data).includes(id);
  return data.slots.some((s) => s.subjectCode === id);
}

/** Title, description and summary text for one entity page. */
export function describeEntity(data: Dataset, kind: Entity["kind"], id: string, versionId: number) {
  const slots = entitySlots(data, kind, id);
  const sem = data.semesters[0];
  const term = sem ? `${sem.name.replace(/^Year \d$/, "")}${sem.academicYear ? sem.academicYear : ""}`.trim() : "";
  const periods = slots.length;
  const days = [...new Set(slots.map((s) => s.day))].length;
  if (kind === "faculty") {
    const f = data.faculty.find((x) => x.id === id)!; const name = facultyName(data, id);
    const courses = [...new Set(slots.map((s) => s.subjectCode))];
    const sections = [...new Set(slots.flatMap((s) => slotBatches(s.batch)))];
    return { title: `${name}${name !== id ? ` (${id})` : ""} — Timetable, JUIT Solan`, h1: `${name}${name !== id ? ` · ${id}` : ""}`,
      description: `Weekly class timetable of ${name}${f.department ? `, ${f.department}` : ""}, Jaypee University of Information Technology (JUIT), Solan: ${periods} periods a week on ${days} days, ${courses.length} course${courses.length === 1 ? "" : "s"} (${courses.slice(0, 4).join(", ")}${courses.length > 4 ? "…" : ""}) for ${sections.length} section${sections.length === 1 ? "" : "s"}. Version ${versionId}, published by the Time Table Committee.`,
      summary: `${name} teaches ${periods} periods a week across ${days} days: ${courses.map((c) => `${c}${courseName(data, c) ? ` (${courseName(data, c)})` : ""}`).join(", ")} for ${sections.join(", ") || "—"}.` };
  }
  if (kind === "section") {
    const courses = [...new Set(slots.map((s) => s.subjectCode))]; const fac = [...new Set(slots.flatMap((s) => s.facultyIds))];
    const group = [...new Set(slots.map((s) => s.semester))].join(", ");
    return { title: `${id} Timetable — ${group}, JUIT Solan`, h1: `Section ${id} · ${group}`,
      description: `Class timetable of section ${id} (${group}) at Jaypee University of Information Technology, Solan: ${periods} periods a week, ${courses.length} courses, ${fac.length} faculty. Day-wise lectures, labs and tutorials with rooms. Version ${versionId}, Time Table Committee.`,
      summary: `Section ${id} has ${periods} periods a week over ${days} days: ${courses.map((c) => `${c}${courseName(data, c) ? ` (${courseName(data, c)})` : ""}`).join(", ")}; taught by ${fac.map((f) => facultyName(data, f)).join(", ")}.` };
  }
  if (kind === "room") {
    const total = data.periods.filter((p) => !p.isBreak).length * DAYS.length;
    const busy = new Set(slots.map((s) => `${s.day}|${s.period}`)).size;
    return { title: `Room ${id} — Occupancy & Timetable, JUIT Solan`, h1: `Room ${id}`,
      description: `Timetable and free periods of room ${id} at JUIT Solan: used ${busy} of ${total} periods a week (${Math.round((100 * busy) / total)}%), ${[...new Set(slots.map((s) => s.subjectCode))].length} courses. Version ${versionId}, Time Table Committee.`,
      summary: `Room ${id} is in use for ${busy} of ${total} periods a week (${Math.round((100 * busy) / total)}% occupancy); the empty cells below are free and available for extra or make-up classes.` };
  }
  const name = courseName(data, id); const fac = [...new Set(slots.flatMap((s) => s.facultyIds))]; const sections = [...new Set(slots.flatMap((s) => slotBatches(s.batch)))];
  const group = [...new Set(slots.map((s) => s.semester))].join(", ");
  return { title: `${id}${name ? ` ${name}` : ""} — Faculty & Timetable, JUIT Solan`, h1: `${id}${name ? ` — ${name}` : ""}`,
    description: `${id}${name ? ` (${name})` : ""} at JUIT Solan, ${group}: taught by ${fac.map((f) => facultyName(data, f)).join(", ") || "TBA"} for ${sections.length} section${sections.length === 1 ? "" : "s"}, ${periods} periods a week. Who teaches it, when and where. Version ${versionId}.`,
    summary: `${id}${name ? ` (${name})` : ""} is taught in ${group} by ${fac.map((f) => facultyName(data, f)).join(", ") || "TBA"} — ${periods} periods a week for ${sections.join(", ")}.` };
}

export async function liveData() {
  const live = await getStore().getPublished().catch(() => null);
  return live ? { data: live.data, versionId: live.id, publishedAt: live.publishedAt ?? live.createdAt } : null;
}

export { ampm, DAYS };
