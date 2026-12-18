--!nolint
-- CarView: the cars — parked, in traffic, the police, and whichever one Tsubaki is driving. One small model each, built
-- when the car comes near and thrown away when it is gone or far off.
local Draw = require(script.Parent.Draw)
local S, hex = Draw.S, Draw.hex
local M = Enum.Material

return function(G)
	local folder = Instance.new("Folder"); folder.Name = "Cars"; folder.Parent = workspace
	local RANGE = 1500
	local GLASS, TYRE = hex("#0d1018"), hex("#0a0a0c")
	local HEAD, TAIL, TAILDIM = Color3.fromRGB(255, 244, 214), Color3.fromRGB(255, 30, 30), Color3.fromRGB(90, 12, 12)
	local views = {}
	local stamp = 0

	-- The model is built about its own origin, nose towards -Z, wheels on the ground at y = 0, then moved as one.
	local function make(c)
		local t = c.t
		local L, W = t.len * S, t.wid * S
		local m = Instance.new("Model"); m.Name = t.name
		local col = hex(c.col)
		local function P(sx, sy, sz, x, y, z, color, mat) return Draw.part(m, Vector3.new(sx, sy, sz), CFrame.new(x, y, z), color, mat or M.SmoothPlastic) end
		local v = { model = m, car = c }
		local truck, kei = c.type == "truck", c.type == "kei"
		v.body = P(W, 1.5, L, 0, 1.2, 0, col, M.SmoothPlastic); v.body.Reflectance = 0.12; v.body.CastShadow = true
		m.PrimaryPart = v.body
		if truck then
			P(W * 0.96, 2.1, L * 0.28, 0, 2.9, -L * 0.3, col); P(W * 0.9, 0.9, 0.1, 0, 3.2, -L * 0.445, GLASS, M.Glass)
			P(W, 2.6, L * 0.56, 0, 3.2, L * 0.2, hex("#8f949c"), M.Metal)
		else
			local cl = L * (kei and 0.62 or 0.5)
			local cab = P(W * 0.9, kei and 1.5 or 1.2, cl, 0, kei and 2.65 or 2.5, L * (kei and 0.05 or 0.06), GLASS, M.Glass); cab.Reflectance = 0.25
			P(W * 0.92, 0.14, cl * 0.92, 0, kei and 3.45 or 3.15, L * (kei and 0.05 or 0.06), col)
		end
		for _, sx in { -1, 1 } do for _, sz in { -1, 1 } do P(0.5, 1.3, 1.5, sx * (W / 2 - 0.1), 0.65, sz * L * 0.31, TYRE) end end
		v.heads, v.tails = {}, {}
		for _, sx in { -1, 1 } do
			v.heads[#v.heads + 1] = P(0.9, 0.4, 0.12, sx * (W / 2 - 0.65), 1.45, -L / 2 - 0.03, HEAD, M.Neon)
			v.tails[#v.tails + 1] = P(0.9, 0.35, 0.12, sx * (W / 2 - 0.65), 1.5, L / 2 + 0.03, TAILDIM, M.Neon)
		end
		local sp = Instance.new("SpotLight")
		sp.Face = Enum.NormalId.Front; sp.Range = 55; sp.Angle = 70; sp.Brightness = 2.2; sp.Color = HEAD; sp.Shadows = false; sp.Enabled = false
		local nose = P(0.2, 0.2, 0.2, 0, 1.5, -L / 2 - 0.2, HEAD); nose.Transparency = 1
		sp.Parent = nose; v.beam = sp
		if c.type == "taxi" then
			local s = P(1.6, 0.5, 0.6, 0, 3.5, 0, Color3.fromRGB(255, 230, 120), M.Neon)
			Draw.sign(s, Enum.NormalId.Front, "空車", Color3.new(0, 0, 0)); Draw.sign(s, Enum.NormalId.Back, "空車", Color3.new(0, 0, 0))
		elseif c.type == "police" then
			P(W + 0.04, 0.7, L * 0.5, 0, 1.3, 0, hex("#14161c"))
			v.barL = P(W * 0.4, 0.35, 0.6, -W * 0.22, 3.4, 0, Color3.fromRGB(60, 10, 10), M.Neon)
			v.barR = P(W * 0.4, 0.35, 0.6, W * 0.22, 3.4, 0, Color3.fromRGB(10, 20, 60), M.Neon)
			v.strobe = Draw.light(v.barL, Color3.new(1, 0, 0), 60, 0); v.strobe.Enabled = false
		end
		m.Parent = folder
		return v
	end

	local View = {}
	function View.update(dt)
		stamp += 1
		local p = G.player
		for _, c in G.cars do
			if not c.gone and math.abs(c.x - p.x) < RANGE and math.abs(c.y - p.y) < RANGE then
				local v = views[c]
				if not v then v = make(c); views[c] = v end
				v.stamp = stamp
				if v.x ~= c.x or v.y ~= c.y or v.ang ~= c.ang then
					v.x = c.x; v.y = c.y; v.ang = c.ang
					v.model:PivotTo(Draw.at(c.x, 4.8, c.y, c.ang)) -- (the pivot is the body's centre, 1.2 studs up)
				end
				local lit = c.lights == true and c.hp > 0
				if v.lit ~= lit then
					v.lit = lit; v.beam.Enabled = lit
					for _, h in v.heads do h.Color = lit and HEAD or hex("#3a3a36"); h.Material = lit and M.Neon or M.SmoothPlastic end
				end
				local brake = c.braking == true and lit
				if v.brake ~= brake then v.brake = brake; for _, tl in v.tails do tl.Color = brake and TAIL or TAILDIM end end
				local wreck = c.hp <= 0
				if v.wreck ~= wreck then v.wreck = wreck; if wreck then v.body.Color = hex("#17171a"); v.body.Reflectance = 0 end end
				if v.barL then
					local on = c.siren == true
					local a = on and (G.time * 4) % 1 < 0.5
					if v.sir ~= on or v.phase ~= a then
						v.sir = on; v.phase = a
						v.barL.Color = (on and a) and Color3.fromRGB(255, 30, 30) or Color3.fromRGB(60, 10, 10)
						v.barR.Color = (on and not a) and Color3.fromRGB(40, 90, 255) or Color3.fromRGB(10, 20, 60)
						v.strobe.Enabled = on; v.strobe.Brightness = on and 2.5 or 0
						v.strobe.Color = a and Color3.new(1, 0.1, 0.1) or Color3.new(0.15, 0.3, 1)
					end
				end
			end
		end
		for c, v in views do
			if v.stamp ~= stamp then v.model:Destroy(); views[c] = nil end
		end
	end
	return View
end
