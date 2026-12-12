// npm run set-admin-pin
// Hashes a new admin PIN with bcrypt and saves only the hash to Supabase
// (public.admin_settings). The PIN itself is never stored.
const readline = require("readline");
const bcrypt = require("bcryptjs");
const { createClient } = require("@supabase/supabase-js");
const config = require("../config");

if (!config.supabaseUrl || !config.supabaseServiceRoleKey) {
  console.error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in your .env file first.");
  process.exit(1);
}

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
rl.question("Enter a new admin PIN (4-12 digits): ", async (pin) => {
  rl.close();
  if (!/^\d{4,12}$/.test(pin)) {
    console.error("PIN must contain 4 to 12 digits.");
    process.exit(1);
  }
  try {
    const supabase = createClient(config.supabaseUrl, config.supabaseServiceRoleKey, { auth: { persistSession: false } });
    const pin_hash = await bcrypt.hash(pin, 12);
    const { error } = await supabase
      .from("admin_settings")
      .upsert({ id: 1, pin_hash, updated_at: new Date().toISOString() }, { onConflict: "id" });
    if (error) throw error;
    console.log("Admin PIN hash saved to Supabase successfully.");
  } catch (error) {
    console.error("Could not save PIN:", error.message);
    process.exit(1);
  }
});
