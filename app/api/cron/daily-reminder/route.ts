// Runs every morning from Vercel Cron (see vercel.json), or by hand with the same secret.
// An admin session alone is not enough for GET: otherwise any link an admin clicked could
// send the emails. The admin panel's "send now" uses POST /api/admin/reminders.
import { isCron, requireAdmin } from "@/lib/auth";
import { sendDailyReminders } from "@/lib/runReminders";
import { SPACES } from "@/lib/space";
import { mailboxConfigured, syncMailbox } from "@/lib/mailbox";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function run() {
  // One run covers every space (the original site and e.g. /2026); a space whose
  // tables are not set up yet is reported, not fatal.
  const spaces = [];
  for (const space of SPACES) {
    try {
      const result = await sendDailyReminders(new Date(), space);
      spaces.push({ space: space.id || "default", portal: space.portal || "/", date: result.date, day: result.day, skip: result.skip,
        planned: result.recipients.length, sent: result.sent, failed: result.failed, skippedEmails: result.skipped,
        noClasses: result.noClasses, optedOut: result.optedOut, noEmail: result.noEmail });
    } catch (e: any) {
      spaces.push({ space: space.id || "default", portal: space.portal || "/", error: String(e?.message ?? e) });
    }
  }
  const mail: any[] = [];
  if (mailboxConfigured()) for (const space of SPACES) { try { const r = await syncMailbox(space); mail.push({ space: space.id || "default", added: r.added, scanned: r.scanned, error: r.error }); } catch (e: any) { mail.push({ space: space.id || "default", error: String(e?.message ?? e) }); } }
  const first = spaces[0] as any;
  return Response.json({ ok: true, ...first, spaces, mail });
}

export const GET = (req: Request) => (isCron(req) ? run() : Response.json({ error: "Not authorised" }, { status: 401 }));
export const POST = (req: Request) => (isCron(req) ? null : requireAdmin(req)) ?? run();
