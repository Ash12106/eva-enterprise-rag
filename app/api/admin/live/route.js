import { json, audit, now } from "../../../../lib/db.js";
import { adminContext } from "../../../../lib/adminGuard.js";
export const dynamic = "force-dynamic";

// Live monitoring: Eva points things out, the admin decides. A warning is
// delivered to that person's chat; "reviewed" clears their flags until new
// activity arrives. Eva has no camera, so flags come only from real
// question outcomes in the database, never invented behaviour.
export async function POST(req) {
  const ctx = await adminContext(req);
  if (ctx.error) return ctx.error;
  const { db, tenant, user, data } = ctx;
  const askedBy = String(data.asked_by || "").trim();
  if (!askedBy) return json({ error: "asked_by is required" }, 400);

  if (data.action === "warn") {
    const target = db.prepare(
      "SELECT id,name FROM users WHERE tenant_id=? AND name=?")
      .get(tenant.id, askedBy);
    if (!target)
      return json({ error: "That person has no account in this workspace, so a warning cannot be delivered." }, 404);
    const message = String(data.message || "").trim().slice(0, 500) ||
      "Please keep your Eva questions inside this workspace's scope.";
    const info = db.prepare(`INSERT INTO user_warnings
      (tenant_id,user_id,user_name,message,created_by,created_at)
      VALUES(?,?,?,?,?,?)`)
      .run(tenant.id, target.id, target.name, message, user.name, now());
    audit(db, tenant.id, user.name, `Warning sent to ${target.name}`);
    return json({ ok: true, id: Number(info.lastInsertRowid) });
  }

  if (data.action === "reviewed") {
    db.prepare(`INSERT INTO live_reviews(tenant_id,asked_by,reviewed_at,reviewed_by)
      VALUES(?,?,?,?) ON CONFLICT(tenant_id,asked_by) DO UPDATE SET
      reviewed_at=excluded.reviewed_at, reviewed_by=excluded.reviewed_by`)
      .run(tenant.id, askedBy, now(), user.name);
    audit(db, tenant.id, user.name, `Live flags for ${askedBy} marked reviewed`);
    return json({ ok: true });
  }

  return json({ error: "action must be warn or reviewed" }, 400);
}
