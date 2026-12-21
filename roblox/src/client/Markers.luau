--!nolint
-- Markers: signs that hang in the air over the places worth knowing — the arms dealer, the tattoo parlours, the fixers
-- with their hit lists, the safehouse — readable through walls from a few blocks off, each with how far away it is.
local Draw = require(script.Parent.Draw)
local S = Draw.S

return function(G)
	local Mk = {}
	local folder = Instance.new("Folder"); folder.Name = "Markers"; folder.Parent = workspace
	local list = {}
	local function add(x, y, glyph, name, col, reach)
		local p = Instance.new("Part")
		p.Anchored = true; p.CanCollide = false; p.CanQuery = false; p.CanTouch = false; p.Transparency = 1; p.Size = Vector3.new(1, 1, 1)
		p.CFrame = CFrame.new(x * S, 46 * S, y * S); p.Parent = folder
		local bb = Instance.new("BillboardGui")
		bb.Size = UDim2.fromOffset(150, 52); bb.AlwaysOnTop = true; bb.LightInfluence = 0; bb.MaxDistance = (reach or 1500) * S; bb.ResetOnSpawn = false
		local badge = Instance.new("Frame")
		badge.Size = UDim2.fromOffset(34, 34); badge.Position = UDim2.fromOffset(58, 0); badge.BackgroundColor3 = Color3.fromRGB(6, 9, 16); badge.BackgroundTransparency = 0.15; badge.BorderSizePixel = 0; badge.Rotation = 45
		local st = Instance.new("UIStroke"); st.Color = col; st.Thickness = 2; st.Parent = badge
		badge.Parent = bb
		local g = Instance.new("TextLabel")
		g.Size = UDim2.fromOffset(34, 34); g.Position = UDim2.fromOffset(58, 0); g.BackgroundTransparency = 1; g.Text = glyph; g.TextColor3 = col; g.TextSize = 22; g.Font = Enum.Font.GothamBlack
		g.Parent = bb
		local t = Instance.new("TextLabel")
		t.Size = UDim2.fromOffset(150, 14); t.Position = UDim2.fromOffset(0, 38); t.BackgroundTransparency = 1; t.Text = name; t.TextColor3 = Color3.fromRGB(227, 251, 255); t.TextSize = 12; t.Font = Enum.Font.GothamBold
		t.TextStrokeTransparency = 0.3; t.TextStrokeColor3 = Color3.fromRGB(2, 7, 16)
		t.Parent = bb
		bb.Parent = p
		list[#list + 1] = { x = x, y = y, bb = bb, t = t, name = name, shown = true }
	end
	local built = false
	local function build()
		built = true
		local sh, home = G.pois.shop, G.pois.safehouse
		add(sh.x, sh.y, "銃", "GUN SHOP", Color3.fromRGB(60, 220, 255), 2400)
		add(home.x, home.y, "家", "SAFEHOUSE", Color3.fromRGB(140, 230, 150), 2400)
		for _, k in G.pois.ink do add(k.x, k.y, "彫", "TATTOO PARLOUR", Color3.fromRGB(176, 138, 255), 1600) end
		for _, f in G.pois.fixers do add(f.x, f.y, "殺", "HIT LIST", Color3.fromRGB(255, 61, 110), 2400) end
	end
	local tick = 0
	function Mk.update(dt)
		if not built then build() end
		tick -= math.max(dt, 1 / 240)
		if tick > 0 then return end
		tick = 0.25
		local p = G.player
		for _, m in list do
			local d = G.hypot(m.x - p.x, m.y - p.y)
			local on = d > 70 and not p.car or (p.car ~= nil and d > 70) -- (standing at it, the prompt says what it is)
			if on ~= m.shown then m.shown = on; m.bb.Enabled = on end
			if on then m.t.Text = m.name .. "  " .. math.floor(d / 32 + 0.5) .. "m" end
		end
	end
	return Mk
end
