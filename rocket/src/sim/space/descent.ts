import type { Mission } from './missions';
import { G0, MU_M, RM } from './path';

/** The last fifteen kilometers. The lander's own computer flies this, set up the way the player left it. */
export interface Gear { altimeter: string; jump: string; cap: string; gyros: string; valve: string; eyes: string; touch: string; legs: number; brake: number; gate: number; drop: number }
export interface GearKnob { id: keyof Gear; label: string; group: 'Sensors' | 'Safety' | 'Landing'; choices?: string[]; min?: number; max?: number; step?: number; unit?: string }
export const GEAR: GearKnob[] = [
  { id: 'altimeter', label: 'Height sensor', group: 'Sensors', choices: ['Radar', 'Laser', 'Both, compared'] },
  { id: 'jump', label: 'If the height jumps', group: 'Sensors', choices: ['Throw the reading out', 'Believe every reading', 'Check it against the map'] },
  { id: 'eyes', label: 'To see the ground', group: 'Sensors', choices: ['Nothing', 'Cameras', 'Laser scanner'] },
  { id: 'gyros', label: 'Motion unit', group: 'Sensors', choices: ['One, restarts if it faults', 'Two, swap without stopping'] },
  { id: 'cap', label: 'Laser safety pin', group: 'Safety', choices: ['Still in', 'Pulled, and signed for'] },
  { id: 'valve', label: 'Helium valve', group: 'Safety', choices: ['One, leak checked once', 'Two in line, shaken first'] },
  { id: 'touch', label: 'Engine off when', group: 'Safety', choices: ['A leg feels the first bump', 'A leg feels a bump under 30 m', 'The height reads zero'] },
  { id: 'legs', label: 'Leg span', group: 'Landing', min: 1.5, max: 10, step: 0.5, unit: 'm' },
  { id: 'brake', label: 'Braking time', group: 'Landing', min: 240, max: 1000, step: 10, unit: 's' },
  { id: 'gate', label: 'Go straight down from', group: 'Landing', min: 20, max: 1000, step: 20, unit: 'm' },
  { id: 'drop', label: 'Touchdown speed', group: 'Landing', min: 0.5, max: 5, step: 0.5, unit: 'm/s' },
];
export const startGear = (): Gear => ({ altimeter: 'Radar', jump: 'Throw the reading out', cap: 'Still in', gyros: 'One, restarts if it faults', valve: 'One, leak checked once', eyes: 'Nothing', touch: 'A leg feels the first bump', legs: 2.5, brake: 300, gate: 100, drop: 3 });
/** Center of mass height with the tanks near empty, m. */
export const TALL: Record<string, number> = { peregrine: 0.9, griffin: 1.2, bluemoon: 3.4 };

export interface Tick { t: number; x: number; y: number; alt: number; vx: number; vy: number; push: number; fuel: number; /** What the lander thinks its height is. */ thinks: number }
export interface Landing { ticks: Tick[]; events: { t: number; text: string; bad?: boolean }[]; ok: boolean; head: string; why: string; /** Degrees it came to rest at. 90 is on its side. */ lean: number; x: number }

/** Ground height, m, at a distance before (negative) or past the mark. */
export function ground(site: string, x: number): number {
  const soft = (a: number, b: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const rough = 6 * Math.sin(x / 700) * Math.min(1, Math.abs(x) / 1500);
  if (site === 'crater') return rough + 3000 * (1 - soft(-47e3, -44e3));
  if (site === 'pole') return rough + 900 * Math.exp(-(((x + 20e3) / 5e3) ** 2)) + 40 * Math.sin(x / 1900) * Math.min(1, Math.abs(x) / 4000);
  return rough;
}
/** Slope of the spot it ends up on, degrees. */
const SLOPE: Record<string, [number, number]> = { flat: [3, 9], crater: [7, 14], pole: [9, 15] };

export function land(m: Mission, gear: Gear, full: number, luck: (n: number) => number): Landing {
  const site = m.site ?? 'flat', dt = 0.1, dry = m.dry * (1 + 0.012 * (gear.legs - 2.5)), ticks: Tick[] = [], events: Landing['events'] = [];
  let [t, y, vx, vy, mass] = [0, 15e3, 1692, 0, full], x = -vx * gear.brake * 0.46, down = false, off = 0, cut = false, glitch = true, slid = false, legs = false, rejecting = false, held = 0;
  const sees = gear.eyes === 'Laser scanner' || (gear.eyes === 'Cameras' && site !== 'pole'), laser = gear.altimeter !== 'Radar' && gear.cap !== 'Still in', radar = gear.altimeter !== 'Laser';
  let thinks = y - (gear.jump === 'Check it against the map' ? 0 : ground(site, x)) + (luck(31) - 0.5) * 900 + (luck(31) < 0.5 ? -250 : 250);
  // Position it believes, compared with a map or not.
  const drift = sees ? (luck(32) - 0.5) * 60 : (luck(32) < 0.5 ? -1 : 1) * (700 + 900 * luck(33));
  const say = (text: string, bad = false) => events.push({ t, text, bad });
  const end = (ok: boolean, head: string, why: string, lean = 0): Landing => { say(head, !ok); ticks.push({ t, x, y, alt: y - ground(site, x), vx, vy, push: 0, fuel: Math.max(0, mass - dry), thinks }); return { ticks, events, ok, head, why, lean, x: x + drift }; };
  say('Braking started');
  for (let n = 0; t < 2400; n++, t += dt) {
    const alt = y - ground(site, x), g = MU_M / (RM + y) ** 2 - (vx * vx) / (RM + y);
    // ---- what it knows ----
    thinks += vy * dt;
    // High up it takes one reading every five seconds, and carries on from the last one in between.
    const due = alt < 2e3 || n % 50 === 0, reading = due && ((radar && alt < 12e3) || (laser && alt < 8e3)) ? alt + (gear.jump === 'Check it against the map' ? ground(site, x) : 0) : undefined; // with a map, height means height over the mark
    if (reading !== undefined) {
      const jumped = Math.abs(reading - thinks) > 1200;
      if (!jumped || gear.jump !== 'Throw the reading out') thinks = reading;
      else if (!rejecting) { rejecting = true; say(`Height reading thrown out: ${(reading / 1000).toFixed(1)} km`); }
      // One false echo, as every radar and laser gives now and then.
      if (glitch && alt < 1400) { glitch = false; if (gear.jump === 'Believe every reading' && gear.altimeter !== 'Both, compared') { cut = true; say('Height reads zero', true); held = 1; } }
    }
    if (gear.gyros.startsWith('One') && luck(34) < 0.65 && t > gear.brake * 0.45 && !slid) { slid = true; off = 75; say('Motion unit restarted. Engine off', true); }
    if (!legs && alt < 1500) { legs = true; say('Legs out'); if (gear.touch === 'A leg feels the first bump') { cut = true; held = 2; say('Leg contact. Engine off', true); } }
    // ---- steering ----
    const amax = m.thrust / mass; let ax = 0, ay = 0; const gate = gear.gate, left = gear.brake - t;
    if (!down && (left < 3 || (thinks < gate + 5 && Math.abs(vx) < 20))) { down = true; say(`Straight down from ${Math.max(0, Math.round(thinks))} m`); }
    if (!down) { const T = Math.max(6, left), dx = -x, dy = gate - thinks; ax = (6 * dx) / T ** 2 - (4 * vx) / T; ay = (6 * dy) / T ** 2 - (4 * vy - 6) / T + g; }
    else { const want = -Math.max(gear.drop, Math.min(45, Math.sqrt(2 * 0.45 * Math.max(0, thinks - 12)))); ax = -0.6 * vx; ay = g + 0.9 * (want - vy); }
    ay = Math.max(0, ay); const a = Math.hypot(ax, ay), has = mass > dry; if (off > 0) off -= dt;
    const push = cut || off > 0 || !has ? 0 : Math.max(down ? 0.1 : 0.2, Math.min(1, a / amax)); const k = a > 0 ? (push * amax) / a : 0; ax *= k; ay *= k;
    if (push) mass -= (push * m.thrust * dt) / (m.isp * G0);
    vx += ax * dt; vy += (ay - g) * dt; x += vx * dt; y += vy * dt;
    if (n % 5 === 0) ticks.push({ t, x, y, alt, vx, vy, push, fuel: Math.max(0, mass - dry), thinks });
    if (gear.touch === 'The height reads zero' && thinks < 3.2 && !cut) { cut = true; held = 3; say('Height reads zero. Engine off'); }
    if (y <= ground(site, x)) { y = ground(site, x); break; }
  }
  // ---- on the ground ----
  const fell = -vy, side = Math.abs(vx) + (sees ? 0.15 : 0.5 + luck(35)), [lo, hi] = SLOPE[site], slope = sees ? 1.5 + 2 * luck(36) : lo + (hi - lo) * luck(36), speed = Math.hypot(fell, Math.abs(vx));
  if (speed > 6) {
    if (slid) return end(false, 'It hit the Moon', `The motion unit faulted, restarted itself and took the engine with it. It fell for over a minute. It hit at ${speed.toFixed(0)} m/s`);
    if (held === 2) return end(false, 'It hit the Moon', `The legs swung out and jolted at 1500 m. The computer took that for the ground and shut the engine off. It hit at ${speed.toFixed(0)} m/s`);
    if (held === 1) return end(false, 'It hit the Moon', `One false echo said zero, and it believed it. It hit at ${speed.toFixed(0)} m/s`);
    if (rejecting) return end(false, 'It hovered until it ran dry, then fell', `It flew over a 3 km cliff. The sudden drop looked like a bad reading, so it threw out the true height and settled gently onto ground that was not there. It hit at ${speed.toFixed(0)} m/s`);
    if (mass <= dry) return end(false, 'It ran out of propellant and fell', `${Math.round(full - m.dry)} kg was all it had. Braking for ${gear.brake} s and the last drop used it up. It hit at ${speed.toFixed(0)} m/s`);
    if (x < -3000 && !(!laser && !radar) && y > 300) return end(false, 'It flew into the high ground', `The rim was ${Math.round(y)} m up and it was lower than that. It hit at ${speed.toFixed(0)} m/s, ${Math.round(-x / 1000)} km short`);
    if (!laser && !radar) return end(false, 'It hit the Moon', `${gear.cap === 'Still in' ? 'The safety pin was still in the laser, so it never lit. ' : ''}It guessed its height from memory, and guessed wrong. It hit at ${speed.toFixed(0)} m/s`);
    return end(false, 'It hit the Moon', `The engine was at full and it was not enough. ${gear.brake} s was too short to stop. It hit at ${speed.toFixed(0)} m/s`);
  }
  if (!laser && !radar && fell > 2) return end(false, 'It broke its legs', 'It had no height reading at all');
  if (fell > 2) return end(false, 'It broke its legs', `It touched down at ${fell.toFixed(1)} m/s. ${held === 3 ? 'The dust read as ground, and it dropped the last few meters' : 'They were built for 2'}`, 25);
  const steady = (Math.atan(gear.legs / 2 / (TALL[m.id] ?? 1)) * 180) / Math.PI;
  if (slope + side * 9 > steady) return end(false, 'It tipped over', `It came down on a ${slope.toFixed(0)}° slope, sliding at ${side.toFixed(1)} m/s. ${gear.legs} m of leg span could not hold it${sees ? '' : gear.eyes === 'Cameras' ? '. The cameras saw nothing in the dark' : '. Nothing on board could see the slope'}`, 90);
  if (Math.abs(x + drift) > 500) return end(false, 'It is standing, in the wrong place', `It is ${Math.round(Math.abs(x + drift))} m from the mark. ${gear.eyes === 'Cameras' ? 'In the dark the cameras had nothing to match with the map' : 'Nothing on board compared the ground with the map'}`, slope);
  if (m.id === 'griffin' && slope > 8) return end(false, 'The rover cannot get off', `It is standing on a ${slope.toFixed(0)}° slope. The ramps need less than 8`, slope);
  return end(true, 'Standing on the Moon', `Touchdown at ${fell.toFixed(1)} m/s, ${Math.round(Math.abs(x + drift))} m from the mark, with ${Math.round(Math.max(0, mass - dry))} kg of propellant left`, slope);
}
