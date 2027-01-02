"use client";
import { useState } from "react";
import { useSpace } from "../shared";
import { type Status, api } from "./api";

export function Setup({ status }: { status: Status }) {
  const { base } = useSpace();
  const c = status.config!;
  const [to, setTo] = useState("timetable2026@juitsolan.in"); const [msg, setMsg] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  const test = async () => { setBusy(true); setMsg(null); try { const r = await api<any>(`${base}/api/admin/test-email`, { method: "POST", body: JSON.stringify({ to }) }); setMsg(r.ok ? `Sent via ${r.transport}. Check the inbox (and spam) of ${to}.` : `Not sent: ${r.error}`); } catch (e: any) { setMsg(e.message); } finally { setBusy(false); } };
  return (
    <div className="card">
      <h2>Setup</h2>
      <div className="notice info" style={{ marginBottom: 12 }}>
        <b>Test email.</b> <span className="small">Sends one message using the current settings.</span>
        <div className="row" style={{ marginTop: 6 }}><input type="text" value={to} onChange={(e) => setTo(e.target.value)} style={{ width: 280 }} placeholder="address" /><button className="btn sm primary" disabled={busy || !c.email} onClick={test}>{busy ? "Sending…" : "Send test"}</button>{!c.email && <span className="muted small">Configure SMTP_USER and SMTP_PASS first.</span>}{msg && <span className="small">{msg}</span>}</div>
      </div>
      <p className="muted small">These are set once in Vercel → Project → Settings → Environment Variables, then redeploy. The website reads them on start.</p>
      <dl className="kv">
        <dt>Portal URL</dt><dd>{c.site.url}</dd>
        <dt>Department</dt><dd>{c.site.department}</dd>
        <dt>Database</dt><dd>{c.store}</dd>
        <dt>Email</dt><dd>{c.email ? `${c.transport === "smtp" ? "Office mailbox (SMTP)" : "Resend"} · from ${c.from}` : `off · will send as ${c.from}`}</dd>
        <dt>Morning run</dt><dd>{c.cron ? "CRON_SECRET set · Vercel Cron at 07:00 IST" : "CRON_SECRET not set"}</dd>
      </dl>
      <div className="table-wrap" style={{ marginTop: 14 }}><table><thead><tr><th>Variable</th><th>What it does</th></tr></thead><tbody>
        <tr><td className="mono">ADMIN_PASSWORD</td><td>The one TTC admin password. Sessions last 12 hours.</td></tr>
        <tr><td className="mono">ADMIN_SECRET</td><td>Any long random string; signs the sign-in cookie.</td></tr>
        <tr><td className="mono">CRON_SECRET</td><td>Any long random string; lets Vercel's scheduler call the 07:00 reminder run. Vercel sets the matching header automatically.</td></tr>
        <tr><td className="mono">SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY</td><td>Database. Run <code>supabase/schema.sql</code> once in the Supabase SQL editor.</td></tr>
        <tr><td className="mono">SMTP_USER / SMTP_PASS</td><td>Send from the office mailbox <b>timetable2026@juitsolan.in</b>. For Google Workspace: turn on 2-step verification, create an App Password at myaccount.google.com/apppasswords, paste it as SMTP_PASS. SMTP_HOST defaults to smtp.gmail.com, port 465. No DNS changes needed.</td></tr>
        <tr><td className="mono">RESEND_API_KEY</td><td>Alternative sender: Resend, after verifying the domain there (SPF/DKIM from IT).</td></tr>
        <tr><td className="mono">EMAIL_FROM / EMAIL_REPLY_TO</td><td>Optional. Default: "JUIT Time Table Committee &lt;timetable2026@juitsolan.in&gt;".</td></tr>
        <tr><td className="mono">NEXT_PUBLIC_SITE_URL</td><td>Used in every email link and the calendar feed, e.g. https://timetable.juitsolan.ac.in</td></tr>
        <tr><td className="mono">NEXT_PUBLIC_DEPARTMENT_NAME / NEXT_PUBLIC_INSTITUTE_NAME</td><td>Shown in the header and emails.</td></tr>
      </tbody></table></div>
    </div>
  );
}
