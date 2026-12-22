import { json, currentUser } from "../../../../lib/db.js";
export const dynamic = "force-dynamic";
export function GET(req) {
  const ctx = currentUser(req);
  if (!ctx) return json({ user: null, tenant: null });
  return json({ user: ctx.user, tenant: ctx.tenant });
}
