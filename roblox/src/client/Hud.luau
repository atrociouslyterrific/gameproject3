--!nolint
-- Hud: what is on the glass while you play — health, ki, how well lit you are, the police, the weapon in hand, messages,
-- the prompt, the crosshair, the marker for where to go, the tattoo bar, the radar and the tutorial card.
local Draw = require(script.Parent.Draw)
local S, hex, arr = Draw.S, Draw.hex, Draw.arr

return function(G, gui)
	local Hud = {}
	local root = Instance.new("Frame"); root.Name = "Hud"; root.Size = UDim2.fromScale(1, 1); root.BackgroundTransparency = 1; root.Parent = gui
	local INK, GOLD, RED, CYAN, WHITE = Color3.fromRGB(10, 11, 16), Color3.fromRGB(217, 178, 95), Color3.fromRGB(255, 60, 75), Color3.fromRGB(0, 240, 255), Color3.new(1, 1, 1)

	local function frame(parent, size, pos, col, tr, anchor)
		local f = Instance.new("Frame")
		f.Size = size; f.Position = pos; f.BackgroundColor3 = col or INK; f.BackgroundTransparency = tr or 0; f.BorderSizePixel = 0
		if anchor then f.AnchorPoint = anchor end
		f.Parent = parent
		return f
	end
	local function text(parent, size, pos, str, ts, col, font, xa, anchor)
		local t = Instance.new("TextLabel")
		t.Size = size; t.Position = pos; t.BackgroundTransparency = 1; t.Text = str or ""; t.TextSize = ts or 16; t.TextColor3 = col or WHITE
		t.Font = font or Enum.Font.GothamMedium; t.TextXAlignment = xa or Enum.TextXAlignment.Left; t.TextStrokeTransparency = 0.55; t.TextWrapped = true
		if anchor then t.AnchorPoint = anchor end
		t.Parent = parent
		return t
	end
	local function bar(parent, pos, w, col, name)
		local back = frame(parent, UDim2.fromOffset(w, 10), pos, INK, 0.35)
		local fill = frame(back, UDim2.fromScale(1, 1), UDim2.fromScale(0, 0), col)
		local l = text(back, UDim2.fromOffset(60, 12), UDim2.fromOffset(w + 8, -1), name, 11, Color3.fromRGB(200, 204, 214))
		return fill, back, l
	end
	Hud.frame, Hud.text = frame, text
	local L, R, C = Enum.TextXAlignment.Left, Enum.TextXAlignment.Right, Enum.TextXAlignment.Center

	-- top left: her, and the light she stands in
	local hp = bar(root, UDim2.fromOffset(20, 20), 200, Color3.fromRGB(220, 60, 70), "体  HP")
	local armor, armorBack = bar(root, UDim2.fromOffset(20, 34), 200, Color3.fromRGB(120, 170, 230), "鎧")
	local ki = bar(root, UDim2.fromOffset(20, 48), 200, Color3.fromRGB(176, 138, 255), "気  KI")
	local light, _, lightName = bar(root, UDim2.fromOffset(20, 70), 200, Color3.fromRGB(240, 230, 170), "")
	local yen = text(root, UDim2.fromOffset(260, 22), UDim2.fromOffset(20, 88), "", 20, GOLD, Enum.Font.GothamBold)
	-- under it: the police
	local heat = text(root, UDim2.fromOffset(320, 22), UDim2.fromOffset(20, 114), "", 18, RED, Enum.Font.GothamBold)
	local evade, evadeBack = bar(root, UDim2.fromOffset(20, 140), 140, Color3.fromRGB(110, 200, 255), "losing them")
	local wit = text(root, UDim2.fromOffset(360, 18), UDim2.fromOffset(20, 156), "", 13, Color3.fromRGB(255, 200, 130))
	-- top middle: where you are, and the big announcements
	local district = text(root, UDim2.fromOffset(600, 34), UDim2.new(0.5, 0, 0, 34), "", 26, WHITE, Enum.Font.GothamBold, C, Vector2.new(0.5, 0))
	local banner = frame(root, UDim2.fromOffset(640, 76), UDim2.new(0.5, 0, 0, 84), INK, 0.3, Vector2.new(0.5, 0))
	local bannerT = text(banner, UDim2.new(1, -20, 0, 34), UDim2.fromOffset(10, 6), "", 24, GOLD, Enum.Font.GothamBlack, C)
	local bannerS = text(banner, UDim2.new(1, -20, 0, 30), UDim2.fromOffset(10, 40), "", 15, WHITE, nil, C)
	-- top right: the work
	local job = text(root, UDim2.fromOffset(380, 22), UDim2.new(1, -20, 0, 196), "", 16, GOLD, Enum.Font.GothamBold, R, Vector2.new(1, 0))
	local jobS = text(root, UDim2.fromOffset(380, 60), UDim2.new(1, -20, 0, 218), "", 13, Color3.fromRGB(214, 216, 224), nil, R, Vector2.new(1, 0))
	jobS.TextYAlignment = Enum.TextYAlignment.Top
	local timer = text(root, UDim2.fromOffset(200, 34), UDim2.new(0.5, 0, 0, 4), "", 26, Color3.fromRGB(255, 230, 120), Enum.Font.GothamBlack, C, Vector2.new(0.5, 0))
	-- bottom right: what is in her hands
	local weapon = text(root, UDim2.fromOffset(340, 26), UDim2.new(1, -20, 1, -74), "", 20, WHITE, Enum.Font.GothamBold, R, Vector2.new(1, 0))
	local ammo = text(root, UDim2.fromOffset(340, 30), UDim2.new(1, -20, 1, -50), "", 24, WHITE, Enum.Font.GothamBlack, R, Vector2.new(1, 0))
	local coins = text(root, UDim2.fromOffset(340, 18), UDim2.new(1, -20, 1, -98), "", 13, GOLD, nil, R, Vector2.new(1, 0))
	-- bottom middle: what E would do, what has just happened, and the tattoos
	local prompt = text(root, UDim2.fromOffset(700, 26), UDim2.new(0.5, 0, 0.5, 90), "", 18, WHITE, Enum.Font.GothamBold, C, Vector2.new(0.5, 0))
	local msgs = {}
	for i = 1, 3 do msgs[i] = text(root, UDim2.fromOffset(760, 22), UDim2.new(0.5, 0, 1, -128 - i * 24), "", 16, WHITE, nil, C, Vector2.new(0.5, 0)) end
	local slots = {}
	for i = 1, 5 do
		local f = frame(root, UDim2.fromOffset(52, 52), UDim2.new(0.5, (i - 3) * 58 - 26, 1, -66), INK, 0.3)
		local st = Instance.new("UIStroke"); st.Thickness = 2; st.Color = WHITE; st.Parent = f
		local k = text(f, UDim2.fromScale(1, 0.72), UDim2.fromScale(0, 0), "", 28, WHITE, Enum.Font.GothamBlack, C)
		local key = text(f, UDim2.fromScale(1, 0.3), UDim2.fromScale(0, 0.7), "", 11, Color3.fromRGB(200, 204, 214), nil, C)
		local cd = frame(f, UDim2.fromScale(1, 0), UDim2.fromScale(0, 1), Color3.new(0, 0, 0), 0.35, Vector2.new(0, 1))
		slots[i] = { f = f, st = st, k = k, key = key, cd = cd }
	end
	local focus = text(root, UDim2.fromOffset(300, 18), UDim2.new(0.5, 0, 1, -90), "", 13, CYAN, nil, C, Vector2.new(0.5, 0))
	-- the crosshair: four ticks that open as her aim does, and a mark when something is hit
	local cross = frame(root, UDim2.fromOffset(2, 2), UDim2.fromScale(0.5, 0.5), WHITE, 0, Vector2.new(0.5, 0.5))
	local ticks = {}
	for i = 1, 4 do ticks[i] = frame(root, UDim2.fromOffset(i <= 2 and 8 or 2, i <= 2 and 2 or 8), UDim2.fromScale(0.5, 0.5), WHITE, 0.1, Vector2.new(0.5, 0.5)) end
	local hit = text(root, UDim2.fromOffset(40, 40), UDim2.fromScale(0.5, 0.5), "✕", 26, WHITE, Enum.Font.GothamBlack, C, Vector2.new(0.5, 0.5))
	local hurt = frame(root, UDim2.fromScale(1, 1), UDim2.fromScale(0, 0), Color3.fromRGB(160, 0, 10), 1); hurt.ZIndex = 0
	-- where to go
	local mark = text(root, UDim2.fromOffset(120, 40), UDim2.fromScale(0.5, 0.5), "", 14, GOLD, Enum.Font.GothamBold, C, Vector2.new(0.5, 0.5))
	-- the tutorial card
	local card = frame(root, UDim2.fromOffset(380, 150), UDim2.new(1, -20, 1, -280), INK, 0.2, Vector2.new(1, 0))
	local cardT = text(card, UDim2.new(1, -20, 0, 26), UDim2.fromOffset(10, 8), "", 18, GOLD, Enum.Font.GothamBold)
	local cardB = text(card, UDim2.new(1, -20, 0, 76), UDim2.fromOffset(10, 36), "", 14, WHITE); cardB.TextYAlignment = Enum.TextYAlignment.Top
	local cardK = text(card, UDim2.new(1, -20, 0, 20), UDim2.fromOffset(10, 114), "", 13, CYAN, Enum.Font.GothamBold)
	local cardF = frame(card, UDim2.new(0, 0, 0, 3), UDim2.new(0, 0, 1, -3), GOLD)

	-- the radar: who is near, turned so that up is the way the camera looks
	local RAD, REACH = 78, 620
	local radar = frame(root, UDim2.fromOffset(RAD * 2, RAD * 2), UDim2.new(1, -20, 0, 20), INK, 0.35, Vector2.new(1, 0))
	do local c = Instance.new("UICorner"); c.CornerRadius = UDim.new(1, 0); c.Parent = radar; local st = Instance.new("UIStroke"); st.Color = Color3.fromRGB(90, 96, 110); st.Thickness = 2; st.Parent = radar end
	frame(radar, UDim2.fromOffset(6, 6), UDim2.fromScale(0.5, 0.5), WHITE, 0, Vector2.new(0.5, 0.5))
	local dots = {}
	local function dot(i)
		local d = dots[i]
		if not d then d = frame(radar, UDim2.fromOffset(5, 5), UDim2.fromScale(0.5, 0.5), WHITE, 0, Vector2.new(0.5, 0.5)); dots[i] = d end
		d.Visible = true
		return d
	end
	local function radarUpdate()
		local p, yaw = G.player, G.cam.yaw
		local c, s = math.cos(yaw), math.sin(yaw)
		local n = 0
		local function put(x, y, col, size, pin)
			local dx, dy = x - p.x, y - p.y
			local fwd, right = dx * c + dy * s, -dx * s + dy * c
			local d = G.hypot(fwd, right)
			if d > REACH then if not pin then return end; fwd, right = fwd / d * REACH, right / d * REACH end
			n += 1
			local f = dot(n)
			f.Position = UDim2.new(0.5, right / REACH * (RAD - 6), 0.5, -fwd / REACH * (RAD - 6))
			f.Size = UDim2.fromOffset(size, size); f.BackgroundColor3 = col
		end
		for _, q in G.npcs do
			if not q.dead and math.abs(q.x - p.x) < REACH and math.abs(q.y - p.y) < REACH then
				if q.kind == "civ" then
					if (q.panicT or 0) > 0 then put(q.x, q.y, Color3.fromRGB(255, 200, 120), 4) end
				elseif q.tagged or G.focusT > 0 or q.seen or q.state == "alert" or G.hypot(q.x - p.x, q.y - p.y) < 220 then
					put(q.x, q.y, q.kind == "cop" and Color3.fromRGB(90, 140, 255) or (q.kind == "target" or q.mark) and GOLD or q.state == "alert" and RED or Color3.fromRGB(255, 150, 90), (q.kind == "target" or q.mark) and 7 or 5)
				end
			end
		end
		for _, car in G.cars do if car.type == "police" and car.siren then put(car.x, car.y, Color3.fromRGB(90, 140, 255), 7) end end
		for _, b in G.beacons() do put(b[1], b[2], hex(b[5]), 5) end
		local o = G.objective()
		if o then put(o.x, o.y, hex(o.col), 9, true) end
		for i = n + 1, #dots do dots[i].Visible = false end
	end

	local cam = workspace.CurrentCamera
	local radarT = 0
	function Hud.show(on) root.Visible = on end
	function Hud.update(dt)
		local p = G.player
		hp.Size = UDim2.fromScale(math.clamp(p.hp / 100, 0, 1), 1)
		armorBack.Visible = p.armor > 0; armor.Size = UDim2.fromScale(math.clamp(p.armor / 100, 0, 1), 1)
		ki.Size = UDim2.fromScale(math.clamp((p.ki or 0) / 100, 0, 1), 1)
		local lit = math.clamp(p.light or 0, 0, 1)
		light.Size = UDim2.fromScale(math.max(0.03, lit), 1)
		local veiled = G.magic.veil > 0
		lightName.Text = veiled and "VEILED 影" or p.inBush and "HIDDEN 隠" or p.beam and "IN A TORCH BEAM" or lit < 0.15 and "IN SHADOW 闇" or lit < 0.5 and "DIM" or "LIT 灯"
		lightName.Size = UDim2.fromOffset(160, 12)
		light.BackgroundColor3 = (veiled or p.inBush or lit < 0.15) and Color3.fromRGB(90, 110, 170) or lit < 0.5 and Color3.fromRGB(200, 190, 140) or Color3.fromRGB(255, 236, 150)
		yen.Text = "¥" .. G.fmt(p.yen)
		heat.Text = G.heat > 0 and (string.rep("★", G.heat) .. string.rep("☆", 5 - G.heat) .. "  警察") or ""
		evadeBack.Visible = G.heat > 0; evade.Size = UDim2.fromScale(G.evadeFrac(), 1)
		local wn, away = G.witnessCount()
		wit.Text = G.heat > 0 and (wn > 0 and ("目撃者  " .. wn .. " witness" .. (wn > 1 and "es" or "") .. " can name you") or away and "A witness got away" or "") or ""
		district.Text = G.district or ""; district.TextTransparency = 1 - math.clamp(G.districtT, 0, 1)
		district.TextStrokeTransparency = 1 - math.clamp(G.districtT, 0, 1) * 0.45
		local b = G.banner
		banner.Visible = b ~= nil
		if b then bannerT.Text = b.title; bannerS.Text = b.sub or "" end
		-- the work in hand
		local q, st = G.active, G.main.steps[G.main.i]
		if q then
			job.Text = q.title; jobS.Text = "Backspace gives the job up"
			timer.Text = q.time and string.format("%d:%02d", math.floor(math.max(0, q.t) / 60), math.floor(math.max(0, q.t) % 60)) or ""
		else
			timer.Text = ""
			if st then job.Text = (st.type == "contract" and "契約  " or "本筋  ") .. st.title; jobS.Text = st.text or ""
			else job.Text = "自由  Free roam"; jobS.Text = "The clan is finished. The city is yours." end
		end
		-- weapon
		local w = G.WEAPONS[p.cur]
		if p.car then weapon.Text = p.car.t.name; ammo.Text = math.floor(math.abs(p.car.speed) * 0.4) .. " km/h"
		else
			weapon.Text = w.name .. " " .. w.jp .. ((p.sil[p.cur] and not w.melee) and "  ·  消音" or "") .. (p.armed and "" or "  (put away)")
			ammo.Text = w.melee and "" or p.reloadT > 0 and "reloading…" or (p.mag[p.cur] .. " / " .. p.ammo[p.cur])
		end
		coins.Text = "coins " .. string.rep("●", p.coins) .. (p.drag and "   dragging a body" or "")
		prompt.Text = p.dead and "" or G.prompt()
		for i = 1, 3 do
			local m = G.messages[i]
			msgs[i].Text = m and m.text or ""
			if m then msgs[i].TextTransparency = 1 - math.clamp(m.t, 0, 1) end
		end
		for i = 1, 5 do
			local sl, id = slots[i], p.slots and p.slots[i]
			sl.f.Visible = id ~= nil
			if id then
				local t = G.TATTOO[id]
				local col = arr(t.col)
				sl.k.Text = t.jp; sl.k.TextColor3 = col; sl.key.Text = G.spellKeys[i] .. " · " .. t.ki
				local cd = G.magic.cd[id] or 0
				sl.cd.Size = UDim2.fromScale(1, math.clamp(cd / t.cd, 0, 1))
				sl.st.Color = (cd <= 0 and (p.ki or 0) >= t.ki) and col or Color3.fromRGB(70, 72, 80)
			end
		end
		focus.Text = G.focusT > 0 and ("集中  FOCUS  " .. string.format("%.1f", G.focusT)) or G.focusCd > 0 and "" or "X  focus ready"
		-- crosshair
		local showCross = not p.car and not p.dead
		local vp = cam.ViewportSize
		local gap = 6
		if w and not w.melee and p.armed then gap = 5 + math.tan(G.spreadNow()) / math.tan(math.rad(cam.FieldOfView / 2)) * vp.Y / 2 end
		cross.Visible = showCross
		local offs = { { -1, 0 }, { 1, 0 }, { 0, -1 }, { 0, 1 } }
		for i = 1, 4 do
			ticks[i].Visible = showCross and p.armed
			ticks[i].Position = UDim2.new(0.5, offs[i][1] * (gap + 4), 0.5, offs[i][2] * (gap + 4))
		end
		local hm = G.hitmark
		local since = hm and G.time - hm.at or 9
		hit.Visible = since < 0.25
		if hm then hit.TextColor3 = hm.kind == "kill" and RED or hm.kind == "head" and Color3.fromRGB(255, 220, 90) or WHITE end
		hurt.BackgroundTransparency = 1 - math.clamp(p.hurtT, 0, 0.5) * 0.7 - (p.hp < 35 and not p.dead and 0.12 or 0)
		-- the marker
		local o = G.objective()
		mark.Visible = o ~= nil
		if o then
			local v, on = cam:WorldToViewportPoint(Vector3.new(o.x * S, 14, o.y * S))
			local x, y = v.X, v.Y
			if v.Z < 0 then x, y = vp.X - x, vp.Y + 200 end
			x = math.clamp(x, 60, vp.X - 60); y = math.clamp(y, 50, vp.Y - 120)
			mark.Position = UDim2.fromOffset(x, y)
			mark.Text = "◆ " .. o.label .. "\n" .. math.floor(G.hypot(o.x - p.x, o.y - p.y) / 16) .. " m"
			mark.TextColor3 = hex(o.col)
		end
		-- the tutorial
		local tv = G.tutorialView()
		card.Visible = tv ~= nil
		if tv then
			cardT.Text = (tv.kanji and (tv.kanji .. "  ") or "") .. tv.title .. (tv.last and "" or ("   " .. tv.n .. "/" .. tv.of)) .. (tv.done and "   ✓" or "")
			cardT.TextColor3 = tv.done and Color3.fromRGB(140, 230, 150) or GOLD
			cardB.Text = tv.text or ""; cardK.Text = tv.keys or ""
			cardF.Size = UDim2.new(tv.frac or 0, 0, 0, 3)
		end
		radarT -= dt
		if radarT <= 0 then radarT = 0.1; radarUpdate() end
	end
	return Hud
end
