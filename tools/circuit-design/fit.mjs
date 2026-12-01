// Close a design's loop by nudging its corners' angles and its straights as little as possible (both relative to the
// design), keeping every part of the road `clear` m (centre line to centre line) from the others: a seeded hill-climb on
//   closure² · 100 + Σ ((L − L0) / max(L0, 60))² · 30 + Σ ((θ − θ0) / θ0)² · 60 + (clear − d)² · 25 per pair too close
// (the angles are kept summing to the design's net turn). Returns the adjusted sequence.
const rad = Math.PI / 180;
function shape(items, step) {
  let x = 0, z = 0, h = 0; const pts = [];
  for (const it of items) {
    if (it.L !== undefined) { const n = Math.max(1, Math.round(it.L / step)); for (let k = 0; k < n; k++) { x += Math.cos(h) * it.L / n; z += Math.sin(h) * it.L / n; pts.push(x, z); } }
    else { const th = Math.abs(it.deg) * rad, half = (it.a + it.b) / 2, a = Math.min(it.a, it.a * it.R * th / Math.max(half, 1e-9)), b = Math.min(it.b, it.b * it.R * th / Math.max(half, 1e-9));
      const arc = Math.max(0, it.R * th - (a + b) / 2), len = a + arc + b, n = Math.max(2, Math.round(len / step)), d = len / n, s = Math.sign(it.deg);
      for (let k = 0; k < n; k++) { const t = (k + 0.5) * d, kap = s / it.R * (t < a ? t / a : t < a + arc ? 1 : Math.max(0, (len - t) / b)); h += kap * d; x += Math.cos(h) * d; z += Math.sin(h) * d; pts.push(x, z); } }
  }
  return { pts, x, z };
}
// (a figure of eight, net 0: its crossing (the roads at an angle > 45°, one over the other) isn't a clash)
export function fit(seq, { net = null, hw = 7.5, clear = 2 * hw + 25, iters = 12000, seed = 1 } = {}) {
  const items0 = seq.map(s => typeof s === 'number' ? { L: s } : { deg: s[0], R: s[1], a: s[2], b: s[3], bank: s[4] || 0 });
  const C0 = items0.filter(i => i.deg !== undefined), tot = C0.reduce((s, c) => s + c.deg, 0), want = net ?? Math.sign(tot) * 360;
  let rnd = seed; const rand = () => (rnd = (rnd * 1103515245 + 12345) % 2147483648) / 2147483648;
  const normalise = items => { const C = items.filter(i => i.deg !== undefined), t = C.reduce((s, c) => s + c.deg, 0), abs = C.reduce((s, c) => s + Math.abs(c.deg), 0);
    for (const c of C) c.deg += (want - t) * Math.abs(c.deg) / abs; return items; };
  const cost = items => {
    const { pts, x, z } = shape(items, 12); let c = (x * x + z * z) * 100;
    items.forEach((it, i) => { const o = items0[i]; if (it.L !== undefined) c += ((it.L - o.L) / Math.max(o.L, 60)) ** 2 * 30; else c += ((it.deg - o.deg) / o.deg) ** 2 * 60; });
    const n = pts.length / 2, skip = Math.ceil(200 / 12);
    for (let i = 0; i < n; i += 2) for (let j = i + skip; j < n - (i < skip ? skip - i : 0); j += 2) {
      const d = Math.hypot(pts[2 * i] - pts[2 * j], pts[2 * i + 1] - pts[2 * j + 1]); if (d >= clear) continue;
      if (net === 0 && i + 1 < n && j + 1 < n) { const ax = pts[2 * i + 2] - pts[2 * i], az = pts[2 * i + 3] - pts[2 * i + 1], bx = pts[2 * j + 2] - pts[2 * j], bz = pts[2 * j + 3] - pts[2 * j + 1];
        if (Math.abs(ax * bx + az * bz) / (Math.hypot(ax, az) * Math.hypot(bx, bz) + 1e-9) < 0.7) continue; }
      c += (clear - d) ** 2 * 25; }
    return c; };
  let cur = normalise(items0.map(i => ({ ...i }))), best = cost(cur);
  for (let k = 0; k < iters; k++) {
    const t = cur.map(i => ({ ...i })), j = Math.floor(rand() * t.length), scale = 1 - k / iters * 0.8;
    if (t[j].L !== undefined) t[j].L = Math.max(15, t[j].L * (1 + (rand() - 0.5) * 0.3 * scale) + (rand() - 0.5) * 20 * scale);
    else t[j].deg *= 1 + (rand() - 0.5) * 0.12 * scale;
    normalise(t); const c = cost(t); if (c < best) { best = c; cur = t; }
  }
  const { x, z } = shape(cur, 12);
  return { seq: cur.map(i => i.L !== undefined ? Math.round(i.L) : [Math.round(i.deg * 10) / 10, i.R, i.a, i.b, i.bank]), miss: Math.hypot(x, z), cost: best };
}
