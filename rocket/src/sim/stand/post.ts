import type { Fault } from '../shop/process';
import { MODES, modeById, modeOf, type ModeId } from '../modes';
import type { Article } from './articles';
import type { Outcome } from './day';

/**
 * How each kind of failure looks from the control room. The first list says which needle runs away, in order of choice.
 * The second says what else moves by the time it breaks, as a share of its normal reading. Shapes are engineering sense, sizes are our guesses.
 */
type Look = { runs: string[]; moves: Record<string, number> };
const L = (runs: string, moves: Record<string, number> = {}): Look => ({ runs: runs.split(' ').filter(Boolean), moves });
const LOW = { 'PT-811': -0.12, 'PT-812': -0.12, 'PT-810': -0.12, 'WT-830': -0.12, 'PT-851': -0.3, 'PT-852': -0.05 };
const LOOK: Partial<Record<ModeId, Look>> = {
  bearing: L('TT-822 VT-821', { 'QT-810': 0.3, 'ST-820': -0.06, 'VT-821': 1.4, ...LOW }), unbal: L('VT-821', { 'TT-822': 0.04, 'QT-810': 0.02 }), rubbed: L('VT-821', { 'QT-810': 0.45, 'ST-820': -0.12, 'TT-822': 0.12, ...LOW }), blade: L('VT-821', { 'PT-811': -0.3, 'PT-812': -0.3, 'QT-810': -0.2, 'PT-810': -0.2 }), sealMix: L('TT-822 VT-821', { 'FT-115': -0.03, 'FT-215': -0.03 }), oxFire: L('TT-822 VT-821', { 'QT-810': 0.2, 'PT-811': -0.1 }),
  hotTurb: L('TT-806 VT-821', { 'TT-807': 0.2, 'ST-820': 0.04 }), weak: L('VT-821', { 'ST-820': -0.2, 'QT-810': -0.2, ...LOW, 'PT-402': 0.15 }), starveOx: L('ST-820 VT-821', { 'FT-115': -0.25, 'PT-114': -0.3, 'PT-811': -0.2, 'PT-810': -0.15, 'WT-830': -0.15 }), starveFu: L('ST-820 VT-821', { 'FT-215': -0.25, 'PT-214': -0.3, 'PT-812': -0.2, 'PT-810': -0.12, 'TT-806': 0.08 }), gulp: L('ST-820 VT-821', { 'PT-811': -0.45, 'PT-812': -0.45, 'QT-810': -0.5, 'FT-115': -0.35 }),
  stuck: L('VT-821', { 'FT-115': -0.3, 'PT-810': -0.25, 'WT-830': -0.25, 'PT-811': 0.1 }), liar: L('VT-821', { 'FT-115': -0.3, 'PT-810': -0.25, 'WT-830': -0.25, 'PT-811': 0.1 }), hotWall: L('VT-821', { 'PT-810': -0.06, 'WT-830': -0.06, 'FT-215': 0.1 }), streak: L('VT-821', { 'PT-810': -0.03, 'WT-830': -0.03, 'FT-215': 0.05 }), jacket: L('VT-821', { 'FT-215': 0.22, 'PT-812': -0.12, 'PT-810': -0.08, 'WT-830': -0.08 }),
  rough: L('PT-810 PT-705 VT-821', { 'VT-821': 2.5, 'VT-855': 2 }), mixOff: L('TT-706 TT-806 VT-821', { 'FT-215': -0.12, 'FT-115': 0.08, 'PT-812': -0.08 }), hard: L('PT-705 PT-810 VT-821', { 'VT-821': 3 }), early: L('TT-706 TT-806 VT-821', { 'VT-821': 1, 'PT-810': 0.1 }), dud: L('VT-821', { 'PT-810': -0.9, 'WT-830': -0.9, 'TT-806': -0.6 }), hotGas: L('TT-806 VT-821', { 'ST-820': -0.1, 'TT-807': -0.08 }),
  lineOx: L('VT-821', { 'FT-115': 0.15, 'PT-811': -0.15, 'PT-114': -0.2 }), lineFu: L('VT-821', { 'FT-215': 0.15, 'PT-812': -0.15, 'PT-214': -0.2 }), vapors: L('VT-821 PT-705', { 'FT-215': 0.4 }), bits: L('VT-821', { 'PT-811': -0.1, 'FT-115': -0.1, 'PT-810': -0.05 }), tear: L('ZT-842 AE-843', { 'AE-843': 3 }), fold: L('ZT-842', { 'XT-841': 0.3 }), shaken: L('AE-843 VT-821', { 'XT-841': -0.05, 'VT-855': 0.6 }), ring: L('VT-855 VT-821', {}),
};
const PLAIN = L('AE-843 VT-821 VT-855');
export interface Sign { tag: string; moves: Record<string, number>; mode?: ModeId }
/** Which reading gives it away on this test, and what moves with it. */
export function signOf(a: Article, f: Pick<Fault, 'head' | 'why' | 'mode'>, or: string): Sign {
  const mode = modeOf(f as Fault) ?? undefined, look = (mode && LOOK[mode]) ?? PLAIN, tag = look.runs.find((t) => a.channels.some((c) => c.tag === t && c.breaks)) ?? or; const { [tag]: _, ...moves } = look.moves; void _; return { tag, moves, mode };
}
/** What could have done this. The real one, the two it is mistaken for, and one that is something else. */
export function guesses(a: Article, out: Outcome): ModeId[] {
  const m = out.wreck?.mode; if (!m) return []; const own = MODES[m].system, seen = (x: string): boolean => LOOK[x as ModeId] !== undefined || x === m, pool = [...modeById(m).like as ModeId[], ...(Object.keys(LOOK) as ModeId[]).filter((x) => MODES[x].system === own), ...(Object.keys(LOOK) as ModeId[]).filter((x) => LOOK[x]!.runs.some((t) => a.channels.some((c) => c.tag === t && c.breaks)))].filter((x, i, l) => x !== m && seen(x) && l.indexOf(x) === i && MODES[x].name !== MODES[m].name).slice(0, 4), at = Math.round(out.secs * 10) % (pool.length + 1); return [...pool.slice(0, at), m, ...pool.slice(at)];
}
/** Why it cannot be that one: something that story needs, and the tape does not show, or the other way round. Null if it can. */
export function against(a: Article, out: Outcome, idea: ModeId): string | null {
  const m = out.wreck!.mode!; if (idea === m) return null; const mine = LOOK[m] ?? PLAIN, its = LOOK[idea] ?? PLAIN, name = (t: string) => a.channels.find((c) => c.tag === t)!.name.toLowerCase(), tags = a.channels.map((c) => c.tag), way = (v: number) => v > 0 ? 'climbed' : 'dropped';
  const tag = (l: Look) => l.runs.find((t) => a.channels.some((c) => c.tag === t && c.breaks)); if (tag(mine) !== tag(its) && tag(its)) return `Then ${name(tag(its)!)} would have run away first. It did not.`;
  const gap = tags.map((t) => [t, its.moves[t] ?? 0, mine.moves[t] ?? 0] as const).sort((p, q) => Math.abs(q[1] - q[2]) - Math.abs(p[1] - p[2]))[0]; if (Math.abs(gap[1] - gap[2]) < 0.02) return 'It would look much like this. The pieces say otherwise.';
  return gap[1] && Math.abs(gap[1]) >= Math.abs(gap[2]) ? `Then ${name(gap[0])} would have ${way(gap[1])} on the way. Look at it.` : `Then why has ${name(gap[0])} ${way(gap[2])}?`;
}
