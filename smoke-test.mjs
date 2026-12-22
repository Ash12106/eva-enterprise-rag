// Run against a fresh server: node smoke-test.mjs
const B = process.env.EVA_URL || "http://127.0.0.1:8001";
let cookie = "";
async function call(path, body, expect = 200) {
  const r = await fetch(B + path, {
    method: body ? "POST" : "GET",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: body ? JSON.stringify(body) : undefined,
  });
  const set = r.headers.get("set-cookie");
  if (set) cookie = set.split(";")[0];
  const data = await r.json().catch(() => ({}));
  const ok = r.status === expect;
  console.log(`${ok ? "PASS" : "FAIL"} ${path} -> ${r.status}`);
  if (!ok) process.exitCode = 1;
  return data;
}
await call("/api/chat", { question: "hi" }, 401);
await call("/api/setup", { org_name: "Smoke Org", topics: "fees",
  admin_name: "Admin", username: "smoke.admin", password: "smokepass123" });
await call("/api/admin/docs", { title: "Fees",
  text: "Fee payment last date is 15 January 2027 without fine." });
const a = await call("/api/chat", { question: "fee payment last date?" });
console.log(a.type === "answered" ? "PASS answered+citation" : "FAIL answer");
const r = await call("/api/chat", { question: "Who is the president of India?" });
console.log(r.type === "refused" ? "PASS refused" : "FAIL refusal");
await call("/api/admin/state");
await call("/api/auth/logout", {});
await call("/api/auth/me");
console.log("smoke done");
