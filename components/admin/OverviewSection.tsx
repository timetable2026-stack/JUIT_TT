"use client";
import { fmtDate, useSpace } from "../shared";
import type { Section, Status, VersionRow } from "./shared";

export function Overview({ status, live, go }: { status: Status; live: VersionRow | null; go: (s: Section) => void }) {
  const { base } = useSpace();
  const c = status.config!;
  const unseen = live ? live.faculty.filter((f) => (live.changes.length === 0 || live.changes.some((ch) => ch.affectedFacultyIds.includes(f.id))) && !status.acks?.some((a) => a.versionId === live.id && a.facultyId === f.id)).length : 0;
  const noEmail = live ? live.faculty.filter((f) => !f.email).length : 0;
  const setup = [
    { ok: true, label: "Website is live", sub: c.site.url },
    { ok: !!live, label: live ? `Timetable published (version ${live.id})` : "Publish the first timetable", sub: live ? `${live.summary.slots} classes · ${live.summary.faculty} faculty` : "Upload the master Excel — the original grid file works as-is", act: live ? undefined : () => go("upload") },
    { ok: c.store === "supabase", label: c.store === "supabase" ? "Database connected" : c.store === "ephemeral" ? "Database not connected — data is temporary" : "Database: local file (development only)", sub: c.store === "supabase" ? "Supabase" : c.store === "ephemeral" ? "Everything published is lost on the next deploy. Add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY, then redeploy." : "Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY before going live", act: c.store === "supabase" ? undefined : () => go("settings") },
    { ok: c.email, label: c.email ? `Email on · ${c.from}` : "Email not configured", sub: c.email ? `Sent ${c.transport === "smtp" ? "from the office mailbox" : "via Resend"}; change alerts and morning reminders go out` : "Set SMTP_USER and SMTP_PASS for the office mailbox; until then emails are logged as skipped", act: () => go("settings") },
    { ok: noEmail === 0 && !!live, label: live ? (noEmail === 0 ? "Every faculty member has an email" : `${noEmail} faculty without an email address`) : "Faculty emails", sub: noEmail ? "Fill the Email column of the Faculty sheet and re-upload, or edit People" : "Nobody will miss an alert", act: noEmail ? () => go("people") : undefined },
    { ok: c.cron, label: c.cron ? "Morning reminders scheduled" : "Morning reminder schedule", sub: c.cron ? `Daily at ${String(status.settings?.reminderHour ?? 7).padStart(2, "0")}:00 IST` : "Set CRON_SECRET in Vercel so the 07:00 run can authenticate", act: c.cron ? () => go("reminders") : () => go("settings") },
  ];
  return (
    <>
      <div className="card">
        <div className="row between">
          <div>
            <h2>{live ? `Live: version ${live.id}` : "Nothing published yet"}</h2>
            {c.store === "ephemeral" && <div className="notice warn small" style={{ marginBottom: 10 }}><b>Temporary storage.</b> The database is not connected yet, so anything you publish now disappears at the next deploy. Fine for trying the site; connect Supabase before the department relies on it (Setup → Database).</div>}
            {live ? <p className="muted small" style={{ margin: "4px 0 0" }}>Published {fmtDate(live.publishedAt)} from <b>{live.fileName}</b>{live.note ? ` · “${live.note}”` : ""}</p> : <p className="muted small" style={{ margin: "4px 0 0" }}>Upload the semester Excel to publish the first version. Your existing grid-format master file can be uploaded directly.</p>}
          </div>
          <button className="btn primary" onClick={() => go("upload")}>{live ? "Upload a revised timetable" : "Upload the timetable"}</button>
        </div>
        <div className="grid stats" style={{ marginTop: 14 }}>
          <div className="stat"><div className="n">{live?.summary.slots ?? 0}</div><div className="l">class slots</div></div>
          <div className="stat"><div className="n">{live?.summary.faculty ?? 0}</div><div className="l">faculty</div></div>
          <div className="stat"><div className="n">{live?.summary.changes ?? 0}</div><div className="l">changes in last publish</div></div>
          <div className="stat"><div className="n">{unseen}</div><div className="l">not yet seen it</div></div>
        </div>
        {live && (
          <div className="row" style={{ marginTop: 12 }}>
            <span className="muted small">Download in the TTC layout:</span>
            <a className="btn sm" href={`${base}/api/export?kind=faculty&id=all`} data-export="faculty" data-export-id="all" download>⬇ All faculty</a>
            <a className="btn sm" href={`${base}/api/export?kind=section&id=all`} data-export="section" data-export-id="all" download>⬇ All sections</a>
            <a className="btn sm" href={`${base}/api/export?kind=room&id=all`} data-export="room" data-export-id="all" download>⬇ All rooms</a>
          </div>
        )}
        <div className="row" style={{ marginTop: 12 }}>
          <button className="btn" onClick={() => go("announce")}>Post an announcement</button>
          <button className="btn" onClick={() => go("reminders")}>Today's reminders</button>
          <button className="btn" onClick={() => go("stats")}>Load &amp; statistics</button>
          <a className="btn" href={`${base}/api/admin/template?which=template`}>Blank template</a>
          {live && <a className="btn" href={`${base}/api/admin/template?which=current`}>Current timetable as Excel</a>}
        </div>
      </div>
      <div className="card">
        <h3>Setup checklist</h3>
        <div className="checklist">
          {setup.map((s, i) => <div key={i} className={`check-item ${s.ok ? "ok" : "todo"}`}><span className="dot" /><div><b>{s.label}</b><small>{s.sub}</small></div>{s.act && <button className="btn sm" onClick={s.act}>{s.ok ? "Open" : "Fix"}</button>}</div>)}
        </div>
      </div>
    </>
  );
}
