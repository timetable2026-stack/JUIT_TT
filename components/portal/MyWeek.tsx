"use client";
import type { Faculty, PublicPayload, Slot } from "@/lib/types";
import { TimetableGrid, changedKeys, DownloadButton } from "../shared";
import { liveChangesOf } from "./util";

export function MyWeek({ me, slots, payload, onCell }: { me: Faculty; slots: Slot[]; payload: PublicPayload; onCell: (s: Slot) => void }) {
  const changed = changedKeys(liveChangesOf(payload).filter((c) => c.affectedFacultyIds.includes(me.id)));
  return (
    <div className="card">
      <div className="row between">
        <h2>{me.name} — weekly timetable</h2>
        <div className="row"><span className="muted small">{slots.length} periods{changed.size > 0 ? ` · ${changed.size} changed in the latest publish (outlined)` : ""}</span><DownloadButton kind="faculty" id={me.id} label="Download my timetable" /></div>
      </div>
      <TimetableGrid slots={slots} periods={payload.data!.periods} mode="faculty" changed={changed} onCell={onCell} />
      <p className="muted small" style={{ marginTop: 8 }}>Tap a class for room, co-faculty and notes. Blue = lecture, green = lab, amber = tutorial. The download has the same grid plus the TTC's one-row “Faculty view” format.</p>
    </div>
  );
}
