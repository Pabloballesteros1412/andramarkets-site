/* Andra Markets: invented sessions. One day of the US market that never happened, minute by minute,
   for the eight markets of the Trading Simulator and fifty large companies. Every price is made up:
   the tickers are real names, the paths are not.

   The same file runs in the browser (the Trading Simulator's invented session) and in the Edge Function
   "league" (the league session, which the server draws from a secret and hands out a minute at a time):
   it reads nothing but the random numbers it is given, so the same numbers make the same session.

     AndraGen.UNI                        the instruments: {k, n, g, dp, base, beta, vol, sec}
     AndraGen.session(dayRand, pathRand) {SPX: {o,h,l,c,v}, ...}: 390 one-minute bars each, from 9:30
     AndraGen.warm(rand)                 the 200 minutes before, ending at each instrument's base price
     AndraGen.mulberry(seed)             a small generator of random numbers for the browser

   dayRand sets what the day is like (how nervous, whether it trends, whether news breaks); pathRand
   draws the prices. Two players given the same day and different paths trade days of the same kind. */
(function (root) {
  var N = 390;
  function U(k, n, g, dp, base, beta, vol, sec) { return { k: k, n: n, g: g, dp: dp, base: base, beta: beta, vol: vol, sec: sec }; }
  // beta: how much of the market's move it takes; vol: its own daily move, in percent; sec: the sector it moves with
  var UNI = [
    U("SPX", "S&P 500", "Indices", 2, 1000, 1, 0, ""), U("NDX", "Nasdaq Composite", "Indices", 2, 2500, 1.2, 0.25, "tech"),
    U("DJI", "Dow Jones Industrial Average", "Indices", 2, 5000, 0.9, 0.2, ""), U("RUT", "Russell 2000", "Indices", 2, 800, 1.15, 0.45, ""),
    U("XAU", "Gold", "Commodities", 2, 1500, -0.1, 0.8, ""), U("WTI", "Crude oil", "Commodities", 2, 60, 0.25, 1.8, "energy"),
    U("EURUSD", "Euro / US dollar", "Currencies", 4, 1.1, 0.1, 0.45, ""), U("BTC", "Bitcoin", "Crypto", 2, 30000, 0.6, 2.8, ""),
    U("AAPL", "Apple", "Technology", 2, 190, 1.1, 1.0, "tech"), U("MSFT", "Microsoft", "Technology", 2, 410, 1.05, 0.9, "tech"),
    U("NVDA", "Nvidia", "Technology", 2, 130, 1.7, 2.2, "tech"), U("GOOGL", "Alphabet", "Technology", 2, 165, 1.1, 1.2, "tech"),
    U("AMZN", "Amazon", "Technology", 2, 185, 1.2, 1.3, "tech"), U("META", "Meta Platforms", "Technology", 2, 520, 1.25, 1.5, "tech"),
    U("TSLA", "Tesla", "Technology", 2, 240, 1.8, 2.8, "tech"), U("AVGO", "Broadcom", "Technology", 2, 160, 1.4, 1.7, "tech"),
    U("AMD", "Advanced Micro Devices", "Technology", 2, 150, 1.7, 2.3, "tech"), U("NFLX", "Netflix", "Technology", 2, 640, 1.2, 1.7, "tech"),
    U("ORCL", "Oracle", "Technology", 2, 140, 1.0, 1.2, "tech"), U("CRM", "Salesforce", "Technology", 2, 270, 1.2, 1.4, "tech"),
    U("ADBE", "Adobe", "Technology", 2, 510, 1.2, 1.4, "tech"), U("INTC", "Intel", "Technology", 2, 32, 1.2, 1.9, "tech"),
    U("CSCO", "Cisco", "Technology", 2, 50, 0.9, 0.9, "tech"), U("IBM", "IBM", "Technology", 2, 185, 0.8, 0.9, "tech"),
    U("JPM", "JPMorgan Chase", "Financials", 2, 200, 1.05, 1.0, "fin"), U("BAC", "Bank of America", "Financials", 2, 39, 1.2, 1.2, "fin"),
    U("WFC", "Wells Fargo", "Financials", 2, 58, 1.15, 1.2, "fin"), U("GS", "Goldman Sachs", "Financials", 2, 460, 1.2, 1.2, "fin"),
    U("MS", "Morgan Stanley", "Financials", 2, 98, 1.25, 1.3, "fin"), U("V", "Visa", "Financials", 2, 275, 0.95, 0.8, "fin"),
    U("MA", "Mastercard", "Financials", 2, 455, 1.0, 0.9, "fin"), U("BRK.B", "Berkshire Hathaway", "Financials", 2, 410, 0.8, 0.6, "fin"),
    U("UNH", "UnitedHealth", "Health", 2, 520, 0.7, 1.1, "health"), U("JNJ", "Johnson & Johnson", "Health", 2, 155, 0.55, 0.7, "health"),
    U("LLY", "Eli Lilly", "Health", 2, 780, 0.8, 1.5, "health"), U("PFE", "Pfizer", "Health", 2, 28, 0.65, 1.1, "health"),
    U("MRK", "Merck", "Health", 2, 125, 0.55, 0.9, "health"), U("ABBV", "AbbVie", "Health", 2, 170, 0.6, 0.9, "health"),
    U("WMT", "Walmart", "Consumer", 2, 68, 0.55, 0.7, "cons"), U("COST", "Costco", "Consumer", 2, 840, 0.8, 0.9, "cons"),
    U("HD", "Home Depot", "Consumer", 2, 350, 1.0, 1.0, "cons"), U("MCD", "McDonald's", "Consumer", 2, 265, 0.6, 0.7, "cons"),
    U("KO", "Coca-Cola", "Consumer", 2, 62, 0.5, 0.6, "cons"), U("PEP", "PepsiCo", "Consumer", 2, 170, 0.5, 0.6, "cons"),
    U("PG", "Procter & Gamble", "Consumer", 2, 165, 0.5, 0.6, "cons"), U("NKE", "Nike", "Consumer", 2, 92, 1.05, 1.4, "cons"),
    U("DIS", "Walt Disney", "Consumer", 2, 100, 1.15, 1.3, "cons"), U("SBUX", "Starbucks", "Consumer", 2, 85, 0.95, 1.2, "cons"),
    U("XOM", "ExxonMobil", "Energy & industry", 2, 112, 0.8, 1.1, "energy"), U("CVX", "Chevron", "Energy & industry", 2, 155, 0.85, 1.1, "energy"),
    U("BA", "Boeing", "Energy & industry", 2, 180, 1.3, 1.8, "ind"), U("CAT", "Caterpillar", "Energy & industry", 2, 340, 1.1, 1.3, "ind"),
    U("GE", "GE Aerospace", "Energy & industry", 2, 165, 1.1, 1.3, "ind"), U("UPS", "United Parcel Service", "Energy & industry", 2, 138, 0.95, 1.1, "ind"),
    U("F", "Ford", "Energy & industry", 2, 12, 1.3, 1.7, "ind"), U("GM", "General Motors", "Energy & industry", 2, 46, 1.3, 1.6, "ind"),
    U("T", "AT&T", "Energy & industry", 2, 19, 0.6, 0.9, "ind"), U("VZ", "Verizon", "Energy & industry", 2, 41, 0.5, 0.8, "ind")
  ];
  var SECT = ["tech", "fin", "health", "cons", "energy", "ind"];

  function mulberry(seed) { var a = seed >>> 0; return function () { a = (a + 0x6d2b79f5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  // a normal number from two uniform ones
  function normal(r) { var u = 0; while (u < 1e-12) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(6.283185307179586 * r()); }
  // how busy each minute is: the open and the close move most
  function shape(i, n) { var x = i / (n - 1); return 0.62 + 1.5 * Math.exp(-x * 9) + 0.95 * Math.exp(-(1 - x) * 12); }

  // What the day is like: drawn once, the same for every path of that day.
  function regime(r) {
    var vol = 0.5 + 0.9 * r() * r() + 0.2 * r();                   // the market's daily move in percent, mostly 0.6 to 1.4
    var trend = r() < 0.42 ? (r() < 0.5 ? -1 : 1) * (0.35 + 0.9 * r()) * vol : (r() - 0.5) * 0.3 * vol;  // a trend day, or a day that goes nowhere
    var news = r() < 0.38 ? { at: 20 + Math.floor(r() * 330), size: (r() < 0.5 ? -1 : 1) * (0.3 + 0.7 * r()) * vol, after: 1.5 + 1.5 * r() } : null;
    var turn = r() < 0.3 ? 120 + Math.floor(r() * 180) : -1;          // some trend days turn round after lunch
    return { vol: vol, trend: trend, news: news, turn: turn };
  }

  // n one-minute returns of the market and of each sector, in percent
  function factors(G, r, n) {
    var mk = [], sec = {}, h = 0, s, i, sv = G.vol / Math.sqrt(390);
    SECT.forEach(function (x) { sec[x] = []; });
    for (i = 0; i < n; i++) {
      h = 0.94 * h + 0.2 * normal(r);                                  // calm and nervous spells follow each other
      var sig = sv * shape(i, n) * Math.exp(h * 0.45) * (G.news && i >= G.news.at ? 1 + (G.news.after - 1) * Math.exp(-(i - G.news.at) / 45) : 1);
      var dr = G.trend / 390 * (G.turn >= 0 && i >= G.turn ? -0.8 : 1);
      mk.push(dr + sig * normal(r) + (G.news && i === G.news.at ? G.news.size : 0));
      for (s = 0; s < SECT.length; s++) sec[SECT[s]].push(sv * 0.5 * shape(i, n) * normal(r));
    }
    return { mk: mk, sec: sec };
  }
  // one instrument's bars from its returns: each minute opens where the last one closed
  function build(u, F, r, n, start, gap) {
    var o = [], h = [], l = [], c = [], v = [], p = start * (1 + gap / 100), iv = u.vol / Math.sqrt(390), base = 800 + 2400 * r(), i;
    for (i = 0; i < n; i++) {
      var own = iv * shape(i, n) * normal(r) * (r() < 0.012 ? 3.2 : 1);   // now and then a minute of its own
      var ret = u.beta * F.mk[i] + (u.sec ? 0.8 * F.sec[u.sec][i] : 0) + own;
      var op = p, cl = p * Math.exp(ret / 100), w = Math.abs(ret) / 100 * 0.6 + (iv + Math.abs(u.beta) * 0.03) / 100 * shape(i, n) * 0.55;
      var hi = Math.max(op, cl) * (1 + w * r()), lo = Math.min(op, cl) * (1 - w * r());
      o.push(op); h.push(hi); l.push(lo); c.push(cl);
      v.push(Math.round(base * shape(i, n) * (0.5 + r()) * (1 + 14 * Math.abs(ret))));
      p = cl;
    }
    return { o: o, h: h, l: l, c: c, v: v };
  }
  // regimeOverride (optional): a regime built by the caller instead of from dayRand. The league uses
  // it to keep the day's kind shared but draw the direction per player (see the Edge Function "league").
  // Called with two arguments (the Trading Simulator) it behaves exactly as before.
  function session(dayRand, pathRand, regimeOverride) {
    var G = regimeOverride || regime(dayRand), F = factors(G, pathRand, N), out = {}, gapM = 0.25 * G.vol * normal(pathRand);
    UNI.forEach(function (u) { out[u.k] = build(u, F, pathRand, N, u.base, u.beta * gapM + 0.3 * u.vol * normal(pathRand) * 0.4); });
    return out;
  }
  // the afternoon before: a quiet 200 minutes, scaled so that each instrument closes at its base price
  function warm(r) {
    var n = 200, G = { vol: 0.7, trend: 0, news: null, turn: -1 }, F = factors(G, r, n), out = {};
    UNI.forEach(function (u) {
      var b = build(u, F, r, n, u.base, 0), f = u.base / b.c[n - 1];
      ["o", "h", "l", "c"].forEach(function (x) { b[x] = b[x].map(function (z) { return z * f; }); });
      out[u.k] = b;
    });
    return out;
  }
  // The day's calendar, as invented as its prices (owner-approved mock, 3 Dec 2026). It is read from the day's kind
  // alone and draws nothing from the session's own numbers, so sessions already played stay as they were.
  // The news that moves the market is the regime's own shock, at its minute, with a surprise on the side the
  // market takes; a central bank's minutes come at the minute a trend day turns; the rest are releases that
  // come and go without the market caring, some of them weighty on paper. Each event: {m: minute from 9:30, n: name, w: weight 1 to 3,
  // exp, prev, act: strings or null}. Who reads it learns when news comes, never which way it goes.
  var REL = [ // name, higher is good for shares (1) or bad (-1), usual level, its spread, decimals, unit
    ["Factory activity (PMI)", 1, 50.4, 1.1, 1, ""], ["Consumer confidence", 1, 101, 3.2, 1, ""], ["Jobless claims", -1, 221, 11, 0, "K"],
    ["Retail sales, month", 1, 0.3, 0.35, 1, "%"], ["Consumer prices, year", -1, 3.1, 0.15, 1, "%"], ["Housing starts", 1, 1.38, 0.06, 2, "M"],
    ["Treasury auction, 10 years", -1, 4.21, 0.05, 2, "%"], ["Services activity (PMI)", 1, 52.6, 1.2, 1, ""], ["Factory orders, month", 1, 0.4, 0.5, 1, "%"]];
  function calendar(G) {
    var r = mulberry(Math.floor(G.vol * 1e7) ^ Math.floor((G.trend + 9) * 1e6) ^ (G.news ? G.news.at * 7919 : 1) ^ (G.turn + 2) * 104729),
      used = {}, ev = [], taken = [];
    function num(x, d, u) { var t = Math.abs(x).toFixed(d); return (x < 0 && +t ? "\u2212" : "") + t + u; }
    function rel(m, w, dir, big) {
      var i, t = 0; do { i = Math.floor(r() * REL.length); } while (used[i] && ++t < 20); used[i] = 1;
      var R = REL[i], exp = R[2] + (r() - 0.5) * R[3], prev = exp + (r() - 0.5) * R[3] * 1.4,
        act = exp + (big ? dir * R[1] * (1.1 + r()) * R[3] : (r() - 0.5) * 0.5 * R[3]);
      ev.push({ m: m, n: R[0], w: w, exp: num(exp, R[4], R[5]), prev: num(prev, R[4], R[5]), act: num(act, R[4], R[5]) }); taken.push(m);
    }
    if (G.news) rel(G.news.at, Math.abs(G.news.size) > 0.6 * G.vol ? 3 : 2, G.news.size > 0 ? 1 : -1, true);
    // minutes come on days that turn, and on some that do not, so their presence tells nothing
    var mins = G.turn >= 0 ? G.turn : r() < 0.35 ? 120 + Math.floor(r() * 180) : -1;
    if (mins >= 0) { ev.push({ m: mins, n: "Central bank minutes", w: 3, exp: null, prev: null, act: null }); taken.push(mins); }
    var slots = [15, 30, 60, 90, 120, 150, 210, 240, 270, 300], k = 3 + (r() < 0.5 ? 1 : 0);
    for (var t = 0; ev.length < k + (G.news ? 1 : 0) + (mins >= 0 ? 1 : 0) && t < 40; t++) {
      var m = slots[Math.floor(r() * slots.length)], near = false;
      for (var j = 0; j < taken.length; j++) if (Math.abs(taken[j] - m) < 12) near = true;
      if (!near) { var wr = r(); rel(m, wr < 0.15 ? 3 : wr < 0.5 ? 2 : 1, 0, false); } // a release that matters on paper, and does not
    }
    return ev.sort(function (a, b) { return a.m - b.m; });
  }
  root.AndraGen = { N: N, UNI: UNI, mulberry: mulberry, session: session, warm: warm, regime: regime, calendar: calendar };
})(typeof window !== "undefined" ? window : globalThis);
