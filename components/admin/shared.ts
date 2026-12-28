import type { Ack, Announcement, Change, Dataset, EmailLogEntry, Faculty, Issue, Prefs, Settings } from "@/lib/types";

export interface VersionRow {
  id: number;
  status: string;
  createdAt: string;
  publishedAt?: string;
  note?: string;
  fileName?: string;
  summary: { slots: number; faculty: number; changes: number; affectedFaculty: number };
  changes: Change[];
  issues: Issue[];
  faculty: Faculty[];
  semesters: string[];
}

export interface Status {
  admin: boolean;
  config?: {
    store: string;
    email: boolean;
    transport?: string;
    from: string | null;
    cron: boolean;
    site: { url: string; department: string; institute: string };
  };
  versions?: VersionRow[];
  emailLog?: EmailLogEntry[];
  announcements?: Announcement[];
  acks?: Ack[];
  prefs?: Prefs[];
  settings?: Settings;
}

export interface Conversion {
  used: boolean;
  groups: string[];
  report: { sheet: string; day: string; classes: number }[];
  notes: string[];
  carriedFaculty: number;
}

export interface UploadResult {
  ok: boolean;
  draftId: number | null;
  fileName: string;
  issues: Issue[];
  changes: Change[];
  byFaculty: Record<string, string[]>;
  summary: { slots: number; faculty: number; changes: number; affectedFaculty: number } | null;
  isFirstPublish: boolean;
  conversion: Conversion | null;
  data: Dataset | null;
  error?: string;
}

export type Section = "overview" | "upload" | "stats" | "requests" | "reminders" | "announce" | "versions" | "reach" | "people" | "email" | "settings";

export async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, {
    ...init,
    headers: init?.body instanceof FormData ? init?.headers : { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? `Request failed (${r.status})`);
  return j as T;
}
