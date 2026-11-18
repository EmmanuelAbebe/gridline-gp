// Track limits (SIM limits.js, 2026-11-18): off = all four tyres past the white line; an off counts only when it kept or
// gained time (the lap deleted; in a race a strike: the black-and-white flag on the 3rd, 5 s for each one after it, 5 s at
// once for a big gain); a slower off, a spin or a push counts for nothing; a place gained off the track goes back.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SIM as S } from '../src/sim/index.js';
import { updateLimits } from '../src/sim/limits.js';
import { DT, run, seeded, aiDriver } from './helpers.js';

const T = S.track, { N, PX, PZ, NX, NZ, CK, K, HW, KERB_K } = T, L = S.LIMITS;

// A driver that aims `inside` metres past the inside edge (the white line) of every corner (the centre line elsewhere),
// with its inner tyres' inside edge at that distance, at ≤ 25 m/s.
function cutter(inside, laps = 2, opts = {}) {
  const race = S.createRace(laps, { drivers: S.DRIVERS.filter(d => d.player), ...opts }), c = race.cars[0];
  let past = -Infinity;                                 // furthest the inner tyres' inside edge got past the line (m)
  const seen = run(S, race, 400, (r, car) => {
    const ti = (car.idx + 10) % N, corner = Math.abs(CK[ti]) > KERB_K;
    const lat = corner ? Math.sign(CK[ti]) * (HW + L.wheel + inside) : 0;
    const tx = PX[ti] + NX[ti] * lat, tz = PZ[ti] + NZ[ti] * lat;
    const diff = S.wrapA(Math.atan2(tz - car.z, tx - car.x) - car.h), fast = car.v > 25;
    S.drivePlayer(r, car, { thr: fast ? 0 : 1, brk: fast ? 0.3 : 0, steer: S.clamp(diff * 3, -1, 1), analog: true }, DT);
    if (car.lat * CK[car.idx] > 0 && Math.abs(CK[car.idx]) > KERB_K) past = Math.max(past, Math.abs(car.lat) - L.wheel - HW);
  });
  return { race, c, past, seen: seen.get(c) };
}

test('limits: cutting every corner gains time: laps deleted, strikes, the black-and-white flag on the 3rd, then penalties', () => {
  const { race, c, seen } = cutter(3);
  assert.ok(c.finished, 'finished');
  assert.ok(c.cuts >= L.flagAt + 1, `${c.cuts} offences`);
  assert.equal(seen[S.EV.BW_FLAG], 1, 'one black-and-white flag');
  assert.ok(c.penalty >= (c.cuts - L.flagAt) * L.penalty, `penalty ${c.penalty} s for ${c.cuts} offences`);
  assert.equal(c.bestLap, Infinity, 'no valid lap');
  assert.ok(c.lastLapInvalid);
  assert.equal(race.fastestBy, null);
  assert.equal(S.raceTime(c), c.finishTime + c.penalty);
});

test('limits: running a little past the line without gaining anything counts for nothing; the AI field races clean', () => seeded(() => {
  const { c, past, seen } = cutter(-1.5);               // aims inside the line, runs all four tyres a little past it, slower
  assert.ok(past > 0 && past < 0.6, `tyres got ${past.toFixed(2)} m past the line`);
  assert.ok((seen[S.EV.OFF] || 0) > 0, 'it was off the track');
  assert.equal(c.cuts, 0, 'no offence: no advantage');
  assert.ok(c.bestLap < Infinity, 'its laps stand');
  let cuts = 0, flags = 0;
  for (let seed = 1; seed <= 5; seed++) {
    const race = S.createRace(3, { seed }), seen = run(S, race, 400, aiDriver(S));
    cuts += race.cars.reduce((n, c) => n + c.cuts, 0); for (const s of seen.values()) flags += s[S.EV.BW_FLAG] || 0;
  }
  assert.ok(cuts <= 5 && flags === 0, `${cuts} AI offences, ${flags} flags in 5 races`);
}));

// a car on a straight at `v` m/s, off the track at `lat` from `from` to `to` (track samples), driven by setting its state
// (the limits code only reads where the car is and when): how long it takes there decides the advantage
function runOff({ v = 40, offV = v, lat = HW + 3, from = 120, to = 150, race = S.createRace(3, { drivers: S.DRIVERS.filter(d => d.player) }), setup, onOff }) {
  const c = race.cars[0], ds = T.ds; c.lap = 1;
  setup?.(c, race);
  const step = (idx, l, speed) => {
    const old = c.idx; race.t += ds / speed; c.idx = idx; c.lat = l; c.x = PX[idx] + NX[idx] * l; c.z = PZ[idx] + NZ[idx] * l;
    c.trailT[idx] = race.t; updateLimits(race, c, old);
  };
  c.idx = 20; c.limT = race.t;            // (Elkmoor's main straight: samples 0 … ~215)
  for (let i = 21; i < from; i++) step(i, 0, v);                       // on the road first: learn the pace
  for (let i = from; i < to; i++) { if (i === from) onOff?.(c, race); step(i, lat, offV); }   // off
  for (let i = to; i < to + 60; i++) step(i, 0, v);                     // back on, to past the settling point
  const ev = {}; for (const e of c.events) ev[e.type] = e;
  return { c, race, ev };
}

test('limits: an off that costs time counts for nothing; the same off at speed is an offence', () => {
  const slow = runOff({ v: 40, offV: 25 });
  assert.ok(slow.ev[S.EV.OFF] && slow.ev[S.EV.OFF].why === 'slower' && !slow.ev[S.EV.CUT], 'slower: no offence');
  assert.equal(slow.c.lapInvalid, false, 'the lap stands');
  const quick = runOff({ v: 40, offV: 40 });
  assert.ok(quick.ev[S.EV.CUT] && quick.c.lapInvalid && quick.c.cuts === 1, 'as quick as on the road: an offence');
});

test('limits: pushed off by another car or spinning is not an offence', () => {
  const pushed = runOff({ v: 40, onOff: c => c.events.push({ type: S.EV.CONTACT, impact: 3 }) });
  assert.ok(pushed.ev[S.EV.OFF]?.why === 'contact' && !pushed.ev[S.EV.CUT], 'contact');
  const spun = runOff({ v: 40, onOff: c => { c.vy = 20; } });
  assert.ok(spun.ev[S.EV.OFF]?.why === 'spin' && !spun.ev[S.EV.CUT], 'spin');
});

test('limits: a big gain off the track (a cut chicane) is a 5 s penalty at once', () => {
  const r = runOff({ v: 40, offV: 120 });                 // ~1.5 s quicker over the stretch
  assert.ok(r.ev[S.EV.CUT].gain >= L.bigGain, `gain ${r.ev[S.EV.CUT].gain.toFixed(2)} s`);
  assert.equal(r.c.penalty, L.penalty);
});

test('limits: qualifying and time trials only delete the lap', () => {
  const race = S.createRace({ type: 'timed', minutes: 5 }, { drivers: S.DRIVERS.filter(d => d.player), limits: 'laps' });
  const r = runOff({ v: 40, offV: 120, race });
  assert.ok(r.ev[S.EV.CUT] && r.c.lapInvalid && r.c.cuts === 0 && r.c.penalty === 0);
  assert.equal(S.createRace({ type: 'unlimited' }).limits, 'laps');
  assert.equal(S.createRace(3).limits, 'race');
});

test('limits: a place gained off the track goes back within a lap, or it is a penalty', () => {
  const two = () => S.createRace(3, { drivers: [S.DRIVERS.find(d => d.player), S.DRIVERS.find(d => !d.player)] });
  const park = (race, o, idx) => { o.lap = 1; o.idx = idx; };
  // gained a place and gave it back
  { const race = two(), o = race.cars[1];
    const r = runOff({ v: 40, offV: 40, race, setup: () => park(race, o, 130) });   // the other car 10 samples ahead when it leaves
    assert.ok(r.ev[S.EV.GIVE_BACK] && r.c.owe.length === 1, 'owes the place');
    o.idx = (r.c.idx + 5) % N; updateLimits(race, r.c, r.c.idx);
    assert.ok(r.c.owe.length === 0 && r.c.events.some(e => e.type === S.EV.GAVE_BACK) && r.c.penalty === 0, 'given back'); }
  // kept it for a lap
  { const race = two(), o = race.cars[1];
    const r = runOff({ v: 40, offV: 40, race, setup: () => park(race, o, 130) }), c = r.c;
    c.lap += 1; updateLimits(race, c, c.idx);
    assert.ok(c.owe.length === 0 && c.penalty === L.penalty && c.events.some(e => e.type === S.EV.PENALTY && e.reason === 'place')); }
});

test('limits: the AI gives a place back by easing off while the car it owes is close behind', () => seeded(() => {
  const race = S.createRace(3, { seed: 3 }), [a, b] = race.cars;
  run(S, race, 20, aiDriver(S));                        // racing
  const lead = S.progress(race, a) > S.progress(race, b) ? a : b, other = lead === a ? b : a;
  lead.owe.push({ car: other, by: S.progress(race, lead) + N });
  run(S, race, 25, aiDriver(S));
  assert.ok(S.progress(race, other) > S.progress(race, lead) || lead.owe.length === 0, 'the place went back');
}));

test('limits: a penalty can cost a place at the finish', () => {
  const race = S.createRace(1, { drivers: S.DRIVERS.slice(0, 2) }), [a, b] = race.cars;
  Object.assign(a, { finished: true, finishLap: 2, finishTime: 60 });
  Object.assign(b, { finished: true, finishLap: 2, finishTime: 61 });
  assert.equal(S.order(race)[0], a);
  a.penalty = 5;
  assert.equal(S.order(race)[0], b);
  assert.deepEqual(S.gapTo(race, b, a), { t: 4 });
});
