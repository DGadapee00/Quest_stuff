import { PARTS, part, type PartId } from '../catalog';
import type { ProgramState } from '../program';
import { nextTest, type TestId } from '../stand';
import { FIRST } from '../shop';
import { TOPICS, WAITS, done, owed, type Topic } from '../eng';
import { AFTER_CDR, STEPS, before, did, owes, type Step } from '../dev';
import { NEEDS } from './evidence';
import { SIGN_ON, WALK, type Quiz } from './lessons';
import { FIRST_DRAFT, SHORTEST, TASKS, holdUps, plan, task } from './schedule';
import { SUMS, check, type Verdict } from './sizing';
import { blameLine, person, seatOf, staffed, theirs, waitingOnYou, type Ask, type Seat, type Team } from './team';
export * from './drills'; export * from './evidence'; export * from './lessons'; export * from './schedule'; export * from './sizing'; export * from './team';

/**
 * The program office: everything that has to happen before metal is cut, and before a rocket leaves the building.
 * In training nothing opens out of order. In an open shop nobody asks.
 */
export type Mode = 'new' | 'train' | 'open';
export interface Office {
  mode: Mode; /** Stops of the walk answered. */ walk: number;
  /** The two small jobs that come before any paper: 1 when the bar is cut, 2 when the sample is broken. */ first?: number; /** What that sample gave way at, and broke at, MPa. */ own?: [yields: number, breaks: number];
  /** What you wrote in the design book, and what the review said. */ sums: Record<string, number>; marked: Record<string, Verdict>; sized: boolean;
  /** Which test will show each requirement. */ proof: Record<string, string>; matched: boolean;
  order: string[]; planned: boolean; critical: string[]; plan: string;
  signed: Partial<Record<PartId, true>>; /** Wrong answers so far, for the record. */ missed: number;
  /** What every test on every part last read. */ ledger: Partial<Record<PartId, Record<string, string>>>;
  /** The readiness review: proven, or a risk you took by name. */ ready: Record<string, 'proven' | 'risk'>;
  /** Seats filled by specialists. Absent when you do it all. */ team?: Team; /** Numbers you gave them. */ told?: Record<string, number>; /** Why they are asking again. */ back?: Record<string, string>;
}
export const openOffice = (mode: Mode = 'open'): Office => ({ mode, walk: 0, sums: {}, marked: {}, sized: false, proof: {}, matched: false, order: [...FIRST_DRAFT], planned: false, critical: [], plan: '', signed: {}, missed: 0, ledger: {}, ready: {} });
/** How many of the first two jobs are behind you. Once you are on the walk nobody sends you back. */
export const hands = (o: Office): number => o.walk ? 2 : o.first ?? 0;
/** A new rocket: what you know stays, the evidence does not. */
export const settle = (o: Office): Office => ({ ...o, ledger: {}, ready: {}, ...(o.team ? { team: Object.fromEntries(Object.keys(o.team).map((k) => [k, { duty: null }])) } : {}) });

/** Why this may not go ahead yet. `crew` skips your own sign-on: they have theirs. */
export function gate(s: ProgramState, what: PartId | 'flight', crew = false): string | null {
  const o = s.office; if (!crew && what !== 'flight' && theirs(o, what)) return `${person(seatOf(what)).name} has this one. To do it yourself, take the seat back on the Team page.`;
  if (o.mode === 'open') return null;
  if (what === 'flight' && s.inquiry?.state === 'open') return 'The last failure is still open. The board wants to know what happened before anything else flies.';
  if (what === 'flight') { const left = NEEDS.filter((n) => !o.ready[n.id]).length; if (left) return `The readiness review is open. ${left} ${left === 1 ? 'requirement is' : 'requirements are'} not signed.`; const t = owed(s, true), d = owes(s, 'fly'); if (d) return `Not finished in development: ${stepName(d)}.`; return t ? `Not finished in the engineering office: ${TOPICS.find(([k]) => k === t)![1].toLowerCase()}.` : null; }
  if (hands(o) < 2) return 'Start smaller: cut a bar of the tank metal, and break a sample of it.';
  if (o.walk < WALK.length) return 'Walk the building first, so you know where this fits.';
  const idea = owes(s, 'idea'); if (idea) return idea === 'concept' ? 'Nobody has decided which rocket to build. Compare them first.' : 'The requirements have not been through their review.';
  if (!o.sized) return 'The design book is not approved. Nobody knows yet what this has to be.';
  if (what === 'design' && o.matched && o.planned) { const d = owes(s, 'start'); if (d) return `First, in development: ${stepName(d)}.`; }
  if (what !== 'design') { if (!o.matched) return 'There is no test plan. Decide how you will prove each requirement first.'; if (!o.planned) return 'The build plan is not approved.'; if (s.parts.design.status !== 'ready' && TASKS.some((t) => t.parts?.includes(what) && t.after.includes('design'))) return 'This comes from the engine design, and that is not signed off.'; }
  { const d = owes(s, 'start') ?? (AFTER_CDR.includes(what) ? owes(s, 'metal') : undefined); if (d) return `First, in development: ${stepName(d)}.${AFTER_CDR.includes(what) ? ' No flight metal is cut before the critical review.' : ''}`; }
  const paper = WAITS[what]; if (paper && !done(s.eng, paper)) return 'It hangs from a bracket that nobody has drawn yet.';
  if (!crew && SIGN_ON[what] && !o.signed[what]) return 'You are not signed on for this work yet.';
  return null;
}

export const board = {
  /** Hand the design book to the review. */
  size(o: Office): boolean { for (const s of SUMS) o.marked[s.id] = s.id in o.sums ? check(s, o.sums[s.id]) : { ok: false, says: 'Blank.' }; for (const s of SUMS) { const why = !o.marked[s.id].ok && blameLine(o, s.id); if (why) o.marked[s.id] = { ok: false, says: why }; } o.sized = SUMS.every((s) => o.marked[s.id].ok); return o.sized; },
  match(o: Office): string | null { const blank = NEEDS.filter((n) => !o.proof[n.id]).length; if (blank) return `${blank} ${blank === 1 ? 'line is' : 'lines are'} blank.`; const bad = NEEDS.filter((n) => o.proof[n.id] !== n.best); o.matched = !bad.length; return bad.length ? `${bad.length} of these tests would pass a bad part. First one: “${bad[0].says}.”` : null; },
  /** The review looks at the order of work. It names one problem at a time, as reviews do. */
  schedule(o: Office): string | null {
    const p = plan(o.order), stuck = p.stuck.map(task); if (stuck.length) { const t = stuck.find((x) => x.after.some((a) => stuck.some((y) => y.id === a && y.crew === x.crew && o.order.indexOf(a) > o.order.indexOf(x.id)))) ?? stuck[0], a = t.after.find((x) => p.stuck.includes(x)) ?? t.after[0]; return a ? `“${t.name}” is planned before “${task(a).name}”. ${t.why}` : `“${t.name}” never gets its turn.`; }
    if (p.weeks > SHORTEST) return `It works, but takes ${p.weeks} weeks. The customer’s date leaves ${SHORTEST}. Someone is waiting who need not be.`;
    const right = new Set(holdUps(o.order)); if (o.critical.length !== right.size || o.critical.some((c) => !right.has(c))) return !o.critical.length ? 'The order is good. Now mark the critical path: the jobs where one lost week is a week lost for everyone. Press a bar to see what a lost week does.' : `That is not the critical path. ${o.critical.some((c) => !right.has(c)) ? `“${task(o.critical.find((c) => !right.has(c))!).name}” has slack: it can slip a week and nobody waits.` : `${right.size - o.critical.length} more ${right.size - o.critical.length === 1 ? 'job holds' : 'jobs hold'} everyone up. Follow the bars back from the last one. Whatever ended just as it began is next.`}`;
    o.planned = true; return null;
  },
  /** What the evidence for one requirement is, right now. */
  shown(s: ProgramState, id: string): string | null { const n = NEEDS.find((q) => q.id === id)!, from = s.office.ledger[n.part]; return from?.[s.office.proof[id] ?? n.best] ?? null; },
  sign(s: ProgramState, id: string, how: 'proven' | 'risk'): boolean { if (how === 'proven' && !board.shown(s, id)) return false; s.office.ready[id] = how; return true; },
};
/** The right answer first in the data, shuffled on the screen, and differently each time you come back. */
export const shuffled = (q: Quiz, salt: number): { text: string; right: boolean }[] => q.a.map((text, i) => ({ text, right: i === 0, at: Math.sin((i + 1) * 97.3 + q.q.length * 13.7 + salt * 31.9) })).sort((a, b) => a.at - b.at).map(({ text, right }) => ({ text, right }));

export type Go = { place: 'office'; page: 'home' | 'team' | 'walk' | 'sums' | 'proof' | 'plan' | 'ready' } | { place: 'part'; id: PartId } | { place: 'stand'; test: string } | { place: 'eng'; topic: Topic } | { place: 'dev'; step: Step } | { place: 'hangar' } | { place: 'pad' } | { place: 'inquiry' } | { place: 'board'; id: PartId } | { place: 'sign'; id: PartId } | { place: 'rig'; kind: 'saw' | 'puller' };
const DESK: Record<Topic, Seat> = { part: 'structures', joints: 'systems', code: 'avionics', range: 'systems' }, SIGNED = Object.fromEntries(PARTS.map((p) => [p.id, true])) as Partial<Record<PartId, true>>;
const STAND: Record<TestId, Seat> = { igniter: 'propulsion', turbine: 'propulsion', oxpump: 'propulsion', fuelpump: 'propulsion', powerpack: 'propulsion', engine: 'propulsion', tank: 'structures', stage: 'systems' };
const WORKS: Record<Step, Seat> = { concept: 'systems', srr: 'systems', loads: 'structures', pdr: 'systems', flaws: 'structures', engine: 'propulsion', pogo: 'fluids', cdr: 'systems', trr: 'systems', box: 'avionics', ten: 'propulsion' };
export { DESK as TOPIC_SEAT, STAND as TEST_SEAT, WORKS as STEP_SEAT };
const stepName = (k: Step): string => STEPS.find(([q]) => q === k)![1].toLowerCase();
const TODO: Record<Step, string> = { concept: 'Four rockets could do this job. Pick one, and say what is wrong with the others.', srr: 'Read the requirements, and find the ones nobody could check.', loads: 'Work out what the sky does to it.', pdr: 'Hold the preliminary design review.', flaws: 'Work out how big a crack may live in it.', engine: 'Build an engine to break, and find what is wrong with the design.', pogo: 'Keep the pipes and the body from shaking each other.', cdr: 'Hold the critical design review. After it, flight metal is cut.', trr: 'Hold the test readiness review before the engine goes on the stand.', box: 'Shake, shock and bake the flight computer’s twin.', ten: 'Look over the ten engines that will fly.' };
/** The development work that is yours to do now, or the seat it waits for. */
const dev = (s: ProgramState, where: Parameters<typeof owes>[1]): { text: string; go: Go } | null => { const k = owes(s, where); return !k ? null : staffed(s.office, WORKS[k]) ? idle : { text: TODO[k], go: { place: 'dev', step: k } }; };
/** Runs that need the readiness review first: whole engines, and the whole stage. */ export const WANTS_TRR: TestId[] = ['engine', 'stage'];
const idle: { text: string; go: Go } = { text: 'Your part is done for now. See how the others are getting on.', go: { place: 'office', page: 'team' } }, asks = (q: Ask): { text: string; go: Go } => ({ text: `${person(q.from).name} needs a number from you before they can go on.`, go: { place: 'office', page: 'team' } });
const PAPER: Record<Topic, string> = { part: 'Draw the bracket that holds the oxygen line, and prove it on paper.', joints: 'Read both sides of every joint before anyone cuts metal.', code: 'Test the flight code until nothing breaks it, then load it.', range: 'Find a safe path out to sea, and get the licence.' };
/** What a new person should do next, and why it is next. */
export function next(s: ProgramState): { text: string; go: Go } {
  const o = s.office, st = (id: PartId) => s.parts[id].status, name = (id: PartId) => part(id).name.toLowerCase();
  if (s.onPad && o.mode === 'train' && !s.dev.wet) return { text: 'Rehearse. Load it, count it down, and stop before the engines light. Leave the arm across and the termination system safe.', go: { place: 'pad' } };
  if (s.onPad) return { text: 'The rocket is on the pad. Load it, count it down, launch it.', go: { place: 'pad' } };
  if (o.mode === 'new') return { text: 'Read the customer’s letter in the program office.', go: { place: 'office', page: 'home' } };
  if (s.inquiry?.state === 'open') return { text: 'Find out what broke. The recordings and the pieces are in the investigation room.', go: { place: 'inquiry' } };
  if (o.mode === 'train') {
    if (hands(o) < 1) return { text: 'Make something first. Cut a bar of the tank metal on the band saw.', go: { place: 'rig', kind: 'saw' } };
    if (hands(o) < 2) return { text: 'Now see how strong it is. Pull a sample of it until it breaks.', go: { place: 'rig', kind: 'puller' } };
    if (o.walk < WALK.length) return { text: `Walk the building. Next stop: ${WALK[o.walk].title.toLowerCase()}.`, go: { place: 'office', page: 'walk' } };
    const first = dev(s, 'idea'); if (first) return first;
    if (!o.sized) return { text: o.team ? 'Work your lines of the design book. The others fill in theirs.' : 'Work the design book: can this rocket do the job at all?', go: { place: 'office', page: 'sums' } };
    const q = waitingOnYou(o)[0]; if (q) return asks(q);
    if (staffed(o, 'systems') && !(o.matched && o.planned)) return idle;
    if (!o.matched) return { text: 'Decide how you will prove each requirement.', go: { place: 'office', page: 'proof' } };
    if (!o.planned) return { text: 'Put the work in an order that can happen, and find what sets the date.', go: { place: 'office', page: 'plan' } };
  }
  const q = waitingOnYou(o)[0]; if (q) return asks(q);
  if (o.mode === 'train') { const t = owed(s, false), d = dev(s, 'start'); if (d && d !== idle) return d; if (t && !staffed(o, DESK[t])) return { text: PAPER[t], go: { place: 'eng', topic: t } }; }
  const look = PARTS.find((p) => st(p.id) === 'inspect'); if (look) return { text: `Inspect the ${name(look.id)}. Nothing moves on until you sign.`, go: { place: 'board', id: look.id } };
  if (o.mode === 'train' && st('design') === 'ready') { const d = dev(s, 'metal'); if (d && d !== idle && !before(s, (d.go as { step: Step }).step)) return d; }
  if (o.mode === 'train') { /* the review itself must not hide the run it is for */ const t = nextTest({ ...s, dev: { ...s.dev, closed: { ...s.dev.closed, trr: true } } }, (id) => !staffed(o, STAND[id])); if (t && WANTS_TRR.includes(t.id)) { const d = dev(s, 'stand'); if (d) return d; } if (t) return { text: `Take it out to the test stand: ${t.name.toLowerCase()}.`, go: { place: 'stand', test: t.id } }; }
  // The order the plan puts them in, with every part's own needs first.
  const parts = plan(o.planned ? o.order : TASKS.map((t) => t.id)).bars.sort((a, b) => a.from - b.from).flatMap((b) => task(b.id).parts ?? []), todo = parts.find((id) => (!o.team || (!theirs(o, id) && !gate({ ...s, office: { ...o, signed: SIGNED } }, id) && !(FIRST[id] ?? []).some((n) => st(n) !== 'ready'))) && ['todo', 'rework', 'making'].includes(st(id)) && !(st(id) === 'making' && s.parts[id].maker !== 'You') && (part(id).byHand || !s.robots.some((r) => r.job?.part === id)));
  const fit = PARTS.find((p) => !p.sub && st(p.id) === 'ready' && p.needs.every((n) => st(n) === 'installed'));
  if (todo && !part(todo).byHand) return { text: `Give the ${name(todo)} to the crew.`, go: { place: 'board', id: todo } };
  if (todo) { const no = o.mode === 'train' && !o.signed[todo] && SIGN_ON[todo]; return no ? { text: `Sign on for the ${name(todo)}, then make it.`, go: { place: 'sign', id: todo } } : { text: `${st(todo) === 'todo' ? 'Make' : 'Finish'} the ${name(todo)}.`, go: { place: 'part', id: todo } }; }
  if (fit && !staffed(o, 'systems')) return { text: `Bring the ${name(fit.id)} to the rocket and fit it.`, go: { place: 'hangar' } };
  if (o.team && PARTS.some((p) => !p.sub && st(p.id) !== 'installed')) return idle;
  if (PARTS.some((p) => !p.sub && st(p.id) !== 'installed')) return { text: 'The crew is busy. Look over what they are doing.', go: { place: 'hangar' } };
  if (o.mode === 'train') { const t = owed(s, true), d = dev(s, 'fly'); if (d) return d; if (t && staffed(o, DESK[t])) return idle; if (t) return { text: PAPER[t], go: { place: 'eng', topic: t } }; }
  if (gate(s, 'flight')) return { text: 'Hold the readiness review. Every requirement needs evidence, or a name.', go: { place: 'office', page: 'ready' } };
  return { text: 'Roll out to the pad.', go: { place: 'hangar' } };
}
