/* The language switcher (owner-approved, 11 Dec 2026: docs/proposals/languages.html), on every page:
   the code in the bar opens the list of the five languages and closes it on a choice, a click
   elsewhere or Escape. A choice is remembered in this browser (localStorage "andra-lang", no cookie),
   only so that the English homepage can offer, once a visit, one line back to that language:
   nobody is ever sent to another language without asking (owner, 11 Dec 2026). */
(function () {
  "use strict";
  var KEY = "andra-lang";
  function store(k, v, s) { try { (s || localStorage).setItem(k, v); } catch (e) { /* storage off */ } }
  function read(k, s) { try { return (s || localStorage).getItem(k); } catch (e) { return null; } }

  document.querySelectorAll(".lang").forEach(function (box) {
    var btn = box.querySelector(".lang__btn");
    if (!btn) return;
    function set(open) { box.classList.toggle("is-open", open); btn.setAttribute("aria-expanded", String(open)); }
    btn.addEventListener("click", function (e) { e.stopPropagation(); set(btn.getAttribute("aria-expanded") !== "true"); });
    document.addEventListener("click", function (e) { if (!box.contains(e.target)) set(false); });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && btn.getAttribute("aria-expanded") === "true") { set(false); btn.focus(); }
    });
  });
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("a[hreflang]");
    if (a) store(KEY, a.getAttribute("hreflang"));
  });

  // The English homepage, to a reader who chose another language before: one line, once a visit.
  var lang = document.documentElement.lang, hero = document.querySelector(".sec--hero .sec__in");
  var want = read(KEY), link = want && want !== "en" && document.querySelector('.foot a[hreflang="' + want + '"]');
  var LINE = { es: "Ver Andra Markets en español", pt: "Ver a Andra Markets em português",
               fr: "Voir Andra Markets en français", de: "Andra Markets auf Deutsch ansehen" };
  if (lang === "en" && hero && link && LINE[want] && !read("andra-lang-hint", sessionStorage)) {
    store("andra-lang-hint", "1", sessionStorage);
    var p = document.createElement("p");
    p.className = "lang-hint";
    p.setAttribute("translate", "no");
    p.innerHTML = '<a href="' + link.getAttribute("href") + '" hreflang="' + want + '" lang="' + want + '"></a>';
    p.firstChild.textContent = LINE[want];
    hero.appendChild(p);
    requestAnimationFrame(function () { requestAnimationFrame(function () { p.classList.add("on"); }); });
  }
})();
