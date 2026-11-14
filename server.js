require("dotenv").config();
const express = require("express");
const helmet = require("helmet");
const cookieParser = require("cookie-parser");
const rateLimit = require("express-rate-limit");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const { createClient } = require("@supabase/supabase-js");
const path = require("path");

const app = express();
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === "production";
const required = ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "JWT_SECRET"];
const missing = required.filter(key => !process.env[key]);
if (missing.length) console.warn(`Missing environment variables: ${missing.join(", ")}`);
if (process.env.JWT_SECRET && process.env.JWT_SECRET.length < 32) console.warn("JWT_SECRET should contain at least 32 characters.");

const supabase = process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY
  ? createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false }
    }) : null;

app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: "20kb" }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, "public")));

const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 8, standardHeaders: true, legacyHeaders: false,
  message: { error: "Too many login attempts. Try again in 15 minutes." } });
const COOKIE_NAME = "juakazi_admin_session";
const COOKIE_OPTIONS = { httpOnly: true, secure: isProduction, sameSite: "strict", path: "/", maxAge: 8 * 60 * 60 * 1000 };
// Explicit allow-list: the password column is deliberately never selected or returned.
const USER_FIELDS = "id,username,email,role,service,phone,location,about,created_at,rating,rating_count";
const RECENT_FIELDS = "id,username,email,role,service,phone,location,created_at,rating,rating_count";

function requireDatabase(_req, res, next) {
  if (!supabase) return res.status(503).json({ error: "Supabase is not configured on the server." });
  next();
}
function requireAdmin(req, res, next) {
  const token = req.cookies[COOKIE_NAME];
  if (!token) return res.status(401).json({ error: "Please log in." });
  try {
    req.admin = jwt.verify(token, process.env.JWT_SECRET);
    if (req.admin.role !== "admin") throw new Error("Invalid role");
    next();
  } catch (_) {
    res.clearCookie(COOKIE_NAME, COOKIE_OPTIONS);
    return res.status(401).json({ error: "Your session has expired. Please log in again." });
  }
}

app.get("/api/health", async (_req, res) => {
  if (!supabase) return res.status(503).json({ ok: false, database: "not_configured" });
  const { error } = await supabase.from("admin_settings").select("id").eq("id", 1).maybeSingle();
  if (error) return res.status(503).json({ ok: false, database: "unavailable" });
  res.json({ ok: true, database: "connected" });
});

app.post("/api/admin/login", loginLimiter, requireDatabase, async (req, res) => {
  const pin = String(req.body?.pin || "");
  if (!/^\d{4,12}$/.test(pin)) return res.status(400).json({ error: "Enter a PIN containing 4 to 12 digits." });
  try {
    const { data, error } = await supabase.from("admin_settings").select("pin_hash").eq("id", 1).single();
    if (error || !data?.pin_hash) return res.status(503).json({ error: "Admin PIN has not been configured. Run the PIN setup command." });
    if (!(await bcrypt.compare(pin, data.pin_hash))) return res.status(401).json({ error: "Incorrect administrator PIN." });
    const token = jwt.sign({ role: "admin" }, process.env.JWT_SECRET, { expiresIn: "8h" });
    res.cookie(COOKIE_NAME, token, COOKIE_OPTIONS);
    res.json({ ok: true, message: "Logged in successfully." });
  } catch (error) {
    console.error("Admin login error:", error.message);
    res.status(500).json({ error: "Unable to complete login." });
  }
});

app.get("/api/admin/me", requireAdmin, (_req, res) => res.json({ authenticated: true, role: "admin" }));
app.post("/api/admin/logout", (_req, res) => {
  res.clearCookie(COOKIE_NAME, COOKIE_OPTIONS);
  res.json({ ok: true });
});

// Read the actual public.users profile table. Password is excluded by the field allow-list above.
async function getUserAnalytics(range) {
  const now = new Date();
  const dayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const buckets = [];
  if (range === "year") {
    for (let i = 11; i >= 0; i--) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
      buckets.push({ key: `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`, label: d.toLocaleString("en", { month: "short", timeZone: "UTC" }), count: 0 });
    }
  } else {
    const days = range === "week" ? 7 : 30;
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(dayStart.getTime() - i * 86400000);
      buckets.push({ key: d.toISOString().slice(0, 10), label: range === "week" ? d.toLocaleString("en", { weekday: "short", timeZone: "UTC" }) : `${d.getUTCDate()} ${d.toLocaleString("en", { month: "short", timeZone: "UTC" })}`, count: 0 });
    }
  }
  const { count, error: countError } = await supabase.from("users").select("id", { count: "exact", head: true });
  if (countError) throw countError;
  const index = new Map(buckets.map((b, i) => [b.key, i]));
  // Supabase returns up to 1,000 rows per request by default; page through timestamps.
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from("users").select("created_at").order("created_at", { ascending: true }).range(from, from + 999);
    if (error) throw error;
    for (const user of (data || [])) {
      if (!user.created_at) continue;
      const created = new Date(user.created_at);
      if (Number.isNaN(created.getTime())) continue;
      const key = range === "year"
        ? `${created.getUTCFullYear()}-${String(created.getUTCMonth() + 1).padStart(2, "0")}`
        : created.toISOString().slice(0, 10);
      const bucketIndex = index.get(key);
      if (bucketIndex !== undefined) buckets[bucketIndex].count++;
    }
    if (!data || data.length < 1000) break;
  }
  const newUsers = buckets.reduce((sum, bucket) => sum + bucket.count, 0);
  const { data: recentUsers, error: recentError } = await supabase.from("users").select(RECENT_FIELDS).order("created_at", { ascending: false }).limit(10);
  if (recentError) throw recentError;
  return { totalUsers: count || 0, newUsers, series: buckets, recentUsers: recentUsers || [] };
}

app.get("/api/admin/analytics", requireDatabase, requireAdmin, async (req, res) => {
  const range = ["week", "month", "year"].includes(req.query.range) ? req.query.range : "week";
  try {
    const analytics = await getUserAnalytics(range);
    res.json({ ok: true, range, ...analytics, generatedAt: new Date().toISOString(), source: "public.users" });
  } catch (error) {
    console.error("Admin analytics error:", error.message);
    res.status(502).json({ error: "Could not read public.users. Confirm the table exists and the server service-role key is configured correctly." });
  }
});

app.get("/api/admin/users", requireDatabase, requireAdmin, async (req, res) => {
  try {
    const limit = Math.min(500, Math.max(1, Number.parseInt(req.query.limit, 10) || 200));
    const search = String(req.query.search || "").trim().replace(/[,%()]/g, "");
    let query = supabase.from("users").select(USER_FIELDS).order("created_at", { ascending: false }).limit(limit);
    if (search) query = query.or(`username.ilike.%${search}%,email.ilike.%${search}%,phone.ilike.%${search}%,role.ilike.%${search}%,service.ilike.%${search}%`);
    const { data, error, count } = await query;
    if (error) throw error;
    res.json({ ok: true, users: data || [], returned: (data || []).length, total: count ?? null, source: "public.users" });
  } catch (error) {
    console.error("Admin users error:", error.message);
    res.status(502).json({ error: "Could not load user profiles from public.users." });
  }
});

app.get("/api/admin/stats", requireDatabase, requireAdmin, async (_req, res) => {
  const tables = (process.env.STATS_TABLES || "users,customers,providers,bookings").split(",").map(v => v.trim()).filter(Boolean).slice(0, 8);
  const results = await Promise.all(tables.map(async table => {
    if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(table)) return { table, count: null, error: "Invalid table name" };
    const { count, error } = await supabase.from(table).select("*", { count: "exact", head: true });
    return { table, count: error ? null : count, error: error ? "Could not read this table" : null };
  }));
  const userStat = results.find(item => item.table === "users");
  res.json({ ok: true, totalUsers: userStat?.count ?? null, stats: results });
});

// Express 4-compatible fallback for the static website.
app.use((req, res, next) => {
  if (req.path.startsWith("/api/")) return res.status(404).json({ error: "API route not found." });
  res.sendFile(path.join(__dirname, "public", "index.html"), err => err && next(err));
});

app.listen(PORT, () => console.log(`Juakazi site and API running on port ${PORT}`));
