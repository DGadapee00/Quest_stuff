import type { ProgramState } from '../program';
import type { PartId } from '../catalog';
import type { Fault } from '../shop/process';
import { check, type Sum, type Verdict } from '../office/sizing';
import { FIRST_CUT, JOB, METALS, byHand, finding, unmakeable, weigh, type Drawing, type Hold, type Report } from './bracket';
import { CASES, codeFaults, handed, type Run, type Where } from './code';
import { finish } from './fem';
import { ROWS, jointFaults, misread, stack } from './icd';
import { FIRST_PLAN, boats, rangeFaults, rangeSums, refused, risk, type Plan, type Trouble } from './range';
export * from './bracket'; export * from './code'; export * from './icd'; export * from './range';

/** The engineering that is not metal: a part drawn from nothing and proved on paper, what two teams agree on, the flight code, and who is under the path. */
export interface Solved { level: number; hold: Hold; down: number; pull: number; r: Report }
export type Topic = 'part' | 'joints' | 'code' | 'range';
export interface Eng {
  seed: number;
  draw: Drawing; down: number | null; /** Runs on this drawing as it is now. */ solved: Solved[]; /** The last hand figures. */ hand: Record<string, number>; released: { draw: Drawing; fault: Fault | null } | null;
  called: Record<string, 'fits' | 'clash'>; closed: { faults: Fault[] } | null;
  code: number[]; /** Runs on the code as it is now. The shape of the curves is not kept. */ ran: Partial<Record<string, { where: Where; ok: boolean }>>; loaded: { faults: Fault[] } | null;
  plan: Plan; watched: Partial<Record<Trouble, true>>; licence: { plan: Plan; all: number; faults: Fault[] } | null;
  sums: Record<string, Record<string, number>>;
}
export const openEng = (seed: number): Eng => ({ seed, draw: { ...FIRST_CUT }, down: null, solved: [], hand: {}, released: null, called: {}, closed: null, code: handed(seed), ran: {}, loaded: null, plan: { ...FIRST_PLAN }, watched: {}, licence: null, sums: {} });
/** A new rocket: new partners, new code, a new day at sea. You keep your drawing, and your hand on the switch. */
export const nextEng = (e: Eng, seed: number): Eng => ({ ...openEng(seed), draw: { ...e.draw }, down: e.down, watched: { ...e.watched } });

/** Everything on paper that is wrong, as the flight will find it. */
export const paperFaults = (s: ProgramState): Fault[] => { const e = s.eng; return e ? [...(e.released?.fault ? [e.released.fault] : []), ...(e.closed?.faults ?? []), ...(e.loaded?.faults ?? []), ...(e.licence?.faults ?? [])] : []; };
export const done = (e: Eng, t: Topic): boolean => !!{ part: e.released, joints: e.closed, code: e.loaded, range: e.licence }[t];
export const TOPICS: [Topic, string][] = [['part', 'Draw a part'], ['joints', 'Interfaces'], ['code', 'Flight code'], ['range', 'Range safety']];

// ---- a part of your own
/** The hand sums for the drawing on the screen. They change with it. */
export function partSums(e: Eng): Sum[] {
  const d = e.draw, last = e.solved.at(-1), peak = last?.r.peak ?? 0; const root = byHand(d, JOB.down, JOB.pull), tall = Number((d.root + ((d.tip - d.root) * 74) / 104).toFixed(1)), out: Sum[] = [
    { id: 'down', title: 'The load', ask: 'How hard does the line push down on the pin at the worst moment?', unit: 'N', digits: 0, given: [`Line and oxygen: ${JOB.mass} kg`, `Shaken at ${JOB.g} g`, 'g = 9.807 m/s²'], hint: 'Force is mass times acceleration, and g is not a newton.', example: '5 kg at 20 g: 5 × 20 × 9.807 = 981 N.', answer: JOB.down, within: 0.01, slips: [[JOB.mass * JOB.g, 'That is kilograms times g. Newtons need the 9.807.'], [JOB.mass * 9.80665, 'That is only its weight, standing still.']], why: 'Every later number rests on this one. If the load is wrong, a perfect mesh gives a perfect wrong answer.' },
    { id: 'hand', title: 'Stress by hand, 90 mm from the wall', ask: 'Out there the arm is a plain beam. What is the stress on its top edge?', unit: 'MPa', digits: 0, given: [`Down on the pin: ${JOB.down.toFixed(0)} N, 30 mm further out`, `Pulled outward: ${JOB.pull} N`, `The arm there: ${tall} mm tall, ${d.thick} mm thick`, 'Bending of a flat bar: 6 M ÷ (t h²)'], hint: 'Two stresses add on the top edge: bending, and the straight pull over the whole section.', example: '1,000 N at 50 mm on 5 × 20 mm, with 2,000 N of pull: 150 + 20 = 170 MPa.', answer: root, within: 0.03, slips: [[root - JOB.pull / (d.thick * tall), 'You left out the straight pull.'], [JOB.pull / (d.thick * tall), 'You left out the bending.']], why: 'A sum on paper that agrees with the computer somewhere simple is the only reason to believe it somewhere hard.' },
  ];
  if (peak) { const { yieldBy } = JOB, y = METAL(d).yield, m = y / (yieldBy * peak) - 1; out.push({ id: 'margin', title: 'Margin on yield', ask: 'From your last run: what is the margin of safety against bending for good?', unit: '', digits: 2, given: [`Highest stress: ${peak.toFixed(0)} MPa`, `This metal yields at ${y} MPa`, `Factor on yield: ${yieldBy}, for a part that is tested and then flown`], hint: 'Allowed over applied, less one. The factor goes on the applied side. Zero means it just passes.', example: '200 MPa, yields at 300, factor 1.25: 300 ÷ 250 − 1 = 0.20.', answer: m, within: Math.max(0.03, Math.min(1, 0.011 / Math.max(0.005, Math.abs(m)))), slips: [[y / peak - 1, 'You left out the factor.'], [y / (yieldBy * peak), 'Take away one. A margin of zero is just enough.']], why: 'A margin says how much more load it would take, after the factor. It is not a percent of strength left over.' }); }
  return out;
}
const METAL = (d: Drawing) => METALS[d.metal];
/** Change the drawing. Every answer you had was for the old one. */
export function redraw(e: Eng, change: Partial<Drawing>): void { Object.assign(e.draw, change); e.solved = []; e.released = null; for (const k of ['hand', 'margin']) delete (e.sums.part ??= {})[k]; }
/** What another engineer asks before they put their name beside yours. One question at a time. */
export function questions(e: Eng): string | null {
  const bad = unmakeable(e.draw); if (bad) return bad; const sums = e.sums.part ?? {}, list = partSums(e), wrong = (id: string) => { const s = list.find((q) => q.id === id); return !s || !(id in sums) || !check(s, sums[id]).ok; };
  if (wrong('down')) return 'Where does your load come from? I get another number.'; const good = e.solved.filter((r) => Math.abs(r.down - JOB.down) < 60 && Math.abs(r.pull - JOB.pull) < 60); if (!good.length) return 'No run carries the load you worked out.';
  const real = good.filter((r) => r.hold === 'bolts'); if (!real.length) return 'How is it held in the model? The real one is held by two bolts, not by glue or a point.'; const sizes = [...new Map(real.map((r) => [r.level, r])).values()].sort((a, b) => a.level - b.level); if (sizes.length < 2) return 'You have one mesh. How do you know the answer does not change with a finer one?';
  const [a, b] = sizes.slice(-2); if (b.level !== a.level + 1) return 'Those two meshes are far apart. Run the one between them.'; if (Math.abs(b.r.peak - a.r.peak) > 0.08 * b.r.peak) return `The highest stress went from ${a.r.peak.toFixed(0)} to ${b.r.peak.toFixed(0)} MPa when you refined it. What is happening at that corner?`;
  if (wrong('hand')) return 'Show me one place where a sum by hand agrees with the computer.'; if (wrong('margin')) return 'What is the margin? Work it out from the last run.'; const m = METAL(e.draw), peak = Math.max(a.r.peak, b.r.peak); if (e.draw.metal === 2) return 'Titanium, next to an oxygen line? Think about what a knock does.'; if (m.yield < JOB.yieldBy * peak || m.ultimate < JOB.breakBy * peak) return 'The margin is below zero. It does not carry the load.';
  if (b.r.hz < JOB.hz) return `It rings at ${b.r.hz.toFixed(0)} Hz. The engines shake at up to ${JOB.hz}.`; if (weigh(e.draw) > JOB.heavy) return `It weighs ${(weigh(e.draw) * 1000).toFixed(0)} g. The budget is ${JOB.heavy * 1000}. There are 14 of these.`; return null;
}
/** Send it to the shop. In training it needs the second name. Otherwise it is only yours. */
export function* releasing(s: ProgramState): Generator<number, string | null> { const e = s.eng, no = unmakeable(e.draw) ?? (s.office.mode === 'train' ? questions(e) : null); if (no) return no; const f = yield* finding({ ...e.draw }); if (!f.ok && s.office.mode === 'train') return 'How many turns of the load does it last? It has to be four times what one flight gives it.'; e.released = { draw: { ...e.draw }, fault: f.ok ? null : { part: 'downcomer', step: 'Oxygen line bracket', when: f.when, after: f.after, head: f.head, why: f.why } }; return null; }

export const release = (s: ProgramState): string | null => finish(releasing(s));

// ---- where two teams meet
export const jointSums = (e: Eng): Sum[] => stack(e.seed);
const right = (list: Sum[], had: Record<string, number> = {}): boolean => list.every((q) => q.id in had && check(q, had[q.id]).ok);
export function close(s: ProgramState): string | null {
  const e = s.eng, blank = ROWS.filter((r) => !e.called[r.id]).length; if (blank) return `${blank} ${blank === 1 ? 'line is' : 'lines are'} not read yet.`;
  if (s.office.mode === 'train') { if (!right(jointSums(e), e.sums.joints)) return 'The three fit sums do not all agree with ours.'; const n = misread(e.seed, e.called).length; if (n) return `Someone else read them too. ${n} ${n === 1 ? 'line is' : 'lines are'} called wrongly.`; } e.closed = { faults: jointFaults(e.seed, e.called) }; return null;
}

// ---- the flight code
export function edit(e: Eng, line: number, to: number): void { if (e.code[line] === to) return; e.code[line] = to; e.ran = {}; e.loaded = null; }
export function logRun(e: Eng, id: string, where: Where, r: Run): void { const had = e.ran[id]; if (!(had?.where === 'box' && where === 'desk')) e.ran[id] = { where, ok: r.ok }; }
export function load(s: ProgramState): string | null {
  const e = s.eng; if (s.office.mode === 'train') { const bad = CASES.find((c) => e.ran[c.id] && !e.ran[c.id]!.ok); if (bad) return `“${bad.name}” does not pass.`; const left = CASES.filter((c) => !e.ran[c.id]).length; if (left) return `${left} ${left === 1 ? 'case has' : 'cases have'} not been run since you last changed the code.`; const desk = CASES.filter((c) => e.ran[c.id]!.where === 'desk').length; if (desk) return `${desk} of these ran only on the desk computer. The rocket flies the box.`; } e.loaded = { faults: codeFaults(e.code) }; return null;
}

// ---- the range
export const rangeWork = (e: Eng): Sum[] => rangeSums(e.seed);
export function license(s: ProgramState): string | null {
  const e = s.eng, race = boats(e.seed), r = risk(s, e.plan, race), no = refused(r, right(rangeWork(e), e.sums.range)); if (no) return no; if (s.office.mode === 'train') { const left = 3 - Object.keys(e.watched).length; if (left) return `${left} of the 3 rehearsals at the switch are not passed.`; if (rangeFaults(e.plan).length) return 'Your own flight people object. A healthy rocket could cross those lines.'; }
  e.licence = { plan: { ...e.plan }, all: r.all, faults: rangeFaults(e.plan) }; return null;
}
/** What training wants next from this office, in the order it is needed. `fly` is once the rocket is whole. */
export function owed(s: ProgramState, fly: boolean): Topic | undefined { return (fly ? ['part', 'joints', 'code', 'range'] as const : ['part', 'joints'] as const).find((t) => !done(s.eng, t)); }
export const WAITS: Partial<Record<PartId, Topic>> = { downcomer: 'part' };
export type { Verdict };
