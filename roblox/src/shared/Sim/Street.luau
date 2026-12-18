--!nolint
-- Street furniture, after js/city3d.js: where the utility poles, their wires and the traffic signals stand, and which
-- pavements carry a planter barrier or a hologram totem. The simulation only needs them because people walk round them
-- (G.npcObstacle); the client draws them from the lists made here. Also the loop the megabuildings beyond the map stand on.
return function(G)
	local T, TS, W, H = G.T, G.TS, G.MW, G.MH
	local tile, floor = G.tile, math.floor
	local CPX = 16 * TS

	-- the web game's hash of two whole numbers (and a third to tell uses apart): the same dice for the same tile
	local function imul(a, b)
		local al, ah = a % 65536, a // 65536
		return (al * b % 4294967296 + (ah * b % 65536) * 65536) % 4294967296
	end
	local bxor, rshift = bit32.bxor, bit32.rshift
	local function hash(x, y, k)
		local s = bxor(imul(x % 4294967296, 73856093), imul(y % 4294967296, 19349663), imul((k or 0) + 1, 83492791))
		s = imul(bxor(s, rshift(s, 15)), 2246822519)
		s = imul(bxor(s, rshift(s, 13)), 3266489917)
		return bxor(s, rshift(s, 16)) / 4294967296
	end
	G.hash = hash
	local function has(name, list) for _, w in list do if name:find(w, 1, true) then return true end end return false end
	function G.nightlife(name) return has(name, { "Hanamachi", "Yokochō", "Akai Chō", "Yoru-machi" }) end
	function G.corporate(name) return has(name, { "Chūō", "Shin-Kagerō", "Station" }) end

	local street = { poles = {}, wires = {}, signals = {}, curbs = {} }
	G.street = street
	local near = {} -- what stands in each chunk, for the curbs to keep clear of
	local function note(x, y)
		local key = floor(x / CPX) .. "," .. floor(y / CPX)
		if not near[key] then near[key] = {} end
		table.insert(near[key], { x = x, y = y })
	end
	for _, p in G.props do if p.type ~= "shop" and p.type ~= "sign" then note(p.x, p.y) end end
	for _, s in G.coverSpots do note(s.x, s.y) end
	local function SWK(tx, ty) return tile(tx, ty) == T.SIDEWALK end

	for _, sy in G.SY do -- poles along the north pavement of each street
		local last = nil
		for tx = 9, W - 7, 9 do
			if not SWK(tx, sy - 1) then last = nil
			else
				local x, z = tx * TS + 16, (sy - 1) * TS + 27
				G.npcObstacle(x, z); note(x, z)
				table.insert(street.poles, { x = x, y = z, ns = false })
				if last and x - last < 330 then table.insert(street.wires, { x = (x + last) / 2, y = z, x0 = last, z0 = z, x1 = x, z1 = z }); note((x + last) / 2, z) end
				last = x
			end
		end
	end
	for _, ax in G.AX do -- and the west pavement of each avenue
		local last = nil
		for ty = 12, H - 7, 9 do
			if not SWK(ax - 1, ty) then last = nil
			else
				local x, z = (ax - 1) * TS + 27, ty * TS + 16
				G.npcObstacle(x, z); note(x, z)
				table.insert(street.poles, { x = x, y = z, ns = true })
				if last and z - last < 330 then table.insert(street.wires, { x = x, y = (z + last) / 2, x0 = x, z0 = last, x1 = x, z1 = z }); note(x, (z + last) / 2) end
				last = z
			end
		end
	end
	for _, ax in G.AX do for _, sy in G.SY do -- traffic signals on the corners of every junction
		local go = hash(ax, sy, 9) < 0.5 -- which way has the green
		for _, c in { { ax - 1, sy - 1, 1, 1 }, { ax + 4, sy - 1, -1, 1 }, { ax - 1, sy + 4, 1, -1 }, { ax + 4, sy + 4, -1, -1 } } do
			if SWK(c[1], c[2]) then
				local x, z = c[1] * TS + 16 + c[3] * 11, c[2] * TS + 16 + c[4] * 11
				G.npcObstacle(x, z); note(x, z)
				table.insert(street.signals, { x = x, y = z, sx = c[3], sz = c[4], go = go, ax = ax, sy = sy })
			end
		end
	end end

	-- Only the outer six units of a pavement are dressed. Zebra approaches, service doors and the tile centre stay free.
	local DIRS = { { 0, 1 }, { 1, 0 }, { 0, -1 }, { -1, 0 } }
	local function curb(tx, ty, k)
		local x, z = tx * TS + 16, ty * TS + 16
		local name = G.districtAt(x, z) or ""
		local corp, night = G.corporate(name), G.nightlife(name)
		if not corp and not night and not has(name, { "Kōjō", "Docks", "Port", "Shōtengai", "Higashi-d" }) then return end
		local roll = hash(tx, ty, 94)
		if roll > 0.32 then return end
		for _, d in DIRS do
			local dx, dz = d[1], d[2]
			local nxt = tile(tx + dx, ty + dz)
			local ok = true
			if k == T.SIDEWALK and nxt ~= T.ROAD then ok = false end
			if k == T.PLAZA and nxt ~= T.SIDEWALK and not (nxt == T.ASPHALT and corp) then ok = false end
			if ok and k == T.ASPHALT then -- a service alley with a second clear lane and a continuous wall
				if nxt ~= T.BUILDING or not night or roll > 0.10 then ok = false
				elseif tile(tx - dx, ty - dz) ~= T.ASPHALT or tile(tx - 2 * dx, ty - 2 * dz) ~= T.BUILDING then ok = false end
			end
			if ok then
				if tile(tx - dx, ty - dz) == T.VEND then return end
				for side = -1, 1, 2 do
					if tile(tx + dz * side, ty - dx * side) ~= k or tile(tx + dx + dz * side, ty + dz - dx * side) ~= nxt then return end
				end
				local cx, cz = x + dx * 12, z + dz * 12
				local list = near[floor(cx / CPX) .. "," .. floor(cz / CPX)]
				if list then for _, p in list do if math.abs(p.x - cx) < 18 and math.abs(p.y - cz) < 18 then return end end end
				local totem = k == T.PLAZA or (corp and roll < 0.21)
				local length = totem and 0 or 10
				for u = -length, length, 10 do G.npcObstacle(cx + dz * u, cz - dx * u, 9) end
				table.insert(street.curbs, { x = cx, y = cz, dx = dx, dz = dz, totem = totem, roll = roll, corp = corp })
				return
			end
		end
	end
	for y = 0, H - 1 do for x = 0, W - 1 do
		local k = tile(x, y)
		if k == T.SIDEWALK or k == T.PLAZA or k == T.ASPHALT then curb(x, y, k) end
	end end

	-- A loop round the map `off` units outside it, its corners rounded: the point and the heading s units along it.
	local WX, WZ, TAU = W * TS, H * TS, math.pi * 2
	local function lapLength(off) return 2 * (WX + WZ) + TAU * off end
	local function lap(off, s)
		local q, L = (math.pi / 2) * off, lapLength(off)
		s = s % L
		for _, e in { { WX, 0, -off, 1, 0, WX, 0, -0.25 }, { WZ, WX + off, 0, 0, 1, WX, WZ, 0 }, { WX, WX, WZ + off, -1, 0, 0, WZ, 0.25 }, { WZ, -off, WZ, 0, -1, 0, 0, 0.5 } } do
			if s < e[1] then return e[2] + e[4] * s, e[3] + e[5] * s, math.atan2(e[5], e[4]) end
			s -= e[1]
			if s < q then local t = e[8] * TAU + s / off; return e[6] + math.cos(t) * off, e[7] + math.sin(t) * off, t + math.pi / 2 end
			s -= q
		end
		return 0, -off, 0
	end
	G.skyline = { lap = lap, lapLength = lapLength, lanes = { 1080, 2230 } }
end
