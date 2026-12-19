--!nolint
-- Server: keeps each player's three save slots. The game itself is single-player and runs on the client (every player has
-- their own Kagerō City), so all the server does is remember what the client hands it.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local DataStoreService = game:GetService("DataStoreService")
local HttpService = game:GetService("HttpService")

local folder = ReplicatedStorage:WaitForChild("Tsubaki")
local loadFn = Instance.new("RemoteFunction"); loadFn.Name = "Load"; loadFn.Parent = folder
local saveEv = Instance.new("RemoteEvent"); saveEv.Name = "Save"; saveEv.Parent = folder

-- The player's avatar plays Tsubaki. Nothing in the world collides, so it is anchored the moment it appears and the
-- client stands it where the simulation has her (src/client/Avatar.luau).
local function hold(character)
	local root = character:WaitForChild("HumanoidRootPart", 10)
	if root then root.Anchored = true end
end
local function watch(player)
	player.CharacterAdded:Connect(hold)
	if player.Character then hold(player.Character) end
end
Players.PlayerAdded:Connect(watch)
for _, pl in Players:GetPlayers() do watch(pl) end

local store = nil
do
	local ok, res = pcall(function() return DataStoreService:GetDataStore("TsubakiSaves_v1") end)
	if ok then store = res else warn("[Tsubaki] no DataStore here (" .. tostring(res) .. "): saves last for this session only") end
end

local MAX_BYTES, WRITE_GAP = 400000, 10
local cache = {} -- [player] = { data = { slots = { ["1"] = …, ["2"] = …, ["3"] = … }, tutorialSeen = bool }, dirty, lastWrite, loaded, persistent }

local function key(player) return "p_" .. player.UserId end
local function fetch(player)
	local c = cache[player]
	if c then return c end
	c = { data = { slots = {} }, dirty = false, lastWrite = 0, persistent = false }
	cache[player] = c
	if store then
		local ok, res = pcall(function() return store:GetAsync(key(player)) end)
		if ok then
			c.persistent = true
			if type(res) == "table" and type(res.slots) == "table" then c.data = res end
		else
			warn("[Tsubaki] could not read saves for " .. player.Name .. ": " .. tostring(res))
		end
	end
	return c
end
local function flush(player)
	local c = cache[player]
	if not c or not c.dirty or not store or not c.persistent then return end
	c.dirty = false; c.lastWrite = os.clock()
	local ok, err = pcall(function() store:SetAsync(key(player), c.data) end)
	if not ok then c.dirty = true; warn("[Tsubaki] save failed for " .. player.Name .. ": " .. tostring(err)) end
end

loadFn.OnServerInvoke = function(player)
	local c = fetch(player)
	return { slots = c.data.slots, tutorialSeen = c.data.tutorialSeen == true, persistent = c.persistent }
end

saveEv.OnServerEvent:Connect(function(player, slot, data)
	if type(slot) ~= "number" or slot ~= math.floor(slot) or slot < 1 or slot > 3 or type(data) ~= "table" then return end
	local ok, json = pcall(function() return HttpService:JSONEncode(data) end)
	if not ok or #json > MAX_BYTES then return end
	local c = fetch(player)
	c.data.slots[tostring(slot)] = data
	if data.tutorialSeen then c.data.tutorialSeen = true end
	c.dirty = true
end)

task.spawn(function() -- written at most every few seconds each: the game saves often
	while true do
		task.wait(2)
		for player, c in cache do
			if c.dirty and os.clock() - c.lastWrite >= WRITE_GAP then task.spawn(flush, player) end
		end
	end
end)
Players.PlayerRemoving:Connect(function(player) flush(player); cache[player] = nil end)
game:BindToClose(function() for player in cache do flush(player) end end)
