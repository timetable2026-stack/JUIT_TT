// Department views (e.g. /hodcse): the published timetable narrowed to one department's
// faculty, with its own statistics and one-click Excel downloads.
import type { Dataset } from "./types";

export interface DeptPanel { path: string; dept: string; title: string; match: RegExp }
export const DEPT_PANELS: DeptPanel[] = [
  { path: "hodcse", dept: "CSE", title: "Computer Science & Engineering", match: /^(CSE|CS|CSE\s*&\s*IT|IT)$/i },
];
export const panelByPath = (p: string) => DEPT_PANELS.find((d) => d.path === p);
export const panelByDept = (d: string) => DEPT_PANELS.find((p) => p.dept.toLowerCase() === d.toLowerCase());

/** The dataset reduced to one department: its faculty, and every class any of them teaches. */
export function deptDataset(data: Dataset, panel: DeptPanel): Dataset {
  const ids = new Set(data.faculty.filter((f) => f.department && panel.match.test(f.department.trim())).map((f) => f.id));
  return { ...data, faculty: data.faculty.filter((f) => ids.has(f.id)), slots: data.slots.filter((s) => s.facultyIds.some((id) => ids.has(id))) };
}
