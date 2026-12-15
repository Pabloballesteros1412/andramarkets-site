--!nonstrict
-- Andra Floor: your team. Who applies each day, what they cost and what each
-- role does for the fund. Pure: no Roblox types.

local Market = require(script and script.Parent and script.Parent:FindFirstChild("Market") or "./Market")

local Staff = {}

export type Member = { id: string, role: string, skill: number, pay: number? }
export type Candidate = { id: string, role: string, skill: number, lo: number, hi: number, salary: number }

function Staff.salary(cfg, skill: number): number
	return cfg.SALARY_K * skill * skill
end

-- Today's candidates for one player. Skill is hidden behind a range of three
-- until the interview; the ask leans on true skill, so it is a hint too.
function Staff.candidates(cfg, d: number, userId: number): { Candidate }
	local uid = math.abs(userId) % 2147483647
	local out = {}
	local used = {}
	for i = 1, cfg.CANDIDATES_PER_DAY do
		local role = cfg.ROLE_ORDER[1 + math.floor(Market.uniform(d, uid, 900 + i) * #cfg.ROLE_ORDER)]
		-- skill 1..5, most land at 2..4
		local u = Market.uniform(d, uid, 910 + i)
		local skill = if u < 0.1 then 1 elseif u < 0.38 then 2 elseif u < 0.72 then 3 elseif u < 0.92 then 4 else 5
		local lo = skill - math.floor(Market.uniform(d, uid, 920 + i) * 3)
		lo = math.clamp(lo, 1, 3)
		local hi = lo + 2
		if skill > hi then
			lo, hi = skill - 2, skill
		end
		local ask = Staff.salary(cfg, skill) * (0.85 + 0.35 * Market.uniform(d, uid, 930 + i))
		local n = #cfg.HANDLES
		local j = math.floor(Market.uniform(d, uid, 940 + i) * n)
		while used[cfg.HANDLES[j % n + 1]] do
			j += 1
		end
		local h = cfg.HANDLES[j % n + 1]
		used[h] = true
		table.insert(out, { id = h, role = role, skill = skill, lo = lo, hi = hi, salary = math.floor(ask / 100 + 0.5) * 100 })
	end
	return out
end

-- The best skill on the team for a role (0 if nobody holds it).
function Staff.best(staff: { Member }, role: string): number
	local best = 0
	for _, m in staff do
		if m.role == role and m.skill > best then
			best = m.skill
		end
	end
	return best
end

function Staff.count(staff: { Member }, role: string): number
	local n = 0
	for _, m in staff do
		if m.role == role then
			n += 1
		end
	end
	return n
end

function Staff.payroll(cfg, staff: { Member }): number
	local total = 0
	for _, m in staff do
		total += m.pay or Staff.salary(cfg, m.skill)
	end
	return total
end

function Staff.analysts(staff: { Member }): { Member }
	local out = {}
	for _, m in staff do
		if m.role == "analyst" then
			table.insert(out, m)
		end
	end
	return out
end

function Staff.hitRate(cfg, skill: number): number
	return cfg.HIT_BASE + cfg.HIT_PER_SKILL * skill
end

-- Commission after the trader: no trader means the worst desk.
function Staff.commission(cfg, staff: { Member }): number
	local s = Staff.best(staff, "trader")
	local mult = if s == 0 then cfg.TRADER_BASE else cfg.TRADER_BASE - cfg.TRADER_PER_SKILL * s
	return cfg.COMMISSION * mult
end

-- The loss at which the risk manager cuts a position, or nil with no risk manager.
function Staff.stop(cfg, staff: { Member }): number?
	local s = Staff.best(staff, "risk")
	if s == 0 then
		return nil
	end
	return cfg.RISK_STOP_BASE - cfg.RISK_STOP_PER_SKILL * s
end

return Staff
