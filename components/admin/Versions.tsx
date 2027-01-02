"use client";
import { useState } from "react";
import { fmtDate, useSpace } from "../shared";
import { type VersionRow, api } from "./api";

export function Versions({ versions, onDone }: { versions: VersionRow[]; onDone: () => void }) {
  const { base } = useSpace();
  const [busy, setBusy] = useState<number | null>(null);
  const [confirmId, setConfirmId] = useState<number | null>(null);
  const rollback = async (v: VersionRow) => {
    setBusy(v.id);
    try { await api(`${base}/api/admin/rollback`, { method: "POST", body: JSON.stringify({ versionId: v.id }) }); onDone(); } catch (e: any) { alert(e.message); } finally { setBusy(null); setConfirmId(null); }
  };
  return (
    <div className="card">
      <h2>Versions</h2>
      <p className="muted small">Every upload is kept. Rolling back republishes an older version as a new one, so the portal, alerts and emails stay consistent.</p>
      <div className="table-wrap"><table><thead><tr><th>#</th><th>Status</th><th>File</th><th>Uploaded</th><th>Published</th><th>Slots</th><th>Changes</th><th>Note</th><th></th></tr></thead>
        <tbody>{versions.map((v) => <tr key={v.id}><td><b>{v.id}</b></td><td><span className={`pill ${v.status === "published" ? "good" : v.status === "draft" ? "warn" : "light"}`}>{v.status}</span></td><td className="small">{v.fileName}</td><td className="small">{fmtDate(v.createdAt)}</td><td className="small">{v.publishedAt ? fmtDate(v.publishedAt) : "—"}</td><td>{v.summary.slots}</td><td>{v.summary.changes}</td><td className="small">{v.note}</td>
          <td>{v.status === "superseded" && (confirmId === v.id ? <span className="row"><button className="btn sm danger" disabled={busy === v.id} onClick={() => rollback(v)}>Confirm</button><button className="btn sm" onClick={() => setConfirmId(null)}>Cancel</button></span> : <button className="btn sm" onClick={() => setConfirmId(v.id)}>Roll back to this</button>)}</td></tr>)}</tbody></table></div>
    </div>
  );
}
