--!strict
-- Andra Floor: colours and type, from the site's DESIGN.md. Black ground, ink text,
-- sans-serif only. Red and green only on a rise or a fall, always with its sign.

local Theme = {}

Theme.GROUND = Color3.fromRGB(0, 0, 0)
Theme.PANEL = Color3.fromRGB(10, 11, 12)
Theme.LINE = Color3.fromRGB(44, 47, 50)
Theme.INK = Color3.fromRGB(242, 243, 243)
Theme.DIM = Color3.fromRGB(138, 143, 148)
Theme.FAINT = Color3.fromRGB(70, 74, 78)

-- --up-text and --down-text: pass WCAG AA on black
Theme.UP = Color3.fromRGB(31, 210, 122)
Theme.DOWN = Color3.fromRGB(255, 75, 82)
-- Buy and Short buttons (the terminal's exception)
Theme.BUY = Color3.fromRGB(22, 163, 84)
Theme.SELL = Color3.fromRGB(214, 48, 58)

-- Builder Sans for words, Roboto Mono where figures must line up. No serif anywhere.
Theme.FONT = Enum.Font.BuilderSans
Theme.FONT_MEDIUM = Enum.Font.BuilderSansMedium
Theme.FONT_BOLD = Enum.Font.BuilderSansBold
Theme.FONT_HEAVY = Enum.Font.BuilderSansExtraBold
Theme.FONT_MONO = Enum.Font.RobotoMono

-- andra-horse.png, uploaded to Roblox as an image. Paste its asset id here
-- ("rbxassetid://123..."); until then the logo slots stay empty, never redrawn.
Theme.LOGO = "rbxassetid://78961090875809" -- andra-horse.png, uploaded to Roblox

-- Colour for a figure by its direction: 1 rise, -1 fall, 0 flat.
function Theme.dirColor(dir: number): Color3
	if dir > 0 then
		return Theme.UP
	elseif dir < 0 then
		return Theme.DOWN
	end
	return Theme.INK
end

-- The floor itself
Theme.FLOOR = Color3.fromRGB(14, 15, 16)
Theme.WALL = Color3.fromRGB(8, 8, 9)
Theme.DESK = Color3.fromRGB(232, 233, 234)
Theme.DESK_TOP = Color3.fromRGB(245, 245, 246)
Theme.MONITOR = Color3.fromRGB(18, 19, 20)
Theme.CHAIR = Color3.fromRGB(24, 25, 27)
Theme.LIGHT = Color3.fromRGB(255, 250, 240)
Theme.GLASS = Color3.fromRGB(160, 170, 180)

-- The robots: white heads, dark suits
Theme.BOT_HEAD = Color3.fromRGB(240, 240, 240)
Theme.BOT_VISOR = Color3.fromRGB(10, 10, 10)
Theme.SUITS = {
	Color3.fromRGB(28, 30, 34),
	Color3.fromRGB(40, 44, 52),
	Color3.fromRGB(22, 24, 26),
	Color3.fromRGB(52, 50, 46),
	Color3.fromRGB(235, 235, 236),
}
Theme.SHIRT = Color3.fromRGB(246, 246, 246)
Theme.TIES = {
	Color3.fromRGB(20, 20, 22),
	Color3.fromRGB(90, 96, 104),
	Color3.fromRGB(150, 150, 154),
}

return Theme
