--!nolint
-- Player: Tsubaki — movement, swords, guns, suppressors, the arms dealer, contracts, death. Ported from js/player.js.
-- (What the web game did only for the eye — the spring a gun kicks on, spent cases, which way a bullet hole faces — is left
-- to the client, or left out.)
return function(G)
	local TS, T, TAU, PI = G.TS, G.T, math.pi * 2, math.pi
	local floor, cos, sin, atan2, abs, random, sqrt = math.floor, math.cos, math.sin, math.atan2, math.abs, math.random, math.sqrt
	local hypot, dist, angDiff = G.hypot, G.dist, G.angDiff
	local HS = G.HS

	G.WEAPONS = {
		katana = { name = "Katana", jp = "刀", melee = true, range = 42, arc = 1.0, cd = 0.42, hitAt = 0.09 },
		odachi = { name = "Ōdachi", jp = "大太刀", melee = true, range = 64, arc = 1.4, cd = 0.7, hitAt = 0.13 },
		pistol = { name = "Pistol", jp = "拳銃", mag = 8, cd = 0.26, dmg = 55, range = 480, noise = 430, silNoise = 95, spread = 0.025, reload = 1.1, kick = 0.02, bloom = 0.5 },
		smg = { name = "SMG", jp = "短機関銃", mag = 30, cd = 0.085, dmg = 26, range = 420, noise = 480, silNoise = 130, spread = 0.085, reload = 1.6, auto = true, kick = 0.012, bloom = 0.16 },
		shotgun = { name = "Shotgun", jp = "散弾銃", mag = 5, cd = 0.8, dmg = 26, pellets = 7, range = 250, noise = 560, spread = 0.26, reload = 2.0, noSil = true, kick = 0.07, heavy = true, shove = 26 },
		rifle = { name = "Rifle", jp = "小銃", mag = 5, cd = 1.0, dmg = 210, range = 640, noise = 650, silNoise = 170, spread = 0.004, reload = 2.2, kick = 0.08, heavy = true, shove = 18 },
	}
	-- melee: hitAt = how long after a swing starts the blade reaches what it is cutting. guns: bloom = how much a shot opens up
	-- the ones after it; heavy/shove = it staggers whoever it hits, and throws them back if it kills.
	local ORDER = { "katana", "odachi", "pistol", "smg", "shotgun", "rifle" }
	local SLOT = { { "katana", "odachi" }, { "pistol" }, { "smg" }, { "shotgun" }, { "rifle" } }
	G.WEAPON_ORDER = ORDER

	local function gun(id, price, n)
		return { id = id, name = G.WEAPONS[id].name .. " " .. G.WEAPONS[id].jp, price = price, can = function(p) return not p.own[id] end,
			buy = function(p) p.own[id] = true; p.ammo[id] += n; p.mag[id] = G.WEAPONS[id].mag; p.cur = id end }
	end
	local function sil(id, price)
		return { id = "sil_" .. id, name = G.WEAPONS[id].name .. " suppressor 消音器", price = price, can = function(p) return p.own[id] and not p.sil[id] end,
			note = function(p) return p.own[id] and "Fitted" or "Need gun" end, buy = function(p) p.sil[id] = true end }
	end
	local function ammo(id, n, price)
		return { id = "ammo_" .. id, name = G.WEAPONS[id].name .. " ammunition ×" .. n, price = price, can = function(p) return p.own[id] == true end,
			note = function() return "Need gun" end, buy = function(p) p.ammo[id] += n end, rep = true }
	end
	G.SHOP = {
		{ id = "odachi", name = "Ōdachi 大太刀 — longer reach, wider cut", price = 18000, can = function(p) return not p.own.odachi end, buy = function(p) p.own.odachi = true; p.cur = "odachi" end },
		gun("smg", 22000, 60), sil("smg", 9000), gun("shotgun", 26000, 10), gun("rifle", 38000, 10), sil("rifle", 14000),
		ammo("pistol", 24, 1200), ammo("smg", 60, 2500), ammo("shotgun", 10, 2000), ammo("rifle", 10, 3000),
		{ id = "soles", name = "Soft soles — quieter running", price = 12000, can = function(p) return not p.up.soles end, buy = function(p) p.up.soles = true end },
		{ id = "claws", name = "Climbing claws — climb half as fast again", price = 15000, can = function(p) return not p.up.claws end, buy = function(p) p.up.claws = true end },
		{ id = "focus", name = "Meditation beads — longer focus", price = 10000, can = function(p) return not p.up.focus end, buy = function(p) p.up.focus = true end },
		{ id = "armor", name = "Body armour 防弾", price = 8000, can = function(p) return p.armor < 100 end, buy = function(p) p.armor = 100 end, rep = true },
		{ id = "medkit", name = "Field medkit 救急", price = 2500, can = function(p) return p.hp < 100 end, buy = function(p) p.hp = 100 end, rep = true },
		{ id = "coins", name = "Pocketful of coins ×3", price = 300, can = function(p) return p.coins < 6 end, buy = function(p) p.coins = math.min(6, p.coins + 3) end, rep = true },
	}
	function G.buy(id)
		local p, it = G.player, nil
		for _, i in G.SHOP do if i.id == id then it = i; break end end
		if not it or not it.can(p) or p.yen < it.price then return false end
		p.yen -= it.price; it.buy(p); G.sfx.cash(); G.save()
		return true
	end

	function G.msg(text, dur)
		table.insert(G.messages, 1, { text = text, t = dur or 3.5 })
		if #G.messages > 3 then table.remove(G.messages) end
	end
	local function floatText(x, y, text, col, feedback)
		table.insert(G.fx, { type = "text", x = x, y = y, text = text, col = col or "#e8c35a", feedback = feedback, t = 0, dur = 1.4 })
	end

	-- How wide her shots are going, in radians to either side of where she aims: wider on the move and after quick shots,
	-- closer crouched and closer still down the sights. The crosshair is drawn this wide, so it shows what a shot will do.
	function G.spreadNow()
		local p = G.player
		local w = p and G.WEAPONS[p.cur]
		if not w or w.melee then return 0 end
		return w.spread * (G.aiming and 0.4 or 1) * (p.moving and 1.35 or 1) * ((p.sneak and not p.air) and 0.8 or 1) * (1 + (p.bloom or 0))
	end

	function G.resetWorld()
		local s = G.pois.safehouse
		G.time = 0; G.fx = {}; G.marks = {}; G.coins = {}; G.coinPreview = nil; G.messages = {}; G.banner = nil; G.heat = 0; G.clearAir()
		G.hitmark = nil; G.hitstopT = 0 -- (the tick on the crosshair when something is hit, and the instant a blade bites)
		G.police = { target = { x = s.x, y = s.y }, unseenT = 0, spawnT = 0 }
		G.stats = { time = 0, alerts = 0, bodies = 0, kills = 0, shots = 0, cops = 0, civs = 0, deaths = 0, earned = 0, maxHeat = 0 }
		G.player = {
			x = s.x, y = s.y, r = 9, ang = PI / 2, hp = 100, armor = 0, yen = 10000, coins = 3, sneak = false, moving = false, inBush = false, light = 0,
			drag = nil, dead = false, car = nil, stepT = 0, hurtT = 0, lastHurt = -99, moveAng = PI / 2,
			z = 0, vz = 0, air = false, climb = nil, leap = nil, fallTop = 0, armed = false, swim = false, pushT = 0, -- height of the feet above the street, and how they got there
			up = {}, own = { katana = true, pistol = true }, sil = { pistol = true }, ammo = { pistol = 32, smg = 0, shotgun = 0, rifle = 0 }, mag = { pistol = 8, smg = 0, shotgun = 0, rifle = 0 },
			cur = "pistol", cd = 0, reloadT = 0, swingT = 0, swingAng = 0, swingArc = 1, swingR = 42, shotAt = -9, shotId = nil,
			cut = nil, lunge = nil, combo = 0, bloom = 0,
		}
		G.spawnWorld(); G.spawnCivs(); G.spawnCars(); G.resetQuests(); G.resetMagic()
		G.lampsReset() -- any street lamps shot out last time are lit again
		G.tracked = 1; G.district = ""; G.districtT = 0; G.allDoneT = 0; G.focusT = 0; G.focusCd = 0
	end

	-- ---------------------------------------------------------------- combat
	-- Someone below a ledge you are standing on, close enough to drop onto.
	local function airTarget()
		local p = G.player
		if p.z < 30 or p.air or p.climb or p.leap then return nil end
		local best, bd = nil, 125
		for _, n in G.npcs do
			if not n.dead then
				local d = dist(n, p)
				if d < bd and p.z < 280 and abs(angDiff(atan2(n.y - p.y, n.x - p.x), p.ang)) < 1.1 and G.los3(p.x, p.y, p.z + 22 * HS, n.x, n.y, 20 * HS) then bd = d; best = n end
			end
		end
		return best
	end
	G.airTarget = airTarget
	-- ---------------------------------------------------------------- what shots and cuts leave behind
	-- Marks stay where they were made: bullet holes in walls and blood on the ground. Only so many are kept.
	function G.mark(mk)
		mk.t0 = G.time; mk.seed = random()
		table.insert(G.marks, mk)
		if #G.marks > 120 then local old = table.remove(G.marks, 1); old.gone = true end
	end
	local function heard(x, y, range) return math.max(0, 1 - hypot(x - G.player.x, y - G.player.y) / (range or 520)) end -- how loud something over there is to you
	-- Small things thrown off: chips of wall, drops of blood. Each flies, falls and is gone.
	function G.bits(x, y, h, n, col, speed, dx, dy, o)
		dx = dx or 0; dy = dy or 0; o = o or {}
		for _ = 1, n do
			local a, v = random() * TAU, speed * (0.3 + random() * 0.7)
			table.insert(G.fx, { type = "bit", x = x, y = y, h = h, vx = dx * speed * (o.aim or 0.6) + cos(a) * v * 0.5, vy = dy * speed * (o.aim or 0.6) + sin(a) * v * 0.5,
				vh = (o.up or 0.5) * v + random() * v * 0.4, col = col, r = (o.r or 0.3) * (0.6 + random() * 0.8), em = o.em or 0, floor = o.floor or 0, t = 0, dur = 0.5 + random() * 0.4 })
		end
	end
	-- Blood where someone was hurt: a burst in the air, drops thrown the way the blow was going, and what lands on the ground.
	function G.bleed(x, y, h, dx, dy, amount, fl)
		amount = amount or 1; fl = fl or 0
		table.insert(G.fx, { type = "blood", x = x, y = y, h = h, t = 0, dur = 0.28 })
		G.bits(x, y, h, floor(7 * amount + 0.5), { 0.42, 0.02, 0.05 }, 70, dx, dy, { r = 0.28, up = 0.35, aim = 0.9, floor = fl })
		for _ = 1, floor(2 + 2 * amount + 0.5) do
			local d, a = 6 + random() * 26 * amount, atan2(dy, dx) + (random() - 0.5) * 0.9
			G.mark({ type = "blood", x = x + cos(a) * d, y = y + sin(a) * d, h = fl, r = (1.2 + random() * 2.6) * math.min(1.5, amount), a = a })
		end
	end
	-- Something of hers has hit someone: a tick on the crosshair and one in the ear. A kill outranks a head shot, and that a
	-- body hit, where several land together (a shotgun's pellets do).
	local RANK = { body = 1, head = 2, kill = 3 }
	local function hitMark(kind)
		local mk = G.hitmark
		if mk and G.time - mk.at < 0.08 and RANK[mk.kind] >= RANK[kind] then return end
		G.hitmark = { at = G.time, kind = kind }; G.sfx.hit(kind)
	end
	-- A bullet in flight from the muzzle to wherever the shot ends. What happens there — dust, chips and a hole in a wall, or
	-- blood — happens when it arrives. o = { quiet, hit: a person, wall: something solid, ground, lamp, mark, enemy }
	function G.bullet(x0, y0, h0, x1, y1, h1, o)
		o = o or {}
		local d = sqrt((x1 - x0) ^ 2 + (y1 - y0) ^ 2 + (h1 - h0) ^ 2)
		if d == 0 then d = 1 end
		local dx, dy = (x1 - x0) / d, (y1 - y0) / d
		if o.ray then dx, dy = o.ray[1], o.ray[2] end
		local fly = d / 2800
		table.insert(G.fx, { type = "bullet", x0 = x0, y0 = y0, h0 = h0, x1 = x1, y1 = y1, h1 = h1, len = d, fly = fly, quiet = o.quiet, own = o.own == true, enemy = o.enemy, t = 0, dur = fly + 0.4, at = fly, fn = function()
			if o.lamp then return G.lampOut(o.lamp) end -- into a street lamp: out it goes
			local vol, fl = heard(x1, y1), o.floor or 0
			if o.mark then hitMark(o.mark) end -- one of hers has found someone: the tick on the crosshair, as it lands
			if o.hit then
				local amount = o.amount or 1
				G.bleed(x1, y1, h1, dx, dy, amount, fl)
				table.insert(G.fx, { type = "puff", x = x1 + dx * 5, y = y1 + dy * 5, h = h1, vx = dx * 44, vy = dy * 44, col = { 0.5, 0.03, 0.05 }, r = 1.4 * amount, t = 0, dur = 0.36 })
				if vol > 0 then G.sfx.flesh(0.35 * vol) end
			elseif o.ground then -- into the street: dust jumps up, grit is thrown back the way it came
				table.insert(G.fx, { type = "spark", x = x1, y = y1, h = h1 + 0.6, t = 0, dur = 0.09 })
				table.insert(G.fx, { type = "puff", x = x1, y = y1, h = h1 + 1, vx = -dx * 10, vy = -dy * 10, col = { 0.58, 0.57, 0.55 }, r = 1.9, t = 0, dur = 0.65 })
				G.bits(x1, y1, h1 + 0.4, 5, { 0.42, 0.42, 0.4 }, 70, -dx, -dy, { r = 0.22, up = 0.9, aim = 0.35, floor = math.max(0, h1 - 0.5) })
				if vol > 0 then G.sfx.thud(0.26 * vol) end
			elseif o.wall then
				local bx, by = x1 - dx * 2, y1 - dy * 2 -- (just outside whatever it went into)
				if G.tile(floor(x1 / TS), floor(y1 / TS)) == T.TREE then -- into a tree: splinters, and no neat hole
					G.bits(bx, by, h1, 5, { 0.24, 0.17, 0.1 }, 55, -dx, -dy, { r = 0.24, floor = fl })
					if vol > 0 then G.sfx.thud(0.25 * vol) end
					return
				end
				G.mark({ type = "hole", x = bx, y = by, h = h1, nx = -dx, ny = -dy })
				table.insert(G.fx, { type = "spark", x = bx, y = by, h = h1, big = 1.7, t = 0, dur = 0.13 })
				table.insert(G.fx, { type = "puff", x = bx, y = by, h = h1, vx = -dx * 16, vy = -dy * 16, col = { 0.6, 0.59, 0.56 }, r = 2.2, t = 0, dur = 0.7 })
				G.bits(bx, by, h1, 6, { 0.5, 0.49, 0.46 }, 72, -dx, -dy, { r = 0.26, floor = fl })
				G.bits(bx, by, h1, 3, { 1, 0.78, 0.38 }, 130, -dx, -dy, { r = 0.13, em = 5, floor = fl })
				if random() < 0.3 then if vol > 0 then G.sfx.ricochet(0.3 * vol) end
				elseif vol > 0 then G.sfx.thud(0.3 * vol) end
			end
		end })
	end
	-- ---------------------------------------------------------------- the blade
	-- A cut is not instant: the blade has to come round. It lands part of the way through its arc (w.hitAt seconds after the
	-- swing begins) on whoever is within its reach then. Three in quick succession run together: down across, back across
	-- level, and a heavy one straight down to finish, which reaches further, throws them back, and takes longer to recover
	-- from. Wait too long and the next one is the first again.
	local CUT3 = {
		{ cd = 0.8, reach = 1, arc = 1, to = -1.2, roll = 1 },
		{ cd = 0.8, reach = 1, arc = 1.1, to = 1.2, roll = -1 },
		{ cd = 1.4, reach = 1.18, arc = 0.8, to = 0, roll = 0, heavy = true },
	}
	G.COMBO_GAP = 0.45 -- how long after a cut could be followed the next one still belongs to it
	local function swing(w)
		local p, drop = G.player, airTarget()
		local id = w == G.WEAPONS.odachi and "odachi" or "katana"
		local flows = not drop and p.combo < 2 and p.swingId == id and p.swingCutN == p.swingN and G.time - (p.swingAt or -9) < (p.swingCd or 0) + G.COMBO_GAP
		p.swingAt = G.time; p.swingN = (p.swingN or 0) + 1; p.swingId = id -- for the animation: when, which swing it is, which blade
		if drop then
			p.combo = 0; p.cut = nil; p.lunge = nil
			p.leap = { x0 = p.x, y0 = p.y, z0 = p.z, n = drop, t = 0, dur = 0.3 + math.min(0.35, p.z / 500) }
			p.cd = 0.8; G.sfx.swing(); return
		end
		p.combo = flows and p.combo + 1 or 0
		local n = p.combo
		local S = CUT3[n + 1]
		p.swingCut = n; p.swingCutN = p.swingN -- (which of the three cuts this swing is)
		p.swingCd = w.cd * S.cd; p.cd = p.swingCd; p.swingT = 0.18; p.swingAng = p.ang; p.swingArc = w.arc * S.arc; p.swingR = w.range * S.reach
		G.sfx.swing(S.heavy == true)
		p.cut = { at = G.time + w.hitAt, id = id, n = n }
		if G.swingRoll then G.swingRoll(S.roll, S.heavy == true) end
		-- A step in behind it, toward the nearest of anyone in front of her within 56 units: far enough to bring the blade to them.
		local near, nd = nil, 56
		if p.z <= 24 then
			for _, q in G.npcs do
				if not q.dead then
					local d = dist(q, p)
					if d < nd and abs(angDiff(atan2(q.y - p.y, q.x - p.x), p.ang)) < 0.9 and G.los(p.x, p.y, q.x, q.y) then nd = d; near = q end
				end
			end
		end
		local step = near and math.min(S.heavy and 24 or 18, nd - 24) or 0
		p.lunge = step > 0.5 and { n = near, left = step, v = step / (w.hitAt * 0.85) } or nil
	end
	-- The blade arrives. Whoever is in reach of it and in front of her is cut down — a clean cut is always fatal — and thrown
	-- the way it was going; the world holds its breath for an instant.
	local function cutLands(c)
		local p, w, S = G.player, G.WEAPONS[c.id], CUT3[c.n + 1]
		local range, arc = w.range * S.reach, w.arc * S.arc
		if p.z > 24 then return end -- nobody up here to cut
		local ca = p.ang + S.to
		local bx, by, fx, fy = cos(ca), sin(ca), cos(p.ang), sin(p.ang)
		local cut = 0
		for _, n in table.clone(G.npcs) do
			if not n.dead then
				local d = dist(n, p)
				if not (d > range or (d > 14 and abs(angDiff(atan2(n.y - p.y, n.x - p.x), p.ang)) > arc) or not G.los(p.x, p.y, n.x, n.y)) then
					local pxx, pyy = bx * 0.6 + fx * 0.8, by * 0.6 + fy * 0.8 -- thrown along the cut, and away from her
					local pl = hypot(pxx, pyy); if pl == 0 then pl = 1 end
					G.kill(n, { push = { pxx / pl, pyy / pl, S.heavy and 24 or 12 } })
					G.bleed(n.x, n.y, 21 * HS, bx, by, S.heavy and 2.1 or 1.6) -- blood goes the way the blade was travelling
					G.bits(n.x - bx * 4, n.y - by * 4, (S.heavy and 25 or 20) * HS, S.heavy and 10 or 7, { 1, 0.5, 0.1 }, 150, bx, by, { r = 0.13, em = 6, up = S.heavy and 0.1 or 0.4, aim = 0.9 })
					cut += 1
				end
			end
		end
		if cut > 0 then
			p.bloodAt = G.time; G.sfx.cut(S.heavy == true); G.hitstopT = S.heavy and 0.06 or 0.04; hitMark("kill"); G.kick(S.heavy and 0.03 or 0.014)
			return
		end
		-- nobody there, but a wall is: the edge scores it and throws a few sparks back
		local d = G.rayDist(p.x, p.y, p.ang, range * 0.8)
		if d < range * 0.8 - 0.5 then
			local x, y = p.x + fx * (d - 1.5), p.y + fy * (d - 1.5)
			G.bits(x, y, 19 * HS, 6, { 1, 0.6, 0.18 }, 110, bx - fx, by - fy, { r = 0.12, em = 6, up = 0.4, aim = 0.6 })
			table.insert(G.fx, { type = "spark", x = x, y = y, h = 19 * HS, t = 0, dur = 0.1 }); G.sfx.ricochet(0.12)
		end
	end
	-- ---------------------------------------------------------------- takedowns
	-- Someone you could take by hand, silently: a guard, a policeman or a target within arm's reach and in front of you, who
	-- is not already fighting or running; and you are behind them, or crouched unseen in a bush or the dark at their side.
	-- (Anyone knocked off their feet by a spell is as helpless.)
	local REACH = 34
	function G.stealthTarget()
		local p = G.player
		if p.dead or p.car or p.climb or p.leap or p.swim or p.air or p.drag or (p.z or 0) > 12 then return nil end
		local best, bd = nil, REACH
		for _, n in G.npcs do
			if not (n.dead or n.kind == "civ" or n.state == "alert" or n.state == "flee") then
				local d = dist(n, p)
				if d <= bd then
					local toN = atan2(n.y - p.y, n.x - p.x)
					local round = abs(angDiff(toN + PI, n.ang)) -- how far round from the way they face you are standing: π is square behind them
					local behind = round > 1.75
					local beside = round > G.FOV and p.sneak and (p.inBush or p.light < 0.12) and not n.seen
					if (behind or beside or (n.stunT or 0) > 0) and not (d > 12 and abs(angDiff(toN, p.ang)) > 1.2)
						and G.los(p.x, p.y, n.x, n.y) and not G.carHides(p.x, p.y, 8, n.x, n.y, 8) then
						bd = d; best = n
					end
				end
			end
		end
		return best
	end
	function G.canChoke(n) return n.kind ~= "target" and not n.mark end -- a contract's target, or a marked man, has to die
	-- Take them: with the blade (they die), or with an arm round the throat (they sleep, and nobody has been killed). Either
	-- way there is no sound to bring anyone, and it can only be seen from close by: closer still in the dark.
	local function takedown(n, lethal)
		local p = G.player
		local a, d = atan2(n.y - p.y, n.x - p.x), dist(n, p)
		local reach = G.lightAt(n.x, n.y) > 0.1 and 140 or 75
		local k = math.max(0, math.min(8, d - 14))
		local sx, sy = p.x + cos(a) * k, p.y + sin(a) * k -- a step in, to reach them
		if G.free(sx, sy, p.r) then p.x = sx; p.y = sy end
		p.cd = lethal and 0.55 or 0.7; p.took = { n = n, t = G.time }
		if lethal then
			p.swingAt = G.time; p.swingN = (p.swingN or 0) + 1; p.swingId = "katana"; p.swingT = 0.18; p.swingAng = a; p.swingArc = 0.6; p.swingR = REACH -- the blade is out for the cut, whatever she was carrying
			G.kill(n, { reach = reach, soft = true }); G.sfx.cut(); G.kick(0.035)
			G.bleed(n.x, n.y, 21 * HS, cos(a + 1.2), sin(a + 1.2), 0.9); p.bloodAt = G.time
			floatText(n.x, n.y, "無音  SILENT KILL", "#ff2a4b", true)
		else
			G.kill(n, { ko = true, reach = reach, soft = true }); G.sfx.drag(); G.kick(0.015)
			floatText(n.x, n.y, "絞  CHOKED OUT", "#00f0ff", true)
		end
		n.bodyAng = a + ((n.seed % 2 < 1) and 1.3 or -1.3) -- they go down to one side
	end
	function G.actMelee()
		local p = G.player
		if p.dead or p.car or p.climb or p.leap or p.cd > 0 then return end
		local n = not airTarget() and G.stealthTarget() or nil
		if n then return takedown(n, true) end
		swing(G.WEAPONS[(p.own.odachi and p.cur == "odachi") and "odachi" or "katana"])
	end

	function G.actAttack(wx, wy, first)
		local p = G.player
		local id = p.cur
		local w = G.WEAPONS[id]
		if p.dead or p.car or p.climb or p.leap or p.swim or p.cd > 0 or p.reloadT > 0 then return end
		if not p.armed then if first then p.armed = true; p.cd = 0.3; G.sfx.drag() end; return end -- the first click only draws the weapon
		if w.melee then if first then swing(w) end; return end
		if not w.auto and not first then return end
		if p.mag[id] <= 0 then
			if first then
				if p.ammo[id] > 0 then G.actReload() else G.sfx.empty(); G.msg("Out of ammunition.", 1.2) end
			end
			return
		end
		p.mag[id] -= 1; p.cd = w.cd; p.shotAt = G.time; p.shotId = id; G.stats.shots += 1
		local quiet = p.sil[id] == true
		local base, spread = atan2(wy - p.y, wx - p.x), G.spreadNow()
		if quiet then G.sfx.shot(id) else G.sfx.loudShot(id) end
		-- One ray decides everything a shot does: who it hits and where, what cover stops it, the wall, lamp or ground it ends
		-- on. Where the client has a camera, that ray is the line the crosshair lies on (G.cam.shot: where it starts, and the
		-- way it points with what is right and up of that). Without one it is level, from her chest.
		local S = G.cam and G.cam.shot
		local crouched = p.sneak and not p.air
		local h0 = p.z + (crouched and 16 + 9 * (p.peek or 0) or 24) * HS
		local ox, oy, oh = p.x, p.y, h0
		if S then ox, oh, oy = S.o[1], S.o[2], S.o[3] end
		local called = false
		for _ = 1, w.pellets or 1 do
			local ang, cx, cy, slope = nil, nil, nil, 0 -- which way it goes over the ground, and how much it climbs for each unit of that
			if S then -- spread is to either side and up and down of the line, mostly near it
				local sr, su = (random() + random() - 1) * spread, (random() + random() - 1) * spread
				local dx, dh, dy = S.f[1] + S.r[1] * sr + S.u[1] * su, S.f[2] + S.r[2] * sr + S.u[2] * su, S.f[3] + S.r[3] * sr + S.u[3] * su
				local l = hypot(dx, dy); if l == 0 then l = 1e-6 end
				cx = dx / l; cy = dy / l; slope = dh / l; ang = atan2(cy, cx)
			else
				ang = base + (random() - 0.5) * 2 * spread; cx = cos(ang); cy = sin(ang)
			end
			local hit, far, h1, head = nil, w.range, oh, false
			for _, n in G.npcs do
				if not n.dead then
					local dx, dy = n.x - ox, n.y - oy
					local t = dx * cx + dy * cy
					if not (t <= 0 or t >= far or abs(dx * cy - dy * cx) >= 11) then
						local at = S and oh + slope * t or 20 * HS -- how high the shot is as it reaches them
						if not (at < 0 or at > 29 * HS) then
							local x, y = ox + t * cx, oy + t * cy
							if G.los3(ox, oy, oh, x, y, at) and not G.carHides(ox, oy, oh, x, y, at) then
								far = t; hit = n; h1 = at; head = S ~= nil and at >= 21 * HS
							end
						end
					end
				end
			end
			local wall, lamp, ground = false, nil, false
			if not hit and not S then far = G.rayDist3(ox, oy, oh, ang, w.range); wall = far < w.range end
			if not hit and S then
				far = G.rayDistS(ox, oy, oh, ang, slope, w.range); h1 = oh + slope * far; wall = far < w.range
				if h1 <= 0.5 then -- into the street: it ends where the line comes down to it
					if slope < 0 then far = math.min(far, (oh - 0.5) / -slope) end
					h1 = 0.5; wall = false; ground = far < w.range
				end
				local L = G.lampHit(ox, oy, oh, cx, cy, slope, far)
				if L then far = L.t; h1 = L.h; wall = false; ground = false; lamp = L.lamp end
			end
			local ex, ey = ox + cx * far, oy + cy * far
			-- what is seen of it leaves the gun and goes straight to that same spot
			local e = { quiet = quiet, hit = hit ~= nil, wall = wall, lamp = lamp, ground = ground, own = true, ray = { cx, cy }, amount = (head or w.dmg > 60) and 1.5 or 0.8, floor = hit and 0 or (p.z > 20 and p.z or 0) }
			if hit then -- it shows on them: they are jolted the way it was going, and a heavy one puts them off their aim, or throws them back dead
				G.damage(hit, w.dmg * (head and 2.2 or 1), { dx = cx, dy = cy, heavy = w.heavy == true or head, push = w.shove })
				e.mark = hit.dead and "kill" or head and "head" or "body"
			end
			local mz = G.muzzle -- (the client says where the gun in her hands is, if it is drawing one)
			if mz then G.bullet(mz[1], mz[3], mz[2], ex, ey, h1, e) else G.bullet(p.x + cos(base) * 15 * HS, p.y + sin(base) * 15 * HS, h0, ex, ey, h1, e) end
			if head and not called then called = true; floatText(hit.x, hit.y, "HEADSHOT", "#ff2a4b", true); G.sfx.ping(1.25) end
		end
		G.kick(w.kick * (G.aiming and 0.7 or 1)) -- the gun jumps in her hands, and the view with it
		p.bloom = math.min(1.2, (p.bloom or 0) + (w.bloom or 0)) -- and the next one, if it comes at once, goes wider
		table.insert(G.fx, { type = "flash", x = p.x + cos(base) * (quiet and 21 or 17) * HS, y = p.y + sin(base) * (quiet and 21 or 17) * HS, h = h0, ang = base, quiet = quiet, own = true, big = id == "shotgun" or id == "rifle", t = 0, dur = quiet and 0.04 or 0.06 })
		if not quiet then G.gunshotHeard(p.x, p.y, w.noise) end
		G.noise(p.x, p.y, quiet and w.silNoise or math.min(w.noise, 380))
		if p.mag[id] <= 0 and p.ammo[id] > 0 then G.actReload() end
	end
	function G.actReload()
		local p = G.player
		local w = G.WEAPONS[p.cur]
		if w.melee or p.reloadT > 0 or p.mag[p.cur] >= w.mag or p.ammo[p.cur] <= 0 then return end
		p.reloadT = w.reload; G.sfx.reload()
	end
	function G.actSwitch(slot) -- 1-5, or 'next' / 'prev'
		local p = G.player
		local owned = G.filter(ORDER, function(k) return p.own[k] == true end)
		local id
		if slot == "next" or slot == "prev" then
			local i = (G.indexOf(owned, p.cur) or 1) - 1
			id = owned[(i + (slot == "next" and 1 or #owned - 1)) % #owned + 1]
		else
			local opts = G.filter(SLOT[slot] or {}, function(k) return p.own[k] == true end)
			if #opts == 0 then return end
			id = opts[(G.indexOf(opts, p.cur) or 0) % #opts + 1]
		end
		if id ~= p.cur then p.cur = id; p.reloadT = 0; p.cd = math.max(p.cd, 0.15) end
		p.armed = true -- choosing a weapon draws it
	end

	function G.hurtPlayer(dmg)
		local p = G.player
		if p.dead then return end
		if p.car then p.car.hp -= dmg; dmg *= 0.35 end
		if p.armor > 0 then local a = math.min(p.armor, dmg * 0.7); p.armor -= a; dmg -= a end
		p.hp -= dmg; p.hurtT = 0.5; p.lastHurt = G.time; G.sfx.hurt()
		table.insert(G.fx, { type = "blood", x = p.x, y = p.y, h = p.z + 18 * HS, t = 0, dur = 0.4 })
		if p.hp <= 0 and G.rebirth() then return end -- the phoenix tattoo
		if p.hp <= 0 then
			p.hp = 0; p.dead = true
			for _, n in G.npcs do n.tagged = false end
			p.tagging = nil; p.took = nil; G.coinPreview = nil
			p.cut = nil; p.lunge = nil; p.combo = 0; G.hitstopT = 0 -- (a cut that had not landed never does)
			p.peek = 0; G.focusT = 0
			p.drag = nil; p.climb = nil; p.leap = nil; p.z = 0
			if p.car then p.car.mode = "parked"; p.car.speed = 0; p.car = nil end
			G.playerDied()
		end
	end

	function G.contractDone(site)
		local p = G.player
		site.done = true; site.clean = not site.alerted and G.heat == 0
		site.paid = floor(site.def.pay * (site.clean and 1.5 or 1) + 0.5)
		p.yen += site.paid; G.stats.earned += site.paid; G.sfx.target()
		G.banner = { title = "契約完了  CONTRACT COMPLETE", sub = site.def.name .. "  ·  ¥" .. G.fmt(site.paid) .. (site.clean and "  ·  clean kill ×1.5" or ""), t = 6 }
		for i, c in G.contracts do if not c.done then G.tracked = i; break end end
	end
	function G.respawn()
		local p, s = G.player, G.pois.safehouse
		local fee = floor(p.yen * 0.1 + 0.5)
		p.x = s.x; p.y = s.y; p.hp = 100; p.dead = false; p.car = nil; p.drag = nil; p.hurtT = 0; p.reloadT = 0; p.cd = 0
		p.z = 0; p.vz = 0; p.air = false; p.climb = nil; p.leap = nil; p.armed = false; p.swim = false
		p.yen -= fee; G.stats.deaths += 1
		G.clearHeat(true); G.resetSites(); G.clearPolice(); G.questFail("The job fell through.")
		G.save()
		G.msg("A back-alley doctor patched you up.  −¥" .. G.fmt(fee), 5)
	end

	-- ---------------------------------------------------------------- interactions
	local function nearVend(p) return G.tileAt(p.x, p.y - 26) == T.VEND end
	local function recentBody(p)
		local b = p.took and p.took.n
		if b and p.cd > 0 and not b.gone and dist(b, p) < 48 then return b end
		return nil
	end
	local function nearBody(p)
		if p.car or p.z > 12 then return nil end
		local best, bd = nil, 36
		for _, b in G.bodies do
			local d = dist(b, p)
			if not b.gone and d < bd and G.los(p.x, p.y, b.x, b.y) then bd = d; best = b end
		end
		return best
	end
	function G.prompt() -- what would E do right now?
		local p = G.player
		if p.climb then return "W / Space  climb   ·   S  down   ·   Shift  let go" end
		if p.drag then return "[F] drop body" end
		if recentBody(p) then return "[F] drag body" end
		local prey = G.stealthTarget() -- (first: the chance does not last)
		if prey then return G.canChoke(prey) and "[V] silent kill  ·  [F] choke out" or "[V] silent kill" end
		if nearBody(p) then return "[F] drag body" end
		local job = G.questPrompt()
		if job ~= "" then return job end
		if G.nearInk() then return "E  tattoo parlour 彫" end
		local fx = p.z <= 12 and not p.car and G.nearFixer()
		if fx then return "E  talk to " .. fx.name .. "  ·  hit list 殺" end
		if airTarget() then return "V  or blade  —  drop on them 空" end
		if p.z > 12 then return "" end
		if p.car then return "E  get out" end
		if dist(p, G.pois.shop) < 64 then return "E  Kuroneko Arms 黒猫" end
		if dist(p, G.pois.safehouse) < 70 then return "E  rest (heal)" end
		if nearVend(p) then return "E  vending machine  ¥200" end
		local c = G.nearestCar(p.x, p.y, 48)
		return c and (c.mode == "traffic" and "E  take the car" or "E  drive") or ""
	end
	function G.actInteract()
		local p = G.player
		if p.dead or p.z > 12 or p.climb or p.leap then return end
		if G.questInteract() then return end
		if p.car then return G.exitCar() end
		if G.nearInk() then return G.openInk() end
		if G.nearFixer() then return G.openFixer() end
		if dist(p, G.pois.shop) < 64 then return G.openShop() end
		if dist(p, G.pois.safehouse) < 70 then
			if G.heat > 0 then return G.msg("Not with the police on your tail.", 2) end
			p.hp = 100; p.coins = math.max(p.coins, 3); G.sfx.cash()
			return G.msg("You rest a while. Wounds dressed.", 3)
		end
		if nearVend(p) then
			if p.yen < 200 then return G.msg("Not enough yen.", 1.5) end
			if p.hp >= 100 then return G.msg("You are not thirsty.", 1.5) end
			p.yen -= 200; p.hp = math.min(100, p.hp + 20); G.sfx.coin()
			return floatText(p.x, p.y - 20, "+20", "#8fe3a0")
		end
		local c = G.nearestCar(p.x, p.y, 48)
		if c then p.drag = nil; G.enterCar(c) end
	end
	-- The flight of a coin thrown towards (wx, wy): from the hand to where it will ring on the ground.
	function G.coinPath(wx, wy)
		local p = G.player
		local ang = atan2(wy - p.y, wx - p.x)
		local d = math.max(0, math.min(hypot(wx - p.x, wy - p.y), 280, G.rayDist(p.x, p.y, ang, 280) - 8))
		local hand = 7 * HS
		return { h0 = p.z + 18 * HS, x0 = p.x - sin(ang) * hand, y0 = p.y + cos(ang) * hand, x1 = p.x + cos(ang) * d, y1 = p.y + sin(ang) * d }
	end
	function G.coinPoint(k, u) return k.x0 + (k.x1 - k.x0) * u, 0.5 + k.h0 * (1 - u) + 120 * u * (1 - u), k.y0 + (k.y1 - k.y0) * u end
	function G.canThrow() local p = G.player; return not p.dead and not p.car and not p.climb and p.coins > 0 end
	function G.actCoin(wx, wy, preview)
		local p = G.player
		if p.dead or p.car or p.climb then return end
		if p.coins <= 0 then if p.sneak then G.whistle() else G.msg("No coins left.", 1.5) end; return end
		p.coins -= 1
		local c = table.clone(preview or G.coinPath(wx, wy))
		c.t = 0; c.dur = 0.5
		table.insert(G.coins, c)
		G.coinPreview = nil
	end
	-- Out of coins, and crouched: a low whistle through the teeth. It carries a short way and brings the one nearest guard to look.
	function G.whistle()
		local p = G.player
		if p.dead or p.car or G.time < (p.whistleAt or -9) + 1.5 then return nil end
		p.whistleAt = G.time; G.sfx.whistle()
		table.insert(G.fx, { type = "ring", x = p.x, y = p.y, r = 125, t = 0, dur = 0.5 })
		return G.lure(p.x, p.y, 125)
	end
	function G.actHolster() -- put the weapon away, or bring it out: people react to a weapon in the hand
		local p = G.player
		if p.dead or p.car then return end
		p.armed = not p.armed; p.reloadT = 0; p.cd = math.max(p.cd, 0.25); G.sfx.drag()
	end
	function G.actFocus() -- a few seconds of seeing every guard and target through the walls
		if G.focusCd > 0 or G.player.dead then return end
		G.focusMax = G.player.up.focus and 12 or 7; G.focusT = G.focusMax; G.focusCd = 18; G.sfx.suspicious()
	end
	local function drag(p, b)
		if not p.moving then p.moveAng = p.ang end
		p.drag = b; b.hidden = false; p.took = nil; G.sfx.drag()
	end
	function G.actDrag()
		local p = G.player
		if p.dead or p.car or p.z > 12 or p.climb then return end
		if p.drag then
			local b = p.drag
			b.hidden = G.isHideSpot(b.x, b.y, true)
			b.rangeAt = nil
			if b.hidden then G.msg("Body hidden.", 1.5)
			elseif G.bodyRange(b) == 65 then G.msg("Body in shadow. Visible up close.", 1.5) end
			p.drag = nil; G.sfx.drag(); return
		end
		-- A second press during recovery picks up the person just taken down, even if another body is closer.
		local recent = recentBody(p)
		if recent then return drag(p, recent) end
		local prey = G.stealthTarget()
		if prey then
			if G.canChoke(prey) and p.cd <= 0 then takedown(prey, false) end
			return
		end
		local body = nearBody(p)
		if body then drag(p, body) end
	end

	-- ---------------------------------------------------------------- moving through the city, at any height
	local STEP, GRAV, CORN = 10, 640, { { -1, -1 }, { 1, -1 }, { -1, 1 }, { 1, 1 } }
	-- For a body at (x, y) with its feet at height z: the surface that would hold it up, and the top of any wall in its way.
	local function probe(x, y, z)
		local sup, wall = 0, 0
		for _, o in CORN do
			local cx, cy = x + o[1] * 8, y + o[2] * 8
			local t = G.topAt(cx, cy)
			if t > 0 and z >= t - STEP then sup = math.max(sup, t)
			elseif t > 0 and G.solidAt(cx, cy) then wall = math.max(wall, t) end -- only what can be climbed stands in the way: water is swum, trees are walked between
		end
		return sup, wall
	end
	local function step(nx, ny) -- move there if possible; returns the top of the wall that stopped us, if one did
		local p = G.player
		local _, wall = probe(nx, ny, p.z)
		if wall > 0 then return wall end
		if p.z > 16 or not G.carBlocks(nx, ny, p.r) then p.x = nx; p.y = ny end
		return 0
	end
	local function land(fell)
		local p = G.player
		p.air = false; p.vz = 0
		local soft = G.magic.feather > 0 or (p.z < 2 and (G.tileAt(p.x, p.y) == T.BUSH or G.tileAt(p.x, p.y) == T.WATER))
		if fell > 24 and p.z < 4 then
			for _, n in G.npcs do
				if not n.dead and dist(n, p) < 20 then G.kill(n); soft = true; G.sfx.takedown(); G.msg("空  Death from above", 2); break end
			end
		end
		if soft then if fell > 120 then G.msg("Something broke your fall.", 2) end; return end
		if fell > 40 then G.noise(p.x, p.y, math.min(220, 50 + fell * 0.5), true) end
		if fell > 120 then G.hurtPlayer((fell - 120) * 0.42); if not p.dead then G.msg("A hard landing.", 1.5) end end
	end
	local function climbStep(dt, inp, mvx, mvy) -- on a wall: into it climbs, away climbs down, sideways shuffles, Shift lets go
		local p = G.player
		local c = p.climb
		local along, side = mvx * c.dx + mvy * c.dy, -mvx * c.dy + mvy * c.dx
		if inp.drop then p.climb = nil; p.air = true; p.vz = 0; p.fallTop = p.z; return end
		local up = (inp.climb or along > 0.3) and 1 or along < -0.3 and -1 or 0
		p.z += up * (p.up.claws and 125 or 82) * sqrt(HS) * dt; p.moving = up ~= 0
		if abs(side) > 0.3 then
			local nx, ny = p.x - c.dy * side * 42 * dt, p.y + c.dx * side * 42 * dt
			local _, w1 = probe(nx, ny, p.z)
			local _, w2 = probe(nx + c.dx * 6, ny + c.dy * 6, p.z)
			if w1 == 0 and w2 > 0 then p.x = nx; p.y = ny end
		end
		local aSup, aWall = probe(p.x + c.dx * 6, p.y + c.dy * 6, p.z)
		if aWall == 0 then p.x += c.dx * 6; p.y += c.dy * 6; p.z = math.max(p.z, aSup); p.climb = nil; return end -- over the top
		local sup = probe(p.x, p.y, p.z)
		if p.z <= sup then p.z = sup; if up < 0 then p.climb = nil end end
	end
	local function onFoot(dt, inp)
		local p = G.player
		if p.leap then -- dropping onto someone
			local L = p.leap
			local n = L.n
			L.t += dt
			local u = math.min(1, L.t / L.dur)
			p.x = L.x0 + (n.x - L.x0) * u; p.y = L.y0 + (n.y - L.y0) * u; p.z = L.z0 * (1 - u) * (1 - u) + sin(u * PI) * 12
			p.air = true; p.moving = true; p.moveAng = atan2(n.y - L.y0, n.x - L.x0)
			if u >= 1 then
				p.leap = nil; p.air = false; p.vz = 0; p.z = 0
				if not n.dead then G.kill(n); G.sfx.takedown(); G.msg("空  Death from above", 2) end
			end
			return
		end
		p.sneak = inp.sneak and not p.climb
		local len = hypot(inp.mx, inp.my)
		local mvx, mvy = len > 0 and inp.mx / len or 0, len > 0 and inp.my / len or 0
		p.moving = len > 0
		p.running = p.moving and inp.run and not p.sneak
		if p.climb then return climbStep(dt, inp, mvx, mvy) end
		local wall = 0
		if p.moving then
			-- sneak, aim, run, or an ordinary walk
			local sp = (p.swim and (inp.run and 62 or 40) or p.sneak and 25 or G.aiming and 32 or inp.run and 140 or 38) * (p.drag and 0.55 or 1) * (G.magic.feather > 0 and 1.35 or 1) * (p.air and 1 or HS)
			local dx, dy = mvx * sp * dt, mvy * sp * dt
			p.moveAng = atan2(mvy, mvx)
			wall = math.max(step(p.x + dx, p.y), step(p.x, p.y + dy))
			if not p.sneak and not p.air and not p.swim and not (G.magic.feather > 0) then
				p.stepT -= dt
				if p.stepT <= 0 then -- walking is much quieter than running
					p.stepT = inp.run and 0.3 or 0.5
					G.sfx.step(inp.run)
					G.noise(p.x, p.y, (p.drag and 75 or 95) * (inp.run and 1 or 0.45) * (p.z > 30 and 0.5 or 1) * (p.up.soles and 0.6 or 1), true, true)
				end
			end
		end
		p.x = math.max(12, math.min(G.WORLD_W - 12, p.x)); p.y = math.max(12, math.min(G.WORLD_H - 12, p.y)) -- the edge of the map is the only wall left
		local sup = probe(p.x, p.y, p.z)
		p.swim = p.z < 2 and G.tileAt(p.x, p.y) == T.WATER
		if p.swim then p.sneak = false; p.drag = nil end
		if inp.jump and not p.air and not p.drag and not p.swim then p.air = true; p.vz = 178; p.fallTop = p.z end
		if not p.air and p.z > sup + 0.5 then -- ran off an edge: a short hop carries you over an alley
			p.air = true; p.fallTop = p.z
			p.vz = (p.moving and inp.run and not p.sneak and p.z - sup > STEP) and 112 or 0
		end
		if p.air then
			p.vz -= GRAV * dt; p.z += p.vz * dt; p.fallTop = math.max(p.fallTop, p.z)
			if p.z <= sup and p.vz <= 0 then p.z = sup; land(p.fallTop - sup) end
		else
			p.z = sup
		end
		p.pushT = (wall > 0 and p.moving) and p.pushT + dt or 0
		-- grab the wall; anything low (fences, garden walls, crates) is vaulted just by walking into it
		if wall > 0 and (inp.climb or (p.pushT > 0.22 and wall - p.z <= 48)) and not p.drag and not G.underRoof(p.x, p.y, p.z) then
			p.climb = { dx = mvx, dy = mvy }; p.air = false; p.vz = 0; p.pushT = 0
		end
	end

	-- ---------------------------------------------------------------- per-frame
	local function updatePlayer(dt, inp)
		local p = G.player
		if p.dead then return end
		p.hurtT = math.max(0, p.hurtT - dt); p.cd = math.max(0, p.cd - dt); p.swingT = math.max(0, p.swingT - dt)
		p.bloom = (p.bloom or 0) * math.exp(-dt * 3); if p.bloom < 0.002 then p.bloom = 0 end -- her aim closes up again when she stops firing
		if p.hp < 35 and G.time - p.lastHurt > 6 then p.hp = math.min(35, p.hp + 4 * dt) end -- catch your breath
		if p.reloadT > 0 then
			p.reloadT -= dt
			if p.reloadT <= 0 then
				local w = G.WEAPONS[p.cur]
				local n = math.min(w.mag - p.mag[p.cur], p.ammo[p.cur])
				p.mag[p.cur] += n; p.ammo[p.cur] -= n
			end
		end
		if p.car then
			p.x = p.car.x; p.y = p.car.y; p.ang = p.car.ang; p.moving = abs(p.car.speed) > 10; p.sneak = false; p.inBush = false; p.light = 1
			p.z = 0; p.air = false; p.climb = nil; p.peek = 0; p.took = nil; p.cut = nil; p.lunge = nil
		else
			onFoot(dt, inp)
			if p.dead then return end
			if p.climb or p.leap or p.swim then p.cut = nil; p.lunge = nil end -- a cut that was on its way is abandoned
			if p.lunge then -- the step in behind a cut: toward them, as far as it takes and no nearer than arm's length
				local L = p.lunge
				local n = L.n
				local s = math.min(L.left, L.v * dt, math.max(0, dist(n, p) - 22))
				local a = atan2(n.y - p.y, n.x - p.x)
				local x, y = p.x + cos(a) * s, p.y + sin(a) * s
				if s > 0 and G.free(x, y, p.r) then p.x = x; p.y = y end
				L.left -= L.v * dt
				if L.left <= 0 or s <= 0 then p.lunge = nil end
			end
			if G.aiming and not p.swim then p.armed = true end -- aiming draws
			do -- crouched behind cover and aiming: she comes up just far enough to see and shoot over it
				local want = (p.sneak and p.cover and G.aiming and not p.swim and not p.climb and not p.air) and 1 or 0
				p.peek = (p.peek or 0) + (want - (p.peek or 0)) * math.min(1, dt * 9); if p.peek < 0.01 then p.peek = 0 end
			end
			if p.took then -- F still held after a takedown: straight into dragging them
				local n, since = p.took.n, G.time - p.took.t
				if since > 1.5 or p.drag or not n.dead or n.gone then p.took = nil
				elseif inp.hold and since > 0.3 and dist(n, p) < 48 then drag(p, n) end
			end
			p.ang = atan2(inp.aimY - p.y, inp.aimX - p.x)
			if p.cut and G.time >= p.cut.at then local c = p.cut; p.cut = nil; cutLands(c) end -- the blade has come round
			p.inBush = p.z < 6 and G.tileAt(p.x, p.y) == T.BUSH
			do -- lamps, signs, and any torch pointed at you
				local beam, lamp = p.z < 30 and G.torchAt(p.x, p.y) or 0, G.lightAt(p.x, p.y)
				p.beam = beam > lamp and beam > 0.15; p.light = math.max(lamp, beam)
			end
			if inp.fire then G.actAttack(inp.aimX, inp.aimY, false) end
			if p.drag then
				local b, back = p.drag, p.moveAng + PI
				local reach = math.min(17, G.rayDist(p.x, p.y, back, 24) - 5)
				local tx, ty = p.x + cos(back) * reach, p.y + sin(back) * reach
				b.x += (tx - b.x) * math.min(1, dt * 12); b.y += (ty - b.y) * math.min(1, dt * 12); b.bodyAng = p.moveAng
			end
			for _, b in G.bodies do -- search the dead
				if b.loot and p.z <= 12 and dist(b, p) <= 20 then
					p.yen += b.loot.yen
					local txt = "+¥" .. G.fmt(b.loot.yen)
					if b.loot.ammo then
						local id = (p.own.smg and random() < 0.5) and "smg" or "pistol"
						local n = id == "smg" and 15 or 6
						p.ammo[id] += n; txt ..= "  +" .. n .. " " .. G.WEAPONS[id].name
					end
					b.loot = nil; floatText(b.x, b.y - 16, txt); G.sfx.coin()
				end
			end
		end
		local d = G.districtAt(p.x, p.y)
		if d ~= G.district then G.district = d; G.districtT = 3.5 end
		G.districtT = math.max(0, G.districtT - dt)
	end

	-- While focus lasts, whoever the sights rest on for a moment is tagged: they stay marked, through walls and on the radar,
	-- after it fades. The sights are "on" someone within a hand's width of them, or a couple of degrees far off.
	local function tagging(dt)
		local p = G.player
		if not (G.focusT > 0) or p.dead then p.tagging = nil; return end
		local yaw = (G.cam and G.cam.yaw) or p.ang
		local best, least = nil, 9
		for _, n in G.npcs do
			if not n.dead and (n.kind == "guard" or n.kind == "target") then
				local dx, dy = n.x - p.x, n.y - p.y
				local d = hypot(dx, dy)
				if d <= 1300 and d >= 1 then
					local off = abs(angDiff(atan2(dy, dx), yaw)) / math.max(0.045, 12 / d)
					if off < 1 and off < least then least = off; best = n end
				end
			end
		end
		if not best or best.tagged then p.tagging = nil; return end
		if not p.tagging or p.tagging.n ~= best then p.tagging = { n = best, t = 0 } end
		p.tagging.t += dt
		if p.tagging.t >= 0.35 then best.tagged = true; p.tagging = nil; G.sfx.ping(0.7); floatText(best.x, best.y, "標  TAGGED", "#00f0ff", true) end
	end

	function G.updateWorld(dt, inp)
		if G.hitstopT > 0 then G.hitstopT = math.max(0, G.hitstopT - dt); dt *= 0.12 end -- a blade has just bitten: for an instant everything all but stops
		G.time += dt; G.stats.time += dt
		G.updateCars(dt, inp)
		updatePlayer(dt, inp)
		tagging(dt)
		G.updateNpcs(dt)
		G.updatePolice(dt)
		G.updateQuests(dt)
		G.updateMagic(dt)
		G.focusT = math.max(0, G.focusT - dt); G.focusCd = math.max(0, G.focusCd - dt)
		for _, c in G.coins do
			c.t += dt
			if c.t >= c.dur and not c.done then c.done = true; G.sfx.coin(); G.noise(c.x1, c.y1, 200) end
		end
		G.coins = G.filter(G.coins, function(c) return c.t < c.dur + 4 end)
		for _, b in G.bodies do
			if b.kb then -- thrown back by what killed them: they slide to a stop, or against something
				local k = b.kb
				local x, y, slow = b.x + k.vx * dt, b.y + k.vy * dt, math.exp(-dt * 9)
				if G.player.drag ~= b and G.free(x, y, 6) then b.x = x; b.y = y; k.vx *= slow; k.vy *= slow else k.vx = 0; k.vy = 0 end
				if hypot(k.vx, k.vy) < 8 then b.kb = nil; b.hidden = G.isHideSpot(b.x, b.y) end
			end
		end
		local fx = G.fx
		for i = 1, #fx do -- some effects do something part-way through: a bullet arriving
			local f = fx[i]
			f.t += dt
			if f.at and f.t >= f.at then f.at = nil; f.fn(f) end
		end
		G.fx = G.filter(G.fx, function(f) return f.t < f.dur end)
		for _, mg in G.messages do mg.t -= dt end
		G.messages = G.filter(G.messages, function(mg) return mg.t > 0 end)
		if G.banner then G.banner.t -= dt; if G.banner.t <= 0 then G.banner = nil end end
		if G.allDoneT > 0 then G.allDoneT -= dt; if G.allDoneT <= 0 then G.endGame() end end
	end
end
