/* ==========================================================================
   main.js — home page (index.html)
   - hero service slider and mobile menu
   - Log in / Sign up modal       -> POST /api/auth/login, /api/auth/signup
   - "Hi, name / Log out" header  -> GET /api/auth/me, POST /api/auth/logout
   - Top providers section        -> GET /api/providers?service=
   ========================================================================== */
(() => {
  "use strict";

  const api = window.JuakaziAPI;
  const $ = (id) => document.getElementById(id);

  const escapeHtml = (value) =>
    String(value ?? "").replace(
      /[&<>"']/g,
      (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]
    );

  // ------------------------------------------------------------------------
  // Hero service slider
  // ------------------------------------------------------------------------
  const services = [
    {
      title: "Home Cleaning",
      location: "Available across Kenya",
      image: "https://images.unsplash.com/photo-1581578731548-c64695cc6952?auto=format&fit=crop&w=900&q=85"
    },
    {
      title: "Plumbing",
      location: "Verified local professionals",
      image: "https://images.unsplash.com/photo-1607472586893-edb57bdc0e39?auto=format&fit=crop&w=900&q=85"
    },
    {
      title: "Electrical",
      location: "Safe & qualified technicians",
      image: "https://images.unsplash.com/photo-1621905252507-b35492cc74b4?auto=format&fit=crop&w=900&q=85"
    },
    {
      title: "Moving & Delivery",
      location: "Fast help when you need it",
      image: "https://images.unsplash.com/photo-1600518464441-9154a4dea21b?auto=format&fit=crop&w=900&q=85"
    },
    {
      title: "Home Repairs",
      location: "Book a trusted expert",
      image: "https://images.unsplash.com/photo-1581244277943-fe4a9c777189?auto=format&fit=crop&w=900&q=85"
    }
  ];

  let current = 0;

  function renderService(index) {
    const service = services[index];
    // Local photo first, so the card never looks empty if the remote photo is slow or blocked
    $("serviceImage").style.backgroundImage = `url("${service.image}"), url("images/download.jpg")`;
    $("serviceTitle").textContent = service.title;
    $("serviceLocation").textContent = service.location;
    $("slideNumber").textContent = `${String(index + 1).padStart(2, "0")}/${String(services.length).padStart(2, "0")}`;
    $("progressBar").style.width = `${((index + 1) / services.length) * 100}%`;
  }

  function nextService() {
    current = (current + 1) % services.length;
    renderService(current);
  }

  $("nextService").addEventListener("click", nextService);
  setInterval(() => {
    if (document.visibilityState === "visible") nextService();
  }, 6000);
  renderService(current);

  // ------------------------------------------------------------------------
  // Mobile menu and dropdowns
  // ------------------------------------------------------------------------
  const mobileToggle = $("mobileToggle");
  const navMenu = $("navMenu");

  function setMenu(open) {
    navMenu.classList.toggle("mobile-open", open);
    mobileToggle.setAttribute("aria-expanded", String(open));
    mobileToggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    mobileToggle.textContent = open ? "✕" : "☰";
  }

  mobileToggle.addEventListener("click", () => setMenu(!navMenu.classList.contains("mobile-open")));

  // Tap/click to open a dropdown (hover still works on desktop)
  document.querySelectorAll(".dropdown-toggle").forEach((toggle) => {
    toggle.addEventListener("click", () => {
      const dropdown = toggle.closest(".dropdown");
      const open = !dropdown.classList.contains("open");
      document.querySelectorAll(".dropdown.open").forEach((d) => {
        d.classList.remove("open");
        d.querySelector(".dropdown-toggle").setAttribute("aria-expanded", "false");
      });
      dropdown.classList.toggle("open", open);
      toggle.setAttribute("aria-expanded", String(open));
    });
  });

  document.addEventListener("click", (event) => {
    if (!event.target.closest(".dropdown")) {
      document.querySelectorAll(".dropdown.open").forEach((d) => {
        d.classList.remove("open");
        d.querySelector(".dropdown-toggle").setAttribute("aria-expanded", "false");
      });
    }
  });

  navMenu.querySelectorAll("a").forEach((link) => link.addEventListener("click", () => setMenu(false)));

  // ------------------------------------------------------------------------
  // Signed-in state in the header
  // ------------------------------------------------------------------------
  let currentUser = null;

  function showUser(user) {
    currentUser = user;
    document.querySelectorAll('[data-auth="guest"]').forEach((el) => {
      el.hidden = Boolean(user);
    });
    document.querySelectorAll('[data-auth="user"]').forEach((el) => {
      el.hidden = !user;
    });
    if (user) {
      const name = user.username || "there";
      document.querySelectorAll("[data-user-name]").forEach((el) => {
        el.textContent = name.split(" ")[0];
      });
      document.querySelectorAll("[data-user-initial]").forEach((el) => {
        el.textContent = name.charAt(0).toUpperCase();
      });
    }
  }

  api
    .me()
    .then((data) => showUser(data.user))
    .catch(() => showUser(null));

  document.querySelectorAll('[data-action="logout"]').forEach((button) => {
    button.addEventListener("click", async () => {
      button.disabled = true;
      try {
        await api.logout();
        showUser(null);
        setMenu(false);
        toast("You're logged out. See you soon!");
      } catch (error) {
        toast(error.message);
      } finally {
        button.disabled = false;
      }
    });
  });

  // ------------------------------------------------------------------------
  // Toast messages
  // ------------------------------------------------------------------------
  let toastTimer;
  function toast(message) {
    const el = $("toast");
    el.textContent = message;
    el.classList.add("visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("visible"), 4000);
  }

  // ------------------------------------------------------------------------
  // Log in / Sign up modal
  // ------------------------------------------------------------------------
  const modal = $("authModal");
  const loginForm = $("loginForm");
  const signupForm = $("signupForm");
  const switchAuth = $("switchAuth");
  let lastFocused = null;

  function showFormMessage(form, text, type = "error") {
    const el = form.querySelector(".form-message");
    el.textContent = text;
    el.className = `form-message ${type}`;
    el.hidden = !text;
  }

  function syncRole() {
    const provider = signupForm.elements.role.value === "provider";
    signupForm.querySelector(".provider-fields").hidden = !provider;
    signupForm.querySelector("[data-phone-optional]").hidden = provider;
    signupForm.elements.service.required = provider;
    signupForm.elements.phone.required = provider;
  }

  function openAuth(type) {
    const signup = type === "signup" || type === "provider";
    $("modalTitle").textContent = signup ? "Create your Juakazi account" : "Log in to Juakazi";
    $("modalEyebrow").textContent = signup
      ? type === "provider"
        ? "BECOME A JUAKAZI"
        : "JOIN JUAKAZI"
      : "WELCOME BACK";
    loginForm.hidden = signup;
    signupForm.hidden = !signup;
    showFormMessage(loginForm, "");
    showFormMessage(signupForm, "");
    if (signup) {
      signupForm.elements.role.value = type === "provider" ? "provider" : signupForm.elements.role.value || "client";
      syncRole();
    }
    switchAuth.innerHTML = signup
      ? 'Already have an account? <button type="button" data-switch="login">Log in</button>'
      : 'Don\'t have an account? <button type="button" data-switch="signup">Sign up</button>';

    if (!modal.classList.contains("active")) lastFocused = document.activeElement;
    modal.classList.add("active");
    document.body.classList.add("modal-open");
    setMenu(false);
    const firstInput = (signup ? signupForm : loginForm).querySelector("input:not([type=radio])");
    if (firstInput) firstInput.focus();
  }

  function closeAuth() {
    modal.classList.remove("active");
    document.body.classList.remove("modal-open");
    if (lastFocused) lastFocused.focus();
  }

  document.querySelectorAll("[data-open-auth]").forEach((button) => {
    button.addEventListener("click", () => {
      if (currentUser && button.dataset.openAuth !== "login") {
        toast(`You're already logged in as ${currentUser.username}.`);
        return;
      }
      openAuth(button.dataset.openAuth);
    });
  });
  switchAuth.addEventListener("click", (event) => {
    const button = event.target.closest("[data-switch]");
    if (button) openAuth(button.dataset.switch);
  });
  $("modalClose").addEventListener("click", closeAuth);
  modal.addEventListener("click", (event) => {
    if (event.target === modal) closeAuth();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && modal.classList.contains("active")) closeAuth();
  });
  signupForm.querySelectorAll('input[name="role"]').forEach((radio) => radio.addEventListener("change", syncRole));

  function setBusy(form, busy, label) {
    const button = form.querySelector('button[type="submit"]');
    button.disabled = busy;
    if (busy) {
      button.dataset.label = button.innerHTML;
      button.textContent = label;
    } else if (button.dataset.label) {
      button.innerHTML = button.dataset.label;
    }
  }

  function afterAuth(user, message) {
    showUser(user);
    closeAuth();
    loginForm.reset();
    signupForm.reset();
    toast(message);
    if (user.role === "provider") loadProviders(activeFilter); // they now appear in the list
  }

  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const identifier = loginForm.elements.identifier.value.trim();
    const password = loginForm.elements.password.value;
    if (!identifier || !password) return showFormMessage(loginForm, "Enter your email or phone and your password.");

    showFormMessage(loginForm, "");
    setBusy(loginForm, true, "Logging in…");
    try {
      const data = await api.login(identifier, password);
      afterAuth(data.user, `Welcome back, ${data.user.username}!`);
    } catch (error) {
      showFormMessage(loginForm, error.message);
    } finally {
      setBusy(loginForm, false);
    }
    return undefined;
  });

  // Same rules the server checks (backend/utils/validate.js), run here first
  // so mistakes show up instantly.
  function checkSignup(d) {
    if (d.username.length < 2) return "Enter your name (at least 2 characters).";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)) return "Enter a valid email address.";
    const phone = d.phone.replace(/[\s-]/g, "").replace(/^\+?254/, "0");
    if (d.phone && !/^07[0-9]{8,9}$/.test(phone)) return "Enter a valid phone number, e.g. 0712345678.";
    if (d.role === "provider" && !d.service) return "Tell customers which service you offer.";
    if (d.role === "provider" && !d.phone) return "Providers need a phone number so customers can reach them.";
    if (d.password.length < 8) return "Password must be at least 8 characters.";
    if (!/[A-Za-z]/.test(d.password) || !/[0-9]/.test(d.password))
      return "Password must include a letter and a number.";
    return "";
  }

  signupForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const f = signupForm.elements;
    const details = {
      role: f.role.value,
      username: f.username.value.trim(),
      email: f.email.value.trim(),
      phone: f.phone.value.trim(),
      service: f.service.value.trim(),
      location: f.location.value.trim(),
      password: f.password.value
    };
    const problem = checkSignup(details);
    if (problem) return showFormMessage(signupForm, problem);

    showFormMessage(signupForm, "");
    setBusy(signupForm, true, "Creating account…");
    try {
      const data = await api.signup(details);
      afterAuth(
        data.user,
        data.user.role === "provider"
          ? `Welcome, ${data.user.username}! Your profile is now listed under Top providers.`
          : `Welcome to Juakazi, ${data.user.username}!`
      );
    } catch (error) {
      showFormMessage(signupForm, error.message);
    } finally {
      setBusy(signupForm, false);
    }
    return undefined;
  });

  // ------------------------------------------------------------------------
  // Top providers (live from the database)
  // ------------------------------------------------------------------------
  const grid = $("providerGrid");
  const status = $("providersStatus");
  const filterLabels = {
    "": "All",
    clean: "Cleaning",
    plumb: "Plumbing",
    electric: "Electrical",
    mov: "Moving",
    repair: "Repairs"
  };
  let activeFilter = "";
  let requestId = 0;

  function stars(rating, count) {
    if (rating == null || !Number(count)) return '<span class="provider-badge new">New</span>';
    return `<span class="provider-badge">★ ${Number(rating).toFixed(1)} <small>(${Number(count)})</small></span>`;
  }

  function formatPhone(phone) {
    return /^07\d{8}$/.test(phone) ? `${phone.slice(0, 4)} ${phone.slice(4, 7)} ${phone.slice(7)}` : phone;
  }

  function providerCard(p) {
    const name = escapeHtml(p.username || "Juakazi pro");
    const initial = escapeHtml((p.username || "J").trim().charAt(0).toUpperCase());
    const phone = p.phone ? escapeHtml(p.phone) : "";
    return `
      <article class="provider-card">
        <div class="provider-top">
          <div class="provider-avatar" aria-hidden="true">${initial}</div>
          ${stars(p.rating, p.rating_count)}
        </div>
        <h3>${name}</h3>
        <p class="provider-service">${escapeHtml(p.service)}</p>
        <p class="provider-location">${p.location ? escapeHtml(p.location) : "Location not listed"}</p>
        ${p.about ? `<p class="provider-about">${escapeHtml(p.about)}</p>` : ""}
        ${
          phone
            ? `<a class="provider-call" href="tel:${phone}">Call ${escapeHtml(formatPhone(p.phone))} <span aria-hidden="true">↗</span></a>`
            : '<span class="provider-call muted">Phone not listed</span>'
        }
      </article>`;
  }

  async function loadProviders(filter) {
    const id = ++requestId;
    status.hidden = false;
    status.className = "providers-status";
    status.textContent = "Loading providers…";
    grid.setAttribute("aria-busy", "true");
    try {
      const data = await api.providers(filter, 12);
      if (id !== requestId) return; // a newer filter was clicked meanwhile
      const providers = data.providers || [];
      grid.innerHTML = providers.map(providerCard).join("");
      if (providers.length) {
        status.hidden = true;
      } else {
        status.innerHTML = filter
          ? `No ${escapeHtml(filterLabels[filter] || filter).toLowerCase()} providers yet. <button type="button" class="link-btn" data-open-auth-inline="provider">Offer this service</button>`
          : 'No providers have joined yet. <button type="button" class="link-btn" data-open-auth-inline="provider">Be the first to join</button>';
      }
    } catch (error) {
      if (id !== requestId) return;
      grid.innerHTML = "";
      status.className = "providers-status error";
      status.textContent = `Couldn't load providers: ${error.message}`;
    } finally {
      if (id === requestId) grid.removeAttribute("aria-busy");
    }
  }

  function setFilter(filter) {
    activeFilter = filter;
    document.querySelectorAll("#providerFilters .chip").forEach((chip) => {
      const on = chip.dataset.filter === filter;
      chip.classList.toggle("active", on);
      chip.setAttribute("aria-pressed", String(on));
    });
    loadProviders(filter);
  }

  $("providerFilters").addEventListener("click", (event) => {
    const chip = event.target.closest(".chip");
    if (chip) setFilter(chip.dataset.filter);
  });

  // Service tiles and the Services menu jump to the list, already filtered
  document.querySelectorAll('a[data-filter][href="#top-providers"]').forEach((link) => {
    link.addEventListener("click", () => setFilter(link.dataset.filter));
  });

  status.addEventListener("click", (event) => {
    if (event.target.closest("[data-open-auth-inline]")) openAuth("provider");
  });

  setFilter("");

  // ------------------------------------------------------------------------
  // Get the app — links come from the server (APP_ANDROID_URL / APP_IOS_URL
  // in .env, served by GET /api/config). A missing link shows "Coming soon".
  // ------------------------------------------------------------------------
  const platformNames = { android: "Android", ios: "iPhone" };

  // iPhone visitors see the iPhone button first, once there is an iPhone link
  function promoteIosIfAvailable(links) {
    if (!links || !links.ios || !/iPhone|iPad|iPod/i.test(navigator.userAgent)) return;
    const ios = document.querySelector('[data-app-link="ios"]');
    const android = document.querySelector('[data-app-link="android"]');
    ios.classList.add("primary");
    android.classList.remove("primary");
    ios.parentElement.prepend(ios);
  }

  function applyAppLinks(links) {
    promoteIosIfAvailable(links);
    document.querySelectorAll("[data-app-link]").forEach((button) => {
      const platform = button.dataset.appLink;
      const url = (links && links[platform]) || "";
      const label = button.querySelector("[data-app-label]");
      button.classList.toggle("soon", !url);
      button.removeAttribute("download");
      button.removeAttribute("target");
      button.removeAttribute("rel");

      if (!url) {
        button.setAttribute("href", "#download");
        button.setAttribute("aria-label", `Juakazi for ${platformNames[platform]}: coming soon`);
        if (label) label.textContent = "Coming soon";
        return;
      }

      button.setAttribute("href", url);
      button.removeAttribute("aria-label");
      if (/\.apk(\?|$)/i.test(url)) {
        button.setAttribute("download", ""); // file hosted on this site: download directly
        if (label) label.textContent = "Download APK for";
      } else {
        button.setAttribute("target", "_blank"); // app store page
        button.setAttribute("rel", "noopener");
        if (label) label.textContent = "Download for";
      }
    });
  }

  document.querySelectorAll("[data-app-link]").forEach((button) => {
    button.addEventListener("click", (event) => {
      if (button.classList.contains("soon")) {
        event.preventDefault();
        toast(`The Juakazi app for ${platformNames[button.dataset.appLink]} is coming soon.`);
      }
    });
  });

  api
    .config()
    .then((data) => applyAppLinks(data.app))
    .catch(() => applyAppLinks({}));

  // Footer year
  document.querySelectorAll("[data-year]").forEach((el) => {
    el.textContent = String(new Date().getFullYear());
  });
})();
