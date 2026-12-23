import test from 'node:test';
import assert from 'node:assert/strict';
import { PARTS } from '../src/sim/catalog';
import { fly } from '../src/sim/flight';
import { Program, load, save } from '../src/sim/program';
import { RECIPES } from '../src/sim/shop';
import { mentor, start, type RecipeId } from '../src/sim/shop/process';
import { make, ORDER, teach, type Do } from './golden';

/** Hand-made parts, with every other part dead on. */
function rocket(p: Program): Program {
  for (const spec of PARTS) {
    if (p.get(spec.id).status === 'ready') continue;
    if (spec.id === 's1Engines' || !p.state.work[spec.id as RecipeId]) p.submit(spec.id, Object.fromEntries(spec.features.map((f) => [f.id, f.max ? f.max / 2 : f.nominal])));
    p.accept(spec.id);
    if (spec.id === 's1Engines') p.get('s1Engines').faults = p.state.taught.s2Engine?.faults;
  }
  for (const { id } of PARTS) p.install(id);
  p.state.bolts.fill(100); return p;
}

test('careful work passes inspection, hides nothing and flies, whatever the luck', () => {
  for (let seed = 1; seed <= 80; seed++) {
    const p = new Program(seed); teach(p);
    for (const id of ORDER) assert.deepEqual(p.get(id).faults, [], `seed ${seed} ${id}`);
    if (seed <= 5) { const f = fly(rocket(p).state); assert.ok(f.ok, `${f.cause} ${f.why}`); }
  }
});

/** One mistake, and what it does in the end. `scrap` means the shop finds out first. */
const wrong: [RecipeId, string, Do | null, RegExp][] = [
  ['downcomer', 'flange', ['flange', { blank: '321 bar stock' }], /slag/], ['downcomer', 'edges', ['edges', { brush: 'Carbon steel brush', wipe: 'Acetone' }], /iron/], ['downcomer', 'stock', ['stock', { metal: 'Ti-5Al-2.5Sn titanium' }], /cannot be welded/],
  ['downcomer', 'gloves', null, /bare hands/], ['downcomer', 'form', ['form', { metal: '321 stainless', how: 'Roll formed', wall: 0.011, folds: 12 }], /0\.010/], ['downcomer', 'liner', null, /ring/], ['downcomer', 'liner', ['liner', { how: 'Liner welded at both ends' }], /both ends/], ['downcomer', 'liner', ['liner', { how: 'Liner welded at the downstream end' }], /faced the flow/],
  ['downcomer', 'proof', ['proof', { fluid: 'De-ionized water', psi: 150, cycles: 5, min: 2 }], /180 psi/], ['downcomer', 'proof', ['proof', { fluid: 'Tap water', psi: 180, cycles: 5, min: 2 }], /tap water/], ['downcomer', 'brace', null, /bent too far/], ['downcomer', 'unbrace', null, /strongback was still on/],
  ['downcomer', 'insulate', null, /flashed/], ['downcomer', 'bubble', ['bubble', { at: 'At the top' }], /flashed/], ['downcomer', 'clean', null, /oxygen/], ['downcomer', 'clean', ['clean', { with: 'Filtered oxygen-grade solvent', rinse: 40 }], /chip/], ['downcomer', 'bag', null, /left open/], ['downcomer', 'bag', ['bag', { how: 'Rags in the openings' }], /Oil/],
  ['downcomer', 'join', ['join', { amps: 75 }, { cover: 1, pace: 6, steady: 1 }], /sagged/], ['downcomer', 'form', ['form', { metal: '321 stainless', how: 'Formed with water pressure', wall: 0.014, folds: 5 }], /had to move/], ['downcomer', 'trim', ['trim', { at: 0.1 }], /burst|pinhole/],
  ['design', 'inject', ['inject', { drop: 3 }], /5%/], ['design', 'quiet', ['quiet', { cavity: 20 }], /39 mm/], ['design', 'cool', ['cool', { count: 60, width: 1.5, depth: 3, wall: 1.2 }], /soft/],
  ['injector', 'manifold', ['manifold', { web: 0.05 }], /0\.100/], ['injector', 'deburr', ['deburr', { how: 'Polish only' }], /burr/], ['injector', 'ream', ['ream', { dia: 0.095, land: 0.2 }], /diameters long/], ['injector', 'ream', ['ream', { dia: 0.08, land: 0.45 }], /% of its design/],
  ['injector', 'entry', null, /% of its design/], ['injector', 'tip', ['tip', { angle: 12, recess: 0.15 }], /5°/], ['injector', 'tip', ['tip', { angle: 4, recess: 0.3 }], /too far back/], ['injector', 'prep', null, /wetting/], ['injector', 'load', ['load', { alloy: 'Nickel-gold', gap: 0.006, joint: 'Single' }], /never bonded/],
  ['injector', 'furnace', ['furnace', { air: 'Hydrogen', dew: -40, temp: 1800, hold: 10, swap: 500 }], /never bonded/], ['injector', 'bend', null, /off center/], ['injector', 'face', ['face', { fix: 'Braze it', holes: 'Spark erosion', slack: 0.02 }], /pores/], ['injector', 'face', ['face', { fix: 'Small spot welds', holes: 'Milling', slack: 0.02 }], /smeared/],
  ['chamber', 'liner', ['liner', { metal: '347 stainless' }], /melted/], ['chamber', 'deburr', null, /blocked/], ['chamber', 'fill', ['fill', { finish: 'Leave the wax proud' }], /came off/], ['chamber', 'silver', null, /came off/], ['chamber', 'gloves', null, /came off/], ['chamber', 'activate', ['activate', { how: 'Anodic clean in sulfuric acid', wait: 30 }], /came off/],
  ['chamber', 'plate', ['plate', { density: 90, hours: 36, nights: 'Keep it running' }], /brittle/], ['chamber', 'plate', ['plate', { density: 25, hours: 130, nights: 'Switch off and go home' }], /overnight/], ['chamber', 'melt', ['melt', { temp: 250, hours: 10, flush: 'Hot water' }], /blocked/], ['chamber', 'manifolds', ['manifolds', { how: 'Arc weld to the nickel' }], /joining cracked/], ['chamber', 'proof', null, /1920/],
];
for (const [id, step, swap, why] of wrong) test(`${id}: ${step} ${swap ? JSON.stringify(swap[1]) : 'skipped'}`, () => {
  const p = new Program(4);
  for (const n of ORDER.slice(0, ORDER.indexOf(id))) { assert.equal(make(p, n), null); p.accept(n); }
  const no = make(p, id, { [step]: swap });
  if (no) { assert.match(no, why); return; }
  assert.ok(p.get(id).faults!.some((f) => why.test(f.why)), JSON.stringify(p.get(id).faults)); p.accept(id);
  // Fitted to an engine without a hot fire to catch it, it loses the rocket.
  if (id === 'downcomer') { const f = fly(rocket(p).state); assert.ok(!f.ok); assert.ok(p.get(id).faults!.some((x) => x.head === f.cause)); }
});

const badStart: [string, Do | null, RegExp][] = [['timing', ['timing', { first: 'Oxygen', lead: 200, spark: 300 }], /Oxygen got in first/], ['timing', ['timing', { first: 'Fuel', lead: 600, spark: 300 }], /pooled/], ['purge', null, /drifted|bubble/], ['join', ['join', { seal: 'Soft O-ring in a step', order: 'Star pattern, three passes', torque: 200 }], /cannot live/], ['trim', ['trim', { dia: 0.24 }], /mixture ratio/], ['after', null, /Water from the last test/]];
for (const [step, swap, why] of badStart) test(`hot fire: ${step} ${swap ? JSON.stringify(swap[1]) : 'skipped'} wrecks the engine and the parts in it`, () => {
  const p = new Program(4); for (const n of ORDER.slice(0, 4)) { make(p, n); p.accept(n); }
  assert.match(make(p, 's2Engine', { [step]: swap }) ?? 'survived', why);
  assert.equal(p.get('injector').status, 'todo'); assert.equal(p.get('chamber').status, 'todo');
});

test('a short burn hides a fault that a long burn finds, and an untested engine quits in flight', () => {
  const setup = () => { const p = new Program(4); for (const n of ORDER.slice(0, 4)) { make(p, n, n === 'injector' ? { tip: ['tip', { angle: 12, recess: 0.15 }] } : {}); p.accept(n); } return p; };
  assert.match(make(setup(), 's2Engine')!, /5° at most/);
  const p = setup(); assert.equal(make(p, 's2Engine', { fire: ['fire', { secs: 5 }] }), null);
  const f = fly(rocket(p).state); assert.ok(!f.ok); assert.match(f.cause!, /post tips/); assert.match(f.why!, /Cut the post tips/);
});

test('water hides a pinhole from the leak test', () => {
  let hidden = 0;
  for (let seed = 1; seed < 30; seed++) {
    const p = new Program(seed); make(p, 'downcomer', { dry: null, repair: null });
    const saw = p.state.work.downcomer!.log.filter((e) => e.op === 'leak').map((e) => e.saw);
    assert.ok(saw.every((s) => s === 'The needle does not move.'));
    if (p.get('downcomer').faults!.some((f) => /No test caught it/.test(f.why))) hidden++;
  }
  assert.ok(hidden > 2, String(hidden));
});

test('robots cannot make what you have not made, then copy you, mistakes and all', () => {
  const p = new Program(5); p.order('ada', 'downcomer'); for (let i = 0; i < 50; i++) p.tick(1);
  assert.equal(p.get('downcomer').status, 'todo');
  p.order('ada', null); make(p, 'downcomer', { gloves: null }); p.accept('downcomer');
  const lesson = p.state.taught.downcomer!; p.state = { ...new Program(6).state, taught: p.state.taught };
  p.order('ada', 'downcomer'); for (let i = 0; i < 100; i++) p.tick(1);
  assert.equal(p.get('downcomer').maker, 'Ada'); assert.deepEqual(p.get('downcomer').faults, lesson.faults); assert.ok(lesson.faults.length);
});

test('a changed design no longer fits parts made to the old one', () => {
  const p = new Program(4); for (const n of ORDER.slice(0, 4)) { make(p, n); p.accept(n); }
  p.reopen('design'); p.reject('design'); make(p, 'design', { inject: ['inject', { drop: 18 }] }); p.accept('design');
  assert.match(make(p, 's2Engine')!, /design was changed/);
});

test('half-finished work survives a save, and nothing tells you off', () => {
  const m = new Map<string, string>(), store = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) } as unknown as Storage;
  const p = new Program(7); assert.equal(p.step('injector', 'blank', {}), null, 'no design yet');
  p.step('downcomer', 'form', { metal: '321 stainless', how: 'Roll formed', wall: 0.008, folds: 10 }); save(store, p.state);
  const back = new Program(load(store)!); assert.equal(back.get('downcomer').status, 'making'); assert.deepEqual(back.state.work, p.state.work);
  assert.equal(back.handIn('downcomer'), 'There is no tube on the bench.');
  assert.match(mentor(RECIPES.downcomer, back.state.work.downcomer!), /^Pick the tube metal/);
  for (const r of Object.values(RECIPES)) for (const op of r.ops) { assert.ok(op.tip); for (const k of Object.keys(start(op))) assert.ok(op.knobs.some((q) => q.id === k)); assert.equal(r.ops.filter((o) => o.id === op.id).length, 1); }
});
