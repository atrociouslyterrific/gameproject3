--!nolint
-- Traffic: the vehicles in the air (js/render.js: skyTraffic, craft). They keep to lanes fixed in the world, spread out
-- along them by a seed and carried along by the clock: one lane each way, at its own height, above every avenue and
-- street; and two loops round the city beyond its edge, where the heavy ones go. Only the nearest are drawn — 24 over the
-- city and 14 on the loops, as in the original — each a low wedge with a lift pod along each side, red thrusters and a
-- trail behind each, headlamps, running lights, and a strobe under the belly.
local Draw = require(script.Parent.Draw)
local S = Draw.S
local M = Enum.Material

return function(G)
	local folder = Instance.new("Folder"); folder.Name = "AirTraffic"; folder.Parent = workspace
	local TAU, TS = math.pi * 2, G.TS
	local sin, cos, floor, min, max, sqrt = math.sin, math.cos, math.floor, math.min, math.max, math.sqrt
	local HIDE = CFrame.new(0, -900, 0)
	local WX, WZ = G.WORLD_W, G.WORLD_H

	-- A loop round the map `off` units outside it, its corners rounded: the point and the heading s units along it.
	local function lapLength(off) return 2 * (WX + WZ) + TAU * off end
	local SIDES = { { WX, 0, 0, 1, 0, WX, 0, -0.25 }, { WZ, WX, 0, 0, 1, WX, WZ, 0 }, { WX, WX, WZ, -1, 0, 0, WZ, 0.25 }, { WZ, 0, WZ, 0, -1, 0, 0, 0.5 } }
	local function lap(off, s)
		local q, L = (math.pi / 2) * off, lapLength(off)
		s = s % L
		for i, sd in SIDES do
			local len, x, z, dx, dz, cx, cz, a = sd[1], sd[2], sd[3], sd[4], sd[5], sd[6], sd[7], sd[8]
			if i == 1 then z = -off elseif i == 2 then x = WX + off elseif i == 3 then z = WZ + off else x = -off end
			if s < len then return x + dx * s, z + dz * s, math.atan2(dz, dx) end
			s -= len
			if s < q then local t = a * TAU + s / off; return cx + cos(t) * off, cz + sin(t) * off, t + math.pi / 2 end
			s -= q
		end
		return 0, -off, 0
	end

	local CITY, RING = {}, {}
	do
		local r = G.rng(77207)
		local HEADS = { { 0.35, 0.9, 1 }, { 1, 0.62, 0.2 } }
		local HULLS = { { 0.15, 0.18, 0.25 }, { 0.21, 0.21, 0.24 }, { 0.17, 0.1, 0.13 }, { 0.09, 0.17, 0.2 } }
		local function fill(list, len, gap, lane)
			local n = floor(len / gap)
			for i = 0, n - 1 do
				local s = ((i + 0.15 + r() * 0.7) / n) * len
				local sc = lane.sc * (0.9 + r() * 0.3)
				local head = HEADS[r() < 0.6 and 1 or 2]
				local hull = HULLS[floor(r() * 4) + 1]
				list[#list + 1] = { lane = lane, s = s, sc = sc, head = head, hull = hull, ph = r() * TAU, d2 = 0, fade = 0 }
			end
		end
		for ew = 0, 1 do
			local edges = ew == 0 and G.AX or G.SY
			for i, e in edges do
				for _, dir in { -1, 1 } do
					local len = ew == 1 and WX or WZ
					-- eight levels, so that no two lanes that cross are at the same one
					local lane = { ew = ew == 1, c = (e + 2) * TS - dir * 26, dir = dir, len = len, y = 290 + 140 * ew + (dir > 0 and 70 or 0) + 280 * ((i - 1) % 2), v = 130 + r() * 80, sc = 1 }
					fill(CITY, len, 3000, lane)
				end
			end
		end
		for i, off in { 1080, 2230 } do
			fill(RING, lapLength(off), 2600, { off = off, dir = i == 2 and 1 or -1, len = lapLength(off), v = 190 + 40 * (i - 1), sc = 2.1 + 0.5 * (i - 1) })
		end
	end
	-- where one is at time t: x, height, z, and how much of it there is (a lane over the city ends at its edge, and they dwindle as they reach it)
	local function avAt(a, t)
		local L = a.lane
		local s = (a.s + L.dir * L.v * t) % L.len
		if L.off then -- it weaves a little from side to side, and up and down among the towers
			local x, z, h = lap(L.off, s)
			local lp = (s / L.len) * TAU
			local w = 60 * sin(lp * 27 + a.ph)
			return x + sin(h) * w, 430 + a.ph * 105 + 90 * sin(lp * 12 + a.ph * 3), z - cos(h) * w, 1
		end
		local w = 9 * sin(s * 0.004 + a.ph)
		local y = L.y + 14 * sin(s * 0.0017 + a.ph)
		if L.ew then return s, y, L.c + w, min(1, s / 1000, (L.len - s) / 1000) end
		return L.c + w, y, s, min(1, s / 1000, (L.len - s) / 1000)
	end

	-- One craft, built nose towards -Z at `sc` times life size. Offsets are [forward, up, right] in the web game's units.
	local GLASS, THRUST = Color3.new(0.05, 0.1, 0.14), Color3.new(1, 0.1, 0.06)
	local function build(sc)
		local model = Instance.new("Model"); model.Name = "Craft"
		local k = S * sc
		local hulls, heads = {}, {}
		local function add(f0, f1, u0, u1, r0, r1, col, mat, wedge, list)
			local p = Draw.part(model, Vector3.new((r1 - r0) * k, (u1 - u0) * k, (f1 - f0) * k), CFrame.new((r0 + r1) / 2 * k, (u0 + u1) / 2 * k, -(f0 + f1) / 2 * k), col, mat, wedge and "wedge" or nil)
			if list then list[#list + 1] = p end
			return p
		end
		local grey = Color3.new(0.15, 0.18, 0.25)
		add(-21, 8, -2.4, 3, -7, 7, grey, M.Metal, false, hulls)                 -- the body
		add(8, 26, -2.4, 2.6, -5.5, 5.5, grey, M.Metal, true, hulls)             -- knife-edged at the nose (a wedge stands tall at its back)
		add(-12, 6, 3, 5.4, -3.6, 3.6, GLASS, M.Glass)                           -- the canopy
		for _, sd in { -1, 1 } do
			local a, b = math.min(8.8 * sd, 13.6 * sd), math.max(8.8 * sd, 13.6 * sd)
			add(-25, 4, -1.8, 2.4, a, b, grey, M.Metal, false, hulls)                                  -- a lift pod along each side
			add(-25.6, -25, -1.3, 1.3, min(9.6 * sd, 12.8 * sd), max(9.6 * sd, 12.8 * sd), THRUST, M.Neon) -- its thruster
			local tr = add(-77, -25.6, -0.5, 0.5, 11.2 * sd - 0.7, 11.2 * sd + 0.7, THRUST, M.Neon)     -- and the trail it leaves
			tr.Transparency = 0.55
			add(17, 24.6, -0.9, 0.1, min(2.9 * sd, 5.3 * sd), max(2.9 * sd, 5.3 * sd), Color3.new(1, 1, 1), M.Neon, false, heads) -- a headlamp
			local run = add(-24, 2, -0.15, 0.35, b - 0.2, b + 0.2, Color3.new(1, 1, 1), M.Neon, false, heads)                 -- a running light along the pod
			run.Transparency = 0.3
		end
		local strobe = add(-7, -5, -3.6, -2.6, -1, 1, Color3.new(1, 0.25, 0.3), M.Neon) -- the anti-collision strobe under the belly
		strobe.Transparency = 1
		local lamp = Draw.light(strobe, Color3.new(1, 0.6, 0.5), 40, 0.6)
		model.WorldPivot = CFrame.new(0, 0, 0)
		model:PivotTo(HIDE)
		model.Parent = folder
		return { model = model, hulls = hulls, heads = heads, strobe = strobe, lamp = lamp, craft = nil, lit = false }
	end
	local pools = { city = {}, ring1 = {}, ring2 = {} }
	local SCALE = { city = 1.05, ring1 = 2.25, ring2 = 2.75 }
	local function poolOf(a) return a.lane.off == nil and "city" or a.lane.off < 2000 and "ring1" or "ring2" end
	local shown = {} -- craft -> its model
	local function take(a)
		local key = poolOf(a)
		local v = table.remove(pools[key]) or build(SCALE[key])
		v.craft = a; v.key = key
		local hull, head = Draw.arr(a.hull), Draw.arr(a.head)
		for _, p in v.hulls do p.Color = hull end
		for _, p in v.heads do p.Color = head end
		v.lamp.Color = head
		return v
	end
	local function give(v) v.model:PivotTo(HIDE); v.craft = nil; table.insert(pools[v.key], v) end

	local cam = workspace.CurrentCamera
	local pickT = 0
	local function pick(t, ex, ez) -- which of them are nearest just now
		local want = {}
		for _, set in { { CITY, 24, 4600 }, { RING, 14, 1e9 } } do
			local list, most, reach = set[1], set[2], set[3]
			for _, a in list do
				local x, _, z, e = avAt(a, t)
				a.d2 = ((x - ex) ^ 2 + (z - ez) ^ 2) / (e * e + 1e-6) -- (one nearing the end of its lane counts as further and further off)
			end
			table.sort(list, function(p, q) return p.d2 < q.d2 end)
			for i = 1, min(most, #list) do
				local a = list[i]
				if a.d2 < reach * reach then want[a] = true end
			end
		end
		for a, v in shown do if not want[a] then give(v); shown[a] = nil end end
		for a in want do if not shown[a] then shown[a] = take(a) end end
	end

	local View = {}
	function View.update(dt)
		local t = G.time
		local eye = cam.CFrame.Position
		pickT -= math.max(dt, 1 / 240)
		if pickT <= 0 then pickT = 0.3; pick(t, eye.X / S, eye.Z / S) end
		local k = 0.2 -- seconds ahead and behind, to tell which way it is heading and turning
		for a, v in shown do
			local x, y, z, e = avAt(a, t)
			if e < 0.25 then
				if v.lit then v.lit = false; v.model:PivotTo(HIDE) end
			else
				local x1, y1, z1 = avAt(a, t + k)
				local x2, y2, z2 = avAt(a, t - k)
				local fx, fy, fz = x1 - x2, y1 - y2, z1 - z2
				local fl = sqrt(fx * fx + fy * fy + fz * fz)
				if fl < 1e-6 then fx, fy, fz, fl = 1, 0, 0, 1 end
				fx, fy, fz = fx / fl, fy / fl, fz / fl
				local sl = sqrt(fx * fx + fz * fz)
				local sx, sz = -fz / max(sl, 1e-6), fx / max(sl, 1e-6)
				-- it banks into its turns
				local lean = math.clamp((((x1 + x2 - 2 * x) * sx + (z1 + z2 - 2 * z) * sz) / (k * k)) * 0.022, -0.5, 0.5)
				local pos = Vector3.new(x * S, y * S, z * S)
				v.model:PivotTo(CFrame.lookAt(pos, pos + Vector3.new(fx, fy, fz)) * CFrame.Angles(0, 0, -lean))
				v.lit = true
				local blink = (t * 0.9 + a.ph) % 1 < 0.09
				if blink ~= v.blink then v.blink = blink; v.strobe.Transparency = blink and 0 or 1; v.lamp.Enabled = blink end
			end
		end
	end
	return View
end
