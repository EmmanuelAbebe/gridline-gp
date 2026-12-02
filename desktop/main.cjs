// Gridline GP desktop app: the game in its own frameless window with no browser UI at all.
// Start with `npm start` (builds first), ./gridline.sh, or the "Gridline GP" applications-menu entry.
// Loads the built game (dist/index.html); `npm run dev:app` loads the Vite dev server instead (GRIDLINE_DEV_URL).
//   --windowed            start as a maximised window instead of full screen
//   --smoke-test=out.png  (development) load hidden in a throwaway profile, screenshot the menu and a running race
//                         (default setup: 10 cars), print info, quit
const { app, BrowserWindow, ipcMain, shell, powerSaveBlocker } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

const ROOT = path.join(__dirname, '..');
const arg = name => { const a = process.argv.find(x => x === `--${name}` || x.startsWith(`--${name}=`)); return a && (a.split('=')[1] ?? true); };
const smokeOut = arg('smoke-test'), shotsDir = arg('track-shots');
const DEV_URL = process.env.GRIDLINE_DEV_URL || '';
// window.gridlineDebug (src/game/debug.js: autopilot, camera views, settings...) only for the app's own test runs, the
// dev server or GRIDLINE_DEBUG=1: never in a player's game (2026-10-21, before lap times go online)
const DEBUG = !!(smokeOut || shotsDir || DEV_URL || process.env.GRIDLINE_DEBUG === '1');
ipcMain.on('app:debug', e => { e.returnValue = DEBUG; });

app.setName('Gridline GP');
// the smoke test gets a fresh, throwaway profile: default race setup, and the player's saved settings stay untouched
if (smokeOut || shotsDir) {
  app.setPath('userData', fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'gridline-smoke-')));
  app.setAppLogsPath(path.join(app.getPath('userData'), 'logs'));
} else if (!app.isPackaged) {
  // a copy run from the source (npm start, gridline.sh, dev:app) keeps its own profile, so the installed game starts
  // clean: no developer's lap records, ghosts, setup or settings in it (2026-10-21: they showed up in the release)
  app.setPath('userData', path.join(app.getPath('appData'), 'Gridline GP Dev'));
  app.setAppLogsPath(path.join(app.getPath('userData'), 'logs'));
}
// the log file for bug reports (log.cjs): Settings → Tools → Open log folder
const log = require('./log.cjs').createLog(app);
// a newer release on GitHub? (update-check.cjs; the start menu asks once if Settings → Tools → Check for updates is on).
// Only the installed game: a source copy or a test run never asks (GRIDLINE_UPDATE_TEST=1 tries it from the source,
// GRIDLINE_UPDATE_TEST=0.1.0-alpha.0 as if this were that version).
const updates = require('./update-check.cjs'), UPDATE_TEST = process.env.GRIDLINE_UPDATE_TEST || '';
ipcMain.handle('app:check-update', async () => {
  if ((!app.isPackaged && !UPDATE_TEST) || smokeOut || shotsDir) return null;
  try { const r = await updates.checkForUpdate(UPDATE_TEST && UPDATE_TEST !== '1' ? UPDATE_TEST : require('../package.json').version); if (r) log.write('info', 'update available:', r.version); return r; }
  catch (e) { log.write('warn', 'update check failed:', String(e.message || e)); return null; }
});
ipcMain.on('app:open-release', (_e, url) => { if (updates.isReleaseUrl(url)) shell.openExternal(url); });
ipcMain.handle('app:open-logs', () => { shell.showItemInFolder(log.file); return log.file; });
// GPU: Chromium's default path renders correctly on the current PC (Radeon RX 9060 XT, Mesa). The old Intel HD 520
// laptop needed hardware WebGL through ANGLE on Vulkan, which corrupts the picture on the Radeon, so that setup is
// opt-in: GRIDLINE_GPU=vulkan (./gridline.sh --vulkan).
if (process.env.GRIDLINE_GPU === 'vulkan') {
  app.commandLine.appendSwitch('ignore-gpu-blocklist');
  app.commandLine.appendSwitch('use-angle', 'vulkan');
  app.commandLine.appendSwitch('enable-features', 'Vulkan,DefaultANGLEVulkan,VulkanFromANGLE');
}

function createWindow() {
  // (GRIDLINE_SMOKE_SIZE=2560x1440: a test run's window size, e.g. a 1440p monitor's; default 1280 × 720)
  const [winW, winH] = /^(\d+)x(\d+)$/.test(process.env.GRIDLINE_SMOKE_SIZE || '') ? process.env.GRIDLINE_SMOKE_SIZE.split('x').map(Number) : [1280, 720];
  const win = new BrowserWindow({
    title: 'Gridline GP', icon: path.join(ROOT, 'public/icons/icon-512.png'),
    frame: false, fullscreen: !arg('windowed') && !smokeOut && !shotsDir, width: winW, height: winH,
    backgroundColor: '#0b0e12', show: false, autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, backgroundThrottling: false, offscreen: !!(smokeOut || shotsDir) },
  });
  win.removeMenu();
  log.watch(win);
  if (arg('windowed')) win.maximize();
  if (!smokeOut && !shotsDir) win.once('ready-to-show', () => win.show());

  // The game never navigates away; links (none today) would open in the system browser, not in the game.
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!DEV_URL || !url.startsWith(DEV_URL)) e.preventDefault(); });
  // Development keys (no menu bar, so no defaults): F5 / Ctrl+R reload, Ctrl+Shift+I developer tools.
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F5' || (input.control && input.key.toLowerCase() === 'r')) { win.webContents.reload(); e.preventDefault(); }
    if (input.control && input.shift && input.key.toLowerCase() === 'i') { win.webContents.toggleDevTools(); e.preventDefault(); }
  });
  // closing the window (Alt+F4, the window manager) asks the page first; its Quit button then really quits
  win.on('close', e => { if (!quitting && !smokeOut && !shotsDir && !win.webContents.isCrashed()) { e.preventDefault(); win.webContents.send('app:ask-quit'); } });
  const sendFullscreen = () => win.webContents.send('app:fullscreen', win.isFullScreen());
  win.on('enter-full-screen', sendFullscreen);
  win.on('leave-full-screen', () => { if (!win.isMaximized()) win.maximize(); sendFullscreen(); });

  if (DEV_URL) win.loadURL(DEV_URL);
  else win.loadFile(path.join(ROOT, 'dist/index.html'));
  return win;
}

let quitting = false;
ipcMain.on('app:quit', () => { quitting = true; log.write('info', 'quit'); app.quit(); });
// keep the display awake while the page asks (2026-11-18, user: the screensaver came on mid-race with the phone wheel: the
// phone's input arrives over the network, so the system never sees anyone using the PC). The page asks while a race runs
// and for a while after the last controller input (main.js keepAwake).
let awakeId = null;
ipcMain.on('app:keep-awake', (_e, on) => {
  if (on && awakeId === null) awakeId = powerSaveBlocker.start('prevent-display-sleep');
  else if (!on && awakeId !== null) { powerSaveBlocker.stop(awakeId); awakeId = null; }
});
ipcMain.handle('app:toggle-fullscreen', e => {
  const win = BrowserWindow.fromWebContents(e.sender);
  const next = !win.isFullScreen();
  win.setFullScreen(next);
  return next;
});
ipcMain.handle('app:is-fullscreen', e => BrowserWindow.fromWebContents(e.sender).isFullScreen());

// The phone wheel (phone-link.cjs): Settings → Controller starts / stops it; its input and status go to the page.
// Cert and pairing code live in the app's profile (userData), the phone page in phone-wheel/.
const { createPhoneLink } = require('./phone-link.cjs');
const toPage = (channel, data) => { for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.webContents.send(channel, data); };
// (test runs leave a plugged-in phone's adb mappings alone: they belong to the player's own game)
const phone = createPhoneLink({ dataDir: path.join(app.getPath('userData'), 'phone-wheel'), pagesDir: path.join(ROOT, 'phone-wheel'),
  ...(smokeOut || shotsDir ? { watchUsb: () => ({ stop() {} }) } : {}),
  onInput: input => toPage('phone:input', input), onStatus: s => toPage('phone:status', s), onConfig: c => toPage('phone:config', c) });
ipcMain.handle('phone:start', (_e, opts) => phone.start(opts));
ipcMain.handle('phone:stop', () => phone.stop().then(() => phone.status()));
ipcMain.handle('phone:status', () => phone.status());
ipcMain.on('phone:feedback', (_e, fx) => phone.feedback(fx));
ipcMain.on('phone:dash', (_e, d) => phone.dash(d));
ipcMain.on('phone:ask-layout', () => phone.askLayout());           // the phone designer (src/game/phone-designer.js)
ipcMain.on('phone:set-layout', (_e, l) => phone.setLayout(l));
app.on('will-quit', () => { phone.close(); });

// a screenshot, tried again a few times: in a virtual display (CI's xvfb, software GL) a capture right after the window
// changes size (full screen) can fail with "UnknownVizError"
async function capture(win) {
  for (let k = 0; ; k++) {
    try { return await win.webContents.capturePage(); } catch (e) { if (k >= 4) throw e; await new Promise(r => setTimeout(r, 500)); }
  }
}

let smokeInfo = null;
async function smokeTest(win) {
  const errors = [];
  // fail fast with a report rather than hang (a CI machine has no one to close it): any error in a step, or 15 minutes
  // (8 until 2026-11-12: Windows' software rendering on CI ran out of time; practice mode added a minute more)
  // (`done`: the steps' results so far, so a failure says where it stopped)
  const bail = why => { console.log(JSON.stringify({ smokeFailed: String(why && why.stack || why), errors, done: smokeInfo && Object.keys(smokeInfo) })); app.exit(1); };
  process.on('unhandledRejection', bail);
  setTimeout(() => bail('timed out after 15 minutes'), 15 * 60000).unref();
  win.webContents.on('console-message', (_e, level, message) => { if (level >= 3) errors.push(message); });
  await new Promise(r => win.webContents.once('did-finish-load', r));
  await new Promise(r => setTimeout(r, 6000));
  const info = await win.webContents.executeJavaScript(`({ booted: document.getElementById('loading').hidden, appApi: !!window.gridlineApp,
    setup: document.getElementById('setupSummary').textContent, startScreen: !document.getElementById('startOv').hidden,
    quitButtons: [...document.querySelectorAll('[data-quit]')].filter(b => !b.hidden).length,
    quitElsewhere: [...document.querySelectorAll('[data-quit]')].filter(b => !b.closest('#mnHome')).length,
    hudButtons: [...document.querySelectorAll('#hudBtns > *')].map(b => b.id) })`);
  smokeInfo = info;
  // until the race runs again, pressing RESUME again while it is still paused (on CI's software rendering a click right after
  // closing Settings can land before the pause menu is back)
  const resumed = async () => {
    for (let i = 0; i < 50; i++) {
      await new Promise(r => setTimeout(r, 200));
      const f = await win.webContents.executeJavaScript(`gridlineDebug.flow()`);
      if (!f.paused) return f;
      await win.webContents.executeJavaScript(`document.getElementById('resumeBtn')?.click()`);
    }
    return null;
  };
  fs.writeFileSync(smokeOut, (await capture(win)).toPNG());
  // the garage: open, drag the view round (a real mouse drag), paint it red, Setup tab with its numbers, an open mod
  // (MODIFIED), mods reset, Done back to the start menu
  const shot = name => capture(win).then(img => fs.writeFileSync(smokeOut.replace(/(\.png)?$/, `-${name}.png`), img.toPNG()));
  await win.webContents.executeJavaScript(`document.getElementById('garageBtn').click()`);
  await new Promise(r => setTimeout(r, 1200));
  const garTab = name => win.webContents.executeJavaScript(`[...document.querySelectorAll('#garTabs button')].find(b => b.textContent === ${JSON.stringify(name)}).click()`);
  // (GRIDLINE_SMOKE_CAR=2026: the Blender car in every shot, picked the way a player does in Look)
  if (process.env.GRIDLINE_SMOKE_CAR === '2026') {
    await garTab('Look');
    await win.webContents.executeJavaScript(`[...document.querySelectorAll('#garageOv .seg button')].find(b => /^2026/.test(b.textContent))?.click()`);
    await new Promise(r => setTimeout(r, 800));
    await garTab('Car');
  }
  // the garage opens on its Car tab: a card per car class, yours marked
  const garageCar = await win.webContents.executeJavaScript(`({ tab: document.querySelector('#garTabs [aria-pressed=true]')?.textContent,
    cards: [...document.querySelectorAll('.gar-class')].map(c => c.querySelector('.gar-class-head b').textContent + (c.getAttribute('aria-pressed') === 'true' ? '*' : '')) })`);
  await shot('garage');
  await garTab('Look'); await new Promise(r => setTimeout(r, 200));
  for (const [type, x] of [['mouseDown', 300], ['mouseMove', 380], ['mouseMove', 460], ['mouseUp', 460]]) {
    win.webContents.sendInputEvent({ type, x, y: 360, button: 'left', clickCount: 1 }); await new Promise(r => setTimeout(r, 60));
  }
  await win.webContents.executeJavaScript(`document.querySelector('.gar-swatch[data-c="${0xd7261e}"]').click()`);
  await new Promise(r => setTimeout(r, 500));
  await shot('garage-turned');
  info.garage = await win.webContents.executeJavaScript(`(async () => {
    const tab = name => [...document.querySelectorAll('#garTabs button')].find(b => b.textContent === name).click();
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const shown = !document.getElementById('garageOv').hidden;
    tab('Setup'); await wait(300);
    const wing = document.querySelector('#garBody input[type=range]'); wing.value = 10; wing.dispatchEvent(new Event('input'));
    await wait(300);
    const stats = [...document.querySelectorAll('.gar-stat')].map(t => t.textContent);
    return { shown, stats, sliders: document.querySelectorAll('#garBody input[type=range]').length };
  })()`);
  info.garage.car = garageCar;
  await shot('garage-setup');
  // Setup in groups: the Brakes chip (brake balance, migration, engine braking), + on migration, then ALL STOCK
  Object.assign(info.garage, await win.webContents.executeJavaScript(`(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms)), rows = () => [...document.querySelectorAll('#garBody .gar-set')];
    [...document.querySelectorAll('#garSetChips button')].find(b => b.dataset.g === 'brakes').click(); await wait(200);
    const mig = rows().find(r => r.querySelector('.lbl').textContent === 'Brake migration');
    mig.querySelector('[aria-label=More]').click(); await wait(100);
    const brakes = { items: rows().map(r => r.querySelector('.lbl').textContent).join(', '), fresh: document.querySelectorAll('#garBody .gar-new').length,
      migration: mig.querySelector('output').textContent, note: mig.querySelector('.note').textContent, count: document.getElementById('garSetCount').textContent,
      dot: document.querySelector('#garSetChips [data-g=brakes]').classList.contains('changed') };
    [...document.querySelectorAll('#garSetChips button')].find(b => b.dataset.g === 'diff').click(); await wait(200);
    rows().find(r => r.querySelector('.lbl').textContent.startsWith('Exit')).querySelector('[aria-label=Less]').click(); await wait(100);
    const diff = rows().map(r => r.querySelector('.lbl').textContent + ' ' + r.querySelector('output').textContent).join(', ');
    [...document.querySelectorAll('#garSetChips button')].find(b => b.dataset.g === 'tyres').click(); await wait(200);
    const pressures = rows().map(r => r.querySelector('.lbl').textContent + ' ' + r.querySelector('output').textContent).join(', ');
    [...document.querySelectorAll('#garSetChips button')].find(b => b.dataset.g === 'suspension').click(); await wait(200);
    const suspension = rows().length + ' items, ' + rows().filter(r => r.querySelector('.gar-new')).length + ' new';
    [...document.querySelectorAll('#garSetChips button')].find(b => b.dataset.g === 'dampers').click(); await wait(200);
    const dampers = rows().map(r => r.querySelector('.lbl').textContent).join(', ');
    return { brakes, diff, pressures, suspension, dampers };
  })()`));
  await shot('garage-dampers');
  await win.webContents.executeJavaScript(`[...document.querySelectorAll('#garBody button')].find(b => b.textContent === 'ALL STOCK').click()`);
  info.garage.allStock = await win.webContents.executeJavaScript(`document.getElementById('garSetCount').textContent`);
  // Tyres & pit: start on softs, next stop hards (screenshot), then back to the defaults
  Object.assign(info.garage, await win.webContents.executeJavaScript(`(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms)), pick = (label, text) => [...document.querySelectorAll('#garBody .set-item')]
      .find(r => r.querySelector('.lbl')?.textContent === label).querySelectorAll('.seg button').forEach(b => { if (b.textContent === text) b.click(); });
    [...document.querySelectorAll('#garTabs button')].find(b => b.textContent === 'Tyres & pit').click(); await wait(200);
    pick('Start on', 'SOFT'); pick('Next tyres', 'HARD'); await wait(200);
    return { tyres: document.querySelectorAll('.gar-cmp-row').length + ' compounds, ' + [...document.querySelectorAll('#garBody [aria-pressed=true]')].map(b => b.textContent).join(' ') };
  })()`));
  await shot('garage-tyres');
  await win.webContents.executeJavaScript(`[...document.querySelectorAll('#garBody button')].find(b => b.textContent === 'Reset tyres & pit').click()`);
  // the free livery on the 2026 car (garage-look.js): Zones (click the car → its zone, paint it green), Layers (a stripe and a
  // chevron dragged on the car), Spray (a stroke across the side), Parts (titanium exhaust, matte carbon), a name; shots from
  // the side and the rear; the Lights tab; then the look reset and the car as it was
  const lookTab = name => win.webContents.executeJavaScript(`[...document.querySelectorAll('.gar-looktabs button')].find(b => b.textContent === ${JSON.stringify(name)})?.click()`);
  const mouse = async pts => { for (const [type, x, y, button = 'left'] of pts) { win.webContents.sendInputEvent({ type, x, y, button, clickCount: 1 }); await new Promise(r => setTimeout(r, 50)); } };
  const wasModel = await win.webContents.executeJavaScript(`(async () => {
    [...document.querySelectorAll('#garTabs button')].find(b => b.textContent === 'Look').click(); await new Promise(r => setTimeout(r, 200));
    const was = document.querySelector('#garBody .seg [aria-pressed=true]')?.textContent;
    [...document.querySelectorAll('#garBody .seg button')].find(b => b.textContent === '2026')?.click(); await new Promise(r => setTimeout(r, 900));
    [...document.querySelectorAll('#garViews button')].find(b => b.textContent === 'SIDE').click(); return was;
  })()`);
  await new Promise(r => setTimeout(r, 400));
  // (where the car is on screen: a scan of what the pointer would hit; the strokes go along its middle row)
  const onCar = await win.webContents.executeJavaScript(`(() => { const pts = [];
    for (let x = 0; x < innerWidth; x += 12) for (let y = 60; y < innerHeight - 40; y += 12) if (window.__garage.hitAt(x, y)?.role === 'paint_main') pts.push([x, y]);
    const ys = pts.map(p => p[1]).sort((a, b) => a - b), y = ys[ys.length >> 1], row = pts.filter(p => Math.abs(p[1] - y) < 13).map(p => p[0]).sort((a, b) => a - b);
    return { y, xs: row, n: pts.length }; })()`);
  const midY = onCar.y, row = onCar.xs, at = f => row[Math.min(row.length - 1, Math.floor(f * row.length))], midX = at(0.5);
  await lookTab('Zones'); await new Promise(r => setTimeout(r, 150));
  await win.webContents.executeJavaScript(`[...document.querySelectorAll('.gar-zone')].find(b => b.textContent === 'Front wing').click()`);
  await mouse([['mouseDown', midX, midY], ['mouseUp', midX, midY]]);
  info.livery = { found: onCar.n, zone: await win.webContents.executeJavaScript(`document.querySelector('.gar-zone[aria-pressed=true]')?.textContent`) };
  await win.webContents.executeJavaScript(`[...document.querySelectorAll('#garBody .gar-stack')][2].querySelectorAll('.gar-swatch')[3].click()`);
  await lookTab('Layers'); await new Promise(r => setTimeout(r, 150));
  await win.webContents.executeJavaScript(`(async () => { const add = k => [...document.querySelectorAll('#garBody .gar-chips button')].find(b => b.textContent === '+ ' + k).click();
    add('Stripe'); await new Promise(r => setTimeout(r, 100)); add('Shape'); })()`);
  await new Promise(r => setTimeout(r, 200));
  const before = await win.webContents.executeJavaScript(`[...document.querySelectorAll('.gar-range output')].slice(4).map(o => o.textContent).join(' ')`);
  await mouse([['mouseDown', at(0.4), midY], ['mouseMove', at(0.45), midY], ['mouseMove', at(0.5), midY], ['mouseUp', at(0.5), midY]]);
  await new Promise(r => setTimeout(r, 200));
  info.livery.layers = await win.webContents.executeJavaScript(`document.querySelectorAll('.gar-layer').length`);
  info.livery.moved = before !== await win.webContents.executeJavaScript(`[...document.querySelectorAll('.gar-range output')].slice(4).map(o => o.textContent).join(' ')`);
  await lookTab('Spray'); await new Promise(r => setTimeout(r, 150));
  await mouse([['mouseDown', at(0.15), midY], ['mouseMove', at(0.35), midY], ['mouseMove', at(0.55), midY], ['mouseMove', at(0.75), midY], ['mouseUp', at(0.75), midY]]);
  await new Promise(r => setTimeout(r, 200));
  info.livery.spray = await win.webContents.executeJavaScript(`[...document.querySelectorAll('#garBody .note')].map(n => n.textContent).find(t => /strokes/.test(t))?.split(' · ')[0]`);
  await lookTab('Parts'); await new Promise(r => setTimeout(r, 150));
  await win.webContents.executeJavaScript(`(() => { const pick = t => [...document.querySelectorAll('#garBody .seg button')].find(b => b.textContent === t).click();
    pick('MATTE'); pick('TI TINT'); })()`);
  await lookTab('Number & name'); await new Promise(r => setTimeout(r, 150));
  await win.webContents.executeJavaScript(`(() => { const t = document.querySelector('#garBody .gar-text'); t.value = 'SMOKE'; t.dispatchEvent(new Event('input')); t.dispatchEvent(new Event('change')); })()`);
  await lookTab('Zones'); await new Promise(r => setTimeout(r, 600));
  await shot('garage-livery');
  await win.webContents.executeJavaScript(`[...document.querySelectorAll('#garViews button')].find(b => b.textContent === 'REAR').click()`);
  await new Promise(r => setTimeout(r, 500));
  await shot('garage-livery-rear');
  await lookTab('Lights'); await new Promise(r => setTimeout(r, 150));
  info.livery.lights = await win.webContents.executeJavaScript(`(async () => {
    const pick = t => [...document.querySelectorAll('#garBody .seg button')].find(b => b.textContent === t).click(), on = () => [...document.querySelectorAll('#garBody .seg [aria-pressed=true]')].map(b => b.textContent).join(' / ');
    const before = on(); pick('REAL + BRAKING'); await new Promise(r => setTimeout(r, 150)); const after = on(); pick('REAL'); return before + ' → ' + after;
  })()`);
  await new Promise(r => setTimeout(r, 500));
  info.livery.saved = await win.webContents.executeJavaScript(`(() => { const l = JSON.parse(localStorage.getItem('gridline.garage')).livery;
    return { zones: Object.keys(l.zones).length, layers: l.layers.length, strokes: l.spray.length, exhaust: l.parts.exhaust, carbon: l.parts.carbon, name: l.name }; })()`);
  await win.webContents.executeJavaScript(`(async () => {
    [...document.querySelectorAll('#garBody button')].find(b => b.textContent === 'Reset look').click(); await new Promise(r => setTimeout(r, 200));
    [...document.querySelectorAll('#garBody .seg button')].find(b => b.textContent === ${JSON.stringify(wasModel)})?.click(); await new Promise(r => setTimeout(r, 600));
  })()`);
  Object.assign(info.garage, await win.webContents.executeJavaScript(`(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    [...document.querySelectorAll('#garTabs button')].find(b => b.textContent === 'Open mods').click(); await wait(200);
    const power = document.querySelector('#garBody input[type=range]'); power.value = 150; power.dispatchEvent(new Event('input')); await wait(100);
    const modified = document.getElementById('garCar').textContent;
    [...document.querySelectorAll('#garBody button')].find(b => b.textContent === 'Reset all mods').click(); await wait(100);
    const after = document.getElementById('garCar').textContent;
    document.getElementById('garClose').click(); await wait(200);
    return { modified, after, backToMenu: !document.getElementById('startOv').hidden, summary: document.getElementById('setupSummary').textContent };
  })()`));
  // GRIDLINE_SMOKE_STOP=garage: stop after the garage (a quick check of it alone; check-smoke.mjs then reports the rest missing)
  if (process.env.GRIDLINE_SMOKE_STOP === 'garage') { console.log(JSON.stringify({ ...info, errors })); app.exit(0); return; }
  // pick the next circuit (the race below runs there): the menu shows its name, outline and 3D scene
  await win.webContents.executeJavaScript(`document.querySelector('#trackStep [data-d="1"]').click()`);
  await new Promise(r => setTimeout(r, 1500));
  info.circuit = await win.webContents.executeJavaScript(`document.getElementById('eventLine').textContent`);
  fs.writeFileSync(smokeOut.replace(/(\.png)?$/, '-circuit.png'), (await capture(win)).toPNG());
  // Aero zones: drag zone 1's end 60 m further (screenshot), delete it, back to automatic, Done → the start menu
  info.zones = await win.webContents.executeJavaScript(`(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms)), E = window.__zoneEditor;
    document.getElementById('zonesBtn').click(); await wait(300);
    const before = E.zones, z = before[0], mode0 = document.getElementById('zoneMode').textContent;
    const fire = (type, [x, y]) => document.getElementById('zoneMap').dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, pointerId: 1, bubbles: true }));
    fire('pointerdown', E.pointAt(z.to)); fire('pointermove', E.pointAt(z.to + 30)); fire('pointermove', E.pointAt(z.to + 60)); fire('pointerup', E.pointAt(z.to + 60));
    await wait(200);
    const dragged = E.zones[0], mode1 = document.getElementById('zoneMode').textContent;
    const warn = [...document.querySelectorAll('#zoneList .warn')].map(e => e.textContent);
    return { count: before.length, mode0, mode1, grew: Math.round((dragged.to - dragged.from) - (z.to - z.from)), warn };
  })()`);
  fs.writeFileSync(smokeOut.replace(/(\.png)?$/, '-zones.png'), (await capture(win)).toPNG());
  Object.assign(info.zones, await win.webContents.executeJavaScript(`(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms)), E = window.__zoneEditor, n = E.zones.length;
    [...document.querySelectorAll('#zoneList button')].find(b => b.textContent === 'Delete').click(); await wait(100);
    const deleted = n - E.zones.length;
    document.getElementById('zoneReset').click(); await wait(100);
    const mode = document.getElementById('zoneMode').textContent;
    document.getElementById('zoneClose').click(); await wait(200);
    return { deleted, reset: mode, backToMenu: !document.getElementById('startOv').hidden };
  })()`));
  // the start menu: home (tiles), Race weekend (car, circuit, field, rules, grid), the time trial page; then home again
  // (GRIDLINE_SMOKE_CLASS=fe: the CAR step picks that car, as a player does: from here on the player races it)
  info.menu = await win.webContents.executeJavaScript(`(async () => {
    const pick = ${JSON.stringify(process.env.GRIDLINE_SMOKE_CLASS || '')};
    const wait = ms => new Promise(r => setTimeout(r, ms)), $ = id => document.getElementById(id);
    const home = { tiles: document.querySelectorAll('.mn-tile').length, cont: $('contTitle').textContent };
    // the focus moves with the arrow keys / D-pad: Continue → right = Race weekend → down = Quick race
    $('contGo').focus(); const key = k => dispatchEvent(new KeyboardEvent('keydown', { key: k }));
    key('ArrowRight'); const right = document.activeElement.id; key('ArrowDown'); home.nav = [right, document.activeElement.id];
    $('tileRace').click(); await wait(200);
    // the CAR step: the picked car's numbers, COMPARE = every car's (the smoke's other car picked here)
    const rows = () => $('carRows').children.length + ' rows × ' + ($('carRows').firstElementChild.children.length - 1);
    const car = { one: rows() }; document.querySelector('#carHead .mn-compare').click(); await wait(100); car.compare = rows();
    car.list = [...$('carList').children].map(b => b.textContent);
    if (pick) { document.querySelector('#carList [data-id="' + pick + '"]').click(); await wait(100); }
    car.picked = document.querySelector('#carList [aria-checked=true]').dataset.id;
    return { home, car };
  })()`);
  fs.writeFileSync(smokeOut.replace(/(\.png)?$/, '-menu-car.png'), (await capture(win)).toPNG());
  if (process.env.GRIDLINE_SMOKE_CLASS) info.carClass = info.menu.car.picked;
  Object.assign(info.menu, await win.webContents.executeJavaScript(`(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms)), $ = id => document.getElementById(id);
    document.querySelector('#carHead .mn-compare').click(); await wait(100);
    const steps = [];
    for (let k = 0; k < 5; k++) { steps.push(document.querySelector('#raceSteps [data-step="' + k + '"] small').textContent); if (k < 4) { $('raceNext').click(); await wait(150); } }
    for (let i = 0; i < 40 && /Timing/.test($('gridPreview').textContent); i++) await wait(250);
    return { steps, grid: $('gridPreview').children.length, start: !$('startBtn').hidden && $('startBtn').textContent, circuits: $('circuitList').children.length };
  })()`));
  fs.writeFileSync(smokeOut.replace(/(\.png)?$/, '-menu-grid.png'), (await capture(win)).toPNG());
  await win.webContents.executeJavaScript(`document.querySelector('#raceSteps [data-step="1"]').click()`);
  await new Promise(r => setTimeout(r, 300));
  fs.writeFileSync(smokeOut.replace(/(\.png)?$/, '-menu-circuit.png'), (await capture(win)).toPNG());
  // Real circuits HIDE: only Gridline's own in the list, the Continue tile's count follows; SHOW again
  info.menu.real = await win.webContents.executeJavaScript(`(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms)), seg = document.getElementById('realSeg'), shown = () => [...document.querySelectorAll('#circuitList button')].filter(b => !b.hidden).length;
    const all = shown(); seg.querySelector('[data-v="off"]').click(); await wait(200);
    const own = shown(), count = document.getElementById('contDots').textContent;
    seg.querySelector('[data-v="on"]').click(); await wait(200);
    // RATED FOR <car> / ALL: the street and GT circuits only with ALL for the GP hybrid
    const rate = document.getElementById('rateSeg'), rated = shown(); rate.querySelector('[data-v="all"]').click(); await wait(200);
    const unrated = document.querySelectorAll('#circuitList button.unrated:not([hidden])').length, every = shown();
    rate.querySelector('[data-v="rated"]').click(); await wait(200);
    return { all, own, count, back: shown(), rated, every, unrated, label: rate.querySelector('[data-v="rated"]').textContent };
  })()`);
  await win.webContents.executeJavaScript(`document.getElementById('raceBack').click()`);
  // start a race: lights take about 5-7 s, so after 9 s the race clock must be running; second screenshot in-race
  await win.webContents.executeJavaScript(`document.getElementById('startBtn').click()`);
  // lights out takes ~5-7 s; on a slow machine (CI: software rendering) longer, so wait for the race clock (≤ 60 s)
  await new Promise(r => setTimeout(r, 9000));
  for (let i = 0; i < 100 && (await win.webContents.executeJavaScript(`document.getElementById('tCur').textContent`)) === '0:00.000'; i++) await new Promise(r => setTimeout(r, 500));
  info.race = await win.webContents.executeJavaScript(`({ hud: !document.getElementById('hud').hidden,
    lapTime: document.getElementById('tCur').textContent, position: document.getElementById('pos').textContent,
    cars: document.querySelectorAll('#towerList > *').length, sound: window.gridlineDebug.soundReady() })`);
  fs.writeFileSync(smokeOut.replace(/(\.png)?$/, '-race.png'), (await capture(win)).toPNG());
  // (another car class: what its HUD shows a few seconds in (Formula E: the energy row, the battery, the power, the
  // attack mode chip); attack mode is staged on after the replay check below (it can't be replayed))
  if (info.carClass) {
    const hud = `({ cls: gridlineDebug.raceClass?.(), fuelLbl: document.getElementById('fuelLbl').textContent, fuel: document.getElementById('fuel').textContent,
      ers: document.getElementById('ersPct').textContent, ecu: document.getElementById('ecuMap').hidden ? '' : document.getElementById('ecuMap').textContent,
      boost: document.getElementById('boostTag').classList.contains('on') ? document.getElementById('boostTag').textContent : '' })`;
    await new Promise(r => setTimeout(r, 4000));
    info.classRace = { start: await win.webContents.executeJavaScript(hud) };
    fs.writeFileSync(smokeOut.replace(/(\.png)?$/, '-class-hud.png'), (await capture(win)).toPNG());
    info.classRace.hud = hud;
  }
  // (GRIDLINE_SMOKE_CRASH=dv: a staged launch from behind the car: screenshots in the air and after the landing, the
  // debris of the front wing on the road)
  if (process.env.GRIDLINE_SMOKE_CRASH) {
    info.crash = { hitbox: await win.webContents.executeJavaScript(`gridlineDebug.hitbox()`), with: await win.webContents.executeJavaScript(`gridlineDebug.crash(${+process.env.GRIDLINE_SMOKE_CRASH || 22})`), air: [] };
    for (const [ms, name] of [[250, 'crash-1'], [250, 'crash-2'], [300, 'crash-3'], [2500, 'crash-4']]) {
      await new Promise(r => setTimeout(r, ms));
      info.crash.air.push(await win.webContents.executeJavaScript(`gridlineDebug.air()`));
      fs.writeFileSync(smokeOut.replace(/(\.png)?$/, `-${name}.png`), (await capture(win)).toPNG());
    }
  }
  // BOX (B): the request shows in the HUD and the team answers on the radio
  await win.webContents.executeJavaScript(`dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyB', key: 'b' })); dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyB', key: 'b' }))`);
  await new Promise(r => setTimeout(r, 300));
  info.box = await win.webContents.executeJavaScript(`({ pit: document.getElementById('pitState').textContent, radio: document.getElementById('radioText').textContent,
       car: document.getElementById('fuel').textContent + ' / ' + document.getElementById('tyres').textContent })`);
  // active aero: full throttle down the straight until the wings open (straight mode chip), screenshot
  await win.webContents.executeJavaScript(`dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', key: 'w' }))`);
  info.aero = { opened: false };
  for (let i = 0; i < 60 && !info.aero.opened; i++) {
    await new Promise(r => setTimeout(r, 200));
    const s = await win.webContents.executeJavaScript(`({ car: window.gridlineDebug.car(), chip: document.getElementById('aeroTag').classList.contains('on') })`);
    info.aero = { opened: s.car.aeroOpen > 0.99 && s.chip, kmh: s.car.kmh, chip: s.chip };
  }
  if (info.aero.opened) fs.writeFileSync(smokeOut.replace(/(\.png)?$/, '-aero.png'), (await capture(win)).toPNG());
  await win.webContents.executeJavaScript(`dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW', key: 'w' }))`);
  // cockpit camera (C), steering held right for a moment: the driver's arms and the wheel screen
  await win.webContents.executeJavaScript(`dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyC', key: 'c' })); dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyC', key: 'c' }));
    addEventListener('keydown', () => {}); dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyD', key: 'd' }))`);
  await new Promise(r => setTimeout(r, 700));
  fs.writeFileSync(smokeOut.replace(/(\.png)?$/, '-cockpit.png'), (await capture(win)).toPNG());
  await win.webContents.executeJavaScript(`dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyD', key: 'd' }))`);
  // (GRIDLINE_SMOKE_COCKPIT="back,height,fov": the cockpit camera set like a player's, then a screenshot of it)
  if (process.env.GRIDLINE_SMOKE_COCKPIT) {
    const [back, height, fov] = process.env.GRIDLINE_SMOKE_COCKPIT.split(',').map(Number);
    await win.webContents.executeJavaScript(`gridlineDebug.setCamera('cockpit', ${JSON.stringify({ back, height, fov })})`);
    await new Promise(r => setTimeout(r, 600));
    fs.writeFileSync(smokeOut.replace(/(\.png)?$/, '-cockpit-player.png'), (await capture(win)).toPNG());
    console.log("MIRRORS", await win.webContents.executeJavaScript(`JSON.stringify({ t: typeof window.__mirrors, n: window.__mirrors?.count, info: window.__mirrors?.info?.() })`));
  }
  // the rear-view mirror strip on the HUD (Settings → Driving), screenshot from the cockpit, then off again
  await win.webContents.executeJavaScript(`gridlineDebug.setPref('hudMirror', true)`);
  await new Promise(r => setTimeout(r, 300));
  fs.writeFileSync(smokeOut.replace(/(\.png)?$/, '-mirror.png'), (await capture(win)).toPNG());
  await win.webContents.executeJavaScript(`gridlineDebug.setPref('hudMirror', false)`);
  // look back (R held) from the cockpit: the rear view, then back to the cockpit
  await win.webContents.executeJavaScript(`dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyR', key: 'r' }))`);
  await new Promise(r => setTimeout(r, 300));
  fs.writeFileSync(smokeOut.replace(/(\.png)?$/, '-lookback.png'), (await capture(win)).toPNG());
  await win.webContents.executeJavaScript(`dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyR', key: 'r' }))`);
  // damage on the HUD (canvas E1 + E2): a hit on the wing → the card and the panel (the part marked NEW), 4 s later the panel alone
  const dmgState = () => win.webContents.executeJavaScript(`({ card: !document.getElementById('dmgCard').hidden && document.getElementById('dmgCardTitle').textContent,
    panel: !document.getElementById('dmgPanel').hidden, rows: document.getElementById('dmgList').textContent, fresh: !!document.querySelector('#dmgList em'),
    total: document.getElementById('dmgTotal').textContent, advice: document.getElementById('dmgDo').textContent })`);
  info.damage = { set: await win.webContents.executeJavaScript(`gridlineDebug.damage({ wing: 0.4, floor: 0.12 }, 'wing')`) };
  // (polled: on CI's software rendering a frame can take most of a second)
  for (let i = 0; i < 20; i++) { await new Promise(r => setTimeout(r, 200)); info.damage.hit = await dmgState(); if (info.damage.hit.card && info.damage.hit.fresh) break; }
  info.damage.flow = await win.webContents.executeJavaScript(`gridlineDebug.flow()`);
  fs.writeFileSync(smokeOut.replace(/(\.png)?$/, '-damage-hit.png'), (await capture(win)).toPNG());
  await new Promise(r => setTimeout(r, 4300));
  info.damage.after = await dmgState();
  fs.writeFileSync(smokeOut.replace(/(\.png)?$/, '-damage-after.png'), (await capture(win)).toPNG());
  // the brake bias on the wheel (] = forward 0.5 %): the HUD's BB line, amber once moved
  info.bias = { before: await win.webContents.executeJavaScript(`document.getElementById('bbNum').textContent`) };
  await win.webContents.executeJavaScript(`dispatchEvent(new KeyboardEvent('keydown', { code: 'BracketRight', key: ']' })); dispatchEvent(new KeyboardEvent('keyup', { code: 'BracketRight', key: ']' }))`);
  for (let i = 0; i < 25 && !info.bias.moved; i++) {
    await new Promise(r => setTimeout(r, 200));
    Object.assign(info.bias, await win.webContents.executeJavaScript(`({ after: document.getElementById('bbNum').textContent, moved: document.getElementById('bbNum').classList.contains('moved') })`));
  }
  info.bias.flow = await win.webContents.executeJavaScript(`gridlineDebug.flow()`);
  fs.writeFileSync(smokeOut.replace(/(\.png)?$/, '-bias.png'), (await capture(win)).toPNG());
  await win.webContents.executeJavaScript(`document.getElementById('pauseBtn').click()`);
  // the pause menu's pit box (screenshot): the compound on the car, the damage with its repairs, the next stop's plan
  await new Promise(r => setTimeout(r, 200));
  info.pitBox = await win.webContents.executeJavaScript(`(() => { const b = document.getElementById('pitBox'); return b.hidden ? 'hidden' : b.textContent; })()`);
  fs.writeFileSync(smokeOut.replace(/(\.png)?$/, '-pause.png'), (await capture(win)).toPNG());
  await win.webContents.executeJavaScript(`gridlineDebug.damage()`);
  // settings from the pause menu, Controller tab (screenshot), then Done returns to the pause menu
  await win.webContents.executeJavaScript(`document.getElementById('pauseSettingsBtn').click();
    [...document.querySelectorAll('#setTabs button')].find(b => b.textContent === 'Controller').click()`);
  await new Promise(r => setTimeout(r, 300));
  fs.writeFileSync(smokeOut.replace(/(\.png)?$/, '-settings.png'), (await capture(win)).toPNG());
  info.settings = await win.webContents.executeJavaScript(`(() => { const shown = !document.getElementById('setOv').hidden;
    const smoothing = document.querySelector('#setBody output').textContent; document.getElementById('setClose').click();
    return { shown, smoothing, backToPause: !document.getElementById('pauseOv').hidden }; })()`);
  // Settings → Controller → Connect phone: the QR code shows (screenshot); a phone (a WebSocket client here) joins,
  // steers and presses gas; the game drives from it; then Stop
  await win.webContents.executeJavaScript(`document.getElementById('pauseSettingsBtn').click();
    [...document.querySelectorAll('#setTabs button')].find(b => b.textContent === 'Controller').click();
    [...document.querySelectorAll('#setBody button')].find(b => b.textContent === 'Connect phone').click()`);
  await new Promise(r => setTimeout(r, 2500));
  fs.writeFileSync(smokeOut.replace(/(\.png)?$/, '-phone.png'), (await capture(win)).toPNG());
  info.phone = await (async () => {
    const st = phone.status(), url = new URL(st.url);
    if (!st.running) return { error: st.error || 'not running' };
    const WebSocket = require('ws');
    // (connect, retried for up to 10 s as a phone would: on CI's slow Windows the server can still reset the first tries)
    const connect = async (addr, opts) => {
      for (let k = 0; ; k++) {
        const c = new WebSocket(addr, opts);
        try { await new Promise((r, j) => { c.once('open', r); c.once('error', j); }); c.on('error', () => {}); return c; }
        catch (e) { c.terminate(); if (k >= 19) throw e; await new Promise(r => setTimeout(r, 500)); }
      }
    };
    const ws = await connect(`wss://127.0.0.1:${st.port}/ws?t=${url.searchParams.get('t')}`, { rejectUnauthorized: false });
    const feed = setInterval(() => ws.send(JSON.stringify({ s: 0.6, g: 1, b: 0, k: 0 })), 16);
    await new Promise(r => setTimeout(r, 600));
    const seen = await win.webContents.executeJavaScript(`({ ...gridlineDebug.input(), state: document.querySelector('.dev-state').textContent,
      inUse: document.querySelector('.dev-row.active b')?.textContent })`);
    // back to the race for 3 s on full lock and full gas: the phone gets force feedback ({fx}: slides, kerbs, grass)
    const fx = [];
    // (+ the phone designer: answer the game's request for our profile, keep the layout it sends)
    let sentLayout = null;
    ws.on('message', m => { const d = JSON.parse(m); if (d.fx) fx.push(d.fx);
      if (d.getCfg) ws.send(JSON.stringify({ cfg: { buttons: [{ label: 'BOX', bind: 'X', side: 'pit' }, { label: 'DRS', bind: 'UP', side: 'race' }] }, scr: { w: 844, h: 390 } }));
      if (d.setLayout) sentLayout = d.setLayout; });
    await win.webContents.executeJavaScript(`document.getElementById('setClose').click(); document.getElementById('resumeBtn').click()`);
    await resumed();
    clearInterval(feed);
    const steerHard = setInterval(() => ws.send(JSON.stringify({ s: 1, g: 1, b: 0, k: 0 })), 16);
    await new Promise(r => setTimeout(r, 1500));
    // (the steering assist, on by default: the phone's full tilt steers through it, short of the full lock; polled: on CI's
    // software rendering the race can take seconds to get going again after the pause)
    let assisted = null;
    for (let i = 0; i < 40 && !(assisted?.padAssist && assisted.kmh > 20); i++) {
      assisted = await win.webContents.executeJavaScript(`gridlineDebug.playerState()`);
      if (!(assisted?.padAssist && assisted.kmh > 20)) await new Promise(r => setTimeout(r, 200));
    }
    await new Promise(r => setTimeout(r, 1500));
    clearInterval(steerHard);
    // the phone says it was put down: the race pauses behind "Phone wheel put down" (screenshot); "I'm here" on the
    // phone (a back to 0) → a 3-2-1 count, then the race runs again
    const awaySend = a => () => ws.send(JSON.stringify({ s: 0, g: 0, b: 0, k: 0, a }));
    let feedAway = setInterval(awaySend(1), 16);
    await new Promise(r => setTimeout(r, 400));
    const awayShown = await win.webContents.executeJavaScript(`({ shown: !document.getElementById('awayOv').hidden, title: document.getElementById('awayTitle').textContent })`);
    fs.writeFileSync(smokeOut.replace(/(\.png)?$/, '-away.png'), (await capture(win)).toPNG());
    clearInterval(feedAway); feedAway = setInterval(awaySend(0), 16);
    await new Promise(r => setTimeout(r, 2800));
    clearInterval(feedAway);
    const awayBack = await win.webContents.executeJavaScript(`({ hidden: document.getElementById('awayOv').hidden, running: !document.getElementById('hud').hidden && document.getElementById('pauseOv').hidden })`);
    // Settings → Buttons with the phone: a press shows what it does; SET on straight mode + the phone's Guide button binds
    // it (screenshot), then reset. (Phone bits: BACK 6, GUIDE 8.)
    const press = async (k, ms) => { const f = setInterval(() => ws.send(JSON.stringify({ s: 0, g: 0, b: 0, k })), 16); await new Promise(r => setTimeout(r, ms)); clearInterval(f); };
    await win.webContents.executeJavaScript(`document.getElementById('pauseBtn').click(); document.getElementById('pauseSettingsBtn').click();
      [...document.querySelectorAll('#setTabs button')].find(b => b.textContent === 'Buttons').click()`);
    await press(1 << 6, 300);
    const buttonsLive = await win.webContents.executeJavaScript(`document.querySelector('.bm-live').textContent`);
    await press(0, 150);
    await win.webContents.executeJavaScript(`[...document.querySelectorAll('.bm-row')].find(r => r.querySelector('b').textContent.startsWith('Straight mode'))
      .querySelector('.bm-keys button').click()`);
    await press(1 << 8, 200); await press(0, 150);
    const buttonsBound = await win.webContents.executeJavaScript(`[...[...document.querySelectorAll('.bm-row')].find(r => r.querySelector('b').textContent.startsWith('Straight mode'))
      .querySelectorAll('.bm-chip > span')].map(e => e.textContent)`);
    fs.writeFileSync(smokeOut.replace(/(\.png)?$/, '-buttons.png'), (await capture(win)).toPNG());
    await win.webContents.executeJavaScript(`[...document.querySelectorAll('#setBody button')].find(b => b.textContent === 'Reset to default').click();
      document.getElementById('setClose').click(); document.getElementById('resumeBtn').click()`);
    await resumed();
    // the race wheel's map row: a tap on ATTACK (2) switches the ECU to MANUAL and picks it (phone e / eq)
    const ecuFeed = setInterval(() => ws.send(JSON.stringify({ s: 0, g: 0, b: 0, k: 0, e: 2, eq: 4242 })), 16);
    // (CI's software rendering runs the sim slowly: wait until it took the map, up to 5 s)
    let ecu = null;
    for (let i = 0; i < 50; i++) { await new Promise(r => setTimeout(r, 200)); ecu = await win.webContents.executeJavaScript(`gridlineDebug.playerState()`); if (i >= 1 && ecu?.ecuMode === 'manual' && ecu?.ecuMap === 2) break; }
    const ecuFlow = await win.webContents.executeJavaScript(`gridlineDebug.flow()`);
    clearInterval(ecuFeed);
    await win.webContents.executeJavaScript(`document.getElementById('pauseBtn').click(); document.getElementById('pauseSettingsBtn').click();
      [...document.querySelectorAll('#setTabs button')].find(b => b.textContent === 'Controller').click()`);
    await new Promise(r => setTimeout(r, 300));          // paused: the rumble's last message (all 0) arrives
    // the phone designer: Design its layout → the phone page in a frame (screenshot) → DONE → the layout reaches the phone
    await win.webContents.executeJavaScript(`[...document.querySelectorAll('#setBody button')].find(b => b.textContent === 'Design its layout')?.click()`);
    let designFrame = null;
    for (let k = 0; k < 40 && !designFrame; k++) {
      await new Promise(r => setTimeout(r, 100));
      designFrame = win.webContents.mainFrame.framesInSubtree.find(f => f.url.includes('designer'));
    }
    // (polled: the phone page in the frame can take seconds to draw its layout on CI's software rendering)
    let designBoxes = 0;
    for (let k = 0; k < 50 && designFrame && designBoxes < 8; k++) {
      await new Promise(r => setTimeout(r, 200));
      designBoxes = await designFrame.executeJavaScript(`document.querySelectorAll('.ed-box').length`);
    }
    fs.writeFileSync(smokeOut.replace(/(\.png)?$/, '-phone-design.png'), (await capture(win)).toPNG());
    if (designFrame) await designFrame.executeJavaScript(`[...document.querySelectorAll('.ed-tools button')].find(b => b.textContent === 'DONE').click()`);
    await new Promise(r => setTimeout(r, 500));
    const design = { frame: !!designFrame, boxes: designBoxes, sent: !!sentLayout?.free, closed: await win.webContents.executeJavaScript(`document.getElementById('phoneDesignOv').hidden`) };
    ws.close();
    await new Promise(r => setTimeout(r, 400));
    const after = await win.webContents.executeJavaScript(`gridlineDebug.input()`);
    // the phone-wheel app (phone-wheel/app): plain ws:// on the app port, the short pairing code first, then it steers
    const appPhone = await (async () => {
      const aw = await connect(`ws://127.0.0.1:${st.wsPort}/app`), got = [];
      aw.on('message', m => got.push(JSON.parse(m)));
      aw.send(JSON.stringify({ t: st.code }));
      for (let i = 0; i < 20 && !got.some(m => m.paired); i++) await new Promise(r => setTimeout(r, 50));
      const feedApp = setInterval(() => aw.send(JSON.stringify({ s: -0.4, g: 0, b: 0, k: 0 })), 16);
      let seenApp = null;
      for (let i = 0; i < 25 && !(seenApp?.steer < -0.2); i++) { await new Promise(r => setTimeout(r, 200)); seenApp = await win.webContents.executeJavaScript(`gridlineDebug.input()`); }
      clearInterval(feedApp); aw.close();
      await new Promise(r => setTimeout(r, 300));
      return { paired: !!got.find(m => m.paired)?.paired, code: st.code, steer: seenApp.steer, kind: seenApp.kind };
    })();
    await win.webContents.executeJavaScript(`[...document.querySelectorAll('#setBody button')].find(b => b.textContent === 'Stop').click()`);
    await new Promise(r => setTimeout(r, 400));
    return { link: st.link, port: st.port, qr: st.qr.startsWith('<svg'), seen, releasedSteer: after.steer, stopped: !phone.status().running, app: appPhone, away: { ...awayShown, back: awayBack }, buttons: { live: buttonsLive, bound: buttonsBound }, ecu: { mode: ecu?.ecuMode, map: ecu?.ecuMap, flow: ecuFlow }, assist: { preset: assisted?.padAssist, steer: assisted?.steer, kmh: assisted?.kmh }, design,
      feedback: { messages: fx.length, felt: [...new Set(fx.flatMap(f => Object.keys(f).filter(k => k !== 'kh' && f[k] > 0)))], endsAtZero: !!fx.length && !fx.at(-1).k && !fx.at(-1).o && !fx.at(-1).s } };
  })();
  // the race so far (the phone's full lock and gas, pauses, settings opened) driven again from its replay: the same car
  info.replay = await win.webContents.executeJavaScript(`gridlineDebug.replayCheck()`);
  fs.writeFileSync(smokeOut.replace(/(\.png)?$/, '-replay.json'), JSON.stringify(await win.webContents.executeJavaScript(`gridlineDebug.replayData()`)));
  if (info.classRace && info.classRace.hud) {
    const hud = info.classRace.hud; delete info.classRace.hud;
    await win.webContents.executeJavaScript(`document.getElementById('setClose').click(); document.getElementById('resumeBtn')?.click()`);
    await new Promise(r => setTimeout(r, 1500));
    info.classRace.attack = await win.webContents.executeJavaScript(`gridlineDebug.attack(75)`);
    await new Promise(r => setTimeout(r, 600));
    info.classRace.on = await win.webContents.executeJavaScript(hud);
    fs.writeFileSync(smokeOut.replace(/(\.png)?$/, '-class-attack.png'), (await capture(win)).toPNG());
    // (the Blender car: the halo's attack-mode LEDs from the chase camera (C twice from the cockpit; once more = back):
    // the pixels of their purple over the middle of the picture, where the car's halo is; the HUD hidden meanwhile, its
    // attack chip is that purple too)
    const cam = `dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyC', key: 'c' })); dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyC', key: 'c' }))`;
    await win.webContents.executeJavaScript(`${cam}; ${cam}; document.getElementById('hud').style.visibility = 'hidden'`);
    await new Promise(r => setTimeout(r, 500));
    const shot = await capture(win), { width: W, height: H } = shot.getSize(), px = shot.toBitmap();
    fs.writeFileSync(smokeOut.replace(/(\.png)?$/, '-class-halo.png'), shot.toPNG());
    let halo = 0;
    for (let y = Math.floor(H * 0.35); y < H * 0.66; y++) for (let x = Math.floor(W * 0.3); x < W * 0.7; x++) {
      const i = (y * W + x) * 4, b = px[i], g = px[i + 1], r = px[i + 2];     // (BGRA)
      if (b > 200 && r > 120 && r < 200 && g > 70 && g < 140) halo++;
    }
    info.classRace.halo = halo; info.classRace.model = await win.webContents.executeJavaScript(`gridlineDebug.carKind?.() ?? null`);
    await win.webContents.executeJavaScript(`${cam}; document.getElementById('hud').style.visibility = ''`);
    await win.webContents.executeJavaScript(`document.getElementById('pauseBtn').click()`);
    await new Promise(r => setTimeout(r, 400));
    await win.webContents.executeJavaScript(`document.getElementById('pauseSettingsBtn').click()`);
    await new Promise(r => setTimeout(r, 400));
  }
  await win.webContents.executeJavaScript(`document.getElementById('setClose').click()`);
  // Sound studio from Settings → Sound: the bench plays (no errors), screenshot, close
  await win.webContents.executeJavaScript(`document.getElementById('pauseSettingsBtn').click();
    [...document.querySelectorAll('#setTabs button')].find(b => b.textContent === 'Sound').click();
    [...document.querySelectorAll('#setBody button')].find(b => b.textContent.startsWith('Sound studio')).click()`);
  await new Promise(r => setTimeout(r, 1500));
  fs.writeFileSync(smokeOut.replace(/(\.png)?$/, '-studio.png'), (await capture(win)).toPNG());
  info.studio = await win.webContents.executeJavaScript(`(() => { const shown = !document.getElementById('studio').hidden;
    const sliders = document.querySelectorAll('#studio input[type=range]').length;
    [...document.querySelectorAll('#studio button')].find(b => b.textContent === 'CLOSE').click();
    return { shown, sliders, closed: document.getElementById('studio').hidden }; })()`);
  // the grid by lap time (the menu's line, once the rivals are timed), then qualifying: 5 minutes, the timing screen,
  // ended early from the pause menu (no lap: the back of the grid), on to the race from that grid
  await win.webContents.executeJavaScript(`document.getElementById('setClose')?.click(); gridlineDebug.toMenu()`);
  for (let i = 0; i < 40 && /Timing the rivals/.test(await win.webContents.executeJavaScript(`document.getElementById('introText').textContent`)); i++) await new Promise(r => setTimeout(r, 250));
  info.quali = { menu: await win.webContents.executeJavaScript(`document.getElementById('introText').textContent`) };
  await win.webContents.executeJavaScript(`document.querySelector('#qualiSeg [data-q="5"]').click(); document.getElementById('startBtn').click()`);
  // every start goes through the five lights, qualifying too (it used to say GO at once)
  // (polled: on CI's software rendering building the session can take longer than the first light)
  for (let i = 0; i < 40 && !info.quali.lights; i++) { await new Promise(r => setTimeout(r, 250));
    info.quali.lights = await win.webContents.executeJavaScript(`!document.getElementById('lights').hidden && document.querySelectorAll('#lights .on').length`); }
  await new Promise(r => setTimeout(r, 7000));
  Object.assign(info.quali, await win.webContents.executeJavaScript(`({ title: document.getElementById('towerLap').textContent, rows: document.querySelectorAll('#towerList > *').length,
    first: document.querySelector('#towerList li .g').textContent, timeLeft: document.getElementById('timeLeft').textContent, cars: gridlineDebug.playerState() && document.querySelectorAll('#towerList li.me').length })`));
  fs.writeFileSync(smokeOut.replace(/(\.png)?$/, '-quali.png'), (await capture(win)).toPNG());
  if (process.env.GRIDLINE_SMOKE_LAP) {        // (GRIDLINE_SMOKE_LAP: the autopilot drives a lap in qualifying: a time on the timing screen)
    await win.webContents.executeJavaScript(`gridlineDebug.autopilot(0.9)`);
    for (let i = 0; i < 400 && !(await win.webContents.executeJavaScript(`gridlineDebug.playerState().lap >= 2`)); i++) await new Promise(r => setTimeout(r, 250));
    await new Promise(r => setTimeout(r, 600));
    info.quali.lapRow = await win.webContents.executeJavaScript(`document.querySelector('#towerList li.me').textContent`);
    await win.webContents.executeJavaScript(`gridlineDebug.autopilot(0)`);
  }
  await win.webContents.executeJavaScript(`document.getElementById('pauseBtn').click(); document.getElementById('endBtn').click()`);
  await new Promise(r => setTimeout(r, 500));
  Object.assign(info.quali, await win.webContents.executeJavaScript(`({ verdict: document.getElementById('verdict').textContent, next: document.getElementById('againTitle').textContent,
    requali: !document.getElementById('requaliBtn').hidden, table: document.querySelectorAll('#resBody tr').length, pole: document.querySelector('#resBody tr td.r').textContent })`));
  fs.writeFileSync(smokeOut.replace(/(\.png)?$/, '-quali-results.png'), (await capture(win)).toPNG());
  await win.webContents.executeJavaScript(`document.getElementById('againBtn').click()`);
  await new Promise(r => setTimeout(r, 1500));
  Object.assign(info.quali, await win.webContents.executeJavaScript(`({ raceCars: document.querySelectorAll('#towerList > *').length, raceTitle: document.getElementById('towerLap').textContent,
    startSlot: [...document.querySelectorAll('#towerList li')].findIndex(li => li.classList.contains('me')) + 1 })`));
  await win.webContents.executeJavaScript(`gridlineDebug.toMenu(); document.querySelector('#qualiSeg [data-q="off"]').click()`);
  // (GRIDLINE_SMOKE_ONLINE=http://localhost:3100: the leaderboard on this machine, leaderboard/dev.mjs; never the live
  // board: join with sending OFF, a time trial driven by the test driver on your controls, the lap kept; the pause menu's
  // SUBMIT (the board has room) sends it; the start menu's Leaderboard screen shows it on the board)
  if (process.env.GRIDLINE_SMOKE_ONLINE) {
    const js = c => win.webContents.executeJavaScript(c), wait = ms => new Promise(r => setTimeout(r, ms));
    await js(`gridlineDebug.onlineApi(${JSON.stringify(process.env.GRIDLINE_SMOKE_ONLINE)}); document.getElementById('tileTrial').click()`);
    const joined = await js(`gridlineDebug.onlineJoin('Smoke ' + Date.now().toString(36).slice(-6))`);
    await js(`gridlineDebug.onlineAuto(false); document.getElementById('startBtn').click(); gridlineDebug.botDrive(true)`);
    for (let i = 0; i < 800 && !(await js(`gridlineDebug.playerState().lap >= 3`)); i++) await wait(200);
    await wait(1500);                                    // (the lap's run is packed and kept)
    await js(`document.getElementById('pauseBtn').click()`); await wait(1500);
    const button = await js(`({ shown: !document.getElementById('lbPauseBtn').hidden, text: document.getElementById('lbPauseBtn').textContent })`);
    fs.writeFileSync(smokeOut.replace(/(\.png)?$/, '-submit.png'), (await capture(win)).toPNG());
    await js(`document.getElementById('lbPauseBtn').click()`);
    let toast = '';
    for (let i = 0; i < 50 && !/Leaderboard/.test(toast); i++) { await wait(200); toast = await js(`document.getElementById('toast').textContent`); }
    await js(`gridlineDebug.botDrive(false); gridlineDebug.toMenu(); document.getElementById('tileRace').click(); document.getElementById('raceBack').click(); document.getElementById('lbBtn').click()`);
    await wait(800);
    const screen = await js(`[...document.querySelectorAll('#lbList .lb-row')].map(r => r.textContent)`);
    fs.writeFileSync(smokeOut.replace(/(\.png)?$/, '-leaderboard.png'), (await capture(win)).toPNG());
    await js(`document.getElementById('lbClose').click()`);
    info.onlineSend = { joined, button, toast, screen };
  }
  // Settings → Tools: the online leaderboard panel (asks the live server for its physics version; joins nobody)
  await win.webContents.executeJavaScript(`document.getElementById('settingsBtn').click();
    [...document.querySelectorAll('#setTabs button')].find(b => b.textContent === 'Tools').click()`);
  await new Promise(r => setTimeout(r, 2500));
  info.online = await win.webContents.executeJavaScript(`(() => { const c = [...document.querySelectorAll('#setBody .dev-card')].find(c => c.textContent.includes('Online leaderboard'));
    return { shown: !!c, state: c?.querySelector('.dev-state')?.textContent, join: !!c?.querySelector('.ol-name') }; })()`);
  fs.writeFileSync(smokeOut.replace(/(\.png)?$/, '-online.png'), (await capture(win)).toPNG());
  await win.webContents.executeJavaScript(`document.getElementById('setClose').click()`);
  await win.webContents.executeJavaScript(`document.getElementById('setClose')?.click(); gridlineDebug.toMenu();
    document.getElementById('tileTrial').click()`);
  // (GRIDLINE_SMOKE_GHOST=file: race that ghost lap, loaded the way the LOAD button does)
  if (process.env.GRIDLINE_SMOKE_GHOST) await win.webContents.executeJavaScript(`gridlineDebug.loadGhost(${JSON.stringify(fs.readFileSync(process.env.GRIDLINE_SMOKE_GHOST, 'utf8'))})`);
  // the ghost list: yours + every AI level timed (made in the background), then race the ALIEN's lap
  await new Promise(r => setTimeout(r, 1500));
  fs.writeFileSync(smokeOut.replace(/(\.png)?$/, '-trial-menu.png'), (await capture(win)).toPNG());
  info.trial = await win.webContents.executeJavaScript(`({ ghostRow: !document.getElementById('ghostRow').hidden,
    ghosts: [...document.querySelectorAll('#ghostList .ghost-pick')].map(b => b.textContent),
    carsHidden: document.getElementById('carsStep').closest('.row').hidden })`);
  if (!process.env.GRIDLINE_SMOKE_GHOST) await win.webContents.executeJavaScript(`document.querySelector('#ghostList [data-ghost="alien"]').click()`);
  await win.webContents.executeJavaScript(`document.getElementById('startBtn').click()`);
  {                                             // high camera, just after the start: the ghost (ALIEN, or the file's) pulling away
    await win.webContents.executeJavaScript(`dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyC', key: 'c' })); dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyC', key: 'c' })); gridlineDebug.autopilot(0.9)`);
    // (the AI drives your car: beside the ghost's standing start)
    for (let i = 0; i < 40 && !(await win.webContents.executeJavaScript(`gridlineDebug.playerState().lap >= 1`)); i++) await new Promise(r => setTimeout(r, 250));
    await new Promise(r => setTimeout(r, 1200));
    fs.writeFileSync(smokeOut.replace(/(\.png)?$/, '-ghost.png'), (await capture(win)).toPNG());
    await win.webContents.executeJavaScript(`gridlineDebug.autopilot(0)`);
  }
  await new Promise(r => setTimeout(r, 9000));
  Object.assign(info.trial, await win.webContents.executeJavaScript(`({ cars: document.querySelectorAll('#towerList > *').length,
    delta: !document.getElementById('tDelta').hidden, lapTime: document.getElementById('tCur').textContent })`));
  fs.writeFileSync(smokeOut.replace(/(\.png)?$/, '-trial.png'), (await capture(win)).toPNG());
  // the sector panel, and the lap analysis from the pause menu (screenshot), Done = back to the pause menu
  info.sectors = await win.webContents.executeJavaScript(`({ cells: document.querySelectorAll('#secRow .sec').length, minis: document.querySelectorAll('#secMinis span').length,
    ref: document.getElementById('secRef').textContent })`);
  await win.webContents.executeJavaScript(`document.getElementById('pauseBtn').click(); document.getElementById('pauseAnaBtn').click()`);
  await new Promise(r => setTimeout(r, 800));
  fs.writeFileSync(smokeOut.replace(/(\.png)?$/, '-analysis.png'), (await capture(win)).toPNG());
  info.analysis = await win.webContents.executeJavaScript(`(() => { const shown = !document.getElementById('anaOv').hidden;
    const corners = document.querySelectorAll('#anaCorners tr').length, refs = document.querySelectorAll('#anaRef option').length;
    document.getElementById('anaClose').click(); return { shown, corners, refs, backToPause: !document.getElementById('pauseOv').hidden }; })()`);
  // (GRIDLINE_SMOKE_LAP=1: the AI drives your car two full laps, then the sector panel and the analysis of those laps)
  if (process.env.GRIDLINE_SMOKE_LAP) {
    await win.webContents.executeJavaScript(`document.getElementById('resumeBtn').click(); gridlineDebug.autopilot(1)`);
    await resumed();
    for (let i = 0; i < 400 && (await win.webContents.executeJavaScript(`gridlineDebug.playerState().lap`)) < 3; i++) await new Promise(r => setTimeout(r, 500));
    await new Promise(r => setTimeout(r, 9000));
    fs.writeFileSync(smokeOut.replace(/(\.png)?$/, '-sectors-lap.png'), (await capture(win)).toPNG());
    info.sectorsLap = await win.webContents.executeJavaScript(`[...document.querySelectorAll('#secRow .sec, #secMinis span')].map(e => e.className + ' ' + e.textContent.replace(/\s+/g, ' '))`);
    await win.webContents.executeJavaScript(`gridlineDebug.autopilot(0); document.getElementById('pauseBtn').click(); document.getElementById('pauseAnaBtn').click()`);
    await new Promise(r => setTimeout(r, 800));
    fs.writeFileSync(smokeOut.replace(/(\.png)?$/, '-analysis-lap.png'), (await capture(win)).toPNG());
    // COMPARE: the two laps replayed in 2D (play for a moment), then in 3D (chase, then the TV cameras), then Done
    const shot = async name => fs.writeFileSync(smokeOut.replace(/(\.png)?$/, `-${name}.png`), (await capture(win)).toPNG());
    const js = code => win.webContents.executeJavaScript(code);
    await js(`document.getElementById('anaTabCmp').click(); document.getElementById('cmpPos').value = 400; document.getElementById('cmpPos').dispatchEvent(new Event('input'))`);
    await new Promise(r => setTimeout(r, 600));
    const before = await js(`document.getElementById('cmpClock').textContent`);
    await js(`document.getElementById('cmpPlay').click()`);
    await new Promise(r => setTimeout(r, 1500));
    await js(`document.getElementById('cmpPlay').click()`);
    await shot('analysis-cmp');
    info.compare = await js(`({ shown: !document.getElementById('anaCmp').hidden && !document.getElementById('cmp2d').hidden, delta: document.getElementById('cmpDelta').textContent,
      gap: document.getElementById('cmpGap').textContent, before: ${JSON.stringify(before)}, after: document.getElementById('cmpClock').textContent,
      corner: document.querySelector('#cmpCorner .head b')?.textContent ?? '' })`);
    // the 2D map zoomed in: a double-click on the map, then FOLLOW your car while it plays, then the whole circuit again
    await js(`(() => { const cv = document.getElementById('cmpMap'), r = cv.getBoundingClientRect();
      cv.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 })); })()`);
    await js(`document.getElementById('cmpFollow').click(); document.getElementById('cmpPlay').click()`);
    await new Promise(r => setTimeout(r, 1200));
    await js(`document.getElementById('cmpPlay').click()`);
    await new Promise(r => setTimeout(r, 300));                // (a frame to paint the paused button)
    await shot('analysis-zoom');
    info.compare.zoom = await js(`({ zoomed: document.querySelector('.cmp-map').classList.contains('zoomed'), x: document.getElementById('cmpZoomX').textContent,
      follow: document.getElementById('cmpFollow').getAttribute('aria-pressed'), inset: !document.getElementById('cmpZoomMini').hidden })`);
    await js(`(() => { const cv = document.getElementById('cmpMap'); cv.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })); })()`);
    info.compare.zoom.whole = await js(`!document.querySelector('.cmp-map').classList.contains('zoomed')`);
    // the lines by speed: the whole circuit (your lap), then zoomed (both lines), back to gained / lost
    await js(`document.querySelector('#cmpLine [data-l="speed"]').click()`);
    await new Promise(r => setTimeout(r, 300));
    await shot('analysis-speed');
    await js(`document.getElementById('cmpZoomIn').click()`);
    await new Promise(r => setTimeout(r, 300));
    await shot('analysis-speed-zoom');
    info.compare.speed = await js(`({ key: !document.getElementById('cmpSpeedKey').hidden, lo: +document.getElementById('cmpSpdLo').textContent, hi: +document.getElementById('cmpSpdHi').textContent })`);
    await js(`document.querySelector('#cmpLine [data-l="gap"]').click(); document.getElementById('cmpZoomOut').click()`);
    await js(`document.querySelector('#anaView [data-v="3d"]').click()`);
    await new Promise(r => setTimeout(r, 1000));
    await shot('analysis-3d');
    info.compare.chase = await js(`({ on: document.getElementById('anaOv').classList.contains('ana-3d'), tag: !document.getElementById('cmpTag3d').hidden,
      hudHidden: document.getElementById('hud').hidden, vl: document.querySelector('#cmpVl .vl-head')?.textContent ?? '' })`);
    await js(`document.querySelector('#cmpCams [data-id="tv"]').click()`);
    await new Promise(r => setTimeout(r, 800));
    await shot('analysis-tv');
    await js(`document.querySelector('#cmpCams [data-id="onboard"]').click()`);
    await new Promise(r => setTimeout(r, 800));
    await shot('analysis-onboard');
    await js(`document.getElementById('anaClose').click()`);
    await new Promise(r => setTimeout(r, 300));
    info.compare.after3d = await js(`({ pause: !document.getElementById('pauseOv').hidden, hud: !document.getElementById('hud').hidden, plain: !document.getElementById('anaOv').classList.contains('ana-3d') })`);
  }
  await win.webContents.executeJavaScript(`gridlineDebug.toMenu()`);
  // (GRIDLINE_SMOKE_LAP: from the start menu, your best ever replayed in 3D against the ALIEN, from your saved ghost lap)
  if (process.env.GRIDLINE_SMOKE_LAP) {
    const js = code => win.webContents.executeJavaScript(code);
    await new Promise(r => setTimeout(r, 500));
    await js(`document.getElementById('anaStartBtn').click(); document.getElementById('anaTabCmp').click(); document.querySelector('#anaView [data-v="3d"]').click();
      document.getElementById('cmpPos').value = 300; document.getElementById('cmpPos').dispatchEvent(new Event('input'))`);
    await new Promise(r => setTimeout(r, 1000));
    fs.writeFileSync(smokeOut.replace(/(\.png)?$/, '-analysis-menu3d.png'), (await capture(win)).toPNG());
    info.compareMenu = await js(`(() => { const on = document.getElementById('anaOv').classList.contains('ana-3d'), lap = document.getElementById('anaLap').selectedOptions[0]?.textContent ?? '';
      document.getElementById('anaClose').click(); return { on, lap, home: !document.getElementById('startOv').hidden }; })()`);
    await new Promise(r => setTimeout(r, 300));
    fs.writeFileSync(smokeOut.replace(/(\.png)?$/, '-analysis-menu-after.png'), (await capture(win)).toPNG());
  }
  // practice mode (practice.js, one practice screen since 2026-11-14): from the paddock (SECTION: the map, the corners to
  // tick), a run driven by the autopilot, pause = the same screen on RUNS (COMPARE / TELEMETRY / CORNER), another section
  // picked (START it / RESUME), EXIT PRACTICE, and back from the paddock: the last session kept
  {
    const js = code => win.webContents.executeJavaScript(code), wait = ms => new Promise(r => setTimeout(r, ms));
    const hub = () => js(`({ open: !document.getElementById('pracHubOv').hidden, tab: document.querySelector('#prHubTabs [aria-pressed=true]')?.dataset.t,
      paused: !document.getElementById('prPaused').hidden, go: document.getElementById('prActGo')?.textContent, strip: document.getElementById('prStrip').textContent })`);
    await js(`gridlineDebug.toMenu(); document.getElementById('practiceBtn').click()`);
    for (let i = 0; i < 40 && await js(`document.getElementById('prTiles').textContent.includes('…')`); i++) await wait(250);   // (the ALIEN's lap)
    await shot('practice-hub');
    info.practice = { menu: await hub(), ...await js(`({ name: document.getElementById('prName').textContent,
      car: document.querySelector('#prCar [aria-pressed=true]')?.textContent, race: gridlineDebug.raceClass(), tiles: document.querySelectorAll('#prTiles .pr-tile').length,
      corners: document.querySelectorAll('#prMap text.cn').length, quick: document.querySelectorAll('#prQuick button').length, rows: document.querySelectorAll('#prRows .pr-crow').length })`) };
    await js(`document.getElementById('prActGo').click(); gridlineDebug.autopilot(1)`);
    // the first run waits: READY WHEN YOU ARE, then Enter sets it off
    await wait(800);
    info.practice.ready = await js(`!document.getElementById('pracReady').hidden && gridlineDebug.playerState().kmh > 100`);
    await shot('practice-ready');
    await js(`dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter', key: 'Enter' }))`);
    info.practice.went = await js(`document.getElementById('pracReady').hidden`);
    await wait(4000);
    await shot('practice-run');
    info.practice.box = await js(`!document.getElementById('pracBox').hidden && document.getElementById('hud').classList.contains('practice')`);
    for (let i = 0; i < 160 && !(await js(`[...document.querySelectorAll('#prHRuns div')].some(d => !d.classList.contains('now'))`)); i++) await wait(500);
    info.practice.runs = await js(`[...document.querySelectorAll('#prHRuns div')].map(d => d.textContent)`);
    // every run waits at READY (with the last run's time on it): Enter again for run 2 (your first one as its ghost, the braking marks)
    for (let i = 0; i < 20 && (await js(`document.getElementById('pracReady').hidden`)); i++) await wait(250);
    info.practice.readyAgain = await js(`!document.getElementById('pracReady').hidden && document.getElementById('prReadyLast').textContent`);
    await shot('practice-ready2');
    await js(`dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter', key: 'Enter' }))`);
    await wait(6500);
    await shot('practice-run2');
    info.practice.ghost = await js(`!document.getElementById('prTagGhost').hidden && document.getElementById('prTagGhost').textContent`);
    for (let i = 0; i < 40 && !(await js(`!document.getElementById('prTagRef').hidden || !document.getElementById('prTagMine').hidden`)); i++) await wait(250);
    await shot('practice-brakes');
    info.practice.brakeTags = await js(`[document.getElementById('prTagMine'), document.getElementById('prTagRef')].filter(e => !e.hidden).map(e => e.textContent)`);
    // pause: the practice screen on RUNS
    await js(`gridlineDebug.autopilot(0); document.getElementById('pauseBtn').click()`); await wait(400);
    await shot('practice-paused');
    info.practice.paused = { ...await hub(), rows: await js(`document.querySelectorAll('#prSumRows .pr-rrow').length`), chips: await js(`document.querySelectorAll('#prSecChips button').length`),
      pauseMenu: await js(`!document.getElementById('pauseOv').hidden`) };
    // the analysis tabs: COMPARE (played a moment), TELEMETRY, CORNER
    const tab = t => js(`document.querySelector('#prHubTabs [data-t="${t}"]').click()`);
    await tab('compare'); await wait(400);
    await js(`document.getElementById('paPlay').click()`); await wait(1500); await js(`document.getElementById('paPlay').click()`); await wait(200);
    await shot('practice-compare');
    info.practice.ana = await js(`({ cmp: !document.getElementById('paCmp').hidden && document.getElementById('paMe').options.length, delta: document.getElementById('paDelta').textContent,
      parts: document.querySelectorAll('#paParts span').length, now: document.getElementById('paNow').textContent.includes('Downforce') })`);
    await tab('telemetry'); await wait(400);
    await shot('practice-telemetry');
    Object.assign(info.practice.ana, await js(`({ tel: !document.getElementById('paTel').hidden, runs: document.querySelectorAll('#paRuns input').length, chans: document.querySelectorAll('#paChans [aria-pressed="true"]').length })`));
    await tab('corner'); await wait(400);
    await shot('practice-corner');
    Object.assign(info.practice.ana, await js(`({ cor: !document.getElementById('paCor').hidden, corners: document.querySelectorAll('#paCorners button').length, rows: document.querySelectorAll('#paCorTable span.n').length - 1 })`));
    // another section picked while paused: START it / RESUME the old one
    await tab('section'); await wait(200);
    await js(`[...document.querySelectorAll('#prQuick button')].find(b => b.getAttribute('aria-pressed') !== 'true' && /^SECTOR/.test(b.textContent)).click()`); await wait(300);
    await shot('practice-newsection');
    info.practice.newSection = { ...await hub(), back: await js(`document.querySelector('#prAct .pr-back')?.textContent || ''`) };
    await js(`document.querySelector('#prAct .pr-back').click()`); await wait(300);
    info.practice.resumed = await js(`document.getElementById('pracHubOv').hidden && !document.getElementById('hud').hidden`);
    // EXIT PRACTICE, then the practice screen from the paddock again: the last session
    await js(`document.getElementById('pauseBtn').click()`); await wait(300);
    await js(`[...document.querySelectorAll('#prAct button')].find(b => b.textContent === 'EXIT PRACTICE').click()`); await wait(300);
    info.practice.home = await js(`!document.getElementById('startOv').hidden && !document.getElementById('mnHome').hidden && !document.getElementById('hud').classList.contains('practice')`);
    await js(`document.getElementById('practiceBtn').click()`); await wait(300);
    info.practice.again = await hub();
    await shot('practice-last');
    await js(`[...document.querySelectorAll('#prAct button')].find(b => b.textContent === '‹ PADDOCK').click()`); await wait(200);
  }

  // exercise the bridge the way a player would: Settings → Graphics → Display FULL SCREEN, then the paddock's quit
  // button (which must end the app)
  const displayBtn = text => `[...document.querySelectorAll('#setBody .seg button')].find(b => b.textContent === '${text}')`;
  await win.webContents.executeJavaScript(`document.getElementById('settingsBtn').click();
    [...document.querySelectorAll('#setTabs button')].find(b => b.textContent === 'Graphics').click(); ${displayBtn('FULL SCREEN')}.click()`);
  await new Promise(r => setTimeout(r, 1500));
  info.fullscreenAfterClick = win.isFullScreen();
  info.fullPressed = await win.webContents.executeJavaScript(`${displayBtn('FULL SCREEN')}.getAttribute('aria-pressed')`);
  // (CI's virtual display can't capture a full-screen window at all: noted, not a failure; back to a window after)
  try { await shot('graphics'); } catch (e) { info.graphicsShot = String(e); }
  win.setFullScreen(false); await new Promise(r => setTimeout(r, 800));
  await win.webContents.executeJavaScript(`document.getElementById('setClose').click()`);
  // quit asks first: "Keep playing" closes the question, "Quit" ends the app
  const q = id => win.webContents.executeJavaScript(`document.getElementById('${id}')${id === 'quitOv' ? '.hidden' : '.click()'}`);
  await win.webContents.executeJavaScript(`document.querySelector('#startOv [data-quit]').click()`);
  await new Promise(r => setTimeout(r, 300));
  fs.writeFileSync(smokeOut.replace(/(\.png)?$/, '-quit.png'), (await capture(win)).toPNG());
  info.quitAsks = (await q('quitOv')) === false;
  await q('quitStayBtn'); info.quitStay = (await q('quitOv')) === true && !win.isDestroyed();
  info.logFile = fs.existsSync(log.file) && fs.readFileSync(log.file, 'utf8').startsWith(new Date().getFullYear() + '');
  console.log(JSON.stringify({ ...info, gpu2d: app.getGPUFeatureStatus().gpu_compositing, webgl: app.getGPUFeatureStatus().webgl2, errors }));
  app.on('will-quit', () => console.log('quit via in-game button'));
  await win.webContents.executeJavaScript(`document.querySelector('#startOv [data-quit]').click()`);
  await new Promise(r => setTimeout(r, 200));
  await q('quitYesBtn');
  setTimeout(() => { console.log('quit button did NOT close the app'); app.exit(1); }, 4000);
}

// --track-shots=dir --race: on each circuit (GRIDLINE_SHOT_CIRCUITS or all) a solo race with the AI driving your car:
// screenshots every few seconds from the chase camera, then the cockpit (cars, cameras and the road on the hills)
async function raceShots(win, js, wait) {
  const ids = process.env.GRIDLINE_SHOT_CIRCUITS ? process.env.GRIDLINE_SHOT_CIRCUITS.split(',') : ['hautvale', 'saltcross', 'cantera'];
  for (const id of ids) {
    for (let k = 0; k < 20 && (await js(`gridlineDebug.circuit()`)) !== id; k++) { await js(`document.querySelector('#trackStep [data-d="1"]').click()`); await wait(300); }
    await js(`document.querySelector('#carsStep [data-d="-1"]')?.click()`);
    await js(`document.getElementById('startBtn').click()`); await wait(1000);
    await js(`gridlineDebug.autopilot(1)`);
    for (let k = 0; k < 100 && (await js(`document.getElementById('tCur').textContent`)) === '0:00.000'; k++) await wait(300);
    for (let k = 0; k < 8; k++) {
      if (k === 5) await js(`dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyC', key: 'c' })); dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyC', key: 'c' }))`);
      await wait(k ? 4500 : 2000);
      fs.writeFileSync(path.join(shotsDir, `${id}-race${k}.png`), (await capture(win)).toPNG());
    }
    await js(`gridlineDebug.autopilot(0); gridlineDebug.toMenu()`); await wait(800);
  }
  app.exit(0);
}

// --track-shots=dir --bench-city=glbdir: the city benchmark (tools/blender/city.py → glbdir, src/game/bench.js) on Cobalt
// Bay: every building set × GRIDLINE_BENCH_COUNTS buildings (default 260,1000): parse and upload times, triangles, texture
// memory, ms per frame in three views (GPU included), an aerial screenshot each; report.md + report.json in the shots dir
async function benchCityRun(win, js, wait) {
  const dir = path.resolve(arg('bench-city')), order = f => { const [, t, d] = f.match(/t(\d+)-(\w+)/); return ['low', 'mid', 'high'].indexOf(d) * 1e5 + +t; };
  const files = fs.readdirSync(dir).filter(f => /^city-t\d+-\w+\.glb$/.test(f)).sort((a, b) => order(a) - order(b));
  const counts = (process.env.GRIDLINE_BENCH_COUNTS || '260,1000').split(',').map(Number);
  await js(`for (const o of document.querySelectorAll('.overlay, #startOv')) o.hidden = true`);
  const views = [['street', `gridlineDebug.view('cobalt', 0.3, 0, 1.4, 40)`], ['side', `gridlineDebug.view('cobalt', 0.62, 6, 2, 8, 70)`],
    ['aerial', `gridlineDebug.view('cobalt', 0.45, -260, 160, 160)`]];
  const measure = async () => { const out = {}; for (const [n, code] of views) { await js(code); await wait(150); out[n] = +(await js(`gridlineDebug.renderMs(30)`)).toFixed(2); } return out; };
  await js(views[0][1]); await wait(1500);
  const rows = [{ set: 'none', count: 0, ...(await measure()), ...(await js('gridlineDebug.info()')) }];
  console.log(JSON.stringify(rows[0]));
  for (const f of files) {
    const b64 = fs.readFileSync(path.join(dir, f)).toString('base64'), fileMB = +(fs.statSync(path.join(dir, f)).size / 1048576).toFixed(1);
    for (const count of counts) {
      for (let i = 0; i < b64.length; i += 4e6) await js(`gridlineDebug.benchPart(${JSON.stringify(b64.slice(i, i + 4e6))})`);
      const r = await js(`gridlineDebug.benchCity(${count})`), ms = await measure();
      await js(views[2][1]); await wait(200);
      fs.writeFileSync(path.join(shotsDir, `${f.replace('.glb', '')}-${count}.png`), (await capture(win)).toPNG());
      rows.push({ set: f.replace(/^city-|\.glb$/g, ''), count, fileMB, ...r, ...ms }); console.log(JSON.stringify(rows.at(-1)));
    }
  }
  await js('gridlineDebug.clearCity()');
  fs.writeFileSync(path.join(shotsDir, 'report.json'), JSON.stringify(rows, null, 1));
  const head = '| set | buildings | triangles | texture MB | file MB | parse ms | upload ms | street ms | side ms | aerial ms | draw calls |\n|---|---|---|---|---|---|---|---|---|---|---|\n';
  fs.writeFileSync(path.join(shotsDir, 'report.md'), head + rows.map(r => `| ${r.set} | ${r.buildings ?? 0} | ${((r.triangles || 0) / 1e6).toFixed(2)} M | ${r.textureMB ?? 0} | ${r.fileMB ?? 0} | ${r.parseMs ?? '-'} | ${r.uploadMs ?? '-'} | ${r.street} | ${r.side} | ${r.aerial} | ${r.calls} |`).join('\n') + '\n');
  console.log('city benchmark in ' + shotsDir);
  app.exit(0);
}

// --track-shots=dir: every circuit from a few places (aerial, braking into the slowest corners, beside the barrier)
async function trackShots(win) {
  await new Promise(r => win.webContents.once('did-finish-load', r));
  await new Promise(r => setTimeout(r, 4000));
  const js = c => win.webContents.executeJavaScript(c), wait = ms => new Promise(r => setTimeout(r, ms));
  fs.mkdirSync(shotsDir, { recursive: true });
  if (process.argv.includes('--race')) return raceShots(win, js, wait);
  if (arg('bench-city')) return benchCityRun(win, js, wait);
  await js(`for (const o of document.querySelectorAll('.overlay, #startOv')) o.hidden = true`);
  // every circuit, or only those in GRIDLINE_SHOT_CIRCUITS (comma separated ids)
  const all = ['elkmoor', 'harrow', 'cobalt', 'marrow', 'northfold', 'hautvale', 'saltcross', 'cantera', 'ironpark'];
  for (const id of process.env.GRIDLINE_SHOT_CIRCUITS ? process.env.GRIDLINE_SHOT_CIRCUITS.split(',') : all) {
    await js(`gridlineDebug.view('${id}', 0, 0, 1, 1); gridlineDebug.showLine()`); await wait(800);
    const corners = (await js(`gridlineDebug.corners()`)).slice(0, 3);
    const views = [['aerial', `gridlineDebug.view('${id}', ${corners[0] ?? 0.3}, -60, 70, 40)`],
      ['pits', `gridlineDebug.view('${id}', 0.975, -3, 5, 40, 12)`]];
    const pit = await js(`gridlineDebug.pit()`);
    if (pit) views.push(['pitentry', `gridlineDebug.view('${id}', ${pit[0]} - 0.012, 1, 2.2, 45, 6)`],
      ['pitlane', `gridlineDebug.view('${id}', ${pit[1]} + 0.004, 13.4, 1.6, 40, 13.4)`],
      ['pitaerial', `gridlineDebug.view('${id}', ${pit[0]}, -40, 45, 60, 10)`],
      // from above, where the pit wall starts and ends (the lane's walls)
      ['pitstart', `gridlineDebug.view('${id}', ${pit[1]} - 0.012, 30, 22, 24, 10)`],
      ['pitend', `gridlineDebug.view('${id}', ${pit[2]} + 0.012, 30, 22, -24, 10)`]);
    // a hilly circuit: up its steepest climb, down its steepest drop, and the climb from the side
    const hills = await js(`gridlineDebug.hills()`);
    if (hills) views.push(['uphill', `gridlineDebug.view('${id}', ${hills[0]} - 0.02, 0, 1.4, 60)`],
      ['downhill', `gridlineDebug.view('${id}', ${hills[1]} - 0.015, 0, 1.4, 60)`],
      ['hillside', `gridlineDebug.view('${id}', ${hills[0]}, -90, 8, 0, 0)`]);
    const banked = await js(`gridlineDebug.banked()`);
    if (banked) views.push(['banking', `gridlineDebug.view('${id}', ${banked[0]} - 0.02, 0, 1.4, 50)`],
      ['bankside', `gridlineDebug.view('${id}', ${banked[0]}, ${banked[1] > 0 ? -60 : 60}, 6, 0, 0)`]);
    const spots = await js(`gridlineDebug.spots()`);                    // the TV towers and the sponsor bridge (scenery.js)
    if (spots) { spots.tv.slice(0, 2).forEach(([f, lat], k) => views.push([`tv${k}`, `gridlineDebug.view('${id}', ${f} - 0.006, ${lat > 0 ? -2 : 2}, 4, 6, ${lat})`]));
      if (spots.bridge !== null) views.push(['sponsor', `gridlineDebug.view('${id}', ${spots.bridge} - 0.02, 0, 2, 50)`]); }
    const bridge = await js(`gridlineDebug.bridge()`);
    if (bridge) views.push(['underbridge', `gridlineDebug.view('${id}', ${bridge[1]} - 0.012, 0, 1.4, 60)`],
      ['bridge', `gridlineDebug.view('${id}', ${bridge[1]} - 0.006, 40, 18, 12, 0)`]);
    corners.forEach((f, k) => {
      views.push([`brake${k}`, `gridlineDebug.view('${id}', ${f} - 0.03, 0, 1.6, 60)`]);
      views.push([`corner${k}`, `gridlineDebug.view('${id}', ${f} + 0.004, 4, 3, 40, -8)`]);
    });
    // GRIDLINE_SHOT_VIEWS="name:metres,lat,height,ahead,side;..." = only these views (metres along the lap)
    // GRIDLINE_SHOT_TIMING=1 also prints each view's render time (gridlineDebug.renderMs)
    if (process.env.GRIDLINE_SHOT_VIEWS) views.splice(0, views.length, ...process.env.GRIDLINE_SHOT_VIEWS.split(';').map(v => {
      const [name, args] = v.split(':'), [m, ...rest] = args.split(',').map(Number);
      return [name, `gridlineDebug.view('${id}', ${m} / (gridlineDebug.length() || 1), ${rest.join(', ')})`];
    }));
    for (const [name, code] of views) {
      await js(code); await wait(400);
      if (process.env.GRIDLINE_SHOT_TIMING) console.log(`${id}-${name}: ${(await js(`gridlineDebug.renderMs(${+process.env.GRIDLINE_SHOT_TIMING > 1 ? +process.env.GRIDLINE_SHOT_TIMING : 40})`)).toFixed(2)} ms per frame`);
      fs.writeFileSync(path.join(shotsDir, `${id}-${name}.png`), (await capture(win)).toPNG());
    }
  }
  console.log('track shots in ' + shotsDir, JSON.stringify(await js(`gridlineDebug.shadows()`)));
  app.exit(0);
}

if (!app.requestSingleInstanceLock()) app.quit();         // a second launch focuses the running game
else {
  app.on('second-instance', () => { const w = BrowserWindow.getAllWindows()[0]; if (w) { if (w.isMinimized()) w.restore(); w.focus(); } });
  app.whenReady().then(() => { const win = createWindow(); if (smokeOut || shotsDir) win.webContents.setAudioMuted(!process.env.GRIDLINE_TEST_SOUND);   // (test runs are silent; GRIDLINE_TEST_SOUND=1 to hear them)
    if (smokeOut) smokeTest(win); else if (shotsDir) trackShots(win); });
  app.on('window-all-closed', () => app.quit());
}
