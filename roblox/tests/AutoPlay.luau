--!nolint
-- AutoPlay: a scripted tour for the test place (test.project.json), so the game can be looked over in Studio without
-- anybody at the keyboard. Each scene is announced in the Output window as "[Tsubaki] scene <name>"; one whose name
-- begins "burst" is something quick, to be photographed several times in a row.
return function(T)
	local G, Cam, K = T.G, T.Cam, Enum.KeyCode
	local function scene(name, secs) warn("[Tsubaki] scene " .. name); task.wait(secs or 3) end
	local function tap(code) T.keyDown(code); T.keyUp(code) end
	G.touring = true -- (the tour goes on whatever window is in front)
	task.wait(2)
	T.start(1, nil, false)
	task.spawn(function() while not G.tourDie do G.player.hp = 100; task.wait(0.2) end end)
	-- out into the street, then turned three-quarters to the camera so the poses can be seen
	T.keyDown(K.W); task.wait(2.2); T.keyUp(K.W); task.wait(0.3)
	local function front(on) G.avatar.faceLock = on and (Cam.yaw + 2.5) or nil end
	front(true)
	-- every gun, held up to be looked at
	task.wait(6); G.avatar.faceLock = Cam.yaw + 1.35 -- (side on, so the gun is seen whole)
	for _, id in { "pistol", "smg", "shotgun", "rifle" } do
		local p = G.player
		p.own[id] = true; p.ammo[id] = 60; p.mag[id] = 8; p.cur = id; p.armed = true; G.aiming = true
		scene("gun-" .. id, 1.6)
	end
	G.aiming = false; G.player.cur = "pistol"
	front(true)
	tap(K.One); task.wait(0.8)
	-- each cut held still at four moments: wound up, half through, through, and riding on
	for n = 0, 2 do
		for i, t in { 0.045, 0.135 } do G.avatar.testCut = { n, t }; scene("cut" .. n .. "-" .. i, 1.4) end
	end
	G.avatar.testCut = nil; task.wait(0.8)
	front(false)
	for i = 1, 3 do warn("[Tsubaki] scene burst-live" .. i); T.attack(); task.wait(0.36); T.attack(); task.wait(0.36); T.attack(); task.wait(1.6) end
	-- stood in front of the nearest guard, to be seen and shot at
	do
		local p, best, bd = G.player, nil, 1e9
		for _, n in G.npcs do if not n.dead and n.kind == "guard" then local d = (n.x - p.x) ^ 2 + (n.y - p.y) ^ 2; if d < bd then bd = d; best = n end end end
		if best then
			p.x = best.x + math.cos(best.ang) * 80; p.y = best.y + math.sin(best.ang) * 80; p.ang = best.ang + math.pi; Cam.yaw = p.ang
			task.wait(1.2); warn("[Tsubaki] scene burst-guard"); task.wait(3)
		end
	end
	-- a real fight: put beside the nearest three people in turn, and a combo made at each
	for i = 1, 3 do
		local p, best, bd = G.player, nil, 1e9
		for _, n in G.npcs do if not n.dead then local d = (n.x - p.x) ^ 2 + (n.y - p.y) ^ 2; if d < bd then bd = d; best = n end end end
		if best then
			local a = math.atan2(p.y - best.y, p.x - best.x)
			p.x = best.x + math.cos(a) * 34; p.y = best.y + math.sin(a) * 34; p.ang = a + math.pi; Cam.yaw = p.ang
			task.wait(0.25); warn("[Tsubaki] scene burst-fight" .. i); T.attack(); task.wait(0.36); T.attack(); task.wait(0.36); T.attack(); task.wait(1.4)
		end
	end
	warn("[Tsubaki] scene end")
end
