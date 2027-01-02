"use client";
import { useEffect, useMemo, useState } from "react";
import { fmtDate, useSpace } from "../shared";

/** Student lists: tick one or more batches and download them as one Excel workbook. */
export function Students() {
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
