// Admin: requests read from the TTC mailbox. GET lists them (syncing first when the
// last sync is older than a few minutes; ?count=1 returns only the number waiting); POST syncs on demand or changes a request's status.
import { requireAdmin } from "@/lib/auth";
import { readBody, withErrors } from "@/lib/http";
import { getLive } from "@/lib/live";
import { mailboxConfig, syncMailbox } from "@/lib/mailbox";
import { spaceOf } from "@/lib/space";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const STALE_MS = 5 * 60 * 1000;

async function handleGET(req: Request) {
  const denied = requireAdmin(req); if (denied) return denied;
  const space = spaceOf(req);
  const store = getStore(space);
  const url = new URL(req.url);
  if (url.searchParams.get("count")) return Response.json({ pending: await store.countPendingRequests() });
  const cfg = mailboxConfig();
  let sync = (await store.getSettings()).mailSync ?? null;
  if (cfg.configured && url.searchParams.get("sync") !== "0" && (!sync?.at || Date.now() - Date.parse(sync.at) > STALE_MS)) {
    const r = await syncMailbox(space);
    sync = { inboxUid: r.inboxUid, sentUid: r.sentUid, at: r.at, error: r.error, added: r.added };
  }
  const [requests, live] = await Promise.all([store.listRequests(600), getLive(space)]);
  return Response.json({ ok: true, configured: cfg.configured, account: cfg.user ?? null, sync, requests, liveVersionId: live?.id ?? null, faculty: live?.data.faculty.map((f) => ({ id: f.id, name: f.name, email: f.email })) ?? [] });
}

async function handlePOST(req: Request) {
  const denied = requireAdmin(req); if (denied) return denied;
  const space = spaceOf(req);
  const store = getStore(space);
  const body = await readBody(req);
  if (body.action === "sync") { const r = await syncMailbox(space); return Response.json({ ok: !r.error, ...r }); }
  if (body.action === "status") {
    const id = Number(body.id); const status = String(body.status);
    if (!id || !["pending", "done", "dismissed"].includes(status)) return Response.json({ error: "Bad request" }, { status: 400 });
    const live = await getLive(space);
    const done = status !== "pending";
    await store.updateRequest(id, { status: status as any, doneAt: done ? new Date().toISOString() : null, doneNote: done ? String(body.note ?? "").slice(0, 500) : null, doneVersionId: done ? live?.id ?? null : null });
    return Response.json({ ok: true });
  }
  if (body.action === "assign") {
    const id = Number(body.id); if (!id) return Response.json({ error: "Bad request" }, { status: 400 });
    await store.updateRequest(id, { facultyId: body.facultyId ? String(body.facultyId) : null });
    return Response.json({ ok: true });
  }
  return Response.json({ error: "Unknown action" }, { status: 400 });
}

export const GET = (req: Request) => withErrors(() => handleGET(req), "schema_requests.sql");
export const POST = (req: Request) => withErrors(() => handlePOST(req), "schema_requests.sql");
