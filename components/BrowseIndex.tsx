// Crawlable index of every timetable page, shown at the foot of the home page.
import Link from "next/link";
import { listEntities, type Entity } from "@/lib/seo";
import type { Dataset } from "@/lib/types";

const GROUPS: [Entity["kind"], string, string][] = [["section", "Section timetables", "Every class section of every year"], ["faculty", "Faculty timetables", "Weekly timetable of each faculty member"], ["course", "Courses — who teaches what", "Every course code with its faculty, sections and rooms"], ["room", "Rooms — occupancy and free periods", "Lecture theatres, classrooms and labs"]];

export function BrowseIndex({ data }: { data: Dataset }) {
  const all = listEntities(data);
  return (
    <section className="browse" aria-labelledby="browse-h">
      <h2 id="browse-h">Browse all timetables</h2>
      <p className="muted small">Each link opens a printable page that search engines can index; the interactive portal above has the same data with search, alerts and downloads.</p>
      <div className="browse-groups">
        {GROUPS.map(([kind, label, sub]) => { const items = all.filter((e) => e.kind === kind); return (
          <details key={kind} id={kind}>
            <summary><b>{label}</b> <span className="muted small">· {items.length} · {sub}</span></summary>
            <ul className="browse-list">{items.map((e) => <li key={e.id}><Link href={e.path}>{e.title}</Link>{e.sub && <span className="muted small"> · {e.sub}</span>}</li>)}</ul>
          </details>
        ); })}
      </div>
    </section>
  );
}
