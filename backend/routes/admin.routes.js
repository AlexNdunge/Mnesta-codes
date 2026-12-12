// Admin dashboard API (admin.html). The PIN is stored as a bcrypt hash in
// public.admin_settings (set it with: npm run set-admin-pin).
const express = require("express");
const bcrypt = require("bcryptjs");
const config = require("../config");
const { getDb } = require("../db");
const { requireJwtSecret, setAdminSession, clearAdminSession, requireAdmin, readAdmin } = require("../middleware/auth");
const { adminLoginLimiter } = require("../middleware/rateLimits");
const { safeSearch } = require("../utils/validate");
const asyncHandler = require("../utils/asyncHandler");

const router = express.Router();

// Explicit allow-lists: the password column is never selected or returned.
const USER_FIELDS = "id,username,email,role,service,phone,location,about,created_at,rating,rating_count";
const RECENT_FIELDS = "id,username,email,role,service,phone,location,created_at,rating,rating_count";

// POST /api/admin/login { pin }
router.post(
  "/login",
  adminLoginLimiter,
  requireJwtSecret,
  asyncHandler(async (req, res) => {
    const supabase = getDb(res);
    if (!supabase) return;

    const pin = String((req.body && req.body.pin) || "");
    if (!/^\d{4,12}$/.test(pin)) return res.status(400).json({ error: "Enter a PIN containing 4 to 12 digits." });

    const { data, error } = await supabase.from("admin_settings").select("pin_hash").eq("id", 1).maybeSingle();
    if (error || !data || !data.pin_hash) {
      return res.status(503).json({ error: "Admin PIN has not been configured. Run: npm run set-admin-pin" });
    }
    if (!(await bcrypt.compare(pin, data.pin_hash))) {
      return res.status(401).json({ error: "Incorrect administrator PIN." });
    }

    setAdminSession(res);
    return res.json({ ok: true, message: "Logged in successfully." });
  })
);

// GET /api/admin/me -> { authenticated: true|false }. Answers 200 either way,
// so opening admin.html while signed out doesn't log a 401 error.
router.get("/me", (req, res) => {
  const payload = readAdmin(req);
  res.json(payload ? { authenticated: true, role: "admin" } : { authenticated: false });
});

// POST /api/admin/logout
router.post("/logout", (req, res) => {
  clearAdminSession(res);
  res.json({ ok: true });
});

// Registrations per day (week/month) or per month (year), from users.created_at
async function getUserAnalytics(supabase, range) {
  const now = new Date();
  const dayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const buckets = [];

  if (range === "year") {
    for (let i = 11; i >= 0; i--) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
      buckets.push({
        key: `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`,
        label: d.toLocaleString("en", { month: "short", timeZone: "UTC" }),
        count: 0
      });
    }
  } else {
    const days = range === "week" ? 7 : 30;
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(dayStart.getTime() - i * 86400000);
      buckets.push({
        key: d.toISOString().slice(0, 10),
        label:
          range === "week"
            ? d.toLocaleString("en", { weekday: "short", timeZone: "UTC" })
            : `${d.getUTCDate()} ${d.toLocaleString("en", { month: "short", timeZone: "UTC" })}`,
        count: 0
      });
    }
  }

  const { count, error: countError } = await supabase.from("users").select("id", { count: "exact", head: true });
  if (countError) throw countError;

  const index = new Map(buckets.map((b, i) => [b.key, i]));
  // Supabase returns at most 1,000 rows per request, so page through.
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from("users")
      .select("created_at")
      .order("created_at", { ascending: true })
      .range(from, from + 999);
    if (error) throw error;
    for (const user of data || []) {
      if (!user.created_at) continue;
      const created = new Date(user.created_at);
      if (Number.isNaN(created.getTime())) continue;
      const key =
        range === "year"
          ? `${created.getUTCFullYear()}-${String(created.getUTCMonth() + 1).padStart(2, "0")}`
          : created.toISOString().slice(0, 10);
      const bucketIndex = index.get(key);
      if (bucketIndex !== undefined) buckets[bucketIndex].count++;
    }
    if (!data || data.length < 1000) break;
  }

  const newUsers = buckets.reduce((sum, b) => sum + b.count, 0);
  const { data: recentUsers, error: recentError } = await supabase
    .from("users")
    .select(RECENT_FIELDS)
    .order("created_at", { ascending: false })
    .limit(10);
  if (recentError) throw recentError;

  return { totalUsers: count || 0, newUsers, series: buckets, recentUsers: recentUsers || [] };
}

// GET /api/admin/analytics?range=week|month|year
router.get(
  "/analytics",
  requireAdmin,
  asyncHandler(async (req, res) => {
    const supabase = getDb(res);
    if (!supabase) return;
    const range = ["week", "month", "year"].includes(req.query.range) ? req.query.range : "week";
    try {
      const analytics = await getUserAnalytics(supabase, range);
      res.json({ ok: true, range, ...analytics, generatedAt: new Date().toISOString(), source: "public.users" });
    } catch (error) {
      console.error("Admin analytics error:", error.message);
      res.status(502).json({ error: "Could not read public.users. Check the table exists and the service-role key is correct." });
    }
  })
);

// GET /api/admin/users?search=&limit=
router.get(
  "/users",
  requireAdmin,
  asyncHandler(async (req, res) => {
    const supabase = getDb(res);
    if (!supabase) return;
    const limit = Math.min(500, Math.max(1, Number.parseInt(req.query.limit, 10) || 200));
    const search = safeSearch(req.query.search);

    // count: "exact" so the dashboard knows the true total even when only
    // the first `limit` rows are returned (this was missing before, so the
    // total always came back as null).
    let query = supabase
      .from("users")
      .select(USER_FIELDS, { count: "exact" })
      .order("created_at", { ascending: false })
      .limit(limit);
    if (search) {
      query = query.or(
        `username.ilike.%${search}%,email.ilike.%${search}%,phone.ilike.%${search}%,role.ilike.%${search}%,service.ilike.%${search}%`
      );
    }

    const { data, error, count } = await query;
    if (error) {
      console.error("Admin users error:", error.message);
      return res.status(502).json({ error: "Could not load user profiles from public.users." });
    }
    return res.json({ ok: true, users: data || [], returned: (data || []).length, total: count ?? null, source: "public.users" });
  })
);

// GET /api/admin/stats — counts for the tables listed in STATS_TABLES
router.get(
  "/stats",
  requireAdmin,
  asyncHandler(async (req, res) => {
    const supabase = getDb(res);
    if (!supabase) return;
    const results = await Promise.all(
      config.statsTables.map(async (table) => {
        if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(table)) return { table, count: null, error: "Invalid table name" };
        const { count, error } = await supabase.from(table).select("*", { count: "exact", head: true });
        return { table, count: error ? null : count, error: error ? "Could not read this table" : null };
      })
    );
    const userStat = results.find((item) => item.table === "users");
    res.json({ ok: true, totalUsers: userStat ? userStat.count : null, stats: results });
  })
);

module.exports = router;
