import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApplication } from "../src/server.mjs";
const key = "synthetic-wallet-test-key-not-for-production";
const pass = "Synthetic-wallet-test-only-2026!";
const doc = {
  name: "synthetic.txt",
  text: "SYNTHETIC ONLY\nFictional sports clearance.",
  date: "2026-01-01",
  expires: "2030-01-01",
};
async function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), "lxdin-wallet-"));
  let now = Date.parse("2026-12-04T10:00:00Z"),
    app,
    base;
  const path = join(dir, "app.sqlite");
  async function open() {
    app = createApplication({
      path,
      key,
      clock: () => now,
      worker: false,
      log: () => {},
    });
    await new Promise((r) => app.server.listen(0, "127.0.0.1", r));
    base = "http://127.0.0.1:" + app.server.address().port;
  }
  await open();
  app.store.seed(pass);
  t.after(async () => {
    await app.close();
    rmSync(dir, { recursive: true, force: true });
  });
  async function req(u, path, data) {
    const res = await fetch(base + "/api/v1" + path, {
      method: data === undefined ? "GET" : "POST",
      headers: {
        Origin: base,
        "Content-Type": "application/json",
        ...(u ? { Cookie: u.cookie, "X-CSRF-Token": u.csrf } : {}),
      },
      body: data === undefined ? undefined : JSON.stringify(data),
    });
    const raw = await res.text();
    let value;
    try {
      value = JSON.parse(raw);
    } catch {
      value = raw;
    }
    return { status: res.status, value, headers: res.headers };
  }
  async function login(role, tenant = "north") {
    const r = await req(null, "/auth/login", {
      email: role + "." + tenant + "@synthetic.test",
      password: pass,
    });
    assert.equal(r.status, 200);
    return {
      cookie: r.headers.get("set-cookie").split(";")[0],
      csrf: r.value.csrf,
    };
  }
  const parent = await login("parent"),
    club = await login("club"),
    south = await login("club", "south");
  async function cmd(u, action, data, status = 200) {
    const r = await req(u, "/portfolio", { action, data });
    assert.equal(r.status, status, JSON.stringify(r.value));
    return r.value.record || r.value;
  }
  async function setup({
    health = true,
    payment = true,
    paperwork = true,
  } = {}) {
    const p = await cmd(parent, "player", { name: "SYN Alex" });
    const h = await cmd(parent, "health", {
      playerId: p.id,
      emergencyContact: "SYN Emergency",
      medicalAlerts: "SYN alert",
      insurance: "SYN Insurance",
      clearanceDocument: doc,
    });
    const form = await cmd(club, "form", {
      title: "SYN Waiver",
      category: "waiver",
      questions: ["Agree?"],
      paperwork: doc,
      retentionDays: 365,
    });
    const r = await req(club, "/requests", {
      parentId: "north-parent",
      purpose: "club_registration",
      scopes: ["verification_status", "age_band"],
      scenario: "verified",
      expiresInMinutes: 120,
    });
    assert.equal(r.status, 201);
    const id = r.value.request.id;
    const b = await cmd(club, "bundle", {
      requestId: id,
      playerId: p.id,
      healthFields: health ? ["emergencyContact", "clearanceDocument"] : [],
      amount: payment ? 2500 : 0,
      formId: paperwork ? form.id : null,
      deadline: now + 7200000,
    });
    return { p, h, form, b, id };
  }
  async function ready(x) {
    if (!(await snap(parent)).destination.length) await destination();
    await req(parent, "/requests/" + x.id + "/consent", {
      decision: "authorize",
      scopes: ["verification_status"],
    });
    const g = await cmd(parent, "grant", {
      bundleId: x.b.id,
      fields: x.b.data.healthFields,
      transferFields: [
        "playerRef",
        "identityStatus",
        "healthcareStatus",
        "paymentStatus",
        "paperworkStatus",
      ],
      expiresAt: now + 3600000,
      transfer: true,
      destinationId: (await snap(parent)).destination[0].id,
    });
    if (x.b.data.healthFields.length)
      await cmd(club, "review-health", { bundleId: x.b.id, state: "accepted" });
    if (x.b.data.amount) {
      const m = await cmd(parent, "method", { preset: "visa" });
      await cmd(parent, "pay", {
        bundleId: x.b.id,
        methodId: m.id,
        scenario: "success",
        authorization: true,
      });
    }
    if (x.b.data.formId) {
      const sub = await cmd(parent, "submit", {
        bundleId: x.b.id,
        responses: ["SYN agree"],
        signature: "SYN Parent",
        retentionAcknowledged: true,
      });
      await cmd(club, "review-submission", {
        id: sub.id,
        state: "approved",
        note: "Reviewed synthetic only",
      });
    }
    return g;
  }
  async function destination(automatic = false, scenario = "acknowledged") {
    return cmd(club, "destination", {
      name: "SYN destination",
      mapping: { playerRef: "player_id", identityStatus: "identity" },
      required: ["playerRef", "identityStatus"],
      automatic,
      scenario,
    });
  }
  const snap = async (u) => (await req(u, "/portfolio")).value;
  return {
    req,
    cmd,
    parent,
    club,
    south,
    setup,
    ready,
    destination,
    snap,
    get app() {
      return app;
    },
    get now() {
      return now;
    },
    advance(ms) {
      now += ms;
    },
    async restart() {
      await app.close();
      await open();
    },
  };
}

test("selective healthcare access, tenant/role denial, read-only source, expiry and replacement", async (t) => {
  const f = await fixture(t),
    x = await f.setup();
  assert.equal((await f.snap(f.club)).bundles[0].data.health, null);
  await f.cmd(f.club, "health", { playerId: x.p.id }, 403);
  await f.cmd(
    f.south,
    "review-health",
    { bundleId: x.b.id, state: "accepted" },
    404,
  );
  await f.cmd(f.parent, "grant", {
    bundleId: x.b.id,
    fields: ["emergencyContact"],
    transferFields: [],
    transfer: false,
    expiresAt: f.now + 60000,
  });
  const shared = (await f.snap(f.club)).bundles[0].data.health.fields;
  assert.deepEqual(Object.keys(shared), ["emergencyContact"]);
  assert.equal(
    (await f.req(f.club, "/documents/" + x.h.id + "/1")).status,
    403,
  );
  await f.cmd(f.parent, "grant", {
    bundleId: x.b.id,
    fields: ["clearanceDocument"],
    transferFields: [],
    transfer: false,
    expiresAt: f.now + 60000,
  });
  assert.equal(
    (await f.req(f.club, "/documents/" + x.h.id + "/1")).status,
    200,
  );
  await f.cmd(f.parent, "health", {
    playerId: x.p.id,
    clearanceDocument: { ...doc, text: "SYNTHETIC ONLY\nReplacement" },
  });
  assert.equal(
    (await f.req(f.club, "/documents/" + x.h.id + "/1")).status,
    403,
  );
  assert.equal(
    (await f.req(f.parent, "/documents/" + x.h.id + "/1")).status,
    200,
  );
  f.advance(60001);
  assert.equal(
    (await f.req(f.club, "/documents/" + x.h.id + "/2")).status,
    403,
  );
  assert.equal((await f.snap(f.club)).bundles[0].data.health, null);
});

test("retained form and response versions survive replacement, correction and revocation", async (t) => {
  const f = await fixture(t),
    x = await f.setup();
  await f.ready(x);
  const sub = (await f.snap(f.parent)).submission[0];
  await f.cmd(f.parent, "correction", { id: sub.id, note: "SYN correction" });
  await f.cmd(f.parent, "submit", {
    bundleId: x.b.id,
    responses: ["SYN revised"],
    signature: "SYN Parent",
    retentionAcknowledged: true,
  });
  await f.cmd(f.club, "form", {
    id: x.form.id,
    title: "SYN changed",
    category: "policy",
    questions: ["Different?"],
    retentionDays: 30,
    paperwork: { ...doc, text: "SYNTHETIC ONLY\nNew form" },
  });
  await f.cmd(f.parent, "revoke-grant", { bundleId: x.b.id });
  const retained = (await f.snap(f.club)).submission[0];
  assert.equal(retained.data.formVersion, 1);
  assert.equal(retained.data.formSnapshot.title, "SYN Waiver");
  assert.equal(retained.versions.length, 4);
  assert.equal(retained.versions[0].data.responses[0], "SYN agree");
  assert.equal(retained.data.responses[0], "SYN revised");
  assert.equal(
    (await f.req(f.parent, "/documents/" + sub.id + "/1")).value,
    doc.text,
  );
  assert.throws(
    () => f.app.store.run("UPDATE portfolio_versions SET version=99"),
    /append only/,
  );
});

test("payment simulations never store credentials and enforce separate authorization and duplicates", async (t) => {
  const f = await fixture(t),
    x = await f.setup();
  await f.cmd(
    f.parent,
    "method",
    { preset: "visa", cardNumber: "4111111111111111" },
    400,
  );
  const m = await f.cmd(f.parent, "method", { preset: "visa" });
  await f.cmd(
    f.parent,
    "pay",
    {
      bundleId: x.b.id,
      methodId: m.id,
      scenario: "success",
      authorization: false,
    },
    400,
  );
  for (const scenario of ["failed", "cancelled", "success"]) {
    const p = await f.cmd(f.parent, "pay", {
      bundleId: x.b.id,
      methodId: m.id,
      scenario,
      authorization: true,
    });
    assert.equal(p.data.state, scenario);
    assert.equal(!!p.data.receipt, scenario === "success");
  }
  await f.cmd(
    f.parent,
    "pay",
    {
      bundleId: x.b.id,
      methodId: m.id,
      scenario: "success",
      authorization: true,
    },
    409,
  );
  const club = await f.snap(f.club);
  assert.equal(club.method, undefined);
  assert(!JSON.stringify(club.payment).includes("4242"));
  await f.cmd(f.parent, "remove-method", { id: m.id });
});

test("manual handoff validates requirements, mapping/authorization, no healthcare transfer, states and restart", async (t) => {
  const f = await fixture(t),
    x = await f.setup();
  await f.destination();
  await f.cmd(f.club, "handoff", { bundleId: x.b.id }, 409);
  await f.ready(x);
  await f.cmd(
    f.club,
    "destination",
    {
      name: "SYN",
      mapping: { playerRef: "x", identityStatus: "x" },
      required: ["playerRef"],
      automatic: false,
      scenario: "acknowledged",
    },
    400,
  );
  const h = await f.cmd(f.club, "handoff", { bundleId: x.b.id });
  assert.equal(h.data.state, "queued");
  assert.deepEqual(Object.keys(h.data.payload).sort(), [
    "identity",
    "player_id",
  ]);
  f.app.portfolio.work();
  assert.equal((await f.snap(f.club)).handoff[0].data.state, "sent");
  await f.restart();
  assert.equal((await f.req(f.parent, "/auth/me")).status, 200);
  f.app.portfolio.work();
  assert.equal((await f.snap(f.club)).handoff[0].data.state, "acknowledged");
  assert.equal(f.app.store.verifyAudit().ok, true);
  await f.cmd(f.club, "handoff", { bundleId: x.b.id }, 409);
  await f.cmd(f.parent, "revoke-grant", { bundleId: x.b.id });
  assert.equal((await f.snap(f.club)).bundles[0].data.health, null);
  assert.equal((await f.snap(f.club)).handoff[0].data.state, "acknowledged");
});

test("automatic handoff, simulated failure retry and duplicate prevention", async (t) => {
  const f = await fixture(t),
    x = await f.setup({ health: false, payment: false, paperwork: false });
  await f.destination(true, "failed");
  await f.ready(x);
  f.app.portfolio.work();
  f.app.portfolio.work();
  let h = (await f.snap(f.club)).handoff[0];
  assert.equal(h.data.state, "failed");
  assert.equal(h.data.automatic, true);
  await f.destination(true, "acknowledged");
  await f.cmd(f.club, "retry-handoff", { id: h.id });
  f.app.portfolio.work();
  f.app.portfolio.work();
  h = (await f.snap(f.club)).handoff[0];
  assert.equal(h.data.state, "acknowledged");
  assert.equal(h.data.attempts, 2);
  assert.equal((await f.snap(f.club)).handoff.length, 1);
});

test("queued delivery fails closed after wallet or identity revocation and permission reduction", async (t) => {
  const f = await fixture(t),
    x = await f.setup({ health: false, payment: false, paperwork: false });
  await f.ready(x);
  await f.destination();
  const h = await f.cmd(f.club, "handoff", { bundleId: x.b.id });
  await f.cmd(f.parent, "revoke-grant", { bundleId: x.b.id });
  f.app.portfolio.work();
  assert.equal((await f.snap(f.club)).handoff[0].data.state, "failed");
  await f.cmd(f.club, "retry-handoff", { id: h.id }, 409);
  await f.cmd(f.parent, "grant", {
    bundleId: x.b.id,
    fields: [],
    transferFields: ["playerRef"],
    transfer: true,
    destinationId: (await f.snap(f.parent)).destination[0].id,
    expiresAt: f.now + 60000,
  });
  await f.cmd(f.club, "retry-handoff", { id: h.id }, 409);
});

test("invalid uploads, unauthenticated retrieval, mismatched players and health acceptance expiry", async (t) => {
  const f = await fixture(t),
    x = await f.setup();
  for (const bad of [
    { ...doc, name: "bad.html" },
    { ...doc, text: "not synthetic" },
    { ...doc, text: "SYNTHETIC ONLY\n" + "x".repeat(5000) },
    { ...doc, date: "2026-02-31" },
  ])
    await f.cmd(
      f.parent,
      "health",
      { playerId: x.p.id, clearanceDocument: bad },
      400,
    );
  assert.equal((await f.req(null, "/documents/" + x.h.id + "/1")).status, 401);
  assert.equal(
    (await f.req(f.south, "/documents/" + x.h.id + "/1")).status,
    404,
  );
  await f.cmd(
    f.club,
    "bundle",
    {
      requestId: x.id,
      playerId: x.p.id,
      healthFields: [],
      amount: 0,
      formId: null,
      deadline: f.now + 60000,
    },
    409,
  );
  await f.ready(x);
  await f.cmd(f.parent, "health", {
    playerId: x.p.id,
    emergencyContact: "SYN",
    clearanceDocument: { ...doc, expires: "2026-12-01" },
  });
  assert.equal(
    (await f.snap(f.club)).bundles[0].data.status.healthcare,
    "incomplete_or_expired",
  );
  assert.equal((await f.req(f.club, "/../src/store.mjs")).status, 404);
});

test("same-organization unassigned parent cannot access wallet, checklists, submissions or documents", async (t) => {
  const f = await fixture(t),
    x = await f.setup();
  const original = f.app.store.one(
    "SELECT * FROM users WHERE id='north-parent'",
  );
  f.app.store.run(
    "INSERT INTO users VALUES(?,?,?,?,?,?)",
    "north-parent2",
    "north",
    "parent2.north@synthetic.test",
    "parent",
    "SYN-NORTH-ATHLETE-02",
    original.password_hash,
  );
  const login = await f.req(null, "/auth/login", {
    email: "parent2.north@synthetic.test",
    password: pass,
  });
  const other = {
    cookie: login.headers.get("set-cookie").split(";")[0],
    csrf: login.value.csrf,
  };
  const otherPlayer = await f.cmd(other, "player", {
    name: "SYN second player",
  });
  await f.cmd(
    f.club,
    "bundle",
    {
      requestId: x.id,
      playerId: otherPlayer.id,
      healthFields: [],
      amount: 0,
      formId: null,
      deadline: f.now + 60000,
    },
    400,
  );
  assert.equal((await f.snap(other)).bundles.length, 0);
  assert.equal((await f.snap(other)).health.length, 0);
  await f.cmd(
    other,
    "grant",
    {
      bundleId: x.b.id,
      fields: [],
      transferFields: [],
      transfer: false,
      expiresAt: f.now + 60000,
    },
    404,
  );
  assert.equal((await f.req(other, "/documents/" + x.h.id + "/1")).status, 404);
  assert.throws(
    () =>
      f.app.store.run(
        "INSERT INTO portfolio_records VALUES('bad','south','north-parent','player',1,'{}',0,0)",
      ),
    /FOREIGN KEY/,
  );
});

test("physical and clearance documents have independent field permissions and no raw document mapping", async (t) => {
  const f = await fixture(t),
    x = await f.setup();
  const h = await f.cmd(f.parent, "health", {
    playerId: x.p.id,
    physicalDocument: doc,
    clearanceDocument: { ...doc, text: "SYNTHETIC ONLY\nClearance" },
  });
  await f.cmd(f.parent, "grant", {
    bundleId: x.b.id,
    fields: ["clearanceDocument"],
    transferFields: [],
    transfer: false,
    expiresAt: f.now + 60000,
  });
  assert.equal(
    (
      await f.req(
        f.club,
        "/documents/" + h.id + "/" + h.version + "/physicalDocument",
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await f.req(
        f.parent,
        "/documents/" + h.id + "/" + h.version + "/physicalDocument",
      )
    ).status,
    200,
  );
  await f.cmd(
    f.club,
    "destination",
    {
      name: "SYN bad",
      mapping: { playerRef: "player", clearanceDocument: "medical" },
      required: ["playerRef"],
      automatic: false,
      scenario: "acknowledged",
    },
    400,
  );
});

test("identity revocation, expiration and bounded handoff retries prevent unauthorized release", async (t) => {
  const f = await fixture(t),
    x = await f.setup({ health: false, payment: false, paperwork: false });
  await f.ready(x);
  await f.destination(false, "failed");
  let h = await f.cmd(f.club, "handoff", { bundleId: x.b.id });
  for (let attempt = 1; attempt <= 3; attempt++) {
    f.app.portfolio.work();
    f.app.portfolio.work();
    h = (await f.snap(f.club)).handoff[0];
    assert.equal(h.data.state, "failed");
    assert.equal(h.data.attempts, attempt);
    if (attempt < 3) await f.cmd(f.club, "retry-handoff", { id: h.id });
  }
  await f.cmd(f.club, "retry-handoff", { id: h.id }, 409);
  const y = await f.setup({ health: false, payment: false, paperwork: false });
  await f.ready(y);
  await f.cmd(f.club, "handoff", { bundleId: y.b.id });
  await f.req(f.parent, "/requests/" + y.id + "/revoke", {});
  f.app.portfolio.work();
  assert.equal(
    (await f.snap(f.club)).handoff.find((h) => h.data.bundleId === y.b.id).data
      .state,
    "failed",
  );
  const z = await f.setup({ health: false, payment: false, paperwork: false });
  await f.ready(z);
  await f.cmd(f.club, "handoff", { bundleId: z.b.id });
  f.advance(3600001);
  f.app.portfolio.work();
  const user = f.app.store.one("SELECT * FROM users WHERE id='north-club'");
  assert.equal(
    f.app.portfolio
      .rows(user, "handoff")
      .find((h) => h.data.bundleId === z.b.id).data.state,
    "failed",
  );
});

test("upgrading a populated version-one database preserves records and audit; migration two is additive", async (t) => {
  const f = await fixture(t);
  const r = await f.req(f.club, "/requests", {
    parentId: "north-parent",
    purpose: "club_registration",
    scopes: ["verification_status"],
    scenario: "verified",
    expiresInMinutes: 60,
  });
  const id = r.value.request.id;
  await f.req(f.parent, "/requests/" + id + "/consent", {
    decision: "authorize",
    scopes: ["verification_status"],
  });
  const hash = f.app.store.one("SELECT hash FROM audit_head").hash;
  f.app.store.db.exec(
    "DROP TRIGGER portfolio_no_update; DROP TRIGGER portfolio_no_delete; DROP TABLE portfolio_versions; DROP TABLE portfolio_records; DELETE FROM schema_migrations WHERE version=2;",
  );
  await f.restart();
  assert.equal(
    (await f.req(f.club, "/requests/" + id)).value.request.status,
    "verified",
  );
  assert(f.app.store.one("SELECT seq FROM audit WHERE hash=?", hash));
  assert.equal(f.app.store.verifyAudit().ok, true);
  assert.equal(f.app.store.all("SELECT * FROM schema_migrations").length, 2);
});

test("healthcare acceptance requires full requested access and is invalidated by a new grant", async (t) => {
  const f = await fixture(t),
    x = await f.setup();
  await f.cmd(f.parent, "grant", {
    bundleId: x.b.id,
    fields: ["emergencyContact"],
    transferFields: [],
    transfer: false,
    expiresAt: f.now + 60000,
  });
  await f.cmd(
    f.club,
    "review-health",
    { bundleId: x.b.id, state: "accepted" },
    409,
  );
  await f.ready(x);
  assert.equal(
    (await f.snap(f.club)).bundles[0].data.status.healthcare,
    "accepted",
  );
  const old = (await f.snap(f.parent)).grant[0];
  await f.cmd(f.parent, "grant", {
    bundleId: x.b.id,
    fields: old.data.fields,
    transferFields: old.data.transferFields,
    destinationId: old.data.destinationId,
    transfer: true,
    expiresAt: f.now + 60000,
  });
  assert.equal(
    (await f.snap(f.club)).bundles[0].data.status.healthcare,
    "review_required",
  );
});
