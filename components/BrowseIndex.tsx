// Crawlable index of every timetable page, shown at the foot of the home page.
import Link from "next/link";
import { listEntities, type Entity } from "@/lib/seo";
import type { Dataset } from "@/lib/types";

const GROUPS: [Entity["kind"], string, string][] = [["section", "Section timetables", "Every class section of every year"], ["faculty", "Faculty timetables", "Weekly timetable of each faculty member"], ["course", "Courses · who teaches what", "Every course code with its faculty, sections and rooms"], ["room", "Rooms · occupancy and free periods", "Lecture theatres, classrooms and labs"]];

export function BrowseIndex({ data }: { data: Dataset }) {
  const all = listEntities(data);
  return (
    <section className="browse" aria-labelledby="browse-h">
      <h2 id="browse-h">Timetable directory</h2>
      <p className="muted small">Open a printable schedule by category.</p>
      <div className="browse-groups">
        {GROUPS.map(([kind, label]) => { const items = all.filter((e) => e.kind === kind); return (
          <details key={kind} id={kind}>
            <summary><b>{label.split(" ·")[0]}</b><span className="counter">{items.length}</span></summary>
            <ul className="browse-list">
              {items.map((e) => (
                <li key={e.id}>
                  <Link href={e.path} prefetch={false}>
                    <span>{kind === "section" || kind === "room" ? e.id : e.title.replace(/[\u2013\u2014]/g, "·")}</span>
                    {e.sub && <span className="muted small">{e.sub}</span>}
                  </Link>
                </li>
              ))}
            </ul>
          </details>
        ); })}
      </div>
    </section>
  );
}
