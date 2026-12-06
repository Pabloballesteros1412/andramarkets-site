// Interview simulator (interview-simulator/): a mock interview answered aloud or typed, against the clock
// (owner-approved mock, 6 Dec 2026, docs/proposals/interviews.html). Choose a division, a length and how to
// answer. Each question has its clock; aloud, the browser's own speech recognition writes down what you say as
// you say it (the audio is never kept or sent by this site; in Chrome the browser sends it to Google to turn
// it into text). Then your answer beside the key points it says, the model answer, the likely follow-up and
// your own rating. At the end, the report, kept in your account when you are signed in (assets/interview-core.js)
// and otherwise in this browser, and the card to share it. The clock never moves you on.
(function () {
  "use strict";
  var IV = window.AndraIv, root = document.getElementById("isim");
  if (!IV || !root) return;
  var D = IV.D, esc = IV.esc, clock = IV.clock;
  var choose = document.getElementById("iv-choose"), stage = document.getElementById("iv-stage"), live = document.getElementById("isim-live");
  var startBox = document.getElementById("iv-startbox");
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  var Q = {}, LEN = {};
  D.qs.forEach(function (q) { Q[q.id] = q; });
  D.lengths.forEach(function (l) { LEN[l.minutes] = l.questions; });
  var RESUME_MS = 12 * 3600 * 1000;
  var FILLER = /^(the|and|for|with|from|that|this|these|those|its|are|was|were|has|have|had|but|not|you|your|what|how|why|when|then|than|can|may|does|all|any|each|which|who|there|their|they|them|into|only|also|our|out|over|per)$/;

  var s0 = IV.store();
  var track = IV.TRACK[s0.track] ? s0.track : D.tracks[0].id;
  var len = LEN[s0.len] ? +s0.len : (D.lengths[1] || D.lengths[0]).minutes;
  var mode = SR ? (s0.mode === "type" ? "type" : "voice") : "type";
  var run = null, tick = null, rec = null;

  function say(t) { live.textContent = ""; setTimeout(function () { live.textContent = t; }, 60); }
  function focus(el) { if (el) el.focus(); }
  function persist() {
    var s = IV.store(); s.track = track; s.len = len; s.mode = mode;
    if (run) { run.at = Date.now(); s.run = run; } else delete s.run;
    IV.keep(s);
  }
  function seen(id) { var s = IV.store(); s.seen = (s.seen || []).filter(function (x) { return x !== id; }).concat([id]).slice(-600); IV.keep(s); }

  // ---- the draw: the division's topics in turn, questions not asked before first; one of each "same" group ----
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function draw(tid, n) {
    var was = {}; (IV.store().seen || []).forEach(function (id) { was[id] = 1; });
    var topics = shuffle(IV.TRACK[tid].topics.slice()), pools = {};
    topics.forEach(function (t) {
      var all = D.qs.filter(function (q) { return q.t === t; });
      pools[t] = shuffle(all.filter(function (q) { return !was[q.id]; })).concat(shuffle(all.filter(function (q) { return was[q.id]; })));
    });
    var out = [], used = {}, active = topics.filter(function (t) { return pools[t].length; }), k = 0;
    while (out.length < n && active.length) {
      var at = k % active.length, pool = pools[active[at]], q = null;
      while (pool.length && !q) { var c = pool.shift(); if (!c.g || !used[c.g]) q = c; }
      if (!q) { active.splice(at, 1); continue; }
      out.push(q.id); if (q.g) used[q.g] = 1; k++;
    }
    return out;
  }

  // ---- choosing ----
  function press(sel, attr, v) { [].forEach.call(choose.querySelectorAll(sel), function (b) { b.setAttribute("aria-pressed", String(b.getAttribute(attr) === String(v))); }); }
  function saved() {
    var r = IV.store().run;
    if (!r || !r.ids || !IV.TRACK[r.track] || Date.now() - (r.at || 0) > RESUME_MS || r.i >= r.ids.length) return null;
    return r.ids.every(function (id) { return Q[id]; }) ? r : null;
  }
  function renderChoose() {
    press("[data-isim-track]", "data-isim-track", track);
    press("[data-isim-len]", "data-isim-len", len);
    press("[data-isim-mode]", "data-isim-mode", mode);
    var n = LEN[len], r = saved();
    startBox.innerHTML = (r ? '<p class="iv-resume">Unfinished: ' + esc(IV.trackName(r.track)) + ", question " + (r.i + 1) + " of " + r.ids.length + '. <button type="button" class="iv-txt" data-act="resume">Resume it</button></p>' : "")
      + '<button type="button" class="btn" data-act="start">Start the interview</button>'
      + '<p class="iv-small">' + n + " questions, " + (D.secs / 60) + " minutes each. "
      + (mode === "voice" ? "Your voice is turned into text by your browser and the audio is not kept. " : "")
      + (IV.signedIn() ? "The report is saved to your account." : 'Signed in, the report is saved to your account; signed out, it stays in this browser. <a href="../account/">Sign in</a>') + "</p>";
  }
  choose.addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b || b.disabled) return;
    if (b.hasAttribute("data-isim-track")) track = b.getAttribute("data-isim-track");
    else if (b.hasAttribute("data-isim-len")) len = +b.getAttribute("data-isim-len");
    else if (b.hasAttribute("data-isim-mode")) mode = b.getAttribute("data-isim-mode");
    else if (b.getAttribute("data-act") === "start") { start(); return; }
    else if (b.getAttribute("data-act") === "resume") { run = saved(); if (run) { track = run.track; len = run.len; mode = run.mode === "voice" && SR ? "voice" : "type"; ask(); } return; }
    persist(); renderChoose();
  });
  function show(which) { choose.hidden = which !== "choose"; stage.hidden = which === "choose"; window.scrollTo(0, root.getBoundingClientRect().top + window.scrollY - 90); }

  function start() {
    var ids = draw(track, LEN[len]); if (!ids.length) return;
    run = { track: track, len: len, mode: mode, ids: ids, i: 0, items: [] };
    ask();
  }

  // ---- a question ----
  var cur = null; // {text, interim, secs, t0, paused, pausedAt, over}
  function stopTick() { clearInterval(tick); tick = null; }
  function stopRec() { if (rec) { rec.onend = null; try { rec.stop(); } catch (e) { /* not started */ } rec = null; } }
  function ask() {
    stopTick(); stopRec();
    var q = Q[run.ids[run.i]], t = IV.topic(q.t);
    seen(q.id); persist();
    cur = { text: "", interim: "", secs: 0, t0: Date.now(), pausedMs: 0, pausedAt: 0, over: false };
    var voice = run.mode === "voice" && SR;
    stage.innerHTML = '<div class="iv-col iv-q">'
      + '<div class="iv-q__top"><span>' + esc(IV.trackName(run.track)) + " · Question " + (run.i + 1) + " of " + run.ids.length + " · " + esc(t.name) + "</span>"
      + '<span><span class="iv-q__up" id="iv-up" hidden>Time is up</span><span class="iv-q__time" role="timer" aria-label="Time left"><span id="iv-clock">' + clock(D.secs) + "</span></span></span></div>"
      + '<div class="iv-q__bar" aria-hidden="true"><i id="iv-bar" style="width:0"></i></div>'
      + '<h2 id="iv-qh" tabindex="-1">' + esc(q.q) + "</h2>" + (q.c ? '<p class="iv-ctx">' + esc(q.c) + "</p>" : "")
      + (voice
        ? '<div class="iv-mic" id="iv-mic"><span class="iv-wave" aria-hidden="true">' + new Array(15).join("<i></i>") + '</span><span id="iv-mic-t">Starting the microphone…</span></div>'
          + '<p class="iv-live" id="iv-live" aria-live="off"></p>'
          + '<div class="iv-acts"><button type="button" class="iv-txt" data-act="type">Type instead</button><span><button type="button" class="btn btn--ghost" data-act="pause">Pause</button><button type="button" class="btn" data-act="done">I’m done</button></span></div>'
        : '<div class="iv-type"><label class="visually-hidden" for="iv-ans">Your answer</label><textarea id="iv-ans" rows="5" placeholder="Type your answer, as you would say it."></textarea></div>'
          + '<p class="iv-note">' + (SR ? 'Or <button type="button" class="iv-txt" data-act="voice">answer aloud</button>.' : "Answer aloud if you prefer; this browser cannot write down speech, so type a few words to keep in the report.") + "</p>"
          + '<div class="iv-acts"><button type="button" class="iv-txt" data-act="end">End the interview</button><span><button type="button" class="btn" data-act="done">I’m done</button></span></div>')
      + (voice ? '<p class="iv-small" style="margin-top:18px"><button type="button" class="iv-txt" data-act="end">End the interview</button></p>' : "")
      + "</div>";
    show("stage");
    focus(document.getElementById("iv-qh"));
    startTick();
    if (voice) listen();
  }
  function elapsed() { var now = cur.pausedAt || Date.now(); return Math.max(0, (now - cur.t0 - cur.pausedMs) / 1000); }
  function startTick() {
    tick = setInterval(function () {
      var e = elapsed(), left = Math.max(0, D.secs - Math.floor(e));
      var c = document.getElementById("iv-clock"), bar = document.getElementById("iv-bar");
      if (!c) return;
      c.textContent = clock(left);
      bar.style.width = Math.min(100, e / D.secs * 100) + "%";
      if (left === 30 && !cur.said30) { cur.said30 = true; say("30 seconds left."); }
      if (left === 0 && !cur.over) { cur.over = true; document.getElementById("iv-up").hidden = false; say("Time is up. Finish your answer, then press I'm done."); }
    }, 250);
  }

  // ---- the microphone: the browser's speech recognition, restarted when it stops on a silence ----
  function setMic(t, on) {
    var m = document.getElementById("iv-mic"), mt = document.getElementById("iv-mic-t");
    if (m) m.classList.toggle("iv-mic--off", !on); if (mt) mt.textContent = t;
  }
  function paint() {
    var l = document.getElementById("iv-live"); if (!l) return;
    l.innerHTML = esc(cur.text) + (cur.interim ? "<span>" + (cur.text ? " " : "") + esc(cur.interim) + "</span>" : "");
  }
  function listen() {
    rec = new SR();
    rec.lang = /^en/i.test(navigator.language || "") ? navigator.language : "en-US";
    rec.continuous = true; rec.interimResults = true;
    var me = cur;
    rec.onstart = function () { me.live = true; setMic("Listening", true); };
    setTimeout(function () { if (cur === me && !me.live && !me.pausedAt && rec) setMic("Waiting for the microphone: allow it in your browser, or type instead.", false); }, 6000);
    rec.onresult = function (e) {
      var interim = "";
      for (var i = e.resultIndex; i < e.results.length; i++) {
        var r = e.results[i], t = r[0].transcript.trim();
        if (r.isFinal) cur.text = (cur.text ? cur.text + " " : "") + t; else interim += (interim ? " " : "") + t;
      }
      cur.interim = interim; paint();
    };
    rec.onerror = function (e) {
      if (e.error === "not-allowed" || e.error === "service-not-allowed" || e.error === "audio-capture") {
        stopRec(); toType("The microphone is not available here: allow it in your browser, or type your answer.");
      } else if (e.error === "network" || e.error === "language-not-supported") {
        stopRec(); toType("Your browser could not reach its speech service: type your answer.");
      }
    };
    rec.onend = function () { if (rec && !cur.pausedAt) { try { rec.start(); } catch (e) { /* already starting */ } } };
    try { rec.start(); } catch (e) { toType("The microphone could not start: type your answer."); }
  }
  function toType(msg) {
    stopRec();
    var keep = (cur.text + " " + cur.interim).trim();
    run.mode = "type"; mode = "type"; persist();
    var box = stage.querySelector(".iv-q");
    var mic = document.getElementById("iv-mic"), l = document.getElementById("iv-live"), acts = box.querySelector(".iv-acts");
    if (mic) mic.remove(); if (l) l.remove();
    acts.outerHTML = '<div class="iv-type"><label class="visually-hidden" for="iv-ans">Your answer</label><textarea id="iv-ans" rows="5" placeholder="Type your answer, as you would say it."></textarea></div>'
      + '<p class="iv-note">' + esc(msg || "") + "</p>"
      + '<div class="iv-acts"><span><button type="button" class="btn" data-act="done">I’m done</button></span></div>';
    var ta = document.getElementById("iv-ans"); ta.value = keep; ta.focus();
  }
  function pause(b) {
    if (cur.pausedAt) { cur.pausedMs += Date.now() - cur.pausedAt; cur.pausedAt = 0; b.textContent = "Pause"; listen(); }
    else { cur.pausedAt = Date.now(); stopRec(); setMic("Paused", false); b.textContent = "Resume"; if (cur.interim) { cur.text = (cur.text + " " + cur.interim).trim(); cur.interim = ""; paint(); } }
  }

  // ---- key points heard: each point's own words (or a close form of them) in the answer ----
  function words(s) { return String(s).toLowerCase().replace(/[’']/g, "").replace(/,(?=\d{3})/g, "").match(/[a-z]+|\d+(?:\.\d+)?/g) || []; }
  function said(point, answer) {
    var have = {}, stems = {};
    words(answer).forEach(function (w) { have[w] = 1; stems[w.slice(0, 5)] = 1; });
    var need = words(point).filter(function (w) { return /\d/.test(w) || (w.length > 2 && !FILLER.test(w)); });
    if (!need.length) return false;
    var hit = need.filter(function (w) { return /\d/.test(w) ? have[w] : (have[w] || (w.length > 4 && stems[w.slice(0, 5)])); }).length;
    return hit / need.length >= 0.7;
  }

  // ---- the check: your answer, the key points, the model answer, your rating ----
  function done() {
    var ta = document.getElementById("iv-ans");
    var text = ta ? ta.value.trim() : (cur.text + " " + cur.interim).trim();
    cur.secs = Math.round(elapsed());
    stopTick(); stopRec();
    var q = Q[run.ids[run.i]];
    var item = { id: q.id, t: q.t, q: q.q + (q.c ? " " + q.c : ""), r: "", s: cur.secs, w: text ? text.split(/\s+/).length : 0, x: text.slice(0, 4000),
      k: (q.k || []).map(function (p) { return [p, text && said(p, text) ? 1 : 0]; }) };
    cur.item = item;
    var a = (q.a || []).map(function (b) {
      return b[0] === "ol" ? "<ol>" + b[1].map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ol>" : "<p>" + esc(b[1]) + "</p>";
    }).join("");
    if (q.f) a += "<p><b>Likely follow-up:</b> " + esc(q.f) + "</p>";
    if (q.s && q.s.length) a += '<p class="iv-src">From the close notes of ' + q.s.map(function (s) { return s[1] ? '<a href="' + esc(s[1]) + '">' + esc(s[0]) + "</a>" : esc(s[0]); }).join(", ") + ".</p>";
    var kp = item.k.length
      ? '<p class="iv-lab">Key points in your answer</p><ul class="iv-kp">' + item.k.map(function (k) {
        return '<li class="' + (k[1] ? "" : "no") + '">' + esc(k[0]) + "<span>" + (k[1] ? "Said" : "Not said") + "</span></li>";
      }).join("") + '</ul><p class="iv-small" style="margin-top:10px">' + (text ? "Found by the words you used, not marked by a person: check them against the model answer." : "Nothing was written down, so none could be found: check yourself against the model answer.") + '</p><div class="iv-gap--s"></div>'
      : "";
    var last = run.i === run.ids.length - 1;
    stage.innerHTML = '<div class="iv-col">'
      + '<div class="iv-q__top"><span>' + esc(IV.trackName(run.track)) + " · Question " + (run.i + 1) + " of " + run.ids.length + " · " + esc(IV.topic(q.t).name) + "</span></div>"
      + '<h2 id="iv-ch" tabindex="-1" style="font-size:clamp(1.375rem,2.4vw,1.75rem);font-weight:400;letter-spacing:-.025em;margin:18px 0 0">' + esc(q.q) + "</h2>"
      + '<div class="iv-gap--s"></div><p class="iv-lab">Your answer</p>'
      + '<div class="iv-you"><div class="iv-meta"><span>' + clock(cur.secs) + "</span><span>" + item.w + " word" + (item.w === 1 ? "" : "s") + '</span><button type="button" class="iv-txt" data-act="again">Answer again</button></div>'
      + "<p>" + (text ? esc(text) : '<span class="iv-small">Nothing written down.</span>') + "</p></div>"
      + '<div class="iv-gap--s"></div>' + kp
      + '<p class="iv-lab">Model answer</p><div class="iv-model">' + a + "</div>"
      + '<div class="iv-acts"><div class="iv-rate" role="group" aria-labelledby="iv-rl"><span class="iv-small" id="iv-rl">How did you do?</span>'
      + ["n", "p", "m"].map(function (r) { return '<button type="button" class="btn btn--ghost" data-rate="' + r + '" aria-pressed="false">' + IV.RATE[r] + "</button>"; }).join("")
      + '</div><span><button type="button" class="btn" data-act="next" disabled>' + (last ? "See your report" : "Next question") + "</button></span></div>"
      + '<p class="iv-small" style="margin-top:22px"><button type="button" class="iv-txt" data-act="end">End the interview</button></p></div>';
    focus(document.getElementById("iv-ch"));
  }
  function rate(r) {
    cur.item.r = r;
    [].forEach.call(stage.querySelectorAll("[data-rate]"), function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-rate") === r)); });
    var n = stage.querySelector('[data-act="next"]'); n.disabled = false; focus(n);
  }
  function next() {
    run.items.push(cur.item); run.i++;
    if (run.i >= run.ids.length) { finish(); return; }
    persist(); ask();
  }
  function end() {
    stopTick(); stopRec();
    if (cur && cur.item && cur.item.r && run.items.indexOf(cur.item) < 0) { run.items.push(cur.item); }
    if (run.items.length) { finish(); return; }
    run = null; persist(); renderChoose(); show("choose"); focus(choose.querySelector('[data-act="start"]'));
  }

  // ---- the report ----
  function finish() {
    var rep = { v: 1, d: new Date().toISOString(), track: run.track, len: run.len, mode: run.mode, secs: D.secs, planned: run.ids.length, items: run.items };
    var s = IV.store(); s.best = s.best || {};
    run = null; persist();
    stage.innerHTML = '<div class="iv-col"><p class="iv-saved">Writing your report…</p></div>';
    IV.add(rep).then(function (res) {
      return IV.list().then(function (all) { return { res: res, rows: all.rows }; });
    }).then(function (o) {
      var rows = o.rows, me = rows.filter(function (x) { return x.report.d === rep.d; })[0] || IV.row(rep, "now", o.res.where === "browser");
      var same = rows.filter(function (x) { return x.track === rep.track; });
      var i = same.indexOf(me), prev = i > 0 ? same[i - 1] : null;
      var best = same.reduce(function (a, b) { return !a || b.pct > a.pct ? b : a; }, null);
      var where = o.res.where === "account"
        ? 'Saved to your account. <a class="iv-link" href="../account/interviews/">Your interviews</a>'
        : IV.signedIn() ? "Could not reach your account: saved in this browser for now. " + '<a class="iv-link" href="../account/interviews/">Your interviews</a>'
          : 'Saved in this browser. <a href="../account/">Sign in</a> to keep your reports in your account. <a class="iv-link" href="../account/interviews/">Your interviews</a>';
      stage.innerHTML = IV.renderReport(me, prev, best, { foot: '<div class="iv-gap--s"></div><p class="iv-saved">' + where + "</p>"
        + '<div class="iv-share-row"><button type="button" class="btn" data-act="share">Share your result</button><button type="button" class="btn btn--ghost" data-act="again-all">Another interview</button></div>' });
      stage.querySelector('[data-act="share"]').onclick = function () { IV.share(me, rows, "this"); };
      focus(stage.querySelector(".iv-score__h"));
      say("Your report: " + IV.num(me.pts) + " of " + me.asked + ".");
    });
  }

  stage.addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b || b.disabled) return;
    var act = b.getAttribute("data-act"), r = b.getAttribute("data-rate");
    if (r) rate(r);
    else if (act === "done") done();
    else if (act === "pause") pause(b);
    else if (act === "type") toType("");
    else if (act === "voice") { run.mode = "voice"; mode = "voice"; persist(); ask(); }
    else if (act === "again") ask();
    else if (act === "next") next();
    else if (act === "end") end();
    else if (act === "again-all") { renderChoose(); show("choose"); focus(choose.querySelector('[data-act="start"]')); }
  });

  if (!SR) {
    var vb = choose.querySelector('[data-isim-mode="voice"]');
    if (vb) { vb.disabled = true; vb.title = "This browser cannot write down speech: use Chrome, Edge or Safari, or type."; }
  }
  document.documentElement.classList.add("iv--js");
  root.hidden = false;
  renderChoose();
})();
