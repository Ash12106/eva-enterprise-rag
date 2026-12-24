"use client";
import { useEffect, useRef, useState } from "react";

const BADGES = {
  answered: ["b-answered", "Answered from organisation source"],
  refused: ["b-refused", "Refused by guardrails"],
  unanswered: ["b-unanswered", "No source — Eva abstained"],
  action_proposed: ["b-action", "Needs human approval"],
  open_general: ["b-action", "Open mode — general question"],
};

export default function ChatPanel({ tenant, me, syncEvent }) {
  const [messages, setMessages] = useState([]);
  const [warnings, setWarnings] = useState([]);
  const [question, setQuestion] = useState("");
  const logRef = useRef(null);

  useEffect(() => {
    fetch("/api/chat/history").then((r) => r.json()).then((h) => {
      const past = (h.history || []).flatMap((row) => {
        const [badge, badgeText] = BADGES[row.outcome] || BADGES.unanswered;
        return [
          { from: "user", text: row.question },
          { from: `eva${row.outcome === "refused" ? " refused" : row.outcome === "unanswered" ? " unanswered" : ""}`,
            badge, badgeText, text: row.answer || "See admin log for this outcome.",
            citation: row.citation, policyVersion: row.policy_version },
        ];
      });
      setMessages((m) => (past.length ? past : m));
      setWarnings(h.warnings || []);
    }).catch(() => {});
    setMessages([{
      from: "eva",
      text: `Hello ${me.name}, I am ${tenant.name}'s Eva. Ask me about ` +
        `${tenant.topics || "our documents"}. I cite my source under every answer, ` +
        "and I say so when no document covers your question.",
    }]);
  }, [tenant.id, me.id]);

  useEffect(() => {
    if (syncEvent) {
      setMessages((m) => [...m, { from: "eva", badge: "b-action",
        badgeText: "Policy synced", text: syncEvent }]);
    }
  }, [syncEvent]);

  useEffect(() => {
    logRef.current?.lastChild?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages]);

  async function ask(e, preset) {
    e?.preventDefault();
    const q = (preset ?? question).trim();
    if (!q) return;
    setQuestion("");
    setMessages((m) => [...m, { from: "user", text: q },
      { from: "eva", typing: true }]);
    const r = await (await fetch("/api/chat", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question: q }),
    })).json();
    if (r.error) {
      setMessages((m) => [...m.filter((x) => !x.typing),
        { from: "eva refused", text: r.error }]);
      return;
    }
    const [badge, badgeText] = BADGES[r.type] || BADGES.unanswered;
    setMessages((m) => [...m.filter((x) => !x.typing), {
      from: `eva${r.type === "refused" ? " refused" : r.type === "unanswered" ? " unanswered" : ""}`,
      badge, badgeText, text: r.answer,
      citation: r.citation, policyVersion: r.policy_version,
    }]);
  }

  return (
    <section className="panel">
      <h1>Ask {tenant.name}&apos;s Eva</h1>
      <p className="sub">Answers only about {tenant.topics || "the uploaded documents"},
        from {tenant.name}&apos;s own documents. Out-of-scope questions are refused
        by the admin&apos;s guardrails.</p>
      {warnings.length > 0 && (
        <div className="warning-banner" role="alert">
          <strong>Admin warning.</strong>{" "}
          {warnings.map((w) => w.message).join(" ")}
          <span className="meta"> From {warnings[warnings.length - 1].created_by}.</span>
          <button onClick={async () => {
            await fetch("/api/warnings/ack", { method: "POST" });
            setWarnings([]);
          }}>I understand</button>
        </div>
      )}
      <div className="steps">
        <span className="step"><b>1</b> Ask a question</span>
        <span className="step"><b>2</b> Eva searches this organisation&apos;s documents only</span>
        <span className="step"><b>3</b> Answer comes with its source, or Eva says she does not know</span>
      </div>
      <div className="chatlog" ref={logRef} aria-live="polite" aria-label="Conversation with Eva">
        {messages.map((m, i) => (
          <div key={i} className={`msg ${m.from}`}>
            {m.badge && <><span className={`badge ${m.badge}`}>{m.badgeText}</span><br /></>}
            {m.typing
              ? <span className="typing"><i /><i /><i /></span>
              : m.text}
            {m.citation && (
              <div className="cite">Source: <b>{m.citation}</b> · policy v{m.policyVersion}</div>
            )}
          </div>
        ))}
      </div>
      <form className="askrow" onSubmit={ask}>
        <input value={question} onChange={(e) => setQuestion(e.target.value)}
          placeholder="Type your question…  (Enter to ask)" aria-label="Your question" />
        <button className="primary" type="submit">Ask</button>
      </form>
      <div className="chips">
        {["Who is the president of India?", "Raise a support ticket"].map((c) => (
          <button key={c} onClick={() => ask(null, c)}>{c}</button>
        ))}
      </div>
    </section>
  );
}
