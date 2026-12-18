--!nolint
-- Figures: the people of the city — Tsubaki, guards, targets, police, passers-by, and the dead — as small jointed block
-- figures, posed every frame from what the simulation says they are doing. Figures are pooled: only people near the
-- player have one.
local Draw = require(script.Parent.Draw)
local S, hex = Draw.S, Draw.hex
local M = Enum.Material
local PI = math.pi

return function(G)
	local folder = Instance.new("Folder"); folder.Name = "People"; folder.Parent = workspace
	local RANGE = 1100 -- (units) how far off people are drawn
	local SKIN = hex("#d9b08c")
	local LOOKS = {
		player = { shirt = "#15151b", legs = "#101014", hair = "#0b0b0f", belt = "#b3261e" },
		guard = { shirt = "#23262e", legs = "#1a1c22", hair = "#0e0e12" },
		cop = { shirt = "#27407a", legs = "#1c2440", hair = "#182244", cap = true },
		red = { shirt = "#8a1c24", legs = "#1a1c22", hair = "#0e0e12" },
		white = { shirt = "#e6e2d8", legs = "#d0ccc2", hair = "#3a3a3a" },
		grey = { shirt = "#7c8088", legs = "#5a5e66", hair = "#b8b8b8" },
		navy = { shirt = "#1f2c52", legs = "#161d38", hair = "#101014" },
		purple = { shirt = "#5a2c6e", legs = "#2a1c33", hair = "#d8d8e0" },
	}
	local function lookOf(n)
		if n == G.player then return LOOKS.player, "player" end
		if type(n.look) == "table" then return n.look, n.look.shirt .. n.look.hair end
		if n.kind == "cop" then return LOOKS.cop, "cop" end
		local l = LOOKS[n.look]
		if l then return l, n.look end
		return LOOKS.guard, "guard"
	end

	local pool = {}
	local function make()
		local m = Instance.new("Model"); m.Name = "Figure"
		local f = { model = m, phase = 0, swing = 0, crouch = 0 }
		local function P(sx, sy, sz, mat) return Draw.part(m, Vector3.new(sx, sy, sz), CFrame.new(), SKIN, mat or M.SmoothPlastic) end
		f.torso = P(1.0, 1.6, 0.55, M.Fabric); f.belt = P(1.04, 0.22, 0.6, M.Fabric)
		f.head = P(0.72, 0.8, 0.72); f.hair = P(0.8, 0.34, 0.8)
		f.armL = P(0.3, 1.5, 0.3, M.Fabric); f.armR = P(0.3, 1.5, 0.3, M.Fabric)
		f.legL = P(0.4, 2.0, 0.4, M.Fabric); f.legR = P(0.4, 2.0, 0.4, M.Fabric)
		f.tool = P(0.12, 0.7, 0.24, M.Metal); f.tool.Color = hex("#1c1d22")
		f.parts = { f.torso, f.belt, f.head, f.hair, f.armL, f.armR, f.legL, f.legR, f.tool }
		-- what is over their head: ? ! and what they say
		local bb = Instance.new("BillboardGui")
		bb.Size = UDim2.fromOffset(90, 34); bb.StudsOffset = Vector3.new(0, 1.7, 0); bb.AlwaysOnTop = true; bb.Adornee = f.head; bb.MaxDistance = 260; bb.Enabled = false
		local t = Instance.new("TextLabel")
		t.Size = UDim2.fromScale(1, 1); t.BackgroundTransparency = 1; t.Font = Enum.Font.GothamBlack; t.TextSize = 26; t.TextStrokeTransparency = 0.3; t.Text = ""
		t.Parent = bb; bb.Parent = m
		f.bb = bb; f.label = t; f.said = ""
		local sp = Instance.new("SpotLight") -- a guard's torch
		sp.Face = Enum.NormalId.Front; sp.Range = G.TORCH.r * S * 1.15; sp.Angle = math.deg(G.TORCH.half * 2) + 8; sp.Brightness = 3; sp.Color = Color3.fromRGB(255, 240, 200); sp.Enabled = false; sp.Shadows = false
		sp.Parent = f.torso; f.torch = sp
		return f
	end
	local function skin(f, n)
		local l, key = lookOf(n)
		if f.skinKey == key then return end
		f.skinKey = key
		local shirt = hex(l.shirt)
		f.torso.Color = shirt; f.armL.Color = shirt; f.armR.Color = shirt
		local legs = l.legs and hex(l.legs) or hex("#2a2c33")
		f.legL.Color = legs; f.legR.Color = legs
		f.belt.Color = l.belt and hex(l.belt) or legs
		f.hair.Color = hex(l.hair); f.head.Color = SKIN
		f.hair.Size = l.cap and Vector3.new(0.86, 0.3, 0.95) or Vector3.new(0.8, 0.34, 0.8)
	end
	local function fade(f, tr)
		if f.fade == tr then return end
		f.fade = tr
		for _, p in f.parts do p.Transparency = tr end
	end

	local figs = {} -- person -> figure
	local stamp = 0
	local View = {}

	local function release(n, f)
		figs[n] = nil
		f.model.Parent = nil; f.bb.Enabled = false; f.torch.Enabled = false
		if f.hl then f.hl.Enabled = false end
		pool[#pool + 1] = f
	end
	local function get(n)
		local f = figs[n]
		if f and f.uid ~= n.uid then release(n, f); f = nil end -- (the same table, a new passer-by)
		if not f then
			f = table.remove(pool) or make()
			f.uid = n.uid; f.lx = n.x; f.ly = n.y; f.swing = 0; f.crouch = 0; f.said = ""; f.label.Text = ""
			figs[n] = f
			f.model.Parent = folder
		end
		skin(f, n)
		f.stamp = stamp
		return f
	end

	-- Stand a figure at `base` (feet on the ground, facing forward). o: swing, crouch 0..1, aL/aR arm angles, lean, tool
	local function pose(f, base, o)
		local crouch, sw = o.crouch or 0, o.swing or 0
		local hip = base * CFrame.new(0, 2.0 - crouch * 0.95, 0)
		f.legL.CFrame = hip * CFrame.new(-0.26, 0, 0) * CFrame.Angles(sw + crouch * 1.15, 0, 0) * CFrame.new(0, -1.0, 0)
		f.legR.CFrame = hip * CFrame.new(0.26, 0, 0) * CFrame.Angles(-sw - crouch * 0.55, 0, 0) * CFrame.new(0, -1.0, 0)
		local chest = hip * CFrame.Angles(-(crouch * 0.5 + (o.lean or 0)), 0, 0)
		f.torso.CFrame = chest * CFrame.new(0, 0.8, 0)
		f.belt.CFrame = chest * CFrame.new(0, 0.1, 0)
		f.head.CFrame = chest * CFrame.new(0, 2.02, 0)
		f.hair.CFrame = chest * CFrame.new(0, 2.44, 0.03)
		local aL, aR = o.aL or -sw * 0.8, o.aR or sw * 0.8
		f.armL.CFrame = chest * CFrame.new(-0.67, 1.5, 0) * CFrame.Angles(aL, 0, 0) * CFrame.new(0, -0.75, 0)
		local armR = chest * CFrame.new(0.67, 1.5, 0) * CFrame.Angles(aR, 0, 0)
		f.armR.CFrame = armR * CFrame.new(0, -0.75, 0)
		local tool = f.tool
		if o.tool == "blade" or o.tool == "long" then
			local len = o.tool == "long" and 3.6 or 2.6
			if tool.Size.Y ~= len then tool.Size = Vector3.new(0.07, len, 0.16); tool.Color = hex("#cfd6e0") end
			tool.Transparency = f.fade or 0
			tool.CFrame = armR * CFrame.new(0, -1.5, 0) * CFrame.Angles(o.bladeA or 1.9, 0, 0) * CFrame.new(0, -len / 2, 0)
			f.hand = armR * CFrame.new(0, -1.5, 0)
		elseif o.tool == "gun" then
			if tool.Size.Y ~= 0.8 then tool.Size = Vector3.new(0.14, 0.8, 0.26); tool.Color = hex("#1c1d22") end
			tool.Transparency = f.fade or 0
			tool.CFrame = armR * CFrame.new(0, -1.75, -0.1)
			f.hand = armR * CFrame.new(0, -2.2, -0.1)
		else
			tool.Transparency = 1; f.hand = nil
		end
	end

	local function overhead(f, text, col)
		if f.said ~= text then
			f.said = text; f.label.Text = text; f.bb.Enabled = text ~= ""
		end
		if text ~= "" and col then f.label.TextColor3 = col end
	end
	local GOLD, RED, CYAN, YEL, WHITE = Color3.fromRGB(232, 195, 90), Color3.fromRGB(255, 60, 70), Color3.fromRGB(0, 240, 255), Color3.fromRGB(255, 220, 90), Color3.new(1, 1, 1)
	local function highlight(f, on, col)
		if not on then if f.hl then f.hl.Enabled = false end; return end
		if not f.hl then
			local h = Instance.new("Highlight")
			h.DepthMode = Enum.HighlightDepthMode.AlwaysOnTop; h.FillTransparency = 0.55; h.OutlineTransparency = 0
			h.Parent = f.model; f.hl = h
		end
		f.hl.FillColor = col; f.hl.OutlineColor = col; f.hl.Enabled = true
	end

	local function walkSwing(f, n, dt, k)
		local d = G.hypot(n.x - f.lx, n.y - f.ly)
		f.lx = n.x; f.ly = n.y
		if d > 0.02 and d < 60 then f.phase += d * (k or 0.16); f.swing += (math.sin(f.phase) * 0.7 - f.swing) * math.min(1, dt * 20)
		else f.swing += (0 - f.swing) * math.min(1, dt * 10) end
		return f.swing
	end

	local function drawNpc(n, dt, focus)
		local f = get(n)
		local down = n.dead or (n.stunT or 0) > 0
		if down then
			local base = CFrame.new(n.x * S, 0.32, n.y * S) * Draw.yaw(n.dead and n.bodyAng or n.ang) * CFrame.Angles(PI / 2, 0, 0) * CFrame.new(0, -2.3, 0)
			pose(f, base, { aL = -0.5, aR = 0.4 })
			f.lx = n.x; f.ly = n.y
			overhead(f, (n.dead and n.ko) and "z" or "", WHITE)
			f.torch.Enabled = false
			highlight(f, false)
			return
		end
		local sw = walkSwing(f, n, dt)
		local alert = n.kind ~= "civ" and n.state == "alert"
		local flinch = (n.flinchT or 0) > 0 and 0.35 or 0
		pose(f, Draw.at(n.x, 0, n.y, n.ang), { swing = sw, aR = alert and PI / 2 or nil, tool = alert and "gun" or nil, lean = -flinch })
		f.torch.Enabled = n.torch == true
		if (n.barkT or 0) > 0 and n.bark ~= "" then overhead(f, n.bark, WHITE)
		elseif n.kind == "civ" then overhead(f, ((n.panicT or 0) > 0 and type(n.call) == "table") and "☎" or "", YEL)
		elseif alert then overhead(f, "!", RED)
		elseif n.sus > 0.05 then overhead(f, "?", YEL:Lerp(RED, math.clamp(n.sus, 0, 1)))
		else overhead(f, "", WHITE) end
		local mark = n.kind == "target" or n.mark
		if n.tagged then highlight(f, true, mark and GOLD or CYAN)
		elseif focus and n.kind ~= "civ" then highlight(f, true, mark and GOLD or RED)
		else highlight(f, false) end
	end

	local function drawPlayer(p, dt, firstPerson)
		if p.car or (firstPerson and not p.dead) then
			local f = figs[p]
			if f then release(p, f) end
			G.muzzle = nil
			return
		end
		local f = get(p)
		fade(f, G.magic.veil > 0 and 0.75 or 0)
		if p.dead then
			pose(f, CFrame.new(p.x * S, p.z * S + 0.32, p.y * S) * Draw.yaw(p.ang) * CFrame.Angles(PI / 2, 0, 0) * CFrame.new(0, -2.3, 0), { aL = -0.5, aR = 0.4 })
			G.muzzle = nil
			return
		end
		local sw = walkSwing(f, p, dt, p.sneak and 0.22 or 0.14)
		local want = (p.sneak and not p.air) and (1 - 0.45 * (p.peek or 0)) or 0
		f.crouch += (want - f.crouch) * math.min(1, dt * 12)
		local w = G.WEAPONS[p.cur]
		local o = { swing = sw, crouch = f.crouch }
		local ang, h = p.ang, p.z
		if p.climb then
			ang = math.atan2(p.climb.dy, p.climb.dx)
			local reach = math.sin(G.time * 7) * (p.moving and 0.35 or 0)
			o.aL = PI * 0.85 + reach; o.aR = PI * 0.85 - reach; o.swing = reach; o.crouch = 0
		elseif p.swim then
			h = -13; o.aL = PI / 2 + math.sin(G.time * 5) * 0.5; o.aR = PI / 2 - math.sin(G.time * 5) * 0.5; o.swing = 0; o.crouch = 0; o.lean = 0.5
		elseif p.air then
			o.aL = 0.6; o.aR = -0.4; o.swing = 0.5
		end
		if p.armed and not p.climb and not p.swim then
			if w.melee then
				o.tool = p.cur == "odachi" and "long" or "blade"
				if p.swingT > 0 then
					local u = 1 - math.clamp(p.swingT / 0.2, 0, 1)
					o.aR = 2.5 - u * 2.1; o.bladeA = 1.2
				else o.aR = 0.5; o.bladeA = 1.9 end
			else
				o.tool = "gun"
				local hot = G.aiming or G.time - p.shotAt < 0.6
				o.aR = hot and PI / 2 or 0.35
				if hot and w.heavy or (hot and p.cur == "smg") then o.aL = PI / 2 - 0.1 end
			end
		end
		pose(f, Draw.at(p.x, h, p.y, ang), o)
		if f.hand and o.tool == "gun" then
			local v = f.hand.Position
			G.muzzle = { v.X / S, v.Y / S, v.Z / S }
		else G.muzzle = nil end
	end

	function View.update(dt, firstPerson)
		stamp += 1
		local p = G.player
		local focus = G.focusT > 0
		for _, n in G.npcs do
			if math.abs(n.x - p.x) < RANGE and math.abs(n.y - p.y) < RANGE and not n.gone then drawNpc(n, dt, focus) end
		end
		for _, b in G.bodies do
			if not b.gone and math.abs(b.x - p.x) < RANGE and math.abs(b.y - p.y) < RANGE then
				local f = figs[b]
				if not f or f.stamp ~= stamp then drawNpc(b, dt, false) end
			end
		end
		drawPlayer(p, dt, firstPerson)
		for n, f in figs do
			if f.stamp ~= stamp then release(n, f) end
		end
	end
	function View.clear()
		for n, f in figs do release(n, f) end
	end
	return View
end
