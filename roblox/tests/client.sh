#!/bin/sh
# Runs the Roblox client's code against a mock of the engine (tests/mock.luau) under the plain `luau` program:
#   sh tests/client.sh        (from the roblox/ folder)
# It cannot show what the game looks like — only that the code runs through a session without an error.
set -e
cd "$(dirname "$0")/.."
out=tests/client_bundle.$$.gen.luau   # (one per run, so two runs at once do not collide)
{
	echo '--!nolint'
	echo 'local Mock = require("./mock")'
	echo 'local env = Mock.env'
	echo 'local game, workspace, Instance, Vector3, Vector2, CFrame, Color3, UDim2, UDim, Enum, task = env.game, env.workspace, env.Instance, env.Vector3, env.Vector2, env.CFrame, env.Color3, env.UDim2, env.UDim, env.Enum, env.task'
	echo 'local NumberSequence, NumberSequenceKeypoint, NumberRange, ColorSequence, ColorSequenceKeypoint = env.NumberSequence, env.NumberSequenceKeypoint, env.NumberRange, env.ColorSequence, env.ColorSequenceKeypoint'
	echo 'local MODS = {}'
	for f in src/client/*.luau; do
		name=$(basename "$f" .luau); name=${name%.client}
		echo "MODS[\"$name\"] = function(script, require)"
		cat "$f"
		echo 'end'
	done
	cat tests/client_driver.luau
} > "$out"
luau "$out"
rm -f "$out"
