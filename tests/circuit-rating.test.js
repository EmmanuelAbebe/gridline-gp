// Which circuits a car is rated for (src/game/circuit-rating.js): Gridline's designed circuits by their series, the rest open
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SIM } from '../src/sim/index.js';
import { ratedFor, offeredIds, SERIES } from '../src/game/circuit-rating.js';

test('circuit ratings: GP circuits take every car, street ones the electric car, GT ones GT cars; the rest are open', () => {
  const C = SIM.CIRCUITS, designed = Object.keys(C).filter(id => C[id].series);
  assert.equal(designed.length, 14);
  for (const id of designed) assert.ok(SERIES[C[id].series], `${id}: series ${C[id].series}`);
  assert.ok(ratedFor(C.kessel, 'f1') && ratedFor(C.kessel, 'fe'));
  assert.ok(!ratedFor(C.oldtown, 'f1') && ratedFor(C.oldtown, 'fe'));
  assert.ok(!ratedFor(C.craig, 'f1') && !ratedFor(C.craig, 'fe'));
  assert.ok(ratedFor(C.elkmoor, 'fe') && ratedFor(C.monza, 'f1'));
  const f1 = offeredIds(C, 'f1', { circuitFilter: 'rated' }), all = offeredIds(C, 'f1', { circuitFilter: 'all' });
  assert.ok(f1.includes('kessel') && !f1.includes('oldtown') && !f1.includes('craig') && all.length === Object.keys(C).length);
  assert.ok(!offeredIds(C, 'fe', { realCircuits: false }).includes('monza'));
});
