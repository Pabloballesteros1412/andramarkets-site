// The cookie notice (owner-approved mock, 2 Dec 2026): a line at the foot of the screen with
// Accept, Decline and Choose, and the screen "Cookies." that Choose and "Cookie settings" open.
// Nothing that may keep cookies of another company is loaded until its line is on:
//   tv     TradingView's widgets (assets/markets.js, assets/connections.js)
//   stats  Google Analytics, only when the build names a property (<body data-ga>)
// The answer is kept in local storage (andra-consent) and asked again after a year.
//   AndraConsent.has("tv")    whether a line is on
//   AndraConsent.open()       open the screen
// "andra-consent" is fired on document each time the answer changes. THEME_BOOT in
// tools/build_site.py reads the same note before the first paint (html.ck-tv).
(function () {
  "use strict";
  var KEY = "andra-consent", YEAR = 365 * 864e5;
  var root = document.documentElement, body = document.body;
  var base = body.getAttribute("data-base") || "";
  var GA = body.getAttribute("data-ga") || "";
  var ARROW = '<svg viewBox="0 0 64 10" aria-hidden="true"><path d="M0 5h62M57 1l5 4-5 4" fill="none" stroke="currentColor" stroke-width="1"/></svg>';
  // [key, name, what it is]: the lines a reader can turn on and off.
  var LINES = [["tv", "Live quotes", "TradingView's quotes and charts, which may set TradingView's own cookies."]];
  if (GA) LINES.push(["stats", "Measurement", "Google Analytics: which pages are read and how readers arrive."]);

  function read() {
    try {
      var c = JSON.parse(localStorage.getItem(KEY));
      if (c && typeof c === "object" && Date.now() - c.at < YEAR) return c;
    } catch (e) {}
    return null;
  }
  var choice = read();
  function has(k) { return !!(choice && choice[k]); }

  function analytics() {
    if (!GA || !has("stats") || window.gtag) return;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag("consent", "default", { analytics_storage: "granted", ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" });
    window.gtag("js", new Date());
    window.gtag("config", GA);
    var s = document.createElement("script");
    s.async = true;
    s.src = "https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(GA);
    document.head.appendChild(s);
  }

  function save(next) {
    var was = choice || {};
    next.at = Date.now();
    choice = next;
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch (e) {}
    // Something was turned off: its cookies go, and the page is loaded again without it.
    var off = LINES.some(function (l) { return was[l[0]] && !next[l[0]]; });
    if (was.stats && !next.stats) {
      document.cookie.split(";").forEach(function (c) {
        var n = c.split("=")[0].trim();
        if (/^_ga/.test(n)) [location.hostname, "." + location.hostname.replace(/^www\./, "")].forEach(function (d) {
          document.cookie = n + "=; Max-Age=0; path=/; domain=" + d;
        });
      });
    }
    if (off) { location.reload(); return; }
    root.classList.toggle("ck-tv", has("tv"));
    analytics();
    document.dispatchEvent(new CustomEvent("andra-consent"));
  }
  function all(on) {
    var next = {};
    LINES.forEach(function (l) { next[l[0]] = on ? 1 : 0; });
    save(next);
  }

  var style = document.createElement("style");
  style.textContent =
    ".ck,.cks{font-family:inherit;-webkit-font-smoothing:antialiased}" +
    // a long, low pane of frosted glass (owner-approved mock, 11 Dec 2026: docs/proposals/cookie-glass.css)
    ".ck{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:900;box-sizing:border-box;width:min(1280px,calc(100vw - 56px));display:flex;align-items:center;justify-content:space-between;gap:32px;" +
    "padding:12px 36px;isolation:isolate;overflow:hidden;border:1px solid rgba(255,255,255,.26);border-radius:999px;" +
    "background:linear-gradient(135deg,rgba(255,255,255,.17),rgba(255,255,255,.06) 46%,rgba(255,255,255,.10));" +
    "-webkit-backdrop-filter:blur(30px) saturate(1.6) brightness(1.4);backdrop-filter:blur(30px) saturate(1.6) brightness(1.4);" +
    "box-shadow:0 30px 80px rgba(0,0,0,.55),inset 0 1px 0 rgba(255,255,255,.38);animation:ck-in .6s ease both}" +
    ".ck::after{content:\"\";position:absolute;inset:0;z-index:-1;border-radius:inherit;pointer-events:none;background:radial-gradient(120% 90% at 0% 0%,rgba(255,255,255,.16),rgba(255,255,255,0) 55%)}" +
    // without the blur the pane would not hold its words over a page: a dark ground instead
    "@supports not ((backdrop-filter:blur(1px)) or (-webkit-backdrop-filter:blur(1px))){.ck{background:rgba(24,26,28,.94)}}" +
    ".ck--late{animation-delay:2.6s}" +
    "@keyframes ck-in{from{opacity:0}to{opacity:1}}" +
    ".ck p{flex:1 1 auto;margin:0;font-size:.9375rem;font-weight:300;line-height:1.5;color:rgba(242,243,243,.88)}" +
    ".ck a,.cks a{color:inherit;text-decoration:underline;text-decoration-color:rgba(242,243,243,.26);text-underline-offset:.22em}" +
    ".ck a{white-space:nowrap;text-decoration-color:rgba(242,243,243,.4)}" +
    ".ck div{flex:none;display:flex;align-items:center;gap:28px}" +
    ".ck button,.cks button{font:inherit;background:none;border:0;padding:0;margin:0;cursor:pointer;border-radius:0}" +
    ".ck__go{display:inline-flex;align-items:center;gap:14px;min-height:44px;font-size:.8125rem;font-weight:400;letter-spacing:.14em;text-transform:uppercase;color:#f2f3f3}" +
    ".ck__go svg{width:44px;height:10px;transition:transform .3s ease}.ck__go:hover svg{transform:translateX(8px)}" +
    ".ck__quiet{min-height:44px;font-size:1rem;font-weight:300;color:rgba(242,243,243,.7)}.ck__quiet:hover{color:#f2f3f3}" +
    ".ck button:focus-visible,.cks button:focus-visible{outline:2px solid #f2f3f3;outline-offset:3px}" +
    ".cks{position:fixed;inset:0;z-index:910;display:flex;flex-direction:column;padding:96px max(24px,var(--gut,24px)) 40px;overflow:auto;color:#f2f3f3}" +
    ".cks__in{width:min(720px,100%);margin:auto}" +
    ".cks h2{margin:0 0 14px;font-size:clamp(2rem,4.4vw,4rem);font-weight:700;line-height:1.05;letter-spacing:-.03em;color:#f2f3f3}" +
    ".cks__in>p{margin:0 0 34px;font-size:1rem;font-weight:300;line-height:1.5;color:#a3a8aa}" +
    ".cks ul{margin:0;padding:0;border-bottom:1px solid rgba(242,243,243,.10)}" +
    ".cks li{list-style:none;display:flex;justify-content:space-between;align-items:baseline;gap:24px;padding:18px 0;border-top:1px solid rgba(242,243,243,.10)}" +
    ".cks b{display:block;font-size:1rem;font-weight:400}" +
    ".cks li span{display:block;margin-top:4px;font-size:.875rem;font-weight:300;line-height:1.45;color:#a3a8aa}" +
    ".cks__sw{display:flex;gap:22px;white-space:nowrap;font-size:.9375rem;color:#74797c}" +
    ".cks__sw button{min-height:44px;color:#74797c;border-bottom:1px solid transparent}" +
    ".cks__sw button[aria-pressed=true]{color:#f2f3f3;border-bottom-color:#f2f3f3}" +
    ".cks__row{display:flex;margin-top:30px}" +
    // the screen stands on the space alone: the page under it is put away while it is open
    "html.ck-open,html.ck-open body{overflow:hidden}html.ck-open body>:not(.cks):not(.space){visibility:hidden}" +
    "@media(min-width:701px) and (max-width:1100px){.ck{flex-wrap:wrap;gap:4px 32px;padding:18px 28px 10px;border-radius:28px}}" +
    "@media(max-width:700px){.ck{left:10px;right:10px;bottom:max(10px,env(safe-area-inset-bottom));transform:none;width:auto;display:block;padding:14px 18px 4px;border-radius:22px}.ck p{font-size:.875rem;line-height:1.4}.ck div{margin-top:2px;gap:0 22px;justify-content:space-between}.ck__go{gap:10px}.ck__go svg{width:28px}.ck__quiet{font-size:.9375rem}.cks{padding-top:84px}.cks li{flex-direction:column;gap:6px}}" +
    "@media(prefers-reduced-motion:reduce){.ck{animation:none}.ck__go svg{transition:none}}";
  document.head.appendChild(style);

  var bar = null, sheet = null, back = null;
  function closeBar() { if (bar) { bar.remove(); bar = null; } }

  function ask() {
    if (bar) return;
    bar = document.createElement("div");
    // on the homepage the notice waits for the opening
    bar.className = "ck" + (document.querySelector(".rail") ? " ck--late" : "");
    bar.setAttribute("role", "region");
    bar.setAttribute("aria-label", "Cookies");
    bar.innerHTML = "<p>" + (GA ? "We use cookies to measure visits. " : "Andra Markets sets no cookies of its own. ") +
      "TradingView sets its own for the live quotes. <a href=\"" + base + "privacy/#storage\">Privacy and cookies</a></p>" +
      "<div><button type=\"button\" class=\"ck__go\" data-ck=\"yes\">Accept" + ARROW + "</button>" +
      "<button type=\"button\" class=\"ck__go\" data-ck=\"no\">Decline" + ARROW + "</button>" +
      "<button type=\"button\" class=\"ck__quiet\" data-ck=\"choose\">Choose</button></div>";
    bar.addEventListener("click", function (e) {
      var b = e.target.closest("[data-ck]");
      if (!b) return;
      var what = b.getAttribute("data-ck");
      if (what === "choose") return open();
      closeBar();
      all(what === "yes");
    });
    body.appendChild(bar);
  }

  function close() {
    if (!sheet) return;
    sheet.remove();
    sheet = null;
    root.classList.remove("ck-open");
    if (back && back.focus) back.focus();
    if (!choice) ask();
  }

  function open() {
    if (sheet) return;
    back = document.activeElement;
    closeBar();
    sheet = document.createElement("div");
    sheet.className = "cks";
    sheet.setAttribute("role", "dialog");
    sheet.setAttribute("aria-modal", "true");
    sheet.setAttribute("aria-labelledby", "cks-t");
    sheet.innerHTML = "<div class=\"cks__in\"><h2 id=\"cks-t\" tabindex=\"-1\">Cookies.</h2>" +
      "<p>Choose what Andra Markets may use on this device. You can change it at any time under Cookie settings, at the foot of any page. " +
      "<a href=\"" + base + "privacy/#storage\">Privacy and cookies</a></p><ul>" +
      "<li><div><b>Necessary</b><span>Your sign-in, your saved work and this choice. Kept in your browser, no cookies.</span></div><div class=\"cks__sw\">Always on</div></li>" +
      LINES.map(function (l) {
        var on = has(l[0]);
        return "<li><div><b>" + l[1] + "</b><span>" + l[2] + "</span></div><div class=\"cks__sw\" role=\"group\" aria-label=\"" + l[1] + "\" data-line=\"" + l[0] + "\">" +
          "<button type=\"button\" aria-pressed=\"" + on + "\">On</button><button type=\"button\" aria-pressed=\"" + !on + "\">Off</button></div></li>";
      }).join("") +
      "</ul><div class=\"cks__row\"><button type=\"button\" class=\"ck__go\" data-ck=\"save\">Save" + ARROW + "</button></div></div>";
    sheet.addEventListener("click", function (e) {
      var b = e.target.closest("button");
      if (!b) return;
      var sw = b.closest("[data-line]");
      if (sw) {
        [].forEach.call(sw.children, function (x) { x.setAttribute("aria-pressed", x === b); });
        return;
      }
      var next = {};
      [].forEach.call(sheet.querySelectorAll("[data-line]"), function (g) {
        next[g.getAttribute("data-line")] = g.firstChild.getAttribute("aria-pressed") === "true" ? 1 : 0;
      });
      sheet.remove();
      sheet = null;
      root.classList.remove("ck-open");
      save(next);
    });
    sheet.addEventListener("keydown", function (e) {
      if (e.key === "Escape") return close();
      if (e.key !== "Tab") return;
      var f = sheet.querySelectorAll("a,button"), first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });
    body.appendChild(sheet);
    root.classList.add("ck-open");
    sheet.querySelector("h2").focus();
  }

  // "Cookie settings" anywhere on the page, and the phrase that stands where the quotes would be.
  document.addEventListener("click", function (e) {
    var t = e.target.closest ? e.target.closest("[data-ck-open],[data-ck-allow]") : null;
    if (!t) return;
    e.preventDefault();
    if (t.hasAttribute("data-ck-open")) return open();
    var next = {};
    LINES.forEach(function (l) { next[l[0]] = has(l[0]) ? 1 : 0; });
    next[t.getAttribute("data-ck-allow")] = 1;
    closeBar();
    save(next);
  });

  window.AndraConsent = { has: has, open: open };
  root.classList.toggle("ck-tv", has("tv"));
  analytics();
  if (!choice) ask();
})();
