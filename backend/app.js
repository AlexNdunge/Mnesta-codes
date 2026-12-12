const express = require("express");
const path = require("path");
const helmet = require("helmet");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const config = require("./config");
const { apiLimiter } = require("./middleware/rateLimits");

const healthRoutes = require("./routes/health.routes");
const authRoutes = require("./routes/auth.routes");
const providerRoutes = require("./routes/providers.routes");
const adminRoutes = require("./routes/admin.routes");

const missing = ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "JWT_SECRET"].filter((key) => !process.env[key]);
if (missing.length) console.warn(`Missing environment variables: ${missing.join(", ")} (see .env.example)`);
if (config.jwtSecret && config.jwtSecret.length < 32) console.warn("JWT_SECRET should contain at least 32 characters.");

const app = express();
app.disable("x-powered-by");
if (config.trustProxy) app.set("trust proxy", 1);

// ---------------------------------------------------------------------------
// Security headers. All JavaScript is in /js/*.js files and fonts are
// self-hosted, so inline scripts stay blocked. The only outside resource is
// the service photos from images.unsplash.com used on the home page.
// ---------------------------------------------------------------------------
app.use(
  helmet({
    contentSecurityPolicy: {
      useDefaults: true,
      directives: {
        "default-src": ["'self'"],
        "script-src": ["'self'"],
        "style-src": ["'self'"],
        "font-src": ["'self'"],
        "img-src": ["'self'", "data:", "https://images.unsplash.com"],
        "connect-src": ["'self'"],
        "form-action": ["'self'"],
        "upgrade-insecure-requests": config.isProduction ? [] : null
      }
    }
  })
);

// ---------------------------------------------------------------------------
// CORS for /api. Pages served by this server are same-origin and always
// work. Other sites must be listed in CORS_ORIGINS. During development any
// http://localhost:<port> is also allowed, so VS Code Live Server works.
// ---------------------------------------------------------------------------
app.use(
  "/api",
  cors((req, callback) => {
    const origin = req.get("origin");
    if (!origin) return callback(null, { origin: false });
    let url;
    try {
      url = new URL(origin);
    } catch (err) {
      return callback(null, { origin: false });
    }
    const allowed =
      url.host === req.get("host") ||
      config.corsOrigins.includes(url.origin) ||
      (!config.isProduction && ["localhost", "127.0.0.1"].includes(url.hostname));
    if (allowed) return callback(null, { origin: true, credentials: true });
    const err = new Error("CORS not allowed");
    err.status = 403;
    return callback(err);
  })
);

app.use(express.json({ limit: "20kb" }));
app.use(cookieParser());

// ---------------------------------------------------------------------------
// Frontend: plain HTML/CSS/JS in /frontend. Same server as the API, so the
// pages call "/api/..." with relative URLs — nothing to configure.
// ---------------------------------------------------------------------------
app.use(
  express.static(config.frontendDir, {
    extensions: ["html"], // /admin works as well as /admin.html
    dotfiles: "ignore",
    maxAge: config.isProduction ? "1h" : 0
  })
);

// ---------------------------------------------------------------------------
// API
// ---------------------------------------------------------------------------
app.use("/api", apiLimiter);
app.use("/api", healthRoutes); //               GET  /api/health, /api/config
app.use("/api/auth", authRoutes); //            POST /api/auth/signup, /login, /logout  GET /api/auth/me
app.use("/api/providers", providerRoutes); //   GET  /api/providers
app.use("/api/admin", adminRoutes); //          admin dashboard endpoints

app.use("/api", (req, res) => res.status(404).json({ error: "API route not found." }));

// Any other page address shows the home page; missing files (e.g. a typo in
// /css/styels.css) get a plain 404 instead of HTML.
app.use((req, res) => {
  if (req.method === "GET" && !path.extname(req.path)) {
    return res.sendFile(path.join(config.frontendDir, "index.html"));
  }
  return res.status(404).type("text").send("Not found");
});

// Errors always come back as JSON, never as an HTML stack trace.
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err.type === "entity.parse.failed") return res.status(400).json({ error: "Request body must be valid JSON." });
  if (err.type === "entity.too.large") return res.status(413).json({ error: "Request body is too large." });
  if (err.message === "CORS not allowed") {
    return res.status(403).json({ error: "This website is not allowed to call the API (see CORS_ORIGINS)." });
  }
  console.error("Unhandled error:", err.message || err);
  return res.status(500).json({ error: "Something went wrong. Please try again." });
});

module.exports = app;
