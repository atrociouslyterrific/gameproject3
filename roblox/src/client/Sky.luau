--!nolint
-- Sky: the air of Kagerō City — the night it is always in, the rain, the dust in the lamplight, lightning and the thunder
-- after it, and what the web game does to the finished picture (js/gl.js, COMP_FS: glow round bright things, a cool
-- split-tone grade with the colour pushed, and focus washing the colour out to a green-cyan scan). It also runs the
-- holograms over the roofs and the traffic in the air, which live in their own modules.
--
-- None of this has been seen in Roblox Studio. Every number that decides how it looks is in LOOK, to be tuned there.
local Lighting = game:GetService("Lighting")
local Draw = require(script.Parent.Draw)
local S = Draw.S

return function(G)
	local LOOK = {
		-- the night: what reaches a surface with no lamp near it (gl.js: sky 0.032,0.043,0.070 + moon 0.056,0.072,0.118, then the grade lifts it)
		ambient = Color3.new(0.46, 0.50, 0.66), outdoor = Color3.new(0.42, 0.47, 0.66), brightness = 1.1, -- (lifted well above the original's: Roblox's night is far blacker on a screen)
		moonTint = Color3.new(0.34, 0.42, 0.66),
		flash = Color3.new(0.5, 0.56, 0.75),         -- lightning, added to everything (uFlash)
		-- the air. The original fogs to the sky's horizon colour as exp(-(d/820)^1.6): most of the way there at 200 studs,
		-- but thinned to a quarter of that up where the far towers stand (THIN in render.js), so they still show.
		horizon = Color3.fromRGB(34, 20, 40), decay = Color3.fromRGB(12, 36, 44), density = 0.42, haze = 1.6, glare = 0, offset = 0.1,
		fog = Color3.fromRGB(14, 17, 30), fogStart = 250, fogEnd = 1500, -- (kept for clients that draw without Atmosphere)
		-- the picture
		bloom = { intensity = 0.55, size = 30, threshold = 1.05 },
		saturation = 0.15, contrast = 0.1, tint = Color3.new(0.955, 1.0, 1.03), -- (mix(lum, c, 1.15); shadows towards teal, lights towards amber)
		scan = Color3.new(0.42, 1.0, 0.94), scanSaturation = -0.85,               -- focus (uFocus)
		-- weather
		rain = { rate = 900, speed = 95, life = 0.75, size = 0.07, stretch = 4.5, box = 110, height = 46, color = Color3.new(0.5, 0.7, 0.9), alpha = 0.72 },
		dust = { rate = 26, life = 7, size = 0.045, box = 80, color = Color3.new(0.95, 0.9, 0.8), alpha = 0.55 },
	}

	Lighting.Ambient = LOOK.ambient; Lighting.OutdoorAmbient = LOOK.outdoor; Lighting.Brightness = LOOK.brightness
	Lighting.ColorShift_Top = LOOK.moonTint; Lighting.ClockTime = 0; Lighting.GeographicLatitude = 28
	Lighting.FogColor = LOOK.fog; Lighting.FogStart = LOOK.fogStart; Lighting.FogEnd = LOOK.fogEnd
	local atmo = Instance.new("Atmosphere")
	atmo.Density = LOOK.density; atmo.Offset = LOOK.offset; atmo.Color = LOOK.horizon; atmo.Decay = LOOK.decay; atmo.Glare = LOOK.glare; atmo.Haze = LOOK.haze
	atmo.Parent = Lighting
	local sky = Instance.new("Sky") -- the stock night sky, without its stars (there are none over Kagerō: the city is too bright), and its moon
	sky.StarCount = 0; sky.CelestialBodiesShown = true; sky.MoonAngularSize = 7; sky.SunAngularSize = 0
	sky.Parent = Lighting
	local bloom = Instance.new("BloomEffect")
	bloom.Intensity = LOOK.bloom.intensity; bloom.Size = LOOK.bloom.size; bloom.Threshold = LOOK.bloom.threshold; bloom.Parent = Lighting
	local grade = Instance.new("ColorCorrectionEffect")
	grade.Saturation = LOOK.saturation; grade.Contrast = LOOK.contrast; grade.Brightness = 0; grade.TintColor = LOOK.tint; grade.Parent = Lighting

	-- ------------------------------------------------------------ rain and dust: a box of air that follows the camera
	local folder = Instance.new("Folder"); folder.Name = "Air"; folder.Parent = workspace
	local M = Enum.Material
	local function cloud(size)
		local p = Draw.part(folder, size, CFrame.new(0, -500, 0), Color3.new(0, 0, 0), M.SmoothPlastic)
		p.Transparency = 1
		return p
	end
	local R, D = LOOK.rain, LOOK.dust
	local rainBox = cloud(Vector3.new(R.box, 1, R.box))
	local rain = Instance.new("ParticleEmitter")
	rain.Rate = R.rate; rain.Lifetime = NumberRange.new(R.life * 0.85, R.life); rain.Speed = NumberRange.new(R.speed * 0.8, R.speed)
	rain.EmissionDirection = Enum.NormalId.Bottom; rain.SpreadAngle = Vector2.new(2, 2); rain.Acceleration = Vector3.new(4, -20, 1.5) -- (it drifts with the wind)
	rain.Orientation = Enum.ParticleOrientation.VelocityParallel; rain.Squash = NumberSequence.new(R.stretch)
	rain.Size = NumberSequence.new(R.size); rain.Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, 1), NumberSequenceKeypoint.new(0.12, R.alpha), NumberSequenceKeypoint.new(1, R.alpha) })
	rain.Color = ColorSequence.new(R.color); rain.LightEmission = 0.55; rain.LightInfluence = 0.6; rain.Rotation = NumberRange.new(0); rain.RotSpeed = NumberRange.new(0)
	rain.LockedToPart = false; rain.Enabled = true; rain.Parent = rainBox
	-- Dust hangs in the air everywhere; you only see it where light falls through it.
	local dustBox = cloud(Vector3.new(D.box, 30, D.box))
	local dust = Instance.new("ParticleEmitter")
	dust.Rate = D.rate; dust.Lifetime = NumberRange.new(D.life * 0.6, D.life); dust.Speed = NumberRange.new(0.2, 1); dust.SpreadAngle = Vector2.new(180, 180)
	dust.Acceleration = Vector3.new(0.25, -0.08, 0); dust.Size = NumberSequence.new(D.size); dust.Color = ColorSequence.new(D.color)
	dust.Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, 1), NumberSequenceKeypoint.new(0.2, D.alpha), NumberSequenceKeypoint.new(0.8, D.alpha), NumberSequenceKeypoint.new(1, 1) })
	dust.LightEmission = 0.2; dust.LightInfluence = 1; dust.LockedToPart = false; dust.Enabled = true; dust.Parent = dustBox

	local Holo = require(script.Parent.Holograms)(G)
	local Traffic = require(script.Parent.Traffic)(G)

	local cam = workspace.CurrentCamera
	local boltIn, boltAge, thunderIn = 25 + math.random() * 40, 9, nil -- time to the next lightning, since the last, and until its thunder arrives
	local wasRain, wasFocus, wasFlash = true, -1, -1
	local View = {}
	G.flash = 0
	-- dt: real time. live: the time the world has moved on by (nothing while a menu is up).
	function View.update(dt, live)
		local p = G.player
		if live > 0 then
			boltIn -= live
			if boltIn <= 0 then boltIn = 40 + math.random() * 80; boltAge = 0; thunderIn = 0.6 + math.random() * 2.4 end -- thunder follows, later the further off
		end
		boltAge += live
		if thunderIn then thunderIn -= dt; if thunderIn <= 0 then thunderIn = nil; G.sfx.thunder() end end
		local flash = boltAge < 0.5 and ((boltAge < 0.1 or (boltAge > 0.18 and boltAge < 0.3)) and 1 or 0.12) * (1 - boltAge / 0.5) or 0
		G.flash = flash
		if flash ~= wasFlash then
			wasFlash = flash
			local f, a, o = LOOK.flash, LOOK.ambient, LOOK.outdoor
			Lighting.Ambient = Color3.new(math.min(1, a.R + f.R * flash * 0.5), math.min(1, a.G + f.G * flash * 0.5), math.min(1, a.B + f.B * flash * 0.5))
			Lighting.OutdoorAmbient = Color3.new(math.min(1, o.R + f.R * flash), math.min(1, o.G + f.G * flash), math.min(1, o.B + f.B * flash))
			Lighting.Brightness = LOOK.brightness + 2.2 * flash
			atmo.Color = LOOK.horizon:Lerp(Color3.new(0.3, 0.34, 0.5), flash * 0.6) -- the clouds lit from inside
		end
		-- focus washes the colour out (uFocus: in over half a second, out over a fifth)
		local focus = G.focusT > 0 and math.clamp(math.min(G.focusT * 2, ((G.focusMax or 7) - G.focusT) * 5), 0, 1) or 0
		if math.abs(focus - wasFocus) > 0.004 then
			wasFocus = focus
			local k = focus * 0.83
			grade.Saturation = LOOK.saturation + (LOOK.scanSaturation - LOOK.saturation) * k
			grade.TintColor = LOOK.tint:Lerp(LOOK.scan, k)
			grade.Contrast = LOOK.contrast + 0.08 * k
		end
		-- the box of weather goes where the camera goes; under a roof there is none
		local at = cam.CFrame.Position + cam.CFrame.LookVector * 22
		local dry = G.underRoof(p.x, p.y, p.z or 0)
		rainBox.CFrame = CFrame.new(at.X, at.Y + R.height, at.Z)
		dustBox.CFrame = CFrame.new(at.X, math.max(4, at.Y + 4), at.Z)
		if dry == wasRain then wasRain = not dry; rain.Enabled = not dry end
		Holo.update(live)
		Traffic.update(live)
	end
	return View
end
