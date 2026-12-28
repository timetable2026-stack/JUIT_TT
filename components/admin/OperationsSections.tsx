"use client";
import { useEffect, useState } from "react";
import type { Ack, Announcement, EmailLogEntry, Prefs, Settings } from "@/lib/types";
import { SearchSelect } from "../SearchSelect";
import { fmtDate, useSpace } from "../shared";
import { api, type Status, type VersionRow } from "./shared";

interface Plan {
  date: string;
  day: string;
  label: string;
  skip: string | null;
  counts: { willEmail: number; noClasses: number; optedOut: number; noEmail: number };
  recipients: { id: string; name: string; email: string; classes: number; subject: string }[];
  preview: { id: string; name: string; subject: string; html: string } | null;
}

export function Reminders({ status, live, onDone }: { status: Status; live: VersionRow | null; onDone: () => void }) {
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

export function Announce({ live, anns, onDone }: { live: VersionRow | null; anns: Announcement[]; onDone: () => void }) {
  const { base } = useSpace();
  const [title, setTitle] = useState(""); const [body, setBody] = useState(""); const [email, setEmail] = useState(true);
  const [aud, setAud] = useState("all"); const [ids, setIds] = useState(""); const [expires, setExpires] = useState(""); const [msg, setMsg] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setMsg(null);
    try {
      const audience = aud === "all" ? { kind: "all" } : aud === "ids" ? { kind: "faculty", ids: ids.split(/[\s,;]+/).filter(Boolean) } : { kind: "semester", semester: aud.slice(4) };
      const r = await api<any>(`${base}/api/admin/announce`, { method: "POST", body: JSON.stringify({ title, body, email, audience, expiresAt: expires ? new Date(expires).toISOString() : undefined }) });
      setMsg(`Posted.${email ? ` Email: ${r.emails.sent} sent, ${r.emails.skipped} skipped, ${r.emails.failed} failed of ${r.emails.recipients}.` : ""}`); setTitle(""); setBody(""); onDone();
    } catch (x: any) { setMsg(x.message); } finally { setBusy(false); }
  };
  return (
    <>
      <div className="card">
        <h2>Post an announcement</h2>
        <p className="muted small">Shows in the portal's Alerts tab and on the Today screen for the chosen audience; optionally emailed. For holidays, exam notices, a one-day room swap — anything that does not need a new Excel.</p>
        <form className="stack" onSubmit={submit}>
          <div><label className="field" htmlFor="ann-title">Title</label><input id="ann-title" type="text" value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={200} /></div>
          <div><label className="field" htmlFor="ann-body">Message</label><textarea id="ann-body" value={body} onChange={(e) => setBody(e.target.value)} required /></div>
          <div className="grid two">
            <div><label className="field" htmlFor="ann-aud">Audience</label>
              <select id="ann-aud" value={aud} onChange={(e) => setAud(e.target.value)}><option value="all">All faculty</option>{(live?.semesters ?? []).map((s) => <option key={s} value={`sem:${s}`}>{s} faculty only</option>)}<option value="ids">Specific people…</option></select>
              {aud === "ids" && <input type="text" placeholder="Faculty IDs, e.g. RPS, ABC, SKK" value={ids} onChange={(e) => setIds(e.target.value)} style={{ marginTop: 6 }} />}</div>
            <div><label className="field" htmlFor="ann-exp">Hide after (optional)</label><input id="ann-exp" type="datetime-local" value={expires} onChange={(e) => setExpires(e.target.value)} /></div>
          </div>
          <label className="row small"><input type="checkbox" checked={email} onChange={(e) => setEmail(e.target.checked)} /> Also email the audience</label>
          {msg && <div className="notice info small">{msg}</div>}
          <div><button className="btn primary" disabled={busy || !live}>{busy ? "Posting…" : "Post announcement"}</button>{!live && <span className="muted small" style={{ marginLeft: 8 }}>Publish a timetable first so the faculty list exists.</span>}</div>
        </form>
      </div>
      <div className="card"><h3>Previous announcements</h3>{anns.length === 0 ? <p className="muted small">None yet.</p> : <div className="table-wrap"><table><thead><tr><th>When</th><th>Title</th><th>Audience</th><th>Emailed</th></tr></thead><tbody>{anns.map((a) => <tr key={a.id}><td className="small">{fmtDate(a.createdAt)}</td><td><b>{a.title}</b><div className="small muted" style={{ whiteSpace: "pre-wrap" }}>{a.body}</div></td><td className="small">{a.audience.kind === "all" ? "All" : a.audience.kind === "semester" ? a.audience.semester : a.audience.ids.join(", ")}</td><td>{a.emailed ? "Yes" : "No"}</td></tr>)}</tbody></table></div>}</div>
    </>
  );
}

export function Versions({ versions, onDone }: { versions: VersionRow[]; onDone: () => void }) {
  const { base } = useSpace();
  const [busy, setBusy] = useState<number | null>(null);
  const [confirmId, setConfirmId] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const rollback = async (v: VersionRow) => {
    setBusy(v.id);
    setErr(null);
    try { await api(`${base}/api/admin/rollback`, { method: "POST", body: JSON.stringify({ versionId: v.id }) }); onDone(); }
    catch (e: unknown) { setErr(e instanceof Error ? e.message : "Rollback failed."); }
    finally { setBusy(null); setConfirmId(null); }
  };
  return (
    <div className="card">
      <h2>Versions</h2>
      <p className="muted small">Every upload is kept. Rolling back republishes an older version as a new one, so the portal, alerts and emails stay consistent.</p>
      {err && <div className="notice bad small" style={{ marginBottom: 10 }}>{err}</div>}
      <div className="table-wrap"><table><thead><tr><th>#</th><th>Status</th><th>File</th><th>Uploaded</th><th>Published</th><th>Slots</th><th>Changes</th><th>Note</th><th></th></tr></thead>
        <tbody>{versions.map((v) => <tr key={v.id}><td><b>{v.id}</b></td><td><span className={`pill ${v.status === "published" ? "good" : v.status === "draft" ? "warn" : "light"}`}>{v.status}</span></td><td className="small">{v.fileName}</td><td className="small">{fmtDate(v.createdAt)}</td><td className="small">{v.publishedAt ? fmtDate(v.publishedAt) : "—"}</td><td>{v.summary.slots}</td><td>{v.summary.changes}</td><td className="small">{v.note}</td>
          <td>{v.status === "superseded" && (confirmId === v.id ? <span className="row"><button className="btn sm danger" disabled={busy === v.id} onClick={() => rollback(v)}>Confirm</button><button className="btn sm" onClick={() => setConfirmId(null)}>Cancel</button></span> : <button className="btn sm" onClick={() => setConfirmId(v.id)}>Roll back to this</button>)}</td></tr>)}</tbody></table></div>
    </div>
  );
}

export function Reach({ versions, acks, onDone }: { versions: VersionRow[]; acks: Ack[]; onDone: () => void }) {
  const { base } = useSpace();
  const pubs = versions.filter((v) => v.status !== "draft");
  const [sel, setSel] = useState(pubs[0]?.id ?? 0);
  const v = pubs.find((x) => x.id === sel);
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<string | null>(null);
  if (!v) return <div className="card muted">Nothing published yet.</div>;
  const affected = v.changes.length === 0 ? v.faculty : v.faculty.filter((f) => v.changes.some((c) => c.affectedFacultyIds.includes(f.id)));
  const seen = new Set(acks.filter((a) => a.versionId === v.id).map((a) => a.facultyId));
  const unseen = affected.filter((f) => !seen.has(f.id));
  const resend = async () => { setBusy(true); setMsg(null); try { const r = await api<any>(`${base}/api/admin/resend`, { method: "POST", body: JSON.stringify({ versionId: v.id }) }); setMsg(`Reminder: ${r.sent} sent, ${r.skipped} skipped, ${r.failed} failed of ${r.recipients}.`); onDone(); } catch (e: any) { setMsg(e.message); } finally { setBusy(false); } };
  return (
    <div className="card">
      <div className="row between"><h2>Who has seen version {v.id}</h2><SearchSelect value={String(sel)} onChange={(val) => setSel(Number(val))} width={300} placeholder="Search version…" ariaLabel="Version" options={pubs.map((p) => ({ value: String(p.id), label: `Version ${p.id}`, sub: `${fmtDate(p.publishedAt)} · ${p.summary.changes} changes` }))} /></div>
      <div className="grid stats" style={{ margin: "10px 0" }}><div className="stat"><div className="n">{affected.length}</div><div className="l">faculty affected</div></div><div className="stat"><div className="n">{affected.length - unseen.length}</div><div className="l">marked as seen</div></div><div className="stat"><div className="n">{unseen.length}</div><div className="l">not yet seen</div></div></div>
      <div className="row"><button className="btn primary" disabled={busy || unseen.length === 0} onClick={resend}>{busy ? "Sending…" : `Re-email the ${unseen.length} who have not seen it`}</button>{msg && <span className="small">{msg}</span>}</div>
      <div className="table-wrap" style={{ marginTop: 12 }}><table><thead><tr><th>Name</th><th>Email</th><th>Status</th><th>Seen at</th></tr></thead>
        <tbody>{affected.sort((a, b) => Number(seen.has(a.id)) - Number(seen.has(b.id)) || a.name.localeCompare(b.name)).map((f) => { const a = acks.find((x) => x.versionId === v.id && x.facultyId === f.id); return <tr key={f.id}><td><b>{f.name}</b></td><td className="small">{f.email || <span className="muted">—</span>}</td><td>{a ? <span className="pill good">Seen</span> : <span className="pill warn">Not seen</span>}</td><td className="small">{a ? fmtDate(a.seenAt) : "—"}</td></tr>; })}</tbody></table></div>
    </div>
  );
}

interface StudentsInfo {
  ok: boolean;
  error?: string;
  updatedAt?: string | null;
  builtIn?: boolean;
  total?: number;
  batches: { year: string; batch: string; students: number }[];
}

export function StudentsAdmin() {
  const { base } = useSpace();
  const [info, setInfo] = useState<StudentsInfo | null>(null); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<string | null>(null);
  const load = () => fetch(`${base}/api/students?t=${Date.now()}`, { cache: "no-store" }).then((r) => r.json()).then(setInfo).catch(() => {});
  useEffect(() => { load(); }, []);
  const upload = async (file: File) => {
    setBusy(true); setMsg(null);
    try { const fd = new FormData(); fd.append("file", file); const r = await fetch(`${base}/api/admin/students`, { method: "POST", body: fd }); const j = await r.json(); if (!r.ok) throw new Error(j.error); setMsg(`${j.saved === j.students ? "Saved" : `Parsed ${j.students} but the database holds ${j.saved} — check the store`}: ${j.students} students in ${j.batches} batches (${j.sheets.map((x: any) => `${x.name}: ${x.rows}`).join(", ")}) · stored in ${j.store}${j.problems?.length ? ` · ${j.problems.length} note(s): ${j.problems.slice(0, 3).join("; ")}` : ""}`); load(); }
    catch (e: any) { setMsg(e.message); } finally { setBusy(false); }
  };
  return (
    <div className="card">
      <h2>Student lists by batch</h2>
      <p className="muted small">Upload the student workbook (one sheet per year with S.No, Batch, Enrollment No, Name, Email — the mentor-details format). It replaces the previous list. Everyone can then pick batches on the portal's <b>Students</b> tab and download them.</p>
      <div className="row" style={{ gap: 10, flexWrap: "wrap", marginTop: 8 }}>
        <label className="btn sm primary" style={{ cursor: busy ? "wait" : "pointer" }}>{busy ? "Uploading…" : "Upload workbook (.xlsx)"}<input type="file" accept=".xlsx" style={{ display: "none" }} disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ""; }} /></label>
        <span className="muted small">{info?.ok && info.total ? `${info.total} students · ${info.batches.length} batches · ${info.builtIn ? `built-in list as of ${info.updatedAt} (upload a workbook to replace it)` : `uploaded ${fmtDate(info.updatedAt ?? undefined)}`}` : info?.error ? info.error : "No list yet."}</span>
      </div>
      {msg && <div className="notice small" style={{ marginTop: 8 }}>{msg}</div>}
    </div>
  );
}

export function People({ live, acks, prefs }: { live: VersionRow | null; acks: Ack[]; prefs: Prefs[] }) {
  const { base } = useSpace();
  const [q, setQ] = useState("");
  if (!live) return <div className="card muted">Publish a timetable first; the faculty list comes from its Faculty sheet.</div>;
  const everSeen = new Set(acks.map((a) => a.facultyId));
  const pref = new Map(prefs.map((p) => [p.facultyId, p]));
  const list = live.faculty.filter((f) => `${f.name} ${f.id} ${f.email} ${f.department ?? ""}`.toLowerCase().includes(q.toLowerCase())).sort((a, b) => a.name.localeCompare(b.name));
  const noEmail = live.faculty.filter((f) => !f.email).length;
  return (
    <div className="card">
      <div className="row between"><h2>People ({live.faculty.length})</h2><input type="search" placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: 220 }} /></div>
      <p className="muted small">This is the <b>Faculty</b> sheet of the live version. To add names or emails: <a href={`${base}/api/admin/template?which=current`}>download the current Excel</a>, fill the <b>Full name</b> and <b>Email</b> columns, and upload it again. Names and emails you have filled in are kept automatically when you upload a fresh grid-format master.</p>
      {noEmail > 0 && <div className="notice warn small" style={{ margin: "8px 0" }}><b>{noEmail} faculty have no email address</b> and cannot receive alerts or reminders.</div>}
      <div className="table-wrap"><table><thead><tr><th>ID</th><th>Name</th><th>Dept</th><th>Email</th><th>Morning reminder</th><th>Change alerts</th><th>Used portal</th></tr></thead>
        <tbody>{list.map((f) => { const p = pref.get(f.id); return <tr key={f.id}><td className="mono small">{f.id}</td><td><b>{f.name}</b>{f.onLeave ? <span className="pill warn" style={{ marginLeft: 6 }}>on leave</span> : null}</td><td className="small">{f.department}</td><td className="small">{f.email || <span className="pill warn">missing</span>}</td><td>{p?.dailyReminder === false ? <span className="pill light">off</span> : <span className="pill good">on</span>}</td><td>{p?.changeEmails === false ? <span className="pill light">off</span> : <span className="pill good">on</span>}</td><td>{everSeen.has(f.id) ? <span className="pill good">Yes</span> : <span className="pill light">Not yet</span>}</td></tr>; })}</tbody></table></div>
    </div>
  );
}

export function EmailLog({ log }: { log: EmailLogEntry[] }) {
  const [kind, setKind] = useState<string>("all");
  const shown = log.filter((e) => kind === "all" || e.kind === kind);
  return (
    <div className="card">
      <div className="row between"><h2>Email log</h2><select value={kind} onChange={(e) => setKind(e.target.value)} style={{ width: "auto" }}><option value="all">All kinds</option><option value="publish">Publish alerts</option><option value="daily">Morning reminders</option><option value="announcement">Announcements</option><option value="reminder">Re-sends</option></select></div>
      <p className="muted small">Latest {shown.length} messages. “Skipped” means email is not configured or the person has no address; “failed” shows the provider's reason.</p>
      <div className="table-wrap"><table><thead><tr><th>When</th><th>Kind</th><th>To</th><th>Subject</th><th>Status</th></tr></thead>
        <tbody>{shown.map((e) => <tr key={e.id}><td className="small">{fmtDate(e.createdAt)}</td><td className="small">{e.kind}</td><td className="small">{e.recipient}</td><td className="small">{e.subject}</td><td><span className={`pill ${e.status === "sent" ? "good" : e.status === "failed" ? "bad" : "warn"}`} title={e.error}>{e.status}</span>{e.error && <div className="small muted">{e.error}</div>}</td></tr>)}</tbody></table></div>
    </div>
  );
}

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
