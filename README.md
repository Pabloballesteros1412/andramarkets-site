# Andra Markets

The Andra Markets website: a markets research platform with dashboards, quant
tools, an economic calendar, a daily close note, a research library, interview prep and explainers.

- `assets/`: stylesheets, scripts, self-hosted font, brand mark.
- `assets/theme.css`: the new look (11 Nov 2026), loaded after `site.css` on every inner page: one dark theme, Inter, no boxes (DESIGN.md).
- `assets/space.webp`, `tools/make_space.py`: the ground of every inner page (black space, faint cloud, stars; 13 Nov 2026), set in `theme.css`. `assets/space-cloud.webp`, `space-stars-far.webp` and `space-stars-near.webp` are the same space in three depths, which `assets/space.js` (loaded by every page, the homepage included) moves a little with the pointer and the scroll. The script draws all four; run it by hand and commit the results.
- `assets/home.css`, `assets/home-scenes.css`, `assets/home.js`, `assets/home-noscript.css`, `assets/home/`: the homepage (30 Dec 2026, redrawn 1 Jan 2027), which loads neither `site.css` nor `site.js`: six scenes on one stage that fade into one another (1 Jan 2027: after the cover, words and one figure of light each). `assets/home/` holds the cover's Earth, the horse and the figures (`fig-*.webp`; `-s`: the smaller copies phones get). `assets/home-forum.js` (the Forum's screen until then) is no longer loaded.
- `assets/fonts/inter-latin.woff2`: Inter (SIL OFL 1.1, `OFL-Inter.txt`).
- `docs/gallop-frames/`: five engraved gallop poses supplied by the owner for a homepage idea that was not used.
- `tools/build_site.py`: generates every page from one shell. Edit markup here, except for the section pages added on 1 Nov 2026, which each live in their own module, `tools/page_<name>.py` (`pages(site)` returns their HTML; `site` is build_site itself, for its shell and helpers). It also writes `assets/search-index.js` (the header search index, not committed).
- `tools/page_live_markets.py`, `assets/live-markets.js`, `assets/live-core.js`, `assets/live-chart.js`, `assets/live-map.js`, `assets/live.css`: Live Markets (`live-markets/`), the homepage's tape, Crypto's live charts and map and the chart in Connections, drawn by the site itself (owner, 22 Dec 2026, in place of TradingView's widgets). The symbols of the tape, the minis, the watchlist and the quotes table, with the other names the search finds them by, are in `data/live_markets.json`: to add or remove one, edit that file only. Prices have two sources of the same figures, both Yahoo Finance, whose terms do not grant redistribution (put to the owner, who chose it): `tools/live_data.py` takes every symbol at each deploy (`.cache/live/live.json`; `tools/live_page_data.py` writes from it `live-markets/data.js`, `candles.js` and `map.js`), and the Worker (`worker/src/markets.js`: `/spark`, `/candles`, `/find`, `/movers`, `/headlines`, cached a minute or more at the edge) gives the open page fresh ones once a minute. To change the source, change those two files. If the Worker does not answer, the pages keep the deploy's prices and say so. Logos are sheets in `assets/logos/`, indexed in `data/logo_sheets.json`: run `node tools/logos_js/sheets.js` when companies join. A company clicked in the heatmap opens its page in Companies.
- `tools/check_site.py`: run after the build, at every deploy. It fails the deploy if a close note page came out without a section its note has, or the homepage's bar lacks a group of the menu, so the live site keeps its last good version.
- `tools/minify/`: esbuild, pinned with its integrity hashes, which the deploy uses to minify the published copy of `assets/*.js` and `assets/*.css` (about a quarter less to download). The files in `assets/` stay as written: edit those, never the published copy.
- `tools/import_notes.py`, `tools/nyse.py`: import the daily close notes (below).
- `tools/dashboard_data.py`: fetches the dashboard figures at deploy time (below).
- `tools/company_data.py`: fetches the figures behind the company pages (the calendar's 3,000: the S&P 1500, the STOXX Europe 600, and the 900 largest in the six Asian markets) at deploy time, into `.cache/companies/`.
- `tools/calendar_data.py`: fetches the calendar at deploy time (below).
- `tools/world_data.py`: fetches the World markets figures at deploy time (below).
- `assets/world.js`: the World markets comparison radar.
- `tools/page_market_map.py`, `assets/market-map.js`, `assets/market-map.css`, `data/market-map/`: Market Map (`market-map/`), over the MapLibre copy in `assets/hf/vendor/`.
- `tools/cams_data.py` (in `hedgefund-data.yml`), `data/market-map/cams.json`: where the Market Map's cameras are. Public traffic cameras need no key; Windy's webcams need the free `WINDY_API_KEY` secret and are left out without it; the live streams on YouTube are placed by hand in `cams.json` and one YouTube no longer lets be embedded is dropped at the next run.
- `tools/events_data.py`, `tools/map_alerts.py` (in `hedgefund-data.yml`): the earthquakes, storms and volcanoes of the Market Map, and the alerts to the readers who follow a place (below, Market Map alerts).
- `tools/ships_data.py`, `.github/workflows/hedgefund-data.yml`: Hedge Fund Data, Ships: IMF PortWatch chokepoint transits and a sample of the global AIS stream (Open Waters AIS, secret `OPENWATERS_API_KEY`; without it aisstream.io, secret `AISSTREAM_API_KEY`, which closes on 31 December 2026) every 30 minutes, into the Actions cache (`.cache/hf/`). No page reads it yet.
- `tools/traffic_data.py` (same workflow, once a day): the world's ship traffic of one day behind Ships, from Global Fishing Watch (secret `GFW_API_TOKEN`), into `.cache/hf/traffic.json`; the build writes it to `hedge-fund-data/ships/traffic.js`. Its licence is CC BY-NC 4.0: before the site charges or carries advertising, ask them or drop the layer.
- `tools/predictions_data.py`, `tools/jets_data.py`: Hedge Fund Data, Prediction markets (Polymarket and Kalshi, no key) and Jets (OpenSky, secrets `OPENSKY_CLIENT_ID` and `OPENSKY_CLIENT_SECRET`: every aircraft heard, the business jets among them by type, and the airfields they gather at; no owner or operator is kept), run by the same workflow into `.cache/hf/`.
- `tools/positioning_data.py`, `tools/contracts_data.py`: Hedge Fund Data, Positioning (CFTC Commitments of Traders for 27 futures, FINRA daily short sale volume) and Government contracts (USAspending contract actions of $10 million or more, with the listed contractor behind each), no keys, same workflow.
- `tools/page_hedgefund.py`, `tools/hf/`, `assets/hf/`: the Hedge Fund Data pages (`hedge-fund-data/`): eight full-screen sections built from `.cache/hf/`, each with its figures beside it as `data.js` (the site publishes no data files). The three maps use MapLibre GL JS 4.7.1, self-hosted in `assets/hf/vendor/` (BSD 3-Clause, licence beside it); their basemap is Esri World Imagery when the build has the secret `ARCGIS_API_KEY` and NASA Blue Marble when it has not, and only those hosts are opened in those pages' Content Security Policy. See DESIGN.md, Hedge Fund Data.
- `tools/connections.py`, `assets/connections.js`, `assets/connections.css`: Connections: for a subject, what the rest of the site shows about it, as a section under the chart on Live Markets and a panel on each Hedge Fund Data screen. The build writes `hedge-fund-data/cx.js` from `.cache/hf/`, the close notes and the library; the subjects and their measures are the hand-written map in `tools/connections.py`.
- `tools/attention_data.py`, `tools/power_data.py`: Hedge Fund Data, Attention (Wikipedia page views for 287 companies and subjects in thirteen groups, daily; a renamed article is counted under both of its titles) and Power and passengers (EIA daily demand for ten grids over three years and hourly for the lower 48, secret `EIA_API_KEY`; TSA checkpoint numbers, this year and the three before it), same workflow.
- `tools/insiders_data.py`, `tools/orbit_data.py`: Hedge Fund Data, Insiders (SEC Form 4 open-market purchases and sales with the insider's role, never the name, and cluster buys; secret `SEC_CONTACT_EMAIL`) and From orbit (NASA FIRMS heat anomalies in 16 regions that matter to markets, secret `NASA_FIRMS_MAP_KEY`; night lights from NASA GIBS, no key), same workflow. Without its secret each skips quietly.
- `tools/nightlights_data.py`: Hedge Fund Data, night lights: NASA Black Marble monthly radiance (VNP46A3) over 13 places, from LAADS with the secret `NASA_EARTHDATA_TOKEN`; the product's licence must be accepted once on the LAADS site by the token's owner.
- `tools/fx_data.py`: fetches the daily FX analyses and the FX pairs table at deploy time (below).
- `tools/strip_data.py`: fetches the homepage market strip (the tape) every 15 minutes in US hours (below).
- `tools/fedrates_data.py`, `assets/fedrates.js`: the Fed & Rates section (`fed-rates/`): fetches its figures at deploy time and every 15 minutes in US hours (below), and draws its charts.
- `data/path_to_wall_street.json`, `assets/careers.js`: Break into Wall Street (`break-into-wall-street/`), the careers guide.
- `data/recruiting_calendar.json`, `assets/recruiting.js`: the recruiting calendar (`recruiting-calendar/`; it was part of the guide until 1 Nov 2026 and its old address redirects), kept by hand (below).
- `tools/page_firms.py`, `assets/firms.js`: Firms (`firms/`), a directory built from `data/recruiting_calendar.json`.
- `tools/page_application_tracker.py`, `assets/tracker.js`: the Application tracker (`application-tracker/`); the reader's entries stay in localStorage (`andra-tracker`).
- `data/technicals/<topic>.json`, `assets/technicals.js`: its nine technical preparation pages (`break-into-wall-street/technicals/<topic>/`): what to know, a worked example, practice cards, common mistakes. Edit the guide's text in the data file and update its `reviewed` date.
- `data/reports/`: the weekly reviews and research in the Research Library (`research/`): `index.json` plus one PDF per report in `pdf/`, published as it is at `research/pdf/`. A PDF dropped in `data/reports/inbox/` is published on its own by `.github/workflows/publish-reports.yml` (`tools/publish_inbox.py`); `tools/import_report.py` adds one by hand. See `data/reports/README.md`.
- `data/interview_prep.json`: Markets Interview Prep (`interview-prep/`): the weekly block (`week`, rewritten each week) and the question bank.
- `tools/page_central_banks.py`, `tools/centralbanks_data.py`, `assets/centralbanks.js`: Central banks (`central-banks/`): the four policy rates and next meetings, fetched at deploy time (below).
- `tools/page_recession_watch.py`, `tools/recession_data.py`, `assets/recession.js`: Recession watch (`recession-watch/`): five indicators and NBER recessions from FRED, fetched at deploy time (below).
- `tools/page_chart_of_the_day.py`, `assets/chart-of-the-day.js`: Chart of the day (`chart-of-the-day/`), one chart per close note.
- `tools/page_market_history.py`, `assets/market-history.js`, `tools/history_data.py`: Market history (`market-history/`), its S&P 500 history fetched at deploy (below).
- `data/interview_simulator.json`, `assets/interview-sim.js`, `tools/page_interview_simulator.py`: the Interview simulator (`interview-simulator/`) and Your interviews (`account/interviews/`), with `assets/interview-core.js` (reports kept in the account, table `interview_reports` in `docs/interviews.sql`, or in the browser; the share card), `assets/your-interviews.js` and `assets/interview.css`: divisions (tracks) and their topics, lengths, same-question groups and the key points of each model answer, kept by hand. The build drops any key point whose words or figures are not in its answer and prints it, as it does key points for a question whose wording changed.
- `tools/legal_content.py`: the legal notice (`legal/`) and the privacy and cookies policy (`privacy/`).
- `assets/lab.js`: nine of the eleven Lab tools (`lab/`), which run entirely in the browser. The inputs that differ from a tool's defaults are kept in the URL fragment (`#yld=5&freq=1`), never sent to the server, so a link shares a setup.
- `assets/portfolio.js`: the tenth, the portfolio analyser (the eleventh is the Portfolio monitor, below) (`lab/portfolio-analyser/`): holdings entered as weights or dollar amounts, measured in US dollars in the browser. A setup that differs from the opening one is kept in the URL fragment (`#p=AAPL~18,MSFT~16&m=a`).
- `tools/page_split_screen.py`, `assets/split.js`, `assets/split.css`: Split screen (`split-screen/`): two to four whole sites at once, each in a frame that opens on the homepage. A page in one is marked `html.in-pane` by `THEME_BOOT`: its gear tells the page around it how many panes to show (`postMessage`, `assets/lang.js`), and it neither asks for cookies nor counts a visit. The number and sizes are kept in `localStorage` (`andra-split`), the pages in `sessionStorage` (`andra-split-pages`).
- `assets/gear.css`, `gear_menu()` in `tools/build_site.py`, `assets/lang.js`: the gear at the end of every bar, with the account, Contact, the languages and Split screen.
- `assets/fund.js`, `assets/fund.css`: Your fund (`simulators/your-fund/`): a paper long-short fund the reader runs, marked from the Lab's daily returns (below, Lab data). Its ledger is kept by the `store` object at the top of `fund.js`, today in the browser (`localStorage`, `andra-fund`); that object is the one place to change when funds move into accounts. A ledger from before 2 Dec 2026 still opens: the new fields (a stop, a target and a thesis on a position; a trigger on an order; the fund's own limits and the fees shown) are filled in with their defaults. The page shows each company with the logo its company page publishes (`co_logo()` in `build_site.py`).
- `assets/fed-night.js`, `assets/us-night.jpg`: the United States at night on Fed & Rates. A fragment
  shader casts each pixel's ray at the sphere from an orbit over the Gulf and reads the night lights
  (Solar System Scope, CC BY 4.0, from NASA imagery; credited on the page). A 2D canvas on top draws the
  Board and the twelve Reserve Banks, the arcs between them and the light on the arcs. Banks voting on
  the FOMC this year are brighter, by the committee's rotation; a click goes to the policy panel.
- `assets/front-planet.js`, `assets/mars.jpg`, `assets/jupiter.jpg`, `assets/moon.jpg`, `assets/neptune.jpg`: the planet of a group's front (Mars on `tools-map/`, the Moon on `research-map/`, Neptune on `careers/`, Jupiter on
  `markets/`), drawn by one WebGL shader from the planet's map (Solar System Scope, CC BY 4.0, from NASA imagery; credited in
  Data sources); the canvas's `data-planet` says where it stands and how it is lit. Without WebGL the page is its links.
- `assets/tools-front.js`, `assets/markets-front.js`, `assets/research-front.js` (a bell curve), `assets/careers-front.js` (a flight of steps): what stands in the middle of those fronts on wide screens, on a 2D canvas:
  the efficient frontier in light (Tools) and a price line in light (Markets, a drawing, not market data).
- `assets/front-point.js`: the point of light on those drawings, which the reader moves: while the pointer is over a drawing the point runs along its curve to the place nearest it, leaving a little dust, and goes home when the pointer leaves. Loaded before the drawing's own script.
- `assets/earth.js`, `assets/earth-geo.js`, `assets/earth-day.jpg`, `assets/earth-night.jpg`, `assets/earth-relief.jpg`: the Earth on the World markets page. A WebGL sphere textured with NASA's Blue Marble and Black Marble imagery (public domain; greyscale, 2048 by 1024) and a relief map, lit where it is day; the 50 markets' countries (Natural Earth outlines, public domain) are painted over it, coloured for their last session. A click on a country adds it to the comparison. Its data (`world_globe` in `tools/build_site.py`) comes from `tools/world_data.py`, which keeps each index's last move (`d1`) and a year of weekly returns (`wk`) beside the radar's figures. With no WebGL the section stays hidden.
- `assets/globe.js`: the globe on the Companies index: every company as a point on a turning sphere, joined to the companies it moves with; a click opens the company's page. Its ties are measured at build time (`globe_data` in `tools/build_site.py`) from the Lab's closes, weekly over 104 weeks.
- `assets/banks-map.js`: the map at the top of Central banks. It reads the page's table of every central bank the BIS follows (38) and draws each as a knot of light on the rim, tied to its region's knot in the middle, with its economy, policy rate and last move beside it; a bank that moved lately is brighter. Pointing at one shows its rises and cuts since 2015; a press goes to its row. `tools/centralbanks_data.py` reads the BIS series for every area.
- `assets/universe.js`: the Research Library (`research/`): a spiral galaxy made of coloured points of light whose brighter stars are the documents the site holds (the library's reports, the filings read by the Filing Analyzer and the close notes), in no sections; the points' places and colours are read from ESO's photograph of NGC 1232 (`assets/galaxy-ngc1232.webp`), which is never drawn. WebGL, no library. It reads `the data block in the page (`#uni-data`)`, which the build writes (`universe_docs` in `tools/build_site.py`); the page keeps a plain list of every document for readers without the picture. It also holds Your mind (hidden: a paid feature to come): a member saves documents and writes linked notes, kept in their account by the tables of `docs/mind.sql` (`mind_members`, `mind_items`, `mind_links`, row-level security; **not applied yet**); the page asks `mind_access()` and shows nothing of it unless the answer is yes.
- `data/terminal_survey.json`, `tools/page_terminal_survey.py`, `assets/terminal-survey.js`, `assets/terminal-survey.css`: the survey on the terminal's features (`terminal-features/`; below, Terminal features).
- `data/division_quiz.json`, `tools/page_division_test.py`, `assets/division-test.js`, `assets/division-test.css`: the Division test (`division-test/`), for signed-in readers; the result is saved in the account's Supabase Auth user data (`division_test`) and read back by `assets/account.js`.
- `tools/page_cv_builder.py`, `assets/cv-builder.js`, `assets/cv-builder.css`: the CV builder (`cv-builder/`), built from the sample CVs in `data/path_to_wall_street.json` (cv.templates); what the reader writes stays in localStorage (`andra-cv`) and the PDF is the browser's print.
- `assets/tools-map.js`: the Tools map (`tools-map/`), which replaced the six section pages (their addresses redirect to it). It lays the page's nested list of sections and tools out over a canvas: six section knots in a ring joined by ropes of fine strands, each section's tools hanging off it, light travelling along all of them. Sections can be dragged with a mouse or pen and their places are kept in the browser (`andra-tool-map`); on a narrow screen two fingers enlarge the map and one moves it; without the script the list stays a list. No page uses it now: the Markets, Research and Careers maps, which it also drew from their own lists, became fronts on 10 Dec 2026. An address that names a filter (`firms/#boutiques`) arrives with that filter chosen (`assets/site.js`).
- `assets/lens.js`: figures drawn as fields of fine lines on a canvas. The portfolio analyser uses its ring: the holdings round a circle, each pair joined by a band of strands as thick as their correlation.
- `tools/lab_data.py`: fetches the daily closes and dollar rates behind the Lab's portfolio analyser and risk and correlation tool at deploy time (below).
- `assets/terminal.js`, `assets/terminal.css`: the paper trading terminal behind the Trading Simulator, Trade the History and the Panic Test (`simulators/trading-simulator/`, `simulators/trade-the-history/`, `simulators/panic-test/`; DESIGN.md, The terminal). Its markup is `terminal_page()` in `tools/build_site.py`; `docs/proposals/trading-terminal.html` is the mock the owner approved, kept for reference with made-up prices.
- `assets/fed-game.js`, `assets/portfolio-game.js`, `tools/sim_data.py`, `tools/sim_content.py`: Guess the Fed and the Portfolio Builder, the Simulators' history fetched at deploy time and the historical episodes the games reveal (below).
- `assets/calendar.js`: the calendar's week tabs, filters and today mark.
- `assets/calendar-days.js`: the calendar page by day (`calendar/`): one week at a time as a strip of days, the chosen day as a list, one line of filters, and the countdown to the next event of high importance. `assets/calendar.js` now serves only the week pages, and `assets/calendar-next.js` no page.
- `assets/profile.js`, `worker/`: the live company data on the Companies pages (search, live price, news, analysts, other US companies) and the Cloudflare Worker it reads from (below).
- `tools/make_mark.py`: makes the transparent header and footer marks from `andra-horse.png`.
- `tools/make_horse_particles.py`: makes `assets/horse-particles.webp`, the horse the homepage forms from particles and then shows (from `andra-horse.png`).
- `data/notes/<date>.json`: one record per close note: its text and the ten
  closing levels for the tape. No PDF or facts file is ever stored here.
- `DESIGN.md`: the design system. Every page follows it.
- `PRODUCT.md`: product truth and brand commitments.
- `AGENT_FIXES.md`: known problems in the agent repo, to fix next.

The HTML pages (`index.html`, `methodology/`, `reports/`, `research/`, `interview-prep/`, `fed-rates/`, `break-into-wall-street/`, `sources/`, `legal/`, `privacy/`, `contact/`, `dashboards/`, `calendar/`) are generated at
deploy time and are not stored in the repo. Pushes to `main` deploy to GitHub
Pages via `.github/workflows/pages.yml`, which builds the pages and publishes
only `index.html`, `methodology/`, `reports/`, `dashboards/`, `calendar/` and `assets/`. To preview
locally: `python3 tools/build_site.py`.

## Publishing the close note

The agent in `Pabloballesteros1412/andramarkets` builds the note and uploads
its files as an Actions artifact. `.github/workflows/publish-notes.yml` in
this repo checks for new artifacts twice an hour from 20:00 to 02:59 UTC,
with a read-only token, and for each one:

- **publishes it** when it passes every check: it commits the note record
  (text and tape closes) to `main`, then deploys the site;
- **holds it in a pull request** titled "Held close note: <date>" when the
  date was not an NYSE trading day, is in the future, the run finished before
  that day's close, the figure check failed, the run was a demo, an
  instrument's print is from another session (`series_off_session` in the
  facts), or the note is incomplete (a section missing or cut short). Merge
  to publish, close to discard;
- **rejects it** when files are missing or broken. Nothing is published and
  the run fails, so GitHub emails you.

One note per date: the newest run that passes is published, and a newer run
that is held gets the pull request; other runs that day are superseded. If the
run behind a live note fails a check when re-checked, that note is taken down.

Each new daily note that is held gets its own pull request. Notes held while
re-checking runs an earlier import already saw (the first backfill, or after
`VERSION` changes in `tools/import_notes.py`) are collected in one "Backfill
review" pull request with a table of date, reason and agent run. To drop a
note there, delete its file in the pull request (**Files changed**, **...**,
**Delete file**), then merge to publish the rest.

Runs before 15 September 2026 saved no note text file. For those, the text is
read back from the report PDF (`tools/pdf_note.py`, checked against all 23
later runs: every field matched exactly) and always held for review.

The figure check result and edition come from the run's
`manifest_YYYYMMDD.json`. Runs from before the agent wrote one (22 October
2026) have them read from the PDF instead (a "Control note." means the check
failed).

The PDF is read only for those older checks and, for old runs, the text; it and the
full facts file are never committed (this repo is public) or offered on the
site. They stay in the agent's artifacts. To publish at once:
**Actions** → **Publish close notes** → **Run workflow**.

To take a note down: open `data/notes/<date>.json` in the web editor, change
`"published": true` to `"published": false`, commit. The site rebuilds without
it. Later runs for that date keep it down until you set it back to `true`.

Each note record keeps, besides the text, only the figures its page shows:
the ten tape closes, the Treasury curve, the risk score and breadth, and the
name, close and change of the instruments in the margin charts (sectors,
credit, FX, commodities, volatility, digital, global indices, the five biggest
gainers and losers). When the charts need new figures, `CHARTS_VERSION` in
`tools/import_notes.py` goes up and the next import run fills every note in
from its own artifact (while that artifact is still kept, 90 days).

Each December, add the next year's NYSE holidays to `tools/nyse.py`.
Until then, notes dated in that year are held for review.

### One-time setup (GitHub web UI)

**1. Create the read-only token**

1. Click your avatar (top right) → **Settings**.
2. Left sidebar, at the bottom: **Developer settings**.
3. **Personal access tokens** → **Fine-grained tokens** → **Generate new token**.
4. **Token name:** `andramarkets-site: read agent artifacts`.
5. **Resource owner:** `Pabloballesteros1412`.
6. **Expiration:** **Custom**, one year from today. Add a calendar reminder a
   week before it expires.
7. **Repository access:** **Only select repositories** → pick `andramarkets`
   (the agent repo, not the site).
8. **Permissions** → **Repository permissions** → **Actions** → **Read-only**,
   and **Contents** → **Read-only** (for the dashboards' archive). Leave
   everything else on **No access** (Metadata: Read-only is added
   automatically and is required).
9. **Generate token**, then **copy** it. GitHub shows it only once.

**2. Save it as a secret in this repo**

1. Open `andramarkets-site` → **Settings** (tab at the top of the repo).
2. Left sidebar: **Secrets and variables** → **Actions**.
3. **New repository secret**.
4. **Name:** `AGENT_ARTIFACTS_TOKEN`. **Secret:** paste the token.
5. **Add secret**.

**3. Let the workflow open pull requests for held notes**

1. `andramarkets-site` → **Settings** → left sidebar **Actions** → **General**.
2. Scroll to **Workflow permissions**.
3. Leave **Read repository contents and packages permissions** selected (the
   publish workflow asks for write access in its own file).
4. Tick **Allow GitHub Actions to create and approve pull requests**.
5. **Save**.

**4. Run it once**

**Actions** tab → **Publish close notes** (left list) → **Run workflow** →
**Run workflow**. The first run imports every note from the last 90 days.
Held ones appear under **Pull requests**.

When the token expires the run fails and GitHub emails you: repeat step 1,
then in step 2 open the existing secret and **Update** it.

## Dashboard data

`.github/workflows/pages.yml` runs `tools/dashboard_data.py` before each
build, and at 11:17 UTC on weekdays so the tiles refresh without a new note.
It writes `.cache/dashboards/tiles.json`: for each dashboard the figures its
tile draws, the history its page (`dashboards/<slug>/`) draws, its source and
its as-of date. The file is kept between runs in the
Actions cache, never committed or published.

| Dashboard | Source | As of |
|---|---|---|
| Sector heatmap, FX majors | Yahoo Finance: sector ETFs, spot FX; changes over 1D to 1Y | Latest close |
| Volatility term structure | Cboe VIX9D, VIX, VIX3M, VIX6M via Yahoo Finance, against 5 sessions before | Latest close |
| Global indices | Yahoo Finance, each at its own latest local close | Newest of those closes |
| Commodities | WTI and gold front-month futures via Yahoo Finance, rebased to 100 | Latest settled session |
| Credit spreads | ICE BofA US high yield and corporate OAS via FRED | Latest observation |
| Inflation and labour | BLS CPI (year on year) and payrolls via FRED | Latest month |
| Cross-asset correlation | 60 sessions of daily returns: S&P 500, TLT, dollar index, WTI, gold, Yahoo Finance | Last session |
| Watchlist breadth | Agent archive: advancers less decliners across the Andra Markets watchlist of US large caps, every published session | Newest published session |

Each dashboard page carries more than its tile: two years of history (five
for inflation), so it can compare with any date in that span, and series
that start switched off: SPY beside the sectors; twelve more indices; ten
more currencies and the dollar index; VIX 1-day, VVIX and the 1M less 3M
slope; Brent, natural gas, silver, copper, platinum, corn and wheat; BBB,
BB, CCC, euro high yield and EM corporate spreads (FRED); core CPI, PCE and
core PCE, and the unemployment rate (FRED); Nasdaq 100, Euro Stoxx 50, HYG,
the euro, copper and bitcoin in the correlation matrix. An extra series that
fails is left off its page; the tile keeps working.

The earnings season tracker is not on the site: there is no reliable free
source of beats and misses. Market-wide breadth has no free source either, so
the breadth tile is labelled as the watchlist's.

From the archive, only the facts of the run behind each published note on an
NYSE trading day are read, never a series the facts flag as not yet published
or from another session, and the full facts file is never written to disk.
Reading the archive releases needs **Contents: Read-only** on the agent repo
in `AGENT_ARTIFACTS_TOKEN` (step 1 below, in addition to Actions). When a
source fails, the tile keeps its last figures and their date; a tile that
has no figures yet shows its source and "Data pending", never a stand-in chart. Neither stops the deploy.

The Treasury curve and the fed funds futures path are in Fed & Rates
(below); the old Yield curve and Fed path addresses redirect there.

## Fed & Rates data

`tools/fedrates_data.py` writes `.cache/fedrates/fedrates.json`, one block
per panel of `fed-rates/`, each with its own source, as-of date and fetch
time. Like every cache, it is kept between runs in the Actions cache and
never committed or published: the page carries its figures inline.

| Block | Source | Refreshed |
|---|---|---|
| Treasury curve, 1M to 30Y (now, the day before, 1W, 1M, 1Y) | US Treasury daily par yield curve CSV; FRED DGS1MO to DGS30 as backup | Every full deploy, including 23:37 UTC on weekdays, after the Treasury posts the day's curve |
| Intraday yields (3M, 5Y, 10Y, 30Y) | Cboe yield indices `^IRX`, `^FVX`, `^TNX`, `^TYX` via Yahoo Finance, delayed; shown only while newer than the official curve | Every 15 minutes while the NYSE is open |
| 2s10s, 3m10y since 1976 and 1982 | FRED `T10Y2Y`, `T10Y3M`; the latest day from the Treasury curve | Full deploys |
| Target range, effective rate | FRED `DFEDTARU`, `DFEDTARL`, `EFFR` | Full deploys |
| FOMC calendar | federalreserve.gov (`fomc_meetings` in `tools/calendar_data.py`); projections at the March, June, September and December meetings | Full deploys |
| Meeting probabilities and expected path | CBOT 30-day fed funds futures (`ZQ`) via Yahoo Finance, delayed about 10 minutes; the path as priced a month ago from settlements | Every 15 minutes while the NYSE is open |
| Fed funds, CPI and core PCE (year on year), unemployment since 1960 | FRED `FEDFUNDS`, `CPIAUCSL`, `PCEPILFE`, `UNRATE` | Full deploys |
| 10Y real yield, 5Y and 10Y breakevens, 5y5y | FRED `DFII10`, `T5YIE`, `T10YIE`, `T5YIFR`; the latest 10Y real yield from the Treasury real yield curve | Full deploys |

The market strip refresh (`strip_only`) runs `tools/fedrates_data.py --fast`:
only the futures, the probabilities and the intraday yields. Meeting
probabilities follow the method CME Group publishes for FedWatch (each
contract settles on its month's average effective rate; the days before a
decision are taken out; a month with no meeting anchors the next). Daily
series older than two years are kept one point a week. A block whose source
fails keeps its last copy and date; one never fetched shows "Data pending".
SOFR futures are not used: there is no free source.

## Recruiting calendar

`data/recruiting_calendar.json` holds one row per US programme: firm, firm
type, programme, kind, cycle, divisions, locations, status, dates or
windows, the URL where students apply, the source of the dates, the day
they were checked and `verified`. There is no free feed of firms' recruiting
dates and the trackers' terms forbid reuse, so it is kept by hand:

- **confirmed:** `opens` and `closes` as the firm states them on its careers
  site or in the posting.
- **expected:** `opens_window` and `closes_window` ("Jan 2027 to Mar 2027")
  from the previous cycle, with `basis` saying what that rests on and
  `confidence`.
- **rolling:** the firm reviews applications as they arrive.
- **unknown:** nothing reliable yet; the row keeps its URL.

Every date is read from the firm's own site (`source`) on the `checked`
day. `verified: true` means someone has since opened `source` by hand and
seen the date; until then the row carries a "Not yet re-checked" tag and the
page head counts how many dated rows have been re-checked (owner, 30 Oct
2026: show the calendar now, re-check as the firms' sites become reachable). Re-check the open rows each month and move
expected windows to confirmed dates as firms post them. The page counts
down to closing dates in the browser, so it stays right between deploys.

## Central banks and Recession watch data

`tools/centralbanks_data.py` writes `.cache/centralbanks/centralbanks.json`
(Actions cache, full deploys only). Rates: the Fed from FRED `DFEDTARU` and
`DFEDTARL`; the ECB deposit facility rate from the ECB Data Portal
(`FM.B.U2.EUR.4F.KR.DFR.LEV`, which lists changes only, so its as-of date is
the day it was read), FRED `ECBDFR` as backup; Bank Rate from the Bank of
England's database (`IUDBEDR`), the BIS as backup; the Bank of Japan from the
BIS (`WS_CBPOL`: the API, then the bulk file). Decision dates for 400 days
ahead come from each bank's own calendar, read with `calendar_data.py`'s
parsers. `tools/recession_data.py` writes `.cache/recession/recession.json`
from FRED `T10Y3M`, `SAHMREALTIME`, `ICSA`, `IC4WSA`, `BAA10Y`, `NFCI`
and `USREC`. Each source is fetched on its own and keeps its last good copy;
with none the pages show "Data pending". Neither endpoint could be reached
from the session that built them, so the first deploy is their first live
test: check its log.

## Market history data

`tools/history_data.py` runs at deploy before the build and writes
`.cache/history/sp500.json` (Actions cache): every S&P 500 daily close since
the end of 1927 from Yahoo Finance `^GSPC` (the S&P 90 before March 1957),
price only. It fetches at most once a day and keeps its last good copy. The
build measures each episode from it and prints a warning when a measured fall
differs from its text's "about N%" by more than 4 points. With no copy the
pages show "Data pending".

## Lab data

Eight of the eleven Lab tools are calculators with no data. The Portfolio monitor has its
own section. The other two, the
portfolio analyser (`lab/portfolio-analyser/`) and risk and correlation
(`lab/risk-correlation/`), offer every company in the calendar's
earnings universe (`universe` in `.cache/calendar/calendar.json`, written by
`tools/calendar_data.py`) with its benchmark. `tools/lab_data.py` runs after
the calendar fetch and keeps about three years of dividend-adjusted daily
closes for each company and benchmark from Yahoo Finance's chart endpoint in
`.cache/lab/closes.json` (Actions cache, never committed or published). Each
run fetches only the symbols not fetched that day, oldest first, 0.35 seconds
apart, within a time budget (`LAB_BUDGET`, 420 seconds by default); the rest
keep their last closes and go first next run. `tools/build_site.py` turns the
closes into daily log returns in basis points, one `assets/lab-risk-<market>.js`
per market (US, Europe, Asia), which the page loads only when a company from
that market is picked. Mainland Chinese companies use the Shanghai Composite
for beta: Yahoo keeps no CSI 300 history. With no universe or closes yet the
page says "Data pending".

The portfolio analyser measures everything in US dollars. `tools/lab_data.py`
keeps, with each company's closes, the currency Yahoo quotes it in (pence and
other hundredths as their major unit), and fetches the daily dollar rate of
every such currency (`USD<CUR>=X`) over the same years, outside the time
budget since they are a handful. The build writes them to
`assets/lab-risk-fx.js`, loaded only when a holding trades in another currency.
A company with no currency or no dollar rate yet is not offered by the
analyser (a record written before the currency was kept is fetched again
first). Sectors come from `.cache/companies/companies.json`; a company the
company pages have no sector for counts as "Not classified". The analyser's
opening portfolio (`PF_START`) and the S&P 500's falls in its three past
episodes (`PF_FALLS`, closing high and closing low) are in `tools/build_site.py`.

Your fund (`simulators/your-fund/`) reads the same files. Its ledger lives in
the reader's browser: cash, each position at its last marked value, pending
orders, the trade log and the fund's value on every day. On each visit
`assets/fund.js` rolls it forward a day at a time, to the last day every
series the fund needs has closed (a company whose prices stopped more than
seven sessions ago does not hold it back). An order is filled at the first
close of its company after the last one known when it was placed, so a move
already seen cannot be bought. Because the ledger stores values, not prices,
a revised close or a shorter history in a later build does not rewrite a
fund's record. The chart's second benchmark, the MSCI World in US dollars
(`WORLD` in `tools/lab_data.py`, Yahoo's `^990100-USD-STRD`), is fetched with
the closes and rides in `assets/lab-risk-us.js`. The starting capital and the
limit on gross exposure are `FUND_START` and `FUND_GROSS` in the build.

## World markets data

`tools/world_data.py` runs before each build and writes
`.cache/world/world.json` (Actions cache, never committed or published): 50
markets, eight figures each, every one with its own source and date. Each
figure keeps its last good value when a source fails.

| Axis | Source |
|---|---|
| 1M and YTD index return, 3M volatility | Yahoo Finance, each market's main index (local currency). Yahoo keeps no history for the main index of twelve of the markets added on 13 Nov 2026: for Poland, Romania, Colombia, Thailand and Vietnam a fund listed at home that tracks the index stands in (local currency); for Saudi Arabia, the UAE, Qatar, Kuwait, the Philippines, Chile and Peru the country's iShares MSCI fund listed in New York does, in US dollars, so its returns include the currency's move. Each such market's index name on the page says so |
| Currency against the dollar | Yahoo Finance, change since the end of last year in the dollar value of the local currency |
| 10Y government bond yield | OECD long-term interest rates (monthly), one SDMX request for all countries |
| GDP growth | World Bank real GDP growth, latest year; IMF World Economic Outlook for Taiwan (last completed year only, never a projection) |
| Inflation, unemployment | OECD monthly figures when under six months old; otherwise World Bank, latest year; IMF for Taiwan |

No figure is estimated: where no free official source publishes one (10-year
yields for Argentina, Turkey, Hong Kong, Taiwan, Indonesia and Singapore;
unemployment for South Africa, China and Indonesia; the dollar against itself)
the axis stays empty and the page names the gap. The OECD answers three
requests per run, three seconds apart (it limits bursts).

## FX section

`fx/` shows the agent's daily FX analysis (agent repo, PR 14) and a table of
the dollar index, the G10 majors and thirty more pairs, by region
(thirty-nine currencies; the Earth at the top of the page colours each country by its currency's move against the dollar).
`tools/fx_data.py` runs before each build and writes `.cache/fx/fx.json`
(Actions cache, never committed or published):

- **Analyses:** every `fx_YYYYMMDD_r<run>.json` in an `archive-*` release of
  the agent repo (no other name or place is read), schema `andra.fx/1`, read
  with `AGENT_ARTIFACTS_TOKEN` (Contents: read, as for the dashboards). One is
  shown only when the date is an NYSE trading day that is not in the future,
  the run was not a demo, the figure check passed (`audit.ok`), no trade
  language was flagged, and that session's close note is published: a session
  whose note is held for review or taken down shows no FX analysis. The run
  behind the published close note is preferred, else the newest that passes.
  Only the text and the pair figures are kept. What was not shown, and why, is
  logged and kept under `held` in the cache.
- **Pairs table and charts:** last close and the moves over a day, a week, a
  month and the year so far, as each pair is quoted, and two years of daily
  closes for the charts, from Yahoo Finance.
- **Rate differentials:** each currency's 3-month interbank rate and the
  US's, from the OECD (monthly, one request), for the scatter of each
  currency's move against its differential. A figure older than six months,
  or none (the pound, real and lira today), leaves that currency off the
  scatter, and the page names it.

Until the first analysis passes, `fx/` shows only the pairs table and the link
to the FX dashboard. Each analysis gets `fx/<date>/`, linked from the archive
on `fx/`, with its close note.

## Market strip

`.github/workflows/market-strip.yml` refreshes the homepage tape every 15
minutes while the NYSE is open (to 45 minutes after the close, for the
closing prints; holidays and 1:00 pm early closes from `tools/nyse.py`), once
after the Euro Stoxx 50 close (16:52 UTC) and once after the Tokyo close
(06:52 UTC), on weekdays. Each run calls the deploy with `strip_only`: it runs
`tools/strip_data.py` and rebuilds from the cached dashboard, calendar and
company figures without fetching them again. Every deploy fetches the strip
too. The head reads "Markets 22 Oct 2026, as of 2:45 pm ET"; each figure
carries its own time, or "Close, 22 Oct" once its market has shut.

| Instrument | Source |
|---|---|
| S&P 500, Nasdaq 100, Russell 2000, Euro Stoxx 50, Nikkei 225, VIX, EUR/USD, WTI, gold | Yahoo Finance chart metadata: `regularMarketPrice` at `regularMarketTime` (the close once the session has ended, so Europe and Japan never read "Prior close"), change on the last daily close before that session |
| US 10Y yield | FRED `DGS10` with `FRED_API_KEY` (daily: the latest FRED close, usually the previous session's); Yahoo `^TNX` when FRED is unavailable |

The strip shows only when it is newer than the latest published note's
close; otherwise the tape shows that note's closes as before. The "Latest
close note" link always points to the newest published note. An instrument
that fails keeps its last figure and time (Actions cache, never committed or
published). Deploys queue rather than cancel each other.

## Live company data

The Companies section reads live data in the browser from the **profile
API**, a Cloudflare Worker in `worker/` that holds the vendors' keys and
caches every answer (fundamentals, peers, analysts and search 24 hours, news
15 minutes, the price 60 seconds). `assets/profile.js` uses it in three
places:

- `/companies/`: the search field filters the 3,000 and lists any other
  US-listed company that matches.
- `/companies/<ticker>/` for US companies: the live price, news and analyst
  recommendations on top of the static page.
- `/companies/live/?t=TICK`: the full profile of a US company outside the 3,000
  (results, margins, statements, multiples, peers, news, analysts).

`/profile/` (the section's first home) forwards old links there.

| Data | Source (free plans) |
|---|---|
| Price, day change, peers, news, analyst recommendations, last-twelve-month multiples | Finnhub |
| Profile, income statement, balance sheet, cash flow, yearly multiples | Financial Modeling Prep |

The free plans cover US listings only, Finnhub's news sentiment is a paid
feature (the page shows analyst recommendations instead), and FMP allows
about 250 calls a day (about 5 per new ticker; repeat visits come from the
cache). A section the plan leaves out says so on the page.

To keep one client from spending those quotas for everyone, the Worker limits
each visitor (by IP) to 60 requests a minute (`LIMITER` in
`worker/wrangler.toml`) and, for fundamentals and peers answers not yet in the
cache, to 10 a minute (`HEAVY`). An unknown ticker costs one FMP call (the
profile is asked first) and its "not found" is cached like an answer (an hour
for the price, a day for the rest).

**The keys never enter the repo or the page.** They live as Worker secrets.
Locally they sit in `.env` (ignored by git). `worker/.dev.vars.example`
shows the variables for `npx wrangler dev`.

### One-time setup (GitHub and Cloudflare web UI)

1. Create a free Cloudflare account at dash.cloudflare.com.
2. In Cloudflare, **My Profile → API Tokens → Create Token**, template
   **Edit Cloudflare Workers**, then copy the token. Copy your **Account ID**
   from the Workers & Pages overview page.
3. In GitHub, **Settings → Secrets and variables → Actions → New repository
   secret**, add four secrets: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`,
   `FINNHUB_API_KEY`, `FMP_API_KEY`.
4. **Actions → Deploy profile API → Run workflow.** It runs the Worker's
   tests, deploys it and passes the two vendor keys to it as Worker secrets.
   Its summary shows the Worker's address
   (`https://andra-profile-api.<your-subdomain>.workers.dev`).
5. The site calls `PROFILE_API` in `tools/build_site.py`
   (`https://andra-profile-api.pabloballesteros141.workers.dev`). If the
   Worker moves, change it there, or set a repository variable `PROFILE_API`
   (Settings → Secrets and variables → Actions → Variables), which wins.

The Worker answers only pages from `ALLOWED_ORIGINS` in
`worker/wrangler.toml`: `https://andramarkets.com`, its `www` variant and the
GitHub Pages address. Optional: bind a KV namespace `STALE`
(see `wrangler.toml`) so a vendor outage or a spent quota serves the last
good answer, marked with its date. To change a key, update the repository
secret and run **Deploy profile API** again. Tests: `cd worker && npm test`.

## Connect your AI

Readers connect their own AI to Andra Markets through its MCP server (Model Context Protocol), an edge
function of the site's Supabase project at `<SUPABASE_URL>/functions/v1/mcp`, kept in this
repository (`supabase/functions/mcp/`; below, MCP server). It is read only and needs no account. The
Research Library shows the address under "Connect your AI" with a Copy button (`MCP_URL` in
`tools/build_site.py`; a repository variable `MCP_URL` overrides it). It reads every document of the
galaxy: the reports' full text, the filings' brief, findings and pages, and the close notes.

## Liquidation cascades

Crypto, Liquidations (`crypto/liquidations/`) follows Binance's futures liquidations live in the
reader's browser. Binance keeps no public history of them, so a second Cloudflare Worker,
`worker-cascades/`, listens all day and records every cascade with the two minutes before it, for
the page to replay. The last thirty are kept. It listens to **OKX**, not Binance: Binance answers 403 to
Cloudflare's servers. On OKX a cascade is more than $1M of one side closed inside 30 seconds (OKX is
smaller, and sends at most one closure per contract a second); its sizes come in contracts, turned into
dollars with OKX's public list of instruments.

- **How it runs:** one Durable Object (`Listener`, SQLite storage, placed in Western Europe because
  exchanges refuse some countries) holds the connection to OKX's public websocket; a cron trigger
  every minute and its own alarm every 30 seconds reconnect it if it drops. No key is needed.
- **Deploy:** `.github/workflows/cascades-api.yml` tests and deploys it on every push to `main` that
  touches `worker-cascades/`, with the same `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` secrets
  as the profile API. It fits the Workers Free plan (one object awake all day, a cron a minute).
- **Address:** the site calls `https://andra-cascades.<your workers.dev subdomain>.workers.dev`, set as
  `CASCADES_API` in `tools/build_site.py`; a repository variable `CASCADES_API` overrides it.
- **Check it:** `<address>/status` says whether it is connected and when it last heard from OKX;
  `<address>/cascades` lists what it has recorded; `<address>/totals` gives the dollars closed by coin,
  longs and shorts, over the last 1, 4, 12 and 24 hours (the page's heat map, "By coin, on OKX"; kept in
  five-minute buckets for a day, so it starts from nothing when first deployed). The page shows nothing of it until the first
  cascade is recorded, and says nothing if the Worker cannot be reached.
- **Tests:** `cd worker-cascades && npm test` (detection, the sums by coin and routes).

## Accounts

Readers create an account on `account/` with an email address and a password,
and sign in with them. Two emails exist: one to confirm the address of a new
account, one to reset a forgotten password; both carry a link back to
`account/`. The accounts are kept by **Supabase Auth** (project `andramarkets`,
Europe). `assets/account.js` calls its API from the browser, with no library;
`tools/build_site.py` holds the project's address and its **publishable** key
(`SUPABASE_URL`, `SUPABASE_KEY`; both are public, and repository variables of
the same names override them). The secret key is never used by the site: do
not write it anywhere in this repo.

The session is kept in the reader's browser (`localStorage`, `andra-session`).
Every page's head reads it before the first paint to say "Account" instead of
"Sign in" in the header. Besides the sign-in, an account is what the leagues
need (below); the other tools still keep their data in the browser
(PRODUCT.md, Accounts).

### Terminal features

`terminal-features/` sends its answers, with no account, to `terminal_survey_send` in the same Supabase project.
**Until `docs/terminal-survey.sql` has been run in the SQL Editor, sending says the answers could not be sent.** It was
run in the project on 27 Dec 2026. The page can never read them: the owner sees the results in the Supabase dashboard, in the views `terminal_survey_count`
(each feature and how many asked for it) and `terminal_survey_words` (what readers wrote). The ids in
`data/terminal_survey.json` are what is kept: change a label freely, never an id once the survey is open.

### Leagues

`leagues/` (`leagues_page()` in `tools/build_site.py`, `assets/leagues.js`,
`assets/leagues.css`) and the league session of the Trading Simulator
(`?league=1`, `assets/terminal.js`) share `assets/league-api.js`, which keeps
the reader's token fresh and calls the server. The server is two things in the
same Supabase project, both already applied:

- **The database** (`docs/leagues.sql`): nine `league_*` tables with row level
  security on and no policy, and the functions the pages call
  (`league_state`, `league_table`, `league_mine`, `league_set_handle`,
  `league_create`, `league_join`, `league_leave`, `league_recode`). The week
  opens itself: the first call of a new week closes the one before
  (`league_ensure_week`: places, promotion, relegation) and seats the bots.
  There is no scheduled job.
- **The Edge Function `league`** (`supabase/functions/league/`, deployed with
  JWT verification off because it checks the token itself). It draws each
  player's session from the day's secret (`league_days.seed`, which only the
  function can read) with `session-gen.js`, a copy of the site's
  `assets/session-gen.js`: **the two files must stay the same**, and both are
  deployed together. Its actions: `start`, `bars` (the minutes released so
  far), `order` (a fill at the server's price, kept in `league_fills`),
  `finish` (the score), `replay` (a finished session to watch) and `peek` (the
  whole session, for an account listed in `league_admins`). The costs and the
  interest are the terminal's own: a change to them in `assets/terminal.js`
  must be made in the function too.
- **Administrators** are the rows of `league_admins` (a user id each). Add one
  in the SQL Editor: `insert into public.league_admins select id from
  auth.users where email = '...'`.
- **Sharing a place:** the Leagues page shares the week's place through the
  Worker (`worker/src/index.js`, route `/l/<public name>`): a small page whose
  preview on a social network is the player's card, and which sends a reader on
  to their record. The card is drawn by a second Edge Function, `league-card`
  (`supabase/functions/league-card/`, JWT verification off, open to anyone):
  `card.js` lays it out, the same card as the page's "Share your place", and
  it is rendered to a PNG with the site's `assets/league-card.jpg` and
  `assets/fonts/inter-latin-<weight>.ttf` (fixed-weight copies of the site's
  Inter, made with fontTools; the OFL is beside them).

To change either, edit the file and apply it again (the SQL in the SQL Editor;
the function with `supabase functions deploy league --no-verify-jwt`, after
copying `assets/session-gen.js` beside its `index.ts`).

A league session calls the function about 200 times (the bars are asked for as
they are released). Supabase's free plan allows 500,000 calls a month: about
2,500 sessions.
Deleting an account removes its player, scores and leagues (the tables hang
from `auth.users`).

### Forum

`forum/` (`forum_page()` in `tools/build_site.py`, `assets/forum.js`,
`assets/forum.css`) is one chat room. Its messages are kept in the same
Supabase project, by **`docs/forum.sql`**: five `forum_*` tables with row
level security on and no policy, and the functions the page calls
(`forum_feed`, `forum_post`, `forum_react`, `forum_report`, `forum_delete`,
`forum_shut_out`, `forum_person`, `forum_reported`, the profiles' `profile_mine`,
`profile_save`, `profile_export` and `profile_clear`, and `forum_chart`, which
checks a chart from the chart maker, `assets/forum-chart.js`, before
`forum_post` keeps it). It needs the leagues'
tables (`docs/leagues.sql`): readers write under their Leagues public name, and
the forum's administrators are the rows of `league_admins`. **Until
`docs/forum.sql` has been run in the SQL Editor the page says "The forum is not
open yet."** It can be run again after a change. It was run in the project on
6 Dec 2026 (with charts).

Profiles and Settings (9 Dec 2026): the same file makes the table `profiles`
(a headline, where the reader studies or works, a city, what they aim for and
where they are, a description of up to 500 characters, a linkedin.com/in/
address, when the photo was last changed, and five choices of Privacy) and the
public Storage bucket `avatars` (JPEG, 150 KB at most), where a reader may write
one file only, `<their id>.jpg`. The forum shows the photo beside a reader's
messages and on their card; its Content Security Policy opens images to that
bucket alone. **`docs/forum.sql` has to be run again in the SQL Editor for
this**, after `docs/leagues.sql` and `docs/interviews.sql`; until then the forum
works as before, with initials in place of photos, and "Settings." on the
account page says "Profiles are not open yet." A reader fills theirs in there
(`assets/account.js`): the photo is cut to a 256px square JPEG in the browser
and sent to the bucket on Save, then `profile_save` (one JSON argument; only the
keys sent change) records it. Privacy's words are kept as they are chosen;
Sign-in changes the email address and the password through Supabase Auth, after
checking the current password; Your data saves the answer of `profile_export` as
a file. A reader who signs in with no public name yet is taken once to set up
their profile step by step (four steps, each kept with `profile_save` as it is
left; the browser remembers it under `andra-setup`). Deleting an
account removes the profile's row, and the page removes the photo's file first.

There is no Realtime connection: the page asks `forum_feed` every 3 seconds
while it is open and visible (every 20 when hidden), and the answer is a few
bytes when nothing has changed (`forum_rev` counts the changes). These are
database calls, not Edge Function calls, so they do not count against the
500,000 a month. A reader can send 12 messages a minute at most. Deleting an
account deletes its messages and reactions.

### Market Map alerts

A signed-in reader follows a place on the Market Map (twenty at most) and gets an email when an earthquake, a storm or an
active volcano is near it, or when the ships through a strait fall by a fifth in a week. `docs/market-map.sql` holds the two tables
and the functions the page calls (`map_follow`, `map_follows`); the Edge Function `map-alerts` (`supabase/functions/map-alerts/`,
its words in `mail.js`, tested by `node --test supabase/functions/map-alerts/test/mail.test.js`) writes the emails through Brevo;
`tools/map_alerts.py`, every half hour, tells it what is happening. Each thing is told once. Every email carries a link that stops them
all with no sign-in. **Until these steps are done Follow is off, the place's card says "Email alerts, coming soon." and nothing is sent:**

1. SQL Editor: run `docs/market-map.sql`, then `docs/forum.sql` again (the data download gains the places followed; it needs the
   tables of the first).
2. Edge Functions, Secrets: `MAP_ALERTS_KEY` (a random text of 32 characters or more) and `BREVO_API_KEY`.
3. Deploy: `supabase functions deploy map-alerts --no-verify-jwt`.
4. GitHub, Settings, Secrets, Actions: `MAP_ALERTS_KEY`, the same text.
5. `assets/market-map.js`: `ALERTS=true`, which turns Follow on.

### One-time setup (Supabase web UI)

1. **Authentication, URL Configuration.** Set **Site URL** to the address of
   the account page on the live site (for example
   `https://<your-domain>/account/`) and add the same address under
   **Redirect URLs**. The emailed link sends the reader back there; an address
   that is not listed is refused and the reader lands on Supabase's default.
2. **SQL Editor.** Paste `docs/accounts.sql` and run it once. It adds the
   function behind "Delete my account". Until it runs, that button answers
   "We could not delete it" and nothing is deleted.
   Run it again after 9 Dec 2026: it also adds `account_name()`, the reader's
   public name, which the account page shows under "Your account." Until it
   runs, the page shows the email address as before.
3. **Authentication, Emails, SMTP Settings.** Supabase's built-in sender is
   for testing only: it delivers to the project's own team members and only a
   few messages an hour. Before telling readers about accounts, connect a
   real sender (Resend, Brevo or similar) there, and name it in the privacy
   policy (`tools/legal_content.py`, Hosting and service providers) if it is
   not Supabase itself.
4. Optional: **Authentication, Emails, Templates.** The "Confirm signup" and
   "Reset password" emails are Supabase's defaults; put the Andra Markets
   name and wording on both.
5. Leave **Authentication, Sign In / Providers, Email, Confirm email** on (the
   default): without it anyone could open an account with somebody else's
   address. The page asks for 8 characters or more; set the same minimum
   there (**Minimum password length**), where the default is 6.

## MCP server

`supabase/functions/mcp/`: a Model Context Protocol server, so a reader can add Andra Markets to an
assistant (Claude, ChatGPT, Cursor and others) and ask about what the site publishes. Read-only, no
sign-in, Streamable HTTP, stateless. Its address once deployed:

    https://dykflnzntjqfrkiickfl.supabase.co/functions/v1/mcp

- **What it reads.** It keeps no data. Each answer is read, and kept in memory for ten minutes, from
  two places that are already public: the repository's `data/` on `main` (close notes, the research
  index and each report's text in `data/reports/text/`, the filings the Filing Analyzer has read in
  `data/filings/`, Interview Prep, Break into Wall Street, the technical topics, the recruiting calendar) and
  the live site (the header's search index, the calendar's rows, the JSON that Fed & Rates, Central
  banks, Recession watch, the dashboards, the company pages, World markets and FX carry in their pages, and each Hedge Fund Data screen's `data.js`). So
  it follows the site with no deploy of its own, **and it breaks if those change shape**: a change to
  the calendar's row markup (`cw__row`, `cw__time`, `cw__title`, `cw__sub`, `cw__fig`), to the ids
  `fr-data`, `cb-data`, `rw-data`, `co-data`, `dd-data`, `wm-data`, `fx-data`, `btc-data`, `dv-data`, `sd-data`, `nw-data`, to `window.ANDRA_SEARCH` or to a `data.js` needs the matching
  change in `server.js`.
- **Yahoo Finance's figures are handed on too** (owner, 13 Dec 2026), as the pages carry them, end
  of day and with their dates: the company pages (`co-data`), the nine dashboards (`dd-data`), World
  markets (`wm-data`), the FX table (`fx-data`) and the calendar's earnings estimates, results and
  first-session moves. Crypto is handed on as well (`get_crypto`): the coin pages (`btc-data`), the
  market and moves of `crypto/prices/`, derivatives (`dv-data`), stablecoins (`sd-data`) and the
  network (`nw-data`), from CoinGecko, Coin Metrics and Deribit. Yahoo's terms do not grant redistribution; this was put to the owner, who asked for the
  figures all the same. Not here: live quotes, news and analysts (the profile API, its Finnhub and FMP keys and free quota are
  for the site's own pages). A
  close note is handed out only when the site lists it, so a draft in `data/notes/` never is.
- **It reads every document of the Research Library** (owner, 16 Dec 2026: "quiero q la mcp lea todo").
  An assistant cannot open a PDF, so `tools/report_text.py` writes each report's text to
  `data/reports/text/<slug>.txt` (pdftotext, else pypdf) whenever a report is published
  (`tools/publish_inbox.py`, `tools/import_report.py`), and `get_research_report` hands it out 40,000
  characters at a time. `list_filings` and `get_filing` read the Filing Analyzer's work: the brief, every
  finding with its phrase, section and page and, with `pages`, the filing's own text. Only reports and
  filings their index lists are read: a slug or ticker is never used as a path by itself.
- **Its twenty-two tools**: `search_site`, `list_close_notes`, `get_close_note`, `list_research`,
  `get_research_report`, `list_filings`, `get_filing`,
  `get_calendar`, `get_company`, `get_dashboard`, `get_world_markets`, `get_fx`, `get_crypto`, `get_fed_rates`,
  `get_central_banks`, `get_recession_watch`,
  `get_weekly_markets_brief`, `search_interview_questions`, `get_technical_topic`,
  `get_careers_guide`, `get_recruiting_calendar` and `get_hedge_fund_data` (twelve data sets). An
  answer is capped at 60,000 characters; a longer one asks the assistant to narrow its question.
- **Files.** `server.js` is the whole server, plain JavaScript on web APIs, so it also runs in Node;
  `index.ts` hands Deno's requests to it. Tests: `node --test supabase/functions/mcp/test/*.test.js`
  (a pretend site and repository, no network).
- **Deploying.** Like the other Edge Functions, by hand, with JWT verification off (the server is
  public): `supabase functions deploy mcp --no-verify-jwt`.
- **Use limit** (owner, 16 Dec 2026: "ponle un límite de uso a la mcp, pero que sea mas menos alto").
  Each POST is counted in the database (`docs/mcp.sql`: table `mcp_hits`, function `mcp_hit`, called by
  `limit.js` with the service key every Edge Function is given): 300 calls a minute and 10,000 a day for
  one address, and 60,000 a day for everyone together. Over a limit the server answers 429 for that
  minute or day. The limits are high because an assistant's own servers call for all its users from a
  few addresses. The address is never stored, only a salted hash, and rows older than two days are
  deleted. If the count cannot be made the call goes on. To change the limits, change the defaults in
  `docs/mcp.sql` and run it again; nothing needs deploying.
- **Connecting.** In Claude: Settings, Connectors, Add custom connector, paste the address. In
  Claude Code: `claude mcp add --transport http andra <address>`. No key and no account.

## Portfolio monitor

`portfolio-monitor/` shows a reader their own brokers as one portfolio, read only. It is open to
every account since 25 Dec 2026, from "Your account" and, since the same day, Tools (`MONITOR` in `tools/build_site.py`); search engines are told to leave it, as there is nothing to
see without signing in. An account may try ten Interactive Brokers keys an hour (`docs/monitor.sql`). No paid service is used.

- **Three ways in.** (1) Interactive Brokers: the Edge Function `monitor` (`supabase/functions/monitor/`) uses its
  Flex Web Service: the reader defines a report there (Activity Flex Query: Account Information, Cash Report, Open
  Positions) and gives a token and the Query ID. The service returns reports; it takes no orders. (2) A broker's own
  download (DEGIRO's positions; every movement from Revolut, Scalable Capital, Trade Republic, Trading 212 and XTB),
  read in the browser by `assets/monitor-files.js` and checked by the reader before it is kept. (3) By hand.
- **Crypto wallets** (25 Dec 2026). Ledger's app (Export operation history) and Trezor Suite (one CSV per account) are read
  the same way: every coin in and out, never a key or a recovery phrase. Their files do not say what was paid. The columns come
  from Ledger's own exporter (`@ledgerhq/live-common`) and BittyTax's reader of Trezor's; neither was tried with a real wallet.
  Coins held anywhere are priced from Crypto's hundred largest (`coin_returns()`: `.cache/crypto/`, and Yahoo by the minute),
  matched by their letters; any other coin is worth what the file or the reader says, or is named and left out of the total.
- **With no broker yet** the page opens on a simulated one: a made-up list of shares (`MADE` in `assets/monitor.js`)
  bought at the real closes of past days. It is made in the browser and never kept, the first real broker takes its
  place, and the page says it is not a real account.
- **Not connected by key:** Trading 212's API terms (6.3) forbid applications for other people without its written
  consent; eToro and Coinbase want the application registered or approved; Kraken's and Binance's terms are unread.
- **The files' formats** come from exports published by open source importers, not from Spanish accounts. Check each
  broker with a real one before calling it supported.
- **What is kept.** The Flex token, encrypted in Supabase Vault, the last report's holdings without the account's
  number or name (`monitor_links`), and the other brokers' holdings (`monitor_books`). The files are never sent.
  Delete, or deleting the account, removes them. The browser keeps nothing.
- **Prices.** A share the site follows is worth its price of the minute (`assets/live-core.js`), or else its last close,
  at the dollar rates written into the page by the build. A fund on the MSCI World or the S&P 500 moves on with its index;
  anything else stays at Interactive Brokers' own value, the last price in the file or the price paid, and the page names it.
- **What it says of each company** comes from `assets/monitor-facts/<n>.js`, 60 files written by the build (`monitor_facts()`),
  of which the page loads only those of the shares held. They join the company pages' figures, the US insiders' trades
  and `.cache/monitor/monitor.json`, which `tools/monitor_data.py` fills from Yahoo on every full deploy, the largest
  companies first: dividends, ex-dates, next and past results, analysts and the falls of past crises.
- **What is estimated.** Dividends ahead repeat the last twelve months'; unannounced dates are marked. "What if" uses the
  portfolio's five-day moves over up to three years against the MSCI World, the Nasdaq 100, oil and the US 10-year yield
  (`FACTORS` in `tools/lab_data.py`), and the weight in dollars. Past crises use only the shares already listed then.
- **ISINs.** `data/isin.json`, written by `tools/isin_map.py` from Wikidata (CC0). A company it lacks is matched by name.
- **When it updates.** On opening the page, if the last report is over six hours old, or with Update. Interactive
  Brokers' tokens expire; the page then asks for a new one.
- **The figures.** The chart and the risk carry today's holdings back with the site's own daily returns
  (`assets/lab-risk-*.js`), not the account's real history.
- **Deploying the function:** `supabase functions deploy monitor --no-verify-jwt`.
- **Tests:** `node --test supabase/functions/monitor/test/*.test.js`.
- **Privacy.** The privacy policy describes it and Download your data (`profile_export()`, `docs/forum.sql`) carries the
  holdings and the connection's dates, never the token. Interactive Brokers' Flex guide says nothing about a third
  party asking for a client's report with the client's token (read 25 Dec 2026); ask it before charging for this.

## FRED API key

The dashboards, the calendar, Central banks and Recession watch read FRED through its official API
(`api.stlouisfed.org`), which needs a key; the keyless download they used
before kept timing out from GitHub's runners. Add it once as a repository
secret: **Settings → Secrets and variables → Actions → New repository
secret**, name `FRED_API_KEY`, value the key the agent repo uses. The deploy
and the Calendar check pass it to the fetchers only. It is never printed: any
FRED error is logged with the key replaced by `***`, and GitHub masks it in
the logs too. Without it, FRED counts as down and the tiles and calendar keep
their last good figures.

## Calendar data

`.github/workflows/pages.yml` runs `tools/calendar_data.py` before each build,
at 11:17 UTC on weekdays and again at 15:47 UTC, after the US morning
releases. It writes `.cache/calendar/calendar.json`, kept in the Actions cache
(never committed or published): every event since the calendar's first week,
the last good copy of each source with the day it was read, and the series
behind Previous and Actual. `tools/build_site.py` turns it into `calendar/`
(this week and the next four), `calendar/week/<monday>/` (one page per week,
the close notes link there) and the homepage section.

| Rows | Schedule from | Previous and Actual from |
|---|---|---|
| Payrolls, CPI, PPI, JOLTS, ECI | BLS calendar file (schedule pages as fallback) | FRED |
| GDP, PCE, trade balance | BEA release schedule | FRED |
| Retail sales, housing starts, new home sales, durable goods | Census economic indicators calendar | FRED |
| Jobless claims | Department of Labor: Thursdays 8:30 am ET, a day earlier on a federal holiday | FRED |
| Industrial production | Federal Reserve G.17 release dates | FRED |
| FOMC decision, press conference, minutes; blackout | Federal Reserve FOMC calendar; the blackout from its communications policy | FRED target range |
| Fed Chair and Vice Chair speeches | Federal Reserve monthly calendar | |
| Treasury note and bond auctions | TreasuryDirect upcoming auctions | TreasuryDirect high yields |
| ISM PMIs, S&P Global flash PMIs, RatingDog China PMIs | ISM and S&P Global release calendars | |
| Consumer confidence, consumer sentiment | The Conference Board, University of Michigan | FRED (sentiment) |
| ECB decision, press conference, account; Lagarde speeches | ECB Governing Council and weekly calendars | ECB deposit rate |
| Euro area HICP, GDP, unemployment, production, retail, sentiment | Eurostat euro indicators calendar | Eurostat |
| Bank of England decision | BoE MPC dates | BoE Bank Rate |
| UK CPI, labour market, GDP, retail sales | ONS release calendar | ONS time series |
| Bank of Japan decision | BoJ meeting schedule (date only) | |
| China activity, prices, PMIs | NBS release calendar | |
| Loan prime rates | PBoC: the 20th, 9:00 am Beijing, next working day | |
| NYSE holidays and early closes, options expiry, quad witching, S&P 500 rebalance | `tools/nyse.py` and the exchanges' published rules | |
| One-off events | `ONE_OFF` in `tools/calendar_data.py`, each with its official source | |
| Earnings, US: the S&P 1500 (S&P 500, MidCap 400, SmallCap 600) | SPY, MDY and SPSM holdings (State Street) for membership; Yahoo Finance for market cap, dates and diluted EPS | Yahoo Finance |
| Earnings, Europe: the STOXX Europe 600 | iShares STOXX Europe 600 ETF holdings for membership (read from the product-data API its fund page uses since iShares rebuilt its site; the CSV links stopped on 12 Nov 2026), each mapped to the company's main listing on Yahoo (`MAIN_LISTING`; the most traded class where the file holds two); Yahoo Finance for market cap (in dollars; estimated from the member's weight in the fund where Yahoo has none), dates and EPS | Yahoo Finance |
| Earnings, Asia: top 900 across Japan, Taiwan, South Korea, Hong Kong, mainland China, India | Yahoo Finance screener, one listing per company (mainland A-share for dual listings; Hong Kong for New York-primary Chinese companies; NSE in India; London-primary companies quoted in Hong Kong left out) | Yahoo Finance |
| First-session move, every earnings row | Yahoo Finance daily closes: the stock and its benchmark (S&P 500, STOXX Europe 600, Nikkei 225, TAIEX, KOSPI, Hang Seng, CSI 300, Nifty 50) | |

When a source fails, its events stay as last read and the Sources list on the
page shows the day of that copy; FRED being down keeps the last good figures,
dated the same way. A source that should always have rows in five weeks and
returns none counts as failed, so a changed page never empties the calendar.
Actual is the first print, taken within a week of the release, so a revision
or a later estimate never stands in for it. Add one-off events (OPEC+
meetings, Jackson Hole, debt-ceiling deadlines, elections) to `ONE_OFF` as
they are announced, with their source.

The markets follow 3,000 companies (`UNIVERSE` in `tools/calendar_data.py`;
owner, 5 Dec 2026; 2,100 since 27 Nov 2026): every company of the S&P 1500, that
is the S&P 500, the S&P MidCap 400 and the S&P SmallCap 600 (State Street's SPY,
MDY and SPSM holdings), every company of the STOXX Europe 600, and the 900
largest across the six Asian markets. The rows marked High stay the largest
25 (US), 12 (Europe) and 5 (Asia), as before. Membership and market caps take a
few batched calls per market (50 symbols a call; Asia screens 500 listings per
market, in three calls of 250, its 750 largest).
The per-company calls, year-ago and reported EPS and the first-session moves,
are paced 0.3 seconds apart and share a time budget (`CAL_YAHOO_BUDGET`, 180
seconds by default): reports already out come first, a report still ahead is
not asked again once it has its year-ago figure, and whatever the budget does
not reach is fetched on the next run. The Lab's closes have their own budget
(420 seconds) and the company pages theirs (`COMPANY_BUDGET`, 1,200 seconds),
so the first runs after the lists grow are the slow ones: each fills what its
budget allows and the next run carries on, and the Yahoo work falls to a few
minutes once the caches are warm.

The **Calendar check** workflow runs the fetcher against the live sources on
every pull request that touches it and prints what each source returned, with
an excerpt of any page that failed to parse.

## Placeholders still to fill

Everything in square brackets on the site is a placeholder, never invented
data (none is left: the copyright year is the build's year). The legal notice and privacy policy give the brand
contact, andramarkets@gmail.com (`tools/legal_content.py`); the privacy policy also names
the owner as the data controller (GDPR art. 13), the only personal name on the site. Before
the site earns anything, the company (SL) that will run it is named in the legal notice with
its name, CIF and registered address (LSSI art. 10).
The Methodology page (`methodology()` in `tools/build_site.py`) describes the
note pipeline, sources and limits: update it when a source or check changes. The tape and the daily note module fill themselves
once the first close note is published.

Social channels live in `SOCIALS` at the top of `tools/build_site.py`: the
footer links to each channel with a URL. Nothing from them is embedded (the
Watch section was removed on 30 Oct 2026 so the site sets no third-party
cookies); `watch/` only sends old links to the home page; `learn/` (removed the same day) sends
each explainer to the section that covers it. Lab charts
are illustrative shapes until real data is wired in, and say so. The signup form is a
placeholder until the free newsletter launches on a newsletter platform
(Substack, Beehiiv or Ghost); it will then link there. See PRODUCT.md,
Business Model.

## Search engines, link previews and the feed

Link previews (LinkedIn, X, WhatsApp), canonical links, the sitemap, robots.txt
and the RSS feed all need the site's absolute address, so they turn on only
when the repository variable `SITE_URL` is set (**Settings → Secrets and
variables → Actions → Variables**, e.g. `https://andramarkets.com`, no
trailing slash). It is left empty until the site has its own domain, so the
GitHub account name is never written into the pages. Once it is set, every
deploy also writes, at the site root:

- `sitemap.xml`: every page except redirects (which carry `noindex`), close
  notes and FX analyses with their date as `lastmod`;
- `robots.txt`: allows everything and points to the sitemap;
- `feed.xml`: RSS 2.0 with the newest 40 close notes and Research Library
  reports (a report links to its PDF, as the library does); every page links
  to it in its head.

Whatever `SITE_URL` says, the homepage carries schema.org structured data for
the organisation and the site, and each close note an `Article` with its
publication time (the agent run's, from the note record); the absolute
fields (url, logo, image) are added only with `SITE_URL`.
`tools/check_site.py` fails the deploy if the three files are missing or
broken with `SITE_URL` set, or present without it.

To move to a domain: point its DNS at GitHub Pages, add it in **Settings →
Pages → Custom domain**, set `SITE_URL`, and add the domain to
`ALLOWED_ORIGINS` in `worker/wrangler.toml` (the company pages' live data),
then run **Deploy profile API** once. Submit `https://<domain>/sitemap.xml`
in Google Search Console and Bing Webmaster Tools.

## Languages

The site is in English, Spanish, Portuguese, French and German (owner, 11 Dec
2026). English stays at the root; every other language is a static copy of
each page in its folder (`es/`, `pt/`, `fr/`, `de/`), written at the end of
`tools/build_site.py` by `tools/i18n.py` from the English pages. Each copy
carries its own `lang`, canonical and `og:locale`, and every page lists the
five as `hreflang` alternates (with `SITE_URL`). The sitemap lists every page
in all five.

- **Translations** live in `data/i18n/<lang>.json`: English text as the key,
  with `<0>…</0>` for the page's own elements and `{0}` for figures and dates,
  which each language formats itself. Text with no translation stays in
  English. `data/i18n/GLOSSARY.md` fixes the voice (tú, você, vous, du), the
  site's names and the market terms.
- **Text written by scripts** (dashboards, tools, simulators) is translated in
  the browser by `assets/i18n.js` from `assets/i18n/<lang>.js` and one chunk
  per script, written by the build from `data/i18n/runtime.json`.
- **Kept in English:** close notes, FX analyses, chart of the day, interviews
  and research, marked `translate="no"` in the build; and the motto "Markets,
  on the record.".
- **New text:** `python3 tools/i18n_extract.py` (needs Node; `npm ci` in
  `tools/i18n_js/` and Playwright) collects every text of the built site into
  `data/i18n/source.json` and `runtime.json`; `python3 tools/i18n_translate.py
  missing` says what each language lacks. With `ANTHROPIC_API_KEY` set,
  `python3 tools/i18n_translate.py auto` translates whatever is new into
  `.cache/i18n/` and the build uses it; a translation in `data/i18n/` always
  wins, so a correction is made there.
- **Switcher:** the five names in the header's gear, in the
  footer and the phone menu (`assets/lang.js`). The site never redirects by
  browser language; a choice is remembered and offered once on the English
  homepage.

## Cookie notice and Google Analytics

`assets/consent.js` (owner-approved mock, 2 Dec 2026) asks on every page, on the first
visit, before anything that may keep another company's cookies is loaded: a line at the
foot of the screen with Accept, Decline and Choose, and the screen "Cookies." behind
Choose and behind "Cookie settings" in every footer. The answer is kept in local storage
(`andra-consent`) for twelve months. Its one line today is "Measurement": without a `GA_ID`
there is nothing to ask and the notice does not appear.

Google Analytics measures the site for readers who allow it (owner, 2 Dec 2026). Its
measurement id (`G-...`, from Google Analytics: **Admin, Data streams**; it is public) is
`GA_ID` in `tools/build_site.py`; the repository variable `GA_ID` points the site at another
property. With an id the notice has the line "Measurement", the script is loaded only for readers who allow it,
the Content Security Policy admits Google, and the privacy policy describes it
(`PRIVACY_GA` in `tools/legal_content.py`). Advertising and campaign pixels are not built:
when one is added, give it a line in `LINES` in `consent.js`, load it only on that
consent, and describe it in the privacy policy and the legal notice first.

## Visit count (Cloudflare Web Analytics)

The site counts its visits with Cloudflare Web Analytics (owner's choice, 9 Nov
2026): no cookies and nothing kept in the visitor's browser, so it needs no consent
and the cookie notice (below) does not ask about it. It turns on with the repository variable
`CF_ANALYTICS_TOKEN` (**Settings → Secrets and variables → Actions →
Variables**). To get the token, go to Cloudflare, **Analytics & Logs → Web
Analytics → Add a site**, enter `andramarkets.com`, and copy the token from
the snippet it shows (the whole snippet works too). The token is public:
every page carries it.

With the variable set, every deploy:

- adds Cloudflare's beacon at the end of every page except the redirects,
  with `"spa": false` (the filters rewrite the address with `replaceState`,
  which would otherwise count as page views);
- lets it through each page's Content Security Policy
  (`static.cloudflareinsights.com` to load it, `cloudflareinsights.com` to
  report);
- describes it in the privacy policy (`PRIVACY_ANALYTICS` in
  `tools/legal_content.py`). Without the variable, the policy keeps saying
  the site counts nothing.

`tools/check_site.py` fails the deploy if a page lacks the beacon or its
policy blocks it while the variable is set, or if any page carries it while
the variable is unset. The figures are in Cloudflare, under **Web Analytics**.

## Licenses

- Schibsted Grotesk: SIL Open Font License 1.1 (`assets/fonts/OFL.txt`).
- Icons: Phosphor Icons (MIT), inlined as an SVG sprite.

## Simulators data

`tools/sim_data.py` runs at deploy, before the build, and writes one file per
data set to `.cache/sim/` (kept between runs by the workflow cache; each set
is fetched at most once a day and keeps its last good copy when a fetch
fails):

- `sp500.json`: every trading day since the end of 1927 with its total return.
  Daily closes from Yahoo Finance `^GSPC`; to the end of 1987 each month's
  dividend from Robert Shiller's data (via the `datasets/s-and-p-500`
  repository on GitHub) is added day by day as a yield; from 1988 the return
  is the S&P 500 Total Return index, `^SP500TR`.
- `nasdaq.json`, `stoxx50.json`, `nikkei.json`: daily price returns from Yahoo
  (`^IXIC` from 1971, `^STOXX50E` from 2007, `^N225` from 1965). Prices only.
- `fed.json`: monthly CPI, unemployment, the Fed's target and the 2-year
  yield from FRED (needs `FRED_API_KEY`), for Guess the Fed.
- `bonds.json`: the monthly 10-year Treasury yield (Shiller, then FRED GS10
  from 1953), turned into bond returns for the Portfolio Builder.

- `ohlc-sp500.json` and seven more (`ohlc-nasdaq`, `ohlc-stoxx50`, `ohlc-nikkei`,
  `ohlc-gold`, `ohlc-oil`, `ohlc-eurusd`, `ohlc-bitcoin`): each session's open,
  high, low, close and volume from Yahoo (`^GSPC`, `^IXIC`, `^STOXX50E`, `^N225`,
  `GC=F`, `CL=F`, `EURUSD=X`, `BTC-USD`), for the terminal. Prices only. The
  S&P 500 has closes alone before 1962 and no volume before 1950; gold and oil
  start in 2000, the euro in 2003, bitcoin in 2014.

`build_site.py` packs them into `assets/simdata-<set>.js` (scripts, since the
deploy refuses JSON files); a page whose data is missing shows "Data
pending". Cash earns a flat 2% a year in every simulator. The episodes revealed
at the end of a game are in `tools/sim_content.py`, one list per region (US,
Japan, Europe), each covering every month of its history without gaps.

- `intra-sp500.json` and seven more (`intra-nasdaq`, `intra-dow`,
  `intra-russell`, `intra-gold`, `intra-oil`, `intra-eurusd`, `intra-bitcoin`):
  five-minute bars from Yahoo (`^GSPC`, `^IXIC`, `^DJI`, `^RUT`, `GC=F`, `CL=F`,
  `EURUSD=X`, `BTC-USD`) within the hours of the US session, for the Trading
  Simulator. Yahoo serves only the last 60 days at this detail, so each run
  lays the new bars over the ones already in `.cache/sim/` and the archive
  grows from the first run on (40,000 bars a market at most, about two years).
  These sets are fetched on every run, not once a day. If the workflow's cache
  is ever lost, the archive starts again from the last 60 days.

The Trading Simulator plays one session from the `intra` sets: a New York
day of the S&P 500 with 70 five-minute bars or more (78 in a whole session;
early closes are left out), and every other market with bars for at least 60%
of them. Today's challenge is drawn, by the date, from the sessions at least
five days old, so it is the same all day whatever the archive did; a link
with `?g=YYYY-MM-DD` opens that session. Its rules are the terminal's, below,
with a bar where they say a session: interest and the cost of borrowing count
a 78th of a day's for each bar, day orders do not expire before the bell, and
every position is closed at the last price. A link to the Trading Simulator
with a length, a market or a start before 2020 was made for the game that is
now Trade the History, and is sent there.

The terminal's two other games (Trade the History, Panic Test) play those `ohlc` sets. A session
is a run of the S&P 500's trading days (the Panic Test: of the market picked),
and every market whose history covers the run is on the watchlist; a day a
market was shut repeats its last close. Today's challenge is two years drawn
from 1962 on, the same for everyone that day; a random period is 6 months to 10
years from 1962 on; a link with `?g=YYYY-MM-DD` starts at that day, in any year
(Market history's "Play it" links do). The Panic Test starts the day after a
record close that a fall of 25% or more followed, and runs three years. So that
a period does not give itself away, each market is rebased to a fixed level at
the start (`TERM_MARKETS` in `build_site.py`), volume is scaled so its median is
1M, and sessions are numbered, not dated. Within a session the price runs from
the open through the low and the high to the close, low first on a day that
closed up and high first on one that closed down; orders fill when that path
reaches them. A session with a close only (the S&P 500 before 1962) opens at
the close before. Costs: a spread of 2 basis points, 0.02% commission with a $1
minimum, 0.03% slippage on stop orders, 2% a year on cash and on margin, 1% a
year to borrow for shorts; buying power is twice equity, and a margin call
closes everything when equity falls under 25% of the positions. The benchmark
is the same $100,000 in the S&P 500 (the Panic Test: in the market picked),
never sold, without dividends. The depth of market and the time and sales are
invented around the price and labelled simulated. At the close the session is
set against rivals on the same days: holding the benchmark; the 200-day rule
(in the benchmark while it closed above its 200-day average the day before, in
cash at 2% a year while below, 0.03% a switch); every market on the watchlist
in equal parts, rebalanced each session; and, in the Trading Simulator, 1,000
random traders who each take the player's closed trades again, with their
size against the account, their length and their side, on random days and
markets. Beating 900 of them reads Skill, anything less Luck; that test counts
the trades' results after commissions, not interest. Before the period is
named the player is asked which years it was, among four. Sessions played are kept in
`localStorage` (`andra-term-intra` for the Trading Simulator, `andra-term-games`
for Trade the History, `andra-term-panic`), the indicators chosen in
`andra-term-ind`, Auto-pause in `andra-term-autopause`. The clock runs from a
session every 20 seconds to 25 sessions a second.
