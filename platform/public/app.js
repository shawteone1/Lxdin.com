"use strict";
const $ = (id) => document.getElementById(id),
  element = (tag, text, cls) => {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (cls) node.className = cls;
    return node;
  };
let user,
  csrf,
  selected = null;
const title = (s) =>
  s.replaceAll("_", " ").replace(/\b\w/g, (c) => c.toUpperCase());
const time = (t) => new Date(t).toLocaleString();
function feedback(message) {
  $("feedback").textContent = message;
}
async function api(path, body) {
  const response = await fetch("/api/v1" + path, {
    method: body === undefined ? "GET" : "POST",
    credentials: "same-origin",
    headers:
      body === undefined
        ? {}
        : { "Content-Type": "application/json", "X-CSRF-Token": csrf || "" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const value = await response.json();
  if (!response.ok) {
    if (response.status === 401 && user) {
      user = null;
      showLogin();
    }
    throw Error(value.error.message + " [" + value.error.code + "]");
  }
  return value;
}
function showLogin() {
  user = null;
  csrf = null;
  selected = null;
  $("workspace").hidden = true;
  $("login-panel").hidden = false;
  $("logout").hidden = true;
  $("password").value = "";
  $("portfolio").replaceChildren();
  operationMessages.clear();
  $("requests").replaceChildren();
  $("detail").replaceChildren();
  $("audit-events").replaceChildren();
  $("audit-panel").hidden = true;
}
async function start() {
  try {
    const me = await api("/auth/me");
    user = me.user;
    csrf = me.csrf;
    await workspace();
  } catch {
    showLogin();
  }
}
async function workspace() {
  $("login-panel").hidden = true;
  $("workspace").hidden = false;
  $("logout").hidden = false;
  $("identity").textContent = "LXDiN / " + title(user.role) + " workspace";
  $("workspace-title").textContent =
    user.role === "club"
      ? "Purposeful requests. Minimal outcomes."
      : "Your information. Your permission.";
  $("tenant").textContent = user.organization + " · " + user.subjectRef;
  $("club-panel").hidden = user.role !== "club";
  if (user.role === "club") {
    const { parents } = await api("/parents");
    $("parent").replaceChildren(
      ...parents.map((p) => {
        const o = element("option", p.subjectRef);
        o.value = p.id;
        return o;
      }),
    );
  }
  await refresh();
}
async function refresh() {
  await renderPortfolio();
  const { requests } = await api("/requests");
  $("request-count").textContent = String(requests.length);
  $("requests").replaceChildren();
  if (!requests.length)
    $("requests").append(
      element(
        "p",
        "No requests yet. Club users can define a requirement for their assigned fictional parent.",
      ),
    );
  for (const r of requests) {
    const b = element("button", undefined, "request");
    b.type = "button";
    b.dataset.requestId = r.id;
    b.append(
      element("strong", title(r.purpose)),
      element("span", title(r.status) + " · " + r.subjectRef),
      element("span", "Expires " + time(r.expiresAt)),
    );
    b.onclick = () => run(() => detail(r.id));
    $("requests").append(b);
  }
  if (selected && requests.some((r) => r.id === selected))
    await detail(selected);
}
function fact(list, label, value) {
  list.append(element("dt", label), element("dd", value));
}
async function detail(id) {
  selected = id;
  const { request: r } = await api("/requests/" + id),
    box = $("detail");
  box.hidden = false;
  box.replaceChildren(
    element("p", "REQUEST DETAILS", "eyebrow"),
    element("h2", title(r.purpose)),
    element("span", title(r.status), "badge"),
  );
  const facts = element("dl", undefined, "facts");
  fact(facts, "Purpose", title(r.purpose));
  fact(facts, "Recipient", r.recipient);
  fact(facts, "Fictional association", r.subjectRef);
  fact(facts, "Requested information", r.requestedScopes.map(title).join(", "));
  fact(
    facts,
    "Consent",
    r.consent
      ? title(r.consent.state) + " · " + r.consent.scopes.map(title).join(", ")
      : "Not granted",
  );
  fact(facts, "Expires", time(r.expiresAt));
  fact(
    facts,
    "Provider boundary",
    "NSID simulator v1 · " + r.scenario + " scenario · No live connection",
  );
  box.append(facts);
  if (r.outcome) {
    const results = element("div", undefined, "result");
    results.append(element("strong", "Permitted outcomes only"));
    for (const [key, value] of Object.entries(r.outcome))
      results.append(element("p", title(key) + ": " + title(value)));
    box.append(results);
  } else
    box.append(
      element(
        "p",
        "No verification claims are available for sharing in the current consent/status state.",
      ),
    );
  if (user.role === "parent" && r.status === "awaiting_consent") {
    const form = element("form"),
      legend = element("fieldset");
    legend.append(
      element(
        "legend",
        "Information I authorize for this purpose and recipient",
      ),
    );
    for (const scope of r.requestedScopes) {
      const label = element("label", undefined, "check"),
        check = element("input");
      check.type = "checkbox";
      check.name = "consentScope";
      check.value = scope;
      check.checked = scope === "verification_status";
      check.disabled = scope === "verification_status";
      label.append(check, document.createTextNode(title(scope)));
      legend.append(label);
    }
    form.append(
      legend,
      element(
        "p",
        "I authorize only these outcomes for this stated purpose and recipient until the request expires. I can revoke later.",
      ),
    );
    const actions = element("div", undefined, "actions"),
      approve = element("button", "Authorize selected information", "primary");
    approve.type = "submit";
    const reject = element("button", "Reject request", "danger");
    reject.type = "button";
    reject.onclick = () =>
      run(async () => {
        await api("/requests/" + id + "/consent", {
          decision: "reject",
          scopes: [],
        });
        feedback("Request rejected. No provider submission was authorized.");
        await refresh();
      });
    actions.append(approve, reject);
    form.append(actions);
    form.onsubmit = (e) => {
      e.preventDefault();
      run(async () => {
        const scopes = [...form.querySelectorAll("input:checked")].map(
          (c) => c.value,
        );
        await api("/requests/" + id + "/consent", {
          decision: "authorize",
          scopes,
        });
        feedback(
          "Consent saved. The local NSID simulator processed the authorized request.",
        );
        await refresh();
      });
    };
    box.append(form);
  }
  if (
    user.role === "parent" &&
    r.consent?.state === "authorized" &&
    r.status !== "expired"
  ) {
    const b = element("button", "Revoke authorization", "danger");
    b.onclick = () =>
      run(async () => {
        await api("/requests/" + id + "/revoke", {});
        feedback("Authorization revoked. Outcomes are no longer released.");
        await refresh();
      });
    box.append(b);
  }
  if (user.role === "club" && r.status === "unavailable") {
    const b = element("button", "Retry simulated provider");
    b.onclick = () =>
      run(async () => {
        await api("/requests/" + id + "/retry", {});
        feedback("Retry processed within the existing backoff/budget.");
        await refresh();
      });
    box.append(b);
  }
  if (user.role === "club" && ["verified", "pending"].includes(r.status)) {
    const b = element("button", "Replay deterministic simulator event");
    b.onclick = () =>
      run(async () => {
        const result = await api("/requests/" + id + "/simulator-events", {
          eventId: "SYN-EVENT-review-" + id,
        });
        feedback(
          result.duplicate
            ? "Duplicate ignored. No status change."
            : "Simulated event recorded. No external provider contacted.",
        );
        await refresh();
      });
    box.append(b);
  }
  box.append(element("h3", "Persistent status history"));
  const history = element("ol");
  for (const event of r.history)
    history.append(
      element(
        "li",
        title(event.status) +
          " · " +
          title(event.reason) +
          " · " +
          time(event.at),
      ),
    );
  box.append(history);
}
async function run(fn) {
  try {
    await fn();
  } catch (e) {
    feedback(e.message);
  }
}
$("login-form").onsubmit = (e) => {
  e.preventDefault();
  run(async () => {
    const result = await api("/auth/login", {
      email: $("email").value,
      password: $("password").value,
    });
    user = result.user;
    csrf = result.csrf;
    $("password").value = "";
    feedback("Signed in to " + user.organization + ".");
    await workspace();
  });
};
$("logout").onclick = () =>
  run(async () => {
    await api("/auth/logout", {});
    showLogin();
    feedback("Signed out. Your server session was invalidated.");
  });
$("refresh").onclick = () =>
  run(async () => {
    await refresh();
    feedback("Workspace refreshed from persistent records.");
  });
$("request-form").onsubmit = (e) => {
  e.preventDefault();
  run(async () => {
    const scopes = [
      "verification_status",
      ...["scope-age", "scope-eligibility"]
        .filter((id) => $(id).checked)
        .map((id) => $(id).value),
    ];
    const result = await api("/requests", {
      parentId: $("parent").value,
      purpose: $("purpose").value,
      scopes,
      scenario: $("scenario").value,
      expiresInMinutes: Number($("expiry").value),
    });
    selected = result.request.id;
    feedback("Request saved. Awaiting the assigned parent’s authorization.");
    await refresh();
  });
};
$("show-audit").onclick = () =>
  run(async () => {
    const { events } = await api("/audit");
    $("audit-panel").hidden = false;
    $("audit-events").replaceChildren(
      ...events.map((e) =>
        element(
          "li",
          e.action +
            " · " +
            time(e.at) +
            " · " +
            (e.actorId || "system") +
            " · " +
            e.hash.slice(0, 12),
        ),
      ),
    );
  });

// Operational wallet/paperwork controls reuse the authenticated API and existing visual system.
const pick = (label, options) => {
  const n = element("select");
  n.setAttribute("aria-label", label);
  for (const [value, name] of options) {
    const o = element("option", name);
    o.value = value;
    n.append(o);
  }
  return n;
};
const input = (label, value = "", type = "text") => {
  const n = element("input");
  n.setAttribute("aria-label", label);
  n.type = type;
  n.value = value;
  return n;
};
const check = (label, checked = false) => {
  const n = input(label, "", "checkbox");
  n.checked = checked;
  return n;
};
const field = (label, n) => {
  const l = element("label", label);
  l.append(n);
  return l;
};
const area = (label, value = "") => {
  const n = element("textarea");
  n.setAttribute("aria-label", label);
  n.value = value;
  return n;
};
const choices = (label, items) => {
  const f = element("fieldset");
  f.append(element("legend", label));
  for (const [id, name, checked] of items) {
    const c = check(name, checked);
    c.value = id;
    f.append(field(name, c));
  }
  f.values = () => [...f.querySelectorAll("input:checked")].map((c) => c.value);
  return f;
};
function operation(box, label, controls, action) {
  const key =
    (box.dataset.bundle ||
      box.dataset.record ||
      box.id ||
      box.querySelector("h3")?.textContent ||
      "workspace") +
    "|" +
    label;
  const f = element("form"),
    message = element("p", "", "small");
  message.setAttribute("role", "status");
  message.textContent = operationMessages.get(key) || "";
  const b = element("button", label, "primary");
  b.type = "submit";
  f.append(...controls, b, message);
  f.onsubmit = async (e) => {
    e.preventDefault();
    b.disabled = true;
    message.textContent = "Saving…";
    try {
      await action();
      message.textContent = "Saved.";
      operationMessages.set(key, "Saved successfully.");
      await refresh();
    } catch (e) {
      message.textContent = e.message;
    } finally {
      b.disabled = false;
    }
  };
  box.append(f);
  return f;
}
const operationMessages = new Map();
const command = (action, data) => api("/portfolio", { action, data });
const options = (rows, name) => rows.map((r) => [r.id, name(r)]);
const docTemplate =
  "SYNTHETIC ONLY\nFictional participation document. No real medical information.";
function docControls(box, label, existing) {
  const upload = input(label, "", "file");
  upload.accept = ".txt,text/plain";
  const content = area(label + " text", existing?.text || docTemplate),
    name = input(label + " filename", existing?.name || "fictional.txt"),
    issued = input(
      label + " date",
      existing?.date || new Date().toISOString().slice(0, 10),
      "date",
    ),
    expiry = input(
      label + " expiry",
      existing?.expires || "2027-12-31",
      "date",
    );
  const msg = element(
    "p",
    "Only synthetic .txt files, up to 4 KB. Begin with SYNTHETIC ONLY.",
  );
  upload.onchange = async () => {
    const file = upload.files[0];
    if (!file) return;
    if (file.size > 4000 || !file.name.endsWith(".txt")) {
      msg.textContent = "Use a .txt file no larger than 4 KB.";
      upload.value = "";
      return;
    }
    content.value = await file.text();
    name.value = file.name;
  };
  box.push(
    field(label, upload),
    msg,
    field("Document filename", name),
    field("Fictional document text", content),
    field("Document date", issued),
    field("Document expiry", expiry),
  );
  return () => ({
    name: name.value,
    text: content.value,
    date: issued.value,
    expires: expiry.value,
  });
}
async function renderPortfolio() {
  const data = await api("/portfolio"),
    box = $("portfolio");
  box.replaceChildren(
    element(
      "h2",
      user.role === "parent"
        ? "A. Player wallet"
        : "Player onboarding and retained paperwork",
    ),
    element(
      "p",
      "Synthetic information only. NSID, checkout, signing and system-of-record delivery are simulations. Box, DocuSign and Fiserv are not connected.",
    ),
  );
  const section = (title) => {
    const s = element("section", undefined, "portfolio-section");
    s.append(element("h3", title));
    box.append(s);
    return s;
  };
  if (user.role === "parent") {
    const identity = section("Identity verification — NSID simulator");
    const identityRequests = await api("/requests");
    identity.append(
      element(
        "p",
        "Review identity requests independently of healthcare, payment and club approval.",
      ),
    );
    for (const r of identityRequests.requests) {
      const button = element(
        "button",
        title(r.purpose) + " · " + title(r.status),
      );
      button.type = "button";
      button.onclick = () =>
        run(async () => {
          await detail(r.id);
          $("detail").scrollIntoView({ behavior: "smooth", block: "start" });
        });
      identity.append(button);
    }
    const players = section("Players and healthcare source records");
    const name = input("Fictional player name", "SYN Player");
    operation(
      players,
      "Add fictional player",
      [field("Player name", name)],
      () => command("player", { name: name.value }),
    );
    for (const p of data.player) {
      const card = element("article", undefined, "result");
      card.dataset.record = p.id;
      card.append(element("h4", p.data.name));
      const h = data.health.find((h) => h.data.playerId === p.id),
        controls = [];
      const emergency = input(
          "Emergency contact " + p.data.name,
          h?.data.emergencyContact || "SYN contact — fictional",
        ),
        alerts = input(
          "Medical alerts " + p.data.name,
          h?.data.medicalAlerts || "SYN no reported alerts",
        ),
        insurance = input(
          "Insurance " + p.data.name,
          h?.data.insurance || "SYN insurance reference",
        );
      controls.push(
        field("Emergency contact", emergency),
        field("Allergies / medical alerts", alerts),
        field("Insurance information", insurance),
      );
      const doc = docControls(
        controls,
        "Participation clearance " + p.data.name,
        h?.data.clearanceDocument,
      );
      const physicalDoc = docControls(
        controls,
        "Sports physical " + p.data.name,
        h?.data.physicalDocument,
      );
      operation(card, "Save / replace healthcare record", controls, () =>
        command("health", {
          playerId: p.id,
          emergencyContact: emergency.value,
          medicalAlerts: alerts.value,
          insurance: insurance.value,
          clearanceDocument: doc(),
          physicalDocument: physicalDoc(),
        }),
      );
      if (h) {
        card.append(
          element(
            "p",
            "Source version " +
              h.version +
              " · Replacement requires a new club review.",
          ),
        );
        const a = element("a", "Download current fictional document");
        a.href = "/api/v1/documents/" + h.id + "/" + h.version;
        card.append(a);
      }
      players.append(card);
    }
    const methods = section("Payment methods — simulated provider-hosted flow");
    methods.append(
      element(
        "p",
        "Choose a predefined fictional method. Do not enter real card numbers or CVVs. Payment authorization is separate from information sharing.",
      ),
    );
    const preset = pick("Fictional payment preset", [
      ["visa", "Fictional Visa •••• 4242"],
      ["mastercard", "Fictional Mastercard •••• 4444"],
    ]);
    operation(
      methods,
      "Add fictional payment method",
      [field("Simulated checkout method", preset)],
      () => command("method", { preset: preset.value }),
    );
    for (const m of data.method.filter((m) => m.data.active)) {
      const row = element("article");
      row.append(
        element(
          "p",
          m.data.brand + " •••• " + m.data.last4 + " · " + m.data.expiry,
        ),
      );
      operation(row, "Remove method", [], () =>
        command("remove-method", { id: m.id }),
      );
      methods.append(row);
    }
  } else {
    const forms = section("Club forms and retention");
    const title = input("Form title", "SYN club code of conduct"),
      category = pick(
        "Form category",
        ["waiver", "policy", "code_of_conduct", "acknowledgment"].map((x) => [
          x,
          x,
        ]),
      ),
      questions = area(
        "Form questions",
        "I acknowledge the fictional club policy.",
      ),
      retention = input("Retention days", "365", "number"),
      existing = pick("Form to version", [
        ["", "Create new"],
        ...options(data.form, (r) => r.data.title + " v" + r.version),
      ]),
      controls = [
        field("Form title", title),
        field("Category", category),
        field("Questions — one per line", questions),
        field("Retention days", retention),
        field("New form or replacement version", existing),
      ];
    const doc = docControls(controls, "Club paperwork");
    operation(forms, "Save club form version", controls, () =>
      command("form", {
        title: title.value,
        category: category.value,
        questions: questions.value.split("\n").filter(Boolean),
        retentionDays: Number(retention.value),
        paperwork: doc(),
        ...(existing.value ? { id: existing.value } : {}),
      }),
    );
    const assign = section("Assign combined onboarding checklist");
    assign.append(
      element(
        "p",
        "First create an identity verification request below. A player appears here after their parent adds them.",
      ),
    );
    const reqs = await api("/requests");
    const request = pick(
        "Identity request",
        reqs.requests.map((r) => [
          r.id,
          r.subjectRef + " · " + r.id.slice(0, 8),
        ]),
      ),
      player = pick(
        "Assigned player",
        options(data.player, (r) => r.data.name),
      ),
      form = pick("Assigned form", [
        ["", "No paperwork required"],
        ...options(data.form, (r) => r.data.title + " v" + r.version),
      ]),
      hc = choices(
        "Requested healthcare",
        data.healthFields.map((f) => [f, f, true]),
      ),
      amount = input("Amount cents", "2500", "number"),
      deadline = input(
        "Checklist deadline",
        new Date(Date.now() + 86400000).toISOString().slice(0, 16),
        "datetime-local",
      );
    operation(
      assign,
      "Assign checklist",
      [
        field("Verification request", request),
        field("Player", player),
        hc,
        field("Payment amount in USD cents (0 = not required)", amount),
        field("Club form", form),
        field("Deadline", deadline),
      ],
      () =>
        command("bundle", {
          requestId: request.value,
          playerId: player.value,
          healthFields: hc.values(),
          amount: Number(amount.value),
          formId: form.value || null,
          deadline: new Date(deadline.value).getTime(),
        }),
    );
    const dest = section("Simulated system-of-record mapping");
    const d = data.destination[0]?.data;
    const destination = input(
        "Destination name",
        d?.name || "SYN club records",
      ),
      mapping = area(
        "Field mapping",
        JSON.stringify(
          d?.mapping || {
            playerRef: "player_id",
            identityStatus: "identity",
            healthcareStatus: "healthcare",
            paymentStatus: "payment",
            paperworkStatus: "paperwork",
          },
          null,
          2,
        ),
      ),
      required = choices(
        "Required transfer fields",
        data.transferFields.map((f) => [f, f, d?.required.includes(f) ?? true]),
      ),
      automatic = check("Automatic handoff", d?.automatic || false),
      scenario = pick("Delivery scenario", [
        ["acknowledged", "Simulated acknowledgment"],
        ["failed", "Simulated failure"],
      ]);
    scenario.value = d?.scenario || "acknowledged";
    operation(
      dest,
      "Save simulated destination",
      [
        field("Destination", destination),
        field("Mapping JSON — permitted status fields only", mapping),
        required,
        field(
          "Automatic handoff after requirements and permission are satisfied",
          automatic,
        ),
        field("Simulator delivery scenario", scenario),
      ],
      () =>
        command("destination", {
          name: destination.value,
          mapping: JSON.parse(mapping.value),
          required: required.values(),
          automatic: automatic.checked,
          scenario: scenario.value,
        }),
    );
  }
  const paperwork = section(
    user.role === "parent"
      ? "B. Club paperwork and onboarding checklists"
      : "Player checklists — separate outcomes",
  );
  paperwork.append(
    element(
      "p",
      "Wallet access is revocable and read-only for clubs. Read-only access cannot prevent copying. Submitted club paperwork is retained for the disclosed period; revocation does not delete retained submissions or previously transferred copies. Club healthcare acceptance is administrative, not clinical approval.",
    ),
  );
  for (const b of data.bundles) {
    const card = element("article", undefined, "result"),
      d = b.data;
    card.dataset.bundle = b.id;
    card.append(
      element(
        "h4",
        "Player " +
          (data.player.find((p) => p.id === d.playerId)?.data.name ||
            d.playerId),
      ),
      element(
        "p",
        "Recipient: " +
          user.organization +
          " · Purpose: sports participation onboarding · Deadline: " +
          time(d.deadline),
      ),
      element(
        "p",
        Object.entries(d.status)
          .filter(([k]) => !["ready", "overdue"].includes(k))
          .map(([k, v]) => title(k) + ": " + title(v))
          .join(" | "),
      ),
      element(
        "p",
        d.status.overdue
          ? "Deadline passed — contact the club."
          : d.status.ready
            ? "Requirements satisfied; ready for club approval and simulated handoff."
            : "Next: complete each requirement marked required, incomplete, or awaiting review.",
      ),
    );
    if (user.role === "parent") {
      const grant = data.grant.find((g) => g.data.bundleId === b.id);
      const shares = choices(
          "Healthcare fields to share",
          d.healthFields.map((f) => [
            f,
            f,
            grant?.data.state === "authorized" && grant.data.fields.includes(f),
          ]),
        ),
        transfers = choices(
          "Transferable status fields",
          data.transferFields.map((f) => [
            f,
            f,
            grant?.data.transferFields.includes(f) ?? true,
          ]),
        ),
        transfer = check(
          "Authorize status transfer",
          grant?.data.state === "authorized" && grant.data.transfer,
        ),
        expires = input(
          "Access expires",
          new Date(Math.min(d.deadline, Date.now() + 3600000))
            .toISOString()
            .slice(0, 16),
          "datetime-local",
        );
      operation(
        card,
        "Authorize selected wallet access",
        [
          element(
            "p",
            "Simulated destination: " +
              (data.destination[0]?.data.name ||
                "Not configured; club must configure before transfer authorization."),
          ),
          shares,
          transfers,
          field(
            "Allow selected status fields to simulated club system",
            transfer,
          ),
          field("Access expiry", expires),
        ],
        () =>
          command("grant", {
            bundleId: b.id,
            fields: shares.values(),
            transferFields: transfers.values(),
            ...(transfer.checked
              ? { destinationId: data.destination[0]?.id }
              : {}),
            transfer: transfer.checked,
            expiresAt: new Date(expires.value).getTime(),
          }),
      );
      if (grant?.data.state === "authorized")
        operation(card, "Revoke wallet access", [], () =>
          command("revoke-grant", { bundleId: b.id }),
        );
      if (d.amount > 0) {
        const method = pick(
            "Payment method",
            options(
              data.method.filter((m) => m.data.active),
              (m) => m.data.brand + " •••• " + m.data.last4,
            ),
          ),
          sc = pick("Checkout result", [
            ["success", "Success"],
            ["failed", "Failure"],
            ["cancelled", "Cancel"],
          ]),
          authorize = check("Authorize payment");
        operation(
          card,
          "Run simulated checkout",
          [
            element(
              "p",
              "Requested payment: USD " + (d.amount / 100).toFixed(2),
            ),
            field("Fictional method", method),
            field("Simulated checkout outcome", sc),
            field("I separately authorize this fictional payment", authorize),
          ],
          () =>
            command("pay", {
              bundleId: b.id,
              methodId: method.value,
              scenario: sc.value,
              authorization: authorize.checked,
            }),
        );
      }
      if (d.formSnapshot) {
        const paperworkLink = element(
          "a",
          "Download assigned fictional club paperwork",
        );
        paperworkLink.href = "/api/v1/documents/" + b.id + "/" + b.version;
        card.append(paperworkLink);
        const f = d.formSnapshot,
          submission = data.submission.find((x) => x.data.bundleId === b.id);
        card.append(
          element("h4", f.title + " · assigned version " + d.formVersion),
          element(
            "p",
            "Club retention: " +
              f.retentionDays +
              " days from submission. Simulated signing only; no DocuSign or validated e-signature.",
          ),
        );
        const answers = f.questions.map((q, i) =>
            input(
              "Answer " + (i + 1) + " " + b.id,
              submission?.data.responses[i] || "",
            ),
          ),
          signature = input("Simulated signature " + b.id, "SYN Parent"),
          ack = check("Acknowledge retention " + b.id);
        operation(
          card,
          "Submit / resubmit club paperwork",
          [
            ...answers.map((n, i) => field(f.questions[i], n)),
            field("Simulated typed acknowledgment", signature),
            field("I understand the club retains this submission", ack),
          ],
          () =>
            command("submit", {
              bundleId: b.id,
              responses: answers.map((n) => n.value),
              signature: signature.value,
              retentionAcknowledged: ack.checked,
            }),
        );
        if (submission) {
          const note = input(
            "Correction note " + b.id,
            "Please correct my fictional submission.",
          );
          operation(
            card,
            "Request submission correction",
            [field("Correction request", note)],
            () =>
              command("correction", { id: submission.id, note: note.value }),
          );
        }
      }
    } else {
      if (d.health) {
        for (const documentField of [
          "clearanceDocument",
          "physicalDocument",
        ].filter((f) => d.health.fields[f])) {
          const link = element(
            "a",
            "Download authorized fictional " + documentField,
          );
          link.href =
            "/api/v1/documents/" +
            d.health.id +
            "/" +
            d.health.version +
            "/" +
            documentField;
          card.append(link);
        }
        card.append(element("h4", "Authorized healthcare — read-only"));
        for (const [key, value] of Object.entries(d.health.fields))
          card.append(
            element(
              "p",
              title(key) +
                ": " +
                (typeof value === "object"
                  ? value.name + " · expires " + value.expires
                  : value),
            ),
          );
        const state = pick("Healthcare review " + b.id, [
          ["accepted", "Accepted administratively"],
          ["incomplete", "Incomplete"],
          ["expired", "Expired"],
        ]);
        operation(
          card,
          "Save healthcare review",
          [field("Administrative outcome", state)],
          () =>
            command("review-health", { bundleId: b.id, state: state.value }),
        );
      }
      operation(card, "Approve & Send", [], () =>
        command("handoff", { bundleId: b.id }),
      );
    }
    for (const payment of data.payment.filter((p) => p.data.bundleId === b.id))
      card.append(
        element(
          "p",
          "Simulated payment: " +
            payment.data.state +
            " · " +
            (payment.data.receipt || "No receipt"),
        ),
      );
    for (const sub of data.submission.filter((s) => s.data.bundleId === b.id)) {
      card.append(
        element("h4", "Club-retained submission · " + sub.data.state),
        element("p", "Retained until " + time(sub.data.retainUntil)),
      );
      for (const version of sub.versions) {
        const details = element("details"),
          summary = element(
            "summary",
            "Retained version " + version.version + " · " + time(version.at),
          );
        details.append(
          summary,
          element("p", version.data.responses.join(" | ")),
          element("p", version.data.signature + " · " + version.data.signing),
        );
        card.append(details);
      }
      if (user.role === "club") {
        const state = pick("Submission review " + sub.id, [
            ["approved", "Approve club paperwork"],
            ["corrections_requested", "Request corrections"],
          ]),
          note = input(
            "Review note " + sub.id,
            "Reviewed fictional submission",
          );
        operation(
          card,
          "Save paperwork review",
          [field("Review decision", state), field("Review note", note)],
          () =>
            command("review-submission", {
              id: sub.id,
              state: state.value,
              note: note.value,
            }),
        );
      }
    }
    for (const h of data.handoff.filter((h) => h.data.bundleId === b.id)) {
      card.append(
        element(
          "p",
          "SIMULATED delivery to " +
            h.data.destinationName +
            ": " +
            h.data.state +
            " · attempts " +
            h.data.attempts,
        ),
        element(
          "p",
          h.data.acknowledgment || h.data.error || "No real external delivery.",
        ),
        element("pre", JSON.stringify(h.data.payload, null, 2)),
      );
      if (user.role === "club" && h.data.state === "failed")
        operation(card, "Retry simulated handoff", [], () =>
          command("retry-handoff", { id: h.id }),
        );
    }
    paperwork.append(card);
  }
}
start();
