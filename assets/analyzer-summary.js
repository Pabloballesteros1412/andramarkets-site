/* Filing Analyzer, the summary to print (analyzer/summary/?f=TICKER/accession.json). The same pages as
   the approved PDF sample: a cover, The essentials (the two paragraphs written for the filing, its six
   largest figures and the count by subject) and the findings, each with the passage it is taken from.
   The data comes from the Edge Function "filings" (assets/league-api.js); the browser prints the page. */
(function () {
  "use strict";
  var API = window.AndraLeague, out = document.getElementById("pages"), msg = document.getElementById("msg"), bar = document.getElementById("bar");
  var CATS = [["capital", "Capital", "Money in and money out"], ["risk", "Risk", "What the company itself warns about"],
    ["tech", "Technology", "What it is building"], ["stakes", "Stakes", "Who owns what"],
    ["rivals", "Rivals", "Who it is up against"], ["products", "Products", "What it sells"]];
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], PER_PAGE = 9;
  function e(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function tone(v) { return /^\+/.test(v) ? "up" : /^[−-]/.test(v) ? "down" : ""; }
  function day(s) { var p = String(s).split("-"); return (+p[2]) + " " + MONTHS[+p[1] - 1] + " " + p[0]; }
  function where(f) {
    var sec = f.section === "cover" ? "Cover" : f.section === "table" ? "Table" : f.section ? "Item " + f.section : "";
    return [sec, f.page ? "p. " + f.page : ""].filter(Boolean).join(", ");
  }
  function fail(text) { msg.textContent = text; msg.hidden = false; bar.hidden = true; }

  function build(d) {
    var fund = d.kind === "fund", fs = d.findings, name = fund && d.manager ? d.manager.manager : d.name;
    var fy = fund ? "Q" + Math.ceil(+d.period.slice(5, 7) / 3) + " " + d.period.slice(0, 4) : "FY" + d.period.slice(2, 4);
    var run = '<header class="run"><span>Andra Markets · Filing summary</span><span>' + e((fund ? name : d.ticker) + " · " + d.form + " · " + fy) + "</span></header>";
    // A holdings report has no warnings or products of its own: its subjects read differently.
    var SUBS = fund ? { capital: "The size of the book", risk: "Positions it cut", stakes: "What it holds", products: "Options and other instruments" } : {};
    var cats = CATS.map(function (c) { return [c[0], c[1], SUBS[c[0]] || c[2]]; }).filter(function (c) { return fs.some(function (f) { return f.category === c[0]; }); });

    // The findings, a subject at a time, nine rows to a page.
    var blocks = [], sub = 1;
    cats.forEach(function (c) {
      var rows = fs.filter(function (f) { return f.category === c[0]; });
      for (var i = 0; i < rows.length; i += PER_PAGE) blocks.push({ c: c, n: sub, rows: rows.slice(i, i + PER_PAGE), more: i > 0 });
      sub++;
    });
    var fpages = [], cur = null, used = 0;
    blocks.forEach(function (b) {
      if (!cur || used + b.rows.length + 1 > PER_PAGE + 1) { cur = []; fpages.push(cur); used = 0; }
      cur.push(b); used += b.rows.length + 1;
    });
    var pageOf = {};
    fpages.forEach(function (pg, i) { pg.forEach(function (b) { if (!(b.c[0] in pageOf)) pageOf[b.c[0]] = 3 + i; }); });

    var cover = '<section class="page cover"><div class="brand"><img src="../../assets/andra-horse.png" alt=""><span>Andra Markets</span><em>Filing summary</em></div>' +
      '<div class="title"><p class="eyebrow">Form ' + e(d.form) + " · " + (fund ? "Quarter ended " + day(d.period) : "Fiscal year " + d.period.slice(0, 4)) + "</p><h1>" + e(name) + "</h1>" +
      '<p class="lede">What the ' + (fund ? "holdings report shows" : "report says, in the company’s own words") + ": " + fs.length + " findings from " + d.pages_total + " pages.</p></div>" +
      '<dl class="meta"><div><dt>' + (fund ? "Form" : "Ticker") + "</dt><dd>" + e(fund ? d.form : d.ticker) + "</dd></div><div><dt>Period ended</dt><dd>" + day(d.period) +
      "</dd></div><div><dt>Filed with the SEC</dt><dd>" + day(d.filed) + "</dd></div><div><dt>Pages read</dt><dd>" + d.pages_total + "</dd></div></dl>" +
      '<ol class="toc"><li><b>01</b><span>The essentials</span><i>2</i></li><li><b>02</b><span>Findings</span><i>3</i></li></ol></section>';

    var top = fs.filter(function (f) { return /^[$€¥£+−-]/.test(f.value) || /%$/.test(f.value); }).slice(0, 6);
    var ess = '<section class="page">' + run + '<p class="num">01</p><h2>The essentials</h2>' +
      (d.brief || []).map(function (x) { return '<p class="p">' + e(x) + "</p>"; }).join("") +
      '<div class="grid">' + top.map(function (f) {
        return '<div class="big"><p class="fig ' + tone(f.value) + '">' + e(f.value) + '</p><p class="lab">' + e(f.label) + '</p><p class="src">' + e(where(f)) + "</p></div>";
      }).join("") + "</div>" +
      '<h3>Findings by subject</h3><table class="counts"><thead><tr><th>Subject</th><th></th><th class="n">Findings</th><th class="n">Page</th></tr></thead><tbody>' +
      cats.map(function (c) {
        return "<tr><td>" + c[1] + '</td><td class="sub2">' + c[2] + '</td><td class="n">' + fs.filter(function (f) { return f.category === c[0]; }).length + '</td><td class="n">' + pageOf[c[0]] + "</td></tr>";
      }).join("") + "</tbody></table></section>";

    var legal = '<p class="legal">This summary repeats what the ' + (fund ? "manager reported in its own filing" : "company wrote in its own report") +
      ". It is not investment advice and makes no recommendation to buy or sell any security. Check the original document before relying on any figure. © Andra Markets.</p>";
    var fp = fpages.map(function (pg, i) {
      var head = i ? "" : '<p class="num">02</p><h2>Findings</h2><p class="p">Each finding is followed by the passage of the report it is taken from.</p>';
      return '<section class="page">' + run + head + pg.map(function (b) {
        return '<h3 class="cat"><b>2.' + b.n + "</b>" + b.c[1] + (b.more ? ", continued" : "") + "<i>" + b.c[2] + '</i></h3><table class="find"><thead><tr><th>Figure</th><th>Finding and source text</th><th class="r">Where</th></tr></thead><tbody>' +
          b.rows.map(function (f) {
            return '<tr><td class="val ' + tone(f.value) + '">' + e(f.value) + '</td><td><p class="lab">' + e(f.label) + '</p><p class="quote">“' + e(f.phrase) + '”</p></td><td class="src">' + e(where(f)) + "</td></tr>";
          }).join("") + "</tbody></table>";
      }).join("") + (i === fpages.length - 1 ? legal : "") + "</section>";
    });

    var pages = [cover, ess].concat(fp);
    out.innerHTML = pages.map(function (p, j) { return p.replace(/<\/section>$/, "<footer><span>andramarkets.com</span><span>" + (j + 1) + " / " + pages.length + "</span></footer></section>"); }).join("");
    document.title = name + " " + d.form + " summary: Andra Markets";
    bar.hidden = false;
  }

  var f = new URLSearchParams(location.search).get("f") || "";
  document.getElementById("print").addEventListener("click", function () { window.print(); });
  if (!API || !API.ready || !API.signed()) return fail("Sign in to open this summary.");
  if (!/^[A-Z0-9.-]+\/[0-9-]+\.json$/.test(f)) return fail("No filing was chosen.");
  API.fn("filings", { f: f }).then(function (d) {
    if (!d || d.error) return fail(d && d.error === "closed" ? "The Filing Analyzer is not open yet." : "The summary could not be loaded. Try again in a minute.");
    build(d);
  });
})();
