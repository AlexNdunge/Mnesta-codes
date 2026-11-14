# Juakazi website + simple Supabase admin dashboard

## What's included
- Existing static website in `public/` (design preserved)
- `public/admin.html`: PIN-protected dashboard
- `server.js`: website host and backend API
- `public/site-api.js`: shared frontend API client
- `set-admin-pin.js`: securely hashes and stores the admin PIN in Supabase

## Setup
1. Install Node.js 18 or newer.
2. In the project folder, run `npm install`.
3. Copy `.env.example` to `.env` and fill in `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and a long random `JWT_SECRET`.
4. In Supabase SQL Editor, run `supabase-admin-setup.sql`.
5. Run `npm run set-admin-pin` and enter your desired 4–12 digit PIN.
6. Run `npm start` and open `http://localhost:3000`. Admin dashboard: `http://localhost:3000/admin.html`.

## Dashboard analytics and user totals
The dashboard reads user profiles directly from **`public.users`** using the server-side service-role client. It uses the `id`, `username`, `email`, `role`, `service`, `phone`, `location`, `about`, `created_at`, `rating`, and `rating_count` columns. The `password` column is deliberately excluded from every dashboard query and API response. Total users and weekly/monthly/yearly registration charts are based on `public.users.created_at`.

The dashboard includes Overview, Users, Weekly (last 7 days), Monthly (last 30 days), and Yearly (last 12 months) pages. Data is cached on the server for up to 30 seconds; use Refresh to request fresh data.

Additional database table counts can be configured using `STATS_TABLES` in `.env`, as comma-separated names of existing tables. The default is `users,customers,providers,bookings`; remove any names that do not exist in your Supabase project. This setting only controls which counts appear; it does not create or alter tables.

## Deployment
Deploy this project as a Node web service and set the same environment variables in the host dashboard. Set `NODE_ENV=production`. Use the service URL for the website. Do not put the service-role key or JWT secret in frontend JavaScript. The backend serves the website and `/api/*` routes from the same origin, so no separate frontend API URL or CORS setup is needed.

## Security notes
- The service-role key is backend-only.
- The PIN is stored as a bcrypt hash, not plaintext.
- The login endpoint is rate-limited.
- The session is an HTTP-only, SameSite=Strict cookie.
- The admin settings table has RLS enabled and no public policies.


## User table security
The backend uses the Supabase service-role key only on the server. Never place that key in `public/` JavaScript or HTML. The dashboard API has an explicit column allow-list and never selects or returns the `password` field. If the `password` column currently stores plaintext passwords, migrate to Supabase Auth or securely salted password hashes (for example bcrypt) and reset affected credentials; do not expose or reuse plaintext passwords.
