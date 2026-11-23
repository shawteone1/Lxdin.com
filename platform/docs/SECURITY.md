# Security controls and remaining gaps

This is an isolated synthetic operational test application, not a production assurance/certification claim.

| Control | Implemented / evidence |
| --- | --- |
| Authentication | Explicit seeded accounts; scrypt random salts; generic failures; persistent keyed login throttle. No default runtime password. |
| Session security | Random 256-bit opaque cookie, hashed DB token, HttpOnly/SameSite Strict, host-only path, Secure/__Host- on HTTPS; rotation/logout and absolute/idle expiry. Sessions persist across process restart. |
| CSRF / request origin | Exact configured Origin on all writes, JSON content type, CSRF token on authenticated writes; no CORS. Wrong/missing/non-ASCII tokens fail safely. |
| Role / tenant isolation | Server route roles, organization predicates on every record read/action, parent assignment filters and composite database FKs. No client-supplied role/tenant/status authority. |
| Consent | Immutable purpose/recipient and requested scopes; parent-selected subset; one initial decision; immediate revocation/expiration; new authorization requires new request. |
| Minimized outcomes | Only currently authorized normalized claims released; no raw identity/provider payload or documents. Revocation/expiry clears current result. |
| Replay/status integrity | Unique provider+event IDs and digest; duplicate no-op; conflict rejected; late events ignored/blocked. No arbitrary status-change API. |
| Persistence / recovery | Relational WAL/FULL-sync DB, explicit migrations/checksums, durable bounded jobs, process restart tests. |
| Audit/history | HMAC chain/key outside DB; startup verification; immutable triggers on audit/history/events; audit/write failures roll back transactions. Access/consent/submission/status/retry/replay recorded. |
| Input/output hardening | Allowlisted schemas/enums, parameterized SQL, 8KB JSON limit, safe JSON errors/correlation IDs, textContent UI, self-only CSP/nosniff/frame restrictions. |
| Operations | Safe JSON stdout logs omit bodies/tokens/passwords; timeouts; local binding by default. No external NSID call paths or production configuration. |

Remaining gaps / required host controls:

- Independent security review, formal penetration/accessibility testing, native iPad Safari/WebKit coverage and production load/DoS testing are not completed. Chromium viewport tests are not native-device certification.
- Test passwords are operator-supplied; no MFA/SSO, account lifecycle, password reset/recovery, guardian proofing, invitation or organization administration. Parent/guardian role and one dependent association are explicit synthetic fixtures.
- SQLite single-process/single-local-volume constraint. No distributed leases/workers, HA or automatic failover. Synchronous cryptography/DB may block under load. Edge/network rate limiting, firewall restrictions and TLS termination are required for any remote host.
- Host encryption, managed secrets, monitoring/alerts, backup/restore operations, retention/deletion policy and incident response require owner configuration/review. Application DB is not encrypted.
- The audit chain does not stop a privileged administrator with DB/key access, nor prove non-truncation without external signed checkpoints/WORM storage. No external audit sink is configured.
- Only three bounded attempts with deterministic local outcomes; pending remains pending. Future real provider callbacks need signature verification, replay/order protections and async leased job dispatch. No live/NSID sandbox compatibility or data-processing compliance is claimed.
- JSON liveness endpoint is not a complete readiness/integrity attestation. Run audit:verify offline and monitor worker_failed/error logs. No automatic key rotation or migration downgrade exists.

Recommendation: **READY for isolated synthetic acceptance and NSID technical contract/adapter review. NOT READY to connect an actual NSID sandbox or real identities** until the API/auth/callback/retention semantics in PROVIDER.md are confirmed and the separate hosting/security gates above are satisfied. No external permissions were needed to build this local simulated foundation; no credentials or live calls were used.
