// node tools/circuit-design/build.mjs [id,id…] → src/sim/circuits-designed.js: Gridline's own circuits from their corner
// lists (designs.mjs; method: docs/track-design-method.md). Each design: the centreline from its corners (gen.mjs), the
// loop closed by nudging corners and straights (fit.mjs, seeded: the same output every time), heights from the profile
// keys + bank keys at the banked / off-camber corners. Prints each circuit's length, tightest radius, curvature jump,
// closest other road, climb, steepest grade and banking. With ids: only those are rebuilt (the others kept).
import { writeFileSync, existsSync } from 'node:fs';
import { SIM } from '../../src/sim/index.js';
import { centreline } from './gen.mjs';
import { fit } from './fit.mjs';
import { DESIGNS } from './designs.mjs';

const OUT = new URL('../../src/sim/circuits-designed.js', import.meta.url);
const only = process.argv[2] ? process.argv[2].split(',') : null;
const old = existsSync(OUT) ? (await import(OUT.href)).DESIGNED : {};
const out = {};
for (const [id, d] of Object.entries(DESIGNS)) {
  if (only && !only.includes(id)) { if (old[id]) out[id] = old[id]; continue; }
  // (clear: the circuits test's rule for an invented circuit: two run-offs + 10 m between parts, ~92 m / street ~51 m)
  const F = fit(d.seq, { net: d.net ?? null, hw: d.hw, clear: d.street ? 62 : 106 }), cl = centreline(F.seq, 2, d.net ?? null);
  // (`startAt`: the start line that far round the lap: the points rotated; the heights are keyed by position, so unchanged)
  let ctrl = cl.pts.filter((_, i) => i % 3 === 0).map(([x, z]) => [Math.round(x * 10) / 10, Math.round(z * 10) / 10]);
  if (d.startAt) { const k = Math.round(d.startAt * ctrl.length); ctrl = [...ctrl.slice(k), ...ctrl.slice(0, k)]; }
  const base = { id, name: d.name, halfWidth: d.hw, landmarks: { gantry: 2, grandstand: -103, pits: -82 }, ctrl, ...(d.street ? { style: 'street' } : {}) };
  // heights: the profile's keys (fraction of the lap, m) + each banked / off-camber corner: bank 0 at its ends, b° at its
  // middle, the sign from the built track's curvature there (+ = into the corner: its outside higher)
  const flat = SIM.buildTrack(base);
  const nearest = ([x, z]) => { let bi = 0, bd = Infinity; for (let i = 0; i < flat.N; i++) { const q = (flat.PX[i] - x) ** 2 + (flat.PZ[i] - z) ** 2; if (q < bd) { bd = q; bi = i; } } return bi; };
  const keys = [], P = cl.pts, n = P.length;
  for (const [f, h] of d.hills || [[0, 0]]) keys.push([Math.min(n - 1, Math.floor(f * n)), h, 0]);
  for (const m of cl.marks) if (m.bank) {
    const b = -Math.sign(flat.K[nearest(P[m.mid])]) * m.bank * Math.PI / 180;
    keys.push([m.start, null, 0], [m.mid, null, Math.round(b * 1e4) / 1e4], [m.end, null, 0]);
  }
  keys.sort((a, b) => a[0] - b[0]);
  const heights = keys.map(([i, h, b]) => [Math.round(P[i][0] * 10) / 10, Math.round(P[i][1] * 10) / 10, h, b]);
  out[id] = { ctrl, heights };
  const T = SIM.buildTrack({ ...base, heights }), { N, PX, PZ, K, ds } = T;
  let minR = Infinity, jump = 0, gap = Infinity, grade = 0, bank = 0;
  for (let i = 0; i < N; i++) { minR = Math.min(minR, 1 / Math.max(1e-9, Math.abs(K[i]))); jump = Math.max(jump, Math.abs(K[i] - K[(i + 1) % N]));
    if (T.elev) { grade = Math.max(grade, Math.abs(T.elev.SX[i])); bank = Math.max(bank, Math.abs(T.elev.BANK[i])); } }
  for (let i = 0; i < N; i += 2) for (let j = 0; j < N; j += 2) {
    if (Math.min(SIM.wrapIdx(i - j, N), SIM.wrapIdx(j - i, N)) * ds < 200 || (T.elev && Math.abs(T.elev.Y[i] - T.elev.Y[j]) >= 6)) continue;
    gap = Math.min(gap, Math.hypot(PX[i] - PX[j], PZ[i] - PZ[j]));
  }
  console.log(id.padEnd(10), (N * ds / 1000).toFixed(2), 'km  tightest', minR.toFixed(0), 'm  jump', jump.toFixed(4), ' closest', gap.toFixed(0), 'm (walls ' + (2 * T.WALL + 10).toFixed(0) + ')',
    ' climb', T.elev ? (T.elev.hi - T.elev.lo).toFixed(0) : 0, 'm  grade', (grade * 100).toFixed(1), '%  bank', (bank * 180 / Math.PI).toFixed(1), '°  loop miss', F.miss.toFixed(2), 'm');
}
const body = Object.entries(out).map(([id, c]) => `  ${id}: ${JSON.stringify(c)},`).join('\n');
writeFileSync(OUT, `// Gridline's own circuits, made by tools/circuit-design/build.mjs from tools/circuit-design/designs.mjs (corner lists;
// docs/track-design-method.md): { ctrl: centreline points [x, z] m every ~6 m, heights: [x, z, height m | null, bank rad] }.
// Generated: change the designs, not this file.
export const DESIGNED = {
${body}
};
`);
console.log('wrote', OUT.pathname);
