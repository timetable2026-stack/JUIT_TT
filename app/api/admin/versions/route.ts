// Admin: one version in full, or with ?part=reach only what "Who has seen it" needs.
import { requireAdmin } from "@/lib/auth";
import { withErrors } from "@/lib/http";
import { spaceOf } from "@/lib/space";
import { getStore } from "@/lib/store";

export const dynamic = "force-dynamic";

async function handleGET(req: Request) {
  const denied = requireAdmin(req); if (denied) return denied;
  const params = new URL(req.url).searchParams;
  const id = Number(params.get("id"));
  const v = Number.isInteger(id) && id > 0 ? await getStore(spaceOf(req)).getVersion(id) : null;
  if (!v) return Response.json({ error: "Not found" }, { status: 404 });
  return Response.json(params.get("part") === "reach" ? { id: v.id, changes: v.changes, faculty: v.data.faculty } : v);
}

export const GET = (req: Request) => withErrors(() => handleGET(req));
