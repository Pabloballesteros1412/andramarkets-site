--!strict
-- Andra Floor: how figures read. A true minus sign (U+2212) on every fall.

local Format = {}

local MINUS = "\u{2212}"
Format.MINUS = MINUS

local function trim(s: string): string
	return (string.gsub(s, "%.?0+$", ""))
end

function Format.money(n: number): string
	local sign = if n < 0 then MINUS else ""
	local a = math.abs(n)
	if a >= 1e9 then
		return sign .. "A$" .. trim(string.format("%.2f", a / 1e9)) .. "B"
	elseif a >= 1e6 then
		return sign .. "A$" .. trim(string.format("%.1f", a / 1e6)) .. "M"
	elseif a >= 1e3 then
		return sign .. "A$" .. string.format("%d", math.floor(a / 1e3 + 0.5)) .. "k"
	end
	return sign .. "A$" .. string.format("%d", math.floor(a + 0.5))
end

-- A signed money move: "+A$312k", "−A$40k".
function Format.moneyMove(n: number): string
	if n >= 0 then
		return "+" .. Format.money(n)
	end
	return Format.money(n)
end

-- A signed percentage from a fraction: 0.0065 -> "+0.65%".
function Format.pct(x: number, decimals: number?): string
	local s = string.format("%." .. (decimals or 2) .. "f", math.abs(x) * 100)
	if tonumber(s) == 0 then
		return "0." .. string.rep("0", decimals or 2) .. "%"
	end
	return (if x < 0 then MINUS else "+") .. s .. "%"
end

-- An unsigned percentage (weights, limits).
function Format.share(x: number, decimals: number?): string
	return string.format("%." .. (decimals or 0) .. "f", x * 100) .. "%"
end

function Format.price(n: number): string
	if n >= 1000 then
		local s = string.reverse(tostring(math.floor(n + 0.5)))
		s = string.gsub(s, "(%d%d%d)", "%1,")
		s = string.gsub(string.reverse(s), "^,", "")
		return s
	end
	return string.format("%.2f", n)
end

-- 0 for no move, 1 for a rise, -1 for a fall, as Format.pct prints it.
function Format.dir(x: number, decimals: number?): number
	local s = string.format("%." .. (decimals or 2) .. "f", math.abs(x) * 100)
	if tonumber(s) == 0 then
		return 0
	end
	return if x > 0 then 1 else -1
end

return Format
