/* The panels of the three map screens (Ships, Corporate jets, From orbit) fold to their title and open again.
   The left panel is remembered on this browser, screen by screen; the card keeps its state while the page is open. */
(() => {
  const left = document.querySelector(".left"), card = document.getElementById("card");
  if (!left || !card) return;
  const KEY = "andra-fold-" + location.pathname.split("/").filter(Boolean).pop();
  // put in the reader's language here: the translator can miss a label written while it is at work on the same card
  const say = s => window.AndraI18n ? window.AndraI18n.t(s) : s;
  const button = panel => {
    const b = document.createElement("button"); b.type = "button"; b.className = "fold";
    b.innerHTML = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 7.5 6 4l3.5 3.5"/></svg>';
    b.onclick = e => { e.stopPropagation(); set(panel, !panel.classList.contains("is-folded"), true); };
    return b;
  };
  const set = (panel, folded, keep) => {
    panel.classList.toggle("is-folded", folded);
    const b = panel.querySelector(".fold");
    if (b) { b.setAttribute("aria-expanded", String(!folded)); b.setAttribute("aria-label", say(folded ? "Show panel" : "Hide panel")); }
    if (keep && panel === left) try { folded ? localStorage.setItem(KEY, "1") : localStorage.removeItem(KEY); } catch (e) { /* private window */ }
  };
  let saved = false; try { saved = localStorage.getItem(KEY) === "1"; } catch (e) { /* private window */ }
  left.querySelector(".tabs").after(button(left)); set(left, saved);
  // folded, the whole title opens the panel; the tab under the pointer is the one already chosen
  left.querySelector(".tabs").addEventListener("click", () => { if (left.classList.contains("is-folded")) set(left, false, true); });
  // the screens write the card anew for each thing chosen
  const dress = () => { const x = card.querySelector(".x"); if (x && !card.querySelector(".fold")) { x.after(button(card)); set(card, card.classList.contains("is-folded")); } };
  new MutationObserver(dress).observe(card, {childList: true}); dress();
  card.addEventListener("click", e => { if (card.classList.contains("is-folded") && e.target.closest(".hd")) set(card, false); });
})();
