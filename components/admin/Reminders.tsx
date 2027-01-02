"use client";
import { useEffect, useState } from "react";
import type { Settings } from "@/lib/types";
import { SearchSelect } from "../SearchSelect";
import { useSpace } from "../shared";
import { type LiveVersion, type Status, api } from "./api";

interface Plan { date: string; day: string; label: string; skip: string | null; counts: { willEmail: number; noClasses: number; optedOut: number; noEmail: number }; recipients: { id: string; name: string; email: string; classes: number; subject: string }[]; preview: { id: string; name: string; subject: string; html: string } | null }

export function Reminders({ status, live, onDone }: { status: Status; live: LiveVersion | null; onDone: () => void }) {
  const { base } = useSpace();
  const s = status.settings!;
  const [plan, setPlan] = useState<Plan | null>(null);
  const [previewFor, setPreviewFor] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [holiday, setHoliday] = useState("");
  const load = (pf?: string | null) => api<Plan>(`${base}/api/admin/reminders${pf ? `?preview=${pf}` : ""}`).then(setPlan).catch((e) => setMsg(e.message));
  useEffect(() => { load(previewFor); }, [previewFor]);
  const saveSettings = async (patch: Partial<Settings>) => { setBusy(true); try { await api(`${base}/api/admin/reminders`, { method: "POST", body: JSON.stringify({ action: "settings", ...patch }) }); onDone(); load(previewFor); } catch (e: any) { setMsg(e.message); } finally { setBusy(false); } };
  const sendNow = async () => { setBusy(true); setMsg(null); try { const r = await api<any>(`${base}/api/admin/reminders`, { method: "POST", body: JSON.stringify({ action: "send" }) }); setMsg(r.skip ? `Not sent: ${r.skip}` : `Sent ${r.sent}, skipped ${r.skipped}, failed ${r.failed} of ${r.planned}.`); onDone(); } catch (e: any) { setMsg(e.message); } finally { setBusy(false); } };
  const hours = Array.from({ length: 24 }, (_, h) => h);

  return (
    <>
      <div className="card">
        <div className="row between">
          <div><h2>Daily reminders</h2><p className="muted small" style={{ margin: "4px 0 0" }}>Every teaching morning each faculty member gets one email listing that day's classes. Nobody is emailed on a day they have no classes. Faculty can switch theirs off from the portal.</p></div>
          <label className="toggle-row" style={{ border: 0, padding: 0 }}><span><b>{s.reminderEnabled ? "On" : "Paused"}</b></span><input type="checkbox" className="toggle" checked={s.reminderEnabled} disabled={busy} onChange={(e) => saveSettings({ reminderEnabled: e.target.checked })} /></label>
        </div>
        {!status.config?.cron && <div className="notice warn small" style={{ marginTop: 10 }}>The automatic morning run needs <code>CRON_SECRET</code> set in Vercel (see Setup). Until then use “Send now” below.</div>}
        {!status.config?.email && <div className="notice warn small" style={{ marginTop: 10 }}>Email is not configured, so reminders are planned and logged but not delivered.</div>}
      </div>

      <div className="card">
        <h3>Today — {plan?.label ?? "…"}</h3>
        {plan?.skip && <div className="notice info small">No reminders today: {plan.skip}</div>}
        {plan && !plan.skip && (
          <>
            <div className="grid stats">
              <div className="stat"><div className="n">{plan.counts.willEmail}</div><div className="l">will be emailed</div></div>
              <div className="stat"><div className="n">{plan.counts.noClasses}</div><div className="l">no classes today</div></div>
              <div className="stat"><div className="n">{plan.counts.noEmail}</div><div className="l">have classes, no email</div></div>
              <div className="stat"><div className="n">{plan.counts.optedOut}</div><div className="l">switched off</div></div>
            </div>
            <div className="row" style={{ margin: "12px 0" }}>
              <button className="btn primary" disabled={busy || plan.counts.willEmail === 0} onClick={sendNow} title={plan.counts.willEmail === 0 ? "Nobody with classes today has an email address on file" : ""}>{busy ? "Sending…" : `Send today's ${plan.counts.willEmail} reminder${plan.counts.willEmail === 1 ? "" : "s"} now`}</button>
              <SearchSelect id="reminder-preview" value={previewFor ?? plan.preview?.id ?? ""} onChange={setPreviewFor} width={280} placeholder="Search a faculty member…" ariaLabel="Preview recipient"
                options={plan.recipients.map((r) => ({ value: r.id, label: r.name, sub: `${r.id} · ${r.classes} class${r.classes === 1 ? "" : "es"}` }))} />
              {msg && <span className="small">{msg}</span>}
            </div>
            {plan.preview && <div className="email-preview"><div className="subject"><b>To:</b> {plan.recipients.find((r) => r.id === plan.preview!.id)?.email || "(no email)"} · <b>Subject:</b> {plan.preview.subject}</div><iframe title="Reminder preview" srcDoc={plan.preview.html} sandbox="" /></div>}
          </>
        )}
        {!plan && !msg && <p className="muted small">Working out today's recipients…</p>}
        {msg && !plan && <div className="notice bad small">{msg}</div>}
      </div>

      <div className="card">
        <h3>Schedule</h3>
        <div className="grid two">
          <div>
            <label className="field" htmlFor="reminder-hour">Send at (IST)</label>
            <select id="reminder-hour" value={s.reminderHour} disabled={busy} onChange={(e) => saveSettings({ reminderHour: Number(e.target.value) })} style={{ width: "auto" }}>{hours.map((h) => <option key={h} value={h}>{String(h).padStart(2, "0")}:00</option>)}</select>
            <p className="muted small">The Vercel schedule in <code>vercel.json</code> fires at 07:00 IST; change both to move it.</p>
          </div>
          <div>
            <label className="field">Days</label>
            <div className="chips">{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => <label key={d}><input type="checkbox" checked={s.reminderDays.includes(d)} disabled={busy} onChange={(e) => saveSettings({ reminderDays: e.target.checked ? [...s.reminderDays, d] : s.reminderDays.filter((x) => x !== d) })} />{d}</label>)}</div>
          </div>
        </div>
        <div style={{ marginTop: 14 }}>
          <label className="field" htmlFor="holiday-date">Holidays (no classes, no reminders)</label>
          <div className="row"><input id="holiday-date" type="date" value={holiday} onChange={(e) => setHoliday(e.target.value)} style={{ width: "auto" }} /><button className="btn sm" disabled={!holiday || busy} onClick={() => { saveSettings({ holidays: [...s.holidays, holiday] }); setHoliday(""); }}>Add holiday</button></div>
          <div className="chips" style={{ marginTop: 8 }}>{s.holidays.length === 0 && <span className="muted small">None added yet.</span>}{s.holidays.map((h) => <span key={h} className="pill light">{h} <button className="btn sm" style={{ padding: "0 6px", marginLeft: 4 }} onClick={() => saveSettings({ holidays: s.holidays.filter((x) => x !== h) })} title="Remove">×</button></span>)}</div>
        </div>
        {live && <p className="muted small" style={{ marginTop: 10 }}>Reminders run only between the semester dates in the Semesters sheet ({live.semesters.join(", ")}).</p>}
      </div>
    </>
  );
}
