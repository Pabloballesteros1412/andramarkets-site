--!nonstrict
-- Andra Floor: the server. Builds the floor, runs the market clock, keeps each
-- player's fund, answers their orders and saves everything.

local DataStoreService = game:GetService("DataStoreService")
-- no in-game chat (see the client: Roblox's chat window is turned off too)
pcall(function()
	local tcs = game:GetService("TextChatService")
	tcs.ChatWindowConfiguration.Enabled = false
	tcs.ChatInputBarConfiguration.Enabled = false
	tcs.BubbleChatConfiguration.Enabled = false
end)

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage.Shared
local Config = require(Shared.Config)
local Market = require(Shared.Market)
local Fund = require(Shared.Fund)
local Format = require(Shared.Format)
local Pricing = require(Shared.Pricing)
local Staff = require(Shared.Staff)
local Floor = require(script.Parent.Floor)

type FundState = Fund.FundState

-- ── remotes ────────────────────────────────────────────────────────────────

local remotes = Instance.new("Folder")
remotes.Name = "Remotes"
local Action = Instance.new("RemoteFunction")
Action.Name = "Action"
Action.Parent = remotes
local State = Instance.new("RemoteEvent")
State.Name = "State"
State.Parent = remotes
local Toast = Instance.new("RemoteEvent")
Toast.Name = "Toast"
Toast.Parent = remotes
remotes.Parent = ReplicatedStorage

-- ── storage (works in a published place with API access; else session only) ─

local function tryStore(get: () -> any): any
	local ok, res = pcall(get)
	if ok then
		return res
	end
	warn("[Andra Floor] DataStore unavailable: " .. tostring(res))
	return nil
end

local funds_store = tryStore(function()
	return DataStoreService:GetDataStore("AndraFloor_funds_v1")
end)
local market_store = tryStore(function()
	return DataStoreService:GetDataStore("AndraFloor_market_v1")
end)
local rank_store = tryStore(function()
	return DataStoreService:GetOrderedDataStore("AndraFloor_rank_v1")
end)

-- ── market ─────────────────────────────────────────────────────────────────

local world = Floor.build()
local market = Market.new(Config)

do
	local today = market:clock(os.time())
	local cp = market_store and tryStore(function()
		return market_store:GetAsync("checkpoint")
	end)
	if type(cp) == "table" and type(cp.day) == "number" and type(cp.log) == "table" and cp.day < today then
		market:setCheckpoint(cp.day, cp.log)
	end
	local from = market.cachedDay
	market:advanceTo(today - 1, function()
		task.wait()
	end)
	if market_store and today - 1 - from > 200 then
		local day, log = market:checkpoint()
		task.spawn(tryStore, function()
			return market_store:SetAsync("checkpoint", { day = day, log = log })
		end)
	end
end

-- ── players' funds ─────────────────────────────────────────────────────────

local funds: { [Player]: FundState } = {}
local lastAction: { [Player]: number } = {}
local rankNames: { [number]: string } = {}
local globalTop: { { id: number, ret: number } } = {}

local function fundName(player: Player): string
	return player.DisplayName .. " Capital"
end

-- Book every close the fund missed, oldest first (at most the last 390 days).
local function bookCloses(f: FundState, upTo: number)
	if upTo - f.lastDay > 390 then
		f.lastDay = upTo - 390
	end
	for d = f.lastDay + 1, upTo do
		Fund.endOfDay(f, d, market:closes(d), market:closes(d - 1), Config)
	end
	local quotes = (f :: any).quotes
	if quotes then
		for key, q in quotes do
			if q.d <= upTo then
				quotes[key] = nil -- yesterday's prices are gone
			end
		end
	end
end

local function setReturn(player: Player, f: FundState, px: { [string]: number })
	local ls = player:FindFirstChild("leaderstats")
	local v = ls and ls:FindFirstChild("Return")
	if v and v:IsA("StringValue") then
		v.Value = Format.pct(Fund.unit(f, px) - 1)
	end
end

local function save(player: Player)
	local f = funds[player]
	if not f or not funds_store then
		return
	end
	tryStore(function()
		return funds_store:SetAsync("u" .. player.UserId, f)
	end)
end

local function pushRank(player: Player, f: FundState, px: { [string]: number })
	if not rank_store then
		return
	end
	local score = math.floor((Fund.unit(f, px) - 1) * 10000 + 0.5)
	task.spawn(tryStore, function()
		return rank_store:SetAsync(tostring(player.UserId), score)
	end)
end

local function refreshGlobalTop()
	if not rank_store then
		return
	end
	local pages = tryStore(function()
		return rank_store:GetSortedAsync(false, 10)
	end)
	if not pages then
		return
	end
	local top = {}
	for _, entry in pages:GetCurrentPage() do
		local id = tonumber(entry.key)
		if id then
			table.insert(top, { id = id, ret = entry.value / 10000 })
			if not rankNames[id] then
				local name = tryStore(function()
					return Players:GetNameFromUserIdAsync(id)
				end)
				rankNames[id] = if name then name .. " Capital" else "A fund"
			end
		end
	end
	globalTop = top
end

local function ranks(px: { [string]: number }): { { name: string, ret: number } }
	local byId: { [number]: { name: string, ret: number } } = {}
	for _, e in globalTop do
		byId[e.id] = { name = rankNames[e.id] or "A fund", ret = e.ret }
	end
	for player, f in funds do
		byId[player.UserId] = { name = fundName(player), ret = Fund.unit(f, px) - 1 }
	end
	local list = {}
	for _, e in byId do
		table.insert(list, e)
	end
	table.sort(list, function(a, b)
		return a.ret > b.ret
	end)
	return list
end

-- ── what each player sees ──────────────────────────────────────────────────

local NAMES: { [string]: string } = {}
for _, t in Config.TICKERS do
	NAMES[t.sym] = t.name
end

local function clockMinutes(k: number): number
	return 9 * 60 + 30 + math.floor(k * 390 / Config.TICKS)
end

local function topLong(f: FundState, px: { [string]: number }): string?
	local best, bestV = nil, 0
	for sym, p in f.pos do
		local v = p.qty * px[sym]
		if v > bestV then
			best, bestV = sym, v
		end
	end
	return best
end

-- Today's quotes from bank number b, with anything negotiated today applied.
local function offers(f: any, b: number, d: number, px: { [string]: number })
	local list = Pricing.offers(Config, d, b, px, topLong(f, px))
	for _, o in list do
		local q = f.quotes[Config.BANKS[b] .. ":" .. o.id]
		if q and q.d == d then
			o.price = q.price
			o.tried = q.tried
		end
	end
	return list
end

local function priceText(o): string
	if o.unit == "money" then
		return Format.money(o.price)
	elseif o.unit == "coupon" then
		return string.format("%.2f%%/day", o.price * 100)
	end
	return string.format("%.2f%%", o.price * 100)
end

local function fairText(o): string
	local fair = table.clone(o)
	fair.price = o.fair
	return priceText(fair)
end

local function detail(o): { { string } }
	local P = Config.PRODUCTS
	local M = Format.MINUS
	if o.id == "putspread" then
		return {
			{ "Covers", Format.share(P.putspread.cover) .. " of the fund" },
			{ "Protects", M .. Format.share(1 - P.putspread.upper) .. " to " .. M .. Format.share(1 - P.putspread.lower) },
			{ "Days", tostring(P.putspread.days) },
		}
	elseif o.id == "put" then
		return { { "Covers", "Your " .. o.u }, { "From", M .. Format.share(1 - P.put.strike) }, { "Days", tostring(P.put.days) } }
	elseif o.id == "leverage" then
		return { { "Gross limit", Format.share(P.leverage.gross) }, { "Days", tostring(P.leverage.days) } }
	elseif o.id == "borrow" then
		return { { "Borrow fee", Format.share(Config.BORROW_CHEAP_DAILY / Config.BORROW_DAILY) .. " of today's" }, { "Days", tostring(P.borrow.days) } }
	elseif o.id == "note" then
		return {
			{ "Invest", Format.share(P.note.size) .. " of the fund" },
			{ "Called", "At or above today's " .. o.u },
			{ "Loses below", M .. Format.share(1 - P.note.barrier) },
			{ "Days", tostring(P.note.days) },
		}
	end
	return {}
end

local function resetHiring(f: any, d: number)
	if f.hiring.d ~= d then
		f.hiring = { d = d, interviewed = {}, hired = {} }
	end
end

local function candidates(player: Player, f: any, d: number)
	resetHiring(f, d)
	local onTeam = {}
	for _, m in f.staff do
		onTeam[m.id] = true
	end
	local out = {}
	for _, c in Staff.candidates(Config, d, player.UserId) do
		if not onTeam[c.id] and not f.hiring.hired[c.id] then
			table.insert(out, c)
		end
	end
	return out
end

local function ideas(player: Player, f: any, d: number)
	local out = {}
	local taken = {}
	for i, a in Staff.analysts(f.staff) do
		-- each analyst brings a different name
		local p = market:pitch(d, player.UserId, i, Staff.hitRate(Config, a.skill))
		local try = 0
		while taken[p.sym] and try < 20 do
			try += 1
			p = market:pitch(d, player.UserId, i + 100 * try, Staff.hitRate(Config, a.skill))
		end
		taken[p.sym] = true
		table.insert(out, { analyst = a.id, sym = p.sym, side = p.side, conviction = p.conviction, done = f.ideasDone[a.id] == d })
	end
	return out
end

-- The unit price at each of the last 60 closes, for the track-record screen.
local function track(f: FundState): { number }
	local out = {}
	for i = math.max(1, #f.hist - 59), #f.hist do
		table.insert(out, f.hist[i].u)
	end
	return out
end

local function stateFor(player: Player, d: number, k: number, px: { [string]: number }, prev: { [string]: number })
	local f = funds[player] :: any
	local nav = Fund.nav(f, px)
	local unit = nav / f.units
	local gross, net = Fund.exposure(f, px)
	local pos = {}
	for sym, p in f.pos do
		local value = p.qty * px[sym]
		table.insert(pos, {
			sym = sym,
			qty = p.qty,
			w = value / nav,
			pnl = p.qty * (px[sym] - p.avg),
			pnlPct = (px[sym] / p.avg - 1) * (if p.qty > 0 then 1 else -1),
			day = px[sym] / prev[sym] - 1,
		})
	end
	table.sort(pos, function(a, b)
		return math.abs(a.w) > math.abs(b.w)
	end)
	local hedges = {}
	for _, h in f.hedges do
		table.insert(hedges, { name = h.name or "Hedge", value = Fund.hedgeValue(h, px[h.u]), left = h.expires - d + 1 })
	end
	local lps = {}
	for _, lp in Config.LPS do
		local st = Fund.lpStatus(f, lp, d, px, Config)
		st.id, st.name, st.ticket = lp.id, lp.name, lp.ticket
		st.checks = Fund.lpChecks(f, lp, px)
		st.need = { days = lp.days, ret = lp.ret, dd = lp.dd }
		table.insert(lps, st)
	end
	local mk = {}
	for _, t in Config.TICKERS do
		table.insert(mk, { sym = t.sym, name = t.name, p = px[t.sym], c = px[t.sym] / prev[t.sym] - 1 })
	end
	local quant = Staff.best(f.staff, "quant") > 0
	local banks = {}
	for b, name in Config.BANKS do
		local list = {}
		for _, o in offers(f, b, d, px) do
			table.insert(list, {
				id = o.id,
				name = o.name,
				price = priceText(o),
				fair = if quant then fairText(o) else nil,
				tried = o.tried == true,
				rows = detail(o),
			})
		end
		table.insert(banks, { name = name, rel = f.bankRel[name] or 2, offers = list })
	end
	local team = {}
	for _, m in f.staff do
		table.insert(team, { id = m.id, role = Config.ROLES[m.role].name, skill = m.skill, pay = m.pay or Staff.salary(Config, m.skill) })
	end
	local cands = {}
	for _, c in candidates(player, f, d) do
		local seen = f.hiring.interviewed[c.id] == true
		table.insert(cands, {
			id = c.id,
			role = Config.ROLES[c.role].name,
			lo = c.lo,
			hi = c.hi,
			skill = if seen then c.skill else nil,
			salary = c.salary,
		})
	end
	local tier, nextAum = Fund.tier(Config, nav)
	return {
		d = d,
		k = k,
		T = Config.TICKS,
		clock = clockMinutes(k),
		market = mk,
		fund = {
			name = fundName(player),
			nav = nav,
			cash = f.cash,
			today = unit / f.dayStartUnit - 1,
			total = unit - 1,
			tier = tier,
			nextAum = nextAum,
			gross = gross / nav,
			net = net / nav,
			grossLimit = Fund.maxGross(f, d, Config),
			pos = pos,
			hedges = hedges,
			maxDD = f.maxDD,
			dd = Fund.drawdown(f, unit),
			fees = f.fees,
			track = track(f),
			days = f.days,
			cheapBorrow = d <= f.cheapBorrowUntil,
			payroll = Staff.payroll(Config, f.staff),
			last = f.lastClose,
		},
		ideas = ideas(player, f, d),
		lps = lps,
		banks = banks,
		team = team,
		candidates = cands,
		sizes = Config.SIZES,
	}
end

local current = { d = -1, k = -1, px = {} :: { [string]: number }, prev = {} :: { [string]: number }, y = nil :: any }

local function send(player: Player)
	if funds[player] and current.d >= 0 then
		State:FireClient(player, stateFor(player, current.d, current.k, current.px, current.prev))
	end
end

-- ── joining and leaving ────────────────────────────────────────────────────

local function onPlayer(player: Player)
	local d = market:clock(os.time())
	local saved = funds_store and tryStore(function()
		return funds_store:GetAsync("u" .. player.UserId)
	end)
	local f: FundState
	if type(saved) == "table" and (saved.v == 1 or saved.v == 2) then
		f = Fund.migrate(saved, Config)
		bookCloses(f, d - 1)
	else
		f = Fund.migrate(Fund.new(Config.START_AUM, d), Config)
	end
	local ls = Instance.new("Folder")
	ls.Name = "leaderstats"
	local ret = Instance.new("StringValue")
	ret.Name = "Return"
	ret.Parent = ls
	ls.Parent = player
	funds[player] = f
	if current.d >= 0 then
		setReturn(player, f, current.px)
	end
	send(player)
end

Players.PlayerAdded:Connect(onPlayer)
-- players who joined while the market was catching up
for _, player in Players:GetPlayers() do
	task.spawn(onPlayer, player)
end

Players.PlayerRemoving:Connect(function(player: Player)
	save(player)
	funds[player] = nil
	lastAction[player] = nil
end)

game:BindToClose(function()
	for player in funds do
		save(player)
	end
end)

-- ── actions from the HUD ───────────────────────────────────────────────────

local VALID_SIZE: { [number]: boolean } = {}
for _, s in Config.SIZES do
	VALID_SIZE[s] = true
end

local handlers: { [string]: (Player, any, any) -> (boolean, string) } = {}

local function tradeOpts(f: any)
	return { commission = Staff.commission(Config, f.staff), maxGross = Fund.maxGross(f, current.d, Config) }
end

handlers.order = function(_player, f, a)
	if type(a.sym) ~= "string" or not NAMES[a.sym] then
		return false, "Unknown name"
	end
	if a.side ~= "buy" and a.side ~= "short" then
		return false, "Buy or short"
	end
	if not VALID_SIZE[a.pct] then
		return false, "Pick a size"
	end
	return Fund.order(f, a.sym, a.side, a.pct, current.px, Config, tradeOpts(f))
end

handlers.close = function(_player, f, a)
	if type(a.sym) ~= "string" then
		return false, "No position"
	end
	return Fund.closePosition(f, a.sym, current.px, Config, Staff.commission(Config, f.staff))
end

handlers.pitch = function(player, f, a)
	for _, idea in ideas(player, f, current.d) do
		if idea.analyst == a.analyst then
			if idea.done then
				return false, "Next idea tomorrow"
			end
			f.ideasDone[idea.analyst] = current.d
			if not a.accept then
				return true, "Passed"
			end
			local pct = if VALID_SIZE[a.pct] then a.pct else 3
			return Fund.order(f, idea.sym, if idea.side == "long" then "buy" else "short", pct, current.px, Config, tradeOpts(f))
		end
	end
	return false, "No such analyst"
end

local function findOffer(f: any, a: any)
	local b = tonumber(a.bank)
	if not b or not Config.BANKS[b] then
		return nil, nil
	end
	for _, o in offers(f, b, current.d, current.px) do
		if o.id == a.product then
			return o, b
		end
	end
	return nil, b
end

handlers.bank_negotiate = function(_player, f, a)
	local o, b = findOffer(f, a)
	if not o or not b then
		return false, "Not on offer"
	end
	local bank = Config.BANKS[b]
	local key = bank .. ":" .. o.id
	if o.tried then
		return false, "They won't move again today"
	end
	local rel = f.bankRel[bank] or 2
	local chance = 0.25 + 0.1 * rel + Config.QUANT_NEGOTIATE * Staff.best(f.staff, "quant")
	if math.random() < chance then
		local better = if o.unit == "coupon" then o.fair - (o.fair - o.price) * 0.4 else o.fair + (o.price - o.fair) * 0.4
		f.quotes[key] = { d = current.d, price = better, tried = true }
		o.price = better
		return true, "New price " .. priceText(o)
	end
	f.quotes[key] = { d = current.d, price = o.price, tried = true }
	f.bankRel[bank] = math.max(0, rel - 1)
	return false, "No. And they noticed."
end

handlers.bank_accept = function(_player, f, a)
	local o, b = findOffer(f, a)
	if not o or not b then
		return false, "Not on offer"
	end
	local bank = Config.BANKS[b]
	local P = Config.PRODUCTS
	local d, px = current.d, current.px
	local nav = Fund.nav(f, px)
	if (o.id == "putspread" or o.id == "put" or o.id == "note") and #f.hedges >= Config.MAX_PRODUCTS then
		return false, "Four products is the limit"
	end
	if o.id == "putspread" then
		local s0 = px[o.u]
		local notional = nav * P.putspread.cover
		Fund.addHedge(f, { kind = "putspread", name = o.name, u = o.u, notional = notional, s0 = s0, k1 = s0 * P.putspread.upper, k2 = s0 * P.putspread.lower, expires = d + P.putspread.days - 1 }, notional * o.price)
	elseif o.id == "put" then
		local p = f.pos[o.u]
		if not p or p.qty <= 0 then
			return false, "No long to protect"
		end
		local s0 = px[o.u]
		local notional = p.qty * s0
		Fund.addHedge(f, { kind = "put", name = o.name, u = o.u, notional = notional, s0 = s0, k1 = s0 * P.put.strike, k2 = 0, expires = d + P.put.days - 1 }, notional * o.price)
	elseif o.id == "leverage" then
		if d <= f.leverageUntil then
			return false, "You already have it"
		end
		f.cash -= nav * o.price
		f.leverageUntil = d + P.leverage.days - 1
	elseif o.id == "borrow" then
		if d <= f.cheapBorrowUntil then
			return false, "You already have it"
		end
		f.cash -= o.price
		f.cheapBorrowUntil = d + P.borrow.days - 1
	elseif o.id == "note" then
		local s0 = px[o.u]
		local notional = nav * P.note.size
		if f.cash < notional then
			return false, "Not enough cash"
		end
		Fund.addHedge(f, { kind = "note", name = o.name, u = o.u, notional = notional, s0 = s0, barrier = s0 * P.note.barrier, coupon = o.price, start = d, expires = d + P.note.days - 1 }, notional)
	else
		return false, "Unknown product"
	end
	f.bankRel[bank] = math.min(5, (f.bankRel[bank] or 2) + 1)
	return true, "Done with " .. bank
end

handlers.interview = function(player, f, a)
	for _, c in candidates(player, f, current.d) do
		if c.id == a.id then
			f.hiring.interviewed[c.id] = true
			return true, c.id .. " is a " .. c.skill .. "/5"
		end
	end
	return false, "Gone"
end

handlers.hire = function(player, f, a)
	for _, c in candidates(player, f, current.d) do
		if c.id == a.id then
			local role = Config.ROLES[c.role]
			local note = ""
			if Staff.count(f.staff, c.role) >= role.max then
				if role.max > 1 then
					return false, "No seat for another " .. string.lower(role.name)
				end
				-- one seat: the newcomer replaces the incumbent, who gets severance
				for i, m in f.staff do
					if m.role == c.role then
						f.cash -= (m.pay or Staff.salary(Config, m.skill)) * Config.SEVERANCE_DAYS
						note = ", " .. m.id .. " leaves"
						table.remove(f.staff, i)
						break
					end
				end
			end
			table.insert(f.staff, { id = c.id, role = c.role, skill = c.skill, pay = c.salary })
			f.hiring.hired[c.id] = true
			return true, "Hired " .. c.id .. note
		end
	end
	return false, "Gone"
end

handlers.fire = function(_player, f, a)
	for i, m in f.staff do
		if m.id == a.id then
			f.cash -= (m.pay or Staff.salary(Config, m.skill)) * Config.SEVERANCE_DAYS
			table.remove(f.staff, i)
			return true, m.id .. " leaves"
		end
	end
	return false, "Not on the team"
end

handlers.lp_pitch = function(_player, f, a)
	for _, lp in Config.LPS do
		if lp.id == a.id then
			local st = Fund.lpStatus(f, lp, current.d, current.px, Config)
			if st.status == "in" then
				return false, "Already in"
			elseif st.status == "out" then
				return false, "Back in " .. st.back .. (if st.back == 1 then " day" else " days")
			end
			local c = Fund.lpChecks(f, lp, current.px)
			if not (c.days and c.ret and c.dd) then
				return false, "Not yet"
			end
			Fund.raise(f, lp, current.d, current.px)
			return true, "Raised " .. Format.money(lp.ticket)
		end
	end
	return false, "Unknown investor"
end

handlers.goto = function(player, _f, a)
	local spawns = workspace:FindFirstChild("Spawns")
	local target = spawns and type(a.room) == "string" and spawns:FindFirstChild(a.room)
	local char = player.Character
	if target and target:IsA("BasePart") and char then
		char:PivotTo(target.CFrame)
		return true, ""
	end
	return false, "Nowhere"
end

Action.OnServerInvoke = function(player: Player, kind: any, args: any)
	local f = funds[player]
	if not f or current.d < 0 or type(kind) ~= "string" then
		return { ok = false, msg = "Loading" }
	end
	local now = os.clock()
	if lastAction[player] and now - lastAction[player] < 0.2 then
		return { ok = false, msg = "Slow down" }
	end
	lastAction[player] = now
	local h = handlers[kind]
	if not h then
		return { ok = false, msg = "Unknown" }
	end
	local ok, msg = h(player, f, if type(args) == "table" then args else {})
	if kind ~= "goto" then
		setReturn(player, f, current.px)
		send(player)
	end
	return { ok = ok, msg = msg }
end

-- ── the clock ──────────────────────────────────────────────────────────────

local function yesterday(d: number)
	local c1, c0 = market:closes(d - 1), market:closes(d - 2)
	local best, worst, bc, wc = nil, nil, -math.huge, math.huge
	for _, t in Config.TICKERS do
		if t.sym ~= Config.INDEX then
			local c = c1[t.sym] / c0[t.sym] - 1
			if c > bc then
				best, bc = t.sym, c
			end
			if c < wc then
				worst, wc = t.sym, c
			end
		end
	end
	return { idx = c1[Config.INDEX] / c0[Config.INDEX] - 1, best = best, bestChg = bc, worst = worst, worstChg = wc, day = d - 1 }
end

local function closeDays(from: number, to: number)
	for dd = from, to do
		market:advanceTo(dd)
		local px = market:closes(dd)
		for player, f in funds do
			if f.lastDay < dd then
				bookCloses(f, dd)
				Toast:FireClient(player, { kind = "close", last = f.lastClose })
			end
			pushRank(player, f, px)
			setReturn(player, f, px)
		end
	end
	for player in funds do
		task.spawn(save, player)
	end
end

local lastTop = 0
while true do
	local d, k = market:clock(os.time())
	if d ~= current.d or k ~= current.k then
		if current.d >= 0 and d > current.d then
			closeDays(current.d, d - 1)
		end
		local dayChanged = d ~= current.d
		current.d, current.k = d, k
		current.px = market:prices(d, k)
		current.prev = market:closes(d - 1)
		local y = if dayChanged or not current.y then yesterday(d) else current.y
		current.y = y
		Floor.update(world, {
			prices = current.px,
			prev = current.prev,
			series = function(sym: string)
				return market:series(sym, d, k)
			end,
			k = k,
			clockMinutes = clockMinutes(k),
			yesterday = y,
			ranks = ranks(current.px),
		})
		for player in funds do
			send(player)
		end
	end
	if os.clock() - lastTop > 60 then
		lastTop = os.clock()
		task.spawn(refreshGlobalTop)
	end
	task.wait(0.5)
end
