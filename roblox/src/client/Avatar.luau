--!nolint
-- Avatar: Tsubaki is played by the player's own Roblox avatar. The server loads the character and anchors it; here it is
-- stood where the simulation has her every frame, turned the way she faces, and its own walk, run, jump and climb
-- animations are played to match what she is doing. Nothing about it collides: the simulation does that. In first
-- person, or in a car, it is hidden (Figures draws her hands then). If no character ever loads, Figures draws her as before.
local Draw = require(script.Parent.Draw)
local S = Draw.S

return function(G)
	local Players = game:GetService("Players")
	local me = Players.LocalPlayer
	local A = { active = false }
	local char, hum, root, tracks, parts, offset = nil, nil, nil, {}, {}, 3
	local shown, playing, lx, ly, lz = true, nil, nil, nil, nil
	local hand, handDrop = nil, 0
	A.folder = Instance.new("Folder"); A.folder.Name = "AvatarKit"; A.folder.Parent = workspace
	-- Where a weapon is held: at her right hand, pointing the way she faces (tilt: how far the point is lifted).
	function A.grip(tilt)
		local p = G.player
		local dir = Vector3.new(math.cos(p.ang), tilt or 0, math.sin(p.ang))
		local at = (hand and hand.Parent) and (hand.CFrame * CFrame.new(0, -handDrop, 0)).Position or (root.Position + dir * 1.2)
		return CFrame.lookAt(at, at + dir)
	end

	local function adopt(c)
		local h, r = c:FindFirstChildOfClass("Humanoid"), c:FindFirstChild("HumanoidRootPart")
		if not h or not r then return end
		char, hum, root, tracks, parts, playing, shown = c, h, r, {}, {}, nil, true
		r.Anchored = true
		h.DisplayDistanceType = Enum.HumanoidDisplayDistanceType.None
		h.HealthDisplayType = Enum.HumanoidHealthDisplayType.AlwaysOff
		local animator = h:FindFirstChildOfClass("Animator")
		if not animator then animator = Instance.new("Animator"); animator.Parent = h end
		local script0 = c:FindFirstChild("Animate")
		if script0 then -- its own animation script would play to the Humanoid's state, which never changes: play them by hand instead
			for _, name in { "idle", "walk", "run", "jump", "fall", "climb" } do
				local f = script0:FindFirstChild(name)
				local a = f and f:FindFirstChildOfClass("Animation")
				if a then local ok, t = pcall(function() return animator:LoadAnimation(a) end); if ok and t then tracks[name] = t end end
			end
			script0.Enabled = false
			for _, t in animator:GetPlayingAnimationTracks() do t:Stop(0) end
		end
		-- as tall as the people of the city, who are drawn bigger than a Roblox character
		pcall(function()
			local tall = c:GetExtentsSize().Y
			if tall > 1 then c:ScaleTo(math.clamp(c:GetScale() * 29.3 * (G.HS or 1) * S / tall, 0.5, 4)) end
		end)
		hand = c:FindFirstChild("RightHand") or c:FindFirstChild("Right Arm")
		handDrop = (hand and hand.Name == "Right Arm") and hand.Size.Y / 2 or 0
		offset = (h.RigType == Enum.HumanoidRigType.R6) and 3 * (r.Size.Y / 2) or (h.HipHeight + r.Size.Y / 2)
		for _, d in c:GetDescendants() do
			if d:IsA("BasePart") then d.CanCollide = false; d.CanQuery = false; d.CanTouch = false; parts[#parts + 1] = d
			elseif d:IsA("Decal") then parts[#parts + 1] = d end
		end
		A.active = true
	end
	local function play(name, speed)
		local t = tracks[name] or tracks.idle
		if not t then return end
		if playing ~= t then
			if playing then playing:Stop(0.15) end
			playing = t; t:Play(0.15)
		end
		t:AdjustSpeed(speed or 1)
	end

	-- Call every frame. firstPerson: she is seen through her own eyes, so the avatar is hidden.
	function A.update(dt, firstPerson)
		if not char or not char.Parent then
			A.active = false; char = nil
			local ok, c = pcall(function() return me.Character end)
			if ok and c and c.Parent then pcall(adopt, c) end
			if not char then return end
		end
		local p = G.player
		local show = not firstPerson and not p.car
		if show ~= shown or not show then -- (kept hidden every frame: the engine's own scripts may show it again)
			shown = show
			for _, d in parts do
				if d:IsA("Decal") then d.Transparency = show and 0 or 1 else d.LocalTransparencyModifier = show and 0 or 1 end
			end
		end
		local veil = math.max((G.magic and G.magic.veil > 0) and 0.75 or 0, A.ghost or 0) -- half-seen while the veil is on her; unseen, then forming, as she comes back
		if show and veil ~= A.veil then A.veil = veil; for _, d in parts do if not d:IsA("Decal") then d.LocalTransparencyModifier = veil end end end
		local cf = Draw.at(p.x, p.z, p.y, p.ang) * CFrame.new(0, offset, 0)
		if p.dead then cf = Draw.at(p.x, p.z, p.y, p.ang) * CFrame.new(0, 0.6, 0) * CFrame.Angles(-math.pi / 2, 0, 0) end -- on her back
		char:PivotTo(cf)
		-- what she is doing, from how she has moved since the last frame
		local v, vz = 0, 0
		if lx and dt > 0 then v = math.sqrt((p.x - lx) ^ 2 + (p.y - ly) ^ 2) * S / dt; vz = (p.z - lz) * S / dt end
		lx, ly, lz = p.x, p.y, p.z
		if dt <= 0 or p.dead then play("idle", p.dead and 0 or 1)
		elseif p.climbing or (math.abs(vz) > 2 and v < 1.5 and vz > 0) then play("climb", 1)
		elseif vz > 6 then play("jump", 1)
		elseif vz < -8 then play("fall", 1)
		elseif v > 11 then play("run", math.clamp(v / 16, 0.6, 1.8))
		elseif v > 0.6 then play(tracks.walk and "walk" or "run", math.clamp(v / 8, 0.5, 1.6))
		else play("idle", 1) end
	end
	G.avatar = A
	return A
end
