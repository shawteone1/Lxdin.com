# SQLite schema and migration process

File location LX_DB, default platform/var/lxdin.sqlite when started from platform/. Local disk only; do not use ephemeral container storage or shared NFS. Files/directories are created with restricted permissions. Audit key is supplied separately in environment. SQLite/WAL files are not encrypted by this application.

| Table | Purpose / constraints |
| --- | --- |
| schema_migrations | Applied version/checksum/time; startup rejects unknown version or modified migration checksum. |
| organizations | Independent synthetic tenants. |
| users | Seeded role, synthetic login and association ref; salted scrypt password hash. Unique user+tenant key. |
| sessions | SHA256 opaque-token digest, user FK, CSRF token, absolute/idle timestamps. Never stores the authentication cookie value. |
| login_limits | Persistent throttling buckets using keyed hashes; no plaintext IP record. |
| requests | Tenant, assigned parent, creator, immutable purpose/scopes/scenario/expiry; current status/minimized outcome. Composite FKs prevent foreign-tenant parent/creator. |
| consents | One explicit decision per request; parent, purpose, recipient, selected scopes and validity; revocation metadata. Re-authorization requires a new request. |
| provider_jobs | One durable job per authorized request, adapter/version, state, bounded attempts/backoff/error code. |
| provider_events | Unique provider+eventId, request, digest/status/time; append-only. No raw identity/provider payload stored. |
| status_history | Append-only status transitions with reason/time. |
| audit / audit_head | Append-only HMAC-linked events and current head. Key remains outside DB/source. |

Foreign keys are enabled, WAL journaling, synchronous=FULL, busy_timeout=5000. Workflow writes and corresponding audit/status records use BEGIN IMMEDIATE transactions. A failed audit write rolls back the whole workflow operation. No external network await is performed in a transaction. Read-side access auditing also commits before returning data.

Run `npm run migrate` with LX_AUDIT_KEY and LX_DB set. Migration 001_initial.sql creates the schema and records its SHA256 in one transaction. Re-running is idempotent; edited/applied or unknown versions fail closed. V1 has one forward schema migration; adding 002 requires extending/reviewing the migration runner and recovery tests before applying. Never edit 001 on an existing database, auto-drop tables, or run an unreviewed downgrade. Schema evolution is code-reviewed, not remotely triggered by users.

Seed only with `npm run seed` and an explicit LX_SEED_PASSWORD; existing users/passwords are not reset. Start `npm start` against the same key/file. Queued jobs are picked up by the one-second worker after restart; committed consent survives even if the process stops before submission. Session and history records also survive restarts.

Backups: stop the application cleanly (SIGTERM/SIGINT checkpoints WAL), ensure no other process uses the database, then copy the database to encrypted access-controlled storage and record the code SHA/schema version. Keep the matching audit key in a separate secret manager. Never copy only the live .sqlite file while WAL may contain uncheckpointed commits. Restore into a separate path and run audit:verify before starting. No automated retention/deletion policy or production backup service is implemented.
