--!nolint
-- Rig: what a person is made of, and how one is stood up. The web game draws skinned bodies from animation clips; here a
-- body is some two dozen parts — hips, trunk, neck, head, hair, two-part arms and legs, hands, feet, and what is worn on
-- them — placed every frame from a handful of numbers: where the hips are, how the trunk leans and turns, where each hand
-- and foot should be. Arms and legs are solved from those targets (two-bone IK), so one body walks, crouches, aims, climbs,
-- swims and lies dead. Who somebody is — colours, build, hair, what they wear and carry — is lookOf and fitOf from
-- js/render.js, worked out once per person.
-- Everything is measured in the body's own frame, in the web game's "pixels" (16.6 to the metre): F forward, U up, R right.
local Draw = require(script.Parent.Draw)
local S, hex = Draw.S, Draw.hex
local M = Enum.Material
local sin, cos, sqrt, abs, floor, min, max = math.sin, math.cos, math.sqrt, math.abs, math.floor, math.min, math.max

return function(G)
	local HS = G.HS
	local Rig = {}

	-- ---------------------------------------------------------------- who they are
	local function rgb(s) return hex(s) end
	local SKINS = { rgb("#e0b896"), rgb("#d2a37e"), rgb("#c79672"), rgb("#ecc7a6") }
	local DARK = { rgb("#8a5a3c"), rgb("#75492f"), rgb("#9a6846"), rgb("#684028") }
	local LOOKS = {
		player = { suit = "#14151e", legs = "#0f1018", hair = "#0a0b10", shoe = "#0a0a0e", fem = true },
		suit = { suit = "#151822", legs = "#10121b", hair = "#14151a", shoe = "#0a0a0e" },
		cop = { suit = "#122244", legs = "#0d1830", hair = "#0e1424", shoe = "#0a0a0e" },
		army = { suit = "#4a5a36", legs = "#3c4a2c", hair = "#34402a", shoe = "#15130e" },
		swat = { suit = "#0b0d10", legs = "#090a0d", hair = "#050608", shoe = "#050506" }, sniper = { suit = "#2c3326", legs = "#1c2118", hair = "#20261c", shoe = "#0a0a0e" },
		fixer = { suit = "#7a1730", legs = "#17131a", hair = "#e6e0d4", shoe = "#0e0e12" },
		white = { suit = "#e2e6ee", legs = "#1b1d26", hair = "#d4dae4", shoe = "#14141a" }, grey = { suit = "#545b68", legs = "#222630", hair = "#d8dee8", shoe = "#111218" },
		red = { suit = "#8e1428", legs = "#141118", hair = "#181216", shoe = "#0e0e12" }, navy = { suit = "#132242", legs = "#0d1528", hair = "#c8d0dc", shoe = "#0a0a0e" }, purple = { suit = "#4a1c68", legs = "#14101e", hair = "#d4dce6", shoe = "#0a0a0e" },
	}
	local CIVLEGS = { "#181a24", "#222634", "#131826", "#2c2826" }
	local DENIM = { Color3.new(0.06, 0.1, 0.22), Color3.new(0.1, 0.16, 0.3), Color3.new(0.04, 0.05, 0.08), Color3.new(0.16, 0.22, 0.34) }
	local BAGS = { rgb("#161820"), rgb("#34241a"), rgb("#1d2e4a"), rgb("#6e1828"), rgb("#3a423e") }
	local UMBS = { rgb("#14161e"), rgb("#182a4c"), rgb("#b8e4f0"), rgb("#8e1830") }
	local NEONS = {}
	for i, c in G.neonPalette do NEONS[i] = type(c) == "string" and (c:sub(1, 1) == "#" and hex(c) or Draw.rgbs(c)) or Draw.arr(c) end
	Rig.NEONS = NEONS
	-- how the two bodies are built, in pixels: heights of the joints, half-widths, lengths of the bones
	local BODY = {
		male = { top = 30.0, headC = 27.9, head = 3.5, neck = 25.2, sh = 24.0, shx = 3.4, chest = 21.5, waist = 17.0, hip = 15.4, hipx = 1.55, ankle = 1.9, thigh = 6.9, shin = 6.7, upper = 4.3, fore = 3.9, hand = 1.6, deep = 3.3, foot = 4.0, limb = 1.0 },
		female = { top = 29.3, headC = 27.3, head = 3.3, neck = 24.6, sh = 23.4, shx = 2.85, chest = 21.0, waist = 16.7, hip = 15.2, hipx = 1.55, ankle = 1.7, thigh = 6.8, shin = 6.7, upper = 4.0, fore = 3.9, hand = 1.5, deep = 2.9, foot = 3.6, limb = 0.88 },
	}
	Rig.BODY = BODY

	local fits = setmetatable({}, { __mode = "k" }) -- person -> what they look like
	local function mul(c, k) return Color3.new(min(1, c.R * k), min(1, c.G * k), min(1, c.B * k)) end
	function Rig.fit(e, kind)
		local fit = fits[e]
		if fit and fit.uid == e.uid and fit.kind == kind then return fit end
		local seed = e.seed or 0
		local function r(k) return (seed * k) % 1 end
		local function pick(list, u) return list[min(#list, floor(u * #list) + 1)] end
		local base
		if kind == "player" then base = LOOKS.player
		elseif type(e.look) == "table" then base = { suit = e.look.shirt, legs = CIVLEGS[floor(seed * 7) % 4 + 1], hair = e.look.hair, shoe = "#0e0e14", fem = seed % 2 < 0.9 }
		else base = (kind == "cop" and not e.swat and LOOKS.cop) or LOOKS[e.look] or LOOKS.suit end
		local fem = base.fem == true
		local tier = type(e.look) == "table" and e.look.tier or nil
		local neon = (kind == "civ" and tier == "kitsch") and NEONS[floor(seed * 5) % 5 + 1] or nil
		fit = { uid = e.uid, kind = kind, fem = fem, D = fem and BODY.female or BODY.male, suit = rgb(base.suit), legs = rgb(base.legs), hair = rgb(base.hair), shoe = rgb(base.shoe), neon = neon }
		fit.hairStyle = fem and pick({ "Long", "Buns", "Long", "BuzzedFemale" }, r(3.7)) or pick({ "SimpleParted", "Buzzed", "SimpleParted" }, r(3.7))
		fit.acc = {}
		local dark = r(5.3) < 0.3
		local short, knee, wet = false, false, false
		if kind == "player" then
			fit.trim = Color3.new(1, 0.16, 0.3); fit.stripe = true; fit.hairStyle = "Buns"; dark = false
		elseif kind == "guard" or kind == "target" then -- corporate security, and the people they are paid to keep alive
			fit.shirt = Color3.new(0.85, 0.88, 0.94)
			if kind == "target" then
				fit.trim = Color3.new(0.99, 0.86, 0.08); fit.stripe = true
				fit.acc.optics = Color3.new(0.99, 0.86, 0.12)
			else
				fit.trim = Color3.new(1, 0.14, 0.26) -- crimson collar and cuff lights
				if r(29) < 0.55 then fit.acc.optics = Color3.new(1, 0.14, 0.22) else fit.acc.visor = Color3.new(1, 0.2, 0.25) end
				if r(33) < 0.32 then fit.acc.mask = Color3.new(0.05, 0.055, 0.07) end
			end
			if kind == "guard" and r(39) < 0.45 then fit.ink = true end
			if r(61) < 0.3 then fit.habit = "smoke" end
		elseif kind == "cop" then -- tactical officers
			fit.trim = Color3.new(0.04, 0.88, 1); fit.stripe = true; fit.hairStyle = "Buzzed"
			fit.acc.cap = Color3.new(0.04, 0.07, 0.16); fit.acc.visor = Color3.new(0.04, 0.88, 1)
			if r(29) < 0.45 then fit.acc.mask = Color3.new(0.04, 0.05, 0.08) end
			if e.army then
				fit.trim = Color3.new(0.3, 0.36, 0.2); fit.stripe = false; fit.acc.cap = Color3.new(0.2, 0.25, 0.14); fit.acc.visor = nil; fit.acc.mask = nil
			elseif e.swat then -- black armour, a helmet with a red visor, every face covered
				fit.trim = Color3.new(1, 0.12, 0.16); fit.acc.cap = Color3.new(0.03, 0.03, 0.04); fit.acc.visor = Color3.new(1, 0.12, 0.16); fit.acc.mask = Color3.new(0.03, 0.03, 0.04)
			end
		else -- the crowd
			if neon and r(19) < 0.48 then fit.acc[r(17) < 0.55 and "visor" or "optics"] = neon
			elseif r(29) < 0.22 then fit.acc.glasses = Color3.new(0.02, 0.02, 0.03) end
			if r(31) < 0.16 then fit.acc.mask = Color3.new(0.06, 0.065, 0.08) end -- a smog mask
			if r(23) < 0.28 then fit.umb = pick(UMBS, r(31)) end
			short = r(11) < 0.35; knee = r(13) < 0.12
			if r(17) < 0.32 then fit.shirt = Color3.new(0.85, 0.88, 0.92) end
			if neon then fit.trim = neon; if r(27) < 0.35 then fit.stripe = true end end
			local q = r(53)
			fit.pat = q < 0.34 and 0 or q < 0.46 and 1 or q < 0.58 and 2 or q < 0.72 and 4 or q < 0.86 and 5 or 6
			if r(57) < 0.55 then fit.legs = pick(DENIM, r(59)); fit.denim = true end
			if tier == "neokitsch" then
				fit.trim = r(31) < 0.5 and Color3.new(1, 0.69, 0.13) or Color3.new(0.71, 0.86, 1)
				fit.legs = rgb(base.legs); fit.denim = false; fit.pat = 0; fit.stripe = true; short = false
			elseif neon then fit.pat = 0; wet = true
			else fit.pat = 4 end
			local c = r(67)
			fit.carry = c < 0.16 and "case" or c < 0.32 and "pack" or c < 0.44 and "tote" or c < 0.52 and "bag" or nil
			local h = r(71)
			if not fit.umb then fit.habit = h < 0.3 and "phone" or h < 0.38 and "smoke" or nil end
		end
		fit.short = short; fit.knee = knee; fit.wet = wet
		local tall, broad = 1, 1
		if kind ~= "player" then -- nobody is quite the size of the next person
			tall = (fem and 0.94 or 0.975) + r(41) * 0.105
			broad = ((kind == "guard" or kind == "cop") and 0.95 or 0.83) + r(43) * 0.17
		end
		fit.tall = tall; fit.broad = broad
		local tn = r(47)
		local skin = kind == "player" and SKINS[4] or (dark and DARK or SKINS)[floor(seed * 13) % 4 + 1]
		if kind ~= "player" then skin = Color3.new(min(1, skin.R * (1.03 - 0.2 * tn)), min(1, skin.G * (1.02 - 0.25 * tn)), min(1, skin.B * (1.02 - 0.3 * tn))) end
		fit.skin = skin
		fit.sleeve = fit.pat == 5 and Color3.new(fit.suit.R * 0.3 + 0.03, fit.suit.G * 0.3 + 0.03, fit.suit.B * 0.3 + 0.03) or fit.suit
		fit.bag = BAGS[floor(r(79) * 5) + 1]; fit.nosy = r(83) < 0.6
		fit.talks = kind == "civ" and seed % 3 < 1
		fits[e] = fit
		return fit
	end

	-- ---------------------------------------------------------------- the frame a body stands in
	-- ox, oh, oy: where its feet are (the simulation's units); c, s: the way it faces; k: units to the pixel; tilt: how far
	-- it has gone over backwards about its feet (a body on the ground: half a turn of a half), raise: pixels it is lifted by.
	local ox, oh, oy, fc, fs, fk, tc, ts, raise = 0, 0, 0, 1, 0, 1, 1, 0, 0
	local WF, WU, WR = Vector3.new(1, 0, 0), Vector3.new(0, 1, 0), Vector3.new(0, 0, 1)
	local function w(F, U, R) -- a point of the body, out in the world (studs)
		local f2, u2 = F * tc - U * ts, F * ts + U * tc + raise
		return (ox + (f2 * fc - R * fs) * fk) * S, (oh + u2 * fk) * S, (oy + (f2 * fs + R * fc) * fk) * S
	end
	local function wd(F, U, R) -- a direction
		local f2, u2 = F * tc - U * ts, F * ts + U * tc
		return f2 * fc - R * fs, u2, f2 * fs + R * fc
	end
	function Rig.frame(x, h, y, ang, k, tilt, up)
		ox = x; oh = h; oy = y; fc = cos(ang); fs = sin(ang); fk = k
		tc = cos(tilt or 0); ts = sin(tilt or 0); raise = up or 0
		local a, b, c = wd(1, 0, 0); WF = Vector3.new(a, b, c)
		a, b, c = wd(0, 1, 0); WU = Vector3.new(a, b, c)
		a, b, c = wd(0, 0, 1); WR = Vector3.new(a, b, c)
	end
	Rig.w = w; Rig.wd = wd
	function Rig.axes() return WF, WU, WR end
	-- back the other way: a point in the world (the simulation's units), in the body's frame (only for a body that stands upright)
	function Rig.toLocal(x, h, y)
		local dx, dy = (x - ox) / fk, (y - oy) / fk
		return dx * fc + dy * fs, (h - oh) / fk, dy * fc - dx * fs
	end
	-- a part lying from one point to another (its length, along Z, is the distance it was made for)
	local function seg(p, aF, aU, aR, bF, bU, bR)
		local ax, ay, az = w(aF, aU, aR)
		local bx, by, bz = w(bF, bU, bR)
		local dF, dU, dR = bF - aF, bU - aU, bR - aR
		local l = sqrt(dF * dF + dU * dU + dR * dR)
		p.CFrame = CFrame.lookAt(Vector3.new((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2), Vector3.new(bx, by, bz), (l > 0 and abs(dF) / l > 0.85) and WU or WF)
	end
	-- a part at a point, turned to the axes given (its right and its top, in the body's frame)
	local function box(p, F, U, R, rF, rU, rR, uF, uU, uR)
		local x, y, z = w(F, U, R)
		local a, b, c = wd(rF, rU, rR)
		local d, e, g = wd(uF, uU, uR)
		p.CFrame = CFrame.fromMatrix(Vector3.new(x, y, z), Vector3.new(a, b, c), Vector3.new(d, e, g))
	end
	-- a part at a point, square to the body's frame
	local function flat(p, F, U, R)
		local x, y, z = w(F, U, R)
		p.CFrame = CFrame.fromMatrix(Vector3.new(x, y, z), WR, WU)
	end
	Rig.seg = seg; Rig.box = box; Rig.flat = flat
	-- A grip for something held (see Weapons): at a point, looking along a direction, its top towards another; all in the body's frame.
	function Rig.grip(F, U, R, dF, dU, dR, uF, uU, uR)
		local x, y, z = w(F, U, R)
		local a, b, c = wd(dF, dU, dR)
		local d, e, g = wd(uF, uU, uR)
		local at = Vector3.new(x, y, z)
		return CFrame.lookAt(at, at + Vector3.new(a, b, c), Vector3.new(d, e, g))
	end

	-- Two bones from s to t: where the joint between them goes (it bends towards p), and where the end gets to.
	local function ik(sx, sy, sz, tx, ty, tz, l1, l2, px, py, pz)
		local dx, dy, dz = tx - sx, ty - sy, tz - sz
		local d = sqrt(dx * dx + dy * dy + dz * dz)
		if d < 1e-4 then dx, dy, dz, d = 0, -1e-4, 0, 1e-4 end
		local ux, uy, uz = dx / d, dy / d, dz / d
		local dd = math.clamp(d, abs(l1 - l2) + 0.05, l1 + l2 - 0.02)
		local a = (l1 * l1 - l2 * l2 + dd * dd) / (2 * dd)
		local h = sqrt(max(0, l1 * l1 - a * a))
		local pd = px * ux + py * uy + pz * uz
		local qx, qy, qz = px - ux * pd, py - uy * pd, pz - uz * pd
		local ql = sqrt(qx * qx + qy * qy + qz * qz)
		if ql < 1e-4 then qx, qy, qz = uy, -ux, 0; ql = sqrt(qx * qx + qy * qy); if ql < 1e-4 then qx, qy, qz, ql = 1, 0, 0, 1 end end
		h /= ql
		return sx + ux * a + qx * h, sy + uy * a + qy * h, sz + uz * a + qz * h, sx + ux * dd, sy + uy * dd, sz + uz * dd
	end
	Rig.ik = ik

	-- ---------------------------------------------------------------- a body
	local SKIN = SKINS[1]
	function Rig.make()
		local m = Instance.new("Model"); m.Name = "Figure"
		local f = { model = m, parts = {}, vis = {}, fade = 0, lod = -1, M = {}, extra = {}, sm = {} }
		local function P(name, mat, shape)
			local p = Draw.part(m, Vector3.new(0.3, 0.3, 0.3), CFrame.new(), SKIN, mat or M.SmoothPlastic, shape)
			p.Name = name
			f[name] = p; f.parts[#f.parts + 1] = p; f.vis[p] = true
			return p
		end
		P("pelvis", M.Fabric); P("torso", M.Fabric); P("head", nil, "ball"); P("hair", nil, "ball")
		P("armL", M.Fabric); P("armR", M.Fabric); P("legL", M.Fabric); P("legR", M.Fabric)
		f.far = #f.parts -- (these eight are all that is left of somebody a long way off)
		P("neck"); P("foreL", M.Fabric); P("foreR", M.Fabric); P("handL"); P("handR")
		P("shinL", M.Fabric); P("shinR", M.Fabric); P("footL"); P("footR")
		P("front", M.Fabric); P("trim", M.Neon); P("stripe", M.Neon)
		P("hairA"); P("hairB"); P("acc1"); P("acc2")
		f.torso.CastShadow = true
		-- what is over their head: ? ! and what they say
		local bb = Instance.new("BillboardGui")
		bb.Size = UDim2.fromOffset(90, 34); bb.StudsOffset = Vector3.new(0, 1.4, 0); bb.AlwaysOnTop = true; bb.Adornee = f.head; bb.MaxDistance = 260; bb.Enabled = false
		local t = Instance.new("TextLabel")
		t.Size = UDim2.fromScale(1, 1); t.BackgroundTransparency = 1; t.Font = Enum.Font.GothamBlack; t.TextSize = 26; t.TextStrokeTransparency = 0.3; t.Text = ""
		t.Parent = bb; bb.Parent = m
		f.bb = bb; f.label = t; f.said = ""
		local sp = Instance.new("SpotLight") -- a guard's torch
		sp.Face = Enum.NormalId.Front; sp.Range = G.TORCH.r * S * 1.15; sp.Angle = math.deg(G.TORCH.half * 2) + 8; sp.Brightness = 3; sp.Color = Color3.fromRGB(255, 240, 200); sp.Enabled = false; sp.Shadows = false
		sp.Parent = f.torso; f.torch = sp
		return f
	end
	-- show or hide one part of a body (hidden: quite transparent)
	local function show(f, p, on)
		if f.vis[p] == on then return end
		f.vis[p] = on
		p.Transparency = on and f.fade or 1
	end
	Rig.show = show
	function Rig.fade(f, tr)
		if f.fade == tr then return end
		f.fade = tr
		for _, p in f.parts do if f.vis[p] then p.Transparency = tr end end
		for _, x in f.extra do if x.on then for _, p in x.parts do p.Transparency = tr end end end
	end
	local function size(p, a, b, c, u) p.Size = Vector3.new(a * u, b * u, c * u) end
	-- Dress a body as somebody: sizes for their build, colours for their clothes.
	function Rig.skin(f, fit)
		if f.fit == fit then return end
		f.fit = fit; f.lod = -1
		local D = fit.D
		local k = HS * fit.tall
		local u, wide = k * S, fit.broad / fit.tall * D.limb
		f.k = k; f.u = u; f.wide = wide; f.D = D
		local th, ar = 1.95 * wide, 1.42 * wide
		f.thW = th; f.arW = ar
		size(f.pelvis, D.hipx * 2 + th, 3.0, D.deep * 0.96, u)
		f.torsoH = D.sh + 0.9 - (D.hip + 1.2)
		size(f.torso, (D.shx * 2 - ar * 0.25) * fit.broad / fit.tall, f.torsoH, D.deep * (0.9 + 0.1 * wide), u)
		size(f.neck, 1.25, 1.25, 2.0, u)
		size(f.head, D.head, D.head, D.head, u)
		size(f.foreL, ar * 0.86, ar * 0.86, D.fore, u); size(f.foreR, ar * 0.86, ar * 0.86, D.fore, u)
		size(f.handL, 1.15, 0.75, D.hand, u); size(f.handR, 1.15, 0.75, D.hand, u)
		size(f.shinL, th * 0.76, th * 0.76, D.shin, u); size(f.shinR, th * 0.76, th * 0.76, D.shin, u)
		size(f.footL, 1.5, 1.15, D.foot, u); size(f.footR, 1.5, 1.15, D.foot, u)
		size(f.front, 1.7, f.torsoH * 0.62, 0.12, u); size(f.trim, D.shx * 1.5, 0.32, D.deep * 0.95, u); size(f.stripe, 0.34, f.torsoH * 0.8, 0.12, u)
		-- colours
		local legs = fit.legs
		f.pelvis.Color = legs; f.legL.Color = legs; f.legR.Color = legs
		f.shinL.Color = fit.knee and fit.skin or legs; f.shinR.Color = f.shinL.Color
		f.torso.Color = fit.suit; f.armL.Color = fit.sleeve; f.armR.Color = fit.sleeve
		f.foreL.Color = fit.short and fit.skin or fit.sleeve; f.foreR.Color = f.foreL.Color
		f.handL.Color = fit.skin; f.handR.Color = fit.skin; f.neck.Color = fit.skin; f.head.Color = fit.skin
		f.footL.Color = fit.shoe; f.footR.Color = fit.shoe
		local cloth = fit.wet and M.SmoothPlastic or M.Fabric
		f.torso.Material = cloth; f.armL.Material = cloth; f.armR.Material = cloth
		if fit.shirt then f.front.Color = fit.shirt end
		if fit.trim then f.trim.Color = fit.trim; f.stripe.Color = fit.trim end
		-- hair, and what is worn on the head
		local hs, hd = fit.hairStyle, D.head
		f.hair.Color = fit.acc.cap or fit.hair
		local grow = fit.acc.cap and 0.42 or (hs == "Buzzed" or hs == "BuzzedFemale") and 0.14 or 0.36
		size(f.hair, hd + grow, hd + grow, hd + grow, u)
		f.hairOff = fit.acc.cap and 0.42 or (hs == "Buzzed" or hs == "BuzzedFemale") and 0.16 or 0.34
		f.hairA.Color = fit.hair; f.hairB.Color = fit.hair
		f.hairA.Shape = Enum.PartType.Block; f.hairB.Shape = Enum.PartType.Block
		if fit.acc.cap then f.hairA.Color = fit.acc.cap; size(f.hairA, hd * 0.8, 0.22, 1.9, u)               -- the peak of a cap
		elseif hs == "Buns" then f.hairA.Shape = Enum.PartType.Ball; f.hairB.Shape = Enum.PartType.Ball; size(f.hairA, 1.5, 1.5, 1.5, u); size(f.hairB, 1.5, 1.5, 1.5, u)
		elseif hs == "Long" then size(f.hairA, hd * 0.92, 4.6, 0.9, u)                                       -- down the back
		elseif hs == "SimpleParted" then size(f.hairA, hd * 0.98, 0.5, hd * 0.7, u) end                      -- swept over the top
		f.hasA = fit.acc.cap ~= nil or hs == "Buns" or hs == "Long" or hs == "SimpleParted"; f.hasB = hs == "Buns" and not fit.acc.cap
		local a1, a2 = nil, nil
		if fit.acc.visor then a1 = "visor"; f.acc1.Color = fit.acc.visor; f.acc1.Material = M.Neon; size(f.acc1, hd * 0.98, 0.62, 0.8, u)
		elseif fit.acc.optics then a1 = "optics"; f.acc1.Color = fit.acc.optics; f.acc1.Material = M.Neon; size(f.acc1, hd * 0.78, 0.44, 0.5, u)
		elseif fit.acc.glasses then a1 = "glasses"; f.acc1.Color = fit.acc.glasses; f.acc1.Material = M.Glass; size(f.acc1, hd * 0.9, 0.66, 0.24, u) end
		if fit.acc.mask then a2 = "mask"; f.acc2.Color = fit.acc.mask; size(f.acc2, hd * 0.74, 1.15, 1.1, u) end
		f.a1 = a1; f.a2 = a2
		f.torch.Parent = f.torso
	end
	-- lod 0: everything. lod 1: far off — eight parts, limbs that do not bend.
	function Rig.setLod(f, lod)
		if f.lod == lod then return end
		f.lod = lod
		local D, u, fit = f.D, f.u, f.fit
		local near = lod == 0
		for i = f.far + 1, #f.parts do show(f, f.parts[i], near) end
		if near then
			show(f, f.front, fit.shirt ~= nil); show(f, f.trim, fit.trim ~= nil); show(f, f.stripe, fit.stripe == true)
			show(f, f.hairA, f.hasA); show(f, f.hairB, f.hasB); show(f, f.acc1, f.a1 ~= nil); show(f, f.acc2, f.a2 ~= nil)
		end
		local al, ll = near and D.upper or D.upper + D.fore + D.hand * 0.6, near and D.thigh or D.thigh + D.shin + 1
		size(f.armL, f.arW, f.arW, al, u); size(f.armR, f.arW, f.arW, al, u)
		size(f.legL, f.thW, f.thW, ll, u); size(f.legR, f.thW, f.thW, ll, u)
		if not near then for _, x in f.extra do if x.on then x.on = false; for _, p in x.parts do p.Transparency = 1 end end end end
	end

	-- Something small that goes with a body — a phone, a bag, a torch: its parts are made the first time it is wanted and
	-- kept with the figure; whatever is not asked for in a frame is put out of sight (Rig.tidy).
	function Rig.extra(f, name, build)
		local x = f.extra[name]
		if not x then
			x = { parts = {}, on = false }
			f.extra[name] = x
			build(function(a, b, c, color, mat, shape)
				local p = Draw.part(f.model, Vector3.new(a * f.u, b * f.u, c * f.u), CFrame.new(), color, mat, shape)
				p.Transparency = 1
				x.parts[#x.parts + 1] = p
				return p
			end)
		end
		if not x.on then x.on = true; for _, p in x.parts do p.Transparency = f.fade end end
		x.used = true
		return x.parts
	end
	function Rig.tidy(f)
		for _, x in f.extra do
			if x.on and not x.used then x.on = false; for _, p in x.parts do p.Transparency = 1 end end
			x.used = false
		end
	end
	-- a figure going back into the pool forgets who it was dressed as only when it is given to somebody else (Rig.skin);
	-- what it carried goes, since the next person's things may be another size or colour
	function Rig.strip(f)
		for _, x in f.extra do for _, p in x.parts do p:Destroy() end end
		f.extra = {}
	end

	-- ---------------------------------------------------------------- standing one up
	-- P says how: hipF, hipU, hipR (where the hips are), lean (bend forward at the waist), twist (turn of the shoulders
	-- against the hips, to the left), nod, hy (the head turned, to the right), feet lf*/rf* (ankles) with ltoe/rtoe (toes
	-- pointed down), hands lh*/rh* (wrists) with lp*/rp* (which way each elbow goes). It comes back with the chest
	-- (chF, chU, chR), where the wrists got to, and the way each forearm lies (ld*, rd*).
	local function arm(f, P, side, upper, fore, hand, sF, sU, sR, hF, hU, hR, pF, pU, pR, near)
		local D = f.D
		if not near then
			local dF, dU, dR = hF - sF, hU - sU, hR - sR
			local l = max(1e-4, sqrt(dF * dF + dU * dU + dR * dR))
			local n = (D.upper + D.fore + D.hand * 0.6) / l
			seg(upper, sF, sU, sR, sF + dF * n, sU + dU * n, sR + dR * n)
			return
		end
		local eF, eU, eR, wF, wU, wR = ik(sF, sU, sR, hF, hU, hR, D.upper, D.fore, pF, pU, pR)
		seg(upper, sF, sU, sR, eF, eU, eR)
		seg(fore, eF, eU, eR, wF, wU, wR)
		local dF, dU, dR = (wF - eF) / D.fore, (wU - eU) / D.fore, (wR - eR) / D.fore
		seg(hand, wF, wU, wR, wF + dF * D.hand, wU + dU * D.hand, wR + dR * D.hand)
		if side < 0 then P.lhF = wF; P.lhU = wU; P.lhR = wR; P.ldF = dF; P.ldU = dU; P.ldR = dR
		else P.rhF = wF; P.rhU = wU; P.rhR = wR; P.rdF = dF; P.rdU = dU; P.rdR = dR end
	end
	local function leg(f, side, thigh, shin, foot, hF, hU, hR, aF, aU, aR, toe, near)
		local D = f.D
		if not near then
			local dF, dU, dR = aF - hF, aU - D.ankle - hU, aR - hR
			local l = max(1e-4, sqrt(dF * dF + dU * dU + dR * dR))
			local n = (D.thigh + D.shin + 1) / l
			seg(thigh, hF, hU, hR, hF + dF * n, hU + dU * n, hR + dR * n)
			return
		end
		local kF, kU, kR, eF, eU, eR = ik(hF, hU, hR, aF, aU, aR, D.thigh, D.shin, 1, 0.2, side * 0.12)
		seg(thigh, hF, hU, hR, kF, kU, kR)
		seg(shin, kF, kU, kR, eF, eU, eR)
		local c, s = cos(toe), sin(toe)
		local bU = eU - D.ankle * 0.62
		seg(foot, eF - c * 1.1, bU + s * 1.1, eR, eF + c * (D.foot - 1.1), bU - s * (D.foot - 1.1), eR)
	end
	function Rig.pose(f, P)
		local D, near = f.D, f.lod == 0
		local pF, pU, pR = P.hipF, P.hipU, P.hipR
		local sl, cl = sin(P.lean), cos(P.lean)
		local ct, st = cos(P.twist), sin(P.twist)
		-- the trunk's own axes: up along the spine, its front, its right (turned by the twist)
		local cFf, cFu, cFr = cl * ct, -sl * ct, -st
		local cRf, cRu, cRr = cl * st, -sl * st, ct
		local function up(h) return pF + sl * (h - D.hip), pU + cl * (h - D.hip), pR end
		flat(f.pelvis, pF, pU + 0.1, pR)
		local tF, tU, tR = up((D.sh + 0.9 + D.hip + 1.2) / 2)
		box(f.torso, tF, tU, tR, cRf, cRu, cRr, sl, cl, 0)
		local chF, chU, chR = up(D.chest)
		P.chF = chF; P.chU = chU; P.chR = chR
		local shF, shU, shR = up(D.sh)
		P.shF = shF; P.shU = shU; P.shR = shR
		-- the head: on the neck, nodding, turned
		local nF, nU, nR = up(D.neck)
		local ln = P.lean + P.nod
		local hs, hc = sin(ln), cos(ln)
		local hF, hU, hR = nF + hs * (D.headC - D.neck), nU + hc * (D.headC - D.neck), nR
		local yc, ys = cos(P.hy), sin(P.hy)
		local fF, fU, fR = hc * yc, -hs * yc, ys          -- the way the face looks
		local rF, rU, rR = -hc * ys, hs * ys, yc          -- the head's right
		P.hdF = hF; P.hdU = hU; P.hdR = hR; P.fcF = fF; P.fcU = fU; P.fcR = fR
		box(f.head, hF, hU, hR, rF, rU, rR, hs, hc, 0)
		local ho = f.hairOff
		box(f.hair, hF - fF * ho + hs * ho * 0.8, hU - fU * ho + hc * ho * 0.8, hR - fR * ho, rF, rU, rR, hs, hc, 0)
		-- arms
		local lx, rx = D.shx * f.fit.broad / f.fit.tall, D.shx * f.fit.broad / f.fit.tall
		arm(f, P, -1, f.armL, f.foreL, f.handL, shF - cRf * lx, shU - cRu * lx, shR - cRr * lx, P.lhF, P.lhU, P.lhR, P.lpF, P.lpU, P.lpR, near)
		arm(f, P, 1, f.armR, f.foreR, f.handR, shF + cRf * rx, shU + cRu * rx, shR + cRr * rx, P.rhF, P.rhU, P.rhR, P.rpF, P.rpU, P.rpR, near)
		-- legs
		leg(f, -1, f.legL, f.shinL, f.footL, pF, pU, pR - D.hipx, P.lfF, P.lfU, P.lfR, P.ltoe, near)
		leg(f, 1, f.legR, f.shinR, f.footR, pF, pU, pR + D.hipx, P.rfF, P.rfU, P.rfR, P.rtoe, near)
		if not near then return end
		seg(f.neck, nF - sl * 0.9, nU - cl * 0.9, nR, nF + hs * 1.1, nU + hc * 1.1, nR)
		local fit = f.fit
		local half = D.deep * 0.5
		if f.vis[f.front] then local a, b, c = up(D.sh - f.torsoH * 0.36); box(f.front, a + cFf * half, b + cFu * half, c + cFr * half, cRf, cRu, cRr, sl, cl, 0) end
		if f.vis[f.trim] then local a, b, c = up(D.sh + 0.72); box(f.trim, a + cFf * 0.12, b + cFu * 0.12, c + cFr * 0.12, cRf, cRu, cRr, sl, cl, 0) end
		if f.vis[f.stripe] then local a, b, c = up(D.sh - f.torsoH * 0.42); box(f.stripe, a - cFf * half, b - cFu * half, c - cFr * half, cRf, cRu, cRr, sl, cl, 0) end
		local hd = D.head
		if f.vis[f.hairA] then
			if fit.acc.cap then box(f.hairA, hF + fF * (hd * 0.5 + 0.7) + hs * 0.5, hU + fU * (hd * 0.5 + 0.7) + hc * 0.5, hR + fR * (hd * 0.5 + 0.7), rF, rU, rR, hs, hc, 0)
			elseif fit.hairStyle == "Buns" then
				box(f.hairA, hF - fF * 0.7 + hs * hd * 0.52 - rF * 1.05, hU - fU * 0.7 + hc * hd * 0.52 - rU * 1.05, hR - fR * 0.7 - rR * 1.05, rF, rU, rR, hs, hc, 0)
				box(f.hairB, hF - fF * 0.7 + hs * hd * 0.52 + rF * 1.05, hU - fU * 0.7 + hc * hd * 0.52 + rU * 1.05, hR - fR * 0.7 + rR * 1.05, rF, rU, rR, hs, hc, 0)
			elseif fit.hairStyle == "Long" then box(f.hairA, hF - fF * (hd * 0.5 + 0.1) - hs * 1.9, hU - fU * (hd * 0.5 + 0.1) - hc * 1.9, hR - fR * (hd * 0.5 + 0.1), rF, rU, rR, hs, hc, 0)
			else box(f.hairA, hF - fF * 0.1 + hs * (hd * 0.5 + 0.05) + rF * 0.2, hU - fU * 0.1 + hc * (hd * 0.5 + 0.05) + rU * 0.2, hR - fR * 0.1 + rR * 0.2, rF, rU, rR, hs, hc, 0) end
		end
		if f.vis[f.acc1] then local o, e = hd * 0.5 - (f.a1 == "glasses" and 0.02 or 0.2), 0.3; box(f.acc1, hF + fF * o + hs * e, hU + fU * o + hc * e, hR + fR * o, rF, rU, rR, hs, hc, 0) end
		if f.vis[f.acc2] then local o, e = hd * 0.5 - 0.42, -0.85; box(f.acc2, hF + fF * o + hs * e, hU + fU * o + hc * e, hR + fR * o, rF, rU, rR, hs, hc, 0) end
	end

	return Rig
end
