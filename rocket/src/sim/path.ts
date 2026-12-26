import { PARTS, part, type PartId } from './catalog';
import { did, type Step } from './dev';
import { done as drawn, type Topic } from './eng';
import { NEEDS } from './office/evidence';
import { SIGN_ON, WALK } from './office/lessons';
import { STEP_SEAT, TEST_SEAT, TOPIC_SEAT, hands, next, type Go } from './office';
import { TASKS, plan, task } from './office/schedule';
import { person, seatOf, staffed, theirs, type Seat } from './office/team';
import type { ProgramState } from './program';
import { ARTICLES } from './stand/articles';

/**
 * The whole job on one line, from the customer's letter to the launch. `next` in the office decides what comes now; this
 * says where that is on the way, what is behind you and what is still ahead.
 */
export interface Mark { id: string; name: string; /** Why it is there at all, in a sentence. */ why: string; go: Go; done: boolean; /** Someone on the team, or the crew, does it. */ who?: string }
export interface Chapter { id: string; name: string; says: string; marks: Mark[] }
export interface Path { chapters: Chapter[]; /** What to do now, in the office's words. */ text: string; go: Go; /** Where that is on the path. */ chapter: number; mark: number; done: number; all: number }

/** What each part is for, for someone who has never seen one. */
export const FOR: Record<PartId, string> = {
  s1Tank: 'Holds the oxygen and the methane. It is most of the rocket.', downcomer: 'The pipe that brings oxygen from the top tank down to the engines.', fuelLine: 'The pipe that brings methane to the engines.', press: 'Helium that keeps the tanks full of pressure as they empty.',
  design: 'Sets the size of everything in the engine, so it comes before any engine part.', injector: 'Sprays oxygen and methane together so that they burn.', chamber: 'Where they burn. Fuel runs through its walls to keep it from melting.', pump: 'Pushes the liquids into the chamber, harder than the fire pushes back.', valves: 'Opens and shuts the oxygen to the engine.', gasgen: 'A small fire that drives the pump’s turbine.',
  s1Engines: 'Nine of them lift the rocket off the ground.', tvc: 'Swings the engines to steer.', s2Tank: 'A small tank for the last push into orbit.', loxFlange: 'Joins the oxygen pipe to stage 2. Small, and it must not leak.', s2Engine: 'Puts all your engine parts together, and runs them.', interstage: 'Holds the two stages together, then lets go.',
  harness: 'Batteries and wires. Everything electric hangs from it.', computer: 'The box that flies the rocket. You solder its board.', gnc: 'Teaches the rocket where it is and how to stay upright.', payload: 'What the customer pays for.', fairing: 'Keeps the wind off the satellite, then falls away.',
};
const WHY: Record<Step, string> = {
  concept: 'The wrong kind of rocket cannot be fixed later.', srr: 'You cannot meet a requirement that nobody can check.', loads: 'The hardest moment of the climb decides how strong everything has to be.', pdr: 'Mistakes on paper cost an afternoon. In metal they cost months.', flaws: 'Every weld has small cracks. You have to know which ones grow.',
  engine: 'A new engine breaks. Better one built to be broken than one that has to fly.', pogo: 'Pipes and body can shake each other to pieces.', cdr: 'The last look before flight metal is cut.', trr: 'An engine test can destroy the engine and the stand.', box: 'Flight shakes, freezes and jolts the computer. Its twin goes first.', ten: 'Ten engines, and each has to be as good as the one you tested.',
};
const DEV: Record<Step, string> = { concept: 'Pick the rocket', srr: 'Requirements review', loads: 'Flight loads', pdr: 'First design review', flaws: 'Cracks', engine: 'Break an engine', pogo: 'Shaking pipes', cdr: 'Last design review', trr: 'Ready to test?', box: 'Shake the computer', ten: 'Check ten engines' };
const PAPER: Record<Topic, [string, string]> = { part: ['Draw the bracket', 'The oxygen pipe hangs from it. If it breaks, the pipe does.'], joints: ['Check the joints', 'Two teams, two drawings. Where they disagree, things do not fit.'], code: ['Flight code', 'One wrong line can turn the rocket over.'], range: ['Safe path to sea', 'Nobody may be under it if it fails. Without a licence you do not fly.'] };

const built = (s: ProgramState, id: PartId) => ['ready', 'installing', 'installed'].includes(s.parts[id].status);
/** Which mark a job belongs to. */
export const markOf = (go: Go, s: ProgramState): string => go.place === 'office' ? go.page === 'home' ? 'letter' : go.page : go.place === 'dev' ? go.step : go.place === 'eng' ? `eng ${go.topic}` : go.place === 'stand' ? `test ${go.test}` : go.place === 'part' || go.place === 'sign' || go.place === 'board' ? `make ${go.id}` : go.place === 'pad' ? s.office.mode === 'train' && !s.dev.wet ? 'rehearse' : 'launch' : go.place === 'inquiry' ? 'inquiry' : go.place === 'rig' ? `first ${go.kind}` : `fit ${(PARTS.find((p) => !p.sub && s.parts[p.id].status === 'ready' && p.needs.every((n) => s.parts[n].status === 'installed')) ?? PARTS.find((p) => !p.sub && s.parts[p.id].status !== 'installed'))?.id ?? 'roll'}`;

/** Every job there is, in the order it is done. In an open shop the paperwork is left out: nobody asks for it. */
export function chapters(s: ProgramState): Chapter[] {
  const o = s.office, taught = o.mode !== 'open', by = (seat: Seat) => staffed(o, seat) ? person(seat).name : undefined;
  const dev = (k: Step): Mark => ({ id: k, name: DEV[k], why: WHY[k], go: { place: 'dev', step: k }, done: did(s.dev, k), who: by(STEP_SEAT[k]) }), eng = (t: Topic): Mark => ({ id: `eng ${t}`, name: PAPER[t][0], why: PAPER[t][1], go: { place: 'eng', topic: t }, done: drawn(s.eng, t), who: by(TOPIC_SEAT[t]) });
  const make = (id: PartId): Mark => ({ id: `make ${id}`, name: part(id).name, why: FOR[id], go: !part(id).byHand || s.parts[id].status === 'inspect' ? { place: 'board', id } : taught && SIGN_ON[id] && !o.signed[id] && !built(s, id) ? { place: 'sign', id } : { place: 'part', id }, done: built(s, id), who: theirs(o, id) ? person(seatOf(id)).name : part(id).byHand ? undefined : 'The crew' });
  const page = (id: 'walk' | 'sums' | 'proof' | 'plan' | 'ready', name: string, why: string, done: boolean, who?: string): Mark => ({ id, name, why, go: { place: 'office', page: id }, done, who });
  // Parts in the order of the plan, and every test right behind the last part it needs.
  const inOrder = plan(o.planned ? o.order : TASKS.map((t) => t.id)).bars.sort((a, b) => a.from - b.from).flatMap((b) => task(b.id).parts ?? []).filter((id) => id !== 'design'), build: Mark[] = [], had = new Set<PartId>(['design']), parts = [...inOrder, ...PARTS.map((p) => p.id).filter((id) => id !== 'design' && !inOrder.includes(id))], left = [...ARTICLES], ran = new Set<string>();
  for (const id of parts) {
    build.push(make(id)); had.add(id);
    for (let again = true; again;) { again = false; for (const a of [...left]) if (a.parts.every((p) => had.has(p)) && a.after.every((t) => ran.has(t))) { if (taught && a.id === 'engine') build.push(dev('trr')); build.push({ id: `test ${a.id}`, name: `Test: ${a.short.toLowerCase()}`, why: a.what.split('. ')[0].replace(/\.?$/, '.'), go: { place: 'stand', test: a.id }, done: !!s.stand.signed[a.id]?.ok, who: by(TEST_SEAT[a.id]) }); ran.add(a.id); left.splice(left.indexOf(a), 1); again = true; } }
  }
  const fit = PARTS.filter((p) => !p.sub).map((p): Mark => ({ id: `fit ${p.id}`, name: `Fit: ${p.name.toLowerCase()}`, why: p.needs.length ? `It goes on after the ${p.needs.map((n) => part(n).name.toLowerCase()).join(' and the ')}.` : 'It goes into its cradle first. The rest is hung on it.', go: { place: 'hangar' }, done: s.parts[p.id].status === 'installed', who: by('systems') }));
  const roll: Mark = { id: 'fit roll', name: 'Roll out', why: 'The rocket leaves the building on its side, and is stood up at the pad.', go: { place: 'hangar' }, done: s.onPad }, fly: Mark = { id: 'launch', name: 'Launch', why: 'Everything you did comes down to nine minutes.', go: { place: 'pad' }, done: false };
  const list: Chapter[] = taught ? [
    { id: 'start', name: 'Start here', says: 'Meet the job, the metal and the building.', marks: [{ id: 'letter', name: 'Read the letter', why: 'It says what the customer wants. Then press “Train me”, or build with a team.', go: { place: 'office', page: 'home' }, done: o.mode !== 'new' }, { id: 'first saw', name: 'Cut a bar', why: 'Your first piece of metal. It is what the tanks are made of. The machine shows you what to do.', go: { place: 'rig', kind: 'saw' }, done: hands(o) >= 1 }, { id: 'first puller', name: 'Break a sample', why: 'Real teams test the metal before they trust it with a rocket.', go: { place: 'rig', kind: 'puller' }, done: hands(o) >= 2 }, page('walk', 'Walk the building', 'So you know what each corner is for before you need it.', o.walk >= WALK.length)] },
    { id: 'idea', name: 'Decide', says: 'Which rocket, and can it do the job?', marks: [dev('concept'), dev('srr'), page('sums', 'Design book', 'Fourteen sums that show whether this rocket can reach orbit at all.', o.sized)] },
    { id: 'plan', name: 'Plan', says: 'How will you prove it, and in what order?', marks: [page('proof', 'Test plan', 'A requirement without a test is a hope.', o.matched, by('systems')), page('plan', 'Build plan', 'Some things take months to arrive. Some cannot start until others end.', o.planned, by('systems'))] },
    { id: 'paper', name: 'Design', says: 'Get it right on paper.', marks: [dev('loads'), dev('pdr'), eng('part'), eng('joints'), make('design')] },
    { id: 'trial', name: 'Try it', says: 'Find what is wrong with the design while it is cheap.', marks: [dev('flaws'), dev('engine'), dev('pogo'), dev('cdr')] },
    { id: 'build', name: 'Build', says: 'Make every part, and test it as soon as you can.', marks: build },
    { id: 'fit', name: 'Assemble', says: 'Put it together, one thing at a time.', marks: fit },
    { id: 'check', name: 'Checks', says: 'Is it really ready?', marks: [dev('box'), dev('ten'), eng('code'), eng('range'), page('ready', 'Readiness review', `${NEEDS.length} requirements. Each needs evidence, or your name against the risk.`, NEEDS.every((n) => o.ready[n.id])), roll] },
    { id: 'fly', name: 'Launch', says: 'Practice it, then do it.', marks: [{ id: 'rehearse', name: 'Practice countdown', why: 'Load it, count down and stop. Every team finds something wrong.', go: { place: 'pad' }, done: !!s.dev.wet }, fly] },
  ] : [
    { id: 'build', name: 'Build', says: 'Make every part. Tests are up to you.', marks: [make('design'), ...build] }, { id: 'fit', name: 'Assemble', says: 'Put it together, one thing at a time.', marks: fit }, { id: 'fly', name: 'Launch', says: 'Roll it out and fly it.', marks: [roll, fly] },
  ];
  if (s.inquiry?.state === 'open') list.unshift({ id: 'inquiry', name: 'What went wrong?', says: 'Find out before anything else flies.', marks: [{ id: 'inquiry', name: 'Investigation', why: 'The same fault will be in the next rocket until you find it.', go: { place: 'inquiry' }, done: false }] });
  return list;
}
export function path(s: ProgramState): Path {
  const list = chapters(s), { text, go } = next(s), id = go.place === 'office' && go.page === 'team' ? list.flatMap((c) => c.marks).find((m) => !m.done)!.id /* others are at work, or have asked you something */ : markOf(go, s), at = list.findIndex((c) => c.marks.some((m) => m.id === id)), chapter = Math.max(0, at), mark = Math.max(0, list[chapter].marks.findIndex((m) => m.id === id)), all = list.flatMap((c) => c.marks);
  return { chapters: list, text, go, chapter, mark, done: all.filter((m) => m.done).length, all: all.length };
}
