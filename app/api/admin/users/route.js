import { json, now, audit, ROLES, hashPassword } from "../../../../lib/db.js";
import { adminContext } from "../../../../lib/adminGuard.js";
export const dynamic = "force-dynamic";
export async function POST(req) {
  const ctx = await adminContext(req);
  if (ctx.error) return ctx.error;
  const { db, tenant, user, data } = ctx;
  const name = (data.name || "").trim();
  if (!name || !ROLES.includes(data.role))
    return json({ error: "Name and a valid role required." }, 400);
  const username = (data.username || "").trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,30}$/.test(username))
    return json({ error: "Username: 3-30 chars, letters, numbers, dot, dash, underscore." }, 400);
  if (!data.password || data.password.length < 8)
    return json({ error: "Temporary password must be at least 8 characters." }, 400);
  if (db.prepare("SELECT id FROM users WHERE username=?").get(username))
    return json({ error: "That username is taken." }, 409);
  db.prepare(`INSERT INTO users(tenant_id,name,role,title,department,email,username,
    password_hash,created_at) VALUES(?,?,?,?,?,?,?,?,?)`)
    .run(tenant.id, name, data.role, (data.title || "").trim(),
      (data.department || "").trim(), (data.email || "").trim(),
      username, hashPassword(data.password), now());
  audit(db, tenant.id, user.name, `Added user ${name} as ${data.role}`);
  return json({ ok: true });
}
