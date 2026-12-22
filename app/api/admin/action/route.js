import { json, audit } from "../../../../lib/db.js";
import { adminContext } from "../../../../lib/adminGuard.js";
export const dynamic = "force-dynamic";
export async function POST(req) {
  const ctx = await adminContext(req);
  if (ctx.error) return ctx.error;
  const { db, tenant, user, data } = ctx;
  if (!["approved", "rejected"].includes(data.decision))
    return json({ error: "decision must be approved or rejected" }, 400);
  const info = db.prepare(`UPDATE actions SET status=?,decided_by=? WHERE id=? AND tenant_id=?
    AND status='pending approval'`)
    .run(data.decision, user.name, Number(data.action_id), tenant.id);
  if (!info.changes) return json({ error: "no pending action with that id" }, 404);
  audit(db, tenant.id, user.name, `Action #${data.action_id} ${data.decision}`);
  return json({ ok: true });
}
