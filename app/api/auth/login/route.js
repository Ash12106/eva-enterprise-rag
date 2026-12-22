import { getDb, json, verifyPassword, verifyTotp, createSession, sessionCookie, publicUser } from "../../../../lib/db.js";
export const dynamic = "force-dynamic";
const attempts = new Map();
export async function POST(req) {
  const { username, password, totp } = await req.json();
  const key = (username || "").trim().toLowerCase();
  const rec = attempts.get(key) || { count: 0, until: 0 };
  if (rec.until > Date.now())
    return json({ error: "Too many failed logins. Wait 5 minutes." }, 429);
  const db = getDb();
  const user = db.prepare("SELECT * FROM users WHERE username=?")
    .get((username || "").trim().toLowerCase());
  if (!user || !verifyPassword(password || "", user.password_hash)) {
    rec.count += 1;
    if (rec.count >= 8) { rec.until = Date.now() + 5 * 60 * 1000; rec.count = 0; }
    attempts.set(key, rec);
    return json({ error: "Wrong username or password." }, 401);
  }
  attempts.delete(key);
  if (user.totp_enabled && !verifyTotp(user.totp_secret, totp))
    return json({ error: "Enter the 6-digit code from your authenticator app.",
      needs_totp: true }, 401);
  const token = createSession(db, user.id);
  const tenant = db.prepare("SELECT * FROM tenants WHERE id=?").get(user.tenant_id);
  return Response.json(
    { ok: true, user: publicUser(user), tenant },
    { headers: { "Set-Cookie": sessionCookie(token),
                 "Access-Control-Allow-Origin": "*" } });
}
