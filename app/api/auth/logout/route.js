import { getDb, currentUser } from "../../../../lib/db.js";
export const dynamic = "force-dynamic";
export async function POST(req) {
  const ctx = currentUser(req);
  if (ctx) getDb().prepare("DELETE FROM sessions WHERE token=?").run(ctx.token);
  return Response.json({ ok: true }, { headers: {
    "Set-Cookie": "eva_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0" } });
}
