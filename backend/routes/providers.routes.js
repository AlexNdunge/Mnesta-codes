// Public list of service providers for the "Top providers" section.
const express = require("express");
const { getDb } = require("../db");
const { safeSearch } = require("../utils/validate");
const asyncHandler = require("../utils/asyncHandler");

const router = express.Router();

// Public fields only: no email, no password.
const PROVIDER_FIELDS = "id,username,service,phone,location,about,rating,rating_count,created_at";

// GET /api/providers?service=Plumbing&limit=12
router.get(
  "/",
  asyncHandler(async (req, res) => {
    const supabase = getDb(res);
    if (!supabase) return;

    const limit = Math.min(48, Math.max(1, Number.parseInt(req.query.limit, 10) || 12));
    const term = safeSearch(req.query.service || req.query.search);

    let query = supabase
      .from("users")
      .select(PROVIDER_FIELDS)
      .eq("role", "provider")
      .not("service", "is", null)
      .neq("service", "")
      .order("rating", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false })
      .limit(limit);

    if (term) {
      query = query.or(`service.ilike.%${term}%,username.ilike.%${term}%,location.ilike.%${term}%`);
    }

    const { data, error } = await query;
    if (error) throw error;
    res.json({ ok: true, providers: data || [] });
  })
);

module.exports = router;
