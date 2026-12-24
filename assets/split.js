/* Split screen (split-screen/, tools/page_split_screen.py; owner-approved, 24 Dec 2026). Each pane is a frame with a page of the site,
   which leaves out its header and footer there (html.in-pane, assets/gear.css). The number of panes, their pages and their sizes are
   kept in this browser (localStorage "andra-split"). The number is chosen in the gear; Off goes back to the page the reader came from. */
(function () {
  "use strict";
  var sp = document.querySelector(".sp"), KEY = "andra-split";
  if (!sp) return;
  var list = document.getElementById("sp-list"), links = [].slice.call(list.querySelectorAll("a"));
  var site = new URL(list.getAttribute("data-root"), location.href).pathname;      // this language's own root
  var panes = [].slice.call(sp.querySelectorAll(".sp-pane")), wide = matchMedia("(min-width: 900px)");
  if (self !== top) { location.replace(site); return; }                            // never a split inside a pane

  function key(a) { return a.getAttribute("data-p"); }
  function find(k) { return links.filter(function (a) { return key(a) === k; })[0]; }
  // a page of the menu by its key, any other by its address on this site
  function good(p) { return typeof p === "string" && (!!find(p) || (/^\/(?![\/\\])/.test(p) && new URL(p, location.href).origin === location.origin)); }
  var FIRST = panes.map(function (p) { return p.getAttribute("data-first"); }), S = {};
  try { S = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { /* storage off or spoiled: as new */ }
  function size(v) { return typeof v === "number" && v >= 25 && v <= 75 ? v : 50; }
  S = { n: [2, 3, 4].indexOf(S.n) < 0 ? 4 : S.n, x: size(S.x), y: size(S.y), p: FIRST.map(function (f, i) { var p = S.p && S.p[i]; return good(p) ? p : f; }) };
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* storage off */ } }
  var asked = +new URLSearchParams(location.search).get("n");
  if (asked >= 2 && asked <= 4 && asked % 1 === 0) S.n = asked;
  if (location.search) history.replaceState(null, "", location.pathname);
  save();

  function address(p) { var a = find(p); return a ? a.href : p; }
  function name(i, text) { panes[i].querySelector(".sp-name span").textContent = text; }
  function mark(i) { panes[i].querySelectorAll(".sp-list a").forEach(function (a) { if (key(a) === S.p[i]) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current"); }); }
  function whole(p) {
    panes.forEach(function (q) { q.classList.toggle("is-full", q === p); });
    sp.classList.toggle("is-full", !!p);
  }
  function draw() {
    sp.setAttribute("data-n", S.n);
    sp.style.setProperty("--x", S.x + "%");
    sp.style.setProperty("--y", S.y + "%");
    document.querySelectorAll("[data-split]").forEach(function (a) { if (+a.getAttribute("data-split") === S.n) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current"); });
    // a pane loads when it is first shown, and none does where the window is too narrow for them
    if (wide.matches) panes.forEach(function (p, i) { var f = p.querySelector("iframe"); if (i < S.n && !f.getAttribute("src")) f.src = address(S.p[i]); });
  }

  document.addEventListener("click", function (e) {
    var a = e.target.closest("[data-split]");
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    var n = +a.getAttribute("data-split"), back = null;
    if (n > 1) { S.n = n; whole(null); draw(); save(); return; }
    try { back = sessionStorage.getItem("andra-split-back"); } catch (x) { /* storage off */ }
    location.href = back && /^\/(?![\/\\])/.test(back) ? back : site;
  });

  panes.forEach(function (p, i) {
    var btn = p.querySelector(".sp-name"), box = p.querySelector(".sp-list"), f = p.querySelector("iframe");
    box.innerHTML = list.innerHTML;
    function open(o) { box.hidden = !o; btn.setAttribute("aria-expanded", String(o)); }
    var first = find(S.p[i]);
    if (first) name(i, first.textContent);
    mark(i);
    btn.addEventListener("click", function () { open(box.hidden); });
    document.addEventListener("click", function (e) { if (!btn.contains(e.target) && !box.contains(e.target)) open(false); });
    window.addEventListener("blur", function () { open(false); });
    p.addEventListener("keydown", function (e) { if (e.key === "Escape" && !box.hidden) { open(false); btn.focus(); } });
    box.addEventListener("click", function (e) {
      var a = e.target.closest("a");
      if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
      e.preventDefault();
      S.p[i] = key(a);
      name(i, a.textContent);
      mark(i);
      open(false);
      f.src = a.href;
      btn.focus();
      save();
    });
    p.querySelector(".sp-max").addEventListener("click", function () { whole(p.classList.contains("is-full") ? null : p); });
    // a link followed inside stays in the pane: its bar takes the new page's name, and it comes back there next time
    f.addEventListener("load", function () {
      var d, at;
      try { d = f.contentDocument; at = f.contentWindow.location; } catch (x) { return; }
      if (!d || !/^https?:$/.test(at.protocol)) return;
      // the sections of Tools are parts of one page: the one that was chosen keeps its name
      var here = function (l) { return !!l && new URL(l.href).pathname === at.pathname; }, now = find(S.p[i]);
      var a = here(now) ? now : links.filter(here)[0];
      S.p[i] = a ? key(a) : at.pathname + at.search;
      name(i, a ? a.textContent : d.title.replace(/\s*[:|–-]\s*Andra Markets.*$/, "") || "Andra Markets");
      mark(i);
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
    function set(v) { S[k] = Math.max(25, Math.min(75, v)); b.setAttribute("aria-valuenow", Math.round(S[k])); draw(); }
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
    b.setAttribute("aria-valuenow", Math.round(S[k]));
  });
  if (wide.addEventListener) wide.addEventListener("change", draw);
  draw();
})();
