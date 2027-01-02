"use client";
import { useState } from "react";
import type { Announcement } from "@/lib/types";
import { fmtDate, useSpace } from "../shared";
import { type LiveVersion, api } from "./api";

export function Announce({ live, anns, onDone }: { live: LiveVersion | null; anns: Announcement[]; onDone: () => void }) {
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
