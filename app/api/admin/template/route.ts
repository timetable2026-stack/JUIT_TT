// Download the blank template (open to anyone: it holds no data), or, signed in, the current
// published timetable with its Faculty sheet in the same layout (for editing and re-upload).
import { requireAdmin } from "@/lib/auth";
import { templateSheets } from "@/lib/excel";
import { spaceOf } from "@/lib/space";
import { xlsxResponse } from "@/lib/http";
import { getLive } from "@/lib/live";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const XLSX = await import("xlsx");
  const which = new URL(req.url).searchParams.get("which") ?? "template";
  const wb = XLSX.utils.book_new();
  let name = "Timetable_Template.xlsx";
  if (which === "current") {
    const denied = requireAdmin(req); if (denied) return denied;
    const live = await getLive(spaceOf(req));
    if (!live) return new Response("Nothing published yet", { status: 404 });
    const d = live.data;
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["Semester", "Section", "Day", "Period", "Start", "End", "Subject code", "Subject name", "Type", "Faculty ID", "Room", "Batch", "Notes"], ...d.slots.map((s) => [s.semester, s.section, s.day, s.period, s.start ?? "", s.end ?? "", s.subjectCode, s.subjectName, s.type, s.facultyIds.join(";"), s.room, s.batch ?? "", s.notes ?? ""])]), "Timetable");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["Faculty ID", "Full name", "Email", "Department", "Designation", "Phone", "Role"], ...d.faculty.map((f) => [f.id, f.name, f.email, f.department ?? "", f.designation ?? "", f.phone ?? "", f.role])]), "Faculty");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["Period", "Start", "End", "Break", "Label"], ...d.periods.map((p) => [p.number, p.start, p.end, p.isBreak ? "Yes" : "", p.label ?? ""])]), "Periods");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["Semester", "Start date", "End date", "Academic year", "Exam window"], ...d.semesters.map((s) => [s.name, s.startDate, s.endDate, s.academicYear ?? "", s.examWindow ?? ""])]), "Semesters");
    name = `Timetable_v${live.id}.xlsx`;
  } else {
    for (const [sheet, rows] of Object.entries(templateSheets())) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), sheet);
  }
  const buf: Buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
  return xlsxResponse(buf, name);
}
