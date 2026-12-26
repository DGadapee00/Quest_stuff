import type { PartId } from '../catalog';
import type { Sum } from '../office/sizing';
import type { Fault, When } from '../shop/process';

/**
 * Interface control documents. Two teams each drew their own side. Most lines agree but say it differently. A few do not, and
 * nobody finds out until the two halves meet.
 */
export interface Row { id: string; what: string; ours: string; /** Agrees, in other words or other units. */ fits: string; /** Does not. */ clash: string; part: PartId; when: When; after: number; head: string; why: string }
export interface Doc { id: string; name: string; us: string; them: string; rows: Row[] }
const R = (id: string, what: string, ours: string, fits: string, clash: string, part: PartId, when: When, after: number, head: string, why: string): Row => ({ id, what, ours, fits, clash, part, when, after, head, why });
export const DOCS: Doc[] = [
  { id: 'payload', name: 'Satellite and stage 2', us: 'Our adapter', them: 'Their satellite', rows: [
    R('circle', 'Bolt circle', '610.0 mm, 24 holes', '24.016 in, 24 holes', '24.500 in, 24 holes', 'payload', 'climb', 74, 'The satellite broke loose', 'The bolt circles were 12 mm apart, and someone filed the holes to fit'),
    R('clock', 'Where hole 1 is', 'On +Y. Seen looking forward, count clockwise', 'On +Y. Seen looking aft, count counterclockwise', 'On +Y. Seen looking aft, count clockwise', 'payload', 'jettison', 0, 'The satellite hit the fairing', 'It was mounted as a mirror image. Its antenna sat where the fairing latch swings'),
    R('plug', 'Release connector', '37 sockets on our side', '37 pins on their side', '37 sockets on their side', 'payload', 'climb', 88, 'The satellite went silent', 'Both halves of the release connector had sockets. An adapter made the night before shook loose'),
    R('mode', 'Stiffness, sideways', 'Must ring at 35 Hz or above', 'First sideways mode: 41 Hz', 'First sideways mode: 28 Hz', 'payload', 'climb', 66, 'The satellite shook the rocket apart', 'It rang at 28 Hz, where the rocket itself does'),
    R('bits', 'Data link', 'RS-422, 115,200 a second, highest bit first', '115.2 kbaud (thousand bits a second) on RS-422, most significant bit first', '115.2 kbaud (thousand bits a second) on RS-422, least significant bit first', 'payload', 'jettison', 0, 'The satellite never answered', 'The two ends sent their bits in opposite order') ] },
  { id: 'stages', name: 'Stage 1 and stage 2', us: 'Interstage', them: 'Stage 2', rows: [
    R('bolts', 'Joint bolts', '36 bolts, M8', '36 bolts, 8 mm, metric thread', '36 bolts, 5/16 inch, 18 to the inch', 'interstage', 'climb', 62, 'The stages came apart at max Q', 'An M8 and a 5/16 bolt look the same. Half of the threads were cut through'),
    R('fire', 'Latch release', '28 V fires the latch', 'Fires on anything from 24 to 32 V', 'Fires on 5 V. More than 12 V burns it out', 'interstage', 'staging', 0, 'The stages did not part', 'The latch was made for 5 volts and got 28'),
    R('gap', 'Room for the nozzle', 'Nozzle 330 mm across. Needs 40 mm all round', 'Narrowest ring inside: 430 mm', 'Narrowest ring inside: 390 mm', 'interstage', 'staging', 0, 'The nozzle hit the interstage', 'There were 30 mm beside it, and it needed 40'),
    R('wire', 'Breakwire', 'An open circuit means the stages are apart', 'Reads “apart” when the wire is broken', 'Reads “apart” when the circuit is closed', 'interstage', 'staging', 0, 'Stage 2 lit inside stage 1', 'One side read the breakwire the wrong way round'),
    R('cold', 'Line across the joint', 'Shrinks 11 mm when cold', 'Bellows takes up 0.55 in', 'Bellows takes up 0.35 in', 'interstage', 'fill', 0, 'The line across the joint tore', 'It shrank 11 mm and its bellows gave 9') ] },
  { id: 'engine', name: 'Engine and stage', us: 'Engine', them: 'Stage', rows: [
    R('inlet', 'Oxygen pressure at the inlet', 'Needs 38 psi or more', 'Gives 2.9 to 3.4 bar', 'Gives 2.4 to 3.4 bar', 's1Engines', 'climb', 81, 'The oxygen pumps lost their grip', 'The tank gave 35 psi at the end of the burn, and the pumps needed 38'),
    R('sign', 'Steering command', 'Plus moves the nozzle toward +Y', 'Plus lengthens the rod, which pushes toward +Y', 'Plus lengthens the rod, which pushes toward −Y', 'tvc', 'climb', 7, 'The rocket turned over', 'Plus meant one way to the engine and the other to the stage'),
    R('seal', 'Inlet flange', '4.000 in face. The seal groove is on our side', '101.6 mm face, flat, no groove', '101.6 mm face, with the seal groove', 's1Engines', 'ignition', 1, 'The oxygen inlet leaked and caught fire', 'Both flanges had a groove, so the seal was never squeezed'),
    R('load', 'Thrust block', 'Pushes 26.5 kN. Must stand 1.4 times that', 'Proven to 8,300 lbf', 'Proven to 6,500 lbf', 's2Engine', 'climb', 40, 'The thrust block split', 'It was proven to 29 kN and needed 36'),
    R('purge', 'Nitrogen purge', '50 psi on the gauge', '0.345 MPa on the gauge', '50 psi absolute', 's1Engines', 'ignition', 2, 'An engine blew at start', 'The purge came at 35 psi, not 50. Methane was still in the oxygen side') ] },
  { id: 'pad', name: 'Rocket and pad', us: 'Rocket', them: 'Pad', rows: [
    R('fill', 'Oxygen filling', '12 kg a second at most', '600 liters a minute', '900 liters a minute', 's1Tank', 'fill', 0, 'The tank dented inward while filling', 'The pad filled at 17 kg a second, and the vent could not keep up'),
    R('amps', 'Ground power', 'Draws up to 40 A at 28 V', '28 V supply. Breaker trips at 50 A', '28 V supply. Breaker trips at 30 A', 'computer', 'ignition', 0.3, 'The flight computer went dark at ignition', 'The pad breaker opened at 30 amps as everything switched over'),
    R('posts', 'Hold-down posts', 'Four, on 1,000 mm, first at 45° from +Y', 'At 45, 135, 225 and 315° from +Y, 0.5 m out', 'At 0, 90, 180 and 270° from +Y, 0.5 m out', 's1Engines', 'ignition', 1.5, 'The base tore at the hold-downs', 'The posts pulled on bare skin, 45 degrees from the fittings'),
    R('pull', 'Power plug', 'Lets go at 200 N', 'The arm pulls with 90 lbf', 'The arm pulls with 35 lbf', 'harness', 'climb', 2, 'The power plug did not let go', 'The arm pulled with 156 newtons, and the plug needed 200'),
    R('ready', 'Ready signal', '28 V means ready', 'No voltage means not ready', 'No voltage means ready', 'harness', 'ignition', 0.6, 'The engines were commanded off and on', 'The pad read a dead wire as ready') ] },
  { id: 'range', name: 'Rocket, range and flight box', us: 'Rocket', them: 'The other side', rows: [
    R('radio', 'Tracking beacon', 'Answers at 5,765 MHz', 'Radar listens at 5.765 GHz', 'Radar listens at 5.690 GHz', 'gnc', 'climb', 34, 'The range lost track and destroyed it', 'The beacon and the radar were on different frequencies'),
    R('where', 'Position messages', 'Meters, axes that turn with the Earth', 'Reads meters, Earth-fixed', 'Reads feet, Earth-fixed', 'gnc', 'climb', 27, 'The range destroyed a good rocket', 'The rocket sent meters and the range read feet'),
    R('time', 'Clock', 'UTC', 'Coordinated universal time', 'GPS time', 'gnc', 'climb', 31, 'The range lost track and destroyed it', 'The two clocks were 18 seconds apart. GPS time does not add leap seconds'),
    R('gyro', 'Gyro output', 'Degrees a second', 'Box reads deg/s', 'Box reads rad/s', 'gnc', 'climb', 6, 'The rocket tumbled', 'Degrees were read as radians, 57 times too much'),
    R('cell', 'Battery', 'The boxes draw 6 A for 90 minutes', '12 Ah, used to 80%', '10 Ah, used to 80%', 'computer', 'climb', 118, 'The battery ran out', 'They needed 9 amp hours, and 80% of 10 is 8') ] },
];
export const ROWS = DOCS.flatMap((d) => d.rows);
const hash = (seed: number, i: number) => { const s = Math.sin((seed % 9973) * 7.137 + i * 57.31 + 3.3) * 43758.5453; return s - Math.floor(s); };
/** The lines that really clash this time: seven of them. */
export const clashes = (seed: number): Set<string> => new Set(ROWS.map((r, i) => ({ id: r.id, k: hash(seed, i) })).sort((a, b) => a.k - b.k).slice(0, 7).map((x) => x.id));
export const theirs = (seed: number, r: Row): string => clashes(seed).has(r.id) ? r.clash : r.fits;
/** Lines you called wrongly, either way. */
export const misread = (seed: number, called: Record<string, 'fits' | 'clash'>): Row[] => { const bad = clashes(seed); return ROWS.filter((r) => (called[r.id] === 'clash') !== bad.has(r.id)); };
export const jointFaults = (seed: number, called: Record<string, 'fits' | 'clash'>): Fault[] => { const bad = clashes(seed); return ROWS.filter((r) => bad.has(r.id) && called[r.id] !== 'clash').map((r) => ({ part: r.part, step: 'Interface document', when: r.when, after: r.after, head: r.head, why: r.why })); };

/** How far the parts between two teams can add up to, both ways. */
export function stack(seed: number): Sum[] {
  const pick = (i: number, a: number, b: number, step: number) => a + Math.round((hash(seed, i + 90) * (b - a)) / step) * step, t = [pick(0, 0.5, 1.1, 0.1), pick(1, 0.3, 0.8, 0.1), pick(2, 0.2, 0.6, 0.1), pick(3, 0.8, 1.6, 0.1)], gap = pick(4, 6, 8, 0.5), long = pick(5, 4.6, 6.2, 0.1), worst = t.reduce((a, b) => a + b, 0), root = Math.hypot(...t), names = ['Fairing base ring', 'Adapter height', 'Bolted joints', 'Satellite'];
  const given = [`Gap on the drawing: ${gap.toFixed(1)} mm`, ...names.map((n, i) => `${n}: ±${t[i].toFixed(1)} mm`)];
  return [
    { id: 'worst', title: 'Smallest gap, worst case', ask: 'The satellite sits under the nose. If every part is as far out as it may be, all the wrong way, how much gap is left?', unit: 'mm', digits: 1, given, hint: 'Tolerances never cancel in the worst case. Add them all, and take them off the gap.', example: 'Gap 5.0, tolerances 0.4 and 0.7: 5.0 − 1.1 = 3.9 mm.', answer: gap - worst, within: 0.02, slips: [[gap - root, 'That is the likely case. The worst case adds every one in full.'], [gap + worst, 'You found the biggest gap.'], [gap - 2 * worst, 'Plus or minus 0.5 is 0.5 one way, not 1.0.']], why: 'If this is still a gap, no parts that pass inspection can ever touch.' },
    { id: 'likely', title: 'Smallest gap, three sigma', ask: 'Take each tolerance as three sigma, all independent. What gap is left at three sigma for the whole stack?', unit: 'mm', digits: 2, given, hint: 'Independent errors add as squares. Add the squares, take the root, take it off the gap.', example: 'Gap 5.0, tolerances 0.3 and 0.4: root of 0.09 + 0.16 = 0.50. 4.50 mm.', answer: gap - root, within: 0.01, slips: [[gap - worst, 'That is the worst case. Independent errors rarely all go the same way.'], [gap - root * 3, 'The tolerances are already three sigma.']], why: 'About one rocket in 400 is outside three sigma, one side or the other. Worst case costs weight. This costs a risk. Somebody has to choose.' },
    { id: 'shrink', title: 'What the cold takes', ask: 'The oxygen line is fixed at both ends and goes from 293 K to 90 K. How much shorter does it want to be?', unit: 'mm', digits: 1, given: [`Length ${long.toFixed(1)} m, 321 stainless`, 'It shrinks 13.6 millionths of its length for each kelvin, averaged over this range'], hint: 'Length times the rate times the drop in temperature. Keep the units straight.', example: '3.0 m through 200 K: 3,000 × 0.0000136 × 200 = 8.2 mm.', answer: long * 1000 * 13.6e-6 * 203, within: 0.02, slips: [[long * 1000 * 13.6e-6 * 293, 'It cools to 90 K, not to zero.'], [long * 1000 * 13.6e-6 * 90, 'That is the end temperature, not the drop.']], why: 'If nothing gives, steel this cold would be pulled past its yield. That is why there are bellows.' },
  ];
}
