# Synthetic player wallet, club paperwork and handoff

This extends the operational platform on `codex/lxdin-enterprise-platform-v1`.
Commercial `/public/`, login/session handling, CSRF, the existing NSID workflow and
Codespaces access controls are preserved. No external provider calls are made.

## Start or update the existing private Codespace

Keep port **4700 Private**. In the existing Codespace terminal, from the repository root:

```sh
git pull --ff-only origin codex/lxdin-enterprise-platform-v1
node platform/scripts/codespaces.mjs restart
node platform/scripts/codespaces.mjs review
```

The managed restart preserves the external SQLite database, audit key, credentials
and existing sessions. Schema migration 2 runs transactionally, preserving schema 1
records. Review performs the existing private HTTPS identity acceptance checks;
new wallet/paperwork browser journeys are separately repeatable with the command below.
Credentials remain in the existing private `credentials.txt` editor tab (or open it
with `node platform/scripts/codespaces.mjs credentials`). Never paste them into chat,
source files or public logs. Open only the actual HTTPS URL printed after the private
port and authenticated/anonymous checks succeed. See [CODESPACES.md](CODESPACES.md).

This task environment has no HTTP portal and GitHub lists no accessible Codespaces.
No live private HTTPS preview or native Safari test was available during implementation.
Do not treat the Codespaces creation link as an application preview.

## Short iPad walkthrough

1. **Parent / Player wallet:** add a fictional player; save emergency contact,
   alerts, insurance, physical and participation-clearance text documents. Add one
   predefined fictional payment method. Identity requests have their own controls.
2. **Club:** create the existing identity request for that parent. Save a custom
   form (questions, fictional `.txt` paperwork, retention days). Assign a checklist
   linking the request, player, selected healthcare fields, payment amount and form.
   Configure a named simulated destination and its status-field mapping.
3. **Parent:** authorize selected NSID outcomes. In Club paperwork, review the
   recipient, purpose, deadline and retention explanation. Select healthcare fields,
   access duration and transferable status fields; separately authorize the named
   simulated destination. Run fictional checkout; answer and acknowledge the club form.
4. **Club:** inspect the authorized healthcare read-only, mark administrative acceptance,
   review/approve paperwork, then **Approve & Send**. Refresh to see queued → sent →
   simulated acknowledged. Optional automatic delivery uses the same gates.
5. **Parent:** revoke wallet access. **Club:** refresh: healthcare is unavailable;
   retained paperwork and the historical simulated transfer remain. No real external
   delivery, clinical clearance, validated signature or payment has occurred.

Use the workspace Refresh control after changing roles or waiting for the worker.
Success, loading and error messages appear beside the relevant form. Changes in another
session are not pushed automatically. Current test-role `club` is the authorized club
administrator; staff-level permission subdivision is a future production requirement.

## Storage and security decisions

- Migration `002_wallet.sql` adds relational owner/tenant-indexed records and
  append-only version rows. A composite foreign key prevents cross-tenant parent
  associations. Every application write and access is audited using the existing chain;
  write events include a content digest, not medical responses or card details.
- Private records and document text stay inside the existing external SQLite file,
  never a public asset directory. This synthetic build does not encrypt individual
  database fields. Host access and matching database/key backups are trusted boundaries.
- Document upload accepts **only UTF-8 fictional text**, at most 4,000 bytes per file,
  beginning `SYNTHETIC ONLY` followed by a newline. The browser reads selected files
  into a bounded JSON upload. No PDFs, images, executable content, remote fetching,
  user-controlled filesystem paths or real medical documents are supported.
- Documents return as authenticated `text/plain` attachments with nosniff/no-store.
  Parent document history is retained. Club wallet-document access checks current
  field-level permission and current version on every request; old source versions
  are not shared. Club access is read-only, **not copy-proof**.
- Healthcare grants specify club recipient, purpose, requested fields, expiry and
  optional destination-specific status-transfer permission. Healthcare replacement
  invalidates the prior administrative review. Document expiry prevents readiness.
- Payment methods are predefined simulator references, brand, last four and expiry;
  there is no card-number/CVV field, storage or endpoint. Club payment projections
  exclude methods. Each successful request can be paid once; failed/cancelled attempts
  remain visible. A receipt is a synthetic reference, not a fiscal/payment-provider receipt.
- Custom forms are versioned; assignment pins the form version and paperwork. Submitted
  responses, typed simulated acknowledgments, timestamps, review notes, correction
  requests and prior versions are retained. Wallet revocation does not delete them.
- Retention days are configurable **test policy metadata** and calculate `retainUntil`.
  No legal requirement is asserted. Automatic deletion, legal holds and real-world
  erasure/export procedures are not implemented; append-only retained history must
  be reconciled with those policies before real data is allowed.

## Combined approval and simulated destination

Identity, healthcare, payment and paperwork statuses are distinct. Identity consent
is still enforced independently. Healthcare approval is administrative acceptance,
not clinical approval or an independent medical verification. A checklist has one
stable player ID belonging to the assigned parent; another player/tenant cannot be
substituted. Multiple players may belong to a parent.

Mapping is limited to `playerRef`, `identityStatus`, `healthcareStatus`, `paymentStatus`,
`paperworkStatus`. **No raw healthcare, documents, insurance or card fields are
transferable**, even when view access was granted. Required fields must be mapped,
selected by the parent and currently available. The parent authorizes the configured
simulated destination by ID and name. A changed destination needs new permission.

Manual and automatic handoffs apply the same readiness gates. Persisted queued and
sent steps recheck active consent, grant version, mapping version and exact payload
before dispatch/acknowledgment. A failed handoff may be retried explicitly up to three
attempts. Retry revalidates and records the newly permitted payload/version; version
history preserves earlier attempts. Exactly one handoff record is permitted per
checklist, preventing duplicate manual/automatic dispatch. Worker processing is
single-process and transactional. Acknowledgment explicitly says **SIMULATED**.

Box, DocuSign, Fiserv, NSID and club systems have no live connection. Fiserv remains
an intended candidate, with no invented API contract. Production work requires
provider contracts, hosted-checkout validation, authenticated adapters, webhook
verification, operational controls and privacy/security review before real records.

## API supplement

All APIs retain existing session, organization, role, Origin and CSRF checks.

- `GET /api/v1/portfolio`: role-filtered records, checklists and distinct status fields.
- `POST /api/v1/portfolio`: `{action, data}` with strict per-action field allowlists.
  Parent actions: `player`, `health`, `method`, `remove-method`, `grant`, `revoke-grant`,
  `pay`, `submit`, `correction`. Club actions: `form`, `bundle`, `review-health`,
  `review-submission`, `destination`, `handoff`, `retry-handoff`.
- `GET /api/v1/documents/:recordId/:version[/physicalDocument|/clearanceDocument]`:
  restricted text download. Default health document is clearance; forms, assigned
  bundles and retained submissions return their pinned paperwork.
- Portfolio JSON body limit: 32 KB; original routes keep their 8 KB limit.
- Errors retain `{error:{code,message,requestId}}`; no internal source or secrets.

Action field examples and all edge-case assertions are executable in
`test/portfolio.test.mjs`; UI constructs those same contracts in `public/app.js`.

## Qualification and recovery

```sh
npm --prefix platform test
python3 platform/test/browser.py
python3 platform/test/wallet-browser.py
```

Tests use disposable external databases and synthetic credentials. Chromium is run
with its normal sandbox; iPad/phone sizes emulate viewport/touch, not native Safari.
Screenshots and results are generated under `/tmp` (or `LX_BROWSER_ARTIFACTS`).
Tests cover persisted records/sessions and an actual server restart. The populated
schema-1 upgrade test verifies preservation of existing outcomes and audit events.

Before the first upgraded Codespace start, stop the app and privately back up its
external state directory, preserving database, audit key and credentials together.
The existing restart/start does **not** reset or reseed established accounts. To roll
back code to schema-1-only code, also restore the corresponding pre-migration backup;
old code intentionally refuses schema 2. Never force a downgrade against the current
review database. Backup/restore of a live owner's Codespace was not exercised here.
No production merge, commercial deployment, DNS or other product change is included.
