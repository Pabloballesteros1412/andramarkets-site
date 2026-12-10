/* Mock: the calendar by day. Picks the day and the filter. */
(function(){var days=[].slice.call(document.querySelectorAll(".cw__day")),panels=[].slice.call(document.querySelectorAll(".cw__panel")),fs=[].slice.call(document.querySelectorAll(".cw__f"));
days.forEach(function(b){b.addEventListener("click",function(){days.forEach(function(x){x.setAttribute("aria-pressed",x===b)});panels.forEach(function(p){p.hidden=p.getAttribute("data-day")!==b.getAttribute("data-day")})})});
fs.forEach(function(b){var f=b.getAttribute("data-f");if(!f)return;b.addEventListener("click",function(){fs.forEach(function(x){if(x.getAttribute("data-f"))x.setAttribute("aria-pressed",x===b)});
[].forEach.call(document.querySelectorAll(".cw__row"),function(r){r.hidden=!(f==="all"||(f==="high"&&r.getAttribute("data-imp")==="High")||r.getAttribute("data-kind")===f)})})})})();
