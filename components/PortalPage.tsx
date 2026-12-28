import { Portal } from "./Portal";
import { SplashScreen } from "./SplashScreen";
import { getPublicPayload } from "@/lib/publicPayload";
import { allSections, allRooms } from "@/lib/exportGrid";
import { DEFAULT_SPACE, type Space } from "@/lib/space";
import { BrowseIndex } from "./BrowseIndex";
import { siteConfig } from "@/lib/site";

const FAQ = [
  { q: "How do I see my JUIT timetable?", a: "Open the JUIT Timetable portal, pick your name once and the Today and My week tabs show your own classes. You can also open the faculty, section, room or course pages linked below — no login is needed." },
  { q: "Where can I download the JUIT timetable as Excel?", a: "Every faculty, section and room timetable has a Download button that gives the Time Table Committee's standard Excel layout. Faculty receive the same file attached to every change email." },
  { q: "How will I know when the timetable changes?", a: "When the Time Table Committee publishes a revision, each affected faculty member gets an email listing exactly what changed, and the Alerts tab on the portal shows the same. A reminder of the day's classes is emailed every morning." },
  { q: "Who publishes the JUIT timetable?", a: "The Time Table Committee (TTC) of Jaypee University of Information Technology, Waknaghat, Solan publishes it from the official master timetable. Requests for changes are sent to the committee's email address." },
  { q: "Can I find which faculty teaches a course at JUIT?", a: "Yes — the Courses tab and the course pages list every faculty member teaching a given course code, with their sections, rooms and periods." },
];

// The page is rendered on the server with the live data, so the first paint is
// complete (no "Loading…" flash) and search engines index real content.
export async function PortalPage({ space = DEFAULT_SPACE }: { space?: Space } = {}) {
  let payload: Awaited<ReturnType<typeof getPublicPayload>> | null = null;
  let setupError: string | null = null;
  try { payload = await getPublicPayload(space); } catch (e: any) { setupError = String(e?.message ?? e); }
  if (!payload) {
    // An extra copy whose tables are not created yet (or a database hiccup): say so instead of failing the build.
    const missing = /does not exist|relation|schema cache/i.test(setupError ?? "");
    return (
      <main id="main"><div className="container"><div className="card empty" style={{ marginTop: 32 }}>
        <div className="empty-art">🛠️</div>
        <h2>{missing && space.id ? "This copy is not set up yet" : "The timetable is temporarily unavailable"}</h2>
        <p className="muted">{missing && space.id
          ? <>Run <code>supabase/schema{space.suffix}.sql</code> once in Supabase → SQL editor, then open the admin and publish the timetable. The original site is not affected.</>
          : "Please try again in a minute."}</p>
        <p className="muted small" style={{ wordBreak: "break-word" }}>{setupError}</p>
        <a className="btn" href={space.admin}>TTC sign-in</a>
      </div></div></main>
    );
  }
  const d = payload.data;
  const sem = d?.semesters[0];
  const fmt = (iso?: string) => (iso ? new Date(iso + "T00:00:00Z").toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) : "");
  return (
    <>
      <SplashScreen />
      <main id="main">
        <Portal initial={payload} base={space.portal} adminPath={space.admin} />
      </main>
      <div className="seo-below">
        <div className="seo-below-inner">
          <section className="seo-intro" aria-label="About this timetable">
            <h1>JUIT Timetable — Time Table Committee{space.id ? ` (${space.label})` : ""}</h1>
            <p>
              {d && sem
                ? `Class timetable of Jaypee University of Information Technology, Solan for ${fmt(sem.startDate)} to ${fmt(sem.endDate)}: ${d.slots.length.toLocaleString("en-IN")} classes across ${d.semesters.map((s) => s.name).join(", ")}, ${d.faculty.length} faculty, ${allSections(d).length} sections and ${allRooms(d).length} rooms. Version ${payload.version?.id}, published by the Time Table Committee.`
                : "Official class timetable of Jaypee University of Information Technology, Solan, published by the Time Table Committee. The current semester's timetable will appear here as soon as it is published."}
            </p>
          </section>
          {d && !space.id && (
            <>
              <BrowseIndex data={d} />
              <section className="faq" aria-labelledby="faq-h">
                <h2 id="faq-h">Frequently asked questions</h2>
                <div className="faq-list">
                  {FAQ.map((f) => <details key={f.q}><summary>{f.q}</summary><p>{f.a}</p></details>)}
                </div>
              </section>
              <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: FAQ.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) }) }} />
              <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({ "@context": "https://schema.org", "@type": "Dataset", name: `JUIT Solan class timetable — ${sem ? `${fmt(sem.startDate)} to ${fmt(sem.endDate)}` : "current semester"}`, description: `Complete class timetable of Jaypee University of Information Technology, Solan: ${d.slots.length} classes, ${d.faculty.length} faculty, ${allSections(d).length} sections, ${allRooms(d).length} rooms. Version ${payload.version?.id}.`, url: siteConfig().url, creator: { "@type": "Organization", name: "Time Table Committee, JUIT Solan" }, dateModified: payload.version?.publishedAt, license: "https://www.juit.ac.in", isAccessibleForFree: true, distribution: [{ "@type": "DataDownload", encodingFormat: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", contentUrl: `${siteConfig().url}/api/export?kind=section&id=all` }] }) }} />
            </>
          )}
        </div>
      </div>
    </>
  );
}
