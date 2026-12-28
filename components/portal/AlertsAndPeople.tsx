"use client";
import { useEffect, useMemo, useState } from "react";
import { DAYS, type Change, type Faculty, type PublicPayload, type Slot } from "@/lib/types";
import { DownloadButton, TimetableGrid, facultyName, fmtDate } from "../shared";
import { audienceIncludes } from "./helpers";

export function Alerts({ payload, me, seen, seenAt }: { payload: PublicPayload; me: Faculty | null; seen: Set<number>; seenAt: Map<number, string> }) {
  const [filter, setFilter] = useState<"mine" | "all">(me ? "mine" : "all");
  const anns = payload.announcements.filter((a) => filter === "all" || audienceIncludes(a, me, payload));
  const pubs = payload.recentPublishes
    .map((p) => ({ ...p, shown: filter === "mine" && me ? p.changes.filter((c) => c.affectedFacultyIds.includes(me.id)) : p.changes }))
    .filter((p) => p.changes.length === 0 || p.shown.length > 0 || filter === "all");
  return (
    <div className="stack" style={{ gap: 14 }}>
      <div className="card-head" style={{ marginBottom: 2 }}>
        <h2>Alerts</h2>
        <div className="tabs" role="tablist" aria-label="Alert scope" style={{ margin: 0 }}>
          <button type="button" role="tab" aria-selected={filter === "mine"} className={`tab ${filter === "mine" ? "active" : ""}`} onClick={() => setFilter("mine")} disabled={!me}>Mine</button>
          <button type="button" role="tab" aria-selected={filter === "all"} className={`tab ${filter === "all" ? "active" : ""}`} onClick={() => setFilter("all")}>Department-wide</button>
        </div>
      </div>
      {anns.map((a) => (
        <details key={`a${a.id}`} className="alert-group" open={a.body.length <= 260}>
          <summary className="alert-head" style={{ cursor: "pointer" }}>
            <b>Announcement · {a.title}</b>
            <span className="muted small">{fmtDate(a.createdAt)}</span>
          </summary>
          <div className="alert-item" style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", lineHeight: 1.6 }}>{a.body}</div>
        </details>
      ))}
      {pubs.map((p) => {
        const mineAffected = me && (p.changes.length === 0 || p.changes.some((c) => c.affectedFacultyIds.includes(me.id)));
        return (
          <div key={p.id} className="alert-group">
            <div className="alert-head">
              <div><b>Timetable version {p.id}</b> <span className="muted small">· {fmtDate(p.publishedAt)} · {p.changes.length === 0 ? "first publish of the semester" : `${p.changes.length} change${p.changes.length > 1 ? "s" : ""}${filter === "mine" ? `, ${p.shown.length} affecting you` : ""}`}</span></div>
              {me && mineAffected && (seen.has(p.id) ? <span className="pill good" title="Marked automatically when you opened your timetable">✓ Seen · {fmtDate(seenAt.get(p.id) ?? "")}</span> : <span className="pill warn">Marking as seen…</span>)}
            </div>
            {p.note && <div className="alert-note"><b>TTC note:</b> {p.note}</div>}
            {p.shown.slice(0, 60).map((c) => <ChangeRow key={c.id} c={c} mine={!!me && c.affectedFacultyIds.includes(me.id)} />)}
            {p.shown.length > 60 && <div className="alert-item muted small">…and {p.shown.length - 60} more.</div>}
          </div>
        );
      })}
      {anns.length === 0 && pubs.length === 0 && (
        <div className="card empty">
          <div className="empty-art">✓</div>
          <h2>No alerts yet</h2>
          <p className="muted">Changes to classes and Time Table Committee announcements will appear here.</p>
        </div>
      )}
    </div>
  );
}

const CHANGE_LABEL: Record<Change["type"], string> = { added: "New", removed: "Removed", moved: "Moved", reassigned: "Reassigned", room_changed: "Room", details_changed: "Details", grid_changed: "Timing" };
export function ChangeRow({ c, mine }: { c: Change; mine?: boolean }) {
  return <div className={`alert-item ${mine ? "mine" : ""}`}><span className={`chg ${c.type}`}>{CHANGE_LABEL[c.type]}</span><span style={{ overflowWrap: "anywhere" }}>{c.text}</span></div>;
}

export function People({ payload, me, onCell, initial }: { payload: PublicPayload; me: Faculty | null; onCell: (s: Slot) => void; initial?: string }) {
  const data = payload.data!;
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<string[]>(me ? [me.id] : []);
  const [view, setView] = useState<string | null>(initial ?? null);
  useEffect(() => { if (initial) setView(initial); }, [initial]);
  const list = useMemo(
    () => data.faculty.filter((f) => `${f.name} ${f.designation ?? ""} ${f.id} ${f.department ?? ""}`.toLowerCase().includes(q.toLowerCase())).sort((a, b) => a.name.localeCompare(b.name)),
    [data.faculty, q],
  );
  const loadMap = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of data.slots) for (const id of s.facultyIds) m.set(id, (m.get(id) ?? 0) + 1);
    return m;
  }, [data.slots]);
  const busy = useMemo(
    () => new Set(data.slots.filter((s) => s.facultyIds.some((id) => sel.includes(id))).map((s) => `${s.day}|${s.period}`)),
    [data.slots, sel],
  );
  const free = useMemo(
    () => DAYS.map((d) => ({ d, periods: data.periods.filter((p) => !p.isBreak && !busy.has(`${d}|${p.number}`)).map((p) => p.number) })),
    [data.periods, busy],
  );
  const viewing = view ? data.faculty.find((f) => f.id === view) : null;
  return (
    <div className="stack" style={{ gap: 14 }}>
      {viewing && (
        <div className="card">
          <div className="card-head">
            <h2>{viewing.name}</h2>
            <div className="row">
              <DownloadButton kind="faculty" id={viewing.id} label="Download" />
              <button type="button" className="btn sm" onClick={() => setView(null)}>Close</button>
            </div>
          </div>
          <TimetableGrid slots={data.slots.filter((s) => s.facultyIds.includes(viewing.id))} periods={data.periods} faculty={data.faculty} mode="faculty" onCell={onCell} />
        </div>
      )}
      <div className="people-grid">
        <div className="card">
          <div className="card-head">
            <h2>Faculty directory ({list.length})</h2>
            <input type="search" aria-label="Search faculty directory" placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: 200 }} />
          </div>
          <p className="muted small" style={{ margin: "0 0 12px" }}>Tick people to find periods when all of them are free.</p>
          <div className="table-wrap">
            <table>
              <thead><tr><th></th><th>Name</th><th>Load</th><th>Contact</th><th className="people-action">Schedule</th></tr></thead>
              <tbody>
                {list.length === 0 && <tr><td colSpan={5} className="muted small">No faculty match “{q}”.</td></tr>}
                {list.map((f) => (
                  <tr key={f.id}>
                    <td><input type="checkbox" aria-label={`Select ${f.name} for common free slots`} checked={sel.includes(f.id)} onChange={(e) => setSel(e.target.checked ? [...sel, f.id] : sel.filter((x) => x !== f.id))} /></td>
                    <td><b>{f.name}</b><div className="muted small">{[f.id !== f.name ? f.id : "", f.department, f.designation, f.role !== "Faculty" ? f.role : "", f.onLeave ? "on leave" : ""].filter(Boolean).join(" · ")}</div></td>
                    <td style={{ whiteSpace: "nowrap" }}>{loadMap.get(f.id) ?? 0}/wk</td>
                    <td className="small people-contact">{f.email ? <a href={`mailto:${f.email}`}>{f.email}</a> : <span className="muted">—</span>}{f.phone ? <div>{f.phone}</div> : null}</td>
                    <td className="people-action"><button type="button" className="btn sm" onClick={() => setView(f.id)}>Timetable</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <div className="card">
          <div className="card-head">
            <h2>Common free periods</h2>
            {sel.length > 0 && <button type="button" className="btn sm" onClick={() => setSel([])}>Clear ({sel.length})</button>}
          </div>
          {sel.length === 0 ? <p className="muted" style={{ margin: 0 }}>Nobody selected. Tick names in the directory to find overlapping free slots.</p> : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>Day</th><th>Free for {sel.map((id) => facultyName(data, id).split(" ").slice(-1)[0]).join(", ")}</th></tr></thead>
                <tbody>{free.map((r) => <tr key={r.d}><td><b>{r.d}</b></td><td>{r.periods.length ? r.periods.map((p) => `P${p}`).join(", ") : <span className="muted">none</span>}</td></tr>)}</tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
