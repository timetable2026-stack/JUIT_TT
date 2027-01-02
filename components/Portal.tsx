"use client";
// What everyone sees: loads the timetable, remembers who you are, and shows one tab per file in ./portal.
import { useEffect, useMemo, useRef, useState } from "react";
import type { Ack, Faculty, Prefs, PublicPayload, Slot } from "@/lib/types";
import { safeDecode } from "@/lib/text";
import { ThemeToggle } from "./ThemeToggle";
import { LoadingScreen } from "./LoadingScreen";
import { fmtDate, useSpace, SpaceCtx, FacultyPicker, SlotModal, weekOfSemester } from "./shared";
import { Alerts } from "./portal/Alerts";
import { Courses } from "./portal/Courses";
import { MyWeek } from "./portal/MyWeek";
import { People } from "./portal/People";
import { Rooms } from "./portal/Rooms";
import { Sections } from "./portal/Sections";
import { Students } from "./portal/Students";
import { Today } from "./portal/Today";
import { postJson, initials, searchAll } from "./portal/util";

type Tab = "today" | "week" | "sections" | "rooms" | "courses" | "students" | "alerts" | "people";
const FID_KEY = "tt_fid";
const TABS: [Tab, string][] = [["today", "Today"], ["week", "My week"], ["sections", "Sections"], ["rooms", "Rooms"], ["courses", "Courses"], ["students", "Students"], ["alerts", "Alerts"], ["people", "Faculty"]];

const TAB_KEY = "tt_tab";

/** `base` = API prefix of this copy of the system ("" for the original, "/2026" for the current semester). */
export function Portal({ initial, base = "", adminPath = "/admin" }: { initial?: PublicPayload | null; base?: string; adminPath?: string } = {}) {
  return <SpaceCtx.Provider value={{ base, admin: adminPath }}><PortalInner initial={initial} /></SpaceCtx.Provider>;
}

function PortalInner({ initial }: { initial?: PublicPayload | null }) {
  const { base, admin } = useSpace();
  const [payload, setPayload] = useState<PublicPayload | null>(initial ?? null);
  const [error, setError] = useState<string | null>(null);
  const [fid, setFid] = useState<string | null | undefined>(undefined); // undefined until this device's saved choice has been read
  const [tab, setTab] = useState<Tab>("today");
  const [picking, setPicking] = useState(false);
  const [modal, setModal] = useState<Slot | null>(null);
  const [tick, setTick] = useState(0);
  const [search, setSearch] = useState("");
  const [jump, setJump] = useState<{ kind: "section" | "room" | "faculty" | "course"; id: string } | null>(null);

  // What this visitor just did, kept over the server copy until that copy has caught up. The shared
  // cache may be a minute old, and nobody should see their own switch flip back.
  const own = useRef<{ acks: Ack[]; prefs: Map<string, Prefs> }>({ acks: [], prefs: new Map() });
  const withOwn = (p: PublicPayload): PublicPayload => {
    const { acks, prefs } = own.current;
    return {
      ...p,
      acks: [...p.acks, ...acks.filter((a) => !p.acks.some((x) => x.versionId === a.versionId && x.facultyId === a.facultyId))],
      prefs: [...p.prefs.filter((x) => !prefs.has(x.facultyId)), ...prefs.values()],
    };
  };
  // "no-cache" asks the server whether anything changed; if not, the answer is a few bytes.
  const load = () => fetch(`${base}/api/timetable`, { cache: "no-cache" })
    .then((r) => { if (!r.ok) throw new Error(`the server answered ${r.status}`); return r.json(); })
    .then((p: PublicPayload) => { setPayload(withOwn(p)); setError(null); })
    .catch((e) => setPayload((p) => { if (!p) setError(String(e?.message ?? e)); return p; })); // a failed refresh never hides a timetable already on screen
  useEffect(() => {
    if (!initial) load();
    const params = new URLSearchParams(window.location.search);
    const fromLink = params.get("f");
    try {
      if (fromLink) { localStorage.setItem(FID_KEY, fromLink); setFid(fromLink); }
      else setFid(localStorage.getItem(FID_KEY));
    } catch { setFid(fromLink); }
    if (params.get("alerts")) setTab("alerts");
    else if (params.get("reminders")) setTab("today");
    else { try { const t = localStorage.getItem(TAB_KEY) as Tab | null; if (t && TABS.some(([k]) => k === t)) setTab(t); } catch {} }
    // Deep links from the static pages and search results: #section=26BT01, #faculty=GVN, #room=CR05, #course=CODE, or just #rooms.
    const h = safeDecode(location.hash.slice(1));
    const m = h.match(/^(section|room|faculty|course)=(.+)$/);
    if (m) setTimeout(() => go(m[1] as any, m[2]), 0);
    else if (TABS.some(([k]) => k === h)) setTab(h as Tab);
    const t = setInterval(() => setTick((x) => x + 1), 30000);
    const refresh = setInterval(load, 5 * 60000);
    return () => { clearInterval(t); clearInterval(refresh); };
  }, []);

  const data = payload?.data ?? null;
  const me: Faculty | null = useMemo(() => (data && fid ? data.faculty.find((f) => f.id === fid) ?? null : null), [data, fid]);
  useEffect(() => { if (data && fid !== undefined && !me) setPicking(true); }, [data, me, fid]);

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
    postJson(`${base}/api/ack`, { versionIds: due.map((p) => p.id), facultyId: me.id }).then(({ seenAt }) => {
      own.current.acks.push(...due.map((p) => ({ versionId: p.id, facultyId: me.id, seenAt })));
      setPayload((p) => p && withOwn(p));
    }).catch(() => { for (const p of due) acked.current.delete(`${me.id}:${p.id}`); }); // tried again at the next refresh
  }, [payload, me, seenVersions]);

  const pick = (f: Faculty) => { try { localStorage.setItem(FID_KEY, f.id); } catch {} setFid(f.id); setPicking(false); };
  const pickTab = (k: Tab) => { setTab(k); setJump(null); try { localStorage.setItem(TAB_KEY, k); } catch {} };
  const go = (kind: "section" | "room" | "faculty" | "course", id: string) => { setJump({ kind, id }); setTab(kind === "section" ? "sections" : kind === "room" ? "rooms" : kind === "course" ? "courses" : "people"); setSearch(""); };

  if (error) return <Shell site={payload?.site}><div className="container"><div className="notice bad">Could not load the timetable: {error}</div></div></Shell>;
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

  return (
    <Shell site={payload.site} right={
      <>
        {weekInfo && <span className="pill">{weekInfo}</span>}
        <button className="btn sm who" onClick={() => setPicking(true)} title="Switch person">{me ? <><span className="avatar">{initials(me.name)}</span>{me.name}</> : "Choose your name"}</button>
      </>
    }>
      <div className="container">
        <div className="toolbar no-print">
          <div className="tabs" role="tablist" aria-label="Timetable views">
            {TABS.map(([k, label]) => (
              <button key={k} role="tab" aria-selected={tab === k} className={`tab ${tab === k ? "active" : ""}`} onClick={() => pickTab(k)}>{label}{k === "alerts" && unseen > 0 && <span className="badge" aria-label={`${unseen} unseen`}>{unseen}</span>}</button>
            ))}
          </div>
          <div className="search-wrap">
            <input id="global-search" type="search" placeholder="Find a course, section, room or person…" value={search} onChange={(e) => setSearch(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") setSearch(""); }} onBlur={() => setTimeout(() => setSearch(""), 180)} />
            {results && (
              <div className="search-results">
                {results.length === 0 && <div className="muted small" style={{ padding: 10 }}>Nothing matches “{search}”.</div>}
                {results.map((r) => <button key={r.kind + r.id} onClick={() => go(r.kind, r.id)}><span className={`pill light`}>{r.kind}</span> {r.label}<small>{r.sub}</small></button>)}
              </div>
            )}
          </div>
        </div>

        {tab === "today" && me && <Today me={me} slots={mySlots} payload={payload} prefs={myPrefs} unseen={unseen} goAlerts={() => setTab("alerts")} onCell={setModal} tick={tick} onPrefs={(p) => { own.current.prefs.set(p.facultyId, p); setPayload((x) => x && withOwn(x)); }} />}
        {tab === "today" && !me && <div className="card empty"><div className="empty-art">👋</div><h2>Welcome</h2><p className="muted">Choose your name once and this device will remember you. No password needed.</p><button className="btn primary" onClick={() => setPicking(true)}>Choose my name</button></div>}
        {tab === "week" && me && <MyWeek me={me} slots={mySlots} payload={payload} onCell={setModal} />}
        {tab === "week" && !me && <div className="card"><p>Pick your name to see your week.</p><button className="btn primary" onClick={() => setPicking(true)}>Choose my name</button></div>}
        {tab === "sections" && <Sections payload={payload} onCell={setModal} initial={jump?.kind === "section" ? jump.id : undefined} />}
        {tab === "rooms" && <Rooms payload={payload} onCell={setModal} initial={jump?.kind === "room" ? jump.id : undefined} />}
        {tab === "students" && <Students />}
        {tab === "courses" && <Courses payload={payload} onCell={setModal} onFaculty={(id) => go("faculty", id)} initial={jump?.kind === "course" ? jump.id : undefined} />}
        {tab === "alerts" && <Alerts payload={payload} me={me} seen={seenVersions} seenAt={seenAt} />}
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

function Shell({ children, site, right }: { children: React.ReactNode; site?: PublicPayload["site"]; right?: React.ReactNode }) {
  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <div className="brand-mark">TT</div>
            <div><div className="brand-title">JUIT Timetable</div><div className="sub">{site?.department ?? "JUIT Solan"}</div></div>
          </div>
          <div className="topbar-actions">{right}</div>
        </div>
      </header>
      {children}
      <ThemeToggle />
    </>
  );
}
