// Reads the TTC mailbox (the same office account that sends the alerts) over IMAP and
// keeps every message as it is: incoming mail becomes a "request" the TTC ticks off
// once the timetable reflects it; sent mail is kept so replies show in the thread.
// Uses the SMTP credentials unless IMAP_* are set. Nothing is deleted or moved in the mailbox.
import { DEFAULT_SPACE, type Space } from "./space";
import { getLive } from "./live";
import { getStore } from "./store";
import { DAYS, type Dataset, type Faculty, type MailRequest } from "./types";

export function mailboxConfig() {
  const user = process.env.IMAP_USER || process.env.SMTP_USER;
  const pass = process.env.IMAP_PASS || process.env.SMTP_PASS;
  return { host: process.env.IMAP_HOST || "imap.gmail.com", port: Number(process.env.IMAP_PORT || 993), user, pass, configured: Boolean(user && pass) };
}
export function mailboxConfigured() { return mailboxConfig().configured; }

const MAX_PER_SYNC = 120;      // keep one run well inside the function time limit
const FIRST_SYNC_DAYS = 90;    // how far back the very first sync looks
const BODY_LIMIT = 12000;

/** Cut quoted earlier messages and signatures off a reply, keeping the writer's own words as they are. */
export function ownWords(text: string): string {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const out: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i].trimEnd();
    const quotedHeader = /^(\*?From:\*?)\s.+$/.test(l) && /^(\*?(Sent|To|Date):)/.test((lines[i + 1] ?? "").trim());
    if (/^On .{6,200}wrote:\s*$/.test(l) || /^-{2,}\s*(Original|Forwarded) Message\s*-{2,}$/i.test(l) || /^_{10,}$/.test(l) || (quotedHeader && out.length > 0)) break;
    if (l === "-- ") break;
    if (l.startsWith(">")) continue;
    out.push(l);
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim().slice(0, BODY_LIMIT);
}

/** What a request talks about: faculty codes, course codes, rooms and days found in the text. */
export function tagsFor(text: string, data: Dataset | null): string[] {
  const tags = new Set<string>();
  const hay = ` ${text} `;
  if (data) {
    for (const f of data.faculty) if (f.id.length >= 2 && new RegExp(`(^|[^A-Za-z0-9])${escapeRe(f.id)}(?=$|[^A-Za-z0-9])`).test(hay)) tags.add(f.id);
    for (const r of new Set(data.slots.map((s) => s.room))) if (r && r !== "TBA" && new RegExp(`(^|[^A-Za-z0-9])${escapeRe(r)}(?=$|[^A-Za-z0-9])`, "i").test(hay)) tags.add(r);
    for (const c of new Set(data.slots.map((s) => s.subjectCode))) if (c && hay.toUpperCase().includes(c.toUpperCase())) tags.add(c);
  }
  for (const m of text.matchAll(/\b\d{2}[A-Z]\d{1,2}[A-Z]{2}\d{3}\b/g)) tags.add(m[0]);
  const dayNames: Record<string, string> = { monday: "Mon", tuesday: "Tue", wednesday: "Wed", thursday: "Thu", friday: "Fri", saturday: "Sat" };
  for (const [long, short] of Object.entries(dayNames)) if (new RegExp(`\\b${long}\\b|\\b${short}\\b`, "i").test(text) && (DAYS as readonly string[]).includes(short)) tags.add(short);
  return [...tags].slice(0, 12);
}
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function facultyFor(email: string, name: string, faculty: Faculty[]): string | undefined {
  const e = email.toLowerCase();
  const byMail = faculty.find((f) => f.email && f.email.toLowerCase() === e);
  if (byMail) return byMail.id;
  const n = name.trim().toLowerCase();
  if (n.length > 4) { const byName = faculty.find((f) => f.name && f.name.toLowerCase() === n); if (byName) return byName.id; }
  return undefined;
}

const isAutomated = (from: string, subject: string) => /mailer-daemon|postmaster|no-?reply|donotreply/i.test(from) || /^(automatic reply|auto(matic)?[- ]reply|out of office|delivery status notification|undeliverable)/i.test(subject);

export interface SyncResult { added: number; scanned: number; inboxUid: number; sentUid: number; at: string; error?: string }

/** Pull new mail since the last sync into the requests table. Safe to call often; each message is stored once. */
export async function syncMailbox(space: Space = DEFAULT_SPACE): Promise<SyncResult> {
  const cfg = mailboxConfig();
  const store = getStore(space);
  const settings = await store.getSettings();
  const cursor = settings.mailSync ?? { inboxUid: 0, sentUid: 0 };
  const at = new Date().toISOString();
  if (!cfg.configured) return { added: 0, scanned: 0, ...cursor, at, error: "Mailbox not configured (set SMTP_USER + SMTP_PASS, or IMAP_USER + IMAP_PASS)." };

  const imap: any = await import("imapflow");
  const mp: any = await import("mailparser");
  const simpleParser = mp.simpleParser ?? mp.default?.simpleParser;
  const ImapFlow = imap.ImapFlow ?? imap.default?.ImapFlow;
  const client: any = new ImapFlow({ host: cfg.host, port: cfg.port, secure: true, auth: { user: cfg.user!, pass: cfg.pass! }, logger: false });
  const live = (await getLive(space))?.data ?? null;
  const faculty = live?.faculty ?? [];
  const self = cfg.user!.toLowerCase();
  const rows: Omit<MailRequest, "id">[] = [];
  let scanned = 0;
  const next = { inboxUid: cursor.inboxUid, sentUid: cursor.sentUid };

  const readBox = async (path: string, mailbox: "INBOX" | "Sent", last: number): Promise<number> => {
    const lock = await client.getMailboxLock(path);
    try {
      const found: any = last > 0
        ? await client.search({ uid: `${last + 1}:*` }, { uid: true })
        : await client.search({ since: new Date(Date.now() - FIRST_SYNC_DAYS * 86400000) }, { uid: true });
      const uids: number[] = (Array.isArray(found) ? found : []).filter((u: number) => u > last).sort((a: number, b: number) => a - b).slice(0, MAX_PER_SYNC);
      let high = last;
      for (const uid of uids) {
        const msg: any = await client.fetchOne(String(uid), { source: true }, { uid: true });
        if (!msg?.source) continue;
        scanned++; high = Math.max(high, uid);
        const p: any = await simpleParser(msg.source);
        const fromAddr = String(p.from?.value?.[0]?.address ?? "").toLowerCase();
        const fromName = String(p.from?.value?.[0]?.name ?? "");
        const subject = String(p.subject ?? "(no subject)");
        const text = String(p.text ?? (p.html ? stripHtml(String(p.html)) : ""));
        const messageId = String(p.messageId || `<${mailbox}-${uid}@local>`);
        const refs: string[] = Array.isArray(p.references) ? p.references : p.references ? [p.references] : [];
        const threadKey = refs[0] || p.inReplyTo || messageId;
        const direction: "in" | "out" = mailbox === "Sent" || fromAddr === self ? "out" : "in";
        if (direction === "in" && isAutomated(fromAddr, subject)) continue;
        if (mailbox === "INBOX" && direction === "out") continue; // our own copies land in INBOX sometimes
        const toEmails = String(p.to?.text ?? "");
        const body = direction === "in" ? ownWords(text) : ownWords(text).slice(0, 4000);
        const other = direction === "in" ? fromAddr : String(p.to?.value?.[0]?.address ?? "").toLowerCase();
        rows.push({ messageId, threadKey, direction, fromEmail: fromAddr, fromName, toEmails, facultyId: facultyFor(other, direction === "in" ? fromName : "", faculty), subject, receivedAt: (p.date instanceof Date && !isNaN(+p.date) ? p.date : new Date()).toISOString(), body, status: direction === "in" ? "pending" : "reply", tags: direction === "in" ? tagsFor(`${subject}\n${body}`, live) : [], mailbox, uid });
      }
      return high;
    } finally { lock.release(); }
  };

  try {
    await client.connect();
    next.inboxUid = await readBox("INBOX", "INBOX", cursor.inboxUid);
    const boxes: any[] = (await client.list()) ?? [];
    const sent = boxes.find((b) => b.specialUse === "\\Sent")?.path ?? boxes.find((b) => /sent/i.test(b.path))?.path;
    if (sent) next.sentUid = await readBox(sent, "Sent", cursor.sentUid);
    await client.logout().catch(() => {});
    const added = await store.addRequests(rows);
    await store.saveSettings({ mailSync: { ...next, at, added } });
    return { added, scanned, ...next, at };
  } catch (e: any) {
    try { await client.logout(); } catch {}
    const error = String(e?.message ?? e);
    await store.saveSettings({ mailSync: { ...cursor, at, error } }).catch(() => {});
    return { added: 0, scanned, ...cursor, at, error };
  }
}

function stripHtml(html: string): string {
  return html.replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/gi, "").replace(/<br\s*\/?>|<\/p>|<\/div>|<\/tr>/gi, "\n").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
}
