import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseSheets } from "../lib/excel";
import { changesByFaculty, diffDatasets } from "../lib/diff";
import { changeEmail, firstPublishEmail, icsForFaculty } from "../lib/format";
import { allRooms, allSections, timetableTitle } from "../lib/exportGrid";
import { computeStats } from "../lib/stats";

const root = process.cwd();
const v1 = JSON.parse(readFileSync(join(root, "demo/sample-v1.json"), "utf8"));
const v2 = JSON.parse(readFileSync(join(root, "demo/sample-v2.json"), "utf8"));

test("parses sample v1 and v2 timetables without blocking errors", () => {
  const p1 = parseSheets(v1);
  const p2 = parseSheets(v2);

  assert.equal(p1.ok, true);
  assert.equal(p2.ok, true);
  assert.ok(p1.data.slots.length > 0);
  assert.ok(p1.data.faculty.length > 0);
  assert.equal(p1.issues.filter((i) => i.level === "error").length, 0);
});

test("rejects faculty clashes and invalid slot fields", () => {
  const bad = structuredClone(v1);
  bad.Timetable.push({
    Semester: "Sem 3",
    Section: "A",
    Day: "Mon",
    Period: 1,
    "Subject code": "XX100",
    "Subject name": "Clash",
    Type: "Lecture",
    "Faculty ID": bad.Timetable[0]["Faculty ID"],
    Room: "LH-9",
  });
  bad.Timetable.push({
    Semester: "Sem 9",
    Section: "A",
    Day: "InvalidDay",
    Period: 99,
    "Subject code": "",
    "Subject name": "Bad",
    Type: "Dance",
    "Faculty ID": "FAC999",
    Room: "",
  });

  const parsed = parseSheets(bad);
  assert.equal(parsed.ok, false);
  assert.ok(parsed.issues.some((i) => i.level === "error"));
});

test("computes diffs and generates themed emails and ICS feed", () => {
  const p1 = parseSheets(v1);
  const p2 = parseSheets(v2);
  const changes = diffDatasets(p1.data, p2.data);
  const byFac = changesByFaculty(changes);

  assert.ok(changes.length > 0);
  const faculty = p2.data.faculty.find((f) => (byFac.get(f.id)?.length ?? 0) > 0) ?? p2.data.faculty[0];

  const welcome = firstPublishEmail({
    data: p1.data,
    faculty,
    siteUrl: "https://timetable.juitsolan.ac.in",
    department: "Time Table Committee (TTC)",
    semesterNames: p1.data.semesters.map((s) => s.name),
  });
  assert.match(welcome.html, /#1d4ed8/);
  assert.match(welcome.html, /#f8fafc/);

  const mine = byFac.get(faculty.id) ?? [];
  const update = changeEmail({
    data: p2.data,
    faculty,
    changes: mine,
    siteUrl: "https://timetable.juitsolan.ac.in",
    department: "Time Table Committee (TTC)",
    versionId: 2,
    note: "CR13 closed for repair",
  });
  assert.match(update.html, /CR13 closed for repair/);

  const ics = icsForFaculty(p2.data, faculty.id, "JUIT Timetable", 2);
  assert.match(ics, /BEGIN:VCALENDAR/);
  assert.match(ics, /END:VCALENDAR/);
});

test("computes export metadata and timetable statistics", () => {
  const p1 = parseSheets(v1);
  assert.ok(allSections(p1.data).length > 0);
  assert.ok(allRooms(p1.data).length > 0);
  assert.match(timetableTitle(p1.data), /^Timetable /);

  const stats = computeStats(p1.data, 1);
  assert.equal(stats.overall.classes, p1.data.slots.length);
  assert.ok(stats.overall.teachingFaculty > 0);
  assert.ok(stats.heatmap.length > 0);
});
