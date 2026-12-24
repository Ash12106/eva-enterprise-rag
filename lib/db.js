import { DatabaseSync } from "node:sqlite";
import path from "node:path";
import crypto from "node:crypto";

const dbPath = path.join(process.cwd(), "eva.db");
let db;

export function getDb() {
  if (!db) {
    db = new DatabaseSync(dbPath);
    db.exec(`
      PRAGMA foreign_keys = ON;
      CREATE TABLE IF NOT EXISTS tenants(
        id INTEGER PRIMARY KEY, name TEXT NOT NULL, topics TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS users(
        id INTEGER PRIMARY KEY, tenant_id INTEGER NOT NULL REFERENCES tenants(id),
        name TEXT NOT NULL, role TEXT NOT NULL, title TEXT NOT NULL DEFAULT '',
        department TEXT NOT NULL DEFAULT '', email TEXT NOT NULL DEFAULT '',
        bio TEXT NOT NULL DEFAULT '', username TEXT UNIQUE, totp_secret TEXT,
        totp_enabled INTEGER NOT NULL DEFAULT 0, google_email TEXT,
        password_hash TEXT, created_at TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS documents(
        id INTEGER PRIMARY KEY, tenant_id INTEGER NOT NULL REFERENCES tenants(id),
        title TEXT NOT NULL, text TEXT NOT NULL, uploaded_by TEXT NOT NULL,
        created_at TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS policy(
        tenant_id INTEGER PRIMARY KEY REFERENCES tenants(id),
        version INTEGER NOT NULL DEFAULT 1,
        strictness TEXT NOT NULL DEFAULT 'strict',
        sanitize INTEGER NOT NULL DEFAULT 1,
        updated_at TEXT NOT NULL, updated_by TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS blocked_phrases(
        id INTEGER PRIMARY KEY, tenant_id INTEGER NOT NULL, phrase TEXT NOT NULL,
        UNIQUE(tenant_id, phrase));
      CREATE TABLE IF NOT EXISTS questions(
        id INTEGER PRIMARY KEY, tenant_id INTEGER NOT NULL, asked_by TEXT NOT NULL,
        role TEXT NOT NULL, question TEXT NOT NULL, outcome TEXT NOT NULL,
        citation TEXT, answer TEXT, policy_version INTEGER NOT NULL, created_at TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS audit(
        id INTEGER PRIMARY KEY, tenant_id INTEGER NOT NULL, who TEXT NOT NULL,
        change TEXT NOT NULL, created_at TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS actions(
        id INTEGER PRIMARY KEY, tenant_id INTEGER NOT NULL, request TEXT NOT NULL,
        requested_by TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending approval',
        decided_by TEXT, created_at TEXT NOT NULL);
          CREATE TABLE IF NOT EXISTS personal_records(
        id INTEGER PRIMARY KEY, tenant_id INTEGER NOT NULL REFERENCES tenants(id),
        user_id INTEGER NOT NULL REFERENCES users(id), kind TEXT NOT NULL,
        label TEXT NOT NULL, value TEXT NOT NULL, updated_by TEXT NOT NULL,
        updated_at TEXT NOT NULL, UNIQUE(user_id,kind,label));
      CREATE TABLE IF NOT EXISTS api_tokens(
        id INTEGER PRIMARY KEY, tenant_id INTEGER NOT NULL REFERENCES tenants(id),
        name TEXT NOT NULL, token_hash TEXT NOT NULL, scope TEXT NOT NULL DEFAULT 'chat',
        created_by TEXT NOT NULL, created_at TEXT NOT NULL, revoked_at TEXT);
      CREATE TABLE IF NOT EXISTS sessions(
        token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id),
        created_at TEXT NOT NULL, expires_at TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS admin_layouts(
        user_id INTEGER PRIMARY KEY REFERENCES users(id),
        tenant_id INTEGER NOT NULL REFERENCES tenants(id),
        layout TEXT NOT NULL, updated_at TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS ai_drafts(
        id INTEGER PRIMARY KEY, tenant_id INTEGER NOT NULL REFERENCES tenants(id),
        kind TEXT NOT NULL, title TEXT NOT NULL, prompt TEXT NOT NULL,
        body TEXT NOT NULL, citation TEXT,
        status TEXT NOT NULL DEFAULT 'pending approval',
        created_by TEXT NOT NULL, decided_by TEXT,
        created_at TEXT NOT NULL, decided_at TEXT);
      CREATE TABLE IF NOT EXISTS user_warnings(
        id INTEGER PRIMARY KEY, tenant_id INTEGER NOT NULL REFERENCES tenants(id),
        user_id INTEGER REFERENCES users(id), user_name TEXT NOT NULL,
        message TEXT NOT NULL, created_by TEXT NOT NULL,
        created_at TEXT NOT NULL, acknowledged_at TEXT);
      CREATE TABLE IF NOT EXISTS live_reviews(
        tenant_id INTEGER NOT NULL, asked_by TEXT NOT NULL,
        reviewed_at TEXT NOT NULL, reviewed_by TEXT NOT NULL,
        PRIMARY KEY(tenant_id, asked_by));
    `);
    // Migrate older databases created before auth existed.
    const cols = db.prepare("PRAGMA table_info(users)").all().map((c) => c.name);
    if (!cols.includes("username")) db.exec("ALTER TABLE users ADD COLUMN username TEXT");
    if (!cols.includes("password_hash")) db.exec("ALTER TABLE users ADD COLUMN password_hash TEXT");
    const qcols = db.prepare("PRAGMA table_info(questions)").all().map((c) => c.name);
    if (!qcols.includes("answer")) db.exec("ALTER TABLE questions ADD COLUMN answer TEXT");
    if (!cols.includes("totp_secret")) db.exec("ALTER TABLE users ADD COLUMN totp_secret TEXT");
    if (!cols.includes("totp_enabled")) db.exec("ALTER TABLE users ADD COLUMN totp_enabled INTEGER NOT NULL DEFAULT 0");
    if (!cols.includes("google_email")) db.exec("ALTER TABLE users ADD COLUMN google_email TEXT");
    const tcols = db.prepare("PRAGMA table_info(api_tokens)").all().map((c) => c.name);
    if (!tcols.includes("budget")) db.exec("ALTER TABLE api_tokens ADD COLUMN budget INTEGER NOT NULL DEFAULT 1000");
    if (!tcols.includes("used")) db.exec("ALTER TABLE api_tokens ADD COLUMN used INTEGER NOT NULL DEFAULT 0");
    if (!tcols.includes("rate_per_min")) db.exec("ALTER TABLE api_tokens ADD COLUMN rate_per_min INTEGER NOT NULL DEFAULT 30");
  }
  return db;
}

export const now = () => new Date().toISOString().slice(0, 19).replace("T", " ");
export const ROLES = ["owner", "admin", "member", "viewer"];
export const ADMIN_WRITE = new Set(["owner", "admin"]);
export const ADMIN_READ = new Set(["owner", "admin", "viewer"]);

export function audit(db, tenantId, who, change) {
  db.prepare("INSERT INTO audit(tenant_id,who,change,created_at) VALUES(?,?,?,?)")
    .run(tenantId, who, change, now());
}

export function bumpPolicy(db, tenantId, who, change) {
  db.prepare("UPDATE policy SET version=version+1, updated_at=?, updated_by=? WHERE tenant_id=?")
    .run(now(), who, tenantId);
  const { version } = db.prepare("SELECT version FROM policy WHERE tenant_id=?").get(tenantId);
  audit(db, tenantId, who, `${change} (policy v${version})`);
  return version;
}

export function guardrailsPayload(db, tenantId) {
  const pol = db.prepare("SELECT * FROM policy WHERE tenant_id=?").get(tenantId);
  const blocked = db.prepare(
    "SELECT phrase FROM blocked_phrases WHERE tenant_id=? ORDER BY phrase")
    .all(tenantId).map((r) => r.phrase);
  return {
    tenant_id: tenantId, version: pol.version, strictness: pol.strictness,
    sanitize: Boolean(pol.sanitize), blocked_phrases: blocked,
    updated_at: pol.updated_at, updated_by: pol.updated_by,
    access: { admin_write: [...ADMIN_WRITE], admin_read: [...ADMIN_READ], member: "chat only" },
  };
}

export function getTenantUser(db, tenantId, userId) {
  const tenant = db.prepare("SELECT * FROM tenants WHERE id=?").get(tenantId);
  const user = db.prepare("SELECT * FROM users WHERE id=? AND tenant_id=?").get(userId, tenantId);
  return { tenant, user };
}

export const json = (obj, status = 200) =>
  Response.json(obj, { status, headers: { "Access-Control-Allow-Origin": "*" } });


export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password, stored) {
  if (!stored || !stored.includes(":")) return false;
  const [salt, hash] = stored.split(":");
  const candidate = crypto.scryptSync(password, salt, 64);
  return crypto.timingSafeEqual(candidate, Buffer.from(hash, "hex"));
}

export function createSession(db, userId) {
  const token = crypto.randomBytes(32).toString("hex");
  const expires = new Date(Date.now() + 7 * 24 * 3600 * 1000)
    .toISOString().slice(0, 19).replace("T", " ");
  db.prepare("INSERT INTO sessions(token,user_id,created_at,expires_at) VALUES(?,?,?,?)")
    .run(token, userId, now(), expires);
  return token;
}

export function sessionCookie(token) {
  return `eva_session=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${7 * 24 * 3600}`;
}

export function currentUser(req) {
  const cookie = req.headers.get("cookie") || "";
  const match = cookie.match(/eva_session=([a-f0-9]+)/);
  if (!match) return null;
  const db = getDb();
  const row = db.prepare(
    `SELECT u.*, t.name AS tenant_name, t.topics AS tenant_topics
     FROM sessions s JOIN users u ON u.id = s.user_id
     JOIN tenants t ON t.id = u.tenant_id
     WHERE s.token = ? AND s.expires_at > ?`).get(match[1], now());
  if (!row) return null;
  const { password_hash, totp_secret, ...user } = row;
  const tenant = db.prepare("SELECT * FROM tenants WHERE id=?").get(user.tenant_id);
  return { db, user, tenant, token: match[1] };
}

export function publicUser(u) {
  if (!u) return null;
  const { password_hash, totp_secret, ...rest } = u;
  return rest;
}


export function createApiToken(db, tenantId, name, scope, createdBy) {
  const raw = "eva_" + crypto.randomBytes(24).toString("hex");
  const hash = crypto.createHash("sha256").update(raw).digest("hex");
  db.prepare(`INSERT INTO api_tokens(tenant_id,name,token_hash,scope,created_by,created_at)
    VALUES(?,?,?,?,?,?)`).run(tenantId, name, hash, scope, createdBy, now());
  return raw;
}

export function apiTokenContext(req) {
  const auth = req.headers.get("authorization") || "";
  const raw = auth.replace(/^Bearer\s+/i, "").trim();
  if (!raw.startsWith("eva_")) return null;
  const db = getDb();
  const hash = crypto.createHash("sha256").update(raw).digest("hex");
  const row = db.prepare(
    `SELECT t.*, tn.name AS tenant_name FROM api_tokens t
     JOIN tenants tn ON tn.id = t.tenant_id
     WHERE t.token_hash = ? AND t.revoked_at IS NULL`).get(hash);
  if (!row) return null;
  const tenant = db.prepare("SELECT * FROM tenants WHERE id=?").get(row.tenant_id);
  return { db, tenant, token: row };
}


const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
export function base32(buf) {
  let bits = 0, value = 0, out = "";
  for (const b of buf) {
    value = (value << 8) | b; bits += 8;
    while (bits >= 5) { out += B32[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}
export function base32Decode(str) {
  let bits = 0, value = 0; const out = [];
  for (const c of str.replace(/=+$/, "").toUpperCase()) {
    value = (value << 5) | B32.indexOf(c); bits += 5;
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Buffer.from(out);
}
export function totpCode(secret, at = Date.now()) {
  const counter = Math.floor(at / 30000);
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const hash = crypto.createHmac("sha1", base32Decode(secret)).update(msg).digest();
  const offset = hash[hash.length - 1] & 15;
  const code = ((hash[offset] & 127) << 24) | (hash[offset + 1] << 16) |
    (hash[offset + 2] << 8) | hash[offset + 3];
  return String(code % 1000000).padStart(6, "0");
}
export function verifyTotp(secret, code) {
  if (!secret || !/^\d{6}$/.test(code || "")) return false;
  return [-30000, 0, 30000].some((d) => totpCode(secret, Date.now() + d) === code);
}
export function newTotpSecret() { return base32(crypto.randomBytes(20)); }
