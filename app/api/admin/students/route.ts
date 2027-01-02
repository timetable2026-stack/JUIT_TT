// Admin: upload (replace) the student batch workbook.
import { requireAdmin } from "@/lib/auth";
import { workbookToCells } from "@/lib/excel";
import { uploadedWorkbook, withErrors } from "@/lib/http";
import { listBatches, parseStudentsWorkbook } from "@/lib/students";
import { getStore, storeKind } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function handlePOST(req: Request) {
  const denied = requireAdmin(req); if (denied) return denied;
  const file = await uploadedWorkbook(req); if (file instanceof Response) return file;
  const XLSX = await import("xlsx");
  const wb = XLSX.read(Buffer.from(await file.arrayBuffer()), { type: "buffer" });
  const parsed = parseStudentsWorkbook(workbookToCells(XLSX, wb));
  if (!parsed.rows.length) return Response.json({ error: parsed.problems[0] ?? "No students found in the workbook" }, { status: 400 });
  const store = getStore();
  const n = await store.replaceStudents(parsed.rows);
  // Read it back so the admin sees what is actually in the database, not just what was parsed.
  const back = await store.listStudents();
  return Response.json({ ok: true, students: n, saved: back.rows.length, batches: listBatches(parsed.rows).length, sheets: parsed.sheets, problems: parsed.problems, store: storeKind() === "supabase" ? "supabase" : "temporary file (set SUPABASE_SERVICE_ROLE_KEY)" });
}

export const POST = (req: Request) => withErrors(() => handlePOST(req));
