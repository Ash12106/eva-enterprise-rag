"use client";
import { useState } from "react";

export default function LoginForm({ onLoggedIn, onCreateOrg }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [totp, setTotp] = useState("");
  const [needsTotp, setNeedsTotp] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setError("");
    const r = await (await fetch("/api/auth/login", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password, totp }),
    })).json();
    setBusy(false);
    if (r.needs_totp) setNeedsTotp(true);
    if (r.error) { setError(r.error); return; }
    onLoggedIn(r);
  }

  return (
    <div className="hero">
      <div className="hero-copy">
        <p style={{color:"var(--green)",fontWeight:800,letterSpacing:".16em",fontSize:12,textTransform:"uppercase",margin:"0 0 14px"}}>Enterprise AI, guardrailed</p>
        <h1>Every organisation gets<br /><span style={{color:"var(--green)"}}>its own Eva.</span></h1>
        <p>One shared server. Isolated workspaces. Answers only from your
          documents, with the source cited every time.</p>
        <ul className="hero-points">
          <li><b>Guardrails in code</b>
            <span>Out-of-scope questions refused before retrieval, live-synced to every laptop.</span></li>
          <li><b>Senior-admin dashboard</b>
            <span>Documents, people, approvals and audit held by faculty / executives.</span></li>
          <li><b>Honest abstention</b>
            <span>No document, no answer. Gaps land in the admin unanswered inbox.</span></li>
        </ul>
      </div>
    <section className="panel" style={{ margin: 0 }}>
      <h1>Login to Eva</h1>
      <p className="sub">Your account decides your workspace and role.
        Members chat, admins hold the dashboard, auditors read.</p>
      <form onSubmit={submit}>
        <div className="field"><label>Username</label>
          <input value={username} onChange={(e) => setUsername(e.target.value)}
            autoComplete="username" placeholder="e.g. aashish" /></div>
        <div className="field"><label>Password</label>
          <input type="password" value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password" placeholder="Your password" /></div>
        {needsTotp && (
          <div className="field"><label>Authenticator code (two-step verification)</label>
            <input value={totp} onChange={(e) => setTotp(e.target.value)}
              inputMode="numeric" autoComplete="one-time-code"
              placeholder="6-digit code" /></div>
        )}
        <button className="primary" type="submit" disabled={busy} style={{ width: "100%" }}>{busy ? "Logging in…" : "Login →"}</button>
      </form>
      {error && <div className="err" role="alert">{error}</div>}
      <button type="button" onClick={() => { window.location.href = "/api/auth/google"; }}
        style={{ width: "100%", marginTop: 12, background: "#fff", color: "var(--teal)",
          border: "2px solid var(--teal)", padding: "13px 20px", fontWeight: 800 }}>
        Sign in with Google (VVCE mail only)
      </button>
      <p className="sub" style={{ marginTop: 18 }}>
        New organisation?{" "}
        <button onClick={onCreateOrg}
          style={{ border: 0, background: "none", color: "var(--brand)",
            fontWeight: 700, padding: 0 }}>
          Create your workspace
        </button>
      </p>
    </section>
    </div>
  );
}
