"use client";
import { useCallback, useEffect, useState } from "react";
import { Box, KpiCard, LogList, PersonRow } from "./ui.jsx";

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

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/state");
    const s = await res.json();
    if (!res.ok) { setError(s.error); setState(null); return; }
    setError(""); setState(s);
  }, [tenant.id, me.id]);

  useEffect(() => { load(); }, [load, policyVersion]);

  async function post(path, body) {
    const res = await fetch(path, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return [res.ok, await res.json()];
  }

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

  return (
    <section className="panel admin">
      <h2>Admin dashboard — {tenant.name}</h2>
      <p className="sub">Every number below is counted live from the database. Changes
        here sync to every connected laptop within 3 seconds and are audit-logged
        with who and when.</p>
      <div className="kpis">
        <KpiCard value={k.questions} label="Questions asked" />
        <KpiCard value={k.answered} label="Answered with citation" />
        <KpiCard value={k.refused} label="Refused by guardrails" />
        <KpiCard value={k.unanswered} label="Unanswered inbox" />
        <KpiCard value={k.documents} label="Documents" />
        <KpiCard value={k.users} label="Users" />
      </div>
      <div className="grid">
        <Box title="Answer outcomes (live from database)">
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
        </Box>
        <Box title="Demo readiness">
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
        </Box>
      </div>
      <div className="grid">
        <div>
          <Box title="Upload a document">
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
          </Box>
          <Box title={`Documents (${k.documents})`}>
            <LogList items={state.documents}
              empty="No documents yet. Upload the first one above, then ask Eva about it."
              render={(d) => <>{d.title}
                <button className="doc-del" onClick={async () => {
                  await post("/api/admin/docs/delete", { id: d.id }); load();
                }}>Delete</button><br />
                <span className="meta">{d.chars} chars · by {d.uploaded_by} · {d.created_at}</span></>} />
          </Box>
          <Box title="People and access">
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
          </Box>
          <Box title="Personal records (private per user)">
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
        </Box>
        <Box title="Zero-trust security">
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
            const r = await post("/api/admin/tokens", { name: tokenName, scope: "chat" });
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
        </Box>
        <Box title="Organisations on this server">
            <LogList items={state.all_tenants} empty=""
              render={(x) => <>{x.name}<br />
                <span className="meta">{x.documents} documents · {x.questions} questions ·
                  isolated workspace</span></>} />
          </Box>
        </div>
        <div>
          <Box title="Guardrail strictness">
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
          </Box>
          <Box title="Live policy sync">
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
          </Box>
          <Box title="Approvals queue">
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
          </Box>
          <Box title="Refused questions">
            <LogList items={state.refused}
              empty="Nothing refused yet. Try the president question in chat."
              render={(r) => <>{r.question}<br />
                <span className="meta">by {r.asked_by} · {r.created_at} · policy v{r.policy_version}</span></>} />
          </Box>
          <Box title="Unanswered inbox">
            <LogList items={state.unanswered}
              empty="No gaps yet. Questions with no document behind them land here."
              render={(r) => <>{r.question}<br />
                <span className="meta">by {r.asked_by} · {r.created_at}</span></>} />
          </Box>
          <Box title="Audit log">
            <LogList items={state.audit} empty="No admin changes yet."
              render={(a) => <>{a.change}<br />
                <span className="meta">{a.who} · {a.created_at}</span></>} />
          </Box>
        </div>
      </div>
    </section>
  );
}
