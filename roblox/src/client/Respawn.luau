--!nolint
-- Respawn: coming back after dying. The screen goes dark, then opens again on her as she forms out of camellia petals:
-- a column of red petals and light rises where she stands, her avatar fades in through it, and the camera settles back
-- from a wider view. About two seconds, and she can move from the first moment.
local Draw = require(script.Parent.Draw)
local S = Draw.S

return function(G, gui)
	local R = {}
	local DUR = 2.2
	local t = nil
	local RED, PINK = Color3.new(0.86, 0.1, 0.16), Color3.new(1, 0.62, 0.7)

	local shade = Instance.new("Frame")
	shade.Name = "RespawnShade"; shade.Size = UDim2.new(1, 0, 1, 0); shade.BackgroundColor3 = Color3.new(0.02, 0, 0.01)
	shade.BackgroundTransparency = 1; shade.BorderSizePixel = 0; shade.ZIndex = 50; shade.Visible = false; shade.Parent = gui
	local mark = Instance.new("TextLabel")
	mark.Size = UDim2.new(1, 0, 0, 120); mark.Position = UDim2.new(0, 0, 0.5, -60); mark.BackgroundTransparency = 1
	mark.Text = "椿"; mark.TextColor3 = RED; mark.TextSize = 96; mark.Font = Enum.Font.SourceSansBold; mark.TextTransparency = 1; mark.ZIndex = 51; mark.Parent = shade

	local at = Instance.new("Part")
	at.Anchored = true; at.CanCollide = false; at.CanQuery = false; at.CanTouch = false; at.Transparency = 1
	at.Size = Vector3.new(3, 0.2, 3); at.CFrame = CFrame.new(0, -500, 0); at.Parent = workspace
	local function emitter(tex, col, life, speed, size, up, spread)
		local e = Instance.new("ParticleEmitter")
		e.Texture = tex; e.Color = ColorSequence.new(col); e.Enabled = false; e.Rate = 0
		e.Lifetime = NumberRange.new(life * 0.6, life); e.Speed = NumberRange.new(speed * 0.5, speed)
		e.Size = NumberSequence.new({ NumberSequenceKeypoint.new(0, size), NumberSequenceKeypoint.new(1, size * 0.2) })
		e.Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0.1), NumberSequenceKeypoint.new(0.7, 0.3), NumberSequenceKeypoint.new(1, 1) })
		e.SpreadAngle = Vector2.new(spread, spread); e.Acceleration = Vector3.new(0, up, 0); e.Drag = 1.5
		e.Rotation = NumberRange.new(0, 360); e.RotSpeed = NumberRange.new(-200, 200); e.LightEmission = 0.7; e.LightInfluence = 0
		e.EmissionDirection = Enum.NormalId.Top; e.Parent = at
		return e
	end
	local petals = emitter("rbxasset://textures/particles/sparkles_main.dds", RED, 1.6, 9, 0.9, 5, 35)
	local blossom = emitter("rbxasset://textures/particles/sparkles_main.dds", PINK, 1.2, 14, 0.5, -6, 180)
	local mist = emitter("rbxasset://textures/particles/smoke_main.dds", RED, 1.4, 4, 4, 3, 60)
	local light = Instance.new("PointLight"); light.Color = PINK; light.Range = 30; light.Brightness = 0; light.Shadows = false; light.Enabled = true; light.Parent = at

	-- Call when she has just been put back on her feet.
	function R.play()
		t = 0
		shade.Visible = true; shade.BackgroundTransparency = 0; mark.TextTransparency = 0
		local p = G.player
		at.CFrame = CFrame.new(p.x * S, (p.z or 0) * S + 0.2, p.y * S)
		blossom:Emit(50); mist:Emit(16)
		petals.Rate = 90; petals.Enabled = true
		if G.avatar then G.avatar.ghost = 1 end
		if G.sfx and G.sfx.spell then pcall(G.sfx.spell) end
	end
	function R.active() return t ~= nil end
	-- Call every frame with real seconds. Returns how much wider than usual the view should be, in degrees.
	function R.update(dt)
		if not t then return 0 end
		t += dt
		local u = math.clamp(t / DUR, 0, 1)
		local p = G.player
		at.CFrame = CFrame.new(p.x * S, (p.z or 0) * S + 0.2, p.y * S)
		local open = math.clamp((t - 0.25) / 0.9, 0, 1) -- the dark lifting
		shade.BackgroundTransparency = open * open * (3 - 2 * open)
		mark.TextTransparency = math.clamp(t / 0.7, 0, 1)
		if G.avatar then G.avatar.ghost = 1 - math.clamp((t - 0.3) / 1.1, 0, 1) end -- she forms out of the petals
		light.Brightness = 5 * math.sin(math.pi * math.min(1, u * 1.15)) ^ 0.7
		if t > 1.3 then petals.Enabled = false end
		if u >= 1 then
			t = nil; shade.Visible = false; light.Brightness = 0; petals.Enabled = false
			if G.avatar then G.avatar.ghost = 0 end
			return 0
		end
		local e = 1 - u
		return 22 * e * e * e
	end
	return R
end
