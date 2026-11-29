"""Connections (owner-approved mock, 28 Nov 2026): for a subject (a commodity, an index, a strait, a company),
what the rest of Andra Markets shows about it. Opened from the chart on Live Markets and from every screen of
Hedge Fund Data, drawn by assets/connections.js from the file this module writes (hedge-fund-data/cx.js).

Everything here is a measured figure with its date and the section it comes from. Which measures belong to which
subject is the hand-written map below (SUBJECTS): the page draws no conclusion from them and forecasts nothing.
A measure whose data has not arrived is left out; a subject with no measure at all is left out."""
import glob
import hashlib
import json
import re
import statistics as st

from page_hedgefund import GROUP, cache

MINUS = "−"
mean = lambda a: sum(a) / len(a) if a else None


def roll(a, n=7):
    return [round(mean([x for x in a[max(0, i - n + 1):i + 1] if x is not None]) or 0, 1) for i in range(len(a))]


def pc(x):
    return None if x is None else round(x, 1)


def signed(x, d=0):
    return f"{'+' if x >= 0 else MINUS}{abs(x):.{d}f}%"


class Data:
    """The figures of Hedge Fund Data, as its collectors left them, and the measures made from them. Each
    measure is a row: l name, sub source, v latest, c change (cu unit, cs against what), h against its own
    history (hm its sign), flag far from normal, s the last 90 days, d its date, to the section it is from."""

    def __init__(self, site):
        g = lambda name: cache(site, name) or {}
        self.ships = g("ships.json").get("portwatch") or {}
        self.pos = g("positioning.json")
        self.pred = g("predictions.json")
        self.ins = g("insiders.json")
        self.wikis = (g("attention.json").get("wikipedia")) or {}
        self.orbit = g("orbit.json").get("thermal") or {}
        self.power = g("power.json")
        self.gov = g("contracts.json")
        self.any = any((self.ships, self.pos, self.pred, self.ins, self.wikis, self.orbit, self.power))

    def ship(self, name, label=None):
        c = next(c for c in self.ships["chokepoints"] if c["name"] == name)
        t = c["total"]
        l7, p7, base, k = mean(t[-7:]), mean(t[-14:-7]), mean(t[:-7]), mean(c["tanker"][-7:])
        dev = (l7 / base - 1) * 100
        return {"l": (label or name) + ", transits", "sub": f"{k:.0f} of them tankers", "v": f"{l7:.0f} a day",
                "c": pc((l7 / p7 - 1) * 100) if p7 else None, "cu": "%", "cs": "on the week",
                "h": f"{signed(dev)} on its year's average", "hm": dev, "flag": abs(dev) >= 20, "s": roll(t)[-90:],
                "d": self.ships["last"], "to": "ships"}

    def cot(self, name):
        c = next(c for c in self.pos["cot"]["contracts"] if c["name"] == name)
        w = c["weeks"]
        a, b, p = w[-1], w[-2], c["percentile_3y"]
        return {"l": name + ", speculators", "sub": "CFTC, futures",
                "v": f"net {'long' if a[3] >= 0 else 'short'} {abs(a[4]):.1f}% of OI", "c": a[3] - b[3], "cu": "k",
                "cs": "contracts on the week", "h": f"above {p:.0f}% of weeks, 3 years", "flag": p <= 10 or p >= 90,
                "s": [x[4] for x in w[-52:]], "d": a[0], "to": "positioning"}

    def short(self, tk, name):
        s = self.pos["short"]["shares"][tk]
        a, b = s["series"][-1], s["series"][-2]
        gap = a[1] - s["avg"]
        return {"l": name + ", sold short", "sub": "FINRA, share of the session's volume", "v": f"{a[1]:.0f}%",
                "c": pc(a[1] - b[1]), "cu": " pts", "cs": "on the session before",
                "h": f"its 30-session average is {s['avg']:.0f}%", "flag": abs(gap) >= 10,
                "s": [x[1] for x in s["series"]], "d": a[0], "to": "positioning"}

    def fire(self, key):
        r = next(r for r in self.orbit["regions"] if r["key"] == key)
        x = self.orbit["latest"][key]
        return {"l": r["name"] + ", heat detections", "sub": r["why"], "v": f"{x['count']:,} in 24 hours", "c": None,
                "h": f"{x['frp']:,} MW radiative power", "flag": False, "d": self.orbit["fetched"][:10], "to": "orbit"}

    def markets(self, rx, n=4):
        out = []
        for v in (self.pred.get("venues") or {}).values():
            for e in v["events"]:
                if not re.search(rx, e["title"], re.I) or not e["outcomes"]:
                    continue
                o = sorted(e["outcomes"], key=lambda o: -o["prob"])[0]
                d = None if o["prev"] is None else (o["prob"] - o["prev"]) * 100
                out.append((e["vol24h"] or 0, {
                    "l": e["title"], "sub": e["venue"] + (", leading outcome: " + o["label"] if len(e["outcomes"]) > 1 else ""),
                    "v": f"{o['prob'] * 100:.0f}%" if o["prob"] >= .01 else f"{o['prob'] * 100:.1f}%", "c": pc(d),
                    "cu": " pts", "cs": "in 24 hours", "h": f"${(e['vol24h'] or 0) / 1e3:,.0f}k traded in 24 hours",
                    "flag": d is not None and abs(d) >= 5, "u": e["url"], "d": v["fetched"][:10], "to": "predictions"}))
        return [r for _, r in sorted(out, key=lambda x: -x[0])[:n]]

    def wiki(self, key, label=None):
        a = next(a for a in self.wikis["articles"] if a["key"] == key)
        v = [x or 0 for x in a["views"]]
        base = st.median(v[-91:-1]) or 1
        x = v[-1] / base
        return {"l": (label or a["name"]) + ", Wikipedia readers", "sub": "English Wikipedia, people only",
                "v": f"{v[-1]:,}", "c": pc((v[-1] / v[-2] - 1) * 100) if v[-2] else None, "cu": "%", "cs": "on the day",
                "h": f"{x:.1f} times its normal day", "flag": x >= 2, "s": roll(v)[-90:], "d": self.wikis["last"],
                "to": "attention"}

    def grid(self, code, label):
        g = next(g for g in self.power["power"]["grids"] if g["code"] == code)["mwh"]
        a, b = mean(g[-7:]), mean(g[-371:-364])
        n = (a / mean([mean(g[-7 - 364 * k:len(g) - 364 * k]) for k in (1, 2)]) - 1) * 100
        return {"l": label + ", demand", "sub": "EIA, 7-day average", "v": f"{a / 1e6:.2f} TWh a day",
                "c": pc((a / b - 1) * 100), "cu": "%", "cs": "on a year earlier",
                "h": f"{signed(n, 1)} on its 2-year average", "hm": n, "flag": abs(n) >= 8, "s": roll(g)[-90:],
                "d": self.power["power"]["fetched"][:10], "to": "power"}

    def flyers(self):
        days = self.power["passengers"]["days"]
        ks = sorted(days)
        v = [days[k] for k in ks]
        a, b = mean(v[-7:]), mean(v[-371:-364])
        return {"l": "US air passengers", "sub": "TSA checkpoints, 7-day average", "v": f"{a / 1e6:.2f}m a day",
                "c": pc((a / b - 1) * 100), "cu": "%", "cs": "on a year earlier", "h": "the same week a year ago: "
                f"{b / 1e6:.2f}m a day", "flag": abs(a / b - 1) >= .08, "s": roll(v)[-90:], "d": ks[-1], "to": "power"}

    def company(self, tk, name, x):
        """A company's line in the table: insiders' net, short volume, readers, federal awards."""
        upto = (self.ins.get("fetched") or "9")[:10]
        tr = [t for t in self.ins.get("trades", []) if t["ticker"] == tk and t["date"] <= upto]
        buy = sum(t["value"] or 0 for t in tr if t["code"] == "P")
        sell = sum(t["value"] or 0 for t in tr if t["code"] == "S")
        s = ((self.pos.get("short") or {}).get("shares") or {}).get(tk)
        w = next((a for a in self.wikis.get("articles", []) if a["key"] == tk), None)
        rd = None
        if w:
            v = [y or 0 for y in w["views"]]
            rd = round(v[-1] / (st.median(v[-91:-1]) or 1), 2)
        g = next((c for c in self.gov.get("by_company", []) if c["ticker"] == tk), None)
        return {"t": tk, "n": name, "x": x, "net": buy - sell, "nt": len(tr), "sr": s["series"][-1][1] if s else None,
                "sa": s["avg"] if s else None, "rd": rd, "gov": g["d30"] if g else None}


def rows(*makers):
    """The measures that could be made: one whose data is missing or short is left out."""
    out = []
    for make in makers:
        try:
            r = make()
        except (KeyError, IndexError, StopIteration, TypeError, ZeroDivisionError, ValueError):
            continue
        out.extend(r if isinstance(r, list) else [r])
    return out


CLOSES = {"spx": "S&P 500", "ndx": "Nasdaq 100", "rut": "Russell 2000", "vix": "VIX", "ust10y": "US 10-year yield",
          "eurusd": "EUR/USD", "wti": "WTI crude", "gold": "Gold", "sx5e": "Euro Stoxx 50", "nky": "Nikkei 225"}


class Words:
    """What Research and Markets already say: the library's reports, the close notes, the last closes."""

    def __init__(self, site):
        data = site.ROOT / "data"
        notes = []
        for f in sorted(glob.glob(str(data / "notes" / "*.json"))):
            try:
                n = json.loads(open(f, encoding="utf-8").read())
            except (OSError, ValueError):
                continue
            if n.get("published") is not False and isinstance(n.get("note"), dict):
                notes.append(n)
        self.notes = notes[-60:]
        try:
            lib = json.loads((data / "reports" / "index.json").read_text(encoding="utf-8"))["reports"]
        except (OSError, ValueError, KeyError):
            lib = []
        self.lib = [r for r in lib if r.get("published") is not False]

    def research(self, rx):
        text = lambda r: r["title"] + " " + r.get("summary", "") + " " + " ".join(r.get("tags", []))
        lib = sorted((r for r in self.lib if re.search(rx, text(r), re.I)), key=lambda r: r["date"], reverse=True)[:4]
        hits = []
        for n in reversed(self.notes):
            body = n["note"]
            flat = lambda items: " ".join(v if isinstance(v, str) else " ".join(map(str, v)) for v in items)
            c = len(re.findall(rx, flat(body.values()), re.I))
            if c:
                prose = flat(v for k, v in body.items() if k != "headline")
                sent = next((x.strip() for x in re.split(r"(?<=[.!?])\s+", prose) if re.search(rx, x, re.I)), "")
                hits.append({"d": n["date"], "t": body.get("headline", ""), "q": sent[:210], "c": c})
        return {"lib": [{"d": r["date"], "t": r["title"], "p": r.get("pages"), "s": r["slug"]} for r in lib],
                "notes": hits[:3], "nn": len(hits), "of": len(self.notes)}

    def markets(self, keys, sec):
        if not self.notes:
            return None
        n = self.notes[-1]
        cl = n.get("closes") or {}
        said = n["note"].get(sec)
        return {"d": n["date"], "sec": sec,
                "rows": [{"l": CLOSES[k], "v": cl[k]["last"], "c": cl[k]["chg"], "bp": k == "ust10y"} for k in keys if k in cl],
                "said": " ".join(re.split(r"(?<=[.!?])\s+", said)[:2]) if isinstance(said, str) else ""}


# The companies named beside a subject: (ticker, name, TradingView exchange).
OIL_CO = [("XOM", "ExxonMobil", "NYSE"), ("CVX", "Chevron", "NYSE"), ("COP", "ConocoPhillips", "NYSE"),
          ("OXY", "Occidental", "NYSE"), ("SHEL", "Shell", "NYSE"), ("BP", "BP", "NYSE")]
CHIP_CO = [("NVDA", "Nvidia", "NASDAQ"), ("AMD", "AMD", "NASDAQ"), ("TSM", "TSMC", "NYSE"),
           ("AVGO", "Broadcom", "NASDAQ"), ("INTC", "Intel", "NASDAQ"), ("MU", "Micron", "NASDAQ")]
TECH_CO = [("AAPL", "Apple", "NASDAQ"), ("MSFT", "Microsoft", "NASDAQ"), ("GOOGL", "Alphabet", "NASDAQ"),
           ("AMZN", "Amazon", "NASDAQ"), ("META", "Meta", "NASDAQ"), ("TSLA", "Tesla", "NASDAQ")]
BANK_CO = [("JPM", "JPMorgan Chase", "NYSE"), ("GS", "Goldman Sachs", "NYSE"), ("MS", "Morgan Stanley", "NYSE"),
           ("BAC", "Bank of America", "NYSE"), ("C", "Citigroup", "NYSE"), ("WFC", "Wells Fargo", "NYSE")]
MINE_CO = [("NEM", "Newmont", "NYSE"), ("B", "Barrick", "NYSE"), ("FCX", "Freeport-McMoRan", "NYSE"),
           ("SCCO", "Southern Copper", "NYSE")]
COIN_CO = [("COIN", "Coinbase", "NASDAQ"), ("MSTR", "Strategy", "NASDAQ"), ("MARA", "MARA Holdings", "NASDAQ"),
           ("IBIT", "iShares Bitcoin Trust", "NASDAQ")]
SHIP_CO = [("FDX", "FedEx", "NYSE"), ("UPS", "UPS", "NYSE"), ("ZIM", "ZIM", "NYSE"), ("FRO", "Frontline", "NYSE")]
POWER_CO = [("CEG", "Constellation", "NASDAQ"), ("VST", "Vistra", "NYSE"), ("NEE", "NextEra", "NYSE"),
            ("GEV", "GE Vernova", "NYSE")]


def subjects(D):
    """The map: for each subject its TradingView symbol, its groups of measures (in the reader's order), the
    companies beside it, what to look for in Research (rx) and which closes and section of the note to quote."""
    g = lambda n, to, *makers: {"n": n, "to": to, "rows": rows(*makers)}
    sh, cot, fire, wk, pm, grid, short = (lambda *a: (lambda: D.ship(*a))), (lambda *a: (lambda: D.cot(*a))), \
        (lambda *a: (lambda: D.fire(*a))), (lambda *a: (lambda: D.wiki(*a))), (lambda *a: (lambda: D.markets(*a))), \
        (lambda *a: (lambda: D.grid(*a))), (lambda *a: (lambda: D.short(*a)))
    S = {
        "oil": dict(title="Crude oil", kind="Commodities", tv="TVC:UKOIL", tvn="Brent crude", co=OIL_CO, cn="The oil companies",
                    rx=r"\boil\b|crude|brent|opec|hormuz", mk=(["wti", "gold", "ust10y", "spx"], "commodities"), groups=[
            g("On the water", "ships", sh("Strait of Hormuz"), sh("Bab el-Mandeb Strait", "Bab el-Mandeb"), sh("Suez Canal")),
            g("How funds are placed", "positioning", cot("WTI crude oil"), cot("Natural gas")),
            g("What the markets price", "predictions", pm(r"WTI Crude|Hormuz traffic|Iranian blockade")),
            g("From orbit", "orbit", fire("permian"), fire("iraq"), fire("gulf_states")),
            g("What people are reading", "attention", wk("OIL"), wk("HORMUZ"), wk("OPEC"))]),
        "natgas": dict(title="Natural gas", kind="Commodities", tv="CAPITALCOM:NATURALGAS", co=POWER_CO,
                       cn="The power companies", rx=r"natural gas|\bLNG\b|\bgas prices?\b", mk=(["wti", "ust10y", "spx"], "commodities"), groups=[
            g("The power it feeds", "power", grid("US48", "Lower 48 grid"), grid("ERCO", "Texas grid"), grid("PJM", "Mid-Atlantic grid")),
            g("How funds are placed", "positioning", cot("Natural gas"), cot("WTI crude oil")),
            g("From orbit", "orbit", fire("permian"), fire("bakken"), fire("w_siberia")),
            g("What people are reading", "attention", wk("NATGAS"), wk("NORDSTREAM"))]),
        "gold": dict(title="Gold", kind="Commodities", tv="OANDA:XAUUSD", co=MINE_CO, cn="The miners", rx=r"\bgold\b|bullion",
                     mk=(["gold", "ust10y", "eurusd", "vix"], "commodities"), groups=[
            g("How funds are placed", "positioning", cot("Gold"), cot("Silver"), cot("US dollar index")),
            g("What people are reading", "attention", wk("GOLD"), wk("INFL"), wk("DEDOLLAR"), wk("USDEBT")),
            g("What the markets price", "predictions", pm(r"Fed decision in Dec|^CPI in|Recession this year", 3))]),
        "copper": dict(title="Copper", kind="Commodities", tv="CAPITALCOM:COPPER", co=MINE_CO, cn="The miners",
                       rx=r"copper|industrial metals", mk=(["spx", "ust10y", "eurusd"], "commodities"), groups=[
            g("How funds are placed", "positioning", cot("Copper"), cot("Gold")),
            g("What people are reading", "attention", wk("COPPER"), wk("T_EV"), wk("TARIFF"))]),
        "spx": dict(title="S&P 500", kind="Indices and rates", tv="FOREXCOM:SPXUSD", co=TECH_CO, cn="Its largest companies",
                    rx=r"S&P 500|\bequities\b|Wall Street", mk=(["spx", "ndx", "rut", "vix", "ust10y"], "equities"), groups=[
            g("How funds are placed", "positioning", cot("E-mini S&P 500"), cot("VIX"), short("SPY", "SPY, the S&P 500 fund")),
            g("What the markets price", "predictions", pm(r"S&P close price|S&P 500 Index be above|Recession this year|US real GDP growth in Q4|Fed decision in Dec")),
            g("What people are reading", "attention", wk("SPX"), wk("CRASH"), wk("REC"), wk("BUBBLE")),
            g("The economy, by the day", "power", lambda: D.flyers(), grid("US48", "Lower 48 grid"))]),
        "ndx": dict(title="Nasdaq 100", kind="Indices and rates", tv="FOREXCOM:NSXUSD", co=TECH_CO, cn="Its largest companies",
                    rx=r"nasdaq|\btech\b|\bAI\b", mk=(["ndx", "spx", "vix", "ust10y"], "equities"), groups=[
            g("How funds are placed", "positioning", cot("E-mini Nasdaq-100"), short("QQQ", "QQQ, the Nasdaq 100 fund"), short("NVDA", "Nvidia")),
            g("What the markets price", "predictions", pm(r"best AI model|achieve AGI|NVIDIA CEO|take control of any AI")),
            g("What people are reading", "attention", wk("NDX"), wk("T_AIBUB"), wk("T_AI"), wk("DOTCOM")),
            g("The power behind the data centres", "power", grid("PJM", "Mid-Atlantic grid, with northern Virginia"), grid("ERCO", "Texas grid"))]),
        "rates": dict(title="US rates and the Fed", kind="Indices and rates", tv="NASDAQ:TLT", tvn="TLT, the long Treasury fund (a price: it rises when yields fall)", co=BANK_CO, cn="The banks",
                      rx=r"\bFed\b|Treasur|yields?\b|FOMC|rate cut", mk=(["ust10y", "spx", "eurusd", "gold"], "rates"), groups=[
            g("What the markets price", "predictions", pm(r"Fed decision in|Fed funds rate after|Fed rate cuts|^CPI in|Core CPI in|Unemployment in", 6)),
            g("How funds are placed", "positioning", cot("10-year Treasury note"), cot("2-year Treasury note"), cot("Fed funds"), short("TLT", "TLT, the long Treasury fund")),
            g("What people are reading", "attention", wk("FED"), wk("FOMC"), wk("INFL"), wk("UST"), wk("CURVE"))]),
        "eurusd": dict(title="EUR/USD", kind="Indices and rates", tv="FX_IDC:EURUSD", co=BANK_CO, cn="The banks",
                       rx=r"\beuro\b|EUR/USD|\bdollar\b|\bECB\b", mk=(["eurusd", "ust10y", "sx5e", "gold"], "fx"), groups=[
            g("How funds are placed", "positioning", cot("Euro"), cot("US dollar index"), cot("Japanese yen"), cot("Swiss franc")),
            g("What the markets price", "predictions", pm(r"Fed decision in Dec|Fed decision in Jan", 3)),
            g("What people are reading", "attention", wk("EUR"), wk("USD"), wk("ECB"), wk("DXY"), wk("DEDOLLAR"))]),
        "bitcoin": dict(title="Bitcoin", kind="Indices and rates", tv="BITSTAMP:BTCUSD", co=COIN_CO, cn="The listed ways in",
                        rx=r"bitcoin|crypto|digital assets", mk=(["spx", "ndx", "gold", "vix"], "digital"), groups=[
            g("What the markets price", "predictions", pm(r"What price will Bitcoin hit in|Bitcoin above|Clarity Act")),
            g("How funds are placed", "positioning", cot("Bitcoin"), cot("Ether"), short("IBIT", "IBIT, the Bitcoin fund"), short("MSTR", "Strategy")),
            g("What people are reading", "attention", wk("BTC"), wk("CRYPTO"), wk("STABLE"), wk("ETH"))]),
        "hormuz": dict(title="Strait of Hormuz", kind="Straits and canals", tv="TVC:UKOIL", tvn="Brent crude, the price that moves with it",
                       co=OIL_CO, cn="The oil companies", rx=r"hormuz|iran|blockade|\boil\b", mk=(["wti", "gold", "spx"], "commodities"), groups=[
            g("On the water", "ships", sh("Strait of Hormuz")),
            g("What the markets price", "predictions", pm(r"Hormuz traffic|Iranian blockade|Iran ceasefire|Iran Effective Ceasefire|WTI Crude")),
            g("How funds are placed", "positioning", cot("WTI crude oil")),
            g("What people are reading", "attention", wk("HORMUZ"), wk("IRAN"), wk("OIL")),
            g("The other ways round", "ships", sh("Bab el-Mandeb Strait", "Bab el-Mandeb"), sh("Suez Canal"), sh("Cape of Good Hope")),
            g("From orbit", "orbit", fire("gulf_states"), fire("iraq"))]),
        "redsea": dict(title="Red Sea and Suez", kind="Straits and canals", tv="TVC:UKOIL", tvn="Brent crude, which sails this way",
                       co=SHIP_CO, cn="The carriers", rx=r"red sea|suez|houthi|shipping|freight", mk=(["wti", "sx5e", "spx"], "commodities"), groups=[
            g("On the water", "ships", sh("Bab el-Mandeb Strait", "Bab el-Mandeb"), sh("Suez Canal"), sh("Cape of Good Hope")),
            g("What people are reading", "attention", wk("REDSEA"), wk("SUEZ"), wk("BABEL")),
            g("How funds are placed", "positioning", cot("WTI crude oil"))]),
        "panama": dict(title="Panama Canal", kind="Straits and canals", tv="AMEX:SOYB", tvn="SOYB, a soybean fund: US grain sails this way", co=SHIP_CO, cn="The carriers",
                       rx=r"panama|shipping|freight|tariff", mk=(["spx", "wti", "eurusd"], "equities"), groups=[
            g("On the water", "ships", sh("Panama Canal"), sh("Magellan Strait"), sh("Yucatan Channel")),
            g("What people are reading", "attention", wk("PANAMA"), wk("TARIFF"), wk("TRADEWAR")),
            g("How funds are placed", "positioning", cot("Corn"), cot("Soybeans"))]),
        "taiwan": dict(title="Taiwan Strait", kind="Straits and canals", tv="NYSE:TSM", tvn="TSMC", co=CHIP_CO, cn="The chip makers",
                       rx=r"taiwan|TSMC|\bchips?\b|semiconductor", mk=(["ndx", "nky", "spx", "vix"], "equities"), news="TSM", groups=[
            g("On the water", "ships", sh("Taiwan Strait"), sh("Luzon Strait"), sh("Korea Strait")),
            g("What the markets price", "predictions", pm(r"Taipei Mayor Election Winner|Taiwanese Local Elections", 2)),
            g("What people are reading", "attention", wk("TWSTRAIT"), wk("TAIWAN"), wk("CHIPS"), wk("TSM")),
            g("How funds are placed", "positioning", cot("E-mini Nasdaq-100"), short("TSM", "TSMC"))]),
        "malacca": dict(title="Strait of Malacca", kind="Straits and canals", tv="TVC:UKOIL", tvn="Brent crude, which sails this way",
                        co=SHIP_CO, cn="The carriers", rx=r"malacca|singapore|south china sea|shipping", mk=(["wti", "nky", "spx"], "commodities"), groups=[
            g("On the water", "ships", sh("Malacca Strait"), sh("Sunda Strait"), sh("Lombok Strait")),
            g("What people are reading", "attention", wk("MALACCA"), wk("SCS"))]),
    }

    def company(tk, name, x, peers, cn, themes, extra, rx, sec="equities"):
        S[tk.lower()] = dict(title=name, kind="Companies", tv=f"{x}:{tk}", co=peers, cn=cn, rx=rx, news=tk,
                             mk=(["ndx", "spx", "vix", "ust10y"] if sec == "equities" else ["wti", "spx", "ust10y"], sec), groups=[
            g("What people are reading", "attention", wk(tk), *[wk(t) for t in themes]),
            g("How funds are placed", "positioning", short(tk, name), *extra[0]),
            g("What the markets price", "predictions", pm(extra[1], 3)), *extra[2]])

    chips = lambda tk: ([cot("E-mini Nasdaq-100")], (r"NVIDIA|" if tk == "NVDA" else "") + r"H100 average rental price in Dec|best AI model", [
        g("The power behind the data centres", "power", grid("PJM", "Mid-Atlantic grid, with northern Virginia"), grid("ERCO", "Texas grid")),
        g("On the water", "ships", sh("Taiwan Strait"))])
    # Apple and Tesla run no cloud: no data-centre power, no AI contracts beside them.
    cloud = ("MSFT", "GOOGL", "AMZN", "META")
    tech = lambda tk: ([cot("E-mini Nasdaq-100")], r"best AI model|achieve AGI|take control of any AI" if tk in cloud else r"(?!)", [
        g("The power behind the data centres", "power", grid("PJM", "Mid-Atlantic grid, with northern Virginia"))] if tk in cloud else [])
    oils = lambda: ([cot("WTI crude oil")], r"WTI Crude|Hormuz traffic|Iranian blockade", [
        g("On the water", "ships", sh("Strait of Hormuz"), sh("Suez Canal")), g("From orbit", "orbit", fire("permian"), fire("gulf_states"))])
    for tk, name, x in CHIP_CO:
        company(tk, name, x, CHIP_CO, "The chip makers", ["T_AIBUB", "T_DC", "T_GPU"], chips(tk),
                rf"(?-i:\b{re.escape(name)}\b)|\bchips?\b|semiconductor")
    for tk, name, x in TECH_CO:
        company(tk, name, x, TECH_CO, "The largest companies", {"TSLA": ["T_EV", "T_ROBOT"], "AAPL": ["T_AI"]}.get(tk, ["T_AI", "T_AIBUB"]), tech(tk), rf"(?-i:\b{re.escape(name)}\b)|big tech|megacap")
    for tk, name, x in OIL_CO:
        company(tk, name, x, OIL_CO, "The oil companies", ["OIL", "OPEC"], oils(), rf"(?-i:\b{re.escape(name)}\b)|\boil\b|crude", "commodities")
    return S


# What a page or a screen holds, to the subject it opens: a TradingView symbol (tv:), a chokepoint (cp:), a
# futures contract (cot:), a followed Wikipedia subject (wk:). Tickers (tk:) and the screens' own subjects follow.
FROM = {
    "tv:TVC:UKOIL": "oil", "tv:TVC:USOIL": "oil", "tv:OANDA:XAUUSD": "gold", "tv:FOREXCOM:SPXUSD": "spx",
    "tv:FOREXCOM:NSXUSD": "ndx", "tv:FX_IDC:EURUSD": "eurusd", "tv:BITSTAMP:BTCUSD": "bitcoin", "tv:CAPITALCOM:NATURALGAS": "natgas",
    "tv:CAPITALCOM:COPPER": "copper",
    "cp:Strait of Hormuz": "hormuz", "cp:Bab el-Mandeb Strait": "redsea", "cp:Suez Canal": "redsea",
    "cp:Cape of Good Hope": "redsea", "cp:Panama Canal": "panama", "cp:Taiwan Strait": "taiwan",
    "cp:Luzon Strait": "taiwan", "cp:Malacca Strait": "malacca", "cp:Sunda Strait": "malacca", "cp:Lombok Strait": "malacca",
    "cot:WTI crude oil": "oil", "cot:Natural gas": "natgas", "cot:Gold": "gold", "cot:Silver": "gold", "cot:Copper": "copper",
    "cot:E-mini S&P 500": "spx", "cot:VIX": "spx", "cot:E-mini Russell 2000": "spx", "cot:E-mini Nasdaq-100": "ndx",
    "cot:2-year Treasury note": "rates", "cot:5-year Treasury note": "rates", "cot:10-year Treasury note": "rates",
    "cot:Treasury bond": "rates", "cot:Fed funds": "rates", "cot:Euro": "eurusd", "cot:US dollar index": "eurusd",
    "cot:Bitcoin": "bitcoin", "cot:Ether": "bitcoin",
    "wk:OIL": "oil", "wk:BRENT": "oil", "wk:OPEC": "oil", "wk:NATGAS": "natgas", "wk:GOLD": "gold", "wk:COPPER": "copper",
    "wk:SPX": "spx", "wk:NDX": "ndx", "wk:FED": "rates", "wk:FOMC": "rates", "wk:UST": "rates", "wk:EUR": "eurusd",
    "wk:USD": "eurusd", "wk:DXY": "eurusd", "wk:BTC": "bitcoin", "wk:CRYPTO": "bitcoin", "wk:HORMUZ": "hormuz",
    "wk:IRAN": "hormuz", "wk:REDSEA": "redsea", "wk:SUEZ": "redsea", "wk:BABEL": "redsea", "wk:PANAMA": "panama",
    "wk:TWSTRAIT": "taiwan", "wk:TAIWAN": "taiwan", "wk:MALACCA": "malacca",
    # the subject each screen opens on when nothing mapped is chosen in it
    "page:ships": "hormuz", "page:jets": "spx", "page:orbit": "oil", "page:attention": "nvda", "page:predictions": "rates",
    "page:positioning": "eurusd", "page:insiders": "nvda", "page:power": "natgas",
}


def build(site):
    D, W = Data(site), Words(site)
    if not D.any:
        return None
    subs, dates = {}, []
    for key, s in subjects(D).items():
        groups = [x for x in s["groups"] if x["rows"]]
        if not groups:
            continue
        co = rows(*[(lambda c=c: D.company(*c)) for c in s["co"]])
        keys, sec = s["mk"]
        subs[key] = {"title": s["title"], "kind": s["kind"], "tv": s["tv"], "tvn": s.get("tvn"), "groups": groups, "co": co,
                     "cn": s["cn"], "res": W.research(s["rx"]), "mk": W.markets(keys, sec), "news": s.get("news")}
        dates += [r["d"] for x in groups for r in x["rows"]]
    if not subs:
        return None
    frm = {k: v for k, v in FROM.items() if v in subs}
    for key, s in subs.items():
        if s["kind"] == "Companies":
            frm["tk:" + key.upper()] = frm["wk:" + key.upper()] = frm["tv:" + s["tv"]] = key
    return {"asof": max(dates), "api": site.PROFILE_API, "subjects": subs, "from": frm}


def write(site):
    """hedge-fund-data/cx.js beside the group's pages (a script, as the screens' own figures are: the site
    publishes no data files). Returns its version for the address, or None when there is nothing to write."""
    data = build(site)
    out = site.OUT / GROUP / "cx.js"
    if not data:
        out.unlink(missing_ok=True)
        return None
    raw = ("window.ANDRA_CX=" + json.dumps(data, separators=(",", ":"), ensure_ascii=False) + ";\n").encode("utf-8")
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_bytes(raw)
    return hashlib.sha1(raw).hexdigest()[:10]
