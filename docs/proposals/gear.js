// Mock of the gear (Settings, with no word; owner, 24 Dec 2026): Your account, Contact, Language and Split screen in one menu.
// Used by split-screen-gear.html and split-screen.html. window.gearMenu(document, panes now, what to do with a choice of panes).
window.gearMenu = function (d, now, pick) {
  var I = ['<path d="M.5.5h19v13H.5z"/>', '<path d="M.5.5h19v13H.5zM10 .5v13"/>', '<path d="M.5.5h19v13H.5zM10 .5v13M10 7h9.5"/>', '<path d="M.5.5h19v13H.5zM10 .5v13M.5 7h19"/>'];
  var s = d.createElement("style"), g = d.createElement("div"), root = new URL("../../", location.href).href;
  s.textContent = `.gear{position:relative;flex:none;margin:0 -12px 0 0;font:400 .9375rem/1.4 Inter,"Helvetica Neue",Arial,sans-serif;letter-spacing:0}
.gear button{font:inherit;color:#a3a8aa;background:none;border:0;padding:0;cursor:pointer}.gear .gear-b{width:44px;height:44px;display:grid;place-items:center}
.gear button:hover,.gear a:hover,.gear .gear-b[aria-expanded="true"],.gear [aria-pressed="true"],.gear [aria-current]{color:#f2f3f3}.gear-i{width:20px;height:20px;fill:currentColor}
.gear-m{position:absolute;z-index:40;right:-12px;top:calc(100% + 10px);box-sizing:border-box;isolation:isolate;overflow:hidden;width:352px;padding:16px 28px 22px;border-radius:28px;border:1px solid rgba(255,255,255,.26);
background:linear-gradient(135deg,rgba(255,255,255,.17),rgba(255,255,255,.06) 46%,rgba(255,255,255,.10));-webkit-backdrop-filter:blur(30px) saturate(1.6) brightness(1.4);backdrop-filter:blur(30px) saturate(1.6) brightness(1.4);box-shadow:0 30px 80px rgba(0,0,0,.55),inset 0 1px 0 rgba(255,255,255,.38);
opacity:0;visibility:hidden;transition:opacity .2s ease,visibility 0s .2s}
.gear-m::after{content:"";position:absolute;inset:0;z-index:-1;border-radius:inherit;pointer-events:none;background:radial-gradient(120% 90% at 0% 0%,rgba(255,255,255,.16),rgba(255,255,255,0) 55%)}
@supports not ((backdrop-filter:blur(1px)) or (-webkit-backdrop-filter:blur(1px))){.gear-m{background:rgba(24,26,28,.94)}}
.gear.is-open .gear-m{opacity:1;visibility:visible;transition-delay:0s}
.gear a{display:flex;align-items:center;min-height:44px;color:#a3a8aa;text-decoration:none}.gear-m p{margin:0 0 6px;padding-top:18px;font-size:.8125rem;color:#8a9093}
.gear-m p,.gear-m .gear-l{margin-top:0}.gear-h{border-top:1px solid rgba(242,243,243,.14);margin-top:12px}
.gear-l{display:grid;grid-template-columns:1fr 1fr;column-gap:24px}.gear-l a{min-height:40px}.gear-l [aria-current]{text-decoration:underline 1px;text-underline-offset:.5em}
.gear-n{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}.gear .gear-n button{display:grid;gap:8px;justify-items:start;padding:8px 0;font-size:.8125rem}
.gear-n button[aria-pressed="true"] span{text-decoration:underline 1px;text-underline-offset:.5em}.gear-n svg{width:30px;height:21px;fill:none;stroke:currentColor}
.gear .gear-m a,.gear .gear-m button{color:rgba(242,243,243,.88)}.gear .gear-m p{color:rgba(242,243,243,.7)}.gear .gear-m a:hover,.gear .gear-m button:hover,.gear .gear-m [aria-current],.gear .gear-m [aria-pressed="true"]{color:#fff}.gear .gear-h{border-color:rgba(242,243,243,.2)}.gear :focus-visible{outline:1px solid #f2f3f3;outline-offset:4px}@media(max-width:899px){.gear-s{display:none}}@media(max-width:860px){.bar .gear,.site-header .gear{display:none}}@media(prefers-reduced-motion:reduce){.gear-m{transition:none!important}}`;
  g.className = "gear";
  g.innerHTML = '<button type="button" class="gear-b" aria-label="Settings" aria-expanded="false" aria-controls="gear-m"><svg class="gear-i" viewBox="0 0 256 256" aria-hidden="true"><path d="M128,80a48,48,0,1,0,48,48A48.05,48.05,0,0,0,128,80Zm0,80a32,32,0,1,1,32-32A32,32,0,0,1,128,160Zm109.94-52.79a8,8,0,0,0-3.89-5.4l-29.83-17-.12-33.62a8,8,0,0,0-2.83-6.08,111.91,111.91,0,0,0-36.72-20.67,8,8,0,0,0-6.46.59L128,41.85,97.88,25a8,8,0,0,0-6.47-.6A112.1,112.1,0,0,0,54.73,45.15a8,8,0,0,0-2.83,6.07l-.15,33.65-29.83,17a8,8,0,0,0-3.89,5.4,106.47,106.47,0,0,0,0,41.56,8,8,0,0,0,3.89,5.4l29.83,17,.12,33.62a8,8,0,0,0,2.83,6.08,111.91,111.91,0,0,0,36.72,20.67,8,8,0,0,0,6.46-.59L128,214.15,158.12,231a7.91,7.91,0,0,0,3.9,1,8.09,8.09,0,0,0,2.57-.42,112.1,112.1,0,0,0,36.68-20.73,8,8,0,0,0,2.83-6.07l.15-33.65,29.83-17a8,8,0,0,0,3.89-5.4A106.47,106.47,0,0,0,237.94,107.21Zm-15,34.91-28.57,16.25a8,8,0,0,0-3,3c-.58,1-1.19,2.06-1.81,3.06a7.94,7.94,0,0,0-1.22,4.21l-.15,32.25a95.89,95.89,0,0,1-25.37,14.3L134,199.13a8,8,0,0,0-3.91-1h-.19c-1.21,0-2.43,0-3.64,0a8.08,8.08,0,0,0-4.1,1l-28.84,16.1A96,96,0,0,1,67.88,201l-.11-32.2a8,8,0,0,0-1.22-4.22c-.62-1-1.23-2-1.8-3.06a8.09,8.09,0,0,0-3-3.06l-28.6-16.29a90.49,90.49,0,0,1,0-28.26L61.67,97.63a8,8,0,0,0,3-3c.58-1,1.19-2.06,1.81-3.06a7.94,7.94,0,0,0,1.22-4.21l.15-32.25a95.89,95.89,0,0,1,25.37-14.3L122,56.87a8,8,0,0,0,4.1,1c1.21,0,2.43,0,3.64,0a8.08,8.08,0,0,0,4.1-1l28.84-16.1A96,96,0,0,1,188.12,55l.11,32.2a8,8,0,0,0,1.22,4.22c.62,1,1.23,2,1.8,3.06a8.09,8.09,0,0,0,3,3.06l28.6,16.29A90.49,90.49,0,0,1,222.9,142.12Z"/></svg></button><div class="gear-m" id="gear-m"><a href="' + root + 'account/">Your account</a><a href="' + root + 'contact/">Contact</a>'
    + '<div class="gear-h"><p>Language</p><div class="gear-l" translate="no">' + [["", "English"], ["es/", "Español"], ["pt/", "Português"], ["fr/", "Français"], ["de/", "Deutsch"]].map(function (l) { return '<a href="' + root + l[0] + '"' + (l[0] ? "" : ' aria-current="true"') + ">" + l[1] + "</a>"; }).join("") + "</div></div>"
    + '<div class="gear-h gear-s"><p>Split screen</p><div class="gear-n" role="group" aria-label="Split screen">' + ["Off", "Two", "Three", "Four"].map(function (w, i) { return '<button type="button" data-n="' + (i + 1) + '" aria-pressed="' + (i + 1 === now) + '"><svg viewBox="0 0 20 14" aria-hidden="true">' + I[i] + "</svg><span>" + w + "</span></button>"; }).join("") + "</div></div></div>";
  d.head.appendChild(s);
  var b = g.firstChild;
  function set(o) { g.classList.toggle("is-open", o); b.setAttribute("aria-expanded", o); }
  b.onclick = function () { set(!g.classList.contains("is-open")); };
  d.addEventListener("click", function (e) { if (!g.contains(e.target)) set(false); });
  d.defaultView.addEventListener("blur", function () { set(false); });
  g.onkeydown = function (e) { if (e.key === "Escape") { set(false); b.focus(); } };
  g.querySelector(".gear-n").onclick = function (e) { var x = e.target.closest("button"); if (x) { set(false); pick(+x.dataset.n); } };
  return g;
};
