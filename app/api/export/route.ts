// Public: download a faculty member's, section's or room's week — or every one of
// them stacked — in the TTC's "Faculty Timetable" layout.
// e.g. /api/export?kind=faculty&id=AKA   /api/export?kind=section&id=26BT27   /api/export?kind=room&id=all
import { isAdmin } from "@/lib/auth";
import { deptDataset, panelByDept } from "@/lib/dept";
import { spaceOf } from "@/lib/space";
import { allRooms, allSections, buildExport, type ExportKind } from "@/lib/exportGrid";
import { getStore } from "@/lib/store";
import { writeXlsx } from "@/lib/xlsxWriter";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const kind = (url.searchParams.get("kind") ?? "faculty") as ExportKind;
  const id = (url.searchParams.get("id") ?? "").trim();
  if (!["faculty", "section", "room"].includes(kind) || !id) return new Response("kind and id are required", { status: 400 });
  const live = await getStore(spaceOf(req)).getPublished();
  if (!live) return new Response("No timetable published", { status: 404 });
  if (id !== "all") {
    const known = kind === "faculty" ? live.data.faculty.some((f) => f.id === id) : kind === "room" ? allRooms(live.data).includes(id) : allSections(live.data).some((s) => s.id === id);
    if (!known) return new Response(`Unknown ${kind}: ${id}`, { status: 404 });
  }
  // One department's faculty (HOD panels): kind=faculty&id=all&dept=CSE.
  const panel = panelByDept(url.searchParams.get("dept") ?? "");
  // The all-faculty workbook of the whole university stays with the TTC; a department's own set is open to that department's page.
  if (kind === "faculty" && id === "all" && !panel && !isAdmin(req)) return new Response("TTC sign-in required for the all-faculty workbook", { status: 401 });
  const JSZip = (await import("jszip")).default;
  const ex = buildExport(panel ? deptDataset(live.data, panel) : live.data, { kind, id }, live.id);
  if (panel && id === "all") ex.fileName = ex.fileName.replace("All_faculty", `${panel.dept}_faculty`);
  const bytes = await writeXlsx(ex.workbook, JSZip);
  return new Response(new Uint8Array(bytes), {
    headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename="${ex.fileName}"`, "Cache-Control": "no-store" },
  });
}
