const { createClient } = require("@supabase/supabase-js");
const config = require("./config");

// One Supabase client for the whole server. It uses the service-role key,
// which must only ever live on the server — never in /frontend.
let client =
  config.supabaseUrl && config.supabaseServiceRoleKey
    ? createClient(config.supabaseUrl, config.supabaseServiceRoleKey, {
        auth: { persistSession: false, autoRefreshToken: false }
      })
    : null;

// Returns the client, or answers the request with a clear JSON error and
// returns null when Supabase isn't configured yet.
function getDb(res) {
  if (!client) {
    res.status(503).json({ error: "Supabase is not configured on the server." });
    return null;
  }
  return client;
}

function hasDb() {
  return Boolean(client);
}

// Lets automated tests swap in a stand-in database.
function setDbClient(newClient) {
  client = newClient;
}

module.exports = { getDb, hasDb, setDbClient };
