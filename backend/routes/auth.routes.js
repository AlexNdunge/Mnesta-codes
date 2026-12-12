// Customer / provider accounts for the main website, stored in the
// existing public.users table. Passwords are always bcrypt-hashed.
const express = require("express");
const bcrypt = require("bcryptjs");
const config = require("../config");
const { getDb } = require("../db");
const { requireJwtSecret, setUserSession, clearUserSession, readUser } = require("../middleware/auth");
const { userLoginLimiter, signupLimiter } = require("../middleware/rateLimits");
const { checkSignup, normaliseEmail, normalisePhone, EMAIL_RE } = require("../utils/validate");
const asyncHandler = require("../utils/asyncHandler");

const router = express.Router();

// Only these columns are ever read back — the password hash never leaves the server.
const PUBLIC_USER_FIELDS = "id,username,email,role,service,phone,location";

// Gives "unknown account" the same bcrypt delay as "wrong password", so
// response times don't reveal which emails/phones are registered.
const DUMMY_HASH = "$2a$12$jKH7EsT4Cy36rxNtq8sf1eNKiy8MaYVRLXE54LwhOYKFA1INvB/KS";
const BCRYPT_HASH_RE = /^\$2[aby]\$\d{2}\$.{53}$/;

function publicUser(row) {
  return { id: row.id, username: row.username, email: row.email, role: row.role };
}

// POST /api/auth/signup
router.post(
  "/signup",
  signupLimiter,
  requireJwtSecret,
  asyncHandler(async (req, res) => {
    const supabase = getDb(res);
    if (!supabase) return;

    const { error: problem, value } = checkSignup(req.body);
    if (problem) return res.status(400).json({ error: problem });

    const { data: emailTaken, error: emailError } = await supabase
      .from("users")
      .select("id")
      .eq("email", value.email)
      .limit(1);
    if (emailError) throw emailError;
    if (emailTaken && emailTaken.length) {
      return res.status(409).json({ error: "An account with this email already exists. Try logging in." });
    }

    if (value.phone) {
      const { data: phoneTaken, error: phoneError } = await supabase
        .from("users")
        .select("id")
        .eq("phone", value.phone)
        .limit(1);
      if (phoneError) throw phoneError;
      if (phoneTaken && phoneTaken.length) {
        return res.status(409).json({ error: "This phone number is already registered. Try logging in." });
      }
    }

    const passwordHash = await bcrypt.hash(value.password, config.bcryptRounds);
    const { data: user, error: insertError } = await supabase
      .from("users")
      .insert({
        username: value.username,
        email: value.email,
        phone: value.phone,
        role: value.role,
        service: value.service,
        location: value.location,
        password: passwordHash
      })
      .select(PUBLIC_USER_FIELDS)
      .single();
    if (insertError) throw insertError;

    // Signed in straight away
    setUserSession(res, user);
    return res.status(201).json({ ok: true, message: "Account created.", user: publicUser(user) });
  })
);

// POST /api/auth/login  { identifier: email or phone, password }
router.post(
  "/login",
  userLoginLimiter,
  requireJwtSecret,
  asyncHandler(async (req, res) => {
    const supabase = getDb(res);
    if (!supabase) return;

    const identifier = String((req.body && req.body.identifier) || "").trim();
    const password = String((req.body && req.body.password) || "");
    if (!identifier || !password) {
      return res.status(400).json({ error: "Enter your email or phone and your password." });
    }

    const isEmail = EMAIL_RE.test(identifier);
    const { data: rows, error } = await supabase
      .from("users")
      .select(`${PUBLIC_USER_FIELDS},password`)
      .eq(isEmail ? "email" : "phone", isEmail ? normaliseEmail(identifier) : normalisePhone(identifier))
      .limit(2);
    if (error) throw error;

    if (rows && rows.length > 1) {
      return res.status(409).json({ error: "More than one account uses this phone number. Log in with your email instead." });
    }

    const user = rows && rows[0];
    const storedHash = user && BCRYPT_HASH_RE.test(String(user.password || "")) ? user.password : null;
    const valid = await bcrypt.compare(password, storedHash || DUMMY_HASH);
    if (!user || !storedHash || !valid) {
      return res.status(401).json({ error: "Incorrect email/phone or password." });
    }

    setUserSession(res, user);
    return res.json({ ok: true, message: "Logged in.", user: publicUser(user) });
  })
);

// POST /api/auth/logout
router.post("/logout", (req, res) => {
  clearUserSession(res);
  res.json({ ok: true });
});

// GET /api/auth/me -> { user } or { user: null } (never a 401, so logged-out
// visitors don't see an error in the browser console on every page load)
router.get("/me", (req, res) => {
  res.json({ user: readUser(req) });
});

module.exports = router;
