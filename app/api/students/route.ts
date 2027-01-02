// Public: student lists by batch. GET /api/students → batches with counts;
// GET /api/students?batches=26BT01,26BT02 → Excel workbook of those batches.
import { buildStudentsWorkbook, currentStudents, listBatches } from "@/lib/students";
import { workbookResponse } from "@/lib/http";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const data = await currentStudents(() => getStore().listStudents());
  const param = url.searchParams.get("batches");
  if (!param) return Response.json({ ok: true, updatedAt: data.updatedAt, builtIn: data.builtIn, total: data.rows.length, batches: listBatches(data.rows) }, { headers: { "Cache-Control": "no-store" } });
  const known = new Set(listBatches(data.rows).map((b) => b.batch));
  const batches = [...new Set(param.split(",").map((s) => s.trim()).filter((b) => known.has(b)))];
  if (!batches.length) return new Response("No known batch selected", { status: 400 });
  const ex = buildStudentsWorkbook(data.rows, batches);
  return workbookResponse(ex.workbook, ex.fileName);
}
