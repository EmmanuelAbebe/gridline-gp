// The fastest lap a stock car can do on a circuit (flying lap, solo, fresh tyres), in two steps:
//  1. Lap-time simulation (quasi-steady state, the same numbers as the sim: grip, downforce, drag, engine + gearbox,
//     brakes, friction circle, active aero in its zones) on a racing line optimised for lap time (coordinate descent
//     on lateral offsets, the car's centre kept on the tarmac: no track-limit cuts, full grip).
//  2. The real physics: a bot drives that line in the full sim (chassis.js, medium assists) and pushes its speed
//     profile as far as it goes without walls, cuts or spins.
// Usage: node tools/lap-optimum.mjs [circuit=northfold] [--class=f1] [--no-aero] [--margin=0.3] [--tune] [--push=a,b,...]
//   --write-line: store the optimised line (control offsets) in src/sim/racing-lines.js for the AI (track.js uses it;
//   run it with --margin=<AI.lineMargin> for every circuit after changing a circuit or the car), then stop.
//   --class=fe: Formula E's car (the electric motor, the rear braking only its regeneration) and its own lines file
//   (src/sim/racing-lines-fe.js).
import { SIM } from '../src/sim/index.js';
import { TUNING, ASSISTS } from '../src/sim/tuning.js';
import fs from 'node:fs';
import { regenBrake } from '../src/sim/vehicle.js';

const args = process.argv.slice(2), id = args.find(a => !a.startsWith('--')) || 'northfold';
const cls = SIM.classOf((args.find(a => a.startsWith('--class=')) || '=f1').split('=')[1]);
if (!cls) throw new Error('unknown --class');
const { car: CAR, chassis: CHASSIS, activeAero: AA } = cls, MOTOR = CAR.motor;
const LINES_FILE = cls.id === 'f1' ? 'racing-lines.js' : `racing-lines-${cls.id}.js`;
const { RACING_LINES = {}, ALIEN_LINES = {} } = fs.existsSync(new URL(`../src/sim/${LINES_FILE}`, import.meta.url)) ? await import(`../src/sim/${LINES_FILE}`) : {};
const aero = !args.includes('--no-aero'), margin = +(args.find(a => a.startsWith('--margin=')) || '=0.3').split('=')[1];
const T = SIM.buildTrack({ ...SIM.CIRCUITS[id], id }), { N, PX, PZ, NX, NZ, HW } = T, S = SIM.stockOf(cls), G = 9.81;
const DT = 1 / 120, W = HW - margin;

// ---------- 1. quasi-steady-state lap ----------
const gears = SIM.vehicleInfo(cls).gears, limiter = SIM.vehicleInfo(cls).limiter, R_WHEEL = TUNING.WHEEL_RADIUS;
const powerAt = v => {          // best wheel force per mass over the gears at speed v
  // (an electric car: its one gear, the motor's torque, then its race power (vehicle.js electricDrive))
  if (MOTOR) return SIM.rpmAt(v, 1, S) >= MOTOR.maxRpm ? 0 : Math.min(MOTOR.torque * S.ratio[1] * MOTOR.efficiency / R_WHEEL, MOTOR.race * S.power * 1000 * MOTOR.efficiency / Math.max(v, 0.1)) / S.mass;
  let best = 0;
  for (let g = 1; g <= gears; g++) { const r = SIM.rpmAt(v, g, S); if (r < limiter && r > 3000) best = Math.max(best, driveAt(r, g)); }
  // + the MGU-K (2026 power unit, sim ERS), tapering above 290 km/h; the battery assumed to last (energy: the bot's job)
  const E = cls.ers, taper = Math.min(1, Math.max(0, (E.taperTo - v) / (E.taperTo - E.taperFrom)));
  return best + E.kw * 1000 * S.power * taper / (S.mass * Math.max(v, E.minSpeed));
};
const P = CAR.engine.power;
function driveAt(rpm, g) {
  let kw = P[P.length - 1][1];
  for (let i = 1; i < P.length; i++) if (rpm <= P[i][0]) { const [r0, p0] = P[i - 1], [r1, p1] = P[i]; kw = p0 + (p1 - p0) * (rpm - r0) / (r1 - r0); break; }
  return kw * S.power * 1000 / (rpm * 2 * Math.PI / 60) * S.ratio[g] * CAR.engine.efficiency / R_WHEEL / S.mass;
}
const POWER = new Float64Array(1001); for (let i = 0; i <= 1000; i++) POWER[i] = powerAt(i / 10);   // 0..100 m/s
const power = v => POWER[Math.min(1000, Math.max(0, Math.round(v * 10)))];
const cornerV = (k, df) => SIM.cornerSpeed(Math.abs(k), 1, { ...S, dfK: df });
const grip = n => SIM.tyreGrip(n, S), rearGrip = n => S.rearGrip * SIM.tyreGrip(n, S, G * (1 - CHASSIS.frontWeight));
const dfOpen = S.dfK * (1 - AA.downforceCut), zone = T.aeroZone;
// hills and banking (sim elevation.js; E null on a flat circuit, where all of this is the flat-ground model above):
// corner speed with the bank and the crest, the tyres' load (weight share + crest / dip + the bank carrying the
// cornering), the sideways demand on a bank, gravity along the slope
const E = T.elev;
const cornerAt = (i, ks, df) => E ? SIM.cornerSpeedAt(E, i, ks, 1, { ...S, dfK: df }) : cornerV(Math.abs(ks), df);
const into = (i, ks) => E ? -Math.sign(ks) * E.SN[i] : 0;
const load = (i, u, ks) => E ? E.CA[i] * (G + u * u * E.VK[i] + u * u * Math.abs(ks) * into(i, ks)) : G;
const latNeed = (i, u, ks) => E ? Math.max(0, u * u * Math.abs(ks) * Math.sqrt(1 - E.SN[i] * E.SN[i]) - G * into(i, ks)) : u * u * Math.abs(ks);
const slopeG = i => E ? G * E.SX[i] : 0;

const K_LOCK = 0.9 * Math.tan(T.maxSteer || CHASSIS.maxSteer) / CHASSIS.wheelbase;   // 1 / the tightest radius the car's full lock turns (×0.9: margin)
const X = new Float64Array(N), Z = new Float64Array(N), DS = new Float64Array(N), K = new Float64Array(N), KS = new Float64Array(N);
const env = new Float64Array(N), v = new Float64Array(N), open = new Uint8Array(N);
function geometry(off) {
  for (let i = 0; i < N; i++) { X[i] = PX[i] + NX[i] * off[i]; Z[i] = PZ[i] + NZ[i] * off[i]; }
  for (let i = 0; i < N; i++) { const j = (i + 1) % N; DS[i] = Math.hypot(X[j] - X[i], Z[j] - Z[i]); }
  const w = 5;                                   // ±10 m: the car can't follow anything sharper than that anyway
  for (let i = 0; i < N; i++) {
    const a = (i - w + N) % N, b = (i + w) % N;
    const h1 = Math.atan2(Z[i] - Z[a], X[i] - X[a]), h2 = Math.atan2(Z[b] - Z[i], X[b] - X[i]);
    let d = h2 - h1; d = Math.atan2(Math.sin(d), Math.cos(d));
    let L = 0; for (let k = a; k !== b; k = (k + 1) % N) L += DS[k];
    K[i] = Math.abs(d) / (L / 2); KS[i] = d / (L / 2);
  }
}
function lapTime(off) {
  geometry(off);
  // a path tighter than the car's full lock can turn is no path at all (2026-11-16: Monaco's hairpin, ~8 m on the centre
  // line: the line hugged its inside, a ~5 m radius, where the car can't steer; real cars go wide-tight-wide)
  for (let i = 0; i < N; i++) env[i] = K[i] > K_LOCK ? 1 : cornerAt(i, KS[i], S.dfK);
  // braking envelope (backwards, twice round so it closes on itself)
  for (let p = 0; p < 2; p++) for (let i = N - 1; i >= 0; i--) {
    const j = (i + 1) % N, u = env[j], df = S.dfK * u * u, n = Math.max(-df, load(j, u, KS[j])), lat = latNeed(j, u, KS[j]), latMax = Math.max(1, grip(n + df));
    const f = Math.sqrt(Math.max(0, 1 - (lat / latMax) ** 2));
    // (an electric car: the rear's share only what its motor regenerates: vehicle.js regenBrake)
    const brk = Math.min(CHASSIS.brakeSystem, CHASSIS.longGrip * grip(n + df));
    const dec = (MOTOR ? regenBrake(brk, u, S) : brk) * f + S.dragK * u * u + CAR.aero.rolling + CAR.engine.engineBrake * 0.8 + slopeG(j);
    env[i] = Math.min(env[i], Math.sqrt(u * u + 2 * Math.max(2, dec) * DS[i]));
  }
  // acceleration (forwards, twice round), straight mode in the zones while it can take the bend with open wings
  v[0] = env[0];
  for (let p = 0; p < 2; p++) for (let i = 0; i < N; i++) {
    const j = (i + 1) % N, u = v[i];
    const op = aero && zone[i] && u <= cornerAt(i, KS[i], dfOpen) ? 1 : 0;
    const df = (op ? dfOpen : S.dfK) * u * u, n = Math.max(-df, load(i, u, KS[i])), lat = latNeed(i, u, KS[i]), latMax = Math.max(1, grip(n + df));
    const f = Math.sqrt(Math.max(0, 1 - (lat / latMax) ** 2));
    const traction = CHASSIS.longGrip * rearGrip(Math.max(0, n * (1 - CHASSIS.frontWeight) + df * (1 - S.aeroFront))) * f;
    const a = Math.min(power(u), traction) - S.dragK * (1 - AA.dragCut * op) * u * u - CAR.aero.rolling - slopeG(i);
    v[j] = Math.min(env[j], Math.sqrt(Math.max(1, u * u + 2 * a * DS[i])));
    open[i] = op;
  }
  let t = 0; for (let i = 0; i < N; i++) t += 2 * DS[i] / (v[i] + v[(i + 1) % N]);
  return t;
}

// line: control offsets every STEP samples (within ±W), periodic Catmull-Rom in between (a smooth line: no kinks where
// it meets the edge, which the lap model would read as tight corners)
const STEP = 10, M = Math.ceil(N / STEP), ctrl = new Float64Array(M), off = new Float64Array(N);
const cat = (a, b, c, d, t) => 0.5 * (2*b + (c - a)*t + (2*a - 5*b + 4*c - d)*t*t + (3*b - a - 3*c + d)*t*t*t);
function expand() {
  for (let i = 0; i < N; i++) {
    const s = i / STEP, m = Math.floor(s), t = s - m, at = k => ctrl[((m + k) % M + M) % M];
    off[i] = Math.max(-HW, Math.min(HW, cat(at(-1), at(0), at(1), at(2), t)));   // controls are within ±W; the curve between may bulge a little
  }
  return off;
}
for (let m = 0; m < M; m++) ctrl[m] = Math.max(-W, Math.min(W, T.RO[Math.min(N - 1, m * STEP)]));
const t0 = lapTime(expand());
let best = t0, evals = 0;
console.log(`${T.name}: ${(T.L / 1000).toFixed(2)} km, half width ${HW} m, line kept within ±${W.toFixed(1)} m, active aero ${aero ? 'on' : 'off'}`);
console.log(`QSS on the AI's minimum-curvature line: ${fmt(t0)}`);
for (const step of [2, 1, 0.5, 0.25, 0.12, 0.06]) {
  for (let sweep = 0, improved = true; sweep < 12 && improved; sweep++) {
    improved = false;
    for (let m = 0; m < M; m++) for (const d of [step, -step]) {
      const old = ctrl[m]; ctrl[m] = Math.max(-W, Math.min(W, old + d));
      if (ctrl[m] === old) continue;
      const t = lapTime(expand()); evals++;
      if (t < best - 1e-6) { best = t; improved = true; break; } else ctrl[m] = old;
    }
  }
}
lapTime(expand());
const line = Float64Array.from(off), prof = Float64Array.from(env);
let openShare = 0, top = 0; for (let i = 0; i < N; i++) { openShare += open[i] * DS[i]; top = Math.max(top, v[i]); }
console.log(`QSS on the optimised line: ${fmt(best)}  (${evals} evaluations, top speed ${(top * 3.6).toFixed(0)} km/h, wings open ${(openShare / T.L * 100).toFixed(0)}% of the lap)`);
// --write-line: the AI's lines (RACING_LINES); --write-alien: ALIEN's (ALIEN_LINES, usually a smaller --margin)
if (args.includes('--write-line') || args.includes('--write-alien')) {
  const entry = { N, step: STEP, margin, lap: +best.toFixed(3), offsets: [...ctrl].map(v => +v.toFixed(3)) };
  const tables = { RACING_LINES: { ...RACING_LINES }, ALIEN_LINES: { ...(ALIEN_LINES || {}) } };
  // (LINE_OUT=dir: this line alone to dir/<class>.<table>.<circuit>.json, for runs in parallel; tools/merge-lines.mjs adds them)
  if (process.env.LINE_OUT) { fs.writeFileSync(`${process.env.LINE_OUT}/${cls.id}.${args.includes('--write-alien') ? 'ALIEN_LINES' : 'RACING_LINES'}.${id}.json`, JSON.stringify(entry)); process.exit(0); }
  tables[args.includes('--write-alien') ? 'ALIEN_LINES' : 'RACING_LINES'][id] = entry;
  const body = t => Object.entries(t).sort(([a], [b]) => a.localeCompare(b))
    .map(([k, l]) => `  ${k}: { N: ${l.N}, step: ${l.step}, margin: ${l.margin}, lap: ${l.lap},\n    offsets: [${l.offsets.join(', ')}] },`).join('\n');
  fs.writeFileSync(new URL(`../src/sim/${LINES_FILE}`, import.meta.url), `// Time-optimal racing lines${cls.id === 'f1' ? '' : ` for ${cls.name}`}, one per circuit (generated: npm run lap-optimum -- <circuit>${cls.id === 'f1' ? '' : ` --class=${cls.id}`} --margin=<m> --write-line,
// or --write-alien for ALIEN_LINES). Lateral offsets of the line (m, + = right of the centre line) at every \`step\`-th
// track sample, joined by a periodic Catmull-Rom spline (track.js storedLine). \`N\` = the circuit's sample count it was
// made for (a changed circuit falls back to the minimum-curvature line); \`margin\` = metres kept inside the road edge;
// \`lap\` = the lap model's time on it (s). RACING_LINES: every AI level (blended, AI.lineBlend); ALIEN_LINES: the
// ALIEN level only, closer to the edges (AI.alien).
export const RACING_LINES = {
${body(tables.RACING_LINES)}
};

export const ALIEN_LINES = {
${body(tables.ALIEN_LINES)}
};
`);
  console.log(`wrote the ${id} line to src/sim/${LINES_FILE}`);
  process.exit(0);
}

// ---------- 2. the real physics: a bot on that line ----------
// pure pursuit on the line + the AI's speed logic on the braking envelope × `push`
function drive(push, laps = 3, mult = null) {
  const race = SIM.createRace(laps, { carClass: cls, track: T, drivers: SIM.DRIVERS.filter(d => d.player), activeAero: aero, seed: 1, energy: false });
  const c = race.cars[0]; c.assists = ASSISTS.medium;
  const vt = j => prof[j] >= TUNING.V_CAP - 1e-3 ? TUNING.V_CAP : prof[j] * (mult ? mult[segOf[j]] : push);
  let trouble = 0, spins = 0, maxLat = 0, offTarmac = 0, lapDist = 0;
  const seen = new Float64Array(N);
  for (let s = 0; s < laps * 120 * 120 && !c.finished; s++) {
    race.t += DT;
    const sp = Math.max(c.v, 0), ti = (c.idx + Math.round((8 + sp * 0.3) / T.ds)) % N;
    const tx = PX[ti] + NX[ti] * line[ti] - c.x, tz = PZ[ti] + NZ[ti] * line[ti] - c.z;
    const alpha = SIM.wrapA(Math.atan2(tz, tx) - c.h - SIM.driftAngle(c)), dist = Math.max(Math.hypot(tx, tz), 4);
    const kappa = 2 * Math.sin(alpha) / dist, v5 = Math.max(sp, 5);
    const delta = CHASSIS.wheelbase * kappa + 0.6 * (sp * kappa - c.yawRate) * CHASSIS.wheelbase / v5;
    const steer = SIM.clamp(delta / SIM.steerLock(c.v, c.assists.steer, c.spec, c.maxSteer), -1, 1);
    let target = Math.min(vt((c.idx + 2) % N), vt((c.idx + 5) % N)), need = 0;
    for (let k = 2; k <= 120; k += k < 12 ? 2 : 4) { const j = (c.idx + k) % N, w = vt(j); need = Math.max(need, (sp * sp - w * w) / (2 * k * T.ds)); }
    const lim = SIM.brakeLimit(sp, c.spec) * 0.97, over = sp - target;
    let thr = 1, brk = 0;
    if (need > lim * 0.92 || over > 0.8) { thr = 0; brk = SIM.clamp(need / (lim * 1.15) + Math.max(0, over) * 0.3, 0, 1); }
    else if (over > 0) thr = SIM.clamp(1 - over * 0.8, 0, 1);
    SIM.drivePlayer(race, c, { steer, thr, brk, analog: true, steerRate: Infinity }, DT);
    for (const e of c.events) { if (e.type === SIM.EV.WALL || e.type === SIM.EV.CUT) trouble++; }
    c.events.length = 0;
    if (Math.abs(SIM.wrapA(c.h - SIM.headingAt(T, c.idx))) > 1.2) spins++;
    if (c.lap === 2) seen[c.idx] = c.v;
    if (c.lap >= 2) { maxLat = Math.max(maxLat, Math.abs(c.lat)); lapDist += c.v * DT; if (Math.abs(c.lat) > HW) offTarmac += c.v * DT; }
  }
  return { best: c.bestLap, finished: c.finished, trouble, spins: spins > 0, maxLat, offTarmac: offTarmac / Math.max(1, lapDist), seen };
}
console.log('Real physics, bot on the optimised line (medium assists), push = share of the corner/braking profile:');
let fastest = null;
const PUSH = (args.find(a => a.startsWith("--push=")) || "--push=0.96,0.98,1,1.02,1.04,1.06,1.08,1.1,1.12,1.14,1.16").split("=")[1].split(",").map(Number);
for (const push of PUSH) {
  const r = drive(push), clean = r.finished && !r.trouble && !r.spins && Number.isFinite(r.best);
  console.log(`  push ${push.toFixed(2)}: ${Number.isFinite(r.best) ? fmt(r.best) : '—'}  max |lat| ${r.maxLat.toFixed(1)} m, centre off the tarmac ${(r.offTarmac * 100).toFixed(1)}%${clean ? '' : `  (${r.trouble} walls/cuts${r.spins ? ', spun' : ''}${r.finished ? '' : ', did not finish'})`}`);
  if (clean && (!fastest || r.best < fastest.best)) fastest = { push, best: r.best };
}
if (args.includes('--corners')) {
  const r = drive(PUSH[PUSH.length - 1]);
  // apexes of the QSS profile
  for (let i = 0; i < N; i++) { const a = prof[(i + N - 1) % N], b = prof[(i + 1) % N]; if (prof[i] < a && prof[i] <= b && prof[i] < 80)
    console.log(`  sample ${i}: model ${(prof[i] * 3.6).toFixed(0)} km/h (K ${K[i].toFixed(4)}, R ${(1 / K[i]).toFixed(0)} m)  bot ${(r.seen[i] * 3.6).toFixed(0)} km/h`); }
}
// --tune: a push per corner (segments split half-way between the profile's apexes), each raised while the lap stays
// clean and gets faster (coordinate ascent from the best uniform push)
const segOf = new Int32Array(N);
{
  const apex = [];
  for (let i = 0; i < N; i++) { const a = prof[(i + N - 1) % N], b = prof[(i + 1) % N]; if (prof[i] < a && prof[i] <= b && prof[i] < TUNING.V_CAP * 0.9) apex.push(i); }
  const keep = apex.filter((a, k) => k === 0 || a - apex[k - 1] > 40);          // one per corner (≥ 80 m apart)
  for (let i = 0; i < N; i++) {
    let best = 0, bd = Infinity;
    keep.forEach((a, k) => { const d = Math.min(Math.abs(i - a), N - Math.abs(i - a)); if (d < bd) { bd = d; best = k; } });
    segOf[i] = best;
  }
  segOf.count = keep.length;
}
if (args.includes('--tune') && fastest) {
  const mult = new Float64Array(segOf.count).fill(fastest.push);
  let bestT = fastest.best;
  for (const step of [0.08, 0.04, 0.02, 0.01]) for (let sweep = 0, better = true; better && sweep < 8; sweep++) {
    better = false;
    for (let k = 0; k < segOf.count; k++) for (const d of [step, -step]) {
      const old = mult[k]; mult[k] = old + d;
      const r = drive(0, 3, mult);
      if (r.finished && !r.trouble && !r.spins && r.best < bestT - 1e-4) { bestT = r.best; better = true; break; } else mult[k] = old;
    }
  }
  console.log(`Per-corner push (${segOf.count} corners): ${fmt(bestT)}  [${[...mult].map(m => m.toFixed(2)).join(' ')}]`);
}
if (fastest) console.log(`Fastest clean lap in the real physics: ${fmt(fastest.best)} (push ${fastest.push})`);

function fmt(t) { const m = Math.floor(t / 60); return `${m}:${(t - m * 60).toFixed(3).padStart(6, '0')}`; }
