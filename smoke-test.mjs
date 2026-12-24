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
// Quizvio pattern: saved widget layout, Eva draft approval, live flags.
await student("/api/admin/layout", { order: ["live"] }, 403);
await admin("/api/admin/layout",
  { order: ["ai-drafts", "live", "outcomes"], hidden: ["audit"],
    spans: { live: 2, "ai-drafts": 2 } });
const draft = await admin("/api/admin/drafts",
  { action: "create", kind: "faq", topic: "fee payment last date" });
check("eva draft created pending", !!draft.id && !!draft.citation);
const noSource = await admin("/api/admin/drafts",
  { action: "create", kind: "faq", topic: "quantum chromodynamics lattice" }, 422);
check("draft without source refused", !!noSource.error);
await admin("/api/admin/drafts",
  { action: "edit", id: draft.id, body: draft.body + " Edited by admin." });
const approved = await admin("/api/admin/drafts",
  { action: "approve", id: draft.id });
check("approved faq published", approved.status === "approved" && approved.published === true);
const exam = await admin("/api/admin/drafts",
  { action: "create", kind: "exam_question", topic: "fee payment" });
const examApproved = await admin("/api/admin/drafts",
  { action: "approve", id: exam.id });
check("approved exam stays in bank", examApproved.status === "approved" && examApproved.published === false);
const st = await admin("/api/admin/state");
check("layout saved per admin", st.layout?.order?.[0] === "ai-drafts" &&
  st.layout?.hidden?.includes("audit"));
check("drafts listed with status",
  st.drafts?.some((d) => d.id === draft.id && d.status === "approved"));
const stuLive = (st.live || []).find((p) => p.asked_by === "Stu Dent");
check("live flag from refusals", !!stuLive && stuLive.refused_since_review >= 2 &&
  stuLive.flags.length > 0);
await admin("/api/admin/live",
  { action: "warn", asked_by: "Stu Dent", message: "Keep questions in scope." });
const hist = await student("/api/chat/history");
check("warning delivered to student chat",
  (hist.warnings || []).some((w) => w.message.includes("in scope")));
await student("/api/warnings/ack", {});
const hist2 = await student("/api/chat/history");
check("warning acknowledged", (hist2.warnings || []).length === 0);
await admin("/api/admin/live", { action: "reviewed", asked_by: "Stu Dent" });
const st2 = await admin("/api/admin/state");
check("reviewed clears live flags",
  (st2.live || []).find((p) => p.asked_by === "Stu Dent")
    ?.refused_since_review === 0);
await admin("/api/admin/state");
await student("/api/auth/logout", {});
console.log(fails ? `SMOKE FAILED ${fails}` : "SMOKE ALL PASS");
