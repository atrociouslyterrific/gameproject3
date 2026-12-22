--!nolint
-- AutoPlay: a scripted tour for the test place (test.project.json), so the game can be looked over in Studio without
-- anybody at the keyboard. Each scene is announced in the Output window as "[Tsubaki] scene <name>"; one whose name
-- begins "burst" is something quick, to be photographed several times in a row.
return function(T)
	local G, Cam, K = T.G, T.Cam, Enum.KeyCode
	local function scene(name, secs) warn("[Tsubaki] scene " .. name); task.wait(secs or 3) end
	local function tap(code) T.keyDown(code); T.keyUp(code) end
	G.touring = true -- (the tour goes on whatever window is in front)
	if true then -- the phone: its layout with a blade, with a gun, in a lesson, and its buttons doing what they say
		task.wait(2)
		T.start(1, nil, true)
		task.wait(2)
		_G.TsubakiFakeView = Vector2.new(workspace.CurrentCamera.ViewportSize.X, math.floor(workspace.CurrentCamera.ViewportSize.X * 390 / 844))
		G.forceTouch = true
		local p = G.player
		task.wait(1); scene("phone-lesson", 1)
		G.tutorial.on = false; G.tutorialSeen = true
		for _, id in { "hebi", "tora", "raijin" } do G.grantInk(id) end
		p.slots = { "hebi", "tora", "raijin" }
		task.wait(0.8); scene("phone-blade", 1)
		T.touch.buttons.hands.press(); T.touch.buttons.hands.release(); task.wait(0.8)
		warn("[Tsubaki] tap hands -> cur=" .. tostring(p.cur) .. " armed=" .. tostring(p.armed)); scene("phone-gun", 1)
		p.ki = 100; T.touch.buttons.slot1.press(); T.touch.buttons.slot1.release(); task.wait(0.3)
		warn("[Tsubaki] tap slot1 -> cd=" .. tostring(G.magic.cd.hebi))
		T.touch.buttons.CROUCH.press(); T.touch.buttons.CROUCH.release(); task.wait(0.5)
		warn("[Tsubaki] touch crouch -> sneak=" .. tostring(p.sneak))
		T.touch.buttons.MAP.press(); T.touch.buttons.MAP.release(); task.wait(0.8); scene("phone-map", 1)
		T.touch.buttons.MAP.press(); T.touch.buttons.MAP.release(); task.wait(0.4)
		G.report(3, 0, p.x, p.y); task.wait(4); scene("phone-heat", 1)
		warn("[Tsubaki] scene end")
		return
	end
	if false then -- people, guards, cars, weapon icons, spells, and heat all the way up
		task.wait(2)
		T.start(1, nil, true)
		task.wait(2)
		G.tutorial.on = false; G.tutorialSeen = true
		local p = G.player
		G.hurtPlayer = function() end
		local function face(n) Cam.yaw = math.atan2(n.y - p.y, n.x - p.x) end
		local function nearest(test)
			local best, bd
			for _, n in G.npcs do if not n.dead and test(n) then local d = G.hypot(n.x - p.x, n.y - p.y); if not bd or d < bd then best, bd = n, d end end end
			return best
		end
		local spot = G.nodes[40]
		p.x, p.y = spot.x + 30, spot.y + 30; Cam.yaw = 0; task.wait(1)
		-- heat: three, five, and then the army
		G.report(3, 0, p.x, p.y)
		for i = 1, 2 do for _ = 1, 28 do task.wait(0.25); G.police.unseenT = 0; G.police.target = { x = p.x, y = p.y } end; scene("three" .. i, 0.8) end
		G.report(5, 0, p.x, p.y)
		for i = 1, 2 do
			for _ = 1, 40 do task.wait(0.25); G.police.unseenT = 0; G.police.target = { x = p.x, y = p.y } end
			local h = G.helis[1]; if h then Cam.yaw = math.atan2(h.y - p.y, h.x - p.x) end; task.wait(0.3); scene("five" .. i, 0.8)
		end
		G.police.fiveT = 59.2; task.wait(0.9); scene("burst-break", 1.6)
		for i = 1, 5 do
			for _ = 1, 22 do task.wait(0.25); G.police.unseenT = 0; G.police.target = { x = p.x, y = p.y } end
			local t = G.tanks[1]
			if t and i % 2 == 0 then Cam.yaw = math.atan2(t.y - p.y, t.x - p.x) end
			scene("burst-six" .. i, 1.2)
		end
		warn(string.format("[Tsubaki] heat=%d helis=%d tanks=%d jets=%d strikes=%d booms=%d", G.heat, #G.helis, #G.tanks, #G.jets, #G.strikes, #G.booms))
		local army = 0; for _, n in G.npcs do if n.army then army += 1 end end
		warn("[Tsubaki] soldiers " .. army)
		-- a tank, held close to be looked at
		local t = G.tanks[1]
		if t then p.x, p.y = t.x - 150, t.y + 40; face(t); task.wait(1.2); face(t); scene("tank", 1) end
		warn("[Tsubaki] scene end")
		return
	end
	if false then -- heat, marksmen, the fixer, the icons and the markers
		task.wait(2)
		T.start(1, nil, true)
		task.wait(2)
		G.tutorial.on = false; G.tutorialSeen = true
		local p = G.player
		local function hold() p.hp = 100 end
		-- the tattoo emblems: all five slots filled, then the other seven
		for _, id in { "hebi", "kitsune", "tsuru", "koi", "kage", "tora", "raijin", "fujin", "tengu", "kodama", "ryu", "hoo" } do G.grantInk(id) end
		p.slots = { "hebi", "kitsune", "tsuru", "koi", "kage" }; p.ki = 100; scene("icons-a", 1.2)
		p.slots = { "tora", "raijin", "fujin", "tengu", "ryu" }; scene("icons-b", 1.2)
		-- markers over the gun shop and the fixer beside it
		local f = G.pois.fixers[1]
		p.x, p.y, p.z = f.x - 260, f.y + 10, 0; Cam.yaw = 0; task.wait(2.5); scene("markers", 1.2)
		p.x, p.y = f.x - 40, f.y; task.wait(1.5); scene("fixer", 1.2)
		warn("[Tsubaki] prompt: " .. tostring(G.prompt()))
		T.keyDown(K.E); T.keyUp(K.E); task.wait(0.8); scene("hitlist", 1.2)
		T.keyDown(K.E); T.keyUp(K.E); task.wait(0.5)
		-- a hit with marksmen: go and look at one
		warn("[Tsubaki] takeHit " .. tostring(G.takeHit("hit6")))
		local q = G.active
		local sn; for _, n in q.mob do if n.sniper then sn = n; break end end
		if sn then
			p.x = sn.x + math.cos(sn.base) * 150 + math.cos(sn.base + 1.57) * 110; p.y = sn.y + math.sin(sn.base) * 150 + math.sin(sn.base + 1.57) * 110
			Cam.yaw = sn.base + 1.57 + 3.14; task.wait(2.5); hold(); scene("laser", 1.2)
			p.x = sn.x + math.cos(sn.base) * 170; p.y = sn.y + math.sin(sn.base) * 170; task.wait(1.1); hold(); scene("laser-lock", 0.8)
			warn("[Tsubaki] sniper lock=" .. tostring(sn.lock) .. " hp=" .. tostring(p.hp))
		end
		G.questFail("test"); hold()
		-- an estate marksman covering the gate path
		local es = G.contracts[5].snipers[1]
		p.x, p.y = es.x + 90, es.y + 230; Cam.yaw = -1.9; task.wait(2.5); hold(); scene("site-laser", 1.2)
		-- five stars: SWAT and the helicopter
		local s = G.nodes[40]
		local hurt = G.hurtPlayer; G.hurtPlayer = function() end -- (to be looked at, not survived)
		p.x, p.y = s.x + 30, s.y + 30; Cam.yaw = 1.57; task.wait(1)
		G.report(5, 0, p.x, p.y)
		for i = 1, 6 do
			for _ = 1, 16 do task.wait(0.25); hold() end
			G.police.unseenT = 0; G.police.target = { x = p.x, y = p.y }
			local near; for _, n in G.npcs do if n.swat and not n.dead and (not near or G.hypot(n.x - p.x, n.y - p.y) < G.hypot(near.x - p.x, near.y - p.y)) then near = n end end
			if near then Cam.yaw = math.atan2(near.y - p.y, near.x - p.x) end
			task.wait(0.4); scene("heat" .. i, 0.9)
		end
		local sw, vans = 0, 0
		for _, n in G.npcs do if n.swat then sw += 1 end end
		for _, c in G.cars do if c.swat then vans += 1 end end
		warn(string.format("[Tsubaki] heat=%d swat=%d vans=%d heli=%s sees=%s", G.heat, sw, vans, tostring(G.heli ~= nil), tostring(G.heli and G.heli.sees)))
		if G.heli then local h = G.heli
			for _, pitch in { -0.45, -0.9 } do Cam.yaw = math.atan2(h.y - p.y, h.x - p.x); Cam.pitch = pitch; hold(); task.wait(0.8); scene("heli" .. pitch, 0.9) end
			G.updateHeli = function() end -- hold her still, low and in front, to be looked at
			Cam.pitch = -0.12
			for i, a in { 0.5, 2.4 } do
				local yaw = Cam.yaw
				h.x = p.x + math.cos(yaw) * 170; h.y = p.y + math.sin(yaw) * 170; h.h = 48; h.ang = yaw + a; h.sx = p.x + math.cos(yaw) * 90; h.sy = p.y + math.sin(yaw) * 90; h.sees = false
				task.wait(1); scene("heli-low" .. i, 0.9)
			end
		end
		warn("[Tsubaki] scene end")
		return
	end
	if false then -- the lessons, each done as a player would do it; then the weapons close to; then the touch controls
		task.wait(2)
		T.start(1, nil, true)
		local function at(what) local t = G.tutorial; warn(string.format("[Tsubaki] tut %s: lesson %d on=%s", what, t.i, tostring(t.on))) end
		task.wait(2)
		-- whatever lesson is up, do what it asks, to and fro so that no wall stops her; say how long each took
		local t0, lastTitle, since = os.clock(), nil, os.clock()
		while os.clock() - t0 < 110 do
			local v = G.tutorialView()
			if not v then warn("[Tsubaki] tut over"); break end
			if v.title ~= lastTitle then
				if lastTitle then warn(string.format("[Tsubaki] tut passed '%s' in %.1fs", lastTitle, os.clock() - since)) end
				lastTitle = v.title; since = os.clock(); task.wait(1)
			end
			local stuck = os.clock() - since
			local s = G.tutorial.s
			if stuck > 14 and not v.frac then
				warn(string.format("[Tsubaki] tut STUCK on '%s': walked %.0f ran %.2f crept %.0f shadow %.2f light %.2f sneak=%s armed=%s", v.title, s.walked, s.ran, s.crept, s.shadow, G.player.light or -1, tostring(G.player.sneak), tostring(G.player.armed)))
				tap(K.I); task.wait(0.5)
			elseif v.title == "Look around" then for _ = 1, 30 do Cam.yaw += 0.06; task.wait(0.03) end
			elseif v.title == "Walk and run" then
				T.keyDown(K.W); task.wait(0.9); T.keyDown(K.LeftShift); task.wait(0.7); T.keyUp(K.LeftShift); T.keyUp(K.W)
				T.keyDown(K.S); task.wait(0.9); T.keyDown(K.LeftShift); task.wait(0.7); T.keyUp(K.LeftShift); T.keyUp(K.S)
			elseif v.title == "Crouch" then
				if not G.player.sneak then tap(K.C); task.wait(0.2) end
				T.keyDown(K.W); task.wait(1.2); T.keyUp(K.W); T.keyDown(K.S); task.wait(1.2); T.keyUp(K.S)
			elseif v.title == "Light and shadow" then if G.player.sneak then tap(K.C) end; T.keyDown(K.W); task.wait(0.8); T.keyUp(K.W); task.wait(1.4)
			elseif v.title == "Weapons" then tap(K.One); task.wait(1.6); tap(K.One); task.wait(1.8)
			elseif v.title == "Throw a coin" then T.keyDown(K.Q); task.wait(0.5); T.keyUp(K.Q); task.wait(1.6)
			elseif v.title == "Focus" then tap(K.X); task.wait(1.8)
			elseif v.title == "Map and journal" then tap(K.M); task.wait(1); tap(K.M); task.wait(1.4)
			else task.wait(1) end
		end
		-- the weapons, side on and near
		G.avatar.faceLock = Cam.yaw + 1.35
		for _, id in { "katana", "pistol", "smg", "shotgun", "rifle" } do
			local p = G.player
			p.own[id] = true; if p.ammo[id] then p.ammo[id] = 60; p.mag[id] = 8 end
			p.cur = id; p.armed = true
			scene("arm-" .. id, 1.4)
		end
		G.aiming = false; G.avatar.faceLock = nil
		-- the touch controls, as a phone would show them
		G.forceTouch = true; task.wait(0.5); scene("touch", 1)
		T.touch.buttons.CROUCH.press(); T.touch.buttons.CROUCH.release(); task.wait(0.6)
		warn("[Tsubaki] touch crouch -> sneak=" .. tostring(G.player.sneak))
		T.touch.buttons.DRAW.press(); T.touch.buttons.DRAW.release(); task.wait(0.4)
		warn("[Tsubaki] touch draw -> armed=" .. tostring(G.player.armed))
		T.touch.f = 1; task.wait(1); warn("[Tsubaki] touch stick -> moving=" .. tostring(G.player.moving)); T.touch.f = 0
		warn("[Tsubaki] scene end")
		return
	end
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
