// The share card of a place in the leagues, as an SVG: the card of the Leagues page's "Share your
// place" dialog (assets/leagues.js, drawCard; owner-approved mock, docs/proposals/leagues.html).
// 1200 x 630: the field of stars with the horse (assets/league-card.jpg), a glow rising from the foot
// in the colour of the points, the place very large, the division and the points, the player's name.
const DIV = { 1: "Andra", 2: "Gallop", 3: "Canter", 4: "Trot", 5: "Walk" };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const ord = (n) => n + (n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th");
const num = (v) => { const r = +(+v).toFixed(2); return (r > 0 ? "+" : r < 0 ? "−" : "") + Math.abs(r).toFixed(2); };

// c: {handle, division, place, of, pts, played, week}; bg: the background as a data: address
export function card(c, bg) {
  const W = 1200, H = 630, up = +c.pts >= 0, col = up ? "#1fd27a" : "#ff4b52", glow = up ? "31,210,122" : "255,75,82";
  const rise = c.played && c.place <= 5 && c.division > 1, fall = c.played && c.place > c.of - 5 && c.division < 5;
  const foot = `${esc(c.handle)}  ·  andramarkets.com/leagues`;
  const zone = rise ? `in the promotion places to ${DIV[c.division - 1]}  ·  ` : fall ? `in the relegation places to ${DIV[c.division + 1]}  ·  ` : "";
  const tri = rise ? `<path d="M84 ${H - 62}l11 -18 11 18z" fill="#1fd27a"/>` : fall ? `<path d="M84 ${H - 80}l11 18 11 -18z" fill="#ff4b52"/>` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Inter">
<defs><radialGradient id="g" gradientUnits="userSpaceOnUse" cx="${W * 0.4}" cy="${H}" r="${W * 0.6}"><stop offset="0" stop-color="rgb(${glow})" stop-opacity=".5"/><stop offset="1" stop-color="rgb(${glow})" stop-opacity="0"/></radialGradient></defs>
<rect width="${W}" height="${H}" fill="#000"/>
<image href="${bg}" xlink:href="${bg}" width="${W}" height="${H}"/>
<rect width="${W}" height="${H}" fill="url(#g)"/>
<text x="84" y="108" font-size="28" font-weight="400" fill="#a3a8aa">Andra Markets Leagues  ·  week ${c.week}</text>
<text x="78" y="330"><tspan font-size="190" font-weight="800" fill="#f2f3f3" letter-spacing="-9">${c.played ? ord(c.place) : "—"}</tspan><tspan dx="34" font-size="40" font-weight="500" fill="#a3a8aa">of ${c.of}</tspan></text>
<text x="84" y="410" font-size="44" font-weight="600" fill="#f2f3f3">${DIV[c.division]}  ·  <tspan fill="${col}">${num(c.pts)}</tspan> points against the market</text>
${tri}<text x="${tri ? 118 : 84}" y="${H - 60}" font-size="28" font-weight="400" fill="#a3a8aa">${zone}${foot}</text>
</svg>`;
}
