// Run from the checkout with node demo/public-preview.mjs. Only reads the
// public timetable. Keep the preview build and its disposable fixture isolated.
import { appendFile, cp, mkdtemp, readFile, rename, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";

const root = fileURLToPath(new URL("../", import.meta.url));
async function published(portal) {
  const res = await fetch("https://juit-tt.vercel.app" + portal + "/api/timetable", { signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw new Error("Public timetable unavailable: " + res.status);
  const { version, data, recentPublishes, announcements } = await res.json();
  if (!version || !data?.slots?.length) throw new Error("No published timetable");
  const history = recentPublishes.filter(p => p.id !== version.id);
  const versions = [{ ...version, changes: recentPublishes.find(p => p.id === version.id)?.changes ?? [] }, ...history].map(p => {
    const current = p.id === version.id;
    // Older publications only supply change lists, never full schedules.
    const dataset = current ? data : { slots: [], faculty: [], semesters: [], periods: [] };
    return {
      ...p, createdAt: p.publishedAt, status: current ? "published" : "superseded",
      data: dataset, issues: [],
      summary: { slots: dataset.slots.length, faculty: dataset.faculty.length, changes: p.changes.length,
        affectedFaculty: new Set(p.changes.flatMap(c => c.affectedFacultyIds)).size },
    };
  });
  return { versions, announcements };
}

const dir = await mkdtemp(join(tmpdir(), "juit-public-"));
for (const path of ["app","components","lib","public","tsconfig.json","package.json","next.config.mjs","middleware.ts","data/students-default.json"]) {
  await cp(join(root,path), join(dir,path), { recursive: true });
}
await appendFile(join(dir, "next.config.mjs"), "\nnextConfig.devIndicators = false;\n");
await symlink(join(root,"node_modules"), join(dir,"node_modules"), "junction");
const fixture = join(dir, "data", "db-preview.json");
// Refresh only the disposable preview files created in this temporary directory.
// Never read deployment credentials or write to the published site.
async function refresh(portal = "") {
  const file = portal ? join(dir, "data", "db-preview_2026.json") : fixture;
  const snapshot = await published(portal);
  const text = await readFile(file, "utf8").catch(e => {
    if (e.code !== "ENOENT") throw e;
  });
  const state = text ? JSON.parse(text) : { acks: [], prefs: [], settings: {}, emailLog: [], requests: [] };
  const latest = snapshot.versions[0];
  if (state.versions?.[0]?.publishedAt === latest.publishedAt &&
      JSON.stringify(state.announcements) === JSON.stringify(snapshot.announcements)) return;
  await writeFile(file + ".tmp", JSON.stringify({ ...state, ...snapshot }));
  await rename(file + ".tmp", file);
  console.log("Public preview", portal || "/", latest.id, latest.data.slots.length);
}
await refresh();
const refreshArchive = () => refresh("/2026").catch(e => console.warn("2026 preview unavailable:", e.message));
void refreshArchive();
const env = { ...process.env, LOCAL_DB_PATH: fixture, NEXT_TELEMETRY_DISABLED: "1" };
for (const key of Object.keys(env)) {
  if (/^(SUPABASE|SMTP|IMAP|VERCEL|ADMIN_|CRON_|NEXT_PUBLIC_|RESEND_|MAIL_|AUTH_)/i.test(key)) delete env[key];
}
env.NEXT_PUBLIC_SITE_URL = "http://127.0.0.1:3426";
const child = spawn(process.execPath, [join(root,"node_modules/next/dist/bin/next"), "dev", "-H", "127.0.0.1", "-p", "3426"], { cwd: dir, env, stdio: "inherit" });
const timer = setInterval(() => {
  void refresh().catch(e => console.warn("Keeping the last preview:", e.message));
  void refreshArchive();
}, 300000);
child.on("exit", code => {
  clearInterval(timer);
  process.exitCode = code ?? 1;
});
