# TSUBAKI 椿 — Kagerō City, for Roblox

A port of the web game in this repository (`../index.html`, `../js/`) to Roblox, as a [Rojo](https://rojo.space) project.

## Status

- **The simulation is ported in full and tested.** `src/shared/Sim/` is the web game's logic in Luau: the city generator,
  stealth, guards, witnesses and police, weapons, cars and traffic, the five contracts and the story, the side jobs,
  tattoos, the tutorial and saves. `luau tests/sim.luau` plays through it headlessly, and checks that the city it builds
  is the web game's city tile for tile.
- **The Roblox client is written but has not been run in Roblox Studio.** It was developed on a machine without Studio.
  `sh tests/client.sh` runs all of it against a mock of the engine through a whole session (title, walking, shooting,
  spells, driving, dying, saving, loading) without an error, but that cannot show what it looks like, how it performs,
  or catch a misuse of the real engine. Expect to fix things on first run.
- **Sounds are placeholders** — a few sounds built into the Roblox client, pitched about (`src/client/Audio.luau`). The web
  game synthesised its audio; replace the table in that file with your own asset ids. There is no music.

## Running it

1. Open `Tsubaki.rbxlx` in Roblox Studio (or rebuild it first: `rojo build -o Tsubaki.rbxlx`). To work on the code live,
   run `rojo serve` and connect with the Rojo plugin instead.
2. Press Play.
3. For saves to persist, publish the place and turn on *Game Settings → Security → Enable Studio Access to API
   Services*. Without it the game still runs; saves last for the session.
4. Set the experience's maximum players to 1 if you publish it. Each player gets a private city simulated on their own
   client, so several players in a server would not see each other.

## Controls

Keyboard and mouse only. As the web game, except that pause is **P** (Esc belongs to Roblox).

| | |
|---|---|
| Mouse / arrow keys | look |
| W A S D, Shift, C | move, run, crouch |
| Space | jump · climb the wall in front of you · handbrake |
| Left / right mouse, R | draw then attack / aim / reload |
| 1–5, wheel, H | weapons, put the weapon away |
| V, F | silent kill · choke out, drag a body |
| Q | hold to aim a coin, release to throw |
| E | interact: drive, buy, rest, take a job |
| X | focus |
| Z T G B Y or 6–0 | tattoo spells |
| U | first person |
| M, J, Tab, Backspace | map, journal, next contract, give up a job |
| K, O, I, P | save, tutorial on/off, skip a lesson, pause |

## How it is put together

- `src/shared/Sim/` — the game. No Roblox API is used here; every module adds to one table `G`. It keeps the web game's
  units (a tile is 32, x east, y south, height up).
- `src/client/` — draws `G` and feeds it input. Four units to the stud. Nothing in the world collides: parts are anchored
  scenery and the simulation does all the physics. There is no Roblox character (`CharacterAutoLoads` is off); people are
  block figures posed in code, and the camera is scripted.
  - `CityView` builds the 2,555 building shells once and streams street-level detail in 16-tile chunks around the player;
    `Buildings` says what each building looks like.
  - `Figures`, `CarView`, `Fx` — people, cars, effects. `Camera`, `Hud`, `Menus`, `Audio`.
- `src/server/` — stores three save slots per player in a DataStore. Nothing else.

## What is simpler than the web game

- Buildings follow the web game's massing — the same stacked tiers with cut corners and plant floors, crowns, corner
  fins, parapets, rooftop plant, shopfronts, canopies and neon signs — but as plain coloured parts: windows are bands of
  glass between piers rather than drawn panes, there are no wall textures, balconies and fire escapes are much reduced,
  and the megabuildings beyond the edge of the map are not there. Tiled roofs are simple gables. About 19,000 parts
  stand for the skyline and some 15,000 more for the streets near you; if that is too heavy, lower `RADIUS` in
  `src/client/CityView.luau`.
- People are block figures without the modelled weapons or animation of the original; first person has no viewmodel.
- No gun recoil spring, spent casings or decals facing the wall they hit.
- The full-screen map shows districts, roads and markers, not individual buildings.
- No touch or gamepad controls.
