"""Live Markets (live-markets/): prices as they trade, on the site's own chart, heatmap and tables (owner, 22 Dec 2026:
no more of TradingView's widgets; the design is the third mock of docs/proposals/live-markets-own.html).

The page opens on the prices of the last deploy (tools/live_page_data.py) and assets/live-markets.js keeps what is in
view fresh through the site's API, which asks Yahoo Finance (worker/src/markets.js). The fixed symbols are in
data/live_markets.json. The reader's browser talks to no other site.
"""
import live_page_data


def pages(site):
    v = live_page_data.write(site)
    css = f'\n<link rel="stylesheet" href="../assets/live.css?v={site.ver("live.css")}"><link rel="stylesheet" href="../assets/connections.css?v={site.ver("connections.css")}">'
    # the prices' own files, beside the page: read before the scripts that draw them
    files = (f'<script src="../live-markets/data.js?v={v[0]}" defer></script>' + (f'<script src="../live-markets/map.js?v={v[1]}" defer></script>' if v[1] else "")) if v else ""
    chips = lambda i, label: f'<div class="lv-c" id="{i}" role="group" aria-label="{label}"></div>'
    body = f"""<main id="main" class="page lv" data-live-api="{site.esc(site.PROFILE_API)}">
  {live_page_data.tape_html(site, "tape")}
  <div class="wrap">
    <header class="lv-head"><h1 class="page__title">Live Markets</h1></header>
    <noscript><p class="lv-src">Live Markets needs JavaScript: its prices and charts are drawn in your browser.</p></noscript>
    <p class="lv-src" id="lv-off" hidden>There are no prices to show now. They come back with the next update of the site.</p>
    <div class="lv-minis" id="minis"></div>
    <section class="tm" aria-label="Chart">
      <div class="tm-h"><div class="sy" id="sy"></div><form class="tm-find" id="find" role="search"><input type="search" role="combobox" aria-label="Search any symbol" aria-expanded="false" aria-controls="find-l" aria-autocomplete="list" placeholder="Search any symbol or company" autocomplete="off" spellcheck="false" maxlength="40"><ul id="find-l" role="listbox" aria-label="Symbols" hidden></ul></form></div>
      <div class="tm-top"><div class="g" id="tf" role="group" aria-label="Candle length"></div><div class="g" id="ty" role="group" aria-label="Kind of chart"></div>
        <div class="g" id="ind" role="group" aria-label="Indicators"></div><div class="g" id="cmp" role="group" aria-label="Compare"></div></div>
      <div class="tm-body"><div class="tm-tools" id="tools" role="group" aria-label="Drawing tools"></div><div id="chart"></div><div class="tm-w" id="wl" role="group" aria-label="Watchlist"></div></div>
      <div class="tm-f"><div id="rng" role="group" aria-label="Range"></div><span>Click the chart, then the wheel zooms; drag to move</span></div>
    </section>
    <p class="d" id="at" role="status" style="margin-top:10px"></p>
    <section class="lv-s cx cx-root" data-cx-inline aria-label="Connections: what the rest of Andra Markets shows about the symbol in the chart" hidden></section>
    <section class="lv-s" id="heat-s" aria-labelledby="heat-t"><div class="lv-h"><h2 id="heat-t">Heatmap</h2>{chips("hc", "Market shown in the heatmap")}</div>
      <p class="d lv-hn" id="hn"></p><div id="heat" role="group" aria-label="Heatmap"></div><div class="lh-key" id="key" aria-hidden="true"></div></section>
    <div class="lv-2">
      <section class="lv-s" aria-labelledby="mv-t"><div class="lv-h"><h2 id="mv-t">Movers</h2>{chips("mc", "Movers shown")}</div><table class="lv-t" id="mv" aria-labelledby="mv-t"></table></section>
      <section class="lv-s" id="news" aria-labelledby="nw-t"><div class="lv-h"><h2 id="nw-t">News</h2>{chips("nc", "Headlines shown")}</div><div class="lv-nw" id="nw"></div></section>
    </div>
    <section class="lv-s" aria-labelledby="qt-t"><div class="lv-h"><h2 id="qt-t">Quotes</h2>{chips("qc", "Market of the quotes")}</div><div class="lv-scroll"><table class="lv-t" id="qt" aria-labelledby="qt-t"></table></div></section>
    <div class="lv-2">
      <section class="lv-s" id="eco" aria-labelledby="wc-t"><div class="lv-h"><h2 id="wc-t">World economy</h2>{chips("wc", "Measure on the map")}</div><svg class="lv-map" id="map" viewBox="0 0 720 310" role="img" aria-label="World map"></svg><p class="d" id="wn" style="margin-top:8px"></p></section>
      <section class="lv-s" id="fx-s" aria-labelledby="fx-t"><div class="lv-h"><h2 id="fx-t">Currencies</h2><p class="d">Row against column, change on the day</p></div><div class="lv-scroll"><table class="lv-fx" id="fx" aria-labelledby="fx-t"></table></div></section>
    </div>
    <section class="lv-s" aria-labelledby="sc-t"><div class="lv-h"><h2 id="sc-t">Screener</h2>{chips("sc", "Market shown in the screener")}</div>{chips("ss", "Sector shown in the screener")}
      <div class="lv-scroll"><table class="lv-t" id="scr" aria-labelledby="sc-t"></table></div><button type="button" class="lv-more" id="more" hidden></button></section>
    <p class="lv-src">Prices, candles and headlines: Yahoo Finance. Coins by market value: CoinGecko. Economies: the sources named in <a class="link" href="../world/">World markets</a>. Company names, sectors and values: <a class="link" href="../companies/">Companies</a>. Some markets are delayed, and a price can be late or wrong: check it before you act on it. For information only, not investment advice.</p>
  </div>
</main>"""
    # companies/go/?x=EXCHANGE&s=SYMBOL: where a company in Connections lands (assets/company-go.js sends it on to its page).
    # It takes part in the move between pages, with its words held back for a moment (owner, 7 Dec 2026): the header stays
    # and the company's page rises, as one move; the words show only if the page is still here after 1.5s.
    go = site.shell(
        title="Opening the company: Andra Markets", desc="Opening the company's page.",
        body='<main id="main" class="page"><div class="wrap"><header class="page__head">'
             '<h1 class="page__title">Companies</h1><p class="lede">Opening the company. If nothing happens, go to '
             '<a class="link" href="../">Companies</a>.</p></header></div></main>',
        home="../../", base="../../", path="companies/go/", scripts=("search-index.js", "company-go.js"),
        head="\n<style>main{visibility:hidden;animation:go-show 0s 1.5s forwards}"
             "@keyframes go-show{to{visibility:visible}}</style>",
        index=False)
    return {"companies/go/": go, "live-markets/": site.shell(
        title="Live Markets: Andra Markets",
        desc="Live prices for indices, shares, currencies, commodities, bonds and crypto: a chart for any symbol, a heatmap "
             "of the companies, movers, headlines and a screener.",
        body=body, home="../", base="../", path="live-markets/", scripts=("live-core.js", "live-map.js", "live-chart.js", "live-markets.js", "connections.js"),
        head=css + files)}
