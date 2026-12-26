/* Andra Markets leagues: how leagues/ and the Trading Simulator talk to the server. The reader's
   session is the one account/ keeps (localStorage, andra-session); this file renews its token when
   it has run out, calls the database's league functions and the Edge Function "league". The
   address and the key are public and come from the page (data-league-api, data-league-key). */
window.AndraLeague = (function () {
  var el = document.querySelector("[data-league-api]"), API = el ? el.getAttribute("data-league-api") : "", KEY = el ? el.getAttribute("data-league-key") : "", STORE = "andra-session";
  function load() { try { return JSON.parse(localStorage.getItem(STORE)); } catch (e) { return null; } }
  function save(s) {
    try { if (s) localStorage.setItem(STORE, JSON.stringify(s)); else localStorage.removeItem(STORE); } catch (e) { /* private mode */ }
    document.documentElement.classList.toggle("signed", !!s);
  }
  // The reader's token, renewed when it has under a minute to run; null when signed out.
  function token() {
    var s = load();
    if (!s || !s.access_token) return Promise.resolve(null);
    if (s.expires_at - 60 > Date.now() / 1000) return Promise.resolve(s.access_token);
    return fetch(API + "/auth/v1/token?grant_type=refresh_token", { method: "POST", headers: { apikey: KEY, "Content-Type": "application/json" }, body: JSON.stringify({ refresh_token: s.refresh_token }) })
      .then(function (r) {
        if (!r.ok) { if (r.status < 500) save(null); return null; }
        return r.json().then(function (j) {
          save({ access_token: j.access_token, refresh_token: j.refresh_token, expires_at: Math.floor(Date.now() / 1000) + (j.expires_in || 3600), email: (j.user && j.user.email) || s.email || "" });
          return j.access_token;
        });
      }, function () { return null; });
  }
  function post(url, body, tok) {
    var h = { apikey: KEY, "Content-Type": "application/json" };
    if (tok) h.Authorization = "Bearer " + tok;
    return fetch(url, { method: "POST", headers: h, body: JSON.stringify(body || {}) }).then(function (r) {
      return r.json().then(function (j) { return j && typeof j === "object" ? (r.ok || j.error ? j : { error: "server" }) : { error: "server" }; }, function () { return { error: "server" }; });
    }, function () { return { error: "offline" }; });
  }
  return {
    ready: !!API,
    signed: function () { var s = load(); return !!(s && s.access_token); },
    // a function of the database: league_state, league_table, league_mine ...
    rpc: function (name, args) { return token().then(function (t) { return post(API + "/rest/v1/rpc/" + name, args, t); }); },
    // the Edge Function: {action: "start"} or {action: "submit", fills}
    // a table of the reader's own rows (Row-level security keeps them theirs): {ok, data} or {ok: false, error}
    rest: function (method, path, body) {
      return token().then(function (t) {
        if (!t) return { ok: false, error: "signin" };
        var h = { apikey: KEY, Authorization: "Bearer " + t, "Content-Type": "application/json", Prefer: "return=representation" };
        return fetch(API + "/rest/v1/" + path, { method: method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) }).then(function (r) {
          return r.json().then(function (j) { return r.ok ? { ok: true, data: j } : { ok: false, error: (j && j.message) || "server" }; },
            function () { return r.ok ? { ok: true, data: null } : { ok: false, error: "server" }; });
        }, function () { return { ok: false, error: "offline" }; });
      });
    },
    play: function (body) { return token().then(function (t) { return t ? post(API + "/functions/v1/league", body, t) : { error: "signin" }; }); },
    // the same, for a function that asks for no reader (the link that stops the Market Map's emails)
    open: function (name, body) { return post(API + "/functions/v1/" + name, body); },
    // another Edge Function of the project, with the reader's token: fn("filings", {f})
    fn: function (name, body) { return token().then(function (t) { return t ? post(API + "/functions/v1/" + name, body, t) : { error: "signin" }; }); }
  };
})();
