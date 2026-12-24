import { json, audit, now } from "../../../../lib/db.js";
import { adminContext } from "../../../../lib/adminGuard.js";
import { draftFromDocs } from "../../../../lib/eva.js";
export const dynamic = "force-dynamic";

// Eva writes it, the admin approves it. Nothing reaches users before
// approval: an approved FAQ/announcement becomes a document Eva can cite,
// an approved exam question stays in the admin-only bank with its answer key.
const KINDS = ["exam_question", "announcement", "faq"];

export async function POST(req) {
  const ctx = await adminContext(req);
  if (ctx.error) return ctx.error;
  const { db, tenant, user, data } = ctx;

  if (data.action === "create") {
    const kind = KINDS.includes(data.kind) ? data.kind : "faq";
    const topic = String(data.topic || "").trim().slice(0, 200);
    if (!topic) return json({ error: "topic is required" }, 400);
    const draft = draftFromDocs(db, tenant, kind, topic);
    if (!draft)
      return json({ error: "No uploaded document covers that topic, so Eva will not draft it. Upload a source first." }, 422);
    const info = db.prepare(`INSERT INTO ai_drafts
      (tenant_id,kind,title,prompt,body,citation,created_by,created_at)
      VALUES(?,?,?,?,?,?,?,?)`)
      .run(tenant.id, kind, draft.title, topic, draft.body, draft.citation,
        user.name, now());
    audit(db, tenant.id, user.name, `Eva drafted ${kind} "${draft.title}" for approval`);
    return json({ ok: true, id: Number(info.lastInsertRowid), ...draft, kind });
  }

  const id = Number(data.id);
  const draft = db.prepare(
    "SELECT * FROM ai_drafts WHERE id=? AND tenant_id=?").get(id, tenant.id);
  if (!draft) return json({ error: "no draft with that id" }, 404);
  if (draft.status !== "pending approval")
    return json({ error: `draft already ${draft.status}` }, 409);

  if (data.action === "edit") {
    const body = String(data.body || "").trim().slice(0, 8000);
    const title = String(data.title || draft.title).trim().slice(0, 200);
    if (!body) return json({ error: "body cannot be empty" }, 400);
    db.prepare("UPDATE ai_drafts SET body=?, title=? WHERE id=?")
      .run(body, title, id);
    audit(db, tenant.id, user.name, `Edited Eva draft #${id} "${title}"`);
    return json({ ok: true });
  }

  if (data.action === "approve" || data.action === "reject") {
    const status = data.action === "approve" ? "approved" : "rejected";
    db.prepare(`UPDATE ai_drafts SET status=?, decided_by=?, decided_at=?
      WHERE id=? AND status='pending approval'`)
      .run(status, user.name, now(), id);
    let published = false;
    if (status === "approved" && draft.kind !== "exam_question") {
      db.prepare(`INSERT INTO documents(tenant_id,title,text,uploaded_by,created_at)
        VALUES(?,?,?,?,?)`)
        .run(tenant.id, draft.title, draft.body, user.name, now());
      published = true;
    }
    audit(db, tenant.id, user.name,
      `Eva draft #${id} "${draft.title}" ${status}${published ? " and published as a document" : ""}`);
    return json({ ok: true, status, published });
  }

  return json({ error: "action must be create, edit, approve or reject" }, 400);
}
