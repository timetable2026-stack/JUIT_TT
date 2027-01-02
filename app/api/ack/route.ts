// Public: a faculty member marks one or more publishes as seen ({ facultyId, versionIds } or { versionId }).
import { readBody } from "@/lib/http";
import { getLive } from "@/lib/live";
import { getStore } from "@/lib/store";
import { spaceOf } from "@/lib/space";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const body = await readBody(req);
  const space = spaceOf(req);
  const facultyId = String(body.facultyId ?? "").trim();
  const ids = [...new Set((Array.isArray(body.versionIds) ? body.versionIds : [body.versionId]).map(Number))];
  if (!facultyId || !ids.length || ids.length > 20 || !ids.every((n) => Number.isInteger(n) && n > 0)) return Response.json({ error: "versionIds and facultyId required" }, { status: 400 });
  // Anyone can call this, so only real people and real versions are ever written.
  const live = await getLive(space);
  if (!live || ids.some((n) => n > live.id) || !live.data.faculty.some((f) => f.id === facultyId)) return Response.json({ error: "Unknown faculty id or version" }, { status: 404 });
  const seenAt = new Date().toISOString();
  await getStore(space).addAcks(ids.map((versionId) => ({ versionId, facultyId, seenAt })));
  return Response.json({ ok: true, seenAt });
}
