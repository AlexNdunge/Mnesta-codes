/* admin.js — admin dashboard (admin.html). Talks to the backend through
   window.JuakaziAPI (js/api.js): PIN login, analytics, users, table counts. */
const $ = (id) => document.getElementById(id);
const loginView = $("loginView"),
  dashboardView = $("dashboardView"),
  loginForm = $("loginForm");
const loginMessage = $("loginMessage"),
  dbStatus = $("dbStatus"),
  statsMessage = $("statsMessage");
let currentPage = "overview";
let loaded = {};
let userSearchTimer;

function showDashboard() {
  loginView.classList.add("hidden");
  dashboardView.classList.remove("hidden");
  navigate("overview");
}
function showLogin() {
  dashboardView.classList.add("hidden");
  loginView.classList.remove("hidden");
  $("pin").focus();
}
async function checkSession() {
  try {
    const session = await JuakaziAPI.adminMe();
    if (session.authenticated) showDashboard();
    else showLogin();
  } catch (_) {
    showLogin();
  }
}

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  loginMessage.textContent = "Signing in…";
  try {
    await JuakaziAPI.adminLogin($("pin").value);
    loginForm.reset();
    loginMessage.textContent = "";
    showDashboard();
  } catch (error) {
    loginMessage.textContent = error.message;
  }
});
$("logoutBtn").addEventListener("click", async () => {
  try {
    await JuakaziAPI.adminLogout();
  } finally {
    showLogin();
  }
});
document
  .querySelectorAll("[data-page]")
  .forEach((button) => button.addEventListener("click", () => navigate(button.dataset.page)));
document
  .querySelectorAll("[data-go]")
  .forEach((button) => button.addEventListener("click", () => navigate(button.dataset.go)));
document
  .querySelectorAll("[data-refresh]")
  .forEach((button) => button.addEventListener("click", () => loadPage(currentPage, true)));
if ($("userSearch"))
  $("userSearch").addEventListener("input", () => {
    clearTimeout(userSearchTimer);
    userSearchTimer = setTimeout(() => loadUsers($("userSearch").value.trim()), 300);
  });

function navigate(page) {
  currentPage = page;
  document
    .querySelectorAll(".side-link[data-page]")
    .forEach((button) => button.classList.toggle("active", button.dataset.page === page));
  document.querySelectorAll(".page-view").forEach((section) => section.classList.add("hidden"));
  const report = ["week", "month", "year"].includes(page);
  $(report ? "reportPage" : `${page}Page`).classList.remove("hidden");
  const titles = {
    overview: ["Dashboard", "OVERVIEW"],
    users: ["Users", "USERS"],
    week: ["Weekly records", "WEEKLY REPORT"],
    month: ["Monthly records", "MONTHLY REPORT"],
    year: ["Yearly records", "YEARLY REPORT"]
  };
  $("pageTitle").textContent = titles[page][0];
  $("pageCrumb").textContent = titles[page][1];
  loadPage(page);
}

async function loadPage(page, force = false) {
  statsMessage.textContent = "";
  dbStatus.textContent = "Loading Supabase data…";
  try {
    if (page === "users") {
      await Promise.all([loadUsers($("userSearch")?.value.trim() || ""), loadUserStats()]);
      dbStatus.textContent = "Supabase connected · public.users";
      return;
    }
    const range = ["week", "month", "year"].includes(page) ? page : "month";
    const data = await JuakaziAPI.adminAnalytics(range);
    loaded[range] = data;
    dbStatus.textContent = "Supabase connected · public.users";
    if (page === "overview") renderOverview(data, await JuakaziAPI.adminStats());
    else renderReport(data, page);
  } catch (error) {
    if (error.status === 401) {
      showLogin();
      loginMessage.textContent = error.message;
      return;
    }
    dbStatus.textContent = "Connection issue";
    statsMessage.textContent = error.message;
    const target = page === "overview" ? "overviewStats" : page === "users" ? "usersStats" : "reportStats";
    if ($(target))
      $(target).innerHTML =
        `<article class="stat-card"><p>Unable to load data</p><strong>—</strong><small>${escapeHtml(error.message)}</small></article>`;
  }
}

async function loadUsers(search = "") {
  const result = await JuakaziAPI.adminUsers(search, 500);
  $("usersTable").innerHTML = renderFullUserTable(result.users);
  const total = Number.isFinite(result.total) ? result.total : result.returned;
  if ($("usersResultNote"))
    $("usersResultNote").textContent =
      `Showing ${result.returned} of ${total} profile${total === 1 ? "" : "s"}${search ? ` matching “${search}”` : ""}.`;
}
async function loadUserStats() {
  const [week, month, stats] = await Promise.all([
    JuakaziAPI.adminAnalytics("week"),
    JuakaziAPI.adminAnalytics("month"),
    JuakaziAPI.adminStats()
  ]);
  loaded.week = week;
  loaded.month = month;
  const total = stats.totalUsers ?? month.totalUsers;
  $("usersStats").innerHTML =
    statCard("Total user profiles", total, "Records in public.users", "♙") +
    statCard("New this week", week.newUsers, "Last 7 days", "↗") +
    statCard("New this month", month.newUsers, "Last 30 days", "◷");
}
function renderOverview(data, stats) {
  $("overviewStats").innerHTML =
    statCard("Total user profiles", data.totalUsers, "Records in public.users", "♙") +
    statCard("New this month", data.newUsers, "Profiles created in the last 30 days", "↗") +
    statCard("New today", countToday(data), "Profiles created today (UTC)", "◷");
  $("tableStats").innerHTML = (stats.stats || []).length
    ? stats.stats
        .map((item) =>
          statCard(item.table.replaceAll("_", " "), item.count ?? "—", item.error || "Records in Supabase", "▤")
        )
        .join("")
    : '<p class="muted table-note">No additional table counts configured.</p>';
  $("overviewChart").innerHTML = drawChart(data.series, false);
  $("overviewRecent").innerHTML = renderUserTable(data.recentUsers);
}
function renderReport(data, range) {
  const config = {
    week: [
      "WEEKLY USER REPORT",
      "Your last seven days.",
      "Daily user profiles created over the last 7 days.",
      "Last 7 days"
    ],
    month: [
      "MONTHLY USER REPORT",
      "Your last 30 days.",
      "Daily user profiles created over the last 30 days.",
      "Last 30 days"
    ],
    year: [
      "YEARLY USER REPORT",
      "Your last 12 months.",
      "Monthly user profiles created over the last 12 months.",
      "Last 12 months"
    ]
  }[range];
  $("reportEyebrow").textContent = config[0];
  $("reportHeading").textContent = config[1];
  $("reportDescription").textContent = config[2];
  $("reportChartTitle").textContent = `${config[3]} · new profiles`;
  $("reportStats").innerHTML =
    statCard("Total user profiles", data.totalUsers, "Records in public.users", "♙") +
    statCard("New in this period", data.newUsers, config[3], "↗") +
    statCard(
      "Average per interval",
      data.series.length ? (data.newUsers / data.series.length).toFixed(1) : "0",
      "Average registrations",
      "▤"
    );
  $("reportChart").innerHTML = drawChart(data.series, true);
  $("reportRecent").innerHTML = renderUserTable(data.recentUsers);
}
function countToday(data) {
  const today = new Date().toISOString().slice(0, 10);
  return (data.series || []).filter((item) => item.key === today).reduce((sum, item) => sum + item.count, 0);
}
function statCard(label, value, note, icon) {
  return `<article class="stat-card"><span class="stat-icon">${icon}</span><p>${escapeHtml(label)}</p><strong>${Number.isFinite(Number(value)) ? Number(value).toLocaleString() : escapeHtml(value)}</strong><small>${escapeHtml(note)}</small></article>`;
}
function renderUserTable(users) {
  if (!users?.length) return '<p class="empty-state">No user profiles have been registered yet.</p>';
  return `<table><thead><tr><th>User</th><th>Email</th><th>Role</th><th>Service</th><th>Registered</th></tr></thead><tbody>${users.map((user) => `<tr><td>${escapeHtml(user.username || "—")}</td><td>${escapeHtml(user.email || "—")}</td><td>${escapeHtml(user.role || "—")}</td><td>${escapeHtml(user.service || "—")}</td><td>${formatDate(user.created_at)}</td></tr>`).join("")}</tbody></table>`;
}
function renderFullUserTable(users) {
  if (!users?.length) return '<p class="empty-state">No matching user profiles found in public.users.</p>';
  return `<table><thead><tr><th>Username</th><th>Email</th><th>Phone</th><th>Role</th><th>Service</th><th>Location</th><th>Rating</th><th>Joined</th></tr></thead><tbody>${users.map((user) => `<tr><td>${escapeHtml(user.username || "—")}</td><td>${escapeHtml(user.email || "—")}</td><td>${escapeHtml(user.phone || "—")}</td><td>${escapeHtml(user.role || "—")}</td><td>${escapeHtml(user.service || "—")}</td><td>${escapeHtml(user.location || "—")}</td><td>${user.rating == null ? "—" : `${escapeHtml(user.rating)} (${escapeHtml(user.rating_count ?? 0)})`}</td><td>${formatDate(user.created_at)}</td></tr>`).join("")}</tbody></table>`;
}
function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
}
function escapeHtml(value) {
  return String(value ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]
  );
}
function drawChart(series, large) {
  if (!series?.length) return '<p class="empty-state">No registration data available.</p>';
  const width = 900,
    height = large ? 310 : 260,
    left = 42,
    right = 16,
    top = 20,
    bottom = 48;
  // Round the top of the scale up to a multiple of 4 so the 5 grid labels
  // (0, 1/4, 1/2, 3/4, max) are whole numbers with no repeats.
  const max = Math.max(4, Math.ceil(Math.max(...series.map((item) => item.count)) / 4) * 4);
  const plotW = width - left - right,
    plotH = height - top - bottom,
    step = plotW / series.length;
  const barW = Math.max(3, Math.min(28, step * 0.58));
  const grid = [0, 0.25, 0.5, 0.75, 1]
    .map((f) => {
      const y = top + plotH * (1 - f),
        value = Math.round(max * f);
      return `<line x1="${left}" y1="${y}" x2="${width - right}" y2="${y}" class="chart-grid"/><text x="${left - 10}" y="${y + 4}" text-anchor="end" class="chart-axis">${value}</text>`;
    })
    .join("");
  const bars = series
    .map((item, i) => {
      const x = left + step * i + (step - barW) / 2,
        h = (item.count / max) * plotH,
        y = top + plotH - h;
      const showLabel = series.length <= 12 || i % (series.length > 20 ? 5 : 3) === 0 || i === series.length - 1;
      return `<rect x="${x}" y="${y}" width="${barW}" height="${Math.max(0, h)}" rx="${Math.min(5, barW / 3)}" class="chart-bar"><title>${escapeHtml(item.label)}: ${item.count} profiles</title></rect>${showLabel ? `<text x="${x + barW / 2}" y="${height - 17}" text-anchor="middle" class="chart-axis">${escapeHtml(item.label)}</text>` : ""}`;
    })
    .join("");
  return `<svg class="chart-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="New user profiles chart">${grid}${bars}</svg>`;
}
document.querySelectorAll("[data-year]").forEach((el) => {
  el.textContent = String(new Date().getFullYear());
});
checkSession();
