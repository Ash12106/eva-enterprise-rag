import { json, currentUser, ADMIN_READ, now } from "../../../../lib/db.js";
export const dynamic = "force-dynamic";

// Each admin builds their own view. Layout is per user, stored server-side,
// so it follows the admin across laptops. Members never reach this route.
export const WIDGET_IDS = [
  "live", "ai-drafts", "outcomes", "readiness", "upload", "documents",
  "people", "records", "security", "organisations", "guardrails",
  "policy", "approvals", "refused", "unanswered", "audit",
];

export async function POST(req) {
  const ctx = currentUser(req);
  if (!ctx) return json({ error: "Login required." }, 401);
  const { db, tenant, user } = ctx;
  if (!ADMIN_READ.has(user.role))
    return json({ error: "Members get chat only. The dashboard is held by owner, admin and auditor roles." }, 403);
  const data = await req.json().catch(() => ({}));
  const cleanIds = (list) => [...new Set((Array.isArray(list) ? list : [])
    .filter((id) => WIDGET_IDS.includes(id)))];
  const order = cleanIds(data.order);
  const hidden = cleanIds(data.hidden);
  const spans = {};
  for (const [id, span] of Object.entries(data.spans || {})) {
    if (WIDGET_IDS.includes(id) && [1, 2].includes(Number(span)))
      spans[id] = Number(span);
  }
  if (!order.length) return json({ error: "order must list known widget ids" }, 400);
  const layout = JSON.stringify({ order, hidden, spans });
  db.prepare(`INSERT INTO admin_layouts(user_id,tenant_id,layout,updated_at)
    VALUES(?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET
    tenant_id=excluded.tenant_id, layout=excluded.layout,
    updated_at=excluded.updated_at`)
    .run(user.id, tenant.id, layout, now());
  return json({ ok: true, layout: { order, hidden, spans } });
}
