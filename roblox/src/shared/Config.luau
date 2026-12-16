--!strict
-- Andra Floor: game constants. Pure data, no Roblox types, so tests can load it.

local Config = {}

-- One game day lasts DAY_SECONDS of real time, split into TICKS intraday prices.
-- Day 0 starts at EPOCH (UTC). Every server derives the same prices from the clock.
Config.EPOCH = 1797300000
Config.DAY_SECONDS = 600
Config.TICKS = 120 -- one price every 5 seconds

Config.START_AUM = 10_000_000
Config.MAX_GROSS = 2.0 -- gross exposure limit, as a multiple of NAV
Config.COMMISSION = 0.0002 -- 2 bp of notional per trade
Config.BORROW_DAILY = 0.0003 -- fee on short notional per game day
Config.BORROW_CHEAP_DAILY = 0.00003
Config.SIZES = { 1, 2, 3, 5 } -- order sizes, % of NAV

Config.INDEX = "SNX"
Config.INDEX_DRIFT = 0.0004
Config.INDEX_VOL = 0.011
Config.REVERSION = 0.01 -- pull towards the base price per game day (half-life ~70 days)

-- beta to the index, drift and idiosyncratic volatility per game day
Config.TICKERS = {
	{ sym = "SNX", name = "S&N 500", price = 6800, beta = 1, drift = 0, vol = 0 },
	{ sym = "NVDO", name = "Novidia", price = 182, beta = 1.6, drift = 0.0006, vol = 0.024 },
	{ sym = "MCSF", name = "Macrosoft", price = 512, beta = 1.1, drift = 0.0003, vol = 0.012 },
	{ sym = "APPL", name = "Appel", price = 268, beta = 1.1, drift = 0.0002, vol = 0.013 },
	{ sym = "TSLO", name = "Teslo", price = 431, beta = 1.8, drift = 0, vol = 0.032 },
	{ sym = "AZML", name = "AZML", price = 1010, beta = 1.4, drift = 0.0002, vol = 0.02 },
	{ sym = "JPMG", name = "JP Morgen", price = 301, beta = 1.0, drift = 0.0002, vol = 0.011 },
	{ sym = "XON", name = "Exxen Mobil", price = 117, beta = 0.6, drift = 0.0001, vol = 0.014 },
	{ sym = "BOE", name = "Boing", price = 214, beta = 1.2, drift = -0.0002, vol = 0.022 },
	{ sym = "INTL", name = "Intol", price = 37, beta = 1.3, drift = -0.0003, vol = 0.027 },
	{ sym = "LMV", name = "LMVH", price = 612, beta = 0.9, drift = 0.0001, vol = 0.016 },
	{ sym = "SNTD", name = "Santandar", price = 8.9, beta = 1.1, drift = 0.0002, vol = 0.017 },
}

-- Catalysts: each day a few names carry a hidden extra move. Research finds them.
Config.CATALYSTS_PER_DAY = 3
Config.CATALYST_MIN = 0.012
Config.CATALYST_MAX = 0.03
Config.ANALYST_HIT_RATE = 0.65

Config.TIERS = {
	{ aum = 0, name = "Garage" },
	{ aum = 25_000_000, name = "Boutique" },
	{ aum = 100_000_000, name = "Multi-strategy" },
	{ aum = 1_000_000_000, name = "Platform" },
}

-- Investors: each writes one ticket when the record meets their bar, pays 2 and 20
-- (2 % a year of 250 game days, 20 % of gains over its high-water mark), and takes
-- its money out at the first close past its drawdown limit. It can be pitched again
-- after LP_COOL_DAYS.
Config.LPS = {
	{ id = "fo", name = "Family office", ticket = 5_000_000, days = 3, ret = 0.0, dd = 0.1 },
	{ id = "pf", name = "Pension fund", ticket = 50_000_000, days = 10, ret = 0.05, dd = 0.1 },
	{ id = "en", name = "Endowment", ticket = 150_000_000, days = 20, ret = 0.12, dd = 0.08 },
	{ id = "sw", name = "Sovereign fund", ticket = 800_000_000, days = 40, ret = 0.25, dd = 0.08 },
}

Config.MGMT_FEE_DAILY = 0.02 / 250
Config.PERF_FEE = 0.2
Config.LP_COOL_DAYS = 10

-- Banks you can call. Each quotes four of the products below every day, at its
-- own markup over fair value; the relationship with each bank is separate.
Config.BANKS = { "Sterling & Vane", "Halden Brothers", "Ashcombe Bank" }
Config.MARKUP_MIN = 1.15
Config.MARKUP_MAX = 1.7
Config.PRODUCTS = {
	putspread = { name = "S&N 500 put spread", u = "SNX", cover = 0.5, upper = 0.98, lower = 0.9, days = 5 },
	put = { name = "Put on your top long", strike = 0.95, days = 5 },
	leverage = { name = "Leverage line", gross = 3.0, days = 10, cost = 0.002 },
	borrow = { name = "Cheaper borrow", days = 20, cost = 25_000 },
	note = { name = "Autocallable note", size = 0.1, barrier = 0.8, days = 10, pool = { "TSLO", "NVDO", "AZML", "INTL", "BOE" } },
}
Config.PRODUCT_ORDER = { "putspread", "put", "leverage", "borrow", "note" }
Config.MAX_PRODUCTS = 4 -- hedges and notes held at once

-- Your team. Skill 1..5. Salary per game day = SALARY_K * skill^2, paid at the close.
Config.ROLES = {
	analyst = { name = "Analyst", max = 3 },
	trader = { name = "Trader", max = 1 },
	risk = { name = "Risk manager", max = 1 },
	quant = { name = "Quant", max = 1 },
}
Config.ROLE_ORDER = { "analyst", "trader", "risk", "quant" }
Config.SALARY_K = 600
Config.SEVERANCE_DAYS = 5
Config.CANDIDATES_PER_DAY = 3
Config.START_STAFF = {
	{ id = "ana_quant", role = "analyst", skill = 3 },
	{ id = "wallst_kid", role = "trader", skill = 3 },
}
-- Analyst hit rate = HIT_BASE + HIT_PER_SKILL * skill. Trader commission scales by
-- (TRADER_BASE - TRADER_PER_SKILL * skill). The risk manager cuts a position at the
-- close once it is down RISK_STOP_BASE - RISK_STOP_PER_SKILL * skill.
Config.HIT_BASE = 0.45
Config.HIT_PER_SKILL = 0.08
Config.TRADER_BASE = 1.6
Config.TRADER_PER_SKILL = 0.2
Config.RISK_STOP_BASE = 0.25
Config.RISK_STOP_PER_SKILL = 0.03
Config.QUANT_NEGOTIATE = 0.05 -- extra chance per skill point
Config.HANDLES = {
	"nico_trader", "toro_madrid", "lucia.fx", "marta_vol", "kenji_bonds", "sofia_credit",
	"omar_macro", "ines_quant", "leo_flow", "yuki_risk", "dario_deltas", "elena_eq",
	"bruno_carry", "noa_stats", "ivan_spreads", "clara_ml", "teo_tape", "maya_greeks",
	"pau_value", "rin_rates", "hugo_beta", "zoe_alpha", "max_gamma", "lola_lbo",
}

-- Rooms: the nav and the zones the HUD reads to name where you are.
Config.ROOMS = {
	{ id = "pm", name = "PM Office" },
	{ id = "desks", name = "Trading Desks" },
	{ id = "research", name = "Research" },
	{ id = "data", name = "Data Wall" },
	{ id = "meeting", name = "Morning Meeting" },
	{ id = "banks", name = "Banks" },
	{ id = "investors", name = "Investors" },
	{ id = "hiring", name = "Hiring" },
	{ id = "rankings", name = "Rankings" },
}

return Config
