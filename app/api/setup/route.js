import { getDb, now, audit, hashPassword, createSession, sessionCookie, publicUser } from "../../../lib/db.js";
export const dynamic = "force-dynamic";
export async function POST(req) {
  const data = await req.json();
  const name = (data.org_name || "").trim();
  const topics = (data.topics || "").trim();
  const adminName = (data.admin_name || "").trim();
  const username = (data.username || "").trim().toLowerCase();
  const password = data.password || "";
  if (!name || !adminName) return Response.json(
    { error: "Organisation name and admin name are required." }, { status: 400 });
  if (!/^[a-z0-9._-]{3,30}$/.test(username)) return Response.json(
    { error: "Username: 3-30 chars, letters, numbers, dot, dash, underscore." }, { status: 400 });
  if (password.length < 8) return Response.json(
    { error: "Password must be at least 8 characters." }, { status: 400 });
  const db = getDb();
  if (db.prepare("SELECT id FROM users WHERE username=?").get(username))
    return Response.json({ error: "That username is taken. Pick another." }, { status: 409 });
  const tid = db.prepare("INSERT INTO tenants(name,topics,created_at) VALUES(?,?,?)")
    .run(name, topics, now()).lastInsertRowid;
  db.prepare("INSERT INTO policy(tenant_id,updated_at,updated_by) VALUES(?,?,?)")
    .run(tid, now(), adminName);
  const uid = db.prepare(`INSERT INTO users(tenant_id,name,role,title,department,email,
    username,password_hash,created_at) VALUES(?,?,?,?,?,?,?,?,?)`)
    .run(tid, adminName, "admin", (data.admin_title || "").trim(),
      (data.admin_department || "").trim(), (data.admin_email || "").trim(),
      username, hashPassword(password), now()).lastInsertRowid;
  audit(db, tid, adminName, `Organisation created: ${name}`);
  const token = createSession(db, uid);
  const user = db.prepare("SELECT * FROM users WHERE id=?").get(uid);
  const tenant = db.prepare("SELECT * FROM tenants WHERE id=?").get(tid);
  return Response.json({ ok: true, user: publicUser(user), tenant },
    { headers: { "Set-Cookie": sessionCookie(token) } });
}
