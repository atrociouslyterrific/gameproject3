--!nolint
-- Draw: the small things every part of the client's picture needs. The simulation works in the web game's units (x east,
-- y south, h up; a tile is 32); Roblox draws it in studs, four units to the stud, with the simulation's y along Roblox's Z.
local Draw = {}

local S = 0.25
Draw.S = S

function Draw.V(x, h, y) return Vector3.new(x * S, h * S, y * S) end
-- facing: the simulation's angle a looks along (cos a, sin a) over the ground
function Draw.yaw(a) return CFrame.Angles(0, -a - math.pi / 2, 0) end
function Draw.at(x, h, y, a) return CFrame.new(x * S, h * S, y * S) * CFrame.Angles(0, -(a or 0) - math.pi / 2, 0) end

local hexCache = {}
function Draw.hex(s) -- '#rrggbb'
	local c = hexCache[s]
	if not c then c = Color3.fromRGB(tonumber(s:sub(2, 3), 16), tonumber(s:sub(4, 5), 16), tonumber(s:sub(6, 7), 16)); hexCache[s] = c end
	return c
end
function Draw.rgbs(s) -- '255,140,26'
	local c = hexCache[s]
	if not c then local r, g, b = s:match("(%d+),(%d+),(%d+)"); c = Color3.fromRGB(tonumber(r), tonumber(g), tonumber(b)); hexCache[s] = c end
	return c
end
function Draw.arr(t) return Color3.new(math.clamp(t[1], 0, 1), math.clamp(t[2], 0, 1), math.clamp(t[3], 0, 1)) end

local SMOOTH = Enum.SurfaceType.Smooth
-- An anchored part nothing can touch: the simulation does all the colliding.
function Draw.part(parent, size, cf, color, material, shape)
	local p = Instance.new(shape == "wedge" and "WedgePart" or shape == "corner" and "CornerWedgePart" or "Part")
	if shape == "ball" then p.Shape = Enum.PartType.Ball elseif shape == "cyl" then p.Shape = Enum.PartType.Cylinder end
	p.Anchored = true; p.CanCollide = false; p.CanQuery = false; p.CanTouch = false; p.CastShadow = false
	p.TopSurface = SMOOTH; p.BottomSurface = SMOOTH
	p.Size = size; p.CFrame = cf; p.Color = color; p.Material = material or Enum.Material.SmoothPlastic
	p.Parent = parent
	return p
end
-- A box given as the simulation gives it: from (x0, y0) to (x1, y1) over the ground, from height h0 to h1.
function Draw.box(parent, x0, y0, x1, y1, h0, h1, color, material)
	return Draw.part(parent, Vector3.new((x1 - x0) * S, (h1 - h0) * S, (y1 - y0) * S), CFrame.new((x0 + x1) / 2 * S, (h0 + h1) / 2 * S, (y0 + y1) / 2 * S), color, material)
end
-- A flat disc lying on the ground (a cylinder on its side), r units across the radius.
function Draw.disc(parent, x, h, y, r, color, material)
	return Draw.part(parent, Vector3.new(0.1, r * 2 * S, r * 2 * S), CFrame.new(x * S, h * S, y * S) * CFrame.Angles(0, 0, math.pi / 2), color, material, "cyl")
end
function Draw.light(parent, color, range, brightness)
	local l = Instance.new("PointLight")
	l.Color = color; l.Range = range; l.Brightness = brightness or 1; l.Shadows = false
	l.Parent = parent
	return l
end
-- Writing on a face of a part.
function Draw.sign(part, face, text, color, font)
	local g = Instance.new("SurfaceGui")
	g.Face = face; g.SizingMode = Enum.SurfaceGuiSizingMode.PixelsPerStud; g.PixelsPerStud = 24; g.LightInfluence = 0; g.Brightness = 2
	local t = Instance.new("TextLabel")
	t.Size = UDim2.fromScale(1, 1); t.BackgroundTransparency = 1; t.Text = text; t.TextColor3 = color; t.TextScaled = true
	t.Font = font or Enum.Font.GothamBlack
	t.Parent = g
	g.Parent = part
	return g
end
-- A beam between two points (simulation coordinates): a thin neon part.
function Draw.beam(parent, x0, h0, y0, x1, h1, y1, width, color)
	local a, b = Vector3.new(x0 * S, h0 * S, y0 * S), Vector3.new(x1 * S, h1 * S, y1 * S)
	local len = (b - a).Magnitude
	if len < 0.01 then len = 0.01; b = a + Vector3.new(0, 0, 0.01) end
	return Draw.part(parent, Vector3.new(width, width, len), CFrame.lookAt((a + b) / 2, b), color, Enum.Material.Neon)
end
function Draw.setBeam(p, x0, h0, y0, x1, h1, y1, width)
	local a, b = Vector3.new(x0 * S, h0 * S, y0 * S), Vector3.new(x1 * S, h1 * S, y1 * S)
	local len = (b - a).Magnitude
	if len < 0.01 then len = 0.01; b = a + Vector3.new(0, 0, 0.01) end
	p.Size = Vector3.new(width, width, len); p.CFrame = CFrame.lookAt((a + b) / 2, b)
end
-- A square bar between two points given as {x, h, y} in simulation units, w wide and t deep (not lit: give a material).
local UPX = Vector3.new(1, 0, 0)
function Draw.bar(parent, a, b, w, t, color, material)
	local p, q = Vector3.new(a[1] * S, a[2] * S, a[3] * S), Vector3.new(b[1] * S, b[2] * S, b[3] * S)
	local d = q - p
	local len = d.Magnitude
	if len < 0.01 then len = 0.01; q = p + Vector3.new(0, 0, 0.01); d = q - p end
	local steep = math.abs(d.Y) > 0.99 * len
	local cf = steep and CFrame.lookAt((p + q) / 2, q, UPX) or CFrame.lookAt((p + q) / 2, q)
	return Draw.part(parent, Vector3.new(w * S, (t or w) * S, len), cf, color, material or Enum.Material.Metal)
end
-- A round tube between two such points, r units in radius (a cylinder lies along its own X).
function Draw.tube(parent, a, b, r, color, material)
	local p, q = Vector3.new(a[1] * S, a[2] * S, a[3] * S), Vector3.new(b[1] * S, b[2] * S, b[3] * S)
	local d = q - p
	local len = d.Magnitude
	if len < 0.01 then len = 0.01; q = p + Vector3.new(0, 0.01, 0); d = q - p end
	local steep = math.abs(d.Y) > 0.99 * len
	local cf = (steep and CFrame.lookAt((p + q) / 2, q, UPX) or CFrame.lookAt((p + q) / 2, q)) * CFrame.Angles(0, math.pi / 2, 0)
	return Draw.part(parent, Vector3.new(len, r * 2 * S, r * 2 * S), cf, color, material or Enum.Material.Metal, "cyl")
end
-- A ball, or an egg: rx across and ry up, in simulation units, centred at (x, h, y).
-- (A ball part is always round, so an egg is a block wearing the engine's own sphere mesh.)
function Draw.blob(parent, x, h, y, rx, ry, color, material)
	if math.abs(rx - ry) < 0.01 then return Draw.part(parent, Vector3.new(rx * 2 * S, rx * 2 * S, rx * 2 * S), CFrame.new(x * S, h * S, y * S), color, material, "ball") end
	local p = Draw.part(parent, Vector3.new(rx * 2 * S, ry * 2 * S, rx * 2 * S), CFrame.new(x * S, h * S, y * S), color, material)
	local m = Instance.new("SpecialMesh"); m.MeshType = Enum.MeshType.Sphere; m.Parent = p
	return p
end
-- A hip roof over (x0, z0)-(x1, z1): eaves at height y, rising `rise` to a ridge along the middle of the long way. Two wedges
-- for the long slopes and a corner wedge at each corner. (A wedge is tall at its back, +Z. A corner wedge is taken to have
-- its peak over its +X, -Z corner: CORNER_TURN is the one number to change if Studio shows the hip ends turned.)
Draw.CORNER_TURN = 0
function Draw.hip(parent, x0, z0, x1, z1, y, rise, color, material)
	local out = {}
	local w, d = x1 - x0, z1 - z0
	local half = math.min(w, d) / 2
	local hs, rs, yc = half * S, rise * S, y * S + rise * S / 2
	local function wedge(len, cx, cz, turn)
		if len < 0.05 then return end
		out[#out + 1] = Draw.part(parent, Vector3.new(len * S, rs, hs), CFrame.new(cx * S, yc, cz * S) * CFrame.Angles(0, turn, 0), color, material, "wedge")
	end
	local function corner(cx, cz, turn)
		out[#out + 1] = Draw.part(parent, Vector3.new(hs, rs, hs), CFrame.new(cx * S, yc, cz * S) * CFrame.Angles(0, turn + Draw.CORNER_TURN, 0), color, material, "corner")
	end
	local PI = math.pi
	if w >= d then
		local ra, rb, mz = x0 + half, x1 - half, (z0 + z1) / 2
		wedge(rb - ra, (ra + rb) / 2, (z0 + mz) / 2, 0); wedge(rb - ra, (ra + rb) / 2, (mz + z1) / 2, PI)
		corner((x0 + ra) / 2, (z0 + mz) / 2, -PI / 2); corner((x0 + ra) / 2, (mz + z1) / 2, 0)   -- west end: peak to the east
		corner((rb + x1) / 2, (z0 + mz) / 2, PI); corner((rb + x1) / 2, (mz + z1) / 2, PI / 2)    -- east end: peak to the west
	else
		local ra, rb, mx = z0 + half, z1 - half, (x0 + x1) / 2
		wedge(rb - ra, (x0 + mx) / 2, (ra + rb) / 2, PI / 2); wedge(rb - ra, (mx + x1) / 2, (ra + rb) / 2, -PI / 2)
		corner((x0 + mx) / 2, (z0 + ra) / 2, -PI / 2); corner((mx + x1) / 2, (z0 + ra) / 2, PI)   -- north end: peak to the south
		corner((x0 + mx) / 2, (rb + z1) / 2, 0); corner((mx + x1) / 2, (rb + z1) / 2, PI / 2)     -- south end: peak to the north
	end
	return out
end

return Draw
