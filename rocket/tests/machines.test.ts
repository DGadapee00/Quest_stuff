import test from 'node:test';
import assert from 'node:assert/strict';
import { inTolerance, part } from '../src/sim/catalog';
import { Lathe, type Preset } from '../src/sim/lathe';
import { Board } from '../src/sim/solder';
import { BOLTS, LEAK_LIMIT, boltState, leakRate, turnBolt } from '../src/sim/joint';

const DT = 1 / 72;
const feed = (l: Lathe, axis: 'x' | 'z', to: number, speed: number) => {
  for (let i = 0; i < 20000 && Math.abs(l[axis] - to) > 1e-6 && !l.broken; i++) {
    const d = Math.max(-speed * DT, Math.min(speed * DT, to - l[axis]));
    l.move(axis === 'x' ? d : 0, axis === 'z' ? d : 0, DT);
  }
};
const at = (l: Lathe, p: Preset, x: number, z: number) => { l.go(p); l.x = x; l.z = z; };

function good(): Lathe {
  const l = new Lathe(); l.running = true;
  at(l, 'od', 2, 0.56); feed(l, 'z', -0.06, 0.04);
  at(l, 'hub', 0.875, 1.03); feed(l, 'z', 0.55, 0.04);
  at(l, 'shoulder', 2.1, 0.5); feed(l, 'x', 0.875, 0.15);
  l.go('groove'); feed(l, 'z', 0.1, 0.02);
  return l;
}

test('a careful machinist turns a flange that passes every size', () => {
  const l = good(); assert.ok(!l.broken);
  const m = l.measure() as Record<string, number>;
  for (const f of part('loxFlange').features.filter((q) => q.id !== 'holes')) assert.ok(inTolerance(f, m[f.id]), `${f.id} ${m[f.id]}`);
});
test('the raw blank fails', () => {
  const m = new Lathe().measure() as Record<string, number>;
  assert.ok(part('loxFlange').features.filter((f) => f.id !== 'finish' && f.id !== 'holes').every((f) => !inTolerance(f, m[f.id])));
});
test('feeding too fast leaves chatter, and a light pass cleans it up', () => {
  const l = new Lathe(); l.running = true;
  at(l, 'od', 2.005, 0.56); feed(l, 'z', -0.06, 0.6);
  assert.ok(!l.broken); assert.ok(l.measure().finish > 63);
  at(l, 'od', 2, 0.56); feed(l, 'z', -0.06, 0.05); assert.equal(l.measure().finish, 32);
});
test('ramming the shoulder or a stopped part breaks the insert, not the simulation', () => {
  const l = new Lathe(); l.running = true; at(l, 'hub', 0.875, 1.03); feed(l, 'z', 0, 0.3); assert.ok(l.broken);
  l.go('hub'); assert.ok(!l.broken);
  const still = new Lathe(); at(still, 'od', 2, 0.56); feed(still, 'z', 0, 0.04); assert.ok(still.broken); assert.equal(still.measure().od, 4.06);
});
test('one sudden sweep cannot skip over metal', () => {
  const l = new Lathe(); l.running = true; at(l, 'od', 2, 0.56); l.move(0, -0.62, 0.5); assert.equal(l.radius[60], 2);
});
test('a joint is good only when the pin is hot before the solder goes on', () => {
  const b = new Board(), on = new Set([0]), off = new Set<number>();
  for (let t = 0; t < 1; t += DT) b.step(DT, on, off);
  for (let t = 0; t < 0.9; t += DT) b.step(DT, on, on);
  assert.equal(b.state(0), 'good');
  for (let t = 0; t < 1.2; t += DT) b.step(DT, on, on); assert.equal(b.state(0), 'bridged');
  b.wick(0); assert.equal(b.state(0), 'empty');
  const cold = new Set([1]); for (let t = 0; t < 0.4; t += DT) b.step(DT, cold, cold); b.step(DT, off, off); assert.equal(b.state(1), 'cold');
  const burn = new Set([2]); for (let t = 0; t < 6; t += DT) b.step(DT, burn, off); assert.equal(b.state(2), 'lifted'); b.wick(2); assert.equal(b.state(2), 'lifted');
  for (let t = 0; t < 2; t += DT) b.step(DT, off, new Set([3])); assert.equal(b.state(3), 'empty'); assert.equal(b.good(), 0);
});
test('bolts ratchet, and stretch if overdone', () => {
  assert.equal(turnBolt(50, -1), 50); assert.equal(boltState(turnBolt(0, 2.1)), 'good'); assert.equal(boltState(turnBolt(150, 1)), 'broken'); assert.equal(turnBolt(-1, 1), -1);
});
test('leaks come from loose bolts, a deep groove or a rough one', () => {
  const tight = Array(BOLTS).fill(100);
  assert.ok(leakRate(0.1, 32, tight) < LEAK_LIMIT);
  assert.ok(leakRate(0.106, 32, tight) > leakRate(0.1, 32, tight));
  assert.ok(leakRate(0.1, 250, tight) > LEAK_LIMIT); assert.ok(leakRate(0.12, 32, tight) > LEAK_LIMIT);
  assert.ok(leakRate(0.1, 32, [0, 100, 100, 100, 100, 100]) > LEAK_LIMIT * 5);
});
