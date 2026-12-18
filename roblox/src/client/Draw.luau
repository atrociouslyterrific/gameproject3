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
	local p = Instance.new(shape == "wedge" and "WedgePart" or "Part")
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

return Draw
