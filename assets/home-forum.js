// The Forum's screen on the homepage (owner-approved mock, 7 Dec 2026: docs/proposals/home-forum.html, "móntala en
// la portada"): messages keep coming in, in the forum's own bubbles. Someone types, the dots give way to the message,
// reactions follow, and every message above glides up (FLIP) instead of jumping. The messages are written for this
// screen, not read from the forum. It runs only while the screen is near; with reduced motion they stand still.
(function () {
  var room = document.getElementById("hf-room"); if (!room) return;
  var reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  var spark = '<svg viewBox="0 0 280 70" aria-hidden="true"><path d="M0 52 L20 48 L40 50 L60 41 L80 44 L100 36 L120 39 L140 30 L160 33 L180 24 L200 27 L220 18 L240 21 L260 12 L280 9" fill="none" stroke="#1fd27a" stroke-width="1.6"/>' +
    '<path d="M0 52 L20 48 L40 50 L60 41 L80 44 L100 36 L120 39 L140 30 L160 33 L180 24 L200 27 L220 18 L240 21 L260 12 L280 9 L280 70 L0 70Z" fill="rgba(31,210,122,.08)"/></svg>';
  // [who, division, text, time, reactions]; "me" is the reader
  var S = [
    ["Lucía", "Sales & Trading", "CPI at 8:30 tomorrow. Anyone expecting a hot print?", "21:02"],
    ["Tom", "Investment Banking", "Core has run 0.3% three months straight. I'd say in line.", "21:03", [["👍", 4]]],
    ["me", "", "Swaps still price two cuts by June either way", "21:03"],
    ["Aisha", "Asset Management", '<span class="hf-tk">$NVDA</span> <span class="hf-up">+2.4%</span> after hours on the guide', "21:05", [["🔥", 3], ["📈", 2]]],
    ["Marco", "Quant", '<span class="hf-chart"><span class="hf-ct">S&amp;P 500<span>1M · <span class="hf-up">+3.1%</span></span></span>' + spark + "</span>Four weeks up, breadth finally joining in", "21:06"],
    ["Marco", "Quant", "Equal weight is doing the work now, not the megacaps", "21:06"],
    ["Lucía", "Sales & Trading", '<span class="hf-tk">$BTC</span> <span class="hf-down">−1.1%</span> since the open, liquidations ticking up', "21:08", [["😮", 2]]],
    ["me", "", "Funding flipped negative on two venues an hour ago", "21:08", [["👍", 3]]],
    ["Tom", "Investment Banking", "Read today's close note? The bit on the yield curve is good", "21:10", [["❤️", 2]]]
  ], i = 0, last = null, on = false, timer = null;
  function later(f, ms) { timer = setTimeout(function () { timer = null; f(); }, ms); }
  // FLIP: note where every message sits, make the change, then let each glide from its old place to its new one
  function flip(change) {
    if (reduce) { change(); return; }
    var kids = [].slice.call(room.children), before = kids.map(function (k) { return k.getBoundingClientRect().top; });
    change();
    kids.forEach(function (k, n) { if (!k.isConnected) return; var dy = before[n] - k.getBoundingClientRect().top; if (!dy) return;
      k.style.transition = "none"; k.style.transform = "translateY(" + dy + "px)"; k.getBoundingClientRect();
      k.style.transition = "transform .7s cubic-bezier(.22,1,.36,1)"; k.style.transform = ""; });
  }
  function bubble(s) {
    var me = s[0] === "me", cont = last === s[0], m = document.createElement("div");
    m.className = "hf-m hf-new" + (me ? " hf-me" : "") + (cont ? " hf-cont" : " hf-first");
    m.innerHTML = '<div class="hf-b">' + (!me && !cont ? '<span class="hf-who">' + s[0] + "<i>" + s[1] + "</i></span>" : "") + s[2] + '<span class="hf-t">' + s[3] + "</span></div>";
    last = s[0]; return m;
  }
  function trim() { while (room.children.length > 14) room.removeChild(room.firstChild); }
  function react(m, s) {
    if (!s[4]) return;
    var add = function () { flip(function () { var r = document.createElement("div"); r.className = "hf-rx"; r.innerHTML = s[4].map(function (x, k) { return '<span style="animation-delay:' + k * 110 + 'ms">' + x[0] + "<b>" + x[1] + "</b></span>"; }).join(""); m.appendChild(r); }); };
    if (reduce) add(); else setTimeout(add, 1100);
  }
  if (reduce) { S.forEach(function (s) { var m = bubble(s); room.appendChild(m); react(m, s); }); return; }
  function next() {
    if (!on) return;
    var s = S[i % S.length]; i++;
    if (i > 1 && (i - 1) % S.length === 0) last = null;
    if (s[0] === "me") { later(function () { var m = bubble(s); flip(function () { room.appendChild(m); trim(); }); react(m, s); later(next, 1700); }, 900); return; }
    var ty = document.createElement("div"); ty.className = "hf-m hf-new" + (last === s[0] ? " hf-cont" : ""); ty.innerHTML = '<span class="hf-typing"><i></i><i></i><i></i></span>';
    flip(function () { room.appendChild(ty); trim(); });
    later(function () {
      ty.firstChild.classList.add("hf-bye");                     // the dots fade, then the message takes their place
      later(function () { var m = bubble(s); flip(function () { room.replaceChild(m, ty); }); react(m, s); later(next, 1900); }, 220);
    }, 900 + Math.min(1800, s[2].replace(/<[^>]+>/g, "").length * 22));
  }
  function run(v) { if (v === on) return; on = v; if (on && !timer) later(next, 400); }
  if (window.IntersectionObserver) new IntersectionObserver(function (es) { run(es[0].isIntersecting && !document.hidden); }, { rootMargin: "200px 0px" }).observe(room);
  else run(true);
  document.addEventListener("visibilitychange", function () { if (document.hidden) run(false); else { var r = room.getBoundingClientRect(); run(r.bottom > -200 && r.top < innerHeight + 200); } });
})();
