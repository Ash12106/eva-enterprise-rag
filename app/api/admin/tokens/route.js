import { json, audit, createApiToken } from "../../../../lib/db.js";
import { adminContext } from "../../../../lib/adminGuard.js";
export const dynamic = "force-dynamic";
// Zero-trust service tokens: shown once, stored as SHA-256 hash only.
export async function POST(req) {
  const ctx = await adminContext(req);
  if (ctx.error) return ctx.error;
  const { db, tenant, user, data } = ctx;
  if (data.action === "revoke") {
    db.prepare("UPDATE api_tokens SET revoked_at=datetime('now') WHERE id=? AND tenant_id=?")
      .run(Number(data.id), tenant.id);
    audit(db, tenant.id, user.name, `Revoked API token #${data.id}`);
    return json({ ok: true });
  }
  const name = (data.name || "").trim();
  if (!name) return json({ error: "Token name required, e.g. Open Ultron laptop." }, 400);
  const scope = ["chat", "guardrails:read"].includes(data.scope) ? data.scope : "chat";
  const raw = createApiToken(db, tenant.id, name, scope, user.name);
  audit(db, tenant.id, user.name, `Created API token: ${name} (${scope})`);
  return json({ ok: true, token: raw, scope,
    note: "Copy now. Eva stores only its hash and cannot show it again." });
}
