"use client";
import { useEffect, useState } from "react";
import type { Ack, Prefs } from "@/lib/types";
import { fmtDate, useSpace } from "../shared";
import { type LiveVersion } from "./api";

export function StudentsAdmin() {
  const { base } = useSpace();
  const [info, setInfo] = useState<any>(null); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<string | null>(null);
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
        <span className="muted small">{info?.ok && info.total ? `${info.total} students · ${info.batches.length} batches · ${info.builtIn ? `built-in list as of ${info.updatedAt} (upload a workbook to replace it)` : `uploaded ${fmtDate(info.updatedAt)}`}` : info?.error ? info.error : "No list yet."}</span>
      </div>
      {msg && <div className="notice small" style={{ marginTop: 8 }}>{msg}</div>}
    </div>
  );
}

export function People({ live, acks, prefs }: { live: LiveVersion | null; acks: Ack[]; prefs: Prefs[] }) {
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
