import test from 'node:test';
import assert from 'node:assert/strict';
import { Program } from '../src/sim/program';
import { jobFor, startRig, type Rig } from '../src/sim/rigs';
import { bladeFor } from '../src/sim/rigs-shop';
import { RECIPES } from '../src/sim/shop';
import type { RecipeId, Rigged, Settings } from '../src/sim/shop/process';
import { ORDER, make, type Do } from './golden';
import { CAREFUL, operate } from './operators';

/** The eight machines that feed the others and check them, on real parts. */
type Meddle = (r: Rig) => void;
/** Do one step on its machine, by a careful person with one bad habit. */
function run(p: Program, id: RecipeId, op: string, set: Settings, meddle: Meddle = () => {}): Rigged {
  const a = p.state.work[id], job = jobFor(id, op, set, a?.n ?? {}); assert.ok(job, `${id}/${op} has a machine`);
  const r = startRig(job.kind, job.plan, a?.serial ?? p.state.seed, job.there); try { operate(r, (q, g, s) => { const d = CAREFUL[job.kind](q, g, s); meddle(q); return d; }, 250); } catch { /* it never got there */ } return r.finish();
}
/** Make every part by the book, with one step done on its machine by someone careless. */
function spoiled(id: RecipeId, op: string, meddle: Meddle, seed = 3): string[] {
  const p = new Program(seed), step = p.step.bind(p); for (const q of ORDER.slice(0, ORDER.indexOf(id))) { make(p, q); p.accept(q); }
  p.step = (i, o, set, hand) => i === id && o === op ? step(i, o, set, { cover: 1, pace: 0, steady: 1, rig: run(p, i, o, set, meddle) }) : step(i, o, set, hand);
  const no = make(p, id); return no ? [no] : p.get(id).faults!.map((f) => `${f.step}: ${f.why}`);
}
const HABITS: [RecipeId, string, string, Meddle, RegExp][] = [
  ['downcomer', 'flange', 'pushes the saw too hard', (r) => { if (r.at('feed')) r.put('feed', 0.68); }, /sawn crooked/], ['downcomer', 'flange', 'barely pushes the saw', (r) => r.put('feed', 0.06), /hard skin/], ['injector', 'blank', 'saws too fast and dry', (r) => { if (r.at('speed')) r.put('speed', 90); r.put('wet', 0); }, /lost its teeth/],
  ['s1Tank', 'disk', 'hurries the water jet', (r) => { if (r.at('go')) r.put('go', 1); }, /sloping edge|right through/], ['s1Tank', 'domes', 'leans on the spinning roller', (r) => { if (r.at('push') > 0.5) r.put('push', 1); }, /spun thin/], ['s1Tank', 'domes', 'leaves the torch on', (r) => r.put('torch', 1), /grains grew/],
  ['interstage', 'bend', 'bends along the grain', (r) => r.put('across', 0), /cracks along the bends/], ['fuelLine', 'bend', 'forgets the boost', (r) => r.put('boost', 0), /fifth of its wall/], ['fuelLine', 'bend', 'runs the mandrel dry', (r) => r.put('oil', 0), /without oil/], ['fuelLine', 'bend', 'boosts too much', (r) => { if (r.at('arm')) r.put('boost', 1); }, /ripples/],
];
for (const [id, op, what, meddle, says] of HABITS) test(`${id}/${op}: someone who ${what} finds out in flight`, () => { const got = spoiled(id, op, meddle); assert.ok(got.some((w) => says.test(w)), JSON.stringify(got)); });

test('a spoiled measurement is not a fault in the part', () => {
  assert.deepEqual(spoiled('chamber', 'coupon', (r) => r.put('clip', 1)), []); assert.deepEqual(spoiled('injector', 'flow', (r) => r.put('bleed', 1)), []);
});
/** A tank whose first plate is weaker than its papers. */
const weak = (): [Program, number] => { for (let seed = 1; seed < 60; seed++) { const p = new Program(seed); p.step('s1Tank', 'plate', { metal: '2219-T87 aluminum' }); if (p.state.work.s1Tank!.n.weak) return [p, seed]; } throw new Error('no weak plate'); };
test('some plates are weaker than their papers. A slow pull shows it, a fast one flatters it, and nobody tells you', () => {
  const [p, seed] = weak(), yields = (m?: Meddle) => Number(run(p, 's1Tank', 'sample', {}, m).saw!.match(/\d+/)![0]);
  assert.ok(yields() < 345, String(yields())); assert.ok(yields((r) => { if (r.on('clip')) r.put('pull', 0.9); }) > 352, 'too fast, and the bad plate looks good');
  const skip = (change: Record<string, Do | null>) => { const q = new Program(seed); make(q, 's1Tank', change); return q.get('s1Tank').faults!.map((f) => f.why).join(); };
  assert.match(skip({ sample: null }), /weaker than its papers/); assert.equal(skip({}), '');
  let n = 0; for (let s = 1; s <= 60; s++) { const q = new Program(s); q.step('s1Tank', 'plate', { metal: '2219-T87 aluminum' }); if (q.state.work.s1Tank!.n.weak) n++; } assert.ok(n > 8 && n < 30, `${n} of 60`);
});
test('a disk too small gives a short dome, one too big does not fit the lathe, and cold full strength plate tears', () => {
  const at = (across: number, how = 'Form it soft, then age it') => { const p = new Program(3); p.step('s1Tank', 'plate', { metal: '2219-T87 aluminum' }); p.step('s1Tank', 'mill', { wall: 2, land: 2.2, wide: 1.5 }); assert.match(p.step('s1Tank', 'domes', { how })!.saw, /nothing to spin/); p.step('s1Tank', 'disk', { across }); return p.step('s1Tank', 'domes', { how })!; };
  assert.match(at(1.2).saw, /short/); assert.match(at(1.7).saw, /too wide/); assert.match(at(1.41).saw, /Three domes/); assert.equal(at(1.41, 'Spin it cold at full strength').scrap, 'The dome split on the spinning lathe.');
  const p = new Program(3); p.step('s1Tank', 'plate', { metal: '2219-T87 aluminum' }); p.step('s1Tank', 'mill', { wall: 2, land: 2.2, wide: 1.5 }); p.step('s1Tank', 'disk', { across: 1.41 }); assert.equal(run(p, 's1Tank', 'domes', { how: 'Spin it cold at full strength' }).scrap, 'The dome split on the spinning lathe.');
});
test('stringers: hard sheet cracks over any nose in the shop, soft sheet does not, and the angle is what you left', () => {
  const p = new Program(3); for (const q of ORDER.slice(0, ORDER.indexOf('interstage'))) { make(p, q); p.accept(q); }
  assert.match(p.step('interstage', 'skin', { kind: 'Skin with stringers', metal: '7075-T6 aluminum' })!.saw, /flat strips/); const set = (temper: string) => ({ temper, nose: 10, angle: 90 });
  assert.match(run(p, 'interstage', 'bend', set('As it comes, at full strength')).scrap ?? run(p, 'interstage', 'bend', set('As it comes, at full strength')).marks.join(), /split|too sharp/); assert.deepEqual(run(p, 'interstage', 'bend', set('Soft, then heat treat')).marks, []);
  const f = (change: Record<string, Do | null>) => { const q = new Program(3); for (const i of ORDER.slice(0, ORDER.indexOf('interstage'))) { make(q, i); q.accept(i); } make(q, 'interstage', change); return q.get('interstage').faults!.map((x) => x.why).join(); };
  assert.match(f({ bend: null }), /never bent/); assert.match(f({ bend: ['bend', { temper: 'Soft, then heat treat', nose: 10, angle: 80 }] }), /80°, not 90/); assert.match(f({ bend: ['bend', { temper: 'As it comes, at full strength', nose: 20, angle: 90 }] }), /metal that hard/);
  p.scrap('interstage'); p.step('interstage', 'skin', { kind: 'Plain sheet', metal: '7075-T6 aluminum' }); assert.match(p.step('interstage', 'bend', set('Soft, then heat treat'))!.saw, /no stringers/);
});
test('a tube is bent on the machine only with a mandrel. Putting it back in does not take the harm out', () => {
  const p = new Program(3); make(p, 's1Tank'); p.accept('s1Tank'); p.step('fuelLine', 'tube', { metal: '304L stainless', wall: 0.05 });
  assert.equal(jobFor('fuelLine', 'bend', { radius: 3, fill: 'Sand' }, {}), undefined); const set = { radius: 3, fill: 'Mandrel' }, hand = (rig: Rigged) => ({ cover: 1, pace: 0, steady: 1, rig });
  p.step('fuelLine', 'bend', set, hand(run(p, 'fuelLine', 'bend', set, (r) => r.put('boost', 0)))); const n = p.state.work.fuelLine!.n; assert.equal(n['mark.bend'], 'thinned'); assert.ok(Math.abs(Number(n.angle) - 90) < 1.25, String(n.angle));
  p.step('fuelLine', 'bend', set, hand(run(p, 'fuelLine', 'bend', set))); assert.match(String(p.state.work.fuelLine!.n['mark.bend']), /thinned/);
  const tight = run(p, 'fuelLine', 'bend', { radius: 1.5, fill: 'Mandrel' }); void tight; p.scrap('fuelLine'); p.step('fuelLine', 'tube', { metal: '304L stainless', wall: 0.05 }); assert.ok(run(p, 'fuelLine', 'bend', { radius: 1.5, fill: 'Mandrel' }).marks.includes('thinned'), 'a tight bend thins the wall whatever you do');
});
test('the flow bench tells the truth to a careful person and fools a hasty one', () => {
  const p = new Program(3); for (const q of ORDER.slice(0, ORDER.indexOf('injector'))) { make(p, q); p.accept(q); } make(p, 'injector'); const set = { back: 300 }, n = p.state.work.injector!.n, drop = (m?: Meddle) => { const rig = run(p, 'injector', 'flow', set, m), op = RECIPES.injector.ops.find((o) => o.id === 'flow')!; return String(op.run({ ...n }, { ...set, ...rig.set }, { cover: 1, pace: 0, steady: 1, rig }, { luck: () => 0.5, inherited: [] })); };
  const pct = (s: string) => Number(s.match(/\d+/)![0]), real = pct(String(RECIPES.injector.ops.find((o) => o.id === 'flow')!.run({ ...n }, set, { cover: 1, pace: 0, steady: 1 }, { luck: () => 0.5, inherited: [] })));
  assert.ok(Math.abs(pct(drop()) - real) <= 5, `${drop()} ${real}`); assert.ok(pct(drop((r) => { r.put('bleed', 0); if (r.at('pump') > 0 && r.time > 3) r.put('catch', r.time < 25 ? 1 : 0); })) > real + 15, 'air in the line'); assert.match(drop((r) => { r.put('back', 1); r.put('catch', r.time < 30 ? 1 : 0); }), /glass rods/);
});
test('the scanner finds pores in a blank only if you find them', () => {
  const at = (porous: boolean, m?: Meddle) => { const r = startRig('scanner', { grid: 0.1 }, 5, { porous }); try { operate(r, (q, g, s) => { const d = CAREFUL.scanner(q, g, s); m?.(q); return d; }, 200); } catch { /* */ } return r.finish(); };
  assert.equal(at(true).set.grid, 0.1); assert.equal(at(false).set.grid, 0.1); assert.equal(at(true, (r) => r.put('mark', 0)).set.grid, 1); assert.match(at(false).saw!, /Nothing marked/); assert.match(at(true).saw!, /The echo there/);
});
test('every metal on the saw has its own speed', () => { assert.deepEqual(['347 stainless bar', 'Pure copper', '4130 steel, bare', 'Aluminum 2219', 'Inconel 718'].map(bladeFor), [45, 120, 60, 300, 25]); });
