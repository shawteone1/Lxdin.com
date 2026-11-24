import test from "node:test";
import assert from "node:assert/strict";
import {
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
  unlinkSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  context,
  initializeState,
  privatePort,
  httpsCheck,
} from "../scripts/codespaces.mjs";
import { Store } from "../src/store.mjs";
const env = {
  CODESPACES: "true",
  CODESPACE_NAME: "synthetic-test-space",
  GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN: "app.github.dev",
};
test("Codespaces context requires actual runtime identity and keeps state outside the checkout", () => {
  assert.throws(() => context({}));
  const c = context(env);
  assert.equal(c.root, "/workspaces/.lxdin-private/synthetic-test-space");
  assert.throws(() => context({ ...env, CODESPACE_NAME: "../../escape" }));
  assert.throws(() => initializeState(process.cwd()));
});
test("initialization is private and idempotent; accounts, sessions, audit key and database survive repeat startup", (t) => {
  const root = mkdtempSync(join(tmpdir(), "lxdin-codespaces-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const first = initializeState(root),
    key = readFileSync(first.keyFile, "utf8"),
    credentials = JSON.parse(readFileSync(first.credentialsFile));
  assert.equal(Object.keys(credentials).length, 4);
  assert.equal(
    new Set(Object.values(credentials).map((v) => v.password)).size,
    4,
  );
  let store = new Store({ path: first.database, key });
  const email = "club.north@synthetic.test",
    auth = store.login(email, credentials[email].password, "synthetic-test"),
    before = store.one(
      "SELECT password_hash FROM users WHERE email=?",
      email,
    ).password_hash;
  store.close();
  initializeState(root);
  assert.ok(readFileSync(first.keyFile, "utf8") === key);
  assert.ok(
    JSON.stringify(JSON.parse(readFileSync(first.credentialsFile))) ===
      JSON.stringify(credentials),
  );
  store = new Store({ path: first.database, key });
  assert.ok(
    store.one("SELECT password_hash FROM users WHERE email=?", email)
      .password_hash === before,
  );
  assert.equal(store.session(auth.token).id, "north-club");
  assert.equal(store.verifyAudit().ok, true);
  store.close();
  for (const p of [
    first.keyFile,
    first.credentialsFile,
    first.database,
    join(root, "credentials.txt"),
  ])
    assert.equal(statSync(p).mode & 0o777, 0o600);
  assert.equal(statSync(root).mode & 0o777, 0o700);
});
test("lost key or credentials never silently regenerates or resets an existing database", (t) => {
  const root = mkdtempSync(join(tmpdir(), "lxdin-codespaces-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const state = initializeState(root),
    key = readFileSync(state.keyFile);
  unlinkSync(state.keyFile);
  assert.throws(() => initializeState(root), /matching key/);
  writeFileSync(state.keyFile, key, { mode: 0o600 });
  unlinkSync(state.credentialsFile);
  assert.throws(() => initializeState(root), /credentials/);
});
test("private port enforcement uses the GitHub-returned HTTPS browse URL and rejects public/org/mismatched origins", async () => {
  const c = context(env),
    calls = [];
  const execute = async (bin, args) => {
    calls.push([bin, ...args]);
    return {
      stdout: JSON.stringify([
        {
          sourcePort: 4700,
          visibility: "private",
          browseUrl: "https://synthetic-test-space-4700.app.github.dev",
        },
      ]),
    };
  };
  const result = await privatePort(c, execute);
  assert.equal(
    result.origin,
    "https://synthetic-test-space-4700.app.github.dev",
  );
  assert.ok(calls[0].includes("4700:private"));
  for (const row of [
    { visibility: "public" },
    { visibility: "org" },
    { visibility: "private", browseUrl: "https://evil.test" },
    {
      visibility: "private",
      browseUrl: "http://synthetic-test-space-4700.app.github.dev",
    },
  ]) {
    const mock = async () => ({
      stdout: JSON.stringify([
        { sourcePort: 4700, browseUrl: result.origin, ...row },
      ]),
    });
    await assert.rejects(() => privatePort(c, mock, { set: false }));
  }
});
test("HTTPS probe authenticates with the forwarding token but refuses anonymous application access", async () => {
  const origin = "https://synthetic-test-space-4700.app.github.dev";
  let requests = [];
  const guarded = async (url, opts) => {
    requests.push(opts);
    return opts.headers
      ? new Response(JSON.stringify({ mode: "synthetic-only" }), {
          headers: { "Content-Type": "application/json" },
        })
      : new Response("", {
          status: 302,
          headers: { Location: "https://github.com/login" },
        });
  };
  assert.equal(
    (await httpsCheck(origin, "synthetic-forwarding-token", guarded))
      .authenticatedHTTPS,
    true,
  );
  assert.equal(
    requests[0].headers["X-Github-Token"],
    "synthetic-forwarding-token",
  );
  assert.equal(requests[1].headers, undefined);
  await assert.rejects(
    () =>
      httpsCheck(
        origin,
        "synthetic-token",
        async () =>
          new Response(JSON.stringify({ mode: "synthetic-only" }), {
            headers: { "Content-Type": "application/json" },
          }),
      ),
    /public preview/,
  );
});
test("devcontainer selects Node 24, forwards only the review port and does not add public visibility or credential endpoints", () => {
  const cfg = JSON.parse(
    readFileSync(
      new URL("../../.devcontainer/devcontainer.json", import.meta.url),
    ),
  );
  assert.match(cfg.image, /:24-bookworm$/);
  assert.deepEqual(cfg.forwardPorts, [4700]);
  assert.equal(cfg.portsAttributes["4700"].protocol, "http");
  assert.match(cfg.postStartCommand, /codespaces.mjs start/);
  assert.match(cfg.postAttachCommand, /codespaces.mjs review/);
  assert.doesNotMatch(JSON.stringify(cfg), /4700:public|4700:org/);
});
test("a missing database in an initialized review is not silently replaced with an empty store", (t) => {
  const root = mkdtempSync(join(tmpdir(), "lxdin-codespaces-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const state = initializeState(root);
  unlinkSync(state.database);
  assert.throws(() => initializeState(root), /refusing to reseed/);
});

test("HTTPS verification selects the application cookie rather than a GitHub forwarding cookie", async () => {
  const { appSessionCookie } = await import("../scripts/codespaces-verify.mjs");
  const headers = new Headers();
  headers.append("Set-Cookie", "github-preview=synthetic; Secure; HttpOnly");
  headers.append(
    "Set-Cookie",
    "__Host-lxdin_session=synthetic-test-cookie; Path=/; Secure; HttpOnly",
  );
  assert.equal(
    appSessionCookie(headers),
    "__Host-lxdin_session=synthetic-test-cookie",
  );
});
