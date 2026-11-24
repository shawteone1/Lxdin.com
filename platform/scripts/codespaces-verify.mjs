// Real private HTTPS acceptance probe; credentials/tokens remain in memory only.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
export function appSessionCookie(headers) {
  return headers
    .getSetCookie()
    .find((value) => value.startsWith("__Host-lxdin_session="))
    ?.split(";")[0];
}
export async function verifyPreview({
  origin,
  root,
  token,
  restart,
  fetcher = fetch,
}) {
  if (new URL(origin).protocol !== "https:" || !token)
    throw Error("Private HTTPS and an owner forwarding token are required.");
  const credentials = JSON.parse(
    readFileSync(join(root, "credentials.json"), "utf8"),
  );
  async function request(path, body, client) {
    const r = await fetcher(origin + "/api/v1" + path, {
      method: body === undefined ? "GET" : "POST",
      redirect: "manual",
      headers: {
        "X-Github-Token": token,
        ...(body === undefined
          ? {}
          : {
              Origin: origin,
              "Content-Type": "application/json",
              "X-CSRF-Token": client?.csrf || "",
            }),
        ...(client ? { Cookie: client.cookie } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return {
      status: r.status,
      data: await r.json(),
      cookie: appSessionCookie(r.headers),
    };
  }
  async function login(email) {
    const r = await request("/auth/login", {
      email,
      password: credentials[email].password,
    });
    assert.equal(r.status, 200);
    assert.ok(r.cookie?.startsWith("__Host-lxdin_session="));
    return { cookie: r.cookie, csrf: r.data.csrf };
  }
  const club = await login("club.north@synthetic.test"),
    parent = await login("parent.north@synthetic.test"),
    south = await login("club.south@synthetic.test");
  async function create(scenario = "verified", minutes = 60) {
    const r = await request(
      "/requests",
      {
        parentId: "north-parent",
        purpose: "club_registration",
        scopes: ["verification_status", "age_band", "eligibility"],
        scenario,
        expiresInMinutes: minutes,
      },
      club,
    );
    assert.equal(r.status, 201);
    return r.data.request;
  }
  const r = await create();
  let result = await request("/requests/" + r.id, undefined, parent);
  assert.equal(result.data.request.recipient, "Synthetic North Club");
  assert.equal(result.data.request.purpose, "club_registration");
  assert.deepEqual(result.data.request.requestedScopes, [
    "verification_status",
    "age_band",
    "eligibility",
  ]);
  assert.ok(result.data.request.expiresAt > Date.now());
  assert.equal(
    (await request("/requests/" + r.id, undefined, south)).status,
    404,
  );
  assert.equal(
    (
      await request(
        "/requests/" + r.id + "/consent",
        { decision: "authorize", scopes: ["verification_status"] },
        club,
      )
    ).status,
    403,
  );
  result = await request(
    "/requests/" + r.id + "/consent",
    { decision: "authorize", scopes: ["verification_status", "eligibility"] },
    parent,
  );
  assert.equal(result.data.request.status, "verified");
  assert.deepEqual(
    (await request("/requests/" + r.id, undefined, club)).data.request.outcome,
    { verification_status: "verified", eligibility: "eligible" },
  );
  await restart();
  for (let i = 0; i < 30; i++) {
    try {
      const h = await fetcher(origin + "/health", {
        headers: { "X-Github-Token": token },
        redirect: "manual",
      });
      if (h.ok && (await h.json()).mode === "synthetic-only") break;
    } catch {}
    await pause(1000);
  }
  assert.equal((await request("/auth/me", undefined, club)).status, 200);
  assert.equal((await request("/auth/me", undefined, parent)).status, 200);
  assert.equal(
    (await request("/requests/" + r.id, undefined, club)).data.request.status,
    "verified",
  );
  assert.equal(
    (await request("/requests/" + r.id + "/revoke", {}, parent)).data.request
      .status,
    "revoked",
  );
  assert.equal(
    (await request("/requests/" + r.id, undefined, club)).data.request.outcome,
    null,
  );
  const rejected = await create();
  assert.equal(
    (
      await request(
        "/requests/" + rejected.id + "/consent",
        { decision: "reject", scopes: [] },
        parent,
      )
    ).data.request.status,
    "rejected",
  );
  const expiring = await create("verified", 1);
  await request(
    "/requests/" + expiring.id + "/consent",
    { decision: "authorize", scopes: ["verification_status"] },
    parent,
  );
  const failed = await create("unavailable");
  assert.equal(
    (
      await request(
        "/requests/" + failed.id + "/consent",
        { decision: "authorize", scopes: ["verification_status"] },
        parent,
      )
    ).data.request.status,
    "unavailable",
  );
  let exhausted = false;
  for (let i = 0; i < 20; i++) {
    const v = (await request("/requests/" + failed.id, undefined, club)).data
      .request;
    if (
      v.history.filter((h) => h.reason === "provider_unavailable").length === 3
    ) {
      exhausted = true;
      break;
    }
    await pause(1000);
  }
  assert.ok(exhausted);
  assert.equal(
    (await request("/requests/" + failed.id + "/retry", {}, club)).data.error
      .code,
    "retry_exhausted",
  );
  while (Date.now() <= expiring.expiresAt + 250) await pause(1000);
  const expired = (await request("/requests/" + expiring.id, undefined, club))
    .data.request;
  assert.equal(expired.status, "expired");
  assert.equal(expired.outcome, null);
  for (const path of [
    "/src/store.mjs",
    "/credentials.txt",
    "/audit.key",
    "/data/lxdin.sqlite",
  ]) {
    const response = await fetcher(origin + path, {
      headers: { "X-Github-Token": token },
      redirect: "manual",
    });
    assert.equal(response.status, 404);
  }
  await request("/auth/logout", {}, club);
  await request("/auth/logout", {}, parent);
  await request("/auth/logout", {}, south);
  const report = {
    passed: true,
    origin,
    at: new Date().toISOString(),
    checks: [
      "private HTTPS parent/club login",
      "purpose/recipient/scopes/expiry review",
      "selected scope minimization",
      "tenant and role denial",
      "simulated verification",
      "real server restart and session/record recovery",
      "revocation",
      "rejection",
      "actual expiration",
      "bounded provider retry failure",
      "private source/state files denied",
    ],
    nativeSafari: false,
  };
  writeFileSync(
    join(root, "https-acceptance.json"),
    JSON.stringify(report, null, 2) + "\n",
    { mode: 0o600 },
  );
  return report;
}
