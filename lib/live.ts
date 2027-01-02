// The published timetable, without downloading it from the database on every request.
// A published version never changes under its id, so each request asks only for the
// current id (a few bytes) and reuses the copy already in memory when it matches.
// Nothing needs invalidating: a new publish has a new id.
import { DEFAULT_SPACE, type Space } from "./space";
import { getStore } from "./store";
import type { Version } from "./types";

const held = new Map<string, { id: number; row: Promise<Version | null> }>();

export async function getLive(space: Space = DEFAULT_SPACE): Promise<Version | null> {
  const store = getStore(space);
  const id = await store.getPublishedId();
  if (id === null) { held.delete(space.id); return null; }
  const have = held.get(space.id);
  if (have?.id === id) return have.row;
  const entry = { id, row: store.getVersion(id) }; // the promise is shared, so a burst of visitors causes one download
  held.set(space.id, entry);
  entry.row.catch(() => { if (held.get(space.id) === entry) held.delete(space.id); });
  return entry.row;
}
