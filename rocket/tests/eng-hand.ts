import assert from 'node:assert/strict';
import { CASES, JOB, LINES, ROWS, boats, clashes, close, edit, jointSums, license, load, logRun, partSums, rangeWork, redraw, release, risk, run, LIMIT, test, type Drawing, type Topic } from '../src/sim/eng';
import type { ProgramState } from '../src/sim/program';

/** A bracket that passes everything: 7075, with a real radius. */
export const GOOD: Drawing = { metal: 1, root: 60, tip: 28, thick: 10, radius: 8, hole: 0, at: 50 };
/** Do the engineering the way a careful person would. */
export function engineer(s: ProgramState, which: Topic[] = ['part', 'joints', 'code', 'range']): void {
  const e = s.eng, put = (t: string, list: { id: string; answer: number; digits: number }[]) => { e.sums[t] = { ...e.sums[t], ...Object.fromEntries(list.map((q) => [q.id, +q.answer.toFixed(q.digits)])) }; };
  for (const t of which) {
    if (t === 'part') { redraw(e, GOOD); for (const level of [1, 2]) e.solved.push({ level, hold: 'bolts', down: 5296, pull: JOB.pull, r: run(e.draw, level) }); put('part', partSums(e)); assert.equal(release(s), null); assert.equal(e.released!.fault, null); }
    if (t === 'joints') { const bad = clashes(e.seed); for (const r of ROWS) e.called[r.id] = bad.has(r.id) ? 'clash' : 'fits'; put('joints', jointSums(e)); assert.equal(close(s), null); assert.equal(e.closed!.faults.length, 0); }
    if (t === 'code') { LINES.forEach((_, i) => edit(e, i, 0)); for (const c of CASES) logRun(e, c.id, 'box', test(e.code, c.id)); assert.equal(load(s), null); assert.equal(e.loaded!.faults.length, 0); }
    if (t === 'range') { put('range', rangeWork(e)); e.watched = { turn: true, liar: true, dark: true }; const az = [78, 80, 82, 76, 100, 102, 105].find((a) => risk(s, { az: a, left: 5, right: 5, how: 'box' }, boats(e.seed)).all < 0.7 * LIMIT.all)!; e.plan = { az, left: 5, right: 5, how: 'box' }; assert.equal(license(s), null); }
  }
}
