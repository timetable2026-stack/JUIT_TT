// Publish pipeline shared by the publish and rollback routes:
// recompute the diff against the live version, flip statuses, post alerts
// (the changes themselves), and email only the affected faculty.
import { changesByFaculty, diffDatasets, slimForStorage, summarize } from "./diff";
import { sendBatch, type Attachment, type Outgoing } from "./email";
import { buildExport } from "./exportGrid";
import { writeXlsx } from "./xlsxWriter";
import { allChangesEmail, changeEmail, firstPublishEmail } from "./format";
import { siteConfig } from "./site";
import { DEFAULT_SPACE, siteUrlFor, type Space } from "./space";
import { getStore } from "./store";
import type { Dataset, Version } from "./types";

export interface PublishResult {
  version: Version;
  emails: { sent: number; failed: number; skipped: number; recipients: number; cc: number };
}

export async function publishDataset(opts: { data: Dataset; note?: string; fileName?: string; issues: Version["issues"]; existingDraftId?: number; sendEmail: boolean; space?: Space; extraCc?: string[] }): Promise<PublishResult> {
  const space = opts.space ?? DEFAULT_SPACE;
  const store = getStore(space);
  const site = { ...siteConfig(), url: siteUrlFor(space) };
  const live = await store.getPublished();
  const prefs = new Map((await store.listPrefs()).map((p) => [p.facultyId, p]));
  const wantsEmail = (id: string) => prefs.get(id)?.changeEmails !== false;
  const changes = slimForStorage(diffDatasets(live?.data ?? null, opts.data));
  const now = new Date().toISOString();

  let version: Version;
  if (opts.existingDraftId) {
    await store.updateVersion(opts.existingDraftId, { status: "published", publishedAt: now, note: opts.note, changes, summary: summarize(opts.data, changes) });
    version = (await store.getVersion(opts.existingDraftId))!;
  } else {
    version = await store.createVersion({ status: "published", createdAt: now, publishedAt: now, note: opts.note, fileName: opts.fileName, data: opts.data, changes, issues: opts.issues, summary: summarize(opts.data, changes) });
  }
  if (live && live.id !== version.id) await store.updateVersion(live.id, { status: "superseded" });

  // ---- Emails, each with that person's timetable workbook attached (same file as "Download my week")
  const items: Outgoing[] = [];
  const facById = new Map(opts.data.faculty.map((f) => [f.id, f]));
  const JSZip = (await import("jszip")).default;
  const workbookFor = async (facultyId: string): Promise<Attachment[]> => {
    const ex = buildExport(opts.data, { kind: "faculty", id: facultyId }, version.id);
    return [{ filename: ex.fileName, content: await writeXlsx(ex.workbook, JSZip) }];
  };
  if (opts.sendEmail) {
    if (!live) {
      const semesterNames = opts.data.semesters.map((s) => s.name);
      for (const f of opts.data.faculty) {
        if (!f.email || !wantsEmail(f.id)) continue;
        items.push({ to: { facultyId: f.id, email: f.email, name: f.name }, content: firstPublishEmail({ data: opts.data, faculty: f, siteUrl: site.url, department: site.department, institute: site.institute, note: opts.note, semesterNames }), attachments: await workbookFor(f.id) });
      }
    } else {
      for (const [fid, mine] of changesByFaculty(changes)) {
        const f = facById.get(fid) ?? live.data.faculty.find((x) => x.id === fid);
        if (!f?.email || !wantsEmail(f.id)) continue;
        items.push({ to: { facultyId: f.id, email: f.email, name: f.name }, content: changeEmail({ data: opts.data, faculty: f, changes: mine, siteUrl: site.url, department: site.department, institute: site.institute, note: opts.note, versionId: version.id }), attachments: await workbookFor(f.id) });
      }
    }
  }
  // ---- Copy list: one email with every change (not just their own) + the complete faculty workbook
  let ccCount = 0;
  if (opts.sendEmail) {
    const settings = await store.getSettings();
    const ccTargets = new Map<string, { facultyId: string; email: string; name: string }>();
    for (const id of settings.ccFacultyIds ?? []) { const f = facById.get(id); if (f?.email) ccTargets.set(f.email.toLowerCase(), { facultyId: f.id, email: f.email, name: f.name && f.name !== f.id ? f.name : f.id }); }
    for (const e of [...(settings.ccEmails ?? []), ...(opts.extraCc ?? [])]) { const email = String(e).trim(); if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && !ccTargets.has(email.toLowerCase())) { const f = opts.data.faculty.find((x) => x.email?.toLowerCase() === email.toLowerCase()); ccTargets.set(email.toLowerCase(), { facultyId: f?.id ?? "CC", email, name: f && f.name !== f.id ? f.name : "" }); } }
    if (ccTargets.size && (!live || changes.length)) {
      const all = buildExport(opts.data, { kind: "faculty", id: "all" }, version.id);
      const attachments: Attachment[] = [{ filename: all.fileName, content: await writeXlsx(all.workbook, JSZip) }];
      for (const to of ccTargets.values()) {
        items.push({ to, content: allChangesEmail({ data: opts.data, changes, recipientName: to.name, siteUrl: site.url, department: site.department, institute: site.institute, note: opts.note, versionId: version.id, firstPublish: !live }), attachments });
        ccCount++;
      }
    }
  }
  const log = await sendBatch("publish", version.id, items);
  await store.addEmailLog(log);
  const count = (s: string) => log.filter((l) => l.status === s).length;
  return { version, emails: { sent: count("sent"), failed: count("failed"), skipped: count("skipped"), recipients: items.length - ccCount, cc: ccCount } };
}
