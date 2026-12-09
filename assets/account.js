/* Andra Markets accounts (account/): an email address and a password. Create an account (the
   address is confirmed with a link sent by email), sign in, reset a forgotten password, the
   account screen, sign out and delete. The accounts are kept by Supabase Auth; this file talks
   to its API directly (no library). The session stays in this browser (localStorage,
   andra-session): the page's head reads it before the first paint to say "Account" in the header. */
(function () {
  // the phone menu, as on the homepage (assets/home.js)
  var mb = document.getElementById("menu-btn"), sheet = document.getElementById("sheet");
  if (mb && sheet) {
    var menu = function (o) { sheet.classList.toggle("open", o); mb.setAttribute("aria-expanded", o); mb.textContent = o ? "Close" : "Menu"; };
    mb.addEventListener("click", function () { menu(!sheet.classList.contains("open")); });
    sheet.addEventListener("click", function (e) { if (e.target.closest("a")) menu(false); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") menu(false); });
  }
  // leaving for another page, as from the homepage (assets/home.js; owner-approved, 7 Dec 2026): the horizon
  // carries the eye in and the screen goes dark, then the page changes; the next page rises out of the dark
  (function () {
    var reduce = matchMedia("(prefers-reduced-motion: reduce)").matches, going = false;
    document.addEventListener("click", function (e) {
      var a = e.target.closest && e.target.closest("a[href]"); if (!a || going || e.defaultPrevented || a.hasAttribute("data-ck-open")) return;
      var href = a.getAttribute("href"); if (!href || href.charAt(0) === "#" || a.target || a.hasAttribute("download") || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return;
      if (a.origin !== location.origin || a.pathname === location.pathname) return;
      try { sessionStorage.setItem("andra-arrive", String(Date.now())); } catch (err) { /* private mode */ }
      if (reduce) return;
      e.preventDefault(); going = true; document.documentElement.classList.add("is-leaving");
      setTimeout(function () { location.href = a.href; }, 640);
    });
    addEventListener("pageshow", function (e) { if (e.persisted) { going = false; document.documentElement.classList.remove("is-leaving"); } });
    addEventListener("pageswap", function (e) { if (e.viewTransition) e.viewTransition.skipTransition(); });
  })();
  var root = document.getElementById("acct"); if (!root) return;
  var API = root.getAttribute("data-api"), KEY = root.getAttribute("data-key"), STORE = "andra-session", MIN = 8;
  var html = document.documentElement, title = root.querySelector("h1"), del = document.getElementById("acct-del");
  var BACK = "?redirect_to=" + encodeURIComponent(location.origin + location.pathname), pending = null;
  var TITLES = { signin: "Sign in.", create: "Create your account.", forgot: "Reset your password.", sent: "Check your email.",
    newpw: "Choose a new password.", account: "Your account.", profile: "Your profile.", "delete": "Delete your account?" };
  // the line under each form, until a message takes its place
  var HELP = { signin: "", create: "At least 8 characters.", forgot: "We email you a link to choose a new one.", sent: "", newpw: "At least 8 characters.", "delete": "" };
  var WHY = { signup: "Open it to confirm your address.", recovery: "Open it to choose a new password." };

  function load() { try { return JSON.parse(localStorage.getItem(STORE)); } catch (e) { return null; } }
  function save(s) {
    try { if (s) localStorage.setItem(STORE, JSON.stringify(s)); else localStorage.removeItem(STORE); } catch (e) { /* private mode */ }
    html.classList.toggle("signed", !!s);
  }
  function call(path, body, token, method) {
    var h = { apikey: KEY, "Content-Type": "application/json" }; if (token) h.Authorization = "Bearer " + token;
    return fetch(API + path, { method: method || (body === undefined ? "GET" : "POST"), headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
  }
  // The answer and its JSON together; a failed connection is status 0.
  function ask(path, body, token, method) {
    return call(path, body, token, method).then(function (r) {
      return r.json().then(null, function () { return {}; }).then(function (j) { return { ok: r.ok, status: r.status, j: j || {} }; });
    }, function () { return { ok: false, status: 0, j: {} }; });
  }
  function fail(a, other) {
    if (!a.status) return "No connection. Try again.";
    if (a.status === 429) return "Too many tries. Wait a minute and try again.";
    return other;
  }
  function session(j, email) {
    return { access_token: j.access_token, refresh_token: j.refresh_token, expires_at: Math.floor(Date.now() / 1000) + (j.expires_in || 3600), email: (j.user && j.user.email) || email || "" };
  }
  function note(view, text) { var n = root.querySelector('[data-view="' + view + '"] .acct-note'); if (n) n.textContent = text; }
  function show(view, focus) {
    [].forEach.call(root.querySelectorAll("[data-view]"), function (v) { v.hidden = v.getAttribute("data-view") !== view; });
    title.textContent = TITLES[view]; document.title = TITLES[view].replace(/[.?]$/, "") + ": Andra Markets";
    del.hidden = view !== "account"; html.classList.add("acct-ready");
    // the profile has the most on it: its horizon sits lower (assets/horizon.js)
    var low = view === "profile";
    if (low !== html.classList.contains("acct-low")) { html.classList.toggle("acct-low", low); if (window.AndraHorizon) window.AndraHorizon.draw(); }
    if (focus) { var f = root.querySelector('[data-view="' + view + '"] input'); (f || title).focus(); }
  }
  function go(view) { if (view in HELP) note(view, HELP[view]); if (view === "profile") return profile(); show(view, true); }
  function account(s, focus) { root.querySelector('[data-view="account"] [data-email]').textContent = s.email; show("account", false); if (focus) title.focus(); division(s); }
  // The division test's result, kept in the account's own user data (assets/division-test.js).
  function division(s) {
    var el = root.querySelector("[data-division]"); if (!el) return;
    ask("/auth/v1/user", undefined, s.access_token).then(function (a) {
      var r = a.ok && a.j.user_metadata && a.j.user_metadata.division_test;
      if (!r || typeof r.name !== "string") { el.hidden = true; return; }
      el.querySelector("a").textContent = r.name;
      el.querySelector("[data-division-pct]").textContent = typeof r.pct === "number" ? r.pct + "% match" : "";
      el.hidden = false;
    });
  }
  // ---------------------------------------------------------------- "Your profile."
  // The reader's card as the forum shows it, written in place (owner-approved mock, 9 Dec 2026:
  // docs/proposals/account-profile.html, 3A): a photo, the public name (the Leagues' own), a description and a
  // link to LinkedIn, kept by docs/forum.sql (profile_mine, profile_save). The photo is cut to a square of 256px
  // here, in the browser, and sent to the public bucket "avatars" under the reader's own file name on Save.
  var P = (function () {
    var v = root.querySelector('[data-view="profile"]'); if (!v) return null;
    return { form: v.querySelector("form"), av: v.querySelector("[data-av]"), meta: v.querySelector("[data-meta]"), no: v.querySelector('[data-act="nophoto"]'),
      file: v.querySelector("[data-file]"), count: v.querySelector("[data-count]"), name: v.querySelector('[name="handle"]'), bio: v.querySelector('[name="bio"]'),
      ln: v.querySelector('[name="linkedin"]'), save: v.querySelector('[type="submit"]'), mine: null, blob: undefined, url: "" };
  })();
  var DIV = ["", "Andra", "Gallop", "Canter", "Trot", "Walk"], PUBLIC = "Public: anyone in the forum can see your photo, name and description.";
  var PWHY = { signin: "Sign in again.", shut: "You were shut out of the forum, so your profile cannot be changed.", "long": "That is over 500 characters.",
    linkedin: "Use your LinkedIn address: linkedin.com/in/your-name.", photo: "The photo did not arrive. Choose it again.",
    shape: "A name is 3 to 20 letters, numbers, dots or underscores.", taken: "That name is taken. Try another." };
  function rpc(name, args, s) { return ask("/rest/v1/rpc/" + name, args || {}, s.access_token); }
  function face() {
    var src = P.blob ? P.url : P.blob === undefined && P.mine && typeof P.mine.p === "string" && /^[0-9a-f-]{36}\.jpg\?v=\d{1,12}$/.test(P.mine.p) ? API + "/storage/v1/object/public/avatars/" + P.mine.p : "";
    P.av.textContent = "";
    if (src) { var i = new Image(); i.alt = ""; i.src = src; P.av.appendChild(i); }
    else P.av.textContent = (P.name.value.replace(/^[^A-Za-z0-9]+/, "").charAt(0) || "?").toUpperCase();
    P.no.hidden = !src;
  }
  // the count, and the field as tall as what is written in it
  function counted() { P.count.textContent = P.bio.value.length + " / 500"; P.bio.style.height = "auto"; P.bio.style.height = Math.max(P.bio.scrollHeight, 0) + "px"; }
  function profile() {
    note("profile", PUBLIC); P.blob = undefined; P.save.disabled = true;
    fresh().then(function (s) {
      return rpc("profile_mine", {}, s).then(function (a) {
        show("profile", false); title.focus();
        if (!a.ok || !a.j || !a.j.file) { note("profile", a.status === 404 ? "Profiles are not open yet." : fail(a, "We could not open your profile. Try again.")); return; }
        var m = P.mine = a.j;
        P.name.value = m.handle || ""; P.bio.value = m.bio || ""; P.ln.value = (m.ln || "").replace(/^https:\/\/www\./, "");
        P.meta.textContent = m.handle ? (DIV[m.d] || "") + " · member since " + new Date(m.since + "T12:00:00").toLocaleDateString("en-GB", { month: "short", year: "numeric" }) : "The name you will be known by";
        counted(); face(); P.save.disabled = false;
      });
    }, function () { signedOut(); });
  }
  // the photo as it will be kept: the middle square of the picture, 256px, JPEG
  function square(file) {
    return new Promise(function (ok, no) {
      var img = new Image(), u = URL.createObjectURL(file);
      img.onload = function () {
        var n = Math.min(img.naturalWidth, img.naturalHeight), c = document.createElement("canvas"); c.width = c.height = 256;
        var x = c.getContext("2d"); x.fillStyle = "#000"; x.fillRect(0, 0, 256, 256);
        x.imageSmoothingQuality = "high"; x.drawImage(img, (img.naturalWidth - n) / 2, (img.naturalHeight - n) / 2, n, n, 0, 0, 256, 256);
        URL.revokeObjectURL(u); c.toBlob(function (b) { if (b) ok(b); else no(); }, "image/jpeg", 0.86);
      };
      img.onerror = function () { URL.revokeObjectURL(u); no(); };
      img.src = u;
    });
  }
  if (P) {
    P.bio.addEventListener("input", counted);
    P.name.addEventListener("input", function () { if (!P.av.querySelector("img")) face(); });
    P.file.addEventListener("change", function () {
      var f = P.file.files[0]; P.file.value = ""; if (!f) return;
      square(f).then(function (b) {
        if (P.url) URL.revokeObjectURL(P.url);
        P.blob = b; P.url = URL.createObjectURL(b); face(); note("profile", "Save to keep the new photo.");
      }, function () { note("profile", "That file is not a picture we can read. Try a JPEG or a PNG."); });
    });
  }
  function storage(method, s, body) {
    var h = { apikey: KEY, Authorization: "Bearer " + s.access_token }; if (body) { h["Content-Type"] = "image/jpeg"; h["x-upsert"] = "true"; h["Cache-Control"] = "max-age=31536000"; }
    return fetch(API + "/storage/v1/object/avatars/" + P.mine.file, { method: method, headers: h, body: body }).then(function (r) { return r.ok; }, function () { return false; });
  }
  function saveProfile() {
    if (!P.mine) return;
    var name = P.name.value.trim();
    if (!name) { note("profile", "Choose a public name first."); P.name.focus(); return; }
    P.save.disabled = true; note("profile", "");
    var stop = function (text) { P.save.disabled = false; note("profile", text); };
    fresh().then(function (s) {
      // the name first (it is what the rest hangs from), then the photo's file, then the words
      var named = name === P.mine.handle ? Promise.resolve({ ok: true, j: { ok: true } }) : rpc("league_set_handle", { h: name }, s);
      return named.then(function (a) {
        if (!a.ok || !a.j.ok) { stop(PWHY[a.j && a.j.error] || fail(a, "That name did not work. Try another.")); if (a.j && a.j.error) P.name.focus(); return; }
        P.mine.handle = name;
        var sentPhoto = P.blob ? storage("POST", s, P.blob) : P.blob === null ? storage("DELETE", s).then(function () { return true; }) : Promise.resolve(true);
        return sentPhoto.then(function (ok) {
          if (!ok) return stop("The photo could not be sent. Try again.");
          return rpc("profile_save", { bio: P.bio.value, linkedin: P.ln.value.trim(), photo: P.blob ? true : P.blob === null ? false : null }, s).then(function (b) {
            if (!b.ok || !b.j.ok) { stop(PWHY[b.j && b.j.error] || fail(b, "That did not work. Try again.")); if (b.j && b.j.error === "linkedin") P.ln.focus(); return; }
            P.mine.bio = b.j.bio; P.mine.ln = b.j.ln; P.mine.p = b.j.p; P.blob = undefined;
            P.bio.value = b.j.bio || ""; P.ln.value = (b.j.ln || "").replace(/^https:\/\/www\./, ""); counted(); face();
            stop("Saved.");
          });
        });
      });
    }, function () { signedOut(); });
  }

  function signedOut(text) { save(null); note("signin", text || ""); show("signin", true); }
  function sent(email, kind) {
    pending = { email: email, kind: kind };
    root.querySelector('[data-view="sent"] [data-email]').textContent = email; root.querySelector("[data-why]").textContent = WHY[kind];
    note("sent", ""); show("sent", false); title.focus();
  }

  // A token that still has a minute to run, renewed with the refresh token when it has not.
  function fresh() {
    var s = load(); if (!s) return Promise.reject();
    if (s.expires_at - 60 > Date.now() / 1000) return Promise.resolve(s);
    return ask("/auth/v1/token?grant_type=refresh_token", { refresh_token: s.refresh_token }).then(function (a) {
      if (!a.ok) { if (a.status && a.status < 500) save(null); throw 0; }
      s = session(a.j, s.email); save(s); return s;
    });
  }

  var SUBMIT = {
    signin: function (v, done) {
      ask("/auth/v1/token?grant_type=password", { email: v.email, password: v.password }).then(function (a) {
        if (a.ok) { var s = session(a.j, v.email); save(s); done(); return account(s, true); }
        done(a.j.error_code === "email_not_confirmed" ? "Confirm your address first: open the link we sent you." : fail(a, "Wrong email or password."));
      });
    },
    create: function (v, done) {
      ask("/auth/v1/signup" + BACK, { email: v.email, password: v.password }).then(function (a) {
        if (!a.ok) return done(a.j.error_code === "weak_password" ? "Choose a longer password: at least 8 characters." : fail(a, "That did not work. Check the address and try again."));
        done();
        // with the address still to confirm there is no session yet, only the email on its way
        if (a.j.access_token) { var s = session(a.j, v.email); save(s); account(s, true); } else sent(v.email, "signup");
      });
    },
    forgot: function (v, done) {
      ask("/auth/v1/recover" + BACK, { email: v.email }).then(function (a) {
        if (!a.ok) return done(fail(a, "That did not work. Check the address and try again."));
        done(); sent(v.email, "recovery");
      });
    },
    newpw: function (v, done) {
      fresh().then(function (s) {
        return ask("/auth/v1/user", { password: v.password }, s.access_token, "PUT").then(function (a) {
          if (a.ok) { done(); return account(s, true); }
          done(a.j.error_code === "same_password" ? "That is your current password. Choose another." : fail(a, "That did not work. Try again."));
        });
      }, function () { done(); signedOut("That link has expired. Ask for a new one."); });
    }
  };
  root.addEventListener("submit", function (e) {
    var form = e.target, kind = form.getAttribute("data-form");
    if (kind === "profile") { e.preventDefault(); return saveProfile(); }
    if (!SUBMIT[kind]) return;
    e.preventDefault();
    var v = {}, bad = null, btn = form.querySelector("button");
    [].forEach.call(form.querySelectorAll("input"), function (i) { v[i.name] = i.type === "email" ? i.value.trim() : i.value; if (!bad && !i.checkValidity()) bad = i; });
    if (bad) {
      note(kind, bad.type === "email" ? "Enter your email address." : bad.validity.valueMissing ? "Enter your password." : "Use at least " + MIN + " characters.");
      bad.focus(); return;
    }
    btn.disabled = true; note(kind, "");
    SUBMIT[kind](v, function (msg) { btn.disabled = false; if (msg) note(kind, msg); else [].forEach.call(form.querySelectorAll("[type=password]"), function (i) { i.value = ""; }); });
  });

  root.addEventListener("click", function (e) {
    var g = e.target.closest("[data-go]"); if (g) return go(g.getAttribute("data-go"));
    var b = e.target.closest("[data-act]"), act = b && b.getAttribute("data-act"); if (!act) return;
    if (act === "photo") return P.file.click();
    if (act === "nophoto") { P.blob = null; face(); note("profile", "Save to remove the photo."); return P.form.querySelector(".acct-pic").focus(); }
    b.disabled = true;
    if (act === "again") {
      (pending.kind === "signup" ? ask("/auth/v1/resend" + BACK, { type: "signup", email: pending.email }) : ask("/auth/v1/recover" + BACK, { email: pending.email }))
        .then(function (a) { b.disabled = false; note("sent", a.ok ? "Sent again." : fail(a, "That did not work. Try again in a minute.")); });
    }
    if (act === "out") {
      fresh().then(function (s) { return call("/auth/v1/logout?scope=local", {}, s.access_token); }).then(null, function () { }).then(function () { b.disabled = false; signedOut(); });
    }
    if (act === "delete") {
      fresh().then(function (s) {
        // the photo's file goes first: once the account is gone nobody may remove it
        return rpc("profile_mine", {}, s).then(function (m) {
          if (!(m.ok && m.j && m.j.p)) return;
          return fetch(API + "/storage/v1/object/avatars/" + m.j.file, { method: "DELETE", headers: { apikey: KEY, Authorization: "Bearer " + s.access_token } }).then(null, function () { });
        }).then(function () { return ask("/rest/v1/rpc/delete_account", {}, s.access_token); });
      }).then(function (a) {
        b.disabled = false;
        if (a.ok) signedOut("Your account has been deleted.");
        else note("delete", fail(a, "We could not delete it. Write to andramarkets@gmail.com and we will."));
      }, function () { b.disabled = false; signedOut(); });
    }
  });
  del.addEventListener("click", function () { go("delete"); title.focus(); });

  // Arriving from an emailed link (confirming the address, or a new password): the session is in the address, after the #.
  var hash = new URLSearchParams(location.hash.slice(1));
  if (hash.get("access_token") || hash.get("error")) history.replaceState(null, "", location.pathname);
  if (hash.get("access_token")) {
    var s = session({ access_token: hash.get("access_token"), refresh_token: hash.get("refresh_token"), expires_in: +hash.get("expires_in") });
    ask("/auth/v1/user", undefined, s.access_token).then(function (a) {
      if (!a.ok) return signedOut("That link did not work. Ask for a new one.");
      s.email = a.j.email; save(s);
      if (hash.get("type") === "recovery") { root.querySelector('[data-view="account"] [data-email]').textContent = s.email; go("newpw"); } else account(s, true);
    });
  } else if (hash.get("error")) {
    signedOut("That link has expired or was already used. Ask for a new one.");
  } else if (load()) {
    account(load());
    fresh().then(function (s2) { account(s2); }, function () { if (!load()) signedOut(); });
  } else show("signin");
})();
