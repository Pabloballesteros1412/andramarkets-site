/* Andra Markets: the calendar by day (calendar/; owner-approved mock, 10 Dec 2026). The page lists every week and
   day in full; this turns it into one week at a time as a strip of days, one day's list under it, one line of
   filters, and the next event of high importance with a countdown over it all. Nothing here adds an event: it
   only shows and hides what the page already holds. */
(function () {
  "use strict";
  var main = document.querySelector("main.cw"), weeks = [].slice.call(document.querySelectorAll(".cw__wk")); if (!main || !weeks.length) return;
  var bar = main.querySelector(".cw__weekbar"), wname = bar.querySelector(".cw__week"), arrows = [].slice.call(bar.querySelectorAll(".cw__arrow")),
      fbox = main.querySelector(".cw__filters"), fs = [].slice.call(fbox.querySelectorAll(".cw__f")), reg = fbox.querySelector("select"), status = main.querySelector(".cw__status"),
      rows = [].slice.call(main.querySelectorAll(".cw__row")), wi = 0, kind = "all";
  function $(el, s) { return [].slice.call(el.querySelectorAll(s)); }
  function day(w, d) {                                                         // show one day of a week
    $(w, ".cw__day").forEach(function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-day") === d ? "true" : "false"); });
    $(w, ".cw__panel").forEach(function (p) { p.hidden = p.getAttribute("data-day") !== d; });
  }
  function week(i) {
    wi = Math.max(0, Math.min(weeks.length - 1, i));
    weeks.forEach(function (w, k) { w.hidden = k !== wi; });
    weeks[wi].insertBefore(fbox, weeks[wi].querySelector(".cw__strip").nextSibling);   // the filters sit under the days
    wname.textContent = weeks[wi].getAttribute("data-name"); arrows[0].disabled = wi === 0; arrows[1].disabled = wi === weeks.length - 1;
  }
  function filter() {                                                          // and count what each day still holds
    var r = reg.value, n = 0;
    rows.forEach(function (x) { var ok = (kind === "all" || (kind === "high" ? x.getAttribute("data-imp") === "High" : x.getAttribute("data-kind") === kind)) && (r === "all" || x.getAttribute("data-region") === r); x.hidden = !ok; });
    weeks.forEach(function (w, k) { $(w, ".cw__panel").forEach(function (p) {
      var all = $(p, ".cw__row").filter(function (x) { return !x.hidden; }), hi = all.filter(function (x) { return x.getAttribute("data-imp") === "High"; }).length;
      p.querySelector(".cw__none").hidden = all.length > 0; if (k === wi) n += all.length;
      var c = w.querySelector('.cw__day[data-day="' + p.getAttribute("data-day") + '"] .cw__count'); if (c) c.textContent = all.length + (all.length === 1 ? " event" : " events") + (hi ? " · " + hi + " high" : "");
    }); });
    reg.parentNode.classList.toggle("is-on", r !== "all");
    status.textContent = n + (n === 1 ? " event" : " events") + " in " + weeks[wi].getAttribute("data-name").replace(/^(This|Next) week, /, "the week of ");
  }
  weeks.forEach(function (w) {
    var strip = w.querySelector(".cw__strip"); strip.hidden = false;
    $(strip, ".cw__day").forEach(function (b) { b.addEventListener("click", function () { day(w, b.getAttribute("data-day")); }); });
    day(w, (strip.querySelector('.cw__day[aria-pressed="true"]') || strip.querySelector(".cw__day")).getAttribute("data-day"));
  });
  arrows.forEach(function (a) { a.addEventListener("click", function () { week(wi + +a.getAttribute("data-step")); filter(); }); });
  fs.forEach(function (b) { b.addEventListener("click", function () { kind = b.getAttribute("data-f"); fs.forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); }); filter(); }); });
  reg.addEventListener("change", filter);
  main.classList.add("is-days"); bar.hidden = fbox.hidden = false;
  function show(p) { var w = p.closest(".cw__wk"); week(weeks.indexOf(w)); day(w, p.getAttribute("data-day")); filter(); }
  function hash() { var p = /^#d-\d{4}-\d\d-\d\d$/.test(location.hash) && document.getElementById(location.hash.slice(1)); if (p) show(p); return !!p; }
  if (!hash()) { week(0); filter(); } addEventListener("hashchange", hash);

  // What comes next: the first event of high importance that has a time (or, failing that, the first with one).
  var box = main.querySelector(".cw__next"), EV = [], cur = null;
  rows.forEach(function (r) { var t = r.querySelector("time[datetime]"), at = t && Date.parse(t.getAttribute("datetime")); if (!at) return; var s = r.querySelector(".cw__time small"), f = r.querySelector(".cw__fig");
    EV.push({ at: at, row: r, name: r.querySelector(".cw__title").textContent, imp: r.getAttribute("data-imp"), region: r.getAttribute("data-region") || "", ny: t.textContent, mad: s ? s.textContent : "",
      prior: f ? f.textContent.replace(/^(Previous|Estimate)/, "$1 ") : "", day: r.closest(".cw__panel").getAttribute("data-label") }); });
  EV.sort(function (a, b) { return a.at - b.at; });
  function two(n) { return (n < 10 ? "0" : "") + n; }
  function left(ms) { var s = Math.max(0, Math.floor(ms / 1000)), d = Math.floor(s / 86400); return (d ? d + "d " : "") + two(Math.floor(s % 86400 / 3600)) + "h " + two(Math.floor(s % 3600 / 60)) + "m " + two(s % 60) + "s"; }
  function tick() {
    var now = Date.now(), ahead = EV.filter(function (e) { return e.at > now; }), e = ahead.filter(function (x) { return x.imp === "High"; })[0] || ahead[0];
    if (!e) { box.hidden = true; return; }
    if (e !== cur) { cur = e; box.href = "#" + e.row.closest(".cw__panel").id; box.querySelector(".cw__nexttitle").textContent = e.name;
      box.querySelector(".cw__nextsub").textContent = [e.day, e.ny + " New York" + (e.mad ? ", " + e.mad : ""), e.region, e.prior].filter(Boolean).join(" · "); box.hidden = false; }
    box.querySelector(".cw__clock").textContent = left(e.at - now);
  }
  box.addEventListener("click", function (ev) { if (!cur) return; ev.preventDefault(); kind = "all"; reg.value = "all"; fs.forEach(function (x) { x.setAttribute("aria-pressed", x.getAttribute("data-f") === "all" ? "true" : "false"); });
    show(cur.row.closest(".cw__panel")); cur.row.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" });
    cur.row.classList.add("is-found"); var r = cur.row; setTimeout(function () { r.classList.remove("is-found"); }, 2400); });
  if (EV.length) { tick(); setInterval(tick, 1000); }
})();
