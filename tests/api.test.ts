// The API routes themselves, called directly against a temporary data file.
import assert from "node:assert/strict";
import { before, mock, test } from "node:test";
import { isolate, sample, tiny } from "./helpers";

// Outside a running Next.js server there is no page cache to refresh.
mock.module("next/cache", { namedExports: { revalidatePath: () => {} } });

const HOST = "portal.example.org";
const req = (path: string, init: RequestInit & { json?: unknown } = {}) => {
  const { json, headers, ...rest } = init;
  return new Request(`https://${HOST}${path}`, { ...rest, ...(json !== undefined ? { method: rest.method ?? "POST", body: JSON.stringify(json) } : {}), headers: { host: HOST, ...(headers as Record<string, string>) } });
};
let cookie = "";
const admin = (extra: Record<string, string> = {}) => ({ cookie, ...extra });
let r: Record<string, any>;
let store: import("../lib/store").Store;
const publish = async (data = sample(1)) => (await import("../lib/publish")).publishDataset({ data, issues: [], sendEmail: false });

before(async () => {
  isolate();
  const names = ["ack", "prefs", "timetable", "export", "stats", "students", "cron/daily-reminder", "admin/login", "admin/template", "admin/status", "admin/requests", "admin/versions", "admin/announce", "admin/publish", "admin/rollback", "admin/reminders", "admin/resend", "admin/stats", "admin/students", "admin/test-email", "admin/upload"];
  r = Object.fromEntries(await Promise.all(names.map(async (n) => [n, await import(`../app/api/${n}/route`)])));
  store = (await import("../lib/store")).getStore();
});

test("with no password set, nobody is an admin, even with a cookie signed by a guessed key", async () => {
  const { isAdmin, checkPassword } = await import("../lib/auth");
  const { createHmac } = await import("node:crypto");
  const p = `admin.${Date.now() + 1e6}`;
  for (const key of ["", "dev-secret-change-me", "undefined", "null"]) assert.equal(isAdmin(req("/", { headers: { cookie: `tt_admin=${p}.${createHmac("sha256", key).update(p).digest("base64url")}` } })), false);
  assert.equal(checkPassword(""), false);
  assert.equal((await r["admin/login"].POST(req("/", { json: { password: "" } }))).status, 500);
});

test("signing in gives a cookie that works; an altered or expired one does not", async () => {
  process.env.ADMIN_PASSWORD = "correct horse"; process.env.ADMIN_SECRET = "s3cret"; process.env.CRON_SECRET = "cron-key";
  const { isAdmin } = await import("../lib/auth");
  assert.equal((await r["admin/login"].POST(req("/", { json: { password: "wrong" } }))).status, 401);
  const ok = await r["admin/login"].POST(req("/", { json: { password: "correct horse" } }));
  const set = ok.headers.get("set-cookie");
  assert.match(set, /HttpOnly/); assert.match(set, /SameSite=Lax/);
  cookie = set.split(";")[0];
  assert.equal(isAdmin(req("/", { headers: admin() })), true);
  assert.equal(isAdmin(req("/", { headers: { cookie: cookie.replace(/\d{13}/, "9999999999999") } })), false);
  assert.equal(isAdmin(req("/", { headers: { cookie: cookie.slice(0, -2) } })), false);
});

test("guessing the password is stopped after eight tries, parallel tries included", async () => {
  const tryOne = () => r["admin/login"].POST(req("/", { json: { password: "guess" }, headers: { "x-forwarded-for": "203.0.113.9" } }));
  const codes = (await Promise.all(Array.from({ length: 12 }, tryOne))).map((x) => x.status);
  assert.equal(codes.filter((c) => c === 401).length, 8);
  assert.equal(codes.filter((c) => c === 429).length, 4);
});

test("every admin route refuses visitors, and refuses an admin's browser when another site sent it", async () => {
  for (const [name, mod] of Object.entries(r)) {
    if (!name.startsWith("admin/") || name === "admin/login" || name === "admin/status") continue;
    for (const method of ["GET", "POST"] as const) {
      if (!mod[method]) continue;
      const path = name === "admin/template" ? "/x?which=current" : "/x";
      assert.equal((await mod[method](req(path, { method }))).status, 401, `${method} ${name} without sign-in`);
      if (method === "POST") assert.equal((await mod.POST(req(path, { method, headers: admin({ origin: "https://other.example.org" }) }))).status, 403, `${name} from another site`);
    }
  }
  assert.deepEqual(await (await r["admin/status"].GET(req("/x"))).json(), { admin: false });
});

test("the morning run needs the scheduler's key; an admin link click is not enough", async () => {
  const run = r["cron/daily-reminder"];
  assert.equal((await run.GET(req("/x"))).status, 401);
  assert.equal((await run.GET(req("/x", { headers: admin() }))).status, 401);
  assert.equal((await run.GET(req("/x", { headers: { authorization: "Bearer nope" } }))).status, 401);
  assert.equal((await run.GET(req("/x", { headers: { authorization: "Bearer cron-key" } }))).status, 200);
});

test("publishing: the public payload has the timetable but not the office's private settings", async () => {
  await store.saveSettings({ ccEmails: ["private@example.org"], ccFacultyIds: ["ABC"] });
  await publish();
  const res = await r.timetable.GET(req("/api/timetable"));
  const text = await res.text();
  assert.equal(JSON.parse(text).data.slots.length, 1674);
  assert.doesNotMatch(text, /private@example\.org|ccEmails|ccFacultyIds|mailSync/);
  const again = await r.timetable.GET(req("/api/timetable", { headers: { "if-none-match": res.headers.get("etag") } }));
  assert.equal(again.status, 304);
  assert.equal((await again.text()).length, 0);
});

test("marking as seen only accepts real people and versions, and keeps the first time", async () => {
  const id = sample(1).faculty[0].id;
  const post = (json: unknown) => r.ack.POST(req("/x", { json }));
  assert.equal((await post({ facultyId: "MADEUP", versionId: 1 })).status, 404);
  assert.equal((await post({ facultyId: id, versionId: 999 })).status, 404);
  for (const bad of [{}, { facultyId: id }, { facultyId: id, versionIds: [] }, { facultyId: id, versionIds: ["x"] }, null, []]) assert.equal((await post(bad)).status, 400);
  assert.equal((await post({ facultyId: id, versionIds: [1] })).status, 200);
  const first = (await store.listAcks())[0].seenAt;
  await new Promise((ok) => setTimeout(ok, 5));
  await post({ facultyId: id, versionId: 1 });
  assert.deepEqual((await store.listAcks()).map((a) => a.seenAt), [first]);
});

test("changing one person's email settings returns nobody else's", async () => {
  const [a, b] = sample(1).faculty;
  await r.prefs.POST(req("/x", { json: { facultyId: a.id, dailyReminder: false } }));
  const res = await r.prefs.POST(req("/x", { json: { facultyId: b.id, changeEmails: false } }));
  assert.doesNotMatch(await res.text(), new RegExp(a.id));
  assert.equal((await store.listPrefs()).find((p) => p.facultyId === a.id)?.dailyReminder, false);
  assert.equal((await r.prefs.POST(req("/x", { json: { facultyId: "MADEUP", dailyReminder: false } }))).status, 404);
  assert.equal((await r.prefs.POST(req("/x", { json: { facultyId: a.id } }))).status, 400);
});

test("a new publish is served at once, with no old copy left in memory", async () => {
  const { getLive } = await import("../lib/live");
  assert.equal((await getLive())?.id, 1);
  await publish(sample(2));
  assert.equal((await getLive())?.id, 2);
  const file = await r.export.GET(req("/x?kind=room&id=all"));
  assert.match(file.headers.get("content-disposition"), /v2/);
  assert.deepEqual((await store.listVersionSummaries()).map((v) => v.status), ["published", "superseded"]);
});

test("many visitors at once cause one timetable download, and a failed one is not remembered", async () => {
  const { getLive } = await import("../lib/live");
  await publish(tiny([["Mon", 1, "AAA", "CR1", "B1", "C1"]]).data);
  const real = store.getVersion; let n = 0; let fail = true;
  store.getVersion = async (id) => { n++; if (fail) throw new Error("database down"); return real.call(store, id); };
  try {
    await assert.rejects(getLive(), /database down/);
    fail = false; n = 0;
    const all = await Promise.all(Array.from({ length: 20 }, () => getLive()));
    assert.equal(n, 1);
    assert.ok(all.every((v) => v?.id === 3));
  } finally { store.getVersion = real; }
});

test("the whole university's faculty workbook is for the office only", async () => {
  assert.equal((await r.export.GET(req("/x?kind=faculty&id=all"))).status, 401);
  assert.equal((await r.export.GET(req("/x?kind=faculty&id=all", { headers: admin() }))).status, 200);
  assert.equal((await r.export.GET(req("/x?kind=faculty&id=all&dept=CSE"))).status, 200);
});

test("downloads refuse unknown names", async () => {
  for (const q of ["kind=faculty&id=NOPE", "kind=room&id=NOPE", "kind=section&id=NOPE", "kind=bad&id=all", ""]) assert.ok((await r.export.GET(req(`/x?${q}`))).status >= 400, q);
});

test("a mailbox request can be ticked, unticked and un-assigned", async () => {
  await store.addRequests([{ messageId: "m1", threadKey: "t", direction: "in", fromEmail: "x@example.org", fromName: "X", subject: "s", body: "b", receivedAt: new Date().toISOString(), tags: [], status: "pending", facultyId: "AAA" } as any]);
  const post = (json: unknown) => r["admin/requests"].POST(req("/x", { json, headers: admin() }));
  const count = async () => (await (await r["admin/requests"].GET(req("/x?count=1", { headers: admin() }))).json()).pending;
  const { id } = (await store.listRequests())[0];
  assert.equal(await count(), 1);
  await post({ action: "status", id, status: "done", note: "fixed" });
  assert.equal(await count(), 0);
  assert.equal((await store.listRequests())[0].doneNote, "fixed");
  await post({ action: "status", id, status: "pending" });
  await post({ action: "assign", id, facultyId: "" });
  const back = (await store.listRequests())[0];
  assert.deepEqual([back.status, back.doneNote, back.doneAt, back.facultyId], ["pending", undefined, undefined, undefined]);
});

test("bad uploads get a clear message", async () => {
  const form = new FormData(); form.append("file", new File(["not a workbook"], "x.xlsx"));
  const bad = await r["admin/upload"].POST(new Request(`https://${HOST}/x`, { method: "POST", body: form, headers: { host: HOST, cookie } }));
  assert.ok(bad.status === 400 || (await bad.json()).ok === false);
  const big = await r["admin/upload"].POST(req("/x", { method: "POST", body: "x", headers: admin({ "content-length": String(50 * 1024 * 1024) }) }));
  assert.equal(big.status, 400);
  const none = await r["admin/students"].POST(req("/x", { json: {}, headers: admin() }));
  assert.equal(none.status, 400);
});
