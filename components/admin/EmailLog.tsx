"use client";
import { useState } from "react";
import type { EmailLogEntry } from "@/lib/types";
import { fmtDate } from "../shared";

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
