--!nonstrict
-- Andra Floor: fair values and what the banks quote. Black-Scholes with no rates,
-- on each name's daily volatility; a bank's price is fair value times its markup.

local Market = require(script and script.Parent and script.Parent:FindFirstChild("Market") or "./Market")

local Pricing = {}

local function ncdf(x: number): number
	local t = 1 / (1 + 0.2316419 * math.abs(x))
	local d = 0.3989422804014327 * math.exp(-x * x / 2)
	local p = d * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))))
	return if x >= 0 then 1 - p else p
end
Pricing.ncdf = ncdf

-- European put, zero rates. sigma per day, T in days.
function Pricing.put(S: number, K: number, sigma: number, T: number): number
	if K <= 0 then
		return 0
	end
	local v = sigma * math.sqrt(T)
	if v <= 0 then
		return math.max(K - S, 0)
	end
	local d1 = (math.log(S / K) + 0.5 * v * v) / v
	local d2 = d1 - v
	return K * ncdf(-d2) - S * ncdf(-d1)
end

-- Daily volatility of a name in the simulated market.
function Pricing.sigma(cfg, sym: string): number
	for _, t in cfg.TICKERS do
		if t.sym == sym then
			if sym == cfg.INDEX then
				return cfg.INDEX_VOL
			end
			return math.sqrt((t.beta * cfg.INDEX_VOL) ^ 2 + t.vol ^ 2)
		end
	end
	return cfg.INDEX_VOL
end

-- A rough fair coupon per day for an autocallable on a name: more volatile, more coupon.
function Pricing.noteCoupon(sigma: number): number
	return 0.12 * sigma
end

export type Offer = {
	id: string,
	name: string,
	u: string?,
	price: number, -- % of notional for options; fraction of NAV for leverage; A$ for borrow; coupon for a note
	fair: number,
	unit: string, -- "pct", "money", "coupon"
}

-- What bank number `b` quotes on day d. `topLong` is the player's largest long, if any.
function Pricing.offers(cfg, d: number, b: number, px: { [string]: number }, topLong: string?): { Offer }
	local markup = cfg.MARKUP_MIN + (cfg.MARKUP_MAX - cfg.MARKUP_MIN) * Market.uniform(d, 500 + b, 1)
	local skip = cfg.PRODUCT_ORDER[1 + math.floor(Market.uniform(d, 600 + b, 2) * #cfg.PRODUCT_ORDER)]
	local P = cfg.PRODUCTS
	local out = {}
	for _, id in cfg.PRODUCT_ORDER do
		if id ~= skip then
			if id == "putspread" then
				local s = px[P.putspread.u]
				local sig = Pricing.sigma(cfg, P.putspread.u)
				local fair = (Pricing.put(s, s * P.putspread.upper, sig, P.putspread.days) - Pricing.put(s, s * P.putspread.lower, sig, P.putspread.days)) / s
				table.insert(out, { id = id, name = P.putspread.name, u = P.putspread.u, fair = fair, price = fair * markup, unit = "pct" })
			elseif id == "put" and topLong then
				local s = px[topLong]
				local fair = Pricing.put(s, s * P.put.strike, Pricing.sigma(cfg, topLong), P.put.days) / s
				table.insert(out, { id = id, name = "Put on " .. topLong, u = topLong, fair = fair, price = fair * markup, unit = "pct" })
			elseif id == "leverage" then
				table.insert(out, { id = id, name = P.leverage.name, fair = P.leverage.cost, price = P.leverage.cost * markup, unit = "pct" })
			elseif id == "borrow" then
				table.insert(out, { id = id, name = P.borrow.name, fair = P.borrow.cost, price = P.borrow.cost * markup, unit = "money" })
			elseif id == "note" then
				local pool = P.note.pool
				local u = pool[1 + math.floor(Market.uniform(d, 700 + b, 3) * #pool)]
				local fair = Pricing.noteCoupon(Pricing.sigma(cfg, u))
				table.insert(out, { id = id, name = "Autocallable on " .. u, u = u, fair = fair, price = fair / markup, unit = "coupon" })
			end
		end
	end
	return out
end

return Pricing
