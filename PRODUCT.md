# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Static site (`index.html`, `methodology/`, `reports/`, `research/`, `interview-prep/`, `fed-rates/`, `central-banks/`, `recession-watch/`, `break-into-wall-street/`, `sources/`, `legal/`, `privacy/`, `contact/`, `dashboards/`, `assets/`), generated
by `tools/build_site.py` at deploy time and deployed to GitHub Pages from `main` by
`.github/workflows/pages.yml`. No framework, no build step beyond the generator.

## Users

Two audiences in equal measure:

- Finance recruiters and professionals judging the quality and seriousness of
  the research, usually on a laptop and often from a link on a CV or LinkedIn.
- Social media followers (LinkedIn, TikTok) arriving on a phone after
  a post or a clip, who want today's note and a reason to subscribe.

## Product Purpose

Andra Markets is a markets research platform. Its modules: interactive
dashboards across rates, equities, macro and cross-asset; a Lab of interactive
quant tools (momentum regime backtest explorer, options pricer, more to come);
an economic calendar; a daily US market close note; a Research Library; Fed & Rates; Markets Interview Prep; and
Break into Wall Street, a careers guide. Videos stay on
TikTok and LinkedIn: the site links to them and embeds nothing (owner, 30 Oct
2026: the Watch section was removed so the site sets no third-party cookies). Since 2 Dec
2026 a cookie notice asks before anything that may keep another company's cookies is loaded
(Google Analytics; README, Cookie notice). Live Markets
(`live-markets/`), the tape on the homepage and Crypto's live charts are the site's own,
drawn from Yahoo Finance's prices, refreshed every minute (owner, 22 Dec 2026; TradingView's
widgets before). Success: visitors explore
a dashboard or tool, come back for the calendar and note, and subscribe by email.

## Positioning

One platform that serves professionals (dashboards, tools, calendar) and
newcomers (Interview Prep, Break into Wall Street) from the same automated pipeline, dated and on the
record. The daily note is one module among others, not the centrepiece.

## Operating Context

- The close note is tied to the US market close and published per trading day.
- Visitors arrive from LinkedIn and TikTok as well as direct links.
- Channels: LinkedIn https://www.linkedin.com/company/andramarkets/ and TikTok
  https://www.tiktok.com/@andramarkets. No YouTube channel yet.
- Contact: andramarkets@gmail.com. The Contact us page (`contact/`, owner, 8 Nov
  2026) gives it with LinkedIn and TikTok; a Contact us button links there from
  the header (above 520px) and, on phones, from the foot of the page.

## Capabilities and Constraints

- Modules: dashboards (9, each on real data: sector
  heatmap, volatility term structure, global indices, FX majors, commodities,
  credit spreads, inflation and labour, watchlist breadth, cross-asset
  correlation; an earnings season tracker returns once it has a real source;
  no illustrative dashboard tiles; a tile waiting for data says "Data pending"), Lab tools, economic calendar, daily close note,
  Research Library, Fed & Rates, Interview Prep, Break into Wall Street. Learn
  was removed (owner, 30 Oct 2026); its addresses redirect.
- Fed & Rates (`fed-rates/`, owner-approved preview, 30 Oct 2026): its own
  section in the menu, not a dashboard; the Yield curve and Fed path dashboards
  were folded into it and their addresses redirect there. The target range and
  effective rate, the FOMC calendar with a countdown, next-meeting
  probabilities and the expected path (an Andra Markets calculation from CBOT
  fed funds futures, CME's FedWatch method), the Treasury curve 1M to 30Y
  against 1 week, 1 month and 1 year ago, 2s10s and 3m10y with inversion
  periods, the fed funds rate against CPI, core PCE and unemployment, and the
  10Y real yield with breakevens. Sources: the US Treasury and FRED (curve and
  history), the Federal Reserve, Yahoo Finance (futures and Cboe yield indices,
  delayed). Futures and four intraday yields refresh every 15 minutes while the
  NYSE is open; the rest daily. Owner accepted: no SOFR futures (no free
  source) and only four intraday points between official curves.
- Break into Wall Street (`break-into-wall-street/`, owner-approved preview,
  30 Oct 2026; renamed from Path to Wall Street, `careers/` redirects): a
  guide for students entering IB, S&T, asset management, equity research and
  hedge funds, especially from non-target universities and outside the US:
  the roles, a one-page CV with thirteen sample CVs (by division, profile and
  country), networking with 22 email
  templates, technical preparation, visas, certifications and resources. Its
  text lives in `data/path_to_wall_street.json`; it shows its "Last reviewed"
  date and is reviewed each quarter. The owner approved publishing after
  Claude's review.
  - Recruiting calendar (`recruiting-calendar/`, owner-approved preview,
    30 Oct 2026; replaced the timeline by academic year; its own section of
    the Careers menu since 1 Nov 2026, owner: it left the guide, and
    `break-into-wall-street/recruiting-calendar/` redirects): US only (owner's choice), about 70 banks, boutiques, asset managers,
    hedge funds and trading firms, by date and by firm, from
    `data/recruiting_calendar.json`. No free source lists firms' dates and the
    aggregators' terms forbid reuse, so the file is kept by hand from each
    firm's own careers site. Each date comes from the firm's own site; a row
    not yet re-checked by hand says so (owner, 30 Oct 2026: publish now,
    re-check later); an expected window comes from the last cycle and says
    what it rests on; never an invented date.
  - Technical preparation (`break-into-wall-street/technicals/<topic>/`,
    owner-approved preview, 30 Oct 2026): nine training pages (accounting,
    valuation, LBO, M&A, markets, rates and the Fed, a stock pitch,
    brainteasers and mental maths, behavioural and fit), each with what to
    know, a worked example, practice cards whose progress stays in the
    browser, and common mistakes; Brainteasers adds a timed mental maths drill.
    Content in `data/technicals/`, reviewed before publishing.
- Split screen (`split-screen/`, owner-approved mock and build, 24 Dec 2026): two, three or four whole
  Andra Markets on one screen, each opening on the homepage and used on its own (owner, 25 Dec 2026). Free, no account needed, from
  900px wide. Opened from the gear in the bar. A paid desktop app (Andra Desktop) with this same screen is an
  idea of the owner's, not built: it waits for licensed prices, the company (SL) and a price.
- Firms (`firms/`, owner-approved sketch, 1 Nov 2026): the ~70 firms of the
  Recruiting calendar with their type, the divisions and US offices their
  programmes name, and each programme's window and apply link, from
  `data/recruiting_calendar.json` only. Type chips use the calendar's own
  groups (Banks, Boutiques, Asset managers, Hedge funds, Trading and quant).
- Division test (`division-test/`, owner-approved mock and build, 5 Dec 2026):
  twelve questions on how the reader likes to work that recommend one of six
  divisions (IB, S&T, Quant trading, AM, ER, hedge funds), with the reasons and
  where to start on the site. Signed-in readers only; the result is kept in
  their account (Supabase Auth user data) and shown on the account page. Linked
  from the account page and the Careers map, not the menu. A guide, not a verdict.
- Terminal features (`terminal-features/`, owner-approved mock and build, 27 Dec 2026): a survey on the features readers
  want in the financial terminal InvestIQ and Andra Markets are planning: twelve questions in four parts, any number of
  answers, a field for the reader's own in each and a last open question. About features only: never price or who the
  reader is (owner). In English only, no account, one answer a browser. The results are the owner's alone, in Supabase
  (`docs/terminal-survey.sql`). Linked by the owner from the Forum, not from the menu, the search or the sitemap.
- CV builder (`cv-builder/`, owner-approved mock and build, 5 Dec 2026): the
  reader writes a one-page CV from any of the guide's thirteen sample CVs (or
  blank), sees it on the page as they type with a one-page meter and line checks,
  and prints it to PDF (US Letter or A4). Kept in the browser's localStorage
  (`andra-cv`) and never sent. Linked from each sample CV in the guide (Edit this
  template), the Careers map and the account page, not the menu.
- Application tracker (`application-tracker/`, owner-approved sketch, 1 Nov
  2026): the reader's applications (calendar programmes or their own), status,
  deadlines, next step, contacts and notes, kept in the browser's localStorage
  and never sent; the reader can export and import a copy of their own entries
  as a file (their data, not site data).
- Calendar (real data, owner-approved 22 Oct 2026): five weeks of market-moving
  releases and events for the US, euro area, UK, Japan and China, central bank
  decisions, minutes and key speeches, Treasury note and bond auctions, NYSE
  holidays and early closes, options expiry, the S&P 500 rebalance, the Fed
  blackout and one-off events, plus the next report of every company of the
  S&P 1500 (S&P 500, MidCap 400 and SmallCap 600). Dates from each publisher's own schedule; times in New York and
  Madrid; Previous and Actual from FRED, Eurostat, the ECB, the ONS, the Bank
  of England and TreasuryDirect, each Actual linked to its release. No
  consensus forecasts for economic releases (no reliable free source). Earnings: SPY,
  MDY and SPSM holdings for membership, Yahoo Finance for market cap, dates and EPS: the
  analysts' average estimate against the EPS the company reports on its own adjusted
  basis, there on the day (owner, 30 Nov 2026; until then the diluted EPS a year
  before against the diluted EPS, which waited weeks for the filing); an estimated
  date is never shown as confirmed and a report time Yahoo does not give is
  never guessed. A failing source keeps its last good copy with its date.
  Close notes link to their session's events from the calendar's first week.
  Earnings also cover every STOXX Europe 600 company (iShares
  holdings for membership) and the 900 largest listed in Japan, Taiwan, South
  Korea, Hong Kong, mainland China and India (Yahoo Finance, one listing each:
  the mainland A-share for dual listings, the Hong Kong listing for Chinese
  companies whose primary listing is in New York), ranked by market cap in
  dollars, with the report type when the EPS history makes it clear, EPS in the
  reporting currency, and every row's move on its first full session after the
  report against its benchmark.
- World markets (`world/`): 50 markets on one radar and eight measures (1M and
  YTD index return, 3M volatility, currency against the dollar, 10-year yield,
  GDP growth, inflation, unemployment), up to three compared, each figure with
  its official source and date (Yahoo Finance, OECD, World Bank, IMF); an axis
  with no free official figure stays empty.
- Market Map (`market-map/`, owner-approved sketch and build, 25 Dec 2026): the ports, airports, refineries, LNG terminals,
  mines, fields, power stations, chip plants, exchanges and central banks that move markets, with pipelines, railways and thirty
  sea routes, over satellite imagery; filtered by market, with the ships a day through each strait, a route planner that closes
  any passage and a measure. Since 26 Dec 2026 also: earthquakes, storms, volcanoes and heat near the places; closing a strait over
  all thirty routes; listed owners with their places; the last year day by day; what each country sells and to whom; turning a
  country or a place off to see who depends on it; the reader's portfolio on the map (kept on the device); satellite photographs
  back to 2009 or so; four stories; following a place by email (needs an account); and the map saved as an image. Since 1 Jan 2027 also Cameras: live streams placed by hand at the places that move markets, public traffic and road cameras and Windy's webcams, all free and each shown from its own source (`tools/cams_data.py`). Every figure has its source and year; the places are read once (`data/market-map/README.md`).
- FX (`fx/`): the agent's daily FX analysis after the US close (the dollar,
  G10 majors, emerging markets, rate differentials, levels, what is ahead),
  latest on top with an archive by date, shown only when its figure check
  passed and its session's close note is published; and a table of the dollar
  index, majors and key EM pairs with their moves, linked to the FX dashboard.
- Research Library (`research/`; a universe since 14 Dec 2026, owner-approved):
  every document the site holds, each a star in a galaxy of coloured points,
  all together and in no sections (owner, 14 Dec 2026):
  the weekly market reviews and research (owner-approved 30 Oct 2026), every
  filing read by the Filing Analyzer and every close note (which keep their
  archive at `reports/`). Pressing a point shows what it is and opens it: a
  report as its PDF, as it is, free to open and download (owner, 31 Oct
  2026; there is no web version of the text), a filing in the Filing
  Analyzer, a note on its page. "Galaxy" and "List" beside the search
  (phones 24 Dec 2026, every screen 28 Dec 2026, owner) switch to a list of
  every document, newest first, by topic (Reports among them) and date. A plain
  list stays for a browser that cannot draw the galaxy. A search field finds a document by its title, ticker, form or
  topic, lights the matches in the galaxy and flies to the one chosen
  (proposal, 15 Dec 2026).
  Your mind (owner, 15 Dec 2026; built as a proposal, hidden): a reader with an
  account saves documents and writes notes of their own, links them, and sees
  them as their own stars in the galaxy. It will be a paid feature, so nobody
  uses it yet and the page says "Your mind, coming soon": only accounts added by hand to `mind_members` (`docs/mind.sql`,
  not applied to the database yet). Notes are private to their reader. Before
  it opens: the privacy page must say what is kept, and the MCP server
  would read and write the same tables (today it reads the library only). Reports live in `data/reports/` (index.json plus one PDF each
  in `pdf/`, added by `tools/import_report.py`). Readers
  connect their own AI to the library through an MCP server (owner, 14 Dec 2026; open since 16 Dec 2026):
  the page carries the line "Connect your AI" with the server's address, and an AI connected to it can
  read every document of the library: each report's full text, each filing's brief, findings and pages,
  and each close note, besides the calendar, rates, companies, dashboards and more (owner, 16 Dec 2026:
  "quiero q la mcp lea todo"). Read only, no account. It is the Andra Markets MCP server, an edge function
  of the Supabase project (`supabase/functions/mcp/`). README, MCP server.
- Markets Interview Prep (`interview-prep/`, 30 Oct 2026): for students
  preparing for IB, S&T and asset management interviews. A weekly "What you
  need to know this week" block (five to seven topics, figures only from the
  week's close notes) and a question bank with model answers in six subjects,
  all from one file, `data/interview_prep.json`, updated weekly.
- Central banks (`central-banks/`, owner-approved sketch, 1 Nov 2026): the
  Fed, ECB, Bank of England and Bank of Japan in one table, each policy rate
  (target range, deposit facility rate, Bank Rate, policy rate) with its date,
  its last move in basis points and the next meeting with the days to it, and
  the four rates since 2019. Sources: the Federal Reserve via FRED, the ECB
  Data Portal (FRED as backup), the Bank of England's database (the BIS as
  backup), the BIS for the Bank of Japan; meeting dates from each bank's own
  calendar. The Fed's row links to Fed & Rates.
- Recession watch (`recession-watch/`, owner-approved sketch, 1 Nov 2026): the
  10Y-3M curve, the Sahm rule, initial jobless claims, the Baa credit spread
  and the Chicago Fed's NFCI, each with its latest reading, a plain reading
  against its own published definition (or the note that it has none) and its
  history since 1970 or its first observation, NBER recessions shaded. All
  from FRED. No forecast or probability of our own.
- Chart of the day (`chart-of-the-day/`, owner-approved sketch, 1 Nov 2026):
  one chart per session from its close note, chosen by a published rule (the
  chart that moved most against its previous 20 sessions), with a line from
  its figures, a quote from the note, the link to the note and Share; an
  archive by date. Nothing beyond the note's figures and words.
- Market history (`market-history/`, owner-approved sketch, 1 Nov 2026): the
  36 US episodes of Trade the History (the Trading Simulator until 2 Dec 2026) since 1928, each with the S&P 500 from
  peak to low and back, its fall, months to the low and to recover, the text
  as reviewed for the simulator, and a link to play it. S&P 500 daily closes,
  price only, Yahoo Finance ^GSPC, fetched at deploy.
- Interview simulator (`interview-simulator/`, owner-approved mock, 6 Dec
  2026): a mock interview answered aloud (the browser's own speech
  recognition writes it down; the audio is never kept) or typed. Six
  divisions: IB, S&T, AM/ER, PE, Quant and Fit; 10, 20 or 30 minutes (4, 8,
  12 questions, two minutes each). After each answer: the key points it used
  (found by word matching, not AI), the model answer and follow-up, and the
  reader's own rating. The report (score, by topic, what to work on, every
  answer) is kept in the account (Supabase table `interview_reports`,
  `docs/interviews.sql`, own rows only, last 300) when signed in, else in the
  browser (last 50), and can be shared as a card. AI corrections are left for
  a later paid option (owner, 6 Dec 2026). Questions come from the technical
  topics (now with Private equity and Probability and statistics) and the
  Interview Prep bank and weekly block; key points, tracks and same-question
  groups are kept by hand in `data/interview_simulator.json`.
- Your interviews (`account/interviews/`): every mock interview with its
  report, the score over time, each topic's share nailed, sharing and
  deletion; linked first on the account screen.
- Data sources, legal notice and privacy and cookies (`sources/`, `legal/`,
  `privacy/`), linked from the footer. The legal notice covers US, UK and EU
  readers. The operator's legal name, tax number, address and contact email
  are bracketed placeholders until the owner supplies them (Spanish law asks a
  site's publisher to identify itself).
  Reviewed 2 Nov 2026 (owner: "completely legal"): the privacy policy now lists
  every storage key the site uses (the Application tracker, the Interview
  simulator and page moves were missing), the Gmail mailbox, the legal basis
  and a 12-month limit for emails, and that no automated decisions are made;
  the legal notice says the content is commentary, not MAR investment
  recommendations, and that machine-drafted pages say so (AI Act art. 50).
  The owner (2 Nov 2026) receives no emails, earns nothing from the site or
  anyone and holds no positions: the notice now says that neither Andra
  Markets nor its operator holds a position in any instrument the reports
  discuss, and that a report will say so if that changes. The privacy
  policy names the owner as the data controller (GDPR art. 13; owner's
  choice, 2 Nov 2026, over forming a company now or naming no one).
- One site with a light (default) and dark theme, toggle remembered per visitor.
- Undecided: dashboard names and count, study list, data sources, publication
  time, newsletter platform (Substack, Beehiiv or Ghost), a YouTube channel.
  The site uses labelled placeholders until each is decided.

## Brand Commitments

- Name: Andra Markets. All copy in English.
- `andra-horse.png` is the brand mark (engraved rearing horse on black). Do not
  redraw, recolor, crop or replace it without owner approval. The owner
  approved showing it on light grounds via a CSS invert + grayscale + multiply
  treatment that leaves the file untouched.
- Published only as Andra Markets: no personal names anywhere on the site,
  the legal notice included (owner, 30 Oct 2026), with one exception: the
  privacy policy names the owner, Pablo Ballesteros Sánchez, as the data
  controller, as GDPR article 13 requires (owner, 2 Nov 2026: "completely
  legal"). His name appears nowhere else. While the site has no economic
  activity (no income, sales, ads, sponsorship or affiliate links) the legal
  notice names only Andra Markets and a brand contact email. Before any
  monetisation (newsletter sponsorship, paid tier) the owner will form a
  company (SL), and the legal notice will then carry its name, CIF and
  registered address as LSSI article 10 requires. Never publish the owner's
  DNI or home address.
- Owner-approved derivatives of the mark: the favicon and touch icon are a
  head-and-neck crop (the owner asked for "a favicon (head and neck crop of the
  horse)" and approved it as shown); the social share image uses the full horse.
  No other crop is approved.
- Sans-serif only, everywhere, including fallbacks (CLAUDE.md rule 2).
- Owner approves visual decisions before real pages are built (CLAUDE.md rule 1).
  The homepage direction was approved as final; DESIGN.md is the system.
- Tone: premium and serious, never playful. References the owner likes for
  their principles (not their look): spacex.com, canyon.com, quartr.com.
- Red and green mean a rise or a fall, and nothing else: inside charts and on every figure that shows a move, always with its + or − sign; labels, prose and headings stay in ink (owner's rule, 22 Oct 2026).

## Evidence on Hand

- `andra-horse.png` (brand mark).
- The daily close notes, imported from the agent repo (`data/notes/`): the
  note text and the ten closing levels the tape shows, from Yahoo Finance and
  FRED. The note PDFs and full fact packs stay in the agent repo.
- No other market data, subscriber counts, testimonials or press exist yet.
  Never invent numbers: use placeholders such as `[live]` and `[date]`.

## Business Model

Recorded for direction only. **No paid feature is built yet.**

### Free tier (open to everyone, on this site)

The daily close note, readable on the web and shareable by link; dashboards;
the economic calendar; Lab tools; the Research Library; Fed & Rates;
Interview Prep; Break into Wall Street.

The site never offers downloads: no note PDF, no verified facts file, no data
behind the dashboards. Two exceptions: the Research Library publishes its
reports as PDFs (owner, 31 Oct 2026), and (owner, 30 Oct 2026) Fed & Rates
charts can be saved as a PNG image, made in the browser, carrying the mark,
the title, the source and the date; never the figures behind them. This repo is public, so PDFs and full fact packs are
never committed here, apart from the Research Library's report PDFs; they stay in the agent repo and its artifacts.

### Paid subscription (future, not built)

- An exclusive weekly report.
- A company deep dive every two weeks, produced with the research agent and
  reviewed by the owner, with a downloadable Excel valuation model.
- Earnings previews and reviews for major companies during earnings season.
- Subscriber polls to choose the next company to analyse.
- Extras: the full report archive, PDF downloads, the data downloads behind
  the dashboards (including the verified facts file), early access to Lab tools.
- **Never:** model portfolios or buy and sell lists (regulatory risk). Your
  fund (`simulators/your-fund/`, 11 Nov 2026) is not one: it is the reader's own
  paper fund, kept in their browser, and the site suggests no trade in it.

Delivery and payments run on a newsletter platform (Substack, Beehiiv or
Ghost, not chosen yet), linked from the site. No payments on this site.

### Accounts (owner, 2 Dec 2026)

Readers can open a free account on `account/` with an email address and a
password (owner, 2 Dec 2026: "un sistema de iniciar sesion de toda la vida";
the first version, a link by email and no password, lasted a few hours). The
address is confirmed once with a link sent by email, and a forgotten password
is reset the same way. This replaces the earlier rule of "no custom
accounts or logins on this site". Nothing on the site requires an account.
For now an account is the sign-in alone: what a reader keeps in the tools
(tracker, fund, games) still lives in their browser. Keeping those in the
account, so they follow the reader across devices, is the next step and not
built yet. Accounts are kept by Supabase Auth (README, Accounts).

### Leagues (owner, 2 Dec 2026)

The first thing an account is for. The Trading Simulator's session of the day
is played as a league on `leagues/`: one session each weekday, one attempt
each, scored in points against the S&P 500 held from the open to the close.
Since 3 Dec 2026 the session is invented by the server (owner: "que no se
pueda mirar la sesión antes de operarla"): the same kind of day for everyone,
a path of its own for each player. Five divisions named after a horse's gaits (Walk, Trot,
Canter, Gallop and Andra at the top), groups of 30, a week from Monday to
Friday that counts the best four sessions; when a week closes the first five
of a group go up and the last five go down. Tables for the day, the month and
the year; leagues among friends by invitation (up to 50); a card to share a
place on social networks. No prize and nothing to buy.

Nobody can read a session before trading it (owner, 3 Dec 2026). The server
draws each player's session from a secret and hands it out a minute at a time,
at its own pace (a candle every six seconds, about eight minutes, no pause;
owner, 3 Dec 2026: the first pace, four minutes, was too fast); it fills every order itself,
at the open of the first minute not yet handed out, and works the score out
from its own fills. A second account gets a different path. An administrator
(the owner's account, `league_admins`) can see a session whole.

Every player has a record (sessions, weeks, honours) that anyone can open; a
finished session can be watched trade by trade once its league day is over; a
month is a season, and Honours names the first three people of each month and
year. The player who starts a league can expel a member; an administrator can
shut a player out of the leagues, which deletes their scores.

Since 3 Dec 2026 the terminal also has (owner: "añade absolutamente todo eso", from the list of what a trader would miss): a key for every action with a list behind `?`; a layout that comes back; a ruler, hidden drawings and alerts that pause; VWAP, a volume profile and Ichimoku; a first target that closes part of a position, Stop to breakeven, and the cost of spread and slippage on each fill; a real-time speed (six and a half hours, as in the market) and one-minute candles in an invented session; a calendar of invented news in invented and league sessions, built from the day's own shock and turn, so it tells when news comes and never which way it goes (the league's server sends the times at the start and each figure at its minute); the session's numbers in the review (won, average win and loss, profit factor, drawdown, losing run, hold, costs, by hour, by market); and options (Black-Scholes on the session's own volatility, with a smile) and index futures, in the Trading Simulator only, closed at the bell.

The Trading Simulator also plays invented sessions alone ("Invented session"):
the same generator, drawn in the browser, for the eight markets and fifty
large companies with made-up prices. The tickers are real names; the page says
that the prices never happened.

Empty seats are held by bots so a table is never empty (owner: "llénalo de
bots al principio"). They were marked "bot" wherever they appeared until 11 Dec 2026, when the
owner removed the mark ("no quiero que ponga bot"). How it works still says
that empty seats are held by bots and what they do.

An on-demand equity research agent is a possible later tier. Not planned now.


### Forum (owner, 6 Dec 2026)

A free chat room for readers on `forum/`: "un foro libre, en el que no haya
temas determinados, tú inicias sesión y hablas", "como un grupo de wasap". One
room, no topics; in English, but any language is welcome. Anyone can read it;
writing needs an account and a public name (the Leagues' own). Text only: no
photos or videos, links only to the site's own pages, `$TICKER` linked to its
page. Emoji reactions, replies that quote a message. Three rules: be kind, no
buy or sell calls, no promotion (the full rules are in the legal notice).
Readers report messages; administrators delete them and shut readers out.
Messages are public and kept until deleted; deleting an account deletes its
messages.

Charts in the forum (owner, 6 Dec 2026, "podemos hacer que cada usuario pueda
generar un gráfico, pintar o poner indicadores y mandarlo?", mock approved:
"apruebo todo"): "+" beside the field, Make a chart. A reader picks one of the
terminal's markets or a company the site follows, the days, candles or line,
the terminal's indicators, draws on it and sends it. It travels as a recipe,
never a picture, and every reader's browser draws it from the site's own daily
prices; its days are fixed when it is sent. A company's chart goes back as far
as the site keeps its returns (about three years), so one sent today can no
longer be drawn once its first day falls out of that window: it then says so.

The site's own charts too (owner, 6 Dec 2026: "también los ya hechos"): "+",
Send a chart of the site, picks any chart of any close note, and "Send to the
forum" sits under every chart of a close note and on the chart of the day. The
chart travels as the note's date and which chart, and is drawn from the note's
own page, exactly as published that day.

### Rollout

1. Launch a free newsletter carrying the daily note, to build an audience.
   The site's email signup links to the newsletter platform once it exists;
   until then it is a placeholder.
2. Open the paid tier later, only after legal advice on the rules for
   publishing investment research.

## Product Principles

1. On the record: every number is dated and sourced, or it is a placeholder.
2. Cadence is the product: the daily note is always one click away.
3. Serve both readers: a recruiter judges rigor in seconds; a follower finds
   today's note in one tap.
4. Restraint signals seriousness: little text per screen, no hype.

## Accessibility & Inclusion

WCAG 2.2 AA contrast; full keyboard support; motion honors
`prefers-reduced-motion`; must work well on phones.
