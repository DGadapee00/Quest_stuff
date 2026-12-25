import type { ProgramState } from '../program';
import { check, type Verdict } from '../office/sizing';
import { part } from '../catalog';
import type { Fault } from '../shop/process';
import { ARTICLES, article, type Article, type Data, type TestId } from './articles';
import type { Outcome } from './day';
import type { ModeId } from '../modes';
import { against } from './post';
import { truth } from './truth';
export * from './articles'; export * from './day'; export * from './pid'; export { guesses } from './post'; export * from './truth';

/** The test campaign: what has been worked out, run and signed. */
export interface Campaign { /** Load sums, by test. */ sums: Record<string, Record<string, number>>; cleared: Partial<Record<TestId, true>>; last: Partial<Record<TestId, { out: Outcome; sums: Record<string, number>; /** After a wreck: what you have ruled out, and whether you know. */ no?: ModeId[]; known?: true }>>; signed: Partial<Record<TestId, { ok: boolean; says: string }>>; runs: number }
export const openCampaign = (): Campaign => ({ sums: {}, cleared: {}, last: {}, signed: {}, runs: 0 });
/** A new rocket keeps the approved stand, and none of the results. */
export const nextCampaign = (c: Campaign): Campaign => ({ ...openCampaign(), sums: c.sums, cleared: c.cleared, runs: c.runs });

/** Why this cannot be put on the stand today. */
export function waits(s: ProgramState, a: Article): string | null {
  const miss = a.parts.find((p) => !['ready', 'installed'].includes(s.parts[p].status)); if (miss) return `The ${part(miss).name.toLowerCase()} is not finished.`;
  if (s.office.mode === 'train' && ['engine', 'stage'].includes(a.id) && !s.dev.closed.trr) return 'The test readiness review has not been held. It is in the development room.';
  const first = s.office.mode === 'open' ? undefined : a.after.find((t) => !s.stand.signed[t]?.ok); return first ? `First: ${article(first).name.toLowerCase()}.` : null;
}
export const flaws = (s: ProgramState, a: Article): Fault[] => a.parts.flatMap((p) => s.parts[p].faults ?? []);
/** The stand's load sums go before a second engineer. */
export function review(s: ProgramState, id: TestId): Record<string, Verdict> {
  const mine = s.stand.sums[id] ?? {}, out = Object.fromEntries(article(id).statics.sums.map((q) => [q.id, q.id in mine ? check(q, mine[q.id]) : { ok: false, says: 'Blank.' }])); if (Object.values(out).every((v) => v.ok)) s.stand.cleared[id] = true; return out;
}
/** The fee for having someone else lay the pieces out and say what they see. */
export const TEARDOWN = 60;
/** Say what broke it. The answer is what does not fit, or null when it does. */
export function blame(s: ProgramState, id: TestId, idea: ModeId): string | null { const l = s.stand.last[id]; if (!l?.out.wreck) return null; const no = against(article(id), l.out, idea); if (no) l.no = [...new Set([...l.no ?? [], idea])]; else l.known = true; return no; }
/** Nothing left to work out: it held, or you did it yourself, or it is plain to see. */
export const known = (l: Campaign['last'][TestId]): boolean => !l?.out.wreck?.mode || !!l.known;
export const reduction = (s: ProgramState, id: TestId) => { const l = s.stand.last[id]; return l && l.out.ran && !l.out.wreck ? article(id).reduce(l.out.data, truth(s)) : []; };
/** Put your name to the result. It goes in the record as you signed it, right or wrong. */
export function signTest(s: ProgramState, id: TestId, ok: boolean): string | null {
  const l = s.stand.last[id], a = article(id); if (!l) return 'There is nothing to sign.'; const open = reduction(s, id).filter((q) => !(q.id in l.sums) || !check(q, l.sums[q.id]).ok).length; if (l.out.ran && !l.out.wreck && open) return `${open} ${open === 1 ? 'line' : 'lines'} of the data sheet ${open === 1 ? 'is' : 'are'} not settled.`;
  const says = `${l.out.secs.toFixed(0)} s${l.out.cut ? `, cut by ${l.out.cut}` : ''}${l.out.wreck ? ', hardware lost' : ''}. ${reduction(s, id).slice(0, 2).map((q) => `${q.title} ${l.sums[q.id] ?? '–'}${q.unit ? ` ${q.unit}` : ''}`).join(', ')}. Signed: ${ok ? 'meets the requirement' : 'does not meet it'}.`;
  s.stand.signed[id] = { ok, says }; if (ok) (s.office.ledger[a.parts[0]] ??= {})[`stand:${id}`] = says; if (a.id === 'stage' && ok) (s.office.ledger.s1Engines ??= {})['stand:stage'] = says; return null;
}
/** Whether the numbers really say so. Nobody is told; the tests use it, and so does the second look at the readiness review. */
export const trulyMet = (s: ProgramState, id: TestId): boolean => { const l = s.stand.last[id]; return !!l && l.out.ran && !l.out.wreck && !l.out.found && l.out.secs >= article(id).secs - 0.01 && article(id).meets(l.out.data, truth(s)); };
/** The next thing the campaign is waiting for that can be done now. */
export const nextTest = (s: ProgramState, mine: (id: TestId) => boolean = () => true): Article | undefined => ARTICLES.find((a) => mine(a.id) && !s.stand.signed[a.id]?.ok && !waits(s, a));
export type { Data };
