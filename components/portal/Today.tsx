"use client";
import { useState } from "react";
import type { Faculty, Prefs, PublicPayload, Slot } from "@/lib/types";
import { useSpace, DownloadButton, facultyName, nowHHMM, slotLabel, subjectTitle, todayDay } from "../shared";
import { postJson, minutesUntil, groupSubjects, audienceIncludes } from "./util";

export function Today({ me, slots, payload, prefs, unseen, goAlerts, onCell, tick, onPrefs }: { me: Faculty; slots: Slot[]; payload: PublicPayload; prefs?: Prefs; unseen: number; goAlerts: () => void; onCell: (s: Slot) => void; tick: number; onPrefs: (p: Prefs) => void }) {
  void tick;
  const day = todayDay();
  const now = nowHHMM();
  const todays = day ? slots.filter((s) => s.day === day).sort((a, b) => a.period - b.period) : [];
  const current = todays.find((s) => (s.start ?? "") <= now && (s.end ?? "99") > now);
  const next = todays.find((s) => (s.start ?? "99") > now);
  const site = payload.site;
  const ics = `${site.url.replace(/\/$/, "")}/api/ics/${me.id}`;
  const activeAnns = payload.announcements.filter((a) => audienceIncludes(a, me, payload)).slice(0, 3);
  const remaining = todays.filter((s) => (s.end ?? "99") > now).length;

  return (
    <div className="grid two">
      <div className="stack">
        {unseen > 0 && <div className="notice warn row between"><span><b>{unseen} timetable update{unseen > 1 ? "s" : ""}</b> you haven't seen yet.</span><button className="btn sm" onClick={goAlerts}>View alerts</button></div>}
        {activeAnns.map((a) => <div key={a.id} className="notice info"><b>{a.title}</b><div className="small" style={{ whiteSpace: "pre-wrap" }}>{a.body}</div></div>)}

        {day && todays.length > 0 && (
          <div className="now-strip">
            {current ? (
              <div className="now-item"><span className="now-label">Now</span><b>{current.subjectCode}</b> in <b>{current.room}</b> · ends {current.end}</div>
            ) : next ? (
              <div className="now-item"><span className="now-label">Next</span><b>{next.subjectCode}</b> in <b>{next.room}</b> at {next.start} · in {minutesUntil(next.start!, now)} min</div>
            ) : (
              <div className="now-item"><span className="now-label done">Done</span>All {todays.length} classes finished for today.</div>
            )}
            {next && current && <div className="now-item quiet">Then {next.subjectCode} at {next.start} in {next.room}</div>}
          </div>
        )}

        <div className="card">
          <div className="row between">
            <h2>{day ? `Today, ${day}` : "Sunday"}</h2>
            <div className="row">
              {day && remaining > 0 && remaining < todays.length && <span className="pill light">{remaining} left</span>}
              <DownloadButton kind="faculty" id={me.id} label="Download my week" />
            </div>
          </div>
          {!day && <p className="muted">No classes on Sunday. Your week is in the next tab.</p>}
          {day && todays.length === 0 && <p className="muted">No classes today. Enjoy the free day.</p>}
          <div className="stack" style={{ marginTop: 10 }}>
            {todays.map((s) => (
              <div key={s.key} className={`today-item ${s === current ? "live" : s === next ? "next" : (s.end ?? "99") <= now ? "past" : ""}`} onClick={() => onCell(s)} style={{ cursor: "pointer" }}>
                <div className="time">{s.start}<small>P{s.period} · to {s.end}</small></div>
                <div className="what"><b>{s.subjectCode}{subjectTitle(s.subjectCode, s.subjectName) ? ` ${s.subjectName}` : ""}</b><span>{slotLabel(s)} · {s.type}{s.facultyIds.length > 1 ? ` · with ${s.facultyIds.filter((id) => id !== me.id).map((id) => facultyName(payload.data!, id)).join(", ")}` : ""}{s.notes ? ` · ${s.notes}` : ""}</span></div>
                <div className="room-chip">{s.room}</div>
              </div>
            ))}
          </div>
        </div>

        <ReminderCard me={me} prefs={prefs} payload={payload} onSaved={onPrefs} />
      </div>

      <div className="stack">
        <div className="card">
          <h3>This semester</h3>
          <div className="grid stats">
            <div className="stat"><div className="n">{slots.length}</div><div className="l">periods / week</div></div>
            <div className="stat"><div className="n">{slots.filter((s) => s.type === "Lecture").length}</div><div className="l">lectures</div></div>
            <div className="stat"><div className="n">{slots.filter((s) => s.type === "Lab").length}</div><div className="l">labs</div></div>
            <div className="stat"><div className="n">{slots.filter((s) => s.type === "Tutorial").length}</div><div className="l">tutorials</div></div>
          </div>
          <div className="table-wrap" style={{ marginTop: 12 }}>
            <table><thead><tr><th>Course</th><th>Group</th><th>Type</th><th>Per week</th></tr></thead>
              <tbody>{groupSubjects(slots).map((g) => <tr key={g.k}><td><b>{g.code}</b> {subjectTitle(g.code, g.name)}</td><td>{g.cls}</td><td>{g.type}</td><td>{g.n}</td></tr>)}</tbody></table>
          </div>
        </div>
        <div className="card">
          <h3>Keep it with you</h3>
          <div className="stack small">
            <div className="row between"><span>Calendar subscription (Google / Outlook / iPhone). Updates itself when the timetable changes.</span><CopyButton text={ics} label="Copy link" /></div>
            <code className="small" style={{ wordBreak: "break-all" }}>{ics}</code>
            <div className="row between"><span>Your personal link to this page</span><CopyButton text={`${site.url.replace(/\/$/, "")}/?f=${me.id}`} label="Copy" /></div>
            <div className="row" data-print-action><button className="btn sm" onClick={() => window.print()}>Print my week</button></div>
          </div>
        </div>
      </div>
    </div>
  );
}

function ReminderCard({ me, prefs, payload, onSaved }: { me: Faculty; prefs?: Prefs; payload: PublicPayload; onSaved: (p: Prefs) => void }) {
  const { base } = useSpace();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const daily = prefs?.dailyReminder ?? true;
  const changes = prefs?.changeEmails ?? true;
  const s = payload.settings;
  const hour = `${String(s.reminderHour).padStart(2, "0")}:00`;
  const save = async (patch: Partial<Prefs>) => {
    setBusy(true); setErr(null);
    try {
      await postJson(`${base}/api/prefs`, { facultyId: me.id, ...patch });
      onSaved({ facultyId: me.id, dailyReminder: daily, changeEmails: changes, ...patch, updatedAt: new Date().toISOString() });
    } catch { setErr("That change was not saved. Check your connection and try again."); } finally { setBusy(false); }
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
      {err && <div className="notice bad small">{err}</div>}
      {!s.reminderEnabled && <p className="muted small">The office has paused morning reminders for everyone.</p>}
    </div>
  );
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [state, setState] = useState<"idle" | "done" | "fail">("idle");
  const flash = (s: "done" | "fail") => { setState(s); setTimeout(() => setState("idle"), 1800); };
  return <button className="btn sm" onClick={() => { (navigator.clipboard?.writeText(text) ?? Promise.reject()).then(() => flash("done")).catch(() => flash("fail")); }}>{state === "done" ? "Copied" : state === "fail" ? "Select & copy the text" : label}</button>;
}
