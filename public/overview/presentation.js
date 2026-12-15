"use strict";
const $ = (id) => document.getElementById(id);
const icon = (name) => {
  const paths = {
    identity:
      '<rect x="4" y="5" width="24" height="22" rx="4"/><circle cx="12" cy="13" r="3"/><path d="M7 22c0-5 10-5 10 0m4-11h3m-3 5h3m-3 5h3"/>',
    health: '<path d="M11 4h10v7h7v10h-7v7H11v-7H4V11h7z"/>',
    payment:
      '<rect x="3" y="6" width="26" height="20" rx="4"/><path d="M3 13h26M8 21h6"/>',
    paperwork:
      '<path d="M8 3h12l6 6v20H8zM20 3v7h6M12 15h10m-10 5h10m-10 5h6"/>',
    lock: '<rect x="7" y="14" width="18" height="14" rx="3"/><path d="M11 14V9a5 5 0 0110 0v5m-5 7v3"/>',
    check: '<path d="M6 16l7 7L27 8"/>',
    arrow: '<path d="M5 16h22m-8-8l8 8-8 8"/>',
  };
  return (
    '<svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' +
    paths[name] +
    "</svg>"
  );
};
const pathways = [
  ["identity", "Identity & age", "Trusted verification. Selected outcomes."],
  ["health", "Healthcare", "Relevant information. Controlled access."],
  ["payment", "Payments", "Provider-managed payment pathways."],
  [
    "paperwork",
    "Club documentation",
    "Clear requirements. Retained acknowledgments.",
  ],
];
const fixture = Object.freeze({
  family: "The Morgan family",
  parent: "Alex Morgan",
  athlete: "Ava Morgan",
  initials: "AM",
  age: 15,
  sport: "Soccer",
  club: "Northstar Youth FC",
  season: "Spring 2027 registration",
  emergency: "Alex Morgan · (202) 555-0102",
  insurance: "Fictional Family Health · SYN-2048",
  medical: "Fictional seasonal allergy note",
  physical: "Sports physical · expires 1 December 2027",
});
const initial = () => ({
  stage: "overview",
  loaded: false,
  identity: false,
  age: true,
  health: false,
  emergency: false,
  paid: false,
  paperwork: false,
  retain: false,
  accepted: false,
  delivery: "none",
});
let state = initial(),
  epoch = 0;
const pill = (text, kind = "neutral") =>
  '<span class="pill ' + kind + '">' + text + "</span>";
const checks = () => [
  state.identity,
  state.health,
  state.paid,
  state.paperwork,
];
const route = (stage) => {
  state.stage = stage;
  render();
};
const button = (id, text, primary = false) =>
  '<button id="' +
  id +
  '" class="' +
  (primary ? "primary" : "secondary") +
  '">' +
  text +
  (primary ? icon("arrow") : "") +
  "</button>";
function identityOutcome() {
  return state.identity
    ? [
        "Verified · simulated",
        state.age ? "Age band: under 16" : "Age band not shared",
      ]
    : ["Awaiting parent permission"];
}
function panelTitle(kicker, title, description) {
  return (
    '<p class="eyebrow">' +
    kicker +
    "</p><h1>" +
    title +
    '</h1><p class="lead">' +
    description +
    "</p>"
  );
}
function familyStrip() {
  return (
    '<div class="family-strip"><span class="avatar">AM</span><div><strong>Ava Morgan</strong><small>Soccer · Northstar Youth FC · Spring 2027</small></div>' +
    pill("Fictional family") +
    "</div>"
  );
}
function parentFrame(step, title, description, content, side) {
  return (
    '<div class="journey-top"><span class="eyebrow">PARENT WALKTHROUGH</span><span>About 3 minutes · No real information needed</span></div><div class="progress" aria-label="Parent registration progress">' +
    pathways
      .map(
        ([key, label], i) =>
          '<div class="' +
          (i < step ? "done " : i === step ? "active " : "") +
          '"><span>' +
          (i < step ? "✓" : i + 1) +
          "</span><b>" +
          label +
          "</b></div>",
      )
      .join("") +
    '</div><div class="step-head">' +
    familyStrip() +
    "<h1>" +
    title +
    '</h1><p class="lead">' +
    description +
    '</p></div><div class="stage-grid"><section class="surface content-panel">' +
    content +
    '</section><aside class="surface receipt-panel"><p class="eyebrow">THE AUTHORIZED HANDOFF</p>' +
    side +
    '<div class="privacy-note">' +
    icon("lock") +
    "<p>One purpose. One recipient.<br><strong>You choose what moves.</strong></p></div></aside></div>"
  );
}
function overview() {
  return (
    '<section class="overview-hero"><div class="hero-copy">' +
    panelTitle(
      "SECURITY THAT FITS THE WAY SPORT WORKS.",
      "One family.<br>Four requirements.<br><em>Less exposure.</em>",
      "Sensitive information shouldn’t travel through every inbox, spreadsheet and team chat. Give parents control, and organizations the information they actually need.",
    ) +
    '<div class="hero-actions">' +
    button("start", "Explore the solution", true) +
    button("watch-overview", "Watch the product overview") +
    '<span>A three-minute, clickable business walkthrough</span></div><div class="value-line"><span>Reduce unnecessary copies</span><span>Limit unauthorized access</span><span>Simplify onboarding</span></div></div><div class="hero-art surface"><div class="art-top"><span class="eyebrow">THE LXDiN APPROACH</span>' +
    pill("Parent-controlled", "cyan") +
    '</div><div class="control-node"><div class="lock-symbol">' +
    icon("lock") +
    '</div><h2>Information stays<br>under purposeful control.</h2><p>Share the right information.<br>With the right organization.<br>For the right reason.</p></div><div class="art-paths">' +
    pathways
      .map(
        ([k, t]) =>
          "<div>" +
          icon(k) +
          "<strong>" +
          t +
          "</strong><span>Authorized, limited handoff</span></div>",
      )
      .join("") +
    '</div><div class="art-foot"><span>Parent-managed information</span><span class="connector">→ LXDiN →</span><span>Appropriate club outcomes</span></div></div></section><section class="business-strip"><div><b>01</b><h3>Parents choose.</h3><p>Recipient, purpose, information and duration.</p></div><div><b>02</b><h3>Clubs receive less.</h3><p>Relevant outcomes without unnecessary document circulation.</p></div><div><b>03</b><h3>Workflows move forward.</h3><p>Help reduce fraud exposure and administration without replacing existing systems.</p></div></section>'
  );
}
function welcome() {
  return (
    '<section class="welcome-head">' +
    panelTitle(
      "MEET THE FAMILY",
      "Less paperwork.<br><em>More time for the season.</em>",
      "Ava is joining Northstar Youth FC. Alex needs to complete four requirements—without resending the same private information across different people and platforms.",
    ) +
    '</section><div class="welcome-grid"><div class="surface family-card"><div class="family-portraits"><span class="portrait parent">AL<span>Alex</span></span><span class="portrait athlete">AM<span>Ava</span></span></div><h2>The Morgan family</h2><p>Alex Morgan · Parent<br>Ava Morgan · 15 · Soccer</p>' +
    pill("Fictional example family", "cyan") +
    '</div><div class="surface welcome-tasks"><p class="eyebrow">NORTHSTAR YOUTH FC REQUESTS</p><h2>One registration.<br>Four clear requirements.</h2>' +
    pathways
      .map(
        ([k, t], i) =>
          '<div class="task-row">' +
          icon(k) +
          "<span>" +
          t +
          "</span><small>" +
          (state.loaded ? "Ready to review" : "Example information available") +
          "</small></div>",
      )
      .join("") +
    '<div class="actions">' +
    button(
      "populate",
      state.loaded
        ? "Example information populated ✓"
        : "Use the Morgan family example",
      !state.loaded,
    ) +
    (state.loaded ? button("begin", "Review identity & age", true) : "") +
    '</div><p class="micro">No typing. No real documents. No real card information.</p></div></div>'
  );
}
function identity() {
  return parentFrame(
    0,
    "A trusted result.<br><em>Not another copy of an ID.</em>",
    "Review the request, then choose which outcomes Northstar Youth FC may receive.",
    '<div class="section-label">' +
      icon("identity") +
      "<div><h2>Identity & age verification</h2><p>NSID is represented by a fictional verification result.</p></div>" +
      pill(
        state.identity ? "Example verified" : "Ready to review",
        state.identity ? "good" : "cyan",
      ) +
      '</div><div class="facts"><div><span>Purpose</span><strong>Spring season eligibility</strong></div><div><span>Recipient</span><strong>Northstar Youth FC</strong></div><div><span>Permission expires</span><strong>At the end of this fictional season</strong></div></div><div class="choice fixed">' +
      icon("check") +
      '<div><strong>Verification outcome</strong><span>Required for this example registration.</span></div></div><label class="choice"><input id="share-age" type="checkbox" ' +
      (state.age ? "checked" : "") +
      '><div><strong>Share the under-16 age band</strong><span>Share an eligibility band, not Ava’s full birth date.</span></div></label><div class="actions">' +
      button("authorize-identity", "Authorize selected outcomes", true) +
      button("back", "Back") +
      '</div><p class="micro">This presentation does not request or store an identity document.</p>',
    '<h2>What the club receives</h2><div class="outcome-preview">' +
      pill("Verification result", "cyan") +
      '<p id="age-preview">' +
      (state.age ? "Under-16 age band" : "Age band not included") +
      '</p></div><div class="not-shared"><span>NOT INCLUDED</span><p>Identity-document image<br>Full date of birth<br>National ID number</p></div>',
  );
}
function health() {
  return parentFrame(
    1,
    "Healthcare information.<br><em>Shared with care.</em>",
    "Ava’s parent manages the source information. The club requests only what is relevant to participation.",
    '<div class="section-label">' +
      icon("health") +
      '<div><h2>Ava’s healthcare wallet</h2><p>Fictional sports participation information.</p></div></div><div class="wallet-details"><div><span>Participation document</span><strong>Fictional sports physical</strong><small>Valid through 1 December 2027</small></div><div><span>Insurance</span><strong>Fictional Family Health</strong><small>Reference SYN-2048 · not shared in this walkthrough</small></div><div><span>Medical alerts</span><strong>Parent-managed information</strong><small>Not requested for this example handoff</small></div></div><div class="choice fixed">' +
      icon("check") +
      '<div><strong>Participation-document status</strong><span>Allow the club to review the limited fictional participation result.</span></div></div><label class="choice"><input id="share-emergency" type="checkbox" ' +
      (state.emergency ? "checked" : "") +
      '><div><strong>Also share the emergency contact</strong><span>Optional. Alex Morgan · (202) 555-0102</span></div></label><div class="facts compact"><div><span>Recipient</span><strong>Northstar Youth FC</strong></div><div><span>Access duration</span><strong>This fictional season</strong></div></div><div class="actions">' +
      button("authorize-health", "Authorize healthcare sharing", true) +
      button("back", "Back") +
      "</div>",
    '<h2>The minimum useful information.</h2><div class="outcome-preview"><strong>Participation document available</strong><p>Club acceptance remains a separate administrative review.</p><p id="emergency-preview">' +
      (state.emergency
        ? "Emergency contact authorized"
        : "Emergency contact not shared") +
      '</p></div><div class="not-shared"><span>NOT TRANSFERRED</span><p>Original medical document<br>Insurance reference<br>Unrequested medical alerts</p></div><p class="micro">Club acceptance is not clinical clearance. Read-only access cannot prevent copying.</p>',
  );
}
function payment() {
  return parentFrame(
    2,
    "A simpler payment.<br><em>Without sharing card details.</em>",
    "A separate payment authorization keeps payment handling distinct from permission to share identity or healthcare information.",
    '<div class="section-label">' +
      icon("payment") +
      "<div><h2>Spring registration fee</h2><p>Northstar Youth FC · Fictional checkout</p></div>" +
      pill("Simulated", "cyan") +
      '</div><div class="amount"><small>REGISTRATION TOTAL</small><strong>$25<span>.00</span></strong><p>USD · Fictional payment only</p></div><div class="payment-card"><div><b>VISA</b><span>FICTIONAL METHOD</span></div><strong>•••• &nbsp; •••• &nbsp; •••• &nbsp; 4242</strong><small>Alex Morgan · Example provider reference</small></div><div class="actions">' +
      button("pay", "Authorize simulated payment", true) +
      button("back", "Back") +
      '</div><p class="micro">No real checkout, charge or card entry. Fiserv is an intended candidate, not a connected provider.</p>',
    '<h2>Payment result.<br>Not payment credentials.</h2><div class="outcome-preview"><strong>What the club will see</strong><p>Paid · simulated<br>Amount: $25.00<br>Fictional receipt reference</p></div><div class="not-shared"><span>NEVER SHARED WITH THE CLUB</span><p>Full card number<br>Card security code<br>Provider payment credentials</p></div>',
  );
}
function paperwork() {
  return parentFrame(
    3,
    "Club paperwork.<br><em>Clear expectations.</em>",
    "Club forms are deliberately separate from the parent’s identity, healthcare and payment wallet.",
    '<div class="section-label">' +
      icon("paperwork") +
      '<div><h2>Northstar participation agreement</h2><p>Version 1 · Fictional club document</p></div></div><div class="document-preview"><div class="document-header"><span>NS / NORTHSTAR YOUTH FC</span><b>SPRING 2027</b></div><h3>Participation & code of conduct</h3><p>Players and families agree to respectful participation, appropriate sideline conduct and the fictional club’s season policies.</p><p>This demonstration document creates no legal obligations.</p><div class="signature"><span>Example acknowledgment</span><strong>Alex Morgan</strong><small>Simulated signing · not a validated e-signature</small></div></div><label class="choice"><input id="retain-paperwork" type="checkbox" ' +
      (state.retain ? "checked" : "") +
      '><div><strong>I understand the club retains this submission</strong><span>Example policy: 365 days from submission. Wallet revocation does not erase retained paperwork or existing copies.</span></div></label><div id="paperwork-error" role="status" class="inline-error"></div><div class="actions">' +
      button("submit-paperwork", "Acknowledge & submit example", true) +
      button("back", "Back") +
      "</div>",
    '<h2>A club record.<br>A distinct permission.</h2><div class="outcome-preview"><strong>Retained by Northstar Youth FC</strong><p>Submitted responses<br>Document version<br>Simulated acknowledgment<br>Submission timestamp</p></div><div class="not-shared"><span>SEPARATE FROM THE WALLET</span><p>Revocable wallet access and club-retained submissions are different records.</p></div><p class="micro">No live DocuSign integration or legally validated signing is represented.</p>',
  );
}
function statusCards(organization = false) {
  return pathways
    .map(
      ([k, label], i) =>
        '<div class="completion-item">' +
        icon(k) +
        "<div><strong>" +
        label +
        "</strong><span>" +
        [
          state.identity ? "Verified · simulated" : "Awaiting permission",
          state.accepted
            ? "Accepted by club"
            : state.health
              ? "Authorized · club review next"
              : "Not authorized",
          state.paid ? "Paid · simulated" : "Payment outstanding",
          state.accepted
            ? "Approved by club"
            : state.paperwork
              ? "Submitted · club review next"
              : "Not submitted",
        ][i] +
        '</span></div><b class="' +
        (organization && [1, 3].includes(i) && !state.accepted
          ? "pending-review"
          : "") +
        '">' +
        (organization && [1, 3].includes(i) && !state.accepted
          ? "○"
          : checks()[i]
            ? "✓"
            : "○") +
        "</b></div>",
    )
    .join("");
}
function complete() {
  const registered = state.delivery === "acknowledged";
  return (
    '<div class="journey-top"><span class="eyebrow">PARENT REGISTRATION DASHBOARD</span><button class="text-button" id="parent-edit">Review my permissions</button></div><section class="completion-head"><div class="completion-icon">' +
    icon("check") +
    "</div>" +
    panelTitle(
      "THE MORGAN FAMILY",
      registered
        ? "Ava is ready for the season."
        : "Your part is done.<br><em>The club can take it from here.</em>",
      registered
        ? "Northstar Youth FC has accepted the requirements and the simulated destination has acknowledged the authorized handoff."
        : "Four requirements completed by the parent. Identity verification, healthcare acceptance, payment and club approval remain distinct.",
    ) +
    '</section><div class="dashboard-grid"><section class="surface athlete-card"><div class="athlete-avatar">AM<span>15 · SOCCER</span></div><h2>Ava Morgan</h2><p>Northstar Youth FC<br>Spring 2027</p>' +
    pill(
      registered ? "Registration complete" : "Awaiting club review",
      registered ? "good" : "cyan",
    ) +
    '<div class="mini-facts"><span>Parent-managed wallet</span><b>Alex Morgan</b><span>Shared with</span><b>Northstar Youth FC</b></div></section><section class="surface completion-panel"><div class="panel-top"><h2>Registration requirements</h2>' +
    pill("4 of 4 parent steps complete", "good") +
    "</div>" +
    statusCards() +
    '<div class="actions">' +
    button("see-club", "See the organization experience", true) +
    '</div><p class="micro">The next view is another perspective of this same fictional registration, not a sign-in to an operational club account.</p></section></div>'
  );
}
function club() {
  const complete = checks().every(Boolean),
    delivered = state.delivery === "acknowledged",
    approved = state.delivery !== "none";
  return (
    '<div class="organization-head"><div><p class="eyebrow">ORGANIZATION WALKTHROUGH</p><h1>Northstar Youth FC</h1><p class="lead">Registration clarity.<br class="phone-only"> Without a folder full of private documents.</p></div><div class="organization-actions">' +
    pill("Spring 2027") +
    button("family-view", "Return to family view") +
    '</div></div><div class="club-metrics"><div><strong>24</strong><span>Fictional registrations</span></div><div><strong>' +
    (approved ? "22" : "21") +
    "</strong><span>Club-approved</span></div><div><strong>" +
    (approved ? "0" : "1") +
    '</strong><span>Need club action</span></div><div><strong>2</strong><span>Need family action</span></div></div><div class="club-layout"><section class="surface registration-list"><div class="panel-top"><h2>Player registrations</h2>' +
    pill("Fictional roster") +
    '</div><button class="roster-row selected" id="review-ava"><span class="small-avatar">AM</span><span><strong>Ava Morgan</strong><small>Alex Morgan · Parent</small></span>' +
    pill(
      delivered
        ? "Complete"
        : state.delivery !== "none"
          ? "Handoff " + state.delivery
          : state.accepted
            ? "Ready to send"
            : complete
              ? "Ready for review"
              : "In progress",
      delivered ? "good" : "cyan",
    ) +
    '</button><div class="roster-row"><span class="small-avatar grey">LC</span><span><strong>Liam Chen</strong><small>Fictional example registration</small></span>' +
    pill("Complete", "good") +
    '</div><div class="roster-row"><span class="small-avatar grey">ER</span><span><strong>Ella Rivera</strong><small>Fictional example registration</small></span>' +
    pill("Family action", "warm") +
    '</div><div class="roster-note"><h3>Visibility without over-collection.</h3><p>The dashboard shows what is complete, what needs review and who needs to act next.</p><small>Three example rows from a fictional 24-player season.</small></div></section><section class="surface club-detail"><div class="panel-top"><div><p class="eyebrow">SAME FAMILY. AUTHORIZED INFORMATION.</p><h2>Ava Morgan</h2></div>' +
    pill(
      approved
        ? "Club-approved"
        : state.accepted
          ? "Ready to send"
          : "Review required",
      approved ? "good" : "warm",
    ) +
    '</div><div class="club-outcomes">' +
    statusCards(true) +
    '</div><div class="disclosure-box"><span>' +
    icon("lock") +
    '</span><div><h3>What arrived—and what didn’t.</h3><p id="club-identity-result">' +
    identityOutcome().join(" · ") +
    "</p><p>Healthcare: " +
    (state.health
      ? "participation-document status authorized"
      : "not yet authorized") +
    "</p>" +
    (state.emergency && state.health
      ? '<p id="shared-emergency">Emergency contact: Alex Morgan · (202) 555-0102</p>'
      : "<p>Emergency contact: not shared</p>") +
    "<small>No ID image, full birth date, original medical document, insurance reference or card credentials are included.</small></div></div>" +
    (state.delivery === "none"
      ? '<div class="actions">' +
        (state.accepted
          ? button("send", "Approve & Send authorized outcomes", true)
          : button("accept", "Accept the reviewed requirements", true)) +
        '</div><p class="micro">' +
        (complete
          ? "Healthcare acceptance is administrative, not clinical. Signing and payment remain simulated."
          : "Complete the parent walkthrough before club approval.") +
        "</p>"
      : '<div class="delivery-panel" role="status"><div class="delivery-track">' +
        ["queued", "sent", "acknowledged"]
          .map(
            (s, i) =>
              '<span class="' +
              (["queued", "sent", "acknowledged"].indexOf(state.delivery) >= i
                ? "done"
                : "") +
              '">' +
              (i + 1) +
              " " +
              s +
              "</span>",
          )
          .join("") +
        "</div><h3>" +
        (delivered
          ? "Simulated handoff acknowledged."
          : state.delivery === "sent"
            ? "Authorized outcomes sent · simulated"
            : "Authorized outcomes queued · simulated") +
        "</h3><p>Destination: Fictional Club Records<br>No real external delivery or synchronization.</p>" +
        (delivered
          ? button("back-family", "View the completed family dashboard", true)
          : "") +
        "</div>") +
    "</section></div>"
  );
}
function render() {
  const views = {
    overview,
    welcome,
    identity,
    health,
    payment,
    paperwork,
    complete,
    club,
  };
  $("scene").innerHTML = views[state.stage]();
  document.body.dataset.stage = state.stage;
  bind();
  window.scrollTo(0, 0);
  $("scene").focus({ preventScroll: true });
}
function bind() {
  const on = (id, fn) => {
    const node = $(id);
    if (node) node.onclick = fn;
  };
  on("start", () => route("welcome"));
  on("watch-overview", () => $("video-dialog").showModal());
  on("populate", () => {
    state.loaded = true;
    render();
  });
  on("begin", () => route("identity"));
  on("back", () =>
    route(
      {
        identity: "welcome",
        health: "identity",
        payment: "health",
        paperwork: "payment",
      }[state.stage],
    ),
  );
  if ($("share-age"))
    $("share-age").onchange = (e) => {
      state.age = e.target.checked;
      $("age-preview").textContent = state.age
        ? "Under-16 age band"
        : "Age band not included";
    };
  on("authorize-identity", () => {
    state.identity = true;
    route("health");
  });
  if ($("share-emergency"))
    $("share-emergency").onchange = (e) => {
      state.emergency = e.target.checked;
      $("emergency-preview").textContent = state.emergency
        ? "Emergency contact authorized"
        : "Emergency contact not shared";
    };
  on("authorize-health", () => {
    state.health = true;
    route("payment");
  });
  on("pay", () => {
    state.paid = true;
    route("paperwork");
  });
  if ($("retain-paperwork"))
    $("retain-paperwork").onchange = (e) => {
      state.retain = e.target.checked;
    };
  on("submit-paperwork", () => {
    if (!state.retain) {
      $("paperwork-error").textContent =
        "Please acknowledge the club’s retention of this fictional submission before continuing.";
      return;
    }
    state.paperwork = true;
    route("complete");
  });
  on("see-club", () => route("club"));
  on("parent-edit", () => {
    epoch++;
    state.accepted = false;
    state.delivery = "none";
    route("identity");
  });
  on("family-view", () => route("complete"));
  on("review-ava", () => {
    document.querySelector(".club-detail").setAttribute("tabindex", "-1");
    document.querySelector(".club-detail").focus();
    document
      .querySelector(".club-detail")
      .scrollIntoView({ behavior: "smooth", block: "start" });
  });
  on("accept", () => {
    if (!checks().every(Boolean)) return;
    state.accepted = true;
    render();
  });
  if ($("accept")) $("accept").disabled = !checks().every(Boolean);
  on("send", () => {
    if (!state.accepted || !checks().every(Boolean)) return;
    const token = epoch;
    state.delivery = "queued";
    render();
    setTimeout(() => {
      if (token !== epoch) return;
      state.delivery = "sent";
      render();
      setTimeout(() => {
        if (token !== epoch) return;
        state.delivery = "acknowledged";
        render();
      }, 1100);
    }, 1100);
  });
  on("back-family", () => route("complete"));
}
$("overview").onclick = () => route("overview");
$("restart").onclick = () => {
  epoch++;
  state = initial();
  $("scope-dialog").close();
  render();
};
$("scope").onclick = () => {
  $("scope-dialog").showModal();
  document.querySelector(".more").open = false;
};
$("close-scope").onclick = () => $("scope-dialog").close();
render();

// Opening the overview never starts playback automatically.
$("close-video").onclick = () => $("video-dialog").close();
$("video-dialog").addEventListener("close", () => $("overview-video").pause());
$("video-dialog").addEventListener("cancel", () => $("overview-video").pause());

// The homepage video link opens the player; playback still requires Play.
if (location.hash === "#video") $("video-dialog").showModal();
