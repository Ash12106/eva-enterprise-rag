import { json, now, audit } from "../../../../lib/db.js";
import { adminContext } from "../../../../lib/adminGuard.js";
export const dynamic = "force-dynamic";
export async function POST(req) {
  const ctx = await adminContext(req);
  if (ctx.error) return ctx.error;
  const { db, tenant, user, data } = ctx;
  const title = (data.title || "").trim();
  const text = (data.text || "").trim();
  if (!title || !text) return json({ error: "Title and document text required." }, 400);
  db.prepare("INSERT INTO documents(tenant_id,title,text,uploaded_by,created_at) VALUES(?,?,?,?,?)")
    .run(tenant.id, title, text, user.name, now());
  audit(db, tenant.id, user.name, `Uploaded document: ${title}`);
  return json({ ok: true, title });
}
