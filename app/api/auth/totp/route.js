import { json, currentUser, audit, newTotpSecret, verifyTotp } from "../../../../lib/db.js";
export const dynamic = "force-dynamic";
// Two-step verification setup for the logged-in user.
export async function POST(req) {
  const ctx = currentUser(req);
  if (!ctx) return json({ error: "Login required." }, 401);
  const { db, tenant, user } = ctx;
  const data = await req.json().catch(() => ({}));
  if (data.action === "start") {
    const secret = newTotpSecret();
    db.prepare("UPDATE users SET totp_secret=?, totp_enabled=0 WHERE id=?")
      .run(secret, user.id);
    return json({ ok: true, secret,
      otpauth: `otpauth://totp/Eva:${encodeURIComponent(user.username)}` +
        `?secret=${secret}&issuer=Eva` });
  }
  if (data.action === "confirm") {
    const row = db.prepare("SELECT totp_secret FROM users WHERE id=?").get(user.id);
    if (!verifyTotp(row.totp_secret, data.code))
      return json({ error: "Wrong 6-digit code. Check your authenticator app time." }, 400);
    db.prepare("UPDATE users SET totp_enabled=1 WHERE id=?").run(user.id);
    audit(db, tenant.id, user.name, "Two-step verification enabled");
    return json({ ok: true, totp_enabled: 1 });
  }
  if (data.action === "disable") {
    const row = db.prepare("SELECT totp_secret FROM users WHERE id=?").get(user.id);
    if (!verifyTotp(row.totp_secret, data.code))
      return json({ error: "Enter a valid 6-digit code to disable two-step verification." }, 400);
    db.prepare("UPDATE users SET totp_secret=NULL, totp_enabled=0 WHERE id=?").run(user.id);
    audit(db, tenant.id, user.name, "Two-step verification disabled");
    return json({ ok: true, totp_enabled: 0 });
  }
  return json({ error: "unknown action" }, 400);
}
