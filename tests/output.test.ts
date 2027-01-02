// What people receive: emails, calendar feeds, Excel downloads, reminders, student lists.
import assert from "node:assert/strict";
import { before, test } from "node:test";
import JSZip from "jszip";
import * as XLSX from "xlsx";
import { diffDatasets } from "../lib/diff";
import { sendBatch } from "../lib/email";
import { buildExport } from "../lib/exportGrid";
import { announcementEmail, changeEmail, firstPublishEmail, icsForFaculty } from "../lib/format";
import { dailyReminderEmail, istNow, withinTerm } from "../lib/reminders";
import { buildStudentsWorkbook, listBatches, parseStudentsWorkbook, studentsFor } from "../lib/students";
import { colName, writeXlsx } from "../lib/xlsxWriter";
import { isolate, sample, tiny } from "./helpers";

before(isolate);
const site = { siteUrl: "https://timetable.example.org", department: "Dept <b>" };
const EVIL = `<script>alert(1)</script>`;

test("text typed by people is escaped in every email", () => {
  const { data } = tiny([["Mon", 1, "AAA", "CR1", "B1", "C1"]]);
  const next = tiny([["Tue", 1, "AAA", "CR1", "B1", "C1"]]).data;
  const faculty = { ...data.faculty[0], name: EVIL };
  const mails = [
    firstPublishEmail({ data, faculty, ...site, note: EVIL, semesterNames: ["Year 1"] }),
    changeEmail({ data: next, faculty, changes: diffDatasets(data, next).map((c) => ({ ...c, text: EVIL })), ...site, note: EVIL, versionId: 2 }),
    announcementEmail({ title: EVIL, body: EVIL, faculty, ...site }),
    dailyReminderEmail({ data, faculty, day: "Mon", dateLabel: "Monday", ...site, announcements: [{ id: 1, createdAt: "", title: EVIL, body: EVIL, audience: { kind: "all" }, emailed: false }], recentChanges: [EVIL] }),
  ];
  for (const m of mails) { assert.doesNotMatch(m.html, /<script>/); assert.ok(m.subject); assert.ok(m.text); }
});

test("the calendar feed has one repeating event per class and valid line endings", () => {
  const { data } = tiny([["Mon", 1, "AAA", "CR1", "B1", "C1"], ["Wed", 2, "AAA", "CR1", "B1", "C1"], ["Wed", 2, "BBB", "CR2", "B2", "C2"]]);
  const ics = icsForFaculty(data, "AAA", "Test", 3);
  assert.equal(ics.match(/BEGIN:VEVENT/g)?.length, 2);
  assert.match(ics, /RRULE:FREQ=WEEKLY/);
  assert.equal(ics.replace(/\r\n/g, "").includes("\n"), false);
});

test("downloads open as real Excel files", async () => {
  for (const spec of [{ kind: "faculty", id: "all" }, { kind: "section", id: "all" }, { kind: "room", id: "all" }, { kind: "faculty", id: sample(1).slots[0].facultyIds[0] }] as const) {
    const ex = buildExport(sample(1), spec, 1);
    const wb = XLSX.read(await writeXlsx(ex.workbook, JSZip), { type: "array" });
    assert.ok(wb.SheetNames.length >= 1);
    assert.match(ex.fileName, /\.xlsx$/);
  }
  assert.deepEqual([0, 25, 26, 701, 702].map(colName), ["A", "Z", "AA", "ZZ", "AAA"]);
});

test("reminders use the Indian date even when it is still yesterday in UTC", () => {
  const n = istNow(new Date("2027-01-10T20:00:00Z"));
  assert.equal(n.date, "2027-01-11");
  assert.equal(n.day, "Mon");
  assert.equal(withinTerm(sample(1), "2027-02-01"), true);
  assert.equal(withinTerm(sample(1), "2027-07-01"), false);
});

test("student workbooks: duplicates are dropped and only chosen batches come out", () => {
  const head = ["S.No", "Batch", "Enrollment No", "Name", "Email"];
  const p = parseStudentsWorkbook([{ name: "First Year", cells: [head, ["1", "B2", "100", "Asha", "a@example.org"], ["2", "B10", "101", "Ravi", ""], ["3", "B2", "100", "Again", ""]] }, { name: "Notes", cells: [["nothing here"]] }]);
  assert.equal(p.rows.length, 2);
  assert.equal(p.problems.length, 1);
  assert.deepEqual(listBatches(p.rows).map((b) => b.batch), ["B2", "B10"]);
  assert.deepEqual(studentsFor(p.rows, ["B10"]).map((s) => s.name), ["Ravi"]);
  assert.equal(buildStudentsWorkbook(p.rows, ["B2"]).count, 1);
});

const mail = (n: number) => Array.from({ length: n }, (_, i) => ({ to: { facultyId: `F${i}`, email: `f${i}@example.org`, name: `F ${i}` }, content: { subject: "S", html: "<p>x</p>", text: "x" }, attachments: [{ filename: "a.xlsx", content: new Uint8Array([1, 2, 3]) }] }));

test("with no email service set up, every message is logged as skipped", async () => {
  assert.deepEqual((await sendBatch("publish", 1, mail(2))).map((l) => l.status), ["skipped", "skipped"]);
});

test("Resend: a refused batch is retried one by one, so one bad address fails alone", async (t) => {
  process.env.RESEND_API_KEY = "test-key";
  const calls: { url: string; body: any; auth: string }[] = [];
  t.mock.method(globalThis, "fetch", async (url: string, init: any) => {
    const body = JSON.parse(init.body); calls.push({ url, body, auth: init.headers.Authorization });
    if (url.endsWith("/batch")) return Response.json({ message: "bad address" }, { status: 422 });
    return body.to[0] === "f1@example.org" ? Response.json({ message: "invalid to" }, { status: 422 }) : Response.json({ id: "ok" });
  });
  try {
    const log = await sendBatch("publish", 1, mail(3));
    assert.deepEqual(log.map((l) => l.status), ["sent", "failed", "sent"]);
    assert.equal(log[1].error, "invalid to");
    assert.equal(calls.length, 4);
    assert.equal(calls[0].auth, "Bearer test-key");
    assert.equal(calls[1].body.attachments[0].content, "AQID");
  } finally { delete process.env.RESEND_API_KEY; }
});
