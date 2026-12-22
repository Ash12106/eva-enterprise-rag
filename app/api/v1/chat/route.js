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
  const serviceUser = { name: `service:${ctx.token.name}`, role: "member" };
  return json(ask(ctx.db, ctx.tenant, serviceUser, question));
}
