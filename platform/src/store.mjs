import { DatabaseSync } from "node:sqlite";
import { mkdirSync, readFileSync, chmodSync } from "node:fs";
import { dirname } from "node:path";
import {
  createHash,
  createHmac,
  randomBytes,
  randomUUID,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import {
  fail,
  choice,
  object,
  scopeList,
  purposes,
  scenarios,
  scopes,
} from "./errors.mjs";
import { nsidSimulator, contractVersion } from "./provider.mjs";
const hash = (s) => createHash("sha256").update(s).digest("hex");
const passwordHash = (p) => {
  const salt = randomBytes(16).toString("hex");
  return `scrypt$${salt}$${scryptSync(p, salt, 64).toString("hex")}`;
};
const passwordOK = (p, encoded) => {
  const [, salt, digest] = encoded.split("$");
  return timingSafeEqual(scryptSync(p, salt, 64), Buffer.from(digest, "hex"));
};
const dummy = passwordHash("synthetic-dummy-password-only");
export class Store {
  constructor({
    path,
    key,
    clock = Date.now,
    sessionMs = 28800000,
    idleMs = 1800000,
    provider = nsidSimulator,
  }) {
    if (typeof key !== "string" || key.length < 32)
      throw Error(
        "LX_AUDIT_KEY must be at least 32 characters, external to source/database.",
      );
    if (
      !provider ||
      provider.version !== contractVersion ||
      typeof provider.id !== "string" ||
      typeof provider.submit !== "function"
    )
      throw Error("Unsupported provider adapter contract.");
    this.provider = provider;
    this.key = key;
    this.clock = clock;
    this.sessionMs = sessionMs;
    this.idleMs = idleMs;
    if (path !== ":memory:")
      mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
    this.db = new DatabaseSync(path);
    if (path !== ":memory:") chmodSync(path, 0o600);
    this.db.exec(
      "PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000;",
    );
    this.db.exec(
      "CREATE TABLE IF NOT EXISTS schema_migrations(version INTEGER PRIMARY KEY,checksum TEXT NOT NULL,applied_at INTEGER NOT NULL)",
    );
    if (
      this.one(
        "SELECT version FROM schema_migrations WHERE version NOT IN (1,2)",
      )
    )
      throw Error("Unsupported database migration version.");
    for (const [version, file] of [
      [1, "001_initial.sql"],
      [2, "002_wallet.sql"],
    ]) {
      const sql = readFileSync(
        new URL("../migrations/" + file, import.meta.url),
        "utf8",
      );
      const checksum = hash(sql);
      const existing = this.one(
        "SELECT * FROM schema_migrations WHERE version=?",
        version,
      );
      if (existing && existing.checksum !== checksum)
        throw Error("Migration checksum mismatch.");
      if (!existing)
        this.tx(() => {
          this.db.exec(sql);
          this.run(
            "INSERT INTO schema_migrations VALUES(?,?,?)",
            version,
            checksum,
            this.clock(),
          );
        });
    }
    for (const name of [
      "portfolio_no_update",
      "portfolio_no_delete",
      "audit_no_update",
      "audit_no_delete",
      "history_no_update",
      "history_no_delete",
      "events_no_update",
      "events_no_delete",
    ])
      if (
        !this.one(
          "SELECT name FROM sqlite_master WHERE type='trigger' AND name=?",
          name,
        )
      )
        throw Error("Append-only guard missing.");
    this.verifyAudit();
  }
  one(sql, ...args) {
    return this.db.prepare(sql).get(...args);
  }
  all(sql, ...args) {
    return this.db.prepare(sql).all(...args);
  }
  run(sql, ...args) {
    return this.db.prepare(sql).run(...args);
  }
  tx(fn) {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const v = fn();
      this.db.exec("COMMIT");
      return v;
    } catch (e) {
      this.db.exec("ROLLBACK");
      throw e;
    }
  }
  close() {
    this.db.exec("PRAGMA wal_checkpoint(TRUNCATE)");
    this.db.close();
  }
  audit(tenant, actor, action, request = null, details = {}) {
    const head = this.one("SELECT * FROM audit_head WHERE id=1"),
      seq = head.seq + 1,
      at = this.clock(),
      json = JSON.stringify(details);
    const digest = createHmac("sha256", this.key)
      .update(
        head.hash +
          "\n" +
          JSON.stringify([seq, tenant, actor, action, request, at, json]),
      )
      .digest("hex");
    this.run(
      "INSERT INTO audit VALUES(?,?,?,?,?,?,?,?,?)",
      seq,
      tenant,
      actor,
      action,
      request,
      at,
      json,
      head.hash,
      digest,
    );
    this.run("UPDATE audit_head SET seq=?,hash=? WHERE id=1", seq, digest);
    return seq;
  }
  verifyAudit() {
    let previous = "GENESIS",
      seq = 0;
    for (const r of this.all("SELECT * FROM audit ORDER BY seq")) {
      const expected = createHmac("sha256", this.key)
        .update(
          previous +
            "\n" +
            JSON.stringify([
              r.seq,
              r.tenant_id,
              r.actor_id,
              r.action,
              r.request_id,
              r.at,
              r.details_json,
            ]),
        )
        .digest("hex");
      if (
        r.seq !== ++seq ||
        r.previous_hash !== previous ||
        r.hash !== expected
      )
        throw Error("Audit integrity failure.");
      previous = r.hash;
    }
    const head = this.one("SELECT * FROM audit_head WHERE id=1");
    if (!head || head.seq !== seq || head.hash !== previous)
      throw Error("Audit head integrity failure.");
    return { ok: true, events: seq };
  }
  seed(password) {
    if (
      typeof password !== "string" ||
      password.length < 16 ||
      password.length > 128
    )
      throw Error("LX_SEED_PASSWORD must contain 16–128 characters.");
    if (this.one("SELECT id FROM organizations LIMIT 1"))
      return { created: false };
    return this.tx(() => {
      for (const [id, name] of [
        ["north", "Synthetic North Club"],
        ["south", "Synthetic South Club"],
      ]) {
        this.run("INSERT INTO organizations VALUES(?,?)", id, name);
        for (const role of ["club", "parent"])
          this.run(
            "INSERT INTO users VALUES(?,?,?,?,?,?)",
            `${id}-${role}`,
            id,
            `${role}.${id}@synthetic.test`,
            role,
            `SYN-${id.toUpperCase()}-${role === "parent" ? "ATHLETE-01" : "CLUB"}`,
            passwordHash(password),
          );
      }
      this.audit(null, null, "synthetic.seed");
      return { created: true };
    });
  }
  login(email, password, remote, oldToken) {
    if (
      typeof email !== "string" ||
      email.length > 100 ||
      !email.endsWith("@synthetic.test") ||
      typeof password !== "string" ||
      password.length < 1 ||
      password.length > 128
    )
      fail(
        400,
        "invalid_input",
        "Use a seeded synthetic identity and password.",
      );
    const bucket = createHmac("sha256", this.key)
        .update(remote + ":" + email.toLowerCase())
        .digest("hex"),
      now = this.clock();
    const limit = this.one("SELECT * FROM login_limits WHERE bucket=?", bucket);
    if (limit && limit.reset_at > now && limit.attempts >= 5)
      fail(
        429,
        "login_throttled",
        "Too many attempts. Try again after the test lockout window.",
      );
    const user = this.one(
        "SELECT * FROM users WHERE email=?",
        email.toLowerCase(),
      ),
      valid = passwordOK(password, user?.password_hash || dummy);
    if (!user || !valid) {
      this.tx(() => {
        this.run(
          "INSERT INTO login_limits VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET attempts=CASE WHEN reset_at<=? THEN 1 ELSE attempts+1 END,reset_at=CASE WHEN reset_at<=? THEN ? ELSE reset_at END",
          bucket,
          now + 600000,
          now,
          now,
          now + 600000,
        );
        this.audit(null, null, "auth.failed");
      });
      fail(
        401,
        "invalid_credentials",
        "Invalid synthetic identity or password.",
      );
    }
    return this.tx(() => {
      this.run("DELETE FROM login_limits WHERE bucket=?", bucket);
      if (oldToken)
        this.run("DELETE FROM sessions WHERE token_hash=?", hash(oldToken));
      const token = randomBytes(32).toString("hex"),
        csrf = randomBytes(32).toString("hex");
      this.run(
        "INSERT INTO sessions VALUES(?,?,?,?,?,?)",
        hash(token),
        user.id,
        csrf,
        now,
        now,
        now + this.sessionMs,
      );
      this.audit(user.tenant_id, user.id, "auth.login");
      return { token, csrf, user: this.publicUser(user) };
    });
  }
  publicUser(u) {
    return {
      id: u.id,
      tenantId: u.tenant_id,
      role: u.role,
      email: u.email,
      subjectRef: u.subject_ref,
      organization: this.one(
        "SELECT name FROM organizations WHERE id=?",
        u.tenant_id,
      ).name,
    };
  }
  session(token) {
    if (!token || !/^[a-f0-9]{64}$/.test(token))
      fail(401, "authentication_required", "Sign in to the test platform.");
    const s = this.one(
        "SELECT * FROM sessions WHERE token_hash=?",
        hash(token),
      ),
      now = this.clock();
    if (!s || s.expires_at <= now || s.last_seen + this.idleMs <= now) {
      if (s)
        this.tx(() => {
          this.run("DELETE FROM sessions WHERE token_hash=?", hash(token));
          const u = this.one("SELECT * FROM users WHERE id=?", s.user_id);
          this.audit(u.tenant_id, u.id, "auth.expired");
        });
      fail(401, "session_expired", "Your session has expired. Sign in again.");
    }
    this.run(
      "UPDATE sessions SET last_seen=? WHERE token_hash=?",
      now,
      hash(token),
    );
    return {
      ...this.one("SELECT * FROM users WHERE id=?", s.user_id),
      csrf: s.csrf,
      tokenHash: hash(token),
    };
  }
  logout(u) {
    this.tx(() => {
      this.run("DELETE FROM sessions WHERE token_hash=?", u.tokenHash);
      this.audit(u.tenant_id, u.id, "auth.logout");
    });
  }
  role(u, role) {
    if (u.role !== role) {
      this.tx(() =>
        this.audit(u.tenant_id, u.id, "authorization.denied", null, {
          requiredRole: role,
        }),
      );
      fail(403, "forbidden", "This action is unavailable for your role.");
    }
  }
  visible(u, id) {
    const r = this.one(
      "SELECT * FROM requests WHERE id=? AND tenant_id=?" +
        (u.role === "parent" ? " AND parent_id=?" : ""),
      ...[id, u.tenant_id, ...(u.role === "parent" ? [u.id] : [])],
    );
    if (!r) fail(404, "not_found", "Request not found.");
    return r;
  }
  transition(r, status, reason) {
    if (r.status === status) return;
    this.run(
      "UPDATE requests SET status=?,result_json=CASE WHEN ?='verified' THEN result_json ELSE NULL END WHERE id=?",
      status,
      status,
      r.id,
    );
    this.run(
      "INSERT INTO status_history(request_id,from_status,to_status,reason,at) VALUES(?,?,?,?,?)",
      r.id,
      r.status,
      status,
      reason,
      this.clock(),
    );
    this.audit(r.tenant_id, null, "request.status", r.id, {
      from: r.status,
      to: status,
      reason,
    });
    r.status = status;
  }
  consentValid(r) {
    const c = this.one("SELECT * FROM consents WHERE request_id=?", r.id);
    return c &&
      c.state === "authorized" &&
      c.expires_at > this.clock() &&
      r.expires_at > this.clock()
      ? c
      : null;
  }
  expireDue() {
    return this.tx(() => {
      for (const r of this.all(
        "SELECT * FROM requests WHERE expires_at<=? AND status NOT IN ('expired','revoked','rejected')",
        this.clock(),
      )) {
        this.transition(r, "expired", "request_expired");
        this.run(
          "UPDATE provider_jobs SET state='cancelled' WHERE request_id=?",
          r.id,
        );
      }
    });
  }
  projection(r) {
    const c = this.one("SELECT * FROM consents WHERE request_id=?", r.id),
      active = this.consentValid(r);
    return {
      id: r.id,
      purpose: r.purpose,
      recipient: this.one(
        "SELECT name FROM organizations WHERE id=?",
        r.tenant_id,
      ).name,
      subjectRef: this.one(
        "SELECT subject_ref FROM users WHERE id=?",
        r.parent_id,
      ).subject_ref,
      requestedScopes: JSON.parse(r.scopes_json),
      scenario: r.scenario,
      status: r.status,
      createdAt: r.created_at,
      expiresAt: r.expires_at,
      consent: c
        ? {
            state: c.state === "authorized" && !active ? "expired" : c.state,
            scopes: JSON.parse(c.scopes_json),
            expiresAt: c.expires_at,
            revokedAt: c.revoked_at,
          }
        : null,
      outcome:
        r.status === "verified" && active && r.result_json
          ? JSON.parse(r.result_json)
          : null,
      provider: { id: "nsid-simulator", version: contractVersion, live: false },
    };
  }
  list(u) {
    this.expireDue();
    return this.tx(() => {
      const rows = this.all(
        "SELECT * FROM requests WHERE tenant_id=?" +
          (u.role === "parent" ? " AND parent_id=?" : "") +
          " ORDER BY created_at DESC,id",
        ...[u.tenant_id, ...(u.role === "parent" ? [u.id] : [])],
      );
      this.audit(u.tenant_id, u.id, "request.list", null, {
        count: rows.length,
      });
      return rows.map((r) => this.projection(r));
    });
  }
  detail(u, id) {
    this.expireDue();
    return this.tx(() => {
      const r = this.visible(u, id);
      this.audit(u.tenant_id, u.id, "request.read", id);
      return {
        ...this.projection(r),
        history: this.all(
          "SELECT from_status AS fromStatus,to_status AS status,reason,at FROM status_history WHERE request_id=? ORDER BY seq",
          id,
        ),
      };
    });
  }
  parents(u) {
    this.role(u, "club");
    return this.all(
      "SELECT id,subject_ref AS subjectRef FROM users WHERE tenant_id=? AND role='parent'",
      u.tenant_id,
    );
  }
  create(u, input) {
    this.role(u, "club");
    object(input, [
      "parentId",
      "purpose",
      "scopes",
      "scenario",
      "expiresInMinutes",
    ]);
    choice(input.purpose, purposes);
    choice(input.scenario, scenarios);
    scopeList(input.scopes);
    if (
      !Number.isInteger(input.expiresInMinutes) ||
      input.expiresInMinutes < 1 ||
      input.expiresInMinutes > 4320
    )
      fail(400, "invalid_expiry", "Choose 1–4320 minutes.");
    if (typeof input.parentId !== "string" || input.parentId.length > 100)
      fail(400, "invalid_parent", "Choose a seeded synthetic parent.");
    if (
      !this.one(
        "SELECT id FROM users WHERE id=? AND tenant_id=? AND role='parent'",
        input.parentId,
        u.tenant_id,
      )
    )
      fail(400, "invalid_parent", "Choose a parent in your organization.");
    return this.tx(() => {
      const id = randomUUID(),
        now = this.clock();
      this.run(
        "INSERT INTO requests VALUES(?,?,?,?,?,?,?,?,?,?,?)",
        id,
        u.tenant_id,
        input.parentId,
        u.id,
        input.purpose,
        JSON.stringify(input.scopes),
        input.scenario,
        "awaiting_consent",
        null,
        now,
        now + input.expiresInMinutes * 60000,
      );
      this.run(
        "INSERT INTO status_history(request_id,to_status,reason,at) VALUES(?,?,?,?)",
        id,
        "awaiting_consent",
        "club_created",
        now,
      );
      this.audit(u.tenant_id, u.id, "request.created", id, {
        purpose: input.purpose,
        scopes: input.scopes,
      });
      return this.projection(this.visible(u, id));
    });
  }
  decide(u, id, input) {
    this.role(u, "parent");
    object(input, ["decision", "scopes"]);
    choice(input.decision, ["authorize", "reject"]);
    this.expireDue();
    return this.tx(() => {
      const r = this.visible(u, id);
      if (r.status !== "awaiting_consent")
        fail(
          409,
          "invalid_state",
          "This request can no longer receive an initial decision.",
        );
      const selected =
        input.decision === "authorize"
          ? scopeList(input.scopes, JSON.parse(r.scopes_json))
          : [];
      if (
        input.decision === "reject" &&
        input.scopes !== undefined &&
        (!Array.isArray(input.scopes) || input.scopes.length)
      )
        fail(400, "invalid_scope", "A rejection must not grant scopes.");
      const state = input.decision === "authorize" ? "authorized" : "rejected";
      this.run(
        "INSERT INTO consents VALUES(?,?,?,?,?,?,?,?,?,?)",
        randomUUID(),
        id,
        u.id,
        state,
        JSON.stringify(selected),
        r.purpose,
        r.tenant_id,
        this.clock(),
        r.expires_at,
        null,
      );
      this.audit(u.tenant_id, u.id, "consent." + state, id, {
        purpose: r.purpose,
        recipient: r.tenant_id,
        scopes: selected,
      });
      this.transition(
        r,
        state === "authorized" ? "consented" : "rejected",
        state === "authorized" ? "parent_authorized" : "parent_rejected",
      );
      if (state === "authorized")
        this.run(
          "INSERT INTO provider_jobs VALUES(?,?,?,?,?,?,?,?)",
          randomUUID(),
          id,
          this.provider.id,
          contractVersion,
          "queued",
          0,
          this.clock(),
          null,
        );
      return this.projection(this.visible(u, id));
    });
  }
  revoke(u, id) {
    this.role(u, "parent");
    this.expireDue();
    return this.tx(() => {
      const r = this.visible(u, id),
        c = this.one("SELECT * FROM consents WHERE request_id=?", id);
      if (!c || c.state !== "authorized" || r.status === "expired")
        fail(409, "invalid_state", "No active authorization can be revoked.");
      this.run(
        "UPDATE consents SET state='revoked',revoked_at=? WHERE request_id=?",
        this.clock(),
        id,
      );
      this.transition(r, "revoked", "parent_revoked");
      this.run(
        "UPDATE provider_jobs SET state='cancelled' WHERE request_id=?",
        id,
      );
      this.audit(u.tenant_id, u.id, "consent.revoked", id);
      return this.projection(this.visible(u, id));
    });
  }
  applyEvent(r, event) {
    const digest = hash(JSON.stringify(event)),
      existing = this.one(
        "SELECT * FROM provider_events WHERE provider=? AND event_id=?",
        event.provider,
        event.eventId,
      );
    if (existing) {
      if (existing.request_id !== r.id || existing.digest !== digest)
        fail(
          409,
          "conflicting_event",
          "Event identifier has conflicting contents.",
        );
      return { duplicate: true, applied: false };
    }
    if (
      event.provider !== this.provider.id ||
      event.adapterVersion !== contractVersion ||
      event.requestId !== r.id ||
      !scenarios.includes(event.status) ||
      event.status === "unavailable"
    )
      fail(400, "invalid_provider_event", "Invalid adapter event.");
    const allowed = this.consentValid(r),
      claims = event.claims;
    if (
      event.status === "verified" &&
      claims?.verification_status !== "verified"
    )
      fail(
        400,
        "invalid_provider_claim",
        "Verified events require a status claim.",
      );
    if (event.status !== "verified" && claims && Object.keys(claims).length)
      fail(
        400,
        "invalid_provider_claim",
        "Non-verified events cannot carry claims.",
      );
    if (
      !claims ||
      typeof claims !== "object" ||
      Array.isArray(claims) ||
      Object.entries(claims).some(
        ([k, v]) =>
          !scopes.includes(k) ||
          (allowed && !JSON.parse(allowed.scopes_json).includes(k)) ||
          v !==
            {
              verification_status: "verified",
              age_band: "synthetic_u16",
              eligibility: "eligible",
            }[k],
      )
    )
      fail(
        400,
        "invalid_provider_claim",
        "Provider returned an unauthorized claim.",
      );
    this.run(
      "INSERT INTO provider_events VALUES(?,?,?,?,?,?,?)",
      randomUUID(),
      event.provider,
      event.eventId,
      r.id,
      digest,
      event.status,
      this.clock(),
    );
    if (!allowed || ["revoked", "expired", "rejected"].includes(r.status)) {
      this.audit(r.tenant_id, null, "provider.event_ignored", r.id, {
        reason: "consent_or_state_invalid",
      });
      return { duplicate: false, applied: false };
    }
    if (event.status === "verified")
      this.run(
        "UPDATE requests SET result_json=? WHERE id=?",
        JSON.stringify(claims),
        r.id,
      );
    this.transition(r, event.status, "simulated_provider_event");
    this.audit(r.tenant_id, null, "provider.event_applied", r.id, {
      status: event.status,
    });
    return { duplicate: false, applied: true };
  }
  processJobs() {
    this.expireDue();
    return this.tx(() => {
      let processed = 0;
      for (const job of this.all(
        "SELECT * FROM provider_jobs WHERE state='queued' AND next_attempt_at<=? ORDER BY next_attempt_at LIMIT 20",
        this.clock(),
      )) {
        const r = this.one("SELECT * FROM requests WHERE id=?", job.request_id),
          c = this.consentValid(r);
        if (!c || ["expired", "revoked", "rejected"].includes(r.status)) {
          this.run(
            "UPDATE provider_jobs SET state='cancelled' WHERE id=?",
            job.id,
          );
          continue;
        }
        if (job.attempts >= 3) {
          this.run(
            "UPDATE provider_jobs SET state='exhausted' WHERE id=?",
            job.id,
          );
          continue;
        }
        const attempt = job.attempts + 1;
        this.transition(r, "pending", "provider_submission");
        this.run(
          "UPDATE provider_jobs SET attempts=? WHERE id=?",
          attempt,
          job.id,
        );
        this.audit(r.tenant_id, null, "provider.submitted", r.id, {
          attempt,
          provider: this.provider.id,
        });
        let result;
        try {
          if (
            job.provider !== this.provider.id ||
            job.adapter_version !== this.provider.version
          )
            throw Error("adapter_mismatch");
          result = this.provider.submit({
            requestId: r.id,
            scenario: r.scenario,
            scopes: JSON.parse(c.scopes_json),
            attempt,
          });
          const event = result?.event;
          if (
            result?.kind !== "unavailable" &&
            (result?.kind !== "event" ||
              !event ||
              event.provider !== this.provider.id ||
              event.adapterVersion !== contractVersion ||
              event.requestId !== r.id ||
              typeof event.eventId !== "string" ||
              event.eventId.length > 128 ||
              !scenarios.includes(event.status) ||
              event.status === "unavailable" ||
              !event.claims ||
              typeof event.claims !== "object" ||
              Array.isArray(event.claims) ||
              Object.keys(event.claims).some(
                (k) => !JSON.parse(c.scopes_json).includes(k),
              ) ||
              (event.status === "verified" &&
                event.claims.verification_status !== "verified") ||
              (event.status !== "verified" &&
                Object.keys(event.claims).length) ||
              Object.entries(event.claims).some(
                ([k, v]) =>
                  v !==
                  {
                    verification_status: "verified",
                    age_band: "synthetic_u16",
                    eligibility: "eligible",
                  }[k],
              ))
          )
            throw Error("invalid_adapter_response");
        } catch {
          result = {
            kind: "unavailable",
            code: "adapter_failure",
            retryable: true,
          };
        }
        if (result.kind === "unavailable")
          result = {
            kind: "unavailable",
            code: "simulated_unavailable",
            retryable: true,
          };
        if (result.kind === "unavailable") {
          this.transition(r, "unavailable", "provider_unavailable");
          this.run(
            "UPDATE provider_jobs SET state=?,next_attempt_at=?,last_error=? WHERE id=?",
            attempt >= 3 ? "exhausted" : "queued",
            this.clock() + 1000 * 2 ** attempt,
            result.code,
            job.id,
          );
          this.audit(r.tenant_id, null, "provider.unavailable", r.id, {
            attempt,
          });
        } else {
          this.applyEvent(r, result.event);
          this.run(
            "UPDATE provider_jobs SET state=?,last_error=NULL WHERE id=?",
            result.event.status === "pending" ? "waiting" : "done",
            job.id,
          );
        }
        processed++;
      }
      return processed;
    });
  }
  retry(u, id) {
    this.role(u, "club");
    this.expireDue();
    return this.tx(() => {
      const r = this.visible(u, id),
        job = this.one("SELECT * FROM provider_jobs WHERE request_id=?", id);
      if (!this.consentValid(r) || r.status !== "unavailable" || !job)
        fail(
          409,
          "retry_not_allowed",
          "Retry requires active consent and an unavailable provider.",
        );
      if (job.attempts >= 3)
        fail(409, "retry_exhausted", "The bounded retry budget is exhausted.");
      if (job.next_attempt_at > this.clock())
        fail(429, "retry_backoff", "Wait for the retry backoff.");
      this.run("UPDATE provider_jobs SET state='queued' WHERE id=?", job.id);
      this.audit(u.tenant_id, u.id, "provider.retry_requested", id);
      return { queued: true };
    });
  }
  simulatorEvent(u, id, input) {
    this.role(u, "club");
    object(input, ["eventId"]);
    if (
      typeof input.eventId !== "string" ||
      !/^SYN-EVENT-[a-zA-Z0-9-]{1,70}$/.test(input.eventId)
    )
      fail(400, "invalid_input", "Use a SYN-EVENT- identifier.");
    this.expireDue();
    return this.tx(() => {
      const r = this.visible(u, id),
        c = this.consentValid(r);
      if (!c || !["pending", "verified"].includes(r.status))
        fail(
          409,
          "invalid_state",
          "Active authorization and submitted request required.",
        );
      const result = this.provider.submit({
        requestId: id,
        scenario: r.scenario,
        scopes: JSON.parse(c.scopes_json),
      });
      if (result.kind !== "event")
        fail(503, "provider_unavailable", "Simulator is unavailable.");
      this.audit(u.tenant_id, u.id, "provider.test_delivery_requested", id);
      return this.applyEvent(r, { ...result.event, eventId: input.eventId });
    });
  }
  auditList(u) {
    return this.tx(() => {
      this.audit(u.tenant_id, u.id, "audit.read");
      return this.all(
        "SELECT actor_id AS actorId,action,request_id AS requestId,at,details_json AS details,hash FROM audit WHERE tenant_id=?" +
          (u.role === "parent"
            ? " AND (actor_id=? OR request_id IN (SELECT id FROM requests WHERE tenant_id=? AND parent_id=?))"
            : "") +
          " ORDER BY seq DESC LIMIT 100",
        ...[
          u.tenant_id,
          ...(u.role === "parent" ? [u.id, u.tenant_id, u.id] : []),
        ],
      );
    });
  }
}
