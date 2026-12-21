--!nolint
-- Magic: irezumi that carry spells. Tattoos are inked at parlours — some for yen, some only once side work has earned them,
-- some given by the story — cost ki to use, and sit in the bar along the bottom of the screen. Ported from js/magic.js
-- (what the spells look like is drawn by the client from G.magic and G.magic.fx).
return function(G)
	local TS = G.TS
	local cos, sin, atan2, abs = math.cos, math.sin, math.atan2, math.abs
	local hypot, dist = G.hypot, G.dist
	local function done(type_)
		local n = 0
		for _, q in G.quests do if q.state == "done" and (q.type == type_ or (type_ == "race" and q.type == "run")) then n += 1 end end
		return n
	end
	-- need: {kind of side work, how many, how the parlour words it}; story: given by a step of the main quest; passive: always on, takes no slot
	local TATS = {
		{ id = "hebi", jp = "蛇", name = "Hebi, the snake", spell = "Venom fang", desc = "A silent bolt of venom along your aim.", ki = 20, cd = 1.5, price = 15000, c = "#7fe08f" },
		{ id = "kitsune", jp = "狐", name = "Kitsune, the fox", spell = "Foxfire", desc = "A wisp drifts to where you look and draws every guard near it.", ki = 25, cd = 6, price = 12000, c = "#ff9a3c" },
		{ id = "tsuru", jp = "鶴", name = "Tsuru, the crane", spell = "Feather step", desc = "Eight seconds of swift, silent movement; no fall can hurt you.", ki = 30, cd = 10, price = 14000, c = "#9fd8ff" },
		{ id = "koi", jp = "鯉", name = "Koi, the carp", spell = "Mend", desc = "Close your wounds: 50 health over three seconds.", ki = 35, cd = 12, price = 16000, c = "#ff6f8a" },
		{ id = "kage", jp = "影", name = "Kage, the shadow", spell = "Veil", desc = "Six seconds unseen unless someone walks into you. Attacking ends it.", ki = 45, cd = 14, price = 30000, c = "#b08aff" },
		{ id = "tora", jp = "虎", name = "Tora, the tiger", spell = "Pounce", desc = "A blink forward that cuts down the first enemy in the way.", ki = 40, cd = 5, need = { "gang", 4, "clear 4 hideouts" }, c = "#ffc23c" },
		{ id = "raijin", jp = "雷", name = "Raijin, the thunder god", spell = "Thunder", desc = "Lightning leaps between up to four enemies ahead. The whole district hears it.", ki = 60, cd = 8, need = { "bounty", 4, "collect 4 bounties" }, c = "#8fc8ff" },
		{ id = "fujin", jp = "風", name = "Fūjin, the wind god", spell = "Gale", desc = "A blast that throws everyone near you off their feet for four seconds.", ki = 35, cd = 9, need = { "race", 3, "win 3 races, street or foot" }, c = "#c8f0e0" },
		{ id = "tengu", jp = "天", name = "Tengu, the mountain goblin", spell = "Sky step", desc = "Leap four storeys and land like a feather.", ki = 30, cd = 6, need = { "view", 5, "reach 5 lookouts" }, c = "#ff5a5a" },
		{ id = "kodama", jp = "霊", name = "Kodama, the tree spirit", spell = "Wellspring", desc = "Your ki returns twice as fast.", passive = true, need = { "charm", 10, "find 10 charms" }, c = "#a0ffbe" },
		{ id = "ryu", jp = "龍", name = "Ryū, the dragon", spell = "Dragon breath", desc = "A cone of fire. Nothing caught in it stands.", ki = 55, cd = 10, story = true, c = "#ff7a2a" },
		{ id = "hoo", jp = "鳳", name = "Hō-ō, the phoenix", spell = "Rebirth", desc = "Once every five minutes, death does not take you.", passive = true, story = true, c = "#ffd86a" },
	}
	local BY, KEYS = {}, { "Z", "T", "G", "B", "Y" }
	for _, t in TATS do BY[t.id] = t; t.col = G.rgb(t.c) end
	G.TATTOOS, G.TATTOO, G.spellKeys = TATS, BY, KEYS
	local M = { feather = 0, mend = 0, veil = 0, fire = 0, cd = {}, wisp = nil, rebirthAt = -999, prevCd = 0, tick = 0, fx = {}, castAt = -10 }
	G.magic = M

	-- ------------------------------------------------------------ parlours
	G.pois.ink = { { x = 50 * TS, y = 49 * TS } }
	for _, z in { "yoru", "shin", "minami", "hills" } do
		for _, c in G.cells do
			if c.zone == z and c.kind ~= "park" and c.kind ~= "forest" then
				table.insert(G.pois.ink, { x = c.x + 96, y = c.y }) -- a little along the pavement from the job marker
				break
			end
		end
	end
	function G.nearInk()
		local p = G.player
		if p.car or (p.z or 0) >= 12 then return false end
		for _, k in G.pois.ink do if dist(k, p) < 64 then return true end end
		return false
	end
	local function earned(t) return not t.need or done(t.need[1]) >= t.need[2] end
	function G.resetMagic()
		local p = G.player
		p.ki = 100; p.ink = {}; p.slots = {}
		M.castAt = -10; M.castCol = nil; M.feather = 0; M.mend = 0; M.veil = 0; M.fire = 0; M.cd = {}; M.wisp = nil; M.rebirthAt = -999; M.prevCd = 0; M.fx = {}
	end
	function G.grantInk(id, quiet)
		local p, t = G.player, BY[id]
		if not t or p.ink[id] then return end
		p.ink[id] = true
		if not t.passive and #p.slots < 5 then table.insert(p.slots, id) end
		if not quiet then
			local key = KEYS[G.indexOf(p.slots, id) or 0] or "—"
			G.banner = { title = "彫  " .. t.jp .. "  NEW TATTOO", sub = t.name .. "  ·  " .. t.spell .. (t.passive and "" or "  ·  key " .. key), t = 6 }
			G.sfx.target()
		end
	end
	-- What the parlour offers: one row per tattoo, with what its button does.
	function G.inkList()
		local p, out = G.player, {}
		for _, t in TATS do
			local row = { id = t.id, name = t.jp .. "  " .. t.name .. " — " .. t.spell, desc = t.desc .. (t.passive and "  (always on)" or "  (" .. t.ki .. " ki)"), right = "", btn = "", on = false }
			if p.ink[t.id] then
				row.right = "inked"
				if not t.passive then local eq = G.indexOf(p.slots, t.id) ~= nil; row.btn = eq and "Unbind" or "Bind"; row.on = eq or #p.slots < 5 end
			elseif t.story then row.right = "the story gives this"
			elseif t.need then
				local n = done(t.need[1])
				row.right = n >= t.need[2] and "earned" or (t.need[3] .. "  (" .. n .. "/" .. t.need[2] .. ")"); row.btn = "Ink"; row.on = n >= t.need[2]
			else row.right = "¥" .. G.fmt(t.price); row.btn = "Ink"; row.on = p.yen >= t.price end
			out[#out + 1] = row
		end
		return out
	end
	function G.inkAct(id)
		local p, t = G.player, BY[id]
		if not t then return end
		if p.ink[id] then
			local i = G.indexOf(p.slots, id)
			if i then table.remove(p.slots, i) elseif not t.passive and #p.slots < 5 then table.insert(p.slots, id) end
		elseif not t.story and earned(t) and (t.need or p.yen >= t.price) then
			if not t.need then p.yen -= t.price end
			G.grantInk(id); G.sfx.cash()
		end
		G.save()
	end

	-- ------------------------------------------------------------ casting
	local function fx(type_, o) o.type = type_; o.t = 0; table.insert(M.fx, o) end
	local function ahead(n, range, half)
		local p = G.player
		return not n.dead and dist(n, p) < range and abs(G.angDiff(atan2(n.y - p.y, n.x - p.x), p.ang)) < half and G.los3(p.x, p.y, (p.z or 0) + 22, n.x, n.y, 20)
	end
	function G.castSpell(i)
		local p = G.player
		local id = p.slots and p.slots[i]
		local t = id and BY[id]
		if not t or p.dead or p.car or p.climb or p.swim or p.leap or (M.cd[id] or 0) > 0 then return end
		if p.ki < t.ki then G.msg("Not enough ki.", 1.2); G.sfx.empty(); return end
		p.ki -= t.ki; M.cd[id] = t.cd; G.stats.spells = (G.stats.spells or 0) + 1; G.sfx.suspicious()
		local a, z = p.ang, p.z or 0
		local cx, cy, h = cos(a), sin(a), z + 22 * G.HS
		fx("glyph", { x = p.x, y = p.y, h = z, col = t.col, dur = 0.7 })
		M.castAt = G.time; M.castCol = t.col -- her tattoos light up for a moment in the spell's colour
		if id == "hebi" then
			-- the fang goes through up to three in a line, and leaves its venom in each: they sicken for four seconds more
			local line, wall = {}, G.rayDist3(p.x, p.y, h, a, 420)
			for _, n in G.npcs do
				if not n.dead and not n.fixer then
					local u = (n.x - p.x) * cx + (n.y - p.y) * cy
					if u > 0 and u < wall and abs((n.x - p.x) * cy - (n.y - p.y) * cx) < 14 and G.los3(p.x, p.y, h, n.x, n.y, 20) then line[#line + 1] = { n = n, u = u } end
				end
			end
			table.sort(line, function(q, r) return q.u < r.u end)
			local far = #line >= 3 and line[3].u or wall
			fx("bolt", { x0 = p.x + cx * 10, y0 = p.y + cy * 10, x1 = p.x + cx * far, y1 = p.y + cy * far, h0 = h, h1 = #line > 0 and 20 or h, col = t.col, dur = 0.5 })
			for k = 1, math.min(3, #line) do
				local n = line[k].n
				fx("venom", { x = n.x, y = n.y, h = 0, col = t.col, dur = 4, who = n })
				G.damage(n, 70)
				if not n.dead then n.venom = 4 end
			end
			G.noise(p.x, p.y, 60, true)
		elseif id == "kitsune" then local q = G.aimPoint(260); M.wisp = { x = p.x, y = p.y, tx = q.x, ty = q.y, t = 0, n = 0 }
		elseif id == "tsuru" then M.feather = 8
		elseif id == "koi" then M.mend = 3
		elseif id == "kage" then M.veil = 6; M.prevCd = p.cd
		elseif id == "tora" then
			local far, victim, vd = math.min(190, G.rayDist3(p.x, p.y, z + 10, a, 190) - 12), nil, 1e9
			for _, n in G.npcs do
				if not n.dead and n.kind ~= "civ" then
					local u = (n.x - p.x) * cx + (n.y - p.y) * cy
					if u > 0 and u < far + 20 and u < vd and abs((n.x - p.x) * cy - (n.y - p.y) * cx) < 18 then vd = u; victim = n end
				end
			end
			if victim then far = math.min(far, vd + 14) end
			local x0, y0 = p.x, p.y
			while far > 0 and not G.free(p.x + cx * far, p.y + cy * far, 9) do far -= 8 end
			p.x += cx * math.max(0, far); p.y += cy * math.max(0, far)
			fx("dash", { x0 = x0, y0 = y0, x1 = p.x, y1 = p.y, h = z + 18, col = t.col, dur = 0.45 })
			if victim then G.kill(victim) end
			for _, n in table.clone(G.npcs) do -- and the claws rake whoever else is standing where she lands
				if not n.dead and n.kind ~= "civ" and not n.fixer and n ~= victim and dist(n, p) < 52 then G.damage(n, 75, { heavy = true }) end
			end
			fx("claw", { x = p.x, y = p.y, h = z, ang = a, col = t.col, dur = 0.45 })
			p.swingT = 0.18; p.swingAng = a; p.swingArc = 1.2; p.swingR = 40; p.swingAt = G.time; G.sfx.swing()
		elseif id == "raijin" then
			local hit = G.filter(G.npcs, function(n) return n.kind ~= "civ" and ahead(n, 250, 1) end)
			table.sort(hit, function(u, v) return dist(u, p) < dist(v, p) end)
			local pts = { { x = p.x + cx * 8, y = p.y + cy * 8, h = h } }
			for k = 1, math.min(4, #hit) do pts[#pts + 1] = { x = hit[k].x, y = hit[k].y, h = 20 } end
			if #hit == 0 then pts[#pts + 1] = { x = p.x + cx * 200, y = p.y + cy * 200, h = 3 } end
			fx("arc", { pts = pts, col = t.col, dur = 0.5 })
			for k = 1, math.min(4, #hit) do G.damage(hit[k], 140) end
			for _, H in G.helis do -- and it will reach a helicopter that is near enough overhead
				if not H.down and hypot(H.x - p.x, H.y - p.y) < 420 then
					fx("arc", { pts = { { x = p.x, y = p.y, h = h }, { x = H.x, y = H.y, h = H.h } }, col = t.col, dur = 0.6 })
					G.downHeli(H); break
				end
			end
			G.gunshotHeard(p.x, p.y, 520); G.noise(p.x, p.y, 380); G.sfx.loudShot("rifle")
		elseif id == "fujin" then
			for _, n in G.npcs do
				local d = dist(n, p)
				if not n.dead and d <= 135 then
					n.stunT = 4; n.path = nil
					if n.kind ~= "civ" and not n.fixer and d < 70 then G.damage(n, 30); if n.dead then continue end; n.stunT = 4 end
					local k = 46 / (d == 0 and 1 or d)
					local nx, ny = n.x + (n.x - p.x) * k, n.y + (n.y - p.y) * k
					if G.free(nx, ny, 9) then n.x = nx; n.y = ny end
				end
			end
			fx("gale", { x = p.x, y = p.y, h = z, r = 135, col = t.col, dur = 0.6 }); G.noise(p.x, p.y, 200, true)
		elseif id == "tengu" then
			p.air = true; p.vz = 430; p.fallTop = z; p.climb = nil; M.feather = math.max(M.feather, 5)
			for _, n in G.npcs do if not n.dead and not n.fixer and dist(n, p) < 75 then n.stunT = math.max(n.stunT or 0, 2.5); n.path = nil end end
			fx("gale", { x = p.x, y = p.y, h = z, r = 75, col = t.col, dur = 0.5 })
		elseif id == "ryu" then M.fire = 1.5; M.tick = 0; G.gunshotHeard(p.x, p.y, 300) end
	end
	-- The phoenix: called when a blow would have been the last. True if it saved her.
	function G.rebirth()
		local p = G.player
		if not p.ink or not p.ink.hoo or G.time - M.rebirthAt < 300 then return false end
		M.rebirthAt = G.time; p.hp = 50; p.ki = 100
		for _, n in table.clone(G.npcs) do
			if not n.dead and not n.fixer and dist(n, p) < 170 then
				if n.kind ~= "civ" then G.damage(n, 90, { heavy = true }) end
				if not n.dead then n.stunT = 4 end
			end
		end
		fx("burst", { x = p.x, y = p.y, h = p.z or 0, col = BY.hoo.col, dur = 1.2 })
		G.banner = { title = "鳳凰  REBIRTH", sub = "The phoenix takes the blow for you. It will not do so again for five minutes.", t = 5 }
		return true
	end

	function G.updateMagic(dt)
		local p = G.player
		if not p.ink then return end
		p.ki = math.min(100, p.ki + (p.ink.kodama and 5 or 2.5) * dt)
		for k, v in M.cd do M.cd[k] = math.max(0, v - dt) end
		M.feather = math.max(0, M.feather - dt)
		if M.mend > 0 then M.mend -= dt; p.hp = math.min(100, p.hp + (50 / 3) * dt) end
		if M.veil > 0 then M.veil -= dt; if p.cd > M.prevCd + 0.01 or p.swingT > 0.17 then M.veil = 0 end end -- striking breaks the veil
		M.prevCd = p.cd
		local w = M.wisp
		if w then
			local d = hypot(w.tx - w.x, w.ty - w.y)
			local s = math.min(d, 150 * dt)
			w.t += dt
			if d > 1 then w.x += ((w.tx - w.x) / d) * s; w.y += ((w.ty - w.y) / d) * s
			else w.n -= dt; if w.n <= 0 then w.n = 1.2; G.noise(w.x, w.y, 230) end end -- it crackles, and they come to look
			if w.t > 8 then -- and when it has burned down it bursts, and everyone gathered round it is thrown off their feet
				for _, n in G.npcs do if not n.dead and n.kind ~= "civ" and not n.fixer and hypot(n.x - w.x, n.y - w.y) < 110 then n.stunT = math.max(n.stunT or 0, 4); n.path = nil end end
				fx("gale", { x = w.x, y = w.y, h = 0, r = 110, col = BY.kitsune.col, dur = 0.7 }); G.sfx.thud(0.5)
				M.wisp = nil
			end
		end
		for _, n in table.clone(G.npcs) do
			if n.venom then
				n.venom -= dt
				if n.dead or n.venom <= 0 then n.venom = nil
				else n.venomT = (n.venomT or 0) - dt; if n.venomT <= 0 then n.venomT = 0.5; G.damage(n, 7) end end
			end
		end
		if M.fire > 0 then
			M.fire -= dt
			M.tick -= dt
			if M.tick <= 0 then
				M.tick = 0.1
				for _, n in table.clone(G.npcs) do if ahead(n, 150, 0.55) then G.damage(n, 45) end end
				G.noise(p.x, p.y, 260, true)
			end
		end
		for _, f in M.fx do f.t += dt end
		M.fx = G.filter(M.fx, function(f) return f.t < f.dur end)
	end
end
