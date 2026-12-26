import test from 'node:test';
import assert from 'node:assert/strict';
import { LEFT, startRig, type Rig, type Extra, type Wall, type RigKind } from '../src/sim/rigs';
import type { Sniffer } from '../src/sim/rigs-more';
import { modeOf } from '../src/sim/modes';
import { clue } from '../src/sim/clues';
import type { Notes, Settings } from '../src/sim/shop/process';
import { CAREFUL, operate } from './operators';

export const PLANS: Record<Exclude<RigKind, Extra | Wall>, Settings> = {
  press: { fit: 0.0025, heat: 340 }, furnace: { air: 'Hydrogen', dew: -80, temp: 1800, hold: 10, swap: 500 }, autoclave: { temp: 270, psi: 40, ramp: 4 }, hydro: { fluid: 'De-ionized water', psi: 180, cycles: 5, min: 2 }, pit: { rpm: 55000, state: 'All drilled first' }, roll: { dia: 4.5 },
  printer: { metal: 'Hastelloy X', mix: 7 }, slots: { count: 100, width: 0.7, deep: 3.8 }, booth: { mm: 20, humid: 30 }, crimper: { die: '12', extra: 'Nothing else' }, shaker: { how: 'Hang it, hit it, listen' },
  grinder: { metal: 'Inconel 718', dia: 26 }, balancer: { mg: 0 }, stirrer: { rpm: 300, gap: -0.004 }, xray: { views: 8 }, plater: { density: 25, hours: 130, nights: 'Keep it running' }, winder: { tension: 8, layers: 9 }, eroder: { how: 'Spark erosion, spinning electrode', guide: 'Drill bushing' }, sniffer: { gas: 'Helium', how: 'Helium mass spectrometer', psi: 100, min: 5 },
};
for (const kind of Object.keys(PLANS) as Exclude<RigKind, Extra | Wall>[]) test(`${kind}: run by the card it does what was planned and leaves nothing behind`, () => {
  for (let serial = 1; serial <= 25; serial++) {
    const r = operate(startRig(kind, PLANS[kind], serial), CAREFUL[kind]), out = r.finish(); assert.equal(r.wreck, null, `${serial} ${JSON.stringify(r.wreck)}`); assert.deepEqual(out.marks, [], `${serial}`); assert.equal(r.stuck(), false, `${serial}`); assert.ok(r.time < 170, `${r.time} s`); if (serial === 1) console.log(kind, r.time.toFixed(0), JSON.stringify(out));
    for (const [k, v] of Object.entries(out.set)) if (typeof PLANS[kind][k] === 'number' && k !== 'humid' && k !== 'gap') assert.ok(Math.abs(Number(v) - Number(PLANS[kind][k])) <= Math.max(0.06 * Number(PLANS[kind][k]), k === 'min' || k === 'hold' || k === 'ramp' ? 2.5 : 0), `${serial} ${k} ${v}`);
  }
});

/** Run a machine with a hand that does one thing differently. */
const sloppy = (kind: Exclude<RigKind, Extra | Wall>, meddle: (r: Rig, t: number) => void, plan: Settings = PLANS[kind], there: Notes = {}, serial = 3) => { const r = startRig(kind, plan, serial, there); try { operate(r, (q, g, s) => { const done = CAREFUL[kind](q, g, s); meddle(q, q.time); return done; }, 250); } catch { /* it never got there, which is allowed */ } return { r, out: r.finish() }; };
const LAZY: [Exclude<RigKind, Extra | Wall>, string, string, (r: Rig, t: number) => void][] = [
  ['grinder', 'burnt', 'grinds without coolant', (r) => r.put('coolant', 0)], ['stirrer', 'offseam', 'never steers', (r) => r.put('side', 0)], ['plater', 'pitted', 'forgets the filter', (r) => r.put('filter', 0)], ['plater', 'stressed', 'never adds acid', (r) => r.put('acid', 0)],
  ['winder', 'dryfiber', 'closes the resin blade', (r) => r.put('blade', 0.1)], ['winder', 'flooded', 'opens the resin blade', (r) => r.put('blade', 0.9)], ['eroder', 'recast', 'turns the current up', (r) => r.put('amps', 9)], ['eroder', 'tapered', 'never changes the rod', (r) => { r.put('rod', 0); r.put('feed', 0.33); }], ['balancer', 'gouged', 'grinds while it turns', (r, t) => { if (t > 3 && t < 4) r.put('grind', 1); }],
];
for (const [kind, mark, what, meddle] of LAZY) test(`${kind}: someone who ${what} leaves a flaw`, () => assert.ok(sloppy(kind, meddle).out.marks.includes(mark), JSON.stringify(sloppy(kind, meddle).out)));
test('pulling the grinding wheel off early leaves the shaft out of round, and going too far leaves it small', () => {
  const go = (to: number, wait: number) => { const r = startRig('grinder', PLANS.grinder, 5), size = () => r.gauges()[0].value; r.put('coolant', 1); r.put('table', 1); for (let t = 0; t < 200 && size() > to; t += 0.05) { if (r.gauges()[3].value > 50) { r.put('in', r.at('in') - 0.25); r.put('dress', 1); for (let i = 0; i < 20; i++) r.tick(0.05); r.put('dress', 0); r.put('in', r.at('in') + 0.24); } r.put('in', r.at('in') + (r.gauges()[1].value < 50 ? 0.002 : 0)); r.tick(0.05); } for (let t = 0; t < wait; t += 0.05) r.tick(0.05); r.put('in', 0); r.tick(0.05); return r.finish().marks; };
  assert.ok(go(26.02, 0).includes('lobed')); assert.ok(go(25.93, 0).includes('undersize'));
});
test('the stir welder snaps its pin in cold metal, and digs into the anvil if nobody watches the force', () => {
  const r = startRig('stirrer', PLANS.stirrer, 4); r.put('rpm', 300); r.put('pin', -0.004); r.put('travel', 0.4); for (let i = 0; i < 60; i++) r.tick(0.05); assert.match(r.finish().scrap!, /before the metal was hot/);
  const lazy = sloppy('stirrer', (q) => { if (q.at('pin') < 0.1 && q.at('travel')) q.put('pin', -0.004); }).out; assert.ok(Number(lazy.set.gap) < -0.008, JSON.stringify(lazy));
});
test('the detector finds a hole only if the wand goes over it, and only if someone checked that it works', () => {
  const leak = (meddle: (r: Rig, t: number) => void, hole = true) => sloppy('sniffer', meddle, PLANS.sniffer, { hole }).out.set;
  assert.equal(leak(() => {}).heard, 'yes'); assert.equal(leak(() => {}, false).heard, 'no'); assert.equal(leak((r) => r.put('known', 0)).known, 'no');
  const swept = operate(startRig('sniffer', PLANS.sniffer, 3), CAREFUL.sniffer) as Sniffer; assert.ok(swept.cover > 0.95, String(swept.cover)); const still = startRig('sniffer', PLANS.sniffer, 3, { hole: true }); for (let i = 0; i < 1200; i++) { still.put('pump', 1); still.put('press', 1); still.tick(0.05); } assert.equal(still.finish().set.heard, 'no');
});
test('a gray or black film is not a view, and neither is the same view twice', () => {
  const r = startRig('xray', { views: 8 }, 2), shoot = (kv: number, secs: number, angle: number) => { r.put('door', 1); r.put('kv', kv); r.put('secs', secs); r.put('angle', angle); r.put('fire', 1); for (let i = 0; i < 40; i++) r.tick(0.05); return Number(r.finish().set.views); };
  assert.equal(shoot(60, 5, 0), 0); assert.equal(shoot(200, 40, 0), 0); assert.equal(shoot(120, 11, 0), 1); assert.equal(shoot(120, 11, 5), 1); assert.equal(shoot(120, 11, 355), 1); assert.equal(shoot(120, 11, 45), 2);
});
test('balancing starts from what was left last time', () => { const r = startRig('balancer', { mg: 0 }, 9, { ux: 3, uy: 4 }); r.put('drive', 0.8); for (let i = 0; i < 120; i++) r.tick(0.05); assert.ok(Math.abs(r.gauges()[1].value - 5) < 1, String(r.gauges()[1].value)); });
test('every flaw a machine can leave has a physical cause and a way to be found', () => { for (const [code, f] of Object.entries(LEFT)) { const mode = modeOf({ ...f, part: 'pump' }); assert.ok(mode, code); assert.ok(clue({ ...f, part: 'pump', step: 'x' }, mode).saw.length > 20, code); } });
