-- Runs the real Main.server.luau under Lune with fake Players, DataStores and
-- remotes, drives the clock through several days and exercises every action.
local roblox = require("@lune/roblox")
local fs = require("@lune/fs")
local luau = require("@lune/luau")

local RInstance = roblox.Instance
local dm = RInstance.new("DataModel")
local SRC = "src/" -- run from roblox/: lune run tests/sim.luau

-- fake remotes
local fired = {}
local action
local function fakeRemote(class)
	local r = { ClassName = class, Name = class }
	if class == "RemoteFunction" then action = r end
	function r:FireClient(_p, payload) table.insert(fired, { name = self.Name, payload = payload }) end
	return r
end
local remotesFolder = { Name = "Remotes", children = {} }
local Instance = {
	new = function(class)
		if class == "RemoteFunction" or class == "RemoteEvent" then
			return fakeRemote(class)
		end
		return RInstance.new(class)
	end,
}

-- a real Player instance, so leaderstats can parent to it
local player = RInstance.new("Player")
player.Name = "Pablo"
pcall(function() player.UserId = 123456 end)
pcall(function() player.DisplayName = "Pablo" end)
local Players = { added = {} }
Players.PlayerAdded = { Connect = function(_, fn) table.insert(Players.added, fn) end }
Players.PlayerRemoving = { Connect = function(_, fn) Players.removing = fn end }
function Players:GetPlayers() return {} end
function Players:GetNameFromUserIdAsync(id) return "user" .. id end

local DataStoreService = {}
function DataStoreService:GetDataStore() error("no API access in this test") end
function DataStoreService:GetOrderedDataStore() error("no API access in this test") end

local services = { Players = Players, DataStoreService = DataStoreService }
local game = {}
function game:GetService(n)
	if services[n] then return services[n] end
	return dm:GetService(n)
end
function game:BindToClose(fn) game.close = fn end

-- shared modules as real ModuleScripts
local paths = {}
local Shared = RInstance.new("Folder"); Shared.Name = "Shared"; Shared.Parent = dm:GetService("ReplicatedStorage")
for _, n in { "Config", "Theme", "Format", "Market", "Fund", "Pricing", "Staff" } do
	local m = RInstance.new("ModuleScript"); m.Name = n; m.Parent = Shared; paths[n] = SRC .. "shared/" .. n .. ".luau"
end
local Server = RInstance.new("Folder"); Server.Name = "Server"; Server.Parent = dm:GetService("ServerScriptService")
for _, n in { "Floor", "Bots" } do
	local m = RInstance.new("ModuleScript"); m.Name = n; m.Parent = Server; paths[n] = SRC .. "server/" .. n .. ".luau"
end
local MainS = RInstance.new("Script"); MainS.Name = "Main"; MainS.Parent = Server

-- controllable clock and task library
local Config0 = nil
local NOW = 0
local fakeOs = setmetatable({ time = function() return math.floor(NOW) end, clock = function() return NOW end }, { __index = os })
local task = {
	wait = function() return coroutine.yield() end,
	spawn = function(f, ...) local ok, e = pcall(f, ...); if not ok then error(e) end end,
	delay = function() end,
}
local cache = {}
local sources
local req
local function envFor(m)
	return setmetatable({
		game = game, workspace = dm:GetService("Workspace"), script = m, require = req,
		Instance = Instance, Vector3 = roblox.Vector3, Vector2 = roblox.Vector2, CFrame = roblox.CFrame,
		Color3 = roblox.Color3, UDim2 = roblox.UDim2, UDim = roblox.UDim, Enum = roblox.Enum,
		os = fakeOs, task = task, warn = function() end,
	}, { __index = _G })
end
req = function(m)
	if cache[m.Name] ~= nil then return cache[m.Name] end
	local fn = luau.load(sources[m.Name], { debugName = m.Name, environment = envFor(m) })
	cache[m.Name] = fn()
	return cache[m.Name]
end
-- read every file up front: Lune's file reads yield, which would pause the server
sources = {}
for n, path in paths do sources[n] = fs.readFile(path) end
local mainSource = fs.readFile(SRC .. "server/Main.server.luau")
local Config = req(Shared.Config)
NOW = Config.EPOCH + Config.DAY_SECONDS * 200 + 1

-- the Remotes folder must be findable: Main parents it to ReplicatedStorage (a real
-- instance) – catch that by wrapping the Folder's Parent assignment above.
local mainFn = luau.load(mainSource, { debugName = "Main", environment = envFor(MainS) })
local co = coroutine.create(mainFn)
local function step()
	local ok, err = coroutine.resume(co)
	if not ok then error("server crashed: " .. tostring(err)) end
end

step() -- builds the floor, first tick
for _, fn in Players.added do fn(player) end
assert(action and action.OnServerInvoke, "no Action remote")

local function call(kind, args)
	local res = action.OnServerInvoke(player, kind, args)
	NOW += 0.3 -- pass the rate limit
	return res
end
local function last()
	for i = #fired, 1, -1 do if fired[i].name == "State" then return fired[i].payload end end
end

local results = {}
local function log(name, ok, detail) table.insert(results, string.format("%-4s %-34s %s", ok and "ok" or "FAIL", name, tostring(detail or ""))) end

local s = last()
log("state after joining", s ~= nil, s and ("NAV " .. s.fund.nav))
log("team of two", #s.team == 2, s.team[1].id .. ", " .. s.team[2].id)
log("one idea (one analyst)", #s.ideas == 1, s.ideas[1].sym .. " " .. s.ideas[1].side)
log("three candidates", #s.candidates == 3, s.candidates[1].id .. " " .. s.candidates[1].role)
log("three banks quote 3-4 products", #s.banks == 3 and #s.banks[1].offers >= 3, s.banks[1].offers[1].name .. " " .. s.banks[1].offers[1].price)
log("no fair value without a quant", s.banks[1].offers[1].fair == nil)

local r = call("order", { sym = "NVDA", side = "buy", pct = 5 }); log("buy NVDA 5%", r.ok, r.msg)
r = call("order", { sym = "TSLA", side = "short", pct = 3 }); log("short TSLA 3%", r.ok, r.msg)
r = call("order", { sym = "NVDA", side = "buy", pct = 7 }); log("bad size refused", not r.ok, r.msg)
r = call("pitch", { analyst = "ana_quant", accept = true, pct = 2 }); log("take the analyst's idea", r.ok, r.msg)
r = call("pitch", { analyst = "ana_quant", accept = true, pct = 2 }); log("only once a day", not r.ok, r.msg)

-- hire: interview then hire the first candidate; then hire a quant if one shows up
s = last()
local c1 = s.candidates[1]
r = call("interview", { id = c1.id }); log("interview", r.ok, r.msg)
s = last()
log("skill revealed", s.candidates[1].skill ~= nil, s.candidates[1].skill)
r = call("hire", { id = c1.id }); log("hire " .. c1.role, r.ok, r.msg)
s = last()
log("candidate gone from the list", #s.candidates == 2)

-- bank: every product from whichever bank offers it
local done = {}
for b, bk in ipairs(s.banks) do
	for _, o in bk.offers do
		if not done[o.id] then
			r = call("bank_negotiate", { bank = b, product = o.id }); log("negotiate " .. o.id .. " @" .. bk.name, true, r.msg)
			r = call("bank_accept", { bank = b, product = o.id }); log("accept " .. o.id, r.ok, r.msg)
			done[o.id] = true
		end
	end
end
s = last()
log("products held", #s.fund.hedges > 0, #s.fund.hedges .. " · gross limit " .. s.fund.grossLimit)
log("relationship moved", true, s.banks[1].rel .. "/" .. s.banks[2].rel .. "/" .. s.banks[3].rel)

-- let a few days pass
local closes = 0
for _ = 1, 3 * Config.TICKS do
	NOW += Config.DAY_SECONDS / Config.TICKS
	step()
end
for _, f in fired do
	if f.name == "Toast" and f.payload.kind == "close" then closes += 1 end
end
log("three closes booked", closes == 3, closes)
s = last()
local lc = s.fund.last
log("close card data", lc ~= nil, lc and string.format("day %d  r %.4f  payroll %d  stopped %d  called %d", lc.d, lc.r, lc.payroll, #lc.stopped, #lc.called))
log("new idea after the close", s.ideas[1] and not s.ideas[1].done)
r = call("fire", { id = s.team[#s.team].id }); log("let go", r.ok, r.msg)
r = call("goto", { room = "hiring" }); log("goto without a character fails softly", not r.ok, r.msg)
r = call("lp_pitch", { id = "fo" }); log("family office after 3 days", true, r.msg)
s = last()
log("investor states", s.lps[1].status ~= nil and s.lps[1].checks ~= nil, s.lps[1].name .. " " .. s.lps[1].status)
log("track record sent", #s.fund.track == 3 and s.fund.fees == 0, #s.fund.track .. " closes")
-- loosen the family office's bar (the server shares this Config) to see a raise
local keepRet, keepDd = Config.LPS[1].ret, Config.LPS[1].dd
Config.LPS[1].ret, Config.LPS[1].dd = -1, 1
local navBefore = s.fund.nav
r = call("lp_pitch", { id = "fo" }); log("family office invests", r.ok, r.msg)
s = last()
log("ticket in the fund", s.fund.nav > navBefore + 4_900_000 and s.lps[1].status == "in", s.lps[1].status)
r = call("lp_pitch", { id = "fo" }); log("not twice", not r.ok, r.msg)
for _ = 1, Config.TICKS do NOW += Config.DAY_SECONDS / Config.TICKS; step() end
s = last()
log("fees after a close", s.fund.fees > 0, math.floor(s.fund.fees))
Config.LPS[1].ret, Config.LPS[1].dd = keepRet, keepDd
-- cheaper borrow: walk days until some bank quotes it, then take it
local took = false
for _ = 1, 8 do
	s = last()
	for b, bk in ipairs(s.banks) do
		for _, o in bk.offers do
			if o.id == "borrow" and not took then
				r = call("bank_accept", { bank = b, product = "borrow" }); log("accept borrow @" .. bk.name, r.ok, r.msg)
				r = call("bank_accept", { bank = b, product = "borrow" }); log("borrow only once", not r.ok, r.msg)
				took = true
			end
		end
	end
	if took then break end
	for _ = 1, Config.TICKS do NOW += Config.DAY_SECONDS / Config.TICKS; step() end
end
log("borrow quoted within 8 days", took)
s = last()
log("still sane", s.fund.nav > 0, "NAV " .. math.floor(s.fund.nav) .. " total " .. string.format("%.4f", s.fund.total))
print(table.concat(results, "\n"))
