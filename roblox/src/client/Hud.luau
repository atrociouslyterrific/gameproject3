--!nolint
-- Hud: Kagerō optics — what is on the glass while you play (js/hud.js, and the bar of tattoos from js/magic.js). The web
-- game draws it on a 1024 x 640 canvas; every position here is that canvas's, the left-hand instruments hung from the left
-- edge of the screen, the right-hand ones from the right, the rest from the middle (see Ui.canvas).
--   top left      vitals: health, armour, ki, how well hidden she is, focus          the lesson in hand, under it
--   top right     the radar (a real map of the streets, turning with the camera), heat, the story and the job in hand
--   bottom left   the tattoos bound to keys          bottom right   the weapon in her hands, or the car
--   the middle    crosshair, hit ticks, who is noticing her and from where, the marker to follow, words, banners
local Draw = require(script.Parent.Draw)
local Ui = require(script.Parent.Ui)
local Icons = require(script.Parent.Icons)
local S, arr = Draw.S, Draw.arr
local hex = Ui.hex

return function(G, gui)
	local Hud = {}
	local MV = require(script.Parent.MapView)(G)
	local sg, root, fit = Ui.canvas(gui, "TsubakiHud", 9)
	local C = Ui.cache()
	local GOLD, CYAN, RED, PAPER, DIM, BLUE = Ui.GOLD, Ui.CYAN, Ui.RED, Ui.PAPER, Ui.DIM, Ui.BLUE
	local WHITE, DARK = Color3.new(1, 1, 1), hex("#051020")
	local text, tag, panel, bar, frame, wrap, upper = Ui.text, Ui.tag, Ui.panel, Ui.bar, Ui.frame, Ui.wrap, Ui.upper
	local TS, HS, TAU = G.TS, G.HS, math.pi * 2
	local sin, cos, floor, ceil, min, max, abs, clamp = math.sin, math.cos, math.floor, math.ceil, math.min, math.max, math.abs, math.clamp
	local cam = workspace.CurrentCamera
	local function yen(n) return "¥" .. G.fmt(n) end

	-- ------------------------------------------------------------ what is done to the whole picture (js/gl.js, COMP_FS; drawHUD)
	-- Four bands in from the edges, each fading towards the middle, stand for a vignette.
	local function edges(col, depth)
		local list = {}
		for i, e in { { 0, 0, depth, 1, 0 }, { 1 - depth, 0, depth, 1, 180 }, { 0, 0, 1, depth * 1.3, 90 }, { 0, 1 - depth * 1.3, 1, depth * 1.3, 270 } } do
			local f = Instance.new("Frame")
			f.BorderSizePixel = 0; f.BackgroundColor3 = col; f.BackgroundTransparency = 1; f.Position = UDim2.fromScale(e[1], e[2]); f.Size = UDim2.fromScale(e[3], e[4]); f.Visible = false
			local g = Instance.new("UIGradient"); g.Rotation = e[5]
			g.Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0), NumberSequenceKeypoint.new(0.45, 0.62), NumberSequenceKeypoint.new(1, 1) })
			g.Parent = f
			f.Parent = root
			list[i] = f
		end
		local was, wasCol = 0, col
		return function(a, c)
			a = clamp(a, 0, 1)
			if c and c ~= wasCol then wasCol = c; for _, f in list do f.BackgroundColor3 = c end end
			if abs(a - was) < 0.004 then return end
			if (a > 0) ~= (was > 0) then for _, f in list do f.Visible = a > 0 end end
			was = a
			for _, f in list do f.BackgroundTransparency = 1 - a end
		end
	end
	edges(Color3.new(0, 0, 0), 0.22)(0.3)                         -- the corners are always a little dark
	local pulse = edges(hex("#ff0a1e"), 0.2)                      -- being hit, or a spell let go: its colour at the rim for an instant
	local danger = edges(Color3.fromRGB(200, 20, 30), 0.34)       -- hurt, nearly dead, or someone with a gun on her
	local scanLine = frame(root, 0, 0, 10, 2, hex("#00edff"), 1); scanLine.Size = UDim2.new(1, 0, 0, 2)     -- focus: a line sweeping up the lens
	local scanGlow = frame(root, 0, 0, 10, 26, hex("#00edff"), 1); scanGlow.Size = UDim2.new(1, 0, 0, 26)
	do local g = Instance.new("UIGradient"); g.Rotation = 90; g.Transparency = NumberSequence.new(0, 1); g.Parent = scanGlow end

	-- ------------------------------------------------------------ where things hang
	local function hang(sx, ox, sy, oy)
		local f = Instance.new("Frame")
		f.BackgroundTransparency = 1; f.BorderSizePixel = 0; f.Size = UDim2.fromOffset(1024, 640); f.Position = UDim2.new(sx, ox, sy, oy)
		f.Parent = root
		return f
	end
	local world = hang(0, 0, 0, 0); world.Size = UDim2.fromScale(1, 1) -- marks over people and places, under the instruments
	local WP = Ui.pool(world)
	local TL, TR, TM = hang(0, 0, 0, 40), hang(1, -1024, 0, 0), hang(0.5, -512, 0, 0)
	local BL, BR, BM = hang(0, 0, 1, -640), hang(1, -1024, 1, -640), hang(0.5, -512, 1, -640)
	local MID = hang(0.5, -512, 0.5, -320)
	local MP = Ui.pool(MID)
	local CX, CY, VW, VH, RIGHT = 512, 320, 1024, 640, 1008
	local MAP = RIGHT - 222

	-- ------------------------------------------------------------ vitals
	local vit = panel(TL, 16, 16, 254, 113, RED)
	tag(vit, "椿  //  VITALS", 14, 14, RED, "left", 130, 12)
	tag(vit, "OPTICS v2.77", 240, 14, DIM, "right", 110)
	local function meter(name, y, col, n, height)
		tag(vit, name, 14, y - 16, col)
		local set = bar(vit, 48, y - 16 - height / 2, 151, height, col, n)
		local val = tag(vit, "", 240, y - 16, col, "right", 36, 14)
		return set, val
	end
	local hpBar, hpVal = meter("HP", 49, RED, 10, 9)
	local armBar, armVal = meter("ARM", 65, CYAN, 1, 3)
	local kiBar, kiVal = meter("KI", 80, CYAN, 10, 6)
	local stateTag = tag(vit, "", 14, 82, CYAN, "left", 124, 11)
	local lightBar = bar(vit, 14, 94, 102, 3, CYAN)
	local focusTag = tag(vit, "", 240, 82, CYAN, "right", 112)
	local focusBar = bar(vit, 136, 94, 104, 3, CYAN)

	-- ------------------------------------------------------------ the lesson in hand (js/tutorial.js), under the vitals
	local tut, tutAccent = panel(TL, 16, 172, 296, 142, GOLD)
	local tutHead = tag(tut, "", 14, 14, GOLD, "left", 160, 10)
	local tutSkip = tag(tut, "[I] SKIP  [O] END", 284, 14, DIM, "right", 118, 9)
	-- the same lessons, said for thumbs
	local THUMBS = {
		look = { "Drag", "Drag a thumb on the right of the screen to look about you." },
		move = { "Left thumb", "Put a thumb down on the left of the screen and push: that is your stick. Pushed right out, you run: it is fast, and it is heard from much further off." },
		crouch = { "CROUCH", "CROUCH puts you down, and again stands you up. Crouched you make no sound, you are harder to see, and anything low will hide you. Creep a few steps." },
		weapon = { "DRAW · tap the weapon", "DRAW takes your weapon out and puts it away. Tap the weapon panel at the bottom to change it. ATTACK strikes or fires; with a gun out, AIM steadies it. People run from a drawn weapon and some ring the police. Draw it, then put it away." },
		coin = { "COIN", "Hold COIN to see where a coin will land, and let go to throw it. Whoever hears it walks over to look, and is not looking at you." },
		focus = { "FOCUS", "FOCUS: for a few seconds you see people through walls, and anyone you look at stays marked when it is over." },
		kill = { "KILL · DRAG", "Crouched, in the dark, behind someone who has not seen you: KILL is silent and DRAG chokes them out. DRAG again drags the body. A bush, a dumpster or deep shadow against a wall hides it." },
		map = { "MAP · LOG", "MAP opens the map and LOG the journal. The gold marker is the story. Everything else on the map is work on the side. Open the map." },
		["end"] = { "", "Follow the gold marker for the story. Tap a tattoo at the top of the screen to use it. The Controls list is on the pause screen (II)." },
	}
	local tutTitle = text(tut, "", 14, 35, 15, GOLD, "left", 268)
	local tutText = wrap(tut, "", 14, 55, 268, 11, 5)
	local tutKeys = tag(tut, "", 14, 131, CYAN, "left", 268, 10)
	local tutBar = bar(tut, 200, 129, 82, 3, CYAN)

	-- ------------------------------------------------------------ the radar
	local rad = panel(TR, MAP, 16, 222, 144, RED, 12)
	local glass = Instance.new("CanvasGroup") -- (a CanvasGroup, because it must cut off what turns inside it, and a plain Frame cannot)
	glass.Position = UDim2.fromOffset(2, 21); glass.Size = UDim2.fromOffset(218, 120); glass.BackgroundColor3 = hex("#031321"); glass.BackgroundTransparency = 0; glass.BorderSizePixel = 0
	glass.Parent = rad
	local turn = Instance.new("Frame"); turn.BackgroundTransparency = 1; turn.BorderSizePixel = 0; turn.AnchorPoint = Vector2.new(0.5, 0.5); turn.Position = UDim2.fromOffset(109, 59); turn.Size = UDim2.fromOffset(0, 0); turn.Rotation = 0
	local zoomScale = Instance.new("UIScale"); zoomScale.Scale = 1; zoomScale.Parent = turn
	turn.Parent = glass
	local city = MV.sheet(turn, 2)
	Ui.grid(glass, 218, 120, 22)
	local blipLayer = frame(rad, 2, 21, 218, 120, DARK, 1); blipLayer.ClipsDescendants = true
	local RP = Ui.pool(blipLayer)
	tag(rad, "M // MAP", 19, 11, CYAN, "left", 60, 9)
	local nesw = {}
	for i = 1, 4 do nesw[i] = tag(rad, string.sub("NESW", i, i), 88 + (i - 1) * 19, 11, DIM, "center", 16) end
	local headingTag = tag(rad, "", 212, 11, CYAN, "right", 50)
	local north = tag(rad, "N", 111, 40, PAPER, "center", 14)
	frame(rad, 6, 122, 2, 17, CYAN); frame(rad, 6, 138, 27, 2, CYAN); frame(rad, 197, 20, 20, 2, CYAN); frame(rad, 215, 20, 2, 24, CYAN)
	local lastTile, lastReach, lastNesw = nil, 0, 0
	local function radar()
		local p, yaw = G.player, G.cam.yaw
		local rot = -yaw - math.pi / 2
		local cs, sn = cos(rot), sin(rot)
		local zoom = 1 / (1 + abs(p.car and p.car.speed or 0) / 230) -- (it draws back as you drive faster)
		local k = 2 * zoom / TS
		turn.Rotation = math.deg(rot); zoomScale.Scale = zoom
		city.layer.Position = UDim2.fromOffset(-p.x * 2 / TS, -p.y * 2 / TS)
		local tx, ty, reach = floor(p.x / TS), floor(p.y / TS), ceil(66 / zoom) + 8
		local key = floor(tx / 8) * 4096 + floor(ty / 8)
		if key ~= lastTile or abs(reach - lastReach) > 12 then lastTile = key; lastReach = reach; city.window(tx, ty, reach + 8) end
		RP.begin()
		MV.blips(RP, function(wx, wy)
			local a, b = (wx - p.x) * k, (wy - p.y) * k
			local rx, ry = a * cs - b * sn, a * sn + b * cs
			local m = max(1, abs(rx) / 90, abs(ry) / 49)
			return 109 + rx / m, 59 + ry / m
		end, false, rot)
		RP.finish()
		local heading = (floor(yaw * 180 / math.pi + 0.5) + 90) % 360
		local q = floor(heading / 90 + 0.5) % 4 + 1
		if q ~= lastNesw then lastNesw = q; for i = 1, 4 do nesw[i].TextColor3 = i == q and GOLD or DIM end end
		C.text(headingTag, string.format("%03d°", heading))
		north.Position = UDim2.fromOffset(111 + sn * 77, 80 - cs * 40)
	end

	-- ------------------------------------------------------------ heat
	local heatX = MAP - 109
	local heat, heatAccent = panel(TR, heatX, 16, 101, 46, hex("#497081"))
	local heatHead = tag(heat, "熱 // HEAT", 51, 14, DIM, "center", 96)
	local stars = {}
	for i = 1, 5 do stars[i] = text(heat, "★", 16 + (i - 1) * 17, 31, 17, hex("#456073"), "center", 18) end
	local evadeTag = tag(heat, "EVADE", 9, 51, CYAN, "left", 36, 9)
	local evadeBar = bar(heat, 46, 49, 44, 4, CYAN)
	heat.ClipsDescendants = true
	local witTag = tag(heat, "目 WITNESSES", 9, 66, GOLD, "left", 70, 9)
	local witVal = tag(heat, "", 92, 66, GOLD, "right", 24, 10)
	local heatWas, STARDIM = -1, hex("#456073")
	-- The sixth level: the five stars crack, split down the middle and fall away, and what is left is the army's mark.
	local halves, cracks = {}, {}
	for i = 1, 5 do
		local sx, sy = 16 + (i - 1) * 17, 31
		local l = frame(heat, sx - 9, sy - 11, 9, 22, DARK, 1); l.ClipsDescendants = true
		local r = frame(heat, sx, sy - 11, 9, 22, DARK, 1); r.ClipsDescendants = true
		local tl = text(l, "★", 9, 11, 17, RED, "center", 18); local tr = text(r, "★", 0, 11, 17, RED, "center", 18)
		l.Visible = false; r.Visible = false
		halves[i] = { l = l, r = r, tl = tl, tr = tr, x = sx, y = sy }
		local c = frame(heat, sx, sy, 2, 0, PAPER); c.AnchorPoint = Vector2.new(0.5, 0.5); c.Rotation = 14; c.Visible = false
		cracks[i] = c
	end
	local armyTag = text(heat, "軍  ARMY", 51, 31, 17, RED, "center", 96); armyTag.Visible = false
	local breakOn = false

	-- ------------------------------------------------------------ the story, and the job in hand
	local trk = panel(TR, MAP, 166, 222, 109, GOLD)
	local trkHead = tag(trk, "", 12, 15, GOLD, "left", 110)
	local trkYen = tag(trk, "", 212, 15, CYAN, "right", 99, 12)
	local trkTitle = text(trk, "", 12, 35, 15, GOLD, "left", 199)
	local trkText = wrap(trk, "", 12, 54, 198, 11, 4)
	local job = panel(TR, MAP, 280, 222, 56, GOLD)
	local jobHead = tag(job, "", 12, 15, GOLD, "left", 198, 11)
	tag(job, "BACKSPACE / ABANDON", 12, 37, DIM, "left", 120, 9)
	local jobTimer = tag(job, "", 211, 37, CYAN, "right", 80, 11)

	-- ------------------------------------------------------------ what is in her hands, or the car she is in
	local EX, EY = RIGHT - 301, VH - 114
	local eq, eqAccent = panel(BR, EX, EY, 301, 98, RED)
	local foot = frame(eq, 0, 0, 301, 98, DARK, 1)
	local wheel = frame(eq, 0, 0, 301, 98, DARK, 1)
	-- the car
	local carName = text(wheel, "", 14, 21, 16, PAPER, "left", 150)
	local hullTag = tag(wheel, "", 14, 43, CYAN, "left", 160)
	local speedTag = tag(wheel, "", 241, 29, CYAN, "right", 90, 39)
	tag(wheel, "KM/H", 288, 38, DIM, "right", 42, 12)
	local hullBar = bar(wheel, 14, 56, 274, 7, CYAN, 18)
	tag(wheel, "[E] EXIT     [SPACE] HANDBRAKE", 14, 80, PAPER, "left", 270)
	-- the weapon
	local wName = tag(foot, "", 13, 16, PAPER, "left", 150, 13)
	local wState = tag(foot, "", 13, 61, RED, "left", 150)
	local magTag = tag(foot, "", 223, 27, CYAN, "right", 78, 42)
	local ammoTag = tag(foot, "", 286, 34, PAPER, "right", 62, 17)
	local jpTag = text(foot, "", 228, 25, 28, CYAN, "center", 120)
	local chip = frame(foot, 171, 49, 115, 16, CYAN)
	local chipTag = tag(chip, "", 57, 8, DARK, "center", 102, 11); chipTag.TextStrokeTransparency = 1
	local ORDER = { "katana", "pistol", "smg", "shotgun", "rifle" }
	local wslot = {}
	for i, id in ORDER do
		local f = frame(foot, 10 + 56 * (i - 1), 72, 54, 18, hex("#203140"))
		local t = tag(f, "", 27, 9, PAPER, "center", 52, 9)
		wslot[i] = { f = f, t = t, key = "" }
	end
	-- A side-on silhouette of the weapon in hand, in a box about 70 wide (hud.js, weaponIcon): the same blocks.
	local icons, iconNow, iconCol = {}, nil, nil
	local function icon(id, sil)
		local key = id .. (sil and "+" or "")
		if icons[key] then return icons[key] end
		local f = frame(foot, 32, 33, 1, 1, DARK, 1); f.Visible = false
		local list = {}
		local function r(a, b, w, h) local q = frame(f, a, b, w, h, CYAN); list[#list + 1] = q; return q end
		local function line(x0, y0, x1, y1, w)
			local dx, dy = x1 - x0, y1 - y0
			local l = frame(f, (x0 + x1) / 2, (y0 + y1) / 2, math.sqrt(dx * dx + dy * dy), w, CYAN)
			l.AnchorPoint = Vector2.new(0.5, 0.5); l.Rotation = math.deg(math.atan2(dy, dx)); list[#list + 1] = l
		end
		local function guard(x0, x1, y0, y1) line(x0, y0, x0, y1, 1.2); line(x0, y1, x1, y1, 1.2); line(x1, y1, x1 + 1, y0, 1.2); line((x0 + x1) / 2, y0, (x0 + x1) / 2 - 0.8, y0 + 3.2, 1.3) end -- trigger guard, and the trigger in it
		if id == "katana" or id == "odachi" then
			local L = id == "odachi" and 66 or 50
			r(-3, 2.4, 2.6, 5)                                                           -- pommel
			line(-1, 5, 15, 2.6, 4.2)                                                    -- the wrapped hilt
			for i = 0, 3 do line(1 + i * 3.6, 6.6 - i * 0.55, 3 + i * 3.6, 2.6 - i * 0.55, 0.9) end
			r(15.2, -3.8, 2.4, 11)                                                       -- guard
			r(17.6, -0.4, 3, 4.6)                                                        -- collar
			line(20, 1.6, 20 + L * 0.4, -0.2, 2.8); line(20 + L * 0.4, -0.2, 20 + L * 0.75, -3.2, 2.5); line(20 + L * 0.75, -3.2, 20 + L * 0.95, -6.4, 2) -- the blade, curving up
			line(20 + L * 0.95, -6.4, 20 + L, -8, 1.2)                                   -- its point
			line(22, 4.2, 20 + L * 0.4, 2.4, 0.8); line(20 + L * 0.4, 2.4, 20 + L * 0.75, -0.6, 0.8) -- the edge, a hair's breadth below
		elseif id == "pistol" then
			r(4, -5.5, 26, 5.5); r(30, -4.2, 2.4, 2.8)                                   -- slide, and the muzzle
			r(4.5, -7, 2, 1.6); r(27, -7, 1.6, 1.6)                                      -- sights
			line(4, -4.6, 1.6, -2.2, 2)                                                  -- hammer
			r(6, 0.6, 21, 2.6)                                                           -- frame
			line(10.5, 3, 7, 15.5, 7.4); r(4, 14.4, 7.6, 1.8)                            -- grip, and the magazine's foot
			guard(14.5, 20, 3.2, 8.4)
			for i = 0, 2 do r(7 + i * 1.8, -4.6, 0.8, 3.6).BackgroundTransparency = 0 end
			if sil then r(32.4, -5.2, 19, 4.8); r(51.4, -4.2, 1.4, 2.8) end
		elseif id == "smg" then
			r(6, -5, 28, 7.4)                                                            -- receiver
			r(34, -3.6, 12, 4.4); r(46, -2.6, 3, 2.4)                                    -- barrel shroud, muzzle
			for i = 0, 3 do r(36 + i * 2.6, -5, 1.2, 1.2) end                            -- vents along it
			r(10, -6.8, 18, 1.6); r(8, -8.6, 2, 2); r(42, -6.4, 1.6, 3)                  -- rail and sights
			line(23, 2.4, 20.5, 18, 5.8)                                                 -- the long magazine
			line(11.5, 2.4, 8.5, 12.5, 5.6)                                              -- grip
			guard(13.5, 18.5, 2.6, 7.4)
			line(6, -3, -10, -3, 2); line(-10, -3, -10, 6.5, 2.4); line(-10, 6.5, -3, 2.2, 1.5) -- the wire stock
			line(38, 1, 37, 6.5, 3)                                                      -- fore grip
			if sil then r(49, -4.8, 21, 6.4) end
		elseif id == "shotgun" then
			r(10, -4.4, 60, 2.8); r(70, -5, 2, 4)                                        -- barrel
			r(24, -0.8, 44, 2.8)                                                         -- the tube under it
			r(35, -1.8, 17, 5.6); for i = 0, 4 do r(37 + i * 2.8, 4, 1.2, 1.2) end       -- the pump, ribbed
			r(6, -5, 20, 8.6)                                                            -- receiver
			r(12, -1.4, 8, 2.2)                                                          -- the port
			line(6.5, -0.6, -12, 5.2, 7.6); r(-16.5, 0.6, 3.2, 10)                       -- stock and butt
			line(9, 4, 6.5, 10, 4.2)
			guard(11.5, 17, 3.8, 8.6)
			r(68.5, -6, 1.6, 1.6)
		else
			r(30, -2.6, 46, 2.4); r(76, -3.6, 5, 4.4)                                    -- barrel, and its brake
			r(28, -3.8, 22, 6)                                                           -- fore-end
			r(6, -4.2, 24, 8.4)                                                          -- receiver
			line(23, 4.2, 21, 13, 5.2)                                                   -- magazine
			r(11, -10.6, 22, 3.8); r(31.5, -11.6, 4.6, 5.8); r(7, -11.2, 4.4, 5.2)      -- the scope: tube, objective, eyepiece
			r(14, -6.8, 2, 2.8); r(27, -6.8, 2, 2.8); r(20, -12.6, 3, 2)                 -- its mounts, and the turret
			line(6.5, 0, -11, 4.4, 7); r(-16, -1.4, 3.6, 10.6); r(-9, -3.6, 13, 2.6)     -- stock, butt, cheek rest
			line(10.5, 4.2, 7.5, 12, 4.6)
			guard(12.5, 18, 4.2, 9)
			line(47, 2.2, 43, 12.5, 1.3); line(49, 2.2, 53.5, 12.5, 1.3)                 -- bipod
			if sil then r(81, -4, 17, 5.2) end
		end
		icons[key] = { f = f, list = list, col = CYAN }
		return icons[key]
	end
	-- reloading: a bar under the crosshair
	local relHold = frame(MID, 0, 0, 1024, 640, DARK, 1); relHold.Visible = false
	local relBar = bar(relHold, CX - 44, CY + 54, 88, 4, CYAN)
	tag(relHold, "RELOADING", CX, CY + 69, CYAN, "center", 120)
	local relOn = nil

	-- ------------------------------------------------------------ the tattoos bound to keys (js/magic.js, drawMagicHud)
	local MY = VH - 76
	local ink = panel(BL, 16, MY - 30, 278, 24, CYAN, 5)
	tag(ink, "彫 // CYBER-INK", 11, 12, CYAN, "left", 135, 11)
	local coinTag = tag(ink, "", 264, 12, GOLD, "right", 120)
	local onTag = tag(BL, "", 18, MY - 41, PAPER, "left", 275)
	local slots = {}
	for i = 1, 5 do
		local f, accent = panel(BL, 16 + (i - 1) * 56, MY, 53, 60, DIM, 7)
		local icon = Icons.new(f, 9, 9, 36)
		local glyph = text(f, "", 11, 52, 11, PAPER, "center", 16)
		local fill = Instance.new("Frame") -- the cooldown: it drains from the top
		fill.AnchorPoint = Vector2.new(0, 1); fill.Position = UDim2.new(0, 0, 1, -1); fill.Size = UDim2.new(1, 0, 0, 0); fill.BackgroundColor3 = Color3.fromRGB(85, 4, 29); fill.BackgroundTransparency = 0.22; fill.BorderSizePixel = 0
		fill.Parent = f
		local edge = frame(fill, 0, 0, 53, 1, RED)
		local cdTag = tag(f, "", 27, 31, PAPER, "center", 46, 15)
		local kiTag = tag(f, "", 41, 51, CYAN, "right", 28)
		local dash = tag(f, "—", 27, 32, DIM, "center", 30, 15)
		local key = frame(f, 5, 3, 16, 14, DIM)
		local keyTag = tag(key, G.spellKeys[i], 8, 7, hex("#03101c"), "center", 14, 11); keyTag.TextStrokeTransparency = 1
		slots[i] = { f = f, accent = accent, glyph = glyph, icon = icon, fill = fill, cd = cdTag, ki = kiTag, dash = dash, key = key, id = false, col = DIM, h = -1 }
	end

	-- ------------------------------------------------------------ the middle of the glass
	local district = text(TM, "", CX, 52, 18, PAPER, "center", 310)
	local msgs = {}
	for i = 1, 3 do msgs[i] = text(TM, "", CX, 96 + (i - 1) * 21, 13, PAPER, "center", 454) end
	local banner = panel(TM, CX - 228, 157, 456, 78, GOLD)
	local bannerT = text(banner, "", 228, 24, 22, GOLD, "center", 423)
	local bannerS = text(banner, "", 228, 54, 13, PAPER, "center", 423)
	local bannerSt = banner:FindFirstChildOfClass("UIStroke")
	local prompt = panel(BM, CX - 100, 558, 200, 32, CYAN)
	local promptBar = prompt:FindFirstChildOfClass("UIStroke")
	local promptT = text(prompt, "", 100, 16, 13, PAPER, "center", 320)
	local promptW, promptY = 0, 558
	local scanCorners = Ui.corners(MID, CYAN)
	local scanTag = tag(MID, "視 // SCAN", CX, CY - 50, CYAN, "center", 100)
	local card, cardAccent = panel(world, 0, 0, 162, 70, CYAN)
	local cardFaction = tag(card, "", 10, 12, CYAN, "left", 142)
	local cardName = text(card, "", 10, 28, 14, PAPER, "left", 142)
	local cardState = tag(card, "", 10, 43, CYAN, "left", 142)
	local cardBar = bar(card, 10, 55, 101, 4, CYAN, 8)
	local cardHp = tag(card, "", 152, 57, PAPER, "right", 44, 9)
	local bloom = { gap = 7, at = os.clock() }

	local W, H, K = 1024, 640, 1
	local function project(x, h, y) -- a place in the world, in canvas pixels; w: how far in front of the camera (behind, if negative)
		local v = cam:WorldToViewportPoint(Vector3.new(x * S, h * S, y * S))
		return v.X / K, v.Y / K, v.Z
	end

	-- The marker to follow: an arrowhead at the edge of the glass, stopped before it runs into an instrument (with room
	-- for its label), or a small square over the place itself once that is in view.
	local scanBounds = nil
	local function edgeArrow(o, col, pr)
		local p = G.player
		local cx, cy = W / 2, H / 2
		local qx, qy, qw = project(o.x, 44, o.y)
		local far = G.hypot(o.x - p.x, o.y - p.y)
		local sign = qw > 0 and 1 or -1
		local a = math.atan2((qy - cy) * sign, (qx - cx) * sign)
		local dx, dy = cos(a), sin(a)
		if dx == 0 then dx = 1e-8 end
		if dy == 0 then dy = 1e-8 end
		local k = min((cx - 50) / abs(dx), (cy - 38) / abs(dy))
		local sr, sm, sb = W - 1024, (W - 1024) / 2, H - 640 -- (where the right-hand, middle and bottom instruments have moved to on a wider glass)
		local bounds = {
			{ 0, 0, 323, 161 }, { MAP - 151 + sr, 0, W, 110 }, { MAP - 51 + sr, 0, W, G.active and 366 or 310 },
			{ 0, 497 + sb, 345, H }, { W - 367, 497 + sb, W, H },
		}
		if #G.messages > 0 then bounds[#bounds + 1] = { 220 + sm, 0, 804 + sm, 96 + 21 * #G.messages }
		elseif G.districtT > 0 then bounds[#bounds + 1] = { 300 + sm, 0, 724 + sm, 78 } end
		if G.banner then bounds[#bounds + 1] = { 233 + sm, 131, 791 + sm, 261 } end
		if G.tutorialView() then bounds[#bounds + 1] = { 0, 161, 323, 322 } end
		if pr ~= "" then bounds[#bounds + 1] = { 286 + sm, 532 + sb, 738 + sm, H } end
		if scanBounds then bounds[#bounds + 1] = scanBounds end
		for _, b in bounds do
			local l, r, t, bt = (b[1] - cx) / dx, (b[3] - cx) / dx, (b[2] - cy) / dy, (b[4] - cy) / dy
			local enter = max(min(l, r), min(t, bt))
			if enter > 0 and enter <= min(max(l, r), max(t, bt)) then k = min(k, enter) end
		end
		local inside = qw > 0 and G.hypot(qx - cx, qy - cy) < k
		if inside and far <= 700 then return end
		local x, y = inside and qx or cx + dx * k, inside and qy or cy + dy * k
		if inside then WP.rect(x, y, 8, 8, col, 0, 45) else WP.text("▲", x, y, 17, col, 0, false, math.deg(a) + 90) end
		WP.text(upper(o.label) .. " " .. floor(far / (16.6 * HS) + 0.5) .. "M", x, y + (y < cy and 16 or -16), 11, col, 0, true)
	end

	-- ------------------------------------------------------------ every frame
	local tick, pulseCol = 0, hex("#ff0a1e")
	function Hud.show(on) if sg.Enabled ~= on then sg.Enabled = on end end
	-- On a phone the thumbs own the bottom corners and there is half the room: the story and the job in hand go (the
	-- marker in the world says where), what she holds moves to the middle of the bottom edge, and the tattoos go to the
	-- top, where a finger can reach them without covering her. Touch lays its buttons out round these (Hud.rects).
	Hud.rects = { vit = vit, eq = eq, slots = {} }
	for i = 1, 5 do Hud.rects.slots[i] = slots[i].f end
	local touchUi = false
	function Hud.setTouch(on)
		if touchUi == on then return end
		touchUi = on
		TL.Position = UDim2.new(0, 0, 0, on and 70 or 40); tutSkip.Text = on and "SKIP ABOVE" or "[I] SKIP  [O] END" -- (clear of Roblox's own two buttons)
		trk.Position = UDim2.fromOffset(MAP, on and -4000 or 166); job.Position = UDim2.fromOffset(MAP, on and -4000 or 280)
		eq.Parent = on and BM or BR; eq.Position = UDim2.fromOffset(on and CX - 190 or EX, on and EY + 6 or EY)
		promptY = on and 484 or 558; promptW = -1; prompt.Position = UDim2.fromOffset(prompt.Position.X.Offset, promptY)
		ink.Parent = on and TM or BL; ink.Position = UDim2.fromOffset(on and CX - 139 or 16, on and 12 or MY - 30)
		onTag.Parent = on and TM or BL; onTag.Position = UDim2.fromOffset(on and CX - 137 or 18, on and 110 or MY - 41)
		for i = 1, 5 do slots[i].f.Parent = on and TM or BL; slots[i].f.Position = UDim2.fromOffset((on and CX - 139 or 16) + (i - 1) * 56, on and 40 or MY) end
		tut.Position = UDim2.fromOffset(16, on and 196 or 172)
		for i = 1, 3 do msgs[i].Position = UDim2.fromOffset(CX, (on and 124 or 96) + (i - 1) * (on and 17 or 21)) end
		banner.Position = UDim2.fromOffset(CX - 228, on and 182 or 157)
	end
	sg.Enabled = true
	function Hud.update(dt)
		W, H, K = fit()
		local p, t = G.player, G.time
		local w = G.WEAPONS[p.cur]
		tick += 1

		-- one pass over everyone: is she seen, is anyone alert and close, who is noticing her and from which side
		local seen, hot = false, false
		MP.begin(); WP.begin()
		local playing = not p.dead and not p.car
		local focus = G.focusT > 0
		local best = nil
		scanBounds = nil
		for _, g in G.npcs do
			if not g.dead then
				if g.seen then seen = true end
				local dx, dy = g.x - p.x, g.y - p.y
				local d = G.hypot(dx, dy)
				local al = g.state == "alert"
				if al and d < 760 then hot = true end
				if playing and g.kind ~= "civ" and d <= 620 then
					-- an arc on a ring round the middle of the screen, filling as they make up their mind
					local hunt = g.state == "search" or g.state == "investigate"
					if (al or hunt or (g.sus or 0) >= 0.03) and (al or G.hostile(g)) then
						local a = -math.pi / 2 + G.angDiff(math.atan2(dy, dx), G.cam.yaw)
						local f, on = al and 1 or max(g.sus or 0, 0.08), (g.seen or al) and 1 or 0.4 -- faint while they are only looking for you
						local R, half = 132, 0.2
						local x, y, deg = CX + cos(a) * R, CY + sin(a) * R, math.deg(a) + 90
						MP.rect(x, y, 2 * R * sin(half + 0.012), 8, Color3.new(0, 0, 0), 1 - 0.55 * on, deg)
						MP.rect(x, y, 2 * R * sin(half * f), 4, al and hex("#ff3c3c") or (g.sus or 0) > 0.6 and hex("#ff7a3c") or hex("#ffc23c"), 1 - (al and 0.75 + sin(t * 9) * 0.2 or 0.92) * on, deg)
					end
				end
				local tgt = g.kind == "target" or g.mark
				if (focus or g.tagged or tgt) and d < 1300 then
					local fx, fy, fw = project(g.x, g.z or 0, g.y)
					local hx, hy, hw = project(g.x, (g.z or 0) + 30 * HS, g.y)
					if fw > 0.5 and hw > 0.5 then
						local x, y = (fx + hx) / 2, (fy + hy) / 2
						if focus and x >= 0 and x < W and y >= 0 and y < H then -- in focus everyone is bracketed, walls or no walls
							local hh = clamp(abs(fy - hy) + 6, 16, 300)
							local ww = hh * 0.46 + 4
							local col = tgt and GOLD or al and RED or CYAN
							local pu = 1.5 + 1.5 * sin(t * 5 + (g.seed or 0))
							local bx, by, bw, bh, kk = x - ww / 2 - pu, y - hh / 2 - pu, ww + 2 * pu, hh + 2 * pu, min(10, ww * 0.37)
							for cxn = 0, 1 do for cyn = 0, 1 do
								local ax, ay = bx + cxn * bw, by + cyn * bh
								WP.rect(ax + (0.5 - cxn) * kk, ay, kk, 1.6, col); WP.rect(ax, ay + (0.5 - cyn) * kk, 1.6, kk, col)
							end end
							local dc = G.hypot(x - W / 2, y - H / 2)
							if not best or dc < best.d then best = { g = g, x = x, y = y, col = col, d = dc } end
						end
						if tgt and d < 780 then -- the one she has come for: a gold diamond over the head
							local s = clamp(190 / hw, 0.55, 1.5)
							WP.rect(hx, hy - (18 + 13) * s + sin(t * 3) * 2, 8 * s, 8 * s, GOLD, 0, 45)
						end
					end
				end
			end
		end
		if G.heat > 0 then -- 目, an eye: those whose word it is that she did it
			for _, g in G.witnesses do
				if g.x and not g.dead and not g.gone and not g.away and G.hypot(g.x - p.x, g.y - p.y) < 780 then
					local hx, hy, hw = project(g.x, (g.z or 0) + 37 * HS, g.y)
					if hw > 2 then WP.text("目", hx + 12, hy - 12, 12, RED) end
				end
			end
		end

		-- the whole picture
		local hurt = p.hurtT * 2
		local cast = max(0, 1 - (t - (G.magic.castAt or -10)) * 2.4)
		if hurt > 0 then pulse(min(0.85, hurt * 0.6), pulseCol) elseif cast > 0 and G.magic.castCol then pulse(cast * cast * 0.5, arr(G.magic.castCol)) else pulse(0) end
		danger(min(0.32, max(p.hurtT * 0.45, hot and 0.07 + sin(t * 6) * 0.03 or 0, (p.hp < 30 and not p.dead) and 0.18 or 0)))
		local fo = focus and clamp(min(G.focusT * 2, ((G.focusMax or 7) - G.focusT) * 5), 0, 1) or 0
		if fo > 0 then
			local wave = 1 - ((t * 0.36) % 1) * 1.25
			scanLine.Position = UDim2.new(0, 0, wave, 0); scanGlow.Position = UDim2.new(0, 0, wave, 2)
			scanLine.BackgroundTransparency = 1 - 0.5 * fo; scanGlow.BackgroundTransparency = 1 - 0.16 * fo
			C.show(scanLine, true); C.show(scanGlow, true)
		else C.show(scanLine, false); C.show(scanGlow, false) end

		-- vitals
		hpBar(p.hp / 100); C.text(hpVal, tostring(ceil(max(0, p.hp))))
		armBar(p.armor / 100); C.text(armVal, tostring(ceil(p.armor)))
		kiBar((p.ki or 0) / 100); C.text(kiVal, tostring(ceil(p.ki or 0)))
		local peek = (p.peek or 0) > 0.1
		local safe = p.inBush or (p.cover and not peek)
		local lit = p.light or 0
		local state = seen and "COMBAT // 発見" or p.car and "DRIVING // 車" or p.swim and "SWIMMING // 泳" or p.inBush and "HIDDEN // 隠" or peek and "PEEK // 覗" or p.cover and "IN COVER // 陰" or p.beam and "TORCH BEAM // 照" or lit > 0.15 and "EXPOSED // 光" or "SHADOW // 影"
		local scol = seen and RED or (peek or (not safe and (p.beam or lit > 0.15))) and GOLD or CYAN
		C.text(stateTag, state); stateTag.TextColor3 = scol
		lightBar(safe and 0.05 or G.VIS_DARK + (1 - G.VIS_DARK) * lit, scol)
		C.text(focusTag, focus and string.format("視 %.1fS", G.focusT) or G.focusCd > 0 and ("RECHARGE " .. ceil(G.focusCd) .. "S") or "[X] FOCUS 視")
		focusTag.TextColor3 = focus and GOLD or CYAN
		focusBar(focus and G.focusT / (G.focusMax or 7) or 1 - G.focusCd / 18)

		radar()

		-- heat
		local hn = G.heat
		if hn ~= heatWas then
			heatWas = hn
			heat.Size = UDim2.fromOffset(101, hn > 0 and 82 or 46)
			heatAccent(hn > 0 and RED or hex("#497081")); heatHead.TextColor3 = hn > 0 and RED or DIM
			for _, o in { evadeTag, witTag, witVal } do o.Visible = hn > 0 end
		end
		evadeBar(hn > 0 and G.evadeFrac() or 0)
		if hn >= 6 then
			local bt = G.time - (G.heatBreak or -99)
			breakOn = true
			heatHead.Text = "戒厳令 // MARTIAL LAW"
			for i = 1, 5 do
				local st = bt - (i - 1) * 0.09 -- one after another, left to right
				local hv, c = halves[i], cracks[i]
				if st < 0 then stars[i].Visible = true; stars[i].TextColor3 = RED; hv.l.Visible = false; hv.r.Visible = false; c.Visible = false
				elseif st < 0.45 then -- it shakes, whitens, and a crack runs down it
					stars[i].Visible = true; stars[i].TextColor3 = (floor(st * 30) % 2 == 0) and PAPER or RED
					stars[i].Position = UDim2.fromOffset(hv.x + math.sin(st * 90) * 1.5, hv.y + math.cos(st * 70) * 1)
					c.Visible = true; c.Size = UDim2.fromOffset(2, 20 * st / 0.45)
				elseif st < 1.5 then -- and the two halves fall apart
					local u = st - 0.45
					stars[i].Visible = false; c.Visible = false
					hv.l.Visible = true; hv.r.Visible = true
					hv.l.Position = UDim2.fromOffset(hv.x - 9 - u * 22, hv.y - 11 - u * 26 + u * u * 95)
					hv.r.Position = UDim2.fromOffset(hv.x + u * 22, hv.y - 11 - u * 18 + u * u * 95)
					hv.tl.TextTransparency = u; hv.tr.TextTransparency = u
				else stars[i].Visible = false; hv.l.Visible = false; hv.r.Visible = false; c.Visible = false end
			end
			armyTag.Visible = bt > 1.3
			armyTag.TextColor3 = (floor(t * 4) % 2 == 0) and RED or PAPER
			armyTag.TextSize = bt < 1.7 and 17 + (1.7 - math.max(1.3, bt)) * 30 or 17
		else
			if breakOn then
				breakOn = false; armyTag.Visible = false; heatHead.Text = "熱 // HEAT"
				for i = 1, 5 do stars[i].Visible = true; stars[i].Position = UDim2.fromOffset(halves[i].x, halves[i].y); halves[i].l.Visible = false; halves[i].r.Visible = false; cracks[i].Visible = false end
			end
			for i = 1, 5 do stars[i].TextColor3 = i <= hn and ((floor(t * 3) + i - 1) % 2 == 1 and BLUE or RED) or STARDIM end
		end
		if hn > 0 then local wn, away = G.witnessCount(); C.text(witVal, wn .. (away and "+" or "")) end -- how many who saw her are alive and in reach (+: and somebody who is not)

		-- the story and the job
		local Mn, q = G.main, G.active
		local st = Mn.steps[Mn.i]
		C.text(trkHead, "本筋 // " .. min(Mn.i, #Mn.steps) .. "/" .. #Mn.steps); C.text(trkYen, yen(p.yen))
		C.text(trkTitle, st and upper(st.title) or "THE STORY IS TOLD"); C.text(trkText, st and (st.text or "") or "The city is yours.")
		C.show(job, q ~= nil)
		if q then
			C.text(jobHead, upper("仕事 // " .. q.title))
			local count = q.pts and ((q.step or 1) .. "/" .. #q.pts .. "  ") or ""
			local left = 0
			if q.type == "gang" and q.mob then for _, n in q.mob do if not n.dead then left += 1 end end end
			C.text(jobTimer, q.time and (count .. max(0, ceil(q.t)) .. "S") or q.type == "gang" and (left .. " LEFT") or "")
			jobTimer.TextColor3 = (q.time and q.t < 10) and RED or CYAN
		end

		-- hands, or the wheel
		C.show(wheel, p.car ~= nil); C.show(foot, p.car == nil)
		eqAccent(p.car and CYAN or RED)
		local reloading = false
		if p.car then
			local c = p.car
			C.text(carName, upper(c.t.name)); C.text(hullTag, "HULL  " .. ceil(c.hp) .. " / " .. c.t.hp)
			C.text(speedTag, tostring(floor(abs(c.speed) * 0.45 + 0.5)))
			hullBar(c.hp / c.t.hp, c.hp < 40 and RED or CYAN)
		elseif w then
			local sil = p.sil[p.cur] == true
			C.text(wName, upper(w.name .. " " .. w.jp))
			local ic = icon(p.cur, sil and not w.melee)
			if ic ~= iconNow then if iconNow then iconNow.f.Visible = false end; iconNow = ic; ic.f.Visible = true end
			local icol = p.armed and CYAN or DIM
			if ic.col ~= icol then ic.col = icol; for _, o in ic.list do o.BackgroundColor3 = icol end end
			C.text(wState, p.armed and "ARMED / H HOLSTER" or "STOWED / H DRAW"); wState.TextColor3 = p.armed and RED or DIM
			C.show(magTag, not w.melee); C.show(ammoTag, not w.melee); C.show(jpTag, w.melee == true)
			if w.melee then C.text(jpTag, w.jp)
			else
				local mg = p.mag[p.cur] or 0
				C.text(magTag, string.format("%02d", mg)); magTag.TextColor3 = mg > 0 and CYAN or RED
				C.text(ammoTag, "/ " .. (p.ammo[p.cur] or 0))
			end
			C.text(chipTag, w.melee and "SILENT" or sil and "SUPPRESSED" or "LOUD")
			chip.BackgroundColor3 = (w.melee or sil) and CYAN or RED
			for i, id in ORDER do
				local on = p.cur == id or (i == 1 and p.cur == "odachi")
				local key = (on and "1" or "0") .. (p.own[id] and "1" or "0") .. p.cur
				local sl = wslot[i]
				if sl.key ~= key then
					sl.key = key
					sl.f.BackgroundColor3 = on and RED or hex("#203140")
					sl.t.Text = upper(i .. " " .. (on and (" " .. p.cur) or id)); sl.t.TextColor3 = on and WHITE or p.own[id] and PAPER or hex("#8da1af")
				end
			end
			reloading = p.reloadT > 0 and not w.melee
			if reloading then relBar(1 - p.reloadT / (w.reload or 1)) end
		end
		if reloading ~= relOn then relOn = reloading; relHold.Visible = reloading end

		-- tattoos
		local Mg = G.magic
		C.text(coinTag, "[Q] COINS  " .. p.coins .. "/6")
		local on = {}
		if Mg.veil > 0 then on[#on + 1] = "VEIL " .. ceil(Mg.veil) .. "S" end
		if Mg.feather > 0 then on[#on + 1] = "FEATHER " .. ceil(Mg.feather) .. "S" end
		if Mg.mend > 0 then on[#on + 1] = "MENDING" end
		if p.ink and p.ink.kodama then on[#on + 1] = "霊" end
		if p.ink and p.ink.hoo then on[#on + 1] = (t - Mg.rebirthAt < 300) and "鳳 SPENT" or "鳳" end
		local bound = p.slots or {}
		C.text(onTag, #on > 0 and table.concat(on, " / ") or (not p.car and #bound == 0) and "FIND A TATTOO PARLOUR" or "")
		for i = 1, 5 do
			local sl, id = slots[i], bound[i]
			C.show(sl.f, p.car == nil)
			if not p.car then
				local tt = id and G.TATTOO[id] or nil
				local cd = tt and (Mg.cd[tt.id] or 0) or 0
				local ready = tt ~= nil and (p.ki or 0) >= tt.ki and cd <= 0
				local col = not tt and DIM or ready and CYAN or RED
				if sl.id ~= (id or false) then
					sl.id = id or false
					sl.glyph.Text = tt and tt.jp or ""; if tt then sl.glyph.TextColor3 = hex(tt.c) end
					sl.icon.set(tt and tt.id or false, tt and hex(tt.c) or DIM)
					sl.ki.Text = tt and tostring(tt.ki) or ""; sl.dash.Visible = tt == nil
				end
				if sl.col ~= col then sl.col = col; sl.accent(col); sl.key.BackgroundColor3 = col; sl.glyph.TextTransparency = ready and 0 or 0.45 end
				sl.icon.fade((tt and not ready) and 0.6 or 0)
				local hgt = (tt and cd > 0) and floor(58 * cd / tt.cd) or 0
				if hgt ~= sl.h then sl.h = hgt; sl.fill.Size = UDim2.new(1, 0, 0, hgt); sl.fill.Visible = hgt > 0 end
				C.text(sl.cd, (tt and cd > 0) and string.format(cd < 3 and "%.1f" or "%.0f", cd) or "")
			end
		end

		-- the lesson
		local tv = G.tutorialView()
		C.show(tut, tv ~= nil)
		if tv then
			local col = tv.done and CYAN or GOLD
			tutAccent(col); tutHead.TextColor3 = col; tutTitle.TextColor3 = col
			C.text(tutHead, tv.last and "手引き // DONE" or ("手引き // LESSON " .. tv.n .. "/" .. tv.of))
			C.text(tutTitle, (tv.done and "✓  " or ((tv.kanji or "") .. "  ")) .. upper(tv.title))
			local th = touchUi and THUMBS[tv.id]
			C.text(tutText, th and th[2] or tv.text or ""); C.text(tutKeys, upper(th and th[1] or tv.keys or ""))
			tutBar(tv.frac or 0)
		end

		-- words in the middle
		C.text(district, upper(G.district or ""))
		local da = clamp(G.districtT or 0, 0, 1)
		district.TextTransparency = 1 - da; district.TextStrokeTransparency = 1 - da * 0.55
		for i = 1, 3 do
			local m = G.messages[i]
			C.text(msgs[i], m and m.text or "")
			if m then local a = clamp(m.t, 0, 1); msgs[i].TextTransparency = 1 - a; msgs[i].TextStrokeTransparency = 1 - a * 0.55 end
		end
		local b = G.banner
		C.show(banner, b ~= nil)
		if b then
			local a = clamp(min(b.t, (6 - b.t) * 3), 0, 1)
			C.text(bannerT, b.title); C.text(bannerS, b.sub or "")
			bannerT.TextTransparency = 1 - a; bannerS.TextTransparency = 1 - a; bannerT.TextStrokeTransparency = 1 - a * 0.55; bannerS.TextStrokeTransparency = 1 - a * 0.55
		end
		local pr = p.dead and "" or G.prompt()
		if p.car and pr == "E  get out" then pr = "" end -- (the driving cluster already says so)
		C.show(prompt, pr ~= "")
		if pr ~= "" then
			local s = upper(pr)
			if touchUi then s = string.gsub(string.gsub(s, "^E  ", "USE  "), "^F  ", "DRAG  ") end
			C.text(promptT, s)
			local width = min(350, (utf8.len(s) or #s) * 6.6 + 38)
			if abs(width - promptW) > 1 then
				promptW = width
				prompt.Position = UDim2.fromOffset(CX - width / 2, promptY); prompt.Size = UDim2.fromOffset(width, 32); promptT.Position = UDim2.fromOffset(width / 2, 16)
			end
		end

		-- focus: the scan frame in the middle of the lens, and the card for whoever is nearest to it
		if focus then
			scanCorners(CX - 54, CY - 40, 108, 80, CYAN, 13); C.show(scanTag, true)
			MP.rect(CX, CY, 2, 2, CYAN)
		else scanCorners(nil); C.show(scanTag, false) end
		C.show(card, focus and best ~= nil)
		if focus and best then
			local g, col = best.g, best.col
			local civ, cop = g.kind == "civ", g.kind == "cop"
			local name = g.kind == "target" and g.site and g.site.def.name or g.mark and (G.active and G.active.title or "Bounty") or g.fixer and g.fixer.name or g.sniper and "Marksman" or g.role == "heavy" and "Heavy" or g.role == "elite" and "Lieutenant" or g.army and "Soldier" or g.swat and "SWAT" or cop and "Officer" or civ and "Citizen" or "Guard"
			local stt = g.state == "alert" and "ALERT" or (not civ and G.hostile(g)) and ((g.state or "") .. " // HOSTILE") or (g.state or "")
			local sm = (W - 1024) / 2
			local left, top = (best.x > W / 2 and 290 or 572) + sm, ((best.y < H / 2 or G.banner) and 369 or 196) + (H - 640) / 2
			scanBounds = { left - 51, top - 26, left + 213, top + 96 }
			card.Position = UDim2.fromOffset(left, top)
			cardAccent(col); cardFaction.TextColor3 = col; cardState.TextColor3 = col
			C.text(cardFaction, cop and "KPD" or civ and "CIVILIAN" or "KUROGANE-KAI"); C.text(cardName, upper(name)); C.text(cardState, upper(stt))
			cardBar(g.hp / (civ and 40 or 100), col); C.text(cardHp, ceil(g.hp) .. " HP")
			local sx = best.x > W / 2 and left + 162 or left
			WP.line(sx, top + 32, sx + (best.x > W / 2 and 15 or -15), top + 32, 1, col)
			WP.line(sx + (best.x > W / 2 and 15 or -15), top + 32, best.x, best.y, 1, col)
		end
		if focus and p.tagging then -- holding her sights on someone: a ring that closes, and they are tagged
			local n = floor(clamp(p.tagging.t / 0.35, 0, 1) * 16)
			for i = 0, n - 1 do local a = -math.pi / 2 + (i + 0.5) / 16 * TAU; MP.rect(CX + cos(a) * 21, CY + sin(a) * 21, 8.4, 2, CYAN, 0, math.deg(a) + 90) end
		end
		-- what she is told directly (a takedown can leave the one it happened to behind the camera)
		local fbn = 0
		for _, f in G.fx do
			if f.type == "text" and f.feedback then
				local u = f.t / f.dur
				MP.text(f.text, CX, CY + 100 - 16 * u + 17 * fbn, 14, hex(f.col or "#e8c35a"), u * u)
				fbn += 1
			end
		end

		-- the marker to follow
		local o = G.objective()
		if o then edgeArrow(o, G.active and hex(o.col) or GOLD, pr) end

		-- the crosshair: its arms stand as far apart as her shots are going (three in four land inside them): wider on the
		-- move, kicked open by each quick shot, closer crouched or aiming. It opens at once and closes smoothly.
		if not p.car and not p.dead and p.armed and w then
			local ppr = (H / 2) / math.tan(math.rad(cam.FieldOfView) / 2)
			local want = w.melee and 5 or clamp(G.spreadNow() * 0.5 * ppr, 3, 64)
			local now = os.clock()
			local el = clamp(now - bloom.at, 0, 0.1)
			bloom.at = now
			bloom.gap += (want - bloom.gap) * min(1, el * (want > bloom.gap and 45 or 12))
			local gap = bloom.gap
			MP.rect(CX + gap + 3, CY, 6, 1.5, PAPER); MP.rect(CX - gap - 3, CY, 6, 1.5, PAPER)
			MP.rect(CX, CY + gap + 3, 1.5, 6, PAPER); MP.rect(CX, CY - gap - 3, 1.5, 6, PAPER)
			MP.rect(CX, CY, 2, 2, CYAN)
		end
		-- One of hers has just hit someone: four ticks round the middle of the screen, thin and white for a body hit, a bright
		-- crimson pair apiece for the head or a kill. They spring outward and are gone.
		local hm = G.hitmark
		if hm and not p.car then
			local age, big = t - hm.at, hm.kind ~= "body"
			local life = big and 0.34 or 0.2
			if age >= 0 and age < life then
				local u, kq = age / life, math.sqrt(0.5)
				local r0, len = (big and 8 or 7) + 4 * math.sqrt(u), big and 7 or 6
				local tr = 1 - min(1, (1 - u) * 1.7)
				for _, d in { { 1, 1 }, { -1, 1 }, { 1, -1 }, { -1, -1 } } do
					for _, off in (big and { -2.2, 2.2 } or { 0 }) do
						local ox, oy = -d[2] * kq * off, d[1] * kq * off
						local mx, my = CX + d[1] * kq * (r0 + len / 2) + ox, CY + d[2] * kq * (r0 + len / 2) + oy
						MP.rect(mx, my, len, big and 2 or 1.5, big and RED or WHITE, tr, d[1] * d[2] > 0 and 45 or -45)
					end
				end
			end
		end
		MP.finish(); WP.finish()
	end
	return Hud
end
