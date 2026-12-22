"use client";
import { useState } from "react";

export default function SetupForm({ onCreated, onBackToLogin }) {
  const [form, setForm] = useState({ org_name: "", topics: "", admin_name: "",
    admin_title: "", admin_department: "", admin_email: "", username: "", password: "" });
  const [error, setError] = useState("");
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function submit() {
    const r = await (await fetch("/api/setup", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    })).json();
    if (r.error) { setError(r.error); return; }
    onCreated(r);
  }

  return (
    <section className="panel setup">
      <h1>Create your organisation</h1>
      <p className="sub">Eva starts empty. You create the workspace and your admin
        profile, upload real documents, and Eva answers only from them, with the
        source cited. Nothing is pre-filled.</p>
      <div className="field"><label>Organisation name</label>
        <input value={form.org_name} onChange={set("org_name")}
          placeholder="e.g. VVCE — CSE (AI & ML) Department" /></div>
      <div className="field"><label>Eva answers questions about</label>
        <input value={form.topics} onChange={set("topics")}
          placeholder="e.g. fees, syllabus, exams, library, leave" /></div>
      <div className="field"><label>Your name (admin)</label>
        <input value={form.admin_name} onChange={set("admin_name")} placeholder="e.g. HOD Office" /></div>
      <div className="field"><label>Your title</label>
        <input value={form.admin_title} onChange={set("admin_title")}
          placeholder="e.g. Head of Department" /></div>
      <div className="field"><label>Department</label>
        <input value={form.admin_department} onChange={set("admin_department")}
          placeholder="e.g. CSE (AI & ML)" /></div>
      <div className="field"><label>Email</label>
        <input value={form.admin_email} onChange={set("admin_email")}
          placeholder="e.g. hod@college.edu" /></div>
      <div className="field"><label>Admin username (login)</label>
        <input value={form.username} onChange={set("username")} autoComplete="username"
          placeholder="e.g. hod.cse" /></div>
      <div className="field"><label>Admin password</label>
        <input type="password" value={form.password} onChange={set("password")}
          autoComplete="new-password" placeholder="At least 8 characters" /></div>
      <button className="primary" onClick={submit}>Create workspace</button>
      {onBackToLogin && <p className="sub" style={{ marginTop: 14 }}>
        Already have an account?{" "}
        <button onClick={onBackToLogin} style={{ border: 0, background: "none",
          color: "var(--brand)", fontWeight: 700, padding: 0 }}>Login</button></p>}
      {error && <div className="err" role="alert">{error}</div>}
    </section>
  );
}
