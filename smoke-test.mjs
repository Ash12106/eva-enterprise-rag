// Pre-push gate: run against a fresh empty server. node smoke-test.mjs
// Every check must PASS before code goes to GitHub/Render.
const B = process.env.EVA_URL || "http://127.0.0.1:8001";
let fails = 0;
function check(name, ok) {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
  if (!ok) { fails++; process.exitCode = 1; }
}
function client() {
  let cookie = "";
  return async (path, body, expect = 200, headers = {}) => {
    const r = await fetch(B + path, {
      method: body ? "POST" : "GET",
      headers: { "Content-Type": "application/json", Cookie: cookie, ...headers },
      body: body ? JSON.stringify(body) : undefined,
    });
    const set = r.headers.get("set-cookie");
    if (set) cookie = set.split(";")[0];
    const data = await r.json().catch(() => ({}));
    check(`${path} -> ${r.status}`, r.status === expect);
    return data;
  };
}
const admin = client(), student = client(), anon = client();
await anon("/api/chat", { question: "hi" }, 401);
await admin("/api/setup", { org_name: "Smoke Org", topics: "fees, exams",
  admin_name: "Admin", username: "smoke.admin", password: "smokepass123" });
await admin("/api/admin/users", { name: "Stu Dent", role: "member",
  username: "student", password: "studentpass123" });
await admin("/api/admin/docs", { title: "Fee Circular",
  text: "The last date for fee payment without fine is 15 January 2027." });
const login = await student("/api/auth/login",
  { username: "student", password: "studentpass123" });
check("student login role member", login.user?.role === "member");
await student("/api/admin/state", null, 403);
const a = await student("/api/chat",
  { question: "When is the last date for fee payment without fine?" });
check("general fee answered + cited", a.type === "answered" && !!a.citation);
check("agent trace present", Array.isArray(a.trace) && a.trace.length >= 2);
const r = await student("/api/chat", { question: "Who is the president of India?" });
check("out of scope refused", r.type === "refused");
const leak = await student("/api/chat", { question: "What is his fee pending?" });
check("personal leak refused", leak.type === "refused");
const act = await student("/api/chat", { question: "Please raise a ticket for repair" });
check("action needs human approval", act.type === "action_proposed");
const tok = await admin("/api/admin/tokens", { name: "smoke", scope: "chat" });
check("gateway token issued", String(tok.token || "").startsWith("eva_"));
const g = await anon("/api/v1/chat",
  { question: "When is the last date for fee payment without fine?" }, 200,
  { Authorization: "Bearer " + tok.token });
check("gateway answered + budget", g.type === "answered" && g.gateway?.remaining === 999);
await anon("/api/v1/chat", { question: "hi" }, 401,
  { Authorization: "Bearer eva_bad" });
await admin("/api/admin/state");
await student("/api/auth/logout", {});
console.log(fails ? `SMOKE FAILED ${fails}` : "SMOKE ALL PASS");
