"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import SetupForm from "../components/SetupForm.jsx";
import LoginForm from "../components/LoginForm.jsx";
import ChatPanel from "../components/ChatPanel.jsx";
import AdminDashboard from "../components/AdminDashboard.jsx";
import ProfilePanel from "../components/ProfilePanel.jsx";
import { Avatar, StatusPills } from "../components/ui.jsx";

export default function Page() {
  const [me, setMe] = useState(undefined); // undefined = checking session
  const [tenant, setTenant] = useState(null);
  const [authView, setAuthView] = useState("login");
  const [view, setView] = useState("chat");
  const [policy, setPolicy] = useState(null);
  const [syncNote, setSyncNote] = useState("All laptops enforce the same policy");
  const [syncEvent, setSyncEvent] = useState(null);
  const lastVersion = useRef(null);

  useEffect(() => {
    fetch("/api/auth/me").then((r) => r.json()).then((s) => {
      setMe(s.user);
      setTenant(s.tenant);
    }).catch(() => setMe(null));
  }, []);

  const pollPolicy = useCallback(async () => {
    if (!tenant) return;
    try {
      const g = await (await fetch(`/api/guardrails?tenant_id=${tenant.id}`)).json();
      if (g.error) return;
      setPolicy(g);
      if (lastVersion.current !== null && g.version !== lastVersion.current) {
        setSyncNote(`Synced live at ${g.updated_at} by ${g.updated_by}`);
        setSyncEvent(`Admin updated guardrails, access or sanitization. This laptop ` +
          `now enforces policy v${g.version}, strictness ${g.strictness}, ` +
          `sanitization ${g.sanitize ? "ON" : "OFF"}.`);
      }
      lastVersion.current = g.version;
    } catch {}
  }, [tenant?.id]);

  useEffect(() => {
    lastVersion.current = null;
    pollPolicy();
    const id = setInterval(pollPolicy, 3000);
    return () => clearInterval(id);
  }, [pollPolicy]);

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setMe(null); setTenant(null); setPolicy(null); setView("chat");
  }

  function onAuthed(r, nextView) {
    setMe(r.user);
    setTenant(r.tenant);
    setView(nextView);
  }

  if (me === undefined) return <main id="main"><p className="sub">Loading Eva…</p></main>;

  return (
    <>
      <a className="skip-link" href="#main">Skip to main content</a>
      <header>
        <div>
          <div className="logo"><span className="logo-mark">E</span>Eva<span>.</span></div>
          <div className="tag">Every organisation gets its own AI assistant, on one shared server.</div>
        </div>
        {me && tenant && (
          <div className="head-controls">
            <div>
              <label>Organisation</label>
              <div style={{ fontWeight: 700, padding: "10px 0" }}>{tenant.name}</div>
            </div>
            <div>
              <label>Logged in as</label>
              <div style={{ fontWeight: 700, padding: "10px 0" }}>
                {me.name} ({me.role})
              </div>
            </div>
            <button onClick={() => setView("profile")} title="My profile"
              style={{ border: 0, background: "none", padding: 0 }}>
              <Avatar name={me.name} />
            </button>
            <button onClick={logout}>
              Logout
            </button>
          </div>
        )}
      </header>

      <main id="main">
        {!me ? (
          authView === "login" ? (
            <LoginForm
              onLoggedIn={(r) => onAuthed(r, r.user.role === "member" ? "chat" : "admin")}
              onCreateOrg={() => setAuthView("setup")} />
          ) : (
            <SetupForm
              onCreated={(r) => onAuthed(r, "admin")}
              onBackToLogin={() => setAuthView("login")} />
          )
        ) : (
          <>
            <StatusPills policy={policy} syncNote={syncNote} />
            <nav className="tabs" aria-label="Eva sections">
              <button className={view === "chat" ? "active" : ""}
                onClick={() => setView("chat")}>Ask Eva</button>
              <button className={`admin${view === "admin" ? " active" : ""}`}
                onClick={() => setView("admin")}>Admin dashboard</button>
              <button className={view === "profile" ? "active" : ""}
                onClick={() => setView("profile")}>My profile</button>
            </nav>
            {view === "chat" && <ChatPanel tenant={tenant} me={me} syncEvent={syncEvent} />}
            {view === "admin" && (
              <AdminDashboard tenant={tenant} me={me} policyVersion={policy?.version}
                onUsersChanged={() => {}} />
            )}
            {view === "profile" && (
              <ProfilePanel tenant={tenant} me={me} onSaved={setMe} />
            )}
          </>
        )}
      </main>
      <footer className="footer">
        <span>Eva runs on your server. Documents and questions stay in your database.</span>
        <span>Guardrail gate runs before retrieval · every answer cited · audit-logged</span>
      </footer>
    </>
  );
}
