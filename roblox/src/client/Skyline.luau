--!nolint
-- Skyline: the megabuildings beyond the map, and the bridges between the towers inside it — after G.skyline and spans() in
-- js/city3d.js. Three rows of colossal towers stand in the water all round the city, 250 to 3,400 units past its edge:
-- ziggurats, twin towers, terraces, split monoliths, megablocks on pylons, blades, reactors, pagodas and gates. They are
-- scenery: nothing here is in the tile map. (The web game paints their lit windows on one texture; here a tower is a dark
-- hull with bands of lit floors round it, and the shapes are cut from boxes and drums.)
local Draw = require(script.Parent.Draw)
local S, hex, rgbs = Draw.S, Draw.hex, Draw.rgbs
local M = Enum.Material

return function(G, Buildings)
	local TS = G.TS
	local floor, min, max = math.floor, math.min, math.max
	local hash, NEON = G.hash, G.neonPalette
	local function lerp(a, b, t) return a + (b - a) * t end
	local function pick(list, r) return list[floor(r * #list) % #list + 1] end
	local HULL, RIB, STEEL = Color3.new(0.05, 0.061, 0.088), Color3.new(0.03, 0.037, 0.056), Color3.new(0.09, 0.11, 0.15)
	local LAMP, RED = Color3.new(0.5, 0.33, 0.16), Color3.new(1, 0.08, 0.07)
	local TUBES = { Color3.new(0, 0.86, 1), Color3.new(1, 0.12, 0.36), Color3.new(1, 0.55, 0.1), Color3.new(0.5, 0.3, 1), Color3.new(0.1, 0.95, 0.72) }
	-- the lit floors of the three kinds of wall: offices, homes, corporate monoliths
	local SKIN = {
		{ hex("#3b4660"), hex("#33415c"), hex("#4a4436"), hex("#1f4852") },
		{ hex("#5a4228"), hex("#5e4c34"), hex("#59391c"), hex("#2f4a5c"), hex("#5c2a38") },
		{ hex("#2c3f5c"), hex("#1f4a5c"), hex("#3a4060") },
	}
	local ADVERTS = { { "陽炎重工\nKAGERŌ CORP", "#ff1f5a" }, { "義眼光学\nKAGERŌ OPTICS", "#00dcf0" }, { "仮想網\nSORA-NET", "#fcd80a" }, { "紅蝶夢\nAKAI SYNTH", "#ff2b8a" } }

	local Sky = {}

	function Sky.build(parent, step)
		local rs = G.rng(8821)
		local lap, lapLength = G.skyline.lap, G.skyline.lapLength
		local ox, oz, cs, sn, turn = 0, 0, 1, 0, CFrame.new()
		local function stand(off, s, twist)
			local x, z, a = lap(off, s)
			ox, oz, cs, sn = x, z, math.cos(a + twist), math.sin(a + twist)
			turn = CFrame.Angles(0, -(a + twist), 0)
			return a
		end
		local function at(lx, y, lz) return CFrame.new((ox + lx * cs - lz * sn) * S, y * S, (oz + lx * sn + lz * cs) * S) * turn end
		-- a block of the tower being built: hw across and hd deep, from y0 to y1, standing at (lx, lz) from its middle
		local function solid(hw, hd, y0, y1, lx, lz, col, mat)
			return Draw.part(parent, Vector3.new(hw * 2 * S, (y1 - y0) * S, hd * 2 * S), at(lx or 0, (y0 + y1) / 2, lz or 0), col or HULL, mat or M.Concrete)
		end
		local function drum(r, y0, y1, lx, lz, col, mat)
			return Draw.part(parent, Vector3.new((y1 - y0) * S, r * 2 * S, r * 2 * S), at(lx or 0, (y0 + y1) / 2, lz or 0) * CFrame.Angles(0, 0, math.pi / 2), col or HULL, mat or M.Concrete, "cyl")
		end
		-- walls with people behind them: the hull, and bands of lit floors round it
		local function walls(hw, hd, y0, y1, skin, lx, lz)
			solid(hw, hd, y0, y1, lx, lz, HULL)
			local pal = SKIN[skin]
			local n = math.clamp(floor((y1 - y0) / 190), 1, 4)
			for i = 1, n do
				local y = lerp(y0 + 20, y1 - 30, (i - 1 + rs()) / n)
				solid(hw + 1, hd + 1, y, y + 9 + rs() * 22, lx, lz, pick(pal, rs()), M.Neon)
			end
		end
		local function tube(hw, hd, y0, y1, col, lx, lz) return solid(hw, hd, y0, y1, lx, lz, col, M.Neon) end
		local function mast(lx, lz, y, len, r) -- a needle, its crosstrees, and the red light that keeps aircraft off it
			solid(r * 0.6, r * 0.6, y, y + len, lx, lz, STEEL, M.Metal)
			solid(r * 2.4, r * 0.3, y + len * 0.34, y + len * 0.34 + r * 0.7, lx, lz, STEEL, M.Metal)
			solid(r * 0.9, r * 0.9, y + len, y + len + r * 2, lx, lz, RED, M.Neon)
		end
		local function ledge(hw, hd, y, t, neon, lx, lz)
			solid(hw * 1.035, hd * 1.035, y, y + t, lx, lz, RIB)
			if neon then tube(hw * 1.02, hd * 1.02, y - max(4, t * 0.42), y - 1, neon, lx, lz) end
		end
		local function advert(y, size, z) -- a panel held off the front wall on a frame; y its middle, z the wall
			local ad = ADVERTS[floor(rs() * 4) + 1]
			local a, f = size / 2, z + max(12, size * 0.07)
			solid(a * 0.9, (f - z) / 2, y - a * 0.7, y - a * 0.7 + size * 0.04, 0, (f + z) / 2, STEEL, M.Metal)
			local p = solid(a, 2, y - a, y + a, 0, f, hex("#0b0817"), M.SmoothPlastic)
			local g = Draw.sign(p, Enum.NormalId.Back, ad[1], hex(ad[2])); g.PixelsPerStud = 8
		end
		local SHAPES = {
			function(w, d, h, s, neon) -- a ziggurat: stepped and tapering
				local a, k = { 0, 0.3, 0.56, 0.78, 0.93 }, { 1, 0.8, 0.62, 0.44 }
				for i = 1, 4 do
					walls(w * k[i] * 0.93, d * k[i] * 0.93, i > 1 and a[i] * h or -3, a[i + 1] * h, s)
					ledge(w * k[i] * 0.93, d * k[i] * 0.93, a[i + 1] * h, 6 + h * 0.006, i % 2 == 1 and neon or nil)
				end
				mast(0, 0, h * 0.93, h * 0.2 + 40, w * 0.02 + 2)
				return h * 0.16, d * 0.93
			end,
			function(w, d, h, s, neon) -- twins: two towers joined by bridges high up
				local h2, x, hw, hd = h * (0.74 + rs() * 0.16), w * 0.6, w * 0.4, d * 0.82
				for _, e in { { -1, h }, { 1, h2 } } do
					walls(hw * 0.94, hd * 0.95, -3, e[2] * 0.95, s, e[1] * x, 0)
					solid(hw * 0.6, hd * 0.7, e[2] * 0.95, e[2], e[1] * x, 0, RIB)
					for _, f in { 0.31, 0.63 } do solid(hw * 1.03, hd * 1.03, e[2] * f, e[2] * f + 12 + h * 0.008, e[1] * x, 0, RIB) end
					if neon then tube(2 + w * 0.012, 2 + w * 0.012, e[2] * 0.1, e[2] * 0.9, neon, e[1] * (x - hw * 0.96), hd) end
					mast(e[1] * x, 0, e[2], h * 0.12 + 30, w * 0.018 + 2)
				end
				for i, f in { 0.38, 0.58, 0.78 } do local y, t = h2 * f, 20 + h * 0.016; solid(w * 0.26, hd * (0.5 - (i - 1) * 0.08), y, y + t, 0, 0, RIB); if neon and i == 2 then tube(w * 0.26, hd * 0.44, y + t * 0.4, y + t * 0.6, neon) end end
				return nil
			end,
			function(w, d, h, s, neon) -- terraces: a staircase of roof gardens climbing to a slim spire at one side
				local a = { 0, 0.2, 0.37, 0.52, 0.66, 0.79, 1 }
				for i = 0, 5 do
					local x1 = w * (1 - i * 0.27)
					local hw, hd = (x1 + w) / 2, d * 0.95 ^ i
					walls(hw, hd, i > 0 and a[i + 1] * h or -3, a[i + 2] * h, s, x1 - hw, 0)
					if i < 5 then solid(3, hd * 0.8, a[i + 2] * h + 6, a[i + 2] * h + 9 + h * 0.002, x1 - 8, 0, LAMP, M.Neon) end -- lamps along the terrace
				end
				if neon then tube(2.5 + w * 0.01, 2.5 + w * 0.01, h * 0.1, h, neon, -w, d * 0.7) end
				mast(-w * 0.8, 0, h, h * 0.18 + 40, w * 0.02 + 2)
				return h * 0.1, d
			end,
			function(w, d, h, s, neon) -- a monolith: one great block split down the front, with light in the split
				local g = w * 0.13
				for _, e in { { -1, h }, { 1, h * (0.86 + rs() * 0.1) } } do
					walls((w - g) / 2, d, -3, e[2], s, e[1] * (w + g) / 2, 0)
					for _, f in { 0.27, 0.55, 0.8 } do solid((w - g) / 2 * 1.015, d * 1.015, e[2] * f, e[2] * f + 10 + h * 0.008, e[1] * (w + g) / 2, 0, RIB) end
				end
				tube(g * 0.5, d * 0.9, h * 0.04, h * 0.82, neon or LAMP)
				mast(-w * 0.5, 0, h, h * 0.16 + 40, w * 0.02 + 2)
				return h * 0.4, d
			end,
			function(w, d, h, s, neon) -- a megablock: pylons at the corners, a narrow waist, and the upper half thrust out over it
				local a, b, c = h * 0.44, h * 0.52, h * 0.9
				walls(w * 0.9, d * 0.9, -3, a, s); solid(w * 0.6, d * 0.6, a, b, 0, 0, RIB); walls(w, d, b, c, s); solid(w * 0.7, d * 0.7, c, h, 0, 0, RIB)
				for _, x in { -1, 1 } do for _, z in { -1, 1 } do solid(w * 0.1, d * 0.1, -3, c * 1.035, x * w, z * d) end end
				for _, f in { 0.15, 0.3, 0.64, 0.77 } do for _, z in { -1, 1 } do solid(w, d * 0.03, h * f, h * f + 8 + h * 0.008, 0, z * d, RIB) end end
				if neon then for _, x in { -1, 1 } do tube(2 + w * 0.012, 2 + w * 0.012, h * 0.2, c, neon, x * w, d * 1.1) end end
				mast(0, 0, h, h * 0.2 + 40, w * 0.02 + 2)
				return h * 0.7, d
			end,
			function(w, d, h, s, neon) -- a blade: a thin slab cut off on a slant, with a fin up its high edge
				local D = d * 0.62
				walls(w * 0.9, D * 0.86, -3, h * 0.72, s); walls(w * 0.55, D * 0.86, h * 0.72, h * 0.86, s, w * 0.35, 0); solid(w * 0.25, D * 0.8, h * 0.86, h, w * 0.65, 0, RIB)
				solid(w * 0.05, D * 1.1, -3, h * 1.07, w * 0.93, 0, RIB)
				if neon then tube(2.5 + w * 0.012, 2.5 + w * 0.012, h * 0.1, h * 1.07, neon, w * 0.95, D * 1.1) end
				mast(w * 0.6, 0, h * 0.94, h * 0.2 + 40, w * 0.02 + 2)
				return h * 0.3, D
			end,
			function(w, d, h, s, neon) -- a reactor: waisted like a cooling tower, with a wide disc for a crown and two silos at its foot
				local a = { { 0, 1 }, { 0.24, 0.8 }, { 0.55, 0.66 }, { 0.8, 0.7 }, { 0.92, 0.86 } }
				local rad = (w + d) / 2
				for i = 1, 4 do
					drum(rad * (a[i][2] + a[i + 1][2]) / 2, i > 1 and a[i][1] * h or -3, a[i + 1][1] * h, 0, 0, HULL)
					drum(rad * (a[i][2] + a[i + 1][2]) / 2 + 1, lerp(a[i][1], a[i + 1][1], 0.3 + rs() * 0.4) * h, lerp(a[i][1], a[i + 1][1], 0.3 + rs() * 0.4) * h + 12, 0, 0, pick(SKIN[s], rs()), M.Neon)
				end
				if neon then drum(rad * 0.93, h * 0.905, h * 0.918, 0, 0, neon, M.Neon) end
				drum(rad * 0.96, h * 0.92, h * 0.95, 0, 0, RIB); drum(rad * 0.4, h * 0.95, h, 0, 0, HULL)
				mast(0, 0, h, h * 0.22 + 40, w * 0.026 + 2)
				for _, x in { -0.82, 0.82 } do
					drum(w * 0.2, -3, h * 0.26, x * w, d * 0.62, HULL)
					if neon then drum(w * 0.208, h * 0.22, h * 0.23, x * w, d * 0.62, neon, M.Neon) end
				end
				return nil
			end,
			function(w, d, h, s, neon) -- a pagoda: six storeys of eaves, each a hundred floors
				for i = 0, 5 do
					local q, y0, y1, e = 1 - i * 0.13, h * (i / 6) * 0.96, h * ((i + 1) / 6) * 0.96, h * 0.016 + 6
					walls(w * q * 0.88 * 0.97, d * q * 0.88 * 0.97, i > 0 and y0 or -3, y1 - e * 2, s)
					solid(w * q * 0.88 * 1.14, d * q * 0.88 * 1.14, y1 - e * 2, y1 - e, 0, 0, RIB); solid(w * q * 0.88, d * q * 0.88, y1 - e, y1, 0, 0, RIB)
					if neon and i % 2 == 0 then tube(w * q * 0.88 * 1.15, d * q * 0.88 * 1.15, y1 - e * 1.35, y1 - e, neon) end
				end
				mast(0, 0, h * 0.95, h * 0.26 + 40, w * 0.03 + 2)
				return nil
			end,
			function(w, d, h, s, neon) -- a gate: two legs, a tie between them, and a lintel
				local D = d * 0.5
				for _, x in { -1, 1 } do
					walls(w * 0.18, D * 0.9, -3, h * 0.86, s, x * w * 0.72, 0)
					if neon then tube(2.5 + w * 0.01, 2.5 + w * 0.01, h * 0.05, h * 0.64, neon, x * w * 0.53, D * 0.9) end
					mast(x * w * 0.64, 0, h * 0.95, h * 0.1 + 30, w * 0.018 + 2)
				end
				solid(w * 0.74, D * 0.5, h * 0.64, h * 0.73, 0, 0, RIB)
				walls(w * 0.88, D * 0.84, h * 0.84, h * 0.91, 1)
				solid(w * 1.04, D * 1.0, h * 0.91, h * 0.95, 0, 0, RIB)
				for _, x in { -1, 1 } do solid(w * 0.12, D * 1.02, h * 0.95, h * 0.985, x * w * 0.94, 0, RIB) end -- its ends turned up
				if neon then tube(w * 0.98, D * 0.97, h * 0.904, h * 0.911, neon) end
				return h * 0.685, D * 0.5
			end,
		}
		local last = -1
		for row, q in { { 250, 950, 130, 430, 170, 325, 380, 1020 }, { 1210, 2100, 130, 480, 260, 430, 850, 1950 }, { 2360, 3400, 90, 420, 400, 585, 1700, 3700 } } do
			local near, deep, g0, g1, w0, w1, h0, h1 = q[1], q[2], q[3], q[4], q[5], q[6], q[7], q[8]
			local mid = (near + deep) / 2
			local L = lapLength(mid)
			local s, n = 0, 0
			while true do
				local w = lerp(w0, w1, rs()) / 2
				local d = w * lerp(0.72, 1, rs())
				local R = G.hypot(w, d) * 1.22 -- nothing of it reaches further than this from its middle
				if s + R * 2 > L then break end
				s += R
				local peak = 0.5 + 0.28 * math.sin(s * 0.00047 + (row - 1) * 2.1) + 0.22 * math.sin(s * 0.00131 + row - 1) -- the skyline rises and falls in districts
				local big = row == 3 and n % 9 == 4 -- with a landmark here and there
				local h = big and h1 * lerp(1.04, 1.16, rs()) or lerp(h0, h1, min(1, 0.62 * peak + 0.42 * rs() ^ 1.5))
				local off = near + R + rs() * (deep - near - 2 * R)
				local k = big and pick({ 8, 0, 7, 3 }, rs()) or floor(rs() * (row > 1 and 9 or 8))
				if k == last then k = (k + 3) % 8 end
				last = k
				local neon = (rs() < 0.72 or big) and pick(TUBES, rs()) or nil
				local skin = k == 3 and 3 or floor(rs() * 3) + 1
				local a = stand(off, s, (rs() - 0.5) * 0.36)
				solid(w * 1.16, d * 1.16, -3, 10, 0, 0, HULL); solid(w * 1.165, d * 1.165, 7, 9, 0, 0, LAMP, M.Neon) -- the quay it stands on
				local sy, sz = SHAPES[k + 1](w, d, h, skin, neon)
				if sy and rs() < ({ 0.5, 0.36, 0.2 })[row] then advert(sy, min(w * 1.05, 250), sz) end
				local bay = row == 1 and (math.cos(a) < -0.7 or math.sin(a) > 0.7) -- thinner along the open sea, to the south and east
				local gap = lerp(g0, g1, rs()) * (bay and 2.3 or 1)
				s += R
				if row == 1 then -- low blocks and sheds crowd the quays in between
					local x = 30
					while x + 130 < gap do
						local qq, t = 34 + rs() * 24, 40 + rs() * rs() * 190
						stand(near + 70 + rs() * 420, s + x + 65, (rs() - 0.5) * 0.2)
						walls(qq, qq * lerp(0.6, 1, rs()), -3, t, rs() < 0.5 and 2 or 1)
						x += 150
					end
				end
				s += gap
				n += 1
				if n % 12 == 0 and step then step() end
			end
		end
	end

	-- Bridges between the towers, high over the avenues and streets of the four busiest districts.
	function Sky.spans(parent)
		local plan, board = Buildings.plan, Buildings.board
		local function gapOf(b, y) -- how far behind the edge of its tiles a tower's wall is at this height
			for _, t in plan(b).tiers do if y >= t.y0 and y < t.y1 then return t.inn + max(t.notch[1], t.notch[2], t.notch[3], t.notch[4]) + 1 end end
			return 1
		end
		local function spans(acrossX, road, start, stop)
			local function at(u, v) if acrossX then return u, v end return v, u end
			local i = start
			while i < stop do
				local tx, ty = at(road, i)
				local name = G.districtAt(tx * TS, ty * TS) or ""
				local ok = name:find("Shin-Kagerō", 1, true) or name:find("Chūō", 1, true) or name:find("Yoru-machi", 1, true) or name:find("Hanamachi", 1, true)
				local function anchor(dir)
					for j = 1, 9 do
						local x, y = at(road + (dir < 0 and -j or j - 1), i)
						local b = G.buildingAt(x, y)
						if b then return b.h >= 166 and { edge = (road + dir * (j - 1)) * TS, h = b.h, b = b } or nil end
					end
					return nil
				end
				local left, right = ok and anchor(-1) or nil, ok and anchor(1) or nil
				if left and right and right.edge - left.edge >= 2 * TS then
					local a, b, v = left.edge, right.edge, (i + 0.5) * TS
					local h = min(left.h - 25, right.h - 25, 148 + floor(hash(tx, ty) * 63))
					local col = rgbs(NEON[hash(tx, ty, 4) < 0.5 and 2 or 3])
					local function box(u0, u1, y0, y1, v0, v1, c, mat)
						local x0, z0 = at(u0, v + v0)
						local x1, z1 = at(u1, v + v1)
						return Draw.box(parent, x0, z0, x1, z1, h + y0, h + y1, c, mat or M.Metal)
					end
					box(a - gapOf(left.b, h + 4), b + gapOf(right.b, h + 4), 0, 8, -15, 15, hex("#66697b"), M.Concrete)
					local count = math.ceil((b - a) / 38)
					local stp = (b - a) / count
					for _, side in { -1, 1 } do
						local s = side * 12
						box(a, b, -1.6, 0, s - 1, s + 1, col, M.Neon); box(a, b, 22, 25, s - 2, s + 2, hex("#1c1d22"))
						for j = 0, count - 1 do -- the truss
							local dy = (j % 2 == 1) and 7 or -7
							local x0, z0 = at(a + j * stp, v + s)
							local x1, z1 = at(a + (j + 1) * stp, v + s)
							Draw.bar(parent, { x0, h + 15 - dy, z0 }, { x1, h + 15 + dy, z1 }, 2.8, 2, hex("#8795ac"), M.Metal)
						end
					end
					local x, z = at((a + b) / 2, v)
					board(parent, x, z, acrossX, min(55, (b - a) * 0.34), h - 32, h - 2, "KAGERŌ RAIL  急行", rgbs(NEON[4]), 3.2)
					i += 23
				end
				i += 1
			end
		end
		for _, ax in G.AX do spans(true, ax + 2, 6, 244) end
		for _, sy in G.SY do spans(false, sy + 2, 6, 462) end
		spans(true, 50, 48, 57) -- Hanamachi's pedestrian arcade
	end
	return Sky
end
