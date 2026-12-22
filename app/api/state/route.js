import { getDb, json } from "../../../lib/db.js";
export const dynamic = "force-dynamic";
export function GET() {
  const db = getDb();
  return json({ tenants: db.prepare("SELECT id,name,topics FROM tenants ORDER BY id").all() });
}
