// Admin: upload the master Excel. Accepts either the portal's row format or the
// department's own day x period grid workbook, which is detected and converted
// automatically so the TTC can upload the file it already maintains.
import { requireAdmin } from "@/lib/auth";
import { uploadedWorkbook, withErrors } from "@/lib/http";
import { spaceOf } from "@/lib/space";
import { changesByFaculty, diffDatasets, slimForStorage, summarize } from "@/lib/diff";
import { parseSheets, workbookToCells, workbookToSheets, type RawRow } from "@/lib/excel";
import { gridToSheets, guessTerm, looksLikeGrid, mergeFacultyDetails } from "@/lib/grid";
import { getLive } from "@/lib/live";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function handlePOST(req: Request) {
  const denied = requireAdmin(req); if (denied) return denied;
  const file = await uploadedWorkbook(req); if (file instanceof Response) return file;

  const XLSX = await import("xlsx");
  let wb: any;
  try {
    wb = XLSX.read(Buffer.from(await file.arrayBuffer()), { type: "buffer", cellDates: true });
  } catch (e: any) {
    return Response.json({ error: `That file could not be opened as a spreadsheet (${e?.message ?? e}). Save it from Excel as .xlsx and try again.` }, { status: 400 });
  }

  const store = getStore(spaceOf(req));
  const live = await getLive(spaceOf(req));

  // Which layout is this? Row format has a sheet literally named "Timetable".
  const cells = workbookToCells(XLSX, wb);
  const hasRowSheet = wb.SheetNames.some((n: string) => n.trim().toLowerCase() === "timetable");
  const gridSheets = cells.filter(looksLikeGrid);
  let sheets: Partial<Record<string, RawRow[]>>;
  let conversion: { used: boolean; groups: string[]; report: { sheet: string; day: string; classes: number }[]; notes: string[]; carriedFaculty: number } | null = null;

  if (!hasRowSheet && gridSheets.length > 0) {
    const term = live?.data.semesters[0]
      ? { start: live.data.semesters[0].startDate, end: live.data.semesters[0].endDate, year: live.data.semesters[0].academicYear, exams: live.data.semesters[0].examWindow }
      : guessTerm();
    const g = gridToSheets(cells, term);
    // Keep the names and emails the office has already filled in.
    const merged = mergeFacultyDetails(g.sheets.Faculty ?? [], live?.data.faculty ?? []);
    g.sheets.Faculty = merged.rows;
    sheets = g.sheets;
    conversion = { used: true, groups: g.groups, report: g.report, notes: g.notes.slice(0, 40), carriedFaculty: merged.carried };
  } else {
    sheets = workbookToSheets(XLSX, wb);
    if (!sheets.Timetable) {
      return Response.json({
        error: `This workbook has no "Timetable" sheet and no day-by-period grid that could be read. Sheets found: ${wb.SheetNames.join(", ")}. Download the blank template to see the expected layout.`,
      }, { status: 400 });
    }
  }

  const parsed = parseSheets(sheets);
  const changes = parsed.ok ? diffDatasets(live?.data ?? null, parsed.data) : [];

  let draftId: number | null = null;
  if (parsed.ok) {
    const draft = await store.createVersion({
      status: "draft", createdAt: new Date().toISOString(), fileName: file.name,
      data: parsed.data, changes: slimForStorage(changes), issues: parsed.issues, summary: summarize(parsed.data, changes),
    });
    draftId = draft.id;
  }
  const byFaculty = Object.fromEntries([...changesByFaculty(changes)].map(([fid, cs]) => [fid, cs.map((c) => c.id)]));
  return Response.json({
    ok: parsed.ok, draftId, fileName: file.name, issues: parsed.issues, changes, byFaculty,
    summary: parsed.ok ? summarize(parsed.data, changes) : null,
    isFirstPublish: !live, conversion,
    data: parsed.ok ? parsed.data : null,
  });
}

export const POST = (req: Request) => withErrors(() => handlePOST(req));
