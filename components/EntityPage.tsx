// Static, crawlable timetable of one faculty member / section / room / course.
import Link from "next/link";
import { ampm, DAYS, describeEntity, entitySlots, facultyName, seoPath, subjectTitle, type Entity } from "@/lib/seo";
import { slotBatches } from "@/lib/exportGrid";
import { siteConfig } from "@/lib/site";
import type { Dataset } from "@/lib/types";
import { EntityTabs } from "./EntityTabs";

const KIND_LABEL: Record<Entity["kind"], string> = { faculty: "Faculty", section: "Sections", room: "Rooms", course: "Courses" };
const TYPE_SHORT: Record<string, string> = { Lecture: "L", Lab: "P", Tutorial: "T", Seminar: "S", Project: "PR" };

export function EntityPage({ data, kind, id, versionId, publishedAt }: { data: Dataset; kind: Entity["kind"]; id: string; versionId: number; publishedAt: string }) {
  const site = siteConfig();
  const d = describeEntity(data, kind, id, versionId);
  const slots = entitySlots(data, kind, id);
  const at = new Map<string, typeof slots>();
  for (const s of slots) { const k = `${s.day}|${s.period}`; at.set(k, [...(at.get(k) ?? []), s]); }
  const related = {
    faculty: [...new Set(slots.flatMap((s) => s.facultyIds))].filter((f) => !(kind === "faculty" && f === id)),
    sections: [...new Set(slots.flatMap((s) => slotBatches(s.batch)))].filter((b) => !(kind === "section" && b === id)),
    rooms: [...new Set(slots.map((s) => s.room))].filter((r) => r && r !== "TBA" && !(kind === "room" && r === id)),
    courses: [...new Set(slots.map((s) => s.subjectCode))].filter((c) => !(kind === "course" && c === id)),
  };
  const days = new Set(slots.map((s) => s.day)).size;
  const totalSlots = data.periods.filter((p) => !p.isBreak).length * DAYS.length;
  const busySlots = new Set(slots.map((s) => `${s.day}|${s.period}`)).size;
  const breadcrumb = { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
    { "@type": "ListItem", position: 1, name: "JUIT Timetable", item: `${site.url}/` },
    { "@type": "ListItem", position: 2, name: KIND_LABEL[kind], item: `${site.url}/#${kind}` },
    { "@type": "ListItem", position: 3, name: d.h1, item: `${site.url}${seoPath(kind, id)}` } ] };
  const openHash = `#${kind}=${encodeURIComponent(id)}`;

  const timetablePanel = (
    <div className="table-wrap">
      <table className="tt static">
        <caption className="sr-only">Weekly timetable of {d.h1}: days down, periods across</caption>
        <thead><tr><th scope="col" className="day">Day</th>{data.periods.map((p) => <th key={p.number} scope="col">{p.isBreak ? (p.label ?? "Break") : `P${p.number}`}<small>{ampm(p.start)} – {ampm(p.end)}</small></th>)}</tr></thead>
        <tbody>{DAYS.map((day) => <tr key={day}><th scope="row" className="day">{day.toUpperCase()}</th>{data.periods.map((p) => { const here = at.get(`${day}|${p.number}`) ?? []; return <td key={p.number}>{here.map((s) => <div key={s.key} className={`cell ${s.type}`}><b>{TYPE_SHORT[s.type] ?? "L"}-<Link href={seoPath("course", s.subjectCode)}>{s.subjectCode}</Link></b>{subjectTitle(s.subjectCode, s.subjectName) && <span>{s.subjectName}</span>}<span>{kind !== "room" && <Link href={seoPath("room", s.room)}>{s.room}</Link>}{kind !== "faculty" && s.facultyIds.length > 0 && <> · {s.facultyIds.map((f, i) => <span key={f}>{i > 0 && "+"}<Link href={seoPath("faculty", f)}>{f}</Link></span>)}</>}{kind !== "section" && s.batch && <> · {slotBatches(s.batch).slice(0, 3).map((b, i) => <span key={b}>{i > 0 && ","}<Link href={seoPath("section", b)}>{b}</Link></span>)}{slotBatches(s.batch).length > 3 && "…"}</>}</span></div>)}</td>; })}</tr>)}</tbody>
      </table>
    </div>
  );

  const detailsPanel = (
    <section className="related" style={{ margin: 0 }}>
      {related.courses.length > 0 && (
        <div className="card">
          <h2>Courses <span className="muted small">({related.courses.length})</span></h2>
          <ul>{related.courses.map((c) => <li key={c}><Link href={seoPath("course", c)}>{c}{subjectTitle(c, data.slots.find((s) => s.subjectCode === c)?.subjectName) ? ` — ${data.slots.find((s) => s.subjectCode === c && subjectTitle(c, s.subjectName))?.subjectName}` : ""}</Link></li>)}</ul>
        </div>
      )}
      {related.faculty.length > 0 && (
        <div className="card">
          <h2>Faculty <span className="muted small">({related.faculty.length})</span></h2>
          <ul>{related.faculty.map((f) => <li key={f}><Link href={seoPath("faculty", f)}>{facultyName(data, f)}{facultyName(data, f) !== f ? ` (${f})` : ""}</Link></li>)}</ul>
        </div>
      )}
      {related.sections.length > 0 && (
        <div className="card">
          <h2>Sections <span className="muted small">({related.sections.length})</span></h2>
          <ul>{related.sections.slice(0, 60).map((b) => <li key={b}><Link href={seoPath("section", b)}>{b}</Link></li>)}</ul>
        </div>
      )}
      {related.rooms.length > 0 && (
        <div className="card">
          <h2>Rooms <span className="muted small">({related.rooms.length})</span></h2>
          <ul>{related.rooms.map((r) => <li key={r}><Link href={seoPath("room", r)}>{r}</Link></li>)}</ul>
        </div>
      )}
    </section>
  );

  return (
    <main id="main" className="container seo-page">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumb) }} />
      <nav aria-label="Breadcrumb" className="crumbs"><Link href="/">JUIT Timetable</Link> › <Link href={`/#${kind}`}>{KIND_LABEL[kind]}</Link> › <span>{d.h1}</span></nav>
      <div className="row between" style={{ alignItems: "flex-end", marginTop: 6, gap: 12 }}>
        <div>
          <h1 style={{ margin: 0 }}>{d.h1}</h1>
          <p className="muted small" style={{ margin: "6px 0 0" }}>
            Jaypee University of Information Technology, Solan · Time Table Committee · version {versionId}, published {new Date(publishedAt).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}
          </p>
        </div>
        <div className="row no-print" style={{ gap: 8 }}>
          <Link className="btn sm" href={`/${openHash}`}>Open in the interactive portal</Link>
          {kind !== "course" && <a className="btn primary sm" href={`/api/export?kind=${kind}&id=${encodeURIComponent(id)}`}>Download Excel</a>}
        </div>
      </div>
      <div className="row" style={{ gap: 6, marginTop: 12 }}>
        {kind === "room" ? (
          <span className="pill light">{busySlots} of {totalSlots} periods used ({Math.round((100 * busySlots) / totalSlots)}%)</span>
        ) : (
          <span className="pill light">{slots.length} periods / week · {days} days</span>
        )}
        {related.courses.length > 0 && <span className="pill light">{related.courses.length} course{related.courses.length === 1 ? "" : "s"}</span>}
        {related.faculty.length > 0 && <span className="pill light">{related.faculty.length} faculty</span>}
        {related.sections.length > 0 && <span className="pill light">{related.sections.length} section{related.sections.length === 1 ? "" : "s"}</span>}
        {related.rooms.length > 0 && <span className="pill light">{related.rooms.length} room{related.rooms.length === 1 ? "" : "s"}</span>}
      </div>

      <EntityTabs
        timetable={timetablePanel}
        details={detailsPanel}
        counts={{
          courses: related.courses.length,
          faculty: related.faculty.length,
          sections: related.sections.length,
          rooms: related.rooms.length,
        }}
      />

      <p className="muted small" style={{ marginTop: 18 }}>L = Lecture, P = Lab/Practical, T = Tutorial. This page is generated from the timetable published by the Time Table Committee and updates automatically with every revision. <Link href="/">Back to the JUIT Timetable portal</Link>.</p>
    </main>
  );
}
