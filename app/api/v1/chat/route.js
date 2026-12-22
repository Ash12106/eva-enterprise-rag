import { json, apiTokenContext } from "../../../../lib/db.js";
import { ask } from "../../../../lib/eva.js";
export const dynamic = "force-dynamic";
// Private service endpoint: Bearer token scoped to one tenant.
// Guardrail gate + tenant isolation apply exactly as browser chat.
export async function POST(req) {
  const ctx = apiTokenContext(req);
  if (!ctx) return json({ error: "Invalid or revoked API token." }, 401);
  if (ctx.token.scope !== "chat")
    return json({ error: "Token scope does not allow chat." }, 403);
  const data = await req.json().catch(() => ({}));
  const question = (data.question || "").trim();
  if (!question) return json({ error: "empty question" }, 400);
  const budget = ctx.token.budget ?? 1000, used = ctx.token.used ?? 0;
  if (used >= budget)
    return json({ error: "Token budget exhausted. Admin raises budget in dashboard.",
      gateway: { budget, used } }, 429);
  const recent = ctx.db.prepare(
    `SELECT COUNT(*) c FROM questions WHERE tenant_id=? AND asked_by=?
     AND created_at >= datetime('now','-1 minute')`)
    .get(ctx.tenant.id, `service:${ctx.token.name}`).c;
  if (recent >= (ctx.token.rate_per_min ?? 30))
    return json({ error: "Rate limit hit. Retry in a minute.",
      gateway: { rate_per_min: ctx.token.rate_per_min ?? 30 } }, 429);
  ctx.db.prepare("UPDATE api_tokens SET used=used+1 WHERE id=?").run(ctx.token.id);
  const serviceUser = { name: `service:${ctx.token.name}`, role: "member" };
  const result = ask(ctx.db, ctx.tenant, serviceUser, question);
  return json({ ...result, gateway: { budget, used: used + 1,
    remaining: budget - used - 1, route: "eva-gateway", failover: "retrieval-only fallback" } });
}
