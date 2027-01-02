// Admin: publish a draft (alerts + emails go out here).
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
  const draftId = Number(body.draftId);
  const draft = draftId ? await getStore(spaceOf(req)).getVersion(draftId) : null;
  if (!draft || draft.status !== "draft") return Response.json({ error: "Draft not found (upload the file again)." }, { status: 404 });
  const result = await publishDataset({ space: spaceOf(req), data: draft.data, note: body.note ? String(body.note).slice(0, 500) : undefined, fileName: draft.fileName, issues: draft.issues, existingDraftId: draft.id, sendEmail: body.sendEmail !== false, extraCc: Array.isArray(body.cc) ? body.cc.map(String).slice(0, 50) : [] });
  refreshPublicPages(spaceOf(req));
  return Response.json({ ok: true, versionId: result.version.id, summary: result.version.summary, emails: result.emails });
}

export const POST = (req: Request) => withErrors(() => handlePOST(req));
