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

Config.INDEX = "SPX"
Config.INDEX_DRIFT = 0.0004
Config.INDEX_VOL = 0.011
Config.REVERSION = 0.01 -- pull towards the base price per game day (half-life ~70 days)

-- beta to the index, drift and idiosyncratic volatility per game day
Config.TICKERS = {
	{ sym = "SPX", name = "S&P 500", price = 6800, beta = 1, drift = 0, vol = 0 },
	{ sym = "NVDA", name = "Nvidia", price = 182, beta = 1.6, drift = 0.0006, vol = 0.024 },
	{ sym = "MSFT", name = "Microsoft", price = 512, beta = 1.1, drift = 0.0003, vol = 0.012 },
	{ sym = "AAPL", name = "Apple", price = 268, beta = 1.1, drift = 0.0002, vol = 0.013 },
	{ sym = "TSLA", name = "Tesla", price = 431, beta = 1.8, drift = 0, vol = 0.032 },
	{ sym = "ASML", name = "ASML", price = 1010, beta = 1.4, drift = 0.0002, vol = 0.02 },
	{ sym = "JPM", name = "JPMorgan", price = 301, beta = 1.0, drift = 0.0002, vol = 0.011 },
	{ sym = "XOM", name = "Exxon Mobil", price = 117, beta = 0.6, drift = 0.0001, vol = 0.014 },
	{ sym = "BA", name = "Boeing", price = 214, beta = 1.2, drift = -0.0002, vol = 0.022 },
	{ sym = "INTC", name = "Intel", price = 37, beta = 1.3, drift = -0.0003, vol = 0.027 },
	{ sym = "MC", name = "LVMH", price = 612, beta = 0.9, drift = 0.0001, vol = 0.016 },
	{ sym = "SAN", name = "Santander", price = 8.9, beta = 1.1, drift = 0.0002, vol = 0.017 },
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

-- Investors: each writes one ticket, once, when the record meets their bar.
Config.LPS = {
	{ id = "fo", name = "Family office", ticket = 5_000_000, days = 3, ret = 0.0, dd = 0.1 },
	{ id = "pf", name = "Pension fund", ticket = 50_000_000, days = 10, ret = 0.05, dd = 0.1 },
	{ id = "en", name = "Endowment", ticket = 150_000_000, days = 20, ret = 0.12, dd = 0.08 },
	{ id = "sw", name = "Sovereign fund", ticket = 800_000_000, days = 40, ret = 0.25, dd = 0.08 },
}

-- Banks you can call, and what they sell.
Config.BANKS = { "Sterling & Vane", "Halden Brothers", "Meridian Bank" }
Config.PUT_SPREAD = { cover = 0.5, upper = 0.95, lower = 0.85, days = 5, price = 0.011, fair = 0.008 }
Config.CHEAP_BORROW = { cost = 25_000, days = 20 }

-- Rooms: the nav and the zones the HUD reads to name where you are.
Config.ROOMS = {
	{ id = "pm", name = "PM Office" },
	{ id = "desks", name = "Trading Desks" },
	{ id = "research", name = "Research" },
	{ id = "data", name = "Data Wall" },
	{ id = "meeting", name = "Morning Meeting" },
	{ id = "banks", name = "Banks" },
	{ id = "investors", name = "Investors" },
	{ id = "rankings", name = "Rankings" },
}

return Config
