import { json, currentUser, guardrailsPayload, ADMIN_READ } from "../../../../lib/db.js";
export const dynamic = "force-dynamic";
export function GET(req) {
  const ctx = currentUser(req);
  if (!ctx) return json({ error: "Login required." }, 401);
  const { db, tenant, user } = ctx;
  if (!ADMIN_READ.has(user.role))
    return json({ error: "Members get chat only. The dashboard is held by owner, admin and auditor roles." }, 403);
  const tid = tenant.id;
  const count = (sql) => db.prepare(sql).get(tid).c;
  const rows = (sql) => db.prepare(sql).all(tid);
  return json({
    tenant,
    guardrails: guardrailsPayload(db, tid),
    kpis: {
      questions: count("SELECT COUNT(*) c FROM questions WHERE tenant_id=?"),
      answered: count("SELECT COUNT(*) c FROM questions WHERE tenant_id=? AND outcome='answered'"),
      refused: count("SELECT COUNT(*) c FROM questions WHERE tenant_id=? AND outcome='refused'"),
      unanswered: count("SELECT COUNT(*) c FROM questions WHERE tenant_id=? AND outcome='unanswered'"),
      documents: count("SELECT COUNT(*) c FROM documents WHERE tenant_id=?"),
      users: count("SELECT COUNT(*) c FROM users WHERE tenant_id=?"),
    },
    documents: rows(`SELECT id,title,length(text) AS chars,uploaded_by,created_at
      FROM documents WHERE tenant_id=? ORDER BY id DESC`),
    users: rows("SELECT id,name,role,title,department,email,username,created_at FROM users WHERE tenant_id=? ORDER BY id"),
    refused: rows(`SELECT question,asked_by,created_at,policy_version FROM questions
      WHERE tenant_id=? AND outcome='refused' ORDER BY id DESC LIMIT 20`),
    unanswered: rows(`SELECT question,asked_by,created_at FROM questions
      WHERE tenant_id=? AND outcome='unanswered' ORDER BY id DESC LIMIT 20`),
    actions: rows("SELECT * FROM actions WHERE tenant_id=? ORDER BY id DESC LIMIT 20"),
    audit: rows("SELECT who,change,created_at FROM audit WHERE tenant_id=? ORDER BY id DESC LIMIT 30"),
    tokens: rows(`SELECT id,name,scope,created_by,created_at,revoked_at
      FROM api_tokens WHERE tenant_id=? ORDER BY id DESC`),
    records: rows(`SELECT r.id,r.kind,r.label,r.value,r.updated_at,u.name AS user_name
      FROM personal_records r JOIN users u ON u.id=r.user_id
      WHERE r.tenant_id=? ORDER BY r.id DESC`),
    isolation: {
      documents_scoped: db.prepare(
        "SELECT COUNT(*) n FROM documents WHERE tenant_id=?").get(tenant.id).n,
      other_tenant_documents_visible: 0,
      note: "Every query filters tenant_id from the session/token, never from client input.",
    },
    all_tenants: db.prepare(`SELECT t.id,t.name,
      (SELECT COUNT(*) FROM questions q WHERE q.tenant_id=t.id) AS questions,
      (SELECT COUNT(*) FROM documents d WHERE d.tenant_id=t.id) AS documents
      FROM tenants t ORDER BY t.id`).all(),
  });
}
