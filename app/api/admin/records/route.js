import { json, now, audit } from "../../../../lib/db.js";
import { adminContext } from "../../../../lib/adminGuard.js";
export const dynamic = "force-dynamic";
// Admin sets a personal record for one user. Only that user can read it in chat.
export async function POST(req) {
  const ctx = await adminContext(req);
  if (ctx.error) return ctx.error;
  const { db, tenant, user, data } = ctx;
  const target = db.prepare("SELECT id,name FROM users WHERE id=? AND tenant_id=?")
    .get(Number(data.user_id), tenant.id);
  if (!target) return json({ error: "User not found in this organisation." }, 404);
  const kind = ["fee", "result", "attendance"].includes(data.kind) ? data.kind : null;
  const label = (data.label || "").trim();
  const value = (data.value || "").trim();
  if (!kind || !label || !value)
    return json({ error: "Kind, label and value are required." }, 400);
  db.prepare(`INSERT INTO personal_records(tenant_id,user_id,kind,label,value,updated_by,updated_at)
    VALUES(?,?,?,?,?,?,?)
    ON CONFLICT(user_id,kind,label) DO UPDATE SET value=excluded.value,
      updated_by=excluded.updated_by, updated_at=excluded.updated_at`)
    .run(tenant.id, target.id, kind, label, value, user.name, now());
  audit(db, tenant.id, user.name, `Set ${kind} record for ${target.name}: ${label}`);
  return json({ ok: true });
}
