"""Writes data/filings/universe.json: who the Filing Analyzer reads.

- The 100 largest S&P 500 companies by weight in State Street's SPY holdings
  (one per company: GOOGL and GOOG are one filer), plus Intel, the test case.
- Eight large foreign filers that file a 20-F.
- The large investment managers whose 13F holdings reports the analyzer reads.

Run by hand (or by the weekly workflow with --refresh) when the list should move:
    python3 scripts/filings/universe.py
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools"))
sys.path.insert(0, str(Path(__file__).resolve().parent))
from edgar import Edgar  # noqa: E402

OUT = ROOT / "data" / "filings" / "universe.json"
TOP_N = 100
ALWAYS = ["INTC"]  # the acceptance test filing: Intel's 10-K for fiscal 2025
FOREIGN = ["TSM", "ASML", "TM", "NVO", "SAP", "SHEL", "SONY", "BABA"]
# Investment managers (CIK, short name). Checked against EDGAR on 3 Dec 2026.
FUNDS = [
    (1067983, "Berkshire Hathaway"), (2012383, "BlackRock"), (93751, "State Street"),
    (1350694, "Bridgewater Associates"), (1037389, "Renaissance Technologies"),
    (1423053, "Citadel Advisors"), (1009207, "D. E. Shaw"), (1029160, "Soros Fund Management"),
    (1336528, "Pershing Square"), (1656456, "Appaloosa"), (1040273, "Third Point"),
    (1167483, "Tiger Global"), (1536411, "Duquesne Family Office"), (1061768, "Baupost Group"),
    (1791786, "Elliott Investment Management"), (1135730, "Coatue Management"),
    (1103804, "Viking Global Investors"), (1697748, "ARK Investment Management"),
    # Vanguard Group files only a 13F notice since 2026; its two advisers report the holdings.
    (2100119, "Vanguard Capital Management"), (2100121, "Vanguard Portfolio Management"),
]


def main():
    from company_data import spy_list
    sec = Edgar()
    tickers = sec.json("https://www.sec.gov/files/company_tickers.json")
    by_ticker = {v["ticker"].upper(): v for v in tickers.values()}

    def find(sym):
        return by_ticker.get(sym.replace(".", "-").upper())

    companies, seen = [], set()
    for row in spy_list():  # in weight order
        if len(companies) >= TOP_N:
            break
        hit = find(row["symbol"])
        if not hit or hit["cik_str"] in seen:
            continue
        seen.add(hit["cik_str"])
        companies.append({"ticker": row["symbol"].replace(".", "-"), "cik": hit["cik_str"], "name": hit["title"],
                          "kind": "company", "group": "sp500", "rank": len(companies) + 1})
    for sym in ALWAYS:
        hit = find(sym)
        if hit and hit["cik_str"] not in seen:
            seen.add(hit["cik_str"])
            companies.append({"ticker": sym, "cik": hit["cik_str"], "name": hit["title"], "kind": "company", "group": "sp500"})
    for sym in FOREIGN:
        hit = find(sym)
        if not hit:
            print(f"{sym}: not in the SEC ticker list", file=sys.stderr)
            continue
        companies.append({"ticker": sym, "cik": hit["cik_str"], "name": hit["title"], "kind": "company", "group": "foreign"})
    funds = [{"ticker": "F" + str(cik), "cik": cik, "name": name, "kind": "fund", "group": "13f"} for cik, name in FUNDS]
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps({"companies": companies, "funds": funds}, indent=1) + "\n")
    print(f"{len(companies)} companies, {len(funds)} managers -> {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
