import { json, currentUser, now } from "../../../../lib/db.js";
export const dynamic = "force-dynamic";
export async function POST(req) {
  const ctx = currentUser(req);
  if (!ctx) return json({ error: "Login required." }, 401);
  ctx.db.prepare(`UPDATE user_warnings SET acknowledged_at=?
    WHERE tenant_id=? AND user_id=? AND acknowledged_at IS NULL`)
    .run(now(), ctx.tenant.id, ctx.user.id);
  return json({ ok: true });
}
