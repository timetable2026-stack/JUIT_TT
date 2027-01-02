// The public timetable payload, built once here and used by both the API route
// and the server-rendered home page (so the first paint needs no client fetch).
import { createHash } from "node:crypto";
import { getLive } from "./live";
import { siteConfig } from "./site";
import { DEFAULT_SPACE, siteUrlFor, type Space } from "./space";
import { getStore } from "./store";
import type { Change, PublicPayload, Slot } from "./types";

/** The portal only needs each change's text, audience and the slot keys it touches — not two full Slot objects. */
function slim(c: Change): Change {
  return { id: c.id, type: c.type, text: c.text, affectedFacultyIds: c.affectedFacultyIds, before: c.before ? ({ key: c.before.key } as Slot) : undefined, after: c.after ? ({ key: c.after.key } as Slot) : undefined };
}

interface Json { body: string; etag: string }
const memos = new Map<string, { at: number; json: Promise<Json> }>();
const MEMO_MS = 15_000; // per-instance; the CDN cache in front is the main one

/** Always built fresh: the pages that use it are cached by Next.js, and must not be rebuilt from an older copy. */
export async function getPublicPayload(space: Space = DEFAULT_SPACE): Promise<PublicPayload> {
  const store = getStore(space);
  const [live, recent, prefs, settings, allAnnouncements] = await Promise.all([
    getLive(space), store.listRecentPublishes(8), store.listPrefs(), store.getSettings(), store.listAnnouncements(),
  ]);
  const acks = recent.length ? await store.listAcks(recent.map((v) => v.id)) : [];
  const now = Date.now();
  return {
    version: live ? { id: live.id, publishedAt: live.publishedAt!, note: live.note } : null,
    data: live?.data ?? null,
    changes: [], // the live version's changes are in recentPublishes under its id; the portal reads them from there
    recentPublishes: recent.map((v) => ({ id: v.id, publishedAt: v.publishedAt!, note: v.note, changes: v.changes.slice(0, 600).map(slim) })),
    announcements: allAnnouncements.filter((a) => !a.expiresAt || Date.parse(a.expiresAt) > now).slice(0, 30),
    acks, prefs,
    // Only what the portal shows. The office's copy list and mailbox state stay on the server.
    settings: { reminderEnabled: settings.reminderEnabled, reminderHour: settings.reminderHour },
    site: { ...siteConfig(), url: siteUrlFor(space) },
  };
}

/** The payload as JSON text with a fingerprint, so a browser that already has it downloads nothing. */
export function getPublicPayloadJson(space: Space = DEFAULT_SPACE): Promise<Json> {
  const memo = memos.get(space.id);
  if (memo && Date.now() - memo.at < MEMO_MS) return memo.json;
  const json = getPublicPayload(space).then((p) => {
    const body = JSON.stringify(p);
    return { body, etag: `W/"${createHash("sha1").update(body).digest("base64url")}"` };
  });
  const entry = { at: Date.now(), json };
  memos.set(space.id, entry);
  json.catch(() => { if (memos.get(space.id) === entry) memos.delete(space.id); });
  return json;
}

/** Forget the cached payload (called after a publish, announcement or preference change). */
export function invalidatePublicPayload(space: Space) { memos.delete(space.id); }
