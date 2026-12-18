--!nolint
-- A stand-in for the Roblox engine, just real enough to run the client's code under the plain `luau` program and see that
-- nothing in it falls over. Positions add up; rotations are ignored. See tests/client.sh.
local Mock = { buttons = {}, events = {}, count = {}, render = nil }

local V3 = {}; V3.__index = function(v, k) if k == "Magnitude" then return math.sqrt(v.X * v.X + v.Y * v.Y + v.Z * v.Z) end return nil end
local function v3(x, y, z) return setmetatable({ X = x or 0, Y = y or 0, Z = z or 0 }, V3) end
V3.__add = function(a, b) return v3(a.X + b.X, a.Y + b.Y, a.Z + b.Z) end
V3.__sub = function(a, b) return v3(a.X - b.X, a.Y - b.Y, a.Z - b.Z) end
V3.__mul = function(a, b) if type(b) == "number" then return v3(a.X * b, a.Y * b, a.Z * b) end return v3(a * b.X, a * b.Y, a * b.Z) end
V3.__div = function(a, b) return v3(a.X / b, a.Y / b, a.Z / b) end
V3.__unm = function(a) return v3(-a.X, -a.Y, -a.Z) end
local CF = {}; CF.__index = function(c, k) if k == "RightVector" then return v3(1, 0, 0) elseif k == "UpVector" then return v3(0, 1, 0) elseif k == "LookVector" then return v3(0, 0, -1) end return nil end
local function cf(p) return setmetatable({ Position = p }, CF) end
CF.__mul = function(a, b) if getmetatable(b) == CF then return cf(a.Position + b.Position) end return a.Position + b end
local C3 = {}; C3.__index = C3
local function c3(r, g, b) assert(type(r) == "number" and type(g) == "number" and type(b) == "number", "Color3 wants three numbers"); return setmetatable({ R = r, G = g, B = b }, C3) end
function C3.Lerp(a, b, t) return c3(a.R + (b.R - a.R) * t, a.G + (b.G - a.G) * t, a.B + (b.B - a.B) * t) end

local function num(...) for i = 1, select("#", ...) do local v = select(i, ...); assert(type(v) == "number" and v == v, "expected a number, got " .. tostring(v)) end end
local env = {}
env.Vector3 = { new = function(x, y, z) num(x or 0, y or 0, z or 0); return v3(x, y, z) end }
env.Vector2 = { new = function(x, y) num(x or 0, y or 0); return { X = x or 0, Y = y or 0 } end }
env.CFrame = {
	new = function(x, y, z) if getmetatable(x) == V3 then return cf(x) end; num(x or 0, y or 0, z or 0); return cf(v3(x, y, z)) end,
	Angles = function(a, b, c) num(a, b, c); return cf(v3()) end,
	lookAt = function(a, b) assert(getmetatable(a) == V3 and getmetatable(b) == V3); return cf(a) end,
	fromMatrix = function(p, vx, vy, vz) assert(getmetatable(p) == V3 and getmetatable(vx) == V3 and getmetatable(vy) == V3 and (vz == nil or getmetatable(vz) == V3)); num(p.X, p.Y, p.Z, vx.X, vx.Y, vx.Z, vy.X, vy.Y, vy.Z); return cf(p) end,
}
env.Color3 = { new = function(r, g, b) return c3(r or 0, g or 0, b or 0) end, fromRGB = function(r, g, b) return c3(r / 255, g / 255, b / 255) end }
env.UDim2 = { new = function(a, b, c, d) num(a, b, c, d); return { a, b, c, d } end, fromScale = function(a, b) num(a, b); return { a, 0, b, 0 } end, fromOffset = function(a, b) num(a, b); return { 0, a, 0, b } end }
env.UDim = { new = function(a, b) num(a, b); return { a, b } end }
local enumCache = {}
local function enum(path)
	local e = enumCache[path]
	if not e then
		e = setmetatable({ path = path }, { __index = function(_, k) if k == "Value" then return 200 end return enum(path .. "." .. k) end, __tostring = function() return path end })
		enumCache[path] = e
	end
	return e
end
env.Enum = enum("Enum")

local EVENTS = { Activated = true, InputBegan = true, InputEnded = true, InputChanged = true, WindowFocusReleased = true, OnClientEvent = true }
local Inst = {}
local function new(class, name)
	Mock.count[class] = (Mock.count[class] or 0) + 1
	local o = setmetatable({ _class = class, _props = { Name = name or class }, _kids = {}, _attr = {} }, Inst)
	if class == "TextButton" then table.insert(Mock.buttons, o) end
	return o
end
local METHODS = {}
function METHODS.FindFirstChild(o, n) for _, c in o._kids do if c._props.Name == n then return c end end return nil end
function METHODS.FindFirstChildOfClass(o, cl) for _, c in o._kids do if c._class == cl then return c end end return nil end
function METHODS.WaitForChild(o, n) local c = METHODS.FindFirstChild(o, n); if not c then c = new("Folder", n); c.Parent = o end; return c end
function METHODS.Destroy(o) o.Parent = nil; o._dead = true; for _, c in table.clone(o._kids) do METHODS.Destroy(c) end end
function METHODS.SetAttribute(o, k, v) o._attr[k] = v end
function METHODS.GetAttribute(o, k) return o._attr[k] end
function METHODS.PivotTo(o, c) assert(getmetatable(c) == CF) end
function METHODS.PlayLocalSound(o, s) Mock.count.played = (Mock.count.played or 0) + 1 end
function METHODS.GetMouseDelta() return { X = Mock.mouseDX or 0, Y = 0 } end
function METHODS.GetFocusedTextBox() return nil end
function METHODS.SetCoreGuiEnabled() end
function METHODS.BindToRenderStep(o, name, pri, fn) num(pri); Mock.render = fn end
function METHODS.WorldToViewportPoint(o, v) assert(getmetatable(v) == V3); return v3(640, 300, 10), true end
function METHODS.InvokeServer(o) return { slots = {}, tutorialSeen = false, persistent = false } end
function METHODS.FireServer(o, slot, d) Mock.saved = d; Mock.savedSlot = slot end
function METHODS.GetService(o, n) return METHODS.WaitForChild(o, n) end
Inst.__index = function(o, k)
	local v = rawget(o, "_props")[k]
	if v ~= nil then return v end
	if METHODS[k] then return METHODS[k] end
	if EVENTS[k] then
		local list = {}
		local e = { list = list, Connect = function(_, fn) table.insert(list, fn); return { Disconnect = function() end } end }
		rawget(o, "_props")[k] = e
		if o._class ~= "TextButton" then Mock.events[k] = list end
		return e
	end
	local c = METHODS.FindFirstChild(o, k)
	if c then return c end
	if k == "ViewportSize" then return { X = 1280, Y = 720 } elseif k == "FieldOfView" then return 70 end
	if k == "Parent" then return nil end
	error("read of " .. o._class .. "." .. tostring(k) .. ", which was never set", 2)
end
Inst.__newindex = function(o, k, v)
	assert(not rawget(o, "_dead") or k == "Parent", "set " .. tostring(k) .. " on a destroyed " .. o._class)
	local props = rawget(o, "_props")
	if k == "Parent" then
		local old = props.Parent
		if old then local i = table.find(old._kids, o); if i then table.remove(old._kids, i) end end
		if v then table.insert(v._kids, o) end
		props.Parent = v
		return
	end
	if k == "CFrame" then assert(getmetatable(v) == CF, "CFrame expected") end
	if k == "Size" and (o._class == "Part" or o._class == "WedgePart") then assert(getmetatable(v) == V3, "Vector3 size expected") end
	if k == "Color" or k:sub(-6) == "Color3" then assert(getmetatable(v) == C3, k .. " wants a Color3 on " .. o._class) end
	if k == "Text" then assert(type(v) == "string", "Text wants a string, got " .. type(v)) end
	if k == "Transparency" or k == "TextTransparency" or k == "BackgroundTransparency" then num(v) end
	props[k] = v
end
env.Instance = { new = function(class) return new(class) end }
local game = new("DataModel", "game")
env.game = game
env.workspace = METHODS.WaitForChild(game, "Workspace")
local cam = new("Camera", "CurrentCamera"); cam.Parent = env.workspace
local players = METHODS.WaitForChild(game, "Players")
local me = new("Player", "LocalPlayer"); me.Parent = players
env.task = { wait = function() end, spawn = function(fn, ...) fn(...) end }
do -- (for the effects, the sky, the HUD, the menus and the sound: sequences, hover events, Sound:Play)
	local function seq(...) return { _seq = true, ... } end
	env.NumberSequence = { new = function(a, b) if type(a) == "table" then for _, k in a do assert(k._seq) end else num(a, b or 0) end; return seq(a, b) end }
	env.NumberSequenceKeypoint = { new = function(t, v) num(t, v); return seq(t, v) end }
	env.NumberRange = { new = function(a, b) num(a, b or a); return seq(a, b) end }
	env.ColorSequence = { new = function(a, b) if getmetatable(a) ~= C3 then for _, k in a do assert(k._seq) end end; return seq(a, b) end }
	env.ColorSequenceKeypoint = { new = function(t, c) num(t); assert(getmetatable(c) == C3); return seq(t, c) end }
	EVENTS.MouseEnter = true; EVENTS.MouseLeave = true
	function METHODS.Play(o) assert(o._class == "Sound"); Mock.count.played = (Mock.count.played or 0) + 1 end
	function METHODS.Stop(o) assert(o._class == "Sound") end
	function METHODS.Emit(o, n) assert(o._class == "ParticleEmitter" and type(n) == "number"); Mock.count.emitted = (Mock.count.emitted or 0) + n end
	local strict, SEQ = Inst.__newindex, { UIGradient = true, ParticleEmitter = true, Trail = true, Beam = true }
	Inst.__newindex = function(o, k, v) -- gradients and emitters take a sequence where a part takes a number or a colour
		if SEQ[o._class] and (k == "Transparency" or k == "Color" or k == "Size") then
			assert(type(v) == "table" and v._seq, k .. " wants a sequence on " .. o._class)
			rawget(o, "_props")[k] = v
			return
		end
		return strict(o, k, v)
	end
end
Mock.env, Mock.new, Mock.game = env, new, game
return Mock
