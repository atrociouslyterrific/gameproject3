--!nolint
-- Threats: what the simulation's heavier opposition looks like. The police helicopter (G.heli) with its rotor, its lamps
-- and the searchlight it drags over the ground; and the red line each marksman looks along (n.laser), which is how you
-- find him.
local Draw = require(script.Parent.Draw)
local S = Draw.S

return function(G)
	local T = {}
	local M = Enum.Material
	local folder = Instance.new("Folder"); folder.Name = "Threats"; folder.Parent = workspace
	local HIDE = CFrame.new(0, -500, 0)
	local function part(size, col, mat, shape)
		return Draw.part(folder, size, HIDE, col, mat, shape)
	end

	-- ------------------------------------------------------------ the helicopter
	local pool = {}
	local function buildHeli(army)
		local H = { fixed = {}, spin = 0, army = army }
		local NAVY, WHITE, GLASS, DARK = army and Color3.fromRGB(52, 62, 40) or Color3.fromRGB(14, 22, 44), army and Color3.fromRGB(38, 46, 30) or Color3.fromRGB(226, 230, 238), Color3.fromRGB(30, 60, 80), Color3.fromRGB(10, 11, 14)
		local function add(size, off, col, mat, shape)
			local p = part(size, col, mat, shape)
			H.fixed[#H.fixed + 1] = { p, off }
			return p
		end
		-- (its own frame: -Z is the nose, +Y up)
		add(Vector3.new(5, 4.4, 9), CFrame.new(0, 0, 0), NAVY, M.Metal)
		add(Vector3.new(5.06, 0.9, 7), CFrame.new(0, -0.6, 0.5), WHITE, M.Metal)                          -- the white band
		add(Vector3.new(4.6, 4.6, 4.6), CFrame.new(0, -0.2, -4.6), GLASS, M.Glass, "ball").Transparency = 0.25 -- the nose glazing
		add(Vector3.new(5.1, 1.7, 2.6), CFrame.new(0, 0.9, -2.6), GLASS, M.Glass).Transparency = 0.2
		add(Vector3.new(4.2, 3.2, 3), CFrame.new(0, 0.3, 5.6) * CFrame.Angles(math.rad(-10), 0, 0), NAVY, M.Metal) -- the body narrowing aft
		add(Vector3.new(1.2, 1.3, 10), CFrame.new(0, 1.1, 11), NAVY, M.Metal)                              -- tail boom
		add(Vector3.new(0.35, 4, 2.2), CFrame.new(0, 2.6, 15.4) * CFrame.Angles(math.rad(-18), 0, 0), NAVY, M.Metal) -- fin
		add(Vector3.new(4, 0.25, 1.4), CFrame.new(0, 1.2, 14.6), NAVY, M.Metal)                            -- tailplane
		add(Vector3.new(1.6, 1.4, 3.4), CFrame.new(0, 2.8, 0.6), DARK, M.Metal)                            -- engine cowl
		add(Vector3.new(0.5, 1.4, 0.5), CFrame.new(0, 3.9, 0), DARK, M.Metal)                              -- mast
		for _, sd in { -1, 1 } do
			add(Vector3.new(0.35, 0.35, 8.5), CFrame.new(sd * 2.3, -3.3, 0), DARK, M.Metal)                -- skids
			add(Vector3.new(0.25, 1.5, 0.25), CFrame.new(sd * 2.1, -2.6, -2.2), DARK, M.Metal)
			add(Vector3.new(0.25, 1.5, 0.25), CFrame.new(sd * 2.1, -2.6, 2.4), DARK, M.Metal)
			add(Vector3.new(0.5, 0.5, 0.5), CFrame.new(sd * 2.6, 0.2, -1), sd < 0 and Color3.new(1, 0.1, 0.1) or Color3.new(0.1, 1, 0.3), M.Neon, "ball") -- red to port, green to starboard
		end
		add(Vector3.new(1.3, 1.3, 1.6), CFrame.new(0, -2.7, -3.4), DARK, M.Metal)                          -- the lamp pod under the nose
		H.lens = add(Vector3.new(1.1, 1.1, 0.3), CFrame.new(0, -3.1, -4.1) * CFrame.Angles(math.rad(-50), 0, 0), Color3.new(1, 1, 0.92), M.Neon)
		if army then -- a gunship: stub wings with a rocket pod under each, and a gun under the chin
			for _, sd in { -1, 1 } do
				add(Vector3.new(3.4, 0.3, 1.8), CFrame.new(sd * 4, -0.6, 1), NAVY, M.Metal)
				add(Vector3.new(1.1, 1.1, 3.4), CFrame.new(sd * 4.6, -1.4, 0.8), DARK, M.Metal)
				add(Vector3.new(0.9, 0.9, 0.2), CFrame.new(sd * 4.6, -1.4, -0.95), Color3.new(1, 0.4, 0.1), M.Neon)
			end
			add(Vector3.new(0.4, 0.4, 3), CFrame.new(0, -2.9, -5.6), DARK, M.Metal)
		else
			local sign = add(Vector3.new(0.1, 1.2, 4.6), CFrame.new(2.56, -0.6, 0.5), WHITE, M.SmoothPlastic)
			Draw.sign(sign, Enum.NormalId.Right, "警察 POLICE", Color3.fromRGB(14, 22, 44))
			local sign2 = add(Vector3.new(0.1, 1.2, 4.6), CFrame.new(-2.56, -0.6, 0.5), WHITE, M.SmoothPlastic)
			Draw.sign(sign2, Enum.NormalId.Left, "警察 POLICE", Color3.fromRGB(14, 22, 44))
		end
		H.fire = part(Vector3.new(4, 4, 4), Color3.new(1, 0.45, 0.1), M.Neon, "ball"); H.fire.Transparency = 0.2
		H.strobe = add(Vector3.new(0.6, 0.6, 0.6), CFrame.new(0, 4.7, 16), Color3.new(1, 1, 1), M.Neon, "ball")
		H.blades = { part(Vector3.new(0.9, 0.12, 24), DARK, M.Metal), part(Vector3.new(24, 0.12, 0.9), DARK, M.Metal) }
		H.blur = part(Vector3.new(0.1, 24, 24), Color3.fromRGB(60, 66, 80), M.SmoothPlastic, "cyl"); H.blur.Transparency = 0.82
		H.tail = { part(Vector3.new(0.1, 3.6, 0.45), DARK, M.Metal), part(Vector3.new(0.1, 0.45, 3.6), DARK, M.Metal) }
		-- the searchlight: a shaft down to the ground, a pool of light where it lands, and a real lamp just above that
		-- (a SpotLight reaches 60 studs at most, and she flies higher than that)
		H.a0 = Instance.new("Attachment"); H.a1 = Instance.new("Attachment")
		H.p0 = part(Vector3.new(0.2, 0.2, 0.2), Color3.new(1, 1, 1), M.SmoothPlastic); H.p0.Transparency = 1
		H.p1 = part(Vector3.new(0.2, 0.2, 0.2), Color3.new(1, 1, 1), M.SmoothPlastic); H.p1.Transparency = 1
		H.a0.Parent = H.p0; H.a1.Parent = H.p1
		local b = Instance.new("Beam"); b.Attachment0 = H.a0; b.Attachment1 = H.a1; b.FaceCamera = true; b.Segments = 1
		b.Width0 = 0.8; b.Width1 = 6; b.LightEmission = 1; b.LightInfluence = 0; b.Color = ColorSequence.new(Color3.new(0.86, 0.93, 1))
		b.Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0.75), NumberSequenceKeypoint.new(0.45, 0.96), NumberSequenceKeypoint.new(1, 1) })
		b.Parent = folder; H.beam = b
		H.pool = part(Vector3.new(0.1, 40, 40), Color3.new(0.9, 0.95, 1), M.Neon, "cyl"); H.pool.Transparency = 0.975
		H.ring = {}
		for i = 1, 28 do H.ring[i] = part(Vector3.new(0.22, 0.08, 2.6), Color3.new(1, 1, 1), M.Neon); H.ring[i].Transparency = 0.45 end
		H.lamp = part(Vector3.new(1, 1, 1), Color3.new(1, 1, 1), M.SmoothPlastic); H.lamp.Transparency = 1
		local sl = Instance.new("SpotLight"); sl.Face = Enum.NormalId.Bottom; sl.Range = 44; sl.Angle = 58; sl.Brightness = 0.3; sl.Color = Color3.new(0.88, 0.94, 1); sl.Shadows = false
		sl.Parent = H.lamp; H.spot = sl
		return H
	end
	local function hideHeli(H)
		for _, f in H.fixed do f[1].CFrame = HIDE end
		for _, p in H.blades do p.CFrame = HIDE end
		for _, p in H.tail do p.CFrame = HIDE end
		for _, p in H.ring do p.CFrame = HIDE end
		H.blur.CFrame = HIDE; H.pool.CFrame = HIDE; H.lamp.CFrame = HIDE; H.beam.Enabled = false; H.spot.Enabled = false; H.fire.CFrame = HIDE
		H.shown = false
	end
	local chop = 0
	local function drawOne(H, h, dt)
		H.shown = true
		local pos = Vector3.new(h.x * S, h.h * S + math.sin(G.time * 1.3 + (h.seed or 0) * 9) * 0.6, h.y * S)
		local fwd = Vector3.new(math.cos(h.ang), 0, math.sin(h.ang))
		-- nose down the faster she goes, leaning into her turns, and never hanging dead still
		local pitch = h.down and 0.5 or -math.rad(4 + 12 * math.min(1, (h.speed or 0) / 360))
		local roll = h.down and G.time * 3 or math.clamp(-(h.bank or 0), -0.6, 0.6) + math.sin(G.time * 0.9) * 0.04
		local base = CFrame.lookAt(pos, pos + fwd) * CFrame.Angles(pitch, 0, roll)
		for _, f in H.fixed do f[1].CFrame = base * f[2] end
		H.spin += dt * 26
		local hub = base * CFrame.new(0, 4.6, 0)
		H.blades[1].CFrame = hub * CFrame.Angles(0, H.spin, 0); H.blades[2].CFrame = hub * CFrame.Angles(0, H.spin, 0)
		H.blur.CFrame = hub * CFrame.Angles(0, 0, math.pi / 2)
		local th = base * CFrame.new(0.45, 2.6, 15.4)
		H.tail[1].CFrame = th * CFrame.Angles(H.spin * 1.7, 0, 0); H.tail[2].CFrame = th * CFrame.Angles(H.spin * 1.7, 0, 0)
		H.strobe.Transparency = (G.time % 1.1 < 0.12) and 0 or 1
		local hunting = not h.leaving and not h.down
		H.fire.CFrame = h.down and base * CFrame.new(0, 2, 3) or HIDE
		local near = hunting and H.rank ~= nil and H.rank <= 2
		H.beam.Enabled = near; H.spot.Enabled = near
		if hunting then
			local p = G.player
			local gz = h.sees and (p.z or 0) or 0
			local gp = Vector3.new(h.sx * S, (gz + 1) * S, h.sy * S)
			H.p0.CFrame = base * CFrame.new(0, -3.2, -4.1); H.p1.CFrame = CFrame.new(gp)
			-- from inside the shaft it is only a fog over everything: with the light on her, the ring on the ground says so instead
			local cam = workspace.CurrentCamera
			if near and cam and (cam.CFrame.Position - gp).Magnitude < 22 then H.beam.Enabled = false end
			local hot = h.sees and Color3.new(1, 0.62, 0.55) or Color3.new(0.9, 0.95, 1)
			H.beam.Color = ColorSequence.new(Color3.new(0.9, 0.95, 1))
			H.pool.CFrame = HIDE
			H.lamp.CFrame = CFrame.new(gp + Vector3.new(0, 30, 0))
			for i, r in H.ring do
				local a = i / 28 * math.pi * 2 + G.time * 0.4
				local q = gp + Vector3.new(math.cos(a) * 20, 0.1, math.sin(a) * 20)
				r.Color = hot; r.CFrame = CFrame.lookAt(q, q + Vector3.new(-math.sin(a), 0, math.cos(a)))
			end
		else
			H.pool.CFrame = HIDE; H.lamp.CFrame = HIDE
			for _, r in H.ring do r.CFrame = HIDE end
		end
	end
	local function drawHelis(dt)
		local n = { [false] = 0, [true] = 0 }
		local nearest = math.huge
		for _, h in G.helis do
			local army = h.army == true
			n[army] += 1
			local key = (army and "a" or "p") .. n[army]
			local H = pool[key]
			if not H then H = buildHeli(army); pool[key] = H end
			H.stamp = G.time
			local mine = G.hypot(h.sx - G.player.x, h.sy - G.player.y)
			H.rank = 1
			for _, o in G.helis do if o ~= h and G.hypot(o.sx - G.player.x, o.sy - G.player.y) < mine then H.rank += 1 end end
			drawOne(H, h, dt)
			nearest = math.min(nearest, G.hypot(h.x - G.player.x, h.y - G.player.y))
		end
		for _, H in pool do if H.shown and H.stamp ~= G.time then hideHeli(H) end end
		-- the beat of the rotors, louder the nearer the nearest is
		chop -= dt
		if chop <= 0 and dt > 0 and nearest < 1500 then
			chop = 0.095
			local vol = math.clamp(1 - nearest / 1500, 0, 1) * 0.3
			if vol > 0.01 and G.sfx.chop then G.sfx.chop(vol) end
		end
	end

	-- ------------------------------------------------------------ tanks
	local OLIVE, OLIVE2, STEEL = Color3.fromRGB(62, 74, 46), Color3.fromRGB(46, 56, 34), Color3.fromRGB(20, 22, 20)
	local tanks = {}
	local function buildTank()
		local K = { hull = {}, turret = {} }
		local function add(list, size, off, col, mat, shape) local p = part(size, col, mat or M.Metal, shape); list[#list + 1] = { p, off }; return p end
		-- (its own frame: -Z is the front; a stud is four of the simulation's units)
		add(K.hull, Vector3.new(10, 2.6, 17), CFrame.new(0, 2.6, 0), OLIVE)
		add(K.hull, Vector3.new(10, 1.4, 4), CFrame.new(0, 2.2, -9.6) * CFrame.Angles(math.rad(28), 0, 0), OLIVE)   -- the glacis
		add(K.hull, Vector3.new(8.6, 1, 12), CFrame.new(0, 4.3, 1), OLIVE2)
		for _, sd in { -1, 1 } do
			add(K.hull, Vector3.new(2.6, 2.6, 19), CFrame.new(sd * 5.4, 1.4, 0), STEEL)                              -- tracks
			add(K.hull, Vector3.new(3, 0.5, 19.6), CFrame.new(sd * 5.4, 3, 0), OLIVE2)                               -- track guards
			for i = -3, 3 do add(K.hull, Vector3.new(2.7, 2.2, 2.2), CFrame.new(sd * 5.45, 1.2, i * 2.7) * CFrame.Angles(0, 0, math.pi / 2), Color3.fromRGB(34, 38, 30), M.Metal, "cyl") end
			add(K.hull, Vector3.new(0.7, 0.5, 0.2), CFrame.new(sd * 3.6, 3.4, -9.9), Color3.new(1, 0.95, 0.8), M.Neon) -- lamps
		end
		add(K.turret, Vector3.new(7, 2.4, 8.4), CFrame.new(0, 6.1, 0.8), OLIVE)
		add(K.turret, Vector3.new(5.4, 2, 3), CFrame.new(0, 6, -4.2) * CFrame.Angles(math.rad(14), 0, 0), OLIVE)
		add(K.turret, Vector3.new(1, 1, 13), CFrame.new(0, 6.1, -11.5), OLIVE2)                                      -- the gun
		add(K.turret, Vector3.new(1.4, 1.4, 1.6), CFrame.new(0, 6.1, -17.6), STEEL)                                  -- muzzle brake
		add(K.turret, Vector3.new(1.6, 0.9, 1.6), CFrame.new(1.8, 7.7, 1.6), OLIVE2)                                 -- hatch
		add(K.turret, Vector3.new(0.3, 0.3, 2.6), CFrame.new(-1.6, 7.6, -1.4), STEEL)                                -- machine gun
		add(K.turret, Vector3.new(0.12, 4, 0.12), CFrame.new(-2.6, 9, 3.6), STEEL)                                   -- aerial
		K.flash = part(Vector3.new(5, 5, 5), Color3.new(1, 0.8, 0.4), M.Neon, "ball")
		local l = Instance.new("PointLight"); l.Color = Color3.new(1, 0.7, 0.3); l.Range = 50; l.Brightness = 0; l.Shadows = false; l.Enabled = true; l.Parent = K.flash
		K.light = l
		return K
	end
	local function drawTanks()
		local n = 0
		for _, t in G.tanks do
			n += 1
			local K = tanks[n]
			if not K then K = buildTank(); tanks[n] = K end
			K.on = true
			local rumble = t.moving and math.sin(G.time * 30) * 0.03 or 0
			local base = Draw.at(t.x, 0, t.y, t.ang) * CFrame.new(0, rumble, 0)
			for _, q in K.hull do q[1].CFrame = base * q[2] end
			local shot = G.time - (t.shotAt or -9)
			local back = (shot >= 0 and shot < 0.5) and 1.6 * math.exp(-shot * 9) or 0
			local tb = Draw.at(t.x, 0, t.y, t.turret) * CFrame.new(0, rumble, back)
			for _, q in K.turret do q[1].CFrame = tb * q[2] end
			if shot >= 0 and shot < 0.12 then
				K.flash.CFrame = tb * CFrame.new(0, 6.1, -20); K.flash.Transparency = 0.3 + 0.7 * shot / 0.12; K.light.Brightness = 3
			else K.flash.CFrame = HIDE; K.light.Brightness = 0 end
		end
		for i = n + 1, #tanks do
			local K = tanks[i]
			if K.on then K.on = false; for _, q in K.hull do q[1].CFrame = HIDE end; for _, q in K.turret do q[1].CFrame = HIDE end; K.flash.CFrame = HIDE; K.light.Brightness = 0 end
		end
	end

	-- ------------------------------------------------------------ jets
	local jets = {}
	local function buildJet()
		local K = { parts = {} }
		local GREY, DARK = Color3.fromRGB(96, 104, 116), Color3.fromRGB(40, 44, 52)
		local function add(size, off, col, mat, shape) local p = part(size, col, mat or M.Metal, shape); K.parts[#K.parts + 1] = { p, off }; return p end
		add(Vector3.new(3.4, 3, 30), CFrame.new(0, 0, 0), GREY)
		add(Vector3.new(2.4, 2.2, 9), CFrame.new(0, -0.2, -19) * CFrame.Angles(math.rad(3), 0, 0), GREY)             -- nose
		add(Vector3.new(2, 1.6, 7), CFrame.new(0, 1.6, -9), Color3.fromRGB(30, 60, 80), M.Glass).Transparency = 0.2   -- canopy
		for _, sd in { -1, 1 } do
			add(Vector3.new(13, 0.5, 11), CFrame.new(sd * 7.5, -0.4, 3) * CFrame.Angles(0, sd * math.rad(-24), 0), GREY) -- swept wings
			add(Vector3.new(6, 0.4, 5), CFrame.new(sd * 4.5, 0, 14) * CFrame.Angles(0, sd * math.rad(-20), 0), GREY)     -- tailplanes
			add(Vector3.new(0.4, 5.5, 5), CFrame.new(sd * 1.8, 3.2, 12) * CFrame.Angles(math.rad(-20), 0, sd * math.rad(-14)), GREY) -- fins
			add(Vector3.new(0.9, 0.9, 6), CFrame.new(sd * 9, -1.1, 2), DARK)                                          -- missiles
			add(Vector3.new(1.6, 1.6, 0.4), CFrame.new(sd * 1.1, 0, 15.3), Color3.new(1, 0.55, 0.15), M.Neon, nil)   -- burners
		end
		local a0, a1 = Instance.new("Attachment"), Instance.new("Attachment")
		a0.Position = Vector3.new(0, 0, 16); a1.Position = Vector3.new(0, 0.6, 16)
		a0.Parent = K.parts[1][1]; a1.Parent = K.parts[1][1]
		local tr = Instance.new("Trail"); tr.Attachment0 = a0; tr.Attachment1 = a1; tr.Lifetime = 1.2; tr.LightEmission = 0.6; tr.FaceCamera = true
		tr.Color = ColorSequence.new(Color3.new(0.9, 0.92, 1)); tr.Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0.4), NumberSequenceKeypoint.new(1, 1) }); tr.WidthScale = NumberSequence.new(3)
		tr.Parent = K.parts[1][1]; K.trail = tr
		return K
	end
	local function drawJets()
		local n = 0
		for _, j in G.jets do
			n += 1
			local K = jets[n]
			if not K then K = buildJet(); jets[n] = K end
			local pos = Vector3.new(j.x * S, j.h * S, j.y * S)
			local base = CFrame.lookAt(pos, pos + Vector3.new(math.cos(j.ang), 0, math.sin(j.ang))) * CFrame.Angles(0, 0, math.sin(j.t * 1.3 + (j.lead and 0 or 2)) * 0.25)
			for _, q in K.parts do q[1].CFrame = base * q[2] end
			K.trail.Enabled = true; K.on = true
		end
		for i = n + 1, #jets do local K = jets[i]; if K.on then K.on = false; K.trail.Enabled = false; for _, q in K.parts do q[1].CFrame = HIDE end end end
	end

	-- ------------------------------------------------------------ what is about to land, and what has
	local rings, booms = {}, {}
	local function drawStrikes()
		local n = 0
		for _, s in G.strikes do
			n += 1
			local R = rings[n]
			if not R then
				R = { seg = {}, cross = {} }
				for i = 1, 20 do R.seg[i] = part(Vector3.new(0.3, 0.1, 2), Color3.new(1, 0.1, 0.1), M.Neon) end
				for i = 1, 2 do R.cross[i] = part(Vector3.new(0.25, 0.1, 6), Color3.new(1, 0.1, 0.1), M.Neon) end
				R.fall = part(Vector3.new(0.5, 0.5, 9), Color3.new(1, 0.75, 0.3), M.Neon)
				rings[n] = R
			end
			local k = math.min(1, s.t / s.delay)
			local c = Vector3.new(s.x * S, 0.35, s.y * S)
			local r = s.r * S * (1.25 - 0.25 * k)
			local blink = (math.floor(G.time * (6 + 14 * k)) % 2 == 0) and 0 or 0.55
			for i, sg in R.seg do
				local a = i / 20 * math.pi * 2 + G.time * 1.5
				local q = c + Vector3.new(math.cos(a) * r, 0, math.sin(a) * r)
				sg.Size = Vector3.new(0.3, 0.1, r * 0.2); sg.Transparency = blink
				sg.CFrame = CFrame.lookAt(q, q + Vector3.new(-math.sin(a), 0, math.cos(a)))
			end
			R.cross[1].CFrame = CFrame.new(c); R.cross[2].CFrame = CFrame.new(c) * CFrame.Angles(0, math.pi / 2, 0)
			R.cross[1].Transparency = blink; R.cross[2].Transparency = blink
			-- the thing itself, coming down the last of the way
			local up = (1 - k) * (s.kind == "shell" and 60 or 220)
			local from = c + Vector3.new((1 - k) * 40, up, (1 - k) * 25)
			R.fall.CFrame = CFrame.lookAt(from, c); R.on = true
		end
		for i = n + 1, #rings do
			local R = rings[i]
			if R.on then R.on = false; for _, sg in R.seg do sg.CFrame = HIDE end; R.cross[1].CFrame = HIDE; R.cross[2].CFrame = HIDE; R.fall.CFrame = HIDE end
		end
		n = 0
		for _, b in G.booms do
			n += 1
			local B = booms[n]
			if not B then
				B = { ball = part(Vector3.new(1, 1, 1), Color3.new(1, 0.7, 0.25), M.Neon, "ball"), core = part(Vector3.new(1, 1, 1), Color3.new(1, 1, 0.85), M.Neon, "ball"),
					ring = part(Vector3.new(0.4, 1, 1), Color3.new(1, 0.85, 0.6), M.Neon, "cyl"), smoke = {} }
				for i = 1, 6 do B.smoke[i] = part(Vector3.new(1, 1, 1), Color3.fromRGB(34, 30, 28), M.SmoothPlastic, "ball") end
				local l = Instance.new("PointLight"); l.Color = Color3.new(1, 0.65, 0.3); l.Range = 60; l.Brightness = 0; l.Shadows = false; l.Enabled = true; l.Parent = B.core
				B.light = l
				booms[n] = B
			end
			local k = b.t / b.dur
			local R = b.r * S
			local c = Vector3.new(b.x * S, 1, b.y * S)
			local grow = 1 - (1 - math.min(1, k * 3.2)) ^ 3
			local d = R * 1.5 * grow
			B.ball.Size = Vector3.new(d, d, d); B.ball.CFrame = CFrame.new(c + Vector3.new(0, d * 0.2, 0)); B.ball.Transparency = math.min(1, 0.4 + k * 1.3)
			B.ball.Color = Color3.new(1, 0.75 - 0.5 * k, 0.3 - 0.25 * math.min(1, k * 2))
			local dc = R * 0.8 * grow * math.max(0, 1 - k * 2.4)
			B.core.Size = Vector3.new(dc, dc, dc); B.core.CFrame = CFrame.new(c + Vector3.new(0, 1, 0)); B.core.Transparency = math.min(1, 0.25 + k * 2.4)
			local dr = R * 3.2 * math.min(1, k * 2.2)
			B.ring.Size = Vector3.new(0.3, dr, dr); B.ring.CFrame = CFrame.new(c) * CFrame.Angles(0, 0, math.pi / 2); B.ring.Transparency = math.min(1, 0.6 + k * 1.2)
			B.light.Brightness = 5 * math.max(0, 1 - k * 2.2)
			for i, sm in B.smoke do
				local a = i * 1.05 + b.x
				local ds = R * (0.5 + 0.5 * k) * (0.7 + (i % 3) * 0.2)
				sm.Size = Vector3.new(ds, ds, ds)
				sm.CFrame = CFrame.new(c + Vector3.new(math.cos(a) * R * 0.45 * grow, R * (0.3 + 1.4 * k) * (0.6 + (i % 2) * 0.5), math.sin(a) * R * 0.45 * grow))
				sm.Transparency = 0.25 + 0.75 * k
			end
			B.on = true
		end
		for i = n + 1, #booms do
			local B = booms[i]
			if B.on then B.on = false; B.ball.CFrame = HIDE; B.core.CFrame = HIDE; B.ring.CFrame = HIDE; B.light.Brightness = 0; for _, sm in B.smoke do sm.CFrame = HIDE end end
		end
	end

	-- ------------------------------------------------------------ marksmen's lasers
	local RED = Color3.new(1, 0.08, 0.12)
	local lasers, used = {}, 0
	local function drawLasers()
		local n, p = 0, G.player
		for _, g in G.npcs do
			local l = g.sniper and not g.dead and g.laser
			if l and G.hypot(g.x - p.x, g.y - p.y) < 1500 then
				n += 1
				local L = lasers[n]
				if not L then
					L = { line = part(Vector3.new(0.1, 0.1, 1), RED, M.Neon), dot = part(Vector3.new(1, 1, 1), RED, M.Neon, "ball"), glint = part(Vector3.new(0.6, 0.6, 0.6), RED, M.Neon, "ball"), halo = part(Vector3.new(1, 1, 1), RED, M.Neon, "ball") }
					local pl = Instance.new("PointLight"); pl.Color = RED; pl.Range = 7; pl.Brightness = 2; pl.Shadows = false; pl.Enabled = true; pl.Parent = L.dot
					lasers[n] = L
				end
				local h0 = 22 * G.HS
				local h1 = l.on and (p.z or 0) + ((p.sneak and not p.air) and 12 or 19) * G.HS or h0
				local k = l.lock or 0
				local w = 0.07 + 0.12 * k + (k > 0.8 and math.sin(G.time * 40) * 0.04 or 0)
				Draw.setBeam(L.line, g.x + math.cos(g.ang) * 14 * G.HS, h0, g.y + math.sin(g.ang) * 14 * G.HS, l.x, h1, l.y, w)
				L.line.Transparency = 0.25 - 0.25 * k
				local dp = Vector3.new(l.x * S, h1 * S, l.y * S)
				local ds = 0.45 + 0.5 * k
				L.dot.Size = Vector3.new(ds, ds, ds); L.dot.CFrame = CFrame.new(dp)
				L.halo.Size = Vector3.new(ds * 2.6, ds * 2.6, ds * 2.6); L.halo.CFrame = CFrame.new(dp); L.halo.Transparency = 0.8
				-- the glint off his glass: the thing to look for at the other end of the line
				local gs = 0.55 + 0.25 * math.sin(G.time * 6 + g.seed)
				L.glint.Size = Vector3.new(gs, gs, gs); L.glint.CFrame = CFrame.new((g.x + math.cos(g.ang) * 14 * G.HS) * S, h0 * S, (g.y + math.sin(g.ang) * 14 * G.HS) * S)
			end
		end
		for i = n + 1, used do local L = lasers[i]; L.line.CFrame = HIDE; L.dot.CFrame = HIDE; L.glint.CFrame = HIDE; L.halo.CFrame = HIDE end
		used = n
	end

	function T.update(dt)
		drawHelis(dt)
		drawTanks(); drawJets(); drawStrikes()
		drawLasers()
	end
	return T
end
