/* ==========================================================================
   api.js — the one place where the frontend talks to the Node.js backend.
   Loaded first on every page. Creates window.JuakaziAPI.

   Every method returns the JSON from the server, or throws an Error whose
   .message is safe to show to the user (and .status is the HTTP code).
   ========================================================================== */
(() => {
  "use strict";

  // --------------------------------------------------------------------------
  // Where is the backend?
  // Normally `npm start` serves these pages AND the API from one address
  // (http://localhost:3000), so requests go to the same place as the page.
  // When the pages are opened with VS Code Live Server (ports 5500-5510),
  // requests go to the Node server on BACKEND_PORT instead.
  // To use an API on another domain, set window.JUAKAZI_API_BASE before this
  // file loads, or put the address in API_BASE_OVERRIDE.
  // --------------------------------------------------------------------------
  const API_BASE_OVERRIDE = "";
  const BACKEND_PORT = "3000";
  const LIVE_SERVER_PORT = /^55(0\d|10)$/;

  function detectApiBase() {
    const override = window.JUAKAZI_API_BASE || API_BASE_OVERRIDE;
    if (override) return override.replace(/\/+$/, "");
    const { protocol, hostname, port } = window.location;
    if (protocol === "file:") return `http://localhost:${BACKEND_PORT}`;
    if (LIVE_SERVER_PORT.test(port)) return `${protocol}//${hostname}:${BACKEND_PORT}`;
    return "";
  }

  const API_BASE = detectApiBase();

  async function request(path, { method = "GET", body } = {}) {
    const options = { method, credentials: "include", headers: { Accept: "application/json" } };
    if (body !== undefined) {
      options.headers["Content-Type"] = "application/json";
      options.body = JSON.stringify(body);
    }

    let response;
    try {
      response = await fetch(`${API_BASE}/api${path}`, options);
    } catch (networkError) {
      const error = new Error("Can't reach the server. Check that the backend is running and try again.");
      error.status = 0;
      throw error;
    }

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const fallback =
        response.status === 429
          ? "Too many attempts. Please wait and try again."
          : `Request failed (error ${response.status}).`;
      const error = new Error(data.error || data.message || fallback);
      error.status = response.status;
      throw error;
    }
    return data;
  }

  const query = (params) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== "") qs.set(key, value);
    });
    const text = qs.toString();
    return text ? `?${text}` : "";
  };

  window.JuakaziAPI = {
    base: API_BASE,
    health: () => request("/health"),
    config: () => request("/config"),

    // Website accounts (customers and providers)
    me: () => request("/auth/me"),
    signup: (details) => request("/auth/signup", { method: "POST", body: details }),
    login: (identifier, password) => request("/auth/login", { method: "POST", body: { identifier, password } }),
    logout: () => request("/auth/logout", { method: "POST" }),

    // Public provider directory
    providers: (service = "", limit = 12) => request(`/providers${query({ service, limit })}`),

    // Admin dashboard
    adminLogin: (pin) => request("/admin/login", { method: "POST", body: { pin } }),
    adminMe: () => request("/admin/me"),
    adminLogout: () => request("/admin/logout", { method: "POST" }),
    adminStats: () => request("/admin/stats"),
    adminUsers: (search = "", limit = 200) => request(`/admin/users${query({ limit, search })}`),
    adminAnalytics: (range = "week") => request(`/admin/analytics${query({ range })}`)
  };

  window.JuakaziAPI.health()
    .then((data) => {
      document.documentElement.dataset.apiStatus = data.ok ? "connected" : "unavailable";
    })
    .catch(() => {
      document.documentElement.dataset.apiStatus = "unavailable";
    });
})();
