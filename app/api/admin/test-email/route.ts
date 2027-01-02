// Admin: send one test message to prove the mailbox credentials work.
import { requireAdmin } from "@/lib/auth";
import { sendTestEmail } from "@/lib/email";
import { isEmail, readBody } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60; // sending many emails takes longer than the default limit

export async function POST(req: Request) {
  const denied = requireAdmin(req); if (denied) return denied;
  const body = await readBody(req);
  const to = String(body.to ?? "").trim();
  if (!isEmail(to)) return Response.json({ error: "Enter a valid address" }, { status: 400 });
  try { return Response.json(await sendTestEmail(to)); }
  catch (e: any) { return Response.json({ ok: false, error: String(e?.message ?? e) }, { status: 500 }); }
}
