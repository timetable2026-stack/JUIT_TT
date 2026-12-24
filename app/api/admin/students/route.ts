// Admin: upload (replace) the student batch workbook.
import { requireAdmin } from "@/lib/auth";
import { workbookToCells } from "@/lib/excel";
import { listBatches, parseStudentsWorkbook } from "@/lib/students";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req: Request) {
  const denied = requireAdmin(req); if (denied) return denied;
  try {
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return Response.json({ error: "Attach the student workbook (.xlsx)" }, { status: 400 });
    const XLSX = await import("xlsx");
    const wb = XLSX.read(Buffer.from(await file.arrayBuffer()), { type: "buffer" });
    const parsed = parseStudentsWorkbook(workbookToCells(XLSX, wb));
    if (!parsed.rows.length) return Response.json({ error: parsed.problems[0] ?? "No students found in the workbook" }, { status: 400 });
    const n = await getStore().replaceStudents(parsed.rows);
    return Response.json({ ok: true, students: n, batches: listBatches(parsed.rows).length, sheets: parsed.sheets, problems: parsed.problems });
  } catch (e: any) {
    const msg = String(e?.message ?? e);
    const hint = /does not exist|schema cache/i.test(msg) ? " The students table is missing: run supabase/schema_students.sql once in the Supabase SQL editor." : "";
    return Response.json({ error: `${msg}.${hint}` }, { status: 500 });
  }
}
