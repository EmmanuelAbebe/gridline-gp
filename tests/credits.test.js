// The licences the installers must carry (2026-12-01): THIRD-PARTY-LICENSES.txt = tools/third-party.mjs's output (the
// bundled libraries' and fonts' notices), both it and CREDITS.md in the installers' files, and the real circuits named
// after their town or city only (no venue brands or people's names, CREDITS.md).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { thirdParty } from '../tools/third-party.mjs';
import { SIM } from '../src/sim/index.js';

test('THIRD-PARTY-LICENSES.txt is current and the installers ship it with CREDITS.md and LICENSE', () => {
  assert.equal(readFileSync(new URL('../THIRD-PARTY-LICENSES.txt', import.meta.url), 'utf8'), thirdParty(), 'run npm run third-party');
  const files = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).build.files;
  for (const f of ['CREDITS.md', 'THIRD-PARTY-LICENSES.txt', 'LICENSE']) assert.ok(files.includes(f), f);
});

test('no venue brands or people\'s names in the real circuits\' names and blurbs', () => {
  const banned = /ring\b|Francorchamps|Interlagos|Kyalami|Jacarepagu|Yas Marina|Red Bull|COTA|Americas|Ascari|Degner|Senna|Campsa|IFEMA|Monumental|Grand Prix|Formula|\bF1\b|Mercedes|Pirelli/i;
  for (const [id, c] of Object.entries(SIM.CIRCUITS)) if (c.real) {
    assert.ok(!banned.test(c.name), `${id}: ${c.name}`);
    assert.ok(!banned.test(c.blurb || ''), `${id}: ${c.blurb}`);
  }
});
