import type { Ack, Announcement, Change, EmailLogEntry, Faculty, Prefs, Settings } from "@/lib/types";

export interface VersionRow { id: number; status: string; createdAt: string; publishedAt?: string; note?: string; fileName?: string; summary: { slots: number; faculty: number; changes: number; affectedFaculty: number } }
/** The live version also carries its people and change list; the rest are fetched when opened. */
export interface LiveVersion extends VersionRow { changes: Change[]; faculty: Faculty[]; semesters: string[] }
export interface Status { admin: boolean; config?: { store: string; email: boolean; transport?: string; from: string | null; cron: boolean; site: { url: string; department: string; institute: string } }; versions?: VersionRow[]; emailLog?: EmailLogEntry[]; announcements?: Announcement[]; acks?: Ack[]; prefs?: Prefs[]; settings?: Settings }
export interface Conversion { used: boolean; groups: string[]; report: { sheet: string; day: string; classes: number }[]; notes: string[]; carriedFaculty: number }

export type Section = "overview" | "upload" | "stats" | "requests" | "reminders" | "announce" | "versions" | "reach" | "people" | "email" | "settings";

export async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, { ...init, headers: init?.body instanceof FormData ? init?.headers : { "Content-Type": "application/json", ...(init?.headers ?? {}) } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? `Request failed (${r.status})`);
  return j as T;
}
