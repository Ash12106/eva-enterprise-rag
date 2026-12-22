import { getDb, audit, createSession, sessionCookie } from "../../../../../lib/db.js";
export const dynamic = "force-dynamic";
export async function GET(req) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const fail = (msg) => Response.redirect(
    `${url.origin}/?google_error=${encodeURIComponent(msg)}`);
  if (!code) return fail("Google sign-in was cancelled.");
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID,
      client_secret: process.env.GOOGLE_CLIENT_SECRET,
      redirect_uri: `${url.origin}/api/auth/google/callback`,
      grant_type: "authorization_code",
    }),
  });
  const tokens = await tokenRes.json();
  if (!tokens.access_token) return fail("Google token exchange failed.");
  const info = await (await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { Authorization: `Bearer ${tokens.access_token}` },
  })).json();
  const email = (info.email || "").toLowerCase();
  // Hard rule: VVCE mail only.
  if (!info.email_verified || !email.endsWith("@vvce.ac.in") ||
      (info.hd && info.hd !== "vvce.ac.in"))
    return fail("Only verified @vvce.ac.in Google accounts can sign in to Eva.");
  const db = getDb();
  const user = db.prepare(
    "SELECT * FROM users WHERE google_email=? OR email=?").get(email, email);
  if (!user) return fail(
    "Your VVCE mail is not linked to an Eva account yet. Ask your admin to " +
    "add you with this email, then sign in with Google.");
  db.prepare("UPDATE users SET google_email=? WHERE id=?").run(email, user.id);
  audit(db, user.tenant_id, user.name, "Signed in with Google (VVCE mail)");
  const token = createSession(db, user.id);
  return new Response(null, { status: 302, headers: {
    Location: `${url.origin}/`,
    "Set-Cookie": sessionCookie(token),
  }});
}
