// What the player is told during a race: a HUD toast ({ toast, kind?, secs? }) or a team-radio line ({ radio, secs }).
// EVENT_MESSAGES turns a player car's SIM event into one (or null); SAY holds the other race messages. Pure data and
// functions (tests/setup-store.test.js covers them); main.js shows them with showMessage. The sounds and camera shake
// that go with some events stay in main.js.
import { SIM } from '../sim/index.js';
import { fmtTime } from './util.js';

const { EV, LIMITS } = SIM;
const PENALTY_WHY = { limits: 'track limits', gain: 'a big gain off the track', place: 'a place not given back', speeding: 'pit lane speeding' };
const DAMAGE = {
  wing: 'Front wing damage: you will have understeer. Box for a new nose.',
  floor: 'Floor damage, we are losing downforce. We can fix it in the pits.',
  susp: 'Suspension damage: the car will pull to one side. Box when you can.',
};

// type → (event, car, race) → message | null
export const EVENT_MESSAGES = {
  [EV.LAP]: (e, c, race) => {
    const lap = 'Lap ' + (c.lap - 1) + '  ' + fmtTime(e.time);
    if (e.invalid) return { toast: lap + '  invalid', kind: 'warn' };
    if (race.fastestBy === c && c.events.some(f => f.type === EV.FASTEST)) return { toast: 'Fastest lap  ' + fmtTime(e.time), kind: 'purple' };
    return { toast: lap };
  },
  // track limits (SIM limits.js, LIMITS): an off with an advantage deletes the lap and, in a race, is a strike: the
  // flagAt-th the black-and-white flag, each one after it a time penalty; an off that cost time counts for nothing
  [EV.CUT]: e => {
    const gain = e.gain >= 0.05 ? `gained ${e.gain.toFixed(1)} s` : 'no time lost';
    if (!e.race) return { toast: `Track limits  ·  ${gain}  ·  lap deleted`, kind: 'warn', secs: 3 };
    if (e.strike >= LIMITS.flagAt) return null;               // (the flag or the penalty says it)
    return { toast: `Track limits  ·  ${gain}  ·  lap deleted  ·  strike ${e.strike} of ${LIMITS.flagAt - 1} before the flag`, kind: 'warn', secs: 3 };
  },
  [EV.BW_FLAG]: () => ({ toast: `Black and white flag  ·  track limits  ·  the next one is a ${LIMITS.penalty} s penalty`, kind: 'warn', secs: 4 }),
  [EV.OFF]: e => e.why === 'slower' ? { toast: `Off the track  ·  ${(-e.gain).toFixed(1)} s lost  ·  no advantage, no strike`, secs: 2.5 } : null,
  [EV.GIVE_BACK]: e => ({ radio: `You gained a place off the track. Give it back to ${e.to} this lap, or it's a ${LIMITS.penalty} s penalty.`, secs: 5 }),
  [EV.GAVE_BACK]: e => ({ radio: `Place given back to ${e.to}. You're free to race again.`, secs: 3 }),
  [EV.PENALTY]: e => ({ toast: `+${e.seconds} s penalty  ·  ${PENALTY_WHY[e.reason] || 'track limits'}  (total +${e.total} s)`, kind: 'warn', secs: 3.5 }),
  [EV.BEACHED]: e => ({ toast: `${e.flipped ? 'Over on its side' : 'Beached in the gravel'}  ·  the marshals are recovering the car`, kind: 'warn', secs: SIM.OFFTRACK.recoverTime }),
  // airborne (SIM airborne.js) and a front wing half breaking off
  [EV.LANDED]: e => e.flipped || e.impact < 2 ? null : ({ radio: `Big landing${e.impact > 5 ? ': check the floor and suspension' : ''}. Are you OK?`, secs: 4 }),
  [EV.WING_OFF]: e => ({ radio: `You've lost the ${e.side} side of the front wing: understeer. Box for a new nose.`, secs: 5 }),
  [EV.RECOVERED]: () => ({ toast: 'Back on track  ·  dirty tyres, take it easy' }),
  // pit stops and the car's condition: the team on the radio
  [EV.PIT_IN]: (e, c) => ({ radio: c.limiterAuto || c.limiterOn ? 'Pit limiter on, 80. Stop in your box for the crew.'
    : 'Limiter! Limiter! 80 in the pit lane.', secs: 3 }),
  [EV.PIT_STOP]: e => {
    const s = e.service, jobs = [s.compound ? `${s.compound}s` : 'tyres'];
    if (s.fuel > 0.5) jobs.push(`${Math.round(s.fuel)} kg of fuel`);
    if (s.wing) jobs.push('a new front wing');
    if (s.repair) jobs.push('repairs');
    return { radio: `Stop: ${jobs.join(', ')}. ${s.time.toFixed(1)} s.`, secs: s.time + 0.5 };
  },
  [EV.PIT_READY]: () => ({ radio: 'Done. Go, go, go!', secs: 2 }),
  [EV.PIT_GO]: () => ({ radio: 'Go, go, go!', secs: 2 }),
  [EV.PIT_OUT]: (e, c, race) => ({ radio: `${c.limiterAuto ? 'Limiter off. ' : c.limiterOn ? 'Limiter off now. ' : ''}You're P${SIM.order(race).indexOf(c) + 1}.`, secs: 3 }),
  // your own pit limiter and straight mode (Settings → Driving BUTTON)
  [EV.LIMITER]: e => ({ toast: e.on ? 'Pit limiter ON  ·  80 km/h' : 'Pit limiter off', secs: 1.5 }),
  [EV.PIT_SPEEDING]: e => ({ toast: `+${e.seconds} s penalty  ·  speeding in the pit lane (${Math.round(e.kmh)} km/h)  (total +${e.total} s)`, kind: 'warn', secs: 4 }),
  // the ECU map (SIM ecu.js): your own presses; AUTO's changes show on the HUD only (they come every lap)
  [EV.ECU]: e => e.auto ? null : { toast: `ECU map ${e.map}`, secs: 1.5 },
  [EV.BIAS]: e => ({ toast: e.moved ? `Brake bias ${e.bias.toFixed(1)} % front` : `Brake bias at its limit: ${e.bias.toFixed(1)} %`, secs: 1.2 }),
  [EV.AERO]: e => e.press && !e.zone ? { toast: 'Straight mode only in the zones (green on the map)', secs: 1.5 } : null,
  [EV.FUEL_LOW]: () => ({ radio: 'Fuel is getting low: about 2 laps left, not enough for the finish. Box when you can (B / pad X).', secs: 6 }),
  [EV.FUEL_BOX]: () => ({ radio: 'Box this lap or you will run out of fuel!', secs: 5 }),
  [EV.FUEL_OUT]: () => ({ radio: 'We are out of fuel: limp mode. Bring it into the pits.', secs: 6 }),
  [EV.TYRES_WORN]: () => ({ radio: 'The tyres are going off. Box for fresh ones when you are ready.', secs: 5 }),
  [EV.TYRES_WARM]: () => ({ radio: 'Tyres are up to temperature. Push now.', secs: 4 }),
  [EV.TYRES_HOT]: e => ({ radio: `${e.axle === 'rear' ? 'Rears' : 'Fronts'} are overheating. Look after them: fewer slides${e.axle === 'rear' ? ' and less wheelspin' : ''}.`, secs: 5 }),
  [EV.DAMAGE]: e => ({ radio: DAMAGE[e.part], secs: 5 }),
  // overtake mode (active-aero.js)
  [EV.BOOST_READY]: (e, c) => ({ radio: `${e.gap.toFixed(1)} s to the car ahead: overtake mode this lap.`
    + (c.boostAuto ? ' It deploys on the straights.' : ' Press X / pad View when you want it.'), secs: 4 }),
  [EV.BOOST]: (e, c) => c.boostAuto ? null : e.on ? { toast: `Overtake mode ON  ·  ${e.left.toFixed(1)} s`, secs: 1.5 }
    : e.left > 0.05 ? { toast: `Overtake mode off  ·  ${e.left.toFixed(1)} s left`, secs: 1.5 } : { toast: 'Overtake mode used up', secs: 1.5 },
  // attack mode (Formula E: attack.js)
  [EV.ATTACK_ARMED]: (e, c, race) => ({ radio: e.armed ? `Attack mode armed: through the activation zone, on the ${zoneSide(race)} of the apex.` : 'Attack mode disarmed.', secs: 4 }),
  [EV.ATTACK_MISSED]: () => ({ toast: 'Missed the activation zone: attack mode still armed for the next lap', secs: 2.5 }),
  [EV.ATTACK]: e => e.on ? { radio: `Attack mode on: 350 kW and all-wheel drive for ${clock(e.left)}. ${e.uses ? `${e.uses} more to take.` : 'That was the last one.'}`, secs: 4 }
    : { toast: e.uses ? `Attack mode over  ·  ${e.uses} left` : 'Attack mode over', secs: 2 },
};
// the zone's side as the driver sees it (side +1 = the track's right)
const zoneSide = race => (race?.attack?.zone.side > 0 ? 'right' : 'left');
const clock = s => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
export const messageFor = (e, c, race) => EVENT_MESSAGES[e.type]?.(e, c, race) ?? null;

// the other things said during a race
export const SAY = {
  coldTyres: { radio: 'Tyres are cold off the blankets: take care into the first corners.', secs: 4 },
  coldTyresAir: { radio: 'No blankets: the tyres are at the air\'s temperature. Build them up over the first laps.', secs: 4 },
  boxOff: { radio: 'Understood, stay out.', secs: 3 },
  timeUp: { toast: 'Time up: the leader\'s next lap is the last' },
  // qualifying (starting-grid.js)
  qualiStart: { radio: 'Qualifying: your fastest clean lap sets the grid. Build the tyres up, then push.', secs: 5 },
  qualiTimeUp: { toast: 'Chequered flag: finish this lap, it still counts' },
  autoShift: { toast: 'Automatic gearbox: pick SEMI-AUTO or MANUAL in Settings (O) to shift yourself' },
  downQueued: { toast: 'Too fast for that gear: the downshift goes in as you slow down' },
  noHud: { toast: 'Start a race to arrange the HUD' },
  boostNone: { toast: 'No overtake mode this lap: cross the line within 1 s of the car ahead' },
  boostAuto: { toast: 'Overtake mode is on AUTO: pick BUTTON in Settings → Driving to fire it yourself' },
  attackOn: { toast: 'Attack mode is on' },
  attackNone: { toast: 'No attack mode left in this race' },
  aeroOff: { toast: 'Active aero is off for this race (Settings → Driving)' },
  aeroAuto: { toast: 'Straight mode is on AUTO: pick BUTTON in Settings → Driving to open the wings yourself' },
  ecuAuto: { toast: 'The ECU maps are on AUTO: pick MANUAL in Settings → Driving to choose them yourself' },
  limiterAuto: { toast: 'The pit limiter is on AUTO: pick BUTTON in Settings → Driving to use your own' },
};
// box this lap, with the tyres the crew has ready: the pit plan's compound, or the team's choice
export const boxMessage = plan => ({ radio: `Copy, box this lap. ${plan.tyres === 'auto' ? 'We pick the tyres' : plan.tyres === 'same' ? 'Same tyres' : `${plan.tyres[0].toUpperCase()}${plan.tyres.slice(1)}s`} ready for you.`, secs: 3 });

// the leaderboard's answer to a lap sent (online.js submit), or why it wasn't taken
export function leaderboardMessage(r, circuit, error = '') {
  if (!r) return { toast: `Leaderboard: lap not ranked (${error})`, kind: 'warn', secs: 5 };
  if (r.status === 'new') return { toast: `Leaderboard: P${r.rank} at ${circuit}  ${fmtTime(r.time)}`, kind: 'purple', secs: 5 };
  if (r.status === 'kept') return { toast: `Leaderboard: your ${fmtTime(r.best)} there is still faster (P${r.rank})`, secs: 4 };
  return { toast: `Leaderboard: outside the top 100 (100th is ${fmtTime(r.hundredth)})`, secs: 5 };
}
