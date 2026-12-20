--!nolint
-- People: the city's people, near to, as blocky Roblox characters. One plain R15 body is made when the client loads
-- (Players:CreateHumanoidModelFromDescription, or failing that a bare copy of the player's own character); each person
-- is a copy of it, coloured as their clothes, stood where the simulation has them and playing the standard idle, walk
-- and run. They have no Humanoid — an AnimationController plays the animations — so a crowd of them is cheap.
-- Figures still works everybody out (speech, torch, gun); while a person is drawn here its own block body is hidden.
-- Until the body is ready, or if it cannot be made, Figures draws everyone from blocks as before.
local Draw = require(script.Parent.Draw)
local S = Draw.S

return function(G)
	local Players = game:GetService("Players")
	local P = { failed = nil }
	local template, anims, baseTall = nil, {}, 5
	local folder = Instance.new("Folder"); folder.Name = "People"; folder.Parent = workspace
	local live, free, stamp = {}, {}, 0
	local SKIN = { Color3.fromRGB(241, 208, 180), Color3.fromRGB(226, 185, 150), Color3.fromRGB(198, 150, 112), Color3.fromRGB(150, 104, 74), Color3.fromRGB(250, 222, 200) }
	local TORSO = { UpperTorso = true, LowerTorso = true, Torso = true, LeftUpperArm = true, LeftLowerArm = true, RightUpperArm = true, RightLowerArm = true, ["Left Arm"] = true, ["Right Arm"] = true }
	local LEGS = { LeftUpperLeg = true, LeftLowerLeg = true, RightUpperLeg = true, RightLowerLeg = true, ["Left Leg"] = true, ["Right Leg"] = true }
	local FEET = { LeftFoot = true, RightFoot = true }
	local JOINTS = { Waist = true, Neck = true, RightShoulder = true, RightElbow = true, LeftShoulder = true, LeftElbow = true, RightHip = true, RightKnee = true, LeftHip = true, LeftKnee = true }

	local function animsOf(model)
		local a = model and model:FindFirstChild("Animate")
		if not a then return false end
		local found = false
		for _, name in { "idle", "walk", "run" } do
			local f = a:FindFirstChild(name)
			local an = f and f:FindFirstChildOfClass("Animation")
			if an then anims[name] = an.AnimationId; found = true end
		end
		return found
	end
	local function prepare(m)
		animsOf(m)
		for _, d in m:GetDescendants() do
			if d:IsA("LuaSourceContainer") or d:IsA("Accessory") or d:IsA("Clothing") or d:IsA("ShirtGraphic") or d:IsA("CharacterMesh") or d:IsA("BodyColors") or d:IsA("ForceField") then d:Destroy()
			elseif d:IsA("BasePart") then d.Anchored = d.Name == "HumanoidRootPart"; d.CanCollide = false; d.CanQuery = false; d.CanTouch = false; d.Massless = true; d.LocalTransparencyModifier = 0
				if d.Name ~= "HumanoidRootPart" then d.Transparency = 0 end
			end
		end
		local h = m:FindFirstChildOfClass("Humanoid"); if h then h:Destroy() end
		local ac = Instance.new("AnimationController"); ac.Parent = m
		local an = Instance.new("Animator"); an.Parent = ac
		m.PrimaryPart = m:FindFirstChild("HumanoidRootPart")
		local tall = m:GetExtentsSize().Y
		if tall > 1 then m:ScaleTo(math.clamp(m:GetScale() * 29.3 * (G.HS or 1) * S / tall, 0.5, 4)) end -- (a copy of the player is scaled already)
		baseTall = m:GetExtentsSize().Y
		-- hair, or a cap: a block over the head, coloured per person
		local head = m:FindFirstChild("Head")
		if head then
			local hair = Instance.new("Part"); hair.Name = "Hair"; hair.Size = Vector3.new(head.Size.X * 1.06, head.Size.Y * 0.42, head.Size.Z * 1.06)
			hair.CanCollide = false; hair.CanQuery = false; hair.CanTouch = false; hair.Massless = true; hair.Material = Enum.Material.SmoothPlastic
			hair.CFrame = head.CFrame * CFrame.new(0, head.Size.Y * 0.36, head.Size.Z * 0.04)
			local w = Instance.new("WeldConstraint"); w.Part0 = head; w.Part1 = hair; w.Parent = hair
			hair.Parent = m
		end
		m.Archivable = true
		return m
	end
	function P.start()
		task.spawn(function()
			local ok, err = pcall(function()
				local m
				local got, res = pcall(function() return Players:CreateHumanoidModelFromDescription(Instance.new("HumanoidDescription"), Enum.HumanoidRigType.R15) end)
				if got and res then m = res end
				local mine
				for _ = 1, 150 do -- the player's own character: for its animations, and as the body if none could be made
					local c = Players.LocalPlayer.Character
					if c and c:FindFirstChild("Animate") and c:FindFirstChild("HumanoidRootPart") then mine = c; break end
					task.wait(0.2)
				end
				if not m then
					if not mine then error("no character to copy") end
					mine.Archivable = true; m = mine:Clone()
				end
				if mine then animsOf(mine) end
				template = prepare(m)
				if not anims.idle and mine then animsOf(mine) end
			end)
			if not ok then P.failed = tostring(err); if warn then warn("[Tsubaki] blocky people not made, drawing them from blocks: " .. P.failed) end end
		end)
	end
	function P.ready() return template ~= nil end

	local function dress(a, e, fit)
		local skin = SKIN[math.floor(((e.seed or 0) * 13.7) % 1 * #SKIN) + 1]
		for _, d in a.model:GetChildren() do
			if d:IsA("BasePart") then
				local n = d.Name
				if n == "Hair" then d.Color = fit.hair
				elseif TORSO[n] then d.Color = fit.suit
				elseif LEGS[n] then d.Color = fit.legs
				elseif FEET[n] then d.Color = fit.shoe
				else d.Color = skin end
				if d:IsA("MeshPart") then d.TextureID = "" end
			end
		end
	end
	local function make(e, fit)
		local a = table.remove(free)
		if not a then
			local m = template:Clone()
			m.Parent = folder -- (animations can only be loaded on something that is in the world)
			local root = m:FindFirstChild("HumanoidRootPart")
			local _, size = m:GetBoundingBox()
			local animator = m:FindFirstChildOfClass("AnimationController"):FindFirstChildOfClass("Animator")
			a = { model = m, root = root, hand = m:FindFirstChild("RightHand") or m:FindFirstChild("Right Arm"), tracks = {}, up = 0 }
			a.up = root.Position.Y - (m:GetBoundingBox().Position.Y - size.Y / 2)
			local arm = m:FindFirstChild("RightUpperArm")
			a.shoulder = arm and arm:FindFirstChild("RightShoulder")
			if a.shoulder and not a.shoulder:IsA("Motor6D") then a.shoulder = nil end -- (newer bodies are jointed with something whose C0 cannot be set)
			a.c0 = a.shoulder and a.shoulder.C0
			a.joints, a.pose, a.wrote, a.w = {}, {}, {}, {}
			for _, d in m:GetDescendants() do
				if JOINTS[d.Name] and (d:IsA("Motor6D") or d:IsA("AnimationConstraint")) then a.joints[d.Name] = d end
			end
			a.rigged = next(a.joints) ~= nil
			do -- holding a gun out: Roblox's own tool-holding pose, over the walk
				local an = Instance.new("Animation"); an.AnimationId = "rbxassetid://507768375"
				local ok, t = pcall(function() return animator:LoadAnimation(an) end)
				if ok and t then t.Priority = Enum.AnimationPriority.Action; t.Looped = true; a.tool = t end
			end
			for name, id in anims do
				local an = Instance.new("Animation"); an.AnimationId = id
				local ok, t = pcall(function() return animator:LoadAnimation(an) end)
				if ok then a.tracks[name] = t end
			end
		end
		table.clear(a.pose); table.clear(a.w); a.deadT = nil
		a.fit = nil; a.x = nil; a.playing = nil; a.raise = nil; if a.tool and a.out then a.tool:Stop(0) end; a.out = nil
		return a
	end
	-- What a person is doing, laid over Roblox's idle, walk and run (see Avatar, which does the same for the player):
	-- a gun brought up in both hands and kicking as it fires, hands thrown up as they run for it, doubled over when a
	-- spell has thrown them, and limp once they are down.
	local ANG = CFrame.Angles
	local function arm(el, yaw) return ANG(0, yaw or 0, 0) * ANG(el, 0, 0) end
	local function posed(a, e, dead, dt, raise)
		local pose, w = a.pose, a.w
		table.clear(pose)
		local function toward(name, target, rate) local v = w[name] or 0; v += (target - v) * math.min(1, dt * rate); w[name] = v; return v end
		local aimW = toward("aim", (not dead and raise > 1) and 1 or 0, 9)
		local readyW = toward("ready", (not dead and raise > 0.1 and raise <= 1) and 1 or 0, 7)
		local fleeW = toward("flee", (not dead and e.state == "flee") and 1 or 0, 6)
		local stunW = toward("stun", (not dead and (e.stunT or 0) > 0) and 1 or 0, 10)
		local deadW = dead and math.min(1, (a.deadT or 1) * 2.5) or 0
		local shot = G.time - (e.shotAt or -9)
		local kick = (shot >= 0 and shot < 0.3) and 0.5 * math.exp(-shot * 16) or 0
		local seed = (e.seed or 0) * 7.3 % 1
		if readyW > 0.01 then
			pose.RightShoulder = { arm(0.95, 0.25), readyW }; pose.RightElbow = { ANG(0.55, 0, 0), readyW }
			pose.LeftShoulder = { arm(1.0, -0.75), readyW }; pose.LeftElbow = { ANG(0.7, 0, 0), readyW }
		end
		if aimW > 0.01 then
			local up, k = math.pi / 2 + kick * 0.6, math.max(aimW, readyW)
			pose.RightShoulder = { arm(up, 0.12), k }; pose.RightElbow = { ANG(0.06 + kick * 0.4, 0, 0), aimW }
			pose.LeftShoulder = { arm(up - 0.08, -0.62), k }; pose.LeftElbow = { ANG(0.5, 0, 0), aimW }
			pose.Waist = { ANG(-0.12 * aimW + kick * 0.25, 0.18 * aimW, 0), 1, true } -- leaning into it, a shoulder forward
		end
		if fleeW > 0.01 then
			local fl = math.sin(G.time * 11 + seed * 6) * 0.35
			pose.RightShoulder = { arm(2.7 + fl, 0.25), fleeW }; pose.LeftShoulder = { arm(2.7 - fl, -0.25), fleeW }
			pose.RightElbow = { ANG(0.5, 0, 0), fleeW }; pose.LeftElbow = { ANG(0.5, 0, 0), fleeW }
			pose.Waist = { ANG(-0.25 * fleeW, 0, 0), 1, true }
		end
		if stunW > 0.01 then
			pose.Waist = { ANG(-0.75 * stunW, 0, 0), 1, true }; pose.Neck = { ANG(-0.4 * stunW, 0, 0), 1, true }
			pose.RightShoulder = { arm(0.3, 0.2), stunW }; pose.LeftShoulder = { arm(0.3, -0.2), stunW }
			pose.RightHip = { ANG(0.5 * stunW, 0, 0), 1, true }; pose.LeftHip = { ANG(0.5 * stunW, 0, 0), 1, true }
			pose.RightKnee = { ANG(-0.8 * stunW, 0, 0), 1, true }; pose.LeftKnee = { ANG(-0.8 * stunW, 0, 0), 1, true }
		end
		if deadW > 0.01 then -- no two lie quite alike
			pose.RightShoulder = { ANG(0.4 * seed, 0, 0.7 + seed * 0.9), deadW }; pose.LeftShoulder = { ANG(0, 0, -1.5 + seed * 0.8), deadW }
			pose.RightElbow = { ANG(0.9 * seed, 0, 0), deadW }; pose.LeftElbow = { ANG(0.8 - 0.8 * seed, 0, 0), deadW }
			pose.RightHip = { ANG(0.5 * seed, 0, 0.2), deadW }; pose.LeftHip = { ANG(0.1, 0, -0.15 - 0.3 * seed), deadW }
			pose.RightKnee = { ANG(-1.0 * seed, 0, 0), deadW }; pose.LeftKnee = { ANG(-0.7 + 0.7 * seed, 0, 0), deadW }
			pose.Neck = { ANG(0, (seed - 0.5) * 1.6, 0), deadW }
		end
	end
	pcall(function()
		game:GetService("RunService").PreSimulation:Connect(function()
			for _, a in live do
				if a.rigged then
					for name, j in a.joints do
						local want = a.pose[name]
						if want then
							local base = j.Transform
							local was = a.wrote[name]
							if was and base == was[2] then base = was[1] end
							local out = want[3] and base * want[1] or base:Lerp(want[1], want[2])
							j.Transform = out; a.wrote[name] = { base, out }
						else a.wrote[name] = nil end
					end
				end
			end
		end)
	end)
	local function play(a, name, speed)
		local t = a.tracks[name] or a.tracks.idle
		if a.playing ~= t then
			if a.playing then a.playing:Stop(0.15) end
			a.playing = t
			if t then t:Play(0.15) end
		end
		if t then t:AdjustSpeed(speed) end
	end

	function P.begin() stamp += 1 end
	-- Draw one person. raise: how far the gun arm is lifted (radians). Returns where their right hand holds a gun.
	function P.draw(e, fit, dead, dt, raise)
		local a = live[e]
		if not a then a = make(e, fit); live[e] = a; a.model.Parent = folder end
		a.stamp = stamp
		if a.fit ~= fit then a.fit = fit; dress(a, e, fit) end
		local ang = e.ang or 0
		if dead then -- they go over, quickening, and settle with a small bounce
			a.deadT = (a.deadT or (a.x and 0 or 1)) + dt -- (somebody first seen dead is lying there already)
			local k = math.min(1, a.deadT / 0.45); k = k * k
			local lift = a.deadT < 0.75 and math.max(0, math.sin((a.deadT - 0.45) / 0.3 * math.pi)) * 0.25 or 0
			local low = a.root.Size.Z / 2 + 0.25
			a.model:PivotTo(Draw.at(e.x, 0, e.y, ang) * CFrame.new(0, a.up + (low - a.up) * k + lift, 0) * CFrame.Angles(-math.pi / 2 * k, 0, 0))
			play(a, "idle", 0)
		else
			a.deadT = nil
			a.model:PivotTo(Draw.at(e.x, 0, e.y, ang) * CFrame.new(0, a.up, 0))
			local v = 0
			if a.x and dt > 0 then v = math.sqrt((e.x - a.x) ^ 2 + (e.y - a.y) ^ 2) * S / dt end
			a.v = a.v and (a.v + (v - a.v) * 0.25) or v
			if dt > 0 then
				if a.v > 14 then play(a, "run", math.clamp(a.v / 20, 0.6, 1.8))
				elseif a.v > 0.8 then play(a, a.tracks.walk and "walk" or "run", math.clamp(a.v / 9, 0.5, 1.6))
				else play(a, "idle", 1) end
			end
		end
		a.x, a.y = e.x, e.y
		raise = dead and 0 or (raise or 0)
		if a.rigged then posed(a, e, dead, dt, raise)
		elseif a.tool and not a.shoulder then local out = raise > 0.5; if out ~= a.out then a.out = out; if out then a.tool:Play(0.15) else a.tool:Stop(0.2) end end end
		if not a.rigged and a.shoulder and a.raise ~= raise then a.raise = raise; local sh, c0 = a.shoulder, a.c0; if not pcall(function() sh.C0 = c0 * CFrame.Angles(raise, 0, 0) end) then a.shoulder = nil end end
		local dir = Vector3.new(math.cos(ang), 0, math.sin(ang))
		local at = a.hand and a.hand.Position or (a.root.Position + dir)
		return CFrame.lookAt(at, at + dir)
	end
	function P.finish()
		for e, a in live do
			if a.stamp ~= stamp then
				live[e] = nil; a.model.Parent = nil
				if a.playing then a.playing:Stop(0); a.playing = nil end
				free[#free + 1] = a
			end
		end
	end
	function P.clear() stamp += 1; P.finish() end
	return P
end
