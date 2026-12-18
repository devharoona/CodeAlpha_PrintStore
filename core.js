import express from "express";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { DatabaseSync } from "node:sqlite";
import { randomBytes, scrypt, timingSafeEqual, createHash } from "node:crypto";
import { promisify } from "node:util";
import http from "node:http";
import routes from "./routes.js";

export function createApp(origin, filename = "data.sqlite") {
  const db = new DatabaseSync(filename);
  db.exec(`PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,name TEXT UNIQUE COLLATE NOCASE, salt TEXT, hash BLOB);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,user INTEGER REFERENCES users,expires INTEGER);`);
  const run = (sql, ...args) => db.prepare(sql).run(...args);
  const one = (sql, ...args) => db.prepare(sql).get(...args);
  const all = (sql, ...args) => db.prepare(sql).all(...args);
  function transaction(fn) {
    db.exec("BEGIN IMMEDIATE");
    try {
      const value = fn();
      db.exec("COMMIT");
      return value;
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }
  function check(condition, message = "Invalid request", status = 400) {
    if (!condition)
      throw Object.assign(new Error(message), { status, public: true });
  }
  function field(value, max = 100) {
    check(
      typeof value === "string" && value.trim() && value.length <= max,
      "Enter 1 to " + max + " characters",
    );
    return value.trim();
  }
  const app = express(),
    server = http.createServer(app);
  const digest = (value) => createHash("sha256").update(value).digest("hex");
  const cookie = "sid" + new URL(origin).port;
  function session(req) {
    const token = req.headers.cookie
      ?.split("; ")
      .find((x) => x.startsWith(cookie + "="))
      ?.slice(cookie.length + 1);
    return (
      token &&
      one(
        "SELECT id,name,token FROM users JOIN sessions ON users.id=sessions.user WHERE token=? AND expires>?",
        digest(token),
        Date.now(),
      )
    );
  }
  app.use(
    helmet({
      strictTransportSecurity: origin.startsWith("https"),
      contentSecurityPolicy: { directives: { upgradeInsecureRequests: null } },
    }),
    express.static("public"),
  );
  app.use(
    "/api",
    rateLimit({ windowMs: 60000, limit: 300 }),

    (req, res, next) => {
      res.set("Cache-Control", "no-store");
      if (req.method !== "GET")
        check(
          req.headers.origin === origin && req.is("application/json"),
          "Origin or content type rejected",
          403,
        );
      req.user = session(req);
      next();
    },
  );
  const smallBody = express.json({ limit: "16kb" });
  app.use("/api", (req, res, next) => {
    const upload =
      (req.method === "POST" && /^\/products\/?$/i.test(req.path)) ||
      (req.method === "PUT" && /^\/products\/[^/]+\/?$/i.test(req.path));
    if (upload || req.method === "GET") return next();
    smallBody(req, res, (error) => {
      if (error) return next(error);
      if (!req.body)
        return res.status(400).json({ error: "Missing request body" });
      next();
    });
  });
  app.get("/api/me", (req, res) => res.json({ name: req.user?.name || null }));
  const derive = (password, salt) =>
    promisify(scrypt)(password, salt, 64, {
      N: 32768,
      r: 8,
      p: 3,
      maxmem: 64 * 1024 * 1024,
    });
  app.post(
    ["/api/login", "/api/register"],
    rateLimit({ windowMs: 600000, limit: 20 }),
    async (req, res) => {
      const { name, password } = req.body;
      check(
        typeof name === "string" && /^[a-z0-9_]{3,24}$/i.test(name),
        "Use 3–24 letters, numbers or underscores",
      );
      check(
        typeof password === "string" &&
          password.length >= 10 &&
          password.length <= 128,
        "Use 10–128 password characters",
      );
      const user = one("SELECT * FROM users WHERE name=?", name);
      const salt = user?.salt || randomBytes(16).toString("hex");
      const hash = await derive(password, salt);
      let id = user?.id;
      if (req.path.endsWith("/register")) {
        const result = run(
          "INSERT OR IGNORE INTO users(name,salt,hash) VALUES(?,?,?)",
          name,
          salt,
          hash,
        );
        check(result.changes, "Username taken", 409);
        id = result.lastInsertRowid;
      } else
        check(user && timingSafeEqual(hash, user.hash), "Incorrect login", 401);
      check(
        !one("SELECT 1 FROM customers WHERE user=? AND suspended=1", id),
        "Account suspended",
        403,
      );
      const token = randomBytes(32).toString("hex"),
        maxAge = 86400000;
      run(
        "DELETE FROM sessions WHERE expires<=? OR token=?",
        Date.now(),
        req.user?.token || "",
      );
      run(
        "INSERT INTO sessions VALUES(?,?,?)",
        digest(token),
        id,
        Date.now() + maxAge,
      );
      res
        .cookie(cookie, token, {
          httpOnly: true,
          sameSite: "strict",
          secure: origin.startsWith("https:"),
          maxAge,
        })
        .json({ name: user?.name || name });
    },
  );
  function auth(req, res, next) {
    check(req.user, "Sign in first", 401);
    next();
  }
  app.post("/api/logout", auth, (req, res) => {
    run("DELETE FROM sessions WHERE token=?", req.user.token);
    res.clearCookie(cookie).json({});
  });
  routes({
    app,
    server,
    origin,
    session,
    db,
    run,
    one,
    all,
    transaction,
    check,
    field,
    auth,
  });
  app.use((error, req, res, next) => {
    if (!error.status) console.error(error);
    res.status(error.status || 500).json({
      error: error.public
        ? error.message
        : error.status
          ? "Invalid payload"
          : "Server error",
    });
  });
  return { server, db };
}
