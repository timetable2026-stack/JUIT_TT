import type { Announcement, Change, Faculty, PublicPayload, Slot } from "@/lib/types";
import { slotBatches } from "@/lib/slotIndex";
import { batchLabel, facultyName, subjectTitle } from "../shared";

export async function postJson(url: string, body: unknown): Promise<any> {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(`Request failed (${r.status})`);
  return r.json();
}

/** Changes of the version currently published (sent once, under its id in recentPublishes). */
export function liveChangesOf(p: PublicPayload): Change[] {
  return p.changes.length ? p.changes : (p.recentPublishes.find((r) => r.id === p.version?.id)?.changes ?? []);
}
export function initials(name: string) { return name.replace(/^(Dr|Prof|Mr|Ms|Mrs)\.?\s+/i, "").split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase(); }

export function searchAll(data: NonNullable<PublicPayload["data"]>, q: string) {
  const l = q.toLowerCase();
  const out: { kind: "section" | "room" | "faculty" | "course"; id: string; label: string; sub: string }[] = [];
  for (const f of data.faculty) if (`${f.name} ${f.id} ${f.department ?? ""}`.toLowerCase().includes(l)) out.push({ kind: "faculty", id: f.id, label: f.name, sub: [f.id !== f.name ? f.id : "", f.department, f.designation].filter(Boolean).join(" · ") });
  const rooms = new Set<string>(), sections = new Map<string, string>(), codes = new Map<string, Slot>();
  for (const s of data.slots) {
    if (s.room.toLowerCase().includes(l)) rooms.add(s.room);
    for (const b of slotBatches(s.batch)) if (b.toLowerCase().includes(l)) sections.set(b, s.semester);
    if (s.subjectCode.toLowerCase().includes(l) || s.subjectName.toLowerCase().includes(l)) codes.set(s.subjectCode, s);
  }
  for (const [b, sem] of [...sections].sort()) out.push({ kind: "section", id: b, label: `Section ${b}`, sub: sem });
  for (const r of [...rooms].sort()) out.push({ kind: "room", id: r, label: r, sub: `${data.slots.filter((s) => s.room === r).length} periods/week` });
  for (const s of codes.values()) { const who = [...new Set(data.slots.filter((x) => x.subjectCode === s.subjectCode).flatMap((x) => x.facultyIds))]; out.push({ kind: "course", id: s.subjectCode, label: `${s.subjectCode}${subjectTitle(s.subjectCode, s.subjectName) ? " " + s.subjectName : ""}`, sub: `${s.semester} · ${who.length} faculty: ${who.slice(0, 4).map((id) => facultyName(data, id)).join(", ")}${who.length > 4 ? "…" : ""}` }); }
  return out.slice(0, 12);
}

export function minutesUntil(hhmm: string, now: string) {
  const [h1, m1] = hhmm.split(":").map(Number), [h2, m2] = now.split(":").map(Number);
  return h1 * 60 + m1 - (h2 * 60 + m2);
}

export function groupSubjects(slots: Slot[]) {
  const m = new Map<string, { k: string; code: string; name: string; cls: string; type: string; n: number }>();
  for (const s of slots) { const k = `${s.subjectCode}|${s.semester}|${s.section}|${s.type}|${s.batch ?? ""}`; const g = m.get(k) ?? { k, code: s.subjectCode, name: s.subjectName, cls: `${s.semester}${s.section ? " " + s.section : ""}${s.batch ? " · " + batchLabel(s.batch) : ""}`, type: s.type, n: 0 }; g.n++; m.set(k, g); }
  return [...m.values()].sort((a, b) => a.cls.localeCompare(b.cls) || a.code.localeCompare(b.code));
}

export function audienceIncludes(a: Announcement, me: Faculty | null, payload: PublicPayload) {
  if (a.audience.kind === "all") return true;
  if (!me) return false;
  if (a.audience.kind === "faculty") return a.audience.ids.includes(me.id);
  const sem = a.audience.semester;
  return payload.data?.slots.some((s) => s.semester === sem && s.facultyIds.includes(me.id)) ?? false;
}

export function groupByCode(slots: Slot[]) {
  const m = new Map<string, { k: string; code: string; name: string; type: string; fac: string[]; n: number }>();
  for (const s of slots) { const k = `${s.subjectCode}|${s.type}`; const g = m.get(k) ?? { k, code: s.subjectCode, name: s.subjectName, type: s.type, fac: [], n: 0 }; g.n++; for (const f of s.facultyIds) if (!g.fac.includes(f)) g.fac.push(f); m.set(k, g); }
  return [...m.values()].sort((a, b) => a.code.localeCompare(b.code));
}
