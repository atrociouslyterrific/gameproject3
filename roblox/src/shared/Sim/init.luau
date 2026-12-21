--!nolint
-- The simulation of TSUBAKI 椿 — Kagerō City, ported from the web game's js/ folder. Nothing in these modules touches the
-- Roblox engine: each is a function that adds to one shared table G, in this order. (tests/sim.luau runs them on their own.)
local ORDER = { "World", "City", "Sites", "Heights", "Npc", "Civ", "Vehicles", "Army", "Street", "Player", "Quests", "Magic", "Tutorial", "Saves" }
return function(G)
	for _, name in ORDER do
		(require(script:FindFirstChild(name)) :: any)(G)
	end
	return G
end
