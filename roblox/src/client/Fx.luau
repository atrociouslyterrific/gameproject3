--!nolint
-- Fx: everything brief — tracers, muzzle flashes, blood, chips of wall, floating words, thrown coins, what the spells
-- look like — and the pillars of light over the places that matter. The simulation keeps these as plain data (G.fx,
-- G.marks, G.coins, G.magic.fx); this draws whatever is in those lists each frame.
local Draw = require(script.Parent.Draw)
local S, hex, arr = Draw.S, Draw.hex, Draw.arr
local M = Enum.Material

return function(G)
	local folder = Instance.new("Folder"); folder.Name = "Fx"; folder.Parent = workspace
	local HIDE = CFrame.new(0, -500, 0)
	local RANGE = 1400

	-- small parts are reused: a fight makes hundreds of them
	local pools = { block = {}, ball = {}, cyl = {} }
	local function take(shape)
		local p = table.remove(pools[shape])
		if not p then p = Draw.part(folder, Vector3.new(0.2, 0.2, 0.2), HIDE, Color3.new(1, 1, 1), M.SmoothPlastic, shape ~= "block" and shape or nil); p:SetAttribute("shape", shape) end
		p.Transparency = 0
		return p
	end
	local function give(p) p.CFrame = HIDE; table.insert(pools[p:GetAttribute("shape")], p) end
	local function near(x, y) local p = G.player; return math.abs(x - p.x) < RANGE and math.abs(y - p.y) < RANGE end

	local live = {} -- effect -> what is drawing it
	local stamp = 0
	local RED = Color3.fromRGB(120, 8, 14)

	local function label(text, col)
		local holder = take("block"); holder.Transparency = 1; holder.Size = Vector3.new(0.2, 0.2, 0.2)
		local bb = holder:FindFirstChildOfClass("BillboardGui")
		if not bb then
			bb = Instance.new("BillboardGui"); bb.Size = UDim2.fromOffset(260, 30); bb.AlwaysOnTop = true; bb.MaxDistance = 300
			local t = Instance.new("TextLabel"); t.Name = "T"; t.Size = UDim2.fromScale(1, 1); t.BackgroundTransparency = 1; t.Font = Enum.Font.GothamBold; t.TextSize = 18; t.TextStrokeTransparency = 0.4
			t.Parent = bb; bb.Parent = holder
		end
		bb.Enabled = true; bb.T.Text = text; bb.T.TextColor3 = col; bb.T.TextTransparency = 0
		return holder, bb
	end

	local GRAV = 330
	local draw = {}
	function draw.text(f, v)
		if not v.p then v.p, v.bb = label(f.text, hex(f.col or "#e8c35a")) end
		local u = f.t / f.dur
		v.p.CFrame = CFrame.new(f.x * S, (24 + u * 16) * S + 1, f.y * S)
		v.bb.T.TextTransparency = math.max(0, u * 2 - 1)
	end
	function draw.bit(f, v)
		if not v.p then
			v.p = take("block"); local s = math.max(0.08, f.r * 0.45)
			v.p.Size = Vector3.new(s, s, s); v.p.Color = arr(f.col); v.p.Material = (f.em or 0) > 0 and M.Neon or M.SmoothPlastic
		end
		local t = f.t
		local h = math.max((f.floor or 0) + 0.3, f.h + f.vh * t - 0.5 * GRAV * t * t)
		v.p.CFrame = CFrame.new((f.x + f.vx * t) * S, h * S, (f.y + f.vy * t) * S)
	end
	function draw.blood(f, v)
		if not v.p then v.p = take("ball"); v.p.Color = RED; v.p.Material = M.SmoothPlastic end
		local u = f.t / f.dur
		local s = 0.4 + u * 1.3
		v.p.Size = Vector3.new(s, s, s); v.p.Transparency = 0.25 + u * 0.75
		v.p.CFrame = CFrame.new(f.x * S, f.h * S, f.y * S)
	end
	function draw.puff(f, v)
		if not v.p then v.p = take("ball"); v.p.Color = arr(f.col); v.p.Material = M.SmoothPlastic end
		local u = f.t / f.dur
		local s = (f.r or 1.5) * (0.35 + u * 0.9)
		v.p.Size = Vector3.new(s, s, s); v.p.Transparency = 0.45 + u * 0.55
		v.p.CFrame = CFrame.new((f.x + (f.vx or 0) * f.t) * S, (f.h + 4 * f.t) * S, (f.y + (f.vy or 0) * f.t) * S)
	end
	function draw.spark(f, v)
		if not v.p then v.p = take("ball"); v.p.Color = Color3.fromRGB(255, 220, 140); v.p.Material = M.Neon end
		local s = 0.5 * (f.big or 1) * (1 - f.t / f.dur * 0.6)
		v.p.Size = Vector3.new(s, s, s); v.p.CFrame = CFrame.new(f.x * S, f.h * S, f.y * S)
	end
	function draw.flash(f, v)
		if not v.p then
			v.p = take("ball"); v.p.Color = Color3.fromRGB(255, 214, 130); v.p.Material = M.Neon
			local s = f.quiet and 0.35 or f.big and 1.5 or 1
			v.p.Size = Vector3.new(s, s, s)
			local mz = f.own and G.muzzle
			if mz then v.p.CFrame = CFrame.new(mz[1] * S, mz[2] * S, mz[3] * S) else v.p.CFrame = CFrame.new(f.x * S, f.h * S, f.y * S) end
		end
	end
	function draw.bullet(f, v)
		if not v.p then v.p = take("block"); v.p.Material = M.Neon; v.p.Color = f.enemy and Color3.fromRGB(255, 120, 90) or Color3.fromRGB(255, 236, 170) end
		if f.t >= f.fly then v.p.CFrame = HIDE; return end
		local u1 = f.t / f.fly
		local u0 = math.max(0, u1 - 70 / f.len) -- a streak seventy units long
		local w = f.quiet and 0.06 or 0.1
		Draw.setBeam(v.p, f.x0 + (f.x1 - f.x0) * u0, f.h0 + (f.h1 - f.h0) * u0, f.y0 + (f.y1 - f.y0) * u0, f.x0 + (f.x1 - f.x0) * u1, f.h0 + (f.h1 - f.h0) * u1, f.y0 + (f.y1 - f.y0) * u1, w)
	end
	function draw.ring(f, v)
		if not v.p then v.p = take("cyl"); v.p.Color = Color3.fromRGB(200, 230, 255); v.p.Material = M.Neon end
		local u = f.t / f.dur
		local r = f.r * u * 2 * S
		v.p.Size = Vector3.new(0.08, r, r); v.p.Transparency = 0.6 + u * 0.4
		v.p.CFrame = CFrame.new(f.x * S, 0.15 + (G.player.z or 0) * S, f.y * S) * CFrame.Angles(0, 0, math.pi / 2)
	end
	-- spells
	function draw.glyph(f, v)
		if not v.p then v.p = take("cyl"); v.p.Color = arr(f.col); v.p.Material = M.Neon end
		local u = f.t / f.dur
		local r = (10 + u * 26) * 2 * S
		v.p.Size = Vector3.new(0.08, r, r); v.p.Transparency = 0.35 + u * 0.65
		v.p.CFrame = CFrame.new(f.x * S, f.h * S + 0.12, f.y * S) * CFrame.Angles(0, 0, math.pi / 2)
	end
	function draw.gale(f, v)
		if not v.p then v.p = take("cyl"); v.p.Color = arr(f.col); v.p.Material = M.Neon end
		local u = f.t / f.dur
		local r = f.r * u * 2 * S
		v.p.Size = Vector3.new(1.2, r, r); v.p.Transparency = 0.7 + u * 0.3
		v.p.CFrame = CFrame.new(f.x * S, f.h * S + 0.8, f.y * S) * CFrame.Angles(0, 0, math.pi / 2)
	end
	function draw.burst(f, v)
		if not v.p then v.p = take("ball"); v.p.Color = arr(f.col); v.p.Material = M.Neon end
		local u = f.t / f.dur
		local s = 2 + u * 60
		v.p.Size = Vector3.new(s, s, s); v.p.Transparency = 0.4 + u * 0.6
		v.p.CFrame = CFrame.new(f.x * S, f.h * S + 2, f.y * S)
	end
	function draw.bolt(f, v)
		if not v.p then v.p = take("block"); v.p.Color = arr(f.col); v.p.Material = M.Neon end
		v.p.Transparency = f.t / f.dur
		Draw.setBeam(v.p, f.x0, f.h0, f.y0, f.x1, f.h1, f.y1, 0.28)
	end
	function draw.dash(f, v)
		if not v.p then v.p = take("block"); v.p.Color = arr(f.col); v.p.Material = M.Neon end
		v.p.Transparency = 0.2 + 0.8 * f.t / f.dur
		Draw.setBeam(v.p, f.x0, f.h, f.y0, f.x1, f.h, f.y1, 0.9)
	end
	function draw.arc(f, v)
		if not v.list then
			v.list = {}
			for i = 1, #f.pts - 1 do local p = take("block"); p.Color = arr(f.col); p.Material = M.Neon; v.list[i] = p end
		end
		for i, p in v.list do
			local a, b = f.pts[i], f.pts[i + 1]
			local j = (math.random() - 0.5) * 5
			p.Transparency = f.t / f.dur
			Draw.setBeam(p, a.x, a.h + j, a.y, b.x, b.h - j, b.y, 0.2 + math.random() * 0.25)
		end
	end

	local function drop(v)
		if v.p then
			if v.bb then v.bb.Enabled = false end
			give(v.p)
		end
		if v.list then for _, p in v.list do give(p) end end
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

	-- ------------------------------------------------------------ marks: blood on the ground, holes in walls
	local marks = {}
	local function drawMarks()
		for _, mk in G.marks do
			local v = marks[mk]
			if not v then
				v = {}; marks[mk] = v
				if mk.type == "blood" then
					v.p = take("cyl"); v.p.Color = Color3.fromRGB(70, 6, 10); v.p.Material = M.SmoothPlastic
					local r = mk.r * 2 * S * 1.6
					v.p.Size = Vector3.new(0.06, r, r * (0.6 + mk.seed * 0.5))
					v.p.CFrame = CFrame.new(mk.x * S, (mk.h or 0) * S + 0.05, mk.y * S) * CFrame.Angles(0, -(mk.a or 0), 0) * CFrame.Angles(0, 0, math.pi / 2)
				else
					v.p = take("ball"); v.p.Color = Color3.fromRGB(8, 8, 10); v.p.Material = M.SmoothPlastic
					v.p.Size = Vector3.new(0.28, 0.28, 0.28); v.p.CFrame = CFrame.new(mk.x * S, mk.h * S, mk.y * S)
				end
			end
			v.stamp = stamp
		end
		for mk, v in marks do
			if v.stamp ~= stamp then give(v.p); marks[mk] = nil end
		end
	end

	-- ------------------------------------------------------------ coins, in the air and lying where they fell
	local coinParts, dots = {}, {}
	local GOLD = Color3.fromRGB(240, 200, 90)
	local function drawCoins()
		for _, c in G.coins do
			local v = coinParts[c]
			if not v then v = { p = take("ball") }; coinParts[c] = v; v.p.Color = GOLD; v.p.Material = M.Neon; v.p.Size = Vector3.new(0.32, 0.32, 0.32) end
			v.stamp = stamp
			local x, h, y = G.coinPoint(c, math.min(1, c.t / c.dur))
			v.p.CFrame = CFrame.new(x * S, h * S, y * S)
		end
		for c, v in coinParts do if v.stamp ~= stamp then give(v.p); coinParts[c] = nil end end
		local k = G.coinPreview
		for i = 1, 10 do
			local d = dots[i]
			if k then
				if not d then d = take("ball"); dots[i] = d; d.Color = GOLD; d.Material = M.Neon; d.Size = Vector3.new(0.2, 0.2, 0.2) end
				local x, h, y = G.coinPoint(k, i / 10)
				d.CFrame = CFrame.new(x * S, h * S, y * S)
			elseif d then d.CFrame = HIDE end
		end
	end

	-- ------------------------------------------------------------ what a spell in progress looks like
	local wisp, wispLight, flames = nil, nil, {}
	local function drawMagic()
		local Mg, p = G.magic, G.player
		if Mg.wisp then
			if not wisp then
				wisp = Draw.part(folder, Vector3.new(1.4, 1.4, 1.4), HIDE, Color3.fromRGB(255, 150, 50), M.Neon, "ball")
				wispLight = Draw.light(wisp, Color3.fromRGB(255, 150, 50), 30, 2)
			end
			wispLight.Enabled = true
			wisp.CFrame = CFrame.new(Mg.wisp.x * S, (18 + math.sin(G.time * 6) * 3) * S, Mg.wisp.y * S)
		elseif wisp then wisp.CFrame = HIDE; wispLight.Enabled = false end
		for i = 1, 14 do
			local fl = flames[i]
			if Mg.fire > 0 and not p.dead then
				if not fl then fl = Draw.part(folder, Vector3.new(1, 1, 1), HIDE, Color3.fromRGB(255, 120, 30), M.Neon, "ball"); flames[i] = fl end
				local d, a = 14 + math.random() * 130, p.ang + (math.random() - 0.5) * 1.0
				local s = 0.8 + d * 0.035
				fl.Size = Vector3.new(s, s, s); fl.Transparency = 0.2 + math.random() * 0.4
				fl.Color = Color3.fromRGB(255, 90 + math.random(0, 120), 20)
				fl.CFrame = CFrame.new((p.x + math.cos(a) * d) * S, (p.z + 14 + math.random() * 14) * S, (p.y + math.sin(a) * d) * S)
			elseif fl then fl.CFrame = HIDE end
		end
	end

	-- ------------------------------------------------------------ pillars of light over jobs, parlours and the objective
	local pillars, pillarT = {}, 0
	local function drawBeacons(dt)
		pillarT -= dt
		if pillarT > 0 then return end
		pillarT = 0.2
		local list = G.beacons()
		for i = 1, math.max(#list, #pillars) do
			local b, pl = list[i], pillars[i]
			if b then
				if not pl then pl = Draw.part(folder, Vector3.new(1, 1, 1), HIDE, Color3.new(1, 1, 1), M.Neon); pl.Transparency = 0.55; pillars[i] = pl end
				local w = i == 1 and G.objective() and 1.6 or 1.0
				pl.Color = hex(b[5]); pl.Size = Vector3.new(w, b[4] * S, w)
				pl.CFrame = CFrame.new(b[1] * S, (b[3] + b[4] / 2) * S, b[2] * S)
			elseif pl then pl.CFrame = HIDE end
		end
	end

	local View = {}
	function View.update(dt)
		stamp += 1
		sweep(G.fx); sweep(G.magic.fx)
		for f, v in live do if v.stamp ~= stamp then drop(v); live[f] = nil end end
		drawMarks(); drawCoins(); drawMagic(); drawBeacons(dt)
	end
	return View
end
