--!nolint
-- Checkpoints store game data only: G.snapshot() is a plain table (numbers, strings, booleans, lists) that a DataStore can
-- keep, and G.restore() rebuilds the world from one. Ported from js/saves.js. Where it is written is the client's business:
-- G.save() hands the snapshot to G.saveHook.
return function(G)
	local hypot = G.hypot
	G.slot = 1
	local function pick(o, fields)
		local out = {}
		for _, k in fields do
			local v = o[k]
			if v ~= nil then out[k] = type(v) == "table" and table.clone(v) or v end
		end
		return out
	end
	local playerFields = string.split("yen hp armor coins own sil ammo mag cur up ink slots x y z ang air vz fallTop climb swim sneak ki armed", " ")
	local siteFields = { "x", "y", "hp", "ang", "dead", "wi", "ko", "saw" } -- (ko: choked out, not killed. saw: has seen her, and can say so)
	local carFields = string.split("type x y ang hp col speed lights", " ")
	local function group(list)
		if not list then return nil end
		local out = {}
		for i, n in list do
			local o = pick(n, { "x", "y", "hp", "ang", "dead", "ko", "mark", "look", "sniper", "base", "arc", "role" })
			o.wps = {}
			for j, w in n.wps or {} do o.wps[j] = { x = w.x, y = w.y, wait = w.wait or 0 } end
			out[i] = o
		end
		return out
	end

	function G.snapshot()
		local p, q, M = G.player, G.active, G.main
		if not p or p.dead then return nil end
		local d = pick(p, playerFields)
		d.saved = os.time(); d.main = M.i; d.stats = table.clone(G.stats); d.tracked = G.tracked
		d.heat = G.heat
		d.police = { target = { x = G.police.target.x, y = G.police.target.y }, unseenT = G.police.unseenT, spawnT = G.police.spawnT }
		d.magic = { mend = G.magic.mend, feather = G.magic.feather, veil = G.magic.veil, rebirthAt = G.magic.rebirthAt, cd = table.clone(G.magic.cd) }
		d.storyGroup = group(M.steps[M.i] and M.steps[M.i].mob)
		d.con, d.sites = {}, {}
		for i, c in G.contracts do
			d.con[i] = { c.done, c.clean == true, c.paid, c.alerted }
			d.sites[i] = {}
			for j, n in c.roster do d.sites[i][j] = pick(n, siteFields) end
		end
		d.lampsOut = {}
		for i, l in G.lampsOut do d.lampsOut[i] = { l.x, l.y } end
		d.done = {}
		for _, v in G.quests do if v.state == "done" then table.insert(d.done, v.id) end end
		if q then d.active = { id = q.id, step = q.step, t = q.t, group = group(q.mob), car = q.car and pick(q.car, carFields) or nil } end
		if p.car then d.driving = (q and p.car == q.car) and "job" or pick(p.car, carFields) end
		d.tutorialSeen = G.tutorialSeen == true
		return d
	end
	function G.save()
		local d = G.snapshot()
		if not d then return false end
		if G.saveHook then G.saveHook(G.slot, d) end
		return true
	end

	local function restoreGroup(list, quest)
		local out = {}
		for i, o in list do
			local n = G.makeNpc("guard", o.x, o.y, { hp = o.hp, ang = o.ang, dead = o.dead, ko = o.ko, mark = o.mark, look = o.look, wps = o.wps, quest = quest, speed = 32, sniper = o.sniper, base = o.base, arc = o.arc, role = o.role, lock = o.sniper and 0 or nil })
			if n.dead then n.state = "dead" else table.insert(G.npcs, n) end
			out[i] = n
		end
		return out
	end
	local function restoreCar(o, quest)
		-- Avoid spawning a parked vehicle or traffic on top of the saved car.
		G.cars = G.filter(G.cars, function(c) return c.quest ~= nil or hypot(c.x - o.x, c.y - o.y) > 40 end)
		local c = G.addCar(o.type, o.x, o.y, o.ang)
		for _, k in carFields do if o[k] ~= nil then c[k] = o[k] end end
		c.quest = quest
		return c
	end

	-- Rebuild the world from a snapshot. Returns true, or false and the world is a new game.
	function G.restore(d)
		if type(d) ~= "table" or type(d.main) ~= "number" or type(d.con) ~= "table" or type(d.done) ~= "table" then return false end
		local ok = pcall(function()
			G.resetWorld()
			local p, M = G.player, G.main
			for _, k in playerFields do if d[k] ~= nil then p[k] = d[k] end end
			for k, v in d.stats or {} do G.stats[k] = v end
			G.time = G.stats.time
			for k, v in d.magic or {} do G.magic[k] = v end
			G.heat = d.heat or 0
			for k, v in d.police or {} do G.police[k] = v end
			for i, c in G.contracts do
				local s = d.con[i]
				if s then
					c.done = s[1] == true; c.clean = s[2] == true; c.paid = s[3] or 0; c.alerted = s[4] == true
					-- Matched by place in the roster.
					local saved = d.sites and d.sites[i]
					if saved and #saved <= #c.roster then -- (a save from before a site was given more men has fewer: the new ones start fresh)
						for j, n in c.roster do
							if not saved[j] then break end
							for _, k in siteFields do if saved[j][k] ~= nil then n[k] = saved[j][k] end end
							if n.dead then n.state = "dead"; n.path = nil; n.torch = false; n.hidden = true end -- (long cold: nobody is going to find them now)
						end
					end
					if c.done then G.npcs = G.filter(G.npcs, function(n) return n ~= c.target end) end
				end
			end
			-- the fallen at a site are not walking about; those still lying there can be dragged
			for _, c in G.contracts do
				for _, n in c.roster do
					if n.dead then
						G.npcs = G.filter(G.npcs, function(o) return o ~= n end)
					end
				end
			end
			if d.lampsOut then G.lampsRestore(d.lampsOut) end
			G.tracked = d.tracked or 1
			if not G.contracts[G.tracked] then G.tracked = 1 end
			local doneSet = {}
			for _, id in d.done do doneSet[id] = true end
			for _, q in G.quests do if doneSet[q.id] then q.state = "done" end end
			M.i = math.max(1, math.min(d.main, #M.steps + 1)) -- one past the end means free roam
			if d.storyGroup and M.steps[M.i] then M.steps[M.i].mob = restoreGroup(d.storyGroup, "main" .. M.i) end
			local a, q = d.active, nil
			if a then for _, v in G.quests do if v.id == a.id then q = v; break end end end
			if q then
				G.active = q
				q.state = "active"; q.step = a.step or 1; q.t = a.t or 0
				if a.group then q.mob = restoreGroup(a.group, q.id) end
				if q.type == "bounty" or q.type == "hit" then q.npc = q.mob[1] end
				if a.car then q.car = restoreCar(a.car, q.id) end
			end
			if d.driving then
				p.car = d.driving == "job" and q.car or restoreCar(d.driving)
				p.car.mode = "player"; p.car.temp = true
			elseif p.z < 16 then
				G.cars = G.filter(G.cars, function(c) return c.quest ~= nil or hypot(c.x - p.x, c.y - p.y) > 30 end)
			end
			G.tutorialSeen = d.tutorialSeen == true
			G.msg("Welcome back.", 3)
		end)
		if not ok then G.resetWorld(); return false end
		return true
	end
end
