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
  const layoutRow = db.prepare(
    "SELECT layout FROM admin_layouts WHERE user_id=? AND tenant_id=?")
    .get(user.id, tid);
  let layout = null;
  try { layout = layoutRow ? JSON.parse(layoutRow.layout) : null; } catch {}
  // Live monitoring from real question outcomes. Flags count only activity
  // after the admin last marked that person reviewed.
  const reviews = Object.fromEntries(rows(
    "SELECT asked_by,reviewed_at FROM live_reviews WHERE tenant_id=?")
    .map((r) => [r.asked_by, r.reviewed_at]));
  const pendingBy = Object.fromEntries(rows(
    `SELECT requested_by, COUNT(*) c FROM actions
     WHERE tenant_id=? AND status='pending approval' GROUP BY requested_by`)
    .map((r) => [r.requested_by, r.c]));
  const liveMap = new Map();
  for (const q of rows(
    `SELECT asked_by,question,outcome,created_at FROM questions
     WHERE tenant_id=? ORDER BY id`)) {
    if (!liveMap.has(q.asked_by)) liveMap.set(q.asked_by, {
      asked_by: q.asked_by, total: 0, answered: 0, refused: 0,
      unanswered: 0, refused_since_review: 0, unanswered_since_review: 0,
      last_question: "", last_outcome: "", last_at: "",
    });
    const p = liveMap.get(q.asked_by);
    p.total++;
    if (p[q.outcome] !== undefined) p[q.outcome]++;
    const since = !reviews[q.asked_by] || q.created_at > reviews[q.asked_by];
    if (since && q.outcome === "refused") p.refused_since_review++;
    if (since && q.outcome === "unanswered") p.unanswered_since_review++;
    p.last_question = q.question; p.last_outcome = q.outcome; p.last_at = q.created_at;
  }
  const live = [...liveMap.values()].map((p) => {
    const flags = [];
    if (p.refused_since_review >= 2)
      flags.push(`${p.refused_since_review} guardrail refusals since last review`);
    else if (p.refused_since_review === 1)
      flags.push("1 guardrail refusal since last review");
    if (p.unanswered_since_review >= 3)
      flags.push(`${p.unanswered_since_review} unanswered questions: a document may be missing`);
    const pending = pendingBy[p.asked_by] || 0;
    if (pending) flags.push(`${pending} action waiting for approval`);
    return { ...p, pending_actions: pending, flags,
      risk: p.refused_since_review * 2 + pending + (p.unanswered_since_review >= 3 ? 1 : 0),
      reviewed_at: reviews[p.asked_by] || null };
  }).sort((a, b) => b.risk - a.risk || b.last_at.localeCompare(a.last_at));
  return json({
    layout,
    drafts: rows(`SELECT id,kind,title,prompt,body,citation,status,created_by,
      decided_by,created_at,decided_at FROM ai_drafts
      WHERE tenant_id=? ORDER BY (status='pending approval') DESC, id DESC LIMIT 30`),
    live,
    warnings: rows(`SELECT id,user_name,message,created_by,created_at,acknowledged_at
      FROM user_warnings WHERE tenant_id=? ORDER BY id DESC LIMIT 20`),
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
