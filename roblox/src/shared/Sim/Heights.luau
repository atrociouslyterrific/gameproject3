--!nolint
-- Heights: how tall everything is, and the questions that depend on it — what you can stand on, what stops a line of sight
-- or a shot at a given height, which street lamp a shot breaks. In the web game this lived in js/city3d.js beside the code
-- that drew the city; here it is only the part the simulation needs. Buildings are plain boxes of the height the web game
-- gave them (the same random roll), and tiled roofs are hips, as there.
return function(G)
	local T, TS, W, H = G.T, G.TS, G.MW, G.MH
	local tile, floor = G.tile, math.floor
	local CPX = 512
	G.CPX = CPX

	local STY = { -- storeys, storey height
		house = { fl = { 1, 2 }, fh = 38, hip = true },
		shop = { fl = { 1, 2 }, fh = 40, front = true },
		neon = { fl = { 4, 7 }, original = { 3, 5 }, fh = 40, front = true },
		office = { fl = { 8, 16 }, original = { 6, 11 }, fh = 42 },
		industrial = { fl = { 2, 3 }, fh = 44 },
		apartment = { fl = { 5, 8 }, original = { 4, 6 }, fh = 40 },
		mixed = { fl = { 2, 4 }, fh = 40, front = true },
		station = { fl = { 3, 3 }, fh = 44 },
		koban = { fl = { 1, 1 }, fh = 46 },
		container = { fl = { 1, 2 }, fh = 42 },
	}
	G.STY = STY

	-- A hip roof: it hangs `over` past the walls, and rises from all four eaves towards a ridge along the middle of the long way.
	local function hip(X0, Z0, X1, Z1, y, rise, over)
		X0 -= over; Z0 -= over; X1 += over; Z1 += over
		local alongX = (X1 - X0) >= (Z1 - Z0)
		return { x0 = X0, z0 = Z0, x1 = X1, z1 = Z1, y = y, rise = rise, alongX = alongX, half = math.min(X1 - X0, Z1 - Z0) / 2 }
	end
	-- its surface height is its eave height plus a rise that grows with the distance from the nearest edge
	local function hipAt(r, x, z)
		return r.y + r.rise * math.min(1, math.max(0, math.min(x - r.x0, r.x1 - x, z - r.z0, r.z1 - z)) / r.half)
	end

	local bidx = buffer.create(W * H * 4) -- which building stands on each tile (-1: none)
	buffer.fill(bidx, 0, 255)
	G.dumpsters = {}
	local DUMP = { shop = true, neon = true, mixed = true, apartment = true, industrial = true }
	for bi, b in G.buildings do
		local st = STY[b.style] or STY.mixed
		local r = G.rng(b.seed + 11)
		local roll = r()
		local function floorsFor(q) return q[1] + floor(roll * (q[2] - q[1] + 1)) end
		local floors = floorsFor(st.fl)
		local f0 = st.front and 46 or 0
		local up = st.front and floors - 1 or floors
		local Ht = f0 + up * st.fh
		b.h = Ht; b.floors = floors; b.f0 = f0; b.fh = st.fh
		if st.original then b.jobHeight = Ht + (floorsFor(st.original) - floors) * st.fh end -- saved rooftop job ids depend on the original ranking
		local X0, Z0, X1, Z1 = b.x0 * TS, b.y0 * TS, (b.x1 + 1) * TS, (b.y1 + 1) * TS
		if st.hip then b.hip = hip(X0, Z0, X1, Z1, Ht, math.min(X1 - X0, Z1 - Z0) * 0.3, 5) end
		for y = b.y0, b.y1 do for x = b.x0, b.x1 do buffer.writei32(bidx, (y * W + x) * 4, bi) end end
		-- a dumpster in the alley beside some of them: somewhere to leave a body
		if DUMP[b.style] then
			local ym = floor((b.y0 + b.y1) / 2)
			if G.rng(b.seed + 29)() < 0.4 and tile(b.x1 + 1, ym) == T.ASPHALT then
				G.dumpsters[#G.dumpsters + 1] = { x = X1 + 7, y = (ym + 0.5) * TS, hw = 6.5, hd = 13 }
			end
		end
	end

	-- ------------------------------------------------------------ roofed interiors (the roof lifts off while you are inside)
	local ROOFED = {
		{ x0 = 14, y0 = 78, x1 = 19, y1 = 83, wh = 46, wall = "#c9b89a", col = "#6f5a52", rise = 26, over = 8 },    -- safehouse
		{ x0 = 43, y0 = 14, x1 = 56, y1 = 22, wh = 54, wall = "#e6dfcc", col = "#55696c", rise = 64, over = 18 },   -- temple hall
		{ x0 = 70, y0 = 49, x1 = 92, y1 = 66, wh = 54, wall = "#3a2a3c", col = "#22202a", trim = "255,50,150" },    -- club
		{ x0 = 96, y0 = 104, x1 = 104, y1 = 110, wh = 48, wall = "#8d9096", col = "#3d4046" },                      -- dock office
		{ x0 = 81, y0 = 14, x1 = 98, y1 = 23, wh = 52, wall = "#e6dfcc", col = "#5a637a", rise = 56, over = 16 },   -- estate house
		{ x0 = 70, y0 = 15, x1 = 76, y1 = 20, wh = 46, wall = "#d6d0c4", col = "#6f6054", rise = 30, over = 8 },    -- estate storehouse
		{ x0 = 102, y0 = 28, x1 = 109, y1 = 34, wh = 46, wall = "#e6dfcc", col = "#5a637a", rise = 30, over = 10 }, -- tea house
	}
	G.roofed = ROOFED
	function G.buildingAt(tx, ty) -- the building standing on a tile, if any
		if tx < 0 or ty < 0 or tx >= W or ty >= H then return nil end
		local i = buffer.readi32(bidx, (ty * W + tx) * 4)
		return i >= 0 and G.buildings[i] or nil
	end
	local roofIdx = {} -- tile -> roofed interior
	for _, R in ROOFED do
		if R.rise then R.hip = hip(R.x0 * TS, R.y0 * TS, (R.x1 + 1) * TS, (R.y1 + 1) * TS, R.wh, R.rise, R.over) end
		for y = R.y0, R.y1 do for x = R.x0, R.x1 do roofIdx[y * W + x] = R end end
	end
	local function roofedAt(tx, ty) return roofIdx[ty * W + tx] end
	local function surf(R, x, y) if R.hip then return hipAt(R.hip, x, y) end return R.wh + 4 end
	G.roofedAt = roofedAt

	local TOP = { [T.WALL] = 40, [T.FENCE] = 34, [T.CRATE] = 22 } -- height you can stand at on walls, fences and crates
	-- Height of the surface you could stand on at a point: rooftops (following the slope of tiled roofs), wall tops, crates. 0 = none.
	local function topAt(x, y)
		local tx, ty = floor(x / TS), floor(y / TS)
		if tx < 0 or ty < 0 or tx >= W or ty >= H then return 0 end
		local i = ty * W + tx
		local b = buffer.readi32(bidx, i * 4)
		if b >= 0 then local B = G.buildings[b]; return B.hip and hipAt(B.hip, x, y) or B.h end
		local R = roofIdx[i]
		if R then return surf(R, x, y) end
		return TOP[buffer.readu8(G.map, i)] or 0
	end
	G.topAt = topAt
	function G.buildingAt(tx, ty)
		if tx < 0 or ty < 0 or tx >= W or ty >= H then return nil end
		local b = buffer.readi32(bidx, (ty * W + tx) * 4)
		return b >= 0 and G.buildings[b] or nil
	end
	-- Are you indoors at this height — under one of the roofs that lift away?
	function G.underRoof(x, y, z) local R = roofedAt(floor(x / TS), floor(y / TS)); return R ~= nil and z < R.wh - 12 end
	local function blocks(x, y, h) -- does something solid stop a line of sight passing this point at height h?
		local tx, ty = floor(x / TS), floor(y / TS)
		local k = tile(tx, ty)
		if k == T.TREE then return h < 62 end
		if k == T.WALL or k == T.BUILDING or k == T.CONTAINER or k == T.VEND or k == T.CRATE then return h < topAt(x, y) end
		local R = roofedAt(tx, ty)
		return R ~= nil and h >= R.wh and h < surf(R, x, y)
	end
	G.blocks3 = blocks
	function G.los3(x0, y0, h0, x1, y1, h1)
		local dx, dy = x1 - x0, y1 - y0
		local n = math.ceil(G.hypot(dx, dy) / 6)
		for i = 1, n - 1 do if blocks(x0 + dx * i / n, y0 + dy * i / n, h0 + (h1 - h0) * i / n) then return false end end
		return true
	end
	function G.rayDist3(x, y, h, ang, maxd) -- how far a level shot travels at height h
		local cx, cy = math.cos(ang), math.sin(ang)
		local d = 6
		while d < maxd do if blocks(x + cx * d, y + cy * d, h) then return d end; d += 6 end
		return maxd
	end
	function G.rayDistS(x, y, h, ang, slope, maxd) -- the same for a shot that climbs or falls `slope` for every unit it travels
		local cx, cy = math.cos(ang), math.sin(ang)
		local function stops(d) local hh = h + slope * d; return hh <= 0 or blocks(x + cx * d, y + cy * d, hh) end
		local d = 6
		while d < maxd do
			if stops(d) then -- found to within a step; now to within a finger's width
				local a, b = d - 6, d
				for _ = 1, 6 do local mid = (a + b) / 2; if stops(mid) then b = mid else a = mid end end
				return b
			end
			d += 6
		end
		return maxd
	end

	-- ------------------------------------------------------------ street lamps that can be shot out
	local lampsBy, lightOf = {}, {}
	for _, l in G.lights do lightOf[l.x .. "," .. l.y] = l end
	G.lampList = {}
	for _, p in G.props do
		if p.type == "lamp" then
			p.h = p.old and 62 or 78
			p.light = lightOf[p.x .. "," .. p.y] -- (the pool of light this lamp throws: it goes when the lamp does)
			local key = floor(p.x / CPX) .. "," .. floor(p.y / CPX)
			if not lampsBy[key] then lampsBy[key] = {} end
			table.insert(lampsBy[key], p)
			G.lampList[#G.lampList + 1] = p
		end
	end
	local function lampTop(p) return p.old and 63.4 or 77 end
	G.lampTop = lampTop
	-- A shot from (x, y, h) going (dx, dy) along the ground and climbing `slope` per unit, good for `far` units: the first lit lamp it breaks.
	function G.lampHit(x, y, h, dx, dy, slope, far)
		local ex, ey, k = x + dx * far, y + dy * far, 1 / G.hypot(1, slope)
		local best = nil
		for cy = floor((math.min(y, ey) - 12) / CPX), floor((math.max(y, ey) + 12) / CPX) do
			for cx = floor((math.min(x, ex) - 12) / CPX), floor((math.max(x, ex) + 12) / CPX) do
				for _, p in lampsBy[cx .. "," .. cy] or {} do
					if not p.out then
						local lx, ly, lh = p.x - x, p.y - y, lampTop(p) - h
						local t = lx * dx + ly * dy -- how far along the ground the shot has gone when it passes the lamp
						if not (t < 6 or t > far + 6 or (best and t > best.t)) then
							local along = (lx * dx + ly * dy + lh * slope) * k
							local miss = math.sqrt(math.max(0, lx * lx + ly * ly + lh * lh - along * along))
							if miss < (p.old and 4.5 or 6) + t * 0.012 then best = { lamp = p, t = t, h = lampTop(p) } end -- a little kinder at range
						end
					end
				end
			end
		end
		return best
	end
	G.lampsOut = {}
	local function douse(p)
		p.out = true; G.lampsOut[#G.lampsOut + 1] = p
		local l = lightOf[p.x .. "," .. p.y]
		if l then l.off = true end
		if G.onLamp then G.onLamp(p) end -- (the client darkens the lamp it has built)
	end
	function G.lampOut(p)
		if p.out then return end
		local top, pl = lampTop(p), G.player
		douse(p)
		table.insert(G.fx, { type = "spark", x = p.x, y = p.y, h = top, t = 0, dur = 0.14 })
		G.bits(p.x, p.y, top, 12, { 0.75, 0.82, 0.9 }, 46, 0, 0, { r = 0.2, up = 0.15 })  -- glass
		G.bits(p.x, p.y, top, 6, { 1, 0.8, 0.4 }, 95, 0, 0, { r = 0.13, em = 5, up = 0.3 }) -- and a spit of sparks
		local vol = 1 - G.hypot(p.x - pl.x, p.y - pl.y) / 560
		if vol > 0 then G.sfx.glass(vol) end
		G.noise(p.x, p.y, 150)
	end
	function G.lampsReset()
		for _, p in G.lampsOut do
			p.out = false
			local l = lightOf[p.x .. "," .. p.y]
			if l then l.off = false end
			if G.onLamp then G.onLamp(p) end
		end
		G.lampsOut = {}
	end
	function G.lampsRestore(list) -- put out the lamps a save says were shot: {{x, y}, …}
		for _, q in list do
			for _, p in lampsBy[floor(q[1] / CPX) .. "," .. floor(q[2] / CPX)] or {} do
				if p.x == q[1] and p.y == q[2] and not p.out then douse(p) end
			end
		end
	end
end
