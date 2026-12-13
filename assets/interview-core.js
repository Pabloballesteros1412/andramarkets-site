/* What the Interview simulator (assets/interview-sim.js) and Your interviews (assets/your-interviews.js) share:
   where the reports are kept, how one is scored and written out, and the card to share (owner-approved mock,
   6 Dec 2026, docs/proposals/interviews.html).

   A report is kept in the reader's account when they are signed in (the table interview_reports, through
   assets/league-api.js; docs/interviews.sql), and otherwise in this browser (localStorage, andra-isim, under
   "reports", the last 50). It holds the questions, the ratings, the time and the answers as text: never audio.

   The card is drawn in the page on the site's space with the homepage's horizon of light (assets/horizon.js),
   the horse as it is, the wordmark, the score in Inter 500 and the change on the last interview in green or red
   with its sign: 1200 x 630. Nothing is posted for the reader: each button opens a network with the text and
   the link ready. */
window.AndraIv = (function () {
  "use strict";
  var KEY = "andra-isim", MAXLOCAL = 50;
  var el = document.getElementById("iv-data");
  var D = el ? JSON.parse(el.textContent) : { tracks: [], topics: {} };
  var TRACK = {};
  D.tracks.forEach(function (t) { TRACK[t.id] = t; });
  var L = window.AndraLeague;
  var RATE = { n: "Nailed it", p: "Partly", m: "Missed" };

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function clock(s) { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); }
  function num(v) { var r = Math.round(v * 100) / 100; return String(r); }
  function signed(v) { var r = Math.round(v * 100) / 100; return (r > 0 ? "+" : r < 0 ? "−" : "") + String(Math.abs(r)); }
  var MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function dayOf(iso) { var d = new Date(iso); return isNaN(d) ? "" : d.getDate() + " " + MON[d.getMonth()]; }
  function longDay(iso) { var d = new Date(iso); return isNaN(d) ? "" : d.getDate() + " " + MON[d.getMonth()] + " " + d.getFullYear(); }
  function trackName(id) { return (TRACK[id] || {}).name || id; }
  function lower(s) { return s.charAt(0).toLowerCase() + s.slice(1); }
  function topic(id) { return D.topics[id] || { name: id, href: "" }; }

  // ---- the store in this browser ----
  function store() { try { var v = JSON.parse(localStorage.getItem(KEY)); return v && typeof v === "object" ? v : {}; } catch (e) { return {}; } }
  function keep(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* private mode */ } }

  // ---- a report and its numbers ----
  function tally(rep) {
    var c = { n: 0, p: 0, m: 0 }, said = 0, points = 0;
    rep.items.forEach(function (it) { c[it.r] = (c[it.r] || 0) + 1; (it.k || []).forEach(function (k) { points++; if (k[1]) said++; }); });
    var asked = rep.items.length, pts = c.n + c.p / 2;
    return { c: c, asked: asked, pts: pts, pct: asked ? pts / asked * 100 : 0, said: said, points: points };
  }
  // a row as kept, whichever the place: {id, at, track, len, report, pct, asked, pts, local}
  function row(rep, id, local) {
    var t = tally(rep);
    return { id: id, at: rep.d, track: rep.track, len: rep.len, report: rep, pct: t.pct, asked: t.asked, pts: t.pts, local: !!local };
  }
  function signedIn() { return !!(L && L.signed()); }

  // Every report the reader can see, oldest first: the account's when signed in (and any still in this
  // browser, marked local), else this browser's.
  function list() {
    var local = (store().reports || []).map(function (r, i) { return row(r, "l" + i + "-" + r.d, true); });
    if (!signedIn()) return Promise.resolve({ rows: sort(local), where: "browser" });
    return L.rest("GET", "interview_reports?select=id,created_at,report&order=created_at.asc&limit=300").then(function (a) {
      if (!a.ok) return { rows: sort(local), where: "browser", error: a.error };
      var srv = (a.data || []).filter(function (x) { return x.report && x.report.items; }).map(function (x) {
        x.report.d = x.report.d || x.created_at; return row(x.report, x.id, false);
      });
      return { rows: sort(srv.concat(local)), where: "account", local: local.length };
    });
  }
  function sort(a) { return a.sort(function (x, y) { return new Date(x.at) - new Date(y.at); }); }

  // Keep a finished report: in the account when signed in, else (or if that fails) in this browser.
  function add(rep) {
    var t = tally(rep);
    function here(why) {
      var s = store(); s.reports = (s.reports || []).concat([rep]).slice(-MAXLOCAL); keep(s);
      return { where: "browser", why: why || "" };
    }
    if (!signedIn() || !t.asked) return Promise.resolve(here());
    return L.rest("POST", "interview_reports", { track: rep.track, minutes: rep.len, asked: t.asked, score: Math.round(t.pct * 100) / 100, report: rep })
      .then(function (a) { return a.ok ? { where: "account", id: a.data && a.data[0] && a.data[0].id } : here(a.error); });
  }
  // Move the reports kept in this browser into the account.
  function upload() {
    var s = store(), reps = s.reports || [];
    if (!signedIn() || !reps.length) return Promise.resolve(0);
    var body = reps.map(function (rep) { var t = tally(rep); return { track: rep.track, minutes: rep.len, asked: t.asked, score: Math.round(t.pct * 100) / 100, report: rep }; });
    return L.rest("POST", "interview_reports", body).then(function (a) {
      if (!a.ok) return -1;
      var s2 = store(); delete s2.reports; keep(s2); return reps.length;
    });
  }
  function remove(r) {
    if (r.local) {
      var s = store(); s.reports = (s.reports || []).filter(function (x) { return x.d !== r.report.d; }); keep(s);
      return Promise.resolve(true);
    }
    return L.rest("DELETE", "interview_reports?id=eq." + encodeURIComponent(r.id)).then(function (a) { return a.ok; });
  }
  function removeAll() {
    var s = store(); delete s.reports; keep(s);
    if (!signedIn()) return Promise.resolve(true);
    return L.rest("DELETE", "interview_reports?id=not.is.null").then(function (a) { return a.ok; });
  }

  // ---- what to work on: up to three things, from the report's own answers ----
  function plan(rep, secs) {
    var out = [], by = {};
    rep.items.forEach(function (it) {
      var b = by[it.t] || (by[it.t] = { m: [], p: 0, n: 0, said: 0, pts: 0, gaps: 0, k: 0 });
      if (it.r === "m") b.m.push(it.q); else if (it.r === "p") b.p++; else b.n++;
      var k = it.k || [];
      if (k.length) { b.k++; var s = k.filter(function (x) { return x[1]; }).length; b.said += s; b.pts += k.length; if (s < k.length) b.gaps++; }
    });
    var ids = Object.keys(by);
    var missed = ids.filter(function (t) { return by[t].m.length; }).sort(function (a, b) { return by[b].m.length - by[a].m.length; });
    missed.slice(0, 2).forEach(function (t) {
      var tp = topic(t), m = by[t].m;
      out.push({ h: tp.name + ": go over it again.", p: (m.length === 1 ? "You missed “" + m[0] + "”" : "You missed " + m.length + " of its questions") + ".", t: t });
    });
    var gaps = ids.filter(function (t) { return by[t].k >= 2 && by[t].gaps >= 2 && out.every(function (o) { return o.t !== t; }); })
      .sort(function (a, b) { return by[a].said / by[a].pts - by[b].said / by[b].pts; });
    if (gaps[0] && out.length < 3) {
      var g = by[gaps[0]];
      out.push({ h: topic(gaps[0]).name + ": say the key points.", p: "In " + g.gaps + " of " + g.k + " answers you left out a key point the model answer makes.", t: gaps[0] });
    }
    var spoken = rep.items.filter(function (it) { return it.s > 0; });
    var long = spoken.filter(function (it) { return it.s > secs + 5; });
    var short = spoken.filter(function (it) { return it.s < 25 && it.r !== "n"; });
    if (out.length < 3 && long.length) {
      var top = long.reduce(function (a, b) { return b.s > a.s ? b : a; });
      out.push({ h: "Keep it under " + (secs % 60 ? clock(secs) : secs / 60 + " minute" + (secs > 60 ? "s" : "")) + ".", p: (long.length === 1 ? "One answer" : long.length + " answers") + " ran past the clock; the longest " + clock(top.s) + "." });
    } else if (out.length < 3 && short.length >= 2) {
      out.push({ h: "Say more.", p: short.length + " answers you did not nail took under 25 seconds: give the reason, then an example or a number." });
    }
    return out;
  }

  // ---- a report as a page section; prev is the reader's last report on the same track, if any ----
  function renderReport(r, prev, best, opts) {
    opts = opts || {};
    var rep = r.report, t = tally(rep), secs = rep.secs || 120;
    var by = {}, order = [];
    rep.items.forEach(function (it) {
      if (!by[it.t]) { by[it.t] = { n: 0, p: 0, m: 0, said: 0, pts: 0 }; order.push(it.t); }
      by[it.t][it.r]++;
      (it.k || []).forEach(function (k) { by[it.t].pts++; if (k[1]) by[it.t].said++; });
    });
    var rows = order.map(function (id) {
      var tp = topic(id), b = by[id];
      return "<tr><td>" + (tp.href ? '<a href="' + esc(tp.href) + '">' + esc(tp.name) + "</a>" : esc(tp.name)) + '</td><td class="n">' + b.n + '</td><td class="n">' + b.p + '</td><td class="n">' + b.m
        + '</td><td class="n hide">' + (b.pts ? b.said + " of " + b.pts : "–") + "</td></tr>";
    }).join("");
    var line;
    if (best && best.id === r.id && prev) line = "Your best in " + lower(trackName(rep.track)) + ". Last time " + num(prev.pts) + " of " + prev.asked + ".";
    else if (prev) line = "Last time " + num(prev.pts) + " of " + prev.asked + (best ? "; your best " + num(best.pts) + " of " + best.asked + ", " + dayOf(best.at) : "") + ".";
    else line = "Your first mock interview in " + lower(trackName(rep.track)) + ".";
    var items = plan(rep, secs).map(function (p) {
      var tp = p.t ? topic(p.t) : null;
      return "<li><div><b>" + esc(p.h) + "</b><p>" + esc(p.p) + (tp && tp.href ? ' <a class="iv-link" href="' + esc(tp.href) + '">' + esc(tp.name) + "</a>" : "") + "</p></div></li>";
    }).join("");
    var answers = rep.items.map(function (it, i) {
      var meta = RATE[it.r] + (it.s ? " · " + clock(it.s) : "");
      return "<details" + (i === 0 ? " open" : "") + "><summary>" + esc(it.q) + "<span>" + meta + "</span></summary><p>" + (it.x ? esc(it.x) : '<span class="iv-small">No answer written down: answered aloud without the microphone.</span>') + "</p></details>";
    }).join("");
    return '<div class="iv-col">'
      + '<div class="iv-score"><p class="iv-lab">' + esc(trackName(rep.track)) + " · " + (parseInt(rep.len, 10) || 0) + " minutes · " + esc(longDay(rep.d)) + "</p>"
      + '<h2 tabindex="-1" class="iv-score__h"><b>' + num(t.pts) + '<small> of ' + t.asked + "</small></b></h2><p>" + esc(line) + "</p>"
      + (t.asked < (rep.planned || t.asked) ? '<p class="iv-small" style="margin-top:6px">Ended after ' + t.asked + " of " + rep.planned + " questions.</p>" : "") + "</div>"
      + '<div class="iv-gap--s"></div><p class="iv-lab">By topic</p>'
      + '<div class="iv-tw"><table class="iv-t"><caption class="visually-hidden">Ratings by topic</caption><thead><tr><th scope="col">Topic</th><th scope="col" class="n">Nailed</th><th scope="col" class="n">Partly</th><th scope="col" class="n">Missed</th><th scope="col" class="n hide">Key points said</th></tr></thead><tbody>' + rows + "</tbody></table></div>"
      + '<div class="iv-gap--s"></div><p class="iv-lab">What to work on before the next one</p>'
      + (items ? '<ol class="iv-plan">' + items + "</ol>" : '<p class="iv-small">Nothing stands out: every answer was nailed and on time. Try a longer interview or another division.</p>')
      + '<div class="iv-gap--s"></div><p class="iv-lab">Every answer</p><div class="iv-qs">' + answers + "</div>"
      + (opts.foot || "") + "</div>";
  }

  // ---- the card ----
  var FS = ["precision highp float;", "uniform vec2 uRes,uH; uniform float uAspect,uR;",
    "void main(){ vec2 uv=gl_FragCoord.xy/uRes*2.0-1.0; vec2 p=vec2(uv.x*uAspect,uv.y); vec3 col=vec3(0.0);",
    "  vec2 c=vec2(0.0,uH.y-uR); float dist=length(p-c)-uR; float ax=abs(p.x);",
    "  float reach=uAspect*1.25+0.4; float lit=1.0-smoothstep(reach*0.72,reach+0.001,ax);",
    "  float fall=exp(-ax*0.85); float line=exp(-abs(dist)*260.0)*(0.16+0.62*fall)+exp(-abs(dist)*60.0)*0.10*fall;",
    "  float atm=dist>0.0?exp(-dist*6.5)*0.17*fall:exp(dist*13.0)*0.085*fall;",
    "  float core=exp(-length(vec2(ax*4.2,(p.y-uH.y)*8.0)))*0.42; float streak=exp(-ax*55.0)*exp(-abs(p.y-uH.y)*2.4)*0.16;",
    "  col+=vec3(1.0)*((line+atm)*lit+core+streak); gl_FragColor=vec4(col,1.0); }"].join("\n");
  var HZ = null;
  function horizon(W, H, hy, R) {
    if (HZ) return HZ;
    var c = document.createElement("canvas"); c.width = W; c.height = H;
    var gl = c.getContext("webgl", { alpha: false, preserveDrawingBuffer: true }); if (!gl) return null;
    function sh(t, src) { var o = gl.createShader(t); gl.shaderSource(o, src); gl.compileShader(o); return o; }
    var pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, "attribute vec2 aQ; void main(){ gl_Position=vec4(aQ*2.0-1.0,0.0,1.0); }"));
    gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null;
    gl.useProgram(pr);
    var b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    var a = gl.getAttribLocation(pr, "aQ"); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    gl.viewport(0, 0, W, H);
    gl.uniform2f(gl.getUniformLocation(pr, "uRes"), W, H); gl.uniform1f(gl.getUniformLocation(pr, "uAspect"), W / H);
    gl.uniform2f(gl.getUniformLocation(pr, "uH"), 0, hy); gl.uniform1f(gl.getUniformLocation(pr, "uR"), R);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return (HZ = c);
  }
  var IMG = {};
  function image(src) { return IMG[src] || (IMG[src] = new Promise(function (ok) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = function () { ok(null); }; i.src = src; })); }
  function spaced(g, t, x, y, sp) {
    var w = 0, i; for (i = 0; i < t.length; i++) w += g.measureText(t[i]).width + (i < t.length - 1 ? sp : 0);
    var cx = x - w / 2; for (i = 0; i < t.length; i++) { g.fillText(t[i], cx, y); cx += g.measureText(t[i]).width + sp; }
  }
  // d: {sub, big, small, pts (a change in points, or null), tail, plain}
  function drawCard(cv, d) {
    var g = cv.getContext("2d"), W = 1200, H = 630, F = getComputedStyle(document.body).fontFamily;
    var INK = "#f2f3f3", INK2 = "#a3a8aa", INK3 = "#6e7477";
    return Promise.all([image(cv.getAttribute("data-space")), image(cv.getAttribute("data-horse")), document.fonts ? document.fonts.ready : null]).then(function (im) {
      g.textAlign = "left"; g.textBaseline = "alphabetic";
      g.fillStyle = "#000"; g.fillRect(0, 0, W, H);
      var sp = im[0];
      if (sp) { var k = Math.max(W / sp.width, H / sp.height); g.globalAlpha = 0.75; g.drawImage(sp, (W - sp.width * k) / 2, (H - sp.height * k) / 2, sp.width * k, sp.height * k); g.globalAlpha = 1; }
      var hy = -0.62, R = 3.6;
      g.fillStyle = "#000"; g.beginPath(); g.arc(W / 2, (1 - (hy - R)) / 2 * H, R * H / 2, 0, Math.PI * 2); g.fill();
      var hz = horizon(W, H, hy, R);
      if (hz) { g.globalCompositeOperation = "screen"; g.drawImage(hz, 0, 0); g.globalCompositeOperation = "source-over"; }
      // the horse stands on a black ground: "lighten" lets the space show through it and leaves the horse as it is
      if (im[1]) { g.globalCompositeOperation = "lighten"; g.drawImage(im[1], W / 2 - 50, 28, 100, 100); g.globalCompositeOperation = "source-over"; }
      g.fillStyle = INK; g.font = "500 17px " + F; spaced(g, "ANDRA MARKETS", W / 2, 146, 6.5);
      g.fillStyle = INK2; g.font = "400 26px " + F; g.textAlign = "center"; g.fillText(d.sub, W / 2, 240); g.textAlign = "left";
      // the score, in the wordmark's type
      var size = 112, s2 = Math.round(size * 0.34);
      g.font = "500 " + size + "px " + F; var w1 = g.measureText(d.big).width + (d.small ? size * 0.05 : 0);
      g.font = "500 " + s2 + "px " + F; var w2 = d.small ? g.measureText(d.small).width : 0;
      var sx = W / 2 - (w1 + w2) / 2;
      g.fillStyle = INK; g.font = "500 " + size + "px " + F; g.fillText(d.big, sx, 360);
      if (d.small) { g.fillStyle = INK3; g.font = "500 " + s2 + "px " + F; g.fillText(d.small, sx + w1, 360); }
      // the change: green or red with its sign, the rest in ink
      g.font = "500 26px " + F;
      if (d.pts != null) {
        var a = signed(d.pts), b = " " + d.tail, w = g.measureText(a + b).width, x = W / 2 - w / 2;
        g.fillStyle = d.pts > 0 ? "#1fd27a" : d.pts < 0 ? "#ff4b52" : INK2; g.fillText(a, x, 418);
        g.fillStyle = INK2; g.fillText(b, x + g.measureText(a).width, 418);
      } else if (d.plain) { g.fillStyle = INK2; g.textAlign = "center"; g.fillText(d.plain, W / 2, 418); g.textAlign = "left"; }
      g.fillStyle = INK3; g.font = "400 18px " + F; g.textAlign = "center"; g.fillText(d.foot, W / 2, 600); g.textAlign = "left";
    });
  }

  // What each card says. rows: every report, oldest first; r: the one in hand (for "this" and "best").
  function cardData(kind, r, rows, host) {
    var foot = host + "/interview-simulator";
    if (kind === "all") {
      var n = rows.length, last = rows.slice(-5), first = rows.slice(0, 5);
      var avg = function (a) { return a.reduce(function (s, x) { return s + x.pct; }, 0) / a.length; };
      var d = { sub: n === 1 ? "My first mock interview" : "My last " + Math.min(5, n) + " mock interviews, on average", big: Math.round(avg(last)) + "%", small: "", foot: foot };
      if (n >= 6) { d.pts = avg(last) - avg(first); d.tail = "points on my first five"; }
      else d.plain = n + " mock interview" + (n === 1 ? "" : "s") + " so far";
      d.text = "My last " + Math.min(5, n) + " mock interviews on Andra Markets: " + Math.round(avg(last)) + "% on average" + (n >= 6 ? ", " + signed(d.pts) + " points on my first five." : ".");
      return d;
    }
    var same = rows.filter(function (x) { return x.track === r.track; });
    var pick = r, before;
    if (kind === "best") pick = same.reduce(function (a, b) { return b.pct > a.pct ? b : a; }, r);
    var name = lower(trackName(pick.track));
    var d2 = { sub: (kind === "best" ? "My best " : "") + trackName(pick.track) + " mock interview", big: num(pick.pts), small: "/" + pick.asked, foot: foot };
    if (kind === "best") {
      before = same[0];
      if (before && before !== pick) { d2.pts = pick.pct - before.pct; d2.tail = "points on my first"; }
      else d2.plain = same.length > 1 ? "My first was my best" : "My first " + name + " mock interview";
    } else {
      var i = same.indexOf(pick); before = i > 0 ? same[i - 1] : null;
      if (before) { d2.pts = pick.pct - before.pct; d2.tail = "points on my last interview"; }
      else d2.plain = "My first " + name + " mock interview";
    }
    d2.text = "I scored " + num(pick.pts) + " of " + pick.asked + " in " + (kind === "best" ? "my best " : "a ") + name + " mock interview on Andra Markets"
      + (d2.pts != null ? ", " + signed(d2.pts) + " " + d2.tail.replace("my ", "my ") + "." : ".");
    return d2;
  }

  // The dialog: opened with the report in hand (or none, for "all"), and the rows to compare with.
  function share(r, rows, start) {
    var dlg = document.getElementById("iv-share"); if (!dlg) return;
    var cv = dlg.querySelector("canvas"), stat = dlg.querySelector(".iv-sstat"), url = dlg.getAttribute("data-url");
    var host = url.replace(/^https?:\/\//, "").replace(/\/interview-simulator\/?$/, "").replace(/^www\./, "");
    var chips = [].slice.call(dlg.querySelectorAll("[data-card]")), kind = start || (r ? "this" : "all");
    chips.forEach(function (b) {
      var k = b.getAttribute("data-card");
      b.hidden = (k !== "all" && !r) || (k === "best" && r && rows.filter(function (x) { return x.track === r.track; }).length < 2);
    });
    function render() {
      chips.forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-card") === kind)); });
      var d = cardData(kind, r, rows, host);
      cv.setAttribute("aria-label", d.text);
      stat.textContent = "";
      drawCard(cv, d);
      var t = encodeURIComponent(d.text), u = encodeURIComponent(url);
      dlg.querySelector('[data-net="x"]').href = "https://twitter.com/intent/tweet?text=" + t + "&url=" + u;
      dlg.querySelector('[data-net="li"]').href = "https://www.linkedin.com/sharing/share-offsite/?url=" + u;
      dlg.querySelector('[data-net="wa"]').href = "https://wa.me/?text=" + encodeURIComponent(d.text + " " + url);
      dlg.querySelector('[data-net="tg"]').href = "https://t.me/share/url?url=" + u + "&text=" + t;
      dlg.setAttribute("data-text", d.text + " " + url);
    }
    dlg.onclick = function (e) {
      var b = e.target.closest("button");
      if (e.target === dlg || (b && b.hasAttribute("data-close"))) { close(); return; }
      if (!b) return;
      if (b.hasAttribute("data-card")) { kind = b.getAttribute("data-card"); render(); }
      else if (b.hasAttribute("data-copy")) {
        var text = dlg.getAttribute("data-text");
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { stat.textContent = "Text and link copied."; }, function () { stat.textContent = "Could not copy: " + text; });
        else stat.textContent = "Copy it by hand: " + text;
      } else if (b.hasAttribute("data-save")) {
        cv.toBlob(function (blob) {
          if (!blob) return;
          var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "andra-markets-mock-interview.png";
          document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
          stat.textContent = "Image saved.";
        }, "image/png");
      }
    };
    var back = document.activeElement;
    function close() { dlg.hidden = true; document.removeEventListener("keydown", onKey); if (back && back.focus) back.focus(); }
    function onKey(e) { if (e.key === "Escape") close(); }
    document.addEventListener("keydown", onKey);
    dlg.hidden = false;
    render();
    var h = dlg.querySelector("h2"); if (h) h.focus();
  }

  return { D: D, TRACK: TRACK, RATE: RATE, esc: esc, clock: clock, num: num, signed: signed, dayOf: dayOf, longDay: longDay,
    trackName: trackName, topic: topic, store: store, keep: keep, tally: tally, row: row, list: list, add: add, upload: upload,
    remove: remove, removeAll: removeAll, renderReport: renderReport, share: share, signedIn: signedIn };
})();
