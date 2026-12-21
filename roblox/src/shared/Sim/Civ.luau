--!nolint
-- Civilians (pedestrians, witnesses) and the police heat system. Ported from js/civ.js.
return function(G)
	local TS, T = G.TS, G.T
	local floor, cos, sin, atan2, abs, random = math.floor, math.cos, math.sin, math.atan2, math.abs, math.random
	local hypot, dist = G.hypot, G.dist
	local CIV_N, D4 = 70, { { 1, 0 }, { -1, 0 }, { 0, 1 }, { 0, -1 } }
	-- Coordinate outerwear with hair and trim.
	local SHIRTS = {
		entropism = { "#434838", "#35373e", "#594937", "#292d37" },
		kitsch = { "#ef1864", "#d6eb19", "#07babc", "#ff5541", "#b828da" },
		neokitsch = { "#101017", "#211928", "#151b29", "#221924" },
	}
	local HAIR = {
		entropism = { "#121218", "#221814", "#665442", "#4a2e1e" },
		kitsch = { "#ff2a78", "#00e8ec", "#dcfe23", "#ff6247", "#9642ff" },
		neokitsch = { "#c8d0dc", "#181526", "#dba941", "#edeaff" },
	}
	local function sample(list) return list[floor(random() * #list) + 1] end

	-- A random pedestrian tile out of sight of the player (but not too far away).
	local function spawnTile()
		local p = G.player
		for _ = 1, 400 do
			local tx, ty = floor(random() * G.MW), floor(random() * G.MH)
			if G.civTile(tx, ty) then
				local x, y = (tx + 0.5) * TS, (ty + 0.5) * TS
				local dx, dy = abs(x - p.x), abs(y - p.y)
				if (dx > 580 or dy > 390) and dx < 1000 and dy < 800 then return { x = x, y = y } end
			end
		end
		return nil
	end
	local function freshCiv(n, pos)
		pos = G.npcSpot(pos)
		-- whoever this was has gone off down the road, and is a witness still: only not one she can find. (Or was dead, and still is.)
		do local i = G.indexOf(G.witnesses, n); if i then G.witnesses[i] = n.dead and { dead = true } or { away = true } end end
		local tier = sample({ "entropism", "entropism", "kitsch", "kitsch", "neokitsch" })
		local d = D4[floor(random() * 4) + 1]
		local fresh = G.makeNpc("civ", pos.x, pos.y, {
			r = 8, state = "walk", dx = d[1], dy = d[2], tx = pos.x, ty = pos.y, speed = 26 + random() * 10,
			offx = (random() - 0.5) * 16, offy = (random() - 0.5) * 16, panicT = 0, calmT = 0, scanT = random(), threat = nil, call = nil,
			look = { tier = tier, shirt = sample(SHIRTS[tier]), hair = sample(HAIR[tier]) },
		})
		table.clear(n)
		for k, v in fresh do n[k] = v end
		n.uid = (G.uidN or 0) + 1; G.uidN = n.uid -- (a new person: the client gives them a new figure)
		return n
	end
	function G.addCiv(pos) local n = freshCiv({}, pos); table.insert(G.npcs, n); return n end
	function G.spawnCivs()
		for _ = 1, CIV_N do
			local pos = nil
			for _ = 1, 200 do -- initial placement: anywhere near the start, even on screen
				local tx, ty = floor(G.player.x / TS + (random() - 0.5) * 60), floor(G.player.y / TS + (random() - 0.5) * 46)
				if G.civTile(tx, ty) then pos = { x = (tx + 0.5) * TS, y = (ty + 0.5) * TS }; break end
			end
			if pos then table.insert(G.npcs, freshCiv({}, pos)) end
		end
	end

	local function pickNext(n)
		local tx, ty = floor(n.x / TS), floor(n.y / TS)
		local opts, straight = {}, nil
		for _, d in D4 do
			if not (d[1] == -n.dx and d[2] == -n.dy) and G.civTile(tx + d[1], ty + d[2]) then
				opts[#opts + 1] = d
				if d[1] == n.dx and d[2] == n.dy then straight = d end
			end
		end
		local c = (straight and random() < 0.85) and straight or opts[floor(random() * #opts) + 1]
		if not c then c = G.civTile(tx - n.dx, ty - n.dy) and { -n.dx, -n.dy } or { 0, 0 } end
		n.dx = c[1]; n.dy = c[2]
		local dest = G.npcSpot({ x = (tx + c[1] + 0.5) * TS + n.offx, y = (ty + c[2] + 0.5) * TS + n.offy })
		n.tx = dest.x; n.ty = dest.y
	end

	-- Someone runs from (x, y). witness: what, if anything, they will ring the police about (n.call, and n.panicT until they
	-- get through). {min, add}: they saw her do it and will say so. 'anon': they saw or heard something and not who did it,
	-- and can only say where. Nothing: they just run. (true is {1, 1}.)
	function G.panic(n, x, y, witness)
		if n.dead then return end
		if n.state ~= "flee" then n.bark = "!"; n.barkT = 1.2; n.calmT = 8 + random() * 4 end
		n.state = "flee"; n.threat = { x = x, y = y }; n.path = nil
		if not witness then return end
		if witness == true then witness = { 1, 1 } end
		if n.panicT <= 0 then n.panicT = 2.2 + random() * 1.2; n.call = witness -- seconds until they get through to the police
		elseif type(witness) == "table" and not (type(n.call) == "table" and n.call[1] >= witness[1]) then n.call = witness end -- on the telephone already, and now with more to say
	end
	-- An unsuppressed gunshot: everyone in earshot runs, and somebody calls it in — one who can see her with the gun in her
	-- hand, if anyone can, and then it is her they describe. If nobody can, all the police hear is where the shots were.
	function G.gunshotHeard(x, y, r)
		local caller, saw = nil, false
		for _, n in table.clone(G.npcs) do
			if not n.dead and hypot(n.x - x, n.y - y) <= r then
				if n.kind == "civ" then
					local k = G.identifies(n)
					if not caller or (k and not saw) then caller = n; saw = k end
					G.panic(n, x, y)
				elseif n.kind == "cop" and n.post and G.heat < 1 and G.identifies(n) then
					G.report(1, 0, x, y, n)
				end
			end
		end
		if caller then G.panic(caller, x, y, saw and { 1, 1 } or "anon") end
	end

	-- About to step off the kerb onto a crossing: wait if the traffic across it has the green.
	local function kerb(n)
		local tx, ty = floor(n.tx / TS), floor(n.ty / TS)
		if G.tile(tx, ty) ~= T.CROSS or G.tile(floor(n.x / TS), floor(n.y / TS)) == T.CROSS then return false end
		local ax, sy
		for _, a in G.AX do if tx >= a - 1 and tx <= a + 4 then ax = a; break end end
		for _, a in G.SY do if ty >= a - 1 and ty <= a + 4 then sy = a; break end end
		if not ax or not sy then return false end
		local s = G.signal(ax, sy)
		if ty == sy - 1 or ty == sy + 4 then return s.ns ~= "r" end -- crossing the avenue stops north–south traffic
		return s.ew ~= "r"
	end
	function G.updateCiv(n, dt)
		if (n.stunT or 0) > 0 then n.stunT -= dt; return end
		local p = G.player
		n.barkT = math.max(0, n.barkT - dt)
		if n.state == "walk" then
			n.scanT -= dt
			if n.scanT <= 0 then -- notice bodies lying in the open
				n.scanT = 0.4
				if (p.armed or p.drag) and not p.car and not p.inBush and not p.dead and not (G.magic.veil > 0) and (p.z or 0) < 30 and dist(n, p) < 105 and G.los(n.x, n.y, p.x, p.y) then
					G.panic(n, p.x, p.y, p.drag ~= nil or random() < 0.3) -- a drawn weapon clears the pavement, and some will ring the police; a body by the arms, and they all will
					return
				end
				for _, b in G.bodies do
					if not (b.found or b.hidden or b == p.drag or dist(b, n) > 130 or dist(b, n) > G.bodyRange(b) or not G.los(n.x, n.y, b.x, b.y)) then
						local caught = G.overBody(n, b) -- a body is a body: it is hers only if she is standing over it
						b.found = true; G.stats.bodies += 1
						G.msg(caught and "A passer-by found a body, and you beside it." or "A passer-by found a body.")
						G.panic(n, b.x, b.y, caught and { 1, 1 } or "anon")
						return
					end
				end
			end
			local dx, dy = n.tx - n.x, n.ty - n.y
			local d, step = hypot(dx, dy), n.speed * dt * G.HS
			if d <= step + 0.5 then pickNext(n)
			elseif not kerb(n) then
				G.npcStep(n, (dx / d) * step, (dy / d) * step); n.ang = G.turnTo(n.ang, atan2(dy, dx), 6 * dt); n.walking = true
			end
		elseif n.state == "flee" then
			n.calmT -= dt
			if n.panicT > 0 then
				n.panicT -= dt
				if n.panicT <= 0 then -- through to the police: with her description, or with nothing but an address
					local c = n.call; n.call = nil; n.bark = "110"; n.barkT = 1.6
					if type(c) == "table" then G.report(c[1], c[2], n.threat.x, n.threat.y, n) else G.tipOff(n.threat.x, n.threat.y) end
				end
			end
			local away = atan2(n.y - n.threat.y, n.x - n.threat.x)
			for _, o in { 0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9 } do -- steer away from the threat, sliding round obstacles
				local a = away + o
				if G.free(n.x + cos(a) * 14, n.y + sin(a) * 14, n.r) then
					G.npcStep(n, cos(a) * 125 * G.HS * dt, sin(a) * 125 * G.HS * dt); n.ang = G.turnTo(n.ang, a, 10 * dt); n.walking = true; n.running = true
					break
				end
			end
			if n.calmT <= 0 then -- calm down and find the pavement again
				n.state = "return"; n.path = nil; n.running = false
				local tx, ty = floor(n.x / TS), floor(n.y / TS)
				local found = false
				for r = 0, 11 do
					for oy = -r, r do
						for ox = -r, r do
							if G.civTile(tx + ox, ty + oy) then G.npcGoTo(n, (tx + ox + 0.5) * TS, (ty + oy + 0.5) * TS, 1500); found = true; break end
						end
						if found then break end
					end
					if found then break end
				end
			end
		elseif n.state == "return" then
			if G.npcFollow(n, dt, n.speed) then n.state = "walk"; n.tx = n.x; n.ty = n.y end
		end
	end

	-- ---------------------------------------------------------------- heat
	G.heat = 0
	G.police = { target = { x = 0, y = 0 }, unseenT = 0, spawnT = 0 }
	local function evadeLimit() return 14 + G.heat * 3 end
	function G.evadeFrac() return math.min(1, G.police.unseenT / evadeLimit()) end

	-- Raise heat to at least `min`, or by `add` if it is already there. who: the witness whose word it is — heat lasts only
	-- as long as somebody who saw her is alive to say so (G.updatePolice).
	function G.report(minHeat, add, x, y, who)
		local before = G.heat
		if who then G.witness(who)
		else
			local away = false
			for _, w in G.witnesses do if w.away then away = true; break end end
			if not away then table.insert(G.witnesses, { away = true }) end
		end
		if add ~= 0 then -- several calls about one crime count once
			if G.time - (G.police.lastAdd or -99) < 6 then add = 0 else G.police.lastAdd = G.time end
		end
		G.heat = math.max(G.heat, math.min(5, math.max(minHeat, G.heat + add))) -- (five at most by anybody's word: the sixth is earned)
		G.police.target = { x = x, y = y }; G.police.unseenT = 0
		if before == 0 then G.msg("The police have been called."); G.sfx.siren(); G.police.spawnT = 1.5 end
		if before == 1 and G.heat >= 2 then G.msg("They have stopped asking. Officers will shoot.", 4) end
		if before < 3 and G.heat >= 3 then G.msg("特殊部隊  —  SWAT is on its way: armoured, and better shots.", 5); G.police.spawnT = math.min(G.police.spawnT, 2) end
		if before < 4 and G.heat >= 4 then G.msg("Every unit in the city is on you, and the helicopters have guns.", 5) end
		if before < 5 and G.heat >= 5 then G.msg("射殺命令  —  Shoot on sight. Nobody walks away from this.", 6) end
		if G.heat > G.stats.maxHeat then G.stats.maxHeat = G.heat end
	end
	function G.clearHeat(quiet)
		if G.heat > 0 and not quiet then G.msg("You lost them.") end
		G.heat = 0; G.police.unseenT = 0; G.police.fiveT = 0; G.police.chaseT = 0; table.clear(G.witnesses)
	end
	-- A call with no name in it: somebody heard shots, or found a body, and could not say who. Nobody is wanted for it. The
	-- police come and look all the same, and whoever they then see with a weapon out, or standing over the body, they have
	-- seen for themselves.
	function G.tipOff(x, y)
		local P = G.police
		if G.heat > 0 or G.time - (P.tipAt or -99) < 20 then return end
		P.tipAt = G.time; G.msg("Someone rang the police. Nobody saw who did it.", 4)
		local near = false
		for _, n in G.npcs do
			if n.kind == "cop" and not n.dead and not ((n.stunT or 0) > 0) and n.state ~= "leave" and hypot(n.x - x, n.y - y) < 700 then G.npcSearch(n, x, y, 10); near = true end
		end
		if not near then
			for _, c in G.cars do if c.mode == "police" then return end end
			G.spawnPoliceCar({ x = x, y = y })
		end
	end
	-- How many people the police have this from who are still alive, and whether any of them is out of reach (HUD).
	function G.witnessCount()
		local n, away = 0, false
		for _, w in G.witnesses do
			if not w.dead then if w.away or w.gone then away = true else n += 1 end end
		end
		return n, away
	end

	local tick = 0
	function G.updatePolice(dt)
		local P, p = G.police, G.player
		if G.heat > 0 then
			P.unseenT += dt
			if #G.witnesses == 0 then table.insert(G.witnesses, { away = true }) end -- heat out of a save: whoever it came from is not in this world to be found
			local told = false
			for _, w in G.witnesses do if not w.dead then told = true; break end end
			if not told then for _, c in G.cars do if c.mode == "police" and c.saw and c.cops > 0 then told = true; break end end end -- (officers still in their car have seen her too)
			if not told then for _, H in G.helis do if H.saw and not H.down then told = true; break end end end -- (and so has a crew overhead)
			if not told then for _, T in G.tanks do if T.sees then told = true; break end end end
			if not told then G.msg("No one is left who saw you. The police have nothing.", 5); G.clearHeat(true)
			elseif P.unseenT > evadeLimit() then G.clearHeat()
			else
				P.spawnT -= dt
				local cops = 0
				for _, n in G.npcs do if n.kind == "cop" and not n.dead and not n.post then cops += 1 end end
				for _, c in G.cars do if c.mode == "police" then cops += 2 end end
				-- One star is a single car come to take her in. Two, and more come and they shoot. From three every other car
				-- is a SWAT van; at five all of them; at six they are army lorries.
				if P.spawnT <= 0 and cops < ({ 2, 6, 10, 14, 20, 26 })[G.heat] then
					P.spawnT = math.max(1.6, 7 - G.heat * 1.1)
					P.vans = (P.vans or 0) + 1
					G.spawnPoliceCar(nil, G.heat >= 3 and (G.heat >= 5 or P.vans % 2 == 0), G.heat >= 6)
				end
				-- A minute of five stars and still alive: the police hand it to the army.
				if G.heat == 5 then
					P.fiveT = (P.fiveT or 0) + dt
					if P.fiveT >= 60 then
						G.heat = 6; G.heatBreak = G.time; P.spawnT = 1; G.stats.maxHeat = 6
						G.banner = { title = "戒厳令  MARTIAL LAW", sub = "The police have handed you to the army. Tanks, jets, gunships. Run.", t = 7 }
						G.sfx.siren(); G.sfx.thunder()
					end
				end
			end
		end
		G.updateAir(dt)
		-- population upkeep, once a second: move far-away pedestrians near the player, clear distant bodies
		tick -= dt
		if tick > 0 then return end
		tick = 1
		local any = false
		for _, n in G.npcs do
			local d = dist(n, p)
			if n.kind == "civ" and d > 1150 and n.state ~= "flee" and n ~= p.drag then
				local pos = spawnTile()
				if pos then
					if n.dead then local i = G.indexOf(G.bodies, n); if i then table.remove(G.bodies, i) end end
					freshCiv(n, pos)
				end
			elseif (n.dead or n.stray) and n.kind ~= "civ" and n.kind ~= "target" and d > 1500 and n ~= p.drag then
				n.gone = true; any = true -- the fallen, and men left over from a finished job
			end
		end
		if any then
			G.bodies = G.filter(G.bodies, function(b) return not b.gone end)
			G.npcs = G.filter(G.npcs, function(n) return not n.gone end)
		end
	end
end
