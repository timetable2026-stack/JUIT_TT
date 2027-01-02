// Admin: republish an earlier version. It becomes a new version with its own diff and alerts.
import { spaceOf } from "@/lib/space";
import { requireAdmin } from "@/lib/auth";
import { readBody, withErrors } from "@/lib/http";
import { refreshPublicPages } from "@/lib/refresh";
import { publishDataset } from "@/lib/publish";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60; // sending many emails takes longer than the default limit

async function handlePOST(req: Request) {
  const denied = requireAdmin(req); if (denied) return denied;
  const body = await readBody(req);
  const target = await getStore(spaceOf(req)).getVersion(Number(body.versionId));
  if (!target || target.status === "draft") return Response.json({ error: "Version not found" }, { status: 404 });
  const result = await publishDataset({ space: spaceOf(req), data: target.data, note: body.note ? String(body.note).slice(0, 500) : `Rolled back to version ${target.id}`, fileName: target.fileName, issues: target.issues, sendEmail: body.sendEmail !== false });
  refreshPublicPages(spaceOf(req));
  return Response.json({ ok: true, versionId: result.version.id, summary: result.version.summary, emails: result.emails });
}

export const POST = (req: Request) => withErrors(() => handlePOST(req));
