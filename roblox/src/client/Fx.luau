--!nolint
-- Fx: everything brief or small (js/render.js: cone, effects; js/magic.js: drawMagic, magicLights) — the round in flight
-- and the vapour it leaves, the jet of flame at the muzzle and the light it throws, spent cases, blood, dust and chips,
-- holes in walls facing the way the wall does, pools of blood that spread and darken, the ripple of a noise along the
-- ground, floating words, thrown coins and where one would land, what each spell looks like and the light it casts, the
-- cones guards see by, the shafts of light over places that matter, steam from the vents, rain striking the street, feet
-- in the wet, and moths round the lamps. The simulation keeps these as plain data (G.fx, G.marks, G.coins, G.magic.fx);
-- this draws whatever is in those lists each frame, out of a pool of small parts.
local Draw = require(script.Parent.Draw)
local S, hex, arr = Draw.S, Draw.hex, Draw.arr
local M = Enum.Material

return function(G)
	local folder = Instance.new("Folder"); folder.Name = "Fx"; folder.Parent = workspace
	local HIDE = CFrame.new(0, -500, 0)
	local RANGE = 1400
	local HS, TS, TAU = G.HS, G.TS, math.pi * 2
	local sin, cos, floor, sqrt, min, max, abs, clamp = math.sin, math.cos, math.floor, math.sqrt, math.min, math.max, math.abs, math.clamp
	local cam = workspace.CurrentCamera
	local FLAT = CFrame.Angles(0, 0, math.pi / 2) -- (a cylinder lies along X: this stands it on end, so it is a disc on the ground)

	-- ------------------------------------------------------------ the pool: a fight makes hundreds of small parts
	local pools = { block = {}, ball = {}, cyl = {}, wedge = {} }
	local function take(shape, material, color)
		local p = table.remove(pools[shape])
		if not p then p = Draw.part(folder, Vector3.new(0.2, 0.2, 0.2), HIDE, Color3.new(1, 1, 1), M.SmoothPlastic, shape ~= "block" and shape or nil); p:SetAttribute("shape", shape) end
		p.Transparency = 0; p.Material = material or M.SmoothPlastic
		if color then p.Color = color end
		return p
	end
	local function give(p) p.CFrame = HIDE; table.insert(pools[p:GetAttribute("shape")], p) end
	local function near(x, y) local p = G.player; return abs(x - p.x) < RANGE and abs(y - p.y) < RANGE end
	local function rnd(i) local v = sin(i * 127.1) * 43758.5453; return v - floor(v) end
	-- a ball of light (the web game's sprites facing the camera): r in its units
	local function orb(p, x, h, y, r, tr)
		local d = max(0.05, r * 2 * S)
		p.Size = Vector3.new(d, d, d); p.CFrame = CFrame.new(x * S, h * S, y * S)
		if tr then p.Transparency = clamp(tr, 0, 1) end
	end
	local function disc(p, x, h, y, r, tr, thick)
		local d = max(0.05, r * 2 * S)
		p.Size = Vector3.new(thick or 0.04, d, d); p.CFrame = CFrame.new(x * S, h * S, y * S) * FLAT
		if tr then p.Transparency = clamp(tr, 0, 1) end
	end
	-- A thin ring lying flat, in n straight pieces.
	local function ringTake(n, color) local R = {}; for i = 1, n do R[i] = take("block", M.Neon, color) end; return R end
	local function ringGive(R) for _, p in R do give(p) end end
	local function ringSet(R, x, h, y, r, w, tr, rot, gaps)
		local n = #R
		local len = 2 * r * math.tan(math.pi / n) * S
		tr = clamp(tr, 0, 1)
		for i, p in R do
			if tr >= 0.995 or (gaps and i % gaps == 0) then p.CFrame = HIDE
			else
				local a = (rot or 0) + i / n * TAU
				p.Size = Vector3.new(max(0.03, w * 2 * S), 0.04, max(0.03, len))
				p.CFrame = CFrame.new((x + cos(a) * r) * S, h * S, (y + sin(a) * r) * S) * CFrame.Angles(0, -a, 0)
				p.Transparency = tr
			end
		end
	end
	-- lights that last a moment: a few PointLights handed out afresh each frame
	local lamps, lampN = {}, 0
	local function shine(x, h, y, range, col, bright)
		if lampN >= 8 then return end
		lampN += 1
		local L = lamps[lampN]
		if not L then
			local holder = Draw.part(folder, Vector3.new(0.2, 0.2, 0.2), HIDE, Color3.new(1, 1, 1), M.SmoothPlastic); holder.Transparency = 1
			L = { p = holder, l = Draw.light(holder, Color3.new(1, 1, 1), 30, 1), on = true }; lamps[lampN] = L
		end
		L.p.CFrame = CFrame.new(x * S, h * S, y * S)
		L.l.Range = min(60, range * S); L.l.Color = col; L.l.Brightness = bright
		if not L.on then L.on = true; L.l.Enabled = true end
	end
	local function lampsDone() for i = lampN + 1, #lamps do local L = lamps[i]; if L.on then L.on = false; L.l.Enabled = false end end end

	local live = {} -- effect -> what is drawing it
	local stamp = 0
	local BLOOD, BRASS, SHELL = Color3.new(0.62, 0.04, 0.08), hex("#c9a24a"), Color3.new(0.6, 0.08, 0.08)
	local WHITEHOT, HOT, VAPOUR = Color3.new(1, 0.95, 0.8), Color3.new(1, 0.74, 0.36), Color3.new(0.8, 0.82, 0.86)

	local function label(text, col)
		local holder = take("block"); holder.Transparency = 1; holder.Size = Vector3.new(0.2, 0.2, 0.2)
		local bb = holder:FindFirstChildOfClass("BillboardGui")
		if not bb then
			bb = Instance.new("BillboardGui"); bb.Size = UDim2.fromOffset(260, 26); bb.AlwaysOnTop = true; bb.MaxDistance = 320
			local t = Instance.new("TextLabel"); t.Name = "T"; t.Size = UDim2.fromScale(1, 1); t.BackgroundTransparency = 1; t.Font = Enum.Font.RobotoCondensed; t.TextSize = 15
			t.TextStrokeTransparency = 0.4; t.TextStrokeColor3 = Color3.fromRGB(2, 7, 16)
			t.Parent = bb; bb.Parent = holder
		end
		bb.Enabled = true; bb.T.Text = text; bb.T.TextColor3 = col; bb.T.TextTransparency = 0
		return holder, bb
	end

	local GRAV = 330
	local draw = {}
	function draw.text(f, v) -- (what is said to her directly is put on the glass instead: see Hud)
		if f.feedback then return end
		if not v.p then v.p, v.bb = label(f.text, hex(f.col or "#e8c35a")) end
		local u = f.t / f.dur
		v.p.CFrame = CFrame.new(f.x * S, (32 + u * 16) * HS * S, f.y * S)
		v.bb.T.TextTransparency = u * u
	end
	function draw.bit(f, v) -- a chip or a drop: thrown, falling, then lying where it lands until it is gone
		if not v.p then
			local s = max(0.07, f.r * HS * 2 * S * 1.4)
			v.p = take("block", (f.em or 0) > 0 and M.Neon or M.SmoothPlastic, arr(f.col)); v.p.Size = Vector3.new(s, s, s)
			local fl = f.floor or 0
			v.tl = (f.vh + sqrt(f.vh * f.vh + 4 * GRAV * max(0, f.h - fl))) / (2 * GRAV)
		end
		local t = min(f.t, v.tl)
		local h = max((f.floor or 0) + 0.2, f.h + f.vh * t - GRAV * t * t)
		v.p.CFrame = CFrame.new((f.x + f.vx * t) * S, h * S, (f.y + f.vy * t) * S)
		if (f.em or 0) > 0 then v.p.Transparency = f.t / f.dur end
	end
	function draw.blood(f, v)
		if not v.p then v.p = take("ball", M.SmoothPlastic, BLOOD) end
		local u = f.t / f.dur
		orb(v.p, f.x, f.h or 20, f.y, 2 + u * 7, 1 - 0.6 * (1 - u))
	end
	function draw.puff(f, v)
		if not v.p then v.p = take("ball", M.SmoothPlastic, arr(f.col)) end
		local u = f.t / f.dur
		local k = f.t * (1 - 0.5 * u)
		orb(v.p, f.x + (f.vx or 0) * k, f.h + f.t * 7, f.y + (f.vy or 0) * k, (f.r or 1.5) * HS * (1 + u * 3.2) * 0.75, 1 - 0.13 * (1 - u) * min(1, u * 9)) -- (faint and small: a ball of smoke has a hard edge here)
	end
	function draw.spark(f, v)
		if not v.p then v.p = take("ball", M.Neon, Color3.new(1, 0.8, 0.4)) end
		local u = f.t / f.dur
		orb(v.p, f.x, f.h, f.y, (1.2 + u * 1.8) * HS * (f.big or 1) * 0.9, u * 0.8)
	end
	function draw.flash(f, v) -- a short jet of hot gas along the barrel, tapering; and for an instant the street is lit by it
		if not v.list then
			v.list = {}
			for i = 0, 6 do v.list[i + 1] = take("ball", M.Neon, i < 5 and Color3.new(1, 0.66 - i * 0.115, 0.18 - i * 0.044) or Color3.new(1, 0.26, 0.035)) end
			local mz = f.own and G.muzzle
			v.x, v.h, v.y = f.x, f.h or 24, f.y
			if mz then v.x, v.h, v.y = mz[1], mz[2], mz[3] end
		end
		local u = f.t / f.dur
		local a = f.ang or 0
		local dx, dy = cos(a), sin(a)
		local k = HS * (f.quiet and 0.42 or f.big and 1.45 or 1)
		local fade, reach = (1 - u) * (1 - u), k * (0.76 + 0.45 * u)
		for i = 0, 4 do
			local d = (0.55 + i * 1.36) * reach
			orb(v.list[i + 1], v.x + dx * d, v.h, v.y + dy * d, (1.15 - i * 0.17) * k * 1.1, 1 - fade * (0.59 - i * 0.086) * 1.5)
		end
		for n, side in { -1, 1 } do
			local d, hh = 2.2 * reach, side * 1.08 * k
			orb(v.list[5 + n], v.x + dx * d - dy * hh, v.h + hh, v.y + dy * d + dx * hh, 0.54 * k, 1 - fade * 0.5)
		end
		local kk = (1 - u) * (f.quiet and 0.3 or 1)
		-- her own shot lights the street; theirs only the wall beside them, and when a dozen fire at once only a few count
		if f.own then shine(v.x, v.h, v.y, 210, Color3.new(1, 0.77, 0.41), 5 * kk)
		elseif lampN < 3 then shine(v.x, v.h, v.y, 90, Color3.new(1, 0.77, 0.41), 1.4 * kk) end
	end
	-- the round itself — a short bright streak — and the thread of vapour it leaves, which lingers
	function draw.bullet(f, v)
		if not v.list then v.list = { take("block", M.SmoothPlastic, VAPOUR), take("block", M.Neon, f.enemy and Color3.new(1, 0.5, 0.36) or HOT), take("block", M.Neon, WHITEHOT) } end
		local k, l = min(1, f.t / f.fly), max(1, f.len or 1)
		local ux, uh, uy = (f.x1 - f.x0) / l, (f.h1 - f.h0) / l, (f.y1 - f.y0) / l
		local head, age = l * k, max(0, f.t - f.fly)
		local hot = k < 1 and 1 or max(0, 1 - age / 0.07)
		local function seg(p, a, b, w, tr)
			if b - a < 0.05 or tr >= 0.99 then p.CFrame = HIDE; return end
			Draw.setBeam(p, f.x0 + ux * a, f.h0 + uh * a, f.y0 + uy * a, f.x0 + ux * b, f.h0 + uh * b, f.y0 + uy * b, w)
			p.Transparency = tr
		end
		seg(v.list[1], 0, head, 0.045, 1 - 0.4 * (1 - age / 0.4) * (f.quiet and 0.6 or 1))
		-- theirs are drawn thinner and fainter than hers: thirty rifles on one spot would otherwise be a white ball
		local e = f.enemy and 0.45 or 1
		seg(v.list[2], max(0, head - 30), head, 0.08 * (f.enemy and 0.7 or 1), hot > 0 and 1 - 0.75 * hot * e or 1)
		seg(v.list[3], max(0, head - 7), head, 0.11 * (f.enemy and 0.6 or 1), hot > 0 and 1 - hot * e or 1)
	end
	function draw.ring(f, v) -- a ripple of noise along the ground
		if not v.rings then v.rings = { ringTake(20, Color3.new(0.05, 0.78, 1)), ringTake(20, Color3.new(0.56, 0.94, 1)) } end
		local u = f.t / f.dur
		local r = f.r * (1 - (1 - u) ^ 2)
		local h = (G.player.z or 0) + 0.9
		ringSet(v.rings[1], f.x, h, f.y, r, 0.45, 1 - 0.6 * (1 - u))
		ringSet(v.rings[2], f.x, h, f.y, r * 0.91, 0.2, 1 - 0.35 * (1 - u))
	end
	function draw.casing(f, v) -- a spent case: out of the gun, one bounce, and down
		if not v.p then
			v.p = take("cyl", M.Metal, f.shell and SHELL or BRASS)
			local len, r = (f.shell and 1.6 or 1) * HS * S * 1.6, (f.shell and 0.3 or 0.19) * HS * 2 * S * 1.6
			v.p.Size = Vector3.new(len, r, r)
		end
		local t = f.t
		local b, s = t > f.t1, t - f.t1
		local along = b and f.t1 + s * 0.45 or t
		local h = f.base + max(0.3, b and f.v2 * s - GRAV * s * s or f.h + f.vh * t - GRAV * t * t)
		v.p.CFrame = CFrame.new((f.x + f.vx * along) * S, h * S, (f.y + f.vy * along) * S) * CFrame.Angles(0, f.spin + t * 26, t * 19)
	end
	-- ---- spells (js/magic.js)
	function draw.glyph(f, v) -- two broken rings turning on the ground, and motes rising off the outer one
		if not v.rings then
			local c = arr(f.col)
			v.rings = { ringTake(16, c), ringTake(12, c) }
			v.list = {}
			for i = 1, 10 do v.list[i] = take("ball", M.Neon, c) end
		end
		local u = f.t / f.dur
		local k = 1 - u
		local r = 6 + (1 - k * k) * 16
		ringSet(v.rings[1], f.x, f.h + 0.9, f.y, r, 0.6, 1 - 0.8 * k, G.time, 8)
		ringSet(v.rings[2], f.x, f.h + 0.9, f.y, r * 0.75, 0.23, 1 - 0.6 * k, G.time, 6)
		for i, p in v.list do
			local a = i * TAU / 10 + u
			orb(p, f.x + cos(a) * r, f.h + 1 + u * u * (9 + rnd(i) * 24), f.y + sin(a) * r, 0.9, u)
		end
	end
	local function filaments(f, v, dash) -- two filaments wound round a bright core, tapering along the moving tail
		local c = arr(f.col)
		local N = 7
		if not v.list then
			v.list = {}
			for sd = 1, 3 do for i = 1, N do v.list[#v.list + 1] = take("block", M.Neon, sd == 2 and Color3.new(0.78, 0.96, 1) or c) end end
			if not dash then v.p = take("ball", M.Neon, c) end
		end
		local u = f.t / f.dur
		local k = 1 - u
		local head = dash and 1 or min(1, u * 3)
		local dx, dy = f.x1 - f.x0, f.y1 - f.y0
		local len = sqrt(dx * dx + dy * dy)
		if len < 1e-3 then len = 1 end
		local h0 = dash and f.h or f.h0
		local n = 0
		for _, side in { -1, 0, 1 } do
			local x, y, h = f.x0, f.y0, h0
			for i = 1, N do
				local q = head * i / N
				local a, r = q * 13 - u * 7, side * sin(q * math.pi) * (dash and 6 or 2)
				local nx, ny = f.x0 + dx * q - dy / len * r * sin(a), f.y0 + dy * q + dx / len * r * sin(a)
				local nh = h0 + (dash and 0 or (f.h1 - h0) * q) + r * cos(a)
				n += 1
				local p = v.list[n]
				Draw.setBeam(p, x, h, y, nx, nh, ny, max(0.03, (side ~= 0 and 0.16 or 0.32) * k * 2 * S * 1.5))
				p.Transparency = clamp(1 - k * i / N, 0, 1)
				x, y, h = nx, ny, nh
			end
		end
		if not dash then
			local ex, eh, ey = f.x0 + dx * head, h0 + (f.h1 - h0) * head, f.y0 + dy * head
			orb(v.p, ex, eh, ey, (7 * k + 2) * 0.5, u)
			shine(f.x1, f.h1, f.y1, 120, c, 2 * k)
		end
	end
	function draw.bolt(f, v) filaments(f, v, false) end
	function draw.dash(f, v) filaments(f, v, true) end
	function draw.arc(f, v) -- lightning between them: redrawn jagged sixteen times a second
		local c = arr(f.col)
		local SEG = 6
		if not v.list then
			v.list, v.orbs = {}, {}
			for s = 1, #f.pts - 1 do
				for i = 1, SEG do v.list[#v.list + 1] = take("block", M.Neon, Color3.new(0.64, 0.92, 1)) end
				v.orbs[s] = take("ball", M.Neon, c)
			end
		end
		local k = 1 - f.t / f.dur
		local n = 0
		for s = 2, #f.pts do
			local a, b = f.pts[s - 1], f.pts[s]
			local px, ph, py = a.x, a.h, a.y
			for i = 1, SEG do
				local q = i / SEG
				local spread, seed = sin(q * math.pi) * 10, i + 91 * s + 127 * floor(f.t * 16)
				local x, y, h = a.x + (b.x - a.x) * q + (rnd(seed) - 0.5) * spread, a.y + (b.y - a.y) * q + (rnd(seed + 31) - 0.5) * spread, a.h + (b.h - a.h) * q + (rnd(seed + 67) - 0.5) * spread
				n += 1
				Draw.setBeam(v.list[n], px, ph, py, x, h, y, 0.2)
				v.list[n].Transparency = 1 - k
				px, ph, py = x, h, y
			end
			orb(v.orbs[s - 1], b.x, b.h, b.y, (11 * k + 3) * 0.45, 1 - k)
			shine(b.x, b.h + 6, b.y, 260, Color3.new(0.46, 0.62, 1), 4 * k)
		end
	end
	function draw.gale(f, v) -- a ring of wind going out, and the dust it lifts
		if not v.rings then
			local c = arr(f.col)
			v.rings = { ringTake(24, c), ringTake(18, c) }
			v.list = {}
			for i = 1, 12 do v.list[i] = take("ball", M.SmoothPlastic, Color3.new(0.5, 0.52, 0.55)) end
		end
		local u = f.t / f.dur
		local k = 1 - u
		ringSet(v.rings[1], f.x, f.h + 0.9, f.y, f.r * u, 1.2, 1 - 0.7 * k, G.time, 8)
		ringSet(v.rings[2], f.x, f.h + 0.9, f.y, f.r * u * 0.7, 0.6, 1 - 0.4 * k, G.time, 6)
		for i, p in v.list do
			local a = (i / 12) * TAU + u
			orb(p, f.x + cos(a) * f.r * u, f.h + 8 + u * 10, f.y + sin(a) * f.r * u, 6, 1 - 0.2 * k)
		end
	end
	function draw.burst(f, v) -- the phoenix: a ring of fire across the street and a sun where she stood
		if not v.rings then
			local c = arr(f.col)
			v.rings = { ringTake(32, c) }
			v.list = {}
			for i = 1, 18 do v.list[i] = take("ball", M.Neon, c) end
			v.p = take("ball", M.Neon, WHITEHOT)
		end
		local u = f.t / f.dur
		local k = 1 - u
		ringSet(v.rings[1], f.x, f.h + 0.9, f.y, 150 * u, 1.5, 1 - 0.8 * k, G.time, 8)
		for i, p in v.list do
			local a, d = (i / 18) * TAU, u * 70
			orb(p, f.x + cos(a) * d, f.h + 10 + u * 50 * rnd(i), f.y + sin(a) * d, (5 + 9 * k) * 0.45, u)
		end
		orb(v.p, f.x, f.h + 22, f.y, (30 * k + 6) * 0.4, 0.2 + 0.8 * u)
		shine(f.x, f.h + 20, f.y, 320, Color3.new(1, 0.8, 0.34), 6 * k)
	end

	local function drop(v)
		if v.p then
			if v.bb then v.bb.Enabled = false end
			give(v.p)
		end
		if v.list then for _, p in v.list do give(p) end end
		if v.orbs then for _, p in v.orbs do give(p) end end
		if v.rings then for _, R in v.rings do ringGive(R) end end
	end
	local function sweep(list)
		for _, f in list do
			local fn = draw[f.type]
			if fn and (f.x == nil or near(f.x, f.y)) then
				local v = live[f]
				if not v then v = {}; live[f] = v end
				v.stamp = stamp
				fn(f, v)
			end
		end
	end

	-- ------------------------------------------------------------ spent cases
	-- (The simulation leaves these out — they change nothing. Each shot of hers shows in G.fx as a muzzle flash; a case is
	-- thrown out to the right for every one, bounces once, rings on the pavement, and stays where it comes to rest.)
	local mine, cases, seenFlash = {}, {}, {}
	local function eject(f)
		local p = G.player
		local w = G.WEAPONS[p.cur]
		if not w or w.melee then return end
		local base, shell = f.ang or p.ang, p.cur == "shotgun"
		local rx, ry = -sin(base), cos(base)
		local vx, vy, vh = rx * 38 + (math.random() - 0.5) * 18, ry * 38 + (math.random() - 0.5) * 18, 62 + math.random() * 34
		local x, y = p.x + cos(base) * 8, p.y + sin(base) * 8
		local h = max(0.3, (f.h or (p.z + 24 * HS)) - 1 - p.z)
		local t1 = (vh + sqrt(vh * vh + 4 * GRAV * h)) / (2 * GRAV)
		local v2 = (2 * GRAV * t1 - vh) * 0.32
		local t2 = v2 / GRAV
		local spin = math.random() * TAU
		mine[#mine + 1] = { type = "casing", x = x, y = y, h = h, base = p.z, vx = vx, vy = vy, vh = vh, t1 = t1, v2 = v2, shell = shell, spin = spin, t = 0, dur = t1 + t2 }
		G.sfx.casing(t1, shell and 0.07 or 0.1, shell and 0.35 or 1)
	end
	local function updateMine(dt)
		for _, f in G.fx do
			if f.type == "flash" and f.own and not seenFlash[f] then seenFlash[f] = true; eject(f) end
		end
		for f in seenFlash do if f.t >= f.dur then seenFlash[f] = nil end end
		for i = #mine, 1, -1 do
			local f = mine[i]
			f.t += dt
			if f.t >= f.dur then
				table.remove(mine, i)
				local along = f.t1 + (f.dur - f.t1) * 0.45
				cases[#cases + 1] = { x = f.x + f.vx * along, y = f.y + f.vy * along, h = f.base, a = f.spin, shell = f.shell }
				if #cases > 60 then local old = table.remove(cases, 1); if old.p then give(old.p) end end
			end
		end
	end
	local function drawCases()
		local pl = G.player
		for _, c in cases do
			local on = abs(c.x - pl.x) < 300 and abs(c.y - pl.y) < 300
			if on and not c.p then
				c.p = take("cyl", M.Metal, c.shell and SHELL or BRASS)
				local len, r = (c.shell and 1.6 or 1) * HS * S * 1.6, (c.shell and 0.3 or 0.19) * HS * 2 * S * 1.6
				c.p.Size = Vector3.new(len, r, r)
				c.p.CFrame = CFrame.new(c.x * S, (c.h + (c.shell and 0.34 or 0.22)) * S + r / 4, c.y * S) * CFrame.Angles(0, -c.a, 0)
			elseif not on and c.p then give(c.p); c.p = nil end
		end
	end

	-- ------------------------------------------------------------ marks: holes in walls, blood on the ground
	local T = G.T
	local SOLID = { [T.WALL] = true, [T.BUILDING] = true, [T.CONTAINER] = true, [T.VEND] = true }
	-- Which way the wall faces: back out of it along the shot, and see which edge of its tile the bullet came in through.
	local function wallFace(mk)
		local dx, dy = -mk.nx, -mk.ny -- (the simulation gives the way back along the shot)
		local x1, y1 = mk.x + dx * 2, mk.y + dy * 2
		local function solid(x, y) return SOLID[G.tile(floor(x / TS), floor(y / TS))] == true and mk.h < G.topAt(x, y) end
		local t = 0
		while t < 8 and solid(x1 - dx * t, y1 - dy * t) do t += 0.5 end
		if t > 0 and t < 8 then
			local fx, fy = x1 - dx * t, y1 - dy * t
			local ix, iy = fx + dx * 0.5, fy + dy * 0.5
			local cx, cy = floor(fx / TS) ~= floor(ix / TS), floor(fy / TS) ~= floor(iy / TS)
			if cx and not cy and dx ~= 0 then
				local px = (floor(ix / TS) + (dx > 0 and 0 or 1)) * TS
				return px, fy + (dy * (px - fx)) / dx, dx > 0 and -1 or 1, 0
			elseif cy and not cx and dy ~= 0 then
				local py = (floor(iy / TS) + (dy > 0 and 0 or 1)) * TS
				return fx + (dx * (py - fy)) / dy, py, 0, dy > 0 and -1 or 1
			end
			return fx, fy, mk.nx, mk.ny
		end
		return mk.x, mk.y, mk.nx, mk.ny
	end
	local PALE, PIT, CRACK, POOL = Color3.new(0.72, 0.7, 0.66), Color3.new(0.02, 0.02, 0.025), Color3.new(0.05, 0.05, 0.06), Color3.new(0.3, 0.015, 0.035)
	local marks = {}
	local function makeMark(mk, v)
		v.list = {}
		if mk.type == "hole" then -- a dark pit, the pale ring where the surface has broken away round it, and a few cracks
			local px, py, nx, ny = wallFace(mk)
			local nl = sqrt(nx * nx + ny * ny)
			if nl < 1e-3 then nx, ny, nl = 1, 0, 1 end
			nx, ny = nx / nl, ny / nl
			local function face(p, out, r)
				p.Size = Vector3.new(0.03, r * 2 * S, r * 2 * S)
				p.CFrame = CFrame.new((px + nx * out) * S, mk.h * S, (py + ny * out) * S, nx, 0, -ny, 0, 1, 0, ny, 0, nx)
			end
			local ring = take("cyl", M.SmoothPlastic, PALE); face(ring, 0.12, 1.3 * HS * 1.4); ring.Transparency = 0.35
			local pit = take("cyl", M.SmoothPlastic, PIT); face(pit, 0.2, 0.5 * HS * 1.4)
			v.list[1], v.list[2] = ring, pit
			local tx, tz = -ny, nx
			for i = 0, 2 do
				local a, l = mk.seed * 20 + i * 2.1, (1.6 + 1.6 * ((mk.seed * (i + 3) * 7) % 1)) * HS * 1.4
				local ca, sa = cos(a), sin(a)
				local c = take("block", M.SmoothPlastic, CRACK)
				c.Size = Vector3.new(0.02, 0.03, l * S); c.Transparency = 0.3
				local mx, mh, mz = px + nx * 0.16 + tx * ca * l / 2, mk.h + sa * l / 2, py + ny * 0.16 + tz * ca * l / 2
				c.CFrame = CFrame.new(mx * S, mh * S, mz * S, nx, sa * ny, tx * ca, 0, ca, sa, ny, -sa * nx, tz * ca)
				v.list[3 + i] = c
			end
		elseif mk.type == "blood" then
			for i = 0, 3 do v.list[i + 1] = take("cyl", M.SmoothPlastic, POOL) end
			v.grown = -1
		end
	end
	local function growBlood(mk, v) -- it spreads for a moment, and darkens as it dries
		local age = G.time - (mk.t0 or 0)
		local g = min(1, age * 5)
		if g == v.grown and age > 40 then return end
		if g ~= v.grown then
			v.grown = g
			local y, ca, sa = (mk.h or 0) + 0.3, cos(mk.a or 0), sin(mk.a or 0)
			disc(v.list[1], mk.x, y, mk.y, mk.r * HS * g * 1.5, 0.28, 0.05)
			for i = 0, 2 do
				local o2 = (mk.seed * (i + 2) * 5.3) % 1
				local d = mk.r * HS * (1 + o2 * 1.7)
				disc(v.list[i + 2], mk.x + ca * d * (i + 1) * 0.6 + sa * (o2 - 0.5) * mk.r, y, mk.y + sa * d * (i + 1) * 0.6 - ca * (o2 - 0.5) * mk.r, mk.r * HS * (0.5 - i * 0.12) * g * 1.5, 0.28, 0.05)
			end
		end
		local dark = floor(min(0.14, age * 0.004) * 50)
		if dark ~= v.dark then v.dark = dark; local c = Color3.new(0.3 - dark / 50, 0.015, 0.035); for _, p in v.list do p.Color = c end end
	end
	local function drawMarks()
		local pl = G.player
		for _, mk in G.marks do
			local v = marks[mk]
			local on = abs(mk.x - pl.x) < 520 and abs(mk.y - pl.y) < 520
			if on then
				if not v then v = {}; marks[mk] = v; makeMark(mk, v) end
				if mk.type == "blood" then growBlood(mk, v) end
				v.stamp = stamp
			end
		end
		for mk, v in marks do
			if v.stamp ~= stamp then for _, p in v.list do give(p) end; marks[mk] = nil end
		end
	end

	-- ------------------------------------------------------------ coins, in the air and lying where they fell
	local coinParts, dashes, landing, earshot = {}, {}, nil, nil
	local GOLD = Color3.new(1, 0.82, 0.3)
	local function drawCoins()
		for _, c in G.coins do
			local v = coinParts[c]
			if not v then v = { p = take("cyl", M.Metal, BRASS) }; coinParts[c] = v; v.p.Size = Vector3.new(0.5 * S, 2 * S, 2 * S) end
			v.stamp = stamp
			local x, h, y = G.coinPoint(c, min(1, c.t / c.dur))
			v.p.CFrame = CFrame.new(x * S, (h + 0.25) * S, y * S) * FLAT * CFrame.Angles(c.t * 20, 0, 0)
		end
		for c, v in coinParts do if v.stamp ~= stamp then give(v.p); coinParts[c] = nil end end
		-- Q held: the flight the coin would take, where it would land, and how far the ring of it would carry
		local k = G.coinPreview
		if k then
			for i = 1, 12 do
				local d = dashes[i]
				if not d then d = take("block", M.Neon, GOLD); d.Transparency = 0.25; dashes[i] = d end
				local x0, h0, y0 = G.coinPoint(k, (2 * i - 1) / 24)
				local x1, h1, y1 = G.coinPoint(k, (2 * i) / 24)
				Draw.setBeam(d, x0, h0, y0, x1, h1, y1, 0.11)
			end
			if not landing then landing = ringTake(8, GOLD); earshot = ringTake(40, Color3.new(0.05, 0.78, 1)) end
			local h = G.topAt(k.x1, k.y1) + 0.8
			ringSet(landing, k.x1, h, k.y1, 2.2, 0.35, 0.2)
			ringSet(earshot, k.x1, h, k.y1, 200, 1.1, 1 - (0.42 + 0.1 * sin(G.time * 5)))
		elseif landing then
			for _, d in dashes do give(d) end
			table.clear(dashes)
			ringGive(landing); ringGive(earshot); landing = nil; earshot = nil
		end
	end

	-- ------------------------------------------------------------ what a spell in progress looks like
	local spell = {} -- name -> parts
	local function parts(name, n, shape, material, color)
		local list = spell[name]
		if not list then list = {}; for i = 1, n do list[i] = take(shape, material, color) end; spell[name] = list end
		return list
	end
	local function unparts(name) local list = spell[name]; if list then for _, p in list do give(p) end; spell[name] = nil end end
	local function drawMagic()
		local Mg, p, t = G.magic, G.player, G.time
		local z = p.z or 0
		local BY = G.TATTOO
		if Mg.feather > 0 then -- feathers of light circling her feet
			for i, o in parts("feather", 7, "ball", M.Neon, arr(BY.tsuru.col)) do
				local a = t * 3.2 + (i * TAU) / 7
				orb(o, p.x + cos(a) * 9, z + 3 + (i % 3) * 5, p.y + sin(a) * 9, 1.1, 0.25)
			end
		else unparts("feather") end
		if Mg.mend > 0 then -- motes rising through her
			for i, o in parts("mend", 7, "ball", M.Neon, arr(BY.koi.col)) do
				local u = (t * 0.9 + i / 7) % 1
				orb(o, p.x + sin(i * 2.4) * 8, z + u * 32, p.y + cos(i * 2.4) * 8, (1.2 + 2.6 * (1 - u)) * 0.5, 0.2 + 0.6 * u)
			end
		else unparts("mend") end
		if Mg.veil > 0 and not p.dead then -- she is a column of smoke
			local list = parts("veil", 6, "ball", M.SmoothPlastic, Color3.new(0.04, 0.03, 0.07))
			for i = 0, 4 do orb(list[i + 1], p.x + sin(t * 2 + i) * 3, z + 5 + i * 6, p.y + cos(t * 1.7 + i * 2) * 3, 6.5 - i * 0.5, 0.6) end
			list[6].Material = M.Neon; list[6].Color = arr(BY.kage.col); orb(list[6], p.x, z + 20, p.y, 5, 0.9)
		else unparts("veil") end
		local w = Mg.wisp
		if w then -- foxfire: a flame that flickers, a white heart to it, a blue tail under it
			local list = parts("wisp", 3, "ball", M.Neon, arr(BY.kitsune.col))
			local fl = 1 + sin(t * 19) * 0.12
			orb(list[1], w.x, 26 + sin(t * 4) * 3, w.y, 5 * fl, 0.45)
			list[2].Color = WHITEHOT; orb(list[2], w.x, 26 + sin(t * 4) * 3, w.y, 2.2, 0)
			list[3].Color = Color3.new(0.4, 0.6, 1); orb(list[3], w.x, 14 + sin(t * 6) * 2, w.y, 2, 0.4)
			shine(w.x, 26, w.y, 190, Color3.new(1, 0.5, 0.2), 3 * fl)
		else unparts("wisp") end
		if Mg.fire > 0 and not p.dead then -- a cone of flame rolling away from her, and the smoke off it
			local list = parts("fire", 30, "ball", M.Neon, Color3.new(1, 0.6, 0.2))
			for i, o in list do
				local u = (t * 2.3 + rnd(i)) % 1
				local a, d = p.ang + (rnd(i + 50) - 0.5) * 1.05, 12 + u * 140
				if i % 6 == 0 then
					o.Material = M.SmoothPlastic; o.Color = Color3.new(0.1, 0.09, 0.09)
					orb(o, p.x + cos(a) * d, z + 30 + u * 24, p.y + sin(a) * d, 9 * u + 3, 1 - 0.3 * u)
				else
					o.Color = Color3.new(1, 0.85 - u * 0.65, 0.3 - u * 0.25)
					orb(o, p.x + cos(a) * d, z + 21 + (rnd(i + 99) - 0.5) * 16 * u + u * 9, p.y + sin(a) * d, (4 + u * 13) * 0.55, 0.15 + 0.75 * u)
				end
			end
			shine(p.x + cos(p.ang) * 70, z + 22, p.y + sin(p.ang) * 70, 260, Color3.new(1, 0.5, 0.15), 5)
		else unparts("fire") end
	end

	-- ------------------------------------------------------------ what guards can see: a fan on the ground before each
	local CONE = { patrol = Color3.new(1, 0.93, 0.67), investigate = Color3.new(1, 0.67, 0.24), search = Color3.new(1, 0.59, 0.2), alert = Color3.new(1, 0.24, 0.24), flee = Color3.new(1, 0.93, 0.67), leave = Color3.new(0.63, 0.75, 1) }
	local SLICES, MAXCONES = 8, 6
	local cones, coneTurn = {}, 0
	-- a flat triangle, from two wedges back to back
	local function tri(w1, w2, ax, az, bx, bz, cx, cz, y)
		local ab, ac, bc = (bx - ax) ^ 2 + (bz - az) ^ 2, (cx - ax) ^ 2 + (cz - az) ^ 2, (cx - bx) ^ 2 + (cz - bz) ^ 2
		if ab > ac and ab > bc then ax, az, cx, cz = cx, cz, ax, az elseif ac > bc and ac > ab then ax, az, bx, bz = bx, bz, ax, az end
		local ex, ez = cx - bx, cz - bz
		local el = sqrt(ex * ex + ez * ez)
		if el < 0.5 then w1.CFrame = HIDE; w2.CFrame = HIDE; return end
		ex, ez = ex / el, ez / el
		local t = clamp((ax - bx) * ex + (az - bz) * ez, 0.01, el - 0.01)
		local fx, fz = bx + ex * t, bz + ez * t
		local ux, uz = ax - fx, az - fz
		local h = sqrt(ux * ux + uz * uz)
		if h < 0.2 then w1.CFrame = HIDE; w2.CFrame = HIDE; return end
		ux, uz = ux / h, uz / h
		local ry = uz * ex - ux * ez
		w1.Size = Vector3.new(0.02, h * S, t * S)
		w1.CFrame = CFrame.new((ax + bx) / 2 * S, y, (az + bz) / 2 * S, 0, ux, ex, ry, 0, 0, 0, uz, ez)
		w2.Size = Vector3.new(0.02, h * S, (el - t) * S)
		w2.CFrame = CFrame.new((ax + cx) / 2 * S, y, (az + cz) / 2 * S, 0, ux, -ex, -ry, 0, 0, 0, uz, -ez)
	end
	local function coneShape(c, g)
		local full = G.VIS_LIT * (g.state == "alert" and 1.15 or 1)
		local a0, da = g.ang - G.FOV, (2 * G.FOV) / SLICES
		local d = c.d
		for i = 0, SLICES do d[i] = G.rayDist(g.x, g.y, a0 + da * i, full) end
		local y0 = (g.z or 0) * S
		local n = 0
		for layer = 1, 2 do
			local scale, y = layer == 1 and 1 or G.VIS_DARK, y0 + (layer == 1 and 0.17 or 0.2)
			for i = 0, SLICES - 1 do
				local a, b = a0 + da * i, a0 + da * (i + 1)
				local ra, rb = min(d[i], full * scale), min(d[i + 1], full * scale)
				tri(c.w[n + 1], c.w[n + 2], g.x, g.y, g.x + cos(a) * ra, g.y + sin(a) * ra, g.x + cos(b) * rb, g.y + sin(b) * rb, y)
				n += 2
			end
		end
	end
	local function drawCones()
		local p = G.player
		local list = {}
		for _, g in G.npcs do
			-- (a marksman's laser says where he is looking; and a dozen officers all looking at her would paint the street red)
			if not g.dead and g.kind ~= "civ" and not g.sniper and not g.fixer and not (g.kind == "cop" and g.state == "alert" and G.focusT <= 0) then
				local d = G.hypot(g.x - p.x, g.y - p.y)
				if d < 640 then list[#list + 1] = { g = g, d = d } end
			end
		end
		table.sort(list, function(a, b) return a.d < b.d end)
		local want = {}
		for i = 1, min(MAXCONES, #list) do want[list[i].g] = true end
		for g, c in cones do if not want[g] then for _, w in c.w do give(w) end; cones[g] = nil end end
		coneTurn += 1
		local slot = 0
		for g in want do
			slot += 1
			local c = cones[g]
			local fresh = c == nil
			if fresh then
				c = { w = {}, d = {} }; cones[g] = c
				for i = 1, SLICES * 4 do c.w[i] = take("wedge", M.Neon) end
			end
			-- plain to see in focus; otherwise only a trace on the ground (a torch shows where he is looking now)
			local col = (g.kind == "cop" and g.state == "patrol") and CONE.leave or CONE[g.state] or CONE.patrol
			local k = (G.hostile(g) and 1 or 0.45) * (G.focusT > 0 and 1 or 0.3)
			local key = g.state .. (k * 100)
			if c.key ~= key then
				c.key = key
				for i, w in c.w do w.Color = col; w.Transparency = 1 - min(0.6, (i <= SLICES * 2 and 0.07 or 0.12) * k * (G.focusT > 0 and 3 or 1.1)) end -- (neon glows: out of focus, several cones together painted the whole street their colour)
			end
			if fresh or (coneTurn + slot) % 3 == 0 then coneShape(c, g) end -- (the rays are cast ten times a second, turn and turn about)
		end
	end

	-- ------------------------------------------------------------ pillars of light over jobs, parlours and the objective
	local pillars, pillarT, shownPillars = {}, 0, 0
	local function drawBeacons(dt)
		pillarT -= max(dt, 1 / 240)
		if pillarT <= 0 then
			pillarT = 0.2
			local list = G.beacons()
			shownPillars = #list
			for i = 1, max(#list, #pillars) do
				local b, pl = list[i], pillars[i]
				if b then
					if not pl then
						pl = { shaft = take("block", M.Neon), ring = ringTake(10), wave = take("cyl", M.Neon), glint = take("ball", M.Neon), tip = {} }
						for j = 1, 4 do pl.tip[j] = take("block", M.Neon) end
						pillars[i] = pl
					end
					local c = hex(b[5])
					if pl.x ~= b[1] or pl.y ~= b[2] or pl.col ~= b[5] or pl.h ~= b[4] or pl.h0 ~= b[3] then
						pl.x, pl.y, pl.h0, pl.h, pl.col = b[1], b[2], b[3], b[4], b[5]
						pl.shaft.Color = c; pl.shaft.Transparency = 0.6; pl.shaft.Size = Vector3.new(0.3, b[4] * S, 0.3)
						pl.shaft.CFrame = CFrame.new(b[1] * S, (b[3] + 1 + b[4] / 2) * S, b[2] * S)
						for _, s in pl.ring do s.Color = c end
						ringSet(pl.ring, b[1], b[3] + 0.85, b[2], 10, 0.45, 0.3)
						pl.wave.Color = c; pl.glint.Color = c
						for _, s in pl.tip do s.Color = c; s.Transparency = 0.2 end
					end
				elseif pl and pl.x then
					pl.x = nil
					pl.shaft.CFrame = HIDE; pl.wave.CFrame = HIDE; pl.glint.CFrame = HIDE
					for _, s in pl.ring do s.CFrame = HIDE end
					for _, s in pl.tip do s.CFrame = HIDE end
				end
			end
		end
		local right = cam.CFrame.RightVector
		for i = 1, shownPillars do
			local pl = pillars[i]
			if pl and pl.x then
				local x, y, h0, h = pl.x, pl.y, pl.h0, pl.h
				local phase = (G.time * 0.52 + abs(x) * 0.011) % 1
				disc(pl.wave, x, h0 + 0.8, y, 11 + 8 * phase, 1 - 0.3 * (1 - phase), 0.03) -- a ring going out from its foot
				orb(pl.glint, x, h0 + phase * h, y, 1.1, 1 - sin(phase * math.pi) * 0.8)      -- a glint climbing it
				-- an open diamond at the tip, turned to face you
				local size, top = h > 100 and 7 or 4, h0 + h
				local n = 0
				for _, side in { -size, size } do for _, tip in { -size, size } do
					n += 1
					Draw.setBeam(pl.tip[n], x + right.X * side, top, y + right.Z * side, x, top + tip * 1.4, y, 0.16)
				end end
			end
		end
	end

	-- ------------------------------------------------------------ the street itself: steam, rain striking it, feet in the wet, moths
	local vents, ventAt, steam = {}, nil, {}
	local STEAM = Color3.new(0.36, 0.63, 0.86)
	local function drawSteam()
		local p = G.player
		local ptx, pty = floor(p.x / TS), floor(p.y / TS)
		if not ventAt or abs(ptx - ventAt[1]) > 3 or abs(pty - ventAt[2]) > 3 then -- which tiles near her have a vent: the same ones every time
			ventAt = { ptx, pty }
			table.clear(vents)
			for ty = pty - 15, pty + 15 do for tx = ptx - 15, ptx + 15 do
				local h = sin(tx * 127.1 + ty * 311.7) * 43758.5453
				local f = h - floor(h)
				if f < 0.016 then
					local k = G.tile(tx, ty)
					if k == T.SIDEWALK or k == T.ASPHALT or k == T.ROAD then vents[#vents + 1] = { tx = tx, ty = ty, f = f } end
				end
			end end
		end
		local n = 0
		for _, vt in vents do
			if abs(vt.tx - ptx) <= 12 and abs(vt.ty - pty) <= 12 and n < 48 then
				for j = 0, 5 do
					n += 1
					local o = steam[n]
					if not o then o = take("ball", M.SmoothPlastic, STEAM); steam[n] = o end
					local u = (G.time * 0.3 + j / 6 + vt.f * 60) % 1
					orb(o, (vt.tx + 0.5) * TS + sin(G.time * 0.7 + j * 2 + vt.tx) * u * 11, 3 + u * 74, (vt.ty + 0.5) * TS + cos(G.time * 0.5 + j) * u * 8, (5 + u * 17) * 0.9, 1 - 0.06 * (1 - u) * min(1, u * 6)) -- (barely there: a ball of steam has a hard edge here)
				end
			end
		end
		for i = n + 1, #steam do give(steam[i]); steam[i] = nil end
	end
	-- Rain striking the street: splashes anchored to cells of the world, so the same drop lives for several frames.
	local drops, dropOn = {}, {}
	local RAINCOL = Color3.new(0.43, 0.83, 1)
	local function drawRain()
		local eye = cam.CFrame.Position
		local cx, cz = floor(eye.X / S / 36), floor(eye.Z / S / 36)
		local n = 0
		for i = -4, 4 do for j = -4, 4 do
			n += 1
			local gx, gz = cx + i, cz + j
			local seed = sin(gx * 37.73 + gz * 11.19) * 4375
			local time = G.time * 1.7 + abs(seed)
			local u = (time % 1) * 2.2
			local shown = false
			if u < 1 then
				local a = seed + floor(time) * 2.4
				local x, z = (gx + 0.5) * 36 + cos(a) * 15, (gz + 0.5) * 36 + sin(a * 7) * 15
				if G.topAt(x, z) <= 0 and not G.underRoof(x, z, 0) then
					local d = drops[n]
					if not d then d = take("cyl", M.Neon, RAINCOL); drops[n] = d end
					disc(d, x, 0.74, z, (0.3 + u * 2.1) * 1.6, 1 - 0.45 * (1 - u), 0.02)
					shown = true
				end
			end
			if not shown and dropOn[n] and drops[n] then drops[n].CFrame = HIDE end
			dropOn[n] = shown
		end end
	end
	-- Feet in the wet: a ring where each of hers comes down (Audio calls this with every step it sounds).
	local splashes = {}
	G.splash = function(x, y, z, hard)
		if #splashes >= 12 then return end
		local ang = G.player.ang + (math.random() < 0.5 and 1.4 or -1.4)
		splashes[#splashes + 1] = { x = x + cos(ang) * 2.2, y = y + sin(ang) * 2.2, z = z, t = 0, r = (hard and 1.5 or 1) * HS, p = take("cyl", M.Neon, Color3.new(0.8, 0.86, 1)) }
	end
	local function drawSplashes(dt)
		for i = #splashes, 1, -1 do
			local sp = splashes[i]
			sp.t += dt
			local u = sp.t / 0.34
			if u >= 1 then give(sp.p); table.remove(splashes, i)
			else disc(sp.p, sp.x, sp.z + 0.85, sp.y, sp.r * (1 + u * 5), 1 - 0.4 * (1 - u), 0.02) end
		end
	end
	-- Moths round the street lamps that are lit.
	local mothLamps, mothT, moths = {}, 0, {}
	local function drawMoths(dt)
		local p = G.player
		mothT -= max(dt, 1 / 240)
		if mothT <= 0 then
			mothT = 0.7
			table.clear(mothLamps)
			for _, lp in G.lampList do
				if not lp.out and abs(lp.x - p.x) < 300 and abs(lp.y - p.y) < 300 then mothLamps[#mothLamps + 1] = lp; if #mothLamps >= 8 then break end end
			end
		end
		local n = 0
		for _, lp in mothLamps do
			if not lp.out then
				for k = 0, 4 do
					n += 1
					local m = moths[n]
					if not m then m = take("block", M.Neon, Color3.new(1, 0.95, 0.8)); m.Size = Vector3.new(0.14, 0.14, 0.14); moths[n] = m end
					local ph = G.time * (1.7 + k * 0.33) + k * 1.9 + lp.x
					local r = 4 + 3.2 * sin(ph * 0.61 + k)
					m.CFrame = CFrame.new((lp.x + cos(ph) * r) * S, ((lp.h or 76) - 9 + sin(ph * 1.7) * 3.2) * S, (lp.y + sin(ph * 1.13) * r) * S)
				end
			end
		end
		for i = n + 1, #moths do give(moths[i]); moths[i] = nil end
	end

	local View = {}
	function View.update(dt)
		stamp += 1
		lampN = 0
		updateMine(dt)
		sweep(G.fx); sweep(G.magic.fx); sweep(mine)
		for f, v in live do if v.stamp ~= stamp then drop(v); live[f] = nil end end
		drawMarks(); drawCases(); drawCoins(); drawMagic(); drawCones(); drawBeacons(dt)
		drawSteam(); drawRain(); drawSplashes(dt); drawMoths(dt)
		lampsDone()
	end
	return View
end
