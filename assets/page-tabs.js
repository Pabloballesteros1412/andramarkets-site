/* Tabs for a page's parts (owner-approved pattern, 3 Dec 2026: a company's page first, then Fed & Rates and FX).
   <nav class="pg-tabs"> holds buttons [data-tab]; each part is a .pg-pane[data-tab]. The address ends in the
   tab's name (#curve) so one can be linked, and a link to an id inside a pane opens that pane. A pane marked
   data-ranged shows the page's .pg-range (the range chips for the charts over time) and the others put it away.
   Charts drawn while their pane was hidden have no width: a change of tab asks for a resize, which they listen to. */
(function () {
  "use strict";
  var bar = document.querySelector(".pg-tabs");
  if (!bar) return;
  var tabs = [].slice.call(bar.querySelectorAll("[data-tab]")), panes = [].slice.call(document.querySelectorAll(".pg-pane"));
  var range = document.querySelector(".pg-range"), first = tabs.length ? tabs[0].getAttribute("data-tab") : "";
  function show(k, push) {
    if (!tabs.some(function (t) { return t.getAttribute("data-tab") === k; })) k = first;
    tabs.forEach(function (t) { t.setAttribute("aria-selected", t.getAttribute("data-tab") === k ? "true" : "false"); });
    panes.forEach(function (p) { var on = p.getAttribute("data-tab") === k; p.hidden = !on; if (on && range) range.hidden = !p.hasAttribute("data-ranged"); });
    if (push) { try { history.replaceState(null, "", k === first ? location.pathname + location.search : "#" + k); } catch (e) {} }
    window.dispatchEvent(new Event("resize"));
  }
  tabs.forEach(function (t) { t.addEventListener("click", function () { show(t.getAttribute("data-tab"), true); }); });
  bar.addEventListener("keydown", function (e) {
    var i = tabs.indexOf(document.activeElement), d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (i < 0 || !d) return; e.preventDefault(); var n = tabs[(i + d + tabs.length) % tabs.length]; n.focus(); show(n.getAttribute("data-tab"), true);
  });
  function fromHash() {
    var h = decodeURIComponent(location.hash.slice(1)), el = h && document.getElementById(h), pane = el && el.closest(".pg-pane");
    if (!h) { show(first, false); return; }
    show(pane ? pane.getAttribute("data-tab") : h, false);
    if (pane) el.scrollIntoView();
  }
  window.addEventListener("hashchange", fromHash);
  fromHash();
})();
