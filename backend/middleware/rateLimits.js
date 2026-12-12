const rateLimit = require("express-rate-limit");

function limiter(minutes, limit, error) {
  return rateLimit({
    windowMs: minutes * 60 * 1000,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error }
  });
}

module.exports = {
  apiLimiter: limiter(15, 300, "Too many requests. Please slow down and try again shortly."),
  userLoginLimiter: limiter(15, 20, "Too many login attempts. Try again in 15 minutes."),
  signupLimiter: limiter(60, 10, "Too many accounts created from this network. Try again later."),
  adminLoginLimiter: limiter(15, 8, "Too many login attempts. Try again in 15 minutes.")
};
