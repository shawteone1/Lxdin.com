# Architecture decisions and threat model — before implementation

2026-11-23. Review base: 338ba887badfc09be6280cd6fe155eb407934266. Branch: codex/lxdin-enterprise-platform-v1. Existing commercial public/, scripts, logo masters, demo and release refs remain unchanged. The operational application lives only in platform/ and never serves/imports the commercial website.

## Decisions

- Node.js 24 LTS, built-in HTTP/crypto/node:sqlite, zero third-party runtime packages. SQLite is a relational single-host test store with versioned migrations, foreign keys, WAL and FULL synchronization. Single application instance and local persistent disk are deliberate constraints. Multi-instance deployment/PostgreSQL/RLS need further review; node:sqlite can emit experimental warnings.
- Every API query uses the authenticated tenant; parents additionally match the assigned parent ID. Cross-tenant objects return 404. Client roles, tenant IDs, actor IDs and statuses are never trusted. Composite foreign keys enforce request/parent tenant consistency. Offline seed creates two organizations and four synthetic accounts; no signup/admin feature.
- Scrypt hashes/random salts; random opaque sessions stored as SHA256 digests. HttpOnly, SameSite Strict, host-only cookies; Secure on HTTPS. Absolute/idle expiry, login rotation and logout enforced server-side. Exact Origin, JSON-only mutations and session CSRF tokens. Persistent login throttles; no CORS permissions.
- Closed synthetic subject references, enumerated purposes and claims. No names, dates of birth, national IDs, health/payment data or document uploads. Club can request status, age band, eligibility; parent authorizes only selected requested claims including status. Immutable purpose/recipient; revocation/expiry immediately withhold outcomes.
- Relational consent, requests, append-only status history, persistent provider jobs/events and audits. Transactional jobs persist authorization before submission. Every delivery/retry checks current consent, scope and expiry. Bounded backoff; idempotent events; no late resurrection. Club-only simulated event delivery is explicitly a local test control, not a production webhook.
- Versioned vendor-neutral adapter v1; deterministic NSID simulator only. Pending, verified, rejected, expired, revoked, unavailable. No NSID credentials/endpoints/SDK/network requests or undocumented compatibility claims. Real capabilities require contract/API confirmation.
- Append-only SQL triggers and HMAC-linked audit rows, verified at startup, with key outside DB/source. Transaction rolls back if audit fails. DB/filesystem/key administrator is trusted. This does NOT prevent privileged tail truncation without an independent external checkpoint/WORM sink. Such anchoring is a production requirement.
- Same-origin static application UI using copied approved logo bytes. Self-only CSP, no inline scripts, no framing, no analytics. Stable safe API errors/correlation IDs; JSON logs never contain bodies, passwords, cookies, tokens or provider payloads.

## Threat model / tradeoffs

IDOR/tenant leakage: server-scoped SQL and principal tests. Consent bypass/races: consent checked in the same transaction as state/event application; no external await in transactions. Future real network adapters require atomic leased outbox dispatch and equivalent checks on both sides of network boundaries.

CSRF/session fixation: Origin+CSRF+JSON, Secure cookies on remote HTTPS, rotation and expiry, no tokens in URL/localStorage. Injection/XSS/body abuse: parameterized SQL, strict allowlisted schemas/body limits, textContent UI and CSP/timeouts. Replay/status forgery: immutable scenario, derived events/claims, unique event IDs and payload digest; late events never restore consent.

Restart/tampering: FULL-sync transactions, durable jobs, startup HMAC verification, append-only triggers. DB/backups are not encrypted by the application; host disk encryption and access controls are required. Persistent login throttles and bounded retries do not replace edge rate/DoS controls. Synchronous SQLite is appropriate for isolated tests, not an Internet-scale service.

## Boundaries / integration readiness

Synthetic data only. No production deployment, GitHub publishing workflows, DNS/GoDaddy or commercial-file changes. Environment supplies audit key and seed password; no real secrets committed. Before a real NSID sandbox: obtain documented auth/API schemas, supported statuses/claims, consent/revocation semantics, signed callbacks/idempotency, retention/data-processing terms; add secrets management, TLS/host/access review, external audit anchoring and independent security assessment. No compliance certification is claimed.
