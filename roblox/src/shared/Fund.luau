--!nonstrict
-- Andra Floor: one player's hedge fund. Cash, positions, hedges and a unit price,
-- so returns stay honest when investors add capital. Pure: no Roblox types.

local Fund = {}

export type Position = { qty: number, avg: number }
export type Hedge = { kind: string, u: string, notional: number, s0: number, k1: number, k2: number, expires: number }
export type Day = { d: number, u: number, r: number }
export type FundState = {
	v: number,
	cash: number,
	units: number,
	pos: { [string]: Position },
	hedges: { Hedge },
	dayStartUnit: number,
	dayStartNav: number,
	peakUnit: number,
	maxDD: number,
	days: number,
	lastDay: number,
	hist: { Day },
	raised: { [string]: boolean },
	cheapBorrowUntil: number,
	bankRel: number,
	pitchDay: number,
	lastClose: any,
}

function Fund.new(aum: number, day: number): FundState
	return {
		v = 1,
		cash = aum,
		units = aum,
		pos = {},
		hedges = {},
		dayStartUnit = 1,
		dayStartNav = aum,
		peakUnit = 1,
		maxDD = 0,
		days = 0,
		lastDay = day - 1, -- the last day whose close was booked
		hist = {},
		raised = {},
		cheapBorrowUntil = -1,
		bankRel = 2,
		pitchDay = -1,
		lastClose = nil,
	}
end

function Fund.hedgeValue(h: Hedge, s: number): number
	local payoff = math.clamp(h.k1 - s, 0, h.k1 - h.k2)
	return h.notional * payoff / h.s0
end

function Fund.nav(f: FundState, px: { [string]: number }): number
	local n = f.cash
	for sym, p in f.pos do
		n += p.qty * (px[sym] or p.avg)
	end
	for _, h in f.hedges do
		n += Fund.hedgeValue(h, px[h.u])
	end
	return n
end

function Fund.unit(f: FundState, px: { [string]: number }): number
	return Fund.nav(f, px) / f.units
end

function Fund.exposure(f: FundState, px: { [string]: number }): (number, number)
	local gross, net = 0, 0
	for sym, p in f.pos do
		local v = p.qty * (px[sym] or p.avg)
		gross += math.abs(v)
		net += v
	end
	return gross, net
end

function Fund.trade(f: FundState, sym: string, dq: number, price: number, commission: number)
	local p = f.pos[sym]
	local q0 = if p then p.qty else 0
	local q1 = q0 + dq
	f.cash -= dq * price + math.abs(dq * price) * commission
	if q1 == 0 then
		f.pos[sym] = nil
		return
	end
	if not p or q0 == 0 or (q0 > 0) ~= (q1 > 0) then
		f.pos[sym] = { qty = q1, avg = price } -- new, or flipped through zero
	else
		if math.abs(q1) > math.abs(q0) then
			p.avg = (p.avg * q0 + price * dq) / q1
		end
		p.qty = q1
	end
end

-- Buy or short `pct` % of NAV. Returns ok and a short message.
function Fund.order(f: FundState, sym: string, side: string, pct: number, px: { [string]: number }, cfg: any): (boolean, string)
	local price = px[sym]
	if not price then
		return false, "Unknown name"
	end
	local nav = Fund.nav(f, px)
	if nav <= 0 then
		return false, "The fund is wiped out"
	end
	local qty = math.floor(nav * pct / 100 / price)
	if qty < 1 then
		return false, "Too small"
	end
	local dq = if side == "buy" then qty else -qty
	local gross = Fund.exposure(f, px)
	local p = f.pos[sym]
	local q0 = if p then p.qty else 0
	local after = gross - math.abs(q0) * price + math.abs(q0 + dq) * price
	if after > cfg.MAX_GROSS * nav and after > gross then
		return false, "Over the gross limit"
	end
	Fund.trade(f, sym, dq, price, cfg.COMMISSION)
	return true, (if side == "buy" then "Bought " else "Shorted ") .. sym
end

function Fund.closePosition(f: FundState, sym: string, px: { [string]: number }, cfg: any): (boolean, string)
	local p = f.pos[sym]
	if not p then
		return false, "No position"
	end
	Fund.trade(f, sym, -p.qty, px[sym], cfg.COMMISSION)
	return true, "Closed " .. sym
end

function Fund.addHedge(f: FundState, h: Hedge, cost: number)
	f.cash -= cost
	table.insert(f.hedges, h)
end

function Fund.addCapital(f: FundState, amount: number, px: { [string]: number })
	local u = Fund.unit(f, px)
	f.units += amount / u
	f.cash += amount
	f.dayStartNav += amount
end

-- Book the close of day d. `px` are the closes of day d, `prev` those of day d - 1.
function Fund.endOfDay(f: FundState, d: number, px: { [string]: number }, prev: { [string]: number }, cfg: any)
	local rate = if d <= f.cheapBorrowUntil then cfg.BORROW_CHEAP_DAILY else cfg.BORROW_DAILY
	local best, worst = nil :: string?, nil :: string?
	local bestPnl, worstPnl = 0, 0
	for sym, p in f.pos do
		if p.qty < 0 then
			f.cash -= -p.qty * px[sym] * rate
		end
		local pnl = p.qty * (px[sym] - (prev[sym] or px[sym]))
		if pnl > bestPnl then
			best, bestPnl = sym, pnl
		end
		if pnl < worstPnl then
			worst, worstPnl = sym, pnl
		end
	end
	local keep = {}
	for _, h in f.hedges do
		if d >= h.expires then
			f.cash += Fund.hedgeValue(h, px[h.u])
		else
			table.insert(keep, h)
		end
	end
	f.hedges = keep

	local nav = Fund.nav(f, px)
	local u = nav / f.units
	local r = u / f.dayStartUnit - 1
	table.insert(f.hist, { d = d, u = u, r = r })
	while #f.hist > 120 do
		table.remove(f.hist, 1)
	end
	if u > f.peakUnit then
		f.peakUnit = u
	end
	f.maxDD = math.max(f.maxDD, 1 - u / f.peakUnit)
	f.lastClose = {
		d = d,
		r = r,
		pnl = nav - f.dayStartNav,
		best = best,
		bestPnl = bestPnl,
		worst = worst,
		worstPnl = worstPnl,
	}
	f.dayStartUnit = u
	f.dayStartNav = nav
	f.days += 1
	f.lastDay = d
end

function Fund.tier(cfg: any, nav: number): (string, number?)
	local name, nextAum = cfg.TIERS[1].name, nil
	for i, t in cfg.TIERS do
		if nav >= t.aum then
			name = t.name
			nextAum = if cfg.TIERS[i + 1] then cfg.TIERS[i + 1].aum else nil
		end
	end
	return name, nextAum
end

-- Which of an investor's tests the fund passes.
function Fund.lpChecks(f: FundState, lp: any, px: { [string]: number }): { days: boolean, ret: boolean, dd: boolean }
	return {
		days = f.days >= lp.days,
		ret = Fund.unit(f, px) - 1 >= lp.ret,
		dd = f.maxDD <= lp.dd,
	}
end

return Fund
