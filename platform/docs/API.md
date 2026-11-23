# API v1

Same origin `/api/v1`. JSON only; no query parameters. All mutations require an exact `Origin` matching LX_ORIGIN and `Content-Type: application/json`. Authenticated mutations additionally require `X-CSRF-Token` returned by login or `/auth/me`. Session cookie is opaque/HttpOnly/SameSite Strict; Secure and __Host- prefix when HTTPS is configured. API has no CORS access. Payload maximum 8192 bytes. No body/query/role fields can set the authenticated tenant or actor.

| Method/path | Role | Input / result |
| --- | --- | --- |
| POST /auth/login | Unauthenticated | `{email,password}` for seeded synthetic.test accounts. Returns `{user,csrf}` and a new session cookie; rotates the cookie presented at login. |
| GET /auth/me | Parent/club | Own identity, CSRF token and purpose/scope/scenario choices. |
| POST /auth/logout | Parent/club | `{}`; invalidate session, expire cookie. |
| GET /parents | Club | Same-tenant seeded parent IDs/fictional subject refs only. |
| POST /requests | Club | `{parentId,purpose,scopes,scenario,expiresInMinutes}`; creates `{request}` with HTTP 201. |
| GET /requests | Parent/club | Tenant list; parent sees only assigned requests. `{requests:[...]}`. |
| GET /requests/{id} | Parent/club | Scoped request plus persistent `history`. Audits access. |
| POST /requests/{id}/consent | Assigned parent | `{decision:"authorize",scopes:[...]}` or `{decision:"reject",scopes:[]}`. Commits consent and processes durable local jobs. |
| POST /requests/{id}/revoke | Assigned parent | `{}`; revoke authorization, cancel job and withhold/clear current released claims. |
| POST /requests/{id}/retry | Club | `{}`; requires unavailable state, active consent, elapsed backoff and remaining retry budget. Automatic worker may already have retried. |
| POST /requests/{id}/simulator-events | Club | `{eventId:"SYN-EVENT-review-1"}`. Test-only deterministic delivery; no arbitrary status/claims accepted. Repeated identical event returns `{duplicate:true,applied:false}`. |
| GET /audit | Parent/club | Last 100 scoped audit events; parent limited to own access/assigned requests. Global chain sequence/neighbor tenant information is not exposed. Full verification is offline `npm run audit:verify`. |
| GET /health | Public | Liveness and synthetic mode; not a compliance or external-provider readiness check. |

Purpose enum: `club_registration`, `age_band_check`, `participation_eligibility`. Requested/consented scopes: `verification_status` (required), `age_band`, `eligibility`; maximum three unique scopes. Parent cannot expand the requested set. Scenario enum: `pending`, `verified`, `rejected`, `expired`, `revoked`, `unavailable`. Expiry: integer 1–4320 minutes. Unknown fields (including national IDs, documents, tenantId, role, status) are rejected. Parent is a same-tenant existing synthetic account, not user-supplied personal information.

A request contains id, purpose, recipient, subjectRef, requestedScopes, scenario, status, createdAt/expiresAt (epoch milliseconds), consent summary, outcome or null, provider descriptor. Only a currently verified request with unexpired authorized consent releases outcome. Example minimal outcome: `{verification_status:"verified"}`; optional synthetic claim values are `age_band:"synthetic_u16"` and `eligibility:"eligible"`. No real identity details are represented.

Status history includes awaiting_consent → consented → pending → scenario outcome. A parent's rejection never creates a provider job. Provider-unavailable cycles pending → unavailable, with 2s/4s backoff before remaining attempts; third failure exhausts the budget. Request expiry and parent revocation are enforced before reads, delivery and retries, with persistent transitions. Provider pending is not fabricated as success.

Errors: `{error:{code,message,requestId}}`, matching X-Request-ID response header. Codes include invalid_input/invalid_scope/invalid_parent/invalid_expiry/invalid_json (400), authentication_required/session_expired/invalid_credentials (401), forbidden/origin_rejected/csrf_rejected (403), not_found (404), method_not_allowed (405), invalid_state/retry_not_allowed/retry_exhausted/conflicting_event (409), body_too_large (413), json_required (415), login_throttled/retry_backoff (429), provider_unavailable (503), internal_error (500). No stack, SQL, credentials or raw provider errors appear in responses. Cross-tenant/nonassigned objects return the same 404 as nonexistent objects.

No production callback/webhook endpoint is implemented. Do not treat the simulator-events route as an NSID webhook or a status administration interface. There is no signup, document upload, payment, real verification, authentication federation or subscription API.
