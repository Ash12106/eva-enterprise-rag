import { json, currentUser } from "../../../lib/db.js";
import { ask } from "../../../lib/eva.js";
export const dynamic = "force-dynamic";
export async function POST(req) {
  const ctx = currentUser(req);
  if (!ctx) return json({ error: "Login required." }, 401);
  const data = await req.json();
  const question = (data.question || "").trim();
  if (!question) return json({ error: "empty question" }, 400);
  return json(ask(ctx.db, ctx.tenant, ctx.user, question));
}
