--!nonstrict
-- Andra Floor: the simulated market. A pure function of the clock: every server,
-- at the same moment, shows the same prices. No Roblox types, so tests can run it.
--
-- Each game day d draws one index move and, per stock, beta * index + drift +
-- catalyst + noise. Intraday prices follow a Brownian bridge from the open to that
-- close, so the close is known only to the code, never to the player.

local Market = {}
Market.__index = Market

local TWO32 = 4294967296

local function mul32(a: number, b: number): number
	local alo, ahi = a % 65536, a // 65536
	local blo, bhi = b % 65536, b // 65536
	return (((ahi * blo + alo * bhi) % 65536) * 65536 + alo * blo) % TWO32
end

local function mix(h: number, v: number): number
	v = v % TWO32
	v = mul32(v, 0xcc9e2d51)
	v = bit32.lrotate(v, 15)
	v = mul32(v, 0x1b873593)
	h = bit32.bxor(h, v)
	h = bit32.lrotate(h, 13)
	return (mul32(h, 5) + 0xe6546b64) % TWO32
end

local function fmix(h: number): number
	h = bit32.bxor(h, bit32.rshift(h, 16))
	h = mul32(h, 0x85ebca6b)
	h = bit32.bxor(h, bit32.rshift(h, 13))
	h = mul32(h, 0xc2b2ae35)
	return bit32.bxor(h, bit32.rshift(h, 16))
end

-- A uniform number in (0, 1) from up to four integers.
local function uniform(a: number, b: number, c: number, e: number?): number
	local h = mix(mix(mix(0x2545f491, a), b), c)
	h = mix(h, e or 0)
	return (fmix(h) + 0.5) / TWO32
end
Market.uniform = uniform

local function gauss(a: number, b: number, c: number): number
	local u1 = uniform(a, b, c, 1)
	local u2 = uniform(a, b, c, 2)
	return math.sqrt(-2 * math.log(u1)) * math.cos(2 * math.pi * u2)
end

export type Ticker = { sym: string, name: string, price: number, beta: number, drift: number, vol: number }
export type Catalyst = { sym: string, tilt: number }

function Market.new(cfg: any)
	local self = setmetatable({}, Market)
	self.cfg = cfg
	self.tickers = cfg.TICKERS :: { Ticker }
	self.index = {} :: { [string]: number }
	for i, t in self.tickers do
		self.index[t.sym] = i
	end
	-- log close at the end of day `cachedDay` (day -1 is the base price)
	self.cachedDay = -1
	self.logClose = {} :: { [string]: number }
	for _, t in self.tickers do
		self.logClose[t.sym] = math.log(t.price)
	end
	self.closeHistory = {} :: { [number]: { [string]: number } } -- recent days only
	self.historyDays = 400
	self.pathDay = nil :: number?
	self.paths = {} :: { [string]: { number } }
	return self
end

-- The game day and the intraday tick (0 .. TICKS - 1) at unix time `now`.
function Market:clock(now: number): (number, number, number)
	local t = now - self.cfg.EPOCH
	if t < 0 then
		t = 0
	end
	local d = t // self.cfg.DAY_SECONDS
	local into = t - d * self.cfg.DAY_SECONDS
	local k = math.floor(into / self.cfg.DAY_SECONDS * self.cfg.TICKS)
	return d, k, into / self.cfg.DAY_SECONDS
end

function Market:catalysts(d: number): { Catalyst }
	local cfg = self.cfg
	local pool = {}
	for _, t in self.tickers do
		if t.sym ~= cfg.INDEX then
			table.insert(pool, t.sym)
		end
	end
	local out = {}
	for j = 1, math.min(cfg.CATALYSTS_PER_DAY, #pool) do
		local pick = j + math.floor(uniform(d, 999, j) * (#pool - j + 1))
		pool[j], pool[pick] = pool[pick], pool[j]
		local size = cfg.CATALYST_MIN + (cfg.CATALYST_MAX - cfg.CATALYST_MIN) * uniform(d, 998, j)
		local sign = if uniform(d, 997, j) < 0.5 then -1 else 1
		table.insert(out, { sym = pool[j], tilt = sign * size })
	end
	return out
end

local function tiltOf(cats: { Catalyst }, sym: string): number
	for _, c in cats do
		if c.sym == sym then
			return c.tilt
		end
	end
	return 0
end

-- Log return of each name over day d, given the log closes of the day before.
-- A pull back towards the base price (REVERSION per day) keeps prices in a
-- realistic band however many game days pass; skill, not drift, makes money.
function Market:dayReturns(d: number, logPrev: { [string]: number }): { [string]: number }
	local cfg = self.cfg
	local kappa = cfg.REVERSION
	local m = cfg.INDEX_DRIFT + cfg.INDEX_VOL * gauss(d, 0, 0)
	local cats = self:catalysts(d)
	local out = {}
	for i, t in self.tickers do
		local pull = -kappa * (logPrev[t.sym] - math.log(t.price))
		if t.sym == cfg.INDEX then
			out[t.sym] = m + pull
		else
			out[t.sym] = t.beta * m + t.drift + tiltOf(cats, t.sym) + t.vol * gauss(d, i, 0) + pull
		end
	end
	return out
end

-- Bring the close cache up to the end of day `d`. `onChunk` may yield (task.wait).
function Market:advanceTo(d: number, onChunk: (() -> ())?)
	if d <= self.cachedDay then
		return
	end
	local n = 0
	while self.cachedDay < d do
		local day = self.cachedDay + 1
		local r = self:dayReturns(day, self.logClose)
		local snap = {}
		for _, t in self.tickers do
			self.logClose[t.sym] += r[t.sym]
			snap[t.sym] = self.logClose[t.sym]
		end
		self.cachedDay = day
		if d - day < self.historyDays then
			self.closeHistory[day] = snap
			self.closeHistory[day - self.historyDays] = nil
		end
		n += 1
		if onChunk and n % 2000 == 0 then
			onChunk()
		end
	end
end

-- Start the cache from a saved close (a checkpoint), so a server need not replay
-- every day since the epoch. `logClose` maps each symbol to its log close on `day`.
function Market:setCheckpoint(day: number, logClose: { [string]: number })
	if day <= self.cachedDay then
		return
	end
	for _, t in self.tickers do
		if type(logClose[t.sym]) ~= "number" then
			return -- a ticker was added since: replay from the epoch instead
		end
	end
	self.cachedDay = day
	local snap = {}
	for _, t in self.tickers do
		self.logClose[t.sym] = logClose[t.sym]
		snap[t.sym] = logClose[t.sym]
	end
	self.closeHistory[day] = snap
end

function Market:checkpoint(): (number, { [string]: number })
	return self.cachedDay, table.clone(self.logClose)
end

-- Log close of every name at the end of day d (d = -1: base prices).
function Market:logCloses(d: number): { [string]: number }
	if d < 0 then
		local base = {}
		for _, t in self.tickers do
			base[t.sym] = math.log(t.price)
		end
		return base
	end
	self:advanceTo(d)
	local snap = self.closeHistory[d]
	if snap then
		return snap
	end
	-- older than the history window: recompute from scratch
	local log = {}
	for _, t in self.tickers do
		log[t.sym] = math.log(t.price)
	end
	for day = 0, d do
		local r = self:dayReturns(day, log)
		for _, t in self.tickers do
			log[t.sym] += r[t.sym]
		end
	end
	return log
end

function Market:closes(d: number): { [string]: number }
	local out = {}
	for sym, v in self:logCloses(d) do
		out[sym] = math.exp(v)
	end
	return out
end

-- Intraday log-price path of day d, ticks 0 .. TICKS (TICKS = the close).
function Market:_paths(d: number)
	if self.pathDay == d then
		return self.paths
	end
	local cfg = self.cfg
	local T = cfg.TICKS
	local open = self:logCloses(d - 1)
	local r = self:dayReturns(d, open)
	local paths = {}
	for i, t in self.tickers do
		local sigma = if t.sym == cfg.INDEX
			then cfg.INDEX_VOL
			else math.sqrt((t.beta * cfg.INDEX_VOL) ^ 2 + t.vol ^ 2)
		local w = { [0] = 0 }
		for j = 1, T do
			w[j] = w[j - 1] + gauss(d, i, j) / math.sqrt(T)
		end
		local p = {}
		for j = 0, T do
			local bridge = w[j] - (j / T) * w[T]
			p[j] = open[t.sym] + r[t.sym] * j / T + sigma * bridge
		end
		paths[t.sym] = p
	end
	self.pathDay = d
	self.paths = paths
	return paths
end

-- Prices at tick k of day d. k = TICKS gives the close.
function Market:prices(d: number, k: number): { [string]: number }
	local paths = self:_paths(d)
	local out = {}
	for sym, p in paths do
		out[sym] = math.exp(p[math.clamp(k, 0, self.cfg.TICKS)])
	end
	return out
end

-- Intraday series of one name up to tick k, for charts.
function Market:series(sym: string, d: number, k: number): { number }
	local p = self:_paths(d)[sym]
	local out = {}
	for j = 0, math.clamp(k, 0, self.cfg.TICKS) do
		table.insert(out, math.exp(p[j]))
	end
	return out
end

export type Pitch = { sym: string, side: string, conviction: number }

-- The analyst's idea for one player on day d. Most ideas point at a real catalyst;
-- conviction tells them apart.
-- `slot` tells apart several analysts' ideas the same day; `hit` is the analyst's
-- hit rate (their skill), by default the config's.
function Market:pitch(d: number, userId: number, slot: number?, hit: number?): Pitch
	local cfg = self.cfg
	local uid = (math.abs(userId) + (slot or 0) * 7919) % 2147483647
	if uniform(d, uid, 4242) < (hit or cfg.ANALYST_HIT_RATE) then
		local cats = self:catalysts(d)
		local c = cats[1 + math.floor(uniform(d, uid, 4243) * #cats)]
		local strength = (math.abs(c.tilt) - cfg.CATALYST_MIN) / (cfg.CATALYST_MAX - cfg.CATALYST_MIN)
		return {
			sym = c.sym,
			side = if c.tilt > 0 then "long" else "short",
			conviction = 3 + math.clamp(math.floor(strength * 3), 0, 2),
		}
	end
	local names = {}
	for _, t in self.tickers do
		if t.sym ~= cfg.INDEX then
			table.insert(names, t.sym)
		end
	end
	return {
		sym = names[1 + math.floor(uniform(d, uid, 4244) * #names)],
		side = if uniform(d, uid, 4245) < 0.5 then "long" else "short",
		conviction = 1 + math.floor(uniform(d, uid, 4246) * 4),
	}
end

return Market
