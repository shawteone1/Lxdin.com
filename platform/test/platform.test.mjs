import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { createApplication } from "../src/server.mjs";
import { Store } from "../src/store.mjs";
import { nsidSimulator, contractVersion } from "../src/provider.mjs";
const KEY = "synthetic-test-audit-key-never-use-in-production-2026",
  PASS = "Synthetic-Test-Only-2026!";
async function fixture(t, options = {}) {
  const directory = mkdtempSync(join(tmpdir(), "lxdin-test-")),
    path = join(directory, "test.sqlite");
  let now = Date.now(),
    app,
    base;
  const logs = [];
  const open = async (overrides = {}) => {
    app = createApplication({
      path,
      key: KEY,
      clock: () => now,
      worker: false,
      log: (r) => logs.push(r),
      ...options,
      ...overrides,
    });
    await new Promise((r) => app.server.listen(0, "127.0.0.1", r));
    base = "http://127.0.0.1:" + app.server.address().port;
  };
  await open();
  app.store.seed(PASS);
  t.after(async () => {
    if (app) {
      await app.close();
      app = null;
    }
    rmSync(directory, { recursive: true, force: true });
  });
  const request = async (path, body, client, extra = {}) => {
    const r = await fetch(base + path, {
      method: body === undefined ? "GET" : "POST",
      headers: {
        ...(body === undefined
          ? {}
          : {
              Origin: base,
              "Content-Type": "application/json",
              "X-CSRF-Token": client?.csrf || "",
            }),
        ...(client ? { Cookie: client.cookie } : {}),
        ...extra,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = await r.json();
    return { status: r.status, data, headers: r.headers };
  };
  const login = async (email = "club.north@synthetic.test", old) => {
    const r = await request(
      "/api/v1/auth/login",
      { email, password: PASS },
      old,
    );
    assert.equal(r.status, 200);
    return {
      cookie: r.headers.get("set-cookie").split(";")[0],
      csrf: r.data.csrf,
      user: r.data.user,
      header: r.headers.get("set-cookie"),
    };
  };
  const create = async (club, scenario = "verified", extra = {}) => {
    const r = await request(
      "/api/v1/requests",
      {
        parentId: club.user.tenantId + "-parent",
        purpose: "club_registration",
        scopes: ["verification_status", "age_band", "eligibility"],
        scenario,
        expiresInMinutes: 60,
        ...extra,
      },
      club,
    );
    assert.equal(r.status, 201, JSON.stringify(r.data));
    return r.data.request;
  };
  return {
    get app() {
      return app;
    },
    get base() {
      return base;
    },
    path,
    logs,
    request,
    login,
    create,
    advance: (ms) => {
      now += ms;
    },
    restart: async (o = {}) => {
      await app.close();
      app = null;
      await open(o);
    },
  };
}
test("complete persistent authorized workflow releases only parent-selected claims and records access/history/audit", async (t) => {
  const f = await fixture(t),
    club = await f.login(),
    parent = await f.login("parent.north@synthetic.test"),
    r = await f.create(club);
  assert.equal(
    (await f.request("/api/v1/requests/" + r.id, undefined, club)).data.request
      .outcome,
    null,
  );
  const consent = await f.request(
    "/api/v1/requests/" + r.id + "/consent",
    { decision: "authorize", scopes: ["verification_status", "eligibility"] },
    parent,
  );
  assert.equal(consent.status, 200);
  assert.equal(consent.data.request.status, "verified");
  const result = (await f.request("/api/v1/requests/" + r.id, undefined, club))
    .data.request;
  assert.deepEqual(result.outcome, {
    verification_status: "verified",
    eligibility: "eligible",
  });
  assert.ok(!("age_band" in result.outcome));
  assert.deepEqual(
    result.history.map((s) => s.status),
    ["awaiting_consent", "consented", "pending", "verified"],
  );
  const audit = await f.request("/api/v1/audit", undefined, club);
  assert.equal(audit.status, 200);
  for (const action of [
    "consent.authorized",
    "provider.submitted",
    "request.read",
    "request.status",
  ])
    assert.ok(audit.data.events.some((e) => e.action === action));
  assert.equal(f.app.store.verifyAudit().ok, true);
  await f.restart();
  const restored = await f.request("/api/v1/requests/" + r.id, undefined, club);
  assert.equal(restored.status, 200);
  assert.deepEqual(restored.data.request.outcome, result.outcome);
  assert.equal(
    (await f.request("/api/v1/auth/me", undefined, parent)).status,
    200,
  );
});
test("both organization and assigned-parent boundaries apply to lists, detail, consent and provider events", async (t) => {
  const f = await fixture(t),
    north = await f.login(),
    south = await f.login("club.south@synthetic.test"),
    sp = await f.login("parent.south@synthetic.test"),
    r = await f.create(north);
  assert.deepEqual(
    (await f.request("/api/v1/requests", undefined, south)).data.requests,
    [],
  );
  for (const [path, body, actor] of [
    ["", undefined, south],
    [
      "/consent",
      { decision: "authorize", scopes: ["verification_status"] },
      sp,
    ],
    ["/simulator-events", { eventId: "SYN-EVENT-foreign" }, south],
  ])
    assert.equal(
      (await f.request("/api/v1/requests/" + r.id + path, body, actor)).status,
      404,
    );
  assert.equal(
    (
      await f.request(
        "/api/v1/requests",
        {
          parentId: "south-parent",
          purpose: "club_registration",
          scopes: ["verification_status"],
          scenario: "verified",
          expiresInMinutes: 60,
        },
        north,
      )
    ).status,
    400,
  );
  const parent = await f.login("parent.north@synthetic.test");
  assert.equal(
    (await f.request("/api/v1/parents", undefined, parent)).status,
    403,
  );
  assert.equal(
    (
      await f.request(
        "/api/v1/requests/" + r.id + "/consent",
        { decision: "authorize", scopes: ["verification_status"] },
        north,
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await f.request(
        "/api/v1/requests/" + r.id + "/simulator-events",
        { eventId: "SYN-EVENT-parent" },
        parent,
      )
    ).status,
    403,
  );
  const audit = (await f.request("/api/v1/audit", undefined, south)).data
    .events;
  assert.ok(audit.every((e) => !JSON.stringify(e).includes(r.id)));
});
test("parents cannot read another assigned parent even in the same organization", async (t) => {
  const f = await fixture(t),
    club = await f.login(),
    parent = await f.login("parent.north@synthetic.test");
  f.app.store.run(
    "INSERT INTO users VALUES('other-parent','north','other@synthetic.test','parent','SYN-OTHER',?)",
    f.app.store.one("SELECT password_hash FROM users LIMIT 1").password_hash,
  );
  const r = await f.create(club, "verified", { parentId: "other-parent" });
  assert.equal(
    (await f.request("/api/v1/requests/" + r.id, undefined, parent)).status,
    404,
  );
  assert.deepEqual(
    (await f.request("/api/v1/requests", undefined, parent)).data.requests,
    [],
  );
});
test("rejection prevents submission; consent cannot be rewritten or scopes escalated", async (t) => {
  const f = await fixture(t),
    c = await f.login(),
    p = await f.login("parent.north@synthetic.test"),
    r = await f.create(c, "verified", { scopes: ["verification_status"] });
  assert.equal(
    (
      await f.request(
        "/api/v1/requests/" + r.id + "/consent",
        { decision: "authorize", scopes: ["verification_status", "age_band"] },
        p,
      )
    ).status,
    400,
  );
  assert.equal(
    (
      await f.request(
        "/api/v1/requests/" + r.id + "/consent",
        { decision: "reject", scopes: [] },
        p,
      )
    ).data.request.status,
    "rejected",
  );
  assert.equal(f.app.store.one("SELECT COUNT(*) AS n FROM provider_jobs").n, 0);
  assert.equal(
    (
      await f.request(
        "/api/v1/requests/" + r.id + "/consent",
        { decision: "authorize", scopes: ["verification_status"] },
        p,
      )
    ).status,
    409,
  );
  assert.equal(
    (await f.request("/api/v1/requests/" + r.id, undefined, c)).data.request
      .outcome,
    null,
  );
});
test("revocation clears stored outcomes and prevents replay/retry resurrection", async (t) => {
  const f = await fixture(t),
    c = await f.login(),
    p = await f.login("parent.north@synthetic.test"),
    r = await f.create(c);
  await f.request(
    "/api/v1/requests/" + r.id + "/consent",
    { decision: "authorize", scopes: ["verification_status", "age_band"] },
    p,
  );
  const revoke = await f.request("/api/v1/requests/" + r.id + "/revoke", {}, p);
  assert.equal(revoke.data.request.status, "revoked");
  assert.equal(
    f.app.store.one("SELECT result_json FROM requests WHERE id=?", r.id)
      .result_json,
    null,
  );
  assert.equal(
    (await f.request("/api/v1/requests/" + r.id, undefined, c)).data.request
      .outcome,
    null,
  );
  assert.equal(
    (
      await f.request(
        "/api/v1/requests/" + r.id + "/simulator-events",
        { eventId: "SYN-EVENT-late" },
        c,
      )
    ).status,
    409,
  );
  assert.equal(
    (await f.request("/api/v1/requests/" + r.id + "/retry", {}, c)).status,
    409,
  );
  const event = nsidSimulator.submit({
    requestId: r.id,
    scenario: "verified",
    scopes: ["verification_status"],
  }).event;
  event.eventId = "SYN-EVENT-direct-late";
  assert.equal(
    f.app.store.tx(() =>
      f.app.store.applyEvent(
        f.app.store.one("SELECT * FROM requests WHERE id=?", r.id),
        event,
      ),
    ).applied,
    false,
  );
});
test("expiration applies before consent and to previously released results, including restart", async (t) => {
  const f = await fixture(t),
    c = await f.login(),
    p = await f.login("parent.north@synthetic.test"),
    a = await f.create(c, "verified", { expiresInMinutes: 1 }),
    b = await f.create(c, "verified", { expiresInMinutes: 1 });
  await f.request(
    "/api/v1/requests/" + b.id + "/consent",
    { decision: "authorize", scopes: ["verification_status"] },
    p,
  );
  f.advance(60001);
  await f.restart();
  assert.equal(
    (
      await f.request(
        "/api/v1/requests/" + a.id + "/consent",
        { decision: "authorize", scopes: ["verification_status"] },
        p,
      )
    ).status,
    409,
  );
  const expired = (await f.request("/api/v1/requests/" + b.id, undefined, c))
    .data.request;
  assert.equal(expired.status, "expired");
  assert.equal(expired.consent.state, "expired");
  assert.equal(expired.outcome, null);
});
test("deterministic adapter and HTTP workflows cover all six scenarios without vendor calls", async (t) => {
  const f = await fixture(t),
    c = await f.login(),
    p = await f.login("parent.north@synthetic.test");
  for (const scenario of [
    "pending",
    "verified",
    "rejected",
    "expired",
    "revoked",
    "unavailable",
  ]) {
    const r = await f.create(c, scenario),
      response = await f.request(
        "/api/v1/requests/" + r.id + "/consent",
        { decision: "authorize", scopes: ["verification_status"] },
        p,
      );
    assert.equal(response.status, 200);
    assert.equal(response.data.request.status, scenario);
    assert.equal(response.data.request.provider.live, false);
    if (scenario !== "verified")
      assert.equal(response.data.request.outcome, null);
    const input = {
      requestId: r.id,
      scenario,
      scopes: ["verification_status"],
    };
    assert.deepEqual(nsidSimulator.submit(input), nsidSimulator.submit(input));
  }
});
test("unavailable failures persist, respect backoff and stop at three attempts", async (t) => {
  const f = await fixture(t),
    c = await f.login(),
    p = await f.login("parent.north@synthetic.test"),
    r = await f.create(c, "unavailable");
  await f.request(
    "/api/v1/requests/" + r.id + "/consent",
    { decision: "authorize", scopes: ["verification_status"] },
    p,
  );
  assert.equal(
    (await f.request("/api/v1/requests/" + r.id + "/retry", {}, c)).status,
    429,
  );
  f.advance(2001);
  assert.equal(
    (await f.request("/api/v1/requests/" + r.id + "/retry", {}, c)).status,
    200,
  );
  await f.restart();
  f.advance(4001);
  assert.equal(
    (await f.request("/api/v1/requests/" + r.id + "/retry", {}, c)).status,
    200,
  );
  const job = f.app.store.one(
    "SELECT * FROM provider_jobs WHERE request_id=?",
    r.id,
  );
  assert.equal(job.attempts, 3);
  assert.equal(job.state, "exhausted");
  f.advance(100000);
  assert.equal(f.app.store.processJobs(), 0);
  assert.equal(
    (await f.request("/api/v1/requests/" + r.id + "/retry", {}, c)).data.error
      .code,
    "retry_exhausted",
  );
});
test("committed queued jobs resume after application restart and worker tick", async (t) => {
  const f = await fixture(t),
    c = await f.login(),
    p = await f.login("parent.north@synthetic.test"),
    r = await f.create(c);
  const raw = f.app.store.one("SELECT * FROM users WHERE id='north-parent'");
  f.app.store.decide(raw, r.id, {
    decision: "authorize",
    scopes: ["verification_status"],
  });
  assert.equal(
    f.app.store.one("SELECT status FROM requests WHERE id=?", r.id).status,
    "consented",
  );
  await f.restart({ worker: true });
  await new Promise((r) => setTimeout(r, 1150));
  assert.equal(
    (await f.request("/api/v1/requests/" + r.id, undefined, c)).data.request
      .status,
    "verified",
  );
});
test("provider event replay is idempotent and conflicting contents are rejected atomically", async (t) => {
  const f = await fixture(t),
    c = await f.login(),
    p = await f.login("parent.north@synthetic.test"),
    r = await f.create(c);
  await f.request(
    "/api/v1/requests/" + r.id + "/consent",
    { decision: "authorize", scopes: ["verification_status"] },
    p,
  );
  const path = "/api/v1/requests/" + r.id + "/simulator-events",
    body = { eventId: "SYN-EVENT-repeat" };
  assert.equal((await f.request(path, body, c)).data.duplicate, false);
  const n = f.app.store.one("SELECT COUNT(*) n FROM status_history").n;
  assert.equal((await f.request(path, body, c)).data.duplicate, true);
  assert.equal(f.app.store.one("SELECT COUNT(*) n FROM status_history").n, n);
  const request = f.app.store.one("SELECT * FROM requests WHERE id=?", r.id),
    event = {
      ...nsidSimulator.submit({
        requestId: r.id,
        scenario: "verified",
        scopes: ["verification_status"],
      }).event,
      eventId: "SYN-EVENT-repeat",
      status: "rejected",
      claims: {},
    };
  assert.throws(
    () => f.app.store.tx(() => f.app.store.applyEvent(request, event)),
    (e) => e.code === "conflicting_event",
  );
  assert.equal(
    (await f.request("/api/v1/requests/" + r.id, undefined, c)).data.request
      .status,
    "verified",
  );
  assert.equal(
    (await f.request(path, { ...body, status: "revoked" }, c)).status,
    400,
  );
});
test("unrequested/malformed provider claims and unauthenticated status mutations are blocked", async (t) => {
  const f = await fixture(t),
    c = await f.login(),
    p = await f.login("parent.north@synthetic.test"),
    r = await f.create(c);
  await f.request(
    "/api/v1/requests/" + r.id + "/consent",
    { decision: "authorize", scopes: ["verification_status"] },
    p,
  );
  const raw = f.app.store.one("SELECT * FROM requests WHERE id=?", r.id),
    event = nsidSimulator.submit({
      requestId: r.id,
      scenario: "verified",
      scopes: ["verification_status", "age_band"],
    }).event;
  event.eventId = "SYN-EVENT-unpermitted";
  assert.throws(
    () => f.app.store.tx(() => f.app.store.applyEvent(raw, event)),
    (e) => e.code === "invalid_provider_claim",
  );
  assert.equal(
    (
      await f.request("/api/v1/requests/" + r.id + "/simulator-events", {
        eventId: "SYN-EVENT-unauth",
      })
    ).status,
    401,
  );
  assert.equal(
    (await f.request("/api/v1/requests/" + r.id, { status: "verified" }, c))
      .status,
    404,
  );
});
test("sessions rotate, persist, enforce HttpOnly/SameSite and invalidate on logout", async (t) => {
  const f = await fixture(t),
    a = await f.login(),
    b = await f.login("club.north@synthetic.test", a);
  assert.notEqual(a.cookie, b.cookie);
  assert.match(b.header, /HttpOnly/);
  assert.match(b.header, /SameSite=Strict/);
  assert.match(b.header, /Path=\//);
  assert.doesNotMatch(b.header, /Domain=/);
  assert.equal((await f.request("/api/v1/auth/me", undefined, a)).status, 401);
  await f.restart();
  assert.equal((await f.request("/api/v1/auth/me", undefined, b)).status, 200);
  assert.equal((await f.request("/api/v1/auth/logout", {}, b)).status, 200);
  assert.equal((await f.request("/api/v1/auth/me", undefined, b)).status, 401);
  const stored = f.app.store.all("SELECT token_hash FROM sessions");
  assert.ok(
    stored.every((x) => !x.token_hash.includes(b.cookie.split("=")[1])),
  );
});
test("server enforces both idle and absolute session expiration", async (t) => {
  const f = await fixture(t, { sessionMs: 10000, idleMs: 3000 }),
    a = await f.login();
  f.advance(3001);
  assert.equal((await f.request("/api/v1/auth/me", undefined, a)).status, 401);
  const b = await f.login();
  for (let i = 0; i < 4; i++) {
    f.advance(2400);
    assert.equal(
      (await f.request("/api/v1/auth/me", undefined, b)).status,
      200,
    );
  }
  f.advance(401);
  assert.equal((await f.request("/api/v1/auth/me", undefined, b)).status, 401);
});
test("HTTPS configuration emits Secure host cookie and refuses insecure origins", async (t) => {
  assert.throws(
    () =>
      createApplication({
        path: ":memory:",
        key: KEY,
        secure: true,
        origin: "http://unsafe.test",
      }),
    /HTTPS/,
  );
  assert.throws(
    () =>
      createApplication({
        path: ":memory:",
        key: KEY,
        origin: "https://synthetic.test",
      }),
    /secure cookies/,
  );
  assert.throws(
    () =>
      createApplication({
        path: ":memory:",
        key: KEY,
        origin: "http://remote.test",
      }),
    /loopback/,
  );
  const f = await fixture(t, {
    secure: true,
    origin: "https://synthetic.test",
  });
  const r = await f.request(
    "/api/v1/auth/login",
    { email: "club.north@synthetic.test", password: PASS },
    undefined,
    { Origin: "https://synthetic.test" },
  );
  assert.equal(r.status, 200);
  assert.match(
    r.headers.get("set-cookie"),
    /^__Host-lxdin_session=.*; Secure$/,
  );
});
test("exact Origin, content type, CSRF, Unicode tokens and unknown fields fail safely", async (t) => {
  const f = await fixture(t),
    c = await f.login();
  for (const extra of [
    { Origin: "https://evil.test" },
    { Origin: "null" },
    { "X-CSRF-Token": "" },
    { "X-CSRF-Token": "é".repeat(64) },
    { "Content-Type": "text/plain" },
  ])
    assert.ok(
      [403, 415].includes(
        (await f.request("/api/v1/auth/logout", {}, c, extra)).status,
      ),
    );
  const body = {
    parentId: "north-parent",
    purpose: "club_registration",
    scopes: ["verification_status"],
    scenario: "verified",
    expiresInMinutes: 60,
  };
  for (const patch of [
    { tenantId: "south" },
    { role: "club" },
    { nationalId: "not-accepted" },
    { scenario: "live" },
    { purpose: "<script>" },
    { scopes: ["verification_status", "private_document"] },
    { expiresInMinutes: 0 },
    { expiresInMinutes: 1.5 },
    { parentId: null },
    { parentId: { id: "north-parent" } },
  ])
    assert.equal(
      (await f.request("/api/v1/requests", { ...body, ...patch }, c)).status,
      400,
    );
  const raw = await fetch(f.base + "/api/v1/auth/logout", {
    method: "POST",
    headers: {
      Origin: f.base,
      "Content-Type": "application/json",
      "X-CSRF-Token": c.csrf,
      Cookie: c.cookie,
    },
    body: "{bad",
  });
  assert.equal(raw.status, 400);
  assert.equal((await raw.json()).error.code, "invalid_json");
  const large = await f.request(
    "/api/v1/auth/logout",
    { padding: "a".repeat(9000) },
    c,
  );
  assert.equal(large.status, 413);
  assert.ok(large.data.error.requestId);
  assert.doesNotMatch(JSON.stringify(large.data), /sqlite|stack|password_hash/);
});
test("persistent login throttling does not leak passwords through operational logs", async (t) => {
  const f = await fixture(t);
  for (let i = 0; i < 5; i++)
    assert.equal(
      (
        await f.request("/api/v1/auth/login", {
          email: "club.north@synthetic.test",
          password: "wrong",
        })
      ).status,
      401,
    );
  await f.restart();
  assert.equal(
    (
      await f.request("/api/v1/auth/login", {
        email: "club.north@synthetic.test",
        password: PASS,
      })
    ).status,
    429,
  );
  f.advance(600001);
  await f.login();
  assert.doesNotMatch(
    JSON.stringify(f.logs),
    new RegExp(PASS + "|wrong|csrf|token_hash|Set-Cookie"),
  );
  assert.ok(f.logs.every((l) => l.requestId || l.event === "worker_failed"));
});
test("audit and status/provider ledgers reject mutation; wrong audit key fails startup", async (t) => {
  const f = await fixture(t),
    c = await f.login(),
    r = await f.create(c);
  assert.throws(
    () => f.app.store.run("UPDATE audit SET action='tampered'"),
    /append_only_audit/,
  );
  assert.throws(
    () => f.app.store.run("DELETE FROM audit"),
    /append_only_audit/,
  );
  assert.throws(
    () => f.app.store.run("DELETE FROM status_history"),
    /append_only_history/,
  );
  const parent = await f.login("parent.north@synthetic.test");
  await f.request(
    "/api/v1/requests/" + r.id + "/consent",
    { decision: "authorize", scopes: ["verification_status"] },
    parent,
  );
  assert.throws(
    () => f.app.store.run("DELETE FROM provider_events"),
    /append_only_events/,
  );
  assert.throws(
    () => f.app.store.run("UPDATE provider_events SET status='rejected'"),
    /append_only_events/,
  );
  assert.throws(
    () => new Store({ path: f.path, key: KEY + "wrong" }),
    /integrity/,
  );
  assert.equal(f.app.store.verifyAudit().ok, true);
});
test("audit failures roll back workflow writes; damaged audit content fails integrity verification", async (t) => {
  const f = await fixture(t),
    c = await f.login(),
    before = f.app.store.one("SELECT COUNT(*) n FROM requests").n;
  const audit = f.app.store.audit;
  f.app.store.audit = () => {
    throw Error("synthetic audit sink failure");
  };
  await assert.rejects(() => f.create(c));
  assert.equal(f.app.store.one("SELECT COUNT(*) n FROM requests").n, before);
  f.app.store.audit = audit;
  f.app.store.db.exec("DROP TRIGGER audit_no_update");
  f.app.store.run("UPDATE audit SET action='tampered' WHERE seq=1");
  assert.throws(() => f.app.store.verifyAudit(), /integrity/);
  assert.throws(() => new Store({ path: f.path, key: KEY }), /guard missing/);
});
test("migrations are idempotent/checksummed and seed never silently replaces existing credentials", async (t) => {
  const f = await fixture(t),
    hash = f.app.store.one(
      "SELECT password_hash FROM users LIMIT 1",
    ).password_hash;
  assert.equal(
    f.app.store.seed("Another-Synthetic-Only-Password!").created,
    false,
  );
  assert.equal(
    f.app.store.one("SELECT password_hash FROM users LIMIT 1").password_hash,
    hash,
  );
  await f.restart();
  assert.equal(
    f.app.store.one("SELECT COUNT(*) n FROM schema_migrations").n,
    1,
  );
  f.app.store.run("UPDATE schema_migrations SET checksum='damaged'");
  assert.throws(() => new Store({ path: f.path, key: KEY }), /checksum/);
});
test("database foreign keys prevent cross-tenant association even outside the service layer", async (t) => {
  const f = await fixture(t),
    c = await f.login(),
    r = await f.create(c);
  assert.throws(
    () =>
      f.app.store.run(
        "UPDATE requests SET parent_id='south-parent' WHERE id=?",
        r.id,
      ),
    /FOREIGN KEY/,
  );
});
test("static application is isolated, CSP-hardened and preserves exact approved logo bytes", async (t) => {
  const f = await fixture(t);
  for (const path of ["/", "/app.js", "/app.css", "/assets/logo.webp"]) {
    const r = await fetch(f.base + path);
    assert.equal(r.status, 200);
    assert.match(
      r.headers.get("content-security-policy"),
      /connect-src 'self'/,
    );
    assert.equal(r.headers.get("cache-control"), "no-store");
  }
  assert.equal((await fetch(f.base + "/demo/")).status, 404);
  assert.equal((await fetch(f.base + "/../.env")).status, 404);
  assert.equal((await fetch(f.base + "/api/v1/requests")).status, 401);
  const local = readFileSync(
    new URL("../public/assets/logo.webp", import.meta.url),
  );
  assert.equal(
    createHash("sha256").update(local).digest("hex"),
    "b6692a93fcb291ca102e3e143721ce6a8920c0e32d98d6aa81c212b9d1e49c41",
  );
});
test("concurrent decisions create one consent/job; pending revocation cancels work before dispatch", async (t) => {
  const f = await fixture(t),
    c = await f.login(),
    p = await f.login("parent.north@synthetic.test"),
    r = await f.create(c, "pending");
  const path = "/api/v1/requests/" + r.id + "/consent",
    body = { decision: "authorize", scopes: ["verification_status"] };
  const responses = await Promise.all([
    f.request(path, body, p),
    f.request(path, body, p),
  ]);
  assert.deepEqual(responses.map((r) => r.status).sort(), [200, 409]);
  assert.equal(
    f.app.store.one("SELECT COUNT(*) n FROM consents WHERE request_id=?", r.id)
      .n,
    1,
  );
  assert.equal(
    f.app.store.one(
      "SELECT COUNT(*) n FROM provider_jobs WHERE request_id=?",
      r.id,
    ).n,
    1,
  );
  const second = await f.create(c);
  f.app.store.decide(
    f.app.store.one("SELECT * FROM users WHERE id='north-parent'"),
    second.id,
    body,
  );
  await f.request("/api/v1/requests/" + second.id + "/revoke", {}, p);
  f.app.store.processJobs();
  assert.equal(
    f.app.store.one(
      "SELECT attempts FROM provider_jobs WHERE request_id=?",
      second.id,
    ).attempts,
    0,
  );
  assert.equal(
    (await f.request("/api/v1/requests/" + second.id, undefined, c)).data
      .request.status,
    "revoked",
  );
});
test("versioned provider interface handles thrown/malformed adapter responses without releasing claims", async (t) => {
  let calls = 0;
  const adapter = {
    id: "test-local-adapter",
    version: contractVersion,
    submit() {
      calls++;
      if (calls === 1) throw Error("synthetic failure with no external call");
      return {
        kind: "event",
        event: { status: "verified", claims: { private_document: "never" } },
      };
    },
  };
  const f = await fixture(t, { provider: adapter }),
    c = await f.login(),
    p = await f.login("parent.north@synthetic.test"),
    r = await f.create(c);
  const first = await f.request(
    "/api/v1/requests/" + r.id + "/consent",
    { decision: "authorize", scopes: ["verification_status"] },
    p,
  );
  assert.equal(first.data.request.status, "unavailable");
  assert.equal(first.data.request.outcome, null);
  for (const delay of [2001, 4001]) {
    f.advance(delay);
    f.app.store.processJobs();
  }
  assert.equal(calls, 3);
  assert.equal(
    f.app.store.one("SELECT state FROM provider_jobs WHERE request_id=?", r.id)
      .state,
    "exhausted",
  );
  assert.equal(
    (await f.request("/api/v1/requests/" + r.id, undefined, c)).data.request
      .outcome,
    null,
  );
  assert.throws(
    () =>
      new Store({
        path: ":memory:",
        key: KEY,
        provider: { id: "bad", version: "v99", submit() {} },
      }),
    /Unsupported provider/,
  );
});
test("unknown methods, credential fields and SQL-shaped identities do not bypass API contracts", async (t) => {
  const f = await fixture(t),
    c = await f.login();
  const response = await fetch(f.base + "/api/v1/requests", {
    method: "PUT",
    headers: { Origin: f.base, Cookie: c.cookie },
  });
  assert.equal(response.status, 405);
  assert.equal(
    (
      await f.request("/api/v1/auth/login", {
        email: "' OR 1=1 --@synthetic.test",
        password: PASS,
      })
    ).status,
    401,
  );
  assert.equal(
    (
      await f.request("/api/v1/auth/login", {
        email: "club.north@synthetic.test",
        password: PASS,
        role: "parent",
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await f.request("/api/v1/auth/login", {
        email: "real@example.com",
        password: PASS,
      })
    ).status,
    400,
  );
});
test("versioned API documentation covers executable routes and request response shape", async (t) => {
  const contract = JSON.parse(
    readFileSync(new URL("../docs/openapi.json", import.meta.url)),
  );
  assert.equal(contract.openapi, "3.1.0");
  for (const path of [
    "/api/v1/auth/login",
    "/api/v1/auth/me",
    "/api/v1/auth/logout",
    "/api/v1/parents",
    "/api/v1/requests",
    "/api/v1/requests/{id}",
    "/api/v1/requests/{id}/consent",
    "/api/v1/requests/{id}/revoke",
    "/api/v1/requests/{id}/retry",
    "/api/v1/requests/{id}/simulator-events",
    "/api/v1/audit",
  ])
    assert.ok(contract.paths[path], path);
  const f = await fixture(t),
    club = await f.login(),
    r = await f.create(club);
  for (const key of contract.components.schemas.Request.required)
    assert.ok(key in r, key);
  assert.equal(
    contract.components.schemas.CreateRequest.additionalProperties,
    false,
  );
  assert.equal(
    contract.components.schemas.SimulatorEvent.additionalProperties,
    false,
  );
});
test("unknown URL paths and query contents are not copied into operational logs", async (t) => {
  const f = await fixture(t),
    c = await f.login();
  assert.equal(
    (await f.request("/api/v1/SYNTHETIC-PRIVATE-PATH", undefined, c)).status,
    404,
  );
  assert.equal(
    (
      await f.request(
        "/api/v1/requests?secret=SYNTHETIC-PRIVATE-QUERY",
        undefined,
        c,
      )
    ).status,
    400,
  );
  assert.doesNotMatch(JSON.stringify(f.logs), /SYNTHETIC-PRIVATE/);
});
