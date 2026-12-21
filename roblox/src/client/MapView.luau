--!nolint
-- MapView: the city as the map shows it. The web game paints every tile into a small picture once (js/tiles.js, MINI: two
-- pixels to the tile) and draws that under the radar and on the city map. There are no pictures to paint here, so the
-- same tiles in the same colours are made of Frames: tiles of one colour are merged into rectangles (about 25,000 for the
-- whole city, against 317,000 tiles), 32 x 32 tiles to a sheet, and a sheet is only made when something shows it.
-- It also draws the marks that go on top (js/hud.js, blips), which the radar and the city map share.
local Ui = require(script.Parent.Ui)
local hex = Ui.hex

local made = nil
return function(G)
	if made then return made end
	local MV = {}
	made = MV
	local T, TS, MW, MH = G.T, G.TS, G.MW, G.MH
	local CH = 32
	MV.CH = CH
	local MINI = {
		[T.GRASS] = "#0b2931", [T.BUSH] = "#0b2931", [T.TREE] = "#124047", [T.WATER] = "#051527",
		[T.ROAD] = "#247183", [T.CROSS] = "#49a7af", [T.SIDEWALK] = "#174057", [T.ASPHALT] = "#112939",
		[T.CONCRETE] = "#18394a", [T.PLAZA] = "#245163", [T.PATH] = "#20616b", [T.GRAVEL] = "#193443",
		[T.WALL] = "#091323", [T.TATAMI] = "#32435b", [T.WOOD] = "#2f3348", [T.BUILDING] = "#080f1c",
		[T.CONTAINER] = "#633048", [T.FENCE] = "#2d5366", [T.VEND] = "#142031", [T.CRATE] = "#43313d",
		[T.LANTERN] = "#fcee0a", [T.DOOR] = "#dc9563", [T.GATE] = "#ff2a4b",
	}
	local COL = {}
	for k, v in MINI do COL[k] = hex(v) end
	local GROUND = hex("#0b2931") -- (grass: what a sheet is before anything is put on it)
	MV.GROUND, MV.SEA = GROUND, hex("#051527")
	local BLACK = Color3.new(0, 0, 0)

	-- The rectangles of one sheet: { x, y, w, h, tile kind, … } in tiles from its corner. Greedy: along the row, then down.
	local rectsOf = {}
	local function rects(cx, cy)
		local key = cy * 64 + cx
		local out = rectsOf[key]
		if out then return out end
		out = {}
		rectsOf[key] = out
		local x0, y0 = cx * CH, cy * CH
		local w, h = math.min(CH, MW - x0), math.min(CH, MH - y0)
		if w <= 0 or h <= 0 then return out end
		local kind, used = {}, {}
		for y = 0, h - 1 do for x = 0, w - 1 do
			local k = G.tile(x0 + x, y0 + y)
			if k == T.BUSH then k = T.GRASS end
			kind[y * CH + x] = k
		end end
		for y = 0, h - 1 do
			local x = 0
			while x < w do
				local i = y * CH + x
				local k = kind[i]
				if used[i] or k == T.GRASS then x += 1
				else
					local x1 = x
					while x1 + 1 < w and kind[y * CH + x1 + 1] == k and not used[y * CH + x1 + 1] do x1 += 1 end
					local y1 = y
					while y1 + 1 < h do
						local ok = true
						for xx = x, x1 do local j = (y1 + 1) * CH + xx; if kind[j] ~= k or used[j] then ok = false; break end end
						if not ok then break end
						y1 += 1
					end
					for yy = y, y1 do for xx = x, x1 do used[yy * CH + xx] = true end end
					local n = #out
					out[n + 1], out[n + 2], out[n + 3], out[n + 4], out[n + 5] = x, y, x1 - x + 1, y1 - y + 1, k
					x = x1 + 1
				end
			end
		end
		return out
	end
	MV.NX, MV.NY = math.ceil(MW / CH), math.ceil(MH / CH)

	-- A layer the size of the whole city at `px` pixels to the tile, inside `parent`. Its sheets are made as they are asked for.
	function MV.sheet(parent, px)
		local layer = Instance.new("Frame")
		layer.Name = "City"; layer.BorderSizePixel = 0; layer.BackgroundColor3 = GROUND; layer.BackgroundTransparency = 0
		layer.Size = UDim2.fromOffset(MW * px, MH * px); layer.Position = UDim2.fromOffset(0, 0)
		layer.Parent = parent
		local Sh = { layer = layer, frames = {}, shown = {}, count = 0 }
		function Sh.ensure(cx, cy)
			if cx < 0 or cy < 0 or cx >= MV.NX or cy >= MV.NY then return nil end
			local key = cy * 64 + cx
			local f = Sh.frames[key]
			if f then return f end
			f = Instance.new("Frame")
			f.BorderSizePixel = 0; f.BackgroundTransparency = 1; f.Position = UDim2.fromOffset(cx * CH * px, cy * CH * px); f.Size = UDim2.fromOffset(CH * px, CH * px); f.Visible = true
			local R = rects(cx, cy)
			for i = 1, #R, 5 do
				local r = Instance.new("Frame")
				r.BorderSizePixel = 0; r.BackgroundColor3 = COL[R[i + 4]] or BLACK
				r.Position = UDim2.fromScale(R[i] / CH, R[i + 1] / CH); r.Size = UDim2.fromScale(R[i + 2] / CH, R[i + 3] / CH)
				r.Parent = f
			end
			f.Parent = layer
			Sh.frames[key] = f; Sh.shown[key] = true; Sh.count += 1
			return f
		end
		-- show the sheets within `reach` tiles of tile (tx, ty), and no others
		function Sh.window(tx, ty, reach)
			local c0, c1 = math.floor((tx - reach) / CH), math.floor((tx + reach) / CH)
			local r0, r1 = math.floor((ty - reach) / CH), math.floor((ty + reach) / CH)
			for key, f in Sh.frames do
				local cx, cy = key % 64, math.floor(key / 64)
				local on = cx >= c0 and cx <= c1 and cy >= r0 and cy <= r1
				if Sh.shown[key] ~= on then Sh.shown[key] = on; f.Visible = on end
			end
			for cy = r0, r1 do for cx = c0, c1 do Sh.ensure(cx, cy) end end
		end
		return Sh
	end

	-- ------------------------------------------------------------ what goes on top: shared by the radar and the city map
	local GOLD, CYAN, PAPER = Ui.GOLD, Ui.CYAN, Ui.PAPER
	local GREEN, PURPLE, COP, COPRED = hex("#7be08f"), hex("#b08aff"), hex("#4a7aff"), hex("#ff3c46")
	local STATE_COL = { patrol = PAPER, investigate = GOLD, search = hex("#ff923a"), alert = Ui.RED, flee = GOLD, leave = Ui.BLUE }
	MV.STATE_COL = STATE_COL
	-- P: a Ui.pool on the layer; put(worldX, worldY) gives where that is on it (kept inside, for the radar).
	function MV.blips(P, put, big, rot)
		local p, t = G.player, G.time
		rot = rot or 0
		local function sq(wx, wy, col, r) local x, y = put(wx, wy); P.rect(x, y, r * 2, r * 2, col) end
		local function elevation(x, y, z)
			local dz = z - (p.z or 0)
			if math.abs(dz) > 12 then P.text(dz > 0 and "▲" or "▼", x + 9, y + (dz > 0 and -6 or 6), 9, CYAN) end
		end
		sq(G.pois.shop.x, G.pois.shop.y, CYAN, big and 4 or 3)
		sq(G.pois.safehouse.x, G.pois.safehouse.y, GREEN, big and 4 or 3)
		for _, k in G.pois.fixers do if big or G.hypot(k.x - p.x, k.y - p.y) < 1100 then sq(k.x, k.y, Color3.fromRGB(255, 61, 110), big and 4 or 3) end end -- hit lists
		for _, h in G.helis do local x, y = put(h.x, h.y); P.text("✚", x, y, 13, Color3.fromRGB(255, 90, 90)) end
		for _, k in G.tanks do local x, y = put(k.x, k.y); P.rect(x, y, 7, 7, Color3.fromRGB(150, 190, 90)) end
		for _, s in G.strikes do local x, y = put(s.x, s.y); P.text("✕", x, y, 12, Color3.fromRGB(255, 40, 40)) end
		for _, n in G.npcs do if n.sniper and not n.dead and n.laser and G.hypot(n.x - p.x, n.y - p.y) < 1100 then local x, y = put(n.x, n.y); P.text("狙", x, y, 9, Color3.fromRGB(255, 40, 50)) end end
		for _, k in G.pois.ink do if big or G.hypot(k.x - p.x, k.y - p.y) < 1100 then sq(k.x, k.y, PURPLE, big and 4 or 3) end end -- tattoo parlours
		for _, q in G.quests do -- open jobs (the radar only shows the ones in range)
			if q.state == "open" and (big or G.hypot(q.x - p.x, q.y - p.y) <= 1100) then
				local x, y = put(q.x, q.y)
				if not big and q.bi ~= nil then local b = G.buildings[q.bi]; if b then elevation(x, y, b.h) end end
				local col = hex(G.QKIND[q.type][1])
				if q.type == "view" or q.type == "charm" then P.rect(x, y, 3, 3, col, big and 0.05 or 0.2)
				else P.rect(x, y, 5, 5, col, big and 0.05 or 0.2, 45) end
			end
		end
		local o = G.objective()
		if o then
			local x, y = put(o.x, o.y)
			elevation(x, y, o.z or 0)
			P.ring(x, y, 5 + math.sin(t * 5) * 1.5, G.active and hex(o.col) or GOLD, 2)
		end
		for i, c in G.contracts do
			if not c.done then
				local x, y = put(c.target.x, c.target.y)
				local on = i == G.tracked
				elevation(x, y, c.target.z or 0)
				P.dot(x, y, on and 4 + math.sin(t * 5) * 1.2 or 2.8, GOLD)
				if big and on then P.text(c.def.name, x + 12 + 60, y - 10, 11, GOLD) end
			end
		end
		for _, c in G.cars do
			if c.type == "police" and c.mode ~= "player" then local x, y = put(c.x, c.y); P.dot(x, y, 3, math.floor(t * 6) % 2 == 1 and COPRED or COP) end
		end
		if G.heat > 0 then for _, n in G.npcs do if n.kind == "cop" and not n.dead then local x, y = put(n.x, n.y); P.dot(x, y, 2.2, COP) end end end
		for _, n in G.npcs do
			if n.tagged and not n.dead then -- those tagged in focus: a diamond, and a tick the way they face
				local x, y = put(n.x, n.y)
				local c = (n.kind == "target" or n.mark) and GOLD or STATE_COL[n.state] or PAPER
				local a, r = n.ang + rot, big and 4 or 3.2
				P.rect(x, y, r * 1.42, r * 1.42, c, 0, 45)
				P.line(x + math.cos(a) * (r + 0.5), y + math.sin(a) * (r + 0.5), x + math.cos(a) * (r + 4.5), y + math.sin(a) * (r + 4.5), 1, c)
			end
		end
		local x, y = put(p.x, p.y) -- and her: an arrowhead, the way she (or the car) is facing
		P.text("▲", x, y, 13, Color3.new(1, 1, 1), 0, false, math.deg((p.car and p.ang or G.cam.yaw) + rot) + 90)
	end
	return MV
end
