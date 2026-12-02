/* Andra Markets accounts (account/): sign in with a link sent by email, the account screen,
   sign out and delete. The accounts are kept by Supabase Auth; this file talks to its API
   directly (no library). The session stays in this browser (localStorage, andra-session):
   the page's head reads it before the first paint to say "Account" in the header. */
(function () {
  // the phone menu, as on the homepage (assets/home.js)
  var mb = document.getElementById("menu-btn"), sheet = document.getElementById("sheet");
  if (mb && sheet) {
    var menu = function (o) { sheet.classList.toggle("open", o); mb.setAttribute("aria-expanded", o); mb.textContent = o ? "Close" : "Menu"; };
    mb.addEventListener("click", function () { menu(!sheet.classList.contains("open")); });
    sheet.addEventListener("click", function (e) { if (e.target.closest("a")) menu(false); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") menu(false); });
  }
  var root = document.getElementById("acct"); if (!root) return;
  var API = root.getAttribute("data-api"), KEY = root.getAttribute("data-key"), STORE = "andra-session";
  var html = document.documentElement, title = root.querySelector("h1"), form = root.querySelector("form"),
    input = form.querySelector("input"), del = document.getElementById("acct-del"), pending = "";
  var TITLES = { signin: "Sign in.", sent: "Check your email.", account: "Your account.", "delete": "Delete your account?" };
  var HELP = "No password. We email you a link; the first one creates your account.";

  function load() { try { return JSON.parse(localStorage.getItem(STORE)); } catch (e) { return null; } }
  function save(s) {
    try { if (s) localStorage.setItem(STORE, JSON.stringify(s)); else localStorage.removeItem(STORE); } catch (e) { /* private mode */ }
    html.classList.toggle("signed", !!s);
  }
  function call(path, body, token) {
    var h = { apikey: KEY, "Content-Type": "application/json" }; if (token) h.Authorization = "Bearer " + token;
    return fetch(API + path, { method: body === undefined ? "GET" : "POST", headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
  }
  function note(view, text) { var n = root.querySelector('[data-view="' + view + '"] .acct-note'); if (n) n.textContent = text; }
  function show(view, focus) {
    [].forEach.call(root.querySelectorAll("[data-view]"), function (v) { v.hidden = v.getAttribute("data-view") !== view; });
    title.textContent = TITLES[view]; document.title = TITLES[view].replace(/[.?]$/, "") + ": Andra Markets";
    del.hidden = view !== "account"; html.classList.add("acct-ready");
    if (focus) title.focus();
  }
  function account(s, focus) { [].forEach.call(root.querySelectorAll("[data-email]"), function (e) { e.textContent = s.email; }); show("account", focus); }
  function signedOut(text) { save(null); note("signin", text || HELP); show("signin", true); }
  function busy(btn, on) { btn.disabled = on; }

  // A token that still has a minute to run, renewed with the refresh token when it has not.
  function fresh() {
    var s = load(); if (!s) return Promise.reject();
    if (s.expires_at - 60 > Date.now() / 1000) return Promise.resolve(s);
    return call("/auth/v1/token?grant_type=refresh_token", { refresh_token: s.refresh_token }).then(function (r) {
      if (!r.ok) { if (r.status < 500) save(null); throw 0; }
      return r.json();
    }).then(function (j) {
      s = { access_token: j.access_token, refresh_token: j.refresh_token, expires_at: Math.floor(Date.now() / 1000) + j.expires_in, email: (j.user && j.user.email) || s.email };
      save(s); return s;
    });
  }

  function send(email, btn, view) {
    busy(btn, true);
    var back = location.origin + location.pathname;
    return call("/auth/v1/otp?redirect_to=" + encodeURIComponent(back), { email: email, create_user: true }).then(function (r) {
      busy(btn, false);
      if (r.ok) return true;
      note(view, r.status === 429 ? "Too many tries. Wait a minute and try again." : "That did not work. Check the address and try again.");
      return false;
    }, function () { busy(btn, false); note(view, "No connection. Try again."); return false; });
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var email = input.value.trim();
    if (!email || !input.checkValidity()) { note("signin", "Enter your email address."); input.focus(); return; }
    send(email, form.querySelector("button"), "signin").then(function (ok) {
      if (!ok) return;
      pending = email; [].forEach.call(root.querySelectorAll("[data-email]"), function (el) { el.textContent = email; });
      note("sent", ""); show("sent", true);
    });
  });

  root.addEventListener("click", function (e) {
    var b = e.target.closest("[data-act]"), act = b && b.getAttribute("data-act"); if (!act) return;
    if (act === "again") send(pending, b, "sent").then(function (ok) { if (ok) note("sent", "Sent again."); });
    if (act === "other") { note("signin", HELP); show("signin", true); input.focus(); }
    if (act === "keep") show("account", true);
    if (act === "out") {
      busy(b, true);
      fresh().then(function (s) { return call("/auth/v1/logout?scope=local", {}, s.access_token); }).then(null, function () { }).then(function () { busy(b, false); signedOut(); });
    }
    if (act === "delete") {
      busy(b, true);
      fresh().then(function (s) { return call("/rest/v1/rpc/delete_account", {}, s.access_token); }).then(function (r) {
        busy(b, false);
        if (r.ok) signedOut("Your account has been deleted.");
        else note("delete", "We could not delete it. Write to andramarkets@gmail.com and we will.");
      }, function () { busy(b, false); if (load()) note("delete", "No connection. Try again."); else signedOut(); });
    }
  });
  del.addEventListener("click", function () { note("delete", ""); show("delete", true); });

  // Arriving from the emailed link: the session is in the address, after the #.
  var hash = new URLSearchParams(location.hash.slice(1));
  if (hash.get("access_token") || hash.get("error")) history.replaceState(null, "", location.pathname);
  if (hash.get("access_token")) {
    var s = { access_token: hash.get("access_token"), refresh_token: hash.get("refresh_token"), expires_at: Math.floor(Date.now() / 1000) + (+hash.get("expires_in") || 3600), email: "" };
    call("/auth/v1/user", undefined, s.access_token).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (u) {
      s.email = u.email; save(s); account(s, true);
    }, function () { signedOut("That link did not work. Ask for a new one."); });
  } else if (hash.get("error")) {
    signedOut("That link has expired or was already used. Ask for a new one.");
  } else if (load()) {
    account(load());
    fresh().then(function (s2) { account(s2); }, function () { if (!load()) signedOut(); });
  } else show("signin");
})();
