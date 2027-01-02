"use client";
import { useEffect, useMemo, useState } from "react";
import { DAYS, type PublicPayload, type Slot } from "@/lib/types";
import { SearchSelect } from "../SearchSelect";
import { TimetableGrid, changedKeys, DownloadButton } from "../shared";
import { liveChangesOf } from "./util";

export function Rooms({ payload, onCell, initial }: { payload: PublicPayload; onCell: (s: Slot) => void; initial?: string }) {
  const data = payload.data!;
  const rooms = useMemo(() => [...new Set(data.slots.map((s) => s.room))].sort(), [data]);
  const [room, setRoom] = useState(initial ?? rooms[0] ?? "");
  useEffect(() => { if (initial) setRoom(initial); }, [initial]);
  const slots = data.slots.filter((s) => s.room === room);
  const total = data.periods.filter((p) => !p.isBreak).length * DAYS.length;
  const busy = new Set(slots.map((s) => `${s.day}|${s.period}`)).size;
  return (
    <div className="card">
      <div className="row between">
        <h2>Room timetable</h2>
        <div className="row">
          <SearchSelect id="room-select" value={room} onChange={setRoom} width={200} placeholder="Search room, e.g. CR05" ariaLabel="Room"
            options={rooms.map((r) => ({ value: r, label: r, sub: `${data.slots.filter((s) => s.room === r).length}/wk` }))} />
          <span className="pill light">{busy} of {total} periods used</span>
          <DownloadButton kind="room" id={room} label="Download" />
        </div>
      </div>
      <TimetableGrid slots={slots} periods={data.periods} mode="room" changed={changedKeys(liveChangesOf(payload))} onCell={onCell} />
      <p className="muted small" style={{ marginTop: 8 }}>Empty cells are free periods for this room — useful for extra classes and make-up sessions.</p>
    </div>
  );
}
