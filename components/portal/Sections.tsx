"use client";
import { useEffect, useMemo, useState } from "react";
import type { PublicPayload, Slot } from "@/lib/types";
import { allSections } from "@/lib/exportGrid";
import { slotBatches } from "@/lib/slotIndex";
import { SearchSelect } from "../SearchSelect";
import { TimetableGrid, changedKeys, DownloadButton, facultyName, subjectTitle } from "../shared";
import { liveChangesOf, groupByCode } from "./util";

export function Sections({ payload, onCell, initial }: { payload: PublicPayload; onCell: (s: Slot) => void; initial?: string }) {
  const data = payload.data!;
  const sections = useMemo(() => allSections(data), [data]);
  const [sel, setSel] = useState(initial ?? sections[0]?.id ?? "");
  useEffect(() => { if (initial) setSel(initial); }, [initial]);
  const slots = data.slots.filter((s) => slotBatches(s.batch).includes(sel));
  const changed = changedKeys(liveChangesOf(payload));
  const info = sections.find((x) => x.id === sel);
  const sem = data.semesters.find((s) => s.name === info?.group.split(",")[0].trim());
  const groups = [...new Set(sections.map((x) => x.group))];
  return (
    <div className="card">
      <div className="row between">
        <h2>Section timetable</h2>
        <div className="row">
          <SearchSelect id="section-select" value={sel} onChange={setSel} width={240} placeholder="Search section, e.g. 26BT27" ariaLabel="Section"
            options={groups.flatMap((g) => sections.filter((x) => x.group === g).map((x) => ({ value: x.id, label: x.id, sub: `${x.load}/wk`, group: g })))} />
          <DownloadButton kind="section" id={sel} label="Download" />
          <button className="btn sm" data-print-action onClick={() => window.print()}>Print</button>
        </div>
      </div>
      <p className="muted small">Section <b>{sel}</b>{info ? ` · ${info.group}` : ""}{sem ? ` · ${sem.startDate} to ${sem.endDate}${sem.examWindow ? ` · Exams ${sem.examWindow}` : ""}` : ""} · {slots.length} periods/week. Where several electives run in one slot, each is shown; students take one.</p>
      <TimetableGrid slots={slots} periods={data.periods} mode="class" changed={changed} onCell={onCell} />
      <div className="table-wrap" style={{ marginTop: 12 }}>
        <table><thead><tr><th>Code</th><th>Course</th><th>Type</th><th>Faculty</th><th>Per week</th></tr></thead>
          <tbody>{groupByCode(slots).map((g) => <tr key={g.k}><td><b>{g.code}</b></td><td>{subjectTitle(g.code, g.name)}</td><td>{g.type}</td><td>{g.fac.map((id) => facultyName(data, id)).join(", ")}</td><td>{g.n}</td></tr>)}</tbody></table>
      </div>
    </div>
  );
}
