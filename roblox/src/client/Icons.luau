--!nolint
-- Icons: a drawn emblem for each tattoo, in place of a bare character. Each is a few strokes on a 40 x 40 field — the
-- snake's coil, a fox-fire flame, a crane's feather — set on a dark medallion ringed in the tattoo's own colour. They are
-- built from rotated frames, so they need no image and scale with whatever holds them.
local Icons = {}

local function arc(cx, cy, r, a0, a1, n)
	local out = {}
	for i = 0, n do
		local a = math.rad(a0 + (a1 - a0) * i / n)
		out[#out + 1] = { cx + math.cos(a) * r, cy + math.sin(a) * r }
	end
	return out
end
local function join(...)
	local out = {}
	for _, l in { ... } do for _, q in l do out[#out + 1] = q end end
	return out
end

-- each: a list of strokes; a stroke is a list of points, with an optional width (w) and dot (a filled circle of radius r)
local ART = {
	hebi = { -- a snake, coiled twice, with its tongue out
		{ w = 3.4, { 28, 7 }, { 19, 6 }, { 12, 10 }, { 11, 16 }, { 16, 20 }, { 25, 21 }, { 30, 26 }, { 28, 32 }, { 20, 35 }, { 10, 33 } },
		{ dot = 3, 29, 7 }, { w = 1.4, { 31, 6 }, { 36, 3 } }, { w = 1.4, { 31, 7 }, { 36, 9 } },
	},
	kitsune = { -- fox-fire: a flame with a heart in it, and a wisp beside
		{ w = 2.6, { 20, 3 }, { 25, 11 }, { 30, 19 }, { 30, 27 }, { 26, 33 }, { 20, 36 }, { 14, 33 }, { 10, 27 }, { 11, 19 }, { 15, 13 }, { 17, 19 }, { 20, 3 } },
		{ w = 2.2, { 20, 21 }, { 23, 27 }, { 20, 31 }, { 17, 27 }, { 20, 21 } },
		{ dot = 1.6, 33, 9 }, { dot = 1.2, 7, 12 },
	},
	tsuru = { -- a crane's feather
		{ w = 2.4, { 8, 35 }, { 15, 26 }, { 23, 15 }, { 31, 5 } },
		{ w = 1.8, { 14, 27 }, { 23, 27 } }, { w = 1.8, { 18, 22 }, { 28, 21 } }, { w = 1.8, { 22, 16 }, { 31, 14 } },
		{ w = 1.8, { 14, 27 }, { 12, 18 } }, { w = 1.8, { 18, 22 }, { 17, 12 } }, { w = 1.8, { 22, 16 }, { 23, 7 } }, { w = 1.8, { 27, 10 }, { 33, 9 } },
	},
	koi = { -- a carp, turning
		{ w = 2.6, { 5, 21 }, { 10, 14 }, { 18, 11 }, { 26, 13 }, { 31, 20 }, { 26, 27 }, { 18, 29 }, { 10, 27 }, { 5, 21 } },
		{ w = 2.6, { 31, 20 }, { 37, 12 }, { 36, 20 }, { 37, 29 }, { 31, 20 } },
		{ dot = 1.7, 11, 19 }, { w = 1.6, { 17, 15 }, { 20, 20 }, { 17, 25 } }, { w = 1.6, { 23, 16 }, { 25, 20 }, { 23, 24 } },
	},
	kage = { -- a waning moon, and the eye that does not find you
		join(arc(18, 20, 14, 50, 310, 14), arc(26, 20, 11, 285, 75, 10)),
		{ dot = 1.8, 31, 20 },
	},
	tora = { -- three claws, torn downward
		{ w = 3.4, { 11, 6 }, { 9, 16 }, { 11, 27 }, { 15, 35 } }, { w = 3.8, { 21, 4 }, { 19, 15 }, { 21, 27 }, { 25, 36 } }, { w = 3.4, { 31, 6 }, { 29, 16 }, { 31, 26 }, { 34, 33 } },
	},
	raijin = { -- a bolt
		{ w = 3, { 25, 3 }, { 11, 21 }, { 19, 21 }, { 14, 37 }, { 30, 16 }, { 22, 16 }, { 25, 3 } },
	},
	fujin = { -- three gusts, each curling over at its end
		{ w = 2.6, { 5, 13 }, { 23, 13 }, { 28, 11 }, { 29, 7 }, { 26, 5 }, { 23, 7 } },
		{ w = 2.6, { 3, 21 }, { 29, 21 }, { 34, 23 }, { 35, 28 }, { 31, 30 }, { 28, 27 } },
		{ w = 2.6, { 8, 29 }, { 19, 29 }, { 22, 31 }, { 22, 35 }, { 19, 36 } },
	},
	tengu = { -- upward, twice, and the ground left behind
		{ w = 3.2, { 8, 21 }, { 20, 7 }, { 32, 21 } }, { w = 3.2, { 8, 31 }, { 20, 17 }, { 32, 31 } }, { w = 2, { 12, 36 }, { 28, 36 } },
	},
	kodama = { -- a leaf
		{ w = 2.6, { 20, 4 }, { 28, 11 }, { 30, 20 }, { 27, 28 }, { 20, 33 }, { 13, 28 }, { 10, 20 }, { 12, 11 }, { 20, 4 } },
		{ w = 2, { 20, 10 }, { 20, 38 } }, { w = 1.6, { 20, 18 }, { 26, 13 } }, { w = 1.6, { 20, 23 }, { 14, 18 } }, { w = 1.6, { 20, 27 }, { 25, 23 } },
	},
	ryu = { -- a dragon's head in profile, breathing
		{ w = 2.8, { 6, 30 }, { 8, 20 }, { 14, 13 }, { 22, 11 }, { 27, 14 }, { 24, 19 }, { 17, 21 }, { 24, 24 }, { 22, 29 }, { 13, 32 }, { 6, 30 } },
		{ w = 2, { 14, 13 }, { 11, 5 } }, { w = 2, { 19, 11 }, { 19, 4 } }, { dot = 1.6, 16, 17 },
		{ w = 2.2, { 28, 18 }, { 36, 13 } }, { w = 2.2, { 28, 21 }, { 37, 21 } }, { w = 2.2, { 27, 24 }, { 35, 29 } },
	},
	hoo = { -- the phoenix: the sun, and wings over it
		arc(20, 26, 6.5, 0, 360, 14),
		{ w = 2.6, { 15, 22 }, { 9, 17 }, { 4, 9 }, { 10, 12 }, { 11, 5 }, { 17, 13 }, { 20, 17 } },
		{ w = 2.6, { 25, 22 }, { 31, 17 }, { 36, 9 }, { 30, 12 }, { 29, 5 }, { 23, 13 }, { 20, 17 } },
		{ w = 2, { 20, 33 }, { 20, 38 } }, { w = 1.6, { 16, 32 }, { 13, 37 } }, { w = 1.6, { 24, 32 }, { 27, 37 } },
	},
}

local function round(f) local c = Instance.new("UICorner"); c.CornerRadius = UDim.new(1, 0); c.Parent = f end

-- An emblem `size` pixels across, its top left corner at (x, y). Returns a holder with :set(id, colour) and :fade(0..1).
function Icons.new(parent, x, y, size)
	local I = { id = false, marks = {} }
	local f = Instance.new("Frame")
	f.Position = UDim2.fromOffset(x, y); f.Size = UDim2.fromOffset(size, size); f.BackgroundColor3 = Color3.fromRGB(6, 9, 16); f.BackgroundTransparency = 0.15; f.BorderSizePixel = 0
	round(f); f.Visible = false
	local st = Instance.new("UIStroke"); st.Thickness = math.max(1.5, size / 22); st.Color = Color3.new(1, 1, 1); st.Parent = f
	local g = Instance.new("UIGradient"); g.Rotation = 90; g.Parent = f
	local art = Instance.new("Frame"); art.BackgroundTransparency = 1; art.Size = UDim2.fromScale(1, 1); art.Parent = f
	f.Parent = parent
	I.frame, I.stroke = f, st
	local k = size / 40 * 0.8
	local off = size * 0.1
	local function seg(ax, ay, bx, by, w, col)
		local d = Instance.new("Frame")
		local dx, dy = bx - ax, by - ay
		local len = math.sqrt(dx * dx + dy * dy)
		d.AnchorPoint = Vector2.new(0.5, 0.5); d.Position = UDim2.fromOffset(off + (ax + bx) / 2 * k, off + (ay + by) / 2 * k)
		d.Size = UDim2.fromOffset(len * k + w * k * 1.35, w * k * 1.35); d.Rotation = math.deg(math.atan2(dy, dx)); d.BackgroundColor3 = col; d.BorderSizePixel = 0
		round(d); d.Parent = art
		I.marks[#I.marks + 1] = d
	end
	function I.set(id, col)
		if I.id == id then return end
		I.id = id
		for _, m in I.marks do m:Destroy() end
		table.clear(I.marks)
		f.Visible = id ~= false and ART[id] ~= nil
		if not f.Visible then return end
		st.Color = col
		g.Color = ColorSequence.new(Color3.new(col.R * 0.42, col.G * 0.42, col.B * 0.42), Color3.new(col.R * 0.08, col.G * 0.08, col.B * 0.1))
		f.BackgroundColor3 = Color3.new(1, 1, 1)
		local light = Color3.new(0.55 + col.R * 0.45, 0.55 + col.G * 0.45, 0.55 + col.B * 0.45)
		for _, s in ART[id] do
			if s.dot then
				local d = Instance.new("Frame")
				d.AnchorPoint = Vector2.new(0.5, 0.5); d.Position = UDim2.fromOffset(off + s[1] * k, off + s[2] * k); d.Size = UDim2.fromOffset(s.dot * 2 * k, s.dot * 2 * k)
				d.BackgroundColor3 = light; d.BorderSizePixel = 0; round(d); d.Parent = art
				I.marks[#I.marks + 1] = d
			else
				local w = s.w or 2.6
				for i = 1, #s - 1 do seg(s[i][1], s[i][2], s[i + 1][1], s[i + 1][2], w, light) end
			end
		end
		I.fadeV = nil
	end
	function I.fade(t)
		if I.fadeV == t then return end
		I.fadeV = t
		for _, m in I.marks do m.BackgroundTransparency = t end
		st.Transparency = t; f.BackgroundTransparency = 0.15 + t * 0.5
	end
	return I
end

return Icons
