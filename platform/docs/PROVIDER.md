# Provider adapter v1 and NSID simulator

Contract identifier: `verification-adapter/v1`. `src/provider.mjs` implements a deterministic, entirely local adapter. Store accepts an adapter object with `id`, `version` and synchronous `submit(input)`; unsupported versions fail startup. Runtime selects the simulator only; no environment option selects a real provider.

Input: `{requestId, scenario, scopes, attempt}`. Request ID is LXDiN's opaque stable correlation reference. Scopes are the currently authorized subset, never requested-only scopes. No personal identifiers/documents are passed.

Result: either `{kind:"unavailable", code, retryable:true}` or `{kind:"event",event:{provider,adapterVersion,eventId,requestId,status,claims}}`. Event ID is deterministic from request+scenario. Canonical statuses: pending, verified, rejected, expired, revoked; unavailable is a retryable adapter failure, not a verification assertion. The application validates contract version/correlation/scopes/normalized claim values and fails safely on thrown/malformed responses. Retries are bounded to three total attempts. Raw vendor errors are not released or logged.

The normalized synthetic contract defines verification_status=verified, age_band=synthetic_u16 and eligibility=eligible. These values are fixtures, not claims about NSID's available fields. Pending/rejected/expired/revoked carry no claims. Pending remains pending; there is no undocumented vendor polling behavior.

Before submission, the application commits consent and a durable provider job. Before every job/delivery it rechecks current authorization and expiration. Successful verified outcomes contain only allowed claims. Provider events are unique by provider+eventId with a payload digest; identical repeats are no-ops, conflicts fail, and late events cannot resurrect withdrawn/expired outcomes. Append-only event/history records preserve the transition evidence.

Club-only POST simulator-events is a local test tool. It derives status/claims from the immutable scenario and accepts only an event identifier. It is not a real webhook or a way to set arbitrary statuses. Real callbacks, provider credentials and outbound networking are intentionally absent.

## NSID confirmation after contract execution

Obtain actual documented capabilities and sandbox terms before writing a real adapter:

- Authentication method, credential lifecycle, authorized scopes and tenant/account boundaries.
- Real resource models, request fields, supported verification types, correlation/idempotency semantics and rate limits.
- Actual status vocabulary/terminal states, expiration policy, allowed claims and age-band/eligibility semantics.
- Whether consent/revocation APIs exist, how withdrawal affects completed outcomes, recipient restrictions and retention/deletion behavior.
- Supported polling vs callbacks, callback signature verification/replay windows, event IDs, ordering and retry guarantees.
- Sandbox synthetic identities, testing limits, error taxonomy, timeouts, service availability, data geography and contractual processing/security obligations.

No endpoint URLs or undocumented API shapes are asserted here. The synchronous simulator is suitable for local deterministic tests. A real async adapter needs an independently reviewed durable outbox dispatcher with leases, timeout/retry policy, callback authentication, event ordering, security validation and equivalent consent checks around network boundaries.
