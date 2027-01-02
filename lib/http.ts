// Small helpers shared by every API route: error wrapping, downloads, input checks.
import type { Workbook } from "./xlsxWriter";

const EMAIL_RE = /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/;
export const isEmail = (s: string): boolean => s.length <= 254 && EMAIL_RE.test(s);

/** The JSON body of a request, or {} when it is missing, malformed or not an object. */
export async function readBody(req: Request): Promise<Record<string, any>> {
  const body = await req.json().catch(() => null);
  return body && typeof body === "object" && !Array.isArray(body) ? body : {};
}

/** Turn any unexpected failure in an admin route into a readable message instead of a bare 500. */
export async function withErrors(fn: () => Promise<Response>, schemaFile = "schema.sql"): Promise<Response> {
  try { return await fn(); }
  catch (e: any) {
    const msg = String(e?.message ?? e);
    const hint = /EROFS|read-only|ENOENT|EACCES/i.test(msg)
      ? " The server could not write its data file. Connect the database (SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in Vercel → Settings → Environment Variables) and redeploy."
      : isMissingTable(msg)
      ? ` The database tables are missing: run supabase/${schemaFile} in the Supabase SQL editor.`
      : "";
    console.error(msg);
    return Response.json({ error: `Something went wrong: ${msg}.${hint}` }, { status: 500 });
  }
}
export const isMissingTable = (msg: string): boolean => /relation .*does not exist|schema cache/i.test(msg);

const XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
export const safeFileName = (s: string): string => s.replace(/[^A-Za-z0-9._-]+/g, "_").slice(0, 120);

export function xlsxResponse(bytes: Uint8Array, fileName: string): Response {
  return new Response(new Uint8Array(bytes), { headers: { "Content-Type": XLSX_TYPE, "Content-Disposition": `attachment; filename="${safeFileName(fileName)}"`, "Cache-Control": "private, no-store" } });
}
export async function workbookResponse(workbook: Workbook, fileName: string): Promise<Response> {
  const [{ writeXlsx }, { default: JSZip }] = await Promise.all([import("./xlsxWriter"), import("jszip")]);
  return xlsxResponse(await writeXlsx(workbook, JSZip), fileName);
}

/** The uploaded spreadsheet from a multipart form, or the error response to send back. */
export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;
export async function uploadedWorkbook(req: Request): Promise<File | Response> {
  const bad = (error: string) => Response.json({ error }, { status: 400 });
  if (Number(req.headers.get("content-length") ?? 0) > MAX_UPLOAD_BYTES + 4096) return bad("That file is larger than 15 MB. Save it as .xlsx and try again.");
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return bad("Attach the Excel file as 'file'.");
  if (file.size > MAX_UPLOAD_BYTES) return bad("That file is larger than 15 MB. Save it as .xlsx and try again.");
  return file;
}
