--!nolint
-- Quests: the main story, and the side jobs, lookouts and charms scattered across the wider city. Ported from js/quests.js.
return function(G)
	local TS = G.TS
	local floor, random, cos, sin = math.floor, math.random, math.cos, math.sin
	local hypot, dist = G.hypot, G.dist
	local function round(v) return floor(v + 0.5) end
	-- side jobs: colour on the map, and what the marker is called
	local KIND = { bounty = { "#ff5a5a", "Bounty" }, gang = { "#ff9a3c", "Hideout" }, courier = { "#7fe08f", "Courier run" }, car = { "#5ab4ff", "Car wanted" }, race = { "#f2e25a", "Street race" }, run = { "#c58aff", "Foot race" }, view = { "#e8e8f0", "Lookout" }, charm = { "#ff8ac8", "Charm" }, hit = { "#ff3d6e", "Hit" } }
	G.QKIND = KIND
	G.quests = {}; G.active = nil; G.main = { steps = {}, i = 1 }
	local function startable(q) return q.state == "open" and q.type ~= "view" and q.type ~= "charm" end
	local saveT = 30

	-- ------------------------------------------------------------ what is out there
	local function build() -- the same every game, so a save can name jobs by id
		local r = G.rng(777)
		local town = G.filter(G.cells, function(c) return c.kind ~= "forest" and c.kind ~= "farm" and c.kind ~= "park" end)
		local any, Q = G.cells, {}
		local function pick(list) return list[floor(r() * #list) + 1] end
		local function away(c, mind, maxd, list)
			for _ = 1, 80 do local d = pick(list); local l = dist(c, d); if l > mind and l < maxd then return d end end
			return pick(list)
		end
		local NAMES = { "Igarashi", "Mochizuki", "Kuwabara", "Shindō", "Ōtsuka", "Nakagami", "Hayami", "Tsuchiya", "Kirishima", "Asakura", "Tatsumi", "Onizuka" }
		local function add(type_, c, o)
			local q = { id = type_ .. #Q, type = type_, x = c.x, y = c.y, state = "open" }
			for k, v in o do q[k] = v end
			Q[#Q + 1] = q
		end
		for k = 0, 11 do local c = pick(town); local d = away(c, 700, 3400, town); add("bounty", c, { title = "Bounty: " .. NAMES[k + 1], tx = d.x, ty = d.y, guards = 1 + (k % 3), pay = 9000 + k * 1500 }) end
		for k = 0, 9 do local c = pick(any); add("gang", c, { title = "Clear the hideout", tx = c.x, ty = (c.y0 - 0.5) * TS, n = 3 + (k % 4), pay = 7000 + (k % 4) * 2500 }) end
		for _ = 0, 9 do
			local c = pick(town); local d = away(c, 1500, 5200, any); local l = dist(c, d)
			add("courier", c, { title = "Courier run", tx = d.x, ty = d.y, time = round(l / 95 + 14), pay = round((2500 + l * 1.4) / 100) * 100 })
		end
		for k = 0, 7 do
			local c = pick(town); local a = away(c, 500, 2600, town); local d = away(a, 1500, 6000, any)
			local type_ = ({ "sports", "sedan", "taxi", "truck" })[k % 4 + 1]
			add("car", c, { title = "Car wanted: " .. ({ "sports coupé", "sedan", "taxi", "kei truck" })[k % 4 + 1], ctype = type_, ax = a.rx, ay = a.ry, tx = d.rx, ty = d.ry, pay = 8000 + k * 1200 })
		end
		for k = 0, 5 do -- street races follow the road network, one junction after another
			local c = pick(any)
			local n0, pts = G.nearestNode(c.rx, c.ry), {}
			local n, prev, len = n0, nil, 0
			for _ = 1, 7 + k do
				local opts = G.filter(G.nodeNeighbors(n), function(o) return o ~= prev end)
				if #opts == 0 then break end
				prev = n; n = pick(opts); len += dist(prev, n); pts[#pts + 1] = { x = n.x, y = n.y }
			end
			add("race", { x = n0.x, y = n0.y }, { title = "Street race", pts = pts, time = round(len / 150 + 10), pay = 6000 + k * 2000 })
		end
		for k = 0, 3 do -- foot races go from pavement to pavement
			local c, len = pick(town), 0
			local first, pts = c, {}
			for _ = 1, 5 do local d = away(c, 450, 1100, any); len += dist(c, d); pts[#pts + 1] = { x = d.x, y = d.y }; c = d end
			add("run", first, { title = "Foot race", pts = pts, time = round(len / 112 + 8), pay = 5000 + k * 1500 })
		end
		local tall = {}
		for bi, b in G.buildings do
			if b.style ~= "container" and b.h and b.h > 0 then tall[#tall + 1] = { b = b, bi = bi, x = ((b.x0 + b.x1 + 1) / 2) * TS, y = ((b.y0 + b.y1 + 1) / 2) * TS } end
		end
		-- Keep old ids attached to the same buildings after the tower expansion.
		local function rank(t) return t.b.jobHeight or t.b.h end
		local sorted = table.clone(tall)
		table.sort(sorted, function(a, b) local ra, rb = rank(a), rank(b); if ra ~= rb then return ra > rb end; return a.bi < b.bi end)
		local views = {}
		for _, t in sorted do
			if #views >= 14 then break end
			if rank(t) >= 200 then
				local ok = true
				for _, v in views do if dist(v, t) <= 1100 then ok = false; break end end
				if ok then views[#views + 1] = t end
			end
		end
		for _, t in views do add("view", t, { title = "Lookout", bi = t.bi, pay = 2500 }) end
		for _ = 1, 40 do local t = pick(tall); if rank(t) <= 190 then add("charm", t, { title = "Charm", bi = t.bi, pay = 800 }) end end
		-- Keep ids and the seeded routes stable. Reserve race starts first, then move conflicting offers to the nearest
		-- unused block of the appropriate kind.
		local used = table.clone(G.pois.ink)
		used[#used + 1] = G.pois.safehouse; used[#used + 1] = G.pois.shop
		local function available(c) for _, o in used do if dist(c, o) < 145 then return false end end; return true end
		local priority = { race = 0, run = 1, courier = 2 }
		local offers = {}
		for i, q in Q do if startable(q) then q._n = i; offers[#offers + 1] = q end end
		table.sort(offers, function(a, b) local pa, pb = priority[a.type] or 3, priority[b.type] or 3; if pa ~= pb then return pa < pb end; return a._n < b._n end)
		for _, q in offers do
			if not available(q) then
				local list = q.type == "race" and G.nodes or q.type == "gang" and any or town
				local c, cd = nil, math.huge
				for _, o in list do if available(o) then local d = dist(o, q); if d < cd then cd = d; c = o end end end
				if c then
					if q.type == "gang" then q.tx = c.x; q.ty = (c.y0 - 0.5) * TS end
					if q.time then
						local nextp = q.pts and q.pts[1] or { x = q.tx, y = q.ty }
						q.time += round((dist(c, nextp) - dist(q, nextp)) / (q.type == "race" and 150 or q.type == "run" and 112 or 95))
					end
					q.x = c.x; q.y = c.y
				end
			end
			used[#used + 1] = q
		end
		-- The hit lists: names a fixer hands over, three at a time, each better kept than the last. Not on the street: only
		-- a fixer gives them out (state "list"). Added last, with their own dice, so every older id stays where it was.
		local hr = G.rng(4242)
		local WHO = { "Aizawa the bookmaker", "Dr Minobe", "Fat Hasegawa", "Sergeant Ueda", "Kurata of the docks", "The Sparrow", "Judge Nishioka", "Yanagi the fence", "Brother Tetsu", "Madam Ibuki", "Commissioner Ōba", "The Accountant" }
		for k = 0, 11 do
			local tier = floor(k / 3) + 1
			local c = town[floor(hr() * #town) + 1]
			Q[#Q + 1] = { id = "hit" .. k, type = "hit", state = "list", x = c.x, y = c.y, tx = c.x, ty = c.y, title = "Hit: " .. WHO[k + 1], who = WHO[k + 1], tier = tier, guards = tier, snipers = ({ 0, 1, 2, 3 })[tier], pay = 14000 + k * 4500 }
		end
		return Q
	end
	local function story() -- the main quest: the five contracts, with errands in the wider city between them
		local function at(i, j) for _, c in G.cells do if c.i == i and c.j == j then return c end end; return G.cells[1] end
		local D = G.siteDefs
		local function con(i) return { type = "contract", i = i, title = D[i].name, text = D[i].title .. ". " .. D[i].place .. ". Make it quiet for the bonus." } end
		return {
			con(1),
			{ type = "goto", at = G.pois.ink[1], title = "The needle", text = "Horikawa, the tattoo master in a Hanamachi back alley, owes you a favour. His ink is not ordinary ink.", pay = 0, say = "The snake goes on under your sleeve, and something in it moves. Press Z to loose it.", grant = "hebi" },
			{ type = "goto", at = at(6, 1), title = "The informant", text = "A clerk in Shin-Kagerō sells names. Find him under the towers, east of the old town.", pay = 4000, say = "He slides a list across the bench. Four names left." },
			con(2),
			{ type = "kill", at = at(11, 3), n = 5, sn = 2, title = "The counting house", grant = "ryu", text = "The clan washes its money through a yard at Rinkai Port. Marksmen watch the ways in: put them out first, and leave nobody to count it.", pay = 15000, say = "The yard is quiet. The money will not move tonight." },
			con(3),
			{ type = "goto", at = at(11, 8), title = "The dead drop", text = "The club kept a second ledger. It is buried at a marker deep in Kitsune Woods, far to the south-east.", pay = 6000, say = "Wax paper, a ledger, and the name of a ship." },
			con(4),
			{ type = "kill", at = at(3, 8), n = 6, sn = 3, title = "The convoy", grant = "hoo", text = "The oyabun's guns are waiting at a farm in Inaka, south across the harbour. Take the men guarding them, marksmen and all.", pay = 20000, say = "Crates of rifles, and nobody left to carry them." },
			con(5),
			{ type = "goto", at = at(13, 10), title = "One last flower", text = "It is done. Walk out to the far shore, beyond the woods, and leave the camellia there.", ends = true },
		}
	end
	function G.resetQuests() G.quests = build(); G.active = nil; G.main = { steps = story(), i = 1 }; G.showMap = false; G.showLog = false; saveT = 30 end

	-- ------------------------------------------------------------ helpers
	local function mob(at, n, tag, lead) -- hostile men standing around a spot; `lead` makes the first one a marked target
		local out = {}
		for k = 0, n - 1 do
			local x, y = at.x, at.y
			for _ = 1, 40 do
				local a, d = random() * 6.283, 30 + random() * 130
				x = at.x + cos(a) * d; y = at.y + sin(a) * d
				if G.free(x, y, 11) then break end
			end
			local mn = G.makeNpc("guard", x, y, { wps = { { x = x, y = y, wait = 3 + k }, { x = at.x, y = at.y, wait = 2 } }, quest = tag, speed = 32 })
			if lead and k == 0 then mn.look = "red"; mn.mark = true
			elseif n >= 3 and k == 1 then mn.role = "heavy"; mn.hp = 190; mn.speed = 30
			elseif n >= 4 and k == 2 then mn.role = "elite"; mn.hp = 130 end
			table.insert(G.npcs, mn); out[#out + 1] = mn
		end
		return out
	end
	local function marksmen(at, n, tag) -- snipers round a spot, each looking outward over the way in
		local out = {}
		for _ = 1, n do
			local x, y, a = at.x, at.y, 0
			for _ = 1, 60 do
				a = random() * 6.283
				local d = 80 + random() * 130
				x = at.x + cos(a) * d; y = at.y + sin(a) * d
				if G.free(x, y, 11) and G.los(x, y, x + cos(a) * 220, y + sin(a) * 220) then break end
			end
			local g = G.makeSniper(x, y, a, 0.85, { quest = tag })
			table.insert(G.npcs, g); out[#out + 1] = g
		end
		return out
	end
	local function banner(title, sub) G.banner = { title = title, sub = sub, t = 6 } end
	local function pay(q, title)
		local p = G.player
		p.yen += q.pay or 0; G.stats.earned += q.pay or 0; G.stats.jobs = (G.stats.jobs or 0) + 1; G.sfx.cash()
		banner(title, q.title .. ((q.pay and q.pay > 0) and ("  ·  ¥" .. G.fmt(q.pay)) or ""))
		if q.id then G.save() end
	end
	local function drop(q)
		G.npcs = G.filter(G.npcs, function(n) return n.quest ~= q.id or n.dead end)
		if q.car then q.car.quest = nil; q.car = nil end
	end
	function G.questFail(why)
		local q = G.active
		if not q then return end
		drop(q); q.state = q.type == "hit" and "list" or "open"; q.step = 1; G.active = nil; G.msg(why .. "  The job is still on offer.", 4); G.sfx.empty(); G.save()
	end
	local function finish(q)
		for _, n in q.mob or {} do if not n.dead then n.quest = nil; n.stray = true end end -- a dead mark's men do not vanish with the job: they stay until you are well away
		drop(q); q.state = "done"; G.active = nil; pay(q, "仕事完了  JOB DONE")
	end

	-- The spot the player should head for right now: { x, y, label, col }.
	function G.objective()
		local q, s = G.active, G.main.steps[G.main.i]
		if q then
			if q.type == "bounty" or q.type == "hit" then
				for _, n in q.mob or {} do if n.sniper and not n.dead then return { x = n.x, y = n.y, label = "狙", col = "#ff2030" } end end -- the marksmen first
				if q.npc and not q.npc.dead then return { x = q.npc.x, y = q.npc.y, label = "標的", col = KIND.bounty[1] } end
				return { x = q.tx, y = q.ty, label = "標的", col = KIND.bounty[1] }
			end
			if q.type == "car" and q.car and G.player.car ~= q.car then return { x = q.car.x, y = q.car.y, label = "car", col = KIND.car[1] } end
			if q.pts then local pt = q.pts[q.step] or q.pts[#q.pts]; return { x = pt.x, y = pt.y, label = q.step .. "/" .. #q.pts, col = KIND[q.type][1] } end
			return { x = q.tx, y = q.ty, label = string.lower(KIND[q.type][2]), col = KIND[q.type][1] }
		end
		if not s then return nil end
		if s.type == "contract" then local t = G.contracts[s.i].target; return { x = t.x, y = t.y, label = "標的", col = "#d9b25f" } end
		return { x = s.at.x, y = s.at.y, label = "主", col = "#d9b25f" }
	end
	function G.questNear()
		local p = G.player
		if G.active or p.z > 12 or p.dead then return nil end
		local best, bd = nil, 70
		for _, q in G.quests do
			if startable(q) and (not p.car or q.type == "race") then -- from a car, E gets you out; only races start at the wheel
				local d = dist(q, p)
				if d < bd then bd = d; best = q end
			end
		end
		return best
	end
	-- ------------------------------------------------------------ fixers and their hit lists
	function G.nearFixer()
		local p = G.player
		for _, f in G.pois.fixers do if dist(f, p) < 64 then return f end end
		return nil
	end
	G.openFixer = G.openFixer or function() end
	-- What a fixer has to offer: the next three names, as rows for the menu.
	function G.hitList()
		local rows, done, total = {}, 0, 0
		for _, q in G.quests do
			if q.type == "hit" then
				total += 1
				if q.state == "done" then done += 1
				elseif #rows < 3 then
					local far = floor(dist(q, G.player) / 32 + 0.5)
					rows[#rows + 1] = {
						id = q.id, name = q.who .. "   " .. string.rep("★", q.tier), right = "¥" .. G.fmt(q.pay), btn = q.state == "active" and "Taken" or "Take", on = G.active == nil,
						desc = q.guards .. (q.guards == 1 and " bodyguard" or " bodyguards") .. (q.snipers > 0 and ("  ·  " .. q.snipers .. (q.snipers == 1 and " marksman" or " marksmen") .. " to put out first") or "") .. "  ·  " .. far .. " m away",
					}
				end
			end
		end
		return rows, done, total
	end
	function G.takeHit(id)
		if G.active then G.msg("Finish the job you have first.", 3); return false end
		for _, q in G.quests do
			if q.id == id and q.type == "hit" and q.state == "list" then
				G.active = q; q.state = "active"; q.step = 1; q.t = 0; G.sfx.target()
				q.mob = mob({ x = q.tx, y = q.ty }, 1 + q.guards, q.id, true); q.npc = q.mob[1]
				for _, g in marksmen({ x = q.tx, y = q.ty }, q.snipers, q.id) do q.mob[#q.mob + 1] = g end
				G.msg(q.snipers > 0 and "The name is yours. Marksmen are covering them: follow the red lines back, and put those out first." or "The name is yours. Follow the marker.", 6)
				G.save()
				return true
			end
		end
		return false
	end

	function G.questPrompt()
		local q = G.questNear()
		if not q then return "" end
		if q.type == "race" and not G.player.car then return "Street race  —  come back in a car" end
		if q.type == "run" and G.player.car then return "Foot race  —  leave the car" end
		return "E  " .. q.title .. "  ·  ¥" .. G.fmt(q.pay) .. (q.time and ("  ·  " .. q.time .. "s") or "")
	end
	function G.questInteract()
		local q, p = G.questNear(), G.player
		if not q or (q.type == "race" and not p.car) or (q.type == "run" and p.car) then return false end
		G.active = q; q.state = "active"; q.step = 1; q.t = q.time or 0; G.sfx.target()
		if q.type == "bounty" then q.mob = mob({ x = q.tx, y = q.ty }, 1 + q.guards, q.id, true); q.npc = q.mob[1]; G.msg("The mark is somewhere else in the city. Follow the marker.", 5)
		elseif q.type == "gang" then q.mob = mob({ x = q.tx, y = q.ty }, q.n, q.id); G.msg("They hole up on the far side of this block. Leave none.", 5)
		elseif q.type == "car" then q.car = G.addCar(q.ctype, q.ax, q.ay, 0); q.car.quest = q.id; G.msg("Fetch the car and bring it to the buyer in one piece.", 5)
		elseif q.type == "courier" then G.msg("Deliver the parcel. " .. q.time .. " seconds.", 4)
		else G.msg("Through every marker. " .. q.time .. " seconds.", 4) end
		G.save()
		return true
	end

	-- ------------------------------------------------------------ every frame
	function G.updateQuests(dt)
		local p, M = G.player, G.main
		local s, q = M.steps[M.i], G.active
		if p.dead then return end
		if s then -- the main story
			local done = false
			if s.type == "contract" then done = G.contracts[s.i].done
			elseif s.type == "goto" then done = dist(p, s.at) < 50 and p.z < 12
			else
				if not s.mob and dist(p, s.at) < 800 then
					s.mob = mob(s.at, s.n, "main" .. M.i)
					for _, g in marksmen(s.at, s.sn or 0, "main" .. M.i) do s.mob[#s.mob + 1] = g end
				end
				if s.mob then done = true; for _, n in s.mob do if not n.dead then done = false; break end end end
			end
			if done then
				M.i += 1
				if s.type ~= "contract" then pay({ title = s.title, pay = s.pay }, "本筋  STORY") end
				if s.say then G.msg(s.say, 6) end
				if s.grant then G.grantInk(s.grant) end -- the story's own tattoos
				G.save()
				if s.ends then G.endGame() end
			end
		end
		for _, v in G.quests do -- lookouts and charms are simply reached
			if v.state == "open" and (v.type == "view" or v.type == "charm") and math.abs(v.x - p.x) <= 400 and math.abs(v.y - p.y) <= 400 then
				local b = G.buildings[v.bi]
				local on = p.z > b.h - 16 and p.x > b.x0 * TS and p.x < (b.x1 + 1) * TS and p.y > b.y0 * TS and p.y < (b.y1 + 1) * TS
				if on and (v.type == "view" or dist(v, p) < 22) then v.state = "done"; pay(v, v.type == "view" and "見晴らし  LOOKOUT" or "お守り  CHARM FOUND") end
			end
		end
		if q then
			if q.time then q.t -= dt; if q.t <= 0 then return G.questFail("Out of time.") end end
			if q.type == "bounty" then if q.npc.dead then finish(q) end
			elseif q.type == "hit" then
				local all = q.npc.dead
				for _, n in q.mob do if n.sniper and not n.dead then all = false; break end end
				if all then finish(q) elseif q.npc.dead and not q.told then q.told = true; G.msg("The name is crossed off. The marksmen still have to go.", 4) end
			elseif q.type == "gang" then
				local all = true
				for _, n in q.mob do if not n.dead then all = false; break end end
				if all then finish(q) end
			elseif q.type == "courier" then if hypot(q.tx - p.x, q.ty - p.y) < 50 then finish(q) end
			elseif q.type == "car" then
				if q.car.hp <= 0 or q.car.gone then return G.questFail("The car is a wreck.") end
				if p.car == q.car and hypot(q.tx - p.x, q.ty - p.y) < 70 and math.abs(q.car.speed) < 70 then finish(q) end
			else -- races
				if q.type == "run" and p.car then return G.questFail("On foot, they said.") end
				if dist(q.pts[q.step], p) < (q.type == "race" and 100 or 46) and (q.type == "run" or p.car) then
					q.step += 1; G.sfx.coin()
					if q.step > #q.pts then q.step = 1; finish(q) end
				end
			end
		end
		saveT -= dt
		if saveT <= 0 then saveT = 45; G.save() end
	end

	-- Lights standing over the places that matter, for the renderer: { x, y, base height, pillar height, colour }.
	function G.beacons()
		local p, out, o = G.player, {}, G.objective()
		if o then out[#out + 1] = { o.x, o.y, 0, 150, o.col } end
		for _, q in G.quests do
			if q.state == "open" and math.abs(q.x - p.x) <= 900 and math.abs(q.y - p.y) <= 900 then
				local roof = q.type == "view" or q.type == "charm"
				out[#out + 1] = { q.x, q.y, roof and G.buildings[q.bi].h or 0, roof and 26 or 60, KIND[q.type][1] }
			end
		end
		for _, k in G.pois.ink do -- parlours get a shaft of light like the jobs do
			if math.abs(k.x - p.x) < 900 and math.abs(k.y - p.y) < 900 then out[#out + 1] = { k.x, k.y, 0, 70, "#b08aff" } end
		end
		for _, k in G.pois.fixers do
			if math.abs(k.x - p.x) < 900 and math.abs(k.y - p.y) < 900 then out[#out + 1] = { k.x, k.y, 0, 70, "#ff3d6e" } end
		end
		local sh = G.pois.shop
		if math.abs(sh.x - p.x) < 900 and math.abs(sh.y - p.y) < 900 then out[#out + 1] = { sh.x, sh.y, 0, 70, "#3cdcff" } end
		return out
	end
end
