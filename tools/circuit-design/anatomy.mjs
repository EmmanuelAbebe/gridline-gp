// the anatomy of a circuit: corners (min radius, angle, entry / exit transition lengths, apex speed class on the F1
// AI profile), straights, sequences. node anatomy.mjs [real|ours|concepts]
// The anatomy of circuits (docs/track-design-method.md): corners (tightest radius, turn, entry / exit transition lengths,
// apex speed on the F1 AI's profile), straights, what comes before / after the longest straight, how often the next corner
// turns the other way. node tools/circuit-design/anatomy.mjs [real|invented|designed] [list]
import { SIM } from '../../src/sim/index.js';
const which = process.argv[2] || 'real', C = SIM.CIRCUITS;
const pick = { real: c => c.real, designed: c => c.series, invented: c => !c.real && !c.series }[which];
if (!pick) throw new Error('real | invented | designed');
const tracks = Object.entries(C).filter(([, c]) => pick(c)).map(([id, c]) => [id, SIM.buildTrack(c)]);
const CORNER = 1 / 300, all = [], per = [];
for (const [id, T] of tracks) {
  const { N, ds, VP } = T, K = Float64Array.from({ length: N }, (_, i) => { let s = 0; for (let k = -3; k <= 3; k++) s += T.K[SIM.wrapIdx(i + k, N)]; return s / 7; });
  // corners: runs of |K| > CORNER with one sign; a gap < 25 m of the same sign joins them (a double apex)
  let start = 0; while (Math.abs(K[start]) > CORNER) start++;
  const runs = []; let cur = null;
  for (let k = 1; k <= N; k++) { const i = (start + k) % N, on = Math.abs(K[i]) > CORNER, sg = Math.sign(K[i]);
    if (on && cur && cur.sg === sg && (k - cur.end) * ds < 25) cur.end = k;
    else if (on && (!cur || cur.end !== k - 1 || cur.sg !== sg)) { cur = { a: k, end: k, sg }; runs.push(cur); }
    else if (on) cur.end = k; }
  const corners = runs.map(r => { let kmax = 0, at = r.a, ang = 0, vmin = 1e9;
    for (let k = r.a; k <= r.end; k++) { const i = (start + k) % N, a = Math.abs(K[i]); ang += a * ds; if (a > kmax) { kmax = a; at = k; } vmin = Math.min(vmin, VP[i]); }
    // transitions: from the corner's edge to 80 % of its peak curvature
    let e = at; while (e > r.a && Math.abs(K[(start + e) % N]) > 0.8 * kmax) e--; let x = at; while (x < r.end && Math.abs(K[(start + x) % N]) > 0.8 * kmax) x++;
    return { R: 1 / kmax, deg: ang * 180 / Math.PI, len: (r.end - r.a) * ds, entry: (e - r.a) * ds, exit: (r.end - x) * ds, kmh: vmin * 3.6, sg: r.sg, a: r.a, end: r.end }; }).filter(c => c.deg > 12);
  const straights = corners.map((c, j) => { const n = corners[(j + 1) % corners.length]; return ((n.a - c.end + N) % N) * ds; });
  const slow = corners.filter(c => c.kmh < 130).length, med = corners.filter(c => c.kmh >= 130 && c.kmh < 220).length, fast = corners.length - slow - med;
  // what comes before / after the longest straight
  const li = straights.indexOf(Math.max(...straights)), before = corners[li], after = corners[(li + 1) % corners.length];
  per.push({ id, km: N * ds / 1000, n: corners.length, perKm: corners.length / (N * ds / 1000), slow, med, fast, longest: Math.max(...straights),
    before: before.kmh, after: after.kmh, flat: 0 });
  all.push(...corners);
}
const q = (a, p) => { const s = a.slice().sort((x, y) => x - y); return s[Math.floor(p * (s.length - 1))]; };
const sum = (name, a, f = 0) => console.log(name.padEnd(28), [0.1, 0.25, 0.5, 0.75, 0.9].map(p => q(a, p).toFixed(f)).join(' / '));
console.log(`${which}: ${tracks.length} circuits, ${all.length} corners        p10 / p25 / median / p75 / p90`);
sum('corners per km', per.map(p => p.perKm), 2);
sum('corners per lap', per.map(p => p.n));
sum('slow (<130) per lap', per.map(p => p.slow)); sum('medium (130-220) per lap', per.map(p => p.med)); sum('fast (>220) per lap', per.map(p => p.fast));
sum('min radius m', all.map(c => c.R)); sum('angle °', all.map(c => c.deg)); sum('corner length m', all.map(c => c.len));
sum('entry transition m', all.map(c => c.entry)); sum('exit transition m', all.map(c => c.exit));
sum('exit / entry', all.map(c => (c.exit + 5) / (c.entry + 5)), 2);
sum('transition / radius', all.map(c => (c.entry + c.exit) / 2 / c.R), 2);
sum('longest straight m', per.map(p => p.longest));
sum('km/h before longest str.', per.map(p => p.before)); sum('km/h after longest str.', per.map(p => p.after));
const hair = all.filter(c => c.deg > 120); console.log('hairpins (>120°):', (hair.length / tracks.length).toFixed(1), 'per lap; radius median', q(hair.map(c => c.R), 0.5).toFixed(0), 'm');
let flips = 0, pairs = 0;
const dirs = all.map(c => c.sg); for (let i = 1; i < dirs.length; i++) { pairs++; if (dirs[i] !== dirs[i - 1]) flips++; } console.log('next corner turns the other way:', (100 * flips / pairs).toFixed(0), '%');
if (process.argv[3]) for (const p of per) console.log(p.id.padEnd(12), p.km.toFixed(2), 'corners', p.n, 'S/M/F', p.slow, p.med, p.fast, 'longest', p.longest.toFixed(0));
