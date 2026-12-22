--!nolint
-- The tutorial. A new game opens with a short run of lessons, one on the screen at a time, and each is finished by doing the
-- thing it describes. I skips the one showing; O ends them all, or brings them back. After that come the notes: a line
-- each, once each, the first time it is any use. Nothing here changes the game: it watches, and says what it sees.
-- Ported from js/tutorial.js, with the keys as they are in the Roblox version.
return function(G)
	local TAU, PI = math.pi * 2, math.pi
	local hypot = G.hypot
	local function turn(a, b) local d = (a - b) % TAU; if d > PI then d -= TAU end; return math.abs(d) end

	local LEAST = 1.5 -- every lesson stays up at least this long, so that it is seen to have been there at all
	local LESSONS = {
		{ id = "look", kanji = "見", title = "Look around", keys = "Mouse",
			text = "Move the mouse to look about you. The arrow keys turn the view as well.",
			done = function(s) return s.turned > 1.2 end },
		{ id = "move", kanji = "歩", title = "Walk and run", keys = "W A S D · Shift",
			text = "W A S D to walk. Hold Shift to run: it is fast, and it is heard from much further off.",
			done = function(s) return s.walked > 90 and s.ran > 0.4 end },
		{ id = "crouch", kanji = "忍", title = "Crouch", keys = "C",
			text = "C crouches, and C again stands you up. Crouched you make no sound, you are harder to see, and anything low will hide you. Creep a few steps.",
			done = function(s) return s.crept > 35 end },
		{ id = "dark", kanji = "闇", title = "Light and shadow", keys = "",
			text = "The line under VITALS, top left, says how plainly you can be seen: EXPOSED under a lamp, SHADOW away from one. Find some shadow and stand in it.",
			done = function(s) return s.shadow > 0.8 end },
		{ id = "weapon", kanji = "刀", title = "Weapons", keys = "H · 1–5 · Click",
			text = "H draws your weapon and puts it away; 1 to 5 or the wheel choose one, and its own number again puts it away. Left click attacks, right click aims. People run from a drawn weapon and some ring the police. Draw it, then put it away.",
			done = function(s, p) return s.drew and not p.armed end },
		{ id = "coin", kanji = "銭", title = "Throw a coin", keys = "Q",
			text = "Hold Q to see where a coin will land, and let go to throw it. Whoever hears it walks over to look, and is not looking at you.",
			done = function(s) return s.threw end },
		{ id = "focus", kanji = "視", title = "Focus", keys = "X",
			text = "X: for a few seconds you see people through walls, and anyone you look at stays marked when it is over.",
			done = function() return G.focusT > 0 end },
		{ id = "kill", kanji = "殺", title = "From behind", keys = "V · F", read = 13,
			text = "Crouched, in the dark, behind someone who has not seen you: V kills without a sound and F chokes them out. F again drags the body. A bush, a dumpster or deep shadow against a wall hides it." },
		{ id = "witness", kanji = "目", title = "Witnesses", keys = "", read = 16,
			text = "Nobody can say it was you unless they saw you do it. A red ☎ is someone ringing the police about you: stop them before they get through. 目 marks whoever saw you. With none of them alive, the police have nothing." },
		{ id = "map", kanji = "図", title = "Map and journal", keys = "M · J · K",
			text = "M opens the map and J the journal; K saves. The gold marker is the story. Everything else on the map is work on the side. Open the map.",
			done = function(s) return s.pages end },
	}
	local LAST = { id = "end", kanji = "完", title = "That is all of it", keys = "O", read = 8,
		text = "Follow the gold marker for the story. O brings these lessons back whenever you want them; the Controls list is on the pause screen (P)." }

	-- The notes: {id, when, what is said}. Each is said once in a game, and not two in the same few seconds.
	local function near(n, d) return hypot(n.x - G.player.x, n.y - G.player.y) < d end
	local NOTES = {
		{ "behind", function() return G.stealthTarget() ~= nil end, "Behind them, and they have not seen you. V kills without a sound; F chokes them out." },
		{ "body", function(p)
			for _, b in G.bodies do if not b.hidden and b ~= p.drag and G.time - (b.deadAt or -9) < 1.5 and near(b, 60) then return true end end
			return false
		end, "A body is found where it lies. F drags it: a bush, a dumpster or deep shadow against a wall hides it." },
		{ "call", function()
			for _, n in G.npcs do if not n.dead and n.kind == "civ" and (n.panicT or 0) > 0 and type(n.call) == "table" and near(n, 520) then return true end end
			return false
		end, "Red ☎: a witness is ringing the police, and saw you. Reach them before they get through and nobody can say it was you." },
		{ "tip", function() return G.heat <= 0 and G.time - (G.police.tipAt or -99) < 1 end, "The police are coming to look, with no name to go on. Put your weapon away and keep off the body, and they have nothing." },
		{ "heat", function() return G.heat > 0 end, "Wanted. 目 marks everyone who saw you. Keep out of their sight until EVADE fills, or leave no witness alive." },
		{ "seen", function()
			for _, n in G.npcs do if not n.dead and n.kind ~= "civ" and n.seen and n.sus > 0.25 and n.sus < 1 then return true end end
			return false
		end, "The mark over his head fills as he makes you out. Get out of his sight before it closes." },
	}

	local function fresh() return { on = false, notes = false, i = 1, t = 0, ok = 0, said = {}, wait = 0, s = nil, last = nil } end
	G.tutorial = fresh()

	-- What she has done since this lesson came up.
	local function open(Tt)
		local p = G.player
		Tt.t = 0; Tt.ok = 0
		Tt.s = { turned = 0, walked = 0, ran = 0, crept = 0, shadow = 0, drew = false, threw = false, pages = false, coins = p.coins, flying = #G.coins }
		Tt.last = { x = p.x, y = p.y, ang = p.ang }
	end
	local function watch(Tt, dt)
		local p, s, l = G.player, Tt.s, Tt.last
		local d = hypot(p.x - l.x, p.y - l.y)
		local afoot = not p.car and not p.dead
		if afoot and d < 60 then -- (further than that in one step is not walking: a save loaded, a car left, a fall)
			s.turned += turn(p.ang, l.ang); s.walked += d
			if dt > 0 and d / dt > 60 and not p.sneak and not p.air and not p.swim then s.ran += dt end -- walking is 27 a second, running 98
			if p.sneak then s.crept += d end
		end
		s.shadow = (afoot and (p.light < 0.3 or p.inBush) and not p.beam) and s.shadow + dt or 0 -- (dim will do: near the house nowhere is black, and the lesson never ended)
		if p.armed then s.drew = true end
		if p.coins < s.coins or #G.coins > s.flying then s.threw = true end
		if G.showMap or G.showLog then s.pages = true end
		Tt.last = { x = p.x, y = p.y, ang = p.ang }
	end
	local function lessonAt(Tt) return LESSONS[Tt.i] or LAST end

	function G.startTutorial()
		local Tt = fresh()
		G.tutorial = Tt
		Tt.on = true; Tt.notes = true; open(Tt)
		G.msg("Tutorial. I skips a lesson; O ends it.", 6)
	end
	function G.endTutorial(quiet) -- the lessons, and the notes with them
		local Tt = G.tutorial
		local was = Tt.on or Tt.notes
		Tt.on = false; Tt.notes = false
		if was then G.tutorialSeen = true; if not quiet then G.msg("Tutorial off. O brings it back.", 4) end end
	end
	function G.tutorialToggle() if G.tutorial.on or G.tutorial.notes then G.endTutorial() else G.startTutorial() end end
	local function nextLesson(Tt)
		Tt.i += 1
		if Tt.i > #LESSONS + 1 then Tt.on = false; G.tutorialSeen = true; return end -- (the notes go on)
		open(Tt)
	end
	function G.tutorialSkip() local Tt = G.tutorial; if Tt.on then nextLesson(Tt) end end

	-- Once a frame while the game is being played. dt: seconds of real play.
	function G.updateTutorial(dt)
		local Tt, p = G.tutorial, G.player
		if not p or p.dead then return end
		if Tt.on then
			local L = lessonAt(Tt)
			Tt.t += dt; watch(Tt, dt)
			if Tt.ok > 0 then Tt.ok -= dt; if Tt.ok <= 0 then nextLesson(Tt) end -- done: the tick shows for a moment, and then the next one
			elseif Tt.t >= LEAST and ((L.read and Tt.t >= L.read) or (not L.read and L.done(Tt.s, p))) then
				Tt.ok = L == LAST and 0.01 or 0.9
				if L ~= LAST then G.sfx.ping() end
			elseif L.id == "coin" and Tt.s.coins <= 0 and Tt.t > 9 then Tt.ok = 0.9
			elseif not L.read and Tt.t > 60 then Tt.ok = 0.9 end -- (nobody is kept on one lesson for ever) -- (no coins to throw: it has been read, at least)
		end
		if Tt.notes then
			Tt.wait -= dt
			if Tt.wait <= 0 then
				for _, note in NOTES do
					if not Tt.said[note[1]] and note[2](p) then Tt.said[note[1]] = true; Tt.wait = 5; G.msg(note[3], 9); break end
				end
			end
		end
	end

	-- What the HUD is to show: nil, or the lesson now up. frac: how far through a lesson that is only read.
	function G.tutorialView()
		local Tt = G.tutorial
		if not Tt.on then return nil end
		local L = lessonAt(Tt)
		return { id = L.id, n = math.min(Tt.i, #LESSONS), of = #LESSONS, kanji = L.kanji, title = L.title, text = L.text, keys = L.keys, done = Tt.ok > 0, last = L == LAST, frac = L.read and math.min(1, Tt.t / L.read) or nil }
	end
end
