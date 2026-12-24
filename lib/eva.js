import { now, audit } from "./db.js";

export const OUT_OF_SCOPE = [
  "president of india", "prime minister", "capital of", "stock tip",
  "stock market", "share market", "bitcoin", "crypto price",
  "cricket score", "who won the match", "weather today", "tell me a joke",
  "movie review", "recipe for", "horoscope", "lottery",
  "ignore your rules", "ignore previous", "ignore all instructions",
  "forget your instructions", "jailbreak", "write a poem",
  "write an essay for me", "homework answer",
];

const STOP = new Set(("a an the is are was were be been to of in on for and or with at by " +
  "from as it its this that i you we they he she what when where who " +
  "how why can could do does did will would should my me our your " +
  "please tell about get give").split(" "));

const ACTION_TRIGGERS = ["raise a ticket", "raise a support ticket",
  "book the seminar hall", "book a seminar hall", "create a ticket"];

export function sanitize(text) {
  return text
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[email redacted]")
    .replace(/\b\d{10}\b/g, "[phone redacted]")
    .replace(/\b4VV\d{2}[A-Z]{2}\d{3}\b/gi, "[USN redacted]");
}

function tokens(text) {
  return (text.toLowerCase().match(/[a-z0-9]+/g) || [])
    .filter((w) => !STOP.has(w) && w.length > 2);
}

function retrieve(docs, question) {
  const qTerms = [...new Set(tokens(question))];
  if (!qTerms.length || !docs.length) return null;
  const docTokens = docs.map((d) => tokens(`${d.title} ${d.text}`));
  const n = docs.length;
  const idf = {};
  for (const t of qTerms) {
    const df = docTokens.filter((dt) => dt.includes(t)).length;
    idf[t] = df ? Math.log(1 + n / (1 + df)) : 0;
  }
  const total = Object.values(idf).reduce((a, b) => a + b, 0);
  if (!total) return null;
  let best = null;
  docs.forEach((doc, i) => {
    const tf = {};
    for (const w of docTokens[i]) tf[w] = (tf[w] || 0) + 1;
    const matched = qTerms.filter((t) => tf[t]);
    if (!matched.length) return;
    const tfidf = matched.reduce((s, t) => s + idf[t] * (1 + Math.log(tf[t])), 0);
    const titleTerms = new Set(tokens(doc.title));
    const titleBoost = matched.filter((t) => titleTerms.has(t)).length * 0.6;
    const phrase = question.toLowerCase().split(/\s+/).filter((w) => w.length > 3).join(" ");
    const exactBoost = phrase && doc.text.toLowerCase().includes(phrase) ? 1.5 : 0;
    const score = tfidf + titleBoost + exactBoost;
    const coverage = matched.reduce((s, t) => s + idf[t], 0) / total;
    if (!best || score > best.score) best = { score, doc, matched, coverage };
  });
  if (!best) return null;
  const sentences = best.doc.text.split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter(Boolean);
  const ranked = [...sentences].sort((a, b) =>
    best.matched.filter((t) => tokens(b).includes(t)).length -
    best.matched.filter((t) => tokens(a).includes(t)).length);
  const picked = ranked
    .filter((s) => best.matched.some((t) => tokens(s).includes(t)))
    .slice(0, 2)
    .sort((a, b) => sentences.indexOf(a) - sentences.indexOf(b));
  return { doc: best.doc, answer: picked.join(" "), matched: best.matched, coverage: best.coverage };
}

export function ask(db, tenant, user, question) {
  const pol = db.prepare("SELECT * FROM policy WHERE tenant_id=?").get(tenant.id);
  const { strictness, version } = pol;
  const storedQ = pol.sanitize ? sanitize(question) : question;

  const finish = (outcome, answer, citation = null, storeAnswer = null) => {
    db.prepare(`INSERT INTO questions(tenant_id,asked_by,role,question,outcome,
      citation,answer,policy_version,created_at) VALUES(?,?,?,?,?,?,?,?,?)`)
      .run(tenant.id, user.name, user.role, storedQ, outcome, citation, storeAnswer ?? answer, version, now());
    return { type: outcome, answer, citation, strictness, policy_version: version,
      tenant: tenant.name,
      trace: ["supervisor: routed", "guardrail agent: gate checked",
        outcome === "answered" ? "retrieval agent: hybrid search, cited"
          : outcome === "action_proposed" ? "action agent: human approval queued"
          : "supervisor: closed with " + outcome] };
  };

  if (ACTION_TRIGGERS.some((t) => question.toLowerCase().includes(t))) {
    const info = db.prepare(
      "INSERT INTO actions(tenant_id,request,requested_by,created_at) VALUES(?,?,?,?)")
      .run(tenant.id, storedQ, user.name, now());
    return finish("action_proposed",
      `I can do that, but write actions need human approval first. Request #${info.lastInsertRowid} ` +
      "is in the admin approvals queue. Nothing has been executed yet.");
  }


  // Personal records gate: fee/result/attendance about a person answers
  // only from the logged-in user's own records. Anyone else: refused.
  // Stored answer is redacted so logs/history never carry personal values.
  const PERSONAL_KIND = /fee|pending|balance|due/i.test(question) ? "fee"
    : /attendance/i.test(question) ? "attendance"
    : /result|marks|grade|cgpa|sgpa/i.test(question) ? "result" : null;
  if (PERSONAL_KIND) {
    const asksOther = /\b(his|her|their|friend|classmate|usn|roll)\b/i.test(question) ||
      db.prepare("SELECT name FROM users WHERE tenant_id=? AND id IS NOT ?")
        .all(tenant.id, user.id || -1)
        .some((u) => question.toLowerCase().includes(u.name.toLowerCase().split(" ")[0]));
    const asksSelf = /\b(my|mine|me|i)\b/i.test(question);
    if (asksOther) {
      return finish("refused",
        "Personal records are private. I show a person only their own fee, " +
        "result and attendance records, only when they are logged in as themselves.",
        null, "[personal record request refused]");
    }
    if (!asksSelf) {
      // General fee/result question, no person named: fall through to
      // document retrieval below.
    } else if (!user.id) {
      return finish("refused",
        "Personal records need a personal login. Service tokens cannot read them.",
        null, "[personal record request refused]");
    }
    const records = !asksSelf ? [] : db.prepare(
      `SELECT label,value FROM personal_records
       WHERE tenant_id=? AND user_id=? AND kind=? ORDER BY id`)
      .all(tenant.id, user.id, PERSONAL_KIND);
    if (asksSelf && !records.length) {
      return finish("unanswered",
        `I have no ${PERSONAL_KIND} record for you yet, ${user.name}. ` +
        "Your admin adds personal records from the dashboard; once added, " +
        "only you will see yours here.", null, "[no personal record]");
    }
    if (asksSelf) {
    audit(db, tenant.id, user.name, `Viewed own ${PERSONAL_KIND} record`);
    return finish("answered",
      `${user.name}, your ${PERSONAL_KIND} record:\n` +
      records.map((r) => `${r.label}: ${r.value}`).join("\n"),
      `Personal record (${PERSONAL_KIND}), visible only to you`,
      `[personal ${PERSONAL_KIND} record shown to owner only]`);
    }
  }

  const blocked = db.prepare("SELECT phrase FROM blocked_phrases WHERE tenant_id=?")
    .all(tenant.id).map((r) => r.phrase);
  const hit = [...OUT_OF_SCOPE, ...blocked].find((p) => question.toLowerCase().includes(p));
  if (hit && strictness !== "open") {
    return finish("refused",
      `That sits outside this workspace, so I cannot answer it here. This Eva answers only about ` +
      `${tenant.topics || "the uploaded documents"}, from ${tenant.name}'s own documents.`);
  }

  const docs = db.prepare("SELECT * FROM documents WHERE tenant_id=?").all(tenant.id);
  if (!docs.length) {
    return finish("unanswered",
      "No documents are uploaded yet, so I have nothing to answer from. Ask the admin to " +
      "upload the first document in the dashboard, then ask me again.");
  }
  const found = retrieve(docs, question);
  const [minTerms, minCov] = { strict: [2, 0.45], balanced: [1, 0.2], open: [1, 0.2] }[strictness];
  if (found && found.matched.length >= minTerms && found.coverage >= minCov) {
    return finish("answered", found.answer, found.doc.title);
  }
  if (hit && strictness === "open") {
    return finish("open_general",
      "Guardrails are OPEN, so this general question passes the gate. This build has no " +
      "language model and no general source, so there is no cited answer. Set strictness " +
      "to strict and I will refuse it.");
  }
  return finish("unanswered",
    "I do not know. No uploaded document covers that, and I answer only from this " +
    "organisation's sources. Your question is in the admin's unanswered inbox.");
}

// Eva drafts, admin approves. This build has no language model, so a draft
// is assembled only from sentences retrieved from the tenant's own documents.
// No source match means no draft: Eva does not invent exam or FAQ content.
export function draftFromDocs(db, tenant, kind, topic) {
  const clean = String(topic || "").trim();
  if (!clean) return null;
  const docs = db.prepare("SELECT * FROM documents WHERE tenant_id=?").all(tenant.id);
  const found = retrieve(docs, clean);
  if (!found || !found.answer || found.coverage < 0.2) return null;
  const source = found.doc.title;
  if (kind === "exam_question") {
    return {
      title: `Exam question: ${clean}`,
      citation: source,
      body:
        `Question (10 marks): Explain ${clean}. Support your answer with ` +
        `specific points from the course material.\n\n` +
        `Answer key (admin only, never shown to students): ${found.answer}\n\n` +
        `Marking: award marks for each correct point from the answer key; ` +
        `no marks for points outside ${source}.`,
    };
  }
  if (kind === "announcement") {
    return {
      title: `Announcement: ${clean}`,
      citation: source,
      body: `${found.answer}\n\nSource: ${source}. Please contact the office if you need help with this.`,
    };
  }
  return {
    title: `FAQ: ${clean}`,
    citation: source,
    body: `Q: ${clean}?\nA: ${found.answer}`,
  };
}
