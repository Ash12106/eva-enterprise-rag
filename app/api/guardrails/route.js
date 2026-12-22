import { getDb, json, guardrailsPayload } from "../../../lib/db.js";
export const dynamic = "force-dynamic";
export function GET(req) {
  const tid = Number(new URL(req.url).searchParams.get("tenant_id") || 0);
  const db = getDb();
  if (!db.prepare("SELECT id FROM tenants WHERE id=?").get(tid))
    return json({ error: "unknown organisation" }, 404);
  return json(guardrailsPayload(db, tid));
}
