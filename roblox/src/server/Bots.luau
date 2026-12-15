--!nonstrict
-- Andra Floor: blocky suited robots. Built from anchored parts; no Humanoid, so
-- the floor can hold dozens of them cheaply.

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Theme = require(ReplicatedStorage.Shared.Theme)

local Bots = {}

export type BotOptions = {
	seated: boolean?,
	suit: Color3?,
	tie: Color3?,
	headset: boolean?,
	name: string?,
	role: string?,
	pose: string?, -- "point" raises the right arm
}

local function block(model: Model, name: string, size: Vector3, cf: CFrame, color: Color3, material: Enum.Material?): Part
	local p = Instance.new("Part")
	p.Name = name
	p.Size = size
	p.CFrame = cf
	p.Color = color
	p.Material = material or Enum.Material.SmoothPlastic
	p.Anchored = true
	p.CanCollide = false
	p.CanQuery = false
	p.CastShadow = true
	p.TopSurface = Enum.SurfaceType.Smooth
	p.BottomSurface = Enum.SurfaceType.Smooth
	p.Parent = model
	return p
end

local function tag(head: BasePart, name: string, role: string?)
	local gui = Instance.new("BillboardGui")
	gui.Name = "NameTag"
	gui.Size = UDim2.fromOffset(160, 44)
	gui.StudsOffset = Vector3.new(0, 2.2, 0)
	gui.MaxDistance = 60
	gui.LightInfluence = 0
	gui.Parent = head

	local bg = Instance.new("Frame")
	bg.AnchorPoint = Vector2.new(0.5, 1)
	bg.Position = UDim2.new(0.5, 0, 1, 0)
	bg.Size = UDim2.fromOffset(0, 0)
	bg.AutomaticSize = Enum.AutomaticSize.XY
	bg.BackgroundColor3 = Theme.GROUND
	bg.BackgroundTransparency = 0.15
	bg.Parent = gui
	local stroke = Instance.new("UIStroke")
	stroke.Color = Theme.INK
	stroke.Thickness = 1
	stroke.Parent = bg
	local pad = Instance.new("UIPadding")
	pad.PaddingLeft = UDim.new(0, 8)
	pad.PaddingRight = UDim.new(0, 8)
	pad.PaddingTop = UDim.new(0, 3)
	pad.PaddingBottom = UDim.new(0, 3)
	pad.Parent = bg
	local list = Instance.new("UIListLayout")
	list.HorizontalAlignment = Enum.HorizontalAlignment.Center
	list.Parent = bg

	local n = Instance.new("TextLabel")
	n.BackgroundTransparency = 1
	n.AutomaticSize = Enum.AutomaticSize.XY
	n.Font = Theme.FONT_BOLD
	n.TextSize = 15
	n.TextColor3 = Theme.INK
	n.Text = name
	n.Parent = bg
	if role then
		local r = n:Clone()
		r.Font = Theme.FONT
		r.TextSize = 11
		r.TextColor3 = Theme.DIM
		r.Text = role
		r.LayoutOrder = 2
		r.Parent = bg
	end
end

-- `cf` stands on the floor at the bot's feet; its look vector is where it faces.
function Bots.make(parent: Instance, cf: CFrame, opts: BotOptions?): Model
	local o: BotOptions = opts or {}
	local model = Instance.new("Model")
	model.Name = o.name or "Bot"
	local suit = o.suit or Theme.SUITS[1]
	local light = suit.R > 0.6
	local trousers = if light then Color3.fromRGB(220, 220, 222) else Color3.fromRGB(18, 18, 20)

	local hip: number
	if o.seated then
		hip = 2.1
		for _, side in { -0.45, 0.45 } do
			block(model, "Thigh", Vector3.new(0.8, 0.8, 2.0), cf * CFrame.new(side, hip, -0.8), trousers)
			block(model, "Shin", Vector3.new(0.8, 2.0, 0.8), cf * CFrame.new(side, hip - 1.0, -1.6), trousers)
			block(model, "Shoe", Vector3.new(0.85, 0.3, 1.1), cf * CFrame.new(side, 0.15, -1.75), Color3.fromRGB(10, 10, 10))
		end
	else
		hip = 2.6
		for _, side in { -0.45, 0.45 } do
			block(model, "Leg", Vector3.new(0.8, 2.4, 0.8), cf * CFrame.new(side, 1.35, 0), trousers)
			block(model, "Shoe", Vector3.new(0.85, 0.3, 1.1), cf * CFrame.new(side, 0.15, -0.15), Color3.fromRGB(10, 10, 10))
		end
	end

	local torsoY = hip + 1.15
	local torso = block(model, "Torso", Vector3.new(2.0, 2.3, 1.0), cf * CFrame.new(0, torsoY, 0), suit)
	block(model, "Shirt", Vector3.new(0.7, 1.3, 0.06), cf * CFrame.new(0, torsoY + 0.45, -0.51), Theme.SHIRT)
	block(model, "Tie", Vector3.new(0.22, 1.1, 0.08), cf * CFrame.new(0, torsoY + 0.35, -0.55), o.tie or Theme.TIES[1])

	for i, side in { -1.3, 1.3 } do
		if o.pose == "point" and i == 2 then
			block(model, "Arm", Vector3.new(0.65, 0.65, 2.2), cf * CFrame.new(side, torsoY + 0.7, -1.0), suit)
			block(model, "Hand", Vector3.new(0.55, 0.55, 0.5), cf * CFrame.new(side, torsoY + 0.7, -2.3), Theme.BOT_HEAD)
		elseif o.seated then
			-- forearms forward, on the desk
			block(model, "Arm", Vector3.new(0.65, 1.0, 0.65), cf * CFrame.new(side, torsoY + 0.6, 0), suit)
			block(model, "Forearm", Vector3.new(0.6, 0.6, 1.5), cf * CFrame.new(side, torsoY + 0.1, -0.75), suit)
			block(model, "Hand", Vector3.new(0.5, 0.5, 0.5), cf * CFrame.new(side, torsoY + 0.1, -1.65), Theme.BOT_HEAD)
		else
			block(model, "Arm", Vector3.new(0.65, 2.2, 0.65), cf * CFrame.new(side, torsoY - 0.05, 0), suit)
			block(model, "Hand", Vector3.new(0.55, 0.5, 0.55), cf * CFrame.new(side, torsoY - 1.4, 0), Theme.BOT_HEAD)
		end
	end

	local headY = torsoY + 1.15 + 0.95
	local head = block(model, "Head", Vector3.new(1.8, 1.7, 1.7), cf * CFrame.new(0, headY, 0), Theme.BOT_HEAD)
	block(model, "Visor", Vector3.new(1.4, 0.42, 0.06), cf * CFrame.new(0, headY + 0.1, -0.86), Theme.BOT_VISOR)
	for _, side in { -0.35, 0.35 } do
		block(model, "Eye", Vector3.new(0.22, 0.16, 0.04), cf * CFrame.new(side, headY + 0.1, -0.9), Color3.fromRGB(235, 240, 245), Enum.Material.Neon)
	end
	block(model, "Neck", Vector3.new(0.7, 0.3, 0.7), cf * CFrame.new(0, torsoY + 1.25, 0), Theme.BOT_HEAD)
	if o.headset then
		block(model, "Headset", Vector3.new(2.0, 0.2, 0.3), cf * CFrame.new(0, headY + 0.9, 0), Color3.fromRGB(16, 16, 16))
		for _, side in { -0.98, 0.98 } do
			block(model, "Ear", Vector3.new(0.2, 0.6, 0.6), cf * CFrame.new(side, headY, 0), Color3.fromRGB(16, 16, 16))
		end
		block(model, "Mic", Vector3.new(0.12, 0.12, 0.8), cf * CFrame.new(0.95, headY - 0.45, -0.45), Color3.fromRGB(16, 16, 16))
	end

	model.PrimaryPart = torso
	if o.name then
		tag(head, o.name, o.role)
	end
	model.Parent = parent
	return model
end

-- An office chair under a seated bot (or empty).
function Bots.chair(parent: Instance, cf: CFrame): Model
	local model = Instance.new("Model")
	model.Name = "Chair"
	local dark = Theme.CHAIR
	block(model, "Seat", Vector3.new(2.4, 0.35, 2.3), cf * CFrame.new(0, 1.75, -0.4), dark)
	block(model, "Back", Vector3.new(2.4, 2.8, 0.3), cf * CFrame.new(0, 3.2, 0.75), dark)
	block(model, "Post", Vector3.new(0.3, 1.5, 0.3), cf * CFrame.new(0, 0.9, -0.3), Color3.fromRGB(60, 60, 64))
	block(model, "Base", Vector3.new(2.0, 0.2, 2.0), cf * CFrame.new(0, 0.12, -0.3), Color3.fromRGB(40, 40, 44))
	for _, part in model:GetChildren() do
		(part :: BasePart).CanCollide = true
	end
	model.Parent = parent
	return model
end

return Bots
