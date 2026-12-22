--!nolint
-- TSUBAKI 椿 — Kagerō City, on Roblox. The whole game runs here, on the client: the simulation (ReplicatedStorage.Tsubaki.Sim,
-- a port of the web game's js/ folder) decides everything, and the modules beside this script draw what it says and feed it
-- the keyboard and mouse. The server only keeps the save slots.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local UserInputService = game:GetService("UserInputService")
local StarterGui = game:GetService("StarterGui")
local Lighting = game:GetService("Lighting")

local player = Players.LocalPlayer
local folder = ReplicatedStorage:WaitForChild("Tsubaki")

-- ---------------------------------------------------------------- the screen
local gui = Instance.new("ScreenGui")
gui.Name = "Tsubaki"; gui.ResetOnSpawn = false; gui.IgnoreGuiInset = true; gui.DisplayOrder = 10; gui.ZIndexBehavior = Enum.ZIndexBehavior.Global
gui.Parent = player:WaitForChild("PlayerGui")
local loading = Instance.new("TextLabel")
loading.Size = UDim2.fromScale(1, 1); loading.BackgroundColor3 = Color3.fromRGB(8, 9, 13); loading.TextColor3 = Color3.fromRGB(217, 178, 95); loading.Font = Enum.Font.GothamBold; loading.TextSize = 22; loading.ZIndex = 50
loading.Text = "椿  building Kagerō City…"; loading.Parent = gui
task.spawn(function() -- Roblox's own furniture is not wanted: there is no avatar, no backpack, no leaderboard
	for try = 1, 20 do
		local ok = pcall(function()
			for _, t in { Enum.CoreGuiType.PlayerList, Enum.CoreGuiType.Backpack, Enum.CoreGuiType.Health, Enum.CoreGuiType.EmotesMenu, Enum.CoreGuiType.Chat } do StarterGui:SetCoreGuiEnabled(t, false) end
		end)
		pcall(function() StarterGui:SetCore("ChatActive", false) end)
		if ok and try > 6 then break end -- (said several times over: the chat window comes up late)
		task.wait(0.5)
	end
end)
task.spawn(pcall, function() -- nor its chat window: the game is played alone
	local tcs = game:GetService("TextChatService")
	local w, b = tcs:WaitForChild("ChatWindowConfiguration", 5), tcs:WaitForChild("ChatInputBarConfiguration", 5)
	if w then w.Enabled = false end
	if b then b.Enabled = false end
end)
Lighting.FogColor = Color3.fromRGB(14, 17, 30); Lighting.FogStart = 250; Lighting.FogEnd = 1500

-- ---------------------------------------------------------------- the game
local G = require(folder:WaitForChild("Sim"))({})
require(script.Audio)(G)
local City = require(script.CityView)(G)
local Avatar = require(script.Avatar)(G)
local Figures = require(script.Figures)(G)
local SpellFx = require(script.SpellFx)(G)
local Cars = require(script.CarView)(G)
local Cam = require(script.Camera)(G)
if Avatar.setCamera then Avatar.setCamera(Cam) end
local Fx = require(script.Fx)(G)
local Threats = require(script.Threats)(G)
local Markers = require(script.Markers)(G)
local Sky = require(script.Sky)(G)
local Hud = require(script.Hud)(G, gui)
local Menus = require(script.Menus)(G, gui)

local state = "loading" -- loading, title, play, pause, shop, ink, dead, end
local info = { slots = {}, tutorialSeen = false, persistent = false }
local saveEv = nil
G.saveHook = function(slot, d)
	info.slots[tostring(slot)] = d
	if d.tutorialSeen then info.tutorialSeen = true end
	if saveEv then saveEv:FireServer(slot, d) end
end

local keys, mouseDown, crouch, jumpQ, coinAt = {}, false, false, false, nil
local clearMore
local function clearInput() table.clear(keys); mouseDown = false; jumpQ = false; coinAt = nil; G.aiming = false; G.coinPreview = nil; if clearMore then clearMore() end end
local function reading() return G.showMap or G.showLog end
local function ahead() local p = G.player; return { x = p.x + math.cos(G.cam.yaw) * 300, y = p.y + math.sin(G.cam.yaw) * 300 } end
local function page(which) -- the map, the journal, or neither
	G.showMap = which == "map"; G.showLog = which == "log"
	clearInput()
	if which == "map" then Menus.map() elseif which == "log" then Menus.journal() else Menus.close() end
end

-- Two things that make her hands feel quicker. A cut turns her to whoever is close and near the middle of the view, and she
-- keeps facing them for a moment, so a blade need not be lined up like a gun. And a click or a V that comes a little too
-- soon — while the last cut or shot is still finishing — is remembered and made the moment she is free.
local lock, lockT, wantAtk, wantMelee = nil, 0, nil, nil
local function cutAt()
	local p = G.player
	local yaw, best, bestD = G.cam.yaw, nil, 0.8
	for _, n in G.npcs do
		if not n.dead and not n.gone then
			local dx, dy = n.x - p.x, n.y - p.y
			local d = math.sqrt(dx * dx + dy * dy)
			if d > 1 and d < 62 and math.abs((n.z or 0) - (p.z or 0)) < 20 then
				local off = math.abs((math.atan2(dy, dx) - yaw + math.pi) % (2 * math.pi) - math.pi)
				if off < bestD then best, bestD = n, off end
			end
		end
	end
	if best then lock = best; lockT = 0.3; p.ang = math.atan2(best.y - p.y, best.x - p.x) end
end
local function ready() local p = G.player; return p.cd <= 0 and p.reloadT <= 0 and not (p.dead or p.car or p.climb or p.leap) end
local function attack()
	local p = G.player
	if not ready() and p.armed then wantAtk = os.clock(); return end
	if p.armed and G.WEAPONS[p.cur].melee then cutAt() end
	local a = ahead(); G.actAttack(a.x, a.y, true)
end
local function melee()
	if not ready() then wantMelee = os.clock(); return end
	cutAt(); G.actMelee()
end
clearMore = function() lock = nil; lockT = 0; wantAtk = nil; wantMelee = nil end

local showTitle
local function resume() clearInput(); Menus.close(); state = "play" end
local function pause()
	if state ~= "play" then return end
	page(nil); state = "pause"
	Menus.pause({
		resume = resume,
		save = function() return G.save() end,
		quit = function() G.save(); showTitle() end,
	})
end
local function start(slot, data, tutorial)
	G.slot = slot
	if not (data and G.restore(data)) then
		G.resetWorld()
		if tutorial then G.startTutorial() end
	end
	crouch = G.player.sneak == true
	G.camSnap(); resume()
	G.save()
end
function showTitle()
	state = "title"; clearInput()
	G.showMap = false; G.showLog = false
	Menus.title(info, start)
end
local Respawn = require(script.Respawn)(G, gui)
G.playerDied = function()
	if state == "dead" then return end
	state = "dead"; page(nil)
	if G.sfx.lose then G.sfx.lose() end
	Menus.dead(function() G.respawn(); crouch = false; G.camSnap(); resume(); Respawn.play() end)
end
G.endGame = function()
	if state == "end" then return end
	state = "end"; page(nil); G.sfx.win(); G.save()
	Menus.ending({ roam = resume, quit = function() G.save(); showTitle() end })
end
G.openShop = function() state = "shop"; clearInput(); Menus.shop(resume) end
G.openInk = function() state = "ink"; clearInput(); Menus.ink(resume) end
G.openFixer = function() state = "fixer"; clearInput(); Menus.fixer(resume) end
G.toggleView = function() Cam.toggle() end

-- ---------------------------------------------------------------- keyboard and mouse
local K = Enum.KeyCode
local SPELL = { [K.Z] = 1, [K.T] = 2, [K.G] = 3, [K.B] = 4, [K.Y] = 5, [K.Six] = 1, [K.Seven] = 2, [K.Eight] = 3, [K.Nine] = 4, [K.Zero] = 5 }
local SLOT = { [K.One] = 1, [K.Two] = 2, [K.Three] = 3, [K.Four] = 4, [K.Five] = 5 }
local function keyDown(code)
	if code == K.P then
		if reading() then page(nil) elseif state == "play" then pause() elseif state == "pause" then resume() end
		return
	end
	if code == K.N and G.audio and G.audio.toggleMute then G.audio.toggleMute(); return end -- sound on and off, anywhere
	if state == "pause" and code == K.L then G.save(); showTitle(); return end -- save and quit to the title
	if state == "dead" and (code == K.Return or code == K.KeypadEnter) then G.respawn(); crouch = false; G.camSnap(); resume(); Respawn.play(); return end
	if (state == "shop" or state == "ink" or state == "fixer") and code == K.E then resume(); return end
	if state ~= "play" then return end
	if code == K.M then return page(not G.showMap and "map" or nil) end
	if code == K.J then return page(not G.showLog and "log" or nil) end
	if reading() then return end
	keys[code] = true
	if code == K.K then if G.save() then G.msg("Saved.", 2) end
	elseif code == K.Backspace then G.questFail("Job abandoned.")
	elseif code == K.Tab then
		local n = #G.contracts
		for i = 1, n do local k = (G.tracked - 1 + i) % n + 1; if not G.contracts[k].done then G.tracked = k; break end end
	elseif code == K.E then G.actInteract()
	elseif code == K.F then G.actDrag()
	elseif code == K.Q then
		if G.canThrow() then coinAt = 0 else local a = G.aimPoint(); G.actCoin(a.x, a.y) end
	elseif code == K.R then G.actReload()
	elseif code == K.Space then jumpQ = true
	elseif code == K.V then melee()
	elseif code == K.C then crouch = not crouch
	elseif code == K.X then G.actFocus()
	elseif code == K.H then G.actHolster()
	elseif code == K.U then G.toggleView()
	elseif code == K.LeftBracket or code == K.RightBracket then -- how fast the mouse turns her
		Cam.sens = math.clamp(Cam.sens * (code == K.RightBracket and 1.2 or 1 / 1.2), 0.0042 * 0.2, 0.0042 * 5)
		G.msg(string.format("Mouse speed %d%%", math.floor(Cam.sens / 0.0042 * 100 + 0.5)), 1.5)
	elseif code == K.I then G.tutorialSkip()
	elseif code == K.O then G.tutorialToggle()
	elseif SLOT[code] then -- a weapon's key draws it; the same key again, with nothing else to turn to, puts it away
		local was, out = G.player.cur, G.player.armed
		G.actSwitch(SLOT[code])
		if out and G.player.cur == was then G.actHolster() end
	elseif SPELL[code] then G.castSpell(SPELL[code]) end
end
local function keyUp(code)
	keys[code] = nil
	if code == K.Q and coinAt then
		coinAt = nil
		if state == "play" and not reading() and G.canThrow() then local a = G.aimPoint(); G.actCoin(a.x, a.y, G.coinPreview) end
		G.coinPreview = nil
	end
end
-- on a phone or a tablet: a stick, a thumb to look with, and a button for every key (see Touch)
local Touch = require(script.Touch)(G, {
	keyDown = function(code) keyDown(code) end, keyUp = function(code) keyUp(code) end,
	fire = function(on) mouseDown = on; if on and state == "play" and not reading() then attack() end end,
	look = function(dx, dy) Cam.look(dx, dy) end,
	playing = function() return state == "play" and not reading() end,
	rects = function() return Hud.rects end,
})
UserInputService.InputBegan:Connect(function(input, typing)
	if input.UserInputType == Enum.UserInputType.Keyboard then
		if typing and UserInputService:GetFocusedTextBox() then return end
		keyDown(input.KeyCode)
	elseif state == "play" and not reading() then
		if input.UserInputType == Enum.UserInputType.MouseButton1 then
			mouseDown = true; attack()
		elseif input.UserInputType == Enum.UserInputType.MouseButton2 then G.aiming = true end
	end
end)
UserInputService.InputEnded:Connect(function(input)
	if input.UserInputType == Enum.UserInputType.Keyboard then keyUp(input.KeyCode)
	elseif input.UserInputType == Enum.UserInputType.MouseButton1 then mouseDown = false
	elseif input.UserInputType == Enum.UserInputType.MouseButton2 then G.aiming = false end
end)
UserInputService.InputChanged:Connect(function(input)
	if input.UserInputType == Enum.UserInputType.MouseWheel and state == "play" and not reading() then
		G.actSwitch(input.Position.Z < 0 and "next" or "prev")
	end
end)
UserInputService.WindowFocusReleased:Connect(function() if G.touring then return end; if state == "play" then pause() else clearInput() end end)

-- ---------------------------------------------------------------- every frame
local inp = { mx = 0, my = 0, sneak = false, run = false, drop = false, brake = false, jump = false, climb = false, fire = false, aimX = 0, aimY = 0, hold = false }
local function frame(dt)
	dt = math.min(0.05, dt)
	local playing = state == "play" and not reading()
	Hud.setTouch(Touch.wanted())
	Touch.update(state, reading())
	UserInputService.MouseBehavior = playing and Enum.MouseBehavior.LockCenter or Enum.MouseBehavior.Default
	UserInputService.MouseIconEnabled = not playing
	local p = G.player
	if playing then
		local d = UserInputService:GetMouseDelta()
		Cam.look(d.X, d.Y)
		local turn, tilt = (keys[K.Right] and 1 or 0) - (keys[K.Left] and 1 or 0), (keys[K.Down] and 1 or 0) - (keys[K.Up] and 1 or 0)
		if turn ~= 0 or tilt ~= 0 then Cam.look(turn * 520 * dt, tilt * 320 * dt) end
		local run = keys[K.LeftShift] == true or keys[K.RightShift] == true or Touch.run == true
		if run or p.car then crouch = false end -- running, or getting into a car, stands you up
		local f, s = (keys[K.W] and 1 or 0) - (keys[K.S] and 1 or 0), (keys[K.D] and 1 or 0) - (keys[K.A] and 1 or 0)
		f = math.clamp(f + Touch.f, -1, 1); s = math.clamp(s + Touch.s, -1, 1)
		local yaw = Cam.yaw
		local cy, sy, a = math.cos(yaw), math.sin(yaw), ahead()
		G.cam.yaw = yaw
		if wantAtk and os.clock() - wantAtk > 0.4 then wantAtk = nil end
		if wantMelee and os.clock() - wantMelee > 0.4 then wantMelee = nil end
		if (wantAtk or wantMelee) and ready() then
			if wantMelee then wantMelee = nil; wantAtk = nil; melee() else wantAtk = nil; attack() end
		end
		if lockT > 0 then
			lockT -= dt
			if lock and not lock.gone and lockT > 0 then a = { x = lock.x, y = lock.y } else lock = nil; lockT = 0 end
		end
		-- on foot W is "away from the camera"; in a car W is the accelerator and A/D steer
		inp.mx = p.car and s or cy * f - sy * s; inp.my = p.car and -f or sy * f + cy * s
		inp.sneak = crouch; inp.run = run; inp.drop = run; inp.brake = keys[K.Space] == true; inp.jump = jumpQ; inp.climb = keys[K.Space] == true
		inp.fire = mouseDown; inp.aimX = a.x; inp.aimY = a.y; inp.hold = keys[K.F] == true
		G.updateWorld(dt, inp)
		p = G.player
		if coinAt then coinAt += dt end
		if coinAt and coinAt > 0.18 and G.canThrow() then local q = G.aimPoint(); G.coinPreview = G.coinPath(q.x, q.y) else G.coinPreview = nil end -- Q held: where the coin would go
		jumpQ = false
	end
	if state == "play" then G.updateTutorial(dt) end -- (with the map or the journal open as well: opening them is one of the lessons)
	local live = (playing or state == "dead") and dt or 0
	local first = Cam.update(dt)
	City.update(p.x, p.y, p.z, 1)
	Avatar.update(live, first == true)
	Figures.update(live, first)
	Cars.update(live)
	Fx.update(live)
	Threats.update(live); Markers.update(dt)
	do local wide = Respawn.update(dt); if wide > 0 and workspace.CurrentCamera then workspace.CurrentCamera.FieldOfView = math.min(110, workspace.CurrentCamera.FieldOfView + wide) end end
	SpellFx.update(live)
	Sky.update(dt, live); G.audio.update(dt, live > 0)
	Hud.show(state == "play" or state == "pause" or state == "dead")
	if state ~= "loading" and state ~= "title" then Hud.update(dt) end
	if Menus.tick then Menus.tick() end
end

-- ---------------------------------------------------------------- begin
City.buildStatic(function(done, total) loading.Text = string.format("椿  building Kagerō City…  %d%%", math.floor(done / total * 80)) end)
G.resetWorld(); G.camSnap()
do -- the streets around the safehouse, before the curtain goes up
	local p = G.player
	local left = City.update(p.x, p.y, p.z, 1)
	local total = math.max(1, left)
	while left > 0 do
		left = City.update(p.x, p.y, p.z, 2)
		loading.Text = string.format("椿  building Kagerō City…  %d%%", 80 + math.floor((1 - left / total) * 20))
		task.wait()
	end
end
task.spawn(function() -- the save slots, from the server
	local ok, res = pcall(function()
		local fn = folder:WaitForChild("Load", 10)
		saveEv = folder:WaitForChild("Save", 10)
		return fn and fn:InvokeServer() or nil
	end)
	if ok and type(res) == "table" and type(res.slots) == "table" then
		for k, v in res.slots do if info.slots[k] == nil then info.slots[k] = v end end
		info.tutorialSeen = info.tutorialSeen or res.tutorialSeen == true; info.persistent = res.persistent == true
		if state == "title" then showTitle() end
	end
end)
Hud.show(false)
loading:Destroy()
showTitle()
RunService:BindToRenderStep("Tsubaki", Enum.RenderPriority.Camera.Value + 1, frame)
do -- a scripted play-through, for looking the game over in Studio: only there, and only in the test place, which alone carries it
	local auto = script:FindFirstChild("AutoPlay")
	if auto and RunService:IsStudio() then
		task.spawn(require(auto), { G = G, Cam = Cam, start = start, keyDown = keyDown, keyUp = keyUp, attack = attack, touch = Touch,
			fire = function(v) mouseDown = v end, state = function() return state end })
	end
end
