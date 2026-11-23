# Future isolated test host and rollback — no deployment performed

Deploy platform/ only to an independent test service; never overwrite the commercial public/ directory or run inside GoDaddy's current LXDiN document root. No domain, DNS, production hosting or repository publishing workflow is configured here.

Requirements: Node 24 LTS with node:sqlite, dedicated unprivileged service user, one instance, local persistent encrypted disk, managed environment secrets and an HTTPS reverse proxy. A static host, website builder or standard WordPress upload is insufficient. GoDaddy domain registration does not establish a suitable Node host; no purchase is authorized by this document.

1. Record approved source SHA and existing test-service artifact/config, if one exists. Copy just platform/ to a new isolated directory/service; no commercial files, Git history, development screenshots, databases or secret files belong in the runtime image. Test artifacts are not a deployment payload.
2. Install via npm ci --omit=dev --ignore-scripts. No build/output directory is needed. Run source syntax/API tests in CI before the host cutover.
3. Provide LX_DB on a durable local volume and a stable high-entropy LX_AUDIT_KEY through an approved secret manager. Seed an empty store explicitly with an operator-provided synthetic-only LX_SEED_PASSWORD, then remove that seed variable from the running service. Do not copy development session/database state to another environment.
4. Set LX_HOST=127.0.0.1 behind a host-local proxy, LX_PORT to the assigned internal port, LX_ORIGIN to the exact HTTPS staging origin, LX_SECURE_COOKIE=true. If binding 0.0.0.0 (e.g. an isolated container), secure cookies and an explicit HTTPS origin are mandatory; restrict direct ingress to the trusted proxy. Do not trust arbitrary forwarded headers. No Node HTTP port should be publicly exposed without the intended TLS/access layer.
5. Supervise `npm start`, collect redacted JSON stdout, monitor 5xx/worker_failed/login throttling, and restrict access to authorized test reviewers. Test both tenants, CSRF, secure-cookie flags, restart durability and scope withdrawal on the actual HTTPS staging origin. /health is liveness only.
6. For a private Codespace test: use the exact forwarded HTTPS origin in LX_ORIGIN, LX_SECURE_COOKIE=true, LX_HOST=0.0.0.0 and your private port. Keep visibility Private and use authorized owner/collaborator access. No Codespaces URL is claimed live by this task.
7. Run audit:verify against a stopped/restored test DB and retain code/schema/key-version provenance. Complete native-device acceptance before any future release decision.

Rollback: stop the test service; preserve a forensic snapshot of the current DB/logs without committing it. Restore the previous isolated code artifact and its matching schema/database backup+key to a new path, audit-verify it, then start/recheck the test service. Migration 001 has no downgrade; do not force old code onto an incompatible future schema. Do not force-push or change the commercial production branch. A test host without a previous artifact should be stopped/removed through its own service controls, leaving commercial hosting untouched.

No actual deployment, container publication, merge, domain attachment, TLS/DNS/GoDaddy change or real-provider configuration occurred.
