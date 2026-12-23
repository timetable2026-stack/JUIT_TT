"use client";
// Admin → Requests: every email that reached the TTC mailbox, as it was written, with
// the TTC's own replies in the thread; ticked off once the timetable reflects it.
import { useEffect, useMemo, useState } from "react";
import type { MailRequest } from "@/lib/types";
import { fmtDate, useSpace } from "./shared";
import { SearchSelect } from "./SearchSelect";

interface Payload { ok: boolean; configured: boolean; account: string | null; sync: { at?: string; error?: string; added?: number } | null; requests: MailRequest[]; liveVersionId: number | null; faculty: { id: string; name: string; email: string }[]; error?: string }
type Filter = "pending" | "done" | "dismissed" | "all";

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, { ...init, headers: { "Content-Type": "application/json" } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? `Request failed (${r.status})`);
  return j as T;
}

export function Requests({ onCount }: { onCount?: (pending: number) => void }) {
  const { base } = useSpace();
  const [data, setData] = useState<Payload | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("pending");
  const [q, setQ] = useState("");
  const [who, setWho] = useState("all");
  const [noteFor, setNoteFor] = useState<number | null>(null);
  const [note, setNote] = useState("");

  const load = async (sync = true) => {
    setErr(null);
    try { const d = await call<Payload>(`${base}/api/admin/requests${sync ? "" : "?sync=0"}`); setData(d); onCount?.(d.requests.filter((r) => r.status === "pending").length); }
    catch (e: any) { setErr(e.message); }
  };
  useEffect(() => { load(); }, []);

  const syncNow = async () => { setBusy("Reading the mailbox…"); try { const r = await call<any>(`${base}/api/admin/requests`, { method: "POST", body: JSON.stringify({ action: "sync" }) }); if (r.error) setErr(r.error); await load(false); } catch (e: any) { setErr(e.message); } finally { setBusy(null); } };
  const setStatus = async (id: number, status: MailRequest["status"], n = "") => { setBusy("Saving…"); try { await call(`${base}/api/admin/requests`, { method: "POST", body: JSON.stringify({ action: "status", id, status, note: n }) }); setNoteFor(null); setNote(""); await load(false); } catch (e: any) { setErr(e.message); } finally { setBusy(null); } };
  const assign = async (id: number, facultyId: string) => { try { await call(`${base}/api/admin/requests`, { method: "POST", body: JSON.stringify({ action: "assign", id, facultyId: facultyId === "none" ? "" : facultyId }) }); await load(false); } catch (e: any) { setErr(e.message); } };

  const facById = useMemo(() => new Map((data?.faculty ?? []).map((f) => [f.id, f])), [data]);
  const replies = useMemo(() => { const m = new Map<string, MailRequest[]>(); for (const r of data?.requests ?? []) if (r.direction === "out") m.set(r.threadKey, [...(m.get(r.threadKey) ?? []), r]); return m; }, [data]);
  const inbox = useMemo(() => (data?.requests ?? []).filter((r) => r.direction === "in"), [data]);
  const counts = { pending: inbox.filter((r) => r.status === "pending").length, done: inbox.filter((r) => r.status === "done").length, dismissed: inbox.filter((r) => r.status === "dismissed").length, all: inbox.length };
  const shown = inbox.filter((r) => (filter === "all" || r.status === filter) && (who === "all" || r.facultyId === who || (who === "unknown" && !r.facultyId)) && (!q || `${r.subject} ${r.body} ${r.fromName} ${r.fromEmail} ${r.tags.join(" ")}`.toLowerCase().includes(q.toLowerCase())));
  const whoOptions = [{ value: "all", label: "Everyone" }, { value: "unknown", label: "Not matched to a faculty code" }, ...[...new Set(inbox.map((r) => r.facultyId).filter(Boolean) as string[])].sort().map((id) => ({ value: id, label: facById.get(id)?.name && facById.get(id)!.name !== id ? `${facById.get(id)!.name} (${id})` : id }))];
  const sender = (r: MailRequest) => { const f = r.facultyId ? facById.get(r.facultyId) : null; return f ? `${f.name && f.name !== f.id ? f.name : f.id}${f.name !== f.id ? ` (${f.id})` : ""}` : r.fromName || r.fromEmail; };
  const replyHref = (r: MailRequest) => `mailto:${encodeURIComponent(r.fromEmail)}?subject=${encodeURIComponent(/^re:/i.test(r.subject) ? r.subject : `Re: ${r.subject}`)}`;

  if (!data && !err) return <div className="card muted">Reading the TTC mailbox…</div>;
  return (
    <>
      <div className="card">
        <div className="row between" style={{ alignItems: "flex-start", flexWrap: "wrap", gap: 10 }}>
          <div>
            <h2>Requests from the mailbox</h2>
            <p className="muted small" style={{ margin: "4px 0 0" }}>
              {data?.configured ? <>Every email received at <b>{data.account}</b> appears here exactly as it was written. Tick a request once the timetable reflects it; replies you send from the mailbox show in the thread.</> : <>Mailbox reading is off: set <code>SMTP_USER</code> and <code>SMTP_PASS</code> (or <code>IMAP_USER</code>/<code>IMAP_PASS</code>) in Vercel and turn on IMAP for the Google Workspace account.</>}
              {data?.sync?.at && <> Last read {fmtDate(data.sync.at)}{typeof data.sync.added === "number" ? ` · ${data.sync.added} new` : ""}.</>}
            </p>
            {data?.sync?.error && <div className="notice bad small" style={{ marginTop: 8 }}>Mailbox: {data.sync.error}</div>}
          </div>
          <button className="btn primary sm" disabled={!!busy || !data?.configured} onClick={syncNow}>{busy ?? "Check mailbox now"}</button>
        </div>
        {err && <div className="notice bad small" style={{ marginTop: 8 }}>{err}</div>}
        <div className="grid stats" style={{ marginTop: 14 }}>
          <div className="stat"><div className="n">{counts.pending}</div><div className="l">still to do</div></div>
          <div className="stat"><div className="n">{counts.done}</div><div className="l">done</div></div>
          <div className="stat"><div className="n">{counts.dismissed}</div><div className="l">not needed</div></div>
          <div className="stat"><div className="n">{counts.all}</div><div className="l">emails received</div></div>
        </div>
      </div>

      <div className="card">
        <div className="row" style={{ flexWrap: "wrap", gap: 8, marginBottom: 10 }}>
          <div className="tabs" style={{ margin: 0 }}>
            {(["pending", "done", "dismissed", "all"] as Filter[]).map((f) => <button key={f} className={`tab ${filter === f ? "active" : ""}`} onClick={() => setFilter(f)}>{f === "pending" ? "Still to do" : f === "done" ? "Done" : f === "dismissed" ? "Not needed" : "All"} ({counts[f]})</button>)}
          </div>
          <SearchSelect value={who} onChange={setWho} options={whoOptions} width={240} placeholder="Search a person…" ariaLabel="Filter by sender" />
          <input type="search" placeholder="Search subject, text, course, room…" value={q} onChange={(e) => setQ(e.target.value)} style={{ flex: "1 1 220px", minWidth: 180 }} />
        </div>
        {shown.length === 0 && <div className="muted small">{filter === "pending" ? "Nothing waiting — every request has been handled." : "No emails match."}</div>}
        {shown.map((r) => {
          const thread = (replies.get(r.threadKey) ?? []).filter((x) => x.receivedAt >= r.receivedAt).sort((a, b) => a.receivedAt.localeCompare(b.receivedAt));
          return (
            <article key={r.id} className={`alert-group req ${r.status}`} style={{ marginBottom: 10 }}>
              <div className="alert-head" style={{ alignItems: "flex-start", gap: 8, flexWrap: "wrap" }}>
                <div style={{ minWidth: 0 }}>
                  <b>{r.subject || "(no subject)"}</b>
                  <div className="muted small">From <b>{sender(r)}</b> · {r.fromEmail} · {fmtDate(r.receivedAt)}</div>
                  {r.tags.length > 0 && <div className="row" style={{ gap: 4, marginTop: 4, flexWrap: "wrap" }}>{r.tags.map((t) => <span key={t} className="pill light" style={{ padding: "2px 8px" }}>{t}</span>)}</div>}
                </div>
                <span className={`pill ${r.status === "pending" ? "warn" : r.status === "done" ? "good" : "light"}`}>{r.status === "pending" ? "Still to do" : r.status === "done" ? `Done${r.doneVersionId ? ` · v${r.doneVersionId}` : ""}` : "Not needed"}{thread.length ? " · replied" : ""}</span>
              </div>
              <pre className="mail-body">{r.body || "(empty message)"}</pre>
              {thread.map((t) => <div key={t.id} className="mail-reply"><div className="muted small"><b>TTC replied</b> · {fmtDate(t.receivedAt)}</div><pre className="mail-body small">{t.body}</pre></div>)}
              {r.doneNote && <div className="alert-note small"><b>TTC note:</b> {r.doneNote}</div>}
              <div className="row" style={{ padding: "8px 12px", gap: 6, flexWrap: "wrap", borderTop: "1px solid var(--line)" }}>
                {r.status === "pending" ? (
                  noteFor === r.id
                    ? <><input type="text" placeholder="What was done (optional)" value={note} onChange={(e) => setNote(e.target.value)} style={{ flex: "1 1 220px" }} maxLength={500} /><button className="btn sm primary" disabled={!!busy} onClick={() => setStatus(r.id, "done", note)}>Mark done</button><button className="btn sm" onClick={() => { setNoteFor(null); setNote(""); }}>Cancel</button></>
                    : <><button className="btn sm primary" disabled={!!busy} onClick={() => { setNoteFor(r.id); setNote(""); }}>✓ Done</button><button className="btn sm" disabled={!!busy} onClick={() => setStatus(r.id, "dismissed")}>Not needed</button></>
                ) : <button className="btn sm" disabled={!!busy} onClick={() => setStatus(r.id, "pending")}>Reopen</button>}
                <a className="btn sm" href={replyHref(r)}>Reply by email</a>
                {!r.facultyId && data?.faculty.length ? <SearchSelect value="none" onChange={(v) => assign(r.id, v)} width={220} placeholder="Link to a faculty code…" ariaLabel="Link sender to a faculty member" options={[{ value: "none", label: "Link to a faculty code…" }, ...data.faculty.map((f) => ({ value: f.id, label: f.name && f.name !== f.id ? `${f.name} (${f.id})` : f.id, sub: f.email }))]} /> : null}
              </div>
            </article>
          );
        })}
      </div>
    </>
  );
}
