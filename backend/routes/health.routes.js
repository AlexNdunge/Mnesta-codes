const express = require("express");
const config = require("../config");
const { getDb, hasDb } = require("../db");
const asyncHandler = require("../utils/asyncHandler");

const router = express.Router();

// GET /api/health — is the API up and can it reach Supabase?
router.get(
  "/health",
  asyncHandler(async (req, res) => {
    if (!hasDb()) return res.status(503).json({ ok: false, database: "not_configured" });
    const supabase = getDb(res);
    const { error } = await supabase.from("users").select("id").limit(1);
    if (error) return res.status(503).json({ ok: false, database: "unavailable" });
    return res.json({ ok: true, database: "connected" });
  })
);

// GET /api/config — public settings the pages need: the app download links
// (empty string = not published yet, so the page shows "Coming soon").
router.get("/config", (req, res) => {
  res.json({ ok: true, app: config.appLinks });
});

module.exports = router;
