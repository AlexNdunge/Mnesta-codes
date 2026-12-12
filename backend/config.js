const path = require("path");
const dotenv = require("dotenv");

// Load .env from the project root (one level above /backend), whichever
// folder `node` is started from.
dotenv.config({ path: path.join(__dirname, "..", ".env") });

const env = process.env;

function originList(value) {
  return String(value || "")
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean)
    .map((v) => {
      try {
        return new URL(v).origin;
      } catch (err) {
        return v;
      }
    });
}

// App download links: full https:// store URLs, or a path to a file this
// server hosts (e.g. /downloads/juakazi.apk). Anything else is ignored.
function appLink(value) {
  const link = String(value || "").trim();
  if (/^https?:\/\/\S+$/i.test(link)) return link;
  if (/^\/[^/\s]\S*$/.test(link)) return link;
  return "";
}

module.exports = {
  isProduction: env.NODE_ENV === "production",
  port: Number(env.PORT) || 3000,
  trustProxy: String(env.TRUST_PROXY || "").trim() === "1",

  supabaseUrl: env.SUPABASE_URL || "",
  supabaseServiceRoleKey: env.SUPABASE_SERVICE_ROLE_KEY || "",
  jwtSecret: env.JWT_SECRET || "",

  // Extra websites allowed to call the API from a browser. Only needed if
  // the frontend is hosted somewhere other than this server.
  corsOrigins: originList(env.CORS_ORIGINS),

  // Optional extra table counts shown on the admin overview
  statsTables: (env.STATS_TABLES || "users,customers,providers,bookings")
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean)
    .slice(0, 8),

  bcryptRounds: Number(env.BCRYPT_ROUNDS) || 12,

  appLinks: {
    android: appLink(env.APP_ANDROID_URL),
    ios: appLink(env.APP_IOS_URL)
  },

  frontendDir: path.join(__dirname, "..", "frontend")
};
