import { json, currentUser, audit, hashPassword, verifyPassword, publicUser } from "../../../lib/db.js";
export const dynamic = "force-dynamic";
// Each logged-in user edits only their own profile. Role stays admin-controlled.
export async function POST(req) {
  const ctx = currentUser(req);
  if (!ctx) return json({ error: "Login required." }, 401);
  const { db, tenant, user } = ctx;
  const data = await req.json();
  const name = (data.name || "").trim();
  if (!name) return json({ error: "Name is required." }, 400);
  if (data.new_password) {
    const row = db.prepare("SELECT password_hash FROM users WHERE id=?").get(user.id);
    if (!verifyPassword(data.current_password || "", row.password_hash))
      return json({ error: "Current password is wrong." }, 403);
    if (data.new_password.length < 8)
      return json({ error: "New password must be at least 8 characters." }, 400);
    db.prepare("UPDATE users SET password_hash=? WHERE id=?")
      .run(hashPassword(data.new_password), user.id);
    audit(db, tenant.id, name, "Password changed");
  }
  db.prepare("UPDATE users SET name=?,title=?,department=?,email=?,bio=? WHERE id=?")
    .run(name, (data.title || "").trim(), (data.department || "").trim(),
      (data.email || "").trim(), (data.bio || "").trim(), user.id);
  audit(db, tenant.id, name, `Profile updated (${user.role})`);
  return json({ ok: true, user: publicUser(
    db.prepare("SELECT * FROM users WHERE id=?").get(user.id)) });
}
