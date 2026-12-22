import { json, bumpPolicy, guardrailsPayload } from "../../../../lib/db.js";
import { adminContext } from "../../../../lib/adminGuard.js";
export const dynamic = "force-dynamic";
export async function POST(req) {
  const ctx = await adminContext(req);
  if (ctx.error) return ctx.error;
  const { db, tenant, user, data } = ctx;
  const phrase = (data.block_phrase || "").trim().toLowerCase();
  const unphrase = (data.unblock_phrase || "").trim().toLowerCase();
  if (phrase) {
    db.prepare("INSERT OR IGNORE INTO blocked_phrases(tenant_id,phrase) VALUES(?,?)")
      .run(tenant.id, phrase);
    bumpPolicy(db, tenant.id, user.name, `Blocked phrase added: ${phrase}`);
  }
  if (unphrase) {
    db.prepare("DELETE FROM blocked_phrases WHERE tenant_id=? AND phrase=?").run(tenant.id, unphrase);
    bumpPolicy(db, tenant.id, user.name, `Blocked phrase removed: ${unphrase}`);
  }
  if ("sanitize" in data) {
    db.prepare("UPDATE policy SET sanitize=? WHERE tenant_id=?")
      .run(data.sanitize ? 1 : 0, tenant.id);
    bumpPolicy(db, tenant.id, user.name, `Sanitization ${data.sanitize ? "ON" : "OFF"}`);
  }
  return json({ ok: true, ...guardrailsPayload(db, tenant.id) });
}
