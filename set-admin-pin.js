require('dotenv').config();
const readline = require('readline');
const bcrypt = require('bcryptjs');
const { createClient } = require('@supabase/supabase-js');

if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
  console.error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in your .env file first.');
  process.exit(1);
}
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
rl.question('Enter a new admin PIN (4–12 digits): ', async pin => {
  rl.close();
  if (!/^\d{4,12}$/.test(pin)) { console.error('PIN must contain 4 to 12 digits.'); process.exit(1); }
  try {
    const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
    const pin_hash = await bcrypt.hash(pin, 12);
    const { error } = await supabase.from('admin_settings').upsert({ id: 1, pin_hash, updated_at: new Date().toISOString() }, { onConflict: 'id' });
    if (error) throw error;
    console.log('Admin PIN hash saved to Supabase successfully.');
  } catch (error) { console.error('Could not save PIN:', error.message); process.exit(1); }
});
