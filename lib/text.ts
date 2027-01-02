/** decodeURIComponent that returns the text unchanged instead of throwing on a malformed escape. */
export function safeDecode(s: string): string {
  try { return decodeURIComponent(s); } catch { return s; }
}
