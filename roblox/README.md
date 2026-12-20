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
- **Sounds are shaped placeholders.** `src/client/Audio.luau` rebuilds every effect and loop of the web game from sounds
  built into the Roblox client, layered and pitched as the original's synthesis was. Some of those built-in sound names
  were written from memory and may be silent. Put your own asset ids in the `SAMPLES` table there. There is no music.
- **The last pass on people, weapons and cars was stopped part-way.** The new figure rig, modelled weapons and
  first-person view (`Rig`, `Weapons`, `Viewmodel`, `Figures`, `CarView`) compile and run through the mock session, but
  that work was cut short and has had less checking than the rest.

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
| N, L | sound on/off · save and quit (while paused) |

## How it is put together

- `src/shared/Sim/` — the game. No Roblox API is used here; every module adds to one table `G`. It keeps the web game's
  units (a tile is 32, x east, y south, height up).
- `src/client/` — draws `G` and feeds it input. Four units to the stud. Nothing in the world collides: parts are anchored
  scenery and the simulation does all the physics. Tsubaki is the player's own Roblox avatar, anchored and stood where the simulation has
  her (`Avatar`), with her hands drawn in code in first person; everyone else is a block figure posed in code. The
  camera is scripted.
  - `CityView` builds the 2,555 building shells, the megabuildings out in the bay and the bridges between towers once,
    streams street-level detail in 16-tile chunks around the player, and builds the fine work (balconies, rails, litter)
    only in the chunks right round them. `Buildings` says how each building is stacked and roofed, `Relief` what stands
    out of its walls and round its foot, `Furniture` what stands on the tiles and along the streets, `Skyline` the far
    towers. `Sim/Street.luau` lists the poles, signals and kerb furniture, with the web game's own hash, so they stand
    where they do there.
  - `Figures` (with `Rig`, `Weapons`, `Viewmodel`), `CarView` — people and cars. `Fx`, `Sky`, `Holograms`, `Traffic` —
    effects, weather and lighting, hologram adverts, air traffic. `Camera`, `Hud` (with `Ui`, `MapView`), `Menus`, `Audio`.
- `src/server/` — stores three save slots per player in a DataStore. Nothing else.

## What still differs from the web game

- **No textures or scanned models.** The original's walls, roofs, props, people and weapons use textures and models in
  `../assets/`, which Roblox can only use once uploaded as assets. Everything here is coloured parts: windows are bands
  of glass between piers, hologram pictures are rebuilt from GUI shapes, far towers are dark hulls with lit bands.
- **Menus are from the first pass.** The title screen, slots, pause, shop, parlour, journal and the full-screen map keep
  their earlier, simpler layout; the map shows districts, roads and markers rather than buildings. The in-play HUD and
  radar follow the original.
- **Some screen effects are missing:** searchlight shafts, chromatic aberration, film grain, the focus hex mask, the
  glow that neon throws on walls, and cut-corner panels in the HUD.
- **Hip roofs assume a corner-wedge orientation that could not be checked.** If the ends of tiled roofs look turned in
  Studio, change `CORNER_TURN` in `src/client/Draw.luau`.
- **Part count.** About 32,000 parts stand for the skyline and some 31,000 to 34,000 for the streets near you. If that
  is too heavy, lower `RADIUS` or `FINE` in `src/client/CityView.luau`.
- No touch or gamepad controls.

## Gun models

The four guns in Tsubaki's hands are the original game's own models. `tools/pack_weapons.py` packs their meshes and
colour maps out of `js/weapons_data.js` into `src/client/GunData`, and `src/client/GunMesh.luau` builds them at runtime
with `EditableMesh` and `EditableImage`, so no asset has to be uploaded. If the engine refuses, or until a gun has been
built, `Weapons` draws the block version. This has not been seen running in Studio. `tools/export_weapons.py` writes
the same guns as `.glb` files into `models/`, for importing as assets instead.
