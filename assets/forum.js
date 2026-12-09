/* Andra Markets forum (forum/; owner-approved mock, 6 Dec 2026: docs/proposals/forum.html, third pass).
   One chat room for everyone. The messages live in the database (docs/forum.sql); this file asks for
   them every few seconds (forum_feed answers "nothing new" in a few bytes when nothing has changed), sends
   messages, reactions and reports, and draws the room. It signs in with the reader's account through
   assets/league-api.js and writes under their Leagues public name. No photos or videos in messages (a reader's profile photo sits
   beside them; owner, 9 Dec 2026): links are made only to
   the site's own pages (andramarkets.com addresses and the pages of assets/search-index.js) and to $TICKER, and
   charts come from the chart maker (assets/forum-chart.js, window.AndraChart), drawn from the site's own prices,
   or are the charts of the close notes themselves ({r: date, g: chart}; owner, 6 Dec 2026:
   docs/proposals/forum-charts.html), drawn from the note's own page. */
(function () {
  "use strict";
  var root = document.querySelector("main.fm"), L = window.AndraLeague;
  if (!root || !L) return;
  var CFG = {}; try { CFG = JSON.parse(document.getElementById("fm-config").textContent); } catch (e) { /* defaults */ }
  var BASE = root.getAttribute("data-base") || "../", EMO = CFG.emoji || ["👍", "❤️", "😂", "😮", "🔥", "📈", "📉"];
  var DIV = ["", "Andra", "Gallop", "Canter", "Trot", "Walk"];
  // Profile photos (owner, 9 Dec 2026: docs/proposals/account-profile.html): a file of the public bucket "avatars"
  // (docs/forum.sql), named by the database as "<id>.jpg?v=<when>"; anything else is not asked for.
  var PHOTOS = (root.getAttribute("data-league-api") || "") + "/storage/v1/object/public/avatars/";
  function face(p, staff) {
    if (typeof p.p === "string" && /^[0-9a-f-]{36}\.jpg\?v=\d{1,12}$/.test(p.p)) return '<img src="' + PHOTOS + p.p + '" alt="" loading="lazy" decoding="async">';
    if (staff) return '<img class="fm-av__mark" src="' + BASE + 'assets/andra-horse.png" alt="">';
    return esc(String(p.h || "?").replace(/^[^A-Za-z0-9]+/, "").charAt(0).toUpperCase() || "?");
  }
  var F = {}; root.querySelectorAll("[data-f]").forEach(function (el) { F[el.getAttribute("data-f")] = el; });
  var ICON = {
    react: '<svg viewBox="0 0 256 256" aria-hidden="true"><path fill="currentColor" d="M128 24a104 104 0 1 0 104 104A104.11 104.11 0 0 0 128 24Zm0 192a88 88 0 1 1 88-88 88.1 88.1 0 0 1-88 88Zm-48-100a12 12 0 1 1 12 12 12 12 0 0 1-12-12Zm72 0a12 12 0 1 1 12 12 12 12 0 0 1-12-12Zm24.49 41.58c-10.29 17.79-28.4 28.42-48.49 28.42s-38.2-10.63-48.49-28.42a8 8 0 0 1 13.85-8C101.19 162.18 113.88 172 128 172s26.81-9.82 34.64-22.42a8 8 0 1 1 13.85 8Z"/></svg>',
    reply: '<svg viewBox="0 0 256 256" aria-hidden="true"><path fill="currentColor" d="M232 200a8 8 0 0 1-16 0 88.1 88.1 0 0 0-88-88H51.31l34.35 34.34a8 8 0 0 1-11.32 11.32l-48-48a8 8 0 0 1 0-11.32l48-48a8 8 0 0 1 11.32 11.32L51.31 96H128a104.11 104.11 0 0 1 104 104Z"/></svg>',
    more: '<svg viewBox="0 0 256 256" aria-hidden="true"><path fill="currentColor" d="M140 128a12 12 0 1 1-12-12 12 12 0 0 1 12 12Zm56-12a12 12 0 1 0 12 12 12 12 0 0 0-12-12Zm-136 0a12 12 0 1 0 12 12 12 12 0 0 0-12-12Z"/></svg>'
  };

  // ---------------------------------------------------------------- state
  var S = { rev: 0, msgs: {}, ids: [], me: null, signed: L.signed(), more: false, here: [], replyTo: null, link: null, site: null, busy: false, failures: 0 };

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }

  // ---------------------------------------------------------------- the close notes' charts
  // A chart of a close note is sent as {r: the note's date, g: the chart}, and drawn from the note's page,
  // where it is <figure data-fc="g">: the same chart, crisp, with its colours.
  var NOTES = CFG.notes || [], CT = CFG.ct || {}, NOTEDOC = {}, SVG = {};
  function isSite(c) { return !!(c && c.g); }
  function siteOk(c) {
    return isSite(c) && /^\d{4}-\d{2}-\d{2}$/.test(c.r) && /^[a-z_]{2,20}$/.test(c.g);
  }
  function noteDay(r) {
    var p = String(r).split("-");
    return new Date(+p[0], +p[1] - 1, +p[2]).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  }
  function ctitle(c) {
    if (isSite(c)) return CT[c.g] || "Chart";
    return window.AndraChart ? window.AndraChart.title(c) : "Chart";
  }
  function noteDoc(r) {
    if (!NOTEDOC[r]) NOTEDOC[r] = fetch(BASE + "reports/" + r + "/").then(function (x) { return x.ok ? x.text() : ""; })
      .then(function (t) { return t ? new DOMParser().parseFromString(t, "text/html") : null; })
      .catch(function () { delete NOTEDOC[r]; return null; });
    return NOTEDOC[r];
  }
  // the chart's svg, as markup, or "" when the note's page does not have it
  function siteSvg(c) {
    var k = c.r + "." + c.g;
    if (k in SVG) return Promise.resolve(SVG[k]);
    if (!siteOk(c)) return Promise.resolve("");
    return noteDoc(c.r).then(function (doc) {
      // the chart and what goes with it (the curve's key), without the title, the source or the link
      var fig = doc && doc.querySelector('figure[data-fc="' + c.g + '"]'), h = "";
      if (fig && fig.querySelector("svg.chart")) Array.prototype.forEach.call(fig.children, function (el) {
        if (!/^(H2|H3|FIGCAPTION|A)$/.test(el.tagName)) h += el.outerHTML;
      });
      if (doc) SVG[k] = h;
      return h;
    });
  }
  function paintSites() {
    F.list.querySelectorAll("[data-site]").forEach(function (el) {
      var m = S.msgs[el.getAttribute("data-site")]; if (!m || !isSite(m.c)) return;
      var k = m.c.r + "." + m.c.g;
      if (k in SVG) { el.innerHTML = SVG[k] || '<p class="fm-sys">This chart is no longer on the site.</p>'; return; }
      siteSvg(m.c).then(function () { paintSites(); });
    });
  }

  // ---------------------------------------------------------------- the site's pages and tickers
  var PAGES = null, BY_PATH = {}, TICKERS = {};
  function pagesReady(cb) {
    if (PAGES) return cb();
    function take() {
      PAGES = (window.ANDRA_SEARCH || []).filter(function (x) { return x.u && !/\.pdf$/.test(x.u); });
      PAGES.forEach(function (x) {
        BY_PATH[x.u] = x;
        if (x.g === "Companies" && /^[A-Z][A-Z0-9.]{0,6}$/.test(x.m)) TICKERS[x.m] = { u: x.u, stock: true };
      });
      Object.keys(CFG.coins || {}).forEach(function (s) { if (!TICKERS[s]) TICKERS[s] = { u: CFG.coins[s][0], day: CFG.coins[s][1] }; });
      cb();
    }
    if (window.ANDRA_SEARCH) return take();
    var tag = document.querySelector('script[src*="search-index.js"]');
    if (!tag) { tag = document.createElement("script"); tag.src = BASE + "assets/search-index.js"; tag.defer = true; document.head.appendChild(tag); }
    tag.addEventListener("load", take); tag.addEventListener("error", function () { PAGES = []; cb(); });
  }
  // the path of a page of the site from an address, or null for any other site
  function sitePath(url) {
    var m = /^(?:https?:\/\/)?(?:www\.)?andramarkets\.com\/([a-z0-9][a-z0-9\/._-]*)?(?:[?#]\S*)?$/i.exec(url);
    if (!m) return null;
    var p = (m[1] || "").replace(/\/?$/, "/");
    return p === "/" ? "" : p;
  }

  // a move for a $TICKER: companies from the profile API (cached a minute), coins from the last build
  var QUOTES = {};
  function move(t) {
    var k = TICKERS[t];
    if (!k) return null;
    if (!k.stock) return k.day;
    var q = QUOTES[t];
    if (q && Date.now() - q.at < 60000) return q.v;
    if (!q || !q.wait) {
      QUOTES[t] = { wait: true, at: q ? q.at : 0, v: q ? q.v : null };
      if (CFG.quote) fetch(CFG.quote + "/quote?t=" + encodeURIComponent(t)).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
        QUOTES[t] = { at: Date.now(), v: d && typeof d.changePct === "number" ? d.changePct : null };
        root.querySelectorAll('[data-tk="' + t + '"]').forEach(function (el) { el.outerHTML = moveHtml(t); });
      }, function () { QUOTES[t] = { at: Date.now(), v: null }; });
    }
    return q ? q.v : null;
  }
  function moveHtml(t) {
    var v = move(t);
    if (v == null || isNaN(v)) return '<span data-tk="' + t + '"></span>';
    var r = Math.round(v * 100) / 100;
    if (r === 0) return '<span data-tk="' + t + '">0.00%</span>';
    return '<span data-tk="' + t + '" class="' + (r > 0 ? "mv--up" : "mv--down") + '">' + (r > 0 ? "+" : "−") + Math.abs(r).toFixed(2) + "%</span>";
  }

  // text as the bubble shows it: **bold**, $TICKER, and the site's own addresses as links
  function fmt(s) {
    return esc(s)
      .replace(/(^|[\s(])((?:https?:\/\/)?(?:www\.)?andramarkets\.com(?:\/[^\s<]*)?)/gi, function (all, pre, url) {
        var p = sitePath(url.replace(/&amp;/g, "&"));
        return p == null ? all : pre + '<a href="' + BASE + p + '">' + url + "</a>";
      })
      .replace(/\*\*([^*\n]{1,200})\*\*/g, "<b>$1</b>")
      .replace(/(^|[^\w$])\$([A-Z][A-Z0-9.]{0,6})\b/g, function (all, pre, t) {
        t = t.replace(/\.$/, "");
        var k = TICKERS[t];
        return k ? pre + '<a class="fm-tk" href="' + BASE + k.u + '">$' + t + moveHtml(t) + "</a>" : all;
      });
  }
  function card(path) {
    var x = BY_PATH[path], title = x ? x.t : path.replace(/\/$/, "").split("/").pop().replace(/-/g, " "), meta = x ? x.m : "";
    return '<a class="fm-card" href="' + BASE + esc(path) + '"><img src="' + BASE + 'assets/andra-horse.png" alt=""><span class="fm-u">andramarkets.com/' + esc(path) + '</span><span class="fm-ct">' + esc(title) + "</span>" +
      (meta ? '<span class="fm-cd">' + esc(meta) + "</span>" : "") + "</a>";
  }

  // ---------------------------------------------------------------- drawing
  function dayKey(d) { return d.getFullYear() + "-" + d.getMonth() + "-" + d.getDate(); }
  function dayName(d) {
    var t = new Date(), y = new Date(Date.now() - 864e5);
    if (dayKey(d) === dayKey(t)) return "Today";
    if (dayKey(d) === dayKey(y)) return "Yesterday";
    return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: d.getFullYear() === t.getFullYear() ? undefined : "numeric" });
  }
  function hhmm(d) { return ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2); }
  function quote(q) {
    if (!q) return "";
    return "<b>" + (q.own ? "You" : esc(q.h)) + "</b><span>" + (q.x ? "This message was deleted" : q.t ? fmt(q.t) : q.c ? "📈 Chart" : "") + "</span>";
  }
  function bubble(m, prev) {
    var at = new Date(m.at), me = m.own, first = !prev || prev.h !== m.h || dayKey(new Date(prev.at)) !== dayKey(at) || at - new Date(prev.at) > 6e5;
    var h = '<div class="fm-m' + (me ? " is-me" : "") + (first ? " is-first" : "") + '" data-id="' + m.id + '">' +
      // the photo, beside the first message of a run from someone else
      (first && !me && !m.x ? '<button type="button" class="fm-av" data-person="' + esc(m.h) + '" aria-label="' + esc(m.h) + ', see the profile">' + face(m, m.staff) + "</button>" : "") +
      '<div class="fm-b">';
    if (m.x) return h + '<span class="fm-t fm-gone">This message was deleted</span><span class="fm-time">' + hhmm(at) + "</span></div></div>";
    if (first && !me) h += '<p class="fm-n"><button type="button" data-person="' + esc(m.h) + '">' + esc(m.h) + "</button>" + (m.staff ? '<span class="fm-staff">Andra Markets</span>' : (m.d ? '<span class="fm-d">' + DIV[m.d] + "</span>" : "")) + "</p>";
    if (m.rq) h += '<button type="button" class="fm-q" data-go="' + m.re + '">' + quote(m.rq) + "</button>";
    if (m.l) h += card(m.l);
    if (isSite(m.c)) {
      var st = esc(ctitle(m.c)), k = m.c.r + "." + m.c.g;
      h += '<figure class="fm-site"><p class="fm-site__t">' + st + '</p><div class="fm-site__c" data-site="' + m.id + '">' +
        (k in SVG ? SVG[k] : '<p class="fm-sys">Loading the chart…</p>') + '</div>' +
        '<p class="fm-cap"><span>Close note · ' + esc(noteDay(m.c.r)) + '</span><a href="' + BASE + "reports/" + esc(m.c.r) + "/#s-" + esc(m.c.g.replace(/_/g, "-")) + '">Open the page →</a></p></figure>';
    } else if (m.c && window.AndraChart) {
      var ct = esc(window.AndraChart.title(m.c));
      h += '<button type="button" class="fm-chart" data-chart="' + m.id + '" aria-label="' + ct + ', see it big"><canvas aria-hidden="true"></canvas></button>' +
        '<p class="fm-cap"><span>' + ct + '</span>' + (canWrite() ? '<button type="button" data-remix="' + m.id + '">Open in the chart maker →</button>' : "") + "</p>";
    }
    // the tools sit inside the bubble, so they keep to its edge whatever its width
    h += '<span class="fm-t">' + fmt(m.t) + '</span><span class="fm-time">' + hhmm(at) + "</span>" +
      '<div class="fm-tools">' + (canWrite() ? '<button type="button" data-a="react" aria-label="React">' + ICON.react + '</button><button type="button" data-a="reply" aria-label="Reply">' + ICON.reply + "</button>" : "") +
      '<button type="button" data-a="more" aria-label="More">' + ICON.more + "</button></div></div>";
    var keys = Object.keys(m.rx || {}).filter(function (k) { return m.rx[k] > 0; });
    if (keys.length) h += '<div class="fm-rx">' + keys.map(function (k) {
      return '<button type="button" data-rx="' + k + '" class="' + (m.mine === k ? "is-mine" : "") + '" aria-label="' + k + " " + m.rx[k] + (m.mine === k ? ", yours" : "") + '">' + k + "<b>" + m.rx[k] + "</b></button>";
    }).join("") + "</div>";
    return h + "</div>";
  }
  function render() {
    var h = "", prev = null, lastDay = "";
    S.ids.forEach(function (id) {
      var m = S.msgs[id], d = new Date(m.at), k = dayKey(d);
      if (k !== lastDay) { h += '<div class="fm-day"><span>' + dayName(d) + "</span></div>"; lastDay = k; prev = null; }
      h += bubble(m, prev); prev = m;
    });
    F.list.innerHTML = h;
    paintSites();
    if (window.AndraChart) F.list.querySelectorAll("[data-chart]").forEach(function (b) {
      var m = S.msgs[b.getAttribute("data-chart")]; if (m && m.c) window.AndraChart.paint(b.querySelector("canvas"), m.c);
    });
    F.empty.hidden = S.ids.length > 0;
    F.older.hidden = !S.more;
  }
  function nearBottom() { var l = F.log; return l.scrollHeight - l.scrollTop - l.clientHeight < 140; }
  function toBottom() { F.log.scrollTop = F.log.scrollHeight; F.down = root.querySelector('[data-act="down"]'); F.down.hidden = true; }
  function redraw(stick) {
    var stay = stick || nearBottom(), from = F.log.scrollHeight - F.log.scrollTop;
    render();
    if (stay) toBottom(); else F.log.scrollTop = F.log.scrollHeight - from;
  }

  function people() {
    F.hereN.textContent = S.here.length ? S.here.length + " here now" : "Forum";
    F.here.innerHTML = S.here.length ? S.here.map(function (p) {
      return '<li><button type="button" data-person="' + esc(p.h) + '"><span class="fm-av" aria-hidden="true">' + face(p) + "</span>" + esc(p.h) + "</button><span>" + (DIV[p.d] || "") + "</span></li>";
    }).join("") : '<li><span>Nobody signed in right now.</span></li>';
  }

  // ---------------------------------------------------------------- who is writing
  function canWrite() { return !!(S.signed && S.me && S.me.handle && !S.me.shut); }
  function gate() {
    var signed = S.signed && S.me, named = signed && S.me.handle, shut = signed && S.me.shut;
    F.signin.hidden = !!signed;
    F.name.hidden = !(signed && !named);
    F.shut.hidden = !shut;
    F.say.hidden = !(named && !shut);
    F.hint.hidden = F.say.hidden;
    F.reportsBox.hidden = !(S.me && S.me.admin);
  }
  var hintTimer;
  function say(text) {
    F.hint.textContent = text; F.hint.classList.add("is-say");
    clearTimeout(hintTimer);
    hintTimer = setTimeout(function () { F.hint.classList.remove("is-say"); F.hint.textContent = "No photos or videos. Make a chart or link a page of Andra Markets with +, or type $NVDA for a company or coin."; }, 5000);
  }
  function why(e) {
    return { signin: "Sign in to talk.", handle: "Choose a public name first.", shut: "You were shut out of the forum.", empty: "Write something first.",
             long: "That is over 1,000 characters.", slow: "Slow down: wait a minute before the next message.", link: "Only pages of Andra Markets can be linked.",
             offline: "No connection. Try again.", none: "That message is gone.", chart: "That chart could not be sent. Try again." }[e] || "That did not go through. Try again.";
  }

  // ---------------------------------------------------------------- the server
  var timer = null;
  function take(j, older) {
    if (!j || j.error) return false;
    S.signed = L.signed();
    S.rev = j.rev;
    if (j.here) { S.here = j.here; people(); }
    if (j.same) return true;
    if (j.me !== undefined) S.me = j.me;
    if (!S.signed) S.me = null;
    if (F.members && j.members != null) F.members.textContent = j.members.toLocaleString("en-US") + " members · ";
    var fresh = {};
    (j.msgs || []).forEach(function (m) { fresh[m.id] = true; S.msgs[m.id] = m; });
    if (older) S.more = !!j.more;
    else if (!S.ids.length) S.more = !!j.more;
    else {
      // messages in the newest window that are no longer there were deleted for good (an account removed)
      var lo = j.msgs && j.msgs.length ? j.msgs[0].id : Infinity;
      Object.keys(S.msgs).forEach(function (id) { if (+id >= lo && !fresh[id]) delete S.msgs[id]; });
    }
    S.ids = Object.keys(S.msgs).map(Number).sort(function (a, b) { return a - b; });
    gate();
    return true;
  }
  function poll(now) {
    clearTimeout(timer);
    if (S.busy) { timer = setTimeout(poll, 400); return; }
    var first = !S.ids.length && !S.rev;
    S.busy = true;
    L.rpc("forum_feed", { rev: S.rev }).then(function (j) {
      S.busy = false;
      var before = S.ids.length ? S.ids[S.ids.length - 1] : 0, wasNear = nearBottom();
      if (take(j)) {
        S.failures = 0;
        if (!j.same) {
          var after = S.ids.length ? S.ids[S.ids.length - 1] : 0, mine = after > before && S.msgs[after].own;
          redraw(first || mine || wasNear);
          if (!first && after > before && !wasNear && !mine) root.querySelector('[data-act="down"]').hidden = false;
        }
      } else {
        S.failures++;
        if (first) { F.hereN.textContent = "The forum is not open yet."; F.empty.hidden = true; }
      }
      schedule();
    });
  }
  function schedule() {
    var wait = document.hidden ? 20000 : 3000;
    if (S.failures) wait = Math.min(60000, 3000 * Math.pow(2, S.failures));
    timer = setTimeout(poll, wait);
  }
  document.addEventListener("visibilitychange", function () { if (!document.hidden) poll(); });

  function older() {
    if (!S.ids.length) return;
    var btn = F.older.querySelector("button"); btn.disabled = true; btn.textContent = "Loading…";
    L.rpc("forum_feed", { rev: 0, before: S.ids[0] }).then(function (j) {
      btn.disabled = false; btn.textContent = "Earlier messages";
      var from = F.log.scrollHeight - F.log.scrollTop;
      if (take(j, true)) { render(); F.log.scrollTop = F.log.scrollHeight - from; }
    });
  }

  // ---------------------------------------------------------------- sending
  function send() {
    var v = F.in.value.trim(), link = S.link, site = S.site;
    if (link == null) {
      // the first address of the site in the text becomes the card, and leaves the text
      var m = /(?:^|\s)((?:https?:\/\/)?(?:www\.)?andramarkets\.com\/[^\s]*)/i.exec(v);
      var p = m && sitePath(m[1]);
      if (p) { link = p; v = (v.slice(0, m.index) + v.slice(m.index + m[0].length)).trim(); }
    }
    if (!v && !link && !site) return;
    var btn = F.say.querySelector(".fm-send"); btn.disabled = true;
    L.rpc("forum_post", { body: v, reply: S.replyTo, link: link, chart: site }).then(function (j) {
      btn.disabled = false;
      if (j && j.ok) {
        if (site && /[?&]chart=/.test(location.search)) history.replaceState(null, "", location.pathname + location.hash);
        F.in.value = ""; grow(); unreply(); unlink(); poll();
        F.in.focus();
      } else {
        if (j && j.error === "handle") { S.me = S.me || {}; S.me.handle = null; gate(); }
        say(why(j && j.error));
      }
    });
  }
  function grow() { F.in.style.height = ""; F.in.style.height = Math.min(160, F.in.scrollHeight + 2) + "px"; }
  function setReply(id) {
    var m = S.msgs[id]; if (!m) return;
    S.replyTo = id;
    F.rq.innerHTML = quote({ h: m.h, t: m.t || (m.l ? "A link" : ""), c: !!m.c, own: m.own, x: m.x });
    F.replying.hidden = false; F.in.focus();
  }
  function unreply() { S.replyTo = null; F.replying.hidden = true; }
  function unlink() { S.link = null; S.site = null; F.linking.hidden = true; F.in.placeholder = "Message"; }

  // a chart from the chart maker, sent with the reply that is open, if any
  function maker(from) {
    plus(false);
    if (!window.AndraChart || !window.AndraChart.ok) { say("Charts are not available right now."); return; }
    if (!canWrite()) { say(why(S.signed ? "handle" : "signin")); return; }
    window.AndraChart.open(from, function (chart, text, done) {
      L.rpc("forum_post", { body: text, reply: S.replyTo, link: null, chart: chart }).then(function (j) {
        if (j && j.ok) { unreply(); poll(); done(true); }
        else done(false, why(j && j.error));
      });
    });
  }
  function plus(open) {
    F.plus.hidden = !open;
    root.querySelector('[data-act="plus"]').setAttribute("aria-expanded", open ? "true" : "false");
    if (open) { F.pages.hidden = true; F.sitec.hidden = true; var b = F.plus.querySelector("button"); if (b) b.focus(); }
  }

  function react(id, e) {
    var m = S.msgs[id]; if (!m || !canWrite()) return;
    // drawn at once; the next answer from the server settles it
    m.rx = m.rx || {};
    if (m.mine) { m.rx[m.mine]--; if (m.rx[m.mine] <= 0) delete m.rx[m.mine]; }
    if (m.mine === e) m.mine = null; else { m.rx[e] = (m.rx[e] || 0) + 1; m.mine = e; }
    redraw();
    L.rpc("forum_react", { id: id, emoji: e }).then(function (j) { if (!j || !j.ok) say(why(j && j.error)); poll(); });
  }

  // ---------------------------------------------------------------- pop-ups
  function closePops() {
    document.querySelectorAll(".fm-pick, .fm-menu").forEach(function (x) { x.remove(); });
    root.querySelectorAll(".fm-m.is-open").forEach(function (x) { x.classList.remove("is-open"); });
  }
  function place(el, pop) {
    document.body.appendChild(pop);
    var r = el.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight;
    pop.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + "px";
    pop.style.top = (r.top - h - 6 < 8 ? r.bottom + 6 : r.top - h - 6) + "px";
    var f = pop.querySelector("button"); if (f) f.focus({ preventScroll: true });
  }
  function picker(btn, id) {
    closePops();
    btn.closest(".fm-m").classList.add("is-open");
    var p = document.createElement("div"); p.className = "fm-pick"; p.setAttribute("role", "menu"); p.setAttribute("aria-label", "React");
    p.innerHTML = EMO.map(function (x) { return '<button type="button" role="menuitem">' + x + "</button>"; }).join("");
    p.addEventListener("click", function (ev) { var b = ev.target.closest("button"); if (b) { closePops(); react(id, b.textContent); } });
    place(btn, p);
  }
  function menu(btn, id) {
    closePops();
    var m = S.msgs[id], admin = S.me && S.me.admin, items = [];
    btn.closest(".fm-m").classList.add("is-open");
    if (!m.x && m.t) items.push(["copy", "Copy text"]);
    if (canWrite() && !m.x) items.push(["reply", "Reply"]);
    if (S.signed && !m.own && !m.x) items.push(["report", "Report"]);
    if ((m.own || admin) && !m.x && S.signed) items.push(["delete", "Delete for everyone"]);
    if (admin && !m.own) items.push(["shut", "Shut " + m.h + " out"]);
    if (!items.length) items.push(["close", "Nothing to do here"]);
    var p = document.createElement("div"); p.className = "fm-menu"; p.setAttribute("role", "menu");
    p.innerHTML = items.map(function (x) { return '<button type="button" role="menuitem" data-k="' + x[0] + '">' + esc(x[1]) + "</button>"; }).join("");
    p.addEventListener("click", function (ev) {
      var b = ev.target.closest("button"); if (!b) return;
      var k = b.getAttribute("data-k");
      if (k === "copy") { if (navigator.clipboard) navigator.clipboard.writeText(m.t); closePops(); say("Copied."); }
      else if (k === "reply") { closePops(); setReply(id); }
      else if (k === "report") { L.rpc("forum_report", { id: id }).then(function () { say("Reported. An administrator will look at it."); }); closePops(); }
      else if (k === "delete" || k === "shut") {
        // chosen twice, so nothing is lost by a slip
        if (!b.classList.contains("is-sure")) { b.classList.add("is-sure"); b.textContent = k === "delete" ? "Delete it? Choose again" : "Shut out? Choose again"; return; }
        closePops();
        (k === "delete" ? L.rpc("forum_delete", { id: id }) : L.rpc("forum_shut_out", { h: m.h, shut: true })).then(function (j) {
          say(j && j.ok ? (k === "delete" ? "Deleted." : m.h + " can no longer write here.") : why(j && j.error)); poll(); reports();
        });
      } else closePops();
    });
    place(btn, p);
  }
  var AIM = ["", "investment banking", "sales and trading", "asset management and research", "quant", "hedge funds"];
  var STAGE = ["", "Student", "Intern", "Analyst or associate", "Changing career", "Here for the markets"];
  function person(h) {
    F.ph.textContent = h; F.pd.textContent = ""; F.pf.innerHTML = ""; F.pl2.innerHTML = ""; F.pa.innerHTML = face({ h: h }); F.pb.hidden = F.pn.hidden = F.phl.hidden = F.pat.hidden = true;
    if (F.person.showModal) F.person.showModal(); else F.person.setAttribute("open", "");
    L.rpc("forum_person", { h: h }).then(function (p) {
      if (!p || p.error || !p.h) { F.pd.textContent = "This name is not in the forum."; return; }
      F.ph.textContent = p.h;
      F.pa.innerHTML = face(p, p.staff);
      // what the reader chose to say of themselves, as text: a line, where they are, and a description
      var way = STAGE[p.stage] ? STAGE[p.stage] + (AIM[p.aim] ? ", aiming for " + AIM[p.aim] : "") : AIM[p.aim] ? "Aiming for " + AIM[p.aim] : "";
      var at = [p.org, p.city, way].filter(Boolean).join(" · ");
      F.phl.textContent = p.hl || ""; F.phl.hidden = !p.hl; F.pat.textContent = at; F.pat.hidden = !at;
      F.pb.textContent = p.hidden ? "This reader shows their profile to signed-in readers only." : p.bio || ""; F.pb.hidden = !(p.bio || p.hidden);
      // only an address the database made is linked
      var ln = typeof p.ln === "string" && /^https:\/\/www\.linkedin\.com\/in\/[A-Za-z0-9%_-]{3,100}$/.test(p.ln) ? p.ln : "";
      F.pn.hidden = !ln; if (ln) F.pn.href = ln;
      F.pd.textContent = (p.staff ? "Andra Markets" : DIV[p.d] || "") + " · member since " + new Date(p.since + "T12:00:00").toLocaleDateString("en-GB", { month: "short", year: "numeric" }) + (p.shut ? " · shut out of the forum" : "");
      var cell = function (k, v) { return "<div><dt>" + k + "</dt><dd>" + esc(v) + "</dd></div>"; };
      F.pf.innerHTML = p.hidden ? "" : cell("Messages", Number(p.msgs).toLocaleString("en-US")) + cell("Reactions", Number(p.rx).toLocaleString("en-US")) + cell("Division", DIV[p.d] || "–") +
        (p.dv && p.dv.name ? cell("Division test", String(p.dv.name).slice(0, 40)) : "") + (p.iv && isFinite(p.iv.score) ? cell("Best interview", Math.round(p.iv.score) + "%") : "");
      var admin = S.me && S.me.admin && !(S.me.handle && S.me.handle.toLowerCase() === p.h.toLowerCase());
      F.pl2.innerHTML = (p.league === false || p.hidden ? "" : '<a href="' + BASE + "leagues/?p=" + encodeURIComponent(p.h) + '">League record →</a>') +
        (admin ? '<button type="button" data-shut="' + (p.shut ? "0" : "1") + '">' + (p.shut ? "Let back in" : "Shut out of the forum") + "</button>" : "") +
        (admin && (p.p || p.bio || p.ln || p.hl || p.org || p.city) ? '<button type="button" data-clear>Remove photo and description</button>' : "") +
        '<button type="button" data-close>Close</button>';
      var sb = F.pl2.querySelector("[data-shut]");
      if (sb) sb.addEventListener("click", function () {
        if (!sb.classList.contains("is-sure")) { sb.classList.add("is-sure"); sb.textContent += "? Choose again"; return; }
        L.rpc("forum_shut_out", { h: p.h, shut: sb.getAttribute("data-shut") === "1" }).then(function () { person(p.h); });
      });
      var cb = F.pl2.querySelector("[data-clear]");
      if (cb) cb.addEventListener("click", function () {
        if (!cb.classList.contains("is-sure")) { cb.classList.add("is-sure"); cb.textContent += "? Choose again"; return; }
        L.rpc("profile_clear", { h: p.h }).then(function () { person(p.h); poll(); });
      });
    });
  }
  F.person.addEventListener("click", function (e) { if (e.target === F.person || e.target.closest("[data-close]")) F.person.close(); });

  function reports() {
    if (!(S.me && S.me.admin)) return;
    L.rpc("forum_reported", {}).then(function (list) {
      if (!Array.isArray(list)) return;
      F.reports.innerHTML = list.length ? list.map(function (m) {
        return '<li><b>' + esc(m.h) + "</b> · " + m.reports + (m.reports === 1 ? " report" : " reports") + "<p>" + (m.c ? "📈 " + esc(ctitle(m.c)) + " " : "") + (m.l ? esc(m.l) + " " : "") + esc(m.t) + '</p><button type="button" data-del="' + m.id + '">Delete</button>' +
          (S.msgs[m.id] ? '<button type="button" data-go="' + m.id + '">Show</button>' : "") + "</li>";
      }).join("") : "<li><span>Nothing reported.</span></li>";
    });
  }

  // ---------------------------------------------------------------- the page's controls
  function jump(id) {
    var el = F.list.querySelector('[data-id="' + id + '"]');
    if (!el) { say("That message is further back."); return; }
    el.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    el.classList.remove("is-flash"); void el.offsetWidth; el.classList.add("is-flash");
  }
  root.addEventListener("click", function (e) {
    var t = e.target.closest("button, a"); if (!t) return;
    var mEl = t.closest(".fm-m"), id = mEl ? +mEl.getAttribute("data-id") : null;
    if (t.hasAttribute("data-person")) { person(t.getAttribute("data-person")); return; }
    if (t.hasAttribute("data-rx")) { react(id, t.getAttribute("data-rx")); return; }
    if (t.hasAttribute("data-chart")) {
      var cm = S.msgs[t.getAttribute("data-chart")];
      if (cm && cm.c && window.AndraChart) window.AndraChart.big(cm.c, canWrite() ? function () { maker(cm.c); } : null);
      return;
    }
    if (t.hasAttribute("data-remix")) { var rm = S.msgs[t.getAttribute("data-remix")]; if (rm && rm.c) maker(rm.c); return; }
    if (t.hasAttribute("data-go")) { if (t.closest(".fm-side")) side(false); jump(+t.getAttribute("data-go")); return; }
    if (t.hasAttribute("data-del")) {
      if (!t.classList.contains("is-sure")) { t.classList.add("is-sure"); t.textContent = "Delete it? Choose again"; return; }
      L.rpc("forum_delete", { id: +t.getAttribute("data-del") }).then(function () { poll(); reports(); }); return;
    }
    var a = t.getAttribute("data-a"), act = t.getAttribute("data-act");
    if (a === "react") return picker(t, id);
    if (a === "reply") { closePops(); return setReply(id); }
    if (a === "more") return menu(t, id);
    if (act === "older") return older();
    if (act === "down") return toBottom();
    if (act === "unreply") return unreply();
    if (act === "unlink") return unlink();
    if (act === "side") return side(!F.side.classList.contains("is-open"));
    if (act === "plus") return plus(F.plus.hidden);
    if (act === "maker") return maker(null);
    if (act === "pages") { plus(false); return pages(F.pages.hidden); }
    if (act === "site") { plus(false); return sitec(F.sitec.hidden); }
  });
  function side(open) {
    F.side.classList.toggle("is-open", open);
    root.querySelector('.fm-ppl').setAttribute("aria-expanded", open ? "true" : "false");
  }
  document.addEventListener("click", function (e) {
    if (!e.target.closest(".fm-pick, .fm-menu, .fm-tools")) closePops();
    if (!e.target.closest('.fm-pages, [data-act="pages"]')) F.pages.hidden = true;
    if (!e.target.closest('.fm-sitec, [data-act="site"]')) F.sitec.hidden = true;
    if (!e.target.closest('.fm-plus, [data-act="plus"]') && !F.plus.hidden) plus(false);
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && document.querySelector("dialog[open]")) return;
    if (e.key === "Escape") { closePops(); F.pages.hidden = true; F.sitec.hidden = true; if (!F.plus.hidden) plus(false); if (S.replyTo) unreply(); }
  });
  F.log.addEventListener("scroll", function () {
    if (nearBottom()) root.querySelector('[data-act="down"]').hidden = true;
    if (F.log.scrollTop < 40 && S.more && !F.older.querySelector("button").disabled) older();
  }, { passive: true });

  // a long press opens the reactions on a phone
  var press;
  F.log.addEventListener("touchstart", function (e) {
    var m = e.target.closest(".fm-m"); if (!m || !canWrite() || e.target.closest("a, button")) return;
    press = setTimeout(function () { var b = m.querySelector('[data-a="react"]'); if (b) picker(b, +m.getAttribute("data-id")); }, 450);
  }, { passive: true });
  ["touchend", "touchmove", "touchcancel"].forEach(function (k) { F.log.addEventListener(k, function () { clearTimeout(press); }, { passive: true }); });

  // the field
  F.say.addEventListener("submit", function (e) { e.preventDefault(); send(); });
  F.in.addEventListener("keydown", function (e) { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); } });
  F.in.addEventListener("input", function () {
    grow();
    var n = F.in.value.length;
    if (n > 900) say((1000 - n) + " characters left.");
  });

  // linking a page of the site
  function list(q) {
    q = (q || "").toLowerCase().trim();
    var words = q.split(/\s+/).filter(Boolean), out = [];
    for (var i = 0; i < PAGES.length && out.length < 40; i++) {
      var x = PAGES[i], hay = (x.t + " " + x.m + " " + (x.k || "") + " " + x.u).toLowerCase();
      if (words.every(function (w) { return hay.indexOf(w) >= 0; })) out.push(x);
    }
    if (!q) out = PAGES.filter(function (x) { return x.g === "Pages"; }).slice(0, 40);
    F.pl.innerHTML = out.length ? out.map(function (x) { return '<button type="button" data-u="' + esc(x.u) + '">' + esc(x.t) + "<span>" + esc(x.m) + "</span></button>"; }).join("")
      : '<p class="fm-sys">No page matches.</p>';
  }
  function pages(open) {
    F.pages.hidden = !open;
    if (!open) return;
    F.pq.value = ""; F.pl.innerHTML = '<p class="fm-sys">Loading the pages…</p>';
    pagesReady(function () { list(""); F.pq.focus(); });
  }
  F.pq.addEventListener("input", function () { list(F.pq.value); });
  F.pq.addEventListener("keydown", function (e) { if (e.key === "ArrowDown") { var b = F.pl.querySelector("button"); if (b) { e.preventDefault(); b.focus(); } } if (e.key === "Enter") { e.preventDefault(); var f = F.pl.querySelector("button"); if (f) f.click(); } });
  F.pl.addEventListener("keydown", function (e) {
    var b = e.target.closest("button"); if (!b) return;
    if (e.key === "ArrowDown" && b.nextElementSibling) { e.preventDefault(); b.nextElementSibling.focus(); }
    if (e.key === "ArrowUp") { e.preventDefault(); (b.previousElementSibling || F.pq).focus(); }
  });
  F.pl.addEventListener("click", function (e) {
    var b = e.target.closest("button[data-u]"); if (!b) return;
    var u = b.getAttribute("data-u"), x = BY_PATH[u];
    S.link = u; S.site = null; F.lk.textContent = "Linking " + (x ? x.t : u); F.linking.hidden = false;
    F.pages.hidden = true; F.in.placeholder = "Add a message, or just send"; F.in.focus();
  });

  // a chart of a close note: choose the note, then one of its charts
  function sitec(open) {
    F.sitec.hidden = !open;
    if (!open) return;
    if (!F.sd.options.length) F.sd.innerHTML = NOTES.map(function (n) { return '<option value="' + esc(n[0]) + '">Close note, ' + esc(noteDay(n[0])) + "</option>"; }).join("");
    thumbs(F.sd.value); F.sd.focus();
  }
  function thumbs(r) {
    var n = NOTES.filter(function (x) { return x[0] === r; })[0];
    if (!n) { F.sg.innerHTML = '<p class="fm-sys">No close notes yet.</p>'; return; }
    F.sg.innerHTML = n[1].map(function (g) {
      return '<button type="button" data-r="' + esc(r) + '" data-g="' + esc(g) + '"><span>' + esc(CT[g] || g) + '</span><i aria-hidden="true"></i></button>';
    }).join("");
    noteDoc(r).then(function () {
      F.sg.querySelectorAll("button[data-g]").forEach(function (b) {
        if (b.getAttribute("data-r") !== F.sd.value) return;
        siteSvg({ r: r, g: b.getAttribute("data-g") }).then(function () {
          var t = new DOMParser().parseFromString("<div>" + SVG[r + "." + b.getAttribute("data-g")] + "</div>", "text/html").querySelector("svg");
          b.querySelector("i").innerHTML = t ? t.outerHTML : "";
        });
      });
    });
  }
  function pickSite(c) {
    S.site = c; S.link = null;
    F.lk.textContent = "Sending the chart " + ctitle(c) + ", from the close note of " + noteDay(c.r);
    F.linking.hidden = false; F.sitec.hidden = true;
    F.in.placeholder = "Add a message, or just send";
    if (!F.say.hidden) F.in.focus();
  }
  F.sd.addEventListener("change", function () { thumbs(F.sd.value); });
  F.sg.addEventListener("click", function (e) {
    var b = e.target.closest("button[data-g]"); if (!b) return;
    pickSite({ r: b.getAttribute("data-r"), g: b.getAttribute("data-g") });
  });

  // choosing a public name (the leagues' own)
  F.name.addEventListener("submit", function (e) {
    e.preventDefault();
    L.rpc("league_set_handle", { h: F.nameIn.value }).then(function (j) {
      if (j && j.ok) { S.rev = 0; poll(); }
      else F.name.querySelector("span").textContent = j && j.error === "taken" ? "That name is taken. Try another." :
        j && j.error === "shape" ? "3 to 20 letters, numbers, dots or underscores." : "That did not go through. Try again.";
    });
  });

  // ---------------------------------------------------------------- start
  gate(); F.say.hidden = true; F.hint.hidden = true; F.signin.hidden = true;
  if (!(window.AndraChart && window.AndraChart.ok)) F.plus.querySelector('[data-act="maker"]').hidden = true;
  pagesReady(function () { if (S.ids.length) redraw(); });
  // "Send to the forum" under a close note's chart: forum/?chart=2026-12-04.rates
  (function () {
    var q = /[?&]chart=(\d{4}-\d{2}-\d{2})\.([a-z_]{2,20})(?:&|$)/.exec(location.search);
    if (q && NOTES.some(function (n) { return n[0] === q[1] && n[1].indexOf(q[2]) >= 0; })) pickSite({ r: q[1], g: q[2] });
  })();
  poll();
  setInterval(reports, 60000); setTimeout(reports, 1500);
})();
