"use client";
// Department head's view: the whole department's timetable, its statistics, and
// one-click Excel downloads (one faculty member, or every faculty member in one file).
import { useEffect, useMemo, useState } from "react";
import { panelByPath, type DeptPanel as Panel } from "@/lib/dept";
import type { Dataset, PublicPayload, Slot } from "@/lib/types";
import { DAYS } from "@/lib/types";
import { slotBatches } from "@/lib/exportGrid";
import { SearchSelect } from "./SearchSelect";
import { Statistics } from "./Statistics";
import { ThemeToggle } from "./ThemeToggle";
import { SlotModal, SpaceCtx, TimetableGrid, facultyName, fmtDate, subjectTitle } from "./shared";

export function DeptPanel({ path, initial }: { path: string; initial: PublicPayload | null }) {
  const panel = panelByPath(path);
  if (!panel) return <div className="container"><div className="card empty"><h2>Unknown department</h2></div></div>;
  return <SpaceCtx.Provider value={{ base: "", admin: "/admin" }}><Inner panel={panel} initial={initial} /></SpaceCtx.Provider>;
}

function Inner({ panel, initial }: { panel: Panel; initial: PublicPayload | null }) {
  const [payload, setPayload] = useState<PublicPayload | null>(initial);
  const [sel, setSel] = useState<string>("");
  const [modal, setModal] = useState<Slot | null>(null);
  const [view, setView] = useState<"faculty" | "all" | "stats">("faculty");
  useEffect(() => { if (!initial) fetch("/api/timetable").then((r) => r.json()).then(setPayload).catch(() => {}); }, [initial]);
  const data = payload?.data ?? null;

  const dept = useMemo(() => {
    if (!data) return null;
    const faculty = data.faculty.filter((f) => f.department && panel.match.test(f.department.trim())).sort((a, b) => facultyName(data, a.id).localeCompare(facultyName(data, b.id)));
    const ids = new Set(faculty.map((f) => f.id));
    const slots = data.slots.filter((s) => s.facultyIds.some((id) => ids.has(id)));
    const rows = faculty.map((f) => { const mine = slots.filter((s) => s.facultyIds.includes(f.id)); return { id: f.id, name: facultyName(data, f.id), designation: f.designation, load: mine.length, courses: [...new Set(mine.map((s) => s.subjectCode))], sections: [...new Set(mine.flatMap((s) => slotBatches(s.batch)))], days: new Set(mine.map((s) => s.day)).size, labs: mine.filter((s) => s.type === "Lab").length }; });
    return { faculty, slots, rows, courses: new Set(slots.map((s) => s.subjectCode)).size, sections: new Set(slots.flatMap((s) => slotBatches(s.batch))).size, rooms: new Set(slots.map((s) => s.room)).size, avg: rows.length ? rows.reduce((a, r) => a + r.load, 0) / rows.length : 0 };
  }, [data, panel]);
  useEffect(() => { if (dept && !sel && dept.rows.length) setSel(dept.rows[0].id); }, [dept, sel]);

  if (!payload) return <div className="container"><div className="card muted">Loading the timetable…</div></div>;
  if (!data || !dept) return <div className="container"><div className="card empty"><h2>No timetable published yet</h2></div></div>;
  const current = dept.rows.find((r) => r.id === sel);
  const allHref = `/api/export?kind=faculty&id=all&dept=${encodeURIComponent(panel.dept)}`;

  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand"><div className="brand-mark">TT</div><div><h1 className="brand-title">{panel.title}</h1><div className="sub">Head of Department view · JUIT Timetable · version {payload.version?.id}{payload.version?.publishedAt ? `, ${fmtDate(payload.version.publishedAt)}` : ""}</div></div></div>
          <div className="topbar-actions">
            <a className="btn primary sm" href={allHref} download>⬇ All {panel.dept} faculty · one Excel file</a>
            <a className="btn sm" href="/">Open the portal</a>
          </div>
        </div>
      </header>
      <main id="main" className="container">
          <div className="grid stats" style={{ marginTop: 14 }}>
            <div className="stat"><div className="n">{dept.rows.length}</div><div className="l">faculty</div></div>
            <div className="stat"><div className="n">{dept.slots.length}</div><div className="l">periods / week</div></div>
            <div className="stat"><div className="n">{dept.avg.toFixed(1)}</div><div className="l">avg load / faculty</div></div>
            <div className="stat"><div className="n">{dept.courses}</div><div className="l">courses</div></div>
            <div className="stat"><div className="n">{dept.sections}</div><div className="l">sections taught</div></div>
            <div className="stat"><div className="n">{dept.rooms}</div><div className="l">rooms used</div></div>
          </div>
        <div className="tabs" style={{ marginTop: 16 }}>
          <button className={`tab ${view === "faculty" ? "active" : ""}`} onClick={() => setView("faculty")}>One faculty</button>
          <button className={`tab ${view === "all" ? "active" : ""}`} onClick={() => setView("all")}>Entire department</button>
          <button className={`tab ${view === "stats" ? "active" : ""}`} onClick={() => setView("stats")}>Statistics</button>
        </div>

        {view === "faculty" && (
          <div className="card">
            <div className="row between" style={{ flexWrap: "wrap", gap: 8 }}>
              <SearchSelect value={sel} onChange={setSel} width={320} placeholder="Search a faculty member…" ariaLabel="Faculty member" options={dept.rows.map((r) => ({ value: r.id, label: r.name !== r.id ? `${r.name} (${r.id})` : r.id, sub: `${r.load}/wk · ${r.courses.join(", ")}` }))} />
              {current && <a className="btn primary sm" href={`/api/export?kind=faculty&id=${encodeURIComponent(current.id)}`} download>⬇ Download {current.name}'s timetable</a>}
            </div>
            {current && <p className="muted small" style={{ margin: "8px 0 10px" }}>{current.load} periods a week on {current.days} days{current.labs ? ` (${current.labs} lab periods)` : ""} · {current.courses.map((c) => { const n = data.slots.find((s) => s.subjectCode === c && subjectTitle(c, s.subjectName))?.subjectName; return n ? `${c} ${n}` : c; }).join(" · ")} · sections {current.sections.join(", ") || "N/A"}</p>}
            {current && <TimetableGrid slots={dept.slots.filter((s) => s.facultyIds.includes(current.id))} periods={data.periods} mode="faculty" onCell={setModal} />}
          </div>
        )}

        {view === "all" && (
          <>
            <div className="card">
              <div className="row between" style={{ flexWrap: "wrap", gap: 8 }}><h2>Faculty of {panel.dept} · {dept.rows.length}</h2><a className="btn primary sm" href={allHref} download>⬇ All in one Excel file</a></div>
              <div className="table-wrap"><table className="plain">
                <thead><tr><th>Faculty</th><th>Code</th><th>Load/wk</th><th>Days</th><th>Courses</th><th>Sections</th><th></th></tr></thead>
                <tbody>{dept.rows.map((r) => <tr key={r.id}><td><b>{r.name}</b>{r.designation ? <div className="muted small">{r.designation}</div> : null}</td><td>{r.id}</td><td><b>{r.load}</b>{r.labs ? <span className="muted small"> ({r.labs} lab)</span> : null}</td><td>{r.days}</td><td className="small">{r.courses.join(", ")}</td><td className="small">{r.sections.join(", ")}</td><td className="row" style={{ gap: 4 }}><button className="btn sm" onClick={() => { setSel(r.id); setView("faculty"); window.scrollTo({ top: 0 }); }}>View</button><a className="btn sm" href={`/api/export?kind=faculty&id=${encodeURIComponent(r.id)}`} download>⬇ Excel</a></td></tr>)}</tbody>
              </table></div>
            </div>
            {dept.rows.map((r) => (
              <div className="card" key={r.id} id={`f-${r.id}`}>
                <div className="row between" style={{ flexWrap: "wrap", gap: 8 }}><h3 style={{ margin: 0 }}>{r.name}{r.name !== r.id ? ` · ${r.id}` : ""} <span className="muted small">· {r.load}/wk</span></h3><a className="btn sm" href={`/api/export?kind=faculty&id=${encodeURIComponent(r.id)}`} download>⬇ Excel</a></div>
                <TimetableGrid slots={dept.slots.filter((s) => s.facultyIds.includes(r.id))} periods={data.periods} mode="faculty" onCell={setModal} />
              </div>
            ))}
          </>
        )}

        {view === "stats" && <Statistics src={`/api/stats?dept=${encodeURIComponent(panel.dept)}`} heading={`${panel.dept} · load & statistics`} />}
      </main>
      {modal && <SlotModal slot={modal} data={data as Dataset} onClose={() => setModal(null)} />}
      <ThemeToggle />
      <footer className="container muted small" style={{ padding: "20px 16px 40px" }}>Jaypee University of Information Technology, Solan · Time Table Committee · {panel.title}. Days: {DAYS.join(", ")}.</footer>
    </>
  );
}
