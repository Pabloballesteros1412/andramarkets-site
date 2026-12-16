--!nonstrict
-- Andra Floor: small builders for the HUD. Flat, black, thin lines, sans-serif.

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Theme = require(ReplicatedStorage.Shared.Theme)
local Format = require(ReplicatedStorage.Shared.Format)

local Ui = {}

function Ui.new(class: string, props: { [string]: any }, children: { Instance }?): any
	local inst = Instance.new(class)
	for k, v in props do
		if k ~= "Parent" then
			(inst :: any)[k] = v
		end
	end
	if children then
		for _, c in children do
			c.Parent = inst
		end
	end
	if props.Parent then
		inst.Parent = props.Parent
	end
	return inst
end

function Ui.pad(parent: Instance, x: number, y: number)
	Ui.new("UIPadding", {
		PaddingLeft = UDim.new(0, x),
		PaddingRight = UDim.new(0, x),
		PaddingTop = UDim.new(0, y),
		PaddingBottom = UDim.new(0, y),
		Parent = parent,
	})
end

function Ui.list(parent: Instance, gap: number, horizontal: boolean?)
	return Ui.new("UIListLayout", {
		Padding = UDim.new(0, gap),
		FillDirection = if horizontal then Enum.FillDirection.Horizontal else Enum.FillDirection.Vertical,
		SortOrder = Enum.SortOrder.LayoutOrder,
		VerticalAlignment = if horizontal then Enum.VerticalAlignment.Center else Enum.VerticalAlignment.Top,
		Parent = parent,
	})
end

function Ui.stroke(parent: Instance, color: Color3?, thickness: number?)
	return Ui.new("UIStroke", {
		Color = color or Theme.LINE,
		Thickness = thickness or 1,
		ApplyStrokeMode = Enum.ApplyStrokeMode.Border,
		Parent = parent,
	})
end

function Ui.text(parent: Instance, s: string, size: number, font: Enum.Font?, color: Color3?, props: { [string]: any }?): TextLabel
	local p = {
		BackgroundTransparency = 1,
		Text = s,
		TextSize = size,
		Font = font or Theme.FONT,
		TextColor3 = color or Theme.INK,
		TextXAlignment = Enum.TextXAlignment.Left,
		Size = UDim2.new(1, 0, 0, size + 6),
		TextTruncate = Enum.TextTruncate.AtEnd,
		Parent = parent,
	}
	if props then
		for k, v in props do
			p[k] = v
		end
	end
	return Ui.new("TextLabel", p)
end

-- Small caps-style section label.
function Ui.label(parent: Instance, s: string, order: number?): TextLabel
	return Ui.text(parent, string.upper(s), 11, Theme.FONT_BOLD, Theme.DIM, { LayoutOrder = order or 0, Size = UDim2.new(1, 0, 0, 16) })
end

-- A row: words on the left, a figure on the right.
function Ui.row(parent: Instance, left: string, right: string, order: number?, rightColor: Color3?, height: number?): (Frame, TextLabel, TextLabel)
	local h = height or 22
	local f = Ui.new("Frame", { BackgroundTransparency = 1, Size = UDim2.new(1, 0, 0, h), LayoutOrder = order or 0, Parent = parent })
	local l = Ui.text(f, left, 14, Theme.FONT, Theme.DIM, { Size = UDim2.new(0.55, 0, 1, 0) })
	local r = Ui.text(f, right, 14, Theme.FONT_BOLD, rightColor or Theme.INK, {
		Size = UDim2.new(0.45, 0, 1, 0),
		Position = UDim2.fromScale(0.55, 0),
		TextXAlignment = Enum.TextXAlignment.Right,
	})
	return f, l, r
end

-- A signed figure for a rise or a fall: green or red, always with its sign.
function Ui.move(label: TextLabel, x: number)
	label.Text = Format.pct(x)
	label.TextColor3 = Theme.dirColor(Format.dir(x))
end

export type ButtonStyle = "primary" | "ghost" | "buy" | "sell" | "chip" | "chipOn"

function Ui.button(parent: Instance, s: string, style: ButtonStyle, onClick: () -> (), props: { [string]: any }?): TextButton
	local bg, fg, stroke = Theme.INK, Theme.GROUND, nil :: Color3?
	if style == "ghost" then
		bg, fg, stroke = Theme.GROUND, Theme.INK, Theme.LINE
	elseif style == "buy" then
		bg, fg = Theme.BUY, Theme.INK
	elseif style == "sell" then
		bg, fg = Theme.SELL, Theme.INK
	elseif style == "chip" then
		bg, fg, stroke = Theme.GROUND, Theme.DIM, Theme.LINE
	elseif style == "chipOn" then
		bg, fg, stroke = Theme.INK, Theme.GROUND, Theme.INK
	end
	local p = {
		Text = s,
		TextSize = if style == "chip" or style == "chipOn" then 13 else 15,
		Font = Theme.FONT_BOLD,
		TextColor3 = fg,
		BackgroundColor3 = bg,
		AutoButtonColor = true,
		BorderSizePixel = 0,
		Size = UDim2.new(1, 0, 0, if style == "chip" or style == "chipOn" then 26 else 36),
		Parent = parent,
	}
	if props then
		for k, v in props do
			p[k] = v
		end
	end
	local b = Ui.new("TextButton", p)
	Ui.new("UICorner", { CornerRadius = UDim.new(0, 4), Parent = b })
	-- long words shrink to fit instead of spilling out of the button
	b.TextScaled = true
	Ui.new("UITextSizeConstraint", { MaxTextSize = p.TextSize, MinTextSize = 9, Parent = b })
	Ui.pad(b, 6, 4)
	if stroke then
		Ui.stroke(b, stroke)
	end
	b.Activated:Connect(onClick)
	return b
end

-- A row of equal buttons.
function Ui.buttons(parent: Instance, order: number, specs: { { text: string, style: ButtonStyle, onClick: () -> () } }, height: number?): Frame
	local f = Ui.new("Frame", { BackgroundTransparency = 1, Size = UDim2.new(1, 0, 0, height or 36), LayoutOrder = order, Parent = parent })
	local gap = 8
	local n = #specs
	for i, s in specs do
		Ui.button(f, s.text, s.style, s.onClick, {
			Size = UDim2.new(1 / n, -gap * (n - 1) / n, 1, 0),
			Position = UDim2.new((i - 1) / n, (i - 1) * gap / n, 0, 0),
		})
	end
	return f
end

-- A thin bar, 0..1, with a figure on the right.
function Ui.bar(parent: Instance, left: string, right: string, frac: number, order: number): Frame
	local f = Ui.new("Frame", { BackgroundTransparency = 1, Size = UDim2.new(1, 0, 0, 30), LayoutOrder = order, Parent = parent })
	Ui.text(f, left, 13, Theme.FONT, Theme.DIM, { Size = UDim2.new(0.6, 0, 0, 18) })
	Ui.text(f, right, 13, Theme.FONT_BOLD, Theme.INK, { Size = UDim2.new(0.4, 0, 0, 18), Position = UDim2.fromScale(0.6, 0), TextXAlignment = Enum.TextXAlignment.Right })
	local track = Ui.new("Frame", { BackgroundColor3 = Theme.LINE, BorderSizePixel = 0, Size = UDim2.new(1, 0, 0, 3), Position = UDim2.fromOffset(0, 22), Parent = f })
	Ui.new("Frame", { BackgroundColor3 = Theme.INK, BorderSizePixel = 0, Size = UDim2.fromScale(math.clamp(frac, 0, 1), 1), Parent = track })
	return f
end

-- Remove what a panel shows; its layout, padding, stroke and scale stay.
function Ui.clear(parent: Instance)
	for _, c in parent:GetChildren() do
		if c:IsA("GuiObject") then
			c:Destroy()
		end
	end
end

return Ui
