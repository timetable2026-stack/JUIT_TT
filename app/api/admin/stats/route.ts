// Admin: load and utilisation statistics of the published timetable; ?format=xlsx downloads them.
import { requireAdmin } from "@/lib/auth";
import { spaceOf } from "@/lib/space";
import { computeStats, statsToSheets } from "@/lib/stats";
import { STYLES } from "@/lib/exportGrid";
import { withErrors, workbookResponse } from "@/lib/http";
import { getLive } from "@/lib/live";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function handleGET(req: Request) {
  const denied = requireAdmin(req); if (denied) return denied;
  const live = await getLive(spaceOf(req));
  if (!live) return Response.json({ error: "Nothing published yet" }, { status: 404 });
  const stats = computeStats(live.data, live.id, live.publishedAt);
  if (new URL(req.url).searchParams.get("format") !== "xlsx") return Response.json(stats, { headers: { "Cache-Control": "private, max-age=60" } });
  const sheets = statsToSheets(stats).map((s) => ({
    name: s.name, cols: s.rows[0]?.map((_, i) => (i === 0 ? 34 : 14)) ?? [], freeze: "A2",
    rows: s.rows.map((r, ri) => ({ cells: r.map((v) => ({ v, s: ri === 0 ? 1 : 0 })) })),
  }));
  return workbookResponse({ styles: STYLES, sheets }, `Timetable_Statistics_v${live.id}.xlsx`);
}

export const GET = (req: Request) => withErrors(() => handleGET(req));
