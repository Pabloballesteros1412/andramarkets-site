--!nonstrict
-- Andra Floor: the server. Builds the floor, runs the market clock, keeps each
-- player's fund, answers their orders and saves everything.

local DataStoreService = game:GetService("DataStoreService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage.Shared
local Config = require(Shared.Config)
local Market = require(Shared.Market)
local Fund = require(Shared.Fund)
local Format = require(Shared.Format)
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

local function bankPrice(f: any, d: number): (number, boolean)
	local q = f.quote
	if type(q) ~= "table" or q.d ~= d then
		return Config.PUT_SPREAD.price, false
	end
	return q.price, q.tried
end

local function stateFor(player: Player, d: number, k: number, px: { [string]: number }, prev: { [string]: number })
	local f = funds[player]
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
		table.insert(hedges, { name = "S&P 500 put spread", value = Fund.hedgeValue(h, px[h.u]), left = h.expires - d + 1 })
	end
	local lps = {}
	for _, lp in Config.LPS do
		table.insert(lps, { id = lp.id, name = lp.name, ticket = lp.ticket, checks = Fund.lpChecks(f, lp, px), raised = f.raised[lp.id] == true, need = { days = lp.days, ret = lp.ret, dd = lp.dd } })
	end
	local mk = {}
	for _, t in Config.TICKERS do
		table.insert(mk, { sym = t.sym, name = t.name, p = px[t.sym], c = px[t.sym] / prev[t.sym] - 1 })
	end
	local pitch = market:pitch(d, player.UserId)
	local tier, nextAum = Fund.tier(Config, nav)
	local price, tried = bankPrice(f, d)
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
			pos = pos,
			hedges = hedges,
			maxDD = f.maxDD,
			days = f.days,
			cheapBorrow = d <= f.cheapBorrowUntil,
			rel = f.bankRel,
			last = f.lastClose,
		},
		pitch = { sym = pitch.sym, side = pitch.side, conviction = pitch.conviction, done = f.pitchDay == d },
		lps = lps,
		bank = { name = Config.BANKS[1], price = price, fair = Config.PUT_SPREAD.fair, tried = tried, spread = Config.PUT_SPREAD, borrow = Config.CHEAP_BORROW },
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
	if type(saved) == "table" and saved.v == 1 then
		f = saved
		f.raised = f.raised or {}
		f.hedges = f.hedges or {}
		f.hist = f.hist or {}
		bookCloses(f, d - 1)
	else
		f = Fund.new(Config.START_AUM, d)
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

local handlers: { [string]: (Player, FundState, any) -> (boolean, string) } = {}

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
	return Fund.order(f, a.sym, a.side, a.pct, current.px, Config)
end

handlers.close = function(_player, f, a)
	if type(a.sym) ~= "string" then
		return false, "No position"
	end
	return Fund.closePosition(f, a.sym, current.px, Config)
end

handlers.pitch = function(player, f, a)
	if f.pitchDay == current.d then
		return false, "Next idea tomorrow"
	end
	f.pitchDay = current.d
	if not a.accept then
		return true, "Passed"
	end
	local idea = market:pitch(current.d, player.UserId)
	local pct = if VALID_SIZE[a.pct] then a.pct else 3
	return Fund.order(f, idea.sym, if idea.side == "long" then "buy" else "short", pct, current.px, Config)
end

handlers.bank_negotiate = function(_player, f, _a)
	local price, tried = bankPrice(f, current.d)
	if tried then
		return false, "They won't move again today"
	end
	local fair = Config.PUT_SPREAD.fair
	if math.random() < 0.25 + 0.1 * f.bankRel then
		local better = fair + (price - fair) * 0.4
		f.quote = { d = current.d, price = better, tried = true }
		return true, string.format("New price %.2f%%", better * 100)
	end
	f.quote = { d = current.d, price = price, tried = true }
	f.bankRel = math.max(0, f.bankRel - 1)
	return false, "No. And they noticed."
end

handlers.bank_accept = function(_player, f, a)
	local nav = Fund.nav(f, current.px)
	if a.product == "putspread" then
		if #f.hedges >= 3 then
			return false, "Three hedges is the limit"
		end
		local ps = Config.PUT_SPREAD
		local price = bankPrice(f, current.d)
		local s0 = current.px[Config.INDEX]
		local notional = nav * ps.cover
		Fund.addHedge(f, {
			kind = "putspread",
			u = Config.INDEX,
			notional = notional,
			s0 = s0,
			k1 = s0 * ps.upper,
			k2 = s0 * ps.lower,
			expires = current.d + ps.days - 1,
		}, notional * price)
		f.bankRel = math.min(5, f.bankRel + 1)
		return true, "Hedged"
	elseif a.product == "borrow" then
		local b = Config.CHEAP_BORROW
		if current.d <= f.cheapBorrowUntil then
			return false, "You already have it"
		end
		f.cash -= b.cost
		f.cheapBorrowUntil = current.d + b.days - 1
		f.bankRel = math.min(5, f.bankRel + 1)
		return true, "Borrow is cheaper"
	end
	return false, "Unknown product"
end

handlers.lp_pitch = function(_player, f, a)
	for _, lp in Config.LPS do
		if lp.id == a.id then
			if f.raised[lp.id] then
				return false, "Already in"
			end
			local c = Fund.lpChecks(f, lp, current.px)
			if not (c.days and c.ret and c.dd) then
				return false, "Not yet"
			end
			Fund.addCapital(f, lp.ticket, current.px)
			f.raised[lp.id] = true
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
