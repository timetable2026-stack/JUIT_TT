import { clearSessionCookie, isCrossSite } from "@/lib/auth";
export async function POST(req: Request) {
  if (isCrossSite(req)) return Response.json({ error: "Request refused: it came from another website." }, { status: 403 });
  return Response.json({ ok: true }, { headers: { "Set-Cookie": clearSessionCookie() } });
}
