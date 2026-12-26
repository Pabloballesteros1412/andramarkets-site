// What an alert says, and who gets it. No network here, so node can test it (test/mail.test.js).
const W = {
  en: { quake: (m, k) => `Magnitude ${m} earthquake, ${k} km away`, storm: (n, k) => `${n}, ${k} km away`, volc: (n, k) => `${n}: volcanic activity, ${k} km away`,
    fall: (a, b, p, d) => `${a} ships a day in the week to ${d}, against ${b} the week before (${p})`, subject: (n, x) => x ? `${n} and ${x} more: Market Map` : `${n}: Market Map`,
    open: "Open the map", why: "You follow these places on the Market Map of Andra Markets.", stop: "Stop these emails" },
  es: { quake: (m, k) => `Terremoto de magnitud ${m}, a ${k} km`, storm: (n, k) => `${n}, a ${k} km`, volc: (n, k) => `${n}: actividad volcánica, a ${k} km`,
    fall: (a, b, p, d) => `${a} barcos al día en la semana hasta el ${d}, frente a ${b} la semana anterior (${p})`, subject: (n, x) => x ? `${n} y ${x} más: Mapa de mercados` : `${n}: Mapa de mercados`,
    open: "Abrir el mapa", why: "Sigues estos lugares en el Mapa de mercados de Andra Markets.", stop: "No recibir más estos correos" },
  pt: { quake: (m, k) => `Terremoto de magnitude ${m}, a ${k} km`, storm: (n, k) => `${n}, a ${k} km`, volc: (n, k) => `${n}: atividade vulcânica, a ${k} km`,
    fall: (a, b, p, d) => `${a} navios por dia na semana até ${d}, contra ${b} na semana anterior (${p})`, subject: (n, x) => x ? `${n} e mais ${x}: Mapa dos mercados` : `${n}: Mapa dos mercados`,
    open: "Abrir o mapa", why: "Você segue estes lugares no Mapa dos mercados da Andra Markets.", stop: "Parar estes e-mails" },
  fr: { quake: (m, k) => `Séisme de magnitude ${m}, à ${k} km`, storm: (n, k) => `${n}, à ${k} km`, volc: (n, k) => `${n} : activité volcanique, à ${k} km`,
    fall: (a, b, p, d) => `${a} navires par jour sur la semaine au ${d}, contre ${b} la semaine précédente (${p})`, subject: (n, x) => x ? `${n} et ${x} de plus : Carte des marchés` : `${n} : Carte des marchés`,
    open: "Ouvrir la carte", why: "Vous suivez ces lieux sur la Carte des marchés d’Andra Markets.", stop: "Ne plus recevoir ces e-mails" },
  de: { quake: (m, k) => `Erdbeben der Stärke ${m}, ${k} km entfernt`, storm: (n, k) => `${n}, ${k} km entfernt`, volc: (n, k) => `${n}: Vulkanaktivität, ${k} km entfernt`,
    fall: (a, b, p, d) => `${a} Schiffe am Tag in der Woche bis ${d}, gegenüber ${b} in der Woche davor (${p})`, subject: (n, x) => x ? `${n} und ${x} weitere: Marktkarte` : `${n}: Marktkarte`,
    open: "Karte öffnen", why: "Du folgst diesen Orten auf der Marktkarte von Andra Markets.", stop: "Diese E-Mails abbestellen" },
};
const rad = Math.PI / 180;
export const km = (a, b) => {
  const s = Math.sin((b[1] - a[1]) * rad / 2) ** 2 + Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin((b[0] - a[0]) * rad / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(s)));
};
const num = (v, lang, d = 1) => new Intl.NumberFormat(lang === "pt" ? "pt-BR" : lang, { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: "always" }).format(v);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const point = (p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90;

// What the workflow sends (tools/map_alerts.py), checked before anything is made of it.
export function clean(b) {
  const id = (s) => typeof s === "string" && /^[\w:.-]{1,100}$/.test(s), day = (s) => /^\d{4}-\d\d-\d\d$/.test(s);
  return {
    events: (Array.isArray(b.events) ? b.events : []).slice(0, 500).filter((e) => e && id(e.id) && point(e.p) && ["quake", "storm", "volc"].includes(e.k) && e.r > 0 && e.r <= 500 && (e.k !== "quake" || e.m > 0))
      .map((e) => ({ id: e.id, k: e.k, n: String(e.n || "").slice(0, 80), m: +e.m || 0, p: e.p, r: +e.r })),
    straits: (Array.isArray(b.straits) ? b.straits : []).slice(0, 60).filter((s) => s && id(s.id) && day(s.day) && point(s.p) && s.now >= 0 && s.before > 0)
      .map((s) => ({ id: s.id, day: s.day, p: s.p, now: +s.now, before: +s.before })),
  };
}

// Everything new for each follow: {place, event, text}. "seen" holds "user place event" already told.
export function news(follows, data, seen) {
  const out = new Map();
  const add = (f, event, text) => {
    if (seen.has(`${f.user_id} ${f.place} ${event}`)) return;
    if (!out.has(f.user_id)) out.set(f.user_id, []);
    out.get(f.user_id).push({ place: f.place, name: f.name, lang: W[f.lang] ? f.lang : "en", lon: f.lon, lat: f.lat, event, text });
  };
  for (const f of follows) {
    const l = W[f.lang] ? f.lang : "en", at = [f.lon, f.lat];
    for (const e of data.events) {
      const d = km(at, e.p);
      if (d > e.r) continue;
      const k = num(d, l, 0);
      add(f, e.id, e.k === "quake" ? W[l].quake(num(e.m, l), k) : W[l][e.k](e.n, k));
    }
    if (f.place.startsWith("strait:")) {
      for (const s of data.straits) {
        if (km(at, s.p) > 5) continue;
        const day = new Intl.DateTimeFormat(l === "en" ? "en-GB" : l, { day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${s.day}T00:00:00Z`));
        const p = `\u2212${num((1 - s.now / s.before) * 100, l, 0)}${l === "fr" || l === "de" || l === "es" ? "\u00a0" : ""}%`;
        add(f, s.id, W[l].fall(num(s.now, l), num(s.before, l), p, day));
      }
    }
  }
  return out;
}

export function letter(items, stop, site) {
  const l = items[0].lang, w = W[l], names = [...new Set(items.map((i) => i.name))];
  const map = (i) => `${site}/${l === "en" ? "" : `${l}/`}market-map/#${i.lon.toFixed(4)}/${i.lat.toFixed(4)}/8.00//*`;
  const by = names.map((n) => [n, items.filter((i) => i.name === n)]);
  const link = "color:#0b0b0c;font-weight:600";
  return {
    subject: w.subject(names[0], names.length - 1),
    text: by.map(([n, a]) => `${n}\n${a.map((i) => `- ${i.text}`).join("\n")}\n${w.open}: ${map(a[0])}`).join("\n\n") + `\n\n${w.why}\n${w.stop}: ${stop}\n`,
    html: `<!doctype html><html lang="${l}"><body style="margin:0;background:#fff;color:#0b0b0c;font:16px/1.5 Inter,Helvetica,Arial,sans-serif"><div style="max-width:560px;margin:0 auto;padding:32px 24px">`
      + `<p style="margin:0 0 24px;font-weight:700">Andra Markets</p>`
      + by.map(([n, a]) => `<h1 style="font-size:22px;line-height:1.25;margin:0 0 8px">${esc(n)}</h1>${a.map((i) => `<p style="margin:0 0 8px">${esc(i.text)}</p>`).join("")}<p style="margin:0 0 28px"><a style="${link}" href="${esc(map(a[0]))}">${w.open}</a></p>`).join("")
      + `<p style="font-size:13px;color:#5b5b60;margin:0">${w.why} <a style="color:#5b5b60" href="${esc(stop)}">${w.stop}</a></p></div></body></html>`,
  };
}
