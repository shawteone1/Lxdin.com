# Qualification — LXDiN Enterprise Test Platform v1

Base commercial source: 338ba887badfc09be6280cd6fe155eb407934266. Branch: codex/lxdin-enterprise-platform-v1. All implementation/test/docs additions are inside platform/. No existing tracked repository file changed. Commercial release/review refs remained at the base SHA during qualification. No GoDaddy, DNS, hosting, live provider or other product operations were performed.

## Automated result

**26/26 Node API/model/security tests passed**, zero failures/skips. Actual stdout is evidence/api-tests.txt. Tests cover:

- Complete parent-authorized club workflow, purpose/recipient, selected scope minimization, persistent history/access audit and restart/session recovery.
- Tenant isolation, same-tenant nonassigned parent isolation, server-only role checks and cross-tenant foreign keys.
- Rejection without provider submission, immutable decision, scope escalation denial, revocation clearing outcomes and late-event non-resurrection.
- Request/consent expiry before and after verification, including a database/application restart.
- All six deterministic scenarios, provider failures/backoff/exhaustion, crash-gap queued-job recovery, concurrent decision contention, idempotent/conflicting events and malformed/throwing substitute adapters.
- Cookie attributes, rotation/logout, persistent sessions, absolute/idle expiry, HTTPS config, strict Origin/CSRF (including non-ASCII malformed tokens), content type/body limit, schema/unknown fields and method rejection.
- Persistent brute-force throttles, safe operational logs/errors, audit HMAC verification/key mismatch, append-only audit/history/provider guards, audit failure transaction rollback and migration/seed invariants.
- OpenAPI contract coverage and response field shape, exact approved logo bytes, isolated static routes/CSP.

`independent-runtime.txt` records copying platform/ outside the repository, clean npm installation, migration, seed, audit check, process startup and own UI/health responses. There are no runtime imports from commercial public/ or any other product. Tests also run from this standalone directory. Runtime Node packages: zero third-party dependencies. No database/session/key file is committed.

## Real browser result

**4/4 viewport journeys passed** in normal sandboxed Chromium, device-pixel ratio 2:

| Device | CSS viewport | Result |
| --- | --- | --- |
| Desktop | 1440×1000 | PASS |
| iPad landscape | 1024×768 | PASS |
| iPad portrait | 768×1024 | PASS |
| Phone | 390×844 | PASS |

Each journey signs into club and parent workspaces, creates a requirement, reviews/selectively authorizes, checks minimal released outcomes, replays an event twice, revokes, confirms outcome removal, reviews the audit trail and rejects another request. Desktop additionally stops/restarts the actual Node process and verifies durable data and session recovery. Tests inspect loaded logo dimensions, no horizontal overflow, no page JavaScript exceptions, no unexpected HTTP failures and no external requests. Initial unauthenticated /auth/me 401 is expected, not suppressed as a successful authentication check.

All screenshots are actual browser captures; selected role/device examples and machine-readable browser-results.json are in evidence/. Full regenerated artifacts are written to LX_BROWSER_ARTIFACTS (default /tmp/lxdin-platform-browser) by the repeatable browser runner. Passwords are cleared before workspace captures; only synthetic records appear.

Limits: Chromium viewport emulation is not native Safari/iPad/WebKit certification. No external private preview URL is claimed; no production host was used. No formal penetration test, full WCAG audit, load test, live NSID sandbox or production compliance qualification is claimed.

## Recommendation

Ready for an isolated synthetic user-acceptance environment and NSID contract/adapter mapping review. Not ready for actual NSID sandbox connectivity until documented interfaces/authentication/callback/revocation requirements and the security/hosting gates in PROVIDER.md, SECURITY.md and DEPLOYMENT.md are confirmed. This qualification does not authorize deployment or real data.
