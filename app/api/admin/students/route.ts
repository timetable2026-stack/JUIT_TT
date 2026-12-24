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
    const store = getStore();
    const n = await store.replaceStudents(parsed.rows);
    // Read it back so the admin sees what is actually in the database, not just what was parsed.
    const back = await store.listStudents();
    return Response.json({ ok: true, students: n, saved: back.rows.length, batches: listBatches(parsed.rows).length, sheets: parsed.sheets, problems: parsed.problems, store: process.env.SUPABASE_SERVICE_ROLE_KEY ? "supabase" : "temporary file (set SUPABASE_SERVICE_ROLE_KEY)" });
  } catch (e: any) {
    const msg = String(e?.message ?? e);
    return Response.json({ error: msg }, { status: 500 });
  }
}
