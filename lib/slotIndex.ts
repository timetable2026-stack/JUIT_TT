// Classes looked up by faculty, room, section or course. Built once per dataset and kept
// for as long as the dataset is, so pages and "all" downloads do not rescan every class.
import type { Dataset, Slot } from "./types";

/** Every individual batch a slot applies to: "26BT10,26BT11" → both; "Other[25A11,25A12]" → the listed ones. */
export function slotBatches(batch?: string): string[] {
  if (!batch) return [];
  const bucket = batch.match(/^([^[]+)\[(.*)\]$/);
  const inner = bucket ? bucket[2] : batch;
  return inner.split(/[,;]/).map((s) => s.trim()).filter(Boolean);
}

type By = Map<string, Slot[]>;
export interface SlotIndex { faculty: By; room: By; section: By; course: By }

const cache = new WeakMap<Dataset, SlotIndex>();
export function slotIndex(data: Dataset): SlotIndex {
  const have = cache.get(data);
  if (have) return have;
  const ix: SlotIndex = { faculty: new Map(), room: new Map(), section: new Map(), course: new Map() };
  const add = (m: By, key: string, s: Slot) => { const list = m.get(key); if (list) list.push(s); else m.set(key, [s]); };
  for (const s of data.slots) {
    for (const id of new Set(s.facultyIds)) add(ix.faculty, id, s);
    for (const b of new Set(slotBatches(s.batch))) add(ix.section, b, s);
    add(ix.room, s.room, s);
    add(ix.course, s.subjectCode, s);
  }
  cache.set(data, ix);
  return ix;
}

/** A fresh array (safe to sort) of the classes of one faculty member / room / section / course. */
export const slotsOf = (data: Dataset, kind: keyof SlotIndex, id: string): Slot[] => slotIndex(data)[kind].get(id)?.slice() ?? [];

/** Append to a list held in a map without copying the list each time. */
export function pushTo<K, V>(m: Map<K, V[]>, key: K, value: V): void {
  const list = m.get(key);
  if (list) list.push(value); else m.set(key, [value]);
}
