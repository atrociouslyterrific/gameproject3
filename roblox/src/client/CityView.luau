--!nolint
-- CityView: Kagerō City as Roblox parts. The buildings' shells, the megabuildings out in the bay and the bridges between
-- the towers are built once (the skyline is always there); everything at street level — ground, walls, trees, lamps,
-- shopfronts, what hangs off the walls, lights — is built in 16-tile chunks around the player and taken away again behind
-- them, as the web game did; and the fine work (balconies, rails, litter, cans in the kiosks) only in the chunks right
-- round the player. Nothing here can be bumped into: the simulation does the colliding.
local Draw = require(script.Parent.Draw)
local S, V, hex, rgbs = Draw.S, Draw.V, Draw.hex, Draw.rgbs
local M = Enum.Material

return function(G)
	local T, TS, W, H = G.T, G.TS, G.MW, G.MH
	local tile, floor = G.tile, math.floor
	local CH = 16
	local CW, CHN = W // CH, H // CH -- 40 x 31 chunks
	local RADIUS, LIGHT_RADIUS, FINE = 3, 1, 1
	-- a phone draws a block less in every direction: it has a quarter of the machine and a screen too small to miss it
	pcall(function() local U = game:GetService("UserInputService"); if U.TouchEnabled and not U.MouseEnabled then RADIUS = 2 end end)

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
		if not b then b = { props = {}, lights = {}, buildings = {}, covers = {}, dumpsters = {}, inks = {}, poles = {}, wires = {}, signals = {}, curbs = {} }; byChunk[k] = b end
		return b
	end
	for _, p in G.props do table.insert(bucket(p.x, p.y).props, p) end
	for _, l in G.lights do table.insert(bucket(l.x, l.y).lights, l) end
	for _, b in G.buildings do table.insert(bucket((b.x0 + b.x1 + 1) / 2 * TS, (b.y0 + b.y1 + 1) / 2 * TS).buildings, b) end
	for _, c in G.coverSpots do table.insert(bucket(c.x, c.y).covers, c) end
	for _, d in G.dumpsters do table.insert(bucket(d.x, d.y).dumpsters, d) end
	for _, k in G.pois.ink do table.insert(bucket(k.x, k.y).inks, k) end
	for _, name in { "poles", "wires", "signals", "curbs" } do for _, q in G.street[name] do table.insert(bucket(q.x, q.y)[name], q) end end

	-- ------------------------------------------------------------ the buildings' shells, the sea, the road markings
	local Buildings = require(script.Parent.Buildings)(G)
	local Furniture = require(script.Parent.Furniture)(G)
	local Relief = require(script.Parent.Relief)(G, Buildings)
	local Skyline = require(script.Parent.Skyline)(G, Buildings)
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
		-- the megabuildings out in the bay, and the bridges between the towers
		Skyline.build(static, function() step(total, total); task.wait() end)
		Skyline.spans(static)
		-- the roofs that lift away while you are indoors
		for _, R in G.roofed do
			local col = hex(R.col)
			local x0, y0, x1, y1 = R.x0 * TS, R.y0 * TS, (R.x1 + 1) * TS, (R.y1 + 1) * TS
			if R.hip then -- tiled, and hanging out over the walls
				local hp = R.hip
				R.parts = Draw.hip(static, hp.x0, hp.z0, hp.x1, hp.z1, hp.y, hp.rise, col, M.Slate)
				table.insert(R.parts, Draw.box(static, hp.x0, hp.z0, hp.x1, hp.z1, hp.y - 3, hp.y, dim(col, 0.5), M.Wood))
			else -- flat, behind a low wall
				local up = dim(col, 1.4)
				R.parts = { Draw.box(static, x0, y0, x1, y1, R.wh, R.wh + 4, col, M.Slate),
					Draw.box(static, x0, y0, x1, y0 + 3, R.wh + 4, R.wh + 9, up, M.Concrete), Draw.box(static, x0, y1 - 3, x1, y1, R.wh + 4, R.wh + 9, up, M.Concrete),
					Draw.box(static, x0, y0 + 3, x0 + 3, y1 - 3, R.wh + 4, R.wh + 9, up, M.Concrete), Draw.box(static, x1 - 3, y0 + 3, x1, y1 - 3, R.wh + 4, R.wh + 9, up, M.Concrete) }
				if R.trim then table.insert(R.parts, Draw.box(static, x0 - 1, y0 - 1, x1 + 1, y1 + 1, R.wh + 5, R.wh + 7, rgbs(R.trim), M.Neon)) end
			end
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
	local WARM, DARKGLASS = Color3.fromRGB(255, 200, 140), hex("#0b0f18")
	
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
		local chunk = { model = model, lights = {}, cx = cx, cy = cy, lamps = {}, signals = {} }
		-- the ground
		greedy(function(i, j) return GCLASS[tile(tx0 + i, ty0 + j)] end, function(c, i, j, w, h)
			local g = GROUND[c]
			local p = Draw.box(model, (tx0 + i) * TS, (ty0 + j) * TS, (tx0 + i + w) * TS, (ty0 + j + h) * TS, -3 - g[3], -g[3], g[1], g[2])
			if c == 8 or c == 11 then p.Reflectance = 0.1 elseif c == 7 then p.Reflectance = 0.2 end -- the road is wet
		end)
		-- what stands on the tiles: walls, gates, fences, crates, stone lanterns, trees, hedges, kiosks
		Furniture.tiles(model, nil, tx0, ty0, CH)
		local data = byChunk[cy * CW + cx]
		if data then
			for _, p in data.props do
				if p.type == "lamp" then
					local head, col = Furniture.lamp(model, nil, p)
					lampView[p] = { head = head, color = col }; table.insert(chunk.lamps, p)
					lampHead(p)
				else Furniture.prop(model, nil, p) end
			end
			for _, k in data.inks do -- a tattoo parlour's sign
				local col = hex("#b08aff")
				Draw.part(model, Vector3.new(0.3, 11, 0.3), CFrame.new(k.x * S, 5.5, (k.y - 14) * S), hex("#2a2c31"), M.Metal)
				local board = Draw.box(model, k.x - 10, k.y - 15, k.x + 10, k.y - 13, 44, 64, hex("#0a0c12"), M.SmoothPlastic)
				Draw.sign(board, Enum.NormalId.Front, "彫", col); Draw.sign(board, Enum.NormalId.Back, "彫", col)
				Draw.box(model, k.x - 11, k.y - 15.4, k.x + 11, k.y - 12.6, 42.5, 44, col, M.Neon)
			end
			for _, c in data.covers do Furniture.covered(model, nil, c) end
			for _, d in data.dumpsters do Relief.dumpster(model, nil, d) end
			for _, b in data.buildings do Buildings.detail(model, b); Relief.build(model, nil, b) end -- windows, shopfronts, roofs, signs, and what hangs off the walls
			for _, q in data.poles do Furniture.pole(model, nil, q) end
			for _, q in data.wires do Furniture.wire(model, nil, q) end
			for _, q in data.signals do local sig = Furniture.signal(model, nil, q); Furniture.tickSignal(sig); table.insert(chunk.signals, sig) end
			for _, q in data.curbs do Furniture.curb(model, nil, q) end
			for _, l in data.lights do -- the pools of light the simulation hides and exposes you by
				local hgt = l.lantern and 26 or l.clip and 38 or l.r >= 140 and 60 or l.r <= 90 and 30 or 70
				local col = l.col and rgbs(l.col) or WARM
				local holder = Draw.part(model, Vector3.new(0.2, 0.2, 0.2), CFrame.new(l.x * S, hgt * S, l.y * S), col)
				holder.Transparency = 1
				local pl = Draw.light(holder, l.col and col:Lerp(WARM, 0.5) or col, math.clamp(l.r * S * 1.25, 8, 60), (l.clip and 1.4 or 1.1) * (l.col and 0.8 or 1)) -- (a coloured lamp tints the street; it does not paint it)
				pl.Enabled = false
				l.inst = pl; l.near = false
				table.insert(chunk.lights, l)
			end
		end
		model.Parent = chunksFolder
		return chunk
	end
	-- the fine work of a chunk: built when the player comes close, taken away when they leave
	local function buildFine(c)
		local model = Instance.new("Model"); model.Name = "Fine"
		local tx0, ty0 = c.cx * CH, c.cy * CH
		Furniture.tiles(nil, model, tx0, ty0, CH)
		local data = byChunk[c.cy * CW + c.cx]
		if data then
			for _, p in data.props do if p.type == "lamp" then Furniture.lamp(nil, model, p) end end
			for _, d in data.dumpsters do Relief.dumpster(nil, model, d) end
			for _, b in data.buildings do Relief.build(nil, model, b) end
			for _, q in data.poles do Furniture.pole(nil, model, q) end
			for _, q in data.wires do Furniture.wire(nil, model, q) end
			for _, q in data.signals do Furniture.signal(nil, model, q) end
			for _, q in data.curbs do Furniture.curb(nil, model, q) end
		end
		model.Parent = c.model
		c.fine = model
	end
	local function freeChunk(c)
		for _, l in c.lights do l.inst = nil; l.near = false end
		for _, p in c.lamps do lampView[p] = nil end
		c.model:Destroy()
	end

	-- ------------------------------------------------------------ keeping the right chunks standing
	local live, lastKey, tick = {}, nil, 0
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
				if c.fine and (math.abs(c.cx - pcx) > FINE or math.abs(c.cy - pcy) > FINE) then c.fine:Destroy(); c.fine = nil end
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
		if #queue == 0 or (budget or 1) > 1 then -- then the fine work of the nearest chunks, one a frame
			for dy = -FINE, FINE do
				local built = false
				for dx = -FINE, FINE do
					local c = live[(pcy + dy) * CW + pcx + dx]
					if c and not c.fine and math.abs(c.cx - pcx) <= FINE and math.abs(c.cy - pcy) <= FINE then buildFine(c); built = true; break end
				end
				if built then break end
			end
		end
		tick += 1
		if tick % 8 == 0 then for _, c in live do for _, sig in c.signals do Furniture.tickSignal(sig) end end end -- the traffic lights change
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
