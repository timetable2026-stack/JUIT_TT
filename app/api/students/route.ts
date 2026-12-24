// Public: student lists by batch. GET /api/students → batches with counts;
// GET /api/students?batches=26BT01,26BT02 → Excel workbook of those batches.
import { buildStudentsWorkbook, listBatches } from "@/lib/students";
import { getStore } from "@/lib/store";
import { writeXlsx } from "@/lib/xlsxWriter";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  let data: { rows: any[]; updatedAt: string | null };
  try { data = await getStore().listStudents(); }
  catch (e: any) { const msg = String(e?.message ?? e); return Response.json({ ok: false, error: /does not exist|schema cache/i.test(msg) ? "Student lists are not set up yet (the TTC runs supabase/schema_students.sql once, then uploads the batch workbook)." : msg, batches: [] }, { status: 200 }); }
  const param = url.searchParams.get("batches");
  if (!param) return Response.json({ ok: true, updatedAt: data.updatedAt, total: data.rows.length, batches: listBatches(data.rows) }, { headers: { "Cache-Control": "public, max-age=120" } });
  const known = new Set(listBatches(data.rows).map((b) => b.batch));
  const batches = [...new Set(param.split(",").map((s) => s.trim()).filter((b) => known.has(b)))];
  if (!batches.length) return new Response("No known batch selected", { status: 400 });
  const JSZip = (await import("jszip")).default;
  const ex = buildStudentsWorkbook(data.rows, batches);
  const bytes = await writeXlsx(ex.workbook, JSZip);
  return new Response(new Uint8Array(bytes), { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename="${ex.fileName}"`, "Cache-Control": "no-store" } });
}
