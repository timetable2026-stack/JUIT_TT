// Called after anything the public can see has changed: rebuild the cached pages at once.
import { revalidatePath } from "next/cache";
import { invalidatePublicPayload } from "./publicPayload";
import type { Space } from "./space";

export function refreshPublicPages(space: Space, { timetableChanged = true } = {}): void {
  invalidatePublicPayload(space);
  revalidatePath(space.portal || "/");
  if (space.id || !timetableChanged) return; // the pages below show the original site's timetable only
  revalidatePath("/hodcse");
  revalidatePath("/sitemap.xml");
  for (const kind of ["faculty", "section", "room", "course"]) revalidatePath(`/${kind}/[id]`, "page");
}
