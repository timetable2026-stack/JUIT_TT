"use client";
import { useEffect, useState } from "react";
import type { Ack } from "@/lib/types";
import { SearchSelect } from "../SearchSelect";
import { fmtDate, useSpace } from "../shared";
import { type VersionRow, type LiveVersion, api } from "./api";

export function Reach({ live, versions, acks, onDone }: { live: LiveVersion | null; versions: VersionRow[]; acks: Ack[]; onDone: () => void }) {
  const { base } = useSpace();
  const pubs = versions.filter((v) => v.status !== "draft");
  const [sel, setSel] = useState(pubs[0]?.id ?? 0);
  const [older, setOlder] = useState<Record<number, Pick<LiveVersion, "id" | "changes" | "faculty">>>({});
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<string | null>(null);
  const v = sel === live?.id ? live : older[sel];
  useEffect(() => {
    if (!sel || v) return;
    api<LiveVersion>(`${base}/api/admin/versions?id=${sel}&part=reach`).then((r) => setOlder((o) => ({ ...o, [r.id]: r }))).catch((e) => setMsg(e.message));
  }, [sel, v, base]);
  if (pubs.length && !v) return <div className="card muted">{msg ?? `Loading version ${sel}…`}</div>;
  if (!v) return <div className="card muted">Nothing published yet.</div>;
  const affected = v.changes.length === 0 ? v.faculty : v.faculty.filter((f) => v.changes.some((c) => c.affectedFacultyIds.includes(f.id)));
  const seen = new Set(acks.filter((a) => a.versionId === v.id).map((a) => a.facultyId));
  const unseen = affected.filter((f) => !seen.has(f.id));
  const resend = async () => { setBusy(true); setMsg(null); try { const r = await api<any>(`${base}/api/admin/resend`, { method: "POST", body: JSON.stringify({ versionId: v.id }) }); setMsg(`Reminder: ${r.sent} sent, ${r.skipped} skipped, ${r.failed} failed of ${r.recipients}.`); onDone(); } catch (e: any) { setMsg(e.message); } finally { setBusy(false); } };
  return (
    <div className="card">
      <div className="row between"><h2>Who has seen version {v.id}</h2><SearchSelect value={String(sel)} onChange={(v) => setSel(Number(v))} width={300} placeholder="Search version…" ariaLabel="Version" options={pubs.map((p) => ({ value: String(p.id), label: `Version ${p.id}`, sub: `${fmtDate(p.publishedAt)} · ${p.summary.changes} changes` }))} /></div>
      <div className="grid stats" style={{ margin: "10px 0" }}><div className="stat"><div className="n">{affected.length}</div><div className="l">faculty affected</div></div><div className="stat"><div className="n">{affected.length - unseen.length}</div><div className="l">marked as seen</div></div><div className="stat"><div className="n">{unseen.length}</div><div className="l">not yet seen</div></div></div>
      <div className="row"><button className="btn primary" disabled={busy || unseen.length === 0} onClick={resend}>{busy ? "Sending…" : `Re-email the ${unseen.length} who have not seen it`}</button>{msg && <span className="small">{msg}</span>}</div>
      <div className="table-wrap" style={{ marginTop: 12 }}><table><thead><tr><th>Name</th><th>Email</th><th>Status</th><th>Seen at</th></tr></thead>
        <tbody>{affected.sort((a, b) => Number(seen.has(a.id)) - Number(seen.has(b.id)) || a.name.localeCompare(b.name)).map((f) => { const a = acks.find((x) => x.versionId === v.id && x.facultyId === f.id); return <tr key={f.id}><td><b>{f.name}</b></td><td className="small">{f.email || <span className="muted">—</span>}</td><td>{a ? <span className="pill good">Seen</span> : <span className="pill warn">Not seen</span>}</td><td className="small">{a ? fmtDate(a.seenAt) : "—"}</td></tr>; })}</tbody></table></div>
    </div>
  );
}
