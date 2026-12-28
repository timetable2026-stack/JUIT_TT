"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Faculty, Prefs, PublicPayload, Slot } from "@/lib/types";
import { allSections, slotBatches } from "@/lib/exportGrid";
import { LoadingScreen } from "./LoadingScreen";
import { SpaceCtx, Topbar, FacultyPicker, SlotModal, fmtDate, useSpace, weekOfSemester } from "./shared";
import { initials, searchAll } from "./portal/helpers";
import { MyWeek, Today } from "./portal/TodayTab";
import { Courses, Rooms, Sections, Students } from "./portal/BrowseTabs";
import { Alerts, ChangeRow, People } from "./portal/AlertsAndPeople";

export { ChangeRow };

type Tab = "today" | "week" | "sections" | "rooms" | "courses" | "students" | "alerts" | "people";
type JumpKind = "section" | "room" | "faculty" | "course";
const FID_KEY = "tt_fid";
const SID_KEY = "tt_sid";
const ROLE_KEY = "tt_role";
const TAB_KEY = "tt_tab";
const TABS: [Tab, string][] = [["today", "Today"], ["week", "My week"], ["sections", "Sections"], ["rooms", "Rooms"], ["courses", "Courses"], ["students", "Students"], ["alerts", "Alerts"], ["people", "Faculty"]];

/** `base` = API prefix of this copy of the system ("" for the original, "/2026" for the current semester). */
export function Portal({ initial, base = "", adminPath = "/admin", banner }: { initial?: PublicPayload | null; base?: string; adminPath?: string; banner?: React.ReactNode } = {}) {
  return <SpaceCtx.Provider value={{ base, admin: adminPath }}><PortalInner initial={initial} banner={banner} /></SpaceCtx.Provider>;
}

function PortalInner({ initial, banner }: { initial?: PublicPayload | null; banner?: React.ReactNode }) {
  const { base, admin } = useSpace();
  const [payload, setPayload] = useState<PublicPayload | null>(initial ?? null);
  const [error, setError] = useState<string | null>(null);
  const [fid, setFid] = useState<string | null>(null);
  const [studentSec, setStudentSec] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("today");
  const [picking, setPicking] = useState<false | "student" | "faculty">(false);
  const [modal, setModal] = useState<Slot | null>(null);
  const [tick, setTick] = useState(0);

  const [search, setSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchIdx, setSearchIdx] = useState(0);
  const searchWrapRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const [jump, setJump] = useState<{ kind: JumpKind; id: string } | null>(null);

  const load = () => fetch(`${base}/api/timetable`, { cache: "no-store" })
    .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
    .then((d) => { setPayload(d); setError(null); })
    .catch((e) => setError(e instanceof Error ? e.message : String(e)));

  useEffect(() => {
    if (!initial) load();
    const params = new URLSearchParams(window.location.search);
    const fromLink = params.get("f");
    let storedFid: string | null = null;
    let storedSid: string | null = null;
    let storedRole: string | null = null;
    try {
      if (fromLink) {
        localStorage.setItem(FID_KEY, fromLink);
        localStorage.setItem(ROLE_KEY, "faculty");
        storedFid = fromLink;
        storedRole = "faculty";
      } else {
        storedFid = localStorage.getItem(FID_KEY);
        storedSid = localStorage.getItem(SID_KEY);
        storedRole = localStorage.getItem(ROLE_KEY);
      }
    } catch {
      if (fromLink) { storedFid = fromLink; storedRole = "faculty"; }
    }
    setFid(storedFid);
    setStudentSec(storedSid);

    if (params.get("alerts")) setTab("alerts");
    else if (params.get("reminders")) setTab("today");
    else {
      try {
        const t = localStorage.getItem(TAB_KEY) as Tab | null;
        if (t && TABS.some(([k]) => k === t)) setTab(t);
        else if (storedRole === "student" && !storedFid && !storedSid) setTab("sections");
      } catch {}
    }

    const h = decodeURIComponent(location.hash.slice(1));
    const m = h.match(/^(section|room|faculty|course)=(.+)$/);
    if (m) setTimeout(() => go(m[1] as JumpKind, m[2]), 0);
    else if (TABS.some(([k]) => k === h)) setTab(h as Tab);

    const t = setInterval(() => setTick((x) => x + 1), 30000);
    const refresh = setInterval(load, 5 * 60000);
    return () => { clearInterval(t); clearInterval(refresh); };
  }, []);

  useEffect(() => {
    if (!searchOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    window.addEventListener("pointerdown", onPointerDown);
    return () => window.removeEventListener("pointerdown", onPointerDown);
  }, [searchOpen]);

  useEffect(() => { setSearchIdx(0); }, [search]);

  const data = payload?.data ?? null;
  const me: Faculty | null = useMemo(() => (data && fid ? data.faculty.find((f) => f.id === fid) ?? null : null), [data, fid]);
  const sectionsList = useMemo(() => (data ? allSections(data) : []), [data]);
  const activeStudentSection = useMemo(() => (!me && studentSec && sectionsList.some((s) => s.id === studentSec) ? studentSec : null), [me, studentSec, sectionsList]);

  const mySlots = useMemo(() => {
    if (!data) return [];
    if (me) return data.slots.filter((s) => s.facultyIds.includes(me.id));
    if (activeStudentSection) return data.slots.filter((s) => slotBatches(s.batch).includes(activeStudentSection));
    return [];
  }, [data, me, activeStudentSection]);

  const seenVersions = useMemo(() => new Set((payload?.acks ?? []).filter((a) => a.facultyId === me?.id).map((a) => a.versionId)), [payload, me]);
  const unseen = useMemo(() => {
    if (!payload || !me) return 0;
    return payload.recentPublishes.filter((p) => !seenVersions.has(p.id) && (p.changes.length === 0 || p.changes.some((c) => c.affectedFacultyIds.includes(me.id)))).length;
  }, [payload, me, seenVersions]);
  const myPrefs: Prefs | undefined = useMemo(() => payload?.prefs.find((p) => p.facultyId === me?.id), [payload, me]);
  const seenAt = useMemo(() => new Map((payload?.acks ?? []).filter((a) => a.facultyId === me?.id).map((a) => [a.versionId, a.seenAt])), [payload, me]);

  const acked = useRef(new Set<string>());
  useEffect(() => {
    if (!payload || !me) return;
    const due = payload.recentPublishes.filter((p) => !seenVersions.has(p.id) && (p.changes.length === 0 || p.changes.some((c) => c.affectedFacultyIds.includes(me.id))) && !acked.current.has(`${me.id}:${p.id}`));
    if (!due.length) return;
    for (const p of due) acked.current.add(`${me.id}:${p.id}`);
    Promise.all(due.map((p) => fetch(`${base}/api/ack`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ versionId: p.id, facultyId: me.id }) }).catch(() => null))).then(() => load());
  }, [payload, me, seenVersions]);

  const pickFaculty = (f: Faculty) => {
    try {
      localStorage.setItem(FID_KEY, f.id);
      localStorage.setItem(ROLE_KEY, "faculty");
      localStorage.removeItem(SID_KEY);
    } catch {}
    setFid(f.id);
    setStudentSec(null);
    setPicking(false);
    if (tab === "sections" && !jump) pickTab("today");
  };

  const pickStudent = (sectionId: string) => {
    try {
      localStorage.setItem(ROLE_KEY, "student");
      localStorage.removeItem(FID_KEY);
      if (sectionId) localStorage.setItem(SID_KEY, sectionId);
      else localStorage.removeItem(SID_KEY);
    } catch {}
    setFid(null);
    setStudentSec(sectionId || null);
    setPicking(false);
    if (sectionId) pickTab("today");
    else pickTab("sections");
  };

  const pickTab = (k: Tab) => { setTab(k); setJump(null); try { localStorage.setItem(TAB_KEY, k); } catch {} };
  const go = (kind: JumpKind, id: string) => {
    setJump({ kind, id });
    setTab(kind === "section" ? "sections" : kind === "room" ? "rooms" : kind === "course" ? "courses" : "people");
    setSearch("");
    setSearchOpen(false);
  };

  useEffect(() => {
    const idx = TABS.findIndex(([k]) => k === tab);
    if (idx >= 0) tabRefs.current[idx]?.scrollIntoView({ behavior: "smooth", inline: "nearest", block: "nearest" });
  }, [tab]);

  if (error) return (
    <Shell site={payload?.site}>
      <div className="container">
        <div className="notice bad row between">
          <span>Could not load the timetable: {error}</span>
          <button type="button" className="btn sm" onClick={load}>Retry</button>
        </div>
      </div>
    </Shell>
  );
  if (!payload) return <Shell><LoadingScreen /></Shell>;
  if (!data || !payload.version) return (
    <Shell site={payload.site}>
      <div className="container"><div className="card empty">
        <div className="empty-art">📅</div>
        <h2>No timetable published yet</h2>
        <p className="muted">When the Time Table Committee publishes the semester timetable, this page fills in on its own and every faculty member can open it from this same link.</p>
        <a className="btn" href={admin}>TTC sign-in</a>
      </div></div>
    </Shell>
  );

  const weekInfo = weekOfSemester(data, mySlots[0]?.semester);
  const results = search.trim().length >= 2 ? searchAll(data, search.trim()) : null;
  const showResults = searchOpen && results !== null;
  const activeSectionInitial = jump?.kind === "section" ? jump.id : (activeStudentSection ?? undefined);

  const onTabKeyDown = (idx: number, e: React.KeyboardEvent<HTMLButtonElement>) => {
    let nextIdx: number | null = null;
    if (e.key === "ArrowRight") nextIdx = (idx + 1) % TABS.length;
    else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + TABS.length) % TABS.length;
    else if (e.key === "Home") nextIdx = 0;
    else if (e.key === "End") nextIdx = TABS.length - 1;
    if (nextIdx !== null) {
      e.preventDefault();
      const [nextKey] = TABS[nextIdx];
      pickTab(nextKey);
      tabRefs.current[nextIdx]?.focus();
    }
  };

  const onSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      if (searchOpen) { setSearchOpen(false); e.preventDefault(); }
      else if (search) { setSearch(""); e.preventDefault(); }
      return;
    }
    if (!results || results.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSearchOpen(true);
      setSearchIdx((i) => Math.min(results.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSearchOpen(true);
      setSearchIdx((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter" && showResults) {
      const hit = results[searchIdx];
      if (hit) { e.preventDefault(); go(hit.kind, hit.id); searchInputRef.current?.blur(); }
    }
  };

  const hasIdentity = Boolean(me || activeStudentSection);

  return (
    <Shell site={payload.site} right={
      <>
        {weekInfo && <span className="pill hide-sm">{weekInfo}</span>}
        <button type="button" className="btn sm who" onClick={() => setPicking(me ? "faculty" : "student")} title="Switch student section or teacher">
          {me ? <><span className="avatar">{initials(me.name)}</span><span className="who-name">{me.name}</span></> : activeStudentSection ? <span className="who-name">Section {activeStudentSection}</span> : "Pick my class"}
        </button>
      </>
    }>
      <div className="container">
        {banner}
        <div className="toolbar no-print">
          <div className="tabs" role="tablist" aria-label="Timetable views">
            {TABS.map(([k, label], idx) => (
              <button
                key={k}
                ref={(el) => { tabRefs.current[idx] = el; }}
                id={`tab-${k}`}
                type="button"
                role="tab"
                aria-selected={tab === k}
                aria-controls={`panel-${k}`}
                tabIndex={tab === k ? 0 : -1}
                className={`tab ${tab === k ? "active" : ""}`}
                onClick={() => pickTab(k)}
                onKeyDown={(e) => onTabKeyDown(idx, e)}
              >
                {label}
                {k === "alerts" && unseen > 0 && <span className="badge" aria-label={`${unseen} unseen`}>{unseen}</span>}
              </button>
            ))}
          </div>
          <div
            ref={searchWrapRef}
            className="search-wrap"
            onBlur={(e) => {
              if (!searchWrapRef.current?.contains(e.relatedTarget as Node | null)) setSearchOpen(false);
            }}
          >
            <input
              ref={searchInputRef}
              id="global-search"
              type="search"
              role="combobox"
              aria-label="Global timetable search"
              aria-expanded={showResults}
              aria-autocomplete="list"
              aria-controls="global-search-list"
              aria-activedescendant={showResults && results[searchIdx] ? `global-search-opt-${searchIdx}` : undefined}
              placeholder="Find a course, section, room or person…"
              value={search}
              onFocus={() => { if (search.trim().length >= 2) setSearchOpen(true); }}
              onChange={(e) => { setSearch(e.target.value); setSearchOpen(true); }}
              onKeyDown={onSearchKeyDown}
              autoComplete="off"
            />
            {showResults && (
              <div id="global-search-list" className="search-results" role="listbox" aria-label="Search results">
                {results.length === 0 && <div className="muted small" style={{ padding: 12 }}>Nothing matches “{search}”. Try a course code, section (e.g. 26BT01), room, or faculty name.</div>}
                {results.map((r, idx) => (
                  <button
                    key={`${r.kind}-${r.id}`}
                    id={`global-search-opt-${idx}`}
                    type="button"
                    role="option"
                    aria-selected={idx === searchIdx}
                    className={idx === searchIdx ? "active" : undefined}
                    onMouseEnter={() => setSearchIdx(idx)}
                    onClick={() => go(r.kind, r.id)}
                  >
                    <span className="pill light">{r.kind}</span>
                    <span>{r.label}</span>
                    <small>{r.sub}</small>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div id={`panel-${tab}`} role="tabpanel" aria-labelledby={`tab-${tab}`}>
          {tab === "today" && hasIdentity && (
            <Today
              me={me}
              sectionId={activeStudentSection}
              slots={mySlots}
              payload={payload}
              prefs={myPrefs}
              unseen={unseen}
              goAlerts={() => pickTab("alerts")}
              onCell={setModal}
              tick={tick}
              onPrefs={load}
              onSwitchIdentity={() => setPicking(me ? "faculty" : "student")}
            />
          )}
          {tab === "today" && !hasIdentity && (
            <div className="card empty">
              <div className="empty-art">👋</div>
              <h2>Who is checking the timetable?</h2>
              <p className="muted">Tap your role once and this device remembers it — no password or login needed.</p>
              <div className="welcome-role-grid">
                <button type="button" className="welcome-role-btn" onClick={() => setPicking("student")}>
                  <span className="welcome-role-emoji" aria-hidden="true">🎓</span>
                  <b>I&apos;m a Student</b>
                  <small>Pick your class or section (e.g. B1, 26BT01)</small>
                </button>
                <button type="button" className="welcome-role-btn" onClick={() => setPicking("faculty")}>
                  <span className="welcome-role-emoji" aria-hidden="true">👩‍🏫</span>
                  <b>I&apos;m a Teacher</b>
                  <small>Pick your name for daily classes &amp; reminders</small>
                </button>
              </div>
              <div className="row" style={{ justifyContent: "center", marginTop: 14 }}>
                <button type="button" className="btn sm" onClick={() => pickTab("sections")}>Or browse all sections directly →</button>
              </div>
            </div>
          )}
          {tab === "week" && hasIdentity && <MyWeek me={me} sectionId={activeStudentSection} slots={mySlots} payload={payload} onCell={setModal} />}
          {tab === "week" && !hasIdentity && (
            <div className="card empty">
              <h2>Your weekly timetable</h2>
              <p className="muted">First pick your student section or teacher name so we know which classes to show here.</p>
              <div className="row" style={{ justifyContent: "center" }}>
                <button type="button" className="btn primary" onClick={() => setPicking("student")}>I&apos;m a Student</button>
                <button type="button" className="btn" onClick={() => setPicking("faculty")}>I&apos;m a Teacher</button>
                <button type="button" className="btn" onClick={() => pickTab("sections")}>Browse sections</button>
              </div>
            </div>
          )}
          {tab === "sections" && <Sections payload={payload} onCell={setModal} initial={activeSectionInitial} onSectionChange={(sec) => { if (!me && sec) { setStudentSec(sec); try { localStorage.setItem(SID_KEY, sec); localStorage.setItem(ROLE_KEY, "student"); } catch {} } }} />}
          {tab === "rooms" && <Rooms payload={payload} onCell={setModal} initial={jump?.kind === "room" ? jump.id : undefined} />}
          {tab === "students" && <Students />}
          {tab === "courses" && <Courses payload={payload} onCell={setModal} onFaculty={(id) => go("faculty", id)} initial={jump?.kind === "course" ? jump.id : undefined} />}
          {tab === "alerts" && <Alerts payload={payload} me={me} seen={seenVersions} seenAt={seenAt} />}
          {tab === "people" && <People payload={payload} me={me} onCell={setModal} initial={jump?.kind === "faculty" ? jump.id : undefined} />}
        </div>

        <div className="footer">
          Version {payload.version.id} · published {fmtDate(payload.version.publishedAt)} · {payload.site.institute}
          <br />Only the Time Table Committee can publish changes. If something looks wrong, reply to the timetable email.
        </div>
      </div>
      {picking && (
        <FacultyPicker
          faculty={data.faculty}
          sections={sectionsList}
          initialMode={picking}
          onPick={pickFaculty}
          onPickStudent={pickStudent}
          onClose={() => setPicking(false)}
        />
      )}
      {modal && <SlotModal slot={modal} data={data} onClose={() => setModal(null)} />}
    </Shell>
  );
}

function Shell({ children, site, right }: { children: React.ReactNode; site?: PublicPayload["site"]; right?: React.ReactNode }) {
  return (
    <>
      <Topbar
        eyebrow="JUIT · Timetable"
        title={<div className="brand-title">JUIT Timetable</div>}
        subtitle={site?.department ?? "JUIT Solan"}
        right={right}
      />
      {children}
    </>
  );
}
