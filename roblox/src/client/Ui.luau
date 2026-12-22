--!nolint
-- Ui: the pieces the HUD and the menus are both made of. The web game draws its optics on a 1024 x 640 canvas
-- (js/hud.js: text, tag, panel, bar, corners); these are the same pieces as GUI objects, in the same units, so the
-- positions in Hud.luau and Menus.luau can be read straight across from the original. A UIScale fits them to the screen.
local Ui = {}

local function hex(s) return Color3.fromRGB(tonumber(s:sub(2, 3), 16), tonumber(s:sub(4, 5), 16), tonumber(s:sub(6, 7), 16)) end
Ui.hex = hex
Ui.GOLD, Ui.CYAN, Ui.RED, Ui.PAPER, Ui.DIM, Ui.BLUE = hex("#fcee0a"), hex("#00f0ff"), hex("#ff2a4b"), hex("#e3fbff"), hex("#8cacbb"), hex("#488aff")
Ui.INK, Ui.SHADOW, Ui.BACK = hex("#060a12"), hex("#020710"), Color3.fromRGB(8, 12, 22)
-- The original is set in Rajdhani with a monospace for its small capitals; these are the nearest faces Roblox carries.
Ui.F, Ui.MONO, Ui.HEAVY = Enum.Font.RobotoCondensed, Enum.Font.RobotoMono, Enum.Font.GothamBlack
local ALIGN = { left = Enum.TextXAlignment.Left, right = Enum.TextXAlignment.Right, center = Enum.TextXAlignment.Center }
local AX = { left = 0, right = 1, center = 0.5 }

-- (string.upper leaves the long vowels of romanised Japanese alone)
function Ui.upper(s) return (string.gsub(string.gsub(string.upper(tostring(s or "")), "ō", "Ō"), "ū", "Ū")) end
function Ui.frame(parent, x, y, w, h, col, tr)
	local f = Instance.new("Frame")
	f.Position = UDim2.fromOffset(x, y); f.Size = UDim2.fromOffset(w, h); f.BackgroundColor3 = col or Ui.BACK; f.BackgroundTransparency = tr or 0; f.BorderSizePixel = 0
	f.Parent = parent
	return f
end
-- A line of text whose middle is at (x, y), as the canvas draws it (textBaseline 'middle'): size in canvas pixels, a dark
-- edge under it, and `width` the most it may take.
function Ui.text(parent, s, x, y, size, col, align, width, mono)
	local t = Instance.new("TextLabel")
	align = align or "left"
	width = width or 400
	t.AnchorPoint = Vector2.new(AX[align], 0.5); t.Position = UDim2.fromOffset(x, y); t.Size = UDim2.fromOffset(width, size + 6)
	t.BackgroundTransparency = 1; t.BorderSizePixel = 0; t.Text = s or ""; t.TextSize = size; t.TextColor3 = col or Ui.PAPER
	t.Font = mono and Ui.MONO or Ui.F; t.TextXAlignment = ALIGN[align]; t.TextYAlignment = Enum.TextYAlignment.Center
	t.TextStrokeColor3 = Ui.SHADOW; t.TextStrokeTransparency = 0.45; t.TextTransparency = 0; t.TextWrapped = false; t.TextTruncate = Enum.TextTruncate.AtEnd
	t.Parent = parent
	return t
end
-- Small capitals in the monospace: every label on the instruments.
function Ui.tag(parent, s, x, y, col, align, width, size)
	return Ui.text(parent, Ui.upper(s), x, y, size or 10, col or Ui.CYAN, align, width, true)
end
-- Several lines, from the top left corner.
function Ui.wrap(parent, s, x, y, w, size, lines, col)
	local t = Instance.new("TextLabel")
	t.Position = UDim2.fromOffset(x, y - size / 2 - 1); t.Size = UDim2.fromOffset(w, lines * (size + 4)); t.BackgroundTransparency = 1; t.BorderSizePixel = 0
	t.Text = s or ""; t.TextSize = size; t.TextColor3 = col or Ui.PAPER; t.Font = Ui.F; t.TextXAlignment = Enum.TextXAlignment.Left; t.TextYAlignment = Enum.TextYAlignment.Top
	t.TextWrapped = true; t.TextTruncate = Enum.TextTruncate.AtEnd; t.TextStrokeColor3 = Ui.SHADOW; t.TextStrokeTransparency = 0.45; t.TextTransparency = 0; t.LineHeight = 1.12
	t.Parent = parent
	return t
end
-- A panel: dark glass, a thin lit edge in its accent colour, a bar of that colour at the top left and a short one at the
-- bottom right. (The original cuts two corners off each panel and rules faint scan lines across it; a Frame cannot be cut,
-- so these are square.) Returns the frame and a function that changes the accent.
function Ui.panel(parent, x, y, w, h, accent, cut)
	accent = accent or Ui.RED; cut = cut or 9
	local f = Ui.frame(parent, x, y, w, h, Ui.BACK, 0.16)
	local st = Instance.new("UIStroke"); st.Thickness = 1; st.Color = accent; st.Transparency = 0.4; st.Parent = f
	local a = Ui.frame(f, cut, 0, math.min(w * 0.26, 42), 2, accent)
	local b = Ui.frame(f, w - cut - 17, h - 2, 17, 2, accent)
	local now = accent
	return f, function(c) if c ~= now then now = c; st.Color = c; a.BackgroundColor3 = c; b.BackgroundColor3 = c end end, b
end
-- A meter in n segments. Returns a function (frac, colour).
function Ui.bar(parent, x, y, w, h, col, n)
	n = n or 1
	local step, gap = w / n, n > 1 and 2 or 0
	local fills, last, lastCol = {}, -1, col
	for i = 1, n do
		local back = Ui.frame(parent, x + (i - 1) * step, y, step - gap, h, hex("#385063"), 0.4)
		local f = Instance.new("Frame"); f.Size = UDim2.fromScale(0, 1); f.BackgroundColor3 = col; f.BorderSizePixel = 0; f.Parent = back
		fills[i] = f
	end
	return function(frac, c)
		frac = math.clamp(frac, 0, 1)
		if c and c ~= lastCol then lastCol = c; for i = 1, n do fills[i].BackgroundColor3 = c end end
		if math.abs(frac - last) < 0.002 then return end
		last = frac
		for i = 1, n do fills[i].Size = UDim2.fromScale(math.clamp(frac * n - (i - 1), 0, 1), 1) end
	end
end
-- Four corner brackets round a box. Returns a function (x, y, w, h, colour, k) that moves them, or hides them with nil.
function Ui.corners(parent, col)
	local arms = {}
	for i = 1, 8 do arms[i] = Ui.frame(parent, 0, 0, 1, 1, col or Ui.CYAN); arms[i].Visible = false end
	local shown = false
	return function(x, y, w, h, c, k)
		if not x then if shown then shown = false; for i = 1, 8 do arms[i].Visible = false end end; return end
		k = k or 9
		local i = 0
		for dx = 0, 1 do for dy = 0, 1 do
			local ax, ay = x + dx * w, y + dy * h
			local hz, vt = arms[i + 1], arms[i + 2]
			i += 2
			hz.Position = UDim2.fromOffset(dx == 0 and ax or ax - k, ay - 1); hz.Size = UDim2.fromOffset(k, 2)
			vt.Position = UDim2.fromOffset(ax - 1, dy == 0 and ay or ay - k); vt.Size = UDim2.fromOffset(2, k)
			if c then hz.BackgroundColor3 = c; vt.BackgroundColor3 = c end
			if not shown then hz.Visible = true; vt.Visible = true end
		end end
		shown = true
	end
end
-- Faint cyan rules every `spacing` pixels, as over the radar, the map and every full screen.
function Ui.grid(parent, w, h, spacing)
	local col = Ui.CYAN
	for i = 0, w, spacing do Ui.frame(parent, i, 0, 1, h, col, 0.914) end
	for i = 0, h, spacing do Ui.frame(parent, 0, i, w, 1, col, 0.914) end
end
-- A ScreenGui of its own, with a root frame in canvas units: 640 high, as wide as the screen allows (never under 1024).
-- Returns the gui, the root, and a function to call each frame that refits it and gives back the width and height in units.
function Ui.canvas(gui, name, order)
	local sg = Instance.new("ScreenGui")
	sg.Name = name; sg.ResetOnSpawn = false; sg.IgnoreGuiInset = true; sg.DisplayOrder = order; sg.ZIndexBehavior = Enum.ZIndexBehavior.Sibling
	local root = Instance.new("Frame"); root.Name = "Root"; root.BackgroundTransparency = 1; root.BorderSizePixel = 0; root.Size = UDim2.fromOffset(1024, 640); root.Position = UDim2.fromOffset(0, 0)
	local scale = Instance.new("UIScale"); scale.Scale = 1; scale.Parent = root
	root.Parent = sg
	sg.Parent = gui.Parent
	local cam = workspace.CurrentCamera
	local vx, vy, W, H, K = 0, 0, 1024, 640, 1
	local function fit()
		local vp = _G.TsubakiFakeView or cam.ViewportSize -- (a test can ask for a phone's shape in a desktop window)
		if vp.X ~= vx or vp.Y ~= vy then
			vx, vy = vp.X, vp.Y
			K = math.max(0.1, math.min(vy / 500, vx / 800)) -- (drawn a quarter larger than the original's, to be read in a small window)
			W, H = vx / K, vy / K
			scale.Scale = K; root.Size = UDim2.fromOffset(W, H)
		end
		return W, H, K
	end
	fit()
	return sg, root, fit
end
-- Setting a property costs something even when nothing changes; the HUD sets hundreds a frame. These remember.
function Ui.cache()
	local text, vis = {}, {}
	local C = {}
	function C.text(o, s) if text[o] ~= s then text[o] = s; o.Text = s end end
	function C.show(o, on) on = on and true or false; if vis[o] ~= on then vis[o] = on; o.Visible = on end end
	return C
end

-- Things drawn afresh every frame (blips, brackets, arcs): the canvas would just draw them; here each kind has a pool of
-- GUI objects that are moved into place, and whatever is not asked for in a frame is hidden. All positions are centres.
function Ui.pool(layer)
	local items, used = {}, {}
	local P = {}
	local function get(kind, make)
		local list = items[kind]
		if not list then list = {}; items[kind] = list; used[kind] = 0 end
		local n = used[kind] + 1
		used[kind] = n
		local it = list[n]
		if not it then it = make(); it.on = true; list[n] = it
		elseif not it.on then it.on = true; it.f.Visible = true end
		return it
	end
	function P.begin() for k in used do used[k] = 0 end end
	function P.finish()
		for k, list in items do
			for i = used[k] + 1, #list do local it = list[i]; if it.on then it.on = false; it.f.Visible = false end end
		end
	end
	local function newFrame(round, stroke)
		local f = Instance.new("Frame")
		f.AnchorPoint = Vector2.new(0.5, 0.5); f.BorderSizePixel = 0; f.Rotation = 0; f.Visible = true; f.BackgroundTransparency = stroke and 1 or 0
		local it = { f = f }
		if round then local c = Instance.new("UICorner"); c.CornerRadius = UDim.new(0.5, 0); c.Parent = f end
		if stroke then local st = Instance.new("UIStroke"); st.Thickness = 2; st.Parent = f; it.st = st end
		f.Parent = layer
		return it
	end
	local function mkRect() return newFrame(false, false) end
	local function mkDot() return newFrame(true, false) end
	local function mkRing() return newFrame(true, true) end
	function P.rect(x, y, w, h, col, tr, rot)
		local f = get("rect", mkRect).f
		f.Position = UDim2.fromOffset(x, y); f.Size = UDim2.fromOffset(w, h); f.BackgroundColor3 = col; f.BackgroundTransparency = tr or 0; f.Rotation = rot or 0
	end
	function P.dot(x, y, r, col, tr)
		local f = get("dot", mkDot).f
		f.Position = UDim2.fromOffset(x, y); f.Size = UDim2.fromOffset(r * 2, r * 2); f.BackgroundColor3 = col; f.BackgroundTransparency = tr or 0
	end
	function P.ring(x, y, r, col, thick, tr)
		local it = get("ring", mkRing)
		it.f.Position = UDim2.fromOffset(x, y); it.f.Size = UDim2.fromOffset(r * 2, r * 2); it.st.Color = col; it.st.Thickness = thick or 2; it.st.Transparency = tr or 0
	end
	function P.line(x0, y0, x1, y1, w, col, tr)
		local dx, dy = x1 - x0, y1 - y0
		P.rect((x0 + x1) / 2, (y0 + y1) / 2, math.sqrt(dx * dx + dy * dy), w, col, tr, math.deg(math.atan2(dy, dx)))
	end
	local function mkText()
		local t = Instance.new("TextLabel")
		t.AnchorPoint = Vector2.new(0.5, 0.5); t.BackgroundTransparency = 1; t.BorderSizePixel = 0; t.Size = UDim2.fromOffset(240, 24); t.Rotation = 0; t.Visible = true
		t.TextStrokeColor3 = Ui.SHADOW; t.TextStrokeTransparency = 0.45; t.TextXAlignment = Enum.TextXAlignment.Center; t.Text = ""; t.Font = Ui.F
		t.Parent = layer
		return { f = t, s = "", mono = false }
	end
	function P.text(s, x, y, size, col, tr, mono, rot)
		local it = get("text", mkText)
		local t = it.f
		if it.s ~= s then it.s = s; t.Text = s end
		mono = mono == true
		if it.mono ~= mono then it.mono = mono; t.Font = mono and Ui.MONO or Ui.F end
		t.Position = UDim2.fromOffset(x, y); t.TextSize = size; t.TextColor3 = col; t.TextTransparency = tr or 0; t.TextStrokeTransparency = 0.45 + 0.55 * (tr or 0); t.Rotation = rot or 0
	end
	return P
end

return Ui
