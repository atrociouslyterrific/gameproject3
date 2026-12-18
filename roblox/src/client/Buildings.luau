--!nolint
-- Buildings: how each building of Kagerō City stands, after js/city3d.js. A building is more than a box: towers are stacked
-- in tiers — a base, upper storeys with their corners cut away or drawn in behind a plant floor, sometimes a full-width top —
-- with floor plates between; megabuildings carry a stepped crown, lit corner fins and an advertising board; flat roofs have
-- a parapet, vents, a headhouse, chillers, a water tower or a mast; shops have a glazed ground floor under a canopy; walls
-- are a grid of windows between piers; and the night districts hang neon signs off everything.
--   shell(parent, b)   what is seen from across the city: built once for every building
--   detail(parent, b)  what is only seen close to: built with the streets round the player
-- The tiles still say where people walk, climb and shoot, and a roof is still flat at b.h from edge to edge: all of this is
-- for the eye. The stacking uses the web game's own dice (seed + 4001), so every tower is cut the way it is there.
local Draw = require(script.Parent.Draw)
local S, hex, rgbs = Draw.S, Draw.hex, Draw.rgbs
local M = Enum.Material

return function(G)
	local T, TS = G.T, G.TS
	local floor, ceil, min, max = math.floor, math.ceil, math.min, math.max
	local function round(v) return floor(v + 0.5) end
	local function dim(c, k) return Color3.new(min(1, c.R * k), min(1, c.G * k), min(1, c.B * k)) end
	local function mul(a, b) return Color3.new(a.R * b.R, a.G * b.G, a.B * b.B) end
	local hash = G.hash
	local function pick(list, r) return list[floor(r * #list) % #list + 1] end
	local NOR = { { 0, 1 }, { 1, 0 }, { 0, -1 }, { -1, 0 } } -- which way each wall faces: south, east, north, west
	local NIGHT = 0.72 -- (the web game lights its walls itself; here the night does some of it, so colours start a little down)

	-- bay width, wall tints, and what the wall is made of (the web game's wall textures, as a colour and a material)
	local STYLE = {
		house = { bay = 40, tints = { "#f0e8d6", "#d9cdb8", "#c9c2b6", "#e2d3bd" }, base = "#cfc9be", mat = M.Concrete },
		shop = { bay = 36, front = true, tints = { "#d8d2c6", "#c9b8a6", "#b9c2c4", "#d9c9b0" }, base = "#c4c0b8", mat = M.Concrete },
		neon = { bay = 34, front = true, tints = { "#8d8894", "#7f8a94", "#94888d", "#a39c94" }, base = "#d0ccd0", mat = M.Concrete },
		office = { bay = 34, tints = { "#ffffff", "#dfe8f2", "#f2ead8" }, base = "#6c7686", mat = M.SmoothPlastic, lit = 0.22 },
		industrial = { bay = 48, tints = { "#ffffff", "#d9cfc0", "#c4d0d4" }, base = "#84878a", mat = M.Metal, lit = 0.15 },
		apartment = { bay = 40, tints = { "#ffffff", "#e8dccc", "#d4dce0" }, base = "#a59f96", mat = M.Concrete, lit = 0.42 },
		mixed = { bay = 36, front = true, tints = { "#bdb6aa", "#a9b0b4", "#b8a898" }, base = "#cfcbc4", mat = M.Brick },
		station = { bay = 48, tints = { "#ffffff" }, base = "#a4aab2", mat = M.Concrete, lit = 0.6 },
		koban = { bay = 40, tints = { "#f4f6fa" }, base = "#e4e6ea", mat = M.SmoothPlastic, lit = 0.9 },
		container = { bay = 64, tints = { "#a8442e", "#2e6da8", "#3e8a55", "#c9a23a", "#7a7f88", "#8a3a6a" }, base = "#ffffff", mat = M.CorrodedMetal },
	}
	local ROOF = {
		house = { "#3b4252", "#4a3b36", "#37474a", "#4b4038" }, shop = { "#3a3d47", "#473a3a", "#3a4740" }, neon = { "#24252e", "#2a2430", "#22282e" },
		office = { "#2b3442", "#323a48", "#28303a" }, industrial = { "#3d4046", "#46413a", "#383c40" }, apartment = { "#454048", "#3c4248" }, mixed = { "#3c3a40", "#40453c" },
		station = { "#39414d" }, koban = { "#8a8f9c" },
	}
	local CONCS = { "#7c7a78", "#6b7079", "#857c72", "#5f656f", "#777069" }
	local NEON = G.neonPalette
	local ADS = { { "KUROGANE CORP  黒鉄", NEON[4] }, { "OPTICS // 09  視", NEON[2] }, { "SYNTH-RAMEN 24H  麺", NEON[1] }, { "CYBER-INK  彫", NEON[1] }, { "KAGERŌ RAIL  急行", NEON[4] }, { "NEON-X  電脳", NEON[2] } }
	local VSIGN = { "居\n酒\n屋", "カ\nラ\nオ\nケ", "ラ\n|\nメ\nン", "麻\n雀", "ス\nナ\nッ\nク", "焼\n鳥", "寿\n司", "バ\n|" } -- the web game's own eight
	local HSIGN = { "交番", "黒猫", "赤い蝶", "陽炎駅", "ホテル", "酒場", "薬局", "質屋" }
	local DARK, GLASS, STEEL = hex("#1c1d22"), hex("#0b0f18"), hex("#5a606b")
	local LIT = { hex("#8a7446"), hex("#7d6a40"), hex("#5f7086"), hex("#8a6a4c") }
	local function tone(c, y) return dim(c, 1 + 0.95 * math.clamp((y - 70) / 150, 0, 1)) end
	local function nightlife(name) return name:find("Hanamachi") or name:find("Yokochō") or name:find("Akai Chō") or name:find("Yoru%-machi") end
	local function afterDark(name) return nightlife(name) or name:find("Shin") or name:find("Higashi%-d") or name:find("Yokoch") or name:find("Yoru") or name:find("Akai") end

	-- ------------------------------------------------------------ how a building is stacked
	-- A stack of storeys is the building's rectangle drawn in by `inn`, with a square of side notch[k] cut out of corner k
	-- (south-west, south-east, north-east, north-west). Here: that shape as a few boxes side by side, north to south.
	local function slabs(R, inn, n)
		local x0, z0, x1, z1 = R.X0 + inn, R.Z0 + inn, R.X1 - inn, R.Z1 - inn
		local cuts = { z0, z0 + n[4], z0 + n[3], z1 - n[1], z1 - n[2], z1 }
		table.sort(cuts)
		local out = {}
		for i = 1, #cuts - 1 do
			local za, zb = cuts[i], cuts[i + 1]
			if zb - za > 0.01 then
				local zm = (za + zb) / 2
				local w = zm < z0 + n[4] and n[4] or zm > z1 - n[1] and n[1] or 0
				local e = zm < z0 + n[3] and n[3] or zm > z1 - n[2] and n[2] or 0
				local last = out[#out]
				if last and last.x0 == x0 + w and last.x1 == x1 - e then last.z1 = zb
				else out[#out + 1] = { x0 = x0 + w, x1 = x1 - e, z0 = za, z1 = zb } end
			end
		end
		return out
	end
	local NONE = { 0, 0, 0, 0 }
	local function all(v) return { v, v, v, v } end
	local function massing(b, R, f0, up, fh)
		local r = G.rng(b.seed + 4001)
		local small = (min(b.x1 - b.x0, b.y1 - b.y0) + 1) * TS
		local tiers, k = {}, 0
		local function tier(n, inn, notch, plant)
			n = min(n, up - k)
			if n <= 0 then return end
			local nt = {}
			for i = 1, 4 do nt[i] = round(min(notch[i], small * 0.29)) end
			tiers[#tiers + 1] = { k0 = k, k1 = k + n, y0 = f0 + k * fh, y1 = f0 + (k + n) * fh, inn = inn, notch = nt, plant = plant == true, slabs = slabs(R, inn, nt), open = inn > 0 or nt[1] + nt[2] + nt[3] + nt[4] > 0 }
			k += n
		end
		local office, apartment = b.style == "office", b.style == "apartment"
		if not (office or apartment or b.style == "neon") or up < 3 then tier(up, 0, NONE); return tiers end
		local base = office and max(3, round(up * 0.3)) or apartment and (up > 6 and 3 or 2) or 1
		local d, s = max(4, min(8, round(small * 0.06))), max(12, min(58, small * 0.22))
		local top = r() < 0.5 and ((office and up > 11) and 2 or 1) or 0
		tier(base, 0, NONE)
		if office then tier(1, d + 2, NONE, true) end
		local mid = up - k - top
		local half, plan = ceil(mid / 2), floor(r() * 5) + 1
		local PLANS = {
			{ { 0, all(s * 0.55) }, { 0, all(s * 1.15) } }, { { 0, { s * 1.4, 0, s * 1.4, 0 } }, { 0, { 0, s * 1.4, 0, s * 1.4 } } }, { { d, NONE }, { 0, all(s) } },
			{ { 0, { s, s, 0, 0 } }, { 0, { s * 1.5, s * 1.5, 0, 0 } } }, { { 0, { 0, s * 1.2, 0, 0 } }, { 0, { s * 0.8, s * 1.4, s * 0.8, 0 } } },
		}
		local lo, hi = PLANS[plan][1], PLANS[plan][2]
		if mid < 2 then tier(mid, hi[1], hi[2])
		else
			tier(half, lo[1], lo[2])
			if office and mid > 6 then tier(1, d + 2, NONE, true); tier(mid - half - 1, hi[1], hi[2]) else tier(mid - half, hi[1], hi[2]) end
		end
		tier(up - k, 0, NONE)
		return tiers
	end

	-- Everything about a building that both halves of the drawing need, worked out once.
	local function plan(b)
		local v = b.view
		if v then return v end
		local st = STYLE[b.style] or STYLE.mixed
		local r = G.rng(b.seed + 11)
		r() -- (the roll that decided its height)
		local tint = hex(pick(st.tints, r()))
		local R = { X0 = b.x0 * TS, Z0 = b.y0 * TS, X1 = (b.x1 + 1) * TS, Z1 = (b.y1 + 1) * TS }
		local W, D = R.X1 - R.X0, R.Z1 - R.Z0
		local up = st.front and b.floors - 1 or b.floors
		v = { st = st, R = R, W = W, D = D, up = up, mx = (R.X0 + R.X1) / 2, mz = (R.Z0 + R.Z1) / 2 }
		v.wall = dim(mul(tint, hex(st.base)), b.style == "container" and 0.8 or NIGHT)
		v.conc = b.style == "house" and hex("#3d2f26") or b.style == "container" and dim(v.wall, 0.6) or dim(hex(pick(CONCS, hash(b.x0, b.y0, 21))), NIGHT)
		v.roof = dim(hex(pick(ROOF[b.style] or ROOF.mixed, hash(b.x0, b.y0, 5))), 1.2)
		v.tiers = massing(b, R, b.f0, up, b.fh)
		v.mega = b.h >= 180 and (b.style == "office" or b.style == "apartment")
		v.tall = b.h >= 150 and b.style ~= "station"
		v.ad = floor(hash(b.x0, b.y0) * #ADS) + 1
		v.trim = rgbs(ADS[v.ad][2])
		v.district = G.districtAt(v.mx, v.mz) or ""
		-- which walls face a street (south, east, north, west), and so which have a shopfront
		local cxm, cym = floor((b.x0 + b.x1) / 2), floor((b.y0 + b.y1) / 2)
		local past = { { cxm, b.y1 + 1 }, { b.x1 + 1, cym }, { cxm, b.y0 - 1 }, { b.x0 - 1, cym } }
		v.front, v.street, v.room = {}, {}, {}
		for k, q in past do
			local t = G.tile(q[1], q[2])
			local street = t == T.SIDEWALK or t == T.PLAZA or t == T.ROAD or t == T.CROSS
			v.front[k] = st.front == true and (street or k == 1)
			v.street[k] = street
			local m = 3 -- how many tiles of open air there are in front of this wall, up to three
			local nx, nz = NOR[k][1], NOR[k][2]
			for i = (k % 2 == 0) and b.y0 or b.x0, (k % 2 == 0) and b.y1 or b.x1 do
				for j = 1, m do
					local q
					if k % 2 == 0 then q = G.tile((nx > 0 and b.x1 or b.x0) + nx * j, i) else q = G.tile(i, (nz > 0 and b.y1 or b.y0) + nz * j) end
					if q == T.BUILDING or q == T.WALL or q == T.CONTAINER or q == T.VEND then m = j - 1; break end
				end
			end
			v.room[k] = m
		end
		v.bays = {} -- bay windows: on some houses upstairs, and up the whole height of some of the mixed blocks
		if (b.style == "house" and up > 1) or (b.style == "mixed" and up > 0) then
			local rb, house = G.rng(b.seed + 7411), b.style == "house"
			for k = 1, 4 do
				local len = (k % 2 == 0) and D or W
				local n = max(1, round(len / st.bay))
				local w = len / n
				if v.room[k] > 0 and rb() <= (house and 0.4 or 0.5) then
					for i = 0, n - 1, 2 do
						local y0, y1 = house and 48 or b.f0 + 7, b.f0 + (house and 2 or up) * b.fh - (house and 7 or 8)
						local c, hw = (i + 0.5) * w, w * 0.3
						if not (y1 - y0 < 12 or math.abs(c - len / 2) < hw + 9) then v.bays[#v.bays + 1] = { k = k, c = c, hw = hw, d = 5.2, y0 = y0, y1 = y1 } end
					end
				end
			end
		end
		if v.mega then -- the crown: three steps up in the north-west corner, clear of the middle of the roof
			local w, d, h = min(W * 0.36, W / 2 - 28), min(D * 0.34, D / 2 - 28), min(36, b.h * 0.075)
			if min(w, d) >= 20 then
				local steps, y = {}, b.h
				for i = 0, 2 do
					local s, rise = i * min(w, d) * 0.13, h * (1 - i * 0.22)
					steps[#steps + 1] = { X0 = R.X0 + 8 + s, Z0 = R.Z0 + 8 + s, X1 = R.X0 + 8 + w - s, Z1 = R.Z0 + 8 + d - s, y = y, rise = rise }
					y += rise
				end
				local C = steps[3]
				v.crown = { steps = steps, x = (C.X0 + C.X1) / 2, z = (C.Z0 + C.Z1) / 2, y = y, X1 = R.X0 + 8 + w, Z1 = R.Z0 + 8 + d }
			end
		end
		b.view = v
		return v
	end

	local function ring(parent, R, d, y0, y1, col, mat) return Draw.box(parent, R.X0 - d, R.Z0 - d, R.X1 + d, R.Z1 + d, y0, y1, col, mat) end
	-- A board with writing on both sides. alongX: it runs east-west (and is read from north and south).
	local function board(parent, x, z, alongX, hw, y0, y1, text, col, thick)
		local t = thick or 1
		local p
		if alongX then p = Draw.box(parent, x - hw, z - t / 2, x + hw, z + t / 2, y0, y1, DARK, M.SmoothPlastic)
		else p = Draw.box(parent, x - t / 2, z - hw, x + t / 2, z + hw, y0, y1, DARK, M.SmoothPlastic) end
		local a, c = alongX and Enum.NormalId.Front or Enum.NormalId.Left, alongX and Enum.NormalId.Back or Enum.NormalId.Right
		Draw.sign(p, a, text, col); Draw.sign(p, c, text, col)
		return p
	end

	local B = { plan = plan, board = board, tone = tone, dim = dim, STYLE = STYLE }

	-- ------------------------------------------------------------ the shell
	function B.shell(parent, b)
		local v = plan(b)
		local R, st, h = v.R, v.st, b.h
		if b.style == "house" then
			Draw.box(parent, R.X0, R.Z0, R.X1, R.Z1, 0, h, v.wall, st.mat).CastShadow = true
			if b.hip then -- a tiled hip roof, and the dark board under its eaves
				local hp = b.hip
				Draw.hip(parent, hp.x0, hp.z0, hp.x1, hp.z1, hp.y, hp.rise, v.roof, M.Slate)
				Draw.box(parent, hp.x0, hp.z0, hp.x1, hp.z1, hp.y - 3, hp.y, dim(v.roof, 0.5), M.Wood)
			end
			return
		end
		if b.style == "container" then Draw.box(parent, R.X0, R.Z0, R.X1, R.Z1, 0, h, v.wall, st.mat).CastShadow = true; return end
		local tiers = v.tiers
		local plain = true
		for _, t in tiers do if t.open or t.plant then plain = false end end
		if plain then
			Draw.box(parent, R.X0, R.Z0, R.X1, R.Z1, 0, h, v.wall, st.mat).CastShadow = true
		else
			for i, t in tiers do
				if t.plant then -- a plant floor: bare dark wall, and a dim line of light behind the louvres
					local Q = t.slabs[1]
					Draw.box(parent, Q.x0, Q.z0, Q.x1, Q.z1, t.y0, t.y1, DARK, M.Metal)
					Draw.box(parent, Q.x0 - 0.2, Q.z0 - 0.2, Q.x1 + 0.2, Q.z1 + 0.2, t.y1 - 7, t.y1 - 6, dim(v.trim, 0.45), M.Neon)
				else
					for _, Q in t.slabs do
						local p = Draw.box(parent, Q.x0, Q.z0, Q.x1, Q.z1, i == 1 and 0 or t.y0, t.y1, v.wall, st.mat) -- (the base stands on the shop storey, if there is one)
						if i == 1 then p.CastShadow = true end
					end
				end
				if i > 1 then -- where one stack of storeys gives way to the next
					local c = tone(v.conc, t.y0)
					if v.mega and (i == 2 or i == #tiers) then
						ring(parent, R, 2.4, t.y0 - 3, t.y0 + 3, c, M.Concrete); ring(parent, R, 2.55, t.y0 - 0.45, t.y0 + 0.45, v.trim, M.Neon)
					end -- (on lesser towers it is a plain plate, built with the streets: see detail)
				end
			end
			if tiers[#tiers].open then ring(parent, R, 1.5, h - 6, h, tone(v.conc, h), M.Concrete) end -- the deck that carries the roof out over the gaps under it
		end
		local rn = G.rng(b.seed + 913)
		local nc = rgbs(pick(NEON, rn()))
		local fins = nil -- neon running up the corners of the towers
		if v.mega then fins = { tiers[1].y1 + 3, h - 4, v.trim, 1.15 }
		elseif v.tall then fins = { b.f0 + 6, h - 4, rn() < 0.7 and nc or nil, 1 } end
		if fins then
			local sz, hh, yc = fins[4], (fins[2] - fins[1]) * S, (fins[1] + fins[2]) / 2 * S
			local fc = tone(v.conc, 200)
			for k, c in { { R.X0, R.Z1, -1, 1 }, { R.X1, R.Z1, 1, 1 }, { R.X1, R.Z0, 1, -1 }, { R.X0, R.Z0, -1, -1 } } do -- a fin across each corner, neon in its groove
				local turn = CFrame.Angles(0, (c[3] * c[4] > 0) and math.pi / 4 or -math.pi / 4, 0)
				local o = -0.46 * sz
				Draw.part(parent, Vector3.new(6.6 * sz * S, hh, 5.5 * sz * S), CFrame.new((c[1] + c[3] * o) * S, yc, (c[2] + c[4] * o) * S) * turn, fc, M.Concrete)
				if fins[3] then o = 1.45 * sz; Draw.part(parent, Vector3.new(1.1 * sz * S, hh, 0.5 * S), CFrame.new((c[1] + c[3] * o) * S, yc, (c[2] + c[4] * o) * S) * turn, fins[3], M.Neon) end
			end
		end
		if v.crown then
			local high = tone(v.conc, h)
			for _, C in v.crown.steps do
				Draw.box(parent, C.X0, C.Z0, C.X1, C.Z1, C.y, C.y + C.rise, dim(high, 0.8), M.Concrete)
			end
			do local C = v.crown.steps[3]; Draw.box(parent, C.X0 - 0.5, C.Z0 - 0.5, C.X1 + 0.5, C.Z1 + 0.5, C.y + C.rise - 3.5, C.y + C.rise - 2.6, v.trim, M.Neon) end
			local c = v.crown
			Draw.box(parent, c.x - 1.2, c.z - 1.2, c.x + 1.2, c.z + 1.2, c.y, c.y + 44, STEEL, M.Metal) -- the mast, and the lamp on top of it
			Draw.part(parent, Vector3.new(1, 1, 1), CFrame.new(c.x * S, (c.y + 45.5) * S, c.z * S), Color3.new(1, 0.05, 0.06), M.Neon, "ball")
			local hw = min(82, v.W * 0.39) -- its name, high on the north face
			board(parent, v.mx, R.Z0 - 4.6, true, hw, h - 10 - hw * 0.66, h - 10, ADS[v.ad][1], v.trim, 1.4)
		end
		if v.tall and rn() < 0.75 then -- an advertising panel on the south or the east face
			local ad, south = floor(rn() * #ADS) + 1, rn() < 0.6
			local len = south and v.W or v.D
			local hw = min(64, len / 2 - 8)
			if hw > 24 then
				local cy = max(b.f0 + 34 + hw * 0.33, h * (0.5 + rn() * 0.25))
				local y0 = v.mega and h * 0.57 or min(cy, h - 8 - hw * 0.66) - hw * 0.33
				if south then board(parent, v.mx, R.Z1 + 4.6, true, hw, y0, y0 + hw * 0.66, ADS[ad][1], rgbs(ADS[ad][2]), 1.4)
				else board(parent, R.X1 + 4.6, v.mz, false, hw, y0, y0 + hw * 0.66, ADS[ad][1], rgbs(ADS[ad][2]), 1.4) end
			end
		end
	end

	-- ------------------------------------------------------------ the detail
	local function windows(parent, b, v, r)
		local st = v.st
		local litP = st.lit or 0.38
		for _, t in v.tiers do
			if not t.plant then
				for _, Q in t.slabs do
					local wx, wz = Q.x1 - Q.x0, Q.z1 - Q.z0
					for k = t.k0, t.k1 - 1 do -- a band of glass round each storey, some of them lit
						local base = b.f0 + k * b.fh
						local lit = r() < litP
						local band = Draw.box(parent, Q.x0 - 0.5, Q.z0 - 0.5, Q.x1 + 0.5, Q.z1 + 0.5, base + b.fh * 0.28, base + b.fh * 0.74, lit and LIT[floor(r() * #LIT) + 1] or GLASS, lit and M.Neon or M.SmoothPlastic)
						if not lit then band.Reflectance = 0.2 end
					end
					-- and piers between the bays, which make windows of it (one pier does for both sides of the building)
					-- (on offices they are deep fins, which come out past the edge of the base where the wall stands back)
					local nx, nz = min(7, max(1, round(wx / st.bay))), min(7, max(1, round(wz / st.bay)))
					local office = b.style == "office"
					local hw, dp = office and 0.9 or b.style == "apartment" and 2.1 or 1.7, office and t.inn + 2.2 or 1.7
					local pc = office and tone(v.conc, (t.y0 + t.y1) / 2) or v.wall
					if wz >= 12 then for i = 1, nx - 1 do local x = Q.x0 + wx * i / nx; Draw.box(parent, x - hw, Q.z0 - dp, x + hw, Q.z1 + dp, t.y0, t.y1, pc, st.mat) end end
					if wx >= 12 then for i = 1, nz - 1 do local z = Q.z0 + wz * i / nz; Draw.box(parent, Q.x0 - dp, z - hw, Q.x1 + dp, z + hw, t.y0, t.y1, pc, st.mat) end end
				end
			end
		end
	end
	local function shopfront(parent, b, v, r)
		local R, f0 = v.R, b.f0
		-- south, east, north, west: { x0, z0, x1, z1 } of a strip `a`..`c` out from that wall, drawn in by `e` at its ends
		local function strip(k, a, c, e)
			if k == 1 then return R.X0 + e, R.Z1 + a, R.X1 - e, R.Z1 + c elseif k == 2 then return R.X1 + a, R.Z0 + e, R.X1 + c, R.Z1 - e
			elseif k == 3 then return R.X0 + e, R.Z0 - c, R.X1 - e, R.Z0 - a else return R.X0 - c, R.Z0 + e, R.X0 - a, R.Z1 - e end
		end
		for k = 1, 4 do
			if v.front[k] then
				local lit = r() < 0.75
				local x0, z0, x1, z1 = strip(k, -0.5, 0.5, 4)
				Draw.box(parent, x0, z0, x1, z1, 5, 36, lit and hex("#94804f") or GLASS, lit and M.Neon or M.SmoothPlastic) -- the shop window
				if b.neon then x0, z0, x1, z1 = strip(k, 5.7, 6.2, 2); Draw.box(parent, x0, z0, x1, z1, f0 + 1.9, f0 + 2.8, rgbs(b.neon), M.Neon) end -- neon in the edge of the canopy (Relief builds that)
			end
		end
	end
	-- a satellite dish on a post, tipped towards the southern sky
	local function dish(parent, x, y, z, sz, t)
		local a = 0.9 + t * 1.3
		local hy = y + sz + 3.4
		Draw.box(parent, x - 0.4, z - 0.4, x + 0.4, z + 0.4, y, hy, STEEL, M.Metal)
		Draw.part(parent, Vector3.new(0.5 * S, sz * 2 * S, sz * 2 * S), CFrame.new(x * S, hy * S, z * S) * CFrame.Angles(0, -a, 0) * CFrame.Angles(0, 0, 0.75), hex("#a9afb8"), M.Metal, "cyl")
	end
	local function roofWork(parent, b, v, r)
		local R, y, W, D = v.R, b.h, v.W, v.D
		local high = tone(v.conc, y)
		Draw.box(parent, R.X0 + 3, R.Z0 + 3, R.X1 - 3, R.Z1 - 3, y, y + 0.35, v.roof, M.Slate) -- the roof itself
		if not (v.tiers[#v.tiers] and v.tiers[#v.tiers].open) then ring(parent, R, 1.5, y - 4, y, high, M.Concrete) end -- the cornice
		-- the low wall round it
		Draw.box(parent, R.X0, R.Z0, R.X1, R.Z0 + 3, y, y + 4.6, high, M.Concrete); Draw.box(parent, R.X0, R.Z1 - 3, R.X1, R.Z1, y, y + 4.6, high, M.Concrete)
		Draw.box(parent, R.X0, R.Z0 + 3, R.X0 + 3, R.Z1 - 3, y, y + 4.6, high, M.Concrete); Draw.box(parent, R.X1 - 3, R.Z0 + 3, R.X1, R.Z1 - 3, y, y + 4.6, high, M.Concrete)
		local grey = hex("#6c7078")
		for _ = 1, 1 + floor(r() * W * D / 12000) do -- small vents here and there, but never in the middle, where people land
			local ax, az = R.X0 + 8 + r() * (W - 30), R.Z0 + 8 + r() * (D - 28)
			if G.hypot(ax + 5 - v.mx, az + 4 - v.mz) > 34 then Draw.box(parent, ax, az, ax + 10, az + 8, y, y + 6, grey, M.Metal) end
		end
		local qx, qz = W / 2 - 32, D / 2 - 32
		if min(qx, qz) < 11 then -- a small roof: a hatch in one corner
			Draw.box(parent, R.X0 + 6, R.Z0 + 6, R.X0 + 16, R.Z0 + 15, y, y + 7, dim(high, 0.9), M.Concrete)
			Draw.box(parent, R.X0 + 5.4, R.Z0 + 5.4, R.X0 + 16.6, R.Z0 + 15.6, y + 7, y + 7.8, STEEL, M.Metal)
			if min(W, D) > 40 then dish(parent, R.X1 - 10, y, R.Z1 - 12, 3.6, r()) end
			return
		end
		local function corner(sx, sz, w, d)
			w = min(w, qx); d = min(d, qz)
			local x, z = sx < 0 and R.X0 + 8 or R.X1 - 8 - w, sz < 0 and R.Z0 + 8 or R.Z1 - 8 - d
			return x, z, x + w, z + d
		end
		if not v.crown then -- north-west: where the lift and the stairs come out
			local x0, z0, x1, z1 = corner(-1, -1, 24 + r() * 14, 20 + r() * 8)
			local hh = 17 + r() * 4
			Draw.box(parent, x0, z0, x1, z1, y, y + hh, dim(high, 0.85), M.Concrete)
			Draw.box(parent, x0 - 1, z0 - 1, x1 + 1, z1 + 1, y + hh, y + hh + 1.4, STEEL, M.Metal)
			local c = (x0 + x1) / 2 -- its door on the south side, and the lamp over it
			Draw.box(parent, c - 4, z1, c + 4, z1 + 0.5, y, y + 13, hex("#3b4049"), M.Metal)
			Draw.box(parent, c - 1.6, z1, c + 1.6, z1 + 1.2, y + 13.8, y + 14.6, Color3.new(1, 0.78, 0.48), M.Neon)
		end
		do -- north-east: an air-conditioning block on feet
			local x0, z0, x1, z1 = corner(1, -1, 56, qz > 34 and min(40, qz - 20) or 12)
			if z1 - z0 >= 10 then
				Draw.box(parent, x0, z0, x1, z1, y + 2, y + 11, hex("#5f646d"), M.DiamondPlate)
				Draw.disc(parent, (x0 + x1) / 2, y + 11.2, (z0 + z1) / 2, min(x1 - x0, z1 - z0) * 0.36, DARK, M.Metal)
			end
		end
		do -- south-east: rooflights lit from below, or a bank of fans
			local x0, z0, x1, z1 = corner(1, 1, 60, 34)
			if r() < 0.5 then
				local z = z0 + 6
				while z + 6 <= z1 do Draw.box(parent, x0, z - 5, x1, z + 5, y, y + 4.5, Color3.new(0.16, 0.27, 0.3), M.Neon); z += 15 end
			else
				Draw.box(parent, x0, z0, x1, z1, y, y + 3.4, hex("#5f646d"), M.DiamondPlate)
				local n = max(1, floor((x1 - x0) / 15))
				for i = 0, n - 1 do Draw.disc(parent, x0 + (x1 - x0) * (i + 0.5) / n, y + 3.6, (z0 + z1) / 2, 5.4, Color3.new(0.02, 0.02, 0.025), M.Metal) end
			end
		end
		do -- south-west: a water tower, or a mast
			local x0, z0, x1, z1 = corner(-1, 1, 40, 32)
			local x, z, rad = (x0 + x1) / 2, (z0 + z1) / 2, min(8, (x1 - x0) / 2 - 1, (z1 - z0) / 2 - 1)
			if r() < 0.6 and rad > 4 then
				Draw.box(parent, x - rad * 0.6, z - rad * 0.6, x + rad * 0.6, z + rad * 0.6, y, y + 11, hex("#4a4d55"), M.Metal)
				Draw.part(parent, Vector3.new(15 * S, rad * 2 * S, rad * 2 * S), CFrame.new(x * S, (y + 18.5) * S, z * S) * CFrame.Angles(0, 0, math.pi / 2), hex("#6f6358"), M.WoodPlanks, "cyl")
				Draw.disc(parent, x, y + 26.4, z, rad + 0.8, hex("#4d4a48"), M.Metal)
			elseif y > 150 and not v.crown then -- a lattice mast: four legs drawing together, and a red lamp
				for i = 0, 3 do
					local sx, sz = (i == 0 or i == 3) and -1 or 1, i < 2 and -1 or 1
					Draw.bar(parent, { x + sx * 3.5, y, z + sz * 3.5 }, { x + sx * 0.98, y + 46, z + sz * 0.98 }, 0.7, 0.7, hex("#7b818c"), M.Metal)
				end
				for j = 1, 3 do local q = 3.5 * (1 - 0.72 * j / 4); Draw.box(parent, x - q, z - q, x + q, z + q, y + 46 * j / 4 - 0.3, y + 46 * j / 4 + 0.3, hex("#7b818c"), M.Metal) end
				Draw.box(parent, x - 0.9, z - 0.9, x + 0.9, z + 0.9, y + 46, y + 48, Color3.new(1, 0.05, 0.06), M.Neon)
				dish(parent, x1 - 3, y, z0 + 4, 4, r())
			else dish(parent, x, y, z, 5, r()); dish(parent, x0 + 4, y, z1 - 4, 3.4, r()) end
		end
		if b.style == "office" then -- a landing pad let into the roof
			local rad = min(46, W / 2 - 20, D / 2 - 20, G.hypot(max(24, W / 2 - 68), max(24, D / 2 - 48)) - 4, v.crown and G.hypot(v.mx - v.crown.X1, v.mz - v.crown.Z1) - 4 or 46)
			if rad > 27 then
				Draw.disc(parent, v.mx, y + 0.5, v.mz, rad, Color3.new(0.05, 0.055, 0.065), M.SmoothPlastic)
				Draw.disc(parent, v.mx, y + 0.58, v.mz, rad * 0.81, hex("#a8983a"), M.SmoothPlastic)
				Draw.disc(parent, v.mx, y + 0.66, v.mz, rad * 0.74, Color3.new(0.05, 0.055, 0.065), M.SmoothPlastic)
				Draw.box(parent, v.mx - rad * 0.29, v.mz - rad * 0.36, v.mx - rad * 0.19, v.mz + rad * 0.36, y + 0.7, y + 0.9, hex("#b9bec6"), M.SmoothPlastic)
				Draw.box(parent, v.mx + rad * 0.19, v.mz - rad * 0.36, v.mx + rad * 0.29, v.mz + rad * 0.36, y + 0.7, y + 0.9, hex("#b9bec6"), M.SmoothPlastic)
				Draw.box(parent, v.mx - rad * 0.2, v.mz - rad * 0.05, v.mx + rad * 0.2, v.mz + rad * 0.05, y + 0.7, y + 0.9, hex("#b9bec6"), M.SmoothPlastic)
				for i = 0, 11 do -- lamps round the edge
					local a = i / 12 * math.pi * 2
					local lx, lz = v.mx + math.cos(a) * (rad + 0.9), v.mz + math.sin(a) * (rad + 0.9)
					Draw.box(parent, lx - 0.5, lz - 0.5, lx + 0.5, lz + 0.5, y + 0.9, y + 1.6, v.mega and v.trim or Color3.new(1, 0.78, 0.48), M.Neon)
				end
			end
		end
	end
	local function signs(parent, b, v)
		local R, h, f0, st = v.R, b.h, b.f0, v.st
		local rn = G.rng(b.seed + 777)
		local function vsign(i) return VSIGN[i % #VSIGN + 1], rgbs(NEON[(i + 2) % #NEON + 1]) end
		if h >= 80 then -- the night-city layer: more tubing wherever people come out after dark
			local k = afterDark(v.district) and 1 or 0.35
			if rn() < 0.55 * k then -- a blade sign sticking out from the east or west wall
				local si, east = floor(rn() * 8), rn() < 0.5
				local sh = min(56, h - f0 - 6)
				local sz, y0 = R.Z0 + (0.25 + rn() * 0.5) * v.D, f0 + 4 + rn() * max(0, h - f0 - sh - 10) * 0.5
				local text, col = vsign(si)
				board(parent, east and R.X1 + 1.5 + sh / 8 or R.X0 - 1.5 - sh / 8, sz, true, sh / 8, y0, y0 + sh, text, col)
			end
			if rn() < 0.4 * k and h < 230 then -- a sign standing on the roof, on two legs
				local si, hw = floor(rn() * #HSIGN) + 1, min(30, v.W / 2 - 6)
				if hw > 14 then
					board(parent, v.mx, R.Z1 - 4, true, hw, h + 9, h + 9 + hw / 2, HSIGN[si], rgbs(NEON[si % #NEON + 1]))
					for _, s in { -1, 1 } do Draw.box(parent, v.mx + s * (hw - 4) - 1, R.Z1 - 5, v.mx + s * (hw - 4) + 1, R.Z1 - 3, h, h + 9, DARK, M.Metal) end
				end
			end
			if rn() < 0.5 * k then -- lines of tube under the eaves, in two colours
				Draw.box(parent, R.X0 + 1, R.Z1 + 0.2, R.X1 - 1, R.Z1 + 0.6, h - 5.9, h - 5, rgbs(pick(NEON, rn())), M.Neon)
				Draw.box(parent, R.X1 + 0.2, R.Z0 + 1, R.X1 + 0.6, R.Z1 - 1, h - 5.9, h - 5, rgbs(pick(NEON, rn())), M.Neon)
			end
		end
		if st.front and nightlife(v.district) then -- in the pleasure quarters every shopfront carries two or three
			local count = v.W >= 128 and 3 or 2
			for j = 0, count - 1 do
				local sx, hh = R.X0 + v.W * (j + 0.38) / count, min(46, h * 0.39)
				local low = h < 60 and 23 + j * 2 or 53 + j * max(0, min(23, (h - 55 - hh) / (count - 1))) -- clear of the canopy over the shops
				local text, col = vsign(b.seed + 3 * j)
				board(parent, sx, R.Z1 + hh * 0.125 + 3, false, hh * 0.125, low, low + hh, text, col)
			end
		end
		if st.front and rn() < 0.55 then -- shop names, standing on the edge of the canopy
			local u, si = (0.25 + rn() * 0.5) * v.W, floor(rn() * #HSIGN) + 1
			board(parent, R.X0 + u, R.Z1 + 5, true, 20, f0 + 5.4, f0 + 15.4, HSIGN[si], rgbs(NEON[si % #NEON + 1]), 0.8)
		end
		if b.style == "koban" then
			board(parent, v.mx, R.Z1 + 1, true, 26, 30, 43, "交番  KOBAN", Color3.new(1, 1, 1))
			Draw.box(parent, v.mx - 3, R.Z1, v.mx + 3, R.Z1 + 4, 44, 50, Color3.new(1, 0.12, 0.12), M.Neon)
		elseif b.style == "station" then board(parent, v.mx, R.Z1 + 4.6, true, 68, 92, 126, "陽炎駅  KAGERŌ STATION", rgbs(NEON[4]), 1.4) end
	end

	function B.detail(parent, b)
		local v = plan(b)
		local R = v.R
		local r = G.rng(b.seed + 17)
		if b.style == "container" then return end
		if b.style == "house" then
			if r() < 0.55 then Draw.box(parent, v.mx - 8, R.Z1 - 1, v.mx + 8, R.Z1 + 0.5, 12, 24, hex("#7a6842"), M.Neon) end -- a lit window
			if b.floors > 1 and r() < 0.5 then Draw.box(parent, v.mx - 9, R.Z1 - 1, v.mx + 9, R.Z1 + 0.5, b.fh + 10, b.fh + 24, r() < 0.5 and hex("#7a6842") or GLASS, M.Neon) end
			return
		end
		windows(parent, b, v, r)
		for i = 2, #v.tiers do -- a floor plate where one stack of storeys gives way to the next
			local y = v.tiers[i].y0
			if not (v.mega and (i == 2 or i == #v.tiers)) then ring(parent, R, 1.8, y - 2.8, y + 1, tone(v.conc, y), M.Concrete) end
		end
		if v.st.front then shopfront(parent, b, v, r) end
		if b.style == "industrial" then -- a roller door on the street side
			Draw.box(parent, v.mx - 14, R.Z1 - 0.5, v.mx + 14, R.Z1 + 0.6, 0, 32, hex("#3a3d42"), M.DiamondPlate)
		end
		roofWork(parent, b, v, G.rng(b.seed + 23))
		signs(parent, b, v)
	end
	return B
end
