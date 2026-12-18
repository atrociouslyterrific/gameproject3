--!nolint
-- SpellFx: the soft half of the spells. Fx draws their rings, filaments and orbs as parts; this lays Roblox particles and
-- light over them — sparks where a spell lands, feathers and motes round her while a charm holds, smoke for the veil, a
-- real jet of flame, and foxfire that burns. It uses only the particle textures that ship with the Roblox client.
local Draw = require(script.Parent.Draw)
local S = Draw.S

return function(G)
	local SPARK, FLAME, SMOKE = "rbxasset://textures/particles/sparkles_main.dds", "rbxasset://textures/particles/fire_main.dds", "rbxasset://textures/particles/smoke_main.dds"
	local folder = Instance.new("Folder"); folder.Name = "SpellFx"; folder.Parent = workspace
	local function anchor()
		local p = Instance.new("Part")
		p.Anchored = true; p.CanCollide = false; p.CanQuery = false; p.CanTouch = false; p.CastShadow = false
		p.Transparency = 1; p.Size = Vector3.new(1, 1, 1); p.CFrame = CFrame.new(0, -500, 0); p.Parent = folder
		return p
	end
	local function fade(a, b) return NumberSequence.new({ NumberSequenceKeypoint.new(0, a), NumberSequenceKeypoint.new(0.7, (a + b) / 2), NumberSequenceKeypoint.new(1, b) }) end
	-- o: texture, rate, life {lo, hi}, speed {lo, hi}, size {from, to}, spread, accel (up), drag, glow, alpha
	local function emitter(parent, col, o)
		local e = Instance.new("ParticleEmitter")
		e.Texture = o.tex; e.Color = ColorSequence.new(col); e.Rate = o.rate or 0; e.Enabled = false
		e.Lifetime = NumberRange.new(o.life[1], o.life[2]); e.Speed = NumberRange.new(o.speed[1], o.speed[2])
		e.Size = NumberSequence.new({ NumberSequenceKeypoint.new(0, o.size[1]), NumberSequenceKeypoint.new(1, o.size[2]) })
		e.Transparency = fade(o.alpha or 0.1, 1)
		e.SpreadAngle = Vector2.new(o.spread or 180, o.spread or 180)
		e.Acceleration = Vector3.new(0, o.up or 0, 0); e.Drag = o.drag or 0
		e.LightEmission = o.glow or 1; e.LightInfluence = 0; e.RotSpeed = NumberRange.new(-90, 90); e.Rotation = NumberRange.new(0, 360)
		e.Parent = parent
		return e
	end
	local function lamp(parent, col, range)
		local l = Instance.new("PointLight"); l.Color = col; l.Range = range; l.Brightness = 0; l.Shadows = false; l.Enabled = true; l.Parent = parent
		return l
	end
	local WHITE = Color3.new(1, 1, 1)
	local function tint(key, fallback)
		local t = G.TATTOO and G.TATTOO[key]
		return (t and t.col) and Draw.arr(t.col) or fallback
	end

	-- what stays with her while a charm holds
	local aura = anchor()
	local feather = emitter(aura, tint("tsuru", Color3.new(0.8, 0.9, 1)), { tex = SPARK, rate = 26, life = { 0.7, 1.3 }, speed = { 1, 3 }, size = { 0.9, 0.1 }, up = -3, drag = 1 })
	local mend = emitter(aura, tint("koi", Color3.new(0.4, 1, 0.6)), { tex = SPARK, rate = 30, life = { 0.8, 1.4 }, speed = { 0.5, 1.5 }, size = { 0.5, 0.05 }, up = 7, spread = 60 })
	local veil = emitter(aura, Color3.new(0.1, 0.08, 0.16), { tex = SMOKE, rate = 34, life = { 0.9, 1.6 }, speed = { 0.3, 1.2 }, size = { 2.2, 4.5 }, up = 1.5, glow = 0, alpha = 0.45 })
	local auraLight = lamp(aura, WHITE, 14)
	-- the dragon's breath: a jet out of the way she faces, and the smoke off it
	local jet = anchor()
	local flame = emitter(jet, Color3.new(1, 0.55, 0.15), { tex = FLAME, rate = 130, life = { 0.35, 0.6 }, speed = { 34, 48 }, size = { 1.4, 5.5 }, spread = 13, drag = 1.2 })
	local core = emitter(jet, Color3.new(1, 0.9, 0.6), { tex = FLAME, rate = 60, life = { 0.2, 0.35 }, speed = { 36, 46 }, size = { 0.8, 2.4 }, spread = 7 })
	local soot = emitter(jet, Color3.new(0.12, 0.1, 0.1), { tex = SMOKE, rate = 22, life = { 0.9, 1.5 }, speed = { 16, 24 }, size = { 2, 7 }, spread = 16, up = 6, glow = 0, alpha = 0.6, drag = 1.5 })
	for _, e in { flame, core, soot } do e.EmissionDirection = Enum.NormalId.Front end
	local jetLight = lamp(jet, Color3.new(1, 0.5, 0.15), 34)
	-- foxfire
	local fox = anchor()
	local foxFlame = emitter(fox, tint("kitsune", Color3.new(1, 0.5, 0.2)), { tex = FLAME, rate = 55, life = { 0.4, 0.8 }, speed = { 1, 3 }, size = { 1.6, 0.2 }, up = 9, spread = 30 })
	local foxSpark = emitter(fox, Color3.new(0.5, 0.7, 1), { tex = SPARK, rate = 12, life = { 0.5, 1 }, speed = { 1, 4 }, size = { 0.4, 0.05 }, up = -4 })

	-- where a spell lands: a pool of bursts
	local pool, nextOne = {}, 1
	for i = 1, 8 do
		local a = anchor()
		pool[i] = { part = a, spark = emitter(a, WHITE, { tex = SPARK, life = { 0.4, 0.9 }, speed = { 6, 18 }, size = { 1.1, 0.1 }, up = -6, drag = 2 }),
			puff = emitter(a, WHITE, { tex = SMOKE, life = { 0.6, 1.2 }, speed = { 2, 7 }, size = { 2, 6 }, up = 2, glow = 0.6, alpha = 0.55, drag = 2 }), light = lamp(a, WHITE, 28), t = 0 }
	end
	local function burst(x, h, y, col, n, big)
		local b = pool[nextOne]; nextOne = nextOne % #pool + 1
		b.part.CFrame = CFrame.new(x * S, h * S, y * S)
		b.spark.Color = ColorSequence.new(col); b.puff.Color = ColorSequence.new(col)
		b.spark:Emit(n); b.puff:Emit(big and 14 or 5)
		b.light.Color = col; b.light.Range = big and 60 or 28; b.light.Brightness = big and 6 or 3.5; b.t = 0.7
	end
	local seen = setmetatable({}, { __mode = "k" })
	local COUNT = { glyph = 26, bolt = 18, dash = 22, arc = 14, gale = 40, burst = 90 }

	local F = {}
	function F.update(dt)
		local Mg, p = G.magic, G.player
		if not Mg or not p then return end
		local live = dt > 0 and not p.dead
		aura.CFrame = CFrame.new(p.x * S, ((p.z or 0) + 13) * S, p.y * S)
		feather.Enabled = live and Mg.feather > 0; mend.Enabled = live and Mg.mend > 0; veil.Enabled = live and Mg.veil > 0
		local glow = feather.Enabled and tint("tsuru", Color3.new(0.8, 0.9, 1)) or mend.Enabled and tint("koi", Color3.new(0.4, 1, 0.6)) or nil
		if glow then auraLight.Color = glow; auraLight.Brightness = 1.6 else auraLight.Brightness = 0 end
		local burning = live and Mg.fire > 0
		if burning then jet.CFrame = Draw.at(p.x, (p.z or 0) + 17, p.y, p.ang) * CFrame.new(0, 0, -1.5) end
		flame.Enabled = burning; core.Enabled = burning; soot.Enabled = burning
		jetLight.Brightness = burning and 4 + math.sin(G.time * 31) or 0
		local w = dt > 0 and Mg.wisp or nil
		if w then fox.CFrame = CFrame.new(w.x * S, (26 + math.sin(G.time * 4) * 3) * S, w.y * S) end
		foxFlame.Enabled = w ~= nil; foxSpark.Enabled = w ~= nil
		for _, f in Mg.fx do -- each spell as it is cast, once
			if not seen[f] then
				seen[f] = true
				local n = COUNT[f.type]
				if n and f.col then
					local col = Draw.arr(f.col)
					if f.pts then for _, q in f.pts do burst(q.x, q.h or 16, q.y, col, n, false) end -- lightning: at her hand and at everyone it jumps to
					elseif f.x0 then -- a bolt or a dash: where it leaves and where it lands
						burst(f.x0, f.h0 or f.h or 16, f.y0, col, n // 2, false); burst(f.x1, f.h1 or f.h or 16, f.y1, col, n, false)
					elseif f.x then burst(f.x, (f.h or 0) + (f.type == "glyph" and 3 or 14), f.y, col, n, f.type == "burst" or f.type == "gale") end
				end
			end
		end
		for _, b in pool do
			if b.t > 0 then b.t -= dt; if b.t <= 0 then b.light.Brightness = 0 else b.light.Brightness = b.light.Brightness * math.max(0, 1 - dt * 5) end end
		end
	end
	return F
end
