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
start();
