"use client";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { KpiCard, LogList, PersonRow } from "./ui.jsx";

// Every admin builds their own view: drag a widget by its handle, the
// others spring aside (FLIP animation), everything snaps to the grid.
// Order, width and hidden cards persist per admin in the database.
const DEFAULT_ORDER = [
  "live", "ai-drafts", "outcomes", "readiness", "approvals", "guardrails",
  "policy", "upload", "documents", "people", "records", "refused",
  "unanswered", "security", "organisations", "audit",
];
const TITLES = {
  live: "Live monitoring — who needs a closer look",
  "ai-drafts": "Eva writes it, you approve it",
  outcomes: "Answer outcomes (live from database)",
  readiness: "Demo readiness",
  approvals: "Approvals queue",
  guardrails: "Guardrail strictness",
  policy: "Live policy sync",
  upload: "Upload a document",
  documents: "Documents",
  people: "People and access",
  records: "Personal records (private per user)",
  refused: "Refused questions",
  unanswered: "Unanswered inbox",
  security: "Zero-trust security",
  organisations: "Organisations on this server",
  audit: "Audit log",
};

export default function AdminDashboard({ tenant, me, policyVersion, onUsersChanged }) {
  const [state, setState] = useState(null);
  const [error, setError] = useState("");
  const [doc, setDoc] = useState({ title: "", text: "" });
  const [docMsg, setDocMsg] = useState("");
  const [person, setPerson] = useState({ name: "", role: "member", title: "", department: "", email: "", username: "", password: "" });
  const [phrase, setPhrase] = useState("");
  const [tokenName, setTokenName] = useState("");
  const [newToken, setNewToken] = useState("");
  const [record, setRecord] = useState({ user_id: "", kind: "fee", label: "", value: "" });
  const [order, setOrder] = useState(DEFAULT_ORDER);
  const [hidden, setHidden] = useState([]);
  const [spans, setSpans] = useState({ live: 2, "ai-drafts": 2 });
  const [dragId, setDragId] = useState(null);
  const [draftForm, setDraftForm] = useState({ kind: "exam_question", topic: "" });
  const [draftMsg, setDraftMsg] = useState("");
  const [draftEdits, setDraftEdits] = useState({});
  const [warnMsgs, setWarnMsgs] = useState({});
  const [liveMsg, setLiveMsg] = useState("");
  const layoutReady = useRef(false);
  const orderRef = useRef(order);
  const rectsRef = useRef(new Map());
  orderRef.current = order;

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/state");
    const s = await res.json();
    if (!res.ok) { setError(s.error); setState(null); return; }
    setError(""); setState(s);
    if (!layoutReady.current) {
      layoutReady.current = true;
      if (s.layout?.order?.length) {
        const merged = [...s.layout.order,
          ...DEFAULT_ORDER.filter((id) => !s.layout.order.includes(id))];
        setOrder(merged);
        setHidden(s.layout.hidden || []);
        setSpans(s.layout.spans || {});
      }
    }
  }, [tenant.id, me.id]);

  useEffect(() => { load(); }, [load, policyVersion]);
  // Live monitoring stays live: refresh counts and flags every 5 seconds.
  // Form fields live in separate state, so polling never wipes typing.
  useEffect(() => {
    const id = setInterval(load, 5000);
    return () => clearInterval(id);
  }, [load]);

  async function post(path, body) {
    const res = await fetch(path, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return [res.ok, await res.json()];
  }

  const saveLayout = useCallback((nextOrder, nextHidden, nextSpans) => {
    post("/api/admin/layout",
      { order: nextOrder, hidden: nextHidden, spans: nextSpans }).catch(() => {});
  }, []);

  // FLIP: when order changes, widgets that moved spring from their old
  // position to the new grid cell instead of jumping.
  useLayoutEffect(() => {
    const els = document.querySelectorAll("[data-widget]");
    const next = new Map();
    els.forEach((el) => {
      const id = el.getAttribute("data-widget");
      const rect = el.getBoundingClientRect();
      next.set(id, rect);
      const prev = rectsRef.current.get(id);
      if (prev && id !== dragId) {
        const dx = prev.left - rect.left, dy = prev.top - rect.top;
        if (dx || dy) el.animate(
          [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }],
          { duration: 380, easing: "cubic-bezier(.22,1.3,.36,1)" });
      }
    });
    rectsRef.current = next;
  }, [order, hidden, spans, dragId]);

  useEffect(() => {
    if (!dragId) return;
    function move(e) {
      const el = document.elementFromPoint(e.clientX, e.clientY)
        ?.closest?.("[data-widget]");
      const target = el?.getAttribute("data-widget");
      if (!target || target === dragId) return;
      setOrder((cur) => {
        const from = cur.indexOf(dragId), to = cur.indexOf(target);
        if (from < 0 || to < 0 || from === to) return cur;
        const next = [...cur];
        next.splice(from, 1);
        next.splice(to, 0, dragId);
        return next;
      });
    }
    function up() {
      setDragId(null);
      saveLayout(orderRef.current, hidden, spans);
    }
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up, { once: true });
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
  }, [dragId, hidden, spans, saveLayout]);

  if (error) {
    return (
      <section className="panel admin">
        <h2>Admin dashboard</h2>
        <p className="sub">Held by senior faculty / senior executives.</p>
        <div className="empty"><strong>Access blocked by the server.</strong><br />{error}
          <br /><br />Login with an admin account to open it. Members only ever get chat.</div>
      </section>
    );
  }
  if (!state) return <section className="panel admin"><p className="sub">Loading…</p></section>;

  const { guardrails: g, kpis: k } = state;

  async function uploadDoc() {
    const [ok, r] = await post("/api/admin/docs", doc);
    if (!ok) { setDocMsg(r.error); return; }
    setDoc({ title: "", text: "" });
    setDocMsg(`Saved "${r.title}". Ask Eva about it in chat now.`);
    load();
  }
  function readFile(e) {
    const f = e.target.files[0];
    if (!f) return;
    f.text().then((text) => setDoc({
      title: doc.title || f.name.replace(/\.(txt|md)$/i, ""), text }));
  }
  async function addPerson() {
    const [ok, r] = await post("/api/admin/users", person);
    if (!ok) { alert(r.error); return; }
    setPerson({ name: "", role: "member", title: "", department: "", email: "", username: "", password: "" });
    onUsersChanged(); load();
  }
  async function createDraft() {
    const [ok, r] = await post("/api/admin/drafts",
      { action: "create", ...draftForm });
    if (!ok) { setDraftMsg(r.error); return; }
    setDraftMsg(`Draft ready below. Nothing reaches users until you approve it. Source: ${r.citation}.`);
    setDraftForm({ ...draftForm, topic: "" });
    load();
  }
  async function decideDraft(d, action) {
    if (action === "edit") {
      const [ok, r] = await post("/api/admin/drafts",
        { action, id: d.id, body: draftEdits[d.id] ?? d.body });
      setDraftMsg(ok ? "Edit saved. Still pending your approval." : r.error);
    } else {
      const [ok, r] = await post("/api/admin/drafts", { action, id: d.id });
      setDraftMsg(ok
        ? (r.published
          ? "Approved and published. Eva can cite it in chat now."
          : `Draft ${r.status}. ${d.kind === "exam_question" ? "Exam questions stay in the admin bank with the answer key." : ""}`)
        : r.error);
    }
    load();
  }
  async function liveAction(p, action) {
    const [ok, r] = await post("/api/admin/live", {
      action, asked_by: p.asked_by,
      message: warnMsgs[p.asked_by] || "",
    });
    setLiveMsg(ok
      ? (action === "warn"
        ? `Warning sent to ${p.asked_by}. It shows in their chat until they acknowledge it.`
        : `${p.asked_by} marked reviewed. Flags reset until new activity.`)
      : r.error);
    load();
  }
  function moveWidget(id, dir) {
    const i = order.indexOf(id), j = i + dir;
    if (j < 0 || j >= order.length) return;
    const next = [...order];
    [next[i], next[j]] = [next[j], next[i]];
    setOrder(next); saveLayout(next, hidden, spans);
  }
  function toggleSpan(id) {
    const next = { ...spans, [id]: spans[id] === 2 ? 1 : 2 };
    setSpans(next); saveLayout(order, hidden, next);
  }
  function setHiddenSaved(next) { setHidden(next); saveLayout(order, next, spans); }

  const widgets = {
    live: (
      <>
        <p className="meta">Eva points things out from real question outcomes.
          You decide. No camera, no invented behaviour. Refreshes every 5 seconds.</p>
        {liveMsg && <p className="meta"><strong>{liveMsg}</strong></p>}
        {!state.live?.length
          ? <div className="empty">No questions yet. Activity appears here live as people ask Eva.</div>
          : <div className="live-grid">
              {state.live.map((p) => (
                <div key={p.asked_by} className={`live-card${p.risk ? " flagged" : ""}`}>
                  <div className="live-head">
                    <strong>{p.asked_by}</strong>
                    <span className={`risk${p.risk ? " on" : ""}`}>
                      {p.risk ? "Needs a closer look" : "All good"}</span>
                  </div>
                  <p className="meta">{p.total} questions · {p.answered} answered ·{" "}
                    {p.refused} refused · {p.unanswered} unanswered<br />
                    Last: “{p.last_question}” ({p.last_outcome}, {p.last_at})</p>
                  {p.flags.map((f) => <p key={f} className="flag">⚑ {f}</p>)}
                  <input value={warnMsgs[p.asked_by] || ""}
                    placeholder="Warning message (optional)"
                    onChange={(e) => setWarnMsgs({ ...warnMsgs, [p.asked_by]: e.target.value })} />
                  <div>
                    <button className="approve" onClick={() => liveAction(p, "warn")}>
                      Send a warning</button>
                    <button className="reject" onClick={() => liveAction(p, "reviewed")}>
                      All good, dismiss</button>
                  </div>
                </div>
              ))}
            </div>}
        {!!state.warnings?.length && <>
          <p className="meta" style={{ marginTop: 12 }}>Warnings sent:</p>
          <LogList items={state.warnings} empty=""
            render={(w) => <>{w.user_name}: {w.message}<br />
              <span className="meta">by {w.created_by} · {w.created_at} ·{" "}
                {w.acknowledged_at ? `acknowledged ${w.acknowledged_at}` : "not acknowledged yet"}</span></>} />
        </>}
      </>
    ),
    "ai-drafts": (
      <>
        <p className="meta">Eva drafts from this organisation&apos;s uploaded
          documents only, with the source named. This build has no language
          model, so a draft is assembled from retrieved source sentences and
          Eva refuses topics no document covers. Every draft waits here for
          your edit, approval or rejection. Students never see a pending draft.</p>
        <div className="draft-form">
          <select value={draftForm.kind}
            onChange={(e) => setDraftForm({ ...draftForm, kind: e.target.value })}>
            <option value="exam_question">Exam question + answer key</option>
            <option value="faq">FAQ for chat</option>
            <option value="announcement">Announcement</option>
          </select>
          <input value={draftForm.topic}
            placeholder="Topic, e.g. fee payment last date"
            onChange={(e) => setDraftForm({ ...draftForm, topic: e.target.value })} />
          <button className="primary" onClick={createDraft}>Ask Eva to draft</button>
        </div>
        {draftMsg && <p className="meta"><strong>{draftMsg}</strong></p>}
        <LogList items={state.drafts || []}
          empty="No drafts yet. Upload a document, then ask Eva to draft from it."
          render={(d) => <>
            <strong>{d.title}</strong>{" "}
            <span className="meta">{d.kind.replace("_", " ")} · {d.status} · source: {d.citation}
              {" "}· by {d.created_by} · {d.created_at}
              {d.decided_by ? ` · decided by ${d.decided_by}` : ""}</span>
            {d.status === "pending approval" ? <>
              <textarea rows={6} value={draftEdits[d.id] ?? d.body}
                onChange={(e) => setDraftEdits({ ...draftEdits, [d.id]: e.target.value })} />
              <button className="approve" onClick={() => decideDraft(d, "approve")}>
                Approve{d.kind === "exam_question" ? " to question bank" : " and publish"}</button>
              <button className="approve" onClick={() => decideDraft(d, "edit")}>Save edit</button>
              <button className="reject" onClick={() => decideDraft(d, "reject")}>Reject</button>
            </> : <p className="meta" style={{ whiteSpace: "pre-wrap" }}>{d.body}</p>}
          </>} />
      </>
    ),
    outcomes: (
      <>
        {[["Answered", k.answered, "ok"], ["Refused", k.refused, "bad"],
          ["Unanswered", k.unanswered, "warn"]].map(([label, value, cls]) => (
          <div className="bar-row" key={label}>
            <span>{label}</span>
            <span className="bar-track">
              <span className={`bar-fill ${cls}`}
                style={{ display: "block",
                  width: `${k.questions ? Math.round((value / k.questions) * 100) : 0}%` }} />
            </span>
            <span>{value}</span>
          </div>
        ))}
        <p className="meta">Refused + unanswered are features: Eva never guesses.</p>
      </>
    ),
    readiness: (
      <ul className="checklist">
        {[
          [k.documents > 0, "Upload at least 1 real document"],
          [k.users > 1, "Add a member account for the student view"],
          [k.answered > 0, "Ask 1 question Eva answers with citation"],
          [k.refused > 0, "Ask 1 out-of-scope question Eva refuses"],
          [g.version > 1, "Change a guardrail live and watch laptops sync"],
        ].map(([done, label]) => (
          <li key={label}>
            <span className={`check${done ? " done" : ""}`}>{done ? "✓" : "·"}</span>
            <span>{label}</span>
          </li>
        ))}
      </ul>
    ),
    approvals: (
      <LogList items={state.actions}
        empty="No action requests yet. Ask Eva in chat to raise a ticket."
        render={(a) => <>{a.request}<br />
          <span className="meta">by {a.requested_by} · {a.created_at} · {a.status}
            {a.decided_by ? ` by ${a.decided_by}` : ""}</span>
          {a.status === "pending approval" && <><br />
            <button className="approve" onClick={async () => {
              await post("/api/admin/action", { action_id: a.id, decision: "approved" }); load();
            }}>Approve</button>
            <button className="reject" onClick={async () => {
              await post("/api/admin/action", { action_id: a.id, decision: "rejected" }); load();
            }}>Reject</button></>}
        </>} />
    ),
    guardrails: (
      <>
        <div className="seg">
          {["strict", "balanced", "open"].map((level) => (
            <button key={level} className={g.strictness === level ? "on" : ""}
              onClick={async () => { await post("/api/admin/strictness", { level }); load(); }}>
              {level}
            </button>
          ))}
        </div>
        <p className="meta" style={{ marginTop: 9 }}>Strict: organisation sources only,
          strong match required, general questions refused. Balanced: weaker matches
          allowed. Open: general questions pass the gate, labelled, no citation.</p>
      </>
    ),
    policy: (
      <>
        <p className="meta">Policy <strong>v{g.version}</strong> · updated {g.updated_at} by
          {" "}{g.updated_by}. Guardrails, access and sanitization live in this
          server&apos;s database only; member chat and the Open Ultron laptop
          enforce the same version.</p>
        <input value={phrase} onChange={(e) => setPhrase(e.target.value)}
          placeholder="Block a phrase live, e.g. hostel mess menu" />
        <button className="primary" onClick={async () => {
          if (!phrase.trim()) return;
          await post("/api/admin/guardrails", { block_phrase: phrase });
          setPhrase(""); load();
        }}>Block phrase (syncs instantly)</button>
        <p className="meta" style={{ marginTop: 10 }}>
          Blocked now: {g.blocked_phrases.length
            ? g.blocked_phrases.join(", ") : "nothing beyond the built-in list"}<br />
          Sanitization (email / phone / USN redaction):{" "}
          <strong>{g.sanitize ? "ON" : "OFF"}</strong>{" "}
          <button onClick={async () => {
            await post("/api/admin/guardrails", { sanitize: !g.sanitize }); load();
          }}>Turn {g.sanitize ? "OFF" : "ON"}</button>
        </p>
      </>
    ),
    upload: (
      <>
        <p className="meta">Eva can answer from it the second you save.
          Paste text, or pick a .txt / .md file.</p>
        <input value={doc.title} onChange={(e) => setDoc({ ...doc, title: e.target.value })}
          placeholder="Document title, e.g. Fee Payment Circular" />
        <textarea rows={6} value={doc.text}
          onChange={(e) => setDoc({ ...doc, text: e.target.value })}
          placeholder="Paste the document text here…" />
        <input type="file" accept=".txt,.md" onChange={readFile} />
        <button className="primary" onClick={uploadDoc}>Upload to this workspace</button>
        {docMsg && <div className="meta" style={{ marginTop: 8 }}>{docMsg}</div>}
      </>
    ),
    documents: (
      <LogList items={state.documents}
        empty="No documents yet. Upload the first one, then ask Eva about it."
        render={(d) => <>{d.title}
          <button className="doc-del" onClick={async () => {
            await post("/api/admin/docs/delete", { id: d.id }); load();
          }}>Delete</button><br />
          <span className="meta">{d.chars} chars · by {d.uploaded_by} · {d.created_at}</span></>} />
    ),
    people: (
      <>
        <LogList items={state.users} empty="No users yet."
          render={(u) => <PersonRow person={u} />} />
        <div style={{ marginTop: 14 }}>
          <input value={person.name} placeholder="New person name"
            onChange={(e) => setPerson({ ...person, name: e.target.value })} />
          <input value={person.title} placeholder="Title, e.g. Student Sem V / Professor"
            onChange={(e) => setPerson({ ...person, title: e.target.value })} />
          <input value={person.department} placeholder="Department"
            onChange={(e) => setPerson({ ...person, department: e.target.value })} />
          <input value={person.email} placeholder="Email"
            onChange={(e) => setPerson({ ...person, email: e.target.value })} />
          <input value={person.username} placeholder="Username (login)"
            onChange={(e) => setPerson({ ...person, username: e.target.value })} />
          <input type="password" value={person.password}
            placeholder="Temporary password (8+ chars, they change it in profile)"
            onChange={(e) => setPerson({ ...person, password: e.target.value })} />
          <select value={person.role}
            onChange={(e) => setPerson({ ...person, role: e.target.value })}>
            <option value="member">member — chat only</option>
            <option value="admin">admin — dashboard + changes</option>
            <option value="owner">owner — dashboard + changes</option>
            <option value="viewer">viewer — auditor, read only</option>
          </select>
          <button className="primary" onClick={addPerson}>Add person</button>
        </div>
      </>
    ),
    records: (
      <>
        <p className="meta">Fee pending, results, attendance. A user asking
          Eva sees only their own record. Asking about anyone else is refused.</p>
        <select value={record.user_id}
          onChange={(e) => setRecord({ ...record, user_id: e.target.value })}>
          <option value="">Select user</option>
          {state.users.map((u) => (
            <option key={u.id} value={u.id}>{u.name} ({u.role})</option>))}
        </select>
        <select value={record.kind}
          onChange={(e) => setRecord({ ...record, kind: e.target.value })}>
          <option value="fee">Fee</option>
          <option value="result">Result</option>
          <option value="attendance">Attendance</option>
        </select>
        <input value={record.label} placeholder="Label, e.g. Fee pending Sem V"
          onChange={(e) => setRecord({ ...record, label: e.target.value })} />
        <input value={record.value} placeholder="Value, e.g. Rs 12,500"
          onChange={(e) => setRecord({ ...record, value: e.target.value })} />
        <button className="primary" onClick={async () => {
          await post("/api/admin/records", record);
          setRecord({ user_id: "", kind: "fee", label: "", value: "" }); load();
        }}>Save personal record</button>
        <LogList items={state.records || []} empty="No personal records yet."
          render={(r) => <>{r.user_name} · {r.kind} · {r.label}: {r.value}<br />
            <span className="meta">updated {r.updated_at}</span></>} />
      </>
    ),
    refused: (
      <LogList items={state.refused}
        empty="Nothing refused yet. Try the president question in chat."
        render={(r) => <>{r.question}<br />
          <span className="meta">by {r.asked_by} · {r.created_at} · policy v{r.policy_version}</span></>} />
    ),
    unanswered: (
      <LogList items={state.unanswered}
        empty="No gaps yet. Questions with no document behind them land here."
        render={(r) => <>{r.question}<br />
          <span className="meta">by {r.asked_by} · {r.created_at}</span></>} />
    ),
    security: (
      <>
        <p className="meta">
          Tenant isolation: {state.isolation.documents_scoped} documents in this
          workspace, {state.isolation.other_tenant_documents_visible} from other
          organisations visible. {state.isolation.note}
        </p>
        <p className="meta">
          PrivateLink pattern: service clients (Open Ultron laptop) call
          /api/v1/chat with a tenant-scoped Bearer token over your private
          network / hotspot. No public exposure, no shared credentials.
        </p>
        <input value={tokenName} placeholder="Token name, e.g. Open Ultron laptop"
          onChange={(e) => setTokenName(e.target.value)} />
        <button className="primary" onClick={async () => {
          const [, r] = await post("/api/admin/tokens", { name: tokenName, scope: "chat" });
          if (r.token) setNewToken(r.token);
          setTokenName(""); load();
        }}>Create service token</button>
        {newToken && <p className="meta" style={{ wordBreak: "break-all" }}>
          Copy now, shown once: <b>{newToken}</b></p>}
        <LogList items={state.tokens || []} empty="No service tokens yet."
          render={(t) => <>{t.name} ({t.scope}){t.revoked_at ? " · revoked" : ""}
            {!t.revoked_at && <button className="doc-del" onClick={async () => {
              await post("/api/admin/tokens", { action: "revoke", id: t.id }); load();
            }}>Revoke</button>}<br />
            <span className="meta">by {t.created_by} · {t.created_at} · hash stored only</span></>} />
      </>
    ),
    organisations: (
      <LogList items={state.all_tenants} empty=""
        render={(x) => <>{x.name}<br />
          <span className="meta">{x.documents} documents · {x.questions} questions ·
            isolated workspace</span></>} />
    ),
    audit: (
      <LogList items={state.audit} empty="No admin changes yet."
        render={(a) => <>{a.change}<br />
          <span className="meta">{a.who} · {a.created_at}</span></>} />
    ),
  };

  const visible = order.filter((id) => widgets[id] && !hidden.includes(id));

  return (
    <section className="panel admin">
      <h2>Admin dashboard — {tenant.name}</h2>
      <p className="sub">Every number below is counted live from the database. Changes
        here sync to every connected laptop within 3 seconds and are audit-logged
        with who and when. Drag a widget by its handle to build your own view;
        your layout is saved to your account.</p>
      <div className="kpis">
        <KpiCard value={k.questions} label="Questions asked" />
        <KpiCard value={k.answered} label="Answered with citation" />
        <KpiCard value={k.refused} label="Refused by guardrails" />
        <KpiCard value={k.unanswered} label="Unanswered inbox" />
        <KpiCard value={k.documents} label="Documents" />
        <KpiCard value={k.users} label="Users" />
      </div>
      {!!hidden.length && (
        <div className="palette">
          <span>Add a card:</span>
          {hidden.map((id) => (
            <button key={id} onClick={() =>
              setHiddenSaved(hidden.filter((h) => h !== id))}>
              + {TITLES[id]}</button>
          ))}
        </div>
      )}
      <div className="widget-board">
        {visible.map((id) => (
          <section key={id} data-widget={id}
            className={`widget${spans[id] === 2 ? " span2" : ""}${dragId === id ? " dragging" : ""}`}>
            <div className="widget-head">
              <button className="drag-handle" aria-label={`Drag ${TITLES[id]}`}
                title="Drag to move. Others spring aside, snaps to grid."
                onPointerDown={(e) => { e.preventDefault(); setDragId(id); }}>
                ⠿</button>
              <h3>{id === "documents" ? `Documents (${k.documents})` : TITLES[id]}</h3>
              <span className="widget-tools">
                <button aria-label={`Move ${TITLES[id]} earlier`}
                  onClick={() => moveWidget(id, -1)}>←</button>
                <button aria-label={`Move ${TITLES[id]} later`}
                  onClick={() => moveWidget(id, 1)}>→</button>
                <button aria-label={`Toggle width of ${TITLES[id]}`}
                  title="Resize: wide / normal"
                  onClick={() => toggleSpan(id)}>{spans[id] === 2 ? "↔" : "↔"}</button>
                <button aria-label={`Hide ${TITLES[id]}`}
                  title="Remove card (add it back from the palette)"
                  onClick={() => setHiddenSaved([...hidden, id])}>×</button>
              </span>
            </div>
            {widgets[id]}
          </section>
        ))}
      </div>
    </section>
  );
}
