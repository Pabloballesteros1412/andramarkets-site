/* "Add to watchlist" on a company page (owner-approved mock, 20 Dec 2026: docs/proposals/watchlist-company.html).
   Signed in, it says whether the company is in the reader's watchlist and adds or removes it (the table watchlist,
   docs/watchlist.sql, through assets/league-api.js); the line under it says where it went, with a link to the list
   and one to undo. Signed out, the line asks the reader to sign in. */
(function () {
  "use strict";
  var b = document.querySelector("[data-wl]"), L = window.AndraLeague;
  if (!b || !L || !L.ready) return;
  var sym = b.getAttribute("data-wl"), name = b.getAttribute("data-wl-name") || sym;
  var st = b.parentNode.querySelector(".co-acts__status"), row = null, busy = false;
  var q = "watchlist?kind=eq.co&ref=eq." + encodeURIComponent(sym);
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  var who = '<span translate="no">' + esc(name) + "</span>";
  function show(on) {
    b.setAttribute("aria-pressed", on ? "true" : "false");
    b.textContent = on ? "In your watchlist" : "Add to watchlist";
  }
  function say(h) { if (st) st.innerHTML = h; }
  function fail(e) {
    say(e === "signin" ? 'Sign in to keep a watchlist. <a href="../../account/">Sign in</a>'
      : /full/.test(e) ? 'Your watchlist is full: it holds up to 50. <a href="../../watchlist/">Open it</a>'
      : e === "offline" ? "You seem to be offline. Try again in a moment." : "That did not work. Try again in a moment.");
  }
  if (L.signed()) {
    L.rest("GET", q + "&select=id").then(function (a) { if (a.ok && a.data && a.data[0]) { row = a.data[0].id; show(true); } });
  }
  b.addEventListener("click", function () {
    if (busy) return;
    if (!L.signed()) return fail("signin");
    busy = true;
    var on = !row;
    show(on);
    (on ? L.rest("POST", "watchlist", { kind: "co", ref: sym }) : L.rest("DELETE", "watchlist?id=eq." + encodeURIComponent(row))).then(function (a) {
      busy = false;
      if (!a.ok && on && /duplicate|unique/i.test(a.error || "")) {  // added on another tab: it is there
        return L.rest("GET", q + "&select=id").then(function (g) { row = g.ok && g.data && g.data[0] ? g.data[0].id : null; show(!!row); });
      }
      if (!a.ok) { show(!on); return fail(a.error); }
      row = on ? a.data && a.data[0] && a.data[0].id : null;
      if (on) {
        say(who + ' is in your watchlist. <a href="../../watchlist/">Open it</a> \u00b7 <a href="#" data-wl-undo>Remove</a>');
        var u = st && st.querySelector("[data-wl-undo]");
        if (u) u.addEventListener("click", function (e) { e.preventDefault(); b.click(); });
      } else say(who + " is no longer in your watchlist.");
    });
  });
})();
