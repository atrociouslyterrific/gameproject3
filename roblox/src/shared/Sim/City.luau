--!nolint
-- City: roads, sidewalks and the ordinary districts of Kagerō. Contract sites are added in Sites.
-- Ported from js/city.js. The order of every random draw is kept, so this is the same city the web game builds.
return function(G)
	local T, TS, W, H, AX, SY = G.T, G.TS, G.MW, G.MH, G.AX, G.SY
	local set, rect, tile = G.set, G.rect, G.tile
	local floor = math.floor
	local rnd = G.rng(4242)
	local function px(t) return (t + 0.5) * TS end
	local NEON = { "255,23,90", "0,240,255", "255,140,26", "252,238,10", "101,255,32" }
	G.neonPalette = NEON
	local ZONE = { east = "Higashi-dōri 東通り", shin = "Shin-Kagerō 新陽炎", hills = "Higashiyama 東山", port = "Rinkai Port 臨海", minami = "Minami Danchi 南団地", yoru = "Yoru-machi 夜町", inaka = "Inaka 田舎", mori = "Kitsune Woods 狐の森" }
	local function zoneOf(i, j) -- (i, j count from 0)
		if j <= 3 then return i <= 4 and "east" or i <= 8 and "shin" or j == 3 and "port" or "hills" end
		if j <= 6 then return i <= 4 and "minami" or i <= 10 and "yoru" or j <= 5 and "port" or "mori" end
		return i <= 8 and "inaka" or "mori"
	end
	local function cellIndex(list, t) local k = 1; while k < #list and t >= list[k + 1] do k += 1 end; return k - 1 end
	function G.zoneName(tx, ty)
		if tx > 600 or ty > 466 then return "Kagerō Coast 海岸" end
		return ZONE[zoneOf(math.min(14, cellIndex(AX, tx)), math.min(11, cellIndex(SY, ty)))]
	end
	local function has(s, ...) for _, w in { ... } do if string.find(s, w, 1, true) then return true end end; return false end
	function G.lampColor(x, y, park)
		local district = G.districtAt(x, y)
		if park or has(district, "Temple", "Park") then return "255,164,53" end
		if has(district, "Chūō", "Shin-Kagerō") then return "120,227,255" end
		if has(district, "Hanamachi", "Yokochō", "Minato") then return NEON[3] end
		return "255,198,125"
	end

	-- ------------------------------------------------------------ land, water, rim forest
	rect(0, 0, W - 1, H - 1, T.GRASS)
	for y = 0, H - 1 do for x = 0, W - 1 do
		if x < 5 or x > 601 or y < 5 or y > 467 then
			local r = rnd()
			if r < 0.3 then set(x, y, T.TREE) elseif r < 0.45 then set(x, y, T.BUSH) end
		end
	end end
	rect(0, 0, 2, H - 1, T.WATER)     -- river along the west edge
	rect(0, 116, 157, 127, T.WATER)   -- the old harbour basin
	rect(620, 0, W - 1, H - 1, T.WATER); rect(0, 484, W - 1, H - 1, T.WATER) -- open sea to the east and south
	rect(6, 100, 145, 115, T.CONCRETE) -- dockside

	-- ------------------------------------------------------------ roads, sidewalks, crossings
	for i, ax in AX do -- the old avenues stop at the docks
		rect(ax, 6, ax + 3, i <= 5 and 99 or 463, T.ROAD)
		if i <= 5 then rect(ax, 128, ax + 3, 463, T.ROAD) end
	end
	for _, sy in SY do rect(6, sy, 597, sy + 3, T.ROAD) end
	for y = 5, 465 do for x = 5, 599 do
		if tile(x, y) ~= T.ROAD then
			local near = false
			for oy = -1, 1 do
				for ox = -1, 1 do if tile(x + ox, y + oy) == T.ROAD then near = true; break end end
				if near then break end
			end
			if near then set(x, y, T.SIDEWALK) end
		end
	end end
	local function zebra(x0, y0, x1, y1) for y = y0, y1 do for x = x0, x1 do if tile(x, y) == T.ROAD then set(x, y, T.CROSS) end end end end
	for _, sy in SY do for _, ax in AX do
		if sy ~= SY[1] then zebra(ax, sy - 1, ax + 3, sy - 1) end
		if sy ~= SY[#SY] then zebra(ax, sy + 4, ax + 3, sy + 4) end
		if ax ~= AX[1] then zebra(ax - 1, sy, ax - 1, sy + 3) end
		if ax ~= AX[#AX] then zebra(ax + 4, sy, ax + 4, sy + 3) end
	end end

	-- ------------------------------------------------------------ blocks
	local CX, RY = { { 10, 33 }, { 38, 61 }, { 66, 113 }, { 118, 141 } }, { { 10, 41 }, { 46, 69 }, { 74, 95 } }
	local function lamp(tx, ty, park)
		local x, y = px(tx), px(ty)
		local col = G.lampColor(x, y, park)
		G.props[#G.props + 1] = { type = "lamp", x = x, y = y, col = col, old = park or col == "255,164,53" }
		G.addLight({ x = x, y = y, r = 112, col = col })
	end
	for _, cx in CX do for _, ry in RY do
		local x0, x1, y0, y1 = cx[1], cx[2], ry[1], ry[2]
		rect(x0 + 1, y0 + 1, x1 - 1, y1 - 1, T.ASPHALT)
		local x = x0 + 3
		while x < x1 do lamp(x, y0); lamp(x + 4 > x1 and x1 or x + 4, y1); x += 8 end
		local y = y0 + 6
		while y < y1 - 2 do lamp(x0, y); lamp(x1, y + 3 > y1 and y1 or y + 3); y += 9 end
	end end
	do local x = 12; while x < 145 do lamp(x, 100); lamp(x + 5, 5); x += 11 end end

	local STYLES = { -- max lot size, gap between lots, ground in the gaps
		house = { max = 6, gap = 1, ground = T.PATH }, shop = { max = 7, gap = 1, ground = T.ASPHALT }, neon = { max = 6, gap = 1, ground = T.ASPHALT },
		office = { max = 11, gap = 2, ground = T.PLAZA }, industrial = { max = 10, gap = 2, ground = T.ASPHALT },
		apartment = { max = 8, gap = 1, ground = T.ASPHALT }, mixed = { max = 7, gap = 1, ground = T.ASPHALT },
	}
	local function building(x0, y0, x1, y1, style)
		if style == "house" and x1 - x0 >= 3 and y1 - y0 >= 3 then -- leave a little garden
			rect(x0, y0, x1, y1, T.GRASS)
			if rnd() < 0.6 then set(x1, y0 + floor(rnd() * (y1 - y0)), T.BUSH) end
			if rnd() < 0.4 then set(x0 + floor(rnd() * (x1 - x0)), y1, T.BUSH) end
			x1 -= 1; y1 -= 1
		end
		rect(x0, y0, x1, y1, T.BUILDING)
		local b = { x0 = x0, y0 = y0, x1 = x1, y1 = y1, style = style, seed = floor(rnd() * 1e6) }
		if style == "neon" or (style == "shop" and rnd() < 0.6) or (style == "mixed" and rnd() < 0.4) then
			b.neon = NEON[floor(rnd() * #NEON) + 1]
			G.addLight({ x = ((x0 + x1 + 1) / 2) * TS, y = (y1 + 1) * TS + 10, r = 118, col = b.neon })
		end
		G.buildings[#G.buildings + 1] = b
		return b
	end
	local function lots(x0, y0, x1, y1, style)
		local s, w, h = STYLES[style], x1 - x0 + 1, y1 - y0 + 1
		if w < 2 or h < 2 then return end
		local splitX, splitY = w > s.max and w >= 4 + s.gap, h > s.max and h >= 4 + s.gap
		if splitX and (w >= h or not splitY) then
			local c = math.min(x1 - s.gap - 1, math.max(x0 + 2, x0 + floor(w * (0.35 + rnd() * 0.3))))
			rect(c, y0, c + s.gap - 1, y1, s.ground)
			lots(x0, y0, c - 1, y1, style); lots(c + s.gap, y0, x1, y1, style)
		elseif splitY then
			local c = math.min(y1 - s.gap - 1, math.max(y0 + 2, y0 + floor(h * (0.35 + rnd() * 0.3))))
			rect(x0, c, x1, c + s.gap - 1, s.ground)
			lots(x0, y0, x1, c - 1, style); lots(x0, c + s.gap, x1, y1, style)
		else
			building(x0, y0, x1, y1, style)
		end
	end
	G.lots, G.building = lots, building
	local function pond(cx, cy, rx, ry)
		for y = floor(cy - ry), floor(cy + ry) do for x = floor(cx - rx), floor(cx + rx) do
			if ((x - cx) / rx) ^ 2 + ((y - cy) / ry) ^ 2 <= 1 then set(x, y, T.WATER) end
		end end
	end
	local function lantern(x, y, r) set(x, y, T.LANTERN); G.addLight({ x = px(x), y = px(y), r = r or 125, lantern = true }) end
	local function park(x, y, n) for i = 0, n - 1 do G.parkSpots[#G.parkSpots + 1] = { x = px(x + i * 3), y = px(y), ang = -math.pi / 2 } end end
	G.pond, G.lantern = pond, lantern

	-- Sakuragaoka: quiet houses and gardens
	rect(11, 11, 32, 40, T.GRASS); lots(11, 11, 32, 40, "house")

	-- Tsukimi Park
	rect(119, 11, 140, 40, T.GRASS)
	pond(124.5, 18, 3.5, 2.6); pond(136, 33, 3, 2.2)
	for _ = 1, 26 do local x = 119 + floor(rnd() * 22); local y = 11 + floor(rnd() * 30); if tile(x, y) == T.GRASS then set(x, y, T.TREE) end end
	for _ = 1, 40 do local x = 119 + floor(rnd() * 22); local y = 11 + floor(rnd() * 30); if tile(x, y) == T.GRASS then set(x, y, T.BUSH) end end
	rect(129, 11, 130, 40, T.PATH); rect(119, 25, 140, 26, T.PATH)
	for _, q in { { 128, 24 }, { 131, 27 }, { 128, 33 }, { 131, 17 } } do lantern(q[1], q[2]) end

	-- Hanamachi: neon blocks split by two back alleys; the arms dealer sits where they cross
	lots(39, 47, 48, 56, "neon"); lots(51, 47, 60, 56, "neon"); lots(39, 59, 48, 68, "neon"); lots(51, 59, 60, 68, "neon")
	G.pois.shop = { x = 50 * TS, y = 58 * TS, name = "Kuroneko Arms 黒猫" }
	G.props[#G.props + 1] = { type = "shop", x = 50 * TS, y = 58 * TS }
	-- the people who keep the hit lists, each standing outside a shop
	G.pois.fixers = {
		{ x = 52.5 * TS, y = 58.5 * TS, name = "Gin", place = "outside Kuroneko Arms" },
		{ x = 45.5 * TS, y = 85.5 * TS, name = "Old Mrs Tachibana", place = "Ramen Yokochō" },
		{ x = 20.5 * TS, y = 59.5 * TS, name = "Kazu", place = "Shōtengai arcade" },
	}
	G.addLight({ x = 50 * TS, y = 58 * TS, r = 105, col = NEON[2] })

	-- Akai Chō (east half): neon bars and a car park. The club itself is in Sites.
	lots(95, 47, 112, 57, "neon"); park(98, 62, 4); park(98, 66, 2)

	-- Chūō: office towers, a plaza and the kōban (police box)
	lots(119, 47, 140, 57, "office"); rect(119, 59, 140, 68, T.PLAZA)
	for _, q in { { 121, 61 }, { 126, 66 }, { 131, 61 }, { 122, 67 } } do set(q[1], q[2], T.TREE) end
	building(134, 61, 138, 63, "koban")
	G.pois.koban = { x = px(136), y = px(65) }
	G.addLight({ x = px(136), y = px(64.6), r = 130, col = "120,227,255" })

	-- Tsubaki-sō: your safehouse, a yard, neighbours and a car park
	rect(11, 75, 21, 85, T.GRASS); G.box(14, 78, 19, 83, T.TATAMI); set(16, 83, T.DOOR); set(17, 83, T.DOOR); rect(16, 84, 17, 85, T.GRAVEL)
	for _, q in { { 12, 76 }, { 13, 76 }, { 20, 84 }, { 21, 85 }, { 12, 80 } } do set(q[1], q[2], T.BUSH) end
	set(12, 84, T.TREE); lantern(18, 85, 100)
	G.addLight({ x = 17 * TS, y = 81 * TS, r = 130, clip = { 14 * TS, 78 * TS, 6 * TS, 6 * TS } })
	G.pois.safehouse = { x = 17 * TS, y = 81 * TS, name = "Safehouse 椿荘" }
	lots(23, 75, 32, 85, "house"); lots(11, 87, 20, 94, "apartment"); park(24, 89, 3); park(24, 93, 2)

	-- Ramen Yokochō: shops, a lantern-lit food alley, apartments
	lots(39, 75, 60, 83, "shop"); rect(39, 84, 60, 86, T.PLAZA); lots(39, 87, 60, 94, "mixed")
	for x = 41, 59, 4 do
		set(x, 84, T.CRATE); G.addLight({ x = px(x), y = px(85), r = 85, col = "255,90,60" })
		G.props[#G.props + 1] = { type = "chochin", x = px(x), y = px(84.6) }
	end

	-- Kagerō Station
	rect(67, 75, 112, 94, T.PLAZA); building(72, 76, 107, 85, "station"); rect(67, 92, 112, 94, T.ASPHALT)
	for _, q in { { 70, 89 }, { 80, 90 }, { 90, 89 }, { 100, 90 }, { 110, 89 } } do set(q[1], q[2], T.TREE) end
	for _, x in { 78, 90, 102 } do G.addLight({ x = px(x), y = px(87), r = 150, col = "230,235,255" }) end
	for _, x in { 75, 85, 95 } do G.parkSpots[#G.parkSpots + 1] = { x = px(x), y = px(93), ang = 0, type = "taxi" } end

	-- Kōjō: workshops and a lorry park
	lots(119, 75, 140, 85, "industrial"); park(122, 90, 3)
	G.parkSpots[#G.parkSpots + 1] = { x = px(134), y = px(90), ang = -math.pi / 2, type = "truck" }

	-- ------------------------------------------------------------ the wider city: every block beyond the old town
	local function pickW(list)
		local total = 0
		for _, e in list do total += e[2] end
		local r = rnd() * total
		for _, e in list do r -= e[2]; if r < 0 then return e[1] end end
		return list[1][1]
	end
	local MIX = { -- what a block in each zone may become
		east = { { "mixed", 3 }, { "shop", 2 }, { "apartment", 1 } }, shin = { { "office", 6 }, { "neon", 2 }, { "apartment", 2 }, { "plaza", 1 } }, hills = { { "house", 7 }, { "park", 2 }, { "forest", 1 } },
		port = { { "industrial", 3 }, { "yard", 3 } }, minami = { { "apartment", 6 }, { "shop", 2 }, { "park", 1 }, { "mixed", 1 } }, yoru = { { "neon", 4 }, { "mixed", 3 }, { "apartment", 2 }, { "office", 1 } },
		inaka = { { "farm", 5 }, { "house", 2 }, { "forest", 3 } }, mori = { { "forest", 7 }, { "farm", 2 }, { "park", 1 } },
	}
	local function scatter(c, t, share) for y = c.y0, c.y1 do for x = c.x0, c.x1 do if tile(x, y) == T.GRASS and rnd() < share then set(x, y, t) end end end end
	G.cells = {} -- { i, j, x0, y0, x1, y1 (tiles inside the pavement), zone, kind, x, y (a spot on its south pavement), rx, ry (the road beside that) }
	for j = 0, #SY - 2 do for i = 0, #AX - 2 do
		if not ((i <= 3 and j <= 2) or (i <= 4 and j == 3)) then -- (those are the old town and its docks)
			local zone = zoneOf(i, j)
			local kind = pickW(MIX[zone])
			local rural = kind == "farm" or kind == "forest"
			local c = { i = i, j = j, zone = zone, kind = kind, x0 = AX[i + 1] + 5, y0 = SY[j + 1] + 5, x1 = AX[i + 2] - 2, y1 = SY[j + 2] - 2 }
			c.x = ((c.x0 + c.x1 + 1) / 2) * TS; c.y = (c.y1 + 1.5) * TS; c.rx = c.x; c.ry = (SY[j + 2] + 2) * TS
			G.cells[#G.cells + 1] = c
			local isPark = kind == "park"
			do local x = c.x0 + 2; while x < c.x1 + 1 do lamp(x, c.y0 - 1, isPark); lamp(math.min(x + 4, c.x1 + 1), c.y1 + 1, isPark); x += rural and 18 or 8 end end -- street lamps on the pavement ring
			if not rural then local y = c.y0 + 5; while y < c.y1 - 1 do lamp(c.x0 - 1, y, isPark); lamp(c.x1 + 1, math.min(y + 3, c.y1 + 1), isPark); y += 9 end end
			if kind == "park" then
				rect(c.x0, c.y0, c.x1, c.y1, T.GRASS)
				local pxx = c.x0 + 5 + rnd() * 6; local pyy = c.y0 + 6 + rnd() * 6
				pond(pxx, pyy, 3.4, 2.4)
				rect(floor((c.x0 + c.x1) / 2), c.y0, floor((c.x0 + c.x1) / 2) + 1, c.y1, T.PATH); rect(c.x0, floor((c.y0 + c.y1) / 2), c.x1, floor((c.y0 + c.y1) / 2) + 1, T.PATH)
				scatter(c, T.TREE, 0.05); scatter(c, T.BUSH, 0.08)
				for _ = 1, 4 do
					local x = c.x0 + 2 + floor(rnd() * (c.x1 - c.x0 - 3)); local y = c.y0 + 2 + floor(rnd() * (c.y1 - c.y0 - 3))
					if tile(x, y) == T.GRASS then lantern(x, y) end
				end
			elseif kind == "forest" then
				rect(c.x0, c.y0, c.x1, c.y1, T.GRASS); scatter(c, T.TREE, 0.2); scatter(c, T.BUSH, 0.12)
			elseif kind == "farm" then -- strips of field, a farmhouse in one corner
				rect(c.x0, c.y0, c.x1, c.y1, T.GRASS)
				do local y = c.y0 + 1; while y < c.y1 do rect(c.x0 + 1, y, c.x1 - 1, y, T.GRAVEL); y += 3 end end
				rect(c.x0, c.y0, c.x0 + 8, c.y0 + 7, T.GRASS); building(c.x0 + 1, c.y0 + 1, c.x0 + 6, c.y0 + 5, "house"); lantern(c.x0 + 8, c.y0 + 3, 100)
				for _ = 1, 6 do set(c.x0 + floor(rnd() * (c.x1 - c.x0)), c.y1, T.TREE) end
			elseif kind == "yard" then -- stacks of containers on concrete
				rect(c.x0, c.y0, c.x1, c.y1, T.CONCRETE)
				local y = c.y0 + 1
				while y + 5 < c.y1 do
					local x = c.x0 + 1
					while x + 2 < c.x1 do
						if rnd() < 0.62 then
							rect(x, y, x + 1, y + 4, T.CONTAINER)
							G.buildings[#G.buildings + 1] = { x0 = x, y0 = y, x1 = x + 1, y1 = y + 4, style = "container", seed = floor(rnd() * 1e6) }
						end
						x += 4
					end
					y += 8
				end
			elseif kind == "plaza" then
				rect(c.x0, c.y0, c.x1, c.y1, T.PLAZA)
				for _ = 1, 6 do
					local x = c.x0 + 2 + floor(rnd() * (c.x1 - c.x0 - 3)); local y = c.y0 + 2 + floor(rnd() * (c.y1 - c.y0 - 3))
					set(x, y, T.TREE)
				end
				building(c.x0 + 4, c.y0 + 4, c.x1 - 4, c.y0 + 12, "office")
			else -- built-up: lots of buildings, sometimes with a strip of parking along the south side
				local cars = kind ~= "house" and rnd() < 0.45
				rect(c.x0, c.y0, c.x1, c.y1, kind == "house" and T.GRASS or T.ASPHALT)
				lots(c.x0, c.y0, c.x1, c.y1 - (cars and 4 or 0), kind)
				if cars then park(c.x0 + 2, c.y1 - 1, floor((c.x1 - c.x0 - 2) / 3)) end
			end
		end
	end end

	-- vending machines set into shopfronts
	local VENDS = { shop = true, neon = true, mixed = true, apartment = true, station = true, office = true }
	for _, b in G.buildings do
		if VENDS[b.style] and not (rnd() > 0.45) then
			local x = b.x0 + floor(rnd() * (b.x1 - b.x0 + 1))
			local below = tile(x, b.y1 + 1)
			if below == T.SIDEWALK or below == T.ASPHALT or below == T.PLAZA then
				set(x, b.y1, T.VEND)
				G.addLight({ x = px(x), y = (b.y1 + 1) * TS + 4, r = 72, col = "150,200,255" })
			end
		end
	end

	-- One parked car in five is laid up under a cover: its bay keeps its markings, but it is scenery, not a car to drive.
	G.coverSpots = {}
	local keep = {}
	for i, s in G.parkSpots do
		if not s.type and (i - 1) % 5 == 3 then G.coverSpots[#G.coverSpots + 1] = s else keep[#keep + 1] = s end
	end
	G.parkSpots = keep
end
