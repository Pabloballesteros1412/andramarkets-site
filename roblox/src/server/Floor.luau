--!nonstrict
-- Andra Floor: builds the trading floor at server start and keeps its shared
-- screens live. One room per department; every screen shows the same market.

local Lighting = game:GetService("Lighting")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage.Shared
local Config = require(Shared.Config)
local Theme = require(Shared.Theme)
local Format = require(Shared.Format)
local Bots = require(script.Parent.Bots)

local Floor = {}

local HALF_X, HALF_Z, HEIGHT = 80, 52, 26
local ROWS = { -30, -16, -2, 12 }
local SEATS_X = { 6, 12, 18, 24, 30, 36 }

-- ── helpers ─────────────────────────────────────────────────────────────────

local function part(parent: Instance, name: string, size: Vector3, cf: CFrame, color: Color3, material: Enum.Material?): Part
	local p = Instance.new("Part")
	p.Name = name
	p.Size = size
	p.CFrame = cf
	p.Color = color
	p.Material = material or Enum.Material.SmoothPlastic
	p.Anchored = true
	p.TopSurface = Enum.SurfaceType.Smooth
	p.BottomSurface = Enum.SurfaceType.Smooth
	p.Parent = parent
	return p
end

local function folder(parent: Instance, name: string): Folder
	local f = Instance.new("Folder")
	f.Name = name
	f.Parent = parent
	return f
end

local function surface(p: BasePart, face: Enum.NormalId, pps: number): Frame
	local gui = Instance.new("SurfaceGui")
	gui.Face = face
	gui.SizingMode = Enum.SurfaceGuiSizingMode.PixelsPerStud
	gui.PixelsPerStud = pps
	gui.LightInfluence = 0
	gui.Brightness = 1.4
	gui.MaxDistance = 220
	gui.Parent = p
	local bg = Instance.new("Frame")
	bg.Name = "Bg"
	bg.Size = UDim2.fromScale(1, 1)
	bg.BackgroundColor3 = Theme.GROUND
	bg.BorderSizePixel = 0
	bg.Parent = gui
	return bg
end

local function text(parent: Instance, s: string, size: number, font: Enum.Font, color: Color3, pos: UDim2, sz: UDim2, xa: Enum.TextXAlignment?): TextLabel
	local l = Instance.new("TextLabel")
	l.BackgroundTransparency = 1
	l.Text = s
	l.TextSize = size
	l.Font = font
	l.TextColor3 = color
	l.Position = pos
	l.Size = sz
	l.TextXAlignment = xa or Enum.TextXAlignment.Left
	l.TextYAlignment = Enum.TextYAlignment.Center
	l.TextTruncate = Enum.TextTruncate.AtEnd
	l.Parent = parent
	return l
end

local function rgbHex(c: Color3): string
	return string.format("#%02x%02x%02x", math.floor(c.R * 255 + 0.5), math.floor(c.G * 255 + 0.5), math.floor(c.B * 255 + 0.5))
end

local function chgText(label: TextLabel, x: number)
	label.Text = Format.pct(x)
	label.TextColor3 = Theme.dirColor(Format.dir(x))
end

-- A row of bars for an intraday series. Inside charts red and green are allowed:
-- each bar is green above the open and red below it.
local function makeBars(parent: Instance, n: number, pos: UDim2, size: UDim2): { Frame }
	local holder = Instance.new("Frame")
	holder.Name = "Chart"
	holder.BackgroundTransparency = 1
	holder.Position = pos
	holder.Size = size
	holder.Parent = parent
	local bars = {}
	for i = 1, n do
		local b = Instance.new("Frame")
		b.BorderSizePixel = 0
		b.AnchorPoint = Vector2.new(0, 1)
		b.Position = UDim2.new((i - 1) / n, 0, 1, 0)
		b.Size = UDim2.new(1 / n, -1, 0, 0)
		b.BackgroundColor3 = Theme.FAINT
		b.Parent = holder
		bars[i] = b
	end
	return bars
end

local function drawBars(bars: { Frame }, series: { number }, slots: number)
	local n = #bars
	if #series == 0 then
		return
	end
	local open = series[1]
	local lo, hi = math.huge, -math.huge
	for _, v in series do
		lo = math.min(lo, v)
		hi = math.max(hi, v)
	end
	local span = math.max(hi - lo, open * 0.002)
	for i = 1, n do
		local j = math.floor((i - 1) / n * slots) + 1
		local v = series[j]
		local b = bars[i]
		if v then
			b.Visible = true
			b.Size = UDim2.new(1 / n, -1, 0.08 + 0.92 * (v - lo) / span, 0)
			b.BackgroundColor3 = if v >= open then Theme.UP else Theme.DOWN
		else
			b.Visible = false
		end
	end
end

-- ── the world ───────────────────────────────────────────────────────────────

export type Monitor = { kind: string, syms: { string }, labels: { [string]: TextLabel }, rows: { any }?, bars: { Frame }? }

export type World = {
	monitors: { Monitor },
	big: any,
	tape: TextLabel,
	clocks: { TextLabel },
	data: { [string]: { chg: TextLabel, price: TextLabel } },
	meeting: any,
	research: { [string]: { chg: TextLabel, price: TextLabel } },
	rankRows: { { name: TextLabel, ret: TextLabel } },
	tick: number,
}

local SYMS: { string } = {}
for _, t in Config.TICKERS do
	table.insert(SYMS, t.sym)
end
local STOCKS: { string } = {}
for _, t in Config.TICKERS do
	if t.sym ~= Config.INDEX then
		table.insert(STOCKS, t.sym)
	end
end
local NAMES: { [string]: string } = {}
for _, t in Config.TICKERS do
	NAMES[t.sym] = t.name
end

local function monitorWidget(screen: BasePart, face: Enum.NormalId, n: number): Monitor
	local bg = surface(screen, face, 60)
	local kinds = { "quote", "chart", "list", "quote" }
	local kind = kinds[(n % #kinds) + 1]
	local sym = SYMS[(n * 7 % #SYMS) + 1]
	local m: Monitor = { kind = kind, syms = { sym }, labels = {} }
	if kind == "quote" then
		m.labels.sym = text(bg, sym, 16, Theme.FONT_BOLD, Theme.DIM, UDim2.fromOffset(8, 4), UDim2.new(1, -16, 0, 20))
		m.labels.price = text(bg, "", 30, Theme.FONT_BOLD, Theme.INK, UDim2.fromOffset(8, 28), UDim2.new(1, -16, 0, 34))
		m.labels.chg = text(bg, "", 20, Theme.FONT_BOLD, Theme.INK, UDim2.fromOffset(8, 64), UDim2.new(1, -16, 0, 24))
	elseif kind == "chart" then
		m.labels.sym = text(bg, sym, 14, Theme.FONT_BOLD, Theme.DIM, UDim2.fromOffset(8, 2), UDim2.new(0.5, -8, 0, 18))
		m.labels.chg = text(bg, "", 14, Theme.FONT_BOLD, Theme.INK, UDim2.new(0.5, 0, 0, 2), UDim2.new(0.5, -8, 0, 18), Enum.TextXAlignment.Right)
		m.bars = makeBars(bg, 24, UDim2.fromOffset(8, 24), UDim2.new(1, -16, 1, -30))
	else
		m.syms = {}
		m.rows = {}
		for r = 1, 4 do
			local s = STOCKS[((n + r * 3) % #STOCKS) + 1]
			table.insert(m.syms, s)
			local y = 4 + (r - 1) * 23
			local row = {
				sym = text(bg, s, 15, Theme.FONT_MEDIUM, Theme.INK, UDim2.fromOffset(8, y), UDim2.new(0.5, -8, 0, 21)),
				chg = text(bg, "", 15, Theme.FONT_BOLD, Theme.INK, UDim2.new(0.5, 0, 0, y), UDim2.new(0.5, -8, 0, 21), Enum.TextXAlignment.Right),
			}
			table.insert(m.rows :: { any }, row)
		end
	end
	return m
end

local function sign(parent: Instance, cf: CFrame, title: string, sub: string?)
	local p = part(parent, "Sign", Vector3.new(14, 2.6, 0.3), cf, Theme.GROUND)
	p.CanCollide = false
	for _, face in { Enum.NormalId.Front, Enum.NormalId.Back } do
		local bg = surface(p, face, 30)
		local stroke = Instance.new("UIStroke")
		stroke.Color = Theme.INK
		stroke.Thickness = 3
		stroke.ApplyStrokeMode = Enum.ApplyStrokeMode.Border
		stroke.Parent = bg
		text(bg, title, 38, Theme.FONT_HEAVY, Theme.INK, UDim2.fromScale(0, if sub then 0.06 else 0), UDim2.fromScale(1, if sub then 0.6 else 1), Enum.TextXAlignment.Center)
		if sub then
			text(bg, sub, 18, Theme.FONT_MEDIUM, Theme.DIM, UDim2.fromScale(0, 0.62), UDim2.fromScale(1, 0.32), Enum.TextXAlignment.Center)
		end
	end
	-- hanging rods
	for _, x in { -6, 6 } do
		local rod = part(parent, "Rod", Vector3.new(0.12, HEIGHT - cf.Position.Y, 0.12), cf * CFrame.new(x, (HEIGHT - cf.Position.Y) / 2 + 1.3, 0), Color3.fromRGB(40, 40, 44))
		rod.CanCollide = false
	end
end

local function prompt(parent: BasePart, action: string, object: string, panel: string)
	local pp = Instance.new("ProximityPrompt")
	pp.ActionText = action
	pp.ObjectText = object
	pp.KeyboardKeyCode = Enum.KeyCode.E
	pp.MaxActivationDistance = 12
	pp.RequiresLineOfSight = false
	pp.HoldDuration = 0
	pp:SetAttribute("Panel", panel)
	pp.Parent = parent
end

local function anchor(parent: Instance, name: string, pos: Vector3): Part
	local a = Instance.new("Part")
	a.Name = name
	a.Size = Vector3.new(1, 1, 1)
	a.Position = pos
	a.Anchored = true
	a.CanCollide = false
	a.CanQuery = false
	a.CanTouch = false
	a.Transparency = 1
	a.Parent = parent
	return a
end

local function glassWall(parent: Instance, from: Vector3, to: Vector3)
	local mid = (from + to) / 2
	local len = (to - from).Magnitude
	local cf = CFrame.lookAt(mid, to) -- length along the look vector
	local g = part(parent, "Glass", Vector3.new(0.25, 14, len), cf * CFrame.new(0, 7, 0), Theme.GLASS, Enum.Material.Glass)
	g.Transparency = 0.82
	part(parent, "Frame", Vector3.new(0.4, 0.4, len), cf * CFrame.new(0, 14, 0), Theme.DESK)
	part(parent, "Frame", Vector3.new(0.4, 0.3, len), cf * CFrame.new(0, 0.15, 0), Theme.DESK)
end

local function plant(parent: Instance, pos: Vector3)
	part(parent, "Pot", Vector3.new(2.4, 2.6, 2.4), CFrame.new(pos + Vector3.new(0, 1.3, 0)), Theme.DESK)
	for i = 0, 6 do
		local a = i / 7 * math.pi * 2
		local leaf = part(parent, "Leaf", Vector3.new(0.5, 4.2, 1.1), CFrame.new(pos + Vector3.new(0, 4.2, 0)) * CFrame.Angles(0, a, math.rad(22)) * CFrame.new(0, 0.6, 0), Color3.fromRGB(225, 228, 226))
		leaf.CanCollide = false
	end
end

local function zone(parent: Instance, id: string, x0: number, x1: number, z0: number, z1: number)
	local z = Instance.new("Part")
	z.Name = id
	z.Size = Vector3.new(x1 - x0, HEIGHT, z1 - z0)
	z.Position = Vector3.new((x0 + x1) / 2, HEIGHT / 2, (z0 + z1) / 2)
	z.Anchored = true
	z.CanCollide = false
	z.CanQuery = false
	z.CanTouch = false
	z.Transparency = 1
	z.Parent = parent
end

local function spawnPoint(parent: Instance, id: string, pos: Vector3, look: Vector3)
	local s = anchor(parent, id, pos)
	s.CFrame = CFrame.lookAt(pos, Vector3.new(look.X, pos.Y, look.Z))
end

-- A ceiling light for a side room the floor's strips don't reach.
local function roomLight(parent: Instance, x: number, z: number, w: number)
	local strip = part(parent, "RoomLight", Vector3.new(w, 0.2, 0.8), CFrame.new(x, HEIGHT - 0.1, z), Theme.LIGHT, Enum.Material.Neon)
	local l = Instance.new("SurfaceLight")
	l.Face = Enum.NormalId.Bottom
	l.Range = 30
	l.Brightness = 1.4
	l.Angle = 120
	l.Color = Theme.LIGHT
	l.Parent = strip
end

function Floor.build(): World
	Lighting.Ambient = Color3.fromRGB(34, 36, 40)
	Lighting.OutdoorAmbient = Color3.fromRGB(20, 20, 24)
	Lighting.Brightness = 1
	Lighting.ClockTime = 0
	Lighting.GlobalShadows = true
	Lighting.EnvironmentDiffuseScale = 0.3
	Lighting.EnvironmentSpecularScale = 0.3

	local root = folder(workspace, "AndraFloor")
	local shell = folder(root, "Shell")
	local desks = folder(root, "Desks")
	local rooms = folder(root, "Rooms")
	local people = folder(root, "People")
	local zones = folder(workspace, "Zones")
	local spawns = folder(workspace, "Spawns")

	-- shell: floor, walls, ceiling, light strips
	part(shell, "Floor", Vector3.new(HALF_X * 2, 1, HALF_Z * 2), CFrame.new(0, -0.5, 0), Theme.FLOOR, Enum.Material.Concrete)
	part(shell, "Ceiling", Vector3.new(HALF_X * 2, 1, HALF_Z * 2), CFrame.new(0, HEIGHT + 0.5, 0), Theme.WALL)
	part(shell, "Wall", Vector3.new(HALF_X * 2, HEIGHT, 1), CFrame.new(0, HEIGHT / 2, -HALF_Z - 0.5), Theme.WALL)
	part(shell, "Wall", Vector3.new(HALF_X * 2, HEIGHT, 1), CFrame.new(0, HEIGHT / 2, HALF_Z + 0.5), Theme.WALL)
	part(shell, "Wall", Vector3.new(1, HEIGHT, HALF_Z * 2), CFrame.new(-HALF_X - 0.5, HEIGHT / 2, 0), Theme.WALL)
	part(shell, "Wall", Vector3.new(1, HEIGHT, HALF_Z * 2), CFrame.new(HALF_X + 0.5, HEIGHT / 2, 0), Theme.WALL)
	for z = -44, 44, 11 do
		local strip = part(shell, "LightStrip", Vector3.new(110, 0.2, 0.8), CFrame.new(0, HEIGHT - 0.1, z), Theme.LIGHT, Enum.Material.Neon)
		local l = Instance.new("SurfaceLight")
		l.Face = Enum.NormalId.Bottom
		l.Range = 30
		l.Brightness = 1.6
		l.Angle = 120
		l.Color = Theme.LIGHT
		l.Parent = strip
	end

	local world: World = {
		monitors = {},
		big = {},
		tape = nil :: any,
		clocks = {},
		data = {},
		meeting = {},
		research = {},
		rankRows = {},
		tick = 0,
	}

	-- ── trading desks: four rows, two banks each, a trader at most seats ────
	local n = 0
	for r, z in ROWS do
		for _, side in { -1, 1 } do
			local cx = side * 21
			part(desks, "Desk", Vector3.new(36, 0.4, 3.6), CFrame.new(cx, 2.9, z), Theme.DESK_TOP)
			part(desks, "Modesty", Vector3.new(36, 2.7, 0.3), CFrame.new(cx, 1.35, z - 1.6), Theme.DESK)
			for _, ex in { -17.8, 17.8 } do
				part(desks, "DeskLeg", Vector3.new(0.4, 2.7, 3.4), CFrame.new(cx + ex, 1.35, z), Theme.DESK)
			end
			-- monitor rail
			part(desks, "Rail", Vector3.new(36, 0.25, 0.25), CFrame.new(cx, 7.1, z - 1.0), Color3.fromRGB(50, 50, 54))
			for _, sx in SEATS_X do
				local x = side * sx
				for row = 0, 1 do
					for col = -1, 1, 2 do
						n += 1
						local scr = part(desks, "Monitor", Vector3.new(2.8, 1.7, 0.15), CFrame.new(x + col * 1.45, 4.25 + row * 1.85, z - 1.05) * CFrame.Angles(math.rad(-6), math.rad(col * -8), 0), Theme.MONITOR)
						scr.CanCollide = false
						table.insert(world.monitors, monitorWidget(scr, Enum.NormalId.Back, n))
					end
				end
				part(desks, "Stand", Vector3.new(0.3, 4.2, 0.3), CFrame.new(x, 5.0, z - 1.25), Color3.fromRGB(50, 50, 54))
				-- voice turret
				local turret = part(desks, "Turret", Vector3.new(1.6, 0.9, 1.0), CFrame.new(x + 2.2, 3.4, z + 0.3) * CFrame.Angles(math.rad(-30), 0, 0), Color3.fromRGB(30, 30, 33))
				turret.CanCollide = false
				part(desks, "Keyboard", Vector3.new(2.2, 0.12, 0.8), CFrame.new(x, 3.15, z + 0.6), Color3.fromRGB(30, 30, 33)).CanCollide = false

				local seat = CFrame.new(x, 0, z + 2.6) * CFrame.Angles(0, 0, 0)
				Bots.chair(desks, seat)
				local named = r == 4 and side == 1 and sx == 6
				local filled = named or ((sx + r * 5 + side * 3) % 7 ~= 0)
				if filled then
					local bot = Bots.make(people, seat * CFrame.new(0, 0, 0.4), {
						seated = true,
						headset = (sx + r) % 3 == 0 or named,
						suit = Theme.SUITS[((sx // 6 + r) % 4) + 1],
						tie = Theme.TIES[((sx + r) % 3) + 1],
						name = if named then "wallst_kid" else nil,
						role = if named then "Trader" else nil,
					})
					if named then
						local a = anchor(bot, "PromptAnchor", (seat * CFrame.new(0, 3.5, 1.2)).Position)
						prompt(a, "Give an order", "wallst_kid", "orders")
					end
				end
			end
		end

		-- hanging TV clusters over each row
		for _, hx in { -21, 21 } do
			local hub = CFrame.new(hx, 16.5, z - 0.5)
			part(desks, "TvRod", Vector3.new(0.2, HEIGHT - 16.5, 0.2), hub * CFrame.new(0, (HEIGHT - 16.5) / 2 + 1.6, 0), Color3.fromRGB(40, 40, 44)).CanCollide = false
			for i = -1, 1 do
				local tv = part(desks, "Tv", Vector3.new(5.2, 3.0, 0.25), hub * CFrame.Angles(0, math.rad(i * 28), 0) * CFrame.new(i * 5.0, 0, 0), Theme.MONITOR)
				tv.CanCollide = false
				for _, face in { Enum.NormalId.Front, Enum.NormalId.Back } do
					n += 1
					table.insert(world.monitors, monitorWidget(tv, face, n))
				end
			end
		end
	end
	sign(desks, CFrame.new(0, 19, 22), "TRADING DESKS", "Your traders · execution")

	-- ── the big screen, clocks and tape on the front wall ───────────────────
	do
		local wallZ = -HALF_Z + 0.4
		local scr = part(rooms, "BigScreen", Vector3.new(62, 15, 0.4), CFrame.new(0, 11.5, wallZ), Theme.MONITOR)
		local bg = surface(scr, Enum.NormalId.Back, 24)
		local W = 62 * 24
		if Theme.LOGO ~= "" then
			local logo = Instance.new("ImageLabel")
			logo.BackgroundTransparency = 1
			logo.Image = Theme.LOGO
			logo.ScaleType = Enum.ScaleType.Fit
			logo.Position = UDim2.fromOffset(30, 20)
			logo.Size = UDim2.fromOffset(70, 60)
			logo.Parent = bg
		end
		text(bg, "ANDRA MARKETS", 44, Theme.FONT_HEAVY, Theme.INK, UDim2.fromOffset(if Theme.LOGO ~= "" then 112 else 30, 20), UDim2.fromOffset(600, 60))
		world.big.idxName = text(bg, "S&N 500", 30, Theme.FONT_BOLD, Theme.DIM, UDim2.fromOffset(30, 96), UDim2.fromOffset(400, 36))
		world.big.idxPrice = text(bg, "", 72, Theme.FONT_HEAVY, Theme.INK, UDim2.fromOffset(30, 130), UDim2.fromOffset(500, 80))
		world.big.idxChg = text(bg, "", 40, Theme.FONT_BOLD, Theme.INK, UDim2.fromOffset(30, 210), UDim2.fromOffset(400, 48))
		world.big.bars = makeBars(bg, 120, UDim2.fromOffset(30, 270), UDim2.fromOffset(math.floor(W * 0.55), 60 + 15 * 24 - 270 - 90))
		text(bg, "Simulated market. Fictional names, not real prices.", 18, Theme.FONT_MEDIUM, Theme.DIM, UDim2.fromOffset(32, 72), UDim2.fromOffset(600, 22))
		world.big.rows = {}
		local x0 = math.floor(W * 0.62)
		for i, sym in STOCKS do
			local y = 28 + (i - 1) * 29
			world.big.rows[sym] = {
				sym = text(bg, sym, 24, Theme.FONT_BOLD, Theme.INK, UDim2.fromOffset(x0, y), UDim2.fromOffset(120, 28)),
				name = text(bg, NAMES[sym], 20, Theme.FONT, Theme.DIM, UDim2.fromOffset(x0 + 110, y), UDim2.fromOffset(170, 28)),
				price = text(bg, "", 24, Theme.FONT_MONO, Theme.INK, UDim2.fromOffset(x0 + 280, y), UDim2.fromOffset(130, 28), Enum.TextXAlignment.Right),
				chg = text(bg, "", 24, Theme.FONT_BOLD, Theme.INK, UDim2.fromOffset(x0 + 420, y), UDim2.fromOffset(120, 28), Enum.TextXAlignment.Right),
			}
		end

		local clocks = part(rooms, "Clocks", Vector3.new(62, 2.4, 0.3), CFrame.new(0, 20.6, wallZ), Theme.MONITOR)
		local cbg = surface(clocks, Enum.NormalId.Back, 24)
		local cities = { "NEW YORK", "LONDON", "MADRID", "HONG KONG", "TOKYO" }
		for i, c in cities do
			local x = (i - 1) / #cities
			text(cbg, c, 16, Theme.FONT_BOLD, Theme.DIM, UDim2.new(x, 20, 0, 4), UDim2.new(1 / #cities, -40, 0, 20), Enum.TextXAlignment.Center)
			world.clocks[i] = text(cbg, "", 30, Theme.FONT_MONO, Theme.INK, UDim2.new(x, 20, 0, 22), UDim2.new(1 / #cities, -40, 0, 32), Enum.TextXAlignment.Center)
		end

		local tape = part(rooms, "Tape", Vector3.new(96, 1.6, 0.3), CFrame.new(0, 2.6, wallZ), Theme.MONITOR)
		local tbg = surface(tape, Enum.NormalId.Back, 20)
		world.tape = text(tbg, "", 22, Theme.FONT_BOLD, Theme.INK, UDim2.fromOffset(16, 0), UDim2.new(1, -32, 1, 0))
		world.tape.RichText = true
	end

	-- ── PM office (back right) ───────────────────────────────────────────────
	do
		glassWall(rooms, Vector3.new(52, 0, -26), Vector3.new(78, 0, -26))
		glassWall(rooms, Vector3.new(52, 0, -50), Vector3.new(52, 0, -34))
		part(rooms, "PmDesk", Vector3.new(10, 0.4, 4), CFrame.new(66, 2.9, -42), Theme.DESK_TOP)
		part(rooms, "PmDeskBase", Vector3.new(9.6, 2.7, 3.6), CFrame.new(66, 1.35, -42), Theme.DESK)
		local book = part(rooms, "BookScreen", Vector3.new(14, 7.5, 0.3), CFrame.new(66, 8.2, -HALF_Z + 0.4), Theme.MONITOR)
		book.CanCollide = false
		Bots.chair(rooms, CFrame.new(66, 0, -45) * CFrame.Angles(0, math.pi, 0))
		-- the PM's own monitors, facing the chair
		for j = -1, 1 do
			local m = part(rooms, "Monitor", Vector3.new(2.8, 1.7, 0.15), CFrame.new(66 + j * 3.0, 4.3, -42.9) * CFrame.Angles(0, math.pi + math.rad(j * 10), 0), Theme.MONITOR)
			m.CanCollide = false
			n += 1
			table.insert(world.monitors, monitorWidget(m, Enum.NormalId.Front, n))
		end
		local desk = anchor(rooms, "PmPrompt", Vector3.new(66, 4, -39.5))
		prompt(desk, "Your book", "PM Office", "book")
		Bots.make(people, CFrame.new(60, 0, -36) * CFrame.Angles(0, math.rad(-120), 0), {
			name = "ana_quant",
			role = "Analyst",
			suit = Theme.SUITS[5],
			pose = "point",
		})
		local a = anchor(rooms, "AnalystPmPrompt", Vector3.new(60, 4, -36))
		prompt(a, "Hear the idea", "ana_quant", "pitch")
		plant(rooms, Vector3.new(76, 0, -28.5))
		sign(rooms, CFrame.new(65, 17, -26), "PM OFFICE", "Your book · your call")
		zone(zones, "pm", 52, 80, -52, -26)
		spawnPoint(spawns, "pm", Vector3.new(66, 3, -30), Vector3.new(66, 3, -42))
	end

	-- ── research (back left) ────────────────────────────────────────────────
	do
		glassWall(rooms, Vector3.new(-78, 0, -26), Vector3.new(-52, 0, -26))
		glassWall(rooms, Vector3.new(-52, 0, -50), Vector3.new(-52, 0, -34))
		local scr = part(rooms, "ResearchScreen", Vector3.new(20, 10, 0.3), CFrame.new(-65, 8.5, -HALF_Z + 0.4), Theme.MONITOR)
		local bg = surface(scr, Enum.NormalId.Back, 30)
		text(bg, "COVERAGE", 22, Theme.FONT_BOLD, Theme.DIM, UDim2.fromOffset(24, 14), UDim2.fromOffset(300, 28))
		for i, sym in STOCKS do
			local col = (i - 1) // 6
			local row = (i - 1) % 6
			local x, y = 24 + col * 300, 56 + row * 38
			text(bg, sym, 24, Theme.FONT_BOLD, Theme.INK, UDim2.fromOffset(x, y), UDim2.fromOffset(90, 32))
			world.research[sym] = {
				price = text(bg, "", 22, Theme.FONT_MONO, Theme.DIM, UDim2.fromOffset(x + 90, y), UDim2.fromOffset(100, 32), Enum.TextXAlignment.Right),
				chg = text(bg, "", 22, Theme.FONT_BOLD, Theme.INK, UDim2.fromOffset(x + 190, y), UDim2.fromOffset(90, 32), Enum.TextXAlignment.Right),
			}
		end
		for i = 0, 1 do
			local z = -44 + i * 8
			part(rooms, "ResearchDesk", Vector3.new(12, 0.4, 3.4), CFrame.new(-65, 2.9, z), Theme.DESK_TOP)
			part(rooms, "ResearchDeskBase", Vector3.new(11.6, 2.7, 0.3), CFrame.new(-65, 1.35, z - 1.5), Theme.DESK)
			for j = -1, 1 do
				local m = part(rooms, "Monitor", Vector3.new(2.8, 1.7, 0.15), CFrame.new(-65 + j * 3.2, 4.3, z - 1.0), Theme.MONITOR)
				m.CanCollide = false
				n += 1
				table.insert(world.monitors, monitorWidget(m, Enum.NormalId.Back, n))
			end
			Bots.chair(rooms, CFrame.new(-65 + (i * 4 - 2), 0, z + 2.6))
			Bots.make(people, CFrame.new(-65 + (i * 4 - 2), 0, z + 3.0), { seated = true, suit = Theme.SUITS[2 + i], tie = Theme.TIES[2] })
		end
		sign(rooms, CFrame.new(-65, 17, -26), "RESEARCH", "Analyst ideas")
		zone(zones, "research", -80, -52, -52, -26)
		spawnPoint(spawns, "research", Vector3.new(-65, 3, -29), Vector3.new(-65, 3, -45))
	end

	-- ── morning meeting (left wall) ─────────────────────────────────────────
	do
		local wall = part(rooms, "MeetingWall", Vector3.new(0.4, 13, 30), CFrame.new(-HALF_X + 0.4, 9.5, 0), Theme.MONITOR)
		local bg = surface(wall, Enum.NormalId.Right, 26)
		text(bg, "MORNING MEETING", 34, Theme.FONT_HEAVY, Theme.INK, UDim2.fromOffset(30, 24), UDim2.fromOffset(700, 44))
		world.meeting.day = text(bg, "Yesterday's close", 22, Theme.FONT_MEDIUM, Theme.DIM, UDim2.fromOffset(30, 70), UDim2.fromOffset(700, 30))
		world.meeting.idx = text(bg, "", 64, Theme.FONT_HEAVY, Theme.INK, UDim2.fromOffset(30, 110), UDim2.fromOffset(500, 80))
		text(bg, "S&N 500", 22, Theme.FONT_BOLD, Theme.DIM, UDim2.fromOffset(30, 190), UDim2.fromOffset(300, 30))
		text(bg, "BEST", 20, Theme.FONT_BOLD, Theme.DIM, UDim2.fromOffset(30, 240), UDim2.fromOffset(200, 26))
		text(bg, "WORST", 20, Theme.FONT_BOLD, Theme.DIM, UDim2.fromOffset(360, 240), UDim2.fromOffset(200, 26))
		world.meeting.best = text(bg, "", 34, Theme.FONT_BOLD, Theme.INK, UDim2.fromOffset(30, 268), UDim2.fromOffset(320, 40))
		world.meeting.worst = text(bg, "", 34, Theme.FONT_BOLD, Theme.INK, UDim2.fromOffset(360, 268), UDim2.fromOffset(320, 40))

		part(rooms, "MeetingTable", Vector3.new(6, 0.4, 20), CFrame.new(-64, 2.9, 0), Theme.DESK_TOP)
		part(rooms, "MeetingTableBase", Vector3.new(2, 2.7, 16), CFrame.new(-64, 1.35, 0), Theme.DESK)
		for i, zz in { -6, 0, 6 } do
			local cf = CFrame.lookAt(Vector3.new(-59.5, 0, zz), Vector3.new(-64, 0, zz))
			Bots.chair(rooms, cf)
			if i ~= 2 then
				Bots.make(people, cf * CFrame.new(0, 0, 0.4), { seated = true, suit = Theme.SUITS[i], tie = Theme.TIES[i] })
			end
		end
		Bots.make(people, CFrame.lookAt(Vector3.new(-73, 0, -11), Vector3.new(-64, 0, -4)), {
			name = "el_inversor",
			role = "Risk manager",
			suit = Theme.SUITS[3],
		})
		local a = anchor(rooms, "MeetingPrompt", Vector3.new(-70, 4, 0))
		prompt(a, "Morning meeting", "Yesterday", "meeting")
		plant(rooms, Vector3.new(-76, 0, -14))
		sign(rooms, CFrame.new(-58, 17, 0) * CFrame.Angles(0, math.pi / 2, 0), "MORNING MEETING", "Close note · daily P&L")
		zone(zones, "meeting", -80, -52, -18, 18)
		spawnPoint(spawns, "meeting", Vector3.new(-55, 3, 0), Vector3.new(-80, 3, 0))
	end

	-- ── data wall (right wall) ──────────────────────────────────────────────
	do
		local wall = part(rooms, "DataWall", Vector3.new(0.4, 14, 34), CFrame.new(HALF_X - 0.4, 10, 0), Theme.MONITOR)
		local bg = surface(wall, Enum.NormalId.Left, 26)
		text(bg, "DATA WALL", 34, Theme.FONT_HEAVY, Theme.INK, UDim2.fromOffset(30, 20), UDim2.fromOffset(500, 44))
		text(bg, "Every name we trade", 22, Theme.FONT_MEDIUM, Theme.DIM, UDim2.fromOffset(30, 62), UDim2.fromOffset(500, 30))
		for i, sym in SYMS do
			local col = (i - 1) % 4
			local row = (i - 1) // 4
			local tile = Instance.new("Frame")
			tile.Position = UDim2.fromOffset(30 + col * 212, 108 + row * 82)
			tile.Size = UDim2.fromOffset(200, 72)
			tile.BackgroundColor3 = Theme.PANEL
			tile.BorderSizePixel = 0
			tile.Parent = bg
			local st = Instance.new("UIStroke")
			st.Color = Theme.LINE
			st.Parent = tile
			text(tile, sym, 22, Theme.FONT_BOLD, Theme.INK, UDim2.fromOffset(12, 6), UDim2.fromOffset(120, 28))
			world.data[sym] = {
				price = text(tile, "", 18, Theme.FONT_MONO, Theme.DIM, UDim2.fromOffset(12, 38), UDim2.fromOffset(100, 26)),
				chg = text(tile, "", 24, Theme.FONT_BOLD, Theme.INK, UDim2.fromOffset(96, 36), UDim2.fromOffset(94, 30), Enum.TextXAlignment.Right),
			}
		end
		sign(rooms, CFrame.new(58, 17, 0) * CFrame.Angles(0, math.pi / 2, 0), "DATA WALL", "Markets · every name")
		zone(zones, "data", 52, 80, -18, 18)
		spawnPoint(spawns, "data", Vector3.new(58, 3, 0), Vector3.new(80, 3, 0))
	end

	-- ── banks (front right) ─────────────────────────────────────────────────
	do
		glassWall(rooms, Vector3.new(52, 0, 26), Vector3.new(78, 0, 26))
		glassWall(rooms, Vector3.new(52, 0, 34), Vector3.new(52, 0, 50))
		part(rooms, "SalesDesk", Vector3.new(12, 0.4, 3.6), CFrame.new(66, 2.9, 40), Theme.DESK_TOP)
		part(rooms, "SalesDeskBase", Vector3.new(11.6, 2.7, 3.2), CFrame.new(66, 1.35, 40), Theme.DESK)
		local phone = part(rooms, "Phone", Vector3.new(1.6, 0.6, 1.2), CFrame.new(64, 3.4, 39.5), Color3.fromRGB(20, 20, 22))
		phone.CanCollide = false
		part(rooms, "Handset", Vector3.new(1.6, 0.35, 0.4), CFrame.new(64, 3.85, 39.2), Color3.fromRGB(30, 30, 33)).CanCollide = false
		local scr = part(rooms, "BankScreen", Vector3.new(16, 8.4, 0.3), CFrame.new(66, 9, HALF_Z - 0.4), Theme.MONITOR)
		local bg = surface(scr, Enum.NormalId.Front, 30)
		text(bg, "WHAT BANKS SELL", 22, Theme.FONT_BOLD, Theme.DIM, UDim2.fromOffset(24, 16), UDim2.fromOffset(400, 30))
		for i, id in Config.PRODUCT_ORDER do
			text(bg, Config.PRODUCTS[id].name, 26, Theme.FONT_BOLD, Theme.INK, UDim2.fromOffset(24, 16 + i * 34), UDim2.fromOffset(420, 34))
		end
		text(bg, #Config.BANKS .. " banks · call to compare", 18, Theme.FONT_MEDIUM, Theme.DIM, UDim2.fromOffset(24, 24 + (#Config.PRODUCT_ORDER + 1) * 34), UDim2.fromOffset(420, 26))
		Bots.chair(rooms, CFrame.new(66, 0, 43))
		roomLight(rooms, 66, 38, 24)
		local a = anchor(rooms, "BankPrompt", Vector3.new(64, 4, 37))
		prompt(a, "Call a bank", "Phone", "bank")
		sign(rooms, CFrame.new(65, 17, 26), "BANKS", "Call a bank")
		zone(zones, "banks", 52, 80, 26, 52)
		spawnPoint(spawns, "banks", Vector3.new(66, 3, 31), Vector3.new(66, 3, 40))
	end

	-- ── investors lounge (front left) ───────────────────────────────────────
	do
		glassWall(rooms, Vector3.new(-78, 0, 26), Vector3.new(-52, 0, 26))
		glassWall(rooms, Vector3.new(-52, 0, 34), Vector3.new(-52, 0, 50))
		-- four investors in armchairs, one per LP the fund can raise from, spaced so
		-- their name tags don't overlap
		for i, x in { -76, -70, -64, -58 } do
			part(rooms, "Armchair", Vector3.new(4, 1.6, 3), CFrame.new(x, 0.8, 44), Color3.fromRGB(30, 30, 33))
			part(rooms, "ArmchairBack", Vector3.new(4, 2.6, 0.8), CFrame.new(x, 2.1, 45.6), Color3.fromRGB(30, 30, 33))
			local lp = Config.LPS[i]
			Bots.make(people, CFrame.new(x, -0.1, 43.3), {
				seated = true,
				suit = Theme.SUITS[(i % #Theme.SUITS) + 1],
				tie = Theme.TIES[(i % #Theme.TIES) + 1],
				name = lp.name,
				role = Format.money(lp.ticket),
			})
		end
		part(rooms, "CoffeeTable", Vector3.new(20, 0.3, 3), CFrame.new(-67, 1.6, 39), Theme.DESK_TOP)
		part(rooms, "CoffeeTableBase", Vector3.new(18, 1.4, 2), CFrame.new(-67, 0.7, 39), Theme.DESK)
		-- your track record on the back wall; each player's own HUD draws on it
		local track = part(rooms, "TrackScreen", Vector3.new(18, 7.5, 0.3), CFrame.new(-66, 13.5, HALF_Z - 0.4), Theme.MONITOR)
		track.CanCollide = false
		roomLight(rooms, -66, 38, 24)
		local a = anchor(rooms, "LpPrompt", Vector3.new(-67, 4, 36))
		prompt(a, "Pitch your fund", "Investors", "investors")
		plant(rooms, Vector3.new(-77, 0, 29))
		sign(rooms, CFrame.new(-65, 17, 26), "INVESTORS", "Raise capital")
		zone(zones, "investors", -80, -52, 26, 52)
		spawnPoint(spawns, "investors", Vector3.new(-66, 3, 31), Vector3.new(-66, 3, 44))
	end

	-- ── hiring (front, right of the entrance) ────────────────────────────────
	do
		glassWall(rooms, Vector3.new(22, 0, 36), Vector3.new(40, 0, 36))
		glassWall(rooms, Vector3.new(22, 0, 36), Vector3.new(22, 0, 44))
		part(rooms, "InterviewTable", Vector3.new(8, 0.4, 3.4), CFrame.new(34, 2.9, 44.5), Theme.DESK_TOP)
		part(rooms, "InterviewTableBase", Vector3.new(2, 2.7, 2), CFrame.new(34, 1.35, 44.5), Theme.DESK)
		-- the candidate faces you across the table
		Bots.chair(rooms, CFrame.new(34, 0, 47.4))
		Bots.make(people, CFrame.new(34, 0, 47.8), { seated = true, suit = Theme.SUITS[4], tie = Theme.TIES[3], name = "Candidate", role = "Today's interviews" })
		Bots.chair(rooms, CFrame.new(31, 0, 41.6) * CFrame.Angles(0, math.pi, 0))
		local cv = part(rooms, "CvScreen", Vector3.new(10, 6.4, 0.3), CFrame.new(34, 11.5, HALF_Z - 0.4), Theme.MONITOR)
		local bg = surface(cv, Enum.NormalId.Front, 30)
		text(bg, "OPEN SEATS", 20, Theme.FONT_BOLD, Theme.DIM, UDim2.fromOffset(20, 12), UDim2.fromOffset(260, 26))
		for i, id in Config.ROLE_ORDER do
			text(bg, Config.ROLES[id].name, 24, Theme.FONT_BOLD, Theme.INK, UDim2.fromOffset(20, 14 + i * 30), UDim2.fromOffset(200, 30))
			text(bg, "x" .. Config.ROLES[id].max, 22, Theme.FONT_MONO, Theme.DIM, UDim2.fromOffset(220, 14 + i * 30), UDim2.fromOffset(60, 30), Enum.TextXAlignment.Right)
		end
		local a = anchor(rooms, "HiringPrompt", Vector3.new(34, 4, 41.5))
		prompt(a, "Interview", "Candidates", "hiring")
		plant(rooms, Vector3.new(44, 0, 38.5))
		sign(rooms, CFrame.new(31, 17, 36), "HIRING", "Build your team")
		zone(zones, "hiring", 22, 46, 36, 52)
		spawnPoint(spawns, "hiring", Vector3.new(34, 3, 39), Vector3.new(34, 3, 47))
	end

	-- ── rankings totem by the entrance ──────────────────────────────────────
	do
		local totem = part(rooms, "Totem", Vector3.new(12, 14, 0.6), CFrame.new(0, 7, 46), Theme.MONITOR)
		for _, face in { Enum.NormalId.Front } do
			local bg = surface(totem, face, 34)
			text(bg, "FUND RANKINGS", 30, Theme.FONT_HEAVY, Theme.INK, UDim2.fromOffset(20, 16), UDim2.new(1, -40, 0, 40))
			text(bg, "Since launch", 18, Theme.FONT_MEDIUM, Theme.DIM, UDim2.fromOffset(20, 54), UDim2.new(1, -40, 0, 24))
			for i = 1, 10 do
				local y = 92 + (i - 1) * 36
				text(bg, tostring(i), 20, Theme.FONT_MONO, Theme.DIM, UDim2.fromOffset(20, y), UDim2.fromOffset(30, 32))
				world.rankRows[i] = {
					name = text(bg, "", 22, Theme.FONT_BOLD, Theme.INK, UDim2.fromOffset(54, y), UDim2.new(1, -190, 0, 32)),
					ret = text(bg, "", 22, Theme.FONT_BOLD, Theme.INK, UDim2.new(1, -130, 0, y), UDim2.fromOffset(110, 32), Enum.TextXAlignment.Right),
				}
			end
		end
		zone(zones, "rankings", -14, 14, 36, 52)
		spawnPoint(spawns, "rankings", Vector3.new(0, 3, 38), Vector3.new(0, 3, 46))
	end

	zone(zones, "desks", -46, 46, -40, 30)
	spawnPoint(spawns, "desks", Vector3.new(3, 3, 20), Vector3.new(3, 3, 10))

	local spawn = Instance.new("SpawnLocation")
	spawn.Name = "Entrance"
	spawn.Size = Vector3.new(6, 0.2, 6)
	spawn.CFrame = CFrame.new(0, 0.1, 34) * CFrame.Angles(0, 0, 0)
	spawn.Anchored = true
	spawn.CanCollide = false
	spawn.Transparency = 1
	spawn.Neutral = true
	spawn.Duration = 0
	local decal = spawn:FindFirstChildOfClass("Decal")
	if decal then
		decal:Destroy()
	end
	spawn.Parent = root

	return world
end

-- ── keeping the screens live ───────────────────────────────────────────────

export type Frame_ = {
	prices: { [string]: number },
	prev: { [string]: number },
	series: (string) -> { number },
	k: number,
	clockMinutes: number, -- minutes after midnight in New York
	yesterday: { idx: number, best: string?, bestChg: number, worst: string?, worstChg: number, day: number }?,
	ranks: { { name: string, ret: number } },
}

local function hhmm(minutes: number): string
	minutes = minutes % (24 * 60)
	return string.format("%02d:%02d", minutes // 60, minutes % 60)
end

function Floor.update(world: World, f: Frame_)
	world.tick += 1
	local chg = {}
	for sym, p in f.prices do
		chg[sym] = p / f.prev[sym] - 1
	end

	for i, m in world.monitors do
		if m.kind == "quote" then
			local s = m.syms[1]
			m.labels.price.Text = Format.price(f.prices[s])
			chgText(m.labels.chg, chg[s])
		elseif m.kind == "chart" then
			-- charts redraw every other tick, staggered, to spread the work
			if (world.tick + i) % 2 == 0 then
				local s = m.syms[1]
				chgText(m.labels.chg, chg[s])
				drawBars(m.bars :: { Frame }, f.series(s), Config.TICKS + 1)
			end
		elseif m.rows then
			for r, row in m.rows do
				chgText(row.chg, chg[m.syms[r]])
			end
		end
	end

	local idx = Config.INDEX
	world.big.idxPrice.Text = Format.price(f.prices[idx])
	chgText(world.big.idxChg, chg[idx])
	drawBars(world.big.bars, f.series(idx), Config.TICKS + 1)
	for sym, row in world.big.rows do
		row.price.Text = Format.price(f.prices[sym])
		chgText(row.chg, chg[sym])
	end

	local parts = {}
	for _, sym in SYMS do
		local c = chg[sym]
		local col = rgbHex(Theme.dirColor(Format.dir(c)))
		table.insert(parts, string.format('%s %s <font color="%s">%s</font>', sym, Format.price(f.prices[sym]), col, Format.pct(c)))
	end
	world.tape.Text = table.concat(parts, "    ·    ")

	local offsets = { 0, 5 * 60, 6 * 60, 13 * 60, 14 * 60 }
	for i, label in world.clocks do
		label.Text = hhmm(f.clockMinutes + offsets[i])
	end

	for sym, t in world.data do
		t.price.Text = Format.price(f.prices[sym])
		chgText(t.chg, chg[sym])
	end
	for sym, t in world.research do
		t.price.Text = Format.price(f.prices[sym])
		chgText(t.chg, chg[sym])
	end

	local y = f.yesterday
	if y then
		chgText(world.meeting.idx, y.idx)
		if y.best then
			world.meeting.best.Text = y.best .. "  " .. Format.pct(y.bestChg)
			world.meeting.best.TextColor3 = Theme.dirColor(Format.dir(y.bestChg))
		end
		if y.worst then
			world.meeting.worst.Text = y.worst .. "  " .. Format.pct(y.worstChg)
			world.meeting.worst.TextColor3 = Theme.dirColor(Format.dir(y.worstChg))
		end
		world.meeting.day.Text = "Yesterday's close · Day " .. y.day
	end

	for i, row in world.rankRows do
		local r = f.ranks[i]
		if r then
			row.name.Text = r.name
			row.ret.Text = Format.pct(r.ret)
			row.ret.TextColor3 = Theme.dirColor(Format.dir(r.ret))
		else
			row.name.Text = ""
			row.ret.Text = ""
		end
	end
end

return Floor
