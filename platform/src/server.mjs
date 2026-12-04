import http from "node:http";
import { Portfolio } from "./portfolio.mjs";
import { randomUUID, timingSafeEqual } from "node:crypto";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { Store } from "./store.mjs";
import {
  AppError,
  fail,
  object,
  scopes,
  purposes,
  scenarios,
} from "./errors.mjs";
const staticFiles = new Map([
  ["/", "index.html"],
  ["/app.js", "app.js"],
  ["/app.css", "app.css"],
  ["/assets/logo.webp", "assets/logo.webp"],
  ["/assets/icon.png", "assets/icon.png"],
  ["/assets/dm-sans.ttf", "assets/dm-sans.ttf"],
]);
export function createApplication(options = {}) {
  const secure = options.secure ?? false,
    origin = options.origin;
  if (secure && (!origin || !origin.startsWith("https://")))
    throw Error("Secure cookie mode requires an explicit HTTPS origin.");
  if (origin?.startsWith("https://") && !secure)
    throw Error("HTTPS origins require secure cookies.");
  if (
    origin?.startsWith("http://") &&
    !["127.0.0.1", "localhost", "[::1]"].includes(new URL(origin).hostname)
  )
    throw Error("HTTP origins are allowed only on loopback.");
  if (origin && new URL(origin).origin !== origin)
    throw Error("Origin must be an exact URL origin without a path.");
  const store = new Store({
    path: options.path || resolve("var/lxdin.sqlite"),
    key: options.key,
    clock: options.clock,
    sessionMs: options.sessionMs,
    idleMs: options.idleMs,
    provider: options.provider,
  });
  const portfolio = new Portfolio(store);
  const cookieName = secure ? "__Host-lxdin_session" : "lxdin_session",
    log = options.log || ((row) => console.log(JSON.stringify(row)));
  const cookie = (token, maxAge) =>
    `${cookieName}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure ? "; Secure" : ""}`;
  const tokenOf = (req) => {
    const v = (req.headers.cookie || "")
      .split(";")
      .map((s) => s.trim())
      .find((s) => s.startsWith(cookieName + "="));
    return v?.slice(cookieName.length + 1);
  };
  const readBody = async (req) => {
    if (req.headers["content-type"]?.split(";")[0] !== "application/json")
      fail(415, "json_required", "Use application/json.");
    const limit = req.url === "/api/v1/portfolio" ? 32768 : 8192;
    let size = 0,
      chunks = [];
    for await (const c of req) {
      size += c.length;
      if (size <= limit) chunks.push(c);
    }
    if (size > limit)
      fail(413, "body_too_large", "Request body exceeds 32 KB.");
    let value;
    try {
      value = JSON.parse(Buffer.concat(chunks).toString());
    } catch {
      fail(400, "invalid_json", "Invalid JSON body.");
    }
    return value;
  };
  const server = http.createServer(async (req, res) => {
    const requestId = randomUUID(),
      started = Date.now();
    let route = "unknown";
    const headers = {
      "X-Request-ID": requestId,
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "Cache-Control": "no-store",
      "Content-Security-Policy":
        "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
      "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    };
    const send = (
      status,
      body,
      type = "application/json; charset=utf-8",
      extra = {},
    ) => {
      res.writeHead(status, { ...headers, "Content-Type": type, ...extra });
      res.end(
        req.method === "HEAD"
          ? undefined
          : type.startsWith("application/json")
            ? JSON.stringify(body)
            : body,
      );
    };
    res.on("finish", () =>
      log({
        level: res.statusCode >= 500 ? "error" : "info",
        event: "http",
        requestId,
        method: req.method,
        route,
        status: res.statusCode,
        durationMs: Date.now() - started,
      }),
    );
    try {
      const url = new URL(req.url, "http://local"),
        path = url.pathname;
      route = path.startsWith("/api/v1/requests/")
        ? "/api/v1/requests/:id/action"
        : staticFiles.has(path)
          ? path
          : [
                "/api/v1/auth/login",
                "/api/v1/auth/me",
                "/api/v1/auth/logout",
                "/api/v1/parents",
                "/api/v1/audit",
                "/api/v1/requests",
              ].includes(path)
            ? path
            : "/unknown";
      if (url.search)
        fail(400, "unexpected_query", "Query parameters are not supported.");
      if (path === "/health" && req.method === "GET")
        return send(200, {
          ok: true,
          product: "LXDiN test platform",
          mode: "synthetic-only",
          adapter: "nsid-simulator/v1",
        });
      if (staticFiles.has(path) && ["GET", "HEAD"].includes(req.method)) {
        const name = staticFiles.get(path),
          type = name.endsWith(".html")
            ? "text/html; charset=utf-8"
            : name.endsWith(".js")
              ? "text/javascript; charset=utf-8"
              : name.endsWith(".css")
                ? "text/css; charset=utf-8"
                : name.endsWith(".webp")
                  ? "image/webp"
                  : name.endsWith(".png")
                    ? "image/png"
                    : "font/ttf";
        return send(
          200,
          await readFile(new URL("../public/" + name, import.meta.url)),
          type,
        );
      }
      if (!path.startsWith("/api/v1/"))
        fail(404, "not_found", "Resource not found.");
      if (!["GET", "POST"].includes(req.method))
        fail(405, "method_not_allowed", "Use the documented method.");
      if (req.method === "POST") {
        const expected = origin || `http://127.0.0.1:${server.address().port}`;
        if (req.headers.origin !== expected)
          fail(403, "origin_rejected", "Request origin is not allowed.");
      }
      if (path === "/api/v1/auth/login" && req.method === "POST") {
        const input = object(await readBody(req), ["email", "password"]),
          result = store.login(
            input.email,
            input.password,
            req.socket.remoteAddress || "local",
            tokenOf(req),
          );
        return send(200, { user: result.user, csrf: result.csrf }, undefined, {
          "Set-Cookie": cookie(
            result.token,
            Math.floor(store.sessionMs / 1000),
          ),
        });
      }
      const user = store.session(tokenOf(req));
      if (req.method === "POST") {
        const csrf = req.headers["x-csrf-token"];
        if (
          typeof csrf !== "string" ||
          !/^[a-f0-9]{64}$/.test(csrf) ||
          csrf.length !== user.csrf.length ||
          !timingSafeEqual(Buffer.from(csrf), Buffer.from(user.csrf))
        )
          fail(403, "csrf_rejected", "Invalid request token.");
      }
      if (path === "/api/v1/auth/me" && req.method === "GET")
        return send(200, {
          user: store.publicUser(user),
          csrf: user.csrf,
          configuration: { purposes, scopes, scenarios },
        });
      if (path === "/api/v1/auth/logout" && req.method === "POST") {
        object(await readBody(req), []);
        store.logout(user);
        return send(200, { ok: true }, undefined, {
          "Set-Cookie": cookie("", 0),
        });
      }
      if (path === "/api/v1/portfolio" && req.method === "GET")
        return send(200, portfolio.snapshot(user));
      if (path === "/api/v1/portfolio" && req.method === "POST")
        return send(200, {
          record: portfolio.command(user, await readBody(req)),
        });
      const doc = path.match(
        /^\/api\/v1\/documents\/([a-f0-9-]{36})\/([1-9][0-9]{0,5})(?:\/(clearanceDocument|physicalDocument))?$/,
      );
      if (doc && req.method === "GET")
        return send(
          200,
          portfolio.document(user, doc[1], Number(doc[2]), doc[3]),
          "text/plain; charset=utf-8",
          {
            "Content-Disposition":
              "attachment; filename=fictional-document.txt",
          },
        );
      if (path === "/api/v1/parents" && req.method === "GET")
        return send(200, { parents: store.parents(user) });
      if (path === "/api/v1/audit" && req.method === "GET")
        return send(200, { events: store.auditList(user) });
      if (path === "/api/v1/requests" && req.method === "GET")
        return send(200, { requests: store.list(user) });
      if (path === "/api/v1/requests" && req.method === "POST")
        return send(201, { request: store.create(user, await readBody(req)) });
      const match = path.match(
        /^\/api\/v1\/requests\/([a-f0-9-]{36})(?:\/(consent|revoke|retry|simulator-events))?$/,
      );
      if (match) {
        const [, id, action] = match;
        if (!action && req.method === "GET")
          return send(200, { request: store.detail(user, id) });
        if (action && req.method === "POST") {
          const input = await readBody(req);
          if (action === "consent") {
            const result = store.decide(user, id, input);
            store.processJobs();
            return send(200, { request: store.detail(user, result.id) });
          }
          if (action === "revoke") {
            object(input, []);
            return send(200, { request: store.revoke(user, id) });
          }
          if (action === "retry") {
            object(input, []);
            const result = store.retry(user, id);
            store.processJobs();
            return send(200, result);
          }
          if (action === "simulator-events")
            return send(200, store.simulatorEvent(user, id, input));
        }
      }
      fail(404, "not_found", "Resource not found.");
    } catch (e) {
      const known = e instanceof AppError;
      send(known ? e.status : 500, {
        error: {
          code: known ? e.code : "internal_error",
          message: known
            ? e.message
            : "The test platform could not complete this operation.",
          requestId,
        },
      });
    }
  });
  server.requestTimeout = 15000;
  server.headersTimeout = 10000;
  server.maxHeadersCount = 40;
  let timer;
  if (options.worker !== false) {
    timer = setInterval(() => {
      try {
        store.processJobs();
        portfolio.work();
      } catch {
        log({ level: "error", event: "worker_failed" });
      }
    }, 1000);
    timer.unref();
  }
  return {
    server,
    store,
    portfolio,
    close: async () => {
      if (timer) clearInterval(timer);
      await new Promise((r, j) => server.close((e) => (e ? j(e) : r())));
      store.close();
    },
  };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const secure = process.env.LX_SECURE_COOKIE === "true",
      host = process.env.LX_HOST || "127.0.0.1";
    if (
      host !== "127.0.0.1" &&
      host !== "localhost" &&
      (!secure || !process.env.LX_ORIGIN?.startsWith("https://"))
    )
      throw Error(
        "Non-loopback binding requires secure cookies and an explicit HTTPS origin.",
      );
    const sessionMs = Number(process.env.LX_SESSION_SECONDS || 28800) * 1000,
      idleMs = Number(process.env.LX_IDLE_SECONDS || 1800) * 1000;
    if (
      !Number.isFinite(sessionMs) ||
      sessionMs < 60000 ||
      sessionMs > 28800000 ||
      !Number.isFinite(idleMs) ||
      idleMs < 60000 ||
      idleMs > sessionMs
    )
      throw Error("Invalid session timeout configuration.");
    const app = createApplication({
      path: resolve(process.env.LX_DB || "var/lxdin.sqlite"),
      key: process.env.LX_AUDIT_KEY,
      origin: process.env.LX_ORIGIN,
      secure,
      sessionMs,
      idleMs,
    });
    app.server.listen(Number(process.env.LX_PORT || 4700), host, () =>
      console.log(
        JSON.stringify({
          level: "info",
          event: "listening",
          host,
          port: app.server.address().port,
          mode: "synthetic-only",
        }),
      ),
    );
    for (const signal of ["SIGTERM", "SIGINT"])
      process.once(signal, async () => {
        await app.close();
        process.exit(0);
      });
  } catch {
    console.error(
      JSON.stringify({
        level: "error",
        event: "startup_failed",
        message:
          "Check key, origin, session settings, database and audit integrity. No server started.",
      }),
    );
    process.exitCode = 1;
  }
}
