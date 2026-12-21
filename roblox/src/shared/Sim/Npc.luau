--!nolint
-- NPCs: yakuza guards, contract targets and police officers — senses, states, combat. Ported from js/npc.js.
return function(G)
	local TS, T, TAU, PI = G.TS, G.T, math.pi * 2, math.pi
	local floor, cos, sin, atan2, abs, random = math.floor, math.cos, math.sin, math.atan2, math.abs, math.random
	local hypot = G.hypot
	local function angDiff(a, b) local d = (a - b) % TAU; if d > PI then d -= TAU end; return d end
	local function turnTo(a, t, maxd) return a + math.max(-maxd, math.min(maxd, angDiff(t, a))) end
	local function dist(a, b) return hypot(a.x - b.x, a.y - b.y) end
	G.angDiff, G.turnTo, G.dist = angDiff, turnTo, dist
	G.FOV, G.VIS_LIT, G.VIS_DARK = 0.72, 225, 0.42
	local ACTIVE = 1000 -- NPCs further than this from the player are frozen

	-- NPC clearance only: lamp posts and the like, indexed by the tiles they touch.
	local furniture = {}
	function G.npcObstacle(x, y, radius)
		radius = radius or 10
		local post = { x = x, y = y, r2 = radius * radius }
		for j = floor((y - radius) / TS), floor((y + radius) / TS) do
			for i = floor((x - radius) / TS), floor((x + radius) / TS) do
				local key = j * G.MW + i
				if not furniture[key] then furniture[key] = {} end
				table.insert(furniture[key], post)
			end
		end
	end
	for _, p in G.props do
		if p.type == "lamp" or p.type == "chochin" then G.npcObstacle(p.x, p.y) end
		if p.type == "torii" then G.npcObstacle(p.x - 30, p.y, 11); G.npcObstacle(p.x + 30, p.y, 11) end
	end
	local function obstacle(x, y)
		local list = furniture[floor(y / TS) * G.MW + floor(x / TS)]
		if list then for _, p in list do if (x - p.x) ^ 2 + (y - p.y) ^ 2 < p.r2 then return p end end end
		return nil
	end
	-- Prefer the original position. A blocked tile centre gets a stable alternative.
	function G.npcSpot(point)
		local x, y = point.x, point.y
		if not obstacle(x, y) then return point end
		local tx, ty = floor(x / TS), floor(y / TS)
		local best, score = nil, math.huge
		for j = -12, 12, 4 do for i = -12, 12, 4 do
			local X, Y = (tx + 0.5) * TS + i, (ty + 0.5) * TS + j
			local d = (X - x) ^ 2 + (Y - y) ^ 2
			if d < score and G.free(X, Y, 8) and not obstacle(X, Y) then
				best = table.clone(point); best.x = X; best.y = Y; score = d
			end
		end end
		return best or point
	end
	-- A step, for someone who may have a post in the way: they go round it, keeping the length of the step, and having
	-- taken a side they keep to it until they are clear of that post.
	function G.npcStep(n, dx, dy)
		local x, y = n.x + dx, n.y + dy
		local post = obstacle(x, y)
		if not post then n.x = x; n.y = y; n._post = nil; return end
		local rx, ry = n.x - post.x, n.y - post.y
		local len = hypot(rx, ry)
		if len < 0.001 then local s = G.npcSpot({ x = n.x, y = n.y }); n.x = s.x; n.y = s.y; return end
		local k = hypot(dx, dy) / len
		local first = n._post == post and n._side or (rx * dy - ry * dx < 0 and -1 or 1)
		for _, side in { first, -first } do
			local X, Y = n.x - ry * k * side, n.y + rx * k * side
			if G.free(X, Y, n.r) and not obstacle(X, Y) then n.x = X; n.y = Y; n._post = post; n._side = side; return end
		end
	end

	function G.makeNpc(kind, x, y, o)
		local n = {
			kind = kind, x = x, y = y, r = 9, ang = random() * TAU, hp = kind == "civ" and 40 or 100, wps = nil, wi = 1, waitT = -1, path = nil,
			state = "patrol", sus = 0, seen = false, noticed = false, lastSeen = nil, timer = 0, lost = 0, aim = 0, cool = 0, repath = 0,
			dead = false, speed = 36, seed = random() * 10, spin = random() < 0.5 and 1 or -1,
			bodyAng = 0, found = false, hidden = false, flower = false, bark = "", barkT = 0, site = nil, look = "suit", loot = nil,
		}
		if o then for k, v in o do n[k] = v end end
		local s = G.npcSpot({ x = x, y = y })
		n.x, n.y = s.x, s.y
		if o and o.wps then
			n.wps = {}
			for i, w in o.wps do n.wps[i] = G.npcSpot(w) end
		end
		return n
	end

	function G.spawnWorld()
		G.npcs = {}; G.bodies = {}; G.witnesses = {}
		G.contracts = {}
		for _, def in G.siteDefs do
			local site = { def = def, done = false, alerted = false, public = def.id == "market", target = nil, paid = 0, roster = {}, snipers = {} }
			for j, gd in def.guards do
				-- the better kept a place, the better its men: a heavy in armour with a shotgun, a lieutenant with a machine pistol
				local tier = #G.contracts + 1
				local role = (tier >= 2 and j % 3 == 0) and "heavy" or (tier >= 3 and j % 4 == 1) and "elite" or nil
				local g = G.makeNpc("guard", gd.wps[1].x, gd.wps[1].y, { wps = gd.wps, site = site, speed = role == "heavy" and 30 or gd.speed or 36, role = role, hp = role == "heavy" and 190 or role == "elite" and 130 or 100 })
				table.insert(G.npcs, g); table.insert(site.roster, g)
			end
			for _, sn in def.snipers or {} do -- marksmen at the better-kept places: they stand where they are put and watch one way
				local g = G.makeSniper(sn[1], sn[2], sn[3], sn[4], { site = site })
				table.insert(G.npcs, g); table.insert(site.snipers, g)
			end
			site.target = G.makeNpc("target", def.target.wps[1].x, def.target.wps[1].y, { wps = def.target.wps, site = site, speed = 28, look = def.target.look })
			table.insert(G.npcs, site.target); table.insert(site.roster, site.target) -- everyone here, in a fixed order, for saves
			for _, g in site.snipers do table.insert(site.roster, g) end -- (after the rest, so an older save still lines up)
			table.insert(G.contracts, site)
		end
		local a, b = G.copPosts[1], G.copPosts[2]
		table.insert(G.npcs, G.makeNpc("cop", a.x, a.y, { wps = { a, b }, post = true, look = "cop" }))
		table.insert(G.npcs, G.makeNpc("cop", b.x, b.y, { wps = { b, a }, post = true, look = "cop" }))
		for i, f in G.pois.fixers do -- the people who keep the hit lists: they stand at their shops and cannot be hurt
			table.insert(G.npcs, G.makeNpc("fixer", f.x, f.y, { fixer = f, look = "fixer", ang = f.ang or 1.57, wps = { { x = f.x, y = f.y, wait = 99 } }, seed = i }))
		end
	end
	-- A marksman: stands still, sweeps a laser over an arc either side of `ang`, and shoots whoever stays in it.
	function G.makeSniper(x, y, ang, arc, o)
		local g = G.makeNpc("guard", x, y, { sniper = true, look = "sniper", base = ang, arc = arc or 0.5, lock = 0, hp = 80, wps = { { x = x, y = y, wait = 99 } } })
		g.ang = ang
		for k, v in o or {} do g[k] = v end
		return g
	end
	function G.spawnCop(x, y, swat, army)
		local c = G.makeNpc("cop", x, y, { wps = { { x = x, y = y, wait = 2 } }, look = army and "army" or swat and "swat" or "cop", speed = swat and 46 or 40, swat = swat or nil, army = army or nil, hp = army and 230 or swat and 190 or 100 })
		table.insert(G.npcs, c)
		return c
	end
	function G.resetSites()
		for _, n in G.npcs do
			if not n.dead and n.kind ~= "civ" then n.state = "patrol"; n.sus = 0; n.path = nil; n.waitT = -1; n.noticed = false end
		end
	end

	local function bark(g, s) g.bark = s; g.barkT = 1.6 end
	-- A patrol crosses the space between stops too: is this spot more than a tile from every leg of every patrol?
	local function offPatrol(x, y)
		for _, n in G.npcs do
			if not n.dead and n.kind ~= "civ" and n.wps and #n.wps > 0 then
				local a = n.wps[#n.wps]
				for _, b in n.wps do
					local dx, dy = b.x - a.x, b.y - a.y
					local den = dx * dx + dy * dy
					if den == 0 then den = 1 end
					local t = math.max(0, math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / den))
					if (x - a.x - t * dx) ^ 2 + (y - a.y - t * dy) ^ 2 < TS * TS then return false end
					a = b
				end
			end
		end
		return true
	end
	-- How far off a body is noticed from. Rechecked as lamps go out; shared between nearby observers.
	function G.bodyRange(b)
		if b.rangeAt ~= G.time then
			b.rangeAt = G.time
			b.discovery = (G.lightAt(b.x, b.y) < 0.06 and offPatrol(b.x, b.y)) and 65 or 170
		end
		return b.discovery
	end
	-- Where a body will not be found: in a bush, in the places a site sets aside, or tucked in beside a dumpster. One that is
	-- laid down on purpose (`placed`) is also hidden in deep shadow hard against a wall.
	function G.isHideSpot(x, y, placed)
		local tx, ty = floor(x / TS), floor(y / TS)
		if G.tile(tx, ty) == T.BUSH then return true end
		for _, r in G.hideRects do if tx >= r[1] and tx <= r[3] and ty >= r[2] and ty <= r[4] then return true end end
		for _, d in G.dumpsters do
			if abs(x - d.x) < d.hw + 18 and abs(y - d.y) < d.hd + 18 and G.los(x, y, d.x, d.y) then return true end
		end
		if not (placed and G.lightAt(x, y) < 0.06 and offPatrol(x, y)) then return false end
		for _, o in { { 14, 0 }, { -14, 0 }, { 0, 14 }, { 0, -14 } } do
			if G.solidAt(x + o[1], y + o[2]) and G.tileAt(x + o[1], y + o[2]) ~= T.WATER then return true end
		end
		return false
	end
	-- Police only care while you have heat; guards at public sites only care once something has happened.
	local function hostile(g)
		if g.fixer then return false end
		if g.kind == "cop" then return G.heat > 0 end
		local p = G.player
		return not (g.site and g.site.public and not g.site.alerted and not ((p.armed and not p.car) or p.drag)) -- in public they leave you be, unless you have a weapon out, or a body by the arms
	end
	G.hostile = hostile

	-- ---------------------------------------------------------------- senses
	local function playerRange(g)
		local p = G.player
		if p.car then return G.VIS_LIT end
		if p.inBush then return (p.moving and not p.sneak) and 70 or 28 end
		return (g.state == "alert" and 1.15 or 1) * G.VIS_LIT * (G.VIS_DARK + (1 - G.VIS_DARK) * p.light)
	end
	-- Cover. A parked car hides whatever is below its windows: a line of sight that crosses one lower than that is cut.
	local BELT = { kei = 15.5, sedan = 13, sports = 11.5, taxi = 13, truck = 17, police = 13 }
	local function carHides(x0, y0, h0, x1, y1, h1)
		local lx, hx, ly, hy = math.min(x0, x1) - 30, math.max(x0, x1) + 30, math.min(y0, y1) - 30, math.max(y0, y1) + 30
		local function cut(cx, cy, ang, hl, hw, top) -- the stretch of the line inside the car's outline, and how high the line is there
			local c, s = cos(ang), sin(ang)
			local ax, ay = (x0 - cx) * c + (y0 - cy) * s, -(x0 - cx) * s + (y0 - cy) * c
			local bx, by = (x1 - cx) * c + (y1 - cy) * s, -(x1 - cx) * s + (y1 - cy) * c
			local t0, t1 = 0, 1
			for _, q in { { ax, bx, hl }, { ay, by, hw } } do
				local a, d, lim = q[1], q[2] - q[1], q[3]
				if abs(d) < 1e-6 then
					if abs(a) > lim then return false end
				else
					local u, v = (-lim - a) / d, (lim - a) / d
					t0 = math.max(t0, math.min(u, v)); t1 = math.min(t1, math.max(u, v))
					if t0 >= t1 then return false end
				end
			end
			return math.min(h0 + (h1 - h0) * t0, h0 + (h1 - h0) * t1) < top
		end
		for _, c in G.cars do
			if c.x > lx and c.x < hx and c.y > ly and c.y < hy and c ~= G.player.car and cut(c.x, c.y, c.ang, c.t.len / 2, c.t.wid / 2, BELT[c.type] or 13) then return true end
		end
		for _, c in G.coverSpots do
			if c.x > lx and c.x < hx and c.y > ly and c.y < hy and cut(c.x, c.y, c.ang, 22, 10.5, 14) then return true end
		end
		return false
	end
	G.carHides = carHides
	-- What has to be seen for you to be seen: the top of your head. Crouched, it is low enough for a car or a low wall to hide.
	local EYE = 26 * G.HS
	local function headH(p) return (p.z or 0) + ((p.sneak and not p.air) and 16 or 26) * G.HS end
	G.headH = headH

	-- Torches. Away from the lamps a guard on his rounds carries one. Its beam is narrow but reaches further than he can
	-- see in the dark, so standing in it is standing in light — and from a distance it shows you where he is looking.
	G.TORCH = { r = 150, half = 0.3 }
	local function torchUpdate(g, dt)
		g.torchT = (g.torchT or 0) - dt
		if g.torchT > 0 then return end
		g.torchT = 0.4 + random() * 0.2
		local l = G.lightAt(g.x, g.y)
		g.torch = g.kind ~= "target" and g.state ~= "flee" and g.state ~= "leave" and (g.torch and l < 0.4 or (not g.torch and l < 0.22)) -- out it comes in the dark, and stays out until he is well into the light again
	end
	function G.torchAt(x, y) -- how brightly a torch is shining on this spot, 0..1
		local best = 0
		for _, g in G.npcs do
			if g.torch and not g.dead and not ((g.stunT or 0) > 0) then
				local dx, dy = x - g.x, y - g.y
				local d = hypot(dx, dy)
				if d < G.TORCH.r and d >= 1 then
					local da = abs(angDiff(atan2(dy, dx), g.ang)) / G.TORCH.half
					if da < 1 then
						local v = 0.9 * (1 - d / G.TORCH.r) ^ 0.7 * (1 - da * da)
						if v > best and G.los(g.x, g.y, x, y) then best = v end
					end
				end
			end
		end
		return best
	end

	local function seesPlayer(g, fov)
		fov = fov or G.FOV
		local p = G.player
		if p.dead then return false end
		if G.magic.veil > 0 and hypot(p.x - g.x, p.y - g.y) > 26 then return false end -- veiled: unseen unless they walk into her
		local peek = p.peek or 0
		local hh = headH(p) + 9 * G.HS * peek -- leaning up over cover to aim: the head shows, but only the head
		local dx, dy = p.x - g.x, p.y - g.y
		local d, z = hypot(dx, dy), p.z or 0
		local function los() return G.los3(g.x, g.y, EYE, p.x, p.y, hh) and (p.car ~= nil or not carHides(g.x, g.y, EYE, p.x, p.y, hh)) end
		if d < 22 and z < 30 then return los() end
		if d > playerRange(g) or (z > 34 and g.state ~= "alert" and d > 115) then return false end -- people seldom look up
		if abs(angDiff(atan2(dy, dx), g.ang)) > fov * (1 - 0.22 * peek) then return false end
		return los()
	end

	-- ---------------------------------------------------------------- witnesses
	-- Nobody can say it was her unless they saw her do it, and nobody can say it who is dead. Everything that is held against
	-- her is held by somebody: the police are after her because of the people in G.witnesses, and a site knows her because of
	-- the guards who have seen her (n.saw). Silence all of them and there is nothing left.
	local function identifies(n, round)
		return not n.dead and not ((n.stunT or 0) > 0) and seesPlayer(n, (round or n.kind == "civ") and 4 or G.FOV * 1.3)
	end
	G.identifies = identifies
	G.witnesses = {}
	function G.witness(n) if n and not G.indexOf(G.witnesses, n) then table.insert(G.witnesses, n) end end
	-- Is she standing over this body, where this person can see her? Whoever finds it then has found her with it.
	local function overBody(n, b) return dist(G.player, b) < 48 and identifies(n) end
	G.overBody = overBody
	local function seesPoint(g, x, y, range, fov)
		local dx, dy = x - g.x, y - g.y
		if hypot(dx, dy) > range then return false end
		if abs(angDiff(atan2(dy, dx), g.ang)) > (fov or G.FOV) then return false end
		return G.los(g.x, g.y, x, y)
	end
	local function seesBody(g, b) -- a body lies low: behind a car or a stack of crates it is not seen
		return seesPoint(g, b.x, b.y, 170) and dist(g, b) <= G.bodyRange(b) and G.los3(g.x, g.y, EYE, b.x, b.y, 3) and not carHides(g.x, g.y, EYE, b.x, b.y, 3)
	end
	G.seesPoint, G.playerRange = seesPoint, playerRange

	-- ---------------------------------------------------------------- movement
	local function goTo(g, x, y, limit)
		local path = G.findPath(g.x, g.y, x, y, limit)
		for i, q in path do path[i] = G.npcSpot(q) end
		g.path = path
	end
	local function follow(g, dt, speed)
		if not g.path or #g.path == 0 then return true end
		local n = g.path[1]
		local dx, dy = n.x - g.x, n.y - g.y
		local d, step = hypot(dx, dy), speed * dt * G.HS -- paces are written for the old, larger figures
		if d <= step then g.x = n.x; g.y = n.y; table.remove(g.path, 1); return #g.path == 0 end
		G.npcStep(g, (dx / d) * step, (dy / d) * step)
		g.ang = turnTo(g.ang, atan2(dy, dx), 7 * dt)
		g.walking = true
		return false
	end
	G.npcGoTo, G.npcFollow = goTo, follow
	local function patrolStep(g, dt)
		local w = g.wps[g.wi] or g.wps[1]
		if not g.path then goTo(g, w.x, w.y) end
		if follow(g, dt, g.speed) then
			if g.waitT < 0 then g.waitT = w.wait or 0 end
			g.waitT -= dt
			g.ang += sin(G.time * 1.3 + g.seed) * 0.9 * dt
			if g.waitT <= 0 then g.wi = g.wi % #g.wps + 1; g.path = nil; g.waitT = -1 end
		end
	end
	local function backToPatrol(g) g.state = "patrol"; g.path = nil; g.waitT = -1; g.sus = math.min(g.sus, 0.3); g.noticed = false end
	local function investigate(g, x, y)
		g.state = "investigate"; g.timer = 3; goTo(g, x, y)
		if not g.noticed then g.noticed = true; bark(g, "?"); G.sfx.suspicious() end
	end
	local function search(g, x, y, time) g.state = "search"; g.timer = time; g.lost = 0; goTo(g, x, y) end
	local function flee(g) g.state = "flee"; local s = g.site.def.target.safe; goTo(g, s.x, s.y) end

	local function toAlert(g)
		local p = G.player
		bark(g, "!"); g.lastSeen = { x = p.x, y = p.y }; g.saw = true -- (nobody comes to this who has not seen her: he is a witness now)
		if g.kind == "cop" then
			g.state = "alert"; g.lost = 0; g.aim = 0; g.repath = 0
			if G.heat < 1 then G.report(2, 0, p.x, p.y, g) else G.witness(g) end
			return
		end
		local already = false
		for _, o in G.npcs do if not o.dead and o.site == g.site and (o.state == "alert" or o.state == "flee") then already = true; break end end
		if not already then G.stats.alerts += 1; G.msg("You have been seen!") end
		G.sfx.alert()
		if g.site then g.site.alerted = true end
		if g.kind == "target" and g.site then flee(g) else g.state = "alert"; g.lost = 0; g.aim = 0; g.repath = 0 end
		for _, o in G.npcs do -- shout for help
			if not (o == g or o.dead or o.kind == "civ" or o.kind == "cop" or o.state == "alert" or o.state == "flee" or dist(o, g) > ((g.site and o.site == g.site) and 720 or 290)) then -- (his own side hear it on the radio, wherever they are)
				if o.kind == "target" and o.site then flee(o); bark(o, "!")
				else o.sus = math.max(o.sus, 0.8); o.lastSeen = { x = p.x, y = p.y }; search(o, p.x, p.y, 6); bark(o, "!?") end
			end
		end
	end
	G.toAlert = toAlert
	-- Saw someone fall, or was hit, or came on a body, and has no idea who did it: on his guard, and over to look.
	local function startled(g, x, y)
		bark(g, "!?"); g.sus = math.max(g.sus, 0.7)
		if g.kind == "target" and g.site then flee(g) else search(g, x, y, 8) end
	end
	G.npcSearch = search

	local function updateGuard(g, dt)
		if (g.stunT or 0) > 0 then g.stunT -= dt; g.seen = false; return end -- thrown off their feet by a spell
		local p, cop, host = G.player, g.kind == "cop", hostile(g)
		g.cool = math.max(0, g.cool - dt); g.barkT = math.max(0, g.barkT - dt)
		torchUpdate(g, dt)
		local sees, d, toP = seesPlayer(g), dist(g, p), atan2(p.y - g.y, p.x - g.x)
		g.seen = sees and host
		if cop then
			if sees and ((p.armed and not p.car) or p.drag) and G.heat < 1 then
				G.report(1, 0, p.x, p.y, g)
				G.msg(p.drag and "An officer saw you with the body." or "An officer saw your weapon.", 3)
			end
			if G.heat > 0 then
				if sees then G.police.unseenT = 0; G.police.target = { x = p.x, y = p.y }; G.witness(g) end -- (and now he has seen her himself)
				if g.state == "patrol" or g.state == "investigate" or g.state == "leave" then search(g, G.police.target.x, G.police.target.y, 5) end
			elseif g.state == "alert" or (not g.post and g.state == "patrol") then -- nobody is wanted: a man off a patrol car goes home
				g.sus = 0
				if g.post then backToPatrol(g)
				else g.state = "leave"; local n = G.farthestNode(p); goTo(g, n.x, n.y) end
			end
		end
		if sees and host then
			local closeness = 1 - math.min(1, d / playerRange(g))
			-- a weapon in the hand makes up their mind much faster; a head over a car bonnet, more slowly
			g.sus = math.min(1, g.sus + (0.7 + 1.9 * closeness) * (p.sneak and 0.8 or 1) * (g.state == "patrol" and 1 or 1.5) * (cop and 3 or 1) * ((p.armed and not p.car) and 2.2 or 1) * (1 - 0.4 * (p.peek or 0)) * dt)
			g.lastSeen = { x = p.x, y = p.y }
		elseif g.state ~= "alert" then
			g.sus = math.max(0, g.sus - 0.22 * dt)
		end

		if g.state ~= "alert" and g.state ~= "flee" and g.state ~= "leave" then -- discovering bodies
			for _, b in G.bodies do
				if not (b.found or b.hidden or b == p.drag) and seesBody(g, b) then
					local caught = overBody(g, b) -- a body is a body: it is hers only if she is standing over it
					b.found = true; G.stats.bodies += 1; G.sfx.body()
					G.msg(caught and "A body has been found, and you beside it." or "A body has been found.")
					if caught and cop then G.report(1, 1, b.x, b.y, g) end
					if caught and not cop then g.sus = 1; return toAlert(g) end
					startled(g, b.x, b.y)
				end
			end
		end

		local st = g.state
		if st == "patrol" then
			if g.sus >= 1 then return toAlert(g) end
			if g.seen and g.sus > 0.25 then
				g.ang = turnTo(g.ang, toP, 4 * dt)
				if not g.noticed then g.noticed = true; bark(g, "?"); G.sfx.suspicious() end
			elseif g.sus > 0.5 and g.lastSeen then
				investigate(g, g.lastSeen.x, g.lastSeen.y)
			else
				if g.sus < 0.05 then g.noticed = false end
				patrolStep(g, dt)
			end
		elseif st == "investigate" then
			if g.sus >= 1 then return toAlert(g) end
			if g.seen and g.sus > 0.25 then g.ang = turnTo(g.ang, toP, 4 * dt)
			elseif follow(g, dt, g.speed * 1.15) then
				g.timer -= dt; g.ang += sin(G.time * 2.2 + g.seed) * 1.8 * dt
				if g.timer <= 0 then backToPatrol(g) end
			end
		elseif st == "search" then
			if g.sus >= 1 and g.seen then return toAlert(g) end
			if follow(g, dt, g.speed * 1.6) then
				g.timer -= dt; g.ang += 1.9 * dt * g.spin
				if g.timer <= 0 then backToPatrol(g)
				elseif random() < dt * 0.45 then goTo(g, g.x + (random() - 0.5) * 220, g.y + (random() - 0.5) * 220) end
			end
		elseif st == "alert" then
			local shooting = false
			if sees then
				g.lost = 0; g.ang = turnTo(g.ang, toP, 9 * dt)
				local RANGE = g.army and 330 or g.swat and 270 or g.role == "heavy" and 150 or g.role == "elite" and 250 or 210
				local hold = cop and G.heat <= 1 and not g.swat and not ((p.armed and not p.car) or p.drag) -- one star, and nothing in her hands: he means to take her in, not to shoot her
				if hold then
					if g.barkT <= 0 then bark(g, "止まれ!") end
					G.police.chaseT = (G.police.chaseT or 0) + dt
					if d < 30 and not p.car then
						g.cuff = (g.cuff or 0) + dt
						if g.cuff > 1.3 then g.cuff = 0; return G.busted() end
					else g.cuff = math.max(0, (g.cuff or 0) - dt) end
					if G.police.chaseT > 14 then G.police.chaseT = 0; G.msg("Resisting arrest.", 3); G.report(2, 0, p.x, p.y, g) end
				elseif d < RANGE then
					shooting = true
					-- nobody stands still to be shot: they side-step as they fire, give ground to a blade, and the heavy walks in
					g.strafeT = (g.strafeT or 0) - dt
					if g.strafeT <= 0 then g.strafeT = 0.6 + random() * 0.9; g.strafe = random() < 0.25 and 0 or (random() < 0.5 and -1 or 1) end
					local back = (g.role == "heavy" and d > 70) and 0.9 or (g.role ~= "heavy" and d < 85) and -1 or 0
					local mvx, mvy = (-sin(toP) * (g.strafe or 0) * 24 + cos(toP) * back * 30) * dt, (cos(toP) * (g.strafe or 0) * 24 + sin(toP) * back * 30) * dt
					if (mvx ~= 0 or mvy ~= 0) and G.free(g.x + mvx * 6, g.y + mvy * 6, g.r) then G.npcStep(g, mvx, mvy); g.walking = true end
					g.aim += dt; g.path = nil
					if g.aim >= 0.75 and g.cool <= 0 then
						local hard = cop and (G.heat >= 4 or g.swat == true)
						g.cool = g.army and 0.42 or hard and (G.heat >= 5 and 0.55 or 0.7) or 1.25; g.aim = 0.25
						if g.role == "heavy" then g.cool = 1.5 elseif g.role == "elite" then g.burst = ((g.burst or 0) + 1) % 3; g.cool = g.burst == 0 and 1.1 or 0.15; g.aim = 0.75 end; G.sfx.enemyShot()
						local hit = random() < ((p.moving and not p.sneak) and 0.55 or 0.9)
						local miss = hit and 0 or (random() - 0.5) * 0.5
						-- the round itself: into you, or past you and into whatever is behind
						local ba = toP + miss
						local bx, by = cos(ba), sin(ba)
						local far, pz = hit and d or G.rayDist3(g.x, g.y, 22, ba, 700), p.z or 0
						G.bullet(g.x + bx * 15 * G.HS, g.y + by * 15 * G.HS, 23 * G.HS, g.x + bx * far, g.y + by * far, hit and pz + 20 * G.HS or 23 * G.HS, { wall = not hit and far < 700, enemy = true })
						table.insert(G.fx, { type = "flash", x = g.x + bx * 17 * G.HS, y = g.y + by * 17 * G.HS, h = 23 * G.HS, ang = ba, t = 0, dur = 0.06 })
						g.shotAt = G.time
						if not hit then G.sfx.whiz() end
						if hit then G.hurtPlayer(cop and (g.army and 18 or g.swat and (G.heat >= 5 and 20 or 16) or hard and 20 or 14) or (g.role == "heavy" and (d < 90 and 34 or 16) or g.role == "elite" and 8 or 18)) end
					end
				end
			else
				g.lost += dt; g.aim = math.max(0, g.aim - dt)
			end
			if not shooting then
				g.repath -= dt
				if g.repath <= 0 or not g.path then g.repath = 0.4; goTo(g, g.lastSeen.x, g.lastSeen.y) end
				if (follow(g, dt, g.role == "heavy" and 88 or 112) and not sees) or g.lost > 6 then g.sus = 0.6; search(g, g.x, g.y, 7); bark(g, "?") end
			end
		elseif st == "flee" then
			if follow(g, dt, 105) then g.ang += sin(G.time * 3 + g.seed) * 2 * dt end
		elseif st == "leave" then
			follow(g, dt, g.speed)
			if d > 760 then g.gone = true end
		end
	end

	local SNIPE = 620
	local function updateSniper(g, dt)
		if (g.stunT or 0) > 0 then g.stunT -= dt; g.laser = nil; g.seen = false; return end
		local p = G.player
		g.cool = math.max(0, g.cool - dt); g.barkT = math.max(0, g.barkT - dt)
		local d, toP = dist(g, p), atan2(p.y - g.y, p.x - g.x)
		local hh = headH(p)
		if d < 760 then
			G.tips = G.tips or {}
			if not G.tips.sniper then G.tips.sniper = true; G.msg("狙撃  —  Marksmen. Each red line is one of them looking: cross it and he has you in a second. Follow it back to him.", 7) end
		end
		local open = not p.dead and d < SNIPE and not p.inBush and not (G.magic.veil > 0) and G.los3(g.x, g.y, EYE, p.x, p.y, hh) and (p.car ~= nil or not carHides(g.x, g.y, EYE, p.x, p.y, hh))
		local on = open and abs(angDiff(toP, g.ang)) < (g.lock > 0 and 0.6 or 0.13) -- the dot has to cross her first; after that he follows
		if on then
			if g.lock == 0 then bark(g, "!"); G.sfx.suspicious() end
			g.lock += dt * (p.sneak and 0.7 or 1)
			g.ang = turnTo(g.ang, toP, 2.2 * dt)
			g.sus = 1; g.seen = true; g.lastSeen = { x = p.x, y = p.y }
			if g.lock > 0.5 then g.saw = true; if g.site then g.site.alerted = true end end
			if g.lock >= 1.3 and g.cool <= 0 and abs(angDiff(toP, g.ang)) < 0.1 then
				g.cool = 2.4; g.lock = 0.55; g.shotAt = G.time; G.sfx.enemyShot()
				local hit = random() < ((p.moving and not p.sneak) and 0.5 or 0.92)
				local ba = toP + (hit and 0 or (random() - 0.5) * 0.12)
				local bx, by = cos(ba), sin(ba)
				local far = hit and d or G.rayDist3(g.x, g.y, 22, ba, 900)
				G.bullet(g.x + bx * 15 * G.HS, g.y + by * 15 * G.HS, 23 * G.HS, g.x + bx * far, g.y + by * far, hit and (p.z or 0) + 20 * G.HS or 23 * G.HS, { wall = not hit and far < 900, enemy = true })
				table.insert(G.fx, { type = "flash", x = g.x + bx * 17 * G.HS, y = g.y + by * 17 * G.HS, h = 23 * G.HS, ang = ba, t = 0, dur = 0.06 })
				if hit then G.hurtPlayer(38) else G.sfx.whiz() end
			end
		else
			g.lock = math.max(0, g.lock - dt * 0.7); g.seen = false
			if g.lock == 0 then
				g.sus = 0
				g.ang = turnTo(g.ang, g.base + sin(G.time * 0.55 + g.seed) * g.arc, 1.1 * dt)
			end
		end
		g.state = "patrol"
		local reach = (on and g.lock > 0.15) and d or math.min(SNIPE, G.rayDist3(g.x, g.y, 22, g.ang, SNIPE))
		g.laser = { x = g.x + cos(g.ang) * reach, y = g.y + sin(g.ang) * reach, lock = math.min(1, g.lock / 1.3), on = on }
	end

	-- ---------------------------------------------------------------- noise, crimes, damage
	function G.noise(x, y, r, quiet, step)
		if not quiet then table.insert(G.fx, { type = "ring", x = x, y = y, r = r, t = 0, dur = 0.6 }) end
		for _, g in G.npcs do
			if not (g.dead or g.kind == "civ" or g.state == "alert" or g.state == "flee" or g.state == "leave")
				and not ((step and not hostile(g)) or (g.kind == "cop" and G.heat > 0)) then
				local d = hypot(g.x - x, g.y - y)
				if not (d > r or (d > r * 0.6 and not G.los(g.x, g.y, x, y))) then
					g.sus = math.max(g.sus, 0.4)
					if g.state == "search" then goTo(g, x, y); g.timer = math.max(g.timer, 4) else investigate(g, x, y) end
				end
			end
		end
	end

	-- A sound too soft to carry: the one nearest guard within r who is not already after you comes over to look.
	function G.lure(x, y, r)
		local best, bd = nil, r
		for _, g in G.npcs do
			if not (g.dead or g.kind ~= "guard" or (g.stunT or 0) > 0 or g.state == "alert" or g.state == "flee" or g.state == "leave") then
				local d = hypot(g.x - x, g.y - y)
				if d <= bd then bd = d; best = g end
			end
		end
		if best then best.sus = math.max(best.sus, 0.3); investigate(best, x, y) end
		return best
	end

	-- Something violent just happened at (x, y): who saw it? Seeing it is one thing and seeing who did it another
	-- (G.identifies). Whoever saw her do it can say so: a passer-by rings the police and describes her, a guard shouts and
	-- comes for her, an officer calls it in. Whoever only saw someone fall cannot. sev: how bad it was, as {min, add}.
	function G.crimeEvent(x, y, victim, reach, sev)
		sev = sev or { 1, 1 }
		local lit = G.lightAt(x, y) > 0.1
		for _, n in table.clone(G.npcs) do
			if not (n.dead or n == victim or n.fixer or (n.stunT or 0) > 0) then
				local d = hypot(n.x - x, n.y - y)
				if not (d > (reach or (lit and 240 or 110)) or not G.los(n.x, n.y, x, y)) then
					local knows = identifies(n)
					if n.kind == "civ" then G.panic(n, x, y, knows and sev or "anon")
					elseif not (n.state == "alert" or n.state == "flee" or abs(angDiff(atan2(y - n.y, x - n.x), n.ang)) >= G.FOV * 1.3) then
						if not knows then startled(n, x, y)
						else
							if n.kind == "cop" then G.report(math.max(2, sev[1]), 1, x, y, n) end
							n.sus = 1; toAlert(n)
						end
					end
				end
			end
		end
	end

	-- Someone is hurt. o says how, where that is known: dx, dy = the way the blow was going over the ground; heavy = a
	-- shotgun, a rifle or a hit to the head; push = how far it throws them if it kills them.
	function G.damage(n, dmg, o)
		o = o or {}
		if n.dead or n.fixer then return end
		local unaware = n.kind ~= "civ" and n.state ~= "alert" and n.state ~= "flee" and n.sus < 0.5
		local dx, dy = o.dx, o.dy
		if dx == nil then
			local l = dist(n, G.player); if l == 0 then l = 1 end
			dx = (n.x - G.player.x) / l; dy = (n.y - G.player.y) / l
		end
		n.hp -= dmg * (unaware and 2 or 1)
		table.insert(G.fx, { type = "blood", x = n.x, y = n.y, h = 20 * G.HS, t = 0, dur = 0.3 })
		if n.hp <= 0 then return G.kill(n, o.push and { push = { dx, dy, o.push } } or {}) end
		local first = n.hitAt ~= G.time; n.hitAt = G.time -- (a shotgun's pellets all land at once: that is one blow, not seven)
		n.flinchT = o.heavy and 0.42 or math.max(n.flinchT or 0, 0.28); n.flinchDir = atan2(dy, dx)
		if first then
			local s = o.heavy and 4 or 1.5
			local x, y = n.x + dx * s, n.y + dy * s
			if G.free(x, y, n.r) then n.x = x; n.y = y end
		end
		local knows = identifies(n, true) -- hurt, they look round for who did it: and she is there to be seen, or she is not
		if n.kind == "civ" then return G.panic(n, G.player.x, G.player.y, knows and { 1, 1 } or "anon") end
		if knows then
			if n.kind == "cop" and G.heat < 2 then G.report(2, 0, n.x, n.y, n) end
			n.sus = 1
			if n.state ~= "alert" and n.state ~= "flee" then toAlert(n)
			else n.saw = true; if n.site then n.site.alerted = true end; if n.kind == "cop" then G.witness(n) end end -- (already running or fighting, and only now sees who from)
		elseif n.state ~= "alert" and n.state ~= "flee" then
			local back = math.min(90, dist(n, G.player))
			startled(n, n.x - dx * back, n.y - dy * back) -- only the way it came from: he goes that way to look
		end
		if o.heavy and first then n.aim = math.max(0, (n.aim or 0) - 0.45) end -- it takes him a moment to get his gun back on her
	end

	-- Someone goes down. o.ko: choked out, not killed. They lie there like the dead (out of the fight, to be dragged, hidden
	-- and found), which is why `dead` is set as well; but nobody has died, so nothing is counted and a contract is not
	-- fulfilled by it. o.reach: how far off it could be seen from.
	function G.kill(n, o)
		o = o or {}
		if n.dead or n.fixer then return end
		n.laser = nil
		local ko = o.ko == true and n.kind ~= "target" and not n.mark -- (a contract's target, or a marked man, has to die)
		n.dead = true; n.ko = ko; n.tagged = false; n.state = "dead"; n.path = nil; n.seen = false; n.sus = 0; n.torch = false
		n.bodyAng = random() * TAU; n.deadAt = G.time; n.hidden = G.isHideSpot(n.x, n.y); n.flinchT = 0
		if o.push and not ko then -- thrown back by it — a shotgun, a rifle, a blade: they go down the way it was going and slide
			n.bodyAng = atan2(o.push[2], o.push[1]) + PI
			n.kb = { vx = o.push[1] * o.push[3] * 9, vy = o.push[2] * o.push[3] * 9 }
		end
		n.loot = { yen = math.floor((n.kind == "civ" and 300 or n.kind == "target" and 4000 or 900) * (0.5 + random()) + 0.5), ammo = n.kind ~= "civ" }
		table.insert(G.bodies, n)
		if not o.soft then G.sfx.takedown() end
		-- The dead say nothing. A passer-by on the telephone never gets through; and if this was the last one at a site who had
		-- seen her, the site has nobody to say she was there.
		if n.kind == "civ" and (n.panicT or 0) > 0 and type(n.call) == "table" then G.msg("The call never went through.", 3) end
		if n.site and n.saw and n.site.alerted then
			local someone = false
			for _, q in n.site.roster do if not q.dead and q.saw then someone = true; break end end
			if not someone then n.site.alerted = false; if not n.site.done then G.msg("Nobody left alive here has seen you.", 4) end end
		end
		if not ko then
			table.insert(G.fx, { type = "blood", x = n.x, y = n.y, h = 10, t = 0, dur = 0.5 })
			if n.kind == "target" and n.site then n.flower = true; G.contractDone(n.site)
			elseif n.kind == "guard" or n.kind == "target" then G.stats.kills += 1
			elseif n.kind == "cop" then G.stats.cops += 1 -- (and the police come after her for it if somebody saw it done: G.crimeEvent)
			else G.stats.civs += 1 end
		end
		G.crimeEvent(n.x, n.y, n, o.reach, (n.kind == "cop" and not ko) and { 3, 1 } or { 1, 1 })
	end

	function G.updateNpcs(dt)
		local p = G.player
		local gone = false
		for _, n in table.clone(G.npcs) do
			if not n.dead then
				n.walking = false
				if (n.flinchT or 0) > 0 then n.flinchT = math.max(0, n.flinchT - dt) end
				if not (dist(n, p) > ACTIVE and n.state ~= "alert" and n.state ~= "leave") then
					if n.fixer then if dist(n, p) < 150 then n.ang = turnTo(n.ang, atan2(p.y - n.y, p.x - n.x), 4 * dt) end
					elseif n.kind == "civ" then G.updateCiv(n, dt)
					elseif n.sniper then updateSniper(n, dt)
					else updateGuard(n, dt) end
					if n.gone then gone = true end
				end
			end
		end
		if gone then G.npcs = G.filter(G.npcs, function(n) return not n.gone end) end
		p.cover = false -- crouched where someone would see you if you stood up: the cover is doing its work
		if p.sneak and not p.car and not p.dead and not p.inBush then
			local hc, hs = headH(p), (p.z or 0) + 26 * G.HS
			for _, n in G.npcs do
				if not (n.dead or n.kind == "civ" or dist(n, p) > 300) then
					if not (G.los3(n.x, n.y, EYE, p.x, p.y, hc) and not carHides(n.x, n.y, EYE, p.x, p.y, hc)) and G.los3(n.x, n.y, EYE, p.x, p.y, hs) and not carHides(n.x, n.y, EYE, p.x, p.y, hs) then
						p.cover = true; break
					end
				end
			end
		end
		if not p.dead and not p.car then -- said once each, the first time it matters
			G.tips = G.tips or {}
			local function tip(k, t) if not G.tips[k] then G.tips[k] = true; G.msg(t, 6) end end
			if p.beam then tip("beam", "A torch is on you. In its beam you are as plain as under a lamp: step out of it.") end
			if p.cover then tip("cover", "Behind cover. Stay low and they cannot see you over it.") end
			if p.light > 0.5 and not p.beam and p.armed and not G.WEAPONS[p.cur].melee then
				for _, n in G.npcs do
					if not n.dead and n.kind == "guard" and dist(n, p) < 420 then
						tip("lamp", "You are standing in the light. A shot will put a street lamp out."); break
					end
				end
			end
		end
	end
end
