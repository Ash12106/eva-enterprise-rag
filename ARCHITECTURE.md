# Eva: Zero-Trust Enterprise RAG Architecture

Thesis: trust nothing by default. Every request proves who it is, which
tenant it belongs to, and whether its question sits inside that tenant's
scope, before any document is touched.

## 1. Identity (verify explicitly)
- Browser users: username + scrypt-hashed password, HttpOnly session
  cookie, 7-day expiry, login rate limit (8 failures, 5-minute lock).
- Service clients (Open Ultron laptop, integrations): tenant-scoped
  Bearer API token, shown once, stored as SHA-256 hash only, revocable
  instantly from the admin dashboard, scope-limited (chat).
- Roles: owner/admin write, auditor read, member chat. Enforced in API
  routes, never trusted from client input.

## 2. Tenant isolation (least privilege, blast-radius control)
- tenant_id comes from the session or token, never from request body.
- Every query filters tenant_id: documents, questions, policy, users,
  audit, approvals, tokens.
- Retrieval searches only the caller's tenant documents. Cross-tenant
  leakage is structurally impossible in the query layer, and the admin
  dashboard shows the live isolation count.

## 3. Guardrails (assume breach, gate before retrieval)
- Gate order: blocked phrases, general-knowledge patterns, topic scope,
  then retrieval. Refused questions never reach the document store.
- Strictness modes (strict / balanced / open) set by senior admin.
- Sanitization redacts email, phone, USN patterns before storage/display.
- Policy version sync: admin change bumps version, every laptop polls
  /api/guardrails every 3 seconds and enforces the new version.
- Honest abstention: weak match returns unanswered, lands in admin
  inbox, never a guessed answer. Every answer cites its source document.

## 4. PrivateLink pattern (private connectivity)
- Eva server runs inside the organisation network (or demo hotspot).
- Service clients reach /api/v1/chat privately with their token; no
  public endpoint, no shared admin credential on the client laptop.
- Production mapping: AWS PrivateLink / Azure Private Endpoint /
  GCP Private Service Connect expose Eva to tenant VPCs without
  internet traversal; token + tenant scope stay identical.
- Security headers on every response; no camera/mic/geolocation.

## 5. Audit and approval (continuous verification)
- Audit log: uploads, deletes, user adds, policy changes, token
  create/revoke, profile and password changes, with actor + timestamp.
- Action requests (tickets) require admin approval before execution.
- Question log stores outcome, citation, policy version per question.

## Honest limits (demo build)
- Retrieval is TF-IDF keyword matching, no embeddings or LLM synthesis.
- SQLite single file; production moves to Postgres with row-level
  security mirroring the same tenant_id rule.
- PrivateLink here is the pattern (private network + scoped token);
  cloud PrivateLink provisioning needs the organisation's cloud account.

## 6. Personal records (fee, result, attendance)
- Stored per user_id + tenant_id. Admin sets them; members cannot create,
  edit or delete any record (403).
- Chat gate runs before retrieval: "my fee / my results" returns only the
  logged-in user's rows. Asking about another person by name, pronoun or
  USN is refused. Service tokens cannot read personal records.
- Stored question log and chat history keep a redacted marker, never the
  value. Viewing your own record is audit-logged without the value.

## Production AI patterns (added 23 Dec 2026)
1. Agent orchestration: supervisor routes every question through guardrail
   agent, retrieval agent, action agent. Write actions queue for human
   approval, nothing executes without admin decision. Trace returned per answer.
2. LLM gateway: /api/v1/chat is the single proxy point. Per-token budget,
   per-minute rate limit, usage counter, instant revoke, retrieval-only
   failover when no model key is configured.
3. Hybrid RAG: TF-IDF + title boost + exact-phrase boost, answers cite the
   source document, abstains when coverage is low.
