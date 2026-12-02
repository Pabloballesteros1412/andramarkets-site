/* Leagues (leagues/): the reader's division and group, everyone's table, leagues among friends and
   the card to share a place. The figures come from the database's league functions through
   assets/league-api.js; the score of a session is written by the server, never by this page.
   Styles: assets/leagues.css (every class lg-). */
(function () {
  var root = document.getElementById("lg"), L = window.AndraLeague;
  if (!root || !L || !L.ready) return;
  var DIV = { 1: "Andra", 2: "Gallop", 3: "Canter", 4: "Trot", 5: "Walk" }, MINUS = "−", DASH = "—";
  var PLAY = root.getAttribute("data-play"), ACCOUNT = root.getAttribute("data-account"), HORSE = root.getAttribute("data-horse"), SPACE = root.getAttribute("data-space");
  var S = null, tab = "div", per = "day", lper = "week", lid = null, MINE = null, ALL = null, shareKind = "week";
  var params = new URLSearchParams(location.search), joinCode = params.get("join");

  function $(n) { return root.querySelector('[data-l="' + n + '"]'); }
  function all(q) { return [].slice.call(root.querySelectorAll(q)); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function num(v, d) { var r = +(+v).toFixed(d == null ? 1 : d); return (r > 0 ? "+" : r < 0 ? MINUS : "") + Math.abs(r).toFixed(d == null ? 1 : d); }
  function sg(v, d) { var r = +(+v).toFixed(d == null ? 1 : d); return '<span class="' + (r > 0 ? "lg-up" : r < 0 ? "lg-dn" : "") + '">' + num(v, d) + "</span>"; }
  function ord(n) { var v = n % 100, s = v > 10 && v < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th"; return n + s; }
  function moved(was, place) { var n = was == null ? 0 : was - place; return n > 0 ? '<span class="lg-up">▲ ' + n + "</span>" : n < 0 ? '<span class="lg-dn">▼ ' + (-n) + "</span>" : '<span class="lg-mut">–</span>'; }
  function who(r) { return esc(r.me ? "You (" + r.h + ")" : r.h) + (r.b ? '<span class="lg-bot">bot</span>' : ""); }
  function status(text) { $("status").textContent = text || ""; }
  var WHY = { signin: "Sign in first.", shape: "Use 3 to 20 letters, figures, dots or underscores.", taken: "That name is taken. Try another.", name: "Choose your public name first.",
    code: "No league has that code.", full: "That league is full: 50 players.", many: "You have started ten leagues, the most one player can.", owner: "Only the player who started the league can do that.",
    offline: "No connection. Try again.", server: "The league did not answer. Try again in a moment." };
  function why(a) { return WHY[a.error] || WHY.server; }

  // the week of the year a Monday opens, and the day of the week of a date string
  function weekNo(iso) { var d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + 3); var y = new Date(Date.UTC(d.getUTCFullYear(), 0, 4)); return 1 + Math.round(((d - y) / 864e5 - 3 + ((y.getUTCDay() + 6) % 7)) / 7); }
  function dow(iso) { return (new Date(iso + "T12:00:00Z").getUTCDay() + 6) % 7; } // Monday 0
  var DAYN = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"], MON = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

  // five sessions as bars, Monday to Friday; a session not played is a flat tick
  function bars(d) {
    var m = 0.6, h = '<span class="lg-bars" aria-hidden="true">', k;
    for (k = 0; k < 5; k++) if (d[k] != null) m = Math.max(m, Math.abs(d[k]));
    for (k = 0; k < 5; k++) {
      if (d[k] == null) { h += '<i class="lg-x"></i>'; continue; }
      var px = Math.max(3, Math.round(Math.abs(d[k]) / m * 13));
      h += '<i class="' + (d[k] >= 0 ? "lg-u" : "lg-d") + '" style="height:' + px + "px;margin-" + (d[k] >= 0 ? "bottom" : "top") + ":" + px + 'px"></i>';
    }
    return h + "</span>";
  }
  function podium(el, list) {
    var top = list.slice(0, 3);
    el.hidden = top.length < 3;
    if (top.length < 3) return;
    el.innerHTML = [1, 0, 2].map(function (i) { var r = top[i]; return '<div class="lg-p' + (i + 1) + '"><p class="lg-who">' + who(r) + '</p><p class="lg-pts">' + sg(r.p) + '</p><div class="lg-step"><span class="lg-n">' + (i + 1) + "</span></div></div>"; }).join("");
  }

  /* The top: the division, the clock, the figures ------------------------------------------- */

  function clock() {
    if (!S) return;
    var el = $("clock"), note = $("clockNote");
    if (!S.open) { el.textContent = "Monday"; note.textContent = "the league rests at the weekend"; return; }
    // the seconds left of the day in New York
    var p = {}; new Intl.DateTimeFormat("en-GB", { timeZone: "America/New_York", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).formatToParts(new Date()).forEach(function (x) { p[x.type] = +x.value; });
    var left = 86400 - (p.hour * 3600 + p.minute * 60 + p.second), z = function (n) { return (n < 10 ? "0" : "") + n; };
    el.textContent = z(Math.floor(left / 3600)) + ":" + z(Math.floor(left % 3600 / 60)) + ":" + z(left % 60);
    note.textContent = "until today's session closes";
  }
  function mine() { return S.group.rows.filter(function (r) { return r.me; })[0]; }
  function zones() { var d = S.group.division, n = S.group.rows.length; return { up: d > 1 ? 5 : 0, down: d < 5 ? n - 5 : n }; } // places 1..up rise, places over down fall

  function renderTop() {
    var P = S.player, g = S.group, me = P && mine(), play = $("play"), z = zones(), wk = "week " + weekNo(S.week);
    $("name").hidden = !(S.signed && !P);
    $("figs").hidden = !P;
    root.querySelector('[data-act="share"]').hidden = !(P && me && me.n > 0);
    if (!P) {
      $("div").innerHTML = "Leagues";
      $("sub").innerHTML = "One hidden session of the market a day, the same for everyone, one attempt each. Your score is how many points you beat that session's market by. " +
        (S.signed ? "Choose a public name below to take your seat." : "It takes a free account, so that each person has one attempt.");
      play.textContent = S.signed ? "Choose your name" : "Sign in to play"; play.setAttribute("href", S.signed ? "#lg-name" : ACCOUNT); play.removeAttribute("aria-disabled");
      return;
    }
    $("div").innerHTML = esc(DIV[g.division]) + "<small>" + (6 - g.division) + " of 5</small>";
    var line = "Your division in " + wk + ". ";
    if (!me || !me.n) line += "Play a session to take your place among the 30 of your group.";
    else {
      line += "You are <b>" + ord(me.place) + " of " + g.rows.length + "</b>";
      if (me.place <= z.up) line += " and inside the promotion places. Hold them until Friday's close and you go up to <b>" + DIV[g.division - 1] + "</b>.";
      else if (me.place > z.down) line += ", in the relegation places. Climb out by Friday's close or you go down to <b>" + DIV[g.division + 1] + "</b>.";
      else if (z.up) line += ". The first five go up to <b>" + DIV[g.division - 1] + "</b> at Friday's close.";
      else line += " in the top division.";
    }
    $("sub").innerHTML = line;
    if (S.today.played) { play.innerHTML = "Played today: " + num(S.today.p, 2); play.setAttribute("aria-disabled", "true"); play.removeAttribute("href"); }
    else if (!S.open) { play.textContent = "Next session on Monday"; play.setAttribute("aria-disabled", "true"); play.removeAttribute("href"); }
    else { play.textContent = S.today.started ? "Go on with today's session" : "Play today's session"; play.setAttribute("href", PLAY); play.removeAttribute("aria-disabled"); }
    var y = S.year, b = S.best, f = [];
    f.push(["Points this week", me && me.n ? sg(me.p, 2) : DASH, me && me.n ? me.n + (me.n === 1 ? " session played" : " sessions played") : "no session played yet"]);
    f.push(["Place", me && me.n ? ord(me.place) + " " + moved(me.was, me.place) : DASH, me && me.n ? "of " + g.rows.length + ", against yesterday" : "of " + g.rows.length]);
    f.push(["Streak", S.streak + (S.streak === 1 ? " day" : " days"), "league days in a row"]);
    f.push(["Best session", b ? sg(b.p, 2) : DASH, b ? DAYN[dow(b.day)] + " " + (+b.day.slice(8)) + " " + MON[+b.day.slice(5, 7) - 1] : "none yet"]);
    f.push(["This year", y ? sg(y.p, 1) : DASH, y ? ord(y.rank) + " of " + (+y.of).toLocaleString("en-US") : "no session yet"]);
    $("figs").innerHTML = f.map(function (x) { return "<div><dt>" + x[0] + "</dt><dd>" + x[1] + "</dd><small>" + x[2] + "</small></div>"; }).join("");
  }

  /* Your division ------------------------------------------------------------------------- */

  function renderDivision() {
    var g = S.group, rows = g.rows, z = zones(), P = S.player, me = P && mine(), ti = S.open ? dow(S.day) : -1, seen = P && S.today.played;
    $("divH").textContent = DIV[g.division] + ", group " + g.grp;
    $("divP").textContent = rows.length + " players, placed by their points" + (P ? "" : " · a group to look at: sign in to take a seat");
    // the track
    var pts = rows.filter(function (r) { return r.n > 0; }).map(function (r) { return +r.p; }), T = $("track");
    if (pts.length < 2) { T.hidden = true; $("axis").hidden = true; }
    else {
      var lo = Math.min.apply(null, pts.concat([0])), hi = Math.max.apply(null, pts.concat([0])), pad = Math.max(0.3, (hi - lo) * 0.08); lo -= pad; hi += pad;
      var X = function (v) { return (v - lo) / (hi - lo) * 100; }, by = function (place) { var r = rows[place - 1]; return r && r.n > 0 ? +r.p : null; }, h = "";
      var cu = z.up && by(z.up) != null && by(z.up + 1) != null ? (by(z.up) + by(z.up + 1)) / 2 : null, cd = z.down < rows.length && by(z.down) != null && by(z.down + 1) != null ? (by(z.down) + by(z.down + 1)) / 2 : null;
      if (cd != null) h += '<div class="lg-zone lg-zdn" style="width:' + X(cd) + '%"></div><div class="lg-line" style="left:' + X(cd) + '%"></div><span class="lg-zl lg-dn" style="left:10px">▼ Down to ' + DIV[g.division + 1] + "</span>";
      if (cu != null) h += '<div class="lg-zone lg-zup" style="width:' + (100 - X(cu)) + '%"></div><div class="lg-line" style="left:' + X(cu) + '%"></div><span class="lg-zl lg-up" style="right:10px">Up to ' + DIV[g.division - 1] + " ▲</span>";
      h += '<div class="lg-zero" style="left:' + X(0) + '%"></div>';
      rows.forEach(function (r, i) { if (!r.n) return; h += '<span class="lg-dot' + (r.me ? " lg-me" : "") + '" style="left:' + X(+r.p) + "%;top:" + (r.me ? 50 : 28 + ((i * 37) % 11) * 7) + '%" title="' + esc(r.h) + " " + num(r.p, 2) + '"></span>'; });
      if (me && me.n) h += '<span class="lg-tag" style="left:' + Math.max(6, Math.min(94, X(+me.p))) + '%;top:62%">You<small>' + ord(me.place) + " · " + num(me.p, 2) + "</small></span>";
      T.hidden = false; T.innerHTML = h; $("axis").hidden = false;
      $("axis").innerHTML = "<span>" + num(lo, 1) + " points</span><span>the market, 0</span><span>" + num(hi, 1) + " points</span>";
    }
    var gap = "";
    if (me && me.n) {
      var below = rows[me.place], above = rows[me.place - 2];
      if (below && below.n) gap += "You are <b>" + (+me.p - +below.p).toFixed(2) + "</b> clear of " + ord(me.place + 1) + " place";
      if (above && above.n) gap += (gap ? ", and " : "You are ") + "<b>" + (+above.p - +me.p).toFixed(2) + "</b> behind " + ord(me.place - 1);
      if (gap) gap += ".";
    }
    $("gap").innerHTML = gap; $("gap").hidden = !gap;
    podium($("podium"), rows.filter(function (r) { return r.n > 0; }));
    var h2 = "";
    rows.forEach(function (r, i) {
      var pl = r.place, today = ti >= 0 && r.d[ti] != null ? sg(r.d[ti], 2) : '<span class="lg-mut">' + DASH + "</span>";
      if (z.up && i === z.up) h2 += '<tr class="lg-zn"><td colspan="6"><span class="lg-up">▲ Up to ' + DIV[g.division - 1] + "</span> above this line</td></tr>";
      if (z.down < rows.length && i === z.down) h2 += '<tr class="lg-zn"><td colspan="6"><span class="lg-dn">▼ Down to ' + DIV[g.division + 1] + "</span> below this line</td></tr>";
      h2 += '<tr class="' + (r.n && pl <= 3 ? "lg-m" + pl + " " : pl <= z.up ? "lg-pro " : pl > z.down ? "lg-rel " : "") + (r.me ? "lg-me" : "") + '"><td class="lg-pos">' + pl + '</td><td class="lg-mv">' + (r.n ? moved(r.was, pl) : "") +
        '</td><td class="lg-who">' + who(r) + '</td><td class="lg-hide">' + bars(r.d) + '</td><td class="lg-rt">' + today + '</td><td class="lg-rt"><b>' + (r.n ? sg(r.p, 2) : '<span class="lg-mut">' + DASH + "</span>") + "</b></td></tr>";
    });
    $("divT").innerHTML = h2;
    $("divNote").textContent = S.open && !seen ? "Today's scores are shown to you once you have played today's session; until then the table stands as of yesterday." : "";
    $("ladder").innerHTML = [1, 2, 3, 4, 5].map(function (d) {
      var n = (S.groups && S.groups[d]) || 0, on = P && d === g.division;
      return '<li class="' + (on ? "lg-on" : "") + '"><b>' + DIV[d] + "</b><small>" + n + (n === 1 ? " group" : " groups") + (on ? " · you are here" : d === 5 ? " · everyone starts here" : "") + "</small></li>";
    }).join("");
    var H = (S.history || []);
    $("histWrap").hidden = !H.length;
    $("hist").innerHTML = H.map(function (x) {
      return "<tr><td>" + weekNo(x.week) + "</td><td>" + DIV[x.division] + '</td><td class="lg-rt">' + ord(x.place) + (x.moved > 0 ? ' <span class="lg-up">▲ went up</span>' : x.moved < 0 ? ' <span class="lg-dn">▼ went down</span>' : "") + '</td><td class="lg-rt">' + sg(x.p, 2) + "</td></tr>";
    }).join("");
  }

  /* Everyone ------------------------------------------------------------------------------ */

  function renderAll() {
    var el = $("allT"), a = ALL;
    all("[data-per]").forEach(function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-per") === per ? "true" : "false"); });
    if (!a) { el.innerHTML = ""; $("allN").textContent = "Loading…"; $("podiumAll").hidden = true; return; }
    if (a.error) { el.innerHTML = ""; $("allN").textContent = why(a); $("podiumAll").hidden = true; return; }
    if (a.locked) { el.innerHTML = ""; $("podiumAll").hidden = true; $("allN").textContent = "Today's table opens to you once you have played today's session."; return; }
    $("allN").textContent = (+a.of).toLocaleString("en-US") + (a.of === 1 ? " player" : " players") + (per === "day" ? " that day" : per === "month" ? " this month" : " this year");
    podium($("podiumAll"), a.rows);
    var rest = a.rows.length >= 3 ? a.rows.slice(3) : a.rows, h = rest.map(function (r) {
      return '<tr class="' + (r.me ? "lg-me" : "") + '"><td class="lg-pos">' + r.place + '</td><td class="lg-who">' + who(r) + '</td><td class="lg-hide lg-mut">' + DIV[r.dv] + '</td><td class="lg-rt lg-hide">' + r.n + '</td><td class="lg-rt"><b>' + sg(r.p, 2) + "</b></td></tr>";
    }).join("");
    if (a.me && a.me.place > 50) h += '<tr class="lg-zn"><td colspan="5">…</td></tr><tr class="lg-me"><td class="lg-pos">' + a.me.place + '</td><td class="lg-who">' + esc("You (" + a.me.h + ")") + '</td><td class="lg-hide lg-mut">' + DIV[a.me.dv] + '</td><td class="lg-rt lg-hide">' + a.me.n + '</td><td class="lg-rt"><b>' + sg(a.me.p, 2) + "</b></td></tr>";
    el.innerHTML = h;
  }
  function loadAll() { ALL = null; renderAll(); L.rpc("league_table", { per: per }).then(function (a) { ALL = a; renderAll(); }); }

  /* Your leagues -------------------------------------------------------------------------- */

  function race(rows) {
    var W = 800, H = 260, lines = rows.map(function (r) { var c = [], t = 0; (r.d || []).forEach(function (v, k) { if (v != null) { t += +v; c.push([k, t]); } }); return { r: r, c: c }; }).filter(function (x) { return x.c.length; });
    if (lines.length < 2) return "";
    var lo = 0, hi = 0; lines.forEach(function (x) { x.c.forEach(function (p) { lo = Math.min(lo, p[1]); hi = Math.max(hi, p[1]); }); });
    var pad = Math.max(0.3, (hi - lo) * 0.1); lo -= pad; hi += pad;
    var px = function (k) { return 40 + k * (W - 190) / 4; }, py = function (v) { return 20 + (hi - v) / (hi - lo) * (H - 56); };
    var s = '<line x1="40" x2="' + (W - 150) + '" y1="' + py(0) + '" y2="' + py(0) + '" stroke="rgba(242,243,243,.26)" stroke-dasharray="4 4"/>';
    ["Mon", "Tue", "Wed", "Thu", "Fri"].forEach(function (d, k) { s += '<text x="' + px(k) + '" y="' + (H - 6) + '" fill="#8a8f92" font-size="13" text-anchor="middle">' + d + "</text>"; });
    lines.forEach(function (x, i) {
      var me = x.r.me, lead = i === 0 && !me, col = me ? "#fff" : lead ? "#ceb880" : "rgba(242,243,243,.32)", e = x.c[x.c.length - 1];
      s += '<polyline fill="none" points="' + x.c.map(function (p) { return px(p[0]) + "," + py(p[1]); }).join(" ") + '" stroke="' + col + '" stroke-width="' + (me ? 3 : lead ? 2 : 1.2) + '" stroke-linejoin="round"/>';
      s += '<circle cx="' + px(e[0]) + '" cy="' + py(e[1]) + '" r="' + (me ? 6 : 3.5) + '" fill="' + (me ? "#fff" : lead ? "#ceb880" : "#8a8f92") + '"/>';
      if (me || lead) s += '<text x="' + (px(e[0]) + 12) + '" y="' + (py(e[1]) + 4) + '" fill="' + (me ? "#fff" : "#ceb880") + '" font-size="14" font-weight="' + (me ? 700 : 400) + '">' + esc(me ? "You" : x.r.h) + "</text>";
    });
    return s;
  }
  function inviteUrl(code) { return location.origin + location.pathname + "?join=" + code.slice(0, 4) + "-" + code.slice(4); }
  function renderPriv() {
    var P = S.player, need = $("privNeed"), body = $("privBody");
    need.hidden = !!P; body.hidden = !P;
    if (!P) { need.innerHTML = S.signed ? "Choose your public name at the top of the page, and you can start a league or join one." : 'Leagues among friends need a free account. <a class="lg-lnk" href="' + esc(ACCOUNT) + '">Sign in or create one</a>.'; return; }
    var m = MINE || { leagues: [] }, v = m.view;
    $("list").innerHTML = (m.leagues || []).map(function (x) {
      return '<button type="button" data-league="' + esc(x.id) + '" aria-current="' + (v && v.id === x.id) + '"><span>' + esc(x.name) + "<small>" + x.n + (x.n === 1 ? " player" : " players") + "</small></span><b>" + ord(x.place) + "</b></button>";
    }).join("") || '<p class="lg-para">You are in no league yet. Start one below and send the link, or join one with its code.</p>';
    $("view").hidden = !v;
    if (!v) return;
    $("viewH").textContent = v.name;
    $("viewP").textContent = v.rows.length + (v.rows.length === 1 ? " player" : " players") + (v.mine ? " · started by you" : "");
    all("[data-lper]").forEach(function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-lper") === lper ? "true" : "false"); });
    $("invite").textContent = inviteUrl(v.code);
    root.querySelector('[data-act="recode"]').hidden = !v.mine;
    root.querySelector('[data-act="leave"]').textContent = v.mine ? "Close this league" : "Leave this league";
    var svg = lper === "week" ? race(v.rows) : "";
    $("race").innerHTML = svg; $("race").hidden = !svg;
    var played = v.rows.filter(function (r) { return r.n > 0; }), i = 0, line = "";
    if (v.locked) line = "Today's scores are shown once you have played today's session.";
    else if (played.length > 1) { played.forEach(function (r, k) { if (r.me) i = k; }); var me = played[i];
      if (me && me.me) line = i === 0 ? "You lead " + esc(played[1].h) + " by <b>" + (+me.p - +played[1].p).toFixed(2) + "</b>." : esc(played[0].h) + " leads you by <b>" + (+played[0].p - +me.p).toFixed(2) + "</b>."; }
    $("viewGap").innerHTML = line; $("viewGap").hidden = !line;
    var place = 0;
    $("viewT").innerHTML = v.locked ? "" : v.rows.map(function (r) {
      if (r.n) place++;
      return '<tr class="' + (r.n && place <= 3 ? "lg-m" + place + " " : "") + (r.me ? "lg-me" : "") + '"><td class="lg-pos">' + (r.n ? place : "") + '</td><td class="lg-who">' + who(r) + '</td><td class="lg-hide lg-mut">' + DIV[r.dv] + '</td><td class="lg-hide">' + (lper === "week" ? bars(r.d) : r.n + (r.n === 1 ? " session" : " sessions")) + '</td><td class="lg-rt"><b>' + (r.n ? sg(r.p, 2) : '<span class="lg-mut">' + DASH + "</span>") + "</b></td></tr>";
    }).join("");
  }
  function loadPriv() { if (!S.player) return renderPriv(); L.rpc("league_mine", { lid: lid, per: lper }).then(function (a) { if (!a.error) { MINE = a; if (a.view) lid = a.view.id; } renderPriv(); if (a.error) status(why(a)); }); }

  /* Sharing a place ----------------------------------------------------------------------- */

  function shareData() {
    var g = S.group, me = mine(), v = MINE && MINE.view, y = S.year;
    if (shareKind === "year" && y) return { big: ord(y.rank), of: "of " + (+y.of).toLocaleString("en-US"), head: "Andra Markets Leagues · " + S.day.slice(0, 4), line: DIV[g.division] + " · ", pts: +y.p, tail: " points against the market", text: ord(y.rank) + " of " + (+y.of).toLocaleString("en-US") + " this year in the Andra Markets Leagues: " + num(y.p, 1) + " points against the market." };
    if (shareKind === "league" && v) {
      var rows = v.rows.filter(function (r) { return r.n > 0; }), i = -1; rows.forEach(function (r, k) { if (r.me) i = k; });
      if (i >= 0) return { big: ord(i + 1), of: "of " + v.rows.length, head: v.name + " · week " + weekNo(S.week), line: "", pts: +rows[i].p, tail: " points against the market", text: ord(i + 1) + " of " + v.rows.length + " in " + v.name + " this week, on the Andra Markets Leagues: " + num(rows[i].p, 2) + " points against the market." };
    }
    return { big: ord(me.place), of: "of " + g.rows.length, head: "Andra Markets Leagues · week " + weekNo(S.week), line: DIV[g.division] + " · ", pts: +me.p, tail: " points against the market", text: ord(me.place) + " of " + g.rows.length + " in " + DIV[g.division] + " this week, on the Andra Markets Leagues: " + num(me.p, 2) + " points against the market." };
  }
  var IMG = {};
  function image(src) { return IMG[src] || (IMG[src] = new Promise(function (ok) { var im = new Image(); im.onload = function () { ok(im); }; im.onerror = function () { ok(null); }; im.src = src; })); }
  function drawCard() {
    var d = shareData(), cv = $("card"), g = cv.getContext("2d"), W = 1200, H = 630, F = getComputedStyle(root).fontFamily;
    return Promise.all([image(SPACE), image(HORSE), document.fonts ? document.fonts.ready : null]).then(function (im) {
      g.fillStyle = "#000"; g.fillRect(0, 0, W, H);
      if (im[0]) { var k = Math.max(W / im[0].width, H / im[0].height); g.globalAlpha = 0.7; g.drawImage(im[0], (W - im[0].width * k) / 2, (H - im[0].height * k) / 2, im[0].width * k, im[0].height * k); g.globalAlpha = 1; }
      var up = d.pts >= 0, rg = g.createRadialGradient(W * 0.4, H, 0, W * 0.4, H, W * 0.6); rg.addColorStop(0, up ? "rgba(31,210,122,.5)" : "rgba(255,75,82,.5)"); rg.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = rg; g.fillRect(0, 0, W, H);
      if (im[1]) g.drawImage(im[1], W - 84 - 96, 60, 96, 96 * im[1].height / im[1].width);
      g.textBaseline = "alphabetic"; g.fillStyle = "#a3a8aa"; g.font = "400 28px " + F; g.fillText(d.head, 84, 108);
      g.fillStyle = "#f2f3f3"; g.font = "800 190px " + F; g.fillText(d.big, 78, 330);
      var w = g.measureText(d.big).width; g.fillStyle = "#a3a8aa"; g.font = "500 40px " + F; g.fillText(d.of, 78 + w + 26, 330);
      g.font = "600 44px " + F; g.fillStyle = "#f2f3f3"; g.fillText(d.line, 84, 410); var x = 84 + g.measureText(d.line).width;
      g.fillStyle = up ? "#1fd27a" : "#ff4b52"; var p = num(d.pts, 2); g.fillText(p, x, 410); x += g.measureText(p).width;
      g.fillStyle = "#f2f3f3"; g.fillText(d.tail, x, 410);
      g.fillStyle = "#a3a8aa"; g.font = "400 28px " + F; g.fillText(S.player.handle + "  ·  " + location.host + location.pathname.replace(/\/$/, ""), 84, H - 60);
      return d;
    });
  }
  function renderShare() {
    all("[data-share]").forEach(function (b) {
      var k = b.getAttribute("data-share");
      b.hidden = (k === "league" && !(MINE && MINE.view && MINE.view.rows.some(function (r) { return r.me && r.n > 0; }))) || (k === "year" && !S.year);
      if (k === "league" && MINE && MINE.view) b.textContent = MINE.view.name;
      b.setAttribute("aria-pressed", k === shareKind ? "true" : "false");
    });
    drawCard().then(function (d) {
      var url = location.origin + location.pathname, t = encodeURIComponent(d.text), u = encodeURIComponent(url);
      $("netX").href = "https://twitter.com/intent/tweet?text=" + t + "&url=" + u;
      $("netLi").href = "https://www.linkedin.com/sharing/share-offsite/?url=" + u;
      $("netWa").href = "https://wa.me/?text=" + encodeURIComponent(d.text + " " + url);
      $("netTg").href = "https://t.me/share/url?url=" + u + "&text=" + t;
      $("card").setAttribute("aria-label", d.text);
      root.querySelector('[data-act="copy"]').setAttribute("data-text", d.text + " " + url);
    });
  }
  function copy(text, done) {
    var ok = function () { status(done); }, bad = function () { status("Could not copy: select the text and copy it by hand."); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(ok, bad); else bad();
  }

  /* Loading and the reader's actions -------------------------------------------------------- */

  function go(t) {
    tab = t;
    all("[data-tab]").forEach(function (b) { b.setAttribute("aria-selected", b.getAttribute("data-tab") === t ? "true" : "false"); });
    all("[data-pane]").forEach(function (p) { p.hidden = p.getAttribute("data-pane") !== t; });
    if (t === "all" && !ALL) loadAll();
    if (t === "priv") loadPriv();
  }
  function render() { renderTop(); renderDivision(); clock(); if (tab === "priv") renderPriv(); }
  function load() {
    return L.rpc("league_state", {}).then(function (a) {
      if (!a || a.error || !a.group) { $("sub").textContent = why(a || {}); return; }
      S = a; root.classList.add("lg-ready"); render();
      if (joinCode && S.player) { var c = joinCode; joinCode = null; L.rpc("league_join", { c: c }).then(function (j) { if (j.ok) { lid = j.id; go("priv"); status("You have joined the league."); } else status(why(j)); }); }
      else if (joinCode) status(S.signed ? "Choose your public name to join the league you were invited to." : "Sign in to join the league you were invited to.");
    });
  }
  root.addEventListener("click", function (e) {
    var t = e.target.closest("[data-tab],[data-per],[data-lper],[data-league],[data-share],[data-act]"); if (!t) return;
    var a = t.getAttribute("data-act");
    status("");
    if (t.hasAttribute("data-tab")) go(t.getAttribute("data-tab"));
    else if (t.hasAttribute("data-per")) { per = t.getAttribute("data-per"); loadAll(); }
    else if (t.hasAttribute("data-lper")) { lper = t.getAttribute("data-lper"); loadPriv(); }
    else if (t.hasAttribute("data-league")) { lid = t.getAttribute("data-league"); loadPriv(); }
    else if (t.hasAttribute("data-share")) { shareKind = t.getAttribute("data-share"); renderShare(); }
    else if (a === "share") { var D = $("share"); D.hidden = !D.hidden; if (!D.hidden) { if (!MINE && S.player) L.rpc("league_mine", { lid: lid, per: "week" }).then(function (m) { if (!m.error) MINE = m; renderShare(); }); renderShare(); } }
    else if (a === "copy") copy(t.getAttribute("data-text") || "", "Copied.");
    else if (a === "copyInvite") copy($("invite").textContent, "Invitation link copied.");
    else if (a === "save") { $("card").toBlob(function (b) { if (!b) return; var u = URL.createObjectURL(b), l = document.createElement("a"); l.href = u; l.download = "andra-league.png"; document.body.appendChild(l); l.click(); l.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 2000); }, "image/png"); }
    else if (a === "recode") L.rpc("league_recode", { lid: lid }).then(function (j) { if (j.ok) { status("A new code: the old link no longer works."); loadPriv(); } else status(why(j)); });
    else if (a === "leave") {
      var mineL = MINE && MINE.view && MINE.view.mine;
      if (t.getAttribute("data-sure") !== "1") { t.setAttribute("data-sure", "1"); t.textContent = mineL ? "Close it for everyone? Choose again to confirm" : "Leave? Choose again to confirm"; return; }
      t.removeAttribute("data-sure");
      L.rpc("league_leave", { lid: lid }).then(function (j) { if (j.ok) { lid = null; MINE = null; loadPriv(); status(mineL ? "The league is closed." : "You have left the league."); } else status(why(j)); });
    }
  });
  root.addEventListener("submit", function (e) {
    var f = e.target, k = f.getAttribute("data-form"); if (!k) return;
    e.preventDefault();
    var v = f.querySelector("input").value.trim(); if (!v) return;
    if (k === "name") L.rpc("league_set_handle", { h: v }).then(function (j) { if (j.ok) { status("Your name is set."); load(); } else status(why(j)); });
    if (k === "create") L.rpc("league_create", { nm: v }).then(function (j) { if (j.ok) { f.reset(); lid = j.id; loadPriv(); status("Your league is open. Send its link to invite players."); } else status(j.error === "shape" ? "Give it a name of 3 to 40 characters." : why(j)); });
    if (k === "join") L.rpc("league_join", { c: v }).then(function (j) { if (j.ok) { f.reset(); lid = j.id; loadPriv(); status("You have joined the league."); } else status(why(j)); });
  });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !$("share").hidden) $("share").hidden = true; });
  setInterval(clock, 1000);
  // back on the page after a session: the table has moved
  document.addEventListener("visibilitychange", function () { if (!document.hidden && S) { ALL = null; load().then(function () { if (tab === "all") loadAll(); }); } });
  load();
})();
