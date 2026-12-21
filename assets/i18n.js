/* The site in five languages (owner-approved, 11 Dec 2026; tools/i18n.py).
   Loaded only by the copies of the pages in es/, pt/, fr/ and de/, after assets/i18n/<lang>.js
   (window.ANDRA_I18N: the language, its formats and the translations of the text the
   scripts write) and before the page's own scripts. The page itself was translated by the
   build; this translates what the scripts add after it loads, with the same keys as
   tools/i18n.py: a run of text with its inline markup, tags as <0>..</0> and <1/>, figures
   and dates as {0}, {1}. It also keeps links inside the language, puts figures and dates in
   the language's format, and translates the text drawn on canvases. Text under
   translate="no" (the notes, the forum's messages) is left as it is. Anything without a
   translation stays in English. */
(function () {
  "use strict";
  var L = window.ANDRA_I18N;
  if (!L || !L.lang || L.lang === "en") return;
  var T = L.t || {}, F = L.fmt, LANG = L.lang;
  var MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
  var DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
  var MON = "(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)";
  var DAY = "(?:Mon(?:day)?|Tue(?:s(?:day)?)?|Wed(?:nesday)?|Thu(?:r(?:s(?:day)?)?)?|Fri(?:day)?|Sat(?:urday)?|Sun(?:day)?)";
  // the same pattern as TOKEN_SRC in tools/i18n.py
  var TOKEN_SRC = "(?:(" + DAY + "),? )?(\\d{1,2}) (" + MON + ")\\.?(?: (\\d{4}))?(?![\\w])" +
    "|(?:(" + DAY + "),? )?(" + MON + ")\\.? (\\d{1,2})(?:, (\\d{4}))?(?![\\w])" +
    "|(" + MON + ")\\.? (\\d{4})(?![\\w])" +
    "|(\\d{1,3}(?:,\\d{3})+(?:\\.\\d+)?|\\d+(?:\\.\\d+)?)";
  var LETTERS = /[A-Za-z]{2}/;
  var FIGURE_ONLY = /^[\s\d{}+\-−–—%$€£¥.,:;\/()×x~≈<>|·*#&@!?'’"=\[\]]*(?:bp|bps|pp|pts?|[kKmMbBtT]|bn|tn|mn|yr?s?|[dwmyDWMY]|[YQH]\d?)?[\s\d{}%.,)]*$/;
  var INLINE = toSet("a abbr b bdi bdo br cite code data dfn em i kbd mark q s samp small span strong sub sup time u var wbr img svg label del ins");
  var ATOMIC = toSet("code kbd samp var img svg br wbr input select textarea canvas math iframe video audio object");
  var RAW = toSet("script style textarea title noscript template");
  var ATTRS = ["title", "alt", "aria-label", "placeholder", "aria-description", "aria-roledescription", "aria-valuetext", "data-tip", "data-title"];
  function toSet(s) { var o = {}; s.split(" ").forEach(function (k) { o[k.toUpperCase()] = 1; }); return o; }

  function monthIndex(n) { n = n.toLowerCase(); for (var i = 0; i < 12; i++) if (n.slice(0, 3) === MONTHS[i].slice(0, 3)) return i; return 0; }
  function dayIndex(n) { n = n.toLowerCase(); for (var i = 0; i < 7; i++) if (n.slice(0, 3) === DAYS[i].slice(0, 3)) return i; return 0; }
  function isDigit(c) { return c >= "0" && c <= "9"; }
  function isAlpha(c) { return /[A-Za-z]/.test(c); }
  function unitPrefix(text, s) { var two = text.slice(Math.max(0, s - 2), s); return two === "US" || two === "C$" || two === "A$" || two === "HK" || two === "R$" || "$€£¥₹".indexOf(text.charAt(s - 1)) >= 0; }

  // the tag placeholders of a run (<0>, </0>, <1/>) are left as they are
  // with names (namesRe()), each of the page's names is a slot too, kept as it is
  function tokenize(text, names) {
    var toks = [], parts = text.split(/(<\/?\d+\/?>)/), out = "";
    for (var i = 0; i < parts.length; i++) {
      if (i % 2) { out += parts[i]; continue; }
      if (!names) { out += tokenizePart(parts[i], toks); continue; }
      var p = parts[i], pos = 0, m;
      names.lastIndex = 0;
      while ((m = names.exec(p))) {
        // no lookbehind in older Safari: a name glued to a letter before it is no name
        if (m.index && /\w/.test(p.charAt(m.index - 1))) { names.lastIndex = m.index + 1; continue; }
        out += tokenizePart(p.slice(pos, m.index), toks) + "{" + toks.length + "}";
        toks.push(["x", m[0]]);
        pos = m.index + m[0].length;
      }
      out += tokenizePart(p.slice(pos), toks);
    }
    return [out, toks];
  }
  // The page's names: the text of its translate="no" elements (a company's or a coin's name,
  // a ticker), as tools/i18n.py page_names. A sentence with one in it and no translation of its
  // own is looked up again with the name as a slot, so one translation serves every company.
  var namesN = -1, namesR = null;
  function namesRe() {
    var els = document.querySelectorAll('[translate="no"],.notranslate');
    if (els.length === namesN) return namesR;
    namesN = els.length;
    var seen = {}, list = [];
    for (var i = 0; i < els.length; i++) {
      var t = (els[i].textContent || "").replace(/\s+/g, " ").trim();
      if (t.length >= 2 && t.length <= 80 && /[A-Za-z]/.test(t) && !seen[t]) { seen[t] = 1; list.push(t); }
    }
    list.sort(function (a, b) { return b.length - a.length; });
    namesR = list.length ? new RegExp("(?:" + list.map(function (t) { return t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }).join("|") + ")(?![\\w])", "g") : null;
    return namesR;
  }
  function lookNamed(core, part) {
    var re = namesRe();
    if (!re) return null;
    re.lastIndex = 0;
    if (!re.test(core)) return null;
    var tt = tokenize(core, re), t = look(tt[0], part);
    return t ? [t, tt[1]] : null;
  }
  function tokenizePart(text, toks) {
    var re = new RegExp(TOKEN_SRC, "g"), out = "", pos = 0, m;
    while ((m = re.exec(text))) {
      if (m[0] === "") { re.lastIndex++; continue; }
      var s = m.index, e = s + m[0].length, prev = s ? text.charAt(s - 1) : "", tok;
      if (m[11] !== undefined) {
        var nxt = text.slice(e, e + 2);
        if (prev && (isDigit(prev) || ".,_".indexOf(prev) >= 0) || isAlpha(prev) && !unitPrefix(text, s) || /^[.,]\d/.test(nxt)) continue;
        tok = ["n", m[11]];
      } else {
        if (prev && /[A-Za-z0-9]/.test(prev)) continue;
        var wd, d, mo, y;
        if (m[3]) { wd = m[1]; d = m[2]; mo = m[3]; y = m[4]; }
        else if (m[6]) { wd = m[5]; mo = m[6]; d = m[7]; y = m[8]; }
        else { wd = null; d = null; mo = m[9]; y = m[10]; }
        var longm = mo.replace(/\.$/, "").length > 3 && mo !== "June" && mo !== "July" && mo !== "Sept";
        tok = ["d", [wd ? dayIndex(wd) : null, d ? +d : null, monthIndex(mo), y ? +y : null, longm, wd ? wd.length > 4 : false]];
      }
      out += text.slice(pos, s) + "{" + toks.length + "}";
      toks.push(tok);
      pos = e;
    }
    return out + text.slice(pos);
  }

  function fmtTok(tok) {
    if (tok[0] === "x") return tok[1];
    if (tok[0] === "n") return tok[1].replace(/,/g, "\u0000").replace(/\./g, F.dec).replace(/\u0000/g, F.grp);
    var v = tok[1], mname = v[4] ? F.month[v[2]] : F.mon[v[2]], s;
    if (v[1] === null) s = F.my.replace("{m}", mname).replace("{y}", v[3]);
    else if (v[3] === null) s = F.dm.replace("{d}", v[1]).replace("{m}", mname);
    else s = F.dmy.replace("{d}", v[1]).replace("{m}", mname).replace("{y}", v[3]);
    if (v[0] !== null) s = (v[5] ? F.day[v[0]] : F.wd[v[0]]) + " " + s;
    return s;
  }
  function fill(t, toks) { return t.replace(/\{(\d+)\}/g, function (a, i) { return toks[+i] ? fmtTok(toks[+i]) : a; }); }
  function marks(s) { return (s.match(/<\/?\d+\/?>|\{\d+\}/g) || []).sort().join(); }
  // tools/i18n_extract.py reads the pages with window.__I18N_HARVEST set, to learn the keys the scripts make
  var HARVEST = window.__I18N_HARVEST || null;
  function look(key, part) { if (HARVEST && !part) HARVEST.add(key); var t = T[key]; return t && marks(t) === marks(key) ? t : null; }

  var memo = new Map();
  // Plain text: its translation, figures and dates in the language's format; or null.
  function tr(text, figures, part) {
    if (text == null) return null;
    text = String(text);
    var k = text + (figures ? "\u0001" : "") + (part ? "\u0002" : "");
    if (memo.has(k)) return memo.get(k);
    var mm = /^(\s*)([\s\S]*?)(\s*)$/.exec(text), core = mm[2].replace(/\s+/g, " "), r = null;
    if (core) {
      var tt = tokenize(core), tpl = tt[0], toks = tt[1];
      if (!LETTERS.test(tpl)) { if (figures && toks.length && FIGURE_ONLY.test(tpl)) r = mm[1] + fill(tpl, toks) + mm[3]; }
      else {
        var t = look(tpl, part);
        if (!t) { var nt = lookNamed(core, part); if (nt) { t = nt[0]; toks = nt[1]; } }
        if (t) r = mm[1] + fill(t, toks) + mm[3];
      }
    }
    if (memo.size > 20000) memo.clear();
    memo.set(k, r);
    return r;
  }
  window.AndraI18n = { lang: LANG, t: function (s) { var r = tr(s, true); return r === null ? s : r; } };

  // ------------------------------------------------------------------ the DOM
  var done = new WeakMap(); // node -> the text (or attribute values) it was given here
  function noTr(el) { return el.getAttribute && (el.getAttribute("translate") === "no" || el.classList && el.classList.contains("notranslate")); }
  function underNo(n) { for (var e = n.nodeType === 1 ? n : n.parentNode; e && e.nodeType === 1; e = e.parentNode) if (noTr(e) || RAW[e.tagName.toUpperCase()]) return true; return false; }
  function hasSvgText(el) { return !!(el.querySelector && el.querySelector("text,tspan,title,desc")); }
  function inlineNode(n) {
    if (n.nodeType === 3) return true;
    if (n.nodeType !== 1) return n.nodeType === 8;
    var tag = n.tagName.toUpperCase();
    if (n.hasAttribute("data-i18n-run")) return false; // its text is translated on its own (tools/i18n.py is_inline)
    if (ATOMIC[tag]) return tag !== "SVG" || !hasSvgText(n);
    if (!INLINE[tag] || noTr(n)) return !!INLINE[tag] && noTr(n);
    for (var c = n.firstChild; c; c = c.nextSibling) if (!inlineNode(c)) return false;
    return true;
  }
  function atomicEl(n) { var tag = n.tagName.toUpperCase(); return ATOMIC[tag] || (INLINE[tag] && noTr(n)) || !n.firstChild; }

  function keyOf(run) {
    var parts = [], elems = [];
    (function walk(ns) {
      for (var i = 0; i < ns.length; i++) {
        var n = ns[i];
        if (n.nodeType === 3) parts.push(n.nodeValue);
        else if (n.nodeType !== 1) continue;
        else if (atomicEl(n)) { parts.push("<" + elems.length + "/>"); elems.push(n); }
        else { var k = elems.length; elems.push(n); parts.push("<" + k + ">"); walk(n.childNodes); parts.push("</" + k + ">"); }
      }
    })(run);
    return [parts.join("").replace(/\s+/g, " "), elems];
  }

  function texts(run, out) {
    for (var i = 0; i < run.length; i++) {
      var n = run[i];
      if (n.nodeType === 3) out.push(n);
      else if (n.nodeType === 1 && !ATOMIC[n.tagName.toUpperCase()] && !noTr(n)) texts(n.childNodes, out);
    }
    return out;
  }

  function setText(n, v) { n.nodeValue = v; done.set(n, v); }

  function doRun(run) {
    var ko = keyOf(run), key = ko[0], elems = ko[1];
    var mm = /^(\s*)([\s\S]*?)(\s*)$/.exec(key), core = mm[2];
    if (!core) return;
    var tt = tokenize(core), tpl = tt[0], toks = tt[1], plain = tpl.replace(/<\/?\d+\/?>/g, "");
    var ts = texts(run, []), fresh = false;
    for (var i = 0; i < ts.length; i++) if (done.get(ts[i]) !== ts[i].nodeValue) { fresh = true; break; }
    if (!fresh) return;
    if (!LETTERS.test(plain)) {
      if (toks.length && FIGURE_ONLY.test(plain)) ts.forEach(function (n) { if (done.get(n) === n.nodeValue) return; var r = tr(n.nodeValue, true); if (r !== null) setText(n, r); else done.set(n, n.nodeValue); });
      return;
    }
    var t = look(tpl);
    if (!t) { var nt = lookNamed(core); if (nt) { t = nt[0]; toks = nt[1]; } }
    if (!t) {
      ts.forEach(function (n) { if (done.get(n) === n.nodeValue) return; var r = tr(n.nodeValue, true, ts.length > 1 || run.length > 1); if (r !== null) setText(n, r); else done.set(n, n.nodeValue); });
      return;
    }
    // rebuild the run from the translation, reusing its elements (and their listeners)
    var filled = fill(t, toks), parent = run[0].parentNode, first = run[0];
    var lead = run[0].nodeType === 3 ? /^\s*/.exec(run[0].nodeValue)[0] : "", last = run[run.length - 1];
    var trail = last.nodeType === 3 ? /\s*$/.exec(last.nodeValue)[0] : "";
    // mark the place first: building the fragment moves the run's own elements into it
    var anchor = document.createTextNode("");
    parent.insertBefore(anchor, first);
    var frag = document.createDocumentFragment(), stack = [frag], re = /<(\/?)(\d+)(\/?)>/g, pos = 0, m;
    function addText(s) { if (!s) return; var tn = document.createTextNode(s); done.set(tn, s); stack[stack.length - 1].appendChild(tn); }
    addText(lead);
    while ((m = re.exec(filled))) {
      addText(filled.slice(pos, m.index));
      var el = elems[+m[2]];
      if (!el) { pos = re.lastIndex; continue; }
      if (m[3]) stack[stack.length - 1].appendChild(el);
      else if (m[1]) stack.pop();
      else { while (el.firstChild) el.removeChild(el.firstChild); stack[stack.length - 1].appendChild(el); stack.push(el); }
      pos = re.lastIndex;
    }
    addText(filled.slice(pos));
    stack = [frag];
    addText(trail);
    run.forEach(function (n) { if (n.parentNode === parent) parent.removeChild(n); });
    parent.insertBefore(frag, anchor);
    parent.removeChild(anchor);
  }

  // the runs of text directly in el (and, deep, in every block inside it)
  function visit(el, deep) {
    if (el.nodeType !== 1 || noTr(el) || RAW[el.tagName.toUpperCase()]) return;
    if (el.tagName.toUpperCase() === "SVG" && !hasSvgText(el)) return;
    attrs(el);
    var run = [], kids = Array.prototype.slice.call(el.childNodes);
    kids.push(null);
    for (var i = 0; i < kids.length; i++) {
      var k = kids[i];
      if (k && inlineNode(k)) { run.push(k); if (k.nodeType === 1 && deep) attrsDeep(k); continue; }
      if (run.length) { doRun(run); run = []; }
      if (k && k.nodeType === 1 && deep) visit(k, true);
    }
  }
  function attrsDeep(el) { attrs(el); var all = el.querySelectorAll ? el.querySelectorAll("*") : []; for (var i = 0; i < all.length; i++) attrs(all[i]); }

  function attrs(el) {
    if (!el.getAttribute) return;
    var seen = done.get(el) || {};
    for (var i = 0; i < ATTRS.length; i++) {
      var a = ATTRS[i], v = el.getAttribute(a);
      if (v && seen[a] !== v) { var r = tr(v, true); if (r !== null && r !== v) { seen[a] = r; el.setAttribute(a, r); } else seen[a] = v; }
    }
    if (el.tagName === "INPUT" && /^(submit|button|reset)$/.test(el.type) && el.value && seen.value !== el.value) { var rv = tr(el.value, true); seen.value = rv || el.value; if (rv) el.value = rv; }
    if (el.tagName === "A" || el.hasAttribute("data-href")) link(el, seen);
    done.set(el, seen);
  }

  // ------------------------------------------------------------------ links
  var body = document.body, base = (body && body.getAttribute("data-base")) || "../";
  var ROOT = new URL(base, location.href).pathname, LROOT = ROOT + LANG + "/";
  var PAGES = L.pages || null;
  function pageUrl(u) {
    if (u.origin !== location.origin || u.pathname.indexOf(ROOT) !== 0 || u.pathname.indexOf(LROOT) === 0) return false;
    var p = u.pathname.slice(ROOT.length), top = p.split("/")[0], last = p.split("/").pop();
    if (/^(es|pt|fr|de)$/.test(top)) return false;
    if (p !== "" && p !== "index.html" && p !== "404.html" && PAGES && PAGES.indexOf(top) < 0) return false;
    if (top === "assets") return false;
    return last === "" || last === "index.html" || last.indexOf(".") < 0;
  }
  function link(el, seen) {
    if (el.hasAttribute("hreflang")) return;
    ["href", "data-href"].forEach(function (a) {
      var v = el.getAttribute(a);
      if (!v || seen[a] === v || /^(#|mailto:|tel:|javascript:|data:|blob:)/.test(v)) return;
      try {
        var u = new URL(v, location.href);
        if (pageUrl(u)) { var nv = LROOT + u.pathname.slice(ROOT.length) + u.search + u.hash; el.setAttribute(a, nv); seen[a] = nv; }
        else seen[a] = v;
      } catch (e) { seen[a] = v; }
    });
  }
  // a script that sends the reader to another page keeps them in the language
  function keepIn(u) { try { var x = new URL(u, location.href); return pageUrl(x) ? LROOT + x.pathname.slice(ROOT.length) + x.search + x.hash : u; } catch (e) { return u; } }
  try {
    var L0 = Location.prototype, asg = L0.assign, rpl = L0.replace;
    L0.assign = function (u) { return asg.call(this, keepIn(u)); };
    L0.replace = function (u) { return rpl.call(this, keepIn(u)); };
  } catch (e) { /* not writable here */ }
  document.addEventListener("click", function (e) {
    var a = e.target && e.target.closest && e.target.closest("a[href]");
    if (a && !a.hasAttribute("hreflang")) { var v = a.getAttribute("href"), nv = keepIn(v); if (nv !== v && !/^(#|mailto:|tel:|javascript:)/.test(v)) a.setAttribute("href", nv); }
  }, true);

  // ------------------------------------------------------------------ watching
  var queue = new Set(), deepQ = new Set(), pending = false, busy = false;
  function blockOf(n) {
    var e = n.nodeType === 1 ? n : n.parentNode;
    while (e && e.nodeType === 1 && e.parentNode && e.parentNode.nodeType === 1 && inlineNode(e)) e = e.parentNode;
    return e;
  }
  function flush() {
    // what the page wrote since the last call is still unread: take it in now, or takeAll() below would drop it
    observers.forEach(function (o) { onMut(o.takeRecords()); });
    pending = false;
    busy = true;
    try {
      deepQ.forEach(function (n) { if (n.isConnected && !underNo(n)) { var b = blockOf(n); if (b && b !== n && b.nodeType === 1) visit(b, false); visit(n, true); } });
      queue.forEach(function (n) { if (n && n.isConnected && n.nodeType === 1 && !underNo(n)) visit(n, false); });
    } finally {
      deepQ.clear(); queue.clear();
      takeAll();
      busy = false;
    }
  }
  var observers = [];
  function takeAll() { observers.forEach(function (o) { o.takeRecords(); }); }
  function onMut(list) {
    if (busy) return;
    for (var i = 0; i < list.length; i++) {
      var r = list[i], t = r.target;
      if (r.type === "childList") {
        for (var j = 0; j < r.addedNodes.length; j++) {
          var a = r.addedNodes[j];
          if (a.nodeType === 1) { if (inlineNode(a)) queue.add(blockOf(a)); else deepQ.add(a); if (a.tagName === "TITLE") title(); }
          else if (a.nodeType === 3) queue.add(blockOf(a));
        }
        if (t.nodeType === 1 && r.removedNodes.length && !r.addedNodes.length) continue;
        if (t.nodeName === "TITLE") title();
      } else if (r.type === "characterData") {
        if (t.parentNode && t.parentNode.nodeName === "TITLE") { title(); continue; }
        if (done.get(t) !== t.nodeValue) queue.add(blockOf(t));
      } else if (r.type === "attributes") {
        if (t.nodeType === 1) queue.add(t), attrs(t);
      }
    }
    if (!pending && (queue.size || deepQ.size)) { pending = true; Promise.resolve().then(flush); }
  }
  function observe(rootNode) {
    var o = new MutationObserver(onMut);
    o.observe(rootNode, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS.concat(["href", "data-href", "value"]) });
    observers.push(o);
  }
  var lastTitle = null;
  function title() { var t = document.title; if (t === lastTitle) return; var r = tr(t, true); if (r !== null && r !== t) { lastTitle = r; document.title = r; } else lastTitle = t; }
  observe(document.documentElement);
  try {
    var ash = Element.prototype.attachShadow;
    Element.prototype.attachShadow = function () { var s = ash.apply(this, arguments); observe(s); return s; };
  } catch (e) { /* no shadow DOM */ }

  // ------------------------------------------------------------------ canvases and dialogs
  try {
    var C = CanvasRenderingContext2D.prototype;
    ["fillText", "strokeText", "measureText"].forEach(function (name) {
      var f = C[name];
      C[name] = function (text) { var r = typeof text === "string" || typeof text === "number" ? tr(String(text), true) : null; if (r !== null) { var a = Array.prototype.slice.call(arguments); a[0] = r; return f.apply(this, a); } return f.apply(this, arguments); };
    });
  } catch (e) { /* no canvas */ }
  ["alert", "confirm", "prompt"].forEach(function (name) {
    var f = window[name];
    if (typeof f !== "function") return;
    window[name] = function (msg) { var a = Array.prototype.slice.call(arguments); if (typeof msg === "string") a[0] = window.AndraI18n.t(msg); return f.apply(window, a); };
  });
})();
