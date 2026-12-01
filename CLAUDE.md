# Gridline GP: project context

A browser F1-style racing game: 1–10 cars, five-light start, lap / timed / unlimited races on nine invented circuits
(flat: Elkmoor Park 2.47 km, the original; Harrow Downs 3.89 fast; Cobalt Bay 3.01 street; Marrow Hill 2.60 twisty;
Northfold 4.91 long; with hills and banking since 2026-10-22, inspired by real ones: Hautvale 4.40 forest valley with
a dip and steep esses (Spa-like), Saltcross 5.11 figure of eight with a bridge (Suzuka-like), Cantera Hills 3.01 with a
corkscrew (Laguna-Seca-like); flat again since 2026-10-23: Ironvale Park 3.07 (`ironpark`), a road course where an oval stood: the old
Ironvale Speedway's 20° banked turns were replaced by a hairpin + right-left + fast left, user: "no more bending like that, at least not
for F1"; the new id keeps old Ironvale ghosts / records off the new layout), picked on the start menu. Built to be driven with the user's phone tilt wheel (github.com/EmmanuelAbebe/Phone-wheel),
which shows up in the browser as a virtual Xbox 360 controller.

## Goal and roadmap (Oct 2026)
Turning the prototype into a production-grade game. Agreed order: (1) foundation [done: modules, Vite, tests],
(2) sim-cade physics in 4 parts: [done] engine/gearbox/downforce/slipstream; [done] tyre + chassis model;
[done] AI on the same chassis (racing line, racecraft, mistakes, difficulty); [done 2026-10-19] tuning screen = the garage (setup + open mods + livery), (3) merge the Phone-wheel project into this one ([done 2026-10-19] server inside Electron,
pairing from the settings menu; [done 2026-10-19] force feedback = phone vibration; still to do: rev lights on the phone, BOX button on the phone, wheels' pedal axes per device; [done 2026-10-28] button mapping per device, Settings → Buttons; [done 2026-11-17, branch phone-wheel-app, waiting for the user's review before any release] the phone-wheel Android app), (4) car/world visuals: [done 2026-10-14] brake lights, cockpit view (user's seat: eye 0.33 m back / 0.77 m high, wheel 0.675 m high; wheel at x 0.18 so the arms reach it, halo visible, driver's arms/legs),
F1-style curved car with textures; halo = one swept `tube` hoop (oval fairing section, teardrop from above, legs behind the shoulders) + a curved centre pillar (design v8, 2026-10-19); still to do: crash physics, scenery, (5) HUD, menus, presentation.

## Files
- `index.html`: markup only; loads `src/game/main.js` as a module.
- `src/sim/`: pure simulation (no DOM, no Three.js; runs in Node). `src/game/`: rendering, input, HUD, tools,
  `main.js` = state machine + boot. `src/styles/`: base, hud, menus, tools, fonts (bundled @fontsource woff2).
- Build: Vite 8 + vite-plugin-singlefile → **one self-contained `dist/index.html`** (code, Three.js r128 from npm,
  CSS, fonts as data URLs; ~720 KB). Opens via file://, in Electron, or served over http. `dist/` is not in git.
  `public/` (manifest, icons, sw.js) is copied into dist as is.
- Blender models (2026-10-23; user: "for the car, trees, building and other parts why not build it via blender?", chose
  "start with the trees, you script it"): `tools/blender/<name>.py` = headless bpy scripts (`tools/blender/run.sh <name>
  [preview=dir]`: $BLENDER, `blender` or the Flathub app; the Flatpak has a private /tmp and its own cwd, so paths are made
  absolute and previews go to the git-excluded `tools/blender/out/`) → `src/game/models/<name>.glb`, committed (players and
  CI don't need Blender); Vite `assetsInclude` glb, imported `?url` (inlined into dist: ~+1.7 MB). `npm run models` =
  trees + pits + stands. `trees.py`: spruce_a/b (19 / 15 m, the themes' 'cone') and broad_a/b (13 / 15 m, 'ball'), each `<name>-bark` +
  `<name>-leaves` objects (three's loader drops '.' from names); everything generated with seeds, textures painted with
  numpy (foliage atlas 1024×512: broadleaf cluster | spruce spray; tileable bark), leaf cards with normals out of the crown
  and vertex-colour AO; Cycles preview (its back faces flip the cards' normals: crowns look darker there than in the game).
  Game: `models.js` `loadModels()` (main.js awaits it before the first world) → `Models.trees` {cone, ball: [{name, bark,
  leaves}]}, `Models.treeMaps`; own Lambert materials (map encoding Linear: the renderer has no colour management);
  leaves: alphaTest `LEAF_CUT` 0.4, DoubleSide with both faces lit by the model's normals (onBeforeCompile drops the
  back-face light), coverage-keeping mipmaps (`coverageMips`: plain ones made distant spruces bare sticks), a
  MeshDepthMaterial with the map for cut-out shadows. scenery.js `TREES` (scale per kind, lean, sink, leaf tint); one
  InstancedMesh pair per variant, random yaw. Cost on the RX 9060 XT: +1–1.5 ms per frame on Marrow (760 trees).
  tests/models.test.js checks the .glb (names, heights, attributes, < 12k triangles in all). Debug:
  `gridlineDebug.renderMs(n)` (Display.timeRender), `GRIDLINE_SHOT_TIMING=1|n` prints each --track-shots view's ms.
  `kit.py` (2026-10-23) = the shared code (Canvas, Part, tube/card, `G()` game frame → Blender, panel/box/cylinder,
  `bake_ao` = Cycles AO baked into the vertex colours with occluder copies + a ground plane, `export`).
  Pit building (`pits.py` → pits.glb, user chose "modern European"): modules in the game frame (x along, y up, z away from
  the track): `bay` (15 m = PIT.garages step, door 11 m: open garage + interior, hospitality glass floor, roof 4 m over the
  lane), `end_a` / `end_b` (stair towers with fins, the outer wall's sign), `stand` (a team's pit-wall stand on the lane
  side of the fence); objects `<module>-<role>`, roles solid / inside (garage interior, game emissive = its strip lights) /
  team (× team colour) / glass (Phong) / clear / light (unlit) / panel (game canvas sign, `flipY` false: glTF v runs
  down). world.js: one group at `landmarks.pits` (bays at G.first + k·step like the doors, stands at the pit wall,
  ends at ±building/2); `Models.pits`. tests/models.test.js ties the bay to PIT.garages.
  Grandstands (`stands.py` → stands.glb, 2026-10-23): `main` (8 m bay: 14 rows × 13 seats, half aisles with steps + rail,
  advert parapet, rear wall, roof cantilevered on a steel truss from a column behind) and `small` (7 rows, a canopy),
  `<kind>_end_a / _end_b` (stepped side walls), `fan_sit` / `fan_cheer` (seated fans: shirt / skin / legs). The bays' glTF
  extras = the seat layout (`export_extras`; models.js keeps it in geometry.userData). Game `stands.js` `buildStand(track,
  { kind, at, side, front, n, hy, brand })`: bays walked along the offset curve (corners follow the bend, slopes step),
  left-side stands turned round, InstancedMesh per role, advert panels from BRANDS, a fan on every seat in a random order
  (`STANDS`: 15% cheering, skin / trousers palettes, seat colour per kind); GFX `crowd` is now the share of seats filled
  (Quality 1, Performance 0.3). Main stand: 20 bays, 4 m behind the barrier; corner stands (scenery.js): 7 bays at the two
  biggest stops. Full crowds: ~+1 ms per frame on the RX 9060 XT.
  Trackside (`trackside.py` → trackside.glb, 2026-10-23): `post` (lattice tower leg, 10 m, scaled to the span) + `truss`
  (2 m box-truss section along z, stretched to fill) = scenery.js `spanTruss` for the start gantry and the sponsor bridge;
  `lights` = the start lights' pod (housing + `lamp0..4`, two lenses per column, lamp k = k-th from the grid's left: world.js
  gantryLights, setStartLights unchanged); `marshal` (hut on a plinth, window, steps, green flag), `tvtower` (scaffold,
  camera + operator), `brakeboard` / `advert` frames with `panel`s painted by the game (flipY false). scenery.js `where()` /
  `instances()`: every copy of a model is one InstancedMesh per role (adverts one per brand). The sponsor banner faced away
  from the oncoming cars (read backwards) until then. `world.spots` / `gridlineDebug.spots()` = where the TV towers and the
  sponsor bridge went; --track-shots adds `tv0`, `tv1`, `sponsor` views.
  Plan agreed 2026-10-23: (1) pit building [done], (2) grandstands [done], (3) trackside [done], (3) trackside (gantry with working lights, sponsor bridge, marshal posts, TV towers, board frames); (4) Cobalt
  Bay's city as a facade kit: ON HOLD for the game, built only as a performance benchmark (big textures / meshes).
  City benchmark (2026-10-23): `npm run bench:city` = `city.py` (dir=…; six towers × tex 512–4096 × detail low / mid /
  high, JPEG facades, not committed: tools/blender/out/city) + main.cjs `--track-shots=dir --bench-city=glbdir` (glbs sent
  in base64 pieces: gridlineDebug.benchPart / benchCity / clearCity, src/game/bench.js, debug builds only) → report.md /
  .json + screenshots; results and conclusions in docs/city-benchmark.md (textures cost load time and memory, not frame
  time; triangles ~0.2–0.25 ms per million on the RX 9060 XT). `Display.info()` / `gridlineDebug.info()` = renderer.info.
  Then the car: plan + spec in docs/car-plan.md (2026-10-26; user chose realistic 2026, the old part-built car kept as an
  option with its editor, livery pattern templates, one shape for every team; phase 0 spec, phase 1 blockout done: tools/blender/car.py → car.glb,
  car-glb.js, garage Look → Car CLASSIC / 2026 (`livery.model`, CarModels.setKind swaps every car), GRIDLINE_SMOKE_CAR=2026).
  Since 2026-10-27 car.glb is the user's pick of a CC-BY model, "F1 2026 concept" by Qvist_designs (CREDITS.md), adapted by
  tools/blender/qvist.py (src = the download, ~/Downloads/f1-2026-concept); our own procedural car = car_own.py (fallback).
  Cockpit (2026-10-28, docs/car-plan.md): `cockpit.py stage=export` → driver.glb (driver from "race driver" by BELAZ, a Ready
  Player Me avatar under CC BY-NC-SA; helmet MizuCorp; wheel OscarContrerasLithgow; CREDITS.md): skinned driver + clip
  `steer` (wheel −90° … +90°), `helmet`, `wheel` + `wheel_screen`; car-glb.js `seatDriver` (clip time = wheel angle, head
  leans with lateral g). Eye 0.70 m with the user's camera (qvist EYE y 0.72), wheel (0.66, 0.58), cowl dipped over it
  (qvist `cockpit_dip`). Test runs (--smoke-test, --track-shots) are muted (`GRIDLINE_TEST_SOUND=1` to hear them).
- npm scripts: `dev` (Vite dev server, browser), `dev:app` (dev server inside Electron, `tools/dev-app.mjs`),
  `build`, `start` (build + Electron), `test` (node:test, `tests/*.test.js`), `lint` (ESLint 10, `eslint.config.js`:
  undefined/unused names; `src/sim` gets no browser globals), `typecheck` (`tsc -p .`, TypeScript 6 on plain JS + JSDoc,
  `src/sim` only, see Car state below), `check` (lint + typecheck + test + build), `sim-test`, `sim-trace`.
- Desktop app (Electron, `desktop/main.cjs` + `desktop/preload.cjs`; package is `"type": "module"`, hence .cjs):
  loads `dist/index.html` (or `GRIDLINE_DEV_URL`) in a frameless full-screen window, single instance,
  F5/Ctrl+R reload, Ctrl+Shift+I devtools. GPU: Chromium default; `GRIDLINE_GPU=vulkan` adds the old laptop's
  ANGLE-on-Vulkan switches (they corrupt rendering on the RX 9060 XT). Preload exposes `window.gridlineApp`
  {quit, toggleFullscreen, isFullscreen, onFullscreen}; the page's `AppShell` uses it (quit buttons `[data-quit]`
  only appear in the app). `--smoke-test=out.png` renders offscreen in a throwaway profile (default setup, 10 cars;
  never touches the player's saved settings), screenshots the menu, a running race
  (`out-race.png`), the cockpit view steering right (`out-cockpit.png`) and Settings → Controller from the pause menu (`out-settings.png`), checks the race clock, clicks full screen + quit, prints JSON. Window class `gridline-gp`.
  Electron's localStorage is separate from Chrome's (export/import designs to move them).
- Installers (2026-10-21): electron-builder 26.17.0, config in package.json `build` (files: desktop, dist, public/icons,
  phone-wheel/web/dist; asar): `npm run dist` → `release/` (Linux AppImage + .deb here; Windows NSIS .exe, macOS .dmg
  arm64 + x64 on their own OS; no code signing yet, so Windows SmartScreen / macOS Gatekeeper warn). `.github/workflows/
  installers.yml` builds all three on GitHub's runners, installs each like a player (silent NSIS, dmg → /Applications,
  apt-installed .deb, the AppImage) and plays `--smoke-test` from the installed copy (SwiftShader: no GPU there),
  checked by `tools/check-smoke.mjs`; installers + screenshots as artifacts. First green run 2026-10-21 (run 39580702811):
  Windows (NSIS silent install → AppData\Local\Programs\Gridline GP), macOS arm64 (.dmg → /Applications; virtual
  Metal GPU, no SwiftShader flags: they need Vulkan, which hung the first try), Linux (.deb in /opt/Gridline GP, the
  AppImage with and without --no-sandbox) all pass the full run; ~25–46 fps in software rendering. The AI ghost lap
  times came out identical to the last millisecond on all three (same V8): good news for leaderboard replays. `release/` is excluded via
  .git/info/exclude (the user's .gitignore has uncommitted edits of their own).
  Releases (2026-10-21): a `v*` tag runs the same jobs, then a `release` job publishes a GitHub Release with every
  installer (`gh release create`, notes from `.github/release-notes.md`); a manual run with `draft` ticked makes a draft
  release (`v<version>-draft-<run>`) to check first. README.md = the player-facing page (about, install per OS, controls,
  phone wheel, bug reports, building, releasing). Bug reports: `.github/ISSUE_TEMPLATE/bug_report.yml` asks for the logs.
- Profiles: the installed app uses userData `Gridline GP`; a copy run from the source (npm start, gridline.sh,
  dev:app: `!app.isPackaged`) uses `Gridline GP Dev` (2026-10-21: the release showed the user's records, ghosts and
  car; their data was moved to the Dev profile). Smoke / track-shot runs: a throwaway temp profile.
- HUD default layout = the user's own (2026-10-21, design-defaults.js `hud.layouts`): map + tower top left, position
  panel under the map, ghost inputs bottom left, buttons at 75%, no speedo in the cockpit view. Theme stays yellow.
  Chase camera default = the user's too (2026-10-21): back 5.75, height 2, lookY 1.1, follow k 60 (was 9.5 / 3.3 / k 7).
- Alpha (2026-10-21): version `0.1.0-alpha.1` (alpha.4 tagged 2026-11-15) (package.json; `src/game/version.js` → start-menu tag "ALPHA 0.1.0").
  A tag with a dash = a GitHub pre-release. LICENSE = PolyForm Noncommercial 1.0.0 (2026-10-21, user: anyone may change
  the code, no selling without permission) + a plain-words summary, the Required Notice line and an extra permission
  for streams / videos; package.json `license` PolyForm-Noncommercial-1.0.0. macOS builds are ad-hoc signed (`mac.identity "-"`, `hardenedRuntime false`):
  unsigned arm64 apps from a download show "damaged"; CI quarantines the installed app and runs codesign --verify.
  Release notes (.github/release-notes.md) carry the known issues: update them per release.
- Update check (`desktop/update-check.cjs`, tests/update-check.test.js): installed app only, once per start if pref
  `updateCheck` (Settings → Tools, default ON): GET the public GitHub releases list; alpha/beta builds see pre-releases,
  drafts never; start-menu `#updateBar` with DOWNLOAD (opens only this repo's releases pages). From the source:
  `GRIDLINE_UPDATE_TEST=1` or `=<version>` to pretend to be that version.
- Log file (`desktop/log.cjs`, 2026-10-21): `gridline.log` in app.getPath('logs') (Linux ~/.config/Gridline GP/logs,
  Windows %APPDATA%\Gridline GP\logs, macOS ~/Library/Logs/Gridline GP); each start renames the last one to
  gridline-previous.log; versions / OS / CPU / GPU feature status, page warnings + errors, page / GPU process crashes,
  hangs; capped 2 MB. Settings → Tools → Open log folder (preload `openLogs` → `app:open-logs`). Smoke runs log into
  their throwaway profile; check-smoke.mjs checks the log was written.
- Keep awake (2026-11-18; user: the monitor went to its screensaver while driving with the phone wheel: its input
  comes over the network, so the system never sees activity): main.js `keepAwake` asks AppShell.keepAwake while a race
  runs and for CONFIG.keepAwake 120 s after the last steering / pedal change; the app → preload `keepAwake` →
  main.cjs `app:keep-awake` → powerSaveBlocker 'prevent-display-sleep' (Cinnamon shows it as an Electron idle
  inhibitor, gone on quit); a browser takes a screen wake lock (secure pages only, again on return to the tab).
- `gridline.sh`: launches the app, rebuilding first when src/index.html/public is newer than dist
  (`--windowed`, `--vulkan`); `--install`/`--uninstall` manage ~/.local/share/applications/gridline-gp.desktop.
- `public/sw.js`: network-first offline cache of index.html + icons (only over http(s)). Bump `CACHE` if rules change.
- Tests and tools: `tests/sim.test.js` (track geometry, AI race, scripted player lap, formats, contact; seeded
  Math.random via `tests/helpers.js`). `tools/sim-test.mjs` prints a race report. `tools/sim-trace.mjs` prints
  seeded hashes of every car's state per step: identical hashes = identical physics (use it to prove a refactor
  changed nothing). Since 2026-10-19 it also traces every other circuit and a 6-lap Marrow race with fuel/tyres/damage on
  (pit stops), so run-off and pit code are covered. Note: reordering a float expression (e.g. replacing
  `(1 − f)·s·s·(3 − 2s)` with `(1 − f)·smoothstep(s)`) changes the last bit and the hashes. Both take an optional other copy of `src/sim/index.js` (e.g. a worktree of an older commit) via
  `tools/load-sim.mjs` (the old single-file `.html` loader was removed 2026-10-21).

## Real F1 physics (2026-10-24; user: "the car to behave like a real f1 car … its physics as close to reality as possible")
Physics version 2 (`TUNING.PHYSICS`; records / ghosts kept per version: storageKeys `gridline.records.2`, `gridline.ghosts.2`,
ghosts carry `physics`, validGhost refuses other versions; version 1's data is left in the old keys). `npm run car-bench`
(tools/car-bench.mjs, tests/realism.test.js) measures the car against real ranges (`REAL`): top speed 328 / 346 km/h
(cornering / straight mode, a real 1.2 km straight entered at 200 km/h with a charged battery), 0–100 2.68 s, 0–200 4.88 s,
braking 4.9 g at 300 km/h and 300 → 80 km/h in 100 m, cornering 2.0 / 2.7 / 4.0 / 4.7–4.9 g at 80 / 150 / 250 / 300 km/h,
downforce = weight at ~185 km/h, 0 of 64 turn-in combinations spin (the old car: 8). Sources: Brembo Monza data (5–5.8 g,
349 → 87 km/h in ~137 m), 2026 rules (Honda, The Race, GPFans: 400 kW ICE + 350 kW MGU-K tapering from 290 km/h, Overtake
mode to 337 km/h, −30 % downforce, 3.4 m wheelbase, ~770 kg), Mercedes (downforce = weight ~150 km/h pre-2026), slick μ ~1.8.
- Car (tuning.js): mass 770, grip 1.8 (was 3.0) with load sensitivity `loadSens` 0.08 per g (vehicle.js `tyreGrip(n, s, ns)`;
  `muMin` 0.6), liftArea 4.8 m², dragArea 1.1 (Z-mode), X-mode drag cut 0.35 (was 0.24), wheelbase 3.4, track 1.6,
  `rollFront` 0.5 = the anti-roll bars (SETUP mech now shifts it: `rollPerStep`; frontGrip / rearGrip no longer).
- One tyre formula everywhere: `tyreGrip`; `lateralGrip` = tyreGrip(weight + downforce) less the sideways transfer's cost
  (k·a², `latLoss`, solved); `cornerU` = the corner-speed quadratic with both (flat cornerSpeed, elevation cornerSpeedAt,
  the planner, active-aero zones, lap-optimum). chassis.js: per-wheel loads from the last step's `c.ay` (car field) →
  `axleGrip`. Steering assist cap recalibrated on a skidpad: `limitTurn` 1.0 + `steerMargin` 0.065 rad (the real-grip tyres
  need 0.035–0.06 rad past the geometric angle at their limit).
- Power unit (vehicle.js `ers`, `ERS`): ICE curve 400 kW peak; MGU-K up to 350 kW on the throttle, full from `fullRpm`
  10000 down (torque-limited, through the gearbox), tapering 290 → 355 km/h (Overtake: from 337), fading 300–50 rpm before
  the limiter; battery `store` 4 MJ (starts 0.9), harvest under braking ≤ 350 kW (brake-by-wire: no extra decel), lifting
  `coastKw` 120 (≤ coastMax 2.0 m/s²), part throttle `partKw` 200 from the engine's spare power, ≤ `perLap` 8.5 MJ; deployment fades below `low` 25 %; super clipping (clipKw 200)
  above 290 km/h with the battery < 30 %. On an endless straight the car clips to ~293 km/h (VMAX 82 m/s). Car fields soc,
  harvested, ersLap, ersKw. OVERTAKE: power +14 % → taper from 337 km/h + `energy` 0.5 MJ. HUD `#ers` gauge (yellow deploying,
  blue harvesting).
- Brakes: the pedal sets the pressure, the same at any speed (`brakeFull` 46 m/s² at full pedal; brakeSystem 70 = the
  hardware cap for the plans): without ABS the fronts lock from ~79 % pedal at 330 km/h to ~32 % at 80 km/h. Brake balance
  fixed = SETUP brakes / 100 (57 % front: the fronts lock first at every speed). Brake force pref text follows.
- AI on it: AI.grip 0.98 (planning margin), `cleanFollow` 3 (in clean air it follows its line 3× as tightly: off the apex
  by 2–3 m it ran wide on the exits), `craft.squeeze` 0.96 (side by side or passing: off its line, a fast corner is only flat
  on the line), `AI.edge` (lifts when it will be past the kerb's end in 0.8 s and is already wider than its own line: 2026-10-25, without that it lifted out of every chicane, 0.2 throttle out of both of Hautvale's last corners), mistakes 3–7 % (were 6–14 %: a sure run-wide
  on real grip), feelBrake = share of the tyres' limit (pedal = share × brakeLimit / brakeMax). ALIEN paces rescanned (clean
  aero on / off): pace default 1.13, harrow / hautvale / northfold / saltcross 1.07, cantera 1.10, marrow 1.16; paceOff default
  1.10, hautvale / cantera / saltcross 1.04, marrow 1.16, northfold 1.07. Racing lines regenerated (lap-optimum includes the
  MGU-K). Gravel: rolling 0.4, bite 6.5 from 20 m/s (a car could never drive out on real grip).
- Lap times (best, aero on, medium assists): LEGEND Elkmoor 40.1, Harrow 65.4, Cobalt 72.4, Marrow 54.2, Northfold 80.2,
  Hautvale 76.2, Saltcross 82.4, Cantera 60.8, Ironvale Park 61.2; ALIEN 36.8 / 60.9 / 62.4 / 46.8 / 73.4 / 69.6 / 76.8 / 54.1 /
  53.1 (no assists: LEGEND +1–6 %, ALIEN Elkmoor 39.3, Harrow 62.0, Northfold 75.6 …). sim-trace baseline changed.
  Tyre temperature: done 2026-10-27 (see below).
- Behaviour audit (2026-10-25; user: "reevaluate the car behaviour in different conditions"; launches, straight / trail
  braking, skidpad, lift-off, power-on, phone full tilt, off track, low speed, full-field AI races; no NaNs, soc in range,
  steady grip within 5 % of the plan). Fixed, the user's choice: (1) trail-braking locked the rears first at a light pedal
  (28° spins at 200 km/h, 35 % pedal; 50 % only understeered) → `CHASSIS.brakeMigration` 0.05 (balance + 5 % × (1 − pedal),
  as the real setting): no trail spins at 57 %. (2) a linear pedal left 15 % stable and 30 % a spin at the limit in 3rd
  without TC → torque map `engine.pedalMap` 1.6 (drive and ERS ∝ pedal^1.6; stable to ~45 %); the AI presses
  torque^(1/1.6) (driveAI end: its controllers ask for torque; without it the faster car got stuck behind in
  racecraft tests). (3) `slideLong` 0.9 → 0.75: a locked stop from 300 is now 123 m vs 106 m with ABS (was 107).
  ALIEN paceOff hautvale 1.02, saltcross 1.02 (clean). Known, left: holding the brake at rest reverses to 32 km/h (stop /
  reverse on hold); lift-off at the limit in 3rd gives 15–17° (catchable); a sudden 2× lock at 200 km/h with no assists
  snaps (the speed-sensitive phone steering never asks for it). Scratch tools only (scratchpad audit/*.mjs).
  Counter-steering (2026-10-26, measured): it works (steering into the slide + lifting catches it; ARCADE catches every
  power slide even at 0.4 s), but in REAL F1 a power-on slide goes 4° → 20° in ~0.17 s at any gear / speed (no wheel
  speed state: past the drive limit the rear is fully spinning in one step), so only a 0.15 s reaction saves it. Offered,
  not done: progressive wheelspin (rear wheel speed), the automatic box kicking down two gears on full throttle (3rd → 1st
  at 90 km/h).
  Round 2 (2026-10-26; user: "why i slow down so much off gas", reverse "lags and brakes strangely", "on gravel and grass
  i cant move forwards but i can reverse in full speed"; chose all four fixes): (1) reverse = the stop / reverse plan
  that was on hold: brake alone at rest holds the car (it used to select reverse the moment it stopped), brake + gas held
  `REVERSE_HOLD` 0.4 s at rest selects it (car `movedOff` / `revT`: never before the car first drove off), then gas backs
  up, brake stops it, stopped on the brake alone = forward again; (2) reverse goes through the rear tyres' push on the
  surface and the gravel dig-in (it was a flat 5 m/s²: 32 km/h on grass and in deep gravel, forward 7 / 0 km/h);
  (3) grass rolling 2.2 → 1.0 (a spinning rear only matched 2.2: stuck at 7 km/h; now ~40 km/h after 10 s);
  (4) lifting: `coastMax` 2.0 → 1.0 (100 km/h lift 0.39 → 0.28 g, 320 km/h 1.01 → 0.93 g), torque map 1.6 → 1.5
  (1.4 and engineBrake 1.0 were tried: ALIEN without assists hit walls / spun at Marrow, Hautvale, Saltcross);
  ALIEN paceOff marrow 1.16 → 1.14. tests/offtrack.test.js "stopped: the brake holds …".
  Brakes going backwards (2026-11-15; user: "my brakes … completely ineffective … going backwards or on the grass"): below
  CHASSIS.lowSpeed (2 m/s, the kinematic branch) the brakes only acted on a car going forwards, so a car rolling backwards in
  a forward gear after a spin got none (it coasted on at ~7 km/h); now they act against the motion either way and stop it at 0
  (sim-trace identical: the AI never brakes there). Measured on grass (assists off, 2 s): from 150 km/h coasting → 118, braking
  → 95 (ABS 89); sliding sideways the brakes change nothing (the tyres already slide): the grass is as designed (grip 0.35).
  tests/offtrack.test.js "rolling backwards in a forward gear".

## Wheelspin and the AI's throttle (2026-10-28; user: no AI skid marks or slipping when accelerating, yet it pulls away
## faster "in the exact same situation")
- Measured: from 5 km/h in 1st the AI (assists off) reached 112 km/h in 3 s, the player 89 at any steady throttle (0.4 → 87):
  past the drive limit the rears spun fully in one step (drive × slideLong, the cornering gone), so the fast window was
  ±1 % pedal, and the AI's feelPedals sat in it by reacting within the step (= traction control). From 60 km/h up flooring
  it matched the AI.
- Physics: `CHASSIS.spin` (chassis.js `spinStep`, car `rearSpin` 0..1 = slip ratio `full` 0.3): without traction control the
  rears' spin rises with the drive beyond the grip × the drivetrain's reflected inertia (`mass` 6: car mass / ~100 kg) per
  m/s, falls back under the limit; drive full up to `peak` 0.3 of it, then down to slideLong; cornering down to lockLateral.
  TC on = never past the limit = unchanged (sim-trace identical).
- AI (`AI.feel`): feels the rears starting to spin (`feelAt` 0.7 × peak) `react` 0.12 s late, cuts its learnt cap once per
  spin and eases off `ease` 3/s while it lasts; throttle ≤ cap × √(1 − (|ay| / lateral grip)²) (the friction circle, felt in
  the seat) and rises ≤ `rise` 3/s (its speed control stabbed it 0 → 0.8). Gearbox without full TC: the lower gear only
  below `autoKick` 8500 rpm, braking or on the throttle (it took 1st at 98 km/h out of Harrow's hairpin and spun).
  ALIEN paceOff hautvale 1.02 → 1.01 (ran wide out of turn 1). Now: AI 94 km/h in that test (best steady human 95, flat
  out 89), its rears spin 0.3–1.4 s a lap (marks); assists-off lap times: LEGEND / ALIEN Marrow and Cantera 2–4 s quicker
  (the gradual spin gives everyone more drive), others ±1 s. tests/chassis.test.js "wheelspin builds up", "the AI … pulls
  away no harder than a person can".

## Tyre temperature (2026-10-27; user: "tyre temperature vs grip"; chose temperature, compounds, brake temperature,
## fuel weight, in that order; cold-tyre severity to follow car feel on that branch)
- SIM `tyre-temp.js` + `TYRE_TEMP` (tuning.js). Race option `createRace(…, { tyreTemp })` (off by default: sim-trace
  identical, every path multiplies by nothing); `c.tyreT` = `tyreSet()` {s, k: surface / core °C per tyre FL FR RL RR,
  out (outer wheel's load share per axle, signed), heat, warm, hot} at the blankets' 70 °C (start, every pit stop: pit.js
  service). Grip × `tempGrip(gripTemp)` per tyre (gripTemp = 0.7 surface + 0.3 core; window 90–110 °C; cold −25 % ×
  (1 − e^(−Δ/50)): 70 °C −8 %; hot −12 % × (Δ/40)^1.5, max −20 %), axle factor weighted by the wheels' loads (`axleTempGrip`),
  chassis.js Df / Dr. Heat (chassis.js, per sub-step): friction power = force × slip speed (slip angle × speed; lengthways
  `longSlip` × use, locked = the car's speed, a spinning rear = its wheel speed: `spinSlip`, also at walking pace) × `share`
  0.27, split by wheel load; flexing `roll` 0.0075 W/N per m/s into the core. Cooling: surface ↔ core, air (more with
  speed), road; nonlinear (`grow`: keeps outer / inner within ~10–25 °C); the 275 mm fronts `front` 0.73 of a rear's
  capacity and cooling. Hot tyres wear faster (`hotWear`). Events TYRES_WARM / TYRES_HOT {axle} (`tyreEvents`).
- Measured (AI VOS alone): fast circuits settle ~88–110 °C, slow ones' fronts 79–90 (low-energy circuits, as real ones);
  lap 1 off the blankets +1–2.7 s, lap 6 within 0.4 s of no temperatures; a 15 s donut takes the rears to ~115 °C; a
  slow lap cools them 5–8 °C. AI: corner speeds × √(tyre factor) (`tyreK` in driveAI); ALIEN takes the whole factor as
  margin when properly cold (exponent 0.5 → 1 below 0.97); its brake limit × factor; without TC the learnt throttle cap ×
  rear factor^`AI.feel.coldThr` 4 (it spun out of Cantera's corkscrew on cold rears). tests/tyre-temp.test.js (window,
  warm-up, cooling, wheelspin, pit stop, ALIEN + LEGEND without assists clean from cold on every circuit).
- Game: Settings → Driving Tyre temperature ON (default) / OFF (`setup.tyreTemp`, setup-store loadSetup); the AI ghosts /
  live rival use the race's setting (ai-ghosts.js `tyreTemp`, cache key); HUD position panel "Tyre °C" FL FR / RL RR (blue
  cold / green / red hot); radio at lights out (cold), TYRES_WARM, TYRES_HOT. Physics version not bumped (flying laps
  match within ~0.4 s).

## Tyre compounds and the pit box (2026-10-28; user: "soft, medium and hard tyres in the garage, and pit box options")
- SIM `COMPOUNDS` (tuning.js): soft grip × 1.03, life × 0.6, window 85–105 °C; medium = the old tyre (× 1, 90–110); hard × 0.97,
  life × 1.6, 98–118. Car fields `compound`, `planWear`, `pitPlan` {tyres: compound | 'same' | 'auto', wing, repair} (pit.js
  pitState); `fitTyres(race, c, k)`; grip in carCondition, wear in updateWear, the window per set (`tyreSet(t, k).win`,
  tempGrip(t, win)). createRace `compound` ('medium' default = nothing changes: sim-trace identical; a name = every car;
  'auto' = each team's `bestCompound` (STRATEGY: equal stints, cost = wear grip loss + stopLaps per stop), again at each
  stop; the AI pits at its plan's wear). The AI feels the compound like the temperatures (driving.js tyreK = tempK × compK).
  Measured (VOS solo, LEGEND / ALIEN): soft ≈ −0.2…0.4 s, hard ≈ +0.2…0.4 s a lap at grip 1.02 / 0.98, so widened to
  1.03 / 0.97; on cold blankets the hard needs 2–4 laps to come in on slow circuits. Service: tyres of the plan's compound,
  wing / repairs unless the plan says KEEP / SKIP (`service.keep`). tests/compounds.test.js.
- Game: garage tab Tyres & pit (`garage.tyres` {start, next, wing, repair}, garage-store validStrategy / pitPlanOf): start
  compound, next tyres AUTO/S/M/H, front wing CHANGE IF DAMAGED / KEEP, repairs FIX / SKIP; pause menu `#pitBox` changes
  the plan for the race in progress (Screens.onShow); races: the rivals 'auto', the player fitTyres(start); time trial:
  one compound for all, the AI ghosts / racing line / ALIEN reference on your compound (ai-ghosts cache key). HUD Tyres row
  always shows the compound badge (`.cmp` S red / M yellow / H white) + wear; tyre °C colours by the compound's window;
  radio "Stop: softs, …", the box request names the tyres ready. Smoke test: out-garage-tyres.png, out-pause.png. Not done:
  the compound colour on the tyre model, the two-compound rule, lap records apart per compound.

## Pause, results and the small windows (2026-11-01; user: "redesign the other sub menus … full screen button in the
## settings graphics section … quit game only in the paddock"; built from their edit of the mock-ups on a claude.ai canvas)
- Pause (`#pauseOv`) and results (`#resOv`) are `.mn.sub-panel` panels, 1280 × 800 like the paddock (the same
  --mn-scale, now set on the page root by start-menu.js fit). Pause: RESUME tile (circuit outline, your place and the gaps;
  qualifying / time trial / solo: your best) beside the pit box (main.js drawPause / drawPitBox: + BOX THIS LAP =
  requestBox(true), works while paused), tiles Restart / End race / Lap analysis / Settings, Input monitor + Submit lap
  small, the setup line. Results: the table, "Your race" (hud.js stats: best lap, places, stops, penalties; qualifying:
  best, grid, gap to pole, laps), RACE AGAIN / START THE RACE, CHANGE RACE (`#menuBtn`: the race weekend's steps, a time
  trial its page), Lap analysis / Qualify again / Submit / Paddock. Pad: the D-pad and arrows move the focus there too
  (start-menu.js `moveFocus`), A presses the focused button, B = resume / paddock.
- Full screen only in Settings → Graphics → Display WINDOW / FULL SCREEN (+ V); AppShell.full / onFullscreen. The quit
  button only on the paddock's top bar (amber); Alt+F4 still asks. The HUD's button bar = FPS (green) + PAUSE only (the
  user's edit): box B, camera C, sound M, settings O, design tools T, overtake X stay on keys / controller buttons.
  Smoke checks: quit only on the paddock, HUD bar FPS + PAUSE, full screen from Settings (out-graphics.png).

## Driver buttons and button mapping (2026-10-28; user's phone wheel has DRS, PIT, M and OT buttons: "build both, pit
## limiter and straight mode buttons and a mechanism to configure buttons and their actions from a controller device")
- Settings → Driving `straight` / `limiter` AUTO (default: as before, sim-trace identical) / BUTTON (game.setup; main.js
  `setDriverButtons` → car `aeroAuto`, `limiterAuto`; the AI always automatic). Straight mode on a button (active-aero.js):
  `inp.aero` (the step it was pressed) toggles `c.aeroWant`, only inside a zone; any throttle or steering (the driver's
  call); the brakes, the zone's end or the button close it; EV.AERO {on, zone, press} (toast when pressed outside a zone);
  HUD chip dashed = in a zone, yours to open. Pit limiter on a button (pit.js `pitThrottle`, before the chassis):
  `inp.limiter` toggles `c.limiterOn` (EV.LIMITER), on anywhere (track too); it only holds: no throttle above 80 km/h and
  `pitLimit` trims an overshoot below `PIT.speeding.hold`, it never brakes; faster than 80 + `tol` (1 km/h) from the pit
  wall's start to its end = `PIT.speeding.seconds` 5 s on c.penalty once per visit (EV.PIT_SPEEDING, `c.pit.speeding`).
  Radio at PIT_IN without it: "Limiter! Limiter!". Keys Z (straight mode), N (limiter). tests: pit.test.js "your own pit
  limiter", active-aero.test.js "straight mode on a button".
- Button maps (`button-map.js`, pure, tests/button-map.test.js; localStorage `gridline.buttons`): per device key
  (controllers.js: 'phone', 'pad:<id>') { action: [standard button indices] } (≤ 2 per action, a button on one action),
  `DEFAULT_MAP` = the old fixed layout (A/LB shift down, B/RB up, X box, Y camera, View overtake, Menu pause, LS handbrake,
  RS look back; straight mode / limiter unbound). Input (no more PAD_ACTIONS): bound actions fire on press, held ones
  (lookBack, handbrake) while down; 'menu' confirm / back = A / B always; the D-pad is a backup pedal / steer unless bound;
  the triggers are never bound; `Input.capture(fn)` = the next press goes to fn only. Settings → Buttons
  (`button-panel.js`): the controller in use, SET + press, × to remove, reset, live "what does this button do". The phone
  page's own buttons each send a standard button (phone Settings → Buttons); the game maps those. Smoke test:
  out-buttons.png (the phone's View shows its action, SET + Guide binds straight mode).

## ECU maps (2026-10-31; user: "ECU manual and map control (map similar to aero controls but adaptive to racer style of
## driving) … the ECU display on the phone-wheel as well as the rpm of the engine under the speedometer")
- SIM `ecu.js` + `ECU` (tuning.js): car `ecuMode` '' (none: every AI car, deployment = ERS.map exactly: sim-trace
  identical) / 'auto' / 'manual', `ecuMap` (ECU.maps index: HARVEST, BALANCED = ERS's numbers, ATTACK, QUALI: deploy share,
  near / far / fade cut before the braking point, part-throttle harvest ×, clipBelow, low), `ecuBrk` = metres to the
  driver's next lift per sample (learnt: each lap's lifts off full throttle become the next lap's; the ECU cuts at the
  nearer of those and the track's BRK: learnt-only emptied the battery), `ecuStarts`, `ecuLap`, `ecuBraking`. `updateEcu`
  in chassis.js before the drivetrain (test bots get it too); vehicle.js `ers` takes the map's low / clipBelow / part.
  MANUAL: `inp.map` ±1, round and round (QUALI → HARVEST: one phone button is enough; replay flags 32 / 64; `ecuMode` in replay FLAGS); AUTO: last lap of a race QUALI (> 15 %), HARVEST
  < 30 % until 55 %, ATTACK within 1.0 s of the car ahead / 0.8 s behind (`gapBehind`) with > 40 %, else BALANCED. EV.ECU
  {map, auto, press}. Measured (VOS solo): BALANCED = no ECU to the ms; HARVEST +0.2 s a lap, battery fills; ATTACK
  −0.1…0.4, QUALI −0.4…0.6 s a lap while it lasts. tests/ecu.test.js.
- Game: Settings → Driving ECU maps AUTO (default) / MANUAL (`setup.ecu`, setDriverButtons → ecuMode); keys , / . and
  button actions mapUp / mapDown (Settings → Buttons; unbound by default: bind the phone's M button); toast on your
  presses only (AUTO changes come every lap: HUD only). HUD: `#ecuMap` under the ERS bar ("ATTACK · A", coloured per
  map), rpm under the km/h (`#rpmNum`). Phone dash carries n / e / m / b / k + p / l / t / d (phone-wheel/CLAUDE.md).
- The phone's race wheel (2026-10-31, phone-wheel/CLAUDE.md): its map row sends ECU commands (phone-link.cjs `e` / `eq`
  → PhoneWheel 'ecu' → main.js: a map = MANUAL + `pendingMap` steps the shorter way round, one per sim step; 'auto' /
  'manual' = setDriving('ecu')); `Hud.delta` = the time-trial delta for its screen; button-map.js `PHONE_MAP` (the
  phone's defaults: D-pad up = straight mode, down = pit limiter). Smoke: a fake phone taps ATTACK (check-smoke).
- Designing the phone's layout in the game (2026-10-31, user: "use an interface in the game itself to design the
  phone-wheel (edit mode only)"): Settings → Controller → Design its layout (connected phone) → `phone-designer.js`
  `PhoneDesigner`: PhoneWheel.askLayout() (preload askLayout → phone-link.cjs `askLayout` = {getCfg} to the phones; the
  phone answers {cfg, scr} = its active profile + landscape screen, `parseConfig`, never taken as input; maxPayload 64 KB)
  → `#phoneDesignOv` with the phone page `../phone-wheel/web/dist/index.html?designer` (phone build base './') in an
  iframe at the phone's own size, scaled to fit; postMessage 'gridline-design-ready' → {type 'gridline-design', cfg};
  'gridline-design-done' {free, groups, labels} → PhoneWheel.setLayout → {setLayout} → the phone's App puts it on the
  active profile (sanitized). Escape closes it. Smoke: the fake phone answers, out-phone-design.png, DONE reaches it.

## Your own straight-mode zones (2026-10-28; user: "override and adjust the automatic DRS system on the map")
- SIM active-aero.js: `setAeroZones(track, [{ from, to }] metres | null)` replaces track.aeroZone / aeroZones (merging
  overlaps; null = the automatic ones, kept in `track.aeroAuto`), `track.aeroKey` ('auto' / 'none' / the zones' metres);
  `aeroZonesInMetres(track, auto?)`, `aeroSafe` / `aeroSafeOf` (per sample: the automatic rule before its minimum length),
  `zoneRisk(track, z)` = the share of a zone where that rule says no. buildAeroZones unchanged (sim-trace identical).
  Every car on that track uses them (the AI still opens only flat out and nearly straight). tests: active-aero.test.js.
- Game: `aero-zones.js` (pure, tests/aero-zones.test.js; localStorage `gridline.aeroZones` {circuitId: zones}); main.js
  `trackOf` applies them when a circuit is built, the editor's change re-applies, rebuilds the minimap, re-times the AI
  ghosts (ai-ghosts cache key has track.aeroKey). `zone-editor.js` `#zoneOv` (start menu AERO ZONES, Settings → Driving
  "Edit the zones on the map" from the start menu): the circuit with zones (ring = start, square = end handles, drag along
  the track), amber where unsafe, the automatic ones faint underneath, list with ±10 m nudges / delete, click the track +
  Add zone here (250 m), Back to automatic. Smoke test: out-zones.png (drag zone 1's end +60 m, delete, reset).
- The AI's own call on the wings (2026-10-28, user: "give the AI the same freedom with the wings … let the AI make the
  decision", especially the ALIEN; they open the wings briefly through Hautvale's turns 7–10): active-aero.js
  `aiAeroPlan(track, alien)` = per sample of that line the slowest open-wing corner speed in the next `look` m; an AI car
  opens in a zone at any steering while that ≥ its speed now + `ACTIVE_AERO.plan.spare` 2 m/s and its braking zone is
  > closeAhead away (the player's automatic mode keeps the steering rule). Measured: on the automatic zones laps within
  ±0.15 s of the old rule on every circuit; on the user's Hautvale zones (83 % of the lap) the ALIEN without assists now
  has clean laps (70.68; before none), with medium assists 68.02 (the old steering rule 67.37 but riskier). Letting it
  open where the steady corner model says no (× 1.05–1.15) cost it clean laps. The user's 1:04.000 there vs the ALIEN's
  ~1:08–1:10.7 is mostly pace: on the automatic zones they beat it by 2.2 s without assists too. Rivals' grid / qualifying
  laps on the grippiest compound (their call for one lap; races: bestCompound as before).
- Laps kept apart per zone layout (2026-10-28): aero-zones.js `zoneTag(track, activeAero)` ('' = automatic or active aero
  off, else track.aeroKey) and `lapClass(modified, zones)` = 'stock' / 'modified' (old saves unchanged) or
  'stock@120-610,...' / 'stock@none'. Lap records (garage-store recordLap(…, zones)), ghosts (ghost.js slots
  `<class>[:start]`, the ghost carries `zones`, also in files; ghostOf / dropGhost take zones), sector bests
  (sector-timing.js cls) all use it; the start menu's record line and ghost list show the layout the next race would use;
  a loaded file on other zones is kept and says so (raced once your zones match).

## Starting grid by lap time and qualifying (2026-10-28; user: "instead of putting the player in a specific position every
## time … qualifying rounds to set pole positions or better yet use the player fastest time"; chose grid + qualifying now,
## the all-time best when not qualifying; practice mode (specific turns / sections, timed, vs AI or self) waits for details)
- `grid.js` (pure, tests/grid.test.js): `rivalsOf(cars)` (the fastest cars − 1, as before), `gridOrder(rivals, times, you,
  yourTime)` (rivals by time, no time behind; you in front of the first rival slower than you, a tie to the rival, no time =
  last), `qualiPlan` (each rival's first run + best appear at seeded times in the session: GRID_RULES), `qualiStandings`.
- Rival times: ai-ghosts.js `driverLap(track, driver, levelId, level, opts)` = that driver alone at the race's level (best
  clean flying lap of 3, fixed seed, `aiTop` = the field's fastest for ALIEN gaps; cached per conditions: aero, AI assists,
  tyre temperatures, your start compound, zones). ~0.1–0.16 s per driver: `starting-grid.js` makes them on the start menu one
  per tick (intro line "Timing the rivals…" → "Your best here (…) puts you 4th"), a race made before then makes them at once.
- Without qualifying your time = your lap record there (garage-store records, your class + zone layout); with no record you
  start last. Setup `quali` OFF / 5 / 10 / 15 MIN (start menu row, hidden solo and in a time trial): `game.session` 'quali' =
  you alone, a timed session (the five lights like every start since 2026-11-02: it used to say GO at once; wear off, your start compound), the tower is the timing screen (Hud.updateQualiTower),
  your best valid lap counts (the standing first lap too), the flag at time up lets you finish the lap; results = the
  classification (Hud.renderQualiResults) with START THE RACE (`game.qualiGrid`, kept for Race again until the menu) / QUALIFY
  AGAIN; End race from the pause menu ends the session. Smoke test: out-quali.png, out-quali-results.png (GRIDLINE_SMOKE_LAP:
  the autopilot sets a time).

## The start menu (2026-10-29; user picked from three clickable mock-ups on a claude.ai canvas: "the combo")
- 2026-10-30, the user's own edit of the mock-up (canvas board D): the side rail is gone (sections full width, Paddock / B
  home); Lap analysis / Aero zones / Test controls = `.mn-tools` under the home tiles; circuit step map bigger, list 275 px,
  name centred; field step without the line-up; "Grid position" with no box, a 9 px white top line; the controller's state
  (`#raceCtl`, Hud.setPad) in Race weekend's footer. Ideas for the HUD / windows wait on the canvas's HUD & windows page.
- Continue tile (2026-11-02, the user's pick B of five layouts on the sub-menus canvas): the circuit picker left the top bar
  (now logo + QUIT) for the tile: the circuit's map fills it (`#contMaps`, start-menu.js showMap: slides in from the side
  of the circuit picked, the shorter way round), `#trackStep` = ‹ + a dot per circuit (`#contDots`) + › in its bottom
  right corner, the title over the button `#contGo` (the tile is a div now; the focus starts on #contGo).
- A fixed 1280 × 800 panel like the mock-up, shrunk evenly only when the window is smaller (`.mn` transform scale(--mn-scale),
  start-menu.js fit(); user, 1440p: stretched was wrong, scaled up "too big"); `GRIDLINE_SMOKE_SIZE=2560x1440` = a test run's window.
- `start-menu.js` `createStartMenu(ctx)` arranges `#startOv`: home `#mnHome` = tiles (Continue = start with the saved
  setup, Race weekend, Quick race = the saved race (a time trial setup → laps), Time trial, Leaderboard `#lbBtn`,
  Garage `#garageBtn`, Controller `#padStatus` (Hud.setPad's status; opens Settings → Controller), Settings
  `#settingsBtn`), the circuit stepper `#trackStep`; a section `#mnSection` = the rail (‹ GRIDLINE GP home, Race weekend,
  Time trial, Leaderboard, Garage, Lap analysis `#anaStartBtn`, Aero zones `#zonesBtn`, Settings, Test controls
  `#testCtlBtn`) + a page: Race weekend `#pageRace` in steps (since 2026-11-08 a CAR step first: class picker below; circuit: map + `#circuitList`; field: `#aiSeg`,
  `#carsStep`, the line-up; rules: `#typeSeg` (no TIME TRIAL: that's its own page), `#amountStep`, fuel / tyres /
  damage / aero / overtake / tyreTemp from RACE_SETUP.choices via setDriving; grid: `#qualiSeg`, `#introText`, the grid
  from starting-grid.js forRace), each step's tab shows its choice and jumps there; `#startBtn` on the last step,
  Start now earlier); Time trial `#pageTrial` (`#ghostRow` / `#ghostList`, `#trialGo`); Leaderboard (`#lbOv` is now a
  page: leaderboard-screen.js, `hide()` when leaving). The setup controls stay screens.js bindSetup's. Circuit outlines:
  `src/game/circuit-outlines.js` from `npm run outlines` (tests/menu.test.js keeps it current). Pad: Input emits 'nav'
  on D-pad presses → focus moves to the nearest visible button that way (edge distances; arrow keys too), A presses the
  focused button (main.js confirm → menu.confirm), B / Escape = a step back / home (menu.back), LB / RB = circuit
  (`menuOpen()`). Smoke test: out.png (home), out-menu-grid.png, out-menu-circuit.png, out-trial-menu.png; it opens
  the time trial with `#tileTrial` (was `#typeSeg [data-t="trial"]`).

## Every window in the menu's look (2026-10-30; user: "rework all the windows for the menu, HUD and any user input display
## same as the above")
- menus.css's last block restyles the shared parts, so every window follows: `.overlay` flat dark, `.card` = the menu's
  panel (#0b0e12, border `--rule` #1e242d, radius 6, fixed widths 520 / `.wide` 760 / `.xwide` 1180, narrower only on
  small screens), `.seg` = separate 44 px chips (`--rule-strong` #2a313b borders, amber pressed), steppers / `.btn` 44–50
  px, `.btn.ghost` amber on hover. Settings: a 900 × 760 window, tabs as chips, each `.set-item` a row (name + note |
  control: `.set-item > .row {display: contents}`), also the garage's panel. Pause: the buttons as a column, the pit
  box beside them (`:has(#pitBox:not([hidden]))`). Results: tower-like rows. The HUD already follows its theme (Design
  tools: HUD theme sets --amber / --panel / --radius); only `--rule` changed. Checked at 2560 × 1440 and 1280 × 720.

## Architecture
Tunables live in data tables (config modules), not inline in the logic.
1. **SIM** (`src/sim/`, exported as one `SIM` object from `index.js`):
   - `tuning.js`: `TUNING` (VMAX nominal, V_CAP, reverse), `CONTACT` (car capsule), `AI` (driver table, see
     driving.js), `CAR` (mass, tyre `grip` 3.0, `aero` liftArea 3.2 / dragArea 1.45, `engine` power curve + rpm
     points, `gearbox` km/h per gear at redline + auto shift points), `CHASSIS`, `SURFACES`, `ASSISTS`, `SLIP` (wake range/width/drag cut), `TRACK_DEFAULTS`,
     `GRID`, `CP`, `LAP_ZONE`, `EV` (event names, incl. SHIFT / SHIFT_DENIED).
   - `vehicle.js`: the one performance model every car uses. `lateralGrip(v)` = grip·(g + downforce/m) (grows with
     v², so corners above ~139 m radius are flat out), `brakeLimit(v)` = the tyres' straight-line ABS limit
     (min(brakeSystem, grip·longGrip·(g + downforce/m))), `cornerSpeed(|k|, share)`, `rpmAt(v, gear)`,
     `drivetrain(c, {thr, brk, shift}, dt)` → engine drive + resistances (drag ×(1 − slip·0.35), rolling, engine
     braking, launch clutch slip in 1st, limiter, shift cut) for chassis.js, `updateGear` (auto: up at 11800, down at 8000 (autoLug 6000 below full throttle without full TC, so part-throttle kick-downs don't spin the rears) on
     the throttle or as soon as the lower gear is < 11000 rpm off it; manual: paddles; a downshift that would over-rev waits in `c.downQueue` and goes in once the lower gear is under the limiter (HUD gear label shows "▼ n"; an upshift cancels the queue; stopped = 1st);
     brake at standstill = reverse). `slipstream(race, c)` sets `c.slip` 0..1 / `c.slipBy` from the leader's trail. `circuits.js`: `CIRCUITS` {name, ctrl, landmarks, blurb, samples?; `id` added}. New circuits use `corners(poly)`:
     polygon vertices [x, z, radius] → arcs of exactly that radius + straights (r 15–25 = hairpin / street corner;
     ≥ ~140 m is flat out with downforce). `landmarks` = sample index or negative = metres before the line.
     `drivers.js`: `DRIVERS`. `math.js`: `wrapA`, `clamp`, `wrapIdx(i, N)` (track-sample wrap, any integer; use it, not
     hand-written `(i + N) % N`), `smoothstep`, `speedOf(c)` = hypot(v, vy) (all on SIM too).
   - Hills and banking (2026-10-22, `elevation.js`, `ELEVATION` in tuning.js; user: "terrain just like real race
     tracks", chose real physics). A circuit made with `course(poly)` (circuits.js: vertices [x, z, radius, height m,
     bank° into the corner]) carries `heights` keys; `buildElevation` → `track.elev` {Y, BANK (+ = rising toward +N),
     SX sin of the slope, SN sin(bank), CA cos of the whole tilt, VK vertical curvature (+ dip, − crest), lo, hi}: cubic
     Hermite through the keys by their real distances (a uniform Catmull-Rom overshot after a dip and lifted the car off
     over a crest), Gaussian blur. Flat circuits: `elev` null and every path is the old code (sim-trace identical).
     The sim stays a plan view. chassis.js per sub-step: gravity in the road's plane in the car's frame (gx, gy),
     tyre load gN = CA·(G + v²·VK − v·w·gy) in place of G (may go below 0 over a sharp crest: the downforce holds the
     car), on a bank ay += (1 − cos bank)·v·w (the plan view only sees cos(bank) of the cornering). AI: `cornerSpeedAt`
     / `brakeLimitAt` (track.js lineProfile, driving.js braking points, the brake pedal minus gravity), lap-optimum's
     model has the same terms (its lines for the hilly circuits). collide.js: cars more than `apart` 3 m apart in
     height never touch (the bridge). `surfaceY(track, p, lat)` = road height (bank across the road, flat beyond its
     edges: run-off, pit lane), `samplePos`. Banking only matters below ~139 m radius (the downforce makes wider corners
     flat out anyway): no circuit is banked since Ironvale's oval went (the physics stays, tested on a banked test oval in
     elevation.test.js: 90 m turns flat out at 360 km/h vs 312 flat). Tests: tests/elevation.test.js
     (+ circuits / offtrack tests skip pairs ≥ 6 m apart in height). Game: `ground.js` `createGround(track)` (pure):
     height anywhere = the road's edge out to the barrier + `flat` m (more at the pits / grandstand), then blending
     into the land (track heights spread by a Gaussian + value noise); `bridge` samples = the upper road over another
     part (≥ 6 m higher, within the lower road's barriers + 34 m) and the ground there follows the road below;
     world.js: every strip / ribbon / post / placeAlong gets `hy(i, lat)`, `buildTerrain` (6 m grid, `TERRAIN` in
     config.js, sinks into a wide plane at its edges; ~0.5 s per circuit), the bridge deck + pillars (not on the road
     below); scenery stands on `groundAt`, no lakes on hills. pose.js `setPoseTrack`: poses get y / pitch / roll
     (car-models `place(x, z, h, y, pitch, roll)`, Euler 'YZX'); camera-rig / hud-mirror heights follow the slope, the
     cockpit rolls with the car; tyre marks, racing line, slipstream band/streaks, pit crews on the road height.
     Smoothness fixes (2026-10-23; user: Cantera "jagged … harsh bend", "a wall in the road", "non smooth hill curves that
     look like they could damage the car"; Hautvale and Saltcross liked, Hautvale left exactly as it was): course() ramps a
     banked arc's bank in / out over `bankRamp` 70 m of straight (it used to tilt Ironvale's whole straights); Saltcross's
     esses arcs overlapped (a 7 m zig-zag) → radii 55 / 75; Cantera's corkscrew radii 22, heights eased (crest radius 272 →
     512 m, steepest 18 → 12.4%). The ground: was the nearest sample's height, so it stepped up to 21 m (cliffs) where two
     parts of the track at different heights met; now a blend of every 2nd sample nearby, each read at the point's foot
     (fractional surfaceY), weighted 1 / (u² + 0.01) with u = metres past its barrier (GROUND every / keep / band / fade),
     sunk `deep` × tan(bank) under a banked road; and runoff.js freeDistance leaves `RUNOFF.bank` 1.5 m between two parts'
     barriers per m of height between them (not near a crossing: `crossSpan`), the cut found to 1/32 m on hills (else the
     barrier zig-zags in metre steps). Road strips on hills get smooth normals from the slope and bank (per-triangle normals
     banded). Gantry / sponsor bridge feet follow a banked road. Tests: elevation.test.js "smooth to drive" (crest / dip
     radius > 400 m, straights level, the ground never steps > 0.6 m in 25 cm), circuits.test.js "no kinks" (radius > 15 m,
     curvature jump < 0.01 per sample); both failed on the old code. Debug: `GRIDLINE_SHOT_VIEWS="name:metres,lat,height,
     ahead,side;..."` = only those --track-shots views; `gridlineDebug.length()`.
     `--track-shots` adds uphill / downhill / hillside, banking / bankside, underbridge / bridge views;
     `--track-shots=dir --race` = race screenshots on the hilly circuits (`GRIDLINE_SHOT_CIRCUITS=a,b` picks circuits).
   - `track.js`: `buildTrack(circuit)` → track object: closed centripetal Catmull-Rom → resampled to N equal steps
     of ~`TRACK_DEFAULTS.ds` 2.06 m (Elkmoor fixes samples 1200 so its physics stay bit-identical); AI and limits
     constants are in samples, so every circuit keeps ~2 m spacing. Per sample: `PX/PZ`, tangent `TX/TZ`, right-hand normal `NX/NZ`, signed curvature `K`
     (>0 turns toward +N, i.e. right), plus `bounds`, `HW/KERB/WALL`, and the AI arrays:
     `RO` racing-line offset = a minimum-curvature line (each point moved to minimise the second difference with
     neighbours s and 2s away, s = 24 → 12 → 6 → 3 samples, kept `AI.lineMargin` inside the edge), `LK` the line's
     curvature, `VP` speed profile along the line (`cornerSpeed(|LK|, AI.grip)`, then braking look-back at
     `AI.brake × brakeLimit`; V_CAP on straights so the engine sets straight-line speed). On this line turn 1
     (~770 m) is flat out at ~320 km/h; the hairpin ~107 km/h.
     `SIM.track` is the default (Elkmoor). A new circuit = a new `CIRCUITS` entry; tests/circuits.test.js checks every
     entry (no overlapping run-off, straight before the line for the grid, solo AI lap clean, full field finishes,
     proportional test driver laps it). Fastest-AI solo laps (3-lap best): Elkmoor 32.4, Marrow 42.5, Harrow 53.8, Cobalt 57.8, Northfold 67.6 s;
     LEGEND (aero on, 2026-10-23): Hautvale 61.7, Saltcross 66.4, Cantera 47.8, Ironvale Park 48.2 s; ALIEN 58.8 / 61.9 / 44.8 / 42.8
     (ALIEN pace Hautvale 1.04: its chicane at the top of the climb was cut at more; Saltcross 1.14 on a --margin=1.5 line,
     Cantera 1.06: the most that stays clean with active aero on and off).
   - `chassis.js` (every car: player and AI): two-axle bicycle model, 4 sub-steps per 120 Hz step. Axle grip = grip × surface ×
     (weight + downforce·(1 − dirtyAir·slip) ± load transfer from last `c.ax`); tyre curve sin(1.3·atan(Bα)) peaking
     at 0.1 rad front / 0.075 rear (stiffer, 6% grippier rear = stable); friction circle per axle (`axle()`): too
     much brake locks (fronts: understeer), too much drive spins (rears). Brakes split by axle load + 0.12 front
     bias; full pedal = `brakeMax(v)` = brakePedal 1.15 × the straight-line grip limit (≤ 70 m/s²), so only the
     last ~15% of pedal locks at any speed and trail braking works without ABS (2026-10-15: before, a fixed 70 m/s²
     locked at 30% pedal at 120 km/h). Any ABS level fully protects the rears (partial ABS used to let them lock: spins). Below 2–6 m/s of real speed (hypot(v, vy), since 2026-10-17: by v alone a car sliding sideways counted as crawling and
     every spin stopped dead near 90°; v may now go negative = travelling backwards in a spin, brakes act against it)
     blends to kinematic steering (vy = rear-axle
     geometry B_REAR·yawRate, so the rear tyres don't slip; until 2026-10-14 it was 0, which saturated the rears at
     full lock and left a car crawling at 2 m/s on grass); reverse is kinematic. Assists (`ASSISTS` off/low/medium/high, game default medium): `steer` = lock shrinks with speed to the
     tightest steady turn (`steerLock` = geometric angle × limitTurn 1.25 + steerMargin 0.01 rad, raw lock mixed back
     by (1 − assist)²; since 2026-10-15 medium full tilt ≈ the grip limit and half tilt ≈ 60–70% of the cornering: before,
     medium's lock was ~2× the limit at 300 km/h, so a small tilt already slid (user: "tiny tilt makes the car slip")), `stability` = yaw-rate correction when the rear slides + rear brake margin,
     `damping` (high only) = always-on yaw damping for on/off keys, `tc`, `abs`. Car state adds `vy`, `yawRate`,
     `slideF/slideR` (0..1 past the limit), `lockF`, `spinR`. Tuned against bots in tests/chassis.test.js:
     proportional (tilt) and key-tapping drivers lap clean on medium; full-lock keyboard needs high.
   - Assists-off feel (2026-10-21; user drives with assists OFF, "the car behaves violently", wants the real thing,
     no driving aids): measured on an endless-tarmac skidpad, the chassis itself is stable and understeers at the limit;
     the violence came from (1) the steering: without Steering help full tilt is always the 17° lock (at 300 km/h only
     ~20% of the travel is within the grip) → `speedSteer` (driving.js, `SPEED_STEER`, Settings → Controller
     Speed-sensitive steering, pref, default ON): a controller mapping, not a car change: up to 85% of the travel
     reaches medium's speed-scaled lock, the rest the full lock (opposite lock for slides); (2) lift-off / trail-
     braking oversteer at 200+ km/h snapping quicker than a real F1 car → `CHASSIS.aeroYaw` 0.0025 (+ `aeroArm` 1.5 m:
     the side area behind the centre of mass turns the nose toward the direction of travel ∝ v² × the slip angle there,
     so it also damps the rotation; without the arm term it made the bang-bang keyboard driver spin): a 220 km/h lift at
     the limit is now caught by a driver who counter-steers within 0.15 s (spun before), a passive one still spins, 120
     km/h unchanged, steady grip unchanged; AI laps within ±0.2 s (LEGEND Northfold −0.8 s). Tools: none kept; the
     skidpad = stepChassis without afterMove.
   - The AI on the player's terms (2026-10-24; user, assists off: braking "extremely hard", spins in hairpins, "the
     braking is not the same between me and the AI", AI faster off the line). Measured: the AI always drove on medium
     (full ABS + TC + stability 0.7) with all-or-nothing pedals; put on assists off it spun ~30× in 4 laps. Without ABS the
     fronts lock from ~70 % pedal (sooner while turning: light brake + lots of steering at 200 km/h = 70° spin, medium 14°);
     the best unlocked stop is ~13 % longer than ABS. Launch with full gas: medium = the AI to the ms; off spins 1.8 s.
     LOW's ABS / TC allowed 1.045 / 1.095 × the grip (locked / spun like none) → now 0.985 (medium 0.97).
     createRace `aiAssists` (game: setup-store `aiAssistsOf` = the player's abs / tc / stability, at most medium's, so
     medium / high change nothing: sim-trace identical; races, AI ghosts and the racing line use it; changing assists
     mid-race updates the AI). Without ABS or TC driveAI's pedals go through `feelPedals` (`AI.feel`): brake ≤ the pedal it
     has learnt the fronts take in a straight line (a share of the tyres' limit, start 0.95, learns on tarmac > 25 m/s only, 0.8 … 1.05) × a short-
     term hold-back after a front / rear lock or the rear sliding × (1 − trail·|steer|); throttle ≤ a learnt cap per gear
     (spin) × hold-back (rear slide), only a touch while drifting > 8°; counter-steer (+ counter × driftAngle once the rear
     slides, for the stability it lacks vs its usual); ALIEN plans braking from feelBrake × brakePedal. Chassis `c.lockR`.
     AI.alien.paceOff { saltcross 1.08 }. Solo best laps without assists (aero on): ALIEN Elkmoor 29.9, Harrow 49.9,
     Northfold 59.7, Hautvale 60.7, Saltcross 64.6, Cantera 47.6, Ironvale Park 44.9; LEGEND 31.3 / 54.6 / 65.7 / 64.4 /
     68.0 / 50.3 / 51.6 (≈ +0.2 … 3.4 s vs assists; all clean, aero on and off). Brake force pref (Settings → Controller,
     `brakeForce` 50–100 %, default 100: full pedal = that share of the car's braking force; ~70 % = just under the lock
     point). Open question for the user: the light-brake turn-in snap (chassis) is sudden; not changed.
   - Off track (2026-10-18; user: "the grass is too punishing", then approved a researched plan, beaching included).
     Before, grass/sand braked at up to 22/30 m/s² down to 60 km/h. Now (`SURFACES`, chassis.js `surfaceDrag` acts
     against the whole motion, sideways slides too): grass grip 0.35 + 2.2 m/s² (keeps the speed, can't brake or turn:
     braking distance > 2× the track's), gravel grip 0.3 + 1.5 m/s² + bite 6.5 from 15 m/s, fading above 22 m/s to
     35% (≈ 0.6–1 g once slow, skims when fast, as tested/measured on real traps), artificial grass (`turf`) 0.6, tarmac
     run-off 0.9, kerb 0.92, sausage kerb 0.55 + a yaw kick (EV.SAUSAGE). `OFFTRACK`: dirty tyres (grip −10% × c.dirt,
     set by grass/gravel/turf (`ROUGH`), clean after 3 s on a hard surface; HUD chip "DIRTY TYRES"); downforce fades past
     14° of slide to 10% at 69° (a spinning car loses its wings; first tried from 8.6°: the AI spun at 330 km/h);
     gravel deeper than 2 m below 2 m/s digs in (drive × 0.2), stopped there 1.5 s = beached (EV.BEACHED), marshals put
     it back beside the track after 4 s (EV.RECOVERED, car.js `updateBeached`, dirty tyres). Keep moving and a car
     crawls out at ~18 km/h. Tests: tests/offtrack.test.js.
   - Run-off layout (`runoff.js` `buildRunoff`, `RUNOFF` in tuning.js; `track.runoff[side]` 0 = left/−N, 1 = right:
     per sample kerb / sausage / turf / gravel / wall distances + zone (ZONE grass|tarmac) + barrier (BARRIER armco|tyres|
     tecpro|concrete)). Class per sample: straight, inside, or outside of a corner by its apex speed (fast > 50 m/s:
     tarmac then gravel 9 m out, TecPro; medium: grass then gravel, tyre wall; slow: tarmac, tyres) + `heavy` m per m/s
     scrubbed in the braking zone; ramps (exit ramps longer), pit wall / grandstand wall on the main straight, then cut
     to the half-way line to any other part of the track (`freeDistance`, grid) and to 0.9/|K| inside tight corners;
     gravel edge smoothed. Outside kerbs run on 15 samples past the exit; sausage kerbs at chicane apexes. Circuit
     `style: 'street'` (Cobalt Bay): concrete walls 3 m from the road, TecPro + tarmac escape roads at corners.
     `surfaceAt(track, i, lat)` = the surface rules; `resolveWalls` uses the side's wall; a hit keeps `BARRIERS[type]
     .keep` of the speed (tyres 0.4 … concrete 0.6) and `impactHard` scales the impact sound/shake. `track.WALL` = the
     furthest barrier. Track limits now also count running wide: whole car past the outside kerb faster than
     `LIMITS.wideSpeed` 15 m/s (c.cutWide; toast "ran wide"). AI: corner speeds × sqrt(downforce lost in dirty air),
     smoothed over `AI.dirtyTime` 0.8 s (halved the run-wides in traffic); ~14 run-wides per 120 car-laps remain at
     Harrow's fast left before the hairpin (in traffic), solo laps unchanged.
   - Pit lane + stops (2026-10-19, `pit.js`, `PIT` / `WEAR` in tuning.js; user asked for a pit lane and reasons to use
     it: low fuel, damage, with messages). `track.pit` (`buildPitLane`; ranges from runoff.js `pitRange`: entry road
     `PIT.entry` samples before the pit wall, wall ±landmarkSpan around `pits`, exit road after; runoff gives the pit
     roads an outer wall (cls 253) and the pit wall (cls 255) after the smoothing). Lateral: pit wall HW+3.5, fast lane
     +2.4, boxes +8 (one per DRIVERS entry, at its garage door), garages +12.5. The player drives it (2026-10-22, user:
     "full driving capability in the pit lane", no cinematics): `drivePitLane` (drivePlayer) = in the lane once more
     than `PIT.enter.drive` 1 m past the edge on the entry road (or behind the pit wall), out when back on the track side;
     `c.pit.drive`; normal chassis, walls = `laneWalls` [pit wall, `laneOuter` = garages, tapering over `PIT.taper` 16 m
     to the pit roads' barrier] (decided by the car's sample, like the run-off walls), tarmac, no track limits, contact
     with track cars; `pitLimit` caps the speed at 80 km/h (scales v, vy) from the pit wall's start to its end, a car
     arriving faster is cut to 80; stopped in its own box (`PIT.boxFit` ±1.5 m along, ±1.1 m sideways, < 20°, < 0.4 m/s)
     → service, the car held still (position fixed, full gas or not) until it is done, then free (no release help).
     Drive past = drive-through. PIT_IN at the pit wall's start (limiter), PIT_OUT on leaving. BOX only tells the team
     (the crew comes out to wait: `c.pit.request`). world.js: the barrier ribbon no longer joins the pit roads' barrier
     to the pit wall (it ran across the entry and exit roads); the lane's outer wall is drawn where the garages aren't.
     AI: `c.pitRequest` at the entry road's start → `c.pit` {p (unwrapped sample position), phase in/stop/out}:
     `stepPit` drives the car on a path (no chassis, no walls/limits in afterMove, no collisions), 80 km/h limiter,
     stop in the box, service (tyres always 2.4 s, fuel at 12 kg/s to what the race needs + 0.4 lap, wing 3 s, repairs
     up to 5 s), out; laps/timing carry on. Events PIT_IN/STOP/GO/OUT. Race option `createRace(…, { wear: { fuel,
     tyres, damage } })` (`setupWear`; all off by default, so tests/physics are unchanged): fuel normal/high = a tank
     lasts 8/4 laps, cars start with the race distance + 0.4 lap (≤ tank), empty = limp 15% power (FUEL_LOW/BOX/OUT);
     tyres wear over 10/5 laps (sliding × 7), grip × (1 − 0.18 wear²) (TYRES_WORN); damage from walls (nose-on share →
     wing) and contacts (hit ahead of the cockpit → wing): wing → front downforce × (1 − 0.6 w) (understeer), floor →
     downforce × (1 − 0.3 f) + drag, suspension (hard hits) → steering pull + grip (EV.DAMAGE, c.damageNote);
     `carCondition(c)` is what chassis.js applies. AI: `aiWantsPit` once a lap before the entry (fuel won't last,
     tyres > 75% with > 1.5 laps to go, wing > 45%). Tests: tests/pit.test.js (every circuit's lane, a full stop
     sequence ≤ 80 km/h in the lane, ~15–20 s lost, fuel/tyres/damage, a 6-lap thirsty AI race: everyone stops once;
     `pitDriver` = a bot that drives the player's car into its box / through the lane; walls; the AI path clear of the
     neighbouring boxes).
     Game: Settings → Driving Fuel use / Tyre wear / Damage (`game.setup` fuel normal, tyres normal, damage on); BOX
     (B, pad X, HUD button) toggles the request; HUD rows Fuel (laps; amber/red if it won't last) / Tyres % / Damage
     in the position panel, pit status line (BOX THIS LAP / PIT LIMITER / PIT STOP); `Hud.radio` team-radio messages
     for every pit/fuel/tyre/damage event; tower shows PIT, results "n stops". world.js draws the pit roads, lane
     lines, box markings, the pit wall's TecPro nose, PIT 80 boards. The phone wheel has no X button yet.
     2026-10-20 (user: show the crew fixing the specific parts; the car slid into the box with still wheels; wait for
     the driver to leave): stepPit places the car on the path with the heading from a central difference of the path
     (smooth, no per-sample kinks), front wheels steered by the path's curvature (atan(wheelbase·k) / wheelLock), wheels
     rolling (c.roll); after the service `P.done` + EV.PIT_READY, the AI goes at once. The AI's swing into the box
     (`PIT.turnIn` 16 / `turnInLength` 15 / `turnOut` 15 m, a smootherstep: no curvature at the ends) stays clear of the
     neighbouring boxes (2026-10-22: it used to cut across the previous one). `serviceSteps(service)` = the jobs in
     order (tyres, fuel, wing, repair). Game `pit-crew.js`: 16 people per car in the race (team colours, jointed box
     rigs) waiting in front of the garage; out when the car is < 140 m away: jacks (car lifted 0.07 m), gunner + carrier
     per wheel (the wheel really comes off: CarModels `setService`), fuel man, wing men with a spare wing, repair crew,
     lollipop man (red / green); nobody stands in the car's way (`wait` / `after` spots). (The pit stop TV camera was
     removed 2026-10-22.) Debug: `gridlineDebug.pitNow(m)` puts your car in the fast lane m before its box at 60 km/h
     with a damaged wing (you drive from there). `--track-shots` has `pitstart` / `pitend` views from above.
   - `car.js` (locate, createCar, resolveWalls, updateSurface; car has `gear`, `rpm`, `autoShift`, `slip`, `brake`,
     and `trailLat`/`trailT` per track sample = its wake), `race.js` (formats, createRace, progress, lap +
     flag rules, checkpoints, order, gapTo), `motion.js` (afterMove), `driving.js` (drivePlayer, driveAI),
     `collide.js` (since 2026-10-28, user: "real physics collision … a hit box relatively close to the body": each car = `HITBOX` convex parts measured from car.glb (front wing, nose, tyres, sidepods, engine cover, rear; 5.44 × 1.88 m; tests/models.test.js holds them to the model within ~12 cm), every overlapping pair of parts a contact (SAT), solved as rigid bodies with the real yaw inertia (gyration 1.2 m; the old `spin` 0.3 fudge is gone): sequential impulses with restitution + Coulomb friction by material (tyre μ 0.8 / bounce 0.3, carbon 0.3 / 0.1), a front wing gives way after `wingStrength` 0.5 m/s per touch (then passes through, damaged; the nose behind takes the hit), tyre hits bend the suspension from `CONTACT.wheelFrom` 4 m/s; ~10 µs per step for 10 cars. History: capsules, whose round ends shoved a car hit on a rear corner ~1.8 m/s sideways (user: "spins out the moment it touches another car"), then briefly a rounded box. Measured: friction is what keeps a car hit under braking from spinning (without it 60–70 % spun); a test car that keeps shoving the rear for 0.8 s still spins it (a pit manoeuvre); AI races ~7 spins per 100 contacts, as with the capsules. Airborne (same day, user: "do the last bit"): `airborne.js`, `AIR`: a front tyre pushing into the back of a rear tyre or a `ramp` part (diffuser) climbs it (the treads rub in opposite directions: friction × the push lifts it, ≤ `climb` 0.35 × closing per touch); off the ground above 1 m/s: c.air {y, vy, pitch, roll, pr, rr}, rigid body with `turn` 0.35 of the kick turning it (the wheels still down take the rest), no tyre forces, gravity + downforce (→ lift past 0.08 rad nose-up: flips); landing on its wheels = damage by the landing speed, past `flipAt` 1.3 rad = on its side / back (`c.upset`, beached, the marshals right it). Measured (staged, 216 km/h): 5 m/s closing a 2 cm hop, 10 m/s 10 cm, 20 m/s 1.4–2 m and a flip, 30 m/s 5 m; AI races 8 hops in 18 races, no flips. Cars > `over` 0.9 m apart in height don't touch. Front wing halves (HITBOX mirror, `c.wingOff`, damage on): break off past `wingStrength` 0.8 m/s per touch (EV.WING_OFF, damage.wing ≥ 0.5 per half; a new nose at the stop); car.glb has `fw_main_l/_r` (qvist.py), car-glb.js hides the half with its flap and `debris.js` throws a copy down the road (bounces, slides, lies there until the next race). `createRace hitbox` (default HITBOX.parts): the classic car's is made from its design by `hitboxFrom` (hitbox.js: plan-view half-widths per 5 cm, symmetric trapezoids within 10 cm, front wing halves, ramp, tyres; CarModels.hitbox). Not done: the classic car's wing doesn't visibly come off (one merged mesh). Debug: `gridlineDebug.crash(dv)`, `air()`, `hitbox()`; smoke `GRIDLINE_SMOKE_CRASH=dv` → out-crash-1..4.png; pose.js road* / air* (chase cameras + tyre marks follow the road, the model + cockpit the whole car);
     rigid-body impulse at the contact point (point velocities incl. yaw, effective mass incl. rotation scaled by `spin` 0.3), restitution 0.1, changes v, vy and yaw; `carGap(a, b)`. 2026-10-18 user: crashes "too violent": the old impulse ignored rotation, a 15 m/s corner-to-corner tap yawed a car at 3.6 rad/s, now 1.5; contact camera shake lighter than walls).
   - Car state: `x, z, h`, `v`, `idx` (nearest sample), `lat`, `lap`. `progress(race, c)` = `lap * N + idx`.
     Since 2026-10-19 `createCar` declares every field, grouped by owning module (pit.js supplies `pitState(slot)`);
     `types.js` defines `Car` / `Race` / `Track` as the factories' return types, sim functions take them via JSDoc
     `@param`, and `npm run typecheck` fails on a field that is misspelt or written without being declared there
     (null-initialised fields use a cast, e.g. `pit: /** @type {PitStop} */ (null)`; Runoff, PitLane, PitStop,
     Service, Wear, Damage, Driver are explicit typedefs). The game never writes into car objects: the interpolated
     render position is `pose.js` `poseOf(c)` {x, z, h} (a WeakMap; `savePoses` before each step, `interpolatePoses`
     per frame; `CarModels.sync(car, pose, dt)`).
     After every move: `updateLap` (wrap >0.8N → <0.2N), `updateCheckpoints`, `resolveWalls`, `updateSurface`.
   - `drivePlayer(race, car, {steer, thr, brk, analog, steerRate, shift}, dt)`: steering ramp (keyboard 5/s; analog
     `steerRate`, default 14, the game sends Infinity = no smoothing unless Settings → Controller sets it), `calm` 0..1 (analog only; game default 1, Settings → Controller "Steering at speed"): `calmSteer` s' = k·s + (1−k)·s³
     with centre slope k = calmLateral 27 / lateralGrip(v), so a small tilt turns the car like the original game at any
     speed while full tilt still reaches the grip limit (the user found the downforce-scaled steering "absurd": up to
     3× the old turn per tilt at 300 km/h); state `c.steerIn` = smoothed input, `c.steer` = shaped. Slipstream, `stepChassis`;
     `driveAI(race, car, dt, skillOverride = 0)`: the AI drives the same chassis through steer/thr/brk (assists
     `AI.assists` = medium). Steering: pure pursuit to a point `look + lookTime·v` ahead on its line offset
     (`c.offset`, moved toward the target at ≤ lineSlope m/m and ≤ lineSpeed m/s) + yaw-rate correction, divided by
     `steerLock`. Speed: skill = driver skill × `race.aiPace` (difficulty); target = VP × skill, reduced off the
     racing line by the offset path's corner speed; brakes once the decel needed over `brakeLook` samples reaches
     ~0.9 × the planned decel (late, not long); no throttle at full lock. Racecraft: car ahead within followRange
     and < sideGap sideways → pass on the side with room (`passBy`/`passSide` sticky); < followLat → close only to
     followGap; within ±alongside → hard clamp of `c.offset` to keep sideGap; close ahead (cutRange) also counts
     where an AI car is heading (`o.offset`). Mistakes: at the start of a braking zone, chance × (1 − skill) × 10
     → `c.mistake` share too fast for `length` m (never with skillOverride). Pointing the wrong way → full lock at
     recoverSpeed. Tests: tests/ai.test.js. Solo fastest-rival laps: pace 0.8 ≈ 36 s, 0.88 ≈ 34, 0.95 ≈ 32.9,
     1.03 ≈ 32.1 (user's best ≈ 33.0 s on 2026-10-13, before the new AI).
   - Track limits, since 2026-11-18 (user: "exceeding track limits shouldn't be an immediate or even a warning for penalty
     if no advantage is taken … fair and relatively, if not exactly, follow FIA rules"; chose the white line and 0.1 s):
     `limits.js` + `LIMITS`. Off = all four tyres past the white line (|lat| − `wheel` 0.6 > HW; kerbs are outside it, as
     the FIA's), anywhere; each off is timed from leaving to `after` 100 m past rejoining against the car's best clean pass
     of that stretch (`c.limBest` per sample, learnt on the road) or the racing line at its pace over the 150 m before (else
     the speed it left at). ≥ `margin` 0.1 s slower = no advantage, nothing counts (EV.OFF {gain, why: slower}); pushed off
     (contact within 2 s), spinning (> 0.5 rad drift), beached / upset: justified (EV.OFF why). Else an offence (EV.CUT
     {gain, strike, race}): the lap deleted; in a race (race.limits 'race', createRace `limits`; 'laps' = time trials,
     qualifying, practice: only the lap) a strike: the 3rd brings the black-and-white flag (EV.BW_FLAG), each one after it
     5 s (EV.PENALTY reason 'limits'), a gain ≥ `bigGain` 1 s is 5 s at once ('gain'). Places gained (cars within 150 m
     ahead when it left, behind at the settling) go back within a lap (car `owe`, EV.GIVE_BACK / GAVE_BACK, else 5 s
     'place'); the AI gives them back (driving.js: × giveBack 0.9 pace, throttle ≤ giveThr 0.6 while the car it owes is
     within 200 m behind; the follower doesn't follow-cap a car yielding to it; an owing car doesn't defend). An off over
     the line is judged on the lap it started (updateLap settles it first). Replays record race.limits. Measured: positions
     in every sim-trace race identical (only the events changed); the AI field: ≤ 1 offence per race, no flags.
     tests/limits.test.js. Old (until 2026-11-18): a cut = whole car (|lat| − halfWidth 1.1)
     past the edge (HW + KERB where kerbed, else HW) on the inside of a corner (`track.CK` = strongest K within ±20
     samples, > KERB_K) for ≥ cutDist 5 m of track. Each cut: EV.CUT, `c.lapInvalid` (lap can't be best/fastest;
     `c.lastLapInvalid` after the line); after `warnings` 2, each cut adds `penalty` 2 s to `c.penalty` (EV.PENALTY).
     Running wide counts too since 2026-10-18 (see Run-off layout). Classification and finished gaps use `raceTime(c)` = finishTime +
     penalty. Game: warning/penalty toasts, current/last lap time struck through red when invalid, results show
     "+N s pen". Tests: tests/limits.test.js.
   - Active aero + overtake mode (2026-10-19, `active-aero.js`, `ACTIVE_AERO` / `OVERTAKE` in tuning.js; user asked for
     wings that visibly move for corner / attack mode, and chose real physics + an overtake boost). Race option
     `createRace(…, { activeAero, overtake })` (both off by default: tests and sim-trace unchanged; aeroOpen 0 multiplies
     by exactly 1). Zones per circuit (`buildAeroZones` in buildTrack → `track.aeroZone` per sample + `track.aeroZones`):
     the AI profile flat out (VP = V_CAP) for `closeAhead` 45 m and every bend in the next 90 m flat out even with open
     wings, runs ≥ 180 m. `updateActiveAero` (drivePlayer / driveAI, before the chassis): in a zone, throttle ≥ 0.85, no
     brake, |steer| < 0.3, > 30 m/s → `c.aeroOpen` → 1 in 0.35 s (closes in 0.18 s): drag × (1 − 0.24·open) (vehicle.js
     drivetrain), downforce × (1 − 0.36·open) (chassis.js). Same rules for every car (the player's opens automatically),
     so relative pace is unchanged: AI solo laps gain Elkmoor 0.5, Harrow 1.2, Cobalt 0.4, Marrow 0.2, Northfold 1.4 s,
     top speed ~331 → ~352 km/h; rival levels not rescaled. Overtake mode: each lap start (from lap 2) within `gap` 1 s
     of the car ahead (`gapAhead`: from the other cars' trail times at this sample) → `c.boostLeft` 5 s for that lap
     (EV.BOOST_READY); while `c.boostOn` drive × 1.14 (EV.BOOST on/off). AI and `c.boostAuto` players use it in zones when
     within 1.2 s; otherwise the player toggles it (inp.boost). Tests: tests/active-aero.test.js.
     Game: Settings → Driving Active aero ON/OFF, Overtake mode AUTO (default; the phone has no spare button) / BUTTON
     (X, pad View/Back, HUD BOOST button) / OFF (`game.setup.aero/overtake`, setup-store `raceAero`); HUD chips above the
     speedo: STRAIGHT MODE, OVERTAKE READY / OVERTAKE n s; minimap zones in green; radio when the boost is earned.
     (Fixed on the way: Settings → Driving fuel / tyres / damage were written to prefs, not the race setup: settings-
     binding `isDriving` now = any RACE_SETUP.choices key.)
   - Randomness (2026-10-19): each race has its own seeded generator `race.rng` (math.js `mulberry32`, `createRace(…,
     { seed })`, default seed drawn from Math.random, kept as `race.seed`): AI line biases and mistakes use it, nothing
     else in the sim calls Math.random, so the same seed + inputs = the same race (replays, ghosts, learning rivals).
     Switching to it changed the sim-trace baseline once (different draws, same physics; verified first with a
     pass-through rng that the hashes were identical).
   - Race formats: `createRace(format, { track, drivers, aiPace = 1, wear, seed })`, format = number (laps) or { type: 'laps', laps } |
     { type: 'timed', minutes } | { type: 'unlimited' }; `race.laps` / `race.duration` are Infinity when unused.
     Chequered flag (`race.chequered`): first car past the distance, or the leader crossing after time is up;
     then every car finishes at its next crossing (lapped cars too). Finished cars sort by `finishLap`, then time.
   - `gapTo(race, leader, c)`: checkpoint every 20 samples (`cpT`); gap = now − leader's time at my checkpoint.
   - Events (`events.js` `emit(c, EV.X, details)`): cars push `{ type, ...details }` objects into `car.events`; the game
     drains them each step. Details travel in the event, not on the car (since 2026-10-19): WALL {impact, hard, front,
     barrier}, CONTACT {impact, with}, SAUSAGE {impact}, CUT {wide}, PENALTY {seconds, total}, DAMAGE {part},
     PIT_STOP {service}, LAP {time, invalid}, FASTEST {time}, SHIFT {from, to}. `resolveWalls` returns the hit (motion.js
     turns it into damage). Tests count `e.type`.
2. **Game** (`src/game/`, one module per item below, imported in dependency order by `main.js`); modules call down,
   `Input` talks up via events; no state in the DOM.
   - `config.js`: `CONFIG` (timings, intervals, fps thresholds), `SFX`, `COLORS`, `GFX_PROFILES`
     (everything Quality vs Performance changes), `RACE_SETUP`, `PHASE`.
     `RACE_SETUP.choices` = every list-type setup choice ([value, label]; assists/fuel/tyres derived from SIM.ASSISTS /
     SIM.WEAR): main.js `loadSetup` validates against it, the Settings screen and the start menu's race-type / rivals
     buttons (screens.js `fillSeg`) are built from it, `choiceWord` gives the summary words. Add a choice there, not in
     three places. The pit/wall/contact tunables live in tuning.js (`PIT` incl. `garages` shared with world.js, `WEAR`,
     `WALLS`, `CONTACT`, `OFFTRACK`); keep new numbers there too. `util.js`: `$`, formatters.
   - Split out of main.js (2026-10-19): `setup-store.js` (pure: `loadSetup(json)` / `loadPrefs(json)` validation,
     `steerRate`, `raceFormat`, `raceWear`, `buildField`, `playerSlotOf`, `assistsOf`, `setupSummary`),
     `race-messages.js` (pure: `EVENT_MESSAGES` player event → `{ toast, kind, secs }` | `{ radio, secs }` built from
     the event's details, `SAY` = the other race messages; main.js `showMessage` displays one; sounds/shake/flow
     stay in main.js `onPlayerEvent`), `settings-binding.js` (`bindSettings(game, act)`: SettingsScreen get/set/
     note/actions + open over the start/pause menu), `debug.js` (`window.gridlineDebug`: only in the Vite dev server or when desktop/main.cjs runs a test (`--smoke-test`, `--track-shots`, `GRIDLINE_DEBUG=1`): preload `gridlineApp.debug`; never in a player's game), `time-trial.js` (2026-10-21 split: ghost list, recording / EXPORT / LOAD, the see-through car, the live AI rival and delta; `createTimeTrial(ctx)`), `away.js` ("are you there?" overlay + countdown, pause on focus loss). Both pure modules are tested
     in tests/setup-store.test.js (config.js loads in Node: `globalThis.devicePixelRatio`). Add a race message to
     race-messages.js, not inline. main.js keeps state, race flow, commands/buttons, frame loop, circuit switching.
   - `Settings` (try/catch localStorage, key `gridline.gfx`), `createTimers` (race-time delayed callbacks,
     cleared on restart), `createEmitter`.
   - `Display`: renderer (recreated on canvas swap when MSAA changes), scene, camera, GPU detection
     (`gpu.weak` → default Performance), render-scale steps, `stepDown()` for adaptive resolution.
   - `Input`: keyboard/touch/Gamepad → `Input.drive`; key/button bindings are tables (`KEY_ACTIONS`, `PAD`,
     `PAD_ACTIONS`); emits `action`, `padchange`, `gesture`. Steer axes[0] dead zone 0.035, RT gas, LT brake,
     D-pad backup, A confirm, START pause, Y camera; non-standard mapping falls back to triggers on axes 5/2.
     Analog steering is shaped by `Input.setConfig(prefs)`: dead zone → full lock at `range` of travel → curve
     exponent; triggers get their own dead zone.
   - `SettingsScreen` (`settings-screen.js`; start menu SETTINGS, pause menu, HUD button, O): tabs Driving (gearbox,
     assists: they left the start menu), Controller (steering smoothing, default OFF, the only place to change it;
     dead zone, full-lock range, response curve, trigger dead zone, live raw/shaped steering bars, reset), Keys,
     Graphics (mode, FPS counter), Sound (on/off, volume via a master gain), Tools. Built from the `TABS` table; main.js
     binds get/set/note/action. Prefs (`PREFS` in config.js: defaults + limits) saved in localStorage `gridline.prefs`;
     gearbox/assists stay in `game.setup` and apply to the player at once, mid-race too. Opening it mid-race pauses;
     closing returns to the menu it came from. The start menu shows a one-line summary of these choices.
   - Sound (2026-10-16, modern V6 hybrid, all synthesised, no files): `audio/audio-config.js` `SOUND` (every tunable),
     `audio/synth.js` (noise, filters, engine PeriodicWaves, one-shots, HRTF panners; everything takes a time `t`, so
     it renders offline too), `audio/engine-worklet.js` (2026-10-17, after the user said the oscillator engine sounded like an RC toy: a physical
     model on the audio thread: 6 cylinders' combustion pulses (fast rise, decay, combustion noise; per-cylinder spread
     and per-firing jitter → energy at every half order) into 3 exhaust waveguides whose resonances stay fixed while
     the rpm sweeps; Doppler time-scales it; loaded as a Blob module, `loadEngineWorklet(ctx)` before the engine),
     `audio/engine-voice.js` (the graph around it: tanh rasp, exhaust low-pass, limiter cut, airbox / turbo (spool + lift chirp) / ERS outputs,
     overrun pops; light voice for rivals), `audio/sound-engine.js` (buses engine/fx/ambience → compressor; `cabin` EQ
     = the mix: driver (cockpit camera: helmet + earplugs, lows up, highs −9 dB, airbox on, wind down) or tv; 4 rival
     voices on the nearest cars with HRTF, air absorption and Doppler f' = f(c + v_listener·n)/(c + v_source·n) from
     real velocities; tyres, kerb/grass/gravel, wind + dirty-air buffet, crowd at the grandstand, shift crack/blip/
     clunk, shift beep, impacts with metal ring + debris, pass-by whoosh), `audio/scenarios.js` (test scenes:
     Settings → Sound → Test sounds; `npm run sound-check -- dir` renders them offline in Electron to WAVs and checks
     levels + Doppler against the formula). `sound.js` = the live AudioContext + mute/volumes; `race-audio.js` builds
     the per-frame state (listener = camera, its velocity from motion; grid revs before the lights) and turns
     `proximity.js` close passes into whoosh + `CameraRig.shake`; dirty air → `CameraRig.buffet`.
     `SOUND` is live (SOUND_DEFAULTS = shipped values); `sound-studio.js` (Settings → Sound → Sound studio) = a test
     bench (manual rpm/throttle, rev sweep, gears; cockpit/outside; a rival passing at 100/200/300) + 56 sliders over
     SOUND paths, presets Default/Warm/Raw, export/import; saves the overrides (`soundOverrides`) in localStorage
     `gridline.sound`, applied at start. Voices pick edits up live (waves rebuilt on change, `engine.refresh()`).
     2026-10-17 user: first version "a bit harsh" → defaults warmer (less rasp/brightness, more bass; old = Raw preset).
     2026-10-17 user heard a high pitch they couldn't remove: the turbo whistle (sine up to 7.4 kHz) and ERS whine
     bypassed the cabin EQ. Now both go through it (turbo ≤ 5.2 kHz, quieter; ERS a pure sine), shaper oversampling
     4×, noise colour SOUND.noise.colour (0 white / 1 pink default / 2 brown; synth.js colour buffers, live swap;
     modulators always white), SOUND.layers on/off per layer (Studio + Settings → Sound → Noise).
     `npm run sound-check -- dir --race [--colour=n]` renders a real SIM race start from the cockpit with each layer
     off in turn and lists tonal peaks above 1.5 kHz (tools/soundlab/race.js): none since this fix. Dash (`dashGear` in main.js): gear and rpm
     from the car; rev lights from `CONFIG.revLights.from` (8500) to the auto upshift point (all lit = shift).
   - Assists OFF/LOW/MEDIUM/HIGH/CUSTOM (Settings → Driving, `game.setup.assists` → `assistsOf()` → `player.assists`; CUSTOM =
     steering help / stability / traction control / ABS each OFF/LOW/ON, ON = medium's strength, `game.setup.custom`;
     the start-menu summary flags reduced traction control: the user once wondered why the car spun at half throttle on OFF); start menu has Rivals
     ROOKIE/CLUB/PRO/LEGEND (`game.setup.ai` → `RACE_SETUP.aiLevels[].pace` → createRace aiPace; default pro;
     hidden for solo). `Sound.tyres`:
     band-passed noise squeal from slideF/slideR/lock/spin.
   - Gearbox: Settings → Driving AUTO / SEMI-AUTO / MANUAL (`game.setup.gearbox` → `setGearbox`: car.autoShift, car.autoDown = semi: player shifts up, the car's automatic downshift rule also runs). Shift: Q/E, pad LB/RB, and pad A/B (phone buttons
     1/2) = down/up while racing (A still confirms in menus). Paddles in auto mode show a one-time hint.
   - `slipstream-fx.js`: fuzzy band on the road behind each car ahead of the player (≤160 m), built from the car's
     trail + `SIM.wakeHalfWidth`, brighter for the wake the player is in (fainter since 2026-10-20). HUD `#slipTag` chip
     above the speedo. In a tow, GTA-like air streaks (2026-10-20, `STREAKS`): a pool of white additive line segments
     flowing back along the leader's trail past your car, alpha per vertex, count/brightness ∝ player.slip.
   - Tyre marks (2026-10-20): world.js racing line = `markStrip` (UV along the track, per-sample vertex alpha) with
     `tyreStreaks` canvas textures (many thin broken streaks on both wheel tracks; two layers, 23 / 37 m repeats; a
     heavier layer in braking zones), darker with corner curvature and braking. `tyre-marks.js` `createTyreMarks`:
     live marks from every car (sliding / locked fronts / spinning rears, ruts off track; colour per surface), one
     ring-buffer mesh of `MARKS.max` quads, cleared per race. Debug: `gridlineDebug.autopilot(skill)` lets the AI drive
     your car (screenshots), `playerState()`.
   - Quit asks first (2026-10-20): `#quitOv` "Quit the game?" (AppShell `askQuit`; Keep playing focused, Esc / pad A
     = stay, a click beside it = stay); Alt+F4 / window close: main.cjs `close` → `app:ask-quit` → the same question,
     a running race pauses behind it; `app:quit` sets `quitting` so the close goes through.
   - Controls round 2026-10-21 (user asked; full stop / reverse via brake + gas is ON HOLD at their request):
     look back = held R / pad right-stick click (RS) / phone REAR button (bound to RS; phone store v2 adds it to old
     profiles once): CameraRig `setLook(Input.look)`, `LOOK.back` = a rear camera over the nose looking back, snapped to
     and from (the car shows from outside meanwhile); pad right stick = look left / right (`LOOK.side` ~72°, cockpit
     turns the head, chase cameras swing round). Full-lock feedback: haptics.js `l` (held) + `ls` (the moment it gets
     there) at |steer| ≥ 0.98 → phone knock + light buzz (Feedback → Full lock), HUD steer bar red with an end marker,
     phone wheel red. "Are you there?" (`presence.js`, pure, tests/presence.test.js): the phone's own `a` (web
     engine/presence.ts: flat + still, or stiller than a hand in any position, for 10 s (a "dropped / thrown" check was
     removed: spinning the phone set it off); it then sends zeros + a and shows I'M HERE; Layout → Pause when put down),
     a pad with no change at all for 10 s, the driving controller gone
     1 s → `#awayOv`, race paused; back = the phone's I'M HERE / A / Enter / the controller returning → 3-2-1, then it
     runs. Pause on focus loss (pref pauseOnBlur). Rear-view mirror strip on the HUD (pref hudMirror, off by default;
     `hud-mirror.js`: render target from over the cockpit, drawn flipped into `#rearMirror`'s place via
     Display.drawInset; layout panel; radio moves under it). Handbrake (`HANDBRAKE` in tuning.js, `inp.hb`: Space, pad
     LS, phone: a button bound to Left stick click): rears locked, no drive, stability assist off meanwhile; own branch
     so sim-trace is identical without it.
   - `input-monitor.js` (I, start-menu TEST CONTROLS, pause menu): live inputs graph, controller reports/s via
     `Gamepad.timestamp`, stalls (pause with steering moving across it), pedal ramp time, advice.
   - Circuit switching (main.js `setTrack`, start-menu Circuit stepper + outline `drawOutline` + blurb; `game.setup.track`):
     tracks built on first use and cached; world disposed and rebuilt, minimap rebuilt, a finished race on the old
     circuit dropped. `createSlipstreamFx` reads the track from the race each frame.
   - `buildWorld(scene, track, drivers)` (everything in one group; `dispose()`): ground (noise grass texture in the
     theme's colours + mown stripes), road, rubbered racing line + skid marks in braking zones (transparent overlays),
     then from `track.runoff`: kerbs, sausage kerbs, turf, tarmac run-off, gravel, barriers (Armco rails + posts, tyre
     wall + red/white belt, TecPro red/blue blocks, concrete + debris fence (alpha texture)), gantry (posts at the
     walls), grandstand, pit lane + garages; `scenery.js` `buildScenery`: braking boards 300/200/100 m before every
     corner scrubbing > 20 m/s, marshal posts every 280 m, advert boards (`BRANDS`, invented), sponsor bridge on the
     straightest stretch, TV towers + grandstands at the biggest stops, and the theme (`THEMES` in config.js by
     `circuit.theme`: forest Elkmoor, downs Harrow, harbour Cobalt (sea + buildings), woods Marrow, moor Northfold
     (lakes, rocks)). Returns `applyProfile`, `setStartLights`. `npx electron desktop/main.cjs --track-shots=dir`
     renders every circuit from an aerial, the pits and braking into / beside the slowest corners
     (`window.gridlineDebug.view/corners`).
   - One-piece body (2026-10-19; user saw visual glitches on the car: the body was ~14 separate lofts pushed into each
     other, nearly touching surfaces z-fought and the joins were jagged): design shape `body` (`car-body.js`, part
     `body` in design-defaults) = survival cell + nose (`tub`), sidepods (`pods`, mirrored, each with an automatic
     fairing to the tub), engine cover, airbox as ONE watertight skin with a real recessed cockpit (`cockpit` {from, to,
     floor, side}: rounded opening, padded lip, body-colour side walls, dark floor/bulkhead), sidepod inlets and the
     airbox intake = dark forward faces at sharp steps, nose tip in the accent (`accentFrom`). Per station: union of
     superellipses on rays from the cell's centre line (smooth max), dense + refined, resampled, Taubin-smoothed
     (fillets), vertices spaced by length + curvature (`BEND`; without it the cover/airbox crease sawtoothed), stations
     next to a step take the neighbour's directions; creased normals (55°); face `role` attribute → mergeParts colour/
     finish (`BODY_ROLES`). Cached per design (~0.4 s to build in Node), ~31k triangles. Design v6 migrates saves
     (replaces the old body parts by name, keeps the rest). Components should end inside the body, not on top of it
     (an abrupt end = spikes). Proportions checked against the 2026 rules (wheelbase ≤ 3.4 m, cockpit ~0.52 m wide).
     Tests: tests/car-body.test.js (watertight, roles, open cockpit, migration). Showroom `?cam=ex,ey,ez,ax,ay,az,fov`
     = one close-up (`npm run car-shot -- out.png "cam=...&part=body"`).
   - Rear and floor (2026-10-19, design v7): body `keel` (under the tub, down into the floor plate) and taller
     sidepods reaching the floor (narrower at the bottom) so the body sits on the floor; floor loft continues into the
     diffuser kick-up (no separate box), diffuser fences + side walls under the ramp; rear wing main plane + flap
     between curved loft endplates (LED strips on the trailing edges), twin swan-neck pylons, two-element beam wing.
     (Skirts under the sidepods were tried: a "double sausage" from the side; dropped.) Moving parts: a part with
     `open` (degrees) is its own mesh, turned about its position by `open × car.aeroOpen` (front flaps 11 / 20°, rear
     main 4°, flap 24°); tweak panel "Opens °". v7 migration replaces every default-named part with the new defaults,
     keeping the player's own parts and steering wheel. Showroom `?aero=1` = straight mode.
   - `CarModels` (`car-models.js`; shapes in `car-shapes.js`, canvas textures in `car-textures.js`): F1-style body
     from design parts merged per car into one mesh with a geometry group per finish (paint = clearcoat + sky cube
     reflection, carbon = twill weave texture, rubber, metal, light, decal); shapes include `loft` (smooth body
     through cross-sections [x, y, halfW, halfH, roundness, z]), `wing` (cambered airfoil), `rod` (suspension),
     `decal` (race number, `DRIVERS[].number`). Wheels: lathe tyre with rounded shoulders + sidewall texture,
     rim + wheel cover. Brake lights (finish `light`: rain light + endplate strips) brighten with `car.brake`
     (fade ~0.1 s) with a rear-facing additive glow. Model API `sync(car, dt)`, `place`, `useCockpitView`,
     `setMaterials`, `setPedals(thr, brk)`. Cockpit view (player): own nose-to-bulkhead monocoque + open cockpit sides
     (parts with show: cockpit), and `driver-body.js` (lazy, cockpit view only): torso, arms solved by two-bone IK to
     the wheel grips every frame (follow the steering), legs to the pedals (right foot = throttle, left = brake).
     Dev tool: `npm run car-shot -- out.png [driver=MAR&brake=0&part=wing]` renders
     `tools/showroom/` (six views) offscreen via Electron + Vite.
   - Front wing (2026-10-19, design v9): `wing` parts take `stations` [[z, rise, chord ×, pitch°, sweep back], ...]
     (car-shapes.js `sweptWing`: the airfoil lofted through them with Catmull-Rom), so the main plane and both flaps are
     flat across the neutral middle under the nose and curl up / back / twist toward the endplates (1.8 m span, as the
     2026 rules); loft endplates rising behind the flaps and toed out, dark footplates, slim loft nose pylons. The flaps
     keep `open` (active aero). An endplate-top winglet was tried and dropped (it poked through the plate).
     Rear wing (design v10): main plane + flap with stations too: a shallow spoon in the middle, tips curling down and
     growing into the endplates; the beam wing elements bow up over the crash structure.
   - Working mirrors (2026-10-19, `mirrors.js`; user: "make the mirror actually work"): every design part named
     "mirror glass …" on the player's car gets a glass plane (facing the driver) showing a render target: a camera at the
     glass looks along the driver's eye→glass line reflected off the glass (eye = the cockpit camera's back/height, in
     every camera view), `MIRROR` fov 11°, picture flipped left-right (texture repeat −1). Rendered in renderFrame before
     the main render (`Display.renderTo`) only in cockpit view or with the camera within 18 m; Performance mode: half
     resolution, one mirror per frame. Rebuilt with the car design and on graphics-mode change. Showroom `?mirrors=1`
     adds red (left) / blue (right) markers behind the car. Tests: tests/mirrors.test.js.
   - Shadows (2026-10-20; user: "improve the shadow of the car and anything else that casts shadow"): Quality mode =
     sun shadow map (`GFX_PROFILES.quality.shadows` {size 4096, range 110 m}; display.js: PCF soft, a box around where the
     camera looks, snapped to whole texels, drawn once per frame, the mirrors reuse it; sun 44° up, hemisphere 0.68 / sun
     1.08); Performance mode none. `shadows.js`: `markWorldShadows` (everything solid receives, things > 0.3 m tall cast;
     also gives InstancedMesh geometry a bounding sphere around all instances: r128 culled them by the origin),
     `markShadows` for cars / driver (see-through meshes and the ghost car don't). Every car keeps a soft contact shadow
     texture underneath (car-models.js `contactShadow`: footprint, floor, four tyre patches), lighter with sun shadows on.
     Garage: the key light casts on the floor. Design v11: floor and diffuser parts finish `rubber` (gloss paint mirrored
     the sky: a white glow under the car).
   - `CameraRig` (reads `Design.data.cameras` live), `createMinimap` (cached track canvas, dots at 30 Hz),
     `Hud` (cached DOM writes), `Screens` (overlays + start-menu controls).
   - Design tools: `DESIGN_DEFAULTS` (cameras, car parts/wheels/steering wheel, HUD theme + layouts) → `Design`
     store (localStorage `gridline.design`, debounced save, `normalize` fills missing fields; bump `version` and
     migrate there if the format changes). `HudStyle` applies theme (CSS vars) + per-panel layout (anchor/x/y/
     scale/hidden; `all` plus optional per-camera overrides). `LayoutEditor` (L): drag/scroll panels.
     `TweakPanel` (T, or DESIGN button): sliders for every design value, add/duplicate/delete parts, freeze,
     export/import JSON. Car parts are data (box/sphere/cylinder/torus, colour role, show always/outside/
     cockpit/off); car meshes rebuild once per frame after edits. Steering wheel = one assembly: `steer` parts and
     `car.screen` are positioned relative to the wheel centre; `car.steering` = { pivot (centre in car space),
     rot [x,y,z]°, scale [x,y,z], lock° }. Model: root → mount (pivot/rot/scale) → steering mesh (turns with
     input) → screen (always fixed to the wheel). Panel shows wheel width/height in metres via
     `CarModels.measure` (natural size × scale). Design format v11; `migrate()` converts v1 (car-space steer
     parts), v2 (tilt/uniform scale/screen.steer) and v3/v4 (body parts and wheels replaced by the new defaults, the
     player's steering-wheel parts and settings kept; an untouched wheel x 0.45 moves to 0.18). Parts named "… R" get a mirrored "… L" twin (`withMirrors`).
     Shapes: box, rounded (extruded rounded rectangle, `radius`), sphere, cylinder, torus, loft, wing, rod, decal, body, tube (oval section along `path` [x, y, z, halfW?, halfH?], `section`, `up`); optional `finish`.
   - `WheelScreen`: canvas texture on the player's steering wheel (top rev lights, middle speed, bottom gear),
     placed by `car.screen` (pos/rot relative to the wheel, size in metres, show), redrawn ≤ 30 Hz only when visible and values change.
     Key handling ignores keystrokes while a tool input has focus.
   - `AppShell`: full screen (V, FULL SCREEN buttons) via the app bridge or the Fullscreen API; quit buttons.
   - Race setup (start screen): `game.setup` {cars 1–10, type, laps 1–99, minutes from RACE_SETUP.minutes},
     saved in localStorage `gridline.race`. `buildField(cars)` = fastest rivals + player ~78% back; car models
     are looked up by driver code (`modelOf`) and absent ones hidden. Pause menu "End race" freezes the field
     and shows results (`game.ended`). `watchRace` announces time-up and the final lap.
   - Game: `game` state object, phases menu → lights → race → done; `newRace`, `simStep` (fixed 120 Hz),
     `renderFrame` (interpolated `rx/rz/rh`), `monitorFps` (two slow 0.5 s windows < 52 fps → step down).

ERS deployment map (2026-10-25, chassis.js `c.deploy`, `ERS.map`, same for every car like a real ECU): no electrical power
within near 30 + far 150 × (1 − charge share) m of a braking zone (`track.BRK`); part throttle (< 0.95) charges from the
engine's spare power (`partKw` 200). A full battery would make ALIEN 3.5 s faster at Hautvale (69.5 → 66.0): the cars are
energy-starved, as the 2026 ones are; the map gained 0.9–1.5 s on the long circuits, lost 0.2–0.8 on Marrow / Cantera / Cobalt.
Garage saves before physics 2 with the old stock mass 800 kg load as stock (garage-store.js `OLD_STOCK`; the user's car
showed MODIFIED only because of it).

## Garage: car setup, open mods, livery (2026-10-19; user asked for a car setup screen plus a garage with a free 360°
## camera and open modification of looks and physics; chose "setup + open mods (flagged)" and "your car only")
- SIM: `spec.js` `carSpec(setup, mods)` → per-car numbers (grip, dfK, dragK, aeroFront, frontGrip, rearGrip,
  brakeBias, brakeSystem, power, mass, top/ratio per gear, modified); `STOCK` = the shared car, every AI car's
  `c.spec` (createCar); vehicle.js / chassis.js / driving.js read `c.spec` (functions take a spec, default STOCK).
  `SETUP` (tuning.js) = race setup, trade-offs only: wing 1–11 (lift +7 % / drag +4.5 % per step), aero balance
  40–50 % front, brake balance 51–63 % front, gearing 310–380 km/h top gear, mechanical balance ±5 (front × (1 +
  1.2 %·n), rear × (1 − 1.2 %·n)). `MODS` = open mods, no fairness: power, mass, grip, downforce, drag, brakes; any
  off default → `spec.modified`. Defaults compute every value with the same float operations (× 1 / + 0), so the
  stock car is bit-identical (sim-trace). `spec-stats.js` `specStats(spec)`: top speed, 0–100/200, steady corner speed
  at 30/80/200 m, braking 300→100, balance slow/fast (front grip per load / rear; the garage shows it relative to
  stock). Gearing has no clean acceleration effect in this engine model (uniform ratio scale): its job is matching
  the wing (low wing / slipstream hit the limiter on short gears). Tests: tests/spec.test.js.
- Game: `garage-store.js` (pure: `loadGarage` → { livery { color, accent, rims, number, finish gloss/metallic/satin/
  matte }, setup, mods }, `playerDriver(g)` (the player's DRIVERS entry in the livery: used for the race field, so
  tower / minimap / results show it), `playerSpec(g)`, lap records `loadRecords` / `recordLap` per circuit, stock and
  modified apart), localStorage `gridline.garage` / `gridline.records`. `garage.js` (`Garage`: own Three.js studio scene
  rendered with `Display.renderWith` instead of the race scene while open; a separate car model; tabs Look / Setup /
  Open mods with live stats vs stock, presets, double-click a slider = stock; view buttons 3/4 FRONT SIDE REAR TOP,
  STILL by default, TURNING = auto-turn after 4 s idle), `orbit-camera.js` (pure state + `attachOrbit`: drag = turn, the car
  following the finger (2026-10-20: it was inverted; tested against a Three.js camera's screen-right) (yaw unlimited, pitch to just
  above the floor .. top), wheel / pinch = zoom 2.2–16 m, right / shift drag or two fingers = pan, arrow keys).
  CarModels: `setLivery(l)` (colours, number decal, finish material per car in Quality mode, rim colour role 'rim'),
  `object` = root. Start menu GARAGE button (menu only); setup + mods apply at newRace (`player.spec`), looks at once.
  Results show MODIFIED, the start menu summary "car MODIFIED" / "custom car setup", the circuit line your records,
  a new valid-lap record toasts. The design tools (button in Look) still edit every car's shape. Smoke test: garage
  screenshots `out-garage*.png` (mouse drag, paint, Setup stats, a mod → MODIFIED → reset).

## More car setup (2026-11-02; user: "tyre pressure, wing size, suspension, brake bias and migration, differential …";
## agreed: all of them, one group at a time, measured; the garage's Setup tab = their pick B of three canvas mock-ups)
- Garage Setup in groups (garage.js `SETUP_UI` [id, label, items]: a chip per group, one group shown; each item: name (+ NEW),
  value, − slider +, what the change does (`lo` / `hi`, "Stock" at the default), double-click = stock; "n changed from
  stock" + ALL STOCK; LOW / HIGH DOWNFORCE on Aero). Groups now: Aero, Brakes, Differential, Tyres, Suspension, Dampers, Gearbox.
- Brakes (done 2026-11-02): `SETUP.migration` 0–10 % (default 5 = the old fixed CHASSIS.brakeMigration; spec.brakeMigration)
  and `SETUP.engineBrake` 1–11 (spec.engineBrake = 1 + 0.15·steps: × the engine braking and the lift-off MGU-K harvest).
  Engine braking now goes through the rear tyres for every car (vehicle.js drivetrain `rear` = engine braking + coast
  harvest, chassis.js rearLong; was a drag on the whole car): a lift at the limit uses rear grip. Measured: AI laps
  −0.03 s, the battery a little fuller; on a 160 km/h skidpad lifting at the limit stock 1.3°, engine braking 11 → 11.5°;
  1.5 s lift from 300: 32 / 40 / 48 km/h lost at 1 / 6 / 11; trail braking on a 53 % balance: migration 0 spins (19.5°),
  5 % 0.8°, 10 % 0.5° (more front locking). tests/chassis.test.js. Physics version not bumped.
- Differential (done 2026-11-02): `SETUP.diffEntry / diffMid / diffExit` 1–11 (spec.diff = lock vs stock per phase, −1 … +1;
  phase: brake > 0.05 entry, throttle > 0.05 exit, else mid). `DIFF` in tuning.js; a change from the stock car (whose
  handling already has a diff in it): 6 / 6 / 6 = nothing changes (sim-trace identical, the AI unchanged). chassis.js: a
  yaw moment against the rotation ∝ lock × `yaw` 0.12 × the rear's lengthways grip × half the track, full once the rear
  wheels turn `slip` 0.6 m/s apart (open side × `open` 0.35: an open diff frees the car, it doesn't spin it); on the
  throttle a more open diff caps the drive at what the unloaded inside wheel holds (axle `driveK`) and that wheel's share of
  the cornering goes (`inner`). Measured (assists off): coasting at 130 km/h, steer 0.35: open 17° drift / 76° turned,
  stock 4.7° / 65°, locked 0.7° / 59°; out of an 80 km/h corner at 40 % throttle: open slides 45°, stock and locked hold;
  with traction control 2 s at full throttle: open 120, stock 148, locked 151 km/h. Entry: small (only the engine braking
  goes through the diff). tests/chassis.test.js.
- Tyre pressures (done 2026-11-02): `SETUP.pressF` 20–26 / `pressR` 18–24 psi (stock 23 / 21 = nothing changes, sim-trace
  identical); `PRESSURE` in tuning.js, spec.js `pressure(dp)`: grip × (1 − 0.006·dp − 0.01·(under 2 psi below stock)²)
  (frontGrip / rearGrip; the most at ~2.3 psi under), peak slip angle × (1 − 0.04·dp) (spec.peakF / peakR, chassis.js
  in place of CH.peakSlip / rearPeakSlip), flexing heat × (1 − 0.12·dp) (spec.flex → stepTyreTemps). Measured: steady
  150 km/h grip 2.71 / 2.68 / 2.64 g at 20/18, 23/21, 26/24 psi; VOS at Harrow (tyre temperatures on) cores at lap 4
  117 / 105 / 93 °C, laps after the first equal low vs stock (faster warm-up, then too hot), high +0.25 s.
  tests/tyre-temp.test.js.
- Suspension (done 2026-11-02): `SETUP` springF / springR, arbF / arbR (1–11; the old one `mech` → arbF 6 − mech, arbR
  6 + mech in spec.js validSetup), rideF 20–40 / rideR 50–90 mm, camberF / camberR °, toeF / toeR ° (+ = in). `SUSPENSION`
  in tuning.js; spec.susp = null when all stock (chassis.js skips it: sim-trace identical, the AI). rollFront = 0.5 + 0.03 ×
  (arbF − arbR) / 2 + 0.015 × (springF − springR) / 2. chassis.js `suspAero`: each end sinks by its load beyond rest
  (downforce, dive, dips) / spring rate (stock kF 495, kR 266 N/mm: floor ~12 / 29 mm at 300 km/h), compared with the stock
  car in the same spot: downforce + 0.5 % per mm lower (mean), a floor under 4 mm stalls (−4 %/mm, ≤ 40 %), below 0 the
  plank takes that end's grip (−2 %/mm, ≥ 60 %); front share + 0.12 % per mm of rake over stock; kerb grip loss × (1 + 0.6 ×
  spring stiffness + 0.04 per mm lower). Camber: cornering × (1 + 0.02·x − 0.05·(x − 0.7)²), lengthways × (1 − 0.025·x)
  (axle `longK`). Toe: front toe-out × small steering angles, rear toe-in damps the yaw, toe off stock + 3 % drag per °.
  Measured: camber −3.8 / −2.5: grip 2.68 → 2.72 g at 150 km/h, braking 250 → 80 +1.3 m; front toe −0.2°: +12 % yaw rate
  at a small steer; VOS laps 22 / 58 mm on stock springs −0.1 s (Harrow, Hautvale), 20 / 50 on the softest springs +14 s
  at Harrow (floor on the road). The garage's stats card shows the springs / bars' balance only. tests/chassis.test.js.
- Dampers (done 2026-11-06): `SETUP` bumpF / bumpR / reboundF / reboundR 1–11 (stock 6 = spec.damp null: sim-trace identical,
  the AI). `DAMPER` in tuning.js: chassis.js `dampRoll` = the body's roll as a spring + damper (3.5 Hz, stock ζ 0.7; ζ × the
  mean damping), run on these dampers and on the stock ones, only the difference added to each axle's sideways transfer
  (the springs' part by rollFront, the dampers' part (2ζ/ω × rate) split by each axle's bump + rebound); `dampPitch` the
  same for the lengthways transfer (4 Hz; nose down = front bump + rear rebound, up = front rebound + rear bump) → the
  floor's height in suspAero (against the stock car's: dFs / dRs; STOCK_SUSP when the springs are stock), plank grip;
  kerbs: the grip loss × (1 + 0.5 × bump steps / 5), lingering `linger` 0.04 s per rebound step over stock (car `damp`).
  Measured: a flick at 150 km/h (steer ±0.5) drifts 1.20° stock, 1.06° front stiff / rear soft, 2.65° rear stiff; steady
  grip and AI laps unchanged (±0.01 s); at the limit on a kerb 2.50 g stock, 2.59 bump 1, 2.41 bump 11; 0.1 s after it
  2.66 stock, 2.52 rebound 11; 300 → 80 km/h at 22 / 58 mm: 102.7 m soft front bump + rear rebound, 102.1 stiff (stock
  ride: no difference). Not modelled: heave (downforce over seconds), fast / slow damping, wheel hop and bumpy roads (the
  roads are smooth: soft dampers lose no grip there). tests/chassis.test.js.

## Car classes (2026-11-06; user: other car types later, "from formula E to karts", one physics for all)
- Plan: docs/car-classes-plan.md (step 1 = the 2026 F1 as the first class, no physics change, 7 stages, sim-trace
  identical at each). Stage 1 done: the car's tables (HITBOX, CAR, SETUP, DIFF, PRESSURE, SUSPENSION, DAMPER, MODS,
  HANDBRAKE, CHASSIS, ACTIVE_AERO, OVERTAKE, ERS, ECU, WEAR, TYRE_TEMP, COMPOUNDS) live in `src/sim/classes/f1-2026.js`
  (`F1_2026` = one key per table: car, chassis, ers …), re-exported by tuning.js under their old names until every module
  reads the car's class. tools/sim-version.mjs hashes sub-folders of src/sim too.
- Stage 2 done: `classes/index.js` CLASSES / DEFAULT_CLASS / `classOf(id)` (null if unknown); spec.js `carSpec(setup, mods,
  cls = F1_2026)`, `validSetup` / `validMods` / `isModified` / `defaults` take the class, `spec.cls`, `stockOf(cls)` (cached:
  STOCK = stockOf(F1_2026)); `createRace({ carClass })` (default F1; race.carClass, every car on its class's stock spec,
  hitbox default = the class's); replays record `race.carClass` (id; missing = 'f1', unknown = refused).
  tests/car-classes.test.js.
- Stage 3 done: the per-car physics reads the car's class (c.spec.cls / s.cls; race.carClass for race-wide wear):
  collide.js (yaw inertia, hitbox), tyre-temp.js (the tyre set carries its class's table: `T.tt`; tyreSet(t, compound,
  cls)), pit.js (wear, compounds), ecu.js, active-aero.js's updateActiveAero, car.js (battery, ECU), vehicle.js (tyres,
  brakes, engine, gearbox, ERS), spec-stats.js, elevation.js, driving.js (calm steering, dirty air, pedal map, compounds),
  chassis.js (`chassisOf(cls)`: the class's tables + derived constants, made once per class, passed to the helpers).
  ~2–3 % slower in sim-trace.
- Stage 4 done: the AI's car side moved from tuning.js AI to the class (`AI_CAR` = F1_2026.ai: grip / brake margins, feel,
  ALIEN pace / paceOff, `lines` {racing, alien} = racing-lines.js); racecraft, mistakes, traits and the line-shaping
  numbers (lineMargin, lineEdge, alien.lineEdge …) stay in AI. `ai-profile.js` (moved out of track.js): buildAiProfile(shape,
  cls), `aiOf(track, cls)` = the track itself for the F1, else the class's RO / LK / VP / APEX / BRK / alien made once per
  track × class; driveAI, the deployment map (chassis.js), ecu.js brakeAhead, aiAeroPlan(track, alien, cls) use it. The
  aero zones and the sectors stay the circuit's, made with the F1 for every class (explicit F1_2026 in active-aero.js /
  sectors.js).
- Stage 5 done: tuning.js no longer exports any car table (only the world's and the AI's racecraft); index.js passes the
  F1's tables on to the game under their old names (SIM.CHASSIS …, from classes/f1-2026.js) until stage 6; tools /
  tests import them from the class file. MODS.mass.def = CAR.mass (was a literal 770). tests/car-classes.test.js: a guard
  (no src/sim module but index.js imports a car table; tuning.js has none) and a throwaway F1 +100 kg / 1.4 m track
  class (its AI laps slower; the F1 raced before and after it identical to the bit).
- Stage 6 done: the game asks the car class. `src/game/car-class.js` playerClass() (the F1 until a picker exists),
  classById(id); garage-store.js `garageClass(g)` (g.carClass, saved from stage 7) for validSetup / validMods / carSpec;
  garage.js (setup ranges, compounds, tyre life, mods, stock stats per class), describeSetup, settings-screen.js (wear
  notes), starting-grid.js (lap tyres), car-models.js hitbox (the 2026 car = the class's), ai-ghosts.js (the rivals' race
  and cache key in your class); in a race the car's own (c.spec.cls): HUD battery / ECU map, the pit box's compounds, ECU
  map steps, the phone dash, `SIM.vehicleInfo(cls)` for the dash's rev lights and race-audio.js. main.js gives the race
  carClass. leaderboard verify.js checks the replay's class (missing = the F1; unknown refused; mods and compounds of it).
  index.js still exports SIM.CHASSIS … (tests, tools); a test keeps src/game and leaderboard/lib off them.
- Stage 7 done (step 1 complete): saved data names the car class, the F1's keys unchanged (nothing to convert). aero-zones.js
  `lapClass(modified, zones, car = 'f1')` (another class: 'kart/stock@…'; LAP_CLASS accepts the prefix) → records
  (recordLap … car), ghosts (a ghost's `car`, missing = the F1, unknown refused; ghostOf / dropGhost car = playerClass().id),
  sector bests (bestsFor … car); boards `physics:[car:]circuit:aero` (online.js boardOf, verify.js boardKey; API board /
  ghost take &car=, default f1); the garage saves `carClass` (unknown = the F1). car-class.js holds the player's class
  (setPlayerClass from the garage at start). src/sim unchanged in this stage (SIM_VERSION the same); the leaderboard's
  server code changed (verify, API).

## Formula E (car classes step 2, 2026-11-07; user: "start the formula E step"; picked Gen3 Evo, a whole-race energy
## budget, physics first: picker mock-ups and a 3D model after)
- Plan + figures + sources: docs/formula-e-plan.md (7 stages). Class `src/sim/classes/fe-gen3evo.js` FE_GEN3_EVO (id
  'fe', `ranked: false`: verify.js refuses its laps "not on the leaderboard yet"), built on the F1 class.
- Stage 1 done: `car.motor` {race 300 / attack 350 kW, torque 540 Nm, maxRpm 20000, efficiency 0.93} → vehicle.js
  `electricDrive` (one gear, the drive drawn from the battery c.soc = ers.store 38.5 kWh, c.ersKw its flow; the F1 has
  `motor: null`, its hybrid branch untouched); an `engine` shim (idle 0, redline = maxRpm, pedalMap, no engine braking),
  gearbox top [0, 322]; mass 840, grip 1.55 (1.45 gave 0–60 mph 3.4 s), liftArea 1.6, dragArea 0.73, wheelbase 2.97,
  track 1.5, frontWeight 0.43; setup gearing 290–350 (stock 322), mass mod 840, no fuel, active aero does nothing.
  `npm run car-bench -- --class=fe` (REAL_FE: top 294 km/h, 0–60 mph 3.01 s RWD, 1.59 / 1.78 / 2.22 g, downforce = weight
  at 334 km/h); tests/realism.test.js. AI solo (VOS): clean on every circuit tried, 20–28 % slower than the F1 (Elkmoor
  50.0, Harrow 77.4, Cobalt 80.5, Marrow 62.0, Hautvale 89.8 s), ~1.1 kWh/km with no regen yet. Still the F1's: brakes,
  hitbox, AI lines / paces, engine sound (a V6 at 20 000 rpm).
- Stage 2 done: brakes = regeneration. `motor.regen` {front 250, rear 350 kW, efficiency 0.9, minSpeed 5, coast 120 kW /
  coastMax 1.0}: vehicle.js `regenRear(v, s)` = the rear's only brake (P / v, the motor's torque at low speed; no rear
  hydraulics), `regenBrake(limit, v, s)` = a braking limit with the rear's share capped by it (brakeLimit, elevation.js
  brakeLimitAt, ai-profile.js ALIEN profile: the AI plans the weaker rear); chassis.js rearBrake = min(brake × (1 − bias),
  regenRear) (the F1: brake × (1 − bias), the same floats), the battery charged with the front's braking up to 250 kW and
  all the rear's, × 0.9, up to `ers.capacity` (47 kWh pack); lift-off regen only off both pedals (electricDrive `rear`).
  brakeFull 23 / brakeSystem 35. Measured: 280 → 80 km/h 158 m with ABS, peak 2.03 g (the rear 0.61 of 1.96 g at
  250 km/h, its whole share at 100), regen ≤ 540 kW, ~0.4 kWh back per stop from 280; AI laps clean with and without
  assists, net energy per lap 31–49 % lower (the real cars: ~40 % of race energy from regen).
- Stage 3 done: the race's energy (`energy.js`). `lapEnergy(track, cls)` = a measured flat-out flying lap of the fastest AI
  driver (cached per track × class; a point-mass formula was ±10 % per circuit: Cobalt asked an 18 % saving and ran dry);
  createRace `setupEnergy` (option `energy: false` = none, for that measuring race): race.energy {lap, perLap, total} =
  laps (timed: duration / lap time + 1) × lap × `energy.budget` 0.93, every car's c.soc = it; unlimited (time trials) =
  a lap's allowance afresh at each crossing (updateLap → `energyAtLine`). The saving c.save (per lap: + savePerLap 1.5 ×
  the share of a lap's energy over the allowance left per lap, `reserve` 3 % kept): first c.powerK down to 0.7 (vehicle.js
  electricDrive: the AI always, the player with the ECU on AUTO), then c.liftM up to 250 m (driveAI coasts before
  BRK when faster than 25 m/s). Measured: 20 % less power saved 13–18 % of a lap's energy for 0.9–2.2 s, lifting 100–250 m
  10–13 % for 2.5–6.3 s, hence power first. 8-lap solo races on all nine circuits: finish with 3.0 % left at 82–88 %
  power, 1–3 % slower than flat out. HUD: Fuel row = "Energy" (kWh · laps it lasts), the battery gauge = of the
  allowance (SIM.batteryFull), the ECU line = POWER n % · A / LIFT (SIM.liftNow). tests/energy.test.js.
- Stage 4 done: attack mode + the AWD start (`attack.js`, class `attack`; the F1's null). createRace `setupAttack`: with
  race.overtake (game: raceAero(s, cls) = the Overtake setting, with or without active aero) in lap / timed races
  race.attack {zone, seconds} = `share` 8/45 of the race (laps × lapEnergy's lap time) / `uses` 2; time trials none.
  `attackZone(track, cls)` = the outside of the apex of a slow corner (minV–maxV on the class's line, the line within
  `inside` of its edge, `clear` 250 m from the line and the pit roads), loops at the apex ± 12 m crossed ≥ 0.3 × HW past the
  middle on that side. Car attackUses / attackArmed / attackLoop / attackLeft / attackOn / attackLap, awd = attackOn ||
  awdStart (from the grid until 100 km/h). vehicle.js electricDrive: attack kW (no saving cut), + motor.frontTorque with
  AWD, returns `front` (front motor's most: frontKw 250 / frontTorque) + `rearMax`; chassis.js splits the drive by axle
  load (`fD`, traction control on the front too; the F1: d.front 0, untouched floats). AI: arms once a lap `ai.decide`
  300 m before the zone from lap 2 when nobody within 1.5 s behind or ≤ 1.5 × uses + 1 laps left; aims zone.lat + 2 m from
  180 m before (over a pass), its profile capped at 0.92 × the line's apex speed through the zone + 30 m (at the line's
  speed it slid off Hautvale's). Player: BUTTON = X arms / disarms, AUTO = the AI's rule (you still drive through). EV
  ATTACK / ATTACK_ARMED / ATTACK_MISSED (radio, toasts); HUD boost chip ATTACK × n / ARMED · ZONE / ATTACK m:ss · AWD.
  Measured: the zone costs 0.6–1.5 s (Hautvale 0.6, Marrow 1.5); 9-car 6-lap races take both everywhere, contacts as
  without (Saltcross ~1400 in either: the F1's racecraft on this car, stage 6); car-bench t60 2.08 s AWD (REAL_FE 1.8–2.3),
  t60rwd 3.01. tests/attack.test.js. Not done: the zone on the minimap / in the world, the split choice (2+6 …).
- Stage 5 done: the tyres. Class `tyreTemp` = the F1's with blanket = air (25 °C: no blankets; start and every stop),
  window 55–100 (~; on the F1's heat model VOS settles at 75–100 °C), cold loss 0.15 / scale 40, fronts 0.9 of a rear;
  `compounds` = one, under the 'medium' key (strategies, pit box, HUD badge work; other names fall back to it in
  fitTyres); wear: tyres 4× the F1's laps (normal 40), drop 0.1. Game: garage.js Tyres tab lists the class's compounds
  (CLASS_COMPOUND_UI: FE medium = ALL-WEATHER), radio SAY.coldTyresAir at lights out. Measured (VOS solo, tyre temps on):
  lap 1 +1.4–2.3 s from cold, lap 2 +0.5–1, equal from lap 3–4 (coldest tyre ~44–57 °C after lap 3 on Cantera / Harrow:
  grip ≥ 0.965); without assists clean on all nine circuits; 10 laps of normal wear < 35 %, no tyre stop.
  tests/fe-tyres.test.js. Not done: the pause menu's pit box names it MEDIUM.
- Stage 6 done: the AI. tools/lap-optimum.mjs `--class=<id>` (the class's car; electric: the motor's force, the rear
  braking regenBrake; lines to `src/sim/racing-lines-<id>.js`) → racing-lines-fe.js (margins as the F1's: 2.2 racing,
  ALIEN 0.8, Cobalt / Saltcross 1.5); FE ai = the F1's + lines, `alien` paces (5-lap race with energy and attack mode, the
  most that stays clean: pace default 1.06, paceOff 1.04, see the class), and class switches (the F1's keep the old
  behaviour: sim-trace identical): `defendBelow` (FE 150 km/h: defending into fast corners ran it wide on lap 1),
  `offRoad` (driving.js offLine: an off-line car's speed from the road's own curve at its offset, T.K: passing round the
  outside of a corner whose line sweeps across ran wide; the old rule assumes a path parallel to the line), `mistakeK`
  (FE 0.5), `alienHold` (ALIEN without ABS plans with feelBrakeNow). The ALIEN's own pedals take the attack zone's cap
  (vp2). energy.js lapEnergy(track, cls, alien): the allowance from a flat-out lap at the race's level (race.aiAlien:
  the ALIEN's; else LEGEND's: from LEGEND's an ALIEN race ran short, from the ALIEN's for all LEGEND out-raced it); no
  pre-saving before a car's own lap is measured. Measured: LEGEND solo ~1.6–6.8 % off the lap model (the F1 2.5–4.5 %);
  ALIEN ≈ the model; 9-car 5-lap races × 3 seeds: walls 0, spins 0, cuts 7 (F1 17), hard contacts 158 (108: Elkmoor,
  Cantera lap-1 packs), passes 360 (258); zone detours 0.9–2.0 s. tests/fe-ai.test.js. Open: ALIEN without assists at
  Cobalt (0.96: into the attack zone at a hairpin, braking + turning late) and Cantera (0.96: the corkscrew crest) is
  slower than LEGEND there.
- Stage 7 done (step 2 complete): `gridlineDebug.carClass(id)` (main.js: game.garage's class in memory only, never saved;
  setup / mods at the old class's defaults → the new class's; setPlayerClass; from the next race), `raceClass()`,
  `attack(s)` (attack mode on now, taints the replay). Smoke `GRIDLINE_SMOKE_CLASS=fe`: switches after the garage
  checks, so the race, qualifying, time trial etc. run in Formula E; out-class-hud.png (Energy row, ATTACK × 2), after the
  replay check (same: an FE race replays bit for bit) out-class-attack.png (ATTACK m:ss · AWD); check-smoke.mjs checks
  them and the time-trial ghost list (stock, ALIEN 1:1x). Fixed: unlimited races (time trials, AI ghost laps) give each
  lap ENERGY.trial 1.25 × a flat-out lap (on 0.93 the car emptied the battery near the end of every lap: the clipped
  measurement hid it); ai-ghosts.js AI_GHOSTS.coldLaps 2 more laps for a class without blankets (with tyre temps on);
  the pause pit box names compounds by garage.js compoundLabel (FE: ALL-WEATHER). Next (after step 2): the class picker
  (canvas mock-ups first), the Formula E 3D model and EV sound, its invented name, attack mode on the phone wheel.
- Class picker (2026-11-08; the user picked C + D of four layouts on the claude.ai canvas "Gridline GP class picker"):
  menu names GP HYBRID (f1) / GP ELECTRIC (fe) (car-class.js CLASS_UI: name, tag, plan-view icon, blurb, word facts;
  `classRows(cls)` = the 12 comparison rows, numbers from SIM specStats of the stock car). Race weekend has five steps,
  CAR first (start-menu.js drawCars: the cars as a list, the picked car's numbers in a box without lines, COMPARE = every
  car side by side, the picked column highlighted; the Overtake rule reads "Attack mode" for a class with one); the time
  trial page a Car row (`#trialCar`); the garage opens on a Car tab (a card per class: four numbers, setup changes /
  MODIFIED, YOUR CAR). main.js `pickClass(id)` (menu only; also gridlineDebug.carClass): garage-store.js `switchClass`
  keeps each class's own setup / mods / tyres (`garage.cars[id]`, saved; the livery is shared), setPlayerClass, the
  qualified grid dropped, the menu lines redrawn (records, ghosts, rivals' times follow the class). spec-stats.js gives
  an electric car its numbers (they were null: powerK) with the AWD start. The electric car still shows the hybrid's 3D
  model and sound. Smoke: out-menu-car.png (COMPARE on; GRIDLINE_SMOKE_CLASS picks the car in the CAR step), the garage
  shot on its Car tab.
- The electric car's 3D model (2026-11-10; user picked "Formula E [Jaguar I Type-4]" by 3dblenderlol, CC-BY, from the
  model shortlist artifact; the CLeN Nissan Gen2 lowpoly kept as a fallback in ~/Downloads/fe-nissan-gen2): tools/blender/
  fe.py (`run.sh fe stage=build [preview=dir]`; stage=probe / mats list the download's parts and materials) →
  src/game/models/fe.glb (52k triangles, 3.2 MB). Scale 2.97 / 3.25 = the class's wheelbase (width 1.74 m), parts mapped
  to the roles by their material (MAT_ROLE / OBJ_ROLE; logos and the model's steering wheel dropped), welded before
  cutting down (the parts are loose triangles), wheels = tyre (rubber past 0.70 of the radius, metal inside) + brake disc
  and caliper; fw_main_l / _r, mirror_glass_l / _r, rain_light; no movers (no active aero on the class). `driver_at` =
  the F1's driver (driver.glb) moved into this cockpit (its wheel 0.14 m back, 2 cm lower); eye, steer, grips moved alike.
  Game: models.js Models.fe; car-models.js templateOf() = the class's model (Blender kind only), classChanged() swaps
  every car (main.js after setPlayerClass); car-glb.js seatDriver(at). tests/models.test.js "fe.glb". Its hitbox (FE class
  `hitbox`, 2026-11-10): measured from fe.glb, 4.55 × 1.74 m (front wing, front over the wheels, tyres, sidepods to the
  rear fenders, rear = ramp); 4 races × Harrow / Elkmoor / Cantera vs the F1's: hard contacts 125 → 56, walls 36 → 4,
  airborne steps 1651 → 646.
- The Nissan Gen2 lowpoly in its place (2026-11-16; user: the Jaguar build "going in the wrong direction", "an easier 3d
  model"): "Formula E Nissan Gen2 2019/2020 Lowpoly" by CLeN (CC-BY, ~/Downloads/fe-nissan-gen2) → `tools/blender/fe_nissan.py`
  (`run.sh fe_nissan out=src/game/models/fe.glb stage=build [steer=x,y] [preview=dir]`; fe.py = the Jaguar build, kept):
  13k triangles in 7 clean parts (UpperBody, LowerBody, Tyre / Tyre001 = an axle's two wheels, RayonFront / RayonBack = the
  suspension arms, Mirrors = camera pod + mirrors), no cutting down; wheelbase 3.354 → 2.97 m, across 2.153 → 1.80 m (it is
  wider than the real car for its wheelbase); every tyre put on the ground (the rears floated 1.3 cm). Roles: its texture's
  glow picks the rain light (red) and the halo LEDs (cyan); its red livery is a real team's (asymmetric), so the accent is
  the wings (front wing + endplates, rear wing), the floor carbon, the mirrors' back faces the glass; UVs dropped. Cockpit:
  steer (0.40, 0.56). FE class hitbox re-measured (4.96 × 1.80 m), livery.js MODELS.fe zones re-measured (the nose zone takes
  the front wheels' fenders). SIM_VERSION changed (the hitbox; F1 sim-trace identical).
- The halo's attack-mode LEDs (2026-11-10; the real Gen2 cars light the halo blue): fe.py splits the halo's upward faces
  (normal z > LED_UP 0.55) into `halo_led`, role `halo`; car-glb.js HALO: a per-car basic material, off ≈ carbon, up to
  attack mode's purple 0xa46bff (the HUD chip's; the user's pick over the real cars' blue) while car.attackOn (rise 10 / fall 5 per s). Seen from outside (the cockpit sees the halo's dark underside).
  Smoke (GRIDLINE_SMOKE_CAR=2026, FE): out-class-halo.png from the chase camera, the LED purple's pixels over the car, HUD hidden
  (its chip is that purple; check > 10); gridlineDebug.carKind().
- Its sound (2026-11-10): audio/motor-voice.js (the engine voice's interface: update / configure / stop, outputs intake
  (empty) / turbo (inverter) / ers (gear mesh)), SOUND.motor in audio-config.js: a PeriodicWave of the motor's orders
  (rpm / 60 × order 4 = the main whine, ~1.05 kHz at 280 km/h) + a detuned twin, low-pass by load, loud driving and
  regenerating (brk × speed), quiet coasting, silent standing; gear mesh × 11.5, inverter 7.6 kHz. The sound engine keeps a
  V6 and a motor voice for the player and each rival slot, state.electric picks (race-audio.js: car.motor; no grid revs,
  limiter or shift beep). Scenes feAccel / feRegen / fePass (sound-check prints `whine`: the strongest tone vs the motor's;
  Doppler on fePass matches the formula). ~5 dB under the V6 in the cockpit, a pass-by ~10 dB under.
- The phone wheel follows it (2026-11-10, the user's pick of the canvas mock-ups): main.js dash adds `c` (car-class.js
  phoneCar: 'electric' for a class with car.motor, 'kart' for car.kind 'kart', else 'hybrid') and for an electric car
  `phoneElectric` w power % (0 lifting), j kWh × 10, x laps it lasts × 10, a attack 0..3, u uses, o seconds; the game's
  phone designer sends `car` so a layout made there lands on that car's. Phone side: phone-wheel/CLAUDE.md. Other downloads parked for
  later classes: ~/Downloads/kart-modular, kart-f9, f2-concept, sanremo-70 (all CC-BY).

## Tyre lag and lock-ups that build up (2026-11-09; user: "part 2 building the tyres", after comparing with
## github.com/AgentiLoop/F1 and github.com/KhazP/librecorsa)
- Relaxation length `CHASSIS.relax` 0.12 m (chassis.js: each axle's slip angle follows the kinematic one over that
  much travel, exactly; car relaxF / relaxR, reset in the kinematic / air / beached branches; null = off). LibreCorsa's F1
  tyre 0.12 (assumed), its GT3 0.10 (AC data); AgentiLoop 0.45. Measured: no change at F1 speeds (yaw rise 25 ms at
  250–300 km/h with or without, even 0.45 m), AI laps ±0.1 s: the first game's "progressive" feel was its steering limit,
  a road-wheel rate limit and heavier yaw inertia, not tyre lag.
- Lock-ups build up `CHASSIS.lock` {peak 0.12, fall 0.4, mass 60, rearMass 15}: without ABS a braking axle's slip ratio
  (car frontLock / rearLock 0..1) rises with the brake beyond the grip through the wheels' inertia (`lockStep`; rear = the
  drivetrain too) and falls back once the tyres give more; force full to `peak`, down to slideLong by `fall`, cornering to
  lockLateral; c.lockF / lockR only past the peak. ABS never passes the limit: unchanged. Front-only spun trail braking
  (the rears still locked at once: 36° at 200 km/h, 30 % pedal + tilt), hence both axles; rearMass 25 stayed locked.
  Measured (no ABS): 300 km/h 80 % pedal locks after 367 ms (was 8), full pedal 50 ms; 300 → 80 km/h at full pedal 114 m
  (was 119); trail-braking ≤ 2.5°; brake migration now decides whether the rears lock (0 %: 0.28 s, 5 %: none), a 4–5°
  twitch at worst, not a spin (the migration test and the garage text say so).
- AI without ABS (driving.js feelPedals): feels the fronts locking past `ai.feel.lockAt` 1.0 × the peak slip; while they
  are locked, off the pedal until they roll (a light pedal kept a cornering wheel locked: the ALIEN on cold tyres at
  Elkmoor). Fixed on the way: the throttle's rise limit compared the pedal with a torque request (it compounded: 0.23 →
  0.76 in 30 ms; Formula E LEGEND spun out of a Marrow hairpin). Formula E ALIEN paceOff northfold 1.10, harrow 1.04.
  Known: without ABS Formula E rivals are 0.4–1 s a lap slower on slow circuits (the old AI locked its fronts 5–6 s a race
  and its lock-ups offset its over-braking; now it drives what it plans: hairpin entries a few km/h slow); F1 ±0.3 s.

## Steering assist for phones and pads (2026-11-09; user found their old phone wheel felt better in two other browser
## games, github.com/AgentiLoop/F1 and github.com/KhazP/librecorsa: both limit a pad's steering at speed)
- SIM `steer-assist.js` (adapted from LibreCorsa's steering-assist.ts ← AC Advanced Gamepad Assist, MIT: CREDITS.md):
  drivePlayer, analog input with `inp.padAssist` = a `STEER_ASSIST` preset (loose / balanced / stable; tuning.js) in place
  of calm + speed-sensitive steering: full tilt = the road-wheel angle putting the fronts at `targetSlip` (~0.95) of their
  peak slip angle (spec.peakF) relative to the front axle's travel; self-steer toward the rear axle's travel + yaw damping,
  full with the controller centred, fading as it steers; countersteer aims at the rear's travel + a margin; a yaw-rate
  guard. Left out: their stick smoother (no in-game smoothing on controllers), keyboard parts, peak-slip learning. State
  `c.sa`, `c.padAssist` (the leaderboard: verify.js settings.steerAssist, a chip on the site). Replays record it (PREFS).
  Measured (assists off): held full tilt 4–5 % more lateral g than scrubbing at full lock; full opposite lock 0.15 s into a
  17° slide spins the car without it (88°) at 140–280 km/h, caught with it (≤ 21°); held full tilt + 60 % throttle at
  120 km/h with no TC spins with it (the fronts no longer scrub speed off). AI untouched: sim-trace identical.
- Game: Settings → Controller "Steering assist (phone, pads)" OFF / LOOSE / BALANCED (default) / STABLE (`prefs.padAssist`;
  hides Speed-sensitive steering and Steering at speed when on); main.js padAssistNow: not for a controller of kind 'wheel'.
  tests/steer-assist.test.js; the replay test switches it on mid-race.

## Controllers and the phone wheel in the app (2026-10-19; user: connect from Settings → Controller, phone now, Xbox pads /
## gamepads / joysticks / wheels later)
- Electron main runs the phone server itself: `desktop/phone-link.cjs` (`createPhoneLink({ dataDir, pagesDir, onInput,
  onStatus })`, `start({ link, port, renewCode })`): https on 8443 (next free up to +10) with a front door that sends TLS to
  https and anything else to a redirect; serves the phone page (phone-wheel/web/dist), `/check`,
  WebSocket `/ws` (`ws` package): `{s,g,b,k}` → onInput, link probes answered `{pong, hz, gap}`, heartbeat, release on
  close and by a 0.4 s watchdog. Self-signed cert made with node-forge (SAN = every address it was needed for, ≤ 8),
  pairing code `phone-token`; both in `<userData>/phone-wheel/`. QR = SVG (`qrcode`). `desktop/phone-net.cjs`: links
  wifi (LAN IP) / bluetooth (BT interface by /sys DEVTYPE, nmcli profile `phone-wheel-bt` like the Python server,
  re-polled every 3 s, cert follows a new address) / usb (adb reverse, plain http on localhost). No virtual pad: the
  input goes over IPC (`main.cjs` phone:start/stop/status, `phone:input` / `phone:status` events; preload
  `gridlineApp.phone`). Tests: tests/phone-link.test.js (real server on a free port).
- Game: `phone-wheel.js` (`PhoneWheel`: the bridge; `pad()` = the phone as a standard-layout gamepad snapshot, phone
  button bits → standard indices, LT/RT = brake/gas), `controllers.js` (`Controllers.list()` = phone + Gamepad API
  devices, `pick(prefs.controller)`: chosen, else phone, else standard pad, else any; `kindOf(id)` guesses wheel /
  joystick / xbox / playstation / gamepad, `KINDS` = label + note per kind: the place for per-kind mapping later),
  `Input` reads `Controllers.pick` (so PAD_ACTIONS etc. work for every device; switching device doesn't fire held
  buttons; 'padchange' (connected, label)). `controller-panel.js` = Settings → Controller top: phone card (link
  WI-FI / BLUETOOTH / USB, Connect / Stop / New pairing code, QR + URL + steps, live state CONNECTED · Hz · ms,
  Start with the game) + controller list (AUTO or USE per device). Settings item type `panel` (built once, kept,
  ticked per frame). Prefs `controller`, `phoneLink`, `phoneAuto` (PREFS.options = allowed text values). Smoke test:
  Connect phone → a WebSocket "phone" steers the car (`gridlineDebug.input()`), screenshot `out-phone.png`.
- Force feedback (2026-10-19): `haptics.js` (pure, tests/haptics.test.js; `HAPTICS` table) turns what the player's car
  feels into `{ fx: { k, kh, o, s, h?, g? } }` (kerb 0..1 + ripples/s, off-track rumble, slide/lock/spin, one-off hit
  from WALL/CONTACT/SAUSAGE, gear shift) at 20 Hz while felt, one all-zero message when it stops (menus, pause,
  finished = nothing); main.js `frame` → `PhoneWheel.feedback` → preload `phone.feedback` → ipc `phone:feedback` →
  phone-link.cjs `feedback(fx)` → every phone socket. The phone (web/src/engine/haptics.ts) makes the vibrate patterns
  and owns the settings (Settings → Feedback: on, strength, per effect, test buttons). The standalone Python server
  sends no feedback (a browser game can't reach it).
- In a plain browser there is no phone server: run phone-wheel/server.py as before (its uinput pad is a controller).
- The phone-wheel Android app (2026-11-17; the user's brief phone-wheel-app-brief.md: Android only, a sideloaded APK on GitHub
  Releases, the browser page stays as the fallback, plain ws:// on the LAN with the pairing code, name "phone-wheel", a game-
  controller icon, own version 1.0.0 / versionCode 1, tags `phone-wheel-v*`): `phone-wheel/app/` = Capacitor 8.6.0 (stay on 8)
  around phone-wheel/web/dist (`capacitor.config.json` webDir ../web/dist, androidScheme http: http://localhost is a secure
  context, so motion sensors work and ws:// isn't mixed content; `package.json` = the app's version + versionCode, read by
  android/app/build.gradle; `icon.py` draws every launcher PNG with PIL). `android/` is committed (Capacitor's own .gitignore
  leaves out builds and the copied page): manifest sensorLandscape, VIBRATE / CAMERA / multicast permissions,
  `network_security_config.xml` cleartext (a config can't name LAN ranges), MainActivity = screen kept on + immersive,
  `PhoneWheelPlugin.java` = lockRotation({lock}) (Layout → Lock rotation while driving), vibrate(pattern) (VibrationEffect waveform: @capacitor/haptics has no patterns) + the beacon
  listener (UDP 8445, multicast lock, event 'beacon' {data, ip}); no npm Capacitor plugins. Release signing from env
  PHONE_WHEEL_KEYSTORE_FILE / _PASSWORD / PHONE_WHEEL_KEY_ALIAS (unsigned without). Game side (phone-link.cjs): `appDoor` =
  plain http + WebSocket on `wsPort` (https port + 1, normally 8444; usb: 127.0.0.1 + its own adb reverse), path /app, first
  message {t: code} within 5 s (`codeMatches`: the full token or `appCode(token)` = 8 Crockford base32 characters ABCD-EFGH,
  typed any case / without the dash) → {paired: 1, name, id}, then the same handlers as /ws (`phonesNow()` = both kinds);
  wrong code = close 4003, 5 wrong a minute per address = 429 for the minute. `phone-beacon.cjs` (dgram, no dependency):
  {pw: 1, name (hostname), wsPort, id (`phone-pc-id` in the data dir)} every 1 s to every interface's broadcast address +
  255.255.255.255 (not over USB); the QR link gains &w=<wsPort>&i=<id>. USB on any link (2026-11-17; user: "allow usb … connect
  via qr code, address or a script that automatically connects the phone and the game when detected"): phone-net.cjs
  `watchAdbPhones(8444, wsPort)` (`adb devices` every 3 s, `adb -s <serial> reverse` once per new phone, all again every 30 s;
  `parseAdbDevices`) → st.usb = phones mapped; through it connections come from loopback, where {probe: 1} → {usb: 1, name, id}
  + close (never a phone) and {usb: 1} = in without a code; loopback never locked out. Over USB the phone-side ports are fixed:
  the page 8443 (keepAdbReverse(port, …, phonePort)), the app 8444 (QR w in USB mode). Test runs pass a no-op `watchUsb`
  (main.cjs smoke / track shots, tests) so they never remap the player's phone. status() adds wsPort, code, name, id; Settings →
  Controller shows the code under the QR. Page side: phone-wheel/CLAUDE.md. CI: `.github/workflows/phone-wheel-app.yml`
  (tags phone-wheel-v*, workflow_dispatch, pushes touching the app / page / lockfile): JDK 21, the runner's SDK + platform 36,
  phone:build, cap sync, assembleRelease signed from the secrets, apksigner verify + aapt2 version check, artifact; on a tag
  `gh release create … --latest=false` with .github/phone-wheel-release-notes.md (the game's update check ignores these tags:
  its parser only takes v1.2.3). Tests: tests/phone-link.test.js (code, beacon, the plain listener end to end), web
  test/pairing.test.ts; smoke: a fake app phone pairs with the short code over ws:// and steers (check-smoke).
  Local APK builds: a JDK (the machine's Java 21 is a JRE: no javac) + Android SDK, e.g. in a scratchpad.
- The phone page itself (2026-10-19): `phone-wheel/web/` (React + TypeScript + Vite; see phone-wheel/web/README.md and
  phone-wheel/CLAUDE.md). `npm run build` also builds it (`phone:build`; `phone:dev` = PC preview with fake tilt,
  `phone:watch`); phone-link.cjs serves `web/dist` at `/` + `/assets/` (the old Preact page and `/v1`, `/classic` were removed 2026-10-21). `npm run typecheck`
  includes it (strict TS), `npm test` runs its tests (`node --experimental-strip-types`).

## Phone wheel notes (standalone project, now in phone-wheel/)
- Project: `phone-wheel/` in this repo since 2026-10-19 (imported with `git subtree` from ~/Downloads/Phone-wheel-main,
  github.com/EmmanuelAbebe/Phone-wheel, history kept; its own `phone-wheel/CLAUDE.md` has the details; its GitHub
  workflow, which never ran from a subfolder, was removed 2026-10-21). aiohttp `server.py` (entry point; code in `phone-wheel/phonewheel/`,
  tests `python -m unittest` in phone-wheel/) serves the
  phone page over HTTPS :8443; phone sends `{s, g, b, k}` over a WebSocket at ~60 Hz. Links: Wi-Fi, `--usb` (adb),
  `--bluetooth` (phone's Bluetooth tethering; see phone-wheel/README.md). Python deps: the old checkout's venv
  (~/Downloads/Phone-wheel-main/venv) works for `phone-wheel/server.py`.
- Gamepad mode in the wheel's server.py (`LinuxGamepadOut`, uinput, VID 045E PID 028E) → Chrome sees a
  standard-mapped Xbox pad. Press gas once with the game focused so the browser exposes it.
- Keyboard mode: server.py only sends keys when the active window title matches `--window` (default
  "slowroads"). For this game use `--window gridline` or `--any-window`.
- Running the game as a local file (not inside the claude.ai artifact frame) avoids any iframe limits on
  the Gamepad API.

## User's machine
Current (Oct 2026): **Ryzen 5 5600 + Radeon RX 9060 XT** (Mesa RADV). Performance is no longer a constraint.
ANGLE-on-Vulkan corrupts the 3D view on this GPU (checker blocks, black rectangles); Chromium's default GL path is fine.
Old laptop (kept for reference): Linux Mint (X11), Flatpak Chrome 153, Intel i7-6600U with **Intel HD Graphics 520**. WebGL is hardware
accelerated through ANGLE on **Vulkan** (flags: ignore-gpu-blocklist, Vulkan, Default ANGLE Vulkan,
Vulkan from ANGLE all Enabled). Turning the Vulkan flags off dropped the game from 30 to 12 fps, so keep
them on. Before Performance mode existed the game ran at ~30 fps; target is 60.

## History / decisions
- No real teams, drivers or liveries: fictional teams (Halcyon, Kestrel, Meridian...). Real circuits allowed since
  2026-11-16 (user: "use real names"; see Real circuits).
- A logarithmic depth buffer was tried and removed (slow); road layering uses polygonOffset instead.
- Road strips were wound facing down once (rendered almost black); winding is now up-facing.
- Oct 2026: player was slower on straights (extra drag only on the player); all cars now share the drivetrain, and
  since 2026-10-14 the same chassis (the old kinematic AI and `powertrain()` are gone).
  Car contact fires EV.CONTACT once per touch with `impact` speed → impact sound (walls too).
- Oct 2026: refactored into sections inside one file (pre-git copy was in `backup/`, now replaced by git history).
- 2026-10-13: split into ES modules under `src/` with a Vite single-file build; SIM output bit-identical
  (`tools/sim-trace.mjs` hashes match the last single-file version, commit 80b8966). Three.js and fonts bundled.
- Published as a claude.ai artifact ("Gridline GP"); that copy is a snapshot of the old single file.

## Fastest possible lap (`npm run lap-optimum -- [circuit] [--no-aero] [--tune] [--push=a,b,...]`, 2026-10-19)
`tools/lap-optimum.mjs`: (1) a quasi-steady-state lap model (the sim's grip, downforce, drag, engine/gearbox, brakes,
friction circle, active aero zones) on a line optimised for lap time (coordinate descent on a smooth periodic spline of
offsets, controls within HW − 0.3: centre on the tarmac, so no cuts); (2) a bot drives that line in the real physics
(drivePlayer, medium assists) on the model's corner/braking profile × push; `--tune` raises the push per corner while
the flying lap stays clean (no walls, cuts or spins). The steady skidpad grip of the chassis matches `lateralGrip`
within ~5%, yet the bot is clean up to ~1.16 × the steady profile everywhere and 1.15–1.4 per corner: it brakes
later and carries speed in, sliding wide over the full width incl. kerbs. Northfold (user's best 1:01.675 with
active aero, 1:02.275 before it): model 1:01.07 (no aero 1:02.54); bot uniform 0:58.83, per-corner **0:57.37**
(no aero 0:58.83). Fastest AI (LEGEND) 66.0 s: the AI profile (minimum-curvature line, steady corner speeds × skill)
leaves ~8 s on the table, relevant to the parked smarter-AI plan.

## LEGEND AI and racecraft (2026-10-19; user: "making them interesting enough to battle with the player is the key")
- Line: `racing-lines.js` = time-optimal lines per circuit (made by `npm run lap-optimum -- <id> --margin=2.2
  --write-line`; regenerate after changing a circuit or the car; a circuit whose N changed falls back). track.js
  `buildAiProfile`: RO = min-curvature line blended with it (`AI.lineBlend` 0.5: as fast as the full optimal line for
  the AI, but its edge-to-edge sweeps made side-by-side racing messy), clamped to `lineEdge`; + `APEX` / `BRK` per
  sample (next corner's apex, samples to its braking zone). VP from the blended line as before.
- Measured with full-field AI races (40 races: 5 circuits × 4 seeds × 2, 9 cars, 5 laps; pass = order flip held 3 s;
  hard contact > 3 m/s): following the line *exactly* turned the field into a train (~1/5 of the passes) and the
  fast line made traffic contact-prone; the old rate-limited follow (lineRate/lineSlope: every car a slightly
  different, smoothed line) is what makes passing possible, so it stays. Tried and dropped (each worse: more contacts
  or fewer passes): slipstream tuck-and-pull-out, inside dives with later braking, clean-air lines when following,
  yielding in a squeeze, braking-point traits (they never changed anything: braking comes from VP a few metres ahead).
- Kept (`AI.craft`, driving.js): defending (a real threat: within defendRange 14 m, in our slipstream, ≥ our speed,
  decided once per corner between 160 and 40 m before the braking point, never with a car alongside; one move to the
  inside held to the apex; chance × `traits.defend`), mistakes × (1 + 2.5 × `traits.nerves` × pressure) with a car close
  behind, side-by-side room from where an AI car is *heading* too, alongside window 8 m, line bias ±0.5 m (±0.8 ran
  wide on the new line's exits). Result at PRO pace: passes 410 vs old 394, hard 29 vs 27, cuts 5 vs 15, ~7 defensive
  moves per race; at LEGEND pace on par with the old LEGEND (≈ 470 passes, ~115 hard contacts / 40 races: contact
  rate rises with pace for both). Drivers have `traits { defend, nerves }`.
- Active aero hold fix: wings open at ≥ 0.85 throttle, then stay open down to `holdThr` 0.3 (a car held up behind
  another used to keep them shut on the straights).
- Levels (config AI_LEVELS): ROOKIE 0.79, CLUB 0.86, PRO 0.93, LEGEND 1.0 (old lap times kept within ~±0.6 s per
  circuit), ALIEN (`alien: true` → createRace `aiAlien`, + aiFollow 6).
- ALIEN rebuilt 2026-10-20 (user: "not as interesting as I had hoped: a car that overtakes me even if I drive well";
  ALIEN only, LEGEND and below untouched: sim-trace identical). `AI.alien` in tuning.js. Own line `track.alien` (RO/LK/VP/
  APEX/BRK): racing-lines.js `ALIEN_LINES` (lap-optimum `--margin=0.8 --write-alien`; Cobalt 1.5), car centre allowed to
  0.6 m from the edge, profile braking on the friction circle (track.js lineProfile `circle`), brakeLook 120. In clean
  air: exactly on its line (snap within 1 m), the lap-optimum bot's pedals, no mistakes, pace `AI.alien.pace` per
  circuit (createRace replaces aiPace: 1.16, Marrow 1.12, Cobalt 1.08: the most that stays clean every lap) and the
  drivers' gaps to the fastest × (1 + spread 1.5) (`race.aiTop`). Solo VOS: Elkmoor 29.1, Harrow 49.5, Cobalt 51.6,
  Marrow 38.6, Northfold 59.05 (user's best 59.975). In traffic with AI cars (`c.alienK`, drops in 0.15 s, recovers in
  0.5 s): chase 0.9 / side by side or deep in a wake 0.84 × that pace and the regular pedals (a whole ALIEN field on the
  bot's pedals: ~4× the hard contacts). Hunting the player (within huntLat 7 m, alongside .. towRange 40 m ahead): full
  pace + bot pedals, never closing on the car directly ahead (followCap), on straights sits in the tow and pulls out
  18 m behind to the inside of the next corner. Measured with a stand-in "player" at ~60.0 on pole: VOS passes it on
  lap 1 at Northfold/Harrow, the others don't; 0–1.5 hard contacts with it per race. A late-braking inside dive was
  tried (2× passes, 2.5× contacts) and dropped. Bugs found on the way: the AI never moved toward its line once more
  than `snap` away (if/else split by an inserted block).
- Tests: ai/pit/limits updated (pit: an extra stop for a broken wing is allowed). sim-trace hashes changed (new AI).

## Time trial and ghosts (2026-10-19)
`ghost.js` (pure, tests/ghost.test.js): `createRecorder` (pose x/z/h at 20 Hz + lap time every 20 samples = splits;
started at lights out and at every crossing), `ghostPose`, `ghostDelta`, store per circuit × stock/modified
(`keepGhost` = your best valid lap, localStorage `gridline.ghosts`; files loaded = `gridline.ghosts-loaded`),
`ghostFile` / `readGhostFile` (JSON). Compact form (2026-10-20; user wants players' best laps online later):
`compactGhost` / `expandGhost` = pose as whole-unit second differences (cm, cm, mrad: lossless) + splits as ms steps
(`enc: 'delta2'`); localStorage saves it (`storeJson`; old plain saves still load); EXPORT = `packGhost` (gzip via
CompressionStream, `.json.gz`, `gridlineGhost: 2`), LOAD = `unpackGhost` (gzip or an old plain .json).
`npm run ghost-bench` (tools/ghost-bench.mjs): a lap per circuit in every format: old JSON 14–29 KB → gzipped compact
1.6–2.7 KB (~10×), all five 109 → 11 KB, < 1 ms to pack or unpack. Race type TIME TRIAL (`setup.type 'trial'`): you alone,
unlimited laps, no wear; start menu ghost row (shown ghost, EXPORT your best as a file, LOAD a friend's, MINE = back to
yours); in the race a see-through car (CarModels.ghostMaterials) at the same time into its lap and the HUD "Ghost" delta
(from the first crossing). Every race records your laps (a new best becomes your ghost). Two bests per circuit × class (2026-10-21, user: their
own ghost started out of step): a standing-start lap (lap 1 from the grid at lights out, `start: true`; store slot
'stock:start' / 'modified:start') and a flying lap; in a time trial your lap 1 races the standing one (`game.ghostStart`),
later laps the flying one (`game.ghost`). Old saves without the flag are sorted by their first frames (still = from the
grid). EXPORT sends your flying lap with your standing lap inside (`standing`); LOAD keeps both. AI ghosts (2026-10-20, user: "add the ALIEN or the best driver for the ghost and a list of the AIs and their times";
then: an AI ghost must be the best driver really driving, continuously, no contact): `ai-ghosts.js` (pure,
tests/ai-ghosts.test.js). Start menu ghost row = a list (`#ghostList`): Your best / Loaded / ROOKIE..ALIEN with lap
times and the gap to your best; the pick is `game.setup.ghost` (RACE_SETUP.choices.ghost; a loaded file selects
'loaded'). The times: `aiLap(track, id, level, aero)` = the fastest AI driver (VOS) alone at that level, fixed seed, best
clean flying lap of 3 (~50 ms of sim, cached per circuit × level × aero, made 30 ms after the list first shows), plus its
`line` (x, z, kmh, thr, brk per track sample). An AI pick races `game.rival` = `createRival`: that car in a race of its
own, stepped in lockstep with yours from lights out (simStep; its poses saved/interpolated with yours), so it never
sees or touches you and drives the very laps the list timed (test). Drawn with the see-through ghost model synced to
the real car (wheels, steering, brake lights, wings); HUD Ghost = `rivalGap` (time since the car ahead passed the
other's spot, from both cars' trailT). Recorded ghosts (yours / a file's) are unchanged.
Ghost inputs (`ghost-inputs.js`, HUD `#teleBox`, layout panel "Ghost inputs", pref `ghostInputs`, Settings → Driving):
rolling 6 s charts of the AI ghost's steering / gas / brake with yours in amber, speed + gear of both.
Racing line (`racing-line.js`, pref `racingLine` full / braking / off, Settings → Driving, every race type): the ALIEN's
`aiLap` line on the race's active-aero setting as a 0.9 m ribbon of forward chevrons; colour from `lineColours`: red
where it decelerates > 5 m/s² (darker up to 35; from the speed, since the bot's brake pedal pulses), else amber → green
by its throttle. Braking mode = only the braking zones, fading in 45 m before. `gridlineDebug.showLine()` draws it
without a race (the --track-shots views use it).
The smoke test screenshots the list (`out-trial-menu.png`) and races the live ALIEN ghost (autopilot, `out-ghost.png`). Smoke test: TIME TRIAL row and a
solo start; `GRIDLINE_SMOKE_GHOST=file` loads that ghost and screenshots `out-ghost.png`.

## Sectors, corners and pace (2026-10-26; user, after a sub-1:15 lap in REAL F1: "include sectors to determine where a
## player is slow or faster, as well as calculating pace"; chose 3 sectors + corners, live HUD + analysis screen + session
## pace, compared with "the fastest lap from me or the AI and later on from other players")
- SIM `sectors.js` `buildSectors(track)` (cached; `SECTORS` in tuning.js): corners = the minima of the ALIEN line's speed
  profile after an acceleration pass (full power, drag, `launch` cap: without it every flat-out kink at 300 km/h was a
  corner, Elkmoor had 19), merged when the speed between them rises < `merge` 6 m/s, dropped when < `minDrop` 6 m/s;
  6–10 corners per circuit. Mini-sector = a corner's braking point to the next one's (+ 'start' = line → first braking
  point); 3 sectors split at the mini boundaries nearest equal thirds of that profile's lap time. `key` = the layout
  (saved bests only compare with the same one).
- `lap-analysis.js` (pure, tests/lap-analysis.test.js): a lap trace = per track sample the lap time when the car first got
  there (t), km/h, thr, brk (`createTraceRecorder`: a sample keeps the step it was first reached, so the HUD's live time
  and the saved lap's agree; the AI lap recorder in ai-ghosts.js was changed the same way and now also records `t`);
  `traceFromAi` (aiLap line), `traceFromGhost` (splits interpolated, speed from the pose; no pedals). `miniTimes`,
  `sectorTimes`, `cornerMetrics` (braking point = where the speed first drops ≥ 6 m/s² before the apex, m before it; entry /
  slowest / exit 100 m after the apex km/h; full gas m after the apex), `keepBests` (valid laps only; a lap from the grid
  leaves out sector 1), `theoretical` (best mini-sectors summed), `referenceOf` (the fastest candidate lap + the best of all
  per sector / mini = purple), `colourOf` (purple / green = your best / yellow), `sessionPace` (best, average and spread of
  valid flying laps within 107 % of the best, laps within 0.5 s, theoretical, gap to each AI level in %), storage
  `gridline.sectors.2` {v, physics, circuits: {id: {stock|modified: {key, sec, mini, best (compact trace)}}}}.
  Fixed 2026-11-05 (user: numbers "in excess of 10 digits" in the analysis): every save compacted the saved best traces of
  circuits not driven since the start once more (storeSectorsJson now only compacts a trace in use: Float32Array), so they
  decoded to 10^13+ s and km/h; expandTrace drops a trace outside a lap's range (the sector / mini times were fine) and
  bestsFor rebuilds it from your saved ghost.
- Game: `sector-timing.js` (newRace → start, lightsOut, every sim step, EV.LAP): candidates = your best (seeded from your
  saved ghost laps the first time), the ALIEN's lap (race aero + AI assists), a loaded ghost file (= another player; the
  online leaderboard's laps would join here); HUD `#sectorBox` (layout panel "Sectors", default bottom right): S1–S3 with the
  gap to the reference, a bar per mini-sector, last lap dim. `analysis-screen.js` `#anaOv` (pause menu / results "Lap
  analysis", start menu ANALYSIS = your best there): lap and reference pickers (fastest, candidates, every AI level),
  map coloured by gain / loss per mini-sector, sector table, corner table (you / reference), session pace. Smoke test:
  `out-analysis.png`, checks; `GRIDLINE_SMOKE_LAP=1` also drives two laps (autopilot) → `out-sectors-lap.png`,
  `out-analysis-lap.png`.

## Lap analysis reworked, lap comparison (2026-11-10; user: "ghost car comparison or virtual lap comparison similar to how
## they show it in broadcasts (include a 3d and a 2d view option)", then "build the full lap analysis section and rework it
## to fit" the canvas mock-ups "Gridline lap comparison")
- `#anaOv` is a `.mn.sub-panel` (1280 × 800, like pause / results): title + circuit, tabs OVERVIEW / COMPARE, 2D / 3D (on
  COMPARE), DONE; the two lap pickers (amber = yours, cyan = the other). OVERVIEW = the old content on one screen (map,
  sectors, pace tiles + the AI gaps as chips, the corner table). Canvases drawn at 2× (analysis-screen.js `U`).
- `lap-replay.js` (pure, tests/lap-replay.test.js): `replayOf(trace, track, ghost?)` = a lap's sample / time either way,
  values, `poseAt(T)` from the trace's own x / z / h (your laps this session: createTraceRecorder now records x, z, h, gear;
  AI laps: ai-ghosts.js line h, gear), else the ghost of that lap (your best ever: sector-timing `myGhost` = your saved
  ghost when its time matches; a loaded file), else the road's middle; `compareAt(me, ref, T, 'time' | 'distance')`
  {sMe, sRef, tRef, delta, ahead}; `deltaSeries`; `modelState` (wheels, steering from the path's curvature, brakes).
  Saved bests stay without positions (compactTrace drops them).
- COMPARE 2D: the map fills in mini-sector by mini-sector (green / red, white = this one), both dots; delta + gap (m ahead
  / behind, by time; "same spot" by distance), km/h, gear, throttle, brake of both; the next corner (brakes, slowest, exit,
  time + gap); the delta + speed traces (click / drag = go there); play, scrub, 0.25–4×, SYNC BY TIME / BY DISTANCE.
- COMPARE 3D (`analysis-3d.js`): the circuit fills the screen (overlay transparent, `.ana-3d`), the race's / menu's car
  models and the HUD hidden, two cars of our own (yours in your livery, the other see-through in its livery); cameras CHASE,
  TV (trackside every 240 m outside the bend, cutting as you pass, zoomed on both cars), HELI, ONBOARD (the cockpit camera's
  eye); the virtual-lap box, mini map, both speeds, a tag over the other car (a chip at the bottom when out of view).
  main.js frame: `analysis.frame(dt)` returns true when it drew the scene. Leaving restores cars, camera, HUD.
- The 2D map zoomed (2026-11-10, the canvas board "COMPARE · 2D zoomed"; analysis-screen.js drawZoom, `MAP_ZOOM`): double-click
  the map = × 5 on that spot (again = the whole circuit), wheel zooms at the cursor, drag looks around, − / + (+ from the whole
  circuit = on your car), FOLLOW = your car in the middle; the road with its edges, each lap's own line (yours up to your car,
  the other dashed; `lineOf` = poseAt at each sample's time), dots, the gap line (by time), the next corner's braking (red) /
  full gas (green) points with labels, mini-sectors as a tint, scale bar, inset (`#cmpZoomMini`). Smoke: out-analysis-zoom.png.
- Ghosts carry the pedals and gear (2026-11-10, ghost.js `pedals`: 3 characters a frame, `ghostPedals`); traceFromGhost
  gives thr / brk / gear / x / z / h. User: "delete any records that do not have those data": your own ghosts without
  pedals are left out on load (loadGhosts `own`), a saved best lap without positions or pedals is dropped (expandTrace;
  the sector times stay); loaded files / online ghosts are kept. Your ghost laps always count toward the bests (bestsFor).
- Replays of a lap without positions are drawn on times smoothed over ±`REPLAY.smooth` samples (whole sim steps made the car
  pulse up to ±40 % frame to frame); saved bests keep x / z / h / gear since 2026-11-10 (older ones: the racing line + a note).
- Smoke (GRIDLINE_SMOKE_LAP=1): out-analysis-cmp.png (2D, played), -3d, -tv, -onboard, and from the start menu your best
  ever in 3D (-analysis-menu3d.png); check-smoke checks them.

## Telemetry and the speed-coloured lines (2026-11-12; user: laps and practice runs should record "car properties state such
## as tyres, fuel, steering angles, gas and brake pedals, downforce … all the information that a car would need to drive it")
- `telemetry.js` (pure, tests/telemetry.test.js): CHANNELS = 32 per track sample: steering input %, road-wheel angle °
  (steer × SIM.steerLock at that speed / assists), rpm, lateral / longitudinal g, yaw rate, slip angle, downforce kN
  (`downforceOf`: chassis.js's terms worked out in the game: speed², dfK, dirty air, the wings stalling, damage, straight mode;
  an off-stock suspension's floor height left out: src/sim untouched, SIM_VERSION the same), tyre surface + core °C × 4,
  wear %, fuel kg, battery MJ, ERS kW, straight mode, slipstream, metres across the road, sliding / lock-ups / wheelspin,
  surface, overtake / attack, ECU map. Recorded by createTraceRecorder (your laps: `tr.tel`), ai-ghosts.js aiLapRun (the AI's
  laps), practice-core createRunRecorder (`run.tel`). Saved: per channel quantised deltas as zigzag varints in base64 +
  NaN runs (`packTelemetry` / `unpackTelemetry`, `packSeries`): a saved best lap ~108 KB (was ~47), its telemetry ~61. The
  practice best run now keeps the whole run too (packRun `s`: kmh / pedals / x / z / h / gear, + `tel`; unpackRun → `run`;
  runAsTrace carries x / z / h / gear / tel). Storage full (Settings.set returns false): the other circuits' best-lap
  telemetry goes first (lap-analysis.js dropTelemetry), then this one's; practice drops its runs' tel, then `s`. Laps saved
  before have none (kept).
- Lap comparison 2D, LINE (`#cmpLine`, analysis-screen.js lineMode; user's follow-up: the path behind the moving car should
  change colour with its speed, the whole-lap overlay kept as an option): SPEED TRACE (default) = each car's path so far by
  speed as it goes (whole circuit: yours on the road, the corner badges still green / red; zoomed: yours solid, the other's
  dashed, the rest of its lap faint), GAINED / LOST = as before, WHOLE LAP = the old SPEED. `speed-colour.js` SPEED_RAMP /
  speedColour / strokeBySpeed (shared with the practice analysis). Before that:
  whole circuit, zoomed both lines (yours solid, the other dashed) by their own speed (`SPEED_RAMP`, plasma-like violet →
  yellow, 24 steps, `strokeBySpeed`), the key `#cmpSpeedKey` = both laps' range rounded to 10 km/h. Smoke:
  out-analysis-speed.png, -speed-zoom.png.

## Practice mode (2026-11-12; user: "practise specific turns and sections of a circuit, timed, against the AI or yourself",
## then "i love all the moc practice screens implement them as is": the canvas "Gridline practice mode", screens A–D)
- `practice-core.js` (pure, tests/practice.test.js): a section {from, to} (track samples; over the line: to < from), its parts
  (split where SIM.buildSectors' mini-sectors start, named by their corner), `sectionFromCorners`, `cornersIn`, `lapParts` /
  `lapSpan` / `lapTimeFromRing` (a full-lap trace over it), `createRunRecorder` (a run per window sample: lead-in + section,
  time from the ring, pedals, x / z / h, ghost frames at 20 Hz), `sessionStats` / `partColour` (purple = the session's best
  part, green = quicker than the run before), `cornerTable` / `weakestStretch` / `cornerWords` / `changeSentence`, saved in
  localStorage `gridline.practice` {opts {start, against, after}, last section per circuit, best run per circuit × lapClass ×
  section × split key × start}.
- `practice.js`: A = the start menu page `#pagePractice` (paddock tools row PRACTICE): ON THE MAP (drag the ring / square,
  click a corner name to snap, quick picks SECTOR 1–3 / WHOLE LAP / MY WEAKEST (the 3 corners in a row where your best lap
  loses most to the ALIEN, else LEGEND when the ALIEN has no clean lap), YOUR BEST / ALIEN / GAP, START rolling / standing,
  AGAINST your best run / ALIEN / LEGEND / nobody, AFTER back to the start / drive on) and BY CORNER (tick corners). A run
  (game.session 'practice': you alone, unlimited, no wear, no lights, no replay): the car is written to PRACTICE.lead 300 m
  before the ring at your best lap's speed / gear / line there (else the ALIEN's), tyres in their window, held 1 s (READY),
  timed ring → square; off (centre on grass / gravel, a cut, a wall, stopped 6 s) or finished = back by itself (or drive on
  round). C = HUD `#pracBox` / `#pracRuns` / `#pracHint` (#hud.practice hides the race panels), the ghost (on the lead-in
  at your spot, from the ring at your time), braking bands across the road for the next corner (yours amber, the AI's
  purple) with projected tags, the section on the minimap (createMinimap section). Pad Y (the camera's button) / key Y =
  restart, pad X (box) / key X = next ghost. Pause: Change section / End practice → D = `#pracSumOv` (tiles, runs × parts,
  the corner where your best run loses most: run 1 → best → AI, COMPARE BEST RUN = the lap comparison with your run inside
  the AI's lap (analysis.show(where, extra)), CHANGE SECTION, DRIVE A FULL LAP (a time trial), MORE RUNS). Laps, limits and
  records don't count in practice (onPlayerEvent). Smoke: out-practice-map / -corners / -run / -run2 / -brakes / -summary.
- Round 2 (same day; user: "practice mode is only electric?", the rolling start's ghost "jittering", "the faster car
  racing line", a "press a key when ready" prompt): the page's top bar has the car picker (every class, main.js pickClass);
  the ghost of a rolling start runs on one clock from the run's start (+ game.acc: between sim steps) instead of the time
  at your sample (it stepped ~2 m at a time); the racing line (pref racingLine) = the car you chase (an AI ghost's lap, your
  best run inside the ALIEN's lap, else the ALIEN's / LEGEND's; ctx.setRacingLine); the first run and MORE RUNS wait at
  `#pracReady` READY WHEN YOU ARE until A / Enter / the gas (pressed after letting go), then go at once. Since the same day every run waits there (after a finish or going off on BACK TO THE START, Y restart; DRIVE ON's runs still start as you come round), its line = LAST RUN · time + gap (purple = the session's best) / OFF AT T5 (`#prReadyLast`); the 1 s READY hold is gone. Smoke: -ready, readyAgain.

## Practice analysis (2026-11-12; user, of the canvas mock-ups E, F, G: "implement all of them having 3 different views")
- The practice summary (`#pracSumOv`) has tabs RUNS (as before) · COMPARE · TELEMETRY · CORNER (`#prSumTabs`; disabled without
  a drive); `practice-analysis.js` createPracticeAnalysis({ getR }) builds the drives once per summary: each run this session
  with its recording, your best saved before (when not one of this session's), the ALIEN's and LEGEND's laps cut to the run's
  window (practice-core.js `seriesOfRun`, `traceWindow` (times from the ring, over the line too), `seriesAt`, `seriesValue`,
  `windowOf`: tests/practice.test.js). COMPARE (`#paCmp`, E): two pickers, LINE GAINED / LOST · SPEED TRACE · WHOLE RUN on the
  section's map (ring, square, corners, both braking points), delta + gap in m, parts, the car now (km/h · gear, wheel °,
  lateral g, downforce, tyres F / R), speed / pedals / steering chart (click = go there), play 0.5–2×. TELEMETRY (`#paTel`, F):
  tick drives (best amber, run 1 light, others grey, ALIEN cyan, LEGEND lilac, best before orange), channel chips (speed,
  pedals, steering, gear · rpm, g lat + long, downforce, tyres front / rear, battery, slides), stacked charts, the cursor's
  values, a mini map. CORNER (`#paCor`, G): a chip per corner in the section (starts on the one your best loses most to the
  AI), the corner close up (every run's line, the best by speed, the AI dashed, braking squares), its traces, run by run
  (brake, min, full gas, part time), what moved (spread of braking point / slowest speed) + changeSentence. Smoke:
  out-practice-compare / -telemetry / -corner.

## One practice screen (2026-11-14; user: the after-the-runs screens shouldn't be apart from the practice menu, and "the pause
## screen for the practice should be the practice menu itself"; built from the canvas "Gridline analysis & practice screens", H1–H3, H4a)
- `#pracHubOv` (`.mn.sub-panel pr-hub`, Screens 'pracHub') replaces the start menu's `#pagePractice` and the summary `#pracSumOv`:
  tabs SECTION (the map with ring / square + quick picks; your section, tiles, the corner list to tick (the old BY CORNER, compact),
  START / AGAINST / AFTER) · RUNS (section chips, runs × parts, what changed) · COMPARE · TELEMETRY · CORNER (practice-analysis.js,
  sized down inside); `#prStrip` = the session's numbers; `#prAct` the actions. practice.js `openHub('menu' | 'paused')`, `mode`,
  `tab(d)` (LB / RB). From the paddock (`#practiceBtn` → menu ctx openPractice): circuit arrows (`[data-pcirc]` → menu.circuit),
  the car chips, ‹ PADDOCK, DRIVE A FULL LAP, START PRACTICE (a new session). Paused (main.js togglePause while practising shows it
  instead of #pauseOv, on RUNS): PAUSED + circuit · car (fixed while practising), RESTART RUN, SETTINGS (returns to it),
  DRIVE A FULL LAP, EXIT PRACTICE (the paddock), RESUME; another section picked (`sameAsRun()` false): START <it> (same session)
  and RESUME <the old one>. B / Escape = resume (paused) or the paddock. No END PRACTICE, no summary screen; the pause menu's
  practice tiles are gone.
- The session (practice.js, localStorage `gridline.practice-session`): { v 1, circuit, car, at, entries [{ from, to, start, runs }] },
  runs saved as packRun + off (unpacked on first use: `runsOf`), kept until START PRACTICE from the paddock starts a new one;
  a section picked while paused joins it (runs per section × start). `viewNow()` = the drives the RUNS / analysis tabs show (R when
  it is that section, else built from the entry: its runs, your saved best, the ALIEN / LEGEND laps). Storage full: the runs'
  telemetry goes, then their per-sample runs.
- Between runs (canvas H4a + the side list): at READY after a run the practice box keeps the last run (LAST RUN · n, its time,
  purple when the session's best, the gap to the best before it, each part's bar and label green / red against the run before),
  and the runs list opens the last run into its parts (`.pr-hsplit`: time, vs the run before). The READY prompt is as it was.
- Smoke: out-practice-hub / -ready / -ready2 / -run / -run2 / -brakes / -paused / -compare / -telemetry / -corner / -newsection
  / -last; check-smoke: the screen from the paddock, paused on RUNS (not the pause menu), START / RESUME with another section,
  EXIT PRACTICE and the last session kept.

## Damage, realistic and fair (2026-11-14; user: damage "seems quite harsh … modify it according to reality and game design
## principles"; agreed: all five points, REALISTIC by default; the HUD display waits for their pick on the canvas "Gridline damage display")
- Measured before (Harrow, VOS solo, laps with damage set): every hit ≥ 2 m/s damaged the floor wherever it landed (a 6 m/s side
  scrape = 11 % floor ≈ +0.3 s a lap for the rest of the race; floor 100 % +3 s, mostly drag), a front wing half broke off at
  0.8 m/s, and front-wing damage cost the AI nothing (it drives under its limit, so lost front grip never slowed it: damaged
  rivals lapped as fast).
- Now (pit.js addDamage, the class's WEAR.damage): each part from its own threshold (min 3; wing past `wingFrom` 3 m/s of the
  nose's share, floor past `floorFrom` 8 (big hits, landings: a side scrape costs nothing), suspension past `suspFrom` 12 on
  walls / CONTACT.wheelFrom 8 (was 4) on a wheel); a wing half breaks off only in a hit past HITBOX.wingBreak 4 m/s (collide.js
  c.wingHit; it still gives way at wingStrength 0.8); costs floorLoss 0.08 / floorDrag 0.03 (were 0.3 / 0.2), wing 0.6 of the
  front downforce, suspension as before. The AI drives to the grip it has left (pit.js `damageGripK`: suspension × floor ×
  front-limited wing (`frontShare` 0.4), into driving.js tyreK; exactly 1 undamaged). Measured (VOS, no pit): wing 25 % +0.9,
  50 % +1.8, 100 % +4.5 s; floor 25 % +0.26, 100 % +1.0; suspension 50 % +0.6, 100 % +1.3 s.
- Levels: createRace wear.damage false / 'light' / 'realistic' (true = realistic); LIGHT = the same damage at `light` 0.3 of
  each cost (car `dmgK`). Game: Settings → Driving Damage OFF / LIGHT / REALISTIC (default; a saved ON loads as REALISTIC).
- sim-trace: only the damage race (`pits`) changed. SIM_VERSION changed: the live leaderboard must be redeployed (the game shows
  OTHER VERSION until then; ranked time trials run without damage, so no lap's time changes). tests/pit.test.js "damage,
  realistic and fair".

## Damage on the HUD and in the pit box (2026-11-14; the user's pick of the canvas "Gridline damage display": E1 + E2 + D)
- `damage-info.js` (pure, tests/damage-info.test.js): `damageInfo(race, c)` = the parts shown (≥ 2 %): name, %, cost a lap (share
  of the lap from the measured AI costs × your lap time × the car's dmgK; `DAMAGE_UI.cost`), what it does, level minor / bad
  (≥ 0.5 s), the total, minor (< 0.2 s), advice (BOX FOR A NEW NOSE / BOX TO FIX IT); `repairTimes(c)` (PIT.wing, PIT.repair ×
  floor + suspension), `payback` (+ DAMAGE_UI.laneLoss 18 s: after how many laps a stop for it pays back).
- HUD (hud.js drawDamage, from updateCar; the position panel's Damage row is gone): E1 `#dmgCard` (top centre, under the radio)
  for DAMAGE_UI.card 4 s after a hit (main.js onPlayerEvent EV.DAMAGE / WING_OFF → Hud.damageHit): the part + %, what it does,
  about how much a lap, what to do + the repair time; E2 `#dmgPanel` (right, above the sectors) for the rest of the race while
  anything is damaged: a car outline (wing / floor / the four corners = suspension, amber / red), the parts (NEW on the one just
  hit while the card shows, a red edge), the total a lap, the advice; under 0.2 s a lap a slim strip. Both are layout panels
  ('Damage', 'Damage card': move / hide them with the layout editor, L). Hud.damageClear at newRace.
- Pause pit box (main.js drawPitBox; damage on): with damage, DAMAGE · WHAT A REPAIR TAKES = each part's %, cost a lap and
  NEW NOSE +3.0 S / KEEP, FIX +x S / SKIP (the pit plan), a line on the stop (tyres + nose + repairs, ~s with the lane) and
  whether it pays back before the flag; undamaged the plan rows as before. Debug gridlineDebug.damage(parts, part). Smoke:
  out-damage-hit.png, out-damage-after.png, out-pause.png (the pit box with repairs).

## Brake bias on the wheel (2026-11-15; user: does the physics account for weight transfer and brake bias changes? (yes:
## chassis.js axle loads ± c.ax × cgHeight / wheelbase, the garage's Brakes group) then "add it for dedicated controllers")
- SIM: car `biasAdj` (front share moved during the race), chassis.js: `inp.bias` ±1 = one SETUP.brakes step (0.5 %) within the
  garage range (51–63 %), EV.BIAS {bias %, moved}; the split = brakeBias + biasAdj + migration (biasAdj 0: the same floats,
  sim-trace identical). Replays: quantizeInput `bias`, flags 128 / 256 (tests/replay.test.js moves it mid-race).
- Game: button actions `biasFwd` / `biasBack` (button-map.js; DEFAULT_MAP for pads and wheels = D-pad → / ←, the D-pad still
  moves menu focus; not on the phone: PHONE_MAP leaves them unbound), keys [ / ], main.js requestBias → game.pendingBias (one
  step per sim step, racing only); toast "Brake bias 57.5 % front" / "at its limit"; HUD `#bbNum` "BB 57.0" under the ECU line
  (amber once moved; in the speedo panel, so hidden with it in the cockpit view) and on the steering wheel's screen (wheel-screen.js: BB left of
  the gear, amber once moved). Settings → Keys lists it. Smoke: out-bias.png.

## The free livery, the rear lights and the exhaust (2026-11-16; user: colour the car "in a more free non rigid way",
## redo the brake lights and the colours of parts such as the exhaust; then "implement all the mock screens" of the canvas
## "Gridline livery & lights": A zones, B layers, C spray, L2 / L3 lights, E1 exhaust, E2 parts)
- The Blender cars have no UV map, so nothing is painted on a skin: `livery-paint.js` patches each car's paint_main /
  paint_accent / carbon materials (onBeforeCompile, customProgramCacheKey 'livery-1'; Physical and Lambert): every pixel
  works out its place in the car's frame (uCarInv = the car root's inverse, set in each mesh's onBeforeRender) and takes
  - its zone from `livery.js` MODELS[f1 | fe].boxes ([zone, x0, x1, y0, y1, |z|0, |z|1, material bits]; later boxes win;
    measured with Blender renders, tools/blender/out/peek): a colour, a finish (roughness / metalness / clearcoat) or as designed;
  - the paint texture (2048², five panels: right, left, top, front, rear; livery.js toPixel / panelOf / planeOf): blended by
    the surface's facing (pow 4), premultiplied; a mask texture (1024²) = 'body only' layers (not on carbon) and spray kept
    to a zone (STAY IN ZONE); the underside isn't painted;
  - the exhaust zone: a heat gradient along the pipe (EXHAUSTS: race-worn Inconel (default, as real pipes), fresh, titanium
    tint, ceramic, black), a sooty lip, the bore dark, an orange glow (uHeat, rear-lights.js exhaustHeat: after ~3 s flat
    out); the foil zone: crinkled gold heat foil round it. No paint goes over either.
  The model has no exhaust part of its own: the pipe is at x −1.98 … −2.11, y 0.42–0.6, |z| < 0.056 (it was body colour).
- `painterFor(model)`: one paint texture for the player's livery (the garage's car and the race car share it): layers +
  the race number (nose top + engine cover sides) + the name (cockpit sides) redrawn on a change; spray drawn
  incrementally on its own canvas (full replay after undo / load); a redraw once the fonts load. AI cars: no texture,
  zones none, the default parts.
- Data (`livery.js`, validated by garage-store.js validLivery → liveryExtras, saved with the garage): zones {id: {c, f, ref}},
  layers (≤ 40: stripe / fade / shape (9) / text / logo (BRANDS); view side (both / right / left) / top / front / rear
  (mirrored or one); x, y on that view's plane, w, h m, angle, opacity, body only), spray strokes (≤ 60 000 numbers: spray /
  eraser / tape line, colour, radius mm, softness, flow, zone lock, mirror, points [panel, a, b] in mm), parts {carbon gloss /
  matte / body / accent, exhaust, foil, glow}, numberLook {colour (null = auto), side, nose}, name (≤ 16). PRESETS (5).
- Garage Look tab (`garage-look.js`, for the 2026 car; the classic car keeps its old rows): ZONES (click a zone in the list
  or on the car: raycast car-glb.js hitTest → livery.js zoneAt), LAYERS (add, pick, ON / OFF, colour, shape / text / logo,
  view, sides, sliders, ↑ ↓ duplicate delete; drag on the car moves it, onto whichever view you drag), SPRAY (spray / tape /
  fill zone / eraser / pick, size, softness, flow, mirror, stay in zone, undo / redo / clear), PARTS (carbon, halo, T-camera,
  mirror housings, exhaust + foil + glow), LIGHTS (the prefs), NUMBER & NAME, PRESETS. orbit-camera.js attachOrbit
  `claim(e)` (a tool takes the left button on the car) and `rightTurns()`; a stale pointer is dropped.
- Rear lights (`rear-lights.js`, pure, tests/rear-lights.test.js; car-glb.js and the classic car): prefs `rearLights` real
  (default: as the 2026 cars, no brake lights; flashing ~2/s while harvesting (ersKw < −3 kW), fast (6.25/s) when super
  clipping at full throttle, steady with the limiter, in the pit lane, beached / upset) / realBrake (+ hard braking) / brake
  (the old brake lights); `lightLook` led (LED dots on the lens in the light's own frame, a tighter halo) / ledLight (+ two
  PointLights on the two nearest lit cars: CarModels.rearLightsFrame each frame; Quality only). Settings → Graphics and the
  garage's Lights tab. Sources: The Race / Motorsport.com on the 2026 flashing lights.
- Checks: tests/livery.test.js, tests/rear-lights.test.js; `npm run car-shot -- out.png "kind=2026&livery=<json>"` (+ preset=n,
  class=fe, atlas=1 = the paint texture over the views, lights=real); smoke: out-garage-livery.png / -rear (a zone from a
  click, two layers one dragged, a spray stroke, parts, a name, the lights setting, saved), `GRIDLINE_SMOKE_STOP=garage` =
  stop after the garage. Not done: spray across panels joins at the panel's edge (a stroke follows the surface's facing),
  the classic car's free livery.
- Floating parts (2026-11-16, user: mirrors and brake lights "floating in space" on every car): qvist.py put the endplates'
  LED strips at fixed spots 5 cm behind and outside the endplates (now on each endplate's trailing edge, found from the
  body) and the mirror glass over every back-facing face in a box that also caught a piece above the housing (now the
  biggest run of them by height: the housing's own face); car.glb rebuilt. The lights' glow was a flat plane 4 cm behind
  each light (a red smudge in the air from any angle but straight behind): now a small sprite on the light (car-glb.js,
  the classic car too). Checked with `npm run car-shot` close-ups and Blender renders (tools/blender/out/peek).
  Round 2 (same day; user: the F1's mirrors still out of their housing, the wheel "detached", the cockpit "filled and not
  hollow like the FE car", the garage driver's head twisted): the F1 mirror housing's back face is angled toward the driver
  (x = 0.81 ∓ 0.38·z), so the glass now lies on that line, turned with it (qvist.py fits it; car-glb.js mirrorParts passes
  the turn to mirrors.js). The CAD cockpit was a lid 10–15 cm under the rim: qvist.py `cockpit_open` (OPEN: x −0.03…0.72,
  |z| < 0.19) cuts it out and drops dark walls (`cockpit_tub`) from the cut edges to the cockpit floor; a `steer_column`
  runs from the wheel's hub into the bodywork. The driver's shins and toes came out of the F1's nose (its floor is 0.27 m up
  from x 1.25): cockpit.py's feet now at (1.30, 0.48), ±4.4 cm, pointing forward (args pedal / spread / foot), the pedals
  moved under them (boxpart's tilt used to throw them onto the ground beside the car). Garage: Look → Driver EMPTY SEAT
  (default, pref `garageDriver`) / IN THE CAR (car API `showDriver`); showroom `driver=0`.
  Round 3 (same day; user: the classic car's tyres on the 2026 F1; the FE car "very chunky … rough, full of bumpy flat parts";
  the F1's rear lights; layers "like a projection … splitting the text, shape … across different parts of the body", spray
  fine):
  - Wheels: car-glb.js hides the F1 model's own tyre / rim / cover and puts car-models.js `classicWheel(R, W, driver, right)`
    there (the classic lathe tyre + rim, cover, rings, nut, at the model tyre's size; rims follow the livery). The FE keeps
    its own. Right-side wheels (both cars) are turned round (rotation.y π): their sidewall lettering read backwards.
  - FE (fe.py): the body was cut to 12–25 % of its faces (BODY_RATIO now ~45 %, ~100k triangles; models.test budget 110k).
    The download's surface is itself bumpy (its dark livery hid it; its own normals follow the bumps): `smooth_normals` gives
    the body (and halo_led) the shading normals of a Laplacian-smoothed copy of itself, corner by corner (SMOOTH 40 iterations,
    λ 2, creases > 60° kept). Tried and dropped: the download's normals (bumpier), normals from a smoothed copy of the
    download by nearest surface (flipped on thin plates: black patches), smoothing the shape itself (`shape=` arg, off: it
    threw the suspension and diffuser about). `stage=source` renders the untouched download; `full=1` = nothing cut down.
    The rain light is no longer cut down (its LED dots scattered).
  - F1 rear lights (qvist.py): the rain light sat 7 mm behind the crash structure's flat rear face (x −2.445): now on it; the
    endplate strips are a `ribbon` along the trailing edge's vertices (a line fitted through the rearmost vertex per 2 cm of
    height): that edge only runs 0.64–0.77 m up at x −2.45 and leans out 4 cm (the old bar went to 0.84 m, into the air).
  - Layers (livery-paint.js): `depthFor(model, template)` = per panel the outer skin (outermost surface toward that side,
    from the model's paint / carbon / halo triangles, a quarter of the paint texture's layout, dilated); the shader paints a
    panel only on the skin (`livSkin`, tolerance 3 cm + more on steep slopes) and covers every surface facing that way by more
    than 0.10 (full at 0.35), the most-faced panel on top (was a blend by facing⁴, which cut texts in two on curves and put
    them on inner surfaces too). Text, logos and shapes are stickers (`stickerOf` / `wrapSticker`): drawn only on the part of
    the skin reachable from their middle without a step (STEP 3.5 cm per texel), laid along it (each pixel takes the flat
    layer's pixel at its arc length from the middle along its row / column), ending where the surface turns past ~63°
    (TURN); stripes and fades stay projected. The race number and the name are stickers too. Shader cache key 'livery-2'.

## Real circuits (2026-11-16; user: real F1 and Formula E circuits in the mock, then "use real names, start with the pilot
## of three", "if the circuits have 3D features such as hills and valleys keep them as is")
- Mock: claude.ai canvas "Gridline Formula E circuits", page Real circuits (all 24 of the 2026 F1 calendar from
  bacinger/f1-circuits (MIT) + 4 of the 11 Formula E venues from OpenStreetMap; the other 7 (Miami, Jeddah, Berlin, Sanya,
  Shanghai, Tokyo, London) have no open data: to trace by hand from the official maps). Data + scripts kept in the
  git-excluded tools/blender/out/real-circuits (work/prep.mjs: smoothed (σ 8 m, Monza 10), started at the mapped start
  line, heights from OpenTopoData every 30 m, DEM outliers > 4 m off the 150 m median dropped, Monaco's tunnel keys dropped
  and its harbour section pinned to harbour level by hand (the DEM reads roofs there); run.mjs: build + checks + AI laps).
- Pilot (in the game; see round 3 for what changed since): `monza` (7.5 m half-width, real heights 18 m), `monaco` (street, 5.5 m, ~50 m climb, `maxWall` 4:
  barriers hug the road, no escape roads; `tunnels` [[1439, 1888]] m: world.js builds walls, a lit ceiling and the hotel on
  top (CONFIG.tunnel); `maxSteer` 0.4 rad: the teams' high-lock Monaco rack, the class's 0.3 turns ~11 m and Loews is 9–10 m
  on the centre line in both OSM and the F1 data), `mexicofe` (Mexico City E-Prix, 5 m: two legs of the stadium section run
  11.3 m apart, flat). Round 2 (2026-11-17; user: Monza's mountains on the track at turn 4 and the last turn, the road
  "joined straight lines instead of splines", buildings on Monaco's track in 3–4 places, the track "too small for the car",
  no tunnel): prep.mjs fits a centripetal Catmull-Rom through the data's points before resampling (σ 4 m: lengths now within
  0.5–1.2 %), roads widened, scenery.js puts the distant hills beyond the circuit's own reach and keeps a building's whole
  footprint off the barriers, ground.js makes no automatic bridge on a real circuit unless the roads really cross (Monaco's
  climb sat on pillars). steerLock(v, assist, spec, max): the car's `maxSteer` (createRace from track.maxSteer; 0 = the
  class's lock: sim-trace identical); lap-optimum keeps its line wider than the lock can turn (K_LOCK). Data: src/sim/circuits-real.js
  (`node tools/real-circuits.mjs tools/blender/out/real-circuits/work`); circuits.js entries `real: true`, `halfWidth`.
  buildTrack takes a circuit's `halfWidth`, the track carries `real`; runoff.js lets a real circuit's shared wall come to
  `RUNOFF.realWall` 0.6 m from the road (no kerb where there's no room). Tests hold real circuits to real-world rules:
  roads don't overlap (2·HW + 1), grid on a ≥ 250 m radius, tightest radius 7.5 m, curvature jump < 0.025, the test driver
  looks 16 m ahead, a shared wall ≥ 0.5 m off the other road, the attack zone 0.6·HW off the line. Next: the other 21 F1 +
  the rest of Formula E in batches (most need the shared-wall rule; Suzuka a bridge).

- Round 3 (2026-11-18; user: only 3 circuits, "no fe real world circuit", Mexico City "too narrow", Monaco's elevation
  "too exaggerated"; then "the standard 12 meter minimum and above for width", "no licensing problems at all"): only
  permissive sources now: outlines bacinger/f1-circuits (MIT), heights EU-DEM (Copernicus, credit) via OpenTopoData scaled to
  the official climb (F1.com "Highs and lows": Monaco 42 m, Monza 12.8 m; the DEM read 50.7 / 18.6 m: roofs, trees) —
  `climb` in prep.mjs; Monaco's DEM is mostly rooftops, so its profile is hand-set at its corners (prep.mjs `profile`,
  steepest 12.6 % before Portier). OpenStreetMap dropped (ODbL): Monza starts at the outline's own first point, Monaco's
  tunnel is placed from its own corners (70 m after Portier to 230 m before the chicane: 1500–1880 m), `mexicofe` removed
  (its outline was OSM's; a Formula E layout needs a hand trace). Widths ≥ 12 m (FIA minimum): Monza 15, Monaco 12.
  TUM racetrack-database (LGPL widths) declined. FastF1 (private elevation check only) needs an F1 account since 3.9
  (F1_USERNAME / F1_PASSWORD): not used; venv kept in tools/blender/out/real-circuits/venv (fastf1 3.9.2, deps pinned ≥ 2
  weeks old). Next (the user's plan): road width along the lap (≥ 12 m, wider where needed), more F1 circuits in batches,
  recognisable landmarks placed by hand (no OSM buildings).
- Round 4, every F1 circuit in the dataset (2026-11-18; user: "lets get the rest of the maps for f1 and fe (all of them or if
  they are a lot 100 at most)"): the other 38 of bacinger/f1-circuits' 40 (the 2026 calendar + historic: Spa, Red Bull Ring,
  Interlagos, Suzuka, … Kyalami, Watkins Glen), 49 circuits in all. tools/blender/out/real-circuits/work/real-list.mjs = [id,
  dataset id, name, street, theme, DEM, climb]; prep.mjs adds them. Heights: eudem25m (Europe, Turkey), ned10m (USGS NED, US,
  bare earth), srtm30m elsewhere (both public domain); scaled to F1.com's "Highs and lows" (2016) where it has the circuit
  (21: Spa 102.2, Red Bull Ring 63.5, Interlagos 43, Suzuka 40.4, Hungaroring 34.7, COTA 30.9, Barcelona 29.6, Baku 26.8,
  Sepang 22, Bahrain 16.9, Silverstone 11.3, Yas 10.7, Shanghai 7.4, Singapore 5.3, Montreal 5.2, Hockenheim 4.3, Mexico 2.8,
  Albert Park 2.6, Sochi 1.9), else the DEM's own; raw SRTM without a figure (Kyalami, Buenos Aires, Jacarepaguá, Jeddah,
  Lusail) smoothed over ±2 keys (its noise made false crests). Suzuka's crossover: prep `bridge` (+5 m on the back straight,
  −3 m under it, over 260 m: 8.3 m apart). Baku: two legs on one boulevard 9–11 m apart in the data → prep `minGap` 14.5
  pushes them ~2 m apart. Lengths within 1 % of the official ones. Street style (walls close): Baku, Singapore, Montreal,
  Albert Park, Sochi, Jeddah (maxWall 8), Miami, Las Vegas; Madring a road course (its run-offs). Racing lines for both
  classes (F1 / FE, racing 2.2 m, ALIEN 0.8 / street 1.5) made in parallel: lap-optimum `LINE_OUT=dir` writes one line per
  file, tools/merge-lines.mjs adds them (152 lines, ~28 min on 11 cores). ALIEN pace / paceOff per circuit scanned (the most
  that stays clean, cold tyres without assists for paceOff). AI without traction control (driving.js feelPedals): new
  `ai.feel.gripThr` 0.9 = it never asks the rears for more torque than their grip × what the cornering leaves / the full
  drive in that gear (it learnt each gear's cap only by spinning once; the real circuits' 1st-gear hairpins spun LEGEND at
  Montreal, Red Bull Ring, Suzuka, Interlagos); invented circuits' assists-off LEGEND laps ±0.2 s, Cobalt / Monaco +1 s, the
  launch unchanged; sim-trace identical (its AI has TC). Known: LEGEND slides (caught) out of Kyalami's tightening 3.7 km
  corner on cold tyres (tyre-temp.test.js allows it). Tests ~3.7 min. The Continue tile shows "n / 49" instead of a dot per
  circuit (> 14). Formula E: no permissive layout data (OSM only); dropped for our own circuits (round 5).
- Round 5 (2026-11-30; user: Mexico / Monaco "make mountain into the track", Suzuka's first turns "a bit more aggressive than
  real life"; then "keep the current circuits with a toggle real circuits (keep in mind licensing with their naming)"):
  ground.js on a real circuit never rises above a road within `capReach` 9 m of its barrier (the slope between two parts at
  different heights came over the lower road: Monaco's hairpin up to 3 m, beside Suzuka's bridge, run-offs at Interlagos /
  Buenos Aires up to 7 m); world.js `retainingWall` = a concrete face from the barrier down to the ground where it then
  drops (scratch audit: terrain mesh vs road / run-off, 0 everywhere now). Invented circuits unchanged (track.real only).
  SRTM circuits: prep.mjs smooths the keys before scaling to an official climb too and limits every slope to 10 %
  (MAX_GRADE; Suzuka 13.7 → 10 %, Buenos Aires `smooth` 8 passes: a park under trees). sim-trace changed only for the 15
  SRTM circuits it moved; ALIEN paceOff sepang 1.07 → 1.05. Names = the town or city only (Spielberg, Austin, Abu Dhabi,
  Singapore, Montréal, Mexico City, Le Castellet, Istanbul, Nürburg, Madrid, Barcelona, Melbourne), no venue brands,
  sponsors' or people's names (blurbs too: no "Senna S", "Mercedes Arena"); ids unchanged. Pref `realCircuits` (default
  on): circuit step `#realSeg` SHOW / HIDE (start-menu.js shown(); the Continue tile's arrows and count, screens.js
  bindSetup takes a list function); smoke checks it. Next: our own circuits, docs/circuit-design-plan.md.

## Gridline's own circuits (2026-11-30; user: design our own circuits "using FIA and other similar tools and rate each
## track we create to a car", then the method from research, "don't forget to incorporate 3D features", "implement")
- docs/circuit-design-plan.md (stages), docs/track-design-method.md (research + the 40 real circuits measured + the method).
  tools/circuit-design: `designs.mjs` = each circuit as straights (m) and corners [turn °, tightest radius, entry, exit
  transition m, bank ° (+ banked / − off-camber)] + `hills` [lap fraction, m] (+ `net: 0` = a figure of eight); `gen.mjs`
  integrates the curvature (clothoid → arc → clothoid); `fit.mjs` closes the loop by nudging angles and straights (seeded
  hill-climb; parts of the road `clear` 106 m / street 62 m apart: the circuits test's two run-offs + 10 m); `build.mjs` →
  src/sim/circuits-designed.js (ctrl every ~6 m + height / bank keys); `anatomy.mjs real|invented|designed` = the numbers.
- 14 circuits (circuits.js `series`): GP 'f1' Vardenne, Kesselberg, Sable Point, Marisport (street walls), Halden Forest,
  Ostra (figure of eight over a bridge); street 'fe' Old Town, Docklands, Expo Grounds, Riverside; 'gt' Brackenfield, Craig
  Hollow, Lowmoor, Westmarch. Game `circuit-rating.js`: SERIES (f1 → every car, fe → the electric, gt → GT), ratedFor,
  offeredIds; circuit step `#rateSeg` RATED FOR <car> / ALL (pref circuitFilter, default rated; unrated rows dimmed in
  ALL); the Continue tile's arrows the same; another car = the first offered circuit if the current one isn't.
  elevation.test.js HILLY includes them (no minimum climb). Mock-ups: claude.ai canvas "Gridline circuit designer".

## Ideas not done yet
- Online leaderboard with replay validation: `docs/leaderboard-plan.md`. Phase 0 done 2026-10-28: replays
  (`src/sim/replay.js`: the game records the player's quantised inputs + settings changes from lights out; replayRun
  drives the race again bit for bit) and deterministic maths (`src/sim/fmath.js`, the sim's `FM.*` in place of Math's
  sin / cos / tan / atan / atan2 / hypot / exp / pow: Node 22 and Electron's V8 15 now give identical sim-trace hashes).
  Decided: Vercel (API + website) + Upstash Redis, top 100 per board with the settings as columns, a ghost viewer.
  Backend (2026-10-29, `leaderboard/`, Vercel project `gridline-leaderboard`, root directory leaderboard, live at
  https://gridline-leaderboard.vercel.app; `.vercelignore` at the repo root uploads only leaderboard/, src/ and
  package.json; `.vercel` / `.env*` are in .git/info/exclude, not the user's .gitignore): `lib/verify.js` verifyRun
  (ranked = time trial, stock car (setup allowed), automatic zones, `SIM_VERSION` equal (src/sim/sim-version.js =
  a hash of src/sim: `npm run sim-version` after every sim change, a test fails otherwise); replays the run, best clean
  flying lap (lap ≥ 2), sectors, the strongest assists / gearbox help used in that lap, server-made compact ghost),
  `lib/boards.js` (anonymous players: name + token (sha256 stored), names unique / filtered; top 100 per board
  `physics:circuit:aero`, one lap per player, trimmed ones' entry / ghost / replay deleted; rate limits per IP),
  `lib/store.js` (Upstash Redis via its env vars, else memory), `api/` register, submit (gzip base64 replay),
  board, ghost (&plain=1 expanded), info; `public/` the website (boards, sector purples, a lap viewer on the circuit
  map: `public/tracks.json` from `npm run tracks`); `node leaderboard/dev.mjs` = the same locally. Tests:
  tests/leaderboard.test.js. Upstash Redis `upstash-kv-byzantine-umbrella` (free) connected 2026-10-29 (KV_REST_API_*);
  `node leaderboard/admin.mjs remove-player <name> | show <circuit> [on|off]` (env from .env.local). The game's side
  (2026-10-29, `online.js`, tests/online.test.js against the real handlers): account in localStorage `gridline.online`
  (name + token, auto-send, best sent per board); main.js `sendLap` after a clean flying lap in a time trial (stock,
  automatic zones, not tainted, faster than the best sent there, server on the same SIM_VERSION) → toast
  (race-messages.js leaderboardMessage); Settings → Tools panel (`online-panel.js`: join, send ON/OFF, open the site,
  leave); time-trial ghost list ONLINE row = the board's fastest lap (looked up only once joined or picked: the game
  doesn't go online by itself), its server-made ghost raced on flying laps. Debug: gridlineDebug.onlineApi(url),
  onlineJoin(name), botDrive() (a test driver on your controls: replayable, unlike the autopilot); smoke
  `GRIDLINE_SMOKE_ONLINE=http://localhost:3100` (with `node leaderboard/dev.mjs`) sends a lap end to end, never to the
  live board. Submitting (2026-10-29; user: a way to submit your laps, the button only when the lap beats the board's
  100th): `lap-runs.js` keeps your best lap per board with its run's replay (gzip base64, localStorage `gridline.runs`,
  only on this SIM_VERSION; status unsent / new P / kept / outside / rejected why) whether joined or not (main.js
  keepLap); sent by itself if joined and sending ON, else: pause menu / results SUBMIT (`#lbPauseBtn` / `#lbResBtn`,
  time trial, unsent, joined, faster than online.cutoff = the 100th's time or room on the board) and the start menu's
  LEADERBOARD screen (`leaderboard-screen.js` `#lbOv`: the account panel, your kept laps with their status, SUBMIT /
  SUBMIT ALL, see the boards). Smoke (GRIDLINE_SMOKE_ONLINE): joined with sending OFF, the pause SUBMIT shows and
  sends (out-submit.png), the screen shows P1 (out-leaderboard.png). Not done: racing a lap other than #1, the boards
  inside the game, Firefox / Safari.
  Keep new sim code on FM.* (never Math.sin etc.) and anything the game writes into the player's
  car going through the replay (inputs via quantizeInput, settings in replay.js FLAGS / PREFS).
- Smarter AI: started 2026-10-19 (see "LEGEND AI and racecraft"); still open: rivals that learn the player's lines.
  (Earlier notes:) parked 2026-10-19 by the user "for later once better game mechanics are made". User beat Northfold in
  1:02.275 (fastest AI solo 67.6 s) with other lines through turns 2–3 and 5–6; LEGEND "feels fair: rewards good tries,
  punishes mistakes", so keep its feel. Cause: `RO` is minimum-curvature and `VP` has no acceleration pass, so the AI
  can't trade entry speed for exit speed (corner pairs, exits onto straights). Plan: (1) minimum-time line (forward
  accel pass from the real drivetrain, optimise RO for lap time, check with AI solo laps; rescale levels so LEGEND's
  lap times stay put unless the user says otherwise), (2) an "ALIEN" level above LEGEND = theoretical max, no
  mistakes, (3) rivals that learn from the player: record the player's line/speed per corner on valid laps, adopt it
  where the player is faster (blended), saved per circuit, toggle + reset in settings.
- Tyre wear + pit stops, more circuits (only CTRL needs changing), halo pillar/mirrors
  as an optional cockpit detail, force feedback via phone vibration.
