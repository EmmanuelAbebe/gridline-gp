# How we design a circuit (method, 2026-11-30)

User: "sometimes it is necessary to have sharp turns, sometimes not so sharp, let's do some research how others have built
tracks or track design theory and figure out a methodology to make good tracks".

## What the research says

Designers' own words are mostly interview remarks, not manuals. They agree on a few things:

- **Start from the purpose and the site.** Hermann Tilke starts every circuit from the site (topography, wind,
  infrastructure, soil), then designs for its cars: a GT-only circuit can be more extreme, an F1 circuit smoother
  (Porsche / Autosport interviews).
- **The overtaking recipe.** "The simplest way is a long straight followed by a sharp corner, which creates a long brake
  zone" (Tilke). His thinking moved from "fast corner onto the straight" to "tight corner onto a long straight into a
  tight corner": a slow exit lets the follower stay close, and the heavy stop at the end is where the pass happens. Ross
  Brawn wants more than that: complexes where a car gets alongside, is forced off the line, and fights back at the next
  corner.
- **Variety.** Clive Bowen (Apex Circuit Design) builds corner sequences that need a spread of set-ups, so no car is
  best everywhere. He puts ~15 corners as the right blend for an F1 circuit.
- **Rhythm and recovery** (racing-game design): a lap is a series of spatial puzzles solved with the least steering,
  braking and throttle. Corners with several clipping points ("compound corners") are the richest. Hard sections need a
  breather after them. Road width is a difficulty dial.
- **Shape tools.** Camber: off-camber corners make the car oversteer, banking the opposite (Tilke). Elevation: crests and
  dips change grip.
- **Smooth curvature.** Roads and railways join straights and arcs with clothoids: the curvature changes linearly with
  distance, so there's no sudden jolt in steering. Real racing lines follow Euler-spiral (clothoid) shapes into the apex.
- **Corner vocabulary** (driving guides): hairpin, chicane, esses, kink, double apex, decreasing radius (tightens: Bahrain
  T9–10), increasing radius (opens: a short entry, a long exit).
- **The FIA** (Appendix O, published yearly on fia.com): width changes as gradual as possible, gradients suited to the
  cars, run-off as a mix of grass, sealed run-off, gravel and barriers. Exact Grade 1 numbers to be read from the current
  edition (stage 1 of docs/circuit-design-plan.md).

## What the real circuits measure (40 outlines from bacinger/f1-circuits, MIT)

A circuit's anatomy, measured on our own tracks with a scratch tool (curvature smoothed over 14 m; a corner = curvature
over 1/300 m, at least 12° of turn; speeds from the F1 AI's profile). Values are p10 / median / p90.

| | Real (40) | Our 9 invented | Spline concepts v2 (14) |
|---|---|---|---|
| Corners per lap | 12 / **15** / 20 | 5 / 11 / 14 | 10 / 14 / 17 |
| Corners per km | 2.3 / **3.1** / 3.7 | 2.0 / 3.3 / 3.7 | 2.4 / 3.0 / 5.3 |
| Slow / medium / fast per lap (median) | **7 / 4 / 3** | 4 / 3 / 2 | 4 / 3 / 5 |
| Tightest radius of a corner, m | 19 / **45** / 110 | 21 / 40 / 106 | 17 / 63 / 133 |
| How far a corner turns | 25° / **79°** / 158° | 26° / 65° / 108° | 28° / 59° / 85° |
| Hairpins (> 120°) per lap | **3.6** | 0.9 | 0.2 |
| Exit transition ÷ entry transition | **0.35 / 1.11 / 4.1** | 0.84 / 1.00 / 1.16 | 0.40 / 1.00 / 1.74 |
| Transition length ÷ radius | 0.16 / **0.71** / 1.78 | 0.08 / 0.38 / 1.13 | 0.20 / 0.54 / 1.26 |
| Longest straight, m | 650 / **976** / 1260 | 505 / 962 / 1000 | 490 / 884 / 1665 |
| Corner before it, km/h (median) | **128** | 176 | 262 |
| Corner after it, km/h (median) | **86** | 102 | 244 |
| Next corner turns the other way | **64 %** | 55 % | 40 % |

What it means:
- **Our invented circuits feel rigid** because every corner is a perfect arc: the exit equals the entry (ratio 1.00
  everywhere), and the transitions are half as long as real ones. Real corners are lopsided: some tighten (ratio 0.35),
  most open up on the way out, and some open a lot (4×).
- **The spline concepts went too far the other way.** Their corners are long and shallow (59° median, almost no hairpins),
  they mostly turn the same way (blobs), and their longest straights end in fast corners: no place to pass.
- **Real circuits are mostly slow corners** (7 of 15), with real hairpins (3–4 a lap), and the longest straight sits
  between a slow or medium exit (~128 km/h) and a heavy stop (~86 km/h). That matches the designers' recipe.

## The method

Design in **corners, not points**. Each corner is a shape with its own sharpness and its own way in and out, built from
curvature. Building from curvature gives exact control over "sharp here, not so sharp there". Placing spline points
(too soft) or drawing arcs (too rigid) doesn't.

1. **Brief.** Car class (sets the grade, width, lap length), theme and site (flat, hills, city), character (fast,
   technical, stop-and-go), and how many overtaking zones (2–3 for a GP circuit).
2. **Skeleton.** Place the overtaking zones first. Each is a slow or medium exit, then a straight (600–1200 m), then a
   heavy stop into a slow corner. Also place the start straight (≥ 500 m to turn 1 for a full grid) and the pit lane.
3. **Corner sequence from a vocabulary.** Every corner has a type and parameters:

   | Type | Turn | Tightest radius | Shape |
   |---|---|---|---|
   | Hairpin | 120–180° | 15–35 m | short entry, longer exit |
   | Slow corner | 60–110° | 20–45 m | |
   | Medium corner | 40–100° | 45–110 m | |
   | Fast sweeper | 30–90° | 110–300 m | long transitions |
   | Kink | < 30° | any | |
   | Chicane | two opposite corners, < 40 m apart | 15–35 m | |
   | Esses | 3–5 alternating medium / fast | 60–200 m | |
   | Double apex | two peaks, same way, < 25 m apart | | |
   | Decreasing radius | | | exit ÷ entry < 0.5 |
   | Increasing radius | | | exit ÷ entry > 2 |

   Each corner sets its entry transition (clothoid), arc and exit transition, so it can be lopsided.
4. **Rhythm rules.**
   - Two thirds of corners turn the other way from the one before.
   - No more than three in a row the same way.
   - A breather (a straight or a kink) after every hard complex.
   - The mix of slow / medium / fast near the real medians (7 / 4 / 3 for a GP circuit, more slow ones on a street
     circuit, more fast ones on a GT "old-school" circuit).
5. **Build.** Integrate the curvature along the lap (clothoid → arc → clothoid per corner, straights in between), close
   the loop with a small correction spread over the straights, then hand the centreline to buildTrack. Heights get the
   same treatment (crests and dips as smooth vertical curves, the grade limits).
6. **Check automatically.**
   - The FIA checker: length, width, start straight, closest other road, gradients.
   - The anatomy: the numbers above against the real circuits' p10–p90 range, flagging anything outside.
   - Overtaking zones: a straight ≥ 600 m from a corner ≤ 150 km/h into a corner ≤ 110 km/h.
   - The circuits test: no kinks (curvature jump), radius ≥ the car's full lock, AI laps clean.
7. **Race test.**
   - A 9-car AI race on 3 seeds: passes, where they happen, hard contacts, cuts. We already measure these.
   - Run-off by simulation (plan stage 3).
8. **Drive it.** You drive it; then go round again from step 3.

## First use (2026-11-30): the 14 mock-up circuits, v3

Built with this method (tools/blender/out/circuit-concepts/v3; user: "don't forget to incorporate 3D features"):
- `gen.mjs`: the centreline from the corner list, integrating the curvature.
- `fit.mjs`: closes the loop by nudging the corners' angles (±~15 %) and the straights as little as possible, keeping
  every part of the road ≥ 2 × half-width + 25 m from the others (a seeded hill-climb).
- `build.mjs`: buildTrack with heights; banked and off-camber corners as bank keys at each corner's middle.
- `designs.mjs`: the 14 designs.

3D in every circuit: climbs to 55 m, crests, a compression, a corkscrew drop, banking to 8°, off-camber corners, a
bridge hump, an underpass, and a figure of eight with a bridge (Ostra). Measured with the anatomy tool, median against
the real circuits:

| | v3 concepts | Real |
|---|---|---|
| Corner turn | 80° | 79° |
| Tightest radius | 40 m | 45 m |
| Exit ÷ entry | 1.26 | 1.11 |
| Next corner the other way | 68 % | 64 % |
| Corner before the longest straight | 96 km/h | 128 km/h |
| Corner after it | 87 km/h | 86 km/h |

Still short of the real circuits:
- 10 corners a lap against 15 (the GT and street ones have 9–13).
- Transitions shorter at the top end (p90 21–37 m against 70–100).
- Fewer long hairpins.

## Next

Build the corner-vocabulary generator (step 5) and the anatomy check (step 6, from the scratch tool) first. Then redo two
concepts with it (one GP, one street) and compare them on the canvas against the v2 splines before doing the other 12.

Sources: Porsche, "Hermann Tilke on how to design a racetrack"; Autosport, "Driven by design: interview with Hermann
Tilke"; Auto Express, "Tilke racetracks: how to design a circuit"; RaceFans / The Race on the Jeddah and Miami designs and
Ross Brawn's view; Game Developer, "A rational approach to racing game track design"; Magnopus, "The art of designing a
memorable race track"; Autocar India, "Five rules that drive racetrack design" (Clive Bowen); Wikipedia, "Transition
curve"; Motorsport Prospects / Flow Racers on corner types; FIA Appendix O (fia.com).
