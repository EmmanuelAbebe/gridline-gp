// node tools/third-party.mjs → THIRD-PARTY-LICENSES.txt: the licence texts of the libraries and fonts bundled into the
// game's page (dist/index.html: Three.js, the fonts) and the phone page (phone-wheel/web/dist: React, icons, jsQR,
// Capacitor). Their licences (MIT, Apache-2.0, SIL Open Font License) ask for their notices in every copy, so the installers ship this file (package.json build
// files). The desktop app's own runtime packages (ws, qrcode, node-forge …) ship in node_modules with their licence files,
// Electron with its own. tests/credits.test.js keeps this file current.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const ROOT = new URL('..', import.meta.url);
// [package, what it is in the game]
export const BUNDLED = [
  ['three', 'the 3D engine (game page)'],
  ['@fontsource/saira', 'the Saira font (game page)'],
  ['@fontsource/saira-condensed', 'the Saira Condensed font (game page)'],
  ['@fontsource/dm-sans', 'the DM Sans font (game page)'],
  ['react', 'the phone page'],
  ['react-dom', 'the phone page'],
  ['scheduler', 'the phone page (React)'],
  ['react-icons', 'the phone page\'s icons (Remix Icon 4.2.0: Apache-2.0)'],
  ['jsqr', 'the phone page (reads the pairing QR code)'],
  ['@capacitor/core', 'the phone page (the Android app\'s bridge)'],
];

export function thirdParty() {
  const parts = [`Third-party software and fonts bundled into Gridline GP, with their licences.
Made by tools/third-party.mjs; models, data and adapted code: CREDITS.md.
`];
  for (const [pkg, what] of BUNDLED) {
    const dir = new URL(`node_modules/${pkg}/`, ROOT);
    const meta = JSON.parse(readFileSync(new URL('package.json', dir), 'utf8'));
    const file = ['LICENSE', 'LICENSE.md', 'LICENSE.txt', 'OFL.txt'].map(f => new URL(f, dir)).find(u => existsSync(u));
    if (!file) throw new Error(`no licence file in ${pkg}`);
    parts.push(`${'='.repeat(78)}\n${pkg} ${meta.version} (${meta.license}): ${what}\n${'='.repeat(78)}\n\n${readFileSync(file, 'utf8').trim()}\n`);
  }
  return parts.join('\n');
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  writeFileSync(new URL('THIRD-PARTY-LICENSES.txt', ROOT), thirdParty());
  console.log('wrote THIRD-PARTY-LICENSES.txt');
}
