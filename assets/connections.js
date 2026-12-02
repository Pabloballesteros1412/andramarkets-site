/* Connections (owner-approved mock, 28 Nov 2026; DESIGN.md, Connections): for the subject in front of the reader,
   what the rest of Andra Markets shows about it. On Live Markets it is a section under the chart that follows the
   chart's symbol; on the screens of Hedge Fund Data it is a panel opened from the bar (or the key C) beside the
   screen, with TradingView's chart of the subject. The figures come from hedge-fund-data/cx.js, written at build
   by tools/connections.py; a company's headlines come from the site's profile API. Measured figures only, each
   with its date and its section: nothing here is a conclusion or a forecast. */
(function () {
"use strict";
const base = document.body.getAttribute("data-base") || "", inline = document.querySelector("[data-cx-inline]"),
  bar = document.querySelector(".app > .bar, header.top, .desk > .cmd"), page = (location.pathname.match(/hedge-fund-data\/([a-z]+)\//) || [])[1];
if (!inline && !bar) return;
let CX = null, cur = null, panel = null, opener = null, asked = null;
const NAMES = {ships: "Ships", orbit: "From orbit", jets: "Jets", attention: "Attention", predictions: "Prediction markets", positioning: "Positioning", insiders: "Insiders", power: "Power and passengers"};
const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"}[c]));
const mv = (x, txt) => `<span class="cx-mv cx-mv--${x >= 0 ? "up" : "down"}">${txt}</span>`;
const sign = x => x >= 0 ? "+" : "−";
const money = v => { const a = Math.abs(v); return (v < 0 ? "−" : v > 0 ? "+" : "") + "$" + (a >= 1e9 ? (a / 1e9).toFixed(1) + "bn" : a >= 1e6 ? (a / 1e6).toFixed(1) + "m" : Math.round(a / 1e3) + "k"); };
const day = d => new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", {day: "numeric", month: "short", timeZone: "UTC"});
const dayY = d => new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", {day: "numeric", month: "short", year: "numeric", timeZone: "UTC"});
const none = t => `<span class="cx-mut">${t}</span>`;
const chg = r => { if (r.c == null) return "<small>No earlier figure</small>"; const k = r.cu === "k", z = Math.abs(r.c) < (k ? 1 : .05), txt = sign(r.c) + (k ? Math.abs(r.c).toLocaleString("en-US", {maximumFractionDigits: 0}) : Math.abs(r.c).toFixed(1) + r.cu); return (z ? "<b>0</b>" : mv(r.c, txt)) + `<small>${esc(r.cs)}</small>`; };
const hist = r => r.hm == null ? esc(r.h) : esc(r.h).replace(/^[+−]\d+(\.\d+)?%/, m => mv(r.hm, m));
const sec = to => `<a href="${base}hedge-fund-data/${to}/">${esc(NAMES[to] || to)} &#8594;</a>`;

function row(r) { return `<tr class="${r.flag ? "far" : ""}"><th scope="row">${r.u ? `<a href="${esc(r.u)}" target="_blank" rel="noopener noreferrer nofollow">${esc(r.l)}</a>` : esc(r.l)}<small>${esc(r.sub)}</small><small class="hh">${hist(r)}</small></th><td class="num"><b>${esc(r.v)}</b></td><td class="num c">${chg(r)}</td><td class="h">${hist(r)}</td><td class="e">${r.s && r.s.length > 1 ? `<canvas aria-hidden="true" data-s="${esc(JSON.stringify(r.s))}"></canvas>` : ""}</td><td class="d">${day(r.d)}</td></tr>`; }
function monitor(t) { const all = t.groups.flatMap(g => g.rows), far = all.filter(r => r.flag);
  const sum = `<div class="cx__sum"><div><span class="n">${far.length} of ${all.length}</span><small>measures far from their normal</small></div>${far.slice(0, 4).map(r => `<div><small>${esc(r.l)}</small><b>${esc(r.v)}</b><em>${r.cu === " pts" ? chg(r).replace(/<small>(.*?)<\/small>/, " $1") : hist(r)}</em></div>`).join("")}</div>`;
  const body = t.groups.map(g => `<tr class="sec"><th colspan="6" scope="colgroup">${esc(g.n)}${sec(g.to)}</th></tr>${g.rows.map(row).join("")}`).join("");
  return sum + `<div class="cx__bar"><div class="cx-seg" role="group" aria-label="Show"><button type="button" data-far="0" aria-pressed="true">All ${all.length} measures</button><button type="button" data-far="1" aria-pressed="false">Far from normal, ${far.length}</button></div><p>A bar at the left marks a measure far from its own normal: transits 20% off their average, positioning in the top or bottom tenth of three years, twice its readers, 5 points in a day, power or passengers 8% off, or short selling 10 points off its average.</p></div>
  <table class="cx-t"><colgroup><col class="a"><col class="b"><col class="c"><col><col class="e"><col class="f"></colgroup><thead><tr><th scope="col">Measure</th><th scope="col" class="num">Latest</th><th scope="col" class="num c">Change</th><th scope="col" class="h">Against its own history</th><th scope="col" class="e">90 days</th><th scope="col" class="d num">As of</th></tr></thead><tbody>${body}</tbody></table>`; }
function companies(t) { if (!t.co.length) return "";
  return `<h3 class="cx-h" id="cx-co">${esc(t.cn)}<small>${t.co.length} companies</small>${sec("insiders")}</h3><table class="cx-t k"><thead><tr><th scope="col">Company</th><th scope="col" class="tk x2"></th><th scope="col" class="num">Insiders, net, 45 days</th><th scope="col" class="num x2">Trades</th><th scope="col" class="num">Sold short</th><th scope="col" class="num">Readers</th><th scope="col" class="num last">Federal awards</th></tr></thead><tbody>${t.co.map(c => `<tr><th scope="row"><a href="${base}companies/go/?x=${esc(c.x)}&amp;s=${esc(c.t)}">${esc(c.n)}</a></th><td class="tk x2">${esc(c.t)}</td><td class="num">${c.nt ? mv(c.net, money(c.net)) : none("None filed")}</td><td class="num x2 cx-mut">${c.nt || ""}</td><td class="num">${c.sr == null ? none("No figure") : `<b>${c.sr.toFixed(0)}%</b><span class="bar" title="The mark is its 30-session average, ${c.sa.toFixed(0)}%"><i style="width:${Math.min(100, c.sr / .7).toFixed(0)}%"></i><u style="left:${Math.min(100, c.sa / .7).toFixed(0)}%"></u></span>`}</td><td class="num">${c.rd == null ? none("Not followed") : `<b>${c.rd.toFixed(1)}×</b>`}</td><td class="num last">${c.gov ? "<b>$" + (c.gov / 1e6).toFixed(0) + "m</b>" : none("None")}</td></tr>`).join("")}</tbody></table><p class="cx-note">Sold short: share of the last session's volume, the bar against its 30-session average (the mark). Readers: Wikipedia, times its normal day. Federal awards: 30 days.</p>`; }
function research(t) { const r = t.res;
  const rows = r.lib.map(x => `<tr><td class="dt">${day(x.d)}</td><td class="ty">Report</td><th scope="row"><a href="${base}research/pdf/${esc(x.s)}.pdf" target="_blank" rel="noopener" type="application/pdf">${esc(x.t)}</a></th><td class="n">${x.p ? x.p + " pages" : ""}</td></tr>`).join("") + r.notes.map(x => `<tr><td class="dt">${day(x.d)}</td><td class="ty">Close note</td><th scope="row"><a href="${base}reports/${esc(x.d)}/">${esc(x.t)}</a><q>${esc(x.q)}</q></th><td class="n">${x.c} mention${x.c > 1 ? "s" : ""}</td></tr>`).join("");
  return `<h3 class="cx-h" id="cx-res">In Research<small>${r.lib.length} report${r.lib.length === 1 ? "" : "s"}, ${r.nn} of the last ${r.of} close notes</small><a href="${base}research/">Research library &#8594;</a></h3><table class="cx-t r"><colgroup><col style="width:64px"><col class="ty" style="width:86px"><col><col style="width:84px"></colgroup><thead><tr><th scope="col">Date</th><th scope="col" class="ty">Kind</th><th scope="col">Title</th><th scope="col" class="n"></th></tr></thead><tbody>${rows || `<tr><td colspan="4" class="cx-mut">Nothing in the library is about this yet.</td></tr>`}</tbody></table>`; }
function markets(t) { const m = t.mk; if (!m || !m.rows.length) return "";
  const sgn = (x, bp) => Math.abs(x) < .005 ? (bp ? "0bp" : "0%") : mv(x, sign(x) + Math.abs(x).toFixed(bp ? 0 : 2) + (bp ? "bp" : "%"));
  return `<h3 class="cx-h" id="cx-mk">In Markets<small>at the close, ${day(m.d)}</small><a href="${base}live-markets/">Live Markets &#8594;</a></h3><table class="cx-t k"><thead><tr><th scope="col">Market</th><th scope="col" class="num">Last</th><th scope="col" class="num last">On the day</th></tr></thead><tbody>${m.rows.map(x => `<tr><th scope="row">${esc(x.l)}</th><td class="num"><b>${x.v.toLocaleString("en-US", {minimumFractionDigits: 2, maximumFractionDigits: x.v < 10 ? 3 : 2})}${x.bp ? "%" : ""}</b></td><td class="num last">${sgn(x.c, x.bp)}</td></tr>`).join("")}</tbody></table>${m.said ? `<p class="cx-said"><b>Close note, ${day(m.d)}.</b> ${esc(m.said)} <a href="${base}reports/${esc(m.d)}/">Read the note &#8594;</a></p>` : ""}`; }
function news(t) { return `<h3 class="cx-h" id="cx-nw">News${t.news ? `<small>the past week</small><a href="${base}companies/go/?x=${esc(t.tv.split(":")[0])}&amp;s=${esc(t.news)}">Companies, ${esc(t.news)} &#8594;</a>` : `<small>none for this subject</small>`}</h3>${t.news ? `<ul class="cx-news" data-news="${esc(t.news)}"><li class="cx-mut">Loading the week's headlines.</li></ul>` : `<p class="cx-note">The site's news feed covers US-listed companies only. Each company in the table above has its headlines on its own page.</p>`}`; }
function nav(t) { const all = t.groups.flatMap(g => g.rows); return `<nav class="cx-nav" aria-label="In this panel"><a href="#cx-alt">Alternative data <b>${all.length}</b></a>${t.co.length ? `<a href="#cx-co">${esc(t.cn.replace(/^(The|Its) /, "").replace(/^./, c => c.toUpperCase()))} <b>${t.co.length}</b></a>` : ""}<a href="#cx-res">Research <b>${t.res.lib.length + t.res.nn}</b></a>${t.mk && t.mk.rows.length ? `<a href="#cx-mk">Markets <b>${t.mk.rows.length}</b></a>` : ""}<a href="#cx-nw">News</a><span>Each figure carries its own date. Nothing here is a forecast.</span></nav>`; }
function chooser(id) { const kinds = []; Object.entries(CX.subjects).forEach(([k, s]) => { let g = kinds.find(x => x[0] === s.kind); if (!g) kinds.push(g = [s.kind, []]); g[1].push([k, s.title]); });
  return `<label class="cx-pick"><span>Subject</span><select aria-label="Subject">${kinds.map(([n, l]) => `<optgroup label="${esc(n)}">${l.map(([k, tt]) => `<option value="${k}"${k === id ? " selected" : ""}>${esc(tt)}</option>`).join("")}</optgroup>`).join("")}</select></label>`; }
const FOOT = `<p class="cx-foot">Every figure is measured, dated and from the section named beside it. Andra Markets draws no conclusion from them and forecasts nothing.</p>`;

function sparks(el) { el.querySelectorAll("canvas[data-s]").forEach(cv => { const s = JSON.parse(cv.dataset.s), d = Math.min(2, devicePixelRatio || 1); cv.width = 96 * d; cv.height = 26 * d; const g = cv.getContext("2d"); g.setTransform(d, 0, 0, d, 0, 0); const lo = Math.min(...s), hi = Math.max(...s), y = v => 22 - (v - lo) / (hi - lo || 1) * 18; g.beginPath(); s.forEach((v, i) => { const x = 1 + i / (s.length - 1) * 92; i ? g.lineTo(x, y(v)) : g.moveTo(x, y(v)); }); g.strokeStyle = "#f2f3f3"; g.lineWidth = 1.2; g.stroke(); g.fillStyle = "#f2f3f3"; g.beginPath(); g.arc(93, y(s[s.length - 1]), 2, 0, 7); g.fill(); }); }
function wire(el, id) {
  el.querySelectorAll("[data-far]").forEach(b => b.onclick = () => { el.querySelectorAll("[data-far]").forEach(x => x.setAttribute("aria-pressed", x === b)); el.classList.toggle("cx-far", b.dataset.far === "1"); });
  el.querySelectorAll(".cx-nav a").forEach(a => a.onclick = e => { const to = el.querySelector(a.getAttribute("href")); if (to) { e.preventDefault(); to.scrollIntoView({block: "start"}); } });
  const pick = el.querySelector(".cx-pick select"); if (pick) pick.onchange = () => show(pick.value);
  sparks(el);
  const ul = el.querySelector("[data-news]"); if (!ul || !CX.api) { if (ul) ul.innerHTML = `<li class="cx-mut">The headlines are on the company's own page.</li>`; return; }
  fetch(CX.api + "/news?t=" + encodeURIComponent(ul.dataset.news), {headers: {Accept: "application/json"}}).then(r => r.json()).then(d => { if (cur !== id) return; const it = (d.items || []).filter(n => /^https?:\/\//.test(n.url)).slice(0, 6); ul.innerHTML = it.length ? it.map(n => `<li><a href="${esc(n.url)}" target="_blank" rel="noopener nofollow">${esc(n.title)}</a><small>${esc(n.source)}, ${day(new Date(n.time * 1000).toISOString().slice(0, 10))}</small></li>`).join("") : `<li class="cx-mut">No headlines in the past week.</li>`; }).catch(() => { ul.innerHTML = `<li class="cx-mut">The headlines did not load. They are on the company's own page.</li>`; }); }

// The subject for what the page holds now: what the screen says is chosen (data-cx on <html>), else the screen's own.
function subjectHere() { const k = document.documentElement.dataset.cx; return (k && CX.from[k]) || CX.from["page:" + page] || Object.keys(CX.subjects)[0]; }
function show(id) { const t = CX.subjects[id]; if (!t) return; cur = id;
  if (inline) { inline.hidden = false; inline.innerHTML = `<div class="cx__head"><h2>${esc(t.title)}: what the rest of Andra Markets shows</h2><p>${dayY(CX.asof)}. Each section leads to its own page.</p></div>${nav(t)}<div id="cx-alt"></div>${monitor(t)}${companies(t)}<div class="cx-two"><div>${research(t)}</div><div>${markets(t)}</div></div>${news(t)}${FOOT}`; wire(inline, id); return; }
  panel.querySelector(".cx-dr__in").innerHTML = `<h2>${esc(t.title)}</h2><p class="cx-sub">What the rest of Andra Markets shows, ${dayY(CX.asof)}</p>${chooser(id)}<div class="cx-chart"><p>${esc(t.tvn || t.title)}: TradingView's chart loads here</p></div><p class="cx-by"><a href="https://www.tradingview.com/" rel="noopener nofollow" target="_blank">${esc(t.tvn || t.title)}, chart by TradingView</a></p>${nav(t)}<div id="cx-alt"></div>${monitor(t)}${companies(t)}${research(t)}${markets(t)}${news(t)}${FOOT}`;
  const box = panel.querySelector(".cx-chart");
  // TradingView's chart only for a reader who allowed it in the cookie notice (assets/consent.js)
  if (!(window.AndraConsent && AndraConsent.has("tv"))) { box.innerHTML = `<p>The chart is TradingView's, which may set its own cookies. <a href="${base}privacy/#storage" data-ck-allow="tv">Show it</a></p>`; wire(panel, id); panel.scrollTop = 0; return; }
  const f = document.createElement("iframe"); f.title = "TradingView chart of " + (t.tvn || t.title); f.loading = "lazy"; f.referrerPolicy = "no-referrer";
  f.src = "https://s.tradingview.com/widgetembed/?symbol=" + encodeURIComponent(t.tv) + "&interval=D&theme=dark&style=2&hide_top_toolbar=1&hide_legend=0&saveimage=0&locale=en"; f.onload = () => { const p = box.querySelector("p"); if (p) p.hidden = true; }; box.appendChild(f);
  wire(panel, id); panel.scrollTop = 0; }

function load(then) { if (CX) return then(); if (asked) return asked.push(then); asked = [then];
  const s = document.createElement("script"); s.src = base + "hedge-fund-data/cx.js?d=" + new Date().toISOString().slice(0, 10);
  s.onload = () => { CX = window.ANDRA_CX; if (CX) asked.forEach(f => f()); else fail(); }; s.onerror = fail; document.head.appendChild(s); }
function fail() { if (inline) inline.hidden = true; if (panel) panel.querySelector(".cx-dr__in").innerHTML = `<h2>Connections</h2><p class="cx-sub">The figures did not load. Try again in a moment.</p>`; asked = null; }

if (inline) {
  // Live Markets: follow the chart's symbol (assets/markets.js announces each change).
  const at = sym => load(() => { const id = CX.from["tv:" + sym]; if (id) show(id); else { inline.hidden = true; cur = null; } });
  document.addEventListener("andra:symbol", e => at(e.detail));
  const main = document.querySelector("[data-tv-main]"); if (main && main.getAttribute("data-tv-symbol")) at(main.getAttribute("data-tv-symbol"));
} else {
  // In a shadow root: the screens style every table and heading of their page, and none of that belongs here.
  const host = document.createElement("div"), sh = host.attachShadow({mode: "open"}), sheet = document.querySelector('link[href*="connections.css"]');
  sh.innerHTML = `<link rel="stylesheet" href="${esc(sheet ? sheet.href : base + "assets/connections.css")}"><div class="cx-root"><aside class="cx-dr" id="cx-dr" role="dialog" aria-label="Connections" hidden tabindex="-1"><div class="cx-dr__top"><span>Connections, from ${esc(NAMES[page] || "this screen")}</span><button class="cx-act" type="button" data-close>Close</button></div><div class="cx-dr__in"><p class="cx-sub">Loading.</p></div></aside></div>`;
  document.body.appendChild(host); panel = sh.querySelector(".cx-dr");
  opener = document.createElement("button"); opener.type = "button"; opener.className = "cx-open"; opener.textContent = "Connections"; opener.title = "What the rest of Andra Markets shows about this (C)"; opener.setAttribute("aria-controls", "cx-dr"); opener.setAttribute("aria-expanded", "false"); bar.appendChild(opener);
  const close = () => { panel.hidden = true; opener.setAttribute("aria-expanded", "false"); document.documentElement.classList.remove("cx-on"); panel.querySelectorAll("iframe").forEach(f => f.remove()); opener.focus(); };
  const open = () => { panel.hidden = false; opener.setAttribute("aria-expanded", "true"); document.documentElement.classList.add("cx-on"); panel.focus(); load(() => show(subjectHere())); };
  opener.onclick = () => panel.hidden ? open() : close();
  panel.querySelector("[data-close]").onclick = close;
  addEventListener("keydown", e => { if (e.key === "Escape" && !panel.hidden) { e.stopPropagation(); close(); } else if ((e.key === "c" || e.key === "C") && !e.metaKey && !e.ctrlKey && !e.altKey && !/^(INPUT|TEXTAREA|SELECT)$/.test(((sh.activeElement || document.activeElement) || {}).tagName || "")) { panel.hidden ? open() : close(); } }, true);
}
})();
