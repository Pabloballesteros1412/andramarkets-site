"""Legal notice and privacy policy text for /legal/ and /privacy/.

Each page is a list of (id, heading, html). Text in [square brackets] is a
placeholder the owner fills in; build_site.py marks it with fill(). Keep both
pages in plain English and in line with what the site actually does: when a
cookie, a vendor or the newsletter changes, change the privacy policy too.
Both should be reviewed by a qualified lawyer before the paid tier opens.
"""

LEGAL_UPDATED = "2026-12-26"
PRIVACY_UPDATED = "2026-12-25"

LEGAL = [
    ("publisher", "Who publishes this site",
     "<p>This website is published by Pablo Ballesteros S&aacute;nchez, based in Spain, under the name Andra Markets. "
     "Contact: <a href=\"mailto:andramarkets@gmail.com\">andramarkets@gmail.com</a>.</p><p>Andra Markets is a "
     "non-commercial publication: it has no income, sells nothing and carries no advertising, sponsorship or affiliate "
     "links. When it starts any economic activity, such as a paid subscription, this notice will give the full "
     "identification details of the person or company that runs it, as Article 10 of Spanish Law 34/2002 on information "
     "society services and electronic commerce (LSSI) requires.</p><p>Andra Markets publishes market research (daily close "
     "notes, weekly market reviews and research reports), market data, an economic calendar, interactive tools, simulators "
     "and a league, a forum, and educational and careers material.</p><p>The site is written in English. Its other "
     "languages are machine translations offered for convenience: where one differs, the English text is the one that "
     "counts.</p>"),

    ("not-advice", "Not investment advice",
     "<p>Everything on this site is general information for educational and informational purposes. It does not take into "
     "account the objectives, financial situation or needs of any person, and it is not investment, financial, legal, tax "
     "or accounting advice.</p><p>Nothing on this site is a personal recommendation, or an offer or solicitation to buy or "
     "sell any security, currency, commodity or other financial instrument, or to adopt any investment strategy. Andra "
     "Markets does not answer questions about what any individual should buy, sell or hold.</p><p>Andra Markets is not "
     "authorised or registered as an investment firm, investment adviser or broker by the Spanish CNMV, the UK Financial "
     "Conduct Authority, the US Securities and Exchange Commission or any other regulator. Before making an investment "
     "decision, consider whether it suits your circumstances and, if you need advice, speak to an authorised adviser.</p>"),

    ("research", "How to read our research",
     "<p>Each report is dated and states its sources. Reports separate facts (published figures) from interpretation and "
     "opinion. Opinions are those of Andra Markets on the date of publication, may change without notice, and Andra Markets "
     "has no obligation to update a report after it is published. Some reports say which shares, bonds or funds Andra "
     "Markets prefers: see <a href=\"#recommendations\">Opinions on specific investments</a>, below.</p><p>Reports are "
     "produced with an automated pipeline: the figures are collected from the sources listed on the <a "
     "href=\"../sources/\">data sources</a> page, the text is drafted by a language model and every figure in it is checked "
     "against the session's verified data before publication. Every page whose text is machine-drafted says so where it is "
     "read, as the EU Artificial Intelligence Act (Regulation (EU) 2024/1689, Article 50) requires. The <a "
     "href=\"../methodology/\">methodology</a> explains the process.</p><p>Illustrations in research reports may be "
     "generated with AI tools; each report says so in its methodology. They are artwork, not photographs, and do not depict "
     "real events.</p><p>Andra Markets has no research team. Any content signed or described as by &ldquo;the desk&rdquo;, "
     "&ldquo;the desk view&rdquo;, &ldquo;Global Markets Research&rdquo;, an analyst, a strategist or a similar team or "
     "role, including handwritten-style notes and highlights in reports, is generated with artificial intelligence. It does "
     "not come from a human desk or analyst, and it is published under the editorial responsibility of Andra "
     "Markets.</p><p>The findings of the <a href=\"../analyzer/\">Filing Analyzer</a> are chosen and labelled by a language "
     "model that reads the company's filing. Every quotation is checked word for word against the filing, but the choice of "
     "findings, and whether each reads well or badly, is the model's, and it may miss something that "
     "matters.</p><p>Interview Prep model answers, Break into Wall Street and the technical training pages are educational. "
     "Lab tools, simulators, backtests and diagrams marked Illustrative are hypothetical and are not a record of any real "
     "portfolio.</p>"),

    ("recommendations", "Opinions on specific investments",
     "<p>Close notes and most pages of this site describe markets and recommend nothing. Some research reports go further: "
     "they say which companies, bonds, funds or currencies Andra Markets prefers or is cautious about, and why. They do not tell anyone to buy, sell or hold. Such "
     "an opinion, addressed to the public, may be an investment recommendation under Article 3(1)(35) of the EU Market "
     "Abuse Regulation (No 596/2014), and these are the disclosures that Article 20 of that Regulation and Delegated "
     "Regulation (EU) 2016/958 ask for:</p><ul class=\"ruled\"><li><b>Who produces them.</b> Pablo Ballesteros "
     "S&aacute;nchez, publisher of Andra Markets, is responsible for every report. The text is drafted by a language model, "
     "as How to read our research explains. Andra Markets is not an investment firm or a credit institution, no authority "
     "supervises its reports, and it follows no industry code for them.</li><li><b>Interests and conflicts.</b> They are "
     "stated under <a href=\"#conflicts\">Conflicts of interest</a>, below.</li><li><b>What the words mean.</b> &ldquo;We "
     "prefer&rdquo; means that, on the evidence in the report, Andra Markets finds that investment more attractive than the "
     "others it names; &ldquo;cautious&rdquo; means less, and &ldquo;neutral&rdquo; neither. They are opinions, not positions: "
     "Andra Markets holds none. "
     "They are not ratings, and nobody's circumstances are taken into account. On 25 December 2026 the wording of 219 "
     "reports already published was revised to take out phrases that read as calls to buy, sell, hold or avoid, and the "
     "prices some of them named; the data, the analysis and the dates did not change.</li><li><b>Basis.</b> Published accounts, official statistics and "
     "market prices, which each report names with its method. Multiples and returns are simple arithmetic on those figures; "
     "where a report makes an estimate of its own it says how, and the forecasts and targets of others are named as theirs.</li><li><b>Prices and "
     "dates.</b> Prices are the closes of the date the report states.</li><li><b>Horizon and updates.</b> Unless a report "
     "gives one, an opinion has no set horizon and speaks only for its date. Reports are not updated on a schedule: a later "
     "report on the same subject replaces the earlier one. The <a href=\"../research/\">Research Library</a> lists every "
     "report with its date.</li><li><b>Risk.</b> Any investment named can lose part or all of its value. An opinion depends "
     "on assumptions about growth, interest rates, prices and policy that can prove wrong, and it can change with any of "
     "them.</li></ul>"),

    ("tools", "Portfolio tools, simulators and leagues",
     "<p>The <a href=\"../portfolio-monitor/\">Portfolio monitor</a>, the portfolio analyser and the Portfolio Builder "
     "describe what you enter: value, weights, past returns, risk, dividends and dates, by the same fixed calculations for "
     "everyone. They do not tell you what to buy, sell or hold, do not judge whether a portfolio suits you, and are not "
     "investment advice or portfolio management. Analysts' figures shown there are third parties' published averages. The "
     "past figures carry today's holdings back in time and are not your account's real history; dividends ahead and "
     "&ldquo;what if&rdquo; results are estimates. What counts for your account and your tax is your broker's own "
     "statement.</p><p>The Portfolio monitor only reads. It cannot place an order, move money or touch a wallet, and Andra "
     "Markets never asks for your broker's password, or for a wallet's keys or recovery phrase: do not give them to anyone "
     "who asks in its name. It is not affiliated with, endorsed by or paid by Interactive Brokers, Ledger, Trezor or any "
     "other broker or wallet it names, and naming one is not a recommendation of it. Check that your broker's terms let you "
     "use its reports in this way.</p><p>Your fund, the simulators, the leagues and every backtest use paper money. Their "
     "results are hypothetical: they simplify costs, leave out taxes and the effect of real orders on prices, and say nothing about what you "
     "would earn with real money. The <a href=\"../leagues/\">leagues</a> are a free game with no entry fee and no prize. "
     "Seats that no reader has taken are held by bots, as How it works on that page says. An administrator may shut out a "
     "player who cheats or whose public name breaks the forum rules.</p>"),

    ("crypto", "Crypto-assets",
     "<p>The <a href=\"../crypto/\">Crypto</a> pages are information, not an offer or a promotion. Andra Markets is not a "
     "crypto-asset service provider under Regulation (EU) 2023/1114 (MiCA), does not buy, sell, exchange or hold "
     "crypto-assets for anyone, and is paid by no project or exchange. Crypto-assets are very volatile, may lose all their "
     "value, may be hard to sell, and are not covered by deposit guarantee or investor compensation schemes.</p><p>The "
     "probabilities on the prediction markets screen are other people's prices, shown as data. They are not an invitation "
     "to trade on those markets, which are not allowed in every country.</p>"),

    ("accounts", "Accounts",
     "<p>An account is free and optional. Give an email address that is yours, keep your password to yourself, and use the "
     "account only for yourself. Do not use the site to break the law, to get round its limits or to reach what belongs to "
     "other readers. An account that does may be limited or closed; you will be told why by email, and can answer. You can "
     "delete your account whenever you like. The site is free and may change, stop a feature or be unavailable. How your "
     "data is handled is in <a href=\"../privacy/\">Privacy and cookies</a>.</p>"),

    ("careers", "Careers pages",
     "<p>The Careers pages (Break into Wall Street, Interview Prep, the Interview simulator, the Recruiting calendar, "
     "Firms, the Application tracker, the division test and the CV builder) are general educational material for students. "
     "They are not careers, legal or immigration advice, and nothing on them promises an interview, an offer or a visa. The "
     "division test's recommendation and the CV builder's checks are suggestions worked out by fixed rules from what you "
     "enter; the sample CVs are examples, and every name, firm and figure in them is made up.</p><p>Programmes, dates and "
     "links in the Recruiting calendar and on Firms are collected from the firms' public pages and other public sources, "
     "and some are estimates. Firms change them without notice, so always confirm them on the firm's own site before you "
     "apply. Visa rules change too: check them with the official authority.</p><p>Andra Markets is not a recruiter or an "
     "employment agency. It is not affiliated with, endorsed by or paid by any firm the Careers pages name, and it passes "
     "no application, CV or detail about you to any firm. What you write in the Application tracker and the CV builder "
     "stays in your browser.</p>"),

    ("conflicts", "Conflicts of interest",
     "<p>Andra Markets receives no payment from anyone: not from the companies or issuers it writes about, nor from any "
     "data provider, broker, exchange, wallet maker or platform, and it publishes no sponsored research. It uses services of some companies it may write about, such as Alphabet, Cloudflare and Microsoft (GitHub), on the terms open to anyone.</p><p>Neither Andra Markets nor its operator holds a position in any "
     "instrument the reports discuss specifically. If that ever changes, the report concerned will say so clearly, and no "
     "one at Andra Markets will trade on a report before it is published.</p>"),

    ("performance", "Past performance and forecasts",
     "<p>Past performance is not a reliable indicator of future results. The value of investments and the income from them "
     "can fall as well as rise, and investors may get back less than they invested. Changes in exchange rates can affect "
     "the value of investments in other currencies.</p><p>Market expectations, forecasts and scenarios on this site are not "
     "guarantees of future events or returns.</p>"),

    ("data", "Data, errors and delays",
     "<p>Market and economic data come from third parties, listed on the <a href=\"../sources/\">data sources</a> page. "
     "Most prices are closing prices. Those marked live, on Live Markets, Crypto, the Portfolio monitor and the tape on the "
     "home page, come from a public source by the minute, may be delayed and are not an exchange's official feed. Economic "
     "figures are revised after release. Data may be incomplete, late or wrong, a source may fail, and the site may show a "
     "source's last good figures, with their date, until the next good read.</p><p>Andra Markets checks figures carefully "
     "but gives no warranty that any content is accurate, complete or up to date, and the site should not be used for "
     "trading decisions. When an error is found it is corrected as the methodology describes.</p>"),

    ("ip", "Intellectual property",
     "<p>The text, reports, charts, tables, tools, design, the Andra Markets name and the horse mark are the property of "
     "Andra Markets or are used under licence, and are protected by intellectual property law. &copy; Andra Markets. All "
     "rights reserved.</p><p>You may read the site, share links to any page and quote short extracts with attribution to "
     "Andra Markets and a link to the source. You may not reproduce, republish, sell or redistribute the content, scrape it "
     "systematically or use it to train machine learning models without written permission. You may let an AI assistant of "
     "your own read it through the address the <a href=\"../research/\">Research Library</a> gives under Connect your AI, "
     "for your personal use.</p><p>Third-party data remain the property of their providers. Company names, tickers and "
     "logos belong to their owners and are used only to identify the companies.</p><p>The Inter and Schibsted Grotesk "
     "typefaces are used under the SIL Open Font License 1.1, MapLibre GL JS under the BSD 3-Clause licence, and parts of "
     "the interface derive from BEUI by Saurabh Chauhan under the MIT licence; the licence texts are published with the "
     "site's assets.</p>"),

    ("us", "Users in the United States",
     "<p>Andra Markets is not registered as an investment adviser with the SEC or any state. Its content is impersonal, "
     "general commentary published on a regular schedule for a general audience, and is not tailored to any reader. Nothing "
     "on the site is an offer of securities.</p>"),

    ("uk", "Users in the United Kingdom",
     "<p>Andra Markets is not authorised or regulated by the Financial Conduct Authority. Nothing on this site is intended "
     "as an invitation or inducement to engage in investment activity, and no content is made available for the purpose of "
     "promoting a particular investment.</p>"),

    ("eu", "Users in the European Union",
     "<p>Andra Markets is not an investment firm under MiFID II and is not registered with the CNMV or any other national "
     "competent authority. It gives no personalised investment advice, which only authorised firms may give, to anyone. Its "
     "content is market commentary, education and research addressed to the public. Where a research report favours or "
     "disfavours a specific investment, the disclosures under <a href=\"#recommendations\">Opinions on specific "
     "investments</a> apply.</p>"),

    ("forum", "Forum rules",
     "<p>The <a href=\"../forum/\">forum</a> is one chat room for readers. Anyone can read it; to write in it you need an "
     "account and a public name. Messages are public, are kept until their writer or an administrator deletes them, and are "
     "the views of the reader who wrote them, not of Andra Markets.</p><ol class=\"ruled\"><li><b>Be kind.</b> No insults, "
     "harassment, threats or hate, and nothing about another person's private life.</li><li><b>No buy or sell calls.</b> "
     "Talk about markets, but do not tell anyone to buy, sell or hold anything, and do not offer to manage money or give "
     "signals. Nothing in the forum is investment advice, from anyone (see Not investment advice above).</li><li><b>No "
     "promotion.</b> No advertising, referral links, paid groups, spam, or schemes to move a price.</li></ol><p>Also not "
     "allowed: anything illegal, other people's personal data, and pretending to be someone else, including Andra Markets. "
     "The forum takes text, charts made in its chart maker from this site's prices (the rules apply to the words and "
     "drawings on a chart too) and the charts of this site's close notes, and links only to pages of this site. No photos, "
     "videos or files in messages. Everything on a profile (the photo, the line about you, the description, the LinkedIn "
     "link and the rest) follows these rules too: the photo must be your own or one you may use, and nobody else's "
     "likeness.</p><p>Anyone signed in can report a message from its menu. Administrators, who are people, read the reports "
     "and may delete a message or a profile's contents, or shut a reader out of the forum or the leagues, when a rule here "
     "or the law is broken. The only automatic limits are on how many messages can be sent in a minute, how long they are "
     "and what they may link to; no software judges what you write.</p><p><b>Reporting something unlawful.</b> Anyone, with "
     "or without an account, can write to <a href=\"mailto:andramarkets@gmail.com\">andramarkets@gmail.com</a> and say "
     "where it is (the public name, the day and the time of the message), why it is unlawful, their name and email address, "
     "and that they believe in good faith that the report is accurate. We confirm that we have it, a person looks at it "
     "without undue delay, and we reply with the decision.</p><p><b>If we act on what you wrote.</b> We tell you by email "
     "what was done, for how long, and the facts and the rule or law behind it. You can answer to the same address and a "
     "person will look at it again, and you can always go to the courts.</p><p>That address is also the single point of "
     "contact, for readers and for authorities, under Articles 11 and 12 of the EU Digital Services Act (Regulation (EU) "
     "2022/2065), in English or Spanish.</p>"),
    ("links", "Links to other websites",
     "<p>The site links to third-party websites, such as data publishers and the Andra Markets pages on LinkedIn and "
     "TikTok. The only third-party content it embeds is the satellite imagery of NASA and Esri under the maps of the Hedge "
     "Fund Data screens and the Market Map. A link is not an endorsement. Andra Markets is not responsible for the content or practices of "
     "other websites, which are governed by their own terms.</p>"),

    ("liability", "Limitation of liability",
     "<p>To the fullest extent permitted by law, Andra Markets is not liable for any loss or damage arising from the use "
     "of, or reliance on, this site or its content, including investment losses. Nothing in this notice limits liability "
     "that cannot be limited by law, or any right you have as a consumer.</p>"),

    ("law", "Changes and governing law",
     "<p>This notice may be updated; the date of the latest version is shown below. It is governed by Spanish law. If you "
     "are a consumer, you keep the protection of the mandatory laws of the country where you live and may bring a claim "
     "there.</p>"),
]

PRIVACY = [
    ("controller", "Who is responsible",
     "<p>Andra Markets is run by Pablo Ballesteros S&aacute;nchez, based in Spain, who is the controller of any personal "
     "data processed through this site under the General Data Protection Regulation (EU) 2016/679 and Spanish Organic Law "
     "3/2018. Contact: <a href=\"mailto:andramarkets@gmail.com\">andramarkets@gmail.com</a>. The site collects almost no "
     "personal data (see below).</p>"),

    ("account", "Your account",
     "<p>An account is optional: the research, the data and most tools work without one. You need one only for what is kept "
     "under your name (the Portfolio monitor, the division test, playing in the leagues, writing in the forum) and for the "
     "Filing Analyzer. If you open one on the <a href=\"../account/\">account page</a>, we keep the email address you give, "
     "the date the account was created and the last time you signed in, and your password in a scrambled form (a hash) from "
     "which it cannot be read, by us or by anyone else. We ask for nothing else: no name and no payment details.</p><p>Your "
     "address is used only for the account: one email to confirm the address when you create the account, one each time "
     "you ask to reset your password, and the alerts of the Market Map if you follow a place there. It is not used for a newsletter or for marketing, and it is not shared or "
     "sold.</p><p>If you play in the <a href=\"../leagues/\">leagues</a>, you choose a public name, and we keep it with the "
     "score of each league session you send, your division and the leagues you start or join. Other players see your public "
     "name, your division and your scores in the tables; your email address is never shown. The trades you make in a league "
     "session are made on the server and kept with it: you can watch your own sessions again, and once a league day is over "
     "other players can watch any session of that day, trade by trade, under its player's public name. An administrator may "
     "shut a player out of the leagues for cheating or for breaking the rules. We then keep a code worked out from that "
     "player's email address (a hash, not the address itself), so that the same address cannot come back under another "
     "name. It is kept until the ban is lifted, even if the account is deleted.</p><p>If you write in the <a "
     "href=\"../forum/\">forum</a>, we keep each message you send, the message it answers, the page of this site it links "
     "to, the chart it carries (its market, days, indicators and drawings) and when you sent it, and the reactions you "
     "give. Everyone can read your messages under your public name and division; your email address is never shown. While "
     "the forum is open in your browser we also note when you were last there, to show who is here now. A message you or an "
     "administrator delete leaves only the words &ldquo;This message was deleted&rdquo;. Reports you send are seen only by "
     "administrators.</p><p>If you fill in <b>your profile</b> in Settings on the account page, we keep what you put there: "
     "a photo, a line about you of up to 80 characters, where you study or work, the city you are based in, the field you "
     "are aiming for and where you are in your career (each chosen from a short list), a description of up to 500 "
     "characters and the address of your LinkedIn page. All of it is optional and public: the photo is shown beside your "
     "messages in the forum, and the rest on your card there, to anyone, signed in or not, unless you choose in Settings, "
     "Privacy to show your card to signed-in readers only; your photo, public name and division are shown to everyone "
     "either way. The photo is cut to a small square in your browser before it is sent; the picture you chose is never "
     "sent. You can change or remove any of it at any time in Settings, and an administrator may remove it if it breaks the "
     "forum rules.</p><p>In <b>Settings, Privacy</b> you also choose whether you are listed in the forum&rsquo;s "
     "&ldquo;Here now&rdquo;, whether your card links to your League record, and whether it shows the division your "
     "division test recommended or your best mock interview score. The last two are off until you turn them on. We keep "
     "those choices with your profile. In Settings, Your data you can download, as one file made for you at that moment, "
     "what your account holds: its email address and dates, your profile, your league sessions, trades, weekly places and "
     "private leagues, your forum messages and reactions, how many reports you sent, your division test result, your mock "
     "interview reports, the places you follow on the "
     "Market Map, and the brokers, wallets and holdings of your Portfolio monitor. The one thing left out is your "
     "Interactive Brokers token, for your safety: the file could be read by anyone who gets hold of it.</p><p>If you take "
     "the <a href=\"../division-test/\">division test</a>, we keep its result with your account: the division it "
     "recommends, the share each division scored, your answers and the date. Only you see it, on the test's page and the "
     "account page; taking the test again replaces it.</p><p>If you finish a mock interview in the <a "
     "href=\"../interview-simulator/\">Interview simulator</a> while signed in, we keep its report with your account: the "
     "division, the length, the date, each question with your rating, the time you took, which key points your answer used, "
     "your score and your answer as text, as you typed it or as your browser wrote it down. Never the sound of your voice. "
     "Only you see your reports, in <a href=\"../account/interviews/\">Your interviews</a>, where you can delete one or all "
     "of them; we keep the last 300.</p><p>If you follow a place on the <a href=\"../market-map/\">Market Map</a>, we keep "
     "the place, the language you read the site in and which alerts we have sent you, and we write to your address when an "
     "earthquake, a storm or an active volcano is near it, or when the ships through a strait you follow fall sharply. "
     "Stop following the place, or press the link at the foot of any alert, and the emails stop.</p><p>If you add a broker or a crypto wallet to the <a "
     "href=\"../portfolio-monitor/\">Portfolio monitor</a>, we keep the holdings you add: each one's name and codes, "
     "quantity, price or value, cost and dates where you give them, your cash, and the broker's or wallet's name. A file "
     "you download from a broker or a wallet is read in your browser and never sent, addresses included. We never ask for a "
     "wallet's keys or recovery phrase. If you connect Interactive Brokers, we also keep the reporting token you give, "
     "encrypted, its Query ID and the holdings of the last report, without your account number or name. The token can only "
     "fetch reports: it cannot place orders or move money. We send it to Interactive Brokers and to no one else, when you "
     "connect and when a report is asked for. To price your holdings, your browser asks our data service (Cloudflare "
     "Workers, below) for the prices and headlines of their symbols; it sends the symbols alone, never quantities, values, "
     "your name or your account. Only you see your portfolio, and it is not used for anything else. Deleting a broker on "
     "that page removes what we keep of it at once. The simulated broker shown before you add one is made in your browser "
     "and not kept.</p><p>You can delete your account at any time on the account page (Delete my account). The account, its "
     "email address, your profile and its photo, any division test result, your mock interview reports, the brokers and "
     "wallets of your Portfolio monitor with their holdings and token, the places you follow on the Market Map, your forum "
     "messages and reactions and, if you played "
     "in the leagues, your public name and your scores are then removed at once. The only thing that stays is the code of a "
     "league ban, if there was one (above). Any copy our provider keeps to recover from a failure is overwritten in time.</p>"),

    ("collect", "What we collect",
     "<p>Very little. The site has no advertising and no tracking pixels, and Andra Markets sets no cookies.</p><p>If you "
     "answer the <a href=\"../terminal-features/\">survey on our terminal</a>, we keep the features you pick, what you write, "
     "when you sent it and a random number made in your browser, so that changing your answers replaces them. We do not keep "
     "your name, your email address or your account with them, so please write nothing personal there. Only Andra Markets and "
     "InvestIQ see the answers, and they are used only to decide what the terminal should do.</p><p>The site "
     "collects an email address only if you open an account (see Your account, above). If a newsletter launches, this "
     "policy will name the newsletter platform and explain how your address is used before any address is collected.</p>"),

    ("storage", "Cookies and storage on your device",
     "<p>Andra Markets sets no cookies. A few features keep a small note in your browser's storage so they work as you "
     "expect. Each one stays on your device and is used only for the feature you are using. None is sent to us or to anyone "
     "else, except your answers to the survey on our terminal, when you press Send, and the sign-in note of an account, which your browser presents to the accounts service to show that you are "
     "signed in. Besides that note, only the Application tracker, the CV builder and the Interview simulator can hold "
     "personal details, and only those you type or say into them:</p><ul class=\"ruled\"><li><b>andra-session</b> (local "
     "storage): only if you sign in to an account. It keeps you signed in on this device: your email address and the keys "
     "of your session. Signing out or deleting the account removes it.</li><li><b>andra-tq-</b> and <b>andra-md-</b> "
     "followed by the topic (local storage): your progress on the practice cards and your best score in the mental maths "
     "drill on the technical training pages.</li><li><b>andra-term-games</b>, <b>andra-term-intra</b>, "
     "<b>andra-term-panic</b> and <b>andra-fed-games</b> (local storage): your last 100 results in the simulators, so you "
     "can compare your games.</li><li><b>andra-term-layout-</b> followed by the simulator, <b>andra-term-ind</b>, "
     "<b>andra-term-chart</b> and <b>andra-term-autopause</b> (local storage): how you left the trading terminal: its "
     "panels, the indicators on its chart, whether the chart is light or dark, and whether it pauses when an order "
     "fills.</li><li><b>andra.analyzer</b> (local storage): the company and the options you last chose in the Filing "
     "Analyzer.</li><li><b>andra-setup</b> (local storage): that you were already asked to set up your profile, so you are "
     "asked once.</li><li><b>andra-quiz-</b> followed by the game (local storage): your last results in the question games, "
     "such as Name the crash.</li><li><b>andra-isim</b> (local storage): your choices and progress in the Interview "
     "simulator, so you can resume an interview, the questions you have had, and, if you are not signed in, the reports of "
     "your last 50 mock interviews, with your answers as text. Delete them in Your interviews or in your "
     "browser.</li><li><b>andra-tool-map</b> (local storage): where you left the sections on the Tools map, if you moved "
     "them. A double click on the map removes it.</li><li><b>andra-fund</b> (local storage): the paper fund you run in Your "
     "fund: its name, cash, positions, pending orders, trades and daily values. You can export it to a file, import that "
     "file again, or delete it by starting a new fund or in your browser.</li><li><b>andra-tracker</b> (local storage): the "
     "applications you add to the Application tracker, with their dates, status, next steps, notes and any contacts you "
     "type in. You can export them to a file, import that file again, or delete them in the tracker or in your "
     "browser.</li><li><b>andra-survey</b> (local storage): the answers you sent to the "
     "survey on our terminal and the random number they are kept under, so you can see and change "
     "them.</li><li><b>andra-cv</b> (local storage): the CV you write in the CV builder, with your name, contact line, "
     "education, experience and whatever else you type, the template it started from and the paper size. It is never sent: "
     "Export PDF prints it in your browser. Delete it on the builder's page or in your "
     "browser.</li><li><b>andra-map-pf</b> (local storage): the companies you add to Portfolio on the Market Map, so their "
     "places are lit when you come back. Take them off there or in your browser.</li><li><b>andra-consent</b> (local storage): your answer to the cookie notice and its date, so you are not "
     "asked again on every page. The answer lasts twelve months; then the notice asks again.</li><li><b>andra-split</b> "
     "(local storage): how many panes you chose in Split screen and their sizes, so it opens as you left it. "
     "<b>andra-split-pages</b> (session storage) notes the page in each pane, so reloading does not lose them; it is "
     "deleted when you close the tab.</li><li><b>andra-lang</b> (local storage): the language you chose in the site's "
     "language menu, so the English homepage can offer you that language again. <b>andra-lang-hint</b> (session storage) "
     "notes that it has already offered, so it does so once per visit. The site never moves you to a language on its "
     "own.</li><li><b>andra-arrive</b>, <b>andra-move</b> and <b>andra-opened</b> (session storage): how you moved to "
     "another page and whether the homepage's opening has already played, so pages follow one another smoothly and the "
     "opening is not repeated in full. They are deleted when you close the tab.</li></ul><p>Everything in this list is "
     "strictly necessary for a service you request, which Article 22.2 of Spanish Law 34/2002 (LSSI) exempts from consent. "
     "You can clear it in your browser settings at any time; the site keeps working, and only your progress, results, "
     "interview reports kept on this device, saved layouts, paper fund, tracker entries, your CV and your answer to the "
     "cookie notice are reset.</p><p><b>What needs your consent.</b> Nothing: no page loads content that keeps cookies "
     "which are not necessary.</p>"),

    ("hosting", "Hosting and service providers",
     "<ul class=\"ruled\"><li><b>GitHub Pages</b> (GitHub, Inc., United States) serves this site. Like any web server it "
     "processes your IP address and request details to deliver pages and protect the service, under GitHub's privacy "
     "statement.</li><li><b>Gmail</b> (Google) hosts the Andra Markets mailbox: if you write to us, your message and "
     "address are stored there, under Google's privacy policy.</li><li><b>Supabase</b> (Supabase, Inc., United States) "
     "keeps the accounts, on servers in Europe: the email address of each account, its password as a hash, when it was "
     "created and when it last signed in. It writes the emails that confirm an address and reset a password, which Brevo "
     "delivers (below). When you sign in, your browser connects to it and it processes your IP address to answer and to "
     "limit excessive requests. It also keeps and serves the leagues: the public names, scores and tables, which your "
     "browser asks it for when you open the Leagues page or play a league session. It keeps and serves the forum's messages "
     "and the profiles of those who fill one in, photo included. It keeps the result of the division test with the account "
     "of whoever takes it, and the reports of the mock interviews of the Interview simulator with the account of whoever "
     "finishes them signed in, and the holdings and the encrypted token of whoever adds a broker or a wallet to the "
     "Portfolio monitor. It hands the Filing Analyzer's readings to readers who are signed in. Nothing is sent to it unless "
     "you open the account page, the forum, the Leagues page or the league session of the Trading Simulator, or use the "
     "division test, the Interview simulator, Your interviews, the Research Library, the Filing Analyzer or the Portfolio "
     "monitor while signed in.</li><li><b>Interactive Brokers</b> (Interactive Brokers LLC, United States, or its company "
     "in your country) receives your reporting token and Query ID, and answers with your report, only if you connect it in "
     "the Portfolio monitor. The request comes from our server at Supabase, not from your browser. You are its client, and "
     "its own privacy policy governs what it holds about you.</li><li><b>The Andra Markets MCP server</b> lets you connect "
     "an AI assistant of your own to what this site publishes (<a href=\"../research/\">Research Library</a>, Connect your "
     "AI). It runs on Supabase, needs no account and only reads what is already public here: it holds nothing about you and "
     "writes nothing. When your assistant asks it something, the request comes from your assistant or from its maker's "
     "servers, not from this site, and carries the name of the document or the words it is looking for; Andra Markets keeps "
     "no record of what is asked. To limit excessive use, the server counts the calls made from each IP address: it does "
     "not keep the address, only a code worked out from it from which the address cannot be read back, with the number of "
     "calls, and deletes it after two days. Supabase processes the IP address to deliver the answer, as for the accounts "
     "above. What your assistant does with the answers, and what it keeps of your conversation, is governed by the privacy "
     "policy of whoever provides it.</li><li><b>Your browser's speech recognition</b> writes down what you say when you "
     "choose to answer aloud in the <a href=\"../interview-simulator/\">Interview simulator</a>. It is part of your "
     "browser, not of this site: the page asks the browser to listen, and the browser asks you for the microphone. Most "
     "browsers send the sound to their maker to turn it into text (Google for Chrome, Microsoft for Edge, Apple for "
     "Safari), under that maker's own privacy policy; Andra Markets never receives, hears or keeps the sound, only the text "
     "your browser returns to the page. If you would rather not, choose Typing: nothing is then listened "
     "to.</li><li><b>Brevo</b> (Sendinblue SAS, France) delivers the emails of an account, the one that confirms "
     "your address, the one that resets your password and the alerts of the Market Map, from no-reply@andramarkets.com. It receives your email address and the "
     "message, and keeps a record of whether it was delivered. It is used for nothing else: no newsletter and no "
     "marketing.</li><li><b>Cloudflare Workers</b> (Cloudflare, Inc., United States) runs the Andra Markets data service "
     "behind the company pages. When you look up a company, the ticker or the words you type in the search box are passed "
     "to Finnhub and Financial Modeling Prep to fetch its figures; no personal data is sent to them. Cloudflare processes "
     "your IP address to deliver the response and to limit excessive requests; Andra Markets keeps no log of it. The same "
     "service gives the live prices, candles and headlines of <a href=\"../live-markets/\">Live Markets</a>, the tape on "
     "the home page, the live charts of <a href=\"../crypto/\">Crypto</a>, the prices of the Portfolio monitor and the "
     "chart in Connections: it asks Yahoo Finance for them itself, by symbol, so your browser never connects to Yahoo and "
     "Yahoo receives nothing about you.</li><li><b>mempool.space and Binance</b> supply the live data of two pages of "
     "Crypto. On <a href=\"../crypto/pulse/\">Pulse</a> your browser asks mempool.space's public API (The Mempool Open "
     "Source Project) for Bitcoin's queue of transactions and its latest blocks every few seconds while the page is open; "
     "on <a href=\"../crypto/liquidations/\">Liquidations</a> it opens a connection to Binance's public futures streams "
     "(Binance, operated outside the European Union). Each receives your IP address, your browser and device type and the "
     "address it is asked from, as any website does, under its own privacy policy. Neither sets a cookie, Andra Markets "
     "sends them nothing about you, and nothing is asked of them until you open one of those pages. The cascades that "
     "Liquidations lists and replays are recorded from OKX's public streams by Andra Markets' own service on Cloudflare "
     "(the same as the data service above); your browser asks it for them, and Cloudflare processes your IP address to "
     "answer, as for the data service.</li><li><b>NASA and Esri</b> supply the satellite imagery under the maps of the "
     "Hedge Fund Data screens (Ships, Corporate jets and From orbit) and under the Market Map. The map itself is drawn by software served from this "
     "site, but the pictures of the Earth it lays down are fetched by your browser as you move the map: from NASA's Global "
     "Imagery Browse Services (National Aeronautics and Space Administration, United States), and, where the site uses it, "
     "from Esri's World Imagery (Environmental Systems Research Institute, Inc., United States). Each receives your IP "
     "address, your browser and device type and which map tiles you asked for, which shows roughly the part of the world "
     "you are looking at, and handles them under its own privacy policy. When you go back in time on the Market Map, the older "
     "photographs and their dates come from Esri in the same way. Andra Markets sends them nothing else about you. "
     "No other page loads these images.</li></ul><p>Apart from the services named here, nothing loads from third-party "
     "networks: the site's fonts, scripts and images are served from the site itself, and no other third-party player, feed "
     "or widget is embedded. Links to LinkedIn and TikTok are plain links: nothing loads from those services unless you "
     "follow one, and then their own policies apply.</p>"),

    ("basis", "Legal basis, retention and transfers",
     "<p>Server data is processed for the legitimate interest of delivering a secure website (Article 6(1)(f) GDPR), and "
     "kept by the providers above for the periods their own policies set. The count of calls that limits the use of the MCP "
     "server rests on the same legitimate interest and is deleted after two days. If you email us, your message is used "
     "only to reply, on the same legitimate interest of answering you, and is deleted within 12 months of the last message, "
     "unless it is needed for a legal claim. If you open an account, your email address, and what you choose to keep in it, "
     "such as your profile, messages, league sessions, mock interview reports and the holdings of your Portfolio monitor, "
     "are processed to provide the account you asked for (Article 6(1)(b) GDPR) and kept until you delete them or the "
     "account. Reports of messages, decisions about them and the code of a league ban are kept to keep the forum and the "
     "leagues safe and fair, our legitimate interest, and to meet our duties under the Digital Services Act (Article "
     "6(1)(c) GDPR). What the cookie notice asks about is loaded only with your consent (Article 6(1)(a) GDPR and Article "
     "22.2 of the LSSI), which you can withdraw at any time under Cookie settings. Writing to us and opening an account are "
     "voluntary: they are the only ways you give us personal data. No decision with a legal or similar effect on you is "
     "made by automated means and no profile of you is built for marketing: the division test's recommendation is worked "
     "out from your answers by the fixed scoring its page explains, is for you alone and has no legal or similar effect on "
     "you, and you can take the test again or delete it with your account. Providers in the United States receive data "
     "under the safeguards they offer, such as the EU-US Data Privacy Framework or standard contractual clauses.</p>"),

    ("rights", "Your rights",
     "<p>If you are in the European Union or the United Kingdom, you have the right to access, correct, delete, restrict or "
     "object to the processing of your personal data, and to data portability. You can do most of it yourself on the "
     "account page: Settings changes your data, Your data downloads it and Delete my account erases it. You can withdraw a "
     "consent at any time, without affecting what was done before. For anything else write to <a "
     "href=\"mailto:andramarkets@gmail.com\">andramarkets@gmail.com</a>. It is free, and we answer within one month; we may "
     "ask you to write from the address of your account, to be sure it is you. You can also complain to a data protection "
     "authority: in Spain the Agencia Espa&ntilde;ola de Protecci&oacute;n de Datos (aepd.es), in the UK the Information "
     "Commissioner's Office (ico.org.uk), or the authority where you live.</p><p>If you are in the United States: Andra "
     "Markets does not sell or share personal information and does not use it for targeted advertising. Residents of states "
     "with privacy laws, such as California, can ask what we hold and ask us to delete it at the same address.</p>"),

    ("children", "Children",
     "<p>The site is not directed at children under 16 and does not knowingly collect their data.</p>"),

    ("changes", "Changes",
     "<p>This policy will change when the site does, for example when the newsletter launches. The date of the latest version is shown below.</p>"),
]


# Cloudflare Web Analytics, described only when the pages carry its beacon (build_site.py,
# ANALYTICS_TOKEN): section id -> (the text it goes right after, the text). The rest of the
# policy must stay true with and without it; the build stops if an anchor is gone.
PRIVACY_ANALYTICS = {
    "collect": (
        "sets no cookies.</p>",
        "<p>The site counts its visits with Cloudflare Web Analytics, which sets no cookies and keeps nothing in your browser, "
        "so it cannot tell that two visits came from the same person. We see only totals, such as how many times a page was "
        "viewed, which site visitors came from and from which countries, never who you are.</p>"),
    "hosting": (
        "receives nothing about you.</li>",
        "<li><b>Cloudflare Web Analytics</b> (Cloudflare, Inc., United States) counts the site's visits. When a page opens, a "
        "small script from Cloudflare sends it the page's address, the address of the page you came from, your browser and "
        "device type and how long the page took to load. Cloudflare uses your IP address to receive this and to tell which "
        "country the visit came from; it states that it does not use cookies, your IP address or any other identifier to "
        "recognise you or follow you across visits or sites.</li>"),
    "basis": (
        "for the periods their own policies set.",
        " The count of visits rests on the same basis: the legitimate interest of knowing, in totals, how many people read the "
        "site and which pages."),
}



# Google Analytics, described only when the cookie notice offers it (build_site.py, GA_ID):
# section id -> [(the text as it stands without it, the text with it)]. They are applied after
# PRIVACY_ANALYTICS; the build stops if one of the old texts is gone.
PRIVACY_GA = {
    "collect": [(
        "<p>Very little. The site has no advertising and no tracking pixels, and Andra Markets sets no cookies.</p>",
        "<p>Very little. The site has no advertising and no advertising pixels, and Andra Markets sets cookies only for the "
        "measurement of visits, and only if you allow it (see Cookies and storage, below).</p>")],
    "storage": [(
        "<p>Andra Markets sets no cookies. A few features",
        "<p>Andra Markets sets cookies only if you allow Measurement in the cookie notice (see What needs your consent, "
        "below). Besides those, a few features"), (
        "<p><b>What needs your consent.</b> Nothing: no page loads content that keeps cookies which are not necessary.</p>",
        "<p><b>What needs your consent.</b> Content that may keep cookies which are not necessary is not exempt, so the site "
        "asks first. On your first visit a notice at the foot of the screen offers Accept, Decline and Choose, with the same "
        "weight, and nothing below is loaded until you allow it:</p><ul class=\"ruled\"><li><b>Measurement</b>: Google "
        "Analytics. If you allow it, a script from Google sets the cookies <b>_ga</b> and <b>_ga_</b> followed by the site's "
        "identifier, which hold a random number that tells one browser from another and last up to two years, and reports to "
        "Google the pages you open, the page you came from, your browser and device type and your approximate location. It "
        "shows us how many readers come back, how they arrive and which pages they read. We send Google nothing from your "
        "account, and its signals for advertising and for personalised advertising are switched off. If you turn Measurement "
        "off, these cookies are deleted.</li></ul><p>Declining costs you nothing else: every other page and tool works the "
        "same. You can change your answer at any time under <a href=\"#storage\" data-ck-open>Cookie settings</a>, at the foot "
        "of every page, as easily as you gave it. Turning something off takes it out of the page you are on at once.</p>")],
    "hosting": [(
        "<li><b>mempool.space and Binance</b> supply",
        "<li><b>Google Analytics</b> (Google Ireland Limited, Ireland; Google LLC, United States) measures the site's visits, "
        "only if you allow Measurement in the cookie notice. Your browser then connects to Google, which receives your IP "
        "address to deliver the script and to place the visit roughly on the map; Google states that Analytics does not log or "
        "store IP addresses. The measurements are kept for at most 14 months, under <a "
        "href=\"https://policies.google.com/privacy\" rel=\"noopener nofollow\">Google's privacy policy</a>. Without your "
        "consent no page connects to Google Analytics.</li><li><b>mempool.space and Binance</b> supply")],
}
