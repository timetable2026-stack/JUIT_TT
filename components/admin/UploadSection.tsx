"use client";
import { useMemo, useState } from "react";
import type { Change, Dataset, Issue, Settings } from "@/lib/types";
import { ChangeRow } from "../portal/AlertsAndPeople";
import { SearchSelect } from "../SearchSelect";
import { TimetableGrid, changedKeys, useSpace } from "../shared";
import { api, type UploadResult, type VersionRow } from "./shared";

export function Upload({ live, onPublished, settings }: { live: VersionRow | null; onPublished: () => void; settings?: Settings }) {
  const { base } = useSpace();
  const [ccIds, setCcIds] = useState<string[]>(settings?.ccFacultyIds ?? []);
  const [ccEmails, setCcEmails] = useState<string[]>(settings?.ccEmails ?? []);
  const [ccExtra, setCcExtra] = useState("");
  const [ccSaved, setCcSaved] = useState<string | null>(null);
  const saveCc = async (ids: string[], emails: string[]) => {
    setCcIds(ids); setCcEmails(emails);
    try { await api(`${base}/api/admin/reminders`, { method: "POST", body: JSON.stringify({ action: "settings", ccFacultyIds: ids, ccEmails: emails }) }); setCcSaved("Copy list saved"); setTimeout(() => setCcSaved(null), 1500); }
    catch (e: any) { setCcSaved(e.message); }
  };
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [res, setRes] = useState<UploadResult | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [sendEmail, setSendEmail] = useState(true);
  const [preview, setPreview] = useState<string | null>(null);
  const [done, setDone] = useState<{ versionId: number; emails: { sent: number; failed: number; skipped: number; recipients: number } } | null>(null);
  const [view, setView] = useState<"faculty" | "class" | "all">("faculty");
  const [confirming, setConfirming] = useState(false);

  const upload = async (file: File) => {
    setBusy("Reading the workbook…"); setErr(null); setRes(null); setDone(null); setConfirming(false);
    try { const fd = new FormData(); fd.append("file", file); setRes(await api<UploadResult>(`${base}/api/admin/upload`, { method: "POST", body: fd })); }
    catch (e: any) { setErr(e.message); } finally { setBusy(null); }
  };
  const publish = async () => {
    if (!res?.draftId) return;
    setBusy("Publishing…"); setErr(null);
    try { const r = await api<any>(`${base}/api/admin/publish`, { method: "POST", body: JSON.stringify({ draftId: res.draftId, note, sendEmail, cc: ccExtra.split(/[,;\s]+/).map((x) => x.trim()).filter(Boolean) }) }); setDone(r); }
    catch (e: any) { setErr(e.message); } finally { setBusy(null); setConfirming(false); }
  };

  const errors = res?.issues.filter((i) => i.level === "error") ?? [];
  const warnings = res?.issues.filter((i) => i.level === "warning") ?? [];
  const changeCounts = useMemo(() => {
    const list = res?.changes ?? [];
    return {
      added: list.filter((c) => c.type === "added").length,
      removed: list.filter((c) => c.type === "removed").length,
      moved: list.filter((c) => c.type === "moved" || c.type === "room_changed" || c.type === "grid_changed").length,
      modified: list.filter((c) => c.type === "reassigned" || c.type === "details_changed").length,
    };
  }, [res]);
  const facById = new Map((res?.data?.faculty ?? live?.faculty ?? []).map((f) => [f.id, f]));
  const byFaculty = Object.entries(res?.byFaculty ?? {}).map(([fid, ids]) => ({ fid, name: facById.get(fid)?.name ?? fid, changes: (res?.changes ?? []).filter((c) => ids.includes(c.id)) })).sort((a, b) => b.changes.length - a.changes.length);
  const byClass = useMemo(() => { const m = new Map<string, Change[]>(); for (const c of res?.changes ?? []) { const s = c.after ?? c.before; const k = s ? `${s.semester}${s.section ? " " + s.section : ""}` : "Department"; m.set(k, [...(m.get(k) ?? []), c]); } return [...m].sort(); }, [res]);
  const bigChange = !!(live && res?.summary && res.summary.changes > Math.max(20, live.summary.slots * 0.4));
  const step = done ? 4 : res?.ok ? 3 : res ? 2 : 1;

  if (done) return (
    <>
      <Stepper step={5} />
      <div className="card">
        <h2>Published version {done.versionId} ✓</h2>
        <p>The portal is updated and every affected faculty member's Alerts tab shows their changes.</p>
        <p className="small">Email: <b>{done.emails.sent} sent</b>{done.emails.failed ? `, ${done.emails.failed} failed` : ""}{done.emails.skipped ? `, ${done.emails.skipped} skipped (email not configured or no address)` : ""} of {done.emails.recipients} recipient{done.emails.recipients === 1 ? "" : "s"}{(done.emails as any).cc ? `, plus ${(done.emails as any).cc} on the copy list with all changes` : ""}.</p>
        <div className="row"><button className="btn primary" onClick={onPublished}>See who has seen it</button><button className="btn" onClick={() => { setDone(null); setRes(null); }}>Upload another file</button></div>
      </div>
    </>
  );

  return (
    <>
      <Stepper step={step} />
      <div className="card">
        <h2>Upload the Excel</h2>
        <p className="muted small">Drop the file you already maintain. Both layouts work: the <b>grid-format master</b> (one sheet per year, days down, periods across) and the <b>row-format template</b>. The site works out which it is.</p>
        <label className={`drop ${drag ? "active" : ""}`} aria-busy={!!busy} onDragOver={(e) => { e.preventDefault(); if (!busy) setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={(e) => { e.preventDefault(); setDrag(false); if (busy) return; const f = e.dataTransfer.files[0]; if (f) upload(f); }}>
          <input id="upload-file" type="file" accept=".xlsx,.xlsm,.xls" style={{ display: "none" }} disabled={!!busy} onChange={(e) => { const f = e.target.files?.[0]; if (f && !busy) upload(f); e.currentTarget.value = ""; }} />
          {busy ? <span><span className="spinner" /> {busy}</span> : <><b>Drop the .xlsx here</b> or click to choose a file</>}
        </label>
        <div className="row small muted" style={{ marginTop: 8 }}>
          <a href={`${base}/api/admin/template?which=template`}>Blank row-format template</a>
          {live && <>· <a href={`${base}/api/admin/template?which=current`}>Current timetable as Excel</a> (edit and re-upload)</>}
        </div>
        {err && <div className="notice bad" style={{ marginTop: 10 }}>{err}</div>}
      </div>

      {res && (
        <div className="card">
          <h2>Check — {res.fileName}</h2>
          {res.conversion?.used && (
            <div className="notice info small">
              <b>Read as a grid-format master.</b> Converted {res.conversion.groups.length} year group{res.conversion.groups.length === 1 ? "" : "s"} ({res.conversion.groups.join(", ")}) into {res.summary?.slots ?? 0} classes.
              {res.conversion.carriedFaculty > 0 && <> Kept names and emails already on file for {res.conversion.carriedFaculty} faculty.</>}
              {res.conversion.notes.length > 0 && <details style={{ marginTop: 6 }}><summary style={{ cursor: "pointer" }}>{res.conversion.notes.length} cell{res.conversion.notes.length === 1 ? "" : "s"} skipped</summary><ul className="small" style={{ margin: "6px 0 0", paddingLeft: 18 }}>{res.conversion.notes.map((n, i) => <li key={i}>{n}</li>)}</ul></details>}
            </div>
          )}
          {res.ok
            ? <div className="notice good small" style={{ marginTop: 8 }}><b>No blocking errors.</b> {res.summary!.slots} class slots, {res.summary!.faculty} faculty.{warnings.length ? ` ${warnings.length} warning${warnings.length === 1 ? "" : "s"} below — worth a look, not blocking.` : ""}</div>
            : <div className="notice bad small" style={{ marginTop: 8 }}><b>{errors.length} problem{errors.length === 1 ? "" : "s"} to fix in the Excel</b> before this file can be published. Nothing has changed on the portal. Each line says the sheet, row and what to change.</div>}
          <div className="grid stats" style={{ marginTop: 12 }}>
            <div className="stat"><div className="n">{res.summary?.slots ?? 0}</div><div className="l">slots processed</div></div>
            <div className="stat"><div className="n">{res.summary?.faculty ?? 0}</div><div className="l">faculty</div></div>
            <div className="stat"><div className="n">{errors.length}</div><div className="l">blocking errors</div></div>
            <div className="stat"><div className="n">{warnings.length}</div><div className="l">warnings</div></div>
          </div>
          {(errors.length > 0 || warnings.length > 0) && <IssueList issues={[...errors, ...warnings]} />}
        </div>
      )}

      {res?.ok && (
        <div className="card">
          <h2>Review {res.isFirstPublish ? "" : `— ${res.summary!.changes} change${res.summary!.changes === 1 ? "" : "s"} affecting ${res.summary!.affectedFaculty} faculty`}</h2>
          {res.isFirstPublish ? <div className="notice info small">First publish of the semester. Every faculty member with an email receives the full timetable and their personal link.</div>
            : res.changes.length === 0 ? <div className="notice info small">Identical to the live version. Publishing creates a new version number but alerts nobody.</div> : (
              <>
                <div className="row" style={{ gap: 6, marginBottom: 8 }}>
                  {changeCounts.added > 0 && <span className="pill good">+{changeCounts.added} Added</span>}
                  {changeCounts.moved > 0 && <span className="pill warn">{changeCounts.moved} Rescheduled / Room</span>}
                  {changeCounts.modified > 0 && <span className="pill info">{changeCounts.modified} Modified / Reassigned</span>}
                  {changeCounts.removed > 0 && <span className="pill bad">-{changeCounts.removed} Removed</span>}
                </div>
                <div className="tabs" style={{ margin: "8px 0" }}>
                  <button className={`tab ${view === "faculty" ? "active" : ""}`} onClick={() => setView("faculty")}>By faculty ({byFaculty.length})</button>
                  <button className={`tab ${view === "class" ? "active" : ""}`} onClick={() => setView("class")}>By class ({byClass.length})</button>
                  <button className={`tab ${view === "all" ? "active" : ""}`} onClick={() => setView("all")}>All changes</button>
                </div>
                {view === "all" && <div className="alert-group">{res.changes.map((c) => <ChangeRow key={c.id} c={c} />)}</div>}
                {view === "faculty" && byFaculty.map((g) => (
                  <div className="alert-group" key={g.fid} style={{ marginBottom: 8 }}>
                    <div className="alert-head"><b>{g.name}</b><div className="row"><span className="muted small">{g.changes.length} change{g.changes.length === 1 ? "" : "s"} · {facById.get(g.fid)?.email || "no email on file"}</span><button className="btn sm" onClick={() => setPreview(preview === g.fid ? null : g.fid)}>{preview === g.fid ? "Hide email" : "Preview email"}</button></div></div>
                    {preview === g.fid && <div className="alert-note" style={{ background: "var(--card-2)", color: "inherit" }}><b>Subject:</b> Timetable update: {g.changes.length} change{g.changes.length === 1 ? "" : "s"} to your classes<br /><b>To:</b> {facById.get(g.fid)?.email || "— (not sent: no address)"}<br /><span className="small muted">Lists the changes below, your note, a “View the changes” button (opening it is recorded as seen) and the updated weekly grid.</span></div>}
                    {g.changes.map((c) => <ChangeRow key={c.id} c={c} />)}
                  </div>
                ))}
                {view === "class" && byClass.map(([k, cs]) => <div className="alert-group" key={k} style={{ marginBottom: 8 }}><div className="alert-head"><b>{k}</b><span className="muted small">{cs.length} change{cs.length === 1 ? "" : "s"}</span></div>{cs.map((c) => <ChangeRow key={c.id} c={c} />)}</div>)}
              </>
            )}
          {res.data && <details style={{ marginTop: 10 }}><summary className="muted small" style={{ cursor: "pointer" }}>Preview the new timetable grid</summary><GridPreview data={res.data} changes={res.changes} /></details>}
        </div>
      )}

      {res?.ok && (
        <div className="card">
          <h2>Publish</h2>
          <div className="stack">
            <div><label className="field" htmlFor="publish-note">Note shown with the alert and in the email (optional)</label><input id="publish-note" type="text" placeholder='e.g. "CR13 closed for repair until 20 Jan; those classes moved to CR16"' value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} /></div>
            <label className="row small"><input type="checkbox" checked={sendEmail} onChange={(e) => setSendEmail(e.target.checked)} /> Email {res.isFirstPublish ? "all faculty" : "the affected faculty"} now (the Alerts tab updates either way)</label>
            <div className="cc-box">
              <div className="row between" style={{ flexWrap: "wrap", gap: 6 }}><b className="small">Copy all changes to</b><span className="muted small">{ccSaved ?? "Each person below gets one email listing every change (not only their own) with the complete faculty timetable attached. Saved for every publish."}</span></div>
              <div className="row" style={{ gap: 6, flexWrap: "wrap", marginTop: 6 }}>
                {ccIds.map((id) => { const f = facById.get(id); return <span key={id} className={`pill ${f?.email ? "info" : "warn"}`} title={f?.email || "No email on file — add it in People"}>{f && f.name !== f.id ? `${f.name} (${id})` : id}<button className="x" aria-label="Remove" onClick={() => saveCc(ccIds.filter((x) => x !== id), ccEmails)}>×</button></span>; })}
                {ccEmails.map((e) => <span key={e} className="pill light">{e}<button className="x" aria-label="Remove" onClick={() => saveCc(ccIds, ccEmails.filter((x) => x !== e))}>×</button></span>)}
                <SearchSelect value="" onChange={(v) => { if (v && !ccIds.includes(v)) saveCc([...ccIds, v], ccEmails); }} width={260} placeholder="Add a faculty member…" ariaLabel="Add to the copy list" options={(res.data?.faculty ?? live?.faculty ?? []).filter((f) => !ccIds.includes(f.id)).map((f) => ({ value: f.id, label: f.name && f.name !== f.id ? `${f.name} (${f.id})` : f.id, sub: f.email || "no email on file" }))} />
                <input type="text" placeholder="or an email address, then Enter" style={{ width: 240 }} onKeyDown={(e) => { if (e.key === "Enter") { const v = (e.target as HTMLInputElement).value.trim().toLowerCase(); if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) && !ccEmails.includes(v)) { saveCc(ccIds, [...ccEmails, v]); (e.target as HTMLInputElement).value = ""; } } }} />
              </div>
              <div style={{ marginTop: 6 }}><input type="text" placeholder="Extra addresses for this publish only (comma-separated, not saved)" value={ccExtra} onChange={(e) => setCcExtra(e.target.value)} /></div>
            </div>
            {bigChange && <div className="notice warn small"><b>Large change:</b> {res.summary!.changes} changes touch {res.summary!.affectedFaculty} faculty — a big share of the timetable. Double-check this is the right file before publishing.</div>}
            {!confirming
              ? <div className="row"><button className="btn primary" disabled={!!busy} onClick={() => setConfirming(true)}>{res.isFirstPublish ? "Publish version 1" : "Publish changes"}</button><span className="muted small">Goes live at once. Any version can be rolled back later.</span></div>
              : <div className="notice info row between"><span>{res.isFirstPublish ? `Publish and email all ${res.summary!.faculty} faculty?` : `Publish ${res.summary!.changes} change${res.summary!.changes === 1 ? "" : "s"}${sendEmail ? ` and email ${res.summary!.affectedFaculty} faculty` : " without email"}?`}</span><span className="row"><button className="btn primary" disabled={!!busy} onClick={publish}>{busy ? "Publishing…" : "Yes, publish"}</button><button className="btn" onClick={() => setConfirming(false)}>Cancel</button></span></div>}
          </div>
        </div>
      )}
    </>
  );
}

function Stepper({ step }: { step: number }) {
  const steps = ["Upload", "Check", "Review", "Publish"];
  return <div className="stepper">{steps.map((s, i) => <div key={s} className={`step ${i + 1 < step ? "done" : i + 1 === step ? "active" : ""}`}><span className="num">{i + 1 < step ? "✓" : i + 1}</span>{s}</div>)}</div>;
}

function GridPreview({ data, changes }: { data: Dataset; changes: Change[] }) {
  const classes = [...new Set(data.slots.map((s) => `${s.semester}|${s.section}`))].sort();
  const [sel, setSel] = useState(classes[0] ?? "");
  const [sem, sec] = sel.split("|");
  return <div style={{ marginTop: 8 }}><div style={{ marginBottom: 8 }}><SearchSelect value={sel} onChange={setSel} width={220} placeholder="Search year group…" ariaLabel="Year group" options={classes.map((c) => ({ value: c, label: c.replace("|", " ").trim() }))} /></div><TimetableGrid slots={data.slots.filter((s) => s.semester === sem && s.section === sec)} periods={data.periods} mode="class" changed={changedKeys(changes)} /></div>;
}

function IssueList({ issues }: { issues: Issue[] }) {
  const [open, setOpen] = useState<Set<string>>(new Set());
  const groups = useMemo(() => {
    const m = new Map<string, { level: Issue["level"]; key: string; sample: Issue; items: Issue[] }>();
    for (const i of issues) {
      const key = i.level + "|" + i.message.replace(/\b[A-Z][A-Z0-9_]{1,}\b/g, "§").replace(/\d+/g, "#").replace(/"[^"]*"/g, '"…"');
      const g = m.get(key) ?? { level: i.level, key, sample: i, items: [] };
      g.items.push(i); m.set(key, g);
    }
    return [...m.values()].sort((a, b) => (a.level === b.level ? b.items.length - a.items.length : a.level === "error" ? -1 : 1));
  }, [issues]);
  const where = (i: Issue) => `${i.sheet}${i.row ? ` row ${i.row}` : ""}${i.column ? ` · ${i.column}` : ""}`;
  return (
    <div style={{ marginTop: 10 }}>
      {groups.map((g) => {
        if (g.items.length <= 3) return g.items.map((i, k) => <div className="issue" key={g.key + k}><span className={`pill ${i.level === "error" ? "bad" : "warn"}`}>{i.level}</span><span className="mono">{where(i)}</span><span>{i.message}</span></div>);
        const isOpen = open.has(g.key);
        return (
          <div key={g.key}>
            <div className="issue"><span className={`pill ${g.level === "error" ? "bad" : "warn"}`}>{g.level}</span><span className="mono">{g.items.length}× {g.sample.sheet}</span>
              <span>{g.sample.message} <button className="btn sm" style={{ marginLeft: 6 }} onClick={() => setOpen((o) => { const n = new Set(o); n.has(g.key) ? n.delete(g.key) : n.add(g.key); return n; })}>{isOpen ? "Hide" : `Show all ${g.items.length}`}</button></span></div>
            {isOpen && <div style={{ maxHeight: 260, overflowY: "auto", borderLeft: "3px solid var(--line)", marginLeft: 8, paddingLeft: 10 }}>{g.items.map((i, k) => <div className="issue" key={k} style={{ gridTemplateColumns: "0 150px 1fr" }}><span /><span className="mono">{where(i)}</span><span>{i.message}</span></div>)}</div>}
          </div>
        );
      })}
    </div>
  );
}
