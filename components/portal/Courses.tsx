"use client";
import { useEffect, useMemo, useState } from "react";
import { DAYS, type PublicPayload, type Slot } from "@/lib/types";
import { slotBatches } from "@/lib/slotIndex";
import { SearchSelect } from "../SearchSelect";
import { facultyName, subjectTitle } from "../shared";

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
  const options = courses.map((c) => ({ value: c.code, label: `${c.code}${subjectTitle(c.code, c.name) ? " · " + c.name : ""}`, sub: `${[...c.semesters].join(", ")} · ${new Set(c.slots.flatMap((s) => s.facultyIds)).size} faculty`, group: [...c.semesters][0] }));
  return (
    <div className="card">
      <div className="row between" style={{ flexWrap: "wrap", gap: 8 }}>
        <h2>Who teaches a course</h2>
        <SearchSelect id="course-select" value={code} onChange={setCode} width={360} placeholder="Search by course code or name…" ariaLabel="Course" options={options} />
      </div>
      {course && (
        <>
          <p className="muted small" style={{ margin: "6px 0 12px" }}><b>{course.code}</b>{subjectTitle(course.code, course.name) ? ` — ${course.name}` : ""} · {[...course.semesters].join(", ")} · {course.slots.length} periods/week · {byFaculty.length} faculty</p>
          {byFaculty.length === 0 && <div className="muted small">No faculty assigned yet (TBA).</div>}
          <div className="grid cards">
            {byFaculty.map((f) => {
              const types = [...new Set(f.slots.map((s) => s.type))];
              const sections = [...new Set(f.slots.flatMap((s) => slotBatches(s.batch)))];
              const rooms = [...new Set(f.slots.map((s) => s.room))];
              return (
                <div key={f.id} className="person">
                  <div className="row between"><div><b>{f.name}</b>{f.name !== f.id && <span className="muted small"> · {f.id}</span>}{f.dept && <div className="muted small">{f.dept}</div>}</div><span className="pill info">{f.slots.length}/wk</span></div>
                  <div className="small" style={{ marginTop: 6 }}>{types.map((t) => <span key={t} className={`pill light`} style={{ marginRight: 4 }}>{t}</span>)}</div>
                  <div className="muted small" style={{ marginTop: 6 }}>Sections: {sections.length ? sections.join(", ") : "—"}</div>
                  <div className="muted small">Rooms: {rooms.join(", ")}</div>
                  <div className="small" style={{ marginTop: 6 }}>{f.slots.slice().sort((a, b) => DAYS.indexOf(a.day) - DAYS.indexOf(b.day) || a.period - b.period).map((s) => <button key={s.key} className="linkish" onClick={() => onCell(s)}>{s.day} P{s.period}</button>)}</div>
                  <div style={{ marginTop: 8 }}><button className="btn sm" onClick={() => onFaculty(f.id)}>Full timetable</button></div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
