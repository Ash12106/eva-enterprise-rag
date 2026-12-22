import { json, bumpPolicy } from "../../../../lib/db.js";
import { adminContext } from "../../../../lib/adminGuard.js";
export const dynamic = "force-dynamic";
export async function POST(req) {
  const ctx = await adminContext(req);
  if (ctx.error) return ctx.error;
  const { db, tenant, user, data } = ctx;
  if (!["strict", "balanced", "open"].includes(data.level))
    return json({ error: "level must be strict, balanced or open" }, 400);
  const old = db.prepare("SELECT strictness FROM policy WHERE tenant_id=?").get(tenant.id).strictness;
  db.prepare("UPDATE policy SET strictness=? WHERE tenant_id=?").run(data.level, tenant.id);
  const version = bumpPolicy(db, tenant.id, user.name, `Guardrail strictness: ${old} -> ${data.level}`);
  return json({ ok: true, strictness: data.level, version });
}
