// Static, crawlable timetable of one faculty member / section / room / course.
import Link from "next/link";
import { Glyph } from "./Glyph";
import { ampm, courseName, DAYS, describeEntity, entitySlots, facultyName, seoPath, subjectTitle, type Entity } from "@/lib/seo";
import { slotBatches } from "@/lib/exportGrid";
import { siteConfig } from "@/lib/site";
import type { Dataset } from "@/lib/types";

const KIND_LABEL: Record<Entity["kind"], string> = { faculty: "Faculty", section: "Sections", room: "Rooms", course: "Courses" };
const TYPE_SHORT: Record<string, string> = { Lecture: "L", Lab: "P", Tutorial: "T", Seminar: "S", Project: "PR" };

export function EntityPage({ data, kind, id, versionId, publishedAt }: { data: Dataset; kind: Entity["kind"]; id: string; versionId: number; publishedAt: string }) {
  const site = siteConfig();
  const description = describeEntity(data, kind, id, versionId);
  const d = { h1: description.h1.replace(/[\u2013\u2014]/g, "·"), summary: description.summary.replace(/[\u2013\u2014]/g, ",") };
  const slots = entitySlots(data, kind, id);
  const at = new Map<string, typeof slots>();
  for (const s of slots) { const k = `${s.day}|${s.period}`; at.set(k, [...(at.get(k) ?? []), s]); }
  const related = {
    faculty: [...new Set(slots.flatMap((s) => s.facultyIds))].filter((f) => !(kind === "faculty" && f === id)),
    sections: [...new Set(slots.flatMap((s) => slotBatches(s.batch)))].filter((b) => !(kind === "section" && b === id)),
    rooms: [...new Set(slots.map((s) => s.room))].filter((r) => r && r !== "TBA" && !(kind === "room" && r === id)),
    courses: [...new Set(slots.map((s) => s.subjectCode))].filter((c) => !(kind === "course" && c === id)),
  };
  const breadcrumb = { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
    { "@type": "ListItem", position: 1, name: "JUIT Timetable", item: `${site.url}/` },
    { "@type": "ListItem", position: 2, name: KIND_LABEL[kind], item: `${site.url}/#${kind}` },
    { "@type": "ListItem", position: 3, name: d.h1, item: `${site.url}${seoPath(kind, id)}` } ] };
  const openHash = `#${kind}=${encodeURIComponent(id)}`;
  return (
    <main id="main" className="container seo-page">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumb) }} />
      <nav aria-label="Breadcrumb" className="crumbs"><Link href="/">JUIT Timetable</Link> › <Link href={`/#${kind}`}>{KIND_LABEL[kind]}</Link> › <span>{d.h1}</span></nav>
      <h1>{d.h1}</h1>
      {kind === "section" ? (
        <>
          <div className="section-overview">
            <div className="section-facts">
              <span><Glyph name="time" /><strong>{slots.length}</strong> periods per week</span>
              <span><Glyph name="week" /><strong>{new Set(slots.map(s => s.day)).size}</strong> teaching days</span>
            </div>
            <details>
              <summary><Glyph name="courses" />Courses <b>{related.courses.length}</b><Glyph name="down" /></summary>
              <ul>{related.courses.map(code => (
                <li key={code}>
                  <Link prefetch={false} href={seoPath("course", code)}>
                    <strong>{code}</strong><span>{courseName(data, code)}</span>
                  </Link>
                </li>
              ))}</ul>
            </details>
            <details>
              <summary><Glyph name="people" />Faculty <b>{related.faculty.length}</b><Glyph name="down" /></summary>
              <ul>{related.faculty.map(fid => (
                <li key={fid}>
                  <Link prefetch={false} href={seoPath("faculty", fid)}>
                    <strong>{facultyName(data, fid)}</strong><span>{fid}</span>
                  </Link>
                </li>
              ))}</ul>
            </details>
          </div>
          <p className="section-print">{d.summary}</p>
        </>
      ) : <p className="lead">{d.summary}</p>}
      <div className="entity-actions">
        <Link className="btn primary" href={`/${openHash}`}><Glyph name="week" size={16} />Open in portal</Link>
        {kind !== "course" && <a className="btn" href={`/api/export?kind=${kind}&id=${encodeURIComponent(id)}`}><Glyph name="download" size={16} />Download Excel</a>}
      </div>
      <p className="muted small">Jaypee University of Information Technology, Solan · Time Table Committee · version {versionId}, published {new Date(publishedAt).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}</p>
      <div className="table-wrap">
        <table className="tt static">
          <caption className="sr-only">Weekly timetable of {d.h1}: days down, periods across</caption>
          <thead><tr><th scope="col" className="day">Day</th>{data.periods.map((p) => <th key={p.number} scope="col">{p.isBreak ? (p.label ?? "Break") : `P${p.number}`}<small>{ampm(p.start)} to {ampm(p.end)}</small></th>)}</tr></thead>
          <tbody>{DAYS.map((day) => <tr key={day}><th scope="row" className="day">{day.toUpperCase()}</th>{data.periods.map((p) => { const here = at.get(`${day}|${p.number}`) ?? []; return <td key={p.number}>{here.map((s) => <div key={s.key} className={`cell ${s.type}`}><b>{TYPE_SHORT[s.type] ?? "L"}-<Link href={seoPath("course", s.subjectCode)}>{s.subjectCode}</Link></b>{subjectTitle(s.subjectCode, s.subjectName) && <span>{s.subjectName}</span>}<span>{kind !== "room" && <Link href={seoPath("room", s.room)}>{s.room}</Link>}{kind !== "faculty" && s.facultyIds.length > 0 && <> · {s.facultyIds.map((f, i) => <span key={f}>{i > 0 && "+"}<Link href={seoPath("faculty", f)}>{f}</Link></span>)}</>}{kind !== "section" && s.batch && <> · {slotBatches(s.batch).slice(0, 3).map((b, i) => <span key={b}>{i > 0 && ","}<Link href={seoPath("section", b)}>{b}</Link></span>)}{slotBatches(s.batch).length > 3 && "…"}</>}</span></div>)}</td>; })}</tr>)}</tbody>
        </table>
      </div>
      <section className="related">
        {related.faculty.length > 0 && <div><h2>Faculty</h2><ul>{related.faculty.map((f) => <li key={f}><Link href={seoPath("faculty", f)}>{facultyName(data, f)}{facultyName(data, f) !== f ? ` (${f})` : ""}</Link></li>)}</ul></div>}
        {related.courses.length > 0 && <div><h2>Courses</h2><ul>{related.courses.map((c) => <li key={c}><Link href={seoPath("course", c)}>{c}{subjectTitle(c, data.slots.find((s) => s.subjectCode === c)?.subjectName) ? ` · ${data.slots.find((s) => s.subjectCode === c && subjectTitle(c, s.subjectName))?.subjectName}` : ""}</Link></li>)}</ul></div>}
        {related.sections.length > 0 && <div><h2>Sections</h2><ul>{related.sections.slice(0, 60).map((b) => <li key={b}><Link href={seoPath("section", b)}>{b}</Link></li>)}</ul></div>}
        {related.rooms.length > 0 && <div><h2>Rooms</h2><ul>{related.rooms.map((r) => <li key={r}><Link href={seoPath("room", r)}>{r}</Link></li>)}</ul></div>}
      </section>
      <p className="muted small">L = Lecture, P = Lab/Practical, T = Tutorial. This page is generated from the timetable published by the Time Table Committee and updates automatically with every revision.</p>
      <Link className="btn entity-back" href="/">Back to JUIT Timetable <Glyph name="arrow" size={16} /></Link>
    </main>
  );
}
