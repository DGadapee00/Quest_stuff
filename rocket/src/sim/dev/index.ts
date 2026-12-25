import type { ProgramState } from '../program';
import type { PartId } from '../catalog';
import type { Fault } from '../shop/process';
import { check, type Sum } from '../office/sizing';
import { FIX, TRIALS, boxFaults, boxOpen, boxSums, openBench, soft2, type Bench } from './box';
import { NORMAL, WEAK, change, mounted, openShed, oddOne, proofs, remaining, tenFault, tenSums, type Shed } from './engine';
import { KILLER, LOOKS, PUSHES, RISKY, STARTS, conceptSums, flawSums, lives, loadSums, misSorted, paperBreaks, pogoSums, rings, type Control, type Idea, type Look, type Reason, type Sort } from './paper';
import { massSums, misread2, packet, review, type ReviewId } from './reviews';
export * from './box'; export * from './engine'; export * from './paper'; export * from './reviews';

/**
 * Development: everything between an idea and a rocket worth trusting. Which rocket, what loads, which cracks, engines
 * built to be broken, pipes that must not sing with the body, a computer tortured in place of the one that flies, and
 * the reviews that hold it all up to the light.
 */
export type Step = 'concept' | 'srr' | 'loads' | 'pdr' | 'flaws' | 'engine' | 'pogo' | 'cdr' | 'trr' | 'box' | 'ten';
/** In the order a program meets them. */
export const STEPS: [Step, string][] = [['concept', 'Which rocket'], ['srr', 'Requirements review'], ['loads', 'Flight loads'], ['pdr', 'Preliminary design review'], ['flaws', 'Cracks'], ['engine', 'Development engine'], ['pogo', 'Pogo'], ['cdr', 'Critical design review'], ['trr', 'Test readiness review'], ['box', 'Computer trials'], ['ten', 'Ten flight engines']];
export interface Dev {
  seed: number; closed: Partial<Record<Step, true>>; faults: Partial<Record<Step, Fault[]>>; sums: Record<string, Record<string, number>>;
  idea: Idea | null; why: Partial<Record<Idea, Reason>>; sorted: Record<string, Sort>; control: Record<string, Control>; look: Look;
  shed: Shed; liters: number | null; place: number; calls: Partial<Record<ReviewId, Record<string, number>>>; bench: Bench; pick: number | null;
  /** This rocket has been loaded and counted down once, and drained. */ wet?: true;
}
export const openDev = (seed: number): Dev => ({ seed, closed: {}, faults: {}, sums: {}, idea: null, why: {}, sorted: {}, control: {}, look: 'dye', shed: openShed(), liters: null, place: 0, calls: {}, bench: openBench(), pick: null });
/** The next rocket off the same drawings: the design stays proven. Every new unit still has to be tried. */
export function nextDev(d: Dev, seed: number): Dev { const closed = { ...d.closed }, faults = { ...d.faults }, sums = { ...d.sums }; for (const k of ['trr', 'box', 'ten'] as const) { delete closed[k]; delete faults[k]; } delete sums.ten; return { ...d, seed: d.closed.engine ? seedLike(d.seed, seed) : d.seed, closed, faults, sums, calls: { ...d.calls, trr: {} }, bench: { ...d.bench, flyer: openBench().flyer }, pick: null, wet: undefined }; }
/** Another draw of ten engines, but the same weak spots in the design. */
const seedLike = (old: number, now: number): number => { const n = Math.abs(old) % 60; return Math.abs(now) - (Math.abs(now) % 60) + n; };
export const did = (d: Dev, k: Step): boolean => !!d.closed[k];
export const devFaults = (s: ProgramState): Fault[] => s.dev ? Object.values(s.dev.faults).flat() : [];

export function sumsOf(d: Dev, k: Step): Sum[] { return ({ concept: conceptSums, loads: loadSums, flaws: flawSums(d.look), pogo: pogoSums, box: boxSums, pdr: massSums, ten: tenSums(d.seed) } as Partial<Record<Step, Sum[]>>)[k] ?? []; }
const agreed = (d: Dev, k: Step): boolean => sumsOf(d, k).every((q) => q.id in (d.sums[k] ?? {}) && check(q, d.sums[k][q.id]).ok), say = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
export function lookWith(d: Dev, l: Look): void { d.look = l; if (d.sums.flaws) delete d.sums.flaws.lives; }

/** What someone who knows would say is still wrong with this step, or null. */
export function objection(d: Dev, k: Step): string | null {
  const sums = agreed(d, k) ? null : 'The sums do not all agree with ours yet.';
  switch (k) {
    case 'concept': if (d.idea !== 'pumps') return !d.idea ? 'Pick one.' : d.idea === 'squeeze' ? 'Work out how fast it can go. It is not enough.' : d.idea === 'solid' ? 'Look at the last push of that third motor. What is left of the satellite?' : 'Four things in it have never flown. For a first rocket that is not a plan, it is a hope.'; { const bad = (Object.keys(KILLER) as Idea[]).filter((i) => d.why[i] !== KILLER[i]).length; return sums ?? (bad ? `${say(bad, 'of the others is', 'of the others are')} turned down for the wrong reason, or for none.` : null); }
    case 'loads': { const bad = misSorted(d.sorted), blank = PUSHES.filter((p) => !d.sorted[p.id]).length; return blank ? `${say(blank, 'load is', 'loads are')} not sorted yet.` : bad.length ? `${say(bad.length, 'load is', 'loads are')} in the wrong pile. Think about when each one happens.` : sums; }
    case 'flaws': { const blank = RISKY.filter((r) => !d.control[r.id]).length, bad = RISKY.filter((r) => d.control[r.id] !== r.right).length; return blank ? `${say(blank, 'part has', 'parts have')} no plan yet.` : bad ? `${say(bad, 'plan does', 'plans do')} not fit ${bad === 1 ? 'its' : 'their'} part. What happens in the last second before it breaks?` : sums ?? (lives(LOOKS[d.look].finds) < 4 * STARTS ? `That check leaves too few starts. The rule is ${4 * STARTS}.` : null); }
    case 'engine': { const left = proofs(d.shed).filter((p) => !p.ok); return left.length ? `Still to show on this drawing: ${left[0].text[0].toLowerCase()}${left[0].text.slice(1)}.` : null; }
    case 'pogo': return rings(d.liters, d.place) ?? sums;
    case 'box': return boxOpen(d.bench) ?? sums;
    case 'ten': return sums ?? (d.pick === null ? 'Which engine would you take off?' : d.pick !== oddOne(d.seed) ? 'That one looks like its sisters. Read across all four numbers. Which engine is far from the others in more than one?' : null);
    default: { const mine = d.calls[k] ?? {}, blank = packet(k, d.seed).filter((l) => mine[l.id] === undefined).length, bad = misread2(k, d.seed, mine).length; return blank ? `${say(blank, 'line is', 'lines are')} not called yet.` : bad ? `Someone else read them too. ${say(bad, 'line is', 'lines are')} called wrongly.` : sums; }
  }
}
/** What this step has to wait for. */
export function before(s: ProgramState, k: Step): string | null {
  const o = s.office, d = s.dev; if (o.mode === 'open') return null; const need = ({ srr: ['concept'], pdr: ['loads'], cdr: ['pdr', 'flaws', 'engine', 'pogo'] } as Partial<Record<Step, Step[]>>)[k]?.find((q) => !did(d, q)); if (need) return `First: ${STEPS.find(([q]) => q === need)![1].toLowerCase()}.`;
  if (!['concept', 'srr'].includes(k) && !o.planned) return 'First the design book, the test plan and the build plan.'; if (k === 'engine' && s.parts.design.status !== 'ready') return 'There is no engine design to build from yet.'; if (k === 'cdr' && !(s.eng.released && s.eng.closed)) return 'The bracket and the interfaces are not done yet.'; return null;
}
/** Sign it off. In training it has to be right. In an open shop nobody asks, and what is wrong flies. */
export function sign(s: ProgramState, k: Step): string | null {
  const d = s.dev, no = objection(d, k), wait = before(s, k); if (wait) return wait; if (s.office.mode === 'train' && no) return no; d.closed[k] = true; delete d.faults[k];
  if (no) { const f: Fault[] = k === 'loads' ? [paperBreaks.loads] : k === 'flaws' ? [paperBreaks.flaws] : k === 'pogo' ? (rings(d.liters, d.place) ? [paperBreaks.pogo] : []) : k === 'box' ? boxFaults(d.bench, d.seed) : k === 'ten' ? (d.pick === oddOne(d.seed) ? [] : [tenFault]) : []; if (f.length) d.faults[k] = f; }
  if (k === 'engine') { const left = remaining(d.seed, d.shed.changes); if (left.length) d.faults.engine = left.map((w) => WEAK[w].fault); } return null;
}
/** Anything changed after signing takes the signature with it. */
export function reopen(d: Dev, k: Step): void { delete d.closed[k]; delete d.faults[k]; if (['loads', 'flaws', 'engine', 'pogo'].includes(k)) delete d.closed.cdr; }
/** For whoever is stuck. The paper steps are filled in, with the reasons to read. The two that are done by hand get the next move. Nothing is signed. */
export function showMe(d: Dev, k: Step): string {
  switch (k) {
    case 'concept': d.idea = 'pumps'; d.why = { ...KILLER }; return 'Picked, with a reason against each of the others. Each reason has a sum behind it.';
    case 'loads': d.sorted = Object.fromEntries(PUSHES.map((p) => [p.id, p.right])); return 'Sorted. Read why, beside each one.';
    case 'flaws': d.control = Object.fromEntries(RISKY.map((r) => [r.id, r.right])); lookWith(d, (['eye', 'dye', 'eddy'] as Look[]).find((l) => lives(LOOKS[l].finds) >= 4 * STARTS)!); return 'Filled in, with the cheapest check that leaves enough starts.';
    case 'pogo': d.liters = 0.3; d.place = 2; return 'A small can of gas right at the pump. Look where the line’s note went.';
    case 'ten': d.pick = oddOne(d.seed); return 'That one. Hotter and rougher than its sisters, for the same thrust.';
    case 'engine': return nextShot(d.shed);
    case 'box': { const t = soft2(d.seed); if (d.bench.twin.checked === false) return `Look at which test came last before it stopped. If it was “${TRIALS.find(([q]) => q === t)![1].toLowerCase()}”, change what that test breaks: ${({ glue: 'glue the tall parts', clamp: 'pad the crystal', joint: 'make the solder joints bigger', shield: 'shield the plug' })[FIX[t]]}.`; return `${boxOpen(d.bench) ?? 'Nothing. It is done.'}${d.bench.twin.checked === null ? ' Check it after every single test, so that you know which one did it.' : ''}`; }
    default: d.calls[k] = Object.fromEntries(packet(k, d.seed).map((l) => [l.id, l.right])); return 'Called. Read why, beside each one.';
  }
}
/** The next thing worth doing at the engine stand. It sets the dials, or changes the drawing. */
function nextShot(shed: Shed): string {
  const last = shed.runs.at(-1); if (last?.weak && last.design === shed.design && !shed.changes.includes(WEAK[last.weak].fix)) { change(shed, WEAK[last.weak].fix); return 'The drawing is changed to cure what that run showed. Nothing you ran before counts now. Build a new engine to it.'; }
  const e = mounted(shed); if (!e || e.dead) return 'Build an engine to this drawing.';
  const left = proofs(shed), open = (i: number) => !left[i].ok, set = (s: Partial<typeof NORMAL>, why: string) => { shed.at = { ...NORMAL, ...s }; return `The dials are set. ${why} Fire it.`; }, good = shed.runs.filter((r) => r.ok && r.design === shed.design);
  if (open(0)) { const [p, m] = [[90, 3.1], [90, 3.7], [110, 3.1], [110, 3.7]].find(([a, b]) => !good.some((r) => r.at.press === a && r.at.mix === b && r.ran >= 60))!; return set({ press: p, mix: m }, 'This is a corner you have not been to.'); }
  if (open(1)) return set({ press: 110, bomb: true, secs: 10 }, 'Ring it on purpose, where it is most likely to go on ringing.'); if (open(2)) return set({ inlet: 'low' }, 'The tank will be this low at the end of the flight.'); if (open(3)) return set({ starts: 3 }, 'Stage 2 lights more than once.');
  const own = good.filter((r) => r.engine === e.no).reduce((a, r) => a + r.ran, 0); if (own >= 500 && open(6)) return 'This one has its time in. Build another to the same drawing. One good engine may be luck.'; return left.every((p) => p.ok) ? 'Every line is shown. Sign it.' : set({ secs: 320 }, 'Now time. Things that wear only show when they are worn.');
}
/** Done by someone who does this for a living. */
export function settleStep(d: Dev, k: Step): void { d.closed[k] = true; delete d.faults[k]; }
/** A game saved before any of this was here: whoever is past a step is not sent back to it. */
export function catchUp(s: ProgramState): Dev {
  const d = openDev(s.seed), o = s.office, metal = (['s2Engine', 's1Engines', 's1Tank'] as PartId[]).some((p) => s.parts[p].status !== 'todo'); if (o.mode !== 'train') return d; const past: Step[] = [...(o.sized ? ['concept', 'srr'] as const : []), ...(o.planned && s.parts.design.status !== 'todo' ? ['loads', 'pdr'] as const : []), ...(metal ? ['flaws', 'engine', 'pogo', 'cdr'] as const : []), ...(s.stand.signed.engine?.ok ? ['trr'] as const : [])]; for (const k of past) d.closed[k] = true; if (s.onPad) { for (const [k] of STEPS) d.closed[k] = true; d.wet = true; } return d;
}
/** What training wants next. `where` is how far the program has come. */
export const NEEDED: Record<'idea' | 'start' | 'metal' | 'stand' | 'fly', Step[]> = { idea: ['concept', 'srr'], start: ['loads', 'pdr'], metal: ['flaws', 'engine', 'pogo', 'cdr'], stand: ['trr'], fly: ['box', 'ten'] };
export const owes = (s: ProgramState, where: keyof typeof NEEDED): Step | undefined => NEEDED[where].find((k) => !did(s.dev, k));
/** Flight metal that is not cut until the critical review. Pieces for test engines come before it. */
export const AFTER_CDR: PartId[] = ['s2Engine', 's1Engines', 's1Tank', 's2Tank'];
export const reviewOf = (k: Step): ReviewId | null => (['srr', 'pdr', 'cdr', 'trr'] as const).find((r) => r === k) ?? null;
export { review };
