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
	local face, faceT = nil, 0 -- the way the body is turned: the way she walks, or the way she aims while she fights
	local joints, pose, blend, wrote, size = {}, {}, {}, {}, 1 -- the body's joints by name, and what is asked of each this frame
	local JOINTS = { "Root", "Waist", "Neck", "RightShoulder", "RightElbow", "RightWrist", "LeftShoulder", "LeftElbow", "RightHip", "RightKnee", "LeftHip", "LeftKnee" }
	local Camera = nil
	local fallT = 0
	local ik, ikAt = nil, nil -- her left hand is brought to the grip, below the right, by Roblox's own solver
	-- A cut, as the body makes it. Each is two poses, wound up and cut through, and thirteen numbers to a pose: right arm
	-- (lift, swing, twist, elbow, wrist), left arm (lift, swing, elbow), waist (turn, bow), the whole body's turn, how far
	-- she sinks, and how far the right foot is put forward. She goes from wherever the last cut left her to the wind-up,
	-- whips through to the end, rides on a little, and comes back to guard: so three cuts run into one another.
	local GUARD = { 0.9, 0.35, 0, 0.75, 0, 0.95, -0.7, 0.9, 0, 0, 0, 0, 0 }
	local CUTS = {
		{ { 2.35, -1.1, -0.9, 0.95, 0.55, 2.05, -1.45, 1.1, -0.45, 0.12, -0.5, 0.02, 0.3 }, { 1.05, 1.0, 0.9, 0.12, -0.25, 1.0, 0.4, 0.45, 0.5, -0.32, 0.55, 0.13, 1 } }, -- down across from the right shoulder
		{ { 1.45, 1.25, 1.1, 1.0, 0.5, 1.3, 0.6, 0.9, 0.5, 0, 0.55, 0.06, 0.6 }, { 1.45, -1.25, -1.1, 0.1, -0.6, 1.3, -1.45, 0.5, -0.55, -0.15, -0.6, 0.1, 1 } }, -- back across, level
		{ { 3.05, 0.1, 0, 1.1, 0.9, 2.95, -0.5, 1.2, 0, 0.3, 0, 0, 0.2 }, { 1.3, 0.1, 0, 0.08, -0.1, 1.2, -0.5, 0.5, 0, -0.36, 0, 0.2, 1.3 } }, -- and straight down from overhead
	}
	local cutP, cutFrom, cutN = table.clone(GUARD), table.clone(GUARD), nil
	local function mix(a, b, k) local o = table.create(13); for i = 1, 13 do o[i] = a[i] + (b[i] - a[i]) * k end return o end
	A.folder = Instance.new("Folder"); A.folder.Name = "AvatarKit"; A.folder.Parent = workspace
	-- Where a weapon is held: at her right hand, pointing the way she faces (tilt: how far the point is lifted).
	function A.grip(tilt, blade)
		local p = G.player
		local a = face or p.ang
		local dir = Vector3.new(math.cos(a), tilt or 0, math.sin(a))
		-- a blade goes where the hand turns it (Roblox holds a tool standing up out of the fist), leaning a little the way she faces
		if blade and hand and hand.Parent and hand.Name == "RightHand" then
			local v = hand.CFrame.LookVector * 0.75 - hand.CFrame.UpVector * 0.65 + Vector3.new(math.cos(a), 0, math.sin(a)) * 0.15
			if v.Magnitude > 0.05 then dir = v.Unit end
		end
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
			-- holding something out, and cutting with it: Roblox's own, played over the walk
			local r6a = h.RigType == Enum.HumanoidRigType.R6
			for name, id in { tool = r6a and "rbxassetid://182393478" or "rbxassetid://507768375", slash = r6a and "rbxassetid://129967390" or "rbxassetid://522635514", lunge = r6a and "rbxassetid://129967478" or "rbxassetid://522638767" } do
				local f = script0:FindFirstChild(name == "tool" and "toolnone" or name == "slash" and "toolslash" or "toollunge")
				local a = f and f:FindFirstChildOfClass("Animation")
				if not a then a = Instance.new("Animation"); a.AnimationId = id end
				local ok, t = pcall(function() return animator:LoadAnimation(a) end)
				if ok and t then t.Priority = name == "tool" and Enum.AnimationPriority.Action or Enum.AnimationPriority.Action2; t.Looped = name == "tool"; tracks[name] = t end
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
		ik = nil
		pcall(function()
			local lh, lu = c:FindFirstChild("LeftHand"), c:FindFirstChild("LeftUpperArm")
			if not (lh and lu and hand and hand.Name == "RightHand") then return end
			if not ikAt then
				ikAt = Instance.new("Part"); ikAt.Name = "Grip"; ikAt.Anchored = true; ikAt.CanCollide = false; ikAt.CanQuery = false; ikAt.CanTouch = false
				ikAt.Transparency = 1; ikAt.Size = Vector3.new(0.2, 0.2, 0.2); ikAt.Parent = A.folder
			end
			local k = Instance.new("IKControl")
			k.Type = Enum.IKControlType.Position; k.EndEffector = lh; k.ChainRoot = lu; k.Target = ikAt; k.SmoothTime = 0; k.Weight = 0; k.Enabled = false
			k.Parent = h; ik = k
		end)
		table.clear(joints); table.clear(wrote); table.clear(blend)
		pcall(function() size = c:GetScale() end)
		for _, d in c:GetDescendants() do
			if table.find(JOINTS, d.Name) and (d:IsA("Motor6D") or d:IsA("AnimationConstraint")) then joints[d.Name] = d end
		end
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
		-- She walks the way she is going, not backwards or crabwise; aiming, cutting or shooting turns her to the sights.
		if G.aiming or p.cd > 0 or p.swingT > 0 or G.time - (p.shotAt or -9) < 0.8 then faceT = 0.8 else faceT = math.max(0, faceT - dt) end
		if not face then face = p.ang end
		if p.climb then face = math.atan2(p.climb.dy, p.climb.dx)
		elseif faceT > 0 then face = G.turnTo(face, p.ang, 22 * dt)
		elseif p.moving and p.moveAng then face = G.turnTo(face, p.moveAng, 12 * dt) end
		if A.faceLock then face = A.faceLock end -- (the test tour turns her to be looked at)
		A.face = face
		local cf = Draw.at(p.x, p.z, p.y, face) * CFrame.new(0, offset, 0)
		fallT = p.dead and math.min(1, fallT + dt / 0.55) or 0
		if p.dead then -- she goes over backwards, and lies there
			local k = fallT * fallT
			cf = Draw.at(p.x, p.z, p.y, face) * CFrame.new(0, offset * (1 - k) + 0.6 * k, 0) * CFrame.Angles(math.pi / 2 * k, 0, 0)
		end
		char:PivotTo(cf)
		-- ---- the poses laid over Roblox's own animations (see `apply`, which writes them to the joints) ----
		do
			local sw = G.time - (p.swingAt or -9)
			local wid = (p.armed and not (p.drag or p.climb or p.swim or p.dead)) and p.cur or nil
			local w = wid and G.WEAPONS[wid]
			-- the cut's clock: wound up by half the time the blade takes to land, through by half as long again after
			local sid = G.WEAPONS[p.swingId or "katana"] or G.WEAPONS.katana
			local t1 = sid.hitAt * 0.5
			local t2 = sid.hitAt * 1.5
			local tH = math.max(t2 + 0.12, (p.swingCd or 0.34) * 0.85)
			A.swinging = sw >= 0 and sw < tH + 0.24 and not p.dead
			local comboN = (p.combo or 0) % 3
			if A.testCut then comboN, sw = A.testCut[1], A.testCut[2]; A.swinging = true end -- (the test tour holds a cut still to be looked at)
			A.striking = A.swinging and sw > t1 * 0.7 and sw < t2 + 0.05 -- (the blade is moving fast: it leaves its streak)
			A.bladeTilt = 0.55
			local shot = G.time - (p.shotAt or -9)
			A.recoil = (shot >= 0 and shot < 0.3) and 0.55 * math.exp(-shot * 16) or 0
			local rigged = next(joints) ~= nil
			-- without joints to pose (an R6 body), Roblox's tool animations stand in
			if not rigged then
				local out = w ~= nil or A.swinging
				if tracks.tool and out ~= A.out then A.out = out; if out then tracks.tool:Play(0.12) else tracks.tool:Stop(0.2) end end
				if tracks.slash and A.swinging and A.cutAt ~= p.swingAt then A.cutAt = p.swingAt; tracks.slash:Stop(0); tracks.slash:Play(0.03, 1, 1.6) end
			end
			table.clear(pose)
			if rigged and show then
				local ANG = CFrame.Angles
				local function ease(k) k = math.clamp(k, 0, 1); return k * k * (3 - 2 * k) end
				local function toward(name, target, rate) local v = blend[name] or 0; v += (target - v) * math.min(1, dt * rate); blend[name] = v; return v end
				local pitch = Camera and Camera.pitch or 0
				local gun = w ~= nil and not w.melee
				local hot = G.aiming or p.cd > 0 or (shot >= 0 and shot < 0.8)
				local aimW = toward("aim", (gun and hot) and 1 or 0, 16)
				local readyW = toward("ready", (gun and not hot) and 1 or 0, 10)
				local bladeW = toward("blade", (w ~= nil and w.melee) and 1 or 0, 10)
				if A.swinging then bladeW = 1; blend.blade = 1 end
				local sneakW = toward("sneak", (p.sneak and not p.air and not p.climb and not p.swim and not p.dead) and 1 or 0, 9)
				local dragW = toward("drag", (p.drag and not p.dead) and 1 or 0, 8)
				local leapW = toward("leap", p.leap and 1 or 0, 14)
				local deadW = toward("dead", p.dead and 1 or 0, 5)
				local hurtK = math.clamp((p.hurtT or 0) / 0.5, 0, 1)
				local cast = G.time - ((G.magic and G.magic.castAt) or -9)
				local castW = (cast >= 0 and cast < 0.55) and math.sin(cast / 0.55 * math.pi) or 0
				local function arm(el, yaw, roll) return ANG(0, yaw or 0, 0) * ANG(el, 0, roll or 0) end -- el: 0 hangs, pi/2 points ahead
				-- crouched: knees bent under her, back bowed, head up to see
				if sneakW > 0.01 then
					pose.Root = { CFrame.new(0, -0.42 * size * sneakW, 0), 1, true }
					pose.Waist = { ANG(-0.42 * sneakW, 0, 0), 1, true }
					pose.RightHip = { ANG(0.85 * sneakW, 0, 0), 1, true }; pose.LeftHip = { ANG(0.85 * sneakW, 0, 0), 1, true }
					pose.RightKnee = { ANG(-1.25 * sneakW, 0, 0), 1, true }; pose.LeftKnee = { ANG(-1.25 * sneakW, 0, 0), 1, true }
					pose.Neck = { ANG(0.34 * sneakW, 0, 0), 1, true }
				end
				-- her head follows where you look
				do
					local turn = math.clamp(G.angDiff(p.ang, face), -1.1, 1.1) * (1 - deadW)
					local n = pose.Neck and pose.Neck[1] or CFrame.new()
					pose.Neck = { n * ANG(pitch * 0.5 * (1 - deadW), -turn * 0.7, 0), 1, true }
					if not pose.Waist then pose.Waist = { ANG(0, -turn * 0.3, 0), 1, true } else pose.Waist[1] = pose.Waist[1] * ANG(0, -turn * 0.3, 0) end
				end
				-- a gun carried low and ready in both hands; brought up to the eye to aim or fire, following the sights up and down
				if readyW > 0.01 then
					pose.RightShoulder = { arm(0.95, 0.25), readyW }; pose.RightElbow = { ANG(0.55, 0, 0), readyW }
					pose.LeftShoulder = { arm(1.0, -0.75), readyW }; pose.LeftElbow = { ANG(0.7, 0, 0), readyW }
				end
				if aimW > 0.01 then
					local up = math.pi / 2 + pitch + A.recoil * 0.5
					pose.RightShoulder = { arm(up, 0.12), math.max(aimW, readyW) }; pose.RightElbow = { ANG(0.06, 0, 0), aimW }
					pose.LeftShoulder = { arm(up - 0.08, -0.62), math.max(aimW, readyW) }; pose.LeftElbow = { ANG(0.5, 0, 0), aimW }
					pose.Waist[1] = pose.Waist[1] * ANG(pitch * 0.25, 0, 0)
				end
				-- a blade: held before her in both hands, and the cuts made with it (see CUTS)
				if bladeW > 0.01 then
					if A.swinging then
						local C = CUTS[comboN + 1]
						local key = A.testCut and -comboN - 1 or p.swingN
						if cutN ~= key then cutN = key; cutFrom = cutP end
						if sw < t1 then local x = 1 - sw / t1; cutP = mix(cutFrom, C[1], 1 - x * x) -- drawn back, quick then slowing
						elseif sw < t2 then cutP = mix(C[1], C[2], ((sw - t1) / (t2 - t1)) ^ 1.3) -- through, gathering speed
						else
							local ride = mix(C[2], C[1], -0.07 * (1 - math.exp(-(sw - t2) * 10))) -- it carries on a little past the end
							cutP = sw < tH and ride or mix(ride, GUARD, ease((sw - tH) / 0.24))
						end
					else cutP = mix(cutP, GUARD, math.min(1, dt * 12)) end
					local c = cutP
					pose.RightShoulder = { ANG(0, c[2], 0) * ANG(c[1], 0, 0) * ANG(0, c[3], 0), bladeW }; pose.RightElbow = { ANG(c[4], 0, 0), bladeW }
					pose.RightWrist = { ANG(c[5], 0, 0), bladeW }
					if not ik then pose.LeftShoulder = { arm(c[6], c[7]), bladeW }; pose.LeftElbow = { ANG(c[8], 0, 0), bladeW } end
					pose.Waist[1] = pose.Waist[1] * ANG(c[10] * bladeW, c[9] * bladeW, 0)
					pose.Neck[1] = pose.Neck[1] * ANG(-c[10] * 0.6 * bladeW, -(c[9] + c[11]) * 0.8 * bladeW, 0) -- her eyes stay on them
					local sink = c[12] * (1 - sneakW) * bladeW
					local r0 = pose.Root and pose.Root[1] or CFrame.new()
					pose.Root = { r0 * CFrame.new(0, -sink * size, 0) * ANG(0, c[11] * bladeW, 0), 1, true }
					local function add(name, x) local q = pose[name]; if q then q[1] = q[1] * ANG(x, 0, 0) else pose[name] = { ANG(x, 0, 0), 1, true } end end
					local st = c[13] * 0.38 * bladeW
					add("RightHip", sink * 2 + st); add("LeftHip", sink * 2 - st)
					add("RightKnee", -sink * 3 - st * 0.4); add("LeftKnee", -sink * 3 - st * 0.9)
				end
				if ik then
					local on = bladeW > 0.01 and castW < 0.01 and dragW < 0.01 and leapW < 0.01 and deadW < 0.01
					ik.Enabled = on; ik.Weight = bladeW
					if on then local g = A.grip(0, true); ikAt.CFrame = CFrame.new(g.Position - g.LookVector * 0.5 * size) end
				end
				-- a tattoo spell: the left hand thrown out
				if castW > 0.01 then pose.LeftShoulder = { arm(math.pi / 2 + pitch + 0.1, 0.15), castW }; pose.LeftElbow = { ANG(0.05, 0, 0), castW } end
				-- hauling a body: bent to it, both arms down and back
				if dragW > 0.01 then
					pose.Waist[1] = pose.Waist[1] * ANG(-0.5 * dragW, 0, 0)
					pose.RightShoulder = { arm(0.5, 0.2), dragW }; pose.LeftShoulder = { arm(0.5, -0.2), dragW }
				end
				-- dropping on somebody from above: arms high
				if leapW > 0.01 then pose.RightShoulder = { arm(2.9, 0), leapW }; pose.LeftShoulder = { arm(2.9, 0), leapW } end
				-- struck: she jolts back
				if hurtK > 0.01 and not p.dead then
					pose.Waist[1] = pose.Waist[1] * ANG(0.3 * hurtK, 0.2 * hurtK, 0)
					pose.Neck[1] = pose.Neck[1] * ANG(0.3 * hurtK, 0, 0)
				end
				-- fallen: limp, arms thrown wide
				if deadW > 0.01 then
					pose.RightShoulder = { ANG(0, 0, 1.3), deadW }; pose.LeftShoulder = { ANG(0, 0, -1.3), deadW }
					pose.RightHip = { ANG(0, 0, 0.25), deadW }; pose.LeftHip = { ANG(0, 0, -0.25), deadW }
				end
			end
		end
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
	-- Roblox's Animator sets every joint's Transform each frame just before PreSimulation: written here, straight after, a
	-- pose is laid over (or blended in place of) whatever its animations asked for, and the engine applies the lot.
	local function apply()
		if not char or not A.active then return end
		for name, j in joints do
			local want = pose[name]
			if want and j.Parent then
				local base = j.Transform
				if wrote[name] and base == wrote[name][2] then base = wrote[name][1] end -- (the Animator did not run: do not pile a pose on a pose)
				local out = want[3] and base * want[1] or base:Lerp(want[1], want[2])
				j.Transform = out; wrote[name] = { base, out }
			else wrote[name] = nil end
		end
	end
	pcall(function() game:GetService("RunService").PreSimulation:Connect(apply) end)
	function A.setCamera(c) Camera = c end
	G.avatar = A
	return A
end
