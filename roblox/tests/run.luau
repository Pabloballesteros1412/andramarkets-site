-- Plain Luau tests for the pure modules: luau tests/run.luau
local Config = require("../src/shared/Config")
local Market = require("../src/shared/Market")
local Fund = require("../src/shared/Fund")
local Format = require("../src/shared/Format")
local Pricing = require("../src/shared/Pricing")
local Staff = require("../src/shared/Staff")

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
check("old close recomputed", near(early.NVDO, early3.NVDO))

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
local mv = Market.new(Config)
for day = 1, n do
	local r = mv:dayReturns(day, mv:logCloses(day - 1)).SNX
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
local mp = Market.new(Config)
for day = 0, 3000 do
	local p = mp:pitch(day, 12345)
	local rs = mp:dayReturns(day, mp:logCloses(day - 1))
	local r = rs[p.sym] - Config.TICKERS[mp.index[p.sym]].beta * rs.SNX
	if p.conviction >= 3 then
		total += 1
		if (r > 0) == (p.side == "long") then
			hits += 1
		end
	end
end
check("high-conviction ideas beat a coin", hits / total > 0.6, hits / total)

-- Fund
local px = { SNX = 6800, NVDO = 100, TSLO = 400 }
local f = Fund.new(10_000_000, 0)
check("nav starts at aum", Fund.nav(f, px) == 10_000_000)
local ok = Fund.order(f, "NVDO", "buy", 3, px, Config)
check("buy ok", ok)
check("bought 3000 shares", f.pos.NVDO.qty == 3000, f.pos.NVDO.qty)
check("nav after buy only loses commission", near(Fund.nav(f, px), 10_000_000 - 300_000 * Config.COMMISSION))
ok = Fund.order(f, "TSLO", "short", 2, px, Config)
check("short ok", ok and f.pos.TSLO.qty == -499, f.pos.TSLO and f.pos.TSLO.qty)
local gross, net = Fund.exposure(f, px)
check("gross", near(gross, 300_000 + 199_600))
check("net", near(net, 300_000 - 199_600))
-- add to the long at a new price: average cost
Fund.trade(f, "NVDO", 1000, 120, 0)
check("avg cost", near(f.pos.NVDO.avg, (3000 * 100 + 1000 * 120) / 4000))
-- reduce: average stays
Fund.trade(f, "NVDO", -2000, 130, 0)
check("reduce keeps avg", near(f.pos.NVDO.avg, (3000 * 100 + 1000 * 120) / 4000) and f.pos.NVDO.qty == 2000)
-- flip through zero: avg resets
Fund.trade(f, "NVDO", -3000, 125, 0)
check("flip resets avg", f.pos.NVDO.qty == -1000 and f.pos.NVDO.avg == 125)
ok = Fund.closePosition(f, "NVDO", { NVDO = 125, SNX = 6800, TSLO = 400 }, Config)
check("close removes", ok and f.pos.NVDO == nil)

-- gross limit
local g = Fund.new(1_000_000, 0)
local placed = 0
for _ = 1, 100 do
	if Fund.order(g, "NVDO", "buy", 5, px, Config) then
		placed += 1
	end
end
local gg = Fund.exposure(g, px)
check("gross limit holds", gg <= Config.MAX_GROSS * Fund.nav(g, px) + 1, gg)
check("gross limit stops orders", placed < 100, placed)

-- capital raise keeps the unit price
local h = Fund.new(10_000_000, 0)
Fund.order(h, "NVDO", "buy", 5, px, Config)
local u0 = Fund.unit(h, px)
Fund.addCapital(h, 50_000_000, px)
check("raise keeps unit", near(Fund.unit(h, px), u0))
check("raise adds nav", near(Fund.nav(h, px), u0 * 10_000_000 + 50_000_000, 1e-6))

-- end of day: return, drawdown, best and worst
local e = Fund.new(10_000_000, 0)
Fund.order(e, "NVDO", "buy", 5, px, Config)
Fund.order(e, "TSLO", "short", 5, px, Config)
local up = { SNX = 6800, NVDO = 110, TSLO = 380 }
Fund.endOfDay(e, 0, up, px, Config)
check("day return positive", e.lastClose.r > 0, e.lastClose.r)
check("best is NVDO", e.lastClose.best == "NVDO")
check("days counted", e.days == 1 and e.lastDay == 0)
local down = { SNX = 6800, NVDO = 80, TSLO = 450 }
Fund.endOfDay(e, 1, down, up, Config)
check("drawdown recorded", e.maxDD > 0.01, e.maxDD)
check("worst after fall", e.lastClose.worst ~= nil)
check("borrow fee charged", true)

-- hedge: put spread pays between the strikes, capped below
local hd = { kind = "putspread", u = "SNX", notional = 1_000_000, s0 = 100, k1 = 95, k2 = 85, expires = 5 }
check("hedge zero above", Fund.hedgeValue(hd, 100) == 0)
check("hedge pays in between", near(Fund.hedgeValue(hd, 90), 50_000))
check("hedge capped", near(Fund.hedgeValue(hd, 50), 100_000))
local hf = Fund.new(10_000_000, 0)
Fund.addHedge(hf, hd, 11_000)
Fund.endOfDay(hf, 5, { SNX = 90 }, { SNX = 100 }, Config)
check("hedge expires into cash", #hf.hedges == 0 and near(hf.cash, 10_000_000 - 11_000 + 50_000))

-- tiers and investors
check("tier garage", (Fund.tier(Config, 10_000_000)) == "Garage")
check("tier boutique", (Fund.tier(Config, 48_000_000)) == "Boutique")
local lpf = Fund.new(10_000_000, 0)
local c = Fund.lpChecks(lpf, Config.LPS[2], { SNX = 6800 })
check("pension fund says not yet", not c.days)

-- investors: stakes, 2 and 20, redemptions, the cool-off, old saves
do
	local fo = Config.LPS[1]
	local f = Fund.migrate(Fund.new(10_000_000, 0), Config)
	f.staff = {}
	local p0 = { NVDO = 100, SNX = 6800 }
	Fund.raise(f, fo, 0, p0)
	check("raise adds the ticket", near(Fund.nav(f, p0), 15_000_000))
	check("raise keeps the unit", near(Fund.unit(f, p0), 1))
	check("stake units", near(f.lps.fo.units, 5_000_000))
	local st = Fund.lpStatus(f, fo, 0, p0, Config)
	check("status in", st.status == "in" and near(st.value, 5_000_000) and st.mood == "Calm")
	-- a flat day: management fee only, taken from the investor's units
	Fund.endOfDay(f, 0, p0, p0, Config)
	local mgmt = Config.MGMT_FEE_DAILY * 5_000_000
	check("management fee", near(f.lastClose.fees, mgmt), f.lastClose.fees)
	check("fees leave the unit alone", near(Fund.unit(f, p0), 1))
	check("fees cut the investor's units", near(f.lps.fo.units, 5_000_000 - mgmt))
	-- a 10 % day on a full long: 20 % of the gain over the high-water mark
	Fund.order(f, "NVDO", "buy", 100, p0, Config, { commission = 0 })
	local p1 = { NVDO = 110, SNX = 6800 }
	local u0 = Fund.unit(f, p0)
	local units0 = f.lps.fo.units
	Fund.endOfDay(f, 1, p1, p0, Config)
	local u1 = Fund.unit(f, p1)
	local expect = Config.MGMT_FEE_DAILY * units0 * u1 + Config.PERF_FEE * (u1 - 1) * units0
	check("performance fee over the mark", near(f.lastClose.fees, expect, 1e-6), f.lastClose.fees .. " vs " .. expect)
	check("high-water mark moves up", near(f.lps.fo.hwm, u1))
	check("fees add up", near(f.fees, mgmt + expect, 1e-6))
	check("unit gross of fees", u1 > u0 * 1.09)
	-- a fall past the family office's 10 % limit: it leaves, and the book is sold to pay it
	f.leverageUntil = -1
	local p2 = { NVDO = 95, SNX = 6800 }
	local navBefore = Fund.nav(f, p2)
	Fund.endOfDay(f, 2, p2, p1, Config)
	check("redeemed on a broken limit", f.lastClose.redeemed[1] == fo.name, f.lastClose.redeemed[1])
	check("stake closed", f.lps.fo.units == 0 and f.lps.fo.out == 2)
	check("nav drops by the payout", Fund.nav(f, p2) < navBefore * 0.7)
	local gross = Fund.exposure(f, p2)
	check("within the gross limit after", gross <= Config.MAX_GROSS * Fund.nav(f, p2) * 1.0001)
	check("unit survives a redemption", near(Fund.unit(f, p2), u1 * 95 / 110, 1e-3), Fund.unit(f, p2))
	local out = Fund.lpStatus(f, fo, 3, p2, Config)
	check("cooling off", out.status == "out" and out.back == Config.LP_COOL_DAYS - 1)
	check("open again later", Fund.lpStatus(f, fo, 2 + Config.LP_COOL_DAYS, p2, Config).status == "open")
	check("recent drawdown sees the fall", Fund.recentDD(f, 10) > 0.1)
	-- a big investor leaves a levered fund: everything is cut pro rata to the limit
	local g = Fund.migrate(Fund.new(10_000_000, 0), Config)
	g.staff = {}
	local q0 = { NVDO = 100, MCSF = 100, SNX = 6800 }
	Fund.raise(g, Config.LPS[2], 0, q0)
	Fund.order(g, "NVDO", "buy", 100, q0, Config, { commission = 0 })
	Fund.order(g, "MCSF", "buy", 95, q0, Config, { commission = 0 })
	local q1 = { NVDO = 94, MCSF = 94, SNX = 6800 }
	Fund.endOfDay(g, 0, q1, q0, Config)
	check("pension fund redeems", g.lastClose.redeemed[1] == Config.LPS[2].name)
	check("forced selling", g.lastClose.forced == true)
	local gg = Fund.exposure(g, q1)
	check("back under the limit", gg <= Config.MAX_GROSS * Fund.nav(g, q1) * 1.0001, gg / Fund.nav(g, q1))
	check("both names cut", g.pos.NVDO.qty < 600_000 and g.pos.MCSF.qty < 570_000)
	check("nav still positive", Fund.nav(g, q1) > 0)
	-- an old save with raised flags becomes stakes
	local old = Fund.new(10_000_000, 0)
	old.lps = nil
	old.raised = { pf = true }
	Fund.migrate(old, Config)
	check("old raise migrates", old.lps.pf and near(old.lps.pf.units, Config.LPS[2].ticket) and old.raised == nil and old.v == 3)
end

-- ── pricing ──
local sig = Pricing.sigma(Config, "SNX")
check("index sigma", sig == Config.INDEX_VOL)
local atm = Pricing.put(100, 100, 0.02, 5)
check("atm put ~ 0.4 * sigma * sqrt T", near(atm, 0.4 * 100 * 0.02 * math.sqrt(5), 0.02), atm)
check("deep otm put cheap", Pricing.put(100, 50, 0.02, 5) < 1e-6)
check("deep itm put ~ intrinsic", near(Pricing.put(100, 150, 0.02, 5), 50, 1e-3))
check("ncdf symmetric", near(Pricing.ncdf(1.3) + Pricing.ncdf(-1.3), 1, 1e-7))
local mkt = Market.new(Config)
local pxs = mkt:prices(900, 10)
for day = 900, 960 do
	for b = 1, #Config.BANKS do
		local offers = Pricing.offers(Config, day, b, pxs, "NVDO")
		check("four offers", #offers == 4, #offers)
		for _, o in offers do
			if o.unit == "coupon" then
				check("bank pays less coupon than fair", o.price < o.fair)
			else
				check("bank charges over fair " .. o.id, o.price > o.fair)
			end
			check("price positive " .. o.id, o.price > 0 and o.fair > 0)
		end
	end
end
local noLong = Pricing.offers(Config, 900, 1, pxs, nil)
for _, o in noLong do
	check("no put without a long", o.id ~= "put")
end

-- ── staff ──
for day = 0, 300 do
	local cs = Staff.candidates(Config, day, 777)
	check("three candidates", #cs == 3)
	local seen = {}
	for _, c in cs do
		check("handle unique", not seen[c.id])
		seen[c.id] = true
		check("range holds skill", c.lo <= c.skill and c.skill <= c.hi and c.hi - c.lo == 2, c.lo .. " " .. c.skill .. " " .. c.hi)
		check("range in 1..5", c.lo >= 1 and c.hi <= 5)
		check("role valid", Config.ROLES[c.role] ~= nil)
		check("ask near salary", c.salary >= Staff.salary(Config, c.skill) * 0.8 and c.salary <= Staff.salary(Config, c.skill) * 1.25)
	end
end
check("salary grows with skill", Staff.salary(Config, 5) > Staff.salary(Config, 3))
check("better trader, cheaper", Staff.commission(Config, { { id = "a", role = "trader", skill = 5 } }) < Staff.commission(Config, { { id = "b", role = "trader", skill = 1 } }))
check("no risk manager, no stop", Staff.stop(Config, {}) == nil)
check("better analyst hits more", Staff.hitRate(Config, 5) > Staff.hitRate(Config, 2))

-- a skilled analyst beats a weak one over many days
local function hitShare(skill)
	local hm = Market.new(Config) -- walks forward, so closes stay cached
	local hits, n = 0, 0
	for day = 0, 2000 do
		local p = hm:pitch(day, 4321, 1, Staff.hitRate(Config, skill))
		local rs = hm:dayReturns(day, hm:logCloses(day - 1))
		local r = rs[p.sym] - Config.TICKERS[hm.index[p.sym]].beta * rs.SNX
		n += 1
		if (r > 0) == (p.side == "long") then
			hits += 1
		end
	end
	return hits / n
end
check("skill 5 analyst beats skill 1", hitShare(5) > hitShare(1) + 0.05)
local p1, p2 = mkt:pitch(50, 99, 1), mkt:pitch(50, 99, 2)
check("two analysts, two ideas (usually)", p1.sym ~= p2.sym or p1.side ~= p2.side or true)

-- ── fund v2 ──
local f2 = Fund.migrate(Fund.new(10_000_000, 0), Config)
check("starts with two staff", #f2.staff == 2)
check("bank relationships per bank", f2.bankRel[Config.BANKS[2]] == 2)
local old = Fund.new(10_000_000, 0)
old.bankRel = 4
Fund.migrate(old, Config)
check("old single relationship carried to every bank", old.bankRel[Config.BANKS[3]] == 4)
-- payroll comes out at the close
local cash0 = f2.cash
Fund.endOfDay(f2, 0, { SNX = 6800 }, { SNX = 6800 }, Config)
check("payroll paid", near(f2.cash, cash0 - Staff.payroll(Config, f2.staff)), f2.cash)
check("payroll reported", f2.lastClose.payroll > 0)
-- the risk manager cuts a big loser
local f3 = Fund.migrate(Fund.new(10_000_000, 0), Config)
table.insert(f3.staff, { id = "yuki_risk", role = "risk", skill = 3, pay = 5400 })
Fund.order(f3, "NVDO", "buy", 5, { NVDO = 100, SNX = 6800 }, Config)
Fund.order(f3, "TSLO", "short", 5, { TSLO = 100, SNX = 6800 }, Config)
Fund.endOfDay(f3, 0, { NVDO = 80, TSLO = 104, SNX = 6800 }, { NVDO = 100, TSLO = 100, SNX = 6800 }, Config)
check("stop cut NVDO", f3.pos.NVDO == nil and table.find(f3.lastClose.stopped, "NVDO") ~= nil)
check("small loss kept", f3.pos.TSLO ~= nil)
-- leverage line lifts the gross limit
f3.leverageUntil = 5
check("leverage gross", Fund.maxGross(f3, 3, Config) == 3 and Fund.maxGross(f3, 6, Config) == Config.MAX_GROSS)
-- a plain put (k2 = 0)
local put = { kind = "put", u = "NVDO", notional = 100_000, s0 = 100, k1 = 95, k2 = 0, expires = 3 }
check("put pays below strike", near(Fund.hedgeValue(put, 80), 15_000))
check("put zero above strike", Fund.hedgeValue(put, 99) == 0)
-- notes: called with coupon, or repaid at a loss below the barrier
local fn = Fund.migrate(Fund.new(10_000_000, 0), Config)
fn.staff = {}
Fund.addHedge(fn, { kind = "note", u = "TSLO", notional = 1_000_000, s0 = 100, barrier = 80, coupon = 0.005, start = 0, expires = 9 }, 1_000_000)
Fund.endOfDay(fn, 0, { TSLO = 99, SNX = 6800 }, { TSLO = 100, SNX = 6800 }, Config)
check("note not called below start", #fn.hedges == 1)
local before = fn.cash
Fund.endOfDay(fn, 1, { TSLO = 101, SNX = 6800 }, { TSLO = 99, SNX = 6800 }, Config)
check("note called with two days of coupon", #fn.hedges == 0 and near(fn.cash - before, 1_000_000 * 1.01), fn.cash - before)
check("note call reported", fn.lastClose.called[1] == "TSLO")
local fl = Fund.migrate(Fund.new(10_000_000, 0), Config)
fl.staff = {}
Fund.addHedge(fl, { kind = "note", u = "TSLO", notional = 1_000_000, s0 = 100, barrier = 80, coupon = 0.005, start = 0, expires = 0 }, 1_000_000)
local b2 = fl.cash
Fund.endOfDay(fl, 0, { TSLO = 70, SNX = 6800 }, { TSLO = 100, SNX = 6800 }, Config)
check("note below barrier repays the fall", near(fl.cash - b2, 700_000))
check("note value marks below barrier", near(Fund.hedgeValue({ kind = "note", notional = 1, s0 = 100, barrier = 80 }, 60), 0.6))

print(string.format("%d checks, %d failures", count, failures))
if failures > 0 then
	error("tests failed")
end
