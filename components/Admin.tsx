"use client";
// The office's side of the site: sign-in, the side menu, and one screen per file in ./admin.
import { useEffect, useState } from "react";
import { ThemeToggle } from "./ThemeToggle";
import { LoadingScreen } from "./LoadingScreen";
import { Statistics } from "./Statistics";
import { Requests } from "./Requests";
import { useSpace, SpaceCtx } from "./shared";
import { Announce } from "./admin/Announce";
import { EmailLog } from "./admin/EmailLog";
import { Overview } from "./admin/Overview";
import { StudentsAdmin, People } from "./admin/People";
import { Reach } from "./admin/Reach";
import { Reminders } from "./admin/Reminders";
import { Setup } from "./admin/Setup";
import { Upload } from "./admin/Upload";
import { Versions } from "./admin/Versions";
import { type LiveVersion, type Status, type Section, api } from "./admin/api";

/** `base` = API prefix of this copy of the system ("" for the original, "/2026" for the current semester). */
export function Admin({ base = "", spaceLabel }: { base?: string; spaceLabel?: string } = {}) {
  return <SpaceCtx.Provider value={{ base, admin: base ? `${base}_admin` : "/admin" }}><AdminInner spaceLabel={spaceLabel} /></SpaceCtx.Provider>;
}

function AdminInner({ spaceLabel }: { spaceLabel?: string }) {
  const { base } = useSpace();
  const [status, setStatus] = useState<Status | null>(null);
  const [section, setSection] = useState<Section>("overview");
  const [pw, setPw] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [pendingReq, setPendingReq] = useState<number | null>(null);
  const reload = () => api<Status>(`${base}/api/admin/status`).then((st) => { setStatus(st); if (st.admin) api<{ pending: number }>(`${base}/api/admin/requests?count=1`).then((r) => setPendingReq(r.pending)).catch(() => {}); }).catch((e) => setErr(e.message));
  useEffect(() => { reload(); }, []);

  if (!status) return <AdminShell label={spaceLabel}><LoadingScreen message="Opening the TTC admin…" /></AdminShell>;
  if (!status.admin) return (
    <AdminShell label={spaceLabel}>
      <div className="container" style={{ maxWidth: 440 }}>
        <div className="card">
          <h2>TTC sign-in</h2>
          <p className="muted small">Only the Time Table Committee signs in. Faculty open the portal without a password.</p>
          <form onSubmit={async (e) => { e.preventDefault(); setErr(null); try { await api(`${base}/api/admin/login`, { method: "POST", body: JSON.stringify({ password: pw }) }); setPw(""); reload(); } catch (x: any) { setErr(x.message); } }} className="stack">
            <input id="admin-password" type="password" placeholder="Admin password" value={pw} onChange={(e) => setPw(e.target.value)} autoFocus />
            {err && <div className="notice bad small">{err}</div>}
            <button className="btn primary" type="submit">Sign in</button>
            <a className="small" href={base || "/"}>← Back to the portal</a>
          </form>
        </div>
      </div>
    </AdminShell>
  );

  const live = (status.versions?.find((v) => v.status === "published" && "faculty" in v) ?? null) as LiveVersion | null;
  const nav: [Section, string][] = [["overview", "Overview"], ["upload", "Upload & publish"], ["stats", "Load & statistics"], ["requests", pendingReq ? `Requests (${pendingReq})` : "Requests"], ["reminders", "Daily reminders"], ["announce", "Announcements"], ["reach", "Who has seen it"], ["versions", "Versions & rollback"], ["people", "People"], ["email", "Email log"], ["settings", "Setup"]];

  return (
    <AdminShell label={spaceLabel} right={<><a className="btn sm" href={base || "/"} target="_blank">Open portal ↗</a><button className="btn sm" onClick={async () => { await api(`${base}/api/admin/logout`, { method: "POST" }); reload(); }}>Sign out</button></>}>
      <div className="container sidebar-layout">
        <nav className="sidenav">{nav.map(([k, l]) => <button key={k} className={section === k ? "active" : ""} onClick={() => setSection(k)}>{l}</button>)}</nav>
        <main className="stack">
          {err && <div className="notice bad">{err}</div>}
          {section === "overview" && <Overview status={status} live={live} go={setSection} />}
          {section === "upload" && <Upload settings={status.settings} live={live} onPublished={() => { reload(); setSection("reach"); }} />}
          {section === "stats" && (live ? <Statistics /> : <div className="card muted">Publish a timetable first; statistics are computed from the live version.</div>)}
          {section === "requests" && <Requests onCount={setPendingReq} />}
          {section === "reminders" && <Reminders status={status} live={live} onDone={reload} />}
          {section === "announce" && <Announce live={live} anns={status.announcements ?? []} onDone={reload} />}
          {section === "versions" && <Versions versions={status.versions ?? []} onDone={reload} />}
          {section === "reach" && <Reach live={live} versions={status.versions ?? []} acks={status.acks ?? []} onDone={reload} />}
          {section === "people" && <><People live={live} acks={status.acks ?? []} prefs={status.prefs ?? []} /><StudentsAdmin /></>}
          {section === "email" && <EmailLog log={status.emailLog ?? []} />}
          {section === "settings" && <Setup status={status} />}
        </main>
      </div>
    </AdminShell>
  );
}

function AdminShell({ children, right, label }: { children: React.ReactNode; right?: React.ReactNode; label?: string }) {
  return (
    <>
      <header className="topbar"><div className="topbar-inner"><div className="brand"><div className="brand-mark">TT</div><div><h1>Time Table Committee{label ? <span className="pill info" style={{ marginLeft: 8, verticalAlign: "middle" }}>{label}</span> : null}</h1><div className="sub">Upload · review · publish · remind</div></div></div><div className="topbar-actions">{right}</div></div></header>
      <main id="main">{children}</main>
      <ThemeToggle />
    </>
  );
}
