"use client";
import { useState } from "react";
import type { Change, Faculty, PublicPayload } from "@/lib/types";
import { fmtDate } from "../shared";
import { audienceIncludes } from "./util";

export function Alerts({ payload, me, seen, seenAt }: { payload: PublicPayload; me: Faculty | null; seen: Set<number>; seenAt: Map<number, string> }) {
  const [filter, setFilter] = useState<"mine" | "all">(me ? "mine" : "all");
  const anns = payload.announcements.filter((a) => filter === "all" || audienceIncludes(a, me, payload));
  const pubs = payload.recentPublishes.map((p) => ({ ...p, shown: filter === "mine" && me ? p.changes.filter((c) => c.affectedFacultyIds.includes(me.id)) : p.changes })).filter((p) => p.changes.length === 0 || p.shown.length > 0 || filter === "all");
  return (
    <div className="stack">
      <div className="row between">
        <h2>Alerts</h2>
        <div className="tabs" style={{ margin: 0 }}>
          <button className={`tab ${filter === "mine" ? "active" : ""}`} onClick={() => setFilter("mine")} disabled={!me}>Mine</button>
          <button className={`tab ${filter === "all" ? "active" : ""}`} onClick={() => setFilter("all")}>Department-wide</button>
        </div>
      </div>
      {anns.map((a) => (
        <div key={"a" + a.id} className="alert-group">
          <div className="alert-head"><b>Announcement · {a.title}</b><span className="muted small">{fmtDate(a.createdAt)}</span></div>
          <div className="alert-item" style={{ whiteSpace: "pre-wrap" }}>{a.body}</div>
        </div>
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
      {anns.length === 0 && pubs.length === 0 && <div className="card empty"><div className="empty-art">✓</div><p className="muted">Nothing here yet. Changes to your classes and office announcements will appear here.</p></div>}
    </div>
  );
}

const CHANGE_LABEL: Record<Change["type"], string> = { added: "New", removed: "Removed", moved: "Moved", reassigned: "Reassigned", room_changed: "Room", details_changed: "Details", grid_changed: "Timing" };
export function ChangeRow({ c, mine }: { c: Change; mine?: boolean }) {
  return <div className={`alert-item ${mine ? "mine" : ""}`}><span className={`chg ${c.type}`}>{CHANGE_LABEL[c.type]}</span><span>{c.text}</span></div>;
}
