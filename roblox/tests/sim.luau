--!nolint
-- Headless check of the simulation: luau tests/sim.luau   (run from the roblox/ folder)
local G = {}
for _, name in { "World", "City", "Sites", "Heights", "Npc", "Civ", "Vehicles", "Street", "Player", "Quests", "Magic", "Tutorial", "Saves" } do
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
-- a long soak: nothing should throw
inp.my = 1; inp.run = true
run(90, function(t) inp.mx = math.sin(t * 0.3); inp.aimX = p.x + math.cos(t) * 100; inp.aimY = p.y + math.sin(t) * 100; if math.floor(t * 30) % 200 == 0 then G.actAttack(inp.aimX, inp.aimY, true) end end)
check(true, "ninety seconds of running about and shooting, without an error")
print("ALL OK")
