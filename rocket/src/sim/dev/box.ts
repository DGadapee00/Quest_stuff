import type { Fault } from '../shop/process';
import type { Sum } from '../office/sizing';

/**
 * Two flight computers from one drawing. The twin is shaken, shocked, baked and shouted at far harder than any flight, to
 * show that the design is good. It never flies. The other gets just enough to show that it was built right. Doing the
 * hard tests on the one that flies uses it up. Levels are our estimates, in the usual proportions.
 */
export type Trial = 'shake' | 'shock' | 'heat' | 'radio'; export type Level = 'flight' | 'hard'; export type Who = 'twin' | 'flyer';
export const TRIALS: [Trial, string, string, string][] = [['shake', 'Shake it, all three ways', '8.0 g rms, 1 min', '11.3 g rms, 2 min'], ['shock', 'Shock, as when the stages part', '700 g', '1,000 g'], ['heat', 'Hot and cold, in vacuum', '−10 to 55 °C, 4 times', '−20 to 65 °C, 8 times'], ['radio', 'Radio noise, both ways', 'the rocket’s own radios', 'twice that field']];
/** What one test costs, in thousands. A new drawing means two new boxes. */
export const BOX_FEE: Record<Level | 'mend' | 'flyer', number> = { flight: 6, hard: 14, mend: 60, flyer: 30 };
export type Mend = 'glue' | 'clamp' | 'joint' | 'shield';
export const MENDS: [Mend, string][] = [['glue', 'Glue the tall parts down'], ['clamp', 'Hold the crystal on a soft pad'], ['joint', 'Bigger solder joints under the processor'], ['shield', 'A shield and filters at the plug']];
export const FIX: Record<Trial, Mend> = { shake: 'glue', shock: 'clamp', heat: 'joint', radio: 'shield' };
export interface Unit2 { did: Partial<Record<Trial, Level>>; /** Tests since it was last checked. */ since: Trial[]; checked: boolean | null; }
export interface Bench { twin: Unit2; flyer: Unit2; mends: Mend[]; log: string[] }
const fresh = (): Unit2 => ({ did: {}, since: [], checked: null });
export const openBench = (): Bench => ({ twin: fresh(), flyer: fresh(), mends: [], log: [] });
/** The one test this design does not stand. */
export const soft2 = (seed: number): Trial => TRIALS[Math.abs(Math.floor(seed / 3)) % 4][0];
const fixed = (b: Bench, seed: number) => b.mends.includes(FIX[soft2(seed)]);
/** Whether the unit still works. The screen only says so when you check. */
export const works = (b: Bench, seed: number, who: Who): boolean => fixed(b, seed) || b[who].did[soft2(seed)] !== 'hard';
const NAME = { twin: 'The twin', flyer: 'The flight unit' }, note = (b: Bench, t: string) => { b.log.push(t); if (b.log.length > 40) b.log.shift(); };
export function tryBox(b: Bench, who: Who, t: Trial, level: Level): void { const u = b[who]; u.did[t] = u.did[t] === 'hard' ? 'hard' : level; u.since = [...u.since.filter((q) => q !== t), t]; u.checked = null; note(b, `${NAME[who]}: ${TRIALS.find(([k]) => k === t)![1].toLowerCase()}, ${level === 'hard' ? 'hard' : 'flight'} level.`); }
export function checkBox(b: Bench, seed: number, who: Who): string {
  const u = b[who], ok = works(b, seed, who), n = u.since.length; u.checked = ok; const says = ok ? `${NAME[who]} works.` : n === 1 ? `${NAME[who]} has stopped working. It was fine before the last test.` : `${NAME[who]} has stopped working. ${n > 1 ? `It had ${n} tests since the last check, so nobody knows which one did it.` : 'It was already broken.'}`; if (ok) u.since = []; note(b, says); return says;
}
/** Change the design. The twin is built again, and starts again. */
export function mend(b: Bench, m: Mend): void { b.mends = b.mends.includes(m) ? b.mends.filter((q) => q !== m) : [...b.mends, m]; b.twin = fresh(); b.flyer = fresh(); note(b, `Drawing changed: ${MENDS.find(([k]) => k === m)![1].toLowerCase()}. Two new units built.`); }
export function newFlyer(b: Bench): void { b.flyer = fresh(); note(b, 'A new flight unit, straight from the bench.'); }
/** What still stands between this box and the rocket, or null. */
export function boxOpen(b: Bench): string | null {
  const left = TRIALS.filter(([t]) => b.twin.did[t] !== 'hard'); if (left.length) return `The twin has not been through ${left.length === 4 ? 'any test' : `${left.length} of the 4 tests`} at the hard level.`; if (b.twin.checked === false) return 'The twin is broken. Something in the design has to change.'; if (b.twin.checked === null) return 'Does the twin still work? Check it.';
  if (Object.values(b.flyer.did).includes('hard')) return 'The flight unit has had a hard test. That used up the life it had for the flight. Build another.'; const due = TRIALS.filter(([t]) => t !== 'shock' && !b.flyer.did[t]); if (due.length) return `The flight unit still needs ${due.length} of its 3 short tests, at flight level. Nobody shocks a unit that will fly.`; return b.flyer.checked ? null : 'Check that the flight unit still works.';
}
export function boxFaults(b: Bench, seed: number): Fault[] {
  const F = (after: number, head: string, why: string, mode: string): Fault => ({ part: 'computer', step: 'Shake and heat tests', when: 'climb', after, head, why, mode }); if (Object.values(b.flyer.did).includes('hard')) return [F(52, 'The flight computer died', 'It was tested as hard as the twin, and its solder was worn out before it ever flew', 'open')];
  return fixed(b, seed) ? [] : [{ shake: F(44, 'The flight computer shook apart', 'A tall part broke off its legs. No unit was ever shaken harder than a flight', 'down'), shock: F(18, 'The flight computer lost its clock', 'The crystal cracked. No unit was ever given the shock', 'down'), heat: F(97, 'The flight computer stopped', 'The solder under the processor cracked in the cold. No unit was ever baked and frozen past flight', 'down'), radio: F(9, 'The flight computer froze', 'The rocket’s own radio got into it. No unit was ever tried in a stronger field', 'down') }[soft2(seed)]];
}
export const boxSums: Sum[] = [
  { id: 'level', title: 'Three decibels harder', ask: 'The flight shakes the box at 8.0 g rms. The hard test is 3 decibels above that. What level is it?', unit: 'g', digits: 1, given: ['Flight: 8.0 g rms', '3 dB up. For shaking, dB = 20 × log(ratio)'], hint: 'Turn the formula round: the ratio is 10 to the power dB over 20.', example: '6 dB above 5 g: 5 × 10^0.3 = 10.0 g.', answer: 8 * 10 ** 0.15, within: 0.012, slips: [[8 * 10 ** 0.3, 'That is 6 dB. Divide by 20, not 10.'], [11, 'Decibels do not add to g.']], why: 'It has to be harder than flight, because the next unit off the line will not be quite as good as this one.' },
  { id: 'miles', title: 'What a part on the board feels', ask: 'The board rings at 140 Hz. How many g does a part in the middle feel at the worst moments, three standard deviations out?', unit: 'g', digits: 0, given: ['Shaking at 140 Hz: 0.04 g²/Hz', 'The board makes it 12 times bigger where it rings. That is Q', 'g rms = √(π/2 × f × Q × level)'], hint: 'Work out the g rms first. The worst moments are three times that.', example: '100 Hz, Q 10, 0.02: √(1.571 × 100 × 10 × 0.02) = 5.6 g rms, so 16.8 g.', answer: 3 * Math.sqrt((Math.PI / 2) * 140 * 12 * 0.04), within: 0.02, slips: [[Math.sqrt((Math.PI / 2) * 140 * 12 * 0.04), 'That is one standard deviation. The worst moments are three.'], [24, 'That is what the box feels. The board rings, so the part gets more.']], why: 'Eight at the box is thirty in the middle of the board. That is what breaks the legs of a tall part.' },
];
