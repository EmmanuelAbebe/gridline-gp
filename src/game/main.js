// ============================================================================
// GAME: the race state machine and main loop, wiring the modules together.
// Modules talk through plain function calls downward and events upward (Input → game);
// game state never lives in the DOM.
// ============================================================================
import '../styles/fonts.css';
import '../styles/base.css';
import '../styles/hud.css';
import '../styles/menus.css';
import '../styles/tools.css';
import '../styles/practice.css';
import { SIM } from '../sim/index.js';
import { CONFIG, SFX, GFX_PROFILES, RACE_SETUP, PHASE } from './config.js';
import { $, fmtTime, fmtClock, createTimers } from './util.js';
import { OUTLINES } from './circuit-outlines.js';
import { Settings } from './settings.js';
import { Design } from './design.js';
import { Display, createFpsMonitor } from './display.js';
import { Input } from './input.js';
import { Sound } from './sound.js';
import { buildWorld } from './world.js';
import { CarModels } from './car-models.js';
import { CameraRig } from './camera-rig.js';
import { createMinimap } from './minimap.js';
import { Hud } from './hud.js';
import { Screens } from './screens.js';
import { WheelScreen } from './wheel-screen.js';
import { createMirrors } from './mirrors.js';
import { createRacingLine } from './racing-line.js';
import { createAway } from './away.js';
import { createHudMirror } from './hud-mirror.js';
import { loadGhosts } from './ghost.js';
import { createTimeTrial } from './time-trial.js';
import { createSectorTiming } from './sector-timing.js';
import { createAnalysis } from './analysis-screen.js';
import { HudStyle } from './hud-style.js';
import { LayoutEditor } from './layout-editor.js';
import { TweakPanel } from './tweak-panel.js';
import { AppShell } from './app-shell.js';
import { InputMonitor } from './input-monitor.js';
import { SettingsScreen } from './settings-screen.js';
import { SoundStudio } from './sound-studio.js';
import { createSlipstreamFx } from './slipstream-fx.js';
import { createRaceAudio } from './race-audio.js';
import { poseOf, savePoses, interpolatePoses, setPoseTrack } from './pose.js';
import { Debris } from './debris.js';
import { loadSetup, loadPrefs, steerRate, raceFormat, raceWear, raceAero, buildField, assistsOf, aiAssistsOf, setupSummary } from './setup-store.js';
import { messageFor, SAY, boxMessage, leaderboardMessage } from './race-messages.js';
import { loadButtonMaps } from './button-map.js';
import { loadAeroZones, zonesFor, withZones, zoneTag, lapClass } from './aero-zones.js';
import { createStartingGrid } from './starting-grid.js';
import { createOnline, loadAccount, boardOf, gzipBase64 } from './online.js';
import { loadRuns, runsJson, keepRun, sendable, settle } from './lap-runs.js';
import { createLeaderboardScreen } from './leaderboard-screen.js';
import { createStartMenu, moveFocus } from './start-menu.js';
import { createPractice } from './practice.js';
import { damageInfo, repairTimes, payback, DAMAGE_UI } from './damage-info.js';
import { createZoneEditor } from './zone-editor.js';
import { bindSettings } from './settings-binding.js';
import { installDebug } from './debug.js';
import { PhoneWheel } from './phone-wheel.js';
import { PhoneDesigner } from './phone-designer.js';
import { createHaptics } from './haptics.js';
import { createPitCrews } from './pit-crew.js';
import { createTyreMarks } from './tyre-marks.js';
import { Garage, compoundLabel } from './garage.js';
import { loadGarage, loadRecords, recordLap, playerSpec, playerDriver, pitPlanOf, garageClass, switchClass } from './garage-store.js';
import { playerClass, setPlayerClass, phoneCar } from './car-class.js';
import { offeredIds } from './circuit-rating.js';
import { loadModels } from './models.js';

const { EV } = SIM;
// circuits are built on first use (~40 ms) and kept
const tracks = new Map([[SIM.track.id, SIM.track]]);
// (with your own straight-mode zones there, if any: Aero zones, zone-editor.js)
const trackOf = id => { if (!tracks.has(id)) tracks.set(id, SIM.setAeroZones(SIM.buildTrack(SIM.CIRCUITS[id]), zonesFor(game.aeroZones, id))); return tracks.get(id); };
let track = null, world = null, minimap = null;
const carModels = SIM.DRIVERS.map(d => CarModels.create(Display.scene, d, Design.data.car));
const modelOf = new Map(SIM.DRIVERS.map((d, i) => [d.code, carModels[i]]));   // car model by driver code
const playerModel0 = carModels[SIM.DRIVERS.findIndex(d => d.player)];
playerModel0.mountScreen(WheelScreen.mesh);
// the car model changed (garage: classic / 2026): the mirrors are on the new one
CarModels.onKind(() => { mirrors.build(playerModel0.object, playerModel0.mirrorParts()); CameraRig.setEyeShift(CarModels.eyeShift); });
// working rear-view mirrors on the player's car (mirrors.js), rebuilt with the car design
const mirrors = createMirrors(Display.renderTo);
mirrors.build(playerModel0.object, playerModel0.mirrorParts());
if (import.meta.env.DEV || window.gridlineApp?.debug) window.__mirrors = mirrors;   // (debug: mirrors.info())
const wakes = createSlipstreamFx(Display.scene, SIM.DRIVERS);
const raceAudio = createRaceAudio();
const timers = createTimers();
const fpsMonitor = createFpsMonitor(CONFIG.fps.window);

const game = {
  phase: PHASE.MENU, paused: false, frozen: false, race: null, player: null, gfx: null,
  setup: loadSetup(Settings.get(CONFIG.storageKeys.race)),   // start-screen choices: cars, race type, laps / minutes (+ gearbox, assists from Settings)
  prefs: loadPrefs(Settings.get(CONFIG.storageKeys.prefs)),  // Settings screen: controller, sound, FPS counter
  garage: loadGarage(Settings.get(CONFIG.storageKeys.garage)),    // your car: its class, livery, setup, open mods (garage.js)
  buttonMaps: loadButtonMaps(Settings.get(CONFIG.storageKeys.buttons)),
  aeroZones: loadAeroZones(Settings.get(CONFIG.storageKeys.aeroZones), SIM.CIRCUITS),   // your straight-mode zones per circuit   // what each controller button does (Settings → Buttons)
  records: loadRecords(Settings.get(CONFIG.storageKeys.records)), // best valid lap per circuit, stock and modified apart
  // ghost laps (ghost.js): your best per circuit and class, and ones loaded from a file; game.ghost = the one shown
  ghosts: loadGhosts(Settings.get(CONFIG.storageKeys.ghosts), SIM.CIRCUITS, { own: true }), loadedGhosts: loadGhosts(Settings.get(CONFIG.storageKeys.ghostsLoaded), SIM.CIRCUITS),
  ghost: null, ghostStart: null, trial: false, rival: null,   // rival: a live AI ghost (ai-ghosts.js createRival)
  lights: { t: 0, lit: 0, hold: 0 }, resultsAt: -1, resultsShown: false, ended: false, finalLapShown: false, timeUpShown: false,
  towerT: 0, mapT: 0, slowWindows: 0, acc: 0, carsDirty: false,
  pendingShift: 0, pendingAero: false, pendingLimiter: false, pendingMap: 0, pendingBias: 0, autoShiftHinted: false, queueHinted: false, steerRate: Infinity,   // paddle press waiting for the next sim step
};
setPlayerClass(garageClass(game.garage));             // the car class you race (car-class.js): the garage's
CarModels.classChanged();                              // (its 3D model: fe.glb for the electric car)
Input.setButtonMaps(game.buttonMaps);
const isRunning = () => !!game.race && game.phase !== PHASE.MENU && !game.paused && !game.frozen;

const haptics = createHaptics();       // force feedback for the phone wheel
const crews = createPitCrews(Display.scene);   // the people in the pit lane (built per race)
const marks = createTyreMarks(Display.scene);  // rubber laid by sliding / locking / spinning tyres (cleared per race)
const racingLine = createRacingLine(Display.scene);   // the ALIEN's line, colour by its pedals (pref racingLine)
const hudMirror = createHudMirror(Display);        // the rear-view strip on the HUD (pref hudMirror)
// ---- time trial and ghosts (time-trial.js) ----
let menu = null;                         // the start menu (start-menu.js), made further down
// ---- the online leaderboard (online.js; server: leaderboard/) ----
const online = createOnline({ account: loadAccount(Settings.get(CONFIG.storageKeys.online)), save: a => Settings.set(CONFIG.storageKeys.online, JSON.stringify(a)) });
const trial = createTimeTrial({ game, track: () => track, saveSetup: () => saveSetup(), online,
  switchTrack: id => { game.setup.track = id; setTrack(id); renderSetup(); saveSetup(); } });
// Your best leaderboard lap per board, kept with its run's replay (lap-runs.js, localStorage gridline.runs) so it can be
// sent now or later: automatically once you have joined (Settings → Tools), from the pause menu / results (SUBMIT, shown
// when it beats the board's 100th place), or from the start menu's Leaderboard screen.
game.runs = loadRuns(Settings.get(CONFIG.storageKeys.runs));
const saveRuns = () => Settings.set(CONFIG.storageKeys.runs, runsJson(game.runs));
// a clean flying lap in a time trial on the stock car and the automatic zones: kept when it is your best on that board
async function keepLap(race, c, e) {
  if (!game.trial || e.invalid || c.lap - 1 < 2 || c.spec.modified || zoneTag(race.track, race.activeAero) || !game.replayRec) return;
  const board = boardOf(race.track.id, race.activeAero, race.carClass.id);
  if (game.runs[board] && game.runs[board].time <= e.time) return;
  const replay = game.replayRec.finish();                // (from lights out to the end of this lap)
  if (replay.tainted) return;
  const dev = Input.device, controller = !Input.drive.analog ? 'keyboard' : dev?.kind === 'phone' ? 'phone' : dev?.kind === 'wheel' ? 'wheel' : 'pad';
  const run = { board, circuit: race.track.id, aero: !!race.activeAero, time: e.time, lap: c.lap - 1, date: Date.now(), controller,
    steps: replay.steps, packed: await gzipBase64(JSON.stringify(replay)) };
  if (!keepRun(game.runs, run)) return;
  saveRuns();
  if (online.signedIn && online.account.auto && online.worthSending(board, e.time)) sendRun(game.runs[board]);
}
// send a kept run → its status (lap-runs.js settle) and a toast with the server's answer
async function sendRun(run) {
  const name = SIM.CIRCUITS[run.circuit].name;
  try { const r = await online.submit(run, { time: run.time, lap: run.lap, controller: run.controller }, run.board); settle(run, r); showMessage(leaderboardMessage(r, name)); }
  catch (err) { if (err.refused) settle(run, null, err.message); showMessage(leaderboardMessage(null, name, err.message)); }
  saveRuns(); drawSubmit(); leaderboardScreen.redraw();
  return run;
}
// the pause menu's / results' SUBMIT: your kept lap on this race's board, not sent yet, faster than the board's 100th
// (asks the board only once you have joined: the game doesn't go online by itself)
async function drawSubmit() {
  const btns = [$('lbPauseBtn'), $('lbResBtn')], race = game.race;
  const run = race && game.trial ? game.runs[boardOf(race.track.id, race.activeAero, race.carClass.id)] : null;
  let show = !!run && sendable(run) && online.signedIn;
  if (show) { const cut = await online.cutoff(run.circuit, run.aero); show = cut !== undefined && run.time < cut; }
  for (const b of btns) { b.hidden = !show; if (show) { b.textContent = `Submit ${fmtTime(run.time)}`; b.title = 'Send this lap to the online leaderboard'; } }
}
// ---- sectors (sector-timing.js) and the lap analysis screen (analysis-screen.js) ----
const sectors = createSectorTiming({ game, aiLapOf: (id, aero) => trial.aiLapOf(id, aero) });
const analysis = createAnalysis({ game, sectors, aiLapOf: (id, aero) => trial.aiLapOf(id, aero), track: () => track, models: () => [...carModels, trial.model] });

// ---- the starting grid by lap time and qualifying (starting-grid.js, grid.js) ----
const grid = createStartingGrid({ game, track: () => track, onReady: () => describeEvent() });
// practice mode (practice.js): one stretch of the circuit again and again, timed, against your best or the AI
const practice = createPractice({ game, track: () => track, sectors, aiLapOf: (id, aero) => trial.aiLapOf(id, aero),
  start: () => { Sound.init(); game.session = 'practice'; newRace(); }, toMenu: () => toMenu(),
  startTrial: () => { toMenu(); game.setup.type = 'trial'; renderSetup(); saveSetup(); startFromMenu(); },
  // the practice screen as the pause screen: RESUME, leaving the pause for something else, Settings over it; the circuit
  resume: () => { if (game.paused) togglePause(); }, unpause: () => { game.paused = false; Screens.show(null); },
  openSettings: () => openSettings(), circuit: d => menu.circuit(d),
  setMinimapSection: sec => { minimap = createMinimap($('map'), track, sec); }, snap: c => { interpolatePoses([c], 1); CameraRig.snap(c); },
  showMessage: m => showMessage(m), pickClass: id => pickClass(id),
  // the racing line: a line given (practice: the car you chase), null = none, undefined = the race's own (the ALIEN's)
  setRacingLine: line => racingLine.set(track, line !== undefined ? line : game.race ? trial.aiLapOf('alien', game.race.activeAero)?.line : null) });
const practicing = () => game.session === 'practice' && practice.on;
const qualifying = () => game.session === 'quali';

// ---- race setup and prefs (setup-store.js: loading, validation, what they mean for a race) ----
const savePrefs = () => Settings.set(CONFIG.storageKeys.prefs, JSON.stringify(game.prefs));
// Push the prefs into the modules that use them.
function applyPrefs() {
  const p = game.prefs;
  Input.setConfig(p); Sound.setMuted(p.muted); racingLine.setMode(p.racingLine); hudMirror.setOn(p.hudMirror);
  CarModels.setRearLights(p.rearLights, p.lightLook);
  trial.applyPrefs();
  Sound.setVolumes({ master: p.volume / 100, engine: p.engineVol / 100, fx: p.fxVol / 100, ambience: p.ambVol / 100 }); Hud.showFps(p.showFps);
}

// ---- graphics mode ----
function setGfx(id, announce) {
  const p = GFX_PROFILES[id], gpu = Display.gpu;
  game.gfx = id;
  Display.applyProfile(p); world?.applyProfile(p); CarModels.applyProfile(carModels, p); hudMirror.setPerformance(id === 'perf');
  CarModels.setRearLights(game.prefs.rearLights, game.prefs.lightLook, !p.lambertCars);
  mirrors.setQuality(!p.lambertCars); mirrors.build(playerModel0.object, playerModel0.mirrorParts());   // resolution follows the mode
  game.gfxNote = (gpu.short ? 'Graphics: ' + gpu.short + '. ' : '') + p.note(gpu.weak);
  if (announce) { Settings.set(CONFIG.storageKeys.gfx, id); Hud.toast(p.label); }
  describeSetup(); SettingsScreen.redraw();
}
const toggleGfx = () => setGfx(game.gfx === 'perf' ? 'quality' : 'perf', true);

// ---- render interpolation: sim state (x, z, h) → the pose drawn (pose.js) ----
function snapCamera() { interpolatePoses(game.race.cars, 1); CameraRig.snap(game.player); }

// ---- race flow: menu → lights → race → done (results) ----
function setStartLights(n) { Hud.setStartLamps(n); world.setStartLights(n); }

// The field in grid order: a time trial or qualifying is you alone; a race with rivals = qualifying's grid, else your best
// lap here against the rivals' times (starting-grid.js)
function fieldOf(s) {
  if (s.type === 'trial' || s.cars === 1 || qualifying() || game.session === 'practice') return buildField(1, true);
  const q = game.qualiGrid;
  return q && q.circuit === track.id && q.order.length === s.cars ? q.order : grid.forRace({ sync: true }).order;
}
function newRace() {
  timers.clear(); Hud.damageClear();
  const s = game.setup, quali = qualifying(), field = fieldOf(s).map(d => d.player ? playerDriver(game.garage) : d);   // your livery in the tower, map, results
  const practiceRun = game.session === 'practice';              // (practice mode: you alone, no limit, nothing wears)
  const format = quali ? { type: 'timed', minutes: +s.quali } : practiceRun ? { type: 'unlimited' } : raceFormat(s);
  // (raceOpts: what the replay keeps of them, SIM replay.js: the same options + seed + your inputs = the same race)
  // (limits: qualifying and practice only delete laps, as a time trial; races count strikes: SIM limits.js)
  const raceOpts = { wear: quali || practiceRun ? {} : raceWear(s), aiAssists: aiAssistsOf(s), limits: quali || practiceRun ? 'laps' : null,
    compound: s.type === 'trial' || quali || practiceRun ? game.garage.tyres.start : 'auto',      // (the rivals' teams pick their tyres: SIM bestCompound)
    hitbox: CarModels.hitbox(Design.data.car) };                         // (the shape of the cars in the race: 2026 or classic)
  const cls = garageClass(game.garage), race = SIM.createRace(format, { carClass: cls, track, drivers: field, aiPace: RACE_SETUP.aiLevels[s.ai].pace, aiFollow: RACE_SETUP.aiLevels[s.ai].follow || 1, aiAlien: !!RACE_SETUP.aiLevels[s.ai].alien, ...raceAero(s, cls), tyreTemp: s.tyreTemp === 'on', ...raceOpts });
  game.raceOpts = { format, ...raceOpts, finishedAiSkill: CONFIG.finishedAiSkill }; game.replayRec = null;
  for (const [code, m] of modelOf) m.setVisible(field.some(d => d.code === code));
  const L = CONFIG.lights;
  const player = race.cars.find(c => c.player);
  setGearbox(player, game.setup.gearbox);
  player.assists = assistsOf(game.setup);
  player.spec = playerSpec(game.garage);             // the garage's setup + open mods (the rivals race their class's stock car)
  SIM.fitTyres(race, player, game.garage.tyres.start); player.pitPlan = pitPlanOf(game.garage.tyres);   // garage: tyres + pit box
  player.boostAuto = s.overtake === 'auto';
  setDriverButtons(player, s);
  trial.start(race, player);
  sectors.start(race, player);
  racingLine.set(track, trial.aiLapOf('alien', race.activeAero)?.line);
  crews.build(race, Design.data.car); marks.clear(); Debris.clear();
  Object.assign(game, { race, player, phase: PHASE.LIGHTS, paused: false, pendingShift: 0, pendingBoost: false, pendingAero: false, pendingLimiter: false, pendingMap: 0, pendingBias: 0, autoShiftHinted: false, queueHinted: false,
    resultsAt: -1, resultsShown: false, ended: false, finalLapShown: false, timeUpShown: false,
    lights: { t: 0, lit: 0, hold: L.holdMin + Math.random() * L.holdRand } });
  setStartLights(0); Hud.showLights(true); Hud.setLapTimes(0, 0); raceAudio.reset();
  Screens.show(null); Screens.hud(true);
  snapCamera();
  if (quali) grid.startQuali(race);
  if (practiceRun) practice.begin(race, player); else practice.stop();   // (practice: no lights, the car at the section's start)
  // every start goes through the five lights, qualifying too (newRace is the only way into a race: lights → lightsOut)
}

function stepStartLights(dt) {
  const L = CONFIG.lights, s = game.lights;
  s.t += dt;
  const n = Math.min(L.count, Math.floor(s.t / L.interval));
  if (n > s.lit) { s.lit = n; setStartLights(n); Sound.beep(...SFX.light); }
  if (s.t >= L.interval * L.count + s.hold) lightsOut();
}

function lightsOut() {
  game.phase = PHASE.RACE; game.race.t = 0;
  // your inputs from here on (SIM replay.js): a lap can be driven again, step for step (the online leaderboard checks laps so)
  const G = game.garage;
  game.replayRec = SIM.createReplayRecorder(game.race, game.raceOpts, { setup: G.setup, mods: G.mods, compound: G.tyres.start });
  trial.lightsOut();
  sectors.lightsOut(game.player);
  if (qualifying()) showMessage(SAY.qualiStart);
  else if (game.race.tyreTemp) showMessage(game.race.carClass.tyreTemp.blanket <= game.race.carClass.tyreTemp.air ? SAY.coldTyresAir : SAY.coldTyres);
  setStartLights(0); Hud.flash('GO', 0.8); Sound.beep(...SFX.go);
  timers.after(CONFIG.lights.hideAfterGo, () => Hud.showLights(false));
}

const showMessage = m => { if (!m) return; if (m.radio) Hud.radio(m.radio, m.secs); else Hud.toast(m.toast, m.kind, m.secs); };
// A player car's SIM event: its message (race-messages.js), plus what it does to the race flow, sound and camera.
function onPlayerEvent(c, e) {
  const race = game.race;
  haptics.event(e);
  if (e.type === EV.DAMAGE) Hud.damageHit(e.part); else if (e.type === EV.WING_OFF) Hud.damageHit('wing');   // (the damage card, E1)
  if (practicing()) practice.onEvent(e);            // (practice: going off ends the run; laps, limits and records don't count)
  else showMessage(messageFor(e, c, race));
  switch (e.type) {
    case EV.LAP: {
      if (practicing()) break;
      Hud.setLapTimes(e.time, c.bestLap, e.invalid);
      trial.onLap(race, c, e);                // the ghost: a new best lap becomes yours
      keepLap(race, c, e);                    // the online leaderboard: your best lap there kept (and sent, if joined)
      sectors.onLap(race, c, e);              // sector times, bests, the session's laps
      if (qualifying()) grid.qualiLap(e);     // your best in qualifying sets your grid slot
      const zones = zoneTag(race.track, race.activeAero);   // (laps on your own straight-mode zones are kept apart)
      if (!e.invalid && recordLap(game.records, race.track.id, c.spec.modified, e.time, zones, race.carClass.id)) {
        Settings.set(CONFIG.storageKeys.records, JSON.stringify(game.records)); describeRecord();
        const of = [c.spec.modified && 'modified car', zones && 'your zones'].filter(Boolean).join(', ');
        showMessage({ toast: `New lap record${of ? ` (${of})` : ''}  ${fmtTime(e.time)}`, kind: 'purple' });
      }
      if (c.lap === race.laps && !c.finished) announceFinalLap();
      break;
    }
    case EV.CUT: Sound.beep(...SFX.cut); break;
    case EV.SHIFT_DENIED:     // manual: a downshift waiting for the revs to drop (shown in the gear label)
      if (!game.queueHinted) { game.queueHinted = true; showMessage(SAY.downQueued); }
      break;
    case EV.FINISH:
      Hud.flash('CHEQUERED FLAG', 2); game.phase = PHASE.DONE; game.resultsAt = race.t + CONFIG.resultsDelay;
      break;
    case EV.WALL:
    case EV.CONTACT: {
      // a tyre wall or TecPro soaks a hit up (softer sound, less shake) than Armco or concrete (SIM BARRIERS)
      const wall = e.type === EV.WALL, sfx = wall ? SFX.wall : SFX.contact, hard = wall ? e.hard : 1;
      if (e.impact >= sfx.min) { const k = Math.min(1, e.impact / sfx.fullAt) * hard; Sound.impact(k, sfx); CameraRig.shake(k * (wall ? 0.6 : 0.35)); }
      break;
    }
    case EV.LAUNCHED:         // over another car's wheel
      Sound.impact(Math.min(1, e.up / 4), SFX.contact); CameraRig.shake(Math.min(0.8, e.up / 5));
      break;
    case EV.LANDED:           // back down: a thump by the landing speed
      Sound.impact(Math.min(1, e.impact / 6), SFX.wall); CameraRig.shake(Math.min(1, e.impact / 5));
      break;
    case EV.SAUSAGE:          // a raised kerb: a bang and a jolt
      Sound.impact(Math.min(0.5, e.impact / 20), SFX.kerbStrike); CameraRig.shake(Math.min(0.5, e.impact / 15));
      break;
  }
}
function drainEvents(c) {
  if (!c.events.length) return;
  if (c.player) for (const e of c.events) onPlayerEvent(c, e);
  c.events.length = 0;
}

function announceFinalLap() {
  if (game.finalLapShown) return;
  game.finalLapShown = true;
  timers.after(CONFIG.finalLapFlashDelay, () => Hud.flash('FINAL LAP', 1.4));
}
// Race-wide moments the player should hear about: time running out, and the flag ahead of them.
function watchRace(race) {
  if (race.t >= race.duration && !game.timeUpShown) { game.timeUpShown = true; showMessage(qualifying() ? SAY.qualiTimeUp : SAY.timeUp); }
  if (race.chequered && !game.player.finished) announceFinalLap();
}
// Pause menu "End race": classify everyone where they are now.
function endRace() {
  if (!game.race || game.resultsShown) return;
  game.paused = false; game.ended = true; game.phase = PHASE.DONE;
  showResults();
}

function showResults() {
  game.resultsShown = true;
  const quali = qualifying();
  const race = game.race, p = game.player;
  if (quali) { grid.finishQuali(); Hud.renderQualiResults(grid.standings(race, true), Math.max(0, p.lap - 1)); }
  else Hud.renderResults(race, p);
  const name = SIM.CIRCUITS[race.track.id].name, level = RACE_SETUP.choices.ai.find(c => c[0] === game.setup.ai)?.[1];
  $('resCtx').textContent = [name, game.trial ? 'Time trial' : quali ? 'Qualifying' : distanceOf(race), race.cars.length > 1 ? `${level} rivals` : ''].filter(Boolean).join(' · ');
  $('resTag').textContent = game.ended ? 'ENDED EARLY' : quali ? 'SESSION OVER' : 'CHEQUERED FLAG';
  $('againTitle').textContent = quali ? 'Start the race' : 'Race again'; $('requaliBtn').hidden = !quali;
  $('againSub').textContent = quali ? `From P${grid.standings(race, true).findIndex(r => r.driver.player) + 1} on the grid` : `${name} · ${race.cars.length === 1 ? 'solo' : race.cars.length + ' cars'} · ${distanceOf(race)}`;
  Screens.show('results', 'againBtn');
}
// the race's length in words: "3 laps", "10 min", "no limit"
const distanceOf = race => race.format.type === 'laps' ? `${race.laps} lap${race.laps === 1 ? '' : 's'}` : race.format.type === 'timed' ? `${Math.round(race.duration / 60)} min` : 'no limit';
// results: on to the race after qualifying (from that grid), else the same race again (the same grid)
function again() { if (qualifying()) game.session = 'race'; newRace(); }

// the steering assist's preset for the controller in use (a steering wheel steers the rack directly: it has its own feel)
const padAssistNow = () => game.prefs.padAssist !== 'off' && Input.pad.kind !== 'wheel' ? game.prefs.padAssist : '';
function simStep(dt) {
  const race = game.race;
  if (game.ended) return;                     // ended from the pause menu: the field stays where it stopped
  savePoses(race.cars); trial.savePoses();
  timers.tick(dt);
  if (game.phase === PHASE.LIGHTS) { stepStartLights(dt); return; }
  race.t += dt;
  trial.stepRival(dt);                       // the AI ghost's own race, in step with yours from lights out
  const held = practicing() && practice.holding();     // (practice: the car held at the start of a run, READY)
  for (const c of race.cars) {
    if (c.player && held) continue;
    if (c.player && !c.finished && game.autopilot) { SIM.driveAI(race, c, dt, game.autopilot); game.replayRec?.taint('autopilot'); }   // (gridlineDebug.autopilot: screenshots)
    else if (c.player && !c.finished) {
      // (quantised before the car gets them, and recorded: the replay feeds the car the very same numbers)
      const drive = game.botInput ? game.botInput(c) : Input.drive;          // (gridlineDebug.botDrive: a test driver on your controls)
      const inp = SIM.quantizeInput({ ...drive, brk: drive.brk * game.prefs.brakeForce / 100, steerRate: game.steerRate, calm: game.prefs.calm / 100, speedSteer: game.prefs.speedSteer === 'on' ? SIM.ASSISTS.medium.steer : 0, padAssist: padAssistNow(), shift: game.pendingShift, boost: game.pendingBoost, aero: game.pendingAero, limiter: game.pendingLimiter, map: Math.sign(game.pendingMap), bias: Math.sign(game.pendingBias) });
      game.replayRec?.step(c, inp);
      SIM.drivePlayer(race, c, inp, dt);
      game.pendingShift = 0; game.pendingMap -= Math.sign(game.pendingMap); game.pendingBias -= Math.sign(game.pendingBias); game.pendingBoost = game.pendingAero = game.pendingLimiter = false; }
    else SIM.driveAI(race, c, dt, c.finished ? CONFIG.finishedAiSkill : 0);
  }
  SIM.collide(race);
  if (practicing()) practice.step(dt);
  else { trial.step(dt, game.player, race.t); sectors.step(game.player, race); }
  for (const c of race.cars) drainEvents(c);
  watchRace(race);
  if (game.resultsAt > 0 && race.t >= game.resultsAt && !game.resultsShown) showResults();
}

// ---- player commands (keyboard, pad, buttons) ----
function togglePause() {
  if (game.phase === PHASE.MENU || !game.race || game.resultsShown) return;
  game.paused = !game.paused;
  // (practising: the practice screen is the pause screen, on your runs)
  if (practicing()) { if (game.paused) practice.openHub('paused'); Screens.show(game.paused ? 'pracHub' : null, game.paused ? 'prActGo' : null); return; }
  Screens.show(game.paused ? 'pause' : null, game.paused ? 'resumeBtn' : null);
}
// the pause menu (2026-11-01, the user's edit of the mock-up): where you are, RESUME with the circuit and your place,
// the pit box, the tiles, the setup line
function drawPause() {
  const race = game.race, p = game.player;
  if (!race || !p) return;
  const quali = qualifying(), O = OUTLINES[race.track.id], lap = Math.max(1, p.lap);
  $('pauseCtx').textContent = [SIM.CIRCUITS[race.track.id].name, game.trial ? 'Time trial' : quali ? 'Qualifying' : 'Race',
    race.format.type === 'laps' ? `Lap ${Math.min(lap, race.laps)} / ${race.laps}` : `Lap ${lap}`].join(' · ');
  const left = race.duration - race.t;
  $('pauseClock').innerHTML = Number.isFinite(left) ? `TIME LEFT <b>${fmtClock(left)}</b>` : `${game.trial ? 'SESSION' : 'RACE TIME'} <b>${fmtTime(race.t)}</b>`;
  $('pauseMap').setAttribute('d', O?.d ?? ''); $('pauseMapU').setAttribute('d', O?.d ?? '');
  const short = c => c.name.split(' ').pop();
  if (race.cars.length > 1 && !quali) {
    const ord = SIM.order(race), i = ord.indexOf(p), ahead = ord[i - 1], behind = ord[i + 1];
    const gap = g => !g ? '' : g.laps ? `${g.laps} lap${g.laps > 1 ? 's' : ''}` : `${g.t.toFixed(1)} s`;
    $('pauseKick').textContent = 'YOU ARE';
    $('pausePos').innerHTML = `P${i + 1} <small>/ ${ord.length}</small>`;
    $('pauseGaps').textContent = [ahead && `${gap(SIM.gapTo(race, ahead, p))} to ${short(ahead)} ahead`, behind && `${short(behind)} ${gap(SIM.gapTo(race, p, behind))} behind`].filter(Boolean).join(' · ');
  } else {
    const rows = quali ? grid.standings(race) : null, at = rows ? rows.findIndex(r => r.driver.player) + 1 : 0;
    $('pauseKick').textContent = 'YOUR BEST';
    $('pausePos').textContent = p.bestLap ? fmtTime(p.bestLap) : 'No lap yet';
    $('pauseGaps').textContent = rows ? `P${at} of ${rows.length} on the grid so far` : game.trial ? 'Valid laps count for your ghost and records' : '';
  }
  $('pauseSetup').textContent = $('setupSummary').textContent;
  drawPitBox();
}
// the pause menu's pit box (a race, not a time trial): your next stop's tyres, front wing and repairs (SIM pitPlan), for
// this race only (the garage's Tyres & pit tab sets what every race starts with)
function drawPitBox() {
  const box = $('pitBox'), c = game.player, on = !!(c && game.race && !game.trial && !practicing() && c.pitPlan);
  box.hidden = !on; if (!on) return;
  const P = c.pitPlan, seg = (label, list, value, set) => {
    const row = document.createElement('div'), s = document.createElement('div'), l = document.createElement('span');
    row.className = 'row'; s.className = 'seg'; l.className = 'lbl'; l.textContent = label;
    for (const [v, text] of list) {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = text; b.setAttribute('aria-pressed', String(v === value));
      b.onclick = () => { set(v); drawPitBox(); }; s.append(b);
    }
    row.append(l, s); return row;
  };
  const kick = document.createElement('span'), head = document.createElement('p'), badge = document.createElement('b'), call = document.createElement('button');
  kick.className = 'pit-kick'; kick.textContent = 'PIT BOX';
  const name = compoundLabel(c.spec.cls, c.compound);
  head.className = 'pit-head'; badge.className = 'cmp ' + c.compound; badge.textContent = name[0];
  head.append(badge, ` ${name.toLowerCase()}${game.race.wear?.tyreLaps ? ` · ${Math.round((1 - c.tyreWear) * 100)} % left` : ''}`);
  // BOX THIS LAP (B, or a controller button, while driving): the call for the end of this lap, again = stay out
  call.type = 'button'; call.className = 'pit-call' + (c.pitRequest ? ' on' : '');
  call.textContent = c.pit ? 'IN THE PIT LANE' : c.pitRequest ? 'BOXING THIS LAP · STAY OUT' : 'BOX THIS LAP';
  call.disabled = !!c.pit || c.finished || !game.race.track.pit;
  call.onclick = () => { requestBox(true); drawPitBox(); };
  // the damage (canvas D, 2026-11-14): each part, what it costs a lap, the repair at the stop and its time; whether a stop
  // pays back before the flag. Undamaged: the plan for if it happens.
  const I = damageInfo(game.race, c), el = (t, cls, text) => { const e = document.createElement(t); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const parts = [];
  if (I.any) {
    const r = repairTimes(c), tbl = el('div', 'pit-dmg');
    tbl.append(el('span', 'lbl', 'PART'), el('span', 'lbl r', 'NOW'), el('span', 'lbl r', 'COSTS'), el('span', 'lbl r', 'AT THE STOP'));
    const two = (a, b, on, set) => { const s2 = el('div', 'seg'); for (const [v, t] of [[true, a], [false, b]]) { const x = el('button', '', t); x.type = 'button'; x.setAttribute('aria-pressed', String(on === v)); x.onclick = () => { set(v); drawPitBox(); }; s2.append(x); } return s2; };
    for (const k of ['wing', 'floor', 'susp']) {
      const p = I.parts.find(q => q.key === k), name = { wing: 'Front wing', floor: 'Floor', susp: 'Suspension' }[k];
      if (!p) { tbl.append(el('span', 'ok', name), el('span', 'r ok', 'OK'), el('span'), el('span')); continue; }
      tbl.append(el('span', '', name), el('span', 'r ' + p.level, `${p.pct} %`), el('span', 'r', `~${p.cost.toFixed(1)} s/lap`),
        k === 'wing' ? two(`NEW NOSE +${r.wing.toFixed(1)} S`, 'KEEP', P.wing, v => { P.wing = v; }) : two(`FIX +${r.repair.toFixed(1)} S`, 'SKIP', P.repair, v => { P.repair = v; }));
    }
    const pb = payback(game.race, c, I), work = SIM.PIT.base + (P.wing ? r.wing : 0) + (P.repair ? r.repair : 0), stop = DAMAGE_UI.laneLoss + work;
    const laps = I.total > 0.05 ? stop / I.total : null;
    const line = el('p', 'pit-pay', `A stop: tyres ${SIM.PIT.base.toFixed(1)} s${P.wing && r.wing ? ` + new nose ${r.wing.toFixed(1)} s` : ''}${P.repair && r.repair ? ` + repairs ${r.repair.toFixed(1)} s` : ''}, about ${Math.round(stop)} s with the pit lane. `
      + (laps === null ? '' : laps < pb.togo ? `The damage costs ~${I.total.toFixed(1)} s a lap: fixing it pays back after ~${Math.ceil(laps)} laps (${Math.ceil(pb.togo)} to go).` : `It doesn't pay back before the flag (${Math.ceil(pb.togo)} laps to go): only with a tyre stop.`));
    parts.push(el('span', 'lbl pit-dlbl', 'DAMAGE · WHAT A REPAIR TAKES'), tbl, line);
  } else parts.push(seg('Front wing', [[true, 'CHANGE IF DAMAGED'], [false, 'KEEP']], P.wing, v => { P.wing = v; }), seg('Repairs', [[true, 'FIX'], [false, 'SKIP']], P.repair, v => { P.repair = v; }));
  box.replaceChildren(kick, head,
    seg('Next tyres', [['auto', 'AUTO'], ...Object.keys(c.spec.cls.compounds).map(k => [k, compoundLabel(c.spec.cls, k)])], P.tyres, v => { P.tyres = v; }),
    ...(game.race.wear?.damage ? parts : []), call);
}
Screens.onShow(name => { if (name === 'pause') drawPause(); if (name === 'pause' || name === 'results') drawSubmit(); });
function startFromMenu() {
  Sound.init();
  const s = game.setup;
  game.session = s.quali !== 'off' && s.cars > 1 && s.type !== 'trial' ? 'quali' : 'race'; game.qualiGrid = null;
  newRace();
}
function toMenu() { practice.stop(); game.phase = PHASE.MENU; game.resultsShown = false; Screens.hud(false); Screens.show('start'); menu.home(); }
// auto: the car shifts; semi: you shift up, the car shifts down (you may click down too); manual: you shift.
function setGearbox(car, mode) { car.autoShift = mode === 'auto'; car.autoDown = mode === 'semi'; car.downQueue = 0; }
// Paddles (Q/E, phone buttons 1/2, LB/RB). With the automatic gearbox they do nothing; say so once per race.
const racing = () => isRunning() && game.phase === PHASE.RACE && !game.player.finished;
function shift(dir) {
  if (!racing()) return;
  if (!game.player.autoShift) { game.pendingShift = dir; return; }
  if (!game.autoShiftHinted) { game.autoShiftHinted = true; showMessage(SAY.autoShift); }
}
// the pause menu or the results on screen, nothing over them
const overlayOf = name => $(name === 'pause' ? 'pauseOv' : name === 'pracHub' ? 'pracHubOv' : 'resOv');
const subOpen = () => { const s = Screens.current(); return (s === 'pause' || s === 'results' || s === 'pracHub') && !SettingsScreen.open && !InputMonitor.open && !analysis.open && !AppShell.quitOpen ? s : null; };
// pad A there: the button in focus (nothing focused: RESUME / RACE AGAIN)
function pressFocused(name) {
  const f = document.activeElement;
  if (overlayOf(name).contains(f) && f.tagName === 'BUTTON') f.click(); else $(name === 'pause' ? 'resumeBtn' : name === 'pracHub' ? 'prActGo' : 'againBtn').click();
}
function confirm() {                                   // pad A
  if (AppShell.quitOpen) { AppShell.cancelQuit(); return; }   // (A never quits: the safe answer)
  if (SettingsScreen.open || InputMonitor.open || analysis.open || zoneEditor.open || Garage.open) return;
  if (away.open) { away.confirm(); return; }
  if (game.phase === PHASE.MENU) menu.confirm();     // (the start menu: press the button in focus)
  else if (subOpen() === 'pracHub') pressFocused('pracHub');
  else if (game.resultsShown || game.paused) pressFocused(game.resultsShown ? 'results' : 'pause');
}
function onCameraChanged() {
  const cam = CameraRig.mode;
  if (game.player) snapCamera();
  HudStyle.apply(cam.id); TweakPanel.setCamera(cam.id); LayoutEditor.setCamera(cam);
}
function cycleCamera() { CameraRig.cycle(); onCameraChanged(); }
function toggleLayout() {
  if (LayoutEditor.active) LayoutEditor.exit();
  else if ($('hud').hidden) showMessage(SAY.noHud);
  else LayoutEditor.enter(CameraRig.mode);
}
// ---- "are you there?" (away.js) ----
const away = createAway({ game, racing: () => racing(), togglePause: () => togglePause() });

const escape = () => away.open ? away.toPauseMenu() : AppShell.quitOpen ? AppShell.cancelQuit() : PhoneDesigner.isOpen ? PhoneDesigner.close() : analysis.open ? analysis.close() : zoneEditor.open ? zoneEditor.close() : Garage.open ? Garage.close() : InputMonitor.open ? InputMonitor.toggle(false) : SoundStudio.open ? SoundStudio.toggle(false) : SettingsScreen.open ? SettingsScreen.close()
  : LayoutEditor.active ? LayoutEditor.exit() : menuOpen() && menu.back() ? null : Screens.current() === 'pracHub' && !game.paused ? toMenu() : togglePause();
// "Quit the game?" (Alt+F4 mid-race too): the race pauses behind it
AppShell.onAskQuit(() => { if (isRunning() && !game.paused) togglePause(); });
function setPref(key, value) {
  game.prefs[key] = value; savePrefs(); applyPrefs();
  if (key === 'smoothing') game.steerRate = steerRate(game.prefs);
  describeSetup();
}
function toggleMute() { setPref('muted', !game.prefs.muted); }

// ---- settings screen (settings-binding.js) ----
function setDriving(key, value) {
  if (key.startsWith('a.')) game.setup.custom[key.slice(2)] = value; else game.setup[key] = value;
  renderSetup(); saveSetup();
  if (game.player) {                         // takes effect at once, also mid-race
    if (key === 'gearbox') setGearbox(game.player, value);
    if (key === 'assists' || key.startsWith('a.')) { game.player.assists = assistsOf(game.setup); const ai = aiAssistsOf(game.setup); for (const c of game.race.cars) if (!c.player) c.assists = ai; }
    if (key === 'overtake') game.player.boostAuto = value === 'auto';
    if (key === 'limiter' || key === 'straight' || key === 'ecu') setDriverButtons(game.player, game.setup);
  }
}
// Pit limiter / straight mode: automatic (as the AI) or the driver's own buttons (Settings → Driving). Switching back to
// automatic mid-race lets go of whatever the button had on. The ECU maps: AUTO or MANUAL (SIM ecu.js; MANUAL keeps the
// map AUTO was on).
function setDriverButtons(p, s) {
  const limiterAuto = s.limiter !== 'button', aeroAuto = s.straight !== 'button';
  if (limiterAuto && !p.limiterAuto) { p.limiterOn = false; p.pitLimiter = false; }
  if (aeroAuto !== p.aeroAuto) p.aeroWant = false;
  Object.assign(p, { limiterAuto, aeroAuto, ecuMode: s.ecu === 'manual' ? 'manual' : 'auto' });
}
function setButtonMaps(store) {
  game.buttonMaps = store; Input.setButtonMaps(store);
  Settings.set(CONFIG.storageKeys.buttons, JSON.stringify(store));
}
const settings = bindSettings(game, { setGfx, setPref, setDriving, togglePause, toggleLayout, setButtonMaps, openZones, online });
const openSettings = tab => settings.open(tab);
// The start menu's line about the Settings-screen choices.
const describeSetup = () => {
  const g = game.garage, cls = garageClass(g), custom = Object.entries(g.setup).some(([k, v]) => v !== cls.setup[k].def);
  Screens.summary(setupSummary(game.setup, game.prefs, game.gfx) + (g.mods && SIM.isModified(g.mods, cls) ? ' · car MODIFIED' : custom ? ' · custom car setup' : ''));
};
// the start menu's circuit line: your records here
// the start menu's intro line (a time trial is you alone)
const describeEvent = () => {
  const s = game.setup, cars = s.type === 'trial' ? 1 : s.cars, quali = s.quali !== 'off' ? +s.quali : 0;
  Screens.describeEvent(track, cars, cars > 1 ? grid.forRace() : null, quali);   // (the rivals' times are made in the background)
  menu?.refresh();                  // (the grid on Race weekend's last step, once the rivals are timed)
};
function describeRecord() {
  // (on the zones the next race would use: yours there, else the automatic ones)
  const r = game.records[track.id] || {}, parts = [], zones = zoneTag(track, raceAero(game.setup).activeAero), mine = zones ? ' on your zones' : '';
  const car = playerClass().id;
  if (r[lapClass(false, zones, car)]) parts.push('record' + mine + ' ' + fmtTime(r[lapClass(false, zones, car)]));
  if (r[lapClass(true, zones, car)]) parts.push('modified' + mine + ' ' + fmtTime(r[lapClass(true, zones, car)]));
  Screens.trackInfo(track, SIM.CIRCUITS[track.id].blurb, parts.join(' · '));
  trial.renderRow();
}

// ---- garage (garage.js): looks go on your race car at once, setup and mods from the next race ----
const playerModel = () => modelOf.get(SIM.DRIVERS.find(d => d.player).code);
let garageSave = 0;
Garage.on('change', (g, what) => {
  clearTimeout(garageSave); garageSave = setTimeout(() => Settings.set(CONFIG.storageKeys.garage, JSON.stringify(g)), 300);
  if (what === 'look') playerModel().setLivery(g.livery);
  describeSetup();
});
Garage.on('close', () => { Settings.set(CONFIG.storageKeys.garage, JSON.stringify(game.garage)); Screens.show('start', 'startBtn'); });
Garage.on('designTools', () => TweakPanel.toggle());
Garage.on('class', id => pickClass(id));
Garage.on('pref', (k, v) => setPref(k, v));        // (the Look tab's rear lights)
// the car you race (race weekend's CAR step, the time trial page, the garage's Car tab): the garage keeps each car's own
// setup, mods and tyres (garage-store.js switchClass); records, ghosts, the rivals' times and the menus follow it
function pickClass(id) {
  const cls = SIM.classOf(id);
  if (!cls || game.phase !== PHASE.MENU) return null;
  if (cls !== garageClass(game.garage)) {
    setPlayerClass(switchClass(game.garage, cls)); CarModels.classChanged();
    game.qualiGrid = null;                                   // (a grid qualified in the other car)
    Settings.set(CONFIG.storageKeys.garage, JSON.stringify(game.garage));
    describeSetup(); describeRecord(); describeEvent();
  }
  return cls.id;
}
function openGarage() { if (game.phase !== PHASE.MENU || Garage.open) return; Screens.show(null); Garage.show(game.garage, GFX_PROFILES[game.gfx], game.prefs); }

const ACTIONS = { camera: cycleCamera, mute: toggleMute, pause: escape, fps: () => setPref('showFps', !game.prefs.showFps), graphics: toggleGfx, confirm,
  settings: () => settings.toggle(),
  tweak: () => TweakPanel.toggle(), layout: toggleLayout, fullscreen: () => AppShell.toggleFullscreen(),
  inputs: () => InputMonitor.toggle(),
  // (LB / RB in the start menu: the circuit)
  shiftUp: () => menuOpen() ? menu.circuit(1) : subOpen() === 'pracHub' ? practice.tab(1) : shift(+1), shiftDown: () => menuOpen() ? menu.circuit(-1) : subOpen() === 'pracHub' ? practice.tab(-1) : shift(-1),
  box: requestBox, boost: requestBoost, aero: requestAero, limiter: requestLimiter, mapUp: () => requestMap(+1), mapDown: () => requestMap(-1), biasFwd: () => requestBias(+1), biasBack: () => requestBias(-1) };
Input.on('action', (name, src) => { if (practicing() && practice.action(name, src)) return; ACTIONS[name]?.(); });
// pad A / B (phone buttons 1 / 2) in menus: confirm / back, whatever they do while racing (button-map.js)
Input.on('menu', what => {
  if (what === 'confirm' && practicing() && practice.ready()) return;   // (practice: A = ready, off you go)
  if (racing()) return;
  if (what === 'confirm') confirm();
  else if (SettingsScreen.open) SettingsScreen.close(); else if (game.paused) togglePause(); else if (subOpen() === 'results') toMenu(); else if (subOpen() === 'pracHub') toMenu(); else if (menuOpen()) menu.back();
});
// the D-pad (arrow keys too) in the start menu, the pause menu and the results: move the focus
Input.on('nav', dir => { if (menuOpen()) menu.nav(dir); else if (subOpen()) moveFocus(overlayOf(subOpen()), dir); });
addEventListener('keydown', e => {
  const dir = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' }[e.key];
  if (dir && subOpen() && !e.target.closest?.('input, textarea, select')) { e.preventDefault(); moveFocus(overlayOf(subOpen()), dir); }
});
// BOX (B, a controller button, the pause menu's pit box): pit at the end of this lap, press again to stay out
function requestBox(paused = false) {
  const p = game.player;
  if (!(paused ? game.race && game.phase === PHASE.RACE : racing()) || !p || p.pit || p.finished || !game.race.track.pit) return;
  p.pitRequest = !p.pitRequest;
  showMessage(p.pitRequest ? boxMessage(p.pitPlan) : SAY.boxOff);
}
// overtake mode (X, or a controller button) when set to BUTTON: on / off while it is available this lap
function requestBoost() {
  const p = game.player;
  if (!racing() || !p || p.finished || !game.race.overtake) return;
  if (p.boostAuto) { showMessage(SAY.boostAuto); return; }
  // (attack mode, Formula E: arms / disarms it while activations are left)
  if (game.race.attack) { if (p.attackUses > 0 && !p.attackOn) game.pendingBoost = true; else showMessage(p.attackOn ? SAY.attackOn : SAY.attackNone); return; }
  if (p.boostLeft > 0) game.pendingBoost = true; else showMessage(SAY.boostNone);
}
// straight mode (Z, or a controller button: Settings → Buttons) when set to BUTTON: open in a zone / close
function requestAero() {
  const p = game.player;
  if (!racing() || !p || p.finished) return;
  if (!game.race.activeAero) showMessage(SAY.aeroOff);
  else if (p.aeroAuto) showMessage(SAY.aeroAuto);
  else game.pendingAero = true;
}
// your pit limiter (N, or a controller button) when set to BUTTON: on / off
function requestLimiter() {
  const p = game.player;
  if (!racing() || !p || p.finished) return;
  if (p.limiterAuto) showMessage(SAY.limiterAuto); else game.pendingLimiter = true;
}
// the ECU map (, / . or a controller button) with ECU maps on MANUAL: one map up / down
function requestMap(d) {
  const p = game.player;
  if (!racing() || !p || p.finished) return;
  if (p.ecuMode !== 'manual') showMessage(SAY.ecuAuto); else game.pendingMap = d;
}
// the brake bias ([ / ] or a controller button, D-pad ← / → on a pad or wheel by default): one step back / forward, next sim step
function requestBias(d) {
  const p = game.player;
  if (!racing() || !p || p.finished || game.paused) return;
  game.pendingBias += d;
}
// the phone wheel's map row (PhoneWheel 'ecu'): 0..3 = that map (a tap while on AUTO switches to MANUAL), 'auto' / 'manual'
PhoneWheel.on('ecu', cmd => {
  const p = game.player;
  if (cmd === 'auto' || cmd === 'manual') { setDriving('ecu', cmd); showMessage({ toast: `ECU maps ${cmd.toUpperCase()}`, secs: 1.5 }); return; }
  if (!racing() || !p || p.finished) return;
  if (p.ecuMode !== 'manual') setDriving('ecu', 'manual');
  const n = p.spec.cls.ecu.maps.length, up = ((cmd - p.ecuMap) % n + n) % n;
  game.pendingMap = up <= n / 2 ? up : up - n;            // the shorter way round, one map per sim step
});
Input.on('gesture', Sound.init);
Input.on('padchange', (on, label) => { Hud.setPad(on, Input.gamepadAllowed); if (on && game.phase !== PHASE.MENU) showMessage({ toast: `${label} connected` }); });

$('settingsBtn').onclick = $('pauseSettingsBtn').onclick = () => openSettings();
$('pauseBtn').onclick = togglePause;
$('resumeBtn').onclick = togglePause;
$('restartBtn').onclick = () => newRace();
$('againBtn').onclick = again;
$('requaliBtn').onclick = () => { game.session = 'quali'; newRace(); };
$('endBtn').onclick = () => endRace();
$('pauseAnaBtn').onclick = () => analysis.show('pause');
$('resAnaBtn').onclick = () => analysis.show('results');
$('anaStartBtn').onclick = () => { if (game.phase === PHASE.MENU) analysis.show('start'); };
// ---- straight-mode zones (zone-editor.js): your own per circuit, for every car from the next race ----
const zoneEditor = createZoneEditor({ track: () => track, zones: () => zonesFor(game.aeroZones, track.id),
  change(list) {
    game.aeroZones = withZones(game.aeroZones, track.id, list);
    Settings.set(CONFIG.storageKeys.aeroZones, JSON.stringify(game.aeroZones));
    SIM.setAeroZones(track, list);
    minimap = createMinimap($('map'), track);
    describeRecord();                  // (your record on these zones; the AI ghosts' times: trial.renderRow)
  } });
function openZones() {
  if (game.phase !== PHASE.MENU || zoneEditor.open) return;
  if (SettingsScreen.open) SettingsScreen.close();
  Screens.show(null); zoneEditor.show(() => Screens.show('start', 'zonesBtn'));
}
$('zonesBtn').onclick = openZones;
// ---- the online leaderboard: the start menu's screen (your kept laps, SUBMIT) and the pause / results SUBMIT ----
const leaderboardScreen = createLeaderboardScreen({ online, runs: () => game.runs, send: sendRun });
// ---- the start menu (start-menu.js): home tiles, a rail in the sections, Race weekend in steps ----
menu = createStartMenu({ game, online, leaderboard: leaderboardScreen, track: () => track, practice: () => practice,
  openPractice: () => { practice.openHub('menu'); Screens.show('pracHub', 'prActGo'); },
  setType: t => { game.setup.type = t; renderSetup(); saveSetup(); },
  switchTrack: id => { game.setup.track = id; setTrack(id); renderSetup(); saveSetup(); }, pickClass,
  setDriving, setPref, start: startFromMenu, openGarage, openSettings, gridNow: () => grid.forRace(),
  ghostName: () => ({ mine: 'your best', loaded: 'the loaded lap', online: 'the online #1' })[game.setup.ghost] ?? `the ${RACE_SETUP.choices.ghost.find(c => c[0] === game.setup.ghost)?.[1] ?? 'AI'} ghost`, playerColour: () => '#' + game.garage.livery.color.toString(16).padStart(6, '0') });
// the start menu is what's on screen (no other screen over it): the pad's D-pad, B and LB / RB work it
const menuOpen = () => game.phase === PHASE.MENU && Screens.current() === 'start' && !SettingsScreen.open && !InputMonitor.open && !analysis.open && !zoneEditor.open && !Garage.open && !AppShell.quitOpen;
$('lbBtn').onclick = () => { if (game.phase === PHASE.MENU) menu.show('board'); };
for (const id of ['lbPauseBtn', 'lbResBtn']) $(id).onclick = () => {
  const run = game.race && game.runs[boardOf(game.race.track.id, game.race.activeAero, game.race.carClass.id)];
  if (run && sendable(run)) { $('lbPauseBtn').hidden = $('lbResBtn').hidden = true; sendRun(run); }
};
if (import.meta.env.DEV || window.gridlineApp?.debug) { window.__zoneEditor = zoneEditor; window.__garage = Garage; }   // (the smoke test drags a zone, paints the car)
// results: CHANGE RACE = the race weekend's steps (a time trial: its own page); PADDOCK = the start menu's home
$('menuBtn').onclick = () => { toMenu(); menu.show(game.setup.type === 'trial' ? 'trial' : 'race'); };
$('paddockBtn').onclick = toMenu;
$('testCtlBtn').onclick = $('pauseInputsBtn').onclick = () => InputMonitor.toggle(true);

// ---- design tools ----
TweakPanel.on('camera', id => { CameraRig.select(id); onCameraChanged(); });
TweakPanel.on('freeze', on => { game.frozen = on; });
TweakPanel.on('layout', toggleLayout);
Design.on('change', section => {
  if (section === 'car' || section === 'all') game.carsDirty = true;      // rebuilt once per frame, however many edits
  if (section === 'hud' || section === 'all') HudStyle.apply(CameraRig.mode.id);
});
$('startBtn').onclick = startFromMenu;
$('garageBtn').onclick = openGarage;
function saveSetup() {
  setTrack(game.setup.track);
  Settings.set(CONFIG.storageKeys.race, JSON.stringify(game.setup));
  describeEvent();
  describeSetup();
  describeRecord();                 // (your record and the time trial's ghost list: the type, circuit or active aero changed)
  menu?.refresh();
}
const renderSetup = Screens.bindSetup(game.setup, SIM.DRIVERS.length, () => offeredIds(SIM.CIRCUITS, playerClass().id, game.prefs).map(id => SIM.CIRCUITS[id]), saveSetup);

// ---- per-frame ----
// Gear and rev lights (0..1, all lit at the shift point) from the car's drivetrain.
// On the grid the gearbox is in neutral and the revs follow the throttle.
const REV_FROM = CONFIG.revLights.from;
function dashGear(p, onLights, thr) {
  const V = SIM.vehicleInfo(p.spec.cls);                 // (the car's engine and gearbox)
  const rpm = onLights ? V.idle + thr * (V.redline - V.idle) * (0.9 + Math.random() * 0.06) : p.rpm;
  return { gear: onLights ? 'N' : p.gear === -1 ? 'R' : String(p.gear), next: !onLights && p.downQueue > 0 ? p.gear - p.downQueue : null,
    revs: SIM.clamp((rpm - REV_FROM) / (V.autoUp - REV_FROM), 0, 1), rpm };
}
// the phone wheel's rev strip, gear and ECU display (phone-wheel/web: Dash): 20 a second while it changes, once a second
// otherwise (a phone that connects later gets it too), {} = not driving
const phoneDash = { next: null, sent: '', wait: 0, since: 0 };
function phoneElectric(race, c) {
  const car = phoneCar(c.spec.cls);
  if (car !== 'electric') return { c: car };
  const E = race.energy?.total ? race.energy : null, A = race.attack, lift = !!E && SIM.liftNow(race, c);
  return { c: car, w: lift ? 0 : E && c.ecuMode === 'auto' ? Math.round(c.powerK * 100) : 100,
    ...(E ? { j: Math.round(c.soc / 3.6e5), x: Math.round(c.soc / Math.max(1, c.energyLast) * 10) } : {}),
    a: !A ? 0 : c.attackOn ? 3 : c.attackArmed ? 2 : c.attackUses > 0 ? 1 : 0, u: c.attackUses, o: Math.ceil(c.attackLeft) };
}
function sendPhoneDash(dt, driving) {
  const d = driving && phoneDash.next ? phoneDash.next : {}, text = JSON.stringify(d);
  phoneDash.since += dt;
  if ((phoneDash.wait -= dt) > 0 || (text === phoneDash.sent && phoneDash.since < 1)) return;
  phoneDash.sent = text; phoneDash.wait = 0.05; phoneDash.since = 0; PhoneWheel.dash(d);
}
function renderFrame(dt) {
  const { race, player } = game, cam = CameraRig.mode;
  crews.update(race, dt, Display.camera.position);
  if (isRunning()) marks.update(race, Design.data.car);
  for (const c of race.cars) modelOf.get(c.code).setService(crews.serviceOf(c));
  CameraRig.setLook(isRunning() ? Input.look : { back: false, side: 0 });
  const cockpit = !!cam.cockpitBody && !CameraRig.lookingBack;   // the rear view shows the car from outside
  modelOf.get(player.code).useCockpitView(cockpit);
  modelOf.get(player.code).setPedals(player.finished ? 0 : Input.drive.thr, player.finished ? 0 : Input.drive.brk);
  for (const c of race.cars) modelOf.get(c.code).sync(c, poseOf(c), dt);
  CameraRig.update(dt, player, !isRunning());
  trial.frame(race, player, dt);
  if (practicing()) practice.frame(dt, isRunning() ? game.acc : 0);   // (+ the part of a sim step since the last one: the ghost drawn smoothly)
  const eye = Design.data.cameras.find(c => c.id === 'cockpit') || cam;
  const es = CarModels.eyeShift;
  mirrors.update([-eye.back + es[0], eye.height + es[1], eye.side || 0], cockpit ? 'cockpit' : 'outside', Display.camera.position);
  CarModels.rearLightsFrame(Display.camera);
  Display.render();
  hudMirror.render(player.finished ? null : player);

  const drive = Input.drive, onLights = game.phase === PHASE.LIGHTS;
  const gi = dashGear(player, onLights, drive.thr);
  // (+ the ECU: n rpm, e map index (−1 none), m 'A' / 'M', b battery %, k −1 harvesting / 0 / 1 deploying; the screen:
  // p position, l lap, t laps (0 = no lap count), d delta s (time trial; absent = none); c the phone's layout for the car
  // (car-class.js phoneCar), and an electric car's w power % (0 = lifting), j kWh × 10, x laps it lasts × 10, a attack mode
  // (0 none left / 1 ready / 2 armed / 3 on), u activations left, o its seconds left)
  phoneDash.next = { g: gi.gear, q: gi.next ?? 0, r: Math.round(gi.revs * 50) / 50, v: Math.round(SIM.speedOf(player) * 3.6),
    n: Math.round(gi.rpm / 50) * 50, e: player.ecuMode ? player.ecuMap : -1, m: player.ecuMode === 'manual' ? 'M' : 'A',
    b: Math.round(player.soc / SIM.batteryFull(race, player) * 100), k: player.ersKw > 5 ? 1 : player.ersKw < -5 ? -1 : 0,
    p: SIM.order(race).indexOf(player) + 1, l: Math.max(1, Math.min(player.lap, race.laps)), t: race.laps < Infinity ? race.laps : 0,
    ...(Hud.delta !== null ? { d: Math.round(Hud.delta * 1000) / 1000 } : {}), ...phoneElectric(race, player) };
  Hud.updateDash({
    kmh: Math.round(SIM.speedOf(player) * 3.6), rpm: Math.round(gi.rpm / 50) * 50, gear: gi.gear, gearNext: gi.next, revs: gi.revs, slip: onLights ? 0 : player.slip,
    steer: player.finished ? 0 : player.steer, steerIn: player.finished ? 0 : player.steerIn, thr: drive.thr, brk: drive.brk,
    lapTime: onLights ? '0:00.000' : fmtTime(player.finished ? player.finishTime : race.t - player.lapStart),
    lapInvalid: !onLights && !player.finished && player.lapInvalid, dirt: onLights ? 0 : player.dirt,
  });
  Hud.updateCar(race, player);
  WheelScreen.update(dt, { gear: gi.gear, kmh: Math.round(SIM.speedOf(player) * 3.6), revs: gi.revs,
    bb: Math.round((player.spec.brakeBias + (player.biasAdj || 0)) * 1000) / 10, bbMoved: !!player.biasAdj });
  raceAudio.frame(dt, { race, player, cam, running: isRunning(), onLights, thr: player.finished ? 0 : player.pit ? player.thr : drive.thr, brk: player.finished ? 0 : drive.brk, prefs: game.prefs });
  if (onLights) wakes.hideAll(); else wakes.update(race, player, dt);
  if ((game.towerT -= dt) <= 0) {
    game.towerT = CONFIG.towerInterval;
    if (qualifying() && game.quali) Hud.updateQualiTower(race, grid.standings(race));   // (the timing screen)
    else { Hud.updateTower(race, player, !onLights); if (game.resultsShown) Hud.renderResults(race, player); }
  }
  if ((game.mapT -= dt) <= 0) { game.mapT = CONFIG.mapInterval; minimap.draw(race.cars); }
  Hud.tick(dt);
}

function monitorFps(dt) {
  const fps = fpsMonitor.sample(dt);
  if (fps === null) return;
  Hud.setFps(fps, 'Render scale ' + Math.round(Display.scale * 100) + '%' + (Display.gpu.short ? ' · ' + Display.gpu.short : ''));
  // adaptive resolution: drop a step after consecutive slow windows, only while actually racing
  if (isRunning() && fps < CONFIG.fps.adaptBelow) {
    if (++game.slowWindows >= CONFIG.fps.slowWindowsToAdapt && Display.stepDown()) game.slowWindows = 0;
  } else game.slowWindows = 0;
}

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(CONFIG.maxFrameDt, (now - last) / 1000), STEP = CONFIG.physicsStep;
  last = now;
  Input.poll();
  away.watch(dt);
  InputMonitor.sample(dt, Input.drive, Input.pad);
  SettingsScreen.tick(Input.pad, Input.shapeSteer(Input.pad.steerRaw));
  if (game.carsDirty) { game.carsDirty = false; for (const m of carModels) m.rebuild(Design.data.car); trial.model.rebuild(Design.data.car); analysis.rebuild(Design.data.car); mirrors.build(playerModel0.object, playerModel0.mirrorParts()); }
  const running = isRunning();
  if (running) { game.acc += dt; while (game.acc >= STEP) { simStep(STEP); game.acc -= STEP; } }
  if (running) Debris.step(dt);
  else game.acc = 0;
  if (Garage.open) Garage.frame(dt);
  else if (analysis.frame(dt)) { /* (the lap comparison in 3D: it drew the circuit with its own cars and camera) */ }
  else if (game.race) {
    interpolatePoses(game.race.cars, running ? game.acc / STEP : 1);
    trial.interpolate(running ? game.acc / STEP : 1);
    renderFrame(dt);
  }
  else Display.render();
  sendPhoneDash(dt, game.race && game.player && !game.player.finished && (game.phase === PHASE.RACE || game.phase === PHASE.LIGHTS));
  { const p = game.player, m = haptics.frame(running && game.phase === PHASE.RACE && p && !p.finished ? p : null, dt); if (m) PhoneWheel.feedback(m.fx); }
  keepAwake(now, running);
  monitorFps(dt);
}

// no screensaver while you drive (2026-11-18, user: with the phone wheel the monitor went to its screensaver mid-session:
// the phone's input never reaches the system as activity): awake while a race runs and for CONFIG.keepAwake s after the
// last controller input (steering, pedals), so the screen still sleeps once you have really left
let lastDrive = '', lastActive = -Infinity;
function keepAwake(now, running) {
  const d = Input.drive, k = `${d.steer.toFixed(2)},${d.thr.toFixed(2)},${d.brk.toFixed(2)}`;
  if (k !== lastDrive) { lastDrive = k; lastActive = now; }
  AppShell.keepAwake(running || now - lastActive < CONFIG.keepAwake * 1000);
}

// ---- circuit: world, minimap and the idle scene behind the menu (cars parked on the grid) ----
function setTrack(id) {
  if (track && track.id === id) return track;
  track = trackOf(id); setPoseTrack(track);
  if (game.race) { game.race = null; game.player = null; trial.reset(); sectors.reset(); wakes.hideAll(); crews.dispose(); marks.clear(); Debris.clear(); racingLine.set(track, null); }    // the last race was on the old circuit
  describeRecord();
  world?.dispose();
  world = buildWorld(Display.scene, track, SIM.DRIVERS);
  if (game.gfx) world.applyProfile(GFX_PROFILES[game.gfx]);
  minimap = createMinimap($('map'), track);
  { const g = track.landmarks.grandstand ?? 0, lat = -(track.runoff[0].wall[g] + 10); Sound.setCrowd(track.PX[g] + track.NX[g] * lat, 6 + SIM.surfaceY(track, g, lat), track.PZ[g] + track.NZ[g] * lat); }
  const { PX, PZ, NX, NZ, TX, TZ, N } = track, y0 = SIM.surfaceY(track, 0, 0);
  Display.camera.position.set(PX[0] + NX[0]*30 - TX[0]*40, 14 + y0, PZ[0] + NZ[0]*30 - TZ[0]*40);
  Display.camera.lookAt(PX[N-40], SIM.surfaceY(track, N - 40, 0), PZ[N-40]);
  SIM.createRace(1, { track }).cars.forEach((c, i) => { carModels[i].setVisible(true); carModels[i].sync(c, poseOf(c)); });
  describeEvent();
  return track;
}

// ---- boot ----
// the test hooks: the dev server, or the desktop app's own test runs (smoke test, track shots: main.cjs DEBUG)
if (import.meta.env.DEV || window.gridlineApp?.debug) installDebug(setTrack, () => track, () => game.player, () => { game.paused = false; toMenu(); }, trial.loadText, skill => { game.autopilot = skill; },
  () => racingLine.set(track, trial.aiLapOf('alien', true)?.line), setPref, () => world?.spots, () => game.race);
if (window.gridlineDebug) {
  // (moving the car by hand can't be replayed: the replay says so)
  const D = window.gridlineDebug;
  // the car class you race, as the menus' pickers do (saved; from the next race): carClass('fe')
  D.carClass = id => pickClass(id);
  D.raceClass = () => game.race?.carClass.id ?? null;               // the class of the race in progress
  // where the race flow is (the smoke test's report when a step finds the race not running)
  D.flow = () => ({ phase: game.phase, paused: game.paused, racing: racing(), finished: !!game.player?.finished, lap: game.player?.lap, t: game.race ? +game.race.t.toFixed(1) : null });
  // attack mode on now for `s` seconds (Formula E; HUD screenshots)
  D.attack = (s = 60) => { const c = game.player; if (!c || !game.race?.attack) return null; Object.assign(c, { attackOn: true, attackArmed: false, attackLeft: s, awd: true }); return s; };
  for (const k of ['pitNow', 'crash', 'attack']) { const f = D[k]; D[k] = (...a) => { game.replayRec?.taint('debug ' + k); return f(...a); }; }
  // the race so far driven again from its replay, on a track of its own: does it end where yours is now?
  D.replayCheck = () => {
    const rp = JSON.parse(JSON.stringify(game.replayRec.finish())), c = game.player, t0 = performance.now();
    const T = SIM.buildTrack(SIM.CIRCUITS[rp.circuit]); SIM.setAeroZones(T, rp.zones);
    const r = SIM.replayRun(rp, { track: T }), same = ['x', 'z', 'h', 'v', 'lap', 'gear'].every(k => r.car[k] === c[k]);
    return { steps: rp.steps, same, ms: Math.round(performance.now() - t0), bytes: JSON.stringify(rp).length, changes: rp.changes.length,
      live: { x: c.x, v: c.v, lap: c.lap }, replay: { x: r.car.x, v: r.car.v, lap: r.car.lap } };
  };
  // the online leaderboard on another server (the smoke test: leaderboard/dev.mjs on this machine)
  D.onlineApi = url => online.useServer(url);
  D.onlineJoin = name => online.register(name).then(r => r.name, e => 'error: ' + e.message);
  D.onlineAuto = on => online.setAuto(on);
  // a test driver on your controls (centre line, braking to a 90 %-grip profile): its laps are replayable, unlike the autopilot's
  D.botDrive = (on = true) => {
    if (!on) { game.botInput = null; return; }
    const T = track, N = T.N, VP = new Float32Array(N);
    for (let i = 0; i < N; i++) VP[i] = SIM.cornerSpeed(Math.abs(T.K[i]), 0.9);
    for (let p = 0; p < 3; p++) for (let i = N - 1; i >= 0; i--) { const j = (i + 1) % N; VP[i] = Math.min(VP[i], Math.sqrt(VP[j] * VP[j] + 2 * SIM.brakeLimit(VP[j]) * 0.85 * T.ds)); }
    game.botInput = c => {
      const ti = (c.idx + 12) % N, d = SIM.wrapA(Math.atan2(T.PZ[ti] - c.z, T.PX[ti] - c.x) - c.h), slow = c.v > VP[(c.idx + 4) % N] * 0.97;
      return { steer: SIM.clamp(d * 3, -1, 1), thr: slow ? 0 : 1, brk: slow ? 1 : 0, analog: true, hb: 0 };
    };
  };
  // the replay so far + where your car is now (the smoke test replays it in Node too: the server's engine)
  D.replayData = () => ({ replay: game.replayRec.finish(), at: Object.fromEntries(['x', 'z', 'h', 'v', 'vy', 'yawRate', 'lap', 'gear', 'soc'].map(k => [k, game.player[k]])) });
}
await loadModels();                                                 // (the Blender models: trees)
setTrack(game.setup.track);
{ const saved = Settings.get(CONFIG.storageKeys.gfx);
  setGfx(Object.hasOwn(GFX_PROFILES, saved || '') ? saved : (Display.gpu.weak ? 'perf' : 'quality'), false); }
applyPrefs(); game.steerRate = steerRate(game.prefs);
playerModel().setLivery(game.garage.livery);
if (game.prefs.updateCheck) AppShell.checkUpdate();                                                 // Settings → Tools
if (PhoneWheel.available && game.prefs.phoneAuto) PhoneWheel.start({ link: game.prefs.phoneLink });   // Settings → Controller
Hud.setPad(false, Input.gamepadAllowed);
HudStyle.apply(CameraRig.mode.id);
describeEvent();
describeSetup();
$('loading').hidden = true;
Screens.show('start'); menu.home();
requestAnimationFrame(frame);

// offline cache for the installed app; only over http(s), and never fatal (e.g. inside a sandboxed frame)
try { if (/^https?:$/.test(location.protocol) && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {}); } catch (e) {}
