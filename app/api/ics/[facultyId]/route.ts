// Public: calendar subscription for one faculty member (Google Calendar / Outlook).
import { icsForFaculty } from "@/lib/format";
import { spaceOf } from "@/lib/space";
import { safeFileName } from "@/lib/http";
import { safeDecode } from "@/lib/text";
import { getLive } from "@/lib/live";

export const dynamic = "force-dynamic";

export async function GET(req: Request, ctx: { params: Promise<{ facultyId: string }> }) {
  const { facultyId } = await ctx.params;
  const live = await getLive(spaceOf(req));
  if (!live) return new Response("No timetable published", { status: 404 });
  const f = live.data.faculty.find((x) => x.id === safeDecode(facultyId));
  if (!f) return new Response("Unknown faculty id", { status: 404 });
  const ics = icsForFaculty(live.data, f.id, `Timetable — ${f.name}`, live.id);
  return new Response(ics, { headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": `inline; filename="timetable-${safeFileName(f.id)}.ics"`, "Cache-Control": "no-store" } });
}
