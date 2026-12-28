"use client";
import { useMemo, useState } from "react";
import type { Faculty, Prefs, PublicPayload, Slot } from "@/lib/types";
import { DownloadButton, ScheduleCard, TimetableGrid, batchLabel, changedKeys, facultyName, fmt12, nowHHMM, slotLabel, subjectTitle, toMinutes, todayDay, useSpace } from "../shared";
import { audienceIncludes, liveChangesOf } from "./helpers";

function minutesUntil(hhmm: string, now: string) {
  return toMinutes(hhmm) - toMinutes(now);
}

function formatDuration(mins: number) {
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

export function Today({
  me,
  sectionId,
  slots,
  payload,
  prefs,
  unseen,
  goAlerts,
  onCell,
  tick,
  onPrefs,
  onSwitchIdentity,
}: {
  me: Faculty | null;
  sectionId?: string | null;
  slots: Slot[];
  payload: PublicPayload;
  prefs?: Prefs;
  unseen: number;
  goAlerts: () => void;
  onCell: (s: Slot) => void;
  tick: number;
  onPrefs: () => void;
  onSwitchIdentity?: () => void;
}) {
  void tick;
  const data = payload.data!;
  const day = todayDay();
  const now = nowHHMM();
  const todays = useMemo(
    () => (day ? slots.filter((s) => s.day === day).sort((a, b) => a.period - b.period) : []),
    [day, slots],
  );
  const current = todays.find((s) => (s.start ?? "") <= now && (s.end ?? "99") > now);
  const next = todays.find((s) => (s.start ?? "99") > now);
  const completedCount = todays.filter((s) => (s.end ?? "99") <= now).length;
  const remainingCount = todays.filter((s) => (s.end ?? "99") > now).length;
  const progressPct = todays.length ? Math.round((completedCount / todays.length) * 100) : 0;

  const site = payload.site;
  const ics = me ? `${site.url.replace(/\/$/, "")}/api/ics/${me.id}` : null;
  const activeAnns = payload.announcements.filter((a) => audienceIncludes(a, me, payload)).slice(0, 3);
  const grouped = useMemo(() => groupSubjects(slots), [slots]);
  const personalUrl = me
    ? `${site.url.replace(/\/$/, "")}/?f=${me.id}`
    : `${site.url.replace(/\/$/, "")}/#section=${encodeURIComponent(sectionId ?? "")}`;

  return (
    <div className="grid two">
      <div className="stack" style={{ gap: 14 }}>
        {me && unseen > 0 && (
          <div className="notice warn row between">
            <span><b>{unseen} timetable update{unseen > 1 ? "s" : ""}</b> you haven&apos;t seen yet.</span>
            <button type="button" className="btn sm" onClick={goAlerts}>View alerts</button>
          </div>
        )}

        {day && todays.length > 0 && (
          <div className="now-strip" aria-live="polite">
            <div className="row between" style={{ gap: 8 }}>
              <div className="now-item">
                {current ? (
                  <>
                    <span className="now-label">In progress</span>
                    <b>{subjectTitle(current.subjectCode, current.subjectName) || current.subjectCode}</b>
                    <span>in <b>{current.room}</b> · {current.end ? `${formatDuration(Math.max(1, minutesUntil(current.end, now)))} left` : "live"}</span>
                  </>
                ) : next ? (
                  <>
                    <span className="now-label">Next up</span>
                    <b>{subjectTitle(next.subjectCode, next.subjectName) || next.subjectCode}</b>
                    <span>in <b>{next.room}</b> at {fmt12(next.start)}{next.start ? ` (${formatDuration(Math.max(1, minutesUntil(next.start, now)))})` : ""}</span>
                  </>
                ) : (
                  <>
                    <span className="now-label done">Done</span>
                    <span>All {todays.length} class{todays.length === 1 ? "" : "es"} finished for today.</span>
                  </>
                )}
              </div>
              <span className="now-progress-text">{completedCount}/{todays.length} done</span>
            </div>
            {next && current && (
              <div className="now-item quiet">
                Next: <b>{subjectTitle(next.subjectCode, next.subjectName) || next.subjectCode}</b> at {fmt12(next.start)} in {next.room}
              </div>
            )}
            <div className="now-progress-track" role="progressbar" aria-valuenow={progressPct} aria-valuemin={0} aria-valuemax={100} aria-label="Daily classes completed">
              <span style={{ width: `${progressPct}%` }} />
            </div>
          </div>
        )}

        <div className="card">
          <div className="card-head">
            <div>
              <h2>{day ? `Today, ${day}` : "Sunday"}</h2>
              {!me && sectionId && <div className="muted small">Section <b>{sectionId}</b></div>}
            </div>
            <div className="row">
              {day && remainingCount > 0 && remainingCount < todays.length && <span className="pill light">{remainingCount} left</span>}
              {me ? <DownloadButton kind="faculty" id={me.id} label="Download my week" /> : sectionId ? <DownloadButton kind="section" id={sectionId} label="Download section" /> : null}
            </div>
          </div>
          {!day && <p className="muted" style={{ margin: 0 }}>No classes on Sunday. Open <b>My week</b> to view the full weekly timetable.</p>}
          {day && todays.length === 0 && <p className="muted" style={{ margin: 0 }}>No classes scheduled today. Enjoy the free day.</p>}
          <div className="stack" style={{ gap: 10 }}>
            {todays.map((s) => {
              const isLive = s === current;
              const isNext = s === next;
              const isPast = (s.end ?? "99") <= now;
              const facText = s.facultyIds.filter((id) => id !== me?.id).map((id) => facultyName(data, id)).join(", ");
              const title = subjectTitle(s.subjectCode, s.subjectName);
              const who = me ? slotLabel(s) : (facText || s.semester);
              let livePct = 0;
              let liveLeft = 0;
              if (isLive && s.start && s.end) {
                const startM = toMinutes(s.start);
                const endM = toMinutes(s.end);
                const nowM = toMinutes(now);
                liveLeft = Math.max(1, endM - nowM);
                livePct = Math.min(100, Math.max(4, Math.round(((nowM - startM) / Math.max(1, endM - startM)) * 100)));
              }
              return (
                <ScheduleCard
                  key={s.key}
                  timeText={`${fmt12(s.start)} – ${fmt12(s.end)}`}
                  title={title || s.subjectCode}
                  code={title ? s.subjectCode : undefined}
                  who={who}
                  room={s.room}
                  type={s.type}
                  statusLabel={isLive ? `Now · ${formatDuration(liveLeft)} left` : isNext && s.start ? `Next · in ${formatDuration(Math.max(1, minutesUntil(s.start, now)))}` : undefined}
                  statusKind={isLive ? "info" : "light"}
                  isLive={isLive}
                  isNext={isNext}
                  isPast={isPast}
                  livePct={isLive ? livePct : undefined}
                  onClick={() => onCell(s)}
                />
              );
            })}
          </div>
        </div>

        {activeAnns.map((a) => (
          <details key={a.id} className="notice info notice-fold" open={a.body.length <= 160}>
            <summary className="notice-fold-summary">
              <span><b>{a.title}</b></span>
              <span className="pill info">Notice</span>
            </summary>
            <div className="small notice-fold-body">{a.body}</div>
          </details>
        ))}

        {me && <ReminderCard me={me} prefs={prefs} payload={payload} onSaved={onPrefs} />}
      </div>

      <div className="stack" style={{ gap: 14 }}>
        <div className="card">
          <div className="card-head">
            <h3 style={{ margin: 0 }}>{me ? "This semester" : `Section ${sectionId} overview`}</h3>
            {onSwitchIdentity && <button type="button" className="btn sm" onClick={onSwitchIdentity}>Switch</button>}
          </div>
          <div className="grid stats">
            <div className="stat"><div className="n">{slots.length}</div><div className="l">classes / week</div></div>
            <div className="stat"><div className="n">{slots.filter((s) => s.type === "Lecture").length}</div><div className="l">lectures</div></div>
            <div className="stat"><div className="n">{slots.filter((s) => s.type === "Lab").length}</div><div className="l">labs</div></div>
            <div className="stat"><div className="n">{slots.filter((s) => s.type === "Tutorial").length}</div><div className="l">tutorials</div></div>
          </div>
          <details className="details-fold" style={{ marginTop: 12 }}>
            <summary>All subjects &amp; teachers ({grouped.length})</summary>
            <div className="table-wrap" style={{ marginTop: 10 }}>
              <table>
                <thead><tr><th>Course</th><th>{me ? "Group" : "Teacher"}</th><th>Type</th><th>/wk</th></tr></thead>
                <tbody>
                  {grouped.map((g) => (
                    <tr key={g.k}>
                      <td><b>{subjectTitle(g.code, g.name) || g.code}</b><div className="muted small">{g.code}</div></td>
                      <td>{me ? g.cls : g.fac.map((id) => facultyName(data, id)).join(", ") || "TBA"}</td>
                      <td>{g.type}</td>
                      <td>{g.n}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </div>
        <div className="card">
          <h3>Keep it with you</h3>
          <div className="stack small" style={{ gap: 10 }}>
            {ics && (
              <div>
                <div className="row between" style={{ flexWrap: "nowrap", gap: 10 }}>
                  <span>Calendar sync (Google / Outlook / iPhone)</span>
                  <CopyButton text={ics} label="Copy link" />
                </div>
                <code className="small muted" style={{ display: "block", marginTop: 4, wordBreak: "break-all" }}>{ics}</code>
              </div>
            )}
            <div className="row between" style={{ flexWrap: "nowrap", gap: 10 }}>
              <span>{me ? "Your personal link to this page" : `Direct link to Section ${sectionId}`}</span>
              <CopyButton text={personalUrl} label="Copy" />
            </div>
            <div className="row" data-print-action><button type="button" className="btn sm" onClick={() => window.print()}>Print my week</button></div>
          </div>
        </div>
      </div>
    </div>
  );
}

function ReminderCard({ me, prefs, payload, onSaved }: { me: Faculty; prefs?: Prefs; payload: PublicPayload; onSaved: () => void }) {
  const { base } = useSpace();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const daily = prefs?.dailyReminder ?? true;
  const changes = prefs?.changeEmails ?? true;
  const s = payload.settings;
  const hour = `${String(s.reminderHour).padStart(2, "0")}:00`;
  const save = async (patch: Partial<Prefs>) => {
    setBusy(true);
    setErr(null);
    try {
      const r = await fetch(`${base}/api/prefs`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ facultyId: me.id, ...patch }) });
      if (!r.ok) throw new Error("Could not save reminder preference.");
      onSaved();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Could not save preference.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="card" id="reminders">
      <h3>Email reminders</h3>
      {!me.email && <div className="notice warn small" style={{ marginBottom: 8 }}>No email address is on file for you. Ask the Time Table Committee to add it; your settings below take effect once it is.</div>}
      {me.email && <p className="muted small" style={{ margin: "0 0 8px" }}>Sent to <b>{me.email}</b>.</p>}
      <label className="toggle-row">
        <span><b>Morning reminder</b><small>Your classes for the day, at {hour} on teaching days. Nothing is sent on days you have no classes.</small></span>
        <input type="checkbox" className="toggle" checked={daily} disabled={busy || !s.reminderEnabled} onChange={(e) => save({ dailyReminder: e.target.checked })} />
      </label>
      <label className="toggle-row">
        <span><b>Change alerts</b><small>An email whenever one of your classes is moved, reassigned or changes room.</small></span>
        <input type="checkbox" className="toggle" checked={changes} disabled={busy} onChange={(e) => save({ changeEmails: e.target.checked })} />
      </label>
      {err && <div className="notice bad small" style={{ marginTop: 8 }}>{err}</div>}
      {!s.reminderEnabled && <p className="muted small">The office has paused morning reminders for everyone.</p>}
    </div>
  );
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [state, setState] = useState<"idle" | "done" | "fail">("idle");
  const flash = (s: "done" | "fail") => { setState(s); setTimeout(() => setState("idle"), 1800); };
  return <button type="button" className="btn sm" onClick={() => { (navigator.clipboard?.writeText(text) ?? Promise.reject()).then(() => flash("done")).catch(() => flash("fail")); }}>{state === "done" ? "Copied" : state === "fail" ? "Select & copy" : label}</button>;
}

function groupSubjects(slots: Slot[]) {
  const m = new Map<string, { k: string; code: string; name: string; cls: string; type: string; fac: string[]; n: number }>();
  for (const s of slots) {
    const k = `${s.subjectCode}|${s.semester}|${s.section}|${s.type}|${s.batch ?? ""}`;
    const g = m.get(k) ?? { k, code: s.subjectCode, name: s.subjectName, cls: `${s.semester}${s.section ? " " + s.section : ""}${s.batch ? " · " + batchLabel(s.batch) : ""}`, type: s.type, fac: [], n: 0 };
    g.n++;
    for (const f of s.facultyIds) if (!g.fac.includes(f)) g.fac.push(f);
    m.set(k, g);
  }
  return [...m.values()].sort((a, b) => a.cls.localeCompare(b.cls) || a.code.localeCompare(b.code));
}

export function MyWeek({ me, sectionId, slots, payload, onCell }: { me: Faculty | null; sectionId?: string | null; slots: Slot[]; payload: PublicPayload; onCell: (s: Slot) => void }) {
  const changes = liveChangesOf(payload);
  const changed = changedKeys(me ? changes.filter((c) => c.affectedFacultyIds.includes(me.id)) : changes);
  const heading = me ? `${me.name} — weekly timetable` : `Section ${sectionId}`;
  return (
    <div className="card">
      <div className="card-head">
        <h2>{heading}</h2>
        <div className="row">
          <span className="muted small">{slots.length} classes{changed.size > 0 ? ` · ${changed.size} updated` : ""}</span>
          {me ? <DownloadButton kind="faculty" id={me.id} label="Download" /> : sectionId ? <DownloadButton kind="section" id={sectionId} label="Download" /> : null}
        </div>
      </div>
      <TimetableGrid slots={slots} periods={payload.data!.periods} faculty={payload.data!.faculty} mode={me ? "faculty" : "class"} changed={changed} onCell={onCell} />
    </div>
  );
}
