// Track limits (2026-11-18; user: "exceeding track limits shouldn't be an immediate or even a warning for penalty if no
// advantage is taken … more robust rules that are fair and relatively, if not exactly, follow FIA rules"; chose the white
// line and a 0.1 s margin). LIMITS in tuning.js.
//
// - Off the track = all four tyres past the white line (the road's edge, HW; kerbs are outside it, as in the FIA's rules):
//   the inner tyres' inside edge (LIMITS.wheel m from the car's centre) past the edge, on either side, anywhere on the lap.
// - Every off is timed from where the car left to `after` m past where it rejoined, against its own best clean pass of
//   that stretch (`best`: per sample, kept as it drives on the road), or before it has one, the racing line's time at the
//   pace it was doing over the `paceSpan` m before leaving. Clearly slower (by `margin` s or more) = no advantage: nothing
//   counts (EV.OFF). Kept or gained time = an offence (EV.CUT): the lap is deleted; in a race (race.limits 'race') it is a
//   strike: strike `flagAt` brings the black-and-white flag (EV.BW_FLAG), every one after it `penalty` s (EV.PENALTY), and a
//   big gain (`bigGain` s: a cut chicane) is `penalty` s at once. Pushed off (contact `contactSpan` s before or during),
//   spinning (`spin` rad of drift), beached or upside down: justified, never an offence.
// - Places gained while off (cars ahead when it left, behind when it is settled) must be given back within a lap
//   (EV.GIVE_BACK; EV.GAVE_BACK when the car is ahead again), else `penalty` s; the AI gives them back (driving.js).
// - race.limits 'laps' (time trials, qualifying, practice): no strikes or penalties, only the deleted lap.
import { EV, LIMITS } from './tuning.js';
import { emit } from './events.js';
import { wrapIdx } from './math.js';
import { driftAngle } from './chassis.js';
import { aiOf } from './ai-profile.js';

/** @typedef {import('./types.js').Race} Race */
/** @typedef {import('./types.js').Car} Car */

const prog = (race, c) => c.lap * race.track.N + c.idx;

// is the car off the track now: all four tyres past the white line
/** @param {Race} race @param {Car} c */
export const isOff = (race, c) => Math.abs(c.lat) - LIMITS.wheel > race.track.HW;

// the reference time from sample a forward over n samples: the car's own best clean pass when it has every sample of it,
// else the racing line's time at the pace the car was doing before (its own time / the line's over the paceSpan before a)
/** @param {Race} race @param {Car} c */
function refTime(race, c, a, n, v0) {
  const T = race.track, N = T.N, best = c.limBest;
  let own = 0, known = !!best;
  for (let k = 1; k <= n && known; k++) { const v = best[wrapIdx(a + k, N)]; if (v > 0) own += v; else known = false; }
  if (known) return own;
  const VP = aiOf(T, c.spec.cls).VP, ds = T.ds, back = Math.round(LIMITS.paceSpan / ds), s0 = wrapIdx(a - back, N);
  let line = 0; for (let k = 1; k <= n; k++) line += ds / VP[wrapIdx(a + k, N)];
  let before = 0; for (let k = 1; k <= back; k++) before += ds / VP[wrapIdx(s0 + k, N)];
  const t0 = c.trailT[s0], t1 = c.trailT[a], actual = t1 - t0;
  if (t0 >= 0 && t1 > t0 && actual < 60) return line * Math.min(3, Math.max(0.8, actual / before));
  return n * ds / Math.max(5, v0);                    // (nothing to go on yet: the speed it left at, kept)
}

// the end of an off: did it gain anything, does it count, places to give back
/** @param {Race} race @param {Car} c */
export function settleOff(race, c) {
  const o = c.off; if (!o) return;
  c.off = null;
  const N = race.track.N, n = Math.max(1, prog(race, c) - o.p0);
  const took = race.t - o.t0, gain = refTime(race, c, wrapIdx(o.p0, N), n, o.v0) - took;
  const why = o.contact ? 'contact' : o.spin ? 'spin' : c.beached || c.upset ? 'stopped' : null;
  if (why || gain <= -LIMITS.margin || c.finished) { emit(c, EV.OFF, { gain, why: why || 'slower' }); return; }
  c.lapInvalid = true;
  const race_ = race.limits === 'race';
  if (race_) c.cuts++;
  emit(c, EV.CUT, { gain, strike: c.cuts, race: race_ });
  if (race_) {
    if (c.cuts === LIMITS.flagAt) emit(c, EV.BW_FLAG, { strike: c.cuts });
    if (gain >= LIMITS.bigGain) penalise(c, 'gain');
    else if (c.cuts > LIMITS.flagAt) penalise(c, 'limits');
    for (const a of o.ahead) if (!a.finished && !a.pit && prog(race, a) < prog(race, c) && !c.owe.some(w => w.car === a)) {
      c.owe.push({ car: a, by: prog(race, c) + N });
      emit(c, EV.GIVE_BACK, { to: a.code });
    }
  }
}

function penalise(c, reason) {
  c.penalty += LIMITS.penalty;
  emit(c, EV.PENALTY, { seconds: LIMITS.penalty, total: c.penalty, reason });
}

// the AI gives a place back (driving.js): a car it owes one is close behind
/** @param {Race} race @param {Car} c */
export const owesNear = (race, c) => c.owe.some(w => prog(race, c) - prog(race, w.car) < LIMITS.yieldSpan / race.track.ds && prog(race, w.car) < prog(race, c));

// every step after the move (motion.js afterMove; not in the pit lane)
/** @param {Race} race @param {Car} c @param {number} oldIdx */
export function updateLimits(race, c, oldIdx) {
  const T = race.track, N = T.N, i = c.idx, d = wrapIdx(i - oldIdx, N), dt = race.t - c.limT;
  c.limT = race.t;
  if (c.events.length < c.limSeen) c.limSeen = 0;                 // (the game drains the events every step)
  for (let k = c.limSeen; k < c.events.length; k++) if (c.events[k].type === EV.CONTACT) c.limHit = race.t;
  c.limSeen = c.events.length;
  if (c.finished) { c.off = null; c.owe.length = 0; return; }
  const off = isOff(race, c);
  // the car's best clean pass of every sample (seconds per sample), learnt while on the road
  if (!off && !c.off && d > 0 && d <= 8 && dt > 0) {
    const best = c.limBest || (c.limBest = new Float32Array(N)), per = dt / d;
    for (let k = 1; k <= d; k++) { const s = wrapIdx(oldIdx + k, N); if (!(best[s] > 0) || per < best[s]) best[s] = per; }
  }
  if (off) {
    if (!c.off) {
      const p = prog(race, c), span = LIMITS.aheadSpan / T.ds;
      c.off = { p0: p - Math.max(0, Math.min(d, 8)), t0: race.t - Math.max(0, dt), v0: Math.abs(c.v), back: -1, spin: false,
        contact: race.t - c.limHit < LIMITS.contactSpan,
        ahead: race.limits === 'race' ? race.cars.filter(a => a !== c && !a.finished && !a.pit && prog(race, a) > p && prog(race, a) - p < span) : [] };
    }
    c.off.back = -1;
    if (Math.abs(driftAngle(c)) > LIMITS.spin) c.off.spin = true;
    if (race.t - c.limHit < 0.05) c.off.contact = true;
  } else if (c.off && c.off.back < 0) c.off.back = prog(race, c) + Math.round(LIMITS.after / T.ds);
  if (c.off && ((c.off.back >= 0 && prog(race, c) >= c.off.back) || race.t - c.off.t0 > LIMITS.maxOff || c.beached || c.upset)) settleOff(race, c);
  // places owed
  for (let k = c.owe.length - 1; k >= 0; k--) {
    const w = c.owe[k];
    if (w.car.finished || w.car.pit) c.owe.splice(k, 1);
    else if (prog(race, w.car) > prog(race, c)) { c.owe.splice(k, 1); emit(c, EV.GAVE_BACK, { to: w.car.code }); }
    else if (prog(race, c) >= w.by) { c.owe.splice(k, 1); penalise(c, 'place'); }
  }
}
