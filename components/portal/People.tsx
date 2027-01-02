"use client";
import { useEffect, useState } from "react";
import { DAYS, type Faculty, type PublicPayload, type Slot } from "@/lib/types";
import { TimetableGrid, DownloadButton, facultyName } from "../shared";

export function People({ payload, me, onCell, initial }: { payload: PublicPayload; me: Faculty | null; onCell: (s: Slot) => void; initial?: string }) {
  const data = payload.data!;
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<string[]>(me ? [me.id] : []);
  const [view, setView] = useState<string | null>(initial ?? null);
  useEffect(() => { if (initial) setView(initial); }, [initial]);
  const list = data.faculty.filter((f) => `${f.name} ${f.designation ?? ""} ${f.id} ${f.department ?? ""}`.toLowerCase().includes(q.toLowerCase())).sort((a, b) => a.name.localeCompare(b.name));
  const load = (id: string) => data.slots.filter((s) => s.facultyIds.includes(id)).length;
  const busy = new Set(data.slots.filter((s) => s.facultyIds.some((id) => sel.includes(id))).map((s) => `${s.day}|${s.period}`));
  const free = DAYS.map((d) => ({ d, periods: data.periods.filter((p) => !p.isBreak && !busy.has(`${d}|${p.number}`)).map((p) => p.number) }));
  const viewing = view ? data.faculty.find((f) => f.id === view) : null;
  return (
    <div className="grid two">
      <div className="card">
        <div className="row between"><h2>Faculty directory</h2><input type="search" placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: 200 }} /></div>
        <p className="muted small" style={{ margin: "4px 0 8px" }}>Tick people to find periods when all of them are free.</p>
        <div className="table-wrap">
          <table><thead><tr><th></th><th>Name</th><th>Load</th><th>Contact</th><th></th></tr></thead>
            <tbody>{list.map((f) => (
              <tr key={f.id}>
                <td><input type="checkbox" checked={sel.includes(f.id)} onChange={(e) => setSel(e.target.checked ? [...sel, f.id] : sel.filter((x) => x !== f.id))} title="Include in free-slot finder" /></td>
                <td><b>{f.name}</b><div className="muted small">{[f.id !== f.name ? f.id : "", f.department, f.designation, f.role !== "Faculty" ? f.role : "", f.onLeave ? "on leave" : ""].filter(Boolean).join(" · ")}</div></td>
                <td>{load(f.id)}/wk</td>
                <td className="small">{f.email ? <a href={`mailto:${f.email}`}>{f.email}</a> : <span className="muted">—</span>}{f.phone ? <div>{f.phone}</div> : null}</td>
                <td><button className="btn sm" onClick={() => setView(f.id)}>Timetable</button></td>
              </tr>
            ))}</tbody></table>
        </div>
      </div>
      <div className="stack">
        {viewing && (
          <div className="card">
            <div className="row between"><h2>{viewing.name}</h2><div className="row"><DownloadButton kind="faculty" id={viewing.id} label="Download" /><button className="btn sm" onClick={() => setView(null)}>Close</button></div></div>
            <TimetableGrid slots={data.slots.filter((s) => s.facultyIds.includes(viewing.id))} periods={data.periods} mode="faculty" onCell={onCell} />
          </div>
        )}
        <div className="card">
          <h2>Common free periods</h2>
          {sel.length === 0 ? <p className="muted">Nobody selected. Tick names in the directory.</p> : (
            <div className="table-wrap"><table><thead><tr><th>Day</th><th>Free for {sel.map((id) => facultyName(data, id).split(" ").slice(-1)[0]).join(", ")}</th></tr></thead>
              <tbody>{free.map((r) => <tr key={r.d}><td><b>{r.d}</b></td><td>{r.periods.length ? r.periods.map((p) => `P${p}`).join(", ") : <span className="muted">none</span>}</td></tr>)}</tbody></table></div>
          )}
        </div>
      </div>
    </div>
  );
}
