--!nolint
-- CityView: Kagerō City as Roblox parts. The buildings' shells are built once (the skyline is always there); everything at
-- street level — ground, walls, trees, lamps, shopfronts, lights — is built in 16-tile chunks around the player and taken
-- away again behind them, as the web game did. Nothing here can be bumped into: the simulation does the colliding.
local Draw = require(script.Parent.Draw)
local S, V, hex, rgbs = Draw.S, Draw.V, Draw.hex, Draw.rgbs
local M = Enum.Material

return function(G)
	local T, TS, W, H = G.T, G.TS, G.MW, G.MH
	local tile, floor = G.tile, math.floor
	local CH = 16
	local CW, CHN = W // CH, H // CH -- 40 x 31 chunks
	local RADIUS, LIGHT_RADIUS = 3, 1

	local root = Instance.new("Folder"); root.Name = "Kagero"; root.Parent = workspace
	local static = Instance.new("Folder"); static.Name = "Static"; static.Parent = root
	local chunksFolder = Instance.new("Folder"); chunksFolder.Name = "Chunks"; chunksFolder.Parent = root

	local View = { root = root }

	-- ------------------------------------------------------------ what stands where, sorted into chunks
	local byChunk = {}
	local function bucket(x, y)
		local cx, cy = math.clamp(floor(x / (CH * TS)), 0, CW - 1), math.clamp(floor(y / (CH * TS)), 0, CHN - 1)
		local k = cy * CW + cx
		local b = byChunk[k]
		if not b then b = { props = {}, lights = {}, buildings = {}, covers = {}, dumpsters = {}, inks = {} }; byChunk[k] = b end
		return b
	end
	for _, p in G.props do table.insert(bucket(p.x, p.y).props, p) end
	for _, l in G.lights do table.insert(bucket(l.x, l.y).lights, l) end
	for _, b in G.buildings do table.insert(bucket((b.x0 + b.x1 + 1) / 2 * TS, (b.y0 + b.y1 + 1) / 2 * TS).buildings, b) end
	for _, c in G.coverSpots do table.insert(bucket(c.x, c.y).covers, c) end
	for _, d in G.dumpsters do table.insert(bucket(d.x, d.y).dumpsters, d) end
	for _, k in G.pois.ink do table.insert(bucket(k.x, k.y).inks, k) end

	-- ------------------------------------------------------------ the buildings' shells, the sea, the road markings
	local Buildings = require(script.Parent.Buildings)(G)
	local gableRoof = Buildings.gableRoof
	local function dim(c, k) return Color3.new(c.R * k, c.G * k, c.B * k) end

	-- Built over several frames, so the loading screen can count it up. step(done, total) is called as it goes.
	function View.buildStatic(step)
		-- the sea, and the land under everything
		local sea = hex("#0b2233")
		for sx = -1, 3 do for sz = -1, 2 do
			Draw.part(static, Vector3.new(2048, 1, 2048), CFrame.new(sx * 2048 + 1024, -1.25, sz * 2048 + 1024), sea, M.SmoothPlastic).Reflectance = 0.15
		end end
		-- lane lines down the middle of every road
		local yellow = hex("#b9a24a")
		local function line(x0, y0, x1, y1)
			local n = math.ceil(math.max(x1 - x0, y1 - y0) * S / 2000)
			for k = 0, n - 1 do
				local ax, ay = x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n
				local bx, by = x0 + (x1 - x0) * (k + 1) / n, y0 + (y1 - y0) * (k + 1) / n
				Draw.part(static, Vector3.new(math.max(0.3, (bx - ax) * S), 0.05, math.max(0.3, (by - ay) * S)), CFrame.new((ax + bx) / 2 * S, 0.03, (ay + by) / 2 * S), yellow, M.SmoothPlastic)
			end
		end
		for i, ax in G.AX do
			local x = (ax + 2) * TS
			if i <= 5 then line(x, 6 * TS, x, 100 * TS); line(x, 128 * TS, x, 464 * TS) else line(x, 6 * TS, x, 464 * TS) end
		end
		for _, sy in G.SY do local y = (sy + 2) * TS; line(6 * TS, y, 598 * TS, y) end
		-- every building's shell: its tiers, plates, crown, fins and boards (see Buildings)
		local total = #G.buildings
		for i, b in G.buildings do
			Buildings.shell(static, b)
			if i % 120 == 0 then step(i, total); task.wait() end
		end
		-- the roofs that lift away while you are indoors
		for _, R in G.roofed do
			local col, over = hex(R.col), R.over or 2
			local x0, y0, x1, y1 = R.x0 * TS - over, R.y0 * TS - over, (R.x1 + 1) * TS + over, (R.y1 + 1) * TS + over
			R.parts = { Draw.box(static, x0, y0, x1, y1, R.wh, R.wh + 4, dim(col, R.hip and 0.6 or 1), M.Slate) }
			if R.hip then for _, w in gableRoof(static, R.hip, over, col) do table.insert(R.parts, w) end end
			if R.trim then table.insert(R.parts, Draw.box(static, x0 - 0.5, y0 - 0.5, x1 + 0.5, y1 + 0.5, R.wh + 1, R.wh + 2.5, rgbs(R.trim), M.Neon)) end
			R.shown = true
		end
		step(#G.buildings, #G.buildings)
	end

	-- ------------------------------------------------------------ one chunk of street
	-- ground: {colour, material, how far its top is below the street}
	local GROUND = {
		{ hex("#1f3d2a"), M.Grass, 0 }, { hex("#5d594e"), M.Pebble, 0 }, { hex("#6b6656"), M.Pebble, 0 }, { hex("#a89a5e"), M.Fabric, 0 },
		{ hex("#6b4a2e"), M.WoodPlanks, 0 }, { hex("#3a3632"), M.Concrete, 0 }, { hex("#12384f"), M.SmoothPlastic, 1.2 }, { hex("#26272d"), M.Concrete, 0 },
		{ hex("#8c908e"), M.Concrete, 0 }, { hex("#56575e"), M.Concrete, 0 }, { hex("#2f3036"), M.Concrete, 0 }, { hex("#4a4c50"), M.Concrete, 0 }, { hex("#505563"), M.Slate, 0 },
	}
	local GCLASS = {
		[T.GRASS] = 1, [T.BUSH] = 1, [T.TREE] = 1, [T.LANTERN] = 1, [T.GRAVEL] = 2, [T.GATE] = 2, [T.PATH] = 3, [T.TATAMI] = 4, [T.WOOD] = 5, [T.DOOR] = 5,
		[T.WALL] = 6, [T.WATER] = 7, [T.ROAD] = 8, [T.CROSS] = 9, [T.SIDEWALK] = 10, [T.ASPHALT] = 11, [T.CONCRETE] = 12, [T.FENCE] = 12, [T.CRATE] = 12, [T.PLAZA] = 13,
		[T.BUILDING] = 0, [T.CONTAINER] = 0, [T.VEND] = 0,
	}
	-- Rectangles of like tiles: cls(i, j) names what each tile of the chunk is (nil or 0: nothing), emit gets each rectangle.
	local function greedy(cls, emit)
		local grid, used = {}, {}
		for j = 0, CH - 1 do for i = 0, CH - 1 do grid[j * CH + i] = cls(i, j) end end
		for j = 0, CH - 1 do for i = 0, CH - 1 do
			local c = grid[j * CH + i]
			if c and c ~= 0 and not used[j * CH + i] then
				local w = 1
				while i + w < CH and grid[j * CH + i + w] == c and not used[j * CH + i + w] do w += 1 end
				local h = 1
				while j + h < CH do
					local ok = true
					for k = 0, w - 1 do if grid[(j + h) * CH + i + k] ~= c or used[(j + h) * CH + i + k] then ok = false; break end end
					if not ok then break end
					h += 1
				end
				for b = 0, h - 1 do for a = 0, w - 1 do used[(j + b) * CH + i + a] = true end end
				emit(c, i, j, w, h)
			end
		end end
	end
	local function thash(x, y) return (bit32.bxor((x * 73856093) % 4294967296, (y * 19349663) % 4294967296) % 1000) / 1000 end
	local WARM, DARKGLASS = Color3.fromRGB(255, 200, 140), hex("#0b0f18")
	local LEAF = { hex("#1e4a2c"), hex("#255a34"), hex("#1a3f28"), hex("#2c5f33") }
	
	local lampView = {} -- lamp prop -> { head, colour }
	local function lampHead(p)
		local v = lampView[p]
		if not v then return end
		v.head.Color = p.out and Color3.fromRGB(12, 12, 14) or v.color
		v.head.Material = p.out and M.SmoothPlastic or M.Neon
	end
	G.onLamp = function(p) -- a lamp shot out, or lit again
		lampHead(p)
		if p.light and p.light.inst then p.light.inst.Enabled = not p.out and p.light.near == true end
	end

	local function buildChunk(cx, cy)
		local model = Instance.new("Model"); model.Name = cx .. "_" .. cy
		local tx0, ty0 = cx * CH, cy * CH
		local chunk = { model = model, lights = {}, cx = cx, cy = cy, lamps = {} }
		-- the ground
		greedy(function(i, j) return GCLASS[tile(tx0 + i, ty0 + j)] end, function(c, i, j, w, h)
			local g = GROUND[c]
			Draw.box(model, (tx0 + i) * TS, (ty0 + j) * TS, (tx0 + i + w) * TS, (ty0 + j + h) * TS, -3 - g[3], -g[3], g[1], g[2])
		end)
		-- what stands on it in runs: walls, fences, stacks of crates
		greedy(function(i, j)
			local x, y = tx0 + i, ty0 + j
			local k = tile(x, y)
			if k == T.WALL then local R = G.roofedAt(x, y); return R and ("R" .. R.wh .. R.wall) or "W" end
			if k == T.FENCE then return "F" end
			if k == T.CRATE then return "C" end
			return nil
		end, function(c, i, j, w, h)
			local x0, y0, x1, y1 = (tx0 + i) * TS, (ty0 + j) * TS, (tx0 + i + w) * TS, (ty0 + j + h) * TS
			local kind = c:sub(1, 1)
			if kind == "W" then Draw.box(model, x0, y0, x1, y1, 0, 40, hex("#6f6a62"), M.Concrete).CastShadow = true
			elseif kind == "R" then Draw.box(model, x0 + 4, y0 + 4, x1 - 4, y1 - 4, 0, tonumber(c:sub(2, 3)), hex(c:sub(4)), M.Concrete).CastShadow = true
			elseif kind == "F" then
				local f = Draw.box(model, x0, y0 + 12, x1, y1 - 12, 0, 34, hex("#6a707b"), M.DiamondPlate)
				f.Transparency = 0.35
			else Draw.box(model, x0 + 3, y0 + 3, x1 - 3, y1 - 3, 0, 22, hex("#6b4a2e"), M.WoodPlanks) end
		end)
		-- what stands on it one at a time: trees, bushes, stone lanterns, vending machines
		for j = 0, CH - 1 do for i = 0, CH - 1 do
			local x, y = tx0 + i, ty0 + j
			local k = tile(x, y)
			local mx, my, hsh = (x + 0.5) * TS, (y + 0.5) * TS, thash(x, y)
			if k == T.TREE then
				local ox, oy = (hsh - 0.5) * 10, (thash(y, x) - 0.5) * 10
				Draw.part(model, Vector3.new(0.9, 9, 0.9), CFrame.new((mx + ox) * S, 4.5, (my + oy) * S), hex("#3a2a1e"), M.Wood)
				local pink = x < 146 and y < 44 and hsh < 0.18 -- a few cherry trees in the old gardens
				Draw.part(model, Vector3.new(7.5 + hsh * 2, 7 + hsh * 2, 7.5 + hsh * 2), CFrame.new((mx + ox) * S, 11.5 + hsh, (my + oy) * S), pink and hex("#c8839c") or LEAF[floor(hsh * 4) + 1], M.Grass, "ball")
			elseif k == T.BUSH then
				Draw.part(model, Vector3.new(6.5, 3.4 + hsh, 6.5), CFrame.new(mx * S, 1.5, my * S), LEAF[floor(hsh * 4) + 1], M.Grass, "ball")
			elseif k == T.LANTERN then
				Draw.part(model, Vector3.new(1.2, 5.5, 1.2), CFrame.new(mx * S, 2.75, my * S), hex("#77746c"), M.Slate)
				Draw.part(model, Vector3.new(1.6, 1.4, 1.6), CFrame.new(mx * S, 6.2, my * S), WARM, M.Neon)
				Draw.part(model, Vector3.new(2.4, 0.5, 2.4), CFrame.new(mx * S, 7.1, my * S), hex("#55534d"), M.Slate)
			elseif k == T.VEND then
				local y1 = (y + 1) * TS
				Draw.box(model, mx - 10, y1, mx + 10, y1 + 7, 0, 30, hex("#1d3a5e"), M.Metal)
				Draw.box(model, mx - 8, y1 + 7, mx + 8, y1 + 7.6, 8, 27, hex("#bfe0ff"), M.Neon)
			end
		end end
		local data = byChunk[cy * CW + cx]
		if data then
			for _, p in data.props do
				if p.type == "lamp" then
					local top = G.lampTop(p)
					local col = rgbs(p.col)
					Draw.part(model, Vector3.new(0.35, top * S, 0.35), CFrame.new(p.x * S, top * S / 2, p.y * S), hex("#2a2c31"), M.Metal)
					local head
					if p.old then head = Draw.part(model, Vector3.new(1.1, 1.3, 1.1), CFrame.new(p.x * S, top * S, p.y * S), col, M.Neon, "ball")
					else head = Draw.part(model, Vector3.new(2.6, 0.45, 1.1), CFrame.new(p.x * S, top * S, p.y * S), col, M.Neon) end
					lampView[p] = { head = head, color = col }; table.insert(chunk.lamps, p)
					lampHead(p)
				elseif p.type == "chochin" then
					Draw.part(model, Vector3.new(0.08, 3, 0.08), CFrame.new(p.x * S, 13.5, p.y * S), hex("#201a18"))
					Draw.part(model, Vector3.new(1.5, 1.9, 1.5), CFrame.new(p.x * S, 11.4, p.y * S), Color3.fromRGB(255, 70, 45), M.Neon, "ball")
				elseif p.type == "torii" then
					local red = hex("#b3261e")
					Draw.box(model, p.x - 34, p.y - 3, p.x - 26, p.y + 3, 0, 78, red, M.Wood)
					Draw.box(model, p.x + 26, p.y - 3, p.x + 34, p.y + 3, 0, 78, red, M.Wood)
					Draw.box(model, p.x - 46, p.y - 4, p.x + 46, p.y + 4, 78, 86, red, M.Wood)
					Draw.box(model, p.x - 38, p.y - 3, p.x + 38, p.y + 3, 62, 67, red, M.Wood)
				elseif p.type == "shop" or p.type == "sign" then
					local col = p.type == "shop" and Color3.fromRGB(0, 240, 255) or rgbs(p.col)
					local board = Draw.box(model, p.x - 34, p.y - 1, p.x + 34, p.y + 1, 52, 70, hex("#0a0c12"), M.SmoothPlastic)
					local text = p.type == "shop" and "黒猫 KURONEKO ARMS" or p.text
					Draw.sign(board, Enum.NormalId.Front, text, col); Draw.sign(board, Enum.NormalId.Back, text, col)
					Draw.box(model, p.x - 35, p.y - 1.4, p.x + 35, p.y + 1.4, 50.5, 52, col, M.Neon)
				end
			end
			for _, k in data.inks do -- a tattoo parlour's sign
				local col = hex("#b08aff")
				Draw.part(model, Vector3.new(0.3, 11, 0.3), CFrame.new(k.x * S, 5.5, (k.y - 14) * S), hex("#2a2c31"), M.Metal)
				local board = Draw.box(model, k.x - 10, k.y - 15, k.x + 10, k.y - 13, 44, 64, hex("#0a0c12"), M.SmoothPlastic)
				Draw.sign(board, Enum.NormalId.Front, "彫", col); Draw.sign(board, Enum.NormalId.Back, "彫", col)
				Draw.box(model, k.x - 11, k.y - 15.4, k.x + 11, k.y - 12.6, 42.5, 44, col, M.Neon)
			end
			for _, c in data.covers do -- a car laid up under a tarpaulin
				Draw.part(model, Vector3.new(21 * S, 14 * S, 44 * S), Draw.at(c.x, 7, c.y, c.ang), hex("#566070"), M.Fabric)
			end
			for _, d in data.dumpsters do
				Draw.box(model, d.x - d.hw, d.y - d.hd, d.x + d.hw, d.y + d.hd, 0, 16, hex("#2f5a3c"), M.Metal)
				Draw.box(model, d.x - d.hw - 0.5, d.y - d.hd - 0.5, d.x + d.hw + 0.5, d.y + d.hd + 0.5, 16, 17.5, hex("#24452e"), M.Metal)
			end
			for _, b in data.buildings do Buildings.detail(model, b) end -- windows, shopfronts, roofs, signs
			for _, l in data.lights do -- the pools of light the simulation hides and exposes you by
				local hgt = l.lantern and 26 or l.clip and 38 or l.r >= 140 and 60 or l.r <= 90 and 30 or 70
				local col = l.col and rgbs(l.col) or WARM
				local holder = Draw.part(model, Vector3.new(0.2, 0.2, 0.2), CFrame.new(l.x * S, hgt * S, l.y * S), col)
				holder.Transparency = 1
				local pl = Draw.light(holder, col, math.clamp(l.r * S * 1.25, 8, 60), l.clip and 1.4 or 1.1)
				pl.Enabled = false
				l.inst = pl; l.near = false
				table.insert(chunk.lights, l)
			end
		end
		model.Parent = chunksFolder
		return chunk
	end
	local function freeChunk(c)
		for _, l in c.lights do l.inst = nil; l.near = false end
		for _, p in c.lamps do lampView[p] = nil end
		c.model:Destroy()
	end

	-- ------------------------------------------------------------ keeping the right chunks standing
	local live, lastKey = {}, nil
	local queue = {}
	local function plan(pcx, pcy)
		queue = {}
		for dy = -RADIUS, RADIUS do for dx = -RADIUS, RADIUS do
			local cx, cy = pcx + dx, pcy + dy
			if cx >= 0 and cy >= 0 and cx < CW and cy < CHN and not live[cy * CW + cx] then queue[#queue + 1] = { cx, cy, dx * dx + dy * dy } end
		end end
		table.sort(queue, function(a, b) return a[3] > b[3] end) -- (nearest last: they are taken from the end)
		for k, c in live do
			local far = math.abs(c.cx - pcx) > RADIUS + 1 or math.abs(c.cy - pcy) > RADIUS + 1
			if far then freeChunk(c); live[k] = nil
			else
				local near = math.abs(c.cx - pcx) <= LIGHT_RADIUS and math.abs(c.cy - pcy) <= LIGHT_RADIUS
				for _, l in c.lights do l.near = near; if l.inst then l.inst.Enabled = near and not l.off end end
			end
		end
	end
	-- Call every frame with where the player is. budget: how many chunks may be built this frame.
	function View.update(px, py, pz, budget)
		local pcx, pcy = floor(px / (CH * TS)), floor(py / (CH * TS))
		local key = pcy * CW + pcx
		if key ~= lastKey then lastKey = key; plan(pcx, pcy) end
		for _ = 1, budget or 1 do
			local q = table.remove(queue)
			if not q then break end
			local k = q[2] * CW + q[1]
			if not live[k] then
				local c = buildChunk(q[1], q[2])
				live[k] = c
				local near = math.abs(c.cx - pcx) <= LIGHT_RADIUS and math.abs(c.cy - pcy) <= LIGHT_RADIUS
				for _, l in c.lights do l.near = near; if l.inst then l.inst.Enabled = near and not l.off end end
			end
		end
		-- indoors, the roof over your head is taken off
		local inside = G.underRoof(px, py, pz) and G.roofedAt(floor(px / TS), floor(py / TS)) or nil
		for _, R in G.roofed do
			local show = R ~= inside
			if R.parts and R.shown ~= show then
				R.shown = show
				for _, part in R.parts do part.Transparency = show and 0 or 1 end
			end
		end
		return #queue
	end
	function View.pending() return #queue end

	return View
end
