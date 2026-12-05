/* The division test (division-test/; DESIGN.md, Division test). Twelve questions from the page's data block
   (data/division_quiz.json); each division's points over the most it could score, the highest share wins.
   Readers must be signed in: the session is the one account/ keeps (localStorage, andra-session), and the
   result is kept in the account's own user data (Supabase Auth, key division_test). */
(function () {
  var root = document.querySelector("main.dv"), data = document.getElementById("dv-data");
  if (!root || !data) return;
  var D = JSON.parse(data.textContent), API = root.getAttribute("data-api"), KEY = root.getAttribute("data-key"), STORE = "andra-session";
  var $ = function (id) { return document.getElementById(id); };
  var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  var div = {}, max = {};
  D.divisions.forEach(function (d) {
    div[d.id] = d;
    max[d.id] = D.questions.reduce(function (s, q) { return s + Math.max.apply(null, q.options.map(function (o) { return o.w[d.id] || 0; })); }, 0);
  });
  root.classList.add("dv--js");

  // The session, renewed when it has under a minute to run; null when signed out.
  function load() { try { return JSON.parse(localStorage.getItem(STORE)); } catch (e) { return null; } }
  function save(s) {
    try { if (s) localStorage.setItem(STORE, JSON.stringify(s)); else localStorage.removeItem(STORE); } catch (e) { /* private mode */ }
    document.documentElement.classList.toggle("signed", !!s);
  }
  function token() {
    var s = load();
    if (!s || !s.access_token) return Promise.resolve(null);
    if (s.expires_at - 60 > Date.now() / 1000) return Promise.resolve(s.access_token);
    return fetch(API + "/auth/v1/token?grant_type=refresh_token", { method: "POST", headers: { apikey: KEY, "Content-Type": "application/json" }, body: JSON.stringify({ refresh_token: s.refresh_token }) })
      .then(function (r) {
        if (!r.ok) { if (r.status < 500) save(null); return null; }
        return r.json().then(function (j) {
          save({ access_token: j.access_token, refresh_token: j.refresh_token, expires_at: Math.floor(Date.now() / 1000) + (j.expires_in || 3600), email: (j.user && j.user.email) || s.email || "" });
          return j.access_token;
        });
      }, function () { return null; });
  }
  function user(method, body) {
    return token().then(function (t) {
      if (!t) return { signin: true };
      return fetch(API + "/auth/v1/user", { method: method || "GET", headers: { apikey: KEY, Authorization: "Bearer " + t, "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined })
        .then(function (r) { return r.ok ? r.json().then(function (j) { return { user: j }; }) : (r.status === 401 ? (save(null), { signin: true }) : { error: true }); }, function () { return { error: true }; });
    });
  }

  var ans = [], qi = 0, busy = false;
  function show(id) {
    ["dv-start", "dv-q", "dv-res"].forEach(function (s) { $(s).hidden = s !== id; });
    window.scrollTo(0, 0);
  }
  function signedIn(on) { root.classList.toggle("dv--in", on); root.classList.toggle("dv--out", !on); }

  // Questions ----------------------------------------------------------------
  function ask(focusTitle) {
    var q = D.questions[qi], marks = root.querySelector(".dv-marks"), opts = root.querySelector(".dv-opts");
    marks.innerHTML = D.questions.map(function (_, i) { return '<i class="' + (i < qi ? "on" : i === qi ? "now" : "") + '"></i>'; }).join("");
    $("dv-qn").textContent = "Question " + (qi + 1) + " of " + D.questions.length;
    $("dv-qh").textContent = q.q;
    opts.innerHTML = "";
    q.options.forEach(function (o, i) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "dv-opt"; b.setAttribute("aria-pressed", ans[qi] === i ? "true" : "false");
      b.innerHTML = '<span class="dv-opt__n"></span><span class="dv-opt__t"></span><span class="dv-opt__dot" aria-hidden="true"></span>';
      b.firstChild.textContent = i + 1; b.children[1].textContent = o.t;
      b.addEventListener("click", function () { pick(i); });
      opts.appendChild(b);
    });
    if (!reduce) { opts.classList.remove("dv-in-anim"); void opts.offsetWidth; opts.classList.add("dv-in-anim"); }
    root.querySelector(".dv-keys").textContent = "Keys 1 to " + q.options.length + " choose an answer";
    root.querySelector(".dv-back").style.visibility = qi ? "visible" : "hidden";
    (focusTitle ? $("dv-qh") : opts.firstChild).focus({ preventScroll: true });
    busy = false;
  }
  function pick(i) {
    if (busy) return;
    busy = true; ans[qi] = i;
    [].forEach.call(root.querySelectorAll(".dv-opt"), function (b, k) { b.setAttribute("aria-pressed", k === i ? "true" : "false"); });
    setTimeout(function () { if (qi < D.questions.length - 1) { qi++; ask(false); } else finish(); }, reduce ? 0 : 240);
  }
  function start() { ans = []; qi = 0; show("dv-q"); ask(true); }

  // Result -------------------------------------------------------------------
  function score(answers) {
    var pts = {};
    D.divisions.forEach(function (d) { pts[d.id] = 0; });
    answers.forEach(function (a, i) { var w = D.questions[i].options[a].w; for (var k in w) pts[k] += w[k]; });
    return D.divisions.map(function (d) { return { id: d.id, s: Math.round(100 * pts[d.id] / max[d.id]) }; })
      .sort(function (a, b) { return b.s - a.s; });
  }
  function valid(r) {
    return r && r.answers && r.answers.length === D.questions.length &&
      r.answers.every(function (a, i) { return typeof a === "number" && D.questions[i].options[a]; });
  }
  function day(iso) {
    var d = new Date(iso + "T12:00:00");
    return isNaN(d) ? iso : d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  }
  function link(text, sub, href) {
    var li = document.createElement("li"), a = document.createElement("a");
    a.href = "../" + href;
    a.innerHTML = '<span><span class="dv-next__t"></span><small></small></span><span class="dv-next__arr" aria-hidden="true">→</span>';
    a.querySelector(".dv-next__t").textContent = text; a.querySelector("small").textContent = sub;
    li.appendChild(a); return li;
  }
  function render(answers, savedLine, quiet) {
    var share = score(answers), top = div[share[0].id], sec = div[share[1].id];
    $("dv-rname").textContent = top.name;
    $("dv-rline").textContent = top.line;
    $("dv-rmatch").textContent = share[0].s + "% match · close second: " + sec.name + ", " + share[1].s + "%";
    var rank = $("dv-rank"); rank.innerHTML = "";
    share.forEach(function (x) {
      var li = document.createElement("li");
      li.innerHTML = '<span class="dv-rank__n"></span><span class="dv-rank__bar" aria-hidden="true"><i></i></span><span class="dv-rank__p"></span>';
      li.firstChild.textContent = div[x.id].name; li.lastChild.textContent = x.s + "%";
      li.querySelector("i").setAttribute("data-s", x.s / 100);
      rank.appendChild(li);
    });
    var why = $("dv-why"); why.innerHTML = "";
    answers.map(function (a, i) { return { i: i, w: D.questions[i].options[a].w[top.id] || 0 }; })
      .filter(function (x) { return x.w; }).sort(function (a, b) { return b.w - a.w || a.i - b.i; }).slice(0, 3)
      .forEach(function (x) {
        var li = document.createElement("li"), q = D.questions[x.i];
        li.innerHTML = '<span class="dv-why__q"></span><b></b>';
        li.firstChild.textContent = q.q; li.lastChild.textContent = q.options[answers[x.i]].t;
        why.appendChild(li);
      });
    var next = $("dv-next"); next.innerHTML = "";
    var tech = top.technicals.map(function (t) { return D.topics[t]; });
    next.appendChild(link(top.name + " in the guide", "What the job is, a typical day, who it suits and where it leads", top.guide));
    next.appendChild(link("Technical preparation", tech.join(", "), "break-into-wall-street/technicals/" + top.technicals[0] + "/"));
    next.appendChild(link("A mock interview on the " + div[top.sim].short + " track", "Timed, answered aloud, scored by topic", "interview-simulator/"));
    next.appendChild(link("When firms open " + top.calendar + " applications", "The Recruiting calendar, its programmes by date", "recruiting-calendar/"));
    next.appendChild(link("Then " + sec.name.charAt(0).toLowerCase() + sec.name.slice(1), "Your close second, in the guide", sec.guide));
    $("dv-saved").textContent = savedLine;
    show("dv-res");
    var bars = rank.querySelectorAll("i");
    var grow = function () { [].forEach.call(bars, function (i, k) { setTimeout(function () { i.style.transform = "scaleX(" + i.getAttribute("data-s") + ")"; }, reduce ? 0 : 80 * k); }); };
    if (reduce) grow(); else requestAnimationFrame(function () { requestAnimationFrame(grow); });
    if (!quiet) $("dv-rname").focus({ preventScroll: true });
    return share;
  }
  function finish() {
    var share = render(ans, "Saving to your account…");
    var today = new Date(), iso = today.getFullYear() + "-" + String(today.getMonth() + 1).padStart(2, "0") + "-" + String(today.getDate()).padStart(2, "0");
    var top = div[share[0].id];
    var result = { v: 1, date: iso, top: top.id, name: top.name, pct: share[0].s,
      second: { id: share[1].id, name: div[share[1].id].name, pct: share[1].s },
      shares: share.reduce(function (o, x) { o[x.id] = x.s; return o; }, {}), answers: ans.slice() };
    var keep = function () {
      user("PUT", { data: { division_test: result } }).then(function (a) {
        if (a.user) $("dv-saved").textContent = "Saved to your account on " + day(iso) + ". A guide, not a verdict: try the work before you choose.";
        else if (a.signin) $("dv-saved").innerHTML = 'You were signed out, so this result was not saved. <a href="../account/">Sign in</a> and take the test again to keep it.';
        else {
          $("dv-saved").innerHTML = 'This result could not be saved. <button type="button" class="dv-text dv-retry">Try again</button>';
          root.querySelector(".dv-retry").addEventListener("click", function () { $("dv-saved").textContent = "Saving to your account…"; keep(); });
        }
      });
    };
    keep();
  }

  // Start --------------------------------------------------------------------
  root.querySelector(".dv-go").addEventListener("click", start);
  root.querySelector(".dv-again").addEventListener("click", start);
  root.querySelector(".dv-back").addEventListener("click", function () { if (qi) { qi--; ask(false); } });
  document.addEventListener("keydown", function (e) {
    if ($("dv-q").hidden || e.altKey || e.ctrlKey || e.metaKey) return;
    var n = +e.key;
    if (n >= 1 && n <= D.questions[qi].options.length) { e.preventDefault(); pick(n - 1); }
  });

  signedIn(!!load());
  if (load()) root.classList.add("dv--wait");
  user().then(function (a) {
    root.classList.remove("dv--wait");
    signedIn(!!a.user || (!!a.error && !!load()));
    var r = a.user && a.user.user_metadata && a.user.user_metadata.division_test;
    if (valid(r)) render(r.answers, "Saved to your account on " + day(r.date) + ". A guide, not a verdict: try the work before you choose.", true);
  });
})();
