// A circuit is a closed loop of control points (x, z in metres). Adding one only needs a new entry.
// `landmarks` say where trackside buildings go (render-only): a sample index, or a negative number = metres before
// the start line. `style`: 'permanent' (default) or 'street' (walls close to the road; tuning.js RUNOFF).
// `theme` = the scenery (render-only, game config.js THEMES). `corners()` builds control points from a polygon whose vertices carry a corner radius.
import { M as FM } from './fmath.js';   // (deterministic sin, cos, atan2, hypot …: the same race on every engine)

// Polygon [x, z, radius] → control points: each vertex with r > 0 becomes a circular arc of that radius tangent to
// both straights (points every ~arcStep m), r = 0 passes through the vertex; long straights get midpoints so the
// spline stays straight between corners.
export function corners(poly, arcStep = 12, straightStep = 120) { return layout(poly, arcStep, straightStep).ctrl; }

// The same, plus each vertex's arc (start, middle, end points; one point for r = 0) and turn direction, for course().
function layout(poly, arcStep = 12, straightStep = 120) {
  const M = poly.length, out = [], ends = [], turns = [];
  for (let i = 0; i < M; i++) {
    const [px, pz] = poly[(i - 1 + M) % M], [x, z, r] = poly[i], [nx, nz] = poly[(i + 1) % M];
    let ax = x - px, az = z - pz, bx = nx - x, bz = nz - z;
    const la = FM.hypot(ax, az), lb = FM.hypot(bx, bz); ax /= la; az /= la; bx /= lb; bz /= lb;
    const turn = FM.atan2(ax * bz - az * bx, ax * bx + az * bz);
    turns.push(turn);
    if (!r || Math.abs(turn) < 1e-3) { ends.push([[x, z]]); continue; }
    const t = r * FM.tan(Math.abs(turn) / 2), sx = x - ax * t, sz = z - az * t, side = Math.sign(turn);
    const cx = sx - az * r * side, cz = sz + ax * r * side, a0 = FM.atan2(sz - cz, sx - cx);
    const n = Math.max(2, Math.ceil(r * Math.abs(turn) / arcStep)), arc = [];
    for (let k = 0; k <= n; k++) { const a = a0 + turn * k / n; arc.push([cx + FM.cos(a) * r, cz + FM.sin(a) * r]); }
    ends.push(arc);
  }
  for (let i = 0; i < M; i++) {
    const arc = ends[i], next = ends[(i + 1) % M][0], last = arc[arc.length - 1];
    out.push(...arc);
    const len = FM.hypot(next[0] - last[0], next[1] - last[1]), n = Math.floor(len / straightStep);
    for (let k = 1; k <= n; k++) out.push([last[0] + (next[0] - last[0]) * k / (n + 1), last[1] + (next[1] - last[1]) * k / (n + 1)]);
  }
  return { ctrl: out.map(([x, z]) => [Math.round(x * 10) / 10, Math.round(z * 10) / 10]), ends, turns };
}

// A circuit with hills and banking: polygon vertices [x, z, radius, height, bank] (height in m; bank in degrees, the
// road tilted into the corner: its outside higher; leave it out for none) → { ctrl, heights }. heights = keys in track
// order: [x, z, height, bank] where bank is signed for the track (rad, + = the road rises toward its right, +N):
// the height at every vertex's arc middle, the bank at its start, middle and end (0 at vertices without one). A banked
// arc's bank builds up over `bankRamp` m of the straight before it and goes over the same after it (as on a real oval:
// the straights stay level), unless the straight to the next banked arc is too short for both: then it stays banked.
// track.js turns them into smooth profiles (elevation.js).
export function course(poly, arcStep = 12, straightStep = 120, bankRamp = 70) {
  const { ctrl, ends, turns } = layout(poly, arcStep, straightStep), heights = [], M = poly.length;
  const bankOf = i => -Math.sign(turns[i]) * (poly[i][4] || 0) * Math.PI / 180;   // a right turn (+) banks up toward its left
  // a point `d` m from arc end `p` toward `q`, if the straight p..q is long enough for both ramps (from p's and q's arcs)
  const along = (p, q, d, both) => { const L = FM.hypot(q[0] - p[0], q[1] - p[1]);
    return L > d * (both ? 2 : 1) + 1 ? [p[0] + (q[0] - p[0]) * d / L, p[1] + (q[1] - p[1]) * d / L] : null; };
  poly.forEach(([, , , y = 0], i) => {
    const arc = ends[i], b = bankOf(i), mid = arc[Math.floor(arc.length / 2)];
    const prev = (i - 1 + M) % M, next = (i + 1) % M, pe = ends[prev][ends[prev].length - 1], ns = ends[next][0];
    if (b && arc.length > 1) { const p = along(arc[0], pe, bankRamp, bankOf(prev)); if (p) heights.push([...p, null, 0]); }
    if (arc.length > 1) heights.push([...arc[0], null, b]);
    heights.push([...mid, y, b]);
    if (arc.length > 1) heights.push([...arc[arc.length - 1], null, b]);
    if (b && arc.length > 1) { const p = along(arc[arc.length - 1], ns, bankRamp, bankOf(next)); if (p) heights.push([...p, null, 0]); }
  });
  return { ctrl, heights };
}

import { REAL_OUTLINES } from './circuits-real.js';
import { DESIGNED } from './circuits-designed.js';

export const CIRCUITS = Object.freeze({
  elkmoor: {
    name: 'Elkmoor Park', samples: 1200, theme: 'forest',
    ctrl: [[-200,0],[200,0],[450,0],[560,-40],[590,-140],[540,-230],[440,-250],[360,-200],[300,-260],[220,-330],[100,-340],[0,-280],[-60,-180],[-160,-160],[-280,-220],[-380,-200],[-430,-110],[-380,-20]],
    landmarks: { gantry: 2, grandstand: 1150, pits: 1160 },
    blurb: 'The original: a long left-hand turn 1, a tight hairpin and two fast lefts onto the straight.',
  },
  harrow: {
    name: 'Harrow Downs', theme: 'downs',
    ctrl: corners([[0, 0, 0], [800, 0, 200], [950, 500, 140], [700, 700, 25], [450, 560, 60], [250, 700, 60], [-350, 720, 18],
      [-450, 300, 30], [-300, 250, 25], [-500, 0, 90]]),
    landmarks: { gantry: 2, grandstand: -103, pits: -82 },
    blurb: 'Fast and open: flat-out sweepers, long straights for the slipstream, one hairpin and a chicane.',
  },
  cobalt: {
    name: 'Cobalt Bay', style: 'street', theme: 'harbour',
    ctrl: corners([[100, 0, 0], [450, 0, 20], [450, 200, 22], [700, 200, 18], [700, 450, 25], [300, 450, 15], [300, 320, 20],
      [120, 320, 20], [120, 520, 30], [-200, 520, 18], [-200, 0, 25]]),
    landmarks: { gantry: 2, grandstand: -103, pits: -82 },
    blurb: 'Street circuit: eleven right angles between the blocks. Brake late, square the corners off.',
  },
  marrow: {
    name: 'Marrow Hill', theme: 'woods',
    ctrl: corners([[200, 0, 0], [380, 0, 30], [380, -110, 30], [120, -110, 35], [60, -200, 25], [200, -260, 40], [450, -230, 25],
      [520, -330, 20], [400, -420, 22], [100, -400, 60], [-150, -380, 40], [-250, -250, 35], [-200, -80, 50], [-120, 0, 40]]),
    landmarks: { gantry: 2, grandstand: -103, pits: -82 },
    blurb: 'Twisty: hairpins and esses one after another, short straights. All about traction out of slow corners.',
  },
  northfold: {
    name: 'Northfold', theme: 'moor',
    ctrl: corners([[250, 0, 0], [900, 0, 35], [950, 200, 90], [800, 350, 70], [950, 500, 110], [1300, 600, 25], [1300, 900, 60],
      [600, 900, 150], [-300, 950, 20], [-200, 600, 45], [-350, 350, 40], [-250, 80, 60], [-100, 0, 0]]),
    landmarks: { gantry: 2, grandstand: -103, pits: -82 },
    blurb: 'The long one: a heavy stop into turn 1, fast esses, a long back straight into a hairpin.',
  },
  // ---- hills and banking (course(): [x, z, radius, height, bank°]; elevation.js) ----
  // after a classic forest circuit: a hairpin, down into a dip and flat out up the steep esses, a long climb
  hautvale: {
    name: 'Hautvale', theme: 'forest', landmarks: { gantry: 2, grandstand: -103, pits: -82 },
    ...course([
      [0, 0, 0, 42], [220, 0, 16, 43],                    // line, hairpin right
      [-40, 300, 90, 12],                                  // downhill, left at the bottom (the dip)
      [-60, 450, 100, 26], [-170, 590, 160, 40],           // steep right up, left over the crest
      [-260, 1150, 28, 58], [-390, 1180, 26, 57],          // the long climb, chicane right-left
      [-470, 1420, 24, 40],                                // downhill right hairpin
      [-700, 1250, 0, 26], [-820, 1000, 110, 18], [-800, 820, 110, 18],   // double-apex left
      [-1000, 650, 40, 22], [-1080, 520, 40, 24],          // chicane
      [-1000, 300, 60, 26],                                // right
      [-850, -40, 300, 34],                                // long fast left
      [-520, -40, 22, 38], [-460, 0, 22, 39],              // final chicane
    ]),
    blurb: 'Down to the dip and flat out up the steep esses, a long climb to a chicane, a double-apex left.',
  },
  // a figure of eight: the back straight crosses over the first part on a bridge
  saltcross: {
    name: 'Saltcross', theme: 'downs', landmarks: { gantry: 2, grandstand: -103, pits: -82 },
    ...course([
      [-100, 0, 0, 30], [380, 0, 130, 27],                 // line, fast right
      [500, 150, 70, 24],                                  // right
      [430, 270, 55, 24], [510, 380, 55, 25], [440, 480, 55, 26],   // esses
      [470, 580, 75, 22],                                  // right onto the diagonal
      [200, 700, 0, 10],                                   // under the bridge
      [-420, 1080, 18, 6],                                 // hairpin left
      [100, 1260, 220, 7],                                 // long left
      [480, 1150, 60, 9], [520, 1020, 60, 12],             // double left
      [460, 880, 0, 22],
      [200, 690, 0, 30],                                   // over the bridge
      [-350, 260, 120, 32],                                // fast left
      [-430, 140, 25, 31], [-520, 90, 25, 31],             // chicane
      [-560, 0, 30, 30],                                   // right onto the straight
    ]),
    blurb: 'A figure of eight: esses, under the bridge to a hairpin, a long double left, then back over the bridge.',
  },
  // short and hilly, with a plunging corkscrew
  cantera: {
    name: 'Cantera Hills', theme: 'moor', landmarks: { gantry: 2, grandstand: -103, pits: -82 },
    ...course([
      [100, 0, 0, 20], [460, 0, 300, 24],                  // line, fast left over a crest
      [760, -140, 22, 21],                                 // hairpin left
      [520, -330, 35, 24], [330, -290, 35, 27],            // right, left
      [230, -500, 40, 32],                                 // right
      [-120, -600, 45, 40],                                // left at the top of the hill
      [-280, -380, 300, 54.5],                             // uphill kink
      [-300, -260, 22, 56], [-235, -205, 22, 46],          // the corkscrew: left over the crest, right down the drop
      [-330, -60, 90, 37],                                 // fast downhill sweep
      [-470, 70, 22, 29],                                  // hairpin left
      [-250, 0, 60, 22],                                   // right onto the straight
    ]),
    blurb: 'Climb the hill, a blind left over the crest, then the corkscrew: a right plunging down the drop.',
  },
  // a road course on the site of an old oval (2026-10-23: the oval's banked turns went, user: "no more bending like that,
  // at least not for F1"): the old front straight, the infield, then a hairpin at the end of the back straight
  ironpark: {
    name: 'Ironvale Park', theme: 'downs', landmarks: { gantry: 2, grandstand: -103, pits: -82 },
    ctrl: corners([
      [0, 0, 0], [500, 0, 24],                             // line, the long front straight, left into the infield
      [520, -170, 28], [280, -150, 30],                    // left, right
      [160, -270, 30], [-120, -250, 40],                   // left, right
      [-160, -420, 30],                                    // left onto the back straight
      [-680, -430, 24],                                    // hairpin left at its end: the big stop
      [-620, -230, 35], [-700, -80, 45],                   // right, left
      [-560, 0, 60],                                       // a fast left onto the front straight
    ]),
    blurb: 'Built where an oval once stood: two long straights to draft on, a twisty infield and a hairpin at the end of the back straight.',
  },
  // Gridline's own circuits (2026-11-30; user: design our own to the FIA's rules, graded per car; docs/circuit-design-plan.md,
  // docs/track-design-method.md): built corner by corner (tools/circuit-design: designs.mjs -> circuits-designed.js), with
  // hills, banking and one figure of eight. `series` = the cars it is made for: 'f1' (Grade 1: also the electric and GT cars),
  // 'fe' (street, the electric car), 'gt' (Grade 3, GT cars); start-menu.js shows the ones rated for your car.
  vardenne: {
    name: 'Vardenne', series: 'f1', theme: 'downs', halfWidth: 7.5, landmarks: { gantry: 2, grandstand: -103, pits: -82 },
    ...DESIGNED.vardenne,
    blurb: 'Fast parkland: a heavy stop at turn 1, a banked fast right, quick esses, then the longest straight into a hairpin and a double-apex left.',
  },
  kessel: {
    name: 'Kesselberg', series: 'f1', theme: 'forest', halfWidth: 7.5, landmarks: { gantry: 2, grandstand: -103, pits: -82 },
    ...DESIGNED.kessel,
    blurb: 'Down into a 55 m valley through esses, a banked compression at the bottom, an off-camber left, then the long climb to a hairpin on the crest.',
  },
  sable: {
    name: 'Sable Point', series: 'f1', theme: 'moor', halfWidth: 7.5, landmarks: { gantry: 2, grandstand: -103, pits: -82 },
    ...DESIGNED.sable,
    blurb: 'Desert stop-and-go: long straights into heavy stops, a quick chicane and a banked last corner onto the straight.',
  },
  marisport: {
    name: 'Marisport', series: 'f1', theme: 'harbour', halfWidth: 7, style: 'street', landmarks: { gantry: 2, grandstand: -103, pits: -82 },
    ...DESIGNED.marisport,
    blurb: 'Night harbour between walls: right angles round the docks, a fast sweep along the front, a flyover crest and a hairpin at the end of the quay.',
  },
  halden: {
    name: 'Halden Forest', series: 'f1', theme: 'forest', halfWidth: 7.5, landmarks: { gantry: 2, grandstand: -103, pits: -82 },
    ...DESIGNED.halden,
    blurb: 'Old-school and fast: a 40 m climb through sweeping esses, two banked corners and a long run downhill into a stop.',
  },
  ostra: {
    name: 'Ostra', series: 'f1', theme: 'woods', halfWidth: 7.5, landmarks: { gantry: 2, grandstand: -103, pits: -82 },
    ...DESIGNED.ostra,
    blurb: 'A technical figure of eight: the lap crosses itself on a bridge, with an off-camber left and tight corners linked by short straights.',
  },
  oldtown: {
    name: 'Old Town', series: 'fe', theme: 'harbour', halfWidth: 6, style: 'street', landmarks: { gantry: 2, grandstand: -103, pits: -82 },
    ...DESIGNED.oldtown,
    blurb: 'Up and down a cobbled hill town between walls: right angles, a chicane and a hairpin at the top of the square.',
  },
  docklands: {
    name: 'Docklands', series: 'fe', theme: 'harbour', halfWidth: 6, style: 'street', landmarks: { gantry: 2, grandstand: -103, pits: -82 },
    ...DESIGNED.docklands,
    blurb: 'Warehouses and quays: square corners, a hairpin at the end of the wharf and a hump over the swing bridge.',
  },
  expo: {
    name: 'Expo Grounds', series: 'fe', theme: 'harbour', halfWidth: 6, style: 'street', landmarks: { gantry: 2, grandstand: -103, pits: -82 },
    ...DESIGNED.expo,
    blurb: 'Round the exhibition halls: a banked car-park hairpin, a chicane between the halls and a tight last sector.',
  },
  riverside: {
    name: 'Riverside', series: 'fe', theme: 'harbour', halfWidth: 6, style: 'street', landmarks: { gantry: 2, grandstand: -103, pits: -82 },
    ...DESIGNED.riverside,
    blurb: 'Along the embankment and back: an underpass dip, a chicane by the river and a hairpin at the bridge.',
  },
  bracken: {
    name: 'Brackenfield', series: 'gt', theme: 'downs', halfWidth: 6.5, landmarks: { gantry: 2, grandstand: -103, pits: -82 },
    ...DESIGNED.bracken,
    blurb: 'A club classic with gravel traps: a banked bowl, rolling hills and a hairpin at the end of the back straight.',
  },
  craig: {
    name: 'Craig Hollow', series: 'gt', theme: 'woods', halfWidth: 6.5, landmarks: { gantry: 2, grandstand: -103, pits: -82 },
    ...DESIGNED.craig,
    blurb: 'On a hillside: a 42 m climb, an off-camber left, a corkscrew drop into a banked compression and a blind crest.',
  },
  lowmoor: {
    name: 'Lowmoor', series: 'gt', theme: 'moor', halfWidth: 6.5, landmarks: { gantry: 2, grandstand: -103, pits: -82 },
    ...DESIGNED.lowmoor,
    blurb: 'An old airfield: down the runway into a banked hangar hairpin, a chicane and fast corners across the apron.',
  },
  westmarch: {
    name: 'Westmarch', series: 'gt', theme: 'downs', halfWidth: 6.5, landmarks: { gantry: 2, grandstand: -103, pits: -82 },
    ...DESIGNED.westmarch,
    blurb: 'An endurance lap: two long straights, fast sweepers, a banked right and a short hill section.',
  },
  // Real circuits (2026-11-16; user: "use real names, start with the pilot of three", "if the circuits have 3D features such
  // as hills and valleys keep them as is"; 2026-11-18: "the standard 12 meter minimum and above for width", "no licensing
  // problems at all"): the real outline (bacinger/f1-circuits, MIT) and heights (EU-DEM, scaled to the official climb:
  // circuits-real.js, tools/real-circuits.mjs), at least 12 m wide (`halfWidth`), started at the real start line. `real` marks them for the tests' real-world rules.
  monza: {
    name: 'Monza', real: true, theme: 'woods', halfWidth: 7.5, landmarks: { gantry: 2, grandstand: -103, pits: -82 },
    ...REAL_OUTLINES.monza,
    blurb: 'The temple of speed: flat out through the royal park, three chicanes, the Lesmos, the fast chicane in the woods and the Parabolica onto the line.',
  },
  monaco: {
    name: 'Monaco', real: true, style: 'street', theme: 'harbour', halfWidth: 6, maxWall: 4, maxSteer: 0.4, landmarks: { gantry: 2, grandstand: -103, pits: -82 },
    ...REAL_OUTLINES.monaco,
    blurb: 'Up the hill to Casino Square, down through the hairpin, the tunnel along the harbour and round the swimming pool. No room at all.',
  },
  // the rest of the dataset (2026-11-18, user: "lets get the rest of the maps"): heights scaled to F1.com's official
  // climb where it gives one, else the terrain data's own (tools/blender/out/real-circuits/work/real-list.mjs)
  spa: {
    name: 'Spa', real: true, theme: 'forest', halfWidth: 7.5, landmarks: { gantry: 2, grandstand: -103, pits: -82 },
    ...REAL_OUTLINES.spa,
    blurb: 'Down to La Source, through Eau Rouge and up Raidillon, the Kemmel straight, Pouhon and the Bus Stop: 102 m of climb in the Ardennes.',
  },
  redbullring: {
    name: 'Spielberg', real: true, theme: 'downs', halfWidth: 7.5, landmarks: { gantry: 2, grandstand: -103, pits: -82 },
    ...REAL_OUTLINES.redbullring,
    blurb: 'A short lap in the Styrian hills: three heavy stops uphill and down, then two fast rights back to the line.',
  },
  interlagos: {
    name: 'São Paulo', real: true, theme: 'downs', halfWidth: 7.5, landmarks: { gantry: 2, grandstand: -103, pits: -82 },
    ...REAL_OUTLINES.interlagos,
    blurb: 'Anticlockwise in a bowl: the S-bends down the hill, the infield, and the long climb past the pits.',
  },
  suzuka: {
    name: 'Suzuka', real: true, theme: 'woods', halfWidth: 7.5, landmarks: { gantry: 2, grandstand: -103, pits: -82 },
    ...REAL_OUTLINES.suzuka,
    blurb: 'A figure of eight: the esses, the two quick rights, the hairpin, Spoon, under the bridge to 130R and the chicane.',
  },
  hungaroring: {
    name: 'Mogyoród', real: true, theme: 'downs', halfWidth: 7.5, landmarks: { gantry: 2, grandstand: -103, pits: -82 },
    ...REAL_OUTLINES.hungaroring,
    blurb: 'Twisty and dusty in a valley outside Budapest: one straight and corner after corner.',
  },
  cota: {
    name: 'Austin', real: true, theme: 'downs', halfWidth: 7.5, landmarks: { gantry: 2, grandstand: -103, pits: -82 },
    ...REAL_OUTLINES.cota,
    blurb: 'Up the hill to the hairpin at turn 1, the esses, the long back straight and a stadium section.',
  },
  barcelona: {
    name: 'Barcelona', real: true, theme: 'downs', halfWidth: 7.5, landmarks: { gantry: 2, grandstand: -103, pits: -82 },
    ...REAL_OUTLINES.barcelona,
    blurb: 'Every kind of corner: the long right at turn 3, the blind right over the crest and the last fast sweep.',
  },
  baku: {
    name: 'Baku', real: true, style: 'street', theme: 'harbour', halfWidth: 6, landmarks: { gantry: 2, grandstand: -103, pits: -82 },
    ...REAL_OUTLINES.baku,
    blurb: 'The longest flat-out run on the calendar past the old city walls, and the castle section barely wide enough for two.',
  },
  sepang: {
    name: 'Sepang', real: true, theme: 'woods', halfWidth: 7.5, landmarks: { gantry: 2, grandstand: -103, pits: -82 },
    ...REAL_OUTLINES.sepang,
    blurb: 'Two long straights joined by a hairpin, the fast esses and tropical heat.',
  },
  bahrain: {
    name: 'Bahrain', real: true, theme: 'moor', halfWidth: 7.5, landmarks: { gantry: 2, grandstand: -103, pits: -82 },
    ...REAL_OUTLINES.bahrain,
    blurb: 'In the desert at Sakhir: heavy stops into long straights, and a fast drop through turn 10.',
  },
  silverstone: {
    name: 'Silverstone', real: true, theme: 'downs', halfWidth: 7.5, landmarks: { gantry: 2, grandstand: -103, pits: -82 },
    ...REAL_OUTLINES.silverstone,
    blurb: 'An old airfield: Copse, Maggotts, Becketts and Chapel flat out, Stowe and Club.',
  },
  yasmarina: {
    name: 'Abu Dhabi', real: true, theme: 'harbour', halfWidth: 7.5, landmarks: { gantry: 2, grandstand: -103, pits: -82 },
    ...REAL_OUTLINES.yasmarina,
    blurb: 'Round the marina and under the hotel: long straights, a twisty last sector.',
  },
  shanghai: {
    name: 'Shanghai', real: true, theme: 'downs', halfWidth: 7.5, landmarks: { gantry: 2, grandstand: -103, pits: -82 },
    ...REAL_OUTLINES.shanghai,
    blurb: 'The ever-tightening snail of turn 1 and the longest back straight into a hairpin.',
  },
  singapore: {
    name: 'Singapore', real: true, style: 'street', theme: 'harbour', halfWidth: 6, landmarks: { gantry: 2, grandstand: -103, pits: -82 },
    ...REAL_OUTLINES.singapore,
    blurb: 'Through the city at night: wall-lined right angles, a bridge and the bay.',
  },
  montreal: {
    name: 'Montréal', real: true, style: 'street', theme: 'woods', halfWidth: 6, landmarks: { gantry: 2, grandstand: -103, pits: -82 },
    ...REAL_OUTLINES.montreal,
    blurb: 'On an island in the St Lawrence: chicanes, a hairpin, the long straight and the wall of champions.',
  },
  hockenheim: {
    name: 'Hockenheim', real: true, theme: 'forest', halfWidth: 7.5, landmarks: { gantry: 2, grandstand: -103, pits: -82 },
    ...REAL_OUTLINES.hockenheim,
    blurb: 'Through the forest to the hairpin, back up to the stadium.',
  },
  mexico: {
    name: 'Mexico City', real: true, theme: 'downs', halfWidth: 7.5, landmarks: { gantry: 2, grandstand: -103, pits: -82 },
    ...REAL_OUTLINES.mexico,
    blurb: 'At 2,200 m the air is thin: a huge straight, the esses and the stadium through the old Peraltada.',
  },
  melbourne: {
    name: 'Melbourne', real: true, style: 'street', theme: 'woods', halfWidth: 6, landmarks: { gantry: 2, grandstand: -103, pits: -82 },
    ...REAL_OUTLINES.melbourne,
    blurb: 'Round the lake in Albert Park: quick, smooth and lined with walls.',
  },
  sochi: {
    name: 'Sochi', real: true, style: 'street', theme: 'harbour', halfWidth: 6, landmarks: { gantry: 2, grandstand: -103, pits: -82 },
    ...REAL_OUTLINES.sochi,
    blurb: 'Round the Olympic park by the Black Sea: a long curving turn 3 and right angles.',
  },
  paulricard: {
    name: 'Le Castellet', real: true, theme: 'moor', halfWidth: 7.5, landmarks: { gantry: 2, grandstand: -103, pits: -82 },
    ...REAL_OUTLINES.paulricard,
    blurb: 'In the Provence hills: the Mistral straight, broken by a chicane, and Signes flat out.',
  },
  nurburgring: {
    name: 'Nürburg', real: true, theme: 'forest', halfWidth: 7.5, landmarks: { gantry: 2, grandstand: -103, pits: -82 },
    ...REAL_OUTLINES.nurburgring,
    blurb: 'The modern track in the Eifel: up and down, the stadium section and the last chicane.',
  },
  imola: {
    name: 'Imola', real: true, theme: 'woods', halfWidth: 7.5, landmarks: { gantry: 2, grandstand: -103, pits: -82 },
    ...REAL_OUTLINES.imola,
    blurb: 'Anticlockwise along the river: Tamburello, Acque Minerali, Rivazza, up and down the hills.',
  },
  portimao: {
    name: 'Portimão', real: true, theme: 'moor', halfWidth: 7.5, landmarks: { gantry: 2, grandstand: -103, pits: -82 },
    ...REAL_OUTLINES.portimao,
    blurb: 'A rollercoaster in the Algarve: blind crests and drops, the last corner climbing onto the straight.',
  },
  mugello: {
    name: 'Mugello', real: true, theme: 'woods', halfWidth: 7.5, landmarks: { gantry: 2, grandstand: -103, pits: -82 },
    ...REAL_OUTLINES.mugello,
    blurb: 'In the Tuscan hills: a long straight over a crest into San Donato, then fast sweeping corners.',
  },
  istanbul: {
    name: 'Istanbul', real: true, theme: 'moor', halfWidth: 7.5, landmarks: { gantry: 2, grandstand: -103, pits: -82 },
    ...REAL_OUTLINES.istanbul,
    blurb: 'Anticlockwise on a hillside: the drop into turn 1 and the four-apex turn 8.',
  },
  zandvoort: {
    name: 'Zandvoort', real: true, theme: 'downs', halfWidth: 7.5, landmarks: { gantry: 2, grandstand: -103, pits: -82 },
    ...REAL_OUTLINES.zandvoort,
    blurb: 'Among the dunes by the North Sea: narrow, old and quick.',
  },
  magnycours: {
    name: 'Magny-Cours', real: true, theme: 'downs', halfWidth: 7.5, landmarks: { gantry: 2, grandstand: -103, pits: -82 },
    ...REAL_OUTLINES.magnycours,
    blurb: 'In the middle of France: the Adelaide hairpin, the Nürburg chicane and the Imola chicane.',
  },
  estoril: {
    name: 'Estoril', real: true, theme: 'moor', halfWidth: 7.5, landmarks: { gantry: 2, grandstand: -103, pits: -82 },
    ...REAL_OUTLINES.estoril,
    blurb: 'Near Lisbon: a long straight, a hairpin and the fast Parabólica onto the line.',
  },
  jacarepagua: {
    name: 'Rio de Janeiro', real: true, theme: 'harbour', halfWidth: 7.5, landmarks: { gantry: 2, grandstand: -103, pits: -82 },
    ...REAL_OUTLINES.jacarepagua,
    blurb: 'By the lagoon in Rio: long fast curves and heat.',
  },
  jeddah: {
    name: 'Jeddah', real: true, style: 'street', theme: 'harbour', halfWidth: 6, maxWall: 8, landmarks: { gantry: 2, grandstand: -103, pits: -82 },
    ...REAL_OUTLINES.jeddah,
    blurb: 'Along the Red Sea: the fastest street circuit, flat-out sweeps between the walls.',
  },
  miami: {
    name: 'Miami', real: true, style: 'street', theme: 'harbour', halfWidth: 6, landmarks: { gantry: 2, grandstand: -103, pits: -82 },
    ...REAL_OUTLINES.miami,
    blurb: 'Round the stadium: long straights and a tight chicane under the motorway.',
  },
  losail: {
    name: 'Lusail', real: true, theme: 'moor', halfWidth: 7.5, landmarks: { gantry: 2, grandstand: -103, pits: -82 },
    ...REAL_OUTLINES.losail,
    blurb: 'In the desert north of Doha: medium and fast corners one after another.',
  },
  madring: {
    name: 'Madrid', real: true, theme: 'downs', halfWidth: 6, landmarks: { gantry: 2, grandstand: -103, pits: -82 },
    ...REAL_OUTLINES.madring,
    blurb: 'Madrid\'s new circuit round the exhibition halls: a steeply banked long left.',
  },
  lasvegas: {
    name: 'Las Vegas', real: true, style: 'street', theme: 'harbour', halfWidth: 6, landmarks: { gantry: 2, grandstand: -103, pits: -82 },
    ...REAL_OUTLINES.lasvegas,
    blurb: 'Down the Strip at night: very long straights between the casinos.',
  },
  indianapolis: {
    name: 'Indianapolis', real: true, theme: 'downs', halfWidth: 7.5, landmarks: { gantry: 2, grandstand: -103, pits: -82 },
    ...REAL_OUTLINES.indianapolis,
    blurb: 'The road course inside the oval: the infield, then the banked last corner onto the main straight.',
  },
  buenosaires: {
    name: 'Buenos Aires', real: true, theme: 'downs', halfWidth: 7.5, landmarks: { gantry: 2, grandstand: -103, pits: -82 },
    ...REAL_OUTLINES.buenosaires,
    blurb: 'In a city park: long fast curves and a hairpin.',
  },
  kyalami: {
    name: 'Midrand', real: true, theme: 'downs', halfWidth: 7.5, landmarks: { gantry: 2, grandstand: -103, pits: -82 },
    ...REAL_OUTLINES.kyalami,
    blurb: 'Up on the highveld near Johannesburg: up and down, fast and flowing.',
  },
  watkinsglen: {
    name: 'Watkins Glen', real: true, theme: 'forest', halfWidth: 7.5, landmarks: { gantry: 2, grandstand: -103, pits: -82 },
    ...REAL_OUTLINES.watkinsglen,
    blurb: 'In the woods of upstate New York: the Esses, the back straight and the Boot.',
  },
});
// every circuit carries its key as `id`
for (const [id, c] of Object.entries(CIRCUITS)) /** @type {{ id: string }} */ (/** @type {unknown} */ (c)).id = id;
