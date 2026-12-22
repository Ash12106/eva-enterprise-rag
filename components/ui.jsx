"use client";

export function Avatar({ name, large }) {
  const initials = (name || "?").trim().split(/\s+/).slice(0, 2)
    .map((w) => w[0].toUpperCase()).join("");
  return <span className={`avatar${large ? " lg" : ""}`} aria-hidden="true">{initials}</span>;
}

export function StatusPills({ policy, syncNote }) {
  return (
    <div className="status">
      <span className="pill live">● Live sync <b>policy v{policy?.version ?? "–"}</b></span>
      <span className="pill">Guardrails <b>{policy?.strictness ?? "–"}</b></span>
      <span className="pill">Sanitization <b>{policy ? (policy.sanitize ? "ON" : "OFF") : "–"}</b></span>
      <span className="pill">{syncNote}</span>
    </div>
  );
}

export function KpiCard({ value, label }) {
  return (
    <div className="kpi">
      <div className="n">{value}</div>
      <div className="l">{label}</div>
    </div>
  );
}

export function Box({ title, children }) {
  return (
    <div className="box">
      <h3>{title}</h3>
      {children}
    </div>
  );
}

export function LogList({ items, empty, render }) {
  if (!items.length) return <div className="empty">{empty}</div>;
  return (
    <ul className="log">
      {items.map((item, i) => <li key={item.id ?? i}>{render(item)}</li>)}
    </ul>
  );
}

export function PersonRow({ person }) {
  return (
    <span className="person">
      <Avatar name={person.name} />
      <span>
        {person.name}{" "}
        <span className="meta">
          ({person.role}
          {person.title ? ` · ${person.title}` : ""}
          {person.department ? ` · ${person.department}` : ""})
        </span>
        {person.email ? <><br /><span className="meta">{person.email}</span></> : null}
      </span>
    </span>
  );
}
