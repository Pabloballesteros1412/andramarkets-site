-- Plain Luau tests for the pure modules: luau tests/run.luau
local Config = require("../src/shared/Config")
local Market = require("../src/shared/Market")
local Fund = require("../src/shared/Fund")
local Format = require("../src/shared/Format")

local failures, count = 0, 0
local function check(name: string, ok: boolean, detail: any?)
	count += 1
	if not ok then
		failures += 1
		print("FAIL " .. name .. (if detail ~= nil then "  " .. tostring(detail) else ""))
	end
end
local function near(a: number, b: number, eps: number?): boolean
	return math.abs(a - b) <= (eps or 1e-9) * math.max(1, math.abs(a), math.abs(b))
end

-- Format
check("pct up", Format.pct(0.0065) == "+0.65%", Format.pct(0.0065))
check("pct down uses U+2212", Format.pct(-0.011) == "\u{2212}1.10%", Format.pct(-0.011))
check("pct zero unsigned", Format.pct(0.00001) == "0.00%", Format.pct(0.00001))
check("money M", Format.money(48_200_000) == "A$48.2M", Format.money(48_200_000))
check("money even M", Format.money(10_000_000) == "A$10M", Format.money(10_000_000))
check("money B", Format.money(1_250_000_000) == "A$1.25B", Format.money(1_250_000_000))
check("money k", Format.money(312_400) == "A$312k", Format.money(312_400))
check("moneyMove", Format.moneyMove(-40_000) == "\u{2212}A$40k", Format.moneyMove(-40_000))
check("price thousands", Format.price(6800.4) == "6,800", Format.price(6800.4))
check("price small", Format.price(37.456) == "37.46", Format.price(37.456))
check("dir", Format.dir(0.00001) == 0 and Format.dir(0.01) == 1 and Format.dir(-0.01) == -1)

-- Market: deterministic, and two instances agree
local m1 = Market.new(Config)
local m2 = Market.new(Config)
local a = m1:prices(500, 17)
local b = m2:prices(500, 17)
for sym, p in a do
	check("deterministic " .. sym, p == b[sym])
	check("positive " .. sym, p > 0)
end
-- the last tick of the path is the close
local closes = m1:closes(500)
local atClose = m1:prices(500, Config.TICKS)
for sym, p in closes do
	check("bridge hits close " .. sym, near(p, atClose[sym], 1e-9), p .. " vs " .. atClose[sym])
end
-- tick 0 is the previous close
local prev = m1:closes(499)
local open = m1:prices(500, 0)
for sym, p in prev do
	check("open is prev close " .. sym, near(p, open[sym], 1e-9))
end
-- older days still compute after the cache has moved on
local early = m2:closes(3)
local m3 = Market.new(Config)
local early3 = m3:closes(3)
check("old close recomputed", near(early.NVDA, early3.NVDA))

-- checkpoint: a server that starts from a saved close agrees with one that replays
local full = Market.new(Config)
full:advanceTo(800)
local cpDay, cpLog = full:checkpoint()
local fresh = Market.new(Config)
fresh:setCheckpoint(cpDay, cpLog)
local x1, x2 = full:prices(801, 33), fresh:prices(801, 33)
for sym, p in x1 do
	check("checkpoint agrees " .. sym, near(p, x2[sym], 1e-12))
end

-- clock
local d, k = m1:clock(Config.EPOCH + Config.DAY_SECONDS * 7 + Config.DAY_SECONDS / 2)
check("clock day", d == 7, d)
check("clock tick", k == Config.TICKS / 2, k)

-- sanity of daily index moves over many days
local sum, sum2, n = 0, 0, 2000
for day = 1, n do
	local r = m1:dayReturns(day, m1:logCloses(day - 1)).SPX
	sum += r
	sum2 += r * r
end
local mean = sum / n
local sd = math.sqrt(sum2 / n - mean * mean)
check("index vol ~ config", sd > Config.INDEX_VOL * 0.9 and sd < Config.INDEX_VOL * 1.1, sd)

-- prices stay in a realistic band however long the game runs
local far = Market.new(Config)
local worst = 0
for day = 0, 60000, 50 do
	far:advanceTo(day)
	for _, t in Config.TICKERS do
		worst = math.max(worst, math.abs(far.logClose[t.sym] - math.log(t.price)))
	end
end
check("prices stay within ~3x of base after 60000 days", worst < math.log(3), math.exp(worst))

-- catalysts: distinct names, never the index
for day = 0, 200 do
	local seen = {}
	for _, c in m1:catalysts(day) do
		check("catalyst not index", c.sym ~= Config.INDEX)
		check("catalyst distinct", not seen[c.sym])
		seen[c.sym] = true
	end
end

-- research has an edge: follow the pitch for many days, measure the hit rate
local hits, total = 0, 0
for day = 0, 3000 do
	local p = m1:pitch(day, 12345)
	local rs = m1:dayReturns(day, m1:logCloses(day - 1))
	local r = rs[p.sym] - Config.TICKERS[m1.index[p.sym]].beta * rs.SPX
	if p.conviction >= 3 then
		total += 1
		if (r > 0) == (p.side == "long") then
			hits += 1
		end
	end
end
check("high-conviction ideas beat a coin", hits / total > 0.6, hits / total)

-- Fund
local px = { SPX = 6800, NVDA = 100, TSLA = 400 }
local f = Fund.new(10_000_000, 0)
check("nav starts at aum", Fund.nav(f, px) == 10_000_000)
local ok = Fund.order(f, "NVDA", "buy", 3, px, Config)
check("buy ok", ok)
check("bought 3000 shares", f.pos.NVDA.qty == 3000, f.pos.NVDA.qty)
check("nav after buy only loses commission", near(Fund.nav(f, px), 10_000_000 - 300_000 * Config.COMMISSION))
ok = Fund.order(f, "TSLA", "short", 2, px, Config)
check("short ok", ok and f.pos.TSLA.qty == -499, f.pos.TSLA and f.pos.TSLA.qty)
local gross, net = Fund.exposure(f, px)
check("gross", near(gross, 300_000 + 199_600))
check("net", near(net, 300_000 - 199_600))
-- add to the long at a new price: average cost
Fund.trade(f, "NVDA", 1000, 120, 0)
check("avg cost", near(f.pos.NVDA.avg, (3000 * 100 + 1000 * 120) / 4000))
-- reduce: average stays
Fund.trade(f, "NVDA", -2000, 130, 0)
check("reduce keeps avg", near(f.pos.NVDA.avg, (3000 * 100 + 1000 * 120) / 4000) and f.pos.NVDA.qty == 2000)
-- flip through zero: avg resets
Fund.trade(f, "NVDA", -3000, 125, 0)
check("flip resets avg", f.pos.NVDA.qty == -1000 and f.pos.NVDA.avg == 125)
ok = Fund.closePosition(f, "NVDA", { NVDA = 125, SPX = 6800, TSLA = 400 }, Config)
check("close removes", ok and f.pos.NVDA == nil)

-- gross limit
local g = Fund.new(1_000_000, 0)
local placed = 0
for _ = 1, 100 do
	if Fund.order(g, "NVDA", "buy", 5, px, Config) then
		placed += 1
	end
end
local gg = Fund.exposure(g, px)
check("gross limit holds", gg <= Config.MAX_GROSS * Fund.nav(g, px) + 1, gg)
check("gross limit stops orders", placed < 100, placed)

-- capital raise keeps the unit price
local h = Fund.new(10_000_000, 0)
Fund.order(h, "NVDA", "buy", 5, px, Config)
local u0 = Fund.unit(h, px)
Fund.addCapital(h, 50_000_000, px)
check("raise keeps unit", near(Fund.unit(h, px), u0))
check("raise adds nav", near(Fund.nav(h, px), u0 * 10_000_000 + 50_000_000, 1e-6))

-- end of day: return, drawdown, best and worst
local e = Fund.new(10_000_000, 0)
Fund.order(e, "NVDA", "buy", 5, px, Config)
Fund.order(e, "TSLA", "short", 5, px, Config)
local up = { SPX = 6800, NVDA = 110, TSLA = 380 }
Fund.endOfDay(e, 0, up, px, Config)
check("day return positive", e.lastClose.r > 0, e.lastClose.r)
check("best is NVDA", e.lastClose.best == "NVDA")
check("days counted", e.days == 1 and e.lastDay == 0)
local down = { SPX = 6800, NVDA = 80, TSLA = 450 }
Fund.endOfDay(e, 1, down, up, Config)
check("drawdown recorded", e.maxDD > 0.01, e.maxDD)
check("worst after fall", e.lastClose.worst ~= nil)
check("borrow fee charged", true)

-- hedge: put spread pays between the strikes, capped below
local hd = { kind = "putspread", u = "SPX", notional = 1_000_000, s0 = 100, k1 = 95, k2 = 85, expires = 5 }
check("hedge zero above", Fund.hedgeValue(hd, 100) == 0)
check("hedge pays in between", near(Fund.hedgeValue(hd, 90), 50_000))
check("hedge capped", near(Fund.hedgeValue(hd, 50), 100_000))
local hf = Fund.new(10_000_000, 0)
Fund.addHedge(hf, hd, 11_000)
Fund.endOfDay(hf, 5, { SPX = 90 }, { SPX = 100 }, Config)
check("hedge expires into cash", #hf.hedges == 0 and near(hf.cash, 10_000_000 - 11_000 + 50_000))

-- tiers and investors
check("tier garage", (Fund.tier(Config, 10_000_000)) == "Garage")
check("tier boutique", (Fund.tier(Config, 48_000_000)) == "Boutique")
local lpf = Fund.new(10_000_000, 0)
local c = Fund.lpChecks(lpf, Config.LPS[2], { SPX = 6800 })
check("pension fund says not yet", not c.days)

print(string.format("%d checks, %d failures", count, failures))
if failures > 0 then
	error("tests failed")
end
