--!nolint
-- CarView: the cars — parked, in traffic, the police, and whichever one Tsubaki is driving (js/models.js for their shapes,
-- js/render.js car() for what they do). Each type has its own body: the kei's tall box, the sedan's three, the low wedge of
-- the sports car with its louvres and wing, the truck's cab and load bed; taxis carry a roof pod and the police a light bar
-- and a push bumper. The body leans as it brakes and corners, the wheels turn and steer, the lamps are switched by what the
-- car is doing, the wipers go, and somebody sits at the wheel. A wreck is dark and smokes.
-- A car near the camera is drawn in full; one further off is a dozen parts. Seen from the driving seat (U), the car you are
-- in grows a dashboard, a wheel that turns, and your hands on it.
local Draw = require(script.Parent.Draw)
local S, hex = Draw.S, Draw.hex
local M = Enum.Material
local PI = math.pi
local sin, cos, abs, min, max, clamp, floor = math.sin, math.cos, math.abs, math.min, math.max, math.clamp, math.floor

return function(G)
	local folder = Instance.new("Folder"); folder.Name = "Cars"; folder.Parent = workspace
	local HS = G.HS
	local RANGE = 1500
	local NEAR, NEAR_OUT = 520, 580
	local GLASS, TRIM, TYRE, HUB, CHROME, BLACK, PLATE, BED = hex("#080d16"), hex("#111318"), hex("#0a0b0e"), hex("#7f8896"), hex("#b8c4d4"), hex("#06070a"), hex("#e8df9a"), hex("#3f444d")
	local AMBER, WHITE, REDL, HAZARD, CYANL = hex("#ff9a1c"), hex("#dff6ff"), hex("#ff1438"), hex("#fcee0a"), hex("#5ef2ff")
	local HEADOFF, TAILDIM, TAILOFF = hex("#3a3d42"), Color3.fromRGB(120, 10, 24), Color3.fromRGB(40, 6, 10)
	local NEONS = {}
	for i, c in G.neonPalette do NEONS[i] = Draw.rgbs(c) end
	local views = {}
	local stamp = 0
	local sirens = 0 -- police cars with their lights going, near her: the more there are, the less each one throws

	-- ---------------------------------------------------------------- what each type is, in the web game's units (x forward, y up, z right)
	local infos = {}
	local function infoOf(c)
		local I = infos[c.type]
		if I then return I end
		local L, hw = c.t.len * 1.16, c.t.wid / 2 * 1.1
		local x0, x1 = -L / 2, L / 2
		local ty = c.type
		if ty == "sports" then
			I = { yb = 2.8, r = 4.1, roof = 17.3, cab = -0.09 * L, nose = 7.0, ww = 3.4, rear = 0.74, axles = { 0.31 * L, -0.31 * L }, twin = true, pipe = { x0 + 0.3, 4.1, hw * 0.48 },
				shell = { { x0, 5.0, 12.0, 0.86 }, { x0 + 3.0, 2.8, 13.5, 1.04 }, { -0.28 * L, 2.8, 13.0, 1.05 }, { 0.10 * L, 2.8, 11.9, 1.0 }, { x1 - 9, 2.8, 10.6, 1.01 }, { x1 - 3.6, 2.8, 9.0, 0.98 }, { x1, 4.0, 7.0, 0.86 } },
				c = { -0.42 * L, -0.15 * L, -0.02 * L, 0.13 * L, 12.2, 17.1, hw - 1.25, hw - 3.5, 1 }, mids = {}, mirror = 0.11 * L, split = true }
		elseif ty == "kei" then
			I = { yb = 3.3, r = 3.5, roof = 24.6, cab = -0.08 * L, nose = 9.4, ww = 2.6, rear = 0, axles = { 0.31 * L, -0.31 * L }, pipe = { x0 + 0.3, 4.4, hw * 0.5 }, lower = TRIM,
				shell = { { x0, 5.2, 13.4, 0.88 }, { x0 + 2.4, 3.3, 14.2, 1.0 }, { 0.3 * L, 3.3, 13.8, 1.0 }, { x1 - 3.4, 3.3, 12.0, 0.98 }, { x1, 4.6, 9.8, 0.88 } },
				c = { x0 + 0.6, x0 + 2.2, 0.19 * L, 0.36 * L, 13.7, 24.4, hw - 0.65, hw - 1.9, 2 }, mids = { -0.14 * L }, mirror = 0.32 * L }
		elseif ty == "truck" then
			local cx = 0.12 * L
			I = { yb = 3.6, r = 3.5, roof = 27.2, cab = 0.26 * L, nose = 10.6, ww = 2.6, rear = 0, axles = { 0.33 * L, -0.3 * L }, pipe = { x0 + 4, 3.6, hw * 0.6 }, cx = cx,
				shell = { { cx, 3.6, 14.6, 1 }, { x1 - 1.6, 3.6, 14.3, 1 }, { x1, 4.9, 11.2, 0.92 } },
				c = { cx + 0.2, cx + 1.2, 0.39 * L, x1 - 1.3, 14.5, 26.8, hw - 0.6, hw - 1.7, 1 }, mids = {}, mirror = x1 - 4 }
		else -- sedan, taxi, police
			I = { yb = 3.2, r = 4, roof = 20.3, cab = -0.06 * L, nose = 9.2, ww = 3, rear = 0, axles = { 0.31 * L, -0.31 * L }, pipe = { x0 + 0.3, 4.5, hw * 0.52 },
				shell = { { x0, 4.4, 13.2, 0.9 }, { x0 + 3.2, 3.2, 14.3, 1.0 }, { 0.18 * L, 3.2, 13.9, 1.0 }, { x1 - 7, 3.2, 12.7, 1.0 }, { x1 - 2.8, 3.3, 11.4, 0.97 }, { x1, 4.4, 9.6, 0.88 } },
				c = { -0.33 * L, -0.18 * L, 0.05 * L, 0.20 * L, 13.9, 20.1, hw - 0.85, hw - 3.0, 2 }, mids = { -0.05 * L }, mirror = 0.18 * L }
		end
		I.len = L; I.hw = hw; I.x0 = x0; I.x1 = x1
		local k = I.c
		I.ws = { xb = k[4] - 0.25, yb = k[5] + 0.1, xt = k[3], yt = k[6] - 0.5, w = k[7] * 0.92 }
		-- where the driver's eye is (the seat is on the right, as cars here are), and the dashboard in front of it
		local xh = max(k[2] + (k[9] > 1 and 0.7 or 0.42) * (k[3] - k[2]), k[4] - 11.5)
		I.seat = { xh + 0.4, k[5] + min((k[6] - k[5]) * 0.55, 4.6) + 0.4, k[7] * 0.94 * 0.52 }
		I.bonnet = { k[4] + 3, k[5] + 3.4, 0 }
		infos[c.type] = I
		return I
	end
	-- Where the camera goes in a car: the driver's seat, or the foot of the windscreen. (along, height, across)
	G.carSeat = function(c, seat)
		local I = infoOf(c)
		local q = seat and I.seat or I.bonnet
		return q[1], q[2], q[3]
	end

	-- ---------------------------------------------------------------- building one
	-- The model is built about its own origin on the road under the middle of the car, nose towards -Z, then moved as one.
	local function build(c, near)
		local I = infoOf(c)
		local L, hw, x0, x1 = I.len, I.hw, I.x0, I.x1
		local m = Instance.new("Model"); m.Name = c.t.name
		local K = { model = m, paint = {}, heads = {}, tails = {}, near = near, I = I }
		local col = hex(c.col)
		local function at(x, y, z) return CFrame.new(z * S, y * S, -x * S) end
		local function box(xa, xb, ya, yb, za, zb, color, mat, shape)
			return Draw.part(m, Vector3.new(max(0.02, (zb - za) * S), max(0.02, (yb - ya) * S), max(0.02, (xb - xa) * S)), at((xa + xb) / 2, (ya + yb) / 2, (za + zb) / 2), color, mat, shape)
		end
		local function painted(p) p.Reflectance = 0.14; K.paint[#K.paint + 1] = p; return p end
		-- a wedge between xa and xb, as wide as za..zb, standing on ya: tall (yb) at the back when fall > 0, at the front when fall < 0
		local function wedge(xa, xb, ya, yb, za, zb, fall, color, mat)
			local p = Draw.part(m, Vector3.new((zb - za) * S, max(0.02, (yb - ya) * S), (xb - xa) * S), at((xa + xb) / 2, (ya + yb) / 2, (za + zb) / 2) * CFrame.Angles(0, fall > 0 and 0 or PI, 0), color, mat, "wedge")
			return p
		end
		local root = box(-0.1, 0.1, 0, 0.2, -0.1, 0.1, BLACK); root.Transparency = 1
		m.PrimaryPart = root
		K.root = root
		local kc = I.c
		local xrb, xrt, xft, xfb, cyb, cyt, wb, wt = kc[1], kc[2], kc[3], kc[4], kc[5], kc[6], kc[7], kc[8]
		local nose = I.shell[#I.shell]
		local tail = I.shell[1]
		local tailX, tailY, tailW = x0, tail[3], hw * tail[4]
		local noseY, noseW = nose[3], hw * nose[4]
		if c.type == "truck" then tailY = 9.6; tailW = hw end

		if not near then -- far off: the body, the glass, the roof, lamps and four wheels
			local yt = 0
			for _, st in I.shell do yt += st[3] end
			yt /= #I.shell
			if c.type == "truck" then
				painted(box(I.cx, x1, I.yb, 14.4, -hw, hw, col)); box(x0, I.cx, 4, 14.4, -hw, hw, BED, M.Metal)
			else painted(box(x0, x1, I.yb, yt, -hw, hw, col)).CastShadow = true end
			box(xrb + (xrt - xrb) * 0.5, xfb - (xfb - xft) * 0.5, cyb, cyt - 0.6, -wb, wb, GLASS, M.Glass).Reflectance = 0.25
			painted(box(xrt, xft, cyt - 0.6, cyt + 0.1, -wt - 0.4, wt + 0.4, col))
			for _, ax in I.axles do for sd = -1, 1, 2 do box(ax - I.r, ax + I.r, 0, I.r * 2, sd * (hw + 0.4) - I.ww / 2 - (sd > 0 and I.ww / 2 or -I.ww / 2), sd * (hw + 0.4) + I.ww / 2 - (sd > 0 and I.ww / 2 or -I.ww / 2), TYRE) end end
			K.heads[1] = box(x1 - 0.1, x1 + 0.12, noseY - 1.6, noseY - 0.8, -noseW * 0.94, noseW * 0.94, HEADOFF)
			K.tails[1] = box(tailX - 0.12, tailX + 0.1, tailY - 1.6, tailY - 0.8, -tailW * 0.94, tailW * 0.94, TAILOFF)
			if c.type == "police" then
				K.barL = box(I.cab - 1.5, I.cab + 1.5, I.roof + 0.4, I.roof + 1.5, -7.8, -0.2, Color3.fromRGB(60, 10, 14))
				K.barR = box(I.cab - 1.5, I.cab + 1.5, I.roof + 0.4, I.roof + 1.5, 0.2, 7.8, Color3.fromRGB(8, 24, 60))
			elseif c.type == "taxi" then box(I.cab - 1.7, I.cab + 1.7, I.roof, I.roof + 2.5, -4.4, 4.4, Color3.fromRGB(255, 190, 60), M.Neon) end
			m.Parent = folder
			return K
		end

		-- the lower body: a run of sections from the back bumper to the front, each as high as the lower of its two ends, with a wedge where the bonnet or the boot slopes
		for i = 1, #I.shell - 1 do
			local a, b = I.shell[i], I.shell[i + 1]
			local wdt = hw * (a[4] + b[4]) / 2
			local yb, lo, hi = max(a[2], b[2]), min(a[3], b[3]), max(a[3], b[3])
			if hi - lo < 0.45 then lo = (lo + hi) / 2 end
			local p = painted(box(a[1], b[1], yb, lo, -wdt, wdt, col)); p.CastShadow = true
			if hi - lo >= 0.45 then painted(wedge(a[1], b[1], lo, hi, -wdt, wdt, a[3] > b[3] and 1 or -1, col)) end
		end
		box((c.type == "truck" and I.cx or x0) + 3, x1 - 3, 2, I.yb + 0.7, -hw + 1.4, hw - 1.4, BLACK)                        -- what is underneath
		if I.lower then box(x0 + 1.5, x1 - 1.5, I.yb, I.yb + 3.2, -hw - 0.08, hw + 0.08, I.lower) end                         -- the kei's dark lower half
		-- the glasshouse: screens front and back, the side glass, a painted roof, and the pillars
		local gw = (wb + wt) / 2 + 0.3
		local glassT = 0.66
		local g1 = box(xrt, xft, cyb, cyt - 0.6, -gw, gw, GLASS, M.Glass); g1.Transparency = glassT; g1.Reflectance = 0.2
		local g2 = wedge(xft, xfb, cyb, cyt - 0.6, -gw, gw, 1, GLASS, M.Glass); g2.Transparency = glassT; g2.Reflectance = 0.2
		local g3 = wedge(xrb, xrt, cyb, cyt - 0.6, -gw, gw, -1, GLASS, M.Glass); g3.Transparency = glassT; g3.Reflectance = 0.2
		K.glass = { g1, g2, g3 }
		painted(box(xrt - 0.4, xft + 0.4, cyt - 0.6, cyt + 0.1, -wt - 0.5, wt + 0.5, col))
		for _, x in I.mids do for sd = -1, 1, 2 do box(x - 0.55, x + 0.55, cyb, cyt - 0.6, sd * gw - 0.12, sd * gw + 0.12, TRIM) end end
		for sd = -1, 1, 2 do -- the pillars either side of the windscreen
			local a, b = Vector3.new(sd * (wb + 0.2) * S, cyb * S, -xfb * S), Vector3.new(sd * (wt + 0.5) * S, (cyt - 0.5) * S, -xft * S)
			painted(Draw.part(m, Vector3.new(0.8 * S, 0.8 * S, (b - a).Magnitude), CFrame.lookAt((a + b) / 2, b), col))
		end
		-- mirrors on their stalks
		for sd = -1, 1, 2 do painted(box(I.mirror - 0.95, I.mirror + 0.55, cyb + 0.2, cyb + 1.7, sd * (hw + 0.5) - 0.9, sd * (hw + 0.5) + 0.9, col)) end
		-- the lamps at each end, on a dark fascia, with the amber corners and the number plates
		if c.type == "truck" then
			K.heads[1] = box(x1 - 0.05, x1 + 0.1, 8.6, 9.7, -noseW * 0.95, noseW * 0.95, HEADOFF)
			K.tails[1] = box(x0 - 0.1, x0 + 0.05, 7.2, 8.4, -hw + 0.8, hw - 0.8, TAILOFF)
			box(x1 + 0.02, x1 + 0.14, 7.2, 8.5, -2.4, 2.4, PLATE); box(x0 - 0.12, x0 - 0.02, 10.7, 12.1, -2.4, 2.4, PLATE)
			box(x1 - 0.2, x1 + 1.2, 5.4, 6.8, -noseW * 0.85, noseW * 0.85, TRIM)                                              -- skid bar
		else
			box(x1 - 0.3, x1 + 0.06, noseY - 2.6, noseY - 0.55, -noseW * 0.96, noseW * 0.96, BLACK)
			box(x0 - 0.06, x0 + 0.3, tailY - 2.6, tailY - 0.55, -tailW * 0.96, tailW * 0.96, BLACK)
			if I.split then -- two slits with a gap between them
				K.heads[1] = box(x1 - 0.1, x1 + 0.12, noseY - 1.5, noseY - 0.85, -noseW * 0.95, -noseW * 0.28, HEADOFF)
				K.heads[2] = box(x1 - 0.1, x1 + 0.12, noseY - 1.5, noseY - 0.85, noseW * 0.28, noseW * 0.95, HEADOFF)
			else K.heads[1] = box(x1 - 0.1, x1 + 0.12, noseY - 1.55, noseY - 0.92, -noseW * 0.94, noseW * 0.94, HEADOFF) end
			K.tails[1] = box(x0 - 0.12, x0 + 0.1, tailY - 1.55, tailY - 0.88, -tailW * 0.94, tailW * 0.94, TAILOFF)
			for sd = -1, 1, 2 do
				box(x1 - 0.1, x1 + 0.14, noseY - 2.25, noseY - 1.78, sd * noseW * 0.9 - noseW * 0.05, sd * noseW * 0.9 + noseW * 0.05, AMBER)
				box(x0 - 0.14, x0 + 0.1, tailY - 2.25, tailY - 1.88, sd * tailW * 0.9 - tailW * 0.04, sd * tailW * 0.9 + tailW * 0.04, AMBER)
			end
			box(x1 - 0.1, x1 + 0.2, 3.24, 4.64, -2.5, 2.5, PLATE); box(x0 - 0.2, x0 + 0.1, tailY - 4.16, tailY - 2.76, -2.5, 2.5, PLATE)
		end
		-- wheels: a tyre and the blade of its rim, which is what is seen to turn
		K.tyres, K.blades, K.wheelAt = {}, {}, {}
		for i, ax in I.axles do
			for sd = -1, 1, 2 do
				local z = sd * (hw - I.ww / 2 + 0.5 + (i == 2 and I.rear or 0))
				local n = #K.tyres + 1
				K.tyres[n] = Draw.part(m, Vector3.new(I.ww * S, I.r * 2 * S, I.r * 2 * S), at(ax, I.r, z), TYRE, M.SmoothPlastic, "cyl")
				K.blades[n] = Draw.part(m, Vector3.new((I.ww + 0.16) * S, I.r * 1.3 * S, I.r * 0.42 * S), at(ax, I.r, z), (n % 2 == 0) and HUB or CHROME, M.Metal)
				K.wheelAt[n] = { at(ax, I.r, z), i == 1 }
			end
		end
		-- the beam: a light at the nose, tipped down at the road, and the pool it throws there
		local lamp = box(x1 + 0.3, x1 + 0.5, noseY - 1.4, noseY - 1.2, -0.1, 0.1, WHITE); lamp.Transparency = 1
		lamp.CFrame = at(x1 + 0.4, noseY - 1.3, 0) * CFrame.Angles(-0.1, 0, 0)
		local sp = Instance.new("SpotLight")
		sp.Face = Enum.NormalId.Front; sp.Range = 60; sp.Angle = 72; sp.Brightness = 2.4; sp.Color = Color3.fromRGB(255, 244, 214); sp.Shadows = false; sp.Enabled = false
		sp.Parent = lamp; K.beam = sp
		K.pool = Draw.part(m, Vector3.new(0.05, 26 * S, 26 * S), at(x1 + 30, 0.4, 0) * CFrame.Angles(0, 0, PI / 2), Color3.fromRGB(255, 240, 200), M.Neon, "cyl"); K.pool.Transparency = 1
		-- smoke: from the bonnet of a wreck, and a breath of exhaust behind one that is running
		local hot = box(0.3 * L - 0.5, 0.3 * L + 0.5, noseY, noseY + 0.4, -0.5, 0.5, BLACK); hot.Transparency = 1
		local smoke = Instance.new("Smoke"); smoke.Color = Color3.new(0.3, 0.3, 0.32); smoke.Opacity = 0.4; smoke.RiseVelocity = 6; smoke.Size = 3; smoke.Enabled = false; smoke.Parent = hot
		K.smoke = smoke
		local pipe = box(I.pipe[1] - 0.5, I.pipe[1] + 1.2, I.pipe[2] - 0.42, I.pipe[2] + 0.42, I.pipe[3] - 0.42, I.pipe[3] + 0.42, hex("#2a2c30"), M.Metal)
		local ex = Instance.new("Smoke"); ex.Color = Color3.new(0.78, 0.8, 0.84); ex.Opacity = 0.1; ex.RiseVelocity = 1.5; ex.Size = 0.4; ex.Enabled = false; ex.Parent = pipe
		K.exhaust = ex
		if I.twin then box(I.pipe[1] - 0.5, I.pipe[1] + 1.2, I.pipe[2] - 0.42, I.pipe[2] + 0.42, -I.pipe[3] - 0.42, -I.pipe[3] + 0.42, hex("#2a2c30"), M.Metal) end
		-- wipers, at the foot of the windscreen
		local ws = I.ws
		local sl = G.hypot(ws.xt - ws.xb, ws.yt - ws.yb)
		K.wipeLen = min(sl * 0.92, ws.w * 0.95)
		K.wipers = {}
		for i, pz in { -ws.w * 0.72, ws.w * 0.02 } do K.wipers[i] = Draw.part(m, Vector3.new(0.2 * S, 0.2 * S, K.wipeLen * S), at(ws.xb, ws.yb, pz), BLACK); K.wipers[i].Transparency = 1 end
		K.wipeAt = { -ws.w * 0.72, ws.w * 0.02 }
		K.wipeUx = (ws.xt - ws.xb) / sl; K.wipeUy = (ws.yt - ws.yb) / sl
		-- inside: the seats, the dashboard and the wheel, and whoever is in it
		local seat = I.seat
		box(seat[1] - 3.6, seat[1] - 2.4, cyb - 3, seat[2] - 0.2, -wb * 0.9, wb * 0.9, hex("#0d0d10"), M.Fabric)
		box(xfb - 3.0, xfb + 0.5, cyb - 3.4, cyb + 0.2, -wb * 0.95, wb * 0.95, hex("#10121a"))
		local who = c == G.player.car and "player" or c.type == "police" and "cop" or "civ"
		local seed = (c.x * 7.13 + c.y * 3.71) % 1
		local suit = who == "player" and hex("#14151e") or who == "cop" and hex("#122244") or ({ hex("#2a2f3a"), hex("#5a2c2c"), hex("#2c4a5a"), hex("#77706a"), hex("#1c2030") })[floor(seed * 5) + 1]
		local skin = ({ hex("#e0b896"), hex("#d2a37e"), hex("#c79672"), hex("#ecc7a6") })[who == "player" and 4 or floor(seed * 4) + 1]
		local hair = who == "cop" and hex("#0a1226") or ({ hex("#0a0b10"), hex("#14151a"), hex("#3a2a1e"), hex("#d4dae4") })[floor(seed * 13) % 4 + 1]
		K.who = who; K.driver = {}; K.rider = {}
		local function sitter(list, d)
			local hx, hy = seat[1] - 1.1, seat[2] - 0.4
			list[1] = box(hx - 1.5, hx + 0.9, hy - 9.5, hy - 2.2, d - 2.4, d + 2.4, suit, M.Fabric)
			list[2] = Draw.part(m, Vector3.new(3.3 * HS * S * 1.4, 3.3 * HS * S * 1.4, 3.3 * HS * S * 1.4), at(hx, hy - 0.4, d), skin, M.SmoothPlastic, "ball")
			list[3] = Draw.part(m, Vector3.new(3.6 * HS * S * 1.4, 3.6 * HS * S * 1.4, 3.6 * HS * S * 1.4), at(hx - 0.35, hy - 0.1, d), hair, M.SmoothPlastic, "ball")
			for _, p in list do p.Transparency = 1 end
		end
		sitter(K.driver, seat[3]); sitter(K.rider, -seat[3])
		K.rider[3].Color = hex("#2a1c14"); K.rider[1].Color = hex("#3a3f4a")
		-- the wheel, as it is seen through the glass
		local up = clamp(min((cyt - cyb) * 0.55, 4.6) - 3.05, 0, 1.4)
		K.hub = { xfb - 6.0, cyb + 0.05 + up, seat[3] }
		K.wheelDisc = Draw.part(m, Vector3.new(0.4 * S, 3.7 * S, 3.7 * S), at(K.hub[1], K.hub[2], K.hub[3]) * CFrame.Angles(0.42, 0, 0) * CFrame.Angles(0, PI / 2, 0), hex("#191c22"), M.SmoothPlastic, "cyl")

		-- what is the type's own
		if c.type == "sports" then
			for i = 0, 2 do -- louvres over the back window
				local t = i / 2
				box(-0.17 * L - t * 0.23 * L - 0.9, -0.17 * L - t * 0.23 * L + 0.9, 16.7 - t * 3.8, 17.1 - t * 3.8, -(hw - 3.3 + t * 1.4), hw - 3.3 + t * 1.4, TRIM)
			end
			box(x0 + 0.1, x0 + 3.1, 14.45, 14.85, -hw + 0.6, hw - 0.6, TRIM)                                                  -- the wing, on two posts
			for sd = -1, 1, 2 do
				box(x0 + 0.9, x0 + 2.2, 13.1, 14.45, sd * (hw - 3.6) - 0.45, sd * (hw - 3.6) + 0.45, TRIM)
				box(-0.35 * L, -0.24 * L, 13.3, 13.85, sd * hw * 0.55 - 0.75, sd * hw * 0.55 + 0.75, AMBER, M.Neon)           -- glowing intake slits
			end
		elseif c.type == "kei" then
			for sd = -1, 1, 2 do box(x0 + 3.2, 0.14 * L, 24.4, 25.0, sd * (hw - 2.3) - 0.35, sd * (hw - 2.3) + 0.35, TRIM) end -- roof rails
			box(0.2 * L, 0.34 * L, 11.4, 12.2, hw - 0.1, hw + 0.2, HAZARD)                                                    -- the badge on one flank
		elseif c.type == "truck" then
			local cx = I.cx
			box(x0, cx, 6.4, 9.8, -hw, hw, BED, M.Metal)                                                                      -- the load bed, and its sides
			box(x0, cx, 9.8, 14.4, -hw, -hw + 0.9, BED, M.Metal); box(x0, cx, 9.8, 14.4, hw - 0.9, hw, BED, M.Metal); box(x0, x0 + 0.9, 9.8, 14.4, -hw + 0.9, hw - 0.9, BED, M.Metal)
			box(x0 + 2, cx, 3.6, 6.4, -hw + 2, hw - 2, TRIM)
			box(x0 - 0.55, x0 + 1.25, 4, 6.3, -hw, hw, TRIM)
			for sd = -1, 1, 2 do box(x0 - 0.1, x0 + 0.2, 9.8, 11.4, sd * (hw - 1.6) - 1.2, sd * (hw - 1.6) + 1.2, HAZARD) end -- hazard corners
			box(0.36 * L, 0.40 * L, 26.8, 27.3, -hw * 0.6, hw * 0.6, AMBER, M.Neon)                                           -- clearance lamps over the cab
		elseif c.type == "taxi" then
			local y = I.roof + 1.24
			local pod = box(I.cab - 1.68, I.cab + 1.68, y - 1.25, y + 1.25, -4.4, 4.4, TYRE)
			Draw.sign(pod, Enum.NormalId.Front, "空車", Color3.fromRGB(255, 190, 60)); Draw.sign(pod, Enum.NormalId.Back, "空車", Color3.fromRGB(255, 190, 60))
			K.podTop = box(I.cab - 1.59, I.cab + 1.59, y + 1.17, y + 1.37, -4.18, 4.18, Color3.new(1, 0.63, 0.04), M.Neon)
			K.podLow = box(I.cab - 1.74, I.cab + 1.74, y - 1.06, y - 0.88, -4.05, 4.05, Color3.new(0.05, 0.92, 1), M.Neon)
			K.forHire = box(ws.xb - 1.6, ws.xb - 1.4, ws.yb + 0.5, ws.yb + 1.9, -ws.w * 0.6 - 1.5, -ws.w * 0.6 + 1.5, Color3.new(1, 0.16, 0.22), M.Neon)
		elseif c.type == "police" then
			for sd = -1, 1, 2 do box(-0.19 * L, 0.17 * L, 6, 12, sd * (hw + 0.1) - 0.1, sd * (hw + 0.1) + 0.1, BLACK) end     -- black doors
			local y = I.roof
			box(I.cab - 2.0, I.cab + 2.0, y - 0.02, y + 0.62, -8.2, 8.2, TYRE)                                                -- the light bar: two tiers, red to the left and blue to the right
			K.barL = box(I.cab - 1.52, I.cab + 1.52, y + 0.61, y + 0.99, -7.8, -0.2, Color3.fromRGB(60, 10, 14), M.Neon)
			K.barR = box(I.cab - 1.52, I.cab + 1.52, y + 0.61, y + 0.99, 0.2, 7.8, Color3.fromRGB(8, 24, 60), M.Neon)
			K.barL2 = box(I.cab - 1.28, I.cab + 1.28, y + 1.15, y + 1.53, -7.5, -0.5, Color3.fromRGB(60, 10, 14), M.Neon)
			K.barR2 = box(I.cab - 1.28, I.cab + 1.28, y + 1.15, y + 1.53, 0.5, 7.5, Color3.fromRGB(8, 24, 60), M.Neon)
			K.strobe = Draw.light(K.barL, Color3.new(1, 0, 0), 60, 0); K.strobe.Enabled = false
			for sd = -1, 1, 2 do box(x1 - 0.2, x1 + 1.8, I.yb + 0.8, noseY - 0.6, sd * noseW * 0.36 - 0.45, sd * noseW * 0.36 + 0.45, TRIM) end -- the push bumper
			box(x1 + 0.9, x1 + 1.85, I.yb + 1.4, I.yb + 2.3, -noseW * 0.48, noseW * 0.48, TRIM)
		end
		K.glow = box(-L / 2 + 5.5, L / 2 - 5.5, 2.5, 2.98, -hw - 0.18, hw + 0.18, NEONS[floor(c.t.max + string.byte(c.col, 3)) % 5 + 1], M.Neon); K.glow.Transparency = 1
		m.Parent = folder
		return K
	end

	-- ---------------------------------------------------------------- from the driving seat
	-- The dashboard of the car you are in: instruments, the centre stack, a mirror, a wheel that turns and your hands on it.
	local cockpit = nil
	local function buildCockpit(c, K)
		local I = K.I
		local kc = I.c
		local xd, yb, w, zd = kc[4], kc[5], kc[7] * 0.94, I.seat[3]
		local up = clamp(min((kc[6] - kc[5]) * 0.55, 4.6) - 3.05, 0, 1.4)
		local m = Instance.new("Model"); m.Name = "Cockpit"
		local Q = { model = m, car = c, rel = {}, parts = {} }
		local function at(x, y, z) return CFrame.new(z * S, y * S, -x * S) end
		local function box(x, y, z, ha, hb, hd, color, mat)
			local p = Draw.part(m, Vector3.new(hd * 2 * S, hb * 2 * S, ha * 2 * S), CFrame.new(), color, mat)
			Q.parts[#Q.parts + 1] = p; Q.rel[#Q.rel + 1] = at(x, y, z)
			return p
		end
		local acc = c.type == "sports" and Color3.new(1, 0.1, 0.22) or (c.type == "taxi" or c.type == "truck") and Color3.new(1, 0.46, 0.05) or Color3.new(0.04, 0.92, 1)
		local face, gy = xd - 3.55, yb + 0.34 + up - 0.14 * up / 1.4
		local bin = box(face + 1, gy, zd, 0.96, 0.95, 2.5, hex("#252930"))
		local g = Draw.sign(bin, Enum.NormalId.Back, "000", Color3.new(0.04, 0.92, 1), Enum.Font.Code)
		Q.speed = g:FindFirstChildOfClass("TextLabel"); Q.speedText = ""
		box(face + 0.42, gy + 0.96, zd, 0.72, 0.09, 2.57, hex("#090c12"))
		Q.strip = box(xd - 3.02, yb - 0.04, 0, 0.036, 0.036, w, acc, M.Neon)
		Q.revs = {}
		for i = 1, 6 do Q.revs[i] = box(face - 0.03, gy + 0.72, zd - 0.95 + (i - 1) * 0.38, 0.03, 0.1, 0.16, hex("#101b22"), M.Neon) end -- the rev counter along the top of the display
		local panel, cy = xd - 3.25, gy - 0.75
		box(panel + 1, cy - 0.28, 0, 0.98, 1.26, 1.64, hex("#181d24"))
		box(panel + 0.01, cy, 0, 0.03, 0.85, 1.5, hex("#06131e"))
		Q.dot = box(panel - 0.03, cy, -0.63, 0.02, 0.06, 0.06, Color3.new(1, 0.78, 0.06), M.Neon); Q.dotAt = { panel - 0.03, cy, -0.63 }
		box(I.ws.xt + 1.1, kc[6] - 0.9 - 0.75, 0, 0.14, 0.42, 1.48, Color3.new(0.04, 0.3, 0.38))                                   -- the rear-view screen
		-- the wheel: a rim of ten pieces with a flat bottom, a hub and three spokes
		Q.rim = {}
		local R = 1.85
		for i = 1, 10 do Q.rim[i] = Draw.part(m, Vector3.new(0.4 * S, 0.4 * S, 2 * R * sin(PI / 10) * S * 1.08), CFrame.new(), (i == 3) and acc or hex("#191c22"), (i == 3) and M.Neon or M.SmoothPlastic) end
		Q.spokes = {}
		for i = 1, 3 do Q.spokes[i] = Draw.part(m, Vector3.new(0.34 * S, 0.34 * S, R * S), CFrame.new(), hex("#252a30")) end
		Q.hubP = Draw.part(m, Vector3.new(1.26 * S, 0.86 * S, 0.72 * S), CFrame.new(), hex("#252a30"))
		Q.R = R; Q.hub = { xd - 6.0, yb + 0.05 + up, zd }
		-- her arms: forearm and hand, each side
		Q.arms = {}
		for i = 1, 2 do
			Q.arms[i] = { Draw.part(m, Vector3.new(1.2 * HS * S, 1.2 * HS * S, 1), CFrame.new(), hex("#14151e"), M.Fabric), Draw.part(m, Vector3.new(1.3 * HS * S, 1.0 * HS * S, 1.7 * HS * S), CFrame.new(), hex("#ecc7a6")) }
		end
		m.Parent = folder
		return Q
	end
	local DRVTURN = 0.95
	local function drawCockpit(Q, c, body, st, lit)
		for i, p in Q.parts do p.CFrame = body * Q.rel[i] end
		local sp = c.speed or 0
		local f = min(1, abs(sp) / c.t.max)
		local gear = min(5, 1 + floor(f * 5))
		local rev = 0.14 + 0.86 * (sp < 0 and min(1, f * 3) or f * 5 - gear + 1)
		local text = lit and string.format("%03d  %s", floor(abs(sp) * 0.45 + 0.5), sp < -1 and "R" or sp < 1 and "N" or tostring(gear)) or ""
		if Q.speedText ~= text then Q.speedText = text; Q.speed.Text = text end
		local lamps = lit and floor(rev * 6 + 0.5) or 0
		if Q.lamps ~= lamps then
			Q.lamps = lamps
			for i, p in Q.revs do p.Color = i <= lamps and (i > 4 and Color3.new(1, 0.1, 0.22) or i > 3 and Color3.new(1, 0.78, 0.06) or Color3.new(0.04, 0.92, 1)) or hex("#101b22") end
		end
		local d = Q.dotAt
		Q.dot.CFrame = body * CFrame.new((d[3] + 0.38 * cos(c.ang)) * S, (d[2] + 0.38 * sin(c.ang)) * S, -d[1] * S) -- which way the car points, on the map in the middle
		-- the wheel goes round with the steering; the hands go with it as far as wrists do
		local hub, R = Q.hub, Q.R
		local turn = DRVTURN * math.tanh(-st.steer * 5 / DRVTURN)
		local s42, c42 = sin(0.42), cos(0.42)
		local function rim(a, k) return Vector3.new((hub[3] + cos(a) * R * k) * S, (hub[2] + c42 * sin(a) * R * k) * S, -(hub[1] + s42 * sin(a) * R * k) * S) end
		for i = 1, 10 do
			local a0, a1 = turn + (i - 1) * PI / 5, turn + i * PI / 5
			local p0, p1 = rim(a0, 1), rim(a1, 1)
			Q.rim[i].CFrame = body * CFrame.lookAt((p0 + p1) / 2, p1)
		end
		local centre = rim(0, 0)
		for i, a in { 0, PI, PI * 1.5 } do local e = rim(turn + a, 1); Q.spokes[i].CFrame = body * CFrame.lookAt((centre + e) / 2, e) end
		Q.hubP.CFrame = body * CFrame.new(centre) * CFrame.Angles(0.42, 0, turn)
	end

	-- ---------------------------------------------------------------- every frame
	local View = {}
	local function setLamps(K, c, lit, dead)
		if K.lit ~= lit then
			K.lit = lit
			for _, h in K.heads do h.Color = lit and (K.I.split and CYANL or WHITE) or HEADOFF; h.Material = lit and M.Neon or M.SmoothPlastic end
			if K.beam then K.beam.Enabled = lit; K.pool.Transparency = (lit and c.type ~= "police") and 0.9 or 1 end
		end
		local tl = dead and 0 or c.braking == true and 2 or lit and 1 or 0
		if K.tl ~= tl then
			K.tl = tl
			for _, t in K.tails do t.Color = tl == 2 and REDL or tl == 1 and TAILDIM or TAILOFF; t.Material = tl > 0 and M.Neon or M.SmoothPlastic end
		end
	end
	local function setShown(list, on, K, key)
		if K[key] == on then return end
		K[key] = on
		for _, p in list do p.Transparency = on and 0 or 1 end
	end
	local function drawArms(Q, body, seat, st)
		local hub, R = Q.hub, Q.R
		local turn = DRVTURN * math.tanh(-st.steer * 5 / DRVTURN)
		local s42, c42 = sin(0.42), cos(0.42)
		for i, a0 in { PI - 0.52, 0.52 } do -- at ten to two
			local a = turn + a0
			local sd = i == 1 and -1 or 1
			local hand = Vector3.new((hub[3] + cos(a) * R) * S, (hub[2] + c42 * sin(a) * R) * S, -(hub[1] + s42 * sin(a) * R - 0.5) * S)
			local elbow = Vector3.new((seat[3] + sd * 3.6) * S, (seat[2] - 5.6) * S, -(seat[1] - 0.2) * S)
			local d = hand - elbow
			local len = max(0.05, d.Magnitude)
			local fore, palm = Q.arms[i][1], Q.arms[i][2]
			local wrist = hand - d * (1.2 * HS * S / len)
			fore.Size = Vector3.new(1.2 * HS * S, 1.2 * HS * S, max(0.05, len - 1.2 * HS * S))
			fore.CFrame = body * CFrame.lookAt((elbow + wrist) / 2, wrist)
			palm.CFrame = body * CFrame.lookAt((wrist + hand) / 2 + d * (0.3 * HS * S / len), hand + d * (1 / len))
		end
	end
	function View.update(dt)
		stamp += 1
		sirens = 0
		for _, c in G.cars do if c.type == "police" and c.siren and math.abs(c.x - G.player.x) < 700 and math.abs(c.y - G.player.y) < 700 then sirens += 1 end end
		local p = G.player
		local gc = G.cam
		local eye = gc and gc.eye
		local ex, ey = eye and eye[1] or p.x, eye and eye[3] or p.y
		local t = G.time
		for _, c in G.cars do
			if not c.gone and abs(c.x - p.x) < RANGE and abs(c.y - p.y) < RANGE then
				local v = views[c]
				if not v then v = { spin = math.random() * 6, steer = 0, pitch = 0, roll = 0, sp = c.speed or 0, ang = c.ang, seed = math.random(), isNear = false }; views[c] = v end
				v.stamp = stamp
				local d2 = (c.x - ex) * (c.x - ex) + (c.y - ey) * (c.y - ey)
				local near = d2 < (v.isNear and NEAR_OUT * NEAR_OUT or NEAR * NEAR) or c == p.car
				local who = c == p.car and "player" or c.type == "police" and "cop" or "civ"
				if v.nearK and v.nearK.who ~= who and (who == "player" or v.nearK.who == "player") then v.nearK.model:Destroy(); v.nearK = nil; if v.K and v.K.near then v.K = nil end end -- (somebody else is at the wheel now)
				local K = near and v.nearK or (not near and v.farK) or nil
				if not K then
					K = build(c, near)
					if near then v.nearK = K else v.farK = K end
				end
				if v.K ~= K then
					if v.K then v.K.model.Parent = nil end
					K.model.Parent = folder
					v.K = K; v.isNear = near; v.x = nil
				end
				-- how it is moving: the wheels turn and steer, and the body leans
				local sp = c.speed or 0
				local dead = c.hp <= 0
				if dt > 0 then
					local acc, yaw, k = (sp - v.sp) / dt, G.angDiff(c.ang, v.ang) / dt, min(1, dt * 7)
					v.spin += sp * dt / K.I.r
					v.steer += (clamp(yaw * K.I.len * 0.6 / max(30, abs(sp)), -0.55, 0.55) * (sp < 0 and -1 or 1) - v.steer) * k
					v.pitch += (clamp(-acc / 9500, -0.03, 0.04) - v.pitch) * k; v.roll += (clamp(yaw * sp / 7000, -0.045, 0.045) - v.roll) * k
					if abs(v.pitch) < 1e-4 then v.pitch = 0 end
					if abs(v.roll) < 1e-4 then v.roll = 0 end
					v.sp = sp; v.ang = c.ang
				end
				local moved = v.x ~= c.x or v.y ~= c.y or v.a ~= c.ang or v.tp ~= v.pitch or v.tr ~= v.roll
				local body = nil
				local inside = c == p.car and gc ~= nil and gc.inside == true
				if moved or inside then
					v.x = c.x; v.y = c.y; v.a = c.ang; v.tp = v.pitch; v.tr = v.roll
					local flat = Draw.at(c.x, 0, c.y, c.ang)
					body = near and Draw.at(c.x, 5, c.y, c.ang) * CFrame.Angles(-v.pitch, 0, v.roll) * CFrame.new(0, -5 * S, 0) or flat
					if moved then
						K.model:PivotTo(body)
						if near then
							for i, q in K.wheelAt do
								local w = flat * q[1]
								if q[2] and v.steer ~= 0 then w = w * CFrame.Angles(0, -v.steer, 0) end
								K.tyres[i].CFrame = w; K.blades[i].CFrame = w * CFrame.Angles(-v.spin, 0, 0)
							end
						end
					end
				end
				local lit = c.lights == true and not dead
				setLamps(K, c, lit, dead)
				if K.wreck ~= dead then
					K.wreck = dead
					local col = hex(c.col)
					if dead then col = Color3.new(col.R * 0.25, col.G * 0.25, col.B * 0.25) end
					for _, q in K.paint do q.Color = col; q.Reflectance = dead and 0 or 0.14 end
					if K.smoke then K.smoke.Enabled = dead end
					if K.podTop then K.podTop.Material = dead and M.SmoothPlastic or M.Neon; K.podLow.Material = K.podTop.Material; K.forHire.Material = K.podTop.Material end
				end
				if K.barL then -- the light bar: red and blue turn about, eight times a second
					local on = c.siren == true and not dead
					local a = on and floor(t * 8) % 2 == 0
					if K.sir ~= on or K.phase ~= a then
						K.sir = on; K.phase = a
						local red, blue, redOff, blueOff = Color3.fromRGB(255, 16, 36), Color3.fromRGB(10, 108, 255), Color3.fromRGB(60, 10, 14), Color3.fromRGB(8, 24, 60)
						K.barL.Color = (on and a) and red or redOff; K.barR.Color = (on and not a) and blue or blueOff
						if K.barL2 then
							K.barL2.Color = (on and not a) and red or redOff; K.barR2.Color = (on and a) and blue or blueOff
							-- one car's lights fill a street; ten cars' would fill it ten times over, so each gives less
							K.strobe.Enabled = on; K.strobe.Brightness = on and 2.2 / (1 + 0.9 * math.max(0, sirens - 1)) or 0; K.strobe.Range = sirens > 2 and 34 or 60
							if K.beam then K.beam.Brightness = 2.4 / (1 + 0.6 * math.max(0, sirens - 1)) end
							K.strobe.Color = a and Color3.new(1, 0.1, 0.1) or Color3.new(0.15, 0.3, 1)
						end
					end
				end
				if near then
					-- who is in it: nobody in a parked car or a wreck; in traffic, sometimes a passenger too
					local driven = not dead and c.mode ~= "parked"
					setShown(K.driver, driven and not (inside and gc.seat), K, "hasDriver")
					setShown(K.rider, driven and (c.mode == "traffic" and v.seed > 0.4 or c.mode == "police" or (c.type == "police" and (c.cops or 0) > 1)), K, "hasRider")
					local glow = not dead and (c.type == "sports" or v.seed < 0.22)
					if K.glowOn ~= glow then K.glowOn = glow; K.glow.Transparency = glow and 0 or 1 end
					local running = not dead and (lit or abs(sp) > 5)
					if K.running ~= running then K.running = running; K.exhaust.Enabled = running end
					-- wipers, across and back
					local wiping = lit and c.mode ~= "parked"
					if wiping then
						local b = body or (Draw.at(c.x, 5, c.y, c.ang) * CFrame.Angles(-v.pitch, 0, v.roll) * CFrame.new(0, -5 * S, 0))
						local th = 0.12 + 1.45 * (0.5 - 0.5 * cos(t * 4.6 + v.seed * 6))
						local ws, ux, uy, bl = K.I.ws, K.wipeUx, K.wipeUy, K.wipeLen
						for i, pz in K.wipeAt do
							local kx = sin(th) * bl
							local x0, y0 = ws.xb + ux * 0.25 - uy * 0.2, ws.yb + uy * 0.25 + ux * 0.2
							local a0 = Vector3.new(pz * S, y0 * S, -x0 * S)
							local a1 = Vector3.new((pz + cos(th) * bl) * S, (y0 + uy * kx) * S, -(x0 + ux * kx) * S)
							K.wipers[i].CFrame = b * CFrame.lookAt((a0 + a1) / 2, a1)
						end
					end
					if K.wiping ~= wiping then K.wiping = wiping; for _, q in K.wipers do q.Transparency = wiping and 0 or 1 end end
					-- from the driving seat: the dashboard, the wheel and her hands
					local seatView = inside and gc.seat == true
					if seatView then
						if cockpit and cockpit.car ~= c then cockpit.model:Destroy(); cockpit = nil end
						if not cockpit then cockpit = buildCockpit(c, K) end
						if not cockpit.on then cockpit.on = true; cockpit.model.Parent = folder end
						local b = body or (Draw.at(c.x, 5, c.y, c.ang) * CFrame.Angles(-v.pitch, 0, v.roll) * CFrame.new(0, -5 * S, 0))
						drawCockpit(cockpit, c, b, v, lit)
						drawArms(cockpit, b, K.I.seat, v)
					end
					if K.seatView ~= seatView then K.seatView = seatView; K.wheelDisc.Transparency = seatView and 1 or 0 end
				end
			end
		end
		if cockpit and cockpit.on and not (p.car == cockpit.car and gc and gc.seat) then cockpit.on = false; cockpit.model.Parent = nil end
		for c, v in views do
			if v.stamp ~= stamp then
				if v.nearK then v.nearK.model:Destroy() end
				if v.farK then v.farK.model:Destroy() end
				if cockpit and cockpit.car == c then cockpit.model:Destroy(); cockpit = nil end
				views[c] = nil
			end
		end
	end
	return View
end
