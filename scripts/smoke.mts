// End-to-end check of a finished build: starts the real server with a throw-away data file and
// walks through what the office and the faculty do. Needs `npm run build` first.
// Usage: npm run smoke
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const dir = mkdtempSync(path.join(tmpdir(), "tt-smoke-"));
const port = await new Promise<number>((ok) => { const s = createServer().listen(0, () => { const p = (s.address() as any).port; s.close(() => ok(p)); }); });
const base = `http://localhost:${port}`;
const PASSWORD = "smoke-password";

// Every outside service is switched off: the run can never email anyone or touch the real database.
const off = Object.fromEntries(["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "SMTP_USER", "SMTP_PASS", "IMAP_USER", "IMAP_PASS", "RESEND_API_KEY"].map((k) => [k, ""]));
const server = spawn(process.execPath, [path.join(root, "node_modules/next/dist/bin/next"), "start", "-p", String(port)], { cwd: root, env: { ...process.env, ...off, LOCAL_DB_PATH: path.join(dir, "db.json"), ADMIN_PASSWORD: PASSWORD, ADMIN_SECRET: "smoke-secret", CRON_SECRET: "smoke-cron" }, stdio: ["ignore", "pipe", "pipe"] });
let output = ""; server.stdout.on("data", (d) => { output += d; }); server.stderr.on("data", (d) => { output += d; });

let failed = 0, passed = 0;
const check = (name: string, ok: unknown, detail: unknown = "") => { if (ok) { passed++; console.log(`  ok    ${name}`); } else { failed++; console.log(`  FAIL  ${name}`, detail); } };
const status = async (name: string, want: number, url: string, init?: RequestInit) => { const r = await fetch(base + url, { redirect: "manual", ...init }); check(`${name} → ${want}`, r.status === want, `got ${r.status}`); return r; };
const json = (body: unknown, headers: Record<string, string> = {}): RequestInit => ({ method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });

async function run() {
  for (let i = 0; ; i++) { try { await fetch(`${base}/robots.txt`); break; } catch { if (i > 60) throw new Error("The server did not start"); await new Promise((r) => setTimeout(r, 250)); } }

  console.log("Before anything is published");
  const home = await status("home page opens", 200, "/");
  check("security headers are sent", /default-src 'self'/.test(home.headers.get("content-security-policy") ?? "") && home.headers.get("x-content-type-options") === "nosniff");
  await status("timetable API answers", 200, "/api/timetable");
  await status("unknown faculty page", 404, "/faculty/NOPE");

  console.log("Signing in");
  await status("wrong password", 401, "/api/admin/login", json({ password: "nope" }));
  await status("sign-out sent by another site is refused", 403, "/api/admin/logout", json({}, { Origin: "https://evil.example.org" }));
  const login = await status("right password", 200, "/api/admin/login", json({ password: PASSWORD }));
  const admin = { Cookie: login.headers.get("set-cookie")!.split(";")[0], Origin: base };

  console.log("Upload and publish");
  const publish = async (file: string) => {
    const form = new FormData(); form.append("file", new File([readFileSync(path.join(root, "sample", file))], file));
    const up = await (await fetch(`${base}/api/admin/upload`, { method: "POST", headers: admin, body: form })).json();
    check(`${file} is accepted`, up.ok && up.draftId, up.error ?? up.issues?.slice(0, 3));
    const res = await status(`${file} is published`, 200, "/api/admin/publish", json({ draftId: up.draftId, sendEmail: false }, admin));
    return { ...(await res.json()), changes: up.changes };
  };
  const live = async () => (await (await fetch(`${base}/api/timetable`)).json());
  await publish("Timetable_Sample_v1.xlsx");
  const first = await live();
  const room = first.data.slots.find((s: any) => s.room !== "TBA").room, faculty = first.data.slots[0].facultyIds[0];
  for (const [kind, id] of [["faculty", faculty], ["room", room], ["course", first.data.slots[0].subjectCode], ["section", first.data.slots[0].batch?.split(",")[0]]]) if (id) {
    await status(`${kind} page`, 200, `/${kind}/${encodeURIComponent(id)}`);
  }
  await status("single Excel download", 200, `/api/export?kind=faculty&id=${encodeURIComponent(faculty)}`);
  const ics = await status("calendar feed", 200, `/api/ics/${encodeURIComponent(faculty)}`);
  check("calendar feed has events", (await ics.text()).includes("BEGIN:VEVENT"));
  await status("sitemap", 200, "/sitemap.xml");

  console.log("A revision reaches the cached pages at once");
  const facultyPage = async () => (await fetch(`${base}/faculty/${encodeURIComponent(faculty)}`)).text();
  check("page shows version 1", (await facultyPage()).match(/version(?:<!-- -->|\s)*1\b/i));
  const second = await publish("Timetable_Sample_v2_changes.xlsx");
  check("the changes were found", second.changes.length > 0);
  check("API serves the new version", (await live()).version.id === second.versionId, (await live()).version);
  // A cached page may be served once more while its replacement is built.
  const eventually = async (test: () => Promise<boolean>) => { for (let i = 0; i < 20; i++) { if (await test()) return true; await new Promise((r) => setTimeout(r, 250)); } return false; };
  const shows = new RegExp(`version(?:<!-- -->|\\s)*${second.versionId}\\b`, "i");
  check("faculty page shows the new version", await eventually(async () => shows.test(await facultyPage())));
  check("home page shows the new version", await eventually(async () => shows.test(await (await fetch(base)).text())));

  console.log("Faculty actions");
  await status("mark as seen", 200, "/api/ack", json({ facultyId: faculty, versionIds: [second.versionId] }));
  await status("mark as seen for a made-up person", 404, "/api/ack", json({ facultyId: "MADEUP", versionIds: [1] }));
  await status("reminder switch", 200, "/api/prefs", json({ facultyId: faculty, dailyReminder: false }));
  check("the switch is remembered", (await live()).prefs.some((p: any) => p.facultyId === faculty && p.dailyReminder === false));

  console.log("What outsiders must not reach");
  await status("admin status hides everything", 200, "/api/admin/status").then(async (r) => check("…and says only 'not signed in'", JSON.stringify(await r.json()) === '{"admin":false}'));
  for (const p of ["/api/admin/reminders", "/api/admin/requests", "/api/admin/stats", "/api/admin/versions?id=1", "/api/admin/template?which=current", "/api/export?kind=faculty&id=all", "/api/cron/daily-reminder"]) await status(p, 401, p);
  await status("the morning run refuses an admin's link click", 401, "/api/cron/daily-reminder", { headers: { Cookie: admin.Cookie } });
  await status("the morning run accepts the scheduler", 200, "/api/cron/daily-reminder", { headers: { Authorization: "Bearer smoke-cron" } });
  await status("an admin action sent by another site", 403, "/api/admin/announce", json({ title: "x", body: "x" }, { ...admin, Origin: "https://evil.example.org" }));
  check("office settings are not in the public data", !/ccEmails|ccFacultyIds|mailSync/.test(JSON.stringify(await live())));
  await status("a broken address is a 404, not a crash", 404, "/api/ics/%25E0%25A4%25A");

  console.log("The second copy (/2026) is separate");
  const copy = await (await status("its API answers", 200, "/2026/api/timetable")).json();
  check("nothing from the original shows there", copy.version === null && copy.data === null, copy.version);
  await status("its portal opens", 200, "/2026");
  await status("its admin needs sign-in", 401, "/2026/api/admin/requests");

  console.log("Office screens");
  const st = await (await fetch(`${base}/api/admin/status`, { headers: admin })).json();
  check("status lists both versions", st.versions?.length === 2 && st.versions.find((v: any) => v.status === "published")?.faculty.length > 0);
  await status("people of an older version", 200, "/api/admin/versions?id=1&part=reach", { headers: admin });
  await status("statistics", 200, "/api/admin/stats", { headers: admin });
  await status("current timetable as Excel", 200, "/api/admin/template?which=current", { headers: admin });
  await status("roll back", 200, "/api/admin/rollback", json({ versionId: 1 }, admin));
  check("rolled-back timetable is live", (await live()).version.id === second.versionId + 1);
}

try { await run(); } catch (e) { failed++; console.error(e); }
finally { server.kill(); rmSync(dir, { recursive: true, force: true }); }
if (failed) console.log("\nServer output:\n" + output.slice(-3000));
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
