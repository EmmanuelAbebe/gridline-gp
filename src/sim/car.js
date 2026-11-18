// Car state, where a car is on the track (nearest sample, lateral offset), walls and surface.
import { EV, BARRIER, BARRIERS, ROUGH, OFFTRACK, WALLS } from './tuning.js';
import { surfaceAt } from './runoff.js';
import { wrapA, wrapIdx, speedOf } from './math.js';
import { gridSlot, headingAt } from './track.js';
import { emit } from './events.js';
import { pitState } from './pit.js';
import { STOCK } from './spec.js';   // (the type's default: createRace gives each car its class's stock)
import { M as FM } from './fmath.js';   // (deterministic sin, cos, atan2, hypot …: the same race on every engine)
/** @typedef {import('./types.js').Car} Car */
/** @typedef {import('./types.js').Race} Race */
/** @typedef {import('./types.js').Track} Track */

// Nearest-sample search (full scan, or a window around the last index). Returns the previous index.
/** @param {Track} track @param {Car} c @returns {number} */
export function locate(track, c, full) {
  const { N, PX, PZ, NX, NZ } = track;
  let best = 1e18, bi = c.idx;
  if (full) { for (let i = 0; i < N; i++) { const dx = c.x-PX[i], dz = c.z-PZ[i], d = dx*dx+dz*dz; if (d < best) { best = d; bi = i; } } }
  else for (let o = -24; o <= 24; o++) { const i = wrapIdx(c.idx+o, N), dx = c.x-PX[i], dz = c.z-PZ[i], d = dx*dx+dz*dz; if (d < best) { best = d; bi = i; } }
  const old = c.idx; c.idx = bi;
  c.lat = (c.x-PX[bi])*NX[bi] + (c.z-PZ[bi])*NZ[bi];
  return old;
}

// Every field a car has, grouped by the module that owns it (a field added anywhere else is a bug: tsc checks it).
/** @param {Track} track @param {import('./drivers.js').Driver} driver @param {number} slot @param {() => number} rng */
export function createCar(track, driver, slot, rng, spec = STOCK) {
  const { PX, PZ, NX, NZ } = track, { idx, lat } = gridSlot(track, slot);
  const c = { player: false, ...driver, slot,
    // physics: position, heading, speed, nearest sample / lateral offset (locate), steering (-1..1 after shaping)
    idx, x: PX[idx] + NX[idx]*lat, z: PZ[idx] + NZ[idx]*lat, h: headingAt(track, idx), v: 0, lat, steer: 0, roll: 0,
    // pedals as applied this step (driving.js / pit.js: brake lights, HUD, sound)
    thr: 0, brake: 0,
    // walls and contact (car.js resolveWalls, collide.js); surface under the car (updateSurface)
    wallHit: false, touching: false, wasTouching: false, wingLoad: [0, 0], wingHit: [0, 0], climbed: 0,   // collide.js, this touch: each front wing half's push (left, right), how far a wheel has climbed (m/s up)
     onKerb: false, offTrack: false, surface: 'track',
    // off track: tyre dirt 0..1, depth in a gravel trap, beached (stuck in gravel, waiting for the marshals);
    // beachClock = race time of the last updateBeached (null before the first)
    // air: airborne.js, null on the ground
    air: /** @type {import('./airborne.js').Air} */ (null), upset: /** @type {{ pitch: number, roll: number }} */ (null),   // upset: on its side / back after a flip
    dirt: 0, gravelDepth: 0, beached: false, beachedAt: 0, stuckT: 0, beachClock: null,
    // performance spec (spec.js): its class's stock car, or the player's garage setup + mods (set by the game before the start)
    spec,
    // drivetrain (vehicle.js): gear 1..8, -1 = reverse; autoShift = automatic gearbox; downQueue = manual downshifts waiting for the revs; slip = slipstream 0..1
    // movedOff: has driven off once (reverse can be selected from then on); revT: s brake + gas held at a standstill
    rearSpin: 0,   // chassis.js: the rear wheels' wheelspin 0..1 (CHASSIS.spin)
    // chassis.js, dampers off stock (spec.damp): the body's roll on these dampers and on the stock ones (load transfer
    // m/s² taken by the springs, its rate), its pitch (p, pv, p0, pv0: the same for the lengthways transfer), a kerb's
    // lingering grip loss
    damp: /** @type {{ x: number, v: number, x0: number, v0: number, p: number, pv: number, p0: number, pv0: number, kerb: number }} */ (null),
    gear: 1, rpm: 0, shiftT: 0, autoShift: true, autoDown: false, downQueue: 0, drive: 0, slip: 0, slipBy: null, movedOff: false, revT: 0,
    // active aero (active-aero.js): wings open 0..1 (straight mode); overtake mode: seconds left this lap, on, lap detected
    // boostAuto: a player car using overtake mode the way the AI does (the game's AUTO setting)
    // aeroAuto: the wings open by themselves (every AI car; the player's unless Straight mode is BUTTON), else they open
    // when the driver asks (aeroWant) inside a zone
    aeroOpen: 0, boostLeft: 0, boostOn: false, boostLap: 0, boostAuto: false, aeroAuto: true, aeroWant: false,
    // the power unit's battery (vehicle.js ers): charge (J), harvested this lap (J), the lap that counts, kW now (+ deploying)
    // energy.js (an electric car in a race): the battery at the last crossing of the line, what the last lap took (J),
    // the saving 0..1 it makes: metres before a braking point to lift and coast, the motor power's share
    energyMark: 0, energyLast: 0, save: 0, liftM: 0, powerK: 1,
    // attack.js (Formula E): activations left, armed, the next loop of the zone, seconds left of this one, on, the lap the
    // AI decided on; the front motor driving (attack mode or the start: awdStart until past attack.start)
    attackUses: 0, attackArmed: false, attackLoop: 0, attackLeft: 0, attackOn: false, attackLap: 0, awd: false, awdStart: false,
    soc: spec.cls.ers.store * spec.cls.ers.start, harvested: 0, ersLap: 0, ersKw: 0, deploy: 1,
    // the ECU (ecu.js): mode '' (none: ERS.map, every AI car) / 'auto' / 'manual', the map (ECU.maps index), the braking
    // points learnt from this car's driving (metres to the next per sample; null = the track's), this lap's starts
    biasAdj: 0,   // chassis.js: the brake bias moved on the wheel during the race (front share, + = forward)
    ecuMode: '', ecuMap: Number(spec.cls.ecu.start), ecuBrk: /** @type {Float32Array} */ (null), ecuStarts: /** @type {number[]} */ ([]), ecuLap: 0, ecuBraking: false,
    // chassis (chassis.js): lateral speed (m/s, + = right), yaw rate (rad/s), last longitudinal accel,
    // how saturated each axle is (0..1), lock-up / wheel spin flags; assists (ASSISTS levels, set by createRace / the game)
    vy: 0, yawRate: 0, ax: 0, ay: 0, slideF: 0, slideR: 0, lockF: false, lockR: false, spinR: false, assists: null,
    // an AI driver without ABS / traction control (driving.js feelPedals): what it has learnt the car takes, brake pedal
    // (straight-line) and throttle per gear, and how much it is holding back right now
    feelBrake: Number(spec.cls.ai.feel.brake), feelBrakeNow: 1, feelThr: /** @type {number[]} */ (null), feelThrNow: 1, feelLag: /** @type {number[]} */ (null), feelSpun: false,
    // trail: lateral offset and time when this car last passed each track sample (its wake, for slipstream)
    trailLat: new Float32Array(track.N), trailT: new Float32Array(track.N).fill(-1),
    // player driving (driving.js drivePlayer): smoothed steering input (null until the first player step); the steering
    // assist's state (steer-assist.js: self-steer, limit in degrees, countersteer share; null until it first steers)
    // padAssist = the steering assist's preset steering this step ('' = none: the leaderboard shows the lap with it)
    // relaxF / relaxR (chassis.js): the slip angle each axle's tyres work at with their lag (null = start from the wheel's own)
    relaxF: /** @type {number} */ (null), relaxR: /** @type {number} */ (null),
    frontLock: 0, rearLock: 0,  // chassis.js: each axle's slip ratio under braking 0 (rolling) .. 1 (locked) (CHASSIS.lock)
    steerIn: null, padAssist: '', sa: /** @type {{ self: number, limit: number, counter: number }} */ (null),
    // AI (driving.js driveAI): line offset, own line bias, mistake = share too fast until mistakeEnd, passing,
    // dirtyK = corner-speed factor in dirty air (smoothed); racecraft: pressure 0..1 (a car close behind), defending
    // to the apex sample defendTo on defendSide (defendZone = the corner last decided for)
    offset: lat, bias: (rng()-0.5)*1.0, mistake: 0, mistakeEnd: -1, passBy: null, passSide: 1, aiT: -1, dirtyK: 1,
    pressure: 0, defendTo: -1, defendSide: 1, defendZone: -1, alienK: 1,   // alienK: ALIEN's pace in traffic (driving.js)
    maxSteer: 0,   // rad: the circuit's steering rack (track.maxSteer: Monaco's high-lock rack), 0 = the class's own lock
    // track limits (limits.js): offences counted (strikes in a race), penalty seconds, current / last lap invalid; the off
    // being timed, places owed, the best clean pass per sample (s), the last step's time, the last contact's, events read
    cuts: 0, penalty: 0, lapInvalid: false, lastLapInvalid: false,
    off: /** @type {{ p0: number, t0: number, v0: number, back: number, spin: boolean, contact: boolean, ahead: any[] } | null} */ (null),
    owe: /** @type {{ car: any, by: number }[]} */ ([]), limBest: /** @type {Float32Array | null} */ (null), limT: 0, limHit: -Infinity, limSeen: 0,
    // timing (race.js)
    lap: 0, finished: false, finishTime: 0, finishLap: 0, lapStart: 0, lastLap: 0, bestLap: Infinity, cpT: [], lastCp: -1,
    // fuel, tyres, damage, pit stops (pit.js)
    ...pitState(slot),
    // things that happened this step ({ type: EV.*, ...details }, events.js); the game drains this queue
    events: [] };
  locate(track, c, true);
  return c;
}

// The barrier on the car's side at its sample (runoff.js). A hit keeps BARRIERS[type].keep of the speed (a tyre wall
// soaks up more than concrete, which the car glances off). Returns the new hit's EV.WALL event (impact speed, `hard` =
// how hard it felt for sound and shake, `front` = nose-on share for damage), else null.
// lane = [inner, outer] m from the centre line instead (a car in the pit lane: pit.js laneWalls; concrete walls).
/** @param {Track} track @param {Car} c @param {number[]} [lane] */
export function resolveWalls(track, c, lane = null) {
  const { NX, NZ } = track, R = track.runoff[c.lat < 0 ? 0 : 1], lim = R.wall[c.idx] - WALLS.clearance;
  const lo = lane ? lane[0] + WALLS.clearance : -lim, hi = lane ? lane[1] - WALLS.clearance : lim;
  if (c.lat >= lo && c.lat <= hi) { c.wallHit = false; return null; }
  const s = c.lat > hi ? 1 : -1, over = s > 0 ? c.lat - hi : lo - c.lat;
  c.x -= NX[c.idx]*s*over; c.z -= NZ[c.idx]*s*over; c.lat = s > 0 ? hi : lo;
  let th = headingAt(track, c.idx);           // nudge the heading back along the wall
  let hit = null;
  if (!c.wallHit) {
    const B = BARRIERS[lane ? BARRIER.concrete : R.barrier[c.idx]] || BARRIERS[0];
    hit = { impact: Math.abs(c.v * FM.sin(c.h - th)), hard: B.hard, front: Math.abs(FM.sin(c.h - th)), barrier: B.name };
    c.v *= B.keep; c.vy *= WALLS.sideways; c.yawRate *= WALLS.sideways; emit(c, EV.WALL, hit);
  }
  c.wallHit = true;
  if (FM.cos(c.h - th) < 0) th += Math.PI;
  c.h += wrapA(th - c.h) * WALLS.align;
  return hit;
}

// Surface under the car (runoff.js surfaceAt: the same layout the renderer draws). Running onto a sausage kerb
// upsets the car once: a yaw kick and a little speed lost (EV.SAUSAGE).
// pitLane = driving in the pit lane (tarmac).
/** @param {Track} track @param {Car} c */
export function updateSurface(track, c, pitLane = false) {
  const { surface, depth } = pitLane ? { surface: 'tarmac', depth: 0 } : surfaceAt(track, c.idx, c.lat), was = c.surface;
  c.surface = surface; c.gravelDepth = depth;
  c.onKerb = surface === 'kerb' || surface === 'sausage';
  c.offTrack = surface in ROUGH;
  if (surface === 'sausage' && was !== 'sausage') {
    const hit = Math.min(1, Math.abs(c.v) / OFFTRACK.sausageFull);
    c.yawRate += -Math.sign(c.lat) * OFFTRACK.sausageYaw * hit; c.v *= 1 - OFFTRACK.sausageLoss * hit;
    emit(c, EV.SAUSAGE, { impact: Math.abs(c.v) * OFFTRACK.sausageImpact });
  }
}

// Beached in a gravel trap: stopped deep in it for stuckTime s. The car can't move until the marshals have lifted it
// back to the edge of the track (recoverTime s later, EV.RECOVERED); dirty tyres afterwards.
/** @param {Race} race @param {Car} c */
export function updateBeached(race, c) {
  const O = OFFTRACK, track = race.track;
  if (c.beached) {
    if (race.t - c.beachedAt < O.recoverTime) return;
    const i = c.idx, s = c.lat < 0 ? -1 : 1, R = track.runoff[s < 0 ? 0 : 1];
    const lat = s * Math.min(R.turf[i] + O.recoverLat, R.wall[i] - O.recoverWall);
    c.x = track.PX[i] + track.NX[i] * lat; c.z = track.PZ[i] + track.NZ[i] * lat; c.lat = lat; c.h = headingAt(track, i);
    c.v = c.vy = c.yawRate = 0; c.beached = false; c.upset = null; c.stuckT = 0; c.dirt = 1; c.gear = 1;
    updateSurface(track, c); emit(c, EV.RECOVERED);
    return;
  }
  const stuck = c.surface === 'gravel' && c.gravelDepth > O.deep && speedOf(c) < O.stuckSpeed;
  c.stuckT = stuck ? (c.stuckT || 0) + (race.t - (c.beachClock ?? race.t)) : 0; c.beachClock = race.t;
  if (c.stuckT >= O.stuckTime) { c.beached = true; c.beachedAt = race.t; emit(c, EV.BEACHED); }
}
