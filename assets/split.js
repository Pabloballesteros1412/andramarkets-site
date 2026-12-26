/* Split screen (split-screen/, tools/page_split_screen.py; owner, 25 Dec 2026). Each pane is a frame with the whole site, and all of
   them open on the homepage. The number of panes and their sizes are kept in this browser (localStorage "andra-split"); the pages, only
   while the tab is open (sessionStorage "andra-split-pages"), so a reload loses nothing. The number is chosen in the gear of any pane
   (assets/lang.js sends it here); Off leaves the page of that pane filling the window. */
(function () {
  "use strict";
  var sp = document.querySelector(".sp"), KEY = "andra-split", PAGES = "andra-split-pages", LEAST = 360; // px a pane keeps
  if (!sp) return;
  var root = new URL(sp.getAttribute("data-root"), location.href).pathname;       // this language's homepage
  var panes = [].slice.call(sp.querySelectorAll(".sp-pane")), wide = matchMedia("(min-width: 900px)");
  if (self !== top) { location.replace(root); return; }                           // never a split inside a pane

  function read(k, s) { try { return JSON.parse(s.getItem(k)) || {}; } catch (e) { return {}; } }
  function size(v) { return typeof v === "number" && v >= 25 && v <= 75 ? v : 50; }
  function good(p) { return typeof p === "string" && /^\/(?![\/\\])/.test(p) && new URL(p, location.href).origin === location.origin; }
  var kept = read(KEY, localStorage), asked = +new URLSearchParams(location.search).get("n"), P = {};
  var S = { n: [2, 3, 4].indexOf(kept.n) < 0 ? 4 : kept.n, x: size(kept.x), y: size(kept.y) };
  if ([2, 3, 4].indexOf(asked) >= 0) S.n = asked;                                  // opened from the gear: every pane on the homepage
  else P = read(PAGES, sessionStorage);
  P = panes.map(function (_, i) { return good(P[i]) ? P[i] : root; });
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(S)); sessionStorage.setItem(PAGES, JSON.stringify(P)); } catch (e) { /* storage off */ }
  }
  if (location.search) history.replaceState(null, "", location.pathname);
  save();

  function whole(i) {
    sp.classList.toggle("is-full", i >= 0);
    panes.forEach(function (f, j) { f.classList.toggle("is-full", i === j); });
  }
  function draw() {
    var least = Math.max(25, Math.min(50, LEAST / innerWidth * 100)), x = Math.max(least, Math.min(100 - least, S.x));
    sp.setAttribute("data-n", S.n);
    sp.style.setProperty("--x", x + "%");
    sp.style.setProperty("--y", S.y + "%");
    // a pane is a small window: its page is shown from 75% of its size, as with the browser's zoom, to whole in a large one
    var W = sp.clientWidth, H = sp.clientHeight, full = sp.classList.contains("is-full");
    panes.forEach(function (f, i) {
      var w = full ? W : W * (i % 2 ? 100 - x : x) / 100, h = full || S.n === 2 || (S.n === 3 && !i) ? H : H * (i > 1 ? 100 - S.y : S.y) / 100;
      if (S.n === 3 && i === 2 && !full) w = W * (100 - x) / 100;
      f.style.setProperty("--k", Math.max(0.75, Math.min(1, w / 960, h / 640)).toFixed(3));
    });
    sp.querySelectorAll(".sp-bar").forEach(function (b) { b.setAttribute("aria-valuenow", Math.round(b.getAttribute("data-k") === "x" ? x : S.y)); });
    // a pane loads when it is first shown, and none does where the window is too narrow for them
    if (wide.matches) panes.forEach(function (f, i) { if (i < S.n && !f.getAttribute("src")) f.src = P[i]; });
  }

  // the gear of a pane
  window.addEventListener("message", function (e) {
    var i = panes.map(function (f) { return f.contentWindow; }).indexOf(e.source), n = e.data && e.data.andraSplit;
    if (e.origin !== location.origin || i < 0) return;
    if (n === "full") { whole(sp.classList.contains("is-full") ? -1 : i); draw(); }
    else if (n === 1) location.href = e.source.location.href;
    else if (n >= 2 && n <= 4 && n % 1 === 0) { S.n = n; whole(-1); draw(); save(); }
  });

  panes.forEach(function (f, i) {
    f.addEventListener("load", function () {
      var d, at;
      try { d = f.contentDocument; at = f.contentWindow.location; } catch (x) { return; }
      if (!d || !/^https?:$/.test(at.protocol)) return;
      P[i] = at.pathname + at.search;
      save();
      // other sites refuse to be framed and a PDF needs its own room: a tab of their own
      d.addEventListener("click", function (e) {
        var l = e.target.closest && e.target.closest("a[href]");
        if (!l || l.target || l.hasAttribute("download") || !/^https?:$/.test(l.protocol)) return;
        if (l.origin !== location.origin || /\.pdf$/i.test(l.pathname)) { l.target = "_blank"; l.rel = "noopener"; }
      }, true);
    });
  });

  sp.querySelectorAll(".sp-bar").forEach(function (b) {
    var k = b.getAttribute("data-k");
    function set(v) { S[k] = Math.max(25, Math.min(75, v)); draw(); }
    function move(e) { var r = sp.getBoundingClientRect(); set(k === "x" ? (e.clientX - r.left) / r.width * 100 : (e.clientY - r.top) / r.height * 100); }
    function end() { b.removeEventListener("pointermove", move); sp.classList.remove("is-drag"); save(); }
    b.addEventListener("pointerdown", function (e) { b.setPointerCapture(e.pointerId); sp.classList.add("is-drag"); b.addEventListener("pointermove", move); });
    b.addEventListener("pointerup", end);
    b.addEventListener("pointercancel", end);
    b.addEventListener("dblclick", function () { set(50); save(); });
    b.addEventListener("keydown", function (e) {
      var d = (k === "x" ? { ArrowLeft: -2, ArrowRight: 2 } : { ArrowUp: -2, ArrowDown: 2 })[e.key];
      if (d) { e.preventDefault(); set(S[k] + d); save(); }
    });
  });
  window.addEventListener("resize", draw);
  draw();
})();
