--!nolint
-- Headless check of the simulation: luau tests/sim.luau   (run from the roblox/ folder)
local G = {}
for _, name in { "World", "City", "Sites", "Heights", "Npc", "Civ", "Vehicles", "Army", "Street", "Player", "Quests", "Magic", "Tutorial", "Saves" } do
	(require("../src/shared/Sim/" .. name) :: any)(G)
end
local function check(ok, what) if not ok then error("FAILED: " .. what, 2) end; print("ok   " .. what) end

-- the city: the same one the web game builds (figures taken from running js/world.js, city.js and sites.js under node)
local sum, counts = 0, {}
for i = 0, G.MW * G.MH - 1 do local t = buffer.readu8(G.map, i); sum = (sum * 31 + t) % 2147483647; counts[t] = (counts[t] or 0) + 1 end
print("map checksum", sum, "buildings", #G.buildings, "lights", #G.lights, "props", #G.props, "park", #G.parkSpots, "cover", #G.coverSpots, "cells", #G.cells)
local EXPECT = { sum = 1976955968, buildings = 2555, lights = 3103, park = 233 }
if EXPECT then
	check(sum == EXPECT.sum, "map matches the web game tile for tile")
	check(#G.buildings == EXPECT.buildings and #G.lights == EXPECT.lights and #G.parkSpots == EXPECT.park, "same buildings, lights and parking")
end

math.randomseed(7)
local saved = nil
G.saveHook = function(_, d) saved = d end
G.resetWorld()
check(#G.npcs > 60 and #G.cars > 30 and #G.quests > 80, "world spawns people, cars and jobs")
check(#G.contracts == 5 and #G.main.steps == 11, "five contracts, eleven story steps")
local p = G.player
local inp = { mx = 0, my = 0, sneak = false, run = false, drop = false, brake = false, jump = false, climb = false, fire = false, aimX = p.x, aimY = p.y + 100, hold = false }
local function run(sec, fn) local t = 0; while t < sec do if fn then fn(t) end; G.updateWorld(1 / 30, inp); G.updateTutorial(1 / 30); t += 1 / 30 end end

-- walk out of the safehouse door (south) and down the path
inp.my = 1; run(6); inp.my = 0
check(p.y > G.pois.safehouse.y + 60, "walked out of the safehouse  (y " .. math.floor(p.y) .. ")")
check(G.districtAt(p.x, p.y) == "Tsubaki-sō 椿荘", "district name")
-- jump, and climb a building
inp.jump = true; run(0.05); inp.jump = false; check(p.air, "jump leaves the ground"); run(1.5); check(not p.air and p.z == 0, "and lands")
local b = G.buildings[1]
for _, c in G.buildings do if c.style == "apartment" and c.x0 < 40 and c.y0 > 80 then b = c; break end end
p.x = (b.x0 + b.x1 + 1) / 2 * 32; p.y = (b.y1 + 1) * 32 + 12; p.z = 0
inp.my = -1; inp.climb = true; run(12); inp.my = 0; inp.climb = false
check(p.z >= b.h - 1, "climbed a " .. b.h .. "-unit apartment block to the roof  (z " .. math.floor(p.z) .. ")")
-- weapons
p.x, p.y, p.z = G.pois.safehouse.x, G.pois.safehouse.y + 150, 0; p.air = false; p.climb = nil
G.actSwitch(2); check(p.armed and p.cur == "pistol", "pistol drawn")
local g = G.makeNpc("guard", p.x + 80, p.y, { wps = { { x = p.x + 80, y = p.y, wait = 9 } } }); table.insert(G.npcs, g)
inp.aimX, inp.aimY = g.x, g.y; run(0.1); G.actAttack(g.x, g.y, true); run(0.5)
check(g.hp < 100 or g.dead, "a shot lands on a guard  (hp " .. math.floor(g.hp) .. ")")
for _ = 1, 6 do G.actAttack(g.x, g.y, true); run(0.4) end
check(g.dead and #G.bodies >= 1, "and more of them kill him")
run(1); check(p.yen >= 10000, "wallet intact"); 
-- blade, takedown, drag
local g2 = G.makeNpc("guard", p.x + 20, p.y, { wps = { { x = p.x + 20, y = p.y, wait = 99 } } }); g2.ang = 0; table.insert(G.npcs, g2)
inp.aimX, inp.aimY = g2.x, g2.y; p.cd = 0
check(G.stealthTarget() == g2, "someone with his back turned can be taken")
G.actDrag(); check(g2.dead and g2.ko, "choked out"); run(0.8); G.actDrag(); check(p.drag == g2, "and dragged"); G.actDrag()
-- police
G.report(2, 0, p.x, p.y); check(G.heat == 2, "heat raised"); run(4)
local pol = 0; for _, c in G.cars do if c.type == "police" then pol += 1 end end
check(pol > 0, "a patrol car is sent")
G.clearHeat(true); G.clearPolice()
-- cars
local car = G.addCar("sedan", (G.AX[1] + 1) * 32, 60 * 32, math.pi / 2); p.x, p.y = car.x + 20, car.y
local top = 0
G.enterCar(car); inp.my = -1; run(3, function() top = math.max(top, car.speed) end); inp.my = 0
check(p.car == car and top > 100, "driving  (top speed " .. math.floor(top) .. ")")
inp.brake = true; run(2); inp.brake = false; G.exitCar(); check(p.car == nil, "and out again")
-- tattoos
G.grantInk("hebi"); G.castSpell(1); check(p.ki < 100, "a spell costs ki")
-- shop
p.yen = 50000; check(G.buy("smg") and p.own.smg, "the arms dealer sells an SMG")
-- story: the first contract
local t1 = G.contracts[1].target; G.kill(t1); check(G.contracts[1].done and G.main.i == 1, "killing the first target completes the contract"); run(0.2); check(G.main.i == 2, "and the story moves on")
-- save and load
check(G.save() and saved ~= nil, "snapshot taken")
local yen, mi = p.yen, G.main.i
check(G.restore(saved), "snapshot restored"); p = G.player
check(p.yen == yen and G.main.i == mi and p.own.smg and p.ink.hebi and G.contracts[1].done, "and it is the same game")
-- SWAT, the helicopter, marksmen and the hit lists
do
	G.clearHeat(true); G.clearPolice()
	G.report(3, 0, p.x, p.y); run(12)
	local vans = 0; for _, c in G.cars do if c.swat then vans += 1 end end
	local sw = 0; for _, n in G.npcs do if n.swat then sw += 1 end end
	check(vans + sw > 0, "three stars brings SWAT  (" .. vans .. " vans, " .. sw .. " officers)")
	check(#G.helis >= 1, "and the first helicopter")
	G.report(5, 0, p.x, p.y)
	run(40, function() p.hp = 100; p.dead = false; G.police.unseenT = 0 end)
	check(#G.helis >= 3, "at five stars there are several  (" .. #G.helis .. ")")
	local H = G.helis[1]; local h0 = { H.x, H.y }; run(2, function() p.hp = 100 end)
	check(G.hypot(H.x - h0[1], H.y - h0[2]) > 100, "and they fly")
	G.police.fiveT = 59; G.heat = 5; run(2, function() p.hp = 100; p.dead = false end)
	check(G.heat == 6 and G.heatBreak ~= nil, "a minute of five stars alive brings the sixth")
	local strikes, booms = 0, 0
	run(30, function() p.hp = 100; p.dead = false; G.police.unseenT = 0; G.heat = 6; strikes = math.max(strikes, #G.strikes); booms = math.max(booms, #G.booms) end)
	local army = 0; for _, n in G.npcs do if n.army then army += 1 end end
	check(#G.tanks >= 1 and strikes > 0 and booms > 0, "tanks, and things landing  (" .. #G.tanks .. " tanks, " .. army .. " soldiers)")
	G.grantInk("raijin"); p.slots = { "raijin" }; p.ki = 100; G.magic.cd.raijin = 0
	local near = G.helis[1]; near.x, near.y = p.x + 100, p.y; near.down = nil; G.castSpell(1)
	check(near.down == true, "thunder brings a helicopter down")
	if p.dead then G.respawn() end
	G.clearHeat(true); G.clearPolice(); check(G.heli == nil and #G.tanks == 0 and #G.helis == 0, "and it all goes when the police are cleared")
	-- one star: taken in, not shot
	p.hp = 100; p.armed = false; p.yen = 10000
	local cop = G.spawnCop(p.x + 40, p.y); cop.ang = math.pi
	G.report(1, 0, p.x, p.y, cop); cop.state = "alert"; cop.lastSeen = { x = p.x, y = p.y }
	local hp1 = p.hp
	run(6)
	check(G.stats.busts == 1 and p.yen < 10000 and G.heat == 0 and p.hp == hp1, "at one star an officer who reaches her arrests her, and does not shoot")
	local sn = 0; for i, c in G.contracts do sn += #c.snipers; for _, g in c.snipers do print("     sniper", i, math.floor(g.x / 32 * 10) / 10, math.floor(g.y / 32 * 10) / 10) end end
	check(#G.contracts[1].snipers == 0 and #G.contracts[2].snipers == 0 and sn == 9, "marksmen at the last three contracts only")
	local g = G.contracts[5].snipers[1]
	if p.dead then G.respawn() end
	p.hp = 100; p.armor = 0
	p.x = g.x + math.cos(g.base) * 160; p.y = g.y + math.sin(g.base) * 160; p.z = 0; inp.my = 0; inp.mx = 0; inp.run = false
	local locked, las = false, false
	run(9, function() if g.lock > 0 then locked = true end; if g.laser then las = true end; p.x = g.x + math.cos(g.base) * 160; p.y = g.y + math.sin(g.base) * 160 end)
	check(las and locked, "a marksman's laser finds someone standing in it")
	check(p.hp < 100 or p.dead, "and he shoots  (hp " .. math.floor(p.hp) .. ")")
	if p.dead then G.respawn(); p = G.player end
	p.hp = 100; G.clearHeat(true); G.clearPolice()
	for _, f in G.pois.fixers do local n; for _, m in G.npcs do if m.fixer == f then n = m end end; print("     fixer", f.name, math.floor(n.x / 32 * 10) / 10, math.floor(n.y / 32 * 10) / 10, G.free(f.x, f.y, 9)) end
	local f = G.pois.fixers[1]; p.x, p.y, p.z = f.x + 20, f.y, 0; p.car = nil
	if G.active then G.questFail("test") end
	check(G.nearFixer() == f and string.find(G.prompt and G.prompt() or "talk to", "talk to") ~= nil, "a fixer can be talked to")
	local rows, done, total = G.hitList()
	check(#rows == 3 and total == 12 and done == 0, "who offers three names of twelve")
	check(G.takeHit(rows[1].id) and G.active and G.active.type == "hit" and #G.active.mob == 2, "a hit can be taken")
	local q = G.active
	for _, n in q.mob do G.kill(n) end; run(0.2)
	check(q.state == "done" and G.active == nil, "and is done when the name is crossed off")
	rows = G.hitList(); check(#rows == 3 and rows[1].id == "hit1", "the list moves on")
	G.takeHit("hit3"); q = G.active; local ns = 0; for _, n in q.mob do if n.sniper then ns += 1 end end
	check(ns == 1, "a second-tier hit has a marksman")
	G.kill(q.npc); run(0.2); check(G.active == q, "who has to go as well")
	check(G.save() and G.restore(saved), "a hit in progress saves and loads"); p = G.player; q = G.active
	ns = 0; for _, n in q.mob do if n.sniper and not n.dead then ns += 1; G.kill(n) end end; run(0.2)
	check(ns == 1 and G.active == nil, "and the marksman comes back with it")
	G.clearHeat(true); G.clearPolice()
end
-- a long soak: nothing should throw
inp.my = 1; inp.run = true
run(90, function(t) inp.mx = math.sin(t * 0.3); inp.aimX = p.x + math.cos(t) * 100; inp.aimY = p.y + math.sin(t) * 100; if math.floor(t * 30) % 200 == 0 then G.actAttack(inp.aimX, inp.aimY, true) end end)
check(true, "ninety seconds of running about and shooting, without an error")
print("ALL OK")
