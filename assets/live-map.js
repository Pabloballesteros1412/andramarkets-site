// The marks of the live pages (a company's or a coin's logo, cut from the sheets in assets/logos; a flag or a sign for
// an index, a currency or a commodity) and their heatmap.
//
//   AndraLive.logos = {SYM: [sheet, x, y, w, h, solid]}   where each logo is (data/logo_sheets.json)
//   AndraLive.mark("NVDA", 22)                            the mark, as HTML
//   var m = AndraHeat(element, { group: true, tip: fn, open: fn });
//   m.show(items)   items: [{id, t: ticker, n: name, m: size, c: change %, g: group, u: address}]
//   m.colour()      the changes read again (items' c may be a function)
(function () {
  "use strict";
  var L = window.AndraLive;
  if (!L) return;
  var esc = L.esc;
  L.logos = L.logos || {}; L.sheets = L.sheets || {};
  var FL = {
    US: '<rect width="24" height="24" fill="#fff"/><path d="M0 2.5h24M0 7.5h24M0 12.5h24M0 17.5h24M0 22.5h24" stroke="#c8313e" stroke-width="2.6"/><path fill="#2b3f7e" d="M0 0h13v12H0z"/>',
    EU: '<rect width="24" height="24" fill="#1f3f9a"/><circle cx="12" cy="12" r="6.5" fill="none" stroke="#ffd34d" stroke-width="1.9" stroke-dasharray="1.6 1.8"/>',
    GB: '<rect width="24" height="24" fill="#24408e"/><path d="M0 0l24 24M24 0L0 24" stroke="#fff" stroke-width="4.5"/><path d="M0 0l24 24M24 0L0 24" stroke="#cf2b37" stroke-width="1.6"/><path d="M12 0v24M0 12h24" stroke="#fff" stroke-width="7"/><path d="M12 0v24M0 12h24" stroke="#cf2b37" stroke-width="4"/>',
    JP: '<rect width="24" height="24" fill="#fff"/><circle cx="12" cy="12" r="6" fill="#c8313e"/>',
    CH: '<rect width="24" height="24" fill="#d52b1e"/><path d="M12 6v12M6 12h12" stroke="#fff" stroke-width="4"/>',
    DE: '<path d="M0 0h24v8H0z" fill="#111"/><path d="M0 8h24v8H0z" fill="#d1222b"/><path d="M0 16h24v8H0z" fill="#f5c400"/>'
  };
  function word(t, b, c, z) { z = z || 10; return '<rect width="24" height="24" fill="' + b + '"/><text x="12" y="' + (12 + z * .36) + '" text-anchor="middle" font-size="' + z + '" font-weight="700" fill="' + (c || "#fff") + '" font-family="Inter,sans-serif">' + t + "</text>"; }
  function two(a, b) { return '<g transform="translate(9 9) scale(.62)"><g clip-path="circle(12px at 12px 12px)">' + FL[b] + '</g></g><g transform="scale(.66)"><g clip-path="circle(12px at 12px 12px)">' + FL[a] + "</g></g>"; }
  function oil(b) { return '<rect width="24" height="24" fill="' + b + '"/><path d="M12 5c3 4 4.6 6.2 4.6 8.6a4.6 4.6 0 0 1-9.2 0C7.4 11.2 9 9 12 5z" fill="#fff"/>'; }
  function bar(b, c) { return '<rect width="24" height="24" fill="' + b + '"/><path d="M9.5 7h5l1.2 4.5H8.3zM5 13h5l1.2 4.5H3.8zM14 13h5l1.2 4.5h-7.4z" fill="' + c + '"/>'; }
  var SIGN = {
    "^GSPC": word("500", "#c8202f"), "^NDX": word("100", "#0a86b8"), "^DJI": word("30", "#2a5bd7", "#fff", 12), "^STOXX50E": word("50", "#1f3f9a", "#ffd34d", 12), "^GDAXI": FL.DE,
    "^IBEX": word("35", "#b5202b", "#ffd34d", 12), "^FTSE": FL.GB, "^N225": FL.JP, "EURUSD=X": two("EU", "US"), "GBPUSD=X": two("GB", "US"), "USDJPY=X": two("US", "JP"), "USDCHF=X": two("US", "CH"),
    "EURGBP=X": two("EU", "GB"), "BZ=F": oil("#23272b"), "CL=F": oil("#4a3426"), "GC=F": bar("#8a6a12", "#ffd86a"), "SI=F": bar("#4c5358", "#e4e9ec"), "HG=F": bar("#6b3418", "#f0a06a"),
    "NG=F": '<rect width="24" height="24" fill="#1d5f8a"/><path d="M12 4c4 4.5 5 6.5 5 9a5 5 0 0 1-10 0c0-1.8.8-3 2-4 .2 1.5.8 2 1.5 2 1 0 1.5-2.5 1.5-7z" fill="#fff"/>',
    "^FVX": FL.US, "^TNX": FL.US, "^TYX": FL.US
  };
  L.flag = function (k) { return '<span class="lk"><svg viewBox="0 0 24 24" aria-hidden="true">' + FL[k] + "</svg></span>"; };
  // a logo fitted in w by h: a window on its sheet
  L.logo = function (id, w, h, white) {
    var g = L.logos[id]; if (!g) return "";
    var k = Math.min(w / g[3], h / g[4]);
    return '<span class="lk-i" style="width:' + (g[3] * k).toFixed(1) + "px;height:" + (g[4] * k).toFixed(1) + "px;background:url(" + L.base + L.sheets[g[0]] + ") -" + (g[1] * k).toFixed(2) + "px -" + (g[2] * k).toFixed(2) + "px/" + (1520 * k).toFixed(2) + "px auto" + (white && g[5] ? ";filter:brightness(0) invert(1)" : "") + '"></span>';
  };
  L.mark = function (s, z, wide) {
    z = z || 22;
    var side = wide ? ";margin:0 " + (wide - z) / 2 + "px" : "";
    if (SIGN[s]) return '<span class="lk" style="--lz:' + z + "px" + side + '"><svg viewBox="0 0 24 24" aria-hidden="true">' + SIGN[s] + "</svg></span>";
    var i = L.logo((L.coin && L.coin[s]) || s, wide || z, z);
    return i ? '<span class="lk lk--co" style="--lz:' + z + "px;width:" + (wide || z) + 'px" aria-hidden="true">' + i + "</span>" : '<span class="lk lk--no" style="--lz:' + z + "px" + side + '" aria-hidden="true">' + esc(s.replace(/^[\^0-9]+/, "")[0] || s[0]) + "</span>";
  };

  // ---- the colours: vivid (owner, 22 Dec 2026), from a near-black green or red at 0 to full at 3%
  var HU = [[0, [38, 66, 50]], [.5, [8, 112, 56]], [1.5, [0, 158, 72]], [3, [0, 204, 88]]], HD = [[0, [78, 38, 44]], [.5, [146, 16, 34]], [1.5, [208, 18, 42]], [3, [255, 38, 58]]];
  L.heat = function (c) {
    if (c == null) return "#24282b";
    var a = Math.min(3, Math.abs(c)); if (a < .05) return "#3a4046";
    var S = c > 0 ? HU : HD, k = 1; while (S[k][0] < a) k++;
    var p = S[k - 1], q = S[k], t = (a - p[0]) / (q[0] - p[0]);
    return "rgb(" + p[1].map(function (v, i) { return Math.round(v + (q[1][i] - v) * t); }) + ")";
  };
  L.key = function (el) { el.innerHTML = [-3, -2, -1, 0, 1, 2, 3].map(function (v) { return '<span style="background:' + L.heat(v) + '">' + (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v) + "%</span>"; }).join(""); };

  // squarified: rows of tiles as near to squares as they can be
  function tree(list, x, y, w, h) {
    var all = list.reduce(function (s, q) { return s + q.m; }, 0), out = [], it = list.slice().sort(function (a, b) { return b.m - a.m; }).map(function (q) { return { q: q, a: q.m / all * w * h }; }), i = 0;
    while (i < it.length) {
      var side = Math.min(w, h), from = i, s = 0, best = Infinity, max = it[i].a;
      while (i < it.length) { var ns = s + it[i].a, wr = Math.max(side * side * max / (ns * ns), ns * ns / (side * side * it[i].a)); if (wr > best) break; best = wr; s = ns; i++; }
      var th = s / side, p = 0;
      for (var j = from; j < i; j++) { var l = it[j].a / th; out.push(w >= h ? [it[j].q, x, y + p, th, l] : [it[j].q, x + p, y, l, th]); p += l; }
      if (w >= h) { x += th; w -= th; } else { y += th; h -= th; }
    }
    return out;
  }

  window.AndraHeat = function (el, o) {
    var items = [], by = {}, wide = 0;
    el.classList.add("lh");
    el.innerHTML = '<div class="lh-in"></div><div class="lh-tip" hidden></div>';
    var box = el.firstChild, tip = box.nextSibling;
    function chg(q) { return typeof q.c === "function" ? q.c() : q.c; }
    function tile(a) {
      var q = a[0], w = a[3], h = a[4], c = chg(q), s = Math.min(w, h), pct = w > 38 && h > 34, tk = w > 30 && h > 21, img = "";
      if (w > 13 && h > 10) { var iw = Math.min(w * (tk ? .62 : .78), 92), ih = Math.min(pct ? h * .38 : tk ? h * .44 : h * .66, 54); if (ih >= 3) img = L.logo(q.logo || q.id, iw, ih, true); }
      var z = Math.max(8, Math.min(22, s * .17, w / (q.t.length * .72)));
      return '<a class="lh-t" href="' + esc(q.u || "#") + '" data-t="' + esc(q.id) + '" aria-label="' + esc(q.n) + '" style="left:' + a[1].toFixed(1) + "px;top:" + a[2].toFixed(1) + "px;width:" + w.toFixed(1) + "px;height:" + h.toFixed(1) + "px;background:" + L.heat(c) + '">' + img +
        (tk || (!img && w > 20 && h > 12) ? '<span translate="no" style="font-size:' + z.toFixed(1) + 'px;font-weight:600">' + esc(q.t) + "</span>" : "") + (pct ? '<span class="lh-c" style="font-size:' + Math.max(8, z * .8).toFixed(1) + 'px">' + (c == null ? "" : L.pct(c)) + "</span>" : "") + "</a>";
    }
    function draw() {
      var W = el.clientWidth, n = items.length; wide = W;
      if (!W || !n) { box.innerHTML = ""; return; }
      var H = W < 641 ? (n > 300 ? 2200 : n > 60 ? 900 : 620) : n > 1000 ? 1900 : n > 300 ? 1300 : n > 80 ? 900 : 720;
      el.style.height = H + "px";
      if (!o.group) { box.innerHTML = tree(items, 0, 0, W, H).map(tile).join(""); return; }
      var G = {}, out = "";
      items.forEach(function (q) { (G[q.g] = G[q.g] || []).push(q); });
      var names = Object.keys(G), one = names.length === 1;
      tree(names.map(function (g) { return { m: G[g].reduce(function (s, q) { return s + q.m; }, 0), g: g, l: G[g] }; }), 0, 0, W, H).forEach(function (a) {
        var q = a[0], x = a[1], y = a[2], w = a[3], h = a[4], t = h > 60 && w > 50 ? 24 : 0;
        if (t) out += '<button type="button" class="lh-g" data-g="' + esc(q.g) + '" style="left:' + x + "px;top:" + y + "px;width:" + (w - 4) + 'px">' + (one && o.back ? "<span>" + o.back + "</span> " : "") + "<span>" + esc(q.g) + "</span> <i>" + q.l.length + "</i></button>";
        out += tree(q.l, x + 1, y + t, w - 3, h - t - 3).map(tile).join("");
      });
      box.innerHTML = out;
    }
    el.addEventListener("pointermove", function (e) {
      var a = e.pointerType !== "touch" && e.target.closest(".lh-t"), q = a && by[a.getAttribute("data-t")];
      if (!q) { tip.hidden = true; return; }
      if (tip._q !== q) { tip._q = q; tip.innerHTML = o.tip(q); }
      tip.hidden = false;
      var b = el.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top;
      tip.style.left = Math.max(0, x + 236 > b.width ? x - 226 : x + 16) + "px"; tip.style.top = Math.max(0, Math.min(b.height - tip.offsetHeight, y + 14)) + "px";
    });
    el.addEventListener("pointerleave", function () { tip.hidden = true; });
    el.addEventListener("click", function (e) { var g = e.target.closest(".lh-g"); if (g && o.open) o.open(g.getAttribute("data-g")); });
    var wait; window.addEventListener("resize", function () { clearTimeout(wait); wait = setTimeout(function () { if (el.clientWidth !== wide) draw(); }, 150); });
    return {
      show: function (list) { items = list.filter(function (q) { return q.m > 0; }); by = {}; items.forEach(function (q) { by[q.id] = q; }); tip.hidden = true; tip._q = null; draw(); },
      colour: function () {
        [].forEach.call(box.querySelectorAll(".lh-t"), function (a) { var q = by[a.getAttribute("data-t")]; if (!q) return; var c = chg(q); if (a._c === c) return; a._c = c; a.style.background = L.heat(c); var t = a.querySelector(".lh-c"); if (t && c != null) t.textContent = L.pct(c); });
        tip._q = null;
      },
      items: function () { return items; }
    };
  };

  // Crypto's Prices (tools/page_crypto.py): the hundred coins, coloured by their last 24 hours.
  var seed = document.getElementById("coin-map-data"), at = document.getElementById("coin-map");
  if (seed && at) {
    var d = JSON.parse(seed.textContent);
    L.sheets = d.sheets; L.logos = d.logos; L.seed(d.q);
    var map = window.AndraHeat(at, { tip: function (q) { return L.logo(q.logo, 90, 30) + '<b translate="no">' + esc(q.n) + '</b><span translate="no">' + esc(q.t) + "</span><p>$" + L.f(q.y && L.Q[q.y] ? L.Q[q.y].p : q.p, L.digits("-USD", q.p)) + ' <em class="' + L.cls(q.c() || 0) + '">' + L.pct(q.c() || 0) + "</em></p><span><span>Market value</span> " + esc(q.v) + "</span>"; } });
    var coins = d.coins.map(function (c) { return { id: c[0], logo: "coin:" + c[0], t: c[1], n: c[2], m: Math.pow(c[3], .62), v: c[4], p: c[5], y: c[7], u: c[8], c: function () { return c[7] && L.Q[c[7]] ? L.move(c[7]) : c[6]; } }; });
    map.show(coins); L.key(document.getElementById("coin-map-key"));
    var look = true; if (window.IntersectionObserver) new IntersectionObserver(function (e) { look = e[e.length - 1].isIntersecting; }).observe(at);
    L.watch(function () { return look ? coins.map(function (q) { return q.y; }).filter(Boolean) : []; });
    L.on(function (s) { if (s.length) map.colour(); });
  }
})();
