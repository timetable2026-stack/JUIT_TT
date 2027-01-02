// Single-admin authentication: password from ADMIN_PASSWORD, session = HMAC-signed
// cookie. No user table, no faculty logins (faculty use the open link).
import { createHash, createHmac, timingSafeEqual } from "node:crypto";

const COOKIE = "tt_admin";
const TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

/** The cookie-signing key. There is deliberately no built-in default: without one nobody is an admin. */
function secret(): string | null {
  return process.env.ADMIN_SECRET || process.env.ADMIN_PASSWORD || null;
}
const sign = (payload: string, key: string) => createHmac("sha256", key).update(payload).digest("base64url");

/** Constant-time comparison that does not reveal the length of the expected value either. */
function sameText(a: string, b: string): boolean {
  const h = (s: string) => createHash("sha256").update(s).digest();
  return timingSafeEqual(h(a), h(b));
}

export function checkPassword(given: string): boolean {
  const expected = process.env.ADMIN_PASSWORD;
  return expected ? sameText(given, expected) : false;
}

export function makeSessionCookie(): string {
  const key = secret();
  if (!key) throw new Error("ADMIN_PASSWORD is not set on the server.");
  const payload = `admin.${Date.now() + TTL_MS}`;
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${COOKIE}=${payload}.${sign(payload, key)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${TTL_MS / 1000}${secure}`;
}
export function clearSessionCookie(): string {
  return `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

export function isAdmin(req: Request): boolean {
  const key = secret();
  if (!key) return false;
  const m = (req.headers.get("cookie") ?? "").match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`));
  const parts = m?.[1].split(".") ?? [];
  if (parts.length !== 3) return false;
  const [who, exp, sig] = parts;
  return who === "admin" && Number(exp) > Date.now() && sameText(sig, sign(`${who}.${exp}`, key));
}

/** A browser names the page a request came from; refuse one sent by another site (CSRF),
 *  including other hosts of the same university domain, which SameSite cookies let through. */
export function isCrossSite(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return false; // not a browser form/fetch: nothing to forge with
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? new URL(req.url).host;
  try { return new URL(origin).host !== host; } catch { return true; }
}

export function requireAdmin(req: Request): Response | null {
  if (!isAdmin(req)) return Response.json({ error: "Admin sign-in required" }, { status: 401 });
  if (req.method !== "GET" && req.method !== "HEAD" && isCrossSite(req)) return Response.json({ error: "Request refused: it came from another website." }, { status: 403 });
  return null;
}

/** Vercel Cron authenticates with "Authorization: Bearer <CRON_SECRET>". */
export function isCron(req: Request): boolean {
  const key = process.env.CRON_SECRET;
  return Boolean(key) && sameText(req.headers.get("authorization") ?? "", `Bearer ${key}`);
}
