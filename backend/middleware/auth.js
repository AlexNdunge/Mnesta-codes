const jwt = require("jsonwebtoken");
const config = require("../config");

// Two separate sessions, each in an httpOnly cookie that JavaScript in the
// page can't read:
//   juakazi_token          -> a customer or provider who logged in on the site
//   juakazi_admin_session  -> the administrator (PIN login)
const USER_COOKIE = "juakazi_token";
const ADMIN_COOKIE = "juakazi_admin_session";

const USER_MAX_AGE = 7 * 24 * 60 * 60 * 1000; // 7 days
const ADMIN_MAX_AGE = 8 * 60 * 60 * 1000; // 8 hours

function cookieOptions(sameSite, maxAge) {
  const options = { httpOnly: true, secure: config.isProduction, sameSite, path: "/" };
  if (maxAge) options.maxAge = maxAge;
  return options;
}

// Sign-in needs JWT_SECRET. Without it, answer clearly instead of crashing.
function requireJwtSecret(req, res, next) {
  if (!config.jwtSecret) {
    return res.status(503).json({ error: "JWT_SECRET is not set on the server. Add it to .env." });
  }
  return next();
}

function verify(token) {
  if (!token || !config.jwtSecret) return null;
  try {
    return jwt.verify(token, config.jwtSecret);
  } catch (err) {
    return null;
  }
}

// ----------------------------------------------------------- site users
function setUserSession(res, user) {
  const token = jwt.sign(
    { id: user.id, username: user.username, email: user.email, role: user.role },
    config.jwtSecret,
    { expiresIn: "7d" }
  );
  res.cookie(USER_COOKIE, token, cookieOptions("lax", USER_MAX_AGE));
}

function clearUserSession(res) {
  res.clearCookie(USER_COOKIE, cookieOptions("lax"));
}

function readUser(req) {
  const payload = verify(req.cookies && req.cookies[USER_COOKIE]);
  if (!payload || payload.role === "admin") return null;
  return { id: payload.id, username: payload.username, email: payload.email, role: payload.role };
}

function requireUser(req, res, next) {
  const user = readUser(req);
  if (!user) return res.status(401).json({ error: "Please log in." });
  req.user = user;
  return next();
}

// ------------------------------------------------------------- admin
function setAdminSession(res) {
  const token = jwt.sign({ role: "admin" }, config.jwtSecret, { expiresIn: "8h" });
  res.cookie(ADMIN_COOKIE, token, cookieOptions("strict", ADMIN_MAX_AGE));
}

function clearAdminSession(res) {
  res.clearCookie(ADMIN_COOKIE, cookieOptions("strict"));
}

function readAdmin(req) {
  const payload = verify(req.cookies && req.cookies[ADMIN_COOKIE]);
  return payload && payload.role === "admin" ? payload : null;
}

function requireAdmin(req, res, next) {
  const token = req.cookies && req.cookies[ADMIN_COOKIE];
  if (!token) return res.status(401).json({ error: "Please log in." });
  const payload = verify(token);
  if (!payload || payload.role !== "admin") {
    clearAdminSession(res);
    return res.status(401).json({ error: "Your session has expired. Please log in again." });
  }
  req.admin = payload;
  return next();
}

module.exports = {
  requireJwtSecret,
  setUserSession,
  clearUserSession,
  readUser,
  requireUser,
  setAdminSession,
  clearAdminSession,
  readAdmin,
  requireAdmin
};
