"use client";
import { useEffect, useMemo, useState } from "react";
import { DAYS, type Day, type PublicPayload, type Slot } from "@/lib/types";
import { allSections, slotBatches } from "@/lib/exportGrid";
import { SearchSelect } from "../SearchSelect";
import { CardSkeleton, DownloadButton, TimetableGrid, changedKeys, facultyName, fmt12, fmtDate, nowHHMM, subjectTitle, todayDay, useSpace } from "../shared";
import { liveChangesOf } from "./helpers";

interface StudentsInfo {
  ok: boolean;
  error?: string;
  updatedAt?: string | null;
  builtIn?: boolean;
  total?: number;
  batches: { year: string; batch: string; students: number }[];
}

export function Sections({ payload, onCell, initial, onSectionChange }: { payload: PublicPayload; onCell: (s: Slot) => void; initial?: string; onSectionChange?: (sec: string) => void }) {
  const data = payload.data!;
  const sections = useMemo(() => allSections(data), [data]);
  const [sel, setSel] = useState(initial ?? sections[0]?.id ?? "");
  useEffect(() => { if (initial) setSel(initial); }, [initial]);
  const pickSection = (id: string) => { setSel(id); onSectionChange?.(id); };
  const slots = useMemo(() => data.slots.filter((s) => slotBatches(s.batch).includes(sel)), [data.slots, sel]);
  const changed = useMemo(() => changedKeys(liveChangesOf(payload)), [payload]);
  const info = sections.find((x) => x.id === sel);
  const sem = data.semesters.find((s) => s.name === info?.group.split(",")[0].trim());
  const groups = useMemo(() => [...new Set(sections.map((x) => x.group))], [sections]);
  const byCode = useMemo(() => groupByCode(slots), [slots]);

  if (sections.length === 0) {
    return <div className="card empty"><h2>No sections available</h2><p className="muted">No section batches were found in the published timetable.</p></div>;
  }

  return (
    <div className="card">
      <div className="card-head">
        <div>
          <h2>Section {sel}</h2>
          <p className="muted small" style={{ margin: "2px 0 0" }}>
            {info ? `${info.group} · ` : ""}{slots.length} classes a week · {sections.length} sections
          </p>
        </div>
        <div className="card-actions">
          <SearchSelect id="section-select" value={sel} onChange={pickSection} width="100%" placeholder="Search section, e.g. 26BT27" ariaLabel="Section"
            options={groups.flatMap((g) => sections.filter((x) => x.group === g).map((x) => ({ value: x.id, label: x.id, sub: `${x.load}/wk`, group: g })))} />
          <DownloadButton kind="section" id={sel} label="Download" />
          <button type="button" className="btn sm hide-sm" data-print-action onClick={() => window.print()}>Print</button>
        </div>
      </div>
      <TimetableGrid slots={slots} periods={data.periods} faculty={data.faculty} mode="class" changed={changed} onCell={onCell} />
      <details className="details-fold" style={{ marginTop: 14 }}>
        <summary>All subjects &amp; teachers ({byCode.length})</summary>
        <div className="table-wrap" style={{ marginTop: 10 }}>
          <table>
            <thead><tr><th>Course</th><th>Type</th><th>Teacher</th><th>/wk</th></tr></thead>
            <tbody>
              {byCode.map((g) => (
                <tr key={g.k}>
                  <td><b>{subjectTitle(g.code, g.name) || g.code}</b><div className="muted small">{g.code}</div></td>
                  <td>{g.type}</td>
                  <td>{g.fac.map((id) => facultyName(data, id)).join(", ") || "TBA"}</td>
                  <td>{g.n}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

function groupByCode(slots: Slot[]) {
  const m = new Map<string, { k: string; code: string; name: string; type: string; fac: string[]; n: number }>();
  for (const s of slots) { const k = `${s.subjectCode}|${s.type}`; const g = m.get(k) ?? { k, code: s.subjectCode, name: s.subjectName, type: s.type, fac: [], n: 0 }; g.n++; for (const f of s.facultyIds) if (!g.fac.includes(f)) g.fac.push(f); m.set(k, g); }
  return [...m.values()].sort((a, b) => a.code.localeCompare(b.code));
}

type RoomCat = "cr" | "lt" | "lab" | "tr" | "other";

function classifyRoom(room: string): { cat: RoomCat; label: string } {
  const u = room.toUpperCase();
  if (/^(DLC\/)?CR\d/.test(u)) return { cat: "cr", label: "Classroom" };
  if (/^(DLC\/)?LT\d/.test(u)) return { cat: "lt", label: "Lecture Theatre" };
  if (/^(CL|ECL)\d|LAB/.test(u)) return { cat: "lab", label: "Lab" };
  if (/^TR[-_]?\d/.test(u)) return { cat: "tr", label: "Tutorial Room" };
  if (/^CABIN/.test(u)) return { cat: "other", label: "Faculty Cabin" };
  return { cat: "other", label: "Room" };
}

function RoomTypeIcon({ cat }: { cat: RoomCat }) {
  if (cat === "lab") {
    return (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8M12 16v4" />
      </svg>
    );
  }
  if (cat === "lt") {
    return (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M22 10v6M2 10l10-5 10 5-10 5z" /><path d="M6 12v5c3 3 9 3 12 0v-5" />
      </svg>
    );
  }
  if (cat === "tr") {
    return (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
      </svg>
    );
  }
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H19a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H6.5a1 1 0 0 1 0-5H20" />
    </svg>
  );
}

const roomTokens = (room: string) => room.split(/[+;]/).map((x) => x.trim()).filter(Boolean);

export function Rooms({ payload, onCell, initial }: { payload: PublicPayload; onCell: (s: Slot) => void; initial?: string }) {
  const data = payload.data!;
  const allRawRooms = useMemo(() => [...new Set(data.slots.map((s) => s.room))].filter((r) => r && r !== "TBA").sort(), [data.slots]);
  const singleRooms = useMemo(
    () => [...new Set(allRawRooms.flatMap((r) => (/[+;]/.test(r) ? roomTokens(r) : [r])))].sort(),
    [allRawRooms],
  );
  const teachingPeriods = useMemo(() => data.periods.filter((p) => !p.isBreak), [data.periods]);
  const today = todayDay();
  const [day, setDay] = useState<Day>(() => today ?? "Mon");
  const [period, setPeriod] = useState<number>(() => {
    const now = nowHHMM();
    const live = teachingPeriods.find((p) => p.start <= now && p.end > now);
    return live?.number ?? teachingPeriods[0]?.number ?? 1;
  });
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<"all" | RoomCat>("all");
  const [showOccupied, setShowOccupied] = useState(false);
  const [room, setRoom] = useState<string | null>(initial ?? null);
  useEffect(() => { if (initial) setRoom(initial); }, [initial]);

  // Index busy rooms by day|period, expanding compound entries like "CR03;CR04".
  const occupancy = useMemo(() => {
    const map = new Map<string, Map<string, Slot[]>>();
    for (const s of data.slots) {
      const k = `${s.day}|${s.period}`;
      let byRoom = map.get(k);
      if (!byRoom) { byRoom = new Map(); map.set(k, byRoom); }
      for (const r of roomTokens(s.room)) {
        byRoom.set(r, [...(byRoom.get(r) ?? []), s]);
      }
    }
    return map;
  }, [data.slots]);

  const catCounts = useMemo(() => {
    const c: Record<RoomCat, number> = { cr: 0, lt: 0, lab: 0, tr: 0, other: 0 };
    for (const r of singleRooms) c[classifyRoom(r).cat]++;
    return c;
  }, [singleRooms]);

  const activeBusy = occupancy.get(`${day}|${period}`) ?? new Map<string, Slot[]>();
  const matchesFilter = (r: string) => {
    if (cat !== "all" && classifyRoom(r).cat !== cat) return false;
    if (q.trim() && !r.toLowerCase().includes(q.trim().toLowerCase())) return false;
    return true;
  };
  const emptyRooms = singleRooms.filter((r) => !activeBusy.has(r) && matchesFilter(r));
  const occupiedRooms = singleRooms.filter((r) => activeBusy.has(r) && matchesFilter(r));

  // Weekly schedule view for a selected room.
  const activeRoom = room ?? "";
  const roomSlots = useMemo(
    () => (activeRoom ? data.slots.filter((s) => s.room === activeRoom || roomTokens(s.room).includes(activeRoom)) : []),
    [data.slots, activeRoom],
  );
  const total = teachingPeriods.length * DAYS.length;
  const busyCount = new Set(roomSlots.map((s) => `${s.day}|${s.period}`)).size;

  if (allRawRooms.length === 0) {
    return <div className="card empty"><h2>No rooms scheduled</h2><p className="muted">No room allocations are present in the current timetable.</p></div>;
  }

  if (room) {
    return (
      <div className="card">
        <div className="card-head">
          <div className="row" style={{ gap: 10 }}>
            <button type="button" className="btn sm" onClick={() => setRoom(null)}>← Back to Empty Rooms</button>
            <div>
              <h2>Room {room}</h2>
              <p className="muted small" style={{ margin: "2px 0 0" }}>
                {classifyRoom(room).label} · {busyCount} of {total} weekly periods used
              </p>
            </div>
          </div>
          <div className="card-actions">
            <SearchSelect id="room-select" value={room} onChange={setRoom} width="100%" placeholder="Switch room…" ariaLabel="Room"
              options={allRawRooms.map((r) => ({ value: r, label: r, sub: `${data.slots.filter((s) => s.room === r).length}/wk` }))} />
            <span className="pill light hide-sm">{busyCount}/{total} used</span>
            <DownloadButton kind="room" id={room} label="Download" />
          </div>
        </div>
        <TimetableGrid slots={roomSlots} periods={data.periods} faculty={data.faculty} mode="room" changed={changedKeys(liveChangesOf(payload))} onCell={onCell} />
        <p className="muted small" style={{ marginTop: 10 }}>Empty cells show unscheduled periods in this room based on the published timetable.</p>
      </div>
    );
  }

  const firstPeriod = teachingPeriods[0];
  const lastPeriod = teachingPeriods[teachingPeriods.length - 1];

  return (
    <div className="stack" style={{ gap: 14 }}>
      <div className="card">
        <div className="card-head">
          <div>
            <div className="brand-eyebrow" style={{ marginBottom: 4 }}>Room Availability</div>
            <h2>Empty Rooms</h2>
          </div>
          <div style={{ width: "min(100%, 250px)" }}>
            <SearchSelect id="room-jump" value="" onChange={(v) => { if (v) setRoom(v); }} width="100%" placeholder="Open weekly room schedule…" ariaLabel="Jump to room schedule"
              options={allRawRooms.map((r) => ({ value: r, label: r, sub: `${data.slots.filter((s) => s.room === r).length}/wk` }))} />
          </div>
        </div>

        <div className="room-days" role="tablist" aria-label="Select day">
          {DAYS.map((d) => (
            <button key={d} type="button" role="tab" aria-selected={day === d} className={`room-day ${day === d ? "active" : ""} ${today === d ? "is-today" : ""}`} onClick={() => setDay(d)}>
              {d}
            </button>
          ))}
        </div>

        {firstPeriod && lastPeriod && (
          <div className="room-hours-card">
            <span className="room-hours-icon" aria-hidden="true">i</span>
            <div>
              <b>{day} · {fmt12(firstPeriod.start)} – {fmt12(lastPeriod.end)}</b>
              <div className="muted small">Pick a time below to see free rooms</div>
            </div>
          </div>
        )}

        <div className="room-times" role="tablist" aria-label="Select time slot">
          {teachingPeriods.map((p) => {
            const busyAt = occupancy.get(`${day}|${p.number}`);
            const freeCount = singleRooms.filter((r) => !busyAt?.has(r)).length;
            const active = period === p.number;
            return (
              <button key={p.number} type="button" role="tab" aria-selected={active} className={`room-time ${active ? "active" : ""}`} onClick={() => setPeriod(p.number)}>
                <span>{fmt12(p.start)}</span>
                <span className="room-time-count">{freeCount}</span>
              </button>
            );
          })}
        </div>

        <div className="room-filter-bar">
          <input type="search" aria-label="Search room number" placeholder="Search room (e.g. CR14, LT2, CL04)…" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="room-cats" role="group" aria-label="Room categories">
            <button type="button" className={`room-cat ${cat === "all" ? "active" : ""}`} onClick={() => setCat("all")}>All</button>
            {catCounts.cr > 0 && <button type="button" className={`room-cat ${cat === "cr" ? "active" : ""}`} onClick={() => setCat("cr")}>Classrooms</button>}
            {catCounts.lt > 0 && <button type="button" className={`room-cat ${cat === "lt" ? "active" : ""}`} onClick={() => setCat("lt")}>Lecture Halls</button>}
            {catCounts.lab > 0 && <button type="button" className={`room-cat ${cat === "lab" ? "active" : ""}`} onClick={() => setCat("lab")}>Labs</button>}
            {catCounts.tr > 0 && <button type="button" className={`room-cat ${cat === "tr" ? "active" : ""}`} onClick={() => setCat("tr")}>Tutorial Rooms</button>}
            {catCounts.other > 0 && <button type="button" className={`room-cat ${cat === "other" ? "active" : ""}`} onClick={() => setCat("other")}>Other</button>}
          </div>
        </div>

        <div className="room-status-head">
          <span className="room-avail-title"><i className="room-dot free" aria-hidden="true" /> {emptyRooms.length} Empty Room{emptyRooms.length === 1 ? "" : "s"} Available</span>
          <button type="button" className="room-occ-toggle" onClick={() => setShowOccupied((v) => !v)} aria-expanded={showOccupied}>
            {showOccupied ? "Hide" : "Show"} Occupied ({occupiedRooms.length}) {showOccupied ? "▲" : "▼"}
          </button>
        </div>

        {emptyRooms.length === 0 ? (
          <div className="notice info small" style={{ marginTop: 10 }}>No empty rooms match your current filter at this hour.</div>
        ) : (
          <div className="room-grid">
            {emptyRooms.map((r) => {
              const info = classifyRoom(r);
              return (
                <button key={r} type="button" className="room-tile" onClick={() => setRoom(r)}>
                  <div className="room-tile-top">
                    <b className="room-tile-name">{r}</b>
                    <span className={`room-tile-icon ${info.cat}`}><RoomTypeIcon cat={info.cat} /></span>
                  </div>
                  <div className="room-tile-sub">{info.label}</div>
                  <div className="room-tile-foot">
                    <span className="room-badge-free"><i className="room-dot free" aria-hidden="true" /> VACANT</span>
                    <span className="room-sched-cue">Schedule ›</span>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {showOccupied && occupiedRooms.length > 0 && (
          <div className="room-occ-section">
            <h3>Occupied rooms at {fmt12(teachingPeriods.find((p) => p.number === period)?.start)} ({day})</h3>
            <div className="room-grid">
              {occupiedRooms.map((r) => {
                const slotsHere = activeBusy.get(r) ?? [];
                const first = slotsHere[0];
                const info = classifyRoom(r);
                return (
                  <button key={r} type="button" className="room-tile occupied" onClick={() => (first ? onCell(first) : setRoom(r))}>
                    <div className="room-tile-top">
                      <b className="room-tile-name">{r}</b>
                      <span className={`room-tile-icon ${info.cat}`}><RoomTypeIcon cat={info.cat} /></span>
                    </div>
                    <div className="room-tile-sub">{first ? `${first.subjectCode}${first.facultyIds[0] ? ` · ${facultyName(data, first.facultyIds[0])}` : ""}` : info.label}</div>
                    <div className="room-tile-foot">
                      <span className="room-badge-busy">Occupied</span>
                      <span className="room-sched-cue">Details ›</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/** Student lists: tick one or more batches and download them as one Excel workbook. */
export function Students() {
  const { base, admin } = useSpace();
  const [info, setInfo] = useState<StudentsInfo | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [q, setQ] = useState("");
  useEffect(() => {
    fetch(`${base}/api/students?t=${Date.now()}`, { cache: "no-store" })
      .then((r) => r.json())
      .then(setInfo)
      .catch((e) => setInfo({ ok: false, error: e instanceof Error ? e.message : String(e), batches: [] }));
  }, [base]);

  const years = useMemo(() => {
    const m = new Map<string, { batch: string; students: number }[]>();
    for (const b of info?.batches ?? []) m.set(b.year, [...(m.get(b.year) ?? []), b]);
    return [...m];
  }, [info]);
  const toggle = (b: string) => setPicked((p) => { const n = new Set(p); n.has(b) ? n.delete(b) : n.add(b); return n; });
  const setMany = (bs: string[], on: boolean) => setPicked((p) => { const n = new Set(p); for (const b of bs) on ? n.add(b) : n.delete(b); return n; });
  const count = (info?.batches ?? []).filter((b) => picked.has(b.batch)).reduce((a, b) => a + b.students, 0);
  const sel = [...picked].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const href = `${base}/api/students?batches=${encodeURIComponent(sel.join(","))}`;
  const match = (b: string) => !q || b.toLowerCase().includes(q.toLowerCase());
  const anyBatchMatched = years.some(([, bs]) => bs.some((b) => match(b.batch)));

  if (!info) return <CardSkeleton rows={3} />;
  return (
    <div className="card">
      <div className="card-head">
        <div>
          <h2>Students by batch</h2>
          <p className="muted small" style={{ margin: "4px 0 0" }}>
            Tick the batches you need — one Excel file with a sheet per batch (enrollment no, name, email)
            {info.total ? ` · ${info.total.toLocaleString("en-IN")} students in ${info.batches.length} batches` : ""}
            {info.updatedAt ? ` · list ${info.builtIn ? "as of" : "updated"} ${info.builtIn ? info.updatedAt : fmtDate(info.updatedAt)}` : ""}.
          </p>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <input type="search" aria-label="Filter student batches" placeholder="Filter batches…" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: "min(100%, 190px)" }} />
          <a className={`btn sm primary ${sel.length ? "" : "disabled"}`} href={sel.length ? href : undefined} download data-export={sel.length ? "students" : undefined} data-export-id={sel.join(",")} aria-disabled={!sel.length} onClick={(e) => { if (!sel.length) e.preventDefault(); }}>
            ⬇ Download {sel.length ? `${sel.length} batch${sel.length === 1 ? "" : "es"} · ${count} students` : "— pick batches"}
          </a>
          {sel.length > 0 && <button type="button" className="btn sm" onClick={() => setPicked(new Set())}>Clear</button>}
        </div>
      </div>
      {!info.ok && <div className="notice bad small" style={{ marginTop: 10 }}>{info.error}</div>}
      {info.ok && info.batches.length === 0 && <div className="notice small" style={{ marginTop: 10 }}>No student list has been uploaded yet. TTC: open <a href={admin}>Admin → People → Student lists by batch</a> and upload the batch workbook once; the batches appear here immediately.</div>}
      {info.ok && info.batches.length > 0 && !anyBatchMatched && (
        <div className="notice info small" style={{ marginTop: 12 }}>No batches match “{q}”.</div>
      )}
      {years.map(([year, bs]) => {
        const shown = bs.filter((b) => match(b.batch));
        if (!shown.length) return null;
        const allOn = shown.every((b) => picked.has(b.batch));
        return (
          <div key={year} style={{ marginTop: 18 }}>
            <div className="card-head" style={{ marginBottom: 8 }}>
              <h3 style={{ margin: 0 }}>{year} <span className="muted small">· {bs.length} batches · {bs.reduce((a, b) => a + b.students, 0)} students</span></h3>
              <button type="button" className="btn sm" onClick={() => setMany(shown.map((b) => b.batch), !allOn)}>{allOn ? "Unselect all" : "Select all"}</button>
            </div>
            <div className="batch-grid">
              {shown.map((b) => <label key={b.batch} className={`batch ${picked.has(b.batch) ? "on" : ""}`}><input type="checkbox" checked={picked.has(b.batch)} onChange={() => toggle(b.batch)} /><b>{b.batch}</b><span className="muted small">{b.students}</span></label>)}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** Who teaches what: pick a course by code or name and see every faculty member taking it, with their sections, rooms and periods. */
export function Courses({ payload, onCell, onFaculty, initial }: { payload: PublicPayload; onCell: (s: Slot) => void; onFaculty: (id: string) => void; initial?: string }) {
  const data = payload.data!;
  const courses = useMemo(() => {
    const m = new Map<string, { code: string; name: string; semesters: Set<string>; slots: Slot[] }>();
    for (const s of data.slots) { const e = m.get(s.subjectCode) ?? { code: s.subjectCode, name: s.subjectName, semesters: new Set(), slots: [] }; e.semesters.add(s.semester); e.slots.push(s); if (!subjectTitle(e.code, e.name) && subjectTitle(s.subjectCode, s.subjectName)) e.name = s.subjectName; m.set(s.subjectCode, e); }
    return [...m.values()].sort((a, b) => a.code.localeCompare(b.code));
  }, [data]);
  const [code, setCode] = useState(initial ?? courses[0]?.code ?? "");
  useEffect(() => { if (initial) setCode(initial); }, [initial]);
  const course = courses.find((c) => c.code === code);
  const byFaculty = useMemo(() => {
    const m = new Map<string, Slot[]>();
    for (const s of course?.slots ?? []) for (const id of s.facultyIds) m.set(id, [...(m.get(id) ?? []), s]);
    return [...m].map(([id, ss]) => ({ id, name: facultyName(data, id), dept: data.faculty.find((f) => f.id === id)?.department, slots: ss })).sort((a, b) => b.slots.length - a.slots.length || a.name.localeCompare(b.name));
  }, [course, data]);
  const options = useMemo(
    () => courses.map((c) => ({ value: c.code, label: `${c.code}${subjectTitle(c.code, c.name) ? " · " + c.name : ""}`, sub: `${[...c.semesters].join(", ")} · ${new Set(c.slots.flatMap((s) => s.facultyIds)).size} faculty`, group: [...c.semesters][0] })),
    [courses],
  );

  if (courses.length === 0) {
    return <div className="card empty"><h2>No courses found</h2><p className="muted">Courses will appear once a semester timetable is published.</p></div>;
  }

  return (
    <div className="card">
      <div className="card-head">
        <div>
          <h2>Who teaches a course</h2>
          <p className="muted small" style={{ margin: "2px 0 0" }}>{courses.length} active course{courses.length === 1 ? "" : "s"} in the current timetable</p>
        </div>
        <SearchSelect id="course-select" value={code} onChange={setCode} width="min(100%, 360px)" placeholder="Search by course code or name…" ariaLabel="Course" options={options} />
      </div>
      {course && (
        <>
          <p className="muted small" style={{ margin: "10px 0 12px" }}><b>{course.code}</b>{subjectTitle(course.code, course.name) ? ` — ${course.name}` : ""} · {[...course.semesters].join(", ")} · {course.slots.length} periods/week · {byFaculty.length} faculty</p>
          {byFaculty.length === 0 && <div className="notice info small">No faculty assigned yet (TBA).</div>}
          <div className="grid cards">
            {byFaculty.map((f) => {
              const types = [...new Set(f.slots.map((s) => s.type))];
              const sections = [...new Set(f.slots.flatMap((s) => slotBatches(s.batch)))];
              const rooms = [...new Set(f.slots.map((s) => s.room))];
              return (
                <div key={f.id} className="person">
                  <div className="row between"><div><b>{f.name}</b>{f.name !== f.id && <span className="muted small"> · {f.id}</span>}{f.dept && <div className="muted small">{f.dept}</div>}</div><span className="pill info">{f.slots.length}/wk</span></div>
                  <div className="small" style={{ marginTop: 6 }}>{types.map((t) => <span key={t} className="pill light" style={{ marginRight: 4 }}>{t}</span>)}</div>
                  <div className="muted small" style={{ marginTop: 6 }}>Sections: {sections.length ? sections.join(", ") : "—"}</div>
                  <div className="muted small">Rooms: {rooms.join(", ")}</div>
                  <div className="small" style={{ marginTop: 6 }}>{f.slots.slice().sort((a, b) => DAYS.indexOf(a.day) - DAYS.indexOf(b.day) || a.period - b.period).map((s) => <button key={s.key} type="button" className="linkish" onClick={() => onCell(s)}>{s.day} P{s.period}</button>)}</div>
                  <div style={{ marginTop: 8 }}><button type="button" className="btn sm" onClick={() => onFaculty(f.id)}>Full timetable</button></div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
