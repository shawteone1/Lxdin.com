// Codespaces operations only. No application routes, workflows or authorization changes.
import {
  readFileSync,
  writeFileSync,
  mkdirSync,
  existsSync,
  chmodSync,
  renameSync,
  unlinkSync,
  lstatSync,
  openSync,
  closeSync,
} from "node:fs";
import { resolve, join, dirname, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes, scryptSync } from "node:crypto";
import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";
import { Store } from "../src/store.mjs";
import { createApplication } from "../src/server.mjs";
const run = promisify(execFile),
  file = fileURLToPath(import.meta.url),
  platform = resolve(dirname(file), ".."),
  repository = resolve(platform, "..");
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
export function context(env = process.env) {
  if (
    env.CODESPACES !== "true" ||
    !/^[a-z0-9-]{1,100}$/.test(env.CODESPACE_NAME || "") ||
    !/^[a-z0-9.-]+$/.test(env.GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN || "")
  )
    throw Error("Run this script inside the repository Codespace.");
  const root = resolve("/workspaces/.lxdin-private", env.CODESPACE_NAME);
  return {
    name: env.CODESPACE_NAME,
    domain: env.GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN,
    root,
    port: 4700,
  };
}
function privateDirectory(path) {
  mkdirSync(path, { recursive: true, mode: 0o700 });
  if (lstatSync(path).isSymbolicLink())
    throw Error("Private storage must not be a symlink.");
  chmodSync(path, 0o700);
}
function save(path, value) {
  if (existsSync(path) && lstatSync(path).isSymbolicLink())
    throw Error("Private file must not be a symlink.");
  const tmp = path + "." + randomBytes(6).toString("hex") + ".tmp";
  writeFileSync(
    tmp,
    typeof value === "string" ? value : JSON.stringify(value, null, 2) + "\n",
    { mode: 0o600 },
  );
  renameSync(tmp, path);
  chmodSync(path, 0o600);
}
const json = (path) => JSON.parse(readFileSync(path, "utf8"));
export function initializeState(root) {
  root = resolve(root);
  const rel = relative(repository, root);
  if (!rel.startsWith(".." + sep) && rel !== "..")
    throw Error("Private state must be outside the Git repository.");
  privateDirectory(root);
  privateDirectory(join(root, "data"));
  const keyFile = join(root, "audit.key"),
    database = join(root, "data", "lxdin.sqlite"),
    credentialsFile = join(root, "credentials.json"),
    initializing = join(root, "initializing");
  if (
    !existsSync(database) &&
    !existsSync(keyFile) &&
    !existsSync(initializing)
  )
    save(initializing, "Initializing fresh synthetic state.");
  if (existsSync(keyFile) && !existsSync(database) && !existsSync(initializing))
    throw Error(
      "Database is missing from an initialized state directory. Restore it; refusing to reseed.",
    );
  for (const path of [keyFile, database, credentialsFile])
    if (existsSync(path) && lstatSync(path).isSymbolicLink())
      throw Error("Private state files must not be symlinks.");
  if (!existsSync(keyFile)) {
    if (existsSync(database))
      throw Error(
        "Database exists without its audit key. Restore the matching key; never reseed.",
      );
    save(keyFile, randomBytes(32).toString("hex"));
  }
  const key = readFileSync(keyFile, "utf8").trim(),
    store = new Store({ path: database, key });
  try {
    const provisioned = store.one(
      "SELECT seq FROM audit WHERE action='codespaces.credentials_provisioned' LIMIT 1",
    );
    if (!provisioned) {
      if (!existsSync(initializing))
        throw Error(
          "Unknown existing database. Refusing to reset credentials.",
        );
      let credentials;
      if (existsSync(credentialsFile)) credentials = json(credentialsFile);
      else {
        credentials = {};
        for (const tenant of ["north", "south"])
          for (const role of ["club", "parent"])
            credentials[`${role}.${tenant}@synthetic.test`] = {
              role,
              password: randomBytes(32).toString("base64url"),
            };
        save(credentialsFile, credentials);
      }
      store.seed(randomBytes(32).toString("base64url"));
      store.tx(() => {
        for (const [email, v] of Object.entries(credentials)) {
          const salt = randomBytes(16).toString("hex");
          if (!store.one("SELECT id FROM users WHERE email=?", email))
            throw Error("Synthetic account mismatch.");
          store.run(
            "UPDATE users SET password_hash=? WHERE email=?",
            `scrypt$${salt}$${scryptSync(v.password, salt, 64).toString("hex")}`,
            email,
          );
        }
        store.audit(null, null, "codespaces.credentials_provisioned", null, {
          accounts: 4,
        });
      });
    }
    if (!existsSync(credentialsFile))
      throw Error(
        "Recover the private credentials file; existing passwords will not be reset.",
      );
    const credentials = json(credentialsFile),
      text =
        "PRIVATE LXDiN SYNTHETIC REVIEW ACCOUNTS\nDo not commit, share or screenshot this file.\n\n" +
        Object.entries(credentials)
          .map(([email, v]) => email + "\n" + v.password + "\n")
          .join("\n");
    save(join(root, "credentials.txt"), text);
    store.verifyAudit();
    if (existsSync(initializing)) unlinkSync(initializing);
  } finally {
    store.close();
  }
  for (const path of [
    keyFile,
    database,
    credentialsFile,
    join(root, "credentials.txt"),
  ])
    chmodSync(path, 0o600);
  return { root, database, keyFile, credentialsFile };
}
export async function privatePort(c, execute = run, { set = true } = {}) {
  if (set)
    await execute(
      "gh",
      [
        "codespace",
        "ports",
        "visibility",
        "4700:private",
        "--codespace",
        c.name,
      ],
      { timeout: 20000 },
    );
  const { stdout } = await execute(
    "gh",
    [
      "codespace",
      "ports",
      "--codespace",
      c.name,
      "--json",
      "sourcePort,visibility,browseUrl",
    ],
    { timeout: 20000 },
  );
  const row = JSON.parse(stdout).find((p) => Number(p.sourcePort) === 4700);
  if (!row || row.visibility !== "private")
    throw Error(
      "GitHub has not confirmed port 4700 is Private. Application remains stopped.",
    );
  const url = new URL(row.browseUrl);
  if (
    url.protocol !== "https:" ||
    url.hostname !== `${c.name}-4700.${c.domain}` ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  )
    throw Error(
      "GitHub did not return the expected Codespaces HTTPS port origin.",
    );
  return { origin: url.origin, visibility: "private" };
}
function pidState(c) {
  try {
    const pid = Number(readFileSync(join(c.root, "service.pid"), "utf8"));
    const stat = readFileSync(`/proc/${pid}/stat`, "utf8");
    if (stat.slice(stat.lastIndexOf(")") + 2).startsWith("Z")) return null;
    const args = readFileSync(`/proc/${pid}/cmdline`, "utf8");
    return args.includes(file) && args.includes("serve") ? pid : null;
  } catch {
    return null;
  }
}
async function stop(c) {
  const pid = pidState(c);
  if (pid) {
    process.kill(pid, "SIGTERM");
    for (let i = 0; i < 100 && pidState(c); i++) await pause(100);
    if (pidState(c)) throw Error("Graceful stop timed out.");
  }
  for (const name of ["service.pid", "ready.json"])
    if (existsSync(join(c.root, name))) unlinkSync(join(c.root, name));
}
async function locked(c, fn) {
  privateDirectory(c.root);
  const lock = join(c.root, "startup.lock");
  let held = false;
  for (let i = 0; i < 1800; i++) {
    try {
      const fd = openSync(lock, "wx", 0o600);
      writeFileSync(fd, String(process.pid));
      closeSync(fd);
      held = true;
      break;
    } catch (e) {
      if (e.code !== "EEXIST") throw e;
      try {
        process.kill(Number(readFileSync(lock, "utf8")), 0);
      } catch {
        try {
          unlinkSync(lock);
        } catch {}
      }
      await pause(100);
    }
  }
  if (!held) throw Error("Another startup is still running.");
  try {
    return await fn();
  } finally {
    try {
      unlinkSync(lock);
    } catch {}
  }
}
async function sourceSHA() {
  return (
    await run("git", ["rev-parse", "HEAD"], { cwd: repository })
  ).stdout.trim();
}
async function coreStart(c) {
  let port;
  for (let i = 0; i < 15; i++) {
    try {
      port = await privatePort(c);
      break;
    } catch {
      if (i === 14)
        throw Error(
          "Cannot enforce/verify Private port 4700 with GitHub. Service not started. Check Codespaces authorization, then rerun start.",
        );
      await pause(2000);
    }
  }
  const sha = await sourceSHA(),
    readyPath = join(c.root, "ready.json");
  if (pidState(c) && existsSync(readyPath)) {
    const r = json(readyPath);
    if (r.sha === sha && r.origin === port.origin)
      return {
        root: c.root,
        database: join(c.root, "data", "lxdin.sqlite"),
        keyFile: join(c.root, "audit.key"),
        credentialsFile: join(c.root, "credentials.json"),
        ...port,
        sha,
      };
  }
  if (pidState(c)) await stop(c);
  // Audit verification/checkpointing is offline; do not race a running app's writes.
  const paths = initializeState(c.root);
  save(join(c.root, "service.json"), { ...port, sha });
  const log = openSync(join(c.root, "application.log"), "a", 0o600),
    child = spawn(process.execPath, [file, "serve"], {
      cwd: repository,
      env: process.env,
      detached: true,
      stdio: ["ignore", log, log],
    });
  child.unref();
  closeSync(log);
  save(join(c.root, "service.pid"), String(child.pid));
  for (let i = 0; i < 150; i++) {
    if (!pidState(c))
      throw Error(
        "Application did not start; inspect its private operational log.",
      );
    if (existsSync(readyPath) && json(readyPath).pid === child.pid)
      return { ...paths, ...port, sha };
    await pause(200);
  }
  await stop(c);
  throw Error("Application startup timed out.");
}
export async function httpsCheck(origin, token, fetcher = fetch) {
  if (!token)
    throw Error(
      "Codespaces owner token unavailable for private HTTPS verification.",
    );
  const authed = await fetcher(origin + "/health", {
    headers: { "X-Github-Token": token },
    redirect: "manual",
  });
  if (!authed.ok || (await authed.json()).mode !== "synthetic-only")
    throw Error("The authenticated HTTPS preview did not reach LXDiN.");
  const anonymous = await fetcher(origin + "/health", { redirect: "manual" });
  if (
    anonymous.ok &&
    anonymous.headers.get("content-type")?.includes("application/json")
  )
    throw Error(
      "Anonymous HTTPS access reached application health. Refusing a public preview.",
    );
  if (![200, 301, 302, 303, 307, 308, 401, 403, 404].includes(anonymous.status))
    throw Error("Cannot confirm private GitHub access gate.");
  return { authenticatedHTTPS: true, anonymousApplicationAccess: false };
}
async function reachable(state) {
  let failure;
  for (let i = 0; i < 15; i++) {
    try {
      return await httpsCheck(
        state.origin,
        process.env.GITHUB_TOKEN || process.env.GH_TOKEN,
      );
    } catch (e) {
      failure = e;
      await pause(2000);
    }
  }
  throw failure;
}
async function openCredentials(c) {
  await run("code", ["--reuse-window", join(c.root, "credentials.txt")], {
    timeout: 15000,
  });
  console.log(
    "Private synthetic credentials opened in the authenticated Codespaces editor. Do not screenshot or commit them.",
  );
}
async function serve(c) {
  const paths = initializeState(c.root),
    port = await privatePort(c, run, { set: false }),
    config = json(join(c.root, "service.json"));
  if (port.origin !== config.origin)
    throw Error("Preview origin changed. Run start again.");
  process.env.LX_ORIGIN = port.origin;
  process.env.LX_SECURE_COOKIE = "true";
  process.env.LX_HOST = "0.0.0.0";
  process.env.LX_PORT = "4700";
  process.env.LX_DB = paths.database;
  const app = createApplication({
    path: process.env.LX_DB,
    key: readFileSync(paths.keyFile, "utf8").trim(),
    origin: process.env.LX_ORIGIN,
    secure: process.env.LX_SECURE_COOKIE === "true",
  });
  await new Promise((r, j) => {
    app.server.once("error", j);
    app.server.listen(Number(process.env.LX_PORT), process.env.LX_HOST, r);
  });
  save(join(c.root, "ready.json"), {
    pid: process.pid,
    origin: port.origin,
    sha: config.sha,
  });
  let checking = false,
    closing = false;
  const close = async () => {
    if (closing) return;
    closing = true;
    clearInterval(timer);
    await app.close();
    if (existsSync(join(c.root, "ready.json")))
      unlinkSync(join(c.root, "ready.json"));
    process.exit(0);
  };
  const timer = setInterval(async () => {
    if (checking) return;
    checking = true;
    try {
      await privatePort(c, run, { set: false });
    } catch {
      console.error("Private port verification lost. Stopping LXDiN safely.");
      await close();
    } finally {
      checking = false;
    }
  }, 30000);
  timer.unref();
  for (const signal of ["SIGTERM", "SIGINT"]) process.once(signal, close);
}
async function main() {
  if (Number(process.versions.node.split(".")[0]) !== 24)
    throw Error("Node.js 24 is required. Rebuild the Codespace configuration.");
  const c = context(),
    command = process.argv[2] || "start";
  if (command === "serve") {
    await serve(c);
    return;
  }
  if (command === "credentials") {
    if (!pidState(c)) initializeState(c.root);
    await openCredentials(c);
    return;
  }
  if (command === "stop") {
    await locked(c, () => stop(c));
    console.log("LXDiN stopped; private database/key/credentials retained.");
    return;
  }
  if (command === "verify") {
    const state = await locked(c, () => coreStart(c));
    await reachable(state);
    const { verifyPreview } = await import("./codespaces-verify.mjs");
    await verifyPreview({
      origin: state.origin,
      root: c.root,
      token: process.env.GITHUB_TOKEN || process.env.GH_TOKEN,
      restart: () =>
        locked(c, async () => {
          await stop(c);
          return coreStart(c);
        }),
    });
    console.log("Private HTTPS workflow and restart verification passed.");
    return;
  }
  if (!["start", "review", "restart"].includes(command))
    throw Error("Use start, review, restart, stop, credentials or verify.");
  const state = await locked(c, async () => {
    if (command === "restart") await stop(c);
    const value = await coreStart(c);
    try {
      await reachable(value);
    } catch (e) {
      await stop(c);
      throw e;
    }
    if (command === "review") {
      const reportPath = join(c.root, "verified-source.json");
      const previous = existsSync(reportPath) ? json(reportPath) : null;
      if (previous?.sha !== value.sha || previous?.origin !== value.origin) {
        console.log(
          "Checking the private synthetic workflow and restart recovery (about one minute). No secrets are printed.",
        );
        const { verifyPreview } = await import("./codespaces-verify.mjs");
        await verifyPreview({
          origin: value.origin,
          root: c.root,
          token: process.env.GITHUB_TOKEN || process.env.GH_TOKEN,
          restart: async () => {
            await stop(c);
            return coreStart(c);
          },
        });
        save(reportPath, {
          sha: value.sha,
          origin: value.origin,
          passed: true,
        });
      }
    }
    return value;
  });
  console.log("Verified private LXDiN HTTPS preview: " + state.origin);
  console.log(
    "Synthetic data and NSID simulator only. Source commit: " + state.sha,
  );
  if (command === "review") await openCredentials(c);
}
if (process.argv[1] === file) {
  main().catch(() => {
    console.error(
      "LXDiN Codespaces setup could not complete. No unverified/public preview is reported. Check Private port 4700, GitHub authorization and the private state/log; rerun: node platform/scripts/codespaces.mjs start",
    );
    process.exitCode = 1;
  });
}
