import { PARTS, part, type PartId } from '../catalog';
import type { ProgramState } from '../program';
import { nextTest } from '../stand';
import { TOPICS, WAITS, done, owed, type Topic } from '../eng';
import { NEEDS } from './evidence';
import { SIGN_ON, WALK, type Quiz } from './lessons';
import { FIRST_DRAFT, SHORTEST, TASKS, plan, task } from './schedule';
import { SUMS, check, type Verdict } from './sizing';
export * from './drills'; export * from './evidence'; export * from './lessons'; export * from './schedule'; export * from './sizing';

/**
 * The program office: everything that has to happen before metal is cut, and before a rocket leaves the building.
 * In training nothing opens out of order. In an open shop nobody asks.
 */
export type Mode = 'new' | 'train' | 'open';
export interface Office {
  mode: Mode; /** Stops of the walk answered. */ walk: number;
  /** What you wrote in the design book, and what the review said. */ sums: Record<string, number>; marked: Record<string, Verdict>; sized: boolean;
  /** Which test will show each requirement. */ proof: Record<string, string>; matched: boolean;
  order: string[]; planned: boolean; critical: string[]; plan: string;
  signed: Partial<Record<PartId, true>>; /** Wrong answers so far, for the record. */ missed: number;
  /** What every test on every part last read. */ ledger: Partial<Record<PartId, Record<string, string>>>;
  /** The readiness review: proven, or a risk you took by name. */ ready: Record<string, 'proven' | 'risk'>;
}
export const openOffice = (mode: Mode = 'open'): Office => ({ mode, walk: 0, sums: {}, marked: {}, sized: false, proof: {}, matched: false, order: [...FIRST_DRAFT], planned: false, critical: [], plan: '', signed: {}, missed: 0, ledger: {}, ready: {} });
/** A new rocket: what you know stays, the evidence does not. */
export const settle = (o: Office): Office => ({ ...o, ledger: {}, ready: {} });

/** Why this may not go ahead yet. `crew` skips your own sign-on: they have theirs. */
export function gate(s: ProgramState, what: PartId | 'flight', crew = false): string | null {
  const o = s.office; if (o.mode === 'open') return null;
  if (what === 'flight' && s.inquiry?.state === 'open') return 'The last failure is still open. The board wants to know what happened before anything else flies.';
  if (what === 'flight') { const left = NEEDS.filter((n) => !o.ready[n.id]).length; if (left) return `The readiness review is open. ${left} ${left === 1 ? 'requirement is' : 'requirements are'} not signed.`; const t = owed(s, true); return t ? `Not finished in the engineering office: ${TOPICS.find(([k]) => k === t)![1].toLowerCase()}.` : null; }
  if (o.walk < WALK.length) return 'Walk the building first, so you know where this fits.';
  if (!o.sized) return 'The design book is not approved. Nobody knows yet what this has to be.';
  if (what !== 'design') { if (!o.matched) return 'There is no test plan. Decide how you will prove each requirement first.'; if (!o.planned) return 'The build plan is not approved.'; if (s.parts.design.status !== 'ready' && TASKS.some((t) => t.parts?.includes(what) && t.after.includes('design'))) return 'This comes from the engine design, and that is not signed off.'; }
  const paper = WAITS[what]; if (paper && !done(s.eng, paper)) return 'It hangs from a bracket that nobody has drawn yet.';
  if (!crew && SIGN_ON[what] && !o.signed[what]) return 'You are not signed on for this work yet.';
  return null;
}

export const board = {
  /** Hand the design book to the review. */
  size(o: Office): boolean { for (const s of SUMS) o.marked[s.id] = s.id in o.sums ? check(s, o.sums[s.id]) : { ok: false, says: 'Blank.' }; o.sized = SUMS.every((s) => o.marked[s.id].ok); return o.sized; },
  match(o: Office): string | null { const blank = NEEDS.filter((n) => !o.proof[n.id]).length; if (blank) return `${blank} ${blank === 1 ? 'line is' : 'lines are'} blank.`; const bad = NEEDS.filter((n) => o.proof[n.id] !== n.best); o.matched = !bad.length; return bad.length ? `${bad.length} of these tests would pass a bad part. First one: “${bad[0].says}.”` : null; },
  /** The review looks at the order of work. It names one problem at a time, as reviews do. */
  schedule(o: Office): string | null {
    const p = plan(o.order), stuck = p.stuck.map(task); if (stuck.length) { const t = stuck.find((x) => x.after.some((a) => stuck.some((y) => y.id === a && y.crew === x.crew && o.order.indexOf(a) > o.order.indexOf(x.id)))) ?? stuck[0], a = t.after.find((x) => p.stuck.includes(x)) ?? t.after[0]; return a ? `“${t.name}” is planned before “${task(a).name}”. ${t.why}` : `“${t.name}” never gets its turn.`; }
    if (p.weeks > SHORTEST) return `It works, but takes ${p.weeks} weeks. The customer’s date leaves ${SHORTEST}. Someone is waiting who need not be.`;
    const right = new Set(p.critical); if (o.critical.length !== right.size || o.critical.some((c) => !right.has(c))) return !o.critical.length ? 'The order is good. Now mark the critical path: the chain of jobs where one lost week is a week lost for everyone.' : `That is not the critical path. ${o.critical.some((c) => !right.has(c)) ? `“${task(o.critical.find((c) => !right.has(c))!).name}” has slack.` : 'The chain has a gap in it.'}`;
    o.planned = true; return null;
  },
  /** What the evidence for one requirement is, right now. */
  shown(s: ProgramState, id: string): string | null { const n = NEEDS.find((q) => q.id === id)!, from = s.office.ledger[n.part]; return from?.[s.office.proof[id] ?? n.best] ?? null; },
  sign(s: ProgramState, id: string, how: 'proven' | 'risk'): boolean { if (how === 'proven' && !board.shown(s, id)) return false; s.office.ready[id] = how; return true; },
};
/** The right answer first in the data, shuffled on the screen, and differently each time you come back. */
export const shuffled = (q: Quiz, salt: number): { text: string; right: boolean }[] => q.a.map((text, i) => ({ text, right: i === 0, at: Math.sin((i + 1) * 97.3 + q.q.length * 13.7 + salt * 31.9) })).sort((a, b) => a.at - b.at).map(({ text, right }) => ({ text, right }));

export type Go = { place: 'office'; page: 'home' | 'walk' | 'sums' | 'proof' | 'plan' | 'ready' } | { place: 'part'; id: PartId } | { place: 'stand'; test: string } | { place: 'eng'; topic: Topic } | { place: 'hangar' } | { place: 'pad' } | { place: 'inquiry' } | { place: 'board'; id: PartId } | { place: 'sign'; id: PartId };
const PAPER: Record<Topic, string> = { part: 'Draw the bracket that holds the oxygen line, and prove it on paper.', joints: 'Read both sides of every joint before anyone cuts metal.', code: 'Test the flight code until nothing breaks it, then load it.', range: 'Find a safe path out to sea, and get the licence.' };
/** What a new person should do next, and why it is next. */
export function next(s: ProgramState): { text: string; go: Go } {
  const o = s.office, st = (id: PartId) => s.parts[id].status, name = (id: PartId) => part(id).name.toLowerCase();
  if (s.onPad) return { text: 'The rocket is on the pad. Load it, count it down, launch it.', go: { place: 'pad' } };
  if (o.mode === 'new') return { text: 'Read the customer’s letter in the program office.', go: { place: 'office', page: 'home' } };
  if (s.inquiry?.state === 'open') return { text: 'Find out what broke. The recordings and the pieces are in the investigation room.', go: { place: 'inquiry' } };
  if (o.mode === 'train') {
    if (o.walk < WALK.length) return { text: `Walk the building. Next stop: ${WALK[o.walk].title.toLowerCase()}.`, go: { place: 'office', page: 'walk' } };
    if (!o.sized) return { text: 'Work the design book: can this rocket do the job at all?', go: { place: 'office', page: 'sums' } };
    if (!o.matched) return { text: 'Decide how you will prove each requirement.', go: { place: 'office', page: 'proof' } };
    if (!o.planned) return { text: 'Put the work in an order that can happen, and find what sets the date.', go: { place: 'office', page: 'plan' } };
  }
  if (o.mode === 'train') { const t = owed(s, false); if (t) return { text: PAPER[t], go: { place: 'eng', topic: t } }; }
  const look = PARTS.find((p) => st(p.id) === 'inspect'); if (look) return { text: `Inspect the ${name(look.id)}. Nothing moves on until you sign.`, go: { place: 'board', id: look.id } };
  if (o.mode === 'train') { const t = nextTest(s); if (t) return { text: `Take it out to the test stand: ${t.name.toLowerCase()}.`, go: { place: 'stand', test: t.id } }; }
  // The order the plan puts them in, with every part's own needs first.
  const parts = plan(o.planned ? o.order : TASKS.map((t) => t.id)).bars.sort((a, b) => a.from - b.from).flatMap((b) => task(b.id).parts ?? []), todo = parts.find((id) => ['todo', 'rework', 'making'].includes(st(id)) && !(st(id) === 'making' && s.parts[id].maker !== 'You') && (part(id).byHand || !s.robots.some((r) => r.job?.part === id)));
  const fit = PARTS.find((p) => !p.sub && st(p.id) === 'ready' && p.needs.every((n) => st(n) === 'installed'));
  if (todo && !part(todo).byHand) return { text: `Give the ${name(todo)} to the crew.`, go: { place: 'board', id: todo } };
  if (todo) { const no = o.mode === 'train' && !o.signed[todo] && SIGN_ON[todo]; return no ? { text: `Sign on for the ${name(todo)}, then make it.`, go: { place: 'sign', id: todo } } : { text: `${st(todo) === 'todo' ? 'Make' : 'Finish'} the ${name(todo)}.`, go: { place: 'part', id: todo } }; }
  if (fit) return { text: `Bring the ${name(fit.id)} to the rocket and fit it.`, go: { place: 'hangar' } };
  if (PARTS.some((p) => !p.sub && st(p.id) !== 'installed')) return { text: 'The crew is busy. Look over what they are doing.', go: { place: 'hangar' } };
  if (o.mode === 'train') { const t = owed(s, true); if (t) return { text: PAPER[t], go: { place: 'eng', topic: t } }; }
  if (gate(s, 'flight')) return { text: 'Hold the readiness review. Every requirement needs evidence, or a name.', go: { place: 'office', page: 'ready' } };
  return { text: 'Roll out to the pad.', go: { place: 'hangar' } };
}
