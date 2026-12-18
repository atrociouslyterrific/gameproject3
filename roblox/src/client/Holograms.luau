--!nolint
-- Holograms: advertising thrown into the air above the taller roofs and over the plazas of the bright districts (js/render.js:
-- HOLO, holograms). Flat pictures of light that turn slowly to and fro, bob, flicker, are swept by a scan bar and now and
-- then tear sideways; a lit pad under each, and the nearest three light the street. They stand exactly where the web
-- game's do (the same seeds). The web game draws its eight pictures on a canvas; with no textures to be had here, each is
-- put together from GUI shapes and type on a SurfaceGui — the same eight subjects, more plainly drawn.
local Draw = require(script.Parent.Draw)
local S = Draw.S
local M = Enum.Material

return function(G)
	local folder = Instance.new("Folder"); folder.Name = "Holograms"; folder.Parent = workspace
	local TAU, TS = math.pi * 2, G.TS
	local sin, cos, floor = math.sin, math.cos, math.floor
	local HCOL = { { 1, 0.06, 0.34 }, { 0, 0.94, 1 }, { 0.99, 0.93, 0.04 }, { 1, 0.45, 0.06 }, { 0.62, 0.18, 1 } }
	local HIDE = CFrame.new(0, -700, 0)
	local REACH, CLOSE = 1650, 1100

	-- ------------------------------------------------------------ where they are
	local list = {}
	do
		local function dense(x, z)
			local d = G.districtAt(x, z) or ""
			for _, n in { "Shin-Kagerō", "Hanamachi", "Akai Chō", "Chūō", "Yoru-machi" } do if string.find(d, n, 1, true) then return true end end
			return false
		end
		local function add(x, z, top, sz, k, r, plaza)
			local col = HCOL[floor(r() * #HCOL) + 1]
			list[#list + 1] = { x = x, z = z, top = top, sz = sz, k = k, plaza = plaza == true, y = top + sz + (plaza and 95 or 30), col = col, ph = r() * TAU * 5 }
		end
		for _, b in G.buildings do
			if (b.h or 0) >= 100 then
				local x, z = (b.x0 + b.x1 + 1) * TS / 2, (b.y0 + b.y1 + 1) * TS / 2
				local r = G.rng(b.seed + 311)
				if r() < (dense(x, z) and 0.32 or 0.13) then
					local sz = 57 + r() * 57
					local k = floor(r() * 8)
					add(x, z, b.h, sz, k, r)
				end
			end
		end
		for _, n in G.nodes do
			if dense(n.x, n.y) then
				local r = G.rng((n.id + 428) * 7919)
				if n.x < 146 * TS or r() < 0.62 then
					local sz = 88 + r() * 48
					local k = floor(r() * 8)
					add(n.x, n.y, 1, sz, k, r, true)
				end
			end
		end
		add(128 * TS, 63 * TS, 1, 108, 1, G.rng(144), true)
		add(50 * TS, 58 * TS, 1, 91, 3, G.rng(155), true)
	end

	-- ------------------------------------------------------------ the eight pictures, on a 256-wide sheet
	local FONT = Enum.Font.GothamBlack
	local function box(parent, x, y, w, h, col, tr, round, stroke)
		local f = Instance.new("Frame")
		f.AnchorPoint = Vector2.new(0.5, 0.5); f.Position = UDim2.fromOffset(x, y); f.Size = UDim2.fromOffset(w, h); f.BorderSizePixel = 0
		f.BackgroundColor3 = col; f.BackgroundTransparency = tr or 0; f.Rotation = 0
		if round then local c = Instance.new("UICorner"); c.CornerRadius = UDim.new(0.5, 0); c.Parent = f end
		if stroke then local s = Instance.new("UIStroke"); s.Thickness = stroke; s.Color = col; s.Transparency = 0.1; s.Parent = f end
		f.Parent = parent
		return f
	end
	local function word(parent, x, y, w, h, str, col, size)
		local t = Instance.new("TextLabel")
		t.AnchorPoint = Vector2.new(0.5, 0.5); t.Position = UDim2.fromOffset(x, y); t.Size = UDim2.fromOffset(w, h); t.BackgroundTransparency = 1; t.BorderSizePixel = 0
		t.Text = str; t.TextColor3 = col; t.TextSize = size; t.Font = FONT; t.TextTransparency = 0.05
		t.Parent = parent
		return t
	end
	-- (cx, cy: the middle of the sheet)
	local PICTURE = {
		[0] = function(g, c, cx, cy) -- a camellia crest between two brackets of an orbit
			box(g, cx, cy, 228, 228, c, 1, true, 4)
			for i = 0, 4 do local a = i / 5 * TAU; box(g, cx + sin(a) * 50, cy - cos(a) * 50, 80, 104, c, 0.2, true).Rotation = math.deg(a) end
			box(g, cx, cy, 56, 56, Color3.new(0, 0, 0), 0.25, true)
			for i = 0, 11 do local a = i / 12 * TAU; box(g, cx + cos(a) * 16, cy + sin(a) * 16, 8, 8, c, 0, true) end
		end,
		[1] = function(g, c, cx, cy) -- a giant neon carp
			box(g, cx - 10, cy + 2, 190, 100, c, 1, true, 7).Rotation = -4
			box(g, cx + 100, cy - 2, 46, 46, c, 0.1).Rotation = 45
			box(g, cx - 72, cy + 2, 14, 14, c, 0, true)
			for i = 0, 5 do box(g, cx - 40 + i * 19, cy + 2, 4, 34, c, 0.15) end
			box(g, cx + 8, cy - 62, 60, 5, c, 0.1).Rotation = -12; box(g, cx - 22, cy + 56, 60, 5, c, 0.1).Rotation = 14
			word(g, cx, cy + 96, 200, 34, "鯉", c, 30)
		end,
		[2] = function(g, c, cx, cy) -- a column of type: 電 脳 市
			box(g, cx, cy, 124, 240, c, 1, false, 5); box(g, cx, cy - 111, 124, 18, c, 0); box(g, cx, cy + 111, 124, 18, c, 0)
			for i, ch in { "電", "脳", "市" } do word(g, cx, cy - 64 + (i - 1) * 64, 120, 62, ch, c, 58) end
			for i = -3, 3 do box(g, cx - 46 + i * 16 + 4, cy + 88, 3, 14, c, 0.1).Rotation = 34 end
		end,
		[3] = function(g, c, cx, cy) -- a kabuki mask with a lit visor
			box(g, cx, cy, 156, 190, c, 1, false, 6)
			box(g, cx - 66, cy - 92, 70, 6, c, 0).Rotation = 32; box(g, cx + 66, cy - 92, 70, 6, c, 0).Rotation = -32
			box(g, cx, cy - 15, 124, 22, c, 0)
			box(g, cx - 24, cy + 46, 40, 5, c, 0).Rotation = 38; box(g, cx + 24, cy + 46, 40, 5, c, 0).Rotation = -38
			word(g, cx, cy + 74, 150, 44, "鬼", c, 38)
		end,
		[4] = function(g, c, cx, cy) -- an optic: rings, graduations, the eye in the middle
			for _, r in { 38, 72, 110 } do box(g, cx, cy, r * 2, r * 2, c, 1, true, 4.5) end
			for i = 0, 35 do
				local a, r0 = i / 36 * TAU, i % 3 ~= 0 and 112 or 100
				box(g, cx + cos(a) * (r0 + 122) / 2, cy + sin(a) * (r0 + 122) / 2, 122 - r0, 3, c, 0).Rotation = math.deg(a)
			end
			box(g, cx, cy, 124, 56, c, 1, true, 4.5); box(g, cx, cy, 30, 30, c, 0, true)
		end,
		[5] = function(g, c, cx, cy) -- an oni: horns, folded cheek plates, teeth
			for _, sd in { -1, 1 } do
				box(g, cx + sd * 70, cy - 80, 80, 6, c, 0).Rotation = -sd * 48
				box(g, cx + sd * 36, cy - 14, 58, 22, c, 1, false, 5).Rotation = sd * 14
				box(g, cx + sd * 35, cy - 16, 12, 8, c, 0)
				box(g, cx + sd * 84, cy + 20, 70, 5, c, 0).Rotation = sd * 66
				box(g, cx + sd * 30, cy + 52, 60, 34, c, 1, false, 4)
				for x = 7, 39, 9 do box(g, cx + sd * x, cy + 56, 2, 26, c, 0) end
			end
			box(g, cx, cy - 61, 90, 5, c, 0); box(g, cx, cy + 100, 60, 5, c, 0)
		end,
		[6] = function(g, c, cx, cy) -- the Kurogane crest: a hexagon, three chevrons inside it
			for i = 0, 5 do local a = (i + 0.5) / 6 * TAU; box(g, cx + sin(a) * 97, cy + cos(a) * 97, 114, 7, c, 0).Rotation = -math.deg(a) end
			for i = 0, 2 do
				local a = i / 3 * TAU
				for _, sd in { -1, 1 } do box(g, cx + sin(a) * 60 + cos(a) * sd * 30, cy - cos(a) * 60 + sin(a) * sd * 30, 70, 13, c, 0).Rotation = math.deg(a) + sd * 31 end
			end
			word(g, cx, cy + 4, 80, 60, "鉄", c, 44)
		end,
		[7] = function(g, c, cx, cy) -- two strands wound round each other, and an orbit through them
			for y = -105, 105, 10 do
				local w = math.abs(sin(y * 0.052) * 56)
				box(g, cx, cy + y, math.max(2, w * 2), 2, c, 0.1)
				box(g, cx + sin(y * 0.052) * 56, cy + y, 7, 7, c, 0); box(g, cx - sin(y * 0.052) * 56, cy + y, 7, 7, c, 0)
			end
			box(g, cx, cy, 212, 66, c, 1, true, 3).Rotation = -26
		end,
	}

	-- ------------------------------------------------------------ one hologram, built when it comes near
	local function sheet(part, face, k, col, wide, tall, bright)
		local g = Instance.new("SurfaceGui")
		g.Face = face; g.SizingMode = Enum.SurfaceGuiSizingMode.FixedSize; g.CanvasSize = Vector2.new(wide, tall); g.LightInfluence = 0; g.Brightness = bright; g.AlwaysOnTop = false
		g.ClipsDescendants = true
		PICTURE[k](g, col, wide / 2, tall / 2)
		local bar = Instance.new("Frame") -- the scan bar that climbs it
		bar.BorderSizePixel = 0; bar.BackgroundColor3 = Color3.new(0.04, 0.72, 1); bar.BackgroundTransparency = 0.15; bar.Size = UDim2.new(1, 0, 0.022, 0); bar.Position = UDim2.fromScale(0, 1)
		bar.Parent = g
		g.Parent = part
		return g, bar
	end
	local function build(h)
		local col = Draw.arr(h.col)
		local tall = h.k == 2 and 1.45 or 1
		local v = { sheets = {}, bars = {}, base = 1.35 }
		v.pic = Draw.part(folder, Vector3.new(h.sz * 2 * S, h.sz * tall * 2 * S, 0.05), HIDE, col, M.SmoothPlastic)
		v.pic.Transparency = 1
		for _, face in { Enum.NormalId.Front, Enum.NormalId.Back } do
			local g, bar = sheet(v.pic, face, h.k, col, 256, floor(256 * tall), 1.35)
			v.sheets[#v.sheets + 1] = g; v.bars[#v.bars + 1] = bar
		end
		-- the lit pad it is thrown from, and the shaft of the projector
		v.pad = Draw.part(folder, Vector3.new(1.6 * S, 20 * S, 20 * S), CFrame.new(h.x * S, (h.top + 0.8) * S, h.z * S) * CFrame.Angles(0, 0, math.pi / 2), col, M.Neon, "cyl")
		v.pad.Transparency = 0.25
		local up = h.y - h.top
		v.shaft = Draw.part(folder, Vector3.new(up * S, h.sz * 0.5 * S, h.sz * 0.5 * S), CFrame.new(h.x * S, (h.top + up / 2) * S, h.z * S) * CFrame.Angles(0, 0, math.pi / 2), col, M.Neon, "cyl")
		v.shaft.Transparency = h.plaza and 0.975 or 0.94
		v.light = Draw.light(v.pad, col, 60, 0); v.light.Enabled = false
		return v
	end
	local function buildClose(h, v) -- what is only there from nearer by
		local col = Draw.arr(h.col)
		local ring = h.sz * 1.12
		if h.k == 2 then -- a faint cylinder of light round the column of type, with three bright hoops on it
			local height = h.sz * 1.45
			v.tube = Draw.part(folder, Vector3.new(height * 2 * S, ring * 1.02 * S, ring * 1.02 * S), HIDE, col, M.Neon, "cyl"); v.tube.Transparency = 0.95
			v.hoops = {}
			for i = 1, 3 do local p = Draw.part(folder, Vector3.new(1.4 * S, ring * 1.04 * S, ring * 1.04 * S), HIDE, col, M.Neon, "cyl"); p.Transparency = 0.6; v.hoops[i] = p end
		else -- a second, dimmer picture behind the first, turning the other way
			local dim = Color3.new(0.1, 0.5, 0.66)
			v.back = Draw.part(folder, Vector3.new(ring * 2 * S, ring * 2 * S, 0.05), HIDE, dim, M.SmoothPlastic); v.back.Transparency = 1
			for _, face in { Enum.NormalId.Front, Enum.NormalId.Back } do
				local g, bar = sheet(v.back, face, h.k == 4 and 7 or 4, dim, 256, 256, 0.44)
				bar.Visible = false
			end
		end
		v.close = true
	end
	local function dropClose(v)
		if v.tube then v.tube:Destroy(); v.tube = nil; for _, p in v.hoops do p:Destroy() end; v.hoops = nil end
		if v.back then v.back:Destroy(); v.back = nil end
		v.close = false
	end
	local function drop(h)
		local v = h.view
		dropClose(v)
		v.pic:Destroy(); v.pad:Destroy(); v.shaft:Destroy()
		h.view = nil
	end

	local cam = workspace.CurrentCamera
	local near, scanT = {}, 0
	local View = { list = list }
	function View.update(dt)
		local eye = cam.CFrame.Position
		local ex, ez = eye.X / S, eye.Z / S
		scanT -= math.max(dt, 1 / 240)
		if scanT <= 0 then -- which are in reach: looked into a few times a second
			scanT = 0.4
			table.clear(near)
			for _, h in list do
				local d2 = (ex - h.x) ^ 2 + (ez - h.z) ^ 2
				if d2 <= REACH * REACH then
					if not h.view then h.view = build(h) end
					local v = h.view
					if d2 < CLOSE * CLOSE then if not v.close then buildClose(h, v) end elseif v.close and d2 > (CLOSE * 1.1) ^ 2 then dropClose(v) end
					h.d2 = d2; near[#near + 1] = h
				elseif h.view and d2 > (REACH * 1.15) ^ 2 then drop(h) end
			end
			table.sort(near, function(a, b) return a.d2 < b.d2 end)
		end
		for i, h in near do
			local v = h.view
			if v then
				local dx, dz = ex - h.x, ez - h.z
				local t = G.time + h.ph
				local tear = sin(floor(t * 13) * 63.1 + h.ph) > 0.986
				local fl = (0.88 + 0.08 * sin(t * 3)) * (tear and 0.68 or 1)
				local facing = math.atan2(-dx, dz)
				local a = facing + 0.49 * sin(t * 0.42)
				local swim = h.k == 1 and sin(t * 0.65) * h.sz * 0.26 or 0 -- (the carp swims from side to side)
				local bob = 6 * sin(t * 0.84) + swim * 0.24
				local height = h.sz * (h.k == 2 and 1.45 or 1)
				local y = h.y + bob + height - h.sz
				v.pic.CFrame = CFrame.new((h.x + cos(a) * swim) * S, y * S, (h.z + sin(a) * swim) * S) * CFrame.Angles(0, -a, 0)
				local scan = (t * 0.37) % 1
				local thick = tear and 0.085 or 0.022
				for j = 1, 2 do
					v.sheets[j].Brightness = v.base * fl
					v.bars[j].Position = UDim2.fromScale(tear and (j == 1 and -0.065 or 0.065) or 0.011, 1 - math.min(1, scan + thick))
					v.bars[j].Size = UDim2.fromScale(1, thick)
				end
				if v.close then
					if v.tube then
						local spin = CFrame.new(h.x * S, y * S, h.z * S) * CFrame.Angles(0, t * 0.24, 0) * CFrame.Angles(0, 0, math.pi / 2)
						v.tube.CFrame = spin
						for n, lv in { y - height, y + height, y - height + 2 * height * scan } do v.hoops[n].CFrame = CFrame.new(h.x * S, lv * S, h.z * S) * CFrame.Angles(0, 0, math.pi / 2) end
					else
						v.back.CFrame = CFrame.new(h.x * S, (y - bob * 1.6) * S, h.z * S) * CFrame.Angles(0, -(facing - 0.68 * sin(t * 0.42)), 0)
					end
				end
				-- the nearest three bathe towers and streets in their colour
				local lit = i <= 3
				if lit ~= v.lit then v.lit = lit; v.light.Enabled = lit end
				if lit then v.light.Brightness = 1.6 * fl end
			end
		end
	end
	return View
end
