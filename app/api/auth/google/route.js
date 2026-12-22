import { json } from "../../../../lib/db.js";
export const dynamic = "force-dynamic";
// Google sign-in, VVCE mail only. Needs GOOGLE_CLIENT_ID + GOOGLE_CLIENT_SECRET
// in .env.local, redirect URI: <origin>/api/auth/google/callback
export function GET(req) {
  const id = process.env.GOOGLE_CLIENT_ID;
  if (!id || !process.env.GOOGLE_CLIENT_SECRET)
    return json({ error: "Google sign-in is not configured yet. Admin must add " +
      "GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to .env.local." }, 503);
  const origin = new URL(req.url).origin;
  const params = new URLSearchParams({
    client_id: id,
    redirect_uri: `${origin}/api/auth/google/callback`,
    response_type: "code",
    scope: "openid email profile",
    hd: "vvce.ac.in",
    prompt: "select_account",
  });
  return Response.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params}`);
}
