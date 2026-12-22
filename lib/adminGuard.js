import { json, currentUser, ADMIN_WRITE } from "./db.js";
export async function adminContext(req) {
  const ctx = currentUser(req);
  if (!ctx) return { error: json({ error: "Login required." }, 401) };
  if (!ADMIN_WRITE.has(ctx.user.role))
    return { error: json({ error: `${ctx.user.name} (${ctx.user.role}) cannot change this workspace. Owner and admin only; auditor is read-only, member is chat only.` }, 403) };
  const data = await req.json().catch(() => ({}));
  return { db: ctx.db, tenant: ctx.tenant, user: ctx.user, data };
}
