# Eva — Next.js build
React components + Next.js App Router + real SQLite database (node:sqlite, zero native deps).

Run:
  npm install
  npm run build
  npm start          # http://localhost:8001, LAN exposed
Dev: npm run dev

Friend laptop / Open Ultron Pilot: same hotspot, open http://<Ash-Mac-IP>:8001.
Pilot clicks the UI by voice; Eva server stays on Ash's Mac.

Starts EMPTY. Create organisation + admin profile -> admin uploads real
documents live -> members ask, Eva answers only from uploaded documents
with citations. Every user has a profile (name, title, department, email,
bio); role is admin-controlled. SQLite `eva.db` persists everything;
delete it to reset. Guardrails/access/sanitization sync: admin change
bumps policy version, all laptops poll every 3 seconds.
Stop server after demo (LAN exposed while running).

Auth: username + password per user, scrypt-hashed, HttpOnly session cookie
(7 days). Create workspace sets admin login and logs in. Admin adds people
with username + temporary password; each user changes password in My
profile. No login = no chat, no dashboard (401). Member login = chat only
(admin API returns 403).

## Deploy on Render
Blueprint included (render.yaml). Free tier note: SQLite file lives on the
instance disk and resets on redeploy/restart, so demo data is temporary.
For permanent data, move to Postgres.
