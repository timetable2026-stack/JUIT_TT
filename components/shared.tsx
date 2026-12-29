"use client";
import { Glyph } from "./Glyph";
import { createContext, useContext } from "react";
import { DAYS, type Change, type Dataset, type Faculty, type Period, type Slot } from "@/lib/types";

/** Which copy of the system this UI belongs to: `base` prefixes every API URL ("" for the
 *  original site, "/2026" for the current-semester copy); `admin` is that copy's admin path. */
export const SpaceCtx = createContext<{ base: string; admin: string }>({ base: "", admin: "/admin" });
export const useSpace = () => useContext(SpaceCtx);

export const fmtDate = (iso?: string) => (iso ? new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" }) : "");
export const fmtDay = (iso?: string) => (iso ? new Date(iso + (iso.length === 10 ? "T00:00:00" : "")).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "");

/** The clock the portal reads. A preview build may pin it to a chosen date; in production it is simply now. */
function clock(): Date {
  const pinned = typeof window !== "undefined" ? (window as any).__previewDate : undefined;
  return pinned ? new Date(`${pinned}T10:30:00+05:30`) : new Date();
}
export function todayDay(): (typeof DAYS)[number] | null {
  const d = clock().toLocaleDateString("en-US", { weekday: "short", timeZone: "Asia/Kolkata" });
  return (DAYS as readonly string[]).includes(d) ? (d as any) : null;
}
export function nowHHMM() {
  return clock().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Kolkata" });
}

export function weekOfSemester(data: Dataset, semester?: string): string | null {
  const sem = semester ? data.semesters.find((s) => s.name === semester) : data.semesters[0];
  if (!sem) return null;
  const start = Date.parse(sem.startDate), end = Date.parse(sem.endDate), now = clock().getTime();
  if (Number.isNaN(start) || Number.isNaN(end)) return null;
  if (now < start) return `${sem.name} starts ${fmtDay(sem.startDate)}`;
  if (now > end) return `${sem.name} ended ${fmtDay(sem.endDate)}`;
  const week = Math.floor((now - start) / (7 * 86400000)) + 1, total = Math.ceil((end - start) / (7 * 86400000));
  return `Week ${week} of ${total}`;
}

export function facultyName(data: Dataset, id: string) {
  return data.faculty.find((f) => f.id === id)?.name ?? id;
}
/** Many course codes in the master sheet have no separate course name; show the name only when it adds something. */
export function subjectTitle(code: string, name?: string) {
  return name && name.trim() && name.trim() !== code.trim() ? name : "";
}

/** Batch strings can be long pools ("Other[25A11,…32 more]"). Short label for grids, full text in the modal. */
export function batchLabel(batch?: string): string {
  if (!batch) return "";
  const bucket = batch.match(/^([^[]+)\[(.*)\]$/);
  if (bucket) {
    const n = bucket[2].split(",").filter(Boolean).length;
    return `${bucket[1].trim()} (${n} batch${n === 1 ? "" : "es"})`;
  }
  const parts = batch.split(",").map((x) => x.trim()).filter(Boolean);
  if (parts.length > 3) return `${parts[0]} +${parts.length - 1} more`;
  return parts.join(", ");
}

export function slotLabel(s: Slot) {
  const b = batchLabel(s.batch);
  return `${s.semester}${s.section ? " " + s.section : ""}${b ? " · " + b : ""}`;
}

/** Keys of slots touched by a set of changes (to outline them in the grid). */
export function changedKeys(changes: Change[]) {
  const set = new Set<string>();
  for (const c of changes) { if (c.after) set.add(c.after.key); if (c.before) set.add(c.before.key); }
  return set;
}

const ampm = (hhmm: string) => { const [h, m] = hhmm.split(":").map(Number); return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`; };

/** Weekly grid in the TTC layout: days down the left, periods with their times across the top. */
export function TimetableGrid({ slots, periods, mode, changed, onCell, activeDay, onDay, showDays = DAYS }: { slots: Slot[]; periods: Period[]; mode: "faculty" | "class" | "room"; changed?: Set<string>; onCell?: (s: Slot) => void; activeDay?: string; onDay?: (day:string) => void; showDays?: readonly string[] }) {
  const [selectedDay, setSelectedDay] = useState("");
  const choice = activeDay ?? selectedDay;
  const visibleDay = showDays.includes(choice) ? choice : showDays[0];
  const grid = new Map<string, Slot[]>();
  for (const s of slots) { const k = `${s.day}|${s.period}`; grid.set(k, [...(grid.get(k) ?? []), s]); }
  return (
    <div className="table-wrap">
      <div className="day-selector no-print" role="group" aria-label="Day of the week">
        {showDays.map(day => (
          <button key={day} aria-pressed={day === visibleDay} onClick={() => (onDay ?? setSelectedDay)(day)}>{day}</button>
        ))}
      </div>
      <table className="tt responsive-week">
        <thead>
          <tr><th className="day">Day</th>{periods.map((p) => <th key={p.number} className={p.isBreak ? "break-h" : ""}>{p.isBreak ? (p.label ?? "Break") : `P${p.number}`}<small>{ampm(p.start)} to {ampm(p.end)}</small></th>)}</tr>
        </thead>
        <tbody>
          {showDays.map((d) => (
            <tr key={d} data-current={d === visibleDay}>
              <td className="day">{d.toUpperCase()}</td>
              {periods.map((p) => {
                const time = ampm(p.start) + " to " + ampm(p.end);
                const here = grid.get(`${d}|${p.number}`) ?? [];
                if (here.length === 0) {
                  if (p.isBreak) return <td data-time={time} key={p.number} className="break"><span className="break-caption">{p.label ?? "Break"}</span></td>;
                  if (d === "Sat" && p.start >= "13:00") return <td data-time={time} key={p.number}><div className="cell filler"></div></td>;
                  return <td data-time={time} key={p.number}><div className="cell free">free</div></td>;
                }
                return (
                  <td data-time={time} key={p.number}>
                    {here.map((s) => (
                      <div key={s.key} className={`cell ${s.type} ${changed?.has(s.key) ? "changed" : ""}`} role={onCell ? "button" : undefined} tabIndex={onCell ? 0 : undefined}
                          onKeyDown={e => {
                            if (onCell && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); onCell(s); }
                          }}
                          onClick={() => onCell?.(s)} title={s.notes}>
                        <b>{s.subjectCode}{mode === "faculty" || mode === "room" ? ` · ${slotLabel(s)}` : ""}</b>
                        {subjectTitle(s.subjectCode, s.subjectName) && <span>{s.subjectName}</span>}
                        <span>{mode === "room" ? s.facultyIds.join(", ") : s.room}{s.type !== "Lecture" ? ` · ${s.type}` : ""}{mode === "class" && s.batch ? ` · ${batchLabel(s.batch)}` : ""}</span>
                      </div>
                    ))}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Excel download of a faculty member's, class's or room's week, in the department's own cell convention.
 *  A plain link on the deployed site; the preview build intercepts `data-export` and builds the file in the browser. */
export function DownloadButton({ kind, id, label = "Download", primary = false }: { kind: "faculty" | "section" | "room"; id: string; label?: string; primary?: boolean }) {
  const { base } = useSpace();
  const href = `${base}/api/export?kind=${kind}&id=${encodeURIComponent(id)}`;
  return <a className={`btn sm ${primary ? "primary" : ""}`} href={href} data-export={kind} data-export-id={id} download title="Excel in the TTC's timetable layout"><Glyph name="download" size={16} />{label}</a>;
}

export function SlotModal({ slot, data, onClose }: { slot: Slot; data: Dataset; onClose: () => void }) {
  const sem = data.semesters.find((s) => s.name === slot.semester);
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="row between"><h2>{slot.subjectCode}{subjectTitle(slot.subjectCode, slot.subjectName) ? ` · ${slot.subjectName}` : ""}</h2><button className="btn sm" onClick={onClose}>Close</button></div>
        <dl className="kv" style={{ marginTop: 12 }}>
          <dt>When</dt><dd>{slot.day}, Period {slot.period} ({slot.start} to {slot.end})</dd>
          <dt>Class</dt><dd>{slot.semester}{slot.section ? ` ${slot.section}` : ""}</dd>
          {slot.batch && <><dt>Batches</dt><dd style={{ wordBreak: "break-word" }}>{slot.batch.replace(/^([^[]+)\[(.*)\]$/, "$1: $2")}</dd></>}
          <dt>Type</dt><dd>{slot.type}</dd>
          <dt>Room</dt><dd>{slot.room}</dd>
          <dt>Faculty</dt><dd>{slot.facultyIds.map((id) => { const f = data.faculty.find((x) => x.id === id); return f ? `${f.name}${f.designation ? ` (${f.designation})` : ""}` : id; }).join("; ")}</dd>
          {slot.notes && <><dt>Notes</dt><dd>{slot.notes}</dd></>}
          {sem && <><dt>Semester</dt><dd>{fmtDay(sem.startDate)} to {fmtDay(sem.endDate)}{sem.examWindow ? ` · Exams: ${sem.examWindow}` : ""}</dd></>}
        </dl>
      </div>
    </div>
  );
}

export function FacultyPicker({ faculty, onPick, onClose, title = "Who are you?" }: { faculty: Faculty[]; onPick: (f: Faculty) => void; onClose?: () => void; title?: string }) {
  return (
    <PickerInner faculty={faculty} onPick={onPick} onClose={onClose} title={title} />
  );
}

import { useState } from "react";
function PickerInner({ faculty, onPick, onClose, title }: { faculty: Faculty[]; onPick: (f: Faculty) => void; onClose?: () => void; title: string }) {
  const [q, setQ] = useState("");
  const list = faculty.filter((f) => `${f.name} ${f.id} ${f.designation ?? ""}`.toLowerCase().includes(q.toLowerCase())).sort((a, b) => a.name.localeCompare(b.name));
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal profile-sheet" role="dialog" aria-modal="true" aria-label={title} onClick={e => e.stopPropagation()}
        onKeyDown={e => {
          if (e.key === "Escape") onClose?.();
          if (e.key !== "Tab") return;
          const elements = e.currentTarget.querySelectorAll<HTMLElement>("button,input");
          const edge = elements[e.shiftKey ? 0 : elements.length - 1];
          if (document.activeElement === edge) { e.preventDefault(); elements[e.shiftKey ? elements.length - 1 : 0].focus(); }
        }}>
        <div className="row between"><h2>{title}</h2>
          {onClose && <button className="btn circle" aria-label="Close" onClick={onClose}><Glyph name="close" /></button>}
        </div>
        <p className="muted">Your selection stays on this device. Switch profiles at any time.</p>
        <div className="search-wrap"><input type="search" aria-label="Search faculty" placeholder="Name, faculty ID or designation" value={q}
          onChange={e => setQ(e.target.value)} onKeyDown={e => { if (e.key === "Enter" && list.length === 1) onPick(list[0]); }} autoFocus /></div>
        <div className="row between results-meta"><small aria-live="polite">{list.length} {list.length === 1 ? "profile" : "profiles"}</small>{q && <button className="btn sm" onClick={() => setQ("")}>Clear</button>}</div>
        <div className="name-picker">
          {list.map(f => <button key={f.id} onClick={() => onPick(f)}>
            <span className="initial">{f.name.replace(/^(Dr|Prof)\.?\s+/i,"").split(/\s+/).slice(0,2).map(n => n[0]).join("")}</span>
            <span>{f.name}<small>{[f.designation,f.id].filter(Boolean).join(" · ")}</small></span><Glyph name="arrow" />
          </button>)}
          {!list.length && <p>No profiles found. Try a different name or ID.</p>}
        </div>
      </div>
    </div>
  );
}
