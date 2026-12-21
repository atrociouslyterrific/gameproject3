--!nolint
-- Touch: the game on a phone or a tablet. A thumb anywhere on the left of the screen is a stick to walk with (pushed
-- right out, she runs); a thumb dragged on the right turns the view; and round the right-hand edge are buttons for
-- everything a keyboard has a key for. A button is the key: pressing it presses that key, so nothing else in the game
-- knows the difference. The attack and aim buttons turn the view as well, so a shot can be aimed while it is held.
-- Shown only where there is a touch screen and no mouse (or when asked for, to be looked at in Studio).
return function(G, api)
	local UIS = game:GetService("UserInputService")
	local K = Enum.KeyCode
	local T = { on = false, f = 0, s = 0, buttons = {} }
	local want = false
	pcall(function() want = UIS.TouchEnabled and not UIS.MouseEnabled end)
	function T.wanted() return want or G.forceTouch == true end

	local gui, stickBase, stickKnob, playOnly, deadTap = nil, nil, nil, {}, nil
	local stick, looks = nil, {} -- the touch that is the stick; the touches that turn the view
	local CYAN, RED, GOLD, DARK = Color3.fromRGB(10, 235, 255), Color3.fromRGB(224, 34, 56), Color3.fromRGB(252, 200, 80), Color3.fromRGB(12, 14, 20)

	local function round(inst, r) local c = Instance.new("UICorner"); c.CornerRadius = UDim.new(r or 1, 0); c.Parent = inst end
	local function edge(inst, col) local s = Instance.new("UIStroke"); s.Color = col; s.Thickness = 2; s.Transparency = 0.25; s.ApplyStrokeMode = Enum.ApplyStrokeMode.Border; s.Parent = inst end

	-- A button. x, y: its middle, in button-widths in from the right and up from the bottom. o: { key, big, col, hold, look, fn, top }.
	local function button(label, x, y, o)
		local b = Instance.new("TextButton")
		b.Name = label; b.Text = label; b.Font = Enum.Font.GothamBold; b.TextScaled = true; b.TextColor3 = o.col or CYAN
		b.BackgroundColor3 = DARK; b.BackgroundTransparency = 0.35; b.AutoButtonColor = false; b.Active = true
		b.AnchorPoint = Vector2.new(0.5, 0.5)
		local pad = Instance.new("UIPadding"); pad.PaddingLeft = UDim.new(0.14, 0); pad.PaddingRight = UDim.new(0.14, 0); pad.PaddingTop = UDim.new(0.3, 0); pad.PaddingBottom = UDim.new(0.3, 0); pad.Parent = b
		round(b); edge(b, o.col or CYAN)
		b.Parent = gui
		local rec = { b = b, x = x, y = y, o = o, down = false }
		local function press(input)
			if rec.down then return end
			rec.down = true; b.BackgroundTransparency = 0.05
			if o.look and input then looks[input] = true end
			if o.fn then o.fn(true) elseif o.key then api.keyDown(o.key) end
		end
		local function release()
			if not rec.down then return end
			rec.down = false; b.BackgroundTransparency = 0.35
			if o.fn then o.fn(false) elseif o.key then api.keyUp(o.key) end
		end
		rec.press, rec.release = press, release
		b.InputBegan:Connect(function(input) if input.UserInputType == Enum.UserInputType.Touch or input.UserInputType == Enum.UserInputType.MouseButton1 then
			press(input)
			local c; c = input.Changed:Connect(function() if input.UserInputState == Enum.UserInputState.End or input.UserInputState == Enum.UserInputState.Cancel then c:Disconnect(); looks[input] = nil; release() end end)
		end end)
		T.buttons[label] = rec
		if not o.always then playOnly[#playOnly + 1] = b end
		return rec
	end

	local function layout()
		local v = gui.AbsoluteSize
		local u = math.clamp(math.min(v.X, v.Y) * 0.115, 34, 96) -- a button's width
		for _, rec in T.buttons do
			local w = u * (rec.o.big or 1)
			rec.b.Size = UDim2.fromOffset(w, rec.o.wide and w * 0.62 or w)
			if rec.o.top then rec.b.Position = UDim2.new(0.5, rec.x * u, 0, rec.y * u)
			else rec.b.Position = UDim2.new(1, -rec.x * u, 1, -rec.y * u) end
		end
		stickBase.Size = UDim2.fromOffset(u * 2.3, u * 2.3); stickKnob.Size = UDim2.fromOffset(u, u)
		T.u = u
	end

	local function build()
		gui = Instance.new("ScreenGui")
		gui.Name = "TsubakiTouch"; gui.ResetOnSpawn = false; gui.IgnoreGuiInset = true; gui.DisplayOrder = 40; gui.ZIndexBehavior = Enum.ZIndexBehavior.Sibling
		gui.Parent = game:GetService("Players").LocalPlayer:WaitForChild("PlayerGui")
		stickBase = Instance.new("Frame"); stickBase.AnchorPoint = Vector2.new(0.5, 0.5); stickBase.BackgroundColor3 = DARK; stickBase.BackgroundTransparency = 0.55; stickBase.Visible = false; stickBase.Parent = gui
		round(stickBase); edge(stickBase, CYAN)
		stickKnob = Instance.new("Frame"); stickKnob.AnchorPoint = Vector2.new(0.5, 0.5); stickKnob.BackgroundColor3 = CYAN; stickKnob.BackgroundTransparency = 0.35; stickKnob.Visible = false; stickKnob.Parent = gui
		round(stickKnob)
		playOnly[#playOnly + 1] = stickBase; playOnly[#playOnly + 1] = stickKnob
		-- the right hand: attack under the thumb, the rest in two arcs round it
		button("ATTACK", 1.5, 1.6, { big = 1.6, col = RED, look = true, fn = function(on) api.fire(on) end })
		button("AIM", 3.25, 1.05, { look = true, fn = function(on) if on then G.aiming = not G.aiming; T.buttons.AIM.b.BackgroundColor3 = G.aiming and CYAN or DARK; T.buttons.AIM.b.TextColor3 = G.aiming and DARK or CYAN end end })
		button("JUMP", 0.8, 3.25, { key = K.Space })
		button("CROUCH", 2.0, 3.35, { key = K.C })
		button("KILL", 3.2, 2.55, { key = K.V, col = RED })
		button("USE", 4.45, 1.2, { key = K.E, col = GOLD })
		button("DRAW", 0.8, 4.5, { key = K.H })
		button("SWAP", 2.0, 4.6, { fn = function(on) if on then G.actSwitch("next") end end })
		button("RELOAD", 3.2, 3.8, { key = K.R })
		button("DRAG", 4.45, 2.45, { key = K.F })
		button("COIN", 5.65, 1.2, { key = K.Q })
		button("FOCUS", 5.65, 2.45, { key = K.X })
		-- along the top: the pages, and the five tattoos
		button("II", -1.35, 0.5, { key = K.P, top = true, big = 0.78, col = GOLD, always = true })
		button("MAP", -0.45, 0.5, { key = K.M, top = true, big = 0.78, col = GOLD })
		button("LOG", 0.45, 0.5, { key = K.J, top = true, big = 0.78, col = GOLD })
		button("VIEW", 1.35, 0.5, { key = K.U, top = true, big = 0.78 })
		button("SKIP", 2.3, 0.5, { key = K.I, top = true, big = 0.78, col = GOLD, always = true }) -- (a lesson; shown while there is one)
		for i, code in { K.Z, K.T, K.G, K.B, K.Y } do
			button("印" .. i, (i - 3) * 0.9, 1.38, { key = code, top = true, big = 0.78, col = Color3.fromRGB(255, 120, 200) })
		end
		-- dead: a touch anywhere brings her back
		deadTap = Instance.new("TextButton"); deadTap.Size = UDim2.fromScale(1, 1); deadTap.BackgroundTransparency = 1; deadTap.Text = "TAP TO RETURN"
		deadTap.Font = Enum.Font.GothamBold; deadTap.TextSize = 22; deadTap.TextColor3 = GOLD; deadTap.TextYAlignment = Enum.TextYAlignment.Bottom; deadTap.Visible = false; deadTap.ZIndex = 5; deadTap.Parent = gui
		local pad = Instance.new("UIPadding"); pad.PaddingBottom = UDim.new(0.12, 0); pad.Parent = deadTap
		deadTap.Activated:Connect(function() api.keyDown(K.Return); api.keyUp(K.Return) end)
		layout()
		gui:GetPropertyChangedSignal("AbsoluteSize"):Connect(layout)

		-- thumbs on the bare screen: the stick on the left, the view on the right
		UIS.TouchStarted:Connect(function(touch, sunk)
			if sunk or not T.on or not api.playing() then return end
			local v = gui.AbsoluteSize
			if not stick and touch.Position.X < v.X * 0.42 and touch.Position.Y > v.Y * 0.25 then
				stick = { touch = touch, x = touch.Position.X, y = touch.Position.Y }
				stickBase.Position = UDim2.fromOffset(stick.x, stick.y); stickKnob.Position = stickBase.Position
				stickBase.Visible = true; stickKnob.Visible = true
			else looks[touch] = true end
		end)
		UIS.TouchMoved:Connect(function(touch)
			if stick and touch == stick.touch then
				local reach = (T.u or 60) * 1.1
				local dx, dy = touch.Position.X - stick.x, touch.Position.Y - stick.y
				local d = math.sqrt(dx * dx + dy * dy)
				if d > reach then dx, dy, d = dx / d * reach, dy / d * reach, reach end
				stickKnob.Position = UDim2.fromOffset(stick.x + dx, stick.y + dy)
				local dead = 0.18
				if d / reach < dead then T.f, T.s, T.run = 0, 0, false
				else T.f, T.s, T.run = -dy / reach, dx / reach, d / reach > 0.92 end
			elseif looks[touch] and api.playing() then
				api.look(touch.Delta.X * 1.6, touch.Delta.Y * 1.6)
			end
		end)
		UIS.TouchEnded:Connect(function(touch)
			if stick and touch == stick.touch then
				stick = nil; T.f, T.s, T.run = 0, 0, false
				stickBase.Visible = false; stickKnob.Visible = false
			end
			looks[touch] = nil
		end)
	end

	-- Once a frame. state: what the game is doing ("play", "pause", "dead", …); reading: the map or journal is open.
	function T.update(state, reading)
		local onNow = T.wanted()
		if onNow and not gui then
			build()
			pcall(function() game:GetService("GuiService").TouchControlsEnabled = false end) -- (Roblox's own stick and jump button: she is not moved by them)
		end
		if not gui then return end
		T.on = onNow
		gui.Enabled = onNow and state ~= "loading" and state ~= "title" and state ~= "end"
		local playing = state == "play"
		if T.shown ~= playing then
			T.shown = playing
			for _, b in playOnly do if b ~= stickBase and b ~= stickKnob then b.Visible = playing end end
			if not playing then
				for _, rec in T.buttons do rec.release() end
				stick = nil; T.f, T.s, T.run = 0, 0, false; stickBase.Visible = false; stickKnob.Visible = false; table.clear(looks)
			end
		end
		T.buttons.II.b.Visible = state == "play" or state == "pause"
		deadTap.Visible = state == "dead"
		T.buttons.SKIP.b.Visible = playing and G.tutorialView() ~= nil
	end
	return T
end
