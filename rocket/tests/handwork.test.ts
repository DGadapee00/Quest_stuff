import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Chill, Evacuate, Press, Springs, Steer, Tap, Wrench, CELLS, hollows, lean, matched } from '../src/sim/shop/handwork';
import { RECIPES } from '../src/sim/shop';
import { luck, type RecipeId } from '../src/sim/shop/process';
import { Program } from '../src/sim/program';
import { GOLDEN, ORDER, make } from './golden';
import { PLAY, played } from './hand-play';

const run = (w: { tick(dt: number): void }, secs: number) => { for (let t = 0; t < secs; t += 0.02) w.tick(0.02); };
test('one lap with the wrench is not enough, and a lopsided pull bites the seal', () => {
  const pull = (w: Wrench, laps: number[], order: number[]) => { for (const c of laps) { w.click = c; for (const b of order) { w.choose(b); while (!w.pull(0.02)); } } }, star = [0, 4, 2, 6, 1, 5, 3, 7];
  const once = new Wrench(200, 'in·lbf'); pull(once, [2], star); assert.ok(!once.even); const round = new Wrench(200, 'in·lbf'); pull(round, [2, 2, 2, 2], [0, 1, 2, 3, 4, 5, 6, 7]); assert.ok(round.pinched && !round.even);
  const good = new Wrench(200, 'in·lbf'); PLAY.bolts(good); assert.ok(good.even, good.bolts.map((b) => b.toFixed(2)).join()); const w = new Wrench(200, 'in·lbf'); assert.equal(w.pull(-3), false); assert.equal(w.bolts[0], 0); while (w.bolts[0] >= 0) w.pull(0.1); assert.equal(w.snapped, 1); assert.ok(!w.even); w.fresh(); assert.equal(w.bolts[0], 0);
});
test('the press: too fast rolls the lip, too hard dents the seat, too little stands proud', () => {
  const good = new Press(); PLAY.press(good); let g = good.got(); assert.ok(!g.rolled && !g.dented && Number(g.depth) >= 14 - 0.05, JSON.stringify(g));
  const fast = new Press(); for (let i = 0; i < 12; i++) { fast.pull(8); fast.tick(0.05); } assert.ok(fast.got().rolled); const hard = new Press(); for (let i = 0; i < 230; i++) { hard.pull(0.5); hard.tick(0.05); } assert.ok(hard.got().dented); const back = new Press(); back.pull(40); const d = back.depth; back.pull(-20); assert.equal(back.depth, d);
});
test('a rate of rise tells water from a leak', () => {
  const rise = (leak: boolean, pump: number) => { const w = new Evacuate(leak); w.open = true; run(w, pump); w.open = false; run(w, 10); const ten = w.rise; run(w, 10); return [ten, w.rise - ten, w.torr]; };
  const [dry, dryMore] = rise(false, 25), [wet, wetMore] = rise(false, 5), [leaks, leaksMore] = rise(true, 25); assert.ok(dry < 0.25 && dryMore < 0.02, `${dry} ${dryMore}`); assert.ok(wet > 0.8 && wetMore < wet * 0.05, `${wet} ${wetMore}`); assert.ok(leaksMore > 0.7 && leaks > 0.7);
});
test('cold metal goes quiet, and how long it takes is not on any clock', () => {
  const time = (l: number, what: 'chill' | 'soak') => { const w = new Chill(what, l); w.open = true; while (!w.cold && w.min < 60) w.tick(0.05); assert.ok(w.gas < 0.2); return w.min; };
  assert.ok(time(0, 'chill') > 6 && time(1, 'chill') < 11 && time(1, 'chill') - time(0, 'chill') > 2); assert.ok(time(1, 'soak') < 20); const w = new Chill('chill', 0.5); run(w, 5); assert.ok(!w.cold);
});
test('a dead patch sounds lowest, and springs that match cancel', () => {
  for (let s = 1; s < 30; s++) { const l = (n: number) => luck(s, n), bad = hollows(l, 1, 0); assert.ok(bad.length && bad.length < 4); const w = new Tap(bad); PLAY.tap(w); assert.deepEqual([...w.map()].sort(), [...bad].sort()); assert.equal(w.knocked.size, CELLS); const force = (i: number) => 900 + 200 * l(110 + i), j = new Springs(force); PLAY.springs(j); assert.ok(lean(j.cups, force) * 55 <= 0.5, `seed ${s}: ${lean(j.cups, force) * 55}`); assert.ok(lean(matched(force), force) * 55 <= 0.5); }
  const s = new Springs(() => 1000); assert.ok(s.weigh(0) && !s.weigh(1) && s.seat(0, 3) && !s.seat(1, 3)); assert.equal(s.cell, -1); s.lift(0); assert.equal(s.cups[3], -1);
});
test('the servo: lazy, right, nervous, stalled, backward and swapped', () => {
  const go = (o: object, secs = 1.5) => { const w = new Steer({ gain: 20, slew: 11.2, stop: 5.5, runaway: false, flipped: false, stalls: false, off: 0, ...o }, ''); w.stick(5, 0); let top = 0; for (let t = 0; t < secs; t += 0.01) { w.tick(0.01); top = Math.max(top, w.at[0]); } return [w.at[0], top]; };
  assert.ok(Math.abs(go({})[0] - 5) < 0.1 && go({})[1] < 5.1); assert.ok(go({ gain: 60, slew: 40 })[1] > 5.1); assert.ok(go({ gain: 2 })[0] < 4.9); assert.ok(go({ stalls: true })[0] < 1.5); assert.ok(go({ runaway: true })[0] <= -5.5); assert.ok(Math.abs(go({ flipped: true })[0] + 5) < 0.1);
});
test('every new hand job on the rocket can be done well by hand, for any part', () => {
  for (const seed of [2, 7, 19]) {
    const p = new Program(seed); let jobs = 0;
    for (const id of ORDER) {
      const swap: Record<string, any> = {};
      for (const [op] of GOLDEN[id]) { const spec = RECIPES[id].ops.find((o) => o.id === op)!; if (spec.job) { jobs++; swap[op] = GOLDEN[id].filter(([o]) => o === op).at(-1)![1]; } }
      const step = p.step.bind(p); p.step = ((i: RecipeId, op: string, set: any, hand: any) => { const spec = RECIPES[i].ops.find((o) => o.id === op)!; const a = p.state.work[i]; return step(i, op, set, spec.job && a ? played(spec, a.n, set, (n) => luck(a.serial, n)) : hand); }) as typeof p.step;
      const no = make(p, id); p.step = step; assert.equal(no, null, `${seed} ${id}`); assert.deepEqual(p.get(id).faults, [], `${seed} ${id}`); assert.deepEqual(p.badFeatures(id), []); p.accept(id);
    }
    assert.ok(jobs >= 12, String(jobs));
  }
});
test('a weak rim shows in the needle, and only welding it again helps', () => {
  let seen = 0; for (let s = 1; s < 20; s++) { const p = new Program(s); make(p, 's1Tank', { evac: null, rim: null }); const n = { ...p.state.work.s1Tank!.n }, op = RECIPES.s1Tank.ops.find((o) => o.id === 'evac')!; if (!n.rim) continue; seen++; const h = played(op, n, {}, () => 0.5); assert.ok(Number(h.got!.rise) > 0.7); op.run(n, {}, h, { luck: () => 0.5, inherited: [] }); assert.equal(n.pumped, false); assert.ok(RECIPES.s1Tank.faults(n).some((f) => /rim leaked/.test(f.why))); RECIPES.s1Tank.ops.find((o) => o.id === 'rim')!.run(n, {}, h, { luck: () => 0.5, inherited: [] }); op.run(n, {}, played(op, n, {}, () => 0.5), { luck: () => 0.5, inherited: [] }); assert.equal(n.pumped, true); }
  assert.ok(seen > 2);
});
