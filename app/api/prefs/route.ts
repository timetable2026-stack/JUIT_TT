// Public: a faculty member turns their own reminder and change emails on or off.
// No login — the faculty id comes from their personal link, same as the rest of the portal.
import { readBody } from "@/lib/http";
import { getLive } from "@/lib/live";
import { getStore } from "@/lib/store";
import { spaceOf } from "@/lib/space";
import { refreshPublicPages } from "@/lib/refresh";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const body = await readBody(req);
  const facultyId = String(body.facultyId ?? "").trim();
  if (!facultyId) return Response.json({ error: "facultyId required" }, { status: 400 });
  const live = await getLive(spaceOf(req));
  if (!live?.data.faculty.some((f) => f.id === facultyId)) return Response.json({ error: "Unknown faculty id" }, { status: 404 });
  const patch: Record<string, boolean> = {};
  if (typeof body.dailyReminder === "boolean") patch.dailyReminder = body.dailyReminder;
  if (typeof body.changeEmails === "boolean") patch.changeEmails = body.changeEmails;
  if (!Object.keys(patch).length) return Response.json({ error: "Nothing to change" }, { status: 400 });
  await getStore(spaceOf(req)).setPrefs(facultyId, patch);
  refreshPublicPages(spaceOf(req), { timetableChanged: false });
  return Response.json({ ok: true });
}
