// node tools/merge-lines.mjs <dir>: adds the lines lap-optimum wrote with LINE_OUT=<dir> (<class>.<table>.<circuit>.json) to
// src/sim/racing-lines.js / racing-lines-<class>.js, by running lap-optimum's own writer once per class with them merged in
import fs from 'node:fs';
const dir = process.argv[2], byFile = {};
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.json'))) {
  const [cls, table, id] = f.slice(0, -5).split('.');
  (byFile[cls === 'f1' ? 'racing-lines.js' : `racing-lines-${cls}.js`] ??= []).push([table, id, JSON.parse(fs.readFileSync(`${dir}/${f}`))]);
}
for (const [file, rows] of Object.entries(byFile)) {
  const url = new URL(`../src/sim/${file}`, import.meta.url), m = await import(url.href);
  const tables = { RACING_LINES: { ...m.RACING_LINES }, ALIEN_LINES: { ...(m.ALIEN_LINES || {}) } };
  for (const [table, id, e] of rows) tables[table][id] = e;
  const body = t => Object.entries(t).sort(([a], [b]) => a.localeCompare(b))
    .map(([k, l]) => `  ${k}: { N: ${l.N}, step: ${l.step}, margin: ${l.margin}, lap: ${l.lap},\n    offsets: [${l.offsets.join(', ')}] },`).join('\n');
  const src = fs.readFileSync(url, 'utf8'), head = src.slice(0, src.indexOf('export const RACING_LINES'));
  fs.writeFileSync(url, `${head}export const RACING_LINES = {\n${body(tables.RACING_LINES)}\n};\n\nexport const ALIEN_LINES = {\n${body(tables.ALIEN_LINES)}\n};\n`);
  console.log(file, rows.length, 'lines added');
}
