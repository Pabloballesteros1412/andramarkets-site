/* The survey on the terminal's features (terminal-features/): moves between its four parts, sends the answers to the
   database's terminal_survey_send (docs/terminal-survey.sql) and shows them back. No account, and a signed-in reader's
   session is not sent. The browser keeps the answers once sent (andra-survey), under a random number, so that
   changing them replaces them instead of counting twice. */
(function () {
  var root = document.querySelector(".ts"); if (!root) return;
  var KEY = "andra-survey", form = document.getElementById("ts-form"), done = document.getElementById("ts-done"),
      status = document.getElementById("ts-status"), next = document.getElementById("ts-next"), back = root.querySelector('[data-act="back"]'),
      panels = [].slice.call(root.querySelectorAll("[data-panel]")), tabs = [].slice.call(root.querySelectorAll("[data-part]")),
      step = 0, busy = false, saved = null;
  try { saved = JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* private mode */ }
  var id = (saved && saved.id) || uuid();

  function uuid() {
    var b = crypto.getRandomValues(new Uint8Array(16)); b[6] = b[6] & 15 | 64; b[8] = b[8] & 63 | 128;
    var h = [].map.call(b, function (x) { return (x + 256).toString(16).slice(1); }).join("");
    return h.replace(/^(.{8})(.{4})(.{4})(.{4})/, "$1-$2-$3-$4-");
  }
  function checked(el) { return [].slice.call(el.querySelectorAll("input:checked")); }
  function written(el) { return [].slice.call(el.querySelectorAll("[data-own]")).filter(function (t) { return t.value.trim(); }); }
  function count(el) { return checked(el).length + written(el).length; }
  function tally() { panels.forEach(function (p, i) { var n = count(p); tabs[i].querySelector("small").textContent = n ? n + " picked" : ""; }); }
  function show(n, move) {
    step = n;
    panels.forEach(function (p, i) { p.hidden = i !== n; });
    tabs.forEach(function (t, i) { if (i === n) t.setAttribute("aria-current", "step"); else t.removeAttribute("aria-current"); });
    back.hidden = !n; next.textContent = n === panels.length - 1 ? "Send my answers" : "Next";
    status.textContent = "Part " + (n + 1) + " of " + panels.length;
    if (move) { tabs[n].focus({ preventScroll: true }); window.scrollTo(0, tabs[n].getBoundingClientRect().top + window.scrollY - 88); }
  }
  function answers() {
    var own = {}; written(form).forEach(function (t) { own[t.getAttribute("data-own")] = t.value.trim(); });
    return { id: id, picks: checked(form).map(function (i) { return i.value; }), own: own };
  }
  function thanks(move) {
    var ul = document.getElementById("ts-sum"); ul.textContent = "";
    [].forEach.call(form.querySelectorAll("[data-q]"), function (q) {
      if (!count(q)) return;
      var li = document.createElement("li"), b = document.createElement("b"), s = document.createElement("span");
      b.textContent = q.querySelector("h2").textContent;
      s.textContent = checked(q).map(function (i) { return i.parentNode.textContent; }).concat(written(q).map(function (t) { return t.value.trim(); })).join(", ");
      li.appendChild(b); li.appendChild(s); ul.appendChild(li);
    });
    form.hidden = true; done.hidden = false;
    if (move) { window.scrollTo(0, 0); document.getElementById("ts-thanks").focus({ preventScroll: true }); }
  }
  function send() {
    var a = answers();
    if (!a.picks.length && !Object.keys(a.own).length) { status.textContent = "Pick or write at least one feature before sending."; return; }
    busy = true; next.disabled = true; status.textContent = "Sending…";
    fetch(root.getAttribute("data-api") + "/rest/v1/rpc/terminal_survey_send", {
      method: "POST", headers: { apikey: root.getAttribute("data-key"), "Content-Type": "application/json" }, body: JSON.stringify(a)
    }).then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; }).then(function (j) {
      busy = false; next.disabled = false;
      if (!j || !j.ok) {
        status.textContent = j && j.error === "slow" ? "Many people are answering right now. Your answers are still here: try again in a minute."
          : "Your answers could not be sent. They are still here: try again in a moment.";
        return;
      }
      try { localStorage.setItem(KEY, JSON.stringify(a)); } catch (e) { /* private mode */ }
      thanks(true);
    });
  }

  form.addEventListener("submit", function (e) { e.preventDefault(); if (busy) return; if (step < panels.length - 1) show(step + 1, true); else send(); });
  form.addEventListener("input", tally);
  root.addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b || busy) return;
    if (b.hasAttribute("data-part")) show(+b.getAttribute("data-part"), true);
    else if (b.getAttribute("data-act") === "back") show(step - 1, true);
    else if (b.getAttribute("data-act") === "edit") { done.hidden = true; form.hidden = false; show(0, true); }
  });

  form.reset();
  if (saved && Array.isArray(saved.picks)) {
    [].forEach.call(form.querySelectorAll("input"), function (i) { i.checked = saved.picks.indexOf(i.value) >= 0; });
    [].forEach.call(form.querySelectorAll("[data-own]"), function (t) { t.value = (saved.own || {})[t.getAttribute("data-own")] || ""; });
  }
  tally(); show(0);
  if (saved && count(form)) thanks();
})();
