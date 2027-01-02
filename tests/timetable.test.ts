// Reading the Excel file, comparing versions, and looking classes up.
import assert from "node:assert/strict";
import { test } from "node:test";
import { changesByFaculty, diffDatasets } from "../lib/diff";
import { parseSheets, toISODate, toTime } from "../lib/excel";
import { allRooms, allSections, selectSlots } from "../lib/exportGrid";
import { gridToSheets, looksLikeGrid, splitFacultyCodes } from "../lib/grid";
import { entityExists, listEntities } from "../lib/seo";
import { slotBatches, slotIndex, slotsOf } from "../lib/slotIndex";
import { computeStats } from "../lib/stats";
import { rawSample, readJson, sample, tiny } from "./helpers";

test("the sample workbook parses without errors", () => {
  const p = parseSheets(rawSample(1));
  assert.equal(p.ok, true);
  assert.equal(p.data.slots.length, 1674);
  assert.equal(p.data.faculty.length, 128);
});

test("a faculty clash, an unknown person and a bad day are all reported as errors", () => {
  const bad = structuredClone(rawSample(1)) as any;
  const first = bad.Timetable.find((r: any) => r["Faculty ID"] && r.Room);
  bad.Timetable.push({ ...first, "Subject code": "XX100", Batch: "ZZ1", Room: "ELSEWHERE" });
  bad.Timetable.push({ ...first, Day: "Fun", "Faculty ID": "NOBODY9" });
  const p = parseSheets(bad);
  assert.equal(p.ok, false);
  const text = p.issues.filter((i) => i.level === "error").map((i) => i.message).join("\n");
  assert.match(text, /Fun/);
  assert.match(text, new RegExp(first["Faculty ID"].split(",")[0]));
});

test("missing sheets are an error, not a crash", () => {
  assert.equal(parseSheets({}).ok, false);
});

test("times and dates are read in the forms Excel produces", () => {
  assert.equal(toTime("9:00"), "09:00");
  assert.equal(toTime(0.375), "09:00"); // Excel stores 09:00 as 0.375 of a day
  assert.equal(toISODate("2027-01-04"), "2027-01-04");
});

test("the office's grid layout is recognised and converted", () => {
  const sheets = readJson("demo/grid-source.json");
  assert.ok(sheets.some(looksLikeGrid));
  const g = gridToSheets(sheets, { start: "2027-01-04", end: "2027-06-04" }) as any;
  const p = parseSheets(g.sheets);
  assert.ok(p.data.slots.length > 1000, `only ${p.data.slots.length} classes found`);
  assert.deepEqual(splitFacultyCodes("ABC/XYZ"), ["ABC", "XYZ"]);
});

test("batch lists are split, including bucket batches", () => {
  assert.deepEqual(slotBatches("26BT10, 26BT11"), ["26BT10", "26BT11"]);
  assert.deepEqual(slotBatches("Other[25A11,25A12]"), ["25A11", "25A12"]);
  assert.deepEqual(slotBatches(undefined), []);
});

test("the index finds exactly the classes a full scan finds", () => {
  const d = sample(1);
  for (const f of d.faculty) assert.deepEqual(slotsOf(d, "faculty", f.id), d.slots.filter((s) => s.facultyIds.includes(f.id)));
  for (const r of allRooms(d)) assert.deepEqual(selectSlots(d, { kind: "room", id: r }), d.slots.filter((s) => s.room === r));
  for (const s of allSections(d)) assert.deepEqual(selectSlots(d, { kind: "section", id: s.id }), d.slots.filter((x) => slotBatches(x.batch).includes(s.id)));
});

test("sorting a lookup result does not disturb the index", () => {
  const d = sample(1); const id = d.slots[0].facultyIds[0];
  const before = slotIndex(d).faculty.get(id)!.map((s) => s.key);
  slotsOf(d, "faculty", id).reverse();
  assert.deepEqual(slotIndex(d).faculty.get(id)!.map((s) => s.key), before);
});

test("comparing a timetable with itself finds nothing", () => {
  assert.deepEqual(diffDatasets(sample(1), sample(1)), []);
});

test("a moved class is one change and reaches its teacher", () => {
  const a = tiny([["Mon", 1, "AAA", "CR1", "B1", "C1"], ["Tue", 1, "BBB", "CR2", "B2", "C2"]]);
  const b = tiny([["Wed", 2, "AAA", "CR1", "B1", "C1"], ["Tue", 1, "BBB", "CR2", "B2", "C2"]]);
  const c = diffDatasets(a.data, b.data);
  assert.deepEqual(c.map((x) => x.type), ["moved"]);
  assert.deepEqual(c[0].affectedFacultyIds, ["AAA"]);
});

test("a reassigned class alerts both the old and the new teacher", () => {
  const a = tiny([["Mon", 1, "AAA", "CR1", "B1", "C1"], ["Tue", 1, "BBB", "CR2", "B2", "C2"]]);
  const b = tiny([["Mon", 1, "BBB", "CR1", "B1", "C1"], ["Tue", 1, "AAA", "CR3", "B3", "C3"], ["Tue", 1, "BBB", "CR2", "B2", "C2"]]);
  const c = diffDatasets(a.data, b.data).find((x) => x.type === "reassigned");
  assert.ok(c);
  assert.deepEqual([...c.affectedFacultyIds].sort(), ["AAA", "BBB"]);
  assert.deepEqual([...changesByFaculty([c]).keys()].sort(), ["AAA", "BBB"]);
});

test("statistics count every class once", () => {
  const d = sample(1); const st = computeStats(d, 7);
  assert.equal(st.heatmap ? st.heatmap.flatMap((x) => x.periods).reduce((n, p) => n + p.classes, 0) : d.slots.length, d.slots.length);
});

test("every listed page exists and made-up ones do not", () => {
  const d = sample(1); const all = listEntities(d);
  assert.ok(all.length > 200);
  for (const e of all) assert.ok(entityExists(d, e.kind, e.id), `${e.kind} ${e.id}`);
  for (const kind of ["faculty", "section", "room", "course"] as const) { assert.equal(entityExists(d, kind, "NOPE"), false); assert.equal(entityExists(d, kind, ""), false); }
  assert.equal(entityExists(d, "room", "TBA"), false);
});
