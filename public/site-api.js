/* Shared Juakazi frontend API client. All requests use the same-origin backend. */
(() => {
  const API_BASE = window.JUAKAZI_API_BASE || "";
  async function request(path, options = {}) {
    const response = await fetch(`${API_BASE}/api${path}`, {
      ...options,
      credentials: "include",
      headers: { "Content-Type": "application/json", ...(options.headers || {}) }
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "Request failed");
    return data;
  }
  window.JuakaziAPI = {
    health: () => request("/health"),
    adminLogin: pin => request("/admin/login", { method: "POST", body: JSON.stringify({ pin }) }),
    adminMe: () => request("/admin/me"),
    adminLogout: () => request("/admin/logout", { method: "POST" }),
    adminStats: () => request("/admin/stats"),
    adminUsers: (search = "", limit = 200) => request(`/admin/users?limit=${limit}&search=${encodeURIComponent(search)}`),
    adminAnalytics: (range = "week", refresh = false) => request(`/admin/analytics?range=${encodeURIComponent(range)}${refresh ? "&refresh=1" : ""}`)
  };
  window.JuakaziAPI.health().then(data => {
    document.documentElement.dataset.apiStatus = data.ok ? "connected" : "unavailable";
  }).catch(() => { document.documentElement.dataset.apiStatus = "unavailable"; });
})();
