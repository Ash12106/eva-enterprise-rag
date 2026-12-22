import { json, audit } from "../../../../../lib/db.js";
import { adminContext } from "../../../../../lib/adminGuard.js";
export const dynamic = "force-dynamic";
export async function POST(req) {
  const ctx = await adminContext(req);
  if (ctx.error) return ctx.error;
  const { db, tenant, user, data } = ctx;
  const doc = db.prepare("SELECT title FROM documents WHERE id=? AND tenant_id=?")
    .get(Number(data.id), tenant.id);
  if (!doc) return json({ error: "document not found" }, 404);
  db.prepare("DELETE FROM documents WHERE id=?").run(Number(data.id));
  audit(db, tenant.id, user.name, `Deleted document: ${doc.title}`);
  return json({ ok: true });
}
