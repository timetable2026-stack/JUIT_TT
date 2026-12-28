"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { DAYS, type Announcement, type Change, type Faculty, type Prefs, type PublicPayload, type Slot } from "@/lib/types";
import { allSections, slotBatches } from "@/lib/exportGrid";
import { ThemeToggle } from "./ThemeToggle";
import { LoadingScreen } from "./LoadingScreen";
import { SearchSelect } from "./SearchSelect";
import { SpaceCtx, useSpace, DownloadButton, FacultyPicker, SlotModal, TimetableGrid, batchLabel, changedKeys, facultyName, fmtDate, nowHHMM, slotLabel, subjectTitle, todayDay, weekOfSemester } from "./shared";

type Tab = "today" | "week" | "sections" | "rooms" | "courses" | "students" | "alerts" | "people";
const FID_KEY = "tt_fid";
const TABS: [Tab, string][] = [["today", "Today"], ["week", "My week"], ["sections", "Sections"], ["rooms", "Rooms"], ["courses", "Courses"], ["students", "Students"], ["alerts", "Alerts"], ["people", "Faculty"]];

const TAB_KEY = "tt_tab";

/* Crisp minimal inline icons (no external dependencies) */
function NavIcon({ tab }: { tab: Tab }) {
  const props = { width: 17, height: 17, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.85, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
  switch (tab) {
    case "today": return <svg {...props}><rect x="3" y="4" width="18" height="17" rx="3" /><path d="M8 2v4M16 2v4M3 10h18M9 15h.01" /></svg>;
    case "week": return <svg {...props}><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 9h18M9 9v11M15 9v11" /></svg>;
    case "sections": return <svg {...props}><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></svg>;
    case "rooms": return <svg {...props}><path d="M4 21V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v16M9 21v-5h6v5M9 8h1M14 8h1M9 12h1M14 12h1M2 21h20" /></svg>;
    case "courses": return <svg {...props}><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20M4 19.5V5a2 2 0 0 1 2-2h14v18H6.5A2.5 2.5 0 0 1 4 19.5Z" /></svg>;
    case "students": return <svg {...props}><path d="M22 10 12 5 2 10l10 5 10-5Z" /><path d="M6 12v5c0 1.66 2.69 3 6 3s6-1.34 6-3v-5" /></svg>;
    case "alerts": return <svg {...props}><path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></svg>;
    case "people": return <svg {...props}><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></svg>;
  }
}

/** `base` = API prefix of this copy of the system ("" for the original, "/2026" for the current semester). */
export function Portal({ initial, base = "", adminPath = "/admin" }: { initial?: PublicPayload | null; base?: string; adminPath?: string } = {}) {
  return <SpaceCtx.Provider value={{ base, admin: adminPath }}><PortalInner initial={initial} /></SpaceCtx.Provider>;
}

function PortalInner({ initial }: { initial?: PublicPayload | null }) {
  const { base, admin } = useSpace();
  const [payload, setPayload] = useState<PublicPayload | null>(initial ?? null);
  const [error, setError] = useState<string | null>(null);
  const [fid, setFid] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("today");
  const [picking, setPicking] = useState(false);
  const [modal, setModal] = useState<Slot | null>(null);
  const [tick, setTick] = useState(0);
  const [search, setSearch] = useState("");
  const [jump, setJump] = useState<{ kind: "section" | "room" | "faculty" | "course"; id: string } | null>(null);
  const [navOpen, setNavOpen] = useState(false);

  const load = () => fetch(`${base}/api/timetable`, { cache: "no-store" }).then((r) => r.json()).then(setPayload).catch((e) => setError(String(e)));
  useEffect(() => {
    if (!initial) load();
    const params = new URLSearchParams(window.location.search);
    const fromLink = params.get("f");
    try {
      if (fromLink) { localStorage.setItem(FID_KEY, fromLink); setFid(fromLink); }
      else setFid(localStorage.getItem(FID_KEY));
    } catch { if (fromLink) setFid(fromLink); }
    if (params.get("alerts")) setTab("alerts");
    else if (params.get("reminders")) setTab("today");
    else { try { const t = localStorage.getItem(TAB_KEY) as Tab | null; if (t && TABS.some(([k]) => k === t)) setTab(t); } catch {} }
    // Deep links from the static pages and search results: #section=26BT01, #faculty=GVN, #room=CR05, #course=CODE, or just #rooms.
    const h = decodeURIComponent(location.hash.slice(1));
    const m = h.match(/^(section|room|faculty|course)=(.+)$/);
    if (m) setTimeout(() => go(m[1] as any, m[2]), 0);
    else if (TABS.some(([k]) => k === h)) setTab(h as Tab);
    const t = setInterval(() => setTick((x) => x + 1), 30000);
    const refresh = setInterval(load, 5 * 60000);
    return () => { clearInterval(t); clearInterval(refresh); };
  }, []);

  const data = payload?.data ?? null;
  const me: Faculty | null = useMemo(() => (data && fid ? data.faculty.find((f) => f.id === fid) ?? null : null), [data, fid]);
  useEffect(() => { if (data && !me) setPicking(true); }, [data, me]);

  const mySlots = useMemo(() => (data && me ? data.slots.filter((s) => s.facultyIds.includes(me.id)) : []), [data, me]);
  const seenVersions = useMemo(() => new Set((payload?.acks ?? []).filter((a) => a.facultyId === me?.id).map((a) => a.versionId)), [payload, me]);
  const unseen = useMemo(() => {
    if (!payload || !me) return 0;
    return payload.recentPublishes.filter((p) => !seenVersions.has(p.id) && (p.changes.length === 0 || p.changes.some((c) => c.affectedFacultyIds.includes(me.id)))).length;
  }, [payload, me, seenVersions]);
  const myPrefs: Prefs | undefined = useMemo(() => payload?.prefs.find((p) => p.facultyId === me?.id), [payload, me]);
  const seenAt = useMemo(() => new Map((payload?.acks ?? []).filter((a) => a.facultyId === me?.id).map((a) => [a.versionId, a.seenAt])), [payload, me]);

  // Opening the timetable counts as having seen it: every update that affects this person
  // is marked seen (with the time of this visit) as soon as their timetable is on screen.
  const acked = useRef(new Set<string>());
  useEffect(() => {
    if (!payload || !me) return;
    const due = payload.recentPublishes.filter((p) => !seenVersions.has(p.id) && (p.changes.length === 0 || p.changes.some((c) => c.affectedFacultyIds.includes(me.id))) && !acked.current.has(`${me.id}:${p.id}`));
    if (!due.length) return;
    for (const p of due) acked.current.add(`${me.id}:${p.id}`);
    Promise.all(due.map((p) => fetch(`${base}/api/ack`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ versionId: p.id, facultyId: me.id }) }).catch(() => null))).then(() => load());
  }, [payload, me, seenVersions]);

  const pick = (f: Faculty) => { try { localStorage.setItem(FID_KEY, f.id); } catch {} setFid(f.id); setPicking(false); };
  const pickTab = (k: Tab) => { setTab(k); setJump(null); setNavOpen(false); try { localStorage.setItem(TAB_KEY, k); } catch {} };
  const go = (kind: "section" | "room" | "faculty" | "course", id: string) => { setJump({ kind, id }); setTab(kind === "section" ? "sections" : kind === "room" ? "rooms" : kind === "course" ? "courses" : "people"); setSearch(""); setNavOpen(false); };

  if (error) return <Shell site={payload?.site} navOpen={navOpen} setNavOpen={setNavOpen} tab={tab} onTab={pickTab} unseen={0}><div className="app-content"><div className="notice bad">Could not load the timetable: {error}</div></div></Shell>;
  if (!payload) return <Shell navOpen={navOpen} setNavOpen={setNavOpen} tab={tab} onTab={pickTab} unseen={0}><div className="app-content"><LoadingScreen /></div></Shell>;
  if (!data || !payload.version) return (
    <Shell site={payload.site} navOpen={navOpen} setNavOpen={setNavOpen} tab={tab} onTab={pickTab} unseen={0}>
      <div className="app-content"><div className="card empty">
        <div className="empty-art">📅</div>
        <h2>No timetable published yet</h2>
        <p className="muted">When the Time Table Committee publishes the semester timetable, this page fills in on its own and every faculty member can open it from this same link.</p>
        <a className="btn" href={admin}>TTC sign-in</a>
      </div></div>
    </Shell>
  );

  const weekInfo = weekOfSemester(data, mySlots[0]?.semester);
  const results = search.trim().length >= 2 ? searchAll(data, search.trim()) : null;
  const activeLabel = TABS.find(([k]) => k === tab)?.[1] ?? "Today";
  const showRail = tab !== "alerts" && (payload.announcements.length > 0 || payload.recentPublishes.length > 0);

  return (
    <Shell
      site={payload.site}
      tab={tab}
      onTab={pickTab}
      unseen={unseen}
      me={me}
      weekInfo={weekInfo}
      onPickMe={() => { setPicking(true); setNavOpen(false); }}
      navOpen={navOpen}
      setNavOpen={setNavOpen}
      eyebrow={weekInfo ?? payload.site.department}
      title={activeLabel}
      search={
        <div className="search-wrap app-search">
          <input id="global-search" type="search" placeholder="Find a course, section, room or person…" value={search} onChange={(e) => setSearch(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") setSearch(""); }} onBlur={() => setTimeout(() => setSearch(""), 180)} />
          {results && (
            <div className="search-results">
              {results.length === 0 && <div className="muted small" style={{ padding: 10 }}>Nothing matches “{search}”.</div>}
              {results.map((r) => <button key={r.kind + r.id} onClick={() => go(r.kind, r.id)}><span className={`pill light`}>{r.kind}</span> {r.label}<small>{r.sub}</small></button>)}
            </div>
          )}
        </div>
      }
      rail={showRail ? (
        <aside className="app-rail no-print" aria-label="Alerts">
          <div className="app-rail-head">
            <span className="app-rail-title">
              <NavIcon tab="alerts" />
              <span>Alerts</span>
            </span>
            {unseen > 0 && <span className="badge">{unseen}</span>}
          </div>
          <div className="app-rail-list">
            {payload.announcements.filter((a) => audienceIncludes(a, me, payload)).slice(0, 3).map((a) => (
              <button key={"ra" + a.id} type="button" className="rail-item" onClick={() => pickTab("alerts")}>
                <span className="rail-dot" aria-hidden="true" />
                <span className="rail-body">
                  <b>{a.title}</b>
                  <small>{fmtDate(a.createdAt)}</small>
                </span>
              </button>
            ))}
            {payload.recentPublishes.slice(0, 5).map((p) => {
              const isUnseen = !!me && !seenVersions.has(p.id) && (p.changes.length === 0 || p.changes.some((c) => c.affectedFacultyIds.includes(me.id)));
              return (
                <button key={"rp" + p.id} type="button" className={`rail-item ${isUnseen ? "unread" : ""}`} onClick={() => pickTab("alerts")}>
                  <span className={`rail-dot ${isUnseen ? "on" : ""}`} aria-hidden="true" />
                  <span className="rail-body">
                    <b>Version {p.id}</b>
                    <small>{p.changes.length === 0 ? "First publish" : `${p.changes.length} change${p.changes.length === 1 ? "" : "s"}`} · {fmtDate(p.publishedAt)}</small>
                  </span>
                </button>
              );
            })}
          </div>
          <button type="button" className="btn sm app-rail-more" onClick={() => pickTab("alerts")}>View alerts</button>
        </aside>
      ) : undefined}
    >
      <div className="app-content">
        {tab === "today" && me && <Today me={me} slots={mySlots} payload={payload} prefs={myPrefs} unseen={unseen} goAlerts={() => pickTab("alerts")} onCell={setModal} tick={tick} onPrefs={load} />}
        {tab === "today" && !me && <div className="card empty"><div className="empty-art">👋</div><h2>Welcome</h2><p className="muted">Choose your name once and this device will remember you. No password needed.</p><button className="btn primary" onClick={() => setPicking(true)}>Choose my name</button></div>}
        {tab === "week" && me && <MyWeek me={me} slots={mySlots} payload={payload} onCell={setModal} />}
        {tab === "week" && !me && <div className="card"><p>Pick your name to see your week.</p><button className="btn primary" onClick={() => setPicking(true)}>Choose my name</button></div>}
        {tab === "sections" && <Sections payload={payload} onCell={setModal} initial={jump?.kind === "section" ? jump.id : undefined} />}
        {tab === "rooms" && <Rooms payload={payload} onCell={setModal} initial={jump?.kind === "room" ? jump.id : undefined} />}
        {tab === "students" && <Students />}
        {tab === "courses" && <Courses payload={payload} onCell={setModal} onFaculty={(id) => go("faculty", id)} initial={jump?.kind === "course" ? jump.id : undefined} />}
        {tab === "alerts" && <Alerts payload={payload} me={me} seen={seenVersions} seenAt={seenAt} onAck={async (vid) => { if (!me) return; await fetch(`${base}/api/ack`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ versionId: vid, facultyId: me.id }) }); load(); }} />}
        {tab === "people" && <People payload={payload} me={me} onCell={setModal} initial={jump?.kind === "faculty" ? jump.id : undefined} />}

        <div className="footer">
          Version {payload.version.id} · published {fmtDate(payload.version.publishedAt)} · {payload.site.institute}
          <br />Only the Time Table Committee can publish changes. If something looks wrong, reply to the timetable email.
        </div>
      </div>
      {picking && <FacultyPicker faculty={data.faculty} onPick={pick} onClose={me ? () => setPicking(false) : undefined} />}
      {modal && <SlotModal slot={modal} data={data} onClose={() => setModal(null)} />}
    </Shell>
  );
}

/** Changes of the version currently published (sent once, under its id in recentPublishes). */
function liveChangesOf(p: PublicPayload): Change[] {
  return p.changes.length ? p.changes : (p.recentPublishes.find((r) => r.id === p.version?.id)?.changes ?? []);
}
function initials(name: string) { return name.replace(/^(Dr|Prof|Mr|Ms|Mrs)\.?\s+/i, "").split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase(); }

function searchAll(data: NonNullable<PublicPayload["data"]>, q: string) {
  const l = q.toLowerCase();
  const out: { kind: "section" | "room" | "faculty" | "course"; id: string; label: string; sub: string }[] = [];
  for (const f of data.faculty) if (`${f.name} ${f.id} ${f.department ?? ""}`.toLowerCase().includes(l)) out.push({ kind: "faculty", id: f.id, label: f.name, sub: [f.id !== f.name ? f.id : "", f.department, f.designation].filter(Boolean).join(" · ") });
  const rooms = new Set<string>(), sections = new Map<string, string>(), codes = new Map<string, Slot>();
  for (const s of data.slots) {
    if (s.room.toLowerCase().includes(l)) rooms.add(s.room);
    for (const b of slotBatches(s.batch)) if (b.toLowerCase().includes(l)) sections.set(b, s.semester);
    if (s.subjectCode.toLowerCase().includes(l) || s.subjectName.toLowerCase().includes(l)) codes.set(s.subjectCode, s);
  }
  for (const [b, sem] of [...sections].sort()) out.push({ kind: "section", id: b, label: `Section ${b}`, sub: sem });
  for (const r of [...rooms].sort()) out.push({ kind: "room", id: r, label: r, sub: `${data.slots.filter((s) => s.room === r).length} periods/week` });
  for (const s of codes.values()) { const who = [...new Set(data.slots.filter((x) => x.subjectCode === s.subjectCode).flatMap((x) => x.facultyIds))]; out.push({ kind: "course", id: s.subjectCode, label: `${s.subjectCode}${subjectTitle(s.subjectCode, s.subjectName) ? " " + s.subjectName : ""}`, sub: `${s.semester} · ${who.length} faculty: ${who.slice(0, 4).map((id) => facultyName(data, id)).join(", ")}${who.length > 4 ? "…" : ""}` }); }
  return out.slice(0, 12);
}

function Shell({
  children, site, tab, onTab, unseen, me, weekInfo, onPickMe, navOpen, setNavOpen, eyebrow, title, search, rail,
}: {
  children: React.ReactNode;
  site?: PublicPayload["site"];
  tab: Tab;
  onTab: (k: Tab) => void;
  unseen: number;
  me?: Faculty | null;
  weekInfo?: string | null;
  onPickMe?: () => void;
  navOpen: boolean;
  setNavOpen: (v: boolean) => void;
  eyebrow?: string;
  title?: string;
  search?: React.ReactNode;
  rail?: React.ReactNode;
}) {
  return (
    <>
      <div className={`app-shell ${rail ? "has-rail" : ""}`}>
        {navOpen && <div className="sidebar-backdrop no-print" onClick={() => setNavOpen(false)} aria-hidden="true" />}

        <aside className={`app-sidebar no-print ${navOpen ? "open" : ""}`} aria-label="Primary navigation">
          <div className="app-brand">
            <div className="brand-mark">TT</div>
            <div className="app-brand-text">
              <div className="brand-title">JUIT Timetable</div>
              <div className="sub">{site?.department ?? "JUIT Solan"}</div>
            </div>
            <button type="button" className="btn sm mobile-close-btn" onClick={() => setNavOpen(false)} aria-label="Close navigation">✕</button>
          </div>

          <nav className="app-nav" role="tablist" aria-label="Timetable views">
            {TABS.map(([k, label]) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={tab === k}
                className={`app-nav-item ${tab === k ? "active" : ""}`}
                onClick={() => onTab(k)}
              >
                <NavIcon tab={k} />
                <span className="app-nav-label">{label}</span>
                {k === "alerts" && unseen > 0 && <span className="badge" aria-label={`${unseen} unseen`}>{unseen}</span>}
              </button>
            ))}
          </nav>

          <div className="app-sidebar-foot">
            {weekInfo && <div className="app-week-chip">{weekInfo}</div>}
            {onPickMe && (
              <button type="button" className="app-user" onClick={onPickMe} title="Switch person">
                {me ? (
                  <>
                    <span className="avatar">{initials(me.name)}</span>
                    <span className="app-user-text">
                      <b>{me.name}</b>
                      <small>{me.id}</small>
                    </span>
                  </>
                ) : (
                  <>
                    <span className="avatar">?</span>
                    <span className="app-user-text">
                      <b>Choose your name</b>
                      <small>No password needed</small>
                    </span>
                  </>
                )}
              </button>
            )}
          </div>
        </aside>

        <div className="app-main">
          <header className="app-header no-print">
            <div className="app-header-left">
              <button type="button" className="btn sm mobile-menu-btn" onClick={() => setNavOpen(true)} aria-label="Open navigation">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
              </button>
              <div className="app-heading">
                {eyebrow && <div className="app-eyebrow">{eyebrow}</div>}
                <div className="app-title">{title ?? "JUIT Timetable"}</div>
              </div>
            </div>
            {search}
          </header>

          {children}
        </div>

        {rail}
      </div>
      <ThemeToggle />
    </>
  );
}

function minutesUntil(hhmm: string, now: string) {
  const [h1, m1] = hhmm.split(":").map(Number), [h2, m2] = now.split(":").map(Number);
  return h1 * 60 + m1 - (h2 * 60 + m2);
}

function Today({ me, slots, payload, prefs, unseen, goAlerts, onCell, tick, onPrefs }: { me: Faculty; slots: Slot[]; payload: PublicPayload; prefs?: Prefs; unseen: number; goAlerts: () => void; onCell: (s: Slot) => void; tick: number; onPrefs: () => void }) {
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
    <div className="stack">
      <div className="grid stats today-stats">
        <div className="stat"><div className="n">{slots.length}</div><div className="l">periods / week</div></div>
        <div className="stat"><div className="n">{slots.filter((s) => s.type === "Lecture").length}</div><div className="l">lectures</div></div>
        <div className="stat"><div className="n">{slots.filter((s) => s.type === "Lab").length}</div><div className="l">labs</div></div>
        <div className="stat"><div className="n">{slots.filter((s) => s.type === "Tutorial").length}</div><div className="l">tutorials</div></div>
      </div>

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

      <div className="grid two">
        <div className="stack">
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
            <div className="table-wrap">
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
    </div>
  );
}

function ReminderCard({ me, prefs, payload, onSaved }: { me: Faculty; prefs?: Prefs; payload: PublicPayload; onSaved: () => void }) {
  const { base, admin } = useSpace();
  const [busy, setBusy] = useState(false);
  const daily = prefs?.dailyReminder ?? true;
  const changes = prefs?.changeEmails ?? true;
  const s = payload.settings;
  const hour = `${String(s.reminderHour).padStart(2, "0")}:00`;
  const save = async (patch: Partial<Prefs>) => {
    setBusy(true);
    try { await fetch(`${base}/api/prefs`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ facultyId: me.id, ...patch }) }); onSaved(); } finally { setBusy(false); }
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
      {!s.reminderEnabled && <p className="muted small">The office has paused morning reminders for everyone.</p>}
    </div>
  );
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [state, setState] = useState<"idle" | "done" | "fail">("idle");
  const flash = (s: "done" | "fail") => { setState(s); setTimeout(() => setState("idle"), 1800); };
  return <button className="btn sm" onClick={() => { (navigator.clipboard?.writeText(text) ?? Promise.reject()).then(() => flash("done")).catch(() => flash("fail")); }}>{state === "done" ? "Copied" : state === "fail" ? "Select & copy the text" : label}</button>;
}

function groupSubjects(slots: Slot[]) {
  const m = new Map<string, { k: string; code: string; name: string; cls: string; type: string; n: number }>();
  for (const s of slots) { const k = `${s.subjectCode}|${s.semester}|${s.section}|${s.type}|${s.batch ?? ""}`; const g = m.get(k) ?? { k, code: s.subjectCode, name: s.subjectName, cls: `${s.semester}${s.section ? " " + s.section : ""}${s.batch ? " · " + batchLabel(s.batch) : ""}`, type: s.type, n: 0 }; g.n++; m.set(k, g); }
  return [...m.values()].sort((a, b) => a.cls.localeCompare(b.cls) || a.code.localeCompare(b.code));
}

function audienceIncludes(a: Announcement, me: Faculty | null, payload: PublicPayload) {
  if (a.audience.kind === "all") return true;
  if (!me) return false;
  if (a.audience.kind === "faculty") return a.audience.ids.includes(me.id);
  const sem = a.audience.semester;
  return payload.data?.slots.some((s) => s.semester === sem && s.facultyIds.includes(me.id)) ?? false;
}

function MyWeek({ me, slots, payload, onCell }: { me: Faculty; slots: Slot[]; payload: PublicPayload; onCell: (s: Slot) => void }) {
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

function Sections({ payload, onCell, initial }: { payload: PublicPayload; onCell: (s: Slot) => void; initial?: string }) {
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
function groupByCode(slots: Slot[]) {
  const m = new Map<string, { k: string; code: string; name: string; type: string; fac: string[]; n: number }>();
  for (const s of slots) { const k = `${s.subjectCode}|${s.type}`; const g = m.get(k) ?? { k, code: s.subjectCode, name: s.subjectName, type: s.type, fac: [], n: 0 }; g.n++; for (const f of s.facultyIds) if (!g.fac.includes(f)) g.fac.push(f); m.set(k, g); }
  return [...m.values()].sort((a, b) => a.code.localeCompare(b.code));
}

function Rooms({ payload, onCell, initial }: { payload: PublicPayload; onCell: (s: Slot) => void; initial?: string }) {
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

/** Student lists: tick one or more batches and download them as one Excel workbook. */
function Students() {
  const { base, admin } = useSpace();
  const [info, setInfo] = useState<{ ok: boolean; error?: string; updatedAt?: string | null; total?: number; batches: { year: string; batch: string; students: number }[] } | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [q, setQ] = useState("");
  useEffect(() => { fetch(`${base}/api/students?t=${Date.now()}`, { cache: "no-store" }).then((r) => r.json()).then(setInfo).catch((e) => setInfo({ ok: false, error: String(e), batches: [] })); }, [base]);
  const years = useMemo(() => { const m = new Map<string, { batch: string; students: number }[]>(); for (const b of info?.batches ?? []) m.set(b.year, [...(m.get(b.year) ?? []), b]); return [...m]; }, [info]);
  const toggle = (b: string) => setPicked((p) => { const n = new Set(p); n.has(b) ? n.delete(b) : n.add(b); return n; });
  const setMany = (bs: string[], on: boolean) => setPicked((p) => { const n = new Set(p); for (const b of bs) on ? n.add(b) : n.delete(b); return n; });
  const count = (info?.batches ?? []).filter((b) => picked.has(b.batch)).reduce((a, b) => a + b.students, 0);
  const sel = [...picked].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const href = `${base}/api/students?batches=${encodeURIComponent(sel.join(","))}`;
  const match = (b: string) => !q || b.toLowerCase().includes(q.toLowerCase());
  if (!info) return <div className="card muted">Loading batches…</div>;
  return (
    <div className="card">
      <div className="row between" style={{ flexWrap: "wrap", gap: 8 }}>
        <div><h2>Students by batch</h2><p className="muted small" style={{ margin: "4px 0 0" }}>Tick the batches you need — one Excel file with a sheet per batch (enrollment no, name, email){info.total ? ` · ${info.total.toLocaleString("en-IN")} students in ${info.batches.length} batches` : ""}{info.updatedAt ? ` · list ${(info as any).builtIn ? "as of" : "updated"} ${(info as any).builtIn ? info.updatedAt : fmtDate(info.updatedAt)}` : ""}.</p></div>
        <div className="row" style={{ gap: 8 }}>
          <input type="search" placeholder="Filter batches…" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: 160 }} />
          <a className={`btn sm primary ${sel.length ? "" : "disabled"}`} href={sel.length ? href : undefined} download data-export={sel.length ? "students" : undefined} data-export-id={sel.join(",")} aria-disabled={!sel.length} onClick={(e) => { if (!sel.length) e.preventDefault(); }}>⬇ Download {sel.length ? `${sel.length} batch${sel.length === 1 ? "" : "es"} · ${count} students` : "— pick batches"}</a>
          {sel.length > 0 && <button className="btn sm" onClick={() => setPicked(new Set())}>Clear</button>}
        </div>
      </div>
      {!info.ok && <div className="notice bad small" style={{ marginTop: 10 }}>{info.error}</div>}
      {info.ok && info.batches.length === 0 && <div className="notice small" style={{ marginTop: 10 }}>No student list has been uploaded yet. TTC: open <a href={admin}>Admin → People → Student lists by batch</a> and upload the batch workbook once; the batches appear here immediately.</div>}
      {years.map(([year, bs]) => {
        const shown = bs.filter((b) => match(b.batch)); if (!shown.length) return null;
        const allOn = shown.every((b) => picked.has(b.batch));
        return (
          <div key={year} style={{ marginTop: 14 }}>
            <div className="row between"><h3 style={{ margin: 0 }}>{year} <span className="muted small">· {bs.length} batches · {bs.reduce((a, b) => a + b.students, 0)} students</span></h3><button className="btn sm" onClick={() => setMany(shown.map((b) => b.batch), !allOn)}>{allOn ? "Unselect all" : "Select all"}</button></div>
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
function Courses({ payload, onCell, onFaculty, initial }: { payload: PublicPayload; onCell: (s: Slot) => void; onFaculty: (id: string) => void; initial?: string }) {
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

function Alerts({ payload, me, seen, seenAt, onAck }: { payload: PublicPayload; me: Faculty | null; seen: Set<number>; seenAt: Map<number, string>; onAck: (versionId: number) => void }) {
  const [filter, setFilter] = useState<"mine" | "all">(me ? "mine" : "all");
  const anns = payload.announcements.filter((a) => filter === "all" || audienceIncludes(a, me, payload));
  const pubs = payload.recentPublishes.map((p) => ({ ...p, shown: filter === "mine" && me ? p.changes.filter((c) => c.affectedFacultyIds.includes(me.id)) : p.changes })).filter((p) => p.changes.length === 0 || p.shown.length > 0 || filter === "all");
  return (
    <div className="stack">
      <div className="row between">
        <h2>Alerts</h2>
        <div className="tabs" style={{ margin: 0 }}>
          <button className={`tab ${filter === "mine" ? "active" : ""}`} onClick={() => setFilter("mine")} disabled={!me}>Mine</button>
          <button className={`tab ${filter === "all" ? "active" : ""}`} onClick={() => setFilter("all")}>Department-wide</button>
        </div>
      </div>
      {anns.map((a) => (
        <div key={"a" + a.id} className="alert-group">
          <div className="alert-head"><b>Announcement · {a.title}</b><span className="muted small">{fmtDate(a.createdAt)}</span></div>
          <div className="alert-item" style={{ whiteSpace: "pre-wrap" }}>{a.body}</div>
        </div>
      ))}
      {pubs.map((p) => {
        const mineAffected = me && (p.changes.length === 0 || p.changes.some((c) => c.affectedFacultyIds.includes(me.id)));
        return (
          <div key={p.id} className="alert-group">
            <div className="alert-head">
              <div><b>Timetable version {p.id}</b> <span className="muted small">· {fmtDate(p.publishedAt)} · {p.changes.length === 0 ? "first publish of the semester" : `${p.changes.length} change${p.changes.length > 1 ? "s" : ""}${filter === "mine" ? `, ${p.shown.length} affecting you` : ""}`}</span></div>
              {me && mineAffected && (seen.has(p.id) ? <span className="pill good" title="Marked automatically when you opened your timetable">✓ Seen · {fmtDate(seenAt.get(p.id) ?? "")}</span> : <span className="pill warn">Marking as seen…</span>)}
            </div>
            {p.note && <div className="alert-note"><b>TTC note:</b> {p.note}</div>}
            {p.shown.slice(0, 60).map((c) => <ChangeRow key={c.id} c={c} mine={!!me && c.affectedFacultyIds.includes(me.id)} />)}
            {p.shown.length > 60 && <div className="alert-item muted small">…and {p.shown.length - 60} more.</div>}
          </div>
        );
      })}
      {anns.length === 0 && pubs.length === 0 && <div className="card empty"><div className="empty-art">✓</div><p className="muted">Nothing here yet. Changes to your classes and office announcements will appear here.</p></div>}
    </div>
  );
}

const CHANGE_LABEL: Record<Change["type"], string> = { added: "New", removed: "Removed", moved: "Moved", reassigned: "Reassigned", room_changed: "Room", details_changed: "Details", grid_changed: "Timing" };
export function ChangeRow({ c, mine }: { c: Change; mine?: boolean }) {
  return <div className={`alert-item ${mine ? "mine" : ""}`}><span className={`chg ${c.type}`}>{CHANGE_LABEL[c.type]}</span><span>{c.text}</span></div>;
}

function People({ payload, me, onCell, initial }: { payload: PublicPayload; me: Faculty | null; onCell: (s: Slot) => void; initial?: string }) {
  const data = payload.data!;
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<string[]>(me ? [me.id] : []);
  const [view, setView] = useState<string | null>(initial ?? null);
  useEffect(() => { if (initial) setView(initial); }, [initial]);
  const list = data.faculty.filter((f) => `${f.name} ${f.designation ?? ""} ${f.id} ${f.department ?? ""}`.toLowerCase().includes(q.toLowerCase())).sort((a, b) => a.name.localeCompare(b.name));
  const load = (id: string) => data.slots.filter((s) => s.facultyIds.includes(id)).length;
  const busy = new Set(data.slots.filter((s) => s.facultyIds.some((id) => sel.includes(id))).map((s) => `${s.day}|${s.period}`));
  const free = DAYS.map((d) => ({ d, periods: data.periods.filter((p) => !p.isBreak && !busy.has(`${d}|${p.number}`)).map((p) => p.number) }));
  const viewing = view ? data.faculty.find((f) => f.id === view) : null;
  return (
    <div className="grid two">
      <div className="card">
        <div className="row between"><h2>Faculty directory</h2><input type="search" placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: 200 }} /></div>
        <p className="muted small" style={{ margin: "4px 0 8px" }}>Tick people to find periods when all of them are free.</p>
        <div className="table-wrap">
          <table><thead><tr><th></th><th>Name</th><th>Load</th><th>Contact</th><th></th></tr></thead>
            <tbody>{list.map((f) => (
              <tr key={f.id}>
                <td><input type="checkbox" checked={sel.includes(f.id)} onChange={(e) => setSel(e.target.checked ? [...sel, f.id] : sel.filter((x) => x !== f.id))} title="Include in free-slot finder" /></td>
                <td><b>{f.name}</b><div className="muted small">{[f.id !== f.name ? f.id : "", f.department, f.designation, f.role !== "Faculty" ? f.role : "", f.onLeave ? "on leave" : ""].filter(Boolean).join(" · ")}</div></td>
                <td>{load(f.id)}/wk</td>
                <td className="small">{f.email ? <a href={`mailto:${f.email}`}>{f.email}</a> : <span className="muted">—</span>}{f.phone ? <div>{f.phone}</div> : null}</td>
                <td><button className="btn sm" onClick={() => setView(f.id)}>Timetable</button></td>
              </tr>
            ))}</tbody></table>
        </div>
      </div>
      <div className="stack">
        {viewing && (
          <div className="card">
            <div className="row between"><h2>{viewing.name}</h2><div className="row"><DownloadButton kind="faculty" id={viewing.id} label="Download" /><button className="btn sm" onClick={() => setView(null)}>Close</button></div></div>
            <TimetableGrid slots={data.slots.filter((s) => s.facultyIds.includes(viewing.id))} periods={data.periods} mode="faculty" onCell={onCell} />
          </div>
        )}
        <div className="card">
          <h2>Common free periods</h2>
          {sel.length === 0 ? <p className="muted">Nobody selected. Tick names in the directory.</p> : (
            <div className="table-wrap"><table><thead><tr><th>Day</th><th>Free for {sel.map((id) => facultyName(data, id).split(" ").slice(-1)[0]).join(", ")}</th></tr></thead>
              <tbody>{free.map((r) => <tr key={r.d}><td><b>{r.d}</b></td><td>{r.periods.length ? r.periods.map((p) => `P${p}`).join(", ") : <span className="muted">none</span>}</td></tr>)}</tbody></table></div>
          )}
        </div>
      </div>
    </div>
  );
}
