// Your interviews (account/interviews/): every mock interview of the Interview simulator with its report
// (owner-approved mock, 6 Dec 2026, docs/proposals/interviews.html). Kept in the reader's account when signed
// in, else in this browser (assets/interview-core.js). The score per interview in a line of ink (a score is
// not a rise or a fall), its best dashed and the average of the last five dotted; each topic's share of
// questions nailed; the change on the last interview and since the first with its sign, in green or red.
(function () {
  "use strict";
  var IV = window.AndraIv, root = document.getElementById("yi");
  if (!IV || !root) return;
  var esc = IV.esc, num = IV.num, signed = IV.signed;
  var rows = [], filter = "all", showAll = false, localN = 0, where = "browser";

  function pc(v) { return Math.round(v) + "%"; }
  function move(v, tail) {
    var r = Math.round(v * 100) / 100;
    return '<b class="' + (r > 0 ? "iv-up" : r < 0 ? "iv-down" : "") + '">' + signed(r) + "</b> " + tail;
  }
  function shown() { return filter === "all" ? rows : rows.filter(function (r) { return r.track === filter; }); }

  // ---- the chart: score per interview, oldest first ----
  function chart(a) {
    var w = 720, h = 300, l = 40, r = 96, t = 28, b = 54, n = a.length;
    function X(i) { return n === 1 ? (l + w - r) / 2 : l + i * (w - l - r) / (n - 1); }
    function Y(v) { return t + (100 - v) * (h - t - b) / 100; }
    var p = a.map(function (x, i) { return [X(i), Y(x.pct)]; });
    var g = [0, 25, 50, 75, 100].map(function (v) {
      return '<line x1="' + l + '" x2="' + (w - r) + '" y1="' + Y(v).toFixed(1) + '" y2="' + Y(v).toFixed(1) + '" class="g"/><text x="' + (l - 10) + '" y="' + (Y(v) + 4).toFixed(1) + '" text-anchor="end">' + v + "%</text>";
    }).join("");
    var d = "M" + p[0][0].toFixed(1) + "," + p[0][1].toFixed(1);
    for (var i = 0; i < n - 1; i++) {
      var p0 = p[Math.max(i - 1, 0)], p1 = p[i], p2 = p[i + 1], p3 = p[Math.min(i + 2, n - 1)];
      // control points kept between the two points' heights, so the line never passes above the best or below 0
      var lo = Math.min(p1[1], p2[1]), hi = Math.max(p1[1], p2[1]);
      function cl(v) { return Math.max(lo, Math.min(hi, v)); }
      d += " C" + (p1[0] + (p2[0] - p0[0]) / 6).toFixed(1) + "," + cl(p1[1] + (p2[1] - p0[1]) / 6).toFixed(1) + " "
        + (p2[0] - (p3[0] - p1[0]) / 6).toFixed(1) + "," + cl(p2[1] - (p3[1] - p1[1]) / 6).toFixed(1) + " " + p2[0].toFixed(1) + "," + p2[1].toFixed(1);
    }
    var area = n > 1 ? '<path d="' + d + " L" + p[n - 1][0].toFixed(1) + "," + Y(0).toFixed(1) + " L" + p[0][0].toFixed(1) + "," + Y(0).toFixed(1) + ' Z" fill="url(#ivw)"/>' : "";
    var best = Math.max.apply(null, a.map(function (x) { return x.pct; }));
    var out = '<line x1="' + l + '" x2="' + (w - r) + '" y1="' + Y(best).toFixed(1) + '" y2="' + Y(best).toFixed(1) + '" class="best"/>'
      + '<text x="' + (w - r + 8) + '" y="' + (Y(best) + 4).toFixed(1) + '" class="bt">Best ' + pc(best) + "</text>";
    if (n >= 5) {
      var five = a.slice(-5), avg = five.reduce(function (s, x) { return s + x.pct; }, 0) / 5;
      var ay = Y(avg), by = Y(best), ty = Math.abs(ay - by) < 14 ? (ay > by ? by + 16 : by - 12) : ay + 4;
      out += '<line x1="' + X(n - 5).toFixed(1) + '" x2="' + (w - r) + '" y1="' + ay.toFixed(1) + '" y2="' + ay.toFixed(1) + '" class="avg"/>'
        + '<text x="' + (w - r + 8) + '" y="' + ty.toFixed(1) + '">Last 5: ' + pc(avg) + "</text>";
    }
    var step = Math.ceil(n / 10);
    var labels = a.map(function (x, i) {
      if (i % step && i !== n - 1) return "";
      return '<text x="' + X(i).toFixed(1) + '" y="' + (h - 30) + '" text-anchor="middle">' + esc(IV.dayOf(x.at)) + "</text>"
        + (filter === "all" ? '<text x="' + X(i).toFixed(1) + '" y="' + (h - 14) + '" text-anchor="middle" class="dv">' + esc(IV.TRACK[x.track] ? IV.TRACK[x.track].chip : x.track) + "</text>" : "");
    }).join("");
    var half = n > 1 ? (X(1) - X(0)) / 2 : 40;
    var hits = a.map(function (x, i) {
      return '<rect class="hit" data-i="' + i + '" x="' + (X(i) - half).toFixed(1) + '" y="' + t + '" width="' + (2 * half).toFixed(1) + '" height="' + (h - t - b + 10) + '"/>';
    }).join("");
    var dots = p.map(function (q, i) { return '<circle cx="' + q[0].toFixed(1) + '" cy="' + q[1].toFixed(1) + '" r="' + (i === n - 1 ? 5 : 3.5) + '" class="d" data-d="' + i + '"/>'; }).join("");
    var label = "Score per interview: " + n + " interview" + (n === 1 ? "" : "s") + ", from " + pc(a[0].pct) + " on " + IV.dayOf(a[0].at) + " to " + pc(a[n - 1].pct) + " on " + IV.dayOf(a[n - 1].at) + "; best " + pc(best) + ".";
    return '<svg class="iv-chart" viewBox="0 0 ' + w + " " + h + '" role="img" aria-label="' + esc(label) + '">'
      + '<defs><linearGradient id="ivw" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".16"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>'
      + g + area + out + (n > 1 ? '<path d="' + d + '" class="ln"/>' : "") + dots + labels + '<g class="tip" display="none"></g>' + hits + "</svg>";
  }
  function wireChart(a) {
    var svg = root.querySelector(".iv-chart"); if (!svg) return;
    var tip = svg.querySelector(".tip"), on = -1, w = 720;
    function point(i) {
      var c = svg.querySelector('[data-d="' + i + '"]');
      return [+c.getAttribute("cx"), +c.getAttribute("cy")];
    }
    function show(i) {
      if (i === on) return;
      [].forEach.call(svg.querySelectorAll(".d"), function (c) { c.classList.toggle("on", +c.getAttribute("data-d") === i); });
      on = i; var x = a[i], q = point(i);
      var bw = 188, bx = q[0] + 14 + bw > w - 8 ? q[0] - 14 - bw : q[0] + 14, byy = q[1] > 150 ? q[1] - 66 : q[1] + 14;
      tip.innerHTML = '<line x1="' + q[0] + '" x2="' + q[0] + '" y1="22" y2="246" class="cross"/><rect x="' + bx + '" y="' + byy + '" width="' + bw + '" height="52" rx="2"/>'
        + '<text x="' + (bx + 10) + '" y="' + (byy + 21) + '" class="t1">' + num(x.pts) + " of " + x.asked + " · " + pc(x.pct) + "</text>"
        + '<text x="' + (bx + 10) + '" y="' + (byy + 40) + '">' + esc(IV.dayOf(x.at) + " · " + IV.trackName(x.track)) + "</text>";
      tip.removeAttribute("display");
    }
    function hide() { on = -1; tip.setAttribute("display", "none"); [].forEach.call(svg.querySelectorAll(".d"), function (c) { c.classList.remove("on"); }); }
    function at(e) { var h = e.target.closest && e.target.closest(".hit"); return h ? +h.getAttribute("data-i") : -1; }
    svg.addEventListener("pointermove", function (e) { var i = at(e); if (i >= 0 && e.pointerType === "mouse") show(i); });
    svg.addEventListener("pointerleave", function (e) { if (e.pointerType === "mouse") hide(); });
    svg.addEventListener("click", function (e) {
      var i = at(e); if (i < 0) return;
      if (on === i) location.hash = "r=" + encodeURIComponent(a[i].id); else show(i);
    });
  }

  // ---- each topic: the share of its questions nailed, Partly counting half ----
  function topics(a) {
    var by = {};
    a.forEach(function (r) {
      r.report.items.forEach(function (it) {
        var b = by[it.t] || (by[it.t] = { q: 0, pts: 0 });
        b.q++; b.pts += it.r === "n" ? 1 : it.r === "p" ? 0.5 : 0;
      });
    });
    var ids = Object.keys(by).sort(function (x, y) { return by[y].pts / by[y].q - by[x].pts / by[x].q || by[y].q - by[x].q; });
    return ids.map(function (id, i) {
      var b = by[id], tp = IV.topic(id), v = b.pts / b.q * 100;
      var rev = ids.length >= 3 && i >= ids.length - 2 && v < 75;
      return { id: id, name: tp.name, href: tp.href, pct: v, q: b.q, rev: rev };
    });
  }
  function bars(list) {
    return '<ul class="iv-bars">' + list.map(function (x) {
      return '<li><span class="nm">' + (x.href ? '<a href="' + esc(x.href) + '">' + esc(x.name) + "</a>" : esc(x.name)) + (x.rev ? "<em>To review</em>" : "") + "</span>"
        + '<span class="bar" aria-hidden="true"><i style="width:' + x.pct.toFixed(1) + '%"></i></span><span class="pc">' + pc(x.pct) + '</span><span class="nq">' + x.q + " question" + (x.q === 1 ? "" : "s") + "</span></li>";
    }).join("") + "</ul>";
  }

  // ---- the page ----
  function render() {
    var m = /^#r=(.+)$/.exec(location.hash), pick = m && rows.filter(function (r) { return String(r.id) === decodeURIComponent(m[1]); })[0];
    if (pick) { report(pick); return; }
    if (!rows.length) {
      root.innerHTML = '<div class="iv-col iv-empty"><p>' + (IV.signedIn() ? "No mock interviews in your account yet." : "No mock interviews in this browser yet. Sign in to see the ones kept in your account.")
        + '</p><a class="btn" href="../../interview-simulator/">Start a mock interview</a>' + (IV.signedIn() ? "" : ' <a class="btn btn--ghost" href="../">Sign in</a>') + "</div>";
      return;
    }
    var a = shown();
    var best = rows.reduce(function (x, y) { return y.pct > x.pct ? y : x; });
    var all = topics(rows), weak = all.length >= 2 ? all[all.length - 1] : null;
    var tracks = []; rows.forEach(function (r) { if (tracks.indexOf(r.track) < 0) tracks.push(r.track); });
    var opts = tracks.length > 1 ? '<div class="iv-opts" role="group" aria-label="Division"><button type="button" class="iv-opt" data-f="all" aria-pressed="' + (filter === "all") + '">All</button>'
      + IV.D.tracks.filter(function (t) { return tracks.indexOf(t.id) >= 0; }).map(function (t) {
        return '<button type="button" class="iv-opt" data-f="' + t.id + '" aria-pressed="' + (filter === t.id) + '">' + esc(t.chip) + "</button>";
      }).join("") + "</div>" : "";
    var delta = "";
    if (a.length >= 2) {
      var last = a[a.length - 1], prev = a[a.length - 2];
      delta = '<p class="iv-delta">' + move(last.pct - prev.pct, "points on your last interview") + (a.length >= 3 ? ", " + move(last.pct - a[0].pct, "since your first") : "") + ".</p>";
    }
    var list = a.slice().reverse(), cut = showAll ? list : list.slice(0, 6);
    var table = cut.map(function (r) {
      return "<tr><td>" + esc(IV.dayOf(r.at)) + "</td><td>" + esc(IV.TRACK[r.track] ? IV.TRACK[r.track].chip : r.track) + '</td><td class="hide">' + r.len + ' min</td><td class="n">' + num(r.pts) + " of " + r.asked
        + '</td><td class="n"><a class="iv-link" href="#r=' + encodeURIComponent(r.id) + '">Report</a></td></tr>';
    }).join("");
    var up = localN && IV.signedIn()
      ? '<p class="iv-saved" style="text-align:center">' + localN + " report" + (localN === 1 ? " is" : "s are") + ' kept in this browser only. <button type="button" class="iv-txt" data-act="upload">Add ' + (localN === 1 ? "it" : "them") + " to your account</button></p><div class=\"iv-gap--s\"></div>"
      : "";
    var keptWhere = where === "account" ? "Kept in your account: the answers as text, never the audio." : 'Kept in this browser only: the answers as text, never the audio. <a href="../">Sign in</a> to keep them in your account.';
    root.innerHTML = '<div class="iv-col">' + up
      + '<div class="iv-stats"><div><b>' + rows.length + "</b><span>Interview" + (rows.length === 1 ? "" : "s") + "</span></div>"
      + "<div><b>" + pc(best.pct) + "</b><span>Best, " + esc(IV.trackName(best.track).toLowerCase()) + "</span></div>"
      + '<div><b class="t">' + (weak ? esc(weak.name) : "–") + "</b><span>" + (weak ? "Weakest topic" : "Weakest topic, after two") + "</span></div></div>"
      + '<div class="iv-gap--s"></div><div class="iv-ctl"><p class="iv-lab" style="margin:0">Score per interview</p>' + opts + "</div>"
      + delta + '<div class="iv-cw">' + chart(a) + "</div>"
      + '<p class="iv-small" style="margin-top:10px">Hover or tap a point for its interview; tap it again to open its report. The dashed line is your best' + (a.length >= 5 ? ", the dotted one the average of your last five" : "") + ".</p>"
      + '<div class="iv-gap--s"></div><p class="iv-lab">Your topics, from every answer' + (filter === "all" ? "" : " in " + esc(IV.trackName(filter).toLowerCase())) + "</p>" + bars(topics(a))
      + '<p class="iv-small" style="margin-top:10px">Share of the questions you rated Nailed it, Partly counting half.</p>'
      + '<div class="iv-share-row"><button type="button" class="btn" data-act="share">Share your progress</button><a class="btn btn--ghost" href="../../interview-simulator/">Another interview</a></div>'
      + '<div class="iv-gap--s"></div><p class="iv-lab">Every interview</p>'
      + '<div class="iv-tw"><table class="iv-t"><caption class="visually-hidden">Every interview, the latest first</caption><thead><tr><th scope="col">Date</th><th scope="col">Division</th><th scope="col" class="hide">Length</th><th scope="col" class="n">Score</th><th scope="col" class="n"><span class="visually-hidden">Report</span></th></tr></thead><tbody>' + table + "</tbody></table></div>"
      + (list.length > 6 && !showAll ? '<p style="text-align:center;margin-top:18px"><button type="button" class="iv-txt" data-act="more">Show all ' + list.length + "</button></p>" : "")
      + '<div class="iv-gap--s"></div><p class="iv-small" style="text-align:center">' + keptWhere + ' <button type="button" class="iv-txt" data-act="del-all">Delete all</button></p><p class="iv-sstat" id="yi-stat" aria-live="polite" style="text-align:center"></p></div>';
    wireChart(a);
  }
  function report(r) {
    var same = rows.filter(function (x) { return x.track === r.track; }), i = same.indexOf(r);
    var best = same.reduce(function (x, y) { return !x || y.pct > x.pct ? y : x; }, null);
    root.innerHTML = '<div class="iv-col"><p class="iv-back"><a class="iv-link" href="#">← Your interviews</a></p></div>'
      + IV.renderReport(r, i > 0 ? same[i - 1] : null, best, { foot: '<div class="iv-share-row"><button type="button" class="btn" data-act="share-one">Share this result</button><button type="button" class="btn btn--ghost" data-act="del-one">Delete this report</button></div><p class="iv-sstat" id="yi-stat" aria-live="polite"></p>' });
    root.querySelector('[data-act="share-one"]').onclick = function () { IV.share(r, rows, "this"); };
    root.querySelector('[data-act="del-one"]').onclick = function () {
      if (!window.confirm("Delete this report? It cannot be brought back.")) return;
      IV.remove(r).then(function (ok) { if (ok) { location.hash = ""; load(); } else document.getElementById("yi-stat").textContent = "Could not delete it: try again."; });
    };
    var h = root.querySelector(".iv-score__h"); if (h) h.focus();
    window.scrollTo(0, 0);
  }

  root.addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b) return;
    var act = b.getAttribute("data-act"), f = b.getAttribute("data-f");
    if (f) { filter = f; render(); return; }
    if (act === "more") { showAll = true; render(); }
    else if (act === "share") IV.share(null, shown(), "all");
    else if (act === "upload") {
      b.disabled = true;
      IV.upload().then(function (n) { if (n < 0) { b.disabled = false; document.getElementById("yi-stat").textContent = "Could not reach your account: try again."; } else load(); });
    } else if (act === "del-all") {
      if (!window.confirm("Delete every mock interview report" + (where === "account" ? " in your account and in this browser" : " in this browser") + "? They cannot be brought back.")) return;
      IV.removeAll().then(function (ok) { if (ok) load(); else document.getElementById("yi-stat").textContent = "Could not delete them: try again."; });
    }
  });
  window.addEventListener("hashchange", function () { if (rows.length) render(); });

  function load() {
    root.innerHTML = '<p class="iv-small" style="text-align:center">Loading your interviews…</p>';
    IV.list().then(function (o) {
      rows = o.rows; where = o.where; localN = o.local || 0;
      if (filter !== "all" && !rows.some(function (r) { return r.track === filter; })) filter = "all";
      render();
      if (o.error) root.insertAdjacentHTML("afterbegin", '<p class="iv-small" style="text-align:center">Could not reach your account: showing the reports kept in this browser.</p>');
    });
  }
  document.documentElement.classList.add("iv--js");
  load();
})();
