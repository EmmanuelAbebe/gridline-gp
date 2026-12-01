# Our own circuits, built to the FIA's rules and graded per car (plan, 2026-11-30)

User: "how about we design our own track using FIA and other similar tools and rate each track we create to a car. so we
can create an F1 circuit/grid for f1 cars and gt grid for gt cars and so on … instead of trying to navigate licensing problems".

## Why

Real circuits brought three problems we can't fix cleanly: there's no open data for the surroundings (barriers, run-off,
grandstands), the terrain data is wrong in places (Monaco is mostly rooftops), and Formula E has no layout data at all.
On a circuit we design ourselves, everything is ours: the road, the heights, the run-off and the scenery come from one
design, so they always agree. Nothing needs a licence, and the FIA's published rules stand in for "realistic".

## What the FIA gives us (facts and rules, used in our own words)

- **Appendix O of the International Sporting Code** (circuit rules, published free on fia.com): circuit grades 1–6, and
  per grade the length, track width, start straight, gradients, run-off, barriers, kerbs, debris fences, the pit lane and
  the marshal posts. We read it and turn the numbers into our own data table; no text is copied. Numbers known so far,
  all to be confirmed against the current edition:
  - Grade 1 (F1): new circuits 3.5–7 km, track at least 12 m wide, wider at the start.
  - Grades are set by the cars' weight-to-power ratio: Grade 1 below ~1 kg/hp (F1); Grade 2 ~1–2 kg/hp (F2, Formula E
    class cars, top GT prototypes); Grade 3 ~2–3 kg/hp (F3, GT3); Grade 4 above ~3 kg/hp (touring cars, club racing).
    Grades 5 and 6 cover off-road and rallycross, so we leave them out.
- **The FIA's Circuit Safety Analysis System (CSAS)**: the FIA's own software to size run-off from simulated cars
  leaving the track. It isn't public, so we build our own version on our physics (stage 3).
- **CIK-FIA karting rules** (kart tracks: ~700–1700 m, 8–10 m wide; to confirm) for when karts arrive.

## Stages

Each stage is tested and measured. Existing circuits and the physics trace stay unchanged unless a stage says so.

### 1. The standard as data + a checker
- `src/sim/circuit-standard.js`: `GRADES` = Appendix O's numbers per grade (length, widths, gradients, start straight,
  pit lane, run-off per corner speed, barrier type per impact speed). `CAR_GRADE`: each class names the grade it needs
  (F1 → 1, Formula E → 2, GT → 3, kart → CIK).
- `checkCircuit(track, grade)` → a list of findings ("turn 4: run-off 38 m, grade 1 needs 55 m at 210 km/h"),
  each tagged error or warning.
- Run it on the nine invented circuits and print a report. It's the first measurement of how far they are from the rules.
  Nothing changes yet.

### 2. Road width and features along the lap
- A circuit's width can vary along the lap (wider at the start and in braking zones, as real circuits are).
  `halfWidth` becomes a list of [metres, width]. Today it's one number.
- Per-section features on the design, the same shape the real-circuit details file would have had: kerb type, sausage
  kerbs, pit wall, grandstands, bridges, tunnels.

### 3. Run-off by simulation (our CSAS)
- For each stretch, send the car of the circuit's grade off the road in the ways real cars leave it: brake failure in a
  braking zone, a spin at the apex, running wide on the exit, and contact under braking. Use the real chassis, at the
  class's AI speeds.
- From where those paths go, size the run-off: tarmac or gravel deep enough to bring the car down to the barrier's
  rated impact speed. Then pick the barrier by impact speed and angle (TecPro, tyre wall, Armco, concrete), and add a
  debris fence where the stands or the public are close.
- This replaces runoff.js's corner-speed classes for designed circuits only (`runoff: 'designed'`). The old circuits
  keep theirs, so sim-trace stays identical.
- Measured: every designed circuit's failure paths end before the barrier, or reach it below its rated speed.

### 4. The grade per car (the rating)
- `rateCircuit(track)`: for each car class, does the circuit meet that class's grade? Checked on the layout (stage 1)
  and on the run-off at that class's speeds (stage 3). An F1 circuit is fine for GT cars. A GT circuit may fail for the
  F1: run-off sized for slower cars, a straight too short to start an F1 field on.
- Plus how it drives for that car: lap time, top speed, share of the lap flat out, hardest braking, overtaking chances
  (long straights into slow corners). These are numbers from AI laps, shown as the circuit's card per class.
- The circuit picker only offers circuits rated for the chosen car. A "show all" toggle would mark the rest UNRATED.

### 5. The circuit designer (canvas mock-ups first, the user's pick)
- A tool to make circuits: corners as [x, z, radius, height, bank] (today's `course()` format), the width along the
  lap, the start line, the pit lane, and the features. Live alongside it:
  - the checker's findings for the target grade;
  - the generated run-off;
  - the heights' slopes and crests;
  - an AI test lap.
- First as a developer tool that writes `src/sim/circuits.js` entries. Later, perhaps, a player-facing editor with
  sharing; that comes after the catalogue.
- Scenery stays generated from the design. Landmarks are placed in the designer.

### 6. The catalogue: a grid of circuits per class
- **F1 (Grade 1):** permanent circuits of different characters, such as fast and flowing, stop-and-go, a hilly forest
  circuit and a night street circuit. The existing nine are reworked to the standard where they fail it, or kept as
  "classic" layouts.
- **Formula E (Grade 2 street):** city circuits 2–3 km long, tight, with walls close to the road, attack-mode zones and
  harbour or downtown themes.
- **GT (Grade 3):** longer, older-style circuits with more gravel, plus the F1 circuits' shorter variants.
- **Karts (CIK):** small, tight circuits, when the kart class exists.
- Layout variants on one site (a GP circuit, a short circuit, a national circuit) give several circuits per class from
  one set of scenery, the way real venues do.

### 7. Grids and seasons
- A championship per class: a calendar from the circuits rated for it, the field of that class, and points.

## Depends on
- GT and kart classes don't exist yet. Car classes step 3+ (docs/car-classes-plan.md) has to land before their grids
  and their real ratings. Until then, F1 and Formula E are rated.

## Decided (2026-11-30)
- The 40 real circuits stay, behind a Real circuits SHOW / HIDE toggle (default SHOW), named after their town or city only.
- First catalogue: 6 GP hybrid (Grade 1), 4 GP electric (street), 4 GT (Grade 3); mock-ups first, on the claude.ai canvas
  "Gridline circuit designer" (A catalogue, B circuit step rated for your car, C circuit card + grades, D the designer,
  E run-off by simulation).
- Layouts are splines (user: arcs + straights looked "so rigid", then "redo the circuits using splines"): each concept is
  drawn freehand as spline handles (any units, scaled to its target length); the track's centripetal Catmull-Rom runs
  through them, so every bend sweeps and tightens / opens gradually; chosen handles are "tight spots" (two more handles
  16–45 m before and after it) for hairpins and chicanes; the start sits mid main straight. Concepts:
  tools/blender/out/circuit-concepts/v2 (defs.mjs handles, tight.mjs, build.mjs → out.json: lengths, tightest radius
  12–18 m, closest other road ≥ 72 m, all built with buildTrack). The designer (canvas D) edits handles, not corners.

## Open decisions (the user's, from before)
1. **The 40 real circuits:** they are licence-clean (MIT outlines, public-domain or credit-only heights), but their
   surroundings are generic. The options:
   - keep them as they are, but stop adding more;
   - hide them behind a "real circuits" toggle;
   - remove them once our own catalogue is big enough.
2. **Which stage first:** recommended stage 1, then the designer mock-ups, since the checker shapes everything after it.
3. **How many circuits per class** in the first catalogue (suggested: 6 F1, 4 Formula E, 4 GT).
