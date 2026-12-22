"use client";
import { useEffect, useState } from "react";
import { Avatar } from "./ui.jsx";

const ROLE_HELP = {
  owner: "Full control: dashboard, documents, guardrails, people.",
  admin: "Dashboard, documents, guardrails and people management.",
  member: "Chat only, inside the guardrails the admin set.",
  viewer: "Auditor: reads the dashboard, changes nothing.",
};

export default function ProfilePanel({ tenant, me, onSaved }) {
  const [form, setForm] = useState(me);
  const [msg, setMsg] = useState("");
  useEffect(() => { setForm(me); setMsg(""); }, [me.id]);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function save() {
    const r = await (await fetch("/api/profile", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    })).json();
    if (r.error) { setMsg(r.error); return; }
    setMsg("Profile saved.");
    onSaved(r.user);
  }

  return (
    <section className="panel" style={{ maxWidth: 640 }}>
      <div className="profile-head">
        <Avatar name={form.name} large />
        <div>
          <h1 style={{ margin: 0 }}>{form.name}</h1>
          <span className="role-tag">{me.role}</span>{" "}
          <span className="sub" style={{ display: "inline" }}>{tenant.name}</span>
          <p className="sub" style={{ margin: "6px 0 0" }}>{ROLE_HELP[me.role]}</p>
        </div>
      </div>
      <div className="field"><label>Full name</label>
        <input value={form.name || ""} onChange={set("name")} /></div>
      <div className="field"><label>Title</label>
        <input value={form.title || ""} onChange={set("title")}
          placeholder={me.role === "member" ? "e.g. Student, Sem V" : "e.g. Head of Department"} /></div>
      <div className="field"><label>Department</label>
        <input value={form.department || ""} onChange={set("department")}
          placeholder="e.g. CSE (AI & ML)" /></div>
      <div className="field"><label>Email</label>
        <input value={form.email || ""} onChange={set("email")} placeholder="you@college.edu" /></div>
      <div className="field"><label>About</label>
        <textarea rows={3} value={form.bio || ""} onChange={set("bio")}
          placeholder="One line about what you do here." /></div>
      <div className="field"><label>Username (login, fixed)</label>
        <input value={me.username || ""} disabled /></div>
      <div className="field"><label>Current password (only to change password)</label>
        <input type="password" value={form.current_password || ""}
          onChange={set("current_password")} autoComplete="current-password" /></div>
      <div className="field"><label>New password (leave blank to keep)</label>
        <input type="password" value={form.new_password || ""}
          onChange={set("new_password")} autoComplete="new-password"
          placeholder="At least 8 characters" /></div>
      <p className="sub">Role is set by the admin and cannot be changed here.
        Member since {me.created_at}.</p>
      <button className="primary" onClick={save}>Save profile</button>
      {msg && <div className="err" style={{ color: "var(--ok)" }}>{msg}</div>}
    </section>
  );
}
