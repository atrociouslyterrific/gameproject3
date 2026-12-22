--!nolint
-- Menus: everything that stops the game to be read or clicked — the title screen and its three save slots, the pause
-- menu, the arms dealer, the tattoo parlour, death, the ending, the city map, the journal and the list of controls.
local Draw = require(script.Parent.Draw)
local hex = Draw.hex

return function(G, gui)
	local Menus = { open = nil }
	local INK, GOLD, RED, WHITE, GREY = Color3.fromRGB(10, 11, 16), Color3.fromRGB(217, 178, 95), Color3.fromRGB(200, 40, 52), Color3.new(1, 1, 1), Color3.fromRGB(170, 174, 186)
	local C, L, R = Enum.TextXAlignment.Center, Enum.TextXAlignment.Left, Enum.TextXAlignment.Right

	local shade = Instance.new("Frame")
	shade.Name = "Menus"; shade.Size = UDim2.fromScale(1, 1); shade.BackgroundColor3 = INK; shade.BackgroundTransparency = 0.25; shade.BorderSizePixel = 0; shade.Visible = false; shade.ZIndex = 5
	shade.Parent = gui
	local page = nil
	local function clear() if page then page:Destroy(); page = nil end end
	local function newPage(w, h)
		clear()
		page = Instance.new("Frame")
		page.Size = UDim2.fromOffset(w, h); page.AnchorPoint = Vector2.new(0.5, 0.5); page.Position = UDim2.fromScale(0.5, 0.5); page.BackgroundColor3 = INK; page.BackgroundTransparency = 0.15; page.BorderSizePixel = 0; page.ZIndex = 6
		local st = Instance.new("UIStroke"); st.Color = Color3.fromRGB(70, 60, 44); st.Thickness = 1; st.Parent = page
		page.Parent = shade
		shade.Visible = true
		return page
	end
	local function label(parent, y, h, str, ts, col, font, xa)
		local t = Instance.new("TextLabel")
		t.Size = UDim2.new(1, -48, 0, h); t.Position = UDim2.fromOffset(24, y); t.BackgroundTransparency = 1; t.Text = str; t.TextSize = ts; t.TextColor3 = col or WHITE
		t.Font = font or Enum.Font.GothamMedium; t.TextXAlignment = xa or C; t.TextWrapped = true; t.TextYAlignment = Enum.TextYAlignment.Top; t.ZIndex = 7
		t.Parent = parent
		return t
	end
	local function button(parent, x, y, w, h, str, fn, col)
		local b = Instance.new("TextButton")
		b.Size = UDim2.fromOffset(w, h); b.Position = UDim2.fromOffset(x, y); b.BackgroundColor3 = col or Color3.fromRGB(34, 36, 46); b.BorderSizePixel = 0; b.AutoButtonColor = true
		b.Text = str; b.TextSize = 16; b.TextColor3 = WHITE; b.Font = Enum.Font.GothamBold; b.ZIndex = 8; b.TextWrapped = true
		b.Parent = parent
		if fn then b.Activated:Connect(fn) end
		return b
	end
	function Menus.close() clear(); shade.Visible = false; Menus.open = nil; Menus.tick = nil end

	local CONTROLS = table.concat({
		"Mouse  look        W A S D  move        Shift  run        C  crouch",
		"Space  jump · climb the wall in front of you · handbrake",
		"Left mouse  draw, then cut or fire        Right mouse  aim        R  reload",
		"1–5 · mouse wheel  weapons        H  put the weapon away",
		"V  silent kill from behind · drop on someone below",
		"F  choke out · drag or drop a body        Q  hold to aim a coin, let go to throw",
		"E  talk · drive · buy · rest        X  focus (see through walls, tag with your sights)",
		"Z T G B Y  or  6–0  tattoo spells        U  first person",
		"M  map        J  journal        Tab  next contract        Backspace  give up a job",
		"K  save        O  tutorial on/off        I  skip a lesson        P  pause        [ ]  mouse speed",
		"A weapon's own number again puts it away.   On a touch screen: left thumb walks, right thumb looks, tap a tattoo to use it, tap your weapon to change it.",
	}, "\n")

	-- ------------------------------------------------------------ title
	-- info: what the server holds { slots, tutorialSeen, persistent }. start(slot, data or nil, tutorial)
	function Menus.title(info, start)
		Menus.open = "title"
		local pg = newPage(720, 560)
		shade.BackgroundTransparency = 0.05
		label(pg, 26, 70, "TSUBAKI  椿", 58, RED, Enum.Font.GothamBlack)
		label(pg, 100, 26, "陽炎市  ·  Kagerō City", 20, GOLD, Enum.Font.GothamBold)
		label(pg, 134, 40, "Five names. One city of light and shadow. Stay out of the first and the second will keep you.", 14, GREY)
		local tutorial = not info.tutorialSeen
		local armed = nil
		for i = 1, 3 do
			local d = info.slots[tostring(i)]
			local y = 186 + (i - 1) * 70
			if type(d) == "table" and type(d.main) == "number" then
				local when = d.saved and os.date("%Y-%m-%d %H:%M", d.saved) or ""
				local t = label(pg, y, 20, "Slot " .. i .. "   ¥" .. G.fmt(d.yen or 0) .. "   ·   story " .. math.min(d.main, 11) .. "/11   ·   " .. when, 14, WHITE, nil, L)
				t.Size = UDim2.new(1, -48, 0, 20)
				button(pg, 24, y + 22, 330, 36, "Continue", function() start(i, d, false) end, Color3.fromRGB(52, 44, 30))
				local nb
				nb = button(pg, 366, y + 22, 330, 36, "New game", function()
					if armed ~= i then armed = i; nb.Text = "Overwrite slot " .. i .. "?  Click again"; return end
					start(i, nil, tutorial)
				end)
			else
				label(pg, y, 20, "Slot " .. i .. "   ·   empty", 14, GREY, nil, L)
				button(pg, 24, y + 22, 672, 36, "New game", function() start(i, nil, tutorial) end, Color3.fromRGB(52, 44, 30))
			end
		end
		local tb
		tb = button(pg, 24, 404, 330, 34, tutorial and "Tutorial: on" or "Tutorial: off", function() tutorial = not tutorial; tb.Text = tutorial and "Tutorial: on" or "Tutorial: off" end)
		button(pg, 366, 404, 330, 34, "Controls", function()
			local back = function() Menus.title(info, start) end
			local c = newPage(760, 420); Menus.open = "title"
			label(c, 20, 30, "操作  CONTROLS", 22, GOLD, Enum.Font.GothamBold)
			label(c, 64, 280, CONTROLS, 15, WHITE, nil, L)
			button(c, 280, 360, 200, 38, "Back", back)
		end)
		label(pg, 452, 60, info.persistent and "The game saves itself as you play, to the slot you choose." or "No DataStore here (in Studio, turn on API access under Game Settings → Security): saves will last for this session only.", 13, info.persistent and GREY or Color3.fromRGB(255, 190, 120))
		label(pg, 512, 40, "Keyboard and mouse.  P pauses.", 13, GREY)
	end

	-- ------------------------------------------------------------ pause
	function Menus.pause(o) -- o: resume, save, quit
		Menus.open = "pause"; shade.BackgroundTransparency = 0.25
		local pg = newPage(760, 560)
		label(pg, 20, 34, "一時停止  PAUSED", 26, GOLD, Enum.Font.GothamBlack)
		label(pg, 70, 280, CONTROLS, 15, WHITE, nil, L)
		button(pg, 24, 380, 350, 40, "Resume  (P)", o.resume, Color3.fromRGB(52, 44, 30))
		local sb
		sb = button(pg, 386, 380, 350, 40, "Save now", function() sb.Text = o.save() and "Saved" or "Cannot save now" end)
		local tb
		local function tname() return (G.tutorial.on or G.tutorial.notes) and "Tutorial: on" or "Tutorial: off" end
		tb = button(pg, 24, 430, 350, 40, tname(), function() G.tutorialToggle(); tb.Text = tname() end)
		button(pg, 386, 430, 350, 40, "Save and quit to title", o.quit)
		label(pg, 490, 40, "Slot " .. G.slot .. "   ·   ¥" .. G.fmt(G.player.yen) .. "   ·   story " .. math.min(G.main.i, #G.main.steps) .. "/" .. #G.main.steps, 14, GREY)
	end

	-- ------------------------------------------------------------ a list of things to buy: the dealer, the parlour
	local function listPage(key, title, sub, rows, act, done)
		Menus.open = key; shade.BackgroundTransparency = 0.25
		local rowH = 44
		local pg = newPage(820, 130 + #rows * rowH + 60)
		label(pg, 16, 30, title, 24, GOLD, Enum.Font.GothamBlack)
		label(pg, 50, 20, sub, 14, GREY)
		label(pg, 76, 20, "¥" .. G.fmt(G.player.yen), 18, GOLD, Enum.Font.GothamBold)
		for i, r in rows do
			local y = 104 + (i - 1) * rowH
			local n = label(pg, y, 20, r.name, 15, r.on and WHITE or GREY, Enum.Font.GothamBold, L); n.Size = UDim2.new(1, -330, 0, 20)
			if r.desc then local d = label(pg, y + 19, 18, r.desc, 12, GREY, nil, L); d.Size = UDim2.new(1, -330, 0, 18) end
			local rt = label(pg, y + 8, 20, r.right or "", 14, r.on and GOLD or GREY, nil, R); rt.Size = UDim2.new(0, 190, 0, 20); rt.Position = UDim2.new(1, -330, 0, y + 8)
			if r.btn and r.btn ~= "" then
				local b = button(pg, 820 - 124, y + 2, 100, 34, r.btn, function() if r.on then act(r.id) end end, r.on and Color3.fromRGB(52, 44, 30) or Color3.fromRGB(26, 27, 33))
				if not r.on then b.TextColor3 = GREY; b.AutoButtonColor = false end
			end
		end
		button(pg, 310, 104 + #rows * rowH + 20, 200, 38, "Leave  (E)", done)
	end
	function Menus.shop(done)
		local p = G.player
		local rows = {}
		for _, it in G.SHOP do
			local can = it.can(p)
			rows[#rows + 1] = { id = it.id, name = it.name, right = can and ("¥" .. G.fmt(it.price)) or (it.note and it.note(p) or "Owned"), btn = "Buy", on = can and p.yen >= it.price }
		end
		listPage("shop", "黒猫  KURONEKO ARMS", "\"Everything fell off the back of a boat. Don't ask which boat.\"", rows, function(id) G.buy(id); Menus.shop(done) end, done)
	end
	function Menus.fixer(done)
		local f = G.nearFixer() or G.pois.fixers[1]
		local rows, n, total = G.hitList()
		local sub = #rows == 0 and "\"That was the last of them. There is nobody left on my list.\"" or ("\"Three names at a time. Cross them off and I find you three more.\"   " .. n .. " of " .. total .. " done")
		listPage("fixer", "殺  " .. string.upper(f.name) .. "  —  HIT LIST", sub, rows, function(id) if G.takeHit(id) then done() else Menus.fixer(done) end end, done)
	end
	function Menus.ink(done)
		listPage("ink", "彫  THE NEEDLE", "Ink that carries a spell. Five can be bound to keys at once.", G.inkList(), function(id) G.inkAct(id); Menus.ink(done) end, done)
	end

	-- ------------------------------------------------------------ death, and the end
	function Menus.dead(respawn)
		Menus.open = "dead"; shade.BackgroundTransparency = 0.35
		local pg = newPage(560, 250)
		label(pg, 24, 70, "死", 64, RED, Enum.Font.GothamBlack)
		label(pg, 104, 40, "You fell. A back-alley doctor will see to you, for a tenth of what you carry.", 15, WHITE)
		button(pg, 180, 176, 200, 44, "Get up  (Enter)", respawn, Color3.fromRGB(52, 44, 30))
	end
	local RANKS = {
		ghost = { "幽霊", "YŪREI — THE GHOST", "Five clean kills. By morning the city will be telling ghost stories." },
		shadow = { "影", "KAGE — THE SHADOW", "Quiet work, mostly. The Kurogane-kai is finished and nobody has a face to blame." },
		wolf = { "狼", "ŌKAMI — THE WOLF", "Not clean, but done. Half the police force is looking for someone they only half saw." },
		storm = { "嵐", "ARASHI — THE STORM", "Every contract closed, and all of Kagerō heard it. Lie low. For a long while." },
	}
	function Menus.ending(o) -- o: roam, quit
		Menus.open = "end"; shade.BackgroundTransparency = 0.15
		local s, clean = G.stats, 0
		for _, c in G.contracts do if c.clean then clean += 1 end end
		local r = (clean == 5 and s.civs == 0 and s.cops == 0) and RANKS.ghost or (clean >= 3 and s.cops == 0 and s.civs <= 1) and RANKS.shadow or (s.civs <= 3 and s.cops <= 3) and RANKS.wolf or RANKS.storm
		local pg = newPage(640, 600)
		label(pg, 16, 80, r[1], 70, RED, Enum.Font.GothamBlack)
		label(pg, 104, 30, r[2], 22, GOLD, Enum.Font.GothamBold)
		label(pg, 138, 44, r[3], 14, WHITE)
		local rows = {
			{ "Time", string.format("%d:%02d", math.floor(s.time / 60), math.floor(s.time % 60)) }, { "Earned", "¥" .. G.fmt(s.earned) }, { "Clean kills", clean .. " / 5" }, { "Times seen", s.alerts },
			{ "Bodies found", s.bodies }, { "Guards killed", s.kills }, { "Police killed", s.cops }, { "Bystanders killed", s.civs }, { "Highest heat", s.maxHeat }, { "Times fallen", s.deaths },
		}
		for i, row in rows do
			local a = label(pg, 180 + i * 28, 22, row[1], 15, GREY, nil, L); a.Position = UDim2.fromOffset(150, 180 + i * 28)
			local b = label(pg, 180 + i * 28, 22, tostring(row[2]), 15, WHITE, Enum.Font.GothamBold, R); b.Size = UDim2.new(1, -300, 0, 22); b.Position = UDim2.fromOffset(150, 180 + i * 28)
		end
		button(pg, 60, 520, 250, 44, "Keep walking the city", o.roam, Color3.fromRGB(52, 44, 30))
		button(pg, 330, 520, 250, 44, "Title", o.quit)
	end

	-- ------------------------------------------------------------ the map
	local KINDCOL = { forest = "#16301f", farm = "#3a3a22", park = "#1f4a2c", temple = "#3a3328" }
	local ZONECOL = { "#2a2c34", "#30323c", "#2c2a30", "#33302c" }
	function Menus.map()
		Menus.open = "map"; shade.BackgroundTransparency = 0.25
		local vp = workspace.CurrentCamera.ViewportSize
		local h = math.floor(math.min(vp.Y - 110, (vp.X - 60) * G.MH / G.MW))
		local w = math.floor(h * G.MW / G.MH)
		local pg = newPage(w + 20, h + 70)
		local map = Instance.new("Frame")
		map.Size = UDim2.fromOffset(w, h); map.Position = UDim2.fromOffset(10, 10); map.BackgroundColor3 = hex("#0b2233"); map.BorderSizePixel = 0; map.ClipsDescendants = true; map.ZIndex = 7
		map.Parent = page
		local function rect(x0, y0, x1, y1, col, z)
			local f = Instance.new("Frame")
			f.Position = UDim2.fromScale(x0 / G.MW, y0 / G.MH); f.Size = UDim2.fromScale((x1 - x0) / G.MW, (y1 - y0) / G.MH); f.BackgroundColor3 = col; f.BorderSizePixel = 0; f.ZIndex = z or 7
			f.Parent = map
			return f
		end
		local zi, zn = {}, 0
		for _, c in G.cells do
			if not zi[c.zone] then zn += 1; zi[c.zone] = zn end
			rect(c.x0 - 1, c.y0 - 1, c.x1 + 2, c.y1 + 2, hex(KINDCOL[c.kind] or ZONECOL[(zi[c.zone] - 1) % 4 + 1]))
		end
		local road = hex("#4a4c56")
		for i, ax in G.AX do
			if i <= 5 then rect(ax, 6, ax + 4, 100, road, 8); rect(ax, 128, ax + 4, 464, road, 8) else rect(ax, 6, ax + 4, 464, road, 8) end
		end
		for _, sy in G.SY do rect(6, sy, 598, sy + 4, road, 8) end
		local TS = G.TS
		local function pin(x, y, col, size, str)
			local f = Instance.new("Frame")
			f.AnchorPoint = Vector2.new(0.5, 0.5); f.Position = UDim2.fromScale(x / TS / G.MW, y / TS / G.MH); f.Size = UDim2.fromOffset(size, size); f.BackgroundColor3 = col; f.BorderSizePixel = 0; f.ZIndex = 9
			local cr = Instance.new("UICorner"); cr.CornerRadius = UDim.new(1, 0); cr.Parent = f
			if str then
				local t = Instance.new("TextLabel"); t.BackgroundTransparency = 1; t.Size = UDim2.fromOffset(200, 16); t.Position = UDim2.new(0.5, 8, 0.5, -8); t.Text = str; t.TextSize = 12; t.TextColor3 = col
				t.Font = Enum.Font.GothamBold; t.TextXAlignment = L; t.TextStrokeTransparency = 0.3; t.ZIndex = 10; t.Parent = f
			end
			f.Parent = map
			return f
		end
		for _, q in G.quests do if q.state == "open" then pin(q.x, q.y, hex(G.QKIND[q.type][1]), 6) end end
		for _, k in G.pois.ink do pin(k.x, k.y, hex("#b08aff"), 8, "彫 tattoo") end
		for _, k in G.pois.fixers do pin(k.x, k.y, hex("#ff3d6e"), 8, "殺 hit list") end
		pin(G.pois.shop.x, G.pois.shop.y, Color3.fromRGB(0, 240, 255), 8, "銃 gun shop")
		pin(G.pois.safehouse.x, G.pois.safehouse.y, Color3.fromRGB(140, 230, 150), 8, "safehouse")
		for i, c in G.contracts do if not c.done then pin(c.def.x, c.def.y, GOLD, i == G.tracked and 12 or 9, c.def.name) end end
		local o = G.objective()
		if o then pin(o.x, o.y, hex(o.col), 12, "◆") end
		local me = pin(G.player.x, G.player.y, WHITE, 10, "椿")
		Menus.tick = function() me.Position = UDim2.fromScale(G.player.x / TS / G.MW, G.player.y / TS / G.MH) end
		local parts = {}
		for _, k in { "bounty", "gang", "courier", "car", "race", "run", "view", "charm" } do
			local kd = G.QKIND[k]
			if kd then parts[#parts + 1] = kd[2] end
		end
		local lg = label(pg, h + 18, 40, "地図  M closes   ·   dots are side jobs: " .. table.concat(parts, ", ") .. "   ·   gold: contracts", 12, GREY)
		lg.ZIndex = 9
	end

	-- ------------------------------------------------------------ the journal
	function Menus.journal()
		Menus.open = "journal"; shade.BackgroundTransparency = 0.25
		local pg = newPage(760, 620)
		label(pg, 16, 30, "帳面  JOURNAL", 24, GOLD, Enum.Font.GothamBlack)
		local y = 60
		for i, s in G.main.steps do
			local done, now = i < G.main.i, i == G.main.i
			local t = label(pg, y, 20, (done and "✓  " or now and "▶  " or "·   ") .. (s.type == "contract" and "契約  " or "") .. s.title, 15, done and GREY or now and GOLD or Color3.fromRGB(110, 112, 122), now and Enum.Font.GothamBold or nil, L)
			y += 22
			if now then local d = label(pg, y, 36, s.text or "", 13, WHITE, nil, L); d.Position = UDim2.fromOffset(50, y); d.Size = UDim2.new(1, -80, 0, 36); y += 38 end
		end
		y += 8
		local q = G.active
		label(pg, y, 20, q and ("Job in hand:  " .. q.title .. "   ·   ¥" .. G.fmt(q.pay or 0)) or "No side job in hand. Pillars of light in the streets mark work on offer.", 14, q and Color3.fromRGB(127, 224, 143) or GREY, nil, L)
		y += 28
		local counts, total = {}, {}
		for _, v in G.quests do total[v.type] = (total[v.type] or 0) + 1; if v.state == "done" then counts[v.type] = (counts[v.type] or 0) + 1 end end
		local line = {}
		for _, k in { "bounty", "gang", "courier", "car", "race", "run", "view", "charm" } do
			if total[k] then line[#line + 1] = G.QKIND[k][2] .. " " .. (counts[k] or 0) .. "/" .. total[k] end
		end
		label(pg, y, 40, table.concat(line, "   ·   "), 13, WHITE, nil, L)
		y += 46
		local s = G.stats
		label(pg, y, 40, string.format("Time %d:%02d   ·   earned ¥%s   ·   seen %d   ·   bodies found %d   ·   guards %d   ·   police %d   ·   bystanders %d   ·   fallen %d",
			math.floor(s.time / 60), math.floor(s.time % 60), G.fmt(s.earned), s.alerts, s.bodies, s.kills, s.cops, s.civs, s.deaths), 13, GREY, nil, L)
		label(pg, 586, 20, "J closes", 12, GREY)
	end

	return Menus
end
