import { PARTS, part, type PartId } from './catalog';
import { EXAMS, clue, noise, type ExamId } from './clues';
import type { Go } from './countdown';
import { fly, type Flight } from './flight';
import { MOVED, SET } from './haul';
import { MODES, MODE_IDS, modeById, type ModeId } from './modes';
import { CHANNELS, channel, type ChannelId, type Trace } from './plant';
import type { ProgramState } from './program';
import { RECIPES, isRecipe } from './shop';
import type { Fault } from './shop/process';

/**
 * After a loss. Nobody is told what broke. There are traces from the ground, pieces from the sea, and the record of how
 * each part was made. You say what happened and show why. The board takes your story, flies it, and holds it against
 * what was recorded. Only when it holds does anyone say you were right.
 */
export type Suspect = PartId | 'pad';
export interface Exam { part: Suspect; exam: ExamId; saw: string; /** It bears on the cause. */ tells: boolean }
export interface Claim { mode?: ModeId; part?: Suspect; step?: string; /** The reading that rules the other story out. */ against?: ChannelId }
export interface Case {
  flight: number; name: string; seen: string; aborted: boolean; go: Go; end: number; trace: Trace; plan: Trace; root: Fault & { mode: ModeId };
  /** The rocket as it was. The one in the shop may have been changed since. */ rocket: ProgramState; marks: { ch: ChannelId; t: number }[]; exams: Exam[]; claim: Claim; back: string[]; spent: number; rival?: ModeId; state: 'open' | 'solved' | 'told' | 'unknown';
}
export const EXPERT = 180, ASKS = 3;
/** Whose job it was to get this right. */
export const suspects = (c: Case): Suspect[] => ['pad', ...PARTS.filter((p) => c.rocket.parts[p.id].status !== 'todo').map((p) => p.id)];
export const nameOf = (p: Suspect): string => p === 'pad' ? 'The launch count' : part(p).name;
const COUNT = ['Load the oxygen', 'Load the methane', 'Pressurize the oxygen', 'Pressurize the methane', 'Vent the oxygen', 'Vent the methane', 'Close the fill valves', 'Bubble the oxygen line', 'Fill the helium bottles', 'Go to onboard power', 'Line up the gyros', 'Turn on the water', 'Swing the arms back', 'Watch the wind', 'Set the hold-down'];
/** Every job on it that could have gone wrong. */
export function jobs(p: Suspect): string[] {
  if (p === 'pad') return COUNT; const made = isRecipe(p) ? RECIPES[p].ops.map((o) => o.name) : [];
  return [...new Set([...made, 'Size', ...(part(p).sub ? [] : [MOVED, SET]), 'Interface document', ...(p === 'gnc' ? ['Flight code', 'Flight limits'] : []), ...(p === 'downcomer' ? ['Oxygen line bracket'] : [])])];
}
export const jobName = (j: string): string => j === 'Size' ? 'Its sizes, against the drawing' : j;

export function openCase(s: ProgramState, go: Go, f: Flight): Case | null {
  if (f.ok || !f.root) return null; const plain = { faults: [], prop: go.prop, hold: go.hold }, full = { ...plain, prop: go.prop < 0.97 ? 1 : go.prop };
  return { flight: s.flights + 1, name: f.aborted ? 'Shut down on the pad' : 'Lost', seen: f.seen!, aborted: !!f.aborted, go: plain, end: f.trace.t.at(-1)!, trace: f.trace, plan: fly(s, 0.1, full, [], f.trace.t).trace, rocket: structuredClone({ ...s, inquiry: null, taught: {}, lab: [], robots: [] }), root: { ...f.root, mode: f.root.mode as ModeId }, marks: [], exams: [], claim: {}, back: [], spent: 0, state: 'open' };
}
/** When each reading left where it should have been, and stayed away. In the order it happened. */
export function movers(c: Pick<Case, 'trace' | 'plan'>): { ch: ChannelId; t: number; by: number }[] {
  const out: { ch: ChannelId; t: number; by: number }[] = [], { t } = c.trace;
  for (const { id, step } of CHANNELS) { const a = c.trace.v[id], b = c.plan.v[id]; let at = -1, by = 0; for (let i = 0; i < t.length; i++) { const d = (a[i] - b[i]) / step; if (Math.abs(d) > 1) { if (at < 0) at = i; if (Math.abs(d) > Math.abs(by)) by = d; } else if (at >= 0 && i - at < 3) at = -1; } if (at >= 0) out.push({ ch: id, t: t[at], by }); }
  return out.sort((p, q) => p.t - q.t || Math.abs(q.by) - Math.abs(p.by));
}
/** The readings that moved first, near enough together. */
export function first(c: Case): { ch: ChannelId; t: number }[] { const m = movers(c); if (!m.length) return []; const t0 = m[0].t, room = Math.max(0.6, (c.end - Math.max(0, t0)) * 0.12); return m.filter((x) => x.t <= t0 + room); }
/** The story, flown. What every reading would have done. */
export function suppose(c: Case, mode: ModeId): Trace { return fly(c.rocket, 0.1, { ...c.go, prop: mode !== 'dry' && c.go.prop < 0.97 ? 1 : c.go.prop }, [{ part: c.root.part, step: c.root.step, when: c.root.when, after: c.root.after, head: mode, why: mode, mode }], c.trace.t).trace; }
/** Where a story and the recording part ways, worst first. */
export function gaps(c: Case, idea: Trace): { ch: ChannelId; t: number; said: number; was: number; by: number }[] {
  const { t } = c.trace; return CHANNELS.map(({ id, step }) => { let k = 0, by = 0; for (let i = 0; i < t.length; i++) { const d = Math.abs(c.trace.v[id][i] - idea.v[id][i]) / step; if (d > by) { by = d; k = i; } } return { ch: id, t: t[k], said: idea.v[id][k], was: c.trace.v[id][k], by }; }).filter((g) => g.by > 1.9).sort((a, b) => b.by - a.by);
}
export const reading = (ch: ChannelId, v: number): string => { const c = channel(ch); return `${v.toLocaleString('en-US', { minimumFractionDigits: c.digits, maximumFractionDigits: c.digits })} ${c.unit}`; };
export const clockOf = (t: number): string => `T${t < 0 ? '−' : '+'}${Math.abs(t).toFixed(Math.abs(t) < 20 ? 1 : 0)} s`;

/** Send a piece to the lab. The same look at the same piece always finds the same thing. */
export function examine(c: Case, p: Suspect, exam: ExamId): Exam {
  const had = c.exams.find((e) => e.part === p && e.exam === exam); if (had) return had; const real = clue(c.root, c.root.mode), tells = p === c.root.part && exam === real.exam;
  const e: Exam = { part: p, exam, tells, saw: tells ? real.saw : noise(exam, c.flight * 7 + nameOf(p).length * 3 + exam.length) }; c.exams.push(e); c.spent += EXAMS.find((x) => x.id === exam)!.cost; return e;
}
/** The best other story, and the readings that could kill it. One of them does. */
export function rivalOf(c: Case): { mode: ModeId; choices: ChannelId[] } | null {
  for (const m of modeById(c.root.mode).like as ModeId[]) {
    const g = gaps(c, suppose(c, m)), good = g.filter((x) => x.by > 3); if (!good.length) continue; const same = CHANNELS.filter((x) => !g.some((y) => y.ch === x.id)).map((x) => x.id), k = c.flight * 5 + m.length, pool = [0, 7, 15].map((n) => same[(k + n) % same.length]).filter((x, i, a) => a.indexOf(x) === i);
    const choices = [good[0].ch, ...pool]; const turn = k % choices.length; return { mode: m, choices: [...choices.slice(turn), ...choices.slice(0, turn)] };
  }
  return null;
}
const lower = (t: string) => t[0].toLowerCase() + t.slice(1);
/** Take the story to the board. Null means they accept it. Otherwise, the first thing that does not hold. */
export function present(c: Case): string | null {
  const no = (t: string): string => { c.back.push(t); return t; }, { claim, root } = c;
  if (!claim.mode || !claim.part || !claim.step) return 'It is not finished. Say what happened, to which part, and which job left it that way.';
  const early = first(c), moved = movers(c);
  if (early.length) {
    if (!c.marks.length) return no('Start at the beginning. Which reading moved first, and when? You have marked nothing.');
    const room = Math.max(1.5, (c.end - c.trace.t[0]) * 0.06), still = c.marks.find((m) => !moved.some((x) => x.ch === m.ch)); if (still) return no(`You marked ${lower(channel(still.ch).name)}. It did what it was meant to do the whole way.`);
    const off = c.marks.find((m) => Math.abs(moved.find((x) => x.ch === m.ch)!.t - m.t) > room + 1); if (off) return no(`You say ${lower(channel(off.ch).name)} left its line at ${clockOf(off.t)}. Look at it again beside the expected line.`);
    if (!c.marks.some((m) => early.some((x) => x.ch === m.ch))) return no('What you marked did move. Something else moved before it. An effect cannot come before its cause.');
  }
  if (claim.mode !== root.mode) { const worst = gaps(c, suppose(c, claim.mode))[0]; if (worst) return no(`We flew your story. ${modeById(claim.mode).name}: then by ${clockOf(worst.t)} ${lower(channel(worst.ch).name)} reads ${reading(worst.ch, worst.said)}. It read ${reading(worst.ch, worst.was)}.`); return no('The recording allows your story. It allows others just as well. What did the lab find that only yours explains?'); }
  const told = c.exams.find((e) => e.tells);
  if (claim.part !== root.part) return no(told ? `The lab found this on ${lower(nameOf(told.part))}: “${told.saw}” Your story blames ${lower(nameOf(claim.part))}. How do those fit together?` : `What happened, yes. But nothing ties it to ${lower(nameOf(claim.part))}. Show us the piece.`);
  if (!told) return no('It hangs together. It is still only a story. Nobody has shown us a mark on the metal that was there before the crash.');
  if (claim.step !== root.step) return no(`The right piece. But would “${jobName(claim.step)}” leave behind what the lab found? Read the record of how it was made.`);
  const rival = rivalOf(c); if (rival && !(claim.against && gaps(c, suppose(c, rival.mode)).some((g) => g.ch === claim.against && g.by > 1.9))) { const asked = c.rival === rival.mode; c.rival = rival.mode; return claim.against && asked ? no(`${channel(claim.against).name} would look the same either way. What tells your story from “${lower(modeById(rival.mode).name)}”?`) : `One last thing. Someone here thinks: ${lower(modeById(rival.mode).name)}. Which reading rules that out?`; }
  c.state = 'solved'; c.rival = undefined; return null;
}
/** What the board may ask you to choose from, by system. */
export const stories = (system: string): ModeId[] => MODE_IDS.filter((m) => MODES[m].system === system);
/** It is closed, one way or another, so it can be talked about. */
/** Shut the file without an answer. Only where nobody makes you find one. */
export const giveUp = (c: Case): void => { if (c.state === 'open') c.state = 'unknown'; };
export const settled = (c: Case | null | undefined): boolean => !c || c.state !== 'open';
/** Pay someone who has seen it before. */
export const seekHelp = (c: Case): boolean => { if (c.back.length < ASKS || c.state !== 'open') return false; c.spent += EXPERT; c.state = 'told'; return true; };
