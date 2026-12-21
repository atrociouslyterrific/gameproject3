--!nolint
-- Vehicles: parked cars, left-hand traffic, driving, carjacking and police patrol cars. Ported from js/vehicles.js.
return function(G)
	local TS = G.TS
	local cos, sin, atan2, abs, random, floor = math.cos, math.sin, math.atan2, math.abs, math.random, math.floor
	local hypot, dist = G.hypot, G.dist
	local function clamp(v, a, b) return math.max(a, math.min(b, v)) end
	local function pick(a) return a[floor(random() * #a) + 1] end
	local function sign(v) return v > 0 and 1 or v < 0 and -1 or 0 end
	local TRAFFIC_N = 24
	local TYPES = {
		kei = { name = "Mame K3", len = 36, wid = 19, max = 230, acc = 230, turn = 3.0, hp = 100, cols = { "#e8c818", "#424f37", "#954627", "#c8ccd2", "#4c5866" } },
		sedan = { name = "Kurogane S80", len = 44, wid = 21, max = 280, acc = 260, turn = 2.7, hp = 130, cols = { "#181c26", "#4c5464", "#b81828", "#162c4a", "#aeb6c2" } },
		sports = { name = "Raijin R7", len = 44, wid = 21, max = 370, acc = 360, turn = 2.9, hp = 110, cols = { "#b81828", "#e8c818", "#141720", "#152866", "#127a88" } },
		taxi = { name = "Kagerō Cab", len = 44, wid = 21, max = 270, acc = 240, turn = 2.7, hp = 130, cols = { "#e8c818" } },
		truck = { name = "Kagerō Cargo", len = 42, wid = 20, max = 210, acc = 190, turn = 2.6, hp = 150, cols = { "#4b5248", "#5e646e", "#944821" } },
		police = { name = "KPD Interceptor", len = 44, wid = 21, max = 330, acc = 330, turn = 2.9, hp = 160, cols = { "#eef4fa" } },
	}
	G.CAR_TYPES = TYPES
	local function makeCar(type_, x, y, ang, mode)
		return { type = type_, t = TYPES[type_], x = x, y = y, ang = ang, speed = 0, hp = TYPES[type_].hp, mode = mode, col = pick(TYPES[type_].cols), wps = {}, stuckT = 0, creepT = 0, lights = mode ~= "parked", siren = false, cops = 0, noiseT = 0 }
	end
	local function randomType() local r = random(); return r < 0.4 and "kei" or r < 0.75 and "sedan" or r < 0.87 and "taxi" or r < 0.94 and "truck" or "sports" end

	-- ---------------------------------------------------------------- traffic rails (Japan drives on the left)
	local function lanePoint(n, d, along) return { x = n.x + d.x * along + d.y * 32, y = n.y + d.y * along - d.x * 32 } end
	local function setSegment(c, a, b)
		local L = dist(a, b)
		local d = { x = (b.x - a.x) / L, y = (b.y - a.y) / L }
		c.from = a; c.to = b
		c.wps = { lanePoint(a, d, 100), lanePoint(b, d, -100) }
	end
	local function spawnTraffic(far)
		local p = G.player
		local close = G.filter(G.nodes, function(n) return dist(n, p) < 2000 end) -- traffic lives around the player
		for _ = 1, 30 do
			local a = pick(#close > 0 and close or G.nodes)
			local nb = G.nodeNeighbors(a)
			local b = #nb > 0 and pick(nb) or nil
			if b then
				local c = makeCar(randomType(), 0, 0, 0, "traffic")
				setSegment(c, a, b)
				local u, s, e = random(), c.wps[1], c.wps[2]
				c.x = s.x + (e.x - s.x) * u; c.y = s.y + (e.y - s.y) * u; c.ang = atan2(e.y - s.y, e.x - s.x); table.remove(c.wps, 1)
				local bad = far and dist(c, p) < 800
				if not bad then for _, o in G.cars do if dist(o, c) < 70 then bad = true; break end end end
				if not bad then table.insert(G.cars, c); return end
			end
		end
	end
	function G.addCar(type_, x, y, ang) local c = makeCar(type_, x, y, ang, "parked"); table.insert(G.cars, c); return c end
	function G.spawnCars()
		G.cars = {}
		for _, s in G.parkSpots do
			table.insert(G.cars, makeCar(s.type or (random() < 0.2 and "sports" or randomType()), s.x, s.y, s.ang, "parked"))
		end
		for _ = 1, TRAFFIC_N do spawnTraffic(false) end
	end

	local function rail(c, dt, speed) -- move along c.wps; returns true when the list is exhausted
		if #c.wps == 0 then return true end
		local w = c.wps[1]
		local dx, dy = w.x - c.x, w.y - c.y
		local d = hypot(dx, dy)
		c.speed += clamp(speed - c.speed, -500 * dt, 220 * dt)
		local step = c.speed * dt
		if d <= math.max(4, step) then table.remove(c.wps, 1); return #c.wps == 0 end
		c.x += (dx / d) * step; c.y += (dy / d) * step
		c.ang = G.turnTo(c.ang, atan2(dy, dx), 4 * dt)
		return false
	end
	local function blockedAhead(c)
		local p, fx, fy = G.player, cos(c.ang), sin(c.ang)
		local nearPlayer = dist(c, p) < 900
		for _, k in { 28, 54 } do
			local x, y = c.x + fx * k, c.y + fy * k
			if not p.car and not p.dead and hypot(p.x - x, p.y - y) < 20 then return true end
			for _, o in G.cars do if o ~= c and abs(o.x - x) < 26 and abs(o.y - y) < 26 and hypot(o.x - x, o.y - y) < 26 then return true end end
			if nearPlayer then for _, n in G.npcs do if not n.dead and abs(n.x - x) < 16 and abs(n.y - y) < 16 then return true end end end
		end
		return false
	end
	-- Traffic signals. Every junction runs the same 26-second cycle from its own starting point: north–south green for 10 s,
	-- amber for 2, everything red for 1, then the same for east–west.
	local function one(ph) return ph < 10 and "g" or ph < 12 and "a" or "r" end
	function G.signal(ax, sy, t)
		local off = (bit32.bxor((ax * 73856093) % 4294967296, (sy * 19349663) % 4294967296) % 1000) / 1000
		local ph = (((t or G.time or 0) / 26 + off) % 1) * 26
		return { ns = one(ph), ew = one((ph + 13) % 26), off = off }
	end
	local function driveTraffic(c, dt)
		c.braking = false
		c.creepT -= dt
		if c.creepT <= 0 and blockedAhead(c) then
			c.speed = math.max(0, c.speed - 600 * dt); c.stuckT += dt
			if c.stuckT > 5 then c.stuckT = 0; c.creepT = 1.5 end -- nudge through a jam
			return
		end
		c.stuckT = 0
		local nd = c.to
		local dn = (nd and nd.i ~= nil and #c.wps == 1) and hypot(nd.x - c.x, nd.y - c.y) or 0
		if dn > 100 and dn < 156 then -- coming up to the stop line: wait for green
			local s = G.signal(G.AX[nd.i + 1], G.SY[nd.j + 1])
			local mine = abs(cos(c.ang)) > 0.7 and s.ew or s.ns
			if mine == "r" or (mine == "a" and dn > 122) then
				c.braking = true
				if dn < 108 then c.speed = 0 else rail(c, dt, 0) end
				return
			end
		end
		if rail(c, dt, #c.wps > 1 and 70 or 115) then
			local opts = G.filter(G.nodeNeighbors(c.to), function(n) return n ~= c.from end)
			setSegment(c, c.to, #opts > 0 and pick(opts) or c.from)
		end
	end

	-- ---------------------------------------------------------------- collisions
	local function circles(c, x, y, ang)
		local h = c.t.len / 2 - c.t.wid / 2
		local cx, cy = cos(ang) * h, sin(ang) * h
		return x + cx, y + cy, x - cx, y - cy
	end
	function G.carBlocks(x, y, r, skip) -- does a circle touch any car?
		for _, c in G.cars do
			if c ~= skip and abs(c.x - x) <= 60 and abs(c.y - y) <= 60 then
				local ax, ay, bx, by = circles(c, c.x, c.y, c.ang)
				local lim = c.t.wid / 2 + r
				if hypot(ax - x, ay - y) < lim or hypot(bx - x, by - y) < lim then return true end
			end
		end
		for _, c in G.coverSpots do -- the cars under tarpaulins are as solid as the rest
			if abs(c.x - x) <= 60 and abs(c.y - y) <= 60 then
				local cx, cy = cos(c.ang) * 11.5, sin(c.ang) * 11.5
				if hypot(c.x + cx - x, c.y + cy - y) < 10.5 + r or hypot(c.x - cx - x, c.y - cy - y) < 10.5 + r then return true end
			end
		end
		return false
	end
	local function fits(c, x, y, ang)
		local r = c.t.wid / 2 - 1
		local ax, ay, bx, by = circles(c, x, y, ang)
		if not G.free(ax, ay, r) or G.carBlocks(ax, ay, r, c) then return false end
		if not G.free(bx, by, r) or G.carBlocks(bx, by, r, c) then return false end
		return true
	end

	-- ---------------------------------------------------------------- the player's car
	local function drivePlayer(c, dt, inp)
		local t = c.t
		local thr = (c.hp > 0 and not c.bail) and -inp.my or 0
		if c.bail then -- E was pressed at speed: stand on the brakes, then get out
			c.speed -= sign(c.speed) * math.min(abs(c.speed), 620 * dt)
			if abs(c.speed) <= 60 then return G.exitCar() end
		end
		c.braking = inp.brake or (thr < 0 and c.speed > 8)
		if thr > 0 then c.speed += t.acc * dt * (c.speed < 0 and 2 or 1)
		elseif thr < 0 then c.speed -= (c.speed > 0 and t.acc * 1.8 or t.acc * 0.6) * dt end
		c.speed -= c.speed * (thr == 0 and 1.1 or 0.35) * dt
		if inp.brake then c.speed -= sign(c.speed) * math.min(abs(c.speed), 520 * dt) end
		c.speed = clamp(c.speed, -t.max * 0.35, t.max)
		local na = c.ang + inp.mx * t.turn * clamp(c.speed / 110, -1, 1) * dt * (inp.brake and 1.5 or 1)
		local nx, ny = c.x + cos(na) * c.speed * dt, c.y + sin(na) * c.speed * dt
		if fits(c, nx, ny, na) then c.x = nx; c.y = ny; c.ang = na
		elseif fits(c, nx, c.y, c.ang) then c.x = nx; c.speed *= 1 - 3 * dt
		elseif fits(c, c.x, ny, c.ang) then c.y = ny; c.speed *= 1 - 3 * dt
		else
			local impact = abs(c.speed)
			c.speed *= -0.25
			if impact > 150 then
				c.hp -= impact * 0.06; G.sfx.crash(); G.noise(c.x, c.y, 260, true)
				if c.hp <= 0 then G.msg("The engine is dead.", 2.5) end
			end
		end
		if abs(c.speed) > 70 then -- pedestrians do not survive this
			local fx, fy, bx, by = circles(c, c.x, c.y, c.ang)
			local hx, hy = c.speed > 0 and fx or bx, c.speed > 0 and fy or by
			for _, n in table.clone(G.npcs) do
				if not n.dead and hypot(n.x - hx, n.y - hy) < 16 then G.kill(n); c.speed *= 0.85 end
			end
		end
		c.noiseT -= dt
		if c.noiseT <= 0 and abs(c.speed) > 40 then c.noiseT = 0.5; G.noise(c.x, c.y, 140, true) end
	end
	function G.nearestCar(x, y, maxd)
		local best = nil
		for _, c in G.cars do
			if c.mode == "parked" or c.mode == "traffic" then
				local d = hypot(c.x - x, c.y - y)
				if d < maxd then maxd = d; best = c end
			end
		end
		return best
	end
	local function sideSpots(c)
		local out = {}
		for _, q in { { 0, 1 }, { 0, -1 }, { -1, 0 }, { 1, 0 } } do
			local f, s = q[1], q[2]
			local x = c.x + cos(c.ang) * f * (c.t.len / 2 + 14) - sin(c.ang) * s * (c.t.wid / 2 + 14)
			local y = c.y + sin(c.ang) * f * (c.t.len / 2 + 14) + cos(c.ang) * s * (c.t.wid / 2 + 14)
			if G.free(x, y, 9) then out[#out + 1] = { x = x, y = y } end
		end
		return out
	end
	function G.enterCar(c)
		local p = G.player
		if c.mode == "traffic" then -- the driver is thrown out, and will call the police
			local q = sideSpots(c)[1]
			if q then G.panic(G.addCiv(q), p.x, p.y, true) end
			G.msg("Carjacked.", 1.5)
		end
		c.mode = "player"; c.lights = true; c.temp = true; p.car = c; p.reloadT = 0; G.sfx.door()
		if c.hp <= 0 then G.msg("This one is wrecked.", 2) end
	end
	function G.exitCar() -- always possible: a moving car brakes hard first, and a boxed-in one lets you out wherever there is room
		local p, c = G.player, G.player.car
		if not c then return end
		if abs(c.speed) > 60 then c.bail = true; return end
		local q = sideSpots(c)[1]
		local r = 34
		while r < 160 and not q do
			local a = 0
			while a < 6.28 and not q do
				local x, y = c.x + cos(a) * r, c.y + sin(a) * r
				if G.free(x, y, 9) and not G.carBlocks(x, y, 9) then q = { x = x, y = y } end
				a += 0.52
			end
			r += 16
		end
		if not q then q = { x = c.x, y = c.y } end
		c.mode = "parked"; c.speed = 0; c.lights = false; c.bail = false; p.car = nil; p.x = q.x; p.y = q.y; G.sfx.door()
	end

	-- ---------------------------------------------------------------- police cars
	-- scene: sent to look at a place somebody rang about, with nobody wanted for it (G.tipOff). Otherwise they are after her.
	function G.spawnPoliceCar(scene, swat, army)
		local p = G.player
		local cands = G.filter(G.nodes, function(n) local d = dist(n, p); return d > 620 and d < 1500 end)
		local n = #cands > 0 and pick(cands) or G.farthestNode(p)
		local c = makeCar("police", n.x, n.y, 0, "police")
		if swat then c.col = army and "#3a4627" or "#0b0c10" end
		c.cops = army and 4 or swat and 3 or 2; c.swat = swat or nil; c.army = army or nil; c.siren = true; c.routeT = 0; c.temp = true; c.scene = scene
		table.insert(G.cars, c)
		return c
	end
	local function route(c, t) -- intersections toward the target, then along the last road as close as it gets
		local a, b = G.nearestNode(c.x, c.y), G.nearestNode(t.x, t.y)
		local pts = {}
		for _, n in G.nodePath(a, b) do pts[#pts + 1] = { x = n.x, y = n.y } end
		if #pts > 1 and dist(c, pts[2]) < dist(pts[1], pts[2]) then table.remove(pts, 1) end
		local best, bd = nil, dist(b, t)
		for _, nb in G.nodeNeighbors(b) do
			local vx, vy = nb.x - b.x, nb.y - b.y
			local u = clamp(((t.x - b.x) * vx + (t.y - b.y) * vy) / (vx * vx + vy * vy), 0, 0.5)
			local q = { x = b.x + vx * u, y = b.y + vy * u }
			if dist(q, t) < bd then bd = dist(q, t); best = q end
		end
		if best then pts[#pts + 1] = best end
		c.wps = pts
	end
	local function drivePolice(c, dt)
		local p, P = G.player, G.police
		local dp, hunt = dist(c, p), G.heat > 0
		if not hunt and not c.scene then c.mode = "leave"; c.siren = false; route(c, G.farthestNode(p)); return end
		if hunt then c.scene = nil end -- (whatever they were coming to look at, it is her they want now)
		local to = hunt and P.target or c.scene
		if hunt and dp < 300 and not p.inBush and G.los(c.x, c.y, p.x, p.y) then P.unseenT = 0; P.target = { x = p.x, y = p.y }; c.saw = true end -- (the men in it have seen her)
		c.routeT -= dt
		if c.routeT <= 0 then c.routeT = 1.2; route(c, to) end
		-- Where the road does not go — the old town's alleys and courtyards — a car gets as near as it can and no nearer:
		-- once it has stopped gaining for a couple of seconds, the men get out and go the rest of the way on foot.
		local left = dist(c, to)
		if not c.bestD or left < c.bestD - 15 then c.bestD = left; c.stallT = 0 else c.stallT = (c.stallT or 0) + dt end
		local done = rail(c, dt, 250) or left < 150 or (hunt and dp < 120) or (c.stallT > 2.2 and left < 1000)
		if done and (not hunt or not p.car or abs(p.car.speed) < 80 or dp > 420) then -- officers get out
			local spots = sideSpots(c)
			for i = 1, math.min(c.cops, #spots) do
				local q = spots[i]
				local cop = G.spawnCop(q.x, q.y, c.swat, c.army)
				cop.ang = atan2(to.y - q.y, to.x - q.x)
				if not hunt then G.npcSearch(cop, to.x, to.y, 10) -- to look the place over; or after her
				else cop.ang = atan2(p.y - q.y, p.x - q.x); if c.saw then G.witness(cop) end end
			end
			c.mode = "parked"; c.cops = 0; c.speed = 0; c.scene = nil
		end
	end
	function G.clearPolice()
		G.npcs = G.filter(G.npcs, function(n) return n.kind ~= "cop" or n.post or n.dead end)
		G.cars = G.filter(G.cars, function(c) return c.type ~= "police" or c == G.player.car end)
		G.clearAir()
	end

	local upkeep = 0
	function G.updateCars(dt, inp)
		local p = G.player
		for _, c in table.clone(G.cars) do
			if c.mode == "traffic" then driveTraffic(c, dt)
			elseif c.mode == "player" then drivePlayer(c, dt, inp)
			elseif c.mode == "police" then drivePolice(c, dt)
			elseif c.mode == "leave" then if rail(c, dt, 150) or dist(c, p) > 950 then c.gone = true end
			else c.speed = 0; if c.type == "police" then c.siren = G.heat > 0 end end
		end
		upkeep -= dt
		if upkeep > 0 then return end
		upkeep = 2
		for _, c in G.cars do -- abandoned cars get towed, distant traffic melts away
			if (c.mode == "parked" and c.temp and dist(c, p) > 1500 and not c.quest) or (c.mode == "traffic" and dist(c, p) > 2600) then c.gone = true end
		end
		G.cars = G.filter(G.cars, function(c) return not c.gone end)
		local k = 0
		for _, c in G.cars do if c.mode == "traffic" then k += 1 end end
		for _ = 1, math.min(5, TRAFFIC_N - k) do spawnTraffic(true) end -- top the traffic back up, a few at a time
	end
end
