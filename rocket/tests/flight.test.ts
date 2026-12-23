import test from 'node:test';
import assert from 'node:assert/strict';
import { fly, orbit, TARGET } from '../src/sim/flight';
import type { PartId } from '../src/sim/catalog';
import { perfect } from './helpers';

test('a perfect rocket reaches a 300 km orbit on believable numbers', () => {
  const f = fly(perfect().state);
  assert.ok(f.ok, f.cause); assert.ok(Math.abs(f.perigee - TARGET) < 15e3 && Math.abs(f.apogee - TARGET) < 30e3, `${f.perigee} ${f.apogee}`);
  const sep = f.samples.find((s) => s.stage === 2)!;
  assert.ok(sep.t > 100 && sep.t < 170 && sep.h > 50e3 && sep.h < 110e3, JSON.stringify(sep));
  assert.ok(Math.max(...f.samples.map((s) => s.q)) < 45e3);
});
test('a smaller time step gives the same flight', () => {
  const [a, b] = [fly(perfect().state, 0.1), fly(perfect().state, 0.025)];
  assert.ok(b.ok); assert.ok(Math.abs(a.perigee - b.perigee) < 5e3); assert.ok(Math.abs(a.events.at(-1)!.t - b.events.at(-1)!.t) < 3);
});
test('a circular orbit reads as circular', () => {
  const r = 6.671e6, o = orbit(r, 0, 0, Math.sqrt(3.986004418e14 / r)); assert.ok(Math.abs(o.apogee - o.perigee) < 1 && Math.abs(o.perigee - 300e3) < 1);
});
const cases: [PartId, string, number, RegExp][] = [
  ['s1Engines', 'throat', 52.2, /burned through/], ['computer', 'joints', 7, /Flight computer/], ['s1Tank', 'wall', 1.8, /burst/], ['s1Tank', 'flaw', 0.9, /burst/],
  ['interstage', 'holes', 0.6, /did not separate/], ['loxFlange', 'groove', 0.115, /leaked/], ['s2Tank', 'wall', 1.3, /burst/], ['s2Engine', 'mix', 3.6, /burned through/], ['fairing', 'gap', 0.8, /jammed/],
];
for (const [id, feature, value, cause] of cases) test(`${id} ${feature} ${value} loses the mission and says so`, () => {
  const p = perfect(); p.get(id).measured[feature] = value; const f = fly(p.state);
  assert.ok(!f.ok); assert.match(f.cause!, cause); assert.ok(f.why); assert.ok(f.samples.length);
});
test('a loose bolt starts a fire', () => { const p = perfect(); p.state.bolts[2] = 0; p.state.bolts[3] = 0; assert.match(fly(p.state).cause!, /leaked/); });
test('hardware just out of tolerance gets away with it, and heavy tanks burn longer', () => {
  const p = perfect(); p.get('s1Tank').measured.wall = 1.89; assert.ok(fly(p.state).ok);
  const heavy = perfect(); heavy.get('s1Tank').measured.wall = 4;
  assert.ok(fly(heavy.state).events.at(-1)!.t > fly(perfect().state).events.at(-1)!.t + 2);
});
