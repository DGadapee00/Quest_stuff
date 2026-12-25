import { PARTS, SECONDS_PER_HOUR, part, type PartId, type PartSpec } from './catalog';
import { TORQUE } from './joint';
import type { Program, ProgramState } from './program';
import { FIRST, isRecipe } from './shop';
import { DESIGN } from './shop/design';
import { LINE, NEEDS, PEOPLE, SUMS, TASKS, TEST_SEAT, STEP_SEAT, TOPIC_SEAT, WALK, ask, board, builtWrong, check, fillBook, gate, holdUps, person, seatOf, staffed, theirs, waitingOnYou, type Duty, type Seat } from './office';
import { TOPICS, done } from './eng';
import { STEPS, before, did, settleStep, type Step } from './dev';
import { ARTICLES, article, flaws, waits, type TestId } from './stand';

/** The specialists at work: what each does next, how long it takes, and what they hand over. */
/** An engine design that works. The one in the design book. */
const PAPER = Object.assign({}, ...Object.values(DESIGN)) as Record<string, number>;
/** Thousands, for a second pair of eyes. */ export const LOOK_FEE = 15;
const QUICK = 0.55, FIT = 8, TEST = 16, DESK = 20, REMAKE = 0.3;

/** What this seat can do now, best first. */
export function nextDuty(s: ProgramState, seat: Seat): Duty | null {
  const o = s.office, D = (id: string, name: string, total: number): Duty => ({ id, name, t: 0, total }); if (s.onPad) return null;
  // Development goes in its own order, and only while someone is asking for it.
  const step = o.mode === 'train' && o.walk >= WALK.length ? STEPS.find(([k]) => !did(s.dev, k)) : undefined, due = o.mode === 'train' && o.walk >= WALK.length ? STEPS.find(([k]) => STEP_SEAT[k] === seat && !did(s.dev, k) && !before(s, k) && (k !== 'trr' || did(s.dev, 'cdr'))) : undefined;
  if (due && (step?.[0] === due[0] || o.planned)) return D(`step:${due[0]}`, due[1].toLowerCase(), DESK); if (o.mode === 'train' && !o.sized) return null;
  if (seat === 'systems' && o.mode === 'train') { if (!o.matched) return D('page:proof', 'the test plan', DESK); if (!o.planned) return D('page:plan', 'the build plan', DESK); }
  const t = TOPICS.find(([k]) => TOPIC_SEAT[k] === seat && !done(s.eng, k)); if (t) return D(`topic:${t[0]}`, t[1].toLowerCase(), DESK);
  const test = ARTICLES.find((a) => TEST_SEAT[a.id] === seat && !s.stand.signed[a.id]?.ok && !waits(s, a)); if (test) return D(`test:${test.id}`, `the test: ${test.short.toLowerCase()}`, TEST);
  const owed = new Set(waitingOnYou(o).map((a) => a.part)), st = (id: PartId) => s.parts[id].status;
  const make = PARTS.find((p) => seatOf(p.id) === seat && ['todo', 'rework'].includes(st(p.id)) && !owed.has(p.id) && !gate(s, p.id, true) && !(FIRST[p.id] ?? []).some((n) => st(n) !== 'ready')); if (make) return D(`make:${make.id}`, `the ${make.name.toLowerCase()}`, make.hours * SECONDS_PER_HOUR * QUICK);
  const fit = seat === 'systems' && PARTS.find((p) => !p.sub && st(p.id) === 'ready' && p.needs.every((n) => st(n) === 'installed')); return fit ? D(`fit:${fit.id}`, `fitting the ${fit.name.toLowerCase()}`, FIT) : null;
}
/** Sizes well inside the drawing. They have done this before. */
const sizes = (p: PartSpec, luck: () => number): Record<string, number> => Object.fromEntries(p.features.map((f) => [f.id, f.max !== undefined ? f.max * (0.3 + 0.35 * luck()) : f.nominal + (f.tol ?? 0) * (luck() - 0.5)]));

export function made(p: Program, id: PartId, by: string, luck: () => number): void {
  const x = p.get(id), measured = sizes(part(id), luck), faults = builtWrong(p.state.office, id).map((a) => a.fault), paper = id === 'design' || (FIRST[id] ?? []).length ? { ...PAPER } : {};
  p.pay(part(id).price * (x.status === 'rework' ? 0.2 : 1), 'build'); delete p.state.moved[id]; Object.assign(x, { status: 'ready', maker: by, measured, waived: false, faults, carry: paper }); x.history.push(`Made and signed by ${by}`);
  if (isRecipe(id)) { p.state.taught[id] = { measured, faults, carry: paper }; delete p.state.work[id]; } const book: Record<string, string> = p.state.office.ledger[id] = {}; for (const n of NEEDS) if (n.part === id && !n.best.startsWith('stand:')) book[n.best] = `Done by ${by}. It met the drawing.`;
}
/** A run by a specialist. It finds what is wrong with the hardware, the expensive way. */
function tested(p: Program, id: TestId, by: string): void {
  const s = p.state, a = article(id), bad = flaws(s, a); p.pay(a.fee, 'test'); s.stand.runs++;
  if (!bad.length) { const says = `Run and signed by ${by}. It met the requirement.`; s.stand.signed[id] = { ok: true, says }; (s.office.ledger[id === 'stage' ? 's1Engines' : a.parts[0]] ??= {})[`stand:${id}`] = says; p.onNews(`${by}: ${a.short.toLowerCase()} passed on the stand.`); return; }
  const f = bad[0], mine = builtWrong(s.office, f.part), x = p.get(f.part); if (x.status === 'installed') p.pull(f.part); p.pay(part(f.part).price, 'lost'); p.dropped(f.part); x.history[x.history.length - 1] = `Lost on the test stand`; delete s.office.ledger[f.part];
  for (const q of mine) { delete s.office.told![q.id]; (s.office.back ??= {})[q.id] = `The ${part(f.part).name.toLowerCase()} failed on the stand. ${q.fault.why}. Give me the number again.`; }
  p.onNews(`${by}: we lost the ${part(f.part).name.toLowerCase()} on the stand. ${mine.length ? 'It was built to a number you gave us.' : f.head}.`, true);
}
function finish(p: Program, seat: Seat, d: Duty, luck: () => number): void {
  const [kind, id] = d.id.split(':'), by = person(seat).name, s = p.state, o = s.office;
  if (kind === 'make') { made(p, id as PartId, by, luck); p.onNews(`${by} finished the ${part(id as PartId).name.toLowerCase()} and signed for it.`); }
  else if (kind === 'fit') { if (p.install(id as PartId, by)) { if (id === 'loxFlange') s.bolts = s.bolts.map(() => TORQUE.target); p.onNews(`${by} fitted the ${part(id as PartId).name.toLowerCase()}.`); } }
  else if (kind === 'test') tested(p, id as TestId, by);
  else if (kind === 'page') { if (id === 'proof') { for (const n of NEEDS) o.proof[n.id] = n.best; board.match(o); } else { o.order = TASKS.map((t) => t.id); o.critical = holdUps(o.order); board.schedule(o); } p.onNews(`${by} finished ${d.name}.`); }
  else if (kind === 'step') { settleStep(s.dev, id as Step); p.onNews(`${by} finished: ${d.name}.`); }
  else { const e = s.eng; if (id === 'part') e.released = { draw: { ...e.draw }, fault: null }; else if (id === 'joints') e.closed = { faults: [] }; else if (id === 'code') e.loaded = { faults: [] }; else e.licence = { plan: { ...e.plan }, all: 0, faults: [] }; p.onNews(`${by} finished: ${d.name}.`); }
}
/** Still worth doing? You may have taken the seat, or pulled the part. */
const stands = (s: ProgramState, d: Duty): boolean => { const [kind, id] = d.id.split(':'), st = s.parts[id as PartId]?.status; return kind === 'make' ? st === 'todo' || st === 'rework' : kind === 'fit' ? st === 'ready' && part(id as PartId).needs.every((n) => s.parts[n].status === 'installed') : kind === 'test' ? !waits(s, article(id as TestId)) : true; };

export function workTeam(p: Program, dt: number, luck: () => number): void {
  const s = p.state, o = s.office, team = o.team; if (!team || o.mode === 'new') return; fillBook(o);
  // With nobody but specialists in the book, nobody has to be asked to hand it in.
  if (!o.sized && PEOPLE.every((q) => staffed(o, q.seat) || !SUMS.some((l) => LINE[l.id] === q.seat)) && SUMS.every((l) => l.id in o.sums)) board.size(o);
  for (const { seat } of PEOPLE) { const at = team[seat]; if (!at) continue; if (at.duty && !stands(s, at.duty)) at.duty = null; if (!at.duty) at.duty = p.broke ? null : nextDuty(s, seat); if (!at.duty) continue; at.duty.t += dt; if (at.duty.t >= at.duty.total) { const d = at.duty; at.duty = null; finish(p, seat, d, luck); } }
  for (const n of NEEDS) if (theirs(o, n.part) && o.ready[n.id] !== 'proven' && board.shown(s, n.id)) o.ready[n.id] = 'proven';
}

// ---- between you and them
/** Fill a seat, or take it back. What was half done is started again. */
export function seat(s: ProgramState, who: Seat, them: boolean): void {
  const team = s.office.team ??= {}; if (them === !!team[who]) return; if (them) team[who] = { duty: null }; else delete team[who];
  if (them) for (const p of PARTS) if (seatOf(p.id) === who) { const x = s.parts[p.id]; if (x.status === 'making' && x.maker === 'You') { x.status = 'todo'; x.maker = ''; } for (const r of s.robots) if (r.job?.part === p.id && r.job.kind !== 'install') { r.job = null; r.order = null; x.status = 'todo'; } if (x.status === 'inspect') { x.status = 'ready'; } }
  if (!Object.keys(team).length) delete s.office.team;
}
/** Give them a number. A wild one comes straight back. One that only looks right does not: they build to it. */
export function tell(p: Program, id: string, v: number): { ok: boolean; says: string } {
  const o = p.state.office, a = ask(id), who = person(a.from).name, off = Math.abs(v / a.sum.answer - 1), had = o.told?.[id]; if (off > 0.35) { o.missed++; const r = check(a.sum, v); return { ok: false, says: `${who}: that cannot be right. ${/^The board/.test(r.says) ? 'It is nowhere near what I see on other rockets.' : r.says}` }; }
  (o.told ??= {})[id] = v; delete o.back?.[id]; const x = p.get(a.part);
  if (had !== undefined && had !== v && ['ready', 'installed'].includes(x.status) && theirs(o, a.part)) { if (x.status === 'installed') p.pull(a.part); p.pay(part(a.part).price * REMAKE, 'lost'); x.status = 'todo'; x.faults = []; x.history.push(`Taken back, to build to a new number from you`); return { ok: true, says: `${who}: now you tell me. The ${part(a.part).name.toLowerCase()} has to be made again.` }; }
  return { ok: true, says: `${who}: thank you. I am building to ${v.toLocaleString('en-US')} ${a.sum.unit}.` };
}
/** Pay to have someone else work it through. The only way to know before the hardware does. */
export function secondLook(p: Program, id: string): { ok: boolean; says: string } { const a = ask(id), v = p.state.office.told?.[id]; if (v === undefined) return { ok: false, says: 'There is nothing to check yet.' }; p.pay(LOOK_FEE, 'test'); const r = check(a.sum, v); return { ok: r.ok, says: r.ok ? `They get the same. ${r.says}` : `They get something else. ${r.says}` }; }
