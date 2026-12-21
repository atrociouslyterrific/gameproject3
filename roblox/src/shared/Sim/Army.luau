--!nolint
-- Army: everything that comes for her from above three stars that is not a man on foot. Helicopters (more of them the
-- hotter it is), and at the sixth level — reached only by living through a minute of the fifth — the military: tanks
-- that shell where she stands, jets that make passes over her, gunships with rockets. Also the explosions all of these
-- cause, and what happens when an officer simply gets a hand on her at one star.
return function(G)
	local cos, sin, atan2, random, floor, abs = math.cos, math.sin, math.atan2, math.random, math.floor, math.abs
	local hypot = G.hypot
	G.helis, G.tanks, G.jets, G.strikes, G.booms = {}, {}, {}, {}, {}
	local HELIS = { 0, 0, 1, 2, 4, 6 } -- how many are up, by heat
	local function turn(a, t, maxd) local d = (t - a + 3.14159265) % 6.2831853 - 3.14159265; return a + math.max(-maxd, math.min(maxd, d)) end

	-- Out of sight from the air: under a roof, in a bush, or veiled.
	local function roofed(p)
		local t = G.tileAt(p.x, p.y)
		return p.inBush or G.magic.veil > 0 or ((t == G.T.TATAMI or t == G.T.WOOD) and (p.z or 0) < 20)
	end

	-- ------------------------------------------------------------ explosions
	function G.explode(x, y, r, dmg)
		local p = G.player
		table.insert(G.booms, { x = x, y = y, r = r, t = 0, dur = 1.1 })
		G.sfx.boom(math.max(0.15, 1 - hypot(p.x - x, p.y - y) / 1400))
		local d = hypot(p.x - x, p.y - y)
		if not p.dead and d < r and (p.z or 0) < 70 then G.hurtPlayer(dmg * (1 - 0.75 * d / r)) end
		for _, n in G.npcs do -- people run from it
			if n.kind == "civ" and not n.dead and hypot(n.x - x, n.y - y) < r * 3.5 and G.panic then G.panic(n, x, y, "anon") end
		end
		for _, c in G.cars do if c ~= p.car and hypot(c.x - x, c.y - y) < r * 0.6 then c.hp = math.max(0, (c.hp or 100) - 60) end end
	end
	-- Something on its way down: a ring on the ground where it will land, then the explosion.
	function G.strike(x, y, delay, r, dmg, kind)
		table.insert(G.strikes, { x = x, y = y, t = 0, delay = delay, r = r, dmg = dmg, kind = kind or "shell" })
	end

	-- ------------------------------------------------------------ helicopters
	local function spawnHeli()
		local p, a = G.player, random() * 6.283
		local H = { x = p.x + cos(a) * 1700, y = p.y + sin(a) * 1700, h0 = 280 + random() * 150, ang = a + 3.14, orbit = a, rad = 170 + random() * 190, dir = random() < 0.5 and 1 or -1,
			cool = 0, seeT = 0, t = random() * 30, seed = random(), army = G.heat >= 6, speed = 0, bank = 0 }
		H.h = H.h0; H.sx, H.sy = H.x, H.y
		table.insert(G.helis, H)
		return H
	end
	function G.downHeli(H)
		if H.down then return end
		H.down = true; H.vz = 0; G.stats.helis = (G.stats.helis or 0) + 1
		G.msg("A helicopter is going down.", 4)
	end
	local function updateHeli(H, dt)
		local P, p = G.police, G.player
		H.t += dt
		if H.down then -- spinning, falling, and the bang at the bottom
			H.vz -= 260 * dt; H.h += H.vz * dt; H.ang += 5 * dt; H.x += cos(H.orbit) * 60 * dt; H.y += sin(H.orbit) * 60 * dt
			if H.h <= 8 then H.gone = true; G.explode(H.x, H.y, 120, 75) end
			return
		end
		H.leaving = G.heat < 3
		local gx, gy
		if H.leaving then gx = H.x + cos(H.ang) * 600; gy = H.y + sin(H.ang) * 600; H.sees = false
		else
			-- the light: straight to her while it has her, else wandering about the last place anyone saw her
			local k = H.seed * 6
			local tx, ty = P.target.x + cos(H.t * 0.6 + k) * 120 + cos(H.t * 0.23 + k * 2) * 70, P.target.y + sin(H.t * 0.47 + k) * 120 + sin(H.t * 0.31 + k * 3) * 70
			if H.sees then tx, ty = p.x, p.y end
			local dx, dy = tx - H.sx, ty - H.sy
			local l, step = hypot(dx, dy), (H.sees and 165 or 230) * dt
			if l > step then H.sx += dx / l * step; H.sy += dy / l * step else H.sx, H.sy = tx, ty end
			H.sees = not p.dead and hypot(p.x - H.sx, p.y - H.sy) < 80 and not roofed(p)
			if H.sees then
				if not H.saw then H.saw = true; if not P.lit then P.lit = true; G.msg("The searchlight has you.", 3) end end
				P.unseenT = 0; P.target = { x = p.x, y = p.y }; H.seeT += dt
				if G.heat >= 4 and H.seeT > 1 then
					H.cool -= dt
					if H.cool <= 0 then
						if H.army then -- a gunship: rockets, two at a time, where she is going to be
							H.cool = 3.2
							for i = 0, 1 do G.strike(p.x + (random() - 0.5) * 70, p.y + (random() - 0.5) * 70, 0.9 + i * 0.25, 62, 50, "rocket") end
							H.shotAt = G.time; G.sfx.rocket()
						else
							local five = G.heat >= 5
							H.cool = five and 0.38 or 0.6; G.sfx.enemyShot()
							local hit = random() < ((p.moving and not p.sneak) and (five and 0.32 or 0.2) or (five and 0.75 or 0.55))
							local ox, oy = hit and 0 or (random() - 0.5) * 60, hit and 0 or (random() - 0.5) * 60
							G.bullet(H.x, H.y, H.h - 8, p.x + ox, p.y + oy, hit and (p.z or 0) + 18 * G.HS or (p.z or 0), { wall = not hit, enemy = true })
							H.shotAt = G.time
							if hit then G.hurtPlayer(five and 10 or 7) else G.sfx.whiz() end
						end
					end
				end
			else H.seeT = 0 end
			-- round and round the light, wide and then tight, now and then coming in low over the roofs
			-- and every so often straight across the top of it, out the far side, and round again
			H.passT = (H.passT or (4 + H.seed * 10)) - dt
			if H.passT <= 0 and not H.pass then
				H.passT = 10 + random() * 9
				local pa = atan2(H.sy - H.y, H.sx - H.x) + (random() - 0.5) * 0.5
				H.pass = { x = H.sx + cos(pa) * 560, y = H.sy + sin(pa) * 560 }
			end
			if H.pass then
				gx, gy = H.pass.x, H.pass.y
				if hypot(gx - H.x, gy - H.y) < 90 then H.pass = nil; H.orbit = atan2(H.y - H.sy, H.x - H.sx) end
			else
				H.orbit += dt * (0.6 + 0.25 * H.seed) * H.dir
				local rad = H.rad * (0.75 + 0.35 * sin(H.t * 0.21 + k))
				gx, gy = H.sx + cos(H.orbit) * rad, H.sy + sin(H.orbit) * rad
			end
			H.h = H.h0 + sin(H.t * 0.33 + k) * 45 - math.max(0, sin(H.t * 0.13 + k * 2) - 0.8) * 500
			if H.h < 170 then H.h = 170 end
		end
		local dx, dy = gx - H.x, gy - H.y
		local l = hypot(dx, dy)
		local want = H.pass and 430 or math.min(380, l * 1.5 + 120)
		H.speed += math.max(-260 * dt, math.min(200 * dt, want - H.speed))
		if l > 1 then
			H.x += dx / l * H.speed * dt; H.y += dy / l * H.speed * dt
			local a0 = H.ang
			H.ang = turn(H.ang, atan2(dy, dx), 1.9 * dt)
			H.bank += (((H.ang - a0) / math.max(dt, 1e-4)) * 0.35 - H.bank) * math.min(1, dt * 3) -- she leans into her turns
		end
		if H.leaving and hypot(H.x - p.x, H.y - p.y) > 2000 then H.gone = true end
	end

	-- ------------------------------------------------------------ tanks
	local function spawnTank()
		local p = G.player
		local cands = G.filter(G.nodes, function(n) local d = hypot(n.x - p.x, n.y - p.y); return d > 700 and d < 1500 end)
		local n = #cands > 0 and cands[floor(random() * #cands) + 1] or G.farthestNode(p)
		local T = { x = n.x, y = n.y, ang = atan2(p.y - n.y, p.x - n.x), turret = 0, cool = 3.5, mg = 0, wps = {}, routeT = 0, seed = random() }
		T.turret = T.ang
		table.insert(G.tanks, T)
		return T
	end
	local function updateTank(T, dt)
		local P, p = G.police, G.player
		local d = hypot(p.x - T.x, p.y - T.y)
		T.leaving = G.heat < 6
		local sees = not T.leaving and not p.dead and d < 900 and G.los(T.x, T.y, p.x, p.y) and not (G.magic.veil > 0)
		T.sees = sees
		if sees then P.unseenT = 0; P.target = { x = p.x, y = p.y } end
		-- along the roads towards her, stopping when it has a clear shot from a sensible distance
		T.routeT -= dt
		if T.routeT <= 0 then
			T.routeT = 2
			local to = T.leaving and G.farthestNode(p) or P.target
			local a, b = G.nearestNode(T.x, T.y), G.nearestNode(to.x, to.y)
			T.wps = {}
			for _, n in G.nodePath(a, b) do T.wps[#T.wps + 1] = { x = n.x, y = n.y } end
			if #T.wps > 1 and hypot(T.wps[2].x - T.x, T.wps[2].y - T.y) < hypot(T.wps[2].x - T.wps[1].x, T.wps[2].y - T.wps[1].y) then table.remove(T.wps, 1) end
		end
		T.moving = false
		if (not sees or d > 420) and #T.wps > 0 then
			local w = T.wps[1]
			local dx, dy = w.x - T.x, w.y - T.y
			local l = hypot(dx, dy)
			if l < 10 then table.remove(T.wps, 1)
			else
				local want = atan2(dy, dx)
				T.ang = turn(T.ang, want, 1.1 * dt)
				if abs((want - T.ang + 3.14159) % 6.28318 - 3.14159) < 0.5 then T.x += cos(T.ang) * 78 * dt; T.y += sin(T.ang) * 78 * dt; T.moving = true end
			end
		end
		if T.leaving then if d > 1300 then T.gone = true end; T.turret = turn(T.turret, T.ang, dt); return end
		-- the gun
		local toP = atan2(p.y - T.y, p.x - T.x)
		T.turret = turn(T.turret, sees and toP or T.ang, 1.3 * dt)
		T.cool -= dt; T.mg -= dt
		if sees then
			local on = abs((toP - T.turret + 3.14159) % 6.28318 - 3.14159)
			if T.cool <= 0 and on < 0.07 and d > 90 then
				T.cool = 4.4; T.shotAt = G.time
				G.sfx.cannon(math.max(0.2, 1 - d / 1200))
				G.strike(p.x + (random() - 0.5) * 30, p.y + (random() - 0.5) * 30, math.max(0.35, d / 1300), 78, 72, "shell") -- (where she was when it fired: keep moving)
				T.shell = { x = p.x, y = p.y }
			end
			if T.mg <= 0 and on < 0.25 and d < 420 then -- and the machine gun beside it
				T.mg = 0.22; G.sfx.enemyShot()
				local hit = random() < ((p.moving and not p.sneak) and 0.16 or 0.5)
				local ba = toP + (hit and 0 or (random() - 0.5) * 0.3)
				G.bullet(T.x + cos(T.turret) * 30, T.y + sin(T.turret) * 30, 20, T.x + cos(ba) * d, T.y + sin(ba) * d, hit and (p.z or 0) + 18 * G.HS or 14, { wall = not hit, enemy = true })
				if hit then G.hurtPlayer(6) end
			end
		end
	end

	-- ------------------------------------------------------------ jets
	local function spawnJets()
		local P, p = G.police, G.player
		local t = roofed(p) and P.target or p
		local a = random() * 6.283
		for i = -1, 1, 2 do -- a pair, wing to wing
			local ox, oy = -sin(a) * 90 * i, cos(a) * 90 * i
			table.insert(G.jets, { x = t.x - cos(a) * 3600 + ox, y = t.y - sin(a) * 3600 + oy, ang = a, h = 520 + i * 25, t = 0, tx = t.x + ox * 0.4, ty = t.y + oy * 0.4, lead = i > 0 })
		end
		G.sfx.jet()
	end
	local function updateJet(J, dt)
		J.t += dt
		J.x += cos(J.ang) * 1700 * dt; J.y += sin(J.ang) * 1700 * dt
		local along = (J.tx - J.x) * cos(J.ang) + (J.ty - J.y) * sin(J.ang)
		if not J.fired and along < 1500 then -- missiles away, well short: they land as the jets go over
			J.fired = true
			local p = G.player
			local q = (J.lead and not p.dead and not (G.magic.veil > 0)) and p or { x = J.tx, y = J.ty }
			G.strike(q.x + (random() - 0.5) * 50, q.y + (random() - 0.5) * 50, 1.15, 100, 92, "missile")
			if J.lead then G.strike(q.x + cos(J.ang) * 110, q.y + sin(J.ang) * 110, 1.4, 100, 92, "missile") end
		end
		if J.t > 4.6 then J.gone = true end
	end

	-- ------------------------------------------------------------ all of it, every frame (from G.updatePolice)
	function G.updateAir(dt)
		local P, p = G.police, G.player
		-- helicopters: one more every so often until there are as many as this heat calls for
		local up = 0
		for _, H in G.helis do if not H.down and not H.leaving then up += 1 end end
		P.heliT = (P.heliT or 0) - dt
		local cap = HELIS[math.max(1, math.min(6, G.heat))] or 0
		if G.heat >= 3 and up < cap and P.heliT <= 0 then
			P.heliT = up == 0 and 9 or 13
			spawnHeli()
			if not P.heliSaid then P.heliSaid = true; G.msg("ヘリ  —  A police helicopter is up. Stay out of its light.", 5) end
		end
		for _, H in G.helis do updateHeli(H, dt) end
		-- the military
		if G.heat >= 6 then
			P.tankT = (P.tankT or 4) - dt
			if P.tankT <= 0 and #G.tanks < 3 then P.tankT = 16; spawnTank(); if #G.tanks == 1 then G.msg("戦車  —  Tanks. Do not be where the ring is when the shell lands.", 6) end end
			P.jetT = (P.jetT or 9) - dt
			if P.jetT <= 0 then P.jetT = 10 + random() * 4; spawnJets(); if not P.jetSaid then P.jetSaid = true; G.msg("戦闘機  —  Jets. When you hear them, run.", 5) end end
		end
		for _, T in G.tanks do updateTank(T, dt) end
		for _, J in G.jets do updateJet(J, dt) end
		for _, s in G.strikes do
			s.t += dt
			if s.t >= s.delay then s.gone = true; G.explode(s.x, s.y, s.r, s.dmg) end
		end
		for _, b in G.booms do b.t += dt; if b.t >= b.dur then b.gone = true end end
		for _, key in { "helis", "tanks", "jets", "strikes", "booms" } do
			local list, any = G[key], false
			for _, o in list do if o.gone then any = true; break end end
			if any then G[key] = G.filter(list, function(o) return not o.gone end) end
		end
		G.heli = G.helis[1]
	end
	function G.clearAir()
		G.helis, G.tanks, G.jets, G.strikes, G.booms = {}, {}, {}, {}, {}
		G.heli = nil
		if G.police then G.police.heliSaid = nil; G.police.jetSaid = nil; G.police.lit = nil; G.police.tankT = nil; G.police.jetT = nil; G.police.fiveT = 0 end
	end

	-- ------------------------------------------------------------ one star: an officer who reaches her simply takes her in
	function G.busted()
		local p = G.player
		local fee = floor(p.yen * 0.15 + 0.5)
		p.yen -= fee; p.armed = false; p.drag = nil
		if G.active then G.questFail("Arrested.") end
		G.clearHeat(true); G.clearPolice(); G.resetSites()
		local s = G.pois.safehouse
		p.x, p.y, p.z, p.car = s.x, s.y, 0, nil
		G.stats.busts = (G.stats.busts or 0) + 1; G.bustedAt = G.time; G.sfx.door()
		G.banner = { title = "逮捕  BUSTED", sub = "A night in a cell and a fine of ¥" .. G.fmt(fee) .. ". They had nothing that would stick.", t = 6 }
		G.save()
	end
end
