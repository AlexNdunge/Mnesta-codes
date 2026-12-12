// Small input checks shared by the routes. The frontend runs the same
// checks first for instant feedback, but the server never trusts it.

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const KENYAN_PHONE_RE = /^07[0-9]{8,9}$/;
const USERNAME_RE = /^[\p{L}0-9 .'-]+$/u;

function text(value, max) {
  return String(value == null ? "" : value).trim().slice(0, max);
}

function normaliseEmail(value) {
  return text(value, 254).toLowerCase();
}

// Accepts 0712345678, 0712 345 678 or +254712345678 and stores 0712345678
function normalisePhone(value) {
  let phone = String(value || "").replace(/[\s-]/g, "");
  if (phone.startsWith("+254")) phone = "0" + phone.slice(4);
  else if (phone.startsWith("254")) phone = "0" + phone.slice(3);
  return phone;
}

function passwordProblem(password) {
  if (typeof password !== "string" || password.length < 8) return "Password must be at least 8 characters.";
  if (password.length > 128) return "Password is too long.";
  if (!/[A-Za-z]/.test(password)) return "Password must include a letter.";
  if (!/[0-9]/.test(password)) return "Password must include a number.";
  return "";
}

// Validates the sign-up form. Returns { error } or { value }.
function checkSignup(body = {}) {
  const username = text(body.username, 50);
  const email = normaliseEmail(body.email);
  const phone = body.phone ? normalisePhone(body.phone) : "";
  const role = body.role === "provider" ? "provider" : "client";
  const service = text(body.service, 100);
  const location = text(body.location, 120);
  const password = body.password;

  if (username.length < 2) return { error: "Name must be at least 2 characters." };
  if (!USERNAME_RE.test(username)) return { error: "Name has unsupported characters." };
  if (!EMAIL_RE.test(email)) return { error: "Enter a valid email address." };
  if (phone && !KENYAN_PHONE_RE.test(phone)) return { error: "Enter a valid phone number, e.g. 0712345678." };
  if (role === "provider") {
    if (!service) return { error: "Choose the service you offer." };
    if (!phone) return { error: "Providers need a phone number so customers can reach them." };
  }
  const problem = passwordProblem(password);
  if (problem) return { error: problem };

  return {
    value: {
      username,
      email,
      phone: phone || null,
      role,
      service: role === "provider" ? service : null,
      location: role === "provider" ? location || null : null,
      password
    }
  };
}

// Strips characters that could break out of a Supabase .or() filter string
function safeSearch(value) {
  return String(value || "")
    .replace(/[^\p{L}0-9@\s.\-+]/gu, "")
    .trim()
    .slice(0, 60);
}

module.exports = { text, normaliseEmail, normalisePhone, passwordProblem, checkSignup, safeSearch, EMAIL_RE };
