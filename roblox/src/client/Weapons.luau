--!nolint
-- Weapons: the guns and the swords, bolted together from boxes and rods the way js/render.js models them (gunFine for the
-- ones in Tsubaki's hands, gunPlain for everybody else's, sword for the katana and the ōdachi).
-- A weapon is a "kit": a Model whose parts each know where they sit in the weapon's own space — a along the barrel from the
-- grip, b up, c to the right, in the web game's weapon units — so that the whole can be put in a hand with one CFrame
-- (the grip: looking along the barrel, top up). Some parts belong to a group that moves: the slide or bolt, the magazine,
-- the pump. `s` stretches a kit sideways: what is held up in front of the eye is drawn that way (see Viewmodel).
local Draw = require(script.Parent.Draw)
local hex = Draw.hex
local GunMesh = require(script.Parent.GunMesh)
GunMesh.start()
local M = Enum.Material

local W = {}
local ZERO = Vector3.new(0, 0, 0)
local ALONG = CFrame.Angles(0, math.pi / 2, 0) -- turns a cylinder's axis (its X) to point down the barrel (-Z)
local BLUED, BLACKED, BRIGHT = hex("#39495d"), hex("#151b25"), hex("#768699")
local CYBER_Y, CYBER_R, CYBER_C, CYBER_O = hex("#fcee0a"), hex("#e02238"), Color3.new(0.04, 0.92, 1), Color3.new(1, 0.44, 0.08)
local HOLE, POLY, WOODD = Color3.new(0.012, 0.012, 0.015), Color3.new(0.075, 0.08, 0.095), hex("#1a0c10")
local BLADE = hex("#d6dbe4")
W.CYBER_C, W.CYBER_R, W.CYBER_O = CYBER_C, CYBER_R, CYBER_O

-- where things are on each gun: the end of the barrel (bare, silenced, height), the sight, the ammunition display, the port
W.muzzles = { pistol = { 3.84, 6.72, 0.78 }, smg = { 5.98, 8.92, 0.58 }, shotgun = { 11.54, 11.54, 0.74 }, rifle = { 13.45, 16.58, 0.68 } }
W.sights = { pistol = { 0.58, 1.28 }, smg = { 0.90, 1.35 }, shotgun = { 1.30, 1.24 }, rifle = { 2.10, 1.62 } }
W.ports = { pistol = { 1.98, 0.88, 0.25 }, smg = { 2.25, 0.72, 0.34 }, shotgun = { 1.82, 0.64, 0.36 }, rifle = { 1.95, 0.72, 0.36 } }
W.foregrip = { smg = { 2.04, -0.78, 0 }, shotgun = { 6.0, 0.08, 0 }, rifle = { 4.8, 0.12, 0 } }
local ammoPanel = { pistol = { -0.49, 0.80 }, smg = { -1.18, 0.90 }, shotgun = { -0.92, 0.84 }, rifle = { -1.00, 0.90 } }

local function newKit(name, unit)
	local m = Instance.new("Model"); m.Name = name
	return { model = m, recs = {}, unit = unit, s = 0, shown = false, fadeTr = 0, groups = {} }
end
local function builder(kit)
	local color, mat, grp = BLUED, M.Metal, nil
	local B = {}
	local function add(shape, rec)
		local p = Draw.part(kit.model, Vector3.new(0.1, 0.1, 0.1), CFrame.new(), color, mat, shape)
		rec.p = p; rec.grp = grp
		kit.recs[#kit.recs + 1] = rec
		if grp then kit.groups[grp] = true end
		return rec
	end
	function B.col(c, glow) color = c; mat = (glow and glow > 0.3) and M.Neon or M.SmoothPlastic end
	function B.metal(c) color = c; mat = M.Metal end
	function B.group(g) grp = g end
	function B.part(a, b, la, lb, lc, c) return add(nil, { kind = "box", a = a, b = b, c = c or 0, la = la, lb = lb, lc = lc }) end
	function B.rod(a0, b0, a1, b1, r0, r1, c) return add("cyl", { kind = "rod", a0 = a0, b0 = b0, a1 = a1, b1 = b1, r = (r0 + (r1 or r0)) / 2, c = c or 0 }) end
	function B.bar(a0, b0, a1, b1, hw, ht, c) return add(nil, { kind = "bar", a0 = a0, b0 = b0, a1 = a1, b1 = b1, hw = hw, ht = ht, c = c or 0 }) end
	function B.orb(a, b, c, r) return add("ball", { kind = "orb", a = a, b = b, c = c or 0, r = r }) end
	return B
end
-- Work out every part's size and its place in the kit, stretched sideways by s.
local function stretch(kit, s)
	if kit.s == s then return end
	kit.s = s
	local u = kit.unit
	local us = u * s
	for _, r in kit.recs do
		local p = r.p
		if r.kind == "mesh" then
			p.Size = Vector3.new(r.size.X * us, r.size.Y * us, r.size.Z * u)
			r.cf = CFrame.new(r.centre.X * us, r.centre.Y * us, r.centre.Z * u)
		elseif r.kind == "box" then
			p.Size = Vector3.new(2 * r.lc * us, 2 * r.lb * us, 2 * r.la * u)
			r.cf = CFrame.new(r.c * us, r.b * us, -r.a * u)
		elseif r.kind == "orb" then
			p.Size = Vector3.new(2 * r.r * us, 2 * r.r * us, 2 * r.r * us)
			r.cf = CFrame.new(r.c * us, r.b * us, -r.a * u)
		else
			local da, db = (r.a1 - r.a0) * u, (r.b1 - r.b0) * us
			local len = math.max(0.01, math.sqrt(da * da + db * db))
			local at = CFrame.new(r.c * us, (r.b0 + r.b1) / 2 * us, -(r.a0 + r.a1) / 2 * u)
			local dir = (math.abs(db) < 1e-6 and da > 0) and nil or CFrame.lookAt(ZERO, Vector3.new(0, db, -da))
			if r.kind == "rod" then
				p.Size = Vector3.new(len, 2 * r.r * us, 2 * r.r * us)
				r.cf = dir and at * dir * ALONG or at * ALONG
			else
				p.Size = Vector3.new(2 * r.hw * us, 2 * r.ht * us, len)
				r.cf = dir and at * dir or at
			end
		end
	end
end
W.stretch = stretch
-- Put a kit in a hand. cf: the grip (looking down the barrel). moved: { slide = a, mag = b, pump = a } — how far each group has gone.
function W.place(kit, parent, cf, s, moved)
	if not kit.shown then kit.shown = true; kit.model.Parent = parent end
	stretch(kit, s or 1)
	local u = kit.unit
	for _, r in kit.recs do
		local g = r.grp
		if g and moved then
			local d = moved[g] or 0
			if d ~= 0 then
				if g == "mag" then r.p.CFrame = cf * CFrame.new(0, d * u * kit.s, 0) * r.cf else r.p.CFrame = cf * CFrame.new(0, 0, -d * u) * r.cf end
			else r.p.CFrame = cf * r.cf end
		else r.p.CFrame = cf * r.cf end
	end
end
function W.hide(kit) if kit.shown then kit.shown = false; kit.model.Parent = nil end end
function W.fade(kit, tr)
	if kit.fadeTr == tr then return end
	kit.fadeTr = tr
	for _, r in kit.recs do if not (r.grp == "hilt" and kit.hilt == false) then r.p.Transparency = tr end end
end
-- A point of the kit (a, b, c in its own units) out in the world, in studs.
function W.point(kit, cf, a, b, c)
	return (cf * CFrame.new((c or 0) * kit.unit * kit.s, b * kit.unit * kit.s, -a * kit.unit)).Position
end

-- ---------------------------------------------------------------- the guns in Tsubaki's hands
-- fp: the one held up in front of her eye has its stock folded away, or her own shoulder would hide it.
local function gunFine(B, id, sil, fp)
	local part, rod, bar, col, metal, orb = B.part, B.rod, B.bar, B.col, B.metal, B.orb
	if id == "pistol" then -- an angular tech-pistol
		B.group("slide")
		metal(BLUED); part(1.65, 0.78, 1.95, 0.27, 0.23); metal(BRIGHT); part(1.65, 1.04, 1.85, 0.045, 0.16) -- angular slide
		metal(BLACKED); part(0.14, 0.78, 0.3, 0.22, 0.245)                                                   -- rear slide serrations
		col(HOLE); part(1.95, 0.9, 0.42, 0.13, 0.1, 0.145)                                                   -- ejection port
		metal(BLACKED); part(0.45, 1.11, 0.38, 0.04, 0.18); part(0.45, 1.26, 0.08, 0.16, 0.19); part(3.2, 1.12, 0.09, 0.06, 0.04) -- reflex sight housing, front post
		B.group(nil)
		col(CYBER_C, 2.2); part(2.15, 0.69, 0.68, 0.014, 0.257)                                              -- glowing charge rails
		col(CYBER_R); part(0.55, 0.78, 0.24, 0.09, 0.256)                                                    -- manufacturer's badge
		metal(BRIGHT); rod(3.45, 0.8, 3.76, 0.8, 0.15)
		metal(BLACKED); part(1.25, 0.37, 1.55, 0.16, 0.23); part(2.55, 0.28, 0.82, 0.12, 0.21)               -- frame and underbarrel shroud
		bar(0.1, 0.25, -0.42, -1.45, 0.21, 0.4)                                                              -- raked grip
		col(POLY); bar(0.02, 0.02, -0.36, -1.22, 0.235, 0.29)                                                -- grip scales
		metal(BLACKED); part(-0.36, 0.42, 0.22, 0.07, 0.15)
		part(0.85, -0.44, 0.52, 0.05, 0.07); bar(1.36, -0.44, 1.48, 0.22, 0.07, 0.05)                        -- trigger guard
		metal(BRIGHT); bar(0.78, 0.18, 0.7, -0.2, 0.045, 0.05)                                               -- trigger
		B.group("mag"); metal(BLACKED); part(-0.44, -1.52, 0.46, 0.06, 0.2); metal(BLUED); bar(0.02, 0.1, -0.4, -1.4, 0.15, 0.26); B.group(nil)
		if sil then -- a square-section suppressor with a glowing lock ring
			metal(BLACKED); part(5.1, 0.76, 1.55, 0.32, 0.26)
			metal(BLUED); part(3.65, 0.76, 0.12, 0.35, 0.29); part(6.55, 0.76, 0.1, 0.35, 0.29)
			col(CYBER_C, 2.0); part(3.84, 0.76, 0.04, 0.34, 0.28)
		end
	elseif id == "smg" then -- a smart-tech SMG
		metal(BLUED); part(1.6, 0.55, 2.65, 0.42, 0.30); metal(BLACKED); part(1.6, 1.0, 2.35, 0.05, 0.14)
		part(1.5, 1.075, 2.1, 0.035, 0.13)                                                                   -- the rail along the top
		col(CYBER_Y); part(0.7, 0.62, 0.55, 0.08, 0.33)                                                      -- hazard yellow side plate
		col(CYBER_C, 2.4); part(2.9, 0.41, 0.83, 0.016, 0.328)                                               -- glowing rails
		col(HOLE); part(2.2, 0.7, 0.5, 0.14, 0.1, 0.2)
		B.group("slide"); metal(BLUED); part(2.9, 0.72, 0.16, 0.07, 0.12, 0.36); B.group(nil)                -- charging handle
		metal(BLACKED); part(4.85, 0.55, 0.75, 0.32, 0.26); metal(BRIGHT); rod(5.5, 0.55, 5.95, 0.55, 0.14)
		metal(BLACKED); bar(0.1, 0.2, -0.38, -1.35, 0.2, 0.36)
		B.group("mag"); bar(1.95, 0.2, 2.1, -2.2, 0.17, 0.3); part(2.1, -2.26, 0.34, 0.05, 0.19)
		metal(BLUED); bar(1.88, -0.08, 2.0, -1.98, 0.18, 0.075); B.group(nil)                                -- magazine charge indicator
		metal(BLACKED); part(0.9, -0.42, 0.5, 0.05, 0.07); bar(1.4, -0.42, 1.5, 0.15, 0.07, 0.05); metal(BRIGHT); bar(0.82, 0.14, 0.75, -0.2, 0.045, 0.05)
		if fp then -- the stock folded, below the display at the back
			metal(BLACKED); part(-1.12, 0.48, 0.16, 0.29, 0.24)
			metal(BLUED); part(-0.46, 0.4, 0.82, 0.05, 0.33)
		else
			metal(BLUED); rod(-1, 0.8, -3.7, 0.62, 0.09); rod(-1, 0.3, -3.7, 0.0, 0.09); metal(BLACKED); part(-3.8, 0.3, 0.12, 0.62, 0.24)
		end
		metal(BLACKED); part(0.9, 1.14, 0.5, 0.05, 0.2); part(0.9, 1.32, 0.1, 0.18, 0.21)                    -- reflex sight frame
		if sil then metal(BLACKED); part(7.3, 0.55, 1.6, 0.35, 0.3); col(CYBER_C, 2.0); part(5.85, 0.55, 0.05, 0.37, 0.32) end
	elseif id == "shotgun" then -- a tactical shotgun: matte composite and thermal vents
		metal(BLUED); part(1.4, 0.52, 2.2, 0.48, 0.32); rod(3.2, 0.74, 11.5, 0.74, 0.23); rod(3.2, 0.28, 10.0, 0.28, 0.21)
		metal(BLACKED); part(7.0, 0.74, 3.4, 0.26, 0.26)                                                     -- barrel heat shroud
		col(HOLE); part(6.7, 0.74, 2.5, 0.05, 0.275)                                                         -- thermal vents
		col(CYBER_Y); part(1.0, 0.55, 0.32, 0.07, 0.345)                                                     -- hazard yellow receiver plate
		metal(BLACKED); rod(9.85, 0.28, 10.15, 0.28, 0.24); part(9.5, 0.5, 0.14, 0.52, 0.28)
		col(HOLE); part(1.6, 0.6, 0.6, 0.16, 0.1, 0.21)
		B.group("pump"); metal(BLACKED); part(6.5, 0.24, 1.6, 0.24, 0.36)                                    -- pump grip, ribbed
		metal(BLUED); part(5.45, 0.24, 0.07, 0.26, 0.38); part(6.45, 0.24, 0.07, 0.26, 0.38); part(7.45, 0.24, 0.07, 0.26, 0.38); B.group(nil)
		metal(BLACKED); bar(-0.2, 0.1, -1.0, -0.75, 0.24, 0.32)
		if not fp then part(-2.6, 0.15, 2.2, 0.34, 0.24); part(-4.85, -0.1, 0.18, 0.65, 0.28) end            -- skeletal stock
		part(0.8, -0.3, 0.5, 0.05, 0.07); bar(1.3, -0.3, 1.38, 0.05, 0.07, 0.05); metal(BRIGHT); bar(0.72, 0.03, 0.66, -0.2, 0.045, 0.05)
		metal(BLACKED); part(1.3, 1.02, 0.45, 0.05, 0.2); part(1.3, 1.2, 0.1, 0.18, 0.21)                    -- open reflex sight
		col(CYBER_O, 1.7); part(7.05, 0.92, 2.45, 0.014, 0.31)
	else -- a precision rifle
		metal(BLACKED); part(3.8, 0.32, 4.9, 0.34, 0.32); bar(-0.1, 0.0, -0.9, -0.75, 0.24, 0.32)
		if not fp then part(-2.6, 0.18, 2.3, 0.36, 0.26); part(-2.7, 0.62, 1.1, 0.14, 0.26); metal(BLUED); part(-4.95, -0.05, 0.18, 0.68, 0.28) end
		col(CYBER_R); part(1.4, 0.42, 0.7, 0.06, 0.345)                                                      -- crimson chassis plate
		metal(BLUED); part(1.2, 0.66, 2.0, 0.38, 0.30); part(8.4, 0.66, 4.7, 0.24, 0.20)                     -- barrel shroud
		metal(BRIGHT); rod(8.3, 0.66, 13.13, 0.66, 0.29, 0.16)                                               -- charge rails
		B.group("slide"); metal(BRIGHT); bar(0.3, 0.72, 0.15, 0.4, 0.07, 0.07, 0.54); orb(0.15, 0.4, 0.8, 0.15); B.group(nil) -- the bolt handle
		metal(BLACKED); part(1.1, -0.1, 0.55, 0.05, 0.07); bar(1.6, -0.1, 1.7, 0.1, 0.07, 0.05); metal(BRIGHT); bar(1.0, 0.2, 0.94, -0.03, 0.045, 0.05)
		B.group("mag"); metal(BLACKED); part(2.65, -0.57, 0.61, 0.62, 0.23); metal(BLUED); part(2.65, -1.19, 0.65, 0.07, 0.25); B.group(nil)
		-- the scope: a tube that widens towards the muzzle, open through the middle so that it frames the target
		local h = W.sights.rifle[2]
		metal(BLACKED)
		part(1.6, h + 0.38, 1.9, 0.045, 0.42); part(1.6, h - 0.38, 1.9, 0.045, 0.42); part(1.6, h, 1.9, 0.4, 0.045, 0.38); part(1.6, h, 1.9, 0.4, 0.045, -0.38)
		col(CYBER_C, 1.35); part(3.52, h + 0.43, 0.03, 0.03, 0.45); part(3.52, h - 0.43, 0.03, 0.03, 0.45)
		metal(BLACKED); part(4.15, h + 0.48, 0.65, 0.05, 0.53); part(4.15, h - 0.48, 0.65, 0.05, 0.53); part(4.15, h, 0.65, 0.48, 0.05, 0.48); part(4.15, h, 0.65, 0.48, 0.05, -0.48)
		part(1.3, 1.19, 0.18, 0.16, 0.18); part(3.1, 1.19, 0.18, 0.16, 0.18)
		col(CYBER_C, 1.7); part(7.05, 0.92, 2.45, 0.014, 0.255)
		if sil then metal(BLACKED); part(14.8, 0.66, 1.7, 0.32, 0.26); col(CYBER_C, 2.0); part(13.25, 0.66, 0.05, 0.34, 0.28) end
	end
	-- the muzzle, when nothing is screwed onto it
	local pistol, compact = id == "pistol", id == "smg"
	if not sil then
		local mz = W.muzzles[id]
		local r = pistol and 0.16 or compact and 0.21 or 0.265
		metal(BLUED); rod(mz[1] - 0.54, mz[3], mz[1] - 0.1, mz[3], r * 1.22, r)
		col(HOLE); rod(mz[1] - 0.1, mz[3], mz[1], mz[3], r * 0.68)
	end
	if not pistol and not compact then metal(BLACKED); part(-1.02, 0.38, 0.27, 0.28, 0.29) end -- the butt of the receiver
	-- the housing of the display at the back
	local ap = ammoPanel[id]
	col(HOLE); part(ap[1] + 0.072, ap[2], 0.065, 0.089, 0.218)
end
local function gunPlain(B, id, sil)
	local part, rod, col = B.part, B.rod, B.col
	if id == "pistol" then
		col(BLUED); part(1.6, 0.75, 1.9, 0.3, 0.24); col(BLACKED); part(1.2, 0.32, 1.45, 0.2, 0.22); part(-0.15, -0.55, 0.42, 0.85, 0.22); part(0.8, -0.1, 0.42, 0.06, 0.1)
		if sil then rod(3.5, 0.75, 6.3, 0.75, 0.34) end
	elseif id == "smg" then
		col(BLACKED); part(1.6, 0.55, 2.6, 0.42, 0.3); part(-0.1, -0.55, 0.38, 0.8, 0.22); part(1.9, -1.25, 0.36, 1.3, 0.22); part(2.6, 1.05, 0.5, 0.1, 0.08)
		col(BLUED); rod(4.2, 0.6, 5.6, 0.6, 0.17); rod(-1, 0.6, -3.6, 0.3, 0.2); part(-3.7, 0.1, 0.15, 0.6, 0.25)
		if sil then col(BLACKED); rod(5.6, 0.6, 8.8, 0.6, 0.37) end
	elseif id == "shotgun" then
		col(BLUED); part(1.2, 0.5, 2, 0.45, 0.3); rod(3.2, 0.72, 11.5, 0.72, 0.22); rod(3.2, 0.26, 9.8, 0.26, 0.2)
		col(BLACKED); part(6.4, 0.2, 1.5, 0.33, 0.35); rod(-0.8, 0.4, -4.8, -0.5, 0.42, 0.56); part(-0.2, -0.45, 0.35, 0.6, 0.22)
	else
		col(BLACKED); part(3.4, 0.25, 4.6, 0.3, 0.3); rod(-0.6, 0.35, -4.9, -0.45, 0.4, 0.56)
		col(BLUED); part(1, 0.62, 1.8, 0.36, 0.28); rod(2, 0.66, 13, 0.66, 0.17); part(0.6, 0.75, 0.15, 0.12, 0.5)
		col(BLACKED); rod(0.2, 1.36, 4.4, 1.36, 0.3); part(1, 1.02, 0.25, 0.1, 0.12); part(3.4, 1.02, 0.25, 0.1, 0.12)
		if sil then rod(13, 0.66, 16.4, 0.66, 0.34) end
	end
	local sg = W.sights[id]
	if id ~= "rifle" then col(BLACKED); part(sg[1], sg[2] - 0.06, 0.14, 0.16, 0.15) end
	local long = id == "rifle" or id == "shotgun"
	if long then col(BLUED); part(6.4, 0.72, 2.9, 0.24, 0.25) end
	col(id == "shotgun" and CYBER_O or CYBER_C, 1.1)
	part(long and 6.4 or 2.55, long and 0.78 or 0.68, long and 1.8 or 0.68, 0.026, long and 0.27 or id == "smg" and 0.31 or 0.25)
end

-- Has more of a gun's own model been built since this kit was made? (They are built in the background: a gun drawn in
-- the first seconds is made from blocks, and is made again once its model is there.)
function W.stale(kit, id) local r = GunMesh.ready[id]; return r ~= nil and kit.sculptN ~= nil and #r > kit.sculptN end
function W.scrap(kit) W.hide(kit); kit.model:Destroy() end
-- A gun. fine: the one modelled in full, with its moving parts, its ammunition display and the dot in its sight.
function W.gun(id, sil, fine, fp, unit)
	local kit = newKit(id, unit)
	local B = builder(kit)
	kit.id = id; kit.sil = sil
	local mz = W.muzzles[id]
	kit.muzzle = { sil and mz[2] or mz[1], mz[3], 0 }
	local sculpted = fine and GunMesh.ready[id]
	kit.sculptN = sculpted and #sculpted or 0
	if sculpted then -- the original's own model (see GunMesh); its parts are the groups that move
		for _, m in sculpted do
			if m.name ~= "sil" or sil then
				local p = m.template:Clone(); p.Parent = kit.model
				local grp = (m.name == "slide" or m.name == "mag" or m.name == "pump") and m.name or nil
				kit.recs[#kit.recs + 1] = { kind = "mesh", p = p, grp = grp, size = m.size, centre = m.centre }
				if grp then kit.groups[grp] = true end
			end
		end
	end
	if fine then
		if not sculpted then gunFine(B, id, sil, fp) end
		local ap, sg = ammoPanel[id], W.sights[id]
		B.col(CYBER_C, 2); kit.ammo = B.part(ap[1] - 0.005, ap[2], 0.012, 0.05, 0.17).p   -- how full the magazine is, read from behind
		B.col(CYBER_R, 2); kit.dot = B.orb(sg[1], sg[2], 0, id == "rifle" and 0.03 or 0.035).p -- the dot in the sight
	else gunPlain(B, id, sil) end
	stretch(kit, 1)
	return kit
end
-- The display on the back of a gun and the dot in its sight: frac = how full the magazine is.
function W.readout(kit, frac, aiming)
	if not kit.ammo then return end
	local c = frac <= 0.25 and CYBER_R or frac <= 0.5 and CYBER_O or CYBER_C
	if kit.ammoCol ~= c then kit.ammoCol = c; kit.ammo.Color = c end
	if kit.dotAim ~= aiming then kit.dotAim = aiming; kit.dot.Color = aiming and CYBER_C or CYBER_R end
end
-- How far the slide (or bolt), the magazine and the pump have moved: sa = seconds since this gun was fired, ru = how far
-- through a reload it is (nil if it is not being reloaded), empty = nothing in the magazine.
local moved = { slide = 0, mag = 0, pump = 0 }
local function ease(u) return u * u * (3 - 2 * u) end
function W.pump(id, sa)
	if id ~= "shotgun" or sa <= 0.2 or sa >= 0.56 then return 0 end
	return -1.55 * math.sin(math.pi * ((sa - 0.2) / 0.36)) ^ 1.35
end
function W.action(id, sa, ru, empty)
	local slide, mag, pump = 0, 0, W.pump(id, sa)
	if id == "pistol" then
		if sa >= 0 and sa < 0.12 then slide = sa < 0.025 and -0.95 * (sa / 0.025) or -0.95 * (1 - (sa - 0.025) / 0.095) end
		if empty and not ru then slide = math.min(slide, -0.92) end -- the slide locks open when it is empty
	elseif id == "smg" then
		if sa >= 0 and sa < 0.075 then slide = -0.68 * math.sin(math.pi * (sa / 0.075)) end
	elseif id == "rifle" then
		if sa > 0.28 and sa < 0.68 then slide = -0.85 * math.sin(math.pi * ((sa - 0.28) / 0.4)) end
	end
	if ru and id ~= "shotgun" and ru > 0.08 and ru < 0.86 then
		mag = ru < 0.44 and -2.35 * ease((ru - 0.08) / 0.36) or ru < 0.58 and -2.35 or -2.35 * (1 - ease((ru - 0.58) / 0.28))
	end
	moved.slide = slide; moved.mag = mag; moved.pump = pump
	return moved
end

-- ---------------------------------------------------------------- the swords
-- A thermal katana: wrapped hilt, guard, a glowing emitter collar, and a curved blade with a superheated cutting edge.
-- len: the blade's length in weapon units. The steel reddens after a cut (W.blood).
function W.sword(len, unit)
	local kit = newKit("blade", unit)
	local B = builder(kit)
	kit.len = len; kit.steel = {}
	local GOLD, IRON, SILK, RAY = hex("#c9a24a"), hex("#1b1c22"), hex("#16090c"), hex("#e9e2d0")
	-- the hilt: a pommel cap, ray-skin showing in diamonds through the silk wrap, a collar
	B.metal(GOLD); B.rod(-3.62, 0, -3.3, 0, 0.33)
	B.col(RAY); B.rod(-3.3, 0, 0.82, 0, 0.25)
	for i = 0, 7 do
		local a = -3.22 + i * 0.5
		B.col(SILK); B.rod(a, 0, a + 0.3, 0, 0.3)
	end
	B.metal(GOLD); B.rod(-1.5, 0, -1.2, 0, 0.315) -- (the menuki, under the wrap)
	B.metal(GOLD); B.rod(0.82, 0, 1.0, 0, 0.33)
	-- the guard: a dark iron disc with a bright rim line, and a washer either side
	B.metal(GOLD); B.rod(0.98, 0, 1.03, 0, 0.5)
	B.metal(IRON); B.rod(1.03, 0, 1.17, 0, 1.0)
	B.metal(GOLD); B.rod(1.17, 0, 1.22, 0, 0.5)
	-- the collar that seats the blade, glowing: this is where the edge is heated from
	B.metal(GOLD); B.bar(1.22, 0.02, 1.72, 0.02, 0.115, 0.3)
	B.col(Color3.new(1, 0.4, 0.08), 1.6); B.bar(1.4, -0.2, 1.72, -0.2, 0.12, 0.07)
	-- the blade: curved, thick at the back and tapering to a point, a dark flat above the ridge, a polished face
	-- below it, and a thin hot line along the very edge
	local N = 12
	local function rise(t) return 0.62 * t * t end
	for i = 0, N - 1 do
		local t0, t1 = i / N, (i + 1) / N
		local t = (t0 + t1) / 2
		local tip = math.max(0, (t - 0.86) / 0.14) -- the last of it narrows to the point
		local wd = (0.46 - t * 0.1) * (1 - 0.7 * tip)
		local lift = wd * 0 + (0.46 - t * 0.1) * 0.7 * tip * 0.5 -- (the point comes up to the back, as a katana's does)
		local a0, a1 = 1.72 + len * t0 - 0.06, 1.72 + len * t1 + 0.06
		local y0, y1 = rise(t0) + lift, rise(t1) + lift
		B.metal(hex("#8f97a6")); B.bar(a0, y0 + wd * 0.62, a1, y1 + wd * 0.62, 0.105 * (1 - 0.5 * tip), wd * 0.38) -- the back and the flat
		B.metal(BLADE)
		local face = B.bar(a0, y0 - wd * 0.1, a1, y1 - wd * 0.1, 0.075 * (1 - 0.4 * tip), wd * 0.5).p -- the polished face
		face.Reflectance = 0.35
		kit.steel[#kit.steel + 1] = face
		B.col(Color3.new(1, 0.5 + 0.25 * (1 - t), 0.2), 1.4); B.bar(a0, y0 - wd * 0.66, a1, y1 - wd * 0.66, 0.03, wd * 0.09) -- the edge
	end
	stretch(kit, 1)
	return kit
end
function W.blood(kit, blood)
	blood = math.floor(blood * 12 + 0.5) / 12
	if kit.bloodNow == blood then return end
	kit.bloodNow = blood
	local c = Color3.new(BLADE.R * (1 - 0.55 * blood) + 0.3 * blood, BLADE.G * (1 - 0.85 * blood), BLADE.B * (1 - 0.82 * blood))
	for _, p in kit.steel do p.Color = c end
end
-- Her scabbard, at the hip: the grip is its mouth and it points back and down. hilt: the sword is in it.
function W.scabbard(len, unit)
	local kit = newKit("scabbard", unit)
	local B = builder(kit)
	B.metal(BLACKED); B.rod(0, 0, len + 1.4, 0.2, 0.34, 0.27)
	B.col(hex("#d9b25f")); B.rod(len + 1.2, 0.2, len + 1.6, 0.22, 0.3)
	B.col(CYBER_R); B.rod(1.6, 0, 2.2, 0, 0.4)
	B.group("hilt"); B.col(hex("#2a1014")); B.rod(-4.4, 0, 0, 0, 0.28); B.col(hex("#d9b25f")); B.rod(-0.25, 0, 0, 0, 0.8); B.group(nil)
	stretch(kit, 1)
	kit.hilt = true
	return kit
end
function W.setHilt(kit, on)
	if kit.hilt == on then return end
	kit.hilt = on
	for _, r in kit.recs do if r.grp == "hilt" then r.p.Transparency = on and kit.fadeTr or 1 end end
end

return W
