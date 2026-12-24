import test from 'node:test';
import assert from 'node:assert/strict';
import { PARTS, inTolerance } from '../src/sim/catalog';
import { Program, YOU, load, save, type Order } from '../src/sim/program';
import { parseCommand } from '../src/sim/command';
import { fly } from '../src/sim/flight';
import { perfect } from './helpers';
import { teach } from './golden';

const run = (p: Program, seconds: number) => { for (let i = 0; i < seconds * 10; i++) p.tick(0.1); };

test('once taught, robots build a whole rocket while the player only inspects, and it reaches orbit', () => {
  for (let seed = 1; seed <= 25; seed++) {
    const p = new Program(seed); teach(p);
    for (const [id, order] of [['ada', 'structures'], ['bolt', 'engines'], ['kit', 'avionics']] as [string, Order][]) p.order(id, order);
    let t = 0;
    for (; t < 1500 && !p.complete(); t++) {
      run(p, 1);
      for (const { id } of PARTS) if (p.get(id).status === 'inspect') p.badFeatures(id).length ? p.reject(id) : p.accept(id);
      if (PARTS.every(({ id, sub }) => sub || ['ready', 'installing', 'installed'].includes(p.get(id).status))) p.order('ada', 'assembly');
    }
    assert.ok(p.complete(), `seed ${seed} never finished`);
    for (const spec of PARTS) for (const f of spec.features) assert.ok(inTolerance(f, p.get(spec.id).measured[f.id]));
    const f = fly(p.state);
    assert.ok(f.ok, `seed ${seed}: ${f.cause}, ${f.why}`);
  }
});

test('robots make mistakes often enough that inspection matters, and rework leaves good sizes alone', () => {
  let bad = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const p = new Program(seed); p.order('ada', 'loxFlange'); run(p, 40);
    assert.equal(p.get('loxFlange').status, 'inspect');
    if (!p.badFeatures('loxFlange').length) continue;
    bad++;
    const before = { ...p.get('loxFlange').measured }, wrong = p.badFeatures('loxFlange').map((f) => f.id);
    p.reject('loxFlange'); p.order('ada', 'loxFlange'); run(p, 20);
    for (const k of Object.keys(before)) if (!wrong.includes(k)) assert.equal(p.get('loxFlange').measured[k], before[k]);
  }
  assert.ok(bad > 2 && bad < 40, `${bad} of 60`);
});

test('two robots never take the same part, and stopping one puts its part back', () => {
  const p = new Program(3); p.order('ada', 'avionics'); p.order('bolt', 'avionics'); p.tick(0.1);
  assert.notEqual(p.state.robots[0].job!.part, p.state.robots[1].job!.part);
  const id = p.state.robots[0].job!.part; p.order('ada', null);
  assert.equal(p.get(id).status, 'todo'); assert.equal(p.state.robots[0].job, null);
});

test('a part made by hand is kept from robots and still needs inspection', () => {
  const p = new Program(3); assert.ok(p.claim('loxFlange')); p.order('ada', 'loxFlange'); run(p, 30);
  assert.equal(p.get('loxFlange').maker, YOU);
  assert.ok(!p.install('loxFlange'));
  p.submit('loxFlange', { od: 4, hub: 1.75, thickness: 0.5, groove: 0.106, finish: 32 });
  assert.deepEqual(p.badFeatures('loxFlange').map((f) => f.id), ['groove']);
  p.accept('loxFlange'); assert.ok(p.get('loxFlange').waived);
});

test('a robot cannot take over a part the player holds', () => {
  const p = new Program(3); p.order('ada', 'loxFlange'); p.tick(0.1); assert.ok(!p.claim('loxFlange')); assert.ok(!p.submit('loxFlange', {}));
});

test('parts go on in order, and pulling one takes off what depends on it', () => {
  const p = perfect(); assert.ok(p.complete());
  assert.ok(p.rollOut()); assert.ok(!p.pull('s2Tank'), 'not on the pad'); p.revert();
  p.pull('loxFlange');
  for (const id of ['loxFlange', 's2Engine', 'interstage'] as const) assert.equal(p.get(id).status, 'ready');
  assert.ok(p.installed('s1Tank') && p.installed('fairing'));
  assert.deepEqual(p.state.bolts, [0, 0, 0, 0, 0, 0]);
  assert.ok(!p.canInstall('s2Engine')); assert.ok(!p.rollOut());
});

test('saves round trip, and damaged saves are ignored', () => {
  const m = new Map<string, string>();
  const store = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) } as unknown as Storage;
  const p = new Program(9); p.order('ada', 'loxFlange'); run(p, 3); p.claim('computer'); save(store, p.state);
  const back = load(store)!; assert.deepEqual(back.robots, p.state.robots); assert.equal(back.parts.computer.status, 'todo');
  for (const k of m.keys()) m.set(k, '{"seed":1}'); assert.equal(load(store), undefined);
  for (const k of m.keys()) m.set(k, '{{'); assert.equal(load(store), undefined); assert.equal(load(undefined), undefined);
});

test('spoken orders', () => {
  const r = new Program(1).state.robots;
  const say = (s: string) => parseCommand(s, r, ['kit']);
  assert.deepEqual(say('Hey Ada, go work on the structures!'), { robots: ['ada'], order: 'structures' });
  assert.deepEqual(say('bolt and kit, build the engines'), { robots: ['bolt', 'kit'], order: 'engines' });
  assert.deepEqual(say('make the second stage engine'), { robots: ['kit'], order: 's2Engine' });
  assert.deepEqual(say('Ada build the stage 1 tanks'), { robots: ['ada'], order: 's1Tank' });
  assert.deepEqual(say('kit do the circuit board'), { robots: ['kit'], order: 'computer' });
  assert.deepEqual(say('everybody put the rocket together'), { robots: ['ada', 'bolt', 'kit'], order: 'assembly' });
  assert.deepEqual(say('stop'), { robots: ['ada', 'bolt', 'kit'], order: null });
  assert.deepEqual(say('Ada stop'), { robots: ['ada'], order: null });
  assert.equal(say('what a lovely day'), null);
});
