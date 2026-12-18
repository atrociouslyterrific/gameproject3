--!nolint
-- Audio: the simulation asks for sounds by name (G.sfx.shot, G.sfx.alert, …). The web game made every one of them from
-- oscillators; Roblox cannot do that, so these are stand-ins from the handful of sounds that ship inside the Roblox client
-- (rbxasset://sounds/…). Any that a given client does not have are simply silent. Swap in your own asset ids in SOUNDS.
local SoundService = game:GetService("SoundService")

return function(G)
	local A = "rbxasset://sounds/"
	-- name = { file, volume, pitch }
	local SOUNDS = {
		step = { "action_footsteps_plastic.mp3", 0.25, 1.4 }, swing = { "swordslash.wav", 0.5, 1.1 }, cut = { "swordlunge.wav", 0.7, 1 },
		takedown = { "hit.wav", 0.6, 0.7 }, drag = { "unsheath.wav", 0.4, 1 }, empty = { "clickfast.wav", 0.6, 0.8 }, reload = { "switch.wav", 0.6, 0.8 },
		shot = { "paintball.wav", 0.35, 1.5 }, loudShot = { "Rocket shot.wav", 0.6, 2.2 }, enemyShot = { "Rocket shot.wav", 0.4, 2.6 },
		hurt = { "uuhhh.mp3", 0.6, 1.1 }, flesh = { "splat.wav", 0.5, 1.3 }, thud = { "collide.wav", 0.5, 1.2 }, ricochet = { "snap.mp3", 0.4, 1.8 },
		whiz = { "snap.mp3", 0.3, 2.4 }, glass = { "glassbreak.wav", 0.7, 1 }, crash = { "collide.wav", 0.9, 0.6 }, door = { "switch.wav", 0.6, 0.6 },
		coin = { "electronicpingshort.wav", 0.4, 1.6 }, cash = { "electronicpingshort.wav", 0.5, 1.2 }, ping = { "electronicpingshort.wav", 0.5, 1 },
		hit = { "clickfast.wav", 0.5, 1.4 }, target = { "bass.mp3", 0.6, 1 }, suspicious = { "button.wav", 0.5, 0.7 }, alert = { "bass.mp3", 0.8, 1.5 },
		body = { "bass.mp3", 0.7, 0.7 }, siren = { "bass.mp3", 0.7, 2 }, whistle = { "electronicpingshort.wav", 0.4, 2.2 }, win = { "victory.wav", 0.8, 1 },
	}
	local made = {}
	local function play(name, vol, pitch)
		local d = SOUNDS[name]
		if not d or G.muted then return end
		local s = made[name]
		if not s then
			s = Instance.new("Sound"); s.Name = name; s.SoundId = A .. d[1]; s.Parent = SoundService
			made[name] = s
		end
		s.Volume = d[2] * (vol or 1); s.PlaybackSpeed = d[3] * (pitch or 1)
		SoundService:PlayLocalSound(s)
	end
	local sfx = {}
	for name in SOUNDS do sfx[name] = function(v) play(name, type(v) == "number" and v or 1) end end
	sfx.step = function(run) play("step", run and 1 or 0.5, run and 1.1 or 0.9) end
	sfx.swing = function(heavy) play("swing", 1, heavy and 0.8 or 1) end
	sfx.cut = function(heavy) play("cut", 1, heavy and 0.8 or 1) end
	sfx.hit = function(kind) play("hit", 1, kind == "kill" and 0.7 or kind == "head" and 1.3 or 1) end
	sfx.ping = function(pitch) play("ping", 1, type(pitch) == "number" and pitch or 1) end
	local GUN = { pistol = 1, smg = 1.15, shotgun = 0.7, rifle = 0.6 }
	sfx.shot = function(id) play("shot", 1, GUN[id] or 1) end
	sfx.loudShot = function(id) play("loudShot", 1, GUN[id] or 1) end
	setmetatable(sfx, { __index = function() return function() end end }) -- (anything not listed is silent)
	G.sfx = sfx
end
