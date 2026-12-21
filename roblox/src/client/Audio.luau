--!nolint
-- Audio: the simulation asks for sounds by name (G.sfx.shot, G.sfx.alert, …). The web game (js/audio.js) made every one of
-- them from filtered noise and oscillators — a gunshot there is a crack, a bark, a thump and a tail rolling off the
-- buildings, each with its own pitch sweep and decay. Roblox cannot synthesise, and this project has no sound assets, so:
--
--   * SAMPLES, below, is the whole palette: a dozen sounds that ship inside the Roblox client. PUT YOUR OWN ASSET IDS THERE.
--   * every sound of the original is rebuilt as the same LAYERS at the same times, each layer one of those samples with the
--     original's level, length and pitch sweep put on it frame by frame (a burst of noise falling from 2600 Hz to 1100 Hz
--     becomes a click whose PlaybackSpeed falls in the same ratio over the same 45 ms, dying away on the same curve).
--   * what came back off the buildings goes through an EchoSoundEffect with the original's delays; the loops (rain, the hum
--     of the city, traffic, your engine and tyres, sirens) follow the same rules as G.audio.update did.
--
-- It will not sound like the original — the raw material is different — but it is shaped the same way, and with real
-- samples in the table it should come close. A sample the client does not have is simply silent.
local SoundService = game:GetService("SoundService")

return function(G)
	local A = "rbxasset://sounds/"
	-- ======================================================================================================================
	-- THE TABLE. name = { asset, the pitch (Hz) it is taken to sound at when played at speed 1 }. Replace the assets with
	-- your own ("rbxassetid://…"); if a replacement has a clear pitch of its own, put that in so the sweeps land where
	-- the original's did.
	local SAMPLES = {
		click = { A .. "clickfast.wav", 3200 },             -- a dry tick: the crack of a shot, steel on steel, anything above 2 kHz and short
		snap  = { A .. "snap.mp3", 2400 },                  -- sharper and longer: ricochets, a round going past, glass
		tick  = { A .. "switch.wav", 1700 },                -- a mechanical clack: bolts, magazines, door latches
		pop   = { A .. "paintball.wav", 800 },              -- the bark behind a shot; a suppressed shot is mostly this
		thump = { A .. "collide.wav", 220 },                -- the weight under things: a shot felt in the chest, bodies, doors, bullets into concrete
		bang  = { A .. "Rocket shot.wav", 420 },            -- a report with a tail on it: what rolls away down the street, thunder
		wet   = { A .. "splat.wav", 420 },                  -- flesh
		glass = { A .. "glassbreak.wav", 4200 },
		slash = { A .. "swordslash.wav", 1400 },            -- the air parting
		lunge = { A .. "swordlunge.wav", 1800 },            -- the edge going in
		steel = { A .. "unsheath.wav", 3900 },              -- a blade leaving or finding its scabbard
		ping  = { A .. "electronicpingshort.wav", 1500 },   -- the one clean tone there is: every sine and triangle of the original
		bass  = { A .. "bass.mp3", 147 },                   -- a low pluck: the sawtooth cues (seen, a body found)
		groan = { A .. "uuhhh.mp3", 140 },
		step  = { A .. "action_footsteps_plastic.mp3", 900 },
		crash = { A .. "impact_explosion_03.mp3", 500 },
		water = { A .. "impact_water.mp3", 1800 },
		-- loops
		air    = { A .. "action_falling.mp3", 1000 },       -- a steady rush: stands for filtered white noise (rain, the hum, tyres)
		whoosh = { A .. "Rocket whoosh 01.wav", 420 },      -- a rougher one: traffic going past, an engine
	}
	local MASTER = 0.55 -- (the original's master gain)
	-- ======================================================================================================================

	local master = Instance.new("SoundGroup"); master.Name = "Tsubaki"; master.Volume = MASTER; master.Parent = SoundService
	-- What a loud noise does in a street between tall buildings: it comes back off them, a few times, duller each time.
	local street = Instance.new("SoundGroup"); street.Name = "Street"; street.Volume = 1; street.Parent = master
	for _, e in { { 0.118, 0.36, -6 }, { 0.197, 0.22, -10.5 } } do
		local fx = Instance.new("EchoSoundEffect"); fx.Delay = e[1]; fx.Feedback = e[2]; fx.WetLevel = e[3]; fx.DryLevel = 0; fx.Priority = 0; fx.Parent = street
	end
	do local eq = Instance.new("EqualizerSoundEffect"); eq.HighGain = -3; eq.MidGain = 0; eq.LowGain = 0; eq.Priority = 1; eq.Parent = street end

	local muted = false
	-- Voices: a few Sound objects for each sample, taken in turn, so that the same sample can be sounding at several pitches.
	local voices, turn = {}, {}
	local live = {} -- layers sounding now, or waiting for their moment
	local function voice(name, wet)
		local key = name .. (wet and "+" or "")
		local list = voices[key]
		if not list then list = {}; voices[key] = list; turn[key] = 0 end
		turn[key] = turn[key] % 5 + 1
		local s = list[turn[key]]
		if not s then
			s = Instance.new("Sound"); s.Name = key; s.SoundId = SAMPLES[name][1]; s.Looped = false; s.Volume = 0; s.PlaybackSpeed = 1
			s.SoundGroup = wet and street or master; s.Parent = SoundService
			list[turn[key]] = s
		end
		return s
	end
	local function speed(name, hz) return math.clamp(hz / SAMPLES[name][2], 0.08, 6) end
	-- One layer: `name` sounding from f0 Hz to f1 Hz over dur seconds at level vol, `when` seconds from now; send: how much of
	-- it comes back off the buildings. The level dies away as the original's did (an exponential ramp to nothing).
	local function layer(name, f0, f1, dur, vol, when, send)
		if muted or not SAMPLES[name] or vol <= 0.002 then return end
		table.insert(live, { name = name, f0 = f0, f1 = f1 or f0, dur = math.max(0.02, dur), vol = math.min(1.5, vol * 2.2), t = -(when or 0), wet = (send or 0) > 0.2 })
	end
	local function runLayers(dt)
		for i = #live, 1, -1 do
			local L = live[i]
			local was = L.t
			L.t += dt
			if L.t >= 0 then
				if was < 0 or not L.s then
					L.s = voice(L.name, L.wet); L.s.TimePosition = 0; L.s.PlaybackSpeed = speed(L.name, L.f0); L.s.Volume = L.vol; L.s:Play()
				end
				local u = L.t / L.dur
				if u >= 1 then L.s.Volume = 0; L.s:Stop(); table.remove(live, i)
				else
					L.s.PlaybackSpeed = speed(L.name, L.f0 * (L.f1 / L.f0) ^ u)
					L.s.Volume = L.vol * 0.0025 ^ (u * u) -- (held a little longer at the front than a pure exponential: these samples have their own attack)
				end
			end
		end
	end

	-- the original's two primitives, in terms of the samples: a burst of filtered noise, and a tone
	local function burst(dur, vol, kind, f0, f1, when, send)
		f1 = f1 or f0
		local mid = math.sqrt(f0 * f1)
		local name
		if dur > 0.45 then name = "bang"
		elseif kind == "lowpass" then name = "thump"
		elseif mid > 2000 then name = dur > 0.07 and "snap" or "click"
		elseif mid > 1200 then name = "tick"
		else name = "pop" end
		layer(name, f0, f1, name == "bang" and dur or math.max(dur, 0.05), vol, when, send)
	end
	local function tone(f0, f1, dur, vol, kind, when, send)
		local name = (kind == "sawtooth" or kind == "square") and "bass" or f0 < 400 and "thump" or "ping"
		layer(name, f0, f1, math.max(dur, 0.06), vol * (name == "ping" and 1.6 or 1.2), when, send)
	end
	local SCALE = { 146.83, 155.56, 196.0, 220.0, 233.08, 293.66, 311.13, 392.0, 440.0 } -- D Eb G A Bb … for the few musical cues
	local function pluck(f, vol, dur, when, kind) tone(f, f * 0.995, dur or 1, vol or 0.2, kind or "triangle", when or 0) end

	-- Each gun's own report (see js/audio.js): crack, body, thump, tail, and how much comes back off the buildings.
	local GUNS = {
		pistol = { crack = { 2600, 1100, 0.045, 0.9 }, body = { 820, 240, 0.16, 0.6 }, thump = { 150, 44, 0.13, 0.8 }, tail = { 0.55, 0.12 }, send = 0.5 },
		smg = { crack = { 3200, 1500, 0.035, 0.75 }, body = { 1000, 320, 0.1, 0.48 }, thump = { 170, 60, 0.08, 0.6 }, tail = { 0.3, 0.07 }, send = 0.3 },
		shotgun = { crack = { 1500, 500, 0.07, 1 }, body = { 520, 120, 0.3, 0.85 }, thump = { 100, 30, 0.26, 1 }, tail = { 0.95, 0.2 }, send = 0.7 },
		rifle = { crack = { 3800, 1400, 0.05, 1 }, body = { 900, 200, 0.2, 0.7 }, thump = { 125, 34, 0.2, 0.95 }, tail = { 1.1, 0.18 }, send = 0.8 },
	}
	local rnd = math.random
	local sfx = {}
	-- gunfire: a crack, the body of the report, a thump you feel, and the sound rolling off the buildings
	function sfx.loudShot(id)
		local s = GUNS[id] or GUNS.pistol
		local c, b, t = s.crack, s.body, s.thump
		burst(0.012, c[4] * 0.6, "highpass", 5200, 3000)
		burst(c[3], c[4], "bandpass", c[1], c[2], 0, s.send)
		burst(b[3], b[4], "bandpass", b[1], b[2], 0, s.send * 0.6)
		tone(t[1], t[2], t[3], t[4]); tone(t[1] * 0.5, t[2] * 0.62, t[3] * 1.3, t[4] * 0.5)
		burst(s.tail[1], s.tail[2], "lowpass", 1400, 280, 0.04, s.send)
		if id == "shotgun" then burst(0.03, 0.3, "bandpass", 1500, 900, 0.3); burst(0.035, 0.34, "bandpass", 1900, 1200, 0.46) -- the fore-end back, and forward
		elseif id == "rifle" then burst(0.03, 0.24, "bandpass", 2100, 1500, 0.4); burst(0.03, 0.27, "bandpass", 1700, 2300, 0.58) end -- the bolt
	end
	-- suppressed: a tight thump, the gas let go low in the throat, and the action going back and home
	function sfx.shot(id)
		local k = id == "rifle" and 1.25 or id == "smg" and 0.8 or 1
		tone(210, 72, 0.075, 0.5 * k); burst(0.09, 0.42 * k, "bandpass", 780, 300, 0, 0.12)
		burst(0.05, 0.2, "bandpass", 2300, 1300)
		burst(0.016, 0.34, "bandpass", 3400, 2600, 0.042); tone(2400, 1700, 0.02, 0.07, "sine", 0.044)
		burst(0.02, 0.3, "bandpass", 2700, 3300, 0.085)
	end
	-- one of hers has told: a dry tick for a body hit, a brighter double one for the head, a lower, final one for a kill
	function sfx.hit(kind)
		if kind == "head" then tone(3100, 2900, 0.05, 0.11, "triangle"); tone(4650, 4400, 0.06, 0.07, "sine", 0.035); burst(0.018, 0.16, "highpass", 4500, 6000)
		elseif kind == "kill" then tone(980, 520, 0.09, 0.16, "triangle"); tone(2350, 2200, 0.07, 0.1, "triangle", 0.02); burst(0.03, 0.16, "bandpass", 1900, 900)
		else tone(1750, 1300, 0.035, 0.1, "triangle"); burst(0.02, 0.12, "bandpass", 2600, 1800) end
	end
	function sfx.enemyShot() burst(0.05, 0.6, "highpass", 1500, 800); burst(0.24, 0.55, "bandpass", 520, 180, 0, 0.4); tone(100, 40, 0.14, 0.45); burst(0.8, 0.12, "lowpass", 1100, 260, 0.06, 0.4) end
	function sfx.empty() burst(0.015, 0.25, "highpass", 4200, 4200) end
	function sfx.reload() burst(0.03, 0.22, "bandpass", 2400, 2400); burst(0.05, 0.18, "bandpass", 900, 600, 0.12); burst(0.035, 0.3, "bandpass", 1900, 1900, 0.34) end
	function sfx.swing(heavy) -- the air parting, the steel singing as it goes, and the low burr of the heat in its edge
		local k = heavy and 1.35 or 1
		layer("slash", 500, 3200 / k, 0.16 * k + 0.1, 0.3); layer("steel", 1700, 5600, 0.2 * k, 0.15, 0.01); tone(260 / k, 150 / k, 0.2 * k, 0.06, "sawtooth")
	end
	function sfx.cut(heavy) -- the blade finding someone: the edge going in, the weight behind it, the steel ringing after
		local k = heavy and 1.3 or 1
		layer("lunge", 4200, 1400, 0.14, 0.42 * k); layer("wet", 520, 130, 0.16 * k + 0.05, 0.32 * k, 0.02)
		tone(2700, 2380, 0.16 * k, 0.06, "triangle", 0, 0.3); burst(0.2, 0.08, "highpass", 5200, 7500, 0.03)
		if heavy then tone(95, 42, 0.2, 0.4) end
	end
	function sfx.takedown() burst(0.07, 0.35, "bandpass", 3000, 900); layer("wet", 420, 120, 0.2, 0.4, 0.05); tone(90, 50, 0.2, 0.3, "sine", 0.05) end
	function sfx.hurt() burst(0.1, 0.45, "lowpass", 500, 150); layer("groan", 140, 70, 0.3, 0.3) end
	function sfx.drag() layer("slash", 380, 200, 0.3, 0.1) end
	function sfx.whistle() tone(1500, 2250, 0.15, 0.05); tone(2250, 1650, 0.16, 0.04, "sine", 0.16) end -- low, through the teeth: up and back down
	function sfx.ping(pitch) pitch = type(pitch) == "number" and pitch or 1; tone(2800 * pitch, 2780 * pitch, 0.13, 0.07); tone(4200 * pitch, 4170 * pitch, 0.1, 0.035, "sine", 0.03) end
	function sfx.door() burst(0.05, 0.4, "lowpass", 260, 90); burst(0.02, 0.2, "bandpass", 1800, 1800, 0.03) end
	function sfx.crash() layer("crash", 900, 120, 0.5, 0.8, 0, 0.4); burst(0.18, 0.5, "bandpass", 2600, 800); layer("glass", 3000, 6000, 0.5, 0.2, 0.08) end
	function sfx.coin() tone(2093, 2080, 0.28, 0.12); tone(3136, 3120, 0.2, 0.07, "sine", 0.01); tone(2637, 2620, 0.3, 0.08, "sine", 0.09) end
	function sfx.cash() tone(1318, 1318, 0.2, 0.12); tone(1760, 1760, 0.3, 0.12, "sine", 0.08) end
	-- what a bullet does at the far end, and what the gun leaves behind
	function sfx.ricochet(vol) vol = type(vol) == "number" and vol or 0.3; local f = 2600 + rnd() * 1800; layer("snap", f, f * 0.32, 0.22, vol * 0.5); burst(0.05, vol, "highpass", 3000, 5000) end
	function sfx.thud(vol) vol = type(vol) == "number" and vol or 0.3; burst(0.07, vol, "lowpass", 700, 180); burst(0.03, vol * 0.5, "bandpass", 2400, 1200) end
	function sfx.flesh(vol) vol = type(vol) == "number" and vol or 0.35; layer("wet", 420, 120, 0.12, vol); burst(0.05, vol * 0.5, "bandpass", 1500, 700, 0.01) end
	function sfx.glass(vol) -- a lamp put out: the pop, then bits of it on the pavement
		vol = type(vol) == "number" and vol or 0.3
		layer("glass", 4200, 7500, 0.25, vol * 0.8); burst(0.02, vol * 0.5, "bandpass", 2600, 2600)
		for i = 0, 4 do local f = 3200 + rnd() * 3600; tone(f, f * 0.98, 0.09, vol * 0.16, "sine", 0.05 + i * 0.045 + rnd() * 0.03) end
	end
	function sfx.whiz() layer("snap", 3400, 700, 0.14, 0.3) end -- one going past your head
	function sfx.casing(when, vol, pitch) -- brass on the pavement, and once more as it settles
		when = when or 0; vol = vol or 0.1; pitch = pitch or 1
		local f = (4300 + rnd() * 1500) * pitch
		tone(f, f * 0.97, 0.07, vol, "sine", when); tone(f * 1.31, f * 1.3, 0.05, vol * 0.6, "sine", when + 0.07 + rnd() * 0.05)
	end
	-- steel
	function sfx.unsheathe() layer("steel", 1800, 7500, 0.4, 0.2); tone(3900, 4100, 0.5, 0.035, "sine", 0.2) end
	function sfx.sheathe() layer("steel", 6000, 1500, 0.3, 0.14); burst(0.025, 0.25, "bandpass", 1400, 1400, 0.27) end
	function sfx.step(arg) -- a sole coming down on wet paving (the simulation says whether she is running)
		local p = G.player
		local vol = type(arg) == "number" and arg or (p and p.sneak) and 0.03 or arg and 0.11 or 0.06
		layer("step", 900 + rnd() * 120, 300, 0.09, vol * 1.6); burst(0.05, vol * 0.6, "highpass", 3200, 5200, 0.012)
		if G.splash and p then G.splash(p.x, p.y, p.z or 0, arg == true) end -- (a ring in the wet where the foot came down: see Fx)
	end
	function sfx.thunder() burst(0.18, 0.5, "bandpass", 1500, 300); layer("bang", 220, 45, 3.6, 0.7, 0.05, 1); layer("bang", 600, 90, 2.4, 0.3, 0.3, 1) end
	function sfx.chop(vol) burst(0.07, vol, "lowpass", 240, 70) end -- one beat of a rotor
	function sfx.boom(vol) vol = type(vol) == "number" and vol or 0.8; burst(0.12, vol, "bandpass", 1200, 200); layer("bang", 160, 34, 1.6, vol, 0, 1); layer("crash", 700, 90, 0.7, vol * 0.6, 0.05, 0.4) end
	function sfx.cannon(vol) vol = type(vol) == "number" and vol or 0.8; burst(0.06, vol, "highpass", 900, 300); layer("bang", 120, 30, 0.9, vol, 0, 0.8) end
	function sfx.rocket() layer("slash", 900, 2600, 0.8, 0.35); burst(0.5, 0.3, "bandpass", 700, 1800) end
	function sfx.jet() layer("bang", 90, 60, 4.2, 0.55, 0.3, 1); burst(3.8, 0.4, "bandpass", 500, 2400, 0.2); burst(1.6, 0.35, "bandpass", 2400, 600, 2.6) end
	function sfx.siren() end -- the patrol cars' own sirens carry (see update)
	-- the few musical cues: being noticed, a body found, a contract closed
	function sfx.suspicious() pluck(SCALE[6], 0.1, 0.5); pluck(SCALE[7], 0.1, 0.7, 0.12) end
	function sfx.alert() pluck(SCALE[9], 0.2, 0.5, 0, "sawtooth"); pluck(SCALE[7], 0.2, 0.5, 0.11, "sawtooth"); pluck(SCALE[2], 0.24, 1.2, 0.22, "sawtooth") end
	function sfx.body() pluck(SCALE[2], 0.2, 1.4, 0, "sawtooth"); pluck(SCALE[1], 0.2, 1.6, 0.25, "sawtooth") end
	function sfx.target() for n, i in { 1, 3, 4, 6 } do pluck(SCALE[i], 0.2, 2.2, (n - 1) * 0.16) end end
	function sfx.win() for n, i in { 1, 3, 4, 6, 8, 9 } do pluck(SCALE[i], 0.2, 2.4, (n - 1) * 0.14) end end
	function sfx.lose() for n, i in { 6, 5, 2, 1 } do pluck(SCALE[i] / 2, 0.22, 2.2, (n - 1) * 0.28) end end
	setmetatable(sfx, { __index = function() return function() end end }) -- (anything not listed is silent)
	G.sfx = sfx

	-- ---------------------------------------------------------------- loops that run all the time
	local loops = nil
	local function loop(name, hz, eq)
		local s = Instance.new("Sound"); s.Name = "loop_" .. name; s.SoundId = SAMPLES[name][1]; s.Looped = true; s.Volume = 0; s.PlaybackSpeed = speed(name, hz)
		s.SoundGroup = master
		if eq then local e = Instance.new("EqualizerSoundEffect"); e.LowGain = eq[1]; e.MidGain = eq[2]; e.HighGain = eq[3]; e.Parent = s end
		s.Parent = SoundService
		return { s = s, name = name, vol = 0, hz = hz, on = false }
	end
	local function build()
		loops = {
			rain = loop("air", 1800, { -14, -2, 4 }), patter = loop("air", 3600, { -30, -10, 6 }), -- the rain itself, and it hitting things nearby
			hum = loop("air", 260, { 8, -16, -40 }),                                                -- a city at night, far off
			traffic = loop("whoosh", 420, { -4, 0, -10 }),                                         -- tyres on wet tarmac going past
			tyres = loop("air", 1500, { -10, 2, -4 }),                                             -- your own
			e1 = loop("whoosh", 200, { 6, -6, -30 }), e2 = loop("bass", 100, { 8, -10, -40 }),     -- the engine: its note, and the octave under it
			sir = loop("ping", 960, { -20, 4, -6 }),                                               -- the two-tone of a patrol car
		}
	end
	local function to(L, v, dt, k) -- (setTargetAtTime: ease towards a level)
		L.vol += (v * 2.2 - L.vol) * (1 - math.exp(-dt / (k or 0.12)))
		local on = L.vol > 0.003
		if on ~= L.on then L.on = on; L.s.Playing = on end
		L.s.Volume = on and L.vol or 0
	end
	local function pitch(L, hz, dt, k)
		L.hz += (hz - L.hz) * (1 - math.exp(-dt / (k or 0.12)))
		L.s.PlaybackSpeed = speed(L.name, L.hz)
	end
	local blade = nil -- whether her sword was out, to hear it drawn and put away
	-- Called every frame: set the level of each loop from what is going on around the player. `on`: the game is being played
	-- (or she has just died), not paused or behind a menu.
	local function update(dt, on)
		runLayers(dt)
		if not loops then build() end
		local p, L = G.player, loops
		master.Volume = muted and 0 or MASTER
		if not p or not on or muted then
			for k, l in L do to(l, (k == "rain" and not muted) and 0.03 or 0, dt) end
			return
		end
		local inside, car = G.underRoof(p.x, p.y, p.z or 0), p.car
		to(L.rain, inside and 0.035 or car and 0.06 or 0.1, dt); to(L.patter, inside and 0.004 or car and 0.05 or 0.03 + 0.012 * math.sin(G.time * 0.7), dt)
		to(L.hum, 0.5 * 0.4, dt) -- (the original's hum is filtered almost to nothing; this sample is not, so it is turned down)
		local near, siren = 0, 0 -- traffic within earshot, and the nearest siren
		for _, c in G.cars do
			local d = G.hypot(c.x - p.x, c.y - p.y)
			if c ~= car and math.abs(c.speed) > 20 and d < 420 then near += (1 - d / 420) * math.min(1, math.abs(c.speed) / 110) end
			if c.siren and d < 1300 then siren = math.max(siren, 1 - d / 1300) end
		end
		to(L.traffic, math.min(0.2, near * 0.07), dt); pitch(L.traffic, 380 + math.min(4, near) * 60, dt)
		local sp, alive = car and math.abs(car.speed) or 0, car ~= nil and car.hp > 0
		to(L.e1, alive and 0.07 + math.min(0.1, sp / 2600) or 0, dt); to(L.e2, alive and 0.06 or 0, dt)
		pitch(L.e1, (46 + sp * 0.42) * 4, dt, 0.08); pitch(L.e2, (23 + sp * 0.21) * 4, dt, 0.08)
		to(L.tyres, car and math.min(0.12, sp / 2400) or 0, dt)
		to(L.sir, siren * siren * 0.08, dt); pitch(L.sir, math.sin(G.time * 5.2) > 0 and 960 or 770, dt, 0.03)
		-- steel: heard as the sword comes out, and as it goes home
		local w = G.WEAPONS[p.cur]
		local out = not p.dead and not car and p.armed == true and w ~= nil and w.melee == true
		if blade ~= nil and out ~= blade then if out then sfx.unsheathe() else sfx.sheathe() end end
		blade = out
	end

	G.audio = {
		update = update,
		toggleMute = function() muted = not muted; G.muted = muted; return muted end,
		muted = function() return muted end,
		samples = SAMPLES,
	}
end
