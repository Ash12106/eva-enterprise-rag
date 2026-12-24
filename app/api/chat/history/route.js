import { json, currentUser } from "../../../../lib/db.js";
export const dynamic = "force-dynamic";
export function GET(req) {
  const ctx = currentUser(req);
  if (!ctx) return json({ error: "Login required." }, 401);
  const rows = ctx.db.prepare(
    `SELECT question,outcome,citation,answer,policy_version,created_at FROM questions
     WHERE tenant_id=? AND asked_by=? ORDER BY id DESC LIMIT 20`)
    .all(ctx.tenant.id, ctx.user.name).reverse();
  const warnings = ctx.db.prepare(
    `SELECT id,message,created_by,created_at FROM user_warnings
     WHERE tenant_id=? AND user_id=? AND acknowledged_at IS NULL ORDER BY id`)
    .all(ctx.tenant.id, ctx.user.id);
  return json({ history: rows, warnings });
}
