/* Andra Markets accounts (account/): an email address and a password. Create an account (the
   address is confirmed with a link sent by email), sign in, reset a forgotten password, the
   account screen, sign out and delete. The accounts are kept by Supabase Auth; this file talks
   to its API directly (no library). The session stays in this browser (localStorage,
   andra-session): the page's head reads it before the first paint to say "Your account" in the header. */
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
    newpw: "Choose a new password.", account: "Your account", settings: "Settings.", setup: "Set up your profile.", "delete": "Delete your account?" };
  // the line under each form, until a message takes its place
  var HELP = { signin: "", create: "At least 8 characters.", forgot: "We email you a link to choose a new one.", sent: "", newpw: "At least 8 characters.", "delete": "" };
  var WHY = { signup: "Open it to confirm your address.", recovery: "Open it to choose a new password." };

  var WIDE = matchMedia("(min-width:900px) and (min-height:600px)");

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
    del.hidden = true; html.classList.add("acct-ready");  // Delete my account is a row of Settings, Sign-in
    // Settings has the most on it: its horizon sits lower, at the foot of the page (assets/horizon.js)
    // (so does "Your account" where its names are one column, account.css)
    html.classList.toggle("acct-hub", view === "account");
    if (view === "account" && window.AndraRibbon && load()) window.AndraRibbon(load().access_token);
    var low = view === "settings" || view === "setup" || (view === "account" && !WIDE.matches);
    if (low !== html.classList.contains("acct-low")) { html.classList.toggle("acct-low", low); scrollTo(0, 0); if (window.AndraHorizon) window.AndraHorizon.draw(); }
    if (focus) { var f = root.querySelector('[data-view="' + view + '"] input'); (f || title).focus(); }
  }
  if (WIDE.addEventListener) WIDE.addEventListener("change", function () { if (html.classList.contains("acct-hub")) show("account"); });
  function go(view) { if (view in HELP) note(view, HELP[view]); if (view === "settings") return settings(); show(view, true); }
  function account(s, focus) { root.querySelector('[data-view="account"] [data-email]').textContent = s.name || s.email; show("account", false); if (focus) title.focus(); name(s); monitor(s); }
  // The reader's public name (the one of the leagues and the Forum) stands under the headline; the
  // email address only until one is chosen. Kept with the session so it is there at the first paint.
  function name(s) {
    ask("/rest/v1/rpc/account_name", {}, s.access_token).then(function (a) {
      if (!a.ok) return;
      var n = typeof a.j === "string" ? a.j : "", cur = load();
      if (cur && cur.access_token === s.access_token && (cur.name || "") !== n) { cur.name = n; save(cur); }
      s.name = n;
      root.querySelector('[data-view="account"] [data-email]').textContent = n || s.email;
    });
  }
  // The Portfolio monitor is a closed preview (docs/monitor.sql): its name shows only to the accounts its function
  // answers. The answer is kept with the session, so the name is there at the first paint.
  function monitor(s) {
    var el = root.querySelector("[data-monitor]"); el.hidden = !s.monitor;
    ask("/functions/v1/monitor", { action: "state" }, s.access_token).then(function (a) {
      if (!a.ok && a.status !== 403) return;
      var cur = load(); if (!cur || cur.access_token !== s.access_token) return;
      el.hidden = !a.ok;
      if (!!cur.monitor !== a.ok) { cur.monitor = a.ok; save(cur); }
    });
  }
  // ---------------------------------------------------------------- "Settings."
  // Four parts chosen by words under the headline (owner-approved mock, 9 Dec 2026: docs/proposals/account-settings.html):
  // Profile (what the forum shows of the reader, kept by docs/forum.sql: profile_mine, profile_save), Sign-in
  // (email, password and sessions, which are Supabase Auth's), Privacy (what the card shows, and to whom) and Your
  // data (profile_export, saved as a file). The photo is cut to a square of 256px here, in the browser, and sent
  // to the public bucket "avatars" under the reader's own file name on Save.
  var V = root.querySelector('[data-view="settings"]'), P = null;
  if (V) P = { form: V.querySelector('[data-form="profile"]'), av: V.querySelector("[data-av]"), meta: V.querySelector("[data-meta]"), no: V.querySelector('[data-act="nophoto"]'),
    file: V.querySelector("[data-file]"), back: V.querySelector("[data-back]"), parts: V.querySelector("[data-parts]"), mine: null, blob: undefined, url: "", part: "profile" };
  var DIV = ["", "Andra", "Gallop", "Canter", "Trot", "Walk"], PUBLIC = "Public: anyone in the forum can see your photo, name and what you write here.";
  var AIM = ["", "investment banking", "sales and trading", "asset management and research", "quant", "hedge funds"];
  var STAGE = ["", "Student", "Intern", "Analyst or associate", "Changing career", "Here for the markets"];
  var TRACK = { ib: "investment banking", st: "sales and trading", am: "asset management", pe: "private equity", quant: "quant", fit: "fit" };
  var PWHY = { signin: "Sign in again.", shut: "You were shut out of the forum, so your profile cannot be changed.", "long": "That is too long.",
    linkedin: "Use your LinkedIn address: linkedin.com/in/your-name.", photo: "The photo did not arrive. Choose it again.",
    shape: "A name is 3 to 20 letters, numbers, dots or underscores.", taken: "That name is taken. Try another." };
  function rpc(name, args, s) { return ask("/rest/v1/rpc/" + name, args || {}, s.access_token); }
  function fld(n) { return P.form.elements[n]; }
  function say(part, text) { var n = root.querySelector('[data-note="' + part + '"]'); if (n) n.textContent = text; }
  function photoSrc() {
    return P.blob ? P.url : P.blob === undefined && P.mine && typeof P.mine.p === "string" && /^[0-9a-f-]{36}\.jpg\?v=\d{1,12}$/.test(P.mine.p) ? API + "/storage/v1/object/public/avatars/" + P.mine.p : "";
  }
  function since(m) { return m.since ? "member since " + new Date(m.since + "T12:00:00").toLocaleDateString("en-GB", { month: "short", year: "numeric" }) : "new here"; }
  // where the reader is, as one line of the card: "IE University · Madrid · Student, aiming for sales and trading"
  function place(org, city, stage, aim) {
    var way = STAGE[stage] ? STAGE[stage] + (AIM[aim] ? ", aiming for " + AIM[aim] : "") : AIM[aim] ? "Aiming for " + AIM[aim] : "";
    return [org, city, way].filter(Boolean).join(" · ");
  }
  // the photo wherever it shows, the counts, and the card at the right as it is being written
  function paint() {
    var src = photoSrc(), name = fld("handle").value.trim(), letter = (name.replace(/^[^A-Za-z0-9]+/, "").charAt(0) || "?").toUpperCase();
    [P.av, V.querySelector('[data-see="av"]'), V.querySelector('[data-see="av2"]')].forEach(function (el) {
      el.textContent = "";
      if (src) { var i = new Image(); i.alt = ""; i.src = src; el.appendChild(i); } else el.textContent = letter;
    });
    P.no.hidden = !src;
    var m = P.mine || {}, see = function (k, t) { V.querySelector('[data-see="' + k + '"]').textContent = t; };
    see("name", name || "your name"); see("name2", name || "Your name"); see("div", DIV[m.d] || "Walk");
    see("meta", (DIV[m.d] || "Walk") + " · " + since(m));
    see("hl", fld("headline").value.trim()); see("at", place(fld("org").value.trim(), fld("city").value.trim(), +fld("stage").value, +fld("aim").value));
    see("bio", fld("bio").value.trim());
    V.querySelector('[data-see="ln"]').hidden = !fld("linkedin").value.trim();
    see("msgs", ((m.n && m.n.msgs) || 0).toLocaleString("en-US")); see("rx", ((m.n && m.n.rx) || 0).toLocaleString("en-US")); see("d", DIV[m.d] || "–");
    V.querySelector('[data-count="headline"]').textContent = fld("headline").value.length + " / 80";
    V.querySelector('[data-count="bio"]').textContent = fld("bio").value.length + " / 500";
    // the description's field as tall as what is written in it
    var b = fld("bio"); b.style.height = "auto"; b.style.height = b.scrollHeight + "px";
  }
  // everything the screen shows of the reader, from what the database answered
  function fill(m) {
    P.mine = m;
    fld("handle").value = m.handle || ""; fld("headline").value = m.hl || ""; fld("org").value = m.org || ""; fld("city").value = m.city || "";
    fld("aim").value = m.aim || 0; fld("stage").value = m.stage || 0; fld("bio").value = m.bio || ""; fld("linkedin").value = (m.ln || "").replace(/^https:\/\/www\./, "");
    P.meta.textContent = m.handle ? (DIV[m.d] || "") + " · " + since(m) : "The name you will be known by";
    [].forEach.call(V.querySelectorAll(".acct-sw"), function (g) {
      var k = g.getAttribute("data-key"), on = k === "signed" ? !m.signed : !!m[k];
      [].forEach.call(g.children, function (b) { b.setAttribute("aria-pressed", (b.getAttribute("data-val") === "1") === on); });
    });
    if (m.dv) V.querySelector("[data-dv]").textContent = m.dv.name + (m.dv.pct ? ", " + m.dv.pct + "% match." : ".");
    if (m.iv) V.querySelector("[data-iv]").textContent = Math.round(m.iv.score) + "%, " + (TRACK[m.iv.track] || "mock interview") + ".";
    var n = m.n || {}, num = function (k, v) { V.querySelector('[data-n="' + k + '"]').textContent = Number(v || 0).toLocaleString("en-US"); };
    num("forum", (n.msgs || 0) + (n.rx || 0)); num("sessions", n.sessions); num("interviews", n.interviews); num("division", m.dv ? 1 : 0);
    paint();
  }
  function part(name) {
    P.part = name;
    [].forEach.call(P.parts.children, function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-part") === name); });
    [].forEach.call(V.querySelectorAll("[data-part-view]"), function (s) { s.hidden = s.getAttribute("data-part-view") !== name; });
    if (name === "profile") paint();
  }
  function settings() {
    P.blob = undefined;
    ["profile", "signin", "privacy", "data"].forEach(function (k) { say(k, k === "profile" ? PUBLIC : ""); });
    [].forEach.call(V.querySelectorAll("[data-open]"), function (b) { opened(b, false); });
    var s0 = load(); [].forEach.call(V.querySelectorAll("[data-email]"), function (e) { e.textContent = s0 ? s0.email : ""; });
    part("profile"); V.classList.add("is-loading");
    return fresh().then(function (s) {
      return rpc("profile_mine", {}, s).then(function (a) {
        show("settings", false); title.textContent = TITLES.settings; title.focus();
        V.classList.remove("is-loading");
        if (!a.ok || !a.j || !a.j.file) { P.mine = null; say("profile", a.status === 404 ? "Profiles are not open yet." : fail(a, "We could not open your settings. Try again.")); return; }
        fill(a.j);
      });
    }, function () { signedOut(); });
  }
  // After signing in: a reader with no public name yet is asked once, in this browser, to set up their profile.
  function welcome(s) {
    var KEY2 = "andra-setup";
    try { if (localStorage.getItem(KEY2)) return; } catch (e) { return; }
    rpc("profile_mine", {}, s).then(function (a) {
      if (!a.ok || !a.j || !a.j.file || a.j.handle) return;
      try { localStorage.setItem(KEY2, "1"); } catch (e) { /* private mode */ }
      if (!root.querySelector('[data-view="account"]').hidden) setup(a.j);
    });
  }
  // Setting up, step by step (owner-approved mock, 9 Dec 2026: docs/proposals/account-setup.html): four questions
  // and a last screen. Each step is kept as it is left with Continue; Skip leaves it as it was.
  var U = root.querySelector('[data-view="setup"]'), UT = ["", "Choose your name.", "Where are you now?", "What are you aiming for?", "Say something about you.", "You are set."], un = 1;
  function uf(k) { return U.querySelector('[data-up-f="' + k + '"]'); }
  function ub(k) { return U.querySelector('[data-up="' + k + '"]'); }
  function upick(k) { var b = U.querySelector('[data-pick="' + k + '"] [aria-pressed="true"]'); return b ? +b.getAttribute("data-val") : 0; }
  function upaint() {
    var src = photoSrc(), name = uf("handle").value.trim(), letter = (name.replace(/^[^A-Za-z0-9]+/, "").charAt(0) || "?").toUpperCase(), m = P.mine || {};
    [].forEach.call(U.querySelectorAll("[data-up-av]"), function (el) {
      el.textContent = ""; if (src) { var i = new Image(); i.alt = ""; i.src = src; el.appendChild(i); } else el.textContent = letter;
    });
    U.querySelector('[data-up-n="headline"]').textContent = uf("headline").value.length + " / 80";
    U.querySelector('[data-up-n="bio"]').textContent = uf("bio").value.length + " / 500";
    var b = uf("bio"); b.style.height = "auto"; b.style.height = b.scrollHeight + "px";
    var see = function (k, t) { U.querySelector('[data-up-see="' + k + '"]').textContent = t; };
    see("name", m.handle || name); see("meta", (DIV[m.d] || "Walk") + " · " + since(m)); see("hl", m.hl || "");
    see("at", place(m.org || "", m.city || "", m.stage || 0, m.aim || 0)); see("bio", m.bio || "");
  }
  function ustep(n) {
    un = n; title.textContent = UT[n]; say("setup", "");
    [].forEach.call(U.querySelectorAll("[data-step]"), function (x) { x.hidden = +x.getAttribute("data-step") !== n; });
    U.querySelector("[data-bar]").style.setProperty("--at", (n < 5 ? n * 25 - 12.5 : 100) + "%");
    U.querySelector("[data-count-step]").textContent = n < 5 ? "Step " + n + " of 4" : "Done";
    ub("back").style.visibility = n > 1 && n < 5 ? "visible" : "hidden";
    ub("skip").textContent = n === 1 ? "Not now" : n < 5 ? "Skip" : "Your account";
    U.querySelector("[data-up-go]").textContent = n < 4 ? "Continue" : n === 4 ? "Finish" : "Open the forum";
    upaint(); scrollTo(0, 0); title.focus();
  }
  function setup(m) {
    P.mine = m; P.blob = undefined;
    ["handle", "org", "city", "headline", "bio"].forEach(function (k) { uf(k).value = m[k === "headline" ? "hl" : k] || ""; });
    uf("linkedin").value = (m.ln || "").replace(/^https:\/\/www\./, "");
    ["stage", "aim"].forEach(function (k) { [].forEach.call(U.querySelector('[data-pick="' + k + '"]').children, function (b) { b.setAttribute("aria-pressed", +b.getAttribute("data-val") === (m[k] || 0)); }); });
    show("setup", false); ustep(1);
  }
  // what a step keeps, then the next one
  function ukeep() {
    var go = ub("go"), n = un, stop = function (text, at) { go.disabled = false; say("setup", text); if (at) at.focus(); };
    if (n === 5) { location.href = "../forum/"; return; }
    var name = uf("handle").value.trim();
    if (n === 1 && !name) return stop("Choose a public name first.", uf("handle"));
    go.disabled = true; say("setup", "");
    var p = n === 2 ? { org: uf("org").value, city: uf("city").value, stage: upick("stage") } : n === 3 ? { aim: upick("aim") } :
      n === 4 ? { headline: uf("headline").value, bio: uf("bio").value, linkedin: uf("linkedin").value.trim() } : null;
    fresh().then(function (s) {
      var first = n !== 1 || name === P.mine.handle ? Promise.resolve({ ok: true, j: { ok: true } }) : rpc("league_set_handle", { h: name }, s);
      return first.then(function (a) {
        if (!a.ok || !a.j.ok) return stop(PWHY[a.j && a.j.error] || fail(a, "That name did not work. Try another."), uf("handle"));
        if (n === 1) P.mine.handle = name;
        var sent = n === 1 && P.blob ? storage("POST", s, P.blob) : Promise.resolve(true);
        return sent.then(function (ok) {
          if (!ok) return stop("The photo could not be sent. Try again.");
          if (n === 1) p = P.blob ? { photo: true } : null;
          return (p ? rpc("profile_save", { p: p }, s) : Promise.resolve({ ok: true, j: Object.assign({ ok: true }, P.mine) })).then(function (b) {
            if (!b.ok || !b.j.ok) return stop(PWHY[b.j && b.j.error] || fail(b, "That did not work. Try again."), b.j && b.j.error === "linkedin" ? uf("linkedin") : null);
            P.mine = b.j; P.blob = undefined; go.disabled = false; ustep(n + 1);
          });
        });
      });
    }, function () { signedOut(); });
  }
  if (U) {
    U.addEventListener("input", function () { say("setup", ""); upaint(); });
    U.addEventListener("keydown", function (e) { if (e.key === "Enter" && e.target.tagName === "INPUT") { e.preventDefault(); ukeep(); } });
    U.addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return;
      if (b.parentNode.hasAttribute("data-pick")) { var was = b.getAttribute("aria-pressed") === "true"; [].forEach.call(b.parentNode.children, function (x) { x.setAttribute("aria-pressed", x === b && !was); }); return; }
      var k = b.getAttribute("data-up");
      if (k === "photo") { P.file.click(); }
      else if (k === "go") ukeep();
      else if (k === "back") ustep(un - 1);
      else if (k === "skip") { if (un === 1 || un === 5) { var s = load(); if (s) account(s, true); else signedOut(); } else ustep(un + 1); }
    });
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
  function storage(method, s, body) {
    var h = { apikey: KEY, Authorization: "Bearer " + s.access_token }; if (body) { h["Content-Type"] = "image/jpeg"; h["x-upsert"] = "true"; h["Cache-Control"] = "max-age=31536000"; }
    return fetch(API + "/storage/v1/object/avatars/" + P.mine.file, { method: method, headers: h, body: body }).then(function (r) { return r.ok; }, function () { return false; });
  }
  function saveProfile() {
    if (!P.mine) return;
    var name = fld("handle").value.trim(), btn = P.form.querySelector('[type="submit"]');
    if (!name) { say("profile", "Choose a public name first."); fld("handle").focus(); return; }
    btn.disabled = true; say("profile", "");
    var stop = function (text) { btn.disabled = false; say("profile", text); };
    fresh().then(function (s) {
      // the name first (it is what the rest hangs from), then the photo's file, then the words
      var named = name === P.mine.handle ? Promise.resolve({ ok: true, j: { ok: true } }) : rpc("league_set_handle", { h: name }, s);
      return named.then(function (a) {
        if (!a.ok || !a.j.ok) { stop(PWHY[a.j && a.j.error] || fail(a, "That name did not work. Try another.")); if (a.j && a.j.error) fld("handle").focus(); return; }
        P.mine.handle = name;
        var sentPhoto = P.blob ? storage("POST", s, P.blob) : P.blob === null ? storage("DELETE", s).then(function () { return true; }) : Promise.resolve(true);
        return sentPhoto.then(function (ok) {
          if (!ok) return stop("The photo could not be sent. Try again.");
          var p = { headline: fld("headline").value, org: fld("org").value, city: fld("city").value, aim: +fld("aim").value, stage: +fld("stage").value,
            bio: fld("bio").value, linkedin: fld("linkedin").value.trim() };
          if (P.blob !== undefined) p.photo = !!P.blob;
          return rpc("profile_save", { p: p }, s).then(function (b) {
            if (!b.ok || !b.j.ok) { stop(PWHY[b.j && b.j.error] || fail(b, "That did not work. Try again.")); if (b.j && b.j.error === "linkedin") fld("linkedin").focus(); return; }
            P.blob = undefined; fill(b.j);
            stop("Saved.");
          });
        });
      });
    }, function () { signedOut(); });
  }
  function opened(btn, open) {
    var f = btn.parentNode.querySelector(".acct-open"); f.hidden = !open; btn.setAttribute("aria-expanded", open); btn.textContent = open ? "Close" : "Change";
    if (open) f.querySelector("input").focus(); else [].forEach.call(f.querySelectorAll("input"), function (i) { i.value = ""; });
  }
  // The reader's password, checked by signing in with it again; the session it gives replaces the old one.
  function proven(password) {
    var s = load(); if (!s) return Promise.resolve(null);
    return ask("/auth/v1/token?grant_type=password", { email: s.email, password: password }).then(function (a) {
      if (!a.ok) return { error: fail(a, "That is not your password.") };
      var n = session(a.j, s.email); save(n); return n;
    });
  }
  var SIGNIN = {
    email: function (v, done) {
      proven(v.password).then(function (s) {
        if (!s) return signedOut(); if (s.error) return done(s.error);
        ask("/auth/v1/user" + BACK, { email: v.email }, s.access_token, "PUT").then(function (a) {
          done(a.ok ? "We sent a link to " + v.email + ". Open it to confirm the new address." : a.j.error_code === "email_exists" ? "That address already has an account." : fail(a, "That did not work. Check the address and try again."), a.ok);
        });
      });
    },
    password: function (v, done) {
      proven(v.password).then(function (s) {
        if (!s) return signedOut(); if (s.error) return done(s.error);
        ask("/auth/v1/user", { password: v.next }, s.access_token, "PUT").then(function (a) {
          done(a.ok ? "Your password has been changed." : a.j.error_code === "same_password" ? "That is your current password. Choose another." : a.j.error_code === "weak_password" ? "Choose a longer password: at least 8 characters." : fail(a, "That did not work. Try again."), a.ok);
        });
      });
    }
  };
  if (P) {
    P.form.addEventListener("input", function (e) { if (e.target !== P.file) paint(); });
    P.form.addEventListener("change", paint);
    P.file.addEventListener("change", function () {
      var f = P.file.files[0]; P.file.value = ""; if (!f) return;
      square(f).then(function (b) {
        if (P.url) URL.revokeObjectURL(P.url);
        P.blob = b; P.url = URL.createObjectURL(b);
        if (U && !U.hidden) return upaint();
        paint(); say("profile", "Save to keep the new photo.");
      }, function () { say(U && !U.hidden ? "setup" : "profile", "That file is not a picture we can read. Try a JPEG or a PNG."); });
    });
    V.addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return;
      if (b.hasAttribute("data-part")) return part(b.getAttribute("data-part"));
      if (b.hasAttribute("data-open")) return opened(b, b.getAttribute("aria-expanded") !== "true");
      // a word of Privacy: it is kept at once
      var g = b.closest(".acct-sw");
      if (g && P.mine && b.getAttribute("aria-pressed") !== "true") {
        var k = g.getAttribute("data-key"), on = b.getAttribute("data-val") === "1", p = {}; p[k] = k === "signed" ? !on : on;
        [].forEach.call(g.children, function (x) { x.setAttribute("aria-pressed", x === b); });
        say("privacy", "");
        fresh().then(function (s) { return rpc("profile_save", { p: p }, s); }).then(function (a) {
          if (a.ok && a.j.ok) { P.mine = a.j; say("privacy", "Saved."); }
          else { [].forEach.call(g.children, function (x) { x.setAttribute("aria-pressed", x !== b); }); say("privacy", PWHY[a.j && a.j.error] || fail(a, "That did not work. Try again.")); }
        }, function () { signedOut(); });
      }
    });
    V.addEventListener("submit", function (e) {
      var form = e.target, kind = form.getAttribute("data-form"); if (!SIGNIN[kind]) return;
      e.preventDefault(); e.stopPropagation();
      var v = {}, bad = null, btn = form.querySelector(".go");
      [].forEach.call(form.querySelectorAll("input"), function (i) { v[i.name] = i.type === "email" ? i.value.trim() : i.value; if (!bad && !i.checkValidity()) bad = i; });
      if (bad) { say("signin", bad.type === "email" ? "Enter the new email address." : bad.validity.valueMissing ? "Enter your password." : "Use at least " + MIN + " characters."); bad.focus(); return; }
      btn.disabled = true; say("signin", "");
      SIGNIN[kind](v, function (msg, ok) { btn.disabled = false; say("signin", msg); if (ok) opened(form.parentNode.querySelector("[data-open]"), false); });
    });
  }
  // Your data: everything the account keeps, as one file made here
  function exported(b) {
    say("data", "");
    fresh().then(function (s) { return rpc("profile_export", {}, s); }).then(function (a) {
      b.disabled = false;
      if (!a.ok || !a.j || !a.j.account) return say("data", fail(a, "We could not gather it. Try again."));
      var u = URL.createObjectURL(new Blob([JSON.stringify(a.j, null, 2)], { type: "application/json" })), l = document.createElement("a");
      l.href = u; l.download = "andra-markets-your-data.json"; document.body.appendChild(l); l.click(); l.remove();
      setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
      say("data", "Saved as andra-markets-your-data.json.");
    }, function () { b.disabled = false; signedOut(); });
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
        if (a.ok) { var s = session(a.j, v.email); save(s); done(); account(s, true); return welcome(s); }
        done(a.j.error_code === "email_not_confirmed" ? "Confirm your address first: open the link we sent you." : fail(a, "Wrong email or password."));
      });
    },
    create: function (v, done) {
      ask("/auth/v1/signup" + BACK, { email: v.email, password: v.password }).then(function (a) {
        if (!a.ok) return done(a.j.error_code === "weak_password" ? "Choose a longer password: at least 8 characters." : fail(a, "That did not work. Check the address and try again."));
        done();
        // with the address still to confirm there is no session yet, only the email on its way
        if (a.j.access_token) { var s = session(a.j, v.email); save(s); account(s, true); welcome(s); } else sent(v.email, "signup");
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
    if (kind === "email" || kind === "password") return;  // Settings, Sign-in: its own handler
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
    if (act === "nophoto") { P.blob = null; paint(); say("profile", "Save to remove the photo."); return P.form.querySelector(".acct-pic").focus(); }
    b.disabled = true;
    if (act === "export") return exported(b);
    if (act === "outall") {
      fresh().then(function (s) { return call("/auth/v1/logout?scope=global", {}, s.access_token); }).then(null, function () { }).then(function () { b.disabled = false; signedOut("You are signed out everywhere."); });
    }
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
      if (hash.get("type") === "recovery") { root.querySelector('[data-view="account"] [data-email]').textContent = s.email; go("newpw"); } else { account(s, true); welcome(s); }
    });
  } else if (hash.get("error")) {
    signedOut("That link has expired or was already used. Ask for a new one.");
  } else if (load()) {
    account(load());
    fresh().then(function (s2) { account(s2); }, function () { if (!load()) signedOut(); });
  } else show("signin");
})();
