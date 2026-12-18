--!nolint
-- Relief: what stands out of a building's walls and round its foot, after relief(), houseWork() and detailGeom() in
-- js/city3d.js — canopies and pilasters, balconies, fire escapes, lift shafts, sky decks, bay windows, louvres, buttresses,
-- services, awnings, cables slung across the alleys, and what is left on the pavement.
--   build(B, Q, b)   B takes what shows from down the street; Q the fine work, which is only built close to the player.
-- Either may be nil: the dice are rolled the same way whichever is asked for, so the two halves always agree.
local Draw = require(script.Parent.Draw)
local S, hex, rgbs = Draw.S, Draw.hex, Draw.rgbs
local M = Enum.Material

return function(G, Buildings)
	local T, TS = G.T, G.TS
	local floor, min, max, abs = math.floor, math.min, math.max, math.abs
	local function round(v) return floor(v + 0.5) end
	local plan, tone, dim, board = Buildings.plan, Buildings.tone, Buildings.dim, Buildings.board
	local hash = G.hash
	local function pick(list, r) return list[floor(r * #list) % #list + 1] end
	local NEON = G.neonPalette
	local STREET = 46
	local DARK, IRON, STEEL, CAP = hex("#1c1d22"), hex("#3b4049"), hex("#5a606b"), hex("#30333f")
	local WARM, GLASS = Color3.new(1, 0.78, 0.48), hex("#0b0f18")
	local BUSHC = { hex("#1f5236"), hex("#27633f"), hex("#1a4630") }

	-- ------------------------------------------------------------ walls
	local NOR = { { 0, 1 }, { 1, 0 }, { 0, -1 }, { -1, 0 } } -- south, east, north, west
	local function along(k) return NOR[k][2], -NOR[k][1] end -- left to right along a wall
	local function ringOf(R, d) d = d or 0; return { { R.X0 - d, R.Z1 + d }, { R.X1 + d, R.Z1 + d }, { R.X1 + d, R.Z0 - d }, { R.X0 - d, R.Z0 - d } } end
	local function wallOf(R, k)
		local p = ringOf(R)[k]
		local tx, tz = along(k)
		return { k = k, len = (k % 2 == 0) and R.Z1 - R.Z0 or R.X1 - R.X0, ox = p[1], oz = p[2], tx = tx, tz = tz, nx = NOR[k][1], nz = NOR[k][2], off = 0, set = 0 }
	end
	-- the outline of one stack of storeys, and its walls: each knows which way it faces (k), how far along that side of the
	-- building it begins (off) and how far behind the edge it stands (set)
	local function wallsOf(R, t, bay)
		local pts = {}
		for k, c in ringOf(R, -t.inn) do
			local s = t.notch[k]
			if s > 0 then
				local px, pz = along((k + 2) % 4 + 1)
				local qx, qz = along(k)
				pts[#pts + 1] = { c[1] - px * s, c[2] - pz * s }
				pts[#pts + 1] = { c[1] - px * s + qx * s, c[2] - pz * s + qz * s }
				pts[#pts + 1] = { c[1] + qx * s, c[2] + qz * s }
			else pts[#pts + 1] = c end
		end
		local whole, out = ringOf(R), {}
		for i, p in pts do
			local q = pts[i % #pts + 1]
			local len = abs(q[1] - p[1]) + abs(q[2] - p[2])
			if len > 0.01 then
				local tx, tz = (q[1] - p[1]) / len, (q[2] - p[2]) / len
				local k = 1
				for j = 1, 4 do if NOR[j][1] == -round(tz) and NOR[j][2] == round(tx) then k = j end end
				local c = whole[k]
				out[#out + 1] = { k = k, len = len, ox = p[1], oz = p[2], tx = tx, tz = tz, nx = -tz, nz = tx, off = (p[1] - c[1]) * tx + (p[2] - c[2]) * tz, set = (p[1] - c[1]) * tz - (p[2] - c[2]) * tx, n = max(1, round(len / bay)) }
			end
		end
		return out
	end
	local function on(F, u, y, d) return { F.ox + F.tx * u + F.nx * d, y, F.oz + F.tz * u + F.nz * d } end
	-- a block standing on a wall: from u0 to u1 along it, y0 to y1 up it, d0 to d1 out of it
	local function block(P, F, u0, u1, y0, y1, d0, d1, col, mat)
		if not P then return nil end
		local ax, az = F.ox + F.tx * u0 + F.nx * d0, F.oz + F.tz * u0 + F.nz * d0
		local bx, bz = F.ox + F.tx * u1 + F.nx * d1, F.oz + F.tz * u1 + F.nz * d1
		local x0, x1, z0, z1 = min(ax, bx), max(ax, bx), min(az, bz), max(az, bz)
		if x1 - x0 < 0.3 then x0 -= 0.15; x1 += 0.15 end
		if z1 - z0 < 0.3 then z0 -= 0.15; z1 += 0.15 end
		if y1 - y0 < 0.3 then y1 = y0 + 0.3 end
		return Draw.box(P, x0, z0, x1, z1, y0, y1, col, mat or M.Concrete)
	end
	local function box(P, x0, z0, x1, z1, y0, y1, col, mat) if P then return Draw.box(P, x0, z0, x1, z1, y0, y1, col, mat or M.Concrete) end return nil end
	local function bar(P, a, b, w, t, col, mat) if P then return Draw.bar(P, a, b, w, t or w, col, mat) end return nil end
	local function tube(P, a, b, r, col, mat) if P then return Draw.tube(P, a, b, r, col, mat) end return nil end
	local function blob(P, x, h, y, rx, ry, col, mat) if P then return Draw.blob(P, x, h, y, rx, ry, col, mat) end return nil end
	local function ring(P, R, d, y0, y1, col, mat) return box(P, R.X0 - d, R.Z0 - d, R.X1 + d, R.Z1 + d, y0, y1, col, mat) end
	local function glassy(p, tr) if p then p.Transparency = tr; p.Reflectance = 0.15 end end
	local function standBack(v, k, y, u)
		local len = (k % 2 == 0) and v.D or v.W
		for _, t in v.tiers do
			if y >= t.y0 and y < t.y1 then
				local a, c = t.notch[k], t.notch[k % 4 + 1]
				return t.inn + ((not u or u < 0) and 0 or (a > 0 and u < a + t.inn) and a or (c > 0 and u > len - c - t.inn) and c or 0)
			end
		end
		return 0
	end
	local function isTaken(list, k, u0, u1, y0, y1)
		for _, t in list do if t[1] == k and u1 > t[2] and u0 < t[3] and y1 > t[4] and y0 < t[5] then return true end end
		return false
	end

	-- ------------------------------------------------------------ the pieces
	-- a slab, a rail, and bars, glass or a solid front below it
	local function balcony(Q, F, u0, u1, y, d, conc, r)
		local kind, lo, hi = r(), y + 1, y + 9.4
		conc = tone(conc, y)
		block(Q, F, u0, u1, y - 1.7, y, 0, d, conc)
		block(Q, F, u0, u1, hi, hi + 0.9, d - 0.9, d, STEEL, M.Metal)
		if kind < 0.22 then glassy(block(Q, F, u0 + 1, u1 - 1, lo, hi - 0.4, d - 0.5, d - 0.3, Color3.new(0.35, 0.75, 0.85), M.Glass), 0.6) -- a privacy panel
		elseif kind < 0.4 then block(Q, F, u0 + 0.8, u1 - 0.8, lo, hi - 1, d - 0.6, d - 0.1, dim(conc, 0.8))
		else local p = block(Q, F, u0 + 0.4, u1 - 0.4, y, hi, d - 0.5, d - 0.3, IRON, M.DiamondPlate); if p then p.Transparency = 0.45 end end -- bars
		local what = r()
		if what < 0.16 then -- washing on the rail
			local c = hex(pick({ "#c9c2b6", "#7fa3c9", "#c98f8f", "#e8e4d8" }, r()))
			local u = u0 + 2 + r() * max(0, u1 - u0 - 13)
			block(Q, F, u, u + 9, y + 3.5, hi + 1.1, d + 0.05, d + 0.35, c, M.Fabric)
		elseif what < 0.32 then block(Q, F, u0 + 1.4, u0 + 7.4, y + 0.6, y + 5.8, 0.6, 3.4, hex("#9a9ea6"), M.Metal) -- the outdoor half of an air conditioner
		elseif what < 0.42 then block(Q, F, (u0 + u1) / 2 - 1.2, (u0 + u1) / 2 + 1.2, y - 2.1, y - 1.7, 2, 3.6, WARM, M.Neon) end -- a lamp under the slab, for the one below
	end
	-- steel stairs down the outside of a wall: a landing at every storey and a flight between each, first one way, then the other
	local function fireEscape(B, Q, v, b, k, u0, s0, s1)
		local F, w, iron, fh = wallOf(v.R, k), 31, hex("#5b5148"), b.fh
		for s = s0, s1 do
			local y = b.f0 + s * fh
			local wall, d = -max(standBack(v, k, y - 1, u0 + 2), standBack(v, k, y + 1, u0 + 2)), 7.4
			block(B, F, u0, u0 + w, y - 1.1, y, wall, d, iron, M.DiamondPlate) -- the landing
			block(Q, F, u0, u0 + w, y + 9.2, y + 9.9, d - 0.7, d, iron, M.Metal)
			for _, u in { u0, u0 + w - 0.7 } do block(Q, F, u, u + 0.7, y, y + 9.2, d - 0.7, d, iron, M.Metal) end
			local rail = block(Q, F, u0 + 0.7, u0 + w - 0.7, y, y + 9.2, d - 0.45, d - 0.25, IRON, M.DiamondPlate); if rail then rail.Transparency = 0.5 end
			for _, u in { u0 + 3, u0 + w - 3 } do bar(Q, on(F, u, y - 1, d - 1), on(F, u, y - 8.5, wall), 0.7, 0.7, iron) end -- what holds it up
			if s == s1 then break end
			local dir = ((s - s0) % 2 == 1) and -1 or 1
			local ua, ub, y1 = dir > 0 and u0 + 4 or u0 + w - 4, dir > 0 and u0 + w - 5 or u0 + 5, y + fh
			bar(B, on(F, ua, y - 0.3, d - 3.5), on(F, ub, y1 - 0.7, d - 3.5), 3.8, 0.7, iron, M.DiamondPlate) -- the flight
			bar(Q, on(F, ua, y + 9, d - 1.4), on(F, ub, y1 + 8.6, d - 1.4), 0.5, 0.5, iron)
		end
		local y = b.f0 + s0 * fh -- the drop ladder, drawn up out of reach of the street
		if y - STREET > 14 then
			for _, u in { u0 + 5, u0 + 9 } do bar(Q, on(F, u, y + 4, 6.4), on(F, u, STREET + 4, 6.4), 0.5, 0.5, iron) end
			local h = STREET + 6
			while h < y do block(Q, F, u0 + 5, u0 + 9, h - 0.2, h + 0.2, 6.2, 6.5, iron, M.Metal); h += 3.4 end
		end
	end
	-- a lift running up the outside of a tower: steel frame, glass on three sides, and the car lit up somewhere on its way
	local function liftShaft(B, Q, v, b, k, u, trim, r)
		local F, hw, d, y0, y1 = wallOf(v.R, k), 8.5, 6.8, STREET + 1, b.h + 13
		local c2 = dim(v.conc, 0.85)
		block(B, F, u - hw - 1, u + hw + 1, y0 - 1, y0 + 3, 0, d + 0.8, c2); block(B, F, u - hw - 1, u + hw + 1, y1 - 2, y1, -9, d + 0.8, c2)
		for _, e in { u - hw, u + hw - 1.1 } do block(B, F, e, e + 1.1, y0, y1 - 2, d - 1.1, d, STEEL, M.Metal) end
		local y = y0 + 20
		while y < b.h do block(Q, F, u - hw, u + hw, y - 0.5, y + 0.5, d - 0.5, d + 0.1, STEEL, M.Metal); y += b.fh * 2 end
		glassy(block(B, F, u - hw + 0.3, u + hw - 0.3, y0 + 3, y1 - 2, 0, d - 0.5, Color3.new(0.3, 0.62, 0.74), M.Glass), 0.7)
		local c = y0 + 30 + r() * (b.h - y0 - 90)
		block(B, F, u - hw + 1.6, u + hw - 1.6, c, c + 22, 0.6, d - 1.8, Color3.new(0.9, 0.95, 1), M.Neon)
		block(B, F, u - hw + 1.6, u + hw - 1.6, c - 1, c, 0.6, d - 1.6, trim, M.Neon)
		block(Q, F, u - 0.3, u + 0.3, c + 22, b.h, 2, 2.6, DARK, M.Metal) -- its cable
	end
	-- a deck hung off the side of a megabuilding where its base ends, on struts, with neon in the groove of its edge
	local function skyDeck(B, Q, v, k, u0, u1, y, trim)
		local F, d = wallOf(v.R, k), 11.5
		block(B, F, u0, u1, y - 1.4, y + 5, 0, d, tone(v.conc, y))
		block(B, F, u0 + 1, u1 - 1, y + 1.4, y + 2.2, d, d + 0.3, trim, M.Neon)
		local n = max(2, round((u1 - u0) / 30))
		for i = 0, n do
			local u = u0 + 2 + (u1 - u0 - 4) * i / n
			bar(B, on(F, u, y - 1.4, d - 1.5), on(F, u, y - 23, 0), 1.8, 2.4, STEEL)
			block(Q, F, u - 0.5, u + 0.5, y + 5, y + 15, d - 1, d, STEEL, M.Metal)
		end
		block(B, F, u0, u1, y + 14.2, y + 15.2, d - 1, d, STEEL, M.Metal)
		for _, h in { 8, 11 } do block(Q, F, u0, u1, y + h, y + h + 0.4, d - 0.7, d - 0.4, IRON, M.Metal) end
	end
	-- the canopy over the shops: a soffit with lamps in it, a hollow edge with neon in it, and rods back up to the wall
	local function canopy(B, Q, v, k, u0, u1, y, d, tall, lit)
		local F = wallOf(v.R, k)
		block(B, F, u0, u1, y, y + 4.4, 0, d, v.conc)
		block(Q, F, u0, u1, y - 0.2, y, 0, d, dim(v.conc, 0.7)); block(Q, F, u0, u1, y + 1.3, y + 3.2, d - 0.1, d + 0.1, DARK)
		if lit then block(B, F, u0 + 2, u1 - 2, y + 1.9, y + 2.7, d, d + 0.3, lit, M.Neon) end
		local n = max(1, round((u1 - u0) / 26))
		for i = 0, n - 1 do local u = u0 + (u1 - u0) * (i + 0.5) / n; block(Q, F, u - 1.6, u + 1.6, y - 0.3, y, d * 0.45, d * 0.45 + 1.6, WARM, M.Neon) end
		if tall then
			local step = max(1, round(n / 4))
			for i = 0, n, step do
				local u = u0 + 2 + (u1 - u0 - 4) * i / n
				bar(Q, on(F, u, y + 4.4, d - 0.8), on(F, u, y + 15, 0), 0.6, 0.6, STEEL)
			end
		end
	end
	-- a wire slung between two points, sagging; on some there are paper lanterns
	local function cable(P, x, z, X, Z, h, sag, thick, lit)
		if not P then return end
		local steps = lit and 4 or 2
		local ax, az, ay = x, z, h
		local wire = hex("#10111b")
		for j = 1, steps do
			local t = j / steps
			local cx, cz, cy = x + (X - x) * t, z + (Z - z) * t, h - 4 * t * (1 - t) * sag
			Draw.bar(P, { ax, ay, az }, { cx, cy, cz }, max(0.5, thick * 2), max(0.5, thick * 2), wire, M.SmoothPlastic)
			if lit and j < steps and j % 2 == 1 then Draw.tube(P, { cx, cy - 7.6, cz }, { cx, cy - 1.7, cz }, 2.3, hex(j == 1 and "#ff203d" or "#ff7718"), M.Neon) end
			ax, az, ay = cx, cz, cy
		end
	end

	-- timber on the corners and at the floor, tiles along the ridge and the hips, a gutter under the eaves
	local function houseWork(B, Q, b, v, walls)
		local R, h, Ht, timber = v.R, b.hip, b.h, v.conc
		for _, F in walls do for _, u in { 0, F.len - 2 } do block(B, F, u, u + 2, 0, Ht, 0, 0.9, timber, M.Wood) end end
		if Ht > 50 then ring(B, R, 1.2, 36.6, 39, timber, M.Wood) end
		ring(Q, R, 0.8, 0, 2.4, timber, M.Wood)
		if h then
			local tile = hex("#20242c")
			local wide, mx, mz, yr = h.x1 - h.x0 >= h.z1 - h.z0, (h.x0 + h.x1) / 2, (h.z0 + h.z1) / 2, h.y + h.rise + 0.7
			local a = wide and { h.x0 + h.half, yr, mz } or { mx, yr, h.z0 + h.half }
			local c = wide and { h.x1 - h.half, yr, mz } or { mx, yr, h.z1 - h.half }
			bar(B, a, c, 2.6, 2.2, tile, M.Slate)
			local ends = wide and { { h.x0, h.z0, a }, { h.x0, h.z1, a }, { h.x1, h.z0, c }, { h.x1, h.z1, c } } or { { h.x0, h.z0, a }, { h.x1, h.z0, a }, { h.x0, h.z1, c }, { h.x1, h.z1, c } }
			for _, e in ends do local q = e[3]; bar(Q, { e[1] + (q[1] - e[1]) * 0.05, h.y + (q[2] - h.y) * 0.05 + 0.5, e[2] + (q[3] - e[2]) * 0.05 }, q, 1.7, 1.4, tile, M.Slate) end
			for _, p in { a, c } do box(Q, p[1] - 1.5, p[3] - 1.5, p[1] + 1.5, p[3] + 1.5, yr - 1, yr + 2.6, tile, M.Slate) end -- the end tiles stand up
		end
		if Ht > 50 then ring(Q, R, 4.9, Ht - 4.2, Ht - 3, hex("#5a5e66"), M.Metal) end -- the gutter
		for _, o in v.bays do
			local F, u0, u1 = walls[o.k], o.c - o.hw, o.c + o.hw
			block(B, F, u0, u1, o.y0, o.y1, 0, o.d, v.wall, v.st.mat)
			block(B, F, u0 + 1.2, u1 - 1.2, o.y0 + 3, o.y1 - 3, o.d, o.d + 0.25, hash(b.x0 + o.k, b.y0, 31) < 0.5 and hex("#7a6842") or GLASS, M.Neon)
			block(B, F, u0 - 1, u1 + 1, o.y0 - 1.4, o.y0, 0, o.d + 0.6, timber, M.Wood); block(B, F, u0 - 1.6, u1 + 1.6, o.y1, o.y1 + 1.4, 0, o.d + 1, timber, M.Wood)
			for _, u in { u0, o.c, u1 } do block(Q, F, u - 0.5, u + 0.5, o.y0, o.y1, o.d - 0.4, o.d + 0.4, timber, M.Wood) end
		end
	end

	local function relief(B, Q, b, v)
		local st, R, f0, Ht, conc, fh = v.st, v.R, b.f0, b.h, v.conc, b.fh
		local r = G.rng(b.seed + 5005)
		local walls = {}
		for k = 1, 4 do local F = wallOf(R, k); F.n = max(1, round(F.len / st.bay)); walls[k] = F end
		if b.style == "koban" then return end
		if b.style == "container" then -- the frame of the box: posts at the corners, rails top and bottom of each
			local y = 0
			while y < Ht do ring(B, R, 0.5, y + fh - 2.2, y + fh, conc, M.Metal); y += fh end
			for _, F in walls do block(B, F, 0, 2.4, 0, Ht, 0, 0.5, conc, M.Metal) end
			return
		end
		if b.style == "house" then houseWork(B, Q, b, v, walls); return end
		local kiosks = {}
		for tx = b.x0, b.x1 do if G.tile(tx, b.y1) == T.VEND then kiosks[#kiosks + 1] = tx * TS + 16 - R.X0 end end
		local function byKiosk(u, d) for _, x in kiosks do if abs(x - u) < d then return true end end return false end
		local office, homes, neon = b.style == "office", b.style == "apartment", b.style == "neon"
		local trim = v.mega and v.trim or nil
		local busy = {}
		for _, o in v.bays do busy[#busy + 1] = { o.k, o.c - o.hw - 4, o.c + o.hw + 4, o.y0 - 4, o.y1 + 5 } end
		local function free(k, u0, u1, y0, y1) return not isTaken(busy, k, u0, u1, y0, y1) end
		local tiers = v.tiers
		for _, t in tiers do if not t.walls then t.walls = wallsOf(R, t, st.bay) end end

		-- where corners are cut away or the wall stands back, every third slab covers the whole building
		for _, t in tiers do
			if not t.plant then
				if t.open then
					for s = t.k0 + 1, t.k1 - 1 do
						if (s - t.k0) % 3 == 0 then local y = f0 + s * fh; ring(B, R, 1, y - 2, y + 0.6, tone(conc, y)) end
					end
				end
				for _, F in t.walls do
					if F.set > 11 then -- in the hollow of a cut corner: lamps in the ceilings
						local glow = (trim and b.seed % 3 ~= 0) and trim or WARM
						for s = t.k0 + 3, t.k1 + 2, 3 do
							local y = f0 + min(s, t.k1) * fh - (s >= t.k1 and 6.2 or 2.2)
							block(Q, F, F.len / 2 - 2.4, F.len / 2 + 2.4, y - 0.3, y, 5, 6.2, glow, M.Neon)
						end
					end
				end
			end
		end
		for _, t in tiers do -- the spine that the service pipes run up, where there is no wall behind them
			local d = t.inn + t.notch[3]
			if d > 0 then local F = walls[2]; block(B, F, F.len - 19, F.len - 6, t.y0, t.y1, -d, 0.2, tone(conc, t.y0)) end
		end
		for _, t in tiers do
			if t.plant then -- louvres across the plant floors, and a post at every bay to carry them
				local c = tone(dim(conc, 0.7), t.y0)
				for _, F in t.walls do
					local y = t.y0 + 4
					while y < t.y1 - 8 do block(Q, F, 0, F.len, y + 1.4, y + 2.2, 1.2, 4, c, M.Metal); y += 4.6 end
					for i = 0, F.n do local u = max(1, min(F.len - 1, F.len * i / F.n)); block(Q, F, u - 1, u + 1, t.y0, t.y1, 0, t.inn + 1, c) end
				end
			end
		end
		if v.mega then -- buttresses lean in against the corners of the base; up the face of each, the neon between two ribs
			local brace, deck = max(0.6, min(1.15, min(v.W, v.D) / 230)), tiers[1].y1
			local s = math.sqrt(0.5)
			local DG = { { -s, s }, { s, s }, { s, -s }, { -s, -s } }
			for k, c in ringOf(R) do
				local D = DG[k]
				local function P(o, y) return { c[1] + D[1] * o, y, c[2] + D[2] * o } end
				local bc = tone(conc, 90)
				bar(B, P(-3, STREET + 1), P(5.5 * brace, STREET + 24), 10.4 * brace, 5.2, bc, M.Concrete)
				bar(B, P(5.5 * brace, STREET + 22), P(0.5, deck - 2), 10.4 * brace, 5.6, bc, M.Concrete)
				bar(B, P(5.5 * brace + 2.75, STREET + 26), P(3.2, deck - 5), 0.9, 0.5, v.trim, M.Neon)
			end
		end
		if st.front then -- the ground floor: a pilaster with a foot and a head either side of each shop, and a canopy over them
			for k = 1, 4 do
				if v.front[k] then
					local F = walls[k]
					for i = 0, F.n do
						local u = max(1.8, min(F.len - 1.8, F.len * i / F.n))
						if not (k == 1 and byKiosk(u, 11)) then
							local pc = dim(conc, 0.85)
							block(Q, F, u - 1.3, u + 1.3, 0, STREET, 0, 1.1, pc)
							block(Q, F, u - 1.8, u + 1.8, 0, 4, 0, 1.5, pc); block(Q, F, u - 1.8, u + 1.8, 41.5, STREET, 0, 1.5, pc)
						end
					end
					canopy(B, Q, v, k, 1, F.len - 1, STREET + 0.1, 7.3, Ht > 70, (b.neon and k ~= 1) and rgbs(b.neon) or nil)
				end
			end
		end
		local shown = {}
		for k = 1, 4 do if v.street[k] then shown[#shown + 1] = k end end
		local main = #shown > 0 and shown[floor(r() * #shown) + 1] or 1
		if not st.front then -- over the way in
			for _, k in shown do
				if k == main or r() < 0.4 then
					local F = walls[k]
					local c, w = F.len * 0.5, min(30, F.len * 0.2)
					if F.len > 70 then canopy(B, Q, v, k, c - w, c + w, STREET + 1.4, 8.5, true, trim or rgbs(NEON[b.seed % 5 + 1])) end
				end
			end
		end

		-- bigger things on the walls, each kept off the middle of its wall so that there is always a clear way up
		if v.mega then
			local F, y, left = walls[main], tiers[1].y1, r() < 0.5
			local a, e = left and 0.1 or 0.56, left and 0.44 or 0.9
			if F.len > 90 and free(main, F.len * a, F.len * e, y - 24, y + 16) then
				skyDeck(B, Q, v, main, F.len * a, F.len * e, y, v.trim); busy[#busy + 1] = { main, F.len * a - 2, F.len * e + 2, y - 24, y + 16 }
			end
			for _, k in { main, 2, 4, 3, 1 } do
				local L = walls[k].len
				local u = L * (k == main and (left and 0.8 or 0.2) or 0.24)
				if not (L < 100 or not (v.room[k] > 1 or v.street[k]) or not (office or r() < 0.5) or not free(k, u - 11, u + 11, STREET, Ht)) then
					liftShaft(B, Q, v, b, k, u, v.trim, r); busy[#busy + 1] = { k, u - 11, u + 11, 0, Ht + 20 }
					break
				end
			end
		end
		if (neon or homes or (b.style == "mixed" and Ht > 120)) and Ht < 330 and r() < 0.7 then -- fire escapes go down the side walls
			for _, k in { 4, 2, 3 } do
				local s0, s1, L = f0 > 0 and 1 or 2, round((Ht - f0) / fh) - 1, walls[k].len
				if not (v.room[k] == 0 or L < 80 or s1 <= s0 or not free(k, 3, 37, f0 + s0 * fh - 10, Ht)) then
					fireEscape(B, Q, v, b, k, 4.5, s0, s1); busy[#busy + 1] = { k, 2, 38, STREET, Ht + 10 }
					break
				end
			end
		end
		v.aired = { false, false, false, false } -- which walls have balconies (nothing else is bolted to those)
		if homes or neon then
			local pl = b.seed % 3
			for k = 1, 4 do
				if v.street[k] or v.room[k] > 1 or k == 1 then
					local way = walls[k].len / 2 -- the middle of each side is left clear for climbing
					for _, t in tiers do
						if not t.plant then
							for _, F in t.walls do
								if F.k == k then
									local w, d = F.len / F.n, t.inn >= 5 and t.inn + 1.4 or 6.6
									for s = t.k0, t.k1 - 1 do
										local y = f0 + s * fh
										if y >= STREET + 20 then
											for i = 0, F.n - 1 do
												local u0, u1 = i * w + w * 0.11, (i + 1) * w - w * 0.11
												local skip = (F.set == t.inn and u0 + F.off < way + 9 and u1 + F.off > way - 9) or w < 20
												if not skip then -- staggered
													if neon then skip = (i * 2 + s + (k - 1)) % 3 ~= 0
													elseif pl == 0 then skip = (i + s) % 2 ~= 0
													elseif pl == 1 then skip = (i + s // 2) % 2 ~= 0
													else skip = (i + s * 2) % 3 == 2 end
												end
												if not skip and free(k, u0 + F.off - 1, u1 + F.off + 1, y - 3, y + 14) then
													balcony(Q, F, u0, u1, y, d, conc, r); v.aired[k] = true
												end
											end
										end
									end
								end
							end
						end
					end
				end
			end
		end
		for _, o in v.bays do -- the bay windows, and their frames: a foot, a head, and a post at each edge
			local F, a, e = walls[o.k], o.c - o.hw, o.c + o.hw
			block(B, F, a, e, o.y0, o.y1, 0, o.d, v.wall, st.mat)
			local y = o.y0
			while y < o.y1 - 10 do
				local lit = hash(b.x0 + o.k, b.y0 + floor(y), 33) < 0.35
				block(B, F, a + 1, e - 1, y + fh * 0.28, min(o.y1 - 2, y + fh * 0.74), o.d, o.d + 0.25, lit and hex("#8a7446") or GLASS, lit and M.Neon or M.SmoothPlastic)
				block(Q, F, a - 0.6, e + 0.6, y + fh - 2, y + fh, 0, o.d + 0.5, conc)
				y += fh
			end
			block(B, F, a - 1, e + 1, o.y0 - 1.6, o.y0, 0, o.d + 0.8, conc); block(B, F, a - 2, e + 2, o.y1, o.y1 + 1.8, 0, o.d + 1.2, conc)
			if o.y0 - 1.6 > STREET + 4 then for _, u in { a + 1, e - 1 } do bar(Q, on(F, u, o.y0 - 1.6, o.d - 0.6), on(F, u, o.y0 - 6.5, 0), 1.2, 1.2, conc, M.Concrete) end end
		end
		if not office and not homes and b.style ~= "station" then -- a sill under the windows near the street, and a hood over them
			local low, top = b.style == "industrial" and 0.55 or 0.25, b.style == "industrial" and 0.84 or 0.76
			local sc = dim(conc, 1.15)
			for _, t in tiers do
				for _, F in t.walls do
					if v.room[F.k] > 0 then
						for s = t.k0, min(t.k1, 4) - 1 do
							local y = f0 + s * fh
							if y >= 30 then
								block(Q, F, 0.17 * F.len / F.n, F.len - 0.17 * F.len / F.n, y + low * fh, y + low * fh + 1.2, 0, 1.4, sc)
								block(Q, F, 0.17 * F.len / F.n, F.len - 0.17 * F.len / F.n, y + top * fh, y + top * fh + 0.9, 0, 1.1, sc)
							end
						end
					end
				end
			end
		end
	end

	-- pipes up the corner, a meter box, and two boxes on the roof above them
	local function services(B, Q, x, z, h)
		local iron = hex("#454853")
		box(B, x, z - 0.8, x + 1.8, z + 4.8, 0, h, iron, M.Metal)
		tube(Q, { x + 1, 0, z + 2 }, { x + 1, h, z + 2 }, 0.9, CAP)
		box(Q, x, z - 1, x + 3.3, z + 6, 14, 24, iron, M.Metal)
		for j = 0, 1 do box(Q, x + 3.3, z + 1 + j * 2, x + 3.8, z + 2 + j * 2, 21, 22, hex(j == 1 and "#00ff96" or "#ff1c35"), M.Neon) end
		box(Q, x + 3.8, z + 8, x + 8, z + 16, 28, 33, DARK, M.Metal)
		for j = 0, 1 do
			local a = x - 12 - j * 12
			box(B, a - 5, z, a + 5, z + 14, h, h + 8, CAP, M.Metal)
			tube(Q, { a, h + 8, z + 7 }, { a, h + 13 + j * 3, z + 7 }, 3.8, iron)
			box(Q, a - 3, z + 14, a + 1, z + 14.4, h + 5, h + 5.5, hex("#00c9ff"), M.Neon)
		end
	end
	local BAGS = { Color3.new(0.025, 0.025, 0.03), Color3.new(0.03, 0.03, 0.035), Color3.new(0.5, 0.52, 0.55), Color3.new(0.1, 0.16, 0.3) }
	local LITTER = { Color3.new(0.75, 0.75, 0.72), Color3.new(0.6, 0.15, 0.12), Color3.new(0.2, 0.35, 0.6), Color3.new(0.7, 0.62, 0.3) }

	local function around(B, Q, b, v)
		local st, R, Ht = v.st, v.R, b.h
		local r = G.rng(b.seed + 77)
		local X0, Z0, X1, Z1 = R.X0, R.Z0, R.X1, R.Z1
		local f0 = st.front and 46 or 0
		local up = round((Ht - f0) / b.fh)
		local busy = G.nightlife(v.district)
		if st.front or b.style == "apartment" or b.style == "industrial" or b.style == "office" or b.style == "station" then services(B, Q, X1, Z0 + 9, Ht) end
		if busy and st.front then
			local light = rgbs(NEON[(v.district:find("Yokochō", 1, true) and 2 or b.seed % 3) + 1])
			box(B, X0 + 4, Z1 + 8.3, X1 - 4, Z1 + 9.3, 38.6, 39.25, light, M.Neon)
			-- wires across the gap to the next building, from two faces only, so each span has one owner
			for _, east in { true, false } do
				local tx, ty = east and b.x1 or (b.x0 + b.x1) // 2, east and (b.y0 + b.y1) // 2 or b.y1
				for n = 1, 5 do
					local o = G.buildingAt(tx + (east and n or 0), ty + (east and 0 or n))
					if o and o ~= b then
						if n > 1 then
							local gap, h = (n - 1) * TS, min(Ht, o.h, 82) - 3
							for j = 0, 3 do
								local off = j * 3 - 5
								local a, d = east and X1 or (tx + 0.5) * TS + off, east and (ty + 0.5) * TS + off or Z1
								cable(B, a, d, a + (east and gap or 7), d + (east and 7 or gap), h - j * 3.5, 3 + hash(tx, ty, j) * 5, j == 1 and 0.48 or 0.24, j == 3 and h > 53 and b.seed % 3 ~= 1)
							end
						end
						break
					end
				end
			end
		end
		local function paved(tx) local k = G.tile(tx, b.y1 + 1); return k == T.SIDEWALK or k == T.PLAZA or k == T.ASPHALT end
		if st.front then
			local ac = hex(pick({ "#7a2327", "#1f4a6e", "#2f5a3c", "#8a6a2a", "#3a3a44" }, r()))
			if Ht > 62 and r() < 0.45 then box(Q, X0 + 3.6, Z1 + 0.2, X0 + 6.4, Z1 + 4.2, 53.5, 56, hex("#c9ccd2"), M.Metal); box(Q, X0 + 4.4, Z1 + 4.2, X0 + 5.6, Z1 + 4.5, 54.2, 55.4, DARK) end -- a camera watching the street
			-- an awning: canvas in broad stripes sloping out over the pavement, a hanging edge, an arm at each end
			local aw = X1 - X0 - 6
			local ns, pale, plain = max(2, round(aw / 7)), busy and CAP or Color3.new(0.8, 0.78, 0.7), r() < 0.4
			bar(B, { (X0 + X1) / 2, 44.4, Z1 }, { (X0 + X1) / 2, 41.4, Z1 + 9.2 }, aw, 0.32, ac, M.Fabric)
			box(B, X0 + 3, Z1 + 9.05, X1 - 3, Z1 + 9.3, 39.2, 41.5, dim(ac, 0.7), M.Fabric)
			if not plain then
				for i = 1, ns - 1, 2 do
					local xa, xb = X0 + 3 + aw * i / ns, X0 + 3 + aw * (i + 1) / ns
					bar(Q, { (xa + xb) / 2, 44.5, Z1 }, { (xa + xb) / 2, 41.5, Z1 + 9.2 }, xb - xa, 0.34, pale, M.Fabric)
					box(Q, xa, Z1 + 9.1, xb, Z1 + 9.36, 39.2, 41.5, dim(pale, 0.7), M.Fabric)
				end
			end
			for _, ax in { X0 + 3.6, X1 - 3.6 } do bar(Q, { ax, 38.5, Z1 }, { ax, 41.5, Z1 + 9 }, 0.45, 0.45, hex("#3a3d44")) end
		end
		if b.style == "container" or b.style == "house" or b.style == "koban" then return end
		for _ = 1, 1 + floor(r() * 3) do -- air conditioners bolted to the side walls
			local east = r() < 0.5
			local z = Z0 + 6 + r() * max(1, Z1 - Z0 - 14)
			local y = f0 + 6 + floor(r() * max(1, up)) * b.fh
			local side = east and 2 or 4
			local u = east and Z1 - z or z - Z0
			local inn = standBack(v, side, y, u)
			local x = east and X1 - inn or X0 - 4 + inn
			if not (y > Ht - 9 or (v.aired and v.aired[side])) then
				r()
				box(Q, x, z, x + 4, z + 7, y, y + 5.5, hex("#9a9ea6"), M.Metal)
				if east then box(Q, x + 4, z + 1, x + 4.3, z + 5, y + 0.8, y + 4.7, DARK) else box(Q, x - 0.3, z + 1, x, z + 5, y + 0.8, y + 4.7, DARK) end
			end
		end
		tube(Q, { X1 + 1, 0, Z1 - 3 }, { X1 + 1, #v.tiers > 1 and STREET or Ht, Z1 - 3 }, 0.8, hex("#3a3d44")) -- the drain pipe
		local ex, my = b.x1 + 1, (b.y0 + b.y1) // 2
		local gk = G.tile(ex, my)
		local function back(k) return k == T.BUILDING or k == T.WALL end
		if (gk == T.ASPHALT or gk == T.PATH or gk == T.CONCRETE) and (back(G.tile(ex + 1, my)) or back(G.tile(ex + 2, my))) and Z1 - Z0 > 70 then -- an alley down the east side
			local function bag(x, y, z, sz, c) blob(Q, x, y + sz * 0.62, z, sz, sz * 0.8, c, M.Plastic) end
			local zd = Z0 + 12 + r() * (Z1 - Z0 - 56)
			r()
			for _ = 1, 6 do r(); r(); r(); r(); r() end
			for _ = 1, 3 do r(); r() end
			for _ = 1, 2 + floor(r() * 4) do bag(X1 + 4 + r() * 12, 0, zd + (r() < 0.5 and -7 - r() * 8 or 31 + r() * 8), 3.4 + r() * 1.8, pick(BAGS, r())) end -- bags that did not fit
			for _ = 1, 1 + floor(r() * 3) do -- cardboard, some of it flattened
				local x, z, w, flat = X1 + 2 + r() * 8, zd + 36 + r() * 16, 5 + r() * 4, r() < 0.4
				if z < Z1 - 8 then box(Q, x, z, x + w, z + w * (0.7 + r() * 0.5), 0, flat and 0.8 or 4 + r() * 4, dim(hex("#9a7a4e"), 0.8 + r() * 0.3), M.Fabric) end
			end
			if r() < 0.6 then -- an old tyre
				local tx2, tz2 = X1 + 5 + r() * 8, zd - 13 - r() * 8
				if tz2 > Z0 + 8 and Q then Draw.disc(Q, tx2, 1.3, tz2, 4.2, Color3.new(0.03, 0.03, 0.035), M.SmoothPlastic).Size = Vector3.new(2.6 * S, 8.4 * S, 8.4 * S) end
			end
			for _ = 1, 5 do local x, z = X1 + 2 + r() * 22, Z0 + 6 + r() * (Z1 - Z0 - 12); box(Q, x, z, x + 1 + r() * 1.6, z + 1 + r() * 1.4, 0.1, 0.5 + r() * 0.8, pick(LITTER, r())) end -- litter
			local zb = Z1 - 30.5 -- the back door, with a bulb over it
			box(B, X1, zb, X1 + 0.7, zb + 13, 0, 28, hex("#2a2c33"), M.Metal); box(Q, X1, zb - 1, X1 + 1.2, zb + 14, 28, 29.5, hex("#16171b"))
			box(Q, X1, zb - 1, X1 + 5, zb + 14, 0, 1.6, hex("#5a5f68"))
			box(B, X1 + 0.6, zb + 5.5, X1 + 2.2, zb + 7.5, 31.5, 33.2, Color3.new(1, 0.78, 0.45), M.Neon); box(Q, X1, zb + 5, X1 + 2.6, zb + 8, 33.2, 34, DARK)
			tube(Q, { X1 + 0.9, 36, Z0 + 4 }, { X1 + 0.9, 36, Z1 - 4 }, 0.6, hex("#4a4d55")); tube(Q, { X1 + 0.9, 0, zb - 6 }, { X1 + 0.9, 36, zb - 6 }, 0.6, hex("#4a4d55")) -- conduit along the wall, and down to the meters
			for k = 0, 1 do local z = zb - 12 - k * 7; box(Q, X1, z, X1 + 2.4, z + 5, 15, 22, hex("#8d9096"), M.Metal) end
			for _ = 1, 2 do local z, y = Z0 + 18 + r() * (Z1 - Z0 - 36), 48 + r() * 30; cable(Q, X1, z, X1 + 32, z + 4, y, 3, 0.25, false) end -- cables slung across
		end
		for _ = 1, floor((X1 - X0) / 44) do -- on the pavement, against the wall
			local x, z = X0 + 10 + r() * (X1 - X0 - 20), Z1 + 4.5
			local tx, what = floor(x / TS), r()
			if not (not paved(tx) or G.tile(tx, b.y1) == T.VEND or r() < 0.35) then
				if what < 0.25 then -- a dustbin
					tube(Q, { x, 0, z }, { x, 9, z }, 2.8, hex(pick({ "#2f4a3a", "#3a3d44", "#27405a" }, r()))); tube(Q, { x, 9, z }, { x, 9.8, z }, 3.1, DARK)
				elseif what < 0.5 then -- a bicycle leant on the wall
					local col = hex(pick({ "#b33a3a", "#3a6ab3", "#d9d2c0", "#2a2c34", "#3a8a5a" }, r()))
					for _, o in { -6, 6 } do tube(Q, { x + o, 4.4, z - 0.3 }, { x + o, 4.4, z + 0.3 }, 4.4, Color3.new(0.03, 0.03, 0.04), M.SmoothPlastic) end
					bar(Q, { x - 6, 4.4, z }, { x - 1.5, 10.5, z }, 0.7, 0.7, col); bar(Q, { x - 1.5, 10.5, z }, { x + 4.5, 10, z }, 0.7, 0.7, col); bar(Q, { x + 4.5, 10, z }, { x + 6, 4.4, z }, 0.7, 0.7, col)
					bar(Q, { x - 1.5, 10.5, z }, { x + 0.5, 4.6, z }, 0.7, 0.7, col); bar(Q, { x + 0.5, 4.6, z }, { x + 4.5, 10, z }, 0.6, 0.6, col)
					box(Q, x - 3, z - 0.9, x, z + 0.9, 11.6, 12.2, DARK); box(Q, x + 4, z - 2.2, x + 4.8, z + 2.2, 12.6, 13.2, DARK)
				elseif what < 0.7 then -- a plant in a pot
					r()
					tube(Q, { x, 0, z }, { x, 4.5, z }, 2.4, hex("#8a5a3a"), M.Slate); blob(Q, x, 8, z, 4.2, 4.6, pick(BUSHC, r()), M.Grass)
				elseif what < 0.84 then -- bottle crates, stacked
					local c2, m = hex(pick({ "#d9b25f", "#2e6da8", "#b3282e" }, r())), 1 + floor(r() * 3)
					for i = 0, m - 1 do box(Q, x - 3, z - 2.2, x + 3, z + 2.2, i * 4.4, i * 4.4 + 4, dim(c2, 1 - i * 0.12), M.Plastic) end
				elseif what < 0.92 then -- a telecoms or power cabinet against the wall
					local wide = r() < 0.5
					box(Q, x - (wide and 6 or 3.5), Z1 + 0.25, x + (wide and 6 or 3.5), Z1 + 3.6, 0, 17, hex("#7d838c"), M.Metal)
				else -- a post box
					box(Q, x - 3, z - 2.6, x + 3, z + 2.6, 0, 15, hex("#b3282e"), M.Metal); box(Q, x - 3.4, z - 3, x + 3.4, z + 3, 15, 16.4, hex("#b3282e"), M.Metal); box(Q, x - 2, z + 2.6, x + 2, z + 2.9, 10.5, 11.5, DARK)
				end
			end
		end
	end

	local Relief = {}
	function Relief.build(B, Q, b)
		local v = plan(b)
		relief(B, Q, b, v)
		around(B, Q, b, v)
	end
	-- A dumpster in an alley, lid thrown back against the wall, and what is piled in and round it. (d: where the simulation has it.)
	function Relief.dumpster(B, Q, d)
		local x0, z0 = d.x - d.hw, d.y - d.hd
		local r = G.rng(floor(d.x) * 31 + floor(d.y))
		local dc = hex(pick({ "#1f4a36", "#243a5a", "#3a3d44", "#5a2a22" }, r()))
		box(B, x0, z0, x0 + 13, z0 + 26, 2, 15, dc, M.Metal)
		box(B, x0, z0 - 0.4, x0 + 1.2, z0 + 26.4, 15, 28, dim(dc, 0.7), M.Metal); box(Q, x0 + 12.9, z0 - 0.6, x0 + 13.8, z0 + 26.6, 12.5, 15.4, dim(dc, 0.7), M.Metal)
		for _, z in { z0 + 6.5, z0 + 13, z0 + 19.5 } do box(Q, x0 + 12.9, z - 0.4, x0 + 13.3, z + 0.4, 3, 12.5, dim(dc, 0.7), M.Metal) end
		for _, o in { { 2, 2 }, { 11, 2 }, { 2, 24 }, { 11, 24 } } do tube(Q, { x0 + o[1], 1.2, z0 + o[2] - 0.6 }, { x0 + o[1], 1.2, z0 + o[2] + 0.6 }, 1.3, Color3.new(0.02, 0.02, 0.025), M.SmoothPlastic) end
		box(Q, x0 + 1, z0 + 0.8, x0 + 12.2, z0 + 25.2, 11, 13.2, Color3.new(0.015, 0.015, 0.02)) -- the dark inside, and what is piled in it
		for _ = 1, 6 do local sz = 3 + r() * 1.6; blob(Q, x0 + 3 + r() * 7.5, 13.5 + r() * 2.5, z0 + 3 + r() * 20, sz, sz * 0.8, pick(BAGS, r()), M.Plastic) end
		box(Q, x0 + 4.4, z0 + 9, x0 + 11.4, z0 + 16, 15.5, 16.4, hex("#8a6a42"), M.Fabric) -- a pizza box on top
		for _ = 1, 3 do local x, z = x0 + 2.4 + r() * 9, z0 + 2 + r() * 22; tube(Q, { x, 14.5, z }, { x + 0.5, 18.5, z + 0.3 }, 0.5, hex("#2f6a40"), M.Glass) end -- bottles
	end
	return Relief
end
