import test from 'node:test';
import assert from 'node:assert/strict';
import { inTolerance, part } from '../src/sim/catalog';
import { Lathe, type Preset } from '../src/sim/lathe';
import { Board, GROUND } from '../src/sim/solder';
import { luck } from '../src/sim/shop/process';
import { BOLTS, LEAK_LIMIT, LUBES, boltState, greased, leakRate, openSeal, swing, turnBolt, type Lube } from '../src/sim/joint';

import { perfect } from './helpers';
import { fly } from '../src/sim/flight';
import { clue } from '../src/sim/clues';
import type { ModeId } from '../src/sim/modes';

const DT = 1 / 72;
const feed = (l: Lathe, axis: 'x' | 'z', to: number, speed: number) => {
  for (let i = 0; i < 20000 && Math.abs(l[axis] - to) > 1e-6 && !l.broken; i++) {
    const d = Math.max(-speed * DT, Math.min(speed * DT, to - l[axis]));
    l.move(axis === 'x' ? d : 0, axis === 'z' ? d : 0, DT);
  }
};
const at = (l: Lathe, p: Preset, x: number, z: number) => { l.go(p); l.x = x; l.z = z; };

function good(): Lathe {
  const l = new Lathe(); l.running = l.coolant = true;
  at(l, 'od', 2, 0.56); feed(l, 'z', -0.06, 0.04);
  l.rpm = 2200; at(l, 'hub', 0.875, 1.03); feed(l, 'z', 0.55, 0.04);
  l.rpm = 1000; at(l, 'shoulder', 2.1, 0.5); feed(l, 'x', 0.875, 0.15);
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

/** A real blank: off center, with a readout that lies until something is measured. */
const real = (seed: number): Lathe => { let n = 0; const l = new Lathe(() => luck(seed, n++)); l.coolant = true; return l; };
/** Move until the readout says `to`. */
const dialed = (l: Lathe, axis: 'x' | 'z', to: number, speed: number) => feed(l, axis, l[axis] + to - l.dial[axis], speed);
const center = (l: Lathe) => { for (let k = 0; k < 40; k++) { let best = -1, at = 0; for (let i = 0; i < 180; i++) { l.spin = (i * Math.PI) / 90; if (l.needle > best) { best = l.needle; at = l.spin; } } if (best < 0.0005) return; l.spin = at; l.tap(best > 0.003); } };
test('a real blank comes out right when it is centered, skimmed, measured and then cut to size', () => {
  for (let seed = 1; seed < 12; seed++) {
    const l = real(seed); center(l); assert.ok(l.eccentric < 0.001, `${l.eccentric}`); l.running = true;
    const skim = (p: Preset, start: number, end: number, sizes: number[]) => { l.go(p); const z = l.z; for (const [i, x] of sizes.entries()) { feed(l, 'x', l.x + 0.03, 0.5); /* back off, or it drags a line all the way home */ feed(l, 'z', z, 0.5); feed(l, 'x', l.x + x - l.dial.x, 0.1); feed(l, 'z', end, 0.04); if (!i) { feed(l, 'z', start, 0.5); if (!l.rests().x) { feed(l, 'z', z, 0.5); feed(l, 'x', l.x - 0.012, 0.1); feed(l, 'z', end, 0.04); feed(l, 'z', start, 0.5); } assert.ok(l.rests().x, `${p} rests`); l.tell(); } } };
    skim('od', 0.3, -0.06, [2.02, 2, 2]); l.rpm = 2200; skim('hub', 0.7, 0.547, [0.905, 0.875, 0.875]); l.rpm = 1000;
    l.go('shoulder'); dialed(l, 'z', 0.515, 0.05); feed(l, 'x', 0.9, 0.12); if (!l.rests().z) { feed(l, 'x', 2.1, 1); dialed(l, 'z', 0.503, 0.05); feed(l, 'x', 0.9, 0.12); } assert.ok(l.rests().z, 'shoulder rests'); l.tell(); feed(l, 'x', 2.1, 1); dialed(l, 'z', 0.5, 0.05); feed(l, 'x', l.x + 0.876 - l.dial.x, 0.12);
    l.go('groove'); dialed(l, 'z', 0.06, 0.02); assert.ok(l.rests().z, 'groove rests'); l.tell(); dialed(l, 'z', 0.1, 0.02); assert.ok(!l.broken);
    const m = l.measure() as Record<string, number>; for (const f of part('loxFlange').features.filter((q) => q.id !== 'holes')) assert.ok(inTolerance(f, m[f.id]), `seed ${seed}: ${f.id} ${m[f.id]}`);
  }
});
test('trusting the readout, or a warm part, or a slow spindle costs you', () => {
  let bad = 0; for (let seed = 1; seed < 30; seed++) { const l = real(seed); l.running = true; l.go('od'); dialed(l, 'x', 2, 0.1); feed(l, 'z', -0.06, 0.04); if (Math.abs(l.measure().od - 4) > 0.01) bad++; } assert.ok(bad > 12, `${bad} of 29 were off`);
  const warm = new Lathe(); warm.running = true; at(warm, 'od', 2, 0.56); feed(warm, 'z', -0.06, 0.04); assert.ok(warm.temp > 80); assert.ok(warm.calipers().od > warm.measure().od + 2e-4);
  const slow = new Lathe(); slow.running = true; slow.rpm = 500; at(slow, 'hub', 0.9, 1.03); feed(slow, 'z', 0.56, 0.04); assert.ok(slow.measure().finish > 60);
  const heavy = new Lathe(); heavy.running = true; at(heavy, 'od', 2, 0.56); feed(heavy, 'z', -0.06, 0.3); const first = heavy.measure().od; at(heavy, 'od', 2, 0.56); feed(heavy, 'z', -0.06, 0.04); assert.ok(first > heavy.measure().od + 1e-3, 'a spring pass takes off what the tool was pushed away from');
  const off = real(3); assert.ok(off.eccentric > 0.003); off.running = true; assert.ok(!off.tap(true), 'not while it turns');
});
const tighten = (lube: Lube, laps: number[], order = [0, 3, 1, 4, 2, 5]) => { const bolts: number[] = Array(BOLTS).fill(0), seal = { ...openSeal(), lube }; for (const to of laps) for (const i of order) for (let n = 0; n < 500; n++) { if (bolts[i] / LUBES[lube].grip >= to) break; swing(bolts, i, 0.02, seal); } return { bolts, seal, leak: leakRate(0.1, 32, bolts, 0, seal.pinched) }; };
test('bolts want clean grease, a star, steps and more laps', () => {
  const good = tighten('oxygen', [30, 60, 100, 100, 100, 100]); assert.ok(!good.seal.pinched && good.leak < LEAK_LIMIT, JSON.stringify(good));
  assert.ok(tighten('oxygen', [30, 60, 100]).leak > LEAK_LIMIT, 'one lap at full torque leaves slack bolts');
  assert.ok(tighten('dry', [30, 60, 100, 100, 100, 100]).leak > LEAK_LIMIT, 'dry threads click with little squeeze');
  const rush = tighten('oxygen', [100, 100, 100, 100]); assert.ok(rush.seal.pinched && rush.leak > LEAK_LIMIT * 10);
});
test('the bench has more ways to go wrong than cold solder', () => {
  const run = (b: Board, i: number, heat: number, feedFor: number) => { const on = new Set([i]), no = new Set<number>(); for (let t = 0; t < heat; t += DT) b.step(DT, on, no); for (let t = 0; t < feedFor; t += DT) b.step(DT, on, on); };
  const b = new Board(); run(b, 0, 1, 0.8); assert.equal(b.faults().length, 2); b.wash(); assert.equal(b.faults().length, 1); b.reset(); b.strap = true; run(b, 0, 1, 0.8); b.wash(); assert.deepEqual(b.faults(), []);
  b.reset(); b.iron = 300; run(b, GROUND, 1.8, 1); assert.notEqual(b.state(GROUND), 'good', 'a cool iron cannot keep up with the ground pin'); b.reset(); b.iron = 400; run(b, GROUND, 1.2, 0.9); assert.equal(b.state(GROUND), 'good');
  b.reset(); b.iron = 300; run(b, 1, 1, 0.8); run(b, 1, 4, 0); assert.equal(b.state(1), 'cold', 'the flux boiled off');
  b.reset(); b.tip = 0; run(b, 2, 1, 0); const black = b.joints[2].temp; b.reset(); b.wipe(); run(b, 2, 1, 0); assert.ok(b.joints[2].temp > black + 60);
});
test('what nobody saw at the bench or the joint comes back in flight, and leaves a clue', () => {
  const dead = (go: (p: ReturnType<typeof perfect>) => void, cause: RegExp) => { const p = perfect(); go(p); const f = fly(p.state); assert.ok(!f.ok); assert.match(f.cause!, cause); };
  const b = new Board(), on = new Set([0]); for (let t = 0; t < 1.6; t += DT) b.step(DT, on, t > 1 ? on : new Set()); const [spark, flux] = b.faults();
  dead((p) => p.note('computer', 'Bench', [spark]), /locked up/); dead((p) => p.note('computer', 'Bench', [flux]), /shorted/); dead((p) => p.note('loxFlange', 'Bolts', greased()), /caught fire/); dead((p) => { p.state.seal.pinched = true; }, /leaked/);
  for (const [f, saw] of [[spark, /pinhole/], [flux, /brown film/], [greased()[0], /oil/]] as const) assert.match(clue(f, f.mode as ModeId).saw, saw);
  const p = perfect(); assert.ok(p.pull('loxFlange')); assert.deepEqual(p.state.seal, openSeal()); assert.deepEqual(p.get('loxFlange').faults ?? [], []);
});
test('a tool wound onto a still part stops there, a broken one can still be wound away, and a new insert cuts again', () => {
  const l = new Lathe(); l.go('od'); l.move(-0.02, 0, 0.1); for (let i = 0; i < 40 && l.state !== 'jammed'; i++) l.move(0, -0.002, 0.02); assert.equal(l.state, 'jammed');
  const z = l.z; l.move(0, -0.002, 0.02); assert.equal(l.z, z); assert.ok(!l.broken); l.move(0, 0.01, 0.02); assert.equal(l.state, 'still'); assert.ok(l.z > z);
  for (let i = 0; i < 40; i++) l.move(0, -0.002, 0.02); assert.equal(l.state, 'broken'); const at_ = l.z; l.move(0, 0.05, 0.1); assert.ok(l.z > at_ + 0.04, 'the wheel still works'); l.running = true; for (let i = 0; i < 60; i++) l.move(0, -0.002, 0.02); assert.equal(l.measure().od, 4.06, 'and it cannot cut'); l.move(0, 0.05, 0.1);
  l.fit(); for (let i = 0; i < 60; i++) l.move(0, -0.002, 0.05); assert.equal(l.state, 'cutting');
});
