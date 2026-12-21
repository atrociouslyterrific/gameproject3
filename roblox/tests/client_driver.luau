-- (appended to the client's modules by tests/client.sh: runs the client against the mock engine)
local function check(ok, what) if not ok then error("FAILED: " .. what, 2) end; print("ok   " .. what) end
local G
local clientScript = Mock.new("LocalScript", "TsubakiClient")
for name in MODS do if name ~= "init" then local m = Mock.new("ModuleScript", name); m.Parent = clientScript end end
local folder = game:GetService("ReplicatedStorage"):WaitForChild("Tsubaki")
local sim = Mock.new("ModuleScript", "Sim"); sim.Parent = folder
Mock.new("RemoteFunction", "Load").Parent = folder; Mock.new("RemoteEvent", "Save").Parent = folder
local cache = {}
local function req(inst)
	if inst == sim then
		return function(g)
			G = g
			for _, n in { "World", "City", "Sites", "Heights", "Npc", "Civ", "Vehicles", "Army", "Street", "Player", "Quests", "Magic", "Tutorial", "Saves" } do (require("../src/shared/Sim/" .. n) :: any)(g) end
			return g
		end
	end
	local n = inst.Name
	if cache[n] == nil then cache[n] = MODS[n](inst, req) or false end
	return cache[n]
end
math.randomseed(11)
MODS.init(clientScript, req)
check(Mock.render ~= nil, "client starts and binds its frame loop")
print("     parts built for the skyline and the first streets:", Mock.count.Part, "wedges", Mock.count.WedgePart, "lights", Mock.count.PointLight)
check(Mock.count.Part > 4000, "the city is there")

local K, U = Enum.KeyCode, Enum.UserInputType
local function fire(ev, ...) for _, fn in Mock.events[ev] do fn(...) end end
local function down(k) fire("InputBegan", { UserInputType = U.Keyboard, KeyCode = k }, false) end
local function up(k) fire("InputEnded", { UserInputType = U.Keyboard, KeyCode = k }) end
local function tap(k) down(k); up(k) end
local function mouse(btn, on) fire(on and "InputBegan" or "InputEnded", { UserInputType = btn }, false) end
local function frames(sec) local t = 0; while t < sec do Mock.render(1 / 30); t += 1 / 30 end end
local function click(text)
	for i = #Mock.buttons, 1, -1 do
		local b = Mock.buttons[i]
		if not rawget(b, "_dead") and b.Text:find(text, 1, true) then for _, fn in b.Activated.list do fn() end; return true end
	end
	error("no button says " .. text)
end

frames(0.5) -- the title screen, over the safehouse
click("New game")
local p = G.player
check(G.tutorial.on, "new game starts, with the tutorial")
local y0 = p.y
down(K.W); frames(5); up(K.W)
check(p.y > y0 + 60, "W walks her out of the door (the camera looks south)  y +" .. math.floor(p.y - y0))
Mock.mouseDX = 40; frames(0.5); Mock.mouseDX = 0
check(math.abs(G.cam.yaw - math.pi / 2) > 0.5, "the mouse turns the camera")
down(K.LeftShift); down(K.W); frames(1.5); tap(K.Space); frames(1.2); up(K.W); up(K.LeftShift)
tap(K.C); down(K.A); frames(1); up(K.A); tap(K.C)
mouse(U.MouseButton1, true); frames(0.1); mouse(U.MouseButton1, false); frames(0.4)
check(p.armed, "a click draws the pistol")
mouse(U.MouseButton2, true); mouse(U.MouseButton1, true); frames(0.2); mouse(U.MouseButton1, false); frames(0.6); mouse(U.MouseButton2, false)
check(G.stats.shots >= 1, "and the next fires it  (" .. G.stats.shots .. " shots)")
tap(K.One); mouse(U.MouseButton1, true); frames(0.1); mouse(U.MouseButton1, false); frames(0.6)
fire("InputChanged", { UserInputType = U.MouseWheel, Position = { Z = -1 } }); frames(0.2)
down(K.Q); frames(0.5); check(G.coinPreview ~= nil, "holding Q shows where a coin would go"); up(K.Q); frames(1)
check(p.coins == 2, "letting go throws it")
tap(K.U); frames(0.5); tap(K.U); tap(K.X); frames(0.5); tap(K.H); tap(K.R); frames(0.3)
tap(K.M); frames(0.3); check(G.showMap, "M opens the map"); tap(K.M); check(not G.showMap, "and closes it")
tap(K.J); frames(0.3); tap(K.J); tap(K.P); frames(0.3); tap(K.P); frames(0.2)
-- the dealer and the parlour
p.yen = 500000
G.openShop(); frames(0.2); click("Buy"); frames(0.2); tap(K.E)
G.openInk(); frames(0.2); click("Ink"); frames(0.2); tap(K.E); frames(0.2)
for _, t in G.TATTOOS do G.grantInk(t.id) end
p.slots = { "hebi", "kitsune", "tora", "raijin", "fujin" }
for _, k in { K.Z, K.T, K.G, K.B, K.Y } do p.ki = 100; tap(k); frames(0.7) end
p.slots = { "ryu", "tengu", "kage", "koi", "tsuru" }; G.magic.cd = {}
for _, k in { K.Six, K.Seven, K.Eight, K.Nine, K.Zero } do p.ki = 100; tap(k); frames(1.2) end
check((G.stats.spells or 0) >= 8, "spells cast and drawn  (" .. (G.stats.spells or 0) .. ")")
frames(4)
-- people: a guard who has seen her, a dead one, the police
local g = nil
for _, n in G.npcs do if n.kind == "guard" and not n.dead then g = n; break end end
p.x = g.x + 40; p.y = g.y; p.z = 0; frames(3)
G.kill(g); frames(1)
G.report(3, 0, p.x, p.y); G.spawnPoliceCar({ x = p.x, y = p.y }); frames(4)
check(G.heat >= 3, "the police are after her; the HUD and the radar draw it")
-- a car
local c = G.cars[1]
for _, o in G.cars do if o.mode == "parked" then c = o; break end end
G.clearHeat(true); G.clearPolice()
p.x = c.x + 20; p.y = c.y; p.z = 0; p.hp = 100; frames(0.1); tap(K.E); frames(0.2)
check(p.car ~= nil, "E gets into a parked car")
down(K.W); frames(3); up(K.W); down(K.Space); frames(1.5); up(K.Space); tap(K.E); frames(1)
check(p.car == nil, "and out again")
-- death, the ending, saving and coming back
for _ = 1, 4 do if not p.dead then G.hurtPlayer(999); frames(0.3) end end; check(p.dead, "she can die (once the phoenix has had its turn)"); tap(K.Return); frames(0.5); check(not G.player.dead, "Enter gets her up")
G.endGame(); frames(0.3); click("Keep walking"); frames(0.3)
tap(K.P); frames(0.2); click("Save and quit"); frames(0.3)
check(Mock.saved ~= nil and Mock.savedSlot == G.slot, "the save went to the server  (slot " .. G.slot .. ")")
click("Continue"); frames(1)
check(G.player.yen == Mock.saved.yen, "Continue restores it")
-- a long walk across town, so that streets are built and taken away
p = G.player; p.x = 150 * 32; p.y = 60 * 32
for i = 1, 60 do p.x += 64; frames(0.1) end
frames(2)
print("     in all:", Mock.count.Part, "parts,", Mock.count.Model, "models,", Mock.count.played or 0, "sounds played")
print("CLIENT OK")
do -- how much is standing at once
	local n, lit = 0, 0
	local function walk(o) for _, c in o._kids do if c._class == "Part" or c._class == "WedgePart" then n += 1 end; if c._class == "PointLight" and c.Enabled then lit += 1 end; walk(c) end end
	walk(workspace)
	print("     standing now:", n, "parts,", lit, "lights lit")
	local k = workspace:FindFirstChild("Kagero")
	local function count(o) local c = 0; local function w(x) for _, ch in x._kids do if ch._class == "Part" or ch._class == "WedgePart" then c += 1 end; w(ch) end end; w(o); return c end
	print("     of which the skyline:", count(k.Static), " streets near her:", count(k.Chunks), "in", #k.Chunks._kids, "chunks")
end

do -- the towers: every stack of storeys is its rectangle less the corners cut from it, and stays inside the building's tiles
	local towers, megas = 0, 0
	for _, b in G.buildings do
		local v = b.view
		if #v.tiers > 1 then towers += 1 end
		if v.crown then megas += 1 end
		for _, t in v.tiers do
			local area = 0
			for _, Q in t.slabs do
				area += (Q.x1 - Q.x0) * (Q.z1 - Q.z0)
				assert(Q.x0 >= v.R.X0 and Q.x1 <= v.R.X1 and Q.z0 >= v.R.Z0 and Q.z1 <= v.R.Z1 and Q.x1 > Q.x0 and Q.z1 > Q.z0, "a slab outside its building")
			end
			local want = (v.W - 2 * t.inn) * (v.D - 2 * t.inn)
			for _, n in t.notch do want -= n * n end
			assert(math.abs(area - want) < 0.01, "a tier's boxes do not add up to its outline")
		end
		assert(#v.tiers == 0 or math.abs(v.tiers[#v.tiers].y1 - b.h) < 0.01, "the tiers stop short of the roof")
	end
	check(towers > 500 and megas > 100, "towers are stacked in tiers  (" .. towers .. " stepped towers, " .. megas .. " with a crown)")
end

do -- the street: tiled roofs are hips, the junctions have their signals, and the far towers stand out in the bay
	check((Mock.count.CornerWedgePart or 0) >= 4 * 7, "tiled roofs are hipped  (" .. (Mock.count.CornerWedgePart or 0) .. " corner pieces)")
	check(#G.street.poles > 1000 and #G.street.signals > 500 and #G.street.curbs > 1000, "poles, signals and kerb furniture are listed  (" .. #G.street.poles .. ", " .. #G.street.signals .. ", " .. #G.street.curbs .. ")")
	local h = G.buildings[1]
	for _, b in G.buildings do if b.hip then h = b; break end end
	local hp = h.hip
	check(math.abs(G.topAt((hp.x0 + hp.x1) / 2, (hp.z0 + hp.z1) / 2) - (hp.y + hp.rise)) < 0.01, "a hip roof is highest along its ridge")
end
