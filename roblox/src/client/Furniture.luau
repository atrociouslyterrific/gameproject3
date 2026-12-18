--!nolint
-- Furniture: what stands on the tiles and along the streets, after tileGeom(), propGeom(), kiosk(), curb() and the street
-- furniture of js/city3d.js — garden walls with their caps, gates, fences, crates, stone lanterns, cedars and cherry trees,
-- hedges, vending kiosks, street lamps, paper lanterns, torii, shop signs, utility poles and their wires, traffic signals,
-- planter barriers and hologram totems. B takes what shows from down the street, Q the fine work built only close by.
local Draw = require(script.Parent.Draw)
local S, hex, rgbs = Draw.S, Draw.hex, Draw.rgbs
local M = Enum.Material

return function(G)
	local T, TS = G.T, G.TS
	local tile, floor, min, max = G.tile, math.floor, math.min, math.max
	local hash = G.hash
	local TAU = math.pi * 2
	local NEON = G.neonPalette
	local DARK, CREAM, CAP, WOOD, GATE, STONE = hex("#1c1d22"), hex("#d9d2bf"), hex("#30333f"), hex("#5a4630"), hex("#8a2a2e"), hex("#8b8b86")
	local PINKS = { hex("#e9a6bd"), hex("#f3c4d3"), hex("#d98aa6") }
	local GREENS = { hex("#2a5a3a"), hex("#346c46"), hex("#234c32") }
	local CEDAR = { hex("#1c4630"), hex("#22543a"), hex("#173a28") }
	local BUSHC = { hex("#1f5236"), hex("#27633f"), hex("#1a4630") }
	local function pick(list, r) return list[floor(r * #list) % #list + 1] end
	local function dim(c, k) return Color3.new(min(1, c.R * k), min(1, c.G * k), min(1, c.B * k)) end
	local function box(P, x0, z0, x1, z1, y0, y1, col, mat) if P then return Draw.box(P, x0, z0, x1, z1, y0, y1, col, mat or M.Concrete) end return nil end
	local function bar(P, a, b, w, t, col, mat) if P then return Draw.bar(P, a, b, w, t or w, col, mat) end return nil end
	local function tube(P, a, b, r, col, mat) if P then return Draw.tube(P, a, b, r, col, mat) end return nil end
	local function blob(P, x, h, y, rx, ry, col, mat) if P then return Draw.blob(P, x, h, y, rx, ry, col, mat) end return nil end

	local F = {}

	-- ------------------------------------------------------------ tiles
	local function wallish(x, y) local k = tile(x, y); return k == T.WALL or k == T.DOOR or k == T.GATE end
	-- a wall tile is a thin run, or a hub with arms towards its neighbours: 'h', 'v' or nil (a hub)
	local function runOf(tx, ty)
		local l, r, u, d = wallish(tx - 1, ty), wallish(tx + 1, ty), wallish(tx, ty - 1), wallish(tx, ty + 1)
		if l and r and not u and not d then return "h" end
		if u and d and not l and not r then return "v" end
		return nil
	end
	local function wallPiece(B, R, a, b, c, d)
		if R then local w = box(B, a, b, c, d, 0, R.wh, hex(R.wall)); if w then w.CastShadow = true end
		else box(B, a, b, c, d, 0, 34, CREAM); box(B, a - 3, b - 3, c + 3, d + 3, 34, 40, CAP, M.Slate) end
	end
	local function kiosk(B, Q, tx, ty)
		local X, Z, variant = tx * TS + 16, (ty + 1) * TS - 2, hash(tx, ty) < 0.5
		local trim, screen = hex(variant and "#fcee0a" or "#ff1745"), hex(variant and "#00f0ff" or "#ff1487")
		local steel, ink, VK = hex("#10151e"), hex("#020408"), 0.68
		local function kb(P, a, b, c, d, e, f, col, mat) return box(P, X + a * VK, Z + c * VK, X + d * VK, Z + f * VK, b * VK, e * VK, col, mat or M.Metal) end
		local function panel(P, a, b, d, e, f, col, mat) return kb(P, a, b, f - 0.12, d, e, f + 0.12, col, mat or M.Neon) end
		kb(B, -11, 0, 0, 11, 32, 10, hex("#090d15")); kb(Q, -11.3, 0, -0.2, 11.3, 1.6, 11.3, ink)
		kb(B, -11, 29.5, 9.4, 11, 32, 12.3, steel)
		for _, x in { -10.3, 10.3 } do kb(Q, x - 0.7, 1.6, 9, x + 0.7, 30, 12.1, steel); kb(B, x - 0.43, 2, 12, x + 0.43, 29.5, 12.25, trim, M.Neon) end
		panel(B, -10, 31.1, 10, 31.6, 12.31, trim)
		kb(Q, -9.7, 11, 10, 4.3, 29.6, 10.3, ink)
		for row = 0, 2 do -- a recessed bay: shelves of cans under tinted glass
			local h = 12 + row * 5
			kb(Q, -9.65, h - 1, 10, 4, h, 12.1, steel)
			panel(Q, -9.5, h - 0.78, 3.8, h - 0.48, 12.13, screen)
			for j = 0, 5 do
				local x, col = -8.45 + j * 2.05, rgbs(NEON[(j // 2 + row + tx) % 4 + 1])
				tube(Q, { X + x * VK, h * VK, Z + 11 * VK }, { X + x * VK, (h + 3.55) * VK, Z + 11 * VK }, 0.8 * VK, dim(col, 0.7), M.Neon)
			end
		end
		local glass = kb(B, -9.6, 11, 12.1, 4, 29.5, 12.25, hex("#020814"), M.Glass); if glass then glass.Transparency = 0.6 end
		panel(Q, -9.45, 11, -9.14, 29.4, 12.3, screen); panel(Q, 3.56, 11, 3.86, 29.4, 12.3, screen)
		kb(B, 4, 8, 10, 9.65, 29.6, 12, steel)
		local ad = kb(B, 4.35, 13, 12, 9.35, 29.2, 12.2, ink, M.SmoothPlastic)
		if ad then Draw.sign(ad, Enum.NormalId.Back, variant and "飲\n料" or "酒\n茶", trim) end
		panel(Q, 5, 9, 8.7, 9.33, 12.12, screen)
		kb(B, -9.7, 1.6, 10, 9.7, 11, 12, steel)
		panel(B, -9, 7.2, 3.4, 7.8, 11.99, trim); panel(Q, -8.8, 3.15, 3.25, 3.48, 12.02, screen)
		kb(Q, 4, 3, 10, 9.65, 8, 12, ink)
	end
	local function tree(B, Q, tx, ty, x, z)
		local function h(n) return hash(tx, ty, n) end
		local n = 0
		for _, d in { { -1, 0 }, { 1, 0 }, { 0, -1 }, { 0, 1 } } do if tile(tx + d[1], ty + d[2]) == T.TREE then n += 1 end end
		if n >= 2 then -- woodland: cedars, boughs in drooping tiers
			local s = 0.9 + h(3) * 0.7
			local top = 62 * s
			tube(B, { x, 0, z }, { x, top * 0.5, z }, 2.4 * s, hex("#3a2a20"), M.Wood)
			for k = 0, 2 do
				local y, size = top * (0.34 + k * 0.25), (17 - k * 5) * s
				blob(k == 1 and Q or B, x, y, z, size, top * 0.19, dim(pick(CEDAR, h(20 + k)), 1.25), M.Grass)
			end
			blob(Q, x, top * 0.96, z, 4 * s, top * 0.1, dim(pick(CEDAR, h(24)), 1.25), M.Grass)
			return
		end
		local blossom = h(3) >= 0.25
		local pal = blossom and PINKS or GREENS
		local ht = 26 + h(4) * 8
		local bx, bz = x + (h(5) - 0.5) * 4, z + (h(6) - 0.5) * 4
		tube(B, { x, 0, z }, { bx, ht + 3, bz }, 2.5, hex("#33261d"), M.Wood)
		for k = 0, 3 do -- boughs spreading from the top of the trunk
			local a, r = h(30 + k) * TAU + k * 1.6, 10 + h(34 + k) * 9
			bar(Q, { bx, ht - 2, bz }, { bx + math.cos(a) * r, ht + 9 + h(38 + k) * 10, bz + math.sin(a) * r }, 2, 2, hex("#33261d"), M.Wood)
		end
		local oy = ht + 20 -- the crown: a flattened ball, and lumps standing off it
		blob(B, bx, oy, bz, 21, 13.5, pal[1], blossom and M.Fabric or M.Grass)
		for k = 0, 3 do
			local a, e = h(50 + k) * TAU, math.acos(1 - 2 * h(80 + k))
			local d = 13 + 6 * h(110 + k)
			blob(k < 1 and B or Q, bx + math.cos(a) * math.sin(e) * d * 1.15, oy + math.cos(e) * d * 0.62, bz + math.sin(a) * math.sin(e) * d * 1.15, 10 + h(140 + k) * 5, 7 + h(170 + k) * 3, pal[k % 3 + 1], blossom and M.Fabric or M.Grass)
		end
	end
	-- Everything standing on the tiles of one chunk (not the ground itself, and not what the building lists give).
	function F.tiles(B, Q, tx0, ty0, CH)
		local doneH, doneV = {}, {}
		for j = 0, CH - 1 do for i = 0, CH - 1 do
			local tx, ty = tx0 + i, ty0 + j
			local k = tile(tx, ty)
			local x, z = tx * TS, ty * TS
			local cx, cz = x + 16, z + 16
			if k == T.WALL then
				local R = G.roofedAt(tx, ty)
				local ins, run = R and 5 or 9, runOf(tx, ty)
				if run == "h" then
					if not doneH[j * CH + i] then -- one piece for the whole straight run
						local e = i
						while e + 1 < CH and tile(tx0 + e + 1, ty) == T.WALL and runOf(tx0 + e + 1, ty) == "h" and G.roofedAt(tx0 + e + 1, ty) == R do e += 1; doneH[j * CH + e] = true end
						wallPiece(B, R, x, z + ins, (tx0 + e + 1) * TS, z + TS - ins)
					end
				elseif run == "v" then
					if not doneV[j * CH + i] then
						local e = j
						while e + 1 < CH and tile(tx, ty0 + e + 1) == T.WALL and runOf(tx, ty0 + e + 1) == "v" and G.roofedAt(tx, ty0 + e + 1) == R do e += 1; doneV[e * CH + i] = true end
						wallPiece(B, R, x + ins, z, x + TS - ins, (ty0 + e + 1) * TS)
					end
				else
					wallPiece(B, R, x + ins, z + ins, x + TS - ins, z + TS - ins)
					if wallish(tx - 1, ty) then wallPiece(B, R, x, z + ins, x + ins, z + TS - ins) end
					if wallish(tx + 1, ty) then wallPiece(B, R, x + TS - ins, z + ins, x + TS, z + TS - ins) end
					if wallish(tx, ty - 1) then wallPiece(B, R, x + ins, z, x + TS - ins, z + ins) end
					if wallish(tx, ty + 1) then wallPiece(B, R, x + ins, z + TS - ins, x + TS - ins, z + TS) end
				end
			elseif k == T.DOOR or k == T.GATE then -- the lintel over a doorway, and the cap over a gate
				local R = G.roofedAt(tx, ty)
				local h, ins, al = R and R.wh or 40, R and 5 or 9, wallish(tx - 1, ty) or wallish(tx + 1, ty)
				local x0, x1, z0, z1 = al and x or x + ins, al and x + TS or x + TS - ins, al and z + ins or z, al and z + TS - ins or z + TS
				box(B, x0, z0, x1, z1, 33, h, k == T.GATE and GATE or WOOD, M.Wood)
				if not R then box(B, x0 - 5, z0 - 5, x1 + 5, z1 + 5, h, h + (k == T.GATE and 8 or 5), CAP, M.Slate) end
				if k == T.GATE then -- its posts
					if al then box(Q, x0, z0 - 1, x0 + 3, z1 + 1, 0, 33, GATE, M.Wood); box(Q, x1 - 3, z0 - 1, x1, z1 + 1, 0, 33, GATE, M.Wood)
					else box(Q, x0 - 1, z0, x1 + 1, z0 + 3, 0, 33, GATE, M.Wood); box(Q, x0 - 1, z1 - 3, x1 + 1, z1, 0, 33, GATE, M.Wood) end
				end
			elseif k == T.FENCE then -- a post, and two rails to the next
				local al = tile(tx - 1, ty) == T.FENCE or tile(tx + 1, ty) == T.FENCE
				local grey = hex("#6a6f78")
				box(B, cx - 1.5, cz - 1.5, cx + 1.5, cz + 1.5, 0, 34, grey, M.Metal)
				if al then
					if not doneH[j * CH + i] then
						local e = i
						while e + 1 < CH and tile(tx0 + e + 1, ty) == T.FENCE do e += 1; doneH[j * CH + e] = true end
						for _, y in { 15, 31 } do box(B, x, cz - 1, (tx0 + e + 1) * TS, cz + 1, y, y + 2, grey, M.Metal) end
						local mesh = box(Q, x, cz - 0.3, (tx0 + e + 1) * TS, cz + 0.3, 2, 31, grey, M.DiamondPlate); if mesh then mesh.Transparency = 0.7 end
					end
				elseif not doneV[j * CH + i] then
					local e = j
					while e + 1 < CH and tile(tx, ty0 + e + 1) == T.FENCE and not (tile(tx - 1, ty0 + e + 1) == T.FENCE or tile(tx + 1, ty0 + e + 1) == T.FENCE) do e += 1; doneV[e * CH + i] = true end
					for _, y in { 15, 31 } do box(B, cx - 1, z, cx + 1, (ty0 + e + 1) * TS, y, y + 2, grey, M.Metal) end
					local mesh = box(Q, cx - 0.3, z, cx + 0.3, (ty0 + e + 1) * TS, 2, 31, grey, M.DiamondPlate); if mesh then mesh.Transparency = 0.7 end
				end
			elseif k == T.ROAD then -- a manhole cover here and there in the road
				if Q and hash(tx * 3 + 7, ty * 5 + 11) < 0.014 then Draw.disc(Q, x + 8 + hash(tx, ty + 3) * 16, 0.12, z + 8 + hash(tx + 5, ty) * 16, 5.2, hex("#3d3f45"), M.DiamondPlate) end
			elseif k == T.CROSS then -- a zebra crossing: the bars lie along the way the traffic runs
				local road = hex("#26272d")
				if tile(tx, ty - 1) == T.ROAD or tile(tx, ty + 1) == T.ROAD then for _, o in { 0, 16 } do box(Q, x + o, z, x + o + 8, z + TS, 0, 0.12, road) end
				else for _, o in { 0, 16 } do box(Q, x, z + o, x + TS, z + o + 8, 0, 0.12, road) end end
			elseif k == T.VEND then kiosk(B, Q, tx, ty)
			elseif k == T.CRATE then
				box(B, x + 4, z + 4, x + 28, z + 28, 0, 22, hex("#8a6a42"), M.WoodPlanks); box(Q, x + 3, z + 3, x + 29, z + 29, 9, 12, hex("#6b4f2e"), M.Wood)
			elseif k == T.LANTERN then -- a stone lantern: foot, shaft, table, the light, its roof and a knob
				box(Q, cx - 6, cz - 6, cx + 6, cz + 6, 0, 4, STONE, M.Slate); box(B, cx - 3, cz - 3, cx + 3, cz + 3, 4, 16, STONE, M.Slate); box(Q, cx - 7, cz - 7, cx + 7, cz + 7, 16, 18, STONE, M.Slate)
				box(B, cx - 4.5, cz - 4.5, cx + 4.5, cz + 4.5, 18, 25, Color3.new(1, 0.66, 0.3), M.Neon)
				box(B, cx - 8, cz - 8, cx + 8, cz + 8, 25, 27, STONE, M.Slate); box(Q, cx - 4, cz - 4, cx + 4, cz + 4, 27, 30, STONE, M.Slate)
			elseif k == T.TREE then tree(B, Q, tx, ty, cx + (hash(tx, ty, 1) - 0.5) * 8, cz + (hash(tx, ty, 2) - 0.5) * 8)
			elseif k == T.BUSH then -- a hedge: a dark core with leaves standing off it
				blob(B, cx, 4, cz, 11, 8, pick(BUSHC, hash(tx, ty, 0)), M.Grass)
				for n = 0, 1 do blob(Q, cx + (hash(tx, ty, 2 + n) - 0.5) * 20, 6 + hash(tx, ty, 12 + n) * 6, cz + (hash(tx, ty, 22 + n) - 0.5) * 20, 6 + hash(tx, ty, 32 + n) * 3, 5, dim(pick(BUSHC, hash(tx, ty, 40 + n)), 1.25), M.Grass) end
			end
		end end
	end

	-- ------------------------------------------------------------ props
	-- A street lamp. Returns the part that is lit (and its colour), so that it can be shot out.
	function F.lamp(B, Q, p)
		local col, x, z = rgbs(p.col), p.x, p.y
		local head
		if p.old then -- in parks, gardens and squares: an iron post with a lantern, lit from inside
			tube(B, { x, 0, z }, { x, 60, z }, 1, hex("#17181c")); tube(Q, { x, 0, z }, { x, 5, z }, 2, hex("#17181c")); box(Q, x - 2.4, z - 2.4, x + 2.4, z + 2.4, 66, 67, hex("#17181c"), M.Metal)
			head = blob(B, x, 63.4, z, 1.9, 2.6, col, M.Neon)
		else
			box(B, x - 1.5, z - 1.5, x + 1.5, z + 1.5, 0, 76, DARK, M.Metal)
			head = box(B, x - 6, z - 2.5, x + 6, z + 2.5, 76, 78.5, col, M.Neon)
		end
		return head, col
	end
	function F.prop(B, Q, p)
		local x, z = p.x, p.y
		if p.type == "chochin" then -- a paper lantern hung from a post
			box(B, x - 1, z - 1, x + 1, z + 1, 0, 46, DARK, M.Metal); box(B, x - 1, z - 1, x + 7, z + 1, 44, 46, DARK, M.Metal)
			blob(B, x + 6, 37, z, 5.5, 7, Color3.new(0.9, 0.24, 0.2), M.Neon)
		elseif p.type == "torii" then
			local red = hex("#b3282e")
			box(B, x - 33, z - 3, x - 27, z + 3, 0, 78, red, M.Wood); box(B, x + 27, z - 3, x + 33, z + 3, 0, 78, red, M.Wood)
			box(B, x - 40, z - 2, x + 40, z + 2, 62, 67, red, M.Wood); box(B, x - 46, z - 4, x + 46, z + 4, 78, 85, red, M.Wood)
			box(B, x - 48, z - 5, x + 48, z + 5, 85, 88, CAP, M.Slate)
		elseif p.type == "shop" or p.type == "sign" then -- a lit board on both faces, in its dark casing
			local shop = p.type == "shop"
			local hw, y0, y1, zz = shop and 30 or 34, shop and 52 or 59, shop and 67 or 76, shop and z or z + 2
			local col = shop and rgbs("60,220,255") or rgbs(p.col)
			local text = shop and "黒猫" or p.text
			local board = box(B, x - hw - 0.8, zz - 1.6, x + hw + 0.8, zz + 1.6, y0 - 0.8, y1 + 0.8, hex("#0a0c12"), M.SmoothPlastic)
			if board then Draw.sign(board, Enum.NormalId.Front, text, col); Draw.sign(board, Enum.NormalId.Back, text, col) end
			box(B, x - hw - 1, zz - 1.8, x + hw + 1, zz + 1.8, y0 - 1.6, y0 - 0.8, col, M.Neon)
		end
	end
	-- a car laid up under a tarpaulin in a parking bay
	function F.covered(B, Q, c)
		local col = hex("#566070")
		if not B then return end
		Draw.part(B, Vector3.new(21 * S, 8.5 * S, 44 * S), Draw.at(c.x, 4.6, c.y, c.ang), col, M.Fabric)
		Draw.part(B, Vector3.new(19 * S, 6 * S, 22 * S), Draw.at(c.x, 11.5, c.y, c.ang) * CFrame.new(0, 0, 2 * S), dim(col, 1.12), M.Fabric)
	end

	-- ------------------------------------------------------------ poles, wires, signals
	function F.pole(B, Q, p)
		local x, z = p.x, p.y
		local a, c = p.ns and { 7, 0 } or { 0, 7 }, p.ns and { 5, 0 } or { 0, 5 }
		tube(B, { x, 0, z }, { x, 98, z }, 1.3, hex("#4a4640"), M.Concrete)
		box(B, x - a[1] - 0.6, z - a[2] - 0.6, x + a[1] + 0.6, z + a[2] + 0.6, 88, 89.4, hex("#35322e"), M.Metal)
		box(B, x - c[1] - 0.5, z - c[2] - 0.5, x + c[1] + 0.5, z + c[2] + 0.5, 80, 81.2, hex("#35322e"), M.Metal)
		local rx, rz = floor(x + 0.5), floor(z + 0.5)
		if hash(rx, rz, 5) < 0.35 then local ox, oz = p.ns and 2.6 or 0, p.ns and 0 or 2.6; tube(B, { x + ox, 65, z + oz }, { x + ox, 77, z + oz }, 2.6, hex("#7d8087")) end -- a transformer
		if hash(rx, rz, 6) < 0.3 then box(Q, x - 1.8, z - 1.8, x + 1.8, z + 1.8, 22, 34, hex("#d8d8d0"), M.SmoothPlastic) end -- a notice strapped to it
	end
	function F.wire(B, Q, p)
		local dx, dz = p.x1 - p.x0, p.z1 - p.z0
		local l = math.sqrt(dx * dx + dz * dz)
		local px, pz = -dz / l, dx / l
		local busy = G.nightlife(G.districtAt(p.x, p.y) or "")
		local offsets = busy and { -6, 0, 6, -4, 4, -3, 1, 3, 5 } or { -6, 0, 6, -4, 4 }
		local wire = hex("#10111b")
		for i, off in offsets do
			local e = i >= 6 and -off or off
			local h, sag, th = i <= 3 and 89.6 or 81.4, l * (0.026 + (i - 1) * 0.005), i == 6 and 1.1 or 0.5
			local P = (i == 2 or i == 6) and B or Q -- (two of them show from down the street; the rest close to)
			if P then
				local x0, z0, x1, z1 = p.x0 + px * off, p.z0 + pz * off, p.x1 + px * e, p.z1 + pz * e
				local mx, mz = (x0 + x1) / 2, (z0 + z1) / 2
				Draw.bar(P, { x0, h, z0 }, { mx, h - sag, mz }, th, th, wire, M.SmoothPlastic); Draw.bar(P, { mx, h - sag, mz }, { x1, h, z1 }, th, th, wire, M.SmoothPlastic)
			end
		end
	end
	-- A corner post with an arm over each road and a three-lamp head on each. Returns what changes with the lights.
	local SIG = { g = Color3.new(0.1, 1, 0.5), a = Color3.new(1, 0.75, 0.1), r = Color3.new(1, 0.1, 0.1) }
	local OFF = Color3.new(0.05, 0.05, 0.06)
	function F.signal(B, Q, p)
		local x, z = p.x, p.y
		local post = hex("#232939")
		local sig = { p = p, heads = {}, state = "" }
		tube(B, { x, 0, z }, { x, 64, z }, 1, post)
		for n, d in { { p.sx, 0 }, { 0, p.sz } } do
			local dx, dz = d[1], d[2]
			bar(B, { x, 62, z }, { x + dx * 30, 63, z + dz * 30 }, 1.3, 1.3, post)
			local hx, hz = x + dx * 30, z + dz * 30
			local wx, wz = dx ~= 0 and 5.7 or 1.1, dz ~= 0 and 5.7 or 1.1
			box(B, hx - wx, hz - wz, hx + wx, hz + wz, 57, 61.6, Color3.new(0.04, 0.04, 0.05), M.Metal)
			box(Q, hx - wx, hz - wz, hx + wx, hz + wz, 56.45, 56.95, hex("#00eeff"), M.Neon)
			for j = 0, 3 do local u = 3 + j * 2.4; box(Q, x + dx * u - 0.78, z + dz * u - 0.78, x + dx * u + 0.78, z + dz * u + 0.78, 24, 25, hex("#00f0ff"), M.Neon) end
			local lamps = {}
			for i, key in { "g", "a", "r" } do
				local o = (i - 2) * 3.3
				local ox, oz = dx ~= 0 and o or 0, dz ~= 0 and o or 0
				lamps[key] = box(B, hx + ox - 1.25, hz + oz - 1.3, hx + ox + 1.25, hz + oz + 1.3, 58, 60.6, OFF, M.SmoothPlastic)
			end
			sig.heads[n] = lamps -- (1: the arm that shows north-south traffic its light; 2: east-west)
		end
		box(B, x - 1.6, z - 1.6, x + 1.6, z + 1.6, 26, 33, Color3.new(0.04, 0.04, 0.05), M.Metal) -- the pedestrian signal
		sig.wait = box(B, x - 1.1, z - 1.7, x + 1.1, z + 1.7, 30, 32.4, OFF, M.SmoothPlastic)
		sig.walk = box(B, x - 1.1, z - 1.7, x + 1.1, z + 1.7, 27, 29.4, OFF, M.SmoothPlastic)
		return sig
	end
	local function setLamp(part, on, col)
		if not part then return end
		part.Color = on and col or OFF; part.Material = on and M.Neon or M.SmoothPlastic
	end
	function F.tickSignal(sig)
		local s = G.signal(sig.p.ax, sig.p.sy)
		local state = s.ns .. s.ew
		if state == sig.state then return end
		sig.state = state
		for n, st in { s.ns, s.ew } do for key, part in sig.heads[n] do setLamp(part, key == st, SIG[key]) end end
		setLamp(sig.wait, s.ns == "g", SIG.r); setLamp(sig.walk, s.ns == "r", SIG.g)
	end

	-- ------------------------------------------------------------ the kerb: planter barriers and hologram totems
	function F.curb(B, Q, c)
		local cx, cz, dx, dz, roll = c.x, c.y, c.dx, c.dz, c.roll
		local function blk(P, w, y, h, d, col, mat)
			local ax, az = cx + dz * -w + dx * -d, cz - dx * -w + dz * -d
			local bx, bz = cx + dz * w + dx * d, cz - dx * w + dz * d
			return box(P, min(ax, bx), min(az, bz), max(ax, bx), max(az, bz), y, h, col, mat)
		end
		if c.totem then
			local col = rgbs(NEON[((c.corp and roll < 0.13) and 1 or roll < 0.18 and 3 or 0) + 1])
			blk(B, 3, 0, 4, 3, DARK); blk(B, 2.4, 4, 22, 1.75, DARK, M.Metal)
			blk(B, 2.65, 5, 5.7, 2, col, M.Neon); blk(B, 2.55, 21.5, 22.3, 1.9, col, M.Neon)
			blk(Q, 1.6, 7, 20, 1.85, dim(col, 0.6), M.Neon)
			for j = 0, 2 do local holo = blk(Q, 2 - j * 0.45, 24 + j * 1.6, 24.8 + j * 1.6, 1.83, col, M.Neon); if holo then holo.Transparency = 0.5 end end
		else
			blk(B, 13, 0, 2, 3.4, hex("#77797e")); blk(B, 13, 2, 10, 1.55, hex("#97989c"))
			blk(B, 1.5, 10, 11, 1, hex("#ff8c1a"), M.Neon)
			blk(Q, 12.5, 5, 9.5, 1.62, hex("#090a0e"), M.SmoothPlastic)
			for j = -12, 8, 5 do -- hazard stripes
				local ax, az = cx + dz * (j + 1.25), cz - dx * (j + 1.25)
				local wx, wz = dz ~= 0 and 1.25 or 1.69, dx ~= 0 and 1.25 or 1.69
				box(Q, ax - wx, az - wz, ax + wx, az + wz, 5, 9.5, hex("#fcee0a"), M.SmoothPlastic)
			end
		end
	end
	return F
end
