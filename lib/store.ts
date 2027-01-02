// Persistence. Supabase (Postgres) in production; a JSON file in ./data for local
// development when SUPABASE_URL is not set. Both expose the same interface.
import { DEFAULT_SPACE, type Space } from "./space";
import { DEFAULT_SETTINGS, type Ack, type Announcement, type EmailLogEntry, type MailRequest, type Prefs, type RecentPublish, type Student, type Settings, type Version, type VersionSummary } from "./types";

export interface Store {
  listVersionSummaries(limit?: number): Promise<VersionSummary[]>; // newest first, no slot data
  listRecentPublishes(limit: number): Promise<RecentPublish[]>; // newest first, drafts left out
  getVersion(id: number): Promise<Version | null>;
  getPublishedId(): Promise<number | null>; // tiny query; lib/live.ts uses it to avoid re-reading the timetable
  getPublished(): Promise<Version | null>; // straight from the database; use getLive() for anything that only reads
  createVersion(v: Omit<Version, "id">): Promise<Version>;
  updateVersion(id: number, patch: Partial<Version>): Promise<void>;
  listAcks(versionIds?: number[]): Promise<Ack[]>;
  addAcks(acks: Ack[]): Promise<void>; // the first time someone saw a version is kept
  listAnnouncements(): Promise<Announcement[]>;
  createAnnouncement(a: Omit<Announcement, "id">): Promise<Announcement>;
  listEmailLog(limit?: number): Promise<EmailLogEntry[]>;
  addEmailLog(entries: Omit<EmailLogEntry, "id">[]): Promise<void>;
  listPrefs(): Promise<Prefs[]>;
  setPrefs(facultyId: string, patch: Partial<Omit<Prefs, "facultyId" | "updatedAt">>): Promise<void>;
  getSettings(): Promise<Settings>;
  saveSettings(patch: Partial<Settings>): Promise<Settings>;
  listRequests(limit?: number): Promise<MailRequest[]>; // newest first
  countPendingRequests(): Promise<number>;
  addRequests(rows: Omit<MailRequest, "id">[]): Promise<number>; // inserts, skipping message ids already stored; returns how many were new
  updateRequest(id: number, patch: RequestPatch): Promise<void>;
  /** Student batch lists: one table shared by every copy of the site. */
  listStudents(): Promise<{ rows: Student[]; updatedAt: string | null }>;
  replaceStudents(rows: Student[]): Promise<number>;
}

/** null clears a field, undefined leaves it as it is. */
export interface RequestPatch { status?: MailRequest["status"]; doneAt?: string | null; doneNote?: string | null; doneVersionId?: number | null; facultyId?: string | null }

// ---------------- Supabase ----------------
const PAGE = 1000; // Supabase returns at most this many rows per query
function supabaseStore(url: string, key: string, suffix = ""): Store {
  const t = (name: string) => name + suffix;
  // Lazy import keeps the browser bundle free of supabase-js.
  let client: any;
  const sb = async () => {
    if (!client) {
      const { createClient } = await import("@supabase/supabase-js");
      client = createClient(url, key, { auth: { persistSession: false } });
    }
    return client;
  };
  const must = (r: { data: any; error: any }): any => { if (r.error) throw new Error(r.error.message ?? String(r.error)); return r.data; };
  const rowToVersion = (r: any): Version => ({ id: r.id, status: r.status, createdAt: r.created_at, publishedAt: r.published_at ?? undefined, note: r.note ?? undefined, fileName: r.file_name ?? undefined, data: r.data, changes: r.changes ?? [], issues: r.issues ?? [], summary: r.summary });
  return {
    async listVersionSummaries(limit = 50) {
      const rows = must(await (await sb()).from(t("versions")).select("id,status,created_at,published_at,note,file_name,summary").order("id", { ascending: false }).limit(limit));
      return rows.map((r: any): VersionSummary => ({ id: r.id, status: r.status, createdAt: r.created_at, publishedAt: r.published_at ?? undefined, note: r.note ?? undefined, fileName: r.file_name ?? undefined, summary: r.summary }));
    },
    async listRecentPublishes(limit) {
      const rows = must(await (await sb()).from(t("versions")).select("id,published_at,note,changes").neq("status", "draft").order("id", { ascending: false }).limit(limit));
      return rows.map((r: any): RecentPublish => ({ id: r.id, publishedAt: r.published_at ?? undefined, note: r.note ?? undefined, changes: r.changes ?? [] }));
    },
    async getPublishedId() { const rows = must(await (await sb()).from(t("versions")).select("id").eq("status", "published").order("id", { ascending: false }).limit(1)); return rows[0]?.id ?? null; },
    async getVersion(id) { const rows = must(await (await sb()).from(t("versions")).select("*").eq("id", id).limit(1)); return rows[0] ? rowToVersion(rows[0]) : null; },
    async getPublished() { const rows = must(await (await sb()).from(t("versions")).select("*").eq("status", "published").order("id", { ascending: false }).limit(1)); return rows[0] ? rowToVersion(rows[0]) : null; },
    async createVersion(v) {
      const rows = must(await (await sb()).from(t("versions")).insert({ status: v.status, created_at: v.createdAt, published_at: v.publishedAt ?? null, note: v.note ?? null, file_name: v.fileName ?? null, data: v.data, changes: v.changes, issues: v.issues, summary: v.summary }).select("*"));
      return rowToVersion(rows[0]);
    },
    async updateVersion(id, patch) {
      const row: any = {};
      if (patch.status) row.status = patch.status;
      if (patch.publishedAt !== undefined) row.published_at = patch.publishedAt;
      if (patch.note !== undefined) row.note = patch.note;
      if (patch.changes) row.changes = patch.changes;
      if (patch.summary) row.summary = patch.summary;
      must(await (await sb()).from(t("versions")).update(row).eq("id", id));
    },
    async listAcks(versionIds) {
      const out: Ack[] = [];
      for (let from = 0; ; from += PAGE) {
        let q = (await sb()).from(t("acks")).select("*");
        if (versionIds?.length) q = q.in("version_id", versionIds);
        const rows = must(await q.order("version_id", { ascending: false }).order("faculty_id").range(from, from + PAGE - 1));
        for (const r of rows) out.push({ versionId: r.version_id, facultyId: r.faculty_id, seenAt: r.seen_at });
        if (rows.length < PAGE) return out;
      }
    },
    async addAcks(acks) { if (acks.length) must(await (await sb()).from(t("acks")).upsert(acks.map((a) => ({ version_id: a.versionId, faculty_id: a.facultyId, seen_at: a.seenAt })), { onConflict: "version_id,faculty_id", ignoreDuplicates: true })); },
    async listAnnouncements() { return must(await (await sb()).from(t("announcements")).select("*").order("id", { ascending: false })).map((r: any) => ({ id: r.id, createdAt: r.created_at, title: r.title, body: r.body, audience: r.audience, emailed: r.emailed, expiresAt: r.expires_at ?? undefined })); },
    async createAnnouncement(a) {
      const rows = must(await (await sb()).from(t("announcements")).insert({ created_at: a.createdAt, title: a.title, body: a.body, audience: a.audience, emailed: a.emailed, expires_at: a.expiresAt ?? null }).select("*"));
      const r = rows[0];
      return { id: r.id, createdAt: r.created_at, title: r.title, body: r.body, audience: r.audience, emailed: r.emailed, expiresAt: r.expires_at ?? undefined };
    },
    async listEmailLog(limit = 500) { return must(await (await sb()).from(t("email_log")).select("*").order("id", { ascending: false }).limit(limit)).map((r: any) => ({ id: r.id, createdAt: r.created_at, kind: r.kind, refId: r.ref_id, recipient: r.recipient, facultyId: r.faculty_id, subject: r.subject, status: r.status, providerId: r.provider_id ?? undefined, error: r.error ?? undefined })); },
    async addEmailLog(entries) {
      if (!entries.length) return;
      must(await (await sb()).from(t("email_log")).insert(entries.map((e) => ({ created_at: e.createdAt, kind: e.kind, ref_id: e.refId, recipient: e.recipient, faculty_id: e.facultyId, subject: e.subject, status: e.status, provider_id: e.providerId ?? null, error: e.error ?? null }))));
    },
    async listPrefs() {
      return must(await (await sb()).from(t("prefs")).select("*")).map((r: any) => ({ facultyId: r.faculty_id, dailyReminder: r.daily_reminder, changeEmails: r.change_emails, updatedAt: r.updated_at }));
    },
    async setPrefs(facultyId, patch) {
      const row: any = { faculty_id: facultyId, updated_at: new Date().toISOString() };
      if (patch.dailyReminder !== undefined) row.daily_reminder = patch.dailyReminder;
      if (patch.changeEmails !== undefined) row.change_emails = patch.changeEmails;
      must(await (await sb()).from(t("prefs")).upsert(row, { onConflict: "faculty_id" }));
    },
    async getSettings() {
      const rows = must(await (await sb()).from(t("settings")).select("*").eq("id", 1).limit(1));
      return { ...DEFAULT_SETTINGS, ...(rows[0]?.value ?? {}) };
    },
    async saveSettings(patch) {
      const current = await this.getSettings();
      const next = { ...current, ...patch };
      must(await (await sb()).from(t("settings")).upsert({ id: 1, value: next }, { onConflict: "id" }));
      return next;
    },
    async listRequests(limit = 500) {
      return must(await (await sb()).from(t("requests")).select("*").order("received_at", { ascending: false }).limit(limit)).map(rowToRequest);
    },
    async countPendingRequests() {
      const r = await (await sb()).from(t("requests")).select("id", { count: "exact", head: true }).eq("status", "pending").eq("direction", "in");
      must(r);
      return r.count ?? 0;
    },
    async addRequests(rows) {
      if (!rows.length) return 0;
      const ids = rows.map((r) => r.messageId);
      const have = new Set(must(await (await sb()).from(t("requests")).select("message_id").in("message_id", ids)).map((r: any) => r.message_id));
      const fresh = rows.filter((r) => !have.has(r.messageId));
      if (!fresh.length) return 0;
      must(await (await sb()).from(t("requests")).upsert(fresh.map((r) => ({ message_id: r.messageId, thread_key: r.threadKey, direction: r.direction, from_email: r.fromEmail, from_name: r.fromName, to_emails: r.toEmails, faculty_id: r.facultyId ?? null, subject: r.subject, received_at: r.receivedAt, body: r.body, status: r.status, tags: r.tags, mailbox: r.mailbox, uid: r.uid })), { onConflict: "message_id", ignoreDuplicates: true }));
      return fresh.length;
    },
    // Student lists live as one JSON document in the original site's settings table (row id 2),
    // so no extra table is needed; every copy of the site reads the same list.
    async listStudents() {
      const rows = must(await (await sb()).from("settings").select("value").eq("id", STUDENTS_ROW).limit(1));
      const v = rows[0]?.value ?? {};
      return { rows: Array.isArray(v.rows) ? v.rows : [], updatedAt: v.updatedAt ?? null };
    },
    async replaceStudents(rows) {
      must(await (await sb()).from("settings").upsert({ id: STUDENTS_ROW, value: { rows, updatedAt: new Date().toISOString() } }, { onConflict: "id" }));
      return rows.length;
    },
    async updateRequest(id, patch) {
      const row: any = {};
      if (patch.status) row.status = patch.status;
      if (patch.doneAt !== undefined) row.done_at = patch.doneAt;
      if (patch.doneNote !== undefined) row.done_note = patch.doneNote;
      if (patch.doneVersionId !== undefined) row.done_version_id = patch.doneVersionId;
      if (patch.facultyId !== undefined) row.faculty_id = patch.facultyId;
      must(await (await sb()).from(t("requests")).update(row).eq("id", id));
    },
  };
}
const rowToRequest = (r: any): MailRequest => ({ id: r.id, messageId: r.message_id, threadKey: r.thread_key, direction: r.direction, fromEmail: r.from_email, fromName: r.from_name ?? "", toEmails: r.to_emails ?? "", facultyId: r.faculty_id ?? undefined, subject: r.subject ?? "", receivedAt: r.received_at, body: r.body ?? "", status: r.status, doneAt: r.done_at ?? undefined, doneNote: r.done_note ?? undefined, doneVersionId: r.done_version_id ?? undefined, tags: r.tags ?? [], mailbox: r.mailbox ?? "INBOX", uid: r.uid ?? 0 });

// ---------------- Local JSON file (development) ----------------
interface FileDb { versions: Version[]; acks: Ack[]; announcements: Announcement[]; emailLog: EmailLogEntry[]; prefs: Prefs[]; settings: Partial<Settings>; requests?: MailRequest[]; students?: { rows: Student[]; updatedAt: string } }

function fileStore(path: string): Store {
  const empty: FileDb = { versions: [], acks: [], announcements: [], emailLog: [], prefs: [], settings: {} };
  const load = async (): Promise<FileDb> => {
    const fs = await import("node:fs/promises");
    try { return JSON.parse(await fs.readFile(path, "utf8")); } catch { return structuredClone(empty); }
  };
  const save = async (db: FileDb) => {
    const fs = await import("node:fs/promises");
    const pathMod = await import("node:path");
    await fs.mkdir(pathMod.dirname(path), { recursive: true });
    await fs.writeFile(path, JSON.stringify(db, null, 1));
  };
  const nextId = (xs: { id: number }[]) => xs.reduce((m, x) => Math.max(m, x.id), 0) + 1;
  return {
    async listVersionSummaries(limit = 50) {
      return (await load()).versions.slice().sort((a, b) => b.id - a.id).slice(0, limit).map((v): VersionSummary => ({ id: v.id, status: v.status, createdAt: v.createdAt, publishedAt: v.publishedAt, note: v.note, fileName: v.fileName, summary: v.summary }));
    },
    async listRecentPublishes(limit) { return (await load()).versions.filter((v) => v.status !== "draft").sort((a, b) => b.id - a.id).slice(0, limit).map((v): RecentPublish => ({ id: v.id, publishedAt: v.publishedAt, note: v.note, changes: v.changes })); },
    async getPublishedId() { return (await this.getPublished())?.id ?? null; },
    async getVersion(id) { return (await load()).versions.find((v) => v.id === id) ?? null; },
    async getPublished() { return (await load()).versions.filter((v) => v.status === "published").sort((a, b) => b.id - a.id)[0] ?? null; },
    async createVersion(v) { const db = await load(); const row = { id: nextId(db.versions), ...v }; db.versions.push(row); await save(db); return row; },
    async updateVersion(id, patch) { const db = await load(); const i = db.versions.findIndex((v) => v.id === id); if (i >= 0) db.versions[i] = { ...db.versions[i], ...patch }; await save(db); },
    async listAcks(versionIds) { const db = await load(); return versionIds?.length ? db.acks.filter((a) => versionIds.includes(a.versionId)) : db.acks; },
    async addAcks(acks) { const db = await load(); const key = (a: Ack) => `${a.versionId}|${a.facultyId}`; const have = new Set(db.acks.map(key)); db.acks.push(...acks.filter((a) => !have.has(key(a)))); await save(db); },
    async listAnnouncements() { return (await load()).announcements.slice().sort((a, b) => b.id - a.id); },
    async createAnnouncement(a) { const db = await load(); const row = { id: nextId(db.announcements), ...a }; db.announcements.push(row); await save(db); return row; },
    async listEmailLog(limit = 500) { return (await load()).emailLog.slice().sort((a, b) => b.id - a.id).slice(0, limit); },
    async addEmailLog(entries) { const db = await load(); let id = nextId(db.emailLog); for (const e of entries) db.emailLog.push({ id: id++, ...e }); await save(db); },
    async listPrefs() { return (await load()).prefs ?? []; },
    async setPrefs(facultyId, patch) {
      const db = await load(); db.prefs = db.prefs ?? [];
      const i = db.prefs.findIndex((p) => p.facultyId === facultyId);
      const base: Prefs = i >= 0 ? db.prefs[i] : { facultyId, dailyReminder: true, changeEmails: true, updatedAt: "" };
      const next = { ...base, ...patch, updatedAt: new Date().toISOString() };
      if (i >= 0) db.prefs[i] = next; else db.prefs.push(next);
      await save(db);
    },
    async getSettings() { return { ...DEFAULT_SETTINGS, ...((await load()).settings ?? {}) }; },
    async saveSettings(patch) { const db = await load(); db.settings = { ...DEFAULT_SETTINGS, ...(db.settings ?? {}), ...patch }; await save(db); return db.settings as Settings; },
    async listRequests(limit = 500) { return ((await load()).requests ?? []).slice().sort((a, b) => b.receivedAt.localeCompare(a.receivedAt)).slice(0, limit); },
    async countPendingRequests() { return ((await load()).requests ?? []).filter((r) => r.status === "pending" && r.direction === "in").length; },
    async addRequests(rows) {
      const db = await load(); db.requests = db.requests ?? [];
      const have = new Set(db.requests.map((r) => r.messageId)); let id = nextId(db.requests); let n = 0;
      for (const r of rows) { if (have.has(r.messageId)) continue; have.add(r.messageId); db.requests.push({ id: id++, ...r }); n++; }
      await save(db); return n;
    },
    async listStudents() { const db = await load(); return { rows: db.students?.rows ?? [], updatedAt: db.students?.updatedAt ?? null }; },
    async replaceStudents(rows) { const db = await load(); db.students = { rows, updatedAt: new Date().toISOString() }; await save(db); return rows.length; },
    async updateRequest(id, patch) { const db = await load(); const i = (db.requests ?? []).findIndex((r) => r.id === id); if (i >= 0) { const set = Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined).map(([k, v]) => [k, v ?? undefined])); db.requests![i] = { ...db.requests![i], ...set }; } await save(db); },
  };
}

/** JUIT's Supabase project. Override with SUPABASE_URL if the project ever moves. */
const DEFAULT_SUPABASE_URL = "https://pnrbebxwyzopepdbqexc.supabase.co";

const STUDENTS_ROW = 2;
const singletons = new Map<string, Store>();
export function getStore(space: Space = DEFAULT_SPACE): Store {
  const have = singletons.get(space.id);
  if (have) return have;
  // The project URL is public information, so it has a default; the secret key never does.
  const url = process.env.SUPABASE_URL || DEFAULT_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  // On Vercel the project folder is read-only; only /tmp is writable, and it is wiped on
  // every deploy and not shared between instances. Fine for a first look, not for real use.
  const base = process.env.LOCAL_DB_PATH ?? (process.env.VERCEL ? "/tmp/juit-timetable-db.json" : `${process.cwd()}/data/db.json`);
  const fallbackPath = space.suffix ? base.replace(/\.json$/, `${space.suffix}.json`) : base;
  const store = url && key ? supabaseStore(url, key, space.suffix) : fileStore(fallbackPath);
  singletons.set(space.id, store);
  return store;
}

export function storeKind(): "supabase" | "local-file" | "ephemeral" {
  if ((process.env.SUPABASE_URL || DEFAULT_SUPABASE_URL) && process.env.SUPABASE_SERVICE_ROLE_KEY) return "supabase";
  return process.env.VERCEL ? "ephemeral" : "local-file";
}
