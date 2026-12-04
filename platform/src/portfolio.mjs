import { randomUUID, createHash } from "node:crypto";
import { fail, object, choice } from "./errors.mjs";
export const healthFields = [
  "emergencyContact",
  "medicalAlerts",
  "insurance",
  "physicalDocument",
  "clearanceDocument",
];
const transferFields = [
  "playerRef",
  "identityStatus",
  "healthcareStatus",
  "paymentStatus",
  "paperworkStatus",
];
const text = (v, max = 200) => {
  if (
    typeof v !== "string" ||
    !v.trim() ||
    v.length > max ||
    /[\x00-\x08\x0b-\x1f]/.test(v)
  )
    fail(400, "invalid_input", "Enter bounded synthetic text.");
  return v.trim();
};
const integer = (v, min, max) => {
  if (!Number.isInteger(v) || v < min || v > max)
    fail(400, "invalid_input", "Number outside permitted range.");
  return v;
};
const fields = (v, allowed, empty = false) => {
  if (
    !Array.isArray(v) ||
    (!empty && !v.length) ||
    v.length > allowed.length ||
    new Set(v).size !== v.length ||
    v.some((x) => !allowed.includes(x))
  )
    fail(400, "invalid_fields", "Select permitted fields.");
  return v;
};
const date = (v) => {
  if (
    typeof v !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(v) ||
    !Number.isFinite(Date.parse(v + "T00:00:00Z")) ||
    new Date(v + "T00:00:00Z").toISOString().slice(0, 10) !== v
  )
    fail(400, "invalid_date", "Use a valid calendar date.");
  return v;
};
const document = (v) => {
  object(v, ["name", "text", "date", "expires"]);
  text(v.name, 100);
  if (!v.name.endsWith(".txt"))
    fail(400, "unsafe_document", "Only fictional .txt documents are accepted.");
  text(v.text, 4000);
  if (Buffer.byteLength(v.text) > 4000)
    fail(400, "unsafe_document", "Document exceeds 4 KB.");
  if (!v.text.startsWith("SYNTHETIC ONLY\n"))
    fail(
      400,
      "synthetic_required",
      "Document must begin SYNTHETIC ONLY on its own line.",
    );
  date(v.date);
  date(v.expires);
  if (v.expires < v.date)
    fail(400, "invalid_date", "Expiry precedes document date.");
  return { ...v };
};
export class Portfolio {
  constructor(store) {
    this.s = store;
  }
  rows(u, kind) {
    return this.s
      .all(
        "SELECT * FROM portfolio_records WHERE tenant_id=? AND kind=?" +
          (u.role === "parent"
            ? " AND (parent_id=? OR parent_id IS NULL)"
            : ""),
        ...[u.tenant_id, kind, ...(u.role === "parent" ? [u.id] : [])],
      )
      .map((r) => this.decode(r));
  }
  decode(r) {
    return { ...r, data: JSON.parse(r.data_json) };
  }
  get(u, id, kind) {
    if (typeof id !== "string" || !/^[a-f0-9-]{36}$/.test(id))
      fail(400, "invalid_input", "Use a valid record identifier.");
    const r = this.s.one(
      "SELECT * FROM portfolio_records WHERE id=? AND tenant_id=?",
      id,
      u.tenant_id,
    );
    if (
      !r ||
      (u.role === "parent" && r.parent_id !== u.id && r.parent_id !== null) ||
      (kind && r.kind !== kind)
    )
      fail(404, "not_found", "Record not found.");
    return this.decode(r);
  }
  save(u, kind, parent, data, id) {
    let version = 1;
    if (id) version = this.get(u, id, kind).version + 1;
    else id = randomUUID();
    const now = this.s.clock(),
      json = JSON.stringify(data);
    this.s.run(
      "INSERT INTO portfolio_records VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET version=excluded.version,data_json=excluded.data_json,updated_at=excluded.updated_at",
      id,
      u.tenant_id,
      parent,
      kind,
      version,
      json,
      now,
      now,
    );
    this.s.run(
      "INSERT INTO portfolio_versions(record_id,version,data_json,actor_id,at) VALUES(?,?,?,?,?)",
      id,
      version,
      json,
      u.id,
      now,
    );
    this.s.audit(u.tenant_id, u.id, "portfolio." + kind + ".saved", null, {
      recordId: id,
      version,
      contentHash: createHash("sha256").update(json).digest("hex"),
    });
    return this.get(u, id);
  }
  own(u, id, kind) {
    this.s.role(u, "parent");
    const r = this.get(u, id, kind);
    if (r.parent_id !== u.id)
      fail(403, "forbidden", "Parent ownership required.");
    return r;
  }
  player(u, id) {
    return this.get(u, id, "player");
  }
  wallet(u, id) {
    return this.rows({ ...u, role: "club" }, "health").find(
      (r) => r.data.playerId === id,
    );
  }
  grant(u, b) {
    return this.rows({ ...u, role: "club" }, "grant").find(
      (r) => r.data.bundleId === b.id,
    );
  }
  active(g) {
    return (
      g && g.data.state === "authorized" && g.data.expiresAt > this.s.clock()
    );
  }
  status(u, b) {
    const d = b.data,
      r = this.s.visible(u, d.requestId),
      id = this.s.projection(r),
      g = this.grant(u, b),
      h = this.wallet(u, d.playerId);
    const granted = this.active(g);
    const hc =
      granted &&
      h &&
      d.healthFields.every((f) => g.data.fields.includes(f) && h.data[f]) &&
      d.healthFields
        .filter((f) => f.endsWith("Document"))
        .every(
          (f) => Date.parse(h.data[f].expires + "T23:59:59Z") > this.s.clock(),
        );
    const review = this.rows({ ...u, role: "club" }, "review").find(
      (x) => x.data.bundleId === b.id,
    );
    const payments = this.rows(u, "payment").filter(
      (x) => x.data.bundleId === b.id,
    );
    const subs = this.rows(u, "submission").filter(
      (x) => x.data.bundleId === b.id,
    );
    const approved = !d.formId || subs.some((x) => x.data.state === "approved");
    const health = !d.healthFields.length
      ? "not_required"
      : !granted
        ? "authorization_required"
        : !hc
          ? "incomplete_or_expired"
          : review?.data.healthVersion === h.version &&
              review.data.grantVersion === g.version
            ? review.data.state
            : "review_required";
    const payment =
      d.amount === 0
        ? "not_required"
        : payments.some((x) => x.data.state === "success")
          ? "paid"
          : "payment_required";
    const paperwork = !d.formId
      ? "not_required"
      : approved
        ? "approved"
        : subs.at(-1)?.data.state || "submission_required";
    return {
      identity: id.status,
      healthcare: health,
      payment,
      paperwork,
      ready:
        !!id.outcome &&
        ["accepted", "not_required"].includes(health) &&
        ["paid", "not_required"].includes(payment) &&
        approved &&
        this.active(g) &&
        g.data.transfer,
      overdue: d.deadline <= this.s.clock(),
    };
  }
  viewHealth(u, b) {
    const g = this.grant(u, b),
      h = this.wallet(u, b.data.playerId);
    if (!this.active(g) || !h) return null;
    const result = {};
    for (const f of g.data.fields)
      if (b.data.healthFields.includes(f) && h.data[f])
        result[f] = f.endsWith("Document")
          ? { ...h.data[f], text: undefined }
          : h.data[f];
    return { id: h.id, version: h.version, fields: result };
  }
  snapshot(u) {
    this.s.expireDue();
    return this.s.tx(() => {
      const bundles = this.rows(u, "bundle").map((b) => ({
        ...b,
        data: {
          ...b.data,
          status: this.status(u, b),
          health: u.role === "club" ? this.viewHealth(u, b) : undefined,
        },
      }));
      const kinds =
        u.role === "parent"
          ? [
              "player",
              "health",
              "method",
              "destination",
              "grant",
              "payment",
              "form",
              "submission",
              "handoff",
              "correction",
            ]
          : [
              "player",
              "form",
              "submission",
              "payment",
              "review",
              "destination",
              "handoff",
              "correction",
            ];
      const result = { bundles, healthFields, transferFields };
      for (const k of kinds) {
        let rows = this.rows(u, k);
        if (k === "player" && u.role === "club")
          rows = rows.filter((p) =>
            this.s.one(
              "SELECT id FROM requests WHERE tenant_id=? AND parent_id=?",
              u.tenant_id,
              p.parent_id,
            ),
          );
        if (k === "submission")
          rows = rows.map((r) => ({
            ...r,
            versions: this.s
              .all(
                "SELECT version,data_json,at FROM portfolio_versions WHERE record_id=? ORDER BY version",
                r.id,
              )
              .map((v) => ({
                ...v,
                data: JSON.parse(v.data_json),
                data_json: undefined,
              })),
          }));
        result[k] = rows.map((r) => {
          const { data_json, ...safe } = r;
          return safe;
        });
      }
      this.s.audit(u.tenant_id, u.id, "portfolio.read");
      return result;
    });
  }
  command(u, input) {
    object(input, ["action", "data"]);
    text(input.action, 50);
    if (!input.data) fail(400, "invalid_input", "Data required.");
    this.s.role(
      u,
      [
        "player",
        "health",
        "method",
        "remove-method",
        "grant",
        "revoke-grant",
        "pay",
        "submit",
        "correction",
      ].includes(input.action)
        ? "parent"
        : "club",
    );
    return this.s.tx(() => this.execute(u, input.action, input.data));
  }
  execute(u, a, d) {
    const s = this.s;
    const club = () => s.role(u, "club"),
      parent = () => s.role(u, "parent");
    if (a === "player") {
      parent();
      object(d, ["name"]);
      return this.save(u, "player", u.id, {
        name: text(d.name),
        synthetic: true,
      });
    }
    if (a === "health") {
      parent();
      object(d, ["playerId", ...healthFields]);
      const p = this.own(u, d.playerId, "player");
      const data = { playerId: p.id };
      for (const f of healthFields)
        if (d[f])
          data[f] = f.endsWith("Document") ? document(d[f]) : text(d[f], 500);
      const old = this.wallet(u, p.id);
      return this.save(u, "health", u.id, data, old?.id);
    }
    if (a === "method") {
      parent();
      object(d, ["preset"]);
      choice(d.preset, ["visa", "mastercard"]);
      return this.save(u, "method", u.id, {
        provider: "simulated-hosted-checkout",
        providerRef: "SYN-" + randomUUID(),
        brand: d.preset,
        last4: d.preset === "visa" ? "4242" : "4444",
        expiry: "12/2030",
        active: true,
      });
    }
    if (a === "remove-method") {
      object(d, ["id"]);
      const r = this.own(u, d.id, "method");
      return this.save(u, "method", u.id, { ...r.data, active: false }, r.id);
    }
    if (a === "form") {
      club();
      object(d, [
        "title",
        "category",
        "questions",
        "paperwork",
        "retentionDays",
        "id",
      ]);
      choice(d.category, [
        "waiver",
        "policy",
        "code_of_conduct",
        "acknowledgment",
      ]);
      if (
        !Array.isArray(d.questions) ||
        !d.questions.length ||
        d.questions.length > 10
      )
        fail(400, "invalid_form", "Use 1–10 questions.");
      const data = {
        title: text(d.title),
        category: d.category,
        questions: d.questions.map((x) => text(x)),
        retentionDays: integer(d.retentionDays, 1, 3650),
        paperwork: d.paperwork ? document(d.paperwork) : null,
      };
      if (d.id) this.get(u, d.id, "form");
      return this.save(u, "form", null, data, d.id);
    }
    if (a === "bundle") {
      club();
      object(d, [
        "requestId",
        "playerId",
        "healthFields",
        "amount",
        "formId",
        "deadline",
      ]);
      if (
        typeof d.requestId !== "string" ||
        !/^[a-f0-9-]{36}$/.test(d.requestId)
      )
        fail(400, "invalid_input", "Use a valid request identifier.");
      const r = s.visible(u, d.requestId),
        p = this.player(u, d.playerId);
      if (p.parent_id !== r.parent_id)
        fail(400, "player_mismatch", "Player must belong to assigned parent.");
      fields(d.healthFields, healthFields, true);
      integer(d.amount, 0, 10000000);
      if (d.formId) this.get(u, d.formId, "form");
      const deadline = Number(d.deadline);
      if (
        !Number.isSafeInteger(deadline) ||
        deadline <= s.clock() ||
        deadline > s.clock() + 365 * 86400000
      )
        fail(
          400,
          "invalid_deadline",
          "Choose a future deadline within one year.",
        );
      if (
        this.rows(u, "bundle").some(
          (x) => x.data.requestId === r.id && x.data.playerId === p.id,
        )
      )
        fail(
          409,
          "duplicate_bundle",
          "Checklist already exists for this player and request.",
        );
      return this.save(u, "bundle", r.parent_id, {
        ...d,
        deadline,
        formVersion: d.formId ? this.get(u, d.formId, "form").version : null,
        formSnapshot: d.formId ? this.get(u, d.formId, "form").data : null,
      });
    }
    if (a === "grant") {
      parent();
      object(d, [
        "bundleId",
        "fields",
        "transferFields",
        "destinationId",
        "expiresAt",
        "transfer",
      ]);
      const b = this.get(u, d.bundleId, "bundle");
      fields(d.fields, b.data.healthFields, true);
      fields(d.transferFields, transferFields, true);
      if (typeof d.transfer !== "boolean")
        fail(400, "invalid_input", "Explicit transfer permission required.");
      if (
        !Number.isSafeInteger(d.expiresAt) ||
        d.expiresAt <= s.clock() ||
        d.expiresAt > b.data.deadline
      )
        fail(
          400,
          "invalid_expiry",
          "Access must expire by the checklist deadline.",
        );
      const destination = this.rows(u, "destination")[0];
      if (d.transfer && (!destination || d.destinationId !== destination.id))
        fail(
          409,
          "destination_changed",
          "Review the configured destination before authorizing transfer.",
        );
      const g = this.grant(u, b);
      return this.save(
        u,
        "grant",
        u.id,
        {
          ...d,
          destinationName: d.transfer ? destination.data.name : null,
          state: "authorized",
          recipient: u.tenant_id,
          purpose: "sports participation onboarding",
        },
        g?.id,
      );
    }
    if (a === "revoke-grant") {
      parent();
      object(d, ["bundleId"]);
      const b = this.get(u, d.bundleId, "bundle"),
        g = this.grant(u, b);
      if (!g) fail(409, "missing_grant", "No authorization.");
      return this.save(
        u,
        "grant",
        u.id,
        { ...g.data, state: "revoked", revokedAt: s.clock() },
        g.id,
      );
    }
    if (a === "review-health") {
      club();
      object(d, ["bundleId", "state"]);
      choice(d.state, ["accepted", "incomplete", "expired"]);
      const b = this.get(u, d.bundleId, "bundle");
      const health = this.viewHealth(u, b);
      if (!health)
        fail(403, "no_authorization", "No active healthcare access.");
      if (
        d.state === "accepted" &&
        ["incomplete_or_expired", "authorization_required"].includes(
          this.status(u, b).healthcare,
        )
      )
        fail(
          409,
          "incomplete_healthcare",
          "All requested healthcare fields and unexpired documents must be authorized before acceptance.",
        );
      const old = this.rows(u, "review").find((x) => x.data.bundleId === b.id);
      return this.save(
        u,
        "review",
        b.parent_id,
        {
          ...d,
          healthVersion: health.version,
          grantVersion: this.grant(u, b).version,
          administrativeOnly: true,
        },
        old?.id,
      );
    }
    if (a === "pay") {
      parent();
      object(d, ["bundleId", "methodId", "scenario", "authorization"]);
      const b = this.get(u, d.bundleId, "bundle"),
        m = this.own(u, d.methodId, "method");
      choice(d.scenario, ["success", "failed", "cancelled"]);
      if (!m.data.active || d.authorization !== true || b.data.amount <= 0)
        fail(
          400,
          "payment_not_allowed",
          "An active method and separate payment authorization are required.",
        );
      if (
        this.rows(u, "payment").some(
          (x) => x.data.bundleId === b.id && x.data.state === "success",
        )
      )
        fail(
          409,
          "duplicate_payment",
          "This fictional request is already paid.",
        );
      return this.save(u, "payment", u.id, {
        bundleId: b.id,
        state: d.scenario,
        amount: b.data.amount,
        currency: "USD",
        receipt:
          d.scenario === "success" ? "SYN-RECEIPT-" + randomUUID() : null,
        simulated: true,
        authorizedAt: s.clock(),
      });
    }
    if (a === "submit") {
      parent();
      object(d, [
        "bundleId",
        "responses",
        "signature",
        "retentionAcknowledged",
      ]);
      const b = this.get(u, d.bundleId, "bundle"),
        f = b.data.formSnapshot;
      if (!f) fail(409, "no_form", "No assigned form.");
      if (
        !Array.isArray(d.responses) ||
        d.responses.length !== f.questions.length ||
        d.retentionAcknowledged !== true
      )
        fail(
          400,
          "invalid_submission",
          "Complete each question and acknowledge club retention.",
        );
      const old = this.rows(u, "submission").find(
        (x) => x.data.bundleId === b.id,
      );
      if (old && old.data.state === "approved")
        fail(
          409,
          "correction_required",
          "Request a correction to an approved submission.",
        );
      return this.save(
        u,
        "submission",
        u.id,
        {
          bundleId: b.id,
          formId: b.data.formId,
          formVersion: b.data.formVersion,
          formSnapshot: f,
          responses: d.responses.map((x) => text(x, 500)),
          signature: text(d.signature, 100),
          signing: "simulated acknowledgment; not a validated e-signature",
          state: "submitted",
          submittedAt: s.clock(),
          retainUntil: s.clock() + f.retentionDays * 86400000,
        },
        old?.id,
      );
    }
    if (a === "review-submission") {
      club();
      object(d, ["id", "state", "note"]);
      choice(d.state, ["approved", "corrections_requested"]);
      const r = this.get(u, d.id, "submission");
      if (
        !["submitted", "corrections_requested", "approved"].includes(
          r.data.state,
        )
      )
        fail(409, "invalid_state", "Submission unavailable.");
      return this.save(
        u,
        "submission",
        r.parent_id,
        {
          ...r.data,
          state: d.state,
          note: text(d.note, 500),
          reviewedAt: s.clock(),
        },
        r.id,
      );
    }
    if (a === "correction") {
      parent();
      object(d, ["id", "note"]);
      const r = this.own(u, d.id, "submission");
      const correction = this.save(u, "correction", u.id, {
        submissionId: r.id,
        note: text(d.note, 500),
        requestedAt: s.clock(),
      });
      this.save(
        u,
        "submission",
        u.id,
        { ...r.data, state: "corrections_requested" },
        r.id,
      );
      return correction;
    }
    if (a === "destination") {
      club();
      object(d, ["name", "mapping", "required", "automatic", "scenario"]);
      text(d.name, 100);
      object(d.mapping, transferFields);
      const names = Object.values(d.mapping);
      if (
        !names.length ||
        names.some(
          (x) =>
            typeof x !== "string" || !/^[a-zA-Z][a-zA-Z0-9_]{0,39}$/.test(x),
        ) ||
        new Set(names).size !== names.length
      )
        fail(400, "mapping_error", "Use unique simple destination fields.");
      fields(d.required, transferFields);
      if (
        !d.required.includes("playerRef") ||
        !d.mapping.playerRef ||
        d.required.some((x) => !d.mapping[x])
      )
        fail(400, "mapping_error", "Map playerRef and all required fields.");
      choice(d.scenario, ["acknowledged", "failed"]);
      if (typeof d.automatic !== "boolean")
        fail(400, "invalid_input", "Choose manual or automatic.");
      const old = this.rows(u, "destination")[0];
      return this.save(
        u,
        "destination",
        null,
        { ...d, simulated: true },
        old?.id,
      );
    }
    if (a === "handoff") {
      club();
      object(d, ["bundleId"]);
      return this.enqueue(u, this.get(u, d.bundleId, "bundle"), false);
    }
    if (a === "retry-handoff") {
      club();
      object(d, ["id"]);
      const h = this.get(u, d.id, "handoff");
      if (h.data.state !== "failed" || h.data.attempts >= 3)
        fail(
          409,
          "retry_exhausted",
          "Only failed deliveries may retry, up to three attempts.",
        );
      const b = this.get(u, h.data.bundleId, "bundle");
      const { payload, dest, g } = this.payload(u, b);
      return this.save(
        u,
        "handoff",
        h.parent_id,
        {
          ...h.data,
          state: "queued",
          error: null,
          payload,
          payloadHash: createHash("sha256")
            .update(JSON.stringify(payload))
            .digest("hex"),
          destinationId: dest.id,
          destinationName: dest.data.name,
          destinationVersion: dest.version,
          authorizationId: g.id,
          authorizationVersion: g.version,
        },
        h.id,
      );
    }
    fail(400, "unknown_action", "Unsupported action.");
  }
  payload(u, b) {
    const status = this.status(u, b);
    if (!status.ready)
      fail(
        409,
        "requirements_incomplete",
        "Complete identity, healthcare review, payment, paperwork and transfer authorization first.",
      );
    const dest = this.rows(u, "destination")[0];
    if (!dest)
      fail(409, "destination_required", "Configure a simulated destination.");
    const g = this.grant(u, b),
      r = this.s.projection(this.s.visible(u, b.data.requestId));
    if (
      g.data.destinationId !== dest.id ||
      g.data.destinationName !== dest.data.name
    )
      fail(
        409,
        "destination_changed",
        "Parent must authorize this destination.",
      );
    const allowed = {
      playerRef: b.data.playerId,
      identityStatus: r.outcome?.verification_status,
      healthcareStatus: status.healthcare,
      paymentStatus: status.payment,
      paperworkStatus: status.paperwork,
    };
    const payload = {};
    for (const [source, target] of Object.entries(dest.data.mapping)) {
      if (!g.data.transferFields.includes(source)) continue;
      if (
        source === "identityStatus" &&
        !r.consent?.scopes.includes("verification_status")
      )
        continue;
      payload[target] = allowed[source];
    }
    if (
      dest.data.required.some(
        (f) =>
          !g.data.transferFields.includes(f) ||
          payload[dest.data.mapping[f]] === undefined,
      )
    )
      fail(
        409,
        "mapping_error",
        "Required fields are missing or not authorized.",
      );
    return { payload, dest, g };
  }
  enqueue(u, b, automatic) {
    const { payload, dest, g } = this.payload(u, b);
    const prior = this.rows(u, "handoff").find((x) => x.data.bundleId === b.id);
    if (prior)
      fail(
        409,
        "duplicate_handoff",
        "This checklist already has a delivery. Retry its failed delivery rather than sending a duplicate.",
      );
    return this.save(u, "handoff", b.parent_id, {
      bundleId: b.id,
      playerId: b.data.playerId,
      destinationId: dest.id,
      destinationName: dest.data.name,
      destinationVersion: dest.version,
      authorizationId: g.id,
      authorizationVersion: g.version,
      payload,
      payloadHash: createHash("sha256")
        .update(JSON.stringify(payload))
        .digest("hex"),
      automatic,
      state: "queued",
      attempts: 0,
      simulated: true,
    });
  }
  work() {
    const s = this.s;
    for (const org of s.all("SELECT id FROM organizations")) {
      const u = s.one(
        "SELECT * FROM users WHERE tenant_id=? AND role='club'",
        org.id,
      );
      if (!u) continue;
      s.tx(() => {
        const dest = this.rows(u, "destination")[0];
        if (dest?.data.automatic)
          for (const b of this.rows(u, "bundle")) {
            if (this.rows(u, "handoff").some((h) => h.data.bundleId === b.id))
              continue;
            try {
              this.enqueue(u, b, true);
            } catch (e) {
              if (!e.status) throw e;
            }
          }
        for (const h of this.rows(u, "handoff").filter((x) =>
          ["queued", "sent"].includes(x.data.state),
        )) {
          let data = { ...h.data };
          if (data.state === "queued") data.attempts++;
          try {
            const b = this.get(u, data.bundleId, "bundle"),
              current = this.payload(u, b);
            if (
              current.g.id !== data.authorizationId ||
              current.g.version !== data.authorizationVersion ||
              current.dest.id !== data.destinationId ||
              current.dest.version !== data.destinationVersion ||
              JSON.stringify(current.payload) !== JSON.stringify(data.payload)
            )
              fail(
                409,
                "authorization_changed",
                "Authorization or mapping changed; queued payload was not sent.",
              );
            if (data.state === "queued") {
              data.state = "sent";
              data.sentAt = s.clock();
            } else {
              data.state = current.dest.data.scenario;
              if (data.state === "failed")
                data.error = "simulated_destination_failure";
              data.acknowledgment =
                data.state === "acknowledged"
                  ? "SIMULATED acknowledgment; no external delivery"
                  : null;
            }
          } catch (e) {
            if (!e.status) throw e;
            data.state = "failed";
            data.error = e.code;
          }
          this.save(u, "handoff", h.parent_id, data, h.id);
        }
      });
    }
  }
  document(u, id, version, documentField = "clearanceDocument") {
    choice(documentField, ["clearanceDocument", "physicalDocument"]);
    const r = this.get(u, id);
    if (!["health", "form", "submission", "bundle"].includes(r.kind))
      fail(404, "not_found", "Document unavailable.");
    if (r.kind === "health" && u.role === "club") {
      const b = this.rows(u, "bundle").find(
        (b) =>
          b.data.playerId === r.data.playerId &&
          this.active(this.grant(u, b)) &&
          this.grant(u, b).data.fields.includes(documentField) &&
          b.data.healthFields.includes(documentField),
      );
      if (!b) fail(403, "no_authorization", "No active document permission.");
      if (version !== r.version)
        fail(
          403,
          "version_restricted",
          "Only the current wallet document is shared.",
        );
    }
    const v = this.s.one(
      "SELECT data_json FROM portfolio_versions WHERE record_id=? AND version=?",
      id,
      version,
    );
    if (!v) fail(404, "not_found", "Version unavailable.");
    const data = JSON.parse(v.data_json),
      doc =
        r.kind === "health"
          ? data[documentField]
          : r.kind === "form"
            ? data.paperwork
            : data.formSnapshot?.paperwork;
    if (!doc) fail(404, "not_found", "No document.");
    this.s.tx(() =>
      this.s.audit(u.tenant_id, u.id, "portfolio.document.read", null, {
        recordId: id,
        version,
      }),
    );
    return doc.text;
  }
}
