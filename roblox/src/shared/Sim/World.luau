--!nolint
-- World: the tile grid of Kagerō City, plus queries (collision, sight, light) and pathfinding.
-- Ported from js/world.js. The simulation keeps the web game's own units: a tile is 32 units, x runs east, y runs south,
-- heights are in the same units. The Roblox client scales all of it to studs when it draws.
return function(G)
	G.HS = 0.7 -- how big people stand against the city (see js/world.js)
	local TS, W, H = 32, 640, 496
	local T = {
		GRASS = 0, GRAVEL = 1, WALL = 2, TATAMI = 3, WOOD = 4, WATER = 5, BUSH = 6, TREE = 7, LANTERN = 8, DOOR = 9, GATE = 10,
		ROAD = 11, SIDEWALK = 12, CROSS = 13, BUILDING = 14, ASPHALT = 15, CONCRETE = 16, CONTAINER = 17, FENCE = 18,
		PLAZA = 19, VEND = 20, CRATE = 21, PATH = 22,
	}
	G.TS, G.MW, G.MH, G.T = TS, W, H, T
	G.WORLD_W, G.WORLD_H = W * TS, H * TS
	G.AX = { 6, 34, 62, 114, 142, 170, 206, 246, 290, 330, 374, 418, 462, 506, 550, 594 } -- left edge of each north-south avenue (4 tiles wide)
	G.SY = { 6, 42, 70, 96, 128, 164, 204, 244, 288, 332, 376, 420, 460 } -- top edge of each east-west street
	G.RW = 4
	local NAX, NSY = #G.AX, #G.SY

	local m = buffer.create(W * H)
	G.map = m
	local readu8, writeu8 = buffer.readu8, buffer.writeu8
	local floor, sqrt, max, min = math.floor, math.sqrt, math.max, math.min
	local function hypot(a, b) return sqrt(a * a + b * b) end
	G.hypot = hypot

	function G.set(x, y, t) if x >= 0 and y >= 0 and x < W and y < H then writeu8(m, y * W + x, t) end end
	local function tile(x, y) if x < 0 or y < 0 or x >= W or y >= H then return 2 end return readu8(m, y * W + x) end
	G.tile = tile
	function G.rect(x0, y0, x1, y1, t) for y = y0, y1 do for x = x0, x1 do G.set(x, y, t) end end end
	function G.box(x0, y0, x1, y1, fl) G.rect(x0, y0, x1, y1, T.WALL); G.rect(x0 + 1, y0 + 1, x1 - 1, y1 - 1, fl) end
	function G.rng(seed) return function() seed = (seed * 16807) % 2147483647; return seed / 2147483647 end end

	-- small things the web game got from the browser
	function G.fmt(n) -- 12,345
		local s = tostring(math.floor(n + 0.5))
		local neg = s:sub(1, 1) == "-"
		if neg then s = s:sub(2) end
		local out = s:reverse():gsub("(%d%d%d)", "%1,"):reverse()
		if out:sub(1, 1) == "," then out = out:sub(2) end
		return (neg and "-" or "") .. out
	end
	function G.rgb(hex) -- '#rrggbb' -> {r, g, b} in 0..1
		return { tonumber(hex:sub(2, 3), 16) / 255, tonumber(hex:sub(4, 5), 16) / 255, tonumber(hex:sub(6, 7), 16) / 255 }
	end
	function G.filter(list, keep) local out = {}; for _, v in list do if keep(v) then out[#out + 1] = v end end; return out end
	function G.indexOf(list, v) for i, o in list do if o == v then return i end end; return nil end
	G.sfx = setmetatable({}, { __index = function() return function() end end }) -- sounds: the client fills these in
	-- hooks the client replaces (camera, menus); the defaults let the simulation run on its own
	function G.kick() end
	function G.camSnap() end
	function G.aimPoint(maxd) local p = G.player; local d = maxd or 280; return { x = p.x + math.cos(p.ang) * d, y = p.y + math.sin(p.ang) * d } end
	function G.playerDied() end
	function G.endGame() end
	function G.openShop() end
	function G.openInk() end

	G.buildings = {} -- {x0,y0,x1,y1,style,seed}  (tile coords, inclusive)
	G.props = {}     -- {type,x,y,...}            (pixel coords)
	G.parkSpots = {} -- {x,y,ang,type?}           parked cars
	G.pois = {}      -- named points of interest

	-- ---------------------------------------------------------------- lights
	local CELL, lightGrid = 256, {}
	G.lights = {}
	function G.addLight(l) G.lights[#G.lights + 1] = l; return l end
	function G.finishLights()
		table.clear(lightGrid)
		for _, l in G.lights do
			for cy = floor((l.y - l.r) / CELL), floor((l.y + l.r) / CELL) do
				for cx = floor((l.x - l.r) / CELL), floor((l.x + l.r) / CELL) do
					local k = cx + cy * 4096
					local list = lightGrid[k]
					if not list then list = {}; lightGrid[k] = list end
					list[#list + 1] = l
				end
			end
		end
	end

	-- ---------------------------------------------------------------- queries
	local function setOf(list) local s = {}; for _, v in list do s[v] = true end; return s end
	local SOLID = setOf({ T.WALL, T.WATER, T.TREE, T.LANTERN, T.BUILDING, T.CONTAINER, T.FENCE, T.VEND, T.CRATE })
	local OPAQUE = setOf({ T.WALL, T.TREE, T.BUILDING, T.CONTAINER })
	local CIVWALK = setOf({ T.SIDEWALK, T.CROSS, T.PLAZA, T.PATH })
	local function solidTile(tx, ty) return SOLID[tile(tx, ty)] == true end
	local function solidAt(px, py) return SOLID[tile(floor(px / TS), floor(py / TS))] == true end
	local function opaqueAt(px, py) return OPAQUE[tile(floor(px / TS), floor(py / TS))] == true end
	G.solidTile, G.solidAt, G.opaqueAt = solidTile, solidAt, opaqueAt
	function G.tileAt(px, py) return tile(floor(px / TS), floor(py / TS)) end
	function G.civTile(tx, ty) return CIVWALK[tile(tx, ty)] == true end
	function G.free(x, y, r)
		return not (solidAt(x - r, y - r) or solidAt(x + r, y - r) or solidAt(x - r, y + r) or solidAt(x + r, y + r))
	end

	local function los(x0, y0, x1, y1)
		local dx, dy = x1 - x0, y1 - y0
		local n = math.ceil(hypot(dx, dy) / 6)
		for i = 1, n - 1 do if opaqueAt(x0 + dx * i / n, y0 + dy * i / n) then return false end end
		return true
	end
	G.los = los
	function G.rayDist(x, y, ang, maxd)
		local cx, cy = math.cos(ang), math.sin(ang)
		local d = 6
		while d < maxd do if opaqueAt(x + cx * d, y + cy * d) then return d end; d += 6 end
		return maxd
	end
	function G.lightAt(x, y)
		local list = lightGrid[floor(x / CELL) + floor(y / CELL) * 4096]
		if not list then return 0 end
		local best = 0
		for _, l in list do
			if not l.off then -- (off: a lamp that has been shot out)
				local d = hypot(l.x - x, l.y - y)
				if d < l.r then
					local v = (1 - d / l.r) ^ 1.5 -- falls to nothing at the edge of the pool, so the dark between lamps is really dark
					if v > best and los(l.x, l.y, x, y) then best = v end
				end
			end
		end
		return best
	end

	local DIST = {
		{ "Sakuragaoka 桜ヶ丘", "Tsukikage Temple 月影寺", "Kurogane Estate 黒鉄邸", "Tsukimi Park 月見公園" },
		{ "Shōtengai 商店街", "Hanamachi 花街", "Akai Chō 赤い蝶", "Chūō 中央" },
		{ "Tsubaki-sō 椿荘", "Ramen Yokochō 横丁", "Kagerō Station 陽炎駅", "Kōjō 工場" },
	}
	function G.districtAt(px, py)
		local tx, ty = px / TS, py / TS
		if tx >= 146 or ty >= 128 then return G.zoneName(tx, ty) end
		if ty >= 100 then return "Minato Docks 港" end
		return DIST[ty < 44 and 1 or ty < 72 and 2 or 3][tx < 36 and 1 or tx < 64 and 2 or tx < 116 and 3 or 4]
	end

	-- ---------------------------------------------------------------- road graph (intersections)
	-- i, j and id count from 0, as they did; the list itself counts from 1.
	G.nodes = {}
	for j, sy in G.SY do for i, ax in G.AX do
		G.nodes[#G.nodes + 1] = { i = i - 1, j = j - 1, id = (j - 1) * NAX + (i - 1), x = (ax + 2) * TS, y = (sy + 2) * TS }
	end end
	function G.nodeAt(i, j) if i < 0 or j < 0 or i >= NAX or j >= NSY then return nil end return G.nodes[j * NAX + i + 1] end
	-- two intersections are joined only if there really is road between them (the old avenues stop at the harbour)
	local function joined(a, b) return tile(floor((a.x + b.x) / 2 / TS), floor((a.y + b.y) / 2 / TS)) == T.ROAD end
	function G.nodeNeighbors(n)
		if not n.nb then
			n.nb = {}
			for _, d in { { 1, 0 }, { -1, 0 }, { 0, 1 }, { 0, -1 } } do
				local o = G.nodeAt(n.i + d[1], n.j + d[2])
				if o and joined(n, o) then n.nb[#n.nb + 1] = o end
			end
		end
		return n.nb
	end
	function G.nearestNode(x, y)
		local best, bd = G.nodes[1], math.huge
		for _, n in G.nodes do local d = hypot(n.x - x, n.y - y); if d < bd then bd = d; best = n end end
		return best
	end
	function G.farthestNode(from)
		local best, bd = G.nodes[1], -1
		for _, n in G.nodes do local d = hypot(n.x - from.x, n.y - from.y); if d > bd then bd = d; best = n end end
		return best
	end
	function G.nodePath(a, b) -- breadth-first over intersections
		local prev, seen, q, qi = {}, { [a.id] = true }, { a }, 1
		while qi <= #q do
			local c = q[qi]; qi += 1
			if c == b then break end
			for _, n in G.nodeNeighbors(c) do if not seen[n.id] then seen[n.id] = true; prev[n.id] = c; q[#q + 1] = n end end
		end
		local out, c = {}, b
		while c do table.insert(out, 1, c); c = prev[c.id] end
		return out
	end

	-- ---------------------------------------------------------------- A* on tiles (binary heap, 8-directional, no corner cutting)
	local DIRS = { { 1, 0 }, { -1, 0 }, { 0, 1 }, { 0, -1 }, { 1, 1 }, { 1, -1 }, { -1, 1 }, { -1, -1 } }
	local gs, came, stamp, gen = {}, {}, {}, 0 -- (scores are good only where the stamp is this search's)
	local hk, hf, hn = {}, {}, 0
	local function push(k, f)
		hn += 1
		local i = hn
		hk[i] = k; hf[i] = f
		while i > 1 do
			local p = i // 2
			if hf[p] <= hf[i] then break end
			hk[p], hk[i] = hk[i], hk[p]; hf[p], hf[i] = hf[i], hf[p]
			i = p
		end
	end
	local function pop()
		local top = hk[1]
		hk[1] = hk[hn]; hf[1] = hf[hn]; hn -= 1
		local i = 1
		while true do
			local l, r, k = 2 * i, 2 * i + 1, i
			if l <= hn and hf[l] < hf[k] then k = l end
			if r <= hn and hf[r] < hf[k] then k = r end
			if k == i then break end
			hk[k], hk[i] = hk[i], hk[k]; hf[k], hf[i] = hf[i], hf[k]
			i = k
		end
		return top
	end
	function G.findPath(sx, sy, ex, ey, maxIter)
		maxIter = maxIter or 6000
		local s0x, s0y = floor(sx / TS), floor(sy / TS)
		local e0x, e0y = floor(ex / TS), floor(ey / TS)
		if solidTile(e0x, e0y) then -- snap the goal to the nearest walkable tile
			local fx, fy
			for r = 1, 4 do
				for oy = -r, r do
					for ox = -r, r do
						if not solidTile(e0x + ox, e0y + oy) then fx, fy = e0x + ox, e0y + oy; break end
					end
					if fx then break end
				end
				if fx then break end
			end
			if not fx then return {} end
			e0x, e0y = fx, fy
		end
		if s0x < 0 or s0y < 0 or s0x >= W or s0y >= H then return {} end
		gen += 1; hn = 0
		local sk, ek = s0y * W + s0x, e0y * W + e0x
		gs[sk] = 0; stamp[sk] = gen; came[sk] = -1
		push(sk, 0)
		local it, bestK, bestH = 0, sk, math.huge
		while hn > 0 and it < maxIter do
			it += 1
			local c = pop()
			local cx, cy = c % W, c // W
			if c == ek then bestK = ek; break end
			local h0 = hypot(e0x - cx, e0y - cy)
			if h0 < bestH then bestH = h0; bestK = c end
			local gc = gs[c]
			for _, d in DIRS do
				local dx, dy = d[1], d[2]
				local nx, ny = cx + dx, cy + dy
				if not solidTile(nx, ny) and not (dx ~= 0 and dy ~= 0 and (solidTile(cx + dx, cy) or solidTile(cx, cy + dy))) then
					local nk = ny * W + nx
					local ng = gc + ((dx ~= 0 and dy ~= 0) and 1.414 or 1)
					if stamp[nk] ~= gen or ng < gs[nk] then
						stamp[nk] = gen; gs[nk] = ng; came[nk] = c
						push(nk, ng + hypot(e0x - nx, e0y - ny))
					end
				end
			end
		end
		local out, k = {}, bestK -- if the goal was unreachable in budget, walk toward the closest tile found
		while k ~= sk and k ~= -1 do
			table.insert(out, 1, { x = ((k % W) + 0.5) * TS, y = ((k // W) + 0.5) * TS })
			k = came[k]
		end
		return out
	end
end
