"use client";
import { createContext, useContext, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { DAYS, type Change, type Dataset, type Faculty, type Period, type Slot } from "@/lib/types";
import { ThemeToggle } from "./ThemeToggle";

/** Which copy of the system this UI belongs to: `base` prefixes every API URL ("" for the
 *  original site, "/2026" for the current-semester copy); `admin` is that copy's admin path. */
export const SpaceCtx = createContext<{ base: string; admin: string }>({ base: "", admin: "/admin" });
export const useSpace = () => useContext(SpaceCtx);

/** Shared header bar used across the public Portal, Admin console, and HOD Department panel. */
export function Topbar({ eyebrow, title, subtitle, mark = "TT", right }: {
  eyebrow: string;
  title: ReactNode;
  subtitle?: ReactNode;
  mark?: string;
  right?: ReactNode;
}) {
  return (
    <header className="topbar">
      <div className="topbar-inner">
        <div className="brand">
          <div className="brand-mark">{mark}</div>
          <div className="brand-copy">
            <div className="brand-eyebrow hide-sm">{eyebrow}</div>
            {title}
            {subtitle && <div className="sub hide-sm">{subtitle}</div>}
          </div>
        </div>
        <div className="topbar-actions">
          {right}
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}

/** Lightweight skeleton loader matching card & list spacing. */
export function CardSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="card" aria-busy="true" aria-label="Loading content">
      <div className="skeleton-stack">
        <div className="skeleton-line short" />
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="skeleton-block" />
        ))}
      </div>
    </div>
  );
}

export const fmtDate = (iso?: string) => (iso ? new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" }) : "");
export const fmtDay = (iso?: string) => (iso ? new Date(iso + (iso.length === 10 ? "T00:00:00" : "")).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "");

/** The clock the portal reads. A preview build may pin it to a chosen date; in production it is simply now. */
function clock(): Date {
  const win = typeof window !== "undefined" ? (window as Window & { __previewDate?: string }) : undefined;
  return win?.__previewDate ? new Date(`${win.__previewDate}T10:30:00+05:30`) : new Date();
}
export function todayDay(): (typeof DAYS)[number] | null {
  const d = clock().toLocaleDateString("en-US", { weekday: "short", timeZone: "Asia/Kolkata" });
  return (DAYS as readonly string[]).includes(d) ? (d as (typeof DAYS)[number]) : null;
}
export function nowHHMM() {
  return clock().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Kolkata" });
}

export function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

/** Formats "14:00" as "2:00 PM" for easy reading by everyone. */
export function fmt12(hhmm?: string): string {
  if (!hhmm || !hhmm.includes(":")) return hhmm ?? "";
  const [h, m] = hhmm.split(":").map(Number);
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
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

const TYPE_TAG: Record<string, string> = { Lecture: "L", Lab: "P", Tutorial: "T", Seminar: "S", Project: "PR" };

/** Crisp, visually distinct class card combining tinted left-accent framing, prominent room badge, and icon metadata. */
export function ScheduleCard({
  timeText,
  title,
  code,
  who,
  room,
  type,
  statusLabel,
  statusKind = "light",
  changed,
  isLive,
  isNext,
  isPast,
  livePct,
  onClick,
}: {
  timeText: string;
  title: string;
  code?: string;
  who: string;
  room: string;
  type: Slot["type"];
  statusLabel?: string;
  statusKind?: "info" | "light";
  changed?: boolean;
  isLive?: boolean;
  isNext?: boolean;
  isPast?: boolean;
  livePct?: number;
  onClick?: () => void;
}) {
  const cls = `tt-day-card ${type}${changed ? " changed" : ""}${isLive ? " is-live" : isNext ? " is-next" : isPast ? " is-past" : ""}`;
  const inner = (
    <>
      <div className="tt-day-card-top">
        <span className="tt-day-time">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" />
          </svg>
          <span>{timeText}</span>
        </span>
        <div className="row" style={{ gap: 6 }}>
          {statusLabel && <span className={`pill ${statusKind}`}>{statusLabel}</span>}
          <span className={`tt-day-type ${type}`}>{type}</span>
        </div>
      </div>

      <div className="tt-day-card-main">
        <div className="tt-day-hero">
          <div className="tt-day-title">{title}</div>
          {code && <div className="tt-day-code">{code}</div>}
        </div>
        <div className="tt-room-pill">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" /><circle cx="12" cy="10" r="3" />
          </svg>
          <span>{room}</span>
        </div>
      </div>

      <div className="tt-card-divider" aria-hidden="true" />
      <div className="tt-card-foot">
        <div className="tt-card-meta-row">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
          </svg>
          <span>{who}</span>
        </div>
        {onClick && <span className="tt-card-cue">Details ›</span>}
      </div>

      {isLive && typeof livePct === "number" && (
        <div className="cell-live-track" style={{ marginTop: 2 }} aria-hidden="true">
          <i style={{ width: `${livePct}%` }} />
        </div>
      )}
    </>
  );

  if (onClick) {
    return <button type="button" className={cls} onClick={onClick}>{inner}</button>;
  }
  return <div className={cls}>{inner}</div>;
}

/**
 * Weekly timetable with two synchronized views:
 * - Mobile-first Day-by-Day cards (default on small screens, zero horizontal squinting)
 * - Classic full weekly grid (default on desktop, toggleable anytime on any screen)
 */
export function TimetableGrid({ slots, periods, mode, changed, onCell, showDays = DAYS, faculty }: {
  slots: Slot[];
  periods: Period[];
  mode: "faculty" | "class" | "room";
  changed?: Set<string>;
  onCell?: (s: Slot) => void;
  showDays?: readonly string[];
  faculty?: Faculty[];
}) {
  const today = todayDay();
  const now = nowHHMM();
  const nowMins = toMinutes(now);
  const [viewMode, setViewMode] = useState<"auto" | "day" | "grid">("auto");
  const [pickedDay, setPickedDay] = useState<string>(() => (today && showDays.includes(today) ? today : showDays[0] ?? "Mon"));
  const [showFree, setShowFree] = useState(false);

  const facLookup = useMemo(() => {
    const m = new Map<string, string>();
    for (const f of faculty ?? []) m.set(f.id, f.name);
    return m;
  }, [faculty]);
  const facFull = (ids: string[]) => ids.map((id) => facLookup.get(id) ?? id).join(", ");

  const grid = new Map<string, Slot[]>();
  for (const s of slots) { const k = `${s.day}|${s.period}`; grid.set(k, [...(grid.get(k) ?? []), s]); }

  const activeDay = showDays.includes(pickedDay) ? pickedDay : (showDays[0] ?? "Mon");
  const nextToday = today
    ? slots.filter((s) => s.day === today && (s.start ?? "99") > now).sort((a, b) => a.period - b.period)[0]?.key
    : undefined;
  const viewKey = `${mode}:${slots.length}:${slots[0]?.key ?? "empty"}`;

  const dayCounts = new Map<string, number>();
  for (const d of showDays) dayCounts.set(d, 0);
  for (const s of slots) dayCounts.set(s.day, (dayCounts.get(s.day) ?? 0) + 1);
  const maxDayCount = Math.max(1, ...dayCounts.values());

  const isDayActive = activeDay === today;
  const dayPeriods = periods.filter((p) => !(activeDay === "Sat" && !p.isBreak && p.start >= "13:00"));
  const activeDayCount = dayCounts.get(activeDay) ?? 0;
  const dayHasClasses = activeDayCount > 0;
  const daySlotsSorted = slots.filter((s) => s.day === activeDay).sort((a, b) => a.period - b.period);
  const firstStart = daySlotsSorted[0]?.start;
  const lastEnd = daySlotsSorted[daySlotsSorted.length - 1]?.end;
  const freePeriodCount = dayPeriods.filter((p) => !p.isBreak && (grid.get(`${activeDay}|${p.number}`) ?? []).length === 0).length;

  return (
    <div key={viewKey} className="tt-wrap tt-enter" data-view={viewMode}>
      {/* MOBILE-FIRST DAY CARDS VIEW */}
      <div className="tt-day-view">
        <div className="tt-day-pills" role="tablist" aria-label="Choose day of the week">
          {showDays.map((d) => {
            const count = dayCounts.get(d) ?? 0;
            const isT = d === today;
            const sel = d === activeDay;
            const pct = count ? Math.max(18, Math.round((count / maxDayCount) * 100)) : 0;
            return (
              <button
                key={d}
                type="button"
                role="tab"
                aria-selected={sel}
                className={`tt-day-pill ${sel ? "active" : ""} ${isT ? "is-today" : ""}`}
                onClick={() => setPickedDay(d)}
              >
                <span className="tt-day-name">{d}</span>
                <span className="tt-day-meta">{count}</span>
                <span className="tt-day-load" aria-hidden="true"><i style={{ width: `${pct}%` }} /></span>
              </button>
            );
          })}
        </div>

        <div className="tt-day-summary">
          <div className="tt-day-summary-info">
            <span className="tt-summary-title">{activeDay}{isDayActive ? " (Today)" : ""} · {activeDayCount} {activeDayCount === 1 ? "class" : "classes"}</span>
            {dayHasClasses && firstStart && lastEnd && (
              <span className="muted small">{fmt12(firstStart)} – {fmt12(lastEnd)}</span>
            )}
          </div>
          <div className="row no-print" style={{ gap: 10 }}>
            {dayHasClasses && freePeriodCount > 0 && (
              <button type="button" className="room-occ-toggle" onClick={() => setShowFree((v) => !v)} aria-expanded={showFree}>
                {showFree ? "Hide free" : `Show ${freePeriodCount} free`}
              </button>
            )}
            <button
              type="button"
              className="btn sm"
              onClick={() => setViewMode("grid")}
            >
              Grid view
            </button>
          </div>
        </div>

        <div className="tt-day-list" role="tabpanel" aria-label={`${activeDay} classes`}>
          {!dayHasClasses && (
            <div className="tt-day-empty">
              <b>No classes on {activeDay}</b>
              <span>Pick another day above to check your classes.</span>
            </div>
          )}
          {dayHasClasses && dayPeriods.map((p) => {
            if (p.isBreak) {
              return (
                <div key={`brk-${p.number}`} className="tt-day-break">
                  <span>{p.label ?? "Break"}</span>
                  <small>{fmt12(p.start)} – {fmt12(p.end)}</small>
                </div>
              );
            }
            const here = grid.get(`${activeDay}|${p.number}`) ?? [];
            if (here.length === 0) {
              if (!showFree) return null;
              return (
                <div key={`free-${p.number}`} className="tt-day-free">
                  <span>Free · Period {p.number}</span>
                  <small>{fmt12(p.start)} – {fmt12(p.end)}</small>
                </div>
              );
            }
            return here.map((s) => {
              const isLive = isDayActive && (s.start ?? "") <= now && (s.end ?? "99") > now;
              const isNext = !isLive && isDayActive && s.key === nextToday;
              const isPast = isDayActive && (s.end ?? "99") <= now;
              const title = subjectTitle(s.subjectCode, s.subjectName);
              const heading = title || s.subjectCode;
              const who = mode === "faculty"
                ? slotLabel(s)
                : mode === "room"
                  ? `${facFull(s.facultyIds) || "Teacher TBA"} · ${s.semester}`
                  : (facFull(s.facultyIds) || "Teacher TBA");
              let livePct = 0;
              let minsLeft = 0;
              if (isLive && s.start && s.end) {
                const startM = toMinutes(s.start);
                const endM = toMinutes(s.end);
                minsLeft = Math.max(1, endM - nowMins);
                livePct = Math.min(100, Math.max(4, Math.round(((nowMins - startM) / Math.max(1, endM - startM)) * 100)));
              }
              return (
                <ScheduleCard
                  key={s.key}
                  timeText={`${fmt12(s.start ?? p.start)} – ${fmt12(s.end ?? p.end)}`}
                  title={heading}
                  code={title ? s.subjectCode : undefined}
                  who={who}
                  room={s.room}
                  type={s.type}
                  statusLabel={isLive ? `Now · ${minsLeft}m left` : isNext ? "Next" : undefined}
                  statusKind={isLive ? "info" : "light"}
                  changed={changed?.has(s.key)}
                  isLive={isLive}
                  isNext={isNext}
                  isPast={isPast}
                  livePct={isLive ? livePct : undefined}
                  onClick={onCell ? () => onCell(s) : undefined}
                />
              );
            });
          })}
        </div>
      </div>

      {/* DESKTOP / FULL WEEK GRID VIEW */}
      <div className="tt-grid-view">
        <div className="tt-toolbar no-print">
          <div className="tt-legend" aria-label="Class color key">
            <span className="tt-legend-item"><i className="dot lec" aria-hidden="true" />Lecture</span>
            <span className="tt-legend-item"><i className="dot lab" aria-hidden="true" />Lab</span>
            <span className="tt-legend-item"><i className="dot tut" aria-hidden="true" />Tutorial</span>
          </div>
          <button type="button" className="btn sm" onClick={() => setViewMode("day")}>
            Card view
          </button>
        </div>
        <div className="table-wrap tt-scroll" tabIndex={0} aria-label="Full weekly timetable grid">
          <table className="tt">
          <thead>
            <tr>
              <th scope="col" className="day">Day</th>
              {periods.map((p) => (
                <th key={p.number} scope="col" className={p.isBreak ? "break-h" : ""}>
                  {p.isBreak ? (p.label ?? "Break") : fmt12(p.start)}
                  <small>{p.isBreak ? `${fmt12(p.start)} – ${fmt12(p.end)}` : `to ${fmt12(p.end)} · P${p.number}`}</small>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {showDays.map((d) => {
              const isToday = d === today;
              return (
                <tr key={d} className={isToday ? "today-row" : undefined}>
                  <th scope="row" className="day" aria-label={isToday ? `${d} (Today)` : d}>
                    <span>{d.toUpperCase()}</span>
                    {isToday && <small className="day-today-tag">Today</small>}
                  </th>
                  {periods.map((p) => {
                    const here = grid.get(`${d}|${p.number}`) ?? [];
                    if (here.length === 0) {
                      if (p.isBreak) {
                        return (
                          <td key={p.number} className="break" aria-label={p.label ?? "Break"}>
                            <span className="break-label">{p.label ?? "Break"}</span>
                          </td>
                        );
                      }
                      if (d === "Sat" && p.start >= "13:00") return <td key={p.number}><div className="cell filler">·</div></td>;
                      return <td key={p.number}><div className="cell free">·</div></td>;
                    }
                    return (
                      <td key={p.number}>
                        {here.map((s) => {
                          const isLive = isToday && (s.start ?? "") <= now && (s.end ?? "99") > now;
                          const isNext = !isLive && isToday && s.key === nextToday;
                          const isPast = isToday && (s.end ?? "99") <= now;
                          const cls = `cell ${s.type}${changed?.has(s.key) ? " changed" : ""}${isLive ? " cell-live" : isNext ? " cell-next" : isPast ? " cell-past" : ""}`;
                          const title = subjectTitle(s.subjectCode, s.subjectName);
                          const typeTag = TYPE_TAG[s.type] ?? s.type.slice(0, 1);
                          const heading = title || s.subjectCode;
                          const tipPeople = s.facultyIds.length ? facFull(s.facultyIds) : "";
                          const whoShort = mode === "faculty"
                            ? slotLabel(s)
                            : (tipPeople || "Teacher TBA");

                          let elapsedPct = 0;
                          let minsLeft = 0;
                          if (isLive && s.start && s.end) {
                            const startM = toMinutes(s.start);
                            const endM = toMinutes(s.end);
                            const dur = Math.max(1, endM - startM);
                            minsLeft = Math.max(1, endM - nowMins);
                            elapsedPct = Math.min(100, Math.max(4, Math.round(((nowMins - startM) / dur) * 100)));
                          }

                          const inner = (
                            <>
                              <div className="cell-head">
                                <span className="cell-room">{s.room}</span>
                                <span className="cell-type" aria-label={s.type}>{typeTag}</span>
                              </div>
                              <b className="cell-title">{heading}</b>
                              <span className="cell-meta">{whoShort}</span>
                              {isLive && (
                                <>
                                  <span className="cell-status"><span>Now</span><span>{minsLeft}m left</span></span>
                                  <span className="cell-live-track" aria-hidden="true"><i style={{ width: `${elapsedPct}%` }} /></span>
                                </>
                              )}
                              {isNext && s.start && (
                                <span className="cell-status"><span>Next</span><span>{fmt12(s.start)}</span></span>
                              )}
                            </>
                          );

                          if (onCell) {
                            return (
                              <button
                                key={s.key}
                                type="button"
                                className={cls}
                                onClick={() => onCell(s)}
                                title={s.notes || `${s.subjectCode}${title ? ` — ${title}` : ""} (${fmt12(s.start)}–${fmt12(s.end)}${tipPeople ? ` · ${tipPeople}` : ""} · ${s.room})`}
                              >
                                {inner}
                              </button>
                            );
                          }
                          return <div key={s.key} className={cls} title={s.notes}>{inner}</div>;
                        })}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
        </div>
      </div>
    </div>
  );
}

/** Excel download of a faculty member's, class's or room's week, in the department's own cell convention.
 *  A plain link on the deployed site; the preview build intercepts `data-export` and builds the file in the browser. */
export function DownloadButton({ kind, id, label = "Download", primary = false }: { kind: "faculty" | "section" | "room"; id: string; label?: string; primary?: boolean }) {
  const { base } = useSpace();
  const [started, setStarted] = useState(false);
  const href = `${base}/api/export?kind=${kind}&id=${encodeURIComponent(id)}`;
  return (
    <a
      className={`btn sm ${primary ? "primary" : ""}`}
      href={href}
      data-export={kind}
      data-export-id={id}
      download
      title="Download Excel timetable"
      onClick={() => { setStarted(true); window.setTimeout(() => setStarted(false), 1500); }}
    >
      {started ? "✓ Downloading…" : `⬇ ${label}`}
    </a>
  );
}

let supportsDisplayTransition: boolean | undefined;
function canTransitionDisplay(): boolean {
  if (supportsDisplayTransition !== undefined) return supportsDisplayTransition;
  if (typeof window === "undefined" || !window.CSS?.supports?.("transition-behavior", "allow-discrete") || !document.body) {
    return false;
  }
  const probe = document.createElement("div");
  probe.style.cssText = "transition: display 1s allow-discrete !important; display: block;";
  document.body.appendChild(probe);
  getComputedStyle(probe).display;
  probe.style.display = "none";
  supportsDisplayTransition = getComputedStyle(probe).display === "block";
  probe.remove();
  return supportsDisplayTransition;
}

function supportsTopLayerExit(): boolean {
  return typeof window !== "undefined" && Boolean(window.CSS?.supports?.("overlay", "auto")) && canTransitionDisplay();
}

async function closeTopLayer(dialog: HTMLDialogElement) {
  if (!supportsTopLayerExit()) {
    dialog.setAttribute("data-closing", "");
    const animations = dialog.getAnimations({ subtree: true });
    if (animations.length > 0) {
      await Promise.race([
        Promise.allSettled(animations.map((a) => a.finished)),
        new Promise((r) => setTimeout(r, 400)),
      ]);
    }
    if (!dialog.hasAttribute("data-closing")) return;
    dialog.removeAttribute("data-closing");
  }
  if (dialog.open) dialog.close();
}

/** Native modal <dialog> wrapper with top-layer focus management, Esc support, and safe light-dismiss. */
function ModalDialog({
  labelledBy,
  title,
  onClose,
  children,
}: {
  labelledBy: string;
  title: ReactNode;
  onClose?: () => void;
  children: ReactNode | ((dismiss: () => void) => ReactNode);
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const pressedOutside = useRef(false);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    return () => { if (dialog.open) dialog.close(); };
  }, []);

  const requestDismiss = () => {
    if (!onClose) return;
    const dialog = ref.current;
    if (!dialog) { onClose(); return; }
    void closeTopLayer(dialog).then(() => onClose());
  };

  const isOutside = (e: React.PointerEvent<HTMLDialogElement>) => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return false;
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };

  return (
    <dialog
      ref={ref}
      className="modal-dialog"
      aria-labelledby={labelledBy}
      closedby={onClose ? "any" : "none"}
      onCancel={(e) => {
        e.preventDefault();
        requestDismiss();
      }}
      onPointerDown={(e) => { pressedOutside.current = isOutside(e); }}
      onPointerUp={(e) => {
        if (onClose && pressedOutside.current && isOutside(e)) requestDismiss();
        pressedOutside.current = false;
      }}
    >
      <div className="modal-inner">
        <div className="modal-head">
          <h1 id={labelledBy} className="modal-title">{title}</h1>
          {onClose && (
            <button type="button" className="modal-close" aria-label="Close" title="Close" onClick={requestDismiss}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          )}
        </div>
        {typeof children === "function" ? children(requestDismiss) : children}
      </div>
    </dialog>
  );
}

export function SlotModal({ slot, data, onClose }: { slot: Slot; data: Dataset; onClose: () => void }) {
  const titleId = useId();
  const sem = data.semesters.find((s) => s.name === slot.semester);
  const title = subjectTitle(slot.subjectCode, slot.subjectName);
  return (
    <ModalDialog
      labelledBy={titleId}
      title={<>{title || slot.subjectCode}{title ? ` (${slot.subjectCode})` : ""}</>}
      onClose={onClose}
    >
      <dl className="kv" style={{ marginTop: 14 }}>
        <dt>Day &amp; Time</dt><dd>{slot.day}, {fmt12(slot.start)} – {fmt12(slot.end)} (Class {slot.period})</dd>
        <dt>Room</dt><dd><b>{slot.room}</b></dd>
        <dt>Teacher</dt><dd>{slot.facultyIds.map((id) => { const f = data.faculty.find((x) => x.id === id); return f ? `${f.name}${f.designation ? ` (${f.designation})` : ""}` : id; }).join("; ") || "TBA"}</dd>
        <dt>Class</dt><dd>{slot.semester}{slot.section ? ` ${slot.section}` : ""}</dd>
        {slot.batch && <><dt>Batches</dt><dd style={{ wordBreak: "break-word" }}>{slot.batch.replace(/^([^[]+)\[(.*)\]$/, "$1: $2")}</dd></>}
        <dt>Type</dt><dd>{slot.type}</dd>
        {slot.notes && <><dt>Notes</dt><dd>{slot.notes}</dd></>}
        {sem && <><dt>Semester</dt><dd>{fmtDay(sem.startDate)} – {fmtDay(sem.endDate)}{sem.examWindow ? ` · Exams: ${sem.examWindow}` : ""}</dd></>}
      </dl>
    </ModalDialog>
  );
}

export function FacultyPicker({
  faculty,
  onPick,
  onClose,
  title = "Pick your timetable",
  sections,
  onPickStudent,
  initialMode = "student",
}: {
  faculty: Faculty[];
  onPick: (f: Faculty) => void;
  onClose?: () => void;
  title?: string;
  sections?: { id: string; group: string; load: number }[];
  onPickStudent?: (sectionId: string) => void;
  initialMode?: "faculty" | "student";
}) {
  const titleId = useId();
  const [role, setRole] = useState<"faculty" | "student">(onPickStudent && sections?.length ? initialMode : "faculty");
  const [q, setQ] = useState("");
  const facList = faculty.filter((f) => `${f.name} ${f.id} ${f.designation ?? ""}`.toLowerCase().includes(q.toLowerCase())).sort((a, b) => a.name.localeCompare(b.name));
  const secList = (sections ?? []).filter((s) => `${s.id} ${s.group}`.toLowerCase().includes(q.toLowerCase()));

  return (
    <ModalDialog labelledBy={titleId} title={title} onClose={onClose}>
      {(dismiss) => (
        <>
          <p className="muted small" style={{ margin: "6px 0 12px" }}>Pick once and this phone or computer remembers it — no password needed.</p>
          {onPickStudent && sections && sections.length > 0 && (
            <div className="tabs" role="tablist" aria-label="Choose role" style={{ margin: "0 0 10px" }}>
              <button type="button" role="tab" aria-selected={role === "student"} className={`tab ${role === "student" ? "active" : ""}`} onClick={() => { setRole("student"); setQ(""); }}>Student (Section)</button>
              <button type="button" role="tab" aria-selected={role === "faculty"} className={`tab ${role === "faculty" ? "active" : ""}`} onClick={() => { setRole("faculty"); setQ(""); }}>Teacher (Faculty)</button>
            </div>
          )}
          <input
            type="search"
            aria-label={role === "faculty" ? "Search teacher by name or code" : "Search your section"}
            placeholder={role === "faculty" ? "Type teacher name…" : "Type your section, e.g. B1 or 26BT01…"}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            autoFocus
            style={{ marginBottom: 10 }}
          />
          <div className="name-picker">
            {role === "faculty" ? (
              <>
                {facList.map((f) => <button key={f.id} type="button" onClick={() => onPick(f)}>{f.name}<small>{f.designation ?? ""}{f.designation ? " · " : ""}{f.id}</small></button>)}
                {facList.length === 0 && <div className="muted small" style={{ padding: 12 }}>No teacher matches “{q}”.</div>}
              </>
            ) : (
              <>
                {secList.map((s) => <button key={s.id} type="button" onClick={() => onPickStudent?.(s.id)}>Section {s.id}<small>{s.group} · {s.load} classes a week</small></button>)}
                {secList.length === 0 && <div className="muted small" style={{ padding: 12 }}>No section matches “{q}”.</div>}
              </>
            )}
          </div>
          {onPickStudent && !onClose && (
            <div className="modal-foot">
              <button type="button" className="btn" onClick={() => onPickStudent("")}>Skip and browse all</button>
            </div>
          )}
        </>
      )}
    </ModalDialog>
  );
}
