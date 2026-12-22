// The site's own price chart, on a canvas: candles, line or area; averages, Bollinger, volume, RSI and MACD; another
// symbol over it; drawings. Live Markets shows it with every tool, Crypto and Connections plain.
//
//   var c = AndraChart(element, { s: "NVDA", name: "Nvidia", range: "6M", type: "Candles", on: {"SMA 50": 1}, plain: true });
//   c.set({ s, name, range, tf, type, cmp, tool })   change any of them
//   c.toggle("RSI")   c.clear()   c.state   c.stop()
//
// Prices come through AndraLive.candles; while the chart is in view they are asked again every minute.
(function () {
  "use strict";
  var L = window.AndraLive;
  if (!L) return;
  var UP = "#16a354", DOWN = "#d6303a", INK = "#f2f3f3", SOFT = "#c3cad6", GREY = "#8b9093", DAY = 86400;
  var COL = { "SMA 20": "#5aa9ff", "SMA 50": "#e8d45c", "SMA 200": "#b48cff", "Bollinger": "#4fd1d9" }, CMP = "#ff9f43";
  // A range: [candle length, how many days back; 0 is everything].
  var RANGES = { "1D": ["5m", 1], "5D": ["1h", 5], "1M": ["1h", 31], "3M": ["1d", 92], "6M": ["1d", 183], "1Y": ["1d", 366], "2Y": ["1d", 731], "5Y": ["1wk", 1827], "All": ["1wk", 0] };

  function sma(a, n) { var s = 0; return a.map(function (v, i) { s += v; if (i >= n) s -= a[i - n]; return i >= n - 1 ? s / n : null; }); }
  function ema(a, n) { var k = 2 / (n + 1), x = null; return a.map(function (v) { return (x = x == null ? v : v * k + x * (1 - k)); }); }
  function rsi(c, n) {
    var g = 0, l = 0;
    return c.map(function (v, i) {
      if (!i) return null;
      var d = v - c[i - 1], u = Math.max(d, 0), w = Math.max(-d, 0);
      if (i <= n) { g += u / n; l += w / n; } else { g = (g * (n - 1) + u) / n; l = (l * (n - 1) + w) / n; }
      return i < n ? null : 100 - 100 / (1 + g / (l || 1e-9));
    });
  }
  function always(s) { return /(=X|=F|-USD)$/.test(s); }
  function backTo(b, s, days) {
    // the first bar of the last `days`: by the clock where a market never shuts, by sessions for the short ranges elsewhere
    if (!days) return 0;
    var i = b.length - 1, end = b[i][0];
    if (days <= 5 && !always(s)) { var seen = 1, d = Math.floor(end / DAY); while (i > 0) { var e = Math.floor(b[i - 1][0] / DAY); if (e !== d) { if (seen === days) break; seen++; d = e; } i--; } return i; }
    while (i > 0 && b[i - 1][0] >= end - days * DAY) i--;
    return i;
  }

  window.AndraChart = function (host, o) {
    host.classList.add("lc");
    host.innerHTML = '<canvas tabindex="0" role="img"></canvas><div class="lc-r"></div><p class="lc-w" role="status"></p>';
    var cv = host.firstChild, rd = cv.nextSibling, wait = rd.nextSibling;
    var T = { s: o.s, name: o.name || o.s, range: o.range || "6M", tf: "1d", type: o.type || "Candles", on: Object.assign({}, o.on), cmp: null, cmpName: "", tool: "cur", dr: [], n: 130, off: 0 };
    var S = null, C = null, V = null, m = null, at = null, drag = null, tmp = null, turn = 0, seen = true, dead = false;
    T.tf = RANGES[T.range][0];

    function prepare(b) {
      var c = b.map(function (k) { return k[4]; }), mid = sma(c, 20), e1 = ema(c, 12), e2 = ema(c, 26);
      var sd = c.map(function (v, i) { if (i < 19) return null; var q = 0; for (var j = i - 19; j <= i; j++) q += (c[j] - mid[i]) * (c[j] - mid[i]); return Math.sqrt(q / 20); });
      var d = e1.map(function (v, i) { return v - e2[i]; });
      return { b: b, s: { "SMA 20": mid, "SMA 50": sma(c, 50), "SMA 200": sma(c, 200) }, bu: mid.map(function (v, i) { return v == null ? null : v + 2 * sd[i]; }), bl: mid.map(function (v, i) { return v == null ? null : v - 2 * sd[i]; }), r: rsi(c, 14), m: d, ms: ema(d, 9) };
    }
    function say(t, again) {
      wait.textContent = t; wait.hidden = !t;
      if (again) { var b = document.createElement("button"); b.type = "button"; b.textContent = "Try again"; b.onclick = function () { load(false); }; wait.appendChild(document.createTextNode(" ")); wait.appendChild(b); }
    }
    // keep: the same symbol asked again, so the reader's place in the chart stays
    function load(keep) {
      var me = ++turn, s = T.s, tf = T.tf, cmp = T.cmp;
      if (!keep) { S = null; C = null; rd.textContent = ""; draw(); say("Loading the prices…"); }
      var other = cmp ? L.candles(cmp, tf).catch(function () { return null; }) : Promise.resolve(null);
      return Promise.all([L.candles(s, tf).catch(function (e) { return o.fallback ? o.fallback(s, tf, e) : Promise.reject(e); }), other]).then(function (got) {
        if (me !== turn || dead) return;
        var b = (got[0].c || []).slice();
        if (b.length < 2) throw new Error("empty");
        var grew = S ? b.length - S.b.length : 0;
        S = prepare(b); C = got[1] && got[1].c;
        if (got[0].name && T.name === T.s) { T.name = got[0].name; if (o.onname) o.onname(T.name); }
        if (!keep) { T.off = 0; if (T.range) T.n = Math.max(12, b.length - backTo(b, s, RANGES[T.range][1])); } else if (T.off && grew > 0) T.off += grew;
        T.n = Math.min(T.n, b.length);
        cv.setAttribute("aria-label", (window.AndraI18n ? window.AndraI18n.t("Price chart") : "Price chart") + ": " + T.name);
        say(""); draw();
      }).catch(function (e) { if (me === turn && !dead && !S) say(e && e.status === 404 ? "There are no prices for this symbol." : "The prices did not load.", !(e && e.status === 404)); });
    }

    function draw() {
      var W = cv.clientWidth, H = cv.clientHeight, r = Math.min(window.devicePixelRatio || 1, 2), g = cv.getContext("2d");
      if (!W || !H) return;
      cv.width = W * r; cv.height = H * r; g.scale(r, r);
      if (!S) return;
      var N = S.b.length, b1 = N - T.off, b0 = Math.max(0, b1 - T.n), n = b1 - b0, R = W < 600 ? 58 : 66, B = 24, pw = W - R, i;
      var subs = ["RSI", "MACD"].filter(function (k) { return T.on[k]; }), sh = subs.length ? Math.min(110, H * .17) : 0, mh = H - B - sh * subs.length;
      var bw = pw / (T.n + Math.max(2, T.n * .04)), X = function (j) { return (j - b0 + .5 + (T.n - n)) * bw; };
      var v = S.b.slice(b0, b1), lo = Infinity, hi = -Infinity;
      v.forEach(function (k) { lo = Math.min(lo, k[3]); hi = Math.max(hi, k[2]); });
      var l0 = lo, h0 = hi;
      ["SMA 20", "SMA 50", "SMA 200"].forEach(function (k) { if (T.on[k]) S.s[k].slice(b0, b1).forEach(function (x) { if (x != null && x > l0 * .93 && x < h0 * 1.07) { lo = Math.min(lo, x); hi = Math.max(hi, x); } }); });
      var cb = null, intra = T.tf === "5m" || T.tf === "1h";
      if (C) {
        // the other symbol set to this one's first close shown, matched by the time or, for days and weeks, by the day
        var key = function (t) { return intra ? t : T.tf === "1wk" ? Math.floor((t / DAY + 3) / 7) : Math.floor(t / DAY); }, map = {}, from = null;
        C.forEach(function (k) { map[key(k[0])] = k[4]; });
        cb = v.map(function (k) { var x = map[key(k[0])]; if (x == null) return null; if (from == null) from = x / k[4]; return x / from; });
        cb.forEach(function (x) { if (x != null) { lo = Math.min(lo, x); hi = Math.max(hi, x); } });
      }
      var pad = (hi - lo) * .08 || Math.abs(hi) * .01 || 1; lo -= pad * (T.on.Volume ? 2 : 1); hi += pad * (o.plain ? 1.4 : W < 600 ? 4 : 1.6);
      var Y = function (x) { return (hi - x) / (hi - lo) * mh; }, iY = function (y) { return hi - y / mh * (hi - lo); }, dp = L.digits(T.s, S.b[N - 1][4]);
      V = { X: X, Y: Y, iX: function (x) { return x / bw - .5 - (T.n - n) + b0; }, iY: iY, pw: pw, mh: mh, b0: b0, b1: b1 };
      g.font = "11px Inter,sans-serif"; g.lineWidth = 1;
      function seg(x1, y1, x2, y2, c) { g.strokeStyle = c; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); }
      function tag(y, c, t) { g.fillStyle = c; g.fillRect(pw + 2, y - 9, R - 2, 18); g.fillStyle = "#fff"; g.fillText(t, pw + 7, y + 4); }
      var raw = (hi - lo) / 9, pow = Math.pow(10, Math.floor(Math.log10(raw))), st = [1, 2, 2.5, 5, 10].map(function (x) { return x * pow; }).filter(function (x) { return x >= raw; })[0];
      var ad = Math.max(0, Math.min(8, hi < 1000 ? Math.max(2, -Math.floor(Math.log10(st) + 1e-9)) : -Math.floor(Math.log10(st) + 1e-9)));
      for (var y = Math.ceil(lo / st) * st; y < hi; y += st) { seg(0, Y(y), pw, Y(y), "rgba(242,243,243,.06)"); if (Y(y) > 8) { g.fillStyle = GREY; g.fillText(L.f(y, ad), pw + 8, Y(y) + 4); } }
      var lt = "", lx = -99, longr = v[n - 1][0] - v[0][0] > 900 * DAY, oneday = v[n - 1][0] - v[0][0] < 1.6 * DAY;
      function label(t) { var d = new Date(t * 1000), z = "UTC"; return oneday ? d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: z }) : intra ? d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: z }) : longr ? String(d.getUTCFullYear()) : d.toLocaleDateString("en-GB", { month: "short", year: d.getUTCMonth() === 0 ? "numeric" : undefined, timeZone: z }).replace("Sept", "Sep"); }
      v.forEach(function (k, j) { var l = label(k[0]), x = X(b0 + j); if (l !== lt && j && x - lx > 74 && x > 20 && x < pw - 20) { lx = x; seg(x, 0, x, H - B, "rgba(242,243,243,.05)"); g.fillStyle = GREY; g.textAlign = "center"; g.fillText(l, x, H - 8); g.textAlign = "left"; } lt = l; });
      g.save(); g.beginPath(); g.rect(0, 0, pw, mh); g.clip();
      if (T.on.Volume) { var mx = Math.max.apply(null, v.map(function (k) { return k[5]; })); if (mx) v.forEach(function (k, j) { var h = k[5] / mx * mh * .16; g.fillStyle = k[4] >= k[1] ? "rgba(22,163,84,.38)" : "rgba(214,48,58,.38)"; g.fillRect(X(b0 + j) - bw * .36, mh - h, bw * .72, h); }); }
      function path(a, c, w, yy) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); var on = 0; a.forEach(function (x, j) { if (x == null) return; var xx = X(b0 + j), y2 = yy(x); if (on) g.lineTo(xx, y2); else g.moveTo(xx, y2); on = 1; }); g.stroke(); g.lineWidth = 1; }
      if (T.on.Bollinger) { path(S.bu.slice(b0, b1), "rgba(79,209,217,.8)", 1, Y); path(S.bl.slice(b0, b1), "rgba(79,209,217,.8)", 1, Y); }
      if (T.type === "Candles") v.forEach(function (k, j) { var x = X(b0 + j), w = Math.max(1, bw * .7); g.fillStyle = k[4] >= k[1] ? UP : DOWN; seg(x, Y(k[2]), x, Y(k[3]), g.fillStyle); g.fillRect(x - w / 2, Y(Math.max(k[1], k[4])), w, Math.max(1, Math.abs(Y(k[1]) - Y(k[4])))); });
      else {
        if (T.type === "Area") { var G = g.createLinearGradient(0, 0, 0, mh); G.addColorStop(0, "rgba(190,205,255,.34)"); G.addColorStop(1, "rgba(190,205,255,0)"); g.fillStyle = G; g.beginPath(); g.moveTo(X(b0), mh); v.forEach(function (k, j) { g.lineTo(X(b0 + j), Y(k[4])); }); g.lineTo(X(b1 - 1), mh); g.fill(); }
        path(v.map(function (k) { return k[4]; }), INK, 1.7, Y);
      }
      ["SMA 20", "SMA 50", "SMA 200"].forEach(function (k) { if (T.on[k]) path(S.s[k].slice(b0, b1), COL[k], 1.3, Y); });
      if (cb) path(cb, CMP, 1.6, Y);
      // drawings are kept by time, so they stay on their candles as new ones come
      var bars = S.b, place = function (t) { var a = 0, z = N - 1; while (a < z) { var h = (a + z) >> 1; if (bars[h][0] < t) a = h + 1; else z = h; } return a; };
      T.dr.concat(tmp || []).filter(function (q) { return q.s === T.s; }).forEach(function (q) {
        var x1 = X(place(q.a[0])), y1 = Y(q.a[1]), x2 = X(place(q.b[0])), y2 = Y(q.b[1]);
        g.strokeStyle = INK; g.lineWidth = 1.3; g.beginPath();
        if (q.k === "hl") { g.moveTo(0, y1); g.lineTo(pw, y1); } else if (q.k === "tr") { g.moveTo(x1, y1); g.lineTo(x2, y2); }
        else if (q.k === "re") { g.fillStyle = "rgba(242,243,243,.08)"; g.fillRect(x1, y1, x2 - x1, y2 - y1); g.rect(x1, y1, x2 - x1, y2 - y1); }
        else [0, .236, .382, .5, .618, .786, 1].forEach(function (z) { var y = y2 + (y1 - y2) * z; g.moveTo(Math.min(x1, x2), y); g.lineTo(Math.max(x1, x2), y); g.fillStyle = SOFT; g.fillText((z * 100).toFixed(1) + "%  " + L.f(iY(y), dp), Math.max(x1, x2) + 6, y + 4); });
        g.stroke(); g.lineWidth = 1;
      });
      g.restore();
      subs.forEach(function (k, j) {
        var t = mh + j * sh; seg(0, t + .5, W, t + .5, "rgba(242,243,243,.14)");
        if (k === "RSI") {
          var y = function (x) { return t + 8 + (100 - x) / 100 * (sh - 16); };
          g.fillStyle = "rgba(180,140,255,.07)"; g.fillRect(0, y(70), pw, y(30) - y(70)); g.setLineDash([3, 4]);
          [70, 30].forEach(function (z) { seg(0, y(z), pw, y(z), "rgba(242,243,243,.2)"); g.fillStyle = GREY; g.fillText(z, pw + 8, y(z) + 4); });
          g.setLineDash([]); path(S.r.slice(b0, b1), "#b48cff", 1.4, y); g.fillStyle = SOFT; g.fillText("RSI 14  " + (S.r[b1 - 1] || 0).toFixed(1), 12, t + 16);
        } else {
          var a = S.m.slice(b0, b1), s = S.ms.slice(b0, b1), most = Math.max.apply(null, a.concat(s).map(Math.abs)) || 1, ym = function (x) { return t + sh / 2 - x / most * (sh / 2 - 10); };
          a.forEach(function (x, q) { var h = x - s[q]; g.fillStyle = h >= 0 ? "rgba(22,163,84,.6)" : "rgba(214,48,58,.6)"; g.fillRect(X(b0 + q) - bw * .36, Math.min(ym(0), ym(h)), bw * .72, Math.abs(ym(h) - ym(0))); });
          path(a, "#5aa9ff", 1.3, ym); path(s, CMP, 1.3, ym); g.fillStyle = SOFT; g.fillText("MACD 12 26 9", 12, t + 16);
        }
      });
      var Z = S.b[N - 1], lc = Z[4] >= (S.b[N - 2] || Z)[4] ? UP : DOWN;
      if (Y(Z[4]) > 0 && Y(Z[4]) < mh) { g.setLineDash([2, 3]); seg(0, Y(Z[4]), pw, Y(Z[4]), lc); g.setLineDash([]); tag(Y(Z[4]), lc, L.f(Z[4], dp)); }
      i = b1 - 1;
      if (at != null) i = Math.max(b0, Math.min(b1 - 1, at)); else if (m && m[0] < pw && !drag) i = Math.max(b0, Math.min(b1 - 1, Math.round(V.iX(m[0]))));
      if (at != null || (m && m[0] < pw && !drag)) {
        var my = at != null ? Y(S.b[i][4]) : m[1];
        g.setLineDash([4, 4]); seg(X(i), 0, X(i), H - B, "rgba(242,243,243,.4)"); seg(0, my, pw, my, "rgba(242,243,243,.4)"); g.setLineDash([]);
        if (my < mh) tag(my, "#2a2d30", L.f(iY(my), dp));
      }
      read(i, dp, intra);
    }
    function read(i, dp, intra) {
      var k = S.b[i], pv = (S.b[i - 1] || k)[4], c = (k[4] / pv - 1) * 100, w = function (x) { return '<span class="' + L.cls(c) + '">' + L.f(x, dp) + "</span>"; };
      var when = new Date(k[0] * 1000).toLocaleString("en-GB", Object.assign({ day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }, intra ? { hour: "2-digit", minute: "2-digit" } : {})).replace("Sept", "Sep") + (intra ? " UTC" : "");
      var vol = k[5] && (T.on.Volume || o.plain) ? " <i>Vol " + (k[5] >= 1e9 ? L.f(k[5] / 1e9) + "bn" : L.f(k[5] / 1e6, 1) + "m") + "</i>" : "";
      var keys = Object.keys(COL).filter(function (q) { return T.on[q]; }).map(function (q) { return '<span style="color:' + COL[q] + '">' + q + " " + (S.s[q] && S.s[q][i] != null ? L.f(S.s[q][i], dp) : "") + "</span>"; });
      if (C) keys.push('<span style="color:' + CMP + '"><span translate="no">' + L.esc(T.cmpName) + "</span>, rebased</span>");
      rd.innerHTML = "<div><b>" + when + "</b> <i>O " + w(k[1]) + "</i> <i>H " + w(k[2]) + "</i> <i>L " + w(k[3]) + "</i> <i>C " + w(k[4]) + '</i> <span class="' + L.cls(c) + '">' + L.pct(c) + "</span>" + vol + "</div>" + (keys.length ? "<div>" + keys.join(" ") + "</div>" : "");
    }

    // ---- the pointer, the wheel and the keys
    function pos(e) { var r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
    function spot(p) { var i = Math.max(0, Math.min(S.b.length - 1, Math.round(V.iX(p[0])))); return [S.b[i][0], V.iY(p[1])]; }
    cv.onpointerdown = function (e) {
      if (!S) return; var p = pos(e); at = null;
      try { cv.setPointerCapture(e.pointerId); } catch (x) {}
      if (T.tool === "cur") drag = [p[0], T.off]; else { var a = spot(p); tmp = { k: T.tool, s: T.s, a: a, b: a }; }
    };
    cv.onpointermove = function (e) {
      if (!S) return; m = pos(e); at = null;
      if (drag) T.off = Math.max(0, Math.min(S.b.length - Math.min(20, S.b.length), Math.round(drag[1] + (m[0] - drag[0]) / (V.pw / T.n))));
      if (tmp) tmp.b = spot(m);
      draw();
    };
    cv.onpointerup = cv.onpointercancel = function () { drag = null; if (tmp) { T.dr.push(tmp); tmp = null; T.tool = "cur"; if (o.ondraw) o.ondraw(); draw(); } };
    cv.onpointerleave = function () { if (!drag && !tmp) { m = null; draw(); } };
    function zoom(k) { T.n = Math.max(20, Math.min(S.b.length, Math.round(T.n * k))); if (T.range) { T.range = ""; if (o.onzoom) o.onzoom(); } draw(); }
    // the wheel moves the page; it zooms once the chart has been clicked or with Ctrl held
    if (!o.plain) cv.addEventListener("wheel", function (e) { if (!S || !(e.ctrlKey || e.metaKey || document.activeElement === cv)) return; e.preventDefault(); zoom(e.deltaY > 0 ? 1.12 : .89); }, { passive: false });
    cv.addEventListener("keydown", function (e) {
      if (!S) return; var step = e.shiftKey ? 10 : 1;
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") { at = Math.max(0, Math.min(S.b.length - 1, (at == null ? V.b1 - 1 : at) + (e.key === "ArrowLeft" ? -step : step))); if (at < V.b0) T.off = S.b.length - at - T.n; if (at >= V.b1) T.off = S.b.length - at - 1; T.off = Math.max(0, T.off); }
      else if ((e.key === "+" || e.key === "=") && !o.plain) return e.preventDefault(), zoom(.89);
      else if (e.key === "-" && !o.plain) return e.preventDefault(), zoom(1.12);
      else if (e.key === "Escape") at = null; else return;
      e.preventDefault(); draw();
    });
    cv.addEventListener("blur", function () { if (at != null) { at = null; draw(); } });

    var ro = window.ResizeObserver ? new ResizeObserver(function () { draw(); }) : null; if (ro) ro.observe(host);
    var io = window.IntersectionObserver ? new IntersectionObserver(function (e) { seen = e[e.length - 1].isIntersecting; if (seen && !S && !turn) load(false); }, { rootMargin: "300px" }) : null;
    if (io) io.observe(host); else load(false);
    var beat = setInterval(function () { if (seen && S && !document.hidden && !drag && !tmp) load(true); }, 60000);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (!dead) draw(); });

    return {
      state: T,
      set: function (n) {
        var again = false;
        if (n.s && n.s !== T.s) { T.s = n.s; T.name = n.name || n.s; again = true; if (T.cmp === T.s) T.cmp = null; }
        if (n.range) { T.range = n.range; T.tf = RANGES[n.range][0]; again = true; }
        if (n.tf && n.tf !== T.tf) { T.tf = n.tf; T.range = ""; T.n = 130; again = true; }
        if ("cmp" in n) { T.cmp = n.cmp; T.cmpName = n.cmpName || n.cmp || ""; if (!T.cmp) C = null; else again = true; }
        if (n.type) T.type = n.type;
        if (n.tool) T.tool = n.tool;
        if (again) load(false); else draw();
      },
      toggle: function (k) { T.on[k] = !T.on[k]; draw(); },
      clear: function () { T.dr = T.dr.filter(function (q) { return q.s !== T.s; }); draw(); },
      stop: function () { dead = true; clearInterval(beat); if (ro) ro.disconnect(); if (io) io.disconnect(); host.innerHTML = ""; }
    };
  };

  // Crypto's "Live" (tools/page_crypto.py): a plain chart, its range chosen by the page's own chips.
  [].forEach.call(document.querySelectorAll("[data-live-chart]"), function (el) {
    var c = window.AndraChart(el, { s: el.getAttribute("data-live-chart"), name: el.getAttribute("data-name"), range: "1D", plain: true });
    [].forEach.call(document.querySelectorAll('[data-live-ranges="' + el.id + '"] button'), function (b, i, all) {
      b.addEventListener("click", function () { [].forEach.call(all, function (x) { x.setAttribute("aria-pressed", x === b); }); c.set({ range: b.getAttribute("data-r") }); });
    });
  });
})();
