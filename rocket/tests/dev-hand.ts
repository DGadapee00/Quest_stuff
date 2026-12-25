import assert from 'node:assert/strict';
import { STEPS, TRIALS, buildOne, checkBox, fireOne, mounted, mend, objection, showMe, sign, sumsOf, tryBox, FIX, soft2, proofs, type Step } from '../src/sim/dev';
import type { ProgramState } from '../src/sim/program';

/** Do the development the way a careful person would: every sum, every call, every engine run. */
export function develop(s: ProgramState, which: Step[] = STEPS.map(([k]) => k)): void {
  for (const k of which) {
    const d = s.dev;
    if (k === 'engine') { let shots = 0; while (proofs(d.shed).some((p) => !p.ok)) { assert.ok(++shots < 120, `${proofs(d.shed).filter((p) => !p.ok).map((p) => p.text)}`); showMe(d, k); const e = mounted(d.shed); if (!e || e.dead) { buildOne(d.shed); showMe(d, k); } if (proofs(d.shed).some((p) => !p.ok)) { const own = mounted(d.shed); if (own && d.shed.runs.filter((r) => r.ok && r.engine === own.no && r.design === d.shed.design).reduce((a, r) => a + r.ran, 0) >= 500 && !proofs(d.shed)[6].ok && proofs(d.shed).slice(0, 4).every((p) => p.ok)) buildOne(d.shed), showMe(d, k); fireOne(d.seed, d.shed); } } }
    else if (k === 'box') { for (const [t] of TRIALS) { tryBox(d.bench, 'twin', t, 'hard'); checkBox(d.bench, d.seed, 'twin'); } assert.equal(d.bench.twin.checked, false); mend(d.bench, FIX[soft2(d.seed)]); for (const [t] of TRIALS) tryBox(d.bench, 'twin', t, 'hard'); checkBox(d.bench, d.seed, 'twin'); for (const [t] of TRIALS) if (t !== 'shock') tryBox(d.bench, 'flyer', t, 'flight'); checkBox(d.bench, d.seed, 'flyer'); }
    else showMe(d, k);
    d.sums[k] = Object.fromEntries(sumsOf(d, k).map((q) => [q.id, +q.answer.toFixed(q.digits)])); assert.equal(objection(d, k), null, k); assert.equal(sign(s, k), null, k); assert.equal(d.faults[k], undefined, k);
  }
}
