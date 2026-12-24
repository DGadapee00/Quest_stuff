import test from 'node:test';
import assert from 'node:assert/strict';
import { Countdown, type Go, type Set as Panel } from '../src/sim/countdown';
import { fly } from '../src/sim/flight';
import { ABORT, BUDGET } from '../src/sim/money';
import { Program, freshState } from '../src/sim/program';
import { SAMPLES, TESTS, curve, sample } from '../src/sim/shop/lab';
import { perfect } from './helpers';

/** The whole count, done properly. `skip` leaves some switches alone. */
function count(change: Partial<Panel> = {}): Countdown {
  const c = new Countdown(3), keep = (k: keyof Panel) => k in change, put = (set: Partial<Panel>) => Object.assign(c.set, set, Object.fromEntries(Object.entries(change).filter(([k]) => k in set)));
  /** A person at the valves: slower as the tank gets full, then a little at a time. */
  const rate = (level: number, cold: number): Panel['lox'] => cold < 0.95 ? 'Chill' : level < 10 ? 'Slow' : level < 92 ? 'Fast' : level < 98.5 ? 'Slow' : level < 99.6 ? 'Top up' : 'Off';
  const run = (until: () => boolean, most = 400) => { for (let t = 0; t < most && !until() && !c.lost; t += 0.1) { if (!keep('lox') || c.g.coldLox > 0.99) c.set.lox = rate(c.g.lox, c.g.coldLox); c.set.fuel = rate(c.g.fuel, c.g.coldFuel); c.tick(0.1); } };
  put({ bubble: true, bottles: 'Fill to 1400', lox: 'Chill' }); run(() => c.g.lox > 98 && c.g.fuel > 98 && c.g.bottleCold > 0.95); put({ bottles: 'Fill to 3150', align: true }); run(() => false, 40); run(() => c.g.wind < 20 && c.g.lox > 99 && c.g.fuel > 99, 200);
  put({ lox: 'Off', bubble: false, ventLox: false, ventFuel: false, press: true, arms: false, water: true, armed: true, onboard: true, hold: 3 }); c.set.fuel = 'Off'; if (c.set.lox === 'Fast') c.set.lox = 'Off'; for (let t = 0; t < 9; t += 0.1) c.tick(0.1); return c;
}
const go = (c: Countdown): Go => { const r = c.launch(); if (typeof r === 'string') throw new Error(r); return r; };

test('a careful count hides nothing, and flies', () => { const c = count(), r = go(c); assert.equal(c.lost, null); assert.deepEqual(r.faults, []); assert.ok(r.prop > 0.97); assert.ok(fly(perfect().state, 0.1, r).ok); assert.ok(c.g.t < 330, `${c.g.t} s`); });

const slips: [string, Partial<Panel>, RegExp][] = [
  ['no bubbling', { bubble: false }, /geysered/], ['skipping the chill', { lox: 'Fast' }, /still warm/], ['no top-up of the bottles', { bottles: 'Fill to 1400' }, /topped up cold/], ['ground power', { onboard: false }, /cable pulled/], ['no gyro alignment', { align: false }, /which way was up/],
  ['no water', { water: false }, /noise/], ['arm still across', { arms: true }, /across the top/], ['no pressure', { press: false }, /38 to start/], ['a long hold-down', { hold: 9 }, /own fire/],
];
for (const [name, change, why] of slips) test(`countdown: ${name} loses the rocket`, () => { const r = go(count(change)); assert.ok(r.faults.some((f) => why.test(f.why)), JSON.stringify(r.faults)); const f = fly(perfect().state, 0.1, r); assert.ok(!f.ok); });
test('a shut vent bursts the tank before anyone presses anything', () => { const c = new Countdown(1); Object.assign(c.set, { lox: 'Chill', ventLox: false }); for (let i = 0; i < 1000 && !c.lost; i++) c.tick(0.1); assert.match(c.lost!.head, /burst on the pad/); });
test('range safety says no while termination is safe', () => { assert.match(String(count({ armed: false }).launch()), /no go/); });
test('warm bottles filled to flight pressure crack', () => { const c = new Countdown(1); c.set.bottles = 'Fill to 3150'; for (let i = 0; i < 400; i++) c.tick(0.1); c.set.armed = true; assert.ok(go(c).faults.some((f) => /filled to flight pressure while warm/.test(f.why))); });

test('the hold-down saves the rocket from an engine that will not start, but not from an explosion', () => {
  const p = perfect(), bad = (head: string) => { p.get('s1Engines').faults = [{ part: 's2Engine', step: 'x', when: 'ignition', head, why: 'y', after: 0.5 }]; };
  bad('Hard start'); assert.ok(fly(p.state, 0.1, { faults: [], prop: 1, hold: 3 }).aborted); assert.ok(!fly(p.state, 0.1, { faults: [], prop: 1, hold: 0 }).aborted);
  bad('The oxygen pump exploded'); assert.ok(!fly(p.state, 0.1, { faults: [], prop: 1, hold: 3 }).aborted);
});
test('testing is cheap, losing rockets is not, and the money can run out', () => {
  const p = perfect(); assert.equal(freshState(1).books.cash, BUDGET); p.state.books.cash = BUDGET; p.rollOut(); p.revert('aborted'); assert.equal(p.state.books.cash, BUDGET - ABORT);
  p.rollOut(); p.revert('orbit'); assert.ok(p.state.books.cash > BUDGET); p.state.books.cash = BUDGET;
  let lost = 0; while (!p.broke) { assert.ok(p.rollOut()); p.revert('lost'); lost++; } assert.ok(lost >= 2 && lost <= 4, `${lost} rockets`);
  assert.ok(!p.rollOut()); assert.equal(p.step('downcomer', 'stock', {}), null); assert.equal(p.tryOut('4130 steel', TESTS[0]), null);
  p.state.taught.fairing = { measured: {}, faults: [], carry: {} }; p.restart(5); assert.equal(p.state.books.cash, BUDGET); assert.ok(p.state.taught.fairing);
});
test('the lab breaks samples and tells the truth about them', () => {
  assert.match(sample('4130 steel', 'Pull it at −297 °F').saw, /like glass/); assert.match(sample('Ti-6Al-4V titanium', 'Drop a weight on it in liquid oxygen').saw, /flash/); assert.match(sample('6061-T6 aluminum', 'Pull it at 1000 K').saw, /syrup/);
  const p = new Program(1), before = p.state.books.cash; p.tryOut('321 stainless', TESTS[1]); assert.ok(p.state.books.cash < before); assert.equal(p.state.lab.length, 1);
  for (const n of Object.keys(SAMPLES)) for (const t of TESTS) { const r = sample(n, t); assert.ok(r.saw); if (r.pull) { const c = curve(r.pull); assert.ok(c.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y))); } }
});
