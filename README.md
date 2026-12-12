# Juakazi website

The Juakazi marketing site, customer/provider accounts, a live provider directory and a PIN-protected admin dashboard.

- **Frontend:** plain **HTML, CSS and JavaScript** (no framework, no build step) in `frontend/`
- **Backend:** **Node.js + Express** in `backend/`, with **Supabase** (PostgreSQL) as the database
- **One server runs both:** `npm start` serves the pages and the `/api` from the same address, so the frontend can always reach the backend.

---

## Project structure

```
SITE/
├── frontend/                 ← everything the browser loads
│   ├── index.html            ← main website
│   ├── admin.html            ← admin dashboard (PIN login)
│   ├── css/
│   │   ├── styles.css        ← main website styles
│   │   ├── admin.css         ← dashboard styles
│   │   └── fonts.css         ← self-hosted fonts (no Google Fonts request)
│   ├── js/
│   │   ├── api.js            ← the ONE place the frontend talks to the backend
│   │   ├── main.js           ← home page: slider, menu, login/sign-up, providers
│   │   └── admin.js          ← dashboard
│   ├── images/  fonts/
│   ├── downloads/            ← optional: put an Android APK here
│
├── backend/
│   ├── server.js             ← starts the server (npm start)
│   ├── app.js                ← Express: security headers, CORS, serves /frontend, mounts routes
│   ├── config.js             ← reads .env
│   ├── db.js                 ← Supabase client (service-role key, server only)
│   ├── routes/
│   │   ├── auth.routes.js       ← sign up / log in / log out for customers & providers
│   │   ├── providers.routes.js  ← public provider list
│   │   ├── admin.routes.js      ← dashboard login, analytics, users, table counts
│   │   └── health.routes.js
│   ├── middleware/           ← sessions (httpOnly cookies), rate limits
│   ├── utils/                ← input validation, async error handling
│   ├── scripts/set-admin-pin.js
│   └── sql/schema.sql        ← database tables (run once in Supabase)
│
├── .env.example
└── package.json
```

---

## Run it locally

You need **Node.js 18 or newer**.

```bash
npm install
cp .env.example .env          # or keep your existing .env in this folder
npm start
```

- Website: **http://localhost:3000**
- Admin dashboard: **http://localhost:3000/admin.html**
- API check: http://localhost:3000/api/health should show `{"ok":true,"database":"connected"}`

### First-time setup

1. In Supabase, open **SQL Editor → New query**, paste `backend/sql/schema.sql`, and click **Run**. It is safe on an existing project: your `users` table and its data are kept, and only missing pieces are added.
2. Set the admin PIN: `npm run set-admin-pin`. It stores only a bcrypt hash of the PIN in Supabase.
3. Fill in `.env`: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and a long random `JWT_SECRET`.

### "Get the app" download buttons

The home page has a **Get the app** link in the menu and footer, which leads to a download section with **Android** and **iPhone** buttons. Set the links in `.env`, then restart the server:

```bash
APP_ANDROID_URL=https://play.google.com/store/apps/details?id=YOUR.APP.ID
APP_IOS_URL=https://apps.apple.com/app/idYOUR_APP_ID
```

- No store listing yet? Put the APK file in `frontend/downloads/` and set `APP_ANDROID_URL=/downloads/juakazi.apk`. The button then downloads the file directly.
- A button with no link shows **Coming soon** and can't be clicked through.
- Once an iPhone link is set, visitors on an iPhone see the iPhone button first.

### Using VS Code Live Server instead

You can also open `frontend/` with Live Server (port 5500) while `npm start` runs. `js/api.js` detects this and sends API calls to `http://localhost:3000` automatically.

---

## How the frontend talks to the backend

Every page loads `js/api.js`, which creates `window.JuakaziAPI`:

```js
const { user } = await JuakaziAPI.login("you@example.com", "Password123"); // or a phone number
const { providers } = await JuakaziAPI.providers("plumb");                  // filter by service
```

- Each method returns the server's JSON. If something goes wrong it throws an `Error` with a message you can show the user, including when the server can't be reached.
- Logging in sets an **httpOnly cookie**. The browser sends it automatically, and page JavaScript never handles the token.
- If the API is hosted on a different domain from the pages, set `window.JUAKAZI_API_BASE` (or `API_BASE_OVERRIDE` in `api.js`), and add the site's address to `CORS_ORIGINS` in `.env`.

### API endpoints

| Method | Path | Who | What |
| --- | --- | --- | --- |
| GET | `/api/health` | anyone | API and database status |
| GET | `/api/config` | anyone | app download links for the "Get the app" buttons |
| POST | `/api/auth/signup` | anyone | create a customer (`client`) or `provider` account and log in |
| POST | `/api/auth/login` | anyone | log in with email **or** phone + password |
| POST | `/api/auth/logout` | anyone | log out |
| GET | `/api/auth/me` | anyone | `{ user }`, or `{ user: null }` when logged out |
| GET | `/api/providers?service=` | anyone | public provider list (no emails or passwords) |
| POST | `/api/admin/login` | anyone | admin PIN login |
| GET | `/api/admin/me` | anyone | `{ authenticated: true/false }` |
| POST | `/api/admin/logout` | admin | sign out |
| GET | `/api/admin/analytics?range=week\|month\|year` | admin | registrations chart and recent users |
| GET | `/api/admin/users?search=&limit=` | admin | user profiles and the true total count |
| GET | `/api/admin/stats` | admin | row counts for `STATS_TABLES` |

---

## Deploying

Deploy as a **Node web service** (Render, Railway, a VPS, etc.):

- Build command: `npm install`
- Start command: `npm start`
- Environment variables: everything in `.env.example`, plus `NODE_ENV=production`. Add `TRUST_PROXY=1` if the host sits behind a proxy (most do).

The same server serves the website and the API, so no extra CORS or API URL setup is needed.

---

## Security notes

- The Supabase service-role key and `JWT_SECRET` stay on the server. Never put them in `frontend/`.
- User passwords are bcrypt-hashed when accounts are created. Old rows that still hold plain-text passwords can't be used to log in; those users need a new account or a password reset.
- No API response ever includes the `password` column.
- Sessions use httpOnly cookies: SameSite=Lax for site users, SameSite=Strict for the admin.
- Login, sign-up and the admin PIN are rate-limited.
- Strict Content-Security-Policy: no inline scripts, and the only outside resource allowed is the service photos from `images.unsplash.com`.
- `schema.sql` turns on row level security with no public policies, so the public anon key can't read user data or the admin PIN hash.
