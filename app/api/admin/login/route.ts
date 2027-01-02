import { checkPassword, makeSessionCookie } from "@/lib/auth";
import { readBody } from "@/lib/http";

// Best-effort brute-force protection: per-IP attempts within a window (per server instance).
const attempts = new Map<string, { n: number; until: number }>();
const WINDOW_MS = 10 * 60 * 1000, MAX = 8;

export async function POST(req: Request) {
  if (!process.env.ADMIN_PASSWORD) return Response.json({ error: "ADMIN_PASSWORD is not set on the server." }, { status: 500 });
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "local";
  const now = Date.now();
  for (const [k, v] of attempts) if (v.until <= now) attempts.delete(k); // expired entries never pile up
  const a = attempts.get(ip) ?? { n: 0, until: now + WINDOW_MS };
  if (a.n >= MAX) return Response.json({ error: "Too many attempts. Try again in a few minutes." }, { status: 429 });
  // Counted before the password is checked, so a burst of parallel guesses cannot slip past the limit.
  attempts.set(ip, { n: a.n + 1, until: now + WINDOW_MS });
  const { password } = await readBody(req);
  if (!checkPassword(String(password ?? ""))) {
    await new Promise((r) => setTimeout(r, 600));
    return Response.json({ error: "Incorrect password" }, { status: 401 });
  }
  attempts.delete(ip);
  return Response.json({ ok: true }, { headers: { "Set-Cookie": makeSessionCookie() } });
}
