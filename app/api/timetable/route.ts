// Public: the published timetable, recent change lists, announcements and acks.
import { getPublicPayloadJson } from "@/lib/publicPayload";
import { spaceOf } from "@/lib/space";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { body, etag } = await getPublicPayloadJson(spaceOf(req));
  // Short shared cache: a publish shows up within a minute, and a department refreshing at 9:00 hits the cache.
  // A browser that already has this exact timetable sends its ETag back and gets an empty 304.
  const headers = { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300", ETag: etag };
  const have = (req.headers.get("if-none-match") ?? "").split(",").map((s) => s.trim().replace(/^W\//, ""));
  if (have.includes(etag.replace(/^W\//, ""))) return new Response(null, { status: 304, headers });
  return new Response(body, { headers: { ...headers, "Content-Type": "application/json" } });
}
