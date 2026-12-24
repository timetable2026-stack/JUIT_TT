// Public: statistics of one department (the full-university statistics stay in the admin API).
import { computeStats } from "@/lib/stats";
import { deptDataset, panelByDept } from "@/lib/dept";
import { spaceOf } from "@/lib/space";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const panel = panelByDept(new URL(req.url).searchParams.get("dept") ?? "");
  if (!panel) return Response.json({ error: "Unknown department" }, { status: 400 });
  const live = await getStore(spaceOf(req)).getPublished();
  if (!live) return Response.json({ error: "No timetable published" }, { status: 404 });
  return Response.json(computeStats(deptDataset(live.data, panel), live.id, live.publishedAt), { headers: { "Cache-Control": "public, max-age=60, s-maxage=60" } });
}
