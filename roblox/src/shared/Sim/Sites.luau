--!nolint
-- Sites: the five contract locations, their guards and targets. Ported from js/sites.js.
return function(G)
	local T, TS = G.T, G.TS
	local set, rect, box, tile, lantern, pond = G.set, G.rect, G.box, G.tile, G.lantern, G.pond
	local function wp(x, y, wait) return { x = (x + 0.5) * TS, y = (y + 0.5) * TS, wait = wait or 0 } end
	local function each(list, fn) for _, q in list do fn(q[1], q[2], q[3], q[4]) end end
	local function bushes(list) each(list, function(a, b, c, d) for y = b, d do for x = a, c do if tile(x, y) == T.GRASS then set(x, y, T.BUSH) end end end end) end
	local function lamp(x, y, r, clip, col) return G.addLight({ x = x * TS, y = y * TS, r = r, col = col, clip = { clip[1] * TS, clip[2] * TS, clip[3] * TS, clip[4] * TS } }) end
	G.siteDefs = {}
	local function site(def) G.siteDefs[#G.siteDefs + 1] = def end

	-- ============================================================ 1. Shōtengai — the loan shark
	G.lots(11, 47, 32, 55, "shop"); rect(11, 56, 32, 59, T.PLAZA); G.lots(11, 60, 32, 68, "shop")
	each({ { 13, 56 }, { 18, 59 }, { 23, 56 }, { 28, 59 } }, function(x, y) set(x, y, T.CRATE) end)
	for x = 12, 32, 5 do
		G.addLight({ x = x * TS, y = 58 * TS, r = 95, col = "255,90,60" })
		G.props[#G.props + 1] = { type = "chochin", x = x * TS, y = 58 * TS }
	end
	site({
		id = "market", name = "Hebizuka Gorō", title = "Loan shark", place = "Shōtengai arcade", pay = 25000, x = 22 * TS, y = 58 * TS,
		target = { wps = { wp(12, 57, 4), wp(31, 58, 4) }, safe = wp(31, 57), look = "white" },
		guards = { { wps = { wp(13, 58, 4), wp(30, 57, 4) }, speed = 30 }, { wps = { wp(14, 57, 4), wp(29, 58, 4) }, speed = 30 } },
	})

	-- ============================================================ 2. Tsukikage Temple — the councilman
	box(39, 11, 60, 40, T.GRASS)
	set(49, 40, T.GATE); set(50, 40, T.GATE); set(60, 26, T.DOOR)
	rect(49, 24, 50, 39, T.GRAVEL)
	box(43, 14, 56, 22, T.TATAMI); set(49, 22, T.DOOR); set(50, 22, T.DOOR); set(43, 18, T.DOOR)
	rect(43, 23, 56, 23, T.WOOD)
	pond(44.5, 32, 3.2, 2.4)
	each({ { 48, 27 }, { 51, 27 }, { 48, 35 }, { 51, 35 }, { 55, 31 }, { 41, 26 } }, function(x, y) lantern(x, y) end)
	each({ { 41, 13 }, { 58, 13 }, { 41, 38 }, { 58, 38 }, { 56, 28 }, { 54, 35 } }, function(x, y) set(x, y, T.TREE) end)
	bushes({ { 40, 20, 41, 21 }, { 52, 25, 54, 25 }, { 57, 31, 59, 33 }, { 45, 37, 46, 38 }, { 53, 38, 55, 38 }, { 40, 34, 41, 35 }, { 57, 15, 59, 17 }, { 44, 12, 47, 12 } })
	lamp(50, 18.5, 200, { 43, 14, 14, 9 })
	G.props[#G.props + 1] = { type = "torii", x = 50 * TS, y = 41.6 * TS }
	site({
		id = "temple", name = "Sawatari Kenzō", title = "City councilman", place = "Tsukikage Temple", pay = 35000, x = 50 * TS, y = 25 * TS,
		target = { wps = { wp(49, 17, 8), wp(50, 23, 3), wp(48, 31, 6) }, safe = wp(55, 15), look = "grey" },
		guards = {
			{ wps = { wp(49, 37, 2), wp(50, 30, 2) } },
			{ wps = { wp(41, 25), wp(47, 26, 1), wp(47, 36, 1), wp(40, 36) } },
			{ wps = { wp(53, 26), wp(58, 26, 1), wp(58, 36), wp(53, 36, 1) } },
			{ wps = { wp(45, 16), wp(54, 16, 1), wp(54, 20), wp(45, 20, 1) } },
		},
	})

	-- ============================================================ 3. Club Akai Chō — the launderer
	box(70, 49, 92, 66, T.WOOD)
	rect(85, 50, 85, 65, T.WALL); set(85, 57, T.DOOR)
	rect(86, 59, 91, 59, T.WALL); set(88, 59, T.DOOR)
	rect(86, 50, 91, 58, T.TATAMI); rect(86, 60, 91, 65, T.TATAMI)
	set(80, 66, T.DOOR); set(81, 66, T.DOOR); set(88, 49, T.DOOR); set(70, 57, T.DOOR)
	rect(72, 52, 76, 52, T.CRATE); each({ { 74, 60 }, { 79, 62 }, { 82, 55 } }, function(x, y) set(x, y, T.CRATE) end)
	lamp(78, 58, 240, { 70, 49, 16, 18 }, "255,50,150"); lamp(89, 54.5, 150, { 85, 49, 8, 11 }); lamp(89, 63, 120, { 85, 59, 8, 8 })
	G.addLight({ x = 81 * TS, y = 67.6 * TS, r = 120, col = "255,50,150" })
	G.props[#G.props + 1] = { type = "sign", x = 81 * TS, y = 67 * TS, text = "赤い蝶", col = "255,50,150" }
	site({
		id = "club", name = "Akagi Renji", title = "Owner of Club Akai Chō", place = "Akai Chō", pay = 45000, x = 81 * TS, y = 58 * TS,
		target = { wps = { wp(89, 53, 7), wp(89, 63, 7), wp(83, 57, 3) }, safe = wp(90, 64), look = "red" },
		guards = {
			{ wps = { wp(80, 67, 5), wp(82, 67, 5) } },
			{ wps = { wp(72, 54), wp(83, 54, 1), wp(83, 63), wp(72, 63, 1) } },
			{ wps = { wp(78, 58, 3), wp(74, 64, 2), wp(82, 51, 2) } },
			{ wps = { wp(87, 52, 3), wp(90, 56, 3) } },
			{ wps = { wp(72, 47), wp(91, 47, 2) } },
		},
		snipers = { { 71.5 * TS, 46.5 * TS, 0, 0.3 }, { 83.5 * TS, 50.5 * TS, 2.3, 0.6 } },
	})

	-- ============================================================ 4. Minato Docks — the smuggler
	rect(6, 101, 145, 101, T.FENCE)
	for _, ax in G.AX do if ax < 146 then rect(ax, 101, ax + 3, 101, T.CONCRETE) end end -- a way in at the foot of each old avenue; the newer ones never meet this fence
	for i, q in { { 74, 103, 75, 107 }, { 78, 103, 79, 107 }, { 82, 104, 83, 108 }, { 86, 103, 87, 107 }, { 90, 105, 91, 109 }, { 74, 110, 78, 111 }, { 82, 111, 86, 112 },
		{ 108, 103, 109, 107 }, { 112, 105, 113, 109 }, { 116, 103, 120, 104 }, { 116, 107, 120, 108 }, { 123, 104, 124, 108 }, { 110, 112, 114, 113 },
		{ 20, 104, 24, 105 }, { 20, 108, 24, 109 }, { 28, 103, 29, 107 }, { 34, 110, 38, 111 }, { 44, 104, 45, 108 }, { 50, 106, 54, 107 }, { 58, 108, 59, 112 } } do
		rect(q[1], q[2], q[3], q[4], T.CONTAINER)
		G.buildings[#G.buildings + 1] = { x0 = q[1], y0 = q[2], x1 = q[3], y1 = q[4], style = "container", seed = (i - 1) * 7919 + 13 }
	end
	G.building(8, 103, 16, 112, "industrial"); G.building(130, 103, 143, 111, "industrial")
	box(96, 104, 104, 110, T.WOOD); set(96, 107, T.DOOR); set(100, 110, T.DOOR)
	lamp(100.5, 107.5, 140, { 96, 104, 9, 7 })
	each({ { 70, 103 }, { 88, 114 }, { 106, 102.5 }, { 120, 111 }, { 40, 103 }, { 18, 114 }, { 56, 104 }, { 132, 113.5 } }, function(x, y)
		local col = G.lampColor(x * TS, y * TS)
		G.addLight({ x = x * TS, y = y * TS, r = 150, col = col })
		G.props[#G.props + 1] = { type = "lamp", x = x * TS, y = y * TS, col = col }
	end)
	site({
		id = "docks", name = "Dōjima Tatsuo", title = "Smuggler captain", place = "Minato Docks", pay = 55000, x = 100 * TS, y = 108 * TS,
		target = { wps = { wp(101, 106, 8), wp(100, 113, 6), wp(93, 112, 3) }, safe = wp(103, 105), look = "navy" },
		guards = {
			{ wps = { wp(72, 109), wp(72, 103, 1), wp(94, 102, 1), wp(94, 109) } },
			{ wps = { wp(80, 105, 1), wp(80, 109, 1), wp(88, 109), wp(88, 104) } },
			{ wps = { wp(94, 107, 4), wp(94, 105, 3) } },
			{ wps = { wp(106, 105), wp(106, 111, 1), wp(121, 111, 1), wp(121, 105) } },
			{ wps = { wp(76, 114, 2), wp(126, 114, 2) } },
			{ wps = { wp(98, 106, 3), wp(102, 108, 3) } },
		},
		snipers = { { 95.5 * TS, 102.5 * TS, 0, 0.45 }, { 100.5 * TS, 114.5 * TS, -1.57, 0.5 }, { 106.5 * TS, 108.5 * TS, 3.14, 0.6 } },
	})

	-- ============================================================ 5. Kurogane Estate — the oyabun
	local ox, oy = 67, 11
	local function s(x, y, t) set(ox + x, oy + y, t) end
	local function r(a, b, c, d, t) rect(ox + a, oy + b, ox + c, oy + d, t) end
	local function E(x, y, w) return wp(ox + x, oy + y, w) end
	box(ox, oy, ox + 45, oy + 29, T.GRASS)
	s(22, 29, T.GATE); s(23, 29, T.GATE)
	r(22, 14, 23, 28, T.GRAVEL); r(14, 14, 31, 15, T.GRAVEL); r(24, 20, 34, 20, T.GRAVEL); r(10, 7, 13, 7, T.GRAVEL)
	pond(ox + 9, oy + 21, 4, 2.6)
	box(ox + 14, oy + 3, ox + 31, oy + 12, T.TATAMI); r(22, 4, 22, 11, T.WALL)
	s(22, 8, T.DOOR); s(18, 12, T.DOOR); s(27, 12, T.DOOR); s(14, 7, T.DOOR); s(31, 8, T.DOOR)
	r(14, 13, 31, 13, T.WOOD)
	box(ox + 3, oy + 4, ox + 9, oy + 9, T.WOOD); s(9, 7, T.DOOR)
	box(ox + 35, oy + 17, ox + 42, oy + 23, T.TATAMI); s(35, 20, T.DOOR); s(38, 17, T.DOOR)
	r(2, 13, 10, 13, T.WALL); s(6, 13, T.GRASS); r(34, 13, 44, 13, T.WALL); s(40, 13, T.GRASS)
	each({ { 2, 2 }, { 6, 11 }, { 12, 11 }, { 16, 22 }, { 29, 18 }, { 44, 10 }, { 40, 8 }, { 36, 6 }, { 43, 27 }, { 7, 27 }, { 19, 27 }, { 33, 10 }, { 26, 26 }, { 2, 19 } }, function(x, y) s(x, y, T.TREE) end)
	local eb = {}
	for _, q in { { 16, 18, 19, 19 }, { 27, 22, 29, 23 }, { 3, 15, 5, 15 }, { 12, 26, 13, 27 }, { 30, 26, 32, 27 }, { 36, 14, 38, 14 }, { 41, 2, 43, 4 }, { 10, 2, 12, 2 },
		{ 2, 26, 3, 27 }, { 26, 17, 27, 17 }, { 17, 24, 18, 25 }, { 33, 2, 33, 5 }, { 11, 9, 12, 10 }, { 44, 20, 44, 22 }, { 20, 1, 24, 1 }, { 36, 25, 39, 25 }, { 25, 14, 26, 14 } } do
		eb[#eb + 1] = { ox + q[1], oy + q[2], ox + q[3], oy + q[4] }
	end
	bushes(eb)
	each({ { 21, 17 }, { 24, 17 }, { 21, 22 }, { 24, 22 }, { 13, 18 }, { 33, 21 }, { 11, 6 }, { 32, 14 } }, function(x, y) lantern(ox + x, oy + y) end)
	lamp(ox + 18, oy + 7.5, 200, { ox + 14, oy + 3, 9, 10 }); lamp(ox + 27, oy + 7.5, 200, { ox + 22, oy + 3, 10, 10 }); lamp(ox + 39, oy + 20.5, 150, { ox + 35, oy + 17, 8, 7 })
	site({
		id = "estate", name = "Kurogane Jinzaburō", title = "Oyabun of the Kurogane-kai", place = "Kurogane Estate", pay = 80000, x = (ox + 23) * TS, y = (oy + 10) * TS,
		target = { wps = { E(28, 6, 7), E(27, 13, 4), E(38, 20, 8), E(27, 14, 2) }, safe = E(29, 5), look = "purple" },
		guards = {
			{ wps = { E(22, 24), E(22, 18, 1.5), E(26, 18), E(26, 24, 1.5) } },
			{ wps = { E(4, 17), E(14, 17, 1), E(14, 25), E(4, 25, 1) } },
			{ wps = { E(33, 15), E(43, 15, 1), E(43, 25), E(33, 25, 1) } },
			{ wps = { E(15, 13, 2), E(30, 13, 2) } },
			{ wps = { E(16, 5), E(20, 5, 1), E(20, 10), E(16, 10, 1) } },
			{ wps = { E(12, 1, 1), E(33, 1, 1) } },
			{ wps = { E(24, 9, 4), E(24, 6, 4) } },
		},
		snipers = { { (ox + 22.5) * TS, (oy + 16.5) * TS, 1.57, 0.4 }, { (ox + 31.5) * TS, (oy + 15.5) * TS, 3.14, 0.4 }, { (ox + 40.5) * TS, (oy + 13.5) * TS, 1.57, 0.6 }, { (ox + 6.5) * TS, (oy + 13.5) * TS, 1.57, 0.6 } },
	})

	-- hide spots for bodies besides bushes: the estate storehouse
	G.hideRects = { { ox + 4, oy + 5, ox + 8, oy + 8 } }
	G.copPosts = { wp(134, 65, 6), wp(138, 66, 6) }
	G.finishLights()
end
