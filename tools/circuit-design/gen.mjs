// A circuit from its corners (docs/track-design-method.md): a list of straights (a number, m) and corners
// [turn ° (+ right / − left), tightest radius m, entry transition m, exit transition m]. Curvature: a clothoid from 0 to
// 1/R over the entry, the arc, a clothoid back to 0 over the exit. The turns are brought to exactly ±360° (spread over the
// corners by their size), then the loop is closed by lengthening / shortening the straights (least squares, by length).
export function centreline(seq, step = 1, net = null) {
  const items = seq.map(s => typeof s === 'number' ? { L: s } : { deg: s[0], R: s[1], a: s[2], b: s[3], bank: s[4] || 0 });
  const C = items.filter(i => i.deg !== undefined), total = C.reduce((s, c) => s + c.deg, 0), want = net ?? Math.sign(total) * 360;
  const absSum = C.reduce((s, c) => s + Math.abs(c.deg), 0);
  for (const c of C) c.deg += (want - total) * Math.abs(c.deg) / absSum;
  // a corner's curvature along its length
  for (const c of C) { const th = Math.abs(c.deg) * Math.PI / 180; let arc = c.R * th - (c.a + c.b) / 2;
    if (arc < 0) { const k = c.R * th / ((c.a + c.b) / 2); c.a *= k; c.b *= k; arc = 0; } c.arc = arc; c.len = c.a + arc + c.b; c.s = Math.sign(c.deg); }
  const kappa = (c, t) => c.s / c.R * (t < c.a ? t / c.a : t < c.a + c.arc ? 1 : Math.max(0, (c.len - t) / c.b));
  // walk it: headings at each straight are fixed by the corners, so closing the loop is linear in the straights' lengths
  const walk = () => { let x = 0, z = 0, h = 0; const pts = [], dirs = [], marks = [];
    for (const it of items) {
      if (it.L !== undefined) { dirs.push([Math.cos(h), Math.sin(h)]); const n = Math.max(1, Math.round(it.L / step));
        for (let k = 0; k < n; k++) { x += Math.cos(h) * it.L / n; z += Math.sin(h) * it.L / n; pts.push([x, z]); } }
      else { const n = Math.max(2, Math.round(it.len / step)), d = it.len / n;
        marks.push({ start: pts.length, mid: pts.length + Math.round(n * (it.a + it.arc / 2) / it.len), end: pts.length + n - 1, bank: it.bank, deg: it.deg, R: it.R });
        for (let k = 0; k < n; k++) { const t = (k + 0.5) * d; h += kappa(it, t) * d; x += Math.cos(h) * d; z += Math.sin(h) * d; pts.push([x, z]); } }
    }
    return { pts, dirs, marks, x, z }; };
  const S = items.filter(i => i.L !== undefined);
  for (let it = 0; it < 4; it++) {
    const w = walk(); if (Math.hypot(w.x, w.z) < 0.05) break;
    // minimise Σ Δ² / L subject to Σ Δ_i dir_i = −err
    let a = 0, b = 0, c = 0; S.forEach((s, i) => { const [dx, dz] = w.dirs[i], q = s.L; a += q * dx * dx; b += q * dx * dz; c += q * dz * dz; });
    const det = a * c - b * b, ex = -w.x, ez = -w.z, l1 = (c * ex - b * ez) / det, l2 = (a * ez - b * ex) / det;
    S.forEach((s, i) => { const [dx, dz] = w.dirs[i]; s.L = Math.max(20, s.L + s.L * (l1 * dx + l2 * dz)); });
  }
  const w = walk();
  return { pts: w.pts, marks: w.marks, gapEnd: Math.hypot(w.x, w.z), straights: S.map(s => Math.round(s.L)), turns: C.map(c => Math.round(c.deg)) };
}
