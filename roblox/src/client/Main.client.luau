--!nonstrict
-- Andra Floor: the player's HUD. Titles, figures, bars and buttons; words only
-- where a choice needs them. All game text is English.

local Players = game:GetService("Players")
local ProximityPromptService = game:GetService("ProximityPromptService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local TweenService = game:GetService("TweenService")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))
local Theme = require(Shared:WaitForChild("Theme"))
local Format = require(Shared:WaitForChild("Format"))
local Ui = require(script.Parent:WaitForChild("Ui"))

local player = Players.LocalPlayer
local remotes = ReplicatedStorage:WaitForChild("Remotes")
local Action = remotes:WaitForChild("Action") :: RemoteFunction
local StateEvent = remotes:WaitForChild("State") :: RemoteEvent
local ToastEvent = remotes:WaitForChild("Toast") :: RemoteEvent

local state: any = nil
local openPanel: string? = nil
local room = "floor"

-- order ticket selections survive re-renders
local ticket = { sym = "NVDA", side = "buy", pct = 2 }
local pitchSize = 3

-- ── the screen ─────────────────────────────────────────────────────────────

local gui = Ui.new("ScreenGui", {
	Name = "AndraHud",
	IgnoreGuiInset = true,
	ResetOnSpawn = false,
	ZIndexBehavior = Enum.ZIndexBehavior.Sibling,
	Parent = player:WaitForChild("PlayerGui"),
})
local scale = Ui.new("UIScale", { Parent = gui })
local function rescale()
	local cam = workspace.CurrentCamera
	if cam then
		scale.Scale = math.clamp(cam.ViewportSize.Y / 860, 0.6, 1.15)
	end
end
rescale()
if workspace.CurrentCamera then
	workspace.CurrentCamera:GetPropertyChangedSignal("ViewportSize"):Connect(rescale)
end

-- top-left: brand, fund, room title, over a soft gradient
local corner = Ui.new("Frame", { BackgroundColor3 = Theme.GROUND, BorderSizePixel = 0, Size = UDim2.fromOffset(560, 150), Parent = gui })
Ui.new("UIGradient", {
	Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0.25), NumberSequenceKeypoint.new(1, 1) }),
	Rotation = 20,
	Parent = corner,
})
local brand = Ui.new("Frame", { BackgroundTransparency = 1, Position = UDim2.fromOffset(28, 22), Size = UDim2.fromOffset(500, 90), Parent = gui })
Ui.list(brand, 2)
local brandRow = Ui.new("Frame", { BackgroundTransparency = 1, Size = UDim2.new(1, 0, 0, 22), LayoutOrder = 1, Parent = brand })
Ui.list(brandRow, 10, true)
if Theme.LOGO ~= "" then
	Ui.new("ImageLabel", { BackgroundTransparency = 1, Image = Theme.LOGO, Size = UDim2.fromOffset(22, 22), ScaleType = Enum.ScaleType.Fit, Parent = brandRow })
end
Ui.text(brandRow, "ANDRA", 16, Theme.FONT_HEAVY, Theme.INK, { AutomaticSize = Enum.AutomaticSize.X, Size = UDim2.fromOffset(0, 22) })
local fundLabel = Ui.text(brandRow, "", 14, Theme.FONT_MEDIUM, Theme.DIM, { AutomaticSize = Enum.AutomaticSize.X, Size = UDim2.fromOffset(0, 22) })
local title = Ui.text(brand, "Your floor", 30, Theme.FONT_HEAVY, Theme.INK, { LayoutOrder = 2, Size = UDim2.new(1, 0, 0, 38) })

-- top-right: AUM, today, since launch, day and clock
local strip = Ui.new("Frame", {
	BackgroundColor3 = Theme.GROUND,
	BackgroundTransparency = 0.1,
	BorderSizePixel = 0,
	AnchorPoint = Vector2.new(1, 0),
	Position = UDim2.new(1, -24, 0, 22),
	Size = UDim2.fromOffset(0, 46),
	AutomaticSize = Enum.AutomaticSize.X,
	Parent = gui,
})
Ui.stroke(strip)
Ui.pad(strip, 14, 6)
Ui.list(strip, 22, true)
local function stat(label: string, order: number): TextLabel
	local f = Ui.new("Frame", { BackgroundTransparency = 1, Size = UDim2.fromOffset(0, 34), AutomaticSize = Enum.AutomaticSize.X, LayoutOrder = order, Parent = strip })
	Ui.text(f, label, 10, Theme.FONT_BOLD, Theme.DIM, { Size = UDim2.fromOffset(0, 12), AutomaticSize = Enum.AutomaticSize.X })
	return Ui.text(f, "", 17, Theme.FONT_BOLD, Theme.INK, { Position = UDim2.fromOffset(0, 13), Size = UDim2.fromOffset(0, 20), AutomaticSize = Enum.AutomaticSize.X })
end
local aumV = stat("AUM", 1)
local todayV = stat("TODAY", 2)
local totalV = stat("SINCE LAUNCH", 3)
local dayV = stat("DAY", 4)

-- left: the rooms
local nav = Ui.new("Frame", {
	BackgroundTransparency = 1,
	AnchorPoint = Vector2.new(0, 1),
	Position = UDim2.new(0, 24, 1, -28),
	Size = UDim2.fromOffset(170, 0),
	AutomaticSize = Enum.AutomaticSize.Y,
	Parent = gui,
})
Ui.list(nav, 4)
local navButtons: { [string]: TextButton } = {}
for i, r in Config.ROOMS do
	local b = Ui.new("TextButton", {
		Text = "   " .. r.name,
		TextSize = 13,
		Font = Theme.FONT_MEDIUM,
		TextColor3 = Theme.DIM,
		TextXAlignment = Enum.TextXAlignment.Left,
		BackgroundColor3 = Theme.GROUND,
		BackgroundTransparency = 0.35,
		BorderSizePixel = 0,
		AutoButtonColor = true,
		Size = UDim2.new(1, 0, 0, 26),
		LayoutOrder = i,
		Parent = nav,
	})
	Ui.new("UICorner", { CornerRadius = UDim.new(0, 4), Parent = b })
	b.Activated:Connect(function()
		Action:InvokeServer("goto", { room = r.id })
	end)
	navButtons[r.id] = b
end

-- right: the open panel
local panel = Ui.new("Frame", {
	BackgroundColor3 = Theme.GROUND,
	BackgroundTransparency = 0.02,
	BorderSizePixel = 0,
	AnchorPoint = Vector2.new(1, 0),
	Position = UDim2.new(1, -24, 0, 84),
	Size = UDim2.fromOffset(340, 0),
	Visible = false,
	Parent = gui,
})
Ui.stroke(panel)
local panelHead = Ui.new("Frame", { BackgroundTransparency = 1, Size = UDim2.new(1, 0, 0, 40), Parent = panel })
local panelTitle = Ui.text(panelHead, "", 11, Theme.FONT_BOLD, Theme.DIM, { Position = UDim2.fromOffset(16, 14), Size = UDim2.new(1, -60, 0, 16) })
Ui.button(panelHead, "×", "ghost", function()
	openPanel = nil
	panel.Visible = false
end, { Size = UDim2.fromOffset(26, 26), Position = UDim2.new(1, -38, 0, 8), TextSize = 18 })
local body = Ui.new("ScrollingFrame", {
	BackgroundTransparency = 1,
	BorderSizePixel = 0,
	Position = UDim2.fromOffset(0, 40),
	Size = UDim2.new(1, 0, 1, -40),
	CanvasSize = UDim2.new(),
	AutomaticCanvasSize = Enum.AutomaticSize.Y,
	ScrollBarThickness = 3,
	ScrollBarImageColor3 = Theme.FAINT,
	Parent = panel,
})
Ui.pad(body, 16, 6)
Ui.list(body, 8)

-- bottom: a short message after an action
local toast = Ui.text(gui, "", 15, Theme.FONT_BOLD, Theme.INK, {
	AnchorPoint = Vector2.new(0.5, 1),
	Position = UDim2.new(0.5, 0, 1, -90),
	Size = UDim2.fromOffset(0, 34),
	AutomaticSize = Enum.AutomaticSize.X,
	BackgroundTransparency = 0.1,
	BackgroundColor3 = Theme.GROUND,
	TextXAlignment = Enum.TextXAlignment.Center,
	Visible = false,
})
Ui.pad(toast, 16, 0)
Ui.stroke(toast)
local toastSeq = 0
local function say(msg: string)
	if msg == "" then
		return
	end
	toastSeq += 1
	local mine = toastSeq
	toast.Text = msg
	toast.Visible = true
	task.delay(2.6, function()
		if toastSeq == mine then
			toast.Visible = false
		end
	end)
end

local function act(kind: string, args: any)
	local ok, res = pcall(function()
		return Action:InvokeServer(kind, args)
	end)
	if ok and type(res) == "table" then
		say(res.msg or "")
	end
end

-- ── panels ─────────────────────────────────────────────────────────────────

local panels: { [string]: { title: string, render: (any) -> () } } = {}

local function sideColor(side: string): ("buy" | "sell")
	return if side == "buy" or side == "long" then "buy" else "sell"
end

panels.orders = {
	title = "Order · wallst_kid",
	render = function(s)
		local o = 0
		local function nextOrder(): number
			o += 1
			return o
		end
		-- names
		local grid = Ui.new("Frame", { BackgroundTransparency = 1, Size = UDim2.new(1, 0, 0, 0), AutomaticSize = Enum.AutomaticSize.Y, LayoutOrder = nextOrder(), Parent = body })
		Ui.new("UIGridLayout", { CellSize = UDim2.new(0.5, -4, 0, 26), CellPadding = UDim2.fromOffset(8, 4), SortOrder = Enum.SortOrder.LayoutOrder, Parent = grid })
		for i, m in s.market do
			if m.sym ~= Config.INDEX then
				local on = m.sym == ticket.sym
				local b = Ui.new("TextButton", {
					Text = "",
					BackgroundColor3 = if on then Theme.PANEL else Theme.GROUND,
					BorderSizePixel = 0,
					AutoButtonColor = true,
					LayoutOrder = i,
					Parent = grid,
				})
				Ui.new("UICorner", { CornerRadius = UDim.new(0, 4), Parent = b })
				Ui.stroke(b, if on then Theme.INK else Theme.LINE, if on then 1.5 else 1)
				Ui.text(b, m.sym, 13, Theme.FONT_BOLD, Theme.INK, { Position = UDim2.fromOffset(8, 0), Size = UDim2.new(0.5, -8, 1, 0) })
				local c = Ui.text(b, "", 13, Theme.FONT_BOLD, Theme.INK, { Position = UDim2.fromScale(0.5, 0), Size = UDim2.new(0.5, -8, 1, 0), TextXAlignment = Enum.TextXAlignment.Right })
				Ui.move(c, m.c)
				b.Activated:Connect(function()
					ticket.sym = m.sym
					panels.orders.render(state)
				end)
			end
		end
		-- side and size
		Ui.buttons(body, nextOrder(), {
			{ text = "Buy", style = if ticket.side == "buy" then "chipOn" else "chip", onClick = function()
				ticket.side = "buy"
				panels.orders.render(state)
			end },
			{ text = "Short", style = if ticket.side == "short" then "chipOn" else "chip", onClick = function()
				ticket.side = "short"
				panels.orders.render(state)
			end },
		}, 26)
		local sizes = {}
		for _, p in s.sizes do
			table.insert(sizes, { text = p .. "%", style = if ticket.pct == p then "chipOn" else "chip", onClick = function()
				ticket.pct = p
				panels.orders.render(state)
			end })
		end
		Ui.buttons(body, nextOrder(), sizes :: any, 26)
		Ui.button(body, (if ticket.side == "buy" then "Buy " else "Short ") .. ticket.pct .. "% " .. ticket.sym, sideColor(ticket.side), function()
			act("order", { sym = ticket.sym, side = ticket.side, pct = ticket.pct })
		end, { LayoutOrder = nextOrder() })

		-- the book
		Ui.label(body, "Book", nextOrder())
		if #s.fund.pos == 0 then
			Ui.text(body, "Flat", 14, Theme.FONT, Theme.DIM, { LayoutOrder = nextOrder() })
		end
		for _, p in s.fund.pos do
			local f = Ui.new("Frame", { BackgroundTransparency = 1, Size = UDim2.new(1, 0, 0, 26), LayoutOrder = nextOrder(), Parent = body })
			Ui.text(f, p.sym, 14, Theme.FONT_BOLD, Theme.INK, { Size = UDim2.new(0.25, 0, 1, 0) })
			Ui.text(f, (if p.qty > 0 then "Long " else "Short ") .. Format.share(math.abs(p.w), 1), 13, Theme.FONT, Theme.DIM, { Position = UDim2.fromScale(0.25, 0), Size = UDim2.new(0.33, 0, 1, 0) })
			local pl = Ui.text(f, "", 14, Theme.FONT_BOLD, Theme.INK, { Position = UDim2.fromScale(0.58, 0), Size = UDim2.new(0.22, 0, 1, 0), TextXAlignment = Enum.TextXAlignment.Right })
			Ui.move(pl, p.pnlPct)
			Ui.button(f, "Close", "chip", function()
				act("close", { sym = p.sym })
			end, { Size = UDim2.new(0.18, 0, 0, 22), Position = UDim2.new(0.82, 0, 0, 2) })
		end
		Ui.row(body, "Gross · Net", Format.share(s.fund.gross) .. " · " .. Format.share(s.fund.net), nextOrder())
	end,
}

panels.pitch = {
	title = "Ideas",
	render = function(s)
		local sizes = {}
		for _, q in s.sizes do
			table.insert(sizes, { text = q .. "%", style = if pitchSize == q then "chipOn" else "chip", onClick = function()
				pitchSize = q
				panels.pitch.render(state)
			end })
		end
		Ui.buttons(body, 1, sizes :: any, 26)
		if #s.ideas == 0 then
			Ui.text(body, "No analysts. Hire one.", 15, Theme.FONT_MEDIUM, Theme.DIM, { LayoutOrder = 2 })
		end
		for i, p in s.ideas do
			local o = i * 10
			Ui.label(body, p.analyst, o)
			if p.done then
				Ui.text(body, "Next idea tomorrow", 14, Theme.FONT_MEDIUM, Theme.DIM, { LayoutOrder = o + 1 })
			else
				local head = Ui.new("Frame", { BackgroundTransparency = 1, Size = UDim2.new(1, 0, 0, 34), LayoutOrder = o + 1, Parent = body })
				Ui.text(head, p.sym, 26, Theme.FONT_HEAVY, Theme.INK, { Size = UDim2.new(0.4, 0, 1, 0) })
				Ui.text(head, if p.side == "long" then "Long" else "Short", 15, Theme.FONT_BOLD, Theme.INK, { Position = UDim2.fromScale(0.4, 0), Size = UDim2.new(0.3, 0, 1, 0) })
				local chg = Ui.text(head, "", 15, Theme.FONT_BOLD, Theme.INK, { Position = UDim2.fromScale(0.7, 0), Size = UDim2.new(0.3, 0, 1, 0), TextXAlignment = Enum.TextXAlignment.Right })
				for _, m in s.market do
					if m.sym == p.sym then
						Ui.move(chg, m.c)
					end
				end
				Ui.bar(body, "Conviction", p.conviction .. "/5", p.conviction / 5, o + 2)
				local verb = if p.side == "long" then "Buy " else "Short "
				Ui.buttons(body, o + 3, {
					{ text = verb .. pitchSize .. "%", style = sideColor(p.side), onClick = function()
						act("pitch", { analyst = p.analyst, accept = true, pct = pitchSize })
					end },
					{ text = "Pass", style = "ghost", onClick = function()
						act("pitch", { analyst = p.analyst, accept = false })
					end },
				}, 32)
			end
		end
	end,
}

panels.book = {
	title = "Your book",
	render = function(s)
		local f = s.fund
		local head = Ui.new("Frame", { BackgroundTransparency = 1, Size = UDim2.new(1, 0, 0, 40), LayoutOrder = 1, Parent = body })
		Ui.text(head, Format.money(f.nav), 30, Theme.FONT_HEAVY, Theme.INK, { Size = UDim2.new(0.6, 0, 1, 0) })
		local t = Ui.text(head, "", 16, Theme.FONT_BOLD, Theme.INK, { Position = UDim2.fromScale(0.6, 0), Size = UDim2.new(0.4, 0, 1, 0), TextXAlignment = Enum.TextXAlignment.Right })
		Ui.move(t, f.today)
		local nextAum = f.nextAum or f.nav
		Ui.bar(body, f.tier, Format.money(f.nav) .. " / " .. Format.money(nextAum), f.nav / nextAum, 2)
		local _, _, r = Ui.row(body, "Since launch", "", 3)
		Ui.move(r, f.total)
		Ui.row(body, "Worst drawdown", Format.share(f.maxDD, 1), 4)
		Ui.row(body, "Gross · Net", Format.share(f.gross) .. " · " .. Format.share(f.net), 5)
		Ui.row(body, "Gross limit", Format.share(f.grossLimit), 5)
		Ui.row(body, "Cash", Format.money(f.cash), 6)
		Ui.row(body, "Payroll", Format.money(f.payroll) .. " a day", 6)
		Ui.label(body, "Positions", 7)
		for i, p in f.pos do
			local _, _, pr = Ui.row(body, p.sym .. (if p.qty > 0 then "  Long " else "  Short ") .. Format.share(math.abs(p.w), 1), "", 7 + i)
			Ui.move(pr, p.day)
		end
		for i, h in f.hedges do
			Ui.row(body, h.name .. " · " .. h.left .. "d", Format.money(h.value), 40 + i)
		end
	end,
}

local bankPick = 1
local offerPick: string? = nil

panels.bank = {
	title = "On the phone",
	render = function(s)
		local chips = {}
		for i, bk in s.banks do
			table.insert(chips, { text = bk.name, style = if i == bankPick then "chipOn" else "chip", onClick = function()
				bankPick = i
				offerPick = nil
				panels.bank.render(state)
			end })
		end
		Ui.buttons(body, 1, chips :: any, 26)
		local bk = s.banks[bankPick]
		Ui.bar(body, "Relationship", bk.rel .. "/5", bk.rel / 5, 2)
		for i, o in bk.offers do
			local ord = 10 + i * 10
			local open = offerPick == o.id
			local row = Ui.new("TextButton", {
				Text = "",
				BackgroundColor3 = if open then Theme.PANEL else Theme.GROUND,
				BorderSizePixel = 0,
				AutoButtonColor = true,
				Size = UDim2.new(1, 0, 0, 32),
				LayoutOrder = ord,
				Parent = body,
			})
			Ui.new("UICorner", { CornerRadius = UDim.new(0, 4), Parent = row })
			Ui.stroke(row, if open then Theme.INK else Theme.LINE)
			Ui.text(row, o.name, 14, Theme.FONT_BOLD, Theme.INK, { Position = UDim2.fromOffset(10, 0), Size = UDim2.new(0.65, -10, 1, 0) })
			Ui.text(row, o.price, 14, Theme.FONT_BOLD, Theme.INK, { Position = UDim2.fromScale(0.65, 0), Size = UDim2.new(0.35, -10, 1, 0), TextXAlignment = Enum.TextXAlignment.Right })
			row.Activated:Connect(function()
				offerPick = if open then nil else o.id
				panels.bank.render(state)
			end)
			if open then
				for j, r in o.rows do
					Ui.row(body, r[1], r[2], ord + j, nil, 20)
				end
				if o.fair then
					Ui.row(body, "Fair value", o.fair, ord + 6, nil, 20)
				end
				Ui.buttons(body, ord + 7, {
					{ text = "Accept", style = "primary", onClick = function()
						act("bank_accept", { bank = bankPick, product = o.id })
					end },
					{ text = if o.tried then "Done" else "Negotiate", style = "ghost", onClick = function()
						act("bank_negotiate", { bank = bankPick, product = o.id })
					end },
				}, 32)
			end
		end
	end,
}

panels.hiring = {
	title = "Hiring",
	render = function(s)
		Ui.label(body, "Candidates", 1)
		if #s.candidates == 0 then
			Ui.text(body, "No one left today", 14, Theme.FONT_MEDIUM, Theme.DIM, { LayoutOrder = 2 })
		end
		for i, c in s.candidates do
			local o = 10 + i * 10
			local head = Ui.new("Frame", { BackgroundTransparency = 1, Size = UDim2.new(1, 0, 0, 24), LayoutOrder = o, Parent = body })
			Ui.text(head, c.id, 16, Theme.FONT_BOLD, Theme.INK, { Size = UDim2.new(0.55, 0, 1, 0) })
			Ui.text(head, c.role, 13, Theme.FONT_MEDIUM, Theme.DIM, { Position = UDim2.fromScale(0.55, 0), Size = UDim2.new(0.45, 0, 1, 0), TextXAlignment = Enum.TextXAlignment.Right })
			if c.skill then
				Ui.bar(body, "Skill", c.skill .. "/5", c.skill / 5, o + 1)
			else
				Ui.bar(body, "Skill", c.lo .. "\u{2013}" .. c.hi .. "/5", (c.lo + c.hi) / 10, o + 1)
			end
			Ui.row(body, "Asks", Format.money(c.salary) .. " a day", o + 2, nil, 20)
			Ui.buttons(body, o + 3, {
				{ text = if c.skill then "Interviewed" else "Interview", style = "ghost", onClick = function()
					act("interview", { id = c.id })
				end },
				{ text = "Hire", style = "primary", onClick = function()
					act("hire", { id = c.id })
				end },
			}, 30)
		end
		Ui.label(body, "Your team", 100)
		for i, m in s.team do
			local f = Ui.new("Frame", { BackgroundTransparency = 1, Size = UDim2.new(1, 0, 0, 26), LayoutOrder = 100 + i, Parent = body })
			Ui.text(f, m.id, 14, Theme.FONT_BOLD, Theme.INK, { Size = UDim2.new(0.38, 0, 1, 0) })
			Ui.text(f, m.role .. " " .. m.skill .. "/5", 12, Theme.FONT, Theme.DIM, { Position = UDim2.fromScale(0.38, 0), Size = UDim2.new(0.4, 0, 1, 0) })
			Ui.button(f, "Let go", "chip", function()
				act("fire", { id = m.id })
			end, { Size = UDim2.new(0.22, 0, 0, 22), Position = UDim2.new(0.78, 0, 0, 2) })
		end
		Ui.row(body, "Payroll", Format.money(s.fund.payroll) .. " a day", 200)
	end,
}

panels.investors = {
	title = "Investors",
	render = function(s)
		local o = 0
		for _, lp in s.lps do
			o += 10
			local head = Ui.new("Frame", { BackgroundTransparency = 1, Size = UDim2.new(1, 0, 0, 28), LayoutOrder = o, Parent = body })
			Ui.text(head, lp.name, 16, Theme.FONT_BOLD, Theme.INK, { Size = UDim2.new(0.6, 0, 1, 0) })
			Ui.text(head, Format.money(lp.ticket), 16, Theme.FONT_HEAVY, Theme.INK, { Position = UDim2.fromScale(0.6, 0), Size = UDim2.new(0.4, 0, 1, 0), TextXAlignment = Enum.TextXAlignment.Right })
			local function mark(ok: boolean): string
				return if ok then "✓" else "✗"
			end
			Ui.row(body, lp.need.days .. " days", mark(lp.checks.days), o + 1, nil, 18)
			Ui.row(body, "Return " .. Format.pct(lp.need.ret, 0), mark(lp.checks.ret), o + 2, nil, 18)
			Ui.row(body, "Drawdown < " .. Format.share(lp.need.dd), mark(lp.checks.dd), o + 3, nil, 18)
			if lp.raised then
				Ui.button(body, "In", "ghost", function() end, { LayoutOrder = o + 4, Size = UDim2.new(1, 0, 0, 30) })
			else
				Ui.button(body, "Pitch", "primary", function()
					act("lp_pitch", { id = lp.id })
				end, { LayoutOrder = o + 4, Size = UDim2.new(1, 0, 0, 30) })
			end
		end
	end,
}

panels.meeting = {
	title = "Yesterday",
	render = function(s)
		local last = s.fund.last
		if not last then
			Ui.text(body, "Your first day. No close yet.", 15, Theme.FONT_MEDIUM, Theme.DIM, { LayoutOrder = 1 })
		else
			local head = Ui.new("Frame", { BackgroundTransparency = 1, Size = UDim2.new(1, 0, 0, 40), LayoutOrder = 1, Parent = body })
			Ui.text(head, Format.moneyMove(last.pnl), 28, Theme.FONT_HEAVY, Theme.dirColor(if last.pnl > 0 then 1 elseif last.pnl < 0 then -1 else 0), { Size = UDim2.new(0.6, 0, 1, 0) })
			local r = Ui.text(head, "", 16, Theme.FONT_BOLD, Theme.INK, { Position = UDim2.fromScale(0.6, 0), Size = UDim2.new(0.4, 0, 1, 0), TextXAlignment = Enum.TextXAlignment.Right })
			Ui.move(r, last.r)
			if last.best then
				Ui.row(body, "Best", last.best .. "  " .. Format.moneyMove(last.bestPnl), 2, Theme.UP)
			end
			if last.worst then
				Ui.row(body, "Worst", last.worst .. "  " .. Format.moneyMove(last.worstPnl), 3, Theme.DOWN)
			end
		end
		Ui.button(body, "Start the day", "primary", function()
			openPanel = nil
			panel.Visible = false
		end, { LayoutOrder = 10 })
	end,
}

local function render()
	if not openPanel or not state then
		return
	end
	local p = panels[openPanel]
	Ui.clear(body)
	panelTitle.Text = string.upper(p.title)
	p.render(state)
end

-- re-render through the module table so a panel's own buttons can refresh it
for _, p in panels do
	local inner = p.render
	p.render = function(s)
		Ui.clear(body)
		inner(s)
	end
end

local function open(id: string)
	if not panels[id] then
		return
	end
	openPanel = id
	panel.Visible = true
	local cam = workspace.CurrentCamera
	local h = if cam then cam.ViewportSize.Y / scale.Scale else 860
	panel.Size = UDim2.fromOffset(340, math.min(720, h - 84 - 40))
	render()
end

ProximityPromptService.PromptTriggered:Connect(function(prompt: ProximityPrompt)
	local id = prompt:GetAttribute("Panel")
	if type(id) == "string" then
		open(id)
	end
end)

-- ── the analyst's speech bubble and the PM's book screen ───────────────────

local bubble: TextLabel? = nil
local function setupBubble()
	local people = workspace:WaitForChild("AndraFloor"):WaitForChild("People")
	local analyst = people:WaitForChild("ana_quant", 30)
	local head = analyst and analyst:FindFirstChild("Head")
	if not head then
		return
	end
	local bb = Ui.new("BillboardGui", {
		Adornee = head,
		Size = UDim2.fromOffset(200, 40),
		StudsOffset = Vector3.new(0, 4.6, 0),
		MaxDistance = 50,
		LightInfluence = 0,
		Parent = gui,
	})
	bubble = Ui.text(bb, "", 16, Theme.FONT_BOLD, Theme.GROUND, {
		AnchorPoint = Vector2.new(0.5, 1),
		Position = UDim2.new(0.5, 0, 1, 0),
		Size = UDim2.fromOffset(0, 32),
		AutomaticSize = Enum.AutomaticSize.X,
		BackgroundTransparency = 0,
		BackgroundColor3 = Theme.INK,
		TextXAlignment = Enum.TextXAlignment.Center,
	})
	Ui.pad(bubble :: any, 12, 0)
	Ui.new("UICorner", { CornerRadius = UDim.new(0, 8), Parent = bubble })
end
task.spawn(setupBubble)

local bookTiles: Frame? = nil
local function setupBook()
	local rooms = workspace:WaitForChild("AndraFloor"):WaitForChild("Rooms")
	local screen = rooms:WaitForChild("BookScreen", 30)
	if not screen then
		return
	end
	local sg = Ui.new("SurfaceGui", {
		Adornee = screen,
		Face = Enum.NormalId.Back,
		SizingMode = Enum.SurfaceGuiSizingMode.PixelsPerStud,
		PixelsPerStud = 40,
		LightInfluence = 0,
		Brightness = 1.4,
		Parent = gui,
	})
	local bg = Ui.new("Frame", { BackgroundColor3 = Theme.GROUND, BorderSizePixel = 0, Size = UDim2.fromScale(1, 1), Parent = sg })
	Ui.text(bg, "YOUR BOOK", 22, Theme.FONT_BOLD, Theme.DIM, { Position = UDim2.fromOffset(24, 14), Size = UDim2.fromOffset(400, 28) })
	local tiles = Ui.new("Frame", { BackgroundTransparency = 1, Position = UDim2.fromOffset(24, 52), Size = UDim2.new(1, -48, 1, -70), Parent = bg })
	Ui.new("UIGridLayout", { CellSize = UDim2.fromOffset(124, 70), CellPadding = UDim2.fromOffset(10, 10), SortOrder = Enum.SortOrder.LayoutOrder, Parent = tiles })
	bookTiles = tiles
end
task.spawn(setupBook)

local function drawBook(s: any)
	local tiles = bookTiles
	if not tiles then
		return
	end
	for _, c in tiles:GetChildren() do
		if c:IsA("Frame") then
			c:Destroy()
		end
	end
	for i, p in s.fund.pos do
		if i > 12 then
			break
		end
		local t = Ui.new("Frame", { BackgroundColor3 = Theme.PANEL, BorderSizePixel = 0, LayoutOrder = i, Parent = tiles })
		Ui.stroke(t)
		Ui.text(t, p.sym, 20, Theme.FONT_BOLD, Theme.INK, { Position = UDim2.fromOffset(10, 4), Size = UDim2.new(1, -20, 0, 26) })
		Ui.text(t, (if p.qty > 0 then "Long " else "Short ") .. Format.share(math.abs(p.w), 1), 13, Theme.FONT, Theme.DIM, { Position = UDim2.fromOffset(10, 28), Size = UDim2.new(1, -20, 0, 16) })
		local c = Ui.text(t, "", 16, Theme.FONT_BOLD, Theme.INK, { Position = UDim2.fromOffset(10, 44), Size = UDim2.new(1, -20, 0, 20) })
		Ui.move(c, p.day)
	end
end

-- ── where am I ─────────────────────────────────────────────────────────────

local ROOM_NAMES: { [string]: string } = {}
for _, r in Config.ROOMS do
	ROOM_NAMES[r.id] = r.name
end

local function setRoom(id: string)
	if id == room then
		return
	end
	room = id
	title.Text = ROOM_NAMES[id] or "Your floor"
	for rid, b in navButtons do
		local on = rid == id
		b.TextColor3 = if on then Theme.GROUND else Theme.DIM
		b.BackgroundColor3 = if on then Theme.INK else Theme.GROUND
		b.BackgroundTransparency = if on then 0 else 0.35
	end
end

task.spawn(function()
	local zones = workspace:WaitForChild("Zones")
	while true do
		local char = player.Character
		local root = char and char:FindFirstChild("HumanoidRootPart") :: BasePart?
		if root then
			local found = "floor"
			for _, z in zones:GetChildren() do
				if z:IsA("BasePart") then
					local lp = z.CFrame:PointToObjectSpace(root.Position)
					local h = z.Size / 2
					if math.abs(lp.X) <= h.X and math.abs(lp.Y) <= h.Y and math.abs(lp.Z) <= h.Z then
						found = z.Name
						if found ~= "desks" then
							break -- rooms win over the open floor
						end
					end
				end
			end
			setRoom(found)
		end
		task.wait(0.4)
	end
end)

-- ── state from the server ──────────────────────────────────────────────────

local function hhmm(minutes: number): string
	return string.format("%02d:%02d", (minutes // 60) % 24, minutes % 60)
end

StateEvent.OnClientEvent:Connect(function(s: any)
	state = s
	fundLabel.Text = s.fund.name .. " · " .. s.fund.tier
	aumV.Text = Format.money(s.fund.nav)
	Ui.move(todayV, s.fund.today)
	Ui.move(totalV, s.fund.total)
	dayV.Text = s.d .. "  " .. hhmm(s.clock)
	if bubble then
		local p = s.ideas[1]
		bubble.Visible = p ~= nil and not p.done
		if p then
			bubble.Text = p.sym .. " " .. p.side .. ", " .. pitchSize .. "%?"
		end
	end
	drawBook(s)
	render()
end)

-- the close: one card, then back to work
local card = Ui.new("Frame", {
	BackgroundColor3 = Theme.GROUND,
	BorderSizePixel = 0,
	AnchorPoint = Vector2.new(0.5, 0.5),
	Position = UDim2.fromScale(0.5, 0.45),
	Size = UDim2.fromOffset(320, 0),
	AutomaticSize = Enum.AutomaticSize.Y,
	Visible = false,
	Parent = gui,
})
Ui.stroke(card, Theme.INK)
Ui.pad(card, 20, 18)
Ui.list(card, 8)

ToastEvent.OnClientEvent:Connect(function(msg: any)
	if type(msg) ~= "table" or msg.kind ~= "close" or not msg.last then
		return
	end
	local last = msg.last
	Ui.clear(card)
	Ui.label(card, "Close · Day " .. last.d, 1)
	local big = Ui.text(card, "", 40, Theme.FONT_HEAVY, Theme.INK, { LayoutOrder = 2, Size = UDim2.new(1, 0, 0, 46) })
	Ui.move(big, last.r)
	Ui.row(card, "P&L", Format.moneyMove(last.pnl), 3, Theme.dirColor(if last.pnl > 0 then 1 elseif last.pnl < 0 then -1 else 0))
	if last.best then
		Ui.row(card, "Best", last.best .. "  " .. Format.moneyMove(last.bestPnl), 4, Theme.UP)
	end
	if last.worst then
		Ui.row(card, "Worst", last.worst .. "  " .. Format.moneyMove(last.worstPnl), 5, Theme.DOWN)
	end
	if last.payroll and last.payroll > 0 then
		Ui.row(card, "Payroll", Format.money(last.payroll), 6)
	end
	if last.stopped and #last.stopped > 0 then
		Ui.row(card, "Risk cut", table.concat(last.stopped, ", "), 7)
	end
	if last.called and #last.called > 0 then
		Ui.row(card, "Note called", table.concat(last.called, ", "), 8)
	end
	Ui.button(card, "Next day", "primary", function()
		card.Visible = false
	end, { LayoutOrder = 9 })
	card.Visible = true
	card.BackgroundTransparency = 1
	TweenService:Create(card, TweenInfo.new(0.25, Enum.EasingStyle.Quart, Enum.EasingDirection.Out), { BackgroundTransparency = 0.04 }):Play()
end)
